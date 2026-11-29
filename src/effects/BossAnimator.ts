import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { EnemyArchetypeId } from '@/data/enemies';

type BossKind = 'NONE' | 'LEFT_GUARD' | 'BLOOD_LORD';

const GOLD = '#c49a3c';

/**
 * Procedural ink-wash boss animator built from the concept art sheets.
 *
 * - BOSS_LEFT_GUARD (사파 좌호법 · 흑혈도): a broad, armored brute. Spiked shoulder plates, headband
 *   with topknot, studded belt, lamellar skirt, and a huge crimson cleaver-saber (흑혈도)
 *   wrapped in red ink swirls.
 * - BOSS_BLOOD_LORD (혈교 교주 · 천마혈존): a floating sect master with wild black hair, crimson robes
 *   with gold trim and wide torn sleeves. Four blood orbs orbit him, linked by crackling red lightning.
 *
 * Every frame is baked to a canvas once at construction. update() only toggles sprites and
 * redraws the pre-allocated Graphics, so it allocates nothing (Zero-GC).
 */
export class BossAnimator {
  public readonly root: Container;
  private readonly shadowGfx: Graphics;
  private readonly backFxGfx: Graphics;
  private readonly bodySprite: Sprite;
  private readonly flashSprite: Sprite;
  private readonly frontFxGfx: Graphics;

  // LEFT_GUARD frames: 0 IDLE_A, 1 IDLE_B, 2 STEP_A, 3 STEP_B, 4 WINDUP, 5 STRIKE
  private readonly guardFrames: Texture[] = [];
  private readonly guardFlash: Texture[] = [];
  // BLOOD_LORD frames: 0 FLOAT_A, 1 FLOAT_B, 2 CAST
  private readonly lordFrames: Texture[] = [];
  private readonly lordFlash: Texture[] = [];

  private kind: BossKind = 'NONE';
  private animTime = 0;
  private prevX = 0;
  private prevY = 0;
  private facingRight = true;

  // Hand offsets (relative to the feet anchor) for the Blood Lord lightning targets per pose
  private static readonly LORD_HAND_FLOAT_X = 64;
  private static readonly LORD_HAND_FLOAT_Y = -80;
  private static readonly LORD_HAND_CAST_X = 72;
  private static readonly LORD_HAND_CAST_Y = -146;

  constructor(parentLayer: Container) {
    this.root = new Container();
    this.shadowGfx = new Graphics();
    this.backFxGfx = new Graphics();
    this.frontFxGfx = new Graphics();

    this.bakeGuardFrames();
    this.bakeLordFrames();

    this.bodySprite = new Sprite(this.guardFrames[0]);
    this.flashSprite = new Sprite(this.guardFlash[0]);
    this.flashSprite.alpha = 0;

    this.root.addChild(this.shadowGfx);
    this.root.addChild(this.backFxGfx);
    this.root.addChild(this.bodySprite);
    this.root.addChild(this.flashSprite);
    this.root.addChild(this.frontFxGfx);
    this.root.visible = false;
    parentLayer.addChild(this.root);
  }

  public update(
    dt: number,
    active: boolean,
    id: EnemyArchetypeId | null,
    x: number,
    y: number,
    facingAngle: number,
    state: 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER',
    hpRatio: number,
    hitFlash: boolean
  ): void {
    const kind: BossKind = !active
      ? 'NONE'
      : id === 'BOSS_LEFT_GUARD'
        ? 'LEFT_GUARD'
        : id === 'BOSS_BLOOD_LORD'
          ? 'BLOOD_LORD'
          : 'NONE';

    if (kind === 'NONE') {
      this.root.visible = false;
      this.kind = 'NONE';
      return;
    }

    if (kind !== this.kind) {
      this.kind = kind;
      this.animTime = 0;
      this.prevX = x;
      this.prevY = y;
      if (kind === 'LEFT_GUARD') {
        this.bodySprite.anchor.set(0.5, 212 / 240);
        this.flashSprite.anchor.set(0.5, 212 / 240);
      } else {
        this.bodySprite.anchor.set(0.5, 222 / 260);
        this.flashSprite.anchor.set(0.5, 222 / 260);
      }
    }

    this.root.visible = true;
    this.animTime += dt;
    this.root.position.set(x, y);
    this.root.zIndex = y;

    const moved = Math.abs(x - this.prevX) + Math.abs(y - this.prevY) > 0.35;
    this.prevX = x;
    this.prevY = y;

    if (Math.abs(Math.cos(facingAngle)) > 0.15) {
      this.facingRight = Math.cos(facingAngle) >= 0;
    }
    const dirSign = this.facingRight ? 1 : -1;
    const phase2 = hpRatio <= 0.5;

    if (kind === 'LEFT_GUARD') {
      this.updateGuard(state, moved, dirSign, phase2);
      this.flashSprite.texture = this.guardFlash[this.guardFrameIndex];
    } else {
      this.updateLord(state, dirSign, phase2);
      this.flashSprite.texture = this.lordFlash[this.lordFrameIndex];
    }

    this.flashSprite.position.copyFrom(this.bodySprite.position);
    this.flashSprite.scale.copyFrom(this.bodySprite.scale);
    this.flashSprite.alpha = hitFlash ? 0.75 : 0;
  }

  // ───────────────────────────── LEFT GUARD runtime ─────────────────────────────
  private guardFrameIndex = 0;

  private updateGuard(
    state: 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER',
    moved: boolean,
    dirSign: number,
    phase2: boolean
  ): void {
    let idx: number;
    if (state === 'TELEGRAPH') idx = 4;
    else if (state === 'EXECUTE' || state === 'RECOVER') idx = 5;
    else if (moved) idx = 2 + (Math.floor(this.animTime * 6) % 2);
    else idx = Math.floor(this.animTime * 2.2) % 2;
    this.guardFrameIndex = idx;
    this.bodySprite.texture = this.guardFrames[idx];

    const breathe = idx < 2 ? Math.sin(this.animTime * 3) * 0.018 : 0;
    const stomp = idx === 2 || idx === 3 ? Math.abs(Math.sin(this.animTime * 18.85)) * 3 : 0;
    const shiver = state === 'TELEGRAPH' ? Math.sin(this.animTime * 90) * 1.2 : 0;
    this.bodySprite.position.set(shiver, -stomp);
    this.bodySprite.scale.set(dirSign * (1 - breathe * 0.5), 1 + breathe);

    // Ground shadow
    const sg = this.shadowGfx;
    sg.clear();
    sg.ellipse(0, 2, 48, 15);
    sg.fill({ color: 0x1a1817, alpha: 0.4 });

    // Crimson ink swirls coiling around the body (back half) — thicker in phase 2
    const bg = this.backFxGfx;
    bg.clear();
    const swirlW = phase2 ? 8 : 5;
    const swirlA = phase2 ? 0.7 : 0.45;
    for (let k = 0; k < 2; k++) {
      const a0 = this.animTime * (phase2 ? 2.4 : 1.5) + k * Math.PI;
      for (let s = 0; s <= 16; s++) {
        const a = a0 + s * 0.15;
        const px = Math.cos(a) * 66;
        const py = -78 + Math.sin(a) * 30 - s * 2.2 + Math.sin(this.animTime * 3 + s) * 2;
        if (s === 0) bg.moveTo(px, py);
        else bg.lineTo(px, py);
      }
      bg.stroke({ width: swirlW, color: 0x8f160e, alpha: swirlA, cap: 'round' });
    }

    // Front: thin black ink ribbon + telegraph glint along the raised saber
    const fg = this.frontFxGfx;
    fg.clear();
    const ra = -this.animTime * 1.8;
    for (let s = 0; s <= 10; s++) {
      const a = ra + s * 0.16;
      const px = Math.cos(a) * 58;
      const py = -40 + Math.abs(Math.sin(a)) * 16 + s * 1.4;
      if (s === 0) fg.moveTo(px, py);
      else fg.lineTo(px, py);
    }
    fg.stroke({ width: phase2 ? 3 : 2, color: 0x141211, alpha: 0.55, cap: 'round' });

    if (state === 'TELEGRAPH') {
      const pulse = 0.6 + Math.sin(this.animTime * 30) * 0.4;
      fg.circle(dirSign * -18, -164, 10 + pulse * 6);
      fg.fill({ color: 0xe03226, alpha: 0.25 * pulse });
      fg.circle(dirSign * -18, -164, 3);
      fg.fill({ color: 0xfff3e0, alpha: 0.9 * pulse });
    }
  }

  // ───────────────────────────── BLOOD LORD runtime ─────────────────────────────
  private lordFrameIndex = 0;

  private updateLord(
    state: 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER',
    dirSign: number,
    phase2: boolean
  ): void {
    const casting = state === 'TELEGRAPH' || state === 'EXECUTE';
    const idx = casting ? 2 : Math.floor(this.animTime * 2.6) % 2;
    this.lordFrameIndex = idx;
    this.bodySprite.texture = this.lordFrames[idx];

    const floatY = -10 + Math.sin(this.animTime * 2.2) * 5;
    this.bodySprite.position.set(0, floatY);
    this.bodySprite.scale.set(dirSign, 1);

    // Floating shadow shrinks as he rises
    const sg = this.shadowGfx;
    sg.clear();
    const shadowScale = 1 - (floatY + 15) * 0.02;
    sg.ellipse(0, 4, 50 * shadowScale, 12 * shadowScale);
    sg.fill({ color: 0x1a1817, alpha: 0.32 });
    sg.ellipse(0, 4, 30 * shadowScale, 6 * shadowScale);
    sg.fill({ color: 0x1a1817, alpha: 0.3 });

    const bg = this.backFxGfx;
    const fg = this.frontFxGfx;
    bg.clear();
    fg.clear();

    // Phase 2: pulsing blood-qi aura behind him
    if (phase2) {
      const pulse = 1 + Math.sin(this.animTime * 7) * 0.08;
      bg.ellipse(0, -100 + floatY, 76 * pulse, 104 * pulse);
      bg.fill({ color: 0x8f160e, alpha: 0.16 });
      bg.ellipse(0, -100 + floatY, 76 * pulse, 104 * pulse);
      bg.stroke({ width: 2, color: 0xb81d13, alpha: 0.4 });
    }

    const handX = casting ? BossAnimator.LORD_HAND_CAST_X : BossAnimator.LORD_HAND_FLOAT_X;
    const handY = (casting ? BossAnimator.LORD_HAND_CAST_Y : BossAnimator.LORD_HAND_FLOAT_Y) + floatY;

    const orbitSpeed = phase2 ? 1.9 : 1.1;
    const orbitRX = casting ? 98 : 88;
    const orbitRY = 52;
    const centerY = -104 + floatY;
    const flickerSeed = Math.floor(this.animTime * 16);

    for (let i = 0; i < 4; i++) {
      const a = this.animTime * orbitSpeed + i * (Math.PI * 0.5) + Math.PI * 0.25;
      const ox = Math.cos(a) * orbitRX;
      const oy = centerY + Math.sin(a) * orbitRY;
      // sin(a) < 0 → orb is on the far side of the orbit, drawn behind the body
      const g = Math.sin(a) < 0 ? bg : fg;

      // Lightning to the nearest hand (two bolts per orb in phase 2)
      const hx = ox < 0 ? -handX : handX;
      this.drawLightning(g, ox, oy, hx, handY, flickerSeed * 7 + i * 13);
      if (phase2) {
        const b = a + Math.PI * 0.5;
        this.drawLightning(
          g,
          ox,
          oy,
          Math.cos(b) * orbitRX,
          centerY + Math.sin(b) * orbitRY,
          flickerSeed * 11 + i * 5
        );
      }

      const glow = 1 + Math.sin(this.animTime * 9 + i * 1.7) * 0.12;
      g.circle(ox, oy, 16 * glow);
      g.fill({ color: 0xb81d13, alpha: 0.22 });
      g.circle(ox, oy, 9.5);
      g.fill({ color: 0xa3140d, alpha: 1 });
      g.stroke({ width: 1.6, color: 0x2a0606, alpha: 0.9 });
      g.circle(ox - 3, oy - 3, 3.2);
      g.fill({ color: 0xffb8aa, alpha: 0.85 });
    }
  }

  /** Jagged red lightning bolt between two points; deterministic jitter so it allocates nothing. */
  private drawLightning(
    g: Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    seed: number
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const segs = 6;

    for (let pass = 0; pass < 2; pass++) {
      g.moveTo(x0, y0);
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const r = BossAnimator.hash(seed + s) - 0.5;
        const off = r * 18;
        g.lineTo(x0 + dx * t + nx * off, y0 + dy * t + ny * off);
      }
      g.lineTo(x1, y1);
      if (pass === 0) g.stroke({ width: 3, color: 0xe03226, alpha: 0.45 });
      else g.stroke({ width: 1, color: 0xffe3dc, alpha: 0.9 });
    }
  }

  private static hash(n: number): number {
    const v = Math.sin(n * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  }

  // ───────────────────────────── Frame baking (init only) ─────────────────────────────

  private bakeGuardFrames(): void {
    for (let i = 0; i < 6; i++) {
      const c = this.drawGuardCanvas(i);
      this.guardFrames.push(Texture.from(c));
      this.guardFlash.push(Texture.from(BossAnimator.makeSilhouette(c, '#fff4ea')));
    }
  }

  private bakeLordFrames(): void {
    for (let i = 0; i < 3; i++) {
      const c = this.drawLordCanvas(i);
      this.lordFrames.push(Texture.from(c));
      this.lordFlash.push(Texture.from(BossAnimator.makeSilhouette(c, '#fff4ea')));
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

  /** Tapered brush stroke (thick at start, pointed at end) along a quadratic curve. */
  private static taper(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    qx: number,
    qy: number,
    x1: number,
    y1: number,
    w: number
  ): void {
    const dx = qx - x0;
    const dy = qy - y0;
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = (-dy / l) * w * 0.5;
    const ny = (dx / l) * w * 0.5;
    ctx.beginPath();
    ctx.moveTo(x0 + nx, y0 + ny);
    ctx.quadraticCurveTo(qx + nx * 0.6, qy + ny * 0.6, x1, y1);
    ctx.quadraticCurveTo(qx - nx * 0.6, qy - ny * 0.6, x0 - nx, y0 - ny);
    ctx.closePath();
    ctx.fill();
  }

  /** Seeded ink splatter so every frame of a boss shares the same spatter pattern. */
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
      const rx = BossAnimator.hash(seed + i * 3.1) - 0.5;
      const ry = BossAnimator.hash(seed + i * 7.7) - 0.5;
      const rr = BossAnimator.hash(seed + i * 1.3);
      ctx.beginPath();
      ctx.arc(cx + rx * spreadX, cy + ry * spreadY, 0.8 + rr * rr * 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * 사파 좌호법 · 흑혈도 — 300x240 canvas, feet anchor at (150, 212), drawn facing right.
   * frame: 0/1 idle breathing, 2/3 heavy stride, 4 windup (saber over shoulder), 5 strike (sweep).
   */
  private drawGuardCanvas(frame: number): HTMLCanvasElement {
    const W = 300;
    const H = 240;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const cx = 150;
    const gY = 212;

    let drop = 0;
    let lean = 0;
    let lFootX = -32;
    let rFootX = 30;
    let lFootY = 0;
    let rFootY = 0;
    let handX = 30;
    let handY = -64;
    let saberA = 0.62;
    let offFistX = -40;
    let offFistY = -62;

    switch (frame) {
      case 1:
        drop = 2;
        break;
      case 2:
        lFootX = -42;
        rFootX = 18;
        rFootY = -5;
        lean = 4;
        drop = 3;
        saberA = 0.7;
        break;
      case 3:
        lFootX = -20;
        lFootY = -5;
        rFootX = 40;
        lean = 4;
        drop = 3;
        saberA = 0.54;
        break;
      case 4:
        drop = 6;
        lean = -6;
        lFootX = -40;
        rFootX = 36;
        handX = 14;
        handY = -122;
        saberA = -2.25;
        offFistX = 34;
        offFistY = -80;
        break;
      case 5:
        drop = 10;
        lean = 10;
        lFootX = -46;
        rFootX = 42;
        handX = 40;
        handY = -84;
        saberA = 0.28;
        offFistX = -48;
        offFistY = -74;
        break;
    }

    const hipX = cx + lean * 0.5;
    const hipY = gY - 60 + drop;
    const shY = gY - 116 + drop;
    const shX = cx + lean;
    const headX = shX + 4;
    const headY = shY - 18;

    // 0. Background ink: crimson swirls + black spatter (수묵 혈기 소용돌이)
    ctx.fillStyle = 'rgba(143, 22, 14, 0.42)';
    BossAnimator.taper(ctx, cx - 70, gY - 30, cx - 96, gY - 110, cx - 46, gY - 176, 16);
    BossAnimator.taper(ctx, cx + 76, gY - 140, cx + 104, gY - 70, cx + 62, gY - 14, 14);
    ctx.fillStyle = 'rgba(20, 18, 17, 0.35)';
    BossAnimator.taper(ctx, cx - 58, gY - 6, cx - 100, gY - 30, cx - 120, gY - 70, 12);
    BossAnimator.splatter(ctx, cx, gY - 90, 220, 180, 34, 11, 'rgba(20, 18, 17, 0.8)');
    BossAnimator.splatter(ctx, cx + 40, gY - 60, 140, 120, 10, 29, 'rgba(143, 22, 14, 0.8)');

    // 1. Tattered robe tails hanging behind the armor
    ctx.fillStyle = '#1a1716';
    ctx.beginPath();
    ctx.moveTo(hipX - 26, hipY - 8);
    ctx.quadraticCurveTo(hipX - 58, hipY + 18, hipX - 66, hipY + 52);
    ctx.lineTo(hipX - 52, hipY + 44);
    ctx.lineTo(hipX - 50, hipY + 58);
    ctx.lineTo(hipX - 36, hipY + 46);
    ctx.lineTo(hipX - 28, hipY + 56);
    ctx.lineTo(hipX - 12, hipY + 30);
    ctx.closePath();
    ctx.fill();

    // 2. Legs: baggy trousers, plated greaves, heavy boots
    this.drawGuardLeg(ctx, hipX - 10, hipY, cx + lFootX, gY + lFootY, false);
    this.drawGuardLeg(ctx, hipX + 10, hipY, cx + rFootX, gY + rFootY, true);

    // 3. Lamellar armor skirt (갑주 치마)
    ctx.fillStyle = '#2a2624';
    ctx.strokeStyle = '#0d0c0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hipX - 30, hipY - 12);
    ctx.lineTo(hipX + 30, hipY - 12);
    ctx.lineTo(hipX + 42, hipY + 30);
    ctx.lineTo(hipX + 4, hipY + 26);
    ctx.lineTo(hipX - 2, hipY + 14);
    ctx.lineTo(hipX - 8, hipY + 26);
    ctx.lineTo(hipX - 42, hipY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(140, 130, 118, 0.45)';
    ctx.lineWidth = 1.2;
    for (let r = 0; r < 3; r++) {
      const ry = hipY - 2 + r * 10;
      const half = 32 + r * 4;
      ctx.beginPath();
      ctx.moveTo(hipX - half, ry);
      ctx.lineTo(hipX + half, ry);
      ctx.stroke();
      ctx.fillStyle = '#8c8276';
      for (let s = -3; s <= 3; s++) {
        ctx.beginPath();
        ctx.arc(hipX + s * (half / 3.4), ry + 4, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Off-hand arm (back) with spiked bracer & clenched fist
    this.drawGuardArm(ctx, shX - 30, shY + 10, cx + offFistX, gY + offFistY, false);

    // 5. Torso: broad black robe over armor
    ctx.fillStyle = '#252120';
    ctx.strokeStyle = '#0c0b0a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(shX - 40, shY);
    ctx.lineTo(shX + 40, shY);
    ctx.lineTo(hipX + 28, hipY - 10);
    ctx.lineTo(hipX - 28, hipY - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cross-collar folds and chest strap
    ctx.strokeStyle = '#3d3734';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(shX - 14, shY + 2);
    ctx.lineTo(shX + 8, shY + 30);
    ctx.moveTo(shX + 14, shY + 2);
    ctx.lineTo(shX - 2, shY + 22);
    ctx.stroke();
    ctx.strokeStyle = '#141211';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(shX + 30, shY + 4);
    ctx.lineTo(hipX - 22, hipY - 14);
    ctx.stroke();

    // 6. Studded belt with swirl buckle
    ctx.fillStyle = '#1e1b19';
    ctx.strokeStyle = '#0a0908';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(hipX - 31, hipY - 20, 62, 13, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8c8276';
    for (let s = -5; s <= 5; s++) {
      if (s === 0) continue;
      ctx.beginPath();
      ctx.arc(hipX + s * 5.4, hipY - 13.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3a3431';
    ctx.beginPath();
    ctx.arc(hipX, hipY - 13.5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8c8276';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(hipX, hipY - 13.5, 3.5, 0, Math.PI * 1.5);
    ctx.stroke();

    // 7. Neck scarf with trailing tails
    ctx.fillStyle = '#161413';
    BossAnimator.taper(ctx, shX - 8, shY - 2, shX - 34, shY - 8, shX - 62, shY + 6, 9);
    BossAnimator.taper(ctx, shX - 8, shY + 2, shX - 30, shY + 8, shX - 54, shY + 24, 7);
    ctx.beginPath();
    ctx.ellipse(shX + 2, shY - 3, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 8. Head: heavy jaw, glare, headband, topknot with streaming hair
    ctx.fillStyle = '#12100f';
    BossAnimator.taper(ctx, headX - 8, headY - 14, headX - 36, headY - 24, headX - 64, headY - 12, 9);
    BossAnimator.taper(ctx, headX - 8, headY - 10, headX - 32, headY - 6, headX - 56, headY + 4, 7);
    ctx.beginPath();
    ctx.arc(headX - 5, headY - 18, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b39376';
    ctx.strokeStyle = '#2a211b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(headX, headY, 12.5, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Jaw shadow / stubble
    ctx.fillStyle = 'rgba(40, 30, 24, 0.35)';
    ctx.beginPath();
    ctx.ellipse(headX + 2, headY + 8, 10, 6, 0, 0, Math.PI);
    ctx.fill();
    // Heavy brows & glaring eyes
    ctx.strokeStyle = '#0e0c0b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(headX - 7, headY - 6);
    ctx.lineTo(headX - 1, headY - 3);
    ctx.moveTo(headX + 10, headY - 6);
    ctx.lineTo(headX + 4, headY - 3);
    ctx.stroke();
    ctx.fillStyle = '#f2e9dc';
    ctx.fillRect(headX - 6, headY - 2, 4.5, 2);
    ctx.fillRect(headX + 4, headY - 2, 4.5, 2);
    ctx.fillStyle = '#0e0c0b';
    ctx.fillRect(headX - 3.5, headY - 2, 1.6, 2);
    ctx.fillRect(headX + 6.5, headY - 2, 1.6, 2);
    // Scowl
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(headX - 3, headY + 8);
    ctx.quadraticCurveTo(headX + 2, headY + 6, headX + 7, headY + 8);
    ctx.stroke();
    // Headband with crest + fluttering tails
    ctx.fillStyle = '#161413';
    ctx.fillRect(headX - 13, headY - 13, 26, 6);
    ctx.fillStyle = '#5a4f47';
    ctx.fillRect(headX - 1, headY - 12.5, 6, 5);
    ctx.fillStyle = '#161413';
    BossAnimator.taper(ctx, headX - 12, headY - 10, headX - 30, headY - 2, headX - 46, headY + 10, 5);

    // 9. Spiked shoulder pauldrons (견갑)
    this.drawPauldron(ctx, shX - 34, shY + 2, -1);
    this.drawPauldron(ctx, shX + 34, shY + 2, 1);

    // 10. Saber arm + 흑혈도 (great crimson saber); fist drawn over the grip
    const hx = cx + handX;
    const hy = gY + handY;
    this.drawGuardArm(ctx, shX + 32, shY + 10, hx, hy, true);
    this.drawGreatSaber(ctx, hx, hy, saberA);
    ctx.fillStyle = '#a3866b';
    ctx.strokeStyle = '#2a211b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    return canvas;
  }

  private drawGuardLeg(
    ctx: CanvasRenderingContext2D,
    hipX: number,
    hipY: number,
    footX: number,
    footY: number,
    front: boolean
  ): void {
    const kneeX = (hipX + footX) * 0.5 + (front ? 6 : -6);
    const kneeY = (hipY + footY) * 0.5 - 2;

    ctx.strokeStyle = '#211e1c';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    ctx.strokeStyle = '#2f2a27';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(footX, footY - 6);
    ctx.stroke();
    // Greave plate bands
    ctx.strokeStyle = 'rgba(140, 130, 118, 0.5)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const px = kneeX + (footX - kneeX) * t;
      const py = kneeY + (footY - 6 - kneeY) * t;
      ctx.beginPath();
      ctx.moveTo(px - 7, py);
      ctx.lineTo(px + 7, py);
      ctx.stroke();
    }
    // Knee guard
    ctx.fillStyle = '#3a3431';
    ctx.beginPath();
    ctx.arc(kneeX, kneeY, 7, 0, Math.PI * 2);
    ctx.fill();

    // Boot
    ctx.fillStyle = '#100e0d';
    ctx.beginPath();
    ctx.ellipse(footX + (front ? 5 : -3), footY - 2, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawGuardArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    hx: number,
    hy: number,
    front: boolean
  ): void {
    const ex = (sx + hx) * 0.5 + (front ? 8 : -8);
    const ey = (sy + hy) * 0.5 + 8;

    ctx.strokeStyle = '#24201e';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Engraved bracer (완갑) with spikes
    ctx.strokeStyle = '#34302c';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(140, 130, 118, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(ex + (hx - ex) * 0.3, ey + (hy - ey) * 0.3 - 4);
    ctx.quadraticCurveTo(ex + (hx - ex) * 0.5 + 4, ey + (hy - ey) * 0.5, ex + (hx - ex) * 0.7, ey + (hy - ey) * 0.7 + 3);
    ctx.stroke();

    const dx = hx - ex;
    const dy = hy - ey;
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / l;
    const ny = dx / l;
    ctx.fillStyle = '#4a433e';
    for (let i = 1; i <= 3; i++) {
      const t = 0.2 + i * 0.2;
      const bx = ex + dx * t + nx * 7;
      const by = ey + dy * t + ny * 7;
      ctx.beginPath();
      ctx.moveTo(bx - (dx / l) * 2.5, by - (dy / l) * 2.5);
      ctx.lineTo(bx + nx * 7, by + ny * 7);
      ctx.lineTo(bx + (dx / l) * 2.5, by + (dy / l) * 2.5);
      ctx.closePath();
      ctx.fill();
    }

    if (!front) {
      ctx.fillStyle = '#a3866b';
      ctx.strokeStyle = '#2a211b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawPauldron(ctx: CanvasRenderingContext2D, x: number, y: number, side: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(side * 0.28);

    // Spikes along the top edge
    ctx.fillStyle = '#2d2926';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 9 - 3.5, -9);
      ctx.lineTo(i * 9 + side * 3, -22 + Math.abs(i) * 4);
      ctx.lineTo(i * 9 + 3.5, -9);
      ctx.closePath();
      ctx.fill();
    }

    const grad = ctx.createLinearGradient(0, -14, 0, 14);
    grad.addColorStop(0, '#4a4440');
    grad.addColorStop(1, '#151312');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#0a0908';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 14, 0, Math.PI, 0);
    ctx.quadraticCurveTo(18, 14, 0, 14);
    ctx.quadraticCurveTo(-18, 14, -22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Engraved cloud swirl (운문)
    ctx.strokeStyle = 'rgba(160, 150, 136, 0.6)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 1, 6, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1.5, 1, 2.8, Math.PI, Math.PI * 2.6);
    ctx.stroke();
    ctx.fillStyle = '#8c8276';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 8, 10, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 흑혈도: broad crimson cleaver-saber with dark spine, notched back, ring pommel and red grip. */
  private drawGreatSaber(ctx: CanvasRenderingContext2D, hx: number, hy: number, angle: number): void {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angle);
    const L = 104;

    // Grip (red wrap) and ring pommel
    ctx.strokeStyle = '#7a1610';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.strokeStyle = '#1a0806';
    ctx.lineWidth = 1.4;
    for (let x = -22; x < 6; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, -3.5);
      ctx.lineTo(x + 3, 3.5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#2a2522';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(-31, 0, 5, 0, Math.PI * 2);
    ctx.stroke();

    // Guard
    ctx.fillStyle = '#3b332d';
    ctx.strokeStyle = '#0c0a09';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(10, 0, 4.5, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Blade body
    const grad = ctx.createLinearGradient(0, -10, 0, 18);
    grad.addColorStop(0, '#3a0705');
    grad.addColorStop(0.45, '#9c170e');
    grad.addColorStop(1, '#cc3a2c');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#1a0504';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, -6);
    ctx.lineTo(70, -8);
    ctx.lineTo(76, -13);
    ctx.lineTo(82, -9);
    ctx.lineTo(L, -6);
    ctx.quadraticCurveTo(L + 3, 4, L - 12, 16);
    ctx.quadraticCurveTo(54, 24, 14, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark spine and blood groove
    ctx.strokeStyle = '#120403';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(15, -4);
    ctx.lineTo(68, -6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(26, 5, 4, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(20, 1);
    ctx.quadraticCurveTo(56, 4, 86, 1);
    ctx.stroke();

    // Edge highlight
    ctx.strokeStyle = 'rgba(255, 214, 200, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(18, 9);
    ctx.quadraticCurveTo(54, 21, L - 13, 14);
    ctx.stroke();

    // Dried blood blotches and drips
    ctx.fillStyle = 'rgba(40, 4, 3, 0.55)';
    ctx.beginPath();
    ctx.ellipse(44, 6, 7, 3.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(80, 4, 5, 2.5, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(143, 22, 14, 0.85)';
    BossAnimator.taper(ctx, 60, 18, 61, 23, 62, 30, 3);
    BossAnimator.taper(ctx, 86, 14, 87, 19, 88, 25, 2.5);

    // Engraved swirl near the guard
    ctx.strokeStyle = 'rgba(255, 190, 170, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(24, 2, 3.5, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 혈교 교주 · 천마혈존 — 260x260 canvas, feet anchor at (130, 222), front-facing, floating.
   * frame: 0/1 float (sleeve & hair flutter variants), 2 cast (arms raised wide).
   */
  private drawLordCanvas(frame: number): HTMLCanvasElement {
    const W = 260;
    const H = 260;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const cx = 130;
    const feetY = 222;
    const casting = frame === 2;
    const flutter = frame === 1 ? 4 : 0;

    const handOffX = casting ? BossAnimator.LORD_HAND_CAST_X : BossAnimator.LORD_HAND_FLOAT_X;
    const handY = feetY + (casting ? BossAnimator.LORD_HAND_CAST_Y : BossAnimator.LORD_HAND_FLOAT_Y);

    const headY = 62;
    const shY = 90;
    const waistY = 132;
    const hemY = 204;

    // 0. Background ink wash & crimson mist
    ctx.fillStyle = 'rgba(20, 18, 17, 0.3)';
    BossAnimator.taper(ctx, cx - 40, hemY - 10, cx - 80, hemY + 10, cx - 110, hemY - 20, 22);
    BossAnimator.taper(ctx, cx + 40, hemY - 6, cx + 84, hemY + 16, cx + 112, hemY - 10, 18);
    BossAnimator.taper(ctx, cx - 70, shY + 60, cx - 104, shY + 90, cx - 96, shY + 130, 26);
    ctx.fillStyle = 'rgba(143, 22, 14, 0.3)';
    BossAnimator.taper(ctx, cx + 60, shY - 30, cx + 104, shY + 10, cx + 90, shY + 70, 14);
    BossAnimator.taper(ctx, cx - 60, shY - 40, cx - 100, shY - 4, cx - 94, shY + 40, 12);
    BossAnimator.splatter(ctx, cx, 130, 240, 220, 40, 71, 'rgba(20, 18, 17, 0.75)');

    // 1. Wild black hair flowing behind
    ctx.fillStyle = '#100e0e';
    const hf = flutter;
    // Wind-lifted crown strands, then heavy locks streaming sideways and down past the waist
    BossAnimator.taper(ctx, cx - 4, headY - 14, cx - 36, headY - 32, cx - 66 - hf, headY - 16, 12);
    BossAnimator.taper(ctx, cx + 4, headY - 14, cx + 34, headY - 30, cx + 60, headY - 22 + hf, 10);
    BossAnimator.taper(ctx, cx - 6, headY - 10, cx - 46, headY - 12, cx - 74, headY + 16 + hf, 16);
    BossAnimator.taper(ctx, cx - 6, headY - 4, cx - 50, headY + 18, cx - 66 - hf, headY + 66, 18);
    BossAnimator.taper(ctx, cx - 6, headY, cx - 30, headY + 46, cx - 42, headY + 100 + hf, 14);
    BossAnimator.taper(ctx, cx + 6, headY - 10, cx + 44, headY - 16, cx + 72, headY + 8 - hf, 14);
    BossAnimator.taper(ctx, cx + 6, headY - 4, cx + 48, headY + 16, cx + 64 + hf, headY + 60, 16);
    BossAnimator.taper(ctx, cx + 6, headY + 2, cx + 30, headY + 44, cx + 40, headY + 92 - hf, 12);
    // Thin stray wisps for a brushy edge
    BossAnimator.taper(ctx, cx - 20, headY - 6, cx - 60, headY - 4, cx - 88, headY + 30, 4);
    BossAnimator.taper(ctx, cx + 20, headY - 6, cx + 58, headY - 8, cx + 86, headY + 22, 4);
    BossAnimator.taper(ctx, cx - 24, headY + 20, cx - 58, headY + 50, cx - 80, headY + 96, 4);
    ctx.beginPath();
    ctx.arc(cx, headY - 4, 15, 0, Math.PI * 2);
    ctx.fill();

    // 2. Lower robe: crimson-to-black skirt with jagged ink hem
    const robeGrad = ctx.createLinearGradient(0, waistY, 0, hemY + 10);
    robeGrad.addColorStop(0, '#5c1215');
    robeGrad.addColorStop(0.6, '#3a0b0d');
    robeGrad.addColorStop(1, '#150909');
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = '#0d0606';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 24, waistY);
    ctx.lineTo(cx + 24, waistY);
    ctx.quadraticCurveTo(cx + 44, hemY - 40, cx + 60 + flutter, hemY - 4);
    ctx.lineTo(cx + 48, hemY - 8);
    ctx.lineTo(cx + 42, hemY + 6);
    ctx.lineTo(cx + 28, hemY - 4);
    ctx.lineTo(cx + 16, hemY + 4);
    ctx.lineTo(cx - 4, hemY - 2);
    ctx.lineTo(cx - 18, hemY + 6);
    ctx.lineTo(cx - 30, hemY - 4);
    ctx.lineTo(cx - 44, hemY + 8);
    ctx.lineTo(cx - 50, hemY - 6);
    ctx.lineTo(cx - 64 - flutter, hemY - 2);
    ctx.quadraticCurveTo(cx - 44, hemY - 40, cx - 24, waistY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Black front panel with gold flame embroidery
    ctx.fillStyle = '#140c0c';
    ctx.beginPath();
    ctx.moveTo(cx - 9, waistY);
    ctx.lineTo(cx + 9, waistY);
    ctx.lineTo(cx + 16, hemY);
    ctx.lineTo(cx - 16, hemY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 9, waistY);
    ctx.lineTo(cx - 16, hemY);
    ctx.moveTo(cx + 9, waistY);
    ctx.lineTo(cx + 16, hemY);
    ctx.stroke();
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 3; i++) {
      const fy = waistY + 20 + i * 18;
      ctx.beginPath();
      ctx.moveTo(cx - 5, fy + 8);
      ctx.quadraticCurveTo(cx - 6, fy, cx, fy - 6);
      ctx.quadraticCurveTo(cx + 2, fy + 2, cx + 5, fy + 8);
      ctx.stroke();
    }
    // Gold side trims on the skirt
    ctx.strokeStyle = 'rgba(196, 154, 60, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + 22, waistY + 4);
    ctx.quadraticCurveTo(cx + 40, hemY - 40, cx + 52, hemY - 8);
    ctx.moveTo(cx - 22, waistY + 4);
    ctx.quadraticCurveTo(cx - 40, hemY - 40, cx - 54, hemY - 6);
    ctx.stroke();

    // 3. Boots dangling (floating, toes down)
    ctx.fillStyle = '#120c0c';
    BossAnimator.taper(ctx, cx - 10, hemY - 6, cx - 11, feetY - 10, cx - 9, feetY, 11);
    BossAnimator.taper(ctx, cx + 10, hemY - 6, cx + 12, feetY - 12, cx + 11, feetY - 2, 11);

    // 4. Torso & cross-collar with gold trim
    ctx.fillStyle = '#5c1215';
    ctx.strokeStyle = '#0d0606';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 25, shY);
    ctx.lineTo(cx + 25, shY);
    ctx.lineTo(cx + 22, waistY);
    ctx.lineTo(cx - 22, waistY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1a0b0b';
    ctx.beginPath();
    ctx.moveTo(cx - 10, shY - 4);
    ctx.lineTo(cx + 10, shY - 4);
    ctx.lineTo(cx, shY + 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 12, shY - 4);
    ctx.lineTo(cx + 6, waistY - 6);
    ctx.moveTo(cx + 12, shY - 4);
    ctx.lineTo(cx - 1, shY + 22);
    ctx.stroke();

    // 5. Waist sash with gold border & hanging tassels
    ctx.fillStyle = '#3a0b0d';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 26, waistY - 8, 52, 13, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a0b0d';
    BossAnimator.taper(ctx, cx - 4, waistY + 4, cx - 6, waistY + 22, cx - 10 - flutter, waistY + 40, 7);
    BossAnimator.taper(ctx, cx + 4, waistY + 4, cx + 7, waistY + 22, cx + 9 + flutter, waistY + 36, 6);

    // 6. Wide crimson sleeves flaring outward, torn into ink at the cuffs
    this.drawLordSleeve(ctx, cx, shY, -1, cx - handOffX, handY, casting, flutter);
    this.drawLordSleeve(ctx, cx, shY, 1, cx + handOffX, handY, casting, flutter);

    // 7. High gold-edged stand collar
    ctx.fillStyle = '#4a0f12';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.8;
    for (let side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 6, shY - 2);
      ctx.lineTo(cx + side * 24, headY + 4);
      ctx.lineTo(cx + side * 20, shY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 8. Face: pale, sharp glare with blood-red glint, hair framing
    ctx.fillStyle = '#dac3ae';
    ctx.strokeStyle = '#2a1d18';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 10, headY - 8);
    ctx.quadraticCurveTo(cx - 12, headY + 8, cx, headY + 15);
    ctx.quadraticCurveTo(cx + 12, headY + 8, cx + 10, headY - 8);
    ctx.quadraticCurveTo(cx, headY - 14, cx - 10, headY - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(80, 40, 40, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx - 7, headY + 4, 3, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 7, headY + 4, 3, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Brows & eyes
    ctx.strokeStyle = '#0e0b0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, headY - 4);
    ctx.lineTo(cx - 2, headY - 1.5);
    ctx.moveTo(cx + 8, headY - 4);
    ctx.lineTo(cx + 2, headY - 1.5);
    ctx.stroke();
    ctx.fillStyle = '#0e0b0b';
    ctx.beginPath();
    ctx.ellipse(cx - 4.5, headY + 1.5, 2.8, 1.2, 0.2, 0, Math.PI * 2);
    ctx.ellipse(cx + 4.5, headY + 1.5, 2.8, 1.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0261a';
    ctx.beginPath();
    ctx.arc(cx - 4, headY + 1.5, 0.9, 0, Math.PI * 2);
    ctx.arc(cx + 4, headY + 1.5, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a2a24';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx - 3, headY + 10);
    ctx.lineTo(cx + 3, headY + 10);
    ctx.stroke();
    // Bangs and long front strands
    ctx.fillStyle = '#100e0e';
    BossAnimator.taper(ctx, cx - 2, headY - 16, cx - 10, headY - 8, cx - 12, headY + 6, 8);
    BossAnimator.taper(ctx, cx + 2, headY - 16, cx + 10, headY - 8, cx + 13, headY + 4, 7);
    BossAnimator.taper(ctx, cx - 10, headY - 4, cx - 16, headY + 24, cx - 20, shY + 30, 6);
    BossAnimator.taper(ctx, cx + 10, headY - 4, cx + 17, headY + 24, cx + 21, shY + 26, 6);

    return canvas;
  }

  private drawLordSleeve(
    ctx: CanvasRenderingContext2D,
    cx: number,
    shY: number,
    side: number,
    hx: number,
    hy: number,
    casting: boolean,
    flutter: number
  ): void {
    const shX = cx + side * 22;
    const drape = casting ? 52 : 40;

    // Sleeve body
    const grad = ctx.createLinearGradient(shX, shY, hx, hy + drape);
    grad.addColorStop(0, '#5c1215');
    grad.addColorStop(0.7, '#3d0b0e');
    grad.addColorStop(1, '#170909');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#0d0606';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(shX - side * 2, shY - 4);
    ctx.quadraticCurveTo((shX + hx) * 0.5, Math.min(shY, hy) - 10, hx + side * 6, hy - 14);
    ctx.lineTo(hx + side * 16, hy + 8);
    ctx.lineTo(hx + side * 10, hy + drape * 0.55);
    ctx.lineTo(hx + side * 18 + side * flutter, hy + drape);
    ctx.lineTo(hx + side * 2, hy + drape * 0.8);
    ctx.lineTo(hx - side * 6, hy + drape + 4);
    ctx.lineTo(hx - side * 14, hy + drape * 0.7);
    ctx.quadraticCurveTo((shX + hx) * 0.5, shY + 40, shX - side * 2, shY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold cuff and shoulder trims
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hx + side * 6, hy - 14);
    ctx.lineTo(hx + side * 16, hy + 8);
    ctx.stroke();
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(shX, shY + 4);
    ctx.quadraticCurveTo((shX + hx) * 0.5, Math.min(shY, hy) + 2, hx + side * 2, hy - 6);
    ctx.stroke();

    // Torn ink wisps trailing from the sleeve
    ctx.fillStyle = 'rgba(16, 12, 12, 0.85)';
    BossAnimator.taper(ctx, hx + side * 12, hy + drape * 0.6, hx + side * 30, hy + drape * 0.8, hx + side * 40 + side * flutter, hy + drape + 14, 6);
    BossAnimator.taper(ctx, hx - side * 4, hy + drape * 0.9, hx + side * 4, hy + drape + 18, hx + side * 10, hy + drape + 32, 5);

    // Pale clawed hand
    ctx.fillStyle = '#d6bfaa';
    ctx.strokeStyle = '#2a1d18';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#d6bfaa';
    ctx.lineWidth = 2;
    for (let f = -2; f <= 2; f++) {
      const a = (casting ? -Math.PI * 0.5 : Math.PI * 0.5) + f * 0.35 + side * 0.4;
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(a) * 4, hy + Math.sin(a) * 4);
      ctx.lineTo(hx + Math.cos(a) * 11, hy + Math.sin(a) * 11);
      ctx.stroke();
    }
  }
}
