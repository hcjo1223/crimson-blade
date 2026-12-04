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
    attackRange: 46,
    telegraphTime: 0.45,
    executeTime: 0.15,
    recoverTime: 0.4,
    coinDrop: 3,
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
    telegraphTime: 0.42,
    executeTime: 0.22,
    recoverTime: 0.4,
    coinDrop: 4,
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
    telegraphTime: 0.52,
    executeTime: 0.15,
    recoverTime: 0.85,
    coinDrop: 4,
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
    attackRange: 64,
    telegraphTime: 0.6,
    executeTime: 0.22,
    recoverTime: 0.65,
    coinDrop: 7,
    frontShieldReduction: 0.7,
    knockbackScale: 0.45,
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
    coinDrop: 5,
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
    coinDrop: 8,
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
    coinDrop: 90,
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
