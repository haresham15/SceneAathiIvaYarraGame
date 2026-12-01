import { PALETTE } from "./Palette";
import type { CharacterId } from "../types/game";

/**
 * Exact 4-layer 3D brushed calligraphic SCENE hero logotype matching Ref 01
 * (`01_Boot_Title_Screen_SCENE.jpg`): slanted Sun-Gold face with stippled texture,
 * Teal upper bevel, Brick-Crimson deep extrusion, and dark Ink outline.
 */
export function SceneHeroLogo() {
  // Custom hand-brushed letter paths inside a 640x185 coordinate box matching Ref 01 flares.
  const brushGlyphPaths = [
    // S with jagged bottom-left bristle flare & sweeping upper hook
    "M 118 42 L 72 44 C 46 46 34 60 32 76 C 30 92 44 102 68 106 L 94 110 C 102 112 103 118 92 121 L 34 123 L 16 136 L 38 135 L 22 146 L 44 144 L 30 154 L 106 149 C 130 146 142 132 143 114 C 144 96 128 86 102 82 L 76 78 C 68 76 68 69 78 68 L 132 65 L 148 52 L 130 53 L 142 41 Z",
    // C with sharp sweeping upper crest & pointed lower serif
    "M 252 44 L 194 46 C 164 48 148 68 144 98 C 140 128 154 148 184 148 L 244 145 L 260 130 L 240 132 L 252 118 L 196 120 C 181 120 175 110 177 96 C 179 81 187 72 203 71 L 258 69 L 274 54 L 254 55 Z",
    // E with split right brush tail & tapered middle tongue
    "M 284 44 L 376 42 L 394 29 L 374 33 L 388 21 L 298 25 L 270 146 L 372 143 L 388 128 L 368 130 L 382 116 L 308 119 L 312 97 L 362 95 L 372 79 L 316 81 L 321 60 L 378 58 Z",
    // N with thick flared left anchor, bold diagonal bar & spiked upper right terminal
    "M 398 42 L 434 42 L 456 98 L 468 41 L 502 41 L 516 24 L 502 44 L 478 146 L 444 146 L 421 89 L 408 146 L 376 146 L 360 158 L 378 143 Z",
    // E matching ending sweep with trailing lower flare
    "M 516 42 L 606 39 L 626 24 L 604 29 L 618 17 L 530 22 L 500 145 L 604 142 L 622 126 L 600 129 L 614 114 L 538 117 L 543 96 L 592 94 L 603 78 L 547 80 L 552 59 L 608 57 Z",
  ];

  return (
    <div
      style={{
        position: "relative",
        width: "clamp(190px, 52vw, 620px)",
        maxWidth: "100%",
        aspectRatio: "640 / 195",
        userSelect: "none",
      }}
    >
      <h1
        style={{
          position: "absolute",
          width: "1px",
          height: "1px",
          overflow: "hidden",
          clip: "rect(0, 0, 0, 0)",
          whiteSpace: "nowrap",
        }}
      >
        SCENE
      </h1>
      <svg
        viewBox="0 0 650 205"
        width="100%"
        height="100%"
        aria-hidden="true"
        style={{ overflow: "visible", display: "block" }}
      >
        <defs>
          <linearGradient id="sceneGoldFace" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF752" />
            <stop offset="52%" stopColor="#F8DC14" />
            <stop offset="100%" stopColor="#E1A800" />
          </linearGradient>
          <pattern
            id="sceneGoldGrain"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <rect width="6" height="6" fill="transparent" />
            <rect
              x="0"
              y="0"
              width="2"
              height="2"
              fill="#FFFDF0"
              opacity="0.22"
            />
            <rect
              x="3"
              y="3"
              width="2"
              height="2"
              fill="#B57C08"
              opacity="0.24"
            />
          </pattern>
        </defs>

        <g transform="translate(6, 10) rotate(-6.5 325 96)">
          {/* Layer 4 (Furthest Back): Heavy Ink Black Outer Block Silhouette */}
          <g
            transform="translate(11, 22)"
            fill={PALETTE.INK_BLACK}
            stroke={PALETTE.INK_BLACK}
            strokeWidth="6"
            strokeLinejoin="miter"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`ink-${idx}`} d={d} />
            ))}
          </g>

          {/* Layer 3: Brick Crimson Deep Extrusion Wall */}
          <g
            transform="translate(9, 18)"
            fill="#A8291C"
            stroke="#7A1810"
            strokeWidth="2"
            strokeLinejoin="miter"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`red-${idx}`} d={d} />
            ))}
          </g>

          {/* Layer 2: Muted Teal Upper-Mid Bevel Wall */}
          <g
            transform="translate(4, 9)"
            fill="#2D756D"
            stroke="#1B4D47"
            strokeWidth="1.5"
            strokeLinejoin="miter"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`teal-${idx}`} d={d} />
            ))}
          </g>

          {/* Layer 1: Warm Cream Specular Lip + Sun-Gold Brushed Face */}
          <g transform="translate(-1.5, -2)" fill="#FFF8DC">
            {brushGlyphPaths.map((d, idx) => (
              <path key={`cream-${idx}`} d={d} />
            ))}
          </g>
          <g fill="url(#sceneGoldFace)" stroke="#FFFDF0" strokeWidth="0.8">
            {brushGlyphPaths.map((d, idx) => (
              <path key={`face-${idx}`} d={d} />
            ))}
          </g>
          <g fill="url(#sceneGoldGrain)" style={{ pointerEvents: "none" }}>
            {brushGlyphPaths.map((d, idx) => (
              <path key={`grain-${idx}`} d={d} />
            ))}
          </g>
        </g>
      </svg>
    </div>
  );
}

/**
 * Giant beveled dark-purple wallpaper watermark behind Boot Title Screen (Ref 01).
 */
export function SceneWatermarkBackdrop() {
  return (
    <svg
      viewBox="0 0 960 540"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        opacity: 0.28,
        pointerEvents: "none",
      }}
    >
      <g transform="translate(480 285) rotate(-14) skewX(-16) translate(-480 -285)">
        <text
          x="490"
          y="355"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontSize="168"
          letterSpacing="12"
          fill="#1B052E"
        >
          SCENE
        </text>
        <text
          x="480"
          y="340"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontSize="168"
          letterSpacing="12"
          fill="#5B0FA8"
          stroke="#2A0845"
          strokeWidth="6"
        >
          SCENE
        </text>
      </g>
    </svg>
  );
}

/**
 * Stacked 3D metallic gold LEVEL UP badge matching Ref 03 top-right corner.
 */
export function LevelUpBadge({ multiplier }: { multiplier: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: "2px",
      }}
    >
      <svg
        viewBox="0 0 180 96"
        width="108"
        height="58"
        aria-hidden="true"
        style={{ overflow: "visible", display: "block" }}
      >
        <defs>
          <linearGradient id="levelUpGold" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF76B" />
            <stop offset="48%" stopColor="#FFEE00" />
            <stop offset="100%" stopColor="#E69A00" />
          </linearGradient>
        </defs>
        <text
          x="94"
          y="42"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontWeight="700"
          fontSize="26"
          fill={PALETTE.INK_BLACK}
        >
          LEVEL
        </text>
        <text
          x="90"
          y="38"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontWeight="700"
          fontSize="26"
          fill="url(#levelUpGold)"
          stroke={PALETTE.PURE_WHITE}
          strokeWidth="1.2"
        >
          LEVEL
        </text>
        <text
          x="94"
          y="82"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontWeight="700"
          fontSize="32"
          fill={PALETTE.INK_BLACK}
        >
          UP
        </text>
        <text
          x="90"
          y="78"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontWeight="700"
          fontSize="32"
          fill="url(#levelUpGold)"
          stroke={PALETTE.PURE_WHITE}
          strokeWidth="1.2"
        >
          UP
        </text>
      </svg>
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "10px",
          color: PALETTE.ELECTRIC_CYAN,
          textShadow: `2px 2px 0 ${PALETTE.INK_BLACK}`,
        }}
      >
        MULTIPLIER {multiplier}X
      </span>
    </div>
  );
}

/**
 * Monumental Ref 03 Character Select nameplate:
 * Dark crimson wide-tracked "THE ONE" above a huge beveled purple-to-white chrome
 * extruded wordmark ("INBARAJ" or "MAYA").
 */
export function CharacterNameplateLogo({ name }: { name: CharacterId }) {
  const letters = name === "INBARAJ" ? "INBARAJ" : "MAYA";
  const fontSize = name === "INBARAJ" ? 56 : 64;

  return (
    <div
      style={{
        width: "min(560px, 86vw)",
        textAlign: "center",
        userSelect: "none",
      }}
    >
      <div
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "clamp(13px, 2vw, 22px)",
          color: "#6B192A",
          letterSpacing: "0.34em",
          marginBottom: "2px",
          textShadow: "0 1px 0 rgba(255, 255, 255, 0.3)",
        }}
      >
        THE ONE
      </div>
      <svg
        viewBox="0 0 640 84"
        width="100%"
        role="heading"
        aria-level={2}
        aria-label={letters}
        style={{
          display: "block",
          width: "100%",
          height: "auto",
          overflow: "visible",
        }}
      >
        <defs>
          <linearGradient
            id="lockerChromePurple"
            x1="0%"
            y1="0%"
            x2="0%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#4F1BA8" />
            <stop offset="44%" stopColor="#9A68E8" />
            <stop offset="49%" stopColor="#FFF7FF" />
            <stop offset="56%" stopColor="#E8D8FF" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
        </defs>
        {/* Heavy dark purple 3D base block */}
        <text
          x="324"
          y="67"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontSize={fontSize}
          letterSpacing="6"
          fill="#260A4A"
          stroke={PALETTE.INK_BLACK}
          strokeWidth="6"
        >
          {letters}
        </text>
        {/* Purple bevel step */}
        <text
          x="322"
          y="63"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontSize={fontSize}
          letterSpacing="6"
          fill="#5B22C4"
        >
          {letters}
        </text>
        {/* Split-chrome beveled purple-to-white face */}
        <text
          x="320"
          y="59"
          textAnchor="middle"
          fontFamily='"Press Start 2P", monospace'
          fontSize={fontSize}
          letterSpacing="6"
          fill="url(#lockerChromePurple)"
          stroke="#FFFFFF"
          strokeWidth="1.2"
        >
          {letters}
        </text>
      </svg>
    </div>
  );
}
