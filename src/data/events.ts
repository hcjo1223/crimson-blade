/**
 * Tavern Serendipity Encounters (객잔 기연 이벤트) — pure data table (no upper-layer imports).
 * Appears after clearing milestone chapters (Waves 3, 5, 8, 10) inside the tavern arrival cut-in.
 */

export type TavernEventId = 'smith' | 'gambler' | 'smuggler' | 'hermit';

export type WeaponForgeModId = 'reach' | 'finisher' | 'crit_mult';

export const TAVERN_EVENT_WAVES: readonly number[] = [3, 5, 8, 10];

export interface WeaponForgeOption {
  id: WeaponForgeModId;
  name: string;
  hanja: string;
  desc: string;
}

export const WEAPON_FORGE_OPTIONS: readonly WeaponForgeOption[] = [
  {
    id: 'reach',
    name: '장병 벼리기',
    hanja: '長柄鍛鍊',
    desc: '주무기 사거리 +22% 영구 증가',
  },
  {
    id: 'finisher',
    name: '파쇄 담금질',
    hanja: '破碎淬火',
    desc: '주무기 3타 마무리 피해 +25% 영구 증가',
  },
  {
    id: 'crit_mult',
    name: '예리 연마',
    hanja: '銳利硏磨',
    desc: '모든 치명타 배율 +0.35 (1.8× → 2.15×)',
  },
];

export interface TavernEventDef {
  id: TavernEventId;
  speaker: string;
  roleHanja: string;
  title: string;
  portrait: string;
  accentColor: string;
  dialogue: string;
  subNote: string;
}

export const TAVERN_EVENTS: Record<TavernEventId, TavernEventDef> = {
  smith: {
    id: 'smith',
    speaker: '떠돌이 대장장이',
    roleHanja: '鐵匠奇緣',
    title: '명장의 무기 벼리기',
    portrait: './tavern/event-smith.webp',
    accentColor: '#b84a14',
    dialogue: '“그 병장기, 아직 날이 덜 섰군. 숯불이 식기 전에 딱 한 번 공짜로 벼려주지.”',
    subNote: '세 가지 단련 중 하나를 선택해 이번 판 내내 주무기를 영구 강화할 수 있습니다.',
  },
  gambler: {
    id: 'gambler',
    speaker: '강호 도박꾼',
    roleHanja: '賭博奇緣',
    title: '일확천금 주사위 내기',
    portrait: './tavern/event-gambler.webp',
    accentColor: '#b8860b',
    dialogue: '“목숨 걸고 싸우는 협객께서 엽전 몇 푼을 아끼시나? 가진 돈 절반 걸고 한 판 굴려보시지!”',
    subNote: '50% 확률로 판돈의 2배를 얻고, 실패하면 건 엽전을 잃습니다.',
  },
  smuggler: {
    id: 'smuggler',
    speaker: '암시장 밀상',
    roleHanja: '暗市奇緣',
    title: '봉인된 비급 묶음',
    portrait: './tavern/event-smuggler.webp',
    accentColor: '#256347',
    dialogue: '“어느 문파 것인지는 열어봐야 알지. 대신 시세보다 35% 싸게 두 권 묶어 넘겨주겠소.”',
    subNote: '할인가로 무작위 ★1 비급 2장을 한 번에 획득합니다 (이미 장착한 비급이면 자동 합성).',
  },
  hermit: {
    id: 'hermit',
    speaker: '은둔 기인',
    roleHanja: '奇人傳授',
    title: '상처 입은 고수의 내공 전수',
    portrait: './tavern/event-hermit.webp',
    accentColor: '#5a3278',
    dialogue: '“내 기력이 다해가는구나… 혈기를 조금 나눠준다면 평생 닦은 심법 하나를 전해주마.”',
    subNote: '현재 체력의 25%를 나누고, 운기조식 심법 1종을 추가로 즉시 체득합니다.',
  },
};

export const TAVERN_EVENT_TUNING = {
  forgeReachBonus: 0.22,
  forgeFinisherBonus: 0.25,
  forgeCritMultBonus: 0.35,
  gamblerMinCoins: 20,
  smugglerDiscount: 0.35, // 35% off two consecutive ★1 scrolls
  hermitHpCostRatio: 0.25,
};
