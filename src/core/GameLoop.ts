export type UpdateCallback = (dt: number) => void;
export type RenderCallback = (alpha: number) => void;

/**
 * Fixed Timestep GameLoop (60Hz simulation) with Hit-stop (역경직) and Time-scale (심안 슬로우모션) support.
 */
export class GameLoop {
  private readonly fixedDt = 1 / 60;
  private accumulator = 0;
  private lastTime = 0;
  private rafId: number | null = null;
  private running = false;

  private hitStopRemaining = 0;
  private slowMoRemaining = 0;
  private timeScale = 1.0;

  private onUpdate: UpdateCallback;
  private onRender: RenderCallback;

  constructor(onUpdate: UpdateCallback, onRender: RenderCallback) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /**
   * Triggers a brief freeze frame (역경직) on heavy hits or crits.
   */
  public triggerHitStop(durationSeconds: number): void {
    if (durationSeconds > this.hitStopRemaining) {
      this.hitStopRemaining = durationSeconds;
    }
  }

  /**
   * Triggers slow-motion (e.g., on Just Dodge / 흘리기 성공).
   */
  public triggerSlowMo(durationSeconds: number, scale = 0.28): void {
    this.slowMoRemaining = durationSeconds;
    this.timeScale = scale;
  }

  private tick = (now: number): void => {
    if (!this.running) return;

    let frameTime = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (frameTime > 0.1) {
      frameTime = 0.1;
    }

    // Process hit-stop in real time
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining -= frameTime;
      this.onRender(1.0);
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    // Process slow-mo timer in real time
    if (this.slowMoRemaining > 0) {
      this.slowMoRemaining -= frameTime;
      if (this.slowMoRemaining <= 0) {
        this.timeScale = 1.0;
      }
    }

    this.accumulator += frameTime * this.timeScale;

    while (this.accumulator >= this.fixedDt) {
      this.onUpdate(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }

    const alpha = this.accumulator / this.fixedDt;
    this.onRender(alpha);

    this.rafId = requestAnimationFrame(this.tick);
  };
}
