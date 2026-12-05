export interface LeaderboardSubmission {
  playerTag: string;
  mode: "speedrun" | "endless" | "daily";
  seed: number;
  score: number;
  catchTimeMs: number;
  wave: number;
  character: "INBARAJ" | "MAYA";
  grade: string;
  maxCps: number;
  inputDigest: string;
  replayCompressed?: string;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export type LeaderboardBoard = LeaderboardSubmission["mode"];

export interface GlobalLeaderboardEntry {
  rank: number;
  playerTag: string;
  score: number;
  catchTimeMs: number;
  wave: number;
  character: "INBARAJ" | "MAYA";
  grade: string;
}

export interface LeaderboardResponse {
  tab: LeaderboardBoard;
  entries: GlobalLeaderboardEntry[];
  playerRank: number | null;
  offlineFallback: boolean;
}

export const MIN_WAVE1_CATCH_MS = 32000;
export const MAX_ALLOWED_CPS = 14.2;
export const MAX_TAG_LENGTH = 14;
export const TOP_N = 50;
export const RATE_LIMIT_PER_MIN = 10;
const KEEP_N = 200;
const DAILY_TTL_SEC = 3 * 24 * 60 * 60;
const REDIS_TIMEOUT_MS = 3000;
const BOARDS: readonly LeaderboardBoard[] = ["speedrun", "endless", "daily"];
const CHARACTERS: readonly string[] = ["INBARAJ", "MAYA"];

export function computeInputDigest(
  sub: Pick<LeaderboardSubmission, "seed" | "score" | "catchTimeMs" | "wave">,
): string {
  const raw = `${sub.seed}:${sub.score}:${sub.catchTimeMs}:${sub.wave}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

const isFiniteNum = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);

/**
 * Plausibility checks only. The digest is computed client-side, so it catches
 * corrupted payloads, not a determined cheater; real anti-cheat would need
 * server-side replay verification.
 */
export function validateLeaderboardSubmission(
  sub: LeaderboardSubmission,
): ValidationResult {
  const tag = typeof sub.playerTag === "string" ? sub.playerTag.trim() : "";
  if (tag.length < 2 || tag.length > MAX_TAG_LENGTH) {
    return {
      valid: false,
      reason: `Invalid playerTag length (2-${MAX_TAG_LENGTH} chars)`,
    };
  }
  if (!BOARDS.includes(sub.mode)) {
    return { valid: false, reason: "Unknown mode" };
  }
  if (!CHARACTERS.includes(sub.character)) {
    return { valid: false, reason: "Unknown character" };
  }
  if (
    !isFiniteNum(sub.score) ||
    !isFiniteNum(sub.catchTimeMs) ||
    !isFiniteNum(sub.wave) ||
    !isFiniteNum(sub.maxCps) ||
    sub.score < 0 ||
    sub.score > 1e9 ||
    sub.catchTimeMs < 0 ||
    sub.wave < 1 ||
    sub.wave > 999
  ) {
    return { valid: false, reason: "Out-of-range numbers" };
  }
  if (
    sub.wave === 1 &&
    sub.catchTimeMs > 0 &&
    sub.catchTimeMs < MIN_WAVE1_CATCH_MS
  ) {
    return { valid: false, reason: "Impossible Wave 1 catch time (< 32.0s)" };
  }
  if (sub.maxCps > MAX_ALLOWED_CPS) {
    return { valid: false, reason: "Impossible CPS (> 14.2 CPS)" };
  }
  if (sub.inputDigest !== computeInputDigest(sub)) {
    return { valid: false, reason: "Input digest mismatch" };
  }
  return { valid: true };
}

// ------------------------------------------------------------------ storage

export interface RedisConfig {
  url: string;
  token: string;
}

export interface LeaderboardDeps {
  redis: RedisConfig | null;
  fetchImpl: typeof fetch;
  now: () => Date;
}

/** Vercel's Upstash integration injects KV_REST_API_*; plain Upstash uses UPSTASH_*. */
export function redisConfigFromEnv(
  env: Record<string, string | undefined>,
): RedisConfig | null {
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

type RedisCommand = (string | number)[];

async function redisPipeline(
  deps: LeaderboardDeps,
  commands: RedisCommand[],
): Promise<unknown[]> {
  if (!deps.redis) throw new Error("No Redis configured");
  const res = await deps.fetchImpl(`${deps.redis.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${deps.redis.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result ?? null;
  });
}

/** Lower is better for speedrun (catch time); higher is better otherwise. */
const lowerIsBetter = (board: LeaderboardBoard) => board === "speedrun";

function boardKey(board: LeaderboardBoard, date: Date): string {
  return board === "daily"
    ? `lb:daily:${date.toISOString().slice(0, 10)}`
    : `lb:${board}`;
}

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (
    fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown"
  );
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function storeSubmission(
  req: Request,
  sub: LeaderboardSubmission,
  deps: LeaderboardDeps,
): Promise<Response> {
  const tag = sub.playerTag.trim();
  const key = boardKey(sub.mode, deps.now());
  const rlKey = `rl:${clientIp(req)}`;

  // SET NX + EX starts a 60s window on first hit; INCR keeps that TTL.
  const [, hits, current] = await redisPipeline(deps, [
    ["SET", rlKey, 0, "EX", 60, "NX"],
    ["INCR", rlKey],
    ["ZSCORE", key, tag],
  ]);
  if (Number(hits) > RATE_LIMIT_PER_MIN) {
    return json({ error: "Too many submissions, slow down" }, 429);
  }

  const score = lowerIsBetter(sub.mode) ? sub.catchTimeMs : sub.score;
  const prev = current === null ? null : Number(current);
  const improved =
    prev === null || (lowerIsBetter(sub.mode) ? score < prev : score > prev);
  if (!improved) {
    return json({ accepted: true, improved: false, playerTag: tag });
  }

  const entry: Omit<GlobalLeaderboardEntry, "rank"> = {
    playerTag: tag,
    score: Math.round(sub.score),
    catchTimeMs: Math.round(sub.catchTimeMs),
    wave: Math.round(sub.wave),
    character: sub.character,
    grade: String(sub.grade).slice(0, 3),
  };
  const commands: RedisCommand[] = [
    ["ZADD", key, score, tag],
    ["HSET", `${key}:meta`, tag, JSON.stringify(entry)],
    // Keep the best KEEP_N; rank 0 is the lowest score in a sorted set.
    lowerIsBetter(sub.mode)
      ? ["ZREMRANGEBYRANK", key, KEEP_N, -1]
      : ["ZREMRANGEBYRANK", key, 0, -(KEEP_N + 1)],
  ];
  if (sub.mode === "daily") {
    commands.push(["EXPIRE", key, DAILY_TTL_SEC]);
    commands.push(["EXPIRE", `${key}:meta`, DAILY_TTL_SEC]);
  }
  await redisPipeline(deps, commands);
  return json({ accepted: true, improved: true, playerTag: tag });
}

async function readBoard(
  board: LeaderboardBoard,
  tag: string | null,
  date: Date,
  deps: LeaderboardDeps,
): Promise<LeaderboardResponse> {
  const key = boardKey(board, date);
  const asc = lowerIsBetter(board);
  const commands: RedisCommand[] = [
    asc ? ["ZRANGE", key, 0, TOP_N - 1] : ["ZRANGE", key, 0, TOP_N - 1, "REV"],
  ];
  if (tag) commands.push([asc ? "ZRANK" : "ZREVRANK", key, tag]);
  const [members, rank] = await redisPipeline(deps, commands);
  const tags = Array.isArray(members) ? (members as string[]) : [];

  let metas: unknown[] = [];
  if (tags.length > 0) {
    const [hm] = await redisPipeline(deps, [["HMGET", `${key}:meta`, ...tags]]);
    metas = Array.isArray(hm) ? hm : [];
  }
  const entries: GlobalLeaderboardEntry[] = [];
  tags.forEach((_t, i) => {
    const raw = metas[i];
    if (typeof raw !== "string") return;
    try {
      const e = JSON.parse(raw) as Omit<GlobalLeaderboardEntry, "rank">;
      entries.push({ ...e, rank: i + 1 });
    } catch {
      // Skip a corrupted row rather than failing the whole board.
    }
  });
  return {
    tab: board,
    entries,
    playerRank: typeof rank === "number" ? rank + 1 : null,
    offlineFallback: false,
  };
}

function parseDateParam(raw: string | null, fallback: Date): Date {
  if (!raw) return fallback;
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw);
  if (!m) return fallback;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return Number.isNaN(d.getTime()) ? fallback : d;
}

function defaultDeps(): LeaderboardDeps {
  const env =
    typeof process !== "undefined" && process.env
      ? (process.env as Record<string, string | undefined>)
      : {};
  return {
    redis: redisConfigFromEnv(env),
    fetchImpl: fetch,
    now: () => new Date(),
  };
}

export async function handleLeaderboardRequest(
  req: Request,
  deps: LeaderboardDeps = defaultDeps(),
): Promise<Response> {
  if (req.method === "GET") {
    const url = new URL(req.url);
    const rawTab = url.searchParams.get("tab") ?? "speedrun";
    const tab: LeaderboardBoard = BOARDS.includes(rawTab as LeaderboardBoard)
      ? (rawTab as LeaderboardBoard)
      : "speedrun";
    const offline: LeaderboardResponse = {
      tab,
      entries: [],
      playerRank: null,
      offlineFallback: true,
    };
    if (!deps.redis) return json(offline);
    try {
      const date = parseDateParam(url.searchParams.get("date"), deps.now());
      const tag = url.searchParams.get("tag")?.trim() || null;
      return json(await readBoard(tab, tag, date, deps));
    } catch {
      // Storage outage: the client falls back to cached/local boards.
      return json(offline);
    }
  }

  if (req.method === "POST") {
    let body: LeaderboardSubmission;
    try {
      body = (await req.json()) as LeaderboardSubmission;
    } catch {
      return json({ error: "Malformed JSON payload" }, 400);
    }
    const check = validateLeaderboardSubmission(body);
    if (!check.valid) {
      return json({ error: check.reason }, 400);
    }
    if (!deps.redis) {
      // Not configured: accept so clients don't queue forever; nothing stored.
      return json({ accepted: true, stored: false, playerTag: body.playerTag });
    }
    try {
      return await storeSubmission(req, body, deps);
    } catch {
      // 503 keeps the run in the client's offline queue for a later retry.
      return json({ error: "Leaderboard storage unavailable" }, 503);
    }
  }

  return json({ error: "Method not allowed" }, 405);
}

export const config = {
  runtime: "edge",
};

export default function handler(req: Request): Promise<Response> {
  return handleLeaderboardRequest(req);
}
