import type {
  ObstacleEntity,
  OrientationMode,
  PerspectiveConfig,
  PlayerState,
} from "../types/game";

export const LANDSCAPE_PERSPECTIVE: PerspectiveConfig = {
  orientation: "LANDSCAPE",
  width: 480,
  height: 270,
  vpX: 368,
  horizonY: 66,
  focalLength: 176,
  camX: 4.9,
  camY: 4.6,
  zOffset: 3.2,
  lanes: [-2.2, 0.0, 2.2],
  roadHalfWidth: 3.6,
  wallOffsetX: 4.5,
};

export const PORTRAIT_PERSPECTIVE: PerspectiveConfig = {
  orientation: "PORTRAIT",
  width: 270,
  height: 480,
  vpX: 202,
  horizonY: 112,
  focalLength: 154,
  camX: 2.3,
  camY: 5.2,
  zOffset: 3.2,
  lanes: [-1.8, 0.0, 1.8],
  roadHalfWidth: 3.0,
  wallOffsetX: 3.7,
};

export function getPerspectiveConfig(
  orientation: OrientationMode,
): PerspectiveConfig {
  return orientation === "LANDSCAPE"
    ? LANDSCAPE_PERSPECTIVE
    : PORTRAIT_PERSPECTIVE;
}

export interface ProjectedPoint {
  screenX: number;
  screenY: number;
  scale: number;
}

/**
 * Projects a 3D world coordinate into an elevated 3/4 isometric-perspective
 * 2D screen coordinate, mutating `out` in place with zero allocations.
 */
export function projectPoint(
  worldX: number,
  worldY: number,
  z: number,
  cfg: PerspectiveConfig,
  out: ProjectedPoint,
): ProjectedPoint {
  const depth = Math.max(0.1, z + cfg.zOffset);
  const scale = cfg.focalLength / depth;
  out.screenX = cfg.vpX + (worldX - cfg.camX) * scale;
  out.screenY = cfg.horizonY + (cfg.camY - worldY) * scale;
  out.scale = scale;
  return out;
}

export function computeEaswaranZ(distanceRemainingM: number): number {
  return Math.min(42, Math.max(3.5, distanceRemainingM * 0.28));
}

export type CollisionOutcome =
  "NONE" | "DIRECT_HIT" | "GLANCING_GRAZE" | "OVERDRIVE_SMASH";

export function evaluateObstacleCollision(
  player: PlayerState,
  obs: ObstacleEntity,
): CollisionOutcome {
  if (obs.z < 1.1 || obs.z > 3.1 || obs.smashed || obs.hitPlayer) {
    return "NONE";
  }

  let heightOverlaps: boolean;
  switch (obs.height) {
    case "LOW":
      heightOverlaps = player.y < 1.05;
      break;
    case "HIGH":
      heightOverlaps = player.slideTimerMs <= 0 && player.y < 2.0;
      break;
    case "FULL":
      heightOverlaps = true;
      break;
  }

  if (!heightOverlaps) {
    return "NONE";
  }

  const dx = Math.abs(player.laneVisualX - obs.worldX);

  if (dx < 0.72) {
    if (player.overdriveTimerMs > 0) {
      return "OVERDRIVE_SMASH";
    }
    if (player.invulnTimerMs <= 0) {
      return "DIRECT_HIT";
    }
    return "NONE";
  }

  if (dx >= 0.72 && dx < 1.12 && player.laneSwitchTimerMs > 0) {
    if (player.overdriveTimerMs > 0) {
      return "OVERDRIVE_SMASH";
    }
    if (player.invulnTimerMs <= 0) {
      return "GLANCING_GRAZE";
    }
  }

  return "NONE";
}
