export type ElementType = 'NONE' | 'BURN' | 'WIND' | 'CHILL' | 'THUNDER';

/** Player-facing element names (UI shows these instead of the raw enum). */
export const ELEMENT_LABELS: Record<ElementType, string> = {
  NONE: '무속성',
  BURN: '화(火)',
  WIND: '풍(風)',
  CHILL: '빙(氷)',
  THUNDER: '뇌(雷)',
};

/** 4대 진영 (Four Martial Factions of 무문 / Sectless). */
export type FactionId = 'ORTHODOX' | 'BLOOD_SECT' | 'OUTLAND' | 'IMPERIAL';

export interface FactionDef {
  id: FactionId;
  name: string;
  hanja: string;
  /** Primary ink/accent hex color for UI seals and hints. */
  color: string;
  /** Soft hanji-tinted pill background. */
  bg: string;
  shortDesc: string;
}

export const FACTIONS: Record<FactionId, FactionDef> = {
  ORTHODOX: {
    id: 'ORTHODOX',
    name: '구파일방',
    hanja: '九派一幫',
    color: '#9a6b16',
    bg: '#f2e6c8',
    shortDesc: '담묵·금빛 · 질서의 진법과 뇌·빙 무공',
  },
  BLOOD_SECT: {
    id: 'BLOOD_SECT',
    name: '혈천교',
    hanja: '血天敎',
    color: '#a81b12',
    bg: '#f3dbd6',
    shortDesc: '농묵·주홍 · 파괴적 화·혈·마검 무공',
  },
  OUTLAND: {
    id: 'OUTLAND',
    name: '새외무림',
    hanja: '塞外武林',
    color: '#256347',
    bg: '#d9eae0',
    shortDesc: '청묵·비취 · 변칙 독·결빙 무공',
  },
  IMPERIAL: {
    id: 'IMPERIAL',
    name: '황실 그림자',
    hanja: '皇室',
    color: '#5a3278',
    bg: '#e6dcf0',
    shortDesc: '칠흑·자주 · 예리한 관통·암살 무공',
  },
};

/**
 * Visual archetype of an auxiliary martial art (무공 이펙트 종류).
 * `effects/MartialArtFX.ts` maps each kind to its own procedural ink-wash rendering.
 */
export type MartialFxKind =
  | 'FIREBALL' // 혈천파쇄권: 날아가는 핏빛 권기 (착탄 혈기 장판)
  | 'FLAME_LOTUS' // 이십사수매화검법: 마무리 일격 매화 폭발
  | 'WIND_CRESCENT' // 무영쾌검·일섬: 직선 수묵 섬광
  | 'WHIRLWIND' // 태극혜검진: 몸 주위 상시 회전 검기
  | 'POISON_NEEDLE' // 만천화우: 하늘에서 쏟아지는 독침
  | 'FROST_NOVA' // 현무빙갑: 반응형 서리 파동
  | 'LIGHTNING_BOLT' // 구천뇌격: 하늘 벼락
  | 'THUNDER_ORB' // 백보신권·뇌전: 연쇄 번개
  | 'INK_SWORD' // 어검술·묵룡: 공전 먹물 비검
  | 'IMPERIAL_CHAIN' // 금의포박쇄: 몸 주위 360° 회전 강철 철쇄
  | 'CROSSBOW_BOLT' // 어림파진창: 고속 관통 황금 창기
  | 'GOLD_DRAGON' // 어림파진창 ★3: 전방을 꿰뚫는 거대한 황금 용
  | 'BLOOD_SEAL' // 혈마강시진: 뛰어드는 핏빛 강시 · 혈인 폭발
  | 'FROST_LOTUS'; // 천잠빙화검: 사방으로 날아가는 얼음꽃 검기

/**
 * 경공(대시) 재사용 대기시간.
 * 실제 쿨타임 = max(minCooldown, baseCooldown × (1 − 누적 쿨감)). 쿨감은 심법 증강(허공답보)으로 쌓입니다.
 */
/** Input forgiveness & hit feedback for the hero (mobile touch latency friendly). */
export const PLAYER_FEEL_RULES = {
  /** A dash pressed while on cooldown is kept this long and fires as soon as the cooldown ends. */
  dashBufferSec: 0.15,
  /** A left click shorter than the remaining weapon cooldown is kept this long. */
  attackBufferSec: 0.2,
  /** Dash pressed this soon *after* being hit still counts as a parry and refunds that hit. */
  lateParryGraceSec: 0.07,
  /** I-frames after taking a hit, and the blink interval shown during them. */
  hitInvulnSec: 0.5,
  hitBlinkIntervalSec: 0.06,
  /** Taking a hit shoves the hero away from the source (px/s, exponential decay per second ≈ 20px slide). */
  hitKnockback: 280,
  hitKnockbackDecay: 14,
  /**
   * 자동베기 에임 보정: with no enemy inside the weapon cone, the nearest enemy within ±60° of the facing
   * pulls the swing toward it, and the hero keeps that aim for `aimAssistHoldSec` so the 3-hit combo lands.
   */
  aimAssistHalfAngle: Math.PI / 3,
  aimAssistHoldSec: 0.35,
} as const;

/** navigator.vibrate patterns (ms). Muted along with sound; ignored where the Vibration API is missing (iOS). */
export const HAPTIC_PATTERNS = {
  parry: 25,
  hit: 40,
  armorBreak: [15, 30, 35] as number[],
  bossPhase2: 80,
};

export const LIGHTFOOT_DASH = {
  baseCooldown: 1.0,
  /** Floor above the dash i-frame (0.24s) + parry window so dash spam can never chain into permanent invulnerability. */
  minCooldown: 0.45,
  /** Total cooldown reduction cap from all sources (1.0 × (1 − 0.55) = 0.45s). */
  maxReduction: 0.55,
};

/** Crowd control, vampirism & critical hits (data-driven so balance passes stay in one place). */
export const COMBAT_RULES = {
  /** Critical hits (primary weapon and auxiliary martial arts) deal this multiple. */
  critMultiplier: 1.8,
  /** Bosses only feel this fraction of any stun / freeze / root, so they can't be locked down. */
  bossCcMultiplier: 0.25,
  /** 빙뢰파쇄 stun on every enemy in the blast. */
  shatterStun: 1.2,
  /** Status (내상·결빙) duration applied by fire / ice hits. */
  statusDuration: 4.5,
  /** Internal cooldown (s) between vampirism on-kill heals so crowd kills cannot grant invincibility. */
  vampirismCooldown: 0.3,
  /**
   * 화풍연환 lock (s): every enemy caught in a blast can't detonate or be blasted again for this long.
   * Without it each blast re-burned its neighbours and the next wind tick blew all of them up (damage ∝ n²).
   */
  synergyLockSec: 0.6,
  /**
   * 내상(BURN) DoT per tick = round(flat × 공격력 배율 + maxHpRatio × 적 최대 체력). Bosses take the flat part only.
   * Was a fixed 14 per 0.5s: 31% of a chapter-1 thug's HP per second, 2.9% by chapter 11.
   */
  burnTickSec: 0.5,
  burnTickFlat: 6,
  burnTickMaxHpRatio: 0.01,
};

/**
 * 혈마강시진 passive: on-kill corpse blast, indexed by star (index 0 unused).
 * Internal cooldown keeps a dense crowd from chaining blasts every frame (★3 crowd DPS was ~550, top of the table).
 * 혈화연옥 (inside a 혈천파쇄권 pool) still procs at 100% with 1.6× radius, but shares the internal cooldown.
 */
export const CORPSE_NOVA_PASSIVE = {
  procChance: [0, 0.2, 0.25, 0.4],
  damageMult: [0, 0.6, 0.85, 1.2],
  radius: [0, 105, 122, 150],
  inPoolRadiusMult: 1.6,
  internalCooldownSec: 0.25,
} as const;

/** Fusion & finisher-linked tuning (자전매화뇌 · 매화검법). */
export const FUSION_TUNING = {
  /** 이십사수매화검법 finisher bloom damage multiplier (was always the 1.25× Harmony bonus). */
  plumFinisherDamageMult: 1.0,
  /** 자전매화뇌: purple bolts per bloom and their share of the bloom damage (was 2 × 0.85). */
  plumThunderBolts: 1,
  plumThunderDamageMult: 0.5,
} as const;

/** Data-driven tuning constants for the 3 Primary Weapon passive personalities (패키지 A). */
export const WEAPON_PASSIVE_RULES = {
  /** 도법 (패왕검기): 3타 마무리 적중 수마다 피해 +6% (최대 6명=+36%), 3명+ 적중 시 진기 +12 */
  saberCleavePerHit: 0.06,
  saberCleaveMaxHits: 6,
  saberQiThreshold: 3,
  saberQiGain: 12,
  /** 권법 (금강보법): 3타 마무리 적중 시 1.5초간 이동속도 +12% */
  fistHasteDuration: 1.5,
  fistHasteMult: 1.12,
  /** 창법 (일점돌파): 180px 이상 끝자락 타격 시 치명타 +25%, 철갑 방패 관통(+35% 추가 피해) */
  spearSweetSpotRange: 180,
  spearSweetSpotCritBonus: 0.25,
  spearShieldBonusMult: 1.35,
};

/**
 * Data-driven Parry (흘리기·패링) & Armor Break (파갑 일섬) 2-beat rules (v2.4):
 * - Beat 1 (Parry): Pure defense/disrupt — weapon-specific sumi-e deflect VFX, projectile reflection,
 *   155px posture-break stun & repel (no damage, no aux-skill clutter), +30% Qi, -1.5s aux cooldown, 2.6s Mind Eye.
 * - Beat 2 (파갑 일섬, after 0.22s breath): Pure primary-weapon decisive strike — 1.5× reach, 2.8× guaranteed crit
 *   (3.5× with 능파미보), full shield shatter + stun, aux cooldown refund & Harmony window (NO instant aux spam).
 */
export const PARRY_TIMING_RULES = {
  /** Just Dodge / Parry window when activating Lightfoot Dash (s). */
  parryWindowSec: 0.22,
  /** Final telegraph seconds where enemy flashes gold (parry timing cue & proactive deflect). */
  parryTelegraphFlashSec: 0.3,
  /** Extra distance grace (px) beyond melee attackRange where proactive melee parry registers cleanly. */
  parryMeleeTriggerGrace: 68,
  /** Radius (px) around hero where an incoming enemy projectile can be proactively parried. */
  parryProjTriggerRadius: 78,
  /** Radius (px) around hero where ALL enemy projectiles are reflected back at enemies on parry. */
  parryReflectRadius: 165,
  /** Reflected enemy projectile velocity multiplier & damage multiplier. */
  parryReflectSpeedMult: 1.75,
  parryReflectDamageMult: 3.2,
  parryReflectMinDamage: 65,
  parryReflectStunSec: 0.45,
  /** Parry posture-break repel shockwave radius, stun duration, clang hit-stop, and clean gap before 파갑 일섬. */
  parryCounterRadius: 155,
  parryCounterPostureStunSec: 1.1,
  parryHitStop: 0.075,
  /** Hero i-frames, Qi gain and Mind Eye (심안) duration granted by a successful parry. */
  parryInvulnSec: 0.58,
  parryQiGain: 30,
  mindEyeSec: 2.6,
  /** After a parry the dash cooldown drops to at most this (was a full reset → parry/dash infinite loop). */
  parryDashCooldownSec: 0.35,
  /** Brief breath (s) between Parry deflect and automatic 파갑 일섬 so both beats read clearly. */
  parryToArmorBreakGapSec: 0.22,
  /** Pure primary-weapon 파갑 일섬 reach & guaranteed crit multipliers. */
  armorBreakRangeMult: 1.5,
  armorBreakCritMult: 2.8,
  /** Extra 파갑 일섬 crit multiplier granted by 능파미보 · 파갑 augment. */
  armorBreakBonusCritMult: 0.7,
  /** Passive auto-cast auxiliary martial art damage multiplier (-30%). */
  autoAuxDamageMult: 0.7,
  /** Harmony Art (주무기 3타 마무리 / 파갑 일섬 적중 후 1.4초 이내 자연 시전 무공) damage multiplier. */
  harmonyAuxDamageMult: 1.25,
  harmonyWindowSec: 1.4,
  /** A 3rd-hit finisher opens the Harmony window at most once per this many seconds (fast weapons hit it every swing). */
  harmonyFinisherMinGapSec: 2.0,
  /** Cooldown refunds (s) on all equipped auxiliary skills for active timing play. */
  parryCooldownRefundSec: 1.5,
  /**
   * 3rd-hit finisher refund = this × the weapon's base cooldown (도 0.75s · 창 0.5s · 권 0.26s), so every weapon
   * gets the same aux cooldown speed-up (was a flat 0.75s: 권 ×2.07 vs 도 ×1.375).
   */
  finisherCooldownRefundRatio: 0.375,
  armorBreakCooldownRefundSec: 1.4,
};

/**
 * ★3 초식 진화 (and a few always-on traits) per auxiliary martial art. Anything left out uses the
 * generic star scaling in WeaponSystem (damage ×1.35/×1.95, range ×1.15/×1.38, +1/+3 projectiles,
 * pierce 1/2/4, cooldown ÷1.12/÷1.28).
 */
export interface SkillEvolution {
  /** Pierce at ★1 (★2 adds one). */
  basePierce?: number;
  /** Pierce at ★3; 99 = passes through everything. */
  pierce3?: number;
  /** Total projectiles at ★3 (instead of count + 3). */
  count3?: number;
  /** ★3 fires its projectiles one after another down the same line, this many seconds apart. */
  volleyGap3?: number;
  /** Projectile radius at ★3 (instead of 13). */
  radius3?: number;
  /** 무영쾌검 ★3 cross: damage multiplier of the back and side flashes (the forward one hits in full). */
  crossDamage3?: number;
  /** Projectiles fan out evenly all around the hero instead of in a narrow spread. */
  radial?: boolean;
  /** Burst skills: damage ticks per cast (★1/★2) and at ★3, `tickInterval` seconds apart, following the hero. */
  ticks?: number;
  ticks3?: number;
  tickInterval?: number;
  /** ★3 pushes enemies outward this many px per hit. */
  knockback3?: number;
  /** ★3 burst repeats once more after this many seconds (a second wave). */
  echoDelay3?: number;
  /** ★3 hits stun the target for this long (만천화우: 독기 마비). */
  freeze3?: number;
  /** ★3 hits root the target (no movement, can still attack) for this long. */
  root3?: number;
  /** ★3 hits chain lightning to this many nearby enemies… */
  chain3?: number;
  /** …within this range, for this fraction of the damage. */
  chainRange?: number;
  chainDamage?: number;
  /** ★3 projectiles burst when they end (spent or out of range): radius and damage fraction. */
  blastRadius3?: number;
  blastDamage3?: number;

  // ── LOB_POOL (혈천파쇄권) ──
  /** Lingering ground pool left where the lob lands: radius (★3 radius), seconds, tick interval, tick damage fraction. */
  poolRadius?: number;
  poolRadius3?: number;
  poolDuration?: number;
  poolTick?: number;
  poolTickDamage?: number;
  /** ★3: this many lobs land at once (the best cluster and spots round it). */
  meteors3?: number;

  // ── MOVE_LINE (무영쾌검·일섬) ──
  /** ★3: also cuts backward and to both sides (a 十 cross). */
  cross3?: boolean;

  // ── AURA (태극혜검진) ──
  /** ★3: the aura destroys enemy projectiles inside it. */
  deflect3?: boolean;

  // ── REACTIVE_NOVA (현무빙갑) ──
  /** Fires when an enemy comes this close (px) or the hero is hit (cooldown permitting). */
  triggerRange?: number;
  /** ★3: damage taken is reduced by this fraction for this many seconds after it fires. */
  guardReduction3?: number;
  guardDuration3?: number;

  // ── CHAIN (백보신권·뇌전) ──
  /** Enemies the bolt hops through (★1, ★3; ★2 adds one). */
  jumps?: number;
  jumps3?: number;
  /** 감전 경직 per hop (s). */
  chainStagger?: number;

  // ── ORBIT_SWORDS (어검술·묵룡) ──
  orbitRadius?: number;
  /** Seconds the swords circle before they launch. */
  orbitTime?: number;

  // ── CORPSE_SEAL (혈마강시진) ──
  /** Hops the summoned jiangshi makes before it bursts (★1, ★3; ★2 adds one); each landing stomps. */
  hops?: number;
  hops3?: number;
  /** Stomp radius (px, grows with ★ range) and its damage as a fraction of the skill's. */
  stompRadius?: number;
  stompDamage?: number;

  // ── RAPID_VOLLEY (어림파진창) ──
  /** ★3: the golden dragon after the volley — damage multiplier, speed (px/s) and hit radius. */
  dragonDamage3?: number;
  dragonSpeed3?: number;
  dragonRadius3?: number;

  // ── CHAIN_WHIRL (금의포박쇄) ──
  /** Seconds the chains whirl; each struck enemy is held (root, ★3 root3) after it is batted away. */
  whirlTime?: number;
  root?: number;
  /** ★3 적열화: extra BURN hit, as a fraction of the chain's damage. */
  burn3?: number;

  // ── SWING_BLOSSOM (천잠빙화검) ──
  /** Seconds the stance lasts after a cast. */
  stanceTime?: number;
  /** Ice flowers thrown around the hero per primary swing (★1, ★3; ★2 adds one). */
  perSwing?: number;
  perSwing3?: number;
}

/**
 * How an auxiliary martial art fires (WeaponSystem dispatches on this):
 * - LOB_POOL: lobs at the densest cluster, leaves a burning pool (장판)
 * - FINISHER_BURST: no cooldown cast — bursts where the primary 3rd swing (마무리 일격) lands
 * - MOVE_LINE: a long piercing cut along the hero's facing / movement
 * - AURA: always-on spin round the hero (back-to-back damage ticks)
 * - DISTINCT_VOLLEY: one projectile per different enemy
 * - REACTIVE_NOVA: fires when enemies get close or the hero is hit
 * - SKY_STRIKE: instant bolt from the sky, preferring enemies with 내상/결빙 (synergy detonator)
 * - CHAIN: lightning hopping from enemy to enemy
 * - ORBIT_SWORDS: swords circle the hero, then launch at the nearest enemies
 * - CORPSE_SEAL: summons a blood jiangshi that hops at enemies, stomping on each landing, then bursts
 * - CHAIN_WHIRL: steel chains whirl round the hero for a while, batting enemies away and swatting shots
 * - SWING_BLOSSOM: a stance — while it lasts every primary swing throws ice-flower sword qi all around the hero
 */
export type AuxBehavior =
  | 'LOB_POOL'
  | 'FINISHER_BURST'
  | 'MOVE_LINE'
  | 'AURA'
  | 'DISTINCT_VOLLEY'
  | 'REACTIVE_NOVA'
  | 'SKY_STRIKE'
  | 'CHAIN'
  | 'ORBIT_SWORDS'
  | 'CHAIN_WHIRL'
  | 'RAPID_VOLLEY'
  | 'CORPSE_SEAL'
  | 'SWING_BLOSSOM';

/** How the hero is painted and animated for a primary weapon (HeroSpritePainter). */
export type HeroWeaponStyle = 'SABER' | 'FIST' | 'SPEAR';

export interface PrimaryWeaponDef {
  id: string;
  name: string;
  hanja: string;
  /** 도법 / 권법 / 창법 */
  school: string;
  heroStyle: HeroWeaponStyle;
  description: string;
  /** Unique primary weapon passive title (e.g. 패왕검기 / 금강보법 / 일점돌파). */
  passiveName: string;
  /** Short player-facing explanation of the weapon's unique passive. */
  passiveDesc: string;
  cooldown: number;
  damage: number;
  range: number;
  arcAngle: number; // radians
  color: number;
  /** Seconds between the swings of one 3-hit 연타 (see PRIMARY_COMBO). */
  comboGap: number;
  /**
   * The weapon's innate 보조 무공 (auto-equipped at ★1 on run start). The remaining 3 slots
   * are freely mixed from all 4-faction martial arts to forge 문파 융합 초식.
   */
  innateSkillId: string;
  /** Suggested starter affinities (kept for reference / preview). */
  auxSkills: readonly string[];
}

/**
 * Every primary attack is a fixed 3-swing 연타 (two quick blows → finisher; the moves differ per weapon).
 * `damageSteps` scales the weapon damage per swing; the sum (1.75) matches the old random 1~3 hit
 * average, so DPS stays the same while the finisher carries the weight.
 * The weapon's cooldown starts with the first swing; a new attack waits for the burst.
 */
export const PRIMARY_COMBO = {
  damageSteps: [0.45, 0.45, 0.85] as readonly number[],
};

/**
 * 타격감 (hit feel) per primary weapon. Applied once per swing that connects.
 * - hitStop: freeze frame in seconds (역경직)
 * - knockback: initial slide speed in px/s; it decays with HIT_FEEL_RULES.knockbackDecay
 *   (total slide ≈ knockback / decay px)
 * - stagger: seconds the enemy stops moving and its attack timers pause (경직)
 * - finisher*: the 3rd swing of the 연타 (no camera shake: the freeze and the launch carry it)
 */
export interface PrimaryHitFeel {
  hitStop: number;
  knockback: number;
  stagger: number;
  finisherHitStop: number;
  finisherKnockback: number;
  finisherStagger: number;
}

export const PRIMARY_HIT_FEEL: Record<string, PrimaryHitFeel> = {
  // 도법: slow, heavy cleaves — the biggest freeze and push
  saber: {
    hitStop: 0.04,
    knockback: 320,
    stagger: 0.18,
    finisherHitStop: 0.1,
    finisherKnockback: 720,
    finisherStagger: 0.42,
  },
  // 권법: fast short jabs that pin enemies in place (long stagger, little push) until the last blow
  fist: {
    hitStop: 0.02,
    knockback: 90,
    stagger: 0.22,
    finisherHitStop: 0.08,
    finisherKnockback: 820,
    finisherStagger: 0.35,
  },
  // 창법: long thrusts that drive the line straight back
  spear: {
    hitStop: 0.025,
    knockback: 280,
    stagger: 0.12,
    finisherHitStop: 0.07,
    finisherKnockback: 620,
    finisherStagger: 0.3,
  },
};

/** Shared hit-feel rules for every damage source. */
export const HIT_FEEL_RULES = {
  /** Knockback velocity decay per second (exponential). */
  knockbackDecay: 12,
  /** Slide speed for hits without their own knockback (보조 무공·검강·반격): ≈ 11 px total. */
  defaultKnockback: 130,
  /** Bosses slide this fraction (a slight nudge that sells the hit) and are never staggered. */
  bossKnockbackScale: 0.15,
  /** Crit swings freeze at least this long. */
  critHitStop: 0.045,
  /** 파갑 일섬 freeze: the decisive 2nd beat gets the longest stop of any primary hit. */
  armorBreakHitStop: 0.12,
  /** With this many enemies on screen, ordinary primary hit-stops are scaled down so a mob fight doesn't stutter. */
  crowdHitStopEnemyCount: 20,
  crowdHitStopScale: 0.5,
  /** Just Dodge counter wave: freeze, knockback, stagger. */
  counterHitStop: 0.04,
  counterKnockback: 520,
  counterStagger: 0.35,
};

export interface AuxiliarySkillDef {
  id: string;
  name: string;
  /** Compact 2-3 char label for 375px mobile HUD slots (avoids ellipsis truncation). */
  shortName: string;
  hanja: string;
  element: ElementType;
  /** 4대 진영 affiliation (determines seal tint, faction alignment, and future envoy deals). */
  faction: FactionId;
  description: string;
  evolutionDesc: string;
  cooldown: number;
  damage: number;
  range: number;
  projectileSpeed: number;
  count: number;
  color: number;
  /** Secondary highlight color for the effect (불꽃 심지, 서리 광택 등) */
  accentColor: number;
  fx: MartialFxKind;
  behavior: AuxBehavior;
  /** 문파 motif, shown in the shop. */
  sect: string;
  cost: number;
  evo?: SkillEvolution;
}

/** Default primary weapon (also the fallback for unknown / old saved ids). */
export const DEFAULT_PRIMARY_WEAPON = 'saber';

export const PRIMARY_WEAPONS: Record<string, PrimaryWeaponDef> = {
  saber: {
    id: 'saber',
    name: '패왕광도',
    hanja: '霸王狂刀',
    school: '도법',
    heroStyle: 'SABER',
    description: '대도를 크게 휘둘러 넓은 범위를 쓸어버립니다. 마지막 내려찍기가 적을 멀리 날려 보냅니다.',
    passiveName: '패왕검기',
    passiveDesc: '3타 마무리가 베는 적마다 피해 +6%(최대 +36%), 3명 이상 적중 시 진기 +12 즉시 수급',
    cooldown: 2.0,
    damage: 55, // 55 * 1.75 / 2.0 = 48.1 DPS
    range: 230,
    arcAngle: Math.PI * 0.55,
    color: 0x1a1817,
    comboGap: 0.2,
    innateSkillId: 'fire_lotus',
    auxSkills: ['fire_lotus', 'wind_vortex', 'ink_shadow'],
  },
  fist: {
    id: 'fist',
    name: '금강나한권',
    hanja: '金剛羅漢拳',
    school: '권법',
    heroStyle: 'FIST',
    description: '짧고 빠른 연타로 적을 붙잡아 두고, 마지막 정권으로 권풍을 터뜨립니다.',
    passiveName: '금강보법',
    passiveDesc: '3타 마무리 적중 시 1.5초간 이동속도 +12% 증가 (근접 인파이터 기동력 특화)',
    cooldown: 0.7,
    damage: 22, // 22 * 1.75 / 0.70 = 55.0 DPS
    range: 130,
    arcAngle: Math.PI * 0.5,
    color: 0xb81d13,
    comboGap: 0.09,
    innateSkillId: 'lightning_chain',
    auxSkills: ['lightning_chain', 'fire_palm', 'ice_prison'],
  },
  spear: {
    id: 'spear',
    name: '탈명십삼창',
    hanja: '奪命十三槍',
    school: '창법',
    heroStyle: 'SPEAR',
    description: '긴 창으로 멀리 찔러 일직선의 적을 꿰뚫고 밀어냅니다. 가장 먼 거리에서 싸웁니다.',
    passiveName: '일점돌파',
    passiveDesc: '180px 이상 원거리 끝자락 타격 시 치명타 +25% · 철갑 방패 관통(+35% 추가 피해)',
    cooldown: 1.33,
    damage: 32, // 32 * 1.75 / 1.33 = 42.1 DPS
    range: 320,
    arcAngle: Math.PI * 0.16,
    color: 0x2b5b84,
    comboGap: 0.15,
    innateSkillId: 'wind_blade',
    auxSkills: ['wind_blade', 'ice_needle', 'lightning_step'],
  },
};

export const AUXILIARY_SKILLS: AuxiliarySkillDef[] = [
  {
    id: 'fire_palm',
    name: '혈천파쇄권',
    shortName: '파쇄',
    hanja: '血天破碎拳',
    sect: '권마당',
    faction: 'BLOOD_SECT',
    element: 'BURN',
    behavior: 'LOB_POOL',
    description: '적이 가장 많이 모인 곳에 핏빛 권기(拳氣)를 날려, 끓어오르는 혈기 장판을 남깁니다 (밟은 적 내상).',
    evolutionDesc: '★3 초식 진화: 핏빛 권기 3발이 연달아 내리꽂혀 거대한 혈해(血海) 장판을 펼칩니다.',
    cooldown: 6.4,
    damage: 34,
    range: 380,
    projectileSpeed: 520,
    count: 1,
    color: 0xa81b12,
    accentColor: 0xff5a50,
    fx: 'FIREBALL',
    cost: 35,
    evo: { poolRadius: 82, poolRadius3: 100, poolDuration: 2.2, poolTick: 0.4, poolTickDamage: 0.28, meteors3: 3 },
  },
  {
    id: 'fire_lotus',
    name: '이십사수매화검법',
    shortName: '매화',
    hanja: '二十四手梅花劍法',
    sect: '화산파',
    faction: 'ORTHODOX',
    element: 'BURN',
    behavior: 'FINISHER_BURST',
    description: '주무기 마무리 일격(3타)이 적중하면 그 자리에서 매화 검기가 흩날리며 폭발해 내상을 남깁니다.',
    evolutionDesc: '★3 초식 진화: 만개한 매화나무 환영과 함께 꽃보라가 두 번 연쇄 폭발합니다.',
    cooldown: 2.4,
    damage: 31,
    range: 130,
    projectileSpeed: 0,
    count: 1,
    color: 0xc41d21,
    accentColor: 0xffb3c0,
    fx: 'FLAME_LOTUS',
    cost: 35,
    evo: { echoDelay3: 0.25 },
  },
  {
    id: 'wind_blade',
    name: '무영쾌검·일섬',
    shortName: '일섬',
    hanja: '無影快劍·一閃',
    sect: '금의위',
    faction: 'IMPERIAL',
    element: 'WIND',
    behavior: 'MOVE_LINE',
    description: '이동하는 방향으로 공간을 가르는 수묵 섬광을 날려 일직선의 적을 꿰뚫어 벱니다.',
    evolutionDesc: '★3 초식 진화: 전방 쌍섬(2줄)과 함께 앞뒤 좌우로 십자(十) 참격이 뻗어 모든 적을 관통합니다 (뒤·옆 섬광은 절반 위력).',
    cooldown: 4.2,
    damage: 33,
    range: 520,
    projectileSpeed: 900,
    count: 1,
    color: 0x1a1817,
    accentColor: 0xf2ece1,
    fx: 'WIND_CRESCENT',
    cost: 35,
    evo: { basePierce: 4, pierce3: 99, radius3: 16, cross3: true, crossDamage3: 0.5 },
  },
  {
    id: 'wind_vortex',
    name: '태극혜검진',
    shortName: '태극',
    hanja: '太極慧劍陣',
    sect: '무당파',
    faction: 'ORTHODOX',
    element: 'WIND',
    behavior: 'AURA',
    description: '태극 검기가 몸 주위를 휘돌며 다가오는 적을 베고 밀어냅니다.',
    evolutionDesc: '★3 초식 진화: 회전 반경이 넓어지고 기류막이 적의 투사체를 튕겨 냅니다.',
    cooldown: 3.2,
    damage: 12,
    range: 120,
    projectileSpeed: 0,
    count: 1,
    color: 0x2e5a44,
    accentColor: 0xe8f1ea,
    fx: 'WHIRLWIND',
    cost: 35,
    evo: { ticks: 4, ticks3: 4, tickInterval: 0.4, knockback3: 18, deflect3: true },
  },
  {
    id: 'ice_needle',
    name: '만천화우',
    shortName: '독침',
    hanja: '滿天花雨',
    sect: '남만독종',
    faction: 'OUTLAND',
    element: 'BURN',
    behavior: 'DISTINCT_VOLLEY',
    description: '맹독 암기 6발을 하늘 높이 흩뿌립니다. 첫 발은 가장 가까운 적에게 꽂히고, 나머지는 그 주변에 독침 비로 쏟아져 그 자리의 적에게 내상을 입힙니다.',
    evolutionDesc: '★3 초식 진화: 10발의 맹독침이 더 넓게 쏟아지고, 꽂힌 적은 독기가 퍼져 그 자리에서 마비됩니다.',
    cooldown: 4.2,
    damage: 26,
    range: 380,
    projectileSpeed: 620,
    count: 6,
    color: 0x2f6b2a,
    accentColor: 0xb6e86a,
    fx: 'POISON_NEEDLE',
    cost: 35,
    evo: { count3: 10, freeze3: 0.8, radius3: 14 },
  },
  {
    id: 'ice_prison',
    name: '현무빙갑',
    shortName: '빙갑',
    hanja: '玄武氷甲',
    sect: '북해빙궁',
    faction: 'OUTLAND',
    element: 'CHILL',
    behavior: 'REACTIVE_NOVA',
    description: '적이 바짝 붙거나 피격당하면 얼음 방패와 서리 파동이 터져 나가 주변을 결빙시킵니다.',
    evolutionDesc: '★3 초식 진화: 발밑에 현무 결빙진이 깔려 적을 속박하고, 3초간 받는 피해가 40% 줄어듭니다.',
    cooldown: 5.2,
    damage: 54,
    range: 150,
    projectileSpeed: 0,
    count: 1,
    color: 0x4a89bc,
    accentColor: 0xc9e6ff,
    fx: 'FROST_NOVA',
    cost: 35,
    evo: { triggerRange: 70, root3: 1.6, guardReduction3: 0.4, guardDuration3: 3 },
  },
  {
    id: 'lightning_step',
    name: '구천뇌격',
    shortName: '뇌격',
    hanja: '九天雷擊',
    sect: '곤륜파',
    faction: 'ORTHODOX',
    element: 'THUNDER',
    behavior: 'SKY_STRIKE',
    description: '내상·결빙이 걸린 적을 먼저 노려 먹구름을 부르고 황금 벼락을 내리꽂아 오행 상생을 터뜨립니다.',
    evolutionDesc: '★3 초식 진화: 벼락 3줄기가 떨어지고, 떨어진 자리마다 두 갈래 뇌전이 주변 적에게 튑니다.',
    cooldown: 4.2,
    damage: 64,
    range: 420,
    projectileSpeed: 0,
    count: 1,
    color: 0xc4820e,
    accentColor: 0xfff59a,
    fx: 'LIGHTNING_BOLT',
    cost: 35,
    evo: { count3: 3, chain3: 2, chainRange: 170, chainDamage: 0.3 },
  },
  {
    id: 'lightning_chain',
    name: '백보신권·뇌전',
    shortName: '뇌전',
    hanja: '百步神拳·雷電',
    sect: '소림사',
    faction: 'ORTHODOX',
    element: 'THUNDER',
    behavior: 'CHAIN',
    description: '권풍에 실린 푸른 뇌전이 적의 몸을 타고 4명까지 튕기며 감전 경직을 일으킵니다.',
    evolutionDesc: '★3 초식 진화: 7명까지 튕기고, 마지막 적의 몸에서 푸른 뇌구가 폭발합니다.',
    cooldown: 4.6,
    damage: 45,
    range: 260,
    projectileSpeed: 0,
    count: 1,
    color: 0x3a6fd8,
    accentColor: 0xe0ecff,
    fx: 'THUNDER_ORB',
    cost: 35,
    evo: { jumps: 4, jumps3: 7, chainRange: 170, chainDamage: 0.85, chainStagger: 0.18, blastRadius3: 90, blastDamage3: 0.8 },
  },
  {
    id: 'ink_shadow',
    name: '어검술·묵룡',
    shortName: '묵룡',
    hanja: '御劍術·墨龍',
    sect: '만검종',
    faction: 'BLOOD_SECT',
    element: 'NONE',
    behavior: 'ORBIT_SWORDS',
    description: '먹물로 빚은 비검 3자루가 몸 주위를 공전하다가 가까운 적들을 꿰뚫으며 날아갑니다.',
    evolutionDesc: '★3 초식 진화: 6자루의 묵검이 용처럼 굽이치며 날아 모든 적을 관통합니다.',
    cooldown: 6.8,
    damage: 38,
    range: 420,
    projectileSpeed: 640,
    count: 3,
    color: 0x1a1817,
    accentColor: 0xb81d13,
    fx: 'INK_SWORD',
    cost: 35,
    evo: { count3: 6, basePierce: 2, pierce3: 99, orbitRadius: 54, orbitTime: 1.25 },
  },
  {
    id: 'imperial_chain',
    name: '금의포박쇄',
    shortName: '포박',
    hanja: '錦衣捕縛鎖',
    sect: '금의위',
    faction: 'IMPERIAL',
    element: 'CHILL',
    behavior: 'CHAIN_WHIRL',
    description: '거대한 강철 철쇄 2가닥이 3.2초간 몸 주위를 믹서기 날처럼 고속 회전하며 다가오는 적을 후려쳐 튕겨내고 포박하며, 날아드는 암기를 쳐냅니다.',
    evolutionDesc: '★3 초식 진화: 철쇄 3가닥이 붉게 달아오르는 적열화 — 후려칠 때마다 화상 추가 피해를 입히고 더 오래 포박합니다.',
    cooldown: 6.0,
    damage: 18,
    range: 105,
    projectileSpeed: 0,
    count: 2,
    color: 0x5f7488,
    accentColor: 0xffb347,
    fx: 'IMPERIAL_CHAIN',
    cost: 35,
    evo: { count3: 3, whirlTime: 3.2, tickInterval: 0.25, root: 0.45, root3: 0.75, burn3: 0.45 },
  },
  {
    id: 'imperial_crossbow',
    name: '어림파진창',
    shortName: '파진',
    hanja: '御林破陣槍',
    sect: '어림군',
    faction: 'IMPERIAL',
    element: 'THUNDER',
    behavior: 'RAPID_VOLLEY',
    description: '바라보는 방향으로 날카로운 황금빛 창기 3발을 고속 연속 발사해 전방의 적을 맹렬하게 꿰뚫습니다.',
    evolutionDesc: '★3 초식 진화: 창기 3연발 끝에 황금빛 용 형상의 거대한 창기가 포효하며 전방의 모든 적을 꿰뚫습니다.',
    cooldown: 4.8,
    damage: 34,
    range: 540,
    projectileSpeed: 980,
    count: 3,
    color: 0x9a6b16,
    accentColor: 0xfff1a8,
    fx: 'CROSSBOW_BOLT',
    cost: 35,
    evo: { count3: 3, basePierce: 3, pierce3: 5, volleyGap3: 0.085, dragonDamage3: 2.4, dragonSpeed3: 560, dragonRadius3: 30 },
  },
  {
    id: 'blood_corpse_nova',
    name: '혈마강시진',
    shortName: '강시',
    hanja: '血魔殭屍陣',
    sect: '혈교단',
    faction: 'BLOOD_SECT',
    element: 'BURN',
    behavior: 'CORPSE_SEAL',
    description: '핏빛 강시를 소환합니다. 강시는 적에게 3번 뛰어들며 착지할 때마다 주변을 밀쳐내고 타격한 뒤 혈인 폭발을 일으킵니다. 적 처치 시에도 20%(★2 25%) 확률로 시체가 화염 폭발합니다.',
    evolutionDesc: '★3 초식 진화: 강시가 5번 뛰어들고 폭발 반경 +40%, 시체 폭발 발동 확률이 40%로 상승합니다.',
    cooldown: 5.2,
    damage: 48,
    range: 340,
    projectileSpeed: 0,
    count: 1,
    color: 0xa81b12,
    accentColor: 0xff6b35,
    fx: 'BLOOD_SEAL',
    cost: 35,
    evo: { hops: 3, hops3: 5, stompRadius: 58, stompDamage: 0.4, blastRadius3: 155 },
  },
  {
    id: 'outland_frost_lotus',
    name: '천잠빙화검',
    shortName: '빙화',
    hanja: '天蠶氷花劍',
    sect: '천산파',
    faction: 'OUTLAND',
    element: 'CHILL',
    behavior: 'SWING_BLOSSOM',
    description: '3초간 검세를 펼쳐, 주무기를 휘두를 때마다 얼음꽃 모양의 차가운 검기 3송이를 몸 주위 사방으로 날려 관통하며 결빙시킵니다.',
    evolutionDesc: '★3 초식 진화: 휘두를 때마다 얼음꽃 5송이가 날아가 적을 얼리고, 마무리 일격의 얼음꽃은 끝에서 서리 폭발합니다.',
    cooldown: 5.6,
    damage: 14,
    range: 270,
    projectileSpeed: 430,
    count: 3,
    color: 0x256347,
    accentColor: 0xcff6ff,
    fx: 'FROST_LOTUS',
    cost: 35,
    evo: { stanceTime: 3.0, perSwing: 3, perSwing3: 5, freeze3: 0.35, blastRadius3: 72, blastDamage3: 0.9 },
  },
];

export type SynergyId =
  | 'fire_wind_chain'
  | 'ice_thunder_shatter'
  | 'thunder_fire_burst'
  | 'ice_wind_blizzard';

export interface SynergyRule {
  id: SynergyId;
  name: string;
  hanja: string;
  statusTrigger: 'BURN' | 'CHILL';
  incomingTrigger: 'WIND' | 'THUNDER';
  bonusMultiplier: number;
  aoeRadius: number;
  color: number;
  description: string;
}

export const SYNERGY_RULES: SynergyRule[] = [
  {
    id: 'fire_wind_chain',
    name: '화풍연환',
    hanja: '火風連環',
    statusTrigger: 'BURN',
    incomingTrigger: 'WIND',
    bonusMultiplier: 1.6,
    aoeRadius: 150,
    color: 0xd94814,
    description: 'BURN + WIND: 반경 150px 화염 폭발 피해 및 범위 내 모든 적에게 내상(內傷) 전이!',
  },
  {
    id: 'ice_thunder_shatter',
    name: '빙뢰파쇄',
    hanja: '氷雷破碎',
    statusTrigger: 'CHILL',
    incomingTrigger: 'THUNDER',
    bonusMultiplier: 2.0,
    aoeRadius: 130,
    color: 0x5e7ce2,
    description: 'CHILL + THUNDER: 대상 현재 체력 비례 추가 고정 피해 및 1.2초 기절!',
  },
  {
    id: 'thunder_fire_burst',
    name: '뇌화폭렬',
    hanja: '雷火爆裂',
    statusTrigger: 'BURN',
    incomingTrigger: 'THUNDER',
    bonusMultiplier: 2.5,
    aoeRadius: 140,
    color: 0xe63946,
    description: 'BURN + THUNDER: 단일 대상 2.5배 치명타 폭발 및 주변 적 강한 넉백!',
  },
  {
    id: 'ice_wind_blizzard',
    name: '빙풍한파',
    hanja: '氷風寒波',
    statusTrigger: 'CHILL',
    incomingTrigger: 'WIND',
    bonusMultiplier: 1.85,
    aoeRadius: 170,
    color: 0x3a86ff,
    description: 'CHILL + WIND: 전방 부채꼴 냉기 돌풍 방출 및 결빙(結氷) 지속시간 초기화!',
  },
];

// ───────────────────────────── 문파 융합 초식 (Sect Fusion Skills) ─────────────────────────────

export type FusionId =
  | 'toxic_taiji'
  | 'plum_thunder'
  | 'venom_swords'
  | 'thunder_flash'
  | 'frostfire_aegis'
  | 'gale_venom'
  | 'chain_crossbow'
  | 'blood_inferno'
  | 'chain_swords'
  | 'lotus_gale';

export const FUSION_BITS = {
  toxic_taiji: 1 << 0,
  plum_thunder: 1 << 1,
  venom_swords: 1 << 2,
  thunder_flash: 1 << 3,
  frostfire_aegis: 1 << 4,
  gale_venom: 1 << 5,
  chain_crossbow: 1 << 6,
  blood_inferno: 1 << 7,
  chain_swords: 1 << 8,
  lotus_gale: 1 << 9,
} as const;

export interface SectFusionDef {
  id: FusionId;
  bit: number;
  name: string;
  hanja: string;
  skillA: string;
  skillB: string;
  /** Minimum star required on BOTH component skills to unlock the fusion. */
  minStar: 2;
  color: string;
  description: string;
}

export const SECT_FUSIONS: readonly SectFusionDef[] = [
  {
    id: 'toxic_taiji',
    bit: FUSION_BITS.toxic_taiji,
    name: '독화태극진',
    hanja: '毒火太極陣',
    skillA: 'fire_palm',
    skillB: 'wind_vortex',
    minStar: 2,
    color: '#c93416',
    description: '태극혜검진이 회전할 때마다 화독 불길이 번져 내상을 걸고, 주기적으로 발밑에 소형 혈기 장판을 펼칩니다.',
  },
  {
    id: 'plum_thunder',
    bit: FUSION_BITS.plum_thunder,
    name: '자전매화뇌',
    hanja: '紫電梅花雷',
    skillA: 'fire_lotus',
    skillB: 'lightning_step',
    minStar: 2,
    color: '#7b4b94',
    description: '이십사수매화검법 폭발 시 범위 내 가장 가까운 적에게 자색 낙뢰가 기폭되어 뇌화폭렬을 자동 유도합니다.',
  },
  {
    id: 'venom_swords',
    bit: FUSION_BITS.venom_swords,
    name: '천독검우',
    hanja: '千毒劍雨',
    skillA: 'ink_shadow',
    skillB: 'ice_needle',
    minStar: 2,
    color: '#2d6e52',
    description: '묵룡 비검이 발사될 때마다 좌우로 맹독침 2발을 흩뿌려 주변 적에게 내상을 퍼뜨립니다.',
  },
  {
    id: 'thunder_flash',
    bit: FUSION_BITS.thunder_flash,
    name: '뇌광일섬',
    hanja: '雷光一閃',
    skillA: 'wind_blade',
    skillB: 'lightning_chain',
    minStar: 2,
    color: '#3a6fd8',
    description: '무영쾌검·일섬이 적을 관통할 때마다 주변 3명에게 푸른 연쇄 번개가 동시 방전됩니다.',
  },
  {
    id: 'frostfire_aegis',
    bit: FUSION_BITS.frostfire_aegis,
    name: '빙화호신강',
    hanja: '冰火護身罡',
    skillA: 'ice_prison',
    skillB: 'fire_palm',
    minStar: 2,
    color: '#b81d13',
    description: '현무빙갑 발동 시 발밑에 혈기 장판을 동시에 펼쳐 결빙·내상을 겹치고, 혈천파쇄권 남은 쿨타임을 절반으로 줄입니다.',
  },
  {
    id: 'gale_venom',
    bit: FUSION_BITS.gale_venom,
    name: '풍독선풍',
    hanja: '風毒旋風',
    skillA: 'ice_needle',
    skillB: 'wind_vortex',
    minStar: 2,
    color: '#2e7a56',
    description: '만천화우 발동 시 태극 기류가 독침을 재가속시켜 사방 360°로 관통 독풍침 6발을 추가 방사합니다.',
  },
  {
    id: 'chain_crossbow',
    bit: FUSION_BITS.chain_crossbow,
    name: '뇌쇄참수진',
    hanja: '雷鎖斬首陣',
    skillA: 'imperial_chain',
    skillB: 'imperial_crossbow',
    minStar: 2,
    color: '#5a3278',
    description: '금의포박쇄에 포박된 적에게 어림파진창이 적중하면 확정 치명타 및 반경 110px 빙뢰 폭발을 일으킵니다.',
  },
  {
    id: 'blood_inferno',
    bit: FUSION_BITS.blood_inferno,
    name: '혈화연옥',
    hanja: '血火煉獄',
    skillA: 'blood_corpse_nova',
    skillB: 'fire_palm',
    minStar: 2,
    color: '#a81b12',
    description: '혈천파쇄권 장판 위에서 적이 처치되면 혈마강시진이 1.6배 반경으로 즉시 연쇄 대폭발을 일으킵니다.',
  },
  {
    id: 'chain_swords',
    bit: FUSION_BITS.chain_swords,
    name: '자전철쇄검',
    hanja: '紫電鐵鎖劍',
    skillA: 'imperial_chain',
    skillB: 'ink_shadow',
    minStar: 2,
    color: '#4c2c69',
    description: '금의포박쇄가 적을 후려칠 때마다(0.9초 간격) 그 적에게 먹물 비검 2자루가 즉시 사출되어 협공합니다.',
  },
  {
    id: 'lotus_gale',
    bit: FUSION_BITS.lotus_gale,
    name: '빙화폭풍진',
    hanja: '氷花暴風陣',
    skillA: 'outland_frost_lotus',
    skillB: 'wind_blade',
    minStar: 2,
    color: '#256347',
    description: '무영쾌검·일섬 시전 시 사방으로 얼음꽃 검기 4송이가 관통 비산하며 빙풍한파 연쇄를 일으킵니다.',
  },
];

/**
 * Zero-GC bitmask of active 문파 융합 초식 (called per frame in WeaponSystem.update).
 * Uses plain index loops with zero allocations.
 */
export function computeFusionMask(equipped: readonly { skillId: string; star: number }[]): number {
  let mask = 0;
  const n = equipped.length;
  for (let f = 0; f < SECT_FUSIONS.length; f++) {
    const def = SECT_FUSIONS[f];
    let hasA = false;
    let hasB = false;
    for (let i = 0; i < n; i++) {
      const eq = equipped[i];
      if (eq.star < def.minStar) continue;
      if (eq.skillId === def.skillA) hasA = true;
      else if (eq.skillId === def.skillB) hasB = true;
    }
    if (hasA && hasB) mask |= def.bit;
  }
  return mask;
}

/** UI helper: returns currently active SectFusionDef list (outside combat loop). */
export function getActiveFusions(equipped: readonly { skillId: string; star: number }[]): SectFusionDef[] {
  const mask = computeFusionMask(equipped);
  if (mask === 0) return [];
  const out: SectFusionDef[] = [];
  for (let f = 0; f < SECT_FUSIONS.length; f++) {
    if (mask & SECT_FUSIONS[f].bit) out.push(SECT_FUSIONS[f]);
  }
  return out;
}

/**
 * Tavern UI helper: given a skill card and currently equipped skills, returns fusion(s) that this skill
 * pairs with among already-equipped skills (so the player sees "융합 가능: 독화태극진" immediately!).
 */
export function findPotentialFusionsFor(
  skillId: string,
  equipped: readonly { skillId: string; star: number }[]
): SectFusionDef[] {
  const out: SectFusionDef[] = [];
  for (let f = 0; f < SECT_FUSIONS.length; f++) {
    const def = SECT_FUSIONS[f];
    const partnerId = def.skillA === skillId ? def.skillB : def.skillB === skillId ? def.skillA : null;
    if (!partnerId) continue;
    if (equipped.some((e) => e.skillId === partnerId)) {
      out.push(def);
    }
  }
  return out;
}

