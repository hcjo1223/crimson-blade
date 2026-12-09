import { ENEMY_DEFS, EnemyArchetypeId, EnemyDef } from '@/data/enemies';
import { COMBAT_RULES, HIT_FEEL_RULES, PARRY_TIMING_RULES } from '@/data/martialArts';
import { ELITE_AFFIXES, ELITE_BITS, ELITE_RULES } from '@/data/eliteAffixes';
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
  facingAngle: number;
  state: EnemyState;
  stateTimer: number;
  attackAngle: number;
  dashTargetX: number;
  dashTargetY: number;
  statusEffect: 'NONE' | 'BURN' | 'CHILL';
  statusTimer: number;
  burnTickTimer: number;
  stunTimer: number;
  /** 속박: can't move (still attacks) while > 0 */
  rootTimer: number;
  hitFlashTimer: number;
  patternCounter: number;
  /** Knockback slide velocity (px/s), decays every frame (HIT_FEEL_RULES.knockbackDecay). */
  knockVx: number;
  knockVy: number;
  /** 경직: no movement and attack timers pause while > 0 (short, from melee hits). */
  staggerTimer: number;
  /** 혼전의 밤 삼파전 진영 태그: 0=일반, 1=구파일방(금), 2=혈천교(주홍). 서로 적대! */
  factionTag: 0 | 1 | 2;
  /** Cooldown between faction-vs-faction skirmish hits (Zero-GC). */
  skirmishCd: number;
  /** True when spawned as a hostile faction elite assassin ambush. */
  isEliteAmbush: boolean;
  /** Accent ring color for elite ambushers. */
  ambushColor: number;
  /** Extra coins dropped on death (e.g., elite ambushers). */
  bonusCoins: number;
  /** Boss 2nd-phase awakening flag (triggers dramatic burst once at HP <= 50%). */
  phase2Triggered: boolean;
  /** 화풍연환 lock (s): while > 0 this enemy neither detonates nor takes another 화풍연환 blast. */
  synergyLockTimer: number;
  /** 정예 사도 접두사: one bit per affix (ELITE_BITS), 0 for a regular enemy. */
  affixMask: number;
  /** 혈흔: time until the next blood pool. */
  affixTimer: number;
}

export interface EnemyProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: number;
  life: number;
  /** True after being deflected back at enemies by a Parry (흘리기·패링). */
  reflected: boolean;
}

export interface BloodHazardZone {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  damage: number;
  delayRemaining: number; // Explodes when delayRemaining reaches 0, or persists if isPool
  activeRemaining: number;
  isLingeringPool: boolean;
}

/**
 * 4-stage State Machine Enemy AI (CHASE -> TELEGRAPH -> EXECUTE -> RECOVER)
 * Supports 6 Sect Enemy Archetypes + 4 Bosses with zero-allocation object pools.
 */
export class EnemyAI {
  public readonly pool: EnemyInstance[] = [];
  public readonly maxEnemies: number;
  public activeCount = 0;

  public readonly enemyProjectiles: EnemyProjectile[] = [];
  public readonly maxEnemyProjectiles = 180;

  public readonly hazardZones: BloodHazardZone[] = [];
  public readonly maxHazards = 48;

  // Boss Phase 2 rotating cross laser state (혈해검진 crimson / 천검진 gold)
  public bossLaserActive = false;
  public bossLaserX = 0;
  public bossLaserY = 0;
  public bossLaserAngle = 0;
  public bossLaserColor = 0xb81d13;
  private bossLaserTickTimer = 0;

  // Wave-level modifiers driven by tavern envoy pacts & curses (Zero-GC scalar fields)
  public enemyAtkMult = 1.0;
  public enemySpeedMult = 1.0;
  public spawnHpMult = 1.0;
  public statusDecayRate = 1.0;
  /** Player attack multiplier forwarded from host for reflected projectile damage scaling. */
  public playerAtkMult = 1.0;
  /** True when an enemy attack or projectile is inside the golden parry timing cue near the hero. */
  public parryHintActive = false;
  /**
   * Pool slot spawn() must never hand out (the current boss's), or -1. Keeps the boss slot from being
   * reused by a reinforcement in the frame the boss dies — the HUD and the death clip still read it.
   */
  public reservedSlot = -1;
  /** 한기 (FROST_AURA): hero move-speed multiplier this frame (1 outside every aura). */
  public playerSlowMult = 1.0;
  /** The chapter's HP multiplier (WaveSpawner sets it), for 분열 children. */
  public waveHpMult = 1.0;

  constructor(maxEnemies = 256) {
    this.maxEnemies = maxEnemies;
    const defaultDef = ENEMY_DEFS.ENM_THUG;
    for (let i = 0; i < maxEnemies; i++) {
      this.pool.push({
        active: false,
        index: i,
        def: defaultDef,
        x: 0,
        y: 0,
        hp: 100,
        maxHp: 100,
        facingAngle: 0,
        state: 'CHASE',
        stateTimer: 0,
        attackAngle: 0,
        dashTargetX: 0,
        dashTargetY: 0,
        statusEffect: 'NONE',
        statusTimer: 0,
        burnTickTimer: 0,
        stunTimer: 0,
        rootTimer: 0,
        hitFlashTimer: 0,
        patternCounter: 0,
        knockVx: 0,
        knockVy: 0,
        staggerTimer: 0,
        factionTag: 0,
        skirmishCd: 0,
        isEliteAmbush: false,
        ambushColor: 0,
        bonusCoins: 0,
        phase2Triggered: false,
        synergyLockTimer: 0,
        affixMask: 0,
        affixTimer: 0,
      });
    }

    for (let i = 0; i < this.maxEnemyProjectiles; i++) {
      this.enemyProjectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 7,
        damage: 14,
        color: 0xb81d13,
        life: 0,
        reflected: false,
      });
    }

    for (let i = 0; i < this.maxHazards; i++) {
      this.hazardZones.push({
        active: false,
        x: 0,
        y: 0,
        radius: 65,
        damage: 25,
        delayRemaining: 1.2,
        activeRemaining: 0.25,
        isLingeringPool: false,
      });
    }
  }

  public clearAll(): void {
    for (let i = 0; i < this.maxEnemies; i++) {
      this.pool[i].active = false;
    }
    for (let i = 0; i < this.maxEnemyProjectiles; i++) {
      this.enemyProjectiles[i].active = false;
    }
    for (let i = 0; i < this.maxHazards; i++) {
      this.hazardZones[i].active = false;
    }
    this.bossLaserActive = false;
    this.activeCount = 0;
    this.playerSlowMult = 1.0;
  }

  /** Living elites (bounded by ELITE_RULES.maxAlive when rolling new ones). */
  public countElites(): number {
    let n = 0;
    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (e.active && e.affixMask !== 0) n++;
    }
    return n;
  }

  /** Turns a freshly spawned regular enemy into an elite carrying `mask` (HP, coins; the rest acts per frame). */
  public makeElite(e: EnemyInstance, mask: number): void {
    let hpMult: number = ELITE_RULES.eliteHpMult;
    let coins: number = ELITE_RULES.eliteCoinBonus;
    for (let k = 0; k < ELITE_AFFIXES.length; k++) {
      const a = ELITE_AFFIXES[k];
      if ((mask & a.bit) === 0) continue;
      hpMult *= a.hpMult;
      coins += a.coinBonus;
    }
    e.affixMask = mask;
    e.affixTimer = ELITE_RULES.bloodTrailInterval;
    e.maxHp = Math.round(e.maxHp * hpMult);
    e.hp = e.maxHp;
    e.bonusCoins += coins;
  }

  /**
   * An elite fell (called from the host's kill handler, whatever killed it): 원한 scatters a parryable ring of
   * shots, 분열 splits into two thugs.
   */
  public triggerEliteDeath(mask: number, x: number, y: number): void {
    if (mask & ELITE_BITS.DEATH_RING) {
      const n = ELITE_RULES.deathRingCount;
      const a0 = Math.random() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / n) * Math.PI * 2;
        this.spawnEnemyProjectile(
          x,
          y,
          Math.cos(a) * ELITE_RULES.deathRingSpeed,
          Math.sin(a) * ELITE_RULES.deathRingSpeed,
          ELITE_RULES.deathRingRadius,
          ELITE_RULES.deathRingDamage,
          ELITE_RULES.deathRingColor,
          ELITE_RULES.deathRingLife
        );
      }
    }
    if (mask & ELITE_BITS.SPLITTER) {
      const n = ELITE_RULES.splitterCount;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + 0.4;
        const child = this.spawn(
          ELITE_RULES.splitterId,
          x + Math.cos(a) * 18,
          y + Math.sin(a) * 18,
          this.waveHpMult * ELITE_RULES.splitterHpRatio
        );
        if (child) {
          child.knockVx = Math.cos(a) * 220;
          child.knockVy = Math.sin(a) * 220;
          child.stunTimer = 0.35;
        }
      }
    }
  }

  public spawn(
    enemyId: EnemyArchetypeId,
    x: number,
    y: number,
    hpMultiplier = 1.0,
    factionTag: 0 | 1 | 2 = 0,
    isEliteAmbush = false,
    ambushColor = 0,
    bonusCoins = 0
  ): EnemyInstance | null {
    const def = ENEMY_DEFS[enemyId] || ENEMY_DEFS.ENM_THUG;
    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (e.active || i === this.reservedSlot) continue;

      e.active = true;
      e.def = def;
      e.x = x;
      e.y = y;
      e.maxHp = Math.round(def.maxHp * hpMultiplier * this.spawnHpMult);
      e.hp = e.maxHp;
      e.facingAngle = 0;
      e.state = 'CHASE';
      e.stateTimer = 0;
      e.attackAngle = 0;
      e.statusEffect = 'NONE';
      e.statusTimer = 0;
      e.burnTickTimer = 0;
      e.stunTimer = 0;
      e.rootTimer = 0;
      e.hitFlashTimer = 0;
      e.patternCounter = 0;
      e.knockVx = 0;
      e.knockVy = 0;
      e.staggerTimer = 0;
      e.factionTag = factionTag;
      e.skirmishCd = 0;
      e.isEliteAmbush = isEliteAmbush;
      e.ambushColor = ambushColor;
      e.bonusCoins = bonusCoins;
      e.phase2Triggered = false;
      e.synergyLockTimer = 0;
      e.affixMask = 0;
      e.affixTimer = 0;
      this.activeCount++;
      return e;
    }
    return null;
  }

  public spawnEnemyProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    damage: number,
    color: number,
    life: number
  ): void {
    for (let i = 0; i < this.maxEnemyProjectiles; i++) {
      const p = this.enemyProjectiles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.radius = radius;
      p.damage = damage;
      p.color = color;
      p.life = life;
      p.reflected = false;
      return;
    }
  }

  /**
   * Reflects all enemy projectiles within parryReflectRadius back toward enemies at high speed,
   * and posture-breaks nearby attacking enemies (Zero-GC). Returns count of reflected projectiles.
   */
  public reflectNearbyProjectiles(player: PlayerController): number {
    const rSq = PARRY_TIMING_RULES.parryReflectRadius * PARRY_TIMING_RULES.parryReflectRadius;
    let reflected = 0;

    for (let i = 0; i < this.maxEnemyProjectiles; i++) {
      const p = this.enemyProjectiles[i];
      if (!p.active || p.reflected) continue;
      const dx = p.x - player.x;
      const dy = p.y - player.y;
      if (dx * dx + dy * dy > rSq) continue;

      p.reflected = true;
      reflected++;
      const spd = Math.max(320, Math.hypot(p.vx, p.vy)) * PARRY_TIMING_RULES.parryReflectSpeedMult;

      // Aim reflected projectile at the nearest active enemy within 560px (else exact reverse)
      let bestTarget: EnemyInstance | null = null;
      let bestD2 = 560 * 560;
      for (let eIdx = 0; eIdx < this.maxEnemies; eIdx++) {
        const e = this.pool[eIdx];
        if (!e.active) continue;
        const ex = e.x - p.x;
        const ey = e.y - p.y;
        const d2 = ex * ex + ey * ey;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestTarget = e;
        }
      }

      if (bestTarget && bestD2 > 1) {
        const dist = Math.sqrt(bestD2);
        p.vx = ((bestTarget.x - p.x) / dist) * spd;
        p.vy = ((bestTarget.y - p.y) / dist) * spd;
      } else {
        const curSpd = Math.hypot(p.vx, p.vy) || 1;
        p.vx = (-p.vx / curSpd) * spd;
        p.vy = (-p.vy / curSpd) * spd;
      }

      p.damage = Math.max(
        PARRY_TIMING_RULES.parryReflectMinDamage,
        Math.round(p.damage * PARRY_TIMING_RULES.parryReflectDamageMult * this.playerAtkMult)
      );
      p.color = 0xffd54f;
      p.radius = Math.min(14, p.radius + 3);
      p.life = 1.8;
    }

    // Posture-break & physically bounce back nearby melee/telegraphing/executing attackers
    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (!e.active) continue;
      if (e.state !== 'TELEGRAPH' && e.state !== 'EXECUTE') continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const parryR = Math.max(
        PARRY_TIMING_RULES.parryCounterRadius,
        e.def.meleeArc ? e.def.attackRange + PARRY_TIMING_RULES.parryMeleeTriggerGrace : 0
      );
      if (dx * dx + dy * dy > parryR * parryR) continue;
      const stun = e.def.isBoss
        ? PARRY_TIMING_RULES.parryCounterPostureStunSec * COMBAT_RULES.bossCcMultiplier
        : PARRY_TIMING_RULES.parryCounterPostureStunSec;
      e.stunTimer = Math.max(e.stunTimer, stun);
      e.hitFlashTimer = 0.2;
      const d = Math.hypot(dx, dy) || 1;
      const bounce = e.def.isBoss ? 85 : 260;
      e.knockVx = (dx / d) * bounce;
      e.knockVy = (dy / d) * bounce;
      // Bosses recover too: staying in TELEGRAPH/EXECUTE let a parry chain stun-lock them indefinitely.
      e.state = 'RECOVER';
      e.stateTimer = Math.max(0.55, e.def.recoverTime);
    }

    return reflected;
  }

  public spawnHazardZone(
    x: number,
    y: number,
    radius: number,
    damage: number,
    delay: number,
    activeDuration: number,
    isLingeringPool: boolean
  ): void {
    for (let i = 0; i < this.maxHazards; i++) {
      const h = this.hazardZones[i];
      if (h.active) continue;
      h.active = true;
      h.x = x;
      h.y = y;
      h.radius = radius;
      h.damage = damage;
      h.delayRemaining = delay;
      h.activeRemaining = activeDuration;
      h.isLingeringPool = isLingeringPool;
      return;
    }
  }

  public update(
    dt: number,
    player: PlayerController,
    grid: SpatialHashGrid,
    onJustDodge: (reflectedCount: number) => void,
    onPlayerHit: (damage: number) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onBomberExplode: (x: number, y: number, radius: number) => void,
    onBossPhase2?: (boss: EnemyInstance) => void
  ): void {
    grid.clear();
    this.activeCount = 0;
    this.bossLaserActive = false;
    this.parryHintActive = false;
    this.playerSlowMult = 1.0;

    const projHintRSq = 135 * 135;
    const projParryRSq = PARRY_TIMING_RULES.parryProjTriggerRadius * PARRY_TIMING_RULES.parryProjTriggerRadius;
    let canProactiveParry = false;

    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (!e.active) continue;
      this.activeCount++;
      grid.insert(i, e.x, e.y);

      // Golden parry cue & proactive melee/dash parry detection.
      // A stunned / staggered enemy is frozen mid-state and can't actually strike, so it never counts —
      // otherwise a posture-broken boss stuck in TELEGRAPH/EXECUTE could be parried forever (stun-lock).
      if (
        e.stunTimer <= 0 &&
        e.staggerTimer <= 0 &&
        ((e.state === 'TELEGRAPH' && e.stateTimer <= PARRY_TIMING_RULES.parryTelegraphFlashSec) ||
          e.state === 'EXECUTE')
      ) {
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const maxR = e.def.meleeArc
          ? e.def.attackRange + PARRY_TIMING_RULES.parryMeleeTriggerGrace
          : Math.min(260, e.def.attackRange + 65);
        if (dx * dx + dy * dy <= maxR * maxR) {
          this.parryHintActive = true;
          canProactiveParry = true;
        }
      }
    }

    // Check nearby incoming enemy projectiles for parry hint & proactive parry
    for (let i = 0; i < this.maxEnemyProjectiles; i++) {
      const p = this.enemyProjectiles[i];
      if (!p.active || p.reflected) continue;
      const dx = p.x - player.x;
      const dy = p.y - player.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= projHintRSq) {
        this.parryHintActive = true;
        if (dSq <= projParryRSq) {
          canProactiveParry = true;
        }
      }
    }

    // Proactive Parry: pressing 경공·패링 inside the golden cue immediately deflects & counters!
    // Late parry: a dash right after a hit (PLAYER_FEEL_RULES.lateParryGraceSec) parries it too.
    if (player.justDodgeWindowRemaining > 0 && (canProactiveParry || player.lateParryRemaining > 0)) {
      const reflected = this.reflectNearbyProjectiles(player);
      if (player.triggerParrySuccess(reflected)) {
        onJustDodge(reflected);
      }
    }

    for (let i = 0; i < this.maxEnemies; i++) {
      const e = this.pool[i];
      if (!e.active) continue;

      if (e.hitFlashTimer > 0) e.hitFlashTimer -= dt;
      if (e.synergyLockTimer > 0) e.synergyLockTimer -= dt;

      // Boss Phase 2 Awakening check (triggers once at HP <= 50%)
      if (e.def.isBoss && !e.phase2Triggered && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
        e.phase2Triggered = true;
        onBossPhase2?.(e);
      }

      // Status effect tick (BURN DoT or CHILL slow)
      if (e.statusTimer > 0) {
        e.statusTimer -= dt * this.statusDecayRate;
        if (e.statusEffect === 'BURN') {
          e.burnTickTimer -= dt;
          if (e.burnTickTimer <= 0) {
            e.burnTickTimer = COMBAT_RULES.burnTickSec;
            e.hp -= e.def.isBoss
              ? Math.round(COMBAT_RULES.burnTickFlat * this.playerAtkMult)
              : Math.round(COMBAT_RULES.burnTickFlat * this.playerAtkMult + e.maxHp * COMBAT_RULES.burnTickMaxHpRatio);
            if (e.hp <= 0) {
              e.active = false;
              onEnemyKilled(e);
              continue;
            }
          }
        }
        if (e.statusTimer <= 0) {
          e.statusEffect = 'NONE';
        }
      }

      // Knockback slide (타격 밀림): exponential decay, keeps sliding even while stunned / staggered
      if (e.knockVx !== 0 || e.knockVy !== 0) {
        e.x += e.knockVx * dt;
        e.y += e.knockVy * dt;
        const decay = Math.exp(-HIT_FEEL_RULES.knockbackDecay * dt);
        e.knockVx *= decay;
        e.knockVy *= decay;
        if (e.knockVx * e.knockVx + e.knockVy * e.knockVy < 64) {
          e.knockVx = 0;
          e.knockVy = 0;
        }
      }

      // 경직 (hit stagger): frozen in place, attack timers paused
      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        continue;
      }

      // Stun check (from Ice-Thunder Shatter 빙뢰파쇄)
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        continue;
      }

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy);
      const angleToPlayer = Math.atan2(dy, dx);
      if (e.rootTimer > 0) e.rootTimer -= dt;
      const speedMod =
        (e.rootTimer > 0 ? 0 : e.statusEffect === 'CHILL' ? 0.55 : 1.0) *
        this.enemySpeedMult *
        (e.affixMask & ELITE_BITS.SWIFT ? ELITE_RULES.swiftSpeedMult : 1);

      if (e.affixMask !== 0) {
        // 한기: the hero wades through cold air near it
        if (e.affixMask & ELITE_BITS.FROST_AURA && dist <= ELITE_RULES.frostAuraRadius) {
          this.playerSlowMult = ELITE_RULES.frostAuraSlow;
        }
        // 혈흔: a lingering blood pool every few steps while it walks
        if (e.affixMask & ELITE_BITS.BLOOD_TRAIL && e.state === 'CHASE' && e.rootTimer <= 0) {
          e.affixTimer -= dt;
          if (e.affixTimer <= 0) {
            e.affixTimer = ELITE_RULES.bloodTrailInterval;
            this.spawnHazardZone(
              e.x,
              e.y + e.def.radius * 0.6,
              ELITE_RULES.bloodTrailRadius,
              ELITE_RULES.bloodTrailDamage,
              0,
              ELITE_RULES.bloodTrailLife,
              true
            );
          }
        }
      }

      // BOSS_BLOOD_LORD (혈해검진) & BOSS_SWORD_SAINT (금빛 천검진) Phase 2 rotating cross laser
      if (
        (e.def.id === 'BOSS_BLOOD_LORD' || e.def.id === 'BOSS_SWORD_SAINT') &&
        e.hp <= e.maxHp * 0.5
      ) {
        this.bossLaserActive = true;
        this.bossLaserX = e.x;
        this.bossLaserY = e.y;
        this.bossLaserColor = e.def.id === 'BOSS_SWORD_SAINT' ? 0xd99b26 : 0xb81d13;
        this.bossLaserAngle += dt * (e.def.id === 'BOSS_SWORD_SAINT' ? 1.05 : 0.85);
        this.bossLaserTickTimer -= dt;
        if (this.bossLaserTickTimer <= 0) {
          for (let arm = 0; arm < 4; arm++) {
            const armAngle = this.bossLaserAngle + arm * (Math.PI * 0.5);
            const endX = e.x + Math.cos(armAngle) * 520;
            const endY = e.y + Math.sin(armAngle) * 520;
            if (
              Collision.checkSegmentCircle(e.x, e.y, endX, endY, player.x, player.y, player.radius + 10)
            ) {
              this.bossLaserTickTimer = 0.45;
              this.resolvePlayerStrike(player, 22, onJustDodge, onPlayerHit, e.x, e.y);
              break;
            }
          }
        }
      }

      if (e.skirmishCd > 0) e.skirmishCd -= dt;

      switch (e.state) {
        case 'CHASE': {
          // 혼전의 밤 (3-way faction skirmish): 구파일방(1) vs 혈천교(2) fight each other when closer than hero!
          if (e.factionTag !== 0 && !e.def.isBoss && !e.def.isBomber) {
            const nearCount = grid.queryRadius(e.x, e.y, 260);
            let rival: EnemyInstance | null = null;
            let bestDistSq = dist * dist * 0.92;
            for (let q = 0; q < nearCount; q++) {
              const cand = this.pool[grid.queryResult[q]];
              if (!cand.active || cand.index === i || cand.factionTag === 0 || cand.factionTag === e.factionTag) {
                continue;
              }
              const rx = cand.x - e.x;
              const ry = cand.y - e.y;
              const dSq = rx * rx + ry * ry;
              if (dSq < bestDistSq) {
                bestDistSq = dSq;
                rival = cand;
              }
            }
            if (rival) {
              const rx = rival.x - e.x;
              const ry = rival.y - e.y;
              const rDist = Math.sqrt(bestDistSq);
              e.facingAngle = Math.atan2(ry, rx);
              const engageDist = Math.min(90, e.def.attackRange) + rival.def.radius;
              if (rDist <= engageDist) {
                if (e.skirmishCd <= 0) {
                  e.skirmishCd = 0.75;
                  rival.hp -= Math.round(e.def.damage * 1.15);
                  rival.hitFlashTimer = 0.12;
                  if (rDist > 0.01) {
                    rival.knockVx = (rx / rDist) * 140;
                    rival.knockVy = (ry / rDist) * 140;
                  }
                  if (rival.hp <= 0) {
                    rival.active = false;
                    onEnemyKilled(rival);
                  }
                }
              } else if (rDist > 0.001) {
                const moveSpeed = e.def.speed * speedMod;
                e.x += (rx / rDist) * moveSpeed * dt;
                e.y += (ry / rDist) * moveSpeed * dt;
              }
              break;
            }
          }

          e.facingAngle = angleToPlayer;

          // Ranged Archer / Mage keep safe distance if too close
          if ((e.def.isRangedArcher || e.def.isBloodMage) && dist < 150 && dist > 0.01) {
            const retreatSpeed = e.def.speed * 0.75 * speedMod;
            e.x -= (dx / dist) * retreatSpeed * dt;
            e.y -= (dy / dist) * retreatSpeed * dt;
          }

          if (dist <= e.def.attackRange + player.radius) {
            e.state = 'TELEGRAPH';
            e.stateTimer = e.def.telegraphTime;
            e.attackAngle = angleToPlayer;

            if (e.def.isBloodMage) {
              // Blood Mage places 1.2s delayed explosive blood circle under player
              e.dashTargetX = player.x;
              e.dashTargetY = player.y;
              this.spawnHazardZone(player.x, player.y, 75, e.def.damage, 1.2, 0.25, false);
            } else {
              const dashDist = e.def.dashSpeed
                ? e.def.attackRange * 1.15
                : e.def.meleeArc
                  ? e.def.attackRange + 14
                  : e.def.attackRange;
              e.dashTargetX = e.x + Math.cos(e.attackAngle) * dashDist;
              e.dashTargetY = e.y + Math.sin(e.attackAngle) * dashDist;
            }
          } else if (dist > 0.001) {
            const moveSpeed = e.def.speed * speedMod;
            e.x += (dx / dist) * moveSpeed * dt;
            e.y += (dy / dist) * moveSpeed * dt;
          }
          break;
        }

        case 'TELEGRAPH': {
          e.stateTimer -= dt;
          // BOSS_BLOOD_LORD Pull mechanic during telegraph on every 3rd pattern
          if (e.def.id === 'BOSS_BLOOD_LORD' && e.patternCounter % 3 === 2 && dist > 70 && dist < 380) {
            player.x -= (dx / dist) * 145 * dt;
            player.y -= (dy / dist) * 145 * dt;
          }

          if (e.stateTimer <= 0) {
            e.state = 'EXECUTE';
            e.stateTimer = e.def.executeTime;
            e.patternCounter++;
            this.executeAttackPattern(
              e,
              player,
              grid,
              onJustDodge,
              onPlayerHit,
              onEnemyKilled,
              onBomberExplode
            );
          }
          break;
        }

        case 'EXECUTE': {
          e.stateTimer -= dt;
          if (e.def.dashSpeed) {
            const dashMod = e.rootTimer > 0 ? 0 : 1;
            e.x += Math.cos(e.attackAngle) * e.def.dashSpeed * dashMod * dt;
            e.y += Math.sin(e.attackAngle) * e.def.dashSpeed * dashMod * dt;

            // BOSS_LEFT_GUARD leaves crimson hazard trail behind dash (흑풍쇄도)
            if (e.def.id === 'BOSS_LEFT_GUARD' && Math.random() < 0.35) {
              this.spawnHazardZone(e.x, e.y, 48, 16, 0, 2.5, true);
            }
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

      // Soft separation from nearby enemies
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

    // Update Enemy Projectiles (slowed by 50% during Player Overdrive 심법 개방!)
    const projTimeScale = player.overdriveRemaining > 0 ? 0.5 : 1.0;
    const projDt = dt * projTimeScale;

    for (let i = 0; i < this.maxEnemyProjectiles; i++) {
      const p = this.enemyProjectiles[i];
      if (!p.active) continue;

      const stepDt = p.reflected ? dt : projDt;
      p.life -= stepDt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;

      if (p.reflected) {
        // Reflected golden projectile shreds enemies & stuns on impact!
        const hitCount = grid.queryRadius(p.x, p.y, p.radius + 36);
        for (let k = 0; k < hitCount; k++) {
          const enemy = this.pool[grid.queryResult[k]];
          if (!enemy.active) continue;
          if (Collision.checkCircleCircle(p.x, p.y, p.radius + 4, enemy.x, enemy.y, enemy.def.radius)) {
            enemy.hp -= p.damage;
            enemy.hitFlashTimer = 0.14;
            const stun = enemy.def.isBoss
              ? PARRY_TIMING_RULES.parryReflectStunSec * COMBAT_RULES.bossCcMultiplier
              : PARRY_TIMING_RULES.parryReflectStunSec;
            enemy.stunTimer = Math.max(enemy.stunTimer, stun);
            const sp = Math.hypot(p.vx, p.vy) || 1;
            const kb = enemy.def.isBoss ? 70 : 210;
            enemy.knockVx = (p.vx / sp) * kb;
            enemy.knockVy = (p.vy / sp) * kb;
            p.active = false;
            if (enemy.hp <= 0) {
              enemy.active = false;
              onEnemyKilled(enemy);
            }
            break;
          }
        }
        continue;
      }

      if (Collision.checkCircleCircle(p.x, p.y, p.radius, player.x, player.y, player.radius)) {
        if (player.justDodgeWindowRemaining > 0) {
          // Direct projectile parry: keep it alive so reflectNearbyProjectiles turns it back!
          const reflected = this.reflectNearbyProjectiles(player);
          if (player.triggerParrySuccess(reflected)) {
            onJustDodge(reflected);
          }
        } else {
          p.active = false;
          this.resolvePlayerStrike(player, p.damage, onJustDodge, onPlayerHit, p.x - p.vx, p.y - p.vy);
        }
      }
    }

    // Update Blood Hazard Zones (혈마 주술사 혈진 & 좌호법 장판)
    for (let i = 0; i < this.maxHazards; i++) {
      const h = this.hazardZones[i];
      if (!h.active) continue;

      if (h.delayRemaining > 0) {
        h.delayRemaining -= dt;
        if (h.delayRemaining <= 0 && !h.isLingeringPool) {
          // Delayed blood circle detonates!
          if (Collision.checkCircleCircle(h.x, h.y, h.radius, player.x, player.y, player.radius)) {
            this.resolvePlayerStrike(player, h.damage, onJustDodge, onPlayerHit, h.x, h.y);
          }
        }
      } else {
        h.activeRemaining -= dt;
        if (h.isLingeringPool && Math.random() < dt * 3.0) {
          if (Collision.checkCircleCircle(h.x, h.y, h.radius, player.x, player.y, player.radius)) {
            this.resolvePlayerStrike(player, h.damage, onJustDodge, onPlayerHit);
          }
        }
        if (h.activeRemaining <= 0) {
          h.active = false;
        }
      }
    }
  }

  private executeAttackPattern(
    e: EnemyInstance,
    player: PlayerController,
    grid: SpatialHashGrid,
    onJustDodge: (reflectedCount: number) => void,
    onPlayerHit: (damage: number) => void,
    onEnemyKilled: (enemy: EnemyInstance) => void,
    onBomberExplode: (x: number, y: number, radius: number) => void
  ): void {
    // 1. ENM_ARCHER: Fan of 3 poison needles
    if (e.def.isRangedArcher) {
      const spread = 0.24;
      for (let k = -1; k <= 1; k++) {
        const a = e.attackAngle + k * spread;
        this.spawnEnemyProjectile(
          e.x,
          e.y,
          Math.cos(a) * 340,
          Math.sin(a) * 340,
          6,
          e.def.damage,
          0x3b7a57,
          2.2
        );
      }
      return;
    }

    // 2. ENM_MAGE: Delayed circle already spawned at TELEGRAPH start
    if (e.def.isBloodMage) {
      return;
    }

    // 3. ENM_BOMBER: Suicide explosion (damages player AND nearby enemies indiscriminately)
    if (e.def.isBomber) {
      const blastRadius = 110;
      e.active = false;
      onBomberExplode(e.x, e.y, blastRadius);

      if (Collision.checkCircleCircle(e.x, e.y, blastRadius, player.x, player.y, player.radius)) {
        this.resolvePlayerStrike(player, e.def.damage, onJustDodge, onPlayerHit, e.x, e.y);
      }

      const count = grid.queryRadius(e.x, e.y, blastRadius);
      for (let q = 0; q < count; q++) {
        const neighbor = this.pool[grid.queryResult[q]];
        if (!neighbor.active || neighbor.index === e.index) continue;
        if (
          Collision.checkCircleCircle(e.x, e.y, blastRadius, neighbor.x, neighbor.y, neighbor.def.radius)
        ) {
          neighbor.hp -= e.def.damage * 1.8;
          neighbor.hitFlashTimer = 0.15;
          if (neighbor.hp <= 0) {
            neighbor.active = false;
            onEnemyKilled(neighbor);
          }
        }
      }
      return;
    }

    // 4. BOSS_LEFT_GUARD: 3-burst crescent sword waves (혈월참) + HP <= 50% radial bullet ring
    if (e.def.id === 'BOSS_LEFT_GUARD') {
      for (let k = -1; k <= 1; k++) {
        const a = e.attackAngle + k * 0.28;
        this.spawnEnemyProjectile(
          e.x,
          e.y,
          Math.cos(a) * 410,
          Math.sin(a) * 410,
          11,
          e.def.damage,
          0xb81d13,
          2.4
        );
      }
      if (e.hp <= e.maxHp * 0.5) {
        const ringCount = 10;
        for (let r = 0; r < ringCount; r++) {
          const ra = (r / ringCount) * Math.PI * 2 + e.patternCounter * 0.3;
          this.spawnEnemyProjectile(
            e.x,
            e.y,
            Math.cos(ra) * 280,
            Math.sin(ra) * 280,
            8,
            20,
            0xe03226,
            2.8
          );
        }
      }
    }

    // 5. BOSS_BLOOD_LORD: Outer bullet rain with close-range safe zone (만천혈우)
    if (e.def.id === 'BOSS_BLOOD_LORD') {
      const petals = 14;
      for (let r = 0; r < petals; r++) {
        const ra = (r / petals) * Math.PI * 2 + e.patternCounter * 0.25;
        // Spawns outside 95px close-range safe zone!
        const spawnX = e.x + Math.cos(ra) * 105;
        const spawnY = e.y + Math.sin(ra) * 105;
        this.spawnEnemyProjectile(
          spawnX,
          spawnY,
          Math.cos(ra) * 320,
          Math.sin(ra) * 320,
          10,
          28,
          0xb81d13,
          2.6
        );
      }
    }

    // 6. BOSS_SWORD_SAINT (구파일방 검선): Golden sword-qi fan + 3 delayed heavenly judgment seals
    if (e.def.id === 'BOSS_SWORD_SAINT') {
      const count = 8;
      for (let r = 0; r < count; r++) {
        const ra = e.attackAngle + ((r - (count - 1) * 0.5) * 0.22);
        this.spawnEnemyProjectile(
          e.x,
          e.y,
          Math.cos(ra) * 390,
          Math.sin(ra) * 390,
          9,
          26,
          0xd99b26,
          2.5
        );
      }
      // Drop 2 delayed golden judgment circles around player
      this.spawnHazardZone(player.x, player.y, 72, 28, 1.05, 0.25, false);
      const offA = e.patternCounter * 1.4;
      this.spawnHazardZone(
        player.x + Math.cos(offA) * 115,
        player.y + Math.sin(offA) * 115,
        66,
        24,
        1.15,
        0.25,
        false
      );
    }

    // 7. BOSS_IMPERIAL_CHIEF (황실 금의위 총통): Fast violet execution daggers + phase-2 ambush ring
    if (e.def.id === 'BOSS_IMPERIAL_CHIEF') {
      for (let k = -2; k <= 2; k++) {
        const a = e.attackAngle + k * 0.19;
        this.spawnEnemyProjectile(
          e.x,
          e.y,
          Math.cos(a) * 470,
          Math.sin(a) * 470,
          8,
          26,
          0x6b3fa0,
          2.2
        );
      }
      if (e.hp <= e.maxHp * 0.5) {
        const blades = 12;
        for (let r = 0; r < blades; r++) {
          const ra = (r / blades) * Math.PI * 2 + e.patternCounter * 0.35;
          this.spawnEnemyProjectile(
            e.x,
            e.y,
            Math.cos(ra) * 350,
            Math.sin(ra) * 350,
            7,
            22,
            0x9b5de5,
            2.5
          );
        }
      }
    }

    // Standard melee cleave (sector fan) OR dash line check
    const hit = e.def.meleeArc
      ? Collision.checkSectorCircle(
          e.x,
          e.y,
          e.def.attackRange + 14,
          e.attackAngle,
          e.def.meleeArc,
          player.x,
          player.y,
          player.radius
        )
      : Collision.checkSegmentCircle(
          e.x,
          e.y,
          e.dashTargetX,
          e.dashTargetY,
          player.x,
          player.y,
          player.radius + e.def.radius * 0.85
        );
    if (hit) {
      this.resolvePlayerStrike(player, e.def.damage, onJustDodge, onPlayerHit, e.x, e.y);
    }
  }

  private resolvePlayerStrike(
    player: PlayerController,
    damage: number,
    onJustDodge: (reflectedCount: number) => void,
    onPlayerHit: (damage: number) => void,
    srcX = NaN,
    srcY = NaN
  ): void {
    const scaledDamage = Math.max(1, Math.round(damage * this.enemyAtkMult));
    const outcome = player.receiveAttack(scaledDamage, srcX, srcY);
    if (outcome === 'JUST_DODGE') {
      const reflected = this.reflectNearbyProjectiles(player);
      player.lastParryReflectedCount = reflected;
      onJustDodge(reflected);
    } else if (outcome === 'HIT') {
      onPlayerHit(scaledDamage);
    }
  }
}
