import { EnemyArchetypeId } from './enemies';

export interface WaveDef {
  wave: number;
  title: string;
  duration: number; // seconds
  spawnInterval: number;
  hpMultiplier: number;
  /** Stage-based enemy attack scaling (1.00x in Wave 1 -> 1.75x in Wave 12). */
  atkMultiplier: number;
  enemyPool: EnemyArchetypeId[];
  bossId?: EnemyArchetypeId;
  /**
   * Chance per reinforcement that it arrives as a 포위진 RING (evenly around the hero) or a 협공 PINCER
   * (split into two groups on opposite sides) instead of one cluster. Omitted = always a single cluster.
   */
  formations?: { ring: number; pincer: number };
}

/** Reinforcement placement around the hero (px). Opening squads spawn close so a chapter starts fighting at once. */
export const SPAWN_RULES = {
  initialDist: 300,
  initialDistJitter: 60,
  clusterDist: 480,
  clusterDistJitter: 140,
  ringDist: 430,
  pincerDist: 450,
} as const;

/** Seconds a boss wave keeps running after the boss falls, so its death animation can play out. */
export const BOSS_DEATH_GRACE = 1.8;
/** Seconds to linger after the last enemy dies before opening the tavern (마지막 유닛 사망 후 유예). */
export const WAVE_CLEAR_GRACE = 1.0;

/**
 * Coin economy outside regular kill drops (see docs/balance-sheet.md · 경제).
 * Kill drops were cut to 1~2냥 so the 4-slot ★3 build completes around chapter 10 instead of 6.
 */
export const WAVE_CLEAR_COINS = 30;
/** 황실 군수 수레 (9~12장) destroyed in time: coins & HP restored. */
export const IMPERIAL_CART_REWARD = { coins: 20, hp: 25 } as const;

export const WAVE_DEFS: WaveDef[] = [
  {
    wave: 1,
    title: '제1장 · 잔월객잔의 습격',
    duration: 25,
    spawnInterval: 1.05,
    hpMultiplier: 1.2,
    atkMultiplier: 1.0,
    enemyPool: ['ENM_THUG'],
  },
  {
    wave: 2,
    title: '제2장 · 흑풍의 그림자',
    duration: 28,
    spawnInterval: 1.0,
    hpMultiplier: 1.55,
    atkMultiplier: 1.05,
    enemyPool: ['ENM_THUG', 'ENM_ASSASSIN'],
  },
  {
    wave: 3,
    title: '제3장 · 만독의 화살비',
    duration: 30,
    spawnInterval: 0.95,
    hpMultiplier: 1.95,
    atkMultiplier: 1.1,
    enemyPool: ['ENM_THUG', 'ENM_ASSASSIN', 'ENM_ARCHER'],
  },
  {
    wave: 4,
    title: '제4장 · 철갑의 포위망',
    duration: 32,
    spawnInterval: 0.9,
    hpMultiplier: 2.2,
    atkMultiplier: 1.16,
    enemyPool: ['ENM_ASSASSIN', 'ENM_ARCHER', 'ENM_SHIELD'],
  },
  {
    wave: 5,
    title: '제5장 · 혈시충의 광란',
    duration: 35,
    spawnInterval: 0.92,
    hpMultiplier: 2.75,
    atkMultiplier: 1.22,
    enemyPool: ['ENM_ASSASSIN', 'ENM_SHIELD', 'ENM_BOMBER'],
  },
  {
    wave: 6,
    title: '제6장 · 사파 좌호법 강림 (중간 보스)',
    duration: 45,
    spawnInterval: 1.15,
    hpMultiplier: 3.4,
    atkMultiplier: 1.28,
    enemyPool: ['ENM_THUG', 'ENM_ASSASSIN', 'ENM_ARCHER'],
    bossId: 'BOSS_LEFT_GUARD',
  },
  {
    wave: 7,
    title: '제7장 · 혈마 주술진',
    duration: 35,
    spawnInterval: 0.82,
    hpMultiplier: 4.1,
    atkMultiplier: 1.35,
    enemyPool: ['ENM_ARCHER', 'ENM_BOMBER', 'ENM_MAGE'],
  },
  {
    wave: 8,
    title: '제8장 · 흑풍야차의 협공',
    duration: 35,
    spawnInterval: 0.84,
    hpMultiplier: 4.7,
    atkMultiplier: 1.42,
    enemyPool: ['ENM_ASSASSIN', 'ENM_SHIELD', 'ENM_MAGE'],
    formations: { ring: 0.15, pincer: 0.3 },
  },
  {
    wave: 9,
    title: '제9장 · 혈하성(血河城) 입구',
    duration: 38,
    spawnInterval: 0.84,
    hpMultiplier: 5.6,
    atkMultiplier: 1.5,
    enemyPool: ['ENM_SHIELD', 'ENM_BOMBER', 'ENM_MAGE'],
    formations: { ring: 0.25, pincer: 0.2 },
  },
  {
    wave: 10,
    title: '제10장 · 십만대산의 포효',
    duration: 40,
    spawnInterval: 0.82,
    hpMultiplier: 6.5,
    atkMultiplier: 1.58,
    enemyPool: ['ENM_ASSASSIN', 'ENM_ARCHER', 'ENM_SHIELD', 'ENM_BOMBER', 'ENM_MAGE'],
    formations: { ring: 0.2, pincer: 0.3 },
  },
  {
    wave: 11,
    title: '제11장 · 천마전 호위대',
    duration: 40,
    spawnInterval: 0.86,
    hpMultiplier: 7.4,
    atkMultiplier: 1.66,
    enemyPool: ['ENM_ASSASSIN', 'ENM_SHIELD', 'ENM_BOMBER', 'ENM_MAGE'],
    formations: { ring: 0.3, pincer: 0.3 },
  },
  {
    wave: 12,
    title: '종장 · 천마혈존과의 결전 (최종 보스)',
    duration: 60,
    spawnInterval: 1.05,
    hpMultiplier: 8.2,
    atkMultiplier: 1.75,
    enemyPool: ['ENM_ASSASSIN', 'ENM_BOMBER', 'ENM_MAGE'],
    bossId: 'BOSS_BLOOD_LORD',
  },
];
