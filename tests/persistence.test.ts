import { describe, expect, it } from "vitest";
import {
  applyMissionProgress,
  applyRunUnlocks,
} from "../src/progression/MissionEngine";
import {
  PersistenceService,
  type StorageLike,
  createDefaultProfile,
  getDailySceneUtcInfo,
  isValidRunSnapshot,
} from "../src/storage/Persistence";
import type { RunSnapshot } from "../src/types/game";

class MemoryStorage implements StorageLike {
  public readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

function makeValidSnapshot(overrides: Partial<RunSnapshot> = {}): RunSnapshot {
  return {
    schemaVersion: 1,
    savedAtIso: "2026-05-17T12:00:00.000Z",
    mode: "ENDLESS_PURSUIT",
    character: "INBARAJ",
    seed: 20260517,
    prngState: 987654321,
    wave: 2,
    modifier: "FESTIVAL_BAZAAR",
    distanceRemainingM: 640.5,
    totalDistanceM: 1500,
    chaseElapsedMs: 31250,
    hearts: 5.5,
    stamina: 3.0,
    coins: 24,
    syncStreak: 5,
    syncBonusTotal: 750,
    overdriveSmashes: 3,
    waveBonusTotal: 5000,
    score: 42150,
    ...overrides,
  };
}

describe("PersistenceService — RunSnapshot v1 & Profile Lifecycle", () => {
  it("round-trips a valid RunSnapshot v1 including seed, prngState, wave, hearts, and score", () => {
    const storage = new MemoryStorage();
    const persistence = new PersistenceService(storage);
    const snapshot = makeValidSnapshot();

    persistence.saveRunSnapshot(snapshot);
    const loaded = persistence.loadRunSnapshot();

    expect(loaded).not.toBeNull();
    expect(loaded).toEqual(snapshot);
    expect(loaded?.seed).toBe(20260517);
    expect(loaded?.prngState).toBe(987654321);
    expect(loaded?.wave).toBe(2);
    expect(loaded?.hearts).toBe(5.5);
    expect(loaded?.score).toBe(42150);

    persistence.clearRunSnapshot();
    expect(persistence.loadRunSnapshot()).toBeNull();
  });

  it("rejects corrupt, malformed, or out-of-range RunSnapshots", () => {
    const storage = new MemoryStorage();
    const persistence = new PersistenceService(storage);

    // Corrupt JSON directly in storage
    storage.setItem("scene_pursuit_run_snapshot_v1", "{not-valid-json");
    expect(persistence.loadRunSnapshot()).toBeNull();

    // Wrong schemaVersion
    storage.setItem(
      "scene_pursuit_run_snapshot_v1",
      JSON.stringify({ ...makeValidSnapshot(), schemaVersion: 2 }),
    );
    expect(persistence.loadRunSnapshot()).toBeNull();

    // Out-of-range fields rejected by validator and saveRunSnapshot
    const deadHearts = makeValidSnapshot({ hearts: 0 });
    const badWave = makeValidSnapshot({ wave: 0 });
    const badStamina = makeValidSnapshot({ stamina: 5.5 });
    const badSeed = makeValidSnapshot({ seed: Number.NaN });

    expect(isValidRunSnapshot(deadHearts)).toBe(false);
    expect(isValidRunSnapshot(badWave)).toBe(false);
    expect(isValidRunSnapshot(badStamina)).toBe(false);
    expect(isValidRunSnapshot(badSeed)).toBe(false);

    storage.removeItem("scene_pursuit_run_snapshot_v1");
    persistence.saveRunSnapshot(deadHearts);
    expect(persistence.loadRunSnapshot()).toBeNull();
  });

  it("saves/loads PlayerProfile and enforces the 30x permanentMultiplier cap", () => {
    const storage = new MemoryStorage();
    const persistence = new PersistenceService(storage);
    const now = new Date(Date.UTC(2026, 4, 17, 10, 0, 0));

    const initial = persistence.loadProfile(now);
    expect(initial.permanentMultiplier).toBe(1);
    expect(initial.activeMissions).toHaveLength(3);
    expect(initial.unlocks.mayaUnlocked).toBe(false);

    // Saving an over-cap multiplier clamps on load to 30
    const overCapped = {
      ...initial,
      playerTag: "CHENNAI_ACE",
      permanentMultiplier: 99,
      bestTakedownScore: 112500,
    };
    persistence.saveProfile(overCapped);
    const reloaded = persistence.loadProfile(now);
    expect(reloaded.playerTag).toBe("CHENNAI_ACE");
    expect(reloaded.permanentMultiplier).toBe(30);
    expect(reloaded.bestTakedownScore).toBe(112500);

    // MissionEngine also enforces the 30x cap when completing a mission set
    let profile = createDefaultProfile(now);
    profile = {
      ...profile,
      permanentMultiplier: 30,
      activeMissions: profile.activeMissions.map((m) => ({
        ...m,
        progress: m.target,
        completed: true,
      })),
    };
    const missionRes = applyMissionProgress(profile, {
      overwatchPingsMatched: 0,
      coinsThisRunNoDamage: 0,
      waveReached: 1,
      fastClashWonSec: null,
      fastFallSlides: 0,
      overdriveSmashes: 0,
    });
    expect(missionRes.profile.permanentMultiplier).toBe(30);
    expect(missionRes.multiplierLeveledUp).toBe(false);
    expect(missionRes.profile.missionSetIndex).toBe(1);
    // Set 1 deals the remaining 3 MissionTemplateIds
    expect(missionRes.profile.activeMissions.map((m) => m.templateId)).toEqual([
      "NO_DAMAGE_COINS",
      "REACH_WAVE",
      "FAST_CLASH",
    ]);
  });

  it("unlocks Maya, CRT, Beat Visualizer, and Mastery Badges deterministically", () => {
    const now = new Date(Date.UTC(2026, 4, 17, 10, 0, 0));
    const base = {
      ...createDefaultProfile(now),
      runsAttempted: 3,
      dailyStreak: 6,
      lastDailyPlayedDate: "2026-05-16",
    };

    const res = applyRunUnlocks(base, {
      waveCleared: 3,
      grade: "S+",
      score: 108600,
      tookDamage: false,
      isDaily: true,
      dailyDateUtc: "2026-05-17",
    });

    expect(res.profile.unlocks.mayaUnlocked).toBe(true);
    expect(res.profile.unlocks.crtFilterUnlocked).toBe(true);
    expect(res.profile.unlocks.beatVisualizerUnlocked).toBe(true);
    expect(res.profile.dailyStreak).toBe(7);
    expect(res.profile.unlocks.badges).toEqual(
      expect.arrayContaining([
        "WAVE_3_VETERAN",
        "ZERO_HIT_GHOST",
        "HUNDRED_K_CLUB",
        "SEVEN_DAY_STREAK",
      ]),
    );
  });

  it("produces consistent YYYYMMDD integer Daily Scene UTC seeds across the same UTC day", () => {
    const morningUtc = new Date(Date.UTC(2026, 10, 30, 0, 0, 1));
    const lateNightUtc = new Date(Date.UTC(2026, 10, 30, 23, 59, 59));
    const nextDayUtc = new Date(Date.UTC(2026, 11, 1, 0, 0, 0));

    const infoA = getDailySceneUtcInfo(morningUtc);
    const infoB = getDailySceneUtcInfo(lateNightUtc);
    const infoNext = getDailySceneUtcInfo(nextDayUtc);

    expect(infoA).toEqual({ dateStr: "2026-11-30", seed: 20261130 });
    expect(infoB).toEqual(infoA);
    expect(infoNext).toEqual({ dateStr: "2026-12-01", seed: 20261201 });
  });

  it("sanitizes tampered profile fields and non-finite leaderboard values safely", () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    mockStorage.setItem(
      "scene_pursuit_profile_v1",
      JSON.stringify({
        schemaVersion: 1,
        playerTag: { malicious: true },
        permanentMultiplier: 999,
        unlocks: {
          mayaUnlocked: 1,
          badges: ["ZERO_HIT_GHOST", "FAKE_BADGE"],
        },
        leaderboards: {
          TAKEDOWN_TIME: [
            {
              id: "bad",
              playerTag: "HACK",
              mode: "TAKEDOWN_SPEEDRUN",
              score: 50000,
              timeSec: 12,
              wave: null,
              character: "INBARAJ",
              grade: "S",
              dateUtc: "2026-12-01",
            },
          ],
        },
      }),
    );

    const persistence = new PersistenceService(mockStorage);
    const loaded = persistence.loadProfile(
      new Date(Date.UTC(2026, 11, 1, 12, 0, 0)),
    );
    expect(loaded.playerTag).toBe("PLAYER 01");
    expect(loaded.permanentMultiplier).toBe(30);
    expect(loaded.unlocks.mayaUnlocked).toBe(true);
    expect(loaded.unlocks.badges).toEqual(["ZERO_HIT_GHOST"]);
    expect(loaded.leaderboards.TAKEDOWN_TIME).toHaveLength(0);
  });
});
