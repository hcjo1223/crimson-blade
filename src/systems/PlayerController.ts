/**
 * Pure TS Player Controller.
 * Zero PixiJS/React imports.
 * Handles:
 * - WASD 8-direction normalized movement
 * - Lightfoot Dash (경공): Shift or Mouse Right-Click -> 0.15s Just Dodge (흘리기) window
 *   -> On Just Dodge: negate damage + recover +30% Overdrive Qi + 120px counter sword wave + 0.04s hit-stop
 * - Overdrive (심법 개방): Space or E when Qi == 100% -> 5s 50% enemy projectile slow + rotating sword aura (회전 검강)
 */
export class PlayerController {
  public x = 1100;
  public y = 1100;
  public readonly radius = 18;
  public facingAngle = 0;

  public hp = 150;
  public maxHp = 150;
  public qi = 50; // Overdrive gauge (0 ~ 100)
  public readonly maxQi = 100;

  private readonly baseSpeed = 245;
  private readonly dashSpeed = 760;
  private readonly dashDuration = 0.16;
  private readonly baseDashCooldown = 1.05;

  public dashTimeRemaining = 0;
  public dashCooldownRemaining = 0;
  public justDodgeWindowRemaining = 0; // 0.15s perfect dodge window
  public invulnerableRemaining = 0;

  // Triggered when Just Dodge succeeds; consumed by WeaponSystem to emit 120px counter slash
  public pendingCounterSlash = false;

  // Overdrive (심법 개방: 5 seconds duration)
  public overdriveRemaining = 0;
  public overdriveBladeAngle = 0;

  private dashDirX = 1;
  private dashDirY = 0;

  private readonly keys: Set<string> = new Set();
  public mouseScreenX = 0;
  public mouseScreenY = 0;
  public isMouseDown = false;
  public isRightMouseDown = false;

  public reset(centerX: number, centerY: number, maxHp: number, currentHp: number): void {
    this.x = centerX;
    this.y = centerY;
    this.maxHp = maxHp;
    this.hp = currentHp;
    this.dashTimeRemaining = 0;
    this.dashCooldownRemaining = 0;
    this.justDodgeWindowRemaining = 0;
    this.invulnerableRemaining = 0;
    this.pendingCounterSlash = false;
    this.overdriveRemaining = 0;
  }

  public onKeyDown(code: string): void {
    this.keys.add(code);
  }

  public onKeyUp(code: string): void {
    this.keys.delete(code);
  }

  public addQi(amount: number): void {
    if (this.overdriveRemaining > 0) return;
    this.qi = Math.min(this.maxQi, this.qi + amount);
  }

  /**
   * Attempts to activate Lightfoot Dash (경공) via Shift or Right-Click.
   */
  public tryDash(dashCooldownMult: number): boolean {
    if (this.dashCooldownRemaining > 0 || this.dashTimeRemaining > 0) {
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
    this.dashTimeRemaining = this.dashDuration;
    this.dashCooldownRemaining = Math.max(0.35, this.baseDashCooldown * (1 - dashCooldownMult * 0.5));
    // 0.15 second Just Dodge (흘리기) window
    this.justDodgeWindowRemaining = 0.15;
    this.invulnerableRemaining = 0.2;
    return true;
  }

  /**
   * Attempts to activate Overdrive (심법 개방) via Space or E when Qi == 100%.
   */
  public tryOverdrive(): boolean {
    if (this.qi < this.maxQi || this.overdriveRemaining > 0) {
      return false;
    }
    this.qi = 0;
    this.overdriveRemaining = 5.0;
    return true;
  }

  public update(
    dt: number,
    moveSpeedMult: number,
    dashCooldownMult: number,
    arenaWidth: number,
    arenaHeight: number,
    cameraOffsetX: number,
    cameraOffsetY: number,
    onDashStarted: () => void,
    onOverdriveStarted: () => void
  ): void {
    // Passive Qi trickle
    if (this.overdriveRemaining > 0) {
      this.overdriveRemaining = Math.max(0, this.overdriveRemaining - dt);
      this.overdriveBladeAngle += dt * 7.5;
    } else {
      this.qi = Math.min(this.maxQi, this.qi + 3.5 * dt);
    }

    if (this.dashCooldownRemaining > 0) {
      this.dashCooldownRemaining = Math.max(0, this.dashCooldownRemaining - dt);
    }
    if (this.justDodgeWindowRemaining > 0) {
      this.justDodgeWindowRemaining = Math.max(0, this.justDodgeWindowRemaining - dt);
    }
    if (this.invulnerableRemaining > 0) {
      this.invulnerableRemaining = Math.max(0, this.invulnerableRemaining - dt);
    }

    // Check Dash input: Shift or Right-Click
    if (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.isRightMouseDown
    ) {
      this.isRightMouseDown = false;
      if (this.tryDash(dashCooldownMult)) {
        onDashStarted();
      }
    }

    // Check Overdrive input: Space or E
    if (this.keys.has('Space') || this.keys.has('KeyE')) {
      if (this.tryOverdrive()) {
        onOverdriveStarted();
      }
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

    // Clamp inside arena walls
    const margin = 48;
    this.x = Math.max(margin, Math.min(arenaWidth - margin, this.x));
    this.y = Math.max(margin, Math.min(arenaHeight - margin, this.y));

    // Aim toward mouse cursor in world space
    const worldMouseX = this.mouseScreenX - cameraOffsetX;
    const worldMouseY = this.mouseScreenY - cameraOffsetY;
    this.facingAngle = Math.atan2(worldMouseY - this.y, worldMouseX - this.x);
  }

  /**
   * Processes incoming enemy attack or projectile.
   * On Just Dodge (within 0.15s window):
   * - Negates damage
   * - Immediately restores +30% Overdrive Qi
   * - Emits 120px counter sword wave (`pendingCounterSlash = true`)
   * - Triggers 0.04s hit-stop via caller callback
   */
  public receiveAttack(damage: number): 'JUST_DODGE' | 'INVULNERABLE' | 'HIT' {
    if (this.justDodgeWindowRemaining > 0) {
      this.justDodgeWindowRemaining = 0;
      this.invulnerableRemaining = 0.55;
      this.qi = Math.min(this.maxQi, this.qi + 30); // +30% Overdrive Qi immediately
      this.dashCooldownRemaining = 0;
      this.pendingCounterSlash = true; // 120px counter sword wave
      return 'JUST_DODGE';
    }

    if (this.invulnerableRemaining > 0) {
      return 'INVULNERABLE';
    }

    this.hp = Math.max(0, this.hp - damage);
    this.invulnerableRemaining = 0.35;
    return 'HIT';
  }
}
