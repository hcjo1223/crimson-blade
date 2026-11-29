import { zzfx } from 'zzfx';

/**
 * Procedural sound synthesizer using ZzFX.
 * Zero external audio files required.
 */
export class SoundSynth {
  private static muted = false;

  public static setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public static isMuted(): boolean {
    return this.muted;
  }

  /**
   * Sharp sword swing sound (검기 베기)
   */
  public static playSlash(): void {
    if (this.muted) return;
    try {
      zzfx(...[0.35, 0.1, 420, 0.01, 0.04, 0.09, 4, 1.8, -12, 0, 0, 0, 0, 0.6, 0, 0, 0, 0.7, 0.02]);
    } catch {
      // Ignore AudioContext autoplay restrictions until user interaction
    }
  }

  /**
   * Flesh / ink impact sound (타격음)
   */
  public static playHit(isCrit = false): void {
    if (this.muted) return;
    try {
      if (isCrit) {
        zzfx(...[0.55, 0.05, 190, 0.01, 0.06, 0.16, 3, 2.5, -6, 0, 0, 0, 0, 0.8, 0, 0.2, 0, 0.85, 0.02]);
      } else {
        zzfx(...[0.35, 0.08, 145, 0.01, 0.03, 0.08, 3, 1.9, -8, 0, 0, 0, 0, 0.5, 0, 0.1, 0, 0.75, 0.01]);
      }
    } catch {}
  }

  /**
   * Lightfoot dash / 경공(대시) wind whoosh
   */
  public static playDash(): void {
    if (this.muted) return;
    try {
      zzfx(...[0.3, 0.1, 280, 0.02, 0.06, 0.12, 4, 1.2, 8, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.6, 0.02]);
    } catch {}
  }

  /**
   * Just Dodge / 흘리기 성공 (심안 발동 종소리)
   */
  public static playJustDodge(): void {
    if (this.muted) return;
    try {
      zzfx(...[0.5, 0.02, 880, 0.01, 0.18, 0.35, 1, 1.4, 0, 0, 220, 0.06, 0, 0, 0, 0, 0.04, 0.9, 0.05]);
    } catch {}
  }

  /**
   * Elemental Synergy Explosion (오행 상생 폭발)
   */
  public static playSynergy(): void {
    if (this.muted) return;
    try {
      zzfx(...[0.6, 0.1, 110, 0.02, 0.12, 0.32, 4, 2.2, -3, 0, 0, 0, 0, 1.1, 0, 0.3, 0.05, 0.8, 0.04]);
    } catch {}
  }

  /**
   * Coin / purchase chime (객잔 엽전 소리)
   */
  public static playCoin(): void {
    if (this.muted) return;
    try {
      zzfx(...[0.35, 0.02, 1150, 0.01, 0.06, 0.14, 0, 1.2, 0, 0, 350, 0.05, 0, 0, 0, 0, 0, 0.85, 0.02]);
    } catch {}
  }
}
