/**
 * Init-only painter for the two bosses (docs/concept/boss-*.jpg), built on the same skeleton rig,
 * IK limbs and ink brushes as the regular enemies (EnemySpritePainter). Each boss is posed in
 * enemy-sized rig units and painted at BOSS_SCALE, so the brush work matches the rest of the cast.
 *
 * Coordinates: origin = between the feet on the ground, facing +x, y grows down.
 */
import {
  INK,
  Painter,
  Pose,
  Pt,
  Rig,
  arm,
  at,
  blob,
  bone,
  compositeFigure,
  dot,
  glowDot,
  hash,
  leg,
  lerp,
  line,
  poly,
  pt,
  rag,
  smearArc,
  solve,
  splatter,
  taper,
  wraps,
} from './EnemySpritePainter';

export type BossClip =
  | 'IDLE'
  | 'WALK'
  | 'WINDUP'
  | 'STRIKE'
  | 'RECOVER'
  | 'STUN'
  | 'ROAR'
  | 'DEATH';

export interface BossSheetSpec {
  cellW: number;
  cellH: number;
  footX: number;
  footY: number;
  scale: number;
  cols: number;
  clips: Readonly<Record<BossClip, { start: number; count: number }>>;
  frameCount: number;
  /** Frames from DEATH on never show while alive, so the flash sheet stops there. */
  liveFrames: number;
}

function layout(counts: Readonly<Record<BossClip, number>>): {
  clips: Record<BossClip, { start: number; count: number }>;
  total: number;
} {
  const order: BossClip[] = ['IDLE', 'WALK', 'WINDUP', 'STRIKE', 'RECOVER', 'STUN', 'ROAR', 'DEATH'];
  const clips = {} as Record<BossClip, { start: number; count: number }>;
  let n = 0;
  for (const c of order) {
    clips[c] = { start: n, count: counts[c] };
    n += counts[c];
  }
  return { clips, total: n };
}

const GUARD_LAYOUT = layout({ IDLE: 4, WALK: 8, WINDUP: 3, STRIKE: 4, RECOVER: 2, STUN: 2, ROAR: 3, DEATH: 5 });
const LORD_LAYOUT = layout({ IDLE: 8, WALK: 0, WINDUP: 3, STRIKE: 3, RECOVER: 2, STUN: 2, ROAR: 3, DEATH: 5 });

export const GUARD_SHEET: BossSheetSpec = {
  cellW: 340,
  cellH: 290,
  footX: 140,
  footY: 262,
  scale: 1.85,
  cols: 8,
  clips: GUARD_LAYOUT.clips,
  frameCount: GUARD_LAYOUT.total,
  liveFrames: GUARD_LAYOUT.clips.DEATH.start,
};

export const LORD_SHEET: BossSheetSpec = {
  cellW: 280,
  cellH: 300,
  footX: 140,
  footY: 262,
  scale: 1.75,
  cols: 8,
  clips: LORD_LAYOUT.clips,
  frameCount: LORD_LAYOUT.total,
  liveFrames: LORD_LAYOUT.clips.DEATH.start,
};

/** Per-frame points the runtime fx follow, in cell px relative to the feet, facing right. */
export interface BossAnchors {
  handFX: Float32Array;
  handFY: Float32Array;
  handBX: Float32Array;
  handBY: Float32Array;
  /** Saber tip (guard) / chest (lord). */
  tipX: Float32Array;
  tipY: Float32Array;
}

// ───────────────────────────── Palette ─────────────────────────────

const INK2 = '#221d1b';
const INK3 = '#332d2a';
const CLOTH = '#47403b';
const IRON = '#3a3735';
const IRON_L = '#56524d';
const STEEL = '#a19e96';
const SKIN = '#a47e60';
const SKIN_D = '#7a5a43';
const BLOOD_D = '#5e0f14';
const BLOOD = '#8f1518';
const BLOOD_M = '#b11d1f';
const BLOOD_B = '#e0302c';
const GOLD = '#c49a3c';
const GOLD_D = '#8a6a26';
const PALE = '#d9ccba';
const PALE_D = '#b5a693';
const TAU = Math.PI * 2;

const GUARD_BUILD = { thigh: 23, shin: 22, torso: 32, upperArm: 17, foreArm: 17, headR: 8.5 };
const LORD_BUILD = { thigh: 22, shin: 22, torso: 33, upperArm: 17, foreArm: 16, headR: 8 };

function newPose(clip: BossClip, f: number, count: number): Pose {
  return {
    clip,
    f,
    k: count <= 1 ? 1 : f / (count - 1),
    hipX: 0,
    hipY: -43,
    lean: 0.08,
    tilt: 0,
    fFx: 10,
    fFy: 0,
    fBx: -10,
    fBy: 0,
    hFx: 6,
    hFy: 26,
    hBx: -4,
    hBy: 26,
    wA: 1,
    wB: 0,
    flut: 0,
    glow: 0,
    smear: 0,
    rot: 0,
    slide: 0,
    drop: 0,
  };
}

// ───────────────────────────── 흑혈도 poses ─────────────────────────────

function guardPose(clip: BossClip, f: number): Pose {
  const p = newPose(clip, f, GUARD_LAYOUT.clips[clip].count);
  const leg = GUARD_BUILD.thigh + GUARD_BUILD.shin;
  const k = p.k;
  switch (clip) {
    case 'IDLE': {
      const b = Math.sin((f / 4) * TAU);
      p.hipY = -leg * 0.9 + b * 0.8;
      p.lean = 0.1 + b * 0.015;
      p.fFx = 13;
      p.fBx = -12;
      p.hFx = 12;
      p.hFy = 22 + b;
      p.hBx = -6;
      p.hBy = 24 + b;
      p.wA = 0.85;
      p.flut = b * 0.4;
      break;
    }
    case 'WALK': {
      const ph = (f / 8) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      p.fFx = 12 * c;
      p.fFy = -Math.max(0, -s) * 7;
      p.fBx = -12 * c;
      p.fBy = -Math.max(0, s) * 7;
      p.hipY = -leg * 0.93 + 4 * Math.abs(c) - 2;
      p.lean = 0.16;
      p.tilt = -0.08;
      p.hFx = 12 + 3 * c;
      p.hFy = 22;
      p.hBx = -4 - 5 * c;
      p.hBy = 24;
      p.wA = 0.95 + 0.08 * c;
      p.flut = s;
      break;
    }
    case 'WINDUP':
      p.hipX = -3 * k;
      p.hipY = -leg * lerp(0.9, 0.78, k);
      p.lean = lerp(0.1, -0.2, k);
      p.tilt = lerp(0, 0.1, k);
      p.fFx = lerp(13, 20, k);
      p.fBx = lerp(-12, -15, k);
      p.hFx = lerp(10, -10, k);
      p.hFy = lerp(10, -22, k);
      p.hBx = lerp(-2, 10, k);
      p.hBy = lerp(20, 4, k);
      p.wA = lerp(0.2, -2.6, k);
      p.flut = -0.6;
      p.glow = k;
      break;
    case 'STRIKE':
      p.hipX = [8, 12, 12, 10][f];
      p.hipY = -leg * [0.78, 0.74, 0.72, 0.76][f];
      p.lean = [0.4, 0.55, 0.62, 0.5][f];
      p.tilt = -0.2;
      p.fFx = [24, 26, 26, 24][f];
      p.fBx = [-18, -20, -20, -18][f];
      p.fBy = [-3, 0, 0, 0][f];
      p.hFx = [10, 24, 22, 14][f];
      p.hFy = [-18, -4, 12, 20][f];
      p.hBx = [-14, -18, -16, -10][f];
      p.hBy = [4, 8, 10, 14][f];
      p.wA = [-1.3, 0.05, 0.85, 1.35][f];
      p.smear = [0.6, 1, 0.75, 0.3][f];
      p.flut = 1;
      p.glow = 1;
      break;
    case 'RECOVER':
      p.hipY = -leg * (f === 0 ? 0.82 : 0.86);
      p.lean = f === 0 ? 0.42 : 0.32;
      p.tilt = 0.12;
      p.fFx = 16;
      p.fBx = -12;
      p.hFx = 16;
      p.hFy = 24;
      p.hBx = -2;
      p.hBy = 22;
      p.wA = 1.3;
      p.flut = -0.3;
      break;
    case 'STUN': {
      const sw = f === 0 ? -1 : 1;
      p.hipX = sw * 2;
      p.hipY = -leg * 0.84;
      p.lean = 0.45 + sw * 0.05;
      p.tilt = 0.4;
      p.fFx = 12;
      p.fBx = -11;
      p.hFx = 6 + sw * 2;
      p.hFy = 28;
      p.hBx = -2;
      p.hBy = 28;
      p.wA = 1.45;
      p.flut = sw * 0.4;
      break;
    }
    case 'ROAR':
      p.hipY = -leg * [0.8, 0.9, 0.88][f];
      p.lean = [0.35, -0.22, -0.18][f];
      p.tilt = [0.3, -0.45, -0.4][f];
      p.fFx = [14, 16, 16][f];
      p.fBx = [-13, -16, -16][f];
      p.hFx = [6, 20, 22][f];
      p.hFy = [16, -12, -16][f];
      p.hBx = [-2, -20, -22][f];
      p.hBy = [16, -10, -14][f];
      p.wA = [1.1, -1.0, -1.15][f];
      p.flut = [0, 1, -1][f];
      p.glow = [0.4, 1.3, 1][f];
      break;
    case 'DEATH':
      p.hipX = [-4, 2, 2, 0, 0][f];
      p.hipY = -leg * [0.86, 0.55, 0.52, 0.5, 0.5][f];
      p.lean = [-0.3, 0.2, 0.55, 0.3, 0.1][f];
      p.tilt = [-0.4, 0.2, 0.5, 0.3, 0.2][f];
      p.fFx = [12, 20, 20, 16, 14][f];
      p.fBx = [-12, -8, -8, -10, -10][f];
      p.hFx = [14, 16, 14, 18, 22][f];
      p.hFy = [-4, 24, 26, 10, 6][f];
      p.hBx = [-14, -4, 0, 10, 14][f];
      p.hBy = [-2, 24, 26, 14, 10][f];
      p.wA = [0.6, 1.57, 1.57, -0.75, -1.4][f];
      p.rot = [0, 0, 0.05, 0.9, 1.48][f];
      p.slide = [0, 0, 0, -26, -46][f];
      p.drop = [0, 0, 0, -14, -26][f];
      p.flut = [0.8, 0.3, 0, 0, 0][f];
      break;
  }
  return p;
}

// ───────────────────────────── 천마혈존 poses ─────────────────────────────

function lordPose(clip: BossClip, f: number): Pose {
  const p = newPose(clip, f, LORD_LAYOUT.clips[clip].count);
  const leg = LORD_BUILD.thigh + LORD_BUILD.shin;
  const k = p.k;
  // Floating: legs hang loose with the toes pointing down, mostly hidden by the robe
  p.hipY = -leg * 0.97;
  p.fFx = 5;
  p.fFy = -3;
  p.fBx = -4;
  p.fBy = -1;
  p.lean = 0.04;
  p.wA = 0;
  switch (clip) {
    case 'IDLE': {
      const ph = (f / 8) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      p.hipY += c * 1.2;
      p.fFx = 5 + s * 1.5;
      p.fBx = -4 - s * 1.5;
      p.hFx = 12 + s;
      p.hFy = 16 + c;
      p.hBx = -12 - s;
      p.hBy = 17 - c;
      p.flut = s;
      p.glow = 0.3 + 0.15 * c;
      break;
    }
    case 'WINDUP':
      p.lean = lerp(0.04, -0.12, k);
      p.tilt = lerp(0, -0.2, k);
      p.hipY -= 3 * k;
      p.hFx = lerp(14, 12, k);
      p.hFy = lerp(8, -26, k);
      p.hBx = lerp(-14, -10, k);
      p.hBy = lerp(8, -24, k);
      p.flut = lerp(0, -1, k);
      p.glow = lerp(0.5, 1.2, k);
      break;
    case 'STRIKE':
      p.lean = [0.22, 0.28, 0.18][f];
      p.tilt = [-0.1, 0, 0.05][f];
      p.hFx = [26, 28, 20][f];
      p.hFy = [-4, 2, 10][f];
      p.hBx = [-26, -28, -20][f];
      p.hBy = [-6, 0, 8][f];
      p.flut = [1, 0.6, 0.2][f];
      p.glow = [1.4, 1.0, 0.6][f];
      p.smear = [1, 0.6, 0.2][f];
      break;
    case 'RECOVER':
      p.lean = 0.12;
      p.tilt = 0.08;
      p.hFx = 10;
      p.hFy = 22 - f * 2;
      p.hBx = -10;
      p.hBy = 22 - f * 2;
      p.glow = 0.3;
      break;
    case 'STUN': {
      const sw = f === 0 ? -1 : 1;
      p.hipY += 4;
      p.lean = 0.35 + sw * 0.06;
      p.tilt = 0.45;
      p.hFx = 4 + sw * 2;
      p.hFy = 28;
      p.hBx = -4 + sw * 2;
      p.hBy = 28;
      p.flut = sw * 0.5;
      break;
    }
    case 'ROAR':
      p.hipY -= [0, 4, 3][f];
      p.lean = [0.25, -0.2, -0.16][f];
      p.tilt = [0.3, -0.5, -0.45][f];
      p.hFx = [8, 24, 26][f];
      p.hFy = [14, -22, -26][f];
      p.hBx = [-8, -24, -26][f];
      p.hBy = [14, -22, -26][f];
      p.flut = [0, -1, 1][f];
      p.glow = [0.6, 1.5, 1.2][f];
      break;
    case 'DEATH':
      p.hipY = -leg * [0.97, 0.9, 0.8, 0.72, 0.7][f];
      p.lean = [-0.35, -0.5, -0.2, 0.1, 0.15][f];
      p.tilt = [-0.5, -0.6, 0.2, 0.3, 0.3][f];
      p.fFx = [6, 8, 12, 10, 8][f];
      p.fFy = [-3, -2, 0, 0, 0][f];
      p.fBx = [-4, -2, -2, -4, -6][f];
      p.fBy = [-1, 0, 0, 0, 0][f];
      p.hFx = [20, 24, 18, 18, 20][f];
      p.hFy = [-14, -18, 2, 10, 14][f];
      p.hBx = [-20, -24, -12, -14, -18][f];
      p.hBy = [-12, -14, 6, 12, 16][f];
      p.rot = [0, -0.15, -0.6, -1.3, -1.52][f];
      p.slide = [0, 4, 14, 34, 40][f];
      p.drop = [0, -4, -22, -26, -22][f];
      p.flut = [1, 1, 0.6, 0.2, 0][f];
      p.glow = [0.8, 0.5, 0.2, 0, 0][f];
      break;
    default:
      break;
  }
  return p;
}

// ───────────────────────────── 흑혈도 painter ─────────────────────────────

function spikes(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, n: number, len: number, side: number): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  const nx = (-dy / l) * side;
  const ny = (dx / l) * side;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const cx = a.x + dx * t;
    const cy = a.y + dy * t;
    poly(
      ctx,
      [
        pt(cx - (dx / l) * 1.6, cy - (dy / l) * 1.6),
        pt(cx + nx * len, cy + ny * len),
        pt(cx + (dx / l) * 1.6, cy + (dy / l) * 1.6),
      ],
      INK
    );
  }
}

const paintGuard: Painter = (ctx, r, p, fx) => {
  const fl = p.flut;
  if (fx) {
    if (p.smear > 0) {
      smearArc(ctx, r.shF.x, r.shF.y, 58, p.wA - 2.1, p.wA + 0.12, 16, 'rgba(176,22,26,1)', 0.6 * p.smear);
      smearArc(ctx, r.shF.x, r.shF.y, 54, p.wA - 1.6, p.wA, 7, 'rgba(20,17,16,1)', 0.55 * p.smear);
      splatter(ctx, r.handF.x + 10, r.handF.y, 40, 26, 10, 300 + p.f, `rgba(170,22,26,${0.6 * p.smear})`, 2.4);
    }
    if (p.clip === 'ROAR' && p.glow > 0.5) {
      glowDot(ctx, r.chest.x, r.chest.y, 46 * p.glow, '200,25,30', 0.32 * p.glow);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + p.f;
        const r0 = 22;
        const r1 = 42 + hash(i + p.f) * 14;
        taper(
          ctx,
          r.chest.x + Math.cos(a) * r0,
          r.chest.y + Math.sin(a) * r0,
          r.chest.x + Math.cos(a + 0.2) * (r0 + r1) * 0.5,
          r.chest.y + Math.sin(a + 0.2) * (r0 + r1) * 0.5,
          r.chest.x + Math.cos(a + 0.35) * r1,
          r.chest.y + Math.sin(a + 0.35) * r1,
          3.5,
          `rgba(160,20,24,${0.55 * Math.min(1, p.glow)})`
        );
      }
    }
    if (p.clip !== 'DEATH' || p.f === 0) {
      const e = at(r, r.head, 0.5, 5);
      glowDot(ctx, e.x, e.y, 3.2 + p.glow * 2, '240,45,40', 0.9);
    }
    return;
  }
  // black sash tails & topknot ribbon streaming behind
  const sash = at(r, r.hip, 4, -13);
  taper(ctx, sash.x, sash.y, sash.x - 10 - fl * 3, sash.y + 14, sash.x - 16 - fl * 6, sash.y + 34, 7, INK);
  taper(ctx, sash.x, sash.y, sash.x - 4 - fl * 2, sash.y + 16, sash.x - 8 - fl * 4, sash.y + 38, 5, INK2);
  const knot = at(r, r.head, 8, -4);
  for (let i = 0; i < 3; i++) {
    taper(ctx, knot.x, knot.y, knot.x - 10 - i * 3, knot.y - 2 + i * 3 + fl * 2, knot.x - 20 - i * 5, knot.y + 4 + i * 5 + fl * 4, 3.4 - i * 0.6, INK);
  }
  // back arm: armored sleeve, spiked vambrace, fist
  arm(ctx, r.shB, r.elB, r.handB, 12, 10.5, INK3);
  bone(ctx, r.elB, r.handB, 9.5, 8.5, IRON);
  spikes(ctx, r.elB, r.handB, 3, 3.2, -1);
  dot(ctx, r.handB.x, r.handB.y, 5, SKIN_D);
  // back leg: baggy trousers, strapped boot
  leg(ctx, r.hipB, r.kneeB, r.footB, 15, 12, INK2);
  wraps(ctx, at(r, r.kneeB, -4, 0), r.footB, 5, 3, CLOTH);
  blob(ctx, [pt(r.footB.x - 5, r.footB.y - 6), pt(r.footB.x + 4, r.footB.y - 6), pt(r.footB.x + 11, r.footB.y - 2), pt(r.footB.x + 11, r.footB.y + 1.5), pt(r.footB.x - 6, r.footB.y + 1.5)], INK);
  // tattered black coat skirt behind the lamellar
  rag(ctx, at(r, r.hip, 6, -15), at(r, r.hip, 6, 13), 36, -4 - fl * 4, 8, 400 + p.f, INK2);
  // lamellar skirt (scale rows)
  const skB = at(r, r.hip, 5, -14);
  const skF = at(r, r.hip, 5, 13);
  poly(ctx, [skB, skF, at(r, r.hip, -17, 15), at(r, r.hip, -19, -15)], IRON);
  for (let row = 0; row < 4; row++) {
    for (let c = 0; c < 7; c++) {
      const o = at(r, r.hip, 1.5 - row * 5, -12.5 + c * 4.1 + (row % 2) * 1.5);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 2.1, 0, Math.PI);
      ctx.stroke();
    }
  }
  // front leg
  leg(ctx, r.hipF, r.kneeF, r.footF, 15.5, 12.5, INK3);
  wraps(ctx, at(r, r.kneeF, -4, 0), r.footF, 5.2, 3, CLOTH);
  dot(ctx, r.kneeF.x, r.kneeF.y, 5.5, IRON);
  blob(ctx, [pt(r.footF.x - 5, r.footF.y - 6), pt(r.footF.x + 4, r.footF.y - 6), pt(r.footF.x + 12, r.footF.y - 2), pt(r.footF.x + 12, r.footF.y + 1.5), pt(r.footF.x - 6, r.footF.y + 1.5)], INK2);
  // massive torso: black robe crossed over the chest
  blob(
    ctx,
    [at(r, r.chest, 4, -15), at(r, r.chest, 5, 13), at(r, r.chest, -12, 16), at(r, r.hip, 6, 14), at(r, r.hip, 2, -14), at(r, r.chest, -14, -16)],
    INK3
  );
  line(ctx, at(r, r.chest, 3, -8), at(r, r.hip, 8, 10), 2.4, INK);
  line(ctx, at(r, r.chest, 3, 6), at(r, r.chest, -10, 12), 1.6, CLOTH);
  // studded belt
  bone(ctx, at(r, r.hip, 6, -15), at(r, r.hip, 6, 14.5), 7.5, 7.5, IRON);
  for (let i = 0; i < 6; i++) {
    const o = at(r, r.hip, 6, -12 + i * 5);
    dot(ctx, o.x, o.y, 1.2, STEEL);
  }
  const buckle = at(r, r.hip, 6, 10);
  dot(ctx, buckle.x, buckle.y, 3.6, IRON_L);
  // neck hood
  blob(ctx, [at(r, r.chest, -2, -8), at(r, r.chest, 6, -6), at(r, r.chest, 7, 7), at(r, r.chest, -2, 8)], INK2);
  // head: heavy jaw, black headband, topknot, scowl
  ctx.save();
  ctx.translate(r.head.x, r.head.y);
  ctx.rotate(p.lean + p.tilt);
  blob(ctx, [pt(-8, -7), pt(2, -10), pt(8.5, -5), pt(9.5, 3), pt(6, 8.5), pt(-2, 9.5), pt(-8.5, 4)], SKIN);
  poly(ctx, [pt(-1, 3), pt(9.5, 2), pt(7, 9), pt(-1, 9.5)], SKIN_D);
  bone(ctx, pt(-9, -5.5), pt(9.5, -4.5), 4, 4, INK);
  dot(ctx, -2, -11.5, 3.6, INK);
  line(ctx, pt(2.5, -2), pt(8.5, -0.6), 1.8, INK);
  line(ctx, pt(5, 6), pt(9, 5.5), 1.2, INK);
  ctx.restore();
  // front pauldron: spiked plate with engraved cloud swirl
  const pc = at(r, r.shF, 2, -1);
  blob(ctx, [at(r, pc, 6, -10), at(r, pc, 8, 6), at(r, pc, -4, 12), at(r, pc, -11, 6), at(r, pc, -9, -9)], IRON);
  ctx.strokeStyle = IRON_L;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = i * 0.55;
    const rr = 1 + i * 0.45;
    const q = at(r, pc, -1 + Math.sin(a) * rr, Math.cos(a) * rr);
    if (i === 0) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
  }
  ctx.stroke();
  spikes(ctx, at(r, pc, 6, -9), at(r, pc, 8, 6), 3, 5, -1);
  // 흑혈도: huge crimson cleaver behind the front fist (planted blade sinks into the ground)
  ctx.save();
  if (p.clip === 'DEATH' && p.f < 3) {
    ctx.beginPath();
    ctx.rect(-400, -400, 800, 402);
    ctx.clip();
  }
  greatSaber(ctx, r.handF, p.wA);
  ctx.restore();
  // front arm
  arm(ctx, r.shF, r.elF, r.handF, 12.5, 11, INK3);
  bone(ctx, r.elF, r.handF, 10, 9, IRON);
  spikes(ctx, r.elF, r.handF, 3, 3.4, 1);
  dot(ctx, r.handF.x, r.handF.y, 5.2, SKIN);
};

/** 흑혈도 — broad crimson cleaver: serrated spine, swelling belly, clipped tip, wrapped grip. */
function greatSaber(ctx: CanvasRenderingContext2D, hand: Pt, angle: number): void {
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(angle);
  // grip & guard
  bone(ctx, pt(-13, 0), pt(-1, 0), 4.6, 4.6, INK);
  wraps(ctx, pt(-12, 0), pt(-2, 0), 2.6, 4, BLOOD_M);
  dot(ctx, -14, 0, 3, IRON);
  blob(ctx, [pt(0, -7.5), pt(3.5, -7), pt(3.5, 7), pt(0, 7.5)], IRON);
  // blade body (spine = -y side, edge = +y side)
  const L = 54;
  const pts: Pt[] = [pt(3, -4.5)];
  const teeth = 7;
  for (let i = 1; i <= teeth; i++) {
    const x = 3 + ((L - 10) * i) / teeth;
    const y = -4.5 - i * 0.55;
    pts.push(pt(x - 3.2, y - 2.6), pt(x, y));
  }
  pts.push(pt(L - 2, -9), pt(L + 2, -3), pt(L - 3, 8.5));
  pts.push(pt(L * 0.62, 11), pt(L * 0.3, 9.5), pt(8, 7), pt(3, 5));
  poly(ctx, pts, BLOOD);
  // darker spine band, blood-groove, bright edge
  poly(ctx, [pt(4, -3.5), pt(L - 4, -8.5), pt(L - 6, -4), pt(5, -0.5)], BLOOD_D);
  line(ctx, pt(8, 1.5), pt(L * 0.72, -1.5), 1.4, INK2);
  ctx.strokeStyle = BLOOD_B;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(6, 6.2);
  ctx.quadraticCurveTo(L * 0.45, 11, L - 3.5, 7.4);
  ctx.stroke();
  splatter(ctx, L * 0.5, 2, L * 0.7, 10, 9, 77, 'rgba(40,6,8,0.55)', 1.6);
  ctx.restore();
}

// ───────────────────────────── 천마혈존 painter ─────────────────────────────

/** Wide torn sleeve hanging from shoulder to wrist, flaring and blown back by `wind`. */
function sleeve(
  ctx: CanvasRenderingContext2D,
  sh: Pt,
  el: Pt,
  hand: Pt,
  wind: number,
  seed: number,
  base: string,
  lining: string
): void {
  const dx = hand.x - el.x;
  const dy = hand.y - el.y;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  const cuff = 14;
  // the drape hangs below the arm (screen-down side of the forearm)
  const side = ny >= 0 ? 1 : -1;
  const hang0 = pt(el.x + nx * side * 8, el.y + ny * side * 8 + 12);
  const hang1 = pt(hand.x + nx * side * cuff - wind * 6, hand.y + ny * side * cuff + 18);
  const pts: Pt[] = [pt(sh.x - 4, sh.y - 4), pt(sh.x + 5, sh.y - 3), pt(el.x - nx * side * 5, el.y - ny * side * 5), pt(hand.x - nx * side * 5, hand.y - ny * side * 5)];
  const teeth = 6;
  for (let i = 0; i <= teeth; i++) {
    const t = i / teeth;
    const jag = (hash(seed + i) * 0.6 + (i % 2) * 0.5) * 7;
    pts.push(pt(lerp(hang1.x, hang0.x, t) - wind * 3 * (1 - t), lerp(hang1.y, hang0.y, t) + jag * (1 - t * 0.5)));
  }
  pts.push(pt(sh.x - 8, sh.y + 10));
  poly(ctx, pts, base);
  poly(ctx, [pt(hand.x - nx * side * 4, hand.y - ny * side * 4), pt(hand.x + nx * side * cuff * 0.7, hand.y + ny * side * cuff * 0.7 + 6), hang1], lining);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(hand.x - nx * side * 5, hand.y - ny * side * 5);
  ctx.lineTo(hang1.x, hang1.y);
  ctx.stroke();
}

const paintLord: Painter = (ctx, r, p, fx) => {
  const fl = p.flut;
  const dead = p.clip === 'DEATH';
  const roar = p.clip === 'ROAR' ? p.glow : 0;
  if (fx) {
    const g = p.glow;
    if (g > 0.4) {
      glowDot(ctx, r.handF.x, r.handF.y, 8 + g * 9, '230,40,45', 0.45 * g);
      glowDot(ctx, r.handB.x, r.handB.y, 7 + g * 8, '230,40,45', 0.4 * g);
    }
    if (p.smear > 0) {
      for (let i = 0; i < 7; i++) {
        const a = -0.6 + i * 0.2;
        const o = r.handF;
        taper(ctx, o.x, o.y, o.x + Math.cos(a) * 16, o.y + Math.sin(a) * 16, o.x + Math.cos(a) * (34 + i * 2), o.y + Math.sin(a) * (34 + i * 2), 3.2, `rgba(205,30,40,${0.55 * p.smear})`);
      }
      splatter(ctx, r.chest.x + 30, r.chest.y, 50, 50, 12, 500 + p.f, `rgba(190,25,35,${0.55 * p.smear})`, 2.4);
    }
    if (roar > 0.5) {
      glowDot(ctx, r.chest.x, r.chest.y - 6, 36 * roar, '170,20,30', 0.3 * roar);
    }
    if (dead && p.f >= 2) {
      // body dissolving into ink mist
      splatter(ctx, r.chest.x, r.chest.y, 70, 40, 22, 600 + p.f, 'rgba(30,22,22,0.55)', 2.6);
      splatter(ctx, r.chest.x, r.chest.y - 10, 60, 30, 12, 700 + p.f, 'rgba(150,20,28,0.5)', 2.2);
    }
    if (!dead || p.f === 0) {
      const e = at(r, r.head, 0.5, 4.5);
      glowDot(ctx, e.x, e.y, 3.4 + roar * 2, '255,50,55', 0.95);
    }
    return;
  }
  // wild black hair streaming back (flares up in the roar)
  const hc = at(r, r.head, 3, -3);
  for (let i = 0; i < 11; i++) {
    const spread = (i - 5) / 5;
    const len = 26 + hash(i + 3) * 18;
    const up = -10 * roar;
    const ex = hc.x - len * (0.8 - roar * 0.2) - fl * 4;
    const ey = hc.y + spread * 18 + 8 + up * (1 - Math.abs(spread)) + fl * spread * 4;
    taper(ctx, hc.x + spread * 2, hc.y + spread * 3, (hc.x + ex) * 0.5 + 2, (hc.y + ey) * 0.5 - 6 + i % 3, ex, ey, 4.2 - Math.abs(spread) * 1.5, i % 2 ? INK : INK2);
  }
  // trailing robe tails
  const tb = at(r, r.hip, 6, -10);
  taper(ctx, tb.x, tb.y, tb.x - 16 - fl * 5, tb.y + 22, tb.x - 30 - fl * 9, tb.y + 48, 12, BLOOD_D);
  taper(ctx, tb.x, tb.y + 4, tb.x - 10 - fl * 4, tb.y + 26, tb.x - 22 - fl * 7, tb.y + 52, 8, INK);
  // back sleeve
  sleeve(ctx, r.shB, r.elB, r.handB, -fl, 800 + p.f, INK2, BLOOD_D);
  dot(ctx, r.handB.x, r.handB.y, 3.4, PALE_D);
  // legs (visible below the robe only at the shins) + black boots
  leg(ctx, r.hipB, r.kneeB, r.footB, 11, 9, INK2);
  leg(ctx, r.hipF, r.kneeF, r.footF, 11, 9, INK3);
  bone(ctx, pt(r.footB.x - 1, r.footB.y - 5), pt(r.footB.x + 3, r.footB.y + 1), 6, 4, INK);
  bone(ctx, pt(r.footF.x - 1, r.footF.y - 5), pt(r.footF.x + 3, r.footF.y + 1), 6, 4, INK);
  // long robe: crimson body with black front panel, gold embroidery, torn hem
  const hemY = Math.max(r.kneeF.y, r.kneeB.y) + 12;
  const hemL = Math.min(r.kneeB.x, r.kneeF.x) - 16 - fl * 4;
  const hemR = Math.max(r.kneeB.x, r.kneeF.x) + 12;
  const robe: Pt[] = [at(r, r.chest, 2, -14), at(r, r.chest, 2, 12)];
  const teeth = 9;
  for (let i = 0; i <= teeth; i++) {
    const t = i / teeth;
    robe.push(pt(lerp(hemR, hemL, t), hemY + (i % 2 ? -5 : 2) + hash(900 + i) * 4 + fl * 3 * t));
  }
  poly(ctx, robe, BLOOD);
  const panelTop = at(r, r.chest, -2, 6);
  poly(ctx, [panelTop, at(r, r.chest, -2, 12), pt(hemR - 1, hemY - 2), pt(hemR - 12, hemY + 1), pt(r.hip.x + 2, r.hip.y + 4)], INK2);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(panelTop.x, panelTop.y);
  ctx.quadraticCurveTo(r.hip.x + 6, r.hip.y, hemR - 12, hemY);
  ctx.stroke();
  // embroidered cloud swirls along the hem
  ctx.strokeStyle = GOLD_D;
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const cx = lerp(hemL + 10, hemR - 8, (i + 0.5) / 4);
    const cy = hemY - 9 - (i % 2) * 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0.3, TAU * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 4, cy + 1, 1.8, 3.4, TAU);
    ctx.stroke();
  }
  // sash
  bone(ctx, at(r, r.hip, 8, -14), at(r, r.hip, 8, 13), 6, 6, INK);
  line(ctx, at(r, r.hip, 9.8, -13), at(r, r.hip, 9.8, 12), 1.1, GOLD);
  // chest & crossed lapels
  blob(ctx, [at(r, r.chest, 3, -12), at(r, r.chest, 4, 10), at(r, r.hip, 10, 12), at(r, r.hip, 10, -13)], BLOOD_M);
  poly(ctx, [at(r, r.chest, 2, 0), at(r, r.chest, 3, 9), at(r, r.hip, 12, 4)], INK2);
  line(ctx, at(r, r.chest, 2, 9), at(r, r.hip, 12, 3), 1.4, GOLD);
  // high gold-trimmed collar behind the head
  poly(ctx, [at(r, r.chest, 2, -10), at(r, r.chest, 16, -12), at(r, r.chest, 14, -2), at(r, r.chest, 3, -2)], BLOOD_D);
  line(ctx, at(r, r.chest, 16, -12), at(r, r.chest, 14, -2), 1.6, GOLD);
  // pale face framed by hair
  ctx.save();
  ctx.translate(r.head.x, r.head.y);
  ctx.rotate(p.lean + p.tilt);
  blob(ctx, [pt(-6, -8), pt(3, -9), pt(7.5, -3), pt(7.5, 4), pt(4, 9), pt(-3, 8.5), pt(-6.5, 2)], dead && p.f >= 3 ? PALE_D : PALE);
  line(ctx, pt(2.5, -1.2), pt(7.2, -0.6), 1.3, INK);
  line(ctx, pt(4.5, 5.5), pt(7.4, 5.2), 1, BLOOD);
  taper(ctx, -5, -8, 2, -12, 8, -6, 4, INK);
  taper(ctx, -6, -6, -7, 4, -4, 11, 3.6, INK);
  ctx.restore();
  // front sleeve over everything
  sleeve(ctx, r.shF, r.elF, r.handF, -fl, 850 + p.f, BLOOD, INK);
  // clawed pale hand
  dot(ctx, r.handF.x, r.handF.y, 3.6, PALE);
  for (let i = -1; i <= 1; i++) line(ctx, r.handF, pt(r.handF.x + 4 + Math.abs(i), r.handF.y + i * 2.4 + 1), 1, PALE_D);
};

// ───────────────────────────── Sheet building ─────────────────────────────

const GUARD_CLIP_ORDER: readonly BossClip[] = ['IDLE', 'WALK', 'WINDUP', 'STRIKE', 'RECOVER', 'STUN', 'ROAR', 'DEATH'];

export interface BossSheet {
  canvas: HTMLCanvasElement;
  anchors: BossAnchors;
}

/** Paints every frame of one boss into a cols×rows sheet and records the fx anchor points. */
export function buildBossSheet(spec: BossSheetSpec, isLord: boolean): BossSheet {
  const { cellW, cellH, footX, footY, scale, cols, frameCount } = spec;
  const rows = Math.ceil(frameCount / cols);
  const sheet = document.createElement('canvas');
  sheet.width = cellW * cols;
  sheet.height = cellH * rows;
  const ctx = sheet.getContext('2d')!;
  const mk = (): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = cellW;
    c.height = cellH;
    return c;
  };
  const cell = mk();
  const cctx = cell.getContext('2d')!;
  const scratch = mk();
  const sil = mk();
  const anchors: BossAnchors = {
    handFX: new Float32Array(frameCount),
    handFY: new Float32Array(frameCount),
    handBX: new Float32Array(frameCount),
    handBY: new Float32Array(frameCount),
    tipX: new Float32Array(frameCount),
    tipY: new Float32Array(frameCount),
  };
  const painter = isLord ? paintLord : paintGuard;
  const build = isLord ? LORD_BUILD : GUARD_BUILD;

  for (const clip of GUARD_CLIP_ORDER) {
    const { start, count } = spec.clips[clip];
    for (let f = 0; f < count; f++) {
      const idx = start + f;
      const pose = isLord ? lordPose(clip, f) : guardPose(clip, f);
      const rig = solve(pose, build);
      cctx.clearRect(0, 0, cellW, cellH);

      if (clip === 'DEATH' && f >= 2) {
        // blood & ink soaking the ground under the fallen body
        const grow = (f - 1) / (count - 2);
        const cx = footX + (pose.slide + (isLord ? -40 : 48)) * scale;
        cctx.save();
        cctx.translate(cx, footY - 3);
        cctx.scale(1, 0.36);
        glowDot(cctx, 0, 0, (40 + grow * 50) * scale * 0.6, '26,22,20', 0.6);
        glowDot(cctx, 10, 6, (24 + grow * 36) * scale * 0.6, '150,22,26', 0.55);
        cctx.restore();
        splatter(cctx, cx, footY - 3, 150 * grow + 30, 30 * grow + 8, 18, 1000 + idx, 'rgba(30,24,22,0.7)', 3);
      }

      compositeFigure(cctx, scratch, sil, painter, rig, pose, footX, footY, scale, (isLord ? 7000 : 5000) + idx * 13, 1.8);
      ctx.drawImage(cell, (idx % cols) * cellW, Math.floor(idx / cols) * cellH);

      // fx anchors in cell px relative to the feet (rotation/slide/drop applied like the painter)
      const cs = Math.cos(pose.rot);
      const sn = Math.sin(pose.rot);
      const tf = (q: Pt, ox: Float32Array, oy: Float32Array): void => {
        ox[idx] = (q.x * cs - q.y * sn + pose.slide) * scale;
        oy[idx] = (q.x * sn + q.y * cs + pose.drop) * scale;
      };
      tf(rig.handF, anchors.handFX, anchors.handFY);
      tf(rig.handB, anchors.handBX, anchors.handBY);
      tf(isLord ? rig.chest : tipOf(rig, pose), anchors.tipX, anchors.tipY);
    }
  }
  return { canvas: sheet, anchors };
}

function tipOf(r: Rig, p: Pose): Pt {
  return pt(r.handF.x + Math.cos(p.wA) * 50, r.handF.y + Math.sin(p.wA) * 50);
}
