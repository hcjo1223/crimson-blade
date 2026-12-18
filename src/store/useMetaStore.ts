import { create } from 'zustand';
import { CURSE_DEFS, CurseId, FAME_RULES, REALM_TIERS, getRealmTier } from '@/data/meta';
import { SoundSynth } from '@/effects/SoundSynth';
import { IS_TEST_RUN } from '@/core/TestParams';

const META_STORAGE_KEY = 'sectless:meta:v1';

export interface RunSummaryInput {
  wave: number;
  kills: number;
  victory: boolean;
  equippedSkillIds: string[];
  activeFusionIds: string[];
  armorBreakCount: number;
  defeatedFinalBossId: string | null;
  survivedImperialAmbush: boolean;
  clearedChaosNight: boolean;
  /** 명성 from chapters cleared on a 장 변이 갈림길 route (added before the curse multiplier). */
  bonusFame?: number;
}

export interface RunRewardResult {
  fameEarned: number;
  newlyUnlockedSeals: string[];
}

interface PersistedMeta {
  fame: number;
  realmLevel: number;
  discoveredSkills: string[];
  discoveredFusions: string[];
  defeatedBosses: string[];
  unlockedSeals: string[];
  totalArmorBreaks: number;
  totalKills: number;
  victories: number;
  activeCurses: CurseId[];
}

const DEFAULT_PERSISTED: PersistedMeta = {
  fame: 0,
  realmLevel: 0,
  discoveredSkills: [],
  discoveredFusions: [],
  defeatedBosses: [],
  unlockedSeals: [],
  totalArmorBreaks: 0,
  totalKills: 0,
  victories: 0,
  activeCurses: [],
};

function loadMeta(): PersistedMeta {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PERSISTED };
    const parsed = JSON.parse(raw) as Partial<PersistedMeta>;
    return {
      fame: typeof parsed.fame === 'number' ? parsed.fame : 0,
      realmLevel: typeof parsed.realmLevel === 'number' ? Math.max(0, Math.min(REALM_TIERS.length - 1, parsed.realmLevel)) : 0,
      discoveredSkills: Array.isArray(parsed.discoveredSkills) ? parsed.discoveredSkills : [],
      discoveredFusions: Array.isArray(parsed.discoveredFusions) ? parsed.discoveredFusions : [],
      defeatedBosses: Array.isArray(parsed.defeatedBosses) ? parsed.defeatedBosses : [],
      unlockedSeals: Array.isArray(parsed.unlockedSeals) ? parsed.unlockedSeals : [],
      totalArmorBreaks: typeof parsed.totalArmorBreaks === 'number' ? parsed.totalArmorBreaks : 0,
      totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
      victories: typeof parsed.victories === 'number' ? parsed.victories : 0,
      activeCurses: Array.isArray(parsed.activeCurses) ? (parsed.activeCurses as CurseId[]) : [],
    };
  } catch {
    return { ...DEFAULT_PERSISTED };
  }
}

function saveMeta(m: PersistedMeta): void {
  // `?ch=N` 테스트 런은 실기기 점검용이라 명성·도감·인장을 저장하지 않습니다.
  if (IS_TEST_RUN) return;
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(m));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function mergeUnique(base: readonly string[], additions: readonly string[]): string[] {
  const set = new Set(base);
  for (let i = 0; i < additions.length; i++) {
    set.add(additions[i]);
  }
  return Array.from(set);
}

interface MetaStoreState extends PersistedMeta {
  codexOpen: boolean;
  lastRunReward: RunRewardResult | null;

  setCodexOpen: (open: boolean) => void;
  recordSkillDiscovery: (skillId: string) => void;
  recordFusionDiscovery: (fusionId: string) => void;
  recordBossDefeat: (bossId: string) => void;
  recordRunEnd: (input: RunSummaryInput) => RunRewardResult;
  upgradeRealm: () => boolean;
  toggleCurse: (curseId: CurseId) => void;
  clearLastRunReward: () => void;
}

const initial = loadMeta();

function extractPersisted(s: MetaStoreState): PersistedMeta {
  return {
    fame: s.fame,
    realmLevel: s.realmLevel,
    discoveredSkills: s.discoveredSkills,
    discoveredFusions: s.discoveredFusions,
    defeatedBosses: s.defeatedBosses,
    unlockedSeals: s.unlockedSeals,
    totalArmorBreaks: s.totalArmorBreaks,
    totalKills: s.totalKills,
    victories: s.victories,
    activeCurses: s.activeCurses,
  };
}

export const useMetaStore = create<MetaStoreState>((set, get) => ({
  ...initial,
  codexOpen: false,
  lastRunReward: null,

  setCodexOpen: (open: boolean) => set({ codexOpen: open }),

  clearLastRunReward: () => set({ lastRunReward: null }),

  recordSkillDiscovery: (skillId: string) => {
    const s = get();
    if (s.discoveredSkills.includes(skillId)) return;
    const discoveredSkills = [...s.discoveredSkills, skillId];
    set({ discoveredSkills });
    saveMeta({ ...extractPersisted(get()), discoveredSkills });
  },

  recordFusionDiscovery: (fusionId: string) => {
    const s = get();
    const discoveredFusions = s.discoveredFusions.includes(fusionId)
      ? s.discoveredFusions
      : [...s.discoveredFusions, fusionId];
    const seals = new Set(s.unlockedSeals);
    if (discoveredFusions.length >= 1) seals.add('seal_first_fusion');
    if (discoveredFusions.length >= 3) seals.add('seal_triple_fusion');
    const unlockedSeals = Array.from(seals);
    set({ discoveredFusions, unlockedSeals });
    saveMeta({ ...extractPersisted(get()), discoveredFusions, unlockedSeals });
  },

  recordBossDefeat: (bossId: string) => {
    const s = get();
    const defeatedBosses = s.defeatedBosses.includes(bossId)
      ? s.defeatedBosses
      : [...s.defeatedBosses, bossId];
    const seals = new Set(s.unlockedSeals);
    if (bossId === 'BOSS_BLOOD_LORD') seals.add('seal_blood_lord');
    if (bossId === 'BOSS_SWORD_SAINT') seals.add('seal_sword_saint');
    if (bossId === 'BOSS_IMPERIAL_CHIEF') seals.add('seal_imperial_chief');
    const unlockedSeals = Array.from(seals);
    set({ defeatedBosses, unlockedSeals });
    saveMeta({ ...extractPersisted(get()), defeatedBosses, unlockedSeals });
  },

  recordRunEnd: (input: RunSummaryInput) => {
    const s = get();
    const discoveredSkills = mergeUnique(s.discoveredSkills, input.equippedSkillIds);
    const discoveredFusions = mergeUnique(s.discoveredFusions, input.activeFusionIds);
    const defeatedBosses = input.defeatedFinalBossId
      ? mergeUnique(s.defeatedBosses, [input.defeatedFinalBossId])
      : s.defeatedBosses;
    const totalArmorBreaks = s.totalArmorBreaks + input.armorBreakCount;
    const totalKills = s.totalKills + input.kills;
    const victories = s.victories + (input.victory ? 1 : 0);

    // Curse fame multiplier
    let curseMult = 1.0;
    for (const cid of s.activeCurses) {
      const def = CURSE_DEFS.find((c) => c.id === cid);
      if (def) curseMult += def.fameBonus;
    }

    const baseFame =
      Math.max(
        FAME_RULES.minimum,
        input.wave * FAME_RULES.perWave +
          Math.floor(input.kills * FAME_RULES.perKill) +
          input.activeFusionIds.length * FAME_RULES.perFusion +
          (input.victory ? FAME_RULES.victory : 0)
      ) + (input.bonusFame ?? 0);
    const fameEarned = Math.round(baseFame * curseMult);

    const prevSeals = new Set(s.unlockedSeals);
    const nextSeals = new Set(s.unlockedSeals);
    if (discoveredFusions.length >= 1) nextSeals.add('seal_first_fusion');
    if (discoveredFusions.length >= 3) nextSeals.add('seal_triple_fusion');
    if (totalArmorBreaks >= 10) nextSeals.add('seal_armor_break_10');
    if (input.survivedImperialAmbush) nextSeals.add('seal_imperial_survivor');
    if (input.clearedChaosNight) nextSeals.add('seal_chaos_night');
    if (defeatedBosses.includes('BOSS_BLOOD_LORD')) nextSeals.add('seal_blood_lord');
    if (defeatedBosses.includes('BOSS_SWORD_SAINT')) nextSeals.add('seal_sword_saint');
    if (defeatedBosses.includes('BOSS_IMPERIAL_CHIEF')) nextSeals.add('seal_imperial_chief');

    const newlyUnlockedSeals = Array.from(nextSeals).filter((id) => !prevSeals.has(id));
    const unlockedSeals = Array.from(nextSeals);
    const fame = s.fame + fameEarned;

    const reward: RunRewardResult = { fameEarned, newlyUnlockedSeals };
    set({
      fame,
      discoveredSkills,
      discoveredFusions,
      defeatedBosses,
      unlockedSeals,
      totalArmorBreaks,
      totalKills,
      victories,
      lastRunReward: reward,
    });
    saveMeta(extractPersisted(get()));
    return reward;
  },

  upgradeRealm: () => {
    const s = get();
    if (s.realmLevel >= REALM_TIERS.length - 1) return false;
    const next = getRealmTier(s.realmLevel + 1);
    if (s.fame < next.cost) return false;
    SoundSynth.playSynergy();
    const fame = s.fame - next.cost;
    const realmLevel = s.realmLevel + 1;
    set({ fame, realmLevel });
    saveMeta(extractPersisted(get()));
    return true;
  },

  toggleCurse: (curseId: CurseId) => {
    const s = get();
    if (s.victories < 1) return;
    const exists = s.activeCurses.includes(curseId);
    const activeCurses = exists
      ? s.activeCurses.filter((c) => c !== curseId)
      : [...s.activeCurses, curseId];
    SoundSynth.playCoin();
    set({ activeCurses });
    saveMeta(extractPersisted(get()));
  },
}));

/** Computes aggregate enemy/run modifiers from active Blood Cult Curses (고행). */
export function getActiveCurseMods(activeCurses: readonly CurseId[]): {
  enemySpeedMult: number;
  enemyHpMult: number;
  enemyAtkMult: number;
  blockVampirism: boolean;
  fameBonusPct: number;
} {
  let enemySpeedMult = 1.0;
  let enemyHpMult = 1.0;
  let enemyAtkMult = 1.0;
  let blockVampirism = false;
  let fameBonus = 0;
  for (let i = 0; i < activeCurses.length; i++) {
    const def = CURSE_DEFS.find((c) => c.id === activeCurses[i]);
    if (!def) continue;
    enemySpeedMult *= def.enemySpeedMult;
    enemyHpMult *= def.enemyHpMult;
    enemyAtkMult *= def.enemyAtkMult;
    if (def.blockVampirism) blockVampirism = true;
    fameBonus += def.fameBonus;
  }
  return {
    enemySpeedMult,
    enemyHpMult,
    enemyAtkMult,
    blockVampirism,
    fameBonusPct: Math.round(fameBonus * 100),
  };
}
