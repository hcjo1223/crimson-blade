import { ElementType, SYNERGY_RULES, SynergyRule } from '@/data/martialArts';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { EnemyAI, EnemyInstance } from './EnemyAI';
import { InkParticlePool } from '@/effects/InkParticlePool';
import { SoundSynth } from '@/effects/SoundSynth';

/**
 * Resolves Five-Element (오행) status combinations on enemies:
 * - FIRE + WIND -> 화풍폭 (Fire-Wind Blast AoE)
 * - ICE + LIGHTNING -> 빙뇌쇄 (Ice-Lightning Shatter AoE)
 */
export class SynergyResolver {
  public static applyElementAndCheckSynergy(
    target: EnemyInstance,
    incomingElement: ElementType,
    baseDamage: number,
    synergyMultiplier: number,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    particles: InkParticlePool,
    onSynergyTriggered: (rule: SynergyRule) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void
  ): void {
    if (incomingElement === 'NONE') return;

    if (incomingElement === 'ICE') {
      target.slowTimer = 2.5;
    }

    const existing = target.appliedElement;
    if (existing === 'NONE' || existing === incomingElement) {
      target.appliedElement = incomingElement;
      target.elementTimer = 4.0;
      return;
    }

    // Check if (existing, incomingElement) matches a synergy rule
    for (let r = 0; r < SYNERGY_RULES.length; r++) {
      const rule = SYNERGY_RULES[r];
      const matches =
        (rule.triggerA === existing && rule.triggerB === incomingElement) ||
        (rule.triggerB === existing && rule.triggerA === incomingElement);

      if (matches) {
        // Consume elemental mark & trigger AoE chain explosion
        target.appliedElement = 'NONE';
        target.elementTimer = 0;

        const aoeDamage = Math.round(baseDamage * rule.bonusMultiplier * synergyMultiplier);
        SoundSynth.playSynergy();
        onSynergyTriggered(rule);

        particles.spawnBurst(
          target.x,
          target.y,
          rule.color,
          22,
          0,
          Math.PI * 2,
          120,
          380,
          true
        );

        const count = grid.queryRadius(target.x, target.y, rule.aoeRadius);
        for (let i = 0; i < count; i++) {
          const idx = grid.queryResult[i];
          const neighbor = enemyAI.pool[idx];
          if (!neighbor.active) continue;

          const dx = neighbor.x - target.x;
          const dy = neighbor.y - target.y;
          if (dx * dx + dy * dy <= rule.aoeRadius * rule.aoeRadius) {
            neighbor.hp -= aoeDamage;
            neighbor.hitFlashTimer = 0.14;
            if (neighbor.hp <= 0) {
              neighbor.active = false;
              onEnemyKilled(neighbor);
            }
          }
        }
        return;
      }
    }

    // Overwrite with latest element if no synergy matched
    target.appliedElement = incomingElement;
    target.elementTimer = 4.0;
  }
}
