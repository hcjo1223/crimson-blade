import { SoundSynth } from './SoundSynth';

/**
 * 모바일 진동 피드백 (Vibration API). Patterns live in HAPTIC_PATTERNS (data/martialArts.ts) so no array is
 * allocated per call. Silent when sound is muted, and a no-op where the API is missing (iOS Safari, desktop).
 */
export class Haptics {
  private static readonly supported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  public static pulse(pattern: number | number[]): void {
    if (!Haptics.supported || SoundSynth.isMuted()) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // some embedded browsers throw instead of ignoring the call
    }
  }
}
