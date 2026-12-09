import { useEffect, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";
import { PALETTE } from "../art/Palette";
import { renderShareCardCanvas } from "../art/ShareCardRenderer";
import { buildChallengeUrl } from "../engine/ReplayRecorder";
import { useShallow } from "zustand/react/shallow";
import { useGameStore } from "../state/useGameStore";
import { getDailySceneUtcInfo } from "../storage/Persistence";
import {
  fetchLeaderboard,
  type BoardSource,
} from "../storage/LeaderboardClient";
import type { ActiveMission, GameMode, LeaderboardTab } from "../types/game";

export interface ResultsLeaderboardProps {
  onRetry: () => void;
  onLocker: () => void;
  onTitle: () => void;
  onPauseCheckpoint: () => void;
  onCloseDrawer: () => void;
  runSeed?: number;
}

const TABS: ReadonlyArray<{ id: LeaderboardTab; label: string }> = [
  { id: "TAKEDOWN_TIME", label: "FASTEST TAKEDOWN" },
  { id: "ENDLESS_SCORE", label: "ENDLESS HIGH SCORE" },
  { id: "DAILY_SCENE", label: "TODAY'S DAILY SCENE" },
];

function tabForMode(mode: GameMode | undefined): LeaderboardTab {
  if (mode === "ENDLESS_PURSUIT") return "ENDLESS_SCORE";
  if (mode === "DAILY_SCENE") return "DAILY_SCENE";
  return "TAKEDOWN_TIME";
}

const ink = `2px solid ${PALETTE.INK_BLACK}`;

const overlayBase: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 60,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontFamily: "var(--font-display)",
  color: PALETTE.PURE_WHITE,
};

const panelStyle: CSSProperties = {
  width: "min(560px, 100vw - 24px)",
  maxHeight: "100dvh",
  overflowY: "auto",
  boxSizing: "border-box",
  padding: "14px",
  backgroundColor: PALETTE.DARK_PURPLE,
  border: ink,
  boxShadow: `4px 4px 0 ${PALETTE.INK_BLACK}`,
  display: "flex",
  flexDirection: "column",
  gap: "12px",
};

function btnStyle(bg: string, fg: string): CSSProperties {
  return {
    minHeight: "44px",
    padding: "0 14px",
    fontFamily: "var(--font-display)",
    fontSize: "12px",
    color: fg,
    backgroundColor: bg,
    border: ink,
    boxShadow: `3px 3px 0 ${PALETTE.INK_BLACK}`,
    cursor: "pointer",
    flex: "1 1 auto",
  };
}

const API_BOARD = {
  TAKEDOWN_TIME: "speedrun",
  ENDLESS_SCORE: "endless",
  DAILY_SCENE: "daily",
} as const;

interface BoardRow {
  id: string;
  playerTag: string;
  score: number;
  timeSec: number;
  wave: number;
  character: string;
  grade: string;
  firstAttemptCrown?: boolean;
}

function Leaderboard({ defaultTab }: { defaultTab: LeaderboardTab }) {
  const profile = useGameStore((s) => s.profile);
  const [tab, setTab] = useState<LeaderboardTab>(defaultTab);
  const today = getDailySceneUtcInfo().dateStr;
  const [global, setGlobal] = useState<{
    tab: LeaderboardTab;
    rows: BoardRow[];
    source: BoardSource;
  } | null>(null);

  // Global board, with a cached copy or the local bests as fallbacks.
  useEffect(() => {
    let cancelled = false;
    void fetchLeaderboard(
      API_BOARD[tab],
      profile.playerTag,
      tab === "DAILY_SCENE" ? today : undefined,
    ).then((res) => {
      if (cancelled) return;
      setGlobal({
        tab,
        source: res.source,
        rows: res.entries.map((e) => ({
          id: `${e.playerTag}-${e.rank}`,
          playerTag: e.playerTag,
          score: e.score,
          timeSec: e.catchTimeMs / 1000,
          wave: e.wave,
          character: e.character,
          grade: e.grade,
        })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [tab, today, profile.playerTag]);

  const localRows: BoardRow[] = (profile.leaderboards[tab] ?? []).filter(
    (e) => tab !== "DAILY_SCENE" || e.dateUtc === today,
  );
  const useGlobal =
    global !== null && global.tab === tab && global.source !== "offline";
  const rows = useGlobal ? global.rows : localRows;
  const boardLabel = !useGlobal
    ? "LOCAL BESTS · OFFLINE"
    : global.source === "cached"
      ? "GLOBAL · LAST SYNCED"
      : "GLOBAL";

  const cell: CSSProperties = {
    padding: "6px 4px",
    fontSize: "10px",
    textAlign: "left",
  };

  return (
    <section
      aria-label="Leaderboard"
      style={{ display: "flex", flexDirection: "column", gap: "8px" }}
    >
      <div
        role="tablist"
        style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}
      >
        {TABS.map((t) => {
          const sel = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={sel}
              onClick={() => setTab(t.id)}
              style={{
                ...btnStyle(
                  sel ? PALETTE.ACID_YELLOW : PALETTE.ASPHALT_DARK,
                  sel ? PALETTE.INK_BLACK : PALETTE.PURE_WHITE,
                ),
                fontSize: "10px",
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <p
        style={{
          margin: 0,
          fontSize: "9px",
          letterSpacing: "0.08em",
          color: useGlobal ? PALETTE.ELECTRIC_CYAN : PALETTE.SILVER_LIGHT,
        }}
      >
        {boardLabel}
      </p>
      {rows.length === 0 ? (
        <div
          role="tabpanel"
          style={{
            padding: "16px 8px",
            textAlign: "center",
            fontSize: "11px",
            color: PALETTE.SILVER_LIGHT,
            backgroundColor: PALETTE.ASPHALT_DARK,
            border: ink,
          }}
        >
          NO RUNS YET — GO CATCH HIM
        </div>
      ) : (
        <div
          role="tabpanel"
          style={{
            backgroundColor: PALETTE.ASPHALT_DARK,
            border: ink,
            overflowX: "auto",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ color: PALETTE.ELECTRIC_CYAN }}>
                <th style={cell}>#</th>
                <th style={cell}>TAG</th>
                <th style={cell}>
                  {tab === "TAKEDOWN_TIME" ? "TIME" : "SCORE"}
                </th>
                <th style={cell}>CHAR</th>
                <th style={cell}>GRADE</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e, i) => (
                <tr
                  key={e.id}
                  aria-current={
                    e.playerTag === profile.playerTag ? "true" : undefined
                  }
                  style={{
                    borderTop: `2px solid ${PALETTE.ASPHALT_STRIPE}`,
                    // Your own row stands out on a shared board.
                    backgroundColor:
                      useGlobal && e.playerTag === profile.playerTag
                        ? PALETTE.DEEP_PURPLE
                        : undefined,
                  }}
                >
                  <td style={cell}>{i + 1}</td>
                  <td style={cell}>
                    {e.playerTag}
                    {tab === "DAILY_SCENE" && e.firstAttemptCrown && (
                      <span style={{ color: PALETTE.ACID_YELLOW }}> CROWN</span>
                    )}
                  </td>
                  <td style={{ ...cell, color: PALETTE.ACID_YELLOW }}>
                    {tab === "TAKEDOWN_TIME"
                      ? `${e.timeSec.toFixed(2)}s`
                      : tab === "ENDLESS_SCORE"
                        ? `${e.score.toLocaleString()} W${e.wave}`
                        : e.score.toLocaleString()}
                  </td>
                  <td style={cell}>{e.character}</td>
                  <td style={cell}>{e.grade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function MissionRow({ mission }: { mission: ActiveMission }) {
  const target = Math.max(1, mission.target);
  const prog = Math.min(mission.progress, target);
  const color = mission.completed ? PALETTE.NEON_LIME : PALETTE.ELECTRIC_CYAN;
  return (
    <li
      style={{
        listStyle: "none",
        padding: "8px 10px",
        backgroundColor: PALETTE.ASPHALT_DARK,
        border: `2px solid ${mission.completed ? PALETTE.NEON_LIME : PALETTE.ASPHALT_STRIPE}`,
        display: "flex",
        flexDirection: "column",
        gap: "6px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: "8px",
          fontSize: "10px",
        }}
      >
        <span>{mission.label}</span>
        <span style={{ color }}>
          {mission.completed ? "DONE " : ""}
          {prog}/{mission.target}
        </span>
      </div>
      <div
        style={{
          height: "8px",
          backgroundColor: PALETTE.INK_BLACK,
          border: `2px solid ${PALETTE.INK_BLACK}`,
        }}
      >
        <div
          style={{
            width: `${Math.round((prog / target) * 100)}%`,
            height: "100%",
            backgroundColor: color,
          }}
        />
      </div>
    </li>
  );
}

function ActionButtons({
  onRetry,
  onLocker,
  onTitle,
  firstRef,
}: {
  onRetry: () => void;
  onLocker: () => void;
  onTitle: () => void;
  firstRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
      <button
        ref={firstRef}
        type="button"
        onClick={onRetry}
        style={btnStyle(PALETTE.ACID_YELLOW, PALETTE.INK_BLACK)}
      >
        RETRY
      </button>
      <button
        type="button"
        onClick={onLocker}
        style={btnStyle(PALETTE.ELECTRIC_CYAN, PALETTE.INK_BLACK)}
      >
        LOCKER
      </button>
      <button
        type="button"
        onClick={onTitle}
        style={btnStyle(PALETTE.HOT_MAGENTA, PALETTE.INK_BLACK)}
      >
        TITLE
      </button>
    </div>
  );
}

export function ResultsLeaderboard({
  onRetry,
  onLocker,
  onTitle,
  onPauseCheckpoint,
  onCloseDrawer,
  runSeed = 20261130,
}: ResultsLeaderboardProps) {
  // Live score/distance only matter on the results screens; during a run this
  // selector returns just the phase so the HUD pushes do not re-render us.
  const hud = useGameStore(
    useShallow((s) => {
      const h = s.hud;
      const onResults =
        h.phase === "MISSION_COMPLETED" ||
        h.phase === "GAME_OVER" ||
        h.phase === "WAVE_CHECKPOINT" ||
        s.activeMenuDrawer === "LEADERBOARD";
      return {
        phase: h.phase,
        mode: h.mode,
        character: h.character,
        lastBreakdown: h.lastBreakdown,
        score: onResults ? h.score : 0,
        wave: onResults ? h.wave : 0,
        totalDistanceM: onResults ? h.totalDistanceM : 0,
      };
    }),
  );
  const profile = useGameStore((s) => s.profile);
  const drawer = useGameStore((s) => s.activeMenuDrawer);
  const firstRef = useRef<HTMLButtonElement | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const phase = hud.phase;
  const isResults =
    phase === "MISSION_COMPLETED" ||
    phase === "GAME_OVER" ||
    phase === "WAVE_CHECKPOINT";
  const showDrawer = !isResults && drawer === "LEADERBOARD";
  const visible = isResults || showDrawer;

  useEffect(() => {
    if (visible) firstRef.current?.focus();
  }, [visible, phase]);

  useEffect(() => {
    if (!showDrawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showDrawer, onCloseDrawer]);

  const b = hud.lastBreakdown;
  const defaultTab = tabForMode(b?.mode ?? hud.mode);

  if (phase === "WAVE_CHECKPOINT") {
    return (
      <div
        style={{
          position: "fixed",
          top: "8px",
          left: 0,
          right: 0,
          zIndex: 60,
          display: "flex",
          justifyContent: "center",
          pointerEvents: "none",
          fontFamily: "var(--font-display)",
        }}
      >
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "8px 10px",
            maxWidth: "calc(100vw - 24px)",
            backgroundColor: PALETTE.DARK_PURPLE,
            border: ink,
            boxShadow: `3px 3px 0 ${PALETTE.INK_BLACK}`,
            color: PALETTE.PURE_WHITE,
            fontSize: "11px",
          }}
        >
          <span
            aria-hidden="true"
            style={{ color: PALETTE.ACID_YELLOW, fontSize: "16px" }}
          >
            ⚡
          </span>
          <span>LEVEL UP — WAVE {hud.wave + 1} INCOMING</span>
          <button
            type="button"
            onClick={onPauseCheckpoint}
            style={{
              ...btnStyle(PALETTE.ACID_YELLOW, PALETTE.INK_BLACK),
              pointerEvents: "auto",
              flex: "0 0 auto",
            }}
          >
            PAUSE
          </button>
        </div>
      </div>
    );
  }

  if (phase === "MISSION_COMPLETED") {
    const rows: Array<[string, string]> = b
      ? [
          ["Catch Time", `${b.chaseSeconds.toFixed(2)}s`],
          ["Catch Time Bonus", b.catchTimeBonus.toLocaleString()],
          ["Coins & Sync", b.coinAndSyncPoints.toLocaleString()],
          ["Clash Speed Bonus", b.clashSpeedBonus.toLocaleString()],
          ["Health ×", `${b.healthMultiplier}`],
          ["Permanent ×", `${b.permanentMultiplier}`],
        ]
      : [];
    return (
      <div
        style={{
          ...overlayBase,
          backgroundColor: "rgba(75, 0, 130, 0.85)",
          alignItems: "flex-start",
          overflowY: "auto",
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="results-title"
          className="arcade-scroll ui-modal-enter"
          style={{ ...panelStyle, margin: "12px 0" }}
        >
          <h2
            id="results-title"
            style={{
              margin: 0,
              textAlign: "center",
              fontSize: "clamp(28px, 9vw, 48px)",
              lineHeight: 1.1,
              color: PALETTE.ACID_YELLOW,
              textShadow: `3px 3px 0 ${PALETTE.INK_BLACK}`,
            }}
          >
            MISSION COMPLETED
          </h2>
          {b && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
                padding: "8px",
                backgroundColor: PALETTE.ASPHALT_DARK,
                border: ink,
                boxShadow: `3px 3px 0 ${PALETTE.INK_BLACK}`,
              }}
            >
              <span style={{ fontSize: "40px", color: PALETTE.HOT_MAGENTA }}>
                {b.grade}
              </span>
              {b.grade === "S+" && (
                <span
                  style={{ fontSize: "16px", color: PALETTE.ELECTRIC_CYAN }}
                >
                  THE ONE
                </span>
              )}
            </div>
          )}
          <dl
            style={{
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            {rows.map(([k, v]) => (
              <div
                key={k}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "11px",
                }}
              >
                <dt>{k}</dt>
                <dd style={{ margin: 0, color: PALETTE.ELECTRIC_CYAN }}>{v}</dd>
              </div>
            ))}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                borderTop: `2px solid ${PALETTE.ASPHALT_STRIPE}`,
                paddingTop: "6px",
              }}
            >
              <dt style={{ fontSize: "12px" }}>FINAL SCORE</dt>
              <dd
                style={{
                  margin: 0,
                  fontSize: "28px",
                  color: PALETTE.ACID_YELLOW,
                }}
              >
                {(b?.finalScore ?? hud.score).toLocaleString()}
              </dd>
            </div>
          </dl>
          {profile.activeMissions.length > 0 && (
            <ul
              style={{
                margin: 0,
                padding: 0,
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              {profile.activeMissions.map((m) => (
                <MissionRow key={m.id} mission={m} />
              ))}
            </ul>
          )}
          <ActionButtons
            onRetry={onRetry}
            onLocker={onLocker}
            onTitle={onTitle}
            firstRef={firstRef}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button
              type="button"
              onClick={async () => {
                const origin =
                  typeof window !== "undefined"
                    ? window.location.origin
                    : "https://scene-aathi-iva-yarra-game.vercel.app";
                const challengeUrl = buildChallengeUrl(origin, {
                  seed: runSeed,
                  targetScore: b?.finalScore ?? hud.score,
                  tag: profile.playerTag,
                  mode:
                    hud.mode === "ENDLESS_PURSUIT"
                      ? "endless"
                      : hud.mode === "DAILY_SCENE"
                        ? "daily"
                        : "speedrun",
                });
                const canvas = renderShareCardCanvas({
                  playerTag: profile.playerTag,
                  grade: b?.grade ?? "S",
                  score: b?.finalScore ?? hud.score,
                  catchTimeMs: Math.round((b?.chaseSeconds ?? 0) * 1000),
                  wave: b?.wave ?? hud.wave,
                  character: hud.character,
                  challengeUrl,
                });
                if (!canvas) return;
                canvas.toBlob(async (blob) => {
                  if (!blob) return;
                  const file = new File([blob], "scene-mission-card.png", {
                    type: "image/png",
                  });
                  if (
                    typeof navigator !== "undefined" &&
                    typeof navigator.share === "function" &&
                    navigator.canShare?.({ files: [file] })
                  ) {
                    try {
                      await navigator.share({
                        title: "SCENE: Pursuit of Easwaran",
                        text: `Beat my score ${b?.finalScore ?? hud.score}!`,
                        files: [file],
                        url: challengeUrl,
                      });
                      setShareStatus("SHARED!");
                      return;
                    } catch {
                      // Fallback to download
                    }
                  }
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "scene-mission-card.png";
                  a.click();
                  URL.revokeObjectURL(url);
                  setShareStatus("CARD SAVED PNG!");
                }, "image/png");
              }}
              style={btnStyle(PALETTE.NEON_LIME, PALETTE.INK_BLACK)}
            >
              SHARE MISSION CARD
            </button>
            <button
              type="button"
              onClick={async () => {
                const origin =
                  typeof window !== "undefined"
                    ? window.location.origin
                    : "https://scene-aathi-iva-yarra-game.vercel.app";
                const challengeUrl = buildChallengeUrl(origin, {
                  seed: runSeed,
                  targetScore: b?.finalScore ?? hud.score,
                  tag: profile.playerTag,
                  mode:
                    hud.mode === "ENDLESS_PURSUIT"
                      ? "endless"
                      : hud.mode === "DAILY_SCENE"
                        ? "daily"
                        : "speedrun",
                });
                try {
                  await navigator.clipboard?.writeText(challengeUrl);
                  setShareStatus("CHALLENGE LINK COPIED!");
                } catch {
                  setShareStatus(challengeUrl);
                }
              }}
              style={btnStyle(PALETTE.DEEP_PURPLE, PALETTE.ELECTRIC_CYAN)}
            >
              COPY CHALLENGE LINK
            </button>
          </div>
          {shareStatus && (
            <div
              style={{
                fontSize: "10px",
                color: PALETTE.NEON_LIME,
                textAlign: "center",
              }}
            >
              {shareStatus}
            </div>
          )}
          <Leaderboard defaultTab={defaultTab} />
        </div>
      </div>
    );
  }

  if (phase === "GAME_OVER") {
    const score = b?.finalScore ?? hud.score;
    const dist = b?.distanceMeters ?? hud.totalDistanceM;
    return (
      <div
        style={{
          ...overlayBase,
          backgroundColor: "rgba(28, 14, 51, 0.92)",
          alignItems: "flex-start",
          overflowY: "auto",
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="results-title"
          className="arcade-scroll ui-modal-enter"
          style={{ ...panelStyle, margin: "12px 0" }}
        >
          <h2
            id="results-title"
            style={{
              margin: 0,
              textAlign: "center",
              fontSize: "clamp(20px, 6vw, 32px)",
              lineHeight: 1.2,
              color: PALETTE.HERO_CRIMSON,
              textShadow: `3px 3px 0 ${PALETTE.INK_BLACK}`,
            }}
          >
            GAME OVER — TARGET ESCAPED
          </h2>
          <dl
            style={{
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              fontSize: "12px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt>Wave</dt>
              <dd style={{ margin: 0, color: PALETTE.ELECTRIC_CYAN }}>
                {b?.wave ?? hud.wave}
              </dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt>Distance</dt>
              <dd style={{ margin: 0, color: PALETTE.ELECTRIC_CYAN }}>
                {Math.round(dist)}m
              </dd>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
              }}
            >
              <dt>FINAL SCORE</dt>
              <dd
                style={{
                  margin: 0,
                  fontSize: "26px",
                  color: PALETTE.ACID_YELLOW,
                }}
              >
                {score.toLocaleString()}
              </dd>
            </div>
          </dl>
          <ActionButtons
            onRetry={onRetry}
            onLocker={onLocker}
            onTitle={onTitle}
            firstRef={firstRef}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button
              type="button"
              onClick={async () => {
                const origin =
                  typeof window !== "undefined"
                    ? window.location.origin
                    : "https://scene-aathi-iva-yarra-game.vercel.app";
                const challengeUrl = buildChallengeUrl(origin, {
                  seed: runSeed,
                  targetScore: b?.finalScore ?? hud.score,
                  tag: profile.playerTag,
                  mode:
                    hud.mode === "ENDLESS_PURSUIT"
                      ? "endless"
                      : hud.mode === "DAILY_SCENE"
                        ? "daily"
                        : "speedrun",
                });
                const canvas = renderShareCardCanvas({
                  playerTag: profile.playerTag,
                  grade: b?.grade ?? "S",
                  score: b?.finalScore ?? hud.score,
                  catchTimeMs: Math.round((b?.chaseSeconds ?? 0) * 1000),
                  wave: b?.wave ?? hud.wave,
                  character: hud.character,
                  challengeUrl,
                });
                if (!canvas) return;
                canvas.toBlob(async (blob) => {
                  if (!blob) return;
                  const file = new File([blob], "scene-mission-card.png", {
                    type: "image/png",
                  });
                  if (
                    typeof navigator !== "undefined" &&
                    typeof navigator.share === "function" &&
                    navigator.canShare?.({ files: [file] })
                  ) {
                    try {
                      await navigator.share({
                        title: "SCENE: Pursuit of Easwaran",
                        text: `Beat my score ${b?.finalScore ?? hud.score}!`,
                        files: [file],
                        url: challengeUrl,
                      });
                      setShareStatus("SHARED!");
                      return;
                    } catch {
                      // Fallback to download
                    }
                  }
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "scene-mission-card.png";
                  a.click();
                  URL.revokeObjectURL(url);
                  setShareStatus("CARD SAVED PNG!");
                }, "image/png");
              }}
              style={btnStyle(PALETTE.NEON_LIME, PALETTE.INK_BLACK)}
            >
              SHARE MISSION CARD
            </button>
            <button
              type="button"
              onClick={async () => {
                const origin =
                  typeof window !== "undefined"
                    ? window.location.origin
                    : "https://scene-aathi-iva-yarra-game.vercel.app";
                const challengeUrl = buildChallengeUrl(origin, {
                  seed: runSeed,
                  targetScore: b?.finalScore ?? hud.score,
                  tag: profile.playerTag,
                  mode:
                    hud.mode === "ENDLESS_PURSUIT"
                      ? "endless"
                      : hud.mode === "DAILY_SCENE"
                        ? "daily"
                        : "speedrun",
                });
                try {
                  await navigator.clipboard?.writeText(challengeUrl);
                  setShareStatus("CHALLENGE LINK COPIED!");
                } catch {
                  setShareStatus(challengeUrl);
                }
              }}
              style={btnStyle(PALETTE.DEEP_PURPLE, PALETTE.ELECTRIC_CYAN)}
            >
              COPY CHALLENGE LINK
            </button>
          </div>
          {shareStatus && (
            <div
              style={{
                fontSize: "10px",
                color: PALETTE.NEON_LIME,
                textAlign: "center",
              }}
            >
              {shareStatus}
            </div>
          )}
          <Leaderboard defaultTab={defaultTab} />
        </div>
      </div>
    );
  }

  if (showDrawer) {
    return (
      <div
        style={{ ...overlayBase, backgroundColor: "rgba(28, 14, 51, 0.88)" }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lb-title"
          style={panelStyle}
        >
          <h2
            id="lb-title"
            style={{ margin: 0, fontSize: "18px", color: PALETTE.ACID_YELLOW }}
          >
            LEADERBOARD
          </h2>
          <Leaderboard defaultTab={defaultTab} />
          <button
            ref={firstRef}
            type="button"
            onClick={onCloseDrawer}
            style={btnStyle(PALETTE.ACID_YELLOW, PALETTE.INK_BLACK)}
          >
            CLOSE
          </button>
        </div>
      </div>
    );
  }

  return null;
}
