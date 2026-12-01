import type {
  CharacterId,
  ChaseTier,
  CommsMood,
  CommsState,
  DpadDirection,
  LaneIndex,
  OverwatchPing,
  PlayerState,
  RunModifier,
} from "../types/game";
import { pickCommsLine } from "./CommsBank";

export const INTEL_LEAD_SEC_BY_TIER: Record<ChaseTier, number> = {
  1: 1.0,
  2: 0.75,
  3: 0.6,
};

export const SYNC_CLOSURE_BY_TIER: Record<ChaseTier, number> = {
  1: 6.0,
  2: 7.0,
  3: 8.0,
};

const DPAD_FLASH_DURATION_MS = 120;
const STAMINA_PULSE_DURATION_MS = 400;
const TALK_FRAME_STEP_MS = 90;
const TALK_LOOP_DURATION_MS = 810; // 3 full 0->1->2->0 cycles

const TIER_SPAWN_WINDOW_MS: Record<ChaseTier, { min: number; max: number }> = {
  1: { min: 4500, max: 5500 },
  2: { min: 4000, max: 4800 },
  3: { min: 3500, max: 4100 },
};

function getPartnerSpeaker(playerCharacter: CharacterId): CharacterId {
  return playerCharacter === "INBARAJ" ? "MAYA" : "INBARAJ";
}

function getLaneLabel(lane: LaneIndex): string {
  if (lane === -1) return "LEFT";
  if (lane === 0) return "CENTER";
  return "RIGHT";
}

function formatPingCallout(
  lane: LaneIndex,
  requiredAction: "LANE" | "JUMP" | "SLIDE",
): string {
  const laneLabel = getLaneLabel(lane);
  if (requiredAction === "JUMP") {
    return `${laneLabel} OBSTACLE — VAULT IT!`;
  }
  if (requiredAction === "SLIDE") {
    return `${laneLabel} BARRIER — SLIDE LOW!`;
  }
  if (lane === 0) {
    return "AUTO CLEAR — HOLD CENTER!";
  }
  return `AUTO CLEAR — CUT ${laneLabel}!`;
}

export class CommsDirector {
  private state: CommsState;
  private talkAnimTimerMs = 0;
  private talkRemainingMs = 0;
  private pingElapsedMs = 0;
  private nextPingIntervalMs: number | null = null;
  private nextPingId = 1;

  constructor(playerCharacter: CharacterId = "INBARAJ") {
    this.state = this.createInitialState(playerCharacter);
  }

  public createInitialState(playerCharacter: CharacterId): CommsState {
    const speaker = getPartnerSpeaker(playerCharacter);
    this.talkAnimTimerMs = 0;
    this.talkRemainingMs = 0;
    this.pingElapsedMs = 0;
    this.nextPingIntervalMs = null;
    this.nextPingId = 1;

    this.state = {
      speaker,
      callout: speaker === "MAYA" ? "EYES ON EASWARAN!" : "ON YOUR LEAD, MAYA!",
      mood: "NEUTRAL",
      talkFrame: 0,
      dpadFlash: null,
      dpadFlashMs: 0,
      staminaPulseMs: 0,
      glitched: false,
    };

    return this.getSnapshot();
  }

  public onPlayerSteering(
    action: "LEFT" | "RIGHT" | "JUMP" | "SLIDE" | "OVERDRIVE",
    playerChar: CharacterId,
  ): void {
    this.state.speaker = getPartnerSpeaker(playerChar);

    let callout: string;
    let mood: CommsMood = "ALERT";
    let dpadFlash: DpadDirection = this.state.dpadFlash;

    switch (action) {
      case "LEFT":
        callout =
          playerChar === "MAYA"
            ? pickCommsLine("ROLE_SWAP", this.nextPingId)
            : pickCommsLine("STEERING", 0);
        dpadFlash = "LEFT";
        this.state.dpadFlash = dpadFlash;
        this.state.dpadFlashMs = DPAD_FLASH_DURATION_MS;
        break;
      case "RIGHT":
        callout = pickCommsLine("STEERING", 1);
        dpadFlash = "RIGHT";
        this.state.dpadFlash = dpadFlash;
        this.state.dpadFlashMs = DPAD_FLASH_DURATION_MS;
        break;
      case "JUMP":
        callout = pickCommsLine("STEERING", 2);
        dpadFlash = "UP";
        this.state.dpadFlash = dpadFlash;
        this.state.dpadFlashMs = DPAD_FLASH_DURATION_MS;
        break;
      case "SLIDE":
        callout = pickCommsLine("STEERING", 3);
        dpadFlash = "DOWN";
        this.state.dpadFlash = dpadFlash;
        this.state.dpadFlashMs = DPAD_FLASH_DURATION_MS;
        break;
      case "OVERDRIVE":
        callout =
          playerChar === "MAYA"
            ? pickCommsLine("ROLE_SWAP", 2)
            : pickCommsLine("OVERDRIVE", this.nextPingId);
        mood = "HYPE";
        this.state.staminaPulseMs = STAMINA_PULSE_DURATION_MS;
        break;
    }

    this.state.callout = callout;
    this.state.mood = mood;
    this.startTalkLoop();
  }

  public triggerNearMiss(streak: number, playerChar: CharacterId): void {
    this.state.speaker = getPartnerSpeaker(playerChar);
    this.state.callout =
      playerChar === "MAYA"
        ? pickCommsLine("ROLE_SWAP", streak)
        : pickCommsLine("NEAR_MISS", streak);
    this.state.mood = "HYPE";
    this.state.staminaPulseMs = STAMINA_PULSE_DURATION_MS;
    this.startTalkLoop();
  }

  public triggerStumble(playerChar: CharacterId, tier: ChaseTier): void {
    this.state.speaker = getPartnerSpeaker(playerChar);
    this.state.callout =
      tier === 3
        ? pickCommsLine("SIGNAL_JAM", this.nextPingId)
        : pickCommsLine("STUMBLE", this.nextPingId);
    this.state.mood = "ALERT";
    this.state.glitched = tier === 3;
    this.startTalkLoop();
  }

  public triggerClashHype(gauge: number, playerChar: CharacterId): void {
    this.state.speaker = getPartnerSpeaker(playerChar);
    this.state.glitched = false;

    if (gauge >= 75) {
      this.state.callout = "FINISH HIM!";
      this.state.mood = "HYPE";
    } else if (gauge >= 45) {
      this.state.callout =
        playerChar === "INBARAJ" ? "FASTER, INBA!" : "FASTER, MAYA!";
      this.state.mood = "HYPE";
    } else {
      this.state.callout = "DON'T LET GO!";
      this.state.mood = "ALERT";
    }

    this.startTalkLoop();
  }

  public maybeSpawnOverwatchPing(
    dtMs: number,
    tier: ChaseTier,
    modifier: RunModifier,
    scrollSpeed: number,
    openLaneHint: LaneIndex,
    requiredAction: "LANE" | "JUMP" | "SLIDE",
    prngNext: number,
  ): OverwatchPing | null {
    const u = Math.max(0, Math.min(1, prngNext));
    const windowMs = TIER_SPAWN_WINDOW_MS[tier];

    if (this.nextPingIntervalMs === null) {
      this.nextPingIntervalMs =
        windowMs.min + u * (windowMs.max - windowMs.min);
    }

    // Tighten ceiling if chase escalated to a higher tier mid-cooldown.
    const effectiveIntervalMs = Math.min(this.nextPingIntervalMs, windowMs.max);
    this.pingElapsedMs += Math.max(0, dtMs);

    if (this.pingElapsedMs < effectiveIntervalMs) {
      return null;
    }

    this.pingElapsedMs = 0;
    this.nextPingIntervalMs = windowMs.min + u * (windowMs.max - windowMs.min);

    const z = scrollSpeed * INTEL_LEAD_SEC_BY_TIER[tier] + 4;
    const glitched = tier === 3 || modifier === "COMMS_STATIC";
    const calloutText = formatPingCallout(openLaneHint, requiredAction);

    this.state.callout = calloutText;
    this.state.mood = "ALERT";
    this.state.glitched = glitched;
    this.startTalkLoop();

    return {
      id: this.nextPingId++,
      targetLane: openLaneHint,
      requiredAction,
      z,
      calloutText,
      resolved: false,
      glitched,
    };
  }

  public resolvePingIfMatched(
    ping: OverwatchPing,
    player: PlayerState,
    syncStreak: number,
    tier: ChaseTier,
    modifier: RunModifier,
  ): {
    matched: boolean;
    gapClosureM: number;
    staminaDelta: number;
    points: number;
    nextStreak: number;
  } {
    const inWindow =
      ping.z <= 3.2 &&
      ping.z >= 0.8 &&
      !ping.resolved &&
      player.lane === ping.targetLane;

    if (!inWindow) {
      return {
        matched: false,
        gapClosureM: 0,
        staminaDelta: 0,
        points: 0,
        nextStreak: syncStreak,
      };
    }

    const actionSatisfied =
      ping.requiredAction === "LANE" ||
      (ping.requiredAction === "JUMP" && player.y > 0.25) ||
      (ping.requiredAction === "SLIDE" && player.slideTimerMs > 0);

    if (!actionSatisfied) {
      return {
        matched: false,
        gapClosureM: 0,
        staminaDelta: 0,
        points: 0,
        nextStreak: syncStreak,
      };
    }

    ping.resolved = true;

    const gapClosureM =
      modifier === "COMMS_STATIC" ? 10.0 : SYNC_CLOSURE_BY_TIER[tier];
    const staminaDelta = 1.0;
    const nextStreak = Math.min(5, syncStreak + 1);
    const points = 500 * nextStreak;

    this.state.callout = `SYNC x${nextStreak}! CLOSING IN!`;
    this.state.mood = "HYPE";
    this.state.staminaPulseMs = STAMINA_PULSE_DURATION_MS;
    this.startTalkLoop();

    return {
      matched: true,
      gapClosureM,
      staminaDelta,
      points,
      nextStreak,
    };
  }

  public step(dtMs: number): void {
    if (dtMs <= 0) return;

    if (this.state.dpadFlashMs > 0) {
      this.state.dpadFlashMs = Math.max(0, this.state.dpadFlashMs - dtMs);
      if (this.state.dpadFlashMs === 0) {
        this.state.dpadFlash = null;
      }
    }

    if (this.state.staminaPulseMs > 0) {
      this.state.staminaPulseMs = Math.max(0, this.state.staminaPulseMs - dtMs);
    }

    if (this.talkRemainingMs > 0) {
      this.talkRemainingMs = Math.max(0, this.talkRemainingMs - dtMs);
      if (this.talkRemainingMs === 0) {
        this.talkAnimTimerMs = 0;
        this.state.talkFrame = 0;
      } else {
        this.talkAnimTimerMs += dtMs;
        while (this.talkAnimTimerMs >= TALK_FRAME_STEP_MS) {
          this.talkAnimTimerMs -= TALK_FRAME_STEP_MS;
          this.state.talkFrame = ((this.state.talkFrame + 1) % 3) as 0 | 1 | 2;
        }
      }
    }
  }

  public getSnapshot(): CommsState {
    return { ...this.state };
  }

  private startTalkLoop(): void {
    this.talkRemainingMs = TALK_LOOP_DURATION_MS;
    this.talkAnimTimerMs = 0;
    this.state.talkFrame = 0;
  }
}
