export type OverwatchStepAction =
  "LEFT" | "CENTER" | "RIGHT" | "JUMP" | "SLIDE";

export interface DoubleSyncChain {
  active: boolean;
  step1: OverwatchStepAction;
  step2: OverwatchStepAction;
  step1Completed: boolean;
  step2Completed: boolean;
}

export interface DoubleSyncReward {
  completed: boolean;
  gapClosureMeters: number; // +12.0m
  staminaBars: number; // +2.0
  streakMultiplier: number; // 2x
}

export function canTriggerDoubleSync(remainingMeters: number): boolean {
  return remainingMeters <= 90;
}

export function createDoubleSyncChain(
  step1: OverwatchStepAction,
  step2: OverwatchStepAction,
): DoubleSyncChain {
  return {
    active: true,
    step1,
    step2,
    step1Completed: false,
    step2Completed: false,
  };
}

export function advanceDoubleSync(
  chain: DoubleSyncChain,
  action: OverwatchStepAction,
): { chain: DoubleSyncChain; reward: DoubleSyncReward } {
  if (!chain.active) {
    return {
      chain,
      reward: {
        completed: false,
        gapClosureMeters: 0,
        staminaBars: 0,
        streakMultiplier: 1,
      },
    };
  }

  if (!chain.step1Completed) {
    if (action === chain.step1) {
      return {
        chain: { ...chain, step1Completed: true },
        reward: {
          completed: false,
          gapClosureMeters: 0,
          staminaBars: 0,
          streakMultiplier: 1,
        },
      };
    }
    return {
      chain: { ...chain, active: false },
      reward: {
        completed: false,
        gapClosureMeters: 0,
        staminaBars: 0,
        streakMultiplier: 1,
      },
    };
  }

  if (action === chain.step2) {
    return {
      chain: { ...chain, step2Completed: true, active: false },
      reward: {
        completed: true,
        gapClosureMeters: 12.0,
        staminaBars: 2.0,
        streakMultiplier: 2,
      },
    };
  }

  return {
    chain: { ...chain, active: false },
    reward: {
      completed: false,
      gapClosureMeters: 0,
      staminaBars: 0,
      streakMultiplier: 1,
    },
  };
}
