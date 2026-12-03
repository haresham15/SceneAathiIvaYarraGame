import type {
  ObstacleEntity,
  OrientationMode,
  PerspectiveConfig,
  PlayerState,
} from "../types/game";
import { projectCurveOffset } from "./CurveMath";

export const LANDSCAPE_PERSPECTIVE: PerspectiveConfig = {
  orientation: "LANDSCAPE",
  width: 480,
  height: 270,
  vpX: 266,
  horizonY: 64,
  focalLength: 174,
  camX: 0.95,
  camY: 5.1,
  zOffset: 3.6,
  lanes: [-2.75, 0.0, 2.75],
  roadHalfWidth: 4.35,
  wallOffsetX: 5.5,
};

export const PORTRAIT_PERSPECTIVE: PerspectiveConfig = {
  orientation: "PORTRAIT",
  width: 270,
  height: 480,
  vpX: 148,
  horizonY: 112,
  focalLength: 156,
  camX: 0.58,
  camY: 6.4,
  zOffset: 3.4,
  lanes: [-2.25, 0.0, 2.25],
  roadHalfWidth: 3.65,
  wallOffsetX: 4.55,
};

export function getPerspectiveConfig(
  orientation: OrientationMode,
  viewportWidth?: number,
  viewportHeight?: number,
): PerspectiveConfig {
  const base =
    orientation === "LANDSCAPE" ? LANDSCAPE_PERSPECTIVE : PORTRAIT_PERSPECTIVE;

  if (
    !viewportWidth ||
    !viewportHeight ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return base;
  }

  const aspect = viewportWidth / viewportHeight;
  if (orientation === "LANDSCAPE") {
    const height = 360;
    const width = Math.max(480, Math.round(height * aspect));
    const scaleY = height / 270;
    return {
      ...base,
      width,
      height,
      vpX: Math.round(width * (266 / 480)),
      horizonY: Math.round(height * (74 / 270)),
      focalLength: Math.round(174 * scaleY * 0.94),
      camY: 5.55,
      zOffset: 3.9,
    };
  }

  const width = 320;
  const height = Math.max(480, Math.round(width / aspect));
  const scaleX = width / 270;
  return {
    ...base,
    width,
    height,
    vpX: Math.round(width * (148 / 270)),
    horizonY: Math.round(height * (124 / 480)),
    focalLength: Math.round(156 * scaleX * 0.94),
    camY: 6.8,
    zOffset: 3.6,
  };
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
  curveFactor = 0,
  hillFactor = 0,
  focalScale = 1,
): ProjectedPoint {
  const depth = Math.max(0.1, z + cfg.zOffset);
  const scale = (cfg.focalLength * focalScale) / depth;
  out.screenX = cfg.vpX + (worldX - cfg.camX) * scale;
  out.screenY = cfg.horizonY + (cfg.camY - worldY) * scale;
  if (curveFactor !== 0 || hillFactor !== 0) {
    const off = projectCurveOffset(
      z,
      curveFactor,
      hillFactor,
      cfg.width,
      cfg.height,
    );
    out.screenX += off.dx;
    out.screenY += off.dy;
  }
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
