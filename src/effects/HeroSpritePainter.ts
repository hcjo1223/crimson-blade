/**
 * Init-only painter for the hero, 무명협객 (docs/concept/hero-nameless-swordsman.jpg), built on the
 * same skeleton rig, IK limbs and ink brushes as the enemies and bosses (EnemySpritePainter).
 *
 * Coordinates: origin = between the feet on the ground, facing +x, y grows down.
 */
import {
  INK,
  Painter,
  Pose,
  Pt,
  at,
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
  taper,
  wraps,
} from './EnemySpritePainter';

export type HeroClip = 'IDLE' | 'WALK' | 'DASH' | 'ATK0' | 'ATK1' | 'ATK2' | 'SKILL' | 'HURT';

const ORDER: readonly HeroClip[] = ['IDLE', 'WALK', 'DASH', 'ATK0', 'ATK1', 'ATK2', 'SKILL', 'HURT'];
const COUNTS: Readonly<Record<HeroClip, number>> = {
  IDLE: 6,
  WALK: 8,
  DASH: 4,
  ATK0: 4,
  ATK1: 4,
  ATK2: 4,
  SKILL: 4,
  HURT: 2,
};

export const HERO_CLIPS: Readonly<Record<HeroClip, { start: number; count: number }>> = (() => {
  const out = {} as Record<HeroClip, { start: number; count: number }>;
  let n = 0;
  for (const c of ORDER) {
    out[c] = { start: n, count: COUNTS[c] };
    n += COUNTS[c];
  }
  return out;
})();

export const HERO_SHEET = {
  cellW: 170,
  cellH: 150,
  footX: 70,
  footY: 132,
  cols: 9,
  frameCount: ORDER.reduce((s, c) => s + COUNTS[c], 0),
};

// ───────────────────────────── Palette ─────────────────────────────

const INK2 = '#221d1b';
const ROBE = '#2b2624';
const ROBE_L = '#3d3633';
const PANTS = '#36302d';
const BANDAGE = '#b9b0a2';
const BANDAGE_D = '#857d71';
const SKIN = '#b48b6a';
const SKIN_D = '#87634a';
const SASH = '#a3191c';
const SASH_D = '#6e1215';
const HAT = '#1d1918';
const HAT_L = '#3a3330';
const STEEL = '#b9b6ae';
const STEEL_D = '#6f6c66';
const GUARD = '#5b4a2c';

const BUILD = { thigh: 21, shin: 21, torso: 28, upperArm: 15, foreArm: 15, headR: 7.5 };
const LEG = BUILD.thigh + BUILD.shin;
const TAU = Math.PI * 2;
const SWORD_LEN = 40;

function newPose(clip: HeroClip, f: number): Pose {
  const count = COUNTS[clip];
  return {
    clip,
    f,
    k: count <= 1 ? 1 : f / (count - 1),
    hipX: 0,
    hipY: -LEG * 0.92,
    lean: 0.1,
    tilt: 0,
    fFx: 9,
    fFy: 0,
    fBx: -9,
    fBy: 0,
    hFx: 10,
    hFy: 16,
    hBx: -3,
    hBy: 25,
    wA: 0.95,
    wB: 0, // smear start angle for swings
    flut: 0,
    glow: 0,
    smear: 0,
    rot: 0,
    slide: 0,
    drop: 0,
  };
}

function heroPose(clip: HeroClip, f: number): Pose {
  const p = newPose(clip, f);
  switch (clip) {
    case 'IDLE': {
      const b = Math.sin((f / 6) * TAU);
      p.hipY = -LEG * 0.92 + b * 0.7;
      p.lean = 0.1 + b * 0.012;
      p.hFy = 16 + b * 0.6;
      p.hBy = 25 + b * 0.5;
      p.flut = b;
      break;
    }
    case 'WALK': {
      const ph = (f / 8) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      p.fFx = 10 * c;
      p.fFy = -Math.max(0, -s) * 7;
      p.fBx = -10 * c;
      p.fBy = -Math.max(0, s) * 7;
      p.hipY = -LEG * 0.95 + 2.5 * Math.abs(c) - 1.25;
      p.lean = 0.16;
      p.hFx = 12 - 3 * c;
      p.hFy = 17;
      p.hBx = -2 + 6 * c;
      p.hBy = 24;
      p.wA = 1.0 - 0.06 * c;
      p.flut = s;
      break;
    }
    case 'DASH':
      p.hipX = [0, 6, 6, 3][f];
      p.hipY = -LEG * [0.75, 0.72, 0.74, 0.8][f];
      p.lean = [0.55, 1.0, 0.9, 0.25][f];
      p.tilt = [-0.2, -0.6, -0.5, -0.1][f];
      p.fFx = [10, 24, 20, 18][f];
      p.fFy = [0, -4, -2, 0][f];
      p.fBx = [-12, -26, -22, -12][f];
      p.fBy = [0, -6, -10, 0][f];
      p.hFx = [6, 4, 4, 8][f];
      p.hFy = [16, 14, 14, 18][f];
      p.hBx = [-8, -16, -16, -6][f];
      p.hBy = [12, 4, 6, 14][f];
      p.wA = [2.6, 2.9, 2.85, 2.4][f];
      p.flut = [-0.5, -1, -1, 0.6][f];
      p.smear = [0, 1, 0.6, 0][f];
      break;
    case 'ATK0': // rising diagonal cut
      p.hipX = [0, 4, 4, 2][f];
      p.hipY = -LEG * [0.86, 0.84, 0.88, 0.9][f];
      p.lean = [0.25, 0.35, 0.15, 0.1][f];
      p.fFx = [12, 16, 16, 13][f];
      p.fBx = [-10, -11, -11, -10][f];
      p.hFx = [-4, 18, 14, 10][f];
      p.hFy = [18, 2, -18, -6][f];
      p.hBx = [6, -8, -10, -6][f];
      p.hBy = [10, 12, 8, 16][f];
      p.wA = [2.5, 0.1, -1.1, -0.5][f];
      p.wB = [2.5, 2.5, 0.1, -0.5][f];
      p.smear = [0, 1, 0.55, 0][f];
      p.flut = [0.3, -0.8, -1, -0.4][f];
      break;
    case 'ATK1': // descending diagonal cut
      p.hipX = [0, 4, 6, 3][f];
      p.hipY = -LEG * [0.9, 0.85, 0.8, 0.86][f];
      p.lean = [-0.1, 0.35, 0.45, 0.25][f];
      p.tilt = [0.05, -0.1, -0.1, 0][f];
      p.fFx = [11, 16, 18, 14][f];
      p.fBx = [-10, -11, -12, -10][f];
      p.hFx = [-2, 20, 16, 12][f];
      p.hFy = [-26, -6, 14, 10][f];
      p.hBx = [8, -8, -10, -6][f];
      p.hBy = [6, 10, 10, 16][f];
      p.wA = [-2.3, -0.3, 0.9, 0.6][f];
      p.wB = [-2.3, -2.3, -0.3, 0.6][f];
      p.smear = [0, 1, 0.55, 0][f];
      p.flut = [0.4, -0.8, -1, -0.4][f];
      break;
    case 'ATK2': // horizontal lunge thrust
      p.hipX = [-2, 8, 9, 4][f];
      p.hipY = -LEG * [0.88, 0.8, 0.8, 0.86][f];
      p.lean = [-0.05, 0.5, 0.55, 0.25][f];
      p.tilt = [0, -0.25, -0.3, -0.1][f];
      p.fFx = [10, 22, 22, 16][f];
      p.fBx = [-14, -14, -14, -12][f];
      p.hFx = [-8, 26, 27, 14][f];
      p.hFy = [0, -2, 0, 6][f];
      p.hBx = [8, -16, -18, -8][f];
      p.hBy = [4, 0, 2, 12][f];
      p.wA = [3.0, 0.05, 0.0, 0.3][f];
      p.wB = [3.0, 1.2, 0.0, 0.3][f];
      p.smear = [0, 1, 0.6, 0][f];
      p.flut = [0.3, -1, -1, -0.3][f];
      break;
    case 'SKILL':
      p.hipY = -LEG * [0.88, 0.9, 0.84, 0.9][f];
      p.lean = [0.05, -0.05, 0.25, 0.12][f];
      p.tilt = [0, -0.15, -0.05, 0][f];
      p.fFx = [10, 10, 16, 12][f];
      p.fBx = [-10, -10, -11, -10][f];
      p.hFx = [6, 4, -6, 8][f];
      p.hFy = [20, -26, -16, 14][f];
      p.hBx = [10, 12, 26, 16][f];
      p.hBy = [4, 2, -2, 8][f];
      p.wA = [1.2, -1.57, -2.4, 0.9][f];
      p.glow = [0.5, 1, 1.4, 0.4][f];
      p.smear = [0, 0, 1, 0][f];
      p.flut = [0, -0.5, -1, 0.3][f];
      break;
    case 'HURT': {
      const a = f === 0 ? 1 : 0.55;
      p.hipX = -3 * a;
      p.hipY = -LEG * 0.88;
      p.lean = -0.4 * a;
      p.tilt = -0.4 * a;
      p.fFx = 10;
      p.fBx = -10;
      p.hFx = 10 * a;
      p.hFy = 6;
      p.hBx = -12 * a;
      p.hBy = 2;
      p.wA = 1.6;
      p.flut = 1;
      break;
    }
  }
  return p;
}

// ───────────────────────────── Painter ─────────────────────────────

/** Straight double-edged jian with ridge, gilt guard and a crimson tassel at the pommel. */
function jian(ctx: CanvasRenderingContext2D, hand: Pt, angle: number, flut: number): void {
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(angle);
  taper(ctx, -8, 0, -11 - flut, 4, -14 - flut * 2, 10, 2.6, SASH);
  bone(ctx, pt(-8, 0), pt(2, 0), 3.2, 3, INK);
  dot(ctx, -8.5, 0, 2, GUARD);
  poly(ctx, [pt(2, -4.6), pt(4.4, -3.2), pt(4.4, 3.2), pt(2, 4.6)], GUARD);
  poly(ctx, [pt(4.5, -1.8), pt(SWORD_LEN - 4, -1.4), pt(SWORD_LEN + 1, 0), pt(SWORD_LEN - 4, 1.4), pt(4.5, 1.8)], STEEL);
  line(ctx, pt(5, 0), pt(SWORD_LEN - 3, 0), 0.8, STEEL_D);
  line(ctx, pt(18, -1.5), pt(30, -1.3), 0.6, '#f4efe4');
  ctx.restore();
}

const paintHero: Painter = (ctx, r, p, fx) => {
  const fl = p.flut;
  if (fx) {
    // crimson blood-qi haze along the blade, with two thin curls
    const ca = Math.cos(p.wA);
    const sa = Math.sin(p.wA);
    for (let i = 0; i < 3; i++) {
      const t = 14 + i * 11;
      glowDot(ctx, r.handF.x + ca * t, r.handF.y + sa * t, 7, '190,30,34', 0.16);
    }
    for (let i = 0; i < 2; i++) {
      const t = 20 + i * 14;
      const bx = r.handF.x + ca * t;
      const by = r.handF.y + sa * t;
      const rise = 10 + hash(i + p.f * 3) * 6;
      taper(ctx, bx, by, bx - 6 - fl * 3, by - rise * 0.5, bx - 2 - fl * 4, by - rise, 1.6, 'rgba(176,26,30,0.3)');
    }
    if (p.smear > 0 && p.clip !== 'DASH' && p.clip !== 'SKILL') {
      if (p.clip === 'ATK2') {
        const ex = r.handF.x + ca * (SWORD_LEN + 8);
        const ey = r.handF.y + sa * (SWORD_LEN + 8);
        taper(ctx, r.handF.x - 30, r.handF.y + 2, r.handF.x, r.handF.y, ex, ey, 7, `rgba(180,24,28,${0.55 * p.smear})`);
        taper(ctx, r.handF.x - 20, r.handF.y + 1, r.handF.x + 6, r.handF.y, ex - 4, ey, 2.4, `rgba(255,240,230,${0.8 * p.smear})`);
      } else {
        const rr = 46;
        smearArc(ctx, r.shF.x, r.shF.y, rr, p.wB, p.wA, 11, 'rgba(184,29,19,1)', 0.62 * p.smear);
        smearArc(ctx, r.shF.x, r.shF.y, rr - 3, lerp(p.wB, p.wA, 0.3), p.wA, 3.5, 'rgba(255,240,230,1)', 0.8 * p.smear);
      }
    }
    if (p.clip === 'DASH' && p.smear > 0) {
      for (let i = 0; i < 5; i++) {
        const y = r.hip.y - 20 + i * 8 + hash(i + p.f) * 3;
        const x0 = r.hip.x - 12 - hash(i * 5) * 8;
        taper(ctx, x0, y, x0 - 16, y, x0 - 36 - i * 3, y + 1, 3 - i * 0.3, `rgba(20,17,16,${0.5 * p.smear})`);
      }
    }
    if (p.glow > 0 && p.clip === 'SKILL') {
      glowDot(ctx, r.handB.x, r.handB.y, 8 + p.glow * 10, '220,40,30', 0.55 * Math.min(1, p.glow));
      dot(ctx, r.handB.x, r.handB.y, 2 + p.glow, `rgba(255,220,200,${Math.min(1, p.glow * 0.6)})`);
      if (p.smear > 0) {
        for (let i = 0; i < 6; i++) {
          const a = -0.7 + i * 0.28;
          const o = r.handB;
          taper(ctx, o.x, o.y, o.x + Math.cos(a) * 12, o.y + Math.sin(a) * 12, o.x + Math.cos(a) * (26 + i), o.y + Math.sin(a) * (26 + i), 2.8, 'rgba(210,40,30,0.55)');
        }
      }
    }
    return;
  }

  // long black hair streaming back from under the hat
  const hb = at(r, r.head, 1, -5);
  for (let i = 0; i < 6; i++) {
    const len = 14 + hash(i + 2) * 9;
    taper(ctx, hb.x, hb.y + i * 1.2, hb.x - len * 0.5, hb.y + 2 + i * 1.5 + fl * 2, hb.x - len, hb.y + 5 + i * 2.6 + fl * 3.5, 2.8, i % 2 ? INK : INK2);
  }
  // red sash tails, long and blown back
  const so = at(r, r.hip, 4, -9);
  taper(ctx, so.x, so.y, so.x - 12 - fl * 4, so.y + 6, so.x - 22 - fl * 8, so.y + 16 + fl * 2, 5, SASH_D);
  taper(ctx, so.x, so.y + 1, so.x - 8 - fl * 3, so.y + 10, so.x - 15 - fl * 6, so.y + 24, 4, SASH);
  // back panel of the long coat
  rag(ctx, at(r, r.chest, -2, -9), at(r, r.hip, 3, -2), 40, -6 - fl * 5, 6, 1100 + p.f, ROBE);
  // back arm: sleeve, bandaged forearm, hand
  bone(ctx, r.shB, r.elB, 8, 7, ROBE);
  bone(ctx, r.elB, r.handB, 6.2, 5.2, BANDAGE_D);
  wraps(ctx, r.elB, r.handB, 3.1, 3, INK2);
  dot(ctx, r.handB.x, r.handB.y, 3, SKIN_D);
  // back leg
  leg(ctx, r.hipB, r.kneeB, r.footB, 10, 8, PANTS);
  bone(ctx, at(r, r.kneeB, -3, 0), pt(r.footB.x, r.footB.y - 3), 7, 6, BANDAGE_D);
  wraps(ctx, at(r, r.kneeB, -3, 0), r.footB, 3.5, 3, INK2);
  bone(ctx, pt(r.footB.x - 2.5, r.footB.y - 1.5), pt(r.footB.x + 6, r.footB.y - 0.5), 4.5, 3.5, INK);
  // front leg
  leg(ctx, r.hipF, r.kneeF, r.footF, 10.5, 8.5, ROBE_L);
  bone(ctx, at(r, r.kneeF, -3, 0), pt(r.footF.x, r.footF.y - 3), 7.4, 6.2, BANDAGE);
  wraps(ctx, at(r, r.kneeF, -3, 0), r.footF, 3.7, 3, BANDAGE_D);
  bone(ctx, pt(r.footF.x - 2.5, r.footF.y - 1.5), pt(r.footF.x + 6.5, r.footF.y - 0.5), 4.8, 3.6, INK2);
  // front coat skirt, torn, split at the side
  rag(ctx, at(r, r.hip, 4, 0), at(r, r.hip, 4, 9), 24, -3 - fl * 3, 4, 1200 + p.f, ROBE);
  // torso: black robe with crossed collar
  ctx.fillStyle = ROBE;
  const torso: Pt[] = [at(r, r.chest, 2, -9), at(r, r.chest, 3, 8), at(r, r.hip, 6, 9.5), at(r, r.hip, 0, 9), at(r, r.hip, 0, -9.5), at(r, r.hip, 8, -10)];
  ctx.beginPath();
  ctx.moveTo(torso[0].x, torso[0].y);
  for (let i = 1; i < torso.length; i++) ctx.lineTo(torso[i].x, torso[i].y);
  ctx.closePath();
  ctx.fill();
  poly(ctx, [at(r, r.chest, 2, 1), at(r, r.chest, 2.5, 7), at(r, r.chest, -8, 4)], SKIN_D);
  line(ctx, at(r, r.chest, 2.5, 0), at(r, r.hip, 6, 7.5), 1.8, ROBE_L);
  line(ctx, at(r, r.chest, 1, -6), at(r, r.chest, -12, -2), 1.2, ROBE_L);
  // red sash band with front knot
  bone(ctx, at(r, r.hip, 4.5, -10), at(r, r.hip, 4.5, 9.5), 6, 6, SASH);
  line(ctx, at(r, r.hip, 3, -9), at(r, r.hip, 3, 9), 1, SASH_D);
  const knot = at(r, r.hip, 4, 7);
  dot(ctx, knot.x, knot.y, 2.6, SASH_D);
  taper(ctx, knot.x, knot.y, knot.x + 1 - fl, knot.y + 6, knot.x - 2 - fl * 2, knot.y + 12, 3, SASH);
  // head & tilted conical hat
  bone(ctx, at(r, r.chest, -1, 0.5), r.head, 4.6, 4.6, SKIN_D);
  dot(ctx, r.head.x, r.head.y + 0.5, 7, SKIN);
  ctx.save();
  ctx.translate(r.head.x, r.head.y);
  ctx.rotate(p.lean + p.tilt);
  taper(ctx, -4, -5, -8, 2, -8, 9, 5, INK);
  line(ctx, pt(2.2, -2.4), pt(6.6, -1.6), 1.1, INK);
  line(ctx, pt(3, -0.2), pt(6.8, 0.4), 1.4, INK);
  line(ctx, pt(4.5, 5.2), pt(6.6, 5), 1, SKIN_D);
  ctx.restore();
  ctx.save();
  ctx.translate(r.head.x, r.head.y - 3);
  ctx.rotate(p.lean + p.tilt + 0.14);
  poly(ctx, [pt(-19, 1), pt(19, -1), pt(16, 2.5), pt(-16, 3.8)], HAT);
  poly(ctx, [pt(-19, 1), pt(1, -12), pt(19, -1)], HAT_L);
  poly(ctx, [pt(1, -12), pt(19, -1), pt(5, 0)], HAT);
  for (let i = -3; i <= 3; i++) line(ctx, pt(1, -11), pt(i * 5.4, 0), 0.6, INK);
  ctx.restore();
  // sword behind the front fist, then the front arm
  jian(ctx, r.handF, p.wA, fl);
  bone(ctx, r.shF, r.elF, 8.5, 7.5, ROBE_L);
  bone(ctx, r.elF, r.handF, 6.6, 5.6, BANDAGE);
  wraps(ctx, r.elF, r.handF, 3.2, 3, BANDAGE_D);
  dot(ctx, r.handF.x, r.handF.y, 3.4, SKIN);
};

// ───────────────────────────── Sheet ─────────────────────────────

/** Paints all hero frames into one sheet (frame i at column i % cols, row i / cols). */
export function buildHeroSheet(): HTMLCanvasElement {
  const { cellW, cellH, footX, footY, cols, frameCount } = HERO_SHEET;
  const sheet = document.createElement('canvas');
  sheet.width = cellW * cols;
  sheet.height = cellH * Math.ceil(frameCount / cols);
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
  for (const clip of ORDER) {
    const { start, count } = HERO_CLIPS[clip];
    for (let f = 0; f < count; f++) {
      const idx = start + f;
      const pose = heroPose(clip, f);
      const rig = solve(pose, BUILD);
      cctx.clearRect(0, 0, cellW, cellH);
      compositeFigure(cctx, scratch, sil, paintHero, rig, pose, footX, footY, 1, 9000 + idx * 17, 1.4);
      ctx.drawImage(cell, (idx % cols) * cellW, Math.floor(idx / cols) * cellH);
    }
  }
  return sheet;
}
