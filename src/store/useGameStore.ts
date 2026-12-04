import { create } from 'zustand';
import {
  AUXILIARY_SKILLS,
  AuxiliarySkillDef,
  DEFAULT_PRIMARY_WEAPON,
  PRIMARY_WEAPONS,
  SECT_FUSIONS,
  computeFusionMask,
} from '@/data/martialArts';
import { AUGMENT_POOL, AugmentDef, SHOP_ECONOMY } from '@/data/augments';
import { WAVE_DEFS } from '@/data/waves';
import { SoundSynth } from '@/effects/SoundSynth';

export interface MobileActions {
  readonly dash: boolean;
  readonly overdrive: boolean;
}

const NO_MOBILE_ACTIONS: MobileActions = Object.freeze({ dash: false, overdrive: false });

export interface EquippedSkill {
  skillId: string;
  star: 1 | 2 | 3;
  count: number; // number of 1-star copies accumulated (1 -> ★1, 2 -> ★2, 4 -> ★3 Evolution)
}

export interface PlayerStats {
  attackMultiplier: number;
  attackSpeedMultiplier: number;
  moveSpeedMultiplier: number;
  maxHpBonus: number;
  dashCooldownReduction: number;
  synergyDamageMultiplier: number;
  critChance: number;
  vampirism: number;
}

export type GamePhase = 'TITLE' | 'COMBAT' | 'TAVERN' | 'VICTORY' | 'DEFEAT';

/** 1 innate weapon skill + 3 free-mix slots across all 4 factions (총 4슬롯). */
export const MAX_AUX_SLOTS = 4;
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
  dashCooldownRatio: number; // 0 = ready, 1 = on full cooldown
  autoAttack: boolean;
  coins: number;
  kills: number;

  // Mobile Touch Action triggers bridged to GameLoop
  pendingMobileDash: boolean;
  pendingMobileOverdrive: boolean;

  primaryWeaponId: string;
  equippedSkills: EquippedSkill[];
  stats: PlayerStats;

  // Boss HUD tracking
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;

  // Tavern Shop Offerings (4 free-mix offers across all 4 factions + reroll)
  shopSkills: AuxiliarySkillDef[];
  rerollCount: number;
  /** Celebratory notice when a new 문파 융합 초식 unlocks in the tavern. */
  fusionNotice: string | null;
  augmentChoices: AugmentDef[];
  hasChosenAugment: boolean;
  /** Times each augment id was taken this run (for maxStacks). */
  augmentStacks: Record<string, number>;
  justDodgeBannerTimer: number;
  synergyBannerText: string | null;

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
    enemiesRemaining: number
  ) => void;
  triggerJustDodgeBanner: () => void;
  triggerSynergyBanner: (text: string) => void;
  completeWave: () => void;
  triggerDefeat: () => void;
  buySkill: (skill: AuxiliarySkillDef) => void;
  rerollShop: () => void;
  selectAugment: (aug: AugmentDef) => void;
  meditateHeal: () => void;
  startNextWave: () => void;
  restartGame: () => void;
  /** End the run and go back to the title's weapon select (to fight the next run with another weapon). */
  returnToTitle: () => void;
}

const INITIAL_STATS: PlayerStats = {
  attackMultiplier: 1.0,
  attackSpeedMultiplier: 1.0,
  moveSpeedMultiplier: 1.0,
  maxHpBonus: 0,
  dashCooldownReduction: 0,
  synergyDamageMultiplier: 1.0,
  critChance: 0.1,
  vampirism: 0,
};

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

/** Price of the next copy of an art when `owned` copies are already held (see SHOP_ECONOMY.copyPriceSteps). */
export function skillPrice(skill: AuxiliarySkillDef, owned: number, wave: number): number {
  const steps = SHOP_ECONOMY.copyPriceSteps;
  const step = steps[Math.min(owned, steps.length - 1)];
  return shopPrice(skill.cost * step, wave);
}

/** Tavern reroll price (scales gently per reroll in the same visit + chapter). */
export function rerollPrice(rerollCount: number, wave: number): number {
  return shopPrice(SHOP_ECONOMY.rerollCost + rerollCount * 6, wave);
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
  dashCooldownRatio: 0,
  autoAttack: true,
  coins: 45,
  kills: 0,

  pendingMobileDash: false,
  pendingMobileOverdrive: false,

  primaryWeaponId: DEFAULT_PRIMARY_WEAPON,
  equippedSkills: initialEquipped,
  stats: { ...INITIAL_STATS },

  bossName: null,
  bossHp: 0,
  bossMaxHp: 1,

  shopSkills: rollShopSkills(initialEquipped),
  rerollCount: 0,
  fusionNotice: null,
  augmentChoices: rollAugmentChoices(),
  hasChosenAugment: false,
  augmentStacks: {},
  justDodgeBannerTimer: 0,
  synergyBannerText: null,

  startGameFromTitle: () => {
    SoundSynth.playSlash();
    const startEquipped = initialEquippedFor(get().primaryWeaponId);
    // Run opens in the tavern with the weapon's innate skill (★1) + 45냥 to pick a cross-faction partner.
    set({
      phase: 'TAVERN',
      paused: false,
      currentWave: 0,
      waveTimeRemaining: WAVE_DEFS[0].duration,
      equippedSkills: startEquipped,
      shopSkills: rollShopSkills(startEquipped),
      rerollCount: 0,
      fusionNotice: null,
      hasChosenAugment: true, // no free augment before the first fight
    });
  },

  setPrimaryWeapon: (weaponId: string) => {
    if (get().phase !== 'TITLE') return;
    if (PRIMARY_WEAPONS[weaponId]) {
      const startEquipped = initialEquippedFor(weaponId);
      set({
        primaryWeaponId: weaponId,
        equippedSkills: startEquipped,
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
    enemiesRemaining
  ) => {
    set({
      enemiesRemaining,
      hp: Math.max(0, Math.round(hp)),
      maxHp: Math.round(maxHp),
      qi: Math.round(qi),
      overdriveActive,
      dashCooldownRatio: Math.max(0, Math.min(1, dashCooldownRatio)),
      waveTimeRemaining: Math.max(0, waveTimeRemaining),
      coins,
      kills,
      bossName,
      bossHp: Math.max(0, Math.round(bossHp)),
      bossMaxHp: Math.max(1, Math.round(bossMaxHp)),
    });
  },

  triggerJustDodgeBanner: () => {
    set({ justDodgeBannerTimer: Date.now() });
  },

  triggerSynergyBanner: (text: string) => {
    set({ synergyBannerText: text });
  },

  completeWave: () => {
    const { currentWave, equippedSkills, augmentStacks } = get();
    if (currentWave >= WAVE_DEFS.length) {
      set({ phase: 'VICTORY', bossName: null });
      return;
    }
    set({
      phase: 'TAVERN',
      bossName: null,
      shopSkills: rollShopSkills(equippedSkills),
      rerollCount: 0,
      fusionNotice: null,
      augmentChoices: rollAugmentChoices(augmentStacks),
      hasChosenAugment: false,
    });
  },

  triggerDefeat: () => {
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
    const owned = existingIdx >= 0 ? state.equippedSkills[existingIdx].count : 0;
    const price = skillPrice(skill, owned, state.currentWave);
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
      if (item.count >= 4) {
        item.star = 3;
      } else if (item.count >= 2) {
        item.star = 2;
      }
      updated[existingIdx] = item;
    } else {
      updated.push({ skillId: skill.id, star: 1, count: 1 });
    }

    const nextFusionMask = computeFusionMask(updated);
    const newlyUnlockedBit = nextFusionMask & ~prevFusionMask;
    let fusionNotice = state.fusionNotice;
    if (newlyUnlockedBit !== 0) {
      const unlocked = SECT_FUSIONS.find((f) => (newlyUnlockedBit & f.bit) !== 0);
      if (unlocked) {
        fusionNotice = `문파 융합 개방 · ${unlocked.name} (${unlocked.hanja})!`;
        SoundSynth.playSynergy();
      } else {
        SoundSynth.playCoin();
      }
    } else {
      SoundSynth.playCoin();
    }

    set({
      coins: state.coins - price,
      equippedSkills: updated,
      shopSkills: state.shopSkills.filter((s) => s.id !== skill.id),
      fusionNotice,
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

  selectAugment: (aug: AugmentDef) => {
    const state = get();
    if (state.hasChosenAugment) return;
    const taken = state.augmentStacks[aug.id] ?? 0;
    if (taken >= aug.maxStacks) return;

    const newStats = { ...state.stats };
    newStats[aug.statKey] += aug.value;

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

  startNextWave: () => {
    const state = get();
    const nextWave = Math.min(WAVE_DEFS.length, state.currentWave + 1);
    const waveDef = WAVE_DEFS[nextWave - 1];
    set({
      phase: 'COMBAT',
      paused: false,
      currentWave: nextWave,
      waveTimeRemaining: waveDef.duration,
      bossName: null,
      fusionNotice: null,
    });
  },

  restartGame: () => {
    const startEquipped = initialEquippedFor(get().primaryWeaponId);
    set({
      phase: 'TAVERN',
      paused: false,
      currentWave: 0,
      waveTimeRemaining: WAVE_DEFS[0].duration,
      hp: 150,
      maxHp: 150,
      qi: 50,
      maxQi: 100,
      overdriveActive: false,
      dashCooldownRatio: 0,
      coins: 45,
      kills: 0,
      equippedSkills: startEquipped,
      stats: { ...INITIAL_STATS },
      bossName: null,
      bossHp: 0,
      bossMaxHp: 1,
      hasChosenAugment: true, // opening tavern has no free augment
      augmentStacks: {},
      augmentChoices: rollAugmentChoices(),
      shopSkills: rollShopSkills(startEquipped),
      rerollCount: 0,
      fusionNotice: null,
    });
  },

  returnToTitle: () => {
    get().restartGame();
    set({ phase: 'TITLE' });
  },
}));
