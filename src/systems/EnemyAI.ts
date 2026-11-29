import { ENEMY_DEFS, EnemyDef } from '@/data/enemies';
import { ElementType } from '@/data/martialArts';
import { Collision } from '@/core/Collision';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { PlayerController } from './PlayerController';

export type EnemyState = 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER';

export interface EnemyInstance {
  active: boolean;
  index: number;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  state: EnemyState;
  stateTimer: number;
  attackAngle: number;
  dashTargetX: number;
  dashTargetY: number;
  appliedElement: ElementType;
  elementTimer: number;
  hitFlashTimer: number;
  slowTimer: number;
}

/**
 * 4-stage State Machine Enemy AI (CHASE -> TELEGRAPH -> EXECUTE -> RECOVER)
 * with object pooling and zero-allocation updates.
 */
export class EnemyAI {
  public readonly pool: EnemyInstance[] = [];
  public readonly maxEnemies: number;
  public activeCount = 0;

  constructor(maxEnemies = 256) {
    this.maxEnemies = maxEnemies;
    const defaultDef = ENEMY_DEFS.thug;
    for (let i = 0; i < maxEnemies; i++) {
      this.pool.push({
        active: false,
        index: i,
        def: defaultDef,
        x: 0,
        y: 0,
        hp: 100,
        maxHp: 100,
        state: 'CHASE',
        stateTimer: 0,
        attackAngle: 0,
        dashTargetX: 0,
        dashTargetY: 0,
        appliedElement: 'NONE',
        elementTimer: 0,
        hitFlashTimer: 0,
        slowTimer: 0,
      });
    }
  }

  public clearAll(): void {
    for (let i = 0; i < this.maxEnemies; i++) {
      this.pool[i].active = false;
    }
    this.activeCount = 0;
  }

  public spawn(enemyId: string, x: number, y: number, hpMultiplier = 1.0): EnemyInstance | null {
    const def = ENEMY_DEFS[enemyId] || ENEMY_DEFS.thug;
    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (e.active) continue;

      e.active = true;
      e.def = def;
      e.x = x;
      e.y = y;
      e.maxHp = Math.round(def.maxHp * hpMultiplier);
      e.hp = e.maxHp;
      e.state = 'CHASE';
      e.stateTimer = 0;
      e.attackAngle = 0;
      e.appliedElement = 'NONE';
      e.elementTimer = 0;
      e.hitFlashTimer = 0;
      e.slowTimer = 0;
      this.activeCount++;
      return e;
    }
    return null;
  }

  public update(
    dt: number,
    player: PlayerController,
    grid: SpatialHashGrid,
    onJustDodge: () => void,
    onPlayerHit: (damage: number) => void
  ): void {
    grid.clear();
    this.activeCount = 0;

    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (!e.active) continue;
      this.activeCount++;
      grid.insert(i, e.x, e.y);
    }

    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (!e.active) continue;

      if (e.hitFlashTimer > 0) e.hitFlashTimer -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.elementTimer > 0) {
        e.elementTimer -= dt;
        if (e.elementTimer <= 0) {
          e.appliedElement = 'NONE';
        }
      }

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy);
      const speedMod = e.slowTimer > 0 ? 0.55 : 1.0;

      switch (e.state) {
        case 'CHASE': {
          if (dist <= e.def.attackRange + player.radius) {
            e.state = 'TELEGRAPH';
            e.stateTimer = e.def.telegraphTime;
            e.attackAngle = Math.atan2(dy, dx);
            const dashDist = e.def.attackRange * 1.25;
            e.dashTargetX = e.x + Math.cos(e.attackAngle) * dashDist;
            e.dashTargetY = e.y + Math.sin(e.attackAngle) * dashDist;
          } else if (dist > 0.001) {
            const moveSpeed = e.def.speed * speedMod;
            e.x += (dx / dist) * moveSpeed * dt;
            e.y += (dy / dist) * moveSpeed * dt;
          }
          break;
        }

        case 'TELEGRAPH': {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'EXECUTE';
            e.stateTimer = e.def.executeTime;

            // Check attack collision at strike execution
            const hit = Collision.checkSegmentCircle(
              e.x,
              e.y,
              e.dashTargetX,
              e.dashTargetY,
              player.x,
              player.y,
              player.radius + e.def.radius * 0.85
            );
            if (hit) {
              const outcome = player.receiveAttack(e.def.damage);
              if (outcome === 'JUST_DODGE') {
                onJustDodge();
              } else if (outcome === 'HIT') {
                onPlayerHit(e.def.damage);
              }
            }
          }
          break;
        }

        case 'EXECUTE': {
          e.stateTimer -= dt;
          if (e.def.dashSpeed) {
            e.x += Math.cos(e.attackAngle) * e.def.dashSpeed * dt;
            e.y += Math.sin(e.attackAngle) * e.def.dashSpeed * dt;
          }
          if (e.stateTimer <= 0) {
            e.state = 'RECOVER';
            e.stateTimer = e.def.recoverTime;
          }
          break;
        }

        case 'RECOVER': {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'CHASE';
          }
          break;
        }
      }

      // Soft separation from nearby enemies using spatial hash grid
      const count = grid.queryRadius(e.x, e.y, e.def.radius * 2.1);
      for (let q = 0; q < count; q++) {
        const otherIdx = grid.queryResult[q];
        if (otherIdx === i) continue;
        const other = this.pool[otherIdx];
        if (!other.active) continue;

        const ox = e.x - other.x;
        const oy = e.y - other.y;
        const minDist = e.def.radius + other.def.radius;
        const dSq = ox * ox + oy * oy;
        if (dSq > 0.001 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const push = ((minDist - d) / d) * 45 * dt;
          e.x += ox * push;
          e.y += oy * push;
        }
      }
    }
  }
}
