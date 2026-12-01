import { BOSS_DEATH_GRACE, WAVE_DEFS, WaveDef } from '@/data/waves';
import { EnemyAI, EnemyInstance } from './EnemyAI';
import { PlayerController } from './PlayerController';

/**
 * 1~12 Wave Arena Perimeter Cluster Spawner.
 * Handles wave countdown, boss spawns (Wave 6 & Wave 12), and perimeter enemy encirclement.
 */
export class WaveSpawner {
  public currentWaveDef: WaveDef = WAVE_DEFS[0];
  public timeRemaining = 25;
  private spawnTimer = 0;
  public activeBoss: EnemyInstance | null = null;
  /** Time since the boss fell (boss waves hold the clear for BOSS_DEATH_GRACE). */
  private bossDownTime = 0;

  public startWave(
    waveNumber: number,
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number
  ): void {
    const idx = Math.max(0, Math.min(WAVE_DEFS.length - 1, waveNumber - 1));
    this.currentWaveDef = WAVE_DEFS[idx];
    this.timeRemaining = this.currentWaveDef.duration;
    this.spawnTimer = 0.25;
    this.activeBoss = null;
    this.bossDownTime = 0;

    enemyAI.clearAll();

    // Initial skirmish ring
    this.spawnCluster(enemyAI, player, arenaWidth, arenaHeight, 4);

    // Spawn Boss if wave has one
    if (this.currentWaveDef.bossId) {
      const bossX = Math.max(120, Math.min(arenaWidth - 120, player.x + 380));
      const bossY = Math.max(120, Math.min(arenaHeight - 120, player.y - 220));
      this.activeBoss = enemyAI.spawn(
        this.currentWaveDef.bossId,
        bossX,
        bossY,
        this.currentWaveDef.hpMultiplier
      );
    }
  }

  /**
   * Updates wave timer and spawns enemy clusters around the player's viewport perimeter.
   * Returns true when the wave is cleared: the timer has run out (or the boss is down) AND
   * every remaining enemy has been defeated (잔당 소탕). Spawning stops near the end of the timer.
   */
  public update(
    dt: number,
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number
  ): boolean {
    this.timeRemaining -= dt;
    this.spawnTimer -= dt;

    if (this.spawnTimer <= 0 && this.timeRemaining > 2.0) {
      this.spawnTimer = this.currentWaveDef.spawnInterval;
      const clusterSize = 2 + Math.floor(this.currentWaveDef.wave * 0.45);
      this.spawnCluster(enemyAI, player, arenaWidth, arenaHeight, clusterSize);
    }

    // Boss wave: once the boss falls, stop reinforcements and move to the mop-up phase
    if (this.currentWaveDef.bossId) {
      const bossDown = !this.activeBoss || !this.activeBoss.active;
      if (!bossDown) return false;
      if (this.timeRemaining > 0) this.timeRemaining = 0;
      this.bossDownTime += dt;
      if (this.bossDownTime < BOSS_DEATH_GRACE) return false;
    }

    return this.timeRemaining <= 0 && enemyAI.activeCount === 0;
  }

  private spawnCluster(
    enemyAI: EnemyAI,
    player: PlayerController,
    arenaWidth: number,
    arenaHeight: number,
    count: number
  ): void {
    const pool = this.currentWaveDef.enemyPool;
    const baseAngle = Math.random() * Math.PI * 2;
    const spawnDist = 480 + Math.random() * 140;

    for (let i = 0; i < count; i++) {
      const enemyId = pool[Math.floor(Math.random() * pool.length)];
      const angle = baseAngle + (Math.random() - 0.5) * 0.55;
      const dist = spawnDist + (Math.random() - 0.5) * 70;

      const x = Math.max(64, Math.min(arenaWidth - 64, player.x + Math.cos(angle) * dist));
      const y = Math.max(64, Math.min(arenaHeight - 64, player.y + Math.sin(angle) * dist));

      enemyAI.spawn(enemyId, x, y, this.currentWaveDef.hpMultiplier);
    }
  }
}
