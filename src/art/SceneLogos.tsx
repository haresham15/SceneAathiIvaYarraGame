import { PALETTE } from "./Palette";
import type { CharacterId } from "../types/game";

/**
 * Exact 4-layer 3D brushed calligraphic SCENE hero logotype matching Ref 01
 * (`01_Boot_Title_Screen_SCENE.jpg`): slanted Sun-Gold face with stippled texture,
 * Teal upper bevel, Brick-Crimson deep extrusion, and dark Ink outline.
 */
export function SceneHeroLogo() {
  // Sharp, angular geometric dry-brush glyph paths modeled directly on Ref 01
  // (`01_Boot_Title_Screen_SCENE.jpg`) inside a 680x195 viewBox.
  const brushGlyphPaths = [
    // S: sharp chiseled parallelogram S with jagged left dry-brush bristles & angled spine
    "M 148 36 L 62 40 L 40 60 L 34 86 L 56 102 L 106 106 L 104 118 L 36 122 L 12 134 L 38 134 L 16 144 L 42 143 L 22 153 L 116 147 L 138 128 L 142 98 L 118 82 L 70 78 L 72 64 L 134 61 L 154 48 L 134 49 Z",
    // C: flat-topped angular chiseled bracket C (no rounded oval loop)
    "M 272 34 L 182 39 L 156 60 L 146 126 L 166 146 L 252 142 L 270 128 L 248 129 L 264 116 L 190 120 L 180 112 L 186 70 L 198 63 L 266 60 L 284 46 L 262 47 Z",
    // E: architectural slab E with triple upper/lower jagged dry-brush spikes
    "M 294 34 L 392 29 L 414 14 L 390 21 L 408 8 L 308 16 L 272 144 L 382 139 L 400 124 L 378 126 L 394 113 L 314 117 L 320 93 L 374 90 L 386 73 L 325 76 L 332 54 L 394 51 Z",
    // N: heavy geometric N featuring Ref 01's high spiked dry-brush peak on the right stem
    "M 412 31 L 450 29 L 474 88 L 488 26 L 522 24 L 538 3 L 522 29 L 536 17 L 502 140 L 464 141 L 439 81 L 424 142 L 388 143 L 368 156 L 390 139 Z",
    // E: matching angular slab E with crisp right brush flares
    "M 538 26 L 634 21 L 658 6 L 634 13 L 650 1 L 552 9 L 516 138 L 626 133 L 644 118 L 622 120 L 638 106 L 558 110 L 564 87 L 618 84 L 630 67 L 569 70 L 576 48 L 638 45 Z",
  ];

  return (
    <div
      style={{
        position: "relative",
        width: "clamp(240px, 56vw, 720px)",
        maxWidth: "100%",
        aspectRatio: "680 / 195",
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
        viewBox="0 0 680 198"
        width="100%"
        height="100%"
        aria-hidden="true"
        style={{ overflow: "visible", display: "block" }}
      >
        <defs>
          <linearGradient id="sceneGoldFace" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF84A" />
            <stop offset="52%" stopColor="#F5D20E" />
            <stop offset="100%" stopColor="#DE9E00" />
          </linearGradient>
          <linearGradient
            id="sceneBulletGrad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop offset="0%" stopColor="#6E521C" />
            <stop offset="55%" stopColor="#E6C265" />
            <stop offset="85%" stopColor="#FFF5B8" />
            <stop offset="100%" stopColor="#B8882C" />
          </linearGradient>
          <pattern
            id="sceneGoldGrain"
            width="4"
            height="4"
            patternUnits="userSpaceOnUse"
          >
            <rect width="4" height="4" fill="transparent" />
            <rect
              x="0"
              y="0"
              width="1.5"
              height="1.5"
              fill="#FFFDF0"
              opacity="0.22"
            />
            <rect
              x="2"
              y="2"
              width="1.5"
              height="1.5"
              fill="#B57C08"
              opacity="0.22"
            />
          </pattern>
        </defs>

        <g transform="translate(8, 12) rotate(-7.5 340 94)">
          {/* Layer 5 (Sticker Lip): Razor-sharp bright white outer rim under lower-left extrusion */}
          <g
            transform="translate(-4, 21)"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinejoin="miter"
            strokeMiterlimit="3"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`wrim-${idx}`} d={d} />
            ))}
          </g>

          {/* Layer 4: Crisp Ink-Black Sep Line separating Teal/Crimson wall from white sticker edge */}
          <g
            transform="translate(-2, 18)"
            fill={PALETTE.INK_BLACK}
            stroke={PALETTE.INK_BLACK}
            strokeWidth="3.5"
            strokeLinejoin="miter"
            strokeMiterlimit="3"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`ink-${idx}`} d={d} />
            ))}
          </g>

          {/* Layer 3: Deep Crimson Extrusion Wall */}
          <g
            transform="translate(-1, 14)"
            fill="#B81D24"
            stroke="#6E1014"
            strokeWidth="1.5"
            strokeLinejoin="miter"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`red-${idx}`} d={d} />
            ))}
          </g>

          {/* Layer 2: Electric Teal Upper-Mid Bevel */}
          <g
            transform="translate(0, 7)"
            fill="#1F9E8E"
            stroke="#115950"
            strokeWidth="1.2"
            strokeLinejoin="miter"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`teal-${idx}`} d={d} />
            ))}
          </g>

          {/* Layer 1: Crisp Cream-White Lip + Sharp Sun-Gold Brushed Face */}
          <g
            transform="translate(-1, -1)"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="miter"
          >
            {brushGlyphPaths.map((d, idx) => (
              <path key={`toprim-${idx}`} d={d} />
            ))}
          </g>
          <g fill="url(#sceneGoldFace)" stroke="#FFFDF2" strokeWidth="0.9">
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
 * Giant beveled dark-purple wallpaper watermark behind Boot Title Screen (Ref 01),
 * optionally framed behind the crisp Nano Banana vector crest emblem plate.
 */
export function SceneWatermarkBackdrop({
  emblemUrl,
}: {
  emblemUrl?: string | null;
}) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
      }}
    >
      {emblemUrl && (
        <img
          src={emblemUrl}
          alt=""
          style={{
            position: "absolute",
            left: "50%",
            top: "31%",
            transform: "translate(-50%, -50%)",
            width: "min(680px, 86vw)",
            height: "auto",
            opacity: 0.34,
            filter: "drop-shadow(0 6px 24px rgba(13, 10, 20, 0.72))",
            pointerEvents: "none",
          }}
        />
      )}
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
    </div>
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
        width: "min(520px, 52vw)",
        maxWidth: "100%",
        flex: "1 1 auto",
        minWidth: 0,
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
