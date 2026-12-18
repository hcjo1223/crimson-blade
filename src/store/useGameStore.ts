import { create } from 'zustand';
import {
  AUXILIARY_SKILLS,
  AuxiliarySkillDef,
  DEFAULT_PRIMARY_WEAPON,
  FactionId,
  LIGHTFOOT_DASH,
  PRIMARY_WEAPONS,
  SECT_FUSIONS,
  computeFusionMask,
  getActiveFusions,
} from '@/data/martialArts';
import {
  ENVOY_DEALS,
  EnvoyDealDef,
  ENVOY_STAR_FALLBACK_COINS,
  FACTION_RIVALS,
  FactionBondTier,
  INITIAL_REPUTATION,
  getDominantFaction,
  getFactionBondTier,
} from '@/data/factions';
import {
  TAVERN_EVENT_TUNING,
  TAVERN_EVENT_WAVES,
  TavernEventId,
  WEAPON_FORGE_OPTIONS,
  WeaponForgeModId,
} from '@/data/events';
import { EnemyArchetypeId } from '@/data/enemies';
import { AUGMENT_POOL, AugmentDef, SHOP_ECONOMY } from '@/data/augments';
import { getRealmTier } from '@/data/meta';
import { WAVE_DEFS } from '@/data/waves';
import { WaveMutatorId, getWaveMutator, rollMutatorOffers } from '@/data/waveMutators';
import { SoundSynth } from '@/effects/SoundSynth';
import { TEST_PARAMS } from '@/core/TestParams';
import { getActiveCurseMods, useMetaStore } from './useMetaStore';

export interface MobileActions {
  readonly dash: boolean;
  readonly overdrive: boolean;
}

const NO_MOBILE_ACTIONS: MobileActions = Object.freeze({ dash: false, overdrive: false });

export interface EquippedSkill {
  skillId: string;
  star: 1 | 2 | 3;
  count: number; // number of 1-star copies accumulated (1 -> ★1, 2 -> ★2, 4 -> ★3 Evolution)
  /** Copies paid for in coins (shop / 암시장 밀상). Each also gave +1 reputation; discarding refunds & reverts only these. */
  paid?: number;
}

export interface PlayerStats {
  attackMultiplier: number;
  attackSpeedMultiplier: number;
  /** 유수행운: additive attack speed for the primary weapon only (보조 무공 쿨타임 미적용). */
  primaryAttackSpeedBonus: number;
  moveSpeedMultiplier: number;
  maxHpBonus: number;
  dashCooldownReduction: number;
  synergyDamageMultiplier: number;
  critChance: number;
  vampirism: number;
  /** Orthodox envoy "혈기 봉인" pact blocks vampiric healing for the run. */
  vampirismBlocked: boolean;
  /** Outland envoy "비취독비" extends BURN/CHILL durations. */
  statusDurationMultiplier: number;
  /** 능파미보 · 반격: Just Dodge resets longest aux skill cooldown. */
  dodgeSkillReset: number;
  /** 심안파갑 · 오행: 파갑 일섬 inflicts elemental status on hit. */
  mindEyeStatusApply: number;
  /** 대장장이 벼리기 영구 개조 배율 */
  weaponRangeMult: number;
  finisherDamageMult: number;
  critMultiplierBonus: number;
  /** 4대 진영 결속 단계 (0=없음, 1=결속, 2=극의) — Zero-GC 스칼라 동기화 */
  bloodBondTier: FactionBondTier;
  outlandBondTier: FactionBondTier;
  imperialBondTier: FactionBondTier;
}

export interface WaveModifiers {
  enemyAtkMult: number;
  enemySpeedMult: number;
  enemyHpMult: number;
  fogActive: boolean;
  ambushFaction: FactionId | null;
  /** 장 변이 갈림길: the route chosen at the tavern for this chapter (null = no fork this chapter). */
  mutatorId: WaveMutatorId | null;
}

export const DEFAULT_WAVE_MODS: WaveModifiers = {
  enemyAtkMult: 1.0,
  enemySpeedMult: 1.0,
  enemyHpMult: 1.0,
  fogActive: false,
  ambushFaction: null,
  mutatorId: null,
};

export type GamePhase = 'TITLE' | 'COMBAT' | 'TAVERN' | 'VICTORY' | 'DEFEAT';

/** 1 innate weapon skill + 3 free-mix slots across all 4 factions (총 4슬롯). */
export const MAX_AUX_SLOTS = 4;

/**
 * 첫 출진 장. 평소엔 1, 실기기 점검용 `?ch=N` 테스트 런이면 N(마지막 장으로 잘림).
 * 런은 이 장 직전 객잔(currentWave = RUN_START_WAVE - 1)에서 시작합니다.
 */
export const RUN_START_WAVE =
  TEST_PARAMS.startChapter !== null ? Math.min(WAVE_DEFS.length, TEST_PARAMS.startChapter) : 1;
/** 테스트 런은 건너뛴 장마다 이만큼 엽전을 더 받고 시작해 객잔에서 비급을 갖출 수 있습니다. */
const TEST_RUN_COINS_PER_SKIPPED_CHAPTER = 40;
const SHOP_OFFER_COUNT = 4;

/** Sound on/off is remembered per device (phones are often played muted). */
const MUTE_STORAGE_KEY = 'crimson-blade:muted';

function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Storage can be unavailable (private mode); the setting then lasts for this session only.
  }
}

const initialMuted = loadMuted();
SoundSynth.setMuted(initialMuted);

interface GameStoreState {
  phase: GamePhase;
  /** Combat is frozen (pause menu open, or the app lost focus). Only meaningful during COMBAT. */
  paused: boolean;
  /** All sound effects off. */
  muted: boolean;
  currentWave: number;
  waveTimeRemaining: number;
  /** Enemies still alive (shown during the mop-up phase after the timer ends). */
  enemiesRemaining: number;
  hp: number;
  maxHp: number;
  qi: number;
  maxQi: number;
  overdriveActive: boolean;
  /** True during the 2.6s 심안 (Mind Eye) window after Parry, empowering the next primary hit. */
  mindEyeActive: boolean;
  /** True when a nearby enemy telegraph flash or projectile is in the golden parry window. */
  parryHintActive: boolean;
  dashCooldownRatio: number; // 0 = ready, 1 = on full cooldown
  /** Remaining cooldown ratios (0=ready..1=full) for the 4 equipped auxiliary skill slots. */
  auxCd0: number;
  auxCd1: number;
  auxCd2: number;
  auxCd3: number;
  autoAttack: boolean;
  coins: number;
  kills: number;

  // Mobile Touch Action triggers bridged to GameLoop
  pendingMobileDash: boolean;
  pendingMobileOverdrive: boolean;

  primaryWeaponId: string;
  equippedSkills: EquippedSkill[];
  stats: PlayerStats;

  // 4-Faction Reputation & Tavern Envoy Deals (Phase 2)
  reputation: Record<FactionId, number>;
  dealsAccepted: Record<FactionId, number>;
  envoyOffers: EnvoyDealDef[];
  hasChosenEnvoy: boolean;
  envoyNotice: string | null;
  tookDamageLastWave: boolean;
  /** Active modifiers running in the current combat wave. */
  waveMods: WaveModifiers;
  /** Modifiers queued during the current tavern visit, promoted on startNextWave. */
  nextWaveMods: WaveModifiers;

  // Boss HUD tracking
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;

  // Tavern Shop Offerings (4 free-mix ★1 offers across all 4 factions + reroll)
  shopSkills: AuxiliarySkillDef[];
  /** Total ★1 scrolls purchased this run (drives +20% ratio price scaling per purchase). */
  skillPurchaseCount: number;
  rerollCount: number;
  /** Celebratory notice when a new 문파 융합 초식 unlocks in the tavern. */
  fusionNotice: string | null;
  augmentChoices: AugmentDef[];
  hasChosenAugment: boolean;
  /** Times each augment id was taken this run (for maxStacks). */
  augmentStacks: Record<string, number>;
  justDodgeBannerTimer: number;
  justDodgeBannerText: string;
  synergyBannerText: string | null;
  /** Number of 파갑 일섬 (Mind Eye armor-breaking slashes) landed this run. */
  armorBreakCount: number;
  /** Run milestone flags persisted into 무문록 codex when the run ends. */
  survivedImperialAmbush: boolean;
  clearedChaosNight: boolean;
  finalBossId: EnemyArchetypeId | null;
  /** 객잔 기연 이벤트 상태 (Waves 3, 5, 8, 10) */
  tavernEvent: TavernEventId | null;
  tavernEventResolved: boolean;
  tavernEventResult: string | null;
  seenTavernEvents: TavernEventId[];
  /** 장 변이 갈림길: the two route cards offered before the next chapter (empty = no fork). */
  mutatorOffers: WaveMutatorId[];
  /** 명성 earned from chapters cleared on a mutator route this run (paid out at run end). */
  mutatorFameBonus: number;
  /** 보스 강림 컷인 & 2페이즈 각성 연출 상태 */
  bossCutinId: EnemyArchetypeId | null;
  bossPhase2Accent: string | null;
  /** 순간 먹물 암전/대비 플래시 + 거대 붓글씨 인장 (패링 '破招' / 심법개방 '劍域'·'金剛'·'雷槍') */
  impactFlash: {
    kind: 'parry' | 'overdrive';
    style: 'saber' | 'fist' | 'spear';
    seal: string;
    id: number;
  } | null;

  // Actions
  startGameFromTitle: () => void;
  pauseGame: () => void;
  toggleMute: () => void;
  resumeGame: () => void;
  setPrimaryWeapon: (weaponId: string) => void;
  toggleAutoAttack: () => void;
  triggerMobileDash: () => void;
  triggerMobileOverdrive: () => void;
  consumeMobileActions: () => MobileActions;
  syncCombatHud: (
    hp: number,
    maxHp: number,
    qi: number,
    overdriveActive: boolean,
    dashCooldownRatio: number,
    waveTimeRemaining: number,
    coins: number,
    kills: number,
    bossName: string | null,
    bossHp: number,
    bossMaxHp: number,
    enemiesRemaining: number,
    mindEyeActive?: boolean,
    auxCd0?: number,
    auxCd1?: number,
    auxCd2?: number,
    auxCd3?: number,
    parryHintActive?: boolean
  ) => void;
  triggerJustDodgeBanner: (text?: string) => void;
  triggerSynergyBanner: (text: string) => void;
  triggerImpactFlash: (kind: 'parry' | 'overdrive', style: 'saber' | 'fist' | 'spear', seal: string) => void;
  clearImpactFlash: () => void;
  triggerBossCutin: (bossId: EnemyArchetypeId) => void;
  dismissBossCutin: () => void;
  setBossPhase2Accent: (accentHex: string | null) => void;
  incrementArmorBreak: () => void;
  markWaveDamaged: () => void;
  completeWave: () => void;
  triggerDefeat: () => void;
  buySkill: (skill: AuxiliarySkillDef) => void;
  discardSkill: (skillId: string) => void;
  rerollShop: () => void;
  acceptEnvoyDeal: (deal: EnvoyDealDef) => void;
  resolveSmithEvent: (mod: WeaponForgeModId) => void;
  resolveGamblerEvent: (accept: boolean) => void;
  resolveSmugglerEvent: (accept: boolean) => void;
  resolveHermitEvent: (accept: boolean) => void;
  dismissTavernEvent: () => void;
  selectAugment: (aug: AugmentDef) => void;
  meditateHeal: () => void;
  /** Departs the tavern. With a fork on offer, mutatorId must be one of mutatorOffers. */
  startNextWave: (mutatorId?: WaveMutatorId | null) => void;
  restartGame: () => void;
  /** End the run and go back to the title's weapon select (to fight the next run with another weapon). */
  returnToTitle: () => void;
}

const INITIAL_STATS: PlayerStats = {
  attackMultiplier: 1.0,
  attackSpeedMultiplier: 1.0,
  primaryAttackSpeedBonus: 0,
  moveSpeedMultiplier: 1.0,
  maxHpBonus: 0,
  dashCooldownReduction: 0,
  synergyDamageMultiplier: 1.0,
  critChance: 0.1,
  vampirism: 0,
  vampirismBlocked: false,
  statusDurationMultiplier: 1.0,
  dodgeSkillReset: 0,
  mindEyeStatusApply: 0,
  weaponRangeMult: 1.0,
  finisherDamageMult: 1.0,
  critMultiplierBonus: 0,
  bloodBondTier: 0,
  outlandBondTier: 0,
  imperialBondTier: 0,
};

function syncBondTiers(stats: PlayerStats, rep: Record<FactionId, number>): PlayerStats {
  return {
    ...stats,
    bloodBondTier: getFactionBondTier(rep.BLOOD_SECT ?? 0),
    outlandBondTier: getFactionBondTier(rep.OUTLAND ?? 0),
    imperialBondTier: getFactionBondTier(rep.IMPERIAL ?? 0),
  };
}

/** Returns the primary weapon's innate 보조 무공 (auto-equipped at ★1 when a run begins). */
export function innateSkillOf(weaponId: string): AuxiliarySkillDef {
  const weapon = PRIMARY_WEAPONS[weaponId] ?? PRIMARY_WEAPONS[DEFAULT_PRIMARY_WEAPON];
  return AUXILIARY_SKILLS.find((a) => a.id === weapon.innateSkillId) ?? AUXILIARY_SKILLS[0];
}

/** Suggested affinity kit (kept exported for reference / previews). */
export function weaponKit(weaponId: string): AuxiliarySkillDef[] {
  const weapon = PRIMARY_WEAPONS[weaponId] ?? PRIMARY_WEAPONS[DEFAULT_PRIMARY_WEAPON];
  const kit: AuxiliarySkillDef[] = [];
  for (const id of weapon.auxSkills) {
    const def = AUXILIARY_SKILLS.find((a) => a.id === id);
    if (def) kit.push(def);
  }
  return kit;
}

function initialEquippedFor(weaponId: string): EquippedSkill[] {
  const innate = innateSkillOf(weaponId);
  return [{ skillId: innate.id, star: 1, count: 1 }];
}

function pickRandom<T>(arr: T[]): T {
  const idx = Math.floor(Math.random() * arr.length);
  return arr.splice(idx, 1)[0];
}

/**
 * Rolls up to 4 skills across all 4 factions for the tavern counter:
 * - When all 4 slots are occupied, offers only equipped non-maxed skills so synthesis never stalls.
 * - Otherwise guarantees a healthy mix: 1~2 owned non-maxed upgrades + at least 1 unowned fusion partner
 *   (when available) + random skills from the remaining pool.
 */
function rollShopSkills(equipped: readonly EquippedSkill[]): AuxiliarySkillDef[] {
  const ownedMap = new Map<string, EquippedSkill>();
  for (const eq of equipped) ownedMap.set(eq.skillId, eq);

  const ownedUpgradable = AUXILIARY_SKILLS.filter((s) => {
    const eq = ownedMap.get(s.id);
    return eq !== undefined && eq.star < 3;
  });

  if (equipped.length >= MAX_AUX_SLOTS) {
    // Slots full: show all owned non-maxed skills so the player can always synthesize to ★2/★3
    const pool = [...ownedUpgradable];
    const out: AuxiliarySkillDef[] = [];
    while (out.length < SHOP_OFFER_COUNT && pool.length > 0) {
      out.push(pickRandom(pool));
    }
    return out;
  }

  const chosen: AuxiliarySkillDef[] = [];
  const chosenIds = new Set<string>();
  const add = (def: AuxiliarySkillDef) => {
    if (chosenIds.has(def.id)) return;
    chosenIds.add(def.id);
    chosen.push(def);
  };

  // 1. Seed 1~2 owned non-maxed skills (helps reach ★2 fusions & ★3 evolutions reliably)
  const ownedPool = [...ownedUpgradable];
  const ownedQuota = Math.min(ownedPool.length, equipped.length >= 2 ? 2 : 1);
  for (let i = 0; i < ownedQuota; i++) {
    add(pickRandom(ownedPool));
  }

  // 2. Seed 1 unowned fusion partner of an already-equipped skill (teaches & tempts 문파 융합!)
  const unownedFusionPartners = AUXILIARY_SKILLS.filter((s) => {
    if (ownedMap.has(s.id) || chosenIds.has(s.id)) return false;
    return SECT_FUSIONS.some(
      (f) =>
        (f.skillA === s.id && ownedMap.has(f.skillB)) ||
        (f.skillB === s.id && ownedMap.has(f.skillA))
    );
  });
  if (unownedFusionPartners.length > 0 && chosen.length < SHOP_OFFER_COUNT) {
    add(pickRandom(unownedFusionPartners));
  }

  // 3. Fill remaining slots from all non-maxed skills
  const restPool = AUXILIARY_SKILLS.filter((s) => {
    if (chosenIds.has(s.id)) return false;
    const eq = ownedMap.get(s.id);
    return !eq || eq.star < 3;
  });
  while (chosen.length < SHOP_OFFER_COUNT && restPool.length > 0) {
    add(pickRandom(restPool));
  }

  return chosen;
}

/** Tavern price for a base cost at the given chapter (prices grow each chapter). */
export function shopPrice(baseCost: number, wave: number): number {
  return Math.round(baseCost * (1 + SHOP_ECONOMY.priceGrowthPerWave * Math.max(0, wave - 1)));
}

/**
 * Price of any ★1 scroll on the tavern counter.
 * Every scroll is sold as ★1 and all scroll prices rise by a fixed ratio (`+20%`) after each purchase.
 */
export function skillPrice(skill: AuxiliarySkillDef, purchaseCount: number): number {
  return Math.round(
    skill.cost * Math.pow(1 + SHOP_ECONOMY.skillPriceGrowthPerPurchase, Math.max(0, purchaseCount))
  );
}

/** Price for the Smuggler's 2-scroll mystery bundle (35% off two consecutive ★1 scrolls). */
export function smugglerBundlePrice(purchaseCount: number): number {
  const baseSkill = AUXILIARY_SKILLS[0];
  const raw = skillPrice(baseSkill, purchaseCount) + skillPrice(baseSkill, purchaseCount + 1);
  return Math.round(raw * (1 - TAVERN_EVENT_TUNING.smugglerDiscount));
}

function rollTavernEvent(
  wave: number,
  coins: number,
  equipped: readonly EquippedSkill[],
  seen: readonly TavernEventId[]
): TavernEventId | null {
  if (!TAVERN_EVENT_WAVES.includes(wave)) return null;
  const all: TavernEventId[] = ['smith', 'gambler', 'smuggler', 'hermit'];
  const eligible = all.filter((id) => {
    if (id === 'gambler' && coins < TAVERN_EVENT_TUNING.gamblerMinCoins) return false;
    if (id === 'smuggler') {
      const canGainAny =
        equipped.length < MAX_AUX_SLOTS || equipped.some((eq) => eq.star < 3);
      if (!canGainAny) return false;
    }
    return true;
  });
  const unseen = eligible.filter((id) => !seen.includes(id));
  const pool = unseen.length > 0 ? unseen : eligible;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Tavern reroll price (scales gently per reroll in the same visit + chapter; 일류+ gets 1st reroll free). */
export function rerollPrice(rerollCount: number, wave: number): number {
  const tier = getRealmTier(useMetaStore.getState().realmLevel);
  if (rerollCount === 0 && tier.freeFirstReroll) return 0;
  return shopPrice(SHOP_ECONOMY.rerollCost + rerollCount * 6, wave);
}

/**
 * Determines the Wave 12 Final Boss based on 4-faction reputation & Imperial deals:
 * - 황실 밀약 2회 이상 또는 황실 편향 → 금의위 총통 (토사구팽 루트)
 * - 혈천교 편향 → 구파일방 대장로 · 검선 (정파 심판 루트)
 * - 기본 / 정파 편향 → 혈교 교주 · 천마혈존
 */
export function resolveFinalBossForRun(
  reputation: Record<FactionId, number>,
  dealsAccepted: Record<FactionId, number>
): EnemyArchetypeId {
  const dominant = getDominantFaction(reputation);
  if ((dealsAccepted.IMPERIAL ?? 0) >= 2 || dominant === 'IMPERIAL') {
    return 'BOSS_IMPERIAL_CHIEF';
  }
  if (dominant === 'BLOOD_SECT') {
    return 'BOSS_SWORD_SAINT';
  }
  return 'BOSS_BLOOD_LORD';
}

/** Offers 3 augments, skipping ones already taken maxStacks times this run. */
function rollAugmentChoices(stacks: Record<string, number> = {}): AugmentDef[] {
  const pool = AUGMENT_POOL.filter((a) => (stacks[a.id] ?? 0) < a.maxStacks);
  const result: AugmentDef[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    result.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return result;
}

/** Picks 2~3 random envoys from distinct factions for the post-wave tavern. */
function rollEnvoyOffers(count = 2, equippedCount = 1): EnvoyDealDef[] {
  const factions: FactionId[] = ['ORTHODOX', 'BLOOD_SECT', 'OUTLAND', 'IMPERIAL'];
  const picked: EnvoyDealDef[] = [];
  for (let i = 0; i < count && factions.length > 0; i++) {
    const fIdx = Math.floor(Math.random() * factions.length);
    const faction = factions.splice(fIdx, 1)[0];
    const deals = ENVOY_DEALS.filter((d) => {
      if (d.faction !== faction) return false;
      // 동창 비급 하사(즉시 한 단계 승급)는 보유 비급이 2종 이상일 때부터 등장
      if (d.id === 'imperial_instant_evolve' && equippedCount < 2) return false;
      return true;
    });
    if (deals.length > 0) {
      picked.push(deals[Math.floor(Math.random() * deals.length)]);
    }
  }
  return picked;
}

function initialReputationFor(weaponId: string): Record<FactionId, number> {
  const rep: Record<FactionId, number> = { ...INITIAL_REPUTATION };
  const innate = innateSkillOf(weaponId);
  rep[innate.faction] += 1;
  return rep;
}

const initialEquipped = initialEquippedFor(DEFAULT_PRIMARY_WEAPON);

export const useGameStore = create<GameStoreState>((set, get) => ({
  phase: 'TITLE',
  paused: false,
  muted: initialMuted,
  currentWave: 1,
  waveTimeRemaining: WAVE_DEFS[0].duration,
  enemiesRemaining: 0,
  hp: 150,
  maxHp: 150,
  qi: 50,
  maxQi: 100,
  overdriveActive: false,
  mindEyeActive: false,
  parryHintActive: false,
  dashCooldownRatio: 0,
  auxCd0: 0,
  auxCd1: 0,
  auxCd2: 0,
  auxCd3: 0,
  autoAttack: true,
  coins: 45,
  kills: 0,

  pendingMobileDash: false,
  pendingMobileOverdrive: false,

  primaryWeaponId: DEFAULT_PRIMARY_WEAPON,
  equippedSkills: initialEquipped,
  stats: { ...INITIAL_STATS },

  reputation: initialReputationFor(DEFAULT_PRIMARY_WEAPON),
  dealsAccepted: { ...INITIAL_REPUTATION },
  envoyOffers: [],
  hasChosenEnvoy: true,
  envoyNotice: null,
  tookDamageLastWave: false,
  waveMods: { ...DEFAULT_WAVE_MODS },
  nextWaveMods: { ...DEFAULT_WAVE_MODS },

  bossName: null,
  bossHp: 0,
  bossMaxHp: 1,

  shopSkills: rollShopSkills(initialEquipped),
  skillPurchaseCount: 0,
  rerollCount: 0,
  fusionNotice: null,
  augmentChoices: rollAugmentChoices(),
  hasChosenAugment: false,
  augmentStacks: {},
  justDodgeBannerTimer: 0,
  justDodgeBannerText: '破招反擊 · 패링 성공! 반격 무공 즉발',
  synergyBannerText: null,
  armorBreakCount: 0,
  survivedImperialAmbush: false,
  clearedChaosNight: false,
  finalBossId: null,
  tavernEvent: null,
  tavernEventResolved: true,
  tavernEventResult: null,
  seenTavernEvents: [],
  mutatorOffers: [],
  mutatorFameBonus: 0,
  bossCutinId: null,
  bossPhase2Accent: null,
  impactFlash: null,

  startGameFromTitle: () => {
    SoundSynth.playSlash();
    get().restartGame();
  },

  setPrimaryWeapon: (weaponId: string) => {
    if (get().phase !== 'TITLE') return;
    if (PRIMARY_WEAPONS[weaponId]) {
      const startEquipped = initialEquippedFor(weaponId);
      set({
        primaryWeaponId: weaponId,
        equippedSkills: startEquipped,
        reputation: initialReputationFor(weaponId),
        shopSkills: rollShopSkills(startEquipped),
      });
    }
  },

  toggleAutoAttack: () => {
    set((s) => ({ autoAttack: !s.autoAttack }));
  },

  triggerMobileDash: () => {
    set({ pendingMobileDash: true });
  },

  triggerMobileOverdrive: () => {
    set({ pendingMobileOverdrive: true });
  },

  consumeMobileActions: () => {
    const s = get();
    // Called every frame from the game loop: return a shared object when idle (Zero-GC)
    if (!s.pendingMobileDash && !s.pendingMobileOverdrive) {
      return NO_MOBILE_ACTIONS;
    }
    const res = { dash: s.pendingMobileDash, overdrive: s.pendingMobileOverdrive };
    set({ pendingMobileDash: false, pendingMobileOverdrive: false });
    return res;
  },

  syncCombatHud: (
    hp,
    maxHp,
    qi,
    overdriveActive,
    dashCooldownRatio,
    waveTimeRemaining,
    coins,
    kills,
    bossName,
    bossHp,
    bossMaxHp,
    enemiesRemaining,
    mindEyeActive = false,
    auxCd0 = 0,
    auxCd1 = 0,
    auxCd2 = 0,
    auxCd3 = 0,
    parryHintActive = false
  ) => {
    set({
      enemiesRemaining,
      hp: Math.max(0, Math.round(hp)),
      maxHp: Math.round(maxHp),
      qi: Math.round(qi),
      overdriveActive,
      mindEyeActive,
      parryHintActive,
      dashCooldownRatio: Math.max(0, Math.min(1, dashCooldownRatio)),
      auxCd0: Math.max(0, Math.min(1, auxCd0)),
      auxCd1: Math.max(0, Math.min(1, auxCd1)),
      auxCd2: Math.max(0, Math.min(1, auxCd2)),
      auxCd3: Math.max(0, Math.min(1, auxCd3)),
      waveTimeRemaining: Math.max(0, waveTimeRemaining),
      coins,
      kills,
      bossName,
      bossHp: Math.max(0, Math.round(bossHp)),
      bossMaxHp: Math.max(1, Math.round(bossMaxHp)),
    });
  },

  triggerJustDodgeBanner: (text?: string) => {
    set({
      justDodgeBannerTimer: Date.now(),
      justDodgeBannerText: text ?? '破招反擊 · 패링 성공! 1.6배 반격 무공 + 심안 개방',
    });
  },

  triggerSynergyBanner: (text: string) => {
    set({ synergyBannerText: text });
  },

  triggerImpactFlash: (kind, style, seal) => {
    set({
      impactFlash: {
        kind,
        style,
        seal,
        id: Date.now() + Math.floor(Math.random() * 1000),
      },
    });
  },

  clearImpactFlash: () => {
    set({ impactFlash: null });
  },

  triggerBossCutin: (bossId: EnemyArchetypeId) => {
    set({ bossCutinId: bossId });
  },

  dismissBossCutin: () => {
    set({ bossCutinId: null });
  },

  setBossPhase2Accent: (accentHex: string | null) => {
    set({ bossPhase2Accent: accentHex });
  },

  incrementArmorBreak: () => {
    set((s) => ({ armorBreakCount: s.armorBreakCount + 1 }));
  },

  markWaveDamaged: () => {
    if (!get().tookDamageLastWave) {
      set({ tookDamageLastWave: true });
    }
  },

  completeWave: () => {
    const state = get();
    const { currentWave, equippedSkills, augmentStacks } = state;
    const survivedImperialAmbush =
      state.survivedImperialAmbush || state.waveMods.ambushFaction === 'IMPERIAL';
    const clearedChaosNight =
      state.clearedChaosNight || currentWave === 7 || currentWave === 9;
    const clearedMutator = getWaveMutator(state.waveMods.mutatorId);
    const mutatorFameBonus = state.mutatorFameBonus + (clearedMutator ? clearedMutator.fameBonus : 0);

    if (currentWave >= WAVE_DEFS.length) {
      const defeatedFinalBossId =
        state.finalBossId ?? resolveFinalBossForRun(state.reputation, state.dealsAccepted);
      useMetaStore.getState().recordRunEnd({
        wave: currentWave,
        kills: state.kills,
        victory: true,
        equippedSkillIds: equippedSkills.map((e) => e.skillId),
        activeFusionIds: getActiveFusions(equippedSkills).map((f) => f.id),
        armorBreakCount: state.armorBreakCount,
        defeatedFinalBossId,
        survivedImperialAmbush,
        clearedChaosNight,
        bonusFame: mutatorFameBonus,
      });
      set({
        phase: 'VICTORY',
        mutatorFameBonus,
        bossName: null,
        survivedImperialAmbush,
        clearedChaosNight,
        finalBossId: defeatedFinalBossId,
      });
      return;
    }

    if (currentWave === 6) {
      useMetaStore.getState().recordBossDefeat('BOSS_LEFT_GUARD');
    }

    const tier = getRealmTier(useMetaStore.getState().realmLevel);
    const envoyCount = Math.min(3, 2 + tier.extraEnvoyOffer);
    const rolledEvent = rollTavernEvent(currentWave, state.coins, equippedSkills, state.seenTavernEvents);
    set({
      phase: 'TAVERN',
      bossName: null,
      survivedImperialAmbush,
      clearedChaosNight,
      shopSkills: rollShopSkills(equippedSkills),
      rerollCount: 0,
      fusionNotice: null,
      envoyOffers: rollEnvoyOffers(envoyCount, equippedSkills.length),
      hasChosenEnvoy: false,
      envoyNotice: null,
      tavernEvent: rolledEvent,
      tavernEventResolved: rolledEvent === null,
      tavernEventResult: null,
      seenTavernEvents: rolledEvent ? [...state.seenTavernEvents, rolledEvent] : state.seenTavernEvents,
      nextWaveMods: { ...DEFAULT_WAVE_MODS },
      mutatorOffers: rollMutatorOffers(currentWave + 1),
      mutatorFameBonus,
      augmentChoices: rollAugmentChoices(augmentStacks),
      hasChosenAugment: false,
    });
  },

  triggerDefeat: () => {
    const state = get();
    useMetaStore.getState().recordRunEnd({
      wave: state.currentWave,
      kills: state.kills,
      victory: false,
      equippedSkillIds: state.equippedSkills.map((e) => e.skillId),
      activeFusionIds: getActiveFusions(state.equippedSkills).map((f) => f.id),
      armorBreakCount: state.armorBreakCount,
      defeatedFinalBossId: null,
      survivedImperialAmbush: state.survivedImperialAmbush,
      clearedChaosNight: state.clearedChaosNight,
      bonusFame: state.mutatorFameBonus,
    });
    set({ phase: 'DEFEAT', paused: false });
  },

  pauseGame: () => {
    if (get().phase === 'COMBAT' && !get().paused) set({ paused: true });
  },

  resumeGame: () => {
    if (get().paused) set({ paused: false });
  },

  toggleMute: () => {
    const muted = !get().muted;
    SoundSynth.setMuted(muted);
    saveMuted(muted);
    set({ muted });
  },

  buySkill: (skill: AuxiliarySkillDef) => {
    const state = get();
    if (!state.shopSkills.some((s) => s.id === skill.id)) return;
    const existingIdx = state.equippedSkills.findIndex((s) => s.skillId === skill.id);
    const price = skillPrice(skill, state.skillPurchaseCount);
    if (state.coins < price) return;

    if (existingIdx === -1 && state.equippedSkills.length >= MAX_AUX_SLOTS) {
      return;
    }

    const prevFusionMask = computeFusionMask(state.equippedSkills);
    const updated = [...state.equippedSkills];
    if (existingIdx >= 0) {
      const item = { ...updated[existingIdx] };
      if (item.star >= 3) return;
      item.count += 1;
      item.paid = (item.paid ?? 0) + 1;
      if (item.count >= 4) {
        item.star = 3;
      } else if (item.count >= 2) {
        item.star = 2;
      }
      updated[existingIdx] = item;
    } else {
      updated.push({ skillId: skill.id, star: 1, count: 1, paid: 1 });
    }

    const meta = useMetaStore.getState();
    meta.recordSkillDiscovery(skill.id);

    const nextFusionMask = computeFusionMask(updated);
    const newlyUnlockedBit = nextFusionMask & ~prevFusionMask;
    let fusionNotice = state.fusionNotice;
    if (newlyUnlockedBit !== 0) {
      const unlocked = SECT_FUSIONS.find((f) => (newlyUnlockedBit & f.bit) !== 0);
      if (unlocked) {
        meta.recordFusionDiscovery(unlocked.id);
        fusionNotice = `문파 융합 개방 · ${unlocked.name} (${unlocked.hanja})!`;
        SoundSynth.playSynergy();
      } else {
        SoundSynth.playCoin();
      }
    } else {
      SoundSynth.playCoin();
    }

    const nextRep = { ...state.reputation };
    nextRep[skill.faction] = (nextRep[skill.faction] ?? 0) + 1;

    set({
      coins: state.coins - price,
      equippedSkills: updated,
      reputation: nextRep,
      stats: syncBondTiers(state.stats, nextRep),
      shopSkills: state.shopSkills.filter((s) => s.id !== skill.id),
      skillPurchaseCount: state.skillPurchaseCount + 1,
      fusionNotice,
    });
  },

  discardSkill: (skillId: string) => {
    const state = get();
    if (state.phase !== 'TAVERN' || state.equippedSkills.length <= 1) return;
    const target = state.equippedSkills.find((s) => s.skillId === skillId);
    if (!target) return;
    // Only coin-bought copies refund, and the +1 reputation each of them gave is taken back, so buying and
    // discarding can't farm coins or push a faction bond / final-boss branch. No free shop reroll either.
    const paid = target.paid ?? 0;
    const refund = SHOP_ECONOMY.discardRefundPerCopy * paid;
    const updated = state.equippedSkills.filter((s) => s.skillId !== skillId);
    const def = AUXILIARY_SKILLS.find((a) => a.id === skillId);
    let nextRep = state.reputation;
    if (def && paid > 0) {
      nextRep = { ...state.reputation };
      nextRep[def.faction] = Math.max(0, (nextRep[def.faction] ?? 0) - paid);
    }
    SoundSynth.playCoin();
    set({
      coins: state.coins + refund,
      equippedSkills: updated,
      reputation: nextRep,
      stats: syncBondTiers(state.stats, nextRep),
    });
  },

  rerollShop: () => {
    const state = get();
    const cost = rerollPrice(state.rerollCount, state.currentWave);
    if (state.coins < cost) return;
    SoundSynth.playCoin();
    set({
      coins: state.coins - cost,
      rerollCount: state.rerollCount + 1,
      shopSkills: rollShopSkills(state.equippedSkills),
    });
  },

  acceptEnvoyDeal: (deal: EnvoyDealDef) => {
    const state = get();
    if (state.hasChosenEnvoy) return;

    const newStats = { ...state.stats };
    let newCoins = state.coins;
    let newMaxHp = state.maxHp;
    let newHp = state.hp;
    const prevFusionMask = computeFusionMask(state.equippedSkills);
    const updatedSkills = state.equippedSkills.map((eq) => ({ ...eq }));
    const nextMods = { ...state.nextWaveMods };

    const r = deal.reward;
    if (r.coins) newCoins += r.coins;
    if (r.attackMult) newStats.attackMultiplier += r.attackMult;
    if (r.attackSpeedMult) newStats.attackSpeedMultiplier += r.attackSpeedMult;
    if (r.moveSpeedMult) newStats.moveSpeedMultiplier += r.moveSpeedMult;
    if (r.maxHpBonus) {
      newStats.maxHpBonus += r.maxHpBonus;
      newMaxHp += r.maxHpBonus;
      newHp = Math.min(newMaxHp, newHp + r.maxHpBonus);
    }
    if (r.dashCdr) {
      // Never lowers a reduction already above the cap (e.g. 허공답보 stacks); only adds up to it.
      newStats.dashCooldownReduction = Math.max(
        newStats.dashCooldownReduction,
        Math.min(LIGHTFOOT_DASH.maxReduction, newStats.dashCooldownReduction + r.dashCdr)
      );
    }
    if (r.synergyMult) newStats.synergyDamageMultiplier += r.synergyMult;
    if (r.critChance) newStats.critChance += r.critChance;
    if (r.vampirism && !newStats.vampirismBlocked) newStats.vampirism += r.vampirism;
    if (r.statusDurationMult) newStats.statusDurationMultiplier += r.statusDurationMult;

    let extraRewardNote = '';
    if (r.instantStarUp) {
      const candidates = updatedSkills.filter((eq) => eq.star < 3);
      if (candidates.length > 0) {
        const target = candidates[Math.floor(Math.random() * candidates.length)];
        target.star = target.star === 1 ? 2 : 3;
        target.count = target.star === 2 ? Math.max(2, target.count) : 4;
        const def = AUXILIARY_SKILLS.find((a) => a.id === target.skillId);
        extraRewardNote = ` · ${def?.name ?? target.skillId} ★${target.star} 승급!`;
      } else {
        newCoins += ENVOY_STAR_FALLBACK_COINS.starUp;
        extraRewardNote = ` · 엽전 +${ENVOY_STAR_FALLBACK_COINS.starUp}냥 대체 지급`;
      }
    } else if (r.upgradeRandomOwnedStar) {
      const candidates = updatedSkills.filter((eq) => eq.star < 3);
      if (candidates.length > 0) {
        const target = candidates[Math.floor(Math.random() * candidates.length)];
        target.count = Math.min(4, target.count + 1);
        target.star = target.count >= 4 ? 3 : target.count >= 2 ? 2 : 1;
        const def = AUXILIARY_SKILLS.find((a) => a.id === target.skillId);
        extraRewardNote = ` · ${def?.name ?? target.skillId} ★${target.star} 수련!`;
      } else {
        newCoins += ENVOY_STAR_FALLBACK_COINS.upgradeRandom;
        extraRewardNote = ` · 엽전 +${ENVOY_STAR_FALLBACK_COINS.upgradeRandom}냥`;
      }
    }

    // Apply Risks
    const k = deal.risk;
    if (k.blockVampirism) {
      newStats.vampirismBlocked = true;
      newStats.vampirism = 0;
    }
    if (k.critPenalty) {
      newStats.critChance = Math.max(0.02, newStats.critChance - k.critPenalty);
    }
    if (k.maxHpRatioPenalty) {
      const loss = Math.max(15, Math.round(newMaxHp * k.maxHpRatioPenalty));
      newMaxHp = Math.max(60, newMaxHp - loss);
      newHp = Math.min(newHp, newMaxHp);
    }
    if (k.nextWaveEnemyAtkMult) {
      nextMods.enemyAtkMult = Math.max(nextMods.enemyAtkMult, k.nextWaveEnemyAtkMult);
    }
    if (k.nextWaveEnemySpeedMult) {
      nextMods.enemySpeedMult = Math.max(nextMods.enemySpeedMult, k.nextWaveEnemySpeedMult);
    }
    if (k.nextWaveEnemyHpMult) {
      nextMods.enemyHpMult = Math.max(nextMods.enemyHpMult, k.nextWaveEnemyHpMult);
    }
    if (k.nextWaveFog) {
      nextMods.fogActive = true;
    }
    if (k.nextWaveAmbush) {
      nextMods.ambushFaction = k.nextWaveAmbush;
    }

    const nextRep = { ...state.reputation };
    nextRep[deal.faction] = (nextRep[deal.faction] ?? 0) + 2;

    const nextDeals = { ...state.dealsAccepted };
    nextDeals[deal.faction] = (nextDeals[deal.faction] ?? 0) + 1;
    // Accepting 2+ deals from any faction triggers rival faction assassin ambush in the next wave!
    if (nextDeals[deal.faction] >= 2 && !nextMods.ambushFaction) {
      nextMods.ambushFaction = FACTION_RIVALS[deal.faction];
    }

    const nextFusionMask = computeFusionMask(updatedSkills);
    const newlyUnlockedBit = nextFusionMask & ~prevFusionMask;
    let fusionNotice = state.fusionNotice;
    if (newlyUnlockedBit !== 0) {
      const unlocked = SECT_FUSIONS.find((f) => (newlyUnlockedBit & f.bit) !== 0);
      if (unlocked) {
        fusionNotice = `문파 융합 개방 · ${unlocked.name} (${unlocked.hanja})!`;
      }
    }

    SoundSynth.playSynergy();
    set({
      coins: newCoins,
      maxHp: newMaxHp,
      hp: newHp,
      stats: syncBondTiers(newStats, nextRep),
      equippedSkills: updatedSkills,
      reputation: nextRep,
      dealsAccepted: nextDeals,
      nextWaveMods: nextMods,
      hasChosenEnvoy: true,
      fusionNotice,
      envoyNotice: `${deal.envoyTitle}와 「${deal.dealName}」 밀약 체결${extraRewardNote}`,
    });
  },

  resolveSmithEvent: (mod: WeaponForgeModId) => {
    const state = get();
    if (state.tavernEvent !== 'smith' || state.tavernEventResolved) return;
    const newStats = { ...state.stats };
    const opt = WEAPON_FORGE_OPTIONS.find((o) => o.id === mod);
    if (mod === 'reach') {
      newStats.weaponRangeMult = Number((newStats.weaponRangeMult + TAVERN_EVENT_TUNING.forgeReachBonus).toFixed(2));
    } else if (mod === 'finisher') {
      newStats.finisherDamageMult = Number(
        (newStats.finisherDamageMult + TAVERN_EVENT_TUNING.forgeFinisherBonus).toFixed(2)
      );
    } else if (mod === 'crit_mult') {
      newStats.critMultiplierBonus = Number(
        (newStats.critMultiplierBonus + TAVERN_EVENT_TUNING.forgeCritMultBonus).toFixed(2)
      );
    }
    SoundSynth.playSynergy();
    set({
      stats: newStats,
      tavernEventResolved: true,
      tavernEventResult: `【 기연 · 무기 벼리기 】 ${opt?.name ?? '단련'} 완료 — ${opt?.desc ?? ''}`,
    });
  },

  resolveGamblerEvent: (accept: boolean) => {
    const state = get();
    if (state.tavernEvent !== 'gambler' || state.tavernEventResolved) return;
    if (!accept) {
      set({
        tavernEventResolved: true,
        tavernEventResult: '도박꾼의 제안을 정중히 사양했습니다.',
      });
      return;
    }
    const bet = Math.max(10, Math.floor(state.coins * 0.5));
    if (state.coins < bet) {
      set({ tavernEventResolved: true, tavernEventResult: '판돈이 부족해 내기를 접었습니다.' });
      return;
    }
    const won = Math.random() < 0.5;
    if (won) {
      SoundSynth.playSynergy();
      set({
        coins: state.coins + bet,
        tavernEventResolved: true,
        tavernEventResult: `【 기연 · 대승! 】 주사위가 길하게 떨어져 +${bet}냥을 땄습니다!`,
      });
    } else {
      SoundSynth.playHit(false);
      set({
        coins: Math.max(0, state.coins - bet),
        tavernEventResolved: true,
        tavernEventResult: `【 기연 · 패배 】 운이 따르지 않아 판돈 ${bet}냥을 잃었습니다…`,
      });
    }
  },

  resolveSmugglerEvent: (accept: boolean) => {
    const state = get();
    if (state.tavernEvent !== 'smuggler' || state.tavernEventResolved) return;
    if (!accept) {
      set({
        tavernEventResolved: true,
        tavernEventResult: '암시장 밀상의 수상한 묶음을 지나쳤습니다.',
      });
      return;
    }
    const cost = smugglerBundlePrice(state.skillPurchaseCount);
    if (state.coins < cost) return;

    const prevFusionMask = computeFusionMask(state.equippedSkills);
    const updated = state.equippedSkills.map((eq) => ({ ...eq }));
    const nextRep = { ...state.reputation };
    const meta = useMetaStore.getState();
    const grantedNames: string[] = [];

    for (let pick = 0; pick < 2; pick++) {
      const candidates = AUXILIARY_SKILLS.filter((s) => {
        const existing = updated.find((eq) => eq.skillId === s.id);
        if (existing) return existing.star < 3;
        return updated.length < MAX_AUX_SLOTS;
      });
      if (candidates.length === 0) break;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      const idx = updated.findIndex((eq) => eq.skillId === chosen.id);
      if (idx >= 0) {
        const item = updated[idx];
        item.count = Math.min(4, item.count + 1);
        item.star = item.count >= 4 ? 3 : item.count >= 2 ? 2 : 1;
        item.paid = (item.paid ?? 0) + 1;
      } else {
        updated.push({ skillId: chosen.id, star: 1, count: 1, paid: 1 });
      }
      meta.recordSkillDiscovery(chosen.id);
      nextRep[chosen.faction] = (nextRep[chosen.faction] ?? 0) + 1;
      grantedNames.push(`${chosen.name}(★1)`);
    }

    const nextFusionMask = computeFusionMask(updated);
    const newlyUnlockedBit = nextFusionMask & ~prevFusionMask;
    let fusionNotice = state.fusionNotice;
    if (newlyUnlockedBit !== 0) {
      const unlocked = SECT_FUSIONS.find((f) => (newlyUnlockedBit & f.bit) !== 0);
      if (unlocked) {
        meta.recordFusionDiscovery(unlocked.id);
        fusionNotice = `문파 융합 개방 · ${unlocked.name} (${unlocked.hanja})!`;
      }
    }

    SoundSynth.playSynergy();
    set({
      coins: state.coins - cost,
      equippedSkills: updated,
      reputation: nextRep,
      stats: syncBondTiers(state.stats, nextRep),
      shopSkills: rollShopSkills(updated),
      skillPurchaseCount: state.skillPurchaseCount + grantedNames.length,
      fusionNotice,
      tavernEventResolved: true,
      tavernEventResult: `【 기연 · 암시장 거래 】 ${grantedNames.join(' · ')} 획득! (${cost}냥)`,
    });
  },

  resolveHermitEvent: (accept: boolean) => {
    const state = get();
    if (state.tavernEvent !== 'hermit' || state.tavernEventResolved) return;
    if (!accept) {
      set({
        tavernEventResolved: true,
        tavernEventResult: '은둔 기인에게 예를 갖추고 발걸음을 돌렸습니다.',
      });
      return;
    }
    const pool = AUGMENT_POOL.filter((a) => (state.augmentStacks[a.id] ?? 0) < a.maxStacks);
    if (pool.length === 0) {
      set({ tavernEventResolved: true, tavernEventResult: '이미 모든 심법의 경지에 도달했습니다.' });
      return;
    }
    const aug = pool[Math.floor(Math.random() * pool.length)];
    const hpLoss = Math.max(1, Math.round(state.hp * TAVERN_EVENT_TUNING.hermitHpCostRatio));
    let nextHp = Math.max(1, state.hp - hpLoss);
    let nextMaxHp = state.maxHp;
    const newStats = { ...state.stats };
    if (!(aug.statKey === 'vampirism' && newStats.vampirismBlocked)) {
      newStats[aug.statKey] += aug.value;
    }
    if (aug.extraStatKey) newStats[aug.extraStatKey] += aug.extraValue ?? 0;
    if (aug.statKey === 'maxHpBonus') {
      nextMaxHp += aug.value;
      nextHp = Math.min(nextMaxHp, nextHp + aug.value);
    }
    SoundSynth.playSynergy();
    set({
      hp: nextHp,
      maxHp: nextMaxHp,
      stats: newStats,
      augmentStacks: { ...state.augmentStacks, [aug.id]: (state.augmentStacks[aug.id] ?? 0) + 1 },
      tavernEventResolved: true,
      tavernEventResult: `【 기연 · 내공 전수 】 체력 -${hpLoss} → 「${aug.name} (${aug.hanja})」 체득!`,
    });
  },

  dismissTavernEvent: () => {
    set({ tavernEventResolved: true });
  },

  selectAugment: (aug: AugmentDef) => {
    const state = get();
    if (state.hasChosenAugment) return;
    const taken = state.augmentStacks[aug.id] ?? 0;
    if (taken >= aug.maxStacks) return;

    const newStats = { ...state.stats };
    if (aug.statKey === 'vampirism' && newStats.vampirismBlocked) {
      // 혈기 봉인 상태: 흡혈 수치 증가 차단
    } else {
      newStats[aug.statKey] += aug.value;
    }
    if (aug.extraStatKey) newStats[aug.extraStatKey] += aug.extraValue ?? 0;

    let newMaxHp = state.maxHp;
    let newHp = state.hp;
    if (aug.statKey === 'maxHpBonus') {
      newMaxHp += aug.value;
      newHp = Math.min(newMaxHp, newHp + aug.value);
    }

    SoundSynth.playCoin();
    set({
      stats: newStats,
      maxHp: newMaxHp,
      hp: newHp,
      hasChosenAugment: true,
      augmentStacks: { ...state.augmentStacks, [aug.id]: taken + 1 },
    });
  },

  meditateHeal: () => {
    const state = get();
    const cost = shopPrice(SHOP_ECONOMY.meditateCost, state.currentWave);
    if (state.coins < cost || state.hp >= state.maxHp) return;
    SoundSynth.playCoin();
    set({
      coins: state.coins - cost,
      hp: Math.min(state.maxHp, state.hp + Math.round(state.maxHp * SHOP_ECONOMY.meditateHealRatio)),
    });
  },

  startNextWave: (mutatorId) => {
    const state = get();
    // Only a route actually on offer this visit can be taken; anything else departs unmutated.
    const chosenId = mutatorId && state.mutatorOffers.indexOf(mutatorId) >= 0 ? mutatorId : null;
    const mutator = getWaveMutator(chosenId);
    const nextWave = Math.min(WAVE_DEFS.length, state.currentWave + 1);
    const waveDef = WAVE_DEFS[nextWave - 1];
    const curseMods = getActiveCurseMods(useMetaStore.getState().activeCurses);
    const finalBossId =
      nextWave === WAVE_DEFS.length
        ? resolveFinalBossForRun(state.reputation, state.dealsAccepted)
        : state.finalBossId;
    set({
      phase: 'COMBAT',
      paused: false,
      currentWave: nextWave,
      waveTimeRemaining: waveDef.duration,
      bossName: null,
      fusionNotice: null,
      envoyNotice: null,
      tavernEvent: null,
      tavernEventResolved: true,
      tavernEventResult: null,
      tookDamageLastWave: false,
      finalBossId,
      waveMods: {
        enemyAtkMult: state.nextWaveMods.enemyAtkMult * curseMods.enemyAtkMult,
        enemySpeedMult:
          state.nextWaveMods.enemySpeedMult * curseMods.enemySpeedMult * (mutator ? mutator.enemySpeedMult : 1),
        enemyHpMult: state.nextWaveMods.enemyHpMult * curseMods.enemyHpMult * (mutator ? mutator.enemyHpMult : 1),
        fogActive: state.nextWaveMods.fogActive || (mutator ? mutator.fog : false),
        ambushFaction: state.nextWaveMods.ambushFaction,
        mutatorId: chosenId,
      },
      nextWaveMods: { ...DEFAULT_WAVE_MODS },
      mutatorOffers: [],
    });
  },

  restartGame: () => {
    const weaponId = get().primaryWeaponId;
    const startEquipped = initialEquippedFor(weaponId);
    const meta = useMetaStore.getState();
    const tier = getRealmTier(meta.realmLevel);
    const curseMods = getActiveCurseMods(meta.activeCurses);
    meta.clearLastRunReward();
    meta.recordSkillDiscovery(startEquipped[0].skillId);
    const baseHp = 150 + tier.maxHpBonus;
    const skippedChapters = RUN_START_WAVE - 1;
    set({
      phase: 'TAVERN',
      paused: false,
      currentWave: skippedChapters,
      waveTimeRemaining: WAVE_DEFS[skippedChapters].duration,
      hp: baseHp,
      maxHp: baseHp,
      qi: 50,
      maxQi: 100,
      overdriveActive: false,
      dashCooldownRatio: 0,
      coins: 45 + tier.startingCoinsBonus + skippedChapters * TEST_RUN_COINS_PER_SKIPPED_CHAPTER,
      kills: 0,
      equippedSkills: startEquipped,
      stats: {
        ...INITIAL_STATS,
        attackMultiplier: 1.0 + tier.attackBonus,
        maxHpBonus: tier.maxHpBonus,
        vampirismBlocked: curseMods.blockVampirism,
      },
      reputation: initialReputationFor(weaponId),
      dealsAccepted: { ...INITIAL_REPUTATION },
      envoyOffers: [],
      hasChosenEnvoy: true,
      envoyNotice: null,
      tookDamageLastWave: false,
      waveMods: { ...DEFAULT_WAVE_MODS },
      nextWaveMods: { ...DEFAULT_WAVE_MODS },
      bossName: null,
      bossHp: 0,
      bossMaxHp: 1,
      hasChosenAugment: true, // opening tavern has no free augment
      augmentStacks: {},
      augmentChoices: rollAugmentChoices(),
      shopSkills: rollShopSkills(startEquipped),
      skillPurchaseCount: 0,
      rerollCount: 0,
      fusionNotice: null,
      armorBreakCount: 0,
      survivedImperialAmbush: false,
      clearedChaosNight: false,
      finalBossId: null,
      tavernEvent: null,
      tavernEventResolved: true,
      tavernEventResult: null,
      seenTavernEvents: [],
      // A test run that starts before a forked chapter shows that chapter's 갈림길 right away.
      mutatorOffers: skippedChapters > 0 ? rollMutatorOffers(RUN_START_WAVE) : [],
      mutatorFameBonus: 0,
      bossCutinId: null,
      bossPhase2Accent: null,
    });
  },

  returnToTitle: () => {
    get().restartGame();
    set({ phase: 'TITLE' });
  },
}));
