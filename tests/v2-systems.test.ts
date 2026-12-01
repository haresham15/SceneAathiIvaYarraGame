import { describe, expect, it } from "vitest";
import {
  computeInputDigest,
  validateLeaderboardSubmission,
} from "../api/leaderboard";
import {
  computeSecondaryMotionOffset,
  getRimLightColors,
} from "../src/art/HighResMatrices";
import { BeatClock, getCoinStreakFrequency } from "../src/audio/BeatClock";
import {
  REF05_STREET_ORDER,
  createBonusStageState,
  stepBonusStage,
  triggerBonusJump,
  triggerBonusKick,
} from "../src/engine/BonusStage2D";
import {
  createClashCounterState,
  resolveClashCounter,
  shouldTriggerClashCounter,
  startClashCounter,
} from "../src/engine/ClashCounter";
import { getTotalCommsLineCount } from "../src/engine/CommsBank";
import {
  clampCurveFactor,
  clampHillFactor,
  getChunkCurveSegment,
} from "../src/engine/CurveMath";
import {
  advanceDoubleSync,
  canTriggerDoubleSync,
  createDoubleSyncChain,
} from "../src/engine/DoubleSyncChain";
import { evaluateAathiramDropTap } from "../src/engine/JuiceKinematics";
import { evaluateNearMiss } from "../src/engine/NearMissDetector";
import {
  GhostPlayer,
  ReplayRecorder,
  buildChallengeUrl,
} from "../src/engine/ReplayRecorder";
import {
  advanceTutorialStep,
  createTutorialState,
} from "../src/engine/TutorialDirector";
import { getWaveAtmosphere } from "../src/types/v2";

describe("PRD v2.0 Systems", () => {
  it("enforces CurveMath safety bounds and WaveAtmosphere cycling", () => {
    expect(clampCurveFactor(0.9)).toBe(0.35);
    expect(clampCurveFactor(-0.9)).toBe(-0.35);
    expect(clampHillFactor(0.8)).toBe(0.2);
    const seg = getChunkCurveSegment(20261130, 5);
    expect(Math.abs(seg.curveFactor)).toBeLessThanOrEqual(0.35);
    expect(Math.abs(seg.hillFactor)).toBeLessThanOrEqual(0.2);

    expect(getWaveAtmosphere(1).theme).toBe("SUNSET_SYNTH");
    expect(getWaveAtmosphere(2).theme).toBe("MONSOON_DUSK");
    expect(getWaveAtmosphere(2).rainDensity).toBeGreaterThan(0);
    expect(getWaveAtmosphere(3).theme).toBe("MIDNIGHT_NEON");
  });

  it("provides 48x64 rim-light modes and 2-frame lagged secondary motion", () => {
    expect(getRimLightColors("CHASE_3D")).toEqual(["#00F0FF"]);
    expect(getRimLightColors("OVERDRIVE")).toEqual(["#FFEE00", "#00F0FF"]);
    expect(getRimLightColors("CLASH_2D")).toEqual(["#FFFFFF"]);
    expect(computeSecondaryMotionOffset(2, 3)).toBe(0);
    expect(computeSecondaryMotionOffset(5, 3)).not.toBe(0);
  });

  it("triggers Near-Miss CLOSE CALL and escalates to INSANE! at 3+ streak", () => {
    const first = evaluateNearMiss({
      obstacleZ: 0.7,
      playerLane: 1,
      obstacleLane: 0,
      tookDamage: false,
      alreadyTriggered: false,
      currentStreak: 0,
    });
    expect(first.triggered).toBe(true);
    expect(first.label).toBe("CLOSE CALL! +150");
    expect(first.staminaBonus).toBe(0.35);
    expect(first.gapClosureMeters).toBe(1.5);

    const third = evaluateNearMiss({
      obstacleZ: 0.6,
      playerLane: 2,
      obstacleLane: 1,
      tookDamage: false,
      alreadyTriggered: false,
      currentStreak: 2,
    });
    expect(third.label).toBe("INSANE! +300");
    expect(third.scoreBonus).toBe(300);
  });

  it("completes Tier 2/3 Double Sync Overwatch Chain for +12.0m and +2.0 stamina", () => {
    expect(canTriggerDoubleSync(95)).toBe(false);
    expect(canTriggerDoubleSync(90)).toBe(true);
    const chain = createDoubleSyncChain("LEFT", "SLIDE");
    const s1 = advanceDoubleSync(chain, "LEFT");
    expect(s1.reward.completed).toBe(false);
    const s2 = advanceDoubleSync(s1.chain, "SLIDE");
    expect(s2.reward.completed).toBe(true);
    expect(s2.reward.gapClosureMeters).toBe(12.0);
    expect(s2.reward.staminaBars).toBe(2.0);
    expect(s2.reward.streakMultiplier).toBe(2);
  });

  it("handles Wave 2+ Clash Counter-Telegraph deltas (+22% / -12%)", () => {
    const init = createClashCounterState();
    expect(shouldTriggerClashCounter(1, 65, init)).toBe(false);
    expect(shouldTriggerClashCounter(2, 65, init)).toBe(true);
    const active = startClashCounter(init, "DUCK");
    const win = resolveClashCounter(active, true);
    expect(win.gaugeDelta).toBe(22);
    expect(win.bonusScore).toBe(4000);
    const loss = resolveClashCounter(active, false);
    expect(loss.gaugeDelta).toBe(-12);
  });

  it("awards PERFECT DROP! in 3.20s-3.45s Aathiram window", () => {
    const perfect = evaluateAathiramDropTap(3.32);
    expect(perfect.isPerfect).toBe(true);
    expect(perfect.bonusScore).toBe(5000);
    expect(perfect.startingClashGauge).toBe(50);

    const miss = evaluateAathiramDropTap(2.5);
    expect(miss.isPerfect).toBe(false);
    expect(miss.startingClashGauge).toBe(35);
  });

  it("runs BonusStage2D Ref-05 street, dropkicks, coins, and Trophy +1.5 hearts", () => {
    expect(REF05_STREET_ORDER[0]).toBe("TEXTILE SHOP");
    expect(REF05_STREET_ORDER[REF05_STREET_ORDER.length - 1]).toBe(
      "HARDWARE STORE",
    );

    let s = createBonusStageState();
    s = triggerBonusJump(s);
    expect(s.playerVy).toBeLessThan(0);
    s = triggerBonusKick(s);
    expect(s.kickTimerMs).toBeGreaterThan(0);

    // Advance to the end point
    for (let i = 0; i < 400; i++) {
      s = stepBonusStage(s, 0.05);
      if (s.completed) break;
    }
    expect(s.completed).toBe(true);
    expect(s.heartsRestored).toBe(1.5);
  });

  it("syncs BeatClock BPM over 5-minute run and steps Carnatic coin scale", () => {
    const clock = new BeatClock(132);
    clock.start(0);
    let beats = 0;
    clock.subscribe(() => {
      beats++;
    });
    for (let ms = 0; ms <= 300_000; ms += 16) {
      clock.tick(ms);
    }
    // 5 min at 132 BPM = 660 beats
    expect(beats).toBeGreaterThanOrEqual(659);
    expect(beats).toBeLessThanOrEqual(661);
    expect(getCoinStreakFrequency(0)).toBeCloseTo(523.25);
    expect(getCoinStreakFrequency(5)).toBeCloseTo(1046.5);
  });

  it("replays GhostReplay with 0-tick drift and builds challenge URLs", () => {
    const rec = new ReplayRecorder();
    rec.record(12, 0);
    rec.record(45, 2);
    rec.record(90, 4);
    const replay = rec.exportReplay({
      seed: 12345,
      mode: "TAKEDOWN_SPEEDRUN",
      playerTag: "INBA",
      character: "INBARAJ",
      catchTimeMs: 42100,
      score: 100000,
    });
    const ghost = new GhostPlayer(replay);
    expect(ghost.popActionsForTick(12)).toEqual([0]);
    expect(ghost.popActionsForTick(45)).toEqual([2]);
    expect(ghost.popActionsForTick(90)).toEqual([4]);

    const url = buildChallengeUrl(
      "https://scene-aathi-iva-yarra-game.vercel.app/",
      {
        seed: 12345,
        targetScore: 48200,
        tag: "HARESH",
        mode: "speedrun",
      },
    );
    expect(url).toContain("challenge=12345");
    expect(url).toContain("tag=HARESH");
  });

  it("validates leaderboard anti-cheat rules", () => {
    const base = {
      playerTag: "HARESH",
      mode: "speedrun" as const,
      seed: 101,
      score: 95000,
      catchTimeMs: 38000,
      wave: 1,
      character: "INBARAJ" as const,
      grade: "S+",
      maxCps: 11.5,
      inputDigest: "",
    };
    base.inputDigest = computeInputDigest(base);
    expect(validateLeaderboardSubmission(base).valid).toBe(true);

    const tooFast = { ...base, catchTimeMs: 25000 };
    tooFast.inputDigest = computeInputDigest(tooFast);
    expect(validateLeaderboardSubmission(tooFast).valid).toBe(false);

    const macroCps = { ...base, maxCps: 16.0 };
    expect(validateLeaderboardSubmission(macroCps).valid).toBe(false);
  });

  it("completes 4-step TutorialDirector FTUE and has 40+ CommsBank lines", () => {
    expect(getTotalCommsLineCount()).toBeGreaterThanOrEqual(40);
    let t = createTutorialState(true);
    expect(t.timeScale).toBe(0.5);
    t = advanceTutorialStep(t, "RIGHT");
    t = advanceTutorialStep(t, "JUMP");
    t = advanceTutorialStep(t, "SLIDE");
    t = advanceTutorialStep(t, "CYAN_SYNC");
    expect(t.step).toBe("COMPLETE");
    expect(t.enabled).toBe(false);
  });
});
