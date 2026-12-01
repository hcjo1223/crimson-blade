/**
 * Init-only painter for the hero, 무명협객 (docs/concept/hero-nameless-swordsman.jpg), on the same
 * skeleton rig, IK limbs and ink brushes as the enemies and bosses (EnemySpritePainter) — but
 * painted in 2.5D from three viewing angles.
 *
 * The rig is posed in its side plane (x forward, y down) and every joint also gets a lateral
 * offset (+ = the hero's right / sword side). Each point is then projected through an oblique
 * top-down camera for one of three facings: 3/4 front (walking down-right), side (right) and
 * 3/4 back (walking up-right). Mirroring those gives the remaining directions, so the hero reads
 * as 8-directional. Body parts are layered by depth per view (hair and coat swing in front of the
 * torso when seen from behind; the blade passes behind the body in a sweep).
 *
 * Coordinates: origin = between the feet on the ground, y grows down.
 */
import {
  INK,
  Painter,
  Pose,
  Pt,
  Rig,
  at,
  bone,
  compositeFigure,
  dot,
  glowDot,
  hash,
  lerp,
  line,
  poly,
  pt,
  solve,
  taper,
  wraps,
} from './EnemySpritePainter';

export type HeroClip = 'IDLE' | 'WALK' | 'DASH' | 'ATK0' | 'ATK1' | 'ATK2' | 'SKILL' | 'HURT';
export type HeroView = 'FRONT' | 'SIDE' | 'BACK';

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

/** Frame layout inside one view block. */
export const HERO_CLIPS: Readonly<Record<HeroClip, { start: number; count: number }>> = (() => {
  const out = {} as Record<HeroClip, { start: number; count: number }>;
  let n = 0;
  for (const c of ORDER) {
    out[c] = { start: n, count: COUNTS[c] };
    n += COUNTS[c];
  }
  return out;
})();

export const HERO_VIEWS: readonly HeroView[] = ['FRONT', 'SIDE', 'BACK'];
const FRAMES_PER_VIEW = ORDER.reduce((s, c) => s + COUNTS[c], 0);

export const HERO_SHEET = {
  cellW: 180,
  cellH: 160,
  footX: 84,
  footY: 132,
  cols: 12,
  framesPerView: FRAMES_PER_VIEW,
  frameCount: FRAMES_PER_VIEW * 3,
};

// ───────────────────────────── Palette ─────────────────────────────

const INK2 = '#221d1b';
const ROBE = '#2b2624';
const ROBE_L = '#3d3633';
const ROBE_D = '#1f1b1a';
const PANTS = '#36302d';
const BANDAGE = '#b9b0a2';
const BANDAGE_D = '#857d71';
const SKIN = '#b48b6a';
const SKIN_D = '#87634a';
/** The hero owns the brightest crimson on screen (enemies use muted reds). */
const SASH = '#c41d21';
const SASH_D = '#8a1418';
/** Paper-coloured rim baked around every hero frame so he lifts off the crowd. */
const RIM = '#fbf3e2';
const HAT = '#1d1918';
const HAT_L = '#3a3330';
const STEEL = '#b9b6ae';
const GUARD = '#5b4a2c';

const BUILD = { thigh: 21, shin: 21, torso: 28, upperArm: 15, foreArm: 15, headR: 7.5 };
const LEG = BUILD.thigh + BUILD.shin;
const TAU = Math.PI * 2;
const SWORD_LEN = 44;
/** Vertical squash of ground-plane depth (oblique top-down camera). */
const K = 0.5;
const HIP_LAT = 4.5;
const SH_LAT = 9.5;

// ───────────────────────────── 2.5D camera ─────────────────────────────

interface View {
  name: HeroView;
  fx: number; // screen x of the forward axis
  fy: number; // ground depth of the forward axis (+ = toward the camera)
  rx: number; // screen x of the lateral (right-hand) axis
  ry: number; // ground depth of the lateral axis
}

function makeView(name: HeroView, yaw: number): View {
  return { name, fx: Math.cos(yaw), fy: Math.sin(yaw), rx: -Math.sin(yaw), ry: Math.cos(yaw) };
}

const VIEWS: Readonly<Record<HeroView, View>> = {
  FRONT: makeView('FRONT', Math.PI / 4),
  SIDE: makeView('SIDE', 0),
  BACK: makeView('BACK', -Math.PI / 4),
};

// ───────────────────────────── Poses ─────────────────────────────

/** Side-plane pose plus the hero's lateral / 3D extras. */
interface HeroPose extends Pose {
  hFl: number; // lateral offset of the sword hand from its shoulder
  hBl: number;
  wY: number; // blade yaw (+ = swung toward the right/near side)
  wY0: number; // smear start yaw
}

function newPose(clip: HeroClip, f: number): HeroPose {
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
    hFx: 13,
    hFy: 13,
    hBx: -3,
    hBy: 25,
    wA: 0.4,
    wB: 0, // smear start pitch
    flut: 0,
    glow: 0,
    smear: 0,
    rot: 0,
    slide: 0,
    drop: 0,
    hFl: 2,
    hBl: -1,
    wY: 0.15,
    wY0: 0,
  };
}

function heroPose(clip: HeroClip, f: number): HeroPose {
  const p = newPose(clip, f);
  switch (clip) {
    case 'IDLE': {
      const b = Math.sin((f / 6) * TAU);
      p.hipY = -LEG * 0.92 + b * 0.7;
      p.lean = 0.1 + b * 0.012;
      p.hFy = 13 + b * 0.6;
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
      p.hFx = 14 - 3 * c;
      p.hFy = 14;
      p.hBx = -2 + 6 * c;
      p.hBy = 24;
      p.wA = 0.45 - 0.05 * c;
      p.flut = s;
      break;
    }
    case 'DASH': // crouch → airborne lunge (a low hop) → glide → skid
      p.hipX = [0, 6, 6, 3][f];
      p.hipY = -LEG * [0.75, 0.72, 0.74, 0.8][f];
      p.drop = [0, -7, -5, 0][f];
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
      p.wY = [0.3, 0.2, 0.2, 0.3][f];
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
      p.hFl = [6, 1, -3, 0][f];
      p.hBx = [6, -8, -10, -6][f];
      p.hBy = [10, 12, 8, 16][f];
      p.wA = [2.5, 0.1, -1.1, -0.5][f];
      p.wB = [2.5, 2.5, 0.1, -0.5][f];
      p.wY = [0.6, 0.2, -0.35, -0.2][f];
      p.wY0 = [0.6, 0.6, 0.2, -0.2][f];
      p.smear = [0, 1, 0.55, 0][f];
      p.flut = [0.3, -0.8, -1, -0.4][f];
      break;
    case 'ATK1': // flat sweep wrapping around the body, near side → far side
      p.hipX = [0, 4, 5, 3][f];
      p.hipY = -LEG * [0.86, 0.83, 0.83, 0.88][f];
      p.lean = [0.05, 0.3, 0.32, 0.15][f];
      p.fFx = [12, 16, 17, 13][f];
      p.fBx = [-10, -11, -12, -10][f];
      p.hFx = [-4, 18, 12, 10][f];
      p.hFy = [-2, -4, -2, 6][f];
      p.hFl = [12, 6, -12, -4][f];
      p.hBx = [8, -10, -8, -6][f];
      p.hBy = [8, 6, 4, 14][f];
      p.wA = [0.1, 0.12, 0.18, 0.5][f];
      p.wB = [0.1, 0.1, 0.12, 0.5][f];
      p.wY = [2.1, 0.25, -1.35, -0.7][f];
      p.wY0 = [2.1, 2.1, 0.25, -0.7][f];
      p.smear = [0, 1, 0.65, 0][f];
      p.flut = [0.4, -0.8, -1, -0.3][f];
      break;
    case 'ATK2': // lunge thrust
      p.hipX = [-2, 8, 9, 4][f];
      p.hipY = -LEG * [0.88, 0.8, 0.8, 0.86][f];
      p.lean = [-0.05, 0.5, 0.55, 0.25][f];
      p.tilt = [0, -0.25, -0.3, -0.1][f];
      p.fFx = [10, 22, 22, 16][f];
      p.fBx = [-14, -14, -14, -12][f];
      p.hFx = [-8, 26, 27, 14][f];
      p.hFy = [0, -2, 0, 6][f];
      p.hFl = [4, -3, -3, 0][f];
      p.hBx = [8, -16, -18, -8][f];
      p.hBy = [4, 0, 2, 12][f];
      p.wA = [3.0, 0.05, 0.0, 0.3][f];
      p.wY = [0.3, 0.05, 0.05, 0.1][f];
      p.smear = [0, 1, 0.6, 0][f];
      p.flut = [0.3, -1, -1, -0.3][f];
      break;
    case 'SKILL': // gather → blade raised → palm strike → settle
      p.hipY = -LEG * [0.88, 0.9, 0.84, 0.9][f];
      p.lean = [0.05, -0.05, 0.25, 0.12][f];
      p.tilt = [0, -0.15, -0.05, 0][f];
      p.fFx = [10, 10, 16, 12][f];
      p.fBx = [-10, -10, -11, -10][f];
      p.hFx = [6, 4, -6, 8][f];
      p.hFy = [20, -26, -16, 14][f];
      p.hBx = [10, 12, 26, 16][f];
      p.hBy = [4, 2, -2, 8][f];
      p.hBl = [6, 7, 8, 3][f];
      p.wA = [0.7, -1.57, -2.4, 0.6][f];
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
      p.wA = 1.05;
      p.flut = 1;
      break;
    }
  }
  return p;
}

// ───────────────────────────── Projection helpers ─────────────────────────────

/** Side-plane point (x forward, y down) with lateral offset → screen. */
function proj(v: View, p: Pt, lat: number): Pt {
  return pt(p.x * v.fx + lat * v.rx, p.y + (p.x * v.fy + lat * v.ry) * K);
}

/** Ground depth toward the camera (larger = nearer = drawn later). */
function depth(v: View, x: number, lat: number): number {
  return x * v.fy + lat * v.ry;
}

/** 3D blade direction from pitch (side plane) and yaw (toward the right side). */
function bladeDir(pitch: number, yaw: number): { x: number; y: number; l: number } {
  const c = Math.cos(pitch);
  return { x: c * Math.cos(yaw), y: Math.sin(pitch), l: c * Math.sin(yaw) };
}

function hull(points: Pt[]): Pt[] {
  const p = points.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Pt, a: Pt, b: Pt): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/** Torn cloth panel hanging from a→b (screen), blown `wind` px sideways. */
function rag(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  drop: number,
  wind: number,
  teeth: number,
  seed: number,
  color: string
): void {
  const pts: Pt[] = [a, b];
  for (let i = teeth; i >= 0; i--) {
    const t = i / teeth;
    const x = lerp(a.x, b.x, t) + wind * (0.4 + 0.6 * (1 - t));
    const jag = (hash(seed + i) * 0.5 + (i % 2 === 0 ? 0.55 : 0.1)) * drop * 0.35;
    pts.push(pt(x, lerp(a.y, b.y, t) + drop - jag));
  }
  poly(ctx, pts, color);
}

/**
 * Cloth ribbon through screen points: keeps most of its width to the end (cut, not pointed),
 * so scarf and sash tails read as fabric rather than brush spikes.
 */
function ribbon(ctx: CanvasRenderingContext2D, pts: readonly Pt[], w0: number, w1: number, color: string): void {
  const n = pts.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const w = lerp(w0, w1, i / (n - 1)) * 0.5;
    left.push(pt(pts[i].x - (dy / l) * w, pts[i].y + (dx / l) * w));
    right.push(pt(pts[i].x + (dy / l) * w, pts[i].y - (dx / l) * w));
  }
  // slanted cut at the free end
  const e = pts[n - 1];
  const pre = pts[n - 2];
  left[n - 1] = pt(e.x + (e.x - pre.x) * 0.35, e.y + (e.y - pre.y) * 0.35 + w1 * 0.3);
  poly(ctx, left.concat(right.reverse()), color);
}

// ───────────────────────────── Painter ─────────────────────────────

interface Part {
  d: number;
  draw: () => void;
}

function makePainter(view: View): Painter {
  return (ctx, r, pose, fx) => paintHero(ctx, r, pose as HeroPose, view, fx);
}

function paintHero(ctx: CanvasRenderingContext2D, r: Rig, p: HeroPose, v: View, fx: boolean): void {
  const fl = p.flut;
  const back = v.name === 'BACK';
  const P = (o: Pt, lat: number): Pt => proj(v, o, lat);
  const A = (o: Pt, a: number, b: number, lat: number): Pt => proj(v, at(r, o, a, b), lat);
  /** Screen-space "behind the hero" sign for wind-blown cloth. */
  const windX = -v.fx;

  // lateral offsets of every joint
  const shFl = SH_LAT;
  const shBl = -SH_LAT;
  const hFl = shFl + p.hFl;
  const hBl = shBl + p.hBl;
  const sF = P(r.shF, shFl);
  const eF = P(r.elF, (shFl + hFl) * 0.5);
  const hF = P(r.handF, hFl);
  const sB = P(r.shB, shBl);
  const eB = P(r.elB, (shBl + hBl) * 0.5);
  const hB = P(r.handB, hBl);

  const bd = bladeDir(p.wA, p.wY);
  const tip3 = pt(r.handF.x + bd.x * SWORD_LEN, r.handF.y + bd.y * SWORD_LEN);
  const tipLat = hFl + bd.l * SWORD_LEN;
  const tip = P(tip3, tipLat);

  if (fx) {
    // crimson blood-qi haze along the blade, with two thin curls
    for (let i = 0; i < 3; i++) {
      const t = (14 + i * 11) / SWORD_LEN;
      glowDot(ctx, lerp(hF.x, tip.x, t), lerp(hF.y, tip.y, t), 7, '190,30,34', 0.16);
    }
    for (let i = 0; i < 2; i++) {
      const t = (20 + i * 14) / SWORD_LEN;
      const bx = lerp(hF.x, tip.x, t);
      const by = lerp(hF.y, tip.y, t);
      const rise = 10 + hash(i + p.f * 3) * 6;
      taper(ctx, bx, by, bx + windX * (6 + fl * 3), by - rise * 0.5, bx + windX * (2 + fl * 4), by - rise, 1.6, 'rgba(176,26,30,0.3)');
    }
    if (p.smear > 0 && (p.clip === 'ATK0' || p.clip === 'ATK1')) {
      // blade-tip arc around the sword shoulder, projected (an ellipse for the flat sweep)
      const N = 16;
      const outer: Pt[] = [];
      const inner: Pt[] = [];
      const R0 = BUILD.upperArm + BUILD.foreArm + SWORD_LEN * 0.55;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const d = bladeDir(lerp(p.wB, p.wA, t), lerp(p.wY0, p.wY, t));
        const w = 12 * Math.sin(t * Math.PI) * (0.4 + 0.6 * t);
        outer.push(P(pt(r.shF.x + d.x * R0, r.shF.y + d.y * R0), shFl + d.l * R0));
        inner.push(P(pt(r.shF.x + d.x * (R0 - w), r.shF.y + d.y * (R0 - w)), shFl + d.l * (R0 - w)));
      }
      ctx.save();
      ctx.globalAlpha = 0.62 * p.smear;
      poly(ctx, outer.concat(inner.reverse()), 'rgb(184,29,19)');
      ctx.globalAlpha = 0.8 * p.smear;
      ctx.strokeStyle = '#fff0e6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = Math.floor(N * 0.35); i <= N; i++) {
        const q = outer[i];
        if (i === Math.floor(N * 0.35)) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (p.smear > 0 && p.clip === 'ATK2') {
      const ex = tip.x + (tip.x - hF.x) * 0.25;
      const ey = tip.y + (tip.y - hF.y) * 0.25;
      const sx = hF.x - (tip.x - hF.x) * 0.7;
      const sy = hF.y - (tip.y - hF.y) * 0.7;
      taper(ctx, sx, sy, hF.x, hF.y, ex, ey, 7, `rgba(180,24,28,${0.55 * p.smear})`);
      taper(ctx, (sx + hF.x) * 0.5, (sy + hF.y) * 0.5, hF.x, hF.y, ex, ey, 2.4, `rgba(255,240,230,${0.8 * p.smear})`);
    }
    if (p.clip === 'DASH' && p.smear > 0) {
      // ink speed lines streaming behind along the projected travel axis
      for (let i = 0; i < 5; i++) {
        const y = r.hip.y - 20 + i * 8 + hash(i + p.f) * 3;
        const lat = (i - 2) * 3;
        const a = P(pt(r.hip.x - 12 - hash(i * 5) * 8, y), lat);
        const m = P(pt(r.hip.x - 28, y), lat);
        const b = P(pt(r.hip.x - 48 - i * 3, y + 1), lat);
        taper(ctx, a.x, a.y, m.x, m.y, b.x, b.y, 3 - i * 0.3, `rgba(20,17,16,${0.5 * p.smear})`);
      }
    }
    if (p.glow > 0 && p.clip === 'SKILL') {
      glowDot(ctx, hB.x, hB.y, 8 + p.glow * 10, '220,40,30', 0.55 * Math.min(1, p.glow));
      dot(ctx, hB.x, hB.y, 2 + p.glow, `rgba(255,220,200,${Math.min(1, p.glow * 0.6)})`);
      if (p.smear > 0) {
        for (let i = 0; i < 6; i++) {
          const a = -0.7 + i * 0.28;
          const e1 = P(pt(r.handB.x + Math.cos(a) * 12, r.handB.y + Math.sin(a) * 12), hBl);
          const e2 = P(pt(r.handB.x + Math.cos(a) * (26 + i), r.handB.y + Math.sin(a) * (26 + i)), hBl);
          taper(ctx, hB.x, hB.y, e1.x, e1.y, e2.x, e2.y, 2.8, 'rgba(210,40,30,0.55)');
        }
      }
    }
    return;
  }

  // ── parts ──
  const hair = (): void => {
    const o = A(r.head, 1, -5, 0);
    for (let i = 0; i < 8; i++) {
      const len = 20 + hash(i + 2) * 12;
      const lat = (i - 3.5) * 1.6;
      const m = proj(v, pt(r.head.x - len * 0.5, r.head.y + 2 + i * 1.5 + fl * 2), lat);
      const e = proj(v, pt(r.head.x - len, r.head.y + 5 + i * 2.6 + fl * 3.5), lat * 1.4);
      taper(ctx, o.x + lat * v.rx * 0.5, o.y + i * 1.1, m.x, m.y, e.x, e.y, 3.3, i % 2 ? INK : INK2);
    }
  };
  const sashTails = (): void => {
    const tail = (len: number, drop: number, lat: number, phase: number, w0: number, w1: number, color: string): void => {
      const pts: Pt[] = [A(r.hip, 4, -9, lat)];
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const sway = Math.sin(t * Math.PI * 1.5 + phase + p.f * 0.8) * 3 * t;
        pts.push(proj(v, pt(r.hip.x - 9 - (len + fl * 8) * t, r.hip.y + 2 + drop * t + sway), lat + t * 2));
      }
      ribbon(ctx, pts, w0, w1, color);
    };
    tail(30, 12, 2, 0.5, 5, 3.6, SASH_D);
    tail(24, 22, -1, 2, 4.4, 3.2, SASH);
  };
  /** Signature long crimson scarf: two tails streaming from the back of the neck. */
  const scarfTails = (): void => {
    const o = r.chest;
    const tail = (len: number, drop: number, lat0: number, lat1: number, phase: number, w0: number, w1: number, color: string): void => {
      const pts: Pt[] = [A(r.chest, 0, -4, lat0 * 0.3)];
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const sway = Math.sin(t * Math.PI * 1.7 + phase + p.f * 0.9) * 4 * t;
        pts.push(proj(v, pt(o.x - 4 - (len + fl * 8) * t, o.y - 2 + (drop + fl * 4) * t * t + sway), lerp(lat0, lat1, t)));
      }
      ribbon(ctx, pts, w0, w1, color);
    };
    tail(40, 14, 1, 5, 0, 6, 4.4, SASH);
    tail(32, 22, -1, -3, 1.6, 5, 3.6, SASH_D);
  };
  const backCoat = (): void => {
    const a = A(r.chest, -2, -8, back ? 6 : -5);
    const b = A(r.hip, 3, -4, back ? -6 : 5);
    rag(ctx, a, b, 40, windX * (6 + fl * 5), 6, 1100 + p.f, back ? ROBE_D : ROBE);
  };
  const farArm = (): void => {
    bone(ctx, sB, eB, 8, 7, ROBE_D);
    bone(ctx, eB, hB, 6.2, 5.2, BANDAGE_D);
    wraps(ctx, eB, hB, 3.1, 3, INK2);
    dot(ctx, hB.x, hB.y, 3, SKIN_D);
  };
  const legOf = (hip: Pt, knee: Pt, foot: Pt, lat: number, near: boolean): void => {
    const h = P(hip, lat);
    const k = P(knee, lat);
    const f = P(foot, lat);
    const f2 = P(pt(foot.x, foot.y - 3), lat);
    const toe = P(pt(foot.x + 7, foot.y - 0.5), lat);
    const heel = P(pt(foot.x - 2.5, foot.y - 1.5), lat);
    const kneeBelow = P(at(r, knee, -3, 0), lat);
    bone(ctx, h, k, near ? 10.5 : 10, near ? 8.6 : 8.2, near ? ROBE_L : PANTS);
    bone(ctx, k, f2, near ? 8.5 : 8, near ? 6.2 : 5.8, near ? ROBE_L : PANTS);
    bone(ctx, kneeBelow, f2, near ? 7.4 : 7, near ? 6.2 : 6, near ? BANDAGE : BANDAGE_D);
    wraps(ctx, kneeBelow, f, near ? 3.7 : 3.5, 3, near ? BANDAGE_D : INK2);
    bone(ctx, heel, toe, near ? 4.8 : 4.5, near ? 3.6 : 3.4, near ? INK2 : INK);
  };
  const farLeg = (): void => legOf(r.hipB, r.kneeB, r.footB, -HIP_LAT, false);
  const nearLeg = (): void => legOf(r.hipF, r.kneeF, r.footF, HIP_LAT, true);
  const frontSkirt = (): void => {
    if (back) return;
    rag(ctx, A(r.hip, 4, 2, 6), A(r.hip, 4, 9, 2), 24, windX * (3 + fl * 3), 4, 1200 + p.f, ROBE);
  };
  const torso = (): void => {
    const pts: Pt[] = [];
    const ring = (o: Pt, a: number, rb: number, rl: number): void => {
      for (let i = 0; i < 10; i++) {
        const t = (i / 10) * TAU;
        pts.push(A(o, a, Math.cos(t) * rb, Math.sin(t) * rl));
      }
    };
    ring(r.chest, 2, 7.5, 11);
    ring(r.hip, 0, 8, 9);
    ring(r.hip, -8, 9.5, 10);
    poly(ctx, hull(pts), ROBE);
    // waist sash: the camera-facing half of a band around the hips
    const tc = Math.atan2(v.ry, v.fy);
    const up: Pt[] = [];
    const dn: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = tc - Math.PI / 2 + (i / 10) * Math.PI;
      up.push(A(r.hip, 7, Math.cos(t) * 9.6, Math.sin(t) * 9.6));
      dn.push(A(r.hip, 2, Math.cos(t) * 9.6, Math.sin(t) * 9.6));
    }
    poly(ctx, up.concat(dn.reverse()), SASH);
    const mid = up.length >> 1;
    line(ctx, up[1], up[up.length - 2], 0.9, SASH_D);
    if (!back) {
      // crossed collar opening on the chest, and the sash knot at the front
      const c0 = A(r.chest, 3, 8.2, 2.5);
      const c1 = A(r.chest, 3, 8.2, -3.5);
      const c2 = A(r.chest, -8, 9, 0);
      poly(ctx, [c0, c1, c2], SKIN_D);
      line(ctx, c0, A(r.hip, 6, 9, -4), 1.6, ROBE_L);
      const kn = A(r.hip, 4.5, 9.4, 3);
      dot(ctx, kn.x, kn.y, 2.6, SASH_D);
      const kt = A(r.hip, -6, 9.6, 3.5 - fl);
      taper(ctx, kn.x, kn.y, (kn.x + kt.x) * 0.5 + windX * 1.5, (kn.y + kt.y) * 0.5, kt.x, kt.y, 3, SASH);
    } else {
      // back seam
      line(ctx, A(r.chest, 3, -8.5, 0), A(r.hip, 8, -9, 0), 1.2, ROBE_L);
    }
    void mid;
    // scarf wrapped around the neck
    bone(ctx, A(r.chest, 1, -5, -6), A(r.chest, 1, 4, 6), 6, 6, SASH);
    line(ctx, A(r.chest, 0, -4, -5), A(r.chest, 0, 3.5, 5), 1, SASH_D);
  };
  const head = (): void => {
    const neckA = A(r.chest, -1, 0.5, 0);
    const hc = P(r.head, 0);
    bone(ctx, neckA, hc, 4.8, 4.8, back ? INK2 : SKIN_D);
    if (back) {
      dot(ctx, hc.x, hc.y + 0.5, 7.2, INK2);
      // hair falling down the back over the collar
      for (let i = 0; i < 6; i++) {
        const lat = (i - 2.5) * 2.2;
        const o = proj(v, pt(r.head.x - 2, r.head.y - 3), lat);
        const e = proj(v, pt(r.head.x - 10 - i, r.head.y + 16 + hash(i) * 6 + fl * 2), lat * 1.3);
        taper(ctx, o.x, o.y, (o.x + e.x) * 0.5 + windX * 2, (o.y + e.y) * 0.5, e.x, e.y, 3.4, i % 2 ? INK : INK2);
      }
    } else {
      dot(ctx, hc.x, hc.y + 0.5, 7, SKIN);
      // hair framing the face (behind the cheek toward the back of the head)
      const hb = A(r.head, 1, -6, 0);
      const he = A(r.head, -8, -6.5, -1);
      taper(ctx, hb.x, hb.y, (hb.x + he.x) * 0.5, (hb.y + he.y) * 0.5, he.x, he.y, 5, INK);
      // eyes & brow: one visible from the side, both from the 3/4 front
      const ht = p.lean + p.tilt;
      const eye = (lat: number): void => {
        const c = proj(v, pt(r.head.x + Math.cos(ht) * 5.6 - Math.sin(ht) * 0.4, r.head.y + Math.sin(ht) * 5.6 - 0.8), lat);
        line(ctx, pt(c.x - 1.6, c.y - 0.2), pt(c.x + 1.6, c.y + 0.3), 1.3, INK);
        line(ctx, pt(c.x - 2, c.y - 2.4), pt(c.x + 2, c.y - 1.8), 1, INK);
      };
      if (v.name === 'FRONT') {
        eye(2.4);
        eye(-2.8);
      } else {
        eye(1);
      }
      const mouth = proj(v, pt(r.head.x + Math.cos(ht) * 5.2 - Math.sin(ht) * -4.5, r.head.y + Math.sin(ht) * 5.2 + 4.6), 0);
      line(ctx, pt(mouth.x - 1.2, mouth.y), pt(mouth.x + 1.2, mouth.y), 0.9, SKIN_D);
    }
    // conical straw hat: brim ellipse tilted forward, cone up to the apex
    // tipped back from the 3/4 front so the face shows under the brim
    const ht = p.lean + p.tilt + (v.name === 'FRONT' ? -0.38 : v.name === 'BACK' ? 0.3 : 0.16);
    const base = pt(r.head.x + Math.sin(ht) * 3, r.head.y - Math.cos(ht) * 3);
    const brim: Pt[] = [];
    const R = v.name === 'FRONT' ? 17 : 19;
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * TAU;
      const fwd = Math.cos(t) * R;
      brim.push(proj(v, pt(base.x + fwd * Math.cos(ht), base.y + fwd * Math.sin(ht)), Math.sin(t) * R));
    }
    const apex = proj(v, pt(base.x + Math.sin(ht) * 12, base.y - Math.cos(ht) * 12), 0);
    poly(ctx, brim, HAT);
    const cone = hull(brim.concat([apex]));
    // only the upper part of the hull (above the brim's far edge) reads as the cone
    poly(ctx, cone, HAT_L);
    // shaded half of the cone + weave lines toward the visible rim
    const lit: Pt[] = [apex];
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * TAU;
      const d = depth(v, Math.cos(t), Math.sin(t));
      if (d > 0.2 && Math.sin(t) * v.rx + Math.cos(t) * v.fx > 0) lit.push(brim[i]);
    }
    if (lit.length >= 3) poly(ctx, hull(lit), HAT);
    for (let i = 0; i < 24; i += 3) {
      const t = (i / 24) * TAU;
      if (depth(v, Math.cos(t), Math.sin(t)) > -0.3) line(ctx, apex, brim[i], 0.6, INK);
    }
    const front: Pt[] = [];
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * TAU;
      if (depth(v, Math.cos(t), Math.sin(t)) > 0) front.push(brim[i]);
    }
    ctx.strokeStyle = HAT;
    ctx.lineWidth = 2.4;
    for (let i = 1; i < front.length; i++) line(ctx, front[i - 1], front[i], 2.4, HAT);
  };
  const sword = (): void => {
    // jian: flat double-edged blade tapering to a point, gilt crossguard, wrapped grip, tasselled pommel
    const at3 = (d: number): Pt => P(pt(r.handF.x + bd.x * d, r.handF.y + bd.y * d), hFl + bd.l * d);
    const pommel = at3(-9);
    const gripEnd = at3(-7);
    const guard = at3(3.5);
    const ax = tip.x - guard.x;
    const ay = tip.y - guard.y;
    const al = Math.sqrt(ax * ax + ay * ay) || 1;
    // blade width shrinks a little when the blade points at / away from the camera
    const fore = Math.min(1, al / (SWORD_LEN - 3.5));
    const nx = -ay / al;
    const ny = ax / al;
    const w0 = 2.6 * (0.6 + 0.4 * fore);
    const w1 = 1.9 * (0.6 + 0.4 * fore);
    const sh = pt(guard.x + ax * 0.84, guard.y + ay * 0.84);
    taper(ctx, pommel.x, pommel.y, pommel.x + windX * (3 + fl), pommel.y + 5, pommel.x + windX * (5 + fl * 2), pommel.y + 12, 2.8, SASH);
    poly(ctx, [pt(guard.x + nx * w0, guard.y + ny * w0), pt(sh.x + nx * w1, sh.y + ny * w1), tip, pt(sh.x - nx * w1, sh.y - ny * w1), pt(guard.x - nx * w0, guard.y - ny * w0)], STEEL);
    // dark fuller down the middle, bright edge on one side
    line(ctx, pt(guard.x + ax * 0.04, guard.y + ay * 0.04), pt(guard.x + ax * 0.8, guard.y + ay * 0.8), 0.9, '#6f6c66');
    line(ctx, pt(guard.x + ax * 0.1 + nx * w0 * 0.7, guard.y + ay * 0.1 + ny * w0 * 0.7), pt(guard.x + ax * 0.82 + nx * w1 * 0.6, guard.y + ay * 0.82 + ny * w1 * 0.6), 0.8, '#f4efe4');
    // grip with two cord bands, pommel ring
    bone(ctx, gripEnd, guard, 3.4, 3.2, INK);
    const gb1 = at3(-3);
    const gb2 = at3(0.5);
    line(ctx, pt(gb1.x + nx * 1.8, gb1.y + ny * 1.8), pt(gb1.x - nx * 1.8, gb1.y - ny * 1.8), 1, SASH_D);
    line(ctx, pt(gb2.x + nx * 1.8, gb2.y + ny * 1.8), pt(gb2.x - nx * 1.8, gb2.y - ny * 1.8), 1, SASH_D);
    dot(ctx, pommel.x, pommel.y, 2.3, GUARD);
    // crossguard: short swept bar
    const cg = 5.5 * (0.7 + 0.3 * fore);
    poly(ctx, [pt(guard.x + nx * cg - ax / al, guard.y + ny * cg - ay / al), pt(guard.x + ax / al * 1.6, guard.y + ay / al * 1.6), pt(guard.x - nx * cg - ax / al, guard.y - ny * cg - ay / al), pt(guard.x - ax / al * 1.4, guard.y - ay / al * 1.4)], GUARD);
    dot(ctx, guard.x, guard.y, 1.3, '#c49a3c');
  };
  const nearArm = (): void => {
    bone(ctx, sF, eF, 8.5, 7.5, ROBE_L);
    bone(ctx, eF, hF, 6.6, 5.6, BANDAGE);
    wraps(ctx, eF, hF, 3.2, 3, BANDAGE_D);
    dot(ctx, hF.x, hF.y, 3.4, SKIN);
  };

  // ── depth-ordered composition ──
  const bladeDepth = depth(v, (r.handF.x + tip3.x) * 0.5 - r.hip.x, (hFl + tipLat) * 0.5);
  const swordBehind = bladeDepth < -3;
  const behind: Part[] = [];
  if (!back) {
    behind.push({ d: -4, draw: scarfTails }, { d: -3, draw: hair }, { d: -2, draw: sashTails }, { d: -1, draw: backCoat });
  }
  behind.push({ d: 0, draw: farArm });
  if (swordBehind) behind.push({ d: 0.5, draw: sword });
  behind.push({ d: 1, draw: farLeg }, { d: 2, draw: nearLeg }, { d: 3, draw: frontSkirt });
  for (const part of behind) part.draw();
  torso();
  if (back) {
    backCoat();
    sashTails();
  }
  head();
  if (back) scarfTails();
  if (!swordBehind) sword();
  nearArm();
}

// ───────────────────────────── Sheet ─────────────────────────────

/**
 * Paints all hero frames: three view blocks (FRONT, SIDE, BACK) of FRAMES_PER_VIEW frames each,
 * frame i at column i % cols, row i / cols.
 */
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
  const rim = mk();
  const rctx = rim.getContext('2d')!;
  for (let vi = 0; vi < HERO_VIEWS.length; vi++) {
    const painter = makePainter(VIEWS[HERO_VIEWS[vi]]);
    for (const clip of ORDER) {
      const { start, count } = HERO_CLIPS[clip];
      for (let f = 0; f < count; f++) {
        const idx = vi * FRAMES_PER_VIEW + start + f;
        const pose = heroPose(clip, f);
        const rig = solve(pose, BUILD);
        cctx.clearRect(0, 0, cellW, cellH);
        compositeFigure(cctx, scratch, sil, painter, rig, pose, footX, footY, 1, 9000 + idx * 17, 1.4);
        // paper-light rim behind the ink outline
        rctx.globalCompositeOperation = 'source-over';
        rctx.clearRect(0, 0, cellW, cellH);
        rctx.drawImage(cell, 0, 0);
        rctx.globalCompositeOperation = 'source-in';
        rctx.fillStyle = RIM;
        rctx.fillRect(0, 0, cellW, cellH);
        cctx.globalCompositeOperation = 'destination-over';
        cctx.globalAlpha = 0.9;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          cctx.drawImage(rim, Math.cos(a) * 2.4, Math.sin(a) * 2.4);
        }
        cctx.globalAlpha = 1;
        cctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(cell, (idx % cols) * cellW, Math.floor(idx / cols) * cellH);
      }
    }
  }
  return sheet;
}
