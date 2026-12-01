import type {
  ActiveMission,
  ArcadeGrade,
  CharacterId,
  GameMode,
  LeaderboardEntry,
  LeaderboardTab,
  MasteryBadgeId,
  PlayerProfile,
  RunModifier,
  RunSnapshot,
} from "../types/game";

const PROFILE_KEY = "scene_pursuit_profile_v1";
const SNAPSHOT_KEY = "scene_pursuit_run_snapshot_v1";

const VALID_MODES: ReadonlySet<string> = new Set([
  "TAKEDOWN_SPEEDRUN",
  "ENDLESS_PURSUIT",
  "DAILY_SCENE",
]);
const VALID_CHARS: ReadonlySet<string> = new Set(["INBARAJ", "MAYA"]);
const VALID_MODIFIERS: ReadonlySet<string> = new Set([
  "STANDARD",
  "RUSH_HOUR",
  "FESTIVAL_BAZAAR",
  "COMMS_STATIC",
  "NIGHT_NEON",
]);
const VALID_GRADES: ReadonlySet<string> = new Set(["S+", "S", "A", "B", "C"]);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryFallbackStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const memoryFallback = new MemoryFallbackStorage();

function resolveStorage(custom?: StorageLike): StorageLike {
  if (custom) return custom;
  try {
    if (
      typeof globalThis !== "undefined" &&
      "localStorage" in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
  } catch {
    // Safari private browsing or sandbox restriction
  }
  return memoryFallback;
}

/** Returns UTC date string YYYY-MM-DD and deterministic integer seed YYYYMMDD */
export function getDailySceneUtcInfo(now = new Date()): {
  dateStr: string;
  seed: number;
} {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  const mm = String(m).padStart(2, "0");
  const dd = String(d).padStart(2, "0");
  return {
    dateStr: `${y}-${mm}-${dd}`,
    seed: y * 10000 + m * 100 + d,
  };
}

export function createInitialMissions(setIndex = 0): ActiveMission[] {
  const scale = 1 + Math.floor(setIndex * 0.25);
  return [
    {
      id: `m-${setIndex}-0`,
      templateId: "OVERWATCH_PINGS",
      label: `Follow ${8 + scale * 4} Maya Overwatch Pings`,
      target: 8 + scale * 4,
      progress: 0,
      completed: false,
    },
    {
      id: `m-${setIndex}-1`,
      templateId: "FAST_FALL_SLIDES",
      label: `Execute ${6 + scale * 4} Fast-Fall Slides`,
      target: 6 + scale * 4,
      progress: 0,
      completed: false,
    },
    {
      id: `m-${setIndex}-2`,
      templateId: "OVERDRIVE_SMASHES",
      label: `Smash ${4 + scale * 2} obstacles in Overdrive Dash`,
      target: 4 + scale * 2,
      progress: 0,
      completed: false,
    },
  ];
}

export function createDefaultProfile(now = new Date()): PlayerProfile {
  const { dateStr } = getDailySceneUtcInfo(now);
  return {
    schemaVersion: 1,
    playerTag: "PLAYER 01",
    selectedCharacter: "INBARAJ",
    permanentMultiplier: 1,
    missionSetIndex: 0,
    activeMissions: createInitialMissions(0),
    runsAttempted: 0,
    bestTakedownScore: 0,
    bestEndlessScore: 0,
    bestWave: 0,
    unlocks: {
      mayaUnlocked: false,
      crtFilterUnlocked: false,
      beatVisualizerUnlocked: false,
      badges: [],
    },
    crtEnabled: false,
    beatVisualizerEnabled: false,
    silentMode: false,
    dailyUtcDate: dateStr,
    dailyAttemptsToday: 0,
    dailyFirstAttemptCrown: false,
    dailyStreak: 0,
    lastDailyPlayedDate: null,
    leaderboards: {
      TAKEDOWN_TIME: [],
      ENDLESS_SCORE: [],
      DAILY_SCENE: [],
    },
    hapticsEnabled: true,
    reducedFlash: false,
    bossCurtainStyle: "MINIMAL",
    tutorialCompleted: false,
    bonus2DUnlocked: false,
    personalBestGhost: null,
  };
}

export function isValidRunSnapshot(raw: unknown): raw is RunSnapshot {
  if (!raw || typeof raw !== "object") return false;
  const s = raw as Record<string, unknown>;
  if (s.schemaVersion !== 1) return false;
  if (typeof s.savedAtIso !== "string") return false;
  if (typeof s.mode !== "string" || !VALID_MODES.has(s.mode)) return false;
  if (typeof s.character !== "string" || !VALID_CHARS.has(s.character))
    return false;
  if (typeof s.modifier !== "string" || !VALID_MODIFIERS.has(s.modifier))
    return false;

  const numFields = [
    "seed",
    "prngState",
    "wave",
    "distanceRemainingM",
    "totalDistanceM",
    "chaseElapsedMs",
    "hearts",
    "stamina",
    "coins",
    "syncStreak",
    "syncBonusTotal",
    "overdriveSmashes",
    "waveBonusTotal",
    "score",
  ] as const;

  for (const key of numFields) {
    const val = s[key];
    if (typeof val !== "number" || !Number.isFinite(val)) return false;
  }

  return (
    (s.wave as number) >= 1 &&
    (s.hearts as number) > 0 &&
    (s.hearts as number) <= 6 &&
    (s.stamina as number) >= 0 &&
    (s.stamina as number) <= 5 &&
    (s.distanceRemainingM as number) >= 0
  );
}

export class PersistenceService {
  private storage: StorageLike;

  constructor(storage?: StorageLike) {
    this.storage = resolveStorage(storage);
  }

  loadProfile(now = new Date()): PlayerProfile {
    const fallback = createDefaultProfile(now);
    const { dateStr } = getDailySceneUtcInfo(now);
    try {
      const raw = this.storage.getItem(PROFILE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (!parsed || parsed.schemaVersion !== 1) return fallback;

      const rawTag =
        typeof parsed.playerTag === "string" && parsed.playerTag.trim()
          ? parsed.playerTag.trim().slice(0, 14)
          : fallback.playerTag;
      const numOr = (val: unknown, min: number, def = 0): number =>
        typeof val === "number" && Number.isFinite(val)
          ? Math.max(min, Math.floor(val))
          : def;
      const validBadges = Array.isArray(parsed.unlocks?.badges)
        ? (parsed.unlocks.badges.filter(
            (b): b is MasteryBadgeId =>
              b === "WAVE_3_VETERAN" ||
              b === "ZERO_HIT_GHOST" ||
              b === "HUNDRED_K_CLUB" ||
              b === "SEVEN_DAY_STREAK",
          ) as MasteryBadgeId[])
        : [];
      const validMissions =
        Array.isArray(parsed.activeMissions) &&
        parsed.activeMissions.length === 3 &&
        parsed.activeMissions.every(
          (m) =>
            m &&
            typeof m === "object" &&
            typeof m.id === "string" &&
            typeof m.templateId === "string" &&
            typeof m.label === "string" &&
            typeof m.target === "number" &&
            Number.isFinite(m.target) &&
            typeof m.progress === "number" &&
            Number.isFinite(m.progress) &&
            typeof m.completed === "boolean",
        )
          ? parsed.activeMissions
          : fallback.activeMissions;

      const profile: PlayerProfile = {
        ...fallback,
        playerTag: rawTag,
        selectedCharacter: VALID_CHARS.has(String(parsed.selectedCharacter))
          ? (parsed.selectedCharacter as CharacterId)
          : "INBARAJ",
        permanentMultiplier: Math.min(
          30,
          Math.max(1, numOr(parsed.permanentMultiplier, 1, 1)),
        ),
        missionSetIndex: numOr(parsed.missionSetIndex, 0, 0),
        activeMissions: validMissions,
        runsAttempted: numOr(parsed.runsAttempted, 0, 0),
        bestTakedownScore: numOr(parsed.bestTakedownScore, 0, 0),
        bestEndlessScore: numOr(parsed.bestEndlessScore, 0, 0),
        bestWave: numOr(parsed.bestWave, 0, 0),
        crtEnabled: Boolean(parsed.crtEnabled),
        beatVisualizerEnabled: Boolean(parsed.beatVisualizerEnabled),
        silentMode: Boolean(parsed.silentMode),
        dailyUtcDate:
          typeof parsed.dailyUtcDate === "string"
            ? parsed.dailyUtcDate
            : fallback.dailyUtcDate,
        dailyAttemptsToday: numOr(parsed.dailyAttemptsToday, 0, 0),
        dailyFirstAttemptCrown: Boolean(parsed.dailyFirstAttemptCrown),
        dailyStreak: numOr(parsed.dailyStreak, 0, 0),
        lastDailyPlayedDate:
          typeof parsed.lastDailyPlayedDate === "string"
            ? parsed.lastDailyPlayedDate
            : null,
        unlocks: {
          mayaUnlocked: Boolean(parsed.unlocks?.mayaUnlocked),
          crtFilterUnlocked: Boolean(parsed.unlocks?.crtFilterUnlocked),
          beatVisualizerUnlocked: Boolean(
            parsed.unlocks?.beatVisualizerUnlocked,
          ),
          badges: validBadges,
        },
        leaderboards: {
          TAKEDOWN_TIME: sanitizeLeaderboard(
            parsed.leaderboards?.TAKEDOWN_TIME,
          ),
          ENDLESS_SCORE: sanitizeLeaderboard(
            parsed.leaderboards?.ENDLESS_SCORE,
          ),
          DAILY_SCENE: sanitizeLeaderboard(parsed.leaderboards?.DAILY_SCENE),
        },
        hapticsEnabled:
          typeof parsed.hapticsEnabled === "boolean"
            ? parsed.hapticsEnabled
            : true,
        reducedFlash: Boolean(parsed.reducedFlash),
        bossCurtainStyle:
          parsed.bossCurtainStyle === "STUDY_NOTES" ? "STUDY_NOTES" : "MINIMAL",
        tutorialCompleted: Boolean(parsed.tutorialCompleted),
        bonus2DUnlocked: Boolean(parsed.bonus2DUnlocked),
        personalBestGhost:
          parsed.personalBestGhost &&
          parsed.personalBestGhost.schemaVersion === 2 &&
          Array.isArray(parsed.personalBestGhost.frames)
            ? parsed.personalBestGhost
            : null,
      };

      // Roll daily UTC window cleanly
      if (profile.dailyUtcDate !== dateStr) {
        profile.dailyUtcDate = dateStr;
        profile.dailyAttemptsToday = 0;
        profile.dailyFirstAttemptCrown = false;
      }
      if (
        !profile.unlocks.mayaUnlocked &&
        profile.selectedCharacter === "MAYA"
      ) {
        profile.selectedCharacter = "INBARAJ";
      }
      return profile;
    } catch {
      return fallback;
    }
  }

  saveProfile(profile: PlayerProfile): void {
    try {
      this.storage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  saveRunSnapshot(snapshot: RunSnapshot): void {
    if (!isValidRunSnapshot(snapshot)) return;
    try {
      this.storage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  loadRunSnapshot(): RunSnapshot | null {
    try {
      const raw = this.storage.getItem(SNAPSHOT_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isValidRunSnapshot(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  clearRunSnapshot(): void {
    try {
      this.storage.removeItem(SNAPSHOT_KEY);
    } catch {
      // Ignore storage errors gracefully
    }
  }

  recordLeaderboardEntry(
    profile: PlayerProfile,
    tab: LeaderboardTab,
    entry: LeaderboardEntry,
  ): PlayerProfile {
    const existing = [...profile.leaderboards[tab], entry];
    existing.sort((a, b) => {
      if (tab === "TAKEDOWN_TIME") {
        return a.timeSec - b.timeSec || b.score - a.score;
      }
      return b.score - a.score || a.timeSec - b.timeSec;
    });
    const next: PlayerProfile = {
      ...profile,
      leaderboards: {
        ...profile.leaderboards,
        [tab]: existing.slice(0, 15),
      },
    };
    this.saveProfile(next);
    return next;
  }
}

function sanitizeLeaderboard(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: LeaderboardEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const e = item as Record<string, unknown>;
    if (
      typeof e.id === "string" &&
      typeof e.playerTag === "string" &&
      typeof e.mode === "string" &&
      VALID_MODES.has(e.mode) &&
      typeof e.score === "number" &&
      Number.isFinite(e.score) &&
      typeof e.timeSec === "number" &&
      Number.isFinite(e.timeSec) &&
      typeof e.wave === "number" &&
      Number.isFinite(e.wave) &&
      e.wave >= 1 &&
      typeof e.character === "string" &&
      VALID_CHARS.has(e.character) &&
      typeof e.grade === "string" &&
      VALID_GRADES.has(e.grade) &&
      typeof e.dateUtc === "string"
    ) {
      out.push({
        id: e.id,
        playerTag: e.playerTag.slice(0, 14),
        mode: e.mode as GameMode,
        score: e.score,
        timeSec: e.timeSec,
        wave: e.wave,
        character: e.character as CharacterId,
        grade: e.grade as ArcadeGrade,
        dateUtc: e.dateUtc,
        firstAttemptCrown: Boolean(e.firstAttemptCrown),
      });
    }
  }
  return out.slice(0, 15);
}

export function normalizeRunModifier(mod: string): RunModifier {
  return VALID_MODIFIERS.has(mod) ? (mod as RunModifier) : "STANDARD";
}
