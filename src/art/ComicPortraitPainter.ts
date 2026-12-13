import { PALETTE, createBenDayPattern } from "./Palette";

export interface ComicAtlas {
  suriyaSplash: HTMLCanvasElement; // 480x270 Ref 02
  mayaUnlockedSplash: HTMLCanvasElement; // 480x270 Ref 04
  carRoofInba: HTMLCanvasElement; // 480x270 Car-rooftop close-up
  iSeeYouGesture: HTMLCanvasElement; // 480x270 Two-finger "I see you" gesture frame
  loungingMayaCameo: HTMLCanvasElement; // 200x110 Giant comic Maya cameo blocker (Ref 06)
  commsMaya: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]; // 72x72 3-frame talk loop
  commsInba: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]; // 72x72 role-swap 3-frame talk loop
  crtScanlines: HTMLCanvasElement; // 480x270 18% opacity scanlines + subtle bezel vignette
  benDayMagenta: CanvasPattern | null;
  benDayCyan: CanvasPattern | null;
}

const SPLASH_W = 480;
const SPLASH_H = 270;
const CAMEO_W = 200;
const CAMEO_H = 110;
const COMMS_SIZE = 72;

type Point = readonly [number, number];
type TalkFrame = 0 | 1 | 2;

const PIXEL_FONT: Record<string, readonly string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "|": ["00100", "00100", "00100", "00100", "00100", "00100", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function inkRgba(alpha: number): string {
  return `rgba(13, 10, 20, ${alpha})`;
}

function cyanRgba(alpha: number): string {
  return `rgba(0, 240, 255, ${alpha})`;
}

function makeCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
  return { canvas, ctx };
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createPatternFromTile(
  ctx: CanvasRenderingContext2D | null,
  fg: string,
  bg: string | null,
  cellSize = 8,
  dotRadius = 2,
): CanvasPattern | null {
  if (!ctx) return null;
  const tile = createBenDayPattern(fg, bg, cellSize, dotRadius);
  if (!tile) return null;
  const tileCtx = tile.getContext("2d");
  if (tileCtx) {
    tileCtx.imageSmoothingEnabled = false;
  }
  return ctx.createPattern(tile, "repeat");
}

function tracePoly(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.closePath();
}

function fillStrokePoly(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  fill: string | CanvasPattern,
  stroke?: string,
  lineWidth = 2,
): void {
  tracePoly(ctx, points);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

function strokeOpenPath(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  stroke: string,
  lineWidth: number,
  cap: CanvasLineCap = "round",
): void {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = cap;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rayCount: number,
  colors: readonly string[],
  angleOffset = 0,
  halftonePattern?: CanvasPattern | null,
): void {
  const step = (Math.PI * 2) / rayCount;
  for (let i = 0; i < rayCount; i++) {
    const a0 = angleOffset + i * step;
    const a1 = a0 + step;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius);
    ctx.lineTo(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    if (halftonePattern && i % 2 === 1) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      ctx.fillStyle = halftonePattern;
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawHalftoneTriangles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  patterns: readonly (CanvasPattern | null)[],
  accents: readonly string[],
  seed: number,
  count: number,
): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const size = 18 + rng() * 44;
    const angle = rng() * Math.PI * 2;
    const pts: Point[] = [
      [x + Math.cos(angle) * size, y + Math.sin(angle) * size],
      [
        x + Math.cos(angle + 2.1) * size * 0.85,
        y + Math.sin(angle + 2.1) * size * 0.85,
      ],
      [
        x + Math.cos(angle + 4.2) * size * 0.9,
        y + Math.sin(angle + 4.2) * size * 0.9,
      ],
    ];
    const pat = patterns[i % patterns.length];
    tracePoly(ctx, pts);
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = pat ?? accents[i % accents.length];
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.INK_BLACK;
    ctx.stroke();
    ctx.restore();
  }
}

function drawDustFlecks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
  count: number,
): void {
  const rng = createRng(seed);
  ctx.fillStyle = PALETTE.PURE_WHITE;
  for (let i = 0; i < count; i++) {
    const x = Math.floor(rng() * width);
    const y = Math.floor(rng() * height);
    const sz = rng() > 0.8 ? 2 : 1;
    ctx.save();
    ctx.globalAlpha = 0.45 + rng() * 0.55;
    ctx.fillRect(x, y, sz, sz);
    ctx.restore();
  }
}

function drawLightningBolt(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  glowWidth: number,
  coreWidth: number,
): void {
  strokeOpenPath(ctx, points, PALETTE.INK_BLACK, glowWidth + 3);
  strokeOpenPath(ctx, points, PALETTE.ELECTRIC_CYAN, glowWidth);
  strokeOpenPath(ctx, points, PALETTE.PURE_WHITE, coreWidth);
}

function drawHalftoneCornerWipes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  span: number,
): void {
  const corners: ReadonlyArray<{
    x: number;
    y: number;
    dx: number;
    dy: number;
  }> = [
    { x: 0, y: 0, dx: 1, dy: 1 },
    { x: width, y: 0, dx: -1, dy: 1 },
    { x: 0, y: height, dx: 1, dy: -1 },
    { x: width, y: height, dx: -1, dy: -1 },
  ];

  for (const c of corners) {
    fillStrokePoly(
      ctx,
      [
        [c.x, c.y],
        [c.x + c.dx * span * 0.58, c.y],
        [c.x, c.y + c.dy * span * 0.58],
      ],
      PALETTE.INK_BLACK,
    );

    ctx.fillStyle = PALETTE.INK_BLACK;
    const step = 6;
    for (let gx = 0; gx < span; gx += step) {
      for (let gy = 0; gy < span; gy += step) {
        const dist = gx + gy;
        if (dist >= span * 0.46 && dist <= span * 1.1) {
          const t = 1 - (dist - span * 0.46) / (span * 0.64);
          const r = Math.max(1, Math.round(t * 3));
          const px = c.x + c.dx * (gx + 2) - (c.dx < 0 ? r : 0);
          const py = c.y + c.dy * (gy + 2) - (c.dy < 0 ? r : 0);
          ctx.fillRect(Math.round(px), Math.round(py), r, r);
        }
      }
    }
  }
}

function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  scale: number,
  fill: string,
  topHighlight?: string,
  shadowColor: string = PALETTE.INK_BLACK,
): number {
  const upper = text.toUpperCase();
  let cursorX = Math.round(x);
  const s = Math.max(1, Math.round(scale));

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = PIXEL_FONT[ch] ?? PIXEL_FONT[" "];
    for (let row = 0; row < glyph.length; row++) {
      const line = glyph[row];
      for (let col = 0; col < line.length; col++) {
        if (line[col] !== "1") continue;
        const px = cursorX + col * s;
        const py = Math.round(y) + row * s;
        ctx.fillStyle = shadowColor;
        ctx.fillRect(px + s, py + s, s, s);
        ctx.fillStyle = topHighlight && row < 2 ? topHighlight : fill;
        ctx.fillRect(px, py, s, s);
      }
    }
    cursorX += (ch === "|" ? 4 : 6) * s;
  }
  return cursorX - s;
}

function drawVectorBlockLetter(
  ctx: CanvasRenderingContext2D,
  ch: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string | CanvasPattern,
  outline: string,
  shadowOffsetX: number,
  shadowOffsetY: number,
  shadowColor: string,
): void {
  const t = Math.max(4, Math.round(w * 0.28));
  const rects: Array<[number, number, number, number]> = [];
  const polys: Point[][] = [];

  switch (ch) {
    case "S":
      rects.push(
        [x, y, w, t],
        [x, y, t, h * 0.55],
        [x, y + h * 0.42, w, t],
        [x + w - t, y + h * 0.42, t, h * 0.58],
        [x, y + h - t, w, t],
      );
      break;
    case "U":
      rects.push([x, y, t, h], [x + w - t, y, t, h], [x, y + h - t, w, t]);
      break;
    case "R":
      rects.push(
        [x, y, t, h],
        [x, y, w, t],
        [x + w - t, y, t, h * 0.52],
        [x, y + h * 0.42, w, t],
      );
      polys.push([
        [x + t * 0.6, y + h * 0.5],
        [x + t * 1.6, y + h * 0.5],
        [x + w, y + h],
        [x + w - t * 1.05, y + h],
      ]);
      break;
    case "I":
      rects.push(
        [x, y, w, t * 0.85],
        [x + (w - t) * 0.5, y, t, h],
        [x, y + h - t * 0.85, w, t * 0.85],
      );
      break;
    case "Y":
      polys.push([
        [x, y],
        [x + t, y],
        [x + w * 0.5, y + h * 0.52],
        [x + w - t, y],
        [x + w, y],
        [x + w * 0.5 + t * 0.5, y + h * 0.58],
        [x + w * 0.5 - t * 0.5, y + h * 0.58],
      ]);
      rects.push([x + (w - t) * 0.5, y + h * 0.48, t, h * 0.52]);
      break;
    case "A":
      polys.push([
        [x + w * 0.5 - t * 0.55, y],
        [x + w * 0.5 + t * 0.55, y],
        [x + w, y + h],
        [x + w - t, y + h],
        [x + w * 0.5, y + t * 1.15],
        [x + t, y + h],
        [x, y + h],
      ]);
      rects.push([x + t * 0.7, y + h * 0.58, w - t * 1.4, t * 0.9]);
      break;
    case "M":
      rects.push([x, y, t, h], [x + w - t, y, t, h]);
      polys.push([
        [x, y],
        [x + t * 0.9, y],
        [x + w * 0.5, y + h * 0.52],
        [x + w - t * 0.9, y],
        [x + w, y],
        [x + w * 0.5 + t * 0.35, y + h * 0.72],
        [x + w * 0.5 - t * 0.35, y + h * 0.72],
      ]);
      break;
    default:
      rects.push([x, y, w, h]);
  }

  const drawPass = (
    dx: number,
    dy: number,
    passFill: string | CanvasPattern,
    passOutline?: string,
  ): void => {
    ctx.fillStyle = passFill;
    for (const [rx, ry, rw, rh] of rects) {
      ctx.fillRect(
        Math.round(rx + dx),
        Math.round(ry + dy),
        Math.round(rw),
        Math.round(rh),
      );
      if (passOutline) {
        ctx.strokeStyle = passOutline;
        ctx.lineWidth = 2;
        ctx.strokeRect(
          Math.round(rx + dx),
          Math.round(ry + dy),
          Math.round(rw),
          Math.round(rh),
        );
      }
    }
    for (const poly of polys) {
      const shifted = poly.map(([px, py]): Point => [px + dx, py + dy]);
      fillStrokePoly(ctx, shifted, passFill, passOutline, 2);
    }
  };

  drawPass(shadowOffsetX, shadowOffsetY, shadowColor);
  drawPass(0, 0, fill, outline);
}

function drawMouthByFrame(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  frame: TalkFrame,
  scale = 1,
): void {
  const s = scale;
  if (frame === 0) {
    strokeOpenPath(
      ctx,
      [
        [cx - 6 * s, cy],
        [cx, cy + 1 * s],
        [cx + 6 * s, cy - 0.5 * s],
      ],
      PALETTE.INK_BLACK,
      Math.max(1.5, 1.8 * s),
    );
    return;
  }

  if (frame === 1) {
    fillStrokePoly(
      ctx,
      [
        [cx - 6 * s, cy - 1 * s],
        [cx + 6 * s, cy - 1 * s],
        [cx + 5 * s, cy + 4 * s],
        [cx - 5 * s, cy + 4 * s],
      ],
      PALETTE.INK_BLACK,
      PALETTE.SKIN_SHADOW,
      1,
    );
    ctx.fillStyle = PALETTE.PURE_WHITE;
    ctx.fillRect(
      Math.round(cx - 4 * s),
      Math.round(cy - 0.5 * s),
      Math.round(8 * s),
      Math.round(1.6 * s),
    );
    return;
  }

  fillStrokePoly(
    ctx,
    [
      [cx - 7.5 * s, cy - 1.5 * s],
      [cx + 7.5 * s, cy - 1.5 * s],
      [cx + 6 * s, cy + 7.5 * s],
      [cx - 6 * s, cy + 7.5 * s],
    ],
    PALETTE.INK_BLACK,
    PALETTE.SKIN_SHADOW,
    1.2,
  );
  ctx.fillStyle = PALETTE.PURE_WHITE;
  ctx.fillRect(
    Math.round(cx - 5.5 * s),
    Math.round(cy - 1 * s),
    Math.round(11 * s),
    Math.round(2 * s),
  );
  ctx.fillStyle = PALETTE.HERO_CRIMSON;
  ctx.fillRect(
    Math.round(cx - 4 * s),
    Math.round(cy + 4 * s),
    Math.round(8 * s),
    Math.round(2.5 * s),
  );
}

function drawSuriyaSplash(
  magentaPat: CanvasPattern | null,
  cyanPat: CanvasPattern | null,
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(SPLASH_W, SPLASH_H);
  if (!ctx) return canvas;

  ctx.fillStyle = PALETTE.DARK_PURPLE;
  ctx.fillRect(0, 0, SPLASH_W, SPLASH_H);

  // Starburst background
  drawStarburst(
    ctx,
    176,
    136,
    400,
    24,
    [
      PALETTE.HOT_MAGENTA,
      PALETTE.DEEP_PURPLE,
      PALETTE.ACID_YELLOW,
      PALETTE.ELECTRIC_CYAN,
      PALETTE.SYNTH_PURPLE,
    ],
    0.15,
    magentaPat,
  );

  // Halftone overlay wash in upper-right behind title
  if (cyanPat) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = cyanPat;
    ctx.fillRect(250, 0, 230, 270);
    ctx.restore();
  }

  // Background vertical dark blinds behind face
  const backBlinds = [28, 82, 238, 286];
  ctx.fillStyle = PALETTE.ASPHALT_DARK;
  for (const bx of backBlinds) {
    ctx.fillRect(bx, 0, 14, SPLASH_H);
    ctx.fillStyle = PALETTE.INK_BLACK;
    ctx.fillRect(bx + 10, 0, 4, SPLASH_H);
    ctx.fillStyle = PALETTE.ASPHALT_DARK;
  }

  // Suriya close-up bust + neck + cyan contour aura
  const headSilhouette: Point[] = [
    [104, 270],
    [110, 212],
    [136, 198],
    [130, 174],
    [122, 140],
    [118, 96],
    [136, 56],
    [172, 42],
    [214, 48],
    [244, 72],
    [252, 110],
    [246, 152],
    [232, 182],
    [214, 198],
    [246, 218],
    [258, 270],
  ];
  fillStrokePoly(
    ctx,
    headSilhouette,
    PALETTE.ELECTRIC_CYAN,
    PALETTE.ELECTRIC_CYAN,
    7,
  );
  fillStrokePoly(ctx, headSilhouette, PALETTE.INK_BLACK, PALETTE.INK_BLACK, 3);

  // Shirt & neck
  fillStrokePoly(
    ctx,
    [
      [112, 270],
      [120, 214],
      [152, 200],
      [212, 200],
      [246, 222],
      [254, 270],
    ],
    PALETTE.NAVY_TEE,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [154, 184],
      [208, 184],
      [204, 224],
      [162, 224],
    ],
    PALETTE.SKIN_SHADOW,
    PALETTE.INK_BLACK,
    2,
  );

  // Face cel base
  fillStrokePoly(
    ctx,
    [
      [134, 74],
      [226, 70],
      [238, 108],
      [232, 158],
      [206, 192],
      [176, 196],
      [148, 178],
      [132, 138],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2.5,
  );

  // Hard comic shadow side (left cheek / brow / jaw)
  fillStrokePoly(
    ctx,
    [
      [134, 88],
      [176, 94],
      [172, 138],
      [160, 182],
      [148, 178],
      [132, 138],
    ],
    PALETTE.SKIN_SHADOW,
  );

  // Highlight plane (forehead, nose, right cheekbone)
  fillStrokePoly(
    ctx,
    [
      [174, 78],
      [220, 82],
      [224, 108],
      [186, 108],
    ],
    PALETTE.SKIN_LIGHT,
  );
  fillStrokePoly(
    ctx,
    [
      [188, 114],
      [200, 114],
      [204, 148],
      [190, 148],
    ],
    PALETTE.SKIN_LIGHT,
  );

  // Wavy dark hair with purple/cyan comic highlights
  fillStrokePoly(
    ctx,
    [
      [122, 112],
      [120, 74],
      [144, 46],
      [188, 40],
      [228, 52],
      [248, 78],
      [248, 114],
      [232, 100],
      [222, 78],
      [196, 86],
      [178, 72],
      [152, 86],
      [136, 104],
    ],
    PALETTE.INK_BLACK,
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [146, 58],
      [178, 50],
      [212, 58],
      [234, 72],
    ],
    PALETTE.ASPHALT_STRIPE,
    3.5,
  );
  strokeOpenPath(
    ctx,
    [
      [154, 66],
      [182, 58],
      [214, 68],
    ],
    PALETTE.ELECTRIC_CYAN_DIM,
    1.5,
  );

  // Fierce brows & peering eyes
  fillStrokePoly(
    ctx,
    [
      [146, 106],
      [180, 114],
      [178, 121],
      [144, 112],
    ],
    PALETTE.INK_BLACK,
  );
  fillStrokePoly(
    ctx,
    [
      [228, 106],
      [194, 114],
      [196, 121],
      [230, 112],
    ],
    PALETTE.INK_BLACK,
  );

  // Left & right eyes
  fillStrokePoly(
    ctx,
    [
      [150, 120],
      [176, 122],
      [174, 129],
      [152, 128],
    ],
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
    2,
  );
  fillStrokePoly(
    ctx,
    [
      [196, 122],
      [224, 120],
      [222, 128],
      [198, 129],
    ],
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
    2,
  );
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(161, 121, 7, 7);
  ctx.fillRect(205, 121, 7, 7);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(163, 122, 3, 3);
  ctx.fillRect(207, 122, 3, 3);

  // Beard & mustache
  fillStrokePoly(
    ctx,
    [
      [144, 150],
      [164, 166],
      [182, 160],
      [204, 160],
      [220, 164],
      [234, 146],
      [232, 168],
      [210, 194],
      [174, 198],
      [148, 180],
    ],
    PALETTE.INK_BLACK,
  );
  fillStrokePoly(
    ctx,
    [
      [170, 154],
      [210, 154],
      [218, 162],
      [196, 160],
      [182, 160],
      [164, 162],
    ],
    PALETTE.INK_BLACK,
  );
  // Set intense mouth line inside beard
  strokeOpenPath(
    ctx,
    [
      [174, 166],
      [192, 168],
      [208, 165],
    ],
    PALETTE.SKIN_MID,
    2,
  );

  // Foreground dark vertical blinds/bars that Suriya peers between
  const frontBlinds = [12, 114, 246];
  for (const bx of frontBlinds) {
    ctx.fillStyle = PALETTE.INK_BLACK;
    ctx.fillRect(bx, 0, 14, SPLASH_H);
    ctx.fillStyle = PALETTE.ELECTRIC_CYAN_DIM;
    ctx.fillRect(bx + 13, 0, 1, SPLASH_H);
  }

  // Raised right arm wearing square retro grey digital wristwatch (peering past bars)
  const armPoly: Point[] = [
    [54, 270],
    [82, 178],
    [94, 134],
    [118, 126],
    [136, 138],
    [134, 168],
    [126, 200],
    [116, 270],
  ];
  fillStrokePoly(ctx, armPoly, PALETTE.ELECTRIC_CYAN, PALETTE.ELECTRIC_CYAN, 5);
  fillStrokePoly(ctx, armPoly, PALETTE.SKIN_MID, PALETTE.INK_BLACK, 2.5);
  fillStrokePoly(
    ctx,
    [
      [78, 198],
      [104, 184],
      [122, 200],
      [112, 270],
      [62, 270],
    ],
    PALETTE.SKIN_SHADOW,
  );
  // Hand & knuckles braced near blinds
  fillStrokePoly(
    ctx,
    [
      [94, 134],
      [118, 124],
      [138, 136],
      [134, 162],
      [98, 162],
    ],
    PALETTE.SKIN_LIGHT,
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [106, 129],
      [106, 146],
    ],
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [118, 126],
      [118, 146],
    ],
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [129, 131],
      [129, 148],
    ],
    PALETTE.INK_BLACK,
    2,
  );

  // Square retro grey digital wristwatch on raised wrist
  fillStrokePoly(
    ctx,
    [
      [82, 182],
      [128, 186],
      [125, 204],
      [79, 200],
    ],
    PALETTE.ASPHALT_DARK,
    PALETTE.INK_BLACK,
    2,
  );
  fillStrokePoly(
    ctx,
    [
      [84, 168],
      [126, 172],
      [124, 212],
      [82, 208],
    ],
    PALETTE.SILVER_DARK,
    PALETTE.INK_BLACK,
    2,
  );
  ctx.fillStyle = PALETTE.SILVER_LIGHT;
  ctx.fillRect(88, 173, 33, 32);
  ctx.strokeStyle = PALETTE.INK_BLACK;
  ctx.lineWidth = 2;
  ctx.strokeRect(88, 173, 33, 32);
  // Digital LCD face
  ctx.fillStyle = PALETTE.STEALTH_BG;
  ctx.fillRect(92, 179, 25, 16);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(95, 183, 4, 8);
  ctx.fillRect(102, 183, 4, 8);
  ctx.fillStyle = PALETTE.NEON_LIME;
  ctx.fillRect(109, 184, 5, 2);
  ctx.fillRect(109, 188, 5, 2);
  ctx.fillStyle = PALETTE.HERO_CRIMSON;
  ctx.fillRect(94, 198, 6, 3);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(108, 198, 6, 3);

  // Jagged cyan lightning slashes
  drawLightningBolt(
    ctx,
    [
      [252, 18],
      [234, 58],
      [260, 68],
      [226, 126],
    ],
    4,
    1.5,
  );
  drawLightningBolt(
    ctx,
    [
      [56, 26],
      [86, 62],
      [68, 76],
      [98, 118],
    ],
    4,
    1.5,
  );
  drawLightningBolt(
    ctx,
    [
      [254, 190],
      [288, 168],
      [280, 186],
      [320, 166],
    ],
    3.5,
    1.5,
  );

  // Corner halftone wipes
  drawHalftoneCornerWipes(ctx, SPLASH_W, SPLASH_H, 52);

  // Right-side arcade typography matching Ref 04: metallic gold "THE ONE" + giant gold "SURIYA" + boxed "PLAYER | 01"
  drawPixelText(
    ctx,
    "THE ONE",
    294,
    54,
    3,
    PALETTE.PURE_WHITE,
    PALETTE.ACID_YELLOW,
    PALETTE.INK_BLACK,
  );

  const suriyaLetters = ["S", "U", "R", "I", "Y", "A"];
  const letterW = 25;
  const letterH = 56;
  const startX = 276;
  const baseY = 90;
  for (let i = 0; i < suriyaLetters.length; i++) {
    drawVectorBlockLetter(
      ctx,
      suriyaLetters[i],
      startX + i * 30,
      baseY - i * 1.5,
      letterW,
      letterH,
      PALETTE.ACID_YELLOW,
      PALETTE.GOLD_SHADOW,
      4,
      5,
      PALETTE.PURE_WHITE,
    );
  }

  // Dark-boxed white "PLAYER | 01"
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(286, 168, 164, 30);
  ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
  ctx.lineWidth = 2;
  ctx.strokeRect(286, 168, 164, 30);
  drawPixelText(
    ctx,
    "PLAYER | 01",
    300,
    176,
    2,
    PALETTE.PURE_WHITE,
    PALETTE.ELECTRIC_CYAN,
    PALETTE.DARK_PURPLE,
  );

  return canvas;
}

function drawHoop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.72, r, 0, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.SILVER_LIGHT;
  ctx.lineWidth = r * 0.45;
  ctx.stroke();
}

function drawMayaUnlockedSplash(
  magentaPat: CanvasPattern | null,
  cyanPat: CanvasPattern | null,
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(SPLASH_W, SPLASH_H);
  if (!ctx) return canvas;

  ctx.fillStyle = PALETTE.DARK_PURPLE;
  ctx.fillRect(0, 0, SPLASH_W, SPLASH_H);

  // Cyan / neon-lime / magenta / purple sunburst rays
  drawStarburst(
    ctx,
    240,
    144,
    340,
    28,
    [
      PALETTE.ELECTRIC_CYAN,
      PALETTE.SYNTH_PURPLE,
      PALETTE.HOT_MAGENTA,
      PALETTE.NEON_LIME,
      PALETTE.DEEP_PURPLE,
    ],
    0.08,
    cyanPat,
  );

  // Ben-Day halftone triangles + white dust flecks
  drawHalftoneTriangles(
    ctx,
    SPLASH_W,
    SPLASH_H,
    [cyanPat, magentaPat],
    [PALETTE.ELECTRIC_CYAN, PALETTE.HOT_MAGENTA, PALETTE.NEON_LIME],
    4040,
    14,
  );
  drawDustFlecks(ctx, SPLASH_W, SPLASH_H, 9091, 95);

  // Giant slanted dark halftone "MAYA" letters across background
  ctx.save();
  ctx.transform(1, -0.1, -0.18, 1, 34, 18);
  const mayaChars = ["M", "A", "Y", "A"];
  for (let i = 0; i < mayaChars.length; i++) {
    drawVectorBlockLetter(
      ctx,
      mayaChars[i],
      28 + i * 112,
      46,
      96,
      154,
      magentaPat ?? PALETTE.INK_BLACK,
      PALETTE.ELECTRIC_CYAN,
      6,
      6,
      PALETTE.INK_BLACK,
    );
  }
  ctx.restore();

  // Crisp white "CHARACTER" (left) and "UNLOCKED" (right)
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(14, 120, 128, 24);
  ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 120, 128, 24);
  drawPixelText(
    ctx,
    "CHARACTER",
    24,
    125,
    2,
    PALETTE.PURE_WHITE,
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
  );

  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(344, 120, 118, 24);
  ctx.strokeStyle = PALETTE.NEON_LIME;
  ctx.lineWidth = 2;
  ctx.strokeRect(344, 120, 118, 24);
  drawPixelText(
    ctx,
    "UNLOCKED",
    354,
    125,
    2,
    PALETTE.PURE_WHITE,
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
  );

  // Center cel-shaded Maya portrait with #00F0FF outer contour aura
  const mayaOuter: Point[] = [
    [152, 270],
    [164, 212],
    [194, 192],
    [186, 150],
    [184, 96],
    [200, 56],
    [220, 22],
    [264, 12],
    [294, 38],
    [307, 82],
    [282, 68],
    [240, 44],
    [282, 56],
    [298, 98],
    [294, 154],
    [286, 192],
    [316, 212],
    [328, 270],
  ];
  fillStrokePoly(
    ctx,
    mayaOuter,
    PALETTE.ELECTRIC_CYAN,
    PALETTE.ELECTRIC_CYAN,
    8,
  );
  fillStrokePoly(ctx, mayaOuter, PALETTE.INK_BLACK, PALETTE.INK_BLACK, 3);

  // Maroon crew-neck tee
  fillStrokePoly(
    ctx,
    [
      [156, 270],
      [168, 214],
      [204, 198],
      [276, 198],
      [312, 214],
      [324, 270],
    ],
    PALETTE.MAROON_TEE,
    PALETTE.INK_BLACK,
    2.5,
  );
  // Tee shadow folds
  fillStrokePoly(
    ctx,
    [
      [156, 270],
      [168, 214],
      [204, 198],
      [220, 224],
      [196, 270],
    ],
    PALETTE.MAROON_SHADOW,
  );
  // Crew-neck collar rim & neck
  fillStrokePoly(
    ctx,
    [
      [212, 196],
      [268, 196],
      [260, 226],
      [240, 232],
      [220, 226],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [204, 198],
      [222, 230],
      [240, 236],
      [258, 230],
      [276, 198],
    ],
    PALETTE.INK_BLACK,
    3,
  );

  // Back hair silhouette
  fillStrokePoly(
    ctx,
    [
      [182, 182],
      [182, 92],
      [202, 54],
      [240, 44],
      [280, 56],
      [300, 96],
      [296, 182],
    ],
    PALETTE.INK_BLACK,
  );

  // Ear and hoop earrings
  fillStrokePoly(
    ctx,
    [
      [186, 128],
      [198, 128],
      [198, 152],
      [186, 148],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2,
  );
  drawHoop(ctx, 191, 154, 10);
  drawHoop(ctx, 287, 154, 10);

  // Maya face
  fillStrokePoly(
    ctx,
    [
      [196, 84],
      [284, 84],
      [288, 134],
      [274, 178],
      [240, 196],
      [206, 178],
      [194, 134],
    ],
    PALETTE.SKIN_LIGHT,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [196, 86],
      [220, 86],
      [216, 146],
      [230, 188],
      [206, 178],
      [194, 134],
    ],
    PALETTE.SKIN_MID,
  );

  // Intense determined eyes & brows
  strokeOpenPath(
    ctx,
    [
      [206, 114],
      [228, 120],
    ],
    PALETTE.INK_BLACK,
    3.5,
  );
  strokeOpenPath(
    ctx,
    [
      [274, 114],
      [252, 120],
    ],
    PALETTE.INK_BLACK,
    3.5,
  );

  fillStrokePoly(
    ctx,
    [
      [206, 124],
      [230, 126],
      [228, 135],
      [208, 134],
    ],
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
    2,
  );
  fillStrokePoly(
    ctx,
    [
      [250, 126],
      [274, 124],
      [272, 134],
      [252, 135],
    ],
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
    2,
  );
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(216, 125, 8, 9);
  ctx.fillRect(256, 125, 8, 9);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(218, 127, 3, 3);
  ctx.fillRect(258, 127, 3, 3);

  // Nose & determined lips
  strokeOpenPath(
    ctx,
    [
      [240, 128],
      [238, 150],
      [244, 152],
    ],
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [226, 168],
      [240, 171],
      [254, 168],
    ],
    PALETTE.INK_BLACK,
    2.5,
  );

  // Front hair bangs + stray dark hair strand falling diagonally across nose/eye
  fillStrokePoly(
    ctx,
    [
      [186, 108],
      [194, 66],
      [240, 50],
      [286, 66],
      [294, 112],
      [276, 86],
      [248, 88],
      [226, 76],
      [202, 92],
    ],
    PALETTE.INK_BLACK,
  );
  strokeOpenPath(
    ctx,
    [
      [212, 62],
      [242, 56],
      [272, 66],
    ],
    "#69412D",
    3,
  );
  // Stray diagonal hair strand across eye/nose bridge
  fillStrokePoly(
    ctx,
    [
      [244, 72],
      [252, 74],
      [226, 156],
      [220, 154],
    ],
    PALETTE.INK_BLACK,
  );

  return canvas;
}

function drawCarRoofInba(
  magentaPat: CanvasPattern | null,
  cyanPat: CanvasPattern | null,
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(SPLASH_W, SPLASH_H);
  if (!ctx) return canvas;

  ctx.fillStyle = PALETTE.DARK_PURPLE;
  ctx.fillRect(0, 0, SPLASH_W, SPLASH_H);

  drawStarburst(
    ctx,
    240,
    180,
    360,
    22,
    [
      PALETTE.ASPHALT_DARK,
      PALETTE.DEEP_PURPLE,
      PALETTE.SYNTH_PURPLE,
      PALETTE.INK_BLACK,
    ],
    0.2,
    magentaPat,
  );

  if (cyanPat) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = cyanPat;
    ctx.fillRect(0, 0, SPLASH_W, 130);
    ctx.restore();
  }

  // High-speed diagonal streaks
  for (let i = 0; i < 12; i++) {
    const y = 18 + i * 18;
    strokeOpenPath(
      ctx,
      [
        [0, y + 36],
        [SPLASH_W, y - 24],
      ],
      i % 3 === 0 ? PALETTE.ELECTRIC_CYAN : PALETTE.HOT_MAGENTA,
      i % 3 === 0 ? 2 : 1,
    );
  }

  // Car roof surface at bottom
  fillStrokePoly(
    ctx,
    [
      [0, 210],
      [110, 186],
      [370, 186],
      [480, 210],
      [480, 270],
      [0, 270],
    ],
    PALETTE.ASPHALT_STRIPE,
    PALETTE.INK_BLACK,
    3,
  );
  fillStrokePoly(
    ctx,
    [
      [118, 192],
      [362, 192],
      [430, 224],
      [50, 224],
    ],
    PALETTE.SILVER_DARK,
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [80, 208],
      [400, 208],
    ],
    PALETTE.ELECTRIC_CYAN,
    2,
  );

  // Inba crouched low atop car roof with #00F0FF contour aura
  const inbaAura: Point[] = [
    [130, 226],
    [146, 152],
    [174, 114],
    [206, 60],
    [244, 50],
    [276, 68],
    [282, 108],
    [320, 134],
    [344, 198],
    [322, 226],
  ];
  fillStrokePoly(
    ctx,
    inbaAura,
    PALETTE.ELECTRIC_CYAN,
    PALETTE.ELECTRIC_CYAN,
    6,
  );
  fillStrokePoly(ctx, inbaAura, PALETTE.INK_BLACK, PALETTE.INK_BLACK, 3);

  // Crouched legs (khaki shorts) & torso (navy tee)
  fillStrokePoly(
    ctx,
    [
      [136, 222],
      [158, 166],
      [206, 174],
      [196, 222],
    ],
    PALETTE.KHAKI_SHADOW,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [266, 168],
      [322, 158],
      [340, 216],
      [294, 218],
    ],
    PALETTE.KHAKI_SHORTS,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [168, 174],
      [190, 116],
      [272, 116],
      [304, 164],
      [266, 184],
      [204, 184],
    ],
    PALETTE.NAVY_TEE,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [196, 120],
      [226, 120],
      [212, 176],
      [178, 174],
    ],
    PALETTE.NAVY_TEE_SPECKLE,
  );

  // Inba head scanning forward
  fillStrokePoly(
    ctx,
    [
      [204, 72],
      [268, 70],
      [274, 112],
      [246, 132],
      [212, 126],
      [200, 100],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [196, 94],
      [200, 60],
      [238, 46],
      [276, 60],
      [280, 90],
      [256, 76],
      [220, 78],
    ],
    PALETTE.INK_BLACK,
  );
  // Fierce scanning eyes
  strokeOpenPath(
    ctx,
    [
      [214, 92],
      [234, 96],
    ],
    PALETTE.INK_BLACK,
    3,
  );
  strokeOpenPath(
    ctx,
    [
      [264, 92],
      [244, 96],
    ],
    PALETTE.INK_BLACK,
    3,
  );
  ctx.fillStyle = PALETTE.PURE_WHITE;
  ctx.fillRect(218, 98, 14, 5);
  ctx.fillRect(246, 98, 14, 5);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(223, 98, 5, 5);
  ctx.fillRect(251, 98, 5, 5);

  // Cyan lightning bolts Inba is scanning through
  drawLightningBolt(
    ctx,
    [
      [42, 18],
      [118, 86],
      [96, 102],
      [164, 166],
    ],
    5,
    2,
  );
  drawLightningBolt(
    ctx,
    [
      [432, 22],
      [356, 84],
      [380, 100],
      [314, 168],
    ],
    5,
    2,
  );
  drawLightningBolt(
    ctx,
    [
      [238, 12],
      [226, 46],
      [248, 54],
      [236, 78],
    ],
    3.5,
    1.5,
  );

  drawHalftoneCornerWipes(ctx, SPLASH_W, SPLASH_H, 46);
  return canvas;
}

function drawISeeYouGesture(
  magentaPat: CanvasPattern | null,
  cyanPat: CanvasPattern | null,
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(SPLASH_W, SPLASH_H);
  if (!ctx) return canvas;

  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(0, 0, SPLASH_W, SPLASH_H);

  // Converging radial burst centered on eyes & snapped two-finger gesture
  drawStarburst(
    ctx,
    240,
    132,
    360,
    32,
    [
      PALETTE.DARK_PURPLE,
      PALETTE.SYNTH_PURPLE,
      PALETTE.INK_BLACK,
      PALETTE.HOT_MAGENTA,
    ],
    0.04,
    magentaPat,
  );
  if (cyanPat) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = cyanPat;
    ctx.fillRect(0, 0, SPLASH_W, SPLASH_H);
    ctx.restore();
  }

  // Converging cyan impact speed lines
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const inner = 54 + (i % 3) * 14;
    const outer = 300;
    strokeOpenPath(
      ctx,
      [
        [240 + Math.cos(angle) * inner, 132 + Math.sin(angle) * inner],
        [240 + Math.cos(angle) * outer, 132 + Math.sin(angle) * outer],
      ],
      i % 2 === 0 ? PALETTE.ELECTRIC_CYAN : PALETTE.PURE_WHITE,
      i % 2 === 0 ? 2.5 : 1.2,
    );
  }

  // Intense close-up eyes framing the top behind gesture
  fillStrokePoly(
    ctx,
    [
      [112, 34],
      [368, 34],
      [352, 118],
      [128, 118],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    3,
  );
  strokeOpenPath(
    ctx,
    [
      [138, 56],
      [218, 68],
    ],
    PALETTE.INK_BLACK,
    5,
  );
  strokeOpenPath(
    ctx,
    [
      [342, 56],
      [262, 68],
    ],
    PALETTE.INK_BLACK,
    5,
  );
  fillStrokePoly(
    ctx,
    [
      [148, 72],
      [212, 76],
      [208, 96],
      [152, 94],
    ],
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [268, 76],
      [332, 72],
      [328, 94],
      [272, 96],
    ],
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
    2.5,
  );
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(174, 74, 16, 20);
  ctx.fillRect(290, 74, 16, 20);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(178, 78, 7, 7);
  ctx.fillRect(294, 78, 7, 7);

  // Foreground foreshortened two-finger "I see you" hand snapped forward from eyes
  const handAura: Point[] = [
    [136, 270],
    [156, 176],
    [172, 108],
    [206, 104],
    [224, 152],
    [244, 146],
    [260, 100],
    [296, 104],
    [306, 172],
    [336, 206],
    [328, 270],
  ];
  fillStrokePoly(
    ctx,
    handAura,
    PALETTE.ELECTRIC_CYAN,
    PALETTE.ELECTRIC_CYAN,
    7,
  );
  fillStrokePoly(ctx, handAura, PALETTE.INK_BLACK, PALETTE.INK_BLACK, 3);

  // Palm & forearm
  fillStrokePoly(
    ctx,
    [
      [144, 270],
      [164, 178],
      [304, 174],
      [326, 270],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2.5,
  );

  // Index & middle fingers snapped forward (V / eye-point silhouette)
  fillStrokePoly(
    ctx,
    [
      [168, 178],
      [176, 110],
      [206, 108],
      [220, 176],
    ],
    PALETTE.SKIN_LIGHT,
    PALETTE.INK_BLACK,
    2.5,
  );
  fillStrokePoly(
    ctx,
    [
      [246, 176],
      [262, 104],
      [294, 108],
      [302, 178],
    ],
    PALETTE.SKIN_LIGHT,
    PALETTE.INK_BLACK,
    2.5,
  );
  // Curled ring/pinky knuckles & thumb tucked
  fillStrokePoly(
    ctx,
    [
      [220, 174],
      [252, 174],
      [254, 214],
      [218, 214],
    ],
    PALETTE.SKIN_SHADOW,
    PALETTE.INK_BLACK,
    2,
  );
  fillStrokePoly(
    ctx,
    [
      [284, 190],
      [328, 198],
      [324, 232],
      [276, 224],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2.5,
  );

  // Cyan snap streaks from eyes to fingertips
  drawLightningBolt(
    ctx,
    [
      [182, 92],
      [186, 116],
      [194, 134],
    ],
    3.5,
    1.5,
  );
  drawLightningBolt(
    ctx,
    [
      [296, 92],
      [284, 116],
      [278, 134],
    ],
    3.5,
    1.5,
  );

  drawHalftoneCornerWipes(ctx, SPLASH_W, SPLASH_H, 42);
  return canvas;
}

function drawLoungingMayaCameo(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(CAMEO_W, CAMEO_H);
  if (!ctx) return canvas;

  // Transparent background; draw #00F0FF outer outline around reclining silhouette
  const outerContour: Point[] = [
    [16, 86],
    [14, 52],
    [28, 24],
    [54, 14],
    [76, 24],
    [82, 42],
    [122, 46],
    [164, 54],
    [188, 64],
    [190, 88],
    [156, 94],
    [102, 92],
    [32, 94],
  ];
  fillStrokePoly(
    ctx,
    outerContour,
    PALETTE.ELECTRIC_CYAN,
    PALETTE.ELECTRIC_CYAN,
    5,
  );
  fillStrokePoly(ctx, outerContour, PALETTE.INK_BLACK, PALETTE.INK_BLACK, 2);

  // Cargo joggers with a flap pocket and gathered cuff
  fillStrokePoly(
    ctx,
    [
      [88, 52],
      [166, 56],
      [168, 86],
      [88, 88],
    ],
    PALETTE.OLIVE_CARGO,
    PALETTE.INK_BLACK,
    2,
  );
  ctx.fillStyle = PALETTE.OLIVE_SHADOW;
  ctx.fillRect(105, 62, 21, 17);
  ctx.fillRect(157, 57, 7, 28);
  ctx.fillStyle = PALETTE.OLIVE_CARGO;
  ctx.fillRect(107, 67, 17, 10);

  // White sneakers
  fillStrokePoly(
    ctx,
    [
      [164, 54],
      [186, 62],
      [188, 84],
      [164, 84],
    ],
    PALETTE.PURE_WHITE,
    PALETTE.INK_BLACK,
    2,
  );
  ctx.fillStyle = PALETTE.CORAL_TRIM;
  ctx.fillRect(167, 64, 12, 10);
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(182, 62, 4, 22);

  // Cropped tee and exposed waist
  ctx.fillStyle = PALETTE.SKIN_MID;
  ctx.fillRect(84, 51, 12, 35);
  fillStrokePoly(
    ctx,
    [
      [42, 46],
      [86, 48],
      [86, 86],
      [34, 86],
    ],
    PALETTE.MAROON_TEE,
    PALETTE.INK_BLACK,
    2,
  );
  fillStrokePoly(
    ctx,
    [
      [42, 68],
      [85, 70],
      [85, 86],
      [34, 86],
    ],
    PALETTE.MAROON_SHADOW,
  );

  // Propped leaning arm resting horizontally on surface
  fillStrokePoly(
    ctx,
    [
      [18, 64],
      [44, 58],
      [56, 86],
      [18, 86],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2,
  );

  // Head & hair with signature stray strand
  fillStrokePoly(
    ctx,
    [
      [32, 48],
      [30, 26],
      [23, 12],
      [44, 6],
      [50, 14],
      [72, 22],
      [74, 48],
    ],
    PALETTE.INK_BLACK,
  );
  fillStrokePoly(
    ctx,
    [
      [40, 24],
      [68, 24],
      [70, 48],
      [54, 54],
      [40, 46],
    ],
    PALETTE.SKIN_LIGHT,
    PALETTE.INK_BLACK,
    2,
  );
  drawHoop(ctx, 37, 43, 4);
  // Eyes & confident smirk
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(46, 33, 6, 3);
  ctx.fillRect(58, 33, 6, 3);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(48, 34, 2, 2);
  ctx.fillRect(60, 34, 2, 2);
  strokeOpenPath(
    ctx,
    [
      [48, 44],
      [58, 45],
    ],
    PALETTE.INK_BLACK,
    1.5,
  );
  // Stray diagonal strand
  strokeOpenPath(
    ctx,
    [
      [56, 20],
      [50, 40],
    ],
    PALETTE.INK_BLACK,
    2,
  );

  return canvas;
}

function bakeCommsFrames(
  drawSubject: (ctx: CanvasRenderingContext2D, frame: TalkFrame) => void,
): [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] {
  const frames: TalkFrame[] = [0, 1, 2];
  const canvases = frames.map((frame) => {
    const { canvas, ctx } = makeCanvas(COMMS_SIZE, COMMS_SIZE);
    if (!ctx) return canvas;

    // Inked comic frame + #00F0FF rim accent
    ctx.fillStyle = PALETTE.DARK_PURPLE;
    ctx.fillRect(0, 0, COMMS_SIZE, COMMS_SIZE);
    ctx.fillStyle = PALETTE.ASPHALT_DARK;
    ctx.fillRect(4, 4, COMMS_SIZE - 8, COMMS_SIZE - 8);

    drawSubject(ctx, frame);

    // Outer #0D0A14 comic border + #00F0FF corner rim accent
    ctx.strokeStyle = PALETTE.INK_BLACK;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, COMMS_SIZE - 4, COMMS_SIZE - 4);
    ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(4, 4, COMMS_SIZE - 8, COMMS_SIZE - 8);

    return canvas;
  });

  return [canvases[0], canvases[1], canvases[2]];
}

function drawCommsMayaSubject(
  ctx: CanvasRenderingContext2D,
  frame: TalkFrame,
): void {
  const jawDrop = frame === 0 ? 0 : frame === 1 ? 2 : 4;

  // Cyan rim behind bust
  fillStrokePoly(
    ctx,
    [
      [10, 70],
      [16, 48],
      [20, 18],
      [36, 10],
      [52, 18],
      [56, 48],
      [62, 70],
    ],
    PALETTE.ELECTRIC_CYAN,
    PALETTE.ELECTRIC_CYAN,
    3,
  );

  // Maroon tee collar
  fillStrokePoly(
    ctx,
    [
      [10, 70],
      [18, 52],
      [54, 52],
      [62, 70],
    ],
    PALETTE.MAROON_TEE,
    PALETTE.INK_BLACK,
    2,
  );

  // Hair back
  fillStrokePoly(
    ctx,
    [
      [18, 52],
      [18, 22],
      [36, 10],
      [44, 5],
      [55, 9],
      [59, 26],
      [54, 22],
      [54, 52],
    ],
    PALETTE.INK_BLACK,
  );

  // Ear and hoop earrings
  ctx.fillStyle = PALETTE.SKIN_MID;
  ctx.fillRect(17, 32, 5, 8);
  drawHoop(ctx, 19, 42, 4);
  drawHoop(ctx, 53, 42, 4);

  // Face with dynamic jaw drop
  fillStrokePoly(
    ctx,
    [
      [22, 20],
      [50, 20],
      [51, 38],
      [44, 50 + jawDrop],
      [36, 53 + jawDrop],
      [28, 50 + jawDrop],
      [21, 38],
    ],
    PALETTE.SKIN_LIGHT,
    PALETTE.INK_BLACK,
    2,
  );
  fillStrokePoly(
    ctx,
    [
      [22, 20],
      [29, 20],
      [28, 48 + jawDrop],
      [21, 38],
    ],
    PALETTE.SKIN_MID,
  );

  // Eyes & brows
  const browLift = frame === 2 ? -1 : 0;
  strokeOpenPath(
    ctx,
    [
      [25, 29 + browLift],
      [33, 31 + browLift],
    ],
    PALETTE.INK_BLACK,
    2,
  );
  strokeOpenPath(
    ctx,
    [
      [47, 29 + browLift],
      [39, 31 + browLift],
    ],
    PALETTE.INK_BLACK,
    2,
  );
  ctx.fillStyle = PALETTE.PURE_WHITE;
  ctx.fillRect(25, 32, 8, 4);
  ctx.fillRect(39, 32, 8, 4);
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(28, 32, 4, 4);
  ctx.fillRect(42, 32, 4, 4);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(29, 33, 2, 2);
  ctx.fillRect(43, 33, 2, 2);

  // Front bangs & diagonal stray strand
  fillStrokePoly(
    ctx,
    [
      [20, 26],
      [24, 14],
      [36, 11],
      [48, 14],
      [52, 26],
      [40, 20],
      [28, 22],
    ],
    PALETTE.INK_BLACK,
  );
  strokeOpenPath(
    ctx,
    [
      [38, 18],
      [31, 41],
    ],
    PALETTE.INK_BLACK,
    2,
  );

  drawMouthByFrame(ctx, 36, 44, frame, 0.85);
}

function drawCommsInbaSubject(
  ctx: CanvasRenderingContext2D,
  frame: TalkFrame,
): void {
  const jawDrop = frame === 0 ? 0 : frame === 1 ? 2 : 4;

  // Cyan rim behind bust
  fillStrokePoly(
    ctx,
    [
      [10, 70],
      [16, 48],
      [20, 16],
      [36, 8],
      [52, 16],
      [56, 48],
      [62, 70],
    ],
    PALETTE.ELECTRIC_CYAN,
    PALETTE.ELECTRIC_CYAN,
    3,
  );

  // Navy tee collar
  fillStrokePoly(
    ctx,
    [
      [10, 70],
      [18, 52],
      [54, 52],
      [62, 70],
    ],
    PALETTE.NAVY_TEE,
    PALETTE.INK_BLACK,
    2,
  );
  ctx.fillStyle = PALETTE.NAVY_TEE_SPECKLE;
  ctx.fillRect(22, 58, 10, 6);

  // Face with dynamic jaw drop
  fillStrokePoly(
    ctx,
    [
      [21, 20],
      [51, 20],
      [52, 38],
      [44, 51 + jawDrop],
      [36, 54 + jawDrop],
      [28, 51 + jawDrop],
      [20, 38],
    ],
    PALETTE.SKIN_MID,
    PALETTE.INK_BLACK,
    2,
  );
  fillStrokePoly(
    ctx,
    [
      [21, 20],
      [29, 20],
      [28, 48 + jawDrop],
      [20, 38],
    ],
    PALETTE.SKIN_SHADOW,
  );

  // Light stubble/beard shadow around lower jaw with clean skin patch for mouth readability
  fillStrokePoly(
    ctx,
    [
      [22, 39],
      [28, 43],
      [44, 43],
      [50, 39],
      [45, 51 + jawDrop],
      [36, 54 + jawDrop],
      [27, 51 + jawDrop],
    ],
    PALETTE.ASPHALT_DARK,
  );
  fillStrokePoly(
    ctx,
    [
      [29, 42],
      [43, 42],
      [42, 47 + Math.min(2, jawDrop)],
      [30, 47 + Math.min(2, jawDrop)],
    ],
    PALETTE.SKIN_MID,
  );

  // Windswept hair
  fillStrokePoly(
    ctx,
    [
      [18, 28],
      [19, 13],
      [36, 8],
      [53, 14],
      [54, 28],
      [42, 20],
      [28, 22],
    ],
    PALETTE.INK_BLACK,
  );
  strokeOpenPath(
    ctx,
    [
      [24, 15],
      [38, 12],
      [48, 17],
    ],
    PALETTE.ASPHALT_STRIPE,
    2,
  );

  // Fierce brows & eyes
  const browLift = frame === 2 ? -1 : 0;
  strokeOpenPath(
    ctx,
    [
      [24, 28 + browLift],
      [34, 31 + browLift],
    ],
    PALETTE.INK_BLACK,
    2.5,
  );
  strokeOpenPath(
    ctx,
    [
      [48, 28 + browLift],
      [38, 31 + browLift],
    ],
    PALETTE.INK_BLACK,
    2.5,
  );
  ctx.fillStyle = PALETTE.PURE_WHITE;
  ctx.fillRect(25, 32, 8, 4);
  ctx.fillRect(39, 32, 8, 4);
  ctx.fillStyle = PALETTE.INK_BLACK;
  ctx.fillRect(28, 32, 4, 4);
  ctx.fillRect(42, 32, 4, 4);
  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.fillRect(29, 33, 2, 2);
  ctx.fillRect(43, 33, 2, 2);

  drawMouthByFrame(ctx, 36, 44, frame, 0.85);
}

function drawCrtScanlines(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(SPLASH_W, SPLASH_H);
  if (!ctx) return canvas;

  // Horizontal dark scanlines at 18% alpha every 2px using PALETTE.INK_BLACK RGB (13, 10, 20)
  ctx.fillStyle = inkRgba(0.18);
  for (let y = 0; y < SPLASH_H; y += 2) {
    ctx.fillRect(0, y, SPLASH_W, 1);
  }

  // Subtle corner phosphor vignette
  const vignette = ctx.createRadialGradient(
    SPLASH_W * 0.5,
    SPLASH_H * 0.5,
    SPLASH_H * 0.42,
    SPLASH_W * 0.5,
    SPLASH_H * 0.5,
    SPLASH_W * 0.64,
  );
  vignette.addColorStop(0, inkRgba(0));
  vignette.addColorStop(0.72, inkRgba(0.08));
  vignette.addColorStop(1, inkRgba(0.42));
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, SPLASH_W, SPLASH_H);

  // Subtle inner CRT bezel rim
  ctx.strokeStyle = cyanRgba(0.08);
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, SPLASH_W - 2, SPLASH_H - 2);

  return canvas;
}

export function bakeComicAtlas(
  refCtx?: CanvasRenderingContext2D | null,
): ComicAtlas {
  const suriyaSetup = makeCanvas(1, 1);
  const patternCtx = refCtx ?? suriyaSetup.ctx;

  const benDayMagenta = createPatternFromTile(
    patternCtx,
    PALETTE.HOT_MAGENTA,
    null,
    8,
    2,
  );
  const benDayCyan = createPatternFromTile(
    patternCtx,
    PALETTE.ELECTRIC_CYAN,
    null,
    8,
    2,
  );

  const suriyaSplash = drawSuriyaSplash(benDayMagenta, benDayCyan);
  const mayaUnlockedSplash = drawMayaUnlockedSplash(benDayMagenta, benDayCyan);
  const carRoofInba = drawCarRoofInba(benDayMagenta, benDayCyan);
  const iSeeYouGesture = drawISeeYouGesture(benDayMagenta, benDayCyan);
  const loungingMayaCameo = drawLoungingMayaCameo();
  const commsMaya = bakeCommsFrames(drawCommsMayaSubject);
  const commsInba = bakeCommsFrames(drawCommsInbaSubject);
  const crtScanlines = drawCrtScanlines();

  return {
    suriyaSplash,
    mayaUnlockedSplash,
    carRoofInba,
    iSeeYouGesture,
    loungingMayaCameo,
    commsMaya,
    commsInba,
    crtScanlines,
    benDayMagenta,
    benDayCyan,
  };
}
