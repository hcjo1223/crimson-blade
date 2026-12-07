import { FactionId } from './martialArts';

export type HanjiThemeId = 'blood' | 'orthodox' | 'imperial';

export interface WaveHanjiTheme {
  id: HanjiThemeId;
  regionName: string;
  factionSubtitle: string;
  dominantFaction: FactionId;
  outerBorderColor: number;
  innerBorderColor: number;
  accentColorHex: string;
  hasFormationGrid: boolean;
}

export const WAVE_HANJI_THEMES: Record<HanjiThemeId, WaveHanjiTheme> = {
  blood: {
    id: 'blood',
    regionName: '잔월객잔 외곽 · 혈천교 추적대',
    factionSubtitle: '농묵과 주홍의 혈전',
    dominantFaction: 'BLOOD_SECT',
    outerBorderColor: 0x1a1817,
    innerBorderColor: 0xb81d13,
    accentColorHex: '#a81b12',
    hasFormationGrid: false,
  },
  orthodox: {
    id: 'orthodox',
    regionName: '명문정파 산문 · 구파일방 토벌대',
    factionSubtitle: '담묵 위 금빛 진법',
    dominantFaction: 'ORTHODOX',
    outerBorderColor: 0x3a3226,
    innerBorderColor: 0xb8860b,
    accentColorHex: '#9a6b16',
    hasFormationGrid: true,
  },
  imperial: {
    id: 'imperial',
    regionName: '혈전지 · 황실 금의위 개입',
    factionSubtitle: '칠흑과 자줏빛 암운',
    dominantFaction: 'IMPERIAL',
    outerBorderColor: 0x1a1626,
    innerBorderColor: 0x6b3fa0,
    accentColorHex: '#5a3278',
    hasFormationGrid: true,
  },
};

export function getWaveHanjiTheme(wave: number): WaveHanjiTheme {
  if (wave <= 4) return WAVE_HANJI_THEMES.blood;
  if (wave <= 8) return WAVE_HANJI_THEMES.orthodox;
  return WAVE_HANJI_THEMES.imperial;
}

/** Opposing faction that dispatches elite assassins when player leans too heavily toward a sect. */
export const FACTION_RIVALS: Record<FactionId, FactionId> = {
  ORTHODOX: 'BLOOD_SECT',
  BLOOD_SECT: 'ORTHODOX',
  OUTLAND: 'ORTHODOX',
  IMPERIAL: 'IMPERIAL', // 황실은 토사구팽으로 스스로 금의위를 파견
};

export type EnvoyDealId =
  | 'orth_order_art'
  | 'orth_thunder_seal'
  | 'blood_forbidden_power'
  | 'blood_frenzy_pact'
  | 'outland_jade_toxin'
  | 'outland_wind_merch'
  | 'imperial_instant_evolve'
  | 'imperial_silver_chest';

export interface EnvoyDealDef {
  id: EnvoyDealId;
  faction: FactionId;
  envoyTitle: string;
  envoyHanja: string;
  dealName: string;
  rewardText: string;
  riskText: string;
  quote: string;
  /** Applied when accepted; interpreted cleanly in useGameStore. */
  reward: {
    coins?: number;
    attackMult?: number;
    attackSpeedMult?: number;
    moveSpeedMult?: number;
    maxHpBonus?: number;
    dashCdr?: number;
    synergyMult?: number;
    critChance?: number;
    vampirism?: number;
    statusDurationMult?: number;
    upgradeRandomOwnedStar?: boolean;
    /** Raise one owned art by one star (★1→★2 needs 2 copies, ★2→★3 needs 4). */
    instantStarUp?: boolean;
  };
  risk: {
    blockVampirism?: boolean;
    critPenalty?: number;
    maxHpRatioPenalty?: number;
    nextWaveEnemyAtkMult?: number;
    nextWaveEnemySpeedMult?: number;
    nextWaveEnemyHpMult?: number;
    nextWaveFog?: boolean;
    nextWaveAmbush?: FactionId;
  };
}

export const ENVOY_DEALS: EnvoyDealDef[] = [
  {
    id: 'orth_order_art',
    faction: 'ORTHODOX',
    envoyTitle: '복면 정파 장로',
    envoyHanja: '正派長老',
    dealName: '질서의 심법 (秩序心法)',
    rewardText: '최대 체력 +35 · 경공 쿨타임 -12% · 보유 무공 1장 즉시 수련',
    riskText: '혈기 봉인 (이번 판 흡혈 회복 전면 차단)',
    quote: '“사파의 재주를 버린다면, 정파의 비전을 빌려주지.”',
    reward: { maxHpBonus: 35, dashCdr: 0.12, upgradeRandomOwnedStar: true },
    risk: { blockVampirism: true },
  },
  {
    id: 'orth_thunder_seal',
    faction: 'ORTHODOX',
    envoyTitle: '복면 정파 장로',
    envoyHanja: '正派長老',
    dealName: '구파 뇌전인 (九派雷電印)',
    rewardText: '오행 상생 폭발 피해 +30% · 공격속도 +15%',
    riskText: '절제의 규율 (치명타 확률 -5%)',
    quote: '“정도의 힘은 요행이 아니라, 흔들리지 않는 진법에서 나온다.”',
    reward: { synergyMult: 0.3, attackSpeedMult: 0.15 },
    risk: { critPenalty: 0.05 },
  },
  {
    id: 'blood_forbidden_power',
    faction: 'BLOOD_SECT',
    envoyTitle: '혈천교 밀사',
    envoyHanja: '血天密使',
    dealName: '금기의 혈공 (禁忌血功)',
    rewardText: '모든 피해 +25% · 치명타 확률 +12%',
    riskText: '피의 대가 (최대 체력 즉시 -15%)',
    quote: '“살고 싶으면 피를 바쳐라. 힘은 거짓말하지 않는다.”',
    reward: { attackMult: 0.25, critChance: 0.12 },
    risk: { maxHpRatioPenalty: 0.15 },
  },
  {
    id: 'blood_frenzy_pact',
    faction: 'BLOOD_SECT',
    envoyTitle: '혈천교 밀사',
    envoyHanja: '血天密使',
    dealName: '혈해광기 (血海狂氣)',
    rewardText: '모든 피해 +20% · 처치 시 흡혈 +2 (0.3초 쿨)',
    riskText: '혈전 격화 (다음 장 적 공격력 +25%)',
    quote: '“피 냄새를 맡은 놈들이 몰려들겠지. 네 검으로 베어 넘겨라.”',
    reward: { attackMult: 0.2, vampirism: 2 },
    risk: { nextWaveEnemyAtkMult: 1.25 },
  },
  {
    id: 'outland_jade_toxin',
    faction: 'OUTLAND',
    envoyTitle: '새외 상단주',
    envoyHanja: '塞外商團',
    dealName: '비취독비 (翡翠毒秘)',
    rewardText: '오행 상생 피해 +35% · 상태이상 지속시간 +80%',
    riskText: '이방의 독안개 (다음 장 독안개 시야 축소 · 적 이속 +15%)',
    quote: '“중원 것들은 고지식해. 이 비취 독을 섞어 보게.”',
    reward: { synergyMult: 0.35, statusDurationMult: 0.8 },
    risk: { nextWaveFog: true, nextWaveEnemySpeedMult: 1.15 },
  },
  {
    id: 'outland_wind_merch',
    faction: 'OUTLAND',
    envoyTitle: '새외 상단주',
    envoyHanja: '塞外商團',
    dealName: '북해 풍행술 (北海風行)',
    rewardText: '이동속도 +15% · 은화 25냥 즉시 지급',
    riskText: '강해진 추적자 (다음 장 적 체력 +20%)',
    quote: '“발이 빠르면 중원 놈들 포위망 따윈 바람처럼 빠져나가지.”',
    reward: { moveSpeedMult: 0.15, coins: 25 },
    risk: { nextWaveEnemyHpMult: 1.2 },
  },
  {
    id: 'imperial_instant_evolve',
    faction: 'IMPERIAL',
    envoyTitle: '황실 밀정',
    envoyHanja: '錦衣密偵',
    dealName: '동창 비급 하사 (東廠秘笈)',
    rewardText: '보유 무공 1종 즉시 한 단계 승급 ★1→★2 · ★2→★3 (전부 ★3이면 엽전 +35냥)',
    riskText: '토사구팽 (다음 장에 황실 금의위 암살조 난입)',
    quote: '“천하가 어지러울수록 값이 오르지. 대신 뒤는 조심하게.”',
    reward: { instantStarUp: true },
    risk: { nextWaveAmbush: 'IMPERIAL' },
  },
  {
    id: 'imperial_silver_chest',
    faction: 'IMPERIAL',
    envoyTitle: '황실 밀정',
    envoyHanja: '錦衣密偵',
    dealName: '관부 밀약 은자 (官府銀子)',
    rewardText: '엽전 45냥 즉시 지급',
    riskText: '토사구팽 (다음 장에 황실 금의위 암살조 난입)',
    quote: '“무림 놈들끼리 물고 뜯는 데 쓰게. 황실의 빚은 피로 갚는 법이지.”',
    reward: { coins: 45 },
    risk: { nextWaveAmbush: 'IMPERIAL' },
  },
];

export const INITIAL_REPUTATION: Record<FactionId, number> = {
  ORTHODOX: 0,
  BLOOD_SECT: 0,
  OUTLAND: 0,
  IMPERIAL: 0,
};

/** Returns the faction with highest positive reputation, or null if balanced/zero. */
export function getDominantFaction(rep: Record<FactionId, number>): FactionId | null {
  let best: FactionId | null = null;
  let bestVal = 0;
  const keys: FactionId[] = ['ORTHODOX', 'BLOOD_SECT', 'OUTLAND', 'IMPERIAL'];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (rep[k] > bestVal) {
      bestVal = rep[k];
      best = k;
    }
  }
  return bestVal >= 2 ? best : null;
}

export type FactionBondTier = 0 | 1 | 2;

export const FACTION_BOND_THRESHOLDS = {
  tier1: 3,
  tier2: 6,
} as const;

export interface FactionBondDef {
  faction: FactionId;
  name: string;
  shortLabel: string;
  hanja: string;
  tier1Desc: string;
  tier2Desc: string;
}

export const FACTION_BONDS: Record<FactionId, FactionBondDef> = {
  ORTHODOX: {
    faction: 'ORTHODOX',
    name: '정파호신',
    shortLabel: '정파',
    hanja: '正派護身',
    tier1Desc: '경공 시 2초 호신강(다음 피격 -35%)',
    tier2Desc: '경공 시 2.5초 호신강(-50%) · 진기 자연 회복 +35%',
  },
  BLOOD_SECT: {
    faction: 'BLOOD_SECT',
    name: '혈마광폭',
    shortLabel: '혈천',
    hanja: '血魔狂暴',
    tier1Desc: '잃은 체력 10%당 공격력 +5% (최대 +35%)',
    tier2Desc: '잃은 체력 10%당 공격력 +8% (최대 +55%) · 치명타 +10%',
  },
  OUTLAND: {
    faction: 'OUTLAND',
    name: '새외독전',
    shortLabel: '새외',
    hanja: '塞外毒傳',
    tier1Desc: '상태이상 적 처치 시 반경 120px 화상/결빙 전이',
    tier2Desc: '반경 165px 상태이상 전이 + 주변 독폭발 추가 피해',
  },
  IMPERIAL: {
    faction: 'IMPERIAL',
    name: '황실암살',
    shortLabel: '황실',
    hanja: '皇室暗殺',
    tier1Desc: '치명타 처치 시 엽전 +1냥 · 정예/보스 피해 +15%',
    tier2Desc: '치명타 처치 시 엽전 +2냥 · 정예/보스 피해 +28%',
  },
};

/** Coins paid instead of a star-up deal reward when every owned art is already ★3. */
export const ENVOY_STAR_FALLBACK_COINS = { starUp: 35, upgradeRandom: 20 } as const;

/**
 * Hostile-faction elite ambush squad (적대 진영 암살조): HP multiplier on top of the wave's, and coins per kill.
 * The squad is the *cost* of a deal, so it no longer pays out (was HP ×1.45 and +15냥 each).
 */
export const AMBUSH_SQUAD_RULES = { hpMult: 1.8, bonusCoins: 0 } as const;

/** 황실암살 결속: coins added per critical-hit kill, by bond tier (index 0 = no bond). */
export const IMPERIAL_BOND_CRIT_KILL_COINS = [0, 1, 2] as const;

export function getFactionBondTier(repValue: number): FactionBondTier {
  if (repValue >= FACTION_BOND_THRESHOLDS.tier2) return 2;
  if (repValue >= FACTION_BOND_THRESHOLDS.tier1) return 1;
  return 0;
}

export interface ActiveFactionBond {
  def: FactionBondDef;
  tier: 1 | 2;
  rep: number;
}

export function getActiveFactionBonds(rep: Record<FactionId, number>): ActiveFactionBond[] {
  const order: FactionId[] = ['ORTHODOX', 'BLOOD_SECT', 'OUTLAND', 'IMPERIAL'];
  const out: ActiveFactionBond[] = [];
  for (let i = 0; i < order.length; i++) {
    const fid = order[i];
    const score = rep[fid] ?? 0;
    const tier = getFactionBondTier(score);
    if (tier !== 0) {
      out.push({ def: FACTION_BONDS[fid], tier, rep: score });
    }
  }
  return out;
}

/** Static ink-wash portrait and backdrop paths served from `public/tavern/`. */
export const TAVERN_ART = {
  scene: './tavern/tavern-scene.webp',
  innkeeper: './tavern/innkeeper.webp',
  envoys: {
    ORTHODOX: './tavern/envoy-orthodox.webp',
    BLOOD_SECT: './tavern/envoy-blood.webp',
    OUTLAND: './tavern/envoy-outland.webp',
    IMPERIAL: './tavern/envoy-imperial.webp',
  } as Record<FactionId, string>,
};

export interface TavernCutinContent {
  speaker: string;
  roleHanja: string;
  portrait: string;
  accentColor: string;
  headline: string;
  dialogue: string;
  subNote: string;
}

/** Reactive 1-line bark from the innkeeper (잔월객잔 주모) reflecting the last wave & build. */
export function getInnkeeperDialogue(ctx: {
  wave: number;
  hpRatio: number;
  tookDamageLastWave: boolean;
  fusionCount: number;
  dominantFaction: FactionId | null;
}): string {
  if (ctx.wave === 0) {
    return '“문파도 없이 강호에 나선다고? 좋지, 여긴 비급 출처 따윈 묻지 않네.”';
  }
  if (ctx.wave === 5) {
    return '“잠깐, 다음은 사파 좌호법 흑혈도가 지키는 길목이야. 술 한 잔 걸치고 제대로 준비해.”';
  }
  if (ctx.wave === 6) {
    return '“흑혈도를 베어 넘기고 살아서 돌아왔군… 이제 강호 사대 세력이 자네 이름을 알 걸세.”';
  }
  if (ctx.wave === 11) {
    return '“달빛이 핏빛이군… 다음 문 너머가 마지막 결전이야. 가진 비급을 전부 쏟아부어.”';
  }
  if (ctx.fusionCount >= 2) {
    return '“정파와 사파의 초식을 그리 섞어 쓰다니… 강호 사대 세력이 모두 자네를 노릴 걸세.”';
  }
  if (ctx.hpRatio <= 0.35) {
    return '“몰골이 말이 아니군. 숨 좀 돌리고 가, 죽은 이단아는 술값도 못 내니까.”';
  }
  if (!ctx.tookDamageLastWave) {
    return '“피 한 방울 안 묻히고 돌아왔군? 문파 장로들이 알면 뒷목 잡겠어.”';
  }
  if (ctx.dominantFaction === 'IMPERIAL') {
    return '“관부 놈들과 거래가 잦군… 조심하게, 금의위는 쓸모가 다하면 바로 목을 쳐.”';
  }
  if (ctx.dominantFaction === 'BLOOD_SECT') {
    return '“몸에서 짙은 혈기가 풍기네. 곧 구파일방 토벌대가 냄새를 맡고 올 걸세.”';
  }
  if (ctx.dominantFaction === 'ORTHODOX') {
    return '“정파 기운이 제법 배었군. 혈천교 놈들이 배신자라며 이를 갈고 있더군.”';
  }
  if (ctx.wave >= 8) {
    return '“바깥 공기가 심상치 않아. 황실 밀정까지 객잔을 기웃거리는 걸 보니 끝이 머지않았어.”';
  }
  return '“구석에 손님 둘이 자네를 기다리네. 공짜는 없으니 대가를 잘 따져 보게.”';
}

/** Builds the dramatic tavern arrival cut-in card (illustration + speaker + contextual dialogue). */
export function getTavernCutin(ctx: {
  wave: number;
  hpRatio: number;
  tookDamageLastWave: boolean;
  fusionCount: number;
  dominantFaction: FactionId | null;
  featuredEnvoy?: EnvoyDealDef;
}): TavernCutinContent {
  // On non-milestone mid-waves (e.g. wave 2, 4, 7, 9), let a visiting faction envoy greet the hero directly!
  const isEnvoySpotlight =
    ctx.featuredEnvoy !== undefined &&
    (ctx.wave === 2 || ctx.wave === 4 || ctx.wave === 7 || ctx.wave === 9);

  if (isEnvoySpotlight && ctx.featuredEnvoy) {
    const deal = ctx.featuredEnvoy;
    const colorMap: Record<FactionId, string> = {
      ORTHODOX: '#9a6b16',
      BLOOD_SECT: '#a81b12',
      OUTLAND: '#256347',
      IMPERIAL: '#5a3278',
    };
    return {
      speaker: deal.envoyTitle,
      roleHanja: deal.envoyHanja,
      portrait: TAVERN_ART.envoys[deal.faction],
      accentColor: colorMap[deal.faction],
      headline: `제${ctx.wave}장 돌파 · 어둠 속 밀사의 방문`,
      dialogue: deal.quote,
      subNote: `「${deal.dealName}」 밀약을 들고 잔월객잔 구석에 앉아 있습니다.`,
    };
  }

  return {
    speaker: '잔월객잔 주모',
    roleHanja: '殘月酒母',
    portrait: TAVERN_ART.innkeeper,
    accentColor: '#a81b12',
    headline:
      ctx.wave === 0
        ? '잔월객잔 (殘月客棧) · 출진 전야'
        : ctx.wave === 5
          ? '제5장 돌파 · 중간 보스 직전'
          : ctx.wave === 11
            ? '제11장 돌파 · 최후의 결전 전야'
            : `제${ctx.wave}장 돌파 · 잔월객잔 휴정`,
    dialogue: getInnkeeperDialogue(ctx),
    subNote:
      ctx.wave === 0
        ? '4대 진영의 비급을 자유롭게 조합해 첫 출진을 준비하십시오.'
        : '심법 깨달음 · 비급 밀거래 · 진영 밀사 거래가 기다리고 있습니다.',
  };
}
