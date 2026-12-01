export interface NearMissInput {
  obstacleZ: number; // meters from player
  playerLane: number;
  obstacleLane: number;
  tookDamage: boolean;
  alreadyTriggered: boolean;
  currentStreak: number;
}

export interface NearMissResult {
  triggered: boolean;
  label: 'CLOSE CALL! +150' | 'INSANE! +300' | null;
  scoreBonus: number;
  staminaBonus: number; // +0.35 golden stamina segment
  gapClosureMeters: number; // 1.5m off Easwaran's lead
  nextStreak: number;
}

export const NEAR_MISS_MIN_Z = 0.45;
export const NEAR_MISS_MAX_Z = 0.95;

export function evaluateNearMiss(input: NearMissInput): NearMissResult {
  if (input.tookDamage || input.alreadyTriggered) {
    return {
      triggered: false,
      label: null,
      scoreBonus: 0,
      staminaBonus: 0,
      gapClosureMeters: 0,
      nextStreak: input.tookDamage ? 0 : input.currentStreak,
    };
  }

  const inWindow = input.obstacleZ >= NEAR_MISS_MIN_Z && input.obstacleZ <= NEAR_MISS_MAX_Z;
  const adjacentOrCleared = Math.abs(input.playerLane - input.obstacleLane) <= 1;

  if (!inWindow || !adjacentOrCleared) {
    return {
      triggered: false,
      label: null,
      scoreBonus: 0,
      staminaBonus: 0,
      gapClosureMeters: 0,
      nextStreak: input.currentStreak,
    };
  }

  const nextStreak = input.currentStreak + 1;
  const isInsane = nextStreak >= 3;
  return {
    triggered: true,
    label: isInsane ? 'INSANE! +300' : 'CLOSE CALL! +150',
    scoreBonus: isInsane ? 300 : 150,
    staminaBonus: 0.35,
    gapClosureMeters: 1.5,
    nextStreak,
  };
}
