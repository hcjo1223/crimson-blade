import { Collision } from '@/core/Collision';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { COMBAT_RULES } from '@/data/martialArts';
import { IMPERIAL_CART_REWARD } from '@/data/waves';
import { EnemyAI, EnemyInstance } from './EnemyAI';
import { PlayerController } from './PlayerController';
import { ProjectileInstance } from './WeaponSystem';

export type ArenaGimmickKind = 'POWDER_KEG' | 'GOLD_ARRAY' | 'IMPERIAL_CART';

export interface ArenaGimmick {
  active: boolean;
  kind: ArenaGimmickKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  life: number;
  maxLife: number;
  /** GOLD_ARRAY standing progress (0..1) */
  charge: number;
  hitFlash: number;
}

export interface GimmickTriggerCallbacks {
  onKegExplode: (x: number, y: number, radius: number) => void;
  onGoldArrayActivated: (x: number, y: number) => void;
  onCartDestroyed: (x: number, y: number, bonusCoins: number, healHp: number) => void;
  onEnemyKilled: (enemy: EnemyInstance) => void;
}

const MAX_GIMMICKS = 6;

/**
 * Pure TS, Zero-GC Arena Interactive Objects (전장 상호작용 오브젝트 3종):
 * - Waves 1~4 (혈천교): 화약 술독 (POWDER_KEG) — breaks in 1 hit, 155px fire blast + BURN + knockback
 * - Waves 5~8 (구파일방): 금빛 진법석 (GOLD_ARRAY) — stand 1.2s inside -> +25% atk speed (6s) + Qi +25
 * - Waves 9~12 (황실): 황실 군수 수레 (IMPERIAL_CART) — destroy within 15s -> IMPERIAL_CART_REWARD (+20 coins & +25 HP)
 */
export class ArenaGimmickSystem {
  public readonly pool: ArenaGimmick[] = [];
  public readonly maxGimmicks = MAX_GIMMICKS;
  /** Remaining duration (s) of the 금빛 진법석 +25% attack speed buff. */
  public goldArrayBuffRemaining = 0;

  private wave = 1;
  private spawnTimer = 4.5;
  /** 장 변이 갈림길: forced gimmick kind for this chapter (null = by chapter) and spawn-rate multiplier. */
  private kindOverride: ArenaGimmickKind | null = null;
  private rateMult = 1;
  private readonly scratch = new Int32Array(128);

  constructor() {
    for (let i = 0; i < MAX_GIMMICKS; i++) {
      this.pool.push({
        active: false,
        kind: 'POWDER_KEG',
        x: 0,
        y: 0,
        radius: 22,
        hp: 1,
        maxHp: 1,
        life: 0,
        maxLife: 15,
        charge: 0,
        hitFlash: 0,
      });
    }
  }

  public resetForWave(
    wave: number,
    playerX: number,
    playerY: number,
    arenaW: number,
    arenaH: number,
    kindOverride: ArenaGimmickKind | null = null,
    rateMult = 1
  ): void {
    this.wave = wave;
    this.kindOverride = kindOverride;
    this.rateMult = rateMult > 0 ? rateMult : 1;
    this.goldArrayBuffRemaining = 0;
    this.spawnTimer = 6.5;
    for (let i = 0; i < MAX_GIMMICKS; i++) {
      this.pool[i].active = false;
    }
    // Spawn 1~2 initial arena gimmicks near the opening fight so players notice and use them immediately
    const initialCount = this.kindForWave() === 'POWDER_KEG' ? 2 : 1;
    for (let c = 0; c < initialCount; c++) {
      this.spawnOne(playerX, playerY, arenaW, arenaH);
    }
  }

  private kindForWave(): ArenaGimmickKind {
    if (this.kindOverride) return this.kindOverride;
    if (this.wave <= 4) return 'POWDER_KEG';
    if (this.wave <= 8) return 'GOLD_ARRAY';
    return 'IMPERIAL_CART';
  }

  private spawnOne(playerX: number, playerY: number, arenaW: number, arenaH: number): void {
    let slot: ArenaGimmick | null = null;
    for (let i = 0; i < MAX_GIMMICKS; i++) {
      if (!this.pool[i].active) {
        slot = this.pool[i];
        break;
      }
    }
    if (!slot) return;

    const kind = this.kindForWave();
    const angle = Math.random() * Math.PI * 2;
    const dist = 170 + Math.random() * 140;
    const margin = 120;
    const x = Math.max(margin, Math.min(arenaW - margin, playerX + Math.cos(angle) * dist));
    const y = Math.max(margin, Math.min(arenaH - margin, playerY + Math.sin(angle) * dist));

    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.charge = 0;
    slot.hitFlash = 0;

    if (kind === 'POWDER_KEG') {
      slot.radius = 22;
      slot.hp = 1;
      slot.maxHp = 1;
      slot.life = 24;
      slot.maxLife = 24;
    } else if (kind === 'GOLD_ARRAY') {
      slot.radius = 48;
      slot.hp = 9999;
      slot.maxHp = 9999;
      slot.life = 20;
      slot.maxLife = 20;
    } else {
      const cartHp = 120 + this.wave * 24;
      slot.radius = 28;
      slot.hp = cartHp;
      slot.maxHp = cartHp;
      slot.life = 15;
      slot.maxLife = 15;
    }
  }

  public update(
    dt: number,
    player: PlayerController,
    projectiles: readonly ProjectileInstance[],
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    arenaW: number,
    arenaH: number,
    attackMultiplier: number,
    cb: GimmickTriggerCallbacks
  ): void {
    if (this.goldArrayBuffRemaining > 0) {
      this.goldArrayBuffRemaining = Math.max(0, this.goldArrayBuffRemaining - dt);
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = (this.wave <= 4 ? 7.5 : this.wave <= 8 ? 10.5 : 11.5) / this.rateMult;
      let activeNow = 0;
      for (let i = 0; i < MAX_GIMMICKS; i++) if (this.pool[i].active) activeNow++;
      const cap = (this.kindForWave() === 'POWDER_KEG' ? 3 : 2) + (this.rateMult > 1 ? 1 : 0);
      if (activeNow < cap) {
        this.spawnOne(player.x, player.y, arenaW, arenaH);
      }
    }

    for (let i = 0; i < MAX_GIMMICKS; i++) {
      const g = this.pool[i];
      if (!g.active) continue;

      g.life -= dt;
      if (g.hitFlash > 0) g.hitFlash = Math.max(0, g.hitFlash - dt);
      if (g.life <= 0) {
        g.active = false;
        continue;
      }

      if (g.kind === 'GOLD_ARRAY') {
        const dx = player.x - g.x;
        const dy = player.y - g.y;
        if (dx * dx + dy * dy <= (g.radius + player.radius * 0.5) * (g.radius + player.radius * 0.5)) {
          g.charge = Math.min(1, g.charge + dt / 1.2);
          if (g.charge >= 1) {
            g.active = false;
            this.goldArrayBuffRemaining = 6.0;
            player.addQi(25);
            cb.onGoldArrayActivated(g.x, g.y);
          }
        } else if (g.charge > 0) {
          g.charge = Math.max(0, g.charge - dt * 0.5);
        }
        continue;
      }

      // Check player projectiles hitting destructible gimmicks (POWDER_KEG / IMPERIAL_CART)
      for (let pIdx = 0; pIdx < projectiles.length; pIdx++) {
        const p = projectiles[pIdx];
        if (!p.active || p.noContact) continue;
        if (Collision.checkCircleCircle(p.x, p.y, p.radius, g.x, g.y, g.radius)) {
          this.damageGimmick(g, Math.max(15, p.damage), player, enemyAI, grid, attackMultiplier, cb);
          if (!g.active) break;
        }
      }
    }
  }

  /** Called when a primary melee slash fires so slashes detonate kegs & smash imperial carts! */
  public onPrimarySlash(
    sx: number,
    sy: number,
    angle: number,
    reach: number,
    arc: number,
    damage: number,
    player: PlayerController,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    attackMultiplier: number,
    cb: GimmickTriggerCallbacks
  ): void {
    for (let i = 0; i < MAX_GIMMICKS; i++) {
      const g = this.pool[i];
      if (!g.active || g.kind === 'GOLD_ARRAY') continue;
      if (Collision.checkSectorCircle(sx, sy, reach, angle, arc, g.x, g.y, g.radius)) {
        this.damageGimmick(g, damage, player, enemyAI, grid, attackMultiplier, cb);
      }
    }
  }

  private damageGimmick(
    g: ArenaGimmick,
    damage: number,
    player: PlayerController,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    attackMultiplier: number,
    cb: GimmickTriggerCallbacks
  ): void {
    if (!g.active) return;
    g.hp -= damage;
    g.hitFlash = 0.12;
    if (g.hp > 0) return;

    g.active = false;
    if (g.kind === 'POWDER_KEG') {
      const blastR = 155;
      const blastDmg = Math.round((95 + this.wave * 18) * attackMultiplier);
      const count = grid.queryRadius(g.x, g.y, blastR);
      const cap = Math.min(count, this.scratch.length);
      for (let k = 0; k < cap; k++) this.scratch[k] = grid.queryResult[k];
      for (let k = 0; k < cap; k++) {
        const e = enemyAI.pool[this.scratch[k]];
        if (!e.active) continue;
        const dx = e.x - g.x;
        const dy = e.y - g.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > blastR + e.def.radius) continue;
        e.hp -= blastDmg;
        e.hitFlashTimer = 0.14;
        e.statusEffect = 'BURN';
        e.statusTimer = Math.max(e.statusTimer, COMBAT_RULES.statusDuration);
        if (!e.def.isBoss) {
          e.knockVx = (dx / d) * 440;
          e.knockVy = (dy / d) * 440;
          e.staggerTimer = Math.max(e.staggerTimer, 0.35);
        }
        if (e.hp <= 0) {
          e.active = false;
          cb.onEnemyKilled(e);
        }
      }
      cb.onKegExplode(g.x, g.y, blastR);
    } else if (g.kind === 'IMPERIAL_CART') {
      const healHp = IMPERIAL_CART_REWARD.hp;
      const bonusCoins = IMPERIAL_CART_REWARD.coins;
      player.hp = Math.min(player.maxHp, player.hp + healHp);
      cb.onCartDestroyed(g.x, g.y, bonusCoins, healHp);
    }
  }
}
