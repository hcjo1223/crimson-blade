import { ELITE_BITS, ELITE_RULES } from '@/data/eliteAffixes';
import {
  AUXILIARY_SKILLS,
  AuxiliarySkillDef,
  COMBAT_RULES,
  CORPSE_NOVA_PASSIVE,
  DEFAULT_PRIMARY_WEAPON,
  ElementType,
  FUSION_BITS,
  FUSION_TUNING,
  HIT_FEEL_RULES,
  MartialFxKind,
  PARRY_TIMING_RULES,
  PLAYER_FEEL_RULES,
  PRIMARY_COMBO,
  PRIMARY_HIT_FEEL,
  PRIMARY_WEAPONS,
  PrimaryWeaponDef,
  WEAPON_PASSIVE_RULES,
  computeFusionMask,
} from '@/data/martialArts';
import { IMPERIAL_BOND_CRIT_KILL_COINS } from '@/data/factions';
import { Collision } from '@/core/Collision';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { PlayerController } from './PlayerController';
import { EnemyAI, EnemyInstance } from './EnemyAI';
import { SynergyBurstEvent, SynergyResolver } from './SynergyResolver';

/** id → def lookup built once at module load (avoids a per-frame `.find()` closure) */
const AUX_SKILL_BY_ID: Record<string, AuxiliarySkillDef> = {};
for (let i = 0; i < AUXILIARY_SKILLS.length; i++) {
  AUX_SKILL_BY_ID[AUXILIARY_SKILLS[i].id] = AUXILIARY_SKILLS[i];
}

/** Enemies a piercing projectile remembers having hit (so it never hits the same one twice). */
const HIT_MEMORY = 24;
const MAX_PENDING = 48;
const MAX_CHAIN = 8;
/** Pierce values at or above this pass through everything. */
const PIERCE_ALL = 99;

export interface EquippedSkillSlot {
  skillId: string;
  star: 1 | 2 | 3;
  count: number;
}

export interface CombatStatModifiers {
  attackMultiplier: number;
  attackSpeedMultiplier: number;
  /** 유수행운: primary-weapon-only attack speed (additive on top of attackSpeedMultiplier). */
  primaryAttackSpeedBonus?: number;
  moveSpeedMultiplier: number;
  maxHpBonus: number;
  dashCooldownReduction: number;
  synergyDamageMultiplier: number;
  critChance: number;
  vampirism: number;
  dodgeSkillReset?: number;
  mindEyeStatusApply?: number;
  /** 대장장이 벼리기 영구 개조 배율 */
  weaponRangeMult?: number;
  finisherDamageMult?: number;
  critMultiplierBonus?: number;
  /** 4대 진영 결속 단계 (0=없음, 1=결속, 2=극의) */
  bloodBondTier?: 0 | 1 | 2;
  outlandBondTier?: 0 | 1 | 2;
  imperialBondTier?: 0 | 1 | 2;
}

export interface ProjectileInstance {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  element: ElementType;
  color: number;
  accentColor: number;
  fx: MartialFxKind;
  star: 1 | 2 | 3;
  /** Seconds since spawn (drives spin / flicker in MartialArtFX) */
  age: number;
  /** Random 0..1 per projectile so identical bolts don't flicker in lockstep */
  seed: number;
  life: number;
  pierce: number;
  /** ★3 traits carried by this projectile */
  freeze: number;
  chain: number;
  chainRange: number;
  chainDamage: number;
  blastRadius: number;
  blastDamage: number;
  /** Indices of enemies already hit (ring buffer) */
  hitIds: Int32Array;
  hitCount: number;
  /** Flight speed (orbiting swords launch at this speed). */
  speed: number;
  /** 혈천파쇄권: flies over enemies without touching them and leaves a pool where it lands. */
  noContact: boolean;
  poolRadius: number;
  /** 어검술: seconds left circling the hero before launch (0 = flying), orbit angle and radius. */
  orbitT: number;
  orbitA: number;
  orbitR: number;
  /**
   * 만천화우: the enemy slot this needle is thrown at (-1 = none). It arcs through the sky and drops onto that
   * enemy wherever it has moved, touching nothing on the way; homeX/Y is the last known landing spot.
   */
  homeIdx: number;
  homeX: number;
  homeY: number;
  /** distance to the target when thrown (sets the arc's height) and flight progress 0..1 (MartialArtFX) */
  arcD0: number;
  arcU: number;
  /** 어검술: after launch the sword keeps its orbit momentum and bends toward steerIdx for steerT seconds. */
  steerIdx: number;
  steerT: number;
}

/** 혈천파쇄권 lingering burning ground (장판). */
interface GroundPool {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  life: number;
  tick: number;
  interval: number;
  damage: number;
  element: ElementType;
}

export interface SlashVisualEvent {
  /** PRIMARY = weapon swing, COUNTER = 흘리기 반격, AURA = 심법 회전 검강, ARMOR_BREAK = 심안 파갑 일섬 */
  kind: 'PRIMARY' | 'COUNTER' | 'AURA' | 'ARMOR_BREAK';
  weaponId: string;
  x: number;
  y: number;
  angle: number;
  radius: number;
  arcAngle: number;
  color: number;
  duration: number;
  /** PRIMARY only: which swing of the 연타 this is (0 rising cut, 1 falling cut, 2 lunge). */
  comboStep: number;
}

export interface HitVisualEvent {
  x: number;
  y: number;
  angle: number;
  isCrit: boolean;
  isKill: boolean;
  element: ElementType;
  /** Hit by the 3rd swing of the primary 연타 (heavier sound / ink). */
  isFinisher: boolean;
  /** The martial art whose projectile landed this hit, when its spark should differ from its element's. */
  fx: MartialFxKind | null;
}

/** Fired once per auxiliary martial art cast (AoE bloom or projectile muzzle flash). */
export interface SkillCastVisualEvent {
  fx: MartialFxKind;
  x: number;
  y: number;
  angle: number;
  radius: number;
  star: 1 | 2 | 3;
  color: number;
  accentColor: number;
  /** true when the skill is a self-centred AoE burst (projectileSpeed === 0) */
  isBurst: boolean;
  /** How long a lingering burst keeps hitting (0 = one instant hit) */
  duration: number;
  /** true for the second wave of a ★3 burst (홍련검화 이중 화염진) */
  isEcho: boolean;
}

/** ★3 side effects that need their own visuals. */
export type EffectVisualKind =
  /** 만천화우: poison needle landing (radius); x2 = 1 when it paralyses (★3) */
  | 'VENOM'
  | 'ROOT'
  /** lightning hop (x, y) → (x2, y2); radius = look: 0 violet, 1 백보신권 punch (first hop), 2 백보신권 blue hop */
  | 'CHAIN'
  /** round blast (radius); x2 = 1 혈천파쇄권 landing, 2 a frost blast (천잠빙화검 ★3), 0 other */
  | 'ORB_BLAST'
  /** 구천뇌격: bolt from (x, y) in the sky down to (x2, y2) */
  | 'SKY_BOLT'
  /** 혈천파쇄권: a pool opens (radius; x2 = seconds, y2 = throw heading) / one of its damage ticks */
  | 'POOL'
  | 'POOL_TICK'
  /** 매화검법: plum petals bursting (radius); x2 = 1 for the ★3 blossoming tree */
  | 'PLUM'
  /** 혈마강시진: the jiangshi lands (radius = stomp reach, x2 = star) */
  | 'STOMP'
  /** an enemy shot destroyed: x2 = 0 태극혜검진 ★3 qi wall, 1 금의포박쇄 chain */
  | 'DEFLECT';

export interface EffectVisualEvent {
  kind: EffectVisualKind;
  x: number;
  y: number;
  /** CHAIN: the end point */
  x2: number;
  y2: number;
  radius: number;
}

interface PendingCast {
  active: boolean;
  /** seconds until it fires */
  t: number;
  /** 0 = projectile shot, 1 = burst damage tick, 2 = burst echo (tick + visual), 3 = burst echo at (x, y) */
  kind: number;
  def: AuxiliarySkillDef | null;
  star: 1 | 2 | 3;
  angle: number;
  damage: number;
  range: number;
  radius: number;
  pierce: number;
  x: number;
  y: number;
}

const MAX_POOLS = 12;
/** 어검술 orbit spin (rad/s) and its vertical squash on the 2.5D floor. */
const ORBIT_SPIN = 5.2;
/** 어검술 launch: seconds the sword bends from its orbit tangent toward its target, turn rate (rad/s), speed-up rate. */
const SWORD_STEER_T = 0.42;
const SWORD_TURN = 11;
const SWORD_ACCEL = 7;
/** 천잠빙화검: shortest gap (s) between two swings' ice-flower rings. */
const BLOSSOM_GAP = 0.12;
/** 어림파진창 ★3: emitCast radius that marks the golden dragon's roar (MartialArtFX CROSSBOW_BOLT cast). */
export const DRAGON_CAST = -1;
/**
 * 혈마강시진 jiangshi: summon distance in front of the hero, rise time, hop time / reach, pause after a landing,
 * how far it looks for an enemy, and the stomp's shove (knockback speed px/s, about 45 px).
 */
const JS_SUMMON_D = 38;
const JS_RISE = 0.42;
const JS_HOP_T = 0.34;
const JS_HOP_DIST = 92;
const JS_PAUSE = 0.12;
const JS_SEEK = 320;
const JS_SHOVE = 670;
/** 금의포박쇄: knockback speed (px/s, decays at knockbackDecay) of a chain blow — about a 60 px bat outward. */
const WHIRL_KNOCK = 790;
const ORBIT_SQUASH = 0.55;
/** 만천화우 thrown needle: safety cap on its flight (s) if the target keeps fleeing. */
const THROWN_NEEDLE_MAX_LIFE = 3;
/** 만천화우: homeIdx of a needle thrown at a spot on the floor (not at an enemy) */
const NEEDLE_GROUND = 1 << 20;
/** 만천화우: most needles in one cast, how far round the first needle the rest rain down (★1-2, ★3), and how
 * close to a landing needle an enemy must stand (on top of its body radius) to be struck */
const MAX_NEEDLES = 12;
const NEEDLE_SPREAD = 85;
const NEEDLE_SPREAD3 = 110;
const NEEDLE_LAND_R = 22;
/** chainFrom looks: 구천뇌격 / thunder projectiles (violet) or 백보신권·뇌전 (blue, opening with the punch) */
const CHAIN_LOOK_SKY = 0;
const CHAIN_LOOK_FIST = 1;
/** EffectVisualEvent.radius codes for 'CHAIN' (read by MartialArtFX) */
const CHAIN_FX_VIOLET = 0;
const CHAIN_FX_FIST = 1;
const CHAIN_FX_BLUE = 2;

/**
 * Pure TypeScript Weapon & Auxiliary Martial Arts System.
 * Zero PixiJS/React imports (respects strict architecture boundaries).
 * Handles:
 * - Primary weapon manual attacks
 * - Just Dodge 120px counter sword wave
 * - Overdrive (심법 개방) rotating sword aura (회전 검강)
 * - Up to 3 Auxiliary Martial Art slots with ★1/★2/★3 scaling and per-skill ★3 Evolution
 *   (data/martialArts.ts `evo`): volleys, echo bursts, lingering ticks with knockback, freeze, root,
 *   chain lightning, end-of-flight blasts, radial fans, full pierce
 * - ENM_SHIELD frontal 120-degree 70% projectile damage reduction
 */
export class WeaponSystem {
  private primaryCooldown = 0;
  /** Swings still to come in the current 연타, the time to the next one, and the index of the next. */
  private comboLeft = 0;
  private comboTimer = 0;
  private comboStep = 0;
  private overdriveAuraTimer = 0;
  private overdriveFlurryStep = 0;
  private readonly auxCooldowns: Map<string, number> = new Map();
  public readonly projectiles: ProjectileInstance[] = [];
  public readonly maxProjectiles = 180;
  private readonly pending: PendingCast[] = [];
  private readonly pools: GroundPool[] = [];
  private readonly chainPicked = new Int32Array(MAX_CHAIN);
  /** Small target picks (만천화우 / 구천뇌격): enemy indices and their squared distances. */
  private readonly pickIdx = new Int32Array(MAX_CHAIN);
  private readonly pickD = new Float32Array(MAX_CHAIN);
  /** Slots equipped this frame (read by the finisher-linked art in primarySwing). */
  private equipped: EquippedSkillSlot[] = [];
  /** Zero-GC bitmask of currently unlocked 문파 융합 초식 (recomputed once per frame). */
  private fusionMask = 0;
  /** Counter for 독화태극진 periodic pool drop under the hero. */
  private auraFusionTick = 0;
  private orbitPhase = 0;
  /** 금의포박쇄 whirl: seconds left, next damage tick, the cast's numbers and the 자전철쇄검 sword gap. */
  private whirlT = 0;
  private whirlTick = 0;
  private whirlSwordGap = 0;
  private whirlDef: AuxiliarySkillDef | null = null;
  private whirlStar: 1 | 2 | 3 = 1;
  private whirlDamage = 0;
  private whirlRange = 0;
  /** 천잠빙화검 stance: seconds left, the cast's numbers, a short gap between rings and the ring's turning phase. */
  private blossomT = 0;
  private blossomGap = 0;
  private blossomPhase = 0;
  private blossomDef: AuxiliarySkillDef | null = null;
  private blossomStar: 1 | 2 | 3 = 1;
  private blossomDamage = 0;
  private blossomRange = 0;
  /**
   * Private copies of grid queries. damageEnemy() can run synergy / chain queries on the shared grid
   * buffer, so loops that damage enemies iterate a copy instead (A: main loops, B: blasts).
   * B is a small stack: a kill inside a blast loop can set off a nested blast (혈마강시진 시체 폭발),
   * which must not overwrite the buffer the outer loop is still walking.
   */
  private readonly scratchA = new Int32Array(512);
  private readonly scratchBStack: Int32Array[] = [
    new Int32Array(512),
    new Int32Array(512),
    new Int32Array(512),
    new Int32Array(512),
  ];
  private scratchBDepth = 0;
  /** Pre-allocated neighbor buffer for 새외 결속 status spread on kill (Zero-GC). */
  private readonly scratchC = new Int32Array(128);
  private outlandSpreading = false;
  private corpseDetonating = false;
  /** Left-click 선입력 buffer (PLAYER_FEEL_RULES.attackBufferSec) and last frame's mouse state. */
  private attackBufferRemaining = 0;
  private mouseWasDown = false;
  /** 혈마강시진 passive internal cooldown (CORPSE_NOVA_PASSIVE.internalCooldownSec). */
  private corpseNovaCooldown = 0;

  // Per-frame context (set at the top of update, so helpers need no long parameter lists)
  private player!: PlayerController;
  private stats!: CombatStatModifiers;
  private enemyAI!: EnemyAI;
  private grid!: SpatialHashGrid;
  private onHitVisual!: (ev: HitVisualEvent) => void;
  private onEnemyKilled!: (enemy: EnemyInstance) => void;
  private onSynergyTriggered!: (ev: SynergyBurstEvent) => void;
  private onSkillCast!: (ev: SkillCastVisualEvent) => void;
  private onEffectVisual!: (ev: EffectVisualEvent) => void;

  // Reused visual event payloads (Zero-GC: handlers must not retain these references)
  private readonly hitEvent: HitVisualEvent = {
    x: 0,
    y: 0,
    angle: 0,
    isCrit: false,
    isKill: false,
    element: 'NONE',
    isFinisher: false,
    fx: null,
  };
  /** Tags HitVisualEvent.fx while a projectile with its own impact look deals damage. */
  private hitFx: MartialFxKind | null = null;
  /** True while the finisher swing is dealing its hits (tags HitVisualEvent.isFinisher). */
  private finisherActive = false;
  private readonly castEvent: SkillCastVisualEvent = {
    fx: 'FIREBALL',
    x: 0,
    y: 0,
    angle: 0,
    radius: 0,
    star: 1,
    color: 0,
    accentColor: 0,
    isBurst: false,
    duration: 0,
    isEcho: false,
  };
  private readonly slashEvent: SlashVisualEvent = {
    kind: 'PRIMARY',
    weaponId: '',
    x: 0,
    y: 0,
    angle: 0,
    radius: 0,
    arcAngle: 0,
    color: 0,
    duration: 0,
    comboStep: 0,
  };
  private readonly effectEvent: EffectVisualEvent = { kind: 'VENOM', x: 0, y: 0, x2: 0, y2: 0, radius: 0 };
  /** Active window (s) after Primary 3rd-hit Finisher / Armor Break where the next natural aux cast upgrades to 1.25× 합격! */
  private harmonyWindowRemaining = 0;
  /** Time until a 3rd-hit finisher may open the Harmony window again (PARRY_TIMING_RULES.harmonyFinisherMinGapSec). */
  private harmonyFinisherGapRemaining = 0;

  constructor() {
    for (let i = 0; i < this.maxProjectiles; i++) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 9,
        damage: 25,
        element: 'NONE',
        color: 0xb81d13,
        accentColor: 0xfff5e4,
        fx: 'FIREBALL',
        star: 1,
        age: 0,
        seed: 0,
        life: 0,
        pierce: 1,
        freeze: 0,
        chain: 0,
        chainRange: 0,
        chainDamage: 0,
        blastRadius: 0,
        blastDamage: 0,
        hitIds: new Int32Array(HIT_MEMORY),
        hitCount: 0,
        speed: 0,
        noContact: false,
        poolRadius: 0,
        orbitT: 0,
        orbitA: 0,
        orbitR: 0,
        homeIdx: -1,
        homeX: 0,
        homeY: 0,
        arcD0: 0,
        arcU: 0,
        steerIdx: -1,
        steerT: 0,
      });
    }
    for (let i = 0; i < MAX_PENDING; i++) {
      this.pending.push({
        active: false,
        t: 0,
        kind: 0,
        def: null,
        star: 1,
        angle: 0,
        damage: 0,
        range: 0,
        radius: 0,
        pierce: 1,
        x: 0,
        y: 0,
      });
    }
    for (let i = 0; i < MAX_POOLS; i++) {
      this.pools.push({ active: false, x: 0, y: 0, radius: 0, life: 0, tick: 0, interval: 0.4, damage: 0, element: 'NONE' });
    }
  }

  public clearProjectiles(): void {
    for (let i = 0; i < this.maxProjectiles; i++) {
      this.projectiles[i].active = false;
    }
    for (let i = 0; i < MAX_PENDING; i++) {
      this.pending[i].active = false;
    }
    for (let i = 0; i < MAX_POOLS; i++) {
      this.pools[i].active = false;
    }
    this.auraFusionTick = 0;
    this.harmonyWindowRemaining = 0;
    this.harmonyFinisherGapRemaining = 0;
    this.corpseNovaCooldown = 0;
  }

  /** New run: on top of {@link clearProjectiles}, drops cooldowns and combo state left over from the last run. */
  public resetRun(): void {
    this.clearProjectiles();
    this.auxCooldowns.clear();
    this.primaryCooldown = 0;
    this.comboLeft = 0;
    this.comboTimer = 0;
    this.comboStep = 0;
    this.overdriveAuraTimer = 0;
    this.overdriveFlurryStep = 0;
    this.attackBufferRemaining = 0;
    this.blossomT = 0;
    this.blossomGap = 0;
    this.blossomDef = null;
    this.whirlT = 0;
    this.whirlDef = null;
    this.whirlSwordGap = 0;
    this.mouseWasDown = false;
  }

  public update(
    dt: number,
    player: PlayerController,
    primaryWeaponId: string,
    equippedSkills: EquippedSkillSlot[],
    stats: CombatStatModifiers,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    onSlashVisual: (ev: SlashVisualEvent) => void,
    onHitVisual: (ev: HitVisualEvent) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    /** Freeze frame (s) plus camera shake (duration s, intensity px; 0 = none). */
    onHeavyHitStop: (duration: number, shakeDuration: number, shakeIntensity: number) => void,
    onSynergyTriggered: (ev: SynergyBurstEvent) => void,
    onSkillCast: (ev: SkillCastVisualEvent) => void,
    onEffectVisual: (ev: EffectVisualEvent) => void
  ): void {
    this.player = player;
    this.stats = stats;
    this.enemyAI = enemyAI;
    this.grid = grid;
    this.scratchBDepth = 0;
    this.onHitVisual = onHitVisual;
    this.onEnemyKilled = onEnemyKilled;
    this.onSynergyTriggered = onSynergyTriggered;
    this.onSkillCast = onSkillCast;
    this.onEffectVisual = onEffectVisual;
    this.equipped = equippedSkills;
    this.fusionMask = computeFusionMask(equippedSkills);

    if (this.primaryCooldown > 0) {
      this.primaryCooldown -= dt;
    }
    if (this.harmonyWindowRemaining > 0) {
      this.harmonyWindowRemaining = Math.max(0, this.harmonyWindowRemaining - dt);
    }
    if (this.harmonyFinisherGapRemaining > 0) {
      this.harmonyFinisherGapRemaining = Math.max(0, this.harmonyFinisherGapRemaining - dt);
    }
    if (this.corpseNovaCooldown > 0) this.corpseNovaCooldown -= dt;

    // 0. Beat 1 — Parry (흘리기·패링): Pure defense/posture-break deflect (NO damage, NO instant aux-skill clutter!)
    //    Weapon-specific sumi-e Parry VFX shines cleanly, repels & stuns nearby foes, and opens a 0.22s breath
    //    before Beat 2 (파갑 일섬 — pure primary-weapon decisive strike).
    if (player.pendingCounterSlash) {
      player.pendingCounterSlash = false;
      const counterRadius = PARRY_TIMING_RULES.parryCounterRadius;

      this.emitSlash(onSlashVisual, 'COUNTER', primaryWeaponId, player.facingAngle, counterRadius, Math.PI * 2, 0xffca3a, 0.34);
      onHeavyHitStop(PARRY_TIMING_RULES.parryHitStop, 0.16, 8);

      const count = this.query(player.x, player.y, counterRadius + 30, this.scratchA);
      for (let i = 0; i < count; i++) {
        const enemy = enemyAI.pool[this.scratchA[i]];
        if (!enemy.active) continue;
        if (Collision.checkCircleCircle(player.x, player.y, counterRadius, enemy.x, enemy.y, enemy.def.radius)) {
          const away = Math.atan2(enemy.y - player.y, enemy.x - player.x);
          const knockScale = enemy.def.isBoss ? HIT_FEEL_RULES.bossKnockbackScale : (enemy.def.knockbackScale ?? 1);
          if (knockScale > 0) {
            const spd = HIT_FEEL_RULES.counterKnockback * 1.25 * knockScale;
            enemy.knockVx = Math.cos(away) * spd;
            enemy.knockVy = Math.sin(away) * spd;
          }
          enemy.stunTimer = Math.max(enemy.stunTimer, WeaponSystem.ccFor(enemy, PARRY_TIMING_RULES.parryCounterPostureStunSec));
          enemy.hitFlashTimer = 0.1;
          if (enemy.state === 'TELEGRAPH' || enemy.state === 'EXECUTE') {
            enemy.state = 'RECOVER';
            enemy.stateTimer = Math.max(0.65, enemy.def.recoverTime);
          }
        }
      }

      // Cancel any in-progress light swing & insert a crisp 0.22s breath so Parry and 파갑 일섬 read as 2 distinct beats!
      this.comboLeft = 0;
      // Assign (not Math.max): a parry right after a combo must not keep the full weapon cooldown (up to ~1.8s)
      // in front of the 파갑 일섬 — the 2-beat rhythm is always parry → 0.22s → strike.
      this.primaryCooldown = PARRY_TIMING_RULES.parryToArmorBreakGapSec;

      // Refund cooldowns across all equipped skills (doubled with 능파미보 · 파갑)
      const extraRefund = (stats.dodgeSkillReset ?? 0) > 0 ? PARRY_TIMING_RULES.parryCooldownRefundSec : 0;
      this.refundAllAuxCooldowns(PARRY_TIMING_RULES.parryCooldownRefundSec + extraRefund);
    }

    // 0.5 Overdrive (심법 개방) Omni-Directional Infinite Weapon Flurry (0.095s 사방 무한 평타 난무!)
    if (player.overdriveRemaining > 0) {
      this.overdriveAuraTimer -= dt;
      if (this.overdriveAuraTimer <= 0) {
        this.overdriveAuraTimer = 0.095;
        this.overdriveFlurryStep = (this.overdriveFlurryStep + 1) & 1023;
        const isFist = primaryWeaponId === 'fist';
        const isSpear = primaryWeaponId === 'spear';
        const auraRadius = isSpear ? 166 : isFist ? 138 : 148;
        const auraColor = isSpear ? 0x257485 : isFist ? 0xd99b26 : 0xb81d13;
        const auraKnock = isFist ? 195 : isSpear ? 120 : 105;
        const auraArc = isSpear ? Math.PI * 0.52 : isFist ? Math.PI * 0.88 : Math.PI * 0.92;
        const auraDmg = Math.max(1, Math.round(16 * stats.attackMultiplier));

        const count = this.query(player.x, player.y, auraRadius + 30, this.scratchA);
        // Pick an active enemy in reach (cycling across all directions!), else sweep 360° by golden angle
        let flurryAngle = player.overdriveBladeAngle + this.overdriveFlurryStep * 2.39996;
        if (count > 0) {
          for (let tries = 0; tries < count; tries++) {
            const pick = enemyAI.pool[this.scratchA[(this.overdriveFlurryStep + tries) % count]];
            if (pick.active) {
              flurryAngle = Math.atan2(pick.y - player.y, pick.x - player.x);
              break;
            }
          }
        }

        this.slashEvent.comboStep = this.overdriveFlurryStep % 3;
        this.emitSlash(onSlashVisual, 'AURA', primaryWeaponId, flurryAngle, auraRadius, auraArc, auraColor, 0.2);

        for (let i = 0; i < count; i++) {
          const enemy = enemyAI.pool[this.scratchA[i]];
          if (!enemy.active) continue;
          if (
            Collision.checkSectorCircle(
              player.x,
              player.y,
              auraRadius,
              flurryAngle,
              auraArc,
              enemy.x,
              enemy.y,
              enemy.def.radius + 8
            )
          ) {
            const hitAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
            this.damageEnemy(enemy, auraDmg, 'NONE', hitAngle, false, false, auraKnock, isFist ? 0.12 : 0.05);
          }
        }
      }
    }

    // 1. Primary Weapon Slash (Auto-Slash toward the facing direction OR Manual Left-Click)
    // Auto-slash fires when an enemy is in range inside the weapon's own forward cone (at least ±18° for
    // the thin line). 에임 보정: with none in the cone, the nearest enemy within ±60° turns the swing toward it.
    const weapon = PRIMARY_WEAPONS[primaryWeaponId] || PRIMARY_WEAPONS[DEFAULT_PRIMARY_WEAPON];
    // 선입력 버퍼: a click that lands during the weapon cooldown is kept for PLAYER_FEEL_RULES.attackBufferSec
    if (player.isMouseDown && !this.mouseWasDown) this.attackBufferRemaining = PLAYER_FEEL_RULES.attackBufferSec;
    this.mouseWasDown = player.isMouseDown;
    if (this.attackBufferRemaining > 0) this.attackBufferRemaining = Math.max(0, this.attackBufferRemaining - dt);
    let shouldAttack = player.isMouseDown || this.attackBufferRemaining > 0;
    if (!shouldAttack && player.autoAttackEnabled && this.primaryCooldown <= 0) {
      const reach = weapon.range * (stats.weaponRangeMult ?? 1.0) + 35;
      const cosHalfCone = Math.cos(Math.max(weapon.arcAngle * 0.5, Math.PI / 10));
      const fx = Math.cos(player.facingAngle);
      const fy = Math.sin(player.facingAngle);
      const cosAssist = Math.cos(PLAYER_FEEL_RULES.aimAssistHalfAngle);
      let assistD2 = Infinity;
      let assistDx = 0;
      let assistDy = 0;
      const checkCount = grid.queryRadius(player.x, player.y, reach);
      for (let c = 0; c < checkCount; c++) {
        const e = enemyAI.pool[grid.queryResult[c]];
        if (!e.active) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        const cosA = (dx * fx + dy * fy) / (Math.sqrt(d2) || 1);
        if (cosA >= cosHalfCone) {
          shouldAttack = true;
          break;
        }
        if (cosA >= cosAssist && d2 < assistD2) {
          assistD2 = d2;
          assistDx = dx;
          assistDy = dy;
        }
      }
      if (!shouldAttack && assistD2 < Infinity) {
        player.aimAssistAngle = Math.atan2(assistDy, assistDx);
        player.aimAssistRemaining = PLAYER_FEEL_RULES.aimAssistHoldSec;
        player.facingAngle = player.aimAssistAngle;
        shouldAttack = true;
      }
    }

    if (shouldAttack && this.primaryCooldown <= 0 && this.comboLeft <= 0) {
      this.attackBufferRemaining = 0;
      this.primaryCooldown = weapon.cooldown / (stats.attackSpeedMultiplier + (stats.primaryAttackSpeedBonus ?? 0));
      // fixed 연타: rising cut → falling cut → finisher
      this.comboLeft = PRIMARY_COMBO.damageSteps.length;
      this.comboStep = 0;
      this.comboTimer = 0;
    }

    // 천잠빙화검 stance clock
    if (this.blossomGap > 0) this.blossomGap -= dt;
    if (this.blossomT > 0) {
      this.blossomT -= dt;
      if (this.blossomT <= 0) this.blossomDef = null;
    }

    if (this.comboLeft > 0) {
      // 경공 중에는 연타 타이머 정지: the next swing waits for the dash to end instead of firing mid-slide
      if (player.dashTimeRemaining <= 0) this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.primarySwing(weapon, stats, enemyAI, onSlashVisual, onHeavyHitStop);
        this.comboLeft--;
        this.comboStep++;
        this.comboTimer = weapon.comboGap / Math.max(1, stats.attackSpeedMultiplier + (stats.primaryAttackSpeedBonus ?? 0));
      }
    }

    // 2. Auxiliary Martial Arts (max 3 slots, ★1 / ★2 / ★3). Each fires by its own behavior (AuxBehavior).
    this.equipped = equippedSkills;
    const wasHit = player.hitThisFrame;
    player.hitThisFrame = false;
    if (player.guardRemaining > 0) player.guardRemaining -= dt;
    for (let s = 0; s < equippedSkills.length; s++) {
      const eq = equippedSkills[s];
      const def = AUX_SKILL_BY_ID[eq.skillId];
      if (!def) continue;

      const remaining = (this.auxCooldowns.get(def.id) ?? 0) - dt;
      if (remaining > 0) {
        this.auxCooldowns.set(def.id, remaining);
        continue;
      }
      this.auxCooldowns.set(def.id, 0);
      // 매화검법 only fires from the primary finisher (primarySwing)
      if (def.behavior === 'FINISHER_BURST') continue;
      // 현무빙갑 waits, ready, until an enemy is close or the hero is hit
      if (def.behavior === 'REACTIVE_NOVA' && !wasHit && !this.enemyWithin(player.x, player.y, def.evo?.triggerRange ?? 70)) {
        continue;
      }
      this.auxCooldowns.set(def.id, this.auxCooldownFor(def, eq.star));
      this.castAuxiliarySkill(def, eq.star);
    }

    // 2.5 Queued volleys, lingering burst ticks and echo waves
    for (let i = 0; i < MAX_PENDING; i++) {
      const q = this.pending[i];
      if (!q.active) continue;
      q.t -= dt;
      if (q.t > 0) continue;
      q.active = false;
      const def = q.def!;
      if (q.kind === 0) {
        if (q.x > 0) this.fireGoldDragon(def, q.star, q.angle, q.damage, q.range);
        else this.fireProjectile(def, q.star, q.angle, q.damage, q.range, q.radius, q.pierce);
      } else if (q.kind === 3) {
        this.emitBurstAt(def, q.star, q.x, q.y, q.range, true);
        this.emitEffect('PLUM', q.x, q.y, q.star === 3 ? 1 : 0, 0, q.range);
        this.burstHit(def, q.star, q.damage, q.range, q.x, q.y);
        if (this.fusionMask & FUSION_BITS.plum_thunder) {
          this.triggerPlumThunder(q.x, q.y, q.range, q.damage);
        }
      } else {
        if (q.kind === 2) this.emitBurstVisual(def, q.star, q.range, 0, true);
        this.burstHit(def, q.star, q.damage, q.range, player.x, player.y);
      }
    }

    // 2.6 금의포박쇄 chain whirl
    if (this.whirlDef) this.stepChainWhirl(dt);

    // 2.7 혈천파쇄권 burning pools (장판)
    for (let i = 0; i < MAX_POOLS; i++) {
      const z = this.pools[i];
      if (!z.active) continue;
      z.life -= dt;
      if (z.life <= 0) {
        z.active = false;
        continue;
      }
      z.tick -= dt;
      if (z.tick > 0) continue;
      z.tick = z.interval;
      this.emitEffect('POOL_TICK', z.x, z.y, 0, 0, z.radius);
      const buf = this.acquireScratchB();
      if (!buf) continue;
      const count = this.query(z.x, z.y, z.radius, buf);
      for (let k = 0; k < count; k++) {
        const enemy = enemyAI.pool[buf[k]];
        if (!enemy.active) continue;
        if (!Collision.checkCircleCircle(z.x, z.y, z.radius, enemy.x, enemy.y, enemy.def.radius * 0.5)) continue;
        this.damageEnemy(enemy, z.damage, z.element, Math.atan2(enemy.y - z.y, enemy.x - z.x), false, false, 0);
      }
      this.scratchBDepth--;
    }

    // 3. Update active projectiles
    for (let i = 0; i < this.maxProjectiles; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;

      if (p.orbitT > 0) {
        // 어검술: circling behind the hero, then launched at the nearest enemy
        p.orbitT -= dt;
        p.age += dt;
        p.orbitA += ORBIT_SPIN * dt;
        p.x = player.x + Math.cos(p.orbitA) * p.orbitR;
        p.y = player.y - 18 + Math.sin(p.orbitA) * p.orbitR * ORBIT_SQUASH;
        p.vx = -Math.sin(p.orbitA);
        p.vy = Math.cos(p.orbitA) * ORBIT_SQUASH;
        if (p.orbitT <= 0) this.launchOrbitSword(p);
        continue;
      } else {
        p.life -= dt;
        if (p.life <= 0) {
          this.endProjectile(p);
          continue;
        }

        if (p.fx === 'BLOOD_SEAL') {
          this.stepJiangshi(p, dt);
          continue;
        }
        if (p.homeIdx >= 0) {
          this.stepThrownNeedle(p, dt);
          continue;
        }
        if (p.steerT > 0) this.steerSword(p, dt);

        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (p.noContact) continue;

      const count = this.query(p.x, p.y, p.radius + 36, this.scratchA);
      for (let q = 0; q < count; q++) {
        const idx = this.scratchA[q];
        const enemy = enemyAI.pool[idx];
        if (!enemy.active || WeaponSystem.alreadyHit(p, idx)) continue;

        if (Collision.checkCircleCircle(p.x, p.y, p.radius, enemy.x, enemy.y, enemy.def.radius)) {
          p.hitIds[p.hitCount % HIT_MEMORY] = idx;
          p.hitCount++;
          const hitAngle = Math.atan2(p.vy, p.vx);
          // 문파 융합 — 뇌쇄참수진: 포박된 적에게 어림파진창 적중 시 확정 치명 + 110px 빙뢰 폭발
          const isChainCrossbowProc =
            (p.fx === 'CROSSBOW_BOLT' || p.fx === 'GOLD_DRAGON') &&
            enemy.rootTimer > 0 &&
            (this.fusionMask & FUSION_BITS.chain_crossbow) !== 0;
          const isCrit =
            isChainCrossbowProc ||
            Math.random() < stats.critChance + ((stats.bloodBondTier ?? 0) >= 2 ? 0.1 : 0);
          const dmg = isCrit
            ? Math.round(p.damage * (COMBAT_RULES.critMultiplier + (stats.critMultiplierBonus ?? 0)))
            : p.damage;
          const ex = enemy.x;
          const ey = enemy.y;
          // 어검술's swords and 무영쾌검's flash splash ink instead of the plain spark
          this.hitFx = p.fx === 'INK_SWORD' || p.fx === 'WIND_CRESCENT' || p.fx === 'CROSSBOW_BOLT' || p.fx === 'GOLD_DRAGON' ? p.fx : null;
          this.damageEnemy(enemy, dmg, p.element, hitAngle, isCrit, true);
          this.hitFx = null;

          if (isChainCrossbowProc) {
            this.triggerBlast(ex, ey, 110, Math.round(p.damage * 1.4), 'THUNDER', 0x9a6b16, 0xfff1a8);
          }

          if (p.freeze > 0 && enemy.active) {
            // ★3 stun on hit (만천화우 needles thrown with no target in range fly straight)
            enemy.stunTimer = Math.max(enemy.stunTimer, WeaponSystem.ccFor(enemy, p.freeze));
            this.emitEffect('VENOM', enemy.x, enemy.y, 1, 0, enemy.def.radius);
          }
          if (p.chain > 0) {
            this.chainFrom(ex, ey, idx, p.chain, p.chainRange, p.chainRange, Math.round(p.damage * p.chainDamage), 1, 'THUNDER', 0);
          }
          // 문파 융합 — 뇌광일섬: 무영쾌검·일섬 관통 시 주변 적에게 푸른 연쇄 번개 방전
          if (p.fx === 'WIND_CRESCENT' && (this.fusionMask & FUSION_BITS.thunder_flash)) {
            this.chainFrom(ex, ey, idx, 3, 180, 180, Math.round(p.damage * 0.6), 0.85, 'THUNDER', 0.12, CHAIN_LOOK_FIST);
          }

          if (p.pierce < PIERCE_ALL) {
            p.pierce -= 1;
            if (p.pierce <= 0) {
              this.endProjectile(p);
              break;
            }
          }
        }
      }
    }
  }

  // ───────────────────────────── auxiliary martial arts ─────────────────────────────

  /** Returns 0 (ready) .. 1 (just cast) remaining cooldown ratio for HUD slot gauges (Zero-GC). */
  public getAuxCooldownRatio(skillId: string, star: 1 | 2 | 3): number {
    const def = AUX_SKILL_BY_ID[skillId];
    if (!def) return 0;
    const rem = this.auxCooldowns.get(skillId) ?? 0;
    if (rem <= 0) return 0;
    const total = this.auxCooldownFor(def, star);
    if (total <= 0) return 0;
    return rem >= total ? 1 : rem / total;
  }

  private auxCooldownFor(def: AuxiliarySkillDef, star: 1 | 2 | 3): number {
    const starSpeedBonus = star === 3 ? 1.28 : star === 2 ? 1.12 : 1.0;
    const spd = this.stats ? this.stats.attackSpeedMultiplier : 1.0;
    return def.cooldown / (spd * starSpeedBonus);
  }

  /** Shaves `seconds` off every equipped auxiliary skill's cooldown (active timing reward). */
  private refundAllAuxCooldowns(seconds: number): void {
    const eqs = this.equipped;
    for (let s = 0; s < eqs.length; s++) {
      const id = eqs[s].skillId;
      const cur = this.auxCooldowns.get(id) ?? 0;
      if (cur > 0) {
        this.auxCooldowns.set(id, Math.max(0, cur - seconds));
      }
    }
  }

  private castAuxiliarySkill(
    def: AuxiliarySkillDef,
    star: 1 | 2 | 3,
    mode: 'AUTO' | 'HARMONY' = 'AUTO'
  ): void {
    const s3 = star === 3;
    const starDmgMult = s3 ? 1.95 : star === 2 ? 1.35 : 1.0;
    const starRangeMult = s3 ? 1.38 : star === 2 ? 1.15 : 1.0;
    let timingMult = PARRY_TIMING_RULES.autoAuxDamageMult;
    if (mode === 'HARMONY') {
      timingMult = PARRY_TIMING_RULES.harmonyAuxDamageMult;
    } else if (this.harmonyWindowRemaining > 0) {
      // Consumes the 3rd-hit Finisher / Armor Break Harmony window -> upgrades this cast from 0.70× to 1.25×!
      this.harmonyWindowRemaining = 0;
      timingMult = PARRY_TIMING_RULES.harmonyAuxDamageMult;
    }
    const damage = Math.max(1, Math.round(def.damage * this.stats.attackMultiplier * starDmgMult * timingMult));
    const range = def.range * starRangeMult;

    switch (def.behavior) {
      case 'AURA':
        this.castBurst(def, star, damage, range);
        return;
      case 'REACTIVE_NOVA': {
        this.castBurst(def, star, damage, range);
        const evo = def.evo;
        if (s3 && evo?.guardReduction3) {
          // 현무빙갑 ★3: tortoise-shell guard
          this.player.guardRemaining = evo.guardDuration3 ?? 3;
          this.player.guardReduction = evo.guardReduction3;
        }
        // 문파 융합 — 빙화호신강: 발밑에 혈기 장판 전개 + 혈천파쇄권 남은 쿨타임 절반 단축
        if (this.fusionMask & FUSION_BITS.frostfire_aegis) {
          const poolR = Math.min(96, range * 0.65);
          this.openPoolAt(this.player.x, this.player.y, poolR, Math.round(damage * 0.45), 2.0, this.player.facingAngle);
          const palmCd = this.auxCooldowns.get('fire_palm') ?? 0;
          if (palmCd > 0) this.auxCooldowns.set('fire_palm', palmCd * 0.5);
        }
        return;
      }
      case 'FINISHER_BURST':
        return; // cast from the primary finisher only
      case 'LOB_POOL':
        this.castLob(def, star, damage, range);
        return;
      case 'MOVE_LINE':
        this.castLine(def, star, damage, range);
        return;
      case 'DISTINCT_VOLLEY':
        this.castVolley(def, star, damage, range);
        return;
      case 'SKY_STRIKE':
        this.castSky(def, star, damage, range);
        return;
      case 'CHAIN':
        this.castChain(def, star, damage, range);
        return;
      case 'ORBIT_SWORDS':
        this.castOrbit(def, star, damage, range);
        return;
      case 'CHAIN_WHIRL':
        this.castChainWhirl(def, star, damage, range);
        return;
      case 'RAPID_VOLLEY':
        this.castRapidVolley(def, star, damage, range);
        return;
      case 'CORPSE_SEAL':
        this.castCorpseSeal(def, star, damage, range);
        return;
      case 'SWING_BLOSSOM':
        this.castBlossomStance(def, star, damage, range);
        return;
    }
  }

  /** 금의포박쇄: starts (or refreshes) the chain whirl; stepChainWhirl does the work each frame. */
  private castChainWhirl(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const evo = def.evo;
    this.whirlDef = def;
    this.whirlStar = star;
    this.whirlDamage = damage;
    this.whirlRange = range;
    this.whirlT = evo?.whirlTime ?? 3.2;
    this.whirlTick = 0;
    const strands = star === 3 ? (evo?.count3 ?? 3) : def.count;
    // radius = reach; angle carries the strand count for the renderer
    const cast = this.castEvent;
    cast.fx = def.fx;
    cast.x = this.player.x;
    cast.y = this.player.y;
    cast.star = star;
    cast.color = def.color;
    cast.accentColor = def.accentColor;
    cast.angle = strands;
    cast.radius = range;
    cast.isBurst = true;
    cast.duration = this.whirlT;
    cast.isEcho = false;
    this.onSkillCast(cast);
  }

  /**
   * 금의포박쇄 whirl: every frame it swats enemy shots inside the chains' reach; every tickInterval it bats the
   * enemies inside it outward (damage, knockback slide, a short hold so 뇌쇄참수진 can fire), ★3 adding a
   * burn hit. 자전철쇄검 throws two ink swords at a struck enemy at most every 0.9 s.
   */
  private stepChainWhirl(dt: number): void {
    const def = this.whirlDef;
    if (!def) return;
    this.whirlT -= dt;
    if (this.whirlSwordGap > 0) this.whirlSwordGap -= dt;
    if (this.whirlT <= 0) {
      this.whirlDef = null;
      return;
    }
    const player = this.player;
    const cx = player.x;
    const cy = player.y;
    const R = this.whirlRange;
    // the chains swat enemy shots that reach them
    const shots = this.enemyAI.enemyProjectiles;
    const r2 = (R + 6) * (R + 6);
    for (let i = 0; i < shots.length; i++) {
      const sp = shots[i];
      if (!sp.active) continue;
      const dx = sp.x - cx;
      const dy = sp.y - cy;
      if (dx * dx + dy * dy <= r2) {
        sp.active = false;
        this.emitEffect('DEFLECT', sp.x, sp.y, 1, 0, 22);
      }
    }
    this.whirlTick -= dt;
    if (this.whirlTick > 0) return;
    const evo = def.evo;
    this.whirlTick += evo?.tickInterval ?? 0.25;
    const s3 = this.whirlStar === 3;
    const hold = s3 ? (evo?.root3 ?? 0.75) : (evo?.root ?? 0.45);
    const burn = s3 ? Math.max(1, Math.round(this.whirlDamage * (evo?.burn3 ?? 0.45))) : 0;
    const count = this.query(cx, cy, R + 40, this.scratchA);
    let swordTarget = -1;
    for (let i = 0; i < count; i++) {
      const idx = this.scratchA[i];
      const enemy = this.enemyAI.pool[idx];
      if (!enemy.active) continue;
      if (!Collision.checkCircleCircle(cx, cy, R, enemy.x, enemy.y, enemy.def.radius)) continue;
      const a = Math.atan2(enemy.y - cy, enemy.x - cx);
      this.hitFx = 'IMPERIAL_CHAIN';
      if (burn > 0) this.damageEnemy(enemy, burn, 'BURN', a, false, false, 0);
      if (enemy.active) this.damageEnemy(enemy, this.whirlDamage, def.element, a, false, false, WHIRL_KNOCK, 0.12);
      this.hitFx = null;
      if (!enemy.active) continue;
      const holdFor = WeaponSystem.ccFor(enemy, hold);
      enemy.rootTimer = Math.max(enemy.rootTimer, holdFor);
      if (swordTarget < 0) swordTarget = idx;
    }
    // 문파 융합 — 자전철쇄검: 철쇄가 후려친 적에게 먹물 비검 2자루 즉시 협공 사출
    const inkDef = AUX_SKILL_BY_ID.ink_shadow;
    if (swordTarget >= 0 && this.whirlSwordGap <= 0 && (this.fusionMask & FUSION_BITS.chain_swords) && inkDef) {
      this.whirlSwordGap = 0.9;
      const a = this.angleTo(swordTarget);
      const swordDmg = Math.round(this.whirlDamage * 2.2);
      this.fireProjectile(inkDef, this.whirlStar, a - 0.18, swordDmg, 420, 12, 3);
      this.fireProjectile(inkDef, this.whirlStar, a + 0.18, swordDmg, 420, 12, 3);
    }
  }

  /** 어림파진창: three golden spear-qi bolts thrust forward in quick succession; ★3 a golden dragon follows. */
  private castRapidVolley(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const evo = def.evo;
    const s3 = star === 3;
    const total = s3 ? (evo?.count3 ?? 3) : def.count;
    const pierce = s3 ? (evo?.pierce3 ?? 5) : (evo?.basePierce ?? 3) + (star === 2 ? 1 : 0);
    const gap = evo?.volleyGap3 ?? 0.085;
    const base = this.player.facingAngle;
    this.emitCast(def, star, base, 14);
    for (let i = 0; i < total; i++) {
      // 1·2·3타: slight alternating offsets, like three thrusts of the spear
      const spread = (i === 1 ? -0.035 : i === 2 ? 0.035 : 0) + (Math.random() - 0.5) * 0.02;
      if (i === 0) this.fireProjectile(def, star, base + spread, damage, range, 11, pierce);
      else this.queue(0, i * gap, def, star, base + spread, damage, range, 11, pierce, 0, 0);
    }
    // ★3: the golden dragon (queue x = 1 marks it)
    if (s3) this.queue(0, total * gap + 0.06, def, star, base, damage, range, 0, 0, 1, 0);
  }

  /** 어림파진창 ★3: a giant golden dragon of spear qi that pierces everything in front of the hero. */
  private fireGoldDragon(def: AuxiliarySkillDef, star: 1 | 2 | 3, angle: number, damage: number, range: number): void {
    const evo = def.evo;
    const a = angle;
    const p = this.fireProjectile(def, star, a, Math.round(damage * (evo?.dragonDamage3 ?? 2.4)), range * 1.1, evo?.dragonRadius3 ?? 30, PIERCE_ALL);
    if (!p) return;
    const speed = evo?.dragonSpeed3 ?? 560;
    p.fx = 'GOLD_DRAGON';
    p.vx = Math.cos(a) * speed;
    p.vy = Math.sin(a) * speed;
    p.speed = speed;
    p.life = (range * 1.1) / speed;
    this.emitCast(def, star, a, DRAGON_CAST);
  }

  /**
   * 혈마강시진: a blood jiangshi rises from a blood seal in front of the hero, toward the nearest enemy, then
   * hops at enemies (stepJiangshi); it rides a projectile slot (fx BLOOD_SEAL, no contact damage).
   */
  private castCorpseSeal(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const found = this.pickNearest(this.player.x, this.player.y, range, 1, false, 0);
    if (found === 0) return;
    const evo = def.evo;
    const a = this.angleTo(this.pickIdx[0]);
    const p = this.fireProjectile(def, star, a, damage, range, 16, 1);
    if (!p) return;
    p.x = this.player.x + Math.cos(a) * JS_SUMMON_D;
    p.y = this.player.y + Math.sin(a) * JS_SUMMON_D * 0.6;
    p.vx = Math.cos(a);
    p.vy = Math.sin(a);
    p.noContact = true;
    p.pierce = star === 3 ? (evo?.hops3 ?? 5) : (evo?.hops ?? 3) + (star === 2 ? 1 : 0);
    p.arcU = -JS_RISE / JS_HOP_T;
    p.life = 8;
    p.blastRadius = star === 3 ? (evo?.blastRadius3 ?? 155) : star === 2 ? 128 : 110;
    p.blastDamage = 1;
    p.chainRange = (evo?.stompRadius ?? 58) * (star === 3 ? 1.24 : star === 2 ? 1.1 : 1);
    p.chainDamage = evo?.stompDamage ?? 0.4;
    this.emitCast(def, star, a, p.blastRadius);
  }

  /**
   * One frame of the jiangshi: arcU < 0 is the pause before a hop (the rise, then between hops); at 0 it picks
   * the enemy nearest to it and hops up to JS_HOP_DIST toward it over JS_HOP_T (arcU 0 → 1, the height for the
   * renderer); each landing stomps — enemies in chainRange are hit for chainDamage and shoved outward — and
   * after the last hop it bursts in a blood-seal blast (blastRadius).
   */
  private stepJiangshi(p: ProjectileInstance, dt: number): void {
    p.age += dt;
    if (p.arcU < 0) {
      p.arcU += dt / JS_HOP_T;
      if (p.arcU < 0) return;
      // take off toward the nearest enemy
      p.arcU = 0;
      let tx = p.x + p.vx * 30;
      let ty = p.y + p.vy * 30;
      let best = JS_SEEK * JS_SEEK;
      const pool = this.enemyAI.pool;
      for (let i = 0; i < this.enemyAI.maxEnemies; i++) {
        const e = pool[i];
        if (!e.active) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < best) {
          best = d2;
          tx = e.x;
          ty = e.y;
        }
      }
      let dx = tx - p.x;
      let dy = ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const hop = Math.min(JS_HOP_DIST, d);
      dx = (dx / d) * hop;
      dy = (dy / d) * hop;
      p.vx = dx / JS_HOP_T;
      p.vy = dy / JS_HOP_T;
      if (hop < 1) {
        p.vx = Math.cos(Math.atan2(dy, dx)) * 0.001;
        p.vy = 0;
      }
    }
    p.arcU += dt / JS_HOP_T;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.arcU < 1) return;
    // land: stomp
    p.arcU = -JS_PAUSE / JS_HOP_T;
    const sr = p.chainRange;
    const sdmg = Math.max(1, Math.round(p.damage * p.chainDamage));
    this.emitEffect('STOMP', p.x, p.y, p.star, 0, sr);
    const buf = this.acquireScratchB();
    if (buf) {
      const n = this.query(p.x, p.y, sr + 30, buf);
      for (let i = 0; i < n; i++) {
        const e = this.enemyAI.pool[buf[i]];
        if (!e.active) continue;
        if (!Collision.checkCircleCircle(p.x, p.y, sr, e.x, e.y, e.def.radius)) continue;
        this.damageEnemy(e, sdmg, 'BURN', Math.atan2(e.y - p.y, e.x - p.x), false, false, JS_SHOVE, 0.15);
      }
      this.scratchBDepth--;
    }
    // keep facing the way it last hopped (for the renderer) while it pauses
    const sp = Math.hypot(p.vx, p.vy) || 1;
    p.vx = (p.vx / sp) * 0.001;
    p.vy = (p.vy / sp) * 0.001;
    p.pierce--;
    if (p.pierce <= 0) {
      p.active = false;
      this.triggerBlast(p.x, p.y, p.blastRadius, p.damage, 'BURN', p.color, p.accentColor);
    }
  }

  /** 천잠빙화검: opens the stance (blossomT) and throws the first ring of ice flowers at once. */
  private castBlossomStance(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    this.blossomDef = def;
    this.blossomStar = star;
    this.blossomDamage = damage;
    this.blossomRange = range;
    this.blossomT = def.evo?.stanceTime ?? 3.0;
    this.emitCast(def, star, this.player.facingAngle, 96);
    this.blossomGap = 0;
    this.throwBlossoms(this.player.facingAngle, false);
  }

  /**
   * One swing's ice flowers: evenly spaced round the hero starting from the swing's facing (turned a little
   * each swing so the rings interleave), all piercing; ★3 flowers freeze briefly (evo.freeze3) and the finisher's end in a frost blast.
   */
  private throwBlossoms(facing: number, finisher: boolean): void {
    const def = this.blossomDef;
    if (!def || this.blossomGap > 0) return;
    this.blossomGap = BLOSSOM_GAP;
    const evo = def.evo;
    const star = this.blossomStar;
    const s3 = star === 3;
    const n = s3 ? (evo?.perSwing3 ?? 5) : (evo?.perSwing ?? def.count) + (star === 2 ? 1 : 0);
    this.blossomPhase += 0.62;
    const a0 = facing + (n > 1 ? this.blossomPhase : 0);
    const radius = s3 ? 17 : 14;
    for (let c = 0; c < n; c++) {
      const a = a0 + (c * Math.PI * 2) / n;
      const p = this.fireProjectile(def, star, a, this.blossomDamage, this.blossomRange, radius, PIERCE_ALL);
      if (!p) break;
      p.x = this.player.x + Math.cos(a) * 26;
      p.y = this.player.y - 14 + Math.sin(a) * 20;
      if (s3 && finisher) {
        p.blastRadius = evo?.blastRadius3 ?? 72;
        p.blastDamage = evo?.blastDamage3 ?? 0.9;
      }
    }
  }

  /** Helper: instant elemental AOE detonation (used by 혈마강시진 & 뇌쇄참수진). */
  private triggerBlast(
    cx: number,
    cy: number,
    radius: number,
    damage: number,
    element: ElementType,
    color: number,
    accent: number
  ): void {
    const ev = this.castEvent;
    ev.fx = element === 'BURN' ? 'BLOOD_SEAL' : 'THUNDER_ORB';
    ev.x = cx;
    ev.y = cy;
    ev.angle = 0;
    ev.radius = radius;
    ev.star = 2;
    ev.color = color;
    ev.accentColor = accent;
    ev.isBurst = true;
    ev.duration = 0.45;
    ev.isEcho = false;
    this.onSkillCast(ev);

    const buf = this.acquireScratchB();
    if (!buf) return;
    const nCount = this.query(cx, cy, radius, buf);
    for (let i = 0; i < nCount; i++) {
      const e = this.enemyAI.pool[buf[i]];
      if (!e.active) continue;
      if (!Collision.checkCircleCircle(cx, cy, radius, e.x, e.y, e.def.radius)) continue;
      this.damageEnemy(e, damage, element, Math.atan2(e.y - cy, e.x - cx), false, false, 240, 0.14);
    }
    this.scratchBDepth--;
  }

  /** AURA / REACTIVE_NOVA: self-centred burst, optionally lingering for several ticks, ★3 echo. */
  private castBurst(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const evo = def.evo;
    const s3 = star === 3;
    const ticks = (s3 ? (evo?.ticks3 ?? evo?.ticks) : evo?.ticks) ?? 1;
    const interval = evo?.tickInterval ?? 0;
    this.emitBurstVisual(def, star, range, ticks > 1 ? ticks * interval + 0.2 : 0, false);
    this.burstHit(def, star, damage, range, this.player.x, this.player.y);
    for (let k = 1; k < ticks; k++) this.queue(1, k * interval, def, star, 0, damage, range, 0, 0, 0, 0);
    if (s3 && evo?.echoDelay3) this.queue(2, evo.echoDelay3, def, star, 0, damage, range, 0, 0, 0, 0);
  }

  /**
   * 이십사수매화검법: the primary finisher (3rd swing) connected at (x, y) — every ready
   * FINISHER_BURST art blooms there (FUSION_TUNING.plumFinisherDamageMult).
   */
  private castFinisherLinked(x: number, y: number): void {
    const eqs = this.equipped;
    for (let s = 0; s < eqs.length; s++) {
      const def = AUX_SKILL_BY_ID[eqs[s].skillId];
      if (!def || def.behavior !== 'FINISHER_BURST') continue;
      if ((this.auxCooldowns.get(def.id) ?? 0) > 0) continue;
      const star = eqs[s].star;
      this.auxCooldowns.set(def.id, this.auxCooldownFor(def, star));
      this.castSingleFinisherBurst(def, star, x, y, FUSION_TUNING.plumFinisherDamageMult);
    }
  }

  private castSingleFinisherBurst(
    def: AuxiliarySkillDef,
    star: 1 | 2 | 3,
    x: number,
    y: number,
    timingMult: number
  ): void {
    const s3 = star === 3;
    const damage = Math.max(
      1,
      Math.round(def.damage * this.stats.attackMultiplier * (s3 ? 1.95 : star === 2 ? 1.35 : 1.0) * timingMult)
    );
    const range = def.range * (s3 ? 1.38 : star === 2 ? 1.15 : 1.0);
    this.emitBurstAt(def, star, x, y, range, false);
    this.emitEffect('PLUM', x, y, s3 ? 1 : 0, 0, range);
    this.burstHit(def, star, damage, range, x, y);
    // 문파 융합 — 자전매화뇌: 매화 폭발 범위 내 적들에게 자색 낙뢰 연쇄 기폭
    if (this.fusionMask & FUSION_BITS.plum_thunder) {
      this.triggerPlumThunder(x, y, range, damage);
    }
    const echo = def.evo?.echoDelay3;
    if (s3 && echo) this.queue(3, echo, def, star, 0, damage, range * 1.25, 0, 0, x, y);
  }

  /** 혈천파쇄권: lob at the densest cluster in range; ★3 rains several lobs round it. */
  private castLob(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const player = this.player;
    const evo = def.evo;
    const s3 = star === 3;
    const poolR = (s3 ? (evo?.poolRadius3 ?? evo?.poolRadius) : evo?.poolRadius) ?? 80;
    let bestX = 0;
    let bestY = 0;
    let bestScore = -1;
    let checked = 0;
    const r2 = range * range;
    const pool = this.enemyAI.pool;
    for (let i = 0; i < this.enemyAI.maxEnemies && checked < 24; i++) {
      const e = pool[i];
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      checked++;
      const score = this.grid.queryRadius(e.x, e.y, poolR) - d2 * 0.000001;
      if (score > bestScore) {
        bestScore = score;
        bestX = e.x;
        bestY = e.y;
      }
    }
    if (bestScore < 0) return;
    const meteors = s3 ? (evo?.meteors3 ?? 3) : 1;
    for (let m = 0; m < meteors; m++) {
      let tx = bestX;
      let ty = bestY;
      if (m > 0) {
        const a = (m / (meteors - 1)) * Math.PI * 2 + 0.6;
        tx += Math.cos(a) * poolR * 0.9;
        ty += Math.sin(a) * poolR * 0.9;
      }
      const dx = tx - player.x;
      const dy = ty - player.y;
      const dist = Math.max(20, Math.sqrt(dx * dx + dy * dy));
      const angle = Math.atan2(dy, dx);
      if (m === 0) this.emitCast(def, star, angle, 13);
      const p = this.fireProjectile(def, star, angle, damage, dist, s3 ? 15 : 12, 1);
      if (p) {
        p.noContact = true;
        p.poolRadius = poolR;
        p.life = dist / def.projectileSpeed + m * 0.12;
        // how far it really travels (the stagger adds flight time) — MartialArtFX lands its arc there
        p.arcD0 = p.life * def.projectileSpeed;
      }
    }
  }

  /** 무영쾌검·일섬: a long piercing cut along the hero's facing (★2 twin cuts, ★3 a 十 cross). */
  private castLine(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const evo = def.evo;
    const s3 = star === 3;
    const base = this.player.facingAngle;
    const dirs = s3 && evo?.cross3 ? 4 : 1;
    const pierce = s3 ? (evo?.pierce3 ?? PIERCE_ALL) : (evo?.basePierce ?? 3) + (star === 2 ? 1 : 0);
    const radius = s3 ? (evo?.radius3 ?? 15) : 12;
    this.emitCast(def, star, base, radius);
    for (let d = 0; d < dirs; d++) {
      const a = base + d * (Math.PI / 2);
      // ★3 cross: the back and side flashes hit for a fraction of the forward one
      const dmg = d === 0 ? damage : Math.round(damage * (evo?.crossDamage3 ?? 1));
      // ★2 twin cuts; ★3 keeps the forward twin cuts too (a single forward line made ★3 weaker than ★2)
      const perDir = star === 2 || (s3 && d === 0) ? 2 : 1;
      for (let c = 0; c < perDir; c++) {
        this.fireProjectile(def, star, a + (c - (perDir - 1) * 0.5) * 0.09, dmg, range, radius, pierce);
      }
    }
    // 문파 융합 — 빙화폭풍진: 일섬 시전 시 사방으로 얼음꽃 검기 4송이 관통 비산
    if (this.fusionMask & FUSION_BITS.lotus_gale) {
      const lotusDef = AUX_SKILL_BY_ID.outland_frost_lotus;
      if (lotusDef) {
        const petalDmg = Math.round(damage * 0.72);
        for (let k = 0; k < 4; k++) {
          const p = this.fireProjectile(lotusDef, star, base + Math.PI * 0.25 + k * (Math.PI * 0.5), petalDmg, 360, 14, PIERCE_ALL);
          if (p) {
            p.vx = Math.cos(base + Math.PI * 0.25 + k * (Math.PI * 0.5)) * 460;
            p.vy = Math.sin(base + Math.PI * 0.25 + k * (Math.PI * 0.5)) * 460;
            p.life = 0.75;
          }
        }
      }
    }
  }

  /** Fills pickIdx with up to `n` distinct enemies within `range` (nearest first); returns how many. */
  private pickNearest(x: number, y: number, range: number, n: number, statusOnly: boolean, skipFirst: number): number {
    const idx = this.pickIdx;
    const dd = this.pickD;
    let k = skipFirst;
    const r2 = range * range;
    const pool = this.enemyAI.pool;
    for (let i = 0; i < this.enemyAI.maxEnemies; i++) {
      const e = pool[i];
      if (!e.active) continue;
      if (statusOnly && e.statusEffect === 'NONE') continue;
      let taken = false;
      for (let j = 0; j < skipFirst; j++) if (idx[j] === i) taken = true;
      if (taken) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      if (k < n) {
        idx[k] = i;
        dd[k] = d2;
        k++;
      } else {
        // replace the farthest pick if this one is nearer
        let far = skipFirst;
        for (let j = skipFirst + 1; j < n; j++) if (dd[j] > dd[far]) far = j;
        if (d2 < dd[far]) {
          idx[far] = i;
          dd[far] = d2;
        }
      }
    }
    return k;
  }

  /** 만천화우: one needle per different enemy (extra needles double up on the nearest). */
  private castVolley(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const player = this.player;
    const evo = def.evo;
    const s3 = star === 3;
    const n = Math.min(MAX_NEEDLES, s3 ? (evo?.count3 ?? 10) : def.count + (star === 2 ? 1 : 0));
    const found = this.pickNearest(player.x, player.y, range, 1, false, 0);
    const radius = s3 ? (evo?.radius3 ?? 13) : 10;
    const pierce = s3 ? 2 : 1;
    this.emitCast(def, star, found > 0 ? this.angleTo(this.pickIdx[0]) : player.facingAngle, radius);
    if (found === 0) {
      // nobody in range: a straight fan ahead
      for (let c = 0; c < n; c++) this.fireProjectile(def, star, player.facingAngle + (c - (n - 1) * 0.5) * 0.16, damage, range * 1.15, radius, pierce);
    } else {
      // 만천화우: the first needle drops onto the nearest enemy; the rest rain down on the floor round it
      // (a patch of poison rain, not a homing volley — they strike whoever stands where they land)
      const idx = this.pickIdx[0];
      const target = this.enemyAI.pool[idx];
      const cx = target.x;
      const cy = target.y;
      const spread = s3 ? NEEDLE_SPREAD3 : NEEDLE_SPREAD;
      for (let c = 0; c < n; c++) {
        let hx = cx;
        let hy = cy;
        if (c > 0) {
          const a = Math.random() * Math.PI * 2;
          const r = spread * Math.sqrt(0.08 + 0.92 * Math.random());
          hx = cx + Math.cos(a) * r;
          hy = cy + Math.sin(a) * r * 0.75;
        }
        const p = this.fireProjectile(def, star, Math.atan2(hy - player.y, hx - player.x), damage, range * 1.15, radius, pierce);
        if (!p) break;
        p.homeIdx = c === 0 ? idx : NEEDLE_GROUND;
        p.homeX = hx;
        p.homeY = hy;
        // each needle is thrown a touch slower than the last, so they patter down one after another
        p.speed *= 1 - c * 0.035;
        p.arcD0 = Math.max(1, Math.hypot(hx - player.x, hy - player.y));
        // fly until it lands, however the target runs (a safety cap only)
        p.life = THROWN_NEEDLE_MAX_LIFE;
      }
    }
    // 문파 융합 — 풍독선풍: 태극 기류가 독침을 재가속해 사방 360° 관통 독풍침 6발 추가 방사
    if (this.fusionMask & FUSION_BITS.gale_venom) {
      const galeDmg = Math.round(damage * 0.65);
      const a0 = this.orbitPhase;
      for (let g = 0; g < 6; g++) {
        const gp = this.fireProjectile(def, star, a0 + (g / 6) * Math.PI * 2, galeDmg, range * 0.95, 11, 2);
        if (!gp) break;
        gp.element = 'WIND';
      }
    }
  }

  /**
   * 만천화우 needle in flight: steer at the target (or where it fell), and land on it — one sure hit, the ★3
   * paralysis, and a burst of venom. The arc itself is only drawn (MartialArtFX); on the ground it runs straight.
   */
  private stepThrownNeedle(p: ProjectileInstance, dt: number): void {
    const ground = p.homeIdx === NEEDLE_GROUND;
    let target = this.enemyAI.pool[ground ? 0 : p.homeIdx];
    if (!ground && target.active) {
      p.homeX = target.x;
      p.homeY = target.y;
    }
    p.age += dt;
    const dx = p.homeX - p.x;
    const dy = p.homeY - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const step = p.speed * dt;
    if (d > step) {
      p.vx = (dx / d) * p.speed;
      p.vy = (dy / d) * p.speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const flown = p.age * p.speed;
      p.arcU = flown / (flown + d - step);
      return;
    }
    p.x = p.homeX;
    p.y = p.homeY;
    p.arcU = 1;
    if (ground) {
      // a needle that fell on the floor strikes the enemy nearest where it landed, if any stands there
      let best = -1;
      let bestD = Infinity;
      const count = this.grid.queryRadius(p.x, p.y, NEEDLE_LAND_R + 40);
      for (let i = 0; i < count; i++) {
        const idx = this.grid.queryResult[i];
        const e = this.enemyAI.pool[idx];
        if (!e.active) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const dd = dx * dx + dy * dy;
        const reach = NEEDLE_LAND_R + e.def.radius;
        if (dd <= reach * reach && dd < bestD) {
          bestD = dd;
          best = idx;
        }
      }
      if (best < 0) {
        this.emitEffect('VENOM', p.x, p.y, 0, 0, 12);
        p.homeIdx = -1;
        this.endProjectile(p);
        return;
      }
      target = this.enemyAI.pool[best];
    }
    let paralysed = false;
    if (target.active) {
      const isCrit = Math.random() < this.stats.critChance + ((this.stats.bloodBondTier ?? 0) >= 2 ? 0.1 : 0);
      this.hitFx = p.fx;
      const critMult = COMBAT_RULES.critMultiplier + (this.stats.critMultiplierBonus ?? 0);
      this.damageEnemy(target, isCrit ? Math.round(p.damage * critMult) : p.damage, p.element, Math.atan2(p.vy, p.vx), isCrit, true);
      this.hitFx = null;
      if (p.freeze > 0 && target.active) {
        target.stunTimer = Math.max(target.stunTimer, WeaponSystem.ccFor(target, p.freeze));
        paralysed = true;
      }
    }
    this.emitEffect('VENOM', p.x, p.y, paralysed ? 1 : 0, 0, target.def.radius);
    p.homeIdx = -1;
    this.endProjectile(p);
  }

  /** 구천뇌격: instant bolts from the sky, enemies carrying 내상 / 결빙 first (★3: three, each forking). */
  private castSky(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const player = this.player;
    const evo = def.evo;
    const s3 = star === 3;
    const n = Math.min(MAX_CHAIN, s3 ? (evo?.count3 ?? 3) : star === 2 ? 2 : 1);
    let found = this.pickNearest(player.x, player.y, range, n, true, 0);
    if (found < n) found = this.pickNearest(player.x, player.y, range, n, false, found);
    if (found === 0) return;
    // copy: damage can run synergy queries that reuse nothing here, but chains reuse chainPicked
    const skyCritChance = this.stats.critChance + ((this.stats.bloodBondTier ?? 0) >= 2 ? 0.1 : 0);
    const skyCritMult = COMBAT_RULES.critMultiplier + (this.stats.critMultiplierBonus ?? 0);
    for (let t = 0; t < found; t++) {
      const idx = this.pickIdx[t];
      const target = this.enemyAI.pool[idx];
      if (!target.active) continue;
      const tx = target.x;
      const ty = target.y;
      this.emitEffect('SKY_BOLT', tx + 30, ty - 300, tx, ty, target.def.radius);
      const isCrit = Math.random() < skyCritChance;
      this.damageEnemy(
        target,
        isCrit ? Math.round(damage * skyCritMult) : damage,
        'THUNDER',
        Math.PI / 2,
        isCrit,
        false,
        HIT_FEEL_RULES.defaultKnockback,
        0.12
      );
      if (s3 && evo?.chain3) {
        this.chainFrom(tx, ty, idx, evo.chain3, evo.chainRange ?? 170, evo.chainRange ?? 170, Math.round(damage * (evo.chainDamage ?? 0.6)), 1, 'THUNDER', 0.1);
      }
    }
    this.emitCast(def, star, -Math.PI / 2, 0);
  }

  /** 백보신권·뇌전: lightning from the hero through the nearest enemies, hop by hop (★3: ends in a blast). */
  private castChain(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const evo = def.evo;
    const s3 = star === 3;
    const hops = s3 ? (evo?.jumps3 ?? 7) : (evo?.jumps ?? 4) + (star === 2 ? 1 : 0);
    const hopRange = evo?.chainRange ?? 170;
    const end = this.chainFrom(
      this.player.x,
      this.player.y - 20,
      -1,
      hops,
      range,
      hopRange,
      damage,
      evo?.chainDamage ?? 0.85,
      def.element,
      evo?.chainStagger ?? 0.15,
      CHAIN_LOOK_FIST
    );
    if (end < 0) return;
    this.emitCast(def, star, this.player.facingAngle, 10);
    if (s3 && evo?.blastRadius3) {
      // the blue thunder orb bursts out of the last enemy
      this.blastAt(this.lastChainX, this.lastChainY, evo.blastRadius3, Math.round(damage * (evo.blastDamage3 ?? 0.8)), def.element);
    }
  }

  /** 어검술·묵룡: swords circle the hero for a moment, then launch (launchOrbitSword). */
  private castOrbit(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const evo = def.evo;
    const s3 = star === 3;
    const n = s3 ? (evo?.count3 ?? 6) : def.count + (star === 2 ? 1 : 0);
    const pierce = s3 ? (evo?.pierce3 ?? PIERCE_ALL) : (evo?.basePierce ?? 2) + (star === 2 ? 1 : 0);
    const radius = s3 ? 14 : 11;
    const orbitR = (evo?.orbitRadius ?? 54) * (s3 ? 1.25 : 1);
    const orbitT = evo?.orbitTime ?? 1.25;
    this.orbitPhase += 1.3;
    this.emitCast(def, star, this.player.facingAngle, radius);
    for (let k = 0; k < n; k++) {
      const p = this.fireProjectile(def, star, 0, damage, range, radius, pierce);
      if (!p) break;
      p.orbitA = this.orbitPhase + (k / n) * Math.PI * 2;
      p.orbitR = orbitR;
      p.orbitT = orbitT + k * 0.07;
      p.x = this.player.x + Math.cos(p.orbitA) * orbitR;
      p.y = this.player.y - 18 + Math.sin(p.orbitA) * orbitR * ORBIT_SQUASH;
    }
  }

  /**
   * An orbiting sword leaves the circle along its orbit tangent (keeping the spin's momentum) and bends toward
   * the enemy nearest to it over SWORD_STEER_T (steerSword); with none in reach it curls straight outward.
   */
  private launchOrbitSword(p: ProjectileInstance): void {
    p.orbitT = 0;
    let angle = p.orbitA;
    let target = -1;
    let best = (p.life * p.speed) * (p.life * p.speed);
    const pool = this.enemyAI.pool;
    for (let i = 0; i < this.enemyAI.maxEnemies; i++) {
      const e = pool[i];
      if (!e.active) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) {
        best = d2;
        angle = Math.atan2(dy, dx);
        target = i;
      }
    }
    // leave along the tangent at the orbit's own speed, then speed up while turning
    const tl = Math.hypot(p.vx, p.vy) || 1;
    const v0 = ORBIT_SPIN * p.orbitR;
    p.vx = (p.vx / tl) * v0;
    p.vy = (p.vy / tl) * v0;
    p.steerIdx = target;
    p.orbitA = angle; // after launch: the heading to hold if the target dies mid-turn
    p.steerT = SWORD_STEER_T;
    p.life += SWORD_STEER_T * 0.5;
    // 문파 융합 — 천독검우: 비검 발사 시 좌우로 맹독침 2발을 흩뿌림
    if (this.fusionMask & FUSION_BITS.venom_swords) {
      const needleDef = AUX_SKILL_BY_ID.ice_needle;
      if (needleDef) {
        const ndmg = Math.round(p.damage * 0.55);
        for (let s = -1; s <= 1; s += 2) {
          const np = this.fireProjectile(needleDef, p.star, angle + s * 0.24, ndmg, 320, 10, 1);
          if (!np) break;
          np.x = p.x;
          np.y = p.y;
        }
      }
    }
  }

  /** 어검술 launch turn: rotate the velocity toward the target at SWORD_TURN rad/s and ease up to full speed. */
  private steerSword(p: ProjectileInstance, dt: number): void {
    p.steerT -= dt;
    let want = p.orbitA;
    if (p.steerIdx >= 0) {
      const e = this.enemyAI.pool[p.steerIdx];
      if (e.active) want = Math.atan2(e.y - p.y, e.x - p.x);
      else p.steerIdx = -1;
    }
    p.orbitA = want;
    const cur = Math.atan2(p.vy, p.vx);
    let diff = want - cur;
    if (diff > Math.PI) diff -= Math.PI * 2;
    else if (diff < -Math.PI) diff += Math.PI * 2;
    const step = SWORD_TURN * dt;
    const a = cur + (diff > step ? step : diff < -step ? -step : diff);
    let sp = Math.hypot(p.vx, p.vy);
    sp += (p.speed - sp) * Math.min(1, SWORD_ACCEL * dt);
    if (p.steerT <= 0) {
      p.steerT = 0;
      sp = p.speed;
    }
    p.vx = Math.cos(a) * sp;
    p.vy = Math.sin(a) * sp;
  }

  private angleTo(idx: number): number {
    const e = this.enemyAI.pool[idx];
    return Math.atan2(e.y - this.player.y, e.x - this.player.x);
  }

  private enemyWithin(x: number, y: number, r: number): boolean {
    const count = this.grid.queryRadius(x, y, r);
    for (let i = 0; i < count; i++) {
      const e = this.enemyAI.pool[this.grid.queryResult[i]];
      if (!e.active) continue;
      if (Collision.checkCircleCircle(x, y, r, e.x, e.y, e.def.radius)) return true;
    }
    return false;
  }

  /** Muzzle-style cast visual at the hero (projectile-type arts). */
  private emitCast(def: AuxiliarySkillDef, star: 1 | 2 | 3, angle: number, radius: number): void {
    const cast = this.castEvent;
    cast.fx = def.fx;
    cast.x = this.player.x;
    cast.y = this.player.y;
    cast.star = star;
    cast.color = def.color;
    cast.accentColor = def.accentColor;
    cast.angle = angle;
    cast.radius = radius;
    cast.isBurst = false;
    cast.duration = 0;
    cast.isEcho = false;
    this.onSkillCast(cast);
  }

  private queue(
    kind: number,
    t: number,
    def: AuxiliarySkillDef,
    star: 1 | 2 | 3,
    angle: number,
    damage: number,
    range: number,
    radius: number,
    pierce: number,
    x: number,
    y: number
  ): void {
    for (let i = 0; i < MAX_PENDING; i++) {
      const q = this.pending[i];
      if (q.active) continue;
      q.active = true;
      q.t = t;
      q.kind = kind;
      q.def = def;
      q.star = star;
      q.angle = angle;
      q.damage = damage;
      q.range = range;
      q.radius = radius;
      q.pierce = pierce;
      q.x = x;
      q.y = y;
      return;
    }
  }

  private emitBurstVisual(def: AuxiliarySkillDef, star: 1 | 2 | 3, range: number, duration: number, echo: boolean): void {
    this.emitBurstAt(def, star, this.player.x, this.player.y, range, echo, duration);
  }

  private emitBurstAt(
    def: AuxiliarySkillDef,
    star: 1 | 2 | 3,
    x: number,
    y: number,
    range: number,
    echo: boolean,
    duration = 0
  ): void {
    const cast = this.castEvent;
    cast.fx = def.fx;
    cast.x = x;
    cast.y = y;
    cast.star = star;
    cast.color = def.color;
    cast.accentColor = def.accentColor;
    cast.angle = this.player.facingAngle;
    cast.radius = range;
    cast.isBurst = true;
    cast.duration = duration;
    cast.isEcho = echo;
    this.onSkillCast(cast);
  }

  /** One damage pulse of a burst centred on (cx, cy), with its ★3 knockback / root / projectile deflect. */
  private burstHit(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number, cx: number, cy: number): void {
    const s3 = star === 3;
    const knock = s3 ? (def.evo?.knockback3 ?? 0) : 0;
    const root = s3 ? (def.evo?.root3 ?? 0) : 0;
    let rootVisuals = 0;
    const count = this.query(cx, cy, range, this.scratchA);
    for (let i = 0; i < count; i++) {
      const enemy = this.enemyAI.pool[this.scratchA[i]];
      if (!enemy.active) continue;
      if (!Collision.checkCircleCircle(cx, cy, range, enemy.x, enemy.y, enemy.def.radius)) continue;
      const angle = Math.atan2(enemy.y - cy, enemy.x - cx);
      const isCrit = Math.random() < this.stats.critChance + ((this.stats.bloodBondTier ?? 0) >= 2 ? 0.1 : 0);
      // ★3 knockback3 (px) becomes an extra slide of the same total distance
      const slide = HIT_FEEL_RULES.defaultKnockback + knock * HIT_FEEL_RULES.knockbackDecay;
      this.damageEnemy(
        enemy,
        isCrit ? Math.round(damage * (COMBAT_RULES.critMultiplier + (this.stats.critMultiplierBonus ?? 0))) : damage,
        def.element,
        angle,
        isCrit,
        false,
        slide
      );
      if (!enemy.active) continue;
      if (root > 0) {
        const rootFor = WeaponSystem.ccFor(enemy, root);
        enemy.rootTimer = Math.max(enemy.rootTimer, rootFor);
        if (rootVisuals < 10) {
          rootVisuals++;
          this.emitEffect('ROOT', enemy.x, enemy.y, rootFor, 0, enemy.def.radius);
        }
      }
    }
    if (def.behavior === 'AURA' && (this.fusionMask & FUSION_BITS.toxic_taiji)) {
      // 문파 융합 — 독화태극진: 회전 검기 펄스마다 화독 불길 추가 타격 + 4펄스마다 발밑 소형 혈기 장판
      const burnDmg = Math.max(1, Math.round(damage * 0.75));
      for (let i = 0; i < count; i++) {
        const enemy = this.enemyAI.pool[this.scratchA[i]];
        if (!enemy.active) continue;
        if (!Collision.checkCircleCircle(cx, cy, range, enemy.x, enemy.y, enemy.def.radius)) continue;
        this.damageEnemy(enemy, burnDmg, 'BURN', Math.atan2(enemy.y - cy, enemy.x - cx), false, false, 0);
      }
      this.auraFusionTick++;
      if (this.auraFusionTick % 4 === 0) {
        this.openPoolAt(cx, cy, 68, Math.max(1, Math.round(damage * 2.2)), 1.6, this.player.facingAngle);
      }
    }
    if (s3 && def.evo?.deflect3) {
      // 태극혜검진 ★3: the qi wall swallows enemy shots inside it
      const shots = this.enemyAI.enemyProjectiles;
      const r2 = range * range;
      for (let i = 0; i < shots.length; i++) {
        const sp = shots[i];
        if (!sp.active) continue;
        const dx = sp.x - cx;
        const dy = sp.y - cy;
        if (dx * dx + dy * dy <= r2) {
          sp.active = false;
          this.emitEffect('DEFLECT', sp.x, sp.y, 0, 0, 22);
        }
      }
    }
  }

  /** 문파 융합 — 자전매화뇌: 매화 폭발 범위 내 가장 가까운 적에게 자색 낙뢰 기폭. */
  private triggerPlumThunder(x: number, y: number, range: number, baseDamage: number): void {
    const found = this.pickNearest(x, y, range, FUSION_TUNING.plumThunderBolts, false, 0);
    const dmg = Math.round(baseDamage * FUSION_TUNING.plumThunderDamageMult);
    for (let t = 0; t < found; t++) {
      const target = this.enemyAI.pool[this.pickIdx[t]];
      if (!target.active) continue;
      this.emitEffect('SKY_BOLT', target.x + 24, target.y - 260, target.x, target.y, target.def.radius);
      this.damageEnemy(target, dmg, 'THUNDER', Math.PI / 2, false, false, HIT_FEEL_RULES.defaultKnockback, 0.1);
    }
  }

  private fireProjectile(
    def: AuxiliarySkillDef,
    star: 1 | 2 | 3,
    angle: number,
    damage: number,
    range: number,
    radius: number,
    pierce: number
  ): ProjectileInstance | null {
    const s3 = star === 3;
    const evo = def.evo;
    const speed = def.projectileSpeed > 0 ? def.projectileSpeed : 600;
    for (let i = 0; i < this.maxProjectiles; i++) {
      const p = this.projectiles[i];
      if (p.active) continue;
      p.active = true;
      p.x = this.player.x;
      p.y = this.player.y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.speed = speed;
      p.radius = radius;
      p.damage = damage;
      p.element = def.element;
      p.color = def.color;
      p.accentColor = def.accentColor;
      p.fx = def.fx;
      p.star = star;
      p.age = 0;
      p.seed = Math.random();
      p.life = range / speed;
      p.pierce = pierce;
      p.freeze = s3 ? (evo?.freeze3 ?? 0) : 0;
      p.chain = 0;
      p.chainRange = evo?.chainRange ?? 0;
      p.chainDamage = evo?.chainDamage ?? 0;
      p.blastRadius = 0;
      p.blastDamage = 0;
      p.hitCount = 0;
      p.noContact = false;
      p.poolRadius = 0;
      p.orbitT = 0;
      p.orbitA = 0;
      p.orbitR = 0;
      p.homeIdx = -1;
      p.arcD0 = 0;
      p.arcU = 0;
      p.steerIdx = -1;
      p.steerT = 0;
      return p;
    }
    return null;
  }

  /** Removes a projectile: a 혈천파쇄권 lob explodes and opens a burning pool where it lands. */
  private endProjectile(p: ProjectileInstance): void {
    p.active = false;
    if (p.poolRadius > 0) {
      this.blastAt(p.x, p.y, p.poolRadius * 0.85, p.damage, p.element);
      this.openPool(p);
      return;
    }
    if (p.blastRadius > 0) this.blastAt(p.x, p.y, p.blastRadius, Math.round(p.damage * p.blastDamage), p.element);
  }

  private openPool(p: ProjectileInstance): void {
    const def = AUX_SKILL_BY_ID.fire_palm;
    const evo = def?.evo;
    this.openPoolAt(
      p.x,
      p.y,
      p.poolRadius,
      Math.max(1, Math.round(p.damage * (evo?.poolTickDamage ?? 0.35))),
      evo?.poolDuration ?? 2.2,
      Math.atan2(p.vy, p.vx),
      p.element
    );
  }

  private openPoolAt(
    x: number,
    y: number,
    radius: number,
    tickDamage: number,
    duration: number,
    heading: number,
    element: ElementType = 'BURN'
  ): void {
    const evo = AUX_SKILL_BY_ID.fire_palm?.evo;
    for (let i = 0; i < MAX_POOLS; i++) {
      const z = this.pools[i];
      if (z.active) continue;
      z.active = true;
      z.x = x;
      z.y = y;
      z.radius = radius;
      z.life = duration;
      z.interval = evo?.poolTick ?? 0.4;
      z.tick = z.interval;
      z.damage = tickDamage;
      z.element = element;
      this.emitEffect('POOL', z.x, z.y, z.life, heading, z.radius);
      return;
    }
  }

  /** Round explosion damaging everything inside (orb blast / lob impact). */
  private blastAt(x: number, y: number, r: number, dmg: number, element: ElementType): void {
    this.emitEffect('ORB_BLAST', x, y, element === 'BURN' ? 1 : element === 'CHILL' ? 2 : 0, 0, r);
    const buf = this.acquireScratchB();
    if (!buf) return;
    const count = this.query(x, y, r, buf);
    for (let i = 0; i < count; i++) {
      const enemy = this.enemyAI.pool[buf[i]];
      if (!enemy.active) continue;
      if (Collision.checkCircleCircle(x, y, r, enemy.x, enemy.y, enemy.def.radius)) {
        this.damageEnemy(enemy, dmg, element, Math.atan2(enemy.y - y, enemy.x - x), false, false);
      }
    }
    this.scratchBDepth--;
  }

  private lastChainX = 0;
  private lastChainY = 0;

  /**
   * Lightning hopping from (x, y) to the nearest unhit enemy, `hops` times (first hop within
   * `firstRange`, then `range`), damage × `falloff` per hop. Returns the last enemy index (-1 if none);
   * its position is left in lastChainX / lastChainY.
   */
  private chainFrom(
    x: number,
    y: number,
    fromIdx: number,
    hops: number,
    firstRange: number,
    range: number,
    damage: number,
    falloff: number,
    element: ElementType,
    stagger: number,
    look = CHAIN_LOOK_SKY
  ): number {
    const picked = this.chainPicked;
    const n = Math.min(MAX_CHAIN, hops);
    let cx = x;
    let cy = y;
    let pickedCount = 0;
    let dmg = damage;
    let last = -1;
    for (let hop = 0; hop < n; hop++) {
      const r = hop === 0 ? firstRange : range;
      let best = -1;
      let bestD = r * r;
      const count = this.grid.queryRadius(cx, cy, r);
      for (let i = 0; i < count; i++) {
        const idx = this.grid.queryResult[i];
        if (idx === fromIdx) continue;
        const e = this.enemyAI.pool[idx];
        if (!e.active) continue;
        let taken = false;
        for (let k = 0; k < pickedCount; k++) if (picked[k] === idx) taken = true;
        if (taken) continue;
        const dx = e.x - cx;
        const dy = e.y - cy;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
      if (best < 0) break;
      picked[pickedCount++] = best;
      const target = this.enemyAI.pool[best];
      // radius carries the look: violet sky lightning, or 백보신권's blue — its first hop is the punch itself
      const style = look === CHAIN_LOOK_SKY ? CHAIN_FX_VIOLET : hop === 0 && fromIdx < 0 ? CHAIN_FX_FIST : CHAIN_FX_BLUE;
      this.emitEffect('CHAIN', cx, cy, target.x, target.y, style);
      const angle = Math.atan2(target.y - cy, target.x - cx);
      cx = target.x;
      cy = target.y;
      last = best;
      this.lastChainX = cx;
      this.lastChainY = cy;
      if (look === CHAIN_LOOK_FIST) this.hitFx = 'THUNDER_ORB'; // blue sparks, not 구천뇌격's violet
      this.damageEnemy(target, Math.max(1, Math.round(dmg)), element, angle, false, false, HIT_FEEL_RULES.defaultKnockback, stagger);
      this.hitFx = null;
      dmg *= falloff;
    }
    return last;
  }

  // ───────────────────────────── helpers ─────────────────────────────

  /** Grid query copied into `out`; returns the count. */
  /** Blast buffer for the current nesting depth; null past the stack (that deeply nested blast is skipped). */
  private acquireScratchB(): Int32Array | null {
    if (this.scratchBDepth >= this.scratchBStack.length) return null;
    return this.scratchBStack[this.scratchBDepth++];
  }

  private query(x: number, y: number, r: number, out: Int32Array): number {
    const n = Math.min(this.grid.queryRadius(x, y, r), out.length);
    const src = this.grid.queryResult;
    for (let i = 0; i < n; i++) out[i] = src[i];
    return n;
  }

  private static alreadyHit(p: ProjectileInstance, idx: number): boolean {
    const n = Math.min(p.hitCount, HIT_MEMORY);
    for (let k = 0; k < n; k++) if (p.hitIds[k] === idx) return true;
    return false;
  }

  /** Stun / freeze / root length for this enemy (bosses only feel a fraction). */
  private static ccFor(enemy: EnemyInstance, seconds: number): number {
    return enemy.def.isBoss ? seconds * COMBAT_RULES.bossCcMultiplier : seconds;
  }

  /** One swing of the primary weapon's 연타: sector hit toward the current facing. */
  private primarySwing(
    weapon: PrimaryWeaponDef,
    stats: CombatStatModifiers,
    enemyAI: EnemyAI,
    onSlashVisual: (ev: SlashVisualEvent) => void,
    onHeavyHitStop: (duration: number, shakeDuration: number, shakeIntensity: number) => void
  ): void {
    const player = this.player;
    const steps = PRIMARY_COMBO.damageSteps;
    const step = Math.min(this.comboStep, steps.length - 1);
    const isFinisher = step === steps.length - 1;
    // 흘리기(Just Dodge) 심안 상태: 다음 주무기 1타가 파갑 일섬(破甲一閃)으로 강화!
    const isArmorBreak = player.mindEyeRemaining > 0;
    if (isArmorBreak) {
      player.mindEyeRemaining = 0;
    }

    const feel = PRIMARY_HIT_FEEL[weapon.id] || PRIMARY_HIT_FEEL[DEFAULT_PRIMARY_WEAPON];
    const knock = isArmorBreak ? feel.finisherKnockback * 1.35 : isFinisher ? feel.finisherKnockback : feel.knockback;
    const stagger = isArmorBreak ? Math.max(0.35, feel.finisherStagger * 1.3) : isFinisher ? feel.finisherStagger : feel.stagger;
    const rangeMult = stats.weaponRangeMult ?? 1.0;
    const reach = (isArmorBreak ? weapon.range * PARRY_TIMING_RULES.armorBreakRangeMult : weapon.range) * rangeMult;
    const arc = isArmorBreak ? Math.min(Math.PI * 1.35, weapon.arcAngle * 1.35) : weapon.arcAngle;
    const finisherBonus = isFinisher ? (stats.finisherDamageMult ?? 1.0) : 1.0;
    const critMultBonus = stats.critMultiplierBonus ?? 0;
    const bloodCritBonus = (stats.bloodBondTier ?? 0) >= 2 ? 0.1 : 0;
    const armorBreakBonusCrit = (stats.dodgeSkillReset ?? 0) > 0 ? PARRY_TIMING_RULES.armorBreakBonusCritMult : 0;
    // 파갑 일섬은 경타(0.45)가 아닌 무기 전력을 실은 일격으로 발동 (권·창 보정 포함)
    const stepWeight = isArmorBreak
      ? weapon.id === 'fist'
        ? 1.65
        : weapon.id === 'spear'
          ? 1.3
          : 1.0
      : steps[step];

    // 천잠빙화검: every swing in the stance throws a ring of ice-flower sword qi
    if (this.blossomDef) this.throwBlossoms(player.facingAngle, isFinisher || isArmorBreak);

    this.slashEvent.comboStep = step;
    this.emitSlash(
      onSlashVisual,
      isArmorBreak ? 'ARMOR_BREAK' : 'PRIMARY',
      weapon.id,
      player.facingAngle,
      reach,
      arc,
      isArmorBreak ? 0xd91c12 : weapon.color,
      isArmorBreak ? 0.36 : 0.22
    );

    const count = this.query(player.x, player.y, reach + 45, this.scratchA);
    // 도법 고유 패시브 「패왕검기」: 3타 마무리 적중 수에 따라 피해 보너스 및 3명+ 적중 시 진기 +12
    let saberFinisherCount = 0;
    if (weapon.id === 'saber' && isFinisher) {
      for (let i = 0; i < count; i++) {
        const enemy = enemyAI.pool[this.scratchA[i]];
        if (!enemy.active) continue;
        if (
          Collision.checkSectorCircle(
            player.x,
            player.y,
            reach,
            player.facingAngle,
            arc,
            enemy.x,
            enemy.y,
            enemy.def.radius
          )
        ) {
          saberFinisherCount++;
        }
      }
    }
    const saberCleaveMult =
      saberFinisherCount > 0
        ? 1 +
          Math.min(WEAPON_PASSIVE_RULES.saberCleaveMaxHits, saberFinisherCount) *
            WEAPON_PASSIVE_RULES.saberCleavePerHit
        : 1.0;

    let hitCrit = false;
    let hitAny = false;
    let sumX = 0;
    let sumY = 0;
    let hits = 0;
    this.finisherActive = isFinisher || isArmorBreak;
    for (let i = 0; i < count; i++) {
      const enemy = enemyAI.pool[this.scratchA[i]];
      if (!enemy.active) continue;
      const hit = Collision.checkSectorCircle(
        player.x,
        player.y,
        reach,
        player.facingAngle,
        arc,
        enemy.x,
        enemy.y,
        enemy.def.radius
      );
      if (hit) {
        hitAny = true;
        sumX += enemy.x;
        sumY += enemy.y;
        hits++;

        // 창법 고유 패시브 「일점돌파」: 180px+ 끝자락 스윗스팟 타격 시 치명 +25%, 철갑 방패 관통 (+35% 피해)
        let critBonus = bloodCritBonus;
        let shieldPierceMult = 1.0;
        let pierceShield = isArmorBreak;
        if (weapon.id === 'spear') {
          const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
          if (dist >= WEAPON_PASSIVE_RULES.spearSweetSpotRange) {
            critBonus += WEAPON_PASSIVE_RULES.spearSweetSpotCritBonus;
            if (enemy.def.frontShieldReduction) {
              shieldPierceMult = WEAPON_PASSIVE_RULES.spearShieldBonusMult;
              pierceShield = true;
            }
          }
        }

        const isCrit = isArmorBreak || Math.random() < stats.critChance + critBonus;
        if (isCrit) hitCrit = true;
        const critMult = isArmorBreak
          ? PARRY_TIMING_RULES.armorBreakCritMult + armorBreakBonusCrit + critMultBonus
          : isCrit
            ? COMBAT_RULES.critMultiplier + critMultBonus
            : 1.0;
        const dmg = Math.round(
          weapon.damage *
            stepWeight *
            stats.attackMultiplier *
            critMult *
            finisherBonus *
            saberCleaveMult *
            shieldPierceMult
        );
        // 심안파갑 · 오행 심법: 파갑 일섬 적중 시 강제 내상/결빙 부여
        const elem: ElementType =
          isArmorBreak && (stats.mindEyeStatusApply ?? 0) > 0
            ? enemy.statusEffect === 'BURN'
              ? 'CHILL'
              : 'BURN'
            : 'NONE';
        // push straight away from the swordsman so the crowd fans out from the blade
        const away = Math.atan2(enemy.y - player.y, enemy.x - player.x);
        this.damageEnemy(enemy, dmg, elem, away, isCrit, false, knock, stagger, pierceShield);
        if (isArmorBreak && enemy.active && enemy.def.frontShieldReduction) {
          enemy.stunTimer = Math.max(enemy.stunTimer, WeaponSystem.ccFor(enemy, 1.0));
        }
      }
    }
    this.finisherActive = false;

    if (hitAny) {
      // 도법 「패왕검기」: 3타 마무리 3명+ 적중 시 진기 즉시 수급
      if (weapon.id === 'saber' && isFinisher && saberFinisherCount >= WEAPON_PASSIVE_RULES.saberQiThreshold) {
        player.addQi(WEAPON_PASSIVE_RULES.saberQiGain);
      }
      // 권법 「금강보법」: 3타 마무리 적중 시 1.5초간 이동속도 +12%
      if (weapon.id === 'fist' && isFinisher) {
        player.fistHasteRemaining = WEAPON_PASSIVE_RULES.fistHasteDuration;
      }

      let freeze = isArmorBreak ? HIT_FEEL_RULES.armorBreakHitStop : isFinisher ? feel.finisherHitStop : feel.hitStop;
      if (hitCrit) freeze = Math.max(freeze, HIT_FEEL_RULES.critHitStop);
      // 군중 감쇠: in a 20+ mob every swing freezing the whole screen reads as stutter (파갑 일섬 exempt)
      if (!isArmorBreak && enemyAI.activeCount >= HIT_FEEL_RULES.crowdHitStopEnemyCount) {
        freeze *= HIT_FEEL_RULES.crowdHitStopScale;
      }
      // normal swings & finisher only freeze; 파갑 일섬 adds crisp impact shake
      onHeavyHitStop(freeze, isArmorBreak ? 0.16 : 0, isArmorBreak ? 7 : 0);

      const cx = sumX / hits;
      const cy = sumY / hits;

      if (isArmorBreak) {
        // Beat 2 — 파갑 일섬 적중: 순수 주무기 결정타만 발동 (보조 무공 즉발 제거, 전 무공 쿨 -1.4s + 합격 버프)
        this.refundAllAuxCooldowns(PARRY_TIMING_RULES.armorBreakCooldownRefundSec);
        this.harmonyWindowRemaining = PARRY_TIMING_RULES.harmonyWindowSec;
      } else if (isFinisher) {
        // 주무기 3타 마무리 적중: 전 무공 쿨타임 (무기 쿨 × 0.375) 단축 + 1.4초간 다음 무공 1.25배 「합격」 강화
        // (합격은 마무리 기준 최소 2초 간격 — 빠른 무기가 매 연타 합격을 독점하지 않도록)
        this.refundAllAuxCooldowns(PARRY_TIMING_RULES.finisherCooldownRefundRatio * weapon.cooldown);
        if (this.harmonyFinisherGapRemaining <= 0) {
          this.harmonyWindowRemaining = PARRY_TIMING_RULES.harmonyWindowSec;
          this.harmonyFinisherGapRemaining = PARRY_TIMING_RULES.harmonyFinisherMinGapSec;
        }
        this.castFinisherLinked(cx, cy);
      }
    }
  }

  private emitSlash(
    cb: (ev: SlashVisualEvent) => void,
    kind: 'PRIMARY' | 'COUNTER' | 'AURA' | 'ARMOR_BREAK',
    weaponId: string,
    angle: number,
    radius: number,
    arcAngle: number,
    color: number,
    duration: number
  ): void {
    const ev = this.slashEvent;
    ev.kind = kind;
    ev.weaponId = weaponId;
    ev.x = this.player.x;
    ev.y = this.player.y;
    ev.angle = angle;
    ev.radius = radius;
    ev.arcAngle = arcAngle;
    ev.color = color;
    ev.duration = duration;
    cb(ev);
  }

  private emitEffect(
    kind: EffectVisualKind,
    x: number,
    y: number,
    x2: number,
    y2: number,
    radius: number
  ): void {
    const ev = this.effectEvent;
    ev.kind = kind;
    ev.x = x;
    ev.y = y;
    ev.x2 = x2;
    ev.y2 = y2;
    ev.radius = radius;
    this.onEffectVisual(ev);
  }

  private damageEnemy(
    enemy: EnemyInstance,
    damage: number,
    element: ElementType,
    hitAngle: number,
    isCrit: boolean,
    isProjectile: boolean,
    knockback: number = HIT_FEEL_RULES.defaultKnockback,
    stagger = 0,
    ignoreShield = false
  ): void {
    const player = this.player;
    let finalDamage = damage;

    // 혈천교 결속 「혈마광폭」: 잃은 체력 비례 피해 증폭 (모든 공격 적용)
    const bloodTier = this.stats.bloodBondTier ?? 0;
    if (bloodTier > 0) {
      const missingRatio = Math.max(0, 1 - player.hp / Math.max(1, player.maxHp));
      const bonus = bloodTier >= 2 ? Math.min(0.55, missingRatio * 0.8) : Math.min(0.35, missingRatio * 0.5);
      finalDamage = Math.round(finalDamage * (1 + bonus));
    }

    // 황실 그림자 결속 「황실암살」: 정예/보스 피해 증가
    const impTier = this.stats.imperialBondTier ?? 0;
    if (impTier > 0 && (enemy.def.isBoss || enemy.isEliteAmbush || enemy.affixMask !== 0)) {
      finalDamage = Math.round(finalDamage * (impTier >= 2 ? 1.28 : 1.15));
    }

    // ENM_SHIELD (철갑 역졸): Frontal 120-degree projectile damage reduced by 70% (ignored by 파갑 일섬)
    if (!ignoreShield && isProjectile && enemy.def.frontShieldReduction) {
      const incomingToEnemyFacing = Math.abs(Collision.normalizeAngle(hitAngle + Math.PI - enemy.facingAngle));
      if (incomingToEnemyFacing <= Math.PI / 3) {
        finalDamage = Math.max(1, Math.round(finalDamage * (1 - enemy.def.frontShieldReduction)));
      }
    }
    // 정예 사도 「철갑」: every hit softened, except 파갑 일섬 which cleaves through the armour
    if (!ignoreShield && enemy.affixMask & ELITE_BITS.IRONCLAD) {
      finalDamage = Math.max(1, Math.round(finalDamage * ELITE_RULES.ironcladDamageTakenMult));
    }
    // 파갑 일섬 (ignoreShield) also shatters ENM_SHIELD's posture for extra stun
    if (ignoreShield && enemy.def.frontShieldReduction) {
      enemy.stunTimer = Math.max(enemy.stunTimer, 0.85);
    }

    enemy.hp -= finalDamage;
    enemy.hitFlashTimer = 0.1;
    player.addQi(1.4);

    // 타격 밀림 + 경직: a decaying slide (EnemyAI integrates it) instead of an instant teleport
    const knockScale = enemy.def.isBoss ? HIT_FEEL_RULES.bossKnockbackScale : (enemy.def.knockbackScale ?? 1);
    if (knockback > 0 && knockScale > 0) {
      const speed = knockback * knockScale;
      const vx = Math.cos(hitAngle) * speed;
      const vy = Math.sin(hitAngle) * speed;
      // keep the stronger push when hits overlap, never cancel a slide
      if (vx * vx + vy * vy > enemy.knockVx * enemy.knockVx + enemy.knockVy * enemy.knockVy) {
        enemy.knockVx = vx;
        enemy.knockVy = vy;
      }
    }
    if (stagger > 0 && !enemy.def.isBoss && stagger > enemy.staggerTimer) {
      enemy.staggerTimer = stagger;
    }

    SynergyResolver.applyElementAndCheckSynergy(
      enemy,
      element,
      hitAngle,
      finalDamage,
      this.stats.synergyDamageMultiplier,
      this.enemyAI,
      this.grid,
      this.onSynergyTriggered,
      this.onEnemyKilled
    );

    const killed = enemy.active && enemy.hp <= 0;
    if (killed) {
      // 황실 그림자 결속: 치명타 처치 시 추가 엽전 드랍
      if (isCrit && impTier > 0) {
        enemy.bonusCoins += IMPERIAL_BOND_CRIT_KILL_COINS[impTier >= 2 ? 2 : 1];
      }
      const prevStatus = enemy.statusEffect;
      const deadX = enemy.x;
      const deadY = enemy.y;
      enemy.active = false;
      player.addQi(3.5);
      this.onEnemyKilled(enemy);

      // 새외무림 결속 「새외독전」: 상태이상 적 처치 시 주변 적에게 화상/결빙 전이 (+2단계 독폭발)
      const outlandTier = this.stats.outlandBondTier ?? 0;
      if (outlandTier > 0 && !this.outlandSpreading && (prevStatus === 'BURN' || prevStatus === 'CHILL')) {
        this.outlandSpreading = true;
        const spreadR = outlandTier >= 2 ? 165 : 120;
        const nCount = this.grid.queryRadius(deadX, deadY, spreadR);
        const cap = Math.min(nCount, this.scratchC.length);
        for (let k = 0; k < cap; k++) this.scratchC[k] = this.grid.queryResult[k];
        const popDmg = outlandTier >= 2 ? Math.round(28 * this.stats.attackMultiplier) : 0;
        for (let k = 0; k < cap; k++) {
          const nb = this.enemyAI.pool[this.scratchC[k]];
          if (!nb.active) continue;
          const dx = nb.x - deadX;
          const dy = nb.y - deadY;
          if (dx * dx + dy * dy > spreadR * spreadR) continue;
          nb.statusEffect = prevStatus;
          nb.statusTimer = Math.max(nb.statusTimer, COMBAT_RULES.statusDuration);
          if (popDmg > 0) {
            nb.hp -= popDmg;
            nb.hitFlashTimer = 0.08;
            if (nb.hp <= 0) {
              nb.active = false;
              this.onEnemyKilled(nb);
            }
          }
        }
        this.outlandSpreading = false;
      }

      // 혈마강시진 패시브 & 문파 융합(혈화연옥): 적 처치 시 화염 시체 폭발
      if (!this.corpseDetonating) {
        let corpseStar: 0 | 1 | 2 | 3 = 0;
        for (let s = 0; s < this.equipped.length; s++) {
          if (this.equipped[s].skillId === 'blood_corpse_nova') {
            corpseStar = this.equipped[s].star;
            break;
          }
        }
        if (corpseStar > 0 && this.corpseNovaCooldown <= 0) {
          let inPool = false;
          if (this.fusionMask & FUSION_BITS.blood_inferno) {
            for (let pi = 0; pi < MAX_POOLS; pi++) {
              const z = this.pools[pi];
              if (!z.active) continue;
              const dx = deadX - z.x;
              const dy = deadY - z.y;
              if (dx * dx + dy * dy <= z.radius * z.radius) {
                inPool = true;
                break;
              }
            }
          }
          const procChance = inPool ? 1.0 : CORPSE_NOVA_PASSIVE.procChance[corpseStar];
          if (Math.random() < procChance) {
            this.corpseDetonating = true;
            this.corpseNovaCooldown = CORPSE_NOVA_PASSIVE.internalCooldownSec;
            const cDef = AUX_SKILL_BY_ID.blood_corpse_nova;
            const baseR = CORPSE_NOVA_PASSIVE.radius[corpseStar];
            const finalR = inPool ? Math.round(baseR * CORPSE_NOVA_PASSIVE.inPoolRadiusMult) : baseR;
            const cDmg = Math.round(
              (cDef?.damage ?? 48) * this.stats.attackMultiplier * CORPSE_NOVA_PASSIVE.damageMult[corpseStar]
            );
            this.triggerBlast(deadX, deadY, finalR, cDmg, 'BURN', 0xa81b12, 0xff6b35);
            this.corpseDetonating = false;
          }
        }
      }
    }

    const hit = this.hitEvent;
    hit.x = enemy.x;
    hit.y = enemy.y;
    hit.angle = hitAngle;
    hit.isCrit = isCrit;
    hit.isKill = killed;
    hit.element = element;
    hit.isFinisher = this.finisherActive;
    hit.fx = this.hitFx;
    this.onHitVisual(hit);
  }
}
