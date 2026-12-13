import type { GameAssetAtlas } from "../art/AtlasBaker";
import { PALETTE } from "../art/Palette";
import { useGameStore } from "../state/useGameStore";
import type { InputAction } from "../types/game";
import { PixelSpriteCanvas } from "./PixelSpriteImg";

interface HudOverlayProps {
  atlas: GameAssetAtlas | null;
  onAction: (action: InputAction) => void;
  onExitToTitle: () => void;
  onUserGesture: () => void;
}

export function HudOverlay({
  atlas,
  onAction,
  onExitToTitle,
  onUserGesture,
}: HudOverlayProps) {
  const hud = useGameStore((s) => s.hud);

  const visible =
    hud.phase === "CHASE_3D" ||
    hud.phase === "AATHIRAM_CLIMAX" ||
    hud.phase === "CLASH_2D" ||
    hud.phase === "BONUS_2D" ||
    hud.phase === "RESUME_COUNTDOWN";

  if (!visible) return null;

  const isClash = hud.phase === "CLASH_2D";
  const isBonus2D = hud.phase === "BONUS_2D";
  const exprKey = hud.comms.speaker === "INBARAJ" ? "inbaComms" : "mayaComms";
  const exprSet = atlas?.expressionImages?.[exprKey];
  const moodImg =
    hud.comms.mood === "HYPE"
      ? (exprSet?.hype ?? exprSet?.neutral)
      : hud.comms.mood === "ALERT"
        ? (exprSet?.alert ?? exprSet?.neutral)
        : exprSet?.neutral;
  const tierBComms =
    moodImg ??
    atlas?.tierBImages[
      hud.comms.speaker === "INBARAJ" ? "inbaComms" : "mayaComms"
    ];
  const hasTierBComms = Boolean(
    tierBComms && tierBComms.complete && tierBComms.naturalWidth > 0,
  );
  const commsFrames =
    hud.comms.speaker === "MAYA"
      ? atlas?.comics.commsMaya
      : atlas?.comics.commsInba;
  const commsPortrait = commsFrames?.[hud.comms.talkFrame];

  const renderHearts = () => {
    if (!atlas) return null;
    const nodes = [];
    for (let i = 0; i < 6; i++) {
      const val = hud.hearts - i;
      const icon =
        val >= 1
          ? atlas.hudIcons.heartFull
          : val >= 0.5
            ? atlas.hudIcons.heartHalf
            : atlas.hudIcons.heartEmpty;
      nodes.push(<PixelSpriteCanvas key={i} source={icon} scale={1.55} />);
    }
    return nodes;
  };

  return (
    <div
      className="safe-area-hud"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 10,
        pointerEvents: "none",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {/* TOP HUD CLUSTER */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        {/* Top-Left: 6 Crimson Hearts + Live Comms Portrait Directly Beneath (12% width) */}
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <div
            role="img"
            style={{ display: "flex", gap: "3px" }}
            aria-label={`${hud.hearts} of 6 Hearts`}
          >
            {renderHearts()}
          </div>

          {/* Live Earpiece Puppeteer Comms Widget (12% viewport width so lanes stay clear) */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              maxWidth: "clamp(176px, 30vw, 310px)",
            }}
          >
            {(hasTierBComms || commsPortrait) && (
              <div
                style={{
                  width: "clamp(46px, 12vw, 72px)",
                  aspectRatio: "1 / 1",
                  flexShrink: 0,
                  overflow: "hidden",
                  border: `2px solid ${
                    hud.comms.glitched
                      ? PALETTE.HOT_MAGENTA
                      : PALETTE.ELECTRIC_CYAN
                  }`,
                  background: `radial-gradient(circle at 50% 62%, ${
                    hud.comms.mood === "HYPE"
                      ? "rgba(255, 209, 102, 0.36)"
                      : hud.comms.mood === "ALERT"
                        ? "rgba(255, 42, 133, 0.34)"
                        : "rgba(0, 240, 255, 0.22)"
                  } 0%, ${PALETTE.DARK_PURPLE} 86%)`,
                  boxShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
                }}
              >
                {hasTierBComms && tierBComms ? (
                  <img
                    src={tierBComms.src}
                    alt={`${hud.comms.speaker} ${hud.comms.mood} Live Comms`}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      display: "block",
                      transformOrigin: "50% 85%",
                      transform:
                        hud.comms.talkFrame % 2 === 1
                          ? "translateY(-1.5px) scale(1.04)"
                          : "scale(1)",
                    }}
                  />
                ) : (
                  commsPortrait && (
                    <PixelSpriteCanvas
                      source={commsPortrait}
                      scale={1}
                      alt={`${hud.comms.speaker} Live Comms`}
                    />
                  )
                )}
              </div>
            )}
            <div
              role="status"
              aria-live="polite"
              style={{
                backgroundColor: "rgba(13, 10, 20, 0.88)",
                border: `2px solid ${
                  hud.comms.glitched
                    ? PALETTE.HOT_MAGENTA
                    : PALETTE.ELECTRIC_CYAN
                }`,
                padding: "5px 8px",
                color:
                  hud.comms.mood === "HYPE"
                    ? PALETTE.ACID_YELLOW
                    : PALETTE.PURE_WHITE,
                fontFamily: "var(--font-display)",
                fontSize: "clamp(8px, 1.05vw, 10px)",
                lineHeight: 1.35,
                boxShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                  color: PALETTE.ELECTRIC_CYAN,
                  fontSize: "8px",
                  marginBottom: "2px",
                }}
              >
                <span>
                  {hud.comms.speaker} {hud.silentMode ? "[SILENT]" : ""}
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    display: "inline-flex",
                    alignItems: "flex-end",
                    gap: "1.5px",
                    height: "8px",
                  }}
                >
                  {[0, 1, 2].map((bar) => {
                    const activeH =
                      ((hud.comms.talkFrame + bar) % 3) * 2.5 + 2.5;
                    return (
                      <span
                        key={bar}
                        style={{
                          width: "2px",
                          height: `${activeH}px`,
                          backgroundColor:
                            hud.comms.mood === "HYPE"
                              ? PALETTE.ACID_YELLOW
                              : PALETTE.ELECTRIC_CYAN,
                        }}
                      />
                    );
                  })}
                </span>
              </div>
              <div>{hud.comms.callout}</div>
            </div>
          </div>
        </div>

        {/* Top-Center: Bitcoin Coin + 5-Segment Stamina + Distance Gap & Score */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "5px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {atlas && (
              <PixelSpriteCanvas
                source={atlas.hudIcons.coinDigitZero}
                scale={1.4}
              />
            )}
            <button
              type="button"
              disabled={hud.stamina < 5}
              onClick={() => {
                onUserGesture();
                onAction("OVERDRIVE");
              }}
              aria-label={`Stamina ${hud.stamina.toFixed(1)} of 5 segments. ${hud.stamina >= 5 ? "Tap for Overdrive Dash" : ""}`}
              style={{
                pointerEvents: "auto",
                display: "grid",
                gridTemplateColumns: "repeat(5, 14px)",
                alignContent: "center",
                minHeight: "44px",
                gap: "2px",
                padding: "2px",
                backgroundColor: PALETTE.INK_BLACK,
                border: `2px solid ${
                  hud.stamina >= 5 || hud.overdriveActive
                    ? PALETTE.ELECTRIC_CYAN
                    : PALETTE.PURE_WHITE
                }`,
                cursor: hud.stamina >= 5 ? "pointer" : "default",
                boxShadow:
                  hud.stamina >= 5 ? `0 0 12px ${PALETTE.ACID_YELLOW}` : "none",
              }}
            >
              {Array.from({ length: 5 }).map((_, i) => {
                const fill = Math.max(0, Math.min(1, hud.stamina - i));
                return (
                  <span
                    key={i}
                    style={{
                      height: "12px",
                      backgroundColor:
                        fill >= 0.99
                          ? PALETTE.ACID_YELLOW
                          : fill > 0
                            ? PALETTE.GOLD_SHADOW
                            : PALETTE.DARK_PURPLE,
                    }}
                  />
                );
              })}
            </button>
            {hud.stamina >= 5 && !hud.overdriveActive && (
              <button
                type="button"
                onClick={() => {
                  onUserGesture();
                  onAction("OVERDRIVE");
                }}
                className="arcade-btn-3d"
                style={{
                  pointerEvents: "auto",
                  backgroundColor: PALETTE.ACID_YELLOW,
                  color: PALETTE.INK_BLACK,
                  padding: "4px 8px",
                  minHeight: "28px",
                  fontSize: "8px",
                }}
              >
                OVERDRIVE READY!
              </button>
            )}
          </div>

          <div
            style={{
              backgroundColor: "rgba(13, 10, 20, 0.85)",
              border: `1.5px solid ${PALETTE.ELECTRIC_CYAN}`,
              padding: "3px 8px",
              display: "flex",
              gap: "10px",
              alignItems: "center",
              fontFamily: "var(--font-display)",
              fontSize: "clamp(8px, 1.05vw, 10px)",
            }}
          >
            <span style={{ color: PALETTE.ACID_YELLOW }}>
              GAP {hud.distanceRemainingM.toFixed(1)}M
            </span>
            <span style={{ color: PALETTE.ELECTRIC_CYAN }}>
              W{hud.wave}·T{hud.tier}
            </span>
            <span style={{ color: PALETTE.PURE_WHITE }}>
              {hud.score.toLocaleString()}
            </span>
            {hud.syncStreak > 0 && (
              <span style={{ color: PALETTE.NEON_LIME }}>
                x{hud.syncStreak}
              </span>
            )}
            {hud.ghostDeltaMs !== null && hud.ghostDeltaMs !== undefined && (
              <span
                style={{
                  color:
                    hud.ghostDeltaMs <= 0
                      ? PALETTE.NEON_LIME
                      : PALETTE.HOT_MAGENTA,
                }}
              >
                {hud.ghostDeltaMs <= 0 ? "" : "+"}
                {(hud.ghostDeltaMs / 1000).toFixed(1)}s{" "}
                {hud.ghostDeltaMs <= 0 ? "AHEAD" : "BEHIND"}
              </span>
            )}
            {hud.challengeTag && (
              <span style={{ color: PALETTE.ARCADE_PINK }}>
                VS {hud.challengeTag}
              </span>
            )}
          </div>

          {hud.nearMissPopup && (
            <div
              style={{
                backgroundColor: "rgba(13, 10, 20, 0.9)",
                border: `2px solid ${PALETTE.ELECTRIC_CYAN}`,
                padding: "3px 8px",
                color: PALETTE.ACID_YELLOW,
                fontFamily: "var(--font-display)",
                fontSize: "10px",
              }}
            >
              {hud.nearMissPopup.label}
            </div>
          )}

          {hud.tutorial?.enabled && hud.tutorial.promptText && (
            <div
              style={{
                backgroundColor: "rgba(13, 10, 20, 0.92)",
                border: `2px solid ${PALETTE.ACID_YELLOW}`,
                padding: "4px 10px",
                color: PALETTE.ACID_YELLOW,
                fontFamily: "var(--font-display)",
                fontSize: "10px",
              }}
            >
              TUTORIAL: {hud.tutorial.promptText}
            </div>
          )}
        </div>

        {/* Top-Right: EXIT Pill + Pause + Stealth (-) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            pointerEvents: "auto",
            marginLeft: "auto",
          }}
        >
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onAction("PAUSE");
            }}
            aria-label="Pause Game (P)"
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.DEEP_PURPLE,
              color: PALETTE.ELECTRIC_CYAN,
              minWidth: "44px",
              minHeight: "44px",
              fontSize: "10px",
              padding: "4px 8px",
            }}
          >
            II
          </button>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onAction("BOSS_KEY");
            }}
            aria-label="Class Mode Boss Key (B)"
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.DARK_PURPLE,
              color: PALETTE.ELECTRIC_CYAN,
              minWidth: "44px",
              minHeight: "44px",
              fontSize: "12px",
              padding: "4px 8px",
            }}
          >
            -
          </button>
          <button
            type="button"
            onClick={() => {
              onUserGesture();
              onExitToTitle();
            }}
            className="arcade-btn-3d"
            style={{
              backgroundColor: PALETTE.ACID_YELLOW,
              color: PALETTE.INK_BLACK,
              borderRadius: "8px",
              minWidth: "44px",
              minHeight: "44px",
              fontSize: "10px",
              padding: "6px 10px",
            }}
          >
            EXIT
          </button>
        </div>
      </div>

      {/* AATHIRAM CLASH TUG-OF-WAR GAUGE (Center-Top during CLASH_2D) */}
      {isClash && (
        <div
          style={{
            alignSelf: "center",
            width: "min(420px, 86vw)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <div
            role="status"
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(10px, 1.4vw, 13px)",
              color: PALETTE.ACID_YELLOW,
              backgroundColor: "rgba(13, 10, 20, 0.9)",
              border: `1.5px solid ${PALETTE.ACID_YELLOW}`,
              padding: "4px 10px",
              textAlign: "center",
            }}
          >
            AATHIRAM CLASH! MASH TAP / SPACE / CLICK (
            {Math.round(hud.clashGauge)}%)
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hud.clashGauge)}
            style={{
              width: "100%",
              height: "20px",
              backgroundColor: PALETTE.INK_BLACK,
              border: `2px solid ${PALETTE.PURE_WHITE}`,
              padding: "2px",
            }}
          >
            <div
              style={{
                width: `${Math.max(0, Math.min(100, hud.clashGauge))}%`,
                height: "100%",
                background: `linear-gradient(90deg, ${PALETTE.HERO_CRIMSON} 0%, ${PALETTE.ACID_YELLOW} 60%, ${PALETTE.ELECTRIC_CYAN} 100%)`,
              }}
            />
          </div>
          {hud.clashCounter?.active && (
            <button
              type="button"
              onClick={() => {
                onUserGesture();
                onAction(
                  hud.clashCounter?.prompt === "DUCK" ? "SLIDE" : "LEFT",
                );
              }}
              className="arcade-btn-3d"
              style={{
                pointerEvents: "auto",
                backgroundColor: PALETTE.HERO_CRIMSON,
                color: PALETTE.ACID_YELLOW,
                padding: "8px 14px",
                minHeight: "44px",
                fontSize: "11px",
              }}
            >
              {hud.clashCounter.prompt === "DUCK"
                ? "COUNTER! DUCK [S / ↓]"
                : "COUNTER! LEFT [A / ←]"}
            </button>
          )}
        </div>
      )}

      {isBonus2D && hud.bonus2D && (
        <div
          style={{
            alignSelf: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <div
            style={{
              backgroundColor: "rgba(13, 10, 20, 0.88)",
              border: `2px solid ${PALETTE.ACID_YELLOW}`,
              padding: "4px 10px",
              color: PALETTE.ACID_YELLOW,
              fontFamily: "var(--font-display)",
              fontSize: "10px",
            }}
          >
            2D BAZAAR STREET DASH —{" "}
            {Math.max(
              0,
              hud.bonus2D.durationSec - hud.bonus2D.elapsedSec,
            ).toFixed(1)}
            s · PTS {hud.bonus2D.score}
          </div>
          <div style={{ display: "flex", gap: "8px", pointerEvents: "auto" }}>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUserGesture();
                onAction("JUMP");
              }}
              className="arcade-btn-3d"
              style={{
                backgroundColor: PALETTE.ELECTRIC_CYAN,
                color: PALETTE.INK_BLACK,
                padding: "8px 12px",
                minHeight: "44px",
                fontSize: "10px",
              }}
            >
              JUMP [W/↑]
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUserGesture();
                onAction("CLASH_TAP");
              }}
              className="arcade-btn-3d"
              style={{
                backgroundColor: PALETTE.ARCADE_PINK_BTN,
                color: PALETTE.PURE_WHITE,
                padding: "8px 12px",
                minHeight: "44px",
                fontSize: "10px",
              }}
            >
              DROPKICK [TAP/ENTER]
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM CONTROLS ROW: Cyan D-Pad (Left) + Red Diamond Mash Buttons (Right) */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        {/* Interactive Cyan 4-Way D-Pad */}
        {atlas && (
          <div
            style={{
              pointerEvents: "auto",
              display: "grid",
              gridTemplateColumns: "44px 44px 44px",
              gridTemplateRows: "44px 44px 44px",
              alignItems: "center",
              justifyItems: "center",
            }}
          >
            <span />
            <button
              type="button"
              aria-label="Jump"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUserGesture();
                onAction("JUMP");
              }}
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
                width: "44px",
                height: "44px",
                display: "grid",
                placeItems: "center",
                touchAction: "none",
              }}
            >
              <PixelSpriteCanvas
                source={
                  hud.dpadFlash === "UP"
                    ? atlas.hudIcons.dpadArrows.UP.active
                    : atlas.hudIcons.dpadArrows.UP.normal
                }
                scale={1.65}
              />
            </button>
            <span />
            <button
              type="button"
              aria-label="Lane Left"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUserGesture();
                onAction("LEFT");
              }}
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
                width: "44px",
                height: "44px",
                display: "grid",
                placeItems: "center",
                touchAction: "none",
              }}
            >
              <PixelSpriteCanvas
                source={
                  hud.dpadFlash === "LEFT"
                    ? atlas.hudIcons.dpadArrows.LEFT.active
                    : atlas.hudIcons.dpadArrows.LEFT.normal
                }
                scale={1.65}
              />
            </button>
            <span />
            <button
              type="button"
              aria-label="Lane Right"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUserGesture();
                onAction("RIGHT");
              }}
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
                width: "44px",
                height: "44px",
                display: "grid",
                placeItems: "center",
                touchAction: "none",
              }}
            >
              <PixelSpriteCanvas
                source={
                  hud.dpadFlash === "RIGHT"
                    ? atlas.hudIcons.dpadArrows.RIGHT.active
                    : atlas.hudIcons.dpadArrows.RIGHT.normal
                }
                scale={1.65}
              />
            </button>
            <span />
            <button
              type="button"
              aria-label="Slide or Fast-Fall"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUserGesture();
                onAction("SLIDE");
              }}
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
                width: "44px",
                height: "44px",
                display: "grid",
                placeItems: "center",
                touchAction: "none",
              }}
            >
              <PixelSpriteCanvas
                source={
                  hud.dpadFlash === "DOWN"
                    ? atlas.hudIcons.dpadArrows.DOWN.active
                    : atlas.hudIcons.dpadArrows.DOWN.normal
                }
                scale={1.65}
              />
            </button>
            <span />
          </div>
        )}

        {/* Bottom-Right Red Diamond Chevrons (Multi-touch Clash Tap target) */}
        {atlas && (
          <button
            type="button"
            data-clash-tap="true"
            aria-label={
              isClash ? "Rapid Clash Strike Tap" : "Overdrive or Clash Action"
            }
            onPointerDown={(e) => {
              e.stopPropagation();
              onUserGesture();
              if (isClash) {
                onAction("CLASH_TAP");
              } else if (hud.stamina >= 5) {
                onAction("OVERDRIVE");
              }
            }}
            style={{
              pointerEvents: "auto",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "6px",
              minWidth: "56px",
              minHeight: "56px",
              transform: isClash ? "scale(1.12)" : "none",
            }}
          >
            <PixelSpriteCanvas
              source={atlas.hudIcons.redDiamondPair}
              scale={2.1}
            />
          </button>
        )}
      </div>
    </div>
  );
}
