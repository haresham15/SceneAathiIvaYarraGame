/**
 * Gentle OutRun-style pseudo-3D road curvature & elevation segment math.
 * Caps |curveFactor| <= 0.35 and |hillFactor| <= 0.20 so 3-lane sightlines
 * remain >= 0.90s and 100% fair.
 */

export interface RoadCurveSegment {
  chunkIndex: number;
  curveFactor: number; // -0.35 .. +0.35
  hillFactor: number; // -0.20 .. +0.20
}

export const MAX_CURVE_FACTOR = 0.35;
export const MAX_HILL_FACTOR = 0.2;

export function clampCurveFactor(value: number): number {
  return Math.max(-MAX_CURVE_FACTOR, Math.min(MAX_CURVE_FACTOR, value));
}

export function clampHillFactor(value: number): number {
  return Math.max(-MAX_HILL_FACTOR, Math.min(MAX_HILL_FACTOR, value));
}

/**
 * Deterministic curve/hill profile for a 100m chunk.
 */
export function getChunkCurveSegment(seed: number, chunkIndex: number): RoadCurveSegment {
  if (chunkIndex <= 0) {
    return { chunkIndex, curveFactor: 0, hillFactor: 0 };
  }
  const hash = Math.sin((seed + 1) * 12.9898 + chunkIndex * 78.233) * 43758.5453;
  const fracA = hash - Math.floor(hash);
  const hashB = Math.sin((seed + 7) * 39.346 + chunkIndex * 11.135) * 24634.6345;
  const fracB = hashB - Math.floor(hashB);

  const curveFactor = clampCurveFactor((fracA * 2 - 1) * MAX_CURVE_FACTOR);
  const hillFactor = clampHillFactor((fracB * 2 - 1) * MAX_HILL_FACTOR);
  return { chunkIndex, curveFactor, hillFactor };
}

/**
 * Computes screen-space X/Y offset for a world depth z (in meters, 0..80)
 * given the active curveFactor and hillFactor.
 */
export function projectCurveOffset(
  zMeters: number,
  curveFactor: number,
  hillFactor: number,
  viewportWidth: number,
  viewportHeight: number
): { dx: number; dy: number } {
  const clampedZ = Math.max(0, Math.min(90, zMeters));
  const t = clampedZ / 60;
  const quadratic = t * t;
  const dx = clampCurveFactor(curveFactor) * quadratic * viewportWidth * 0.26;
  const dy = -clampHillFactor(hillFactor) * quadratic * viewportHeight * 0.14;
  return { dx, dy };
}
