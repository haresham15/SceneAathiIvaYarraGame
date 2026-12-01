import { describe, expect, it } from "vitest";
import { AudioEngine } from "../src/audio/AudioEngine";
import {
  OFFICIAL_TRACKS,
  OfficialSoundtrackPlayer,
} from "../src/audio/OfficialSoundtrackPlayer";

describe("Official SCENE Album Soundtrack & AudioEngine", () => {
  it("pins official Sony Music South YouTube track IDs & Aathiram chapter window", () => {
    expect(OFFICIAL_TRACKS.CHASE.videoId).toBe("bN1t-9ZH-uU");
    expect(OFFICIAL_TRACKS.CHASE.startSeconds).toBe(0);

    expect(OFFICIAL_TRACKS.CLIMAX.videoId).toBe("ksaiXJ66jrA");
    expect(OFFICIAL_TRACKS.CLIMAX.startSeconds).toBe(1823); // 30:23 Aathiram chapter
    expect(OFFICIAL_TRACKS.CLIMAX.endSeconds).toBe(1941); // 32:21 end before Hello
  });

  it("switches cleanly between Chase, Aathiram Climax, Silent Mode, and Dispose in SSR/Node", async () => {
    const engine = new AudioEngine();
    await engine.init();

    engine.unlock();
    engine.startChaseLoop(1);
    engine.triggerAathiramCue();
    engine.resumeClimaxLoop();

    engine.setSilentMode(true);
    expect(engine.isSilent()).toBe(true);

    engine.setSilentMode(false);
    expect(engine.isSilent()).toBe(false);

    engine.stopAllLoops();
    engine.dispose();
  });

  it("safely no-ops OfficialSoundtrackPlayer outside a browser DOM", () => {
    const player = new OfficialSoundtrackPlayer();
    player.init();
    expect(player.playTrack("CHASE", false)).toBe(false);
    expect(player.playTrack("CLIMAX", true)).toBe(false);
    expect(player.isTrackActive("CHASE")).toBe(false);
    expect(player.isTrackActive("CLIMAX")).toBe(false);
    player.setSilentMode(true);
    player.stopAll();
    player.dispose();
  });
});
