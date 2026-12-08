import { Rectangle, Texture } from 'pixi.js';

/**
 * Init-only procedural pixel-art baker for 혈천파쇄권 (血天破碎拳 — Blood-Heaven Shattering Fist): a comet of
 * blood qi flies at the crowd and stamps a boiling pool of blood qi into the floor. (The shapes were painted as
 * flame and venom; the ramps below now hold blood and clotted-blood miasma.)
 *
 * Paints five nearest-neighbour sprite sets on a refined pixel grid (1 native px ≈ 1.35 world px,
 * matching pixelfx's skyStrike/plasmaBlast density and harmonizing cleanly with the hero sprite):
 *   1. `fly`       — 8-frame looping blazing palm-qi projectile with tapered comet-flame slipstream
 *                    and subtle curling dark-jade venom ribbons
 *   2. `shadow`    — soft Bayer-dithered ink ground shadow beneath the arcing palm
 *   3. `impact`    — 8-frame one-shot ground slam: high-contrast ink-edged shockwave, blazing palm
 *                    flare, and splashing venom/ember droplets
 *   4. `poolBases` — 5 quantized ground angles × 6-frame looping scorched-hanji crater, organic
 *                    charred-ink wash, mottled dark-jade venom seepage, simmering pixel bubbles,
 *                    and deeply recessed glowing-coal palm imprint (장인 掌印)
 *   5. `poolFires` — 2 seed variants × 8-frame looping upright wind-swept pixel fire clusters rooted
 *                    in the glowing coals, curling translucent jade-venom miasma wisps, and rising embers
 *
 * Strictly zero external assets; runtime update() only swaps textures on pre-allocated sprites (Zero-GC).
 */

export interface PalmFxAtlas {
  fly: Texture[];
  flyAnchorX: number;
  flyAnchorY: number;
  shadow: Texture;
  impact: Texture[];
  impactAnchorX: number;
  impactAnchorY: number;
  impactNatR: number;
  /** 5 angles: 0, +45°, -45°, +90°, -90° (mirror X covers the remaining 3 octants). */
  poolBases: Texture[][];
  poolBaseAnchorX: number;
  poolBaseAnchorY: number;
  poolNatR: number;
  /** 2 independent seed variants so overlapping ★3 pools never look identical. */
  poolFires: Texture[][];
  poolFireAnchorX: number;
  poolFireAnchorY: number;
}

const TAU = Math.PI * 2;
/** 2.5D oblique ground squash (matches TAIJI_SQUASH in MartialArtFX). */
const SQ = 0.6;

// ───────────────────────────── Palette (한지 수묵 + 핏빛 기도 + 엉긴 혈무) ─────────────────────────────

type RGB = readonly [number, number, number];

const hex = (s: string): RGB => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
];

// Ink & blood-soaked hanji tones (ground the blood qi into #E8DFD1 paper)
const INK_DEEP = hex('#1a0c0e');
const SOOT = hex('#3a1418');
const ASH = hex('#6a2a2c');
const PARCHMENT_CHAR = hex('#9a6460');

// Blood-qi ramp (painted where the flame was): black blood → dark crimson → blood red → pale rose heart
const FIRE_0 = hex('#2a0608'); // black blood
const FIRE_1 = hex('#5c0a10'); // dark clotted crimson
const FIRE_2 = hex('#8e1218'); // deep blood
const FIRE_3 = hex('#c01c22'); // blood red
const FIRE_4 = hex('#e0403a'); // bright fresh blood
const FIRE_5 = hex('#ff8a80'); // rose qi heart
const FIRE_6 = hex('#ffe0dc'); // white-pink impact flash

// Clotted blood miasma (painted where the jade venom was): ink-plum → dried blood → dull rose
const VENOM_0 = hex('#1a0a0e'); // ink-plum
const VENOM_1 = hex('#33101a'); // dried blood
const VENOM_2 = hex('#561a26'); // clotted maroon
const VENOM_3 = hex('#84303c'); // dull blood highlight
const VENOM_4 = hex('#c06a72'); // bubble glint

// 4x4 Bayer ordered dithering threshold matrix (0..15)
const BAYER = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

const bayer = (x: number, y: number): number => BAYER[((y & 3) << 2) | (x & 3)] / 16;

// ───────────────────────────── Deterministic Hash & Periodic Noise ─────────────────────────────

function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function vnoise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number, seed: number): number {
  return 0.65 * vnoise2(x, y, seed) + 0.35 * vnoise2(x * 2.13 + 7.1, y * 2.13 - 3.4, seed + 31);
}

/** Seamless periodic 1D value noise in [-1, 1], repeating every `period` units. */
function pnoise(x: number, period: number, seed: number): number {
  const p = Math.max(1, Math.round(period));
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const i0 = ((i % p) + p) % p;
  const i1 = (i0 + 1) % p;
  const a = hash2(i0, seed, 97);
  const b = hash2(i1, seed, 97);
  return (a + (b - a) * u) * 2 - 1;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

// ───────────────────────────── Pixel Buffer ─────────────────────────────

class PixelBuf {
  public readonly data: Uint8ClampedArray;
  constructor(public readonly w: number, public readonly h: number) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  /** Alpha-over blends a single integer pixel. */
  public blend(x: number, y: number, col: RGB, alpha = 1): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h || alpha <= 0.004) return;
    const idx = (iy * this.w + ix) * 4;
    const sa = alpha > 1 ? 1 : alpha;
    const da = this.data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0.001) return;
    const inv = (da * (1 - sa)) / oa;
    const s = sa / oa;
    this.data[idx] = Math.round(col[0] * s + this.data[idx] * inv);
    this.data[idx + 1] = Math.round(col[1] * s + this.data[idx + 1] * inv);
    this.data[idx + 2] = Math.round(col[2] * s + this.data[idx + 2] * inv);
    this.data[idx + 3] = Math.round(oa * 255);
  }

  /** Paints a 1px dark-ink rim around opaque pixels so bright fire reads crisply on hanji paper. */
  public outline(col: RGB, alpha: number, threshold = 135): void {
    const w = this.w;
    const h = this.h;
    const d = this.data;
    const mark = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] >= threshold) continue;
        const solid =
          (x > 0 && d[(y * w + x - 1) * 4 + 3] >= threshold) ||
          (x < w - 1 && d[(y * w + x + 1) * 4 + 3] >= threshold) ||
          (y > 0 && d[((y - 1) * w + x) * 4 + 3] >= threshold) ||
          (y < h - 1 && d[((y + 1) * w + x) * 4 + 3] >= threshold);
        if (solid) mark[y * w + x] = 1;
      }
    }
    const a = Math.round(alpha * 255);
    for (let i = 0; i < w * h; i++) {
      if (!mark[i]) continue;
      const j = i * 4;
      if (d[j + 3] >= a) continue;
      d[j] = col[0];
      d[j + 1] = col[1];
      d[j + 2] = col[2];
      d[j + 3] = a;
    }
  }
}

// ───────────────────────────── Anatomical Open-Palm SDF (장인 掌印) ─────────────────────────────

function sdTaperedCapsule(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ra: number,
  rb: number
): number {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay + 1e-6));
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  return Math.hypot(dx, dy) - (ra + (rb - ra) * h);
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Signed distance of an anatomical open palm in palm units:
 * fingers extend toward +u, wrist at -u, thumb angled upward-forward (-v).
 * Slightly crisper inter-finger gaps so all 5 digits stay clearly separated at mobile resolution.
 */
function sdPalm(u: number, v: number): number {
  // 1. Metacarpal palm body: tapered wrist heel + wide slanted knuckle bar + thenar/hypothenar pads
  const wrist = sdTaperedCapsule(u, v, -0.84, 0.04, 0.14, -0.02, 0.54, 0.7);
  const knuckles = sdTaperedCapsule(u, v, 0.34, -0.58, 0.18, 0.56, 0.26, 0.25);
  const thenar = sdTaperedCapsule(u, v, -0.46, -0.26, 0.04, -0.66, 0.35, 0.25);
  const hypothenar = sdTaperedCapsule(u, v, -0.58, 0.34, 0.08, 0.52, 0.31, 0.25);
  let palm = smin(wrist, knuckles, 0.24);
  palm = smin(palm, thenar, 0.22);
  palm = smin(palm, hypothenar, 0.2);

  // 2. Thumb (muscular base + distal phalanx, clearly separated)
  const thumb1 = sdTaperedCapsule(u, v, -0.1, -0.56, 0.28, -1.06, 0.23, 0.175);
  const thumb2 = sdTaperedCapsule(u, v, 0.28, -1.06, 0.68, -1.36, 0.165, 0.125);
  const thumb = smin(thumb1, thumb2, 0.1);

  // 3. Four fanned fingers with clear spacing and tapered tips
  const indexF = sdTaperedCapsule(u, v, 0.4, -0.58, 1.58, -0.86, 0.16, 0.105);
  const middleF = sdTaperedCapsule(u, v, 0.48, -0.17, 1.82, -0.22, 0.165, 0.105);
  const ringF = sdTaperedCapsule(u, v, 0.43, 0.23, 1.65, 0.36, 0.155, 0.1);
  const pinkyF = sdTaperedCapsule(u, v, 0.24, 0.58, 1.26, 0.9, 0.14, 0.092);

  let d = smin(palm, thumb, 0.13);
  d = smin(d, indexF, 0.09);
  d = smin(d, middleF, 0.09);
  d = smin(d, ringF, 0.09);
  d = smin(d, pinkyF, 0.09);
  return d;
}

// ───────────────────────────── Pixel Flame & Smoke Helpers ─────────────────────────────

const FIRE_TONGUE_LAYERS: ReadonlyArray<readonly [number, number, RGB]> = [
  [1.0, 1.0, FIRE_1],
  [0.78, 0.86, FIRE_2],
  [0.54, 0.66, FIRE_3],
  [0.32, 0.44, FIRE_4],
  [0.16, 0.24, FIRE_5],
];

const BACK_FIRE_LAYERS: ReadonlyArray<readonly [number, number, RGB]> = [
  [1.0, 1.0, FIRE_1],
  [0.76, 0.84, FIRE_2],
  [0.5, 0.62, FIRE_3],
  [0.24, 0.36, FIRE_4],
];

/**
 * Draws a wind-swept, noise-crackled pixel-art flame tongue rising up from (x, y)
 * with a curving tip and detached flickering wisp pixel above.
 */
function paintFlameTongue(
  buf: PixelBuf,
  x: number,
  y: number,
  h: number,
  w: number,
  lean: number,
  phase: number,
  seed: number,
  layers: ReadonlyArray<readonly [number, number, RGB]>
): void {
  if (h < 2) return;
  for (let li = 0; li < layers.length; li++) {
    const [lw, lh, col] = layers[li];
    const L = h * lh;
    for (let r = 0; r <= L; r++) {
      const u = r / Math.max(1, L);
      const jit = pnoise(phase * 3 + r * 0.28, 3, seed + li * 17) * 0.72;
      const half = w * lw * Math.pow(1 - u, 0.8) * Math.min(1, (r + 1.8) / 3.4) + jit;
      if (half < 0.35) continue;
      const wob = pnoise(phase * 2 + r * 0.18, 2, seed + 41) * u * 1.6;
      const cx = x + lean * u * u * lh + wob;
      const py = Math.round(y - r);
      const x0 = Math.round(cx - half);
      const x1 = Math.round(cx + half);
      for (let px = x0; px <= x1; px++) {
        buf.blend(px, py, col, 0.96);
      }
    }
  }
  // Detached flame lick / floating spark right off the curling tip
  const lickU = (phase + hash2(seed, 3, 19)) % 1;
  if (lickU < 0.65 && h > 7) {
    const lx = x + lean * (1 + lickU * 0.5) + pnoise(phase * 2, 2, seed + 83) * 1.8;
    const ly = y - h - 1 - lickU * 5;
    buf.blend(lx, ly, lickU < 0.3 ? FIRE_4 : FIRE_2, (1 - lickU / 0.65) * 0.9);
  }
}

/**
 * Draws a sleek, tapered horizontal flame streak streaming toward -x behind the flying palm.
 */
function paintTrailingBlade(
  buf: PixelBuf,
  x: number,
  y: number,
  len: number,
  w: number,
  curve: number,
  phase: number,
  seed: number,
  layers: ReadonlyArray<readonly [number, number, RGB]>
): void {
  if (len < 2) return;
  for (let li = 0; li < layers.length; li++) {
    const [lw, lh, col] = layers[li];
    const L = len * lh;
    for (let r = 0; r <= L; r++) {
      const u = r / Math.max(1, L);
      const jit = pnoise(phase * 3 - r * 0.24, 3, seed + li * 13) * 0.65;
      // Sleek comet taper: smoothly pinches toward the tail tip
      const half = w * lw * Math.pow(1 - u, 1.05) * Math.min(1, (r + 1.8) / 3.2) + jit;
      if (half < 0.32) continue;
      const wob = pnoise(phase * 2 - r * 0.14, 2, seed + 59) * u * 1.9;
      const cy = y + curve * u * u + wob;
      const px = Math.round(x - r);
      const y0 = Math.round(cy - half);
      const y1 = Math.round(cy + half);
      for (let py = y0; py <= y1; py++) {
        buf.blend(px, py, col, 0.94);
      }
    }
  }
}

/**
 * Draws a thin 1-2px sinuous dark-jade venom ribbon weaving along the slipstream behind the palm.
 */
function paintVenomRibbon(
  buf: PixelBuf,
  x: number,
  y: number,
  len: number,
  amp: number,
  drift: number,
  phase: number,
  seed: number
): void {
  for (let r = 0; r <= len; r++) {
    const u = r / len;
    const wave = Math.sin(u * TAU * 1.2 - phase * TAU + seed) * amp * (0.35 + 0.65 * u);
    const py = y + drift * u + wave;
    const px = x - r;
    const fade = 1 - u * u;
    if (fade < bayer(Math.round(px), Math.round(py)) * 0.8) continue;
    const col = u < 0.35 ? VENOM_3 : u < 0.72 ? VENOM_2 : VENOM_1;
    buf.blend(px, py, col, 0.86 * fade);
    if (u < 0.55) {
      buf.blend(px, py + 1, VENOM_0, 0.6 * fade);
    }
  }
}

// ───────────────────────────── Atlas Packing Helper ─────────────────────────────

function packFrames(bufs: PixelBuf[]): Texture[] {
  const count = bufs.length;
  const fw = bufs[0].w;
  const fh = bufs[0].h;
  const cols = Math.min(count, Math.max(1, Math.floor(2048 / fw)));
  const rows = Math.ceil(count / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * fw;
  canvas.height = rows * fh;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < count; i++) {
    const img = new ImageData(new Uint8ClampedArray(bufs[i].data), fw, fh);
    ctx.putImageData(img, (i % cols) * fw, Math.floor(i / cols) * fh);
  }
  const source = Texture.from(canvas).source;
  source.scaleMode = 'nearest';
  const out: Texture[] = [];
  for (let i = 0; i < count; i++) {
    out.push(new Texture({ source, frame: new Rectangle((i % cols) * fw, Math.floor(i / cols) * fh, fw, fh) }));
  }
  return out;
}

// ───────────────────────────── 1. Flying Palm (장풍 비행) ─────────────────────────────

const FLY_W = 80;
const FLY_H = 54;
const FLY_CX = 54;
const FLY_CY = 27;
const FLY_FRAMES = 8;

function bakeFlyingPalm(): Texture[] {
  const bufs: PixelBuf[] = [];
  const palmScale = 9.8; // refined pixel density (~28x25 native px hand)

  for (let f = 0; f < FLY_FRAMES; f++) {
    const phase = f / FLY_FRAMES;
    const buf = new PixelBuf(FLY_W, FLY_H);

    // 1. Sleek tapered fiery comet slipstream trailing off the wrist and fingertips (NO boxy side fins!)
    paintTrailingBlade(buf, FLY_CX - 1, FLY_CY - 6, 30 + 6 * pnoise(phase * 3, 3, 11), 3.4, -2.2, phase, 11, FIRE_TONGUE_LAYERS);
    paintTrailingBlade(buf, FLY_CX + 2, FLY_CY, 40 + 7 * pnoise(phase * 3, 3, 7), 5.2, 0, phase, 7, FIRE_TONGUE_LAYERS);
    paintTrailingBlade(buf, FLY_CX - 1, FLY_CY + 6, 29 + 6 * pnoise(phase * 3, 3, 19), 3.2, 2.2, phase, 19, FIRE_TONGUE_LAYERS);

    // 2. Thin sinuous dark-jade venom ribbons curling inside/along the outer fire wake
    paintVenomRibbon(buf, FLY_CX - 4, FLY_CY - 8, 30, 2.4, -2.5, phase, 2.1);
    paintVenomRibbon(buf, FLY_CX - 5, FLY_CY + 7, 28, 2.2, 2.2, phase, 4.9);

    // 3. Anatomical open palm rasterized cleanly onto the refined pixel grid
    const pulse = 0.5 + 0.5 * Math.sin(phase * TAU);
    for (let y = 0; y < FLY_H; y++) {
      for (let x = 0; x < FLY_W; x++) {
        const u = (x - FLY_CX) / palmScale;
        const v = (y - FLY_CY) / palmScale;
        const d = sdPalm(u, v);
        if (d > 0.05) continue;

        const coreDist = Math.hypot(u - 0.04, v + 0.02);
        const depth = -d;
        const n = fbm2(x * 0.22, y * 0.22, 13 + f) * 0.14;

        let col: RGB;
        if (d > -0.05) {
          col = FIRE_0;
        } else if (coreDist < 0.3 + 0.07 * pulse) {
          col = coreDist < 0.15 + 0.04 * pulse ? FIRE_6 : FIRE_5;
        } else if (coreDist < 0.58 + n) {
          col = FIRE_4;
        } else if (depth > 0.15 + n * 0.45) {
          col = FIRE_3;
        } else if (depth > 0.06) {
          col = FIRE_2;
        } else {
          col = FIRE_1;
        }

        // Subtle charred crease & dark-jade venom glint along the outer finger roots
        if (u > 0.4 && u < 1.25 && d > -0.11 && d < -0.025 && hash2(x, y, 5) < 0.26) {
          col = VENOM_2;
        }
        buf.blend(x, y, col, 1);
      }
    }

    // 4. Crisp 1px dark-ink contour on the palm & flame body
    buf.outline(INK_DEEP, 0.7, 140);

    // 5. Detached 1px embers & jade venom flecks painted after outline so they stay crisp sparks
    for (let i = 0; i < 10; i++) {
      const u = (phase + hash2(i, 1, 77)) % 1;
      const ex = FLY_CX - 10 - u * 38;
      const ey = FLY_CY + (hash2(i, 2, 77) - 0.5) * 22 + Math.sin(u * TAU + i) * 2.2;
      const isVenom = i % 3 === 0;
      const col = isVenom ? (u < 0.45 ? VENOM_3 : VENOM_2) : u < 0.35 ? FIRE_5 : u < 0.72 ? FIRE_3 : FIRE_1;
      const a = u > 0.78 ? (1 - u) / 0.22 : 0.95;
      buf.blend(ex, ey, col, a);
    }
    bufs.push(buf);
  }
  return packFrames(bufs);
}

// ───────────────────────────── 2. Pixel Ground Shadow ─────────────────────────────

function bakeShadow(): Texture {
  const w = 40;
  const h = 20;
  const buf = new PixelBuf(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - w / 2) / 16;
      const dy = (y + 0.5 - h / 2) / 7.5;
      const d = Math.hypot(dx, dy);
      if (d > 1) continue;
      const cov = (1 - d) * 0.72;
      if (cov > bayer(x, y)) {
        buf.blend(x, y, INK_DEEP, 0.42);
      }
    }
  }
  return packFrames([buf])[0];
}

// ───────────────────────────── 3. Impact Slam Burst (착탄 장인 충격파) ─────────────────────────────

const IMP_W = 158;
const IMP_H = 104;
const IMP_CX = 79;
const IMP_CY = 58;
const IMP_NAT_R = 64;
const IMP_FRAMES = 8;

function bakePalmImpact(): Texture[] {
  const bufs: PixelBuf[] = [];
  for (let f = 0; f < IMP_FRAMES; f++) {
    const t = f / (IMP_FRAMES - 1); // 0..1
    const buf = new PixelBuf(IMP_W, IMP_H);
    const ease = 1 - Math.pow(1 - t, 3);
    const ringR = IMP_NAT_R * (0.26 + 0.78 * ease);
    const bandW = 9.5 * (1 - t * 0.62);

    // 1. High-contrast ink-and-ember shockwave ring expanding across the 2.5D floor
    for (let y = 0; y < IMP_H; y++) {
      for (let x = 0; x < IMP_W; x++) {
        const dx = x - IMP_CX;
        const dy = (y - IMP_CY) / SQ;
        const r = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const warp = (fbm2(Math.cos(ang) * 2.5 + 4, Math.sin(ang) * 2.5 + 4, 88) - 0.5) * 12;
        const signed = r - (ringR + warp);
        const dist = Math.abs(signed);
        if (dist > bandW) continue;
        const k = 1 - dist / bandW;
        const fade = 1 - t * 0.84;
        if (k * fade < bayer(x, y) * 0.72) continue;

        let col: RGB;
        if (signed > bandW * 0.45) {
          // Leading charred sumi-ink blast rim (gives huge contrast on cream hanji!)
          col = SOOT;
        } else if (t < 0.2 && k > 0.68) {
          col = FIRE_6;
        } else if (t < 0.42 && k > 0.55) {
          col = FIRE_4;
        } else if (k > 0.4) {
          col = FIRE_3;
        } else if (fbm2(x * 0.2, y * 0.2, 44) > 0.65 && t > 0.2) {
          col = VENOM_2;
        } else {
          col = FIRE_1;
        }
        buf.blend(x, y, col, 0.9 * fade);
      }
    }

    // 2. Fiery crimson-orange palm imprint flare (frames 0..4, richly shaded instead of flat yellow)
    if (t < 0.62) {
      const ft = t / 0.62;
      const ps = IMP_NAT_R * (0.31 + 0.1 * ease);
      const fade = 1 - ft * ft;
      for (let y = 0; y < IMP_H; y++) {
        for (let x = 0; x < IMP_W; x++) {
          const u = (x - IMP_CX) / ps;
          const v = (y - IMP_CY) / (ps * SQ);
          const d = sdPalm(u, v);
          if (d > 0.04) continue;
          if (fade < bayer(x, y) * 0.8) continue;
          const core = Math.hypot(u - 0.04, v);
          let col: RGB;
          if (d > -0.055) col = FIRE_0;
          else if (ft < 0.24 && core < 0.42) col = FIRE_6;
          else if (ft < 0.45 && core < 0.52) col = FIRE_4;
          else if (core < 0.85) col = FIRE_3;
          else col = FIRE_2;
          buf.blend(x, y, col, 0.92 * fade);
        }
      }
    }

    // 3. Radial pixel splash droplets (charred ink + fiery embers + muted jade venom)
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * TAU + (hash2(i, 1, 303) - 0.5) * 0.22;
      const maxD = IMP_NAT_R * (0.55 + hash2(i, 2, 303) * 0.55);
      const dist = maxD * (0.22 + 0.82 * ease);
      const arcUp = Math.sin(t * Math.PI) * (7 + hash2(i, 3, 303) * 14);
      const sx = IMP_CX + Math.cos(ang) * dist;
      const sy = IMP_CY + Math.sin(ang) * dist * SQ - arcUp;
      const kind = i % 4;
      const col = kind === 0 ? VENOM_2 : kind === 1 ? FIRE_4 : kind === 2 ? FIRE_2 : INK_DEEP;
      const a = 1 - t * 0.76;
      buf.blend(sx, sy, col, a);
      if (t < 0.55) {
        buf.blend(sx + 1, sy, col, a * 0.8);
        buf.blend(sx, sy + 1, kind === 0 ? VENOM_0 : FIRE_0, a * 0.65);
      }
    }

    buf.outline(INK_DEEP, 0.42 * (1 - t * 0.72), 145);
    bufs.push(buf);
  }
  return packFrames(bufs);
}

// ───────────────────────────── 4. Ground Pool Base (장인 혈기 장판) ─────────────────────────────

const POOL_W = 150;
const POOL_H = 98;
const POOL_CX = 75;
const POOL_CY = 49;
const POOL_NAT_R = 62;
const POOL_BASE_FRAMES = 6;
/** 5 quantized palm headings in radians; horizontal mirroring covers the remaining 3 octants. */
const POOL_ANGLES = [0, Math.PI * 0.25, -Math.PI * 0.25, Math.PI * 0.5, -Math.PI * 0.5];

interface PoolBubble {
  x: number;
  y: number;
  phase0: number;
  venom: boolean;
}

function bakePoolBases(): Texture[][] {
  const bubbles: PoolBubble[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + hash2(i, 4, 512) * 0.45;
    const r = POOL_NAT_R * (0.48 + 0.32 * hash2(i, 5, 512));
    bubbles.push({
      x: POOL_CX + Math.cos(a) * r,
      y: POOL_CY + Math.sin(a) * r * SQ,
      phase0: hash2(i, 6, 512),
      venom: i % 3 !== 2,
    });
  }

  const allAngles: Texture[][] = [];

  for (let ai = 0; ai < POOL_ANGLES.length; ai++) {
    const rot = POOL_ANGLES[ai];
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const seed = 700 + ai * 37;
    const bufs: PixelBuf[] = [];

    for (let f = 0; f < POOL_BASE_FRAMES; f++) {
      const phase = f / POOL_BASE_FRAMES;
      const pulse = 0.5 + 0.5 * Math.sin(phase * TAU);
      const buf = new PixelBuf(POOL_W, POOL_H);

      for (let y = 0; y < POOL_H; y++) {
        for (let x = 0; x < POOL_W; x++) {
          const dx = x - POOL_CX;
          const dy = (y - POOL_CY) / SQ;
          const r = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);

          // Organic irregular burnt-parchment boundary (soft ink-wash bleed into hanji, no hard rug edge!)
          const nEdge =
            0.07 * Math.sin(ang * 3 + ai * 1.1) +
            0.045 * Math.cos(ang * 5 - ai * 0.7) +
            (fbm2(Math.cos(ang) * 2.1 + 5, Math.sin(ang) * 2.1 + 5, seed) - 0.5) * 0.16;
          const nr = r / (POOL_NAT_R * (1 + nEdge));
          if (nr > 1.16) continue;

          const b = bayer(x, y);
          const grain = fbm2(x * 0.13, y * 0.13, seed + 19);
          const venomField = fbm2(x * 0.09 + 11.3, y * 0.12 - 4.2, seed + 53);

          // Fine jagged radial scorch cracks radiating outward from the stamped palm
          const crackWave = Math.abs(Math.sin(ang * 7 + (grain - 0.5) * 3.0));
          const isCrack = nr > 0.26 && nr < 0.96 && crackWave < 0.042;

          // ── Layer A: Soft burnt-hanji ink-wash outer fade (bleeds gently into the paper) ──
          if (nr > 0.78) {
            const rimK = clamp01(1 - (nr - 0.78) / 0.38);
            if (rimK > b * 0.96) {
              if (nr < 0.93 && rimK > 0.42) {
                // Broken smoldering ember-ash ring showing gameplay AoE cleanly without a hard outline
                const emberPatch = fbm2(Math.cos(ang) * 3.2, Math.sin(ang) * 3.2, seed + 91);
                if (emberPatch > 0.6) {
                  buf.blend(x, y, emberPatch > 0.7 ? FIRE_2 : FIRE_1, 0.74 * rimK + 0.14);
                } else {
                  buf.blend(x, y, ASH, 0.48 * rimK + 0.1);
                }
              } else {
                buf.blend(x, y, PARCHMENT_CHAR, 0.38 * rimK);
              }
            }
          } else {
            // ── Layer B: Translucent charred paper crater + organic mottled jade-venom seepage ──
            const depthFade = clamp01(1.05 - nr * 0.42);
            if (venomField > 0.51 && nr > 0.24) {
              // Mottled dark-jade venom pockets pooled naturally in the scorched crevices
              const vk = (venomField - 0.51) / 0.49;
              const shimmer = pnoise(phase * 2 + x * 0.11 + y * 0.11, 2, seed + 101) * 0.1;
              const vLevel = vk + shimmer;
              const vCol = vLevel > 0.56 ? VENOM_3 : vLevel > 0.26 ? VENOM_2 : VENOM_1;
              buf.blend(x, y, vCol, 0.56 * depthFade);
            } else if (depthFade > b * 0.35) {
              // Warm charred soot & burnt parchment stain (lets hanji paper grain breathe through)
              buf.blend(x, y, grain > 0.52 ? ASH : SOOT, 0.48 * depthFade);
            }

            // Glowing ember & seeping venom cracks
            if (isCrack) {
              const hotCrack = nr < 0.64;
              buf.blend(x, y, hotCrack ? (pulse > 0.45 ? FIRE_2 : FIRE_1) : VENOM_1, 0.74);
            }
          }

          // ── Layer C: Deeply Branded Glowing-Coal Palm Print (장인 掌印) ──
          const palmUnit = POOL_NAT_R * 0.32;
          const lu = (dx * cr + dy * sr) / palmUnit;
          const lv = (-dx * sr + dy * cr) / palmUnit;
          const d = sdPalm(lu, lv);

          if (d < 0.22) {
            if (d >= 0) {
              // Recessed charred crater lip hugging the palm print (top darker = shadow, bottom ash = rim)
              const lipK = 1 - d / 0.22;
              if (lipK > b * 0.72) {
                buf.blend(x, y, dy > 0 && d > 0.08 ? PARCHMENT_CHAR : INK_DEEP, 0.78 * lipK);
              }
            } else {
              // Live smoldering crimson coal inside the handprint — warm ember center, NOT flat lemon yellow
              const depth = -d;
              const coreDist = Math.hypot(lu - 0.04, lv);
              const coalFlicker = 0.07 * pnoise(phase * 2 + x * 0.16, 2, seed + 211);
              const heat = clamp01(0.95 - coreDist * 0.58 + depth * 0.6 + (pulse - 0.5) * 0.14 + coalFlicker);

              let pCol: RGB;
              if (d > -0.05) {
                pCol = INK_DEEP; // crisp charred contour of the depression
              } else if (heat > 0.94) {
                pCol = FIRE_4; // warm glowing amber 노궁혈 heart
              } else if (heat > 0.76) {
                pCol = FIRE_3; // vibrant ember orange
              } else if (heat > 0.56) {
                pCol = FIRE_2; // vermilion coal
              } else if (heat > 0.34) {
                pCol = FIRE_1; // deep crimson char
              } else {
                pCol = FIRE_0; // dark smoldering edge
              }

              // Subtle dark-jade venom collecting along the charred outer edge of the fingers
              if (lu > 0.55 && d > -0.12 && d < -0.04 && grain > 0.58) {
                pCol = VENOM_2;
              }
              buf.blend(x, y, pCol, 0.94);
            }
          }
        }
      }

      // ── Layer D: Crisp pixel-art bubbles swelling & popping in the venom puddles ──
      for (let bi = 0; bi < bubbles.length; bi++) {
        const bb = bubbles[bi];
        const cyc = (phase + bb.phase0) % 1;
        const bx = Math.round(bb.x);
        const by = Math.round(bb.y);
        const hi = bb.venom ? VENOM_4 : FIRE_5;
        const rim = bb.venom ? VENOM_0 : FIRE_1;
        const body = bb.venom ? VENOM_2 : FIRE_3;

        if (cyc < 0.25) {
          buf.blend(bx, by, body, 0.82);
        } else if (cyc < 0.68) {
          buf.blend(bx - 1, by, rim, 0.85);
          buf.blend(bx + 1, by, rim, 0.85);
          buf.blend(bx, by + 1, rim, 0.8);
          buf.blend(bx, by, body, 0.92);
          buf.blend(bx, by - 1, hi, 0.92);
        } else if (cyc < 0.88) {
          buf.blend(bx - 2, by, hi, 0.7);
          buf.blend(bx + 2, by, hi, 0.7);
          buf.blend(bx, by - 1, body, 0.65);
          buf.blend(bx, by + 1, body, 0.65);
        }
      }

      bufs.push(buf);
    }
    allAngles.push(packFrames(bufs));
  }
  return allAngles;
}

// ───────────────────────────── 5. Upright Pool Flames & Venom Miasma ─────────────────────────────

const FIRE_W = 154;
const FIRE_H = 114;
const FIRE_CX = 77;
const FIRE_CY = 70;
const FIRE_FRAMES = 8;

interface FlameSite {
  x: number;
  y: number;
  h: number;
  w: number;
  lean: number;
  back: boolean;
  seed: number;
}

function bakePoolFires(): Texture[][] {
  const variants: Texture[][] = [];

  for (let v = 0; v < 2; v++) {
    const baseSeed = 1200 + v * 193;
    const sites: FlameSite[] = [];
    const windLean = v === 0 ? 1.8 : -1.6; // subtle unified breeze across the pool

    // 3 organic fire clusters rooted slightly inside the scorched ember seam (NOT glued to the outer edge!)
    const clusterCenters = v === 0 ? [0.42, 2.5, 4.55] : [1.15, 3.25, 5.25];
    let si = 0;
    for (let c = 0; c < clusterCenters.length; c++) {
      const ca = clusterCenters[c];
      const count = 3;
      for (let k = 0; k < count; k++) {
        const ang = ca + (k - 1) * 0.28 + (hash2(si, 1, baseSeed) - 0.5) * 0.14;
        const rr = POOL_NAT_R * (0.64 + 0.16 * hash2(si, 2, baseSeed));
        const x = FIRE_CX + Math.cos(ang) * rr;
        const y = FIRE_CY + Math.sin(ang) * rr * SQ;
        const isMain = k === 1;
        const h = isMain ? 14 + hash2(si, 3, baseSeed) * 5 : 8 + hash2(si, 3, baseSeed) * 4.5;
        const w = isMain ? 3.2 + hash2(si, 4, baseSeed) * 0.9 : 2.1 + hash2(si, 4, baseSeed) * 0.7;
        sites.push({
          x,
          y,
          h,
          w,
          lean: windLean + (hash2(si, 5, baseSeed) - 0.5) * 1.4,
          back: Math.sin(ang) < -0.15,
          seed: baseSeed + si * 29,
        });
        si++;
      }
    }

    // 3 low smoldering ember licks curling up right off the branded palm coals
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * TAU + 0.55 + v * 0.9;
      const rr = POOL_NAT_R * (0.22 + 0.14 * hash2(k, 8, baseSeed));
      sites.push({
        x: FIRE_CX + Math.cos(ang) * rr,
        y: FIRE_CY + Math.sin(ang) * rr * SQ,
        h: 7.5 + hash2(k, 9, baseSeed) * 4,
        w: 2.1 + hash2(k, 10, baseSeed) * 0.5,
        lean: windLean * 0.8 + (hash2(k, 11, baseSeed) - 0.5) * 1.2,
        back: false,
        seed: baseSeed + 500 + k * 31,
      });
    }

    // Painter's order: back-to-front by Y
    sites.sort((a, b) => a.y - b.y);

    const bufs: PixelBuf[] = [];
    for (let f = 0; f < FIRE_FRAMES; f++) {
      const phase = f / FIRE_FRAMES;
      const buf = new PixelBuf(FIRE_W, FIRE_H);

      // 1. Curling translucent dark-jade venom miasma wisps drifting lazily up from the toxic puddles
      //    (replaces cartoonish green flame cones with authentic atmospheric poison fumes!)
      for (let wi = 0; wi < 9; wi++) {
        const u = (phase + hash2(wi, 20, baseSeed)) % 1;
        const ang = hash2(wi, 21, baseSeed) * TAU;
        const rr = POOL_NAT_R * (0.28 + 0.5 * hash2(wi, 22, baseSeed));
        const wx = FIRE_CX + Math.cos(ang) * rr + windLean * u * 2.2 + Math.sin(u * TAU + wi * 1.3) * 3.0;
        const wy = FIRE_CY + Math.sin(ang) * rr * SQ - u * 24;
        const rad = 2.0 + Math.sin(u * Math.PI) * 2.8;
        const fade = Math.sin(u * Math.PI);
        const col = u < 0.4 ? VENOM_2 : u < 0.72 ? VENOM_1 : VENOM_0;
        const ir = Math.ceil(rad);
        for (let oy = -ir; oy <= ir; oy++) {
          for (let ox = -ir; ox <= ir; ox++) {
            const d = Math.hypot(ox, oy) / rad;
            if (d > 1) continue;
            if ((1 - d) * fade > bayer(Math.round(wx + ox), Math.round(wy + oy)) * 0.92) {
              buf.blend(wx + ox, wy + oy, col, 0.52 * fade);
            }
          }
        }
      }

      // 2. Warm, wind-swept pixel flame clusters (back-to-front)
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        const flk = 0.74 + 0.26 * pnoise(phase * 2, 2, s.seed) + 0.14 * pnoise(phase * 4, 4, s.seed + 7);
        const layers = s.back ? BACK_FIRE_LAYERS : FIRE_TONGUE_LAYERS;
        paintFlameTongue(buf, s.x, s.y, s.h * flk, s.w * (0.86 + 0.14 * flk), s.lean, phase, s.seed, layers);
      }

      // Crisp subtle 1px ink rim on solid flames only (leaves soft miasma smoke & rising sparks clean!)
      buf.outline(INK_DEEP, 0.36, 185);

      // 3. Rising 1px embers & occasional bright jade-venom motes (drawn after outline)
      for (let ei = 0; ei < 12; ei++) {
        const u = (phase + hash2(ei, 30, baseSeed)) % 1;
        const ang = hash2(ei, 31, baseSeed) * TAU;
        const rr = POOL_NAT_R * (0.2 + 0.68 * hash2(ei, 32, baseSeed));
        const ex = FIRE_CX + Math.cos(ang) * rr + windLean * u * 2.5 + Math.sin(u * TAU + ei * 1.7) * 2.8;
        const ey = FIRE_CY + Math.sin(ang) * rr * SQ - 4 - u * 34;
        const venom = ei % 4 === 0;
        const col = venom ? (u < 0.5 ? VENOM_4 : VENOM_2) : u < 0.4 ? FIRE_5 : u < 0.78 ? FIRE_3 : FIRE_1;
        const a = u < 0.14 ? u / 0.14 : u > 0.74 ? (1 - u) / 0.26 : 1;
        buf.blend(ex, ey, col, a * 0.95);
      }
      bufs.push(buf);
    }
    variants.push(packFrames(bufs));
  }

  return variants;
}

// ───────────────────────────── Lazy Singleton Baker ─────────────────────────────

let cachedAtlas: PalmFxAtlas | null = null;

export function getPalmFxAtlas(): PalmFxAtlas {
  if (cachedAtlas) return cachedAtlas;
  cachedAtlas = {
    fly: bakeFlyingPalm(),
    flyAnchorX: FLY_CX / FLY_W,
    flyAnchorY: FLY_CY / FLY_H,
    shadow: bakeShadow(),
    impact: bakePalmImpact(),
    impactAnchorX: IMP_CX / IMP_W,
    impactAnchorY: IMP_CY / IMP_H,
    impactNatR: IMP_NAT_R,
    poolBases: bakePoolBases(),
    poolBaseAnchorX: POOL_CX / POOL_W,
    poolBaseAnchorY: POOL_CY / POOL_H,
    poolNatR: POOL_NAT_R,
    poolFires: bakePoolFires(),
    poolFireAnchorX: FIRE_CX / FIRE_W,
    poolFireAnchorY: FIRE_CY / FIRE_H,
  };
  return cachedAtlas;
}

/**
 * Quantizes an arbitrary throw heading (radians) into one of the 5 pre-baked ground palm angles
 * (0: 0°, 1: +45°, 2: -45°, 3: +90°, 4: -90°). Pair with `quantizePalmFlipX` for all 8 directions.
 */
export function quantizePalmAngleIdx(angle: number): number {
  const ax = Math.abs(Math.cos(angle));
  const a = Math.atan2(Math.sin(angle), ax);
  if (a > Math.PI * 0.375) return 3;
  if (a < -Math.PI * 0.375) return 4;
  if (a > Math.PI * 0.125) return 1;
  if (a < -Math.PI * 0.125) return 2;
  return 0;
}

/** Horizontal flip sign (+1 or -1) matching `quantizePalmAngleIdx`. */
export function quantizePalmFlipX(angle: number, idx: number): number {
  if (idx === 3 || idx === 4) return 1;
  return Math.cos(angle) < 0 ? -1 : 1;
}
