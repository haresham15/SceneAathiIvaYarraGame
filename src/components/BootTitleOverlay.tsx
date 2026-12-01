import { useEffect, useRef } from "react";
import type { GameAssetAtlas } from "../art/AtlasBaker";
import { PALETTE } from "../art/Palette";
import { useGameStore } from "../state/useGameStore";
import { PixelSpriteCanvas } from "./PixelSpriteImg";

interface BootTitleOverlayProps {
  atlas: GameAssetAtlas | null;
  onStartPlay: () => void;
  onResumeRun: () => void;
  onToggleSilent: () => void;
  onBossKey: () => void;
  onAdvanceSplash: () => void;
  onOpenDrawer: (
    drawer: "MISSIONS" | "OPTIONS" | "LEADERBOARD" | "CONTROLS",
  ) => void;
  onUserGesture: () => void;
}

const TOTAL_LOAD_SEGMENTS = 12;

export function BootTitleOverlay({
  atlas,
  onStartPlay,
  onResumeRun,
  onToggleSilent,
  onBossKey,
  onAdvanceSplash,
  onOpenDrawer,
  onUserGesture,
}: BootTitleOverlayProps) {
  const boot = useGameStore((s) => s.boot);
  const hud = useGameStore((s) => s.hud);
  const savedSnapshot = useGameStore((s) => s.savedSnapshot);
  const splashCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const isBoot = hud.phase === "BOOT_LOADING" || hud.phase === "BOOT_TITLE";
  const isSplash =
    hud.phase === "SPLASH_PLAYER01" || hud.phase === "SPLASH_MAYA_UNLOCKED";

  // Render comic splash onto nearest-neighbor 480x270 canvas with halftone pixel-wipe entrance
  useEffect(() => {
    if (!isSplash || !atlas) return;
    const canvas = splashCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const source =
      hud.phase === "SPLASH_PLAYER01"
        ? atlas.comics.suriyaSplash
        : atlas.comics.mayaUnlockedSplash;

    const startTs = performance.now();
    let rafId = 0;

    const drawFrame = (now: number) => {
      const elapsed = now - startTs;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 480, 270);
      ctx.drawImage(source, 0, 0, 480, 270);

      // Black Halftone Pixel-Wipe Blocks snapping back across 180ms (PRD 9.2)
      if (elapsed < 190) {
        const t = 1 - Math.min(1, elapsed / 190);
        ctx.fillStyle = PALETTE.INK_BLACK;
        const blockW = Math.round(92 * t);
        const blockH = Math.round(54 * t);
        ctx.fillRect(0, 0, blockW, 270);
        ctx.fillRect(480 - blockW, 0, blockW, 270);
        ctx.fillRect(110, 0, 68, blockH);
        ctx.fillRect(290, 270 - blockH, 84, blockH);
        if (atlas.comics.benDayMagenta) {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = atlas.comics.benDayMagenta;
          ctx.fillRect(0, 0, blockW, 270);
          ctx.fillRect(480 - blockW, 0, blockW, 270);
          ctx.restore();
        }
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        onUserGesture();
        onAdvanceSplash();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKey);
    };
  }, [isSplash, hud.phase, atlas, onAdvanceSplash, onUserGesture]);

  if (isSplash) {
    return (
      <section
        aria-label={
          hud.phase === "SPLASH_PLAYER01"
            ? "Player 01 Suriya Comic Intro"
            : "Maya Character Unlocked"
        }
        onClick={() => {
          onUserGesture();
          onAdvanceSplash();
        }}
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: PALETTE.DARK_PURPLE,
          cursor: "pointer",
        }}
      >
        <canvas
          ref={splashCanvasRef}
          width={480}
          height={270}
          className="pixel-canvas"
          style={{
            width: "min(100%, 100dvh * 1.7778)",
            height: "auto",
            maxHeight: "100%",
            aspectRatio: "16 / 9",
            border: `2px solid ${PALETTE.ELECTRIC_CYAN}`,
          }}
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onUserGesture();
            onAdvanceSplash();
          }}
          className="arcade-btn-3d"
          style={{
            position: "absolute",
            bottom: "max(16px, env(safe-area-inset-bottom))",
            right: "max(18px, env(safe-area-inset-right))",
            backgroundColor: PALETTE.ARCADE_PINK_BTN,
            color: PALETTE.PURE_WHITE,
            padding: "10px 16px",
            fontSize: "clamp(10px, 1.4vw, 13px)",
            minHeight: "44px",
          }}
        >
          CONTINUE [SPACE]
        </button>
      </section>
    );
  }

  if (!isBoot) return null;

  const filledSegments = Math.round((boot.percent / 100) * TOTAL_LOAD_SEGMENTS);
  const ready = boot.complete && hud.phase === "BOOT_TITLE";

  const handleFullscreen = () => {
    onUserGesture();
    if (
      typeof document !== "undefined" &&
      document.documentElement.requestFullscreen
    ) {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => undefined);
      } else {
        document.exitFullscreen().catch(() => undefined);
      }
    }
  };

  return (
    <section
      aria-label="SCENE Boot and Title Screen"
      className="safe-area-hud"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: `radial-gradient(circle at 50% 42%, ${PALETTE.HOT_MAGENTA} 0%, ${PALETTE.SYNTH_PURPLE} 46%, ${PALETTE.DARK_PURPLE} 100%)`,
        overflow: "hidden",
      }}
    >
      {/* Dot-Matrix Ben-Day Overlay + Faded Watermark SCENE Layer */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `radial-gradient(${PALETTE.DEEP_PURPLE} 2.2px, transparent 2.2px)`,
          backgroundSize: "10px 10px",
          opacity: 0.72,
          pointerEvents: "none",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-display)",
          fontSize: "clamp(78px, 18vw, 180px)",
          letterSpacing: "0.06em",
          color: PALETTE.DEEP_PURPLE,
          opacity: 0.35,
          transform: "rotate(-10deg) skewX(-12deg)",
          pointerEvents: "none",
        }}
      >
        SCENE
      </div>
      {/* Center Vertical Vignette Column (Ref 01) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: "50%",
          transform: "translateX(-50%)",
          width: "clamp(220px, 31vw, 390px)",
          backgroundColor: "rgba(13, 10, 20, 0.42)",
          pointerEvents: "none",
        }}
      />

      {/* Electric Cyan Rounded Window Border (Ref 01) */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: "1080px",
          height: "100%",
          maxHeight: "620px",
          border: `3px solid ${PALETTE.ELECTRIC_CYAN}`,
          borderRadius: "18px",
          boxShadow: `inset 0 0 0 2px ${PALETTE.INK_BLACK}, 0 0 24px rgba(0, 240, 255, 0.28)`,
          display: "grid",
          gridTemplateRows: "auto 1fr auto",
          padding: "clamp(10px, 2vw, 20px)",
        }}
      >
        {/* Top Row: Segmented Cyan LOADING Bar (left) + Window Icons - □ × (right) */}
        <header
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={boot.percent}
              aria-label={boot.stageLabel}
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${TOTAL_LOAD_SEGMENTS}, 1fr)`,
                gap: "2px",
                padding: "3px",
                width: "clamp(150px, 24vw, 220px)",
                height: "20px",
                border: `2px solid ${PALETTE.ELECTRIC_CYAN}`,
                backgroundColor: PALETTE.DARK_PURPLE,
              }}
            >
              {Array.from({ length: TOTAL_LOAD_SEGMENTS }).map((_, i) => (
                <span
                  key={i}
                  style={{
                    display: "block",
                    height: "100%",
                    backgroundColor:
                      i < filledSegments
                        ? PALETTE.ELECTRIC_CYAN
                        : "transparent",
                  }}
                />
              ))}
            </div>
            <span
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "clamp(8px, 1.1vw, 11px)",
                letterSpacing: "0.16em",
                color: PALETTE.ELECTRIC_CYAN,
                textShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
              }}
            >
              {boot.complete ? "LOADING 100%" : `${boot.stageLabel}`}
            </span>
          </div>

          {/* Top-right Window Controls (- □ ×) inside dark inset block */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              backgroundColor: "rgba(13, 10, 20, 0.78)",
              border: `1px solid ${PALETTE.DEEP_PURPLE}`,
              padding: "4px 8px",
            }}
          >
            <button
              type="button"
              onClick={() => {
                onUserGesture();
                onBossKey();
              }}
              aria-label="Boss Key Stealth Pause"
              title="Boss Key Stealth (B)"
              style={{
                minWidth: "38px",
                minHeight: "36px",
                backgroundColor: "transparent",
                border: `1px solid ${PALETTE.ELECTRIC_CYAN_DIM}`,
                color: PALETTE.ELECTRIC_CYAN,
                fontFamily: "var(--font-display)",
                fontSize: "14px",
                cursor: "pointer",
              }}
            >
              _
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              aria-label="Toggle Fullscreen"
              title="Fullscreen"
              style={{
                minWidth: "38px",
                minHeight: "36px",
                backgroundColor: "transparent",
                border: `1px solid ${PALETTE.ELECTRIC_CYAN_DIM}`,
                color: PALETTE.ELECTRIC_CYAN,
                fontFamily: "var(--font-display)",
                fontSize: "14px",
                cursor: "pointer",
              }}
            >
              □
            </button>
            <button
              type="button"
              onClick={() => {
                onUserGesture();
                onOpenDrawer("CONTROLS");
              }}
              aria-label="Controls and Quick Help"
              title="Controls & Class Mode"
              style={{
                minWidth: "38px",
                minHeight: "36px",
                backgroundColor: "transparent",
                border: `1px solid ${PALETTE.ELECTRIC_CYAN_DIM}`,
                color: PALETTE.ELECTRIC_CYAN,
                fontFamily: "var(--font-display)",
                fontSize: "14px",
                cursor: "pointer",
              }}
            >
              ×
            </button>
          </div>
        </header>

        {/* Center Stage: Slanted 3D SCENE Title + Left Trophy + Right 3 Cyan Hearts + 3D Pink Arcade Buttons */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "center",
            gap: "8px",
          }}
        >
          {/* Mid-Left Floating 3D Golden Trophy (Ref 01) */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            {atlas && (
              <button
                type="button"
                onClick={() => {
                  onUserGesture();
                  onOpenDrawer("LEADERBOARD");
                }}
                aria-label="Open Arcade Leaderboards"
                title="Leaderboards"
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: "6px",
                  transform: "rotate(-6deg)",
                }}
              >
                <PixelSpriteCanvas
                  source={atlas.collectibles.trophyCup}
                  scale={2.2}
                  alt="Golden Trophy Cup"
                />
              </button>
            )}
          </div>

          {/* Center Logo + Chunky 3D Magenta-Pink Button Cluster */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "clamp(12px, 2.6vh, 22px)",
            }}
          >
            {/* Slanted 3D Brush-Stroke Golden SCENE Logo (Ref 01) */}
            <div
              style={{
                position: "relative",
                transform: "rotate(-7deg) skewX(-10deg)",
                userSelect: "none",
                textAlign: "center",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "6px",
                  top: "12px",
                  fontFamily: "var(--font-display)",
                  fontSize: "clamp(34px, 7.2vw, 76px)",
                  letterSpacing: "0.04em",
                  color: PALETTE.HERO_CRIMSON_DARK,
                  WebkitTextStroke: `5px ${PALETTE.PURE_WHITE}`,
                  paintOrder: "stroke fill",
                }}
              >
                SCENE
              </span>
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "3px",
                  top: "6px",
                  fontFamily: "var(--font-display)",
                  fontSize: "clamp(34px, 7.2vw, 76px)",
                  letterSpacing: "0.04em",
                  color: PALETTE.ELECTRIC_CYAN_DIM,
                }}
              >
                SCENE
              </span>
              <h1
                style={{
                  position: "relative",
                  margin: 0,
                  fontFamily: "var(--font-display)",
                  fontSize: "clamp(34px, 7.2vw, 76px)",
                  lineHeight: 1.05,
                  letterSpacing: "0.04em",
                  color: PALETTE.ACID_YELLOW,
                  textShadow: `0 2px 0 ${PALETTE.GOLD_COIN}, -2px -2px 0 ${PALETTE.PURE_WHITE}`,
                }}
              >
                SCENE
              </h1>
              <div
                style={{
                  marginTop: "6px",
                  fontFamily: "var(--font-pixel-ui)",
                  fontSize: "clamp(9px, 1.15vw, 13px)",
                  color: PALETTE.PURE_WHITE,
                  letterSpacing: "0.14em",
                  textShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
                }}
              >
                PURSUIT OF EASWARAN · AATHI IVA YARRAA
              </div>
            </div>

            {/* 3D Magenta-Pink Arcade Buttons: START / PLAY / ON / (⏻) / OFF */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "12px",
                opacity: ready ? 1 : 0.45,
                pointerEvents: ready ? "auto" : "none",
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  flexWrap: "wrap",
                  justifyContent: "center",
                }}
              >
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onStartPlay();
                  }}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: PALETTE.ARCADE_PINK_BTN,
                    color: PALETTE.PURE_WHITE,
                    padding: "12px 18px",
                    minWidth: "112px",
                    minHeight: "46px",
                    fontSize: "clamp(12px, 1.5vw, 15px)",
                  }}
                >
                  START
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onStartPlay();
                  }}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: PALETTE.ARCADE_PINK_BTN,
                    color: PALETTE.PURE_WHITE,
                    padding: "12px 18px",
                    minWidth: "112px",
                    minHeight: "46px",
                    fontSize: "clamp(12px, 1.5vw, 15px)",
                  }}
                >
                  PLAY
                </button>
              </div>

              <div
                style={{ display: "flex", alignItems: "center", gap: "10px" }}
              >
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    if (hud.silentMode) onToggleSilent();
                  }}
                  aria-pressed={!hud.silentMode}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: !hud.silentMode
                      ? PALETTE.ARCADE_PINK_BTN
                      : PALETTE.ARCADE_PINK_SHADOW,
                    color: PALETTE.PURE_WHITE,
                    padding: "10px 14px",
                    minWidth: "68px",
                    minHeight: "44px",
                    fontSize: "12px",
                    borderColor: !hud.silentMode
                      ? PALETTE.ELECTRIC_CYAN
                      : PALETTE.INK_BLACK,
                  }}
                >
                  ON
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onStartPlay();
                  }}
                  aria-label="Power On and Launch"
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: PALETTE.ARCADE_PINK_BTN,
                    color: PALETTE.PURE_WHITE,
                    width: "54px",
                    height: "54px",
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transform: "translateY(4px)",
                  }}
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 3v9M7.2 6.2a7 7 0 1 0 9.6 0"
                      stroke={PALETTE.PURE_WHITE}
                      strokeWidth="3"
                      strokeLinecap="square"
                    />
                  </svg>
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    if (!hud.silentMode) onToggleSilent();
                  }}
                  aria-pressed={hud.silentMode}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: hud.silentMode
                      ? PALETTE.ARCADE_PINK_BTN
                      : PALETTE.ARCADE_PINK_SHADOW,
                    color: PALETTE.PURE_WHITE,
                    padding: "10px 14px",
                    minWidth: "68px",
                    minHeight: "44px",
                    fontSize: "12px",
                    borderColor: hud.silentMode
                      ? PALETTE.ACID_YELLOW
                      : PALETTE.INK_BLACK,
                  }}
                >
                  OFF
                </button>
              </div>

              <div
                style={{
                  fontFamily: "var(--font-pixel-ui)",
                  fontSize: "11px",
                  color: hud.silentMode
                    ? PALETTE.ACID_YELLOW
                    : PALETTE.ELECTRIC_CYAN,
                  textShadow: `1px 1px 0 ${PALETTE.INK_BLACK}`,
                }}
              >
                AUDIO:{" "}
                {hud.silentMode
                  ? "CLASS SILENT MODE (VISUAL CUES)"
                  : "SCENE OST (AATHI IVA YARRAA / AATHIRAM)"}
              </div>

              {savedSnapshot && (
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onResumeRun();
                  }}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: PALETTE.ACID_YELLOW,
                    color: PALETTE.INK_BLACK,
                    padding: "10px 16px",
                    minHeight: "44px",
                    fontSize: "clamp(10px, 1.3vw, 13px)",
                  }}
                >
                  RESUME RUN (WAVE {savedSnapshot.wave} —{" "}
                  {savedSnapshot.score.toLocaleString()})
                </button>
              )}
            </div>
          </div>

          {/* Mid-Right 3 Cyan Hearts (Ref 01) */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "6px",
            }}
          >
            {atlas &&
              [0, 1, 2].map((idx) => (
                <PixelSpriteCanvas
                  key={idx}
                  source={atlas.hudIcons.heartCyan}
                  scale={1.8}
                  alt={idx === 0 ? "Three Cyan Arcade Hearts" : undefined}
                />
              ))}
          </div>
        </div>

        {/* Bottom Row: Yellow House + 2.5/5 Hearts (left) & Lightning + White Controller (right) */}
        <footer
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "10px",
            paddingTop: "6px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {atlas && (
              <>
                <PixelSpriteCanvas
                  source={atlas.hudIcons.houseIcon}
                  scale={1.8}
                  alt="Bazaar Home Icon"
                />
                <div
                  role="img"
                  style={{ display: "flex", gap: "3px" }}
                  aria-label="2.5 of 5 Preview Hearts"
                >
                  <PixelSpriteCanvas
                    source={atlas.hudIcons.heartFull}
                    scale={1.5}
                  />
                  <PixelSpriteCanvas
                    source={atlas.hudIcons.heartFull}
                    scale={1.5}
                  />
                  <PixelSpriteCanvas
                    source={atlas.hudIcons.heartHalf}
                    scale={1.5}
                  />
                  <PixelSpriteCanvas
                    source={atlas.hudIcons.heartEmpty}
                    scale={1.5}
                  />
                  <PixelSpriteCanvas
                    source={atlas.hudIcons.heartEmpty}
                    scale={1.5}
                  />
                </div>
              </>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {atlas && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onUserGesture();
                    onOpenDrawer("MISSIONS");
                  }}
                  aria-label="Open Skill Missions and Multiplier"
                  style={{
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    padding: 4,
                  }}
                >
                  <PixelSpriteCanvas
                    source={atlas.hudIcons.lightningBolt}
                    scale={1.6}
                    alt="Overdrive Missions"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUserGesture();
                    onOpenDrawer("CONTROLS");
                  }}
                  aria-label="Open Controls and Class Mode Guide"
                  style={{
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    padding: 4,
                  }}
                >
                  <PixelSpriteCanvas
                    source={atlas.hudIcons.controllerIcon}
                    scale={1.8}
                    alt="Arcade Controller Guide"
                  />
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </section>
  );
}
