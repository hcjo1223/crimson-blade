export interface RealmTierDef {
  level: number;
  name: string;
  hanja: string;
  cost: number;
  maxHpBonus: number;
  attackBonus: number;
  startingCoinsBonus: number;
  freeFirstReroll: boolean;
  extraEnvoyOffer: number;
  perkDesc: string;
}

/**
 * 명성 earned at the end of a run (see docs/balance-sheet.md · 메타).
 * perKill was 0.8 before v2.6, when kills made up most of a run's 명성.
 * 장 변이 갈림길 routes add their fameBonus on top (WaveMutatorDef.fameBonus).
 */
export const FAME_RULES = {
  minimum: 10,
  perWave: 14,
  perKill: 0.3,
  perFusion: 25,
  victory: 120,
} as const;

export const REALM_TIERS: RealmTierDef[] = [
  {
    level: 0,
    name: '삼류',
    hanja: '三流',
    cost: 0,
    maxHpBonus: 0,
    attackBonus: 0,
    startingCoinsBonus: 0,
    freeFirstReroll: false,
    extraEnvoyOffer: 0,
    perkDesc: '강호에 막 발을 들인 무문(無門)의 떠돌이.',
  },
  {
    level: 1,
    name: '이류',
    hanja: '二流',
    cost: 80,
    maxHpBonus: 15,
    attackBonus: 0.05,
    startingCoinsBonus: 10,
    freeFirstReroll: false,
    extraEnvoyOffer: 0,
    perkDesc: '최대 체력 +15 · 공격력 +5% · 시작 엽전 +10냥',
  },
  {
    level: 2,
    name: '일류',
    hanja: '一流',
    cost: 160,
    maxHpBonus: 30,
    attackBonus: 0.1,
    startingCoinsBonus: 18,
    freeFirstReroll: true,
    extraEnvoyOffer: 0,
    perkDesc: '최대 체력 +30 · 공격력 +10% · 시작 엽전 +18냥 · 매 객잔 첫 패 교체 무료',
  },
  {
    level: 3,
    name: '절정',
    hanja: '絕頂',
    cost: 280,
    maxHpBonus: 48,
    attackBonus: 0.16,
    startingCoinsBonus: 25,
    freeFirstReroll: true,
    extraEnvoyOffer: 1,
    perkDesc: '최대 체력 +48 · 공격력 +16% · 객잔 진영 밀사 +1인(3인 난입) · 첫 패 교체 무료',
  },
  {
    level: 4,
    name: '화경',
    hanja: '化境',
    cost: 450,
    maxHpBonus: 70,
    attackBonus: 0.24,
    startingCoinsBonus: 35,
    freeFirstReroll: true,
    extraEnvoyOffer: 1,
    perkDesc: '최대 체력 +70 · 공격력 +24% · 시작 엽전 +35냥 · 객잔 밀사 3인 · 첫 패 교체 무료',
  },
];

export type CurseId = 'curse_haste' | 'curse_iron_cult' | 'curse_blood_tax';

export interface CurseDef {
  id: CurseId;
  name: string;
  hanja: string;
  description: string;
  fameBonus: number; // e.g., 0.25 = +25% fame
  enemySpeedMult: number;
  enemyHpMult: number;
  enemyAtkMult: number;
  blockVampirism: boolean;
}

export const CURSE_DEFS: CurseDef[] = [
  {
    id: 'curse_haste',
    name: '혈풍 가속',
    hanja: '血風加速',
    description: '모든 적의 이동속도 +18%, 공격력 +12% 증가 (명성 +25%)',
    fameBonus: 0.25,
    enemySpeedMult: 1.18,
    enemyHpMult: 1.0,
    enemyAtkMult: 1.12,
    blockVampirism: false,
  },
  {
    id: 'curse_iron_cult',
    name: '강철 마교',
    hanja: '鋼鐵魔敎',
    description: '모든 적과 보스의 최대 체력 +30% 증가 (명성 +30%)',
    fameBonus: 0.3,
    enemySpeedMult: 1.0,
    enemyHpMult: 1.3,
    enemyAtkMult: 1.0,
    blockVampirism: false,
  },
  {
    id: 'curse_blood_tax',
    name: '단식 고행',
    hanja: '斷食苦行',
    description: '전투 중 흡혈 회복 불가 · 적 공격력 +15% (명성 +35%)',
    fameBonus: 0.35,
    enemySpeedMult: 1.0,
    enemyHpMult: 1.0,
    enemyAtkMult: 1.15,
    blockVampirism: true,
  },
];

export interface CodexSealDef {
  id: string;
  name: string;
  hanja: string;
  condition: string;
  factionHint: string;
}

export const CODEX_SEALS: CodexSealDef[] = [
  {
    id: 'seal_first_fusion',
    name: '금기 혼합',
    hanja: '禁忌混合',
    condition: '문파 융합 초식을 1종 이상 개방하십시오.',
    factionHint: '무문',
  },
  {
    id: 'seal_triple_fusion',
    name: '만법귀종',
    hanja: '萬法歸宗',
    condition: '누적 3종 이상의 문파 융합 초식을 발견하십시오.',
    factionHint: '무문',
  },
  {
    id: 'seal_armor_break_10',
    name: '심안 검객',
    hanja: '心眼劍客',
    condition: '흘리기 후 파갑 일섬을 누적 10회 이상 시전하십시오.',
    factionHint: '구파일방',
  },
  {
    id: 'seal_imperial_survivor',
    name: '토사구팽 생존',
    hanja: '兎死狗烹',
    condition: '황실 밀정과 밀약을 맺고 다음 장을 생존 돌파하십시오.',
    factionHint: '황실 그림자',
  },
  {
    id: 'seal_chaos_night',
    name: '어부지리',
    hanja: '漁父之利',
    condition: '제7장 또는 제9장 「혼전의 밤」 삼파전을 돌파하십시오.',
    factionHint: '새외무림',
  },
  {
    id: 'seal_blood_lord',
    name: '천마 숙청',
    hanja: '天魔肅淸',
    condition: '종장 보스 혈교 교주 · 천마혈존을 격파하십시오.',
    factionHint: '혈천교',
  },
  {
    id: 'seal_sword_saint',
    name: '정파 심판',
    hanja: '正派審判',
    condition: '혈천교 평판 편향 루트의 최종 보스 · 검선을 격파하십시오.',
    factionHint: '구파일방',
  },
  {
    id: 'seal_imperial_chief',
    name: '황실 타파',
    hanja: '皇室打破',
    condition: '황실 밀약 루트의 최종 보스 · 금의위 총통을 격파하십시오.',
    factionHint: '황실 그림자',
  },
];

export function getRealmTier(level: number): RealmTierDef {
  return REALM_TIERS[Math.max(0, Math.min(REALM_TIERS.length - 1, level))];
}
