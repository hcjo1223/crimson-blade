import type { EnemyArchetypeId } from './enemies';

/**
 * 정예 사도 접두사 (Elite Affixes): from chapter 3 a regular enemy may spawn as an elite carrying one
 * (from chapter 7, sometimes two) affixes. Each affix is one bit of EnemyInstance.affixMask (Zero-GC).
 */
export type EliteAffixId = 'SWIFT' | 'BLOOD_TRAIL' | 'IRONCLAD' | 'DEATH_RING' | 'SPLITTER' | 'FROST_AURA';

export interface EliteAffixDef {
  id: EliteAffixId;
  /** Bit in EnemyInstance.affixMask. */
  bit: number;
  /** Korean name, its hanja (shown on the seal over the elite's head) and the first-sighting banner text. */
  name: string;
  hanja: string;
  desc: string;
  /** Seal & ground-ring colour. */
  color: number;
  /** Earliest chapter it can appear. */
  minWave: number;
  /** Extra HP multiplier on top of ELITE_RULES.eliteHpMult. */
  hpMult: number;
  /** Extra coins on death on top of ELITE_RULES.eliteCoinBonus. */
  coinBonus: number;
  /** Archetypes that never roll it. */
  exclude?: readonly EnemyArchetypeId[];
}

export const ELITE_AFFIXES: readonly EliteAffixDef[] = [
  {
    id: 'SWIFT',
    bit: 1 << 0,
    name: '질풍',
    hanja: '疾',
    desc: '이동 속도가 크게 빠릅니다.',
    color: 0x2f8f6a,
    minWave: 3,
    hpMult: 1.0,
    coinBonus: 0,
  },
  {
    id: 'BLOOD_TRAIL',
    bit: 1 << 1,
    name: '혈흔',
    hanja: '血',
    desc: '지나간 자리에 핏물 장판을 남깁니다.',
    color: 0xb81d13,
    minWave: 3,
    hpMult: 1.0,
    coinBonus: 0,
    exclude: ['ENM_ARCHER', 'ENM_MAGE'],
  },
  {
    id: 'IRONCLAD',
    bit: 1 << 2,
    name: '철갑',
    hanja: '鐵',
    desc: '받는 피해가 줄어듭니다. 파갑 일섬은 갑옷을 무시합니다.',
    color: 0x4a4f58,
    minWave: 4,
    hpMult: 1.15,
    coinBonus: 1,
    exclude: ['ENM_BOMBER'],
  },
  {
    id: 'DEATH_RING',
    bit: 1 << 3,
    name: '원한',
    hanja: '怨',
    desc: '쓰러질 때 사방으로 원혼탄을 흩뿌립니다. 패링으로 되받아칠 수 있습니다.',
    color: 0x6b3fa0,
    minWave: 5,
    hpMult: 1.0,
    coinBonus: 1,
  },
  {
    id: 'SPLITTER',
    bit: 1 << 4,
    name: '분열',
    hanja: '分',
    desc: '쓰러지면 졸개 둘로 갈라집니다.',
    color: 0xc46a1a,
    minWave: 6,
    hpMult: 1.0,
    coinBonus: 0,
    exclude: ['ENM_BOMBER', 'ENM_THUG'],
  },
  {
    id: 'FROST_AURA',
    bit: 1 << 5,
    name: '한기',
    hanja: '寒',
    desc: '가까이 있으면 이동 속도가 느려집니다.',
    color: 0x3a7fc4,
    minWave: 7,
    hpMult: 1.0,
    coinBonus: 1,
  },
];

export const ELITE_BITS = {
  SWIFT: 1 << 0,
  BLOOD_TRAIL: 1 << 1,
  IRONCLAD: 1 << 2,
  DEATH_RING: 1 << 3,
  SPLITTER: 1 << 4,
  FROST_AURA: 1 << 5,
} as const;

export const ELITE_RULES = {
  /** No elites before this chapter. */
  minWave: 3,
  /** Chance a regular spawn is an elite: baseChance + perWave × (wave − minWave). 3장 3% → 11장 ~7.8%. */
  baseChance: 0.03,
  perWave: 0.006,
  /** From this chapter an elite rolls a second affix with secondChance. */
  secondAffixMinWave: 7,
  secondChance: 0.35,
  /** At most this many elites alive at once. */
  maxAlive: 5,
  /** Every elite: HP ×eliteHpMult (× each affix's hpMult) and +eliteCoinBonus coins. */
  eliteHpMult: 1.6,
  eliteCoinBonus: 1,
  /** Sprite scale for elites (EnemyAnimator). */
  spriteScale: 1.12,

  swiftSpeedMult: 1.45,

  bloodTrailInterval: 0.75,
  bloodTrailRadius: 36,
  bloodTrailDamage: 9,
  bloodTrailLife: 2.4,

  /** Incoming damage multiplier (파갑 일섬 ignores it). */
  ironcladDamageTakenMult: 0.65,

  deathRingCount: 8,
  deathRingSpeed: 200,
  deathRingDamage: 12,
  deathRingRadius: 7,
  deathRingLife: 2.2,
  deathRingColor: 0x6b3fa0,

  splitterCount: 2,
  splitterId: 'ENM_THUG' as EnemyArchetypeId,
  /** Children's HP as a share of the chapter's HP multiplier. */
  splitterHpRatio: 0.45,

  frostAuraRadius: 150,
  /** Hero move-speed multiplier while inside a 한기 aura. */
  frostAuraSlow: 0.78,
} as const;

