import type {
  ArcadeGrade,
  CharacterId,
  GameMode,
  ScoreBreakdown,
} from '../types/game';

/**
 * Computes the Takedown Speedrun arcade grade from chase duration and
 * remaining hearts (PRD Section 7).
 */
export function computeArcadeGrade(
  chaseSeconds: number,
  heartsRemaining: number,
): ArcadeGrade {
  if (chaseSeconds < 55.0 && heartsRemaining >= 5.0) {
    return 'S+';
  }
  if (chaseSeconds < 70.0) {
    return 'S';
  }
  if (chaseSeconds < 85.0) {
    return 'A';
  }
  if (chaseSeconds < 105.0) {
    return 'B';
  }
  return 'C';
}

export interface TakedownBreakdownParams {
  mode: GameMode;
  character: CharacterId;
  wave: number;
  chaseSeconds: number;
  clashDurationSec: number;
  heartsRemaining: number;
  coinsCollected: number;
  syncBonusTotal: number;
  overdriveSmashes: number;
  permanentMultiplier: number;
  distanceMeters: number;
  waveBonusTotal?: number;
}

/**
 * Computes the complete Takedown Speedrun score breakdown (PRD Section 7).
 */
export function calculateTakedownBreakdown(
  params: TakedownBreakdownParams,
): ScoreBreakdown {
  const catchTimeBonus = Math.max(
    10000,
    100000 - Math.floor(params.chaseSeconds * 1000),
  );
  const coinAndSyncPoints =
    params.coinsCollected * 250 +
    params.syncBonusTotal +
    params.overdriveSmashes * 300;
  const clashSpeedBonus =
    params.clashDurationSec < 4.0
      ? 15000
      : params.clashDurationSec <= 6.0
        ? 10000
        : 5000;
  const healthMultiplier =
    params.heartsRemaining >= 6.0
      ? 1.5
      : params.heartsRemaining >= 4.0
        ? 1.25
        : 1.0;

  const finalScore = Math.round(
    (catchTimeBonus + coinAndSyncPoints + clashSpeedBonus) * healthMultiplier,
  );
  const grade = computeArcadeGrade(params.chaseSeconds, params.heartsRemaining);

  return {
    mode: params.mode,
    character: params.character,
    wave: params.wave,
    chaseSeconds: params.chaseSeconds,
    clashDurationSec: params.clashDurationSec,
    heartsRemaining: params.heartsRemaining,
    coinsCollected: params.coinsCollected,
    syncBonusTotal: params.syncBonusTotal,
    overdriveSmashes: params.overdriveSmashes,
    waveBonusTotal: params.waveBonusTotal ?? 0,
    catchTimeBonus,
    coinAndSyncPoints,
    clashSpeedBonus,
    healthMultiplier,
    permanentMultiplier: params.permanentMultiplier,
    finalScore,
    grade,
    distanceMeters: params.distanceMeters,
  };
}

export interface EndlessLiveScoreParams {
  distanceMeters: number;
  coins: number;
  syncBonusTotal: number;
  waveTakedownBonusTotal: number;
  permanentMultiplier: number;
}

/**
 * Computes the live Endless Pursuit score scaled by the profile's permanent
 * mission multiplier (PRD Section 7).
 */
export function calculateEndlessLiveScore(
  params: EndlessLiveScoreParams,
): number {
  const basePoints =
    params.distanceMeters * 10 +
    params.coins * 250 +
    params.syncBonusTotal +
    params.waveTakedownBonusTotal;
  return Math.round(basePoints * params.permanentMultiplier);
}
