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

export const MIN_WAVE1_CATCH_MS = 32000;
export const MAX_ALLOWED_CPS = 14.2;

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

export function validateLeaderboardSubmission(
  sub: LeaderboardSubmission,
): ValidationResult {
  if (
    !sub.playerTag ||
    sub.playerTag.trim().length < 2 ||
    sub.playerTag.trim().length > 12
  ) {
    return { valid: false, reason: "Invalid playerTag length (2-12 chars)" };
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
  const expectedDigest = computeInputDigest(sub);
  if (sub.inputDigest !== expectedDigest) {
    return { valid: false, reason: "Input digest mismatch" };
  }
  return { valid: true };
}

export async function handleLeaderboardRequest(
  req: Request,
): Promise<Response> {
  if (req.method === "GET") {
    const url = new URL(req.url);
    const tab = url.searchParams.get("tab") ?? "speedrun";
    return new Response(
      JSON.stringify({
        tab,
        entries: [],
        playerRank: null,
        offlineFallback: false,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  if (req.method === "POST") {
    try {
      const body = (await req.json()) as LeaderboardSubmission;
      const check = validateLeaderboardSubmission(body);
      if (!check.valid) {
        return new Response(JSON.stringify({ error: check.reason }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({ accepted: true, playerTag: body.playerTag }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    } catch {
      return new Response(JSON.stringify({ error: "Malformed JSON payload" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  return new Response(JSON.stringify({ error: "Method not allowed" }), {
    status: 405,
  });
}

export const config = {
  runtime: "edge",
};

export default handleLeaderboardRequest;
