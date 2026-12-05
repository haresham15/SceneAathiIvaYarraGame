import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeInputDigest,
  handleLeaderboardRequest,
  RATE_LIMIT_PER_MIN,
  redisConfigFromEnv,
  type LeaderboardDeps,
  type LeaderboardResponse,
  type LeaderboardSubmission,
} from "../api/leaderboard";
import { fetchLeaderboard } from "../src/storage/LeaderboardClient";

/** Minimal in-memory stand-in for Upstash's REST /pipeline endpoint. */
function fakeUpstash() {
  const strings = new Map<string, number>();
  const zsets = new Map<string, Map<string, number>>();
  const hashes = new Map<string, Map<string, string>>();
  const zset = (k: string) => {
    if (!zsets.has(k)) zsets.set(k, new Map());
    return zsets.get(k)!;
  };
  const sorted = (k: string) =>
    [...zset(k).entries()].sort(
      (a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1),
    );
  const run = (cmd: (string | number)[]): unknown => {
    const [op, key, ...rest] = cmd.map(String);
    switch (op) {
      case "SET":
        if (rest.includes("NX") && strings.has(key)) return null;
        strings.set(key, Number(rest[0]));
        return "OK";
      case "INCR": {
        const v = (strings.get(key) ?? 0) + 1;
        strings.set(key, v);
        return v;
      }
      case "ZSCORE": {
        const v = zset(key).get(rest[0]);
        return v === undefined ? null : String(v);
      }
      case "ZADD":
        zset(key).set(rest[1], Number(rest[0]));
        return 1;
      case "HSET":
        if (!hashes.has(key)) hashes.set(key, new Map());
        hashes.get(key)!.set(rest[0], rest[1]);
        return 1;
      case "ZREMRANGEBYRANK": {
        const all = sorted(key);
        const n = all.length;
        const norm = (i: number) => (i < 0 ? n + i : i);
        const from = norm(Number(rest[0]));
        const to = norm(Number(rest[1]));
        all.slice(from, to + 1).forEach(([m]) => zset(key).delete(m));
        return 0;
      }
      case "EXPIRE":
        return 1;
      case "ZRANGE": {
        const all = sorted(key).map(([m]) => m);
        const ordered = rest.includes("REV") ? all.reverse() : all;
        return ordered.slice(Number(rest[0]), Number(rest[1]) + 1);
      }
      case "ZRANK":
      case "ZREVRANK": {
        const all = sorted(key).map(([m]) => m);
        const ordered = op === "ZREVRANK" ? all.reverse() : all;
        const i = ordered.indexOf(rest[0]);
        return i < 0 ? null : i;
      }
      case "HMGET":
        return rest.map((f) => hashes.get(key)?.get(f) ?? null);
      default:
        throw new Error(`unsupported ${op}`);
    }
  };
  const fetchImpl = vi.fn(
    async (_url: string | URL | Request, init?: RequestInit) => {
      const cmds = JSON.parse(String(init?.body)) as (string | number)[][];
      return new Response(
        JSON.stringify(cmds.map((c) => ({ result: run(c) }))),
      );
    },
  ) as unknown as typeof fetch;
  return { fetchImpl, zsets };
}

function deps(fetchImpl: typeof fetch): LeaderboardDeps {
  return {
    redis: { url: "https://redis.example", token: "t" },
    fetchImpl,
    now: () => new Date("2026-12-04T10:00:00Z"),
  };
}

function sub(over: Partial<LeaderboardSubmission>): LeaderboardSubmission {
  const base = {
    playerTag: "INBA",
    mode: "speedrun" as const,
    seed: 1,
    score: 1000,
    catchTimeMs: 40000,
    wave: 1,
    character: "INBARAJ" as const,
    grade: "A",
    maxCps: 9,
    ...over,
  };
  return { ...base, inputDigest: computeInputDigest(base) };
}

function post(body: LeaderboardSubmission, ip = "1.1.1.1"): Request {
  return new Request("https://x.dev/api/leaderboard", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

async function board(
  d: LeaderboardDeps,
  tab: string,
  tag = "",
): Promise<LeaderboardResponse> {
  const res = await handleLeaderboardRequest(
    new Request(`https://x.dev/api/leaderboard?tab=${tab}&tag=${tag}`),
    d,
  );
  return (await res.json()) as LeaderboardResponse;
}

describe("leaderboard storage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads Upstash credentials from either env naming scheme", () => {
    expect(redisConfigFromEnv({})).toBeNull();
    expect(
      redisConfigFromEnv({
        KV_REST_API_URL: "https://a/",
        KV_REST_API_TOKEN: "k",
      }),
    ).toEqual({ url: "https://a", token: "k" });
    expect(
      redisConfigFromEnv({
        UPSTASH_REDIS_REST_URL: "https://b",
        UPSTASH_REDIS_REST_TOKEN: "j",
      }),
    ).toEqual({ url: "https://b", token: "j" });
  });

  it("keeps each tag's best speedrun time and orders fastest first", async () => {
    const { fetchImpl } = fakeUpstash();
    const d = deps(fetchImpl);
    await handleLeaderboardRequest(
      post(sub({ playerTag: "INBA", catchTimeMs: 45000 })),
      d,
    );
    await handleLeaderboardRequest(
      post(sub({ playerTag: "MAYA", catchTimeMs: 38000 })),
      d,
    );
    // A slower repeat must not overwrite INBA's best.
    const slower = await handleLeaderboardRequest(
      post(sub({ playerTag: "INBA", catchTimeMs: 60000 })),
      d,
    );
    expect(await slower.json()).toMatchObject({ improved: false });
    await handleLeaderboardRequest(
      post(sub({ playerTag: "INBA", catchTimeMs: 36000 })),
      d,
    );

    const res = await board(d, "speedrun", "MAYA");
    expect(res.offlineFallback).toBe(false);
    expect(
      res.entries.map((e) => [e.playerTag, e.catchTimeMs, e.rank]),
    ).toEqual([
      ["INBA", 36000, 1],
      ["MAYA", 38000, 2],
    ]);
    expect(res.playerRank).toBe(2);
  });

  it("orders endless by highest score", async () => {
    const { fetchImpl } = fakeUpstash();
    const d = deps(fetchImpl);
    await handleLeaderboardRequest(
      post(sub({ mode: "endless", playerTag: "AA", score: 500, wave: 3 })),
      d,
    );
    await handleLeaderboardRequest(
      post(sub({ mode: "endless", playerTag: "BB", score: 900, wave: 4 })),
      d,
    );
    const res = await board(d, "endless");
    expect(res.entries.map((e) => e.playerTag)).toEqual(["BB", "AA"]);
  });

  it("rate limits bursts from one IP", async () => {
    const { fetchImpl } = fakeUpstash();
    const d = deps(fetchImpl);
    const statuses: number[] = [];
    for (let i = 0; i <= RATE_LIMIT_PER_MIN; i++) {
      const r = await handleLeaderboardRequest(
        post(sub({ catchTimeMs: 50000 - i })),
        d,
      );
      statuses.push(r.status);
    }
    expect(statuses.slice(0, RATE_LIMIT_PER_MIN).every((s) => s === 200)).toBe(
      true,
    );
    expect(statuses[RATE_LIMIT_PER_MIN]).toBe(429);
  });

  it("degrades safely when storage is missing or down", async () => {
    const none: LeaderboardDeps = { ...deps(fetch), redis: null };
    expect((await board(none, "daily")).offlineFallback).toBe(true);
    const accepted = await handleLeaderboardRequest(post(sub({})), none);
    expect(await accepted.json()).toMatchObject({
      accepted: true,
      stored: false,
    });

    const down = deps(
      vi.fn(
        async () => new Response("boom", { status: 500 }),
      ) as unknown as typeof fetch,
    );
    expect((await handleLeaderboardRequest(post(sub({})), down)).status).toBe(
      503,
    );
    expect((await board(down, "speedrun")).offlineFallback).toBe(true);
  });

  it("client falls back to the cached board, then offline, when the API fails", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    const live = {
      tab: "endless",
      entries: [
        {
          rank: 1,
          playerTag: "BB",
          score: 900,
          catchTimeMs: 0,
          wave: 4,
          character: "MAYA",
          grade: "S",
        },
      ],
      playerRank: null,
      offlineFallback: false,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(live))),
    );
    expect((await fetchLeaderboard("endless")).source).toBe("global");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("timeout"))),
    );
    const cached = await fetchLeaderboard("endless");
    expect(cached.source).toBe("cached");
    expect(cached.entries[0].playerTag).toBe("BB");
    expect((await fetchLeaderboard("speedrun")).source).toBe("offline");
  });
});
