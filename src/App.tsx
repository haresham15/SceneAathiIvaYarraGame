import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compileGameAtlas, type GameAssetAtlas } from "./art/AtlasBaker";
import { AudioEngine } from "./audio/AudioEngine";
import { BootTitleOverlay } from "./components/BootTitleOverlay";
import { CharacterLocker } from "./components/CharacterLocker";
import { GameCanvasHost } from "./components/GameCanvasHost";
import { HudOverlay } from "./components/HudOverlay";
import { PauseAndBossCurtain } from "./components/PauseAndBossCurtain";
import { ResultsLeaderboard } from "./components/ResultsLeaderboard";
import { GameEngine } from "./engine/GameEngine";
import { flushOfflineLeaderboardQueue } from "./storage/LeaderboardClient";
import { PersistenceService } from "./storage/Persistence";
import { useGameStore } from "./state/useGameStore";
import type {
  CharacterId,
  GameMode,
  GamePhase,
  PlayerProfile,
} from "./types/game";

export function App() {
  const persistence = useMemo(() => new PersistenceService(), []);
  const audio = useMemo(() => new AudioEngine(), []);
  // Set when a run (Wave 1 clear) earns Maya, so the Ref 04 splash plays after results.
  const mayaEarnedInRun = useRef(false);
  const engine = useMemo(
    () =>
      new GameEngine(persistence, audio, {
        onHudSnapshot: (hud) => useGameStore.getState().setHud(hud),
        onProfileUpdated: (profile) => {
          const store = useGameStore.getState();
          if (
            !store.profile.unlocks.mayaUnlocked &&
            profile.unlocks.mayaUnlocked
          ) {
            mayaEarnedInRun.current = true;
          }
          store.setProfile(profile);
        },
        onSnapshotSaved: (snapshot) =>
          useGameStore.getState().setSavedSnapshot(snapshot),
      }),
    [persistence, audio],
  );

  const [atlas, setAtlas] = useState<GameAssetAtlas | null>(null);
  const [screenshotPhase, setScreenshotPhase] = useState<string | null>(null);
  const compiledOnce = useRef(false);

  const profile = useGameStore((s) => s.profile);
  const savedSnapshot = useGameStore((s) => s.savedSnapshot);
  const setBoot = useGameStore((s) => s.setBoot);
  const setProfile = useGameStore((s) => s.setProfile);
  const setSavedSnapshot = useGameStore((s) => s.setSavedSnapshot);
  const setPasswordError = useGameStore((s) => s.setPasswordError);
  const setActiveMenuDrawer = useGameStore((s) => s.setActiveMenuDrawer);
  const selectCharacter = useGameStore((s) => s.selectCharacter);
  const selectMode = useGameStore((s) => s.selectMode);

  // Menu components write the phase into the store; mirror it into the engine so
  // InputManager (which reads engine.getPhase()) never acts on a stale phase.
  useEffect(
    () =>
      useGameStore.subscribe((state, prev) => {
        const next = state.hud.phase;
        if (next !== prev.hud.phase && next !== engine.getPhase()) {
          engine.setPhase(next);
        }
      }),
    [engine],
  );

  useEffect(() => {
    engine.startLoop();
    // A persisted pagehide means the page is entering the back/forward cache
    // and may be restored; disposing then would leave the game silent.
    const onPageHide = (e: PageTransitionEvent) => {
      if (!e.persisted) audio.dispose();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      engine.stopLoop();
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [audio, engine]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as unknown as { __scene?: GameEngine }).__scene = engine;
    }
  }, [engine]);

  useEffect(() => {
    if (compiledOnce.current) return;
    compiledOnce.current = true;

    const loadedProfile = persistence.loadProfile();
    engine.setProfile(loadedProfile);
    setProfile(loadedProfile);
    setSavedSnapshot(persistence.loadRunSnapshot());
    void flushOfflineLeaderboardQueue();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const challengeSeed = params.get("challenge");
      const targetScore = params.get("target");
      const tag = params.get("tag");
      const cMode = params.get("mode");
      if (params.get("reducedMotion") === "1") {
        engine.setReducedMotion(true);
      }
      if (challengeSeed && /^\d+$/.test(challengeSeed)) {
        engine.setChallengeParams({
          seed: Number(challengeSeed),
          tag: tag ? tag.slice(0, 12) : "CHALLENGER",
          targetMs:
            targetScore && /^\d+$/.test(targetScore)
              ? Number(targetScore)
              : null,
        });
        if (cMode === "daily") selectMode("DAILY_SCENE");
        else if (cMode === "endless") selectMode("ENDLESS_PURSUIT");
        else selectMode("TAKEDOWN_SPEEDRUN");
      }
    }

    void compileGameAtlas(
      persistence,
      (progress) => setBoot(progress),
      () => audio.init(),
    ).then(async (builtAtlas) => {
      audio.attachTierBAudio(builtAtlas.tierBManifest?.audio);
      engine.attachAtlas(builtAtlas);
      setAtlas(builtAtlas);

      const params =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : null;
      const isShot = params?.get("screenshot") === "1";
      const reqPhase = params?.get("phase") as GamePhase | null;
      if (isShot && reqPhase) {
        if (reqPhase === "BONUS_2D") {
          engine.startBonusStage2D(
            useGameStore.getState().profile.selectedCharacter,
            false,
          );
        } else if (
          reqPhase === "CHASE_3D" ||
          reqPhase === "AATHIRAM_CLIMAX" ||
          reqPhase === "CLASH_2D" ||
          reqPhase === "PAUSED"
        ) {
          engine.startNewRun(
            "TAKEDOWN_SPEEDRUN",
            useGameStore.getState().profile.selectedCharacter,
          );
          if (reqPhase === "AATHIRAM_CLIMAX") {
            const climaxMs = Number(params?.get("climaxMs") ?? 1420);
            engine.previewClimaxFrame(
              Number.isFinite(climaxMs) ? climaxMs : 1420,
            );
          } else if (reqPhase === "CLASH_2D") {
            engine.previewClimaxFrame(3500);
          } else if (reqPhase !== "CHASE_3D") {
            engine.setPhase(reqPhase);
          }
        } else {
          engine.setPhase(reqPhase);
        }
      } else {
        engine.setPhase("BOOT_TITLE");
      }

      if (isShot && typeof document !== "undefined") {
        await document.fonts?.ready;
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            setScreenshotPhase(reqPhase ?? "BOOT_TITLE"),
          ),
        );
      }
    });
  }, [audio, engine, persistence, setBoot, setProfile, setSavedSnapshot]);

  const goToPhase = useCallback(
    (phase: GamePhase) => engine.setPhase(phase),
    [engine],
  );
  const unlockAudio = useCallback(() => audio.unlock(), [audio]);

  const commitProfile = (next: PlayerProfile) => {
    persistence.saveProfile(next);
    engine.setProfile(next);
    setProfile(next);
  };

  const toggleProfileFlag = (
    key:
      | "silentMode"
      | "crtEnabled"
      | "beatVisualizerEnabled"
      | "hapticsEnabled"
      | "reducedFlash",
  ) => {
    commitProfile({
      ...profile,
      [key]: !(profile[key] ?? key === "hapticsEnabled"),
    });
  };

  const toggleBossStyle = () => {
    commitProfile({
      ...profile,
      bossCurtainStyle:
        profile.bossCurtainStyle === "STUDY_NOTES" ? "MINIMAL" : "STUDY_NOTES",
    });
  };

  const handleSelectCharacter = (char: CharacterId) => {
    if (char === "MAYA" && !profile.unlocks.mayaUnlocked) return;
    commitProfile({ ...profile, selectedCharacter: char });
    selectCharacter(char);
  };

  const handleAttemptPassword = (
    password: string,
    playerTag: string,
  ): boolean => {
    const cleanTag = playerTag.trim().slice(0, 14) || profile.playerTag;
    const normalized = password.trim().replace(/\s+/g, " ").toUpperCase();
    if (normalized === "NAZRIYA NAZIM") {
      commitProfile({
        ...profile,
        playerTag: cleanTag,
        selectedCharacter: "MAYA",
        unlocks: { ...profile.unlocks, mayaUnlocked: true },
      });
      setPasswordError(null);
      goToPhase("SPLASH_MAYA_UNLOCKED");
      return true;
    }
    if (!password.trim()) {
      commitProfile({ ...profile, playerTag: cleanTag });
      goToPhase("CHAR_LOCKER");
      return true;
    }
    setPasswordError("INVALID CODE — HINT: MAYA ACTRESS FULL NAME");
    return false;
  };

  const handleStartMode = (mode: GameMode) => {
    selectMode(mode);
    setActiveMenuDrawer("NONE");
    engine.startNewRun(mode, profile.selectedCharacter);
  };

  const handleResumeRun = () => {
    if (!savedSnapshot) return;
    setActiveMenuDrawer("NONE");
    engine.resumeFromSnapshot(savedSnapshot);
  };

  const leaveResults = (target: "CHAR_LOCKER" | "BOOT_TITLE") => {
    if (mayaEarnedInRun.current) {
      mayaEarnedInRun.current = false;
      goToPhase("SPLASH_MAYA_UNLOCKED"); // splash advances to the locker
      return;
    }
    goToPhase(target);
  };

  const handleExitToTitle = () => {
    engine.enterPause("PAUSED"); // saves the RunSnapshot so RESUME RUN is offered
    goToPhase("BOOT_TITLE");
  };

  return (
    <main
      style={{
        width: "100%",
        height: "100dvh",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <GameCanvasHost engine={engine} onUserGesture={unlockAudio} />
      {screenshotPhase && (
        <div
          id="screenshot-ready"
          data-phase={screenshotPhase}
          aria-hidden="true"
          style={{ display: "none" }}
        />
      )}
      <HudOverlay
        atlas={atlas}
        onAction={(action) => engine.handleAction(action)}
        onExitToTitle={handleExitToTitle}
        onUserGesture={unlockAudio}
      />
      <BootTitleOverlay
        atlas={atlas}
        onStartPlay={() => goToPhase("SPLASH_PLAYER01")}
        onResumeRun={handleResumeRun}
        onToggleSilent={() => toggleProfileFlag("silentMode")}
        onBossKey={() => engine.handleAction("BOSS_KEY")}
        onAdvanceSplash={() => goToPhase("CHAR_LOCKER")}
        onOpenDrawer={(drawer) => setActiveMenuDrawer(drawer)}
        onUserGesture={unlockAudio}
      />
      <CharacterLocker
        atlas={atlas}
        onSelectCharacter={handleSelectCharacter}
        onAttemptPassword={handleAttemptPassword}
        onStartMode={handleStartMode}
        onStartBonus2D={() => {
          setActiveMenuDrawer("NONE");
          engine.startBonusStage2D(profile.selectedCharacter, true);
        }}
        onBackToTitle={() => goToPhase("BOOT_TITLE")}
        onOpenDrawer={(drawer) => setActiveMenuDrawer(drawer)}
        onUserGesture={unlockAudio}
      />
      <ResultsLeaderboard
        runSeed={engine.getSeed()}
        onRetry={() => {
          mayaEarnedInRun.current = false;
          engine.startNewRun(
            useGameStore.getState().hud.mode,
            profile.selectedCharacter,
          );
        }}
        onLocker={() => leaveResults("CHAR_LOCKER")}
        onTitle={() => leaveResults("BOOT_TITLE")}
        onPauseCheckpoint={() => engine.enterPause("PAUSED")}
        onCloseDrawer={() => setActiveMenuDrawer("NONE")}
      />
      <PauseAndBossCurtain
        onResume={() => engine.resumeFromPause()}
        onRestartRun={() => {
          mayaEarnedInRun.current = false;
          setActiveMenuDrawer("NONE");
          engine.startNewRun(
            useGameStore.getState().hud.mode,
            profile.selectedCharacter,
          );
        }}
        onSaveAndExit={() => {
          engine.saveRunSnapshot();
          goToPhase("BOOT_TITLE");
        }}
        onToggleSilent={() => toggleProfileFlag("silentMode")}
        onToggleCrt={() => toggleProfileFlag("crtEnabled")}
        onToggleBeatVisualizer={() =>
          toggleProfileFlag("beatVisualizerEnabled")
        }
        onToggleHaptics={() => toggleProfileFlag("hapticsEnabled")}
        onToggleReducedFlash={() => toggleProfileFlag("reducedFlash")}
        onToggleBossStyle={toggleBossStyle}
        onReplayTutorial={() => engine.replayTutorial()}
        onCloseDrawer={() => setActiveMenuDrawer("NONE")}
      />
    </main>
  );
}
