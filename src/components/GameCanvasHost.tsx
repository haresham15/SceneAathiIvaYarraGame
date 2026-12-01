import { useEffect, useRef, useState } from "react";
import { InputManager } from "../engine/InputManager";
import { getPerspectiveConfig } from "../engine/PerspectiveMath";
import type { GameEngine } from "../engine/GameEngine";
import { useGameStore } from "../state/useGameStore";
import type { OrientationMode } from "../types/game";

interface GameCanvasHostProps {
  engine: GameEngine;
  onUserGesture: () => void;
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
  const hudPhase = useGameStore((s) => s.hud.phase);

  const cfg = getPerspectiveConfig(orientation);

  // Sync orientation & canvas context
  useEffect(() => {
    const onResize = () => {
      const next = detectOrientation();
      setOrientation(next);
      engine.setOrientation(next);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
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

  // Reduced motion media query sync
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    engine.setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) =>
      engine.setReducedMotion(e.matches);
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
    hudPhase === "PAUSED" ||
    hudPhase === "RESUME_COUNTDOWN" ||
    hudPhase === "WAVE_CHECKPOINT" ||
    hudPhase === "MISSION_COMPLETED" ||
    hudPhase === "GAME_OVER";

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
        width={cfg.width}
        height={cfg.height}
        className="pixel-canvas"
        style={{
          width:
            orientation === "LANDSCAPE"
              ? "min(100vw, 100dvh * 1.7778)"
              : "min(100vw, 100dvh * 0.5625)",
          height:
            orientation === "LANDSCAPE"
              ? "min(100dvh, 100vw * 0.5625)"
              : "min(100dvh, 100vw * 1.7778)",
        }}
      />
    </div>
  );
}
