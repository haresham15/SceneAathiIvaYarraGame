import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { GameAssetAtlas } from "../art/AtlasBaker";
import { PALETTE } from "../art/Palette";
import { CharacterNameplateLogo, LevelUpBadge } from "../art/SceneLogos";
import { getDailySceneUtcInfo } from "../storage/Persistence";
import { useShallow } from "zustand/react/shallow";
import { useGameStore } from "../state/useGameStore";
import type { CharacterId, GameMode } from "../types/game";
import { PixelSpriteCanvas } from "./PixelSpriteImg";

// three.js + R3F load only when the locker opens, not with the title screen.
const InbarajLockerStage = lazy(() =>
  import("./InbarajLockerStage").then((m) => ({
    default: m.InbarajLockerStage,
  })),
);

function LockerStageSkeleton() {
  return (
    <div className="stage-skeleton" role="status" aria-label="Loading 3D model">
      <div className="stage-skeleton__figure" />
    </div>
  );
}

interface CharacterLockerProps {
  atlas: GameAssetAtlas | null;
  onSelectCharacter: (char: CharacterId) => void;
  onAttemptPassword: (password: string, playerTag: string) => boolean;
  onStartMode: (mode: GameMode) => void;
  onStartBonus2D: () => void;
  onBackToTitle: () => void;
  onOpenDrawer: (
    drawer: "MISSIONS" | "OPTIONS" | "LEADERBOARD" | "CONTROLS",
  ) => void;
  onUserGesture: () => void;
}

export function CharacterLocker({
  atlas,
  onSelectCharacter,
  onAttemptPassword,
  onStartMode,
  onStartBonus2D,
  onBackToTitle,
  onOpenDrawer,
  onUserGesture,
}: CharacterLockerProps) {
  const hud = useGameStore(useShallow((s) => ({ phase: s.hud.phase })));
  const profile = useGameStore((s) => s.profile);
  const turntableAngle = useGameStore((s) => s.turntableAngle);
  const setTurntableAngle = useGameStore((s) => s.setTurntableAngle);
  const passwordError = useGameStore((s) => s.passwordError);
  const setPasswordError = useGameStore((s) => s.setPasswordError);
  const setPhase = useGameStore((s) => s.setPhase);

  const [previewChar, setPreviewChar] = useState<CharacterId>(
    profile.selectedCharacter,
  );
  const [bannerActive, setBannerActive] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === "undefined") return false;
    const force =
      new URLSearchParams(window.location.search).get("reducedMotion") === "1";
    return (
      force ||
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
    );
  });
  const [passwordInput, setPasswordInput] = useState("");
  const [tagInput, setTagInput] = useState(profile.playerTag);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const isLocker = hud.phase === "CHAR_LOCKER";
  const isPasswordModal = hud.phase === "PASSWORD_MODAL";
  const isModeSelect = hud.phase === "MODE_SELECT";
  const activeMenuDrawer = useGameStore((s) => s.activeMenuDrawer);

  useEffect(() => {
    setPreviewChar(profile.selectedCharacter);
  }, [profile.selectedCharacter]);

  useEffect(() => {
    if (!isPasswordModal) {
      setTagInput(profile.playerTag);
    }
  }, [profile.playerTag, isPasswordModal]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isPasswordModal) {
      setPasswordError(null);
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(
        () => passwordInputRef.current?.focus(),
        20,
      );
    }
  }, [isPasswordModal, setPasswordError]);

  useEffect(() => {
    if (!isPasswordModal) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPhase("CHAR_LOCKER");
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [isPasswordModal, setPhase]);

  useEffect(() => {
    if (!isLocker || activeMenuDrawer !== "NONE") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPreviewChar(previewChar === "INBARAJ" ? "MAYA" : "INBARAJ");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setPreviewChar(previewChar === "INBARAJ" ? "MAYA" : "INBARAJ");
      } else if (e.key === "Enter") {
        e.preventDefault();
        onUserGesture();
        if (previewChar === "MAYA" && !profile.unlocks.mayaUnlocked) {
          setPhase("PASSWORD_MODAL");
        } else {
          setPhase("MODE_SELECT");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isLocker,
    activeMenuDrawer,
    previewChar,
    profile.unlocks.mayaUnlocked,
    onUserGesture,
    setPhase,
  ]);

  if (!isLocker && !isPasswordModal && !isModeSelect) return null;

  const completedMissionsCount = profile.activeMissions.filter(
    (m) => m.completed,
  ).length;

  const mayaUnlocked = profile.unlocks.mayaUnlocked;
  const dailyInfo = getDailySceneUtcInfo();

  const handleCycleCharacter = (dir: -1 | 1) => {
    onUserGesture();
    const next: CharacterId = previewChar === "INBARAJ" ? "MAYA" : "INBARAJ";
    setPreviewChar(next);
    setTurntableAngle(turntableAngle + dir);
    setBannerActive(true);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(
      () => setBannerActive(false),
      320,
    );
    if (next === "INBARAJ" || mayaUnlocked) {
      onSelectCharacter(next);
    }
  };

  const displayScoreDigits = String(
    Math.max(100000, profile.bestEndlessScore, profile.bestTakedownScore),
  ).padStart(6, "0");

  return (
    <section
      aria-label="Character Select Locker and Mode Selection"
      className="safe-area-hud"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        background: `conic-gradient(from 15deg at 50% 50%, ${PALETTE.SYNTH_PURPLE} 0deg 45deg, ${PALETTE.HOT_MAGENTA} 45deg 90deg, ${PALETTE.ELECTRIC_CYAN} 90deg 115deg, ${PALETTE.NEON_LIME} 115deg 130deg, ${PALETTE.DEEP_PURPLE} 130deg 210deg, ${PALETTE.HOT_MAGENTA} 210deg 275deg, ${PALETTE.ELECTRIC_CYAN} 275deg 310deg, ${PALETTE.SYNTH_PURPLE} 310deg 360deg)`,
        display: "grid",
        gridTemplateRows: "auto 1fr auto",
      }}
    >
      {/* Ben-Day Halftone Pattern Overlay */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `radial-gradient(${PALETTE.INK_BLACK} 1.5px, transparent 1.5px)`,
          backgroundSize: "8px 8px",
          opacity: 0.24,
          pointerEvents: "none",
        }}
      />

      {/* Inverted Striped Acid-Yellow Trapezoid Wing Backdrop (Ref 03, softer center scanline contrast behind 3D hero) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: "13% 2% 16%",
          background: `repeating-linear-gradient(180deg, rgba(255, 238, 0, 0.88) 0 18px, rgba(255, 238, 0, 0.62) 18px 22px, rgba(42, 8, 69, 0.14) 22px 25px)`,
          clipPath: "polygon(0% 0%, 100% 0%, 58% 100%, 42% 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 50% 50%, rgba(26, 6, 48, 0.46) 0%, rgba(26, 6, 48, 0.18) 26%, transparent 50%)",
          pointerEvents: "none",
        }}
      />

      {/* Top Persistent Arcade HUD Bar (6 Hearts + 5-Bar Stamina + SIGN IN / EXIT / LEVEL UP) */}
      <header
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          {/* 6 Crimson Pixel Hearts */}
          <div
            role="img"
            style={{ display: "flex", gap: "3px" }}
            aria-label="6 Hearts"
          >
            {atlas &&
              Array.from({ length: 6 }).map((_, i) => (
                <PixelSpriteCanvas
                  key={i}
                  source={atlas.hudIcons.heartFull}
                  scale={1.5}
                />
              ))}
          </div>

          {/* Gold Coin + 5-Segment Stamina Bar */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {atlas && (
              <PixelSpriteCanvas
                source={atlas.hudIcons.coinDigitZero}
                scale={1.5}
              />
            )}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, 14px)",
                gap: "2px",
                padding: "2px",
                backgroundColor: PALETTE.INK_BLACK,
                border: `2px solid ${PALETTE.PURE_WHITE}`,
              }}
            >
              {Array.from({ length: 5 }).map((_, i) => (
                <span
                  key={i}
                  style={{
                    height: "12px",
                    backgroundColor: PALETTE.GOLD_COIN,
                    boxShadow: `inset 0 2px 0 ${PALETTE.ACID_YELLOW}`,
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right Top Pills: SIGN IN (Password/Tag) + EXIT + LEVEL UP */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              setPhase("PASSWORD_MODAL");
            }}
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.GOLD_COIN,
              color: PALETTE.INK_BLACK,
              padding: "8px 12px",
              minHeight: "44px",
              borderRadius: "8px",
              fontSize: "10px",
            }}
          >
            SIGN IN
          </button>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onBackToTitle();
            }}
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.HERO_CRIMSON,
              color: PALETTE.PURE_WHITE,
              padding: "8px 12px",
              minHeight: "44px",
              borderRadius: "8px",
              fontSize: "10px",
            }}
          >
            EXIT
          </button>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onOpenDrawer("MISSIONS");
            }}
            aria-label={`Level Up Multiplier ${profile.permanentMultiplier}X — Open Missions`}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "2px 4px",
              minHeight: "44px",
            }}
          >
            <LevelUpBadge multiplier={profile.permanentMultiplier} />
          </button>
        </div>
      </header>

      {/* Main Locker Body: Left Rail (PLAY/PAUSE/OPTIONS) + Center Turntable + Right Lightning */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "grid",
          gridTemplateColumns: "auto minmax(0, 1fr) auto",
          alignItems: "center",
          gap: "8px",
          minWidth: 0,
        }}
      >
        {/* Left Action Rail (Ref 03) */}
        <nav
          aria-label="Locker Menu"
          style={{ display: "flex", flexDirection: "column", gap: "10px" }}
        >
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              if (previewChar === "MAYA" && !mayaUnlocked) {
                setPhase("PASSWORD_MODAL");
                return;
              }
              setPhase("MODE_SELECT");
            }}
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.SILVER_LIGHT,
              color: PALETTE.INK_BLACK,
              padding: "10px 14px",
              minHeight: "44px",
              fontSize: "11px",
            }}
          >
            PLAY
          </button>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onOpenDrawer("MISSIONS");
            }}
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.SILVER_LIGHT,
              color: PALETTE.INK_BLACK,
              padding: "10px 14px",
              minHeight: "44px",
              fontSize: "11px",
            }}
          >
            MISSIONS ({completedMissionsCount}/3)
          </button>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onOpenDrawer("OPTIONS");
            }}
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.SILVER_LIGHT,
              color: PALETTE.INK_BLACK,
              padding: "10px 14px",
              minHeight: "44px",
              fontSize: "11px",
            }}
          >
            OPTIONS
          </button>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onBackToTitle();
            }}
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.DEEP_PURPLE,
              color: PALETTE.ELECTRIC_CYAN,
              padding: "10px 14px",
              minHeight: "44px",
              fontSize: "11px",
            }}
          >
            BACK
          </button>
        </nav>

        {/* Center Character Stage (THE ONE / INBARAJ or MAYA + Turntable Sprite) */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            minWidth: 0,
            width: "100%",
          }}
        >
          {bannerActive && (
            <div
              role="status"
              style={{
                position: "absolute",
                top: "-8px",
                backgroundColor: PALETTE.ACID_YELLOW,
                color: PALETTE.INK_BLACK,
                border: `2px solid ${PALETTE.INK_BLACK}`,
                padding: "4px 10px",
                fontFamily: "var(--font-display)",
                fontSize: "10px",
                boxShadow: `3px 0 0 ${PALETTE.ELECTRIC_CYAN}, -3px 0 0 ${PALETTE.HOT_MAGENTA}`,
              }}
            >
              PLAYER CHANGE
            </div>
          )}

          {/* 3D Purple-to-White Beveled Nameplate + <- -> Switchers (Ref 03) */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              width: "100%",
              alignSelf: "flex-end",
              minWidth: "min(300px, 78vw)",
            }}
          >
            <button
              type="button"
              onClick={() => handleCycleCharacter(-1)}
              aria-label="Previous Character"
              className="arcade-btn-3d"
              style={{
                backgroundColor: PALETTE.PURE_WHITE,
                color: PALETTE.INK_BLACK,
                minWidth: "44px",
                minHeight: "44px",
                fontSize: "14px",
              }}
            >
              &lt;-
            </button>

            <CharacterNameplateLogo name={previewChar} />

            <button
              type="button"
              onClick={() => handleCycleCharacter(1)}
              aria-label="Next Character"
              className="arcade-btn-3d"
              style={{
                backgroundColor: PALETTE.PURE_WHITE,
                color: PALETTE.INK_BLACK,
                minWidth: "44px",
                minHeight: "44px",
                fontSize: "14px",
              }}
            >
              -&gt;
            </button>
          </div>

          {/* Interactive 360 Turntable Stage */}
          <div style={{ marginTop: "-6px" }}>
            <Suspense fallback={<LockerStageSkeleton />}>
              <InbarajLockerStage
                character={previewChar}
                locked={previewChar === "MAYA" && !mayaUnlocked}
                turntableAngle={turntableAngle}
                onStepAngle={(delta) =>
                  setTurntableAngle(turntableAngle + delta)
                }
                onUserGesture={onUserGesture}
                reducedMotion={reducedMotion}
              />
            </Suspense>
          </div>

          {/* Unlock Banner or Direct Launch CTA */}
          {previewChar === "MAYA" && !mayaUnlocked ? (
            <button
              type="button"
              onClick={() => {
                onUserGesture();
                setPhase("PASSWORD_MODAL");
              }}
              className="arcade-btn-3d"
              style={{
                backgroundColor: PALETTE.DEEP_PURPLE,
                color: PALETTE.ACID_YELLOW,
                padding: "10px 14px",
                minHeight: "44px",
                fontSize: "10px",
              }}
            >
              LOCKED — ENTER PASSWORD OR CLEAR WAVE 1
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onUserGesture();
                onSelectCharacter(previewChar);
                setPhase("MODE_SELECT");
              }}
              className="arcade-btn-3d"
              style={{
                backgroundColor: PALETTE.ARCADE_PINK_BTN,
                color: PALETTE.PURE_WHITE,
                padding: "10px 18px",
                minHeight: "44px",
                fontSize: "12px",
              }}
            >
              SELECT MODE &amp; CHASE
            </button>
          )}
        </div>

        {/* Right Side Lightning Bolt (Ref 03) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {atlas && (
            <PixelSpriteCanvas
              source={atlas.hudIcons.lightningBolt}
              scale={2.0}
            />
          )}
        </div>
      </div>

      {/* Bottom Row: Cyan 4-Way D-Pad + Silver O / □ Buttons (left) & Golden 100000! + Red Diamonds (right) */}
      <footer
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {/* Interactive Cyan 4-Way D-Pad */}
          {atlas && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "32px 32px 32px",
                gridTemplateRows: "32px 32px 32px",
                alignItems: "center",
                justifyItems: "center",
              }}
            >
              <span />
              <button
                type="button"
                aria-label="Turn Sprite Forward"
                onClick={() => setTurntableAngle(0)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                <PixelSpriteCanvas
                  source={atlas.hudIcons.dpadArrows.UP.normal}
                  scale={1.5}
                />
              </button>
              <span />
              <button
                type="button"
                aria-label="Rotate Left"
                onClick={() => setTurntableAngle(turntableAngle - 1)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                <PixelSpriteCanvas
                  source={atlas.hudIcons.dpadArrows.LEFT.normal}
                  scale={1.5}
                />
              </button>
              <span />
              <button
                type="button"
                aria-label="Rotate Right"
                onClick={() => setTurntableAngle(turntableAngle + 1)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                <PixelSpriteCanvas
                  source={atlas.hudIcons.dpadArrows.RIGHT.normal}
                  scale={1.5}
                />
              </button>
              <span />
              <button
                type="button"
                aria-label="Turn Sprite Back"
                onClick={() => setTurntableAngle(4)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                <PixelSpriteCanvas
                  source={atlas.hudIcons.dpadArrows.DOWN.normal}
                  scale={1.5}
                />
              </button>
              <span />
            </div>
          )}

          {/* Diagonal Silver O & □ Buttons (Ref 03) */}
          {atlas && (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "4px" }}
            >
              <button
                type="button"
                onClick={() => handleCycleCharacter(-1)}
                aria-label="Switch Character O"
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  transform: "translateX(-12px)",
                }}
              >
                <PixelSpriteCanvas
                  source={atlas.hudIcons.silverButtonO}
                  scale={1.7}
                />
              </button>
              <button
                type="button"
                onClick={() => handleCycleCharacter(1)}
                aria-label="Switch Character Square"
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  transform: "translateX(10px)",
                }}
              >
                <PixelSpriteCanvas
                  source={atlas.hudIcons.silverButtonSquare}
                  scale={1.7}
                />
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Right: Golden 100000! (coin replacing 4th zero) + Red-Magenta Diamond Chevrons */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            role="img"
            aria-label={`Best Score ${displayScoreDigits}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "2px",
              fontFamily: "var(--font-display)",
              fontSize: "clamp(14px, 2vw, 20px)",
              color: PALETTE.ACID_YELLOW,
              textShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
            }}
          >
            <span>{displayScoreDigits.slice(0, 3)}</span>
            {atlas ? (
              <PixelSpriteCanvas
                source={atlas.hudIcons.coinDigitZero}
                scale={1.4}
              />
            ) : (
              <span>0</span>
            )}
            <span>{displayScoreDigits.slice(4)}!</span>
          </div>
          {atlas && (
            <PixelSpriteCanvas
              source={atlas.hudIcons.redDiamondPair}
              scale={2.1}
            />
          )}
        </div>
      </footer>

      {/* Secret Password & Player Tag Modal (NAZRIYA NAZIM -> MAYA UNLOCKED) */}
      {isPasswordModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="password-modal-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 40,
            backgroundColor: "rgba(13, 10, 20, 0.84)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUserGesture();
              const ok = onAttemptPassword(passwordInput, tagInput);
              if (ok) {
                setPasswordInput("");
              }
            }}
            style={{
              width: "min(440px, 100%)",
              backgroundColor: PALETTE.DEEP_PURPLE,
              border: `3px solid ${PALETTE.ELECTRIC_CYAN}`,
              boxShadow: `0 8px 0 ${PALETTE.INK_BLACK}`,
              padding: "20px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <h3
              id="password-modal-title"
              style={{
                margin: 0,
                fontFamily: "var(--font-display)",
                fontSize: "14px",
                color: PALETTE.ACID_YELLOW,
              }}
            >
              ENTER PASSWORD TO UNLOCK
            </h3>

            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                fontSize: "11px",
              }}
            >
              <span>PLAYER TAG (LEADERBOARD NAME)</span>
              <input
                type="text"
                maxLength={14}
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value.toUpperCase())}
                style={{
                  padding: "10px",
                  backgroundColor: PALETTE.DARK_PURPLE,
                  color: PALETTE.PURE_WHITE,
                  border: `2px solid ${PALETTE.ELECTRIC_CYAN}`,
                  fontFamily: "var(--font-display)",
                  fontSize: "12px",
                  minHeight: "44px",
                }}
              />
            </label>

            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                fontSize: "11px",
              }}
            >
              <span>SECRET PASSWORD (UNLOCKS PLAYABLE MAYA)</span>
              <input
                ref={passwordInputRef}
                type="text"
                value={passwordInput}
                placeholder="Type secret password..."
                onChange={(e) => setPasswordInput(e.target.value)}
                style={{
                  padding: "10px",
                  backgroundColor: PALETTE.DARK_PURPLE,
                  color: PALETTE.ACID_YELLOW,
                  border: `2px solid ${PALETTE.HOT_MAGENTA}`,
                  fontFamily: "var(--font-display)",
                  fontSize: "12px",
                  minHeight: "44px",
                }}
              />
            </label>

            {passwordError && (
              <div
                role="alert"
                style={{ color: PALETTE.ARCADE_PINK, fontSize: "11px" }}
              >
                {passwordError}
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: "10px",
                justifyContent: "flex-end",
              }}
            >
              <button
                type="button"
                onClick={() => setPhase("CHAR_LOCKER")}
                className="arcade-btn-3d"
                style={{
                  backgroundColor: PALETTE.DARK_PURPLE,
                  color: PALETTE.PURE_WHITE,
                  padding: "10px 14px",
                  minHeight: "44px",
                  fontSize: "11px",
                }}
              >
                CANCEL
              </button>
              <button
                type="submit"
                className="arcade-btn-3d"
                style={{
                  backgroundColor: PALETTE.ARCADE_PINK_BTN,
                  color: PALETTE.PURE_WHITE,
                  padding: "10px 16px",
                  minHeight: "44px",
                  fontSize: "11px",
                }}
              >
                UNLOCK
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODE SELECT Overlay */}
      {isModeSelect && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mode-select-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 40,
            backgroundColor: "rgba(13, 10, 20, 0.86)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "min(760px, 100%)",
              backgroundColor: PALETTE.DARK_PURPLE,
              border: `3px solid ${PALETTE.ELECTRIC_CYAN}`,
              padding: "20px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <h3
                id="mode-select-title"
                style={{
                  margin: 0,
                  fontFamily: "var(--font-display)",
                  fontSize: "clamp(13px, 2vw, 18px)",
                  color: PALETTE.ACID_YELLOW,
                }}
              >
                SELECT PURSUIT MODE ({previewChar})
              </h3>
              <button
                type="button"
                onClick={() => setPhase("CHAR_LOCKER")}
                className="arcade-btn-3d"
                style={{
                  backgroundColor: PALETTE.HERO_CRIMSON,
                  color: PALETTE.PURE_WHITE,
                  padding: "8px 12px",
                  minHeight: "44px",
                  fontSize: "10px",
                }}
              >
                BACK
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: "12px",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  onUserGesture();
                  onStartMode("TAKEDOWN_SPEEDRUN");
                }}
                className="arcade-btn-3d"
                style={{
                  backgroundColor: PALETTE.DEEP_PURPLE,
                  color: PALETTE.PURE_WHITE,
                  padding: "14px",
                  textAlign: "left",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <span style={{ color: PALETTE.ACID_YELLOW, fontSize: "12px" }}>
                  1. TAKEDOWN SPEEDRUN
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-pixel-ui)",
                    fontSize: "12px",
                    lineHeight: 1.4,
                  }}
                >
                  Catch Easwaran across 150m, hit the Aathiram beat drop, and
                  chase S+ THE ONE rank.
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUserGesture();
                  onStartMode("ENDLESS_PURSUIT");
                }}
                className="arcade-btn-3d"
                style={{
                  backgroundColor: PALETTE.ARCADE_PINK_SHADOW,
                  color: PALETTE.PURE_WHITE,
                  padding: "14px",
                  textAlign: "left",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <span
                  style={{ color: PALETTE.ELECTRIC_CYAN, fontSize: "12px" }}
                >
                  2. ENDLESS PURSUIT
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-pixel-ui)",
                    fontSize: "12px",
                    lineHeight: 1.4,
                  }}
                >
                  Wave 2, 3, 4... forever! Remixing bazaar modifiers, speed
                  ramps (+8%/wave) &amp; {profile.permanentMultiplier}x
                  multiplier.
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUserGesture();
                  onStartMode("DAILY_SCENE");
                }}
                className="arcade-btn-3d"
                style={{
                  backgroundColor: "#1E334F",
                  color: PALETTE.PURE_WHITE,
                  padding: "14px",
                  textAlign: "left",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <span style={{ color: PALETTE.NEON_LIME, fontSize: "12px" }}>
                  3. DAILY SCENE ({dailyInfo.seed})
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-pixel-ui)",
                    fontSize: "12px",
                    lineHeight: 1.4,
                  }}
                >
                  Global UTC daily seed. Streak: {profile.dailyStreak}d{" "}
                  {profile.dailyAttemptsToday === 0
                    ? "· FIRST-ATTEMPT CROWN OPEN"
                    : "· PRACTICE RETRY"}
                </span>
              </button>

              <button
                type="button"
                disabled={
                  !profile.bonus2DUnlocked && !profile.unlocks.mayaUnlocked
                }
                onClick={() => {
                  onUserGesture();
                  onStartBonus2D();
                }}
                className="arcade-btn-3d"
                style={{
                  backgroundColor:
                    profile.bonus2DUnlocked || profile.unlocks.mayaUnlocked
                      ? "#381B54"
                      : PALETTE.STEALTH_BG,
                  color:
                    profile.bonus2DUnlocked || profile.unlocks.mayaUnlocked
                      ? PALETTE.PURE_WHITE
                      : PALETTE.SILVER_DARK,
                  padding: "14px",
                  textAlign: "left",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  cursor:
                    profile.bonus2DUnlocked || profile.unlocks.mayaUnlocked
                      ? "pointer"
                      : "not-allowed",
                }}
              >
                <span style={{ color: PALETTE.ACID_YELLOW, fontSize: "12px" }}>
                  4. 2D BAZAAR STREET DASH
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-pixel-ui)",
                    fontSize: "12px",
                    lineHeight: 1.4,
                  }}
                >
                  {profile.bonus2DUnlocked || profile.unlocks.mayaUnlocked
                    ? "20s Ref-05 side-scroller! Dropkick emojis & hit END POINT."
                    : "LOCKED — Clear Wave 1 once to unlock."}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
