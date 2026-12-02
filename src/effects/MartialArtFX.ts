import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { TextureFactory } from '@/core/TextureFactory';
import type { ElementType, MartialFxKind, SynergyId } from '@/data/martialArts';
import type { EffectVisualKind } from '@/systems/WeaponSystem';
import type { EnemyArchetypeId } from '@/data/enemies';
import { EnemyAnimator } from './EnemyAnimator';
import { BakedFx, PixelFxBank, PixelFxKey } from './PixelFxBank';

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
const TEX_SHARD = 1;
const TEX_SNOW = 2;
const TEX_INK = 3;
const TEX_PETAL = 4;
const TEX_BLOSSOM = 5;

// ── Burst (area effect) kinds ──
const B_MUZZLE = 3; // 투사체 발출 섬광
const B_PLUM_ZIGZAG = 4; // 이십사수매화검법: 지그재그로 그어지는 매화 검기
/** Zigzag turns per stroke (★1 / ★2 / ★3) and the share of the burst's life spent drawing it. */
const PLUM_TURNS = [6, 7, 9];
const PLUM_DRAW_T = 0.32;
const PLUM_DURATION = 0.55;
const B_TAIJI = 5; // 태극혜검진: 발밑 태극 + 몸 주위를 쫓고 쫓기는 흑백 검기
const B_RIPPLE = 6; // 태극혜검진 ★3: 기류막이 삼킨 적 투사체 자리의 작은 파문
/** 태극 검기 angular speed (rad/s); driven by the shared clock so overlapping casts line up */
const TAIJI_SPIN = 7.5;
/** 2.5D: the whirl lies on the floor plane */
const TAIJI_SQUASH = 0.6;
const TAIJI_FADE_IN = 0.15;
const TAIJI_FADE_OUT = 0.3;
const B_NEEDLE_FAN = 7; // 만천화우: 머리 위에 은침이 부채꼴로 펼쳐지는 서리 호
const B_FROST_FLOWER = 8; // 만천화우: 꽂힌 자리에 피었다 부서지는 얼음꽃
/** 만천화우: needles appear fanned over the head and swoop into their flight line over this long (s) */
const NEEDLE_SWOOP = 0.2;
const NEEDLE_FAN_SPREAD = 2.0;
const NEEDLE_FAN_R = 62;
const NEEDLE_HEAD_Y = -92;
const FROST_EDGE = 0x4a89bc;
const MAX_CHAIN_ARCS = 24;
const CHAIN_ARC_LIFE = 0.22;
/** 무영쾌검·일섬 cuts: the line left in space once a flash ends, and the slash mark on each wind hit */
const MAX_CUTS = 24;
const CUT_STRIDE = 8; // kind, x0, y0, x1, y1, age, life, halfWidth
const CUT_LINE = 1;
const CUT_HIT = 2;
const CUT_LINE_LIFE = 0.4;
const CUT_HIT_LIFE = 0.22;
/** per projectile slot: tail x, tail y, head x, head y, last age, half width (needles: star) */
const LINE_STRIDE = 6;
/** lineLive values: what a projectile slot leaves behind when it ends */
const LIVE_LINE = 1;
const LIVE_NEEDLE = 2;

/** pixelfx melee arcs per primary weapon, and the native reach each was baked with. */
// `squash` narrows the arc across the swing direction so the drawn crescent matches the weapon's hit cone
const PRIMARY_SLASH: Readonly<Record<string, { key: PixelFxKey; reach: number; squash: number }>> = {
  saber: { key: 'slashHeavy', reach: 96, squash: 0.6 },
  fist: { key: 'punchBlood', reach: 70, squash: 0.8 },
  spear: { key: 'thrustSteel', reach: 140, squash: 0.8 },
};

/** Projectile skills drawn with pixelfx loops (묵혼검진 keeps its ink sword). */
const PROJ_PIXEL: Readonly<Partial<Record<MartialFxKind, PixelFxKey>>> = {
  FIREBALL: 'fireball',
  FLAME_LOTUS: 'fireball',
  FROST_NOVA: 'iceLance',
  LIGHTNING_BOLT: 'voltShot',
  THUNDER_ORB: 'voltOrb',
};
/** Native pixelfx pixels → world size, relative to the projectile's radius-based scale. */
const PROJ_PIXEL_SCALE: Readonly<Partial<Record<MartialFxKind, number>>> = {
  FIREBALL: 2.0,
  FLAME_LOTUS: 2.0,
  FROST_NOVA: 1.05,
  LIGHTNING_BOLT: 1.6,
  THUNDER_ORB: 0.75,
};
/** Hits and synergies are always possible, so they are baked when combat starts. */
const ALWAYS_PIXEL: readonly PixelFxKey[] = [
  'hitSpark',
  'critHit',
  'zapHit',
  'slashHeavy',
  'thrustSteel',
  'punchBlood',
  'spinCounter',
];

// Visual-only palette (not balance data)
const INK = 0x1a1817;
const PAPER_WHITE = 0xfff5e4;
const EMBER_GOLD = 0xffb347;
const FROST_WHITE = 0xdff1ff;
const THUNDER_WHITE = 0xf1e4ff;
const THUNDER_VIOLET = 0x9b5de5;
const STUN_GOLD = 0xffca3a;
/** 매화 꽃잎 색 (tint over the white petal textures) */
const PETAL_TINTS = [0xffc4d0, 0xff9db3, 0xfff0f3, 0xffb3c0, 0xe8506a];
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
  /** 0 = ballistic, 1 = orbit around (cx, cy), 2 = fluttering petal (sways and tumbles as it falls) */
  mode: number;
  cx: number;
  cy: number;
  orbitR: number;
  orbitA: number;
  orbitW: number;
  orbitGrow: number;
  /** mode 2 flutter: phase (rad), phase speed (rad/s), side-to-side sway (px/s) */
  phase: number;
  swayW: number;
  swayAmp: number;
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
  /** B_PLUM_ZIGZAG: zigzag turns already passed (petals shed at each) */
  step: number;
  followPlayer: boolean;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Stable 0..1 pseudo-random from a burst seed and an index (no allocation). */
const hash01 = (seed: number, i: number): number => {
  const v = Math.sin(seed * 9301.7 + i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
const easeOutCubic = (t: number): number => 1 - (1 - t) * (1 - t) * (1 - t);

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
  private readonly projPixel: Array<BakedFx | null> = [];
  private readonly pixel: PixelFxBank;
  private readonly particleTextures: Texture[];
  private readonly projTextures: Record<MartialFxKind, Texture>;
  private readonly trailGfx: Graphics;
  /** Floor drawings shared by all bursts (태극 문양), under the characters; cleared every frame */
  private readonly groundGfx: Graphics;

  /** Scratch buffers for jagged lightning polylines and thunder-orb chaining */
  private readonly boltPts = new Float32Array(32);
  /** Scratch buffer for the 매화 zigzag vertices (local to the burst) */
  private readonly zigPts = new Float32Array(32);
  /** 벽력섬 ★3 chain arcs: x1, y1, x2, y2, age per slot */
  private readonly chainArcs = new Float32Array(MAX_CHAIN_ARCS * 5);
  private chainCursor = 0;
  /** 무영쾌검 lingering cuts / hit slashes (see CUT_STRIDE) */
  private readonly cuts = new Float32Array(MAX_CUTS * CUT_STRIDE);
  private cutCursor = 0;
  /** 무영쾌검 flashes / 만천화우 needles in flight, per projectile slot — kept so they can leave a cut / ice flower */
  private readonly lineState: Float32Array;
  private readonly lineLive: Uint8Array;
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
    this.orbIdx = new Int16Array(maxProjectiles);
    this.lineState = new Float32Array(maxProjectiles * LINE_STRIDE);
    this.lineLive = new Uint8Array(maxProjectiles);

    this.particleTextures = [
      Texture.from(TextureFactory.getGlowCanvas()),
      Texture.from(TextureFactory.getShardCanvas()),
      Texture.from(TextureFactory.getSnowflakeCanvas()),
      Texture.from(TextureFactory.getInkDropCanvas()),
      Texture.from(TextureFactory.getSakuraPetalCanvas()),
      Texture.from(TextureFactory.getBlossomCanvas()),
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
    this.groundGfx = new Graphics();
    groundLayer.addChild(this.groundGfx);

    for (let i = 0; i < maxProjectiles; i++) {
      const sp = new Sprite(this.projTextures.FIREBALL);
      sp.anchor.set(0.5);
      sp.visible = false;
      topLayer.addChild(sp);
      this.projSprites.push(sp);
      this.projKinds.push(null);
      this.projPixel.push(null);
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
        step: 0,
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
        phase: 0,
        swayW: 0,
        swayAmp: 0,
        followPlayer: false,
      });
    }

    this.pixel = new PixelFxBank(topLayer, groundLayer, 40);
  }

  // ───────────────────────────── Public spawn API ─────────────────────────────

  /**
   * Bakes the pixelfx effects the coming chapter can show (equipped martial arts, the synergies their
   * elements can trigger, hits), so no cast stalls combat on first use.
   */
  public prepare(kinds: readonly MartialFxKind[], elements: readonly ElementType[]): void {
    this.pixel.prepare(ALWAYS_PIXEL);
    const has = (e: ElementType): boolean => elements.indexOf(e) >= 0;
    for (const k of kinds) {
      const pk = PROJ_PIXEL[k];
      if (pk) this.pixel.get(pk);
      if (k === 'FIREBALL') this.pixel.get('fireRing');
      if (k === 'FROST_NOVA') this.pixel.prepare(['frostNova', 'iceRoot']);
      if (k === 'ICE_NEEDLE') this.pixel.get('freeze');
      if (k === 'THUNDER_ORB') this.pixel.get('plasmaBlast');
    }
    if (has('BURN') && has('WIND')) this.pixel.prepare(['fireTornado', 'fireRing']);
    if (has('CHILL') && has('THUNDER')) this.pixel.get('iceShatter');
    if (has('BURN') && has('THUNDER')) this.pixel.get('thunderclap');
    if (has('CHILL') && has('WIND')) this.pixel.get('blizzard');
  }


  /** Called once per auxiliary martial-art cast. */
  public spawnCast(
    fx: MartialFxKind,
    x: number,
    y: number,
    angle: number,
    radius: number,
    star: number,
    color: number,
    accent: number,
    duration = 0,
    isEcho = false
  ): void {
    const big = star === 3;
    switch (fx) {
      case 'FLAME_LOTUS': {
        // 이십사수매화검법: the blade scrawls a zigzag of plum sword-qi across the spot, shedding petals at
        // every turn. ★3 adds turns; its echo comes back wider, scrawled across the first at a right angle.
        const a0 = isEcho ? angle + Math.PI * 0.5 : angle;
        this.spawnBurst(B_PLUM_ZIGZAG, x, y, a0 + (Math.random() - 0.5) * 0.5, radius, star, color, accent, PLUM_DURATION, false);
        break;
      }

      case 'WHIRLWIND':
        // 태극혜검진: an ink taiji turning under the feet while a black and a white crescent of sword-qi chase
        // each other round the body, for as long as the whirl keeps hitting. Casts overlap seamlessly.
        this.spawnBurst(B_TAIJI, x, y, 0, radius, star, color, accent, Math.max(0.8, duration + 0.15), true);
        break;

      case 'FROST_NOVA': {
        // pixelfx frost nova: crystals erupting in a ring from the feet outward
        this.pixel.play('frostNova', x, y, radius / 104, big ? 1.0 : 0.85, 0, false, false, 0, 0, true);
        break;
      }

      case 'ICE_NEEDLE':
        // 만천화우: a frost arc opens over the head like a fan, where the needles appear
        this.spawnBurst(B_NEEDLE_FAN, x, y, 0, NEEDLE_FAN_R, star, FROST_WHITE, FROST_EDGE, 0.36, true);
        for (let i = 0; i < (big ? 10 : 6); i++) {
          const f = (Math.random() - 0.5) * NEEDLE_FAN_SPREAD;
          this.emit(TEX_SNOW, x + Math.sin(f) * NEEDLE_FAN_R, y + NEEDLE_HEAD_Y - Math.cos(f) * 20, (Math.random() - 0.5) * 30, 10 + Math.random() * 20, 0.5 + Math.random() * 0.3, 0.35 + Math.random() * 0.2, 0.1, FROST_WHITE, 0.9, 0.97, 0, (Math.random() - 0.5) * 3);
        }
        break;

      case 'WIND_CRESCENT': {
        // 무영쾌검·일섬: no flare — just a flick of ink thrown back off the draw
        for (let i = 0; i < (big ? 7 : 5); i++) {
          const a = angle + Math.PI + (Math.random() - 0.5) * 1.6;
          const sp = 60 + Math.random() * 140;
          this.emit(TEX_INK, x + Math.cos(angle) * 18, y + Math.sin(angle) * 18, Math.cos(a) * sp, Math.sin(a) * sp, 0.25 + Math.random() * 0.2, 0.22 + Math.random() * 0.12, 0.05, INK, 0.8, 0.88, 0, 0);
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

  /**
   * Primary weapon swing / just-dodge counter as a pixelfx melee arc, turned to face `angle`.
   * Returns false for kinds without one (the overdrive aura keeps its brush trail).
   */
  public spawnSlash(
    kind: 'PRIMARY' | 'COUNTER' | 'AURA',
    weaponId: string,
    x: number,
    y: number,
    angle: number,
    radius: number,
    comboStep = 0
  ): boolean {
    if (kind === 'COUNTER') {
      this.pixel.play('spinCounter', x, y, radius / 62, 0.42, 0, false, true, this.playerX, this.playerY);
      return true;
    }
    if (kind !== 'PRIMARY') return false;
    const s = PRIMARY_SLASH[weaponId] ?? PRIMARY_SLASH.saber;
    const fx = this.pixel.get(s.key);
    // facing left, mirror the swing instead of turning it upside down; the 연타's second swing
    // sweeps back the other way, the third (finisher) reaches a little further
    const mirror = (Math.cos(angle) < 0) !== (comboStep === 1);
    const rot = mirror ? angle - Math.PI + fx.aimAngle : angle - fx.aimAngle;
    this.pixel.play(s.key, x, y, (radius / s.reach) * (comboStep === 2 ? 1.12 : 1), 0.3, rot, mirror, false, 0, 0, false, s.squash, angle);
    if (weaponId === 'fist' && comboStep === 2) {
      // 정권 finisher: the 권풍 bursts at the end of its reach
      const ex = x + Math.cos(angle) * radius * 0.85;
      const ey = y + Math.sin(angle) * radius * 0.85;
      this.pixel.play('critHit', ex, ey, 1.1, 0.4);
    }
    return true;
  }

  /** ★3 side effects: freeze, root, chain lightning, orb blast. */
  public spawnEffect(kind: EffectVisualKind, x: number, y: number, x2: number, y2: number, radius: number): void {
    switch (kind) {
      case 'SKY_BOLT': {
        // 구천뇌격: a jagged violet bolt from the sky onto the target, with a crackling knot
        const k = this.chainCursor * 5;
        this.chainCursor = (this.chainCursor + 1) % MAX_CHAIN_ARCS;
        this.chainArcs[k] = x;
        this.chainArcs[k + 1] = y;
        this.chainArcs[k + 2] = x2;
        this.chainArcs[k + 3] = y2;
        this.chainArcs[k + 4] = 0.0001;
        this.pixel.play('zapHit', x2, y2, 0.95, 0.35);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const sp = 80 + Math.random() * 120;
          this.emit(TEX_GLOW, x2, y2, Math.cos(a) * sp, Math.sin(a) * sp, 0.25, 0.4, 0.05, i % 2 ? THUNDER_WHITE : 0x7b4b94, 0.95, 0.88, 0, 0);
        }
        return;
      }
      case 'POOL':
        // 화염독장: the burning poison pool spreading on the floor, lasting its whole life (x2 = seconds)
        this.pixel.play('fireRing', x, y, radius / 92, Math.max(0.8, x2), 0, false, false, 0, 0, true);
        return;
      case 'POOL_TICK':
        // embers and dark poison smoke boiling up inside the pool
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * TAU;
          const d = Math.random() * radius * 0.85;
          const px = x + Math.cos(a) * d;
          const py = y + Math.sin(a) * d * 0.55;
          const ember = i % 3 !== 2;
          this.emit(ember ? TEX_GLOW : TEX_INK, px, py, (Math.random() - 0.5) * 16, -40 - Math.random() * 40, 0.5 + Math.random() * 0.3, ember ? 0.38 : 0.3, 0.06, ember ? (i % 2 ? 0xb81d13 : EMBER_GOLD) : 0x2a1414, 0.85, 0.96, -20, 0);
        }
        return;
      case 'PLUM': {
        // 매화검법 꽃보라: a soft pink flash, petals blown out of the strike that then flutter down, more
        // drifting in from above, and a few whole blossoms (x2 = 1: ★3 — a far denser storm and a bright core)
        const big = x2 === 1;
        this.emit(TEX_GLOW, x, y, 0, 0, 0.24, big ? 3.4 : 2.5, 0.6, 0xffb3c0, 0.55, 1, 0, 0);
        const burst = big ? 30 : 18;
        for (let i = 0; i < burst; i++) {
          const a = Math.random() * TAU;
          const sp = radius * (1.6 + Math.random() * 1.8);
          this.emitPetal(TEX_PETAL, x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 60, 1.3 + Math.random() * 0.9, 0.85 + Math.random() * 0.45, PETAL_TINTS[i % PETAL_TINTS.length]);
        }
        const rain = big ? 16 : 8;
        for (let i = 0; i < rain; i++) {
          this.emitPetal(
            TEX_PETAL,
            x + (Math.random() - 0.5) * radius * 2.2,
            y - radius * (0.2 + Math.random() * 0.6),
            (Math.random() - 0.5) * 40,
            -30 - Math.random() * 40,
            1.5 + Math.random() * 0.8,
            0.8 + Math.random() * 0.35,
            PETAL_TINTS[(i + 2) % PETAL_TINTS.length]
          );
        }
        const flowers = big ? 6 : 2;
        for (let i = 0; i < flowers; i++) {
          const a = Math.random() * TAU;
          const d = Math.random() * radius * 0.6;
          this.emitPetal(TEX_BLOSSOM, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, Math.cos(a) * 60, Math.sin(a) * 40 - 50, 1.2 + Math.random() * 0.5, big ? 1.25 : 1.05, i % 2 ? 0xffc4d0 : 0xfff0f3);
        }
        if (big) this.pixel.play('critHit', x, y, 1.3, 0.45);
        return;
      }
      case 'DEFLECT':
        // 태극혜검진 ★3: an enemy shot swallowed by the qi wall leaves a small ink ripple
        this.spawnBurst(B_RIPPLE, x, y, 0, radius, 3, INK, PAPER_WHITE, 0.32, false);
        return;
      case 'FREEZE':
        // an ice block crystallising round the target, standing on its feet
        this.pixel.play('freeze', x, y + radius * 0.8, (radius / 15) * 0.55, 0.8);
        break;
      case 'ROOT':
        this.pixel.play('iceRoot', x - radius * 1.1, y + radius * 0.8, radius / 22, 0.9, 0, false, false, 0, 0, true);
        break;
      case 'ORB_BLAST': {
        if (x2 === 1) {
          // fire lob impact (화염독장): a quick ring of flame
          this.pixel.play('fireRing', x, y, radius / 92, 0.45, 0, false, false, 0, 0, true);
          break;
        }
        const fx = this.pixel.get('plasmaBlast');
        this.pixel.play('plasmaBlast', x, y, (radius * 2.2) / fx.width, 0.45);
        break;
      }
      case 'CHAIN': {
        const k = this.chainCursor * 5;
        this.chainCursor = (this.chainCursor + 1) % MAX_CHAIN_ARCS;
        this.chainArcs[k] = x;
        this.chainArcs[k + 1] = y;
        this.chainArcs[k + 2] = x2;
        this.chainArcs[k + 3] = y2;
        this.chainArcs[k + 4] = 0.0001;
        this.pixel.play('zapHit', x2, y2, 0.5, 0.3);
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
      case 'fire_wind_chain':
        // 화풍연환: a fire whirl roars up out of a ring of flame
        this.pixel.play('fireRing', x, y, radius / 92, 0.75, 0, false, false, 0, 0, true);
        this.pixel.play('fireTornado', x, y + 10, (radius * 0.9) / 82, 1.0);
        break;
      case 'ice_thunder_shatter':
        // 빙뢰파쇄: the frozen target bursts into shards, a zap knot at the core
        this.pixel.play('iceShatter', x, y + 20, (radius * 1.1) / 178, 0.75);
        this.pixel.play('zapHit', x, y, 0.8, 0.4);
        break;
      case 'thunder_fire_burst':
        // 뇌화폭렬: a fiery thunderclap dome
        this.pixel.play('thunderclap', x, y + 20, (radius * 2) / 250, 0.7);
        break;
      case 'ice_wind_blizzard': {
        // 빙풍한파: a blizzard vortex thrown ahead along the cone
        const bx = x + Math.cos(angle) * radius * 0.45;
        const by = y + Math.sin(angle) * radius * 0.45;
        this.pixel.play('blizzard', bx, by + 30, (radius * 1.1) / 96, 0.85);
        break;
      }
    }
    void color;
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
        // a quick ink cross-cut across the target
        this.addCut(CUT_HIT, x, y, angle + Math.PI * 0.5 + 0.4, isCrit ? 54 : 44, CUT_HIT_LIFE, isCrit ? 9 : 7);
        break;
      default:
        break;
    }
    if (element === 'THUNDER') this.pixel.play('zapHit', x, y, 0.45, 0.32, angle);
    if (isCrit) {
      this.emit(TEX_GLOW, x, y, 0, 0, 0.14, 2.4, 0.6, PAPER_WHITE, 0.95, 1, 0, 0);
      this.pixel.play('critHit', x, y, 0.5, 0.36);
    } else if (element === 'NONE') {
      this.pixel.play('hitSpark', x, y, 0.45, 0.24, angle);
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
    this.pixel.clear();
    this.chainArcs.fill(0);
    this.groundGfx.clear();
    this.cuts.fill(0);
    this.lineLive.fill(0);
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
    this.groundGfx.clear();

    this.updateProjectiles(projectiles);
    this.updateChainArcs(dt);
    this.updateCuts(dt);
    this.updateStatusAmbience(dt, enemies);
    this.updateBursts(dt);
    this.updateParticles(dt);
    this.pixel.update(dt, playerX, playerY);
  }

  private updateProjectiles(projectiles: readonly ProjectileRenderView[]): void {
    const g = this.trailGfx;
    const n = Math.min(projectiles.length, this.projSprites.length);
    let orbCount = 0;

    for (let i = 0; i < n; i++) {
      const p = projectiles[i];
      const sp = this.projSprites[i];
      const live = this.lineLive[i];
      if (
        live !== 0 &&
        (!p.active ||
          p.fx !== (live === LIVE_LINE ? 'WIND_CRESCENT' : 'ICE_NEEDLE') ||
          p.age < this.lineState[i * LINE_STRIDE + 4])
      ) {
        // it ended (or its slot was reused): a flash leaves its cut hanging in the air, a needle an ice flower
        this.lineLive[i] = 0;
        const k = i * LINE_STRIDE;
        const ls = this.lineState;
        if (live === LIVE_LINE) {
          this.addCut(CUT_LINE, ls[k], ls[k + 1], ls[k + 2], ls[k + 3], CUT_LINE_LIFE, ls[k + 5]);
        } else {
          const big = ls[k + 5] === 3;
          this.spawnBurst(B_FROST_FLOWER, ls[k + 2], ls[k + 3], ls[k], big ? 30 : 22, ls[k + 5], FROST_WHITE, FROST_EDGE, 0.5, false);
        }
      }
      if (!p.active) {
        sp.visible = false;
        continue;
      }

      if (this.projKinds[i] !== p.fx) {
        this.projKinds[i] = p.fx;
        const pk = PROJ_PIXEL[p.fx];
        const baked = pk ? this.pixel.get(pk) : null;
        this.projPixel[i] = baked;
        sp.texture = baked ? baked.frames[0] : this.projTextures[p.fx];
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
        if (baked) sp.anchor.set(baked.anchorX, baked.anchorY);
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

      const baked = this.projPixel[i];
      if (baked) {
        sp.texture = this.pixel.loopFrame(baked, p.age + p.seed * 3);
        sp.scale.set(base * (PROJ_PIXEL_SCALE[p.fx] ?? 1));
        if (p.fx === 'THUNDER_ORB') {
          sp.rotation = 0;
          if (orbCount < this.orbIdx.length) this.orbIdx[orbCount++] = i;
        }
        continue;
      }

      switch (p.fx) {
        case 'ICE_NEEDLE': {
          sp.visible = false;
          this.drawNeedle(g, p, i);
          break;
        }
        case 'WIND_CRESCENT': {
          // 무영쾌검·일섬: a brush line cut from the draw point to a white blade-light tip
          sp.visible = false;
          const sx = p.x - p.vx * p.age;
          const sy = p.y - p.vy * p.age;
          const hw = p.star === 3 ? 11 : p.star === 2 ? 9 : 8;
          this.drawFlashLine(g, sx, sy, p.x, p.y, dx, dy, nx, ny, hw, p.color, p.accentColor, 1, true);
          const k = i * LINE_STRIDE;
          const ls = this.lineState;
          ls[k] = sx;
          ls[k + 1] = sy;
          ls[k + 2] = p.x;
          ls[k + 3] = p.y;
          ls[k + 4] = p.age;
          ls[k + 5] = hw;
          this.lineLive[i] = LIVE_LINE;
          if (Math.random() < 0.35) {
            // ink spitting off the edge of the cut
            const side = Math.random() < 0.5 ? -1 : 1;
            const sp2 = 40 + Math.random() * 70;
            this.emit(TEX_INK, p.x - dx * 20, p.y - dy * 20, nx * side * sp2 - dx * 30, ny * side * sp2 - dy * 30, 0.3, 0.16 + Math.random() * 0.1, 0.04, p.color, 0.75, 0.9, 0, 0);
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

  /**
   * 무영쾌검 brush line from (sx, sy) to the head: a faint ink wash, an ink wedge swelling from nothing at the
   * tail to `hw` near the head, a paper-white core along its front half and (in flight) a white blade-light tip.
   */
  private drawFlashLine(
    g: Graphics,
    sx: number,
    sy: number,
    hx: number,
    hy: number,
    ux: number,
    uy: number,
    nx: number,
    ny: number,
    hw: number,
    color: number,
    accent: number,
    alpha: number,
    tip: boolean
  ): void {
    const bx = hx - ux * 18;
    const by = hy - uy * 18;
    const tl = tip ? 34 : 8;
    for (let pass = 0; pass < 2; pass++) {
      const w = pass === 0 ? hw * 2.4 : hw;
      g.moveTo(sx, sy);
      g.lineTo(bx + nx * w, by + ny * w);
      g.lineTo(hx + ux * tl, hy + uy * tl);
      g.lineTo(bx - nx * w, by - ny * w);
      g.closePath();
      this.fl(g, color, (pass === 0 ? 0.16 : 0.92) * alpha);
    }
    g.moveTo(sx + (hx - sx) * 0.45, sy + (hy - sy) * 0.45);
    g.lineTo(hx + ux * (tl - 10), hy + uy * (tl - 10));
    this.st(g, Math.max(1.5, hw * 0.3), accent, 0.95 * alpha);
    if (tip) {
      // the blade-light: a long white lens inside the ink head of the cut
      g.moveTo(hx - ux * 70, hy - uy * 70);
      g.lineTo(hx + nx * hw * 0.62, hy + ny * hw * 0.62);
      g.lineTo(hx + ux * (tl - 4), hy + uy * (tl - 4));
      g.lineTo(hx - nx * hw * 0.62, hy - ny * hw * 0.62);
      g.closePath();
      this.fl(g, accent, alpha);
    }
  }

  /**
   * Adds a cut: CUT_LINE (x0, y0)→(x1, y1) is a finished 무영쾌검 line; CUT_HIT is a slash mark centred at
   * (x0, y0) along angle x1 with half-length y1.
   */
  private addCut(kind: number, x0: number, y0: number, x1: number, y1: number, life: number, hw: number): void {
    const k = this.cutCursor * CUT_STRIDE;
    this.cutCursor = (this.cutCursor + 1) % MAX_CUTS;
    const c = this.cuts;
    c[k] = kind;
    c[k + 1] = x0;
    c[k + 2] = y0;
    c[k + 3] = x1;
    c[k + 4] = y1;
    c[k + 5] = 0;
    c[k + 6] = life;
    c[k + 7] = hw;
    if (kind === CUT_LINE) {
      // a few ink drops flicked off along the cut as it parts
      const dx = x1 - x0;
      const dy = y1 - y0;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      for (let i = 0; i < 5; i++) {
        const f = 0.2 + Math.random() * 0.8;
        const side = i % 2 === 0 ? 1 : -1;
        const sp = 25 + Math.random() * 45;
        this.emit(TEX_INK, x0 + dx * f, y0 + dy * f, (-dy / d) * side * sp, (dx / d) * side * sp, 0.35 + Math.random() * 0.2, 0.18 + Math.random() * 0.1, 0.04, INK, 0.7, 0.9, 30, 0);
      }
    }
  }

  /** Lingering 무영쾌검 cuts part into two hairlines and fade; hit slashes flick open and vanish. */
  private updateCuts(dt: number): void {
    const g = this.trailGfx;
    const c = this.cuts;
    for (let i = 0; i < MAX_CUTS; i++) {
      const k = i * CUT_STRIDE;
      const kind = c[k];
      if (kind === 0) continue;
      c[k + 5] += dt;
      const t = c[k + 5] / c[k + 6];
      if (t >= 1) {
        c[k] = 0;
        continue;
      }
      const fade = 1 - t;
      const hw = c[k + 7];
      if (kind === CUT_LINE) {
        const x0 = c[k + 1];
        const y0 = c[k + 2];
        const x1 = c[k + 3];
        const y1 = c[k + 4];
        const dx = x1 - x0;
        const dy = y1 - y0;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const ux = dx / d;
        const uy = dy / d;
        const nx = -uy;
        const ny = ux;
        // the ink body thins away…
        this.drawFlashLine(g, x0, y0, x1, y1, ux, uy, nx, ny, hw * Math.sqrt(fade), INK, PAPER_WHITE, fade * fade, false);
        // …as the cut parts into two hairlines drifting apart
        const off = 2 + 9 * easeOutCubic(t);
        for (let s = -1; s <= 1; s += 2) {
          g.moveTo(x0 + nx * off * s * 0.3, y0 + ny * off * s * 0.3);
          g.lineTo(x1 + nx * off * s, y1 + ny * off * s);
        }
        this.st(g, 2.2, INK, 0.75 * fade);
      } else {
        // hit slash: snaps open to full length in the first third, then thins out
        const open = easeOutCubic(clamp01(t * 3));
        const a = c[k + 3];
        const half = c[k + 4] * open;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        const x = c[k + 1];
        const y = c[k + 2];
        const w = hw * fade;
        g.moveTo(x - ux * half, y - uy * half);
        g.lineTo(x - uy * w, y + ux * w);
        g.lineTo(x + ux * half, y + uy * half);
        g.lineTo(x + uy * w, y - ux * w);
        g.closePath();
        this.fl(g, INK, 0.9 * fade);
        g.moveTo(x - ux * half * 0.7, y - uy * half * 0.7);
        g.lineTo(x + ux * half * 0.7, y + uy * half * 0.7);
        this.st(g, 2, PAPER_WHITE, 0.95 * fade);
      }
    }
  }

  /** 벽력섬 ★3 chain: jagged violet bolts between hopped targets, re-jittered each frame, fading fast. */
  private updateChainArcs(dt: number): void {
    const a = this.chainArcs;
    for (let i = 0; i < MAX_CHAIN_ARCS; i++) {
      const k = i * 5;
      if (a[k + 4] <= 0) continue;
      a[k + 4] += dt;
      const life = a[k + 4];
      if (life >= CHAIN_ARC_LIFE) {
        a[k + 4] = 0;
        continue;
      }
      const fade = 1 - life / CHAIN_ARC_LIFE;
      const x0 = a[k];
      const y0 = a[k + 1];
      const dx = a[k + 2] - x0;
      const dy = a[k + 3] - y0;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = -dy / d;
      const ny = dx / d;
      const pts = this.boltPts;
      const segs = 7;
      for (let sgi = 0; sgi <= segs; sgi++) {
        const f = sgi / segs;
        const jit = sgi === 0 || sgi === segs ? 0 : (Math.random() - 0.5) * 22;
        pts[sgi * 2] = x0 + dx * f + nx * jit;
        pts[sgi * 2 + 1] = y0 + dy * f + ny * jit;
      }
      this.strokePolyline(pts, segs, 7, 0x7b4b94, 0.4 * fade);
      this.strokePolyline(pts, segs, 2, THUNDER_WHITE, 0.95 * fade);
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
  ): FxBurst | null {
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
      b.step = 0;
      b.followPlayer = followPlayer;
      // Field effects lie on the ground under the characters; explosions bloom above them
      b.gfx.visible = true;
      b.gfx.alpha = 1;
      b.gfx.position.set(x, y);
      b.gfx.rotation = 0;
      this.drawBurst(b);
      return b;
    }
    return null;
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
    if (b.kind === B_MUZZLE) this.drawMuzzle(g, b, t);
    else if (b.kind === B_PLUM_ZIGZAG) this.drawPlumZigzag(g, b, t);
    else if (b.kind === B_TAIJI) this.drawTaiji(g, b);
    else if (b.kind === B_RIPPLE) this.drawRipple(g, b, t);
    else if (b.kind === B_NEEDLE_FAN) this.drawNeedleFan(g, b, t);
    else if (b.kind === B_FROST_FLOWER) this.drawFrostFlower(g, b, t);
  }

  /** 만천화우 cast: a thin frost arc fanning open over the head, with glints along it. */
  private drawNeedleFan(g: Graphics, b: FxBurst, t: number): void {
    const open = easeOutCubic(clamp01(t / 0.4));
    const fade = 1 - clamp01((t - 0.4) / 0.6);
    const half = NEEDLE_FAN_SPREAD * 0.5 * open;
    const segs = 12;
    for (let pass = 0; pass < 2; pass++) {
      for (let s = 0; s <= segs; s++) {
        const f = -half + (2 * half * s) / segs;
        const px = Math.sin(f) * b.radius;
        const py = NEEDLE_HEAD_Y - Math.cos(f) * 20;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      this.st(g, pass === 0 ? 5 : 1.6, pass === 0 ? b.accent : b.color, (pass === 0 ? 0.35 : 0.9) * fade);
    }
    const glints = b.star === 3 ? 6 : 4;
    for (let k = 0; k < glints; k++) {
      const f = -half + (2 * half * (k + 0.5)) / glints;
      const px = Math.sin(f) * b.radius;
      const py = NEEDLE_HEAD_Y - Math.cos(f) * 20;
      const r = 3 + 3 * fade;
      g.moveTo(px - r, py);
      g.lineTo(px + r, py);
      g.moveTo(px, py - r);
      g.lineTo(px, py + r);
    }
    this.st(g, 1.4, b.color, 0.95 * fade);
  }

  /**
   * 만천화우 impact: a six-armed ice flower (arms with side twigs) snaps open, holds, then shatters into
   * shards. b.angle carries nothing; b.step marks the shatter.
   */
  private drawFrostFlower(g: Graphics, b: FxBurst, t: number): void {
    const grow = easeOutCubic(clamp01(t / 0.3));
    const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    const r = b.radius * grow;
    const rot = b.seed * TAU;
    if (t >= 0.6 && b.step === 0) {
      b.step = 1;
      for (let i = 0; i < (b.star === 3 ? 9 : 6); i++) {
        const a = rot + (i * TAU) / 6 + (Math.random() - 0.5) * 0.5;
        const sp = 90 + Math.random() * 120;
        this.emit(TEX_SHARD, b.x + Math.cos(a) * r * 0.6, b.y + Math.sin(a) * r * 0.6, Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + Math.random() * 0.15, 0.6, 0.2, i % 2 ? FROST_WHITE : b.accent, 0.95, 0.88, 120, (Math.random() - 0.5) * 10);
      }
    }
    if (fade <= 0) return;
    // pale core
    g.circle(0, 0, r * 0.32);
    this.fl(g, b.color, 0.75 * fade);
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < 6; k++) {
        const a = rot + (k * TAU) / 6;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        g.moveTo(0, 0);
        g.lineTo(ux * r, uy * r);
        // side twigs at 55% of the arm
        const bx = ux * r * 0.55;
        const by = uy * r * 0.55;
        for (let sd = -1; sd <= 1; sd += 2) {
          const ta = a + sd * 0.7;
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(ta) * r * 0.3, by + Math.sin(ta) * r * 0.3);
        }
      }
      this.st(g, pass === 0 ? 4.5 : 1.8, pass === 0 ? b.accent : b.color, (pass === 0 ? 0.75 : 1) * fade);
    }
  }

  /**
   * 만천화우 silver needle: it appears fanned out over the head and swoops down into its true flight line,
   * trailing a curved frost tail. Its path is analytic (straight flight + a decaying fan offset), so the
   * tail is sampled back along it with no stored history.
   */
  private drawNeedle(g: Graphics, p: ProjectileRenderView, slot: number): void {
    const big = p.star === 3;
    const fan = (p.seed - 0.5) * NEEDLE_FAN_SPREAD;
    const fx0 = Math.sin(fan) * NEEDLE_FAN_R;
    const fy0 = NEEDLE_HEAD_Y - Math.cos(fan) * 20;
    const pts = this.boltPts;
    const samples = 7;
    for (let j = 0; j <= samples; j++) {
      let a = p.age - j * 0.018;
      if (a < 0) a = 0;
      const e = 1 - clamp01(a / NEEDLE_SWOOP);
      const e2 = e * e;
      pts[j * 2] = p.x - p.vx * (p.age - a) + fx0 * e2;
      pts[j * 2 + 1] = p.y - p.vy * (p.age - a) + fy0 * e2;
    }
    const hx = pts[0];
    const hy = pts[1];
    let dx = hx - pts[2];
    let dy = hy - pts[3];
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.001) {
      dx = p.vx;
      dy = p.vy;
      d = Math.sqrt(dx * dx + dy * dy) || 1;
    }
    dx /= d;
    dy /= d;
    const nx = -dy;
    const ny = dx;

    // frost tail along the sampled path (head → back)
    g.moveTo(hx, hy);
    for (let j = 1; j <= samples; j++) g.lineTo(pts[j * 2], pts[j * 2 + 1]);
    this.st(g, big ? 5 : 3.5, FROST_EDGE, 0.2);
    g.moveTo(hx, hy);
    for (let j = 1; j <= samples - 2; j++) g.lineTo(pts[j * 2], pts[j * 2 + 1]);
    this.st(g, 1.3, FROST_WHITE, 0.85);

    // the needle: a long thin diamond, icy edge, white spine
    const len = big ? 44 : 32;
    const w = big ? 3.4 : 2.3;
    const tx = hx + dx * len * 0.3;
    const ty = hy + dy * len * 0.3;
    const bx = hx - dx * len * 0.7;
    const by = hy - dy * len * 0.7;
    g.moveTo(bx, by);
    g.lineTo(hx + nx * w, hy + ny * w);
    g.lineTo(tx, ty);
    g.lineTo(hx - nx * w, hy - ny * w);
    g.closePath();
    this.fl(g, FROST_WHITE, 0.98);
    this.st(g, 1.3, FROST_EDGE, 0.95);
    g.moveTo(bx + dx * len * 0.2, by + dy * len * 0.2);
    g.lineTo(tx - dx * 3, ty - dy * 3);
    this.st(g, 1.1, 0xffffff, 1);

    if (Math.random() < 0.3) {
      this.emit(TEX_SNOW, hx - dx * 10, hy - dy * 10, nx * (Math.random() - 0.5) * 50, ny * (Math.random() - 0.5) * 50 + 10, 0.4, 0.3, 0.08, FROST_WHITE, 0.85, 0.95, 0, (Math.random() - 0.5) * 4);
    }

    const k = slot * LINE_STRIDE;
    const ls = this.lineState;
    ls[k] = Math.atan2(dy, dx);
    ls[k + 1] = 0;
    ls[k + 2] = hx + dx * len * 0.2;
    ls[k + 3] = hy + dy * len * 0.2;
    ls[k + 4] = p.age;
    ls[k + 5] = p.star;
    this.lineLive[slot] = LIVE_NEEDLE;
  }

  /**
   * 태극혜검진 — under the feet, a flat ink taiji (S-curve, filled yin half, two eyes) turning slowly; round the
   * body, a black and a white crescent of sword-qi chasing each other on the hit radius, shedding flecks.
   * ★3 adds the turning dashed qi wall that swallows shots. Spin comes from the shared clock, so a fresh cast
   * fading in over the last one draws on top of it exactly.
   */
  private drawTaiji(g: Graphics, b: FxBurst): void {
    const fadeIn = clamp01(b.age / TAIJI_FADE_IN);
    const fadeOut = clamp01((b.duration - b.age) / TAIJI_FADE_OUT);
    const a = fadeIn * fadeOut;
    if (a <= 0) return;
    const R = b.radius;
    const big = b.star === 3;

    // floor taiji, drawn into the shared ground layer in world space
    const gg = this.groundGfx;
    const ox = b.x;
    const oy = b.y + 2;
    const tr = R * 0.58;
    const rot = -this.time * 1.4;
    gg.ellipse(ox, oy, tr, tr * TAIJI_SQUASH);
    this.fl(gg, PAPER_WHITE, 0.45 * a);
    this.taijiPath(gg, ox, oy, tr, rot);
    this.fl(gg, INK, 0.42 * a);
    gg.ellipse(ox, oy, tr, tr * TAIJI_SQUASH);
    this.st(gg, 2.6, INK, 0.55 * a);
    gg.ellipse(ox, oy, tr * 1.12, tr * 1.12 * TAIJI_SQUASH);
    this.st(gg, 1, INK, 0.22 * a);
    // the two eyes: a pale dot in the ink half, an ink dot in the pale half
    for (let e = 0; e < 2; e++) {
      const ea = rot + (e === 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      gg.ellipse(ox + Math.cos(ea) * tr * 0.5, oy + Math.sin(ea) * tr * 0.5 * TAIJI_SQUASH, tr * 0.14, tr * 0.14 * TAIJI_SQUASH);
      this.fl(gg, e === 0 ? PAPER_WHITE : INK, (e === 0 ? 0.85 : 0.5) * a);
    }

    // the chasing crescents, at waist height on the hit radius
    const cy = -30;
    const orbit = R * 0.92;
    const head0 = this.time * TAIJI_SPIN;
    const sweep = big ? 2.2 : 1.9;
    const segs = 14;
    const baseW = big ? 15 : 13;
    for (let c = 0; c < 2; c++) {
      const head = head0 + c * Math.PI;
      const white = c === 1;
      // one tapered ribbon: outer edge from head to tail, inner edge back; thick at the head, a hair at the tail
      for (let side = 0; side < 2; side++) {
        for (let k = 0; k <= segs; k++) {
          const f = side === 0 ? k / segs : 1 - k / segs;
          const ang = head - sweep * f;
          const half = (baseW * (1 - f) * (1 - f) + 0.6) * 0.5 * (side === 0 ? 1 : -1);
          const rr = orbit + half;
          const px = Math.cos(ang) * rr;
          const py = cy + Math.sin(ang) * rr * TAIJI_SQUASH;
          if (side === 0 && k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
      }
      g.closePath();
      if (white) {
        // the white crescent gets an ink rim so it reads on the hanji
        this.fl(g, b.accent, 0.95 * a);
        this.st(g, 1.3, INK, 0.6 * a);
      } else {
        this.fl(g, INK, 0.9 * a);
      }
      // flecks thrown off the head of each crescent
      if (Math.random() < 0.3) {
        const hx = b.x + Math.cos(head) * orbit;
        const hy = b.y + cy + Math.sin(head) * orbit * TAIJI_SQUASH;
        const tx = -Math.sin(head);
        const ty = Math.cos(head) * TAIJI_SQUASH;
        const sp = 90 + Math.random() * 80;
        this.emit(white ? TEX_GLOW : TEX_INK, hx, hy, tx * sp + Math.cos(head) * 30, ty * sp, 0.3, white ? 0.3 : 0.2, 0.04, white ? b.accent : INK, 0.85, 0.9, 0, 0);
      }
    }
    // faint inner swirl linking the two, so it reads as one taiji motion
    for (let c = 0; c < 2; c++) {
      const h = head0 * 0.7 + c * Math.PI + 0.6;
      g.moveTo(Math.cos(h) * orbit * 0.55, cy + Math.sin(h) * orbit * 0.55 * TAIJI_SQUASH);
      for (let s = 1; s <= 8; s++) {
        const f = s / 8;
        const ang = h - f * 1.6;
        const rr = orbit * (0.55 + 0.35 * f);
        g.lineTo(Math.cos(ang) * rr, cy + Math.sin(ang) * rr * TAIJI_SQUASH);
      }
      this.st(g, 1.4, c === 0 ? INK : b.accent, 0.35 * a);
    }

    if (big) {
      // ★3 qi wall: a turning dashed ring at the edge that swallows shots
      const dashes = 18;
      const off = -this.time * 2.2;
      for (let d = 0; d < dashes; d++) {
        const d0 = off + (d / dashes) * TAU;
        const d1 = d0 + (TAU / dashes) * 0.55;
        gg.moveTo(ox + Math.cos(d0) * R, b.y + Math.sin(d0) * R * TAIJI_SQUASH);
        for (let s = 1; s <= 3; s++) {
          const da = d0 + ((d1 - d0) * s) / 3;
          gg.lineTo(ox + Math.cos(da) * R, b.y + Math.sin(da) * R * TAIJI_SQUASH);
        }
      }
      this.st(gg, 2, INK, 0.4 * a);
    }
  }

  /** The yin half of a flat taiji at (ox, oy): big half-disc plus the two small half-discs of the S-curve. */
  private taijiPath(g: Graphics, ox: number, oy: number, r: number, rot: number): void {
    const n = 20;
    const sq = TAIJI_SQUASH;
    const ux = Math.cos(rot);
    const uy = Math.sin(rot);
    // outer arc: from +u through the left side to −u
    for (let i = 0; i <= n; i++) {
      const ang = rot + (Math.PI * i) / n;
      const px = ox + Math.cos(ang) * r;
      const py = oy + Math.sin(ang) * r * sq;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    // small arc centred at −u/2 bulging out, back to the centre
    for (let i = 1; i <= n; i++) {
      const ang = rot + Math.PI + (Math.PI * i) / n;
      g.lineTo(ox - ux * r * 0.5 + Math.cos(ang) * r * 0.5, oy + (-uy * r * 0.5 + Math.sin(ang) * r * 0.5) * sq);
    }
    // small arc centred at +u/2 bulging in, back to +u
    for (let i = 1; i <= n; i++) {
      const ang = rot + Math.PI - (Math.PI * i) / n;
      g.lineTo(ox + ux * r * 0.5 + Math.cos(ang) * r * 0.5, oy + (uy * r * 0.5 + Math.sin(ang) * r * 0.5) * sq);
    }
    g.closePath();
  }

  /** ★3 deflect: an ink ring with a pale inner ring, opening and fading. */
  private drawRipple(g: Graphics, b: FxBurst, t: number): void {
    const r = b.radius * (0.4 + 0.9 * easeOutCubic(t));
    const fade = 1 - t;
    g.ellipse(0, 0, r, r * TAIJI_SQUASH);
    this.st(g, 3 * fade + 0.8, b.color, 0.8 * fade);
    g.ellipse(0, 0, r * 0.6, r * 0.6 * TAIJI_SQUASH);
    this.st(g, 1.6, b.accent, 0.9 * fade);
  }

  /**
   * 이십사수매화검법 — a zigzag of sword-qi scrawled across the strike in a blink: a crimson brush stroke
   * with a blossom-pink core, thickest mid-stroke, a glint at every turn where petals are shed. It holds,
   * then thins and fades.
   */
  private drawPlumZigzag(g: Graphics, b: FxBurst, t: number): void {
    const turns = PLUM_TURNS[b.star - 1] ?? 6;
    const pts = this.zigPts;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const halfL = b.radius * 0.95;
    const w = b.radius * 0.42;
    for (let i = 0; i <= turns; i++) {
      const h1 = hash01(b.seed, i);
      const h2 = hash01(b.seed, i + 31);
      const u = -halfL + (2 * halfL * i) / turns + (h1 - 0.5) * halfL * 0.14;
      let v = (i % 2 === 0 ? -1 : 1) * w * (0.7 + 0.5 * h2);
      if (i === 0 || i === turns) v *= 0.45;
      pts[i * 2] = ca * u - sa * v;
      pts[i * 2 + 1] = (sa * u + ca * v) * 0.85; // slight floor foreshortening
    }

    const drawK = clamp01(t / PLUM_DRAW_T);
    const head = drawK * turns; // segments drawn so far (fractional)
    const fade = t <= PLUM_DRAW_T ? 1 : 1 - (t - PLUM_DRAW_T) / (1 - PLUM_DRAW_T);
    const thin = 0.35 + 0.65 * fade;

    // shed petals at each turn the stroke has passed
    const passed = Math.floor(head);
    while (b.step < passed && b.step < turns) {
      b.step++;
      const k = b.step * 2;
      const px = b.x + pts[k];
      const py = b.y + pts[k + 1];
      const n = b.star === 3 ? 3 : 2;
      for (let j = 0; j < n; j++) {
        const a = Math.random() * TAU;
        const sp = 70 + Math.random() * 110;
        this.emitPetal(TEX_PETAL, px, py, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 40, 1.1 + Math.random() * 0.7, 0.8 + Math.random() * 0.35, PETAL_TINTS[(b.step + j) % PETAL_TINTS.length]);
      }
    }

    // three passes: soft blossom-pink bloom → crimson brush → thin white edge of the blade-light
    const starW = b.star === 3 ? 1.25 : 1;
    for (let pass = 0; pass < 3; pass++) {
      const baseW = pass === 0 ? 20 : pass === 1 ? 9 : 1.8;
      const col = pass === 0 ? b.accent : pass === 1 ? b.color : PAPER_WHITE;
      const alpha = (pass === 0 ? 0.22 : pass === 1 ? 0.95 : 0.9) * fade;
      for (let s = 0; s < turns; s++) {
        if (s >= head) break;
        const f = Math.min(1, head - s);
        const x0 = pts[s * 2];
        const y0 = pts[s * 2 + 1];
        const x1 = x0 + (pts[s * 2 + 2] - x0) * f;
        const y1 = y0 + (pts[s * 2 + 3] - y0) * f;
        const taper = 0.4 + 0.6 * Math.sin((Math.PI * (s + 0.5)) / turns);
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        this.st(g, baseW * taper * thin * starW, col, alpha);
      }
    }

    // glints at the turns, flaring as the stroke passes and fading after
    for (let i = 1; i < turns; i++) {
      if (i > head) break;
      const since = t - (i / turns) * PLUM_DRAW_T;
      const gk = 1 - clamp01(since / 0.22);
      if (gk <= 0) continue;
      const gx = pts[i * 2];
      const gy = pts[i * 2 + 1];
      const r = 3 + 7 * gk;
      g.circle(gx, gy, r);
      this.fl(g, PAPER_WHITE, 0.85 * gk);
      g.moveTo(gx - r * 1.8, gy);
      g.lineTo(gx + r * 1.8, gy);
      g.moveTo(gx, gy - r * 1.8);
      g.lineTo(gx, gy + r * 1.8);
      this.st(g, 1.4, b.accent, 0.9 * gk);
    }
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

  /** A petal or blossom that bursts out with `v`, slows, then sways and tumbles down like a falling leaf. */
  private emitPetal(tex: number, x: number, y: number, vx: number, vy: number, life: number, scale: number, tint: number): void {
    // drag 0.94 per 1/60 s with this gravity settles into a gentle ~40 px/s fall
    const p = this.emit(tex, x, y, vx, vy, life, scale, scale * 0.8, tint, 0.95, 0.94, 150, (Math.random() - 0.5) * 3);
    if (!p) return;
    p.mode = 2;
    p.phase = Math.random() * TAU;
    p.swayW = 2.2 + Math.random() * 2.4;
    p.swayAmp = 22 + Math.random() * 30;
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
      } else if (p.mode === 2) {
        const d = Math.pow(p.drag, dragPow);
        p.vx *= d;
        p.vy *= d;
        p.vy += p.gravity * dt;
        p.phase += p.swayW * dt;
        p.x += (p.vx + Math.sin(p.phase) * p.swayAmp) * dt;
        p.y += p.vy * dt;
        // rock with the sway on top of a slow spin
        sp.rotation += (p.spin + Math.cos(p.phase) * 1.6) * dt;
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
      if (p.mode === 2) {
        // tumbling: the petal turns edge-on and back as it falls; it fades only near the end
        sp.scale.y *= 0.3 + 0.7 * Math.abs(Math.cos(p.phase * 1.3));
        sp.alpha = p.alpha0 * (k < 0.3 ? k / 0.3 : 1);
      } else {
        sp.alpha = p.alpha0 * (k < 0.6 ? k / 0.6 : 1);
      }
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

