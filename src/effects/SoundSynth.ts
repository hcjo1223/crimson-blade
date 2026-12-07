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

  private static lastFinisherAt = 0;

  /**
   * 마무리 일격 (3rd swing of the 연타): deep thud with a metallic tail.
   * Throttled so a finisher that hits many enemies plays one impact, not a pile-up.
   */
  public static playFinisher(): void {
    if (this.muted) return;
    const now = performance.now();
    if (now - this.lastFinisherAt < 70) return;
    this.lastFinisherAt = now;
    try {
      zzfx(...[0.7, 0.04, 95, 0.005, 0.07, 0.22, 3, 2.8, -4, 0, 0, 0, 0, 1.2, 0, 0.35, 0.02, 0.9, 0.03]);
      zzfx(...[0.25, 0.05, 620, 0.005, 0.03, 0.12, 2, 1.6, -10, 0, 0, 0, 0, 0.3, 0, 0, 0, 0.6, 0.02]);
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
   * Parry / 쳐내기 성공 (쇳소리 쨍! + 투사체 반사 공명음)
   */
  public static playParryClang(reflectedCount = 0): void {
    if (this.muted) return;
    try {
      // High metallic steel clash
      zzfx(...[0.72, 0.01, 1520, 0.004, 0.09, 0.28, 2, 1.9, -4, 0, 320, 0.04, 0, 0.35, 0, 0.1, 0.02, 0.92, 0.03]);
      // Deep resonant parry bell
      zzfx(...[0.52, 0.02, 740, 0.008, 0.16, 0.36, 1, 1.4, 0, 0, 180, 0.05, 0, 0, 0, 0, 0.03, 0.88, 0.04]);
      if (reflectedCount > 0) {
        // Extra crisp ricochet ping when enemy projectiles fly back!
        zzfx(...[0.45, 0.02, 2100, 0.004, 0.05, 0.18, 0, 1.2, 6, 0, 480, 0.03, 0, 0, 0, 0, 0, 0.85, 0.02]);
      }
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

  /**
   * Boss Entrance War Drum + Bronze Gong (보스 강림 북·징 소리)
   */
  public static playBossIntro(): void {
    if (this.muted) return;
    try {
      // Deep taiko boom
      zzfx(...[0.85, 0.03, 72, 0.01, 0.16, 0.45, 3, 2.6, -2.5, 0, 0, 0, 0, 1.1, 0, 0.25, 0.03, 0.9, 0.05]);
      // Metallic bronze gong resonance
      zzfx(...[0.45, 0.04, 240, 0.02, 0.35, 0.75, 2, 1.4, -1.2, 0, 0, 0, 0.08, 0.4, 0, 0.15, 0.06, 0.75, 0.08]);
    } catch {}
  }

  /**
   * Boss Phase 2 Awakening Roar + Gong Shatter (보스 2페이즈 각성)
   */
  public static playBossPhase2(): void {
    if (this.muted) return;
    try {
      zzfx(...[0.9, 0.05, 64, 0.01, 0.25, 0.65, 4, 3.0, -1.8, 0, 0, 0, 0, 1.5, 0, 0.45, 0.05, 0.92, 0.06]);
      zzfx(...[0.5, 0.02, 340, 0.02, 0.22, 0.55, 1, 1.8, 4.5, 0, 120, 0.08, 0, 0.3, 0, 0.1, 0.04, 0.8, 0.04]);
    } catch {}
  }

  /**
   * Weapon-specific Overdrive activation SFX (심법 개방: 도법 발도 / 권법 범종 / 창법 열공)
   */
  public static playOverdrive(weaponId: string): void {
    if (this.muted) return;
    try {
      if (weaponId === 'fist') {
        // 금강불괴: resonant temple bronze bell + low shockwave boom
        zzfx(...[0.75, 0.02, 165, 0.01, 0.22, 0.55, 1, 1.6, -1.2, 0, 0, 0, 0.06, 0.3, 0, 0.1, 0.04, 0.88, 0.06]);
        zzfx(...[0.48, 0.02, 520, 0.01, 0.28, 0.62, 0, 1.2, 0, 0, 110, 0.06, 0, 0, 0, 0, 0.05, 0.85, 0.05]);
      } else if (weaponId === 'spear') {
        // 뇌창폭풍: piercing wind-lance sweep + electric crackle
        zzfx(...[0.65, 0.03, 980, 0.01, 0.14, 0.36, 4, 2.2, 9.5, 0, 260, 0.04, 0, 0.8, 0, 0.15, 0.02, 0.88, 0.03]);
        zzfx(...[0.45, 0.04, 1680, 0.008, 0.1, 0.26, 2, 1.7, -8, 0, 420, 0.03, 0, 0.5, 0, 0, 0, 0.82, 0.02]);
      } else {
        // 패왕검역 (saber): heavy ink-blade unsheath + deep slash roar
        zzfx(...[0.72, 0.03, 125, 0.01, 0.16, 0.42, 3, 2.7, -4.5, 0, 0, 0, 0, 1.2, 0, 0.3, 0.03, 0.9, 0.04]);
        zzfx(...[0.52, 0.02, 760, 0.006, 0.12, 0.32, 2, 1.9, -11, 0, 180, 0.04, 0, 0.45, 0, 0, 0.02, 0.86, 0.03]);
      }
    } catch {}
  }
}
