import type { LeaderboardSubmission } from "../../api/leaderboard";
import { computeInputDigest } from "../../api/leaderboard";

const OFFLINE_QUEUE_KEY = "scene_pursuit_lb_queue_v2";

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
    const res = await fetch("/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub),
    });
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
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const list: LeaderboardSubmission[] = raw ? JSON.parse(raw) : [];
    list.push(sub);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list.slice(-10)));
  } catch {
    // Ignore storage restriction
  }
}

export async function flushOfflineLeaderboardQueue(): Promise<number> {
  try {
    if (typeof localStorage === "undefined" || typeof fetch !== "function") {
      return 0;
    }
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return 0;
    const list: LeaderboardSubmission[] = JSON.parse(raw);
    if (!Array.isArray(list) || list.length === 0) return 0;

    const remaining: LeaderboardSubmission[] = [];
    let flushed = 0;
    for (const item of list) {
      try {
        const res = await fetch("/api/leaderboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        if (res.ok || res.status === 400) flushed++;
        else remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    return flushed;
  } catch {
    return 0;
  }
}
