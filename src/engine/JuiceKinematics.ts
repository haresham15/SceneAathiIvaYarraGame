/**
 * Frame-level tactile kinematics: squash-and-stretch envelopes,
 * lane-switch whip tilt & camera banking, hit-stop freeze frames,
 * and Aathiram PERFECT DROP! timing window.
 */

export interface JuiceState {
  scaleX: number;
  scaleY: number;
  spriteTiltDeg: number;
  cameraRollDeg: number;
  hitStopMsRemaining: number;
  cameraThumpPx: number;
}

export function createInitialJuiceState(): JuiceState {
  return {
    scaleX: 1,
    scaleY: 1,
    spriteTiltDeg: 0,
    cameraRollDeg: 0,
    hitStopMsRemaining: 0,
    cameraThumpPx: 0,
  };
}

export function triggerJumpSquash(state: JuiceState): JuiceState {
  return { ...state, scaleX: 0.84, scaleY: 1.18 };
}

export function triggerSlamLanding(state: JuiceState): JuiceState {
  return { ...state, scaleX: 1.24, scaleY: 0.78, cameraThumpPx: 2 };
}

export function triggerLaneWhip(
  state: JuiceState,
  direction: -1 | 1,
): JuiceState {
  return {
    ...state,
    spriteTiltDeg: direction * 8,
    cameraRollDeg: direction * 2.5,
  };
}

export function triggerOverdriveHitStop(state: JuiceState): JuiceState {
  return { ...state, hitStopMsRemaining: 35 };
}

export function stepJuiceState(state: JuiceState, dtMs: number): JuiceState {
  const hitStopMsRemaining = Math.max(0, state.hitStopMsRemaining - dtMs);
  const decay120 = Math.min(1, dtMs / 120);
  const decay160 = Math.min(1, dtMs / 160);
  return {
    scaleX: state.scaleX + (1 - state.scaleX) * decay120,
    scaleY: state.scaleY + (1 - state.scaleY) * decay120,
    spriteTiltDeg: state.spriteTiltDeg * (1 - decay160),
    cameraRollDeg: state.cameraRollDeg * (1 - decay160),
    hitStopMsRemaining,
    cameraThumpPx: Math.max(0, state.cameraThumpPx - dtMs * 0.02),
  };
}

export const AATHIRAM_RING_START_S = 1.8;
export const AATHIRAM_DROP_WINDOW_START_S = 3.2;
export const AATHIRAM_DROP_WINDOW_END_S = 3.45;

export function evaluateAathiramDropTap(elapsedSec: number): {
  isPerfect: boolean;
  bonusScore: number;
  startingClashGauge: number;
} {
  const isPerfect =
    elapsedSec >= AATHIRAM_DROP_WINDOW_START_S &&
    elapsedSec <= AATHIRAM_DROP_WINDOW_END_S;
  return {
    isPerfect,
    bonusScore: isPerfect ? 5000 : 0,
    startingClashGauge: isPerfect ? 50 : 35,
  };
}
