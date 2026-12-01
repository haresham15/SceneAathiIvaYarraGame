export interface RoadCurveSegment {
  chunkIndex: number;
  curveFactor: number;
  hillFactor: number;
}

export const MAX_CURVE_FACTOR = 0.35;
export const MAX_HILL_FACTOR = 0.2;

export function clampCurveFactor(value: number): number {
  return Math.max(-MAX_CURVE_FACTOR, Math.min(MAX_CURVE_FACTOR, value));
}

export function clampHillFactor(value: number): number {
  return Math.max(-MAX_HILL_FACTOR, Math.min(MAX_HILL_FACTOR, value));
}

export function getChunkCurveSegment(
  seed: number,
  chunkIndex: number,
): RoadCurveSegment {
  if (chunkIndex <= 0) return { chunkIndex, curveFactor: 0, hillFactor: 0 };
  const hash =
    Math.sin((seed + 1) * 12.9898 + chunkIndex * 78.233) * 43758.5453;
  const fracA = hash - Math.floor(hash);
  const hashB =
    Math.sin((seed + 7) * 39.346 + chunkIndex * 11.135) * 24634.6345;
  const fracB = hashB - Math.floor(hashB);
  return {
    chunkIndex,
    curveFactor: clampCurveFactor((fracA * 2 - 1) * MAX_CURVE_FACTOR),
    hillFactor: clampHillFactor((fracB * 2 - 1) * MAX_HILL_FACTOR),
  };
}

export function projectCurveOffset(
  zMeters: number,
  curveFactor: number,
  hillFactor: number,
  viewportWidth: number,
  viewportHeight: number,
): { dx: number; dy: number } {
  const clampedZ = Math.max(0, Math.min(90, zMeters));
  const t = clampedZ / 60;
  const quadratic = t * t;
  return {
    dx: clampCurveFactor(curveFactor) * quadratic * viewportWidth * 0.26,
    dy: -clampHillFactor(hillFactor) * quadratic * viewportHeight * 0.14,
  };
}
