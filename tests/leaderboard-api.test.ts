import { describe, expect, it } from "vitest";
import {
  computeInputDigest,
  handleLeaderboardRequest,
  validateLeaderboardSubmission,
  type LeaderboardSubmission,
} from "../api/leaderboard";
import { buildSignedSubmission } from "../src/storage/LeaderboardClient";

function makeValidSub(
  overrides: Partial<LeaderboardSubmission> = {},
): LeaderboardSubmission {
  const base = {
    playerTag: "HARESH",
    mode: "speedrun" as const,
    seed: 20261130,
    score: 100000,
    catchTimeMs: 36500,
    wave: 1,
    character: "INBARAJ" as const,
    grade: "S+",
    maxCps: 12.1,
    ...overrides,
  };
  return {
    ...base,
    inputDigest: overrides.inputDigest ?? computeInputDigest(base),
  };
}

describe("Leaderboard API & Anti-Cheat Validation", () => {
  it("accepts valid Wave 1 runs and rejects <32s speedhacks, >14.2 CPS macros, and digest tampering", async () => {
    const valid = makeValidSub();
    expect(validateLeaderboardSubmission(valid).valid).toBe(true);

    const okReq = new Request("https://example.com/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(valid),
    });
    const okRes = await handleLeaderboardRequest(okReq);
    expect(okRes.status).toBe(200);

    const tooFast = makeValidSub({ catchTimeMs: 28000 });
    const fastReq = new Request("https://example.com/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tooFast),
    });
    expect((await handleLeaderboardRequest(fastReq)).status).toBe(400);

    const macroCps = makeValidSub({ maxCps: 15.0 });
    const cpsReq = new Request("https://example.com/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(macroCps),
    });
    expect((await handleLeaderboardRequest(cpsReq)).status).toBe(400);

    const tampered = makeValidSub({ inputDigest: "deadbeef" });
    const tamReq = new Request("https://example.com/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tampered),
    });
    expect((await handleLeaderboardRequest(tamReq)).status).toBe(400);
  });

  it("handles GET requests and builds signed client submissions", async () => {
    const getReq = new Request(
      "https://example.com/api/leaderboard?tab=daily&date=20261201",
    );
    const getRes = await handleLeaderboardRequest(getReq);
    expect(getRes.status).toBe(200);
    const json = (await getRes.json()) as { tab: string; entries: unknown[] };
    expect(json.tab).toBe("daily");
    expect(Array.isArray(json.entries)).toBe(true);

    const signed = buildSignedSubmission({
      playerTag: "INBA",
      mode: "daily",
      seed: 20261201,
      score: 88500,
      catchTimeMs: 41200,
      wave: 1,
      character: "MAYA",
      grade: "S",
      maxCps: 10.4,
    });
    expect(validateLeaderboardSubmission(signed).valid).toBe(true);
  });
});
