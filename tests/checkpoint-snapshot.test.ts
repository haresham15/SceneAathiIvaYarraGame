import { describe, expect, it } from "vitest";
import { AudioEngine } from "../src/audio/AudioEngine";
import { GameEngine } from "../src/engine/GameEngine";
import {
  PersistenceService,
  type StorageLike,
} from "../src/storage/Persistence";

class MemoryStorage implements StorageLike {
  private readonly store = new Map<string, string>();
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

// Reaches the private clash-victory path the same way a won Endless clash does.
type EngineInternals = {
  handleClashVictory(): void;
  wave: number;
  distanceRemainingM: number;
};

function engineAtWaveCheckpoint() {
  const persistence = new PersistenceService(new MemoryStorage());
  const engine = new GameEngine(persistence, new AudioEngine(), {
    onHudSnapshot: () => undefined,
    onProfileUpdated: () => undefined,
    onSnapshotSaved: () => undefined,
  });
  engine.startNewRun("ENDLESS_PURSUIT", "INBARAJ");
  const internals = engine as unknown as EngineInternals;
  internals.distanceRemainingM = 0;
  internals.handleClashVictory();
  return { engine, persistence, internals };
}

describe("Endless wave checkpoint snapshot", () => {
  it("saves a cleared wave as the start of the next wave, not a replayable clash", () => {
    const { engine, persistence } = engineAtWaveCheckpoint();
    expect(engine.getPhase()).toBe("WAVE_CHECKPOINT");

    const snap = persistence.loadRunSnapshot();
    expect(snap?.wave).toBe(2);
    expect(snap?.distanceRemainingM).toBe(150);
  });

  it("keeps the next-wave snapshot when pausing from the checkpoint", () => {
    const { engine, persistence } = engineAtWaveCheckpoint();
    engine.enterPause("PAUSED");
    engine.saveRunSnapshot(); // Save & Exit path
    expect(engine.getPhase()).toBe("PAUSED");

    const snap = persistence.loadRunSnapshot();
    expect(snap?.wave).toBe(2);
    expect(snap?.distanceRemainingM).toBe(150);
  });

  it("resuming that snapshot starts wave 2 instead of re-entering the wave 1 clash", () => {
    const { persistence } = engineAtWaveCheckpoint();
    const snap = persistence.loadRunSnapshot();
    expect(snap).not.toBeNull();

    const fresh = new GameEngine(persistence, new AudioEngine(), {
      onHudSnapshot: () => undefined,
      onProfileUpdated: () => undefined,
      onSnapshotSaved: () => undefined,
    });
    fresh.resumeFromSnapshot(snap!);
    const internals = fresh as unknown as EngineInternals;
    expect(fresh.getPhase()).toBe("RESUME_COUNTDOWN");
    expect(internals.wave).toBe(2);
    expect(internals.distanceRemainingM).toBeGreaterThan(0);
  });
});
