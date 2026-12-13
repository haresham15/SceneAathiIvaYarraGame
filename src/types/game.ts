import type { BonusStageState } from "../engine/BonusStage2D";
import type { ClashCounterState } from "../engine/ClashCounter";
import type { DoubleSyncChain } from "../engine/DoubleSyncChain";
import type { TutorialState } from "../engine/TutorialDirector";
import type { GhostReplay, WaveThemeId } from "./v2";

// Canonical immutable TypeScript contracts for SCENE: Pursuit of Easwaran

export type GamePhase =
  | "BOOT_LOADING"
  | "BOOT_TITLE"
  | "SPLASH_PLAYER01"
  | "CHAR_LOCKER"
  | "PASSWORD_MODAL"
  | "SPLASH_MAYA_UNLOCKED"
  | "MODE_SELECT"
  | "CHASE_3D"
  | "AATHIRAM_CLIMAX"
  | "CLASH_2D"
  | "BONUS_2D"
  | "PAUSED"
  | "RESUME_COUNTDOWN"
  | "BOSS_STEALTH"
  | "WAVE_CHECKPOINT"
  | "MISSION_COMPLETED"
  | "GAME_OVER";

export type CharacterId = "INBARAJ" | "MAYA";
export type GameMode = "TAKEDOWN_SPEEDRUN" | "ENDLESS_PURSUIT" | "DAILY_SCENE";
export type LaneIndex = -1 | 0 | 1;
export type ObstacleHeight = "LOW" | "HIGH" | "FULL";
export type RunModifier =
  "STANDARD" | "RUSH_HOUR" | "FESTIVAL_BAZAAR" | "COMMS_STATIC" | "NIGHT_NEON";

export interface PlayerState {
  character: CharacterId;
  lane: LaneIndex;
  laneVisualX: number; // Smoothly interpolated world X (-2.2 .. +2.2)
  laneSwitchTimerMs: number; // 0..110ms
  y: number; // Vertical meters (0 = ground, 2.2 = jump apex)
  jumpTimerMs: number; // 0..520ms
  isFastFalling: boolean;
  slideTimerMs: number; // 0..550ms
  hearts: number; // 0.0..6.0 in 0.5 increments
  stamina: number; // 0.0..5.0 segments
  overdriveTimerMs: number; // 0..3000ms
  invulnTimerMs: number; // 0..1200ms post-stumble i-frames
  bufferedAction: "LEFT" | "RIGHT" | "JUMP" | "SLIDE" | "OVERDRIVE" | null;
  bufferTimerMs: number; // 0..120ms
  coyoteTimerMs: number; // 0..80ms
}

export interface OverwatchPing {
  id: number;
  targetLane: LaneIndex;
  requiredAction: "LANE" | "JUMP" | "SLIDE";
  z: number; // World Z approaching player
  calloutText: string; // e.g., "AUTO CENTER — CUT RIGHT!"
  resolved: boolean;
  glitched: boolean; // True during Tier 3 Signal Jam
}

export interface ClashState {
  gauge: number; // 0..100 (starts at 35)
  pushbackPerSec: number; // 14 + (wave - 1) * 3.5, capped at 32
  elapsedMs: number;
  lastAcceptedTapMs: number; // Enforces >= 71.4ms gap (14 CPS cap)
  hitCount: number;
  dutchAngleTimerMs: number; // Triggers at 50%, 75%, 100%
  hitStopTimerMs: number; // 50ms impact freeze
  whiteOutlineTimerMs: number;
}

export interface RunSnapshot {
  schemaVersion: 1;
  savedAtIso: string;
  mode: GameMode;
  character: CharacterId;
  seed: number;
  prngState: number;
  wave: number;
  modifier: RunModifier;
  distanceRemainingM: number;
  totalDistanceM: number;
  chaseElapsedMs: number;
  hearts: number;
  stamina: number;
  coins: number;
  syncStreak: number;
  syncBonusTotal: number;
  overdriveSmashes: number;
  waveBonusTotal: number;
  score: number;
  tookDamageThisRun?: boolean;
  coinsNoDamage?: number;
  overwatchMatchedCount?: number;
  fastFallSlidesCount?: number;
  bestFastClashSec?: number | null;
}

// Extended deterministic engine, art, audio & progression contracts

export type OrientationMode = "LANDSCAPE" | "PORTRAIT";
export type ChaseTier = 1 | 2 | 3;

export interface PerspectiveConfig {
  orientation: OrientationMode;
  width: number;
  height: number;
  vpX: number;
  horizonY: number;
  focalLength: number;
  camX: number;
  camY: number;
  zOffset: number;
  lanes: readonly [number, number, number];
  roadHalfWidth: number;
  wallOffsetX: number;
}

export type InputAction =
  | "LEFT"
  | "RIGHT"
  | "JUMP"
  | "SLIDE"
  | "OVERDRIVE"
  | "CLASH_TAP"
  | "AATHIRAM_DROP"
  | "PAUSE"
  | "BOSS_KEY"
  | "TOGGLE_SILENT";

export type DpadDirection = "LEFT" | "RIGHT" | "UP" | "DOWN" | null;

export type ShopfrontKind =
  | "SHUTTERED_TERRACOTTA"
  | "TEXTILE_SHOP"
  | "ELECTRONICS_REPAIR"
  | "SWEET_SHOP"
  | "TEA_STALL"
  | "PROVISION_STORE"
  | "HARDWARE_STORE";

export type ObstacleKind =
  | "PARKED_AUTO"
  | "MOVING_AUTO"
  | "SPICE_SACKS"
  | "PEDESTRIAN"
  | "ANGRY_EMOJI_PAIR"
  | "CAMEO_BLOCKER";

export interface ObstacleEntity {
  id: number;
  lane: LaneIndex;
  targetLane: LaneIndex;
  worldX: number;
  z: number;
  height: ObstacleHeight;
  kind: ObstacleKind;
  smashed: boolean;
  hitPlayer: boolean;
  bobPhase: number;
}

export interface CoinEntity {
  id: number;
  lane: LaneIndex;
  worldX: number;
  worldY: number;
  z: number;
  collected: boolean;
}

export interface ShopfrontSlot {
  z: number;
  leftKind: ShopfrontKind;
  rightKind: ShopfrontKind;
}

export interface ObstacleRow {
  zOffsetM: number;
  cells: readonly [
    ObstacleHeight | null,
    ObstacleHeight | null,
    ObstacleHeight | null,
  ];
  kinds: readonly [
    ObstacleKind | null,
    ObstacleKind | null,
    ObstacleKind | null,
  ];
  coinLanes: readonly LaneIndex[];
  coinArcHeight: number;
  isDense: boolean;
}

export interface BazaarChunk {
  chunkIndex: number;
  lengthM: 100;
  tier: ChaseTier;
  modifier: RunModifier;
  rows: ObstacleRow[];
  shopfronts: ShopfrontSlot[];
}

export type CommsMood = "NEUTRAL" | "ALERT" | "HYPE";

export interface CommsState {
  speaker: CharacterId; // Maya when playing Inbaraj; Inbaraj when playing Maya
  callout: string;
  mood: CommsMood;
  talkFrame: 0 | 1 | 2;
  dpadFlash: DpadDirection;
  dpadFlashMs: number;
  staminaPulseMs: number;
  glitched: boolean;
}

export type AathiramSubPhase =
  "TRAFFIC_LOCK" | "CAR_ROOF_VAULT" | "I_FEEL_IT" | "I_SEE_YOU_DROP";

export interface AathiramState {
  elapsedMs: number;
  totalDurationMs: 3450;
  subPhase: AathiramSubPhase;
  subtitleText: string;
  wordsVisible: number;
  beatRingProgress: number; // 0..1 converging toward 3350ms
  negativeFlashMs: number; // 50ms Cyan-White Negative Glitch Flash
  chromaticSliceMs: number; // 60ms RGB slice at 1740..1800ms
}

export type ArcadeGrade = "S+" | "S" | "A" | "B" | "C";

export interface ScoreBreakdown {
  mode: GameMode;
  character: CharacterId;
  wave: number;
  chaseSeconds: number;
  clashDurationSec: number;
  heartsRemaining: number;
  coinsCollected: number;
  syncBonusTotal: number;
  overdriveSmashes: number;
  waveBonusTotal: number;
  catchTimeBonus: number;
  coinAndSyncPoints: number;
  clashSpeedBonus: number;
  healthMultiplier: number;
  permanentMultiplier: number;
  finalScore: number;
  grade: ArcadeGrade;
  distanceMeters: number;
}

export type MissionTemplateId =
  | "OVERWATCH_PINGS"
  | "NO_DAMAGE_COINS"
  | "REACH_WAVE"
  | "FAST_CLASH"
  | "FAST_FALL_SLIDES"
  | "OVERDRIVE_SMASHES";

export interface ActiveMission {
  id: string;
  templateId: MissionTemplateId;
  label: string;
  target: number;
  progress: number;
  completed: boolean;
}

export type MasteryBadgeId =
  "WAVE_3_VETERAN" | "ZERO_HIT_GHOST" | "HUNDRED_K_CLUB" | "SEVEN_DAY_STREAK";

export interface UnlockFlags {
  mayaUnlocked: boolean;
  crtFilterUnlocked: boolean;
  beatVisualizerUnlocked: boolean;
  badges: MasteryBadgeId[];
}

export type LeaderboardTab = "TAKEDOWN_TIME" | "ENDLESS_SCORE" | "DAILY_SCENE";

export interface LeaderboardEntry {
  id: string;
  playerTag: string;
  mode: GameMode;
  score: number;
  timeSec: number;
  wave: number;
  character: CharacterId;
  grade: ArcadeGrade;
  dateUtc: string;
  firstAttemptCrown?: boolean;
}

export interface PlayerProfile {
  schemaVersion: 1;
  playerTag: string;
  selectedCharacter: CharacterId;
  permanentMultiplier: number; // 1..30
  missionSetIndex: number;
  activeMissions: ActiveMission[];
  runsAttempted: number;
  bestTakedownScore: number;
  bestEndlessScore: number;
  bestWave: number;
  unlocks: UnlockFlags;
  crtEnabled: boolean;
  beatVisualizerEnabled: boolean;
  silentMode: boolean;
  dailyUtcDate: string; // YYYY-MM-DD
  dailyAttemptsToday: number;
  dailyFirstAttemptCrown: boolean;
  dailyStreak: number;
  lastDailyPlayedDate: string | null;
  leaderboards: Record<LeaderboardTab, LeaderboardEntry[]>;
  hapticsEnabled?: boolean;
  reducedFlash?: boolean;
  bossCurtainStyle?: "MINIMAL" | "STUDY_NOTES";
  tutorialCompleted?: boolean;
  bonus2DUnlocked?: boolean;
  personalBestGhost?: GhostReplay | null;
}

export interface BootProgress {
  percent: number;
  stageLabel: string;
  fontsReady: boolean;
  spritesReady: boolean;
  comicsReady: boolean;
  audioStorageReady: boolean;
  complete: boolean;
}

export interface ParallaxLayerSet {
  scene: string | null;
  mid: string | null;
  near: string | null;
  wipe?: string | null;
}

export interface CommsExpressionSet {
  neutral: string | null;
  alert: string | null;
  hype: string | null;
}

export interface SpriteStripSpec {
  src: string;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  whiteRimSrc?: string | null;
}

export interface TierBAssetManifest {
  version: number;
  sprites: Record<string, string | null>;
  comics: Record<string, string | null>;
  audio: Record<string, string | null>;
  parallax?: Record<string, ParallaxLayerSet | null>;
  expressions?: Record<string, CommsExpressionSet | null>;
  spriteStrips?: Record<string, SpriteStripSpec | null>;
  models?: Record<string, string | null>;
  tierBImages?: Record<string, string | null>;
}

export interface HudSnapshot {
  phase: GamePhase;
  previousActivePhase: GamePhase | null;
  mode: GameMode;
  character: CharacterId;
  wave: number;
  tier: ChaseTier;
  modifier: RunModifier;
  hearts: number;
  stamina: number;
  overdriveActive: boolean;
  distanceRemainingM: number;
  totalDistanceM: number;
  chaseElapsedMs: number;
  score: number;
  coins: number;
  syncStreak: number;
  permanentMultiplier: number;
  clashGauge: number;
  clashTimeMs: number;
  clashHits: number;
  dpadFlash: DpadDirection;
  comms: CommsState;
  aathiram: AathiramState | null;
  resumeCountdownMs: number;
  silentMode: boolean;
  crtEnabled: boolean;
  beatVisualizerEnabled: boolean;
  lastBreakdown: ScoreBreakdown | null;
  fpsEstimate: number;
  frameTimeMs: number;
  nearMissPopup?: { label: string; ttlMs: number } | null;
  nearMissStreak?: number;
  doubleSync?: DoubleSyncChain | null;
  aathiramPerfectDrop?: boolean | null;
  clashCounter?: ClashCounterState | null;
  bonus2D?: BonusStageState | null;
  tutorial?: TutorialState | null;
  ghostDeltaMs?: number | null;
  challengeTag?: string | null;
  waveTheme?: WaveThemeId;
}
