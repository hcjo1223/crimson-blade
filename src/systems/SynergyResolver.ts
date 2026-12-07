import { COMBAT_RULES, ElementType, SYNERGY_RULES, SynergyRule } from '@/data/martialArts';
import { Collision } from '@/core/Collision';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { EnemyAI, EnemyInstance } from './EnemyAI';

export interface SynergyBurstEvent {
  rule: SynergyRule;
  x: number;
  y: number;
  angle: number;
}

/**
 * Pure TypeScript Elemental Chain Reaction Resolver (오행 상생 연쇄 시너지).
 * Zero PixiJS/React imports.
 *
 * When a target with an active status (BURN: 내상 or CHILL: 결빙) is hit by a catalytic element
 * (WIND or THUNDER), it consumes the status and triggers one of the 4 chain reactions:
 * 1. 화풍연환 (BURN + WIND): 150px explosion + spreads BURN to all enemies in radius.
 * 2. 빙뢰파쇄 (CHILL + THUNDER): Bonus fixed damage proportional to current HP + 1.2s stun.
 * 3. 뇌화폭렬 (BURN + THUNDER): 2.5x critical explosion on target + strong knockback to surrounding enemies.
 * 4. 빙풍한파 (CHILL + WIND): Frontal cone frost blast + refreshes CHILL duration on hit enemies.
 */
export class SynergyResolver {
  /** Reused for every burst (Zero-GC): handlers must read it synchronously and not keep the reference. */
  private static readonly burstEvent: SynergyBurstEvent = { rule: SYNERGY_RULES[0], x: 0, y: 0, angle: 0 };

  public static applyElementAndCheckSynergy(
    target: EnemyInstance,
    incomingElement: ElementType,
    hitAngle: number,
    baseDamage: number,
    synergyMultiplier: number,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    onSynergyTriggered: (event: SynergyBurstEvent) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void
  ): void {
    if (incomingElement === 'NONE') return;

    // Applying base status effects (BURN or CHILL)
    if (incomingElement === 'BURN' || incomingElement === 'CHILL') {
      target.statusEffect = incomingElement;
      target.statusTimer = COMBAT_RULES.statusDuration;
      return;
    }

    // Check if target has BURN or CHILL and incoming is WIND or THUNDER
    const currentStatus = target.statusEffect;
    if (currentStatus === 'NONE') {
      return;
    }

    for (let r = 0; r < SYNERGY_RULES.length; r++) {
      const rule = SYNERGY_RULES[r];
      if (rule.statusTrigger === currentStatus && rule.incomingTrigger === incomingElement) {
        // 화풍연환 lock: a target caught in a blast moments ago keeps its BURN and doesn't detonate yet
        if (rule.id === 'fire_wind_chain' && target.synergyLockTimer > 0) return;
        // Consume status effect
        target.statusEffect = 'NONE';
        target.statusTimer = 0;

        const ev = SynergyResolver.burstEvent;
        ev.rule = rule;
        ev.x = target.x;
        ev.y = target.y;
        ev.angle = hitAngle;
        onSynergyTriggered(ev);

        const baseSynergyDmg = Math.round(baseDamage * rule.bonusMultiplier * synergyMultiplier);

        switch (rule.id) {
          case 'fire_wind_chain': {
            // 1. 화풍연환 (BURN + WIND): 150px AoE explosion + spreads BURN to all enemies in 150px
            const count = grid.queryRadius(target.x, target.y, rule.aoeRadius);
            for (let i = 0; i < count; i++) {
              const neighbor = enemyAI.pool[grid.queryResult[i]];
              if (!neighbor.active || neighbor.synergyLockTimer > 0) continue;
              if (
                Collision.checkCircleCircle(
                  target.x,
                  target.y,
                  rule.aoeRadius,
                  neighbor.x,
                  neighbor.y,
                  neighbor.def.radius
                )
              ) {
                neighbor.hp -= baseSynergyDmg;
                neighbor.synergyLockTimer = COMBAT_RULES.synergyLockSec;
                // spread 내상 to the others only: re-burning the detonated target would let every
                // following wind hit set off another blast (an endless chain)
                if (neighbor.index !== target.index) {
                  neighbor.statusEffect = 'BURN';
                  neighbor.statusTimer = COMBAT_RULES.statusDuration;
                }
                neighbor.hitFlashTimer = 0.14;
                if (neighbor.hp <= 0) {
                  neighbor.active = false;
                  onEnemyKilled(neighbor);
                }
              }
            }
            break;
          }

          case 'ice_thunder_shatter': {
            // 2. 빙뢰파쇄 (CHILL + THUNDER): Target current HP % bonus damage + 1.2s stun
            const hpPercentBonus = Math.min(350, Math.round(target.hp * 0.22));
            const count = grid.queryRadius(target.x, target.y, rule.aoeRadius);
            for (let i = 0; i < count; i++) {
              const neighbor = enemyAI.pool[grid.queryResult[i]];
              if (!neighbor.active) continue;
              if (
                Collision.checkCircleCircle(
                  target.x,
                  target.y,
                  rule.aoeRadius,
                  neighbor.x,
                  neighbor.y,
                  neighbor.def.radius
                )
              ) {
                const dmg =
                  neighbor.index === target.index
                    ? baseSynergyDmg + hpPercentBonus
                    : baseSynergyDmg;
                neighbor.hp -= dmg;
                const stun = neighbor.def.isBoss
                  ? COMBAT_RULES.shatterStun * COMBAT_RULES.bossCcMultiplier
                  : COMBAT_RULES.shatterStun;
                neighbor.stunTimer = Math.max(neighbor.stunTimer, stun);
                neighbor.hitFlashTimer = 0.16;
                if (neighbor.hp <= 0) {
                  neighbor.active = false;
                  onEnemyKilled(neighbor);
                }
              }
            }
            break;
          }

          case 'thunder_fire_burst': {
            // 3. 뇌화폭렬 (BURN + THUNDER): 2.5x single-target crit burst + strong knockback to surrounding enemies
            target.hp -= baseSynergyDmg;
            target.hitFlashTimer = 0.18;
            if (target.hp <= 0 && target.active) {
              target.active = false;
              onEnemyKilled(target);
            }

            const count = grid.queryRadius(target.x, target.y, rule.aoeRadius);
            for (let i = 0; i < count; i++) {
              const neighbor = enemyAI.pool[grid.queryResult[i]];
              if (!neighbor.active || neighbor.index === target.index) continue;
              const dx = neighbor.x - target.x;
              const dy = neighbor.y - target.y;
              const dist = Math.hypot(dx, dy);
              if (dist <= rule.aoeRadius && dist > 0.001) {
                neighbor.hp -= Math.round(baseSynergyDmg * 0.6);
                neighbor.hitFlashTimer = 0.12;
                if (!neighbor.def.isBoss) {
                  neighbor.x += (dx / dist) * 75;
                  neighbor.y += (dy / dist) * 75;
                }
                if (neighbor.hp <= 0) {
                  neighbor.active = false;
                  onEnemyKilled(neighbor);
                }
              }
            }
            break;
          }

          case 'ice_wind_blizzard': {
            // 4. 빙풍한파 (CHILL + WIND): Frontal cone frost blast + refreshes CHILL duration
            const count = grid.queryRadius(target.x, target.y, rule.aoeRadius);
            for (let i = 0; i < count; i++) {
              const neighbor = enemyAI.pool[grid.queryResult[i]];
              if (!neighbor.active) continue;
              if (
                Collision.checkSectorCircle(
                  target.x,
                  target.y,
                  rule.aoeRadius,
                  hitAngle,
                  Math.PI * 0.75,
                  neighbor.x,
                  neighbor.y,
                  neighbor.def.radius
                )
              ) {
                neighbor.hp -= baseSynergyDmg;
                // Refresh CHILL on the others only: the cone always contains the detonated target itself
                // (distance 0), and re-chilling it made every following wind hit re-trigger 빙풍한파 forever.
                if (neighbor.index !== target.index) {
                  neighbor.statusEffect = 'CHILL';
                  neighbor.statusTimer = 5.0;
                }
                neighbor.hitFlashTimer = 0.14;
                if (neighbor.hp <= 0) {
                  neighbor.active = false;
                  onEnemyKilled(neighbor);
                }
              }
            }
            break;
          }
        }
        return;
      }
    }
  }
}
