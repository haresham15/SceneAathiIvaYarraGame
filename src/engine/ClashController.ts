import type { ClashState } from "../types/game";

export const CLASH_START_GAUGE = 35;
export const CLASH_TAP_IMPULSE = 4.2;
export const CLASH_MIN_TAP_INTERVAL_MS = 71.4; // 14 CPS cap
export const CLASH_BASE_PUSHBACK = 14;
export const CLASH_WAVE_PUSHBACK_STEP = 3.5;
export const CLASH_MAX_PUSHBACK = 32;
export const CLASH_DUTCH_ANGLE_MS = 260;
export const CLASH_HIT_STOP_MS = 50;
export const CLASH_WHITE_OUTLINE_MS = 110;

export type ClashOutcome = "ACTIVE" | "WIN" | "LOSS";

export interface ClashTapResult {
  accepted: boolean;
  crossedThreshold: 50 | 75 | 100 | null;
  outcome: ClashOutcome;
}

export function computeWavePushback(wave: number): number {
  return Math.min(
    CLASH_MAX_PUSHBACK,
    CLASH_BASE_PUSHBACK + Math.max(0, wave - 1) * CLASH_WAVE_PUSHBACK_STEP,
  );
}

export class ClashController {
  private state: ClashState;
  private crossed50 = false;
  private crossed75 = false;

  constructor(wave = 1) {
    this.state = this.createInitialState(wave);
  }

  private createInitialState(wave: number): ClashState {
    return {
      gauge: CLASH_START_GAUGE,
      pushbackPerSec: computeWavePushback(wave),
      elapsedMs: 0,
      lastAcceptedTapMs: -1000,
      hitCount: 0,
      dutchAngleTimerMs: 0,
      hitStopTimerMs: 0,
      whiteOutlineTimerMs: 0,
    };
  }

  public reset(wave: number, initialGauge = CLASH_START_GAUGE): ClashState {
    this.crossed50 = initialGauge >= 50;
    this.crossed75 = initialGauge >= 75;
    this.state = {
      ...this.createInitialState(wave),
      gauge: Math.max(0, Math.min(100, initialGauge)),
    };
    return this.getState();
  }

  public applyGaugeDelta(delta: number): ClashOutcome {
    this.state.gauge = Math.max(0, Math.min(100, this.state.gauge + delta));
    if (delta > 0) {
      this.state.dutchAngleTimerMs = CLASH_DUTCH_ANGLE_MS;
      this.state.hitStopTimerMs = CLASH_HIT_STOP_MS;
      this.state.whiteOutlineTimerMs = CLASH_WHITE_OUTLINE_MS;
    }
    return this.getOutcome();
  }

  public registerTap(nowMs: number = this.state.elapsedMs): ClashTapResult {
    const currentOutcome = this.getOutcome();
    if (currentOutcome !== "ACTIVE") {
      return {
        accepted: false,
        crossedThreshold: null,
        outcome: currentOutcome,
      };
    }

    if (
      nowMs - this.state.lastAcceptedTapMs + 1e-6 <
      CLASH_MIN_TAP_INTERVAL_MS
    ) {
      return {
        accepted: false,
        crossedThreshold: null,
        outcome: currentOutcome,
      };
    }

    this.state.lastAcceptedTapMs = nowMs;
    this.state.hitCount += 1;
    this.state.gauge = Math.min(100, this.state.gauge + CLASH_TAP_IMPULSE);
    this.state.whiteOutlineTimerMs = CLASH_WHITE_OUTLINE_MS;

    let crossedThreshold: 50 | 75 | 100 | null = null;
    if (this.state.gauge >= 100) {
      this.crossed50 = true;
      this.crossed75 = true;
      crossedThreshold = 100;
    } else if (!this.crossed75 && this.state.gauge >= 75) {
      this.crossed50 = true;
      this.crossed75 = true;
      crossedThreshold = 75;
    } else if (!this.crossed50 && this.state.gauge >= 50) {
      this.crossed50 = true;
      crossedThreshold = 50;
    }

    if (crossedThreshold !== null) {
      this.state.dutchAngleTimerMs = CLASH_DUTCH_ANGLE_MS;
      this.state.hitStopTimerMs = CLASH_HIT_STOP_MS;
    }

    return {
      accepted: true,
      crossedThreshold,
      outcome: this.getOutcome(),
    };
  }

  public step(dtMs: number): ClashOutcome {
    if (dtMs <= 0) {
      return this.getOutcome();
    }

    const wasInHitStop = this.state.hitStopTimerMs > 0;
    const isActiveBeforeStep = this.getOutcome() === "ACTIVE";

    this.state.elapsedMs += dtMs;
    this.state.dutchAngleTimerMs = Math.max(
      0,
      this.state.dutchAngleTimerMs - dtMs,
    );
    this.state.hitStopTimerMs = Math.max(0, this.state.hitStopTimerMs - dtMs);
    this.state.whiteOutlineTimerMs = Math.max(
      0,
      this.state.whiteOutlineTimerMs - dtMs,
    );

    if (isActiveBeforeStep && !wasInHitStop) {
      this.state.gauge = Math.max(
        0,
        this.state.gauge - this.state.pushbackPerSec * (dtMs / 1000),
      );
    }

    return this.getOutcome();
  }

  public getOutcome(): ClashOutcome {
    if (this.state.gauge >= 100) {
      return "WIN";
    }
    if (this.state.gauge <= 0) {
      return "LOSS";
    }
    return "ACTIVE";
  }

  public getState(): ClashState {
    return { ...this.state };
  }
}
