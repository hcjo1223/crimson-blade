export interface AugmentDef {
  id: string;
  name: string;
  hanja: string;
  description: string;
  statKey:
    | 'attackMultiplier'
    | 'attackSpeedMultiplier'
    | 'moveSpeedMultiplier'
    | 'maxHpBonus'
    | 'dashCooldownReduction'
    | 'synergyDamageMultiplier'
    | 'critChance'
    | 'vampirism';
  value: number;
  /** How many times this augment can be taken in one run. */
  maxStacks: number;
}

/** Tavern prices. Everything scales by (1 + priceGrowthPerWave × (wave − 1)) so coins stay meaningful late. */
export const SHOP_ECONOMY = {
  /**
   * The tavern teaches only the chosen weapon's 3-art kit, each at most once per visit. A copy costs the art's
   * base price × this step for the copies already owned (1st ★1, 2nd → ★2, 3rd, 4th → ★3), so a run reaches
   * ★2 on every art after chapter 2, two ★3 for the chapter-6 boss and the full ★3 kit around chapter 7.
   */
  copyPriceSteps: [1, 2.5, 4.5, 7] as readonly number[],
  meditateCost: 20,
  meditateHealRatio: 0.4,
  priceGrowthPerWave: 0.12,
};

export const AUGMENT_POOL: AugmentDef[] = [
  {
    id: 'aug_blood_qi',
    name: '혈기폭주',
    hanja: '血氣暴走',
    description: '모든 무공의 피해량이 +25% 증가합니다.',
    statKey: 'attackMultiplier',
    value: 0.25,
    maxStacks: 2,
  },
  {
    id: 'aug_swift_blade',
    name: '질풍쾌검',
    hanja: '疾風快劍',
    description: '공격 및 무공 시전 속도가 +20% 빨라집니다.',
    statKey: 'attackSpeedMultiplier',
    value: 0.2,
    maxStacks: 2,
  },
  {
    id: 'aug_feather_step',
    name: '등평도수',
    hanja: '登萍渡水',
    description: '이동 속도가 +18% 증가합니다.',
    statKey: 'moveSpeedMultiplier',
    value: 0.18,
    maxStacks: 2,
  },
  {
    id: 'aug_iron_body',
    name: '금강불괴',
    hanja: '金剛不壞',
    description: '최대 체력이 +45 증가하고 즉시 체력을 회복합니다.',
    statKey: 'maxHpBonus',
    value: 45,
    maxStacks: 2,
  },
  {
    id: 'aug_shadow_dash',
    name: '허공답보',
    hanja: '虛空踏步',
    description: '경공(대시) 쿨타임이 0.2초 감소합니다 (최대 4회 · 최소 0.2초).',
    statKey: 'dashCooldownReduction',
    value: 0.2,
    maxStacks: 4,
  },
  {
    id: 'aug_five_elements',
    name: '오행상생결',
    hanja: '五行相生訣',
    description: '화풍폭·빙뇌쇄 등 오행 상생 연쇄 폭발 피해가 +45% 증가합니다.',
    statKey: 'synergyDamageMultiplier',
    value: 0.45,
    maxStacks: 2,
  },
  {
    id: 'aug_mind_eye',
    name: '심안개안',
    hanja: '心眼開眼',
    description: '주무기·보조 무공의 치명타 확률이 +15% 증가합니다 (치명타 시 1.8배 피해).',
    statKey: 'critChance',
    value: 0.15,
    maxStacks: 2,
  },
  {
    id: 'aug_blood_drain',
    name: '흡성대법',
    hanja: '吸星大法',
    description: '적을 처치할 때마다 체력을 1씩 흡수합니다.',
    statKey: 'vampirism',
    value: 1,
    maxStacks: 1,
  },
  {
    id: 'aug_heavenly_demon_qi',
    name: '천마신공',
    hanja: '天魔神功',
    description: '모든 공격력이 +35% 대폭 상승합니다.',
    statKey: 'attackMultiplier',
    value: 0.35,
    maxStacks: 1,
  },
  {
    id: 'aug_flowing_water',
    name: '유수행운',
    hanja: '流水行雲',
    description: '공격 속도가 +25% 증가합니다.',
    statKey: 'attackSpeedMultiplier',
    value: 0.25,
    maxStacks: 2,
  },
];
