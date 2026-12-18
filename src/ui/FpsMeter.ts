import { useGameStore } from '@/store/useGameStore';

/**
 * 실기기 프레임 측정기 (`?fps=1`). React 리렌더 없이 DOM 텍스트만 0.5초마다 갱신합니다.
 *
 * 1줄: 최근 0.5초 평균 FPS · 그 구간 가장 느린 프레임을 FPS로 환산한 값 · 살아 있는 적 수
 * 2줄: 지금 장의 전투 평균 FPS · 최저(가장 느린 프레임) · 전투 시간 (일시정지·객잔 제외)
 * 3줄: 직전에 끝난 장의 같은 요약 (장이 바뀌어도 남겨 둠)
 *
 * 매 프레임 할당 없음(Zero-GC). 자체 requestAnimationFrame 루프로 브라우저 실제 프레임 간격을 잽니다.
 */
export class FpsMeter {
  private readonly el: HTMLDivElement;
  private readonly getEnemyCount: () => number;
  private rafId: number | null = null;
  private lastTime = 0;

  // 0.5초 표시 구간
  private windowElapsed = 0;
  private windowFrames = 0;
  private windowWorstMs = 0;

  // 현재 장 전투 누계
  private chapter = 0;
  private chapterTime = 0;
  private chapterFrames = 0;
  private chapterWorstMs = 0;

  private liveLine = 'FPS --';
  private chapterLine = '';
  private lastChapterLine = '';

  constructor(getEnemyCount: () => number) {
    this.getEnemyCount = getEnemyCount;
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = [
      'position:fixed',
      // Right edge, just under the HUD (timer box + skill bar): clear of the joystick, the right-thumb
      // buttons and the tavern's bottom 출진 bar.
      'right:6px',
      'top:calc(env(safe-area-inset-top) + 138px)',
      'z-index:200',
      'pointer-events:none',
      'padding:3px 7px',
      'border-radius:3px',
      'background:rgba(0,0,0,0.62)',
      'color:#fff',
      'font:600 11px/1.35 ui-monospace,Menlo,Consolas,monospace',
      'white-space:pre',
      'text-align:right',
    ].join(';');
    el.textContent = this.liveLine;
    document.body.appendChild(el);
    this.el = el;
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.el.remove();
  }

  private tick = (now: number): void => {
    const dtMs = now - this.lastTime;
    this.lastTime = now;

    // A tab switch or a long stall is not a game frame; skip it rather than poison the averages.
    if (dtMs > 0 && dtMs < 1000) {
      this.windowElapsed += dtMs;
      this.windowFrames += 1;
      if (dtMs > this.windowWorstMs) this.windowWorstMs = dtMs;

      const s = useGameStore.getState();
      if (s.phase === 'COMBAT') {
        if (s.currentWave !== this.chapter) this.beginChapter(s.currentWave);
        if (!s.paused) {
          this.chapterTime += dtMs;
          this.chapterFrames += 1;
          if (dtMs > this.chapterWorstMs) this.chapterWorstMs = dtMs;
        }
      }
    }

    if (this.windowElapsed >= 500) {
      this.refreshText();
      this.windowElapsed = 0;
      this.windowFrames = 0;
      this.windowWorstMs = 0;
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private beginChapter(wave: number): void {
    if (this.chapter > 0 && this.chapterFrames > 0) {
      this.lastChapterLine = `지난 ${this.summaryLine()}`;
    }
    this.chapter = wave;
    this.chapterTime = 0;
    this.chapterFrames = 0;
    this.chapterWorstMs = 0;
  }

  private summaryLine(): string {
    const avg = this.chapterTime > 0 ? Math.round((this.chapterFrames * 1000) / this.chapterTime) : 0;
    const low = this.chapterWorstMs > 0 ? Math.round(1000 / this.chapterWorstMs) : 0;
    const secs = Math.round(this.chapterTime / 1000);
    return `${this.chapter}장 평균 ${avg} · 최저 ${low} · ${secs}초`;
  }

  private refreshText(): void {
    const fps = this.windowElapsed > 0 ? Math.round((this.windowFrames * 1000) / this.windowElapsed) : 0;
    const low = this.windowWorstMs > 0 ? Math.round(1000 / this.windowWorstMs) : 0;
    this.liveLine = `FPS ${fps} · 최저 ${low} · 적 ${this.getEnemyCount()}`;
    this.chapterLine = this.chapter > 0 && this.chapterFrames > 0 ? this.summaryLine() : '';
    let text = this.liveLine;
    if (this.chapterLine) text += `\n${this.chapterLine}`;
    if (this.lastChapterLine) text += `\n${this.lastChapterLine}`;
    this.el.textContent = text;
  }
}
