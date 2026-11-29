import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { TextureFactory } from '@/core/TextureFactory';
import type { ElementType, MartialFxKind, SynergyId } from '@/data/martialArts';
import type { EnemyArchetypeId } from '@/data/enemies';
import { EnemyAnimator } from './EnemyAnimator';

/** Read-only view of a pooled player projectile (structurally matches `ProjectileInstance`). */
export interface ProjectileRenderView {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: number;
  accentColor: number;
  fx: MartialFxKind;
  star: 1 | 2 | 3;
  age: number;
  seed: number;
}

/** Read-only view of an enemy for status-effect ambience (structurally matches `EnemyInstance`). */
export interface StatusRenderView {
  active: boolean;
  x: number;
  y: number;
  statusEffect: 'NONE' | 'BURN' | 'CHILL';
  stunTimer: number;
  def: { id: EnemyArchetypeId; radius: number; isBoss?: boolean };
}

// ── Particle textures ──
const TEX_GLOW = 0;
const TEX_LEAF = 1;
const TEX_SHARD = 2;
const TEX_SNOW = 3;
const TEX_PETAL = 4;
const TEX_INK = 5;

// ── Burst (area effect) kinds ──
const B_LOTUS = 0; // 홍련검화
const B_WHIRL = 1; // 회풍낙엽
const B_NOVA = 2; // 현빙진기
const B_MUZZLE = 3; // 투사체 발출 섬광
const B_FIRESTORM = 4; // 화풍연환
const B_SHATTER = 5; // 빙뢰파쇄
const B_THUNDERFIRE = 6; // 뇌화폭렬
const B_BLIZZARD = 7; // 빙풍한파

// Visual-only palette (not balance data)
const INK = 0x1a1817;
const PAPER_WHITE = 0xfff5e4;
const EMBER_GOLD = 0xffb347;
const FROST_WHITE = 0xdff1ff;
const THUNDER_WHITE = 0xf1e4ff;
const THUNDER_VIOLET = 0x9b5de5;
const STUN_GOLD = 0xffca3a;
const TAU = Math.PI * 2;

interface FxParticle {
  sprite: Sprite;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: number;
  gravity: number;
  spin: number;
  life: number;
  maxLife: number;
  scale0: number;
  scale1: number;
  alpha0: number;
  /** 0 = ballistic, 1 = orbit around (cx, cy) */
  mode: number;
  cx: number;
  cy: number;
  orbitR: number;
  orbitA: number;
  orbitW: number;
  orbitGrow: number;
  followPlayer: boolean;
}

interface FxBurst {
  gfx: Graphics;
  active: boolean;
  kind: number;
  x: number;
  y: number;
  angle: number;
  radius: number;
  star: number;
  color: number;
  accent: number;
  age: number;
  duration: number;
  seed: number;
  followPlayer: boolean;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (t: number): number => 1 - (1 - t) * (1 - t) * (1 - t);
const easeOutBack = (t: number): number => {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};
/** Deterministic pseudo-random 0..1 from an integer + seed (stable per burst, no allocation). */
const hash01 = (i: number, seed: number): number => {
  const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * 무공 이펙트 (Martial Art FX) — procedural ink-wash visuals for the 9 auxiliary martial arts,
 * the 4 elemental synergies, element-tinted hit sparks and status ambience (내상 불씨 · 결빙 서리 · 기절 별).
 *
 * Zero-GC: every sprite, Graphics and particle is pre-allocated; spawn calls only toggle pooled entries.
 */
export class MartialArtFX {
  private readonly particles: FxParticle[] = [];
  private readonly bursts: FxBurst[] = [];
  private readonly projSprites: Sprite[] = [];
  private readonly projKinds: Array<MartialFxKind | null> = [];
  private readonly particleTextures: Texture[];
  private readonly projTextures: Record<MartialFxKind, Texture>;
  private readonly trailGfx: Graphics;
  private readonly groundLayer: Container;
  private readonly topLayer: Container;

  /** Scratch buffers for jagged lightning polylines and thunder-orb chaining */
  private readonly boltPts = new Float32Array(32);
  private readonly orbIdx: Int16Array;

  private particleCursor = 0;
  private time = 0;
  private playerX = 0;
  private playerY = 0;

  constructor(
    groundLayer: Container,
    topLayer: Container,
    maxProjectiles = 180,
    maxParticles = 480,
    maxBursts = 28
  ) {
    this.groundLayer = groundLayer;
    this.topLayer = topLayer;
    this.orbIdx = new Int16Array(maxProjectiles);

    this.particleTextures = [
      Texture.from(TextureFactory.getGlowCanvas()),
      Texture.from(TextureFactory.getLeafCanvas()),
      Texture.from(TextureFactory.getShardCanvas()),
      Texture.from(TextureFactory.getSnowflakeCanvas()),
      Texture.from(TextureFactory.getPetalCanvas()),
      Texture.from(TextureFactory.getInkDropCanvas()),
    ];

    const orb = Texture.from(TextureFactory.getThunderOrbCanvas());
    this.projTextures = {
      FIREBALL: Texture.from(TextureFactory.getFireballCanvas()),
      FLAME_LOTUS: Texture.from(TextureFactory.getFireballCanvas()),
      WIND_CRESCENT: Texture.from(TextureFactory.getWindCrescentCanvas()),
      WHIRLWIND: Texture.from(TextureFactory.getWindCrescentCanvas()),
      ICE_NEEDLE: Texture.from(TextureFactory.getIceNeedleCanvas()),
      FROST_NOVA: Texture.from(TextureFactory.getIceNeedleCanvas()),
      LIGHTNING_BOLT: orb,
      THUNDER_ORB: orb,
      INK_SWORD: Texture.from(TextureFactory.getInkSwordCanvas()),
    };

    this.trailGfx = new Graphics();
    topLayer.addChild(this.trailGfx);

    for (let i = 0; i < maxProjectiles; i++) {
      const sp = new Sprite(this.projTextures.FIREBALL);
      sp.anchor.set(0.5);
      sp.visible = false;
      topLayer.addChild(sp);
      this.projSprites.push(sp);
      this.projKinds.push(null);
    }

    for (let i = 0; i < maxBursts; i++) {
      const gfx = new Graphics();
      gfx.visible = false;
      topLayer.addChild(gfx);
      this.bursts.push({
        gfx,
        active: false,
        kind: 0,
        x: 0,
        y: 0,
        angle: 0,
        radius: 0,
        star: 1,
        color: 0,
        accent: 0,
        age: 0,
        duration: 1,
        seed: 0,
        followPlayer: false,
      });
    }

    for (let i = 0; i < maxParticles; i++) {
      const sprite = new Sprite(this.particleTextures[TEX_GLOW]);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      topLayer.addChild(sprite);
      this.particles.push({
        sprite,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        drag: 1,
        gravity: 0,
        spin: 0,
        life: 0,
        maxLife: 1,
        scale0: 1,
        scale1: 0,
        alpha0: 1,
        mode: 0,
        cx: 0,
        cy: 0,
        orbitR: 0,
        orbitA: 0,
        orbitW: 0,
        orbitGrow: 0,
        followPlayer: false,
      });
    }
  }

  // ───────────────────────────── Public spawn API ─────────────────────────────

  /** Called once per auxiliary martial-art cast. */
  public spawnCast(
    fx: MartialFxKind,
    x: number,
    y: number,
    angle: number,
    radius: number,
    star: number,
    color: number,
    accent: number
  ): void {
    const big = star === 3;
    switch (fx) {
      case 'FLAME_LOTUS': {
        this.spawnBurst(B_LOTUS, x, y, angle, radius, star, color, accent, big ? 0.9 : 0.72, false);
        const embers = big ? 30 : 20;
        for (let i = 0; i < embers; i++) {
          const a = Math.random() * TAU;
          const r = Math.random() * radius * 0.85;
          this.emit(
            TEX_GLOW,
            x + Math.cos(a) * r,
            y + Math.sin(a) * r,
            Math.cos(a) * 30,
            -40 - Math.random() * 70,
            0.5 + Math.random() * 0.45,
            0.35 + Math.random() * 0.35,
            0.05,
            Math.random() < 0.5 ? color : EMBER_GOLD,
            0.9,
            0.96,
            -60,
            0
          );
        }
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + Math.random() * 0.3;
          const sp = 160 + Math.random() * 160;
          this.emit(
            TEX_PETAL,
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.55 + Math.random() * 0.3,
            0.8,
            0.3,
            i % 2 === 0 ? color : accent,
            0.85,
            0.9,
            0,
            (Math.random() - 0.5) * 10
          );
        }
        break;
      }

      case 'WHIRLWIND': {
        this.spawnBurst(B_WHIRL, x, y, angle, radius, star, color, accent, big ? 0.9 : 0.75, true);
        const leaves = big ? 18 : 11;
        for (let i = 0; i < leaves; i++) {
          const p = this.emit(
            TEX_LEAF,
            x,
            y,
            0,
            0,
            0.6 + Math.random() * 0.35,
            0.7 + Math.random() * 0.4,
            0.4,
            i % 3 === 0 ? accent : color,
            0.95,
            1,
            0,
            8
          );
          if (p) {
            p.mode = 1;
            p.cx = x;
            p.cy = y;
            p.orbitR = radius * (0.3 + Math.random() * 0.5);
            p.orbitA = Math.random() * TAU;
            p.orbitW = 8 + Math.random() * 4;
            p.orbitGrow = radius * 0.5;
            p.followPlayer = true;
          }
        }
        break;
      }

      case 'FROST_NOVA': {
        this.spawnBurst(B_NOVA, x, y, angle, radius, star, color, accent, big ? 0.95 : 0.8, false);
        const shards = big ? 22 : 14;
        for (let i = 0; i < shards; i++) {
          const a = Math.random() * TAU;
          const sp = 200 + Math.random() * 220;
          this.emit(
            TEX_SHARD,
            x + Math.cos(a) * radius * 0.3,
            y + Math.sin(a) * radius * 0.3,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.45 + Math.random() * 0.3,
            0.9 + Math.random() * 0.5,
            0.4,
            i % 2 === 0 ? FROST_WHITE : color,
            0.95,
            0.9,
            0,
            0
          );
        }
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * TAU;
          const r = Math.random() * radius;
          this.emit(
            TEX_SNOW,
            x + Math.cos(a) * r,
            y + Math.sin(a) * r,
            0,
            18,
            0.8 + Math.random() * 0.4,
            0.6 + Math.random() * 0.4,
            0.2,
            FROST_WHITE,
            0.9,
            0.98,
            0,
            (Math.random() - 0.5) * 3
          );
        }
        break;
      }

      default: {
        // Projectile skills: small release flash at the hand + kind-specific spray
        const hx = x + Math.cos(angle) * 22;
        const hy = y + Math.sin(angle) * 22;
        this.spawnBurst(B_MUZZLE, hx, hy, angle, big ? 46 : 34, star, color, accent, 0.22, false);
        const tex =
          fx === 'FIREBALL'
            ? TEX_GLOW
            : fx === 'WIND_CRESCENT'
              ? TEX_LEAF
              : fx === 'ICE_NEEDLE'
                ? TEX_SNOW
                : fx === 'INK_SWORD'
                  ? TEX_INK
                  : TEX_GLOW;
        for (let i = 0; i < 6; i++) {
          const a = angle + (Math.random() - 0.5) * 1.4;
          const sp = 90 + Math.random() * 180;
          this.emit(
            tex,
            hx,
            hy,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.2 + Math.random() * 0.2,
            tex === TEX_INK ? 0.28 : 0.5,
            0.05,
            i % 2 === 0 ? color : accent,
            0.9,
            0.88,
            fx === 'FIREBALL' ? -80 : 0,
            (Math.random() - 0.5) * 8
          );
        }
        break;
      }
    }
  }

  /** Called when one of the 4 elemental synergies (오행상생) detonates. */
  public spawnSynergy(
    id: SynergyId,
    x: number,
    y: number,
    angle: number,
    radius: number,
    color: number
  ): void {
    switch (id) {
      case 'fire_wind_chain': {
        this.spawnBurst(B_FIRESTORM, x, y, angle, radius, 1, color, EMBER_GOLD, 0.8, false);
        for (let i = 0; i < 32; i++) {
          const a = Math.random() * TAU;
          const r = Math.random() * radius;
          this.emit(
            TEX_GLOW,
            x + Math.cos(a) * r,
            y + Math.sin(a) * r,
            -Math.sin(a) * 140,
            Math.cos(a) * 140 - 60,
            0.45 + Math.random() * 0.4,
            0.5 + Math.random() * 0.4,
            0.05,
            i % 3 === 0 ? EMBER_GOLD : color,
            0.95,
            0.93,
            -90,
            0
          );
        }
        break;
      }
      case 'ice_thunder_shatter': {
        this.spawnBurst(B_SHATTER, x, y, angle, radius, 1, color, THUNDER_WHITE, 0.6, false);
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * TAU;
          const sp = 220 + Math.random() * 300;
          this.emit(
            TEX_SHARD,
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.4 + Math.random() * 0.3,
            1.0 + Math.random() * 0.6,
            0.4,
            i % 2 === 0 ? FROST_WHITE : color,
            0.95,
            0.9,
            0,
            0
          );
        }
        this.sparkBurst(x, y, 12, THUNDER_VIOLET);
        break;
      }
      case 'thunder_fire_burst': {
        this.spawnBurst(B_THUNDERFIRE, x, y, angle, radius, 1, color, EMBER_GOLD, 0.6, false);
        this.sparkBurst(x, y, 16, THUNDER_WHITE);
        for (let i = 0; i < 18; i++) {
          const a = Math.random() * TAU;
          const sp = 160 + Math.random() * 260;
          this.emit(
            TEX_GLOW,
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.35 + Math.random() * 0.3,
            0.55,
            0.05,
            i % 2 === 0 ? EMBER_GOLD : color,
            0.95,
            0.9,
            -50,
            0
          );
        }
        break;
      }
      case 'ice_wind_blizzard': {
        this.spawnBurst(B_BLIZZARD, x, y, angle, radius, 1, color, FROST_WHITE, 0.75, false);
        for (let i = 0; i < 24; i++) {
          const a = angle + (Math.random() - 0.5) * Math.PI * 0.75;
          const sp = 220 + Math.random() * 260;
          this.emit(
            i % 3 === 0 ? TEX_SHARD : TEX_SNOW,
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.45 + Math.random() * 0.35,
            0.6 + Math.random() * 0.4,
            0.25,
            i % 2 === 0 ? FROST_WHITE : color,
            0.95,
            0.92,
            0,
            (Math.random() - 0.5) * 6
          );
        }
        break;
      }
    }
  }

  /** Element-tinted impact sparks layered on top of the generic ink splatter. */
  public spawnHit(x: number, y: number, angle: number, element: ElementType, isCrit: boolean): void {
    switch (element) {
      case 'BURN':
        for (let i = 0; i < 6; i++) {
          const a = angle + (Math.random() - 0.5) * 1.6;
          const sp = 80 + Math.random() * 140;
          this.emit(
            TEX_GLOW,
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.3 + Math.random() * 0.25,
            0.45,
            0.05,
            i % 2 === 0 ? 0xd94814 : EMBER_GOLD,
            0.95,
            0.9,
            -140,
            0
          );
        }
        break;
      case 'CHILL':
        for (let i = 0; i < 5; i++) {
          const a = angle + (Math.random() - 0.5) * 1.8;
          const sp = 120 + Math.random() * 160;
          this.emit(
            TEX_SHARD,
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.3 + Math.random() * 0.2,
            0.75,
            0.3,
            i % 2 === 0 ? FROST_WHITE : 0x4a89bc,
            0.95,
            0.88,
            0,
            0
          );
        }
        break;
      case 'THUNDER':
        this.sparkBurst(x, y, 7, Math.random() < 0.5 ? THUNDER_WHITE : THUNDER_VIOLET);
        break;
      case 'WIND':
        for (let i = 0; i < 3; i++) {
          const a = angle + (Math.random() - 0.5) * 1.2;
          const sp = 140 + Math.random() * 120;
          this.emit(
            TEX_LEAF,
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.35 + Math.random() * 0.2,
            0.7,
            0.35,
            i === 0 ? 0xcfe8d4 : 0x3b7a57,
            0.95,
            0.9,
            0,
            (Math.random() - 0.5) * 14
          );
        }
        break;
      default:
        break;
    }
    if (isCrit) {
      this.emit(TEX_GLOW, x, y, 0, 0, 0.14, 2.4, 0.6, PAPER_WHITE, 0.95, 1, 0, 0);
    }
  }

  /** Hides every pooled effect (wave transitions / restart). */
  public clear(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      this.particles[i].sprite.visible = false;
    }
    for (let i = 0; i < this.bursts.length; i++) {
      this.bursts[i].active = false;
      this.bursts[i].gfx.visible = false;
    }
    for (let i = 0; i < this.projSprites.length; i++) {
      this.projSprites[i].visible = false;
    }
    this.trailGfx.clear();
  }

  // ───────────────────────────── Per-frame update ─────────────────────────────

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    projectiles: readonly ProjectileRenderView[],
    enemies: readonly StatusRenderView[]
  ): void {
    this.time += dt;
    this.playerX = playerX;
    this.playerY = playerY;

    const g = this.trailGfx;
    g.clear();

    this.updateProjectiles(projectiles);
    this.updateStatusAmbience(dt, enemies);
    this.updateBursts(dt);
    this.updateParticles(dt);
  }

  private updateProjectiles(projectiles: readonly ProjectileRenderView[]): void {
    const g = this.trailGfx;
    const n = Math.min(projectiles.length, this.projSprites.length);
    let orbCount = 0;

    for (let i = 0; i < n; i++) {
      const p = projectiles[i];
      const sp = this.projSprites[i];
      if (!p.active) {
        sp.visible = false;
        continue;
      }

      if (this.projKinds[i] !== p.fx) {
        this.projKinds[i] = p.fx;
        sp.texture = this.projTextures[p.fx];
        sp.anchor.set(
          p.fx === 'FIREBALL' || p.fx === 'FLAME_LOTUS'
            ? 0.75
            : p.fx === 'ICE_NEEDLE' || p.fx === 'FROST_NOVA'
              ? 0.7
              : p.fx === 'INK_SWORD'
                ? 0.6
                : p.fx === 'WIND_CRESCENT' || p.fx === 'WHIRLWIND'
                  ? 0.55
                  : 0.5,
          0.5
        );
      }

      const speed = Math.hypot(p.vx, p.vy) || 1;
      const dx = p.vx / speed;
      const dy = p.vy / speed;
      const nx = -dy;
      const ny = dx;
      const starScale = p.star === 3 ? 1.15 : p.star === 2 ? 1.07 : 1;
      const base = (p.radius / 11) * starScale;

      sp.visible = true;
      sp.position.set(p.x, p.y);
      sp.rotation = Math.atan2(p.vy, p.vx);
      sp.alpha = 1;

      switch (p.fx) {
        case 'FIREBALL':
        case 'FLAME_LOTUS': {
          sp.scale.set(base * (1 + 0.1 * Math.sin(p.age * 32 + p.seed * 10)));
          if (Math.random() < 0.75) {
            this.emit(
              TEX_GLOW,
              p.x - dx * 16 + nx * (Math.random() - 0.5) * 14,
              p.y - dy * 16 + ny * (Math.random() - 0.5) * 14,
              -dx * 50 + (Math.random() - 0.5) * 40,
              -dy * 50 + (Math.random() - 0.5) * 40,
              0.28 + Math.random() * 0.2,
              0.45 * base,
              0.05,
              Math.random() < 0.5 ? p.color : p.accentColor,
              0.9,
              0.95,
              -70,
              0
            );
          }
          break;
        }

        case 'WIND_CRESCENT':
        case 'WHIRLWIND': {
          sp.scale.set(base * 0.85, base * (0.85 + 0.08 * Math.sin(p.age * 20)));
          for (let k = -1; k <= 1; k += 2) {
            const ox = nx * k * 12 * base;
            const oy = ny * k * 12 * base;
            g.moveTo(p.x - dx * 10 + ox, p.y - dy * 10 + oy);
            g.lineTo(p.x - dx * 70 * base + ox, p.y - dy * 70 * base + oy);
          }
          this.st(g, 2, p.accentColor, 0.55);
          g.moveTo(p.x - dx * 8, p.y - dy * 8);
          g.lineTo(p.x - dx * 95 * base, p.y - dy * 95 * base);
          this.st(g, 1.2, p.color, 0.45);
          if (Math.random() < 0.12) {
            this.emit(
              TEX_LEAF,
              p.x,
              p.y,
              -dx * 60 + nx * (Math.random() - 0.5) * 120,
              -dy * 60 + ny * (Math.random() - 0.5) * 120,
              0.4,
              0.6,
              0.3,
              p.color,
              0.9,
              0.92,
              0,
              (Math.random() - 0.5) * 12
            );
          }
          break;
        }

        case 'ICE_NEEDLE':
        case 'FROST_NOVA': {
          sp.scale.set(base);
          g.moveTo(p.x - dx * 20, p.y - dy * 20);
          g.lineTo(p.x - dx * 62 * base, p.y - dy * 62 * base);
          this.st(g, 3 * base, p.color, 0.28);
          g.moveTo(p.x - dx * 20, p.y - dy * 20);
          g.lineTo(p.x - dx * 48 * base, p.y - dy * 48 * base);
          this.st(g, 1.2, p.accentColor, 0.85);
          if (Math.random() < 0.18) {
            this.emit(
              TEX_SNOW,
              p.x - dx * 24,
              p.y - dy * 24,
              (Math.random() - 0.5) * 30,
              (Math.random() - 0.5) * 30,
              0.35,
              0.4,
              0.1,
              FROST_WHITE,
              0.9,
              0.95,
              0,
              2
            );
          }
          break;
        }

        case 'LIGHTNING_BOLT': {
          sp.rotation = p.age * 9;
          sp.scale.set(base * (0.5 + 0.12 * Math.random()));
          // Jagged bolt trailing behind the head; re-jittered every frame for flicker
          const segs = 7;
          const len = 110 * base;
          const pts = this.boltPts;
          for (let s = 0; s <= segs; s++) {
            const f = s / segs;
            const jit = s === 0 ? 0 : (Math.random() - 0.5) * 18 * base;
            pts[s * 2] = p.x - dx * len * f + nx * jit;
            pts[s * 2 + 1] = p.y - dy * len * f + ny * jit;
          }
          this.strokePolyline(pts, segs, 7 * base, p.color, 0.35);
          this.strokePolyline(pts, segs, 2.2, p.accentColor, 0.95);
          if (Math.random() < 0.3) {
            this.emit(
              TEX_GLOW,
              p.x,
              p.y,
              (Math.random() - 0.5) * 220,
              (Math.random() - 0.5) * 220,
              0.12,
              0.35,
              0.05,
              THUNDER_WHITE,
              0.95,
              0.85,
              0,
              0
            );
          }
          break;
        }

        case 'THUNDER_ORB': {
          sp.rotation = p.age * 5 + p.seed * TAU;
          sp.scale.set(base * (0.72 + 0.1 * Math.sin(p.age * 40 + p.seed * 20)));
          // Two crackling tendrils around the orb
          for (let k = 0; k < 2; k++) {
            const a = Math.random() * TAU;
            const pts = this.boltPts;
            const r0 = 8 * base;
            const r1 = 26 * base;
            for (let s = 0; s <= 3; s++) {
              const f = s / 3;
              const rr = r0 + (r1 - r0) * f;
              const aa = a + (Math.random() - 0.5) * 0.7 * f;
              pts[s * 2] = p.x + Math.cos(aa) * rr;
              pts[s * 2 + 1] = p.y + Math.sin(aa) * rr;
            }
            this.strokePolyline(pts, 3, 1.6, p.accentColor, 0.85);
          }
          if (orbCount < this.orbIdx.length) {
            this.orbIdx[orbCount++] = i;
          }
          break;
        }

        case 'INK_SWORD': {
          sp.scale.set(base * 0.95);
          if (Math.random() < 0.55) {
            this.emit(
              TEX_INK,
              p.x - dx * 26 * base + nx * (Math.random() - 0.5) * 8,
              p.y - dy * 26 * base + ny * (Math.random() - 0.5) * 8,
              -dx * 30,
              -dy * 30,
              0.3 + Math.random() * 0.15,
              0.22 * base,
              0.04,
              INK,
              0.55,
              0.92,
              0,
              0
            );
          }
          // Faint ink afterimage streak (어검 잔상)
          g.moveTo(p.x - dx * 30 * base, p.y - dy * 30 * base);
          g.lineTo(p.x - dx * 80 * base, p.y - dy * 80 * base);
          this.st(g, 5 * base, INK, 0.16);
          break;
        }
      }
    }

    // 뇌전연환: link nearby thunder orbs with crackling arcs (연쇄 전류)
    let links = 0;
    for (let a = 0; a < orbCount && links < 10; a++) {
      const pa = projectiles[this.orbIdx[a]];
      for (let b = a + 1; b < orbCount && links < 10; b++) {
        const pb = projectiles[this.orbIdx[b]];
        const ddx = pb.x - pa.x;
        const ddy = pb.y - pa.y;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 > 230 * 230) continue;
        const d = Math.sqrt(d2) || 1;
        const pnx = -ddy / d;
        const pny = ddx / d;
        const pts = this.boltPts;
        const segs = 6;
        for (let s = 0; s <= segs; s++) {
          const f = s / segs;
          const jit = s === 0 || s === segs ? 0 : (Math.random() - 0.5) * 22;
          pts[s * 2] = pa.x + ddx * f + pnx * jit;
          pts[s * 2 + 1] = pa.y + ddy * f + pny * jit;
        }
        this.strokePolyline(pts, segs, 5, pa.color, 0.3);
        this.strokePolyline(pts, segs, 1.6, pa.accentColor, 0.9);
        links++;
      }
    }
  }

  private updateStatusAmbience(dt: number, enemies: readonly StatusRenderView[]): void {
    const g = this.trailGfx;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const r = e.def.radius;

      if (e.statusEffect === 'BURN' && Math.random() < dt * 9) {
        // 내상: smouldering embers rising off the body
        this.emit(
          TEX_GLOW,
          e.x + (Math.random() - 0.5) * r * 1.4,
          e.y - Math.random() * r * 1.2,
          (Math.random() - 0.5) * 20,
          -50 - Math.random() * 40,
          0.45 + Math.random() * 0.3,
          0.4,
          0.05,
          Math.random() < 0.5 ? 0xd94814 : EMBER_GOLD,
          0.9,
          0.98,
          -30,
          0
        );
      } else if (e.statusEffect === 'CHILL' && Math.random() < dt * 5) {
        // 결빙: frost flakes drifting down
        this.emit(
          TEX_SNOW,
          e.x + (Math.random() - 0.5) * r * 1.6,
          e.y - r * (0.6 + Math.random() * 0.8),
          (Math.random() - 0.5) * 12,
          22,
          0.6,
          0.4 + Math.random() * 0.25,
          0.15,
          FROST_WHITE,
          0.95,
          1,
          0,
          (Math.random() - 0.5) * 3
        );
      }

      if (e.stunTimer > 0) {
        // 기절: three golden stars orbiting above the head
        const headY = e.def.isBoss
          ? e.y - r - 24
          : EnemyAnimator.feetY(e.y, r) - EnemyAnimator.headOffset(e.def.id) - 8;
        const orbitR = r * 0.75 + 6;
        for (let k = 0; k < 3; k++) {
          const a = this.time * 6 + k * (TAU / 3);
          g.circle(e.x + Math.cos(a) * orbitR, headY + Math.sin(a) * orbitR * 0.3, 3.2);
        }
        this.fl(g, STUN_GOLD, 0.95);
      }
    }
  }

  // ───────────────────────────── Bursts ─────────────────────────────

  private spawnBurst(
    kind: number,
    x: number,
    y: number,
    angle: number,
    radius: number,
    star: number,
    color: number,
    accent: number,
    duration: number,
    followPlayer: boolean
  ): void {
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      if (b.active) continue;
      b.active = true;
      b.kind = kind;
      b.x = x;
      b.y = y;
      b.angle = angle;
      b.radius = radius;
      b.star = star;
      b.color = color;
      b.accent = accent;
      b.age = 0;
      b.duration = duration;
      b.seed = Math.random();
      b.followPlayer = followPlayer;
      // Field effects lie on the ground under the characters; explosions bloom above them
      const layer = kind === B_LOTUS || kind === B_NOVA ? this.groundLayer : this.topLayer;
      if (b.gfx.parent !== layer) layer.addChild(b.gfx);
      b.gfx.visible = true;
      b.gfx.alpha = 1;
      b.gfx.position.set(x, y);
      b.gfx.rotation = 0;
      this.drawBurst(b);
      return;
    }
  }

  private updateBursts(dt: number): void {
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.duration) {
        b.active = false;
        b.gfx.visible = false;
        b.gfx.clear();
        continue;
      }
      if (b.followPlayer) {
        b.x = this.playerX;
        b.y = this.playerY;
        b.gfx.position.set(b.x, b.y);
      }
      this.drawBurst(b);
    }
  }

  private drawBurst(b: FxBurst): void {
    const g = b.gfx;
    g.clear();
    const t = clamp01(b.age / b.duration);
    switch (b.kind) {
      case B_LOTUS:
        this.drawLotus(g, b, t);
        break;
      case B_WHIRL:
        this.drawWhirl(g, b, t);
        break;
      case B_NOVA:
        this.drawNova(g, b, t);
        break;
      case B_MUZZLE:
        this.drawMuzzle(g, b, t);
        break;
      case B_FIRESTORM:
        this.drawFirestorm(g, b, t);
        break;
      case B_SHATTER:
        this.drawShatter(g, b, t);
        break;
      case B_THUNDERFIRE:
        this.drawThunderfire(g, b, t);
        break;
      case B_BLIZZARD:
        this.drawBlizzard(g, b, t);
        break;
    }
  }

  /** 홍련검화 — crimson lotus petals unfold, spin and scatter into flame. */
  private drawLotus(g: Graphics, b: FxBurst, t: number): void {
    const bloom = easeOutBack(clamp01(t / 0.38));
    const fade = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
    const layers = b.star === 3 ? 2 : 1;

    // Scorched ground glow
    g.circle(0, 0, b.radius * Math.min(1, bloom));
    this.fl(g, b.color, 0.12 * fade);

    for (let L = 0; L < layers; L++) {
      const R = b.radius * (L === 0 ? 1 : 0.62);
      const petals = 8;
      const rot = b.seed * TAU + t * (L === 0 ? 1.1 : -1.4) + L * (Math.PI / petals);
      const baseR = R * 0.12 * bloom;
      const len = R * 0.68 * bloom;
      const w = R * 0.2 * bloom;
      for (let i = 0; i < petals; i++) {
        const a = rot + (i * TAU) / petals;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const pnx = -sa;
        const pny = ca;
        const bx = ca * baseR;
        const by = sa * baseR;
        const tx = ca * (baseR + len);
        const ty = sa * (baseR + len);
        const mx = ca * (baseR + len * 0.5);
        const my = sa * (baseR + len * 0.5);
        g.moveTo(bx, by);
        g.quadraticCurveTo(mx + pnx * w, my + pny * w, tx, ty);
        g.quadraticCurveTo(mx - pnx * w, my - pny * w, bx, by);
      }
      this.fl(g, L === 0 ? b.color : b.accent, 0.58 * fade);
      this.st(g, 1.6, INK, 0.45 * fade);
    }

    // Lotus heart & outer flame ring
    g.circle(0, 0, b.radius * 0.14 * Math.min(1, bloom));
    this.fl(g, EMBER_GOLD, 0.85 * fade);
    g.circle(0, 0, b.radius * (0.55 + 0.45 * easeOutCubic(t)));
    this.st(g, 1 + 4 * (1 - t), b.color, 0.75 * fade);
  }

  /** 회풍낙엽 — spiralling wind arms whirl around the hero. */
  private drawWhirl(g: Graphics, b: FxBurst, t: number): void {
    const grow = easeOutCubic(clamp01(t / 0.25));
    const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    const R = b.radius * (0.7 + 0.3 * grow);
    const arms = b.star === 3 ? 5 : 3;
    const spin = b.seed * TAU + b.age * 10;
    const segs = 12;

    for (let pass = 0; pass < 2; pass++) {
      for (let arm = 0; arm < arms; arm++) {
        const base = spin + (arm * TAU) / arms;
        for (let k = 0; k <= segs; k++) {
          const f = k / segs;
          const a = base + f * 2.1;
          const r = R * (0.28 + 0.72 * f);
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
      }
      if (pass === 0) {
        this.st(g, 12, b.color, 0.3 * fade);
      } else {
        this.st(g, 2.5, b.color, 0.85 * fade);
      }
    }
    g.circle(0, 0, R);
    this.st(g, 1.5, b.color, 0.35 * fade);
  }

  /** 현빙진기 — radial ice spikes burst from a frozen sigil and shatter. */
  private drawNova(g: Graphics, b: FxBurst, t: number): void {
    const grow = easeOutCubic(clamp01(t / 0.28));
    const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    const R = b.radius;

    // Frost field
    g.circle(0, 0, R * grow);
    this.fl(g, b.color, 0.14 * fade);
    g.circle(0, 0, R * grow);
    this.st(g, 2.5, b.accent, 0.8 * fade);

    const spikes = b.star === 3 ? 18 : 12;
    for (let i = 0; i < spikes; i++) {
      const a = b.seed * TAU + (i * TAU) / spikes;
      const lenF = 0.55 + 0.45 * hash01(i, b.seed);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const inner = R * 0.22;
      const outer = R * (0.45 + 0.55 * lenF) * grow;
      const w = (8 + 6 * lenF) * grow;
      g.moveTo(ca * inner - sa * w, sa * inner + ca * w);
      g.lineTo(ca * outer, sa * outer);
      g.lineTo(ca * inner + sa * w, sa * inner - ca * w);
      g.closePath();
    }
    this.fl(g, b.color, 0.75 * fade);
    this.st(g, 1.2, b.accent, 0.95 * fade);

    // Snowflake sigil (빙결 인장)
    const s = R * 0.2 * grow;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + b.age * 0.8;
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * s, Math.sin(a) * s);
    }
    this.st(g, 2, b.accent, 0.95 * fade);
  }

  /** Projectile release flash — a brush ring and four short rays. */
  private drawMuzzle(g: Graphics, b: FxBurst, t: number): void {
    const r = 8 + b.radius * easeOutCubic(t);
    const fade = 1 - t;
    g.circle(0, 0, r);
    this.st(g, 1 + 3 * fade, b.color, 0.85 * fade);
    for (let i = 0; i < 4; i++) {
      const a = b.angle + (i - 1.5) * 0.45;
      g.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
      g.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35);
    }
    this.st(g, 2, b.accent, 0.9 * fade);
  }

  /** 화풍연환 — wind fans the burn into a spinning fire tornado. */
  private drawFirestorm(g: Graphics, b: FxBurst, t: number): void {
    const grow = easeOutCubic(clamp01(t / 0.3));
    const fade = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
    const R = b.radius * grow;
    const spin = b.seed * TAU + b.age * 12;

    g.circle(0, 0, R);
    this.fl(g, b.color, 0.2 * fade);

    for (let pass = 0; pass < 2; pass++) {
      for (let arm = 0; arm < 4; arm++) {
        const base = spin + (arm * TAU) / 4;
        for (let k = 0; k <= 10; k++) {
          const f = k / 10;
          const a = base + f * 2.6;
          const r = R * (0.1 + 0.9 * f);
          if (k === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
      }
      if (pass === 0) {
        this.st(g, 14, b.color, 0.45 * fade);
      } else {
        this.st(g, 3.5, b.accent, 0.95 * fade);
      }
    }
    g.circle(0, 0, R * 0.22);
    this.fl(g, PAPER_WHITE, 0.7 * fade);
    g.circle(0, 0, R);
    this.st(g, 4 * (1 - t) + 1, INK, 0.4 * fade);
  }

  /** 빙뢰파쇄 — ice cracks open along lightning fissures. */
  private drawShatter(g: Graphics, b: FxBurst, t: number): void {
    const grow = easeOutCubic(clamp01(t / 0.22));
    const fade = 1 - t;
    const R = b.radius;

    if (t < 0.3) {
      g.circle(0, 0, R * 0.45 * (1 - t / 0.3) + 6);
      this.fl(g, PAPER_WHITE, 0.9 * (1 - t / 0.3));
    }

    const rays = 9;
    const pts = this.boltPts;
    for (let i = 0; i < rays; i++) {
      const a = b.seed * TAU + (i * TAU) / rays + (hash01(i, b.seed) - 0.5) * 0.4;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const len = R * (0.6 + 0.4 * hash01(i + 17, b.seed)) * grow;
      for (let s = 0; s <= 4; s++) {
        const f = s / 4;
        const jit = s === 0 ? 0 : (Math.random() - 0.5) * 16;
        pts[s * 2] = ca * len * f - sa * jit;
        pts[s * 2 + 1] = sa * len * f + ca * jit;
      }
      this.strokePolyline(pts, 4, 6, b.color, 0.35 * fade, g);
      this.strokePolyline(pts, 4, 1.8, b.accent, 0.95 * fade, g);
    }
    g.circle(0, 0, R * grow);
    this.st(g, 3, b.color, 0.7 * fade);
  }

  /** 뇌화폭렬 — a white-hot detonation with radial fire rays and a shock ring. */
  private drawThunderfire(g: Graphics, b: FxBurst, t: number): void {
    const grow = easeOutCubic(clamp01(t / 0.25));
    const fade = 1 - t;
    const R = b.radius;

    g.circle(0, 0, R * 0.5 * (1 - t) + 4);
    this.fl(g, PAPER_WHITE, 0.95 * fade);

    const rays = 14;
    for (let i = 0; i < rays; i++) {
      const a = b.seed * TAU + (i * TAU) / rays;
      const r0 = R * 0.15;
      const r1 = R * (0.45 + 0.55 * hash01(i, b.seed)) * grow;
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    }
    this.st(g, 6 * fade + 1, b.color, 0.8 * fade);

    g.circle(0, 0, R * grow);
    this.st(g, 7 * fade + 1, b.color, 0.75 * fade);
    g.circle(0, 0, R * grow * 0.86);
    this.st(g, 2, b.accent, 0.9 * fade);
  }

  /** 빙풍한파 — a frontal cone of freezing gale streaks. */
  private drawBlizzard(g: Graphics, b: FxBurst, t: number): void {
    const grow = easeOutCubic(clamp01(t / 0.3));
    const fade = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
    const R = b.radius * grow;
    const half = Math.PI * 0.375;
    g.rotation = b.angle;

    g.moveTo(0, 0);
    g.arc(0, 0, R, -half, half);
    g.closePath();
    this.fl(g, b.color, 0.2 * fade);
    this.st(g, 2, b.accent, 0.7 * fade);

    const streaks = 10;
    for (let k = 0; k < streaks; k++) {
      const a = (hash01(k, b.seed) - 0.5) * 2 * half * 0.9;
      const f = (t * 1.8 + hash01(k + 31, b.seed)) % 1;
      const r0 = b.radius * f;
      const r1 = Math.min(b.radius, r0 + 42);
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    }
    this.st(g, 2.4, b.accent, 0.9 * fade);
  }

  // ───────────────────────────── Particles ─────────────────────────────

  private sparkBurst(x: number, y: number, count: number, color: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = 220 + Math.random() * 260;
      this.emit(
        TEX_GLOW,
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        0.14 + Math.random() * 0.12,
        0.35,
        0.05,
        i % 2 === 0 ? color : THUNDER_WHITE,
        1,
        0.82,
        0,
        0
      );
    }
  }

  /** Activates one pooled particle (ring-buffer search). Returns it so callers can set orbit params. */
  private emit(
    tex: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    scale0: number,
    scale1: number,
    tint: number,
    alpha: number,
    drag: number,
    gravity: number,
    spin: number
  ): FxParticle | null {
    const n = this.particles.length;
    for (let tries = 0; tries < n; tries++) {
      const idx = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % n;
      const p = this.particles[idx];
      if (p.active) continue;

      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = life;
      p.maxLife = life;
      p.scale0 = scale0;
      p.scale1 = scale1;
      p.alpha0 = alpha;
      p.drag = drag;
      p.gravity = gravity;
      p.spin = spin;
      p.mode = 0;
      p.followPlayer = false;

      const sp = p.sprite;
      sp.texture = this.particleTextures[tex];
      sp.tint = tint;
      sp.alpha = alpha;
      sp.scale.set(scale0);
      sp.rotation = vx !== 0 || vy !== 0 ? Math.atan2(vy, vx) : Math.random() * TAU;
      sp.position.set(x, y);
      sp.visible = true;
      return p;
    }
    return null;
  }

  private updateParticles(dt: number): void {
    // Frame-rate independent drag: the per-particle value is "per 1/60 s"
    const dragPow = dt * 60;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const k = p.life / p.maxLife; // 1 → 0
      const sp = p.sprite;

      if (p.mode === 1) {
        if (p.followPlayer) {
          p.cx = this.playerX;
          p.cy = this.playerY;
        }
        p.orbitA += p.orbitW * dt;
        const r = p.orbitR + p.orbitGrow * (1 - k);
        p.x = p.cx + Math.cos(p.orbitA) * r;
        p.y = p.cy + Math.sin(p.orbitA) * r;
        sp.rotation = p.orbitA + Math.PI * 0.5;
      } else {
        const d = Math.pow(p.drag, dragPow);
        p.vx *= d;
        p.vy *= d;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        sp.rotation += p.spin * dt;
      }

      sp.position.set(p.x, p.y);
      sp.scale.set(p.scale1 + (p.scale0 - p.scale1) * k);
      sp.alpha = p.alpha0 * (k < 0.6 ? k / 0.6 : 1);
    }
  }

  // Reused style payloads — Pixi copies them on each call, so mutating is safe (Zero-GC in our code)
  private readonly strokeStyle = {
    width: 1,
    color: 0,
    alpha: 1,
    cap: 'round' as const,
    join: 'round' as const,
  };
  private readonly fillStyle = { color: 0, alpha: 1 };

  private st(g: Graphics, width: number, color: number, alpha: number): void {
    const s = this.strokeStyle;
    s.width = width;
    s.color = color;
    s.alpha = alpha;
    g.stroke(s);
  }

  private fl(g: Graphics, color: number, alpha: number): void {
    const f = this.fillStyle;
    f.color = color;
    f.alpha = alpha;
    g.fill(f);
  }

  private strokePolyline(
    pts: Float32Array,
    segs: number,
    width: number,
    color: number,
    alpha: number,
    target?: Graphics
  ): void {
    const g = target ?? this.trailGfx;
    g.moveTo(pts[0], pts[1]);
    for (let s = 1; s <= segs; s++) {
      g.lineTo(pts[s * 2], pts[s * 2 + 1]);
    }
    this.st(g, width, color, alpha);
  }
}

