import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { InputManager } from "../engine/InputManager";
import { getPerspectiveConfig } from "../engine/PerspectiveMath";
import type { GameEngine } from "../engine/GameEngine";
import { useGameStore } from "../state/useGameStore";
import type { OrientationMode } from "../types/game";

// Loaded on demand; until it is ready the 2D renderer draws the runners.
const InbarajRunnerOverlay = lazy(() =>
  import("./InbarajRunnerOverlay").then((m) => ({
    default: m.InbarajRunnerOverlay,
  })),
);

interface GameCanvasHostProps {
  engine: GameEngine;
  onUserGesture: () => void;
}

/** Device-pixel backing scale: sharp on HiDPI, capped for fill-rate. */
const MAX_RENDER_SCALE = 2;
const MAX_BACKING_PIXELS = 2_600_000;
function computeRenderScale(cssW: number, cssH: number): number {
  if (typeof window === "undefined") return 1;
  const dpr = window.devicePixelRatio || 1;
  const pixelCap = Math.sqrt(MAX_BACKING_PIXELS / Math.max(1, cssW * cssH));
  return Math.max(1, Math.min(dpr, MAX_RENDER_SCALE, pixelCap));
}

function detectOrientation(): OrientationMode {
  if (typeof window === "undefined") return "LANDSCAPE";
  return window.innerHeight > window.innerWidth * 1.1
    ? "PORTRAIT"
    : "LANDSCAPE";
}

export function GameCanvasHost({ engine, onUserGesture }: GameCanvasHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [orientation, setOrientation] = useState<OrientationMode>(() =>
    detectOrientation(),
  );
  const [viewport, setViewport] = useState(() => {
    const width = typeof window !== "undefined" ? window.innerWidth : 1280;
    const height = typeof window !== "undefined" ? window.innerHeight : 720;
    return { width, height, scale: computeRenderScale(width, height) };
  });
  const hudPhase = useGameStore((s) => s.hud.phase);

  const cfg = getPerspectiveConfig(
    orientation,
    viewport.width,
    viewport.height,
  );

  // Sync orientation, viewport size & canvas context
  useEffect(() => {
    const syncViewport = () => {
      const next = detectOrientation();
      const w = window.innerWidth;
      const h = window.innerHeight;
      const scale = computeRenderScale(w, h);
      setOrientation(next);
      setViewport({ width: w, height: h, scale });
      engine.setOrientation(next);
      engine.setViewportSize(w, h, scale);
    };
    syncViewport();
    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
    };
  }, [engine]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    engine.attachCanvas(ctx, orientation);
  }, [engine, orientation]);

  // Reduced motion media query sync (+ ?reducedMotion=1 test flag)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const forceReduced =
      new URLSearchParams(window.location.search).get("reducedMotion") === "1";
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    engine.setReducedMotion(forceReduced || Boolean(mq?.matches));
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) =>
      engine.setReducedMotion(forceReduced || e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [engine]);

  // Unified Keyboard + 22px Instant-Commit Swipe + Multi-Touch Clash Input
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const input = new InputManager();
    const detach = input.attach(
      el,
      window,
      () => engine.getPhase(),
      (action) => {
        engine.handleAction(action);
      },
      onUserGesture,
    );
    return detach;
  }, [engine, onUserGesture]);

  // Bulletproof Auto-Pause on visibilitychange, window blur, and pagehide (PRD 6.1)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        engine.enterPause("PAUSED");
      }
    };
    const handleBlurOrHide = () => {
      engine.enterPause("PAUSED");
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlurOrHide);
    window.addEventListener("pagehide", handleBlurOrHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlurOrHide);
      window.removeEventListener("pagehide", handleBlurOrHide);
    };
  }, [engine]);

  const isGameplayVisible =
    hudPhase === "CHASE_3D" ||
    hudPhase === "AATHIRAM_CLIMAX" ||
    hudPhase === "CLASH_2D" ||
    hudPhase === "BONUS_2D" ||
    hudPhase === "PAUSED" ||
    hudPhase === "RESUME_COUNTDOWN" ||
    hudPhase === "WAVE_CHECKPOINT" ||
    hudPhase === "MISSION_COMPLETED" ||
    hudPhase === "GAME_OVER";

  const isRunner3DVisible =
    hudPhase === "CHASE_3D" ||
    hudPhase === "AATHIRAM_CLIMAX" ||
    hudPhase === "PAUSED" ||
    hudPhase === "RESUME_COUNTDOWN";

  return (
    <div
      ref={containerRef}
      style={{
        position: "absolute",
        inset: 0,
        display: isGameplayVisible ? "flex" : "none",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#0D0A14",
        touchAction: "none",
      }}
    >
      <canvas
        ref={canvasRef}
        width={Math.round(cfg.width * viewport.scale)}
        height={Math.round(cfg.height * viewport.scale)}
        className="pixel-canvas"
        style={{
          width: "100%",
          height: "100%",
        }}
      />
      <Suspense fallback={null}>
        <InbarajRunnerOverlay
          engine={engine}
          orientation={orientation}
          visible={isRunner3DVisible}
        />
      </Suspense>
    </div>
  );
}
