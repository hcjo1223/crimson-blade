import { EnemyArchetypeId } from '@/data/enemies';
import { AMBUSH_SQUAD_RULES } from '@/data/factions';
import { ELITE_AFFIXES, ELITE_RULES } from '@/data/eliteAffixes';
import { FactionId } from '@/data/martialArts';
import { BOSS_DEATH_GRACE, SPAWN_RULES, WAVE_CLEAR_GRACE, WAVE_DEFS, WaveDef } from '@/data/waves';
import { WaveMutatorDef } from '@/data/waveMutators';
import { EnemyAI, EnemyInstance } from './EnemyAI';
import { PlayerController } from './PlayerController';

const AMBUSH_BANNER: Record<FactionId, string> = {
  IMPERIAL: '【 금의위 난입 】 황실 암살조가 토사구팽을 위해 배후를 노립니다!',
  ORTHODOX: '【 정파 토벌대 난입 】 구파일방의 정예가 이단아를 심판하려 합니다!',
  BLOOD_SECT: '【 혈천교 숙청조 난입 】 마교의 피빛 자객들이 들이닥칩니다!',
  OUTLAND: '【 새외 습격대 난입 】 북해·남만의 이방인들이 비급을 노립니다!',
};

const AMBUSH_COLOR: Record<FactionId, number> = {
  IMPERIAL: 0x6b3fa0,
  ORTHODOX: 0xb8860b,
  BLOOD_SECT: 0xb81d13,
  OUTLAND: 0x256347,
};

/**
 * 1~12 Wave Arena Perimeter Cluster Spawner.
 * Handles wave countdown, boss spawns (Wave 6 & Wave 12 + branching),
 * hostile faction assassin ambushes, and '혼전의 밤' (3-way faction skirmishes on Wave 7 & 9).
 */
export class WaveSpawner {
  public currentWaveDef: WaveDef = WAVE_DEFS[0];
  public timeRemaining = 25;
  private spawnTimer = 0;
  public activeBoss: EnemyInstance | null = null;
  /** Active boss archetype id for this wave (supports Phase 4 final boss branching). */
  public activeBossId: EnemyArchetypeId | undefined = undefined;
  /** Time since the boss fell (boss waves hold the clear for BOSS_DEATH_GRACE). */
  private bossDownTime = 0;
  /** Time elapsed after timer ended and the last enemy died (waits WAVE_CLEAR_GRACE before tavern). */
  private clearGraceTime = 0;
  /** Event wave flag: Wave 7 & Wave 9 spawn opposing 구파일방(1) vs 혈천교(2) squads! */
  public isChaosNight = false;
  private chaosClusterToggle = false;
  /** Scheduled hostile faction assassin ambush for this wave. */
  private pendingAmbushFaction: FactionId | null = null;
  private ambushTimer = -1;
  /** 정예 사도: affixes already announced this run (one banner per affix on its first sighting). */
  private seenAffixMask = 0;
  /** Wave-event banner callback for the frame being updated (set at the top of update, no allocation). */
  private onEvent: ((bannerText: string) => void) | undefined = undefined;
  /** Affix ids allowed this chapter (refilled at startWave). */
  private readonly affixCandidates: number[] = [];
  /**
   * Archetypes drawn for this chapter's spawns: the WaveDef pool plus any 장 변이 extraPool entries
   * (repeats weigh more). Refilled once at startWave, read without allocation in the tick.
   */
  public readonly spawnPool: EnemyArchetypeId[] = [];
  /** 장 변이 갈림길 tuning resolved at startWave (scalars only, no per-frame lookups). */
  private spawnInterval = 1;
  private clusterSizeAdd = 0;
  private ringChance = 0;
  private pincerChance = 0;

  public startWave(
    waveNumber: number,
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number,
    ambushFaction: FactionId | null = null,
    onWaveEvent?: (bannerText: string) => void,
    bossOverrideId?: EnemyArchetypeId,
    mutator: WaveMutatorDef | null = null
  ): void {
    const idx = Math.max(0, Math.min(WAVE_DEFS.length - 1, waveNumber - 1));
    this.currentWaveDef = WAVE_DEFS[idx];
    this.timeRemaining = this.currentWaveDef.duration;
    this.spawnTimer = 0.25;
    this.activeBoss = null;
    this.activeBossId = bossOverrideId ?? this.currentWaveDef.bossId;
    this.bossDownTime = 0;
    this.clearGraceTime = 0;
    this.isChaosNight = waveNumber === 7 || waveNumber === 9 || (mutator !== null && mutator.chaosNight);
    this.chaosClusterToggle = false;
    this.pendingAmbushFaction = ambushFaction;
    this.ambushTimer = ambushFaction ? 7.5 : -1;

    enemyAI.clearAll();
    enemyAI.reservedSlot = -1;
    enemyAI.waveHpMult = this.currentWaveDef.hpMultiplier;
    if (waveNumber <= 1) this.seenAffixMask = 0;
    this.onEvent = onWaveEvent;
    this.affixCandidates.length = 0;
    for (let k = 0; k < ELITE_AFFIXES.length; k++) {
      if (waveNumber >= ELITE_AFFIXES[k].minWave) this.affixCandidates.push(k);
    }

    // 장 변이 갈림길: fold the chosen route into this chapter's spawn tuning
    const def = this.currentWaveDef;
    this.spawnPool.length = 0;
    for (let k = 0; k < def.enemyPool.length; k++) this.spawnPool.push(def.enemyPool[k]);
    if (mutator && mutator.extraPool) {
      for (let k = 0; k < mutator.extraPool.length; k++) this.spawnPool.push(mutator.extraPool[k]);
    }
    this.spawnInterval = def.spawnInterval * (mutator ? mutator.spawnIntervalMult : 1);
    this.clusterSizeAdd = mutator ? mutator.clusterSizeAdd : 0;
    const formations = mutator && mutator.formations ? mutator.formations : def.formations;
    this.ringChance = formations ? formations.ring : 0;
    this.pincerChance = formations ? formations.pincer : 0;

    // Initial skirmish ring (two opposing groups on 혼전의 밤!)
    if (this.isChaosNight) {
      this.spawnCluster(enemyAI, player, arenaWidth, arenaHeight, 3, 1, true);
      this.spawnCluster(enemyAI, player, arenaWidth, arenaHeight, 3, 2, true);
    } else {
      this.spawnCluster(enemyAI, player, arenaWidth, arenaHeight, 4, 0, true);
    }
    // One banner per chapter start (a later banner of the same priority would replace an earlier one)
    if (mutator) {
      onWaveEvent?.(`【 장 변이 · ${mutator.name}(${mutator.hanja}) 】 ${mutator.desc}`);
    } else if (this.isChaosNight) {
      onWaveEvent?.('【 혼전의 밤 】 구파일방과 혈천교가 맞붙었습니다 — 어부지리를 노리십시오!');
    }

    // Spawn Boss if wave has one
    if (this.activeBossId) {
      const bossX = Math.max(120, Math.min(arenaWidth - 120, player.x + 380));
      const bossY = Math.max(120, Math.min(arenaHeight - 120, player.y - 220));
      this.activeBoss = enemyAI.spawn(
        this.activeBossId,
        bossX,
        bossY,
        this.currentWaveDef.hpMultiplier
      );
      if (this.activeBoss) enemyAI.reservedSlot = this.activeBoss.index;
    }
  }

  /**
   * Updates wave timer and spawns enemy clusters around the player's viewport perimeter.
   * Returns true when the wave is cleared: the timer has run out (or the boss is down),
   * every remaining enemy has been defeated (잔당 소탕), AND WAVE_CLEAR_GRACE (1s) has passed.
   */
  public update(
    dt: number,
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number,
    onWaveEvent?: (bannerText: string) => void
  ): boolean {
    this.timeRemaining -= dt;
    this.spawnTimer -= dt;
    this.onEvent = onWaveEvent;

    // Hostile faction assassin ambush mid-wave
    if (this.pendingAmbushFaction && this.ambushTimer > 0) {
      this.ambushTimer -= dt;
      if (this.ambushTimer <= 0) {
        const faction = this.pendingAmbushFaction;
        this.pendingAmbushFaction = null;
        this.spawnAmbushSquad(faction, enemyAI, player, arenaWidth, arenaHeight);
        onWaveEvent?.(AMBUSH_BANNER[faction]);
      }
    }

    if (this.spawnTimer <= 0 && this.timeRemaining > 2.0) {
      this.spawnTimer = this.spawnInterval;
      const clusterSize = 2 + Math.floor(this.currentWaveDef.wave * 0.45) + this.clusterSizeAdd;
      let tag: 0 | 1 | 2 = 0;
      if (this.isChaosNight) {
        this.chaosClusterToggle = !this.chaosClusterToggle;
        tag = this.chaosClusterToggle ? 1 : 2;
      }
      const hasFormations = this.ringChance + this.pincerChance > 0;
      const roll = hasFormations ? Math.random() : 1;
      if (roll < this.ringChance) {
        this.spawnRing(enemyAI, player, arenaWidth, arenaHeight, clusterSize + 2, tag);
      } else if (roll < this.ringChance + this.pincerChance) {
        this.spawnPincer(enemyAI, player, arenaWidth, arenaHeight, clusterSize + 1, tag);
      } else {
        this.spawnCluster(enemyAI, player, arenaWidth, arenaHeight, clusterSize, tag, false);
      }
    }

    // Boss wave: once the boss falls, stop reinforcements and wait for BOSS_DEATH_GRACE
    if (this.activeBossId) {
      const bossDown = !this.activeBoss || !this.activeBoss.active;
      if (!bossDown) {
        this.clearGraceTime = 0;
        return false;
      }
      if (this.timeRemaining > 0) this.timeRemaining = 0;
      this.bossDownTime += dt;
    }

    if (this.timeRemaining <= 0 && enemyAI.activeCount === 0) {
      this.clearGraceTime += dt;
    } else {
      this.clearGraceTime = 0;
    }

    if (this.activeBossId && this.bossDownTime < BOSS_DEATH_GRACE) {
      return false;
    }

    return this.clearGraceTime >= WAVE_CLEAR_GRACE;
  }

  /**
   * 정예 사도 접두사: a regular spawn may become an elite with one affix (from ELITE_RULES.secondAffixMinWave,
   * sometimes two), at most ELITE_RULES.maxAlive at once. The first sighting of each affix in a run gets a banner.
   */
  private rollElite(enemyAI: EnemyAI, e: EnemyInstance | null): void {
    const wave = this.currentWaveDef.wave;
    if (!e || e.def.isBoss || wave < ELITE_RULES.minWave || this.affixCandidates.length === 0) return;
    const chance = ELITE_RULES.baseChance + ELITE_RULES.perWave * (wave - ELITE_RULES.minWave);
    if (Math.random() >= chance) return;
    if (enemyAI.countElites() >= ELITE_RULES.maxAlive) return;
    const want = wave >= ELITE_RULES.secondAffixMinWave && Math.random() < ELITE_RULES.secondChance ? 2 : 1;
    let mask = 0;
    let picked = 0;
    // a few random draws; skip affixes this archetype excludes or already rolled
    for (let tries = 0; tries < 8 && picked < want; tries++) {
      const def = ELITE_AFFIXES[this.affixCandidates[Math.floor(Math.random() * this.affixCandidates.length)]];
      if (mask & def.bit) continue;
      if (def.exclude && def.exclude.indexOf(e.def.id) >= 0) continue;
      mask |= def.bit;
      picked++;
    }
    if (mask === 0) return;
    enemyAI.makeElite(e, mask);
    // announce one new affix at a time (a second unseen one is announced on its next sighting)
    const fresh = mask & ~this.seenAffixMask;
    for (let k = 0; fresh !== 0 && k < ELITE_AFFIXES.length; k++) {
      const a = ELITE_AFFIXES[k];
      if ((fresh & a.bit) === 0) continue;
      this.seenAffixMask |= a.bit;
      this.onEvent?.(`【 정예 사도 · ${a.name}(${a.hanja}) 】 ${a.desc}`);
      break;
    }
  }

  private spawnAmbushSquad(
    faction: FactionId,
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number
  ): void {
    const color = AMBUSH_COLOR[faction];
    const squad: EnemyArchetypeId[] =
      faction === 'ORTHODOX'
        ? ['ENM_SHIELD', 'ENM_ASSASSIN', 'ENM_MAGE']
        : faction === 'OUTLAND'
          ? ['ENM_ARCHER', 'ENM_ARCHER', 'ENM_ASSASSIN']
          : ['ENM_ASSASSIN', 'ENM_ASSASSIN', 'ENM_SHIELD'];
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < squad.length; i++) {
      const angle = baseAngle + (i * Math.PI * 2) / squad.length;
      const dist = 340;
      const x = Math.max(72, Math.min(arenaWidth - 72, player.x + Math.cos(angle) * dist));
      const y = Math.max(72, Math.min(arenaHeight - 72, player.y + Math.sin(angle) * dist));
      enemyAI.spawn(
        squad[i],
        x,
        y,
        this.currentWaveDef.hpMultiplier * AMBUSH_SQUAD_RULES.hpMult,
        0,
        true,
        color,
        AMBUSH_SQUAD_RULES.bonusCoins
      );
    }
  }

  private spawnCluster(
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number,
    count: number,
    factionTag: 0 | 1 | 2,
    opening: boolean
  ): void {
    const pool = this.spawnPool;
    const baseAngle = Math.random() * Math.PI * 2;
    const spawnDist = opening
      ? SPAWN_RULES.initialDist + Math.random() * SPAWN_RULES.initialDistJitter
      : SPAWN_RULES.clusterDist + Math.random() * SPAWN_RULES.clusterDistJitter;

    for (let i = 0; i < count; i++) {
      const enemyId = pool[Math.floor(Math.random() * pool.length)];
      const angle = baseAngle + (Math.random() - 0.5) * 0.55;
      const dist = spawnDist + (Math.random() - 0.5) * 70;

      const x = Math.max(64, Math.min(arenaWidth - 64, player.x + Math.cos(angle) * dist));
      const y = Math.max(64, Math.min(arenaHeight - 64, player.y + Math.sin(angle) * dist));

      this.rollElite(enemyAI, enemyAI.spawn(enemyId, x, y, this.currentWaveDef.hpMultiplier, factionTag));
    }
  }

  /** 포위진: evenly spaced all round the hero. */
  private spawnRing(
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number,
    count: number,
    factionTag: 0 | 1 | 2
  ): void {
    const pool = this.spawnPool;
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (i * Math.PI * 2) / count;
      const dist = SPAWN_RULES.ringDist + (Math.random() - 0.5) * 50;
      const x = Math.max(64, Math.min(arenaWidth - 64, player.x + Math.cos(angle) * dist));
      const y = Math.max(64, Math.min(arenaHeight - 64, player.y + Math.sin(angle) * dist));
      this.rollElite(
        enemyAI,
        enemyAI.spawn(pool[Math.floor(Math.random() * pool.length)], x, y, this.currentWaveDef.hpMultiplier, factionTag)
      );
    }
  }

  /** 협공: two groups closing in from opposite sides. */
  private spawnPincer(
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number,
    count: number,
    factionTag: 0 | 1 | 2
  ): void {
    const pool = this.spawnPool;
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 0 : Math.PI;
      const angle = baseAngle + side + (Math.random() - 0.5) * 0.45;
      const dist = SPAWN_RULES.pincerDist + (Math.random() - 0.5) * 70;
      const x = Math.max(64, Math.min(arenaWidth - 64, player.x + Math.cos(angle) * dist));
      const y = Math.max(64, Math.min(arenaHeight - 64, player.y + Math.sin(angle) * dist));
      this.rollElite(
        enemyAI,
        enemyAI.spawn(pool[Math.floor(Math.random() * pool.length)], x, y, this.currentWaveDef.hpMultiplier, factionTag)
      );
    }
  }
}
