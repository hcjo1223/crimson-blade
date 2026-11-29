export type ElementType = 'NONE' | 'FIRE' | 'WIND' | 'ICE' | 'LIGHTNING';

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
}

export interface AuxiliarySkillDef {
  id: string;
  name: string;
  hanja: string;
  element: ElementType;
  description: string;
  cooldown: number;
  damage: number;
  range: number;
  projectileSpeed: number;
  count: number;
  color: number;
  cost: number;
}

export const PRIMARY_WEAPONS: Record<string, PrimaryWeaponDef> = {
  crimson_sword: {
    id: 'crimson_sword',
    name: '혈영검법',
    hanja: '血影劍法',
    description: '빠르고 날카로운 초승달 형태의 혈검기를 전방으로 휘두릅니다.',
    cooldown: 0.35,
    damage: 38,
    range: 170,
    arcAngle: Math.PI * 0.65,
    color: 0xb81d13,
  },
  heavy_saber: {
    id: 'heavy_saber',
    name: '패왕광도',
    hanja: '霸王狂刀',
    description: '묵직한 흑먹 도기를 크게 휘둘러 넓은 범위의 적을 분쇄합니다.',
    cooldown: 0.65,
    damage: 78,
    range: 210,
    arcAngle: Math.PI * 0.95,
    color: 0x1a1817,
  },
  hidden_dagger: {
    id: 'hidden_dagger',
    name: '추혼비도',
    hanja: '追魂飛刀',
    description: '좁고 긴 직선 궤적으로 관통하는 비도를 연속 투척합니다.',
    cooldown: 0.22,
    damage: 26,
    range: 290,
    arcAngle: Math.PI * 0.22,
    color: 0x2b5b84,
  },
};

export const AUXILIARY_SKILLS: AuxiliarySkillDef[] = [
  {
    id: 'fire_palm',
    name: '열화장',
    hanja: '烈火掌',
    element: 'FIRE',
    description: '가장 가까운 적에게 화염 장력을 날려 화상(火)을 입힙니다.',
    cooldown: 1.4,
    damage: 45,
    range: 340,
    projectileSpeed: 480,
    count: 1,
    color: 0xd94814,
    cost: 30,
  },
  {
    id: 'fire_lotus',
    name: '홍련검화',
    hanja: '紅蓮劍花',
    element: 'FIRE',
    description: '주변에 폭발하는 붉은 연꽃 화염을 피워올립니다.',
    cooldown: 2.6,
    damage: 75,
    range: 180,
    projectileSpeed: 0,
    count: 3,
    color: 0xb81d13,
    cost: 45,
  },
  {
    id: 'wind_blade',
    name: '질풍검기',
    hanja: '疾風劍氣',
    element: 'WIND',
    description: '적을 관통하는 바람 칼날을 날려 화염과 만나면 화풍폭(火風爆)을 일으킵니다.',
    cooldown: 1.6,
    damage: 36,
    range: 420,
    projectileSpeed: 560,
    count: 2,
    color: 0x3b7a57,
    cost: 30,
  },
  {
    id: 'wind_vortex',
    name: '회풍낙엽',
    hanja: '廻風落葉',
    element: 'WIND',
    description: '몸 주위를 회전하는 선풍을 일으켜 접근하는 적을 베어냅니다.',
    cooldown: 2.2,
    damage: 42,
    range: 145,
    projectileSpeed: 320,
    count: 2,
    color: 0x2e5a44,
    cost: 40,
  },
  {
    id: 'ice_needle',
    name: '빙백은침',
    hanja: '氷魄銀針',
    element: 'ICE',
    description: '차갑게 얼어붙는 은침을 부채꼴로 흩뿌려 적의 이동을 둔화시킵니다.',
    cooldown: 1.5,
    damage: 28,
    range: 350,
    projectileSpeed: 520,
    count: 3,
    color: 0x2b5b84,
    cost: 30,
  },
  {
    id: 'ice_prison',
    name: '현빙진기',
    hanja: '玄氷眞氣',
    element: 'ICE',
    description: '한기를 폭발시켜 주변 적들을 빙결 상태로 만듭니다.',
    cooldown: 3.0,
    damage: 55,
    range: 165,
    projectileSpeed: 0,
    count: 1,
    color: 0x4a89bc,
    cost: 45,
  },
  {
    id: 'lightning_step',
    name: '벽력섬',
    hanja: '霹靂閃',
    element: 'LIGHTNING',
    description: '적에게 낙뢰를 떨어뜨립니다. 빙결된 적에게 적중 시 빙뇌쇄(氷雷碎)가 발동합니다.',
    cooldown: 1.8,
    damage: 52,
    range: 380,
    projectileSpeed: 750,
    count: 1,
    color: 0x7b4b94,
    cost: 35,
  },
  {
    id: 'lightning_chain',
    name: '뇌전연환',
    hanja: '雷電連環',
    element: 'LIGHTNING',
    description: '다수의 적을 관통하며 흐르는 자색 뇌전 검기를 방출합니다.',
    cooldown: 2.4,
    damage: 48,
    range: 400,
    projectileSpeed: 640,
    count: 2,
    color: 0x9b5de5,
    cost: 45,
  },
  {
    id: 'ink_shadow',
    name: '묵혼검진',
    hanja: '墨魂劍陣',
    element: 'NONE',
    description: '순수한 먹물 검기 어검을 소환하여 사방의 적을 꿰뚫습니다.',
    cooldown: 2.0,
    damage: 60,
    range: 360,
    projectileSpeed: 540,
    count: 3,
    color: 0x1a1817,
    cost: 50,
  },
];

export interface SynergyRule {
  id: string;
  name: string;
  hanja: string;
  triggerA: ElementType;
  triggerB: ElementType;
  bonusMultiplier: number;
  aoeRadius: number;
  color: number;
  description: string;
}

export const SYNERGY_RULES: SynergyRule[] = [
  {
    id: 'fire_wind_blast',
    name: '화풍폭',
    hanja: '火風爆',
    triggerA: 'FIRE',
    triggerB: 'WIND',
    bonusMultiplier: 2.2,
    aoeRadius: 115,
    color: 0xd94814,
    description: '화(火)와 풍(風)이 상생하여 거대한 화염 폭풍을 일으킵니다.',
  },
  {
    id: 'ice_lightning_shatter',
    name: '빙뇌쇄',
    hanja: '氷雷碎',
    triggerA: 'ICE',
    triggerB: 'LIGHTNING',
    bonusMultiplier: 2.4,
    aoeRadius: 125,
    color: 0x5e7ce2,
    description: '빙(氷)과 뇌(雷)가 격돌하여 얼어붙은 적을 연쇄 파쇄합니다.',
  },
];
