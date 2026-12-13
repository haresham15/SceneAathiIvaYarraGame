import {
  drawCurbBystanders,
  drawElectronicsStatic,
  drawMarigoldToran,
  drawMonsoonRainAndPuddles,
  drawOverheadPowerLines,
} from "../art/AnimatedProps";
import type { GameAssetAtlas } from "../art/AtlasBaker";
import { drawSecondaryMotionAndRim } from "../art/HighResMatrices";
import { PALETTE } from "../art/Palette";
import { STOREFRONT_HEIGHT, STOREFRONT_WIDTH } from "../art/StorefrontPainter";
import type {
  AathiramState,
  ClashState,
  CoinEntity,
  GamePhase,
  ObstacleEntity,
  OverwatchPing,
  PerspectiveConfig,
  PlayerState,
  RunModifier,
  ShopfrontKind,
  ShopfrontSlot,
} from "../types/game";
import type { WaveAtmosphere } from "../types/v2";
import { getWaveAtmosphere } from "../types/v2";
import { REF05_STREET_ORDER, type BonusStageState } from "./BonusStage2D";
import type { ClashCounterState } from "./ClashCounter";
import type { DoubleSyncChain } from "./DoubleSyncChain";
import type { JuiceState } from "./JuiceKinematics";
import {
  computeEaswaranZ,
  projectPoint,
  type ProjectedPoint,
} from "./PerspectiveMath";
import { PostFXPipeline } from "./PostFXPipeline";

export interface RenderableWorld {
  phase: GamePhase;
  player: PlayerState;
  distanceRemainingM: number;
  scrollDistanceM: number;
  scrollSpeed: number;
  modifier: RunModifier;
  obstacles: readonly ObstacleEntity[];
  coins: readonly CoinEntity[];
  shopfronts: readonly ShopfrontSlot[];
  activePings: readonly OverwatchPing[];
  aathiram: AathiramState | null;
  clash: ClashState | null;
  clashWinnerIsPlayer: boolean;
  rgbSliceMs: number;
  negativeFlashMs: number;
  shakeTrauma: number;
  shakeTimeSec: number;
  beatPhase: number;
  crtEnabled: boolean;
  beatVisualizerEnabled: boolean;
  reducedMotion: boolean;
  reducedFlash?: boolean;
  animTimeMs: number;
  curveFactor?: number;
  hillFactor?: number;
  waveAtmosphere?: WaveAtmosphere;
  juice?: JuiceState;
  nearMissPopup?: { label: string; ttlMs: number } | null;
  doubleSync?: DoubleSyncChain | null;
  clashCounter?: ClashCounterState | null;
  bonus2D?: BonusStageState | null;
  ghost?: { laneVisualX: number; y: number } | null;
  beatPulseIntensity?: number;
  /** True while the R3F overlay is drawing the player and Easwaran. */
  use3DCharacters?: boolean;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
  size: number;
  color: string;
}

interface DepthDrawItem {
  z: number;
  kind: "SHOP_L" | "SHOP_R" | "OBS" | "COIN" | "EASWARAN" | "PLAYER";
  index: number;
}

const MAX_PARTICLES = 128;
const MAX_DEPTH_ITEMS = 128;
const MAX_BEAMS = 24;

const ARENA_FACADE_ORDER: readonly ShopfrontKind[] = [
  "ELECTRONICS_REPAIR",
  "SWEET_SHOP",
  "TEXTILE_SHOP",
  "HARDWARE_STORE",
  "TEA_STALL",
  "PROVISION_STORE",
  "SHUTTERED_TERRACOTTA",
];

export class GameRenderer {
  private readonly particles: ParticleSlot[];
  private particleCursor = 0;

  private readonly depthQueue: DepthDrawItem[];
  private depthCount = 0;

  private readonly scratchProj: ProjectedPoint = {
    screenX: 0,
    screenY: 0,
    scale: 1,
  };
  private readonly scratchProjB: ProjectedPoint = {
    screenX: 0,
    screenY: 0,
    scale: 1,
  };
  private readonly scratchProjC: ProjectedPoint = {
    screenX: 0,
    screenY: 0,
    scale: 1,
  };
  private readonly scratchProjD: ProjectedPoint = {
    screenX: 0,
    screenY: 0,
    scale: 1,
  };
  private readonly beamAngles: Float32Array;
  private readonly glitchBandOffsets: Int8Array;

  private cachedSkyKey = "";
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedHaloKey = "";
  private cachedHaloGrad: CanvasGradient | null = null;
  private cachedCrtPattern: CanvasPattern | null = null;
  private postFX = new PostFXPipeline();
  private sourceCanvas: HTMLCanvasElement | null = null;
  private sourceCtx: CanvasRenderingContext2D | null = null;

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      lifeMs: 0,
      maxLifeMs: 1,
      size: 2,
      color: PALETTE.ACID_YELLOW,
    }));

    this.depthQueue = Array.from({ length: MAX_DEPTH_ITEMS }, () => ({
      z: 0,
      kind: "OBS",
      index: 0,
    }));

    this.beamAngles = new Float32Array(MAX_BEAMS);
    for (let i = 0; i < MAX_BEAMS; i++) {
      this.beamAngles[i] = (i / MAX_BEAMS) * Math.PI * 2;
    }

    this.glitchBandOffsets = new Int8Array([-8, 10, -6, 12, -10, 7]);
  }

  public spawnBurst(
    screenX: number,
    screenY: number,
    color: string,
    count = 8,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.35;
      const speed = 35 + ((i * 23) % 75);
      slot.active = true;
      slot.x = screenX;
      slot.y = screenY;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = Math.sin(angle) * speed - 18;
      slot.lifeMs = 0;
      slot.maxLifeMs = 240 + ((i * 37) % 140);
      slot.size = i % 3 === 0 ? 3 : 2;
      slot.color = color;
    }
  }

  public stepParticles(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.lifeMs += dtMs;
      if (p.lifeMs >= p.maxLifeMs) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 120 * dtSec;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    world: RenderableWorld,
    cfg: PerspectiveConfig,
    scale = 1,
  ): void {
    // Layout stays in CSS pixels (cfg.width x cfg.height); the backing stores
    // are `scale` times larger so sprites and text are drawn at device
    // resolution instead of being upscaled.
    const w = cfg.width;
    const h = cfg.height;
    const bw = Math.round(w * scale);
    const bh = Math.round(h * scale);

    let drawCtx = ctx;
    const canUsePostFX =
      this.postFX.isAvailable() && typeof document !== "undefined";
    if (canUsePostFX) {
      if (!this.sourceCanvas) {
        this.sourceCanvas = document.createElement("canvas");
        this.sourceCanvas.width = bw;
        this.sourceCanvas.height = bh;
        this.sourceCtx = this.sourceCanvas.getContext("2d");
      }
      if (this.sourceCanvas && this.sourceCtx) {
        if (this.sourceCanvas.width !== bw || this.sourceCanvas.height !== bh) {
          this.sourceCanvas.width = bw;
          this.sourceCanvas.height = bh;
        }
        drawCtx = this.sourceCtx;
      }
    }

    drawCtx.imageSmoothingEnabled = false;
    drawCtx.save();
    drawCtx.setTransform(scale, 0, 0, scale, 0, 0);

    // Trauma-based camera micro-shake + vertical slam thump + dynamic banking roll
    if (!world.reducedMotion && world.shakeTrauma > 0.001) {
      const shake = world.shakeTrauma * world.shakeTrauma;
      const t = world.shakeTimeSec * 30;
      const ox = Math.round(
        6 * shake * (0.6 * Math.sin(t * 1.7) + 0.4 * Math.sin(t * 2.3)),
      );
      const oy = Math.round(
        4 * shake * (0.6 * Math.sin(t * 1.3) + 0.4 * Math.sin(t * 2.9)),
      );
      drawCtx.translate(ox, oy);
    }
    if (!world.reducedMotion && world.juice) {
      if (world.juice.cameraThumpPx > 0.05) {
        drawCtx.translate(0, Math.round(world.juice.cameraThumpPx));
      }
      if (
        Math.abs(world.juice.cameraRollDeg) > 0.05 &&
        world.phase === "CHASE_3D"
      ) {
        drawCtx.translate(w / 2, h / 2);
        drawCtx.rotate((world.juice.cameraRollDeg * Math.PI) / 180);
        drawCtx.translate(-w / 2, -h / 2);
      }
    }

    if (world.phase === "BONUS_2D" && world.bonus2D) {
      this.renderBonus2DArena(drawCtx, atlas, world, w, h);
    } else if (world.phase === "AATHIRAM_CLIMAX" && world.aathiram) {
      this.renderAathiramClimax(drawCtx, atlas, world, w, h);
    } else if (
      world.phase === "CLASH_2D" ||
      world.phase === "WAVE_CHECKPOINT" ||
      world.phase === "MISSION_COMPLETED" ||
      (world.phase === "PAUSED" && world.clash !== null)
    ) {
      this.renderClash2DArena(drawCtx, atlas, world, w, h);
    } else {
      this.renderChase3D(drawCtx, atlas, world, cfg);
    }

    this.renderParticles(drawCtx);

    if (world.beatVisualizerEnabled) {
      this.renderBeatVisualizer(drawCtx, w, h, world.beatPhase);
    }

    // Horizontal RGB Chromatic Glitch Slice (60-100ms, 4-12px scan band shifts)
    if (!world.reducedMotion && !world.reducedFlash && world.rgbSliceMs > 0) {
      this.renderRgbGlitchBands(drawCtx, w, h, world.animTimeMs);
    }

    // Full-screen Cyan-White Negative Glitch Flash (50ms) or Reduced-Flash pulse
    if (!world.reducedMotion && world.negativeFlashMs > 0) {
      if (world.reducedFlash) {
        this.renderReducedFlashPulse(drawCtx, w, h);
      } else {
        this.renderNegativeGlitchFlash(drawCtx, atlas, w, h);
      }
    }

    // Optional CRT TV Hardware Shader (18% opacity scanlines + curvature bezel)
    if (world.crtEnabled && !canUsePostFX) {
      drawCtx.save();
      if (!this.cachedCrtPattern) {
        this.cachedCrtPattern = drawCtx.createPattern(
          atlas.comics.crtScanlines,
          "repeat",
        );
      }
      // Tile at native size so scanline pitch is identical in every orientation.
      if (this.cachedCrtPattern) {
        drawCtx.fillStyle = this.cachedCrtPattern;
        drawCtx.fillRect(0, 0, w, h);
      } else {
        drawCtx.drawImage(atlas.comics.crtScanlines, 0, 0, w, h);
      }
      drawCtx.restore();
    }

    drawCtx.restore();

    if (canUsePostFX && this.sourceCanvas) {
      const atmos = world.waveAtmosphere ?? getWaveAtmosphere(1);
      const overdriveBoost = world.player.overdriveTimerMs > 0 ? 1.4 : 1.0;
      const isVictory =
        world.phase === "MISSION_COMPLETED" ||
        Boolean(world.bonus2D?.completed);
      this.postFX.updateConfig(
        {
          bloomEnabled: true,
          crtEnabled: world.crtEnabled,
          reducedFlash: Boolean(world.reducedFlash),
          chromaticImpulse: Math.min(
            1,
            (world.rgbSliceMs > 0 ? 0.85 : 0) +
              (world.player.overdriveTimerMs > 0 ? 0.35 : 0),
          ),
          glitchSliceIntensity: world.rgbSliceMs > 0 ? 0.8 : 0,
          violetFreezeMix: isVictory ? 1.0 : 0.0,
        },
        atmos.bloomIntensity * overdriveBoost,
      );
      const rendered = this.postFX.render(
        this.sourceCanvas,
        ctx,
        world.animTimeMs / 1000,
        scale,
      );
      if (!rendered) {
        ctx.drawImage(this.sourceCanvas, 0, 0);
      }
    }
  }

  /** Feed real frame-to-frame time so post-FX can shed bloom on slow devices. */
  public recordFrameDelta(dtMs: number): void {
    this.postFX.recordFrameTime(dtMs);
  }

  private renderChase3D(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    world: RenderableWorld,
    cfg: PerspectiveConfig,
  ): void {
    const w = cfg.width;
    const h = cfg.height;
    const isNightNeon = world.modifier === "NIGHT_NEON";
    const atmos = world.waveAtmosphere ?? getWaveAtmosphere(1);
    const curveF = world.curveFactor ?? 0;
    const hillF = world.hillFactor ?? 0;
    const focalScale = world.player.overdriveTimerMs > 0 ? 0.88 : 1.0;
    const proj = (
      wx: number,
      wy: number,
      z: number,
      out: ProjectedPoint,
    ): ProjectedPoint =>
      projectPoint(wx, wy, z, cfg, out, curveF, hillF, focalScale);

    // 1. Synthwave / Wave Atmosphere Sky (cached per viewport/theme)
    const skyKey = `${w}x${cfg.horizonY}:${atmos.theme}:${isNightNeon ? 1 : 0}`;
    if (!this.cachedSkyGrad || this.cachedSkyKey !== skyKey) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, cfg.horizonY);
      skyGrad.addColorStop(0, isNightNeon ? "#1A0430" : atmos.skyTopHex);
      skyGrad.addColorStop(
        0.55,
        isNightNeon ? PALETTE.DEEP_PURPLE : PALETTE.SYNTH_PURPLE,
      );
      skyGrad.addColorStop(1, atmos.skyHorizonHex);
      this.cachedSkyGrad = skyGrad;
      this.cachedSkyKey = skyKey;
    }
    ctx.fillStyle = this.cachedSkyGrad;
    ctx.fillRect(0, 0, w, cfg.horizonY + 2);

    // 1b. Madurai Horizon Skyline Panorama matched to active wave theme
    const horizonSet =
      atmos.theme === "MONSOON_DUSK"
        ? atlas.parallaxLayers.horizonMonsoon
        : atmos.theme === "MIDNIGHT_NEON"
          ? atlas.parallaxLayers.horizonMidnight
          : atlas.parallaxLayers.horizonSunset;
    const horizonImg = horizonSet?.scene;
    if (horizonImg && horizonImg.complete && horizonImg.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      const panX = Math.round(-curveF * 18);
      const imgH = Math.max(48, Math.round(cfg.horizonY * 0.96));
      ctx.drawImage(horizonImg, panX - 18, cfg.horizonY - imgH, w + 36, imgH);
      ctx.restore();
    }

    // 2. Glowing Magenta Halftone Horizon Lights (pulses to BeatClock BPM) + Two-Tier City Skyline
    if (atlas.comics.benDayMagenta) {
      ctx.save();
      const beatBoost = (world.beatPulseIntensity ?? 0) * 0.16;
      ctx.globalAlpha = Math.min(0.8, (isNightNeon ? 0.52 : 0.38) + beatBoost);
      ctx.fillStyle = atlas.comics.benDayMagenta;
      ctx.fillRect(0, Math.max(0, cfg.horizonY - 58), w, 58);
      ctx.restore();
    }

    // Glowing radial horizon halo behind vanishing point (cached per viewport)
    const haloRadius = Math.round(w * 0.28);
    const haloKey = `${cfg.vpX}x${cfg.horizonY}:${haloRadius}`;
    if (!this.cachedHaloGrad || this.cachedHaloKey !== haloKey) {
      const haloGrad = ctx.createRadialGradient(
        cfg.vpX,
        cfg.horizonY - 8,
        4,
        cfg.vpX,
        cfg.horizonY - 8,
        haloRadius,
      );
      haloGrad.addColorStop(0, "rgba(255, 46, 126, 0.88)");
      haloGrad.addColorStop(0.55, "rgba(255, 0, 170, 0.38)");
      haloGrad.addColorStop(1, "rgba(42, 8, 69, 0)");
      this.cachedHaloGrad = haloGrad;
      this.cachedHaloKey = haloKey;
    }
    ctx.fillStyle = this.cachedHaloGrad;
    ctx.fillRect(cfg.vpX - haloRadius, 0, haloRadius * 2, cfg.horizonY + 8);

    // Distant skyscraper layer with lit pixel windows and antennas
    const towerCount = Math.ceil(w / 32) + 4;
    for (let i = -towerCount; i <= towerCount; i++) {
      if (i === 0) continue;
      const hash = Math.abs(i * 37 + 13);
      const bx = Math.round(cfg.vpX + i * 24 - 11);
      const bw = 20 + (hash % 12);
      const bh = 18 + (hash % 36);
      const by = cfg.horizonY - bh;

      ctx.fillStyle = "#1D0733";
      ctx.fillRect(bx, by, bw, bh + 2);

      // Rooftop antenna or water tank
      if (hash % 3 === 0) {
        ctx.fillStyle = "#331257";
        ctx.fillRect(bx + 4, by - 4, Math.max(5, Math.floor(bw * 0.4)), 4);
        ctx.fillStyle = PALETTE.HOT_MAGENTA;
        ctx.fillRect(bx + Math.floor(bw * 0.5), by - 8, 1, 8);
      }

      // Warm & cyan lit apartment windows
      const cols = Math.max(1, Math.floor((bw - 4) / 5));
      const rows = Math.max(1, Math.floor((bh - 4) / 6));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((hash + r * 7 + c * 11) % 5 > 1) continue;
          ctx.fillStyle =
            (r + c + hash) % 3 === 0
              ? PALETTE.ELECTRIC_CYAN_DIM
              : PALETTE.BAZAAR_MARIGOLD;
          ctx.fillRect(bx + 3 + c * 5, by + 3 + r * 6, 2, 3);
        }
      }
    }

    // Mid-horizon lower bazaar blocks + glowing rooftop neon strips
    const midCount = Math.ceil(w / 28) + 3;
    for (let i = -midCount; i <= midCount; i++) {
      if (i === 0) continue;
      const hash = Math.abs(i * 29 + 5);
      const bx = Math.round(cfg.vpX + i * 22 - 10);
      const bw = 18 + (hash % 10);
      const bh = 8 + (hash % 14);
      const by = cfg.horizonY - bh;
      ctx.fillStyle = PALETTE.DARK_PURPLE;
      ctx.fillRect(bx, by, bw, bh + 2);
      if (hash % 2 === 0) {
        ctx.fillStyle =
          hash % 4 === 0 ? PALETTE.ELECTRIC_CYAN : PALETTE.ARCADE_PINK;
        ctx.fillRect(bx + 1, by, bw - 2, 1);
      }
    }

    // 3. Edge-to-Edge Outer City Ground & Raised Sidewalk Terraces (No Empty Void)
    ctx.fillStyle = "#1F0B36";
    ctx.fillRect(0, cfg.horizonY, w, h - cfg.horizonY);

    const outerCityExtent = 26.0;
    const outerSideFarLx = projectPoint(
      -outerCityExtent,
      0.22,
      120,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideFarLy = projectPoint(
      -cfg.wallOffsetX,
      0.22,
      120,
      cfg,
      this.scratchProj,
    ).screenY;
    const sideNearLy = projectPoint(
      -cfg.wallOffsetX,
      0.22,
      -1.2,
      cfg,
      this.scratchProj,
    ).screenY;
    const outerSideNearLx = projectPoint(
      -outerCityExtent,
      0.22,
      -1.2,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideFarLx = projectPoint(
      -cfg.wallOffsetX,
      0.22,
      120,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideNearLx = projectPoint(
      -cfg.wallOffsetX,
      0.22,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;

    // Continuous outer left urban courtyard / back-street surface to screen edge
    ctx.fillStyle = "#2A1142";
    ctx.beginPath();
    ctx.moveTo(outerSideFarLx, sideFarLy);
    ctx.lineTo(sideFarLx, sideFarLy);
    ctx.lineTo(sideNearLx, sideNearLy);
    ctx.lineTo(outerSideNearLx, sideNearLy);
    ctx.closePath();
    ctx.fill();

    // Continuous outer right urban courtyard / back-street surface to screen edge
    const sideFarRx = projectPoint(
      cfg.wallOffsetX,
      0.22,
      120,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideNearRx = projectPoint(
      cfg.wallOffsetX,
      0.22,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;
    const outerSideFarRx = projectPoint(
      outerCityExtent,
      0.22,
      120,
      cfg,
      this.scratchProj,
    ).screenX;
    const outerSideNearRx = projectPoint(
      outerCityExtent,
      0.22,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;

    ctx.fillStyle = "#240D3B";
    ctx.beginPath();
    ctx.moveTo(sideFarRx, sideFarLy);
    ctx.lineTo(outerSideFarRx, sideFarLy);
    ctx.lineTo(outerSideNearRx, sideNearLy);
    ctx.lineTo(sideNearRx, sideNearLy);
    ctx.closePath();
    ctx.fill();

    // Cross-alley paver lines extending through outer terraces so ground feels cohesive
    const alleyPhase = world.scrollDistanceM % 12;
    ctx.strokeStyle = "#3A1A5E";
    ctx.lineWidth = 1;
    for (let s = 0; s < 10; s++) {
      const sz = 1 + s * 12 - alleyPhase;
      if (sz < 0.4 || sz > 95) continue;
      const pAL = projectPoint(
        -outerCityExtent,
        0.22,
        sz,
        cfg,
        this.scratchProj,
      );
      const pAR = projectPoint(
        -cfg.wallOffsetX,
        0.22,
        sz,
        cfg,
        this.scratchProjB,
      );
      ctx.beginPath();
      ctx.moveTo(pAL.screenX, pAL.screenY);
      ctx.lineTo(pAR.screenX, pAR.screenY);
      ctx.stroke();

      const pBL = projectPoint(
        cfg.wallOffsetX,
        0.22,
        sz,
        cfg,
        this.scratchProj,
      );
      const pBR = projectPoint(
        outerCityExtent,
        0.22,
        sz,
        cfg,
        this.scratchProjB,
      );
      ctx.beginPath();
      ctx.moveTo(pBL.screenX, pBL.screenY);
      ctx.lineTo(pBR.screenX, pBR.screenY);
      ctx.stroke();
    }

    const farLx = projectPoint(
      -cfg.roadHalfWidth,
      0,
      120,
      cfg,
      this.scratchProj,
    ).screenX;
    const farLy = this.scratchProj.screenY;
    const farRx = projectPoint(
      cfg.roadHalfWidth,
      0,
      120,
      cfg,
      this.scratchProjB,
    ).screenX;
    const nearLx = projectPoint(
      -cfg.roadHalfWidth,
      0,
      -1.2,
      cfg,
      this.scratchProj,
    ).screenX;
    const nearLy = this.scratchProj.screenY;
    const nearRx = projectPoint(
      cfg.roadHalfWidth,
      0,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;

    // Raised bazaar sidewalks (left terracotta dusk, right deep neon plum)
    const sideCurbFarLx = projectPoint(
      -cfg.roadHalfWidth,
      0.22,
      120,
      cfg,
      this.scratchProjB,
    ).screenX;
    const sideCurbNearLx = projectPoint(
      -cfg.roadHalfWidth,
      0.22,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;

    ctx.fillStyle = "#481C58";
    ctx.beginPath();
    ctx.moveTo(sideFarLx, sideFarLy);
    ctx.lineTo(sideCurbFarLx, sideFarLy);
    ctx.lineTo(sideCurbNearLx, sideNearLy);
    ctx.lineTo(sideNearLx, sideNearLy);
    ctx.closePath();
    ctx.fill();

    // Left curb riser face (top-down 3D depth)
    ctx.fillStyle = PALETTE.BAZAAR_TERRACOTTA_DARK;
    ctx.beginPath();
    ctx.moveTo(sideCurbFarLx, sideFarLy);
    ctx.lineTo(farLx, farLy);
    ctx.lineTo(nearLx, nearLy);
    ctx.lineTo(sideCurbNearLx, sideNearLy);
    ctx.closePath();
    ctx.fill();

    const sideCurbFarRx = projectPoint(
      cfg.roadHalfWidth,
      0.22,
      120,
      cfg,
      this.scratchProjB,
    ).screenX;
    const sideCurbNearRx = projectPoint(
      cfg.roadHalfWidth,
      0.22,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;

    ctx.fillStyle = "#3D1857";
    ctx.beginPath();
    ctx.moveTo(sideCurbFarRx, sideFarLy);
    ctx.lineTo(sideFarRx, sideFarLy);
    ctx.lineTo(sideNearRx, sideNearLy);
    ctx.lineTo(sideCurbNearRx, sideNearLy);
    ctx.closePath();
    ctx.fill();

    // Right curb riser face
    ctx.fillStyle = PALETTE.BAZAAR_BLUE_BRICK_DARK;
    ctx.beginPath();
    ctx.moveTo(farRx, farLy);
    ctx.lineTo(sideCurbFarRx, sideFarLy);
    ctx.lineTo(sideCurbNearRx, sideNearLy);
    ctx.lineTo(nearRx, nearLy);
    ctx.closePath();
    ctx.fill();

    // Road trapezoid
    ctx.fillStyle = "#200D3B";
    ctx.beginPath();
    ctx.moveTo(farLx, farLy);
    ctx.lineTo(farRx, farLy);
    ctx.lineTo(nearRx, nearLy);
    ctx.lineTo(nearLx, nearLy);
    ctx.closePath();
    ctx.fill();

    // Distinct 3-lane track channels for immediate spatial navigation
    const dividerL = (cfg.lanes[0] + cfg.lanes[1]) * 0.5;
    const dividerR = (cfg.lanes[1] + cfg.lanes[2]) * 0.5;
    const channelBounds: readonly [number, number, string][] = [
      [-cfg.roadHalfWidth + 0.16, dividerL - 0.08, "#29144B"],
      [dividerL + 0.08, dividerR - 0.08, "#2E1754"],
      [dividerR + 0.08, cfg.roadHalfWidth - 0.16, "#29144B"],
    ];
    for (let ch = 0; ch < channelBounds.length; ch++) {
      const [cL, cR, cCol] = channelBounds[ch];
      const pFL = projectPoint(cL, 0, 115, cfg, this.scratchProj);
      const pFR = projectPoint(cR, 0, 115, cfg, this.scratchProjB);
      const pNR = projectPoint(cR, 0, -1.0, cfg, this.scratchProjC);
      const pNL = projectPoint(cL, 0, -1.0, cfg, this.scratchProjD);
      ctx.fillStyle = cCol;
      ctx.beginPath();
      ctx.moveTo(pFL.screenX, pFL.screenY);
      ctx.lineTo(pFR.screenX, pFR.screenY);
      ctx.lineTo(pNR.screenX, pNR.screenY);
      ctx.lineTo(pNL.screenX, pNL.screenY);
      ctx.closePath();
      ctx.fill();
    }

    // Active Player Lane Guide Rail directly ahead of hero
    const activeLaneX = cfg.lanes[world.player.lane + 1];
    const railL = activeLaneX - 1.06;
    const railR = activeLaneX + 1.06;
    const rFL = projectPoint(railL, 0.01, 22, cfg, this.scratchProj);
    const rFR = projectPoint(railR, 0.01, 22, cfg, this.scratchProjB);
    const rNR = projectPoint(railR, 0.01, 0.6, cfg, this.scratchProjC);
    const rNL = projectPoint(railL, 0.01, 0.6, cfg, this.scratchProjD);
    ctx.save();
    ctx.fillStyle =
      world.player.overdriveTimerMs > 0
        ? "rgba(255, 238, 0, 0.14)"
        : "rgba(0, 240, 255, 0.11)";
    ctx.beginPath();
    ctx.moveTo(rFL.screenX, rFL.screenY);
    ctx.lineTo(rFR.screenX, rFR.screenY);
    ctx.lineTo(rNR.screenX, rNR.screenY);
    ctx.lineTo(rNL.screenX, rNL.screenY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle =
      world.player.overdriveTimerMs > 0
        ? "rgba(255, 238, 0, 0.42)"
        : "rgba(0, 240, 255, 0.36)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rFL.screenX, rFL.screenY);
    ctx.lineTo(rNL.screenX, rNL.screenY);
    ctx.moveTo(rFR.screenX, rFR.screenY);
    ctx.lineTo(rNR.screenX, rNR.screenY);
    ctx.stroke();
    ctx.restore();

    // Transverse isometric street paver seams + directional lane chevrons
    ctx.strokeStyle = "#3A1C6A";
    ctx.lineWidth = 1;
    const seamPhase = world.scrollDistanceM % 6;
    for (let s = 0; s < 16; s++) {
      const sz = 1 + s * 6 - seamPhase;
      if (sz < 0.3 || sz > 95) continue;
      const pSL = projectPoint(
        -cfg.roadHalfWidth,
        0,
        sz,
        cfg,
        this.scratchProj,
      );
      const pSR = projectPoint(
        cfg.roadHalfWidth,
        0,
        sz,
        cfg,
        this.scratchProjB,
      );
      ctx.beginPath();
      ctx.moveTo(pSL.screenX, pSL.screenY);
      ctx.lineTo(pSR.screenX, pSR.screenY);
      ctx.stroke();
    }

    // Glowing cyan road curbs & high-contrast perspective lane stripes
    ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sideCurbFarLx, sideFarLy);
    ctx.lineTo(sideCurbNearLx, sideNearLy);
    ctx.moveTo(sideCurbFarRx, sideFarLy);
    ctx.lineTo(sideCurbNearRx, sideNearLy);
    ctx.stroke();

    ctx.strokeStyle = "#8C54F5";
    ctx.lineWidth = 1.5;
    const dashPhase = world.scrollDistanceM % 8;
    for (let d = 0; d < 15; d++) {
      const z0 = 2 + d * 8 - dashPhase;
      const z1 = z0 + 4.2;
      if (z1 < 0.4 || z0 > 115) continue;
      const zStart = Math.max(0.4, z0);
      const p0L = projectPoint(dividerL, 0, zStart, cfg, this.scratchProj);
      const p0Lx = p0L.screenX;
      const p0Ly = p0L.screenY;
      const p1L = projectPoint(dividerL, 0, z1, cfg, this.scratchProjB);
      ctx.beginPath();
      ctx.moveTo(p0Lx, p0Ly);
      ctx.lineTo(p1L.screenX, p1L.screenY);
      ctx.stroke();

      const p0R = projectPoint(dividerR, 0, zStart, cfg, this.scratchProj);
      const p0Rx = p0R.screenX;
      const p0Ry = p0R.screenY;
      const p1R = projectPoint(dividerR, 0, z1, cfg, this.scratchProjB);
      ctx.beginPath();
      ctx.moveTo(p0Rx, p0Ry);
      ctx.lineTo(p1R.screenX, p1R.screenY);
      ctx.stroke();
    }

    // Warm sidewalk light spill pools strictly projected onto raised sidewalks
    for (let i = 0; i < world.shopfronts.length; i++) {
      const slot = world.shopfronts[i];
      if (slot.z < -12 || slot.z > 65) continue;
      const zL0 = Math.max(0.4, slot.z + 2.5);
      const zL1 = slot.z + 15.5;
      if (zL1 <= zL0) continue;

      const sLWN = projectPoint(
        -cfg.wallOffsetX + 0.08,
        0.23,
        zL0,
        cfg,
        this.scratchProj,
      );
      const sLCN = projectPoint(
        -cfg.roadHalfWidth + 0.12,
        0.23,
        zL0,
        cfg,
        this.scratchProjB,
      );
      const sLCF = projectPoint(
        -cfg.roadHalfWidth + 0.12,
        0.23,
        zL1,
        cfg,
        this.scratchProjC,
      );
      const sLWF = projectPoint(
        -cfg.wallOffsetX + 0.08,
        0.23,
        zL1,
        cfg,
        this.scratchProjD,
      );
      ctx.fillStyle = "rgba(255, 196, 86, 0.14)";
      ctx.beginPath();
      ctx.moveTo(sLWN.screenX, sLWN.screenY);
      ctx.lineTo(sLCN.screenX, sLCN.screenY);
      ctx.lineTo(sLCF.screenX, sLCF.screenY);
      ctx.lineTo(sLWF.screenX, sLWF.screenY);
      ctx.closePath();
      ctx.fill();

      const sRCN = projectPoint(
        cfg.roadHalfWidth - 0.12,
        0.23,
        zL0,
        cfg,
        this.scratchProj,
      );
      const sRWN = projectPoint(
        cfg.wallOffsetX - 0.08,
        0.23,
        zL0,
        cfg,
        this.scratchProjB,
      );
      const sRWF = projectPoint(
        cfg.wallOffsetX - 0.08,
        0.23,
        zL1,
        cfg,
        this.scratchProjC,
      );
      const sRCF = projectPoint(
        cfg.roadHalfWidth - 0.12,
        0.23,
        zL1,
        cfg,
        this.scratchProjD,
      );
      ctx.fillStyle = "rgba(0, 240, 255, 0.12)";
      ctx.beginPath();
      ctx.moveTo(sRCN.screenX, sRCN.screenY);
      ctx.lineTo(sRWN.screenX, sRWN.screenY);
      ctx.lineTo(sRWF.screenX, sRWF.screenY);
      ctx.lineTo(sRCF.screenX, sRCF.screenY);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Maya Holographic Cyan Lane Pings (colorblind-safe white dashed outline + chevrons)
    const pingPulse =
      0.55 + 0.45 * Math.sin(world.animTimeMs * 0.001 * Math.PI * 16);
    for (let i = 0; i < world.activePings.length; i++) {
      const ping = world.activePings[i];
      if (ping.resolved || ping.z < 1.2 || ping.z > 65) continue;
      const laneX = cfg.lanes[ping.targetLane + 1];
      const glitchOffset =
        ping.glitched && Math.floor(world.animTimeMs / 75) % 3 === 0 ? 5 : 0;
      ctx.save();
      ctx.globalAlpha = pingPulse;
      for (let c = 0; c < 3; c++) {
        const cz = ping.z + c * 3.0;
        const pL = proj(laneX - 0.72, 0.04, cz, this.scratchProj);
        const pTip = proj(laneX, 0.04, cz + 1.8, this.scratchProjB);
        const pR = proj(laneX + 0.72, 0.04, cz, this.scratchProjC);

        // White dashed high-contrast border for colorblind accessibility
        ctx.strokeStyle = PALETTE.PURE_WHITE;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(
          Math.round(pL.screenX + glitchOffset),
          Math.round(pL.screenY),
        );
        ctx.lineTo(
          Math.round(pTip.screenX + glitchOffset),
          Math.round(pTip.screenY),
        );
        ctx.lineTo(
          Math.round(pR.screenX + glitchOffset),
          Math.round(pR.screenY),
        );
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.strokeStyle = ping.glitched
          ? PALETTE.HOT_MAGENTA
          : world.doubleSync?.active
            ? PALETTE.ACID_YELLOW
            : PALETTE.ELECTRIC_CYAN;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Depth-Sorted Painter's Queue (120m down to 0.2m)
    this.depthCount = 0;
    const pushItem = (
      z: number,
      kind: DepthDrawItem["kind"],
      index: number,
    ): void => {
      if (this.depthCount >= MAX_DEPTH_ITEMS) return;
      const item = this.depthQueue[this.depthCount++];
      item.z = z;
      item.kind = kind;
      item.index = index;
    };

    for (let i = 0; i < world.shopfronts.length; i++) {
      const s = world.shopfronts[i];
      if (s.z >= -19.2 && s.z <= 120) {
        const sortZ = Math.max(0.4, s.z);
        pushItem(sortZ, "SHOP_L", i);
        pushItem(sortZ, "SHOP_R", i);
      }
    }
    for (let i = 0; i < world.obstacles.length; i++) {
      const o = world.obstacles[i];
      if (!o.smashed && o.z >= 0.4 && o.z <= 115) {
        pushItem(o.z, "OBS", i);
      }
    }
    for (let i = 0; i < world.coins.length; i++) {
      const c = world.coins[i];
      if (!c.collected && c.z >= 0.4 && c.z <= 110) {
        pushItem(c.z, "COIN", i);
      }
    }

    const easwaranZ = computeEaswaranZ(world.distanceRemainingM);
    pushItem(easwaranZ, "EASWARAN", 0);
    pushItem(2.0, "PLAYER", 0);

    // Insertion sort descending by Z (zero GC allocations)
    for (let i = 1; i < this.depthCount; i++) {
      const curZ = this.depthQueue[i].z;
      const curKind = this.depthQueue[i].kind;
      const curIdx = this.depthQueue[i].index;
      let j = i - 1;
      while (j >= 0 && this.depthQueue[j].z < curZ) {
        this.depthQueue[j + 1].z = this.depthQueue[j].z;
        this.depthQueue[j + 1].kind = this.depthQueue[j].kind;
        this.depthQueue[j + 1].index = this.depthQueue[j].index;
        j--;
      }
      this.depthQueue[j + 1].z = curZ;
      this.depthQueue[j + 1].kind = curKind;
      this.depthQueue[j + 1].index = curIdx;
    }

    // Draw sorted entities back-to-front
    for (let i = 0; i < this.depthCount; i++) {
      const item = this.depthQueue[i];
      switch (item.kind) {
        case "SHOP_L": {
          const slot = world.shopfronts[item.index];
          this.drawIsometricStorefront(
            ctx,
            atlas.storefronts[slot.leftKind],
            slot.leftKind,
            slot.z,
            cfg,
            true,
            false,
            curveF,
            hillF,
            focalScale,
            world.animTimeMs,
          );
          break;
        }
        case "SHOP_R": {
          const slot = world.shopfronts[item.index];
          this.drawIsometricStorefront(
            ctx,
            atlas.storefronts[slot.rightKind],
            slot.rightKind,
            slot.z,
            cfg,
            false,
            slot.rightKind === "HARDWARE_STORE",
            curveF,
            hillF,
            focalScale,
            world.animTimeMs,
          );
          break;
        }
        case "COIN": {
          const coin = world.coins[item.index];
          const coinX = cfg.lanes[coin.lane + 1];
          const groundP = proj(coinX, 0, coin.z, this.scratchProjB);
          const p = proj(coinX, coin.worldY, coin.z, this.scratchProj);
          const frameIdx = Math.floor((world.animTimeMs / 95 + item.index) % 6);
          const sprite = atlas.collectibles.bitcoinFrames[frameIdx];
          const dw = Math.max(4, Math.round((sprite.width * p.scale) / 136));
          const dh = Math.max(4, Math.round((sprite.height * p.scale) / 136));
          // Ground contact shadow on road plane
          ctx.save();
          ctx.globalAlpha = 0.36;
          ctx.fillStyle = PALETTE.INK_BLACK;
          ctx.beginPath();
          ctx.ellipse(
            Math.round(groundP.screenX),
            Math.round(groundP.screenY),
            Math.max(3, Math.round(dw * 0.4)),
            Math.max(1.5, Math.round(dw * 0.14)),
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
          ctx.restore();
          ctx.drawImage(
            sprite,
            Math.round(p.screenX - dw / 2),
            Math.round(p.screenY - dh),
            dw,
            dh,
          );
          break;
        }
        case "OBS": {
          const obs = world.obstacles[item.index];
          this.drawObstacle(
            ctx,
            atlas,
            obs,
            cfg,
            world.animTimeMs,
            curveF,
            hillF,
            focalScale,
          );
          break;
        }
        case "EASWARAN": {
          const weaveX =
            Math.sin(world.animTimeMs * 0.0028) * (cfg.lanes[2] * 0.65);
          const p = proj(weaveX, 0, easwaranZ, this.scratchProj);
          const frameIdx = Math.floor((world.animTimeMs / 90) % 6);
          const sprite =
            world.distanceRemainingM < 45 &&
            Math.floor(world.animTimeMs / 260) % 4 === 0
              ? atlas.easwaran.tauntToss[Math.floor(world.animTimeMs / 130) % 2]
              : atlas.easwaran.rearRun[frameIdx];
          const dw = Math.max(8, Math.round((sprite.width * p.scale) / 68));
          const dh = Math.max(12, Math.round((sprite.height * p.scale) / 68));
          if (!world.use3DCharacters) {
            ctx.save();
            ctx.globalAlpha = 0.45;
            ctx.fillStyle = PALETTE.INK_BLACK;
            ctx.beginPath();
            ctx.ellipse(
              Math.round(p.screenX),
              Math.round(p.screenY),
              Math.max(5, Math.round(dw * 0.42)),
              Math.max(2, Math.round(dw * 0.14)),
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();
            ctx.restore();
            ctx.drawImage(
              sprite,
              Math.round(p.screenX - dw / 2),
              Math.round(p.screenY - dh),
              dw,
              dh,
            );
          }

          // Bouncing high-contrast target chevron above Easwaran downrange
          const lockBob = Math.sin(world.animTimeMs * 0.01) * 2;
          const lockX = Math.round(p.screenX);
          const lockY = Math.round(p.screenY - dh - 8 + lockBob);
          ctx.save();
          ctx.fillStyle = PALETTE.ACID_YELLOW;
          ctx.strokeStyle = PALETTE.INK_BLACK;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(lockX, lockY + 6);
          ctx.lineTo(lockX - 4, lockY);
          ctx.lineTo(lockX + 4, lockY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          break;
        }
        case "PLAYER": {
          if (world.ghost) {
            const gp = proj(
              world.ghost.laneVisualX,
              world.ghost.y,
              2.35,
              this.scratchProj,
            );
            const gSprite =
              atlas.sprites[world.player.character].rearRunRim[
                Math.floor((world.animTimeMs / 78) % 6)
              ];
            const gdw = Math.round((gSprite.width * gp.scale) / 66);
            const gdh = Math.round((gSprite.height * gp.scale) / 66);
            ctx.save();
            ctx.globalAlpha = 0.42;
            ctx.drawImage(
              gSprite,
              Math.round(gp.screenX - gdw / 2),
              Math.round(gp.screenY - gdh),
              gdw,
              gdh,
            );
            ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(
              Math.round(gp.screenX - gdw / 2),
              Math.round(gp.screenY - gdh),
              gdw,
              gdh,
            );
            ctx.restore();
          }
          // The 3D overlay draws the player (Inbaraj or Maya) once loaded.
          if (!world.use3DCharacters) {
            this.drawPlayer3D(
              ctx,
              atlas,
              world.player,
              cfg,
              world.animTimeMs,
              world.juice,
            );
          }
          break;
        }
      }
    }

    // 5b. Animated Bazaar Atmosphere: Overhead Utility Lines, Bystander Crowds, Monsoon Rain & Puddles
    drawOverheadPowerLines(ctx, w, cfg.horizonY, world.scrollDistanceM);
    drawCurbBystanders(ctx, w, cfg.horizonY, h, world.animTimeMs / 1000);
    drawMonsoonRainAndPuddles(
      ctx,
      w,
      h,
      cfg.horizonY,
      atmos,
      world.animTimeMs / 1000,
    );

    // 5b. High Overhead Bazaar Festoon Wires & Hanging Lanterns (above lanes)
    const wirePhase = world.scrollDistanceM % 28;
    for (let i = 0; i < 4; i++) {
      const wz = 4 + i * 28 - wirePhase;
      if (wz < 2 || wz > 88) continue;
      const wL = projectPoint(
        -cfg.wallOffsetX,
        4.15,
        wz,
        cfg,
        this.scratchProj,
      );
      const wM = projectPoint(0, 3.65, wz, cfg, this.scratchProjB);
      const wR = projectPoint(
        cfg.wallOffsetX,
        4.15,
        wz,
        cfg,
        this.scratchProjC,
      );
      ctx.save();
      ctx.globalAlpha = wz > 45 ? 0.45 : 0.72;
      ctx.strokeStyle = PALETTE.INK_BLACK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(wL.screenX, wL.screenY);
      ctx.quadraticCurveTo(wM.screenX, wM.screenY + 3, wR.screenX, wR.screenY);
      ctx.stroke();
      for (let b = 1; b <= 5; b++) {
        const t = b / 6;
        const bx = wL.screenX + (wR.screenX - wL.screenX) * t;
        const sag = 4 * t * (1 - t);
        const by =
          wL.screenY +
          (wR.screenY - wL.screenY) * t +
          sag * (wM.screenY - wL.screenY + 2);
        ctx.fillStyle =
          (b + i) % 3 === 0
            ? PALETTE.ELECTRIC_CYAN
            : (b + i) % 3 === 1
              ? PALETTE.ACID_YELLOW
              : PALETTE.HOT_MAGENTA;
        ctx.fillRect(Math.round(bx) - 1, Math.round(by), 2, 2);
      }
      ctx.restore();
    }

    // 6. Peripheral Diagonal Cyan Vanishing-Point Speed Beams (framing edges, clear center lanes)
    if (!world.reducedMotion) {
      const overdrive = world.player.overdriveTimerMs > 0;
      const beamCount = overdrive ? MAX_BEAMS : 10;
      const edgeStartR = overdrive
        ? Math.round(w * 0.28)
        : Math.round(w * 0.36);
      ctx.save();
      ctx.strokeStyle = overdrive ? PALETTE.ACID_YELLOW : PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = overdrive ? 2 : 1.5;
      for (let i = 0; i < beamCount; i++) {
        const angle = this.beamAngles[i] + ((world.animTimeMs * 0.0005) % 0.25);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const innerR =
          edgeStartR + ((i * 19 + Math.floor(world.animTimeMs * 0.16)) % 72);
        const outerR = Math.max(w, h) * 0.92;
        ctx.globalAlpha = overdrive
          ? i % 2 === 0
            ? 0.62
            : 0.34
          : i % 3 === 0
            ? 0.38
            : 0.18;
        ctx.beginPath();
        ctx.moveTo(
          Math.round(cfg.vpX + cos * innerR),
          Math.round(cfg.horizonY + sin * innerR),
        );
        ctx.lineTo(
          Math.round(cfg.vpX + cos * outerR),
          Math.round(cfg.horizonY + sin * outerR),
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawObstacle(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    obs: ObstacleEntity,
    cfg: PerspectiveConfig,
    animTimeMs: number,
    curveF = 0,
    hillF = 0,
    focalScale = 1,
  ): void {
    const bobY =
      obs.height === "HIGH"
        ? 1.35 + Math.sin(animTimeMs * 0.008 + obs.bobPhase) * 0.14
        : 0;
    const bodyProj = projectPoint(
      obs.worldX,
      bobY,
      obs.z,
      cfg,
      this.scratchProj,
      curveF,
      hillF,
      focalScale,
    );
    const px = bodyProj.screenX;
    const py = bodyProj.screenY;
    const pScale = bodyProj.scale;

    let sprite: HTMLCanvasElement;
    let denom = 42;
    let customSize: [number, number] | null = null;
    switch (obs.kind) {
      case "ANGRY_EMOJI_PAIR": {
        const f = Math.floor((animTimeMs / 110 + obs.id) % 4);
        sprite = atlas.collectibles.angryEmojiBob[f];
        denom = 72;
        break;
      }
      case "PARKED_AUTO":
      case "MOVING_AUTO":
        sprite = atlas.collectibles.autoRickshaw;
        if (
          atlas.spriteStrips.autoRickshaw?.image?.complete &&
          atlas.spriteStrips.autoRickshaw.image.naturalWidth > 0
        ) {
          customSize = [64, 51];
          denom = 44;
        } else {
          denom = 36;
        }
        break;
      case "SPICE_SACKS":
        sprite = atlas.collectibles.spiceSacks;
        denom = 39;
        break;
      case "PEDESTRIAN":
        sprite =
          atlas.collectibles.pedestrianFrames[
            Math.floor((animTimeMs / 180) % 2)
          ];
        if (
          atlas.spriteStrips.bystanders?.image?.complete &&
          atlas.spriteStrips.bystanders.image.naturalWidth > 0
        ) {
          customSize = [52, 73];
        }
        denom = 74;
        break;
      case "CAMEO_BLOCKER": {
        const tierBCameo = atlas.tierBImages.loungingMaya;
        if (tierBCameo && tierBCameo.complete && tierBCameo.naturalWidth > 0) {
          customSize = [210, 108];
          denom = 108;
          sprite = atlas.comics.loungingMayaCameo;
        } else {
          sprite = atlas.comics.loungingMayaCameo;
          denom = 108;
        }
        break;
      }
    }

    const farBoost =
      obs.z > 10 ? 1 + Math.min(0.45, (obs.z - 10) * 0.012) : 1.0;
    const baseW = customSize ? customSize[0] : sprite.width;
    const baseH = customSize ? customSize[1] : sprite.height;
    const dw = Math.max(8, Math.round(((baseW * pScale) / denom) * farBoost));
    const dh = Math.max(8, Math.round(((baseH * pScale) / denom) * farBoost));

    // 1. Color-Coded Floor Hazard Telegraph Bracket on Isometric Ground Plane
    const isMoving = obs.kind === "MOVING_AUTO";
    const isHigh = obs.height === "HIGH";
    const dangerPulse = 0.65 + 0.35 * Math.sin(animTimeMs * 0.014 + obs.id);
    const padBack = isMoving ? 0.95 : 0.85;
    const padFront = isMoving ? 3.2 : 0.85;
    const hzNear = Math.max(0.45, obs.z - padFront);
    const hzFar = obs.z + padBack;
    const hxL = obs.worldX - 0.98;
    const hxR = obs.worldX + 0.98;

    const fl = projectPoint(hxL, 0.02, hzFar, cfg, this.scratchProj);
    const flx = fl.screenX;
    const fly = fl.screenY;
    const fr = projectPoint(hxR, 0.02, hzFar, cfg, this.scratchProjB);
    const frx = fr.screenX;
    const fry = fr.screenY;
    const nr = projectPoint(hxR, 0.02, hzNear, cfg, this.scratchProjC);
    const nrx = nr.screenX;
    const nry = nr.screenY;
    const nl = projectPoint(hxL, 0.02, hzNear, cfg, this.scratchProjD);
    const nlx = nl.screenX;
    const nly = nl.screenY;

    ctx.save();
    ctx.fillStyle = isMoving
      ? `rgba(230, 32, 32, ${(0.28 * dangerPulse).toFixed(2)})`
      : isHigh
        ? `rgba(255, 0, 170, ${(0.22 * dangerPulse).toFixed(2)})`
        : `rgba(255, 140, 36, ${(0.2 * dangerPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(flx, fly);
    ctx.lineTo(frx, fry);
    ctx.lineTo(nrx, nry);
    ctx.lineTo(nlx, nly);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = isMoving
      ? PALETTE.HERO_CRIMSON
      : isHigh
        ? PALETTE.HOT_MAGENTA
        : PALETTE.ACID_YELLOW;
    ctx.lineWidth = obs.z < 24 ? 1.5 : 1;
    ctx.stroke();

    // Twin golden headlight beams shooting downrange for oncoming Moving Auto-Rickshaw
    if (isMoving && obs.z > 2.0) {
      const beamNear = Math.max(0.5, obs.z - 4.2);
      const bLN = projectPoint(
        obs.worldX - 0.72,
        0.03,
        beamNear,
        cfg,
        this.scratchProj,
      );
      const bRN = projectPoint(
        obs.worldX + 0.72,
        0.03,
        beamNear,
        cfg,
        this.scratchProjB,
      );
      const bRF = projectPoint(
        obs.worldX + 0.32,
        0.25,
        obs.z - 0.2,
        cfg,
        this.scratchProjC,
      );
      const bLF = projectPoint(
        obs.worldX - 0.32,
        0.25,
        obs.z - 0.2,
        cfg,
        this.scratchProjD,
      );
      ctx.fillStyle = "rgba(255, 238, 0, 0.24)";
      ctx.beginPath();
      ctx.moveTo(bLF.screenX, bLF.screenY);
      ctx.lineTo(bRF.screenX, bRF.screenY);
      ctx.lineTo(bRN.screenX, bRN.screenY);
      ctx.lineTo(bLN.screenX, bLN.screenY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 2. Ground Shadow & High-Contrast Hazard Sprite
    const groundP = projectPoint(obs.worldX, 0, obs.z, cfg, this.scratchProjB);
    ctx.save();
    ctx.globalAlpha = isHigh ? 0.45 : 0.52;
    ctx.fillStyle = PALETTE.INK_BLACK;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(groundP.screenX),
      Math.round(groundP.screenY),
      Math.max(4, Math.round(dw * 0.46)),
      Math.max(2, Math.round(dw * 0.16)),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    const drawX = Math.round(px - dw / 2);
    const drawY = Math.round(py - dh);

    // Subtle colored warning rim for medium-far obstacles so silhouettes pop off dark asphalt
    if (obs.z < 52 && obs.kind !== "CAMEO_BLOCKER") {
      ctx.save();
      ctx.strokeStyle = isMoving
        ? "rgba(255, 238, 0, 0.5)"
        : isHigh
          ? "rgba(255, 0, 170, 0.45)"
          : "rgba(255, 238, 0, 0.32)";
      ctx.lineWidth = 1;
      ctx.strokeRect(drawX - 1, drawY - 1, dw + 2, dh + 2);
      ctx.restore();
    }

    if (
      obs.kind === "CAMEO_BLOCKER" &&
      atlas.tierBImages.loungingMaya &&
      atlas.tierBImages.loungingMaya.complete &&
      atlas.tierBImages.loungingMaya.naturalWidth > 0
    ) {
      ctx.drawImage(atlas.tierBImages.loungingMaya, drawX, drawY, dw, dh);
    } else if (obs.kind === "PARKED_AUTO" || obs.kind === "MOVING_AUTO") {
      const autoFrame = Math.floor((animTimeMs / 140 + obs.id) % 2);
      if (
        !this.drawStripFrame(
          ctx,
          atlas.spriteStrips.autoRickshaw,
          autoFrame,
          drawX,
          drawY,
          dw,
          dh,
        )
      ) {
        ctx.drawImage(sprite, drawX, drawY, dw, dh);
      }
    } else if (obs.kind === "PEDESTRIAN") {
      const pedFrame = Math.floor((animTimeMs / 240 + obs.id) % 4);
      if (
        !this.drawStripFrame(
          ctx,
          atlas.spriteStrips.bystanders,
          pedFrame,
          drawX,
          drawY,
          dw,
          dh,
        )
      ) {
        ctx.drawImage(sprite, drawX, drawY, dw, dh);
      }
    } else {
      ctx.drawImage(sprite, drawX, drawY, dw, dh);
    }

    // 3. Peripheral Action Cue Chevron (Jump ^ / Slide v / Dodge !) in reaction window
    if (obs.z > 2.4 && obs.z < 28) {
      const cueX = Math.round(px);
      const cueY = isHigh
        ? Math.round(py + 6)
        : Math.round(drawY - 7 + Math.sin(animTimeMs * 0.015) * 1.5);
      ctx.save();
      ctx.fillStyle = isMoving
        ? PALETTE.HERO_CRIMSON
        : isHigh
          ? PALETTE.HOT_MAGENTA
          : PALETTE.ACID_YELLOW;
      ctx.strokeStyle = PALETTE.INK_BLACK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (isHigh) {
        // Downward arrow -> SLIDE UNDER
        ctx.moveTo(cueX, cueY + 5);
        ctx.lineTo(cueX - 4, cueY - 1);
        ctx.lineTo(cueX + 4, cueY - 1);
      } else if (isMoving) {
        // Warning diamond -> DODGE LANE
        ctx.moveTo(cueX, cueY - 5);
        ctx.lineTo(cueX + 5, cueY);
        ctx.lineTo(cueX, cueY + 5);
        ctx.lineTo(cueX - 5, cueY);
      } else {
        // Upward chevron -> JUMP OVER
        ctx.moveTo(cueX, cueY - 5);
        ctx.lineTo(cueX + 4, cueY + 1);
        ctx.lineTo(cueX - 4, cueY + 1);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawIsometricStorefront(
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    kind: ShopfrontKind,
    slotZ: number,
    cfg: PerspectiveConfig,
    isLeft: boolean,
    mirrorX: boolean,
    curveF = 0,
    hillF = 0,
    focalScale = 1,
    animTimeMs = 0,
  ): void {
    const shopDepthZ = 19.6;
    const zNear = Math.max(0.45, slotZ);
    const zFar = slotZ + shopDepthZ;
    if (zFar <= 0.5) return;

    const pShop = (wx: number, wy: number, wz: number, out: ProjectedPoint) =>
      projectPoint(wx, wy, wz, cfg, out, curveF, hillF, focalScale);

    const wallX = isLeft ? -cfg.wallOffsetX : cfg.wallOffsetX;
    const outerX = isLeft ? wallX - 3.4 : wallX + 3.4;
    const baseY = 0.22;
    const roofY = 2.75;

    // 0. Second-Tier Flanking Urban Apartment / Commercial Block (fills outside view to edges)
    const inner2X = isLeft ? wallX - 3.6 : wallX + 3.6;
    const outer2X = isLeft ? wallX - 20.0 : wallX + 20.0;
    const roofY2 =
      kind === "SWEET_SHOP" || kind === "TEXTILE_SHOP" ? 4.75 : 4.25;

    const bgROutN = pShop(outer2X, roofY2, zNear, this.scratchProj);
    const bgROutNx = bgROutN.screenX;
    const bgROutNy = bgROutN.screenY;
    const bgRInN = pShop(inner2X, roofY2, zNear, this.scratchProjB);
    const bgRInNx = bgRInN.screenX;
    const bgRInNy = bgRInN.screenY;
    const bgRInF = pShop(inner2X, roofY2, zFar, this.scratchProjC);
    const bgRInFx = bgRInF.screenX;
    const bgRInFy = bgRInF.screenY;
    const bgROutF = pShop(outer2X, roofY2, zFar, this.scratchProjD);
    const bgROutFx = bgROutF.screenX;
    const bgROutFy = bgROutF.screenY;

    // Back-block rooftop plane
    ctx.fillStyle = isLeft ? "#361248" : "#271047";
    ctx.beginPath();
    ctx.moveTo(bgROutNx, bgROutNy);
    ctx.lineTo(bgRInNx, bgRInNy);
    ctx.lineTo(bgRInFx, bgRInFy);
    ctx.lineTo(bgROutFx, bgROutFy);
    ctx.closePath();
    ctx.fill();

    // Back-block front upper face (visible above/outside foreground shop up to screen edge)
    const bgFOutB = projectPoint(outer2X, baseY, zNear, cfg, this.scratchProj);
    const bgFInB = projectPoint(inner2X, baseY, zNear, cfg, this.scratchProjB);
    ctx.fillStyle = isLeft ? "#441A4F" : "#2D164F";
    ctx.beginPath();
    ctx.moveTo(bgROutNx, bgROutNy);
    ctx.lineTo(bgRInNx, bgRInNy);
    ctx.lineTo(bgFInB.screenX, bgFInB.screenY);
    ctx.lineTo(bgFOutB.screenX, bgFOutB.screenY);
    ctx.closePath();
    ctx.fill();

    // Street-facing upper story facade of back-tier block (visible above foreground roofY)
    const bgSInBN = projectPoint(inner2X, baseY, zNear, cfg, this.scratchProj);
    const bgSInBF = projectPoint(inner2X, baseY, zFar, cfg, this.scratchProjB);
    ctx.fillStyle = isLeft ? "#552059" : "#371D61";
    ctx.beginPath();
    ctx.moveTo(bgRInNx, bgRInNy);
    ctx.lineTo(bgRInFx, bgRInFy);
    ctx.lineTo(bgSInBF.screenX, bgSInBF.screenY);
    ctx.lineTo(bgSInBN.screenX, bgSInBN.screenY);
    ctx.closePath();
    ctx.fill();

    // Illuminated upper-story windows on both back-tier faces
    if (zNear < 55) {
      const winColor = isLeft ? PALETTE.BAZAAR_MARIGOLD : PALETTE.ELECTRIC_CYAN;
      ctx.fillStyle = winColor;
      for (let wz = 0; wz < 3; wz++) {
        const zWin = zNear + 3.2 + wz * 4.8;
        if (zWin >= zFar - 1) continue;
        const pWL = projectPoint(inner2X, 3.65, zWin, cfg, this.scratchProj);
        const pWR = projectPoint(
          inner2X,
          4.45,
          zWin + 2.2,
          cfg,
          this.scratchProjB,
        );
        const rx = Math.min(pWL.screenX, pWR.screenX);
        const ry = Math.min(pWL.screenY, pWR.screenY);
        const rw = Math.max(2, Math.abs(pWR.screenX - pWL.screenX));
        const rh = Math.max(2, Math.abs(pWR.screenY - pWL.screenY));
        ctx.fillRect(rx, ry, rw, rh);
      }
      // Front-facing outer block windows extending toward left/right edges
      const frontWinStart = isLeft ? -1 : 1;
      for (let fx = 0; fx < 3; fx++) {
        const wx0 = inner2X + frontWinStart * (1.8 + fx * 3.8);
        const wx1 = wx0 + frontWinStart * 1.4;
        const pF0 = projectPoint(wx0, 4.25, zNear, cfg, this.scratchProj);
        const pF1 = projectPoint(wx1, 3.35, zNear, cfg, this.scratchProjB);
        const fw = Math.max(3, Math.abs(pF1.screenX - pF0.screenX));
        const fh = Math.max(2, Math.abs(pF1.screenY - pF0.screenY));
        ctx.fillStyle =
          (fx + Math.floor(slotZ)) % 2 === 0 ? winColor : "#6E358A";
        ctx.fillRect(
          Math.min(pF0.screenX, pF1.screenX),
          Math.min(pF0.screenY, pF1.screenY),
          fw,
          fh,
        );
      }
    }

    // Back-block neon parapet rim
    ctx.strokeStyle = isLeft ? PALETTE.ARCADE_PINK : PALETTE.ELECTRIC_CYAN_DIM;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bgROutNx, bgROutNy);
    ctx.lineTo(bgRInNx, bgRInNy);
    ctx.lineTo(bgRInFx, bgRInFy);
    ctx.stroke();

    // 1. Isometric Rooftop Deck (elevated top-down plane)
    const rOuterNear = projectPoint(
      outerX,
      roofY,
      zNear,
      cfg,
      this.scratchProj,
    );
    const rAx = rOuterNear.screenX;
    const rAy = rOuterNear.screenY;
    const rInnerNear = projectPoint(
      wallX,
      roofY,
      zNear,
      cfg,
      this.scratchProjB,
    );
    const rBx = rInnerNear.screenX;
    const rBy = rInnerNear.screenY;
    const rInnerFar = projectPoint(wallX, roofY, zFar, cfg, this.scratchProjC);
    const rCx = rInnerFar.screenX;
    const rCy = rInnerFar.screenY;
    const rOuterFar = projectPoint(outerX, roofY, zFar, cfg, this.scratchProjD);
    const rDx = rOuterFar.screenX;
    const rDy = rOuterFar.screenY;

    ctx.fillStyle =
      kind === "SWEET_SHOP" || kind === "TEA_STALL"
        ? "#5E243B"
        : kind === "ELECTRONICS_REPAIR" || kind === "PROVISION_STORE"
          ? "#262B5C"
          : "#3D1D56";
    ctx.beginPath();
    ctx.moveTo(rAx, rAy);
    ctx.lineTo(rBx, rBy);
    ctx.lineTo(rCx, rCy);
    ctx.lineTo(rDx, rDy);
    ctx.closePath();
    ctx.fill();

    // Street-side glowing rooftop parapet edge
    ctx.strokeStyle = isLeft
      ? PALETTE.BAZAAR_MARIGOLD_BRIGHT
      : PALETTE.ELECTRIC_CYAN;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rBx, rBy);
    ctx.lineTo(rCx, rCy);
    ctx.stroke();

    // 2. Architectural Corner End-Wall facing the camera at zNear
    const fOuterBot = projectPoint(outerX, baseY, zNear, cfg, this.scratchProj);
    const fOuterBotX = fOuterBot.screenX;
    const fOuterBotY = fOuterBot.screenY;
    const fInnerBot = projectPoint(wallX, baseY, zNear, cfg, this.scratchProjB);
    const fInnerBotX = fInnerBot.screenX;
    const fInnerBotY = fInnerBot.screenY;
    ctx.fillStyle = isLeft ? PALETTE.BAZAAR_TERRACOTTA_DARK : "#24163D";
    ctx.beginPath();
    ctx.moveTo(rAx, rAy);
    ctx.lineTo(rBx, rBy);
    ctx.lineTo(fInnerBotX, fInnerBotY);
    ctx.lineTo(fOuterBotX, fOuterBotY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PALETTE.INK_BLACK;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Recessed cornice bands & framed corner window with mullions on Front End-Wall
    for (let row = 1; row <= 3; row++) {
      const yBand = baseY + ((roofY - baseY) * row) / 4;
      const pL = projectPoint(outerX, yBand, zNear, cfg, this.scratchProj);
      const pR = projectPoint(wallX, yBand, zNear, cfg, this.scratchProjB);
      ctx.beginPath();
      ctx.moveTo(pL.screenX, pL.screenY);
      ctx.lineTo(pR.screenX, pR.screenY);
      ctx.strokeStyle = isLeft ? "#6B2D1F" : "#44286E";
      ctx.stroke();
    }

    if (zNear < 46) {
      const midOut = outerX + (wallX - outerX) * 0.25;
      const midIn = outerX + (wallX - outerX) * 0.72;
      const wTopL = projectPoint(midOut, 2.2, zNear, cfg, this.scratchProj);
      const wBotR = projectPoint(midIn, 1.35, zNear, cfg, this.scratchProjB);
      const wx = Math.min(wTopL.screenX, wBotR.screenX);
      const wy = Math.min(wTopL.screenY, wBotR.screenY);
      const ww = Math.max(3, Math.abs(wBotR.screenX - wTopL.screenX));
      const wh = Math.max(3, Math.abs(wBotR.screenY - wTopL.screenY));
      ctx.fillStyle = isLeft ? "#F4C418" : PALETTE.ELECTRIC_CYAN;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = PALETTE.INK_BLACK;
      ctx.strokeRect(wx, wy, ww, wh);
      if (ww >= 8 && wh >= 6) {
        ctx.fillStyle = PALETTE.INK_BLACK;
        ctx.fillRect(Math.round(wx + ww * 0.5), wy, 1, wh);
        ctx.fillRect(wx, Math.round(wy + wh * 0.5), ww, 1);
      }

      // Vertical glowing corner trim strip strictly down the street corner edge
      ctx.strokeStyle = isLeft
        ? PALETTE.BAZAAR_MARIGOLD_BRIGHT
        : PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rBx, rBy);
      ctx.lineTo(fInnerBotX, fInnerBotY);
      ctx.stroke();
    }

    // 3. Street-Facing Horizontal 2D Facade (higher-resolution perspective slices along wallX)
    const uStart = (zNear - slotZ) / shopDepthZ;
    const SLICES = zNear < 18 ? 10 : zNear < 44 ? 6 : 3;
    for (let s = 0; s < SLICES; s++) {
      const fA = s / SLICES;
      const fB = (s + 1) / SLICES;
      const zA = zNear + (zFar - zNear) * fA;
      const zB = zNear + (zFar - zNear) * fB;

      const pABot = projectPoint(wallX, baseY, zA, cfg, this.scratchProj);
      const pATop = projectPoint(wallX, roofY, zA, cfg, this.scratchProjB);
      const pBBot = projectPoint(wallX, baseY, zB, cfg, this.scratchProjC);
      const pBTop = projectPoint(wallX, roofY, zB, cfg, this.scratchProjD);

      const xA = pABot.screenX;
      const xB = pBBot.screenX;
      const dxScreen = xB - xA;
      if (Math.abs(dxScreen) < 0.35) continue;

      const uA = uStart + (1 - uStart) * fA;
      const uB = uStart + (1 - uStart) * fB;

      // On Right wall without mirrorX, flip source U so signage stays readable left-to-right;
      // with mirrorX (HARDWARE_STORE -> EROTS ERAWDRAH), keep uA->uB along xA->xB for exact flip.
      const flipSourceOrder = !isLeft && !mirrorX;
      const sxRaw = flipSourceOrder
        ? (1 - uB) * STOREFRONT_WIDTH
        : uA * STOREFRONT_WIDTH;
      const sw = Math.max(1, (uB - uA) * STOREFRONT_WIDTH);
      const sx = Math.max(0, Math.min(STOREFRONT_WIDTH - sw, sxRaw));

      const hA = pABot.screenY - pATop.screenY;
      const hB = pBBot.screenY - pBTop.screenY;
      const avgH = 0.5 * (hA + hB);
      if (avgH <= 1) continue;

      const dyTop = pBTop.screenY - pATop.screenY;
      const dyBot = pBBot.screenY - pABot.screenY;
      const avgDy = 0.5 * (dyTop + dyBot);

      ctx.save();
      if (flipSourceOrder) {
        // Map sw left-to-right from xB (left) -> xA (right)
        ctx.transform(
          (xA - xB) / sw,
          -avgDy / sw,
          0,
          avgH / STOREFRONT_HEIGHT,
          xB,
          pBTop.screenY,
        );
      } else {
        // Left wall or mirrored Right wall (EROTS ERAWDRAH): map xA -> xB
        ctx.transform(
          dxScreen / sw,
          avgDy / sw,
          0,
          avgH / STOREFRONT_HEIGHT,
          xA,
          pATop.screenY,
        );
      }
      ctx.drawImage(
        tile,
        sx,
        0,
        sw,
        STOREFRONT_HEIGHT,
        0,
        0,
        sw,
        STOREFRONT_HEIGHT,
      );
      ctx.restore();
    }

    // Animated bazaar micro-details on close shopfronts
    if (
      zNear < 32 &&
      (kind === "SWEET_SHOP" || kind === "ELECTRONICS_REPAIR")
    ) {
      const pAwningL = pShop(wallX, roofY - 0.55, zNear + 2, this.scratchProj);
      const pAwningR = pShop(
        wallX,
        roofY - 0.55,
        Math.min(zFar, zNear + 10),
        this.scratchProjB,
      );
      const ax = Math.min(pAwningL.screenX, pAwningR.screenX);
      const aw = Math.abs(pAwningR.screenX - pAwningL.screenX);
      const ay = Math.min(pAwningL.screenY, pAwningR.screenY);
      if (aw > 10) {
        if (kind === "SWEET_SHOP") {
          drawMarigoldToran(ctx, ax, ay, aw, animTimeMs / 1000);
        } else {
          drawElectronicsStatic(
            ctx,
            ax + aw * 0.25,
            ay + 6,
            Math.max(4, aw * 0.45),
            10,
            animTimeMs / 1000,
          );
        }
      }
    }
  }

  private drawPlayer3D(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    player: PlayerState,
    cfg: PerspectiveConfig,
    animTimeMs: number,
    juice?: JuiceState,
  ): void {
    // Blinking i-frames post-stumble
    if (player.invulnTimerMs > 0 && Math.floor(animTimeMs / 70) % 2 === 0) {
      return;
    }

    const spriteSet = atlas.sprites[player.character];
    let sprite: HTMLCanvasElement;
    if (player.slideTimerMs > 0) {
      sprite = spriteSet.slidePose;
    } else if (player.y > 0.05) {
      sprite = spriteSet.vaultPose;
    } else {
      const frame = Math.floor((animTimeMs / 78) % 6);
      sprite = spriteSet.rearRunRim[frame];
    }

    const focalScale = player.overdriveTimerMs > 0 ? 0.88 : 1.0;
    const groundP = projectPoint(
      player.laneVisualX,
      0,
      2.0,
      cfg,
      this.scratchProjB,
      0,
      0,
      focalScale,
    );
    const bodyP = projectPoint(
      player.laneVisualX,
      player.y,
      2.0,
      cfg,
      this.scratchProj,
      0,
      0,
      focalScale,
    );

    const sx = juice?.scaleX ?? 1;
    const sy = juice?.scaleY ?? 1;
    const dw = Math.round(((sprite.width * bodyP.scale) / 66) * sx);
    const dh = Math.round(((sprite.height * bodyP.scale) / 66) * sy);

    // Ground shadow beneath jump
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, 0.55 - player.y * 0.15);
    ctx.fillStyle = PALETTE.INK_BLACK;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(groundP.screenX),
      Math.round(groundP.screenY),
      Math.max(8, Math.round(dw * 0.45)),
      Math.max(3, Math.round(dw * 0.15)),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    const drawX = Math.round(bodyP.screenX - dw / 2);
    const drawY = Math.round(bodyP.screenY - dh);
    const tiltRad = ((juice?.spriteTiltDeg ?? 0) * Math.PI) / 180;

    ctx.save();
    if (Math.abs(tiltRad) > 0.005) {
      ctx.translate(bodyP.screenX, bodyP.screenY - dh * 0.5);
      ctx.rotate(tiltRad);
      ctx.translate(-bodyP.screenX, -(bodyP.screenY - dh * 0.5));
    }

    ctx.drawImage(sprite, drawX, drawY, dw, dh);
    drawSecondaryMotionAndRim(
      ctx,
      player.character,
      drawX,
      drawY,
      dw,
      dh,
      animTimeMs,
      player.overdriveTimerMs > 0 ? "OVERDRIVE" : "CHASE_3D",
    );
    ctx.restore();
  }

  private drawStripFrame(
    ctx: CanvasRenderingContext2D,
    strip:
      | {
          image: HTMLImageElement;
          frames: number;
          frameWidth: number;
          frameHeight: number;
        }
      | undefined,
    frameIdx: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): boolean {
    if (
      !strip ||
      !strip.image ||
      !strip.image.complete ||
      strip.image.naturalWidth <= 0
    ) {
      return false;
    }
    const clampedIdx =
      ((Math.floor(frameIdx) % strip.frames) + strip.frames) % strip.frames;
    ctx.drawImage(
      strip.image,
      clampedIdx * strip.frameWidth,
      0,
      strip.frameWidth,
      strip.frameHeight,
      dx,
      dy,
      dw,
      dh,
    );
    return true;
  }

  private drawClimaxRoadBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    animTimeMs: number,
    horizonRatio: number,
    speedLines: boolean,
  ): void {
    const horizonY = Math.round(h * horizonRatio);
    const skyGrad = ctx.createRadialGradient(
      Math.round(w * 0.5),
      horizonY,
      12,
      Math.round(w * 0.5),
      horizonY,
      Math.round(w * 0.65),
    );
    skyGrad.addColorStop(0, "rgba(255, 0, 170, 0.36)");
    skyGrad.addColorStop(0.5, "rgba(62, 22, 108, 0.45)");
    skyGrad.addColorStop(1, "rgba(18, 12, 32, 0)");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 12);

    ctx.fillStyle = PALETTE.ASPHALT_DARK;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    ctx.save();
    ctx.strokeStyle = "rgba(0, 240, 255, 0.34)";
    ctx.lineWidth = 2;
    const vanishX = Math.round(w * 0.5);
    for (const spread of [-0.34, 0, 0.34]) {
      ctx.beginPath();
      ctx.moveTo(vanishX + spread * 38, horizonY);
      ctx.lineTo(vanishX + spread * w * 1.4, h);
      ctx.stroke();
    }
    if (speedLines) {
      ctx.strokeStyle = "rgba(255, 238, 0, 0.3)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const y = Math.round(
          ((i * 29 + animTimeMs * 0.14) % (horizonY - 12)) + 8,
        );
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private renderAathiramClimax(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    world: RenderableWorld,
    w: number,
    h: number,
  ): void {
    const seq = world.aathiram!;
    if (seq.subPhase === "TRAFFIC_LOCK") {
      // Backdrop behind R3F 3D Ambassador Car blockade (or 2D rectangle fallback)
      ctx.fillStyle = PALETTE.DARK_PURPLE;
      ctx.fillRect(0, 0, w, h);
      const carW = Math.round(w * 0.24);
      const carH = Math.round(h * 0.24);
      const yBase = Math.round(h * 0.54);
      const xs = [
        Math.round(w * 0.16),
        Math.round(w * 0.5),
        Math.round(w * 0.84),
      ];
      if (!world.use3DCharacters) {
        for (let i = 0; i < 3; i++) {
          const cx = xs[i] - Math.floor(carW / 2);
          ctx.fillStyle =
            i === 1 ? PALETTE.BAZAAR_TEAL : PALETTE.BAZAAR_TERRACOTTA;
          ctx.fillRect(cx, yBase, carW, carH);
          ctx.strokeStyle = PALETTE.INK_BLACK;
          ctx.lineWidth = 2;
          ctx.strokeRect(cx, yBase, carW, carH);
          ctx.fillStyle = PALETTE.ACID_YELLOW;
          ctx.fillRect(cx + 6, yBase + carH - 12, 10, 6);
          ctx.fillRect(cx + carW - 16, yBase + carH - 12, 10, 6);
        }
      } else {
        this.drawClimaxRoadBackdrop(ctx, w, h, world.animTimeMs, 0.45, false);
      }
      // Cyan Lock-On Reticle on center car
      const r = Math.round(28 - (seq.elapsedMs / 500) * 8);
      ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = 2;
      ctx.strokeRect(xs[1] - r, yBase + Math.floor(carH / 2) - r, r * 2, r * 2);
    } else if (seq.subPhase === "CAR_ROOF_VAULT") {
      const t = (seq.elapsedMs - 500) / 1300;
      ctx.fillStyle = PALETTE.SYNTH_PURPLE;
      ctx.fillRect(0, 0, w, h);
      if (!world.use3DCharacters) {
        const carY = Math.round(h * (0.58 + t * 0.1));
        ctx.fillStyle = PALETTE.BAZAAR_TEAL;
        ctx.fillRect(
          Math.round(w * 0.25),
          carY,
          Math.round(w * 0.5),
          Math.round(h * 0.28),
        );
        const hero = atlas.sprites[world.player.character].vaultPose;
        const arcY = Math.round(carY - 64 - Math.sin(t * Math.PI) * 55);
        ctx.drawImage(hero, Math.round(w * 0.5 - 24), arcY, 48, 72);
      } else {
        this.drawClimaxRoadBackdrop(
          ctx,
          w,
          h,
          world.animTimeMs,
          0.48,
          !world.reducedMotion,
        );
      }
    } else if (seq.subPhase === "I_FEEL_IT") {
      const pCar =
        atlas.parallaxLayers.carRoofInba ?? atlas.parallaxLayers.car_roof_inba;
      const tFeel = Math.max(0, Math.min(1, (seq.elapsedMs - 1800) / 1550));
      if (pCar?.scene && pCar.scene.complete && pCar.scene.naturalWidth > 0) {
        const pan = world.reducedMotion ? 0 : tFeel * 14;
        ctx.drawImage(pCar.scene, -pan * 0.3 - 6, -4, w + 12, h + 8);
        if (pCar.mid && pCar.mid.complete && pCar.mid.naturalWidth > 0) {
          ctx.drawImage(pCar.mid, pan * 0.5 - 8, -tFeel * 4, w + 16, h + 8);
        }
        if (pCar.near && pCar.near.complete && pCar.near.naturalWidth > 0) {
          ctx.drawImage(pCar.near, -pan * 1.1 - 12, -4, w + 24, h + 8);
        }
      } else {
        const tierBCar = atlas.tierBImages.carRoofInba;
        const carImg: CanvasImageSource =
          tierBCar && tierBCar.complete && tierBCar.naturalWidth > 0
            ? tierBCar
            : atlas.comics.carRoofInba;
        ctx.drawImage(carImg, 0, 0, w, h);
      }
      // Dark purple halftone vignette tightening
      ctx.save();
      ctx.globalAlpha = 0.35 + seq.beatRingProgress * 0.25;
      ctx.strokeStyle = PALETTE.DARK_PURPLE;
      ctx.lineWidth = Math.round(24 + seq.beatRingProgress * 22);
      ctx.strokeRect(0, 0, w, h);
      ctx.restore();

      // Converging cyan beat-drop ring cue + interactive timing prompt
      const maxR = Math.min(w, h) * 0.44;
      const curR = Math.max(8, Math.round(maxR * (1 - seq.beatRingProgress)));
      const inPerfectWindow = seq.elapsedMs >= 3200 && seq.elapsedMs <= 3450;
      ctx.strokeStyle = inPerfectWindow
        ? PALETTE.ACID_YELLOW
        : PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = inPerfectWindow ? 4 : 3;
      ctx.beginPath();
      ctx.arc(Math.round(w / 2), Math.round(h / 2), curR, 0, Math.PI * 2);
      ctx.stroke();

      if (seq.elapsedMs >= 2200) {
        ctx.save();
        const prompt = inPerfectWindow
          ? "NOW! TAP / SPACE!"
          : "TIME THE DROP...";
        const pillW = Math.min(w - 24, 224);
        const pillX = Math.round(w / 2 - pillW / 2);
        const pillY = Math.round(h * 0.16) - 16;
        ctx.fillStyle = "rgba(13, 10, 20, 0.88)";
        ctx.fillRect(pillX, pillY, pillW, 24);
        ctx.strokeStyle = inPerfectWindow
          ? PALETTE.ACID_YELLOW
          : PALETTE.ELECTRIC_CYAN;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(pillX, pillY, pillW, 24);
        ctx.font = 'bold 9px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.fillStyle = inPerfectWindow
          ? PALETTE.ACID_YELLOW
          : PALETTE.ELECTRIC_CYAN;
        ctx.fillText(prompt, Math.round(w / 2), Math.round(h * 0.16));
        ctx.restore();
      }

      // Word-by-word yellow/white arcade subtitles across lower third
      if (seq.subtitleText) {
        ctx.save();
        ctx.fillStyle = "rgba(13, 10, 20, 0.85)";
        ctx.fillRect(18, h - 54, w - 36, 36);
        ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
        ctx.lineWidth = 2;
        ctx.strokeRect(18, h - 54, w - 36, 36);
        ctx.font = 'bold 13px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.fillStyle = PALETTE.ACID_YELLOW;
        ctx.fillText(seq.subtitleText, Math.round(w / 2), h - 30);
        ctx.restore();
      }
    } else {
      // I_SEE_YOU_DROP (3.35s - 3.45s) — 3-Plane Dynamic Beat-Drop Impact Zoom
      const pEye =
        atlas.parallaxLayers.iSeeYouGesture ??
        atlas.parallaxLayers.i_see_you_inba;
      const zoomT = Math.max(0, Math.min(1, (seq.elapsedMs - 3350) / 100));
      if (pEye?.scene && pEye.scene.complete && pEye.scene.naturalWidth > 0) {
        const zBg = world.reducedMotion ? 1 : 1 + zoomT * 0.04;
        const zMid = world.reducedMotion ? 1 : 1 + zoomT * 0.14;
        const zNear = world.reducedMotion ? 1 : 1 + zoomT * 0.24;
        const drawZoomed = (img: HTMLImageElement | null, z: number) => {
          if (!img || !img.complete || img.naturalWidth <= 0) return;
          const dw = Math.round(w * z);
          const dh = Math.round(h * z);
          ctx.drawImage(
            img,
            Math.round((w - dw) / 2),
            Math.round((h - dh) / 2),
            dw,
            dh,
          );
        };
        drawZoomed(pEye.scene, zBg);
        drawZoomed(pEye.mid, zMid);
        drawZoomed(pEye.near, zNear);
      } else {
        const tierBGesture = atlas.tierBImages.iSeeYouGesture;
        const gestureImg: CanvasImageSource =
          tierBGesture && tierBGesture.complete && tierBGesture.naturalWidth > 0
            ? tierBGesture
            : atlas.comics.iSeeYouGesture;
        ctx.drawImage(gestureImg, 0, 0, w, h);
      }
    }
  }

  private renderClash2DArena(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    world: RenderableWorld,
    w: number,
    h: number,
  ): void {
    const clash = world.clash;
    const isVictoryFreeze = world.phase === "MISSION_COMPLETED";

    ctx.save();

    // Dynamic 12-degree Dutch-Angle Kick Zoom (1.2x scale) on 50%/75%/100% crossings
    if (!world.reducedMotion && clash && clash.dutchAngleTimerMs > 0) {
      const k = clash.dutchAngleTimerMs / 260;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(((12 * Math.PI) / 180) * k);
      ctx.scale(1 + 0.2 * k, 1 + 0.2 * k);
      ctx.translate(-w / 2, -h / 2);
    }

    // 1. Synthwave Sky behind Storefronts + Bazaar Arena Parallax Backdrop
    ctx.fillStyle = PALETTE.SYNTH_PURPLE;
    ctx.fillRect(0, 0, w, h);
    const arenaLayers = atlas.parallaxLayers.bazaarArena;
    if (
      arenaLayers?.scene &&
      arenaLayers.scene.complete &&
      arenaLayers.scene.naturalWidth > 0
    ) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.drawImage(arenaLayers.scene, 0, 0, w, h);
      ctx.restore();
    }

    // 2. Ordered 2D Bazaar Storefronts matching Ref 06 (ELECTRONICS REPAIR + SWEET SHOP Marigolds)
    const tileW = Math.round(w * 0.44);
    const tileH = Math.round(h * 0.78);
    const groundY = Math.round(h * 0.86);
    const scrollX =
      (world.animTimeMs * 0.032) % (tileW * ARENA_FACADE_ORDER.length);

    for (let i = 0; i < ARENA_FACADE_ORDER.length + 3; i++) {
      const kind = ARENA_FACADE_ORDER[i % ARENA_FACADE_ORDER.length];
      const fx = Math.round(i * tileW - scrollX);
      if (fx + tileW < -10 || fx > w + 10) continue;
      ctx.drawImage(atlas.storefronts[kind], fx, groundY - tileH, tileW, tileH);
    }

    // Road asphalt strip + dusk magenta horizon divider
    ctx.fillStyle = PALETTE.ASPHALT_DARK;
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = PALETTE.HOT_MAGENTA;
    ctx.fillRect(0, groundY, w, 2);

    // Street bystanders watching along right sidewalk edge (Ref 06)
    const crowdStrip = atlas.spriteStrips.bystanders;
    const pedTick = Math.floor((world.animTimeMs / 240) % 4);
    if (
      !this.drawStripFrame(
        ctx,
        crowdStrip,
        pedTick,
        w - 66,
        groundY - 52,
        34,
        52,
      )
    ) {
      ctx.drawImage(
        atlas.collectibles.pedestrianFrames[0],
        w - 58,
        groundY - 46,
        26,
        46,
      );
    }
    if (
      !this.drawStripFrame(
        ctx,
        crowdStrip,
        (pedTick + 2) % 4,
        w - 34,
        groundY - 54,
        36,
        54,
      )
    ) {
      ctx.drawImage(
        atlas.collectibles.pedestrianFrames[1],
        w - 30,
        groundY - 48,
        28,
        48,
      );
    }

    // 3. In-world Parallax Kinetic Pixel Lyrics (Ref 06: bold cyan AHAHAH & yellow AATHI IVA)
    ctx.save();
    ctx.font = 'bold 26px "Press Start 2P", monospace';
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.INK_BLACK;
    const lyricShift = Math.round((world.animTimeMs * 0.085) % (w + 220));
    const ahahX = w - lyricShift;
    const ahahY = Math.round(h * 0.39);
    ctx.strokeText("AHAHAH", ahahX, ahahY);
    ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
    ctx.fillText("AHAHAH", ahahX, ahahY);

    const aathiX = Math.round((lyricShift * 0.85) % (w + 220)) - 170;
    const aathiY = Math.round(h * 0.67);
    ctx.strokeText("AATHI IVA", aathiX, aathiY);
    ctx.fillStyle = PALETTE.ACID_YELLOW;
    ctx.fillText("AATHI IVA", aathiX, aathiY);
    ctx.restore();

    // Accent Bitcoin & Angry Emoji visual rhythm cues from Ref 06
    const btcFrame = Math.floor((world.animTimeMs / 95) % 6);
    const emojiFrame = Math.floor((world.animTimeMs / 110) % 4);
    ctx.drawImage(
      atlas.collectibles.bitcoinFrames[btcFrame],
      Math.round(w * 0.5 - 16),
      Math.round(h * 0.34),
      32,
      32,
    );
    ctx.drawImage(
      atlas.collectibles.angryEmojiBob[emojiFrame],
      Math.round(w * 0.68),
      groundY - 46,
      44,
      38,
    );

    // 4. Horizontal Pink/White Speed-Blur Streaks (Ref 05)
    if (!world.reducedMotion) {
      ctx.save();
      for (let i = 0; i < 8; i++) {
        const sy = Math.round(((i * 31 + 45) % (h - 50)) + 20);
        const sx = Math.round(
          ((world.animTimeMs * (0.4 + i * 0.05) + i * 73) % (w + 120)) - 120,
        );
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = i % 2 === 0 ? PALETTE.ARCADE_PINK : PALETTE.PURE_WHITE;
        ctx.fillRect(sx, sy, 84, 2);
      }
      ctx.restore();
    }

    // 5. Fighters (Player vs Easwaran) — normalized Blender combat strips with Tier-A fallback
    const gaugeRatio = clash ? clash.gauge / 100 : 0.5;
    const hitCount = clash ? clash.hitCount : 0;
    const playerCombatSet =
      clash && clash.whiteOutlineTimerMs > 0
        ? atlas.sprites[world.player.character].combat2DWhite
        : atlas.sprites[world.player.character].combat2D;
    const playerStrip =
      world.player.character === "MAYA"
        ? atlas.spriteStrips.mayaCombat2D
        : atlas.spriteStrips.inbarajCombat2D;
    const playerStripIdx = hitCount % 2 === 0 ? 4 : 5; // crisp windup / punch impact alternation!
    const playerFrame = playerCombatSet[hitCount % playerCombatSet.length];
    const villainStrip = atlas.spriteStrips.easwaranCombat2D;
    const villainStripIdx =
      world.clashWinnerIsPlayer || isVictoryFreeze
        ? 7
        : hitCount % 2 === 0
          ? 0
          : 4;
    const villainFrame =
      world.clashWinnerIsPlayer || isVictoryFreeze
        ? atlas.easwaran.combat2D[3]
        : atlas.easwaran.combat2D[hitCount % 3];

    const centerX = Math.round(w * (0.36 + gaugeRatio * 0.24));
    const pw = 64;
    const ph = 96;
    const playerX = Math.round(centerX - pw - 6);
    const villainX = Math.round(centerX + 4 + (isVictoryFreeze ? 46 : 0));

    const playerHitRim = Boolean(clash && clash.whiteOutlineTimerMs > 0);
    ctx.save();
    if (playerHitRim) {
      ctx.shadowColor = PALETTE.PURE_WHITE;
      ctx.shadowBlur = 10;
    }
    const usedPlayerStrip = this.drawStripFrame(
      ctx,
      playerStrip,
      playerStripIdx,
      playerX,
      groundY - ph,
      pw,
      ph,
    );
    ctx.restore();
    if (!usedPlayerStrip) {
      ctx.drawImage(playerFrame, playerX, groundY - ph, pw, ph);
      drawSecondaryMotionAndRim(
        ctx,
        world.player.character,
        playerX,
        groundY - ph,
        pw,
        ph,
        world.animTimeMs,
        playerHitRim ? "CLASH_2D" : "NONE",
      );
    }
    ctx.save();
    ctx.translate(villainX + pw, groundY - ph);
    ctx.scale(-1, 1);
    if (
      !this.drawStripFrame(ctx, villainStrip, villainStripIdx, 0, 0, pw, ph)
    ) {
      ctx.restore();
      ctx.drawImage(villainFrame, villainX, groundY - ph, pw, ph);
    } else {
      ctx.restore();
    }

    // Wave 2+ Clash Counter-Telegraph crimson warning ring & directional prompt
    if (world.clashCounter?.active) {
      ctx.save();
      ctx.strokeStyle = PALETTE.HERO_CRIMSON;
      ctx.lineWidth = 4;
      const r = Math.max(
        12,
        Math.round((world.clashCounter.remainingMs / 650) * 44),
      );
      ctx.beginPath();
      ctx.arc(villainX + pw * 0.5, groundY - ph * 0.5, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(13, 10, 20, 0.9)";
      ctx.fillRect(Math.round(w * 0.2), 18, Math.round(w * 0.6), 34);
      ctx.strokeStyle = PALETTE.HERO_CRIMSON;
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(w * 0.2), 18, Math.round(w * 0.6), 34);
      ctx.font = 'bold 11px "Press Start 2P", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = PALETTE.ACID_YELLOW;
      ctx.fillText(
        world.clashCounter.prompt === "DUCK"
          ? "COUNTER: DUCK [S / ↓]!"
          : "COUNTER: LEFT [A / ←]!",
        Math.round(w * 0.5),
        40,
      );
      ctx.restore();
    }

    ctx.restore();

    // 6. Monochrome Purple Victory Freeze (Story Mode MISSION COMPLETED)
    if (isVictoryFreeze) {
      ctx.save();
      ctx.globalAlpha = 0.58;
      ctx.fillStyle = PALETTE.DEEP_PURPLE;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  private renderBonus2DArena(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    world: RenderableWorld,
    w: number,
    h: number,
  ): void {
    const bonus = world.bonus2D!;
    ctx.save();

    if (!world.reducedMotion && bonus.dutchAngleMs > 0) {
      const k = bonus.dutchAngleMs / 220;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(((12 * Math.PI) / 180) * k);
      ctx.scale(1 + 0.16 * k, 1 + 0.16 * k);
      ctx.translate(-w / 2, -h / 2);
    }

    ctx.fillStyle = PALETTE.SYNTH_PURPLE;
    ctx.fillRect(0, 0, w, h);

    const tileW = Math.round(w * 0.48);
    const tileH = Math.round(h * 0.72);
    const groundY = Math.round(h * 0.84);
    const camX = Math.max(0, bonus.playerX - w * 0.25);

    const bArena = atlas.parallaxLayers.bazaarArena;
    if (
      bArena?.scene &&
      bArena.scene.complete &&
      bArena.scene.naturalWidth > 0
    ) {
      ctx.save();
      ctx.globalAlpha = 0.58;
      ctx.drawImage(
        bArena.scene,
        -Math.round((camX * 0.12) % 48),
        0,
        w + 48,
        groundY,
      );
      if (bArena.mid && bArena.mid.complete && bArena.mid.naturalWidth > 0) {
        ctx.globalAlpha = 0.72;
        ctx.drawImage(
          bArena.mid,
          -Math.round((camX * 0.25) % 80),
          0,
          w + 80,
          groundY,
        );
      }
      ctx.restore();
    }

    // 1:1 Ref 05 Ordered Storefronts
    const streetMap: Record<
      (typeof REF05_STREET_ORDER)[number],
      ShopfrontKind
    > = {
      "TEXTILE SHOP": "TEXTILE_SHOP",
      "ELECTRONICS REPAIR": "ELECTRONICS_REPAIR",
      "MARIGOLD SWEET SHOP": "SWEET_SHOP",
      "TEA STALL": "TEA_STALL",
      "PARKED AUTO-RICKSHAW": "SHUTTERED_TERRACOTTA",
      "PROVISION STORE": "PROVISION_STORE",
      "HARDWARE STORE": "HARDWARE_STORE",
    };

    for (let i = 0; i < REF05_STREET_ORDER.length; i++) {
      const fx = Math.round(i * tileW * 1.15 - camX);
      if (fx + tileW < -20 || fx > w + 20) continue;
      const kind = streetMap[REF05_STREET_ORDER[i]];
      ctx.drawImage(atlas.storefronts[kind], fx, groundY - tileH, tileW, tileH);
      if (REF05_STREET_ORDER[i] === "PARKED AUTO-RICKSHAW") {
        const autoTick = Math.floor((world.animTimeMs / 160) % 2);
        if (
          !this.drawStripFrame(
            ctx,
            atlas.spriteStrips.autoRickshaw,
            autoTick,
            fx + 20,
            groundY - 56,
            78,
            56,
          )
        ) {
          ctx.drawImage(
            atlas.collectibles.autoRickshaw,
            fx + 24,
            groundY - 48,
            68,
            48,
          );
        }
      }
    }

    ctx.fillStyle = PALETTE.ASPHALT_DARK;
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = PALETTE.HOT_MAGENTA;
    ctx.fillRect(0, groundY, w, 2);

    // Parallax Kinetic Lyrics (Ref 05)
    ctx.save();
    ctx.font = 'bold 24px "Press Start 2P", monospace';
    ctx.strokeStyle = PALETTE.INK_BLACK;
    ctx.lineWidth = 4;
    const lyricX = Math.round(w - ((camX * 0.6) % (w + 180)));
    ctx.strokeText("AHAHAH", lyricX, Math.round(h * 0.34));
    ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
    ctx.fillText("AHAHAH", lyricX, Math.round(h * 0.34));
    ctx.strokeText(
      "AATHI IVA",
      Math.round(lyricX * 0.65),
      Math.round(h * 0.62),
    );
    ctx.fillStyle = PALETTE.ACID_YELLOW;
    ctx.fillText("AATHI IVA", Math.round(lyricX * 0.65), Math.round(h * 0.62));
    ctx.restore();

    // Elevated Bitcoin Coin Arcs
    const btcFrame = Math.floor((world.animTimeMs / 95) % 6);
    for (const coin of bonus.coins) {
      if (coin.collected) continue;
      const sx = Math.round(coin.x - camX);
      if (sx < -24 || sx > w + 24) continue;
      const sy = Math.round((coin.y / 240) * groundY);
      ctx.drawImage(
        atlas.collectibles.bitcoinFrames[btcFrame],
        sx - 12,
        sy - 12,
        24,
        24,
      );
    }

    // Angry Orange Emoji & Thumbs-Down Enemies
    const emojiFrame = Math.floor((world.animTimeMs / 110) % 4);
    for (const enemy of bonus.enemies) {
      if (enemy.defeated) continue;
      const sx = Math.round(enemy.x - camX);
      if (sx < -40 || sx > w + 40) continue;
      const sy = Math.round((enemy.y / 240) * groundY);
      ctx.drawImage(
        atlas.collectibles.angryEmojiBob[emojiFrame],
        sx - 18,
        sy - 34,
        36,
        32,
      );
    }

    // Glowing White Trophy Cup (END POINT) outside HARDWARE STORE
    const trophyX = Math.round(bonus.endPointX - camX);
    if (trophyX > -30 && trophyX < w + 30) {
      ctx.save();
      if (
        !this.drawStripFrame(
          ctx,
          atlas.spriteStrips.trophyCup,
          0,
          trophyX - 24,
          groundY - 48,
          48,
          48,
        )
      ) {
        ctx.fillStyle = PALETTE.PURE_WHITE;
        ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
        ctx.lineWidth = 2;
        ctx.fillRect(trophyX - 12, groundY - 42, 24, 22);
        ctx.strokeRect(trophyX - 12, groundY - 42, 24, 22);
        ctx.fillRect(trophyX - 4, groundY - 20, 8, 12);
        ctx.fillRect(trophyX - 10, groundY - 8, 20, 8);
      }
      ctx.font = 'bold 7px "Press Start 2P", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = PALETTE.ACID_YELLOW;
      ctx.fillText("END POINT", trophyX, groundY - 52);
      ctx.restore();
    }

    // Side-scrolling Runner Hero + Sticker-Cutout Rim on Dropkick
    const px = Math.round(bonus.playerX - camX);
    const py = Math.round((bonus.playerY / 240) * groundY);
    const pSet =
      bonus.kickTimerMs > 0
        ? atlas.sprites[world.player.character].combat2DWhite
        : atlas.sprites[world.player.character].combat2D;
    const pStrip =
      world.player.character === "MAYA"
        ? atlas.spriteStrips.mayaCombat2D
        : atlas.spriteStrips.inbarajCombat2D;
    const pStripIdx =
      bonus.kickTimerMs > 0
        ? 5
        : bonus.playerY < 190
          ? 6
          : 1 + Math.floor((world.animTimeMs / 95) % 3);
    const pFrame = pSet[Math.floor((world.animTimeMs / 90) % pSet.length)];
    ctx.save();
    if (bonus.kickTimerMs > 0) {
      ctx.shadowColor = PALETTE.PURE_WHITE;
      ctx.shadowBlur = 10;
    }
    const usedBonusStrip = this.drawStripFrame(
      ctx,
      pStrip,
      pStripIdx,
      px - 26,
      py - 72,
      52,
      72,
    );
    ctx.restore();
    if (!usedBonusStrip) {
      ctx.drawImage(pFrame, px - 24, py - 68, 48, 68);
      drawSecondaryMotionAndRim(
        ctx,
        world.player.character,
        px - 24,
        py - 68,
        48,
        68,
        world.animTimeMs,
        bonus.kickTimerMs > 0 ? "CLASH_2D" : "OVERDRIVE",
      );
    }

    ctx.restore();

    if (bonus.completed) {
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.fillStyle = PALETTE.DEEP_PURPLE;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.font = 'bold 20px "Press Start 2P", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = PALETTE.ACID_YELLOW;
      ctx.fillText("BONUS CLEARED!", Math.round(w / 2), Math.round(h * 0.46));
      ctx.font = 'bold 10px "Press Start 2P", monospace';
      ctx.fillStyle = PALETTE.PURE_WHITE;
      ctx.fillText(
        "+1.5 HEARTS RESTORED",
        Math.round(w / 2),
        Math.round(h * 0.56),
      );
      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = 1 - p.lifeMs / p.maxLifeMs;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }
  }

  private renderBeatVisualizer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    beatPhase: number,
  ): void {
    const bars = 12;
    const bw = Math.floor(w / (bars * 2));
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < bars; i++) {
      const amp =
        6 +
        Math.round(Math.abs(Math.sin(beatPhase * Math.PI * 2 + i * 0.55)) * 18);
      ctx.fillStyle = i % 2 === 0 ? PALETTE.ELECTRIC_CYAN : PALETTE.HOT_MAGENTA;
      ctx.fillRect(10 + i * (bw * 2), h - amp - 4, bw, amp);
    }
    ctx.restore();
  }

  private renderRgbGlitchBands(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    animTimeMs: number,
  ): void {
    ctx.save();
    const bandCount = this.glitchBandOffsets.length;
    const bandH = Math.ceil(h / bandCount);
    const phase = Math.floor(animTimeMs / 35);
    for (let i = 0; i < bandCount; i++) {
      const shift = this.glitchBandOffsets[(i + phase) % bandCount];
      ctx.globalAlpha = 0.24;
      ctx.fillStyle =
        i % 2 === 0 ? PALETTE.ELECTRIC_CYAN : PALETTE.HERO_CRIMSON;
      ctx.fillRect(shift, i * bandH, w, 4);
    }
    ctx.restore();
  }

  private renderReducedFlashPulse(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
    ctx.lineWidth = 8;
    ctx.globalAlpha = 0.75;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.restore();
  }

  private renderNegativeGlitchFlash(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    w: number,
    h: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = PALETTE.PURE_WHITE;
    ctx.fillRect(0, 0, w, h);
    if (atlas.comics.benDayCyan) {
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = atlas.comics.benDayCyan;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
