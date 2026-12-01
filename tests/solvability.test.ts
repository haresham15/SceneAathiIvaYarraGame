import { describe, it, expect } from "vitest";
import {
  MIN_DENSE_SPACING_BY_TIER,
  Mulberry32,
  SCROLL_SPEED_BY_TIER,
  generateBazaarChunk,
  getPassableStances,
  validateChunkSolvability,
  validateRowTransition,
} from "../src/engine/BazaarGenerator";
import type { ChaseTier, ObstacleRow, RunModifier } from "../src/types/game";

const DAILY_SCENE_SEED = 20261130;

function makeRow(
  zOffsetM: number,
  cells: ObstacleRow["cells"],
  isDense: boolean,
): ObstacleRow {
  return {
    zOffsetM,
    cells,
    kinds: [
      cells[0] === null
        ? null
        : cells[0] === "HIGH"
          ? "ANGRY_EMOJI_PAIR"
          : "PARKED_AUTO",
      cells[1] === null
        ? null
        : cells[1] === "HIGH"
          ? "ANGRY_EMOJI_PAIR"
          : "PARKED_AUTO",
      cells[2] === null
        ? null
        : cells[2] === "HIGH"
          ? "ANGRY_EMOJI_PAIR"
          : "PARKED_AUTO",
    ],
    coinLanes: [],
    coinArcHeight: 0.6,
    isDense,
  };
}

describe("Mulberry32 PRNG", () => {
  it("produces deterministic sequences for the same seed and diverges for different seeds", () => {
    const a = new Mulberry32(DAILY_SCENE_SEED);
    const b = new Mulberry32(DAILY_SCENE_SEED);
    const c = new Mulberry32(DAILY_SCENE_SEED + 1);

    const seqA: number[] = [];
    const seqB: number[] = [];
    const seqC: number[] = [];

    for (let i = 0; i < 200; i++) {
      const va = a.next();
      const vb = b.next();
      const vc = c.next();
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
      seqA.push(va);
      seqB.push(vb);
      seqC.push(vc);
    }

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it("supports nextInt inclusive bounds and exact state save/restore", () => {
    const prng = new Mulberry32(DAILY_SCENE_SEED);
    for (let i = 0; i < 50; i++) {
      const v = prng.nextInt(-1, 1);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }

    const savedState = prng.getState();
    const expectedTail = Array.from({ length: 100 }, () => prng.next());

    const restored = new Mulberry32(0);
    restored.setState(savedState);
    expect(restored.getState()).toBe(savedState);
    const actualTail = Array.from({ length: 100 }, () => restored.next());

    expect(actualTail).toEqual(expectedTail);
  });
});

describe("Solvability invariants and transition validator", () => {
  it("maps cell heights to exact passable stances", () => {
    expect(getPassableStances(null)).toEqual(["RUN", "JUMP", "SLIDE"]);
    expect(getPassableStances("LOW")).toEqual(["JUMP"]);
    expect(getPassableStances("HIGH")).toEqual(["SLIDE"]);
    expect(getPassableStances("FULL")).toEqual([]);
  });

  it("enforces strict 18m / 15m / 12m dense row spacing per tier", () => {
    const tiers: readonly ChaseTier[] = [1, 2, 3];
    for (const tier of tiers) {
      const minSpacing = MIN_DENSE_SPACING_BY_TIER[tier];
      const prev = makeRow(10, ["HIGH", null, "HIGH"], true);
      const tooClose = makeRow(
        10 + minSpacing - 0.1,
        ["LOW", "FULL", null],
        true,
      );
      const exactBoundary = makeRow(
        10 + minSpacing,
        ["LOW", "FULL", null],
        true,
      );

      expect(validateRowTransition(prev, tooClose, tier, 10)).toBe(false);
      expect(validateRowTransition(prev, exactBoundary, tier, 10)).toBe(true);
    }
  });

  it("rejects transitions requiring more than 1 lane switch", () => {
    const prev = makeRow(10, [null, "FULL", "FULL"], true);
    const unreachable = makeRow(28, ["FULL", "FULL", null], true);
    const reachable = makeRow(28, ["FULL", null, "FULL"], true);

    expect(validateRowTransition(prev, unreachable, 1, 10)).toBe(false);
    expect(validateRowTransition(prev, reachable, 1, 10)).toBe(true);
  });

  it("rejects FULL blockers inside forced jump landing windows without escape margin", () => {
    const tiers: readonly ChaseTier[] = [1, 2, 3];
    for (const tier of tiers) {
      const speed = SCROLL_SPEED_BY_TIER[tier];
      const prev = makeRow(20, ["FULL", "LOW", "FULL"], true);
      const forcedLandingDz = speed * 0.48; // Strictly inside [0.35, 0.62] * speed
      const invalidNext = makeRow(
        20 + forcedLandingDz,
        [null, "FULL", null],
        false,
      );

      expect(validateRowTransition(prev, invalidNext, tier, 20)).toBe(false);
    }
  });
});

describe("Procedural BazaarGenerator 10,000-chunk solvability fuzz", () => {
  it("generates and validates 10,000 consecutive chunks across Tiers 1, 2, and 3 (Daily Scene seed 20261130)", () => {
    const prng = new Mulberry32(DAILY_SCENE_SEED);
    const tiers: readonly ChaseTier[] = [1, 2, 3];
    const modifiers: readonly RunModifier[] = [
      "STANDARD",
      "RUSH_HOUR",
      "FESTIVAL_BAZAAR",
      "COMMS_STATIC",
      "NIGHT_NEON",
    ];

    let prevRow: ObstacleRow | null = null;
    let lastGlobalDenseZ = -Infinity;
    let totalRowsValidated = 0;

    for (let chunkIndex = 0; chunkIndex < 10_000; chunkIndex++) {
      const tier = tiers[chunkIndex % tiers.length];
      const modifier = modifiers[chunkIndex % modifiers.length];

      const chunk = generateBazaarChunk(
        chunkIndex,
        tier,
        modifier,
        prng,
        prevRow,
      );
      const validation = validateChunkSolvability(chunk, prevRow);
      expect(validation.valid).toBe(true);
      expect(chunk.lengthM).toBe(100);
      expect(chunk.rows.length).toBeGreaterThan(0);

      // Verify 5 ShopfrontSlot pairs including HARDWARE_STORE on right wall
      expect(chunk.shopfronts).toHaveLength(5);
      expect(
        chunk.shopfronts.some((slot) => slot.rightKind === "HARDWARE_STORE"),
      ).toBe(true);

      for (const row of chunk.rows) {
        totalRowsValidated++;
        const globalZ = chunk.chunkIndex * chunk.lengthM + row.zOffsetM;
        if (row.isDense) {
          const denseGap = globalZ - lastGlobalDenseZ;
          expect(denseGap).toBeGreaterThanOrEqual(
            MIN_DENSE_SPACING_BY_TIER[tier],
          );
          lastGlobalDenseZ = globalZ;
        }
      }

      prevRow = chunk.rows[chunk.rows.length - 1] ?? prevRow;
    }

    expect(totalRowsValidated).toBeGreaterThan(50_000);
  }, 30_000); // CPU-bound fuzz; ~1s idle, >5s default under load

  it("enforces strict 18m / 15m / 12m dense spacing within single-tier 3,000-chunk streams", () => {
    const tiers: readonly ChaseTier[] = [1, 2, 3];

    for (const tier of tiers) {
      const prng = new Mulberry32(DAILY_SCENE_SEED + tier);
      let prevRow: ObstacleRow | null = null;
      let lastGlobalDenseZ = -Infinity;

      for (let chunkIndex = 0; chunkIndex < 3_000; chunkIndex++) {
        const chunk = generateBazaarChunk(
          chunkIndex,
          tier,
          "STANDARD",
          prng,
          prevRow,
        );
        const validation = validateChunkSolvability(chunk, prevRow);
        expect(validation.valid).toBe(true);

        for (const row of chunk.rows) {
          const globalZ = chunk.chunkIndex * chunk.lengthM + row.zOffsetM;
          if (row.isDense) {
            expect(globalZ - lastGlobalDenseZ).toBeGreaterThanOrEqual(
              MIN_DENSE_SPACING_BY_TIER[tier],
            );
            lastGlobalDenseZ = globalZ;
          }
        }

        prevRow = chunk.rows[chunk.rows.length - 1] ?? prevRow;
      }
    }
  });

  it("spawns at least +20% extra coins under FESTIVAL_BAZAAR modifier", () => {
    const sampleChunks = 300;
    const standardPrng = new Mulberry32(DAILY_SCENE_SEED);
    const festivalPrng = new Mulberry32(DAILY_SCENE_SEED);

    let standardCoins = 0;
    let festivalCoins = 0;
    let stdPrev: ObstacleRow | null = null;
    let festPrev: ObstacleRow | null = null;

    for (let i = 0; i < sampleChunks; i++) {
      const stdChunk = generateBazaarChunk(
        i,
        2,
        "STANDARD",
        standardPrng,
        stdPrev,
      );
      const festChunk = generateBazaarChunk(
        i,
        2,
        "FESTIVAL_BAZAAR",
        festivalPrng,
        festPrev,
      );

      for (const r of stdChunk.rows) standardCoins += r.coinLanes.length;
      for (const r of festChunk.rows) festivalCoins += r.coinLanes.length;

      stdPrev = stdChunk.rows[stdChunk.rows.length - 1] ?? stdPrev;
      festPrev = festChunk.rows[festChunk.rows.length - 1] ?? festPrev;
    }

    expect(festivalCoins).toBeGreaterThanOrEqual(standardCoins * 1.2);
  });
});
