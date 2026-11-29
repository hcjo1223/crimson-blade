export interface WaveDef {
  wave: number;
  title: string;
  duration: number; // seconds
  spawnInterval: number;
  hpMultiplier: number;
  enemyPool: string[];
  bossId?: string;
}

export const WAVE_DEFS: WaveDef[] = [
  {
    wave: 1,
    title: '제1장 · 잔월객잔의 습격',
    duration: 25,
    spawnInterval: 1.3,
    hpMultiplier: 1.0,
    enemyPool: ['thug'],
  },
  {
    wave: 2,
    title: '제2장 · 핏빛 대나무 숲',
    duration: 28,
    spawnInterval: 1.15,
    hpMultiplier: 1.15,
    enemyPool: ['thug', 'spearman'],
  },
  {
    wave: 3,
    title: '제3장 · 암야의 추격자',
    duration: 30,
    spawnInterval: 1.05,
    hpMultiplier: 1.3,
    enemyPool: ['thug', 'spearman', 'assassin'],
  },
  {
    wave: 4,
    title: '제4장 · 철갑의 포위망',
    duration: 32,
    spawnInterval: 1.0,
    hpMultiplier: 1.45,
    enemyPool: ['spearman', 'assassin', 'brute'],
  },
  {
    wave: 5,
    title: '제5장 · 사파의 선봉대',
    duration: 35,
    spawnInterval: 0.9,
    hpMultiplier: 1.65,
    enemyPool: ['assassin', 'brute', 'fanatic'],
  },
  {
    wave: 6,
    title: '제6장 · 혈무광의 강림 (중간 보스)',
    duration: 45,
    spawnInterval: 1.4,
    hpMultiplier: 1.8,
    enemyPool: ['thug', 'assassin'],
    bossId: 'boss_left_guardian',
  },
  {
    wave: 7,
    title: '제7장 · 마교 혈승의 진법',
    duration: 35,
    spawnInterval: 0.85,
    hpMultiplier: 2.0,
    enemyPool: ['spearman', 'fanatic', 'brute'],
  },
  {
    wave: 8,
    title: '제8장 · 흑풍야차의 협공',
    duration: 35,
    spawnInterval: 0.8,
    hpMultiplier: 2.25,
    enemyPool: ['assassin', 'fanatic', 'elder'],
  },
  {
    wave: 9,
    title: '제9장 · 혈하성(血河城) 입구',
    duration: 38,
    spawnInterval: 0.75,
    hpMultiplier: 2.5,
    enemyPool: ['brute', 'fanatic', 'elder'],
  },
  {
    wave: 10,
    title: '제10장 · 십만대산의 포효',
    duration: 40,
    spawnInterval: 0.7,
    hpMultiplier: 2.8,
    enemyPool: ['assassin', 'brute', 'fanatic', 'elder'],
  },
  {
    wave: 11,
    title: '제11장 · 천마전 호위대',
    duration: 40,
    spawnInterval: 0.65,
    hpMultiplier: 3.1,
    enemyPool: ['fanatic', 'elder'],
  },
  {
    wave: 12,
    title: '종장 · 천마혈존과의 결전 (최종 보스)',
    duration: 60,
    spawnInterval: 1.2,
    hpMultiplier: 3.5,
    enemyPool: ['assassin', 'fanatic', 'elder'],
    bossId: 'boss_heavenly_demon',
  },
];
