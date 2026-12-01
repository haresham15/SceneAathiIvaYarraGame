/**
 * Wave 2+ Clash Counter-Telegraph Twist:
 * Once per Clash (at 60%-70% gauge), Easwaran flashes crimson with a 0.65s warning ring.
 * Nailing the directional counter blasts +22% gauge + 4,000 bonus; missing pushes -12%.
 */

export type CounterPromptDirection = "DUCK" | "SWIPE_LEFT";

export interface ClashCounterState {
  usedThisClash: boolean;
  active: boolean;
  prompt: CounterPromptDirection;
  remainingMs: number;
}

export function createClashCounterState(): ClashCounterState {
  return {
    usedThisClash: false,
    active: false,
    prompt: "DUCK",
    remainingMs: 0,
  };
}

export function shouldTriggerClashCounter(
  waveIndex: number,
  gaugePercent: number,
  state: ClashCounterState,
): boolean {
  return (
    waveIndex >= 2 &&
    !state.usedThisClash &&
    !state.active &&
    gaugePercent >= 60 &&
    gaugePercent <= 70
  );
}

export function startClashCounter(
  _state: ClashCounterState,
  prompt: CounterPromptDirection = "DUCK",
): ClashCounterState {
  return {
    usedThisClash: true,
    active: true,
    prompt,
    remainingMs: 650,
  };
}

export function resolveClashCounter(
  state: ClashCounterState,
  succeeded: boolean,
): {
  nextState: ClashCounterState;
  gaugeDelta: number;
  bonusScore: number;
} {
  if (!state.active) {
    return { nextState: state, gaugeDelta: 0, bonusScore: 0 };
  }
  return {
    nextState: { ...state, active: false, remainingMs: 0 },
    gaugeDelta: succeeded ? 22 : -12,
    bonusScore: succeeded ? 4000 : 0,
  };
}
