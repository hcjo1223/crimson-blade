import { LIGHTFOOT_DASH, PARRY_TIMING_RULES, PLAYER_FEEL_RULES, WEAPON_PASSIVE_RULES } from '@/data/martialArts';
/**
 * Pure TS Player Controller (Mobile-First + PC Hybrid).
 * Zero PixiJS/React imports.
 * Handles:
 * - Mobile Virtual Touch Joystick (analog vector -1..1) + WASD fallback
 * - Auto-Aim / Manual Aim hybrid targeting
 * - Lightfoot Dash (경공·패링): Mobile Touch Button / Shift / Right-Click -> 0.22s Parry (흘리기) window
 *   -> On Parry: negate damage + reflect enemy projectiles + +30% Qi + 155px counter wave + instant 1.6x Counter Art
 * - Overdrive (심법 개방): Mobile Touch Button / Space / E when Qi == 100% -> 5s 50% enemy projectile slow + rotating sword aura
 */
export class PlayerController {
  public x = 1100;
  public y = 1100;
  public readonly radius = 18;
  public facingAngle = 0;

  public hp = 150;
  public maxHp = 150;
  /** 현무빙갑 ★3: damage taken is cut by guardReduction while guardRemaining > 0 (WeaponSystem ticks it). */
  public guardRemaining = 0;
  public guardReduction = 0;
  /** Set when an attack lands on the hero; WeaponSystem consumes it (reactive martial arts). */
  public hitThisFrame = false;
  public qi = 50; // Overdrive gauge (0 ~ 100)
  public readonly maxQi = 100;

  private readonly baseSpeed = 245;
  private readonly dashSpeed = 760;
  private readonly dashDuration = 0.16;

  public dashTimeRemaining = 0;
  public dashCooldownRemaining = 0;
  /** Cooldown of the last dash (for the HUD ring ratio). */
  public dashCooldownTotal = LIGHTFOOT_DASH.baseCooldown;
  public justDodgeWindowRemaining = 0; // 0.22s perfect dodge / parry window
  public invulnerableRemaining = 0;

  // Triggered when Parry / Just Dodge succeeds; consumed by WeaponSystem to emit counter slash + instant Counter Art
  public pendingCounterSlash = false;
  /** Number of enemy projectiles reflected by the latest parry (for SFX/banner). */
  public lastParryReflectedCount = 0;
  /** 심안 (心眼): 2.5s window after Parry empowering the next primary swing into 파갑 일섬. */
  public mindEyeRemaining = 0;
  /** 권법 고유 패시브 「금강보법」: 3타 마무리 적중 시 1.5초간 이동속도 +12%. */
  public fistHasteRemaining = 0;
  /** 구파일방 진영 결속 「정파호신」 (0=비활성, 1=경공 호신강 -35%, 2=호신강 -50% + 진기회복 +35%). */
  public orthodoxTier: 0 | 1 | 2 = 0;
  public orthodoxShieldRemaining = 0;
  public orthodoxShieldReduction = 0;

  // Overdrive (심법 개방: 5 seconds duration)
  public overdriveRemaining = 0;
  public overdriveBladeAngle = 0;

  private dashDirX = 1;
  private dashDirY = 0;

  // Mobile Virtual Joystick analog input (-1..1)
  public joyX = 0;
  public joyY = 0;

  // Mobile action triggers & Auto-Attack toggle (default ON for mobile ergonomics)
  public autoAttackEnabled = true;
  /** Set by the host when the mouse actually moved, so a resting cursor doesn't override movement facing. */
  public mouseAimDirty = false;
  // Last movement direction from the joystick or keyboard (0,0 when standing still)
  private moveDirX = 0;
  private moveDirY = 0;
  public pendingTouchDash = false;
  public pendingTouchOverdrive = false;
  /** Shift was held last frame: a dash fires on the press only, so holding Shift can't chain dashes. */
  private dashKeyWasDown = false;
  /** Dash pressed during cooldown: retried every frame until this runs out (선입력 버퍼). */
  private dashBufferRemaining = 0;
  /** Just took a hit: a dash inside this window still parries it and refunds `lateParryRefund` HP. */
  public lateParryRemaining = 0;
  private lateParryRefund = 0;
  /** I-frames that came from taking a hit (the hero blinks while > 0). */
  public hitInvulnRemaining = 0;
  /** Hit knockback slide velocity (px/s), decays with PLAYER_FEEL_RULES.hitKnockbackDecay. */
  private knockVx = 0;
  private knockVy = 0;
  /** 자동베기 에임 보정: facing locked toward a nearby enemy for the rest of the combo (set by WeaponSystem). */
  public aimAssistRemaining = 0;
  public aimAssistAngle = 0;

  private readonly keys: Set<string> = new Set();
  public mouseScreenX = 0;
  public mouseScreenY = 0;
  public isMouseDown = false;
  public isRightMouseDown = false;
  public hasMouseMoved = false;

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
    this.mindEyeRemaining = 0;
    this.fistHasteRemaining = 0;
    this.orthodoxShieldRemaining = 0;
    this.orthodoxShieldReduction = 0;
    this.overdriveRemaining = 0;
    this.dashBufferRemaining = 0;
    this.lateParryRemaining = 0;
    this.hitInvulnRemaining = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.aimAssistRemaining = 0;
    this.joyX = 0;
    this.joyY = 0;
  }

  /** New run: clears gauges and queued inputs that {@link reset} keeps between chapters. */
  public resetRun(): void {
    this.qi = 50;
    this.guardRemaining = 0;
    this.guardReduction = 0;
    this.hitThisFrame = false;
    this.dashCooldownTotal = LIGHTFOOT_DASH.baseCooldown;
    this.lastParryReflectedCount = 0;
    this.pendingTouchDash = false;
    this.pendingTouchOverdrive = false;
    this.dashKeyWasDown = false;
    this.dashBufferRemaining = 0;
    this.lateParryRemaining = 0;
    this.lateParryRefund = 0;
    this.hitInvulnRemaining = 0;
  }

  public setJoystickVector(nx: number, ny: number): void {
    this.joyX = nx;
    this.joyY = ny;
  }

  public requestDash(): void {
    this.pendingTouchDash = true;
  }

  public requestOverdrive(): void {
    this.pendingTouchOverdrive = true;
  }

  public onKeyDown(code: string): void {
    this.keys.add(code);
  }

  public onKeyUp(code: string): void {
    this.keys.delete(code);
  }

  /** Drops all held input (keys, mouse buttons, joystick) so nothing stays "stuck" after a pause. */
  public clearInput(): void {
    this.keys.clear();
    this.moveDirX = 0;
    this.moveDirY = 0;
    this.isMouseDown = false;
    this.isRightMouseDown = false;
    this.joyX = 0;
    this.joyY = 0;
  }

  public addQi(amount: number): void {
    if (this.overdriveRemaining > 0) return;
    this.qi = Math.min(this.maxQi, this.qi + amount);
  }

  /**
   * Attempts to activate Lightfoot Dash (경공).
   */
  public tryDash(dashCooldownReduction: number): boolean {
    if (this.dashCooldownRemaining > 0 || this.dashTimeRemaining > 0) {
      return false;
    }

    let dx = this.joyX;
    let dy = this.joyY;

    if (Math.hypot(dx, dy) < 0.15) {
      dx = 0;
      dy = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    }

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
    this.facingAngle = Math.atan2(dy, dx);
    this.dashTimeRemaining = this.dashDuration;
    this.dashCooldownTotal = Math.max(
      LIGHTFOOT_DASH.minCooldown,
      LIGHTFOOT_DASH.baseCooldown * (1 - dashCooldownReduction)
    );
    this.dashCooldownRemaining = this.dashCooldownTotal;
    // 0.22 second Parry / Just Dodge (흘리기·패링) window
    this.justDodgeWindowRemaining = PARRY_TIMING_RULES.parryWindowSec;
    // Never shorten an i-frame already running (parry 0.58s / hit 0.35s).
    this.invulnerableRemaining = Math.max(
      this.invulnerableRemaining,
      PARRY_TIMING_RULES.parryWindowSec + 0.02
    );
    // 구파일방 결속 「정파호신」: 경공 시 짧은 호신강 보호막 생성
    if (this.orthodoxTier === 1) {
      this.orthodoxShieldRemaining = 2.0;
      this.orthodoxShieldReduction = 0.35;
    } else if (this.orthodoxTier >= 2) {
      this.orthodoxShieldRemaining = 2.5;
      this.orthodoxShieldReduction = 0.5;
    }
    return true;
  }

  /**
   * Attempts to activate Overdrive (심법 개방) when Qi == 100%.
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
    dashCooldownReduction: number,
    arenaWidth: number,
    arenaHeight: number,
    cameraOffsetX: number,
    cameraOffsetY: number,
    onDashStarted: () => void,
    onOverdriveStarted: () => void
  ): void {
    // Passive Qi trickle (구파일방 2단계 극의 시 +35%)
    if (this.overdriveRemaining > 0) {
      this.overdriveRemaining = Math.max(0, this.overdriveRemaining - dt);
      this.overdriveBladeAngle += dt * 7.5;
    } else {
      const qiRate = this.orthodoxTier >= 2 ? 3.8 * 1.35 : 3.8;
      this.qi = Math.min(this.maxQi, this.qi + qiRate * dt);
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
    if (this.hitInvulnRemaining > 0) {
      this.hitInvulnRemaining = Math.max(0, this.hitInvulnRemaining - dt);
    }
    if (this.lateParryRemaining > 0) {
      this.lateParryRemaining = Math.max(0, this.lateParryRemaining - dt);
    }
    if (this.mindEyeRemaining > 0) {
      this.mindEyeRemaining = Math.max(0, this.mindEyeRemaining - dt);
    }
    if (this.fistHasteRemaining > 0) {
      this.fistHasteRemaining = Math.max(0, this.fistHasteRemaining - dt);
    }
    if (this.orthodoxShieldRemaining > 0) {
      this.orthodoxShieldRemaining = Math.max(0, this.orthodoxShieldRemaining - dt);
    }

    // Check Dash input: Mobile Touch Button / Shift (on press, not while held) / Right-Click
    const dashKeyDown = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const dashKeyPressed = dashKeyDown && !this.dashKeyWasDown;
    this.dashKeyWasDown = dashKeyDown;
    const dashPressed = this.pendingTouchDash || dashKeyPressed || this.isRightMouseDown;
    this.pendingTouchDash = false;
    this.isRightMouseDown = false;
    if (dashPressed) this.dashBufferRemaining = PLAYER_FEEL_RULES.dashBufferSec;
    if (this.dashBufferRemaining > 0) {
      if (this.tryDash(dashCooldownReduction)) {
        this.dashBufferRemaining = 0;
        onDashStarted();
      } else {
        this.dashBufferRemaining = Math.max(0, this.dashBufferRemaining - dt);
      }
    }

    // Check Overdrive input: Mobile Touch Button / Space / E
    if (
      this.pendingTouchOverdrive ||
      this.keys.has('Space') ||
      this.keys.has('KeyE')
    ) {
      this.pendingTouchOverdrive = false;
      if (this.tryOverdrive()) {
        onOverdriveStarted();
      }
    }

    const effectiveSpeedMult =
      this.fistHasteRemaining > 0 ? moveSpeedMult * WEAPON_PASSIVE_RULES.fistHasteMult : moveSpeedMult;

    if (this.dashTimeRemaining > 0) {
      this.dashTimeRemaining -= dt;
      this.x += this.dashDirX * this.dashSpeed * dt;
      this.y += this.dashDirY * this.dashSpeed * dt;
      // a dash cancels the hit slide
      this.knockVx = 0;
      this.knockVy = 0;
    } else {
      if (this.knockVx !== 0 || this.knockVy !== 0) {
        this.x += this.knockVx * dt;
        this.y += this.knockVy * dt;
        const decay = Math.exp(-PLAYER_FEEL_RULES.hitKnockbackDecay * dt);
        this.knockVx *= decay;
        this.knockVy *= decay;
        if (this.knockVx * this.knockVx + this.knockVy * this.knockVy < 100) {
          this.knockVx = 0;
          this.knockVy = 0;
        }
      }
      let vx = this.joyX;
      let vy = this.joyY;
      const joyMag = Math.hypot(vx, vy);

      this.moveDirX = 0;
      this.moveDirY = 0;
      if (joyMag > 0.08) {
        const clampedMag = Math.min(1.0, joyMag);
        const speed = this.baseSpeed * effectiveSpeedMult * clampedMag;
        this.x += (vx / joyMag) * speed * dt;
        this.y += (vy / joyMag) * speed * dt;
        this.moveDirX = vx / joyMag;
        this.moveDirY = vy / joyMag;
      } else {
        vx = 0;
        vy = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) vy -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) vy += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dxMove: {
          vx -= 1;
        }
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) vx += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy);
          const speed = this.baseSpeed * effectiveSpeedMult;
          this.x += (vx / len) * speed * dt;
          this.y += (vy / len) * speed * dt;
          this.moveDirX = vx / len;
          this.moveDirY = vy / len;
        }
      }
    }

    // Clamp inside arena walls
    const margin = 48;
    this.x = Math.max(margin, Math.min(arenaWidth - margin, this.x));
    this.y = Math.max(margin, Math.min(arenaHeight - margin, this.y));

    // Facing (attacks go where the swordsman faces):
    // 1. PC: holding the left mouse button aims at the cursor
    // 2. 자동베기 에임 보정 lock (only set when no enemy is in the cone but one is within ±60°)
    // 3. Otherwise face the movement direction (joystick or WASD)
    // 4. PC: a freshly moved cursor aims at it; standing still keeps the last facing
    if (this.aimAssistRemaining > 0) this.aimAssistRemaining = Math.max(0, this.aimAssistRemaining - dt);
    if (this.isMouseDown && this.hasMouseMoved) {
      this.aimAssistRemaining = 0;
      const worldMouseX = this.mouseScreenX - cameraOffsetX;
      const worldMouseY = this.mouseScreenY - cameraOffsetY;
      this.facingAngle = Math.atan2(worldMouseY - this.y, worldMouseX - this.x);
    } else if (this.aimAssistRemaining > 0) {
      this.facingAngle = this.aimAssistAngle;
    } else if (this.moveDirX !== 0 || this.moveDirY !== 0) {
      this.facingAngle = Math.atan2(this.moveDirY, this.moveDirX);
    } else if (this.mouseAimDirty && this.hasMouseMoved) {
      const worldMouseX = this.mouseScreenX - cameraOffsetX;
      const worldMouseY = this.mouseScreenY - cameraOffsetY;
      this.facingAngle = Math.atan2(worldMouseY - this.y, worldMouseX - this.x);
    }
    this.mouseAimDirty = false;
  }

  /**
   * Consumes the active parry window, grants Qi/invulnerability/Mind Eye, resets dash CD,
   * and flags WeaponSystem to unleash the counter shockwave + instant Counter Art.
   */
  public triggerParrySuccess(reflectedCount = 0): boolean {
    if (this.justDodgeWindowRemaining <= 0) return false;
    this.justDodgeWindowRemaining = 0;
    this.invulnerableRemaining = Math.max(this.invulnerableRemaining, PARRY_TIMING_RULES.parryInvulnSec);
    // Goes through addQi so a parry can't refill the gauge while Overdrive is running.
    this.addQi(PARRY_TIMING_RULES.parryQiGain);
    // Parry shortens the dash cooldown instead of zeroing it, so parry → dash → parry can't loop forever.
    this.dashCooldownRemaining = Math.min(this.dashCooldownRemaining, PARRY_TIMING_RULES.parryDashCooldownSec);
    this.pendingCounterSlash = true;
    this.lastParryReflectedCount = reflectedCount;
    this.mindEyeRemaining = PARRY_TIMING_RULES.mindEyeSec;
    // Late parry (늦은 패링 유예): the hit that just landed is given back
    if (this.lateParryRemaining > 0) {
      this.hp = Math.min(this.maxHp, this.hp + this.lateParryRefund);
      this.lateParryRemaining = 0;
      this.lateParryRefund = 0;
      this.hitInvulnRemaining = 0;
    }
    return true;
  }

  /** `srcX/srcY`: where the blow came from (NaN = no knockback, e.g. a lingering pool tick). */
  public receiveAttack(damage: number, srcX = NaN, srcY = NaN): 'JUST_DODGE' | 'INVULNERABLE' | 'HIT' {
    if (this.triggerParrySuccess(0)) {
      return 'JUST_DODGE';
    }

    if (this.invulnerableRemaining > 0) {
      return 'INVULNERABLE';
    }

    let taken = this.guardRemaining > 0 ? Math.max(1, Math.round(damage * (1 - this.guardReduction))) : damage;
    if (this.orthodoxShieldRemaining > 0) {
      taken = Math.max(1, Math.round(taken * (1 - this.orthodoxShieldReduction)));
      this.orthodoxShieldRemaining = 0;
    }
    const before = this.hp;
    this.hp = Math.max(0, this.hp - taken);
    this.invulnerableRemaining = PLAYER_FEEL_RULES.hitInvulnSec;
    this.hitInvulnRemaining = PLAYER_FEEL_RULES.hitInvulnSec;
    this.hitThisFrame = true;
    if (srcX === srcX && srcY === srcY) {
      // 피격 넉백: shoved away from the source (straight back from the facing if it overlaps the hero)
      let kx = this.x - srcX;
      let ky = this.y - srcY;
      const len = Math.sqrt(kx * kx + ky * ky);
      if (len < 1) {
        kx = -Math.cos(this.facingAngle);
        ky = -Math.sin(this.facingAngle);
      } else {
        kx /= len;
        ky /= len;
      }
      this.knockVx = kx * PLAYER_FEEL_RULES.hitKnockback;
      this.knockVy = ky * PLAYER_FEEL_RULES.hitKnockback;
    }
    // Survived hit: a dash in the next 0.07s still counts as the parry (touch-latency grace)
    if (this.hp > 0) {
      this.lateParryRemaining = PLAYER_FEEL_RULES.lateParryGraceSec;
      this.lateParryRefund = before - this.hp;
    }
    return 'HIT';
  }
}
