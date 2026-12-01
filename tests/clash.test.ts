import { describe, it, expect } from "vitest";
import {
  CLASH_BASE_PUSHBACK,
  CLASH_DUTCH_ANGLE_MS,
  CLASH_HIT_STOP_MS,
  CLASH_MAX_PUSHBACK,
  CLASH_MIN_TAP_INTERVAL_MS,
  CLASH_START_GAUGE,
  CLASH_TAP_IMPULSE,
  CLASH_WAVE_PUSHBACK_STEP,
  CLASH_WHITE_OUTLINE_MS,
  ClashController,
  computeWavePushback,
} from "../src/engine/ClashController";

describe("ClashController", () => {
  it("starts at gauge = 35 and accepts an immediate tap at t = 0", () => {
    const controller = new ClashController();
    const initial = controller.reset(1);

    expect(initial.gauge).toBe(CLASH_START_GAUGE);
    expect(initial.gauge).toBe(35);
    expect(initial.elapsedMs).toBe(0);
    expect(initial.hitCount).toBe(0);
    expect(controller.getOutcome()).toBe("ACTIVE");

    const tap = controller.registerTap(0);
    expect(tap).toEqual({
      accepted: true,
      crossedThreshold: null,
      outcome: "ACTIVE",
    });

    const afterTap = controller.getState();
    expect(afterTap.hitCount).toBe(1);
    expect(afterTap.lastAcceptedTapMs).toBe(0);
    expect(afterTap.gauge).toBeCloseTo(
      CLASH_START_GAUGE + CLASH_TAP_IMPULSE,
      6,
    );
    expect(afterTap.whiteOutlineTimerMs).toBe(CLASH_WHITE_OUTLINE_MS);
  });

  it("enforces the 14 CPS cap (>= 71.4ms between accepted taps) during a rapid burst", () => {
    const controller = new ClashController();
    controller.reset(1);

    // Taps every 20ms from t = 0ms to t = 1000ms (51 total tap attempts = 50 CPS)
    const acceptedTimes: number[] = [];
    for (let t = 0; t <= 1000; t += 20) {
      const result = controller.registerTap(t);
      if (result.accepted) {
        acceptedTimes.push(t);
      }
    }

    // With 20ms steps and 71.4ms min interval, taps are accepted every 80ms: 0, 80, ..., 960 (13 taps)
    expect(acceptedTimes.length).toBeLessThanOrEqual(15);
    expect(acceptedTimes.length).toBe(13);
    expect(controller.getState().hitCount).toBe(acceptedTimes.length);

    for (let i = 1; i < acceptedTimes.length; i++) {
      expect(acceptedTimes[i] - acceptedTimes[i - 1]).toBeGreaterThanOrEqual(
        CLASH_MIN_TAP_INTERVAL_MS,
      );
    }

    // Also verify boundary just below and right at 71.4ms using step-driven default nowMs
    const boundary = new ClashController();
    boundary.reset(1);
    expect(boundary.registerTap().accepted).toBe(true);
    boundary.step(71.3);
    expect(boundary.registerTap().accepted).toBe(false);
    boundary.step(0.1);
    expect(boundary.registerTap().accepted).toBe(true);
  });

  it("escalates pushback across Waves 1..8 and caps at 32%/sec", () => {
    expect(CLASH_BASE_PUSHBACK).toBe(14);
    expect(CLASH_WAVE_PUSHBACK_STEP).toBe(3.5);
    expect(CLASH_MAX_PUSHBACK).toBe(32);

    expect(computeWavePushback(1)).toBe(14);
    expect(computeWavePushback(2)).toBe(17.5);
    expect(computeWavePushback(3)).toBe(21);
    expect(computeWavePushback(4)).toBe(24.5);
    expect(computeWavePushback(5)).toBe(28);
    expect(computeWavePushback(6)).toBe(31.5);
    expect(computeWavePushback(7)).toBe(32);
    expect(computeWavePushback(8)).toBe(32);

    const controller = new ClashController();
    expect(controller.reset(1).pushbackPerSec).toBe(14);
    expect(controller.reset(6).pushbackPerSec).toBe(31.5);
    expect(controller.reset(8).pushbackPerSec).toBe(32);
  });

  it("triggers dutchAngleTimerMs = 260 and hitStopTimerMs = 50 at 50%, 75%, and 100% thresholds", () => {
    const controller = new ClashController();
    controller.reset(1);

    let timeMs = 0;
    const seenCrossings: Array<{ threshold: 50 | 75 | 100; gauge: number }> =
      [];

    // Mash with 80ms spacing so taps are accepted without draining gauge in step()
    for (let i = 0; i < 20; i++) {
      const res = controller.registerTap(timeMs);
      if (res.accepted && res.crossedThreshold !== null) {
        const state = controller.getState();
        expect(state.dutchAngleTimerMs).toBe(CLASH_DUTCH_ANGLE_MS);
        expect(state.hitStopTimerMs).toBe(CLASH_HIT_STOP_MS);
        expect(state.dutchAngleTimerMs).toBe(260);
        expect(state.hitStopTimerMs).toBe(50);

        seenCrossings.push({
          threshold: res.crossedThreshold,
          gauge: state.gauge,
        });

        // Verify hit-stop freezes pushback drain during the 50ms impact freeze
        const gaugeBeforeHitStopStep = state.gauge;
        controller.step(50);
        expect(controller.getState().gauge).toBe(gaugeBeforeHitStopStep);
        expect(controller.getState().hitStopTimerMs).toBe(0);
        expect(controller.getState().dutchAngleTimerMs).toBe(210);
        timeMs += 50;
      }
      timeMs += 80;
    }

    expect(seenCrossings.map((c) => c.threshold)).toEqual([50, 75, 100]);
    expect(controller.getOutcome()).toBe("WIN");

    // Verify 50% threshold does not re-trigger if gauge drains below 50 and is tapped back over 50
    const reCross = new ClashController();
    reCross.reset(1);
    let t = 0;
    for (let i = 0; i < 4; i++) {
      // 35 + 4 * 4.2 = 51.8 (crosses 50 on 4th tap)
      reCross.registerTap(t);
      t += 80;
    }
    expect(reCross.getState().gauge).toBeCloseTo(51.8, 6);
    // Clear hitStop (50ms) then drain 500ms at 14%/s (-7.0 -> 44.8)
    reCross.step(50);
    reCross.step(500);
    expect(reCross.getState().gauge).toBeCloseTo(44.8, 6);
    // Let dutchAngle timer finish decaying (260 - 50 - 500 = 0)
    expect(reCross.getState().dutchAngleTimerMs).toBe(0);

    // Tap twice to re-cross 50 (44.8 + 8.4 = 53.2) -> should NOT re-trigger threshold FX
    const tapA = reCross.registerTap(t + 1000);
    const tapB = reCross.registerTap(t + 1080);
    expect(tapA.crossedThreshold).toBeNull();
    expect(tapB.crossedThreshold).toBeNull();
    expect(reCross.getState().dutchAngleTimerMs).toBe(0);
    expect(reCross.getState().hitStopTimerMs).toBe(0);
  });

  it("transitions to LOSS when drained to 0% and WIN when mashed to 100%", () => {
    // Loss scenario: Wave 1 pushback is 14%/sec, so 35% drains in 2500ms
    const lossController = new ClashController();
    lossController.reset(1);

    expect(lossController.step(1000)).toBe("ACTIVE");
    expect(lossController.getState().gauge).toBeCloseTo(21, 6);

    expect(lossController.step(1500)).toBe("LOSS");
    expect(lossController.getState().gauge).toBe(0);
    expect(lossController.getOutcome()).toBe("LOSS");

    // Subsequent taps are rejected after LOSS
    expect(lossController.registerTap(3000)).toEqual({
      accepted: false,
      crossedThreshold: null,
      outcome: "LOSS",
    });

    // Win scenario: 16 accepted taps from 35% -> 35 + 16 * 4.2 = 102.2 clamped to 100
    const winController = new ClashController();
    winController.reset(8); // Even against max 32%/sec pushback

    let outcome = winController.getOutcome();
    for (let i = 0; i < 16; i++) {
      const res = winController.registerTap(i * 80);
      expect(res.accepted).toBe(true);
      outcome = res.outcome;
    }

    expect(outcome).toBe("WIN");
    expect(winController.getState().gauge).toBe(100);
    expect(winController.getOutcome()).toBe("WIN");

    // Stepping after WIN keeps gauge at 100 and outcome as WIN
    expect(winController.step(50)).toBe("WIN");
    expect(winController.step(1000)).toBe("WIN");
    expect(winController.getState().gauge).toBe(100);

    // Subsequent taps are rejected after WIN
    expect(winController.registerTap(5000)).toEqual({
      accepted: false,
      crossedThreshold: null,
      outcome: "WIN",
    });
  });
});
