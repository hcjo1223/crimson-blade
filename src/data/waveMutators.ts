import { EnemyArchetypeId } from './enemies';

/**
 * 장 변이 갈림길 (Chapter Mutator Fork).
 * Leaving the tavern before an eligible chapter, the player picks one of two routes: a low-risk mutator
 * and a high-risk one. Higher risk pays more coins at the chapter clear and more 명성 at the end of the run.
 * Boss chapters (6, 12) and 혼전의 밤 (7, 9) are never mutated. See docs/balance-sheet.md · 장 변이 갈림길.
 */
export type WaveMutatorId = 'SIEGE_RING' | 'ARRAY_SURGE' | 'POISON_FOG' | 'BLOOD_MOON' | 'CHAOS_SPREAD';

export type WaveMutatorRisk = 'low' | 'high';

/** Same literal set as ArenaGimmickSystem's ArenaGimmickKind (data/ may not import systems/). */
export type MutatorGimmickKind = 'POWDER_KEG' | 'GOLD_ARRAY' | 'IMPERIAL_CART';

export interface WaveMutatorDef {
  id: WaveMutatorId;
  name: string;
  hanja: string;
  risk: WaveMutatorRisk;
  /** What changes in the chapter (shown on the route card and the chapter banner). */
  desc: string;
  /** Inclusive chapter range where this route can be offered. */
  minWave: number;
  maxWave: number;
  /** Archetypes appended to the chapter pool (a repeated id weighs more). */
  extraPool?: EnemyArchetypeId[];
  /** Multiplies WaveDef.spawnInterval (below 1 = reinforcements come faster). */
  spawnIntervalMult: number;
  /** Added to each reinforcement group's size. */
  clusterSizeAdd: number;
  /** Replaces WaveDef.formations for this chapter. */
  formations?: { ring: number; pincer: number };
  /** Forces this arena gimmick for the chapter. */
  gimmickOverride?: MutatorGimmickKind;
  /** Multiplies how often new arena gimmicks appear (above 1 = more often). */
  gimmickRateMult: number;
  /** Runs the chapter as a 혼전의 밤 (구파일방 vs 혈천교 squads fight each other too). */
  chaosNight: boolean;
  /** 이방의 독안개 for the chapter. */
  fog: boolean;
  enemySpeedMult: number;
  enemyHpMult: number;
  /** Multiplies WAVE_CLEAR_COINS for this chapter. */
  coinMult: number;
  /** 명성 added at the end of the run for clearing a chapter on this route. */
  fameBonus: number;
}

/** Chapters where the fork never appears (boss chapters and the fixed 혼전의 밤). */
export const MUTATOR_EXCLUDED_WAVES: readonly number[] = [6, 7, 9, 12];

export const WAVE_MUTATORS: readonly WaveMutatorDef[] = [
  {
    id: 'SIEGE_RING',
    name: '포위진',
    hanja: '包圍陣',
    risk: 'low',
    desc: '증원이 사방을 둘러싸는 포위진·협공으로 몰려오고, 무리마다 1명씩 더 붙습니다.',
    minWave: 2,
    maxWave: 11,
    spawnIntervalMult: 1.0,
    clusterSizeAdd: 1,
    formations: { ring: 0.45, pincer: 0.25 },
    gimmickRateMult: 1.0,
    chaosNight: false,
    fog: false,
    enemySpeedMult: 1.0,
    enemyHpMult: 1.0,
    coinMult: 1.3,
    fameBonus: 12,
  },
  {
    id: 'ARRAY_SURGE',
    name: '진법 폭주',
    hanja: '陣法暴走',
    risk: 'low',
    desc: '금빛 진법석이 두 배로 자주 솟지만, 혈마 주술사가 섞이고 적이 12% 빨라집니다.',
    minWave: 4,
    maxWave: 11,
    extraPool: ['ENM_MAGE'],
    spawnIntervalMult: 1.0,
    clusterSizeAdd: 0,
    gimmickOverride: 'GOLD_ARRAY',
    gimmickRateMult: 2.0,
    chaosNight: false,
    fog: false,
    enemySpeedMult: 1.12,
    enemyHpMult: 1.0,
    coinMult: 1.25,
    fameBonus: 10,
  },
  {
    id: 'POISON_FOG',
    name: '독안개',
    hanja: '毒霧',
    risk: 'high',
    desc: '독안개가 시야를 가리고, 만독궁수가 섞이며 적이 10% 빨라집니다.',
    minWave: 2,
    maxWave: 11,
    extraPool: ['ENM_ARCHER'],
    spawnIntervalMult: 1.0,
    clusterSizeAdd: 0,
    gimmickRateMult: 1.0,
    chaosNight: false,
    fog: true,
    enemySpeedMult: 1.1,
    enemyHpMult: 1.0,
    coinMult: 1.5,
    fameBonus: 20,
  },
  {
    id: 'BLOOD_MOON',
    name: '혈월야',
    hanja: '血月夜',
    risk: 'high',
    desc: '붉은 달 아래 혈시충이 떼로 섞이고 화약 술독이 두 배로 쌓이며, 증원이 10% 빨라집니다.',
    minWave: 3,
    maxWave: 5,
    extraPool: ['ENM_BOMBER', 'ENM_BOMBER'],
    spawnIntervalMult: 0.9,
    clusterSizeAdd: 0,
    gimmickOverride: 'POWDER_KEG',
    gimmickRateMult: 2.0,
    chaosNight: false,
    fog: false,
    enemySpeedMult: 1.0,
    enemyHpMult: 1.0,
    coinMult: 1.6,
    fameBonus: 25,
  },
  {
    id: 'CHAOS_SPREAD',
    name: '혼전 확장',
    hanja: '混戰擴張',
    risk: 'high',
    desc: '구파일방과 혈천교가 이 장에서도 맞붙습니다. 증원이 15% 빨라지고 적 체력이 15% 높아집니다.',
    minWave: 3,
    maxWave: 11,
    spawnIntervalMult: 0.85,
    clusterSizeAdd: 0,
    gimmickRateMult: 1.0,
    chaosNight: true,
    fog: false,
    enemySpeedMult: 1.0,
    enemyHpMult: 1.15,
    coinMult: 1.7,
    fameBonus: 30,
  },
];

export function getWaveMutator(id: WaveMutatorId | null | undefined): WaveMutatorDef | null {
  if (!id) return null;
  for (let i = 0; i < WAVE_MUTATORS.length; i++) {
    if (WAVE_MUTATORS[i].id === id) return WAVE_MUTATORS[i];
  }
  return null;
}

function eligibleFor(wave: number, risk: WaveMutatorRisk): WaveMutatorDef[] {
  return WAVE_MUTATORS.filter((m) => m.risk === risk && wave >= m.minWave && wave <= m.maxWave);
}

/**
 * Rolls the two route cards for the given upcoming chapter: one low-risk and one high-risk mutator.
 * Returns an empty list when the chapter has no fork (chapter 1, boss chapters, 혼전의 밤).
 * Called once per tavern visit (outside the combat tick).
 */
export function rollMutatorOffers(nextWave: number): WaveMutatorId[] {
  if (nextWave < 2 || MUTATOR_EXCLUDED_WAVES.indexOf(nextWave) >= 0) return [];
  const low = eligibleFor(nextWave, 'low');
  const high = eligibleFor(nextWave, 'high');
  const offers: WaveMutatorId[] = [];
  if (low.length > 0) offers.push(low[Math.floor(Math.random() * low.length)].id);
  if (high.length > 0) offers.push(high[Math.floor(Math.random() * high.length)].id);
  return offers;
}
