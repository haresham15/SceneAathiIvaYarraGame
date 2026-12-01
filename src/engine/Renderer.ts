import type { GameAssetAtlas } from "../art/AtlasBaker";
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
import {
  computeEaswaranZ,
  projectPoint,
  type ProjectedPoint,
} from "./PerspectiveMath";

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
  animTimeMs: number;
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
  ): void {
    ctx.imageSmoothingEnabled = false;
    const w = cfg.width;
    const h = cfg.height;

    ctx.save();

    // Trauma-based camera micro-shake (summed incommensurate sines, never Math.random)
    if (!world.reducedMotion && world.shakeTrauma > 0.001) {
      const shake = world.shakeTrauma * world.shakeTrauma;
      const t = world.shakeTimeSec * 30;
      const ox = Math.round(
        6 * shake * (0.6 * Math.sin(t * 1.7) + 0.4 * Math.sin(t * 2.3)),
      );
      const oy = Math.round(
        4 * shake * (0.6 * Math.sin(t * 1.3) + 0.4 * Math.sin(t * 2.9)),
      );
      ctx.translate(ox, oy);
    }

    if (world.phase === "AATHIRAM_CLIMAX" && world.aathiram) {
      this.renderAathiramClimax(ctx, atlas, world, w, h);
    } else if (
      world.phase === "CLASH_2D" ||
      world.phase === "WAVE_CHECKPOINT" ||
      world.phase === "MISSION_COMPLETED" ||
      (world.phase === "PAUSED" && world.clash !== null)
    ) {
      this.renderClash2DArena(ctx, atlas, world, w, h);
    } else {
      this.renderChase3D(ctx, atlas, world, cfg);
    }

    this.renderParticles(ctx);

    if (world.beatVisualizerEnabled) {
      this.renderBeatVisualizer(ctx, w, h, world.beatPhase);
    }

    // Horizontal RGB Chromatic Glitch Slice (60-100ms, 4-12px scan band shifts)
    if (!world.reducedMotion && world.rgbSliceMs > 0) {
      this.renderRgbGlitchBands(ctx, w, h, world.animTimeMs);
    }

    // Full-screen Cyan-White Negative Glitch Flash (50ms)
    if (!world.reducedMotion && world.negativeFlashMs > 0) {
      this.renderNegativeGlitchFlash(ctx, atlas, w, h);
    }

    // Optional CRT TV Hardware Shader (18% opacity scanlines + curvature bezel)
    if (world.crtEnabled) {
      ctx.save();
      if (!this.cachedCrtPattern) {
        this.cachedCrtPattern = ctx.createPattern(
          atlas.comics.crtScanlines,
          "repeat",
        );
      }
      if (w >= h) {
        ctx.drawImage(atlas.comics.crtScanlines, 0, 0, w, h);
      } else if (this.cachedCrtPattern) {
        ctx.fillStyle = this.cachedCrtPattern;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.drawImage(atlas.comics.crtScanlines, 0, 0, w, h);
      }
      ctx.restore();
    }

    ctx.restore();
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

    // 1. Synthwave Sky (cached per viewport/modifier)
    const skyKey = `${w}x${cfg.horizonY}:${isNightNeon ? 1 : 0}`;
    if (!this.cachedSkyGrad || this.cachedSkyKey !== skyKey) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, cfg.horizonY);
      skyGrad.addColorStop(0, isNightNeon ? "#1A0430" : PALETTE.DARK_PURPLE);
      skyGrad.addColorStop(
        0.55,
        isNightNeon ? PALETTE.DEEP_PURPLE : PALETTE.SYNTH_PURPLE,
      );
      skyGrad.addColorStop(1, PALETTE.HOT_MAGENTA);
      this.cachedSkyGrad = skyGrad;
      this.cachedSkyKey = skyKey;
    }
    ctx.fillStyle = this.cachedSkyGrad;
    ctx.fillRect(0, 0, w, cfg.horizonY + 2);

    // 2. Glowing Magenta Halftone Horizon Lights + Distant Blocky Skyline (Ref 06)
    if (atlas.comics.benDayMagenta) {
      ctx.save();
      ctx.globalAlpha = isNightNeon ? 0.52 : 0.35;
      ctx.fillStyle = atlas.comics.benDayMagenta;
      ctx.fillRect(0, Math.max(0, cfg.horizonY - 56), w, 56);
      ctx.restore();
    }

    // Glowing radial horizon halo behind vanishing point (cached per viewport)
    const haloRadius = Math.round(w * 0.24);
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
      haloGrad.addColorStop(0, "rgba(255, 46, 126, 0.85)");
      haloGrad.addColorStop(0.55, "rgba(255, 0, 170, 0.35)");
      haloGrad.addColorStop(1, "rgba(42, 8, 69, 0)");
      this.cachedHaloGrad = haloGrad;
      this.cachedHaloKey = haloKey;
    }
    ctx.fillStyle = this.cachedHaloGrad;
    ctx.fillRect(cfg.vpX - haloRadius, 0, haloRadius * 2, cfg.horizonY + 8);

    // Blocky dark purple skyline silhouettes
    ctx.fillStyle = PALETTE.DARK_PURPLE;
    for (let i = -5; i <= 5; i++) {
      if (i === 0) continue;
      const bx = Math.round(cfg.vpX + i * (w * 0.085));
      const bw = Math.round(w * 0.07);
      const bh = 18 + ((Math.abs(i) * 19) % 34);
      ctx.fillRect(bx - Math.floor(bw / 2), cfg.horizonY - bh, bw, bh);
    }

    // 3. Isometric Elevated Top-Down Asphalt, Raised Sidewalks & Paving Grid
    ctx.fillStyle = PALETTE.ASPHALT_DARK;
    ctx.fillRect(0, cfg.horizonY, w, h - cfg.horizonY);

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
    const sideFarLx = projectPoint(
      -cfg.wallOffsetX,
      0.22,
      120,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideFarLy = this.scratchProj.screenY;
    const sideCurbFarLx = projectPoint(
      -cfg.roadHalfWidth,
      0.22,
      120,
      cfg,
      this.scratchProjB,
    ).screenX;
    const sideNearLx = projectPoint(
      -cfg.wallOffsetX,
      0.22,
      -1.2,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideNearLy = this.scratchProj.screenY;
    const sideCurbNearLx = projectPoint(
      -cfg.roadHalfWidth,
      0.22,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;

    ctx.fillStyle = "#3A164A";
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

    const sideFarRx = projectPoint(
      cfg.wallOffsetX,
      0.22,
      120,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideCurbFarRx = projectPoint(
      cfg.roadHalfWidth,
      0.22,
      120,
      cfg,
      this.scratchProjB,
    ).screenX;
    const sideNearRx = projectPoint(
      cfg.wallOffsetX,
      0.22,
      -1.2,
      cfg,
      this.scratchProj,
    ).screenX;
    const sideCurbNearRx = projectPoint(
      cfg.roadHalfWidth,
      0.22,
      -1.2,
      cfg,
      this.scratchProjB,
    ).screenX;

    ctx.fillStyle = "#301242";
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
    ctx.fillStyle = "#24103F";
    ctx.beginPath();
    ctx.moveTo(farLx, farLy);
    ctx.lineTo(farRx, farLy);
    ctx.lineTo(nearRx, nearLy);
    ctx.lineTo(nearLx, nearLy);
    ctx.closePath();
    ctx.fill();

    // Transverse isometric street paver seams (reinforces top-down angle & speed)
    ctx.strokeStyle = "#33165C";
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

    // Glowing cyan road curbs & perspective lane stripes
    ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sideCurbFarLx, sideFarLy);
    ctx.lineTo(sideCurbNearLx, sideNearLy);
    ctx.moveTo(sideCurbFarRx, sideFarLy);
    ctx.lineTo(sideCurbNearRx, sideNearLy);
    ctx.stroke();

    const dividerL = (cfg.lanes[0] + cfg.lanes[1]) * 0.5;
    const dividerR = (cfg.lanes[1] + cfg.lanes[2]) * 0.5;
    ctx.strokeStyle = PALETTE.ASPHALT_STRIPE;
    ctx.lineWidth = 1.5;
    const dashPhase = world.scrollDistanceM % 8;
    for (let d = 0; d < 15; d++) {
      const z0 = 2 + d * 8 - dashPhase;
      const z1 = z0 + 4;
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

    // 4. Maya Holographic Cyan Lane Pings lying flat on isometric ground plane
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
      ctx.strokeStyle = ping.glitched
        ? PALETTE.HOT_MAGENTA
        : PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = 2;
      for (let c = 0; c < 3; c++) {
        const cz = ping.z + c * 3.0;
        const pL = projectPoint(laneX - 0.72, 0.04, cz, cfg, this.scratchProj);
        const pTip = projectPoint(
          laneX,
          0.04,
          cz + 1.8,
          cfg,
          this.scratchProjB,
        );
        const pR = projectPoint(laneX + 0.72, 0.04, cz, cfg, this.scratchProjC);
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
      if (s.z >= -14 && s.z <= 120) {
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
          );
          break;
        }
        case "COIN": {
          const coin = world.coins[item.index];
          const coinX = cfg.lanes[coin.lane + 1];
          const groundP = projectPoint(
            coinX,
            0,
            coin.z,
            cfg,
            this.scratchProjB,
          );
          const p = projectPoint(
            coinX,
            coin.worldY,
            coin.z,
            cfg,
            this.scratchProj,
          );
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
          this.drawObstacle(ctx, atlas, obs, cfg, world.animTimeMs);
          break;
        }
        case "EASWARAN": {
          const weaveX =
            Math.sin(world.animTimeMs * 0.0028) * (cfg.lanes[2] * 0.65);
          const p = projectPoint(weaveX, 0, easwaranZ, cfg, this.scratchProj);
          const frameIdx = Math.floor((world.animTimeMs / 90) % 6);
          const sprite =
            world.distanceRemainingM < 45 &&
            Math.floor(world.animTimeMs / 260) % 4 === 0
              ? atlas.easwaran.tauntToss[Math.floor(world.animTimeMs / 130) % 2]
              : atlas.easwaran.rearRun[frameIdx];
          const dw = Math.max(8, Math.round((sprite.width * p.scale) / 68));
          const dh = Math.max(12, Math.round((sprite.height * p.scale) / 68));
          ctx.save();
          ctx.globalAlpha = 0.42;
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
          break;
        }
        case "PLAYER": {
          this.drawPlayer3D(ctx, atlas, world.player, cfg, world.animTimeMs);
          break;
        }
      }
    }

    // 6. Diagonal Cyan Vanishing-Point Speed Beams (Ref 06, doubled in Overdrive)
    if (!world.reducedMotion) {
      const overdrive = world.player.overdriveTimerMs > 0;
      const beamCount = overdrive ? MAX_BEAMS : 12;
      ctx.save();
      ctx.strokeStyle = overdrive ? PALETTE.ACID_YELLOW : PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = overdrive ? 2 : 1.5;
      for (let i = 0; i < beamCount; i++) {
        const angle = this.beamAngles[i] + ((world.animTimeMs * 0.0005) % 0.25);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const innerR =
          38 + ((i * 17 + Math.floor(world.animTimeMs * 0.18)) % 95);
        const outerR = Math.max(w, h) * 0.85;
        ctx.globalAlpha = i % 3 === 0 ? 0.68 : 0.34;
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
  ): void {
    const bobY =
      obs.height === "HIGH"
        ? 1.35 + Math.sin(animTimeMs * 0.008 + obs.bobPhase) * 0.14
        : 0;
    const p = projectPoint(obs.worldX, bobY, obs.z, cfg, this.scratchProj);

    let sprite: HTMLCanvasElement;
    let denom = 42;
    switch (obs.kind) {
      case "ANGRY_EMOJI_PAIR": {
        const f = Math.floor((animTimeMs / 110 + obs.id) % 4);
        sprite = atlas.collectibles.angryEmojiBob[f];
        denom = 76;
        break;
      }
      case "PARKED_AUTO":
      case "MOVING_AUTO":
        sprite = atlas.collectibles.autoRickshaw;
        denom = 38;
        break;
      case "SPICE_SACKS":
        sprite = atlas.collectibles.spiceSacks;
        denom = 42;
        break;
      case "PEDESTRIAN":
        sprite =
          atlas.collectibles.pedestrianFrames[
            Math.floor((animTimeMs / 180) % 2)
          ];
        denom = 80;
        break;
      case "CAMEO_BLOCKER": {
        const tierBCameo = atlas.tierBImages.loungingMaya;
        if (tierBCameo && tierBCameo.complete && tierBCameo.naturalWidth > 0) {
          const dwC = Math.max(8, Math.round((200 * p.scale) / 115));
          const dhC = Math.max(6, Math.round((110 * p.scale) / 115));
          ctx.drawImage(
            tierBCameo,
            Math.round(p.screenX - dwC / 2),
            Math.round(p.screenY - dhC),
            dwC,
            dhC,
          );
          return;
        }
        sprite = atlas.comics.loungingMayaCameo;
        denom = 115;
        break;
      }
    }

    const dw = Math.max(6, Math.round((sprite.width * p.scale) / denom));
    const dh = Math.max(6, Math.round((sprite.height * p.scale) / denom));

    // Ground shadow for all obstacles to anchor height in isometric view
    const groundP = projectPoint(obs.worldX, 0, obs.z, cfg, this.scratchProjB);
    ctx.save();
    ctx.globalAlpha = obs.height === "HIGH" ? 0.42 : 0.48;
    ctx.fillStyle = PALETTE.INK_BLACK;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(groundP.screenX),
      Math.round(groundP.screenY),
      Math.max(4, Math.round(dw * 0.44)),
      Math.max(2, Math.round(dw * 0.15)),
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

  private drawIsometricStorefront(
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    kind: ShopfrontKind,
    slotZ: number,
    cfg: PerspectiveConfig,
    isLeft: boolean,
    mirrorX: boolean,
  ): void {
    const shopDepthZ = 17.5;
    const zNear = Math.max(0.45, slotZ);
    const zFar = slotZ + shopDepthZ;
    if (zFar <= 0.5) return;

    const wallX = isLeft ? -cfg.wallOffsetX : cfg.wallOffsetX;
    const outerX = isLeft ? wallX - 3.4 : wallX + 3.4;
    const baseY = 0.22;
    const roofY = 3.05;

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

    // 2. Front End-Wall facing the camera at zNear with brick course & parapet shadow
    const fOuterBot = projectPoint(outerX, baseY, zNear, cfg, this.scratchProj);
    const fInnerBot = projectPoint(wallX, baseY, zNear, cfg, this.scratchProjB);
    ctx.fillStyle = isLeft ? PALETTE.BAZAAR_TERRACOTTA_DARK : "#24163D";
    ctx.beginPath();
    ctx.moveTo(rAx, rAy);
    ctx.lineTo(rBx, rBy);
    ctx.lineTo(fInnerBot.screenX, fInnerBot.screenY);
    ctx.lineTo(fOuterBot.screenX, fOuterBot.screenY);
    ctx.closePath();
    ctx.fill();

    // Decorative masonry stripes & dark outline on Front End-Wall
    ctx.strokeStyle = PALETTE.INK_BLACK;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = isLeft ? "#6E2E1D" : "#37215C";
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

    // 3. Street-Facing Horizontal 2D Facade (perspective slices along wallX)
    const uStart = (zNear - slotZ) / shopDepthZ;
    const SLICES = zNear < 14 ? 8 : zNear < 40 ? 4 : 2;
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
  }

  private drawPlayer3D(
    ctx: CanvasRenderingContext2D,
    atlas: GameAssetAtlas,
    player: PlayerState,
    cfg: PerspectiveConfig,
    animTimeMs: number,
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

    const groundP = projectPoint(
      player.laneVisualX,
      0,
      2.0,
      cfg,
      this.scratchProjB,
    );
    const bodyP = projectPoint(
      player.laneVisualX,
      player.y,
      2.0,
      cfg,
      this.scratchProj,
    );

    const dw = Math.round((sprite.width * bodyP.scale) / 66);
    const dh = Math.round((sprite.height * bodyP.scale) / 66);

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

    // Overdrive Gold+Cyan double aura
    if (player.overdriveTimerMs > 0) {
      ctx.save();
      ctx.strokeStyle = PALETTE.ACID_YELLOW;
      ctx.lineWidth = 2;
      ctx.strokeRect(
        Math.round(bodyP.screenX - dw / 2 - 2),
        Math.round(bodyP.screenY - dh - 2),
        dw + 4,
        dh + 4,
      );
      ctx.restore();
    }

    ctx.drawImage(
      sprite,
      Math.round(bodyP.screenX - dw / 2),
      Math.round(bodyP.screenY - dh),
      dw,
      dh,
    );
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
      // 3-lane blockade of vintage cars + cyan lock-on reticle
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
      // Cyan Lock-On Reticle on center car
      const r = Math.round(28 - (seq.elapsedMs / 500) * 8);
      ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = 2;
      ctx.strokeRect(xs[1] - r, yBase + Math.floor(carH / 2) - r, r * 2, r * 2);
    } else if (seq.subPhase === "CAR_ROOF_VAULT") {
      // Hero vaults onto center car roof as camera whips upward
      const t = (seq.elapsedMs - 500) / 1300;
      ctx.fillStyle = PALETTE.SYNTH_PURPLE;
      ctx.fillRect(0, 0, w, h);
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
    } else if (seq.subPhase === "I_FEEL_IT") {
      const tierBCar = atlas.tierBImages.carRoofInba;
      const carImg: CanvasImageSource =
        tierBCar && tierBCar.complete && tierBCar.naturalWidth > 0
          ? tierBCar
          : atlas.comics.carRoofInba;
      ctx.drawImage(carImg, 0, 0, w, h);
      // Dark purple halftone vignette tightening
      ctx.save();
      ctx.globalAlpha = 0.35 + seq.beatRingProgress * 0.25;
      ctx.strokeStyle = PALETTE.DARK_PURPLE;
      ctx.lineWidth = Math.round(24 + seq.beatRingProgress * 22);
      ctx.strokeRect(0, 0, w, h);
      ctx.restore();

      // Converging cyan beat-drop ring cue
      const maxR = Math.min(w, h) * 0.44;
      const curR = Math.max(8, Math.round(maxR * (1 - seq.beatRingProgress)));
      ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(Math.round(w / 2), Math.round(h / 2), curR, 0, Math.PI * 2);
      ctx.stroke();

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
      // I_SEE_YOU_DROP (3.35s - 3.45s)
      const tierBGesture = atlas.tierBImages.iSeeYouGesture;
      const gestureImg: CanvasImageSource =
        tierBGesture && tierBGesture.complete && tierBGesture.naturalWidth > 0
          ? tierBGesture
          : atlas.comics.iSeeYouGesture;
      ctx.drawImage(gestureImg, 0, 0, w, h);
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

    // 1. Synthwave Sky behind Storefronts
    ctx.fillStyle = PALETTE.SYNTH_PURPLE;
    ctx.fillRect(0, 0, w, h);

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
    const pedA = atlas.collectibles.pedestrianFrames[0];
    const pedB = atlas.collectibles.pedestrianFrames[1];
    ctx.drawImage(pedA, w - 58, groundY - 46, 26, 46);
    ctx.drawImage(pedB, w - 30, groundY - 48, 28, 48);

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

    // 5. Fighters (Player vs Easwaran)
    const gaugeRatio = clash ? clash.gauge / 100 : 0.5;
    const hitCount = clash ? clash.hitCount : 0;
    const playerCombatSet =
      clash && clash.whiteOutlineTimerMs > 0
        ? atlas.sprites[world.player.character].combat2DWhite
        : atlas.sprites[world.player.character].combat2D;
    const playerFrame = playerCombatSet[hitCount % playerCombatSet.length];
    const villainFrame =
      world.clashWinnerIsPlayer || isVictoryFreeze
        ? atlas.easwaran.combat2D[3]
        : atlas.easwaran.combat2D[hitCount % 3];

    const centerX = Math.round(w * (0.36 + gaugeRatio * 0.24));
    const pw = 64;
    const ph = 96;
    const playerX = Math.round(centerX - pw - 6);
    const villainX = Math.round(centerX + 4 + (isVictoryFreeze ? 46 : 0));

    ctx.drawImage(playerFrame, playerX, groundY - ph, pw, ph);
    ctx.drawImage(villainFrame, villainX, groundY - ph, pw, ph);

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
