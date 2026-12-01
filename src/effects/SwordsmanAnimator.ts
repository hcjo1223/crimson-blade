import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { HeroWeaponStyle } from '@/data/martialArts';
import { HERO_CLIPS, HERO_SHEET, HeroClip, buildHeroSheet } from './HeroSpritePainter';

/** View blocks in the sheet (HERO_VIEWS order). */
const VIEW_FRONT = 0;
const VIEW_SIDE = 1;
const VIEW_BACK = 2;
/** |sin| of the facing above which the 3/4 front/back views replace the side view (22.5°). */
const VIEW_SIN = 0.383;

export type HeroAnimState = 'IDLE' | 'WALK' | 'DASH' | 'ATTACK' | 'SKILL' | 'HURT';

/** Playback per state. ATTACK picks one of three combo clips (ATK0~2) per swing. */
const STATE_FPS: Readonly<Record<HeroAnimState, number>> = {
  IDLE: 6,
  WALK: 12,
  DASH: 18,
  ATTACK: 16,
  SKILL: 12,
  HURT: 10,
};
const ATTACK_CLIPS: readonly HeroClip[] = ['ATK0', 'ATK1', 'ATK2'];
/** On-screen scale of the painted figure. */
/** On-screen scale of the painted figure. */
const HERO_SCALE = 0.95;

interface GhostAfterimage {
  sprite: Sprite;
  active: boolean;
  life: number;
  maxLife: number;
}

/**
 * Ink-wash animator for the Nameless Swordsman (무명협객, docs/concept/hero-nameless-swordsman.jpg).
 *
 * Frames are painted once by HeroSpritePainter on the same skeleton rig as the enemies and bosses:
 * idle 6 · walk 8 · dash 4 · three 4-frame combo swings (rising cut, falling cut, lunge thrust) ·
 * martial-art cast 4 · hurt 2. update() only swaps textures on pre-allocated sprites and redraws
 * pre-allocated Graphics, so it allocates nothing (Zero-GC).
 */
export class SwordsmanAnimator {
  public readonly root: Container;
  public spriteSheetCanvas: HTMLCanvasElement;
  /** Weapon the current sheet was painted with (도 / 권 / 창). */
  private weapon: HeroWeaponStyle;

  private readonly frames: Texture[] = [];
  private readonly afterimageLayer: Container;
  private readonly shadowGfx: Graphics;
  private readonly auraGfx: Graphics;
  private readonly bodySprite: Sprite;
  private readonly slashOverlayGfx: Graphics;
  private readonly afterimages: GhostAfterimage[] = [];

  private state: HeroAnimState = 'IDLE';
  private clip: HeroClip = 'IDLE';
  private stateElapsed = 0;
  private stateDuration = 0;
  private animTime = 0;
  private comboStep = 0;
  private facingRight = true;
  private view = VIEW_SIDE;
  private afterimageSpawnTimer = 0;

  constructor(parentLayer: Container, afterimageParentLayer: Container, weapon: HeroWeaponStyle = 'SABER') {
    this.root = new Container();
    this.afterimageLayer = afterimageParentLayer;

    this.shadowGfx = new Graphics();
    this.auraGfx = new Graphics();
    this.slashOverlayGfx = new Graphics();

    this.weapon = weapon;
    this.spriteSheetCanvas = buildHeroSheet(weapon);
    this.sliceFrames();
    const { cellW, cellH, footX, footY } = HERO_SHEET;

    const ax = footX / cellW;
    const ay = footY / cellH;
    this.bodySprite = new Sprite(this.frames[VIEW_SIDE * HERO_SHEET.framesPerView + HERO_CLIPS.IDLE.start]);
    this.bodySprite.anchor.set(ax, ay);

    this.root.addChild(this.shadowGfx);
    this.root.addChild(this.auraGfx);
    this.root.addChild(this.bodySprite);
    this.root.addChild(this.slashOverlayGfx);
    parentLayer.addChild(this.root);

    // Pre-allocate 12 ink afterimage sprites for zero-GC dash trails
    for (let i = 0; i < 12; i++) {
      const sp = new Sprite(this.frames[VIEW_SIDE * HERO_SHEET.framesPerView + HERO_CLIPS.DASH.start + 1]);
      sp.anchor.set(ax, ay);
      sp.visible = false;
      this.afterimageLayer.addChild(sp);
      this.afterimages.push({ sprite: sp, active: false, life: 0, maxLife: 0.24 });
    }
  }

  /** Cuts the current sheet canvas into frame textures (replacing the old ones in place). */
  private sliceFrames(): void {
    const source = Texture.from(this.spriteSheetCanvas).source;
    const { cellW, cellH, cols, frameCount } = HERO_SHEET;
    for (let i = 0; i < frameCount; i++) {
      const rect = new Rectangle((i % cols) * cellW, Math.floor(i / cols) * cellH, cellW, cellH);
      this.frames[i] = new Texture({ source, frame: rect });
    }
  }

  /**
   * Repaints the hero for another primary weapon (도 / 권 / 창). Init-time cost: only call it when the
   * weapon actually changes (outside the per-frame path), e.g. when a run starts.
   */
  public setWeapon(weapon: HeroWeaponStyle): void {
    if (weapon === this.weapon) return;
    this.weapon = weapon;
    const oldSource = this.frames.length > 0 ? this.frames[0].source : null;
    this.spriteSheetCanvas = buildHeroSheet(weapon);
    this.sliceFrames();
    const idle = this.frames[this.view * HERO_SHEET.framesPerView + HERO_CLIPS.IDLE.start];
    this.bodySprite.texture = idle;
    for (let i = 0; i < this.afterimages.length; i++) {
      this.afterimages[i].active = false;
      this.afterimages[i].sprite.visible = false;
      this.afterimages[i].sprite.texture = idle;
    }
    oldSource?.destroy();
  }

  /** `step` picks the swing of a 연타 (0 rising cut, 1 falling cut, 2 lunge); omitted, the clips just cycle. */
  public triggerSlash(facingAngle: number, step = -1): void {
    this.comboStep = step >= 0 ? step % 3 : (this.comboStep + 1) % 3;
    this.enter('ATTACK', ATTACK_CLIPS[this.comboStep]);
    this.face(facingAngle, 0.05);
  }

  public triggerSkillCast(): void {
    if (this.state === 'DASH') return;
    this.enter('SKILL', 'SKILL');
  }

  public triggerDash(facingAngle: number): void {
    this.enter('DASH', 'DASH');
    this.face(facingAngle, 0.05);
  }

  /** Flinch when the hero takes a hit (never interrupts a dash or a swing). */
  public triggerHurt(): void {
    if (this.state === 'DASH' || this.state === 'ATTACK') return;
    this.enter('HURT', 'HURT');
  }

  /**
   * Picks the painted view for a screen-space facing angle: 3/4 front when heading down, 3/4 back
   * when heading up, side otherwise; left-facing views are the right ones mirrored. Straight up or
   * down keeps the last left/right flip, so 3 painted views read as 8 directions.
   */
  private face(angle: number, minCos: number): void {
    const c = Math.cos(angle);
    if (Math.abs(c) > minCos) this.facingRight = c >= 0;
    const s = Math.sin(angle);
    this.view = s > VIEW_SIN ? VIEW_FRONT : s < -VIEW_SIN ? VIEW_BACK : VIEW_SIDE;
  }

  private enter(state: HeroAnimState, clip: HeroClip): void {
    this.state = state;
    this.clip = clip;
    this.stateElapsed = 0;
    this.stateDuration = HERO_CLIPS[clip].count / STATE_FPS[state];
  }

  public update(
    dt: number,
    x: number,
    y: number,
    isMoving: boolean,
    isDashing: boolean,
    overdriveActive: boolean,
    justDodgeActive: boolean,
    facingAngle: number
  ): void {
    this.animTime += dt;
    this.root.position.set(x, y);

    if (this.state !== 'ATTACK') this.face(facingAngle, 0.12);

    if (isDashing && this.state !== 'DASH') {
      this.triggerDash(facingAngle);
    }

    let frameIdx = 0;
    const looping = this.state === 'IDLE' || this.state === 'WALK';
    if (!looping) {
      this.stateElapsed += dt;
      const count = HERO_CLIPS[this.clip].count;
      if (this.stateElapsed >= this.stateDuration) {
        if (isDashing && this.state === 'DASH') {
          frameIdx = 2; // hold the glide while the dash lasts
        } else {
          this.state = isMoving ? 'WALK' : 'IDLE';
          this.clip = this.state;
          this.stateElapsed = 0;
        }
      } else {
        const norm = Math.min(0.999, this.stateElapsed / Math.max(0.001, this.stateDuration));
        frameIdx = Math.floor(norm * count);
      }
    }
    if (this.state === 'IDLE' || this.state === 'WALK') {
      const target: HeroAnimState = isMoving ? 'WALK' : 'IDLE';
      this.state = target;
      this.clip = target;
      frameIdx = Math.floor(this.animTime * STATE_FPS[target]) % HERO_CLIPS[target].count;
    }

    this.bodySprite.texture =
      this.frames[this.view * HERO_SHEET.framesPerView + HERO_CLIPS[this.clip].start + frameIdx];
    const dirSign = this.facingRight ? 1 : -1;
    this.bodySprite.scale.set(dirSign * HERO_SCALE, HERO_SCALE);

    // Spawn ink afterimages while dashing or during Overdrive
    if (this.state === 'DASH' || overdriveActive) {
      this.afterimageSpawnTimer -= dt;
      if (this.afterimageSpawnTimer <= 0) {
        this.afterimageSpawnTimer = this.state === 'DASH' ? 0.028 : 0.085;
        this.spawnAfterimage(x, y, this.bodySprite.texture, dirSign, justDodgeActive);
      }
    }

    // Update active afterimages (Zero-GC)
    for (let i = 0; i < this.afterimages.length; i++) {
      const g = this.afterimages[i];
      if (!g.active) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.active = false;
        g.sprite.visible = false;
        continue;
      }
      g.sprite.alpha = (g.life / g.maxLife) * 0.58;
    }

    this.drawGroundShadowAndAura(overdriveActive, justDodgeActive, frameIdx);
  }

  private spawnAfterimage(x: number, y: number, tex: Texture, dirSign: number, isGolden: boolean): void {
    for (let i = 0; i < this.afterimages.length; i++) {
      const g = this.afterimages[i];
      if (g.active) continue;
      g.active = true;
      g.maxLife = 0.24;
      g.life = 0.24;
      g.sprite.texture = tex;
      g.sprite.position.set(x, y);
      g.sprite.scale.set(dirSign * HERO_SCALE, HERO_SCALE);
      g.sprite.tint = isGolden ? 0xd97724 : 0x1a1817;
      g.sprite.alpha = 0.58;
      g.sprite.visible = true;
      return;
    }
  }

  private drawGroundShadowAndAura(
    overdriveActive: boolean,
    justDodgeActive: boolean,
    frameIdx: number
  ): void {
    this.shadowGfx.clear();
    this.shadowGfx.ellipse(0, 2, 26, 10);
    this.shadowGfx.fill({ color: 0x1a1817, alpha: 0.35 });
    // 'this is you' marker: a faint crimson qi ring breathing under the hero's feet
    const breath = 1 + Math.sin(this.animTime * 3.2) * 0.06;
    this.shadowGfx.ellipse(0, 2, 32 * breath, 13 * breath);
    this.shadowGfx.fill({ color: 0xb81d13, alpha: 0.08 });
    this.shadowGfx.ellipse(0, 2, 32 * breath, 13 * breath);
    this.shadowGfx.stroke({ width: 1.8, color: 0xc41d21, alpha: 0.42 });

    this.auraGfx.clear();
    if (overdriveActive || justDodgeActive) {
      const pulse = 1 + Math.sin(this.animTime * 16) * 0.12;
      this.auraGfx.ellipse(0, 2, 34 * pulse, 14 * pulse);
      this.auraGfx.stroke({ width: 2.5, color: 0xd97724, alpha: 0.85 });
    }

    // Swing smears are painted into the attack frames; only the cast keeps a runtime qi ring
    this.slashOverlayGfx.clear();
    if (this.state === 'SKILL' && (frameIdx === 1 || frameIdx === 2)) {
      // blood-rune circle spreading on the ground under the hero (2.5D: squashed ellipse)
      const radius = frameIdx === 1 ? 30 : 46;
      this.slashOverlayGfx.ellipse(0, 2, radius, radius * 0.5);
      this.slashOverlayGfx.stroke({ width: 3, color: 0xb81d13, alpha: 0.7 });
      this.slashOverlayGfx.ellipse(0, 2, radius * 0.72, radius * 0.36);
      this.slashOverlayGfx.stroke({ width: 1.5, color: 0xb81d13, alpha: 0.5 });
    }
  }
}
