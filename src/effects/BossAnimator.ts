import { Container, Graphics, Rectangle, Sprite, Texture, TextureSource } from 'pixi.js';
import type { EnemyArchetypeId } from '@/data/enemies';
import {
  BossAnchors,
  BossClip,
  BossSheetSpec,
  GUARD_SHEET,
  LORD_SHEET,
  buildBossSheet,
} from './BossSpritePainter';

type BossKind = 'NONE' | 'LEFT_GUARD' | 'BLOOD_LORD' | 'SWORD_SAINT' | 'IMPERIAL_CHIEF';

/** Minimal view of the boss the animator needs (structurally matches EnemyInstance). */
export interface BossRenderView {
  active: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  facingAngle: number;
  state: 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER';
  stateTimer: number;
  hitFlashTimer: number;
  stunTimer: number;
  def: {
    id: EnemyArchetypeId;
    isBoss?: boolean;
    telegraphTime: number;
    executeTime: number;
    recoverTime: number;
  };
}

const IDLE_FPS = 5;
const WALK_FPS = 9;
const LORD_FLOAT_FPS = 7;
const STUN_FPS = 3;
const DEATH_FPS = 7;
/** Phase-2 awakening roar: seconds per frame of the 3-frame clip. */
const ROAR_FRAME_TIME: readonly number[] = [0.16, 0.5, 0.34];
const ROAR_TIME = ROAR_FRAME_TIME[0] + ROAR_FRAME_TIME[1] + ROAR_FRAME_TIME[2];
/** After the fall the body lies still, then fades out. */
const DEATH_HOLD = 0.7;
const DEATH_FADE = 0.9;

interface BossSheetTextures {
  kind: BossKind;
  spec: BossSheetSpec;
  frames: Texture[];
  flash: Texture[];
  anchors: BossAnchors;
  sources: TextureSource[];
}

/**
 * Ink-wash boss animator (docs/concept/boss-*.jpg), using the same skeleton rig as the regular
 * enemies (BossSpritePainter):
 *
 * - 사파 좌호법 · 흑혈도: idle 4 · walk 8 · wind-up 3 · dash cleave 4 · recover 2 · stun 2 ·
 *   phase-2 roar 3 · death 5, wrapped in crimson ink swirls that thicken below 50% HP.
 * - 혈교 교주 · 천마혈존: float 8 · cast 3 · release 3 · recover 2 · stun 2 · awakening 3 · death 5,
 *   with four orbiting blood orbs linked to his hands by red lightning.
 *
 * Only the sheet of the boss about to appear is kept in memory (prepare()). update() swaps
 * textures and redraws pre-allocated Graphics, so it allocates nothing (Zero-GC).
 */
export class BossAnimator {
  public readonly root: Container;
  private readonly shadowGfx: Graphics;
  private readonly backFxGfx: Graphics;
  private readonly bodySprite: Sprite;
  private readonly flashSprite: Sprite;
  private readonly frontFxGfx: Graphics;

  private sheet: BossSheetTextures | null = null;

  private kind: BossKind = 'NONE';
  private animTime = 0;
  private clipTime = 0;
  private prevX = 0;
  private prevY = 0;
  private facingRight = true;
  private tracked: BossRenderView | null = null;

  private roarDone = false;
  private roarAge = -1;
  private deathAge = -1;
  private frame = 0;

  constructor(parentLayer: Container) {
    this.root = new Container();
    this.shadowGfx = new Graphics();
    this.backFxGfx = new Graphics();
    this.frontFxGfx = new Graphics();
    this.bodySprite = new Sprite(Texture.EMPTY);
    this.flashSprite = new Sprite(Texture.EMPTY);
    this.flashSprite.alpha = 0;

    this.root.addChild(this.shadowGfx);
    this.root.addChild(this.backFxGfx);
    this.root.addChild(this.bodySprite);
    this.root.addChild(this.flashSprite);
    this.root.addChild(this.frontFxGfx);
    this.root.visible = false;
    parentLayer.addChild(this.root);
  }

  /**
   * Builds the sprite sheet for the boss of the coming chapter (call when a chapter loads, so the
   * ~0.15 s paint happens behind the transition) and frees the other boss's sheet.
   */
  public prepare(id: EnemyArchetypeId | null | undefined): void {
    const kind = BossAnimator.kindOf(id);
    if (kind === 'NONE' || (this.sheet && this.sheet.kind === kind)) return;
    this.releaseSheet();
    const isFloating = kind === 'BLOOD_LORD' || kind === 'SWORD_SAINT';
    const spec = isFloating ? LORD_SHEET : GUARD_SHEET;
    const built = buildBossSheet(spec, isFloating);
    const src = Texture.from(built.canvas).source;
    const flashCanvas = BossAnimator.makeFlashSheet(built.canvas, spec);
    const flashSrc = Texture.from(flashCanvas).source;
    const frames: Texture[] = [];
    const flash: Texture[] = [];
    for (let i = 0; i < spec.frameCount; i++) {
      const rect = new Rectangle((i % spec.cols) * spec.cellW, Math.floor(i / spec.cols) * spec.cellH, spec.cellW, spec.cellH);
      frames.push(new Texture({ source: src, frame: rect }));
      if (i < spec.liveFrames) flash.push(new Texture({ source: flashSrc, frame: rect.clone() }));
    }
    this.sheet = { kind, spec, frames, flash, anchors: built.anchors, sources: [src, flashSrc] };
    this.bodySprite.anchor.set(spec.footX / spec.cellW, spec.footY / spec.cellH);
    this.flashSprite.anchor.set(spec.footX / spec.cellW, spec.footY / spec.cellH);
    // Distinct faction palette tints for branched final bosses (gold orthodox vs purple imperial)
    this.bodySprite.tint =
      kind === 'SWORD_SAINT' ? 0xffe8b5 : kind === 'IMPERIAL_CHIEF' ? 0xd2b8f5 : 0xffffff;
  }

  /** Hides the boss and drops any death animation in progress (new chapter / restart). */
  public clear(): void {
    this.tracked = null;
    this.kind = 'NONE';
    this.deathAge = -1;
    this.root.visible = false;
  }

  public update(dt: number, boss: BossRenderView | null): void {
    this.animTime += dt;

    // A boss that just fell (still the same instance, now inactive with no HP) starts its death clip
    if (this.tracked && this.deathAge < 0 && (!boss || !boss.active || boss !== this.tracked)) {
      const t = this.tracked;
      if (!t.active && t.hp <= 0 && t.def.isBoss) {
        this.deathAge = 0;
      } else {
        this.clear();
        return;
      }
    }

    if (this.deathAge >= 0) {
      this.updateDeath(dt);
      return;
    }

    const kind = boss && boss.active && boss.def.isBoss ? BossAnimator.kindOf(boss.def.id) : 'NONE';
    if (kind === 'NONE' || !boss) {
      this.tracked = null;
      this.kind = 'NONE';
      this.root.visible = false;
      return;
    }
    if (!this.sheet || this.sheet.kind !== kind) this.prepare(boss.def.id);
    const sheet = this.sheet!;

    if (kind !== this.kind || boss !== this.tracked) {
      this.kind = kind;
      this.tracked = boss;
      this.clipTime = 0;
      this.prevX = boss.x;
      this.prevY = boss.y;
      this.roarDone = boss.hp / boss.maxHp <= 0.5;
      this.roarAge = -1;
    }

    this.root.visible = true;
    this.root.alpha = 1;
    this.root.position.set(boss.x, boss.y);
    this.root.zIndex = boss.y;

    const moved = Math.abs(boss.x - this.prevX) + Math.abs(boss.y - this.prevY) > 0.35;
    this.prevX = boss.x;
    this.prevY = boss.y;
    if (Math.abs(Math.cos(boss.facingAngle)) > 0.15) {
      this.facingRight = Math.cos(boss.facingAngle) >= 0;
    }
    const dir = this.facingRight ? 1 : -1;
    const hpRatio = boss.hp / boss.maxHp;
    const phase2 = hpRatio <= 0.5;

    // Phase-2 awakening plays once, as soon as he is free to (not mid-attack)
    if (phase2 && !this.roarDone && (boss.state === 'CHASE' || boss.state === 'RECOVER')) {
      this.roarDone = true;
      this.roarAge = 0;
    }
    if (this.roarAge >= 0) {
      this.roarAge += dt;
      if (this.roarAge >= ROAR_TIME || boss.state === 'TELEGRAPH' || boss.state === 'EXECUTE') this.roarAge = -1;
    }

    const clips = sheet.spec.clips;
    const isFloating = kind === 'BLOOD_LORD' || kind === 'SWORD_SAINT';
    let frame: number;
    if (boss.stunTimer > 0) {
      frame = clips.STUN.start + (Math.floor(this.animTime * STUN_FPS) & 1);
    } else if (boss.state === 'TELEGRAPH') {
      frame = BossAnimator.progress(clips, 'WINDUP', boss.stateTimer, boss.def.telegraphTime);
    } else if (boss.state === 'EXECUTE') {
      frame = BossAnimator.progress(clips, 'STRIKE', boss.stateTimer, boss.def.executeTime);
    } else if (this.roarAge >= 0) {
      const a = this.roarAge;
      frame = clips.ROAR.start + (a < ROAR_FRAME_TIME[0] ? 0 : a < ROAR_FRAME_TIME[0] + ROAR_FRAME_TIME[1] ? 1 : 2);
    } else if (boss.state === 'RECOVER') {
      frame = BossAnimator.progress(clips, 'RECOVER', boss.stateTimer, boss.def.recoverTime);
    } else if (!isFloating && moved) {
      this.clipTime += dt * WALK_FPS;
      frame = clips.WALK.start + (Math.floor(this.clipTime) % clips.WALK.count);
    } else {
      this.clipTime += dt * (isFloating ? LORD_FLOAT_FPS : IDLE_FPS);
      frame = clips.IDLE.start + (Math.floor(this.clipTime) % clips.IDLE.count);
    }
    this.frame = frame;
    this.bodySprite.texture = sheet.frames[frame];
    this.flashSprite.texture = sheet.flash[frame];

    if (isFloating) {
      this.updateLord(boss.state, dir, phase2, kind === 'SWORD_SAINT');
    } else {
      this.updateGuard(boss.state, dir, phase2, kind === 'IMPERIAL_CHIEF');
    }

    this.flashSprite.position.copyFrom(this.bodySprite.position);
    this.flashSprite.scale.copyFrom(this.bodySprite.scale);
    this.flashSprite.alpha = boss.hitFlashTimer > 0 ? 0.7 : 0;
  }

  // ───────────────────────────── death ─────────────────────────────

  private updateDeath(dt: number): void {
    const sheet = this.sheet;
    if (!sheet) {
      this.clear();
      return;
    }
    this.deathAge += dt;
    const { start, count } = sheet.spec.clips.DEATH;
    const fallTime = count / DEATH_FPS;
    const f = Math.min(count - 1, Math.floor(this.deathAge * DEATH_FPS));
    this.bodySprite.texture = sheet.frames[start + f];
    this.bodySprite.position.set(0, 0);
    this.bodySprite.scale.set(this.facingRight ? 1 : -1, 1);
    this.flashSprite.alpha = 0;
    this.backFxGfx.clear();
    this.frontFxGfx.clear();

    const fade = this.deathAge - fallTime - DEATH_HOLD;
    if (fade >= DEATH_FADE) {
      this.clear();
      return;
    }
    this.root.alpha = fade > 0 ? 1 - fade / DEATH_FADE : 1;
    // shadow shrinks away as the body settles
    const sg = this.shadowGfx;
    sg.clear();
    const k = Math.max(0, 1 - this.deathAge / fallTime);
    if (k > 0) {
      sg.ellipse(0, 2, 48 * k, 15 * k);
      sg.fill({ color: 0x1a1817, alpha: 0.35 });
    }
  }

  // ───────────────────────────── LEFT GUARD / IMPERIAL CHIEF fx ─────────────────────────────

  private updateGuard(
    state: 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER',
    dir: number,
    phase2: boolean,
    isImperial = false
  ): void {
    const shiver = state === 'TELEGRAPH' ? Math.sin(this.animTime * 90) * 1.2 : 0;
    this.bodySprite.position.set(shiver, 0);
    this.bodySprite.scale.set(dir, 1);

    const sg = this.shadowGfx;
    sg.clear();
    sg.ellipse(0, 2, 52, 16);
    sg.fill({ color: 0x1a1817, alpha: 0.4 });

    // Ink swirls coiling around the body (crimson for 흑혈도, violet for 금의위 총통)
    const bg = this.backFxGfx;
    bg.clear();
    const swirlColor = isImperial ? 0x6b3fa0 : 0x8f160e;
    const glintColor = isImperial ? 0x9b5de5 : 0xe03226;
    const swirlW = phase2 ? 8 : 5;
    const swirlA = phase2 ? 0.72 : 0.46;
    for (let k = 0; k < 2; k++) {
      const a0 = this.animTime * (phase2 ? 2.4 : 1.5) + k * Math.PI;
      for (let s = 0; s <= 16; s++) {
        const a = a0 + s * 0.15;
        const px = Math.cos(a) * 70;
        const py = -84 + Math.sin(a) * 30 - s * 2.4 + Math.sin(this.animTime * 3 + s) * 2;
        if (s === 0) bg.moveTo(px, py);
        else bg.lineTo(px, py);
      }
      bg.stroke({ width: swirlW, color: swirlColor, alpha: swirlA, cap: 'round' });
    }

    // Front: thin black ink ribbon + telegraph glint on the raised saber tip
    const fg = this.frontFxGfx;
    fg.clear();
    const ra = -this.animTime * 1.8;
    for (let s = 0; s <= 10; s++) {
      const a = ra + s * 0.16;
      const px = Math.cos(a) * 62;
      const py = -42 + Math.abs(Math.sin(a)) * 16 + s * 1.4;
      if (s === 0) fg.moveTo(px, py);
      else fg.lineTo(px, py);
    }
    fg.stroke({ width: phase2 ? 3 : 2, color: 0x141211, alpha: 0.55, cap: 'round' });

    if (state === 'TELEGRAPH' && this.sheet) {
      const an = this.sheet.anchors;
      const tx = an.tipX[this.frame] * dir + shiver;
      const ty = an.tipY[this.frame];
      const pulse = 0.6 + Math.sin(this.animTime * 30) * 0.4;
      fg.circle(tx, ty, 10 + pulse * 6);
      fg.fill({ color: glintColor, alpha: 0.28 * pulse });
      fg.circle(tx, ty, 3);
      fg.fill({ color: 0xfff3e0, alpha: 0.9 * pulse });
    }
  }

  // ───────────────────────────── BLOOD LORD / SWORD SAINT fx ─────────────────────────────

  private updateLord(
    state: 'CHASE' | 'TELEGRAPH' | 'EXECUTE' | 'RECOVER',
    dir: number,
    phase2: boolean,
    isGoldSaint = false
  ): void {
    const casting = state === 'TELEGRAPH' || state === 'EXECUTE';
    const floatY = -12 + Math.sin(this.animTime * 2.2) * 5;
    this.bodySprite.position.set(0, floatY);
    this.bodySprite.scale.set(dir, 1);

    // Floating shadow shrinks as he rises
    const sg = this.shadowGfx;
    sg.clear();
    const shadowScale = 1 - (floatY + 17) * 0.02;
    sg.ellipse(0, 4, 50 * shadowScale, 12 * shadowScale);
    sg.fill({ color: 0x1a1817, alpha: 0.32 });
    sg.ellipse(0, 4, 30 * shadowScale, 6 * shadowScale);
    sg.fill({ color: 0x1a1817, alpha: 0.3 });

    const bg = this.backFxGfx;
    const fg = this.frontFxGfx;
    bg.clear();
    fg.clear();

    const auraFill = isGoldSaint ? 0xd99b26 : 0x8f160e;
    const auraStroke = isGoldSaint ? 0xffca3a : 0xb81d13;
    const orbCore = isGoldSaint ? 0xe5a920 : 0xa3140d;
    const orbHi = isGoldSaint ? 0xfff7d6 : 0xffb8aa;
    const boltColor = isGoldSaint ? 0xffca3a : 0xe03226;

    // Phase 2: pulsing aura behind him
    if (phase2) {
      const pulse = 1 + Math.sin(this.animTime * 7) * 0.08;
      bg.ellipse(0, -108 + floatY, 78 * pulse, 108 * pulse);
      bg.fill({ color: auraFill, alpha: 0.16 });
      bg.ellipse(0, -108 + floatY, 78 * pulse, 108 * pulse);
      bg.stroke({ width: 2, color: auraStroke, alpha: 0.45 });
    }

    const an = this.sheet!.anchors;
    const hfx = an.handFX[this.frame] * dir;
    const hfy = an.handFY[this.frame] + floatY;
    const hbx = an.handBX[this.frame] * dir;
    const hby = an.handBY[this.frame] + floatY;

    const orbitSpeed = phase2 ? 1.9 : 1.1;
    const orbitRX = casting ? 100 : 90;
    const orbitRY = 54;
    const centerY = -110 + floatY;
    const flickerSeed = Math.floor(this.animTime * 16);

    for (let i = 0; i < 4; i++) {
      const a = this.animTime * orbitSpeed + i * (Math.PI * 0.5) + Math.PI * 0.25;
      const ox = Math.cos(a) * orbitRX;
      const oy = centerY + Math.sin(a) * orbitRY;
      // sin(a) < 0 → orb is on the far side of the orbit, drawn behind the body
      const g = Math.sin(a) < 0 ? bg : fg;

      // Lightning to the nearer hand (two bolts per orb in phase 2)
      const useF = Math.abs(ox - hfx) <= Math.abs(ox - hbx);
      this.drawLightning(g, ox, oy, useF ? hfx : hbx, useF ? hfy : hby, flickerSeed * 7 + i * 13, boltColor);
      if (phase2) {
        const b = a + Math.PI * 0.5;
        this.drawLightning(g, ox, oy, Math.cos(b) * orbitRX, centerY + Math.sin(b) * orbitRY, flickerSeed * 11 + i * 5, boltColor);
      }

      const glow = 1 + Math.sin(this.animTime * 9 + i * 1.7) * 0.12;
      g.circle(ox, oy, 16 * glow);
      g.fill({ color: auraStroke, alpha: 0.22 });
      g.circle(ox, oy, 9.5);
      g.fill({ color: orbCore, alpha: 1 });
      g.stroke({ width: 1.6, color: 0x2a1806, alpha: 0.9 });
      g.circle(ox - 3, oy - 3, 3.2);
      g.fill({ color: orbHi, alpha: 0.85 });
    }
  }

  /** Jagged lightning bolt between two points; deterministic jitter so it allocates nothing. */
  private drawLightning(
    g: Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    seed: number,
    color = 0xe03226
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
      if (pass === 0) g.stroke({ width: 3, color, alpha: 0.45 });
      else g.stroke({ width: 1, color: 0xfff5e8, alpha: 0.9 });
    }
  }

  // ───────────────────────────── helpers ─────────────────────────────

  private static hash(n: number): number {
    const v = Math.sin(n * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  }

  private static kindOf(id: EnemyArchetypeId | null | undefined): BossKind {
    if (id === 'BOSS_LEFT_GUARD') return 'LEFT_GUARD';
    if (id === 'BOSS_BLOOD_LORD') return 'BLOOD_LORD';
    if (id === 'BOSS_SWORD_SAINT') return 'SWORD_SAINT';
    if (id === 'BOSS_IMPERIAL_CHIEF') return 'IMPERIAL_CHIEF';
    return 'NONE';
  }

  /** Frame of a clip chosen by how far a count-down state timer has run. */
  private static progress(
    clips: Readonly<Record<BossClip, { start: number; count: number }>>,
    clip: BossClip,
    timer: number,
    total: number
  ): number {
    const { start, count } = clips[clip];
    const prog = total > 0 ? 1 - timer / total : 1;
    const f = Math.floor(prog * count);
    return start + (f < 0 ? 0 : f >= count ? count - 1 : f);
  }

  private releaseSheet(): void {
    const s = this.sheet;
    if (!s) return;
    this.bodySprite.texture = Texture.EMPTY;
    this.flashSprite.texture = Texture.EMPTY;
    for (const t of s.frames) t.destroy(false);
    for (const t of s.flash) t.destroy(false);
    for (const src of s.sources) src.destroy();
    this.sheet = null;
  }

  /** White silhouettes of the live (pre-death) frames, for the hit flash. */
  private static makeFlashSheet(src: HTMLCanvasElement, spec: BossSheetSpec): HTMLCanvasElement {
    const rows = Math.ceil(spec.liveFrames / spec.cols);
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = rows * spec.cellH;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff4ea';
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }
}
