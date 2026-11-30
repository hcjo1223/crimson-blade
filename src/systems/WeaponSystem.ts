import {
  AUXILIARY_SKILLS,
  AuxiliarySkillDef,
  ElementType,
  MartialFxKind,
  PRIMARY_WEAPONS,
} from '@/data/martialArts';
import { Collision } from '@/core/Collision';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { PlayerController } from './PlayerController';
import { EnemyAI, EnemyInstance } from './EnemyAI';
import { SynergyBurstEvent, SynergyResolver } from './SynergyResolver';

/** id → def lookup built once at module load (avoids a per-frame `.find()` closure) */
const AUX_SKILL_BY_ID: Record<string, AuxiliarySkillDef> = {};
for (let i = 0; i < AUXILIARY_SKILLS.length; i++) {
  AUX_SKILL_BY_ID[AUXILIARY_SKILLS[i].id] = AUXILIARY_SKILLS[i];
}

export interface EquippedSkillSlot {
  skillId: string;
  star: 1 | 2 | 3;
  count: number;
}

export interface CombatStatModifiers {
  attackMultiplier: number;
  attackSpeedMultiplier: number;
  moveSpeedMultiplier: number;
  maxHpBonus: number;
  dashCooldownMultiplier: number;
  synergyDamageMultiplier: number;
  critChance: number;
  vampirism: number;
}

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
  accentColor: number;
  fx: MartialFxKind;
  star: 1 | 2 | 3;
  /** Seconds since spawn (drives spin / flicker in MartialArtFX) */
  age: number;
  /** Random 0..1 per projectile so identical bolts don't flicker in lockstep */
  seed: number;
  life: number;
  pierce: number;
}

export interface SlashVisualEvent {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arcAngle: number;
  color: number;
  duration: number;
}

export interface HitVisualEvent {
  x: number;
  y: number;
  angle: number;
  isCrit: boolean;
  isKill: boolean;
  element: ElementType;
}

/** Fired once per auxiliary martial art cast (AoE bloom or projectile muzzle flash). */
export interface SkillCastVisualEvent {
  fx: MartialFxKind;
  x: number;
  y: number;
  angle: number;
  radius: number;
  star: 1 | 2 | 3;
  color: number;
  accentColor: number;
  /** true when the skill is a self-centred AoE burst (projectileSpeed === 0) */
  isBurst: boolean;
}

/**
 * Pure TypeScript Weapon & Auxiliary Martial Arts System.
 * Zero PixiJS/React imports (respects strict architecture boundaries).
 * Handles:
 * - Primary weapon manual attacks
 * - Just Dodge 120px counter sword wave
 * - Overdrive (심법 개방) rotating sword aura (회전 검강)
 * - Up to 3 Auxiliary Martial Art slots with ★1/★2/★3 Evolution gimmicks
 * - ENM_SHIELD frontal 120-degree 70% projectile damage reduction
 */
export class WeaponSystem {
  private primaryCooldown = 0;
  private overdriveAuraTimer = 0;
  private readonly auxCooldowns: Map<string, number> = new Map();
  public readonly projectiles: ProjectileInstance[] = [];
  public readonly maxProjectiles = 180;

  // Reused visual event payloads (Zero-GC: handlers must not retain these references)
  private readonly hitEvent: HitVisualEvent = {
    x: 0,
    y: 0,
    angle: 0,
    isCrit: false,
    isKill: false,
    element: 'NONE',
  };
  private readonly castEvent: SkillCastVisualEvent = {
    fx: 'FIREBALL',
    x: 0,
    y: 0,
    angle: 0,
    radius: 0,
    star: 1,
    color: 0,
    accentColor: 0,
    isBurst: false,
  };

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
        accentColor: 0xfff5e4,
        fx: 'FIREBALL',
        star: 1,
        age: 0,
        seed: 0,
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
    equippedSkills: EquippedSkillSlot[],
    stats: CombatStatModifiers,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    onSlashVisual: (ev: SlashVisualEvent) => void,
    onHitVisual: (ev: HitVisualEvent) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onHeavyHitStop: (duration: number) => void,
    onSynergyTriggered: (ev: SynergyBurstEvent) => void,
    onSkillCast: (ev: SkillCastVisualEvent) => void
  ): void {
    if (this.primaryCooldown > 0) {
      this.primaryCooldown -= dt;
    }

    // 0. Just Dodge 120px Counter Sword Wave (반격 검기 방출 + 0.04s 히트스톱)
    if (player.pendingCounterSlash) {
      player.pendingCounterSlash = false;
      const counterRadius = 120;
      const counterDmg = Math.round(85 * stats.attackMultiplier);

      onSlashVisual({
        x: player.x,
        y: player.y,
        angle: player.facingAngle,
        radius: counterRadius,
        arcAngle: Math.PI * 2,
        color: 0xd97724,
        duration: 0.28,
      });
      onHeavyHitStop(0.04);

      const count = grid.queryRadius(player.x, player.y, counterRadius + 30);
      for (let i = 0; i < count; i++) {
        const enemy = enemyAI.pool[grid.queryResult[i]];
        if (!enemy.active) continue;
        if (
          Collision.checkCircleCircle(
            player.x,
            player.y,
            counterRadius,
            enemy.x,
            enemy.y,
            enemy.def.radius
          )
        ) {
          const hitAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
          this.damageEnemy(
            enemy,
            counterDmg,
            'NONE',
            hitAngle,
            true,
            false,
            player,
            stats,
            enemyAI,
            grid,
            onHitVisual,
            onEnemyKilled,
            onSynergyTriggered
          );
        }
      }
    }

    // 0.5 Overdrive (심법 개방) Rotating Sword Aura (회전 검강)
    if (player.overdriveRemaining > 0) {
      this.overdriveAuraTimer -= dt;
      if (this.overdriveAuraTimer <= 0) {
        this.overdriveAuraTimer = 0.22;
        const auraRadius = 135;
        const auraDmg = Math.round(36 * stats.attackMultiplier);

        onSlashVisual({
          x: player.x,
          y: player.y,
          angle: player.overdriveBladeAngle,
          radius: auraRadius,
          arcAngle: Math.PI * 1.4,
          color: 0xd97724,
          duration: 0.18,
        });

        const count = grid.queryRadius(player.x, player.y, auraRadius + 25);
        for (let i = 0; i < count; i++) {
          const enemy = enemyAI.pool[grid.queryResult[i]];
          if (!enemy.active) continue;
          if (
            Collision.checkCircleCircle(
              player.x,
              player.y,
              auraRadius,
              enemy.x,
              enemy.y,
              enemy.def.radius
            )
          ) {
            const hitAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
            this.damageEnemy(
              enemy,
              auraDmg,
              'NONE',
              hitAngle,
              false,
              false,
              player,
              stats,
              enemyAI,
              grid,
              onHitVisual,
              onEnemyKilled,
              onSynergyTriggered
            );
          }
        }
      }
    }

    // 1. Primary Weapon Slash (Auto-Slash toward the facing direction OR Manual Left-Click)
    // Auto-slash never turns the swordsman: it only fires when an enemy is in range inside the
    // forward cone (at least ±45°, wider for wide-arc weapons), so you aim by facing/moving.
    const weapon = PRIMARY_WEAPONS[primaryWeaponId] || PRIMARY_WEAPONS.crimson_sword;
    let shouldAttack = player.isMouseDown;
    if (!shouldAttack && player.autoAttackEnabled && this.primaryCooldown <= 0) {
      const reach = weapon.range + 35;
      const cosHalfCone = Math.cos(Math.max(weapon.arcAngle * 0.5, Math.PI / 4));
      const fx = Math.cos(player.facingAngle);
      const fy = Math.sin(player.facingAngle);
      const checkCount = grid.queryRadius(player.x, player.y, reach);
      for (let c = 0; c < checkCount; c++) {
        const e = enemyAI.pool[grid.queryResult[c]];
        if (!e.active) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if ((dx * fx + dy * fy) / (dist || 1) >= cosHalfCone) {
          shouldAttack = true;
          break;
        }
      }
    }

    if (shouldAttack && this.primaryCooldown <= 0) {
      this.primaryCooldown = weapon.cooldown / stats.attackSpeedMultiplier;

      onSlashVisual({
        x: player.x,
        y: player.y,
        angle: player.facingAngle,
        radius: weapon.range,
        arcAngle: weapon.arcAngle,
        color: weapon.color,
        duration: 0.22,
      });

      const count = grid.queryRadius(player.x, player.y, weapon.range + 45);
      let hitCrit = false;

      for (let i = 0; i < count; i++) {
        const idx = grid.queryResult[i];
        const enemy = enemyAI.pool[idx];
        if (!enemy.active) continue;

        const hit = Collision.checkSectorCircle(
          player.x,
          player.y,
          weapon.range,
          player.facingAngle,
          weapon.arcAngle,
          enemy.x,
          enemy.y,
          enemy.def.radius
        );

        if (hit) {
          const isCrit = Math.random() < stats.critChance;
          if (isCrit) hitCrit = true;

          const dmg = Math.round(
            weapon.damage * stats.attackMultiplier * (isCrit ? 1.75 : 1.0)
          );

          this.damageEnemy(
            enemy,
            dmg,
            'NONE',
            player.facingAngle,
            isCrit,
            false,
            player,
            stats,
            enemyAI,
            grid,
            onHitVisual,
            onEnemyKilled,
            onSynergyTriggered
          );
        }
      }

      if (hitCrit) {
        onHeavyHitStop(0.03);
      }
    }

    // 2. Automatic Auxiliary Martial Arts (Max 3 slots, ★1 / ★2 / ★3 Evolution)
    for (let s = 0; s < equippedSkills.length; s++) {
      const eq = equippedSkills[s];
      const def = AUX_SKILL_BY_ID[eq.skillId];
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
          onSkillCast,
          onHitVisual,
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

      p.age += dt;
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
            false,
            true,
            player,
            stats,
            enemyAI,
            grid,
            onHitVisual,
            onEnemyKilled,
            onSynergyTriggered
          );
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
    stats: CombatStatModifiers,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    onSkillCast: (ev: SkillCastVisualEvent) => void,
    onHitVisual: (ev: HitVisualEvent) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onSynergyTriggered: (ev: SynergyBurstEvent) => void
  ): void {
    const starDmgMult = star === 3 ? 2.25 : star === 2 ? 1.45 : 1.0;
    const starRangeMult = star === 3 ? 1.38 : star === 2 ? 1.15 : 1.0;
    const damage = Math.round(def.damage * stats.attackMultiplier * starDmgMult);
    const effectiveRange = def.range * starRangeMult;

    // Self-centered AoE burst skills (projectileSpeed === 0)
    const cast = this.castEvent;
    cast.fx = def.fx;
    cast.x = player.x;
    cast.y = player.y;
    cast.star = star;
    cast.color = def.color;
    cast.accentColor = def.accentColor;

    if (def.projectileSpeed === 0) {
      cast.angle = player.facingAngle;
      cast.radius = effectiveRange;
      cast.isBurst = true;
      onSkillCast(cast);

      const count = grid.queryRadius(player.x, player.y, effectiveRange);
      for (let i = 0; i < count; i++) {
        const enemy = enemyAI.pool[grid.queryResult[i]];
        if (!enemy.active) continue;
        if (
          Collision.checkCircleCircle(
            player.x,
            player.y,
            effectiveRange,
            enemy.x,
            enemy.y,
            enemy.def.radius
          )
        ) {
          const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
          this.damageEnemy(
            enemy,
            damage,
            def.element,
            angle,
            false,
            false,
            player,
            stats,
            enemyAI,
            grid,
            onHitVisual,
            onEnemyKilled,
            onSynergyTriggered
          );
        }
      }
      return;
    }

    // Find nearest enemy target
    let targetAngle = player.facingAngle;
    let minDistSq = effectiveRange * effectiveRange;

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

    // ★3 Evolution unlocks extra projectiles & high pierce
    const totalCount = def.count + (star === 3 ? 3 : star === 2 ? 1 : 0);
    const pierceCount = star === 3 ? 4 : star === 2 ? 2 : 1;
    const radius = star === 3 ? 13 : 10;

    cast.angle = targetAngle;
    cast.radius = radius;
    cast.isBurst = false;
    onSkillCast(cast);

    const spreadStep = 0.18;
    for (let c = 0; c < totalCount; c++) {
      const offset = (c - (totalCount - 1) * 0.5) * spreadStep;
      const angle = targetAngle + offset;
      this.spawnProjectile(
        player.x,
        player.y,
        Math.cos(angle) * def.projectileSpeed,
        Math.sin(angle) * def.projectileSpeed,
        radius,
        damage,
        def,
        star,
        effectiveRange / def.projectileSpeed,
        pierceCount
      );
    }
  }

  private spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    damage: number,
    def: AuxiliarySkillDef,
    star: 1 | 2 | 3,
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
      p.radius = radius;
      p.damage = damage;
      p.element = def.element;
      p.color = def.color;
      p.accentColor = def.accentColor;
      p.fx = def.fx;
      p.star = star;
      p.age = 0;
      p.seed = Math.random();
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
    isCrit: boolean,
    isProjectile: boolean,
    player: PlayerController,
    stats: CombatStatModifiers,
    enemyAI: EnemyAI,
    grid: SpatialHashGrid,
    onHitVisual: (ev: HitVisualEvent) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onSynergyTriggered: (ev: SynergyBurstEvent) => void
  ): void {
    let finalDamage = damage;

    // ENM_SHIELD (철갑 역졸): Frontal 120-degree projectile damage reduced by 70%
    if (isProjectile && enemy.def.frontShieldReduction) {
      const incomingToEnemyFacing = Math.abs(
        Collision.normalizeAngle(hitAngle + Math.PI - enemy.facingAngle)
      );
      if (incomingToEnemyFacing <= Math.PI / 3) {
        finalDamage = Math.max(1, Math.round(damage * (1 - enemy.def.frontShieldReduction)));
      }
    }

    enemy.hp -= finalDamage;
    enemy.hitFlashTimer = 0.1;
    player.addQi(1.4);

    if (!enemy.def.isBoss) {
      enemy.x += Math.cos(hitAngle) * 11;
      enemy.y += Math.sin(hitAngle) * 11;
    }

    SynergyResolver.applyElementAndCheckSynergy(
      enemy,
      element,
      hitAngle,
      finalDamage,
      stats.synergyDamageMultiplier,
      enemyAI,
      grid,
      onSynergyTriggered,
      onEnemyKilled
    );

    const killed = enemy.active && enemy.hp <= 0;
    if (killed) {
      enemy.active = false;
      player.addQi(3.5);
      onEnemyKilled(enemy);
    }

    const hit = this.hitEvent;
    hit.x = enemy.x;
    hit.y = enemy.y;
    hit.angle = hitAngle;
    hit.isCrit = isCrit;
    hit.isKill = killed;
    hit.element = element;
    onHitVisual(hit);
  }
}
