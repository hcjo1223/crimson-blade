import {
  AUXILIARY_SKILLS,
  AuxiliarySkillDef,
  COMBAT_RULES,
  ElementType,
  MartialFxKind,
  PRIMARY_COMBO,
  PRIMARY_WEAPONS,
  PrimaryWeaponDef,
} from '@/data/martialArts';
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
  moveSpeedMultiplier: number;
  maxHpBonus: number;
  dashCooldownReduction: number;
  synergyDamageMultiplier: number;
  critChance: number;
  vampirism: number;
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
}

export interface SlashVisualEvent {
  /** PRIMARY = weapon swing, COUNTER = 흘리기 반격, AURA = 심법 회전 검강 */
  kind: 'PRIMARY' | 'COUNTER' | 'AURA';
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
export interface EffectVisualEvent {
  kind: 'FREEZE' | 'ROOT' | 'CHAIN' | 'ORB_BLAST';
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
  /** 0 = projectile shot, 1 = burst damage tick, 2 = burst echo (tick + visual) */
  kind: number;
  def: AuxiliarySkillDef | null;
  star: 1 | 2 | 3;
  angle: number;
  damage: number;
  range: number;
  radius: number;
  pierce: number;
}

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
  private readonly auxCooldowns: Map<string, number> = new Map();
  public readonly projectiles: ProjectileInstance[] = [];
  public readonly maxProjectiles = 180;
  private readonly pending: PendingCast[] = [];
  private readonly chainPicked = new Int32Array(MAX_CHAIN);
  /**
   * Private copies of grid queries. damageEnemy() can run synergy / chain queries on the shared grid
   * buffer, so loops that damage enemies iterate a copy instead (A: main loops, B: blasts).
   */
  private readonly scratchA = new Int32Array(512);
  private readonly scratchB = new Int32Array(512);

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
  };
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
  private readonly effectEvent: EffectVisualEvent = { kind: 'FREEZE', x: 0, y: 0, x2: 0, y2: 0, radius: 0 };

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
      });
    }
  }

  public clearProjectiles(): void {
    for (let i = 0; i < this.maxProjectiles; i++) {
      this.projectiles[i].active = false;
    }
    for (let i = 0; i < MAX_PENDING; i++) {
      this.pending[i].active = false;
    }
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
    onHeavyHitStop: (duration: number) => void,
    onSynergyTriggered: (ev: SynergyBurstEvent) => void,
    onSkillCast: (ev: SkillCastVisualEvent) => void,
    onEffectVisual: (ev: EffectVisualEvent) => void
  ): void {
    this.player = player;
    this.stats = stats;
    this.enemyAI = enemyAI;
    this.grid = grid;
    this.onHitVisual = onHitVisual;
    this.onEnemyKilled = onEnemyKilled;
    this.onSynergyTriggered = onSynergyTriggered;
    this.onSkillCast = onSkillCast;
    this.onEffectVisual = onEffectVisual;

    if (this.primaryCooldown > 0) {
      this.primaryCooldown -= dt;
    }

    // 0. Just Dodge 120px Counter Sword Wave (반격 검기 방출 + 0.04s 히트스톱)
    if (player.pendingCounterSlash) {
      player.pendingCounterSlash = false;
      const counterRadius = 120;
      const counterDmg = Math.round(85 * stats.attackMultiplier);

      this.emitSlash(onSlashVisual, 'COUNTER', primaryWeaponId, player.facingAngle, counterRadius, Math.PI * 2, 0xd97724, 0.28);
      onHeavyHitStop(0.04);

      const count = this.query(player.x, player.y, counterRadius + 30, this.scratchA);
      for (let i = 0; i < count; i++) {
        const enemy = enemyAI.pool[this.scratchA[i]];
        if (!enemy.active) continue;
        if (Collision.checkCircleCircle(player.x, player.y, counterRadius, enemy.x, enemy.y, enemy.def.radius)) {
          const hitAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
          this.damageEnemy(enemy, counterDmg, 'NONE', hitAngle, true, false);
        }
      }
    }

    // 0.5 Overdrive (심법 개방) Rotating Sword Aura (회전 검강)
    if (player.overdriveRemaining > 0) {
      this.overdriveAuraTimer -= dt;
      if (this.overdriveAuraTimer <= 0) {
        this.overdriveAuraTimer = 0.22;
        const auraRadius = 135;
        const auraDmg = Math.round(36 * stats.attackMultiplier);

        this.emitSlash(onSlashVisual, 'AURA', primaryWeaponId, player.overdriveBladeAngle, auraRadius, Math.PI * 1.4, 0xd97724, 0.18);

        const count = this.query(player.x, player.y, auraRadius + 25, this.scratchA);
        for (let i = 0; i < count; i++) {
          const enemy = enemyAI.pool[this.scratchA[i]];
          if (!enemy.active) continue;
          if (Collision.checkCircleCircle(player.x, player.y, auraRadius, enemy.x, enemy.y, enemy.def.radius)) {
            const hitAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
            this.damageEnemy(enemy, auraDmg, 'NONE', hitAngle, false, false);
          }
        }
      }
    }

    // 1. Primary Weapon Slash (Auto-Slash toward the facing direction OR Manual Left-Click)
    // Auto-slash never turns the swordsman: it only fires when an enemy is in range inside the
    // weapon's own forward cone (at least ±18° for the thin dagger line), so you aim by facing/moving.
    const weapon = PRIMARY_WEAPONS[primaryWeaponId] || PRIMARY_WEAPONS.crimson_sword;
    let shouldAttack = player.isMouseDown;
    if (!shouldAttack && player.autoAttackEnabled && this.primaryCooldown <= 0) {
      const reach = weapon.range + 35;
      const cosHalfCone = Math.cos(Math.max(weapon.arcAngle * 0.5, Math.PI / 10));
      const fx = Math.cos(player.facingAngle);
      const fy = Math.sin(player.facingAngle);
      const checkCount = grid.queryRadius(player.x, player.y, reach);
      for (let c = 0; c < checkCount; c++) {
        const e = enemyAI.pool[grid.queryResult[c]];
        if (!e.active) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if ((dx * fx + dy * fy) / (dist || 1) >= cosHalfCone) {
          shouldAttack = true;
          break;
        }
      }
    }

    if (shouldAttack && this.primaryCooldown <= 0 && this.comboLeft <= 0) {
      this.primaryCooldown = weapon.cooldown / stats.attackSpeedMultiplier;
      // roll how many swings this attack bursts into (1~3)
      const chances = PRIMARY_COMBO.hitChances;
      let roll = Math.random();
      let hits = chances.length;
      for (let i = 0; i < chances.length; i++) {
        roll -= chances[i];
        if (roll < 0) {
          hits = i + 1;
          break;
        }
      }
      this.comboLeft = hits;
      this.comboStep = 0;
      this.comboTimer = 0;
    }

    if (this.comboLeft > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.primarySwing(weapon, stats, enemyAI, onSlashVisual, onHeavyHitStop);
        this.comboLeft--;
        this.comboStep++;
        this.comboTimer = weapon.comboGap / Math.max(1, stats.attackSpeedMultiplier);
      }
    }

    // 2. Automatic Auxiliary Martial Arts (Max 3 slots, ★1 / ★2 / ★3 Evolution)
    for (let s = 0; s < equippedSkills.length; s++) {
      const eq = equippedSkills[s];
      const def = AUX_SKILL_BY_ID[eq.skillId];
      if (!def) continue;

      const remaining = (this.auxCooldowns.get(def.id) ?? 0) - dt;
      if (remaining <= 0) {
        const starSpeedBonus = eq.star === 3 ? 1.35 : eq.star === 2 ? 1.15 : 1.0;
        const nextCd = def.cooldown / (stats.attackSpeedMultiplier * starSpeedBonus);
        this.auxCooldowns.set(def.id, nextCd);
        this.castAuxiliarySkill(def, eq.star);
      } else {
        this.auxCooldowns.set(def.id, remaining);
      }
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
        this.fireProjectile(def, q.star, q.angle, q.damage, q.range, q.radius, q.pierce);
      } else {
        if (q.kind === 2) this.emitBurstVisual(def, q.star, q.range, 0, true);
        this.burstHit(def, q.star, q.damage, q.range);
      }
    }

    // 3. Update active projectiles
    for (let i = 0; i < this.maxProjectiles; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        this.endProjectile(p);
        continue;
      }

      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const count = this.query(p.x, p.y, p.radius + 36, this.scratchA);
      for (let q = 0; q < count; q++) {
        const idx = this.scratchA[q];
        const enemy = enemyAI.pool[idx];
        if (!enemy.active || WeaponSystem.alreadyHit(p, idx)) continue;

        if (Collision.checkCircleCircle(p.x, p.y, p.radius, enemy.x, enemy.y, enemy.def.radius)) {
          p.hitIds[p.hitCount % HIT_MEMORY] = idx;
          p.hitCount++;
          const hitAngle = Math.atan2(p.vy, p.vx);
          const isCrit = Math.random() < stats.critChance;
          const dmg = isCrit ? Math.round(p.damage * COMBAT_RULES.critMultiplier) : p.damage;
          const ex = enemy.x;
          const ey = enemy.y;
          this.damageEnemy(enemy, dmg, p.element, hitAngle, isCrit, true);

          if (p.freeze > 0 && enemy.active) {
            // 빙백은침 ★3: frozen solid on the spot
            enemy.stunTimer = Math.max(enemy.stunTimer, WeaponSystem.ccFor(enemy, p.freeze));
            this.emitEffect('FREEZE', enemy.x, enemy.y, 0, 0, enemy.def.radius);
          }
          if (p.chain > 0) {
            // 벽력섬 ★3: the bolt jumps on to nearby enemies
            this.chainLightning(ex, ey, idx, p);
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

  private castAuxiliarySkill(def: AuxiliarySkillDef, star: 1 | 2 | 3): void {
    const player = this.player;
    const evo = def.evo;
    const s3 = star === 3;
    const starDmgMult = s3 ? 2.25 : star === 2 ? 1.45 : 1.0;
    const starRangeMult = s3 ? 1.38 : star === 2 ? 1.15 : 1.0;
    const damage = Math.round(def.damage * this.stats.attackMultiplier * starDmgMult);
    const effectiveRange = def.range * starRangeMult;

    // Self-centred AoE bursts (projectileSpeed === 0), optionally lingering for several ticks
    if (def.projectileSpeed === 0) {
      const ticks = (s3 ? (evo?.ticks3 ?? evo?.ticks) : evo?.ticks) ?? 1;
      const interval = evo?.tickInterval ?? 0;
      this.emitBurstVisual(def, star, effectiveRange, ticks > 1 ? ticks * interval + 0.2 : 0, false);
      this.burstHit(def, star, damage, effectiveRange);
      for (let k = 1; k < ticks; k++) this.queue(1, k * interval, def, star, 0, damage, effectiveRange, 0, 0);
      if (s3 && evo?.echoDelay3) this.queue(2, evo.echoDelay3, def, star, 0, damage, effectiveRange, 0, 0);
      return;
    }

    // Aim at the nearest enemy in range, else straight ahead
    let targetAngle = player.facingAngle;
    let minDistSq = effectiveRange * effectiveRange;
    for (let i = 0; i < this.enemyAI.maxEnemies; i++) {
      const e = this.enemyAI.pool[i];
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        targetAngle = Math.atan2(dy, dx);
      }
    }

    const totalCount = s3 && evo?.count3 ? evo.count3 : def.count + (s3 ? 3 : star === 2 ? 1 : 0);
    const pierce = s3 ? (evo?.pierce3 ?? 4) : (evo?.basePierce ?? 1) + (star === 2 ? 1 : 0);
    const radius = s3 ? (evo?.radius3 ?? 13) : 10;

    const cast = this.castEvent;
    cast.fx = def.fx;
    cast.x = player.x;
    cast.y = player.y;
    cast.star = star;
    cast.color = def.color;
    cast.accentColor = def.accentColor;
    cast.angle = targetAngle;
    cast.radius = radius;
    cast.isBurst = false;
    cast.duration = 0;
    cast.isEcho = false;
    this.onSkillCast(cast);

    if (s3 && evo?.volleyGap3) {
      // 열화장 ★3: shots one after another down the same line
      this.fireProjectile(def, star, targetAngle, damage, effectiveRange, radius, pierce);
      for (let c = 1; c < totalCount; c++) {
        this.queue(0, c * evo.volleyGap3, def, star, targetAngle, damage, effectiveRange, radius, pierce);
      }
      return;
    }

    const spreadStep = 0.18;
    for (let c = 0; c < totalCount; c++) {
      const angle = evo?.radial
        ? targetAngle + (c / totalCount) * Math.PI * 2
        : targetAngle + (c - (totalCount - 1) * 0.5) * spreadStep;
      this.fireProjectile(def, star, angle, damage, effectiveRange, radius, pierce);
    }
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
    pierce: number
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
      return;
    }
  }

  private emitBurstVisual(def: AuxiliarySkillDef, star: 1 | 2 | 3, range: number, duration: number, echo: boolean): void {
    const cast = this.castEvent;
    cast.fx = def.fx;
    cast.x = this.player.x;
    cast.y = this.player.y;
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

  /** One damage pulse of a self-centred burst, with its ★3 knockback / root. */
  private burstHit(def: AuxiliarySkillDef, star: 1 | 2 | 3, damage: number, range: number): void {
    const player = this.player;
    const s3 = star === 3;
    const knock = s3 ? (def.evo?.knockback3 ?? 0) : 0;
    const root = s3 ? (def.evo?.root3 ?? 0) : 0;
    let rootVisuals = 0;
    const count = this.query(player.x, player.y, range, this.scratchA);
    for (let i = 0; i < count; i++) {
      const enemy = this.enemyAI.pool[this.scratchA[i]];
      if (!enemy.active) continue;
      if (!Collision.checkCircleCircle(player.x, player.y, range, enemy.x, enemy.y, enemy.def.radius)) continue;
      const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
      const isCrit = Math.random() < this.stats.critChance;
      this.damageEnemy(enemy, isCrit ? Math.round(damage * COMBAT_RULES.critMultiplier) : damage, def.element, angle, isCrit, false);
      if (!enemy.active) continue;
      if (knock > 0 && !enemy.def.isBoss) {
        enemy.x += Math.cos(angle) * knock;
        enemy.y += Math.sin(angle) * knock;
      }
      if (root > 0) {
        enemy.rootTimer = Math.max(enemy.rootTimer, WeaponSystem.ccFor(enemy, root));
        if (rootVisuals < 10) {
          rootVisuals++;
          this.emitEffect('ROOT', enemy.x, enemy.y, 0, 0, enemy.def.radius);
        }
      }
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
  ): void {
    const s3 = star === 3;
    const evo = def.evo;
    for (let i = 0; i < this.maxProjectiles; i++) {
      const p = this.projectiles[i];
      if (p.active) continue;
      p.active = true;
      p.x = this.player.x;
      p.y = this.player.y;
      p.vx = Math.cos(angle) * def.projectileSpeed;
      p.vy = Math.sin(angle) * def.projectileSpeed;
      p.radius = radius;
      p.damage = damage;
      p.element = def.element;
      p.color = def.color;
      p.accentColor = def.accentColor;
      p.fx = def.fx;
      p.star = star;
      p.age = 0;
      p.seed = Math.random();
      p.life = range / def.projectileSpeed;
      p.pierce = pierce;
      p.freeze = s3 ? (evo?.freeze3 ?? 0) : 0;
      p.chain = s3 ? (evo?.chain3 ?? 0) : 0;
      p.chainRange = evo?.chainRange ?? 0;
      p.chainDamage = evo?.chainDamage ?? 0;
      p.blastRadius = s3 ? (evo?.blastRadius3 ?? 0) : 0;
      p.blastDamage = evo?.blastDamage3 ?? 0;
      p.hitCount = 0;
      return;
    }
  }

  /** Removes a projectile, bursting it first if it carries a ★3 end-of-flight blast. */
  private endProjectile(p: ProjectileInstance): void {
    p.active = false;
    if (p.blastRadius <= 0) return;
    // 뇌전연환 ★3: the orb detonates where it stops
    const r = p.blastRadius;
    const dmg = Math.round(p.damage * p.blastDamage);
    this.emitEffect('ORB_BLAST', p.x, p.y, 0, 0, r);
    const count = this.query(p.x, p.y, r, this.scratchB);
    for (let i = 0; i < count; i++) {
      const enemy = this.enemyAI.pool[this.scratchB[i]];
      if (!enemy.active) continue;
      if (Collision.checkCircleCircle(p.x, p.y, r, enemy.x, enemy.y, enemy.def.radius)) {
        this.damageEnemy(enemy, dmg, p.element, Math.atan2(enemy.y - p.y, enemy.x - p.x), false, false);
      }
    }
  }

  /** 벽력섬 ★3: hop from enemy to nearest enemy, `p.chain` times, each hit THUNDER (so it can trigger synergies). */
  private chainLightning(x: number, y: number, fromIdx: number, p: ProjectileInstance): void {
    const picked = this.chainPicked;
    const n = Math.min(MAX_CHAIN, p.chain);
    let cx = x;
    let cy = y;
    let pickedCount = 0;
    const dmg = Math.round(p.damage * p.chainDamage);
    for (let hop = 0; hop < n; hop++) {
      let best = -1;
      let bestD = p.chainRange * p.chainRange;
      const count = this.grid.queryRadius(cx, cy, p.chainRange);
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
      if (best < 0) return;
      picked[pickedCount++] = best;
      const target = this.enemyAI.pool[best];
      this.emitEffect('CHAIN', cx, cy, target.x, target.y, 0);
      const angle = Math.atan2(target.y - cy, target.x - cx);
      cx = target.x;
      cy = target.y;
      this.damageEnemy(target, dmg, 'THUNDER', angle, false, false);
    }
  }

  // ───────────────────────────── helpers ─────────────────────────────

  /** Grid query copied into `out`; returns the count. */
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
    onHeavyHitStop: (duration: number) => void
  ): void {
    const player = this.player;
    this.slashEvent.comboStep = this.comboStep;
    this.emitSlash(onSlashVisual, 'PRIMARY', weapon.id, player.facingAngle, weapon.range, weapon.arcAngle, weapon.color, 0.22);

    const count = this.query(player.x, player.y, weapon.range + 45, this.scratchA);
    let hitCrit = false;
    for (let i = 0; i < count; i++) {
      const enemy = enemyAI.pool[this.scratchA[i]];
      if (!enemy.active) continue;
      const hit = Collision.checkSectorCircle(
        player.x,
        player.y,
        weapon.range,
        player.facingAngle,
        weapon.arcAngle,
        enemy.x,
        enemy.y,
        enemy.def.radius
      );
      if (hit) {
        const isCrit = Math.random() < stats.critChance;
        if (isCrit) hitCrit = true;
        const dmg = Math.round(weapon.damage * stats.attackMultiplier * (isCrit ? COMBAT_RULES.critMultiplier : 1.0));
        this.damageEnemy(enemy, dmg, 'NONE', player.facingAngle, isCrit, false);
      }
    }
    if (hitCrit) onHeavyHitStop(0.03);
  }

  private emitSlash(
    cb: (ev: SlashVisualEvent) => void,
    kind: 'PRIMARY' | 'COUNTER' | 'AURA',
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
    kind: 'FREEZE' | 'ROOT' | 'CHAIN' | 'ORB_BLAST',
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
    isProjectile: boolean
  ): void {
    const player = this.player;
    let finalDamage = damage;

    // ENM_SHIELD (철갑 역졸): Frontal 120-degree projectile damage reduced by 70%
    if (isProjectile && enemy.def.frontShieldReduction) {
      const incomingToEnemyFacing = Math.abs(Collision.normalizeAngle(hitAngle + Math.PI - enemy.facingAngle));
      if (incomingToEnemyFacing <= Math.PI / 3) {
        finalDamage = Math.max(1, Math.round(damage * (1 - enemy.def.frontShieldReduction)));
      }
    }

    enemy.hp -= finalDamage;
    enemy.hitFlashTimer = 0.1;
    player.addQi(1.4);

    if (!enemy.def.isBoss) {
      enemy.x += Math.cos(hitAngle) * 11;
      enemy.y += Math.sin(hitAngle) * 11;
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
      enemy.active = false;
      player.addQi(3.5);
      this.onEnemyKilled(enemy);
    }

    const hit = this.hitEvent;
    hit.x = enemy.x;
    hit.y = enemy.y;
    hit.angle = hitAngle;
    hit.isCrit = isCrit;
    hit.isKill = killed;
    hit.element = element;
    this.onHitVisual(hit);
  }
}
