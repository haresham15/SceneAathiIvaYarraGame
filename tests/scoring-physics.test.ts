import { describe, expect, it } from "vitest";
import {
  LANDSCAPE_PERSPECTIVE,
  PORTRAIT_PERSPECTIVE,
  evaluateObstacleCollision,
  projectPoint,
} from "../src/engine/PerspectiveMath";
import {
  PhysicsController,
  createInitialPlayerState,
} from "../src/engine/PhysicsController";
import {
  calculateEndlessLiveScore,
  calculateTakedownBreakdown,
  computeArcadeGrade,
} from "../src/progression/ScoringEngine";
import type { ObstacleEntity } from "../src/types/game";

function makeObstacle(overrides: Partial<ObstacleEntity> = {}): ObstacleEntity {
  return {
    id: 1,
    lane: 0,
    targetLane: 0,
    worldX: 0,
    z: 2.0,
    height: "LOW",
    kind: "PARKED_AUTO",
    smashed: false,
    hitPlayer: false,
    bobPhase: 0,
    ...overrides,
  };
}

describe("ScoringEngine — PRD Section 7 Formulas & Grades", () => {
  it("enforces exact S+ / S / A / B / C grade boundaries", () => {
    expect(computeArcadeGrade(54.99, 5.0)).toBe("S+");
    expect(computeArcadeGrade(54.99, 6.0)).toBe("S+");
    // Missing >= 5.0 hearts drops < 55s to S
    expect(computeArcadeGrade(50.0, 4.5)).toBe("S");
    // Boundary at 55.0s drops to S
    expect(computeArcadeGrade(55.0, 6.0)).toBe("S");
    expect(computeArcadeGrade(69.99, 1.0)).toBe("S");
    // Boundary at 70.0s drops to A
    expect(computeArcadeGrade(70.0, 6.0)).toBe("A");
    expect(computeArcadeGrade(84.99, 3.0)).toBe("A");
    // Boundary at 85.0s drops to B
    expect(computeArcadeGrade(85.0, 6.0)).toBe("B");
    expect(computeArcadeGrade(104.99, 2.0)).toBe("B");
    // Boundary at 105.0s drops to C
    expect(computeArcadeGrade(105.0, 6.0)).toBe("C");
    expect(computeArcadeGrade(140.0, 0.5)).toBe("C");
  });

  it("computes Takedown Speedrun breakdown accurately across tiers", () => {
    const fastFullHealth = calculateTakedownBreakdown({
      mode: "TAKEDOWN_SPEEDRUN",
      character: "INBARAJ",
      wave: 1,
      chaseSeconds: 50.0,
      clashDurationSec: 3.5, // < 4.0 -> 15000
      heartsRemaining: 6.0, // >= 6.0 -> 1.5
      coinsCollected: 20, // 20 * 250 = 5000
      syncBonusTotal: 1200,
      overdriveSmashes: 4, // 4 * 300 = 1200
      permanentMultiplier: 10, // Must NOT multiply Takedown finalScore
      distanceMeters: 1500,
    });

    // catchTimeBonus = max(10000, 100000 - 50000) = 50000
    // coinAndSyncPoints = 5000 + 1200 + 1200 = 7400
    // clashSpeedBonus = 15000
    // finalScore = round((50000 + 7400 + 15000) * 1.5) = 108600
    expect(fastFullHealth.catchTimeBonus).toBe(50000);
    expect(fastFullHealth.coinAndSyncPoints).toBe(7400);
    expect(fastFullHealth.clashSpeedBonus).toBe(15000);
    expect(fastFullHealth.healthMultiplier).toBe(1.5);
    expect(fastFullHealth.finalScore).toBe(108600);
    expect(fastFullHealth.grade).toBe("S+");

    const midTier = calculateTakedownBreakdown({
      mode: "TAKEDOWN_SPEEDRUN",
      character: "MAYA",
      wave: 1,
      chaseSeconds: 60.0,
      clashDurationSec: 6.0, // <= 6.0 -> 10000
      heartsRemaining: 4.0, // >= 4.0 -> 1.25
      coinsCollected: 10, // 2500
      syncBonusTotal: 500,
      overdriveSmashes: 1, // 300
      permanentMultiplier: 1,
      distanceMeters: 1500,
    });
    // catchTimeBonus = 40000, coinAndSyncPoints = 3300, clashSpeedBonus = 10000
    // (40000 + 3300 + 10000) * 1.25 = 66625
    expect(midTier.clashSpeedBonus).toBe(10000);
    expect(midTier.healthMultiplier).toBe(1.25);
    expect(midTier.finalScore).toBe(66625);
    expect(midTier.grade).toBe("S");

    const slowFloored = calculateTakedownBreakdown({
      mode: "TAKEDOWN_SPEEDRUN",
      character: "INBARAJ",
      wave: 1,
      chaseSeconds: 120.0, // catchTimeBonus floors at 10000
      clashDurationSec: 8.2, // > 6.0 -> 5000
      heartsRemaining: 2.5, // < 4.0 -> 1.0
      coinsCollected: 0,
      syncBonusTotal: 0,
      overdriveSmashes: 0,
      permanentMultiplier: 1,
      distanceMeters: 1500,
    });
    expect(slowFloored.catchTimeBonus).toBe(10000);
    expect(slowFloored.clashSpeedBonus).toBe(5000);
    expect(slowFloored.healthMultiplier).toBe(1.0);
    expect(slowFloored.finalScore).toBe(15000);
    expect(slowFloored.grade).toBe("C");
  });

  it("computes Endless Pursuit live score with permanent multiplier", () => {
    const score1x = calculateEndlessLiveScore({
      distanceMeters: 1234.5,
      coins: 12,
      syncBonusTotal: 900,
      waveTakedownBonusTotal: 5000,
      permanentMultiplier: 1,
    });
    // 12345 + 3000 + 900 + 5000 = 21245
    expect(score1x).toBe(21245);

    const score12x = calculateEndlessLiveScore({
      distanceMeters: 1234.5,
      coins: 12,
      syncBonusTotal: 900,
      waveTakedownBonusTotal: 5000,
      permanentMultiplier: 12,
    });
    expect(score12x).toBe(21245 * 12);
  });
});

describe("PhysicsController — Runner Feel & Timings", () => {
  const lanes = LANDSCAPE_PERSPECTIVE.lanes;

  it("completes a 110ms lane switch and supports mid-switch cancellation", () => {
    const ctrl = new PhysicsController();
    const player = createInitialPlayerState("INBARAJ");

    expect(ctrl.triggerAction(player, "RIGHT", lanes)).toBe(true);
    expect(player.lane).toBe(1);
    expect(player.laneSwitchTimerMs).toBe(110);

    ctrl.step(player, 55, lanes);
    expect(player.laneSwitchTimerMs).toBe(55);
    expect(player.laneVisualX).toBeGreaterThan(0);
    expect(player.laneVisualX).toBeLessThan(lanes[2]);

    // Cancel mid-switch back to center lane
    expect(ctrl.triggerAction(player, "LEFT", lanes)).toBe(true);
    expect(player.lane).toBe(0);
    expect(player.laneSwitchTimerMs).toBe(110);

    ctrl.step(player, 110, lanes);
    expect(player.laneSwitchTimerMs).toBe(0);
    expect(player.laneVisualX).toBe(0);
  });

  it("hits 2.2m jump apex at 240ms and lands at 520ms", () => {
    const ctrl = new PhysicsController();
    const player = createInitialPlayerState("INBARAJ");

    expect(ctrl.triggerAction(player, "JUMP", lanes)).toBe(true);
    expect(player.jumpTimerMs).toBe(1);

    // Step 239ms -> jumpTimerMs reaches exact 240ms apex
    ctrl.step(player, 239, lanes);
    expect(player.jumpTimerMs).toBe(240);
    expect(player.y).toBeCloseTo(2.2, 5);

    // Remaining 280ms completes the 520ms arc
    const res = ctrl.step(player, 280, lanes);
    expect(res.justLanded).toBe(true);
    expect(player.y).toBe(0);
    expect(player.jumpTimerMs).toBe(0);
  });

  it("executes a <=140ms fast-fall slam from apex and chains directly into a slide", () => {
    const ctrl = new PhysicsController();
    const player = createInitialPlayerState("INBARAJ");

    ctrl.triggerAction(player, "JUMP", lanes);
    ctrl.step(player, 239, lanes);
    expect(player.y).toBeCloseTo(2.2, 5);

    // Triggering SLIDE while airborne initiates fast-fall and buffers SLIDE
    expect(ctrl.triggerAction(player, "SLIDE", lanes)).toBe(true);
    expect(player.isFastFalling).toBe(true);
    expect(player.bufferedAction).toBe("SLIDE");

    const res = ctrl.step(player, 140, lanes);
    expect(res.justLanded).toBe(true);
    expect(player.y).toBe(0);
    expect(player.isFastFalling).toBe(false);
    expect(player.slideTimerMs).toBe(550);
    expect(player.bufferedAction).toBeNull();
  });

  it("respects the 80ms coyote-time window for late jumps", () => {
    const ctrl = new PhysicsController();

    // Within 80ms window: jump succeeds
    const withinWindow = createInitialPlayerState("INBARAJ");
    withinWindow.y = 0.05;
    withinWindow.coyoteTimerMs = 80;
    ctrl.step(withinWindow, 70, lanes);
    expect(withinWindow.coyoteTimerMs).toBe(10);
    expect(ctrl.triggerAction(withinWindow, "JUMP", lanes)).toBe(true);

    // Past 80ms window: jump is rejected and buffered instead
    const expiredWindow = createInitialPlayerState("INBARAJ");
    expiredWindow.y = 0.05;
    expiredWindow.coyoteTimerMs = 80;
    ctrl.step(expiredWindow, 85, lanes);
    expect(expiredWindow.coyoteTimerMs).toBe(0);
    expect(ctrl.triggerAction(expiredWindow, "JUMP", lanes)).toBe(false);
    expect(expiredWindow.bufferedAction).toBe("JUMP");
  });
});

describe("PerspectiveMath — Glancing Graze vs Direct Hit", () => {
  it("classifies dx < 0.72 as DIRECT_HIT and 0.72 <= dx < 1.12 while lane-switching as GLANCING_GRAZE", () => {
    const obs = makeObstacle({ worldX: 0, z: 2.0, height: "LOW" });

    const directPlayer = createInitialPlayerState("INBARAJ");
    directPlayer.laneVisualX = 0.5;
    directPlayer.laneSwitchTimerMs = 40;
    expect(evaluateObstacleCollision(directPlayer, obs)).toBe("DIRECT_HIT");

    const grazePlayer = createInitialPlayerState("INBARAJ");
    grazePlayer.laneVisualX = 0.9; // 0.72 <= 0.9 < 1.12
    grazePlayer.laneSwitchTimerMs = 30;
    expect(evaluateObstacleCollision(grazePlayer, obs)).toBe("GLANCING_GRAZE");

    // Without active lane switch, edge proximity is NONE
    const staticPlayer = createInitialPlayerState("INBARAJ");
    staticPlayer.laneVisualX = 0.9;
    staticPlayer.laneSwitchTimerMs = 0;
    expect(evaluateObstacleCollision(staticPlayer, obs)).toBe("NONE");

    // Overdrive smashes instead of taking damage
    const overdrivePlayer = createInitialPlayerState("INBARAJ");
    overdrivePlayer.laneVisualX = 0.1;
    overdrivePlayer.overdriveTimerMs = 1500;
    expect(evaluateObstacleCollision(overdrivePlayer, obs)).toBe(
      "OVERDRIVE_SMASH",
    );
  });

  it("projects 3/4 isometric street diagonally upward-right while keeping all 3 lanes on-screen", () => {
    const out = { screenX: 0, screenY: 0, scale: 1 };
    for (const cfg of [LANDSCAPE_PERSPECTIVE, PORTRAIT_PERSPECTIVE]) {
      const nearCenter = projectPoint(0, 0, 2.0, cfg, { ...out });
      const farCenter = projectPoint(0, 0, 40.0, cfg, { ...out });
      expect(farCenter.screenX).toBeGreaterThan(nearCenter.screenX);
      expect(farCenter.screenY).toBeLessThan(nearCenter.screenY);
      expect(farCenter.scale).toBeLessThan(nearCenter.scale);

      const leftCurb = projectPoint(-cfg.roadHalfWidth, 0, 2.0, cfg, {
        ...out,
      });
      const rightCurb = projectPoint(cfg.roadHalfWidth, 0, 2.0, cfg, {
        ...out,
      });
      expect(leftCurb.screenX).toBeGreaterThan(0);
      expect(rightCurb.screenX).toBeLessThan(cfg.width);
      expect(nearCenter.screenY).toBeLessThan(cfg.height);

      // Edge-to-edge outer city terrace extent covers beyond both left & right borders
      const outerCityL = projectPoint(-24.0, 0.22, 4.0, cfg, { ...out });
      const outerCityR = projectPoint(24.0, 0.22, 4.0, cfg, { ...out });
      expect(outerCityL.screenX).toBeLessThanOrEqual(0);
      expect(outerCityR.screenX).toBeGreaterThanOrEqual(cfg.width);
    }
  });
});
