import { SoundSynth } from '@/effects/SoundSynth';

/**
 * Pure TS Player Controller.
 * Handles WASD movement, Lightfoot Dash (경공), and 0.15s Just Dodge (흘리기 / 심안) window.
 */
export class PlayerController {
  public x = 1200;
  public y = 1200;
  public readonly radius = 18;
  public facingAngle = 0;

  public hp = 150;
  public maxHp = 150;
  public qi = 100;
  public readonly maxQi = 100;

  private readonly baseSpeed = 245;
  private readonly dashSpeed = 760;
  private readonly dashDuration = 0.16;
  private readonly baseDashCooldown = 1.1;

  public dashTimeRemaining = 0;
  public dashCooldownRemaining = 0;
  public justDodgeWindowRemaining = 0; // 0.15s perfect parry/dodge window
  public invulnerableRemaining = 0;
  public empoweredNextStrike = false; // Empowered counter-slash after Just Dodge

  private dashDirX = 1;
  private dashDirY = 0;

  private readonly keys: Set<string> = new Set();
  public mouseScreenX = 0;
  public mouseScreenY = 0;
  public isMouseDown = false;

  public reset(centerX: number, centerY: number, maxHp: number, currentHp: number): void {
    this.x = centerX;
    this.y = centerY;
    this.maxHp = maxHp;
    this.hp = currentHp;
    this.qi = this.maxQi;
    this.dashTimeRemaining = 0;
    this.dashCooldownRemaining = 0;
    this.justDodgeWindowRemaining = 0;
    this.invulnerableRemaining = 0;
    this.empoweredNextStrike = false;
  }

  public onKeyDown(code: string): void {
    this.keys.add(code);
  }

  public onKeyUp(code: string): void {
    this.keys.delete(code);
  }

  public tryDash(dashCooldownMult: number): boolean {
    if (this.dashCooldownRemaining > 0 || this.dashTimeRemaining > 0 || this.qi < 22) {
      return false;
    }

    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) {
      dx = Math.cos(this.facingAngle);
      dy = Math.sin(this.facingAngle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    this.dashDirX = dx;
    this.dashDirY = dy;
    this.qi = Math.max(0, this.qi - 22);
    this.dashTimeRemaining = this.dashDuration;
    this.dashCooldownRemaining = Math.max(0.35, this.baseDashCooldown * (1 - dashCooldownMult * 0.5));
    // 0.15 second Just Dodge (흘리기) window at start of dash
    this.justDodgeWindowRemaining = 0.15;
    this.invulnerableRemaining = 0.22;

    SoundSynth.playDash();
    return true;
  }

  public update(
    dt: number,
    moveSpeedMult: number,
    dashCooldownMult: number,
    arenaWidth: number,
    arenaHeight: number,
    cameraOffsetX: number,
    cameraOffsetY: number
  ): void {
    // Regenerate Qi (내공 진기)
    this.qi = Math.min(this.maxQi, this.qi + 20 * dt);

    if (this.dashCooldownRemaining > 0) {
      this.dashCooldownRemaining = Math.max(0, this.dashCooldownRemaining - dt);
    }
    if (this.justDodgeWindowRemaining > 0) {
      this.justDodgeWindowRemaining = Math.max(0, this.justDodgeWindowRemaining - dt);
    }
    if (this.invulnerableRemaining > 0) {
      this.invulnerableRemaining = Math.max(0, this.invulnerableRemaining - dt);
    }

    if (this. keys.has('Space')) {
      this.tryDash(dashCooldownMult);
    }

    if (this.dashTimeRemaining > 0) {
      this.dashTimeRemaining -= dt;
      this.x += this.dashDirX * this.dashSpeed * dt;
      this.y += this.dashDirY * this.dashSpeed * dt;
    } else {
      let vx = 0;
      let vy = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) vy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) vy += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) vx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) vx += 1;

      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy);
        const speed = this.baseSpeed * moveSpeedMult;
        this.x += (vx / len) * speed * dt;
        this.y += (vy / len) * speed * dt;
      }
    }

    // Clamp inside courtyard arena walls
    const margin = 48;
    this.x = Math.max(margin, Math.min(arenaWidth - margin, this.x));
    this.y = Math.max(margin, Math.min(arenaHeight - margin, this.y));

    // Aim toward mouse cursor in world space
    const worldMouseX = this.mouseScreenX - cameraOffsetX;
    const worldMouseY = this.mouseScreenY - cameraOffsetY;
    this.facingAngle = Math.atan2(worldMouseY - this.y, worldMouseX - this.x);
  }

  /**
   * Processes incoming enemy attack.
   * Returns 'JUST_DODGE' if hit landed during the 0.15s perfect parry window,
   * 'INVULNERABLE' if ignored, or 'HIT' if damage was taken.
   */
  public receiveAttack(damage: number): 'JUST_DODGE' | 'INVULNERABLE' | 'HIT' {
    if (this.justDodgeWindowRemaining > 0) {
      this.justDodgeWindowRemaining = 0;
      this.invulnerableRemaining = 0.65;
      this.qi = this.maxQi;
      this.dashCooldownRemaining = 0;
      this.empoweredNextStrike = true;
      SoundSynth.playJustDodge();
      return 'JUST_DODGE';
    }

    if (this.invulnerableRemaining > 0) {
      return 'INVULNERABLE';
    }

    this.hp = Math.max(0, this.hp - damage);
    this.invulnerableRemaining = 0.35;
    SoundSynth.playHit(false);
    return 'HIT';
  }
}
