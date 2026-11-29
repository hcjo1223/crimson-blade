import {
  AUXILIARY_SKILLS,
  AuxiliarySkillDef,
  ElementType,
  PRIMARY_WEAPONS,
  SynergyRule,
} from '@/data/martialArts';
import { EquippedSkill, PlayerStats } from '@/store/useGameStore';
import { Collision } from '@/core/Collision';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { PlayerController } from './PlayerController';
import { EnemyAI, EnemyInstance } from './EnemyAI';
import { SynergyResolver } from './SynergyResolver';
import { SwordTrail } from '@/effects/SwordTrail';
import { InkParticlePool } from '@/effects/InkParticlePool';
import { SoundSynth } from '@/effects/SoundSynth';

export interface ProjectileInstance {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  element: ElementType;
  color: number;
  life: number;
  pierce: number;
}

/**
 * Handles manual primary weapon slashes (3 weapons) and automatic auxiliary martial arts (9 skills).
 * Uses pooled projectiles for zero-GC combat.
 */
export class WeaponSystem {
  private primaryCooldown = 0;
  private readonly auxCooldowns: Map<string, number> = new Map();
  public readonly projectiles: ProjectileInstance[] = [];
  public readonly maxProjectiles = 160;

  constructor() {
    for (let i = 0; i < this.maxProjectiles; i++) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 9,
        damage: 25,
        element: 'NONE',
        color: 0xb81d13,
        life: 0,
        pierce: 1,
      });
    }
  }

  public clearProjectiles(): void {
    for (let i = 0; i < this.maxProjectiles; i++) {
      this.projectiles[i].active = false;
    }
  }

  public update(
    dt: number,
    player: PlayerController,
    primaryWeaponId: string,
    equippedSkills: EquippedSkill[],
    stats: PlayerStats,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    swordTrail: SwordTrail,
    particles: InkParticlePool,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onHeavyHitStop: () => void,
    onSynergyTriggered: (rule: SynergyRule) => void
  ): void {
    if (this.primaryCooldown > 0) {
      this.primaryCooldown -= dt;
    }

    // 1. Primary Weapon Slash (Manual Mouse Click or Empowered Just-Dodge Counter)
    if ((player.isMouseDown || player.empoweredNextStrike) && this.primaryCooldown <= 0) {
      const weapon = PRIMARY_WEAPONS[primaryWeaponId] || PRIMARY_WEAPONS.crimson_sword;
      const empowered = player.empoweredNextStrike;
      player.empoweredNextStrike = false;

      this.primaryCooldown = weapon.cooldown / stats.attackSpeedMultiplier;

      const range = empowered ? weapon.range * 1.45 : weapon.range;
      const arcAngle = empowered ? Math.PI * 1.25 : weapon.arcAngle;
      const color = empowered ? 0xd97724 : weapon.color;

      SoundSynth.playSlash();
      swordTrail.spawnSlash(player.x, player.y, player.facingAngle, range, arcAngle, color, 0.22);

      const count = grid.queryRadius(player.x, player.y, range + 45);
      let hitAny = false;
      let hitCrit = false;

      for (let i = 0; i < count; i++) {
        const idx = grid.queryResult[i];
        const enemy = enemyAI.pool[idx];
        if (!enemy.active) continue;

        const hit = Collision.checkSectorCircle(
          player.x,
          player.y,
          range,
          player.facingAngle,
          arcAngle,
          enemy.x,
          enemy.y,
          enemy.def.radius
        );

        if (hit) {
          hitAny = true;
          const isCrit = empowered || Math.random() < stats.critChance;
          if (isCrit) hitCrit = true;

          const dmg = Math.round(
            weapon.damage *
              stats.attackMultiplier *
              (empowered ? 2.4 : 1.0) *
              (isCrit ? 1.75 : 1.0)
          );

          this.damageEnemy(
            enemy,
            dmg,
            'NONE',
            player.facingAngle,
            stats,
            enemyAI,
            grid,
            particles,
            onEnemyKilled,
            onSynergyTriggered
          );
        }
      }

      if (hitAny) {
        SoundSynth.playHit(hitCrit);
        if (hitCrit || empowered) {
          onHeavyHitStop();
        }
      }
    }

    // 2. Automatic Auxiliary Martial Arts (보조 무공 9종)
    for (let s = 0; s < equippedSkills.length; s++) {
      const eq = equippedSkills[s];
      const def = AUXILIARY_SKILLS.find((a) => a.id === eq.skillId);
      if (!def) continue;

      const remaining = (this.auxCooldowns.get(def.id) ?? 0) - dt;
      if (remaining <= 0) {
        const starSpeedBonus = eq.star === 3 ? 1.35 : eq.star === 2 ? 1.15 : 1.0;
        const nextCd = def.cooldown / (stats.attackSpeedMultiplier * starSpeedBonus);
        this.auxCooldowns.set(def.id, nextCd);

        this.castAuxiliarySkill(
          def,
          eq.star,
          player,
          stats,
          enemyAI,
          grid,
          swordTrail,
          particles,
          onEnemyKilled,
          onSynergyTriggered
        );
      } else {
        this.auxCooldowns.set(def.id, remaining);
      }
    }

    // 3. Update active projectiles
    for (let i = 0; i < this.maxProjectiles; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const count = grid.queryRadius(p.x, p.y, p.radius + 36);
      for (let q = 0; q < count; q++) {
        const enemy = enemyAI.pool[grid.queryResult[q]];
        if (!enemy.active) continue;

        if (Collision.checkCircleCircle(p.x, p.y, p.radius, enemy.x, enemy.y, enemy.def.radius)) {
          const hitAngle = Math.atan2(p.vy, p.vx);
          this.damageEnemy(
            enemy,
            p.damage,
            p.element,
            hitAngle,
            stats,
            enemyAI,
            grid,
            particles,
            onEnemyKilled,
            onSynergyTriggered
          );
          SoundSynth.playHit(false);
          p.pierce -= 1;
          if (p.pierce <= 0) {
            p.active = false;
            break;
          }
        }
      }
    }
  }

  private castAuxiliarySkill(
    def: AuxiliarySkillDef,
    star: 1 | 2 | 3,
    player: PlayerController,
    stats: PlayerStats,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    swordTrail: SwordTrail,
    particles: InkParticlePool,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onSynergyTriggered: (rule: SynergyRule) => void
  ): void {
    const starDmgMult = star === 3 ? 2.1 : star === 2 ? 1.45 : 1.0;
    const damage = Math.round(def.damage * stats.attackMultiplier * starDmgMult);
    const totalCount = def.count + (star === 3 ? 2 : star === 2 ? 1 : 0);

    // Self-centered AoE burst skills (projectileSpeed === 0)
    if (def.projectileSpeed === 0) {
      swordTrail.spawnSlash(player.x, player.y, 0, def.range, Math.PI * 2, def.color, 0.28);
      particles.spawnBurst(player.x, player.y, def.color, 16, 0, Math.PI * 2, 100, 280, true);

      const count = grid.queryRadius(player.x, player.y, def.range);
      for (let i = 0; i < count; i++) {
        const enemy = enemyAI.pool[grid.queryResult[i]];
        if (!enemy.active) continue;
        if (
          Collision.checkCircleCircle(player.x, player.y, def.range, enemy.x, enemy.y, enemy.def.radius)
        ) {
          const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
          this.damageEnemy(
            enemy,
            damage,
            def.element,
            angle,
            stats,
            enemyAI,
            grid,
            particles,
            onEnemyKilled,
            onSynergyTriggered
          );
        }
      }
      return;
    }

    // Find nearest enemy target
    let targetAngle = player.facingAngle;
    let minDistSq = def.range * def.range;

    for (let i = 0; i < enemyAI.maxEnemies; i++) {
      const e = enemyAI.pool[i];
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        targetAngle = Math.atan2(dy, dx);
      }
    }

    const spreadStep = 0.18;
    for (let c = 0; c < totalCount; c++) {
      const offset = (c - (totalCount - 1) * 0.5) * spreadStep;
      const angle = targetAngle + offset;
      this.spawnProjectile(
        player.x,
        player.y,
        Math.cos(angle) * def.projectileSpeed,
        Math.sin(angle) * def.projectileSpeed,
        damage,
        def.element,
        def.color,
        def.range / def.projectileSpeed,
        star >= 2 ? 2 : 1
      );
    }
  }

  private spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    element: ElementType,
    color: number,
    life: number,
    pierce: number
  ): void {
    for (let i = 0; i < this.maxProjectiles; i++) {
      const p = this.projectiles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.radius = 10;
      p.damage = damage;
      p.element = element;
      p.color = color;
      p.life = life;
      p.pierce = pierce;
      return;
    }
  }

  private damageEnemy(
    enemy: EnemyInstance,
    damage: number,
    element: ElementType,
    hitAngle: number,
    stats: PlayerStats,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    particles: InkParticlePool,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onSynergyTriggered: (rule: SynergyRule) => void
  ): void {
    enemy.hp -= damage;
    enemy.hitFlashTimer = 0.1;

    // Slight knockback
    if (!enemy.def.isBoss) {
      enemy.x += Math.cos(hitAngle) * 12;
      enemy.y += Math.sin(hitAngle) * 12;
    }

    // Spawn blood & ink drops
    particles.spawnBurst(enemy.x, enemy.y, 0xb81d13, 6, hitAngle, Math.PI * 0.55, 80, 260, true);
    particles.spawnBurst(enemy.x, enemy.y, 0x1a1817, 4, hitAngle, Math.PI * 0.7, 60, 200, true);

    SynergyResolver.applyElementAndCheckSynergy(
      enemy,
      element,
      damage,
      stats.synergyDamageMultiplier,
      enemyAI,
      grid,
      particles,
      onSynergyTriggered,
      onEnemyKilled
    );

    if (enemy.active && enemy.hp <= 0) {
      enemy.active = false;
      particles.spawnBurst(enemy.x, enemy.y, 0xb81d13, 16, hitAngle, Math.PI, 100, 340, true);
      onEnemyKilled(enemy);
    }
  }
}
