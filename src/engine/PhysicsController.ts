import type { CharacterId, LaneIndex, PlayerState } from "../types/game";

export type PhysicsAction = "LEFT" | "RIGHT" | "JUMP" | "SLIDE" | "OVERDRIVE";

const LANE_SWITCH_DURATION_MS = 110;
const JUMP_APEX_MS = 240;
const JUMP_TOTAL_MS = 520;
const JUMP_APEX_HEIGHT_M = 2.2;
const FAST_FALL_RATE_M_PER_MS = 2.2 / 138; // Guarantees >= 2.2 / 140 m/ms linear drop within 140ms
const SLIDE_DURATION_MS = 550;
const OVERDRIVE_DURATION_MS = 3000;
const OVERDRIVE_STAMINA_COST = 5.0;
const ACTION_BUFFER_MS = 120;
const FAST_FALL_SLIDE_BUFFER_MS = 200;

export function createInitialPlayerState(
  character: CharacterId,
  hearts = 6.0,
  stamina = 0.0,
): PlayerState {
  return {
    character,
    lane: 0,
    laneVisualX: 0,
    laneSwitchTimerMs: 0,
    y: 0,
    jumpTimerMs: 0,
    isFastFalling: false,
    slideTimerMs: 0,
    hearts,
    stamina,
    overdriveTimerMs: 0,
    invulnTimerMs: 0,
    bufferedAction: null,
    bufferTimerMs: 0,
    coyoteTimerMs: 0,
  };
}

export class PhysicsController {
  private laneStartX = 0;
  private laneTargetX = 0;

  /**
   * Executes an input action on the exact tick if legal; otherwise queues a
   * short input buffer so upcoming ground/stamina transitions feel responsive.
   */
  public triggerAction(
    player: PlayerState,
    action: PhysicsAction,
    lanes: readonly [number, number, number],
  ): boolean {
    switch (action) {
      case "LEFT":
      case "RIGHT":
        return this.tryLaneSwitch(player, action === "LEFT" ? -1 : 1, lanes);

      case "JUMP":
        if (this.tryJump(player)) {
          if (player.bufferedAction === "JUMP") {
            player.bufferedAction = null;
            player.bufferTimerMs = 0;
          }
          return true;
        }
        player.bufferedAction = "JUMP";
        player.bufferTimerMs = ACTION_BUFFER_MS;
        return false;

      case "SLIDE":
        if (this.isGrounded(player)) {
          player.slideTimerMs = SLIDE_DURATION_MS;
          if (player.bufferedAction === "SLIDE") {
            player.bufferedAction = null;
            player.bufferTimerMs = 0;
          }
          return true;
        }
        // Airborne: initiate fast-fall slam and buffer slide to chain on touchdown
        player.isFastFalling = true;
        player.bufferedAction = "SLIDE";
        player.bufferTimerMs = FAST_FALL_SLIDE_BUFFER_MS;
        return true;

      case "OVERDRIVE":
        if (this.tryOverdrive(player)) {
          if (player.bufferedAction === "OVERDRIVE") {
            player.bufferedAction = null;
            player.bufferTimerMs = 0;
          }
          return true;
        }
        player.bufferedAction = "OVERDRIVE";
        player.bufferTimerMs = ACTION_BUFFER_MS;
        return false;
    }
  }

  public step(
    player: PlayerState,
    dtMs: number,
    lanes: readonly [number, number, number],
  ): { justLanded: boolean; overdriveEnded: boolean } {
    if (dtMs <= 0) {
      return { justLanded: false, overdriveEnded: false };
    }

    const targetX = lanes[player.lane + 1];
    if (player.laneSwitchTimerMs > 0) {
      player.laneSwitchTimerMs = Math.max(0, player.laneSwitchTimerMs - dtMs);
      const progress = 1 - player.laneSwitchTimerMs / LANE_SWITCH_DURATION_MS;
      const eased = 1 - Math.pow(1 - progress, 3);
      this.laneTargetX = targetX;
      player.laneVisualX =
        this.laneStartX + (this.laneTargetX - this.laneStartX) * eased;
      if (player.laneSwitchTimerMs === 0) {
        player.laneVisualX = this.laneTargetX;
        this.laneStartX = this.laneTargetX;
      }
    } else {
      player.laneVisualX = targetX;
      this.laneStartX = targetX;
      this.laneTargetX = targetX;
    }

    let justLanded = false;
    const wasAirborne = player.y > 0.001 || player.jumpTimerMs > 0;
    if (player.jumpTimerMs > 0 || player.y > 0) {
      if (player.isFastFalling) {
        player.y = Math.max(0, player.y - FAST_FALL_RATE_M_PER_MS * dtMs);
        if (player.y <= 0) {
          player.y = 0;
          player.jumpTimerMs = 0;
          player.isFastFalling = false;
          if (wasAirborne) {
            justLanded = true;
          }
        } else {
          player.jumpTimerMs = Math.min(
            JUMP_TOTAL_MS,
            player.jumpTimerMs + dtMs,
          );
        }
      } else {
        player.jumpTimerMs += dtMs;
        if (player.jumpTimerMs <= JUMP_APEX_MS) {
          const u = player.jumpTimerMs / JUMP_APEX_MS;
          player.y = JUMP_APEX_HEIGHT_M * (1 - (1 - u) * (1 - u));
        } else if (player.jumpTimerMs < JUMP_TOTAL_MS) {
          const u =
            (player.jumpTimerMs - JUMP_APEX_MS) /
            (JUMP_TOTAL_MS - JUMP_APEX_MS);
          player.y = JUMP_APEX_HEIGHT_M * (1 - u * u);
        } else {
          player.jumpTimerMs = 0;
          player.y = 0;
          player.isFastFalling = false;
          if (wasAirborne) {
            justLanded = true;
          }
        }
      }
    }

    if (player.slideTimerMs > 0) {
      player.slideTimerMs = Math.max(0, player.slideTimerMs - dtMs);
    }

    let overdriveEnded = false;
    if (player.overdriveTimerMs > 0) {
      player.overdriveTimerMs = Math.max(0, player.overdriveTimerMs - dtMs);
      if (player.overdriveTimerMs === 0) {
        overdriveEnded = true;
      }
    }

    if (player.invulnTimerMs > 0) {
      player.invulnTimerMs = Math.max(0, player.invulnTimerMs - dtMs);
    }

    if (player.coyoteTimerMs > 0) {
      player.coyoteTimerMs = Math.max(0, player.coyoteTimerMs - dtMs);
    }

    if (player.bufferTimerMs > 0) {
      player.bufferTimerMs = Math.max(0, player.bufferTimerMs - dtMs);
      if (player.bufferTimerMs === 0) {
        player.bufferedAction = null;
      }
    }

    if (player.bufferedAction !== null && player.bufferTimerMs > 0) {
      this.consumeBufferedAction(player, lanes);
    }

    return { justLanded, overdriveEnded };
  }

  private isGrounded(player: PlayerState): boolean {
    return player.y <= 0.001 && player.jumpTimerMs === 0;
  }

  private tryLaneSwitch(
    player: PlayerState,
    delta: -1 | 1,
    lanes: readonly [number, number, number],
  ): boolean {
    const nextLane = Math.max(
      -1,
      Math.min(1, player.lane + delta),
    ) as LaneIndex;
    if (nextLane === player.lane) {
      return false;
    }
    this.laneStartX = player.laneVisualX;
    this.laneTargetX = lanes[nextLane + 1];
    player.lane = nextLane;
    player.laneSwitchTimerMs = LANE_SWITCH_DURATION_MS;
    return true;
  }

  private tryJump(player: PlayerState): boolean {
    if (!this.isGrounded(player) && player.coyoteTimerMs <= 0) {
      return false;
    }
    player.slideTimerMs = 0;
    player.jumpTimerMs = 1;
    player.coyoteTimerMs = 0;
    player.isFastFalling = false;
    return true;
  }

  private tryOverdrive(player: PlayerState): boolean {
    if (
      player.stamina < OVERDRIVE_STAMINA_COST ||
      player.overdriveTimerMs > 0
    ) {
      return false;
    }
    player.overdriveTimerMs = OVERDRIVE_DURATION_MS;
    player.stamina = 0;
    return true;
  }

  private consumeBufferedAction(
    player: PlayerState,
    lanes: readonly [number, number, number],
  ): void {
    const buffered = player.bufferedAction;
    if (buffered === null) {
      return;
    }

    let executed = false;
    switch (buffered) {
      case "LEFT":
        executed = this.tryLaneSwitch(player, -1, lanes);
        break;
      case "RIGHT":
        executed = this.tryLaneSwitch(player, 1, lanes);
        break;
      case "JUMP":
        executed = this.tryJump(player);
        break;
      case "SLIDE":
        if (this.isGrounded(player)) {
          player.slideTimerMs = SLIDE_DURATION_MS;
          executed = true;
        }
        break;
      case "OVERDRIVE":
        executed = this.tryOverdrive(player);
        break;
    }

    if (executed) {
      player.bufferedAction = null;
      player.bufferTimerMs = 0;
    }
  }
}
