import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { TextureFactory } from '@/core/TextureFactory';
import type { ElementType, MartialFxKind, SynergyId } from '@/data/martialArts';
import type { EffectVisualKind } from '@/systems/WeaponSystem';
import type { EnemyArchetypeId } from '@/data/enemies';
import { EnemyAnimator } from './EnemyAnimator';
import { PixelFxBank, PixelFxKey } from './PixelFxBank';
import { getFistFxAtlas } from './FistFxPainter';
import { getJiangshiTexture, JIANGSHI_H } from './JiangshiFxPainter';
import {
  getPalmFxAtlas,
  quantizePalmAngleIdx,
  quantizePalmFlipX,
  type PalmFxAtlas,
} from './PalmFxPainter';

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
  /** 만천화우: distance to the target when thrown (0 = flies flat) and flight progress 0..1 */
  arcD0: number;
  arcU: number;
  /** 어검술: seconds left circling the hero before launch (0 = flying) */
  orbitT: number;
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
/** Zigzag turns per stroke (★1 / ★2 / ★3) and the share of the burst's life spent drawing it. */
const PLUM_DURATION = 0.5;
/** plumFlurry's baked frame width (pixelfx dagger-flurry, cropped) */
const PLUM_FLURRY_W = 106;
const B_TAIJI = 5; // 태극혜검진: 발밑 태극 + 몸 주위를 쫓고 쫓기는 흑백 검기
const B_RIPPLE = 6; // 태극혜검진 ★3: 기류막이 삼킨 적 투사체 자리의 작은 파문
/** 태극 검기 angular speed (rad/s); driven by the shared clock so overlapping casts line up */
const TAIJI_SPIN = 7.5;
/** 2.5D: the whirl lies on the floor plane */
const TAIJI_SQUASH = 0.6;
/** 태극혜검진 ★3: tones of the dust whirled up by the wall of air */
const TAIJI_DUST = [0xb8a68a, 0x8a7b66, 0xd8ccb4, 0x6e6250];
const TAIJI_FADE_IN = 0.15;
const TAIJI_FADE_OUT = 0.3;
/** 태극 검기 height above the feet */
const TAIJI_CY = -30;
/** 구천뇌격 pixel strike: world scale of its native pixels and how long the baked window plays (s) */
const SKY_STRIKE_SCALE = 1.1;
const SKY_STRIKE_LIFE = 0.8;
/** 구천뇌격 storm cloud: how far above the strike its floor sits, its size and how long it hangs */
const SKY_CLOUD_LIFT = 0;
const SKY_CLOUD_SCALE = 1.8;
const SKY_CLOUD_LIFE = 1.0;
const B_SCORCH = 10;
const B_FIST = 11; // 백보신권·뇌전: 뇌전을 두른 권풍(주먹)이 날아가 첫 적에게 터짐
const B_SHOCK = 12; // 연쇄 번개에 맞은 적의 몸을 잠깐 타고 도는 전류
const B_PUNCH = 13; // 백보신권 시전: 주먹 끝에서 앞으로 터지는 충격파
const B_POOL = 15; // 혈천파쇄권: 바닥에 찍힌 장인(掌印)과 끓어오르는 혈기 장판 (픽셀아트)
/** 혈천파쇄권 palette (visual only): deep blood, bright blood, clotted-blood miasma */
const PALM_CRIMSON = 0x8e1218;
const PALM_EMBER = 0xe0403a;
const PALM_POISON = 0x561a26;
const FLAME_BODY = 0xc01c22;
const FLAME_CORE = 0xff8a80;
const B_PALM_FLASH = 16; // 혈천파쇄권 착탄: 픽셀아트 장인 충격파
/** 혈천파쇄권 throw: arc height (base + per px thrown, capped) and pixel sprite playback */
const PALM_ARC_BASE = 60;
const PALM_ARC_PER_PX = 0.35;
const PALM_ARC_MAX = 170;
const PALM_FLY_SCALE = 1.32;
const PALM_FLY_FPS = 14;
const POOL_BASE_FPS = 10;
const POOL_FIRE_FPS = 12;
/** 혈천파쇄권 pool rigs (one per live pool; MAX_POOLS in WeaponSystem is 12) */
const POOL_RIGS = 12;
const PALM_IMPACT_RIGS = 12;
const PALM_SHADOW_POOL = 24;
const PALM_GHOST_POOL = 48;
const B_ENSO = 14; // 어검술 시전: 비검이 나타나는 자리에 한 붓에 그어지는 원상(圓相)
/** 어검술 ink trail: points kept per sword (one per frame), ribbon width at the sword */
const SWORD_TRAIL_N = 12;
const SWORD_TRAIL_W = 7;
/** 어검술 sword sprite size (the swords read too big next to the hero at 0.95; shrunk by 60%) */
const SWORD_SPRITE_SCALE = 0.95 * 0.4;
/** 어검술 ★3 dragon weave: side-to-side amplitude (px) and frequency (rad/s) once launched */
const SWORD_WEAVE_AMP = 13;
const SWORD_WEAVE_W = 13;
/** orbit radius the swords circle at (visual copy of the evo value, for the ensō) */
const SWORD_ORBIT_R = 54;
/** the orbit's vertical squash (visual copy of WeaponSystem's ORBIT_SQUASH) */
const ORBIT_SQUASH_FX = 0.55;
/** 백보신권 punch: total life, share of it spent flying, fist scale (pixel sprite, nearest) */
const FIST_LIFE = 0.44;
const FIST_FLY = 0.38;
const FIST_SCALE = 2.2;
/** 백보신권 flying fists on screen at once, and afterimages trailing each */
const FIST_RIGS = 4;
const FIST_GHOSTS = 3;
const SHOCK_LIFE = 0.36; // 구천뇌격: 벼락 맞은 바닥의 그을음과 갈라진 금 (서서히 식음)
const B_VENOM = 7; // 만천화우: 독침이 꽂힌 자리에 번지는 독 얼룩
const B_TORTOISE = 8; // 현무빙갑: 발밑 거북 등껍질 + 몸을 감싸는 서리 아우라, 등껍질이 터지며 서리 파동
/** 현무빙갑 barrier bubble (pixelfx divine-shield in ice ink) round the hero */
const ICE_SHIELD_SCALE = 1.45;
/** 어림파진창 황금 창기 · 황금 용 */
const SPEAR_GOLD_INK = 0x4a3008;
const SPEAR_GOLD_DEEP = 0x9a6b16;
const SPEAR_GOLD = 0xf0b81c;
const SPEAR_GOLD_PALE = 0xfff1a8;
/** 황금 용 body: segments, spacing (px), weave amplitude (px) and frequency */
const DRAGON_SEGS = 20;
const DRAGON_STEP = 11;
const DRAGON_AMP = 14;
const DRAGON_FREQ = 0.5;
/** 혈마강시진 강시: sprite scale, hop height (px) and rise time (matches WeaponSystem JS_RISE) */
const JIANGSHI_SCALE = 2.2;
const JIANGSHI_HOP_H = 34;
const JIANGSHI_RISE = 0.42;
const B_CHAIN_WHIRL = 17; // 금의포박쇄: 몸 주위를 믹서기 날처럼 고속 회전하는 거대 강철 철쇄 (★3 적열화)
/** 금의포박쇄 rig: spin (rad/s), floor squash, links per strand, backward sweep of a strand (rad), hand height */
const WHIRL_SPIN = 13;
const WHIRL_SQUASH = 0.5;
const WHIRL_LINKS = 11;
const WHIRL_SWEEP = 0.85;
const WHIRL_LIFT = 20;
/** cold steel: outline, body, highlight — and ★3 red-hot iron */
const STEEL_DARK = 0x1f2a35;
const STEEL_MID = 0x6f8496;
const STEEL_LIGHT = 0xd6e2ec;
const HOT_DARK = 0x3a0d06;
const HOT_MID = 0xc8431a;
const HOT_LIGHT = 0xffd27a;
const HOT_GLOW = 0xff6a1e;
const SPARK_TINTS = [0xfff2a8, 0xffd23a, 0xffa53a, 0xff7a1a];
const B_ICE_ROOT = 9; // 현무빙갑 ★3: 속박된 적의 발을 가두는 얼음 가시
/** 현무빙갑: radius round the hero's feet the frost motes rise from */
const AURA_RX = 30;
/** 현무빙갑: tortoise shell laid flat under the feet */
const GROUND_SHELL_R = 60;
const SHELL_BURST_T = 0.3; // fraction of the cast when the shell's rim cracks and the frost wave runs out
const ICE_BLUE = 0x4a89bc;
/** deeper ice ink for frost marks that must read on the bright paper (status flakes, frost hit shards) */
const ICE_INK_DEEP = 0x2c58aa;
const ICE_DEEP = 0x1d3b57;
/** 만천화우: needles leave the hand this high, arc this high per px thrown (capped), three to a throw */
const NEEDLE_HAND_Y = 40;
const NEEDLE_ARC_BASE = 90;
const NEEDLE_ARC_PER_PX = 0.45;
const NEEDLE_ARC_MAX = 240;
const NEEDLE_CLUSTER = 3;
const NEEDLE_LAG_PX = 24;
/** 독 palette (visual only) */
const VENOM_DARK = 0x1f3d1a;
const VENOM_GREEN = 0x3f8f2e;
const VENOM_LIME = 0xb6e86a;
const MAX_CHAIN_ARCS = 24;
const CHAIN_ARC_LIFE = 0.28;
/** chain arc slots: x1, y1, x2, y2, age, look */
const CHAIN_STRIDE = 6;
/** 'CHAIN' looks (EffectVisualEvent.radius): violet sky lightning, 백보신권 punch (first hop), 백보신권 blue hop */
const CHAIN_FX_FIST = 1;
/** lightning palettes per look: glow, body, core */
const THUNDER_GLOW = 0xc4820e;
const FIST_BLUE = 0x3a6fd8;
const FIST_PALE = 0xcfe2ff;
/** 무영쾌검·일섬 cuts: the line left in space once a flash ends, and the slash mark on each wind hit */
const MAX_CUTS = 24;
const CUT_STRIDE = 8; // kind, x0, y0, x1, y1, age, life, halfWidth
const CUT_LINE = 1;
const CUT_HIT = 2;
const CUT_LINE_LIFE = 0.4;
const CUT_HIT_LIFE = 0.22;
/** per projectile slot: tail x, tail y, head x, head y, last age, half width */
const LINE_STRIDE = 6;

/** pixelfx melee arcs per primary weapon, and the native reach each was baked with. */
// `squash` narrows the arc across the swing direction so the drawn crescent matches the weapon's hit cone
const PRIMARY_SLASH: Readonly<Record<string, { key: PixelFxKey; reach: number; squash: number }>> = {
  saber: { key: 'slashHeavy', reach: 96, squash: 0.6 },
  fist: { key: 'punchBlood', reach: 70, squash: 0.8 },
  spear: { key: 'thrustSteel', reach: 140, squash: 0.8 },
};

/** 주무기별 패링 · 파갑 일섬 · 심법 개방 pixelfx (only the equipped weapon's three are baked). */
const WEAPON_FX: Readonly<Record<string, { parry: PixelFxKey; brk: PixelFxKey; awaken: PixelFxKey }>> = {
  saber: { parry: 'parrySaber', brk: 'breakSaber', awaken: 'awakenSaber' },
  fist: { parry: 'parryFist', brk: 'breakFist', awaken: 'awakenFist' },
  spear: { parry: 'parrySpear', brk: 'breakSpear', awaken: 'awakenSpear' },
};
/** Hits and synergies are always possible, so they are baked when combat starts. */
const ALWAYS_PIXEL: readonly PixelFxKey[] = [
  'hitSpark',
  'critHit',
  'zapHit',
  'slashHeavy',
  'thrustSteel',
  'punchBlood',
];

// Visual-only palette (not balance data)
const INK = 0x1a1817;
const PAPER_WHITE = 0xfff5e4;
const EMBER_GOLD = 0xffb347;
const FROST_WHITE = 0xdff1ff;
const THUNDER_WHITE = 0xf1e4ff;
const THUNDER_GOLD = 0xf0b81c;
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
  /** per-kind progress flag (one-time events inside a burst's life) */
  step: number;
  /** B_POOL: the pool rig block it holds (static base Graphics + rim flame sprites), -1 = none */
  block: number;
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
  private readonly pixel: PixelFxBank;
  private readonly particleTextures: Texture[];
  private readonly projTextures: Record<MartialFxKind, Texture>;
  private readonly trailGfx: Graphics;
  /** Floor drawings shared by all bursts (태극 문양), under the characters; cleared every frame */
  private readonly groundGfx: Graphics;

  /** Scratch buffers for jagged lightning polylines and thunder-orb chaining */
  private readonly boltPts = new Float32Array(32);
  /** Scratch buffer for the 매화 zigzag vertices (local to the burst) */
  /** 벽력섬 ★3 chain arcs: x1, y1, x2, y2, age per slot */
  private readonly chainArcs = new Float32Array(MAX_CHAIN_ARCS * CHAIN_STRIDE);
  private chainCursor = 0;
  /** 무영쾌검 lingering cuts / hit slashes (see CUT_STRIDE) */
  private readonly cuts = new Float32Array(MAX_CUTS * CUT_STRIDE);
  private cutCursor = 0;
  /** 어검술 per-slot ink trail: ring of recent positions, its fill count / head, the age last seen, the launch age */
  private readonly swordTrail: Float32Array;
  private readonly swordTrailN: Uint8Array;
  private readonly swordTrailHead: Uint8Array;
  private readonly swordAge: Float32Array;
  private readonly swordLaunch: Float32Array;
  /** 무영쾌검 flashes in flight, per projectile slot — kept so the line can linger after the flash ends */
  private readonly lineState: Float32Array;
  private readonly lineLive: Uint8Array;

  private particleCursor = 0;
  private time = 0;
  /** seconds the 현무빙갑 ★3 guard has been up (fade-in) */
  private guardTime = 0;
  /** this frame's dt, for burst drawers that shed particles */
  private frameDt = 0;

  /** 태극혜검진 rig: prebuilt geometry, only turned / squashed / faded per frame (see updateTaijiRig) */
  /** 금의포박쇄: the half of the whirl behind the hero is drawn on the floor layer */
  private readonly chainBackG = new Graphics();
  private readonly taijiFloor = new Container();
  private readonly taijiFloorG = new Graphics();
  private readonly taijiRingG = new Graphics();
  private readonly taijiBlades = new Container();
  private readonly taijiBladesG = new Graphics();
  private readonly taijiSwirlG = new Graphics();
  private taijiBuiltR = -1;
  private taijiBuiltStar = 0;
  /** strongest visible 태극 cast this frame (filled by drawTaiji) */
  private taijiA = 0;
  private taijiR = 0;
  private taijiStar = 1;
  private taijiX = 0;
  private taijiY = 0;
  private taijiAccent = PAPER_WHITE;

  /** 현무빙갑 ★3 guard rig: prebuilt floor shell + two aura poses cross-faded (see updateGuard) */
  private readonly guardShellG = new Graphics();
  private guardBuilt = false;

  /**
   * 혈천파쇄권 pixel-art sprite pools (baked lazily by PalmFxPainter):
   * per live pool, one looping crater/palm-print sprite + one upright clustered-flame/miasma sprite,
   * plus pooled impact slam bursts, ground shadows, and flying palm afterimages (100% Zero-GC).
   */
  private palmFx: PalmFxAtlas | null = null;
  private readonly poolBaseSprites: Sprite[] = [];
  private readonly poolFireSprites: Sprite[] = [];
  private readonly poolRigUsed = new Uint8Array(POOL_RIGS);
  /** 백보신권 flying-fist rigs: per rig a glow, the fist and its afterimages (baked lazily on first punch) */
  private readonly fistRigUsed = new Uint8Array(FIST_RIGS);
  private readonly fistSprites: Sprite[] = [];
  private readonly fistGlows: Sprite[] = [];
  private fistReady = false;
  private readonly poolAngleIdx = new Uint8Array(POOL_RIGS);
  private readonly poolFlipX = new Int8Array(POOL_RIGS);
  private readonly poolFireVar = new Uint8Array(POOL_RIGS);
  private readonly poolImpactSprites: Sprite[] = [];
  private readonly poolImpactUsed = new Uint8Array(PALM_IMPACT_RIGS);
  private readonly palmShadowSprites: Sprite[] = [];
  private readonly palmGhostSprites: Sprite[] = [];
  private palmShadowUsed = 0;
  private palmGhostUsed = 0;
  private playerX = 0;
  private playerY = 0;

  constructor(
    groundLayer: Container,
    topLayer: Container,
    maxProjectiles = 180,
    maxParticles = 480,
    maxBursts = 48
  ) {
    this.lineState = new Float32Array(maxProjectiles * LINE_STRIDE);
    this.lineLive = new Uint8Array(maxProjectiles);
    this.swordTrail = new Float32Array(maxProjectiles * SWORD_TRAIL_N * 2);
    this.swordTrailN = new Uint8Array(maxProjectiles);
    this.swordTrailHead = new Uint8Array(maxProjectiles);
    this.swordAge = new Float32Array(maxProjectiles);
    this.swordLaunch = new Float32Array(maxProjectiles);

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
      POISON_NEEDLE: Texture.from(TextureFactory.getIceNeedleCanvas()),
      FROST_NOVA: Texture.from(TextureFactory.getIceNeedleCanvas()),
      LIGHTNING_BOLT: orb,
      THUNDER_ORB: orb,
      INK_SWORD: Texture.from(TextureFactory.getInkSwordCanvas()),
      IMPERIAL_CHAIN: orb,
      CROSSBOW_BOLT: orb,
      GOLD_DRAGON: orb,
      BLOOD_SEAL: getJiangshiTexture(),
      FROST_LOTUS: Texture.from(TextureFactory.getIceNeedleCanvas()),
    };

    this.trailGfx = new Graphics();
    topLayer.addChild(this.trailGfx);
    this.groundGfx = new Graphics();
    groundLayer.addChild(this.groundGfx);
    // prebuilt rigs for the always-on whirls (태극혜검진, 현무빙갑 ★3 guard)
    this.taijiFloor.scale.y = TAIJI_SQUASH;
    this.taijiFloor.visible = false;
    this.taijiFloor.addChild(this.taijiFloorG, this.taijiRingG);
    groundLayer.addChild(this.taijiFloor);
    this.taijiBlades.scale.y = TAIJI_SQUASH;
    this.taijiBlades.visible = false;
    this.taijiBlades.addChild(this.taijiSwirlG, this.taijiBladesG);
    topLayer.addChild(this.taijiBlades);
    this.guardShellG.visible = false;
    groundLayer.addChild(this.guardShellG);
    groundLayer.addChild(this.chainBackG);
    // 혈천파쇄권 pixel-art pools on the floor: bases, upright flames, impact bursts, and shadows
    for (let r = 0; r < POOL_RIGS; r++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.visible = false;
      groundLayer.addChild(sp);
      this.poolBaseSprites.push(sp);
    }
    for (let r = 0; r < POOL_RIGS; r++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.visible = false;
      groundLayer.addChild(sp);
      this.poolFireSprites.push(sp);
    }
    for (let r = 0; r < PALM_IMPACT_RIGS; r++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.visible = false;
      groundLayer.addChild(sp);
      this.poolImpactSprites.push(sp);
    }
    for (let r = 0; r < PALM_SHADOW_POOL; r++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(0.5);
      sp.visible = false;
      groundLayer.addChild(sp);
      this.palmShadowSprites.push(sp);
    }
    for (let r = 0; r < PALM_GHOST_POOL; r++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.visible = false;
      topLayer.addChild(sp);
      this.palmGhostSprites.push(sp);
    }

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
        step: 0,
        block: -1,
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

  private ensurePalmFx(): PalmFxAtlas {
    if (!this.palmFx) this.palmFx = getPalmFxAtlas();
    return this.palmFx;
  }

  /**
   * Bakes the pixelfx effects the coming chapter can show (equipped martial arts, the synergies their
   * elements can trigger, hits), so no cast stalls combat on first use.
   */
  public prepare(kinds: readonly MartialFxKind[], elements: readonly ElementType[]): void {
    this.pixel.prepare(ALWAYS_PIXEL);
    const has = (e: ElementType): boolean => elements.indexOf(e) >= 0;
    for (const k of kinds) {
      if (k === 'FIREBALL') this.ensurePalmFx();
      if (k === 'FLAME_LOTUS') this.pixel.get('plumFlurry');
      if (k === 'LIGHTNING_BOLT') this.pixel.prepare(['skyStrike', 'thunderCloud']);
      if (k === 'FROST_NOVA') this.pixel.get('iceShield');
      if (k === 'THUNDER_ORB') {
        this.pixel.get('plasmaBlast');
        this.ensureFistRigs();
      }
      if (k === 'BLOOD_SEAL') this.pixel.get('bloodSigil');
      if (k === 'FROST_LOTUS') this.pixel.get('jadeSnowBurst');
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
        // 이십사수매화검법: twenty-four quick plum-blade crescents slashed across the spot at every angle,
        // finished by one big cut, petals torn off each blade. ★3's echo comes back crossed at a right angle.
        const a0 = isEcho ? angle + Math.PI * 0.5 : angle;
        const mirror = Math.cos(a0) < 0;
        const tilt = (Math.random() - 0.5) * 0.4;
        this.pixel.play('plumFlurry', x, y, (radius * (big ? 3.1 : 2.7)) / PLUM_FLURRY_W, PLUM_DURATION, (mirror ? a0 - Math.PI : a0) * 0.35 + tilt, mirror);
        const n = big ? 6 : 3;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * TAU;
          const sp = 60 + Math.random() * 120;
          this.emitPetal(TEX_PETAL, x + Math.cos(a) * radius * 0.4, y + Math.sin(a) * radius * 0.25, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 50, 1.0 + Math.random() * 0.7, 0.8 + Math.random() * 0.35, PETAL_TINTS[i % PETAL_TINTS.length]);
        }
        break;
      }

      case 'WHIRLWIND':
        // 태극혜검진: an ink taiji turning under the feet while a black and a white crescent of sword-qi chase
        // each other round the body, for as long as the whirl keeps hitting. Casts overlap seamlessly.
        this.spawnBurst(B_TAIJI, x, y, 0, radius, star, color, accent, Math.max(0.8, duration + 0.15), true);
        break;

      case 'FROST_NOVA':
        // 현무빙갑: a tortoise-shell dome of ice snaps shut over the hero, then bursts — shards fly and a frost
        // wave runs out over the floor to the skill's radius, ice spikes jutting up along its front
        this.spawnBurst(B_TORTOISE, x, y, 0, radius, star, color, accent, big ? 0.85 : 0.75, true);
        // the ice-blue barrier bubble closing over the hero
        this.pixel.play('iceShield', x, y + 4, ICE_SHIELD_SCALE * (big ? 1.12 : 1), big ? 0.95 : 0.85, 0, false, true, x, y);
        break;

      case 'POISON_NEEDLE': {
        // 만천화우: a flick of the wrist — glints of needles and drops of venom thrown up into the sky
        const hy = y - NEEDLE_HAND_Y;
        this.emit(TEX_GLOW, x, hy, 0, -20, 0.3, big ? 1.6 : 1.2, 0.4, VENOM_GREEN, 0.45, 0.95, 0, 0);
        for (let i = 0; i < (big ? 12 : 8); i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.3;
          const sp = 220 + Math.random() * 220;
          const glint = i % 2 === 0;
          this.emit(glint ? TEX_SHARD : TEX_INK, x, hy, Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + Math.random() * 0.2, glint ? 0.4 : 0.18, 0.1, glint ? VENOM_LIME : VENOM_GREEN, 0.9, 0.9, 500, 0);
        }
        break;
      }

      case 'INK_SWORD':
        // 어검술·묵룡: one stroke of ink brushed round the hero where the swords appear (★3 swords circle wider)
        this.spawnBurst(B_ENSO, x, y - 18, angle, SWORD_ORBIT_R * (big ? 1.25 : 1), star, INK, 0xb81d13, 0.6, true);
        break;

      case 'THUNDER_ORB': {
        // 백보신권·뇌전: the punch — a shockwave bursting forward off the fist, sparks thrown ahead
        const hx = x + Math.cos(angle) * 24;
        const hy = y - 22 + Math.sin(angle) * 24;
        this.spawnBurst(B_PUNCH, hx, hy, angle, big ? 40 : 32, star, FIST_BLUE, FIST_PALE, 0.26, false);
        for (let i = 0; i < 6; i++) {
          const a = angle + (Math.random() - 0.5) * 0.9;
          const sp = 220 + Math.random() * 200;
          this.emit(TEX_GLOW, hx, hy, Math.cos(a) * sp, Math.sin(a) * sp, 0.16 + Math.random() * 0.1, 0.32, 0.05, i % 2 ? FIST_PALE : FIST_BLUE, 1, 0.84, 0, 0);
        }
        break;
      }

      case 'WIND_CRESCENT': {
        // 무영쾌검·일섬: no flare — just a flick of ink thrown back off the draw
        for (let i = 0; i < (big ? 7 : 5); i++) {
          const a = angle + Math.PI + (Math.random() - 0.5) * 1.6;
          const sp = 60 + Math.random() * 140;
          this.emit(TEX_INK, x + Math.cos(angle) * 18, y + Math.sin(angle) * 18, Math.cos(a) * sp, Math.sin(a) * sp, 0.25 + Math.random() * 0.2, 0.22 + Math.random() * 0.12, 0.05, INK, 0.8, 0.88, 0, 0);
        }
        break;
      }

      case 'IMPERIAL_CHAIN': {
        // 금의포박쇄: angle = strands; the chains whirl round the hero for `duration`, and fly out with a shower
        // of sparks as they are swung up
        this.spawnBurst(B_CHAIN_WHIRL, x, y, angle, radius, star, color, accent, Math.max(0.4, duration), true);
        for (let i = 0; i < (big ? 12 : 8); i++) {
          const a = Math.random() * TAU;
          const sp = 160 + Math.random() * 180;
          this.emit(i % 3 === 0 ? TEX_SHARD : TEX_GLOW, x + Math.cos(a) * 20, y - 14 + Math.sin(a) * 10, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 60, 0.26, 0.24, 0.04, SPARK_TINTS[i % SPARK_TINTS.length], 1, 0.88, 420, 0);
        }
        break;
      }

      case 'CROSSBOW_BOLT': {
        // 어림파진창: 창끝에서 앞으로 터지는 황금 창기 섬광 (radius = DRAGON_CAST: ★3 황금 용의 포효)
        const roar = radius < 0;
        const hx = x + Math.cos(angle) * 22;
        const hy = y - 16 + Math.sin(angle) * 22;
        const n = roar ? 16 : 7;
        for (let i = 0; i < n; i++) {
          const a = angle + (Math.random() - 0.5) * (roar ? 2.4 : 0.6);
          const sp = (roar ? 160 : 220) + Math.random() * 200;
          this.emit(TEX_GLOW, hx, hy, Math.cos(a) * sp, Math.sin(a) * sp, roar ? 0.3 : 0.14, roar ? 0.4 : 0.24, 0.05, i % 2 ? SPEAR_GOLD_PALE : SPEAR_GOLD, 0.95, 0.86, 0, 0);
        }
        if (roar) this.emit(TEX_GLOW, hx, hy, 0, 0, 0.22, 0.6, 1.8, SPEAR_GOLD, 0.6, 1, 0, 0);
        break;
      }

      case 'BLOOD_SEAL': {
        if (duration === 0) {
          // 혈마강시진 소환: the jiangshi's spot — a blood seal glows on the floor and blood mist boils up from it
          const sx = x + Math.cos(angle) * 38;
          const sy = y + Math.sin(angle) * 38 * 0.6;
          const sigil = this.pixel.get('bloodSigil');
          this.pixel.play('bloodSigil', sx, sy, 80 / sigil.width, 0.7, 0, false, false, 0, 0, true, 0.55);
          for (let i = 0; i < (big ? 12 : 8); i++) {
            const a = (i * TAU) / (big ? 12 : 8);
            this.emit(i % 3 === 0 ? TEX_INK : TEX_GLOW, sx + Math.cos(a) * 18, sy + Math.sin(a) * 7, Math.cos(a) * 30, -60 - Math.random() * 60, 0.5 + Math.random() * 0.2, 0.4, 0.9, i % 3 === 0 ? INK : i % 2 ? 0x8a1410 : 0xd42a20, 0.6, 0.94, 0, 0);
          }
          break;
        }
        // 혈마강시진: 붉은 혈인 폭발 충격파 + 먹불꽃 비산, 그 위로 주홍 혈인(血印) 부적이 타오르다 부서진다
        this.spawnBurst(B_SCORCH, x, y, 0, Math.max(40, radius * 0.72), star, 0xa81b12, 0xff6b35, 0.48, false);
        const sigil = this.pixel.get('bloodSigil');
        this.pixel.play('bloodSigil', x, y - radius * 0.35, (radius * 1.5) / sigil.width, 0.85);
        const count = big ? 18 : 13;
        for (let i = 0; i < count; i++) {
          const a = (i * TAU) / count + (Math.random() - 0.5) * 0.35;
          const sp = 120 + Math.random() * 210;
          const isInk = i % 3 === 0;
          this.emit(isInk ? TEX_INK : TEX_GLOW, x, y, Math.cos(a) * sp, Math.sin(a) * sp - 25, 0.36 + Math.random() * 0.16, isInk ? 0.24 : 0.36, 0.04, isInk ? INK : i % 2 ? 0xff6b35 : 0xb81d13, 0.92, 0.9, 60, 0);
        }
        break;
      }

      case 'FROST_LOTUS': {
        // 천잠빙화검 검세: 발밑에 서리 원진이 퍼지고 얼음 가루가 피어오른다
        for (let i = 0; i < (big ? 16 : 11); i++) {
          const a = (i * TAU) / (big ? 16 : 11);
          this.emit(TEX_SNOW, x + Math.cos(a) * 30, y + Math.sin(a) * 22, Math.cos(a) * 110, Math.sin(a) * 80 - 20, 0.42, 0.34, 0.06, i % 2 ? 0xcff6ff : 0x5fc4d8, 0.9, 0.9, 0, 0);
        }
        break;
      }

      case 'FIREBALL': {
        // 혈천파쇄권 시전: 손바닥을 밀어낼 때 흩어지는 붉은 불티와 은은한 먹독
        const hx = x + Math.cos(angle) * 20;
        const hy = y - 26 + Math.sin(angle) * 12;
        for (let i = 0; i < (big ? 8 : 5); i++) {
          const a = angle + (Math.random() - 0.5) * 1.1;
          const sp = 80 + Math.random() * 130;
          const isVenom = i % 3 === 2;
          this.emit(
            isVenom ? TEX_INK : TEX_GLOW,
            hx,
            hy,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 35,
            0.2 + Math.random() * 0.16,
            isVenom ? 0.14 : 0.24,
            0.04,
            isVenom ? PALM_POISON : i % 2 === 0 ? FLAME_BODY : FLAME_CORE,
            0.85,
            0.88,
            -60,
            0
          );
        }
        break;
      }

      default: {
        // Projectile skills: small release flash at the hand + kind-specific spray
        const hx = x + Math.cos(angle) * 22;
        const hy = y + Math.sin(angle) * 22;
        this.spawnBurst(B_MUZZLE, hx, hy, angle, big ? 46 : 34, star, color, accent, 0.22, false);
        for (let i = 0; i < 6; i++) {
          const a = angle + (Math.random() - 0.5) * 1.4;
          const sp = 90 + Math.random() * 180;
          this.emit(
            TEX_GLOW,
            hx,
            hy,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.2 + Math.random() * 0.2,
            0.5,
            0.05,
            i % 2 === 0 ? color : accent,
            0.9,
            0.88,
            0,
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

  /** Bakes the equipped weapon's parry / 파갑 일섬 / 심법 개방 effects (call at chapter load). */
  public prepareWeapon(weaponId: string): void {
    const w = WEAPON_FX[weaponId] ?? WEAPON_FX.saber;
    this.pixel.get(w.parry);
    this.pixel.get(w.brk);
    this.pixel.get(w.awaken);
  }

  /**
   * 1박자 패링 성공, per weapon (follows the hero): 도 crimson X cut / 권 golden 금강 half-dome / 창 teal whirl.
   * The side-view pieces face the way the hero faces (mirrored to the left).
   */
  public spawnWeaponParry(weaponId: string, x: number, y: number, angle: number): void {
    const w = WEAPON_FX[weaponId] ?? WEAPON_FX.saber;
    const left = Math.cos(angle) < 0;
    if (weaponId === 'spear') {
      this.pixel.play(w.parry, x, y, 2.1, 0.42, 0, false, true, x, y);
    } else if (weaponId === 'fist') {
      this.pixel.play(w.parry, x, y, 2.4, 0.55, 0, left, true, x, y);
    } else {
      this.pixel.play(w.parry, x, y, 2.5, 0.45, 0, left, true, x, y);
    }
  }

  /**
   * 2박자 파갑 일섬, per weapon: 도 an ember arc slams into the floor at the target / 권 a golden force crashes
   * down at the target / 창 one long teal pierce turned to the target with a star at its tip.
   */
  public spawnArmorBreak(weaponId: string, x: number, y: number, angle: number, reach: number): void {
    const w = WEAPON_FX[weaponId] ?? WEAPON_FX.saber;
    const fx = this.pixel.get(w.brk);
    if (weaponId === 'spear') {
      const mirror = Math.cos(angle) < 0;
      const rot = mirror ? angle - Math.PI + fx.aimAngle : angle - fx.aimAngle;
      this.pixel.play(w.brk, x, y, reach / 190, 0.4, rot, mirror, false, 0, 0, false, 0.85, angle);
      this.pixel.play('critHit', x + Math.cos(angle) * reach * 0.92, y + Math.sin(angle) * reach * 0.92 - 10, 1.3, 0.4);
      return;
    }
    // side-view slam: its drawn pixels lie right of the pivot, so it is set down where the blow lands,
    // ahead along the swing, facing the way the hero faces
    const left = Math.cos(angle) < 0;
    const span = fx.width * (1 - fx.anchorX);
    // the 권's reach is short, so its slam is drawn relatively larger to carry the same weight
    const scale = (reach * (weaponId === 'fist' ? 1.05 : 0.8)) / span;
    const tx = x + Math.cos(angle) * reach * 0.45;
    const ty = y + Math.sin(angle) * reach * 0.45;
    // the slam lands about a third of the way out from the pivot (the rest is sparks and dust thrown on)
    const back = span * scale * 0.3;
    this.pixel.play(w.brk, tx + (left ? back : -back), ty + 10, scale, weaponId === 'fist' ? 0.6 : 0.55, 0, left);
  }

  /** 심법 개방 activation, per weapon: 도 劍域 crimson ring / 권 金剛 golden ground slam / 창 雷槍 teal thunder spear. */
  public spawnAwaken(weaponId: string, x: number, y: number): void {
    const w = WEAPON_FX[weaponId] ?? WEAPON_FX.saber;
    if (weaponId === 'fist') {
      this.pixel.play(w.awaken, x, y + 4, 1.5, 0.75, 0, false, true, x, y);
    } else if (weaponId === 'spear') {
      this.pixel.play(w.awaken, x, y + 8, 1.15, 0.75, 0, false, true, x, y);
    } else {
      this.pixel.play(w.awaken, x, y, 2.0, 0.5, 0, false, true, x, y);
    }
  }

  /** ★3 side effects: freeze, root, chain lightning, orb blast. */
  public spawnEffect(kind: EffectVisualKind, x: number, y: number, x2: number, y2: number, radius: number): void {
    switch (kind) {
      case 'SKY_BOLT': {
        // 구천뇌격: an ink storm cloud boils up over the target and a thick yellow bolt cracks down out of it,
        // arcs racing out along the cracks it splits in the floor, the channel crumbling to a scorch
        void x;
        void y;
        const gy = y2 + radius * 0.6;
        this.pixel.play('thunderCloud', x2, gy - SKY_CLOUD_LIFT, SKY_CLOUD_SCALE, SKY_CLOUD_LIFE);
        this.pixel.play('skyStrike', x2, gy, SKY_STRIKE_SCALE, SKY_STRIKE_LIFE);
        this.spawnBurst(B_SCORCH, x2, gy, 0, 30, 1, INK, THUNDER_GOLD, 1.6, false);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const sp = 80 + Math.random() * 120;
          this.emit(TEX_GLOW, x2, y2, Math.cos(a) * sp, Math.sin(a) * sp, 0.25, 0.4, 0.05, i % 2 ? THUNDER_WHITE : THUNDER_GOLD, 0.95, 0.88, 0, 0);
        }
        return;
      }
      case 'POOL':
        // 혈천파쇄권: the palm stamped into the floor inside a scorched pool of boiling poison fire, for the pool's
        // whole life (x2 = seconds, y2 = the throw's heading)
        this.spawnBurst(B_POOL, x, y, y2, radius, 1, PALM_CRIMSON, PALM_POISON, Math.max(0.8, x2), false);
        // crisp pixel-art palm slam shockwave across the floor on landing
        this.spawnBurst(B_PALM_FLASH, x, y, y2, radius, 1, FLAME_CORE, FLAME_BODY, 0.34, false);
        return;
      case 'POOL_TICK':
        // restrained rising embers from the simmering pixel pool (flames & miasma wisps are baked into the pool)
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * TAU;
          const d = Math.random() * radius * 0.78;
          const px = x + Math.cos(a) * d;
          const py = y + Math.sin(a) * d * 0.58;
          const ember = i !== 2;
          this.emit(
            ember ? TEX_GLOW : TEX_INK,
            px,
            py,
            (Math.random() - 0.5) * 14,
            -38 - Math.random() * 32,
            0.42 + Math.random() * 0.24,
            ember ? 0.22 : 0.12,
            0.04,
            ember ? (i === 0 ? PALM_EMBER : FLAME_CORE) : PALM_POISON,
            ember ? 0.85 : 0.48,
            0.96,
            -18,
            0
          );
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
      case 'STOMP': {
        // 혈마강시진 착지: a ring of blood shock and dust thrown out over the floor, a few drops of blood
        this.spawnBurst(B_SCORCH, x, y, 0, radius * 0.8, x2, 0x8a1410, 0xff5a3c, 0.3, false);
        for (let i = 0; i < 10; i++) {
          const a = (i * TAU) / 10 + Math.random() * 0.3;
          const sp = 140 + Math.random() * 120;
          const dust = i % 2 === 0;
          this.emit(dust ? TEX_GLOW : TEX_INK, x + Math.cos(a) * 10, y + Math.sin(a) * 4, Math.cos(a) * sp, Math.sin(a) * sp * 0.45 - (dust ? 10 : 70), dust ? 0.4 : 0.35, dust ? 0.5 : 0.18, dust ? 1.1 : 0.06, dust ? 0x8a7b66 : 0xa81b12, dust ? 0.45 : 0.9, 0.9, dust ? 0 : 380, 0);
        }
        return;
      }
      case 'DEFLECT':
        if (x2 === 1) {
          // 금의포박쇄: a shot batted out of the air by the chain — a clang of sparks
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * TAU;
            const sp = 120 + Math.random() * 160;
            this.emit(i % 2 ? TEX_SHARD : TEX_GLOW, x, y, Math.cos(a) * sp, Math.sin(a) * sp - 40, 0.2, 0.2, 0.03, SPARK_TINTS[i % SPARK_TINTS.length], 1, 0.88, 380, 0);
          }
          return;
        }
        // 태극혜검진 ★3: an enemy shot swallowed by the qi wall leaves a small ink ripple
        this.spawnBurst(B_RIPPLE, x, y, 0, radius, 3, INK, PAPER_WHITE, 0.32, false);
        return;
      case 'VENOM': {
        // 만천화우 landing: green venom splashes out, a stain spreads on the floor, toxic mist curls up
        // (x2 = 1: ★3 paralysis — a denser cloud and lime sparks crackling round the body)
        const para = x2 === 1;
        this.spawnBurst(B_VENOM, x, y, 0, radius * (para ? 2.4 : 1.8), para ? 3 : 1, VENOM_GREEN, VENOM_LIME, 0.9, false);
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * TAU;
          const sp = 80 + Math.random() * 120;
          this.emit(TEX_INK, x, y - radius * 0.6, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 90, 0.35 + Math.random() * 0.2, 0.2 + Math.random() * 0.12, 0.06, i % 3 === 0 ? VENOM_LIME : VENOM_GREEN, 0.9, 0.92, 420, 0);
        }
        const mist = para ? 6 : 3;
        for (let i = 0; i < mist; i++) {
          this.emit(TEX_GLOW, x + (Math.random() - 0.5) * radius * 1.6, y - Math.random() * radius, (Math.random() - 0.5) * 16, -25 - Math.random() * 25, 0.7 + Math.random() * 0.4, 0.9 + Math.random() * 0.5, 1.6, i % 2 ? VENOM_GREEN : 0x5c7a2e, 0.32, 0.97, 0, 0);
        }
        if (para) {
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * TAU;
            const sp = 140 + Math.random() * 140;
            this.emit(TEX_GLOW, x, y - radius * 0.8, Math.cos(a) * sp, Math.sin(a) * sp, 0.18, 0.32, 0.05, i % 2 ? VENOM_LIME : 0xe8ffb0, 1, 0.82, 0, 0);
          }
        }
        return;
      }
      case 'ROOT':
        // ice spikes clamp round the feet for as long as the root holds (x2 = seconds), then shatter
        this.spawnBurst(B_ICE_ROOT, x, y, 0, radius, 3, FROST_WHITE, ICE_BLUE, Math.max(0.5, x2), false);
        break;
      case 'ORB_BLAST': {
        if (x2 === 1) {
          // 혈천파쇄권 착탄: 픽셀아트 장인 충격파(B_PALM_FLASH)가 바닥을 담당하므로 흩어지는 불티와 먹독만 보조
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * TAU;
            const sp = 80 + Math.random() * 115;
            this.emit(
              i % 3 === 0 ? TEX_INK : TEX_GLOW,
              x,
              y,
              Math.cos(a) * sp,
              Math.sin(a) * sp * 0.55 - 65,
              0.3 + Math.random() * 0.18,
              i % 3 === 0 ? 0.16 : 0.24,
              0.04,
              i % 3 === 0 ? PALM_POISON : i % 2 ? PALM_EMBER : PALM_CRIMSON,
              0.85,
              0.9,
              360,
              0
            );
          }
          break;
        }
        if (x2 === 2) {
          // 천잠빙화검 ★3 마무리 얼음꽃: 서리 눈꽃이 터져 흩날린다
          const snow = this.pixel.get('jadeSnowBurst');
          this.pixel.play('jadeSnowBurst', x, y - radius * 0.2, (radius * 2.1) / snow.width, 0.8);
          break;
        }
        const fx = this.pixel.get('plasmaBlast');
        this.pixel.play('plasmaBlast', x, y, (radius * 2.2) / fx.width, 0.45);
        break;
      }
      case 'CHAIN': {
        // radius = look (0 violet, 1 백보신권 punch, 2 백보신권 blue hop)
        const look = radius;
        const k = this.chainCursor * CHAIN_STRIDE;
        this.chainCursor = (this.chainCursor + 1) % MAX_CHAIN_ARCS;
        this.chainArcs[k] = x;
        this.chainArcs[k + 1] = y;
        this.chainArcs[k + 2] = x2;
        this.chainArcs[k + 3] = y2;
        this.chainArcs[k + 4] = 0.0001;
        this.chainArcs[k + 5] = look;
        const blue = look !== 0;
        if (look === CHAIN_FX_FIST) {
          // 백보신권: a fist of blue lightning flies from the hand into the first enemy and bursts on it
          this.spawnBurst(B_FIST, x, y, Math.atan2(y2 - y, x2 - x), Math.hypot(x2 - x, y2 - y), 1, FIST_PALE, FIST_BLUE, FIST_LIFE, false);
        }
        // the struck body crackles with current for a moment
        this.spawnBurst(B_SHOCK, x2, y2, 0, 18, 1, blue ? FIST_BLUE : THUNDER_GLOW, blue ? FIST_PALE : THUNDER_WHITE, SHOCK_LIFE, false);
        // the gold pixel zap belongs to 구천뇌격's palette; the blue hops crackle with B_SHOCK alone
        if (!blue) this.pixel.play('zapHit', x2, y2, 0.5, 0.3);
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
        // (the block is only ~36 native px tall, so it is drawn large enough to read as a burst)
        this.pixel.play('iceShatter', x, y + 20, (radius * 2.2) / 178, 0.8);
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
  public spawnHit(
    x: number,
    y: number,
    angle: number,
    element: ElementType,
    isCrit: boolean,
    fx: MartialFxKind | null = null
  ): void {
    // 만천화우's own venom splash (VENOM) stands in for the 내상 embers
    if (fx === 'POISON_NEEDLE') element = 'NONE';
    if (fx === 'INK_SWORD') {
      // 어검술: the ink sword bursts into a splash of ink (a drop of crimson in it) along its flight
      for (let i = 0; i < 7; i++) {
        const a = angle + (Math.random() - 0.5) * 1.3;
        const sp = 90 + Math.random() * 170;
        this.emit(TEX_INK, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + Math.random() * 0.2, 0.25 + Math.random() * 0.15, 0.06, i === 0 ? 0xb81d13 : INK, 0.85, 0.88, 120, 0);
      }
      if (isCrit) this.pixel.play('critHit', x, y, 0.5, 0.36);
      return;
    }
    if (fx === 'CROSSBOW_BOLT' || fx === 'GOLD_DRAGON') {
      // 어림파진창: the spear qi punches through — gold sparks blown out along the thrust (the dragon: more)
      const dragon = fx === 'GOLD_DRAGON';
      const hy = y - 12;
      this.emit(TEX_GLOW, x, hy, 0, 0, 0.12, dragon ? 0.8 : 0.45, 0.2, SPEAR_GOLD_PALE, 0.9, 1, 0, 0);
      const n = dragon ? 10 : 6;
      for (let i = 0; i < n; i++) {
        const a = angle + (Math.random() - 0.5) * 1.1;
        const sp = 180 + Math.random() * 240;
        this.emit(i % 3 === 0 ? TEX_SHARD : TEX_GLOW, x, hy, Math.cos(a) * sp, Math.sin(a) * sp, 0.18 + Math.random() * 0.14, 0.24, 0.03, i % 2 ? SPEAR_GOLD : SPEAR_GOLD_PALE, 1, 0.86, 0, 0);
      }
      if (isCrit) this.pixel.play('critHit', x, y, 0.5, 0.36);
      return;
    }
    if (fx === 'IMPERIAL_CHAIN') {
      // 금의포박쇄: steel on bone — a burst of yellow-orange sparks thrown off along the blow, a white flash
      const hy = y - 12;
      this.emit(TEX_GLOW, x, hy, 0, 0, 0.12, 0.55, 0.2, 0xfff2a8, 0.9, 1, 0, 0);
      for (let i = 0; i < 7; i++) {
        const a = angle + (Math.random() - 0.5) * 1.8;
        const sp = 160 + Math.random() * 240;
        this.emit(i % 2 ? TEX_SHARD : TEX_GLOW, x, hy, Math.cos(a) * sp, Math.sin(a) * sp * 0.7 - 60, 0.2 + Math.random() * 0.18, 0.2, 0.03, SPARK_TINTS[i % SPARK_TINTS.length], 1, 0.88, 480, 0);
      }
      if (isCrit) this.pixel.play('critHit', x, y, 0.5, 0.36);
      return;
    }
    if (fx === 'WIND_CRESCENT') {
      // 무영쾌검·일섬: the cut flicks black ink out of the body in every direction — a splash of fat drops
      // that arc down onto the paper, a few long ink streaks thrown on along the cut, and a dark bloom
      const hy = y - 14;
      this.emit(TEX_INK, x, hy, 0, 0, 0.32, 0.5, 1.15, INK, 0.9, 1, 0, Math.random() * 2);
      const n = isCrit ? 16 : 12;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + (Math.random() - 0.5) * 0.5;
        const sp = 170 + Math.random() * 230;
        const big = i % 3 === 0;
        this.emit(TEX_INK, x, hy, Math.cos(a) * sp, Math.sin(a) * sp * 0.8 - 70, 0.4 + Math.random() * 0.25, big ? 0.38 : 0.16 + Math.random() * 0.14, 0.1, INK, 0.92, 0.9, 380, 0);
        // fine spray between the drops
        this.emit(TEX_GLOW, x, hy, Math.cos(a + 0.2) * sp * 1.2, Math.sin(a + 0.2) * sp, 0.22, 0.1, 0.04, INK, 0.85, 0.86, 200, 0);
      }
      for (let i = 0; i < 4; i++) {
        const a = angle + (Math.random() - 0.5) * 0.5;
        const sp = 300 + Math.random() * 200;
        this.emit(TEX_SHARD, x, hy, Math.cos(a) * sp, Math.sin(a) * sp, 0.2, 0.55, 0.1, INK, 0.9, 0.82, 0, 0);
      }
      if (isCrit) this.pixel.play('critHit', x, y, 0.5, 0.36);
      return;
    }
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
            i % 2 === 0 ? ICE_INK_DEEP : ICE_BLUE,
            0.95,
            0.88,
            0,
            0
          );
        }
        break;
      case 'THUNDER':
        // 백보신권's blue lightning sparks blue; everything else in the violet of 구천뇌격
        this.sparkBurst(x, y, 7, fx === 'THUNDER_ORB' ? FIST_BLUE : Math.random() < 0.5 ? THUNDER_WHITE : THUNDER_GOLD);
        break;
      case 'WIND':
        // a quick ink cross-cut across the target
        this.addCut(CUT_HIT, x, y, angle + Math.PI * 0.5 + 0.4, isCrit ? 54 : 44, CUT_HIT_LIFE, isCrit ? 9 : 7);
        break;
      default:
        break;
    }
    if (element === 'THUNDER' && fx !== 'THUNDER_ORB') this.pixel.play('zapHit', x, y, 0.45, 0.32, angle);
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
    this.taijiFloor.visible = false;
    this.taijiBlades.visible = false;
    for (let r = 0; r < POOL_RIGS; r++) this.releasePoolRig(r);
    for (let r = 0; r < PALM_IMPACT_RIGS; r++) this.releasePalmImpact(r);
    if (this.fistReady) for (let r = 0; r < FIST_RIGS; r++) this.releaseFistRig(r);
    for (let r = 0; r < PALM_SHADOW_POOL; r++) this.palmShadowSprites[r].visible = false;
    for (let r = 0; r < PALM_GHOST_POOL; r++) this.palmGhostSprites[r].visible = false;
    this.palmShadowUsed = 0;
    this.palmGhostUsed = 0;
    this.guardShellG.visible = false;
    this.guardTime = 0;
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
    enemies: readonly StatusRenderView[],
    guardRemaining = 0
  ): void {
    this.time += dt;
    this.frameDt = dt;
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
    this.updateTaijiRig();
    this.updateGuard(dt, guardRemaining);
    this.updateParticles(dt);
    this.pixel.update(dt, playerX, playerY);
  }

  /**
   * 현무빙갑 ★3 guard: while the damage cut holds, the tortoise shell stays laid under the feet and the frost
   * aura keeps wrapping the hero, fading in after the cast and out over the last moments.
   */
  private updateGuard(dt: number, remaining: number): void {
    if (remaining <= 0) {
      this.guardTime = 0;
      this.guardShellG.visible = false;
      return;
    }
    // ★3 guard: the ice barrier bubble stays over the hero for the guard's whole life
    if (this.guardTime === 0) this.pixel.play('iceShield', this.playerX, this.playerY + 4, ICE_SHIELD_SCALE * 1.12, remaining, 0, false, true, this.playerX, this.playerY);
    this.guardTime += dt;
    const a = clamp01((this.guardTime - 0.2) / 0.3) * clamp01(remaining / 0.5);
    if (!this.guardBuilt) {
      this.guardBuilt = true;
      // shell geometry at the origin, drawn once
      this.drawGroundShell(0, 0, GROUND_SHELL_R * 1.12, 0.2, 0.6, 1.6, this.guardShellG);
    }
    const x = this.playerX;
    const y = this.playerY;
    this.guardShellG.visible = a > 0;
    this.guardShellG.position.set(x, y);
    this.guardShellG.alpha = a * (0.8 + 0.2 * Math.sin(this.time * 4));
    this.auraMotes(dt, x, y, 7 * a);
  }

  /**
   * Tortoise shell laid flat on the floor at (x, y), radius r: a frosted disc, the centre plate, the ring of
   * plates round it (turned 30°), spokes out to a rim of small marginal scutes.
   */
  private drawGroundShell(x: number, y: number, r: number, fillA: number, lineA: number, lineW: number, target?: Graphics): void {
    const g = target ?? this.groundGfx;
    const sq = TAIJI_SQUASH;
    const rx = r;
    const ry = r * sq;
    g.ellipse(x, y, rx, ry);
    this.fl(g, FROST_WHITE, fillA);
    for (let ring = 0; ring < 2; ring++) {
      const rr = ring === 0 ? 0.34 : 0.7;
      const off = ring === 0 ? 0 : Math.PI / 6;
      for (let k = 0; k <= 6; k++) {
        const ang = off + (k * TAU) / 6 - Math.PI / 2;
        const px = x + Math.cos(ang) * rr * rx;
        const py = y + Math.sin(ang) * rr * ry;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
    }
    for (let k = 0; k < 6; k++) {
      const a0 = (k * TAU) / 6 - Math.PI / 2;
      g.moveTo(x + Math.cos(a0) * 0.34 * rx, y + Math.sin(a0) * 0.34 * ry);
      g.lineTo(x + Math.cos(a0) * 0.61 * rx, y + Math.sin(a0) * 0.61 * ry);
      const a1 = a0 + Math.PI / 6;
      g.moveTo(x + Math.cos(a1) * 0.7 * rx, y + Math.sin(a1) * 0.7 * ry);
      g.lineTo(x + Math.cos(a1) * 0.86 * rx, y + Math.sin(a1) * 0.86 * ry);
    }
    this.st(g, lineW, ICE_BLUE, lineA);
    // marginal scutes: an inner rim with ticks out to the edge
    g.ellipse(x, y, rx * 0.86, ry * 0.86);
    for (let k = 0; k < 16; k++) {
      const ang = (k * TAU) / 16;
      g.moveTo(x + Math.cos(ang) * 0.86 * rx, y + Math.sin(ang) * 0.86 * ry);
      g.lineTo(x + Math.cos(ang) * rx, y + Math.sin(ang) * ry);
    }
    this.st(g, lineW * 0.7, ICE_BLUE, lineA * 0.8);
    g.ellipse(x, y, rx, ry);
    this.st(g, lineW + 1, ICE_DEEP, lineA * 0.85);
  }

  /** Frost motes rising off the barrier round the hero's feet at (x, y). */
  private auraMotes(dt: number, x: number, y: number, rate: number): void {
    if (Math.random() >= dt * rate) return;
    const ang = Math.random() * TAU;
    this.emit(TEX_SNOW, x + Math.cos(ang) * AURA_RX, y + Math.sin(ang) * 8, (Math.random() - 0.5) * 14, -60 - Math.random() * 40, 0.8, 0.3 + Math.random() * 0.2, 0.1, FROST_WHITE, 0.9, 0.98, 0, (Math.random() - 0.5) * 3);
  }

  private updateProjectiles(projectiles: readonly ProjectileRenderView[]): void {
    const g = this.trailGfx;
    const n = Math.min(projectiles.length, this.projSprites.length);
    const prevShadows = this.palmShadowUsed;
    const prevGhosts = this.palmGhostUsed;
    this.palmShadowUsed = 0;
    this.palmGhostUsed = 0;

    for (let i = 0; i < n; i++) {
      const p = projectiles[i];
      const sp = this.projSprites[i];
      if (this.lineLive[i] === 1 && (!p.active || p.fx !== 'WIND_CRESCENT' || p.age < this.lineState[i * LINE_STRIDE + 4])) {
        // the flash ended (or its slot was reused): leave its cut hanging in the air
        this.lineLive[i] = 0;
        const k = i * LINE_STRIDE;
        const ls = this.lineState;
        this.addCut(CUT_LINE, ls[k], ls[k + 1], ls[k + 2], ls[k + 3], CUT_LINE_LIFE, ls[k + 5]);
      }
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
            : p.fx === 'POISON_NEEDLE' || p.fx === 'FROST_NOVA'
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
        case 'FIREBALL': {
          this.drawThrownPalm(sp, p, base);
          break;
        }
        case 'POISON_NEEDLE': {
          sp.visible = false;
          this.drawNeedles(g, p);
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
          this.lineLive[i] = 1;
          if (Math.random() < 0.35) {
            // ink spitting off the edge of the cut
            const side = Math.random() < 0.5 ? -1 : 1;
            const sp2 = 40 + Math.random() * 70;
            this.emit(TEX_INK, p.x - dx * 20, p.y - dy * 20, nx * side * sp2 - dx * 30, ny * side * sp2 - dy * 30, 0.3, 0.16 + Math.random() * 0.1, 0.04, p.color, 0.75, 0.9, 0, 0);
          }
          break;
        }
        case 'INK_SWORD': {
          sp.scale.set(base * SWORD_SPRITE_SCALE);
          this.drawInkSword(g, p, i, sp, base);
          break;
        }
        case 'CROSSBOW_BOLT': {
          // 어림파진창: 날카로운 황금 창기 — 길게 끌리는 기류 꼬리 + 번쩍이는 창날
          sp.visible = false;
          const big = p.star === 3;
          const tailLen = big ? 70 : 58;
          const tx = p.x - dx * tailLen;
          const ty = p.y - dy * tailLen;
          const nx = -dy;
          const ny = dx;
          g.moveTo(tx, ty).lineTo(p.x, p.y).stroke({ width: big ? 9 : 7, color: SPEAR_GOLD_DEEP, alpha: 0.35, cap: 'round' });
          g.moveTo(tx + dx * 14, ty + dy * 14).lineTo(p.x, p.y).stroke({ width: 3.2, color: SPEAR_GOLD, alpha: 0.9, cap: 'round' });
          g.moveTo(tx + dx * 34, ty + dy * 34).lineTo(p.x, p.y).stroke({ width: 1.4, color: SPEAR_GOLD_PALE, alpha: 1, cap: 'round' });
          // the spear head: a long leaf blade with a dark rim
          const hl = big ? 18 : 15;
          const hw = big ? 5.5 : 4.5;
          g.moveTo(p.x + dx * hl, p.y + dy * hl)
            .lineTo(p.x - dx * 3 + nx * hw, p.y - dy * 3 + ny * hw)
            .lineTo(p.x - dx * 7, p.y - dy * 7)
            .lineTo(p.x - dx * 3 - nx * hw, p.y - dy * 3 - ny * hw)
            .closePath()
            .fill({ color: SPEAR_GOLD_PALE, alpha: 0.98 })
            .stroke({ width: 1.2, color: SPEAR_GOLD_INK, alpha: 0.9 });
          g.moveTo(p.x - dx * 4, p.y - dy * 4).lineTo(p.x + dx * (hl - 3), p.y + dy * (hl - 3)).stroke({ width: 1, color: SPEAR_GOLD, alpha: 0.9 });
          if (Math.random() < 0.35) {
            this.emit(TEX_GLOW, tx + dx * 20, ty + dy * 20, -dx * 40 + (Math.random() - 0.5) * 50, -dy * 40 + (Math.random() - 0.5) * 50, 0.18, 0.22, 0.03, Math.random() < 0.5 ? SPEAR_GOLD : SPEAR_GOLD_PALE, 0.9, 0.86, 0, 0);
          }
          break;
        }
        case 'GOLD_DRAGON': {
          sp.visible = false;
          this.drawGoldDragon(g, p, dx, dy);
          break;
        }
        case 'BLOOD_SEAL': {
          this.drawJiangshi(g, sp, p);
          break;
        }
        case 'FROST_LOTUS': {
          // 천잠빙화검: 빙글 도는 6잎 얼음꽃 + 진행 방향 앞쪽의 차가운 초승달 검기
          sp.visible = false;
          const r = p.radius * 1.3;
          const h = Math.atan2(p.vy, p.vx);
          const spin = p.age * 9 + p.seed * 6.28;
          const fade = Math.min(1, p.age * 10);
          // frosty wash behind the flower, stretched back along the flight
          const bx = p.x - Math.cos(h) * r * 0.7;
          const by = p.y - Math.sin(h) * r * 0.7;
          g.circle(bx, by, r * 0.95).fill({ color: 0x9fe6f2, alpha: 0.16 * fade });
          g.circle(p.x, p.y, r * 0.9).fill({ color: 0x256347, alpha: 0.18 * fade });
          // the sword-qi crescent on the leading edge
          const R = r * 1.22;
          g.moveTo(p.x + Math.cos(h - 1.05) * R, p.y + Math.sin(h - 1.05) * R)
            .arc(p.x, p.y, R, h - 1.05, h + 1.05)
            .stroke({ width: 3.2, color: 0x1d4d5c, alpha: 0.6 * fade, cap: 'round' });
          g.moveTo(p.x + Math.cos(h - 0.85) * R, p.y + Math.sin(h - 0.85) * R)
            .arc(p.x, p.y, R, h - 0.85, h + 0.85)
            .stroke({ width: 1.6, color: 0xf2feff, alpha: 0.95 * fade, cap: 'round' });
          // six pointed ice petals, then a counter-turning inner star and a white heart
          for (let k = 0; k < 6; k++) {
            const a = spin + (k * Math.PI) / 3;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const cl = Math.cos(a - 0.36);
            const sl = Math.sin(a - 0.36);
            const cr = Math.cos(a + 0.36);
            const sr = Math.sin(a + 0.36);
            g.moveTo(p.x + ca * r * 0.12, p.y + sa * r * 0.12)
              .lineTo(p.x + cl * r * 0.5, p.y + sl * r * 0.5)
              .lineTo(p.x + ca * r, p.y + sa * r)
              .lineTo(p.x + cr * r * 0.5, p.y + sr * r * 0.5)
              .closePath()
              .fill({ color: k % 2 === 0 ? 0xe6fcff : 0x9fe6f2, alpha: 0.92 * fade })
              .stroke({ width: 1, color: 0x1d4d5c, alpha: 0.7 * fade });
          }
          for (let k = 0; k < 6; k++) {
            const a = -spin * 0.7 + (k * Math.PI) / 3 + Math.PI / 6;
            g.moveTo(p.x, p.y)
              .lineTo(p.x + Math.cos(a) * r * 0.48, p.y + Math.sin(a) * r * 0.48)
              .stroke({ width: 1.4, color: 0x5fc4d8, alpha: 0.85 * fade });
          }
          g.circle(p.x, p.y, r * 0.2).fill({ color: 0xffffff, alpha: 0.98 * fade });
          if (Math.random() < 0.3) {
            this.emit(TEX_SNOW, bx, by, -Math.cos(h) * 30 + (Math.random() - 0.5) * 30, -Math.sin(h) * 30 - 10, 0.3, 0.2, 0.04, Math.random() < 0.5 ? 0xcff6ff : 0x7fd0e0, 0.8, 0.9, 0, 0);
          }
          break;
        }
      }
    }

    for (let k = this.palmShadowUsed; k < prevShadows; k++) this.palmShadowSprites[k].visible = false;
    for (let k = this.palmGhostUsed; k < prevGhosts; k++) this.palmGhostSprites[k].visible = false;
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

  /**
   * Chain lightning hops: a jagged bolt re-struck every frame with a soft glow, a coloured body and a white core,
   * a short fork off its middle, flickering as it fades. Violet for 구천뇌격 / thunder shots, blue for 백보신권.
   */
  private updateChainArcs(dt: number): void {
    const a = this.chainArcs;
    for (let i = 0; i < MAX_CHAIN_ARCS; i++) {
      const k = i * CHAIN_STRIDE;
      if (a[k + 4] <= 0) continue;
      a[k + 4] += dt;
      const life = a[k + 4];
      if (life >= CHAIN_ARC_LIFE) {
        a[k + 4] = 0;
        continue;
      }
      const blue = a[k + 5] !== 0;
      const fade = (1 - life / CHAIN_ARC_LIFE) * (0.7 + 0.3 * Math.random());
      const x0 = a[k];
      const y0 = a[k + 1];
      const dx = a[k + 2] - x0;
      const dy = a[k + 3] - y0;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = -dy / d;
      const ny = dx / d;
      const pts = this.boltPts;
      const segs = 8;
      const amp = Math.min(30, 10 + d * 0.08);
      for (let sgi = 0; sgi <= segs; sgi++) {
        const f = sgi / segs;
        const jit = sgi === 0 || sgi === segs ? 0 : (Math.random() - 0.5) * amp;
        pts[sgi * 2] = x0 + dx * f + nx * jit;
        pts[sgi * 2 + 1] = y0 + dy * f + ny * jit;
      }
      const glow = blue ? FIST_BLUE : THUNDER_GLOW;
      const core = blue ? FIST_PALE : THUNDER_WHITE;
      this.strokePolyline(pts, segs, 13, glow, 0.14 * fade);
      this.strokePolyline(pts, segs, 5, glow, 0.6 * fade);
      this.strokePolyline(pts, segs, 2, core, 0.95 * fade);
      // a short fork off a middle joint
      const m = 3 + ((i + Math.floor(life * 30)) % 3);
      const side = Math.random() < 0.5 ? -1 : 1;
      const fl = d * 0.22;
      const g = this.trailGfx;
      g.moveTo(pts[m * 2], pts[m * 2 + 1]);
      g.lineTo(pts[m * 2] + (dx / d) * fl * 0.5 + nx * side * fl * 0.5, pts[m * 2 + 1] + (dy / d) * fl * 0.5 + ny * side * fl * 0.5);
      g.lineTo(pts[m * 2] + (dx / d) * fl * 0.7 + nx * side * fl, pts[m * 2 + 1] + (dy / d) * fl * 0.7 + ny * side * fl);
      this.st(g, 1.6, core, 0.7 * fade);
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
        // 결빙: frost flakes drifting down, in ice ink (pale white vanished on the paper)
        this.emit(
          TEX_SNOW,
          e.x + (Math.random() - 0.5) * r * 1.6,
          e.y - r * (0.6 + Math.random() * 0.8),
          (Math.random() - 0.5) * 12,
          22,
          0.6,
          0.5 + Math.random() * 0.25,
          0.15,
          Math.random() < 0.5 ? ICE_INK_DEEP : ICE_BLUE,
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
      b.block = -1;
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
    this.chainBackG.clear();
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.duration) {
        b.active = false;
        b.gfx.visible = false;
        b.gfx.clear();
        if (b.block >= 0) {
          if (b.kind === B_POOL) this.releasePoolRig(b.block);
          else if (b.kind === B_PALM_FLASH) this.releasePalmImpact(b.block);
          else if (b.kind === B_FIST) this.releaseFistRig(b.block);
          b.block = -1;
        }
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
    else if (b.kind === B_TAIJI) this.drawTaiji(b);
    else if (b.kind === B_RIPPLE) this.drawRipple(g, b, t);
    else if (b.kind === B_VENOM) this.drawVenom(b, t);
    else if (b.kind === B_TORTOISE) this.drawTortoise(g, b, t);
    else if (b.kind === B_ICE_ROOT) this.drawIceRoot(g, b, t);
    else if (b.kind === B_SCORCH) this.drawScorch(b, t);
    else if (b.kind === B_FIST) this.drawFist(g, b, t);
    else if (b.kind === B_SHOCK) this.drawShock(g, b, t);
    else if (b.kind === B_PUNCH) this.drawPunch(g, b, t);
    else if (b.kind === B_ENSO) this.drawEnso(g, b, t);
    else if (b.kind === B_POOL) this.drawPalmPool(b, t);
    else if (b.kind === B_PALM_FLASH) this.drawPalmFlash(b, t);
    else if (b.kind === B_CHAIN_WHIRL) this.drawChainWhirl(g, b);
  }

  /**
   * 혈마강시진 — the blood jiangshi (pixel sprite, feet anchored): it rises out of the blood seal (arcU < 0 while
   * age < the rise), then hops — arcU 0 → 1 is a hop, its height a parabola — squashing on each landing and
   * stretching in the air, faced along its hop, over a shadow that shrinks as it rises and a blood haze.
   */
  private drawJiangshi(g: Graphics, sp: Sprite, p: ProjectileRenderView): void {
    const big = p.star === 3;
    const sc = JIANGSHI_SCALE * (big ? 1.15 : 1);
    sp.anchor.set(0.5, 1);
    sp.rotation = 0;
    const rising = p.age < JIANGSHI_RISE;
    const u = p.arcU;
    let lift = 0;
    let sx = 1;
    let sy = 1;
    if (rising) {
      // climbs out of the floor: grows from a squat with a shudder
      const r = clamp01(p.age / JIANGSHI_RISE);
      sy = 0.25 + 0.75 * r;
      sx = 1.2 - 0.2 * r;
      sp.alpha = clamp01(r * 2.5);
      sp.position.set(p.x + Math.sin(p.age * 60) * (1 - r) * 1.5, p.y);
    } else if (u >= 0) {
      lift = Math.sin(Math.PI * u) * JIANGSHI_HOP_H;
      sy = 1.06 - 0.06 * Math.abs(1 - 2 * u);
      sx = 0.96;
      sp.position.set(p.x, p.y - lift);
    } else {
      // landed: squash and spring back over the pause
      const k = clamp01(-u / 0.35);
      sy = 1 - 0.18 * k;
      sx = 1 + 0.14 * k;
      sp.position.set(p.x, p.y);
    }
    const face = p.vx < 0 ? -1 : 1;
    sp.scale.set(sc * sx * face, sc * sy);
    // shadow and blood haze on the floor
    const sh = 1 - lift / (JIANGSHI_HOP_H * 1.6);
    const gg = this.groundGfx;
    gg.ellipse(p.x, p.y, 15 * sc * 0.5 * sh, 5 * sc * 0.5 * sh).fill({ color: INK, alpha: 0.35 * sh });
    g.ellipse(p.x, p.y - 2, 22 * sh, 8 * sh).fill({ color: 0xa81b12, alpha: 0.16 + 0.06 * Math.sin(p.age * 9) });
    if (Math.random() < 0.35) {
      const hy = p.y - lift - JIANGSHI_H * sc * 0.5;
      this.emit(TEX_GLOW, p.x + (Math.random() - 0.5) * 18, hy + (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 20, -20 - Math.random() * 25, 0.45, 0.35, 0.8, Math.random() < 0.6 ? 0x8a1410 : 0xff5a3c, 0.4, 0.96, 0, 0);
    }
  }

  /**
   * 어림파진창 ★3 — a golden dragon of spear qi: a long serpent body weaving behind the head (only as long as it
   * has flown, so it pours out of the hero), drawn as a dark-rimmed gold tube with a pale belly line, a ridge of
   * spines and two clawed legs; the head is a horned skull with a flaming mane, a long open-jawed snout, a red
   * eye and whiskers streaming back. Gold sparks fall off the body.
   */
  private drawGoldDragon(g: Graphics, p: ProjectileRenderView, dx: number, dy: number): void {
    const nx = -dy;
    const ny = dx;
    const R = p.radius;
    const ph = p.age * 8 + p.seed * 6.28;
    const fade = Math.min(1, p.age * 8);
    const flown = p.age * Math.hypot(p.vx, p.vy);
    const segs = Math.min(DRAGON_SEGS, Math.floor(flown / DRAGON_STEP));
    // body, tail first: rim pass, gold pass, belly pass
    for (let pass = 0; pass < 3; pass++) {
      let px = p.x;
      let py = p.y;
      for (let k = 1; k <= segs; k++) {
        const along = k * DRAGON_STEP;
        const amp = DRAGON_AMP * Math.min(1, k / 3);
        const off = Math.sin(ph - k * DRAGON_FREQ) * amp;
        const x = p.x - dx * along + nx * off;
        const y = p.y - dy * along + ny * off;
        const u = 1 - k / (DRAGON_SEGS + 1);
        const r = R * (0.14 + 0.34 * u);
        if (pass === 0) g.moveTo(px, py).lineTo(x, y).stroke({ width: r * 2 + 3, color: SPEAR_GOLD_INK, alpha: 0.95 * fade, cap: 'round' });
        else if (pass === 1) g.moveTo(px, py).lineTo(x, y).stroke({ width: r * 2, color: k % 2 ? SPEAR_GOLD : 0xe0a516, alpha: fade, cap: 'round' });
        else {
          g.moveTo(px + nx * r * 0.45, py + ny * r * 0.45).lineTo(x + nx * r * 0.45, y + ny * r * 0.45).stroke({ width: r * 0.55, color: SPEAR_GOLD_PALE, alpha: 0.85 * fade, cap: 'round' });
          // ridge spine on the back side
          g.moveTo(x - nx * r * 0.7, y - ny * r * 0.7)
            .lineTo(x - dx * r * 1.1 - nx * (r + 6), y - dy * r * 1.1 - ny * (r + 6))
            .lineTo(x - dx * r * 0.2 - nx * r * 0.9, y - dy * r * 0.2 - ny * r * 0.9)
            .closePath()
            .fill({ color: 0xb81d13, alpha: 0.85 * fade });
          // scale tick across the body
          g.moveTo(x - nx * r * 0.6 + dx * 2, y - ny * r * 0.6 + dy * 2).lineTo(x - dx * 2, y - dy * 2).lineTo(x + nx * r * 0.2 + dx * 2, y + ny * r * 0.2 + dy * 2).stroke({ width: 1, color: SPEAR_GOLD_INK, alpha: 0.6 * fade });
          if (k === 3 || k === 10) {
            // a clawed leg reaching forward
            const lx = x + nx * r * 0.9;
            const ly = y + ny * r * 0.9;
            const fx2 = lx + dx * 9 + nx * 9;
            const fy2 = ly + dy * 9 + ny * 9;
            g.moveTo(lx, ly).lineTo(fx2, fy2).stroke({ width: 3, color: SPEAR_GOLD_INK, alpha: fade, cap: 'round' });
            g.moveTo(lx, ly).lineTo(fx2, fy2).stroke({ width: 1.4, color: SPEAR_GOLD, alpha: fade, cap: 'round' });
            for (let c = -1; c <= 1; c++) {
              g.moveTo(fx2, fy2).lineTo(fx2 + dx * 5 + nx * (2 + c * 3), fy2 + dy * 5 + ny * (2 + c * 3)).stroke({ width: 1.2, color: SPEAR_GOLD_INK, alpha: fade });
            }
          }
        }
        px = x;
        py = y;
      }
    }
    // head
    const hr = R * 0.6;
    const hx = p.x;
    const hy = p.y;
    // flaming mane behind the skull
    for (let m = 0; m < 4; m++) {
      const side = m % 2 ? 1 : -1;
      const len = hr * (1.5 + 0.35 * Math.sin(ph * 1.6 + m));
      const bx2 = hx - dx * hr * 0.3 - nx * side * hr * 0.3 * m * 0.5;
      const by2 = hy - dy * hr * 0.3 - ny * side * hr * 0.3 * m * 0.5;
      g.moveTo(bx2 + nx * hr * 0.35, by2 + ny * hr * 0.35)
        .lineTo(bx2 - dx * len - nx * side * hr * 0.6, by2 - dy * len - ny * side * hr * 0.6)
        .lineTo(bx2 - nx * hr * 0.35, by2 - ny * hr * 0.35)
        .closePath()
        .fill({ color: m < 2 ? 0xb81d13 : 0xe0601c, alpha: 0.9 * fade });
    }
    // antler horns swept back
    for (let sd = -1; sd <= 1; sd += 2) {
      const ax = hx - dx * hr * 0.2 - nx * hr * 0.55 + nx * sd * hr * 0.25;
      const ay = hy - dy * hr * 0.2 - ny * hr * 0.55 + ny * sd * hr * 0.25;
      const tx = ax - dx * hr * 2.0 - nx * hr * (0.9 + sd * 0.25);
      const ty = ay - dy * hr * 2.0 - ny * hr * (0.9 + sd * 0.25);
      g.moveTo(ax, ay).lineTo(tx, ty).stroke({ width: 3.4, color: SPEAR_GOLD_INK, alpha: fade, cap: 'round' });
      g.moveTo(ax, ay).lineTo(tx, ty).stroke({ width: 1.6, color: SPEAR_GOLD_PALE, alpha: fade, cap: 'round' });
      const mx = (ax + tx) * 0.5;
      const my = (ay + ty) * 0.5;
      g.moveTo(mx, my).lineTo(mx - dx * hr * 0.5 - nx * hr * 0.6, my - dy * hr * 0.5 - ny * hr * 0.6).stroke({ width: 2, color: SPEAR_GOLD_INK, alpha: fade, cap: 'round' });
    }
    // skull
    g.circle(hx, hy, hr).fill({ color: SPEAR_GOLD, alpha: fade }).stroke({ width: 2, color: SPEAR_GOLD_INK, alpha: fade });
    // long snout: upper jaw (over), lower jaw (under) opened by `jaw`
    const jaw = 0.35 + 0.2 * Math.sin(ph * 0.9);
    const sl = hr * 2.1;
    g.moveTo(hx - nx * hr * 0.8, hy - ny * hr * 0.8)
      .lineTo(hx + dx * sl - nx * hr * 0.5, hy + dy * sl - ny * hr * 0.5)
      .lineTo(hx + dx * (sl + 2) - nx * hr * 0.05, hy + dy * (sl + 2) - ny * hr * 0.05)
      .lineTo(hx + dx * hr * 0.6 + nx * hr * 0.1, hy + dy * hr * 0.6 + ny * hr * 0.1)
      .closePath()
      .fill({ color: SPEAR_GOLD, alpha: fade })
      .stroke({ width: 1.6, color: SPEAR_GOLD_INK, alpha: fade });
    g.moveTo(hx + nx * hr * 0.3, hy + ny * hr * 0.3)
      .lineTo(hx + dx * sl * 0.85 + nx * hr * (0.3 + jaw), hy + dy * sl * 0.85 + ny * hr * (0.3 + jaw))
      .lineTo(hx + dx * hr * 0.7 + nx * hr * 0.25, hy + dy * hr * 0.7 + ny * hr * 0.25)
      .closePath()
      .fill({ color: SPEAR_GOLD_DEEP, alpha: fade })
      .stroke({ width: 1.4, color: SPEAR_GOLD_INK, alpha: fade });
    // teeth glint in the open mouth, the eye, a nostril
    g.moveTo(hx + dx * hr * 1.0 + nx * hr * 0.15, hy + dy * hr * 1.0 + ny * hr * 0.15).lineTo(hx + dx * sl * 0.8 + nx * hr * 0.05, hy + dy * sl * 0.8 + ny * hr * 0.05).stroke({ width: 1.2, color: 0xffffff, alpha: 0.9 * fade });
    g.circle(hx + dx * hr * 0.15 - nx * hr * 0.42, hy + dy * hr * 0.15 - ny * hr * 0.42, hr * 0.2).fill({ color: 0xb81d13, alpha: fade }).stroke({ width: 1, color: SPEAR_GOLD_INK, alpha: fade });
    g.circle(hx + dx * sl * 0.9 - nx * hr * 0.4, hy + dy * sl * 0.9 - ny * hr * 0.4, 1.4).fill({ color: SPEAR_GOLD_INK, alpha: fade });
    // whiskers streaming back
    for (let sd = -1; sd <= 1; sd += 2) {
      const w = Math.sin(ph * 1.3 + sd);
      const wx = hx + dx * sl * 0.8 + nx * sd * hr * 0.2;
      const wy = hy + dy * sl * 0.8 + ny * sd * hr * 0.2;
      g.moveTo(wx, wy)
        .quadraticCurveTo(hx - dx * hr * 0.5 + nx * sd * hr * (2 + w * 0.6), hy - dy * hr * 0.5 + ny * sd * hr * (2 + w * 0.6), hx - dx * hr * 3.4 + nx * sd * hr * (1.2 - w * 0.8), hy - dy * hr * 3.4 + ny * sd * hr * (1.2 - w * 0.8))
        .stroke({ width: 1.6, color: SPEAR_GOLD_PALE, alpha: 0.95 * fade });
    }
    // qi roaring ahead of the jaws
    g.circle(hx + dx * (sl + 6), hy + dy * (sl + 6), hr * 0.55).fill({ color: SPEAR_GOLD_PALE, alpha: 0.4 * fade });
    if (segs > 2 && Math.random() < 0.7) {
      const k = 2 + ((Math.random() * (segs - 2)) | 0);
      const off = Math.sin(ph - k * DRAGON_FREQ) * DRAGON_AMP;
      this.emit(TEX_GLOW, p.x - dx * k * DRAGON_STEP + nx * off, p.y - dy * k * DRAGON_STEP + ny * off, (Math.random() - 0.5) * 60, -20 - Math.random() * 40, 0.3, 0.3, 0.04, Math.random() < 0.5 ? SPEAR_GOLD : SPEAR_GOLD_PALE, 0.9, 0.92, 0, 0);
    }
  }

  /**
   * 금의포박쇄 — `angle` strands of giant chain whirl round the hero like mixer blades: each runs from the hand
   * out to the reach (b.radius), swept back against the spin and sagging from hand height to the floor, ending
   * in a spiked iron weight; a faint ghost of each strand trails behind for the speed. Links alternate bar /
   * ring. Where a weight scrapes the floor in front it throws yellow-orange sparks. Segments behind the hero go
   * on the floor layer (chainBackG), the rest on top. ★3 적열화: the iron glows red-hot and smoulders.
   */
  private drawChainWhirl(g: Graphics, b: FxBurst): void {
    const n = Math.max(1, Math.round(b.angle));
    const hot = b.star === 3;
    const R = b.radius;
    const fade = clamp01(b.age / 0.12) * clamp01((b.duration - b.age) / 0.25);
    const rot = b.age * WHIRL_SPIN + b.seed * TAU;
    const dark = hot ? HOT_DARK : STEEL_DARK;
    const mid = hot ? HOT_MID : STEEL_MID;
    const light = hot ? HOT_LIGHT : STEEL_LIGHT;
    const back = this.chainBackG;
    const bx = b.x;
    const by = b.y;
    // the swept disc on the floor
    back.ellipse(bx, by, R, R * WHIRL_SQUASH).fill({ color: hot ? HOT_GLOW : STEEL_MID, alpha: 0.07 * fade });
    back.ellipse(bx, by, R, R * WHIRL_SQUASH).stroke({ width: 2, color: dark, alpha: 0.22 * fade });
    const pulse = hot ? 0.75 + 0.25 * Math.sin(b.age * 18) : 1;
    for (let s = 0; s < n; s++) {
      const th = rot + (s * TAU) / n;
      // speed blur: the weight's path just behind it, a fading swish on the swept ellipse
      for (let gh = 1; gh <= 6; gh++) {
        const a0 = th - WHIRL_SWEEP - (gh - 1) * 0.13;
        const a1 = a0 - 0.13;
        const s0 = Math.sin(a0);
        const gg = s0 < 0 ? back : g;
        const ox = s0 < 0 ? bx : 0;
        const oy = s0 < 0 ? by : 0;
        gg.moveTo(ox + Math.cos(a0) * R, oy + s0 * R * WHIRL_SQUASH)
          .lineTo(ox + Math.cos(a1) * R, oy + Math.sin(a1) * R * WHIRL_SQUASH)
          .stroke({ width: 7 - gh, color: hot ? HOT_GLOW : STEEL_MID, alpha: 0.4 * (1 - gh / 7) * fade, cap: 'round' });
      }
      let px = Math.cos(th) * 14;
      let py = Math.sin(th) * 14 * WHIRL_SQUASH - WHIRL_LIFT;
      for (let k = 1; k <= WHIRL_LINKS; k++) {
        const u = k / WHIRL_LINKS;
        const ph = th - WHIRL_SWEEP * u * u;
        const r = 14 + (R - 14) * u;
        const x = Math.cos(ph) * r;
        const y = Math.sin(ph) * r * WHIRL_SQUASH - WHIRL_LIFT * (1 - u);
        const behind = Math.sin(ph) < -0.05;
        const gg = behind ? back : g;
        const ox = behind ? bx : 0;
        const oy = behind ? by : 0;
        const a = fade * (behind ? 0.85 : 1);
        if (hot) gg.moveTo(ox + px, oy + py).lineTo(ox + x, oy + y).stroke({ width: 10, color: HOT_GLOW, alpha: 0.2 * a * pulse, cap: 'round' });
        if (k % 2 === 1) {
          // bar link
          gg.moveTo(ox + px, oy + py).lineTo(ox + x, oy + y).stroke({ width: 9, color: dark, alpha: a, cap: 'round' });
          gg.moveTo(ox + px, oy + py).lineTo(ox + x, oy + y).stroke({ width: 4.5, color: mid, alpha: a, cap: 'round' });
          gg.moveTo(ox + px * 0.6 + x * 0.4, oy + py * 0.6 + y * 0.4 - 1).lineTo(ox + x, oy + y - 1).stroke({ width: 1.2, color: light, alpha: 0.9 * a * pulse });
        } else {
          // ring link, seen edge-on in the middle of the gap
          const mx = (px + x) * 0.5;
          const my = (py + y) * 0.5;
          gg.circle(ox + mx, oy + my, 5.6).stroke({ width: 4.4, color: dark, alpha: a });
          gg.circle(ox + mx, oy + my, 5.6).stroke({ width: 2.2, color: mid, alpha: a });
          gg.circle(ox + mx - 1.4, oy + my - 2, 1.4).fill({ color: light, alpha: 0.9 * a * pulse });
        }
        px = x;
        py = y;
      }
      // the spiked iron weight at the end
      const tipA = th - WHIRL_SWEEP;
      const behind = Math.sin(tipA) < -0.05;
      const gg = behind ? back : g;
      const wx = (behind ? bx : 0) + px;
      const wy = (behind ? by : 0) + py;
      const wr = hot ? 10 : 9;
      if (hot) gg.circle(wx, wy, wr * 2).fill({ color: HOT_GLOW, alpha: 0.22 * fade * pulse });
      for (let k = 0; k < 4; k++) {
        const sa = rot * 1.7 + (k * Math.PI) / 2;
        gg.moveTo(wx + Math.cos(sa) * wr * 0.6, wy + Math.sin(sa) * wr * 0.6).lineTo(wx + Math.cos(sa) * wr * 1.55, wy + Math.sin(sa) * wr * 1.55).stroke({ width: 2.6, color: dark, alpha: fade });
      }
      gg.circle(wx, wy, wr).fill({ color: mid, alpha: fade }).stroke({ width: 2, color: dark, alpha: fade });
      gg.circle(wx - wr * 0.3, wy - wr * 0.35, wr * 0.32).fill({ color: light, alpha: 0.9 * fade * pulse });
      // the weight scrapes the floor in front of the hero: sparks fly back off it
      if (Math.sin(tipA) > 0.35 && Math.random() < 0.75 * fade) {
        const cnt = hot ? 3 : 2;
        for (let k = 0; k < cnt; k++) {
          const ta = tipA - 1.57 + (Math.random() - 0.5) * 0.9;
          const sp = 120 + Math.random() * 200;
          this.emit(k === 0 ? TEX_SHARD : TEX_GLOW, b.x + px, b.y + py + 2, Math.cos(ta) * sp, Math.sin(ta) * sp * 0.6 - 90 - Math.random() * 80, 0.22 + Math.random() * 0.2, k === 0 ? 0.3 : 0.26, 0.04, SPARK_TINTS[(Math.random() * SPARK_TINTS.length) | 0], 1, 0.9, 520, 0);
        }
      }
      // ★3: the red-hot iron smoulders
      if (hot && Math.random() < 0.25 * fade) {
        this.emit(TEX_GLOW, b.x + px * 0.6, b.y + py * 0.6, (Math.random() - 0.5) * 20, -40 - Math.random() * 30, 0.35, 0.35, 0.7, Math.random() < 0.5 ? HOT_GLOW : 0xffb347, 0.35, 0.96, 0, 0);
      }
    }
  }

  /**
   * 혈천파쇄권 in flight (pixel-art): an animated blazing palm-qi sprite arcing up from chest height and
   * plunging palm-first onto the target along its real screen-space parabolic tangent, trailing two fading
   * pixel afterimages, a dithered ink ground shadow, and restrained ember/venom sparks.
   */
  private drawThrownPalm(sp: Sprite, p: ProjectileRenderView, base: number): void {
    const atlas = this.ensurePalmFx();
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const d0 = p.arcD0 > 0 ? p.arcD0 : speed * 0.6;
    const H = Math.min(PALM_ARC_MAX, PALM_ARC_BASE + d0 * PALM_ARC_PER_PX);
    const u = clamp01((p.age * speed) / d0);
    const arcY = H * 4 * u * (1 - u) + 30 * (1 - u);
    const x = p.x;
    const y = p.y - arcY;

    // Screen-space tangent of the parabolic flight path (palm launches upward-forward, then slams down)
    const duDt = speed / d0;
    const dyArcDt = p.vy - (H * 4 * (1 - 2 * u) - 30) * duDt;
    const rot = Math.atan2(dyArcDt, p.vx);
    const flipY = p.vx < 0 ? -1 : 1;
    const sc = PALM_FLY_SCALE * base;

    const frames = atlas.fly;
    const fi = Math.floor((p.age + p.seed * 2) * PALM_FLY_FPS) % frames.length;
    sp.texture = frames[fi < 0 ? fi + frames.length : fi];
    sp.anchor.set(atlas.flyAnchorX, atlas.flyAnchorY);
    sp.position.set(x, y);
    sp.rotation = rot;
    sp.scale.set(sc, sc * flipY);
    sp.alpha = 1;
    sp.visible = true;

    // Pixel-art dithered ink ground shadow directly underneath, sharper as the palm descends
    if (this.palmShadowUsed < PALM_SHADOW_POOL) {
      const sh = this.palmShadowSprites[this.palmShadowUsed++];
      const lift = 1 - u;
      sh.texture = atlas.shadow;
      sh.position.set(x, p.y);
      sh.scale.set(sc * (1.05 - 0.35 * lift), sc * (1.05 - 0.35 * lift));
      sh.alpha = 0.85 - 0.32 * lift;
      sh.visible = true;
    }

    // Two subtle pixel-art afterimage ghosts trailing behind along the arc
    const ux = p.vx / speed;
    const uy = p.vy / speed;
    for (let k = 2; k >= 1; k--) {
      const back = k * 0.036;
      const ga = p.age - back;
      if (ga <= 0 || this.palmGhostUsed >= PALM_GHOST_POOL) continue;
      const gu = clamp01((ga * speed) / d0);
      const gx = p.x - ux * speed * back;
      const gy = p.y - uy * speed * back - (H * 4 * gu * (1 - gu) + 30 * (1 - gu));
      const gdy = p.vy - (H * 4 * (1 - 2 * gu) - 30) * duDt;
      const gh = this.palmGhostSprites[this.palmGhostUsed++];
      const gfi = Math.floor((ga + p.seed * 2) * PALM_FLY_FPS) % frames.length;
      const gsc = sc * (1 - k * 0.08);
      gh.texture = frames[gfi < 0 ? gfi + frames.length : gfi];
      gh.anchor.set(atlas.flyAnchorX, atlas.flyAnchorY);
      gh.position.set(gx, gy);
      gh.rotation = Math.atan2(gdy, p.vx);
      gh.scale.set(gsc, gsc * flipY);
      gh.tint = k === 1 ? FLAME_BODY : PALM_CRIMSON;
      gh.alpha = k === 1 ? 0.22 : 0.09;
      gh.visible = true;
    }

    // Restrained ember & jade-venom flecks trailing off the flying palm
    if (Math.random() < 0.45) {
      const poison = Math.random() < 0.28;
      this.emit(
        poison ? TEX_INK : TEX_GLOW,
        x - Math.cos(rot) * 14 + (Math.random() - 0.5) * 10,
        y - Math.sin(rot) * 14 + (Math.random() - 0.5) * 10,
        -p.vx * 0.14 + (Math.random() - 0.5) * 24,
        -p.vy * 0.14 - 30,
        0.26 + Math.random() * 0.18,
        poison ? 0.13 : 0.2,
        0.04,
        poison ? PALM_POISON : Math.random() < 0.5 ? FLAME_CORE : FLAME_BODY,
        poison ? 0.55 : 0.85,
        0.92,
        -45,
        0
      );
    }
  }

  /** Frees a 혈천파쇄권 landing impact sprite slot. */
  private releasePalmImpact(r: number): void {
    this.poolImpactUsed[r] = 0;
    this.poolImpactSprites[r].visible = false;
  }

  /**
   * 혈천파쇄권 landing (pixel-art): an 8-frame one-shot ground slam shockwave & blazing palm flare.
   */
  private drawPalmFlash(b: FxBurst, t: number): void {
    const atlas = this.ensurePalmFx();
    if (b.block < 0) {
      let r = -1;
      for (let k = 0; k < PALM_IMPACT_RIGS; k++) {
        if (!this.poolImpactUsed[k]) {
          r = k;
          break;
        }
      }
      if (r < 0) return;
      this.poolImpactUsed[r] = 1;
      b.block = r;
      const sp = this.poolImpactSprites[r];
      const sc = b.radius / atlas.impactNatR;
      const flipX = Math.cos(b.angle) < 0 ? -1 : 1;
      sp.anchor.set(atlas.impactAnchorX, atlas.impactAnchorY);
      sp.position.set(b.x, b.y);
      sp.scale.set(sc * flipX, sc);
      sp.alpha = 1;
      sp.visible = true;
    }
    const sp = this.poolImpactSprites[b.block];
    const frames = atlas.impact;
    const fi = Math.min(frames.length - 1, Math.floor(t * frames.length));
    sp.texture = frames[fi];
    sp.alpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
  }

  /** Frees a 혈천파쇄권 pool rig block (hides its crater base and upright flame sprites). */
  private releasePoolRig(r: number): void {
    this.poolRigUsed[r] = 0;
    this.poolBaseSprites[r].visible = false;
    this.poolFireSprites[r].visible = false;
  }

  /**
   * Claims a pixel-art pool rig for burst b: one looping scorched-crater/palm-print base sprite (quantized
   * to the nearest of 8 pixel-aligned directions) and one always-upright looping flame/miasma sprite.
   */
  private buildPoolRig(b: FxBurst): boolean {
    let r = -1;
    for (let k = 0; k < POOL_RIGS; k++) {
      if (!this.poolRigUsed[k]) {
        r = k;
        break;
      }
    }
    if (r < 0) return false;
    const atlas = this.ensurePalmFx();
    this.poolRigUsed[r] = 1;
    b.block = r;

    const aIdx = quantizePalmAngleIdx(b.angle);
    const flipX = quantizePalmFlipX(b.angle, aIdx);
    const fVar = (r + (b.seed > 0.5 ? 1 : 0)) & 1;
    this.poolAngleIdx[r] = aIdx;
    this.poolFlipX[r] = flipX;
    this.poolFireVar[r] = fVar;

    const baseSp = this.poolBaseSprites[r];
    baseSp.anchor.set(atlas.poolBaseAnchorX, atlas.poolBaseAnchorY);
    baseSp.position.set(b.x, b.y);
    baseSp.texture = atlas.poolBases[aIdx][0];
    baseSp.visible = true;

    const fireSp = this.poolFireSprites[r];
    fireSp.anchor.set(atlas.poolFireAnchorX, atlas.poolFireAnchorY);
    fireSp.position.set(b.x, b.y);
    fireSp.texture = atlas.poolFires[fVar][0];
    fireSp.visible = true;
    return true;
  }

  /**
   * 혈천파쇄권 pool (pixel-art), on the floor for its whole life: advances the seamless crater/coal/bubble
   * loop and the upright clustered flame/venom-miasma loop, easing in briskly and fading out cleanly.
   */
  private drawPalmPool(b: FxBurst, t: number): void {
    if (b.block < 0 && !this.buildPoolRig(b)) return;
    const atlas = this.ensurePalmFx();
    const r = b.block;
    const a = clamp01(t / 0.08) * (1 - clamp01((t - 0.74) / 0.26));
    const grow = 0.88 + 0.12 * easeOutCubic(clamp01(t / 0.1));
    const sc = (b.radius / atlas.poolNatR) * grow;

    const baseFrames = atlas.poolBases[this.poolAngleIdx[r]];
    const bfi = Math.floor((b.age + b.seed * 2) * POOL_BASE_FPS) % baseFrames.length;
    const baseSp = this.poolBaseSprites[r];
    baseSp.texture = baseFrames[bfi < 0 ? bfi + baseFrames.length : bfi];
    baseSp.scale.set(sc * this.poolFlipX[r], sc);
    baseSp.alpha = a;

    const fireFrames = atlas.poolFires[this.poolFireVar[r]];
    const ffi = Math.floor((b.age + b.seed * 3) * POOL_FIRE_FPS) % fireFrames.length;
    const fireSp = this.poolFireSprites[r];
    const rise = 0.65 + 0.35 * easeOutCubic(clamp01(t / 0.14));
    fireSp.texture = fireFrames[ffi < 0 ? ffi + fireFrames.length : ffi];
    fireSp.scale.set(sc, sc * rise);
    fireSp.alpha = a;
  }

  /**
   * 어검술 cast: an ensō — one brush stroke going round from b.angle, swelling then thinning toward its open
   * end, drawn in the first third of its life, then fading. Follows the hero (centred at chest height).
   */
  private drawEnso(g: Graphics, b: FxBurst, t: number): void {
    const draw = easeOutCubic(clamp01(t / 0.3));
    const fade = 1 - clamp01((t - 0.35) / 0.65);
    if (fade <= 0) return;
    const r = b.radius;
    const sweep = TAU * 0.9 * draw;
    const segs = 28;
    // tapered ribbon: outer edge forward, inner edge back
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k <= segs; k++) {
        const f = side === 0 ? k / segs : 1 - k / segs;
        const a = b.angle + sweep * f;
        const w = (2 + 7 * Math.sin(Math.PI * Math.min(1, f * 1.15))) * (side === 0 ? 1 : -1) * 0.5;
        const rr = r + w;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr * ORBIT_SQUASH_FX;
        if (side === 0 && k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
    }
    g.closePath();
    this.fl(g, b.color, 0.75 * fade);
    // dry-brush hairs along the stroke
    for (let h = -1; h <= 1; h += 2) {
      for (let k = 0; k <= segs; k++) {
        const a = b.angle + (sweep * k) / segs;
        const rr = r + h * 3.2;
        if (k === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * ORBIT_SQUASH_FX);
        else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * ORBIT_SQUASH_FX);
      }
    }
    this.st(g, 1, b.color, 0.35 * fade);
  }

  /**
   * 어검술 ink sword: the sprite plus an ink ribbon dragged along its real path (kept per slot, one point a
   * frame), so it traces the orbit circle while circling and stretches out behind once launched — a stroke
   * that swells at the sword, a crimson thread down its middle, dry-brush hairs at its edges. A flick of ink splashes off at launch; ★3 swords weave from side to side like a dragon.
   */
  private drawInkSword(g: Graphics, p: ProjectileRenderView, slot: number, sp: Sprite, base: number): void {
    const N = SWORD_TRAIL_N;
    const buf = this.swordTrail;
    const o = slot * N * 2;
    if (p.age < this.swordAge[slot] || this.swordTrailN[slot] === 0) {
      // a new sword in this slot
      this.swordTrailN[slot] = 0;
      this.swordTrailHead[slot] = 0;
      this.swordLaunch[slot] = -1;
    }
    this.swordAge[slot] = p.age;
    let x = p.x;
    let y = p.y;
    if (p.orbitT <= 0) {
      const sl = Math.hypot(p.vx, p.vy) || 1;
      if (this.swordLaunch[slot] < 0) {
        // launch: a flick of ink thrown back off the hilt
        this.swordLaunch[slot] = p.age;
        for (let k = 0; k < 5; k++) {
          const a = Math.atan2(-p.vy / sl, -p.vx / sl) + (Math.random() - 0.5) * 1.6;
          const v = 60 + Math.random() * 110;
          this.emit(TEX_INK, x, y, Math.cos(a) * v, Math.sin(a) * v, 0.3 + Math.random() * 0.2, 0.2 + Math.random() * 0.12, 0.05, k === 0 ? 0xb81d13 : INK, 0.85, 0.88, 0, 0);
        }
      }
      if (p.star === 3) {
        // the dragon weave: side to side across the flight line, from zero at the launch
        const tt = p.age - this.swordLaunch[slot];
        const off = Math.sin(tt * SWORD_WEAVE_W + p.seed * 0.5) * SWORD_WEAVE_AMP * Math.min(1, tt * 6);
        x += (-p.vy / sl) * off;
        y += (p.vx / sl) * off;
      }
    }
    // push this frame's point into the ring
    const head = this.swordTrailHead[slot];
    buf[o + head * 2] = x;
    buf[o + head * 2 + 1] = y;
    this.swordTrailHead[slot] = (head + 1) % N;
    const n = Math.min(N, this.swordTrailN[slot] + 1);
    this.swordTrailN[slot] = n;

    sp.position.set(x, y);
    if (n >= 2) {
      const prev = (head - 1 + N) % N;
      sp.rotation = Math.atan2(y - buf[o + prev * 2 + 1], x - buf[o + prev * 2]);
    }
    if (n < 3) return;

    // ribbon points: k = 0 at the sword (newest) back to the oldest
    const pts = this.boltPts; // 32 floats: room for SWORD_TRAIL_N (≤ 16) points
    for (let k = 0; k < n; k++) {
      const idx = (head - k + N) % N;
      pts[k * 2] = buf[o + idx * 2];
      pts[k * 2 + 1] = buf[o + idx * 2 + 1];
    }
    const W = SWORD_TRAIL_W * base;
    // one filled stroke (a second soft wash pass doubled the cost on phones for little gain)
    {
      const pw = W;
      for (let side = 0; side < 2; side++) {
        for (let q = 0; q < n; q++) {
          const k = side === 0 ? q : n - 1 - q;
          const ka = Math.max(0, k - 1);
          const kb = Math.min(n - 1, k + 1);
          let tx = pts[ka * 2] - pts[kb * 2];
          let ty = pts[ka * 2 + 1] - pts[kb * 2 + 1];
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl;
          ty /= tl;
          const w = pw * (1 - k / (n - 1)) * (side === 0 ? 0.5 : -0.5);
          const px = pts[k * 2] - ty * w;
          const py = pts[k * 2 + 1] + tx * w;
          if (side === 0 && q === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
      }
      g.closePath();
      this.fl(g, INK, 0.66);
    }
    // crimson thread down the front half (the sword's 검수)
    g.moveTo(pts[0], pts[1]);
    for (let k = 1; k < Math.ceil(n * 0.6); k++) g.lineTo(pts[k * 2], pts[k * 2 + 1]);
    this.st(g, 1.6, 0xb81d13, 0.7);
    // dry-brush hairs past the ribbon's edges
    g.moveTo(pts[0], pts[1]);
    for (let k = 1; k < n; k++) g.lineTo(pts[k * 2] + (k % 2 ? 2 : -2), pts[k * 2 + 1] + (k % 2 ? -2 : 2));
    this.st(g, 1, INK, 0.28);
  }

  /**
   * 백보신권 punch: a fist of blue lightning (palm, four knuckles, thumb, speed lines, a bolt glyph across it)
   * flies from the hand along b.angle for b.radius px, then bursts on the first enemy in a ring of force.
   * The burst's Graphics rides with the fist and turns to face its flight.
   */
  private drawFist(g: Graphics, b: FxBurst, t: number): void {
    if (b.block < 0) b.block = this.acquireFistRig();
    const fly = clamp01(t / FIST_FLY);
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    // accelerating into the blow
    const travel = b.radius * fly * fly;
    g.position.set(b.x + ca * travel, b.y + sa * travel);
    g.rotation = b.angle;
    const S = FIST_SCALE;
    // facing left, flip the fist over its own axis so the thumb stays underneath
    const flipY = ca < 0 ? -1 : 1;
    const r = b.block;
    const base = r * (FIST_GHOSTS + 1);
    if (fly < 1) {
      // lightning speed lines streaming behind
      for (let k = 0; k < 3; k++) {
        const yy = (-7 + k * 7) * S * 0.6;
        const jit = (Math.random() - 0.5) * 4;
        g.moveTo(-12 * S, yy);
        g.lineTo((-20 - 8 * k) * S, yy + jit);
        g.lineTo((-30 - 10 * k) * S, yy - jit);
      }
      this.st(g, 2, b.accent, 0.65);
      if (r >= 0) {
        // the fist, a blue qi halo under it, and afterimages falling behind along its path
        const glow = this.fistGlows[r];
        glow.visible = true;
        glow.position.set(b.x + ca * travel, b.y + sa * travel);
        glow.scale.set((1.1 + 0.15 * Math.random()) * S * 0.55, S * 0.45);
        glow.rotation = b.angle;
        glow.alpha = 0.4;
        for (let k = 0; k <= FIST_GHOSTS; k++) {
          const sp = this.fistSprites[base + k];
          const f = Math.max(0, fly - k * 0.16);
          const tr = b.radius * f * f;
          sp.visible = k === 0 || f > 0;
          sp.position.set(b.x + ca * tr, b.y + sa * tr);
          sp.rotation = b.angle;
          sp.scale.set(S, S * flipY);
          sp.alpha = k === 0 ? 1 : 0.5 - k * 0.13;
          sp.tint = k === 0 ? 0xffffff : FIST_BLUE;
        }
      }
      return;
    }
    // impact: the fist swells and fades inside an expanding ring of force
    const k = clamp01((t - FIST_FLY) / (1 - FIST_FLY));
    const fade = 1 - k;
    if (r >= 0) {
      for (let n = 1; n <= FIST_GHOSTS; n++) this.fistSprites[base + n].visible = false;
      const sp = this.fistSprites[base];
      sp.scale.set(S * (1 + 0.5 * k), S * (1 + 0.5 * k) * flipY);
      sp.alpha = fade;
      const glow = this.fistGlows[r];
      glow.scale.set(S * (0.6 + 0.9 * k), S * (0.6 + 0.9 * k));
      glow.alpha = 0.35 * fade;
    }
    const rr = (14 + 34 * easeOutCubic(k)) * S * 0.7;
    g.circle(0, 0, rr);
    this.st(g, 4 * fade + 1, b.accent, 0.8 * fade);
    g.circle(0, 0, rr * 0.7);
    this.st(g, 1.6, b.color, 0.9 * fade);
  }

  /** Builds the flying-fist sprite rigs on the first punch (the fist texture is baked then). */
  private ensureFistRigs(): void {
    if (this.fistReady) return;
    this.fistReady = true;
    const tex = getFistFxAtlas();
    const layer = this.bursts[0].gfx.parent!;
    for (let r = 0; r < FIST_RIGS; r++) {
      const glow = new Sprite(tex.glow);
      glow.anchor.set(0.5);
      glow.tint = FIST_BLUE;
      glow.visible = false;
      layer.addChild(glow);
      this.fistGlows.push(glow);
      for (let k = 0; k <= FIST_GHOSTS; k++) {
        const sp = new Sprite(tex.fist);
        sp.anchor.set(0.5);
        sp.visible = false;
        layer.addChild(sp);
        this.fistSprites.push(sp);
      }
    }
  }

  private acquireFistRig(): number {
    this.ensureFistRigs();
    for (let r = 0; r < FIST_RIGS; r++) {
      if (!this.fistRigUsed[r]) {
        this.fistRigUsed[r] = 1;
        return r;
      }
    }
    return -1;
  }

  private releaseFistRig(r: number): void {
    if (r < 0 || !this.fistReady) return;
    this.fistRigUsed[r] = 0;
    this.fistGlows[r].visible = false;
    const base = r * (FIST_GHOSTS + 1);
    for (let k = 0; k <= FIST_GHOSTS; k++) this.fistSprites[base + k].visible = false;
  }

  /** Current crawling over a struck body: three tiny jagged arcs round it, re-struck every frame. */
  private drawShock(g: Graphics, b: FxBurst, t: number): void {
    const fade = (1 - t) * (0.6 + 0.4 * Math.random());
    const r = b.radius;
    const cy = -r * 0.5;
    // 3 arcs × 5 joints, kept so the glow and the core trace the same jagged path
    const pts = this.boltPts;
    for (let n = 0; n < 3; n++) {
      const a0 = Math.random() * TAU;
      const span = 0.9 + Math.random() * 0.8;
      for (let s = 0; s <= 4; s++) {
        const a = a0 + (span * s) / 4;
        const rr = r * (1.05 + (Math.random() - 0.5) * 0.5);
        pts[(n * 5 + s) * 2] = Math.cos(a) * rr;
        pts[(n * 5 + s) * 2 + 1] = cy + Math.sin(a) * rr * 1.2;
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let n = 0; n < 3; n++) {
        for (let s = 0; s <= 4; s++) {
          const q = (n * 5 + s) * 2;
          if (s === 0) g.moveTo(pts[q], pts[q + 1]);
          else g.lineTo(pts[q], pts[q + 1]);
        }
      }
      if (pass === 0) this.st(g, 3.2, b.color, 0.55 * fade);
      else this.st(g, 1.2, b.accent, 0.95 * fade);
    }
  }

  /** 백보신권 cast: a shockwave cone bursting forward off the fist (two arcs) and a flash at the knuckles. */
  private drawPunch(g: Graphics, b: FxBurst, t: number): void {
    const k = easeOutCubic(t);
    const fade = 1 - t;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    for (let ring = 0; ring < 2; ring++) {
      const r = b.radius * (0.4 + k * (ring === 0 ? 1 : 0.7));
      const off = r * 0.5;
      const cx = ca * off;
      const cy = sa * off;
      const half = 0.95;
      for (let s = 0; s <= 8; s++) {
        const a = b.angle - half + (2 * half * s) / 8;
        const px = cx + Math.cos(a) * r * 0.6;
        const py = cy + Math.sin(a) * r * 0.6;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      this.st(g, (ring === 0 ? 4 : 2) * fade + 1, ring === 0 ? b.color : b.accent, 0.85 * fade);
    }
    g.circle(0, 0, 6 + 8 * fade);
    this.fl(g, b.accent, 0.8 * fade);
  }

  /**
   * 구천뇌격 scorch on the floor where the bolt struck: a sooty blot and branching cracks that glow violet
   * at first, then cool to ink and fade.
   */
  private drawScorch(b: FxBurst, t: number): void {
    const g = this.groundGfx;
    const fade = 1 - clamp01((t - 0.5) / 0.5);
    if (fade <= 0) return;
    const hot = 1 - clamp01(t / 0.35);
    const r = b.radius;
    const sq = TAIJI_SQUASH;
    g.ellipse(b.x, b.y, r, r * sq);
    this.fl(g, b.color, 0.3 * fade);
    g.ellipse(b.x, b.y, r * 0.55, r * 0.55 * sq);
    this.fl(g, b.color, 0.35 * fade);
    // cracks: six crooked branches out from the centre, each with a twig
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * TAU + hash01(b.seed, k) * 0.8;
      let px = b.x;
      let py = b.y;
      g.moveTo(px, py);
      for (let s = 1; s <= 4; s++) {
        const a = a0 + (hash01(b.seed, k * 7 + s) - 0.5) * 0.9;
        const len = r * (0.3 + 0.12 * s) * (0.8 + 0.4 * hash01(b.seed, k + 40));
        px += Math.cos(a) * len * 0.5;
        py += Math.sin(a) * len * 0.5 * sq;
        g.lineTo(px, py);
        if (s === 2) {
          const ta = a + (hash01(b.seed, k + 60) < 0.5 ? 0.7 : -0.7);
          g.lineTo(px + Math.cos(ta) * r * 0.3, py + Math.sin(ta) * r * 0.3 * sq);
          g.moveTo(px, py);
        }
      }
    }
    this.st(g, 2.2, b.color, 0.75 * fade);
    if (hot > 0) this.st(g, 1.2, b.accent, 0.95 * hot);
  }

  /**
   * 현무빙갑 cast — a tortoise shell of ice spreads flat under the feet (overshooting a little) while a frost
   * aura wraps the body; at SHELL_BURST_T the shell's rim cracks, shards skitter out and a jagged frost ring
   * runs over the floor to the radius with ice spikes jutting up along its front. The aura then lets go
   * (★3: the guard keeps both shell and aura up).
   */
  private drawTortoise(g: Graphics, b: FxBurst, t: number): void {
    const big = b.star === 3;
    const shellR = GROUND_SHELL_R * (big ? 1.12 : 1);
    if (t < SHELL_BURST_T) {
      const k = t / SHELL_BURST_T;
      const s = k < 0.45 ? 0.5 + 0.62 * easeOutCubic(k / 0.45) : 1.12 - 0.12 * ((k - 0.45) / 0.55);
      const glow = k > 0.6 ? (k - 0.6) / 0.4 : 0;
      this.drawGroundShell(b.x, b.y, shellR * s, 0.32 + 0.25 * glow, 0.95, 2 + glow * 1.4);
    } else {
      const k = clamp01((t - SHELL_BURST_T) / 0.3);
      if (k < 1) this.drawGroundShell(b.x, b.y, shellR * (1 + 0.08 * k), 0.3 * (1 - k), 0.9 * (1 - k), 2);
      if (b.step === 0) {
        b.step = 1;
        const n = big ? 16 : 11;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + Math.random() * 0.3;
          const sp = 200 + Math.random() * 180;
          this.emit(TEX_SHARD, b.x + Math.cos(a) * shellR, b.y + Math.sin(a) * shellR * TAIJI_SQUASH, Math.cos(a) * sp, Math.sin(a) * sp * TAIJI_SQUASH - 70, 0.3 + Math.random() * 0.2, 0.6 + Math.random() * 0.35, 0.2, i % 2 ? FROST_WHITE : b.accent, 0.95, 0.88, 380, (Math.random() - 0.5) * 12);
        }
        this.emit(TEX_GLOW, b.x, b.y - 10, 0, 0, 0.2, 3.4, 1, FROST_WHITE, 0.75, 1, 0, 0);
      }
    }
    // frost motes rise off the barrier while it holds (the bubble itself is the iceShield pixelfx)
    const auraA = clamp01(t / 0.12) * (1 - clamp01((t - 0.55) / 0.45));
    this.auraMotes(this.frameDt, b.x, b.y, 25 * auraA);

    // frost wave across the floor (world coords on the ground layer)
    const wt = (t - SHELL_BURST_T * 0.8) / (1 - SHELL_BURST_T * 0.8);
    if (wt <= 0) return;
    const run = easeOutCubic(clamp01(wt / 0.7));
    const fade = 1 - clamp01((wt - 0.45) / 0.55);
    const R = 28 + (b.radius - 28) * run;
    const sq = TAIJI_SQUASH;
    const gg = this.groundGfx;
    const teeth = 28;
    for (let i = 0; i <= teeth; i++) {
      const a = (i / teeth) * TAU;
      const rr = R * (i % 2 === 0 ? 1 : 0.9 + 0.05 * hash01(b.seed, i));
      const px = b.x + Math.cos(a) * rr;
      const py = b.y + Math.sin(a) * rr * sq;
      if (i === 0) gg.moveTo(px, py);
      else gg.lineTo(px, py);
    }
    gg.closePath();
    this.fl(gg, b.accent, 0.22 * fade);
    gg.ellipse(b.x, b.y, R, R * sq);
    this.st(gg, 3, ICE_BLUE, 0.7 * fade);
    gg.ellipse(b.x, b.y, R * 0.93, R * 0.93 * sq);
    this.st(gg, 1.2, 0xffffff, 0.8 * fade);

    // ice spikes jutting up along the wave front (in front of / over the figures)
    const spikes = big ? 18 : 13;
    const rise = 1 - clamp01((wt - 0.55) / 0.45);
    for (let i = 0; i < spikes; i++) {
      const a = ((i + hash01(b.seed, i + 50) * 0.6) / spikes) * TAU;
      const px = Math.cos(a) * R;
      const py = Math.sin(a) * R * sq;
      const h = (14 + 12 * hash01(b.seed, i + 90)) * (big ? 1.25 : 1) * rise * clamp01(wt * 4);
      if (h < 1) continue;
      const w = 4 + 2 * hash01(b.seed, i + 7);
      const lean = Math.cos(a) * 4;
      g.moveTo(px - w, py);
      g.lineTo(px + lean, py - h);
      g.lineTo(px + w, py);
      g.closePath();
    }
    this.fl(g, FROST_WHITE, 0.92 * fade);
    this.st(g, 1.1, ICE_BLUE, 0.9 * fade);
  }

  /** 현무빙갑 ★3 root: a ring of ice spikes clamped round an enemy's feet; they crack apart when it ends. */
  private drawIceRoot(g: Graphics, b: FxBurst, t: number): void {
    const life = b.duration;
    const age = t * life;
    const grow = easeOutCubic(clamp01(age / 0.14));
    const end = clamp01((life - age) / 0.18);
    const r = b.radius;
    if (end < 0.5 && b.step === 0) {
      b.step = 1;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + Math.random() * 0.4;
        const sp = 70 + Math.random() * 80;
        this.emit(TEX_SHARD, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.5, Math.cos(a) * sp, -40 - Math.random() * 60, 0.3, 0.5, 0.15, i % 2 ? FROST_WHITE : ICE_BLUE, 0.95, 0.9, 380, (Math.random() - 0.5) * 10);
      }
    }
    if (end <= 0) return;
    // frosted patch on the floor
    const gg = this.groundGfx;
    gg.ellipse(b.x, b.y + 2, r * 1.5 * grow, r * 0.7 * grow);
    this.fl(gg, FROST_WHITE, 0.4 * end);
    gg.ellipse(b.x, b.y + 2, r * 1.5 * grow, r * 0.7 * grow);
    this.st(gg, 1.4, ICE_BLUE, 0.6 * end);
    // spikes: back row first so the front row overlaps it
    const n = 7;
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5 * hash01(b.seed, i)) / n) * TAU;
        const sn = Math.sin(a);
        if ((row === 0) !== (sn < 0)) continue;
        const px = Math.cos(a) * r * 1.15;
        const py = 2 + sn * r * 0.55;
        const h = r * (0.9 + 0.7 * hash01(b.seed, i + 11)) * grow;
        const w = r * 0.28;
        const lean = Math.cos(a) * r * 0.35;
        g.moveTo(px - w, py);
        g.lineTo(px + lean, py - h);
        g.lineTo(px + w, py);
        g.closePath();
      }
      this.fl(g, FROST_WHITE, (row === 0 ? 0.75 : 0.92) * end);
      this.st(g, 1.2, ICE_BLUE, 0.9 * end);
    }
  }

  /** 만천화우 landing stain on the floor: a green splotch spreading under a thin ring, then soaking away. */
  private drawVenom(b: FxBurst, t: number): void {
    const gg = this.groundGfx;
    const spread = easeOutCubic(clamp01(t / 0.25));
    const fade = 1 - clamp01((t - 0.3) / 0.7);
    if (fade <= 0) return;
    const r = b.radius * (0.5 + 0.5 * spread);
    // a lumpy splotch: three overlapping ellipses offset by the seed
    for (let k = 0; k < 3; k++) {
      const a = b.seed * TAU + k * 2.1;
      const o = r * 0.22;
      gg.ellipse(b.x + Math.cos(a) * o, b.y + Math.sin(a) * o * 0.5, r * (0.7 - k * 0.1), r * (0.7 - k * 0.1) * 0.5);
    }
    this.fl(gg, b.color, 0.3 * fade);
    gg.ellipse(b.x, b.y, r * 1.05, r * 0.52);
    this.st(gg, 1.6, b.accent, 0.6 * fade * (1 - spread * 0.5));
  }

  /**
   * 만천화우 needles in flight: each thrown projectile is drawn as a little cluster of dark poison needles
   * arcing up out of the hand and pouring down onto the target, with lime-glinting tails and a shadow
   * sliding along the floor beneath. The arc height comes from the throw distance; progress from the
   * projectile (arcU). Needles fired straight (no target in range) fly flat.
   */
  private drawNeedles(g: Graphics, p: ProjectileRenderView): void {
    const big = p.star === 3;
    const d0 = p.arcD0;
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const gx = p.vx / speed;
    const gy = p.vy / speed;
    const nx = -gy;
    const ny = gx;
    const H = d0 > 0 ? Math.min(NEEDLE_ARC_MAX, NEEDLE_ARC_BASE + d0 * NEEDLE_ARC_PER_PX) : 0;
    // the cluster tightens onto the target as it comes down
    const converge = d0 > 0 ? clamp01((1 - p.arcU) * 3) : 1;
    const pts = this.boltPts;
    const len = big ? 34 : 26;
    const w = big ? 2.8 : 2;

    for (let k = 0; k < NEEDLE_CLUSTER; k++) {
      const lag = k * NEEDLE_LAG_PX * converge;
      if (d0 > 0 && p.arcU * d0 < lag + 4) continue; // not out of the hand yet
      const side = (k === 0 ? 0 : k === 1 ? 1 : -1) * 9 * converge + (p.seed - 0.5) * 6 * converge;
      // head + 5 tail samples, each `back` px behind the head along the ground line, lifted by the arc
      for (let j = 0; j <= 5; j++) {
        const back = lag + j * 15;
        const u = d0 > 0 ? clamp01(p.arcU - back / d0) : 1;
        const h = d0 > 0 ? H * 4 * u * (1 - u) + NEEDLE_HAND_Y * (1 - u) : 0;
        pts[j * 2] = p.x - gx * back + nx * side;
        pts[j * 2 + 1] = p.y - gy * back + ny * side - h;
      }
      const hx = pts[0];
      const hy = pts[1];
      let dx = hx - pts[2];
      let dy = hy - pts[3];
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= d;
      dy /= d;

      // venom tail
      g.moveTo(hx, hy);
      for (let j = 1; j <= 5; j++) g.lineTo(pts[j * 2], pts[j * 2 + 1]);
      this.st(g, big ? 4.5 : 3.5, VENOM_GREEN, 0.28);
      g.moveTo(hx, hy);
      for (let j = 1; j <= 3; j++) g.lineTo(pts[j * 2], pts[j * 2 + 1]);
      this.st(g, 1.2, VENOM_LIME, 0.85);

      // the needle: dark steel sliver, lime-poisoned tip
      const tx = hx + dx * len * 0.35;
      const ty = hy + dy * len * 0.35;
      const bx = hx - dx * len * 0.65;
      const by = hy - dy * len * 0.65;
      g.moveTo(bx, by);
      g.lineTo(hx - dy * w, hy + dx * w);
      g.lineTo(tx, ty);
      g.lineTo(hx + dy * w, hy - dx * w);
      g.closePath();
      this.fl(g, VENOM_DARK, 0.95);
      g.moveTo(hx, hy);
      g.lineTo(tx, ty);
      this.st(g, 1.6, VENOM_LIME, 1);

      if (k === 0 && d0 > 0) {
        // shadow sliding on the floor, sharper as the needles come down
        const u = p.arcU;
        const lift = 4 * u * (1 - u);
        this.groundGfx.ellipse(p.x, p.y, 7 - lift * 3, 2.6 - lift);
        this.fl(this.groundGfx, VENOM_DARK, 0.28 - lift * 0.15);
      }
      if (k === 0 && Math.random() < 0.22) {
        // a drop of venom falling off
        this.emit(TEX_GLOW, hx, hy, (Math.random() - 0.5) * 30, 20, 0.35, 0.22, 0.08, VENOM_GREEN, 0.9, 0.96, 380, 0);
      }
    }
  }

  /**
   * 태극혜검진 cast: only reports how visible the whirl is this frame — the strongest of the overlapping casts
   * wins, and updateTaijiRig() draws it once from prebuilt geometry.
   */
  private drawTaiji(b: FxBurst): void {
    const a = clamp01(b.age / TAIJI_FADE_IN) * clamp01((b.duration - b.age) / TAIJI_FADE_OUT);
    if (a <= this.taijiA) return;
    this.taijiA = a;
    this.taijiR = b.radius;
    this.taijiStar = b.star;
    this.taijiX = b.x;
    this.taijiY = b.y;
    this.taijiAccent = b.accent;
  }

  /**
   * 태극혜검진 — under the feet, a flat ink taiji (S-curve, filled yin half, two eyes) turning slowly; round the
   * body, a black and a white crescent of sword-qi chasing each other on the hit radius, shedding flecks;
   * ★3 adds the turning dashed qi wall that swallows shots. The whirl is on almost all the time, so its
   * geometry is built once (per radius / star) in flat circle space and only turned, squashed onto the floor
   * plane and faded here — no per-frame tessellation.
   */
  private updateTaijiRig(): void {
    const a = this.taijiA;
    this.taijiA = 0;
    const floor = this.taijiFloor;
    const blades = this.taijiBlades;
    if (a <= 0) {
      floor.visible = false;
      blades.visible = false;
      return;
    }
    const R = this.taijiR;
    const big = this.taijiStar === 3;
    if (R !== this.taijiBuiltR || this.taijiStar !== this.taijiBuiltStar) this.buildTaijiRig(R, big, this.taijiAccent);

    floor.visible = true;
    floor.alpha = a;
    floor.position.set(this.taijiX, this.taijiY + 2);
    this.taijiFloorG.rotation = -this.time * 1.4;
    this.taijiRingG.visible = big;
    this.taijiRingG.rotation = -this.time * 2.2;

    const head0 = this.time * TAIJI_SPIN;
    blades.visible = true;
    blades.alpha = a;
    blades.position.set(this.taijiX, this.taijiY + TAIJI_CY);
    this.taijiBladesG.rotation = head0;
    this.taijiSwirlG.rotation = head0 * 0.7 + 0.6;

    // ★3 기류막: dust torn off the floor and whirled round the wall of air, rising as it drifts outward
    if (big) {
      const n = Math.random() < a * 0.95 ? 3 : 0;
      for (let k = 0; k < n; k++) {
        const ang = Math.random() * TAU;
        const fine = k === 2;
        this.emitOrbit(
          fine ? TEX_SHARD : TEX_GLOW,
          this.taijiX,
          this.taijiY,
          R * (0.75 + Math.random() * 0.35),
          ang,
          TAIJI_SPIN * (0.8 + Math.random() * 0.4),
          R * 0.25,
          TAIJI_SQUASH,
          -28 - Math.random() * 30,
          0.7 + Math.random() * 0.4,
          fine ? 0.22 : 0.7 + Math.random() * 0.4,
          fine ? 0.12 : 1.4,
          TAIJI_DUST[(Math.random() * TAIJI_DUST.length) | 0],
          fine ? 0.85 : 0.55
        );
      }
    }

    // flecks thrown off the head of each crescent
    const orbit = R * 0.92;
    for (let c = 0; c < 2; c++) {
      if (Math.random() >= 0.3 * a) continue;
      const head = head0 + c * Math.PI;
      const white = c === 1;
      const hx = this.taijiX + Math.cos(head) * orbit;
      const hy = this.taijiY + TAIJI_CY + Math.sin(head) * orbit * TAIJI_SQUASH;
      const sp = 90 + Math.random() * 80;
      this.emit(white ? TEX_GLOW : TEX_INK, hx, hy, -Math.sin(head) * sp + Math.cos(head) * 30, Math.cos(head) * TAIJI_SQUASH * sp, 0.3, white ? 0.3 : 0.2, 0.04, white ? this.taijiAccent : INK, 0.85, 0.9, 0, 0);
    }
  }

  /** Builds the 태극혜검진 rig geometry for hit radius R (flat circle space; the containers squash it). */
  private buildTaijiRig(R: number, big: boolean, accent: number): void {
    this.taijiBuiltR = R;
    this.taijiBuiltStar = big ? 3 : 1;

    // floor taiji
    const f = this.taijiFloorG;
    f.clear();
    const tr = R * 0.58;
    f.circle(0, 0, tr);
    this.fl(f, PAPER_WHITE, 0.45);
    this.taijiPath(f, tr);
    this.fl(f, INK, 0.42);
    f.circle(0, 0, tr);
    this.st(f, 2.6, INK, 0.55);
    f.circle(0, 0, tr * 1.12);
    this.st(f, 1, INK, 0.22);
    // the two eyes: a pale dot in the ink half, an ink dot in the pale half
    f.circle(0, tr * 0.5, tr * 0.14);
    this.fl(f, PAPER_WHITE, 0.85);
    f.circle(0, -tr * 0.5, tr * 0.14);
    this.fl(f, INK, 0.5);

    // ★3 qi wall: dashed ring on the hit radius
    const ring = this.taijiRingG;
    ring.clear();
    const dashes = 18;
    for (let d = 0; d < dashes; d++) {
      const d0 = (d / dashes) * TAU;
      const d1 = d0 + (TAU / dashes) * 0.55;
      ring.moveTo(Math.cos(d0) * R, Math.sin(d0) * R);
      for (let k = 1; k <= 3; k++) {
        const da = d0 + ((d1 - d0) * k) / 3;
        ring.lineTo(Math.cos(da) * R, Math.sin(da) * R);
      }
    }
    this.st(ring, 2, INK, 0.4);

    // the chasing crescents: tapered ribbons on the orbit, thick at the head (angle 0 / π), a hair at the tail
    const bl = this.taijiBladesG;
    bl.clear();
    const orbit = R * 0.92;
    const sweep = big ? 2.2 : 1.9;
    const segs = 14;
    const baseW = big ? 15 : 13;
    for (let c = 0; c < 2; c++) {
      const head = c * Math.PI;
      for (let side = 0; side < 2; side++) {
        for (let k = 0; k <= segs; k++) {
          const t = side === 0 ? k / segs : 1 - k / segs;
          const ang = head - sweep * t;
          const rr = orbit + (baseW * (1 - t) * (1 - t) + 0.6) * 0.5 * (side === 0 ? 1 : -1);
          if (side === 0 && k === 0) bl.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
          else bl.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        }
      }
      bl.closePath();
      if (c === 1) {
        // the white crescent gets an ink rim so it reads on the hanji
        this.fl(bl, accent, 0.95);
        this.st(bl, 1.3, INK, 0.6);
      } else {
        this.fl(bl, INK, 0.9);
      }
    }

    // faint inner swirl linking the two, so it reads as one taiji motion
    const sw = this.taijiSwirlG;
    sw.clear();
    for (let c = 0; c < 2; c++) {
      const h = c * Math.PI;
      sw.moveTo(Math.cos(h) * orbit * 0.55, Math.sin(h) * orbit * 0.55);
      for (let k = 1; k <= 8; k++) {
        const t = k / 8;
        const ang = h - t * 1.6;
        const rr = orbit * (0.55 + 0.35 * t);
        sw.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      this.st(sw, 1.4, c === 0 ? INK : accent, 0.35);
    }
  }

  /** The yin half of a taiji of radius r at the origin: big half-disc plus the two small half-discs of the S. */
  private taijiPath(g: Graphics, r: number): void {
    const n = 20;
    // outer arc: from +x through +y to −x
    for (let i = 0; i <= n; i++) {
      const ang = (Math.PI * i) / n;
      if (i === 0) g.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
      else g.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    // small arc centred at −r/2 bulging out, back to the centre
    for (let i = 1; i <= n; i++) {
      const ang = Math.PI + (Math.PI * i) / n;
      g.lineTo(-r * 0.5 + Math.cos(ang) * r * 0.5, Math.sin(ang) * r * 0.5);
    }
    // small arc centred at +r/2 bulging in, back to +r
    for (let i = 1; i <= n; i++) {
      const ang = Math.PI - (Math.PI * i) / n;
      g.lineTo(r * 0.5 + Math.cos(ang) * r * 0.5, Math.sin(ang) * r * 0.5);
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
  /** A particle circling (cx, cy) on a squashed ring that drifts outward and lifts, following the hero. */
  private emitOrbit(tex: number, cx: number, cy: number, r: number, a: number, w: number, grow: number, squash: number, lift: number, life: number, scale0: number, scale1: number, tint: number, alpha: number): void {
    const p = this.emit(tex, cx, cy, 0, 0, life, scale0, scale1, tint, alpha, 1, 0, 0);
    if (!p) return;
    p.mode = 1;
    p.cx = cx;
    p.cy = cy;
    p.orbitR = r;
    p.orbitA = a;
    p.orbitW = w;
    p.orbitGrow = grow;
    p.swayAmp = squash;
    p.vy = lift;
    p.followPlayer = true;
  }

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
        // swayAmp = the orbit's vertical squash, vy = how fast it lifts off the floor
        p.x = p.cx + Math.cos(p.orbitA) * r;
        p.y = p.cy + Math.sin(p.orbitA) * r * p.swayAmp + p.vy * (p.maxLife - p.life);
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

