import { useEffect } from "react";
import { PALETTE } from "../art/Palette";
import { useShallow } from "zustand/react/shallow";
import { useGameStore } from "../state/useGameStore";
import type { ActiveMission } from "../types/game";

export interface PauseAndBossCurtainProps {
  onResume: () => void;
  onRestartRun?: () => void;
  onSaveAndExit: () => void;
  onToggleSilent: () => void;
  onToggleCrt: () => void;
  onToggleBeatVisualizer: () => void;
  onToggleHaptics?: () => void;
  onToggleReducedFlash?: () => void;
  onToggleBossStyle?: () => void;
  onReplayTutorial?: () => void;
  onCloseDrawer: () => void;
}

const DRAWER_TITLES: Record<"MISSIONS" | "OPTIONS" | "CONTROLS", string> = {
  MISSIONS: "ACTIVE MISSIONS",
  OPTIONS: "CLASS & DISPLAY OPTIONS",
  CONTROLS: "ONE-HANDED CONTROLS",
};

const CONTROLS_ROWS: ReadonlyArray<{
  scheme: string;
  inputs: string;
  action: string;
}> = [
  {
    scheme: "Left-Hand",
    inputs: "WASD + Space + LShift",
    action: "Lanes / Jump / Slide / Overdrive & Clash",
  },
  {
    scheme: "Right-Hand",
    inputs: "Arrows + Enter + RShift",
    action: "Lanes / Jump / Slide / Overdrive & Clash",
  },
  {
    scheme: "iPhone Touch",
    inputs: "22px swipe + lower-screen Clash tap",
    action: "Swipe steer & vault; tap lower screen in Clash",
  },
  {
    scheme: "Boss Key",
    inputs: "B",
    action: "Toggle matte stealth pause screen",
  },
  {
    scheme: "Silent Mode",
    inputs: "M",
    action: "Toggle Silent Visual-Playable Mode",
  },
];

function getCountdownLabel(resumeCountdownMs: number): string {
  if (resumeCountdownMs > 1200) return "3...";
  if (resumeCountdownMs > 600) return "2...";
  if (resumeCountdownMs > 150) return "1...";
  return "GO!";
}

function CheckIcon({ color }: { color: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect x="1" y="1" width="12" height="12" stroke={color} strokeWidth="2" />
      <path d="M3.5 7.2L6 9.5L10.5 4.5" stroke={color} strokeWidth="2" />
    </svg>
  );
}

function MissionCard({
  mission,
  highlighted,
}: {
  mission: ActiveMission;
  highlighted: boolean;
}) {
  const safeTarget = Math.max(1, mission.target);
  const clampedProgress = Math.min(mission.progress, safeTarget);
  const pct = Math.round((clampedProgress / safeTarget) * 100);
  const accentColor = mission.completed
    ? PALETTE.NEON_LIME
    : PALETTE.ELECTRIC_CYAN;

  return (
    <li
      style={{
        listStyle: "none",
        padding: "10px 12px",
        backgroundColor: PALETTE.ASPHALT_DARK,
        border: `2px solid ${
          mission.completed
            ? PALETTE.NEON_LIME
            : highlighted
              ? PALETTE.ACID_YELLOW
              : PALETTE.ASPHALT_STRIPE
        }`,
        display: "flex",
        flexDirection: "column",
        gap: "6px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "10px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            minWidth: 0,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: "8px",
              height: "8px",
              backgroundColor: accentColor,
              display: "inline-block",
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontFamily: "var(--font-pixel-ui)",
              fontSize: "12px",
              lineHeight: 1.35,
              color: PALETTE.PURE_WHITE,
            }}
          >
            {mission.label}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            flexShrink: 0,
            fontFamily: "var(--font-display)",
            fontSize: "10px",
            color: accentColor,
          }}
        >
          {mission.completed && <CheckIcon color={PALETTE.NEON_LIME} />}
          <span>
            {clampedProgress}/{mission.target}
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={mission.label}
        aria-valuemin={0}
        aria-valuemax={safeTarget}
        aria-valuenow={clampedProgress}
        style={{
          width: "100%",
          height: "10px",
          backgroundColor: PALETTE.INK_BLACK,
          border: `1px solid ${PALETTE.SILVER_DARK}`,
          padding: "1px",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            backgroundColor: accentColor,
            transition: "width 140ms linear",
          }}
        />
      </div>
    </li>
  );
}

export function PauseAndBossCurtain({
  onResume,
  onRestartRun,
  onSaveAndExit,
  onToggleSilent,
  onToggleCrt,
  onToggleBeatVisualizer,
  onToggleHaptics,
  onToggleReducedFlash,
  onToggleBossStyle,
  onReplayTutorial,
  onCloseDrawer,
}: PauseAndBossCurtainProps) {
  const hud = useGameStore(
    useShallow((s) => ({
      phase: s.hud.phase,
      silentMode: s.hud.silentMode,
      crtEnabled: s.hud.crtEnabled,
      beatVisualizerEnabled: s.hud.beatVisualizerEnabled,
      permanentMultiplier: s.hud.permanentMultiplier,
      resumeCountdownMs: s.hud.resumeCountdownMs,
    })),
  );
  const profile = useGameStore((s) => s.profile);
  const activeMenuDrawer = useGameStore((s) => s.activeMenuDrawer);
  const setActiveMenuDrawer = useGameStore((s) => s.setActiveMenuDrawer);

  const isDrawer =
    activeMenuDrawer === "MISSIONS" ||
    activeMenuDrawer === "OPTIONS" ||
    activeMenuDrawer === "CONTROLS";
  const isPaused = hud.phase === "PAUSED";
  const activeTab: "OPTIONS" | "MISSIONS" | "CONTROLS" =
    activeMenuDrawer === "MISSIONS" ||
    activeMenuDrawer === "OPTIONS" ||
    activeMenuDrawer === "CONTROLS"
      ? activeMenuDrawer
      : "OPTIONS";

  useEffect(() => {
    if (!isDrawer || isPaused) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseDrawer();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDrawer, isPaused, onCloseDrawer]);

  // 1. BOSS KEY STEALTH CURTAIN (Minimal Matte or Disguised Study Notes)
  if (hud.phase === "BOSS_STEALTH") {
    const isNotes = profile.bossCurtainStyle === "STUDY_NOTES";
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Stealth Pause Screen"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 100,
          backgroundColor: isNotes ? "#121318" : PALETTE.STEALTH_BG,
          color: isNotes ? "#D4D7DF" : PALETTE.STEALTH_TEXT,
          display: "flex",
          flexDirection: "column",
          alignItems: isNotes ? "flex-start" : "center",
          justifyContent: isNotes ? "flex-start" : "center",
          gap: "18px",
          padding: isNotes ? "32px max(24px, 8vw)" : "24px",
          fontFamily:
            "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          boxShadow: "none",
          overflowY: "auto",
        }}
      >
        {isNotes ? (
          <div
            style={{
              maxWidth: "680px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "16px", color: "#E5E7EB" }}>
              CSE Notes - Review (Distributed Systems &amp; Concurrency)
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: "12px",
                lineHeight: 1.6,
                color: "#9CA3AF",
              }}
            >
              1. Raft Consensus: Leader election randomized timeout [150ms,
              300ms] avoids split votes.
            </p>
            <p
              style={{
                margin: 0,
                fontSize: "12px",
                lineHeight: 1.6,
                color: "#9CA3AF",
              }}
            >
              2. Two-Phase Commit (2PC): Coordinator prepare phase vs commit
              phase; blocking risk on coordinator crash.
            </p>
            <p
              style={{
                margin: 0,
                fontSize: "12px",
                lineHeight: 1.6,
                color: "#9CA3AF",
              }}
            >
              3. Vector Clocks: Partial ordering of causal events; A -&gt; B iff
              V(A) &lt; V(B).
            </p>
          </div>
        ) : (
          <p
            style={{
              margin: 0,
              fontSize: "13px",
              letterSpacing: "0.12em",
              color: PALETTE.STEALTH_TEXT,
              textAlign: "center",
            }}
          >
            PAUSED — PRESS B TO RESUME
          </p>
        )}
        <button
          type="button"
          onClick={onResume}
          style={{
            minHeight: "44px",
            minWidth: "112px",
            padding: "10px 18px",
            backgroundColor: isNotes ? "#1E2028" : PALETTE.STEALTH_BG,
            color: isNotes ? "#D4D7DF" : PALETTE.STEALTH_TEXT,
            border: `1px solid ${isNotes ? "#4B5563" : PALETTE.STEALTH_TEXT}`,
            borderRadius: "4px",
            fontFamily:
              "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            fontSize: "12px",
            letterSpacing: "0.08em",
            cursor: "pointer",
            boxShadow: "none",
          }}
        >
          Resume
        </button>
      </div>
    );
  }

  // 2. RESUME COUNTDOWN SCRIM
  if (hud.phase === "RESUME_COUNTDOWN") {
    const countdownLabel = getCountdownLabel(hud.resumeCountdownMs);
    const isGo = hud.resumeCountdownMs <= 150;

    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Resuming pursuit"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 90,
          backgroundColor: "rgba(13, 10, 20, 0.72)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "14px",
          padding: "24px",
          pointerEvents: "auto",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "clamp(10px, 1.8vw, 14px)",
            letterSpacing: "0.18em",
            color: PALETTE.ELECTRIC_CYAN,
            textShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
          }}
        >
          RESUMING PURSUIT
        </span>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "clamp(44px, 11vw, 96px)",
            lineHeight: 1,
            color: isGo ? PALETTE.NEON_LIME : PALETTE.ACID_YELLOW,
            textShadow: `4px 4px 0 ${PALETTE.INK_BLACK}, -2px -2px 0 ${PALETTE.ARCADE_PINK}`,
          }}
        >
          {countdownLabel}
        </div>
      </div>
    );
  }

  // 3. PAUSED DIALOG OR MENU DRAWER (MISSIONS / OPTIONS / CONTROLS)
  if (!isPaused && !isDrawer) {
    return null;
  }

  const headerTitle = isPaused
    ? "PAUSED"
    : DRAWER_TITLES[activeMenuDrawer as "MISSIONS" | "OPTIONS" | "CONTROLS"];
  const multiplierValue = Math.max(
    1,
    Math.min(30, hud.permanentMultiplier || profile.permanentMultiplier),
  );
  const runsTowardCrt = Math.min(3, Math.max(0, profile.runsAttempted));
  const crtUnlocked = profile.unlocks.crtFilterUnlocked;
  const beatUnlocked = profile.unlocks.beatVisualizerUnlocked;

  const handlePrimaryClose = () => {
    if (isPaused) {
      if (isDrawer) onCloseDrawer();
      onResume();
    } else {
      onCloseDrawer();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-curtain-title"
      className="safe-area-hud"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPaused) {
          onCloseDrawer();
        }
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 85,
        backgroundColor: "rgba(13, 10, 20, 0.86)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "14px",
      }}
    >
      <div
        className="arcade-scroll ui-modal-enter"
        style={{
          width: "min(760px, 100%)",
          maxHeight: "90dvh",
          overflowY: "auto",
          backgroundColor: PALETTE.DARK_PURPLE,
          border: `3px solid ${PALETTE.ELECTRIC_CYAN}`,
          boxShadow: `0 0 0 2px ${PALETTE.INK_BLACK}, 0 8px 0 ${PALETTE.INK_BLACK}`,
          padding: "clamp(14px, 2.4vw, 22px)",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        {/* Header */}
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            borderBottom: `2px solid ${PALETTE.ASPHALT_STRIPE}`,
            paddingBottom: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <h2
              id="pause-curtain-title"
              style={{
                margin: 0,
                fontFamily: "var(--font-display)",
                fontSize: "clamp(14px, 2.4vw, 20px)",
                color: PALETTE.ACID_YELLOW,
                textShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
              }}
            >
              {headerTitle}
            </h2>
            <span
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "10px",
                padding: "5px 8px",
                backgroundColor: PALETTE.DEEP_PURPLE,
                border: `2px solid ${PALETTE.GOLD_COIN}`,
                color: PALETTE.GOLD_COIN,
              }}
            >
              {multiplierValue}x MULTIPLIER
            </span>
          </div>

          <button
            type="button"
            onClick={handlePrimaryClose}
            className="arcade-btn-3d"
            style={{
              minHeight: "44px",
              minWidth: "96px",
              padding: "10px 16px",
              backgroundColor: isPaused
                ? PALETTE.NEON_LIME
                : PALETTE.ARCADE_PINK_BTN,
              color: isPaused ? PALETTE.INK_BLACK : PALETTE.PURE_WHITE,
              fontSize: "11px",
            }}
          >
            {isPaused ? "RESUME" : "CLOSE"}
          </button>
        </header>

        {/* Tabbed Drawer Navigation (OPTIONS | MISSIONS | CONTROLS) */}
        <div
          role="tablist"
          aria-label="Menu Sections"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: "8px",
          }}
        >
          {(["OPTIONS", "MISSIONS", "CONTROLS"] as const).map((tab) => {
            const selected = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveMenuDrawer(tab)}
                className="arcade-tab-btn"
                style={{
                  backgroundColor: selected
                    ? PALETTE.ELECTRIC_CYAN
                    : PALETTE.ASPHALT_DARK,
                  color: selected ? PALETTE.INK_BLACK : PALETTE.PURE_WHITE,
                  boxShadow: selected ? `0 3px 0 ${PALETTE.INK_BLACK}` : "none",
                }}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Active Skill Missions (3) */}
        {activeTab === "MISSIONS" && (
          <section
            role="tabpanel"
            aria-label="Active Skill Missions"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              border:
                activeMenuDrawer === "MISSIONS"
                  ? `2px solid ${PALETTE.ACID_YELLOW}`
                  : `1px solid ${PALETTE.ASPHALT_STRIPE}`,
              padding: "12px",
              backgroundColor: PALETTE.DEEP_PURPLE,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <h3
                style={{
                  margin: 0,
                  fontFamily: "var(--font-display)",
                  fontSize: "11px",
                  color: PALETTE.ELECTRIC_CYAN,
                  letterSpacing: "0.06em",
                }}
              >
                SKILL MISSIONS (SET {profile.missionSetIndex + 1})
              </h3>
              <span
                style={{
                  fontFamily: "var(--font-pixel-ui)",
                  fontSize: "11px",
                  color: PALETTE.SILVER_LIGHT,
                }}
              >
                COMPLETE ALL 3 FOR +1x PERMANENT (MAX 30x)
              </span>
            </div>

            <ul
              style={{
                margin: 0,
                padding: 0,
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {profile.activeMissions.slice(0, 3).map((mission) => (
                <MissionCard
                  key={mission.id}
                  mission={mission}
                  highlighted={activeMenuDrawer === "MISSIONS"}
                />
              ))}
            </ul>
          </section>
        )}

        {/* Class Mode Controls */}
        {activeTab === "OPTIONS" && (
          <section
            role="tabpanel"
            aria-label="Class Mode Controls"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              border:
                activeMenuDrawer === "OPTIONS"
                  ? `2px solid ${PALETTE.ACID_YELLOW}`
                  : `1px solid ${PALETTE.ASPHALT_STRIPE}`,
              padding: "12px",
              backgroundColor: PALETTE.DEEP_PURPLE,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontFamily: "var(--font-display)",
                fontSize: "11px",
                color: PALETTE.ELECTRIC_CYAN,
                letterSpacing: "0.06em",
              }}
            >
              CLASS MODE CONTROLS
            </h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "10px",
              }}
            >
              {/* Silent Visual-Playable Mode (M) */}
              <button
                type="button"
                onClick={onToggleSilent}
                aria-pressed={hud.silentMode}
                className="arcade-btn-3d"
                style={{
                  minHeight: "44px",
                  padding: "10px 12px",
                  backgroundColor: hud.silentMode
                    ? PALETTE.ELECTRIC_CYAN_DIM
                    : PALETTE.ASPHALT_DARK,
                  color: PALETTE.PURE_WHITE,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  textAlign: "left",
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-pixel-ui)",
                    fontSize: "12px",
                  }}
                >
                  Silent Visual-Playable Mode (M)
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "10px",
                    color: hud.silentMode
                      ? PALETTE.ACID_YELLOW
                      : PALETTE.SILVER_LIGHT,
                    flexShrink: 0,
                  }}
                >
                  {hud.silentMode ? "ON" : "OFF"}
                </span>
              </button>

              {/* CRT TV Filter */}
              <button
                type="button"
                onClick={onToggleCrt}
                disabled={!crtUnlocked}
                aria-pressed={crtUnlocked ? hud.crtEnabled : false}
                className="arcade-btn-3d"
                style={{
                  minHeight: "44px",
                  padding: "10px 12px",
                  backgroundColor: !crtUnlocked
                    ? PALETTE.STEALTH_BG
                    : hud.crtEnabled
                      ? PALETTE.SYNTH_PURPLE
                      : PALETTE.ASPHALT_DARK,
                  color: crtUnlocked ? PALETTE.PURE_WHITE : PALETTE.SILVER_DARK,
                  cursor: crtUnlocked ? "pointer" : "not-allowed",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  justifyContent: "center",
                  gap: "4px",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "12px",
                    }}
                  >
                    CRT TV Filter
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "10px",
                      color: !crtUnlocked
                        ? PALETTE.SILVER_DARK
                        : hud.crtEnabled
                          ? PALETTE.NEON_LIME
                          : PALETTE.SILVER_LIGHT,
                    }}
                  >
                    {crtUnlocked ? (hud.crtEnabled ? "ON" : "OFF") : "LOCKED"}
                  </span>
                </div>
                {!crtUnlocked && (
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "11px",
                      color: PALETTE.SILVER_LIGHT,
                    }}
                  >
                    Unlocks after 3 runs: {runsTowardCrt}/3
                  </span>
                )}
              </button>

              {/* Aathiram Beat-Visualizer HUD */}
              <button
                type="button"
                onClick={onToggleBeatVisualizer}
                disabled={!beatUnlocked}
                aria-pressed={beatUnlocked ? hud.beatVisualizerEnabled : false}
                className="arcade-btn-3d"
                style={{
                  minHeight: "44px",
                  padding: "10px 12px",
                  backgroundColor: !beatUnlocked
                    ? PALETTE.STEALTH_BG
                    : hud.beatVisualizerEnabled
                      ? PALETTE.ARCADE_PINK_SHADOW
                      : PALETTE.ASPHALT_DARK,
                  color: beatUnlocked
                    ? PALETTE.PURE_WHITE
                    : PALETTE.SILVER_DARK,
                  cursor: beatUnlocked ? "pointer" : "not-allowed",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  justifyContent: "center",
                  gap: "4px",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "12px",
                    }}
                  >
                    Aathiram Beat-Visualizer HUD
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "10px",
                      color: !beatUnlocked
                        ? PALETTE.SILVER_DARK
                        : hud.beatVisualizerEnabled
                          ? PALETTE.ACID_YELLOW
                          : PALETTE.SILVER_LIGHT,
                    }}
                  >
                    {beatUnlocked
                      ? hud.beatVisualizerEnabled
                        ? "ON"
                        : "OFF"
                      : "LOCKED"}
                  </span>
                </div>
                {!beatUnlocked && (
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "11px",
                      color: PALETTE.SILVER_LIGHT,
                    }}
                  >
                    Unlocks at S or S+ rank
                  </span>
                )}
              </button>

              {onToggleHaptics && (
                <button
                  type="button"
                  onClick={onToggleHaptics}
                  aria-pressed={profile.hapticsEnabled ?? true}
                  className="arcade-btn-3d"
                  style={{
                    minHeight: "44px",
                    padding: "10px 12px",
                    backgroundColor:
                      (profile.hapticsEnabled ?? true)
                        ? PALETTE.SYNTH_PURPLE
                        : PALETTE.ASPHALT_DARK,
                    color: PALETTE.PURE_WHITE,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "12px",
                    }}
                  >
                    Mobile Haptics
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "10px",
                      color: PALETTE.ELECTRIC_CYAN,
                    }}
                  >
                    {(profile.hapticsEnabled ?? true) ? "ON" : "OFF"}
                  </span>
                </button>
              )}

              {onToggleReducedFlash && (
                <button
                  type="button"
                  onClick={onToggleReducedFlash}
                  aria-pressed={Boolean(profile.reducedFlash)}
                  className="arcade-btn-3d"
                  style={{
                    minHeight: "44px",
                    padding: "10px 12px",
                    backgroundColor: profile.reducedFlash
                      ? PALETTE.SYNTH_PURPLE
                      : PALETTE.ASPHALT_DARK,
                    color: PALETTE.PURE_WHITE,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "12px",
                    }}
                  >
                    Reduced-Flash Mode
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "10px",
                      color: PALETTE.ELECTRIC_CYAN,
                    }}
                  >
                    {profile.reducedFlash ? "ON" : "OFF"}
                  </span>
                </button>
              )}

              {onToggleBossStyle && (
                <button
                  type="button"
                  onClick={onToggleBossStyle}
                  className="arcade-btn-3d"
                  style={{
                    minHeight: "44px",
                    padding: "10px 12px",
                    backgroundColor: PALETTE.ASPHALT_DARK,
                    color: PALETTE.PURE_WHITE,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "12px",
                    }}
                  >
                    Boss Curtain
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "10px",
                      color: PALETTE.ACID_YELLOW,
                    }}
                  >
                    {profile.bossCurtainStyle === "STUDY_NOTES"
                      ? "CSE NOTES"
                      : "MINIMAL"}
                  </span>
                </button>
              )}

              {onReplayTutorial && (
                <button
                  type="button"
                  onClick={onReplayTutorial}
                  className="arcade-btn-3d"
                  style={{
                    minHeight: "44px",
                    padding: "10px 12px",
                    backgroundColor: PALETTE.ASPHALT_DARK,
                    color: PALETTE.PURE_WHITE,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-pixel-ui)",
                      fontSize: "12px",
                    }}
                  >
                    Run-1 Guided Tutorial
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "10px",
                      color: PALETTE.NEON_LIME,
                    }}
                  >
                    {profile.tutorialCompleted ? "REPLAY" : "ARMED"}
                  </span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* One-Handed Controls Reference Table */}
        {activeTab === "CONTROLS" && (
          <section
            role="tabpanel"
            aria-label="One-Handed Controls Reference"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              border:
                activeMenuDrawer === "CONTROLS"
                  ? `2px solid ${PALETTE.ACID_YELLOW}`
                  : `1px solid ${PALETTE.ASPHALT_STRIPE}`,
              padding: "12px",
              backgroundColor: PALETTE.DEEP_PURPLE,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontFamily: "var(--font-display)",
                fontSize: "11px",
                color: PALETTE.ELECTRIC_CYAN,
                letterSpacing: "0.06em",
              }}
            >
              ONE-HANDED CONTROLS REFERENCE
            </h3>

            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontFamily: "var(--font-pixel-ui)",
                  fontSize: "12px",
                }}
              >
                <thead>
                  <tr
                    style={{
                      backgroundColor: PALETTE.INK_BLACK,
                      color: PALETTE.ACID_YELLOW,
                      textAlign: "left",
                    }}
                  >
                    <th
                      scope="col"
                      style={{
                        padding: "7px 10px",
                        border: `1px solid ${PALETTE.ASPHALT_STRIPE}`,
                      }}
                    >
                      MODE
                    </th>
                    <th
                      scope="col"
                      style={{
                        padding: "7px 10px",
                        border: `1px solid ${PALETTE.ASPHALT_STRIPE}`,
                      }}
                    >
                      INPUT
                    </th>
                    <th
                      scope="col"
                      style={{
                        padding: "7px 10px",
                        border: `1px solid ${PALETTE.ASPHALT_STRIPE}`,
                      }}
                    >
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {CONTROLS_ROWS.map((row) => (
                    <tr
                      key={row.scheme}
                      style={{ backgroundColor: PALETTE.ASPHALT_DARK }}
                    >
                      <th
                        scope="row"
                        style={{
                          padding: "7px 10px",
                          border: `1px solid ${PALETTE.ASPHALT_STRIPE}`,
                          color: PALETTE.ELECTRIC_CYAN,
                          textAlign: "left",
                          fontWeight: 700,
                        }}
                      >
                        {row.scheme}
                      </th>
                      <td
                        style={{
                          padding: "7px 10px",
                          border: `1px solid ${PALETTE.ASPHALT_STRIPE}`,
                          color: PALETTE.PURE_WHITE,
                        }}
                      >
                        {row.inputs}
                      </td>
                      <td
                        style={{
                          padding: "7px 10px",
                          border: `1px solid ${PALETTE.ASPHALT_STRIPE}`,
                          color: PALETTE.SILVER_LIGHT,
                        }}
                      >
                        {row.action}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Footer Actions */}
        {isPaused && (
          <footer
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
              paddingTop: "4px",
            }}
          >
            {onRestartRun && (
              <button
                type="button"
                onClick={onRestartRun}
                className="arcade-btn-3d"
                style={{
                  minHeight: "44px",
                  padding: "10px 18px",
                  backgroundColor: PALETTE.ACID_YELLOW,
                  color: PALETTE.INK_BLACK,
                  fontSize: "11px",
                }}
              >
                RESTART RUN
              </button>
            )}
            <button
              type="button"
              onClick={onSaveAndExit}
              className="arcade-btn-3d"
              style={{
                minHeight: "44px",
                padding: "10px 18px",
                backgroundColor: PALETTE.HERO_CRIMSON,
                color: PALETTE.PURE_WHITE,
                fontSize: "11px",
                marginLeft: "auto",
              }}
            >
              SAVE &amp; EXIT TO TITLE
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
