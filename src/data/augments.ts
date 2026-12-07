export interface AugmentDef {
  id: string;
  name: string;
  hanja: string;
  description: string;
  statKey:
    | 'attackMultiplier'
    | 'attackSpeedMultiplier'
    | 'primaryAttackSpeedBonus'
    | 'moveSpeedMultiplier'
    | 'maxHpBonus'
    | 'dashCooldownReduction'
    | 'synergyDamageMultiplier'
    | 'critChance'
    | 'vampirism'
    | 'dodgeSkillReset'
    | 'mindEyeStatusApply';
  value: number;
  /** Optional second stat granted with every stack (심안개안: 치명 배율). */
  extraStatKey?: 'critMultiplierBonus';
  extraValue?: number;
  /** How many times this augment can be taken in one run. */
  maxStacks: number;
}

/** Tavern prices. Scrolls are always sold as ★1 and scale by +20% per purchase; reroll/heal scale gently by wave. */
export const SHOP_ECONOMY = {
  /** Compound price multiplier applied after every ★1 scroll purchase (`cost × 1.2^purchases`). */
  skillPriceGrowthPerPurchase: 0.2,
  rerollCost: 12,
  /** Refund per *paid* ★1 copy when a scroll is discarded (free copies — starter, envoy gifts — refund nothing). */
  discardRefundPerCopy: 18,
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
    description: '경공(대시) 쿨타임이 0.2초 감소합니다 (최대 2회 · 최소 0.45초).',
    statKey: 'dashCooldownReduction',
    value: 0.2,
    maxStacks: 2,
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
    description: '주무기·보조 무공의 치명타 확률이 +25%, 치명타 피해 배율이 +0.15 증가합니다 (1.8배 → 1.95배).',
    statKey: 'critChance',
    value: 0.25,
    extraStatKey: 'critMultiplierBonus',
    extraValue: 0.15,
    maxStacks: 2,
  },
  {
    id: 'aug_blood_drain',
    name: '흡성대법',
    hanja: '吸星大法',
    description: '적을 처치할 때 체력을 1 흡수합니다 (0.3초 쿨타임).',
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
    description: '주무기 공격 속도가 +30% 증가합니다 (보조 무공 쿨타임에는 적용되지 않음).',
    statKey: 'primaryAttackSpeedBonus',
    value: 0.3,
    maxStacks: 2,
  },
  {
    id: 'aug_dodge_instant_skill',
    name: '능파미보 · 파갑',
    hanja: '凌波破甲',
    description: '패링 후 나가는 파갑 일섬의 피해 배율이 +0.7배(3.5배) 증가하고, 패링 시 전 무공 쿨타임이 추가로 1.5초 단축됩니다.',
    statKey: 'dodgeSkillReset',
    value: 1,
    maxStacks: 1,
  },
  {
    id: 'aug_mind_eye_element',
    name: '심안파갑 · 오행',
    hanja: '心眼破甲',
    description: '흘리기 후 발동하는 파갑 일섬이 적중 대상에게 강제로 내상(화상) 또는 결빙을 부여합니다.',
    statKey: 'mindEyeStatusApply',
    value: 1,
    maxStacks: 1,
  },
];
