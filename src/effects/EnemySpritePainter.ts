/**
 * Init-only painter for the six regular sect enemies (docs/concept/enemy-*.jpg).
 *
 * Every frame is posed on a small 2D skeleton (hip → chest → head, two-bone IK legs and arms),
 * so a clip is just a list of foot/hand targets and the painter turns it into an ink-wash figure.
 * Nothing here runs per frame: EnemyAnimator calls paintFrame() once per cell while it builds
 * the sprite sheet, so allocations are fine.
 *
 * Coordinates: origin = midpoint between the feet on the ground, the figure faces +x, y grows down.
 */

export type EnemyClip =
  | "WALK"
  | "WINDUP"
  | "STRIKE"
  | "RECOVER"
  | "HURT"
  | "STUN"
  | "DEATH";

/** Frame layout of one archetype row in the sheet (shared with EnemyAnimator). */
export const CLIP_LAYOUT: Readonly<
  Record<EnemyClip, { start: number; count: number }>
> = {
  WALK: { start: 0, count: 8 },
  WINDUP: { start: 8, count: 3 },
  STRIKE: { start: 11, count: 3 },
  RECOVER: { start: 14, count: 2 },
  HURT: { start: 16, count: 2 },
  STUN: { start: 18, count: 2 },
  DEATH: { start: 20, count: 4 },
};
export const FRAMES_PER_TYPE = 24;
/**
 * The 3/4 front and back views only carry the clips that are on screen most of the time (walk,
 * wind-up, strike, recover = the first 16 frames of the layout); hurt, stun and death fall back to
 * the side view.
 */
export const VIEW_FRAMES = 16;
/** Frames before this index can be on screen while the enemy is alive (and so can hit-flash). */
export const LIVE_FRAMES = 20;

// ───────────────────────────── Palette ─────────────────────────────

export const INK = "#141110";
const INK2 = "#221d1b";
const INK3 = "#332d2a";
const CLOTH = "#47403b";
const CLOTH_L = "#5f5750";
const PAPER = "#ddd0b4";
const BLOOD_D = "#6e1215";
const BLOOD = "#a3191c";
const BLOOD_B = "#e0302c";
/** 혈교 졸개 cloth: a dull brick red, so the hero"s crimson stays the brightest red on screen. */
const THUG_RED = "#7c3a30";
const THUG_RED_D = "#57291f";
const SKIN = "#b48b6a";
const SKIN_D = "#87634a";
const STRAW = "#b8975f";
const STRAW_D = "#7a6038";
const STEEL = "#a19e96";
const STEEL_D = "#5e5b56";
const IRON = "#3e3b38";
const GREEN = "#2d6a4b";
const GREEN_B = "#6fe39a";
const PURPLE = "#4b2b4f";
const PURPLE_D = "#2b1830";
const CORPSE = "#857b74";

const TAU = Math.PI * 2;

// ───────────────────────────── Pose & rig ─────────────────────────────

export interface Build {
  thigh: number;
  shin: number;
  torso: number;
  upperArm: number;
  foreArm: number;
  headR: number;
}

/** Everything a frame specifies. Hands are offsets from their shoulder; feet are absolute. */
export interface Pose {
  clip: string;
  f: number; // frame index inside the clip
  k: number; // clip progress 0..1
  hipX: number;
  hipY: number;
  lean: number; // torso tilt, + = bowing forward
  tilt: number; // extra head tilt
  fFx: number;
  fFy: number;
  fBx: number;
  fBy: number;
  hFx: number;
  hFy: number;
  hBx: number;
  hBy: number;
  wA: number; // front-hand weapon angle
  wB: number; // back-hand weapon angle
  flut: number; // cloth flutter -1..1
  glow: number; // 0..1 charge / magic intensity
  smear: number; // 0..1 strike motion smear
  rot: number; // whole-body rotation about the feet (death fall)
  slide: number; // x shift while falling so the corpse stays inside the cell
  drop: number; // y shift (negative = up) for the same reason
}

export interface Pt {
  x: number;
  y: number;
}

export interface Rig {
  hip: Pt;
  chest: Pt;
  head: Pt;
  hipF: Pt;
  hipB: Pt;
  kneeF: Pt;
  kneeB: Pt;
  footF: Pt;
  footB: Pt;
  shF: Pt;
  shB: Pt;
  elF: Pt;
  elB: Pt;
  handF: Pt;
  handB: Pt;
  /** Unit vector up the spine, and its forward normal. */
  ux: number;
  uy: number;
  nx: number;
  ny: number;
}

const BUILDS: readonly Build[] = [
  { thigh: 21, shin: 21, torso: 28, upperArm: 15, foreArm: 15, headR: 7.5 }, // thug
  { thigh: 19, shin: 20, torso: 25, upperArm: 13, foreArm: 14, headR: 7 }, // assassin
  { thigh: 21, shin: 21, torso: 27, upperArm: 14, foreArm: 14, headR: 7.5 }, // archer
  { thigh: 21, shin: 20, torso: 31, upperArm: 15, foreArm: 15, headR: 8 }, // shield
  { thigh: 18, shin: 19, torso: 25, upperArm: 16, foreArm: 18, headR: 7 }, // bomber
  { thigh: 21, shin: 21, torso: 30, upperArm: 14, foreArm: 14, headR: 7.5 }, // mage
];

/** Approximate standing height per archetype in cell px (HP bar placement). */
export const FIGURE_HEIGHT: readonly number[] = [100, 84, 96, 108, 78, 110];

export function pt(x: number, y: number): Pt {
  return { x, y };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Two-bone IK: joint position for a limb from a to b (bend = +1 joint ahead of the line, -1 behind). */
export function ik(a: Pt, b: Pt, l1: number, l2: number, bend: number): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let d = Math.sqrt(dx * dx + dy * dy);
  const maxD = l1 + l2 - 0.01;
  if (d > maxD) d = maxD;
  if (d < 0.01) d = 0.01;
  const base = Math.atan2(dy, dx);
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const off = Math.acos(Math.max(-1, Math.min(1, c)));
  const ang = base - bend * off;
  return pt(a.x + Math.cos(ang) * l1, a.y + Math.sin(ang) * l1);
}

/** Point in the torso frame: a along the spine (up), b along the forward normal. */
export function at(r: Rig, o: Pt, a: number, b: number): Pt {
  return pt(o.x + r.ux * a + r.nx * b, o.y + r.uy * a + r.ny * b);
}

export function solve(p: Pose, b: Build): Rig {
  const ux = Math.sin(p.lean);
  const uy = -Math.cos(p.lean);
  const nx = -uy;
  const ny = ux;
  const hip = pt(p.hipX, p.hipY);
  const chest = pt(hip.x + ux * b.torso, hip.y + uy * b.torso);
  const ht = p.lean + p.tilt;
  const head = pt(
    chest.x + Math.sin(ht) * (b.headR + 3),
    chest.y - Math.cos(ht) * (b.headR + 3),
  );
  const shF = pt(chest.x + nx * 1.5 - ux * 3, chest.y + ny * 1.5 - uy * 3);
  const shB = pt(chest.x - nx * 2.5 - ux * 2, chest.y - ny * 2.5 - uy * 2);
  const hipF = pt(hip.x + nx * 2, hip.y + ny * 2);
  const hipB = pt(hip.x - nx * 2.5, hip.y - ny * 2.5);
  const footF = pt(p.fFx, p.fFy);
  const footB = pt(p.fBx, p.fBy);
  const handF = pt(shF.x + p.hFx, shF.y + p.hFy);
  const handB = pt(shB.x + p.hBx, shB.y + p.hBy);
  return {
    hip,
    chest,
    head,
    hipF,
    hipB,
    footF,
    footB,
    kneeF: ik(hipF, footF, b.thigh, b.shin, 1),
    kneeB: ik(hipB, footB, b.thigh, b.shin, 1),
    shF,
    shB,
    handF,
    handB,
    elF: ik(shF, handF, b.upperArm, b.foreArm, -1),
    elB: ik(shB, handB, b.upperArm, b.foreArm, -1),
    ux,
    uy,
    nx,
    ny,
  };
}

// ───────────────────────────── Clips ─────────────────────────────

function basePose(clip: EnemyClip, f: number, count: number): Pose {
  return {
    clip,
    f,
    k: count <= 1 ? 1 : f / (count - 1),
    hipX: 0,
    hipY: -40,
    lean: 0.08,
    tilt: 0,
    fFx: 6,
    fFy: 0,
    fBx: -6,
    fBy: 0,
    hFx: 4,
    hFy: 26,
    hBx: -3,
    hBy: 26,
    wA: 0.4,
    wB: 0.4,
    flut: 0,
    glow: 0,
    smear: 0,
    rot: 0,
    slide: 0,
    drop: 0,
  };
}

/** Generic stride: feet trace an ellipse, hip bobs at the passing pose, arms counter-swing. */
function stride(
  p: Pose,
  b: Build,
  f: number,
  len: number,
  lift: number,
  bob: number,
  armSwing: number,
): void {
  const ph = (f / 8) * TAU;
  const c = Math.cos(ph);
  const s = Math.sin(ph);
  p.fFx = len * c;
  p.fFy = -Math.max(0, -s) * lift;
  p.fBx = -len * c;
  p.fBy = -Math.max(0, s) * lift;
  const leg = b.thigh + b.shin;
  p.hipY = -leg * 0.95 + bob * Math.abs(c) - bob * 0.5;
  p.hFx = -armSwing * c;
  p.hBx = armSwing * c;
  p.flut = s;
}

/** Death: buckle, topple backwards, hit the ground, lie still in a pool of ink. */
function deathPose(p: Pose, b: Build): void {
  const leg = b.thigh + b.shin;
  const f = p.f;
  p.rot = [-0.12, -0.6, -1.32, -1.56][f];
  p.slide = [0, 10, 30, 36][f];
  p.drop = [0, -2, -8, -10][f];
  p.hipY = -leg * [0.82, 0.72, 0.8, 0.86][f];
  p.lean = [-0.35, -0.25, 0.05, 0.12][f];
  p.tilt = [-0.4, -0.3, 0.25, 0.35][f];
  p.fFx = [10, 14, 10, 8][f];
  p.fFy = [0, -4, -6, -2][f];
  p.fBx = [-4, 0, 2, -4][f];
  p.fBy = 0;
  p.hFx = [12, 16, 14, 18][f];
  p.hFy = [-10, -14, 6, 14][f];
  p.hBx = [-12, -16, -8, -14][f];
  p.hBy = [-8, -6, 10, 16][f];
  p.flut = [0.8, 1, 0.4, 0][f];
}

function hurtPose(p: Pose, b: Build): void {
  const leg = b.thigh + b.shin;
  const a = p.f === 0 ? 1 : 0.55;
  p.hipX = -3 * a;
  p.hipY = -leg * 0.9;
  p.lean = -0.38 * a;
  p.tilt = -0.35 * a;
  p.fFx = 9;
  p.fBx = -9;
  p.hFx = 10 * a;
  p.hFy = 6;
  p.hBx = -12 * a;
  p.hBy = 4;
  p.flut = 0.9;
}

function stunPose(p: Pose, b: Build): void {
  const leg = b.thigh + b.shin;
  const sw = p.f === 0 ? -1 : 1;
  p.hipX = sw * 1.5;
  p.hipY = -leg * 0.86;
  p.lean = 0.42 + sw * 0.06;
  p.tilt = 0.35;
  p.fFx = 7;
  p.fBx = -7;
  p.hFx = 3 + sw * 2;
  p.hFy = 27;
  p.hBx = -1 + sw * 2;
  p.hBy = 27;
  p.flut = sw * 0.4;
}

function recoverPose(p: Pose, b: Build): void {
  const leg = b.thigh + b.shin;
  p.hipY = -leg * (p.f === 0 ? 0.88 : 0.92);
  p.lean = p.f === 0 ? 0.3 : 0.2;
  p.tilt = 0.1;
  p.fFx = 11;
  p.fBx = -9;
  p.hFx = 6;
  p.hFy = 26;
  p.hBx = -4;
  p.hBy = 25;
  p.flut = -0.3;
}

function makePose(type: number, clip: EnemyClip, f: number): Pose {
  const b = BUILDS[type];
  const p = basePose(clip, f, CLIP_LAYOUT[clip].count);
  const leg = b.thigh + b.shin;
  const k = p.k;

  if (clip === "DEATH") {
    deathPose(p, b);
  } else if (clip === "HURT") {
    hurtPose(p, b);
  } else if (clip === "STUN") {
    stunPose(p, b);
  } else if (clip === "RECOVER") {
    recoverPose(p, b);
  }

  switch (type) {
    case 0: // 혈교 졸개 — notched dao, overhead diagonal chop
      if (clip === "WALK") {
        stride(p, b, f, 10, 7, 2.5, 7);
        p.lean = 0.14;
        p.hFy = 22;
        p.hFx += 4;
        p.wA = -0.25 + p.hFx * 0.02;
      } else if (clip === "WINDUP") {
        p.hipX = -2 * k;
        p.hipY = -leg * lerp(0.93, 0.84, k);
        p.lean = lerp(0.05, -0.18, k);
        p.fFx = lerp(9, 14, k);
        p.fBx = lerp(-8, -11, k);
        p.hFx = lerp(-2, -10, k);
        p.hFy = lerp(-14, -24, k);
        p.hBx = lerp(6, 10, k);
        p.hBy = lerp(10, 2, k);
        p.wA = lerp(-1.9, -2.6, k);
        p.flut = -0.5;
      } else if (clip === "STRIKE") {
        p.hipX = [5, 8, 8][f];
        p.hipY = -leg * [0.86, 0.8, 0.8][f];
        p.lean = [0.35, 0.52, 0.5][f];
        p.fFx = 18;
        p.fBx = -10;
        p.hFx = [20, 18, 10][f];
        p.hFy = [-6, 14, 22][f];
        p.hBx = [-10, -14, -12][f];
        p.hBy = [6, 10, 14][f];
        p.wA = [-0.5, 0.55, 1.15][f];
        p.smear = [1, 0.7, 0.3][f];
        p.flut = 1;
      } else if (clip === "RECOVER") {
        p.wA = 0.9;
      } else if (clip === "HURT") {
        p.wA = -0.6;
      } else if (clip === "STUN") {
        p.wA = 1.35;
      } else {
        p.wA = [0.2, -0.6, 0.4, 0.2][f];
      }
      break;

    case 1: // 흑풍 살수 — low crouch, twin reverse-grip blades, dash lunge
      if (clip === "WALK") {
        stride(p, b, f, 12, 6, 2, 6);
        p.hipY += 5;
        p.lean = 0.42;
        p.tilt = -0.2;
        p.hFx += 8;
        p.hFy = 14;
        p.hBy = 18;
        p.wA = 2.3;
        p.wB = 2.5;
      } else if (clip === "WINDUP") {
        p.hipX = -3 * k;
        p.hipY = -leg * lerp(0.82, 0.62, k);
        p.lean = lerp(0.45, 0.7, k);
        p.tilt = -0.45;
        p.fFx = lerp(12, 16, k);
        p.fBx = lerp(-12, -18, k);
        p.hFx = lerp(4, -6, k);
        p.hFy = lerp(14, 8, k);
        p.hBx = lerp(-6, -16, k);
        p.hBy = lerp(16, 6, k);
        p.wA = lerp(2.3, 2.9, k);
        p.wB = lerp(2.5, 3.0, k);
        p.flut = lerp(0, -1, k);
        p.glow = k;
      } else if (clip === "STRIKE") {
        p.hipX = [6, 8, 6][f];
        p.hipY = -leg * [0.6, 0.58, 0.64][f];
        p.lean = [1.0, 1.05, 0.9][f];
        p.tilt = -0.75;
        p.fFx = [22, 24, 20][f];
        p.fBx = [-24, -26, -22][f];
        p.fBy = [-4, -2, 0][f];
        p.hFx = [26, 24, 20][f];
        p.hFy = [-4, 2, 6][f];
        p.hBx = [-20, -22, -18][f];
        p.hBy = [-4, 0, 4][f];
        p.wA = [0.05, 0.25, 0.6][f];
        p.wB = [3.1, 3.0, 2.8][f];
        p.smear = [1, 0.8, 0.4][f];
        p.flut = -1;
        p.glow = 1;
      } else if (clip === "RECOVER") {
        p.hipY += 6;
        p.lean = 0.5;
        p.fFx = 16;
        p.fBx = -14;
        p.wA = 2.2;
        p.wB = 2.4;
      } else if (clip === "HURT") {
        p.wA = 2.0;
        p.wB = -2.4;
      } else if (clip === "STUN") {
        p.wA = 1.6;
        p.wB = 1.7;
      } else {
        p.wA = 2.0;
        p.wB = -2.2;
      }
      break;

    case 2: // 만독궁수 — bow in the front hand, draw with the back hand
      if (clip === "WALK") {
        stride(p, b, f, 9, 6, 2, 3);
        p.lean = 0.1;
        p.hFx = 8 + p.hFx * 0.3;
        p.hFy = 18;
        p.hBy = 24;
        p.wA = -1.1; // bow axis tilted, held low
      } else if (clip === "WINDUP") {
        p.hipY = -leg * 0.92;
        p.lean = lerp(0.05, -0.06, k);
        p.fFx = 12;
        p.fBx = -10;
        p.hFx = lerp(18, 25, k);
        p.hFy = lerp(4, 0, k);
        p.hBx = lerp(18, 0, k);
        p.hBy = lerp(4, 2, k);
        p.wA = -Math.PI / 2 - 0.1;
        p.glow = lerp(0.35, 1, k);
      } else if (clip === "STRIKE") {
        p.hipY = -leg * 0.92;
        p.lean = [-0.12, -0.08, -0.02][f];
        p.fFx = 12;
        p.fBx = -10;
        p.hFx = [25, 24, 22][f];
        p.hFy = [-1, 0, 2][f];
        p.hBx = [-10, -12, -8][f];
        p.hBy = [-4, 0, 6][f];
        p.wA = -Math.PI / 2 + [-0.28, 0.05, -0.04][f];
        p.glow = [1, 0.5, 0.2][f];
        p.smear = [1, 0.5, 0][f];
        p.flut = 0.6;
      } else if (clip === "RECOVER") {
        p.hFx = 14;
        p.hFy = 16;
        p.hBx = -10;
        p.hBy = 2;
        p.wA = -1.25;
      } else {
        p.wA = -1.0;
      }
      break;

    case 3: // 철갑 역졸 — tower shield in front, mace slam over the top
      if (clip === "WALK") {
        stride(p, b, f, 8, 5, 3.5, 3);
        p.lean = 0.08;
        p.hFx = 10;
        p.hFy = 12;
        p.hBx = -6 + p.hBx;
        p.hBy = 22;
        p.wB = 0.7;
      } else if (clip === "WINDUP") {
        p.hipY = -leg * lerp(0.93, 0.86, k);
        p.lean = lerp(0.05, -0.15, k);
        p.fFx = 11;
        p.fBx = -11;
        p.hFx = 10;
        p.hFy = 12;
        p.hBx = lerp(-6, -2, k);
        p.hBy = lerp(10, -30, k);
        p.wB = lerp(-0.4, -2.2, k);
      } else if (clip === "STRIKE") {
        p.hipX = [3, 5, 5][f];
        p.hipY = -leg * [0.86, 0.8, 0.8][f];
        p.lean = [0.2, 0.42, 0.42][f];
        p.fFx = 15;
        p.fBx = -11;
        p.hFx = 12;
        p.hFy = 14;
        p.hBx = [16, 24, 24][f];
        p.hBy = [-22, 4, 14][f];
        p.wB = [-0.8, 0.55, 1.05][f];
        p.smear = [1, 0.7, 0.2][f];
        p.glow = [0, 1, 0.6][f]; // ground impact
      } else if (clip === "RECOVER") {
        p.hFx = 10;
        p.hFy = 14;
        p.hBx = 14;
        p.hBy = 22;
        p.wB = 1.2;
      } else if (clip === "DEATH") {
        p.wB = 0.6;
      } else {
        p.hFx = clip === "HURT" ? 8 : 6;
        p.hFy = 14;
        p.wB = 1.1;
      }
      break;

    case 4: // 혈시충 — hunched lurch, swelling blood core
      if (clip === "WALK") {
        stride(p, b, f, 9, 5, 3, 6);
        const s = Math.sin((f / 8) * TAU);
        p.hipY += 4;
        p.lean = 0.6 + s * 0.06;
        p.tilt = -0.5 + Math.cos((f / 8) * TAU * 2) * 0.12;
        p.hFx = 8 + p.hFx;
        p.hFy = 28;
        p.hBx = 4 + p.hBx;
        p.hBy = 30;
        p.glow = 0.35 + 0.25 * (0.5 + 0.5 * Math.sin((f / 8) * TAU * 2));
      } else if (clip === "WINDUP" || clip === "STRIKE") {
        const kk = clip === "STRIKE" ? 1 : k;
        const jit = f % 2 === 0 ? 1 : -1;
        p.hipX = jit * 1.5;
        p.hipY = -leg * lerp(0.85, 0.78, kk);
        p.lean = lerp(0.5, 0.15, kk);
        p.tilt = lerp(-0.4, -0.9, kk);
        p.fFx = 10;
        p.fBx = -10;
        p.hFx = lerp(14, 22, kk);
        p.hFy = lerp(10, -14, kk);
        p.hBx = lerp(-10, -20, kk);
        p.hBy = lerp(10, -12, kk);
        p.glow = clip === "STRIKE" ? 1.4 : lerp(0.6, 1.2, k);
      } else if (clip === "DEATH") {
        p.glow = [0.8, 0.5, 0.2, 0][f];
      } else {
        p.lean += 0.15;
        p.glow = 0.4;
      }
      break;

    case 5: // 혈마 주술사 — floating robe, blood-jade staff
      if (clip === "WALK") {
        const s = Math.sin((f / 8) * TAU);
        const c = Math.cos((f / 8) * TAU);
        p.hipY = -leg * 0.96 + c * 1.5;
        p.fFx = 5 + s * 2;
        p.fBx = -5 - s * 2;
        p.fFy = -2;
        p.fBy = -2;
        p.lean = 0.06;
        p.hFx = 9;
        p.hFy = 12 + c;
        p.hBx = -6;
        p.hBy = 20;
        p.wA = -1.45;
        p.flut = s;
        p.glow = 0.35 + 0.15 * c;
      } else if (clip === "WINDUP") {
        p.hipY = -leg * 0.98 - 3 * k;
        p.lean = lerp(0.02, -0.12, k);
        p.fFy = -2;
        p.fBy = -2;
        p.hFx = lerp(10, 12, k);
        p.hFy = lerp(10, -10, k);
        p.hBx = lerp(-4, 14, k);
        p.hBy = lerp(18, -8, k);
        p.wA = lerp(-1.45, -1.75, k);
        p.flut = -0.6;
        p.glow = lerp(0.5, 1.2, k);
      } else if (clip === "STRIKE") {
        p.hipY = -leg * [0.96, 0.92, 0.94][f];
        p.lean = [0.2, 0.3, 0.25][f];
        p.fFy = -2;
        p.fBy = -2;
        p.hFx = [18, 20, 16][f];
        p.hFy = [10, 14, 14][f];
        p.hBx = [16, 18, 10][f];
        p.hBy = [2, 6, 12][f];
        p.wA = [-1.2, -1.05, -1.15][f];
        p.flut = 1;
        p.glow = [1.4, 1.0, 0.6][f];
        p.smear = [1, 0.6, 0.2][f];
      } else if (clip === "DEATH") {
        p.wA = -0.3;
      } else {
        p.fFy = -2;
        p.fBy = -2;
        p.wA = -1.3;
        p.glow = 0.25;
      }
      break;
  }
  return p;
}

// ───────────────────────────── Brush helpers ─────────────────────────────

export function hash(n: number): number {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Tapered capsule from a (width w0) to b (width w1): limbs, sleeves, shafts. */
export function bone(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  w0: number,
  w1: number,
  color: string,
): void {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(a.x, a.y, w0 * 0.5, ang + Math.PI / 2, ang + (Math.PI * 3) / 2);
  ctx.arc(b.x, b.y, w1 * 0.5, ang - Math.PI / 2, ang + Math.PI / 2);
  ctx.closePath();
  ctx.fill();
}

/** Smooth closed blob through the points (quadratic midpoint spline). */
export function blob(
  ctx: CanvasRenderingContext2D,
  pts: readonly Pt[],
  color: string,
): void {
  const n = pts.length;
  ctx.fillStyle = color;
  ctx.beginPath();
  const m0x = (pts[n - 1].x + pts[0].x) * 0.5;
  const m0y = (pts[n - 1].y + pts[0].y) * 0.5;
  ctx.moveTo(m0x, m0y);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) * 0.5, (p.y + q.y) * 0.5);
  }
  ctx.closePath();
  ctx.fill();
}

/** Hard-edged polygon (armor plates, blades, tattered hems). */
export function poly(
  ctx: CanvasRenderingContext2D,
  pts: readonly Pt[],
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
}

/** Brush stroke that starts w wide and ends in a point, bending through (qx,qy). */
export function taper(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  qx: number,
  qy: number,
  x1: number,
  y1: number,
  w: number,
  color: string,
): void {
  const dx = qx - x0;
  const dy = qy - y0;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  const nx = (-dy / l) * w * 0.5;
  const ny = (dx / l) * w * 0.5;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0 + nx, y0 + ny);
  ctx.quadraticCurveTo(qx + nx * 0.6, qy + ny * 0.6, x1, y1);
  ctx.quadraticCurveTo(qx - nx * 0.6, qy - ny * 0.6, x0 - nx, y0 - ny);
  ctx.closePath();
  ctx.fill();
}

export function line(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  w: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

export function dot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function splatter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  count: number,
  seed: number,
  color: string,
  size = 2.2,
): void {
  for (let i = 0; i < count; i++) {
    const rx = hash(seed + i * 3.1) - 0.5;
    const ry = hash(seed + i * 7.7) - 0.5;
    const rr = hash(seed + i * 1.3);
    dot(ctx, cx + rx * sx, cy + ry * sy, 0.5 + rr * rr * size, color);
  }
}

/** Bands wrapped around a limb segment (leg wraps, arm bindings). */
export function wraps(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  halfW: number,
  count: number,
  color: string,
): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  const nx = (-dy / l) * halfW;
  const ny = (dx / l) * halfW;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count;
    const cx = a.x + dx * k;
    const cy = a.y + dy * k;
    ctx.beginPath();
    ctx.moveTo(cx + nx, cy + ny + 1.2);
    ctx.lineTo(cx - nx, cy - ny - 1.2);
    ctx.stroke();
  }
}

export function shoe(
  ctx: CanvasRenderingContext2D,
  ankle: Pt,
  len: number,
  color: string,
  toeDown = 0,
): void {
  blob(
    ctx,
    [
      pt(ankle.x - 3, ankle.y - 3),
      pt(ankle.x + 2, ankle.y - 3),
      pt(ankle.x + len, ankle.y - 1 + toeDown),
      pt(ankle.x + len, ankle.y + 1.5 + toeDown),
      pt(ankle.x - 3.5, ankle.y + 1.5),
    ],
    color,
  );
}

/** Leg with a slightly bent outline: thigh, knee, shin, ankle. */
export function leg(
  ctx: CanvasRenderingContext2D,
  hip: Pt,
  knee: Pt,
  foot: Pt,
  wThigh: number,
  wShin: number,
  color: string,
): void {
  bone(ctx, hip, knee, wThigh, wThigh * 0.82, color);
  bone(ctx, knee, pt(foot.x, foot.y - 2), wShin, wShin * 0.72, color);
}

export function arm(
  ctx: CanvasRenderingContext2D,
  sh: Pt,
  el: Pt,
  hand: Pt,
  wUpper: number,
  wFore: number,
  color: string,
): void {
  bone(ctx, sh, el, wUpper, wUpper * 0.85, color);
  bone(ctx, el, hand, wFore, wFore * 0.8, color);
}

/** Single-edged dao / dagger from a hand. notch = chipped edge; curve bends the tip upward. */
export function blade(
  ctx: CanvasRenderingContext2D,
  hand: Pt,
  angle: number,
  len: number,
  width: number,
  notch: boolean,
  curve: number,
  bladeColor: string,
  edgeColor: string,
): void {
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(angle);
  bone(ctx, pt(-6, 0), pt(2, 0), 3.4, 3.4, INK);
  line(ctx, pt(2.5, -width * 0.75), pt(2.5, width * 0.75), 2.6, INK);
  const pts: Pt[] = [pt(4, -width * 0.42)];
  const N = 6;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    pts.push(
      pt(
        4 + (len - 4) * t,
        -width * 0.42 - curve * t * t - (i === N ? 0 : width * 0.08 * t),
      ),
    );
  }
  pts.push(pt(len + 1, -curve + width * 0.1));
  for (let i = N; i >= 1; i--) {
    const t = i / N;
    let w = width * 0.55 * (1 - t * 0.35);
    if (notch && i % 2 === 0 && i < N) w -= width * 0.28;
    pts.push(pt(4 + (len - 4) * t, w - curve * t * t));
  }
  pts.push(pt(4, width * 0.45));
  poly(ctx, pts, bladeColor);
  // edge highlight & spine ink
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(6, width * 0.25);
  ctx.quadraticCurveTo(
    len * 0.6,
    width * 0.2 - curve * 0.4,
    len - 2,
    -curve * 0.9,
  );
  ctx.stroke();
  ctx.restore();
}

/** Ink-wash motion arc behind a swing (crescent), drawn in the fx pass. */
export function smearArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  w: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const N = 14;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = lerp(a0, a1, t);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  for (let i = N; i >= 0; i--) {
    const t = i / N;
    const a = lerp(a0, a1, t);
    const rr = r - w * Math.sin(t * Math.PI) * (0.4 + 0.6 * t);
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function glowDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgb: string,
  a: number,
): void {
  if (a <= 0 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${Math.min(1, a)})`);
  g.addColorStop(0.45, `rgba(${rgb},${Math.min(1, a) * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** Ragged cloth panel: top edge a→b, hanging `drop` px with a torn hem blown by `wind` px. */
export function rag(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  drop: number,
  wind: number,
  teeth: number,
  seed: number,
  color: string,
): void {
  const pts: Pt[] = [a, b];
  for (let i = teeth; i >= 0; i--) {
    const t = i / teeth;
    const x = lerp(a.x, b.x, t) + wind * (0.4 + 0.6 * (1 - t));
    const jag =
      (hash(seed + i) * 0.5 + (i % 2 === 0 ? 0.55 : 0.1)) * drop * 0.35;
    const y = lerp(a.y, b.y, t) + drop - jag + Math.abs(wind) * 0.15 * t;
    pts.push(pt(x, y));
  }
  poly(ctx, pts, color);
}

// ───────────────────────────── 2.5D views ─────────────────────────────

/**
 * Enemies are painted from three angles like the hero: 3/4 front (heading down), side and 3/4 back
 * (heading up); the left-facing ones are mirrored at runtime. The side view is the original art
 * untouched. For the 3/4 views each painter marks its part groups with G(): the body only gets the
 * oblique camera's shear, while near/far limbs and the weapons are also shifted by their depth and
 * foreshortened. In the back view the back gear (capes, scarves, quivers, hair) is drawn over the
 * torso and faces are hidden.
 */
export type EnemyView = "FRONT" | "SIDE" | "BACK";
let VIEW: EnemyView = "SIDE";
let VIEW_BASE: DOMMatrix | null = null;
/** Vertical squash of ground depth, and the lateral half-gap between near and far limbs. */
const VIEW_K = 0.5;
const VIEW_LAT = 7;
const FAR = -1;
const BODY = 0;
const NEAR = 1;

/** Switches the canvas to the projection of a part group (FAR, BODY or NEAR) for the current view. */
function G(ctx: CanvasRenderingContext2D, group: number): void {
  if (VIEW === "SIDE" || !VIEW_BASE) return;
  const fy = VIEW === "FRONT" ? Math.SQRT1_2 : -Math.SQRT1_2;
  const rx = VIEW === "FRONT" ? -Math.SQRT1_2 : Math.SQRT1_2;
  const ry = Math.SQRT1_2;
  // the torso keeps its width (seen 3/4 it shows its side and its front); limbs foreshorten a little
  const a = group === BODY ? 1 : (1 + Math.SQRT1_2) / 2;
  const lat = group * VIEW_LAT;
  ctx.setTransform(VIEW_BASE.multiply(new DOMMatrix([a, fy * VIEW_K, 0, 1, lat * rx, lat * ry * VIEW_K])));
}

const seenFromBack = (): boolean => VIEW === "BACK";

// ───────────────────────────── Archetype painters ─────────────────────────────

export type Painter = (
  ctx: CanvasRenderingContext2D,
  r: Rig,
  p: Pose,
  fx: boolean,
) => void;

const paintThug: Painter = (ctx, r, p, fx) => {
  if (fx) {
    if (p.smear > 0) {
      const base = p.wA - 1.7;
      smearArc(
        ctx,
        r.shF.x,
        r.shF.y,
        40,
        base,
        p.wA + 0.15,
        11,
        "rgba(160,24,28,1)",
        0.55 * p.smear,
      );
      smearArc(
        ctx,
        r.shF.x,
        r.shF.y,
        37,
        base + 0.4,
        p.wA,
        5,
        "rgba(20,17,16,1)",
        0.5 * p.smear,
      );
    }
    return;
  }
  const fl = p.flut;
  const gear = (): void => {
  // sash tails behind the waist
  const sashO = at(r, r.hip, 3, -9);
  taper(
    ctx,
    sashO.x,
    sashO.y,
    sashO.x - 9 - fl * 3,
    sashO.y + 10,
    sashO.x - 13 - fl * 6,
    sashO.y + 22,
    5,
    THUG_RED_D,
  );
  taper(
    ctx,
    sashO.x,
    sashO.y,
    sashO.x - 4 - fl * 2,
    sashO.y + 12,
    sashO.x - 7 - fl * 4,
    sashO.y + 26,
    4,
    THUG_RED,
  );
  };
  if (!seenFromBack()) gear();
  G(ctx, FAR);
  // back arm & leg (shaded)
  arm(ctx, r.shB, r.elB, r.handB, 7, 6, SKIN_D);
  wraps(ctx, r.elB, r.handB, 3, 3, THUG_RED_D);
  leg(ctx, r.hipB, r.kneeB, r.footB, 10, 8, CLOTH);
  wraps(ctx, at(r, r.kneeB, -2, 0), r.footB, 3.6, 3, THUG_RED_D);
  shoe(ctx, r.footB, 7, INK);
  G(ctx, BODY);
  // robe skirt: waist to just below the knees, torn hem trailing with the walk
  const wB = at(r, r.hip, 4, -10);
  const wF = at(r, r.hip, 4, 9);
  rag(ctx, wB, wF, 24, -3 - fl * 3, 6, 11 + p.f, INK3);
  G(ctx, NEAR);
  // front leg
  leg(ctx, r.hipF, r.kneeF, r.footF, 10.5, 8.5, CLOTH_L);
  wraps(ctx, at(r, r.kneeF, -2, 0), r.footF, 3.8, 3, THUG_RED);
  shoe(ctx, r.footF, 7.5, INK2);
  G(ctx, BODY);
  // torso: crossed robe with open collar
  blob(
    ctx,
    [
      at(r, r.chest, 2, -9),
      at(r, r.chest, 3, 8),
      at(r, r.hip, 6, 10),
      at(r, r.hip, 0, 9),
      at(r, r.hip, 0, -10),
      at(r, r.hip, 8, -11),
    ],
    INK3,
  );
  poly(
    ctx,
    [at(r, r.chest, 2, 2), at(r, r.chest, 2, 8), at(r, r.chest, -9, 5)],
    SKIN_D,
  );
  line(ctx, at(r, r.chest, 2, 1), at(r, r.hip, 6, 7), 1.6, INK);
  // red sash band
  bone(ctx, at(r, r.hip, 4, -10.5), at(r, r.hip, 4, 10), 5.5, 5.5, THUG_RED);
  line(ctx, at(r, r.hip, 2.5, -9), at(r, r.hip, 2.5, 9), 1, THUG_RED_D);
  if (seenFromBack()) gear();
  // head: neck, face, conical straw hat (tilted with the head)
  bone(ctx, at(r, r.chest, -1, 0.5), r.head, 5, 5, SKIN_D);
  dot(ctx, r.head.x, r.head.y, 7, SKIN);
if (!seenFromBack()) {
  dot(ctx, r.head.x + r.nx * 4.5, r.head.y + r.ny * 4.5 + 1, 1.1, INK); // eye under the brim
}
  ctx.save();
  ctx.translate(r.head.x, r.head.y - 1);
  ctx.rotate(p.lean + p.tilt - 0.12);
  poly(ctx, [pt(-18, 0), pt(18, 0), pt(15, 2.5), pt(-15, 2.5)], STRAW_D);
  poly(ctx, [pt(-18, 0), pt(0, -13), pt(18, 0)], STRAW);
  poly(ctx, [pt(0, -13), pt(18, 0), pt(4, 0)], STRAW_D);
  ctx.strokeStyle = STRAW_D;
  ctx.lineWidth = 0.9;
  for (let i = -3; i <= 3; i++)
    line(ctx, pt(0, -12), pt(i * 5.2, 0), 0.8, STRAW_D);
  for (let i = 0; i < 9; i++) {
    const x = -17 + i * 4.2;
    line(
      ctx,
      pt(x, 1.5),
      pt(x - 1 + hash(i + p.f) * 2, 4 + hash(i * 3) * 2.5),
      0.9,
      STRAW_D,
    );
  }
  ctx.restore();
  G(ctx, NEAR);
  // front arm: torn short sleeve, bare forearm with red wraps, armband ribbon
  bone(ctx, r.shF, r.elF, 8.5, 7, SKIN);
  bone(
    ctx,
    r.shF,
    pt(lerp(r.shF.x, r.elF.x, 0.45), lerp(r.shF.y, r.elF.y, 0.45)),
    10,
    9,
    INK3,
  );
  const ab = pt(lerp(r.shF.x, r.elF.x, 0.7), lerp(r.shF.y, r.elF.y, 0.7));
  taper(
    ctx,
    ab.x,
    ab.y,
    ab.x - 6 - fl * 2,
    ab.y + 2,
    ab.x - 10 - fl * 4,
    ab.y + 6,
    3,
    THUG_RED,
  );
  blade(ctx, r.handF, p.wA, 31, 8, true, 3, STEEL, "#d9d4c8");
  bone(ctx, r.elF, r.handF, 6.5, 5.5, SKIN);
  wraps(ctx, r.elF, r.handF, 3.3, 3, THUG_RED);
  dot(ctx, r.handF.x, r.handF.y, 3.4, SKIN_D);
};

const paintAssassin: Painter = (ctx, r, p, fx) => {
  if (fx) {
    if (p.smear > 0) {
      // ink speed streaks behind the dash and a red edge trail
      for (let i = 0; i < 5; i++) {
        const y = r.hip.y - 22 + i * 9 + hash(i + p.f) * 4;
        const x0 = r.hip.x - 14 - hash(i * 5) * 8;
        taper(
          ctx,
          x0,
          y,
          x0 - 18,
          y,
          x0 - 38 - i * 4,
          y + 1,
          3.2 - i * 0.3,
          `rgba(20,17,16,${0.55 * p.smear})`,
        );
      }
      taper(
        ctx,
        r.handF.x + 10,
        r.handF.y,
        r.handF.x - 16,
        r.handF.y + 4,
        r.handF.x - 42,
        r.handF.y + 10,
        4,
        `rgba(200,30,36,${0.6 * p.smear})`,
      );
    }
    if (p.glow > 0 && !seenFromBack()) {
      glowDot(
        ctx,
        r.head.x + r.nx * 4,
        r.head.y + r.ny * 4 - 1,
        5,
        "230,40,40",
        0.9 * p.glow,
      );
    }
    return;
  }
  const fl = p.flut;
  const wave = Math.sin(p.f * 1.3) * 3;
  const gear = (): void => {
  // long scarf streaming back from the neck
  const nk = at(r, r.chest, 1, -2);
  taper(
    ctx,
    nk.x,
    nk.y,
    nk.x - 18,
    nk.y - 4 + wave + fl * 3,
    nk.x - 38,
    nk.y + 2 - wave + fl * 6,
    6,
    INK,
  );
  taper(
    ctx,
    nk.x,
    nk.y + 2,
    nk.x - 14,
    nk.y + 6 - wave,
    nk.x - 30,
    nk.y + 12 + wave + fl * 4,
    4.5,
    INK2,
  );
  };
  if (!seenFromBack()) gear();
  G(ctx, FAR);
  // back arm & leg
  arm(ctx, r.shB, r.elB, r.handB, 6, 5, INK2);
  blade(ctx, r.handB, p.wB, 17, 4.5, false, 2, STEEL_D, BLOOD_B);
  dot(ctx, r.handB.x, r.handB.y, 2.8, INK);
  leg(ctx, r.hipB, r.kneeB, r.footB, 9, 7, INK2);
  wraps(ctx, at(r, r.kneeB, -3, 0), r.footB, 3.2, 3, CLOTH);
  shoe(ctx, r.footB, 7, INK);
  G(ctx, BODY);
  // short tunic flap
  rag(
    ctx,
    at(r, r.hip, 4, -9),
    at(r, r.hip, 4, 8),
    15,
    -2 - fl * 3,
    4,
    23 + p.f,
    INK2,
  );
  G(ctx, NEAR);
  leg(ctx, r.hipF, r.kneeF, r.footF, 9.5, 7.5, INK3);
  wraps(ctx, at(r, r.kneeF, -3, 0), r.footF, 3.4, 3, CLOTH_L);
  shoe(ctx, r.footF, 7.5, INK);
  G(ctx, BODY);
  // slim torso with crossed straps
  blob(
    ctx,
    [
      at(r, r.chest, 2, -8),
      at(r, r.chest, 3, 7),
      at(r, r.hip, 4, 8),
      at(r, r.hip, -1, 7),
      at(r, r.hip, -1, -8),
      at(r, r.hip, 5, -9),
    ],
    INK3,
  );
  line(ctx, at(r, r.chest, 0, -6), at(r, r.hip, 3, 6), 1.8, INK);
  bone(ctx, at(r, r.hip, 3, -9), at(r, r.hip, 3, 8.5), 3.5, 3.5, BLOOD_D);
  if (seenFromBack()) gear();
  // masked head with eye slit and headband tails
  bone(ctx, at(r, r.chest, -1, 0), r.head, 5, 5, INK2);
  dot(ctx, r.head.x, r.head.y, 7, INK2);
  ctx.save();
  ctx.translate(r.head.x, r.head.y);
  ctx.rotate(p.lean + p.tilt);
if (!seenFromBack()) {
  poly(ctx, [pt(-1, -2.8), pt(7.5, -2.4), pt(7.2, 0.4), pt(0, 0)], SKIN);
  line(ctx, pt(3, -1.3), pt(6.2, -1.2), 1.2, INK);
}
  ctx.restore();
  const hb = at(r, r.head, 2, -6);
  taper(
    ctx,
    hb.x,
    hb.y,
    hb.x - 9,
    hb.y - 3 + fl * 2,
    hb.x - 17,
    hb.y + wave * 0.5 + fl * 3,
    3,
    INK,
  );
  taper(
    ctx,
    hb.x,
    hb.y + 1,
    hb.x - 7,
    hb.y + 3,
    hb.x - 13,
    hb.y + 7 + fl * 2,
    2.4,
    INK,
  );
  G(ctx, NEAR);
  // front arm + reverse-grip dagger
  blade(ctx, r.handF, p.wA, 18, 5, false, 2.5, STEEL, BLOOD_B);
  arm(ctx, r.shF, r.elF, r.handF, 6.5, 5.5, INK3);
  wraps(ctx, r.elF, r.handF, 3, 2, CLOTH_L);
  dot(ctx, r.handF.x, r.handF.y, 3, INK);
};

const paintArcher: Painter = (ctx, r, p, fx) => {
  const aiming = p.clip === "WINDUP";
  const bowLen = 24;
  const ax = Math.cos(p.wA);
  const ay = Math.sin(p.wA);
  // forward = bow axis rotated +90°
  const fx2 = -ay;
  const fy2 = ax;
  const top = pt(
    r.handF.x + ax * bowLen - fx2 * 7,
    r.handF.y + ay * bowLen - fy2 * 7,
  );
  const bot = pt(
    r.handF.x - ax * bowLen - fx2 * 7,
    r.handF.y - ay * bowLen - fy2 * 7,
  );
  const nock = aiming
    ? r.handB
    : pt(
        (top.x + bot.x) * 0.5 - fx2 * (p.smear > 0.6 ? -3 : 0),
        (top.y + bot.y) * 0.5,
      );
  if (fx) {
    if (aiming) {
      const tipX = r.handF.x + 10;
      glowDot(
        ctx,
        tipX,
        r.handF.y,
        8 + p.glow * 6,
        "95,220,140",
        0.75 * p.glow,
      );
      splatter(
        ctx,
        tipX + 2,
        r.handF.y - 5,
        10,
        8,
        5,
        40 + p.f,
        `rgba(111,227,154,${0.6 * p.glow})`,
        1.4,
      );
    }
    if (p.clip === "STRIKE" && p.smear > 0) {
      taper(
        ctx,
        r.handF.x + 4,
        r.handF.y,
        r.handF.x + 18,
        r.handF.y - 1,
        r.handF.x + 40,
        r.handF.y,
        3,
        `rgba(95,220,140,${0.7 * p.smear})`,
      );
    }
    return;
  }
  const fl = p.flut;
  const gear = (): void => {
  // long hooded cloak behind
  const cb = at(r, r.chest, 2, -7);
  rag(ctx, cb, at(r, r.hip, 0, -4), 42, -6 - fl * 4, 5, 31 + p.f, INK2);
  // quiver on the back
  const q0 = at(r, r.chest, 4, -9);
  const q1 = at(r, r.hip, -6, -8);
  bone(ctx, q0, q1, 7, 6, STRAW_D);
  line(ctx, at(r, q0, -3, -3), at(r, q0, -3, 3), 1, INK);
  for (let i = 0; i < 3; i++) {
    const s = at(r, q0, 6 + i, -2 + i * 2);
    line(ctx, q0, s, 1.3, INK);
    poly(ctx, [s, at(r, s, 3, -1.5), at(r, s, 1, 1.5)], GREEN);
  }
  };
  if (!seenFromBack()) gear();
  G(ctx, FAR);
  // back arm (draw hand)
  arm(ctx, r.shB, r.elB, r.handB, 6.5, 5.5, INK3);
  dot(ctx, r.handB.x, r.handB.y, 2.8, SKIN_D);
  leg(ctx, r.hipB, r.kneeB, r.footB, 10, 8, INK2);
  wraps(ctx, at(r, r.kneeB, -2, 0), r.footB, 3.5, 3, CLOTH);
  shoe(ctx, r.footB, 7, INK);
  G(ctx, BODY);
  rag(
    ctx,
    at(r, r.hip, 4, -9),
    at(r, r.hip, 4, 9),
    22,
    -3 - fl * 3,
    5,
    37 + p.f,
    INK3,
  );
  G(ctx, NEAR);
  leg(ctx, r.hipF, r.kneeF, r.footF, 10.5, 8.5, CLOTH);
  wraps(ctx, at(r, r.kneeF, -2, 0), r.footF, 3.7, 3, CLOTH_L);
  shoe(ctx, r.footF, 7.5, INK2);
  G(ctx, BODY);
  // torso + green trim
  blob(
    ctx,
    [
      at(r, r.chest, 3, -9),
      at(r, r.chest, 3, 8),
      at(r, r.hip, 5, 9),
      at(r, r.hip, -1, 8),
      at(r, r.hip, -1, -9),
      at(r, r.hip, 8, -10),
    ],
    INK3,
  );
  line(ctx, at(r, r.chest, 2, 7), at(r, r.hip, 4, 2), 2, GREEN);
  bone(ctx, at(r, r.hip, 4, -9.5), at(r, r.hip, 4, 9), 4, 4, CLOTH_L);
  if (seenFromBack()) gear();
  // hood
  bone(ctx, at(r, r.chest, -1, 0), r.head, 5, 5, SKIN_D);
  ctx.save();
  ctx.translate(r.head.x, r.head.y);
  ctx.rotate(p.lean + p.tilt);
  blob(
    ctx,
    [
      pt(-9, -5),
      pt(-2, -12),
      pt(6, -9),
      pt(9, -2),
      pt(8, 6),
      pt(-3, 9),
      pt(-11, 7),
    ],
    INK2,
  );
if (!seenFromBack()) {
  blob(ctx, [pt(1, -4), pt(7, -3), pt(7.5, 4), pt(2, 5)], SKIN);
  line(ctx, pt(3.5, -0.8), pt(6.8, -0.6), 1.2, INK);
}
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, -12);
  ctx.quadraticCurveTo(9, -9, 8, 6);
  ctx.stroke();
  ctx.restore();
  G(ctx, NEAR);
  // bow + string (+ nocked arrow while aiming)
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.quadraticCurveTo(r.handF.x + fx2 * 9, r.handF.y + fy2 * 9, bot.x, bot.y);
  ctx.stroke();
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(nock.x, nock.y);
  ctx.lineTo(bot.x, bot.y);
  ctx.stroke();
  if (aiming) {
    line(ctx, r.handB, pt(r.handF.x + 12, r.handF.y), 1.6, STRAW_D);
    poly(
      ctx,
      [
        pt(r.handF.x + 16, r.handF.y),
        pt(r.handF.x + 10, r.handF.y - 2.6),
        pt(r.handF.x + 10, r.handF.y + 2.6),
      ],
      GREEN_B,
    );
  }
  // front (bow) arm
  arm(ctx, r.shF, r.elF, r.handF, 7, 6, CLOTH);
  dot(ctx, r.handF.x, r.handF.y, 3.2, SKIN_D);
};

const paintShield: Painter = (ctx, r, p, fx) => {
  const mHead = pt(
    r.handB.x + Math.cos(p.wB) * 26,
    r.handB.y + Math.sin(p.wB) * 26,
  );
  if (fx) {
    if (p.smear > 0) {
      smearArc(
        ctx,
        r.shB.x,
        r.shB.y,
        34,
        p.wB - 1.8,
        p.wB,
        12,
        "rgba(26,22,20,1)",
        0.45 * p.smear,
      );
    }
    if (p.glow > 0) {
      // ground impact: dust ring + cracks
      ctx.save();
      ctx.globalAlpha = 0.65 * p.glow;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI + (i / 4) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(mHead.x, 0);
        ctx.lineTo(
          mHead.x + Math.cos(a) * (10 + hash(i) * 8),
          Math.sin(a) * 3 + 1,
        );
        ctx.stroke();
      }
      ctx.restore();
      splatter(
        ctx,
        mHead.x,
        mHead.y - 4,
        30,
        14,
        14,
        70 + p.f,
        `rgba(70,62,55,${0.7 * p.glow})`,
        2.8,
      );
    }
    return;
  }
  const fl = p.flut;
  const gear = (): void => {
  // tattered cape
  rag(
    ctx,
    at(r, r.chest, 1, -10),
    at(r, r.hip, -2, -10),
    44,
    -5 - fl * 3,
    6,
    51 + p.f,
    INK2,
  );
  };
  if (!seenFromBack()) gear();
  G(ctx, FAR);
  // mace arm (far side) + spiked mace
  arm(ctx, r.shB, r.elB, r.handB, 9, 8, IRON);
  line(ctx, r.handB, mHead, 3.6, INK2);
  dot(ctx, mHead.x, mHead.y, 7, IRON);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + p.wB;
    poly(
      ctx,
      [
        pt(mHead.x + Math.cos(a - 0.3) * 6, mHead.y + Math.sin(a - 0.3) * 6),
        pt(mHead.x + Math.cos(a) * 11, mHead.y + Math.sin(a) * 11),
        pt(mHead.x + Math.cos(a + 0.3) * 6, mHead.y + Math.sin(a + 0.3) * 6),
      ],
      INK,
    );
  }
  dot(ctx, mHead.x - 2, mHead.y - 2, 2, STEEL_D);
  dot(ctx, r.handB.x, r.handB.y, 4, INK);
  // legs: armored greaves
  leg(ctx, r.hipB, r.kneeB, r.footB, 13, 11, IRON);
  shoe(ctx, r.footB, 9, INK);
  G(ctx, NEAR);
  leg(ctx, r.hipF, r.kneeF, r.footF, 13.5, 11.5, STEEL_D);
  bone(ctx, at(r, r.kneeF, 3, 0), at(r, r.kneeF, -9, 0.5), 9, 7, IRON);
  dot(ctx, r.kneeF.x, r.kneeF.y, 5, STEEL_D);
  shoe(ctx, r.footF, 9.5, INK2);
  G(ctx, BODY);
  // lamellar coat (skirt + chest)
  const skB = at(r, r.hip, 6, -13);
  const skF = at(r, r.hip, 6, 12);
  poly(ctx, [skB, skF, at(r, r.hip, -16, 13), at(r, r.hip, -18, -14)], IRON);
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 6; c++) {
      const o = at(r, r.hip, 2 - row * 6, -11 + c * 4.4);
      line(ctx, o, at(r, o, -4.5, 0), 1, INK);
    }
  }
  blob(
    ctx,
    [
      at(r, r.chest, 5, -12),
      at(r, r.chest, 5, 11),
      at(r, r.hip, 8, 13),
      at(r, r.hip, 2, 12),
      at(r, r.hip, 2, -13),
      at(r, r.hip, 10, -14),
    ],
    STEEL_D,
  );
  for (let row = 0; row < 5; row++) {
    const y = 5 + row * 5.5;
    for (let c = 0; c < 5; c++) {
      const o = at(r, r.hip, y, -10 + c * 5 + (row % 2) * 2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 2.4, 0, Math.PI);
      ctx.stroke();
    }
  }
  bone(ctx, at(r, r.hip, 6, -13), at(r, r.hip, 6, 12), 5, 5, CLOTH);
  if (seenFromBack()) gear();
  // pauldron + helmet with face guard & spike
  blob(
    ctx,
    [
      at(r, r.chest, 4, -8),
      at(r, r.chest, 6, 4),
      at(r, r.chest, -6, 6),
      at(r, r.chest, -8, -9),
    ],
    IRON,
  );
  dot(ctx, r.head.x, r.head.y + 1, 8.5, IRON);
  ctx.save();
  ctx.translate(r.head.x, r.head.y);
  ctx.rotate(p.lean + p.tilt);
  poly(
    ctx,
    [
      pt(-9, -2),
      pt(-6, -9),
      pt(0, -11),
      pt(6, -9),
      pt(9.5, -2),
      pt(10, 7),
      pt(-10, 8),
    ],
    STEEL_D,
  );
  poly(ctx, [pt(-1, -10.5), pt(0.5, -17), pt(2, -10.5)], INK);
  bone(ctx, pt(-9, -2), pt(10, -2), 3, 3, IRON);
if (!seenFromBack()) {
  line(ctx, pt(2.5, 0.5), pt(9.5, 0.5), 1.6, INK);
  line(ctx, pt(5, 2), pt(5, 7), 1, INK);
}
  poly(ctx, [pt(-10, 4), pt(-4, 4), pt(-5, 11), pt(-12, 9)], IRON);
  ctx.restore();
  G(ctx, NEAR);
  // tower shield on the near arm (dropped once the body starts to fall — see paintFrame)
  if (p.clip === "DEATH" && p.f >= 1) return;
  ctx.save();
  ctx.translate(r.handF.x + 5, r.handF.y - 6);
  ctx.rotate(p.lean * 0.4 + (p.clip === "HURT" ? -0.18 : 0));
  poly(ctx, [pt(-9, -33), pt(10, -35), pt(12, 31), pt(-7, 33)], INK2);
  poly(ctx, [pt(-6, -30), pt(8, -32), pt(9.5, 28), pt(-4.5, 30)], IRON);
  poly(
    ctx,
    [pt(-3, -27), pt(5.5, -28.5), pt(6.5, 25), pt(-1.5, 26.5)],
    STEEL_D,
  );
  line(ctx, pt(1.2, -28), pt(1.8, 26), 1.4, INK);
  bone(ctx, pt(-5, -2), pt(8, -3), 3, 3, IRON);
  for (let i = 0; i < 4; i++) {
    dot(ctx, -3.2, -24 + i * 16, 1.4, STEEL);
    dot(ctx, 6.4, -25 + i * 16, 1.4, STEEL);
  }
  line(ctx, pt(-2, -15), pt(6, -10), 0.9, INK);
  line(ctx, pt(-1, 12), pt(5, 16), 0.9, INK);
  dot(ctx, 1.5, -3, 3.2, STEEL_D);
  ctx.restore();
};

const paintBomber: Painter = (ctx, r, p, fx) => {
  const core = at(r, r.chest, -9, 4);
  if (fx) {
    const g = p.glow;
    if (g > 0) {
      glowDot(
        ctx,
        core.x,
        core.y,
        10 + g * 14,
        "235,40,40",
        0.55 + 0.4 * Math.min(1, g),
      );
      dot(
        ctx,
        core.x,
        core.y,
        2.5 + g * 2,
        `rgba(255,200,170,${Math.min(1, 0.5 + g * 0.5)})`,
      );
      // glowing cracks spreading with the charge
      const n = Math.floor(3 + g * 5);
      ctx.strokeStyle = `rgba(240,60,50,${Math.min(1, 0.4 + g * 0.5)})`;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + p.f;
        const l = 6 + g * 10 * hash(i + 3);
        ctx.beginPath();
        ctx.moveTo(core.x, core.y);
        ctx.lineTo(
          core.x + Math.cos(a) * l * 0.5 + 1.5,
          core.y + Math.sin(a) * l * 0.5,
        );
        ctx.lineTo(core.x + Math.cos(a) * l, core.y + Math.sin(a) * l);
        ctx.stroke();
      }
      if (g > 0.9)
        splatter(
          ctx,
          core.x,
          core.y,
          40,
          40,
          10,
          90 + p.f,
          `rgba(220,38,42,${(g - 0.9) * 1.4})`,
          2.4,
        );
    }
    if (!seenFromBack()) glowDot(
      ctx,
      r.head.x + r.nx * 4,
      r.head.y + r.ny * 4,
      3.5,
      "240,50,50",
      0.9,
    );
    return;
  }
  const skin = p.clip === "DEATH" ? CORPSE : "#77706a";
  const skinD = "#57514c";
  G(ctx, FAR);
  // back limbs
  arm(ctx, r.shB, r.elB, r.handB, 7, 6, skinD);
  for (let i = -1; i <= 1; i++)
    line(
      ctx,
      r.handB,
      pt(r.handB.x + 3 + i, r.handB.y + 4 + Math.abs(i)),
      1.2,
      INK,
    );
  leg(ctx, r.hipB, r.kneeB, r.footB, 10, 8, INK3);
  bone(ctx, at(r, r.footB, 4, 0), pt(r.footB.x + 5, r.footB.y), 5, 4, skinD);
  G(ctx, BODY);
  // torn trousers
  rag(ctx, at(r, r.hip, 3, -9), at(r, r.hip, 3, 9), 16, -2, 5, 61 + p.f, INK3);
  G(ctx, NEAR);
  leg(ctx, r.hipF, r.kneeF, r.footF, 10.5, 8.5, CLOTH);
  bone(ctx, at(r, r.footF, 4, 0), pt(r.footF.x + 6, r.footF.y), 5.5, 4, skin);
  G(ctx, BODY);
  // hunched bare torso, ribs & ink veins, swollen with the charge
  const sw = 1 + Math.max(0, p.glow - 0.6) * 0.25;
  blob(
    ctx,
    [
      at(r, r.chest, 3, -9 * sw),
      at(r, r.chest, 4, 9 * sw),
      at(r, r.hip, 8, 11 * sw),
      at(r, r.hip, 0, 8),
      at(r, r.hip, 0, -8),
      at(r, r.hip, 10, -11 * sw),
    ],
    skin,
  );
  for (let i = 0; i < 4; i++) {
    const o = at(r, r.chest, -7 - i * 3.6, 5);
    ctx.strokeStyle = skinD;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    const e = at(r, o, -2, -7);
    ctx.quadraticCurveTo(at(r, o, 1, -4).x, at(r, o, 1, -4).y, e.x, e.y);
    ctx.stroke();
  }
  dot(ctx, core.x, core.y, 4.5, BLOOD_D);
  line(ctx, at(r, core, 2, 2), at(r, r.chest, 2, 6), 1, BLOOD);
  line(ctx, at(r, core, -2, -1), at(r, r.hip, 5, -6), 1, BLOOD);
  bone(ctx, at(r, r.hip, 2, -8.5), at(r, r.hip, 2, 8.5), 3.5, 3.5, INK);
  // head jutting forward with wild hair
  bone(ctx, at(r, r.chest, -1, 1), r.head, 5, 5, skin);
  dot(ctx, r.head.x, r.head.y, 6.5, skin);
  const fl = p.flut;
  for (let i = 0; i < 7; i++) {
    const o = at(r, r.head, 4 - i * 0.5, -3 + i * 0.6);
    const len = 12 + hash(i + 5) * 10;
    taper(
      ctx,
      o.x,
      o.y,
      o.x - len * 0.5,
      o.y - 4 + i * 1.2 + fl * 2,
      o.x - len,
      o.y + 2 + i * 1.6 + fl * 3,
      2.8,
      INK,
    );
  }
  line(ctx, at(r, r.head, -3, 5), at(r, r.head, -2.5, 7.5), 1.2, INK);
  G(ctx, NEAR);
  // long front arm with claws
  arm(ctx, r.shF, r.elF, r.handF, 7.5, 6.5, skin);
  line(ctx, r.elF, at(r, r.elF, -4, 1), 1, BLOOD);
  for (let i = -1; i <= 1; i++)
    line(
      ctx,
      r.handF,
      pt(r.handF.x + 4 + i, r.handF.y + 4 + Math.abs(i) * 1.5),
      1.3,
      INK,
    );
  dot(ctx, r.handF.x, r.handF.y, 3, skin);
};

const paintMage: Painter = (ctx, r, p, fx) => {
  const sa = p.wA;
  const tip = pt(r.handF.x + Math.cos(sa) * 40, r.handF.y + Math.sin(sa) * 40);
  const butt = pt(r.handF.x - Math.cos(sa) * 30, r.handF.y - Math.sin(sa) * 30);
  if (fx) {
    const g = p.glow;
    glowDot(
      ctx,
      tip.x,
      tip.y,
      9 + g * 10,
      "225,35,60",
      0.5 + 0.45 * Math.min(1, g),
    );
    dot(
      ctx,
      tip.x,
      tip.y,
      2,
      `rgba(255,190,190,${Math.min(1, 0.4 + g * 0.5)})`,
    );
    if (p.clip === "WINDUP" || p.clip === "STRIKE") {
      // blood rune ring
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.35 + g * 0.4);
      ctx.strokeStyle = BLOOD_B;
      ctx.lineWidth = 1.3;
      const rr = 8 + g * 9;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, rr, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + p.f * 0.4;
        line(
          ctx,
          pt(tip.x + Math.cos(a) * rr, tip.y + Math.sin(a) * rr),
          pt(tip.x + Math.cos(a) * (rr + 3), tip.y + Math.sin(a) * (rr + 3)),
          1.2,
          BLOOD_B,
        );
      }
      ctx.restore();
    }
    if (p.smear > 0) {
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * 0.35 + i * 0.22;
        taper(
          ctx,
          tip.x,
          tip.y,
          tip.x + Math.cos(a) * 14,
          tip.y + Math.sin(a) * 14,
          tip.x + Math.cos(a) * (26 + i * 3),
          tip.y + Math.sin(a) * (26 + i * 3),
          3,
          `rgba(200,30,50,${0.6 * p.smear})`,
        );
      }
    }
    if (!seenFromBack()) glowDot(
      ctx,
      r.head.x + r.nx * 4.5,
      r.head.y + r.ny * 4.5,
      3,
      "255,60,70",
      0.85,
    );
    return;
  }
  const fl = p.flut;
  const gear = (): void => {
  // trailing robe tails & hair behind
  const back = at(r, r.chest, 0, -8);
  taper(
    ctx,
    back.x,
    back.y,
    back.x - 22 - fl * 4,
    back.y + 26,
    back.x - 30 - fl * 8,
    back.y + 56,
    9,
    PURPLE_D,
  );
  taper(
    ctx,
    back.x,
    back.y + 8,
    back.x - 14 - fl * 3,
    back.y + 34,
    back.x - 24 - fl * 6,
    back.y + 62,
    6,
    BLOOD_D,
  );
  for (let i = 0; i < 5; i++) {
    const o = at(r, r.head, 3 - i, -4 - i * 0.6);
    taper(
      ctx,
      o.x,
      o.y,
      o.x - 10 - i * 2,
      o.y + 8 + fl * 2,
      o.x - 16 - i * 3,
      o.y + 22 + i * 3 + fl * 4,
      2.6,
      INK,
    );
  }
  };
  if (!seenFromBack()) gear();
  G(ctx, FAR);
  // wide back sleeve
  bone(ctx, r.shB, r.elB, 9, 11, PURPLE_D);
  bone(ctx, r.elB, r.handB, 12, 9, PURPLE_D);
  dot(ctx, r.handB.x, r.handB.y, 2.8, "#c7b9a8");
  G(ctx, BODY);
  // long robe flaring to the hem (feet tips peek out)
  shoe(ctx, r.footB, 6, INK);
  shoe(ctx, r.footF, 6.5, INK2);
  const hemY = Math.max(r.footF.y, r.footB.y) - 3;
  const hemL = Math.min(r.footB.x, r.footF.x) - 12 - fl * 3;
  const hemR = Math.max(r.footB.x, r.footF.x) + 9;
  poly(
    ctx,
    [
      at(r, r.chest, 0, -9),
      at(r, r.chest, 0, 8),
      pt(hemR + 2, hemY - 2),
      pt(hemR - 4, hemY + 1),
      pt(hemR - 9, hemY - 3),
      pt(hemL + 10, hemY + 1),
      pt(hemL + 4, hemY - 2),
      pt(hemL - 2, hemY + 2),
    ],
    PURPLE,
  );
  poly(
    ctx,
    [
      at(r, r.chest, -4, 2),
      at(r, r.chest, -4, 7),
      pt(hemR - 2, hemY - 1),
      pt(hemR - 9, hemY - 3),
      pt(r.hip.x - 1, r.hip.y + 6),
    ],
    BLOOD_D,
  );
  line(ctx, at(r, r.chest, -2, 2), pt(r.hip.x + 3, hemY - 2), 1.2, "#7a5a3a");
  bone(ctx, at(r, r.hip, 6, -9), at(r, r.hip, 6, 9), 4.5, 4.5, BLOOD);
  // talismans hanging from the sash
  for (let i = 0; i < 3; i++) {
    const o = at(r, r.hip, 5, -6 + i * 6);
    const sway = (fl + i * 0.4) * 2.5;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(0.12 * sway - 0.1);
    poly(ctx, [pt(-2.2, 0), pt(2.2, 0), pt(2.2, 13), pt(-2.2, 13)], PAPER);
    line(ctx, pt(0, 2), pt(0, 11), 1, BLOOD);
    line(ctx, pt(-1.4, 5), pt(1.4, 5), 0.8, BLOOD);
    ctx.restore();
  }
  if (seenFromBack()) gear();
  // hood & pale face
  ctx.save();
  ctx.translate(r.head.x, r.head.y);
  ctx.rotate(p.lean + p.tilt);
  blob(
    ctx,
    [
      pt(-10, -4),
      pt(-3, -13),
      pt(6, -10),
      pt(9, -2),
      pt(8, 7),
      pt(-4, 10),
      pt(-12, 8),
    ],
    PURPLE_D,
  );
if (!seenFromBack()) {
  blob(ctx, [pt(1, -5), pt(7, -3.5), pt(7.5, 5), pt(2, 6)], "#cfc2b0");
  line(ctx, pt(3.5, -1), pt(7, -0.8), 1.1, INK);
}
  ctx.restore();
  G(ctx, NEAR);
  // staff: dark shaft, jade crescent head
  bone(ctx, butt, tip, 3.2, 2.6, INK2);
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(sa + Math.PI / 2);
  taper(ctx, 0, 3, -6, -3, -3, -10, 2.6, BLOOD_D);
  taper(ctx, 0, 3, 6, -3, 3, -10, 2.6, BLOOD_D);
  ctx.restore();
  dot(ctx, tip.x, tip.y, 3.2, "#c21f3a");
  // front sleeve & hand
  bone(ctx, r.shF, r.elF, 9, 11, PURPLE);
  bone(ctx, r.elF, at(r, r.handF, 0, -2), 12, 10, PURPLE);
  dot(ctx, r.handF.x, r.handF.y, 3, "#c7b9a8");
};

const PAINTERS: readonly Painter[] = [
  paintThug,
  paintAssassin,
  paintArcher,
  paintShield,
  paintBomber,
  paintMage,
];

// ───────────────────────────── Frame compositing ─────────────────────────────

/**
 * Paints one frame into `cell` (a cleared canvas of the cell size) with the feet at (footX, footY).
 * `scratch` and `sil` are cell-sized work canvases reused across frames.
 */
export function paintFrame(
  cell: CanvasRenderingContext2D,
  scratch: HTMLCanvasElement,
  sil: HTMLCanvasElement,
  type: number,
  clip: EnemyClip,
  f: number,
  footX: number,
  footY: number,
  view: EnemyView = "SIDE",
): void {
  VIEW = view;
  const pose = makePose(type, clip, f);
  const rig = solve(pose, BUILDS[type]);
  const painter = PAINTERS[type];

  // Death frames: ink & blood pool soaking into the paper under the body
  if (clip === "DEATH" && f >= 1) {
    const grow = f / 3;
    cell.save();
    cell.translate(footX + pose.slide - 30, footY - 2);
    cell.scale(1, 0.38);
    const isBomber = type === 4;
    glowDot(
      cell,
      0,
      0,
      18 + grow * 22,
      isBomber ? "140,20,24" : "26,22,20",
      0.55,
    );
    glowDot(cell, 6, 4, 10 + grow * 14, "150,22,26", 0.5);
    cell.restore();
    splatter(
      cell,
      footX + pose.slide - 30,
      footY - 2,
      60 * grow + 10,
      14 * grow + 4,
      10,
      200 + type * 13 + f,
      "rgba(30,24,22,0.7)",
      2,
    );
  }

  // 철갑 역졸 drops the tower shield flat beside the body
  if (type === 3 && clip === "DEATH" && f >= 1) {
    cell.save();
    cell.translate(footX + 16 - f * 2, footY - 4);
    cell.rotate(-0.08 - f * 0.03);
    poly(cell, [pt(-34, -5), pt(32, -7), pt(34, 4), pt(-33, 6)], INK);
    poly(cell, [pt(-31, -3), pt(30, -5), pt(31, 2), pt(-30, 4)], IRON);
    line(cell, pt(-28, -0.5), pt(28, -1.5), 1.2, INK);
    cell.restore();
  }

  // 3/4 views: capture the cell's transform so G() can switch part groups, start in the body group
  const viewed: Painter = (c, rr, pp, fxPass) => {
    VIEW_BASE = c.getTransform();
    G(c, BODY);
    painter(c, rr, pp, fxPass);
    VIEW_BASE = null;
  };
  compositeFigure(
    cell,
    scratch,
    sil,
    view === "SIDE" ? painter : viewed,
    rig,
    pose,
    footX,
    footY,
    1,
    type * 131 + CLIP_LAYOUT[clip].start * 7 + f + (view === "FRONT" ? 5000 : view === "BACK" ? 9000 : 0),
    1.3,
  );
  VIEW = "SIDE";
}

/**
 * Paints a posed figure into `cell`: body into `scratch`, paper wash + grain clipped to it, a bold
 * ink outline from its silhouette, then the painter's un-outlined fx pass (glows, smears) on top.
 * `scale` enlarges the rig (bosses reuse enemy-sized rigs at ~1.8×).
 */
export function compositeFigure(
  cell: CanvasRenderingContext2D,
  scratch: HTMLCanvasElement,
  sil: HTMLCanvasElement,
  painter: Painter,
  rig: Rig,
  pose: Pose,
  footX: number,
  footY: number,
  scale: number,
  seed: number,
  outline: number,
): void {
  const W = scratch.width;
  const H = scratch.height;
  // 1) body into scratch
  const s = scratch.getContext("2d")!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = "source-over";
  s.globalAlpha = 1;
  s.clearRect(0, 0, W, H);
  s.lineCap = "round";
  s.lineJoin = "round";
  s.save();
  s.translate(footX + pose.slide * scale, footY + pose.drop * scale);
  s.scale(scale, scale);
  s.rotate(pose.rot);
  painter(s, rig, pose, false);
  s.restore();

  // 2) wash: soft top light / bottom shade + paper grain, clipped to the figure
  s.globalCompositeOperation = "source-atop";
  const g = s.createLinearGradient(0, footY - 110 * scale, 0, footY);
  g.addColorStop(0, "rgba(255,246,226,0.10)");
  g.addColorStop(0.55, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(10,6,4,0.22)");
  s.fillStyle = g;
  s.fillRect(0, 0, W, H);
  for (let i = 0; i < 140 * scale * scale; i++) {
    const x = hash(seed + i * 1.7) * W;
    const y = hash(seed + i * 2.3 + 9) * H;
    s.fillStyle = i % 3 === 0 ? "rgba(255,248,230,0.10)" : "rgba(0,0,0,0.12)";
    s.fillRect(x, y, 1 + hash(i) * 1.5, 1);
  }
  s.globalCompositeOperation = "source-over";

  // 3) bold ink outline from the silhouette
  const t = sil.getContext("2d")!;
  t.globalCompositeOperation = "source-over";
  t.clearRect(0, 0, W, H);
  t.drawImage(scratch, 0, 0);
  t.globalCompositeOperation = "source-in";
  t.fillStyle = INK;
  t.fillRect(0, 0, W, H);
  t.globalCompositeOperation = "source-over";
  const o = outline;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    cell.drawImage(sil, Math.cos(a) * o, Math.sin(a) * o);
  }
  cell.drawImage(scratch, 0, 0);

  // 4) glows / smears on top, not outlined
  cell.save();
  cell.lineCap = "round";
  cell.lineJoin = "round";
  cell.translate(footX + pose.slide * scale, footY + pose.drop * scale);
  cell.scale(scale, scale);
  cell.rotate(pose.rot);
  painter(cell, rig, pose, true);
  cell.restore();
}
