export type ElementType = 'NONE' | 'BURN' | 'WIND' | 'CHILL' | 'THUNDER';

/** Player-facing element names (UI shows these instead of the raw enum). */
export const ELEMENT_LABELS: Record<ElementType, string> = {
  NONE: '무속성',
  BURN: '화(火)',
  WIND: '풍(風)',
  CHILL: '빙(氷)',
  THUNDER: '뇌(雷)',
};

/**
 * Visual archetype of an auxiliary martial art (무공 이펙트 종류).
 * `effects/MartialArtFX.ts` maps each kind to its own procedural ink-wash rendering.
 */
export type MartialFxKind =
  | 'FIREBALL' // 열화장: 화염 장력 혜성
  | 'FLAME_LOTUS' // 홍련검화: 피어나는 홍련 꽃잎 폭발
  | 'WIND_CRESCENT' // 질풍검기: 초승달 바람 칼날
  | 'WHIRLWIND' // 회풍낙엽: 낙엽이 휘도는 선풍
  | 'ICE_NEEDLE' // 빙백은침: 은빛 빙침
  | 'FROST_NOVA' // 현빙진기: 방사형 빙결 가시
  | 'LIGHTNING_BOLT' // 벽력섬: 지그재그 벼락
  | 'THUNDER_ORB' // 뇌전연환: 뇌전 구슬과 연쇄 전류
  | 'INK_SWORD'; // 묵혼검진: 먹물 비검

/**
 * 경공(대시) 재사용 대기시간.
 * 실제 쿨타임 = max(minCooldown, baseCooldown × (1 − 누적 쿨감)). 쿨감은 심법 증강(허공답보)으로 쌓입니다.
 */
export const LIGHTFOOT_DASH = {
  baseCooldown: 1.0,
  minCooldown: 0.2,
};

/** Crowd control & critical hits (data-driven so balance passes stay in one place). */
export const COMBAT_RULES = {
  /** Critical hits (primary weapon and auxiliary martial arts) deal this multiple. */
  critMultiplier: 1.8,
  /** Bosses only feel this fraction of any stun / freeze / root, so they can't be locked down. */
  bossCcMultiplier: 0.25,
  /** 빙뢰파쇄 stun on every enemy in the blast. */
  shatterStun: 1.2,
  /** Status (내상·결빙) duration applied by fire / ice hits. */
  statusDuration: 4.5,
};

/**
 * ★3 초식 진화 (and a few always-on traits) per auxiliary martial art. Anything left out uses the
 * generic star scaling in WeaponSystem (damage ×1.45/×2.25, range ×1.15/×1.38, +1/+3 projectiles,
 * pierce 1/2/4, cooldown ÷1.15/÷1.35).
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
  /** ★3 hits freeze (stun) the target for this long. */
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
}

export interface PrimaryWeaponDef {
  id: string;
  name: string;
  hanja: string;
  description: string;
  cooldown: number;
  damage: number;
  range: number;
  arcAngle: number; // radians
  color: number;
  /** Seconds between the swings of one 연타 (1~3 hits, see PRIMARY_COMBO). */
  comboGap: number;
}

/**
 * Each primary attack bursts into 1, 2 or 3 swings (rising cut → falling cut → lunge), rolled per attack
 * with these chances. The weapon's cooldown starts with the first swing; a new attack waits for the burst.
 */
export const PRIMARY_COMBO = {
  hitChances: [0.45, 0.35, 0.2] as readonly number[],
};

export interface AuxiliarySkillDef {
  id: string;
  name: string;
  hanja: string;
  element: ElementType;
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
  cost: number;
  evo?: SkillEvolution;
}

export const PRIMARY_WEAPONS: Record<string, PrimaryWeaponDef> = {
  crimson_sword: {
    id: 'crimson_sword',
    name: '혈영검법',
    hanja: '血影劍法',
    description: '빠르고 날카로운 초승달 형태의 혈검기를 전방으로 휘두릅니다.',
    cooldown: 1.0,
    damage: 44,
    range: 100,
    arcAngle: Math.PI * 0.65,
    color: 0xb81d13,
    comboGap: 0.17,
  },
  heavy_saber: {
    id: 'heavy_saber',
    name: '패왕광도',
    hanja: '霸王狂刀',
    description: '묵직한 흑먹 도기를 크게 휘둘러 넓은 범위의 적을 분쇄합니다.',
    cooldown: 1.75,
    damage: 90,
    range: 120,
    arcAngle: Math.PI * 0.95,
    color: 0x1a1817,
    comboGap: 0.22,
  },
  hidden_dagger: {
    id: 'hidden_dagger',
    name: '추혼비도',
    hanja: '追魂飛刀',
    description: '좁고 긴 직선 궤적으로 관통하는 비도를 연속 투척합니다.',
    cooldown: 0.67,
    damage: 32,
    range: 170,
    arcAngle: Math.PI * 0.22,
    color: 0x2b5b84,
    comboGap: 0.13,
  },
};

export const AUXILIARY_SKILLS: AuxiliarySkillDef[] = [
  {
    id: 'fire_palm',
    name: '열화장',
    hanja: '烈火掌',
    element: 'BURN',
    description: '적에게 화염 장력을 날려 내상(內傷)을 입힙니다.',
    evolutionDesc: '★3 초식 진화: 거대한 삼매진화 화염구를 3연발로 방출하며 관통합니다.',
    cooldown: 1.35,
    damage: 45,
    range: 350,
    projectileSpeed: 480,
    count: 1,
    color: 0xd94814,
    accentColor: 0xffb347,
    fx: 'FIREBALL',
    cost: 30,
    evo: { count3: 3, volleyGap3: 0.14, radius3: 17, pierce3: 99 },
  },
  {
    id: 'fire_lotus',
    name: '홍련검화',
    hanja: '紅蓮劍花',
    element: 'BURN',
    description: '주변에 폭발하는 붉은 연꽃 화염을 피워 내상(內傷)을 부여합니다.',
    evolutionDesc: '★3 초식 진화: 반경이 40% 확대되고 이중 홍련 화염진이 연속 폭발합니다.',
    cooldown: 2.5,
    damage: 100,
    range: 185,
    projectileSpeed: 0,
    count: 1,
    color: 0xb81d13,
    accentColor: 0xff7b3a,
    fx: 'FLAME_LOTUS',
    cost: 40,
    evo: { echoDelay3: 0.35 },
  },
  {
    id: 'wind_blade',
    name: '질풍검기',
    hanja: '疾風劍氣',
    element: 'WIND',
    description: '적을 관통하는 바람 칼날을 날려 화풍연환·빙풍한파를 격발합니다.',
    evolutionDesc: '★3 초식 진화: 5방향 폭풍 검기를 동시에 사출하고 모든 적을 관통합니다.',
    cooldown: 1.5,
    damage: 38,
    range: 430,
    projectileSpeed: 560,
    count: 2,
    color: 0x3b7a57,
    accentColor: 0xcfe8d4,
    fx: 'WIND_CRESCENT',
    cost: 30,
    evo: { basePierce: 2, pierce3: 99 },
  },
  {
    id: 'wind_vortex',
    name: '회풍낙엽',
    hanja: '廻風落葉',
    element: 'WIND',
    description: '몸 주위를 휘감는 선풍을 잠시 일으켜 접근하는 적을 연속으로 베어냅니다.',
    evolutionDesc: '★3 초식 진화: 거대한 태풍 검강이 오래 머물며 주변 적을 밀어내고 난도질합니다.',
    cooldown: 2.1,
    damage: 30,
    range: 165,
    projectileSpeed: 0,
    count: 1,
    color: 0x2e5a44,
    accentColor: 0x9cc79f,
    fx: 'WHIRLWIND',
    cost: 35,
    evo: { ticks: 3, ticks3: 6, tickInterval: 0.2, knockback3: 26 },
  },
  {
    id: 'ice_needle',
    name: '빙백은침',
    hanja: '氷魄銀針',
    element: 'CHILL',
    description: '차갑게 얼어붙는 은침을 흩뿌려 결빙(結氷) 둔화를 부여합니다.',
    evolutionDesc: '★3 초식 진화: 6발의 만년한빙 침이 적들을 꿰뚫으며 맞은 적을 즉시 동결시킵니다.',
    cooldown: 1.45,
    damage: 30,
    range: 360,
    projectileSpeed: 530,
    count: 3,
    color: 0x2b5b84,
    accentColor: 0xdff1ff,
    fx: 'ICE_NEEDLE',
    cost: 30,
    evo: { count3: 6, freeze3: 0.8 },
  },
  {
    id: 'ice_prison',
    name: '현빙진기',
    hanja: '玄氷眞氣',
    element: 'CHILL',
    description: '한기를 폭발시켜 주변 적들을 결빙(結氷) 상태로 만듭니다.',
    evolutionDesc: '★3 초식 진화: 극한의 한빙 영역이 넓게 퍼지며 적의 발을 묶어 움직이지 못하게 합니다.',
    cooldown: 2.8,
    damage: 78,
    range: 175,
    projectileSpeed: 0,
    count: 1,
    color: 0x4a89bc,
    accentColor: 0xc9e6ff,
    fx: 'FROST_NOVA',
    cost: 40,
    evo: { root3: 1.6 },
  },
  {
    id: 'lightning_step',
    name: '벽력섬',
    hanja: '霹靂閃',
    element: 'THUNDER',
    description: '적에게 뇌전(雷電)을 날려 빙뢰파쇄·뇌화폭렬을 일으킵니다.',
    evolutionDesc: '★3 초식 진화: 적중한 벼락이 주변 적 3명에게 연쇄로 튀어 감전시킵니다.',
    cooldown: 1.7,
    damage: 54,
    range: 400,
    projectileSpeed: 760,
    count: 1,
    color: 0x7b4b94,
    accentColor: 0xf1e4ff,
    fx: 'LIGHTNING_BOLT',
    cost: 35,
    evo: { chain3: 3, chainRange: 170, chainDamage: 0.7 },
  },
  {
    id: 'lightning_chain',
    name: '뇌전연환',
    hanja: '雷電連環',
    element: 'THUNDER',
    description: '다수의 적을 관통하며 흐르는 자색 뇌전 검기를 방출합니다.',
    evolutionDesc: '★3 초식 진화: 4줄기 자하뇌전이 전장을 가로지른 끝에서 폭렬합니다.',
    cooldown: 2.3,
    damage: 50,
    range: 410,
    projectileSpeed: 650,
    count: 2,
    color: 0x9b5de5,
    accentColor: 0xe7d4ff,
    fx: 'THUNDER_ORB',
    cost: 40,
    evo: { basePierce: 2, count3: 4, blastRadius3: 90, blastDamage3: 0.6 },
  },
  {
    id: 'ink_shadow',
    name: '묵혼검진',
    hanja: '墨魂劍陣',
    element: 'NONE',
    description: '순수한 먹물 어검을 사방으로 날려 주위의 적을 꿰뚫습니다.',
    evolutionDesc: '★3 초식 진화: 6자루의 묵혼신검이 전방위로 날아 적을 끝까지 관통합니다.',
    cooldown: 1.9,
    damage: 64,
    range: 380,
    projectileSpeed: 560,
    count: 3,
    color: 0x1a1817,
    accentColor: 0xb81d13,
    fx: 'INK_SWORD',
    cost: 45,
    evo: { radial: true, pierce3: 99 },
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
    bonusMultiplier: 2.1,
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
