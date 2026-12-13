import type { GameAssetAtlas } from "../art/AtlasBaker";
import { PALETTE } from "../art/Palette";
import { AudioEngine } from "../audio/AudioEngine";
import {
  applyMissionProgress,
  applyRunUnlocks,
  type RunMissionEvents,
} from "../progression/MissionEngine";
import {
  calculateEndlessLiveScore,
  calculateTakedownBreakdown,
} from "../progression/ScoringEngine";
import {
  PersistenceService,
  getDailySceneUtcInfo,
} from "../storage/Persistence";
import {
  buildSignedSubmission,
  submitLeaderboardRun,
} from "../storage/LeaderboardClient";
import type {
  CharacterId,
  ChaseTier,
  CoinEntity,
  GameMode,
  GamePhase,
  HudSnapshot,
  LaneIndex,
  LeaderboardTab,
  ObstacleEntity,
  OrientationMode,
  OverwatchPing,
  PerspectiveConfig,
  PlayerProfile,
  PlayerState,
  RunModifier,
  RunSnapshot,
  ScoreBreakdown,
  ShopfrontSlot,
} from "../types/game";
import { AathiramSequencer } from "./AathiramSequencer";
import {
  Mulberry32,
  SCROLL_SPEED_BY_TIER,
  generateBazaarChunk,
} from "./BazaarGenerator";
import {
  createBonusStageState,
  stepBonusStage,
  triggerBonusJump,
  triggerBonusKick,
  type BonusStageState,
} from "./BonusStage2D";
import { ClashController } from "./ClashController";
import {
  createClashCounterState,
  resolveClashCounter,
  shouldTriggerClashCounter,
  startClashCounter,
  type ClashCounterState,
} from "./ClashCounter";
import { CommsDirector } from "./CommsDirector";
import { getChunkCurveSegment } from "./CurveMath";
import {
  advanceDoubleSync,
  canTriggerDoubleSync,
  createDoubleSyncChain,
  type DoubleSyncChain,
  type OverwatchStepAction,
} from "./DoubleSyncChain";
import { HapticsManager } from "./HapticsManager";
import type { InputAction } from "./../types/game";
import {
  createInitialJuiceState,
  evaluateAathiramDropTap,
  stepJuiceState,
  triggerJumpSquash,
  triggerLaneWhip,
  triggerOverdriveHitStop,
  triggerSlamLanding,
  type JuiceState,
} from "./JuiceKinematics";
import { evaluateNearMiss } from "./NearMissDetector";
import {
  evaluateObstacleCollision,
  getPerspectiveConfig,
  projectPoint,
  type ProjectedPoint,
} from "./PerspectiveMath";
import {
  PhysicsController,
  createInitialPlayerState,
} from "./PhysicsController";
import { GameRenderer, type RenderableWorld } from "./Renderer";
import { GhostPlayer, ReplayRecorder } from "./ReplayRecorder";
import {
  advanceTutorialStep,
  createTutorialState,
  type TutorialState,
} from "./TutorialDirector";
import { getWaveAtmosphere } from "../types/v2";

const FIXED_STEP_MS = 1000 / 60;
const MAX_DELTA_CLAMP_MS = 50;
const HUD_THROTTLE_MS = 1000 / 15; // <= 15 Hz
const RESUME_COUNTDOWN_MS = 1800;
const WAVE_CHECKPOINT_MS = 1500;
const WAVE_START_DISTANCE_M = 150;

const ENDLESS_MODIFIERS: readonly RunModifier[] = [
  "STANDARD",
  "RUSH_HOUR",
  "FESTIVAL_BAZAAR",
  "COMMS_STATIC",
  "NIGHT_NEON",
];

function compactInPlace<T>(arr: T[], keep: (item: T) => boolean): void {
  let write = 0;
  for (let read = 0; read < arr.length; read++) {
    const item = arr[read];
    if (keep(item)) {
      arr[write++] = item;
    }
  }
  arr.length = write;
}

export interface EngineCallbacks {
  onHudSnapshot: (hud: HudSnapshot) => void;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onSnapshotSaved: (snapshot: RunSnapshot | null) => void;
}

export class GameEngine {
  private readonly persistence: PersistenceService;
  private readonly audio: AudioEngine;
  private readonly renderer = new GameRenderer();
  private readonly physics = new PhysicsController();
  private readonly comms = new CommsDirector("INBARAJ");
  private readonly aathiram = new AathiramSequencer();
  private readonly clash = new ClashController(1);
  private readonly haptics = new HapticsManager();
  private readonly replayRecorder = new ReplayRecorder();
  private readonly callbacks: EngineCallbacks;

  private ghostPlayer: GhostPlayer | null = null;
  private ghostLaneVisualX = 0;
  private ghostTargetLane: LaneIndex = 0;
  private ghostY = 0;
  private ghostReplayTargetTimeMs: number | null = null;
  private challengeTag: string | null = null;
  private pendingChallengeSeed: number | null = null;

  private tickCounter = 0;
  private recentTapTimestamps: number[] = [];
  private maxCpsObserved = 0;
  private juice: JuiceState = createInitialJuiceState();
  private nearMissStreak = 0;
  private nearMissTriggeredIds = new Set<number>();
  private nearMissPopup: { label: string; ttlMs: number } | null = null;
  private doubleSyncChain: DoubleSyncChain | null = null;
  private aathiramPerfectDrop: boolean | null = null;
  private climaxPreviewFrozen = false;
  private clashCounter: ClashCounterState = createClashCounterState();
  private bonus2D: BonusStageState | null = null;
  private bonus2DStandalone = false;
  private tutorial: TutorialState = createTutorialState(false);
  private coinStreak = 0;
  private coinStreakTimerMs = 0;
  private beatPulseIntensity = 0;

  private atlas: GameAssetAtlas | null = null;
  private canvasCtx: CanvasRenderingContext2D | null = null;
  private orientation: OrientationMode = "LANDSCAPE";
  private viewportWidth = 0;
  private viewportHeight = 0;
  private reducedMotion = false;

  private profile: PlayerProfile;
  private phase: GamePhase = "BOOT_LOADING";
  private previousActivePhase: GamePhase | null = null;
  private mode: GameMode = "TAKEDOWN_SPEEDRUN";
  private wave = 1;
  private modifier: RunModifier = "STANDARD";
  private seed = 20261130;
  private prng = new Mulberry32(20261130);

  private player: PlayerState = createInitialPlayerState("INBARAJ");
  private distanceRemainingM = WAVE_START_DISTANCE_M;
  private totalDistanceM = 0;
  private scrollDistanceM = 0;
  private chaseElapsedMs = 0;
  private waveChaseElapsedMs = 0;

  private coins = 0;
  private coinsNoDamage = 0;
  private tookDamageThisRun = false;
  private syncStreak = 0;
  private syncBonusTotal = 0;
  private overdriveSmashes = 0;
  private waveBonusTotal = 0;
  private overwatchMatchedCount = 0;
  private fastFallSlidesCount = 0;
  private bestFastClashSec: number | null = null;

  private nextChunkIndex = 0;
  private lastGeneratedRow:
    ReturnType<typeof generateBazaarChunk>["rows"][number] | null = null;
  private obstacles: ObstacleEntity[] = [];
  private coinEntities: CoinEntity[] = [];
  private shopfronts: ShopfrontSlot[] = [];
  private activePings: OverwatchPing[] = [];
  private nextEntityId = 1;

  private resumeCountdownMs = 0;
  private waveCheckpointMs = 0;
  private clashWinnerIsPlayer = false;
  private external3DPlayer = false;
  // Render-time smoothing between 60 Hz simulation ticks (120/144 Hz screens).
  private lastAdvanceM = 0;
  private prevLaneVisualX = 0;
  private prevPlayerY = 0;
  private renderPlayerScratch: PlayerState | null = null;
  private renderScale = 1;
  private lastBreakdown: ScoreBreakdown | null = null;

  // FX & timing
  private rgbSliceMs = 0;
  private negativeFlashMs = 0;
  private shakeTrauma = 0;
  private shakeTimeSec = 0;
  private animTimeMs = 0;

  private rafId: number | null = null;
  private lastRafTs = 0;
  private accumulatorMs = 0;
  private lastHudPushTs = 0;
  private avgFrameTimeMs = 1.0;
  private avgFrameDeltaMs = 1000 / 60;

  private readonly scratchProj: ProjectedPoint = {
    screenX: 0,
    screenY: 0,
    scale: 1,
  };
  private readonly worldScratch: RenderableWorld;

  constructor(
    persistence: PersistenceService,
    audio: AudioEngine,
    callbacks: EngineCallbacks,
  ) {
    this.persistence = persistence;
    this.audio = audio;
    this.callbacks = callbacks;
    this.profile = this.persistence.loadProfile();

    this.worldScratch = {
      phase: this.phase,
      player: this.player,
      distanceRemainingM: this.distanceRemainingM,
      scrollDistanceM: this.scrollDistanceM,
      scrollSpeed: 24,
      modifier: this.modifier,
      obstacles: this.obstacles,
      coins: this.coinEntities,
      shopfronts: this.shopfronts,
      activePings: this.activePings,
      aathiram: null,
      clash: null,
      clashWinnerIsPlayer: false,
      rgbSliceMs: 0,
      negativeFlashMs: 0,
      shakeTrauma: 0,
      shakeTimeSec: 0,
      beatPhase: 0,
      crtEnabled: this.profile.crtEnabled,
      beatVisualizerEnabled: this.profile.beatVisualizerEnabled,
      reducedMotion: this.reducedMotion,
      reducedFlash: Boolean(this.profile.reducedFlash),
      animTimeMs: 0,
      curveFactor: 0,
      hillFactor: 0,
      waveAtmosphere: getWaveAtmosphere(1),
      juice: this.juice,
      nearMissPopup: null,
      doubleSync: null,
      clashCounter: null,
      bonus2D: null,
      ghost: null,
      beatPulseIntensity: 0,
      use3DCharacters: false,
    };

    this.audio.onBeat(() => {
      this.beatPulseIntensity = 1.0;
    });
  }

  public attachAtlas(atlas: GameAssetAtlas): void {
    this.atlas = atlas;
  }

  public attachCanvas(
    ctx: CanvasRenderingContext2D | null,
    orientation: OrientationMode,
  ): void {
    this.canvasCtx = ctx;
    this.orientation = orientation;
    if (this.canvasCtx) {
      this.canvasCtx.imageSmoothingEnabled = false;
      this.renderFrame();
    }
  }

  public setOrientation(orientation: OrientationMode): void {
    this.orientation = orientation;
    this.renderFrame();
  }

  public setViewportSize(width: number, height: number, scale = 1): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.renderScale = scale;
    this.renderFrame();
  }

  public getPerspectiveConfig(): PerspectiveConfig {
    return getPerspectiveConfig(
      this.orientation,
      this.viewportWidth,
      this.viewportHeight,
    );
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setProfile(profile: PlayerProfile): void {
    this.profile = profile;
    this.audio.setSilentMode(profile.silentMode);
    this.haptics.setEnabled(profile.hapticsEnabled ?? true);
    this.pushHudSnapshot(true);
  }

  public setChallengeParams(params: {
    seed: number | null;
    tag: string | null;
    targetMs?: number | null;
  }): void {
    this.pendingChallengeSeed = params.seed;
    this.challengeTag = params.tag;
    this.ghostReplayTargetTimeMs = params.targetMs ?? null;
  }

  public getSeed(): number {
    return this.seed;
  }

  public getMaxCpsObserved(): number {
    return Number(this.maxCpsObserved.toFixed(2));
  }

  public startBonusStage2D(character: CharacterId, standalone = true): void {
    this.bonus2DStandalone = standalone;
    this.bonus2D = createBonusStageState();
    this.player = createInitialPlayerState(
      character,
      this.player.hearts,
      this.player.stamina,
    );
    this.phase = "BONUS_2D";
    this.audio.startChaseLoop(3);
    this.haptics.trigger("OVERDRIVE");
    this.pushHudSnapshot(true);
  }

  public replayTutorial(): void {
    const nextProfile: PlayerProfile = {
      ...this.profile,
      tutorialCompleted: false,
    };
    this.persistence.saveProfile(nextProfile);
    this.setProfile(nextProfile);
    this.callbacks.onProfileUpdated(nextProfile);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (
      phase === "BOOT_TITLE" ||
      phase === "CHAR_LOCKER" ||
      phase === "MODE_SELECT"
    ) {
      this.audio.stopAllLoops();
    }
    this.pushHudSnapshot(true);
  }

  public startLoop(): void {
    if (this.rafId !== null || typeof requestAnimationFrame === "undefined")
      return;
    this.lastRafTs = performance.now();
    const tick = (now: number) => {
      const frameStart = performance.now();
      const rawDt = now - this.lastRafTs;
      this.lastRafTs = now;
      const dt = Math.min(MAX_DELTA_CLAMP_MS, Math.max(0, rawDt));

      this.stepSimulation(dt, now);
      this.renderFrame();
      this.renderer.recordFrameDelta(rawDt);

      const elapsed = performance.now() - frameStart;
      this.avgFrameTimeMs = this.avgFrameTimeMs * 0.9 + elapsed * 0.1;
      if (rawDt > 0 && rawDt < 250) {
        this.avgFrameDeltaMs = this.avgFrameDeltaMs * 0.95 + rawDt * 0.05;
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public startNewRun(mode: GameMode, character: CharacterId): void {
    this.mode = mode;
    this.wave = 1;
    this.lastBreakdown = null;

    if (mode === "DAILY_SCENE") {
      const daily = getDailySceneUtcInfo();
      this.seed = daily.seed;
      this.modifier =
        ENDLESS_MODIFIERS[(this.seed >>> 0) % ENDLESS_MODIFIERS.length];
    } else if (this.pendingChallengeSeed !== null) {
      this.seed = this.pendingChallengeSeed >>> 0;
      this.modifier = "STANDARD";
    } else {
      this.seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
      this.modifier = "STANDARD";
    }

    this.prng = new Mulberry32(this.seed);
    this.player = createInitialPlayerState(character, 6.0, 0.0);
    this.distanceRemainingM = WAVE_START_DISTANCE_M;
    this.totalDistanceM = 0;
    this.scrollDistanceM = 0;
    this.chaseElapsedMs = 0;
    this.waveChaseElapsedMs = 0;

    this.coins = 0;
    this.coinsNoDamage = 0;
    this.tookDamageThisRun = false;
    this.syncStreak = 0;
    this.syncBonusTotal = 0;
    this.overdriveSmashes = 0;
    this.waveBonusTotal = 0;
    this.overwatchMatchedCount = 0;
    this.fastFallSlidesCount = 0;
    this.bestFastClashSec = null;

    this.tickCounter = 0;
    this.recentTapTimestamps.length = 0;
    this.maxCpsObserved = 0;
    this.juice = createInitialJuiceState();
    this.nearMissStreak = 0;
    this.nearMissTriggeredIds.clear();
    this.nearMissPopup = null;
    this.doubleSyncChain = null;
    this.aathiramPerfectDrop = null;
    this.clashCounter = createClashCounterState();
    this.bonus2D = null;
    this.bonus2DStandalone = false;
    this.coinStreak = 0;
    this.coinStreakTimerMs = 0;

    this.replayRecorder.reset();
    const pbGhost = this.profile.personalBestGhost;
    if (pbGhost && pbGhost.seed === this.seed) {
      this.ghostPlayer = new GhostPlayer(pbGhost);
      this.ghostLaneVisualX = 0;
      this.ghostTargetLane = 0;
      this.ghostY = 0;
      this.ghostReplayTargetTimeMs = pbGhost.catchTimeMs;
    } else {
      this.ghostPlayer = null;
    }

    const isFirstRun =
      !this.profile.tutorialCompleted && this.profile.runsAttempted === 0;
    this.tutorial = createTutorialState(isFirstRun);

    this.profile = {
      ...this.profile,
      selectedCharacter: character,
      runsAttempted: this.profile.runsAttempted + 1,
    };
    this.persistence.saveProfile(this.profile);
    this.callbacks.onProfileUpdated(this.profile);

    this.resetWorldChunks();
    this.comms.createInitialState(character);
    this.previousActivePhase = null;
    this.phase = "CHASE_3D";
    this.audio.startChaseLoop(1);
    this.saveRunSnapshot();
    this.pushHudSnapshot(true);
  }

  public resumeFromSnapshot(snapshot: RunSnapshot): void {
    this.mode = snapshot.mode;
    this.seed = snapshot.seed;
    this.prng = new Mulberry32(snapshot.seed);
    this.prng.setState(snapshot.prngState);
    this.wave = snapshot.wave;
    this.modifier = snapshot.modifier;
    this.player = createInitialPlayerState(
      snapshot.character,
      snapshot.hearts,
      snapshot.stamina,
    );
    this.distanceRemainingM = snapshot.distanceRemainingM;
    this.totalDistanceM = snapshot.totalDistanceM;
    this.scrollDistanceM = snapshot.totalDistanceM;
    this.chaseElapsedMs = snapshot.chaseElapsedMs;
    this.waveChaseElapsedMs = snapshot.chaseElapsedMs;
    this.coins = snapshot.coins;
    this.syncStreak = snapshot.syncStreak;
    this.syncBonusTotal = snapshot.syncBonusTotal;
    this.overdriveSmashes = snapshot.overdriveSmashes;
    this.waveBonusTotal = snapshot.waveBonusTotal;
    this.tookDamageThisRun = Boolean(snapshot.tookDamageThisRun);
    this.coinsNoDamage = snapshot.coinsNoDamage ?? 0;
    this.overwatchMatchedCount = snapshot.overwatchMatchedCount ?? 0;
    this.fastFallSlidesCount = snapshot.fastFallSlidesCount ?? 0;
    this.bestFastClashSec = snapshot.bestFastClashSec ?? null;
    this.lastBreakdown = null;

    this.resetWorldChunks();
    this.comms.createInitialState(snapshot.character);
    this.previousActivePhase = "CHASE_3D";
    this.resumeCountdownMs = RESUME_COUNTDOWN_MS;
    this.phase = "RESUME_COUNTDOWN";
    this.pushHudSnapshot(true);
  }

  public handleAction(action: InputAction): void {
    if (action === "TOGGLE_SILENT") {
      const nextProfile = {
        ...this.profile,
        silentMode: !this.profile.silentMode,
      };
      this.persistence.saveProfile(nextProfile);
      this.setProfile(nextProfile);
      this.callbacks.onProfileUpdated(nextProfile);
      return;
    }

    if (action === "BOSS_KEY") {
      if (this.phase === "BOSS_STEALTH") {
        this.resumeFromPause();
      } else {
        this.enterPause("BOSS_STEALTH");
      }
      return;
    }

    if (action === "PAUSE") {
      if (this.phase === "PAUSED" || this.phase === "BOSS_STEALTH") {
        this.resumeFromPause();
      } else if (
        this.phase === "CHASE_3D" ||
        this.phase === "AATHIRAM_CLIMAX" ||
        this.phase === "CLASH_2D" ||
        this.phase === "BONUS_2D"
      ) {
        this.enterPause("PAUSED");
      }
      return;
    }

    if (this.phase === "AATHIRAM_CLIMAX" && action === "AATHIRAM_DROP") {
      if (this.aathiramPerfectDrop === null) {
        const res = evaluateAathiramDropTap(
          this.aathiram.getState().elapsedMs / 1000,
        );
        this.aathiramPerfectDrop = res.isPerfect;
        if (res.isPerfect) {
          this.syncBonusTotal += res.bonusScore;
          this.negativeFlashMs = 50;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.6);
          this.audio.playSfx("OVERDRIVE_IGNITE", 1.1);
          this.haptics.trigger("AATHIRAM_DROP");
          this.replayRecorder.record(this.tickCounter, 5);
          const cfg = this.getPerspectiveConfig();
          this.renderer.spawnBurst(
            Math.round(cfg.width * 0.5),
            Math.round(cfg.height * 0.5),
            PALETTE.ACID_YELLOW,
            16,
          );
          this.pushHudSnapshot(true);
        }
      }
      return;
    }

    if (this.phase === "BONUS_2D" && this.bonus2D) {
      if (action === "JUMP") {
        this.bonus2D = triggerBonusJump(this.bonus2D);
        this.audio.playSfx("LANE_ZIP");
        this.haptics.trigger("LANE_SWITCH");
        this.pushHudSnapshot(true);
      } else if (action === "CLASH_TAP" || action === "SLIDE") {
        this.bonus2D = triggerBonusKick(this.bonus2D);
        this.audio.playSfx("PUNCH_CRUNCH", 0.9);
        this.haptics.trigger("CLASH_TAP");
        this.pushHudSnapshot(true);
      }
      return;
    }

    if (this.phase === "CLASH_2D") {
      // Wave 2+ Clash Counter-Telegraph resolution
      if (
        this.clashCounter.active &&
        ((this.clashCounter.prompt === "DUCK" && action === "SLIDE") ||
          (this.clashCounter.prompt === "SWIPE_LEFT" && action === "LEFT"))
      ) {
        const resolved = resolveClashCounter(this.clashCounter, true);
        this.clashCounter = resolved.nextState;
        this.syncBonusTotal += resolved.bonusScore;
        const outcome = this.clash.applyGaugeDelta(resolved.gaugeDelta);
        this.audio.playSfx("OVERDRIVE_IGNITE", 1.1);
        this.haptics.trigger("AATHIRAM_DROP");
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
        this.comms.triggerClashHype(
          this.clash.getState().gauge,
          this.player.character,
        );
        if (outcome === "WIN") {
          this.handleClashVictory();
        }
        this.pushHudSnapshot(true);
        return;
      }

      if (action === "CLASH_TAP") {
        const tapRes = this.clash.registerTap(this.clash.getState().elapsedMs);
        if (tapRes.accepted) {
          const nowTap = this.clash.getState().elapsedMs;
          this.recentTapTimestamps.push(nowTap);
          while (
            this.recentTapTimestamps.length > 0 &&
            nowTap - this.recentTapTimestamps[0] > 1000
          ) {
            this.recentTapTimestamps.shift();
          }
          this.maxCpsObserved = Math.max(
            this.maxCpsObserved,
            this.recentTapTimestamps.length,
          );

          this.audio.playSfx("PUNCH_CRUNCH", 1);
          this.haptics.trigger("CLASH_TAP");
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
          this.comms.triggerClashHype(
            this.clash.getState().gauge,
            this.player.character,
          );
          const cfg = this.getPerspectiveConfig();
          this.renderer.spawnBurst(
            Math.round(cfg.width * 0.56),
            Math.round(cfg.height * 0.55),
            PALETTE.ACID_YELLOW,
            8,
          );
          if (tapRes.crossedThreshold !== null) {
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
            this.audio.playSfx("OVERDRIVE_IGNITE", 0.9);
          }
          if (tapRes.outcome === "WIN") {
            this.handleClashVictory();
          }
          this.pushHudSnapshot(true);
        }
        return;
      }
      return;
    }

    if (this.phase === "CHASE_3D") {
      if (
        action === "LEFT" ||
        action === "RIGHT" ||
        action === "JUMP" ||
        action === "SLIDE" ||
        action === "OVERDRIVE"
      ) {
        const cfg = this.getPerspectiveConfig();
        const wasAirborneSlide =
          action === "SLIDE" &&
          this.player.y > 0.05 &&
          !this.player.isFastFalling;
        const fired = this.physics.triggerAction(
          this.player,
          action,
          cfg.lanes,
        );
        if (wasAirborneSlide && fired) {
          this.fastFallSlidesCount++;
        }
        if (fired) {
          const actionCodeMap = {
            LEFT: 0,
            RIGHT: 1,
            JUMP: 2,
            SLIDE: 3,
            OVERDRIVE: 4,
          } as const;
          this.replayRecorder.record(this.tickCounter, actionCodeMap[action]);

          if (action === "LEFT") {
            this.juice = triggerLaneWhip(this.juice, -1);
          } else if (action === "RIGHT") {
            this.juice = triggerLaneWhip(this.juice, 1);
          } else if (action === "JUMP") {
            this.juice = triggerJumpSquash(this.juice);
          }

          if (this.tutorial.enabled) {
            const tutAction =
              action === "RIGHT"
                ? "RIGHT"
                : action === "JUMP"
                  ? "JUMP"
                  : action === "SLIDE"
                    ? "SLIDE"
                    : null;
            if (tutAction) {
              this.tutorial = advanceTutorialStep(this.tutorial, tutAction);
              if (this.tutorial.step === "COMPLETE") {
                this.markTutorialCompleted();
              }
            }
          }

          if (this.doubleSyncChain?.active) {
            const stepAction: OverwatchStepAction =
              action === "LEFT"
                ? "LEFT"
                : action === "RIGHT"
                  ? "RIGHT"
                  : action === "JUMP"
                    ? "JUMP"
                    : action === "SLIDE"
                      ? "SLIDE"
                      : "CENTER";
            if (stepAction !== "CENTER") {
              const ds = advanceDoubleSync(this.doubleSyncChain, stepAction);
              this.doubleSyncChain = ds.chain.active ? ds.chain : null;
              if (ds.reward.completed) {
                this.distanceRemainingM = Math.max(
                  0,
                  this.distanceRemainingM - ds.reward.gapClosureMeters,
                );
                this.player.stamina = Math.min(
                  5.0,
                  this.player.stamina + ds.reward.staminaBars,
                );
                this.syncStreak += 2;
                this.syncBonusTotal += 1000 * ds.reward.streakMultiplier;
                this.nearMissPopup = {
                  label: "DOUBLE SYNC! +2000",
                  ttlMs: 1100,
                };
                this.haptics.trigger("MAYA_SYNC");
              }
            }
          }

          this.comms.onPlayerSteering(action, this.player.character);
          if (action === "OVERDRIVE") {
            this.audio.playSfx("OVERDRIVE_IGNITE");
            this.haptics.trigger("OVERDRIVE");
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
          } else {
            this.audio.playSfx("LANE_ZIP");
            this.haptics.trigger("LANE_SWITCH");
          }
          this.pushHudSnapshot(true);
        }
      }
    }
  }

  public enterPause(target: "PAUSED" | "BOSS_STEALTH" = "PAUSED"): void {
    if (
      this.phase === "CHASE_3D" ||
      this.phase === "AATHIRAM_CLIMAX" ||
      this.phase === "CLASH_2D" ||
      this.phase === "BONUS_2D" ||
      this.phase === "WAVE_CHECKPOINT" ||
      this.phase === "RESUME_COUNTDOWN"
    ) {
      if (this.phase !== "RESUME_COUNTDOWN") {
        this.previousActivePhase = this.phase;
      }
      this.accumulatorMs = 0;
      this.audio.stopAllLoops();
      this.saveRunSnapshot();
      this.phase = target;
      this.pushHudSnapshot(true);
    } else if (this.phase === "PAUSED" && target === "BOSS_STEALTH") {
      this.phase = "BOSS_STEALTH";
      this.pushHudSnapshot(true);
    } else if (target === "BOSS_STEALTH" && this.phase !== "BOSS_STEALTH") {
      this.previousActivePhase = this.phase;
      this.audio.stopAllLoops();
      this.phase = "BOSS_STEALTH";
      this.pushHudSnapshot(true);
    }
  }

  public resumeFromPause(): void {
    if (this.phase !== "PAUSED" && this.phase !== "BOSS_STEALTH") return;
    const prev = this.previousActivePhase;
    if (
      prev === "CHASE_3D" ||
      prev === "AATHIRAM_CLIMAX" ||
      prev === "CLASH_2D" ||
      prev === "BONUS_2D"
    ) {
      this.resumeCountdownMs = RESUME_COUNTDOWN_MS;
      this.phase = "RESUME_COUNTDOWN";
    } else {
      this.phase = prev ?? "BOOT_TITLE";
    }
    this.pushHudSnapshot(true);
  }

  private stepSimulation(dtMs: number, nowTs: number): void {
    this.animTimeMs += dtMs;
    this.shakeTimeSec += dtMs / 1000;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - (dtMs / 1000) * 2.2);
    this.rgbSliceMs = Math.max(0, this.rgbSliceMs - dtMs);
    this.negativeFlashMs = Math.max(0, this.negativeFlashMs - dtMs);
    this.beatPulseIntensity = Math.max(
      0,
      this.beatPulseIntensity - dtMs * 0.004,
    );
    this.audio.syncBeatClock(
      nowTs,
      this.getChaseTier(),
      this.player.overdriveTimerMs > 0,
      this.phase === "AATHIRAM_CLIMAX",
    );

    if (this.nearMissPopup) {
      const nextTtl = this.nearMissPopup.ttlMs - dtMs;
      this.nearMissPopup =
        nextTtl > 0 ? { ...this.nearMissPopup, ttlMs: nextTtl } : null;
    }
    if (this.coinStreakTimerMs > 0) {
      this.coinStreakTimerMs = Math.max(0, this.coinStreakTimerMs - dtMs);
      if (this.coinStreakTimerMs === 0) this.coinStreak = 0;
    }

    this.juice = stepJuiceState(this.juice, dtMs);
    this.renderer.stepParticles(dtMs);

    if (this.phase === "RESUME_COUNTDOWN") {
      this.resumeCountdownMs = Math.max(0, this.resumeCountdownMs - dtMs);
      if (this.resumeCountdownMs === 0) {
        const target = this.previousActivePhase ?? "CHASE_3D";
        this.previousActivePhase = null;
        this.phase = target;
        if (target === "CHASE_3D" || target === "BONUS_2D") {
          this.audio.startChaseLoop(this.getChaseTier());
        } else if (target === "AATHIRAM_CLIMAX") {
          if (this.aathiram.getState().elapsedMs < 400) {
            this.audio.triggerAathiramCue();
          } else {
            this.audio.resumeClimaxLoop();
          }
        } else if (target === "CLASH_2D") {
          this.audio.resumeClimaxLoop();
        }
        this.pushHudSnapshot(true);
      } else {
        this.pushHudSnapshot(false, nowTs);
      }
      return;
    }

    if (this.phase === "WAVE_CHECKPOINT") {
      this.waveCheckpointMs = Math.max(0, this.waveCheckpointMs - dtMs);
      if (this.waveCheckpointMs === 0) {
        this.advanceToNextEndlessWave();
      } else {
        this.pushHudSnapshot(false, nowTs);
      }
      return;
    }

    if (
      this.phase !== "CHASE_3D" &&
      this.phase !== "AATHIRAM_CLIMAX" &&
      this.phase !== "CLASH_2D" &&
      this.phase !== "BONUS_2D"
    ) {
      return;
    }

    if (this.juice.hitStopMsRemaining > 0) {
      this.pushHudSnapshot(false, nowTs);
      return;
    }

    const timeScale =
      this.phase === "CHASE_3D" && this.tutorial.enabled
        ? this.tutorial.timeScale
        : 1.0;

    this.accumulatorMs += dtMs * timeScale;
    while (this.accumulatorMs >= FIXED_STEP_MS) {
      this.accumulatorMs -= FIXED_STEP_MS;
      this.fixedTick(FIXED_STEP_MS);
      if (
        this.phase !== "CHASE_3D" &&
        this.phase !== "AATHIRAM_CLIMAX" &&
        this.phase !== "CLASH_2D" &&
        this.phase !== "BONUS_2D"
      ) {
        this.accumulatorMs = 0;
        break;
      }
    }

    this.pushHudSnapshot(false, nowTs);
  }

  private fixedTick(stepMs: number): void {
    this.tickCounter++;
    this.prevLaneVisualX = this.player.laneVisualX;
    this.prevPlayerY = this.player.y;
    this.comms.step(stepMs);

    if (this.phase === "CHASE_3D") {
      this.tickChase3D(stepMs);
    } else if (this.phase === "AATHIRAM_CLIMAX") {
      this.tickAathiramClimax(stepMs);
    } else if (this.phase === "CLASH_2D") {
      this.tickClash2D(stepMs);
    } else if (this.phase === "BONUS_2D") {
      this.tickBonus2D(stepMs);
    }
  }

  private getChaseTier(): ChaseTier {
    if (this.distanceRemainingM > 90) return 1;
    if (this.distanceRemainingM > 35) return 2;
    return 3;
  }

  private getScrollSpeed(tier: ChaseTier): number {
    const waveMultiplier = Math.min(1.85, 1 + (this.wave - 1) * 0.08);
    const nightBoost = this.modifier === "NIGHT_NEON" ? 1.1 : 1.0;
    return SCROLL_SPEED_BY_TIER[tier] * waveMultiplier * nightBoost;
  }

  private tickChase3D(stepMs: number): void {
    const dtSec = stepMs / 1000;
    const cfg = this.getPerspectiveConfig();
    const prevTier = this.getChaseTier();
    const scrollSpeed = this.getScrollSpeed(prevTier);

    this.chaseElapsedMs += stepMs;
    this.waveChaseElapsedMs += stepMs;

    const physicsEvents = this.physics.step(this.player, stepMs, cfg.lanes);
    if (physicsEvents.justLanded) {
      if (this.player.isFastFalling || this.player.slideTimerMs > 0) {
        this.juice = triggerSlamLanding(this.juice);
        const lp = projectPoint(
          this.player.laneVisualX,
          0,
          2.0,
          cfg,
          this.scratchProj,
        );
        this.renderer.spawnBurst(
          lp.screenX,
          lp.screenY,
          PALETTE.SILVER_LIGHT,
          4,
        );
      }
      if (this.player.slideTimerMs > 0) {
        this.comms.onPlayerSteering("SLIDE", this.player.character);
      }
    }

    // Step Ghost Runner playback if present
    if (this.ghostPlayer) {
      const ghostActions = this.ghostPlayer.popActionsForTick(this.tickCounter);
      for (const act of ghostActions) {
        if (act === 0)
          this.ghostTargetLane = Math.max(
            -1,
            this.ghostTargetLane - 1,
          ) as LaneIndex;
        else if (act === 1)
          this.ghostTargetLane = Math.min(
            1,
            this.ghostTargetLane + 1,
          ) as LaneIndex;
        else if (act === 2) this.ghostY = 1.6;
        else if (act === 3) this.ghostY = 0;
      }
      const targetGhostX = cfg.lanes[this.ghostTargetLane + 1];
      this.ghostLaneVisualX +=
        (targetGhostX - this.ghostLaneVisualX) * Math.min(1, dtSec * 14);
      this.ghostY = Math.max(0, this.ghostY - dtSec * 3.5);
    }

    // Scroll world forward
    const advanceM = scrollSpeed * dtSec;
    this.lastAdvanceM = advanceM;
    this.totalDistanceM += advanceM;
    this.scrollDistanceM += advanceM;

    // Overdrive closes +6.0 m/s (+18m over 3s); base sprint matches Easwaran (0.0 m/s)
    if (this.player.overdriveTimerMs > 0) {
      this.distanceRemainingM = Math.max(
        0,
        this.distanceRemainingM - 6.0 * dtSec,
      );
    }

    // Move shopfronts, obstacles, coins, and Overwatch pings
    for (let i = 0; i < this.shopfronts.length; i++) {
      this.shopfronts[i].z -= advanceM;
    }
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      obs.z -= advanceM;
      // Moving auto-rickshaws advance faster / weave safely in Rush Hour
      if (obs.kind === "MOVING_AUTO") {
        obs.z -= 4.5 * dtSec;
        if (
          this.modifier === "RUSH_HOUR" &&
          obs.z > 12 &&
          obs.z < 36 &&
          obs.lane !== obs.targetLane
        ) {
          let blockedTarget = false;
          for (let j = 0; j < this.obstacles.length; j++) {
            if (j === i) continue;
            const other = this.obstacles[j];
            if (
              other.lane === obs.targetLane &&
              Math.abs(other.z - obs.z) < 6.5 &&
              other.height === "FULL"
            ) {
              blockedTarget = true;
              break;
            }
          }
          if (!blockedTarget) {
            const targetX = cfg.lanes[obs.targetLane + 1];
            obs.worldX += (targetX - obs.worldX) * Math.min(1, dtSec * 3.2);
            if (Math.abs(targetX - obs.worldX) < 0.25) {
              obs.worldX = targetX;
              obs.lane = obs.targetLane;
            }
          } else {
            obs.worldX = cfg.lanes[obs.lane + 1];
          }
        } else {
          obs.worldX = cfg.lanes[obs.lane + 1];
        }
      } else {
        obs.worldX = cfg.lanes[obs.lane + 1];
      }
      // Collision evaluation
      const outcome = evaluateObstacleCollision(this.player, obs);
      if (outcome !== "NONE") {
        this.applyCollisionOutcome(obs, outcome, cfg);
        if ((this.phase as GamePhase) !== "CHASE_3D") {
          break;
        }
      } else if (!obs.smashed && !obs.hitPlayer) {
        const nm = evaluateNearMiss({
          obstacleZ: obs.z,
          playerLane: this.player.lane,
          obstacleLane: obs.lane,
          tookDamage: false,
          alreadyTriggered: this.nearMissTriggeredIds.has(obs.id),
          currentStreak: this.nearMissStreak,
        });
        if (nm.triggered && nm.label) {
          this.nearMissTriggeredIds.add(obs.id);
          this.nearMissStreak = nm.nextStreak;
          this.syncBonusTotal += nm.scoreBonus;
          this.player.stamina = Math.min(
            5.0,
            this.player.stamina + nm.staminaBonus,
          );
          this.distanceRemainingM = Math.max(
            0,
            this.distanceRemainingM - nm.gapClosureMeters,
          );
          this.nearMissPopup = { label: nm.label, ttlMs: 950 };
          this.comms.triggerNearMiss(
            this.nearMissStreak,
            this.player.character,
          );
          this.haptics.trigger("NEAR_MISS");
          const np = projectPoint(
            this.player.laneVisualX,
            0.9,
            2.0,
            cfg,
            this.scratchProj,
          );
          this.renderer.spawnBurst(
            np.screenX,
            np.screenY,
            PALETTE.ELECTRIC_CYAN,
            8,
          );
        }
      }
    }

    if (this.phase !== "CHASE_3D") {
      return;
    }

    for (let i = 0; i < this.coinEntities.length; i++) {
      const coin = this.coinEntities[i];
      coin.z -= advanceM;
      if (!coin.collected && coin.z >= 1.1 && coin.z <= 3.1) {
        const coinX = cfg.lanes[coin.lane + 1];
        if (
          Math.abs(this.player.laneVisualX - coinX) < 0.85 &&
          Math.abs(this.player.y + 0.7 - coin.worldY) < 1.25
        ) {
          coin.collected = true;
          this.coins++;
          if (!this.tookDamageThisRun) {
            this.coinsNoDamage++;
          }
          this.audio.playCoinStreak(this.coinStreak, 0.85);
          this.coinStreak = Math.min(5, this.coinStreak + 1);
          this.coinStreakTimerMs = 1400;
          this.haptics.trigger("COIN_PICKUP");
          const p = projectPoint(
            coinX,
            coin.worldY,
            coin.z,
            cfg,
            this.scratchProj,
          );
          this.renderer.spawnBurst(
            p.screenX,
            p.screenY,
            PALETTE.ACID_YELLOW,
            6,
          );
        }
      }
    }

    for (let i = 0; i < this.activePings.length; i++) {
      const ping = this.activePings[i];
      ping.z -= advanceM;
      const match = this.comms.resolvePingIfMatched(
        ping,
        this.player,
        this.syncStreak,
        prevTier,
        this.modifier,
      );
      if (match.matched) {
        this.overwatchMatchedCount++;
        this.syncStreak = match.nextStreak;
        this.syncBonusTotal += match.points;
        this.distanceRemainingM = Math.max(
          0,
          this.distanceRemainingM - match.gapClosureM,
        );
        this.player.stamina = Math.min(
          5.0,
          this.player.stamina + match.staminaDelta,
        );
        this.audio.playSfx("COMMS_CHIRP");
        this.haptics.trigger("MAYA_SYNC");
        if (
          this.tutorial.enabled &&
          this.tutorial.step === "FOLLOW_CYAN_PATH"
        ) {
          this.tutorial = advanceTutorialStep(this.tutorial, "CYAN_SYNC");
          this.markTutorialCompleted();
        }
        if (
          !this.doubleSyncChain &&
          prevTier >= 2 &&
          canTriggerDoubleSync(this.distanceRemainingM)
        ) {
          this.doubleSyncChain = createDoubleSyncChain(
            ping.targetLane === -1 ? "LEFT" : "RIGHT",
            "SLIDE",
          );
        }
        const p = projectPoint(
          this.player.laneVisualX,
          1.0,
          2.0,
          cfg,
          this.scratchProj,
        );
        this.renderer.spawnBurst(
          p.screenX,
          p.screenY,
          PALETTE.ELECTRIC_CYAN,
          10,
        );
      }
    }

    // Recycle passed entities & stream new 100m solvable chunks
    this.prunePassedEntities();
    this.ensureAheadChunks(cfg.lanes);

    // Spawn Overwatch Intel pings
    const hint = this.findUpcomingSafeHint();
    const spawnedPing = this.comms.maybeSpawnOverwatchPing(
      stepMs,
      prevTier,
      this.modifier,
      scrollSpeed,
      hint.lane,
      hint.action,
      this.prng.next(),
    );
    if (spawnedPing) {
      this.activePings.push(spawnedPing);
      this.audio.playSfx("COMMS_CHIRP", 0.7);
      if (spawnedPing.glitched) {
        this.rgbSliceMs = 80;
      }
    }

    // Tier escalation audio update
    const newTier = this.getChaseTier();
    if (newTier !== prevTier) {
      this.audio.setChaseTier(newTier);
      if (newTier === 3) {
        this.rgbSliceMs = 90;
      }
    }

    // Trigger Aathiram Car-Rooftop Climax when Gap Meter reaches 0.0m!
    if (this.distanceRemainingM <= 0) {
      this.distanceRemainingM = 0;
      this.enterAathiramClimax();
    }
  }

  private applyCollisionOutcome(
    obs: ObstacleEntity,
    outcome: "DIRECT_HIT" | "GLANCING_GRAZE" | "OVERDRIVE_SMASH",
    cfg: ReturnType<typeof getPerspectiveConfig>,
  ): void {
    const p = projectPoint(obs.worldX, 0.8, obs.z, cfg, this.scratchProj);

    if (outcome === "OVERDRIVE_SMASH") {
      obs.smashed = true;
      this.overdriveSmashes++;
      this.juice = triggerOverdriveHitStop(this.juice);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
      this.audio.playSfx("PUNCH_CRUNCH", 1);
      this.haptics.trigger("OVERDRIVE");
      this.renderer.spawnBurst(p.screenX, p.screenY, PALETTE.ACID_YELLOW, 14);
      return;
    }

    obs.hitPlayer = true;
    this.tookDamageThisRun = true;
    this.coinsNoDamage = 0;
    this.nearMissStreak = 0;

    if (outcome === "GLANCING_GRAZE") {
      this.player.hearts = Math.max(0, this.player.hearts - 0.5);
      this.player.invulnTimerMs = 400;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
      this.audio.playSfx("STUMBLE_BUZZ", 0.7);
      this.comms.triggerStumble(this.player.character, this.getChaseTier());
      this.renderer.spawnBurst(p.screenX, p.screenY, PALETTE.EMOJI_ORANGE, 8);
    } else {
      // DIRECT_HIT: Anti-Cheese Stumble Penalty (PRD 2.3)
      this.player.hearts = Math.max(0, this.player.hearts - 1.0);
      this.player.stamina = Math.max(0, this.player.stamina - 2.0);
      this.syncStreak = 0;
      this.distanceRemainingM = Math.min(
        WAVE_START_DISTANCE_M,
        this.distanceRemainingM + 20.0,
      );
      this.player.invulnTimerMs = 1200;
      this.rgbSliceMs = 90;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
      this.audio.playSfx("STUMBLE_BUZZ", 1);
      this.comms.triggerStumble(this.player.character, this.getChaseTier());
      this.renderer.spawnBurst(p.screenX, p.screenY, PALETTE.HERO_CRIMSON, 14);
    }

    if (this.player.hearts <= 0) {
      this.handleGameOver();
    }
  }

  private enterAathiramClimax(): void {
    this.aathiram.reset();
    this.phase = "AATHIRAM_CLIMAX";
    this.audio.triggerAathiramCue();
    this.pushHudSnapshot(true);
  }

  private tickAathiramClimax(stepMs: number): void {
    if (this.climaxPreviewFrozen) return;
    const res = this.aathiram.step(stepMs);
    if (res.state.chromaticSliceMs > 0) {
      this.rgbSliceMs = Math.max(this.rgbSliceMs, res.state.chromaticSliceMs);
    }
    if (res.triggeredBeatDrop) {
      this.negativeFlashMs = 50;
      this.shakeTrauma = 0.85;
      this.audio.playSfx("GLITCH_BURST", 1);
    }
    if (res.completed) {
      this.clashWinnerIsPlayer = false;
      const startGauge = this.aathiramPerfectDrop ? 50 : 35;
      this.clash.reset(this.wave, startGauge);
      this.clashCounter = createClashCounterState();
      this.phase = "CLASH_2D";
      this.comms.triggerClashHype(startGauge, this.player.character);
      this.pushHudSnapshot(true);
    }
  }

  private tickClash2D(stepMs: number): void {
    const clashState = this.clash.getState();
    if (
      shouldTriggerClashCounter(this.wave, clashState.gauge, this.clashCounter)
    ) {
      const prompt = this.wave % 2 === 0 ? "DUCK" : "SWIPE_LEFT";
      this.clashCounter = startClashCounter(this.clashCounter, prompt);
    } else if (this.clashCounter.active) {
      const nextRem = this.clashCounter.remainingMs - stepMs;
      if (nextRem <= 0) {
        const missed = resolveClashCounter(this.clashCounter, false);
        this.clashCounter = missed.nextState;
        this.clash.applyGaugeDelta(missed.gaugeDelta);
        this.audio.playSfx("STUMBLE_BUZZ", 0.7);
      } else {
        this.clashCounter = { ...this.clashCounter, remainingMs: nextRem };
      }
    }

    const outcome = this.clash.step(stepMs);
    if (outcome === "WIN") {
      this.handleClashVictory();
    } else if (outcome === "LOSS") {
      this.handleClashLoss();
    }
  }

  private tickBonus2D(stepMs: number): void {
    if (!this.bonus2D) return;
    const prevCoins = this.bonus2D.coinsCollected;
    const prevScore = this.bonus2D.score;
    const wasCompleted = this.bonus2D.completed;

    this.bonus2D = stepBonusStage(this.bonus2D, stepMs / 1000);

    if (this.bonus2D.coinsCollected > prevCoins) {
      this.coins += this.bonus2D.coinsCollected - prevCoins;
      this.audio.playCoinStreak(this.bonus2D.coinsCollected % 6, 0.85);
      this.haptics.trigger("COIN_PICKUP");
    }
    if (this.bonus2D.score > prevScore && this.bonus2D.dutchAngleMs > 200) {
      this.audio.playSfx("PUNCH_CRUNCH", 1);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
    }
    if (!wasCompleted && this.bonus2D.completed) {
      this.audio.playSfx("MISSION_COMPLETED");
      this.haptics.trigger("AATHIRAM_DROP");
      this.player.hearts = Math.min(6.0, this.player.hearts + 1.5);
      this.waveBonusTotal += this.bonus2D.score;
    }

    if (this.bonus2D.completed && this.bonus2D.victoryFreezeMs <= 0) {
      this.bonus2D = null;
      if (this.bonus2DStandalone) {
        this.bonus2DStandalone = false;
        this.audio.stopAllLoops();
        this.phase = "MODE_SELECT";
        this.pushHudSnapshot(true);
      } else {
        this.waveCheckpointMs = WAVE_CHECKPOINT_MS;
        this.phase = "WAVE_CHECKPOINT";
        this.saveRunSnapshot();
        this.pushHudSnapshot(true);
      }
    }
  }

  private markTutorialCompleted(): void {
    if (this.profile.tutorialCompleted) return;
    const nextProfile: PlayerProfile = {
      ...this.profile,
      tutorialCompleted: true,
    };
    this.profile = nextProfile;
    this.persistence.saveProfile(nextProfile);
    this.callbacks.onProfileUpdated(nextProfile);
  }

  private handleClashVictory(): void {
    this.clashWinnerIsPlayer = true;
    const clashSec = this.clash.getState().elapsedMs / 1000;
    if (this.bestFastClashSec === null || clashSec < this.bestFastClashSec) {
      this.bestFastClashSec = clashSec;
    }

    if (this.mode === "ENDLESS_PURSUIT") {
      this.waveBonusTotal += 15000 * this.wave;
      this.player.hearts = Math.min(6.0, this.player.hearts + 1.0);
      this.audio.playSfx("LEVEL_UP");
      this.persistProgressionAndUnlocks(this.wave, "S");
      if (this.wave % 2 === 0) {
        this.startBonusStage2D(this.player.character, false);
        return;
      }
      this.waveCheckpointMs = WAVE_CHECKPOINT_MS;
      this.phase = "WAVE_CHECKPOINT";
      this.saveRunSnapshot();
      this.pushHudSnapshot(true);
      return;
    }

    // Story Takedown Speedrun / Daily Scene Victory
    const breakdown = calculateTakedownBreakdown({
      mode: this.mode,
      character: this.player.character,
      wave: this.wave,
      chaseSeconds: this.waveChaseElapsedMs / 1000,
      clashDurationSec: clashSec,
      heartsRemaining: this.player.hearts,
      coinsCollected: this.coins,
      syncBonusTotal: this.syncBonusTotal,
      overdriveSmashes: this.overdriveSmashes,
      permanentMultiplier: this.profile.permanentMultiplier,
      distanceMeters: Math.round(this.totalDistanceM),
      waveBonusTotal: this.waveBonusTotal,
    });
    this.lastBreakdown = breakdown;
    this.audio.stopAllLoops();
    this.audio.playSfx("MISSION_COMPLETED");
    this.persistence.clearRunSnapshot();
    this.callbacks.onSnapshotSaved(null);

    const updatedProfile = this.persistProgressionAndUnlocks(
      this.wave,
      breakdown.grade,
      breakdown.finalScore,
    );
    if (
      breakdown.finalScore >= updatedProfile.bestTakedownScore &&
      (this.mode === "TAKEDOWN_SPEEDRUN" || this.mode === "DAILY_SCENE")
    ) {
      const ghostReplay = this.replayRecorder.exportReplay({
        seed: this.seed,
        mode: this.mode,
        playerTag: updatedProfile.playerTag,
        character: this.player.character,
        catchTimeMs: Math.round(this.waveChaseElapsedMs),
        score: breakdown.finalScore,
      });
      const withGhost: PlayerProfile = {
        ...updatedProfile,
        personalBestGhost: ghostReplay,
      };
      this.profile = withGhost;
      this.persistence.saveProfile(withGhost);
      this.callbacks.onProfileUpdated(withGhost);
      this.recordLeaderboardResult(withGhost, breakdown);
    } else {
      this.recordLeaderboardResult(updatedProfile, breakdown);
    }

    this.phase = "MISSION_COMPLETED";
    this.pushHudSnapshot(true);
  }

  private handleClashLoss(): void {
    this.tookDamageThisRun = true;
    this.player.hearts = Math.max(0, this.player.hearts - 1.5);
    this.audio.playSfx("STUMBLE_BUZZ", 1);
    if (this.player.hearts <= 0) {
      this.handleGameOver();
      return;
    }

    // Easwaran breaks free and bolts +65m ahead back into 3D chase
    this.distanceRemainingM = 65;
    this.player.invulnTimerMs = 1200;
    this.rgbSliceMs = 100;
    this.phase = "CHASE_3D";
    this.audio.startChaseLoop(this.getChaseTier());
    this.saveRunSnapshot();
    this.pushHudSnapshot(true);
  }

  private handleGameOver(): void {
    this.audio.stopAllLoops();
    this.audio.playSfx("STUMBLE_BUZZ", 1);
    this.persistence.clearRunSnapshot();
    this.callbacks.onSnapshotSaved(null);

    const liveScore = this.computeCurrentLiveScore();
    const breakdown: ScoreBreakdown = {
      mode: this.mode,
      character: this.player.character,
      wave: this.wave,
      chaseSeconds: this.chaseElapsedMs / 1000,
      clashDurationSec: this.clash.getState().elapsedMs / 1000,
      heartsRemaining: 0,
      coinsCollected: this.coins,
      syncBonusTotal: this.syncBonusTotal,
      overdriveSmashes: this.overdriveSmashes,
      waveBonusTotal: this.waveBonusTotal,
      catchTimeBonus: 0,
      coinAndSyncPoints:
        this.coins * 250 + this.syncBonusTotal + this.overdriveSmashes * 300,
      clashSpeedBonus: 0,
      healthMultiplier: 1.0,
      permanentMultiplier: this.profile.permanentMultiplier,
      finalScore: liveScore,
      grade: "C",
      distanceMeters: Math.round(this.totalDistanceM),
    };
    this.lastBreakdown = breakdown;
    const updated = this.persistProgressionAndUnlocks(
      this.wave - 1,
      "C",
      liveScore,
    );
    if (this.mode === "ENDLESS_PURSUIT") {
      this.recordLeaderboardResult(updated, breakdown);
    }
    this.phase = "GAME_OVER";
    this.pushHudSnapshot(true);
  }

  private advanceToNextEndlessWave(): void {
    this.wave += 1;
    this.distanceRemainingM = WAVE_START_DISTANCE_M;
    this.waveChaseElapsedMs = 0;
    const modIndex = Math.floor(this.prng.next() * ENDLESS_MODIFIERS.length);
    this.modifier = ENDLESS_MODIFIERS[modIndex];
    this.resetWorldChunks();
    this.phase = "CHASE_3D";
    this.audio.startChaseLoop(this.getChaseTier());
    this.saveRunSnapshot();
    this.pushHudSnapshot(true);
  }

  private persistProgressionAndUnlocks(
    waveCleared: number,
    grade: ScoreBreakdown["grade"],
    scoreOverride?: number,
  ): PlayerProfile {
    const score = scoreOverride ?? this.computeCurrentLiveScore();
    const dailyInfo = getDailySceneUtcInfo();
    const missionEvents: RunMissionEvents = {
      overwatchPingsMatched: this.overwatchMatchedCount,
      coinsThisRunNoDamage: this.coinsNoDamage,
      waveReached: this.wave,
      fastClashWonSec: this.bestFastClashSec,
      fastFallSlides: this.fastFallSlidesCount,
      overdriveSmashes: this.overdriveSmashes,
    };

    const missionResult = applyMissionProgress(this.profile, missionEvents);
    const unlockResult = applyRunUnlocks(missionResult.profile, {
      waveCleared,
      grade,
      score,
      tookDamage: this.tookDamageThisRun,
      isDaily: this.mode === "DAILY_SCENE",
      dailyDateUtc: dailyInfo.dateStr,
    });

    const nextProfile: PlayerProfile = {
      ...unlockResult.profile,
      bestTakedownScore:
        this.mode === "TAKEDOWN_SPEEDRUN"
          ? Math.max(unlockResult.profile.bestTakedownScore, score)
          : unlockResult.profile.bestTakedownScore,
      bestEndlessScore:
        this.mode === "ENDLESS_PURSUIT"
          ? Math.max(unlockResult.profile.bestEndlessScore, score)
          : unlockResult.profile.bestEndlessScore,
      bestWave: Math.max(unlockResult.profile.bestWave, this.wave),
    };

    this.profile = nextProfile;
    this.persistence.saveProfile(nextProfile);
    this.callbacks.onProfileUpdated(nextProfile);
    return nextProfile;
  }

  private recordLeaderboardResult(
    profile: PlayerProfile,
    breakdown: ScoreBreakdown,
  ): void {
    const tab: LeaderboardTab =
      breakdown.mode === "TAKEDOWN_SPEEDRUN"
        ? "TAKEDOWN_TIME"
        : breakdown.mode === "ENDLESS_PURSUIT"
          ? "ENDLESS_SCORE"
          : "DAILY_SCENE";
    const dailyInfo = getDailySceneUtcInfo();
    const updated = this.persistence.recordLeaderboardEntry(profile, tab, {
      id: `${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      playerTag: profile.playerTag,
      mode: breakdown.mode,
      score: breakdown.finalScore,
      timeSec: Number(breakdown.chaseSeconds.toFixed(2)),
      wave: breakdown.wave,
      character: breakdown.character,
      grade: breakdown.grade,
      dateUtc: dailyInfo.dateStr,
      firstAttemptCrown:
        tab === "DAILY_SCENE" && profile.dailyAttemptsToday <= 1,
    });
    this.profile = updated;
    this.callbacks.onProfileUpdated(updated);

    const apiMode =
      breakdown.mode === "TAKEDOWN_SPEEDRUN"
        ? "speedrun"
        : breakdown.mode === "ENDLESS_PURSUIT"
          ? "endless"
          : "daily";
    void submitLeaderboardRun(
      buildSignedSubmission({
        playerTag: profile.playerTag,
        mode: apiMode,
        seed: this.seed,
        score: breakdown.finalScore,
        catchTimeMs: Math.round(breakdown.chaseSeconds * 1000),
        wave: breakdown.wave,
        character: breakdown.character,
        grade: breakdown.grade,
        maxCps: this.maxCpsObserved,
      }),
    );
  }

  public saveRunSnapshot(): void {
    if (
      this.phase !== "CHASE_3D" &&
      this.phase !== "AATHIRAM_CLIMAX" &&
      this.phase !== "CLASH_2D" &&
      this.phase !== "PAUSED" &&
      this.phase !== "RESUME_COUNTDOWN" &&
      this.phase !== "WAVE_CHECKPOINT"
    ) {
      return;
    }
    // The checkpoint wave is already won and rewarded: save it as the start of the
    // next wave, or resuming would replay (and re-reward) the same clash.
    const atCheckpoint =
      this.phase === "WAVE_CHECKPOINT" ||
      (this.phase === "PAUSED" &&
        this.previousActivePhase === "WAVE_CHECKPOINT");
    const snapshot: RunSnapshot = {
      schemaVersion: 1,
      savedAtIso: new Date().toISOString(),
      mode: this.mode,
      character: this.player.character,
      seed: this.seed,
      prngState: this.prng.getState(),
      wave: atCheckpoint ? this.wave + 1 : this.wave,
      modifier: this.modifier,
      distanceRemainingM: atCheckpoint
        ? WAVE_START_DISTANCE_M
        : Number(this.distanceRemainingM.toFixed(2)),
      totalDistanceM: Math.round(this.totalDistanceM),
      chaseElapsedMs: Math.round(this.chaseElapsedMs),
      hearts: this.player.hearts,
      stamina: this.player.stamina,
      coins: this.coins,
      syncStreak: this.syncStreak,
      syncBonusTotal: this.syncBonusTotal,
      overdriveSmashes: this.overdriveSmashes,
      waveBonusTotal: this.waveBonusTotal,
      score: this.computeCurrentLiveScore(),
      tookDamageThisRun: this.tookDamageThisRun,
      coinsNoDamage: this.coinsNoDamage,
      overwatchMatchedCount: this.overwatchMatchedCount,
      fastFallSlidesCount: this.fastFallSlidesCount,
      bestFastClashSec: this.bestFastClashSec,
    };
    this.persistence.saveRunSnapshot(snapshot);
    this.callbacks.onSnapshotSaved(snapshot);
  }

  private computeCurrentLiveScore(): number {
    return calculateEndlessLiveScore({
      distanceMeters: Math.floor(this.totalDistanceM),
      coins: this.coins,
      syncBonusTotal: this.syncBonusTotal,
      waveTakedownBonusTotal: this.waveBonusTotal,
      permanentMultiplier: this.profile.permanentMultiplier,
    });
  }

  private resetWorldChunks(): void {
    this.nextChunkIndex = 0;
    this.lastGeneratedRow = null;
    this.obstacles.length = 0;
    this.coinEntities.length = 0;
    this.shopfronts.length = 0;
    this.activePings.length = 0;
    const cfg = this.getPerspectiveConfig();
    this.ensureAheadChunks(cfg.lanes);
  }

  private ensureAheadChunks(lanes: readonly [number, number, number]): void {
    const isInitial = this.shopfronts.length === 0;
    let maxShopZ = isInitial ? -12 : 0;
    for (let i = 0; i < this.shopfronts.length; i++) {
      if (this.shopfronts[i].z > maxShopZ) maxShopZ = this.shopfronts[i].z;
    }
    while (maxShopZ < 130) {
      const tier = this.getChaseTier();
      const chunk = generateBazaarChunk(
        this.nextChunkIndex,
        tier,
        this.modifier,
        this.prng,
        this.lastGeneratedRow,
      );
      const shopBaseZ = maxShopZ + 12;
      const obstacleBaseZ = Math.max(12, shopBaseZ);
      for (const slot of chunk.shopfronts) {
        this.shopfronts.push({
          z: shopBaseZ + slot.z,
          leftKind: slot.leftKind,
          rightKind: slot.rightKind,
        });
      }
      for (const row of chunk.rows) {
        const z = obstacleBaseZ + row.zOffsetM;
        for (let idx = 0; idx < 3; idx++) {
          const h = row.cells[idx];
          const k = row.kinds[idx];
          if (h && k) {
            const lane = (idx - 1) as LaneIndex;
            this.obstacles.push({
              id: this.nextEntityId++,
              lane,
              targetLane: lane === 0 ? (this.prng.next() < 0.5 ? -1 : 1) : 0,
              worldX: lanes[idx],
              z,
              height: h,
              kind: k,
              smashed: false,
              hitPlayer: false,
              bobPhase: idx * 1.4,
            });
          }
        }
        for (const coinLane of row.coinLanes) {
          this.coinEntities.push({
            id: this.nextEntityId++,
            lane: coinLane,
            worldX: lanes[coinLane + 1],
            worldY: row.coinArcHeight,
            z,
            collected: false,
          });
        }
      }
      if (chunk.rows.length > 0) {
        this.lastGeneratedRow = chunk.rows[chunk.rows.length - 1];
      }
      this.nextChunkIndex++;
      maxShopZ = shopBaseZ + chunk.lengthM;
    }
  }

  private prunePassedEntities(): void {
    compactInPlace(this.obstacles, (o) => o.z > -4 && !o.smashed);
    compactInPlace(this.coinEntities, (c) => c.z > -4 && !c.collected);
    compactInPlace(this.shopfronts, (s) => s.z > -20);
    compactInPlace(this.activePings, (p) => p.z > -4 && !p.resolved);
  }

  private findUpcomingSafeHint(): {
    lane: LaneIndex;
    action: "LANE" | "JUMP" | "SLIDE";
  } {
    let minZ = Infinity;
    let closest: ObstacleEntity | null = null;
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.smashed && obs.z > 14 && obs.z < 44 && obs.z < minZ) {
        minZ = obs.z;
        closest = obs;
      }
    }
    if (closest) {
      // Inspect all 3 lanes around the nearest hazard row so Overwatch never routes into a FULL blocker
      let occLeft = false;
      let occMid = false;
      let occRight = false;
      let fullLeft = false;
      let fullMid = false;
      let fullRight = false;
      for (let i = 0; i < this.obstacles.length; i++) {
        const obs = this.obstacles[i];
        if (!obs.smashed && Math.abs(obs.z - minZ) <= 2.5) {
          if (obs.lane === -1) {
            occLeft = true;
            if (obs.height === "FULL") fullLeft = true;
          } else if (obs.lane === 0) {
            occMid = true;
            if (obs.height === "FULL") fullMid = true;
          } else {
            occRight = true;
            if (obs.height === "FULL") fullRight = true;
          }
        }
      }
      if (!occMid) return { lane: 0, action: "LANE" };
      if (!occLeft) return { lane: -1, action: "LANE" };
      if (!occRight) return { lane: 1, action: "LANE" };
      if (closest.height === "LOW") {
        return { lane: closest.lane, action: "JUMP" };
      }
      if (closest.height === "HIGH") {
        return { lane: closest.lane, action: "SLIDE" };
      }
      if (!fullMid) return { lane: 0, action: "JUMP" };
      if (!fullLeft) return { lane: -1, action: "JUMP" };
      if (!fullRight) return { lane: 1, action: "JUMP" };
    }
    const lanes: readonly LaneIndex[] = [-1, 0, 1];
    return { lane: lanes[this.prng.nextInt(0, 2)], action: "LANE" };
  }

  private renderFrame(): void {
    if (!this.canvasCtx || !this.atlas) return;
    if (
      this.phase !== "CHASE_3D" &&
      this.phase !== "AATHIRAM_CLIMAX" &&
      this.phase !== "CLASH_2D" &&
      this.phase !== "BONUS_2D" &&
      this.phase !== "PAUSED" &&
      this.phase !== "RESUME_COUNTDOWN" &&
      this.phase !== "WAVE_CHECKPOINT" &&
      this.phase !== "MISSION_COMPLETED"
    ) {
      return;
    }

    const cfg = this.getPerspectiveConfig();
    const tier = this.getChaseTier();
    const chunkIndex = Math.floor(this.scrollDistanceM / 100);
    const curveSeg = getChunkCurveSegment(this.seed, chunkIndex);
    const waveAtmos = getWaveAtmosphere(this.wave);

    this.worldScratch.phase = this.phase;
    this.worldScratch.player = this.player;
    this.worldScratch.distanceRemainingM = this.distanceRemainingM;
    this.worldScratch.scrollDistanceM = this.scrollDistanceM;
    this.worldScratch.scrollSpeed = this.getScrollSpeed(tier);
    this.worldScratch.modifier = this.modifier;
    this.worldScratch.obstacles = this.obstacles;
    this.worldScratch.coins = this.coinEntities;
    this.worldScratch.shopfronts = this.shopfronts;
    this.worldScratch.activePings = this.activePings;
    this.worldScratch.aathiram =
      this.phase === "AATHIRAM_CLIMAX" ? this.aathiram.getState() : null;
    this.worldScratch.clash =
      this.phase === "CLASH_2D" ||
      this.phase === "WAVE_CHECKPOINT" ||
      this.phase === "MISSION_COMPLETED" ||
      (this.phase === "PAUSED" && this.previousActivePhase === "CLASH_2D")
        ? this.clash.getState()
        : null;
    this.worldScratch.clashWinnerIsPlayer = this.clashWinnerIsPlayer;
    this.worldScratch.rgbSliceMs = this.rgbSliceMs;
    this.worldScratch.negativeFlashMs = this.negativeFlashMs;
    this.worldScratch.shakeTrauma = this.shakeTrauma;
    this.worldScratch.shakeTimeSec = this.shakeTimeSec;
    this.worldScratch.beatPhase = this.audio.getBeatPhase(this.animTimeMs);
    this.worldScratch.crtEnabled = this.profile.crtEnabled;
    this.worldScratch.beatVisualizerEnabled =
      this.profile.beatVisualizerEnabled;
    this.worldScratch.reducedMotion = this.reducedMotion;
    this.worldScratch.reducedFlash = Boolean(this.profile.reducedFlash);
    this.worldScratch.animTimeMs = this.animTimeMs;
    this.worldScratch.curveFactor = curveSeg.curveFactor;
    this.worldScratch.hillFactor = curveSeg.hillFactor;
    this.worldScratch.waveAtmosphere = waveAtmos;
    this.worldScratch.juice = this.juice;
    this.worldScratch.nearMissPopup = this.nearMissPopup;
    this.worldScratch.doubleSync = this.doubleSyncChain;
    this.worldScratch.clashCounter = this.clashCounter.active
      ? this.clashCounter
      : null;
    this.worldScratch.bonus2D = this.bonus2D;
    this.worldScratch.ghost = this.ghostPlayer
      ? { laneVisualX: this.ghostLaneVisualX, y: this.ghostY }
      : null;
    this.worldScratch.beatPulseIntensity = this.beatPulseIntensity;
    this.worldScratch.use3DCharacters = this.external3DPlayer;

    // Sub-tick smoothing. The simulation runs at a fixed 60 Hz; on faster
    // displays several frames would otherwise show the same state. The player
    // is interpolated between the last two ticks, and the scrolling world is
    // offset by the elapsed fraction of a tick for this draw only.
    const smoothing =
      this.phase === "CHASE_3D" && this.juice.hitStopMsRemaining <= 0;
    const alpha = smoothing
      ? Math.min(1, Math.max(0, this.accumulatorMs / FIXED_STEP_MS))
      : 1;
    const player = this.getRenderPlayer(alpha);
    this.worldScratch.player = player;
    const subAdvanceM = smoothing ? alpha * this.lastAdvanceM : 0;
    if (subAdvanceM > 0) {
      this.worldScratch.scrollDistanceM = this.scrollDistanceM + subAdvanceM;
      this.offsetWorldDepth(-subAdvanceM);
    }

    this.renderer.render(
      this.canvasCtx,
      this.atlas,
      this.worldScratch,
      cfg,
      this.renderScale,
    );

    if (subAdvanceM > 0) {
      this.offsetWorldDepth(subAdvanceM);
    }
  }

  private getRenderPlayer(alpha: number): PlayerState {
    if (!this.renderPlayerScratch) {
      this.renderPlayerScratch = { ...this.player };
    }
    const out = Object.assign(this.renderPlayerScratch, this.player);
    if (alpha < 1) {
      const dx = this.player.laneVisualX - this.prevLaneVisualX;
      const dy = this.player.y - this.prevPlayerY;
      // Snap instead of sweeping across a teleport (new run, resume).
      if (Math.abs(dx) < 1.5)
        out.laneVisualX = this.prevLaneVisualX + dx * alpha;
      if (Math.abs(dy) < 1.5) out.y = this.prevPlayerY + dy * alpha;
    }
    return out;
  }

  private offsetWorldDepth(dz: number): void {
    for (const s of this.shopfronts) s.z += dz;
    for (const o of this.obstacles) o.z += dz;
    for (const c of this.coinEntities) c.z += dz;
    for (const p of this.activePings) p.z += dz;
  }

  public setExternal3DPlayer(enabled: boolean): void {
    this.external3DPlayer = enabled;
    this.worldScratch.use3DCharacters = enabled;
  }

  /** Test/screenshot helper: inspect exact Aathiram beat-drop timing without altering PRD progression. */
  public previewClimaxFrame(elapsedMs: number): void {
    this.climaxPreviewFrozen = false;
    this.enterAathiramClimax();
    this.tickAathiramClimax(Math.max(0, Math.min(3500, elapsedMs)));
    this.climaxPreviewFrozen = this.phase === "AATHIRAM_CLIMAX";
    this.renderFrame();
    this.pushHudSnapshot(true);
  }

  public getWorldSnapshot(): RenderableWorld {
    return this.worldScratch;
  }

  private pushHudSnapshot(force: boolean, nowTs = performance.now()): void {
    if (!force && nowTs - this.lastHudPushTs < HUD_THROTTLE_MS) {
      return;
    }
    const comms = this.comms.getSnapshot();
    const clashState = this.clash.getState();
    const score = this.computeCurrentLiveScore();
    const waveAtmos = getWaveAtmosphere(this.wave);

    this.lastHudPushTs = nowTs;

    this.callbacks.onHudSnapshot({
      phase: this.phase,
      previousActivePhase: this.previousActivePhase,
      mode: this.mode,
      character: this.player.character,
      wave: this.wave,
      tier: this.getChaseTier(),
      modifier: this.modifier,
      hearts: this.player.hearts,
      stamina: this.player.stamina,
      overdriveActive: this.player.overdriveTimerMs > 0,
      distanceRemainingM: Number(this.distanceRemainingM.toFixed(1)),
      totalDistanceM: Math.round(this.totalDistanceM),
      chaseElapsedMs: Math.round(this.chaseElapsedMs),
      score,
      coins: this.coins,
      syncStreak: this.syncStreak,
      permanentMultiplier: this.profile.permanentMultiplier,
      clashGauge: Number(clashState.gauge.toFixed(1)),
      clashTimeMs: Math.round(clashState.elapsedMs),
      clashHits: clashState.hitCount,
      dpadFlash: comms.dpadFlash,
      comms,
      aathiram:
        this.phase === "AATHIRAM_CLIMAX" ? this.aathiram.getState() : null,
      resumeCountdownMs: Math.round(this.resumeCountdownMs),
      silentMode: this.profile.silentMode,
      crtEnabled: this.profile.crtEnabled,
      beatVisualizerEnabled: this.profile.beatVisualizerEnabled,
      lastBreakdown: this.lastBreakdown,
      fpsEstimate: Math.round(1000 / this.avgFrameDeltaMs),
      frameTimeMs: Number(this.avgFrameTimeMs.toFixed(2)),
      nearMissPopup: this.nearMissPopup,
      nearMissStreak: this.nearMissStreak,
      doubleSync: this.doubleSyncChain,
      aathiramPerfectDrop: this.aathiramPerfectDrop,
      clashCounter: this.clashCounter.active ? this.clashCounter : null,
      bonus2D: this.bonus2D,
      tutorial: this.tutorial.enabled ? this.tutorial : null,
      ghostDeltaMs:
        this.ghostReplayTargetTimeMs !== null && this.phase === "CHASE_3D"
          ? Math.round(this.waveChaseElapsedMs - this.ghostReplayTargetTimeMs)
          : null,
      challengeTag: this.challengeTag,
      waveTheme: waveAtmos.theme,
    });
  }
}
