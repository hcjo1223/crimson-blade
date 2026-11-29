import { Container, Graphics, Rectangle, Sprite, Texture, TextureSource } from 'pixi.js';

export type HeroAnimState = 'IDLE' | 'WALK' | 'DASH' | 'ATTACK' | 'SKILL';

export const HERO_FRAME_W = 140;
export const HERO_FRAME_H = 140;

export const HERO_ANIM_CONFIG: Record<
  HeroAnimState,
  { row: number; frames: number; fps: number; loop: boolean }
> = {
  IDLE: { row: 0, frames: 4, fps: 5, loop: true },
  WALK: { row: 1, frames: 6, fps: 12, loop: true },
  DASH: { row: 2, frames: 3, fps: 15, loop: false },
  ATTACK: { row: 3, frames: 4, fps: 16, loop: false },
  SKILL: { row: 4, frames: 4, fps: 12, loop: false },
};

interface GhostAfterimage {
  sprite: Sprite;
  active: boolean;
  life: number;
  maxLife: number;
}

/**
 * Multi-Frame 2.5D Ink-Wash Character Animator for the Nameless Swordsman (무명 협객).
 * Reference: `docs/concept/hero-nameless-swordsman.jpg`
 *
 * Builds a single unified procedural SpriteSheet Canvas (6 cols x 5 rows, 140x140 per cell)
 * and slices it using PixiJS v8 `new Texture({ source, frame: new Rectangle(...) })`:
 * - IDLE   (4 frames): Breathing cycle with subtle vertical bobbing & robe sway
 * - WALK   (6 frames): 6-step martial stride cycle with leg wraps & billowing black robes
 * - DASH   (3 frames): Crouch-launch -> low aerodynamic lunge -> skid recover + ink afterimages
 * - ATTACK (4 frames): Wind-up (준비) -> Active cleave (휘두르기) -> Follow-through -> Recover (마무리)
 * - SKILL  (4 frames): Gather Qi -> Raise blade -> Palm/Sword Qi release (장풍/검강) -> Finish
 */
export class SwordsmanAnimator {
  public readonly root: Container;
  public readonly spriteSheetCanvas: HTMLCanvasElement;
  public readonly frames: Record<HeroAnimState, Texture[]> = {
    IDLE: [],
    WALK: [],
    DASH: [],
    ATTACK: [],
    SKILL: [],
  };

  private readonly afterimageLayer: Container;
  private readonly shadowGfx: Graphics;
  private readonly auraGfx: Graphics;
  private readonly bodySprite: Sprite;
  private readonly slashOverlayGfx: Graphics;
  private readonly afterimages: GhostAfterimage[] = [];

  private state: HeroAnimState = 'IDLE';
  private stateElapsed = 0;
  private stateDuration = 0;
  private animTime = 0;
  private comboStep = 0;
  private facingRight = true;
  private afterimageSpawnTimer = 0;

  constructor(parentLayer: Container, afterimageParentLayer: Container) {
    this.root = new Container();
    this.afterimageLayer = afterimageParentLayer;

    this.shadowGfx = new Graphics();
    this.auraGfx = new Graphics();
    this.slashOverlayGfx = new Graphics();

    // 1. Build unified SpriteSheet Canvas and slice into PixiJS v8 Textures
    this.spriteSheetCanvas = this.buildSpriteSheetCanvas();
    this.sliceSpriteSheet(this.spriteSheetCanvas);

    // 2. Initialize main body sprite with IDLE frame 0
    this.bodySprite = new Sprite(this.frames.IDLE[0]);
    this.bodySprite.anchor.set(0.5, 0.78);

    this.root.addChild(this.shadowGfx);
    this.root.addChild(this.auraGfx);
    this.root.addChild(this.bodySprite);
    this.root.addChild(this.slashOverlayGfx);
    parentLayer.addChild(this.root);

    // 3. Pre-allocate 12 ink afterimage sprites for zero-GC dash trails
    for (let i = 0; i < 12; i++) {
      const sp = new Sprite(this.frames.DASH[1]);
      sp.anchor.set(0.5, 0.78);
      sp.visible = false;
      this.afterimageLayer.addChild(sp);
      this.afterimages.push({
        sprite: sp,
        active: false,
        life: 0,
        maxLife: 0.24,
      });
    }
  }

  public triggerSlash(facingAngle: number): void {
    this.state = 'ATTACK';
    this.stateElapsed = 0;
    this.stateDuration = HERO_ANIM_CONFIG.ATTACK.frames / HERO_ANIM_CONFIG.ATTACK.fps; // 0.25s
    this.comboStep = (this.comboStep + 1) % 3;
    if (Math.abs(Math.cos(facingAngle)) > 0.05) {
      this.facingRight = Math.cos(facingAngle) >= 0;
    }
  }

  public triggerSkillCast(): void {
    if (this.state === 'DASH') return;
    this.state = 'SKILL';
    this.stateElapsed = 0;
    this.stateDuration = HERO_ANIM_CONFIG.SKILL.frames / HERO_ANIM_CONFIG.SKILL.fps; // 0.333s
  }

  public triggerDash(facingAngle: number): void {
    this.state = 'DASH';
    this.stateElapsed = 0;
    this.stateDuration = HERO_ANIM_CONFIG.DASH.frames / HERO_ANIM_CONFIG.DASH.fps; // 0.20s
    if (Math.abs(Math.cos(facingAngle)) > 0.05) {
      this.facingRight = Math.cos(facingAngle) >= 0;
    }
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

    if (Math.abs(Math.cos(facingAngle)) > 0.12 && this.state !== 'ATTACK') {
      this.facingRight = Math.cos(facingAngle) >= 0;
    }

    if (isDashing && this.state !== 'DASH') {
      this.triggerDash(facingAngle);
    }

    const cfg = HERO_ANIM_CONFIG[this.state];
    let frameIdx = 0;

    if (!cfg.loop) {
      this.stateElapsed += dt;
      if (this.stateElapsed >= this.stateDuration) {
        if (isDashing) {
          this.stateElapsed = this.stateDuration * 0.5;
          frameIdx = 1;
        } else {
          this.state = isMoving ? 'WALK' : 'IDLE';
          this.stateElapsed = 0;
          this.stateDuration = 0;
        }
      } else {
        const norm = Math.min(0.999, this.stateElapsed / Math.max(0.001, this.stateDuration));
        frameIdx = Math.floor(norm * cfg.frames);
      }
    } else {
      const targetLoopState: HeroAnimState = isMoving ? 'WALK' : 'IDLE';
      if (this.state !== targetLoopState) {
        this.state = targetLoopState;
      }
      const loopCfg = HERO_ANIM_CONFIG[this.state];
      frameIdx = Math.floor(this.animTime * loopCfg.fps) % loopCfg.frames;
    }

    const activeFrames = this.frames[this.state];
    this.bodySprite.texture = activeFrames[frameIdx] || this.frames.IDLE[0];
    const dirSign = this.facingRight ? 1 : -1;

    // Subtle breathing / walk bobbing squash & stretch
    const breathe = this.state === 'IDLE' ? Math.sin(this.animTime * 4.2) * 0.028 : 0;
    const walkBob =
      this.state === 'WALK' ? Math.abs(Math.sin(this.animTime * HERO_ANIM_CONFIG.WALK.fps * 0.52)) * 3.5 : 0;
    this.bodySprite.position.y = -walkBob;
    this.bodySprite.scale.set(dirSign * (1 - breathe * 0.45), 1 + breathe);

    // Spawn ink afterimages while dashing or during Overdrive
    if (this.state === 'DASH' || overdriveActive) {
      this.afterimageSpawnTimer -= dt;
      if (this.afterimageSpawnTimer <= 0) {
        this.afterimageSpawnTimer = this.state === 'DASH' ? 0.028 : 0.085;
        this.spawnAfterimage(x, y - walkBob, this.bodySprite.texture, dirSign, justDodgeActive);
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

    this.drawGroundShadowAndAura(overdriveActive, justDodgeActive, dirSign, frameIdx);
  }

  private spawnAfterimage(
    x: number,
    y: number,
    tex: Texture,
    dirSign: number,
    isGolden: boolean
  ): void {
    for (let i = 0; i < this.afterimages.length; i++) {
      const g = this.afterimages[i];
      if (g.active) continue;
      g.active = true;
      g.maxLife = 0.24;
      g.life = 0.24;
      g.sprite.texture = tex;
      g.sprite.position.set(x, y);
      g.sprite.scale.set(dirSign, 1);
      g.sprite.tint = isGolden ? 0xd97724 : 0x1a1817;
      g.sprite.alpha = 0.58;
      g.sprite.visible = true;
      return;
    }
  }

  private drawGroundShadowAndAura(
    overdriveActive: boolean,
    justDodgeActive: boolean,
    dirSign: number,
    frameIdx: number
  ): void {
    this.shadowGfx.clear();
    this.shadowGfx.ellipse(0, 4, 24, 9);
    this.shadowGfx.fill({ color: 0x1a1817, alpha: 0.35 });

    this.auraGfx.clear();
    if (overdriveActive || justDodgeActive) {
      const pulse = 1 + Math.sin(this.animTime * 16) * 0.12;
      this.auraGfx.ellipse(0, 2, 34 * pulse, 14 * pulse);
      this.auraGfx.stroke({ width: 2.5, color: 0xd97724, alpha: 0.85 });
    }

    this.slashOverlayGfx.clear();
    if (this.state === 'ATTACK' && (frameIdx === 1 || frameIdx === 2)) {
      // Active cleave crimson brush smear synchronized with frames 1 & 2 (휘두르기 -> 팔로우 스루)
      const alpha = frameIdx === 1 ? 0.92 : 0.48;
      const rX = 50 * dirSign;
      if (this.comboStep === 0) {
        this.slashOverlayGfx.moveTo(-26 * dirSign, 8);
        this.slashOverlayGfx.quadraticCurveTo(rX * 1.35, -18, 22 * dirSign, -46);
        this.slashOverlayGfx.stroke({ width: 8, color: 0xb81d13, alpha });
        this.slashOverlayGfx.moveTo(-18 * dirSign, 12);
        this.slashOverlayGfx.quadraticCurveTo(rX * 1.15, -12, 14 * dirSign, -38);
        this.slashOverlayGfx.stroke({ width: 3, color: 0xfff0e6, alpha });
      } else if (this.comboStep === 1) {
        this.slashOverlayGfx.moveTo(-22 * dirSign, -44);
        this.slashOverlayGfx.quadraticCurveTo(rX * 1.3, -12, 24 * dirSign, 10);
        this.slashOverlayGfx.stroke({ width: 8, color: 0xb81d13, alpha });
        this.slashOverlayGfx.moveTo(-16 * dirSign, -36);
        this.slashOverlayGfx.quadraticCurveTo(rX * 1.1, -10, 16 * dirSign, 8);
        this.slashOverlayGfx.stroke({ width: 3, color: 0xfff0e6, alpha });
      } else {
        this.slashOverlayGfx.moveTo(-36 * dirSign, -16);
        this.slashOverlayGfx.quadraticCurveTo(rX * 1.4, -22, 42 * dirSign, -8);
        this.slashOverlayGfx.stroke({ width: 9, color: 0xb81d13, alpha });
        this.slashOverlayGfx.moveTo(-28 * dirSign, -15);
        this.slashOverlayGfx.quadraticCurveTo(rX * 1.2, -20, 34 * dirSign, -9);
        this.slashOverlayGfx.stroke({ width: 3.5, color: 0xfff0e6, alpha });
      }
    } else if (this.state === 'SKILL' && (frameIdx === 1 || frameIdx === 2)) {
      const radius = frameIdx === 1 ? 22 : 36;
      this.slashOverlayGfx.circle(0, -34, radius);
      this.slashOverlayGfx.stroke({ width: 3, color: 0xb81d13, alpha: 0.78 });
      if (frameIdx === 2) {
        // Palm Qi burst ring (장풍 방출 파동)
        this.slashOverlayGfx.circle(26 * dirSign, -30, 14);
        this.slashOverlayGfx.fill({ color: 0xd94814, alpha: 0.45 });
      }
    }
  }

  /**
   * Builds a 6x5 SpriteSheet Canvas (840x700) containing all animation frames.
   */
  private buildSpriteSheetCanvas(): HTMLCanvasElement {
    const cols = 6;
    const rows = 5;
    const sheet = document.createElement('canvas');
    sheet.width = cols * HERO_FRAME_W;
    sheet.height = rows * HERO_FRAME_H;
    const ctx = sheet.getContext('2d')!;

    const states: HeroAnimState[] = ['IDLE', 'WALK', 'DASH', 'ATTACK', 'SKILL'];
    for (const st of states) {
      const cfg = HERO_ANIM_CONFIG[st];
      for (let col = 0; col < cfg.frames; col++) {
        ctx.save();
        ctx.translate(col * HERO_FRAME_W, cfg.row * HERO_FRAME_H);
        this.drawPoseCell(ctx, st, col);
        ctx.restore();
      }
    }

    return sheet;
  }

  /**
   * Slices the unified SpriteSheet Canvas into PixiJS v8 `Texture` frames using `Rectangle`.
   */
  private sliceSpriteSheet(sheetCanvas: HTMLCanvasElement): void {
    const baseTexture = Texture.from(sheetCanvas);
    const source: TextureSource = baseTexture.source;

    const states: HeroAnimState[] = ['IDLE', 'WALK', 'DASH', 'ATTACK', 'SKILL'];
    for (const st of states) {
      const cfg = HERO_ANIM_CONFIG[st];
      const list: Texture[] = [];
      for (let col = 0; col < cfg.frames; col++) {
        const frameRect = new Rectangle(
          col * HERO_FRAME_W,
          cfg.row * HERO_FRAME_H,
          HERO_FRAME_W,
          HERO_FRAME_H
        );
        list.push(new Texture({ source, frame: frameRect }));
      }
      this.frames[st] = list;
    }
  }

  /**
   * Draws a single 140x140 cell of the Nameless Swordsman (`docs/concept/hero-nameless-swordsman.jpg`).
   */
  private drawPoseCell(ctx: CanvasRenderingContext2D, pose: HeroAnimState, frameIdx: number): void {
    const cx = 70;
    const groundY = 108;

    let bodyLean = 0;
    let bodyDrop = 0;
    let leftLegX = -12;
    let leftLegY = 0;
    let rightLegX = 14;
    let rightLegY = 0;
    let swordAngle = 2.38;
    let swordHandX = -16;
    let swordHandY = -26;
    let offHandX = 14;
    let offHandY = -30;
    let hatTilt = 0.08;
    let cloakLift = 0;

    if (pose === 'IDLE') {
      // 4-frame breathing loop (호흡하며 살짝 위아래로 흔들림)
      const breathTable = [0, -1.5, -2.8, -1.2];
      const swayTable = [0, 1.5, 3.0, 1.5];
      bodyDrop = breathTable[frameIdx];
      cloakLift = swayTable[frameIdx];
      leftLegX = -13;
      rightLegX = 13;
      swordAngle = 2.4 + frameIdx * 0.02;
      swordHandX = -16;
      swordHandY = -26 + bodyDrop;
      offHandX = 14;
      offHandY = -29 + bodyDrop;
      hatTilt = 0.07 + frameIdx * 0.01;
    } else if (pose === 'WALK') {
      // 6-frame martial stride cycle (걷기/질주 6프레임)
      const walkTable = [
        { lX: -20, lY: -5, rX: 18, rY: 0, drop: 3, swA: 2.55, offX: 16, offY: -26, lift: 4 },
        { lX: -12, lY: -2, rX: 11, rY: -3, drop: 1.5, swA: 2.46, offX: 10, offY: -29, lift: 2 },
        { lX: -3, lY: 0, rX: 3, rY: -6, drop: 0, swA: 2.36, offX: 4, offY: -31, lift: 1 },
        { lX: 18, lY: -4, rX: -18, rY: 0, drop: 3, swA: 2.24, offX: -10, offY: -27, lift: 5 },
        { lX: 11, lY: -1, rX: -10, rY: -4, drop: 1.5, swA: 2.34, offX: -4, offY: -29, lift: 3 },
        { lX: 3, lY: 0, rX: -4, rY: -5, drop: 0, swA: 2.44, offX: 8, offY: -30, lift: 1 },
      ][frameIdx];
      bodyLean = 0.15;
      bodyDrop = walkTable.drop;
      leftLegX = walkTable.lX;
      leftLegY = walkTable.lY;
      rightLegX = walkTable.rX;
      rightLegY = walkTable.rY;
      swordAngle = walkTable.swA;
      swordHandX = -15;
      swordHandY = -26 + bodyDrop;
      offHandX = walkTable.offX;
      offHandY = walkTable.offY;
      hatTilt = 0.14;
      cloakLift = walkTable.lift;
    } else if (pose === 'DASH') {
      // 3-frame dodge dash (준비 도약 -> 낮은 고속 질주 -> 착지 제동)
      const dashTable = [
        { lean: 0.22, drop: 8, lX: -18, lY: 0, rX: 16, rY: -3, swA: 2.6, hX: -18, hY: -22, tilt: 0.18, lift: 5 },
        { lean: 0.38, drop: 13, lX: -30, lY: -3, rX: 25, rY: 0, swA: 2.85, hX: -26, hY: -18, tilt: 0.28, lift: 10 },
        { lean: 0.2, drop: 6, lX: -14, lY: 0, rX: 22, rY: 0, swA: 2.48, hX: -16, hY: -24, tilt: 0.15, lift: 4 },
      ][frameIdx];
      bodyLean = dashTable.lean;
      bodyDrop = dashTable.drop;
      leftLegX = dashTable.lX;
      leftLegY = dashTable.lY;
      rightLegX = dashTable.rX;
      rightLegY = dashTable.rY;
      swordAngle = dashTable.swA;
      swordHandX = dashTable.hX;
      swordHandY = dashTable.hY;
      offHandX = 16;
      offHandY = -22;
      hatTilt = dashTable.tilt;
      cloakLift = dashTable.lift;
    } else if (pose === 'ATTACK') {
      // 4-frame attack sequence: Frame 0 (준비) -> Frame 1 (휘두르기) -> Frame 2 (관통) -> Frame 3 (마무리)
      const atkTable = [
        { lean: -0.14, drop: 4, lX: -16, rX: 14, swA: -2.55, hX: -20, hY: -34, offX: 14, offY: -28, tilt: -0.04, lift: 2 },
        { lean: 0.26, drop: 9, lX: -24, rX: 22, swA: 0.12, hX: 24, hY: -26, offX: -14, offY: -24, tilt: 0.18, lift: 8 },
        { lean: 0.22, drop: 8, lX: -22, rX: 20, swA: 1.95, hX: 16, hY: -20, offX: -16, offY: -28, tilt: 0.14, lift: 7 },
        { lean: 0.08, drop: 3, lX: -15, rX: 16, swA: 2.38, hX: -14, hY: -25, offX: 12, offY: -28, tilt: 0.08, lift: 3 },
      ][frameIdx];
      bodyLean = atkTable.lean;
      bodyDrop = atkTable.drop;
      leftLegX = atkTable.lX;
      rightLegX = atkTable.rX;
      swordAngle = atkTable.swA;
      swordHandX = atkTable.hX;
      swordHandY = atkTable.hY;
      offHandX = atkTable.offX;
      offHandY = atkTable.offY;
      hatTilt = atkTable.tilt;
      cloakLift = atkTable.lift;
    } else if (pose === 'SKILL') {
      // 4-frame martial art release: Frame 0 (집기) -> Frame 1 (검 치켜들기) -> Frame 2 (장풍/검강 방출) -> Frame 3 (마무리)
      const skillTable = [
        { lean: -0.05, drop: 5, lX: -15, rX: 15, swA: -1.65, hX: -10, hY: -36, offX: 8, offY: -28, tilt: -0.02, lift: 3 },
        { lean: -0.08, drop: 1, lX: -16, rX: 16, swA: -1.42, hX: 14, hY: -46, offX: -12, offY: -32, tilt: -0.08, lift: 6 },
        { lean: 0.24, drop: 6, lX: -20, rX: 20, swA: -0.95, hX: 10, hY: -40, offX: 28, offY: -32, tilt: 0.14, lift: 9 },
        { lean: 0.06, drop: 2, lX: -14, rX: 14, swA: 2.25, hX: -14, hY: -26, offX: 16, offY: -30, tilt: 0.06, lift: 3 },
      ][frameIdx];
      bodyLean = skillTable.lean;
      bodyDrop = skillTable.drop;
      leftLegX = skillTable.lX;
      rightLegX = skillTable.rX;
      swordAngle = skillTable.swA;
      swordHandX = skillTable.hX;
      swordHandY = skillTable.hY;
      offHandX = skillTable.offX;
      offHandY = skillTable.offY;
      hatTilt = skillTable.tilt;
      cloakLift = skillTable.lift;
    }

    const hipX = cx + bodyLean * 12;
    const hipY = groundY - 24 + bodyDrop;
    const torsoTopX = hipX + bodyLean * 18;
    const torsoTopY = hipY - 24;

    // 0. Ink splatter accents behind the swordsman
    ctx.fillStyle = '#141211';
    const splats = [
      [-28, -14, 3.0],
      [-34, -22, 2.0],
      [-22, -6, 3.6],
      [25, -18, 2.0],
    ];
    for (const [sx, sy, sr] of splats) {
      ctx.beginPath();
      ctx.arc(cx + sx, hipY + sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1. Rear Flowing Black Cloak / Tattered Robe Hem (해진 검은 무복 뒷자락)
    ctx.fillStyle = '#1d1b1a';
    ctx.strokeStyle = '#0c0b0a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hipX - 10, hipY - 4);
    ctx.quadraticCurveTo(hipX - 34, hipY + 4 - cloakLift, hipX - 42 - cloakLift * 0.5, hipY + 18 - cloakLift);
    ctx.lineTo(hipX - 30, hipY + 15 - cloakLift * 0.6);
    ctx.lineTo(hipX - 34, hipY + 23 - cloakLift * 0.4);
    ctx.lineTo(hipX - 18, hipY + 19);
    ctx.lineTo(hipX + 12, hipY + 16);
    ctx.lineTo(hipX + 24, hipY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Legs, Trousers & Bandaged Shin Guards (바지와 각반)
    const drawLeg = (footOffsetX: number, footOffsetY: number, isFront: boolean) => {
      const footX = cx + footOffsetX;
      const footY = groundY + footOffsetY;
      const kneeX = (hipX + footX) * 0.5 + (isFront ? 6 : -5);
      const kneeY = (hipY + footY) * 0.5 - 3;

      ctx.strokeStyle = '#252321';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.stroke();

      ctx.strokeStyle = '#4a4540';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX, footY - 3);
      ctx.stroke();

      ctx.fillStyle = '#12100f';
      ctx.beginPath();
      ctx.ellipse(footX + (isFront ? 3 : -2), footY, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    drawLeg(leftLegX, leftLegY, false);
    drawLeg(rightLegX, rightLegY, true);

    // 3. Scabbard at Left Hip (허리춤의 검집)
    ctx.strokeStyle = '#181615';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(hipX - 6, hipY - 2);
    ctx.lineTo(hipX + 22, hipY - 14);
    ctx.stroke();
    ctx.fillStyle = '#b81d13';
    ctx.beginPath();
    ctx.arc(hipX + 22, hipY - 14, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 4. Upper Torso Cross-Collar Martial Robe (교차 깃 검은 무복 상의)
    ctx.fillStyle = '#2b2826';
    ctx.strokeStyle = '#0e0d0c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hipX - 11, hipY + 2);
    ctx.lineTo(torsoTopX - 14, torsoTopY);
    ctx.lineTo(torsoTopX + 14, torsoTopY);
    ctx.lineTo(hipX + 12, hipY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#d8cfc2';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(torsoTopX - 4, torsoTopY);
    ctx.lineTo(torsoTopX + 2, torsoTopY + 11);
    ctx.lineTo(torsoTopX + 6, torsoTopY);
    ctx.stroke();

    // 5. Crimson Waist Sash & Flowing Ribbon Tails (허리의 붉은 띠)
    ctx.fillStyle = '#b81d13';
    ctx.strokeStyle = '#5e0c07';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(hipX - 11, hipY - 5, 22, 7, 3);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#c82217';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(hipX - 4, hipY);
    ctx.quadraticCurveTo(hipX - 18, hipY + 10 - cloakLift * 0.5, hipX - 26 - cloakLift * 0.4, hipY + 18 - cloakLift * 0.6);
    ctx.moveTo(hipX + 2, hipY + 1);
    ctx.quadraticCurveTo(hipX + 8, hipY + 12, hipX + 4, hipY + 20 - cloakLift * 0.3);
    ctx.stroke();

    // 6. Off-hand Arm & Gauntlet (보조수 / 장풍 자세)
    const offHandAbsX = cx + offHandX;
    const offHandAbsY = groundY + offHandY;
    ctx.strokeStyle = '#24211f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(torsoTopX + 10, torsoTopY + 4);
    ctx.lineTo(offHandAbsX, offHandAbsY);
    ctx.stroke();
    ctx.fillStyle = '#d8be9e';
    ctx.beginPath();
    ctx.arc(offHandAbsX, offHandAbsY, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 7. Head, Flowing Black Hair & Conical Bamboo Hat (삿갓과 흩날리는 흑발)
    const headX = torsoTopX + 2;
    const headY = torsoTopY - 6;

    ctx.fillStyle = '#12100f';
    ctx.beginPath();
    ctx.moveTo(headX - 4, headY - 4);
    ctx.quadraticCurveTo(headX - 24, headY - 8 - cloakLift * 0.4, headX - 34, headY - 2 - cloakLift * 0.4);
    ctx.quadraticCurveTo(headX - 22, headY + 2, headX - 6, headY + 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e0c6a8';
    ctx.beginPath();
    ctx.arc(headX + 2, headY, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(headX + 1, headY - 5);
    ctx.rotate(hatTilt);

    const hatGrad = ctx.createLinearGradient(0, -14, 0, 6);
    hatGrad.addColorStop(0, '#4a4540');
    hatGrad.addColorStop(0.6, '#24211f');
    hatGrad.addColorStop(1, '#12100f');

    ctx.fillStyle = hatGrad;
    ctx.strokeStyle = '#090808';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(25, 3);
    ctx.quadraticCurveTo(0, 8, -25, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 223, 209, 0.22)';
    ctx.lineWidth = 1;
    for (const rx of [-15, -7, 0, 7, 15]) {
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(rx, 4);
      ctx.stroke();
    }
    ctx.restore();

    // 8. Sword Arm & Blood-Stained Katana Blade (검을 쥔 팔과 장검)
    const handX = cx + swordHandX;
    const handY = groundY + swordHandY;

    ctx.strokeStyle = '#24211f';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(torsoTopX - 10, torsoTopY + 4);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.strokeStyle = '#4e4842';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo((torsoTopX - 10 + handX) * 0.5, (torsoTopY + 4 + handY) * 0.5);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.fillStyle = '#e0c6a8';
    ctx.beginPath();
    ctx.arc(handX, handY, 3.5, 0, Math.PI * 2);
    ctx.fill();

    const bladeLen = 44;
    const tipX = handX + Math.cos(swordAngle) * bladeLen;
    const tipY = handY + Math.sin(swordAngle) * bladeLen;
    const pommelX = handX - Math.cos(swordAngle) * 9;
    const pommelY = handY - Math.sin(swordAngle) * 9;

    ctx.strokeStyle = 'rgba(184, 29, 19, 0.45)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = '#181615';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(pommelX, pommelY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.strokeStyle = '#2c2927';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = '#f7f2eb';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
  }
}
