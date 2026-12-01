import { create } from "zustand";
import type {
  BootProgress,
  CharacterId,
  GameMode,
  GamePhase,
  HudSnapshot,
  PlayerProfile,
  RunSnapshot,
} from "../types/game";
import { createDefaultProfile } from "../storage/Persistence";

export const INITIAL_BOOT_PROGRESS: BootProgress = {
  percent: 0,
  stageLabel: "LOADING PIXEL FONTS...",
  fontsReady: false,
  spritesReady: false,
  comicsReady: false,
  audioStorageReady: false,
  complete: false,
};

export const INITIAL_HUD_SNAPSHOT: HudSnapshot = {
  phase: "BOOT_LOADING",
  previousActivePhase: null,
  mode: "TAKEDOWN_SPEEDRUN",
  character: "INBARAJ",
  wave: 1,
  tier: 1,
  modifier: "STANDARD",
  hearts: 6.0,
  stamina: 0.0,
  overdriveActive: false,
  distanceRemainingM: 150.0,
  totalDistanceM: 0,
  chaseElapsedMs: 0,
  score: 0,
  coins: 0,
  syncStreak: 0,
  permanentMultiplier: 1,
  clashGauge: 35,
  clashTimeMs: 0,
  clashHits: 0,
  dpadFlash: null,
  comms: {
    speaker: "MAYA",
    callout: "LOCK ON TARGET!",
    mood: "NEUTRAL",
    talkFrame: 0,
    dpadFlash: null,
    dpadFlashMs: 0,
    staminaPulseMs: 0,
    glitched: false,
  },
  aathiram: null,
  resumeCountdownMs: 0,
  silentMode: false,
  crtEnabled: false,
  beatVisualizerEnabled: false,
  lastBreakdown: null,
  fpsEstimate: 60,
  frameTimeMs: 0,
  nearMissPopup: null,
  nearMissStreak: 0,
  doubleSync: null,
  aathiramPerfectDrop: null,
  clashCounter: null,
  bonus2D: null,
  tutorial: null,
  ghostDeltaMs: null,
  challengeTag: null,
  waveTheme: "SUNSET_SYNTH",
};

interface GameUiStore {
  boot: BootProgress;
  hud: HudSnapshot;
  profile: PlayerProfile;
  savedSnapshot: RunSnapshot | null;
  turntableAngle: number;
  passwordError: string | null;
  activeMenuDrawer:
    "NONE" | "MISSIONS" | "OPTIONS" | "LEADERBOARD" | "CONTROLS";
  setBoot: (boot: BootProgress) => void;
  setHud: (hud: HudSnapshot) => void;
  setPhase: (phase: GamePhase) => void;
  setProfile: (profile: PlayerProfile) => void;
  setSavedSnapshot: (snapshot: RunSnapshot | null) => void;
  setTurntableAngle: (angle: number) => void;
  setPasswordError: (err: string | null) => void;
  setActiveMenuDrawer: (
    drawer: "NONE" | "MISSIONS" | "OPTIONS" | "LEADERBOARD" | "CONTROLS",
  ) => void;
  selectCharacter: (character: CharacterId) => void;
  selectMode: (mode: GameMode) => void;
}

export const useGameStore = create<GameUiStore>()((set) => ({
  boot: INITIAL_BOOT_PROGRESS,
  hud: INITIAL_HUD_SNAPSHOT,
  profile: createDefaultProfile(),
  savedSnapshot: null,
  turntableAngle: 0,
  passwordError: null,
  activeMenuDrawer: "NONE",
  setBoot: (boot) => set({ boot }),
  setHud: (hud) => set({ hud }),
  setPhase: (phase) =>
    set((state) => ({
      hud: {
        ...state.hud,
        phase,
      },
    })),
  setProfile: (profile) =>
    set((state) => ({
      profile,
      hud: {
        ...state.hud,
        character: profile.selectedCharacter,
        permanentMultiplier: profile.permanentMultiplier,
        silentMode: profile.silentMode,
        crtEnabled: profile.crtEnabled,
        beatVisualizerEnabled: profile.beatVisualizerEnabled,
      },
    })),
  setSavedSnapshot: (savedSnapshot) => set({ savedSnapshot }),
  setTurntableAngle: (turntableAngle) =>
    set({ turntableAngle: ((turntableAngle % 8) + 8) % 8 }),
  setPasswordError: (passwordError) => set({ passwordError }),
  setActiveMenuDrawer: (activeMenuDrawer) => set({ activeMenuDrawer }),
  selectCharacter: (character) =>
    set((state) => ({
      profile: { ...state.profile, selectedCharacter: character },
      hud: { ...state.hud, character },
    })),
  selectMode: (mode) =>
    set((state) => ({
      hud: { ...state.hud, mode },
    })),
}));
