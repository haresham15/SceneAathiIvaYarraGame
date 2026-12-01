import type {
  BazaarChunk,
  ChaseTier,
  LaneIndex,
  ObstacleHeight,
  ObstacleKind,
  ObstacleRow,
  RunModifier,
  ShopfrontKind,
  ShopfrontSlot,
} from "../types/game";

/**
 * Deterministic 32-bit Mulberry32 pseudo-random number generator.
 */
export class Mulberry32 {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  getState(): number {
    return this.state >>> 0;
  }

  setState(state: number): void {
    this.state = state >>> 0;
  }

  /**
   * Advances PRNG state and returns a float in [0, 1).
   */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Returns a uniformly distributed integer in [min, maxInclusive].
   */
  nextInt(min: number, maxInclusive: number): number {
    if (maxInclusive < min) {
      throw new RangeError(
        `Invalid nextInt bounds: min=${min}, maxInclusive=${maxInclusive}`,
      );
    }
    const span = maxInclusive - min + 1;
    return min + Math.floor(this.next() * span);
  }
}

export const MIN_DENSE_SPACING_BY_TIER: Record<ChaseTier, number> = {
  1: 18,
  2: 15,
  3: 12,
};

export const SCROLL_SPEED_BY_TIER: Record<ChaseTier, number> = {
  1: 24,
  2: 30,
  3: 35,
};

export type PassableStance = "RUN" | "JUMP" | "SLIDE";

const LANE_INDEX_MAP: readonly [LaneIndex, LaneIndex, LaneIndex] = [-1, 0, 1];

const LOW_KINDS: readonly ObstacleKind[] = [
  "PARKED_AUTO",
  "SPICE_SACKS",
  "PEDESTRIAN",
  "MOVING_AUTO",
];

const HIGH_KINDS: readonly ObstacleKind[] = ["ANGRY_EMOJI_PAIR"];

const FULL_KINDS: readonly ObstacleKind[] = ["MOVING_AUTO", "CAMEO_BLOCKER"];

const LEFT_SHOPFRONT_KINDS: readonly ShopfrontKind[] = [
  "TEXTILE_SHOP",
  "ELECTRONICS_REPAIR",
  "SWEET_SHOP",
  "TEA_STALL",
  "PROVISION_STORE",
  "SHUTTERED_TERRACOTTA",
];

const RIGHT_SHOPFRONT_KINDS: readonly ShopfrontKind[] = [
  "HARDWARE_STORE",
  "TEXTILE_SHOP",
  "ELECTRONICS_REPAIR",
  "SWEET_SHOP",
  "TEA_STALL",
  "PROVISION_STORE",
  "SHUTTERED_TERRACOTTA",
];

const SHOPFRONT_Z_POSITIONS: readonly number[] = [10, 30, 50, 70, 90];

export function getPassableStances(
  cell: ObstacleHeight | null,
): PassableStance[] {
  switch (cell) {
    case null:
      return ["RUN", "JUMP", "SLIDE"];
    case "LOW":
      return ["JUMP"];
    case "HIGH":
      return ["SLIDE"];
    case "FULL":
      return [];
  }
}

function getTransitionFailureReason(
  prevRow: ObstacleRow | null,
  nextRow: ObstacleRow,
  tier: ChaseTier,
  lastDenseZ: number,
): string | null {
  if (
    nextRow.isDense &&
    nextRow.zOffsetM - lastDenseZ < MIN_DENSE_SPACING_BY_TIER[tier]
  ) {
    return `Dense row spacing violation at z=${nextRow.zOffsetM}: ${nextRow.zOffsetM - lastDenseZ}m < ${MIN_DENSE_SPACING_BY_TIER[tier]}m (tier ${tier})`;
  }

  if (prevRow === null) {
    const hasOpenCell =
      getPassableStances(nextRow.cells[0]).length > 0 ||
      getPassableStances(nextRow.cells[1]).length > 0 ||
      getPassableStances(nextRow.cells[2]).length > 0;
    return hasOpenCell
      ? null
      : `Row at z=${nextRow.zOffsetM} has zero passable cells`;
  }

  const dz = nextRow.zOffsetM - prevRow.zOffsetM;
  if (dz <= 0) {
    return `Non-increasing row zOffsetM: prev=${prevRow.zOffsetM}, next=${nextRow.zOffsetM}`;
  }

  const prevPassableLanes: number[] = [];
  for (let lane = 0; lane < 3; lane++) {
    if (getPassableStances(prevRow.cells[lane]).length > 0) {
      prevPassableLanes.push(lane);
    }
  }
  if (prevPassableLanes.length === 0) {
    return `Previous row at z=${prevRow.zOffsetM} has zero passable cells`;
  }

  let reachablePassableCount = 0;
  for (let nextLane = 0; nextLane < 3; nextLane++) {
    const nextStances = getPassableStances(nextRow.cells[nextLane]);
    if (nextStances.length === 0) {
      continue;
    }
    const reachableFromPrev = prevPassableLanes.some(
      (prevLane) => Math.abs(nextLane - prevLane) <= 1,
    );
    if (reachableFromPrev) {
      reachablePassableCount += nextStances.length;
    }
  }

  if (reachablePassableCount === 0) {
    return `Row at z=${nextRow.zOffsetM} has no reachable passable cell within 1 lane switch from z=${prevRow.zOffsetM}`;
  }

  const speed = SCROLL_SPEED_BY_TIER[tier];
  const inForcedJumpLandingWindow = dz <= speed * 0.62 && dz >= speed * 0.35;
  const escapeMarginDz = speed * 0.11 + speed * 0.52;

  if (inForcedJumpLandingWindow) {
    for (let lane = 0; lane < 3; lane++) {
      const prevStances = getPassableStances(prevRow.cells[lane]);
      const onlyJumpPassable =
        prevStances.length === 1 && prevStances[0] === "JUMP";
      if (onlyJumpPassable && nextRow.cells[lane] === "FULL") {
        const hasAdjacentEscape = ([lane - 1, lane + 1] as const).some(
          (adj) =>
            adj >= 0 &&
            adj <= 2 &&
            getPassableStances(nextRow.cells[adj]).length > 0 &&
            dz >= escapeMarginDz,
        );
        if (!hasAdjacentEscape) {
          return `Forced jump landing-zone FULL blocker in lane ${lane} at z=${nextRow.zOffsetM} (dz=${dz.toFixed(2)}m, tier ${tier})`;
        }
      }
    }
  }

  return null;
}

export function validateRowTransition(
  prevRow: ObstacleRow | null,
  nextRow: ObstacleRow,
  tier: ChaseTier,
  lastDenseZ: number,
): boolean {
  return (
    getTransitionFailureReason(prevRow, nextRow, tier, lastDenseZ) === null
  );
}

export function validateChunkSolvability(
  chunk: BazaarChunk,
  initialPrevRow?: ObstacleRow | null,
): { valid: boolean; reason?: string } {
  if (chunk.lengthM !== 100) {
    return {
      valid: false,
      reason: `Invalid chunk lengthM=${chunk.lengthM}; expected 100`,
    };
  }

  let prevRow: ObstacleRow | null = null;
  let lastDenseZ = -Infinity;

  if (initialPrevRow) {
    const firstZ = chunk.rows.length > 0 ? chunk.rows[0].zOffsetM : 0;
    const isCrossChunkLocal =
      initialPrevRow.zOffsetM >= 0 &&
      ((chunk.chunkIndex > 0 && firstZ < chunk.lengthM) ||
        initialPrevRow.zOffsetM >= firstZ);
    prevRow = isCrossChunkLocal
      ? { ...initialPrevRow, zOffsetM: initialPrevRow.zOffsetM - chunk.lengthM }
      : initialPrevRow;
    if (prevRow.isDense) {
      lastDenseZ = prevRow.zOffsetM;
    }
  }

  for (let i = 0; i < chunk.rows.length; i++) {
    const row = chunk.rows[i];
    if (row.cells.length !== 3 || row.kinds.length !== 3) {
      return {
        valid: false,
        reason: `Row ${i} at z=${row.zOffsetM} does not have 3 lanes`,
      };
    }

    const failure = getTransitionFailureReason(
      prevRow,
      row,
      chunk.tier,
      lastDenseZ,
    );
    if (
      failure !== null ||
      !validateRowTransition(prevRow, row, chunk.tier, lastDenseZ)
    ) {
      return {
        valid: false,
        reason:
          failure ??
          `Row ${i} failed validateRowTransition at z=${row.zOffsetM}`,
      };
    }

    if (row.isDense) {
      lastDenseZ = row.zOffsetM;
    }
    prevRow = row;
  }

  return { valid: true };
}

function pickObstacleKind(
  height: ObstacleHeight | null,
  modifier: RunModifier,
  prng: Mulberry32,
): ObstacleKind | null {
  if (height === null) {
    return null;
  }
  if (height === "HIGH") {
    return HIGH_KINDS[prng.nextInt(0, HIGH_KINDS.length - 1)];
  }
  if (height === "FULL") {
    if (modifier === "RUSH_HOUR" && prng.next() < 0.72) {
      return "MOVING_AUTO";
    }
    return FULL_KINDS[prng.nextInt(0, FULL_KINDS.length - 1)];
  }

  // LOW height
  if (modifier === "RUSH_HOUR" && prng.next() < 0.45) {
    return "MOVING_AUTO";
  }
  if (modifier === "FESTIVAL_BAZAAR" && prng.next() < 0.45) {
    return "PEDESTRIAN";
  }
  return LOW_KINDS[prng.nextInt(0, LOW_KINDS.length - 1)];
}

function pickRandomHeight(
  tier: ChaseTier,
  modifier: RunModifier,
  prng: Mulberry32,
): ObstacleHeight {
  const roll = prng.next();
  if (tier === 1) {
    if (roll < 0.58) return "LOW";
    if (roll < 0.78) return "HIGH";
    return "FULL";
  }
  if (tier === 2) {
    if (modifier === "RUSH_HOUR" && roll < 0.35) return "FULL";
    if (roll < 0.44) return "LOW";
    if (roll < 0.76) return "HIGH";
    return "FULL";
  }
  // Tier 3
  if (roll < 0.36) return "LOW";
  if (roll < 0.68) return "HIGH";
  return "FULL";
}

function buildRowFromCells(
  zOffsetM: number,
  cells: readonly [
    ObstacleHeight | null,
    ObstacleHeight | null,
    ObstacleHeight | null,
  ],
  modifier: RunModifier,
  prng: Mulberry32,
  prevRow: ObstacleRow | null,
): ObstacleRow {
  const kinds: [ObstacleKind | null, ObstacleKind | null, ObstacleKind | null] =
    [
      pickObstacleKind(cells[0], modifier, prng),
      pickObstacleKind(cells[1], modifier, prng),
      pickObstacleKind(cells[2], modifier, prng),
    ];

  const occupiedCount =
    (cells[0] !== null ? 1 : 0) +
    (cells[1] !== null ? 1 : 0) +
    (cells[2] !== null ? 1 : 0);
  const isDense = occupiedCount >= 2;

  const { coinLanes, coinArcHeight } = buildCoinsForRow(
    cells,
    prevRow,
    modifier,
    prng,
  );

  return {
    zOffsetM,
    cells,
    kinds,
    coinLanes,
    coinArcHeight,
    isDense,
  };
}

function buildCoinsForRow(
  cells: readonly [
    ObstacleHeight | null,
    ObstacleHeight | null,
    ObstacleHeight | null,
  ],
  prevRow: ObstacleRow | null,
  modifier: RunModifier,
  prng: Mulberry32,
): { coinLanes: LaneIndex[]; coinArcHeight: number } {
  const openLanes: number[] = [];
  const lowLanes: number[] = [];

  for (let lane = 0; lane < 3; lane++) {
    const isReachable =
      prevRow === null ||
      [0, 1, 2].some(
        (prevLane) =>
          Math.abs(lane - prevLane) <= 1 &&
          getPassableStances(prevRow.cells[prevLane]).length > 0,
      );
    if (!isReachable) {
      continue;
    }
    if (cells[lane] === null) {
      openLanes.push(lane);
    } else if (cells[lane] === "LOW") {
      lowLanes.push(lane);
    }
  }

  const candidateLanes = openLanes.length > 0 ? openLanes : lowLanes;
  if (candidateLanes.length === 0) {
    return { coinLanes: [], coinArcHeight: 0.6 };
  }

  const isFestival = modifier === "FESTIVAL_BAZAAR";
  // Standard spawns 1 coin lane ~75% of rows; Festival Bazaar boosts probability & adds 2nd lane for >= +20% coins.
  const spawnChance = isFestival ? 0.92 : 0.75;
  if (prng.next() >= spawnChance) {
    return { coinLanes: [], coinArcHeight: 0.6 };
  }

  const primaryIdx = candidateLanes[prng.nextInt(0, candidateLanes.length - 1)];
  const chosen: LaneIndex[] = [LANE_INDEX_MAP[primaryIdx]];

  if (isFestival && candidateLanes.length > 1 && prng.next() < 0.35) {
    const remaining = candidateLanes.filter((l) => l !== primaryIdx);
    const secondaryIdx = remaining[prng.nextInt(0, remaining.length - 1)];
    chosen.push(LANE_INDEX_MAP[secondaryIdx]);
  }

  const hasLowArc = chosen.some((laneIdx) => cells[laneIdx + 1] === "LOW");
  const coinArcHeight = hasLowArc ? 2.0 : 0.6;

  return { coinLanes: chosen, coinArcHeight };
}

function generateValidRow(
  zOffsetM: number,
  tier: ChaseTier,
  modifier: RunModifier,
  prng: Mulberry32,
  prevRow: ObstacleRow | null,
  lastDenseZ: number,
): ObstacleRow {
  const canPlaceDense =
    zOffsetM - lastDenseZ >= MIN_DENSE_SPACING_BY_TIER[tier];
  const denseChance = tier === 1 ? 0.35 : tier === 2 ? 0.58 : 0.78;
  const maxAttempts = 16;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const wantDense = canPlaceDense && prng.next() < denseChance;
    const cells: [
      ObstacleHeight | null,
      ObstacleHeight | null,
      ObstacleHeight | null,
    ] = [null, null, null];

    if (wantDense) {
      // Choose 2 lanes (or occasionally 3 non-FULL lanes in Tier 2/3)
      const threeLaneGate = tier >= 2 && prng.next() < 0.2;
      if (threeLaneGate) {
        const safeHeight: ObstacleHeight = prng.next() < 0.5 ? "LOW" : "HIGH";
        cells[0] = safeHeight;
        cells[1] = safeHeight;
        cells[2] = safeHeight;
      } else {
        const openLane = prng.nextInt(0, 2);
        for (let lane = 0; lane < 3; lane++) {
          if (lane !== openLane) {
            cells[lane] = pickRandomHeight(tier, modifier, prng);
          }
        }
      }
    } else {
      const blockedLane = prng.nextInt(0, 2);
      cells[blockedLane] = pickRandomHeight(tier, modifier, prng);
    }

    const candidate = buildRowFromCells(
      zOffsetM,
      cells,
      modifier,
      prng,
      prevRow,
    );
    if (validateRowTransition(prevRow, candidate, tier, lastDenseZ)) {
      return candidate;
    }
  }

  // Deterministic repair: try safe single-lane non-dense obstacles before empty fallback.
  const repairHeights: readonly ObstacleHeight[] = ["HIGH", "LOW", "FULL"];
  for (let lane = 0; lane < 3; lane++) {
    for (const height of repairHeights) {
      const cells: [
        ObstacleHeight | null,
        ObstacleHeight | null,
        ObstacleHeight | null,
      ] = [null, null, null];
      cells[lane] = height;
      const repaired = buildRowFromCells(
        zOffsetM,
        cells,
        modifier,
        prng,
        prevRow,
      );
      if (validateRowTransition(prevRow, repaired, tier, lastDenseZ)) {
        return repaired;
      }
    }
  }

  // Guaranteed open row fallback.
  return buildRowFromCells(
    zOffsetM,
    [null, null, null],
    modifier,
    prng,
    prevRow,
  );
}

function generateShopfronts(prng: Mulberry32): ShopfrontSlot[] {
  const hardwareSlotIndex = prng.nextInt(0, SHOPFRONT_Z_POSITIONS.length - 1);
  const slots: ShopfrontSlot[] = [];

  for (let i = 0; i < SHOPFRONT_Z_POSITIONS.length; i++) {
    const leftKind =
      LEFT_SHOPFRONT_KINDS[prng.nextInt(0, LEFT_SHOPFRONT_KINDS.length - 1)];
    const rightKind =
      i === hardwareSlotIndex
        ? "HARDWARE_STORE"
        : RIGHT_SHOPFRONT_KINDS[
            prng.nextInt(0, RIGHT_SHOPFRONT_KINDS.length - 1)
          ];

    slots.push({
      z: SHOPFRONT_Z_POSITIONS[i],
      leftKind,
      rightKind,
    });
  }

  return slots;
}

export function generateBazaarChunk(
  chunkIndex: number,
  tier: ChaseTier,
  modifier: RunModifier,
  prng: Mulberry32,
  priorRow?: ObstacleRow | null,
): BazaarChunk {
  const lengthM = 100 as const;
  const rows: ObstacleRow[] = [];

  let prevRow: ObstacleRow | null = priorRow
    ? {
        ...priorRow,
        zOffsetM:
          priorRow.zOffsetM >= 0
            ? priorRow.zOffsetM - lengthM
            : priorRow.zOffsetM,
      }
    : null;
  let lastDenseZ =
    prevRow !== null && prevRow.isDense ? prevRow.zOffsetM : -Infinity;

  const minStep = tier === 1 ? 11 : tier === 2 ? 9 : 8;
  const maxStep = tier === 1 ? 17 : tier === 2 ? 15 : 13;

  // Keep rows within [10, 90] so cross-chunk spacing is >= 20m (> max tier spacing 18m).
  let currentZ = prng.nextInt(10, 15);
  if (prevRow !== null && currentZ <= prevRow.zOffsetM) {
    currentZ = Math.floor(prevRow.zOffsetM) + minStep;
  }

  while (currentZ <= 90) {
    const row = generateValidRow(
      currentZ,
      tier,
      modifier,
      prng,
      prevRow,
      lastDenseZ,
    );
    rows.push(row);
    if (row.isDense) {
      lastDenseZ = row.zOffsetM;
    }
    prevRow = row;

    const baseStep = prng.nextInt(minStep, maxStep);
    const step =
      modifier === "FESTIVAL_BAZAAR"
        ? Math.max(minStep, baseStep - 1)
        : baseStep;
    currentZ += step;
  }

  const shopfronts = generateShopfronts(prng);

  return {
    chunkIndex,
    lengthM,
    tier,
    modifier,
    rows,
    shopfronts,
  };
}
