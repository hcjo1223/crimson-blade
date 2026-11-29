import { Container, Rectangle, Sprite, Texture, TextureSource } from 'pixi.js';
import type { EnemyArchetypeId } from '@/data/enemies';

/** Minimal view of an enemy that the animator needs (structurally matches EnemyInstance). */
export interface EnemyRenderView {
  active: boolean;
  x: number;
  y: number;
  facingAngle: number;
  state: 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER';
  hitFlashTimer: number;
  stunTimer: number;
  def: { id: EnemyArchetypeId; radius: number; isBoss?: boolean };
}

/**
 * Enemy x/y is the collision-circle center; the figure stands with its feet this far below it
 * (fraction of the collision radius), so the body overlaps the hitbox like the hero does.
 */
const FEET_DROP_RATIO = 0.8;

const CELL = 140;
/** Feet anchor inside a cell; every pose is drawn facing right around this point. */
const FOOT_X = 70;
const FOOT_Y = 128;
const FRAMES_PER_TYPE = 6; // 0-3 walk cycle, 4 telegraph (windup), 5 execute (strike)
const FRAME_WINDUP = 4;
const FRAME_STRIKE = 5;

const TYPE_ORDER: readonly EnemyArchetypeId[] = [
  'ENM_THUG',
  'ENM_ASSASSIN',
  'ENM_ARCHER',
  'ENM_SHIELD',
  'ENM_BOMBER',
  'ENM_MAGE',
];

/** On-screen scale per archetype (heavier units read bigger). Index matches TYPE_ORDER. */
const TYPE_SCALE: readonly number[] = [0.9, 0.86, 0.9, 1.16, 0.94, 0.98];
/** Walk-cycle speed (frames per second) per archetype. */
const TYPE_WALK_FPS: readonly number[] = [8, 12, 7, 5, 9, 5];
/** Approximate figure height in cell px, used for HP-bar placement. */
const TYPE_FIGURE_H: readonly number[] = [98, 82, 92, 104, 80, 104];

const INK = '#1a1817';
const INK_SOFT = '#2c2826';
const BLOOD = '#a5171c';
const BLOOD_BRIGHT = '#e0262a';
const SKIN = '#b99173';
const STEEL = '#8e8c86';

interface Pose {
  s: number; // walk swing -1..1
  bob: number; // vertical body bob in px (negative = up)
  windup: boolean;
  strike: boolean;
}

/**
 * Procedural ink-wash sprites for the six regular sect enemies (docs/concept/enemy-*.jpg).
 *
 * All 36 frames (6 archetypes x 6 poses) are painted once into one sprite-sheet canvas, plus a
 * white silhouette sheet for hit flashes, then sliced into textures. update() only reassigns
 * textures/transforms on a pre-allocated sprite pool, so it allocates nothing (Zero-GC).
 */
export class EnemyAnimator {
  public readonly sheetCanvas: HTMLCanvasElement;
  private readonly frames: Texture[] = []; // [type * FRAMES_PER_TYPE + frame]
  private readonly flashFrames: Texture[] = [];
  private readonly sprites: Sprite[] = [];
  private animTime = 0;

  constructor(parentLayer: Container, maxEnemies: number) {
    this.sheetCanvas = EnemyAnimator.buildSheet();
    EnemyAnimator.slice(Texture.from(this.sheetCanvas).source, this.frames);
    const flash = EnemyAnimator.makeSilhouette(this.sheetCanvas, '#fff4ea');
    EnemyAnimator.slice(Texture.from(flash).source, this.flashFrames);

    for (let i = 0; i < maxEnemies; i++) {
      const sp = new Sprite(this.frames[0]);
      sp.anchor.set(FOOT_X / CELL, FOOT_Y / CELL);
      sp.visible = false;
      parentLayer.addChild(sp);
      this.sprites.push(sp);
    }
  }

  /** Screen y of the figure's feet for an enemy whose collision center is at y. */
  public static feetY(y: number, radius: number): number {
    return y + radius * FEET_DROP_RATIO;
  }

  /** Height above the feet where the HP bar should sit for this archetype. */
  public static headOffset(id: EnemyArchetypeId): number {
    const t = EnemyAnimator.typeIndex(id);
    if (t < 0) return 40;
    return TYPE_FIGURE_H[t] * TYPE_SCALE[t] + (t === 5 ? 16 : 6);
  }

  public update(dt: number, pool: readonly EnemyRenderView[]): void {
    this.animTime += dt;
    const n = Math.min(pool.length, this.sprites.length);
    for (let i = 0; i < n; i++) {
      const e = pool[i];
      const sp = this.sprites[i];
      const t = e.active && !e.def.isBoss ? EnemyAnimator.typeIndex(e.def.id) : -1;
      if (t < 0) {
        sp.visible = false;
        continue;
      }

      let frame: number;
      if (e.stunTimer > 0 || e.state === 'RECOVER') {
        frame = 0;
      } else if (e.state === 'TELEGRAPH') {
        frame = FRAME_WINDUP;
      } else if (e.state === 'EXECUTE') {
        frame = FRAME_STRIKE;
      } else {
        // Per-enemy phase offset so crowds don't step in lockstep
        frame = Math.floor(this.animTime * TYPE_WALK_FPS[t] + i * 1.7) & 3;
      }

      const idx = t * FRAMES_PER_TYPE + frame;
      sp.texture = e.hitFlashTimer > 0 ? this.flashFrames[idx] : this.frames[idx];

      const scale = TYPE_SCALE[t];
      const dir = Math.cos(e.facingAngle) >= 0 ? 1 : -1;
      sp.scale.set(scale * dir, scale);

      let lift = 0;
      if (t === 5) {
        // 혈마 주술사 hovers above the ground
        lift = 8 + Math.sin(this.animTime * 2.4 + i) * 3;
      }
      sp.position.set(e.x, e.y + e.def.radius * FEET_DROP_RATIO - lift);
      sp.zIndex = e.y;
      sp.visible = true;
    }
  }

  // ───────────────────────────── Sheet building (init only) ─────────────────────────────

  private static typeIndex(id: EnemyArchetypeId): number {
    switch (id) {
      case 'ENM_THUG':
        return 0;
      case 'ENM_ASSASSIN':
        return 1;
      case 'ENM_ARCHER':
        return 2;
      case 'ENM_SHIELD':
        return 3;
      case 'ENM_BOMBER':
        return 4;
      case 'ENM_MAGE':
        return 5;
      default:
        return -1;
    }
  }

  private static buildSheet(): HTMLCanvasElement {
    const sheet = document.createElement('canvas');
    sheet.width = CELL * FRAMES_PER_TYPE;
    sheet.height = CELL * TYPE_ORDER.length;
    const ctx = sheet.getContext('2d')!;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let t = 0; t < TYPE_ORDER.length; t++) {
      for (let f = 0; f < FRAMES_PER_TYPE; f++) {
        const pose: Pose = {
          s: f < 4 ? [0, 1, 0, -1][f] : 0,
          bob: f === 1 || f === 3 ? -2 : 0,
          windup: f === FRAME_WINDUP,
          strike: f === FRAME_STRIKE,
        };
        ctx.save();
        ctx.beginPath();
        ctx.rect(f * CELL, t * CELL, CELL, CELL);
        ctx.clip();
        ctx.translate(f * CELL + FOOT_X, t * CELL + FOOT_Y);
        switch (t) {
          case 0:
            EnemyAnimator.drawThug(ctx, pose, f);
            break;
          case 1:
            EnemyAnimator.drawAssassin(ctx, pose, f);
            break;
          case 2:
            EnemyAnimator.drawArcher(ctx, pose, f);
            break;
          case 3:
            EnemyAnimator.drawShield(ctx, pose, f);
            break;
          case 4:
            EnemyAnimator.drawBomber(ctx, pose, f);
            break;
          case 5:
            EnemyAnimator.drawMage(ctx, pose, f);
            break;
        }
        ctx.restore();
      }
    }
    return sheet;
  }

  private static slice(source: TextureSource, out: Texture[]): void {
    for (let t = 0; t < TYPE_ORDER.length; t++) {
      for (let f = 0; f < FRAMES_PER_TYPE; f++) {
        out.push(new Texture({ source, frame: new Rectangle(f * CELL, t * CELL, CELL, CELL) }));
      }
    }
  }

  private static makeSilhouette(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // ───────────────────────────── Brush helpers ─────────────────────────────

  private static hash(n: number): number {
    const v = Math.sin(n * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  }

  /** Thick ink stroke between two points (limbs, staffs). */
  private static limb(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w: number,
    color: string
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  /** Two-segment limb with a bend (knee/elbow). */
  private static bent(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    xm: number,
    ym: number,
    x1: number,
    y1: number,
    w: number,
    color: string
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(xm, ym);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  private static poly(
    ctx: CanvasRenderingContext2D,
    pts: readonly number[],
    fill: string,
    stroke?: string,
    strokeW = 1.6
  ): void {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    }
  }

  /** Tapered brush stroke (thick start, pointed end) along a quadratic curve. */
  private static taper(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    qx: number,
    qy: number,
    x1: number,
    y1: number,
    w: number,
    color: string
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

  private static splatter(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spreadX: number,
    spreadY: number,
    count: number,
    seed: number,
    color: string
  ): void {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const rx = EnemyAnimator.hash(seed + i * 3.1) - 0.5;
      const ry = EnemyAnimator.hash(seed + i * 7.7) - 0.5;
      const rr = EnemyAnimator.hash(seed + i * 1.3);
      ctx.beginPath();
      ctx.arc(cx + rx * spreadX, cy + ry * spreadY, 0.6 + rr * rr * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Wrap bands across a limb segment (leg/arm wraps). */
  private static wraps(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    halfW: number,
    count: number,
    color: string
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = (-dy / l) * halfW;
    const ny = (dx / l) * halfW;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < count; i++) {
      const k = (i + 0.5) / count;
      const cx = x0 + dx * k;
      const cy = y0 + dy * k;
      ctx.beginPath();
      ctx.moveTo(cx + nx, cy + ny - 1);
      ctx.lineTo(cx - nx, cy - ny + 1);
      ctx.stroke();
    }
  }

  /** Straight or curved blade from a hand at (hx,hy) along angle. */
  private static blade(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    angle: number,
    len: number,
    width: number,
    color: string,
    notched: boolean,
    curve: number
  ): void {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angle);
    // grip + guard
    EnemyAnimator.limb(ctx, -6, 0, 2, 0, 3.2, INK);
    EnemyAnimator.limb(ctx, 2, -width * 0.8, 2, width * 0.8, 2.4, INK);
    // blade body
    ctx.beginPath();
    ctx.moveTo(3, -width * 0.45);
    ctx.quadraticCurveTo(len * 0.6, -width * 0.6 - curve, len, -curve * 1.4);
    if (notched) {
      const steps = 4;
      for (let i = steps; i >= 1; i--) {
        const k = i / (steps + 1);
        ctx.lineTo(3 + (len - 3) * k + 2, width * 0.5 - curve * k);
        ctx.lineTo(3 + (len - 3) * k - 1, width * 0.18 - curve * k);
      }
      ctx.lineTo(3, width * 0.5);
    } else {
      ctx.quadraticCurveTo(len * 0.6, width * 0.5 - curve, 3, width * 0.45);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  private static foot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color: string): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.25, y - 2, w * 0.6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ───────────────────────────── 혈교 졸개 ENM_THUG ─────────────────────────────
  // Battered straw hat, chipped iron cleaver, red cloth knots on arms/legs/waist.
  private static drawThug(ctx: CanvasRenderingContext2D, p: Pose, f: number): void {
    const B = p.bob;
    const hipY = -40 + B;
    const sh = -70 + B;
    const pants = '#4a443e';

    // Back leg
    const bkx = -6 - p.s * 9;
    EnemyAnimator.bent(ctx, -4, hipY, -6 - p.s * 4, -20, bkx, -2, 10, '#3a3531');
    EnemyAnimator.wraps(ctx, -6 - p.s * 4, -18, bkx, -4, 5, 3, '#7a1418');
    EnemyAnimator.foot(ctx, bkx, 0, 10, INK);

    // Back arm (fist)
    EnemyAnimator.bent(ctx, -9, sh + 4, -14, sh + 18, -10 + p.s * 3, sh + 30, 7, '#3a2e27');
    EnemyAnimator.wraps(ctx, -13, sh + 18, -10 + p.s * 3, sh + 30, 3.5, 3, BLOOD);

    // Torn tunic over baggy pants
    EnemyAnimator.poly(ctx, [-12, sh, 12, sh, 16, hipY + 4, 18, hipY + 12, 10, hipY + 8, 6, hipY + 14, -2, hipY + 9, -8, hipY + 15, -16, hipY + 9, -15, hipY + 2], INK_SOFT, INK);
    // Front leg
    const fkx = 6 + p.s * 9;
    EnemyAnimator.bent(ctx, 4, hipY, 7 + p.s * 4, -20, fkx, -2, 11, pants);
    EnemyAnimator.wraps(ctx, 7 + p.s * 4, -18, fkx, -4, 5.5, 3, BLOOD);
    EnemyAnimator.foot(ctx, fkx, 0, 11, INK);
    // Tunic shading strokes & V-neck
    EnemyAnimator.taper(ctx, -6, sh + 4, -10, sh + 18, -8, hipY, 3, '#4b4541');
    EnemyAnimator.limb(ctx, -4, sh + 1, 4, sh + 12, 2, '#8c6f58');
    // Red sash with hanging tail
    EnemyAnimator.poly(ctx, [-14, hipY - 4, 14, hipY - 4, 15, hipY + 1, -15, hipY + 1], BLOOD, '#5e0d10', 1);
    EnemyAnimator.taper(ctx, 2, hipY, 4, hipY + 10, 1, hipY + 20, 4, BLOOD);

    // Head: scowling face under the hat brim
    ctx.fillStyle = SKIN;
    ctx.beginPath();
    ctx.ellipse(3, sh - 8, 7, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    EnemyAnimator.limb(ctx, 2, sh - 10, 9, sh - 9, 1.8, INK);
    EnemyAnimator.limb(ctx, 4, sh - 3, 9, sh - 4, 1.4, '#5a3a2a');

    // Battered straw hat (wide cone with frayed brim)
    EnemyAnimator.poly(ctx, [2, sh - 32, -24, sh - 13, -18, sh - 11, 26, sh - 11, 30, sh - 13], '#a48656', INK, 1.4);
    ctx.strokeStyle = '#6e5634';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const bx = -20 + i * 9;
      ctx.beginPath();
      ctx.moveTo(2, sh - 31);
      ctx.lineTo(bx, sh - 12);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const fx = -22 + i * 8 + EnemyAnimator.hash(i + 3) * 3;
      EnemyAnimator.limb(ctx, fx, sh - 11, fx - 1, sh - 7 - EnemyAnimator.hash(i) * 3, 1, '#7d6440');
    }

    // Front arm + chipped cleaver
    let hx: number;
    let hy: number;
    let ang: number;
    if (p.windup) {
      hx = -4;
      hy = sh - 18;
      ang = -2.3;
    } else if (p.strike) {
      hx = 24;
      hy = sh + 22;
      ang = 0.55;
    } else {
      hx = 16 + p.s * 2;
      hy = sh + 24;
      ang = 0.35;
    }
    EnemyAnimator.bent(ctx, 9, sh + 4, (9 + hx) * 0.5 + 3, (sh + 4 + hy) * 0.5 + 4, hx, hy, 7.5, '#4a3a30');
    EnemyAnimator.wraps(ctx, (9 + hx) * 0.5 + 3, (sh + 4 + hy) * 0.5 + 4, hx, hy, 4, 3, BLOOD);
    EnemyAnimator.blade(ctx, hx, hy, ang, 30, 8, STEEL, true, 2);
    if (p.strike) {
      EnemyAnimator.taper(ctx, -2, sh - 24, 34, sh - 10, 34, hy + 14, 5, 'rgba(165,23,28,0.55)');
    }
    EnemyAnimator.splatter(ctx, 0, -4, 50, 8, 6, 11 + f, 'rgba(26,24,23,0.5)');
  }

  // ───────────────────────────── 흑풍 살수 ENM_ASSASSIN ─────────────────────────────
  // Masked, low crouch, black headband tails streaming back, twin curved daggers with red haze.
  private static drawAssassin(ctx: CanvasRenderingContext2D, p: Pose, f: number): void {
    const lunge = p.strike ? 10 : p.windup ? -4 : 0;
    const crouch = p.windup ? 8 : p.strike ? 4 : 0;
    const B = p.bob + crouch;
    const hipY = -34 + B;
    const sh = -60 + B;
    const black = '#151413';
    const cloth = '#242220';

    // Headband/scarf tails flowing back
    const wave = f * 1.3;
    EnemyAnimator.taper(ctx, -2 + lunge, sh - 12, -22, sh - 22 + Math.sin(wave) * 4, -42, sh - 14 + Math.cos(wave) * 5, 6, black);
    EnemyAnimator.taper(ctx, -2 + lunge, sh - 10, -18, sh - 6 + Math.cos(wave) * 3, -36, sh + 2 + Math.sin(wave) * 4, 4.5, black);

    // Back leg (long stride)
    const st = p.windup ? 1.2 : p.strike ? 1.4 : 1;
    EnemyAnimator.bent(ctx, -3 + lunge, hipY, -14 - p.s * 6, -14, -22 * st - p.s * 6, -2, 9, '#1d1c1b');
    EnemyAnimator.wraps(ctx, -14 - p.s * 6, -12, -22 * st - p.s * 6, -3, 4.5, 3, '#3b3836');
    EnemyAnimator.foot(ctx, -22 * st - p.s * 6, 0, 9, INK);

    // Back arm + dagger (reverse grip trailing)
    const bhx = p.strike ? 18 + lunge : -16 + lunge;
    const bhy = p.strike ? sh + 18 : sh + 22;
    EnemyAnimator.bent(ctx, -6 + lunge, sh + 4, -10 + lunge, sh + 14, bhx, bhy, 6.5, cloth);
    EnemyAnimator.blade(ctx, bhx, bhy, p.strike ? 0.2 : 2.6, 18, 5, '#7d7a76', false, 3);

    // Torso leaning forward
    EnemyAnimator.poly(ctx, [-8 + lunge, sh, 10 + lunge, sh + 2, 12 + lunge * 0.6, hipY + 2, 14, hipY + 12, 2, hipY + 6, -12, hipY + 12, -10, hipY], black, INK);
    EnemyAnimator.limb(ctx, -10, hipY - 2, 12, hipY - 2, 3, '#3a3735');
    EnemyAnimator.taper(ctx, -2 + lunge, sh + 6, 4, hipY - 6, 6, hipY + 4, 2.4, '#33302d');

    // Front leg
    EnemyAnimator.bent(ctx, 4 + lunge, hipY, 16 + p.s * 6 + lunge * 0.4, -18, 14 * st + p.s * 6, -2, 10, '#1d1c1b');
    EnemyAnimator.wraps(ctx, 16 + p.s * 6, -16, 14 * st + p.s * 6, -3, 5, 3, '#3b3836');
    EnemyAnimator.foot(ctx, 14 * st + p.s * 6, 0, 10, INK);

    // Head: hood wrap + mask, single sharp eye
    ctx.fillStyle = black;
    ctx.beginPath();
    ctx.ellipse(4 + lunge, sh - 9, 8, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    EnemyAnimator.poly(ctx, [-3 + lunge, sh - 14, 12 + lunge, sh - 13, 12 + lunge, sh - 9, -3 + lunge, sh - 10], '#b18f74');
    EnemyAnimator.limb(ctx, 5 + lunge, sh - 11.5, 11 + lunge, sh - 12, 1.6, INK);
    EnemyAnimator.limb(ctx, -4 + lunge, sh - 15, 12 + lunge, sh - 15, 2.2, '#2e2b29');

    // Front arm + dagger with red haze
    const fhx = p.strike ? 30 + lunge : p.windup ? 2 : 18 + lunge;
    const fhy = p.strike ? sh + 10 : p.windup ? sh + 16 : sh + 16;
    EnemyAnimator.bent(ctx, 6 + lunge, sh + 4, 12 + lunge, sh + 12, fhx, fhy, 7, cloth);
    EnemyAnimator.limb(ctx, (12 + lunge + fhx) * 0.5, (sh + 12 + fhy) * 0.5, fhx, fhy, 7.5, '#3b3836');
    EnemyAnimator.blade(ctx, fhx, fhy, p.windup ? -1.9 : -0.25, 20, 5, '#85817b', false, 4);
    EnemyAnimator.taper(ctx, fhx + 6, fhy - 6, fhx + 4, fhy - 18, fhx + 12, fhy - 26, 4, 'rgba(165,23,28,0.45)');

    if (p.strike) {
      EnemyAnimator.taper(ctx, -30, sh + 8, 0, sh + 2, 36, sh + 6, 7, 'rgba(26,24,23,0.35)');
    }
    EnemyAnimator.splatter(ctx, -10, sh - 4, 50, 30, 7, 23 + f, 'rgba(26,24,23,0.55)');
  }

  // ───────────────────────────── 만독궁수 ENM_ARCHER ─────────────────────────────
  // Dark hooded cloak with green trim, black bow, glowing poison arrow, bamboo quiver.
  private static drawArcher(ctx: CanvasRenderingContext2D, p: Pose, f: number): void {
    const B = p.bob;
    const hipY = -40 + B;
    const sh = -70 + B;
    const cloak = '#1f201e';
    const green = '#2f8a55';
    const poison = 'rgba(70,200,120,0.55)';

    // Cloak back drape
    const sway = Math.sin(f * 1.6) * 3;
    EnemyAnimator.poly(ctx, [-6, sh - 4, -20 - sway, sh + 24, -26 - sway, hipY + 26, -16, hipY + 22, -10, hipY + 30, -2, hipY + 20], cloak, INK);
    EnemyAnimator.limb(ctx, -22 - sway, hipY + 18, -16, hipY + 22, 1.6, green);

    // Quiver (woven bamboo) with arrows
    EnemyAnimator.poly(ctx, [-12, sh + 2, -5, sh, 2, sh + 22, -5, sh + 24], '#8c7346', INK, 1.2);
    for (let i = 0; i < 3; i++) EnemyAnimator.limb(ctx, -10 + i * 3, sh + 2, -14 + i * 3, sh - 8, 1.4, '#3a3a36');

    // Legs
    EnemyAnimator.bent(ctx, -3, hipY, -6 - p.s * 4, -20, -8 - p.s * 8, -2, 9, '#262523');
    EnemyAnimator.foot(ctx, -8 - p.s * 8, 0, 9, INK);
    EnemyAnimator.bent(ctx, 4, hipY, 8 + p.s * 4, -20, 10 + p.s * 8, -2, 10, '#2e2d2a');
    EnemyAnimator.wraps(ctx, 8 + p.s * 4, -18, 10 + p.s * 8, -4, 5, 3, '#45433f');
    EnemyAnimator.foot(ctx, 10 + p.s * 8, 0, 10, INK);

    // Robe body with green trim
    EnemyAnimator.poly(ctx, [-11, sh, 11, sh, 14, hipY + 16, 4, hipY + 22, -4, hipY + 16, -13, hipY + 20], cloak, INK);
    EnemyAnimator.limb(ctx, 2, sh + 2, 4, hipY + 20, 2, green);
    EnemyAnimator.limb(ctx, -12, hipY - 2, 13, hipY - 2, 3.5, '#3a3936');

    // Bow arm forward (left hand holds bow), draw arm pulls string back
    const draw = p.windup ? 16 : p.strike ? 2 : 6;
    const bowX = 24;
    const bowY = sh + 8;
    const handBackX = bowX - 6 - draw;
    EnemyAnimator.limb(ctx, 6, sh + 4, bowX, bowY, 6.5, '#2b2a27');
    EnemyAnimator.limb(ctx, 4, sh + 6, handBackX, bowY, 6.5, '#2b2a27');
    // Bow: tall black arc
    ctx.strokeStyle = '#141312';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bowX - 4, bowY - 34);
    ctx.quadraticCurveTo(bowX + 12, bowY, bowX - 4, bowY + 34);
    ctx.stroke();
    // String
    ctx.strokeStyle = '#cfc6b6';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(bowX - 4, bowY - 34);
    ctx.lineTo(handBackX, bowY);
    ctx.lineTo(bowX - 4, bowY + 34);
    ctx.stroke();
    // Arrow (glowing poison tip) unless just released
    if (!p.strike) {
      EnemyAnimator.limb(ctx, handBackX, bowY, bowX + 14, bowY, 1.6, '#3a3a36');
      EnemyAnimator.poly(ctx, [bowX + 20, bowY, bowX + 13, bowY - 3, bowX + 13, bowY + 3], '#38c070');
      if (p.windup) {
        EnemyAnimator.taper(ctx, bowX + 14, bowY, bowX + 20, bowY - 10, bowX + 26, bowY - 20, 6, poison);
      }
    } else {
      EnemyAnimator.taper(ctx, bowX - 2, bowY, bowX + 20, bowY - 2, bowX + 40, bowY, 5, poison);
    }

    // Hood and shadowed face
    EnemyAnimator.poly(ctx, [-8, sh + 2, -10, sh - 12, 0, sh - 24, 10, sh - 16, 12, sh + 2], cloak, INK);
    EnemyAnimator.poly(ctx, [1, sh - 13, 10, sh - 12, 9, sh - 3, 3, sh - 1], '#a88a70');
    EnemyAnimator.limb(ctx, 4, sh - 9, 9, sh - 10, 1.5, INK);
    EnemyAnimator.limb(ctx, -9, sh - 10, 1, sh - 23, 1.4, green);
    EnemyAnimator.splatter(ctx, 0, -6, 44, 10, 5, 41 + f, 'rgba(26,24,23,0.45)');
    EnemyAnimator.splatter(ctx, -14, hipY + 4, 16, 20, 4, 47 + f, 'rgba(70,200,120,0.35)');
  }

  // ───────────────────────────── 철갑 역졸 ENM_SHIELD ─────────────────────────────
  // Heavy lamellar armor, visored helmet, huge riveted tower shield in front, spiked mace.
  private static drawShield(ctx: CanvasRenderingContext2D, p: Pose, f: number): void {
    const B = p.bob * 0.5;
    const hipY = -44 + B;
    const sh = -76 + B;
    const iron = '#4a4743';
    const ironDark = '#2b2926';

    // Torn cape behind
    EnemyAnimator.poly(ctx, [-10, sh + 2, -26, hipY + 10, -30, hipY + 30, -20, hipY + 24, -16, hipY + 34, -6, hipY + 12], '#2a2826', INK);

    // Back arm with spiked mace
    let mx: number;
    let my: number;
    let mAng: number;
    if (p.windup) {
      mx = -10;
      my = sh - 14;
      mAng = -2.0;
    } else if (p.strike) {
      mx = 10;
      my = sh + 26;
      mAng = 0.9;
    } else {
      mx = -18 + p.s * 2;
      my = sh + 34;
      mAng = 1.75;
    }
    EnemyAnimator.limb(ctx, -12, sh + 6, mx, my, 9, ironDark);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(mAng);
    EnemyAnimator.limb(ctx, 0, 0, 26, 0, 3.6, '#3b2c22');
    ctx.fillStyle = '#5a5651';
    ctx.beginPath();
    ctx.ellipse(28, 0, 7, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      EnemyAnimator.limb(ctx, 28 + Math.cos(a) * 6, Math.sin(a) * 5, 28 + Math.cos(a) * 10, Math.sin(a) * 8, 1.8, INK);
    }
    ctx.restore();

    // Legs (thick, armored greaves)
    EnemyAnimator.bent(ctx, -6, hipY, -7 - p.s * 3, -20, -9 - p.s * 5, -2, 13, ironDark);
    EnemyAnimator.foot(ctx, -9 - p.s * 5, 0, 13, INK);
    EnemyAnimator.bent(ctx, 6, hipY, 8 + p.s * 3, -20, 9 + p.s * 5, -2, 13, iron);
    EnemyAnimator.wraps(ctx, 8 + p.s * 3, -18, 9 + p.s * 5, -4, 6, 3, ironDark);
    EnemyAnimator.foot(ctx, 9 + p.s * 5, 0, 13, INK);

    // Lamellar torso (bulky) + skirt plates
    EnemyAnimator.poly(ctx, [-18, sh, 18, sh, 20, hipY, 16, hipY + 18, -16, hipY + 18, -20, hipY], iron, INK, 1.8);
    ctx.strokeStyle = ironDark;
    ctx.lineWidth = 1;
    for (let r = 0; r < 6; r++) {
      const yy = sh + 6 + r * 7;
      ctx.beginPath();
      ctx.moveTo(-17, yy);
      ctx.lineTo(17, yy);
      ctx.stroke();
      for (let c = -15; c <= 15; c += 5) {
        ctx.beginPath();
        ctx.moveTo(c + (r & 1) * 2.5, yy);
        ctx.lineTo(c + (r & 1) * 2.5, yy + 7);
        ctx.stroke();
      }
    }
    // Cloth sash knot
    EnemyAnimator.poly(ctx, [-18, hipY - 4, 18, hipY - 4, 18, hipY + 2, -18, hipY + 2], '#6b6660', INK, 1);
    EnemyAnimator.taper(ctx, 0, hipY, 2, hipY + 12, -2, hipY + 24, 4, '#6b6660');
    // Pauldrons
    EnemyAnimator.poly(ctx, [-24, sh + 10, -20, sh - 2, -8, sh - 2, -10, sh + 12], '#5a5651', INK, 1.4);
    EnemyAnimator.poly(ctx, [24, sh + 10, 20, sh - 2, 8, sh - 2, 10, sh + 12], '#5a5651', INK, 1.4);

    // Helmet with visor
    EnemyAnimator.poly(ctx, [-10, sh - 2, -11, sh - 16, -4, sh - 25, 6, sh - 25, 12, sh - 16, 12, sh - 2], '#56524c', INK, 1.6);
    EnemyAnimator.limb(ctx, 0, sh - 26, 2, sh - 30, 2.2, INK);
    EnemyAnimator.poly(ctx, [-1, sh - 13, 12, sh - 13, 11, sh - 4, 2, sh - 2], '#38352f', INK, 1);
    EnemyAnimator.limb(ctx, 4, sh - 11, 10, sh - 11, 1.6, '#c9a26a');

    // Front arm hidden behind the tower shield
    const shx = p.strike ? 22 : 18;
    EnemyAnimator.poly(ctx, [shx - 6, sh - 6, shx + 10, sh - 10, shx + 12, -6, shx - 4, -2], '#5b5650', INK, 2);
    EnemyAnimator.poly(ctx, [shx - 3, sh - 3, shx + 7, sh - 6, shx + 9, -10, shx - 1, -6], '#46423d');
    ctx.fillStyle = '#9a958c';
    for (let i = 0; i < 7; i++) {
      const yy = sh - 4 + i * 11;
      ctx.beginPath();
      ctx.arc(shx - 2, yy, 1.2, 0, Math.PI * 2);
      ctx.arc(shx + 9, yy - 2, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    EnemyAnimator.limb(ctx, shx - 4, sh + 26, shx + 11, sh + 22, 1.6, INK);
    EnemyAnimator.limb(ctx, shx - 3, sh + 6, shx + 5, sh + 14, 1, '#2a2723');
    EnemyAnimator.splatter(ctx, 0, -6, 60, 10, 6, 61 + f, 'rgba(26,24,23,0.5)');
  }

  // ───────────────────────────── 혈시충 ENM_BOMBER ─────────────────────────────
  // Hunched, wild-haired ghoul with a pulsing blood core in the chest; swells before exploding.
  private static drawBomber(ctx: CanvasRenderingContext2D, p: Pose, f: number): void {
    const swell = p.windup ? 1.18 : p.strike ? 1.3 : 1;
    const B = p.bob * 1.5;
    const hipY = -34 + B;
    const sh = -58 + B;
    const flesh = '#8a7f86';
    const fleshDark = '#5c5258';

    // Back leg + arm (clawed)
    EnemyAnimator.bent(ctx, -6, hipY, -14 - p.s * 5, -16, -12 - p.s * 8, -1, 10, fleshDark);
    EnemyAnimator.foot(ctx, -12 - p.s * 8, 0, 9, '#3a3437');
    EnemyAnimator.bent(ctx, -8, sh + 6, -20, sh + 18, -22 + p.s * 4, sh + 32 - (p.windup ? 14 : 0), 7, fleshDark);

    // Torn trousers
    EnemyAnimator.poly(ctx, [-14, hipY - 2, 14, hipY - 2, 16, hipY + 14, 6, hipY + 18, 0, hipY + 10, -8, hipY + 18, -16, hipY + 12], '#3b3532', INK);
    EnemyAnimator.bent(ctx, 6, hipY + 8, 14 + p.s * 5, -14, 12 + p.s * 8, -1, 10, '#433c38');
    EnemyAnimator.wraps(ctx, 14 + p.s * 5, -12, 12 + p.s * 8, -3, 5, 3, '#6b5a44');
    EnemyAnimator.foot(ctx, 12 + p.s * 8, 0, 10, '#3a3437');

    // Hunched torso (scaled when swelling)
    ctx.save();
    ctx.translate(2, (sh + hipY) * 0.5);
    ctx.scale(swell, swell);
    ctx.fillStyle = flesh;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 14, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Veins
    ctx.strokeStyle = 'rgba(60,20,30,0.6)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 5; i++) {
      const a = i * 1.25;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.quadraticCurveTo(4 + Math.cos(a) * 6, Math.sin(a) * 6 + 2, 4 + Math.cos(a) * 12, Math.sin(a) * 11);
      ctx.stroke();
    }
    // Blood core
    const coreR = p.strike ? 13 : p.windup ? 10 : 6 + (f & 1) * 1.5;
    const g = ctx.createRadialGradient(4, 0, 0, 4, 0, coreR);
    g.addColorStop(0, '#fff0e0');
    g.addColorStop(0.3, BLOOD_BRIGHT);
    g.addColorStop(1, 'rgba(165,23,28,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(4, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Paper talismans on the belt
    EnemyAnimator.poly(ctx, [-2, hipY - 4, 3, hipY - 4, 3, hipY + 8, -2, hipY + 8], '#c9a26a', INK, 0.8);
    EnemyAnimator.limb(ctx, -12, hipY - 2, 14, hipY - 2, 2.4, '#6b5a44');

    // Head jutting forward under wild hair, glowing red eyes
    const hx = 12;
    const hy = sh - 4;
    ctx.fillStyle = '#6f6469';
    ctx.beginPath();
    ctx.ellipse(hx, hy, 7, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = -2.6 + i * 0.38;
      const len = 12 + EnemyAnimator.hash(i + f * 0.1) * 8;
      EnemyAnimator.taper(ctx, hx + Math.cos(a) * 4, hy + Math.sin(a) * 4 - 2, hx + Math.cos(a) * len * 0.6 - 6, hy + Math.sin(a) * len * 0.6 - 4, hx + Math.cos(a) * len - 10, hy + Math.sin(a) * len + 2, 3.4, '#141312');
    }
    ctx.fillStyle = BLOOD_BRIGHT;
    ctx.beginPath();
    ctx.arc(hx + 3, hy - 1, 1.6, 0, Math.PI * 2);
    ctx.arc(hx + 7, hy - 1.5, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Front clawed arm (reaching)
    const reach = p.windup ? -10 : 0;
    EnemyAnimator.bent(ctx, 8, sh + 6, 18, sh + 16 + reach, 26 + p.s * 3, sh + 26 + reach * 2, 7, flesh);
    for (let i = 0; i < 3; i++) {
      EnemyAnimator.limb(ctx, 26 + p.s * 3, sh + 26 + reach * 2, 30 + p.s * 3 + i, sh + 31 + reach * 2 - i * 2, 1.4, INK);
    }
    EnemyAnimator.wraps(ctx, 18, sh + 16 + reach, 26 + p.s * 3, sh + 26 + reach * 2, 4, 2, '#6b5a44');

    // Blood mist
    const mist = p.windup || p.strike ? 'rgba(224,38,42,0.55)' : 'rgba(165,23,28,0.35)';
    EnemyAnimator.splatter(ctx, 2, (sh + hipY) * 0.5, 50, 40, p.strike ? 16 : 7, 83 + f, mist);
    EnemyAnimator.splatter(ctx, 0, -4, 46, 8, 5, 89 + f, 'rgba(26,24,23,0.5)');
  }

  // ───────────────────────────── 혈마 주술사 ENM_MAGE ─────────────────────────────
  // Floating sorcerer in purple/crimson talisman robes, long hair, blood-jade crystal staff.
  private static drawMage(ctx: CanvasRenderingContext2D, p: Pose, f: number): void {
    const sh = -78;
    const purple = '#3d2638';
    const purpleLight = '#5c3150';
    const crimson = '#7e1a2a';
    const flutter = Math.sin(f * 1.5) * 4;

    // Long hair streaming back
    for (let i = 0; i < 5; i++) {
      EnemyAnimator.taper(ctx, -2, sh - 12 + i * 2, -18 - i * 2, sh - 4 + flutter, -32 - i * 3, sh + 8 + i * 5 + flutter, 3.2, '#191718');
    }

    // Robe body (flowing, tattered hem, no feet touching ground)
    EnemyAnimator.poly(ctx, [-12, sh, 12, sh, 18, sh + 40, 24 + flutter, sh + 66, 12, sh + 60, 6, sh + 74, -2, sh + 62, -10, sh + 76, -16, sh + 60, -26 - flutter, sh + 64, -18, sh + 34], purple, INK);
    // Crimson inner layer & talisman strips with red runes
    EnemyAnimator.poly(ctx, [-4, sh + 4, 6, sh + 4, 8, sh + 56, 0, sh + 64, -6, sh + 54], crimson);
    for (let k = 0; k < 2; k++) {
      const x0 = k === 0 ? 10 : -12;
      EnemyAnimator.limb(ctx, x0, sh + 26, x0 + (k === 0 ? 6 : -6) + flutter * 0.4, sh + 62, 3.2, purpleLight);
      ctx.fillStyle = '#e0505a';
      for (let r = 0; r < 4; r++) {
        ctx.fillRect(x0 + (k === 0 ? 1 : -1) * (r * 1.4) - 0.8, sh + 32 + r * 7, 1.6, 2.4);
      }
    }
    // Sash
    EnemyAnimator.limb(ctx, -14, sh + 28, 15, sh + 28, 4, purpleLight);
    EnemyAnimator.taper(ctx, 4, sh + 28, 10 + flutter, sh + 40, 20 + flutter, sh + 50, 3.6, purpleLight);

    // Back sleeve (wide, torn)
    EnemyAnimator.poly(ctx, [-10, sh + 4, -26, sh + 22, -30 - flutter, sh + 36, -20, sh + 32, -14, sh + 20], purple, INK, 1.2);

    // Hood with pointed crest, gaunt glowing-eyed face
    EnemyAnimator.poly(ctx, [-10, sh + 2, -12, sh - 12, -6, sh - 24, 2, sh - 30, 8, sh - 22, 12, sh - 10, 12, sh + 2], '#2e1c2b', INK);
    EnemyAnimator.poly(ctx, [0, sh - 14, 10, sh - 13, 9, sh - 2, 3, sh + 1], '#8f8590');
    EnemyAnimator.limb(ctx, 4, sh - 10, 9, sh - 10, 1.6, '#f0c6c6');
    EnemyAnimator.limb(ctx, -6, sh - 22, 6, sh - 22, 1.4, '#a14a6a');

    // Front arm + staff with blood-jade crystal
    let sx: number;
    let sy: number;
    let tilt: number;
    if (p.windup) {
      sx = 18;
      sy = sh + 6;
      tilt = -0.15;
    } else if (p.strike) {
      sx = 24;
      sy = sh + 18;
      tilt = 0.45;
    } else {
      sx = 16;
      sy = sh + 22;
      tilt = 0.08;
    }
    EnemyAnimator.poly(ctx, [6, sh + 4, sx + 6, sy - 4, sx + 4, sy + 8, sx - 6, sy + 6, 2, sh + 18], purple, INK, 1.2);
    const topX = sx + Math.sin(tilt) * 46;
    const topY = sy - Math.cos(tilt) * 46;
    const botX = sx - Math.sin(tilt) * 40;
    const botY = sy + Math.cos(tilt) * 40;
    EnemyAnimator.limb(ctx, botX, botY, topX, topY, 3, '#2a1d1a');
    EnemyAnimator.limb(ctx, topX - 4, topY + 6, topX + 4, topY - 2, 1.4, '#2a1d1a');
    // Crystal
    const glow = p.windup || p.strike ? 1 : 0.55;
    const cg = ctx.createRadialGradient(topX, topY - 6, 0, topX, topY - 6, 16);
    cg.addColorStop(0, `rgba(255,120,130,${0.75 * glow})`);
    cg.addColorStop(1, 'rgba(165,23,28,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(topX, topY - 6, 16, 0, Math.PI * 2);
    ctx.fill();
    EnemyAnimator.poly(ctx, [topX, topY - 16, topX + 4, topY - 6, topX, topY + 1, topX - 4, topY - 6], '#b01e3a', INK, 1);
    EnemyAnimator.limb(ctx, topX - 1, topY - 12, topX + 1, topY - 7, 1, '#ff9aa6');

    // Swirling purple-crimson ink ribbons
    const rib = p.windup || p.strike ? 'rgba(126,26,42,0.6)' : 'rgba(92,49,80,0.45)';
    EnemyAnimator.taper(ctx, -20, sh + 70, 0 + flutter, sh + 52, 26, sh + 74, 4, rib);
    EnemyAnimator.taper(ctx, topX, topY - 10, topX - 14, topY - 24, topX - 4, topY - 36, 4, rib);
    EnemyAnimator.splatter(ctx, 0, sh + 40, 60, 60, 8, 101 + f, 'rgba(26,24,23,0.45)');
  }
}
