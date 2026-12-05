export type HapticEvent =
  | "LANE_SWITCH"
  | "COIN_PICKUP"
  | "NEAR_MISS"
  | "MAYA_SYNC"
  | "OVERDRIVE"
  | "AATHIRAM_DROP"
  | "CLASH_TAP";

const HAPTIC_PATTERNS: Record<HapticEvent, number | number[]> = {
  LANE_SWITCH: 8,
  COIN_PICKUP: 8,
  NEAR_MISS: [10, 30, 10], // quick double tick: "close call"
  MAYA_SYNC: [12, 24, 18], // rising pulse: teammate sync
  OVERDRIVE: [30, 30, 60],
  AATHIRAM_DROP: [30, 30, 60],
  CLASH_TAP: 10,
};

export class HapticsManager {
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public trigger(event: HapticEvent): void {
    if (!this.enabled) return;
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function" &&
      // Browsers block (and warn about) vibration before the first gesture.
      (navigator.userActivation?.hasBeenActive ?? true)
    ) {
      try {
        navigator.vibrate(HAPTIC_PATTERNS[event]);
      } catch {
        // Ignore unsupported environments
      }
    }
  }
}
