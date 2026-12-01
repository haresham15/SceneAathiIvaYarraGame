/**
 * Lookahead 4-stem adaptive Web Audio sequencer (25 ms lookahead, 100 ms schedule window)
 * + Visual Beat-Sync Bus (continues via performance.now() even when muted).
 */

export type BeatListener = (beatIndex: number, phase: number) => void;

export const CARNATIC_COIN_SCALE_HZ = [
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5,
] as const;

export function getCoinStreakFrequency(streakIndex: number): number {
  const idx = Math.min(
    CARNATIC_COIN_SCALE_HZ.length - 1,
    Math.max(0, streakIndex),
  );
  return CARNATIC_COIN_SCALE_HZ[idx];
}

export class BeatClock {
  public readonly bpm: number;
  public readonly lookaheadMs = 25;
  public readonly scheduleWindowMs = 100;
  private startPerfMs = 0;
  private lastBeatIndex = -1;
  private listeners = new Set<BeatListener>();
  private activeStems = {
    baseGroove: true,
    bazaarMelody: false,
    highTensionDrive: false,
    aathiramClimax: false,
  };

  constructor(bpm = 132) {
    this.bpm = bpm;
  }

  public start(
    nowPerfMs = typeof performance !== "undefined" ? performance.now() : 0,
  ): void {
    this.startPerfMs = nowPerfMs;
    this.lastBeatIndex = -1;
  }

  public setTierStems(
    tier: 1 | 2 | 3,
    overdrive: boolean,
    aathiram: boolean,
  ): void {
    this.activeStems.baseGroove = true;
    this.activeStems.bazaarMelody = tier >= 2 || overdrive;
    this.activeStems.highTensionDrive = tier >= 3 || overdrive;
    this.activeStems.aathiramClimax = aathiram;
  }

  public getActiveStems(): typeof this.activeStems {
    return { ...this.activeStems };
  }

  public subscribe(listener: BeatListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public tick(
    nowPerfMs = typeof performance !== "undefined" ? performance.now() : 0,
  ): {
    beatIndex: number;
    phase: number;
  } {
    const beatDurationMs = 60000 / this.bpm;
    const elapsed = Math.max(0, nowPerfMs - this.startPerfMs);
    const totalBeats = elapsed / beatDurationMs;
    const beatIndex = Math.floor(totalBeats);
    const phase = totalBeats - beatIndex;

    if (beatIndex > this.lastBeatIndex) {
      this.lastBeatIndex = beatIndex;
      for (const listener of this.listeners) {
        listener(beatIndex, phase);
      }
    }
    return { beatIndex, phase };
  }
}
