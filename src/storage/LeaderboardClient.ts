import type {
  GlobalLeaderboardEntry,
  LeaderboardBoard,
  LeaderboardResponse,
  LeaderboardSubmission,
} from "../../api/leaderboard";
import { computeInputDigest } from "../../api/leaderboard";

const OFFLINE_QUEUE_KEY = "scene_pursuit_lb_queue_v2";
const REQUEST_TIMEOUT_MS = 3500;
let flushInFlight: Promise<number> | null = null;

function postSubmission(sub: LeaderboardSubmission): Promise<Response> {
  return fetch("/api/leaderboard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

function readQueue(): LeaderboardSubmission[] {
  const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
  const list: unknown = raw ? JSON.parse(raw) : [];
  return Array.isArray(list) ? (list as LeaderboardSubmission[]) : [];
}

export function buildSignedSubmission(
  params: Omit<LeaderboardSubmission, "inputDigest">,
): LeaderboardSubmission {
  return {
    ...params,
    inputDigest: computeInputDigest(params),
  };
}

export async function submitLeaderboardRun(
  sub: LeaderboardSubmission,
): Promise<{ synced: boolean; queued: boolean }> {
  if (typeof fetch !== "function") {
    queueOfflineSubmission(sub);
    return { synced: false, queued: true };
  }
  try {
    const res = await postSubmission(sub);
    if (res.ok) {
      return { synced: true, queued: false };
    }
    if (res.status >= 500) {
      queueOfflineSubmission(sub);
      return { synced: false, queued: true };
    }
    return { synced: false, queued: false };
  } catch {
    queueOfflineSubmission(sub);
    return { synced: false, queued: true };
  }
}

export function queueOfflineSubmission(sub: LeaderboardSubmission): void {
  try {
    if (typeof localStorage === "undefined") return;
    const list = readQueue();
    list.push(sub);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list.slice(-10)));
  } catch {
    // Ignore storage restriction
  }
}

export function flushOfflineLeaderboardQueue(): Promise<number> {
  // Single-flight: concurrent callers share one flush.
  if (!flushInFlight) {
    flushInFlight = flushQueueOnce().finally(() => {
      flushInFlight = null;
    });
  }
  return flushInFlight;
}

async function flushQueueOnce(): Promise<number> {
  try {
    if (typeof localStorage === "undefined" || typeof fetch !== "function") {
      return 0;
    }
    const list = readQueue();
    if (list.length === 0) return 0;

    const done = new Set<string>();
    for (const item of list) {
      try {
        const res = await postSubmission(item);
        if (res.ok || res.status === 400) done.add(JSON.stringify(item));
      } catch {
        // Keep it queued for the next flush.
      }
    }
    // Re-read so submissions queued during the flush are not lost.
    const remaining = readQueue().filter((i) => !done.has(JSON.stringify(i)));
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    return done.size;
  } catch {
    return 0;
  }
}

const BOARD_CACHE_PREFIX = "scene_pursuit_lb_board_v1:";

export type BoardSource = "global" | "cached" | "offline";

export interface BoardResult {
  entries: GlobalLeaderboardEntry[];
  playerRank: number | null;
  source: BoardSource;
}

/**
 * Global board for a tab. Order of preference: live server data, then the
 * last good copy from localStorage, then "offline" (caller shows local bests).
 */
export async function fetchLeaderboard(
  board: LeaderboardBoard,
  playerTag?: string,
  dateUtc?: string,
): Promise<BoardResult> {
  const cacheKey = `${BOARD_CACHE_PREFIX}${board}${dateUtc ? `:${dateUtc}` : ""}`;
  const readCache = (): BoardResult => {
    try {
      const raw =
        typeof localStorage !== "undefined"
          ? localStorage.getItem(cacheKey)
          : null;
      if (raw) {
        const cached = JSON.parse(raw) as Omit<BoardResult, "source">;
        if (Array.isArray(cached.entries) && cached.entries.length > 0) {
          return { ...cached, source: "cached" };
        }
      }
    } catch {
      // Corrupt cache: fall through to offline.
    }
    return { entries: [], playerRank: null, source: "offline" };
  };

  if (typeof fetch !== "function") return readCache();
  const params = new URLSearchParams({ tab: board });
  if (playerTag) params.set("tag", playerTag.trim());
  if (dateUtc) params.set("date", dateUtc);
  try {
    const res = await fetch(`/api/leaderboard?${params.toString()}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return readCache();
    const body = (await res.json()) as LeaderboardResponse;
    if (body.offlineFallback || !Array.isArray(body.entries)) {
      return readCache();
    }
    const result = { entries: body.entries, playerRank: body.playerRank };
    try {
      localStorage.setItem(cacheKey, JSON.stringify(result));
    } catch {
      // Storage full or blocked: still show the live data.
    }
    return { ...result, source: "global" };
  } catch {
    return readCache();
  }
}
