export type EnemyArchetypeId =
  | 'ENM_THUG'
  | 'ENM_ASSASSIN'
  | 'ENM_ARCHER'
  | 'ENM_SHIELD'
  | 'ENM_BOMBER'
  | 'ENM_MAGE'
  | 'BOSS_LEFT_GUARD'
  | 'BOSS_BLOOD_LORD'
  | 'BOSS_SWORD_SAINT'
  | 'BOSS_IMPERIAL_CHIEF';

export interface EnemyDef {
  id: EnemyArchetypeId;
  name: string;
  hanja: string;
  maxHp: number;
  speed: number;
  radius: number;
  damage: number;
  attackRange: number;
  telegraphTime: number;
  executeTime: number;
  recoverTime: number;
  coinDrop: number;
  isBoss?: boolean;
  dashSpeed?: number;
  frontShieldReduction?: number; // e.g., 0.7 for 70% frontal projectile reduction
  /** Heavy units slide less when hit (1 = normal, 0 = immovable). Bosses use HIT_FEEL_RULES. */
  knockbackScale?: number;
  isBomber?: boolean;
  isRangedArcher?: boolean;
  isBloodMage?: boolean;
  /** Sweep arc (radians) for melee cleave enemies (renders visible ground fan & sector hitbox). */
  meleeArc?: number;
}

export const ENEMY_DEFS: Record<EnemyArchetypeId, EnemyDef> = {
  ENM_THUG: {
    id: 'ENM_THUG',
    name: '혈교 졸개',
    hanja: '血敎卒開',
    maxHp: 75,
    speed: 120,
    radius: 16,
    damage: 12,
    attackRange: 64,
    telegraphTime: 0.58,
    executeTime: 0.16,
    recoverTime: 0.42,
    coinDrop: 1,
    meleeArc: Math.PI * 0.62,
  },
  ENM_ASSASSIN: {
    id: 'ENM_ASSASSIN',
    name: '흑풍 살수',
    hanja: '黑風殺手',
    maxHp: 68,
    speed: 155,
    radius: 14,
    damage: 18,
    attackRange: 150,
    telegraphTime: 0.48,
    executeTime: 0.22,
    recoverTime: 0.4,
    coinDrop: 1,
    dashSpeed: 520,
  },
  ENM_ARCHER: {
    id: 'ENM_ARCHER',
    name: '만독궁수',
    hanja: '萬毒弓手',
    maxHp: 72,
    speed: 98,
    radius: 15,
    damage: 14,
    attackRange: 310,
    telegraphTime: 0.54,
    executeTime: 0.15,
    recoverTime: 0.85,
    coinDrop: 1,
    isRangedArcher: true,
  },
  ENM_SHIELD: {
    id: 'ENM_SHIELD',
    name: '철갑 역졸',
    hanja: '鐵甲力卒',
    maxHp: 215,
    speed: 76,
    radius: 23,
    damage: 24,
    attackRange: 80,
    telegraphTime: 0.68,
    executeTime: 0.22,
    recoverTime: 0.65,
    coinDrop: 2,
    frontShieldReduction: 0.7,
    knockbackScale: 0.45,
    meleeArc: Math.PI * 0.72,
  },
  ENM_BOMBER: {
    id: 'ENM_BOMBER',
    name: '혈시충',
    hanja: '血屍蟲',
    maxHp: 85,
    speed: 142,
    radius: 17,
    damage: 36,
    attackRange: 65,
    telegraphTime: 0.7,
    executeTime: 0.1,
    recoverTime: 0.2,
    coinDrop: 1,
    isBomber: true,
  },
  ENM_MAGE: {
    id: 'ENM_MAGE',
    name: '혈마 주술사',
    hanja: '血魔呪術師',
    maxHp: 115,
    speed: 92,
    radius: 18,
    damage: 26,
    attackRange: 360,
    telegraphTime: 0.55,
    executeTime: 0.2,
    recoverTime: 1.1,
    coinDrop: 2,
    isBloodMage: true,
  },
  BOSS_LEFT_GUARD: {
    id: 'BOSS_LEFT_GUARD',
    name: '사파 좌호법 · 흑혈도',
    hanja: '邪派左護法 黑血刀',
    maxHp: 3000,
    speed: 125,
    radius: 34,
    damage: 32,
    attackRange: 210,
    telegraphTime: 0.58,
    executeTime: 0.3,
    recoverTime: 0.6,
    coinDrop: 60,
    isBoss: true,
    dashSpeed: 540,
  },
  BOSS_BLOOD_LORD: {
    id: 'BOSS_BLOOD_LORD',
    name: '혈교 교주 · 천마혈존',
    hanja: '血敎敎主 天魔血尊',
    maxHp: 4500,
    speed: 138,
    radius: 40,
    damage: 42,
    attackRange: 250,
    telegraphTime: 0.55,
    executeTime: 0.35,
    recoverTime: 0.55,
    coinDrop: 300,
    isBoss: true,
    dashSpeed: 600,
  },
  BOSS_SWORD_SAINT: {
    id: 'BOSS_SWORD_SAINT',
    name: '구파일방 대장로 · 검선',
    hanja: '九派一幫 劍仙',
    maxHp: 4400,
    speed: 145,
    radius: 38,
    damage: 38,
    attackRange: 270,
    telegraphTime: 0.52,
    executeTime: 0.32,
    recoverTime: 0.5,
    coinDrop: 320,
    isBoss: true,
    dashSpeed: 580,
  },
  BOSS_IMPERIAL_CHIEF: {
    id: 'BOSS_IMPERIAL_CHIEF',
    name: '황실 금의위 총통 · 백면수라',
    hanja: '錦衣衛 總統',
    maxHp: 4600,
    speed: 162,
    radius: 36,
    damage: 44,
    attackRange: 240,
    telegraphTime: 0.48,
    executeTime: 0.3,
    recoverTime: 0.48,
    coinDrop: 350,
    isBoss: true,
    dashSpeed: 660,
  },
};

export interface BossCutinDef {
  id: EnemyArchetypeId;
  portrait: string;
  title: string;
  subtitle: string;
  hanja: string;
  accentHex: string;
  accentColor: number;
  introQuote: string;
  phase2Quote: string;
}

export const BOSS_CUTIN_META: Partial<Record<EnemyArchetypeId, BossCutinDef>> = {
  BOSS_LEFT_GUARD: {
    id: 'BOSS_LEFT_GUARD',
    portrait: './bosses/boss-left-guard.webp',
    title: '흑혈도',
    subtitle: '사파 좌호법 · 제6장 강적',
    hanja: '邪派左護法 黑血刀',
    accentHex: '#b81d13',
    accentColor: 0xb81d13,
    introQuote: '“문파도 없는 송사리가 감히 여기까지 기어왔군. 내 흑혈도의 제물이 되어라!”',
    phase2Quote: '【 2페이즈 각성 】 흑혈도: “제법이군… 이제 피바다를 보여 주마!”',
  },
  BOSS_BLOOD_LORD: {
    id: 'BOSS_BLOOD_LORD',
    portrait: './bosses/boss-blood-lord.webp',
    title: '천마혈존',
    subtitle: '혈천교 교주 · 종장 결전',
    hanja: '血敎敎主 天魔血尊',
    accentHex: '#a81b12',
    accentColor: 0xa81b12,
    introQuote: '“강호의 비급을 훔쳐 섞은 이단아여… 네 뼈와 피로 천마신공을 완성하리라!”',
    phase2Quote: '【 2페이즈 각성 · 혈해검진 】 천마혈존: “천마강림! 핏빛 검진 속에서 찢겨라!”',
  },
  BOSS_SWORD_SAINT: {
    id: 'BOSS_SWORD_SAINT',
    portrait: './bosses/boss-sword-saint.webp',
    title: '검선',
    subtitle: '구파일방 대장로 · 정파 심판',
    hanja: '九派一幫 劍仙',
    accentHex: '#9a6b16',
    accentColor: 0xb8860b,
    introQuote: '“사파의 마공에 물든 무문의 검이여… 천검의 이름으로 강호의 질서를 바로잡겠다.”',
    phase2Quote: '【 2페이즈 각성 · 천검진 】 검선: “만검귀종! 하늘의 심판을 받아라!”',
  },
  BOSS_IMPERIAL_CHIEF: {
    id: 'BOSS_IMPERIAL_CHIEF',
    portrait: './bosses/boss-imperial-chief.webp',
    title: '백면수라',
    subtitle: '황실 금의위 총통 · 토사구팽',
    hanja: '錦衣衛 總統',
    accentHex: '#5a3278',
    accentColor: 0x6b3fa0,
    introQuote: '“황실의 밀약은 쓸모가 다하면 피로 지우는 법… 이제 조용히 목을 내놓거라.”',
    phase2Quote: '【 2페이즈 각성 · 토사구팽 】 백면수라: “도망칠 곳은 없다. 만천암기로 꿰뚫어 주마!”',
  },
};

