import { useEffect, useRef } from "react";
import type { GameAssetAtlas } from "../art/AtlasBaker";
import { PALETTE } from "../art/Palette";
import { SceneHeroLogo, SceneWatermarkBackdrop } from "../art/SceneLogos";
import { useShallow } from "zustand/react/shallow";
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
  const hud = useGameStore(
    useShallow((s) => ({ phase: s.hud.phase, silentMode: s.hud.silentMode })),
  );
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

    const proceduralSource =
      hud.phase === "SPLASH_PLAYER01"
        ? atlas.comics.suriyaSplash
        : atlas.comics.mayaUnlockedSplash;
    const tierBImg =
      hud.phase === "SPLASH_PLAYER01"
        ? atlas.tierBImages.suriyaSplash
        : atlas.tierBImages.mayaUnlockedSplash;
    const source: CanvasImageSource =
      tierBImg && tierBImg.complete && tierBImg.naturalWidth > 0
        ? tierBImg
        : proceduralSource;

    const startTs = performance.now();
    let rafId = 0;
    const stillFrame =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
        new URLSearchParams(window.location.search).get("reducedMotion") ===
          "1");

    const splashParallax =
      hud.phase === "SPLASH_PLAYER01"
        ? (atlas.parallaxLayers.suriyaSplash ??
          atlas.parallaxLayers.suriya_splash)
        : (atlas.parallaxLayers.mayaUnlockedSplash ??
          atlas.parallaxLayers.maya_unlocked);
    const has3Plane = Boolean(splashParallax?.scene);

    const drawFrame = (now: number) => {
      const elapsed = stillFrame ? 1000 : now - startTs;
      const sec = elapsed / 1000;
      ctx.imageSmoothingEnabled = has3Plane;
      ctx.clearRect(0, 0, 480, 270);

      // Layer 1: Rotating Ben-Day halftone starburst or deep sky backdrop
      ctx.save();
      ctx.fillStyle = PALETTE.DARK_PURPLE;
      ctx.fillRect(0, 0, 480, 270);
      if (has3Plane && splashParallax?.scene) {
        const bgShiftX = stillFrame ? 0 : Math.sin(sec * 0.9) * 3;
        ctx.drawImage(splashParallax.scene, bgShiftX - 6, -4, 492, 278);
        ctx.fillStyle = "rgba(13, 10, 20, 0.18)";
        ctx.fillRect(0, 0, 480, 270);
      } else {
        ctx.translate(240, 135);
        ctx.rotate(sec * 0.22);
        for (let i = 0; i < 12; i++) {
          ctx.rotate((Math.PI * 2) / 12);
          ctx.fillStyle =
            i % 2 === 0
              ? "rgba(255, 42, 133, 0.26)"
              : "rgba(0, 240, 255, 0.16)";
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-26, -280);
          ctx.lineTo(26, -280);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // Layer 2 & 3: True 3-plane parallax (no blurry 0.28 ghost echo!)
      if (has3Plane && splashParallax) {
        const midShiftX = stillFrame ? 0 : Math.sin(sec * 1.3) * 8;
        const midShiftY = stillFrame ? 0 : Math.cos(sec * 1.1) * 2;
        if (splashParallax.mid) {
          ctx.drawImage(
            splashParallax.mid,
            midShiftX - 8,
            midShiftY - 4,
            496,
            278,
          );
        }
        if (splashParallax.near) {
          const nearShiftX = stillFrame ? 0 : Math.sin(sec * 1.6) * 16;
          ctx.drawImage(splashParallax.near, nearShiftX - 18, -6, 516, 282);
        }
      } else {
        const fgShiftX = stillFrame ? 0 : Math.sin(sec * 1.4) * 4;
        ctx.drawImage(source, fgShiftX, 0, 480, 270);
      }

      const arcFrame = Math.floor(elapsed / 90) % 3;
      ctx.save();
      if (stillFrame) ctx.globalAlpha = 0;
      ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const baseX = arcFrame === 0 ? 44 : arcFrame === 1 ? 426 : 240;
      ctx.moveTo(baseX, 8);
      ctx.lineTo(baseX + (arcFrame % 2 === 0 ? 14 : -14), 48);
      ctx.lineTo(baseX - 6, 84);
      ctx.stroke();
      ctx.restore();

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
      }
      if (!stillFrame) rafId = requestAnimationFrame(drawFrame);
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
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        padding:
          "max(8px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left))",
        boxSizing: "border-box",
        background: `radial-gradient(circle at 50% 42%, ${PALETTE.HOT_MAGENTA} 0%, ${PALETTE.SYNTH_PURPLE} 46%, ${PALETTE.DARK_PURPLE} 100%)`,
        overflow: "hidden",
      }}
    >
      {/* Nano Banana 3-Plane Boot Title Parallax Backdrop + Halftone Overlays */}
      {atlas?.parallaxLayers.bootTitle?.scene && (
        <img
          src={atlas.parallaxLayers.bootTitle.scene.src}
          alt=""
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0.62,
            pointerEvents: "none",
          }}
        />
      )}
      {atlas?.parallaxLayers.bootTitle?.mid && (
        <img
          src={atlas.parallaxLayers.bootTitle.mid.src}
          alt=""
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0.78,
            pointerEvents: "none",
          }}
        />
      )}
      {atlas?.parallaxLayers.bootTitle?.near && (
        <img
          src={atlas.parallaxLayers.bootTitle.near.src}
          alt=""
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0.85,
            pointerEvents: "none",
          }}
        />
      )}
      {/* Pixelated Magenta Checkerboard + Beveled Wallpaper SCENE Watermark (Ref 01) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `linear-gradient(45deg, rgba(13,10,20,0.42) 25%, transparent 25%), linear-gradient(-45deg, rgba(13,10,20,0.42) 25%, transparent 25%), radial-gradient(${PALETTE.DEEP_PURPLE} 2.6px, transparent 2.6px)`,
          backgroundSize: "14px 14px, 14px 14px, 10px 10px",
          opacity: 0.65,
          pointerEvents: "none",
        }}
      />
      <SceneWatermarkBackdrop
        emblemUrl={atlas?.parallaxLayers.sceneEmblem?.scene?.src ?? null}
      />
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

      {/* Full-Screen Viewport Container */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          minWidth: 0,
          overflow: "hidden",
          display: "grid",
          gridTemplateRows: "auto 1fr auto",
          padding: "clamp(12px, 2.2vw, 26px)",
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
                letterSpacing: "0.22em",
                textAlign: "center",
                color: PALETTE.ELECTRIC_CYAN,
                textShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
              }}
            >
              {boot.complete ? "LOADING" : boot.stageLabel}
            </span>
          </div>

          {/* Top-right Window Controls (- □ ×) matching Ref 01 corner bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              backgroundColor: "rgba(13, 10, 20, 0.72)",
              padding: "3px 6px",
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
                minWidth: "40px",
                minHeight: "36px",
                backgroundColor: "transparent",
                border: "none",
                color: PALETTE.ELECTRIC_CYAN,
                fontFamily: "var(--font-display)",
                fontSize: "15px",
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
                minWidth: "40px",
                minHeight: "36px",
                backgroundColor: "transparent",
                border: "none",
                color: PALETTE.ELECTRIC_CYAN,
                fontFamily: "var(--font-display)",
                fontSize: "15px",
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
                minWidth: "40px",
                minHeight: "36px",
                backgroundColor: "transparent",
                border: "none",
                color: PALETTE.ELECTRIC_CYAN,
                fontFamily: "var(--font-display)",
                fontSize: "15px",
                cursor: "pointer",
              }}
            >
              ×
            </button>
          </div>
        </header>

        {/* Center Stage: Slanted 3D SCENE Title + Left Trophy + Right 3 Cyan Hearts + 3D Pink Arcade Buttons */}
        <div className="title-stage-grid">
          {/* Mid-Left Floating 3D Golden Trophy (Ref 01) */}
          <div
            className="title-trophy-slot"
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
                  scale={1.1}
                  alt="Golden Trophy Cup"
                />
              </button>
            )}
          </div>

          {/* Center Logo + Chunky 3D Magenta-Pink Button Cluster */}
          <div
            className="title-center-slot"
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "clamp(12px, 2.6vh, 22px)",
            }}
          >
            {/* Exact Brushed 3D Sun-Gold/Teal/Crimson SCENE Hero Logo (Ref 01) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "2px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  lineHeight: 1.02,
                  marginBottom: "2px",
                }}
              >
                <span
                  className="font-cinema-silver"
                  style={{ fontSize: "clamp(10px, 1.25vw, 14px)" }}
                >
                  FROM THE DIRECTOR OF
                </span>
                <span
                  className="font-cinema-gold"
                  style={{ fontSize: "clamp(14px, 1.85vw, 22px)" }}
                >
                  ROMANCHAM · AAVESHAM
                </span>
              </div>
              <SceneHeroLogo />
              <div
                style={{
                  marginTop: "2px",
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

            {/* 3D Magenta-Pink Keycaps: PLAY / OPTIONS + SOUND ON/OFF + CONTROLS */}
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
                  alignItems: "center",
                }}
              >
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onStartPlay();
                  }}
                  className="arcade-btn-keycap"
                  style={{
                    backgroundColor: PALETTE.ARCADE_PINK_BTN,
                    color: PALETTE.PURE_WHITE,
                    padding: "12px 28px",
                    minWidth: "148px",
                    minHeight: "50px",
                    fontSize: "clamp(13px, 1.6vw, 16px)",
                  }}
                >
                  PLAY
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onOpenDrawer("OPTIONS");
                  }}
                  className="arcade-btn-keycap"
                  style={{
                    backgroundColor: PALETTE.DEEP_PURPLE,
                    color: PALETTE.ELECTRIC_CYAN,
                    padding: "12px 18px",
                    minWidth: "122px",
                    minHeight: "50px",
                    fontSize: "clamp(11px, 1.35vw, 13px)",
                  }}
                >
                  OPTIONS
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                  justifyContent: "center",
                }}
              >
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onToggleSilent();
                  }}
                  aria-pressed={!hud.silentMode}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: !hud.silentMode
                      ? PALETTE.DEEP_PURPLE
                      : PALETTE.ASPHALT_DARK,
                    color: !hud.silentMode
                      ? PALETTE.ACID_YELLOW
                      : PALETTE.SILVER_LIGHT,
                    padding: "8px 14px",
                    minHeight: "44px",
                    fontSize: "10px",
                  }}
                >
                  SOUND: {hud.silentMode ? "OFF" : "ON"}
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onOpenDrawer("CONTROLS");
                  }}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: PALETTE.DEEP_PURPLE,
                    color: PALETTE.PURE_WHITE,
                    padding: "8px 14px",
                    minHeight: "44px",
                    fontSize: "10px",
                  }}
                >
                  CONTROLS
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onUserGesture();
                    onOpenDrawer("LEADERBOARD");
                  }}
                  className="arcade-btn-3d"
                  style={{
                    backgroundColor: PALETTE.DEEP_PURPLE,
                    color: PALETTE.GOLD_COIN,
                    padding: "8px 14px",
                    minHeight: "44px",
                    fontSize: "10px",
                  }}
                >
                  RANKS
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

              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "center",
                  gap: "8px",
                  flexWrap: "wrap",
                  marginTop: "2px",
                }}
              >
                <span
                  className="font-cinema-silver"
                  style={{ fontSize: "clamp(10px, 1.15vw, 13px)" }}
                >
                  A FILM BY
                </span>
                <span
                  className="font-cinema-gold"
                  style={{ fontSize: "clamp(14px, 1.8vw, 21px)" }}
                >
                  JITHU MADHAVAN
                </span>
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
            className="title-hearts-slot"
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
