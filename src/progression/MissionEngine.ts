import type {
  ActiveMission,
  ArcadeGrade,
  MasteryBadgeId,
  MissionTemplateId,
  PlayerProfile,
} from "../types/game";

export interface RunMissionEvents {
  overwatchPingsMatched: number;
  coinsThisRunNoDamage: number;
  waveReached: number;
  fastClashWonSec: number | null;
  fastFallSlides: number;
  overdriveSmashes: number;
}

const MISSION_CYCLE: readonly MissionTemplateId[] = [
  "OVERWATCH_PINGS",
  "FAST_FALL_SLIDES",
  "OVERDRIVE_SMASHES",
  "NO_DAMAGE_COINS",
  "REACH_WAVE",
  "FAST_CLASH",
];

const MAX_PERMANENT_MULTIPLIER = 30;

function getFastClashThresholdSec(setIndex: number): number {
  return Math.max(2.5, 5.0 - Math.floor(setIndex / 2) * 0.5);
}

function buildMissionFromTemplate(
  templateId: MissionTemplateId,
  setIndex: number,
  slotIndex: number,
): ActiveMission {
  const id = `m-${setIndex}-${slotIndex}`;
  switch (templateId) {
    case "OVERWATCH_PINGS": {
      const target = 12 + setIndex * 2;
      return {
        id,
        templateId,
        label: `Follow ${target} Maya Overwatch Pings`,
        target,
        progress: 0,
        completed: false,
      };
    }
    case "FAST_FALL_SLIDES": {
      const target = 10 + setIndex * 2;
      return {
        id,
        templateId,
        label: `Execute ${target} Fast-Fall Slides`,
        target,
        progress: 0,
        completed: false,
      };
    }
    case "OVERDRIVE_SMASHES": {
      const target = 6 + setIndex * 2;
      return {
        id,
        templateId,
        label: `Smash ${target} obstacles in Overdrive Dash`,
        target,
        progress: 0,
        completed: false,
      };
    }
    case "NO_DAMAGE_COINS": {
      const target = 15 + setIndex * 5;
      return {
        id,
        templateId,
        label: `Collect ${target} coins in a single run without taking damage`,
        target,
        progress: 0,
        completed: false,
      };
    }
    case "REACH_WAVE": {
      const target = Math.min(6, 2 + Math.floor(setIndex / 2));
      return {
        id,
        templateId,
        label: `Reach Wave ${target} in a single run`,
        target,
        progress: 0,
        completed: false,
      };
    }
    case "FAST_CLASH": {
      const thresholdSec = getFastClashThresholdSec(setIndex);
      return {
        id,
        templateId,
        label: `Win a Rooftop Clash in under ${thresholdSec.toFixed(1)}s`,
        target: 1,
        progress: 0,
        completed: false,
      };
    }
  }
}

/**
 * Deals 3 fresh missions for `setIndex`, cycling across all 6 MissionTemplateIds
 * with progressively harder targets.
 */
export function dealMissionSet(setIndex: number): ActiveMission[] {
  const start = (setIndex * 3) % MISSION_CYCLE.length;
  return [0, 1, 2].map((slotIndex) => {
    const templateId =
      MISSION_CYCLE[(start + slotIndex) % MISSION_CYCLE.length];
    return buildMissionFromTemplate(templateId, setIndex, slotIndex);
  });
}

function advanceMission(
  mission: ActiveMission,
  events: RunMissionEvents,
  setIndex: number,
): ActiveMission {
  if (mission.completed) {
    return {
      ...mission,
      progress: mission.target,
      completed: true,
    };
  }

  let nextProgress = mission.progress;
  switch (mission.templateId) {
    case "OVERWATCH_PINGS":
      nextProgress =
        mission.progress + Math.max(0, events.overwatchPingsMatched);
      break;
    case "FAST_FALL_SLIDES":
      nextProgress = mission.progress + Math.max(0, events.fastFallSlides);
      break;
    case "OVERDRIVE_SMASHES":
      nextProgress = mission.progress + Math.max(0, events.overdriveSmashes);
      break;
    case "NO_DAMAGE_COINS":
      nextProgress = Math.max(
        mission.progress,
        Math.max(0, events.coinsThisRunNoDamage),
      );
      break;
    case "REACH_WAVE":
      nextProgress = Math.max(
        mission.progress,
        Math.max(0, events.waveReached),
      );
      break;
    case "FAST_CLASH": {
      const thresholdSec = getFastClashThresholdSec(setIndex);
      if (
        events.fastClashWonSec !== null &&
        events.fastClashWonSec >= 0 &&
        events.fastClashWonSec < thresholdSec
      ) {
        nextProgress = mission.target;
      }
      break;
    }
  }

  const clamped = Math.min(mission.target, nextProgress);
  return {
    ...mission,
    progress: clamped,
    completed: clamped >= mission.target,
  };
}

/**
 * Applies single-run mission events to the player's 3 active missions.
 * When all 3 complete, increments `permanentMultiplier` (capped at 30),
 * advances `missionSetIndex`, and deals 3 fresh missions.
 */
export function applyMissionProgress(
  profile: PlayerProfile,
  events: RunMissionEvents,
): {
  profile: PlayerProfile;
  multiplierLeveledUp: boolean;
  newlyUnlocked: string[];
} {
  const updatedMissions = profile.activeMissions.map((mission) =>
    advanceMission(mission, events, profile.missionSetIndex),
  );

  const allCompleted =
    updatedMissions.length === 3 && updatedMissions.every((m) => m.completed);

  if (!allCompleted) {
    return {
      profile: {
        ...profile,
        activeMissions: updatedMissions,
      },
      multiplierLeveledUp: false,
      newlyUnlocked: [],
    };
  }

  const nextMultiplier = Math.min(
    MAX_PERMANENT_MULTIPLIER,
    profile.permanentMultiplier + 1,
  );
  const multiplierLeveledUp = nextMultiplier > profile.permanentMultiplier;
  const nextSetIndex = profile.missionSetIndex + 1;
  const newlyUnlocked = multiplierLeveledUp
    ? [`MULTIPLIER_${nextMultiplier}X`]
    : [];

  return {
    profile: {
      ...profile,
      permanentMultiplier: nextMultiplier,
      missionSetIndex: nextSetIndex,
      activeMissions: dealMissionSet(nextSetIndex),
    },
    multiplierLeveledUp,
    newlyUnlocked,
  };
}

export interface RunUnlockParams {
  waveCleared: number;
  grade: ArcadeGrade;
  score: number;
  tookDamage: boolean;
  isDaily: boolean;
  dailyDateUtc: string;
}

function parseUtcDateMs(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function computeNextDailyStreak(
  profile: PlayerProfile,
  isDaily: boolean,
  dailyDateUtc: string,
): {
  dailyStreak: number;
  lastDailyPlayedDate: string | null;
  dailyUtcDate: string;
  dailyAttemptsToday: number;
} {
  if (!isDaily) {
    return {
      dailyStreak: profile.dailyStreak,
      lastDailyPlayedDate: profile.lastDailyPlayedDate,
      dailyUtcDate: profile.dailyUtcDate,
      dailyAttemptsToday: profile.dailyAttemptsToday,
    };
  }

  let nextStreak = 1;
  if (profile.lastDailyPlayedDate === dailyDateUtc) {
    nextStreak = Math.max(1, profile.dailyStreak);
  } else if (profile.lastDailyPlayedDate !== null) {
    const prevMs = parseUtcDateMs(profile.lastDailyPlayedDate);
    const currMs = parseUtcDateMs(dailyDateUtc);
    if (prevMs !== null && currMs !== null) {
      const diffDays = Math.round((currMs - prevMs) / 86_400_000);
      if (diffDays === 1) {
        nextStreak = profile.dailyStreak + 1;
      }
    }
  }

  const attemptsToday =
    profile.dailyUtcDate === dailyDateUtc ? profile.dailyAttemptsToday + 1 : 1;

  return {
    dailyStreak: nextStreak,
    lastDailyPlayedDate: dailyDateUtc,
    dailyUtcDate: dailyDateUtc,
    dailyAttemptsToday: attemptsToday,
  };
}

/**
 * Evaluates post-run unlock flags and Mastery Badges without mutating `profile`.
 */
export function applyRunUnlocks(
  profile: PlayerProfile,
  params: RunUnlockParams,
): { profile: PlayerProfile; newlyUnlocked: string[] } {
  const newlyUnlocked: string[] = [];

  let mayaUnlocked = profile.unlocks.mayaUnlocked;
  if (params.waveCleared >= 1 && !mayaUnlocked) {
    mayaUnlocked = true;
    newlyUnlocked.push("MAYA_UNLOCKED");
  }

  let crtFilterUnlocked = profile.unlocks.crtFilterUnlocked;
  if (profile.runsAttempted >= 3 && !crtFilterUnlocked) {
    crtFilterUnlocked = true;
    newlyUnlocked.push("CRT_FILTER_UNLOCKED");
  }

  let beatVisualizerUnlocked = profile.unlocks.beatVisualizerUnlocked;
  if (
    (params.grade === "S" || params.grade === "S+") &&
    !beatVisualizerUnlocked
  ) {
    beatVisualizerUnlocked = true;
    newlyUnlocked.push("BEAT_VISUALIZER_UNLOCKED");
  }

  const dailyUpdate = computeNextDailyStreak(
    profile,
    params.isDaily,
    params.dailyDateUtc,
  );

  const badgeSet = new Set<MasteryBadgeId>(profile.unlocks.badges);
  const awardBadge = (badge: MasteryBadgeId): void => {
    if (!badgeSet.has(badge)) {
      badgeSet.add(badge);
      newlyUnlocked.push(badge);
    }
  };

  if (params.waveCleared >= 3) {
    awardBadge("WAVE_3_VETERAN");
  }
  if (params.waveCleared >= 1 && !params.tookDamage) {
    awardBadge("ZERO_HIT_GHOST");
  }
  if (params.score >= 100000) {
    awardBadge("HUNDRED_K_CLUB");
  }
  if (dailyUpdate.dailyStreak >= 7) {
    awardBadge("SEVEN_DAY_STREAK");
  }

  const bonus2DUnlocked =
    Boolean(profile.bonus2DUnlocked) || params.waveCleared >= 1;

  return {
    profile: {
      ...profile,
      bonus2DUnlocked,
      dailyStreak: dailyUpdate.dailyStreak,
      lastDailyPlayedDate: dailyUpdate.lastDailyPlayedDate,
      dailyUtcDate: dailyUpdate.dailyUtcDate,
      dailyAttemptsToday: dailyUpdate.dailyAttemptsToday,
      unlocks: {
        mayaUnlocked,
        crtFilterUnlocked,
        beatVisualizerUnlocked,
        badges: Array.from(badgeSet),
      },
    },
    newlyUnlocked,
  };
}
