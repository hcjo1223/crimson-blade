import { Container, Graphics, Sprite, Texture } from 'pixi.js';

export type HeroAnimState = 'IDLE' | 'WALK' | 'DASH' | 'SLASH' | 'SKILL';

interface GhostAfterimage {
  sprite: Sprite;
  active: boolean;
  life: number;
  maxLife: number;
}

/**
 * Multi-Frame 2.5D Ink-Wash Character Animator for the Nameless Swordsman (무명 협객).
 * Generates and animates full-body procedural Wuxia illustration frames:
 * - IDLE (운기 대기 자세): Breathing stance, wind-blown hair & crimson waist sash
 * - WALK (질주/보법): 4-frame dynamic running cycle with billowing black martial robes & leg bandages
 * - DASH (경공/회피): Low aerodynamic dash lunge with ink-shadow afterimages (묵영 잔상)
 * - SLASH (3단 검술 초식): Combo 1 (횡베기), Combo 2 (역수 올려베기), Combo 3 (회전 발도술) with crimson blade smears
 * - SKILL (무공/심법 시전): Sword raised / inner-qi palm release pose with glowing meridian aura
 */
export class SwordsmanAnimator {
  public readonly root: Container;
  private readonly afterimageLayer: Container;
  private readonly shadowGfx: Graphics;
  private readonly auraGfx: Graphics;
  private readonly bodySprite: Sprite;
  private readonly slashOverlayGfx: Graphics;

  private readonly textures: Record<string, Texture> = {};
  private readonly afterimages: GhostAfterimage[] = [];

  private state: HeroAnimState = 'IDLE';
  private stateTimer = 0;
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

    this.generateAllFrames();

    this.bodySprite = new Sprite(this.textures['IDLE_0']);
    this.bodySprite.anchor.set(0.5, 0.78);

    this.root.addChild(this.shadowGfx);
    this.root.addChild(this.auraGfx);
    this.root.addChild(this.bodySprite);
    this.root.addChild(this.slashOverlayGfx);
    parentLayer.addChild(this.root);

    // Pre-allocate 10 ink afterimage sprites for zero-GC dash trails
    for (let i = 0; i < 10; i++) {
      const sp = new Sprite(this.textures['DASH_0']);
      sp.anchor.set(0.5, 0.78);
      sp.visible = false;
      this.afterimageLayer.addChild(sp);
      this.afterimages.push({
        sprite: sp,
        active: false,
        life: 0,
        maxLife: 0.22,
      });
    }
  }

  public triggerSlash(facingAngle: number): void {
    this.state = 'SLASH';
    this.stateTimer = 0.24;
    this.comboStep = (this.comboStep + 1) % 3;
    this.facingRight = Math.cos(facingAngle) >= 0;
  }

  public triggerSkillCast(): void {
    if (this.state === 'SLASH' || this.state === 'DASH') return;
    this.state = 'SKILL';
    this.stateTimer = 0.28;
  }

  public triggerDash(facingAngle: number): void {
    this.state = 'DASH';
    this.stateTimer = 0.2;
    this.facingRight = Math.cos(facingAngle) >= 0;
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

    if (Math.abs(Math.cos(facingAngle)) > 0.12) {
      this.facingRight = Math.cos(facingAngle) >= 0;
    }

    if (isDashing) {
      this.state = 'DASH';
      this.stateTimer = 0.08;
    } else if (this.stateTimer > 0) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = isMoving ? 'WALK' : 'IDLE';
      }
    } else {
      this.state = isMoving ? 'WALK' : 'IDLE';
    }

    // Select texture frame based on current state
    let frameKey = 'IDLE_0';
    switch (this.state) {
      case 'IDLE': {
        const idx = Math.floor(this.animTime * 3.5) % 2;
        frameKey = `IDLE_${idx}`;
        break;
      }
      case 'WALK': {
        const idx = Math.floor(this.animTime * 11) % 4;
        frameKey = `WALK_${idx}`;
        break;
      }
      case 'DASH': {
        frameKey = 'DASH_0';
        break;
      }
      case 'SLASH': {
        frameKey = `SLASH_${this.comboStep}`;
        break;
      }
      case 'SKILL': {
        frameKey = 'SKILL_0';
        break;
      }
    }

    this.bodySprite.texture = this.textures[frameKey] || this.textures['IDLE_0'];
    const dirSign = this.facingRight ? 1 : -1;

    // Subtle squash & stretch for dynamic animation juice
    const breathe = this.state === 'IDLE' ? Math.sin(this.animTime * 4) * 0.025 : 0;
    const walkBob = this.state === 'WALK' ? Math.abs(Math.sin(this.animTime * 11)) * 4 : 0;
    this.bodySprite.position.y = -walkBob;
    this.bodySprite.scale.set(dirSign * (1 - breathe * 0.5), 1 + breathe);

    // Spawn ink afterimages while dashing or during Overdrive
    if (this.state === 'DASH' || overdriveActive) {
      this.afterimageSpawnTimer -= dt;
      if (this.afterimageSpawnTimer <= 0) {
        this.afterimageSpawnTimer = this.state === 'DASH' ? 0.032 : 0.085;
        this.spawnAfterimage(x, y - walkBob, this.bodySprite.texture, dirSign, justDodgeActive);
      }
    }

    // Update active afterimages
    for (let i = 0; i < this.afterimages.length; i++) {
      const g = this.afterimages[i];
      if (!g.active) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.active = false;
        g.sprite.visible = false;
        continue;
      }
      g.sprite.alpha = (g.life / g.maxLife) * 0.55;
    }

    this.drawGroundShadowAndAura(overdriveActive, justDodgeActive, dirSign);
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
      g.maxLife = 0.22;
      g.life = 0.22;
      g.sprite.texture = tex;
      g.sprite.position.set(x, y);
      g.sprite.scale.set(dirSign, 1);
      g.sprite.tint = isGolden ? 0xd97724 : 0x1a1817;
      g.sprite.alpha = 0.55;
      g.sprite.visible = true;
      return;
    }
  }

  private drawGroundShadowAndAura(
    overdriveActive: boolean,
    justDodgeActive: boolean,
    dirSign: number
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
    if (this.state === 'SLASH') {
      // Draw dynamic crimson brush-stroke crescent around the crouching swordsman like the reference image
      const progress = 1 - Math.max(0, this.stateTimer / 0.24);
      const alpha = Math.max(0, 1 - progress * 0.75);
      const rX = 48 * dirSign;
      this.slashOverlayGfx.moveTo(-26 * dirSign, 8);
      this.slashOverlayGfx.quadraticCurveTo(rX * 1.35, -18, 22 * dirSign, -46);
      this.slashOverlayGfx.stroke({ width: 8, color: 0xb81d13, alpha: 0.85 * alpha });

      this.slashOverlayGfx.moveTo(-18 * dirSign, 12);
      this.slashOverlayGfx.quadraticCurveTo(rX * 1.15, -12, 14 * dirSign, -38);
      this.slashOverlayGfx.stroke({ width: 3, color: 0xfff0e6, alpha: 0.9 * alpha });
    } else if (this.state === 'SKILL') {
      const pulse = 0.8 + Math.sin(this.animTime * 20) * 0.2;
      this.slashOverlayGfx.circle(0, -34, 28 * pulse);
      this.slashOverlayGfx.stroke({ width: 2.5, color: 0xb81d13, alpha: 0.65 });
    }
  }

  private generateAllFrames(): void {
    // 2 IDLE frames
    this.textures['IDLE_0'] = Texture.from(this.drawPoseCanvas('IDLE', 0));
    this.textures['IDLE_1'] = Texture.from(this.drawPoseCanvas('IDLE', 1));

    // 4 WALK frames
    for (let i = 0; i < 4; i++) {
      this.textures[`WALK_${i}`] = Texture.from(this.drawPoseCanvas('WALK', i));
    }

    // 1 DASH frame
    this.textures['DASH_0'] = Texture.from(this.drawPoseCanvas('DASH', 0));

    // 3 SLASH combo frames
    for (let i = 0; i < 3; i++) {
      this.textures[`SLASH_${i}`] = Texture.from(this.drawPoseCanvas('SLASH', i));
    }

    // 1 SKILL frame
    this.textures['SKILL_0'] = Texture.from(this.drawPoseCanvas('SKILL', 0));
  }

  /**
   * Draws a 140x140 2.5D Wuxia Character Illustration Frame on an HTML5 Canvas.
   * Matches the attached reference image:
   * - Low-slung crouching / striding martial artist in dark gray/black tattered robes
   * - Conical bamboo hat (삿갓) tilted over sharp eyes & flowing black hair
   * - Crimson waist sash (붉은 허리띠) & leg wraps (각반)
   * - Drawn katana/jian sword with ink & crimson splatters
   */
  private drawPoseCanvas(pose: HeroAnimState, frameIdx: number): HTMLCanvasElement {
    const w = 140;
    const h = 140;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Foot anchor is around (70, 109)
    const cx = 70;
    const groundY = 108;

    let bodyLean = 0;
    let bodyDrop = 0;
    let leftLegX = -12;
    let leftLegY = 0;
    let rightLegX = 14;
    let rightLegY = 0;
    let swordAngle = 2.35; // pointing down-left like reference crouching pose
    let swordHandX = -18;
    let swordHandY = -28;
    let offHandX = 14;
    let offHandY = -30;
    let hatTilt = 0.08;

    if (pose === 'IDLE') {
      bodyDrop = frameIdx === 1 ? 2 : 0;
      leftLegX = -13;
      rightLegX = 13;
      swordAngle = 2.42;
      swordHandX = -16;
      swordHandY = -26 + bodyDrop;
    } else if (pose === 'WALK') {
      const cycle = [
        { lX: -20, lY: -4, rX: 18, rY: 0, drop: 3, swA: 2.55 },
        { lX: -6, lY: 0, rX: 6, rY: -5, drop: 1, swA: 2.4 },
        { lX: 18, lY: -3, rX: -18, rY: 0, drop: 3, swA: 2.25 },
        { lX: 5, lY: 0, rX: -7, rY: -5, drop: 1, swA: 2.4 },
      ][frameIdx];
      bodyLean = 0.14;
      bodyDrop = cycle.drop;
      leftLegX = cycle.lX;
      leftLegY = cycle.lY;
      rightLegX = cycle.rX;
      rightLegY = cycle.rY;
      swordAngle = cycle.swA;
      swordHandX = -14;
      swordHandY = -26 + bodyDrop;
      hatTilt = 0.14;
    } else if (pose === 'DASH') {
      bodyLean = 0.34;
      bodyDrop = 11;
      leftLegX = -28;
      leftLegY = -2;
      rightLegX = 24;
      rightLegY = 0;
      swordAngle = 2.75;
      swordHandX = -24;
      swordHandY = -20;
      hatTilt = 0.25;
    } else if (pose === 'SLASH') {
      bodyDrop = 8;
      leftLegX = -22;
      rightLegX = 20;
      if (frameIdx === 0) {
        // Combo 1: Low crouching sweeping slash (exact reference pose!)
        bodyLean = 0.18;
        swordAngle = 2.45;
        swordHandX = -22;
        swordHandY = -26;
        offHandX = 12;
        offHandY = -26;
        hatTilt = 0.12;
      } else if (frameIdx === 1) {
        // Combo 2: Forward lunging upward cleave
        bodyLean = 0.24;
        swordAngle = -0.35;
        swordHandX = 24;
        swordHandY = -36;
        offHandX = -14;
        offHandY = -24;
        hatTilt = 0.18;
      } else {
        // Combo 3: Whirlwind cross draw slash
        bodyLean = -0.08;
        swordAngle = 0.15;
        swordHandX = 26;
        swordHandY = -24;
        offHandX = -18;
        offHandY = -34;
        hatTilt = -0.05;
      }
    } else if (pose === 'SKILL') {
      bodyDrop = 4;
      leftLegX = -16;
      rightLegX = 16;
      swordAngle = -1.35;
      swordHandX = 18;
      swordHandY = -44;
      offHandX = -16;
      offHandY = -34;
      hatTilt = -0.06;
    }

    const hipX = cx + bodyLean * 12;
    const hipY = groundY - 24 + bodyDrop;
    const torsoTopX = hipX + bodyLean * 18;
    const torsoTopY = hipY - 24;

    // 0. Ink splatter accents behind the crouching swordsman (수묵 파편 연출)
    ctx.fillStyle = '#141211';
    const splats = [
      [-28, -14, 3.2],
      [-34, -22, 2.1],
      [-22, -6, 4.0],
      [-38, -8, 1.8],
      [26, -18, 2.2],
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
    ctx.quadraticCurveTo(hipX - 34, hipY + 4, hipX - 42, hipY + 18);
    ctx.lineTo(hipX - 30, hipY + 15);
    ctx.lineTo(hipX - 34, hipY + 23);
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

      // Baggy martial arts trousers
      ctx.strokeStyle = '#252321';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.stroke();

      // Bandaged lower shin (각반)
      ctx.strokeStyle = '#4a4540';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX, footY - 3);
      ctx.stroke();

      // Black martial shoe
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

    // Inner white & dark collar V-line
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

    // Flowing crimson sash tails
    ctx.strokeStyle = '#c82217';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(hipX - 4, hipY);
    ctx.quadraticCurveTo(hipX - 18, hipY + 10, hipX - 26, hipY + 18);
    ctx.moveTo(hipX + 2, hipY + 1);
    ctx.quadraticCurveTo(hipX + 8, hipY + 12, hipX + 4, hipY + 20);
    ctx.stroke();

    // 6. Off-hand Arm & Gauntlet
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

    // Wind-blown black hair strands behind head
    ctx.fillStyle = '#12100f';
    ctx.beginPath();
    ctx.moveTo(headX - 4, headY - 4);
    ctx.quadraticCurveTo(headX - 24, headY - 8, headX - 34, headY - 2);
    ctx.quadraticCurveTo(headX - 22, headY + 2, headX - 6, headY + 3);
    ctx.closePath();
    ctx.fill();

    // Face profile under hat
    ctx.fillStyle = '#e0c6a8';
    ctx.beginPath();
    ctx.arc(headX + 2, headY, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Conical Bamboo Hat (삿갓)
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

    // Bamboo hat ribs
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

    // Wrapped forearm bandage
    ctx.strokeStyle = '#4e4842';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo((torsoTopX - 10 + handX) * 0.5, (torsoTopY + 4 + handY) * 0.5);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Hand
    ctx.fillStyle = '#e0c6a8';
    ctx.beginPath();
    ctx.arc(handX, handY, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Katana / Jian Blade extending from hand
    const bladeLen = 44;
    const tipX = handX + Math.cos(swordAngle) * bladeLen;
    const tipY = handY + Math.sin(swordAngle) * bladeLen;
    const pommelX = handX - Math.cos(swordAngle) * 9;
    const pommelY = handY - Math.sin(swordAngle) * 9;

    // Crimson aura glow along blade
    ctx.strokeStyle = 'rgba(184, 29, 19, 0.45)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Hilt
    ctx.strokeStyle = '#181615';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(pommelX, pommelY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Steel blade & bright edge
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

    return canvas;
  }
}
