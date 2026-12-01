import { PALETTE } from "./Palette";

export interface CharacterSpriteSet {
  turntable: HTMLCanvasElement[]; // 8 angles (0..7, index 0 = Ref 03 rear guard pose) 32x48 each
  rearRun: HTMLCanvasElement[]; // 6 frames 32x48 (standard)
  rearRunRim: HTMLCanvasElement[]; // 6 frames 32x48 (#00F0FF contour rim glow)
  vaultPose: HTMLCanvasElement; // 32x48
  slidePose: HTMLCanvasElement; // 32x48
  combat2D: HTMLCanvasElement[]; // 6 frames 32x48 (jab, cross, elbow, knee, uppercut, flying kick)
  combat2DWhite: HTMLCanvasElement[]; // same 6 frames with 2px PURE_WHITE sticker outline
}

export interface VillainSpriteSet {
  rearRun: HTMLCanvasElement[]; // 6 frames 32x48
  tauntToss: HTMLCanvasElement[]; // 2 frames 32x48 with magenta/crimson telegraph glow
  combat2D: HTMLCanvasElement[]; // 4 frames 32x48 (block, recoil, counter-push, knockout launch)
}

export interface CollectibleAndHazardSprites {
  bitcoinFrames: HTMLCanvasElement[]; // 6 Y-axis rotation frames 24x24 with crisp 'B'/Bitcoin vertical bars + specular glint
  angryEmojiBob: HTMLCanvasElement[]; // 4 frames 32x28 (angry orange emoji + overlapping white thumbs-down hand, sine bob)
  angryEmojiShatter: HTMLCanvasElement[]; // 4 frames 32x28 pixel burst shatter
  autoRickshaw: HTMLCanvasElement; // 48x36 black/yellow/red auto-rickshaw
  spiceSacks: HTMLCanvasElement; // 28x24 woven burlap spice sacks
  pedestrianFrames: HTMLCanvasElement[]; // 2 frames 24x44 South Indian street bystander
  trophyCup: HTMLCanvasElement; // 32x44 pixel trophy cup (supports white/gold look)
}

export interface HudSpriteIcons {
  heartFull: HTMLCanvasElement; // 16x14 crimson
  heartHalf: HTMLCanvasElement; // 16x14 left crimson / right white (Ref 01)
  heartEmpty: HTMLCanvasElement; // 16x14 white
  heartCyan: HTMLCanvasElement; // 16x14 #00F0FF (Ref 01)
  dpadArrows: Record<
    "UP" | "DOWN" | "LEFT" | "RIGHT",
    { normal: HTMLCanvasElement; active: HTMLCanvasElement }
  >; // 20x20 cyan D-pad arrows
  silverButtonO: HTMLCanvasElement; // 22x22
  silverButtonSquare: HTMLCanvasElement; // 22x22
  redDiamondPair: HTMLCanvasElement; // 28x28 (2x2 red-magenta diamond chevrons)
  houseIcon: HTMLCanvasElement; // 24x24 yellow pixel house with red roof
  lightningBolt: HTMLCanvasElement; // 20x26 golden lightning bolt
  controllerIcon: HTMLCanvasElement; // 28x18 white pixel gamepad
  coinDigitZero: HTMLCanvasElement; // 14x16 gold coin replacing 4th zero in 100000!
}

type CharacterId = "INBARAJ" | "MAYA";
type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface CharacterPalette {
  id: CharacterId;
  hair: string;
  hairHighlight: string;
  hairTie: string;
  beard: string;
  skin: string;
  skinLight: string;
  skinShadow: string;
  top: string;
  topShadow: string;
  topAccent: string;
  bottom: string;
  bottomShadow: string;
  bottomStripe: string | null;
  shoe: string;
  shoeShade: string;
  shoeSole: string;
  isSpeckledTee: boolean;
  isCargoShorts: boolean;
  isFlipFlops: boolean;
  hasPonytail: boolean;
  hasBeard: boolean;
}

const CHAR_PALETTES: Record<CharacterId, CharacterPalette> = {
  INBARAJ: {
    id: "INBARAJ",
    hair: "#1A1426",
    hairHighlight: "#32264A",
    hairTie: "#1A1426",
    beard: "#191324",
    skin: PALETTE.SKIN_MID,
    skinLight: PALETTE.SKIN_LIGHT,
    skinShadow: PALETTE.SKIN_SHADOW,
    top: PALETTE.NAVY_TEE,
    topShadow: "#1D3559",
    topAccent: PALETTE.NAVY_TEE_SPECKLE,
    bottom: PALETTE.KHAKI_SHORTS,
    bottomShadow: PALETTE.KHAKI_SHADOW,
    bottomStripe: null,
    shoe: PALETTE.NAVY_TEE,
    shoeShade: "#1B3152",
    shoeSole: PALETTE.ELECTRIC_CYAN_DIM,
    isSpeckledTee: true,
    isCargoShorts: true,
    isFlipFlops: true,
    hasPonytail: false,
    hasBeard: true,
  },
  MAYA: {
    id: "MAYA",
    hair: "#1A1324",
    hairHighlight: "#36284A",
    hairTie: PALETTE.HERO_CRIMSON,
    beard: "#1A1324",
    skin: PALETTE.SKIN_LIGHT,
    skinLight: "#FAD1B4",
    skinShadow: PALETTE.SKIN_MID,
    top: PALETTE.HERO_CRIMSON,
    topShadow: PALETTE.HERO_CRIMSON_DARK,
    topAccent: "#FF5757",
    bottom: "#1C1B29",
    bottomShadow: "#12111C",
    bottomStripe: PALETTE.PURE_WHITE,
    shoe: PALETTE.PURE_WHITE,
    shoeShade: PALETTE.SILVER_LIGHT,
    shoeSole: PALETTE.SILVER_DARK,
    isSpeckledTee: false,
    isCargoShorts: false,
    isFlipFlops: false,
    hasPonytail: true,
    hasBeard: false,
  },
};

function createPixelCanvas(
  width: number,
  height: number,
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create 2D context for pixel canvas");
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function hexToRgb(hex: string): RGB {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return { r, g, b };
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
): void {
  ctx.fillStyle = color;
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let pyY = y0; pyY <= y1; pyY++) {
    for (let pxX = x0; pxX <= x1; pxX++) {
      const nx = (pxX - cx) / (rx + 0.15);
      const ny = (pyY - cy) / (ry + 0.15);
      if (nx * nx + ny * ny <= 1) {
        ctx.fillRect(pxX, pyY, 1, 1);
      }
    }
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string,
): void {
  const ix0 = Math.round(x0);
  const iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  let cx = ix0;
  let cy = iy0;
  const offset = Math.floor((thickness - 1) / 2);

  ctx.fillStyle = color;
  for (;;) {
    ctx.fillRect(cx - offset, cy - offset, thickness, thickness);
    if (cx === ix1 && cy === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}

function drawMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: readonly string[],
  palette: Record<string, string>,
  offsetX = 0,
  offsetY = 0,
): void {
  for (let y = 0; y < matrix.length; y++) {
    const row = matrix[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "." || ch === " ") continue;
      const color = palette[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(offsetX + x, offsetY + y, 1, 1);
      }
    }
  }
}

function addContourOutline(
  source: HTMLCanvasElement,
  outlineHex: string,
  thickness: 1 | 2,
  mode: "4" | "8" | "round" = "4",
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const srcCtx = source.getContext("2d");
  if (!srcCtx) {
    throw new Error("Could not read source 2D context");
  }
  const srcData = srcCtx.getImageData(0, 0, w, h);
  const { canvas: outCanvas, ctx: outCtx } = createPixelCanvas(w, h);
  const outData = outCtx.createImageData(w, h);
  const srcBuf = srcData.data;
  const dstBuf = outData.data;
  const rgb = hexToRgb(outlineHex);

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || x >= w || y < 0 || y >= h) return false;
    return srcBuf[(y * w + x) * 4 + 3] > 20;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (srcBuf[idx + 3] > 20) {
        dstBuf[idx] = srcBuf[idx];
        dstBuf[idx + 1] = srcBuf[idx + 1];
        dstBuf[idx + 2] = srcBuf[idx + 2];
        dstBuf[idx + 3] = srcBuf[idx + 3];
        continue;
      }

      let hit = false;
      for (let dy = -thickness; dy <= thickness && !hit; dy++) {
        for (let dx = -thickness; dx <= thickness; dx++) {
          if (dx === 0 && dy === 0) continue;
          const manhattan = Math.abs(dx) + Math.abs(dy);
          const distSq = dx * dx + dy * dy;
          if (mode === "4" && manhattan > thickness) continue;
          if (mode === "round" && distSq > thickness * thickness + 1) continue;
          if (isOpaque(x + dx, y + dy)) {
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        dstBuf[idx] = rgb.r;
        dstBuf[idx + 1] = rgb.g;
        dstBuf[idx + 2] = rgb.b;
        dstBuf[idx + 3] = 255;
      }
    }
  }

  outCtx.putImageData(outData, 0, 0);
  return outCanvas;
}

function addRimGlowOutline(source: HTMLCanvasElement): HTMLCanvasElement {
  return addContourOutline(source, PALETTE.ELECTRIC_CYAN, 1, "4");
}

function addStickerOutline(source: HTMLCanvasElement): HTMLCanvasElement {
  return addContourOutline(source, PALETTE.PURE_WHITE, 2, "round");
}

function rotateCanvas90(
  source: HTMLCanvasElement,
  stepsClockwise: 0 | 1 | 2 | 3,
): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(source.width, source.height);
  ctx.save();
  ctx.translate(source.width / 2, source.height / 2);
  ctx.rotate((stepsClockwise * Math.PI) / 2);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  ctx.restore();
  return canvas;
}

// ---------------------------------------------------------------------------
// Character Sprite Baking (32x48)
// ---------------------------------------------------------------------------

function drawGarmentDetails(
  ctx: CanvasRenderingContext2D,
  pal: CharacterPalette,
  tx: number,
  ty: number,
  tw: number,
  th: number,
): void {
  if (pal.isSpeckledTee) {
    for (let y = ty + 1; y < ty + th - 1; y += 2) {
      for (let x = tx + 1; x < tx + tw - 1; x += 2) {
        if ((x * 7 + y * 13) % 5 === 0) {
          px(ctx, x, y, pal.topAccent);
        } else if ((x * 3 + y * 5) % 7 === 0) {
          px(ctx, x, y, pal.topShadow);
        }
      }
    }
  } else {
    // Crew-neck crimson tee subtle fold highlights
    box(ctx, tx + 1, ty + 1, tw - 3, 1, pal.topAccent);
    box(ctx, tx + 1, ty + th - 2, tw - 2, 1, pal.topShadow);
  }
}

function drawCharacterHead(
  ctx: CanvasRenderingContext2D,
  pal: CharacterPalette,
  cx: number,
  topY: number,
  view: "REAR" | "REAR_Q" | "SIDE" | "FRONT_Q" | "FRONT",
  facingSign: 1 | -1,
  ponytailBob = 0,
): void {
  const headW = view === "SIDE" ? 8 : 9;
  const headX = Math.round(cx - headW / 2);

  // Ears on front / rear views
  if (view === "REAR" || view === "FRONT") {
    px(ctx, headX - 1, topY + 5, pal.skinShadow);
    px(ctx, headX - 1, topY + 6, pal.skinShadow);
    px(ctx, headX + headW, topY + 5, pal.skinShadow);
    px(ctx, headX + headW, topY + 6, pal.skinShadow);
  }

  // Base face/skull
  box(ctx, headX, topY + 1, headW, 9, pal.skin);
  box(ctx, headX + 1, topY, headW - 2, 10, pal.skin);
  box(ctx, headX, topY + 8, headW, 2, pal.skinShadow);

  // Hair cap
  if (view === "REAR") {
    box(ctx, headX, topY + 1, headW, 8, pal.hair);
    box(ctx, headX + 1, topY, headW - 2, 9, pal.hair);
    box(ctx, headX + 2, topY + 1, headW - 4, 2, pal.hairHighlight);
    if (!pal.hasPonytail) {
      // Inbaraj curly hair bumps
      px(ctx, headX - 1, topY + 2, pal.hair);
      px(ctx, headX - 1, topY + 4, pal.hair);
      px(ctx, headX + headW, topY + 2, pal.hair);
      px(ctx, headX + headW, topY + 4, pal.hair);
      px(ctx, headX + 2, topY - 1, pal.hair);
      px(ctx, headX + 5, topY - 1, pal.hair);
      px(ctx, headX + 3, topY + 3, pal.hairHighlight);
      px(ctx, headX + 6, topY + 5, pal.hairHighlight);
    } else {
      // Maya high bouncy ponytail in rear view
      box(ctx, cx - 2, topY - 2 + ponytailBob, 4, 2, pal.hairTie);
      box(ctx, cx - 2, topY + ponytailBob, 5, 6, pal.hair);
      box(ctx, cx - 1, topY + 1 + ponytailBob, 3, 5, pal.hairHighlight);
      box(ctx, cx - 2, topY + 6 + ponytailBob, 4, 3, pal.hair);
      px(ctx, cx, topY + 9 + ponytailBob, pal.hair);
    }
  } else if (view === "REAR_Q") {
    box(ctx, headX, topY + 1, headW, 6, pal.hair);
    box(ctx, headX + 1, topY, headW - 2, 5, pal.hair);
    const backSideX = facingSign === 1 ? headX : headX + 2;
    box(ctx, backSideX, topY + 4, headW - 2, 5, pal.hair);
    box(ctx, headX + 2, topY + 1, 3, 2, pal.hairHighlight);
    if (!pal.hasPonytail) {
      px(ctx, headX + (facingSign === 1 ? -1 : headW), topY + 3, pal.hair);
      px(ctx, headX + 3, topY - 1, pal.hair);
      px(ctx, headX + 5, topY - 1, pal.hair);
      if (pal.hasBeard) {
        const jawX = facingSign === 1 ? headX + headW - 2 : headX;
        box(ctx, jawX, topY + 7, 2, 3, pal.beard);
      }
    } else {
      const tailX = facingSign === 1 ? headX - 3 : headX + headW - 1;
      box(ctx, cx - facingSign * 2, topY - 1 + ponytailBob, 2, 2, pal.hairTie);
      box(ctx, tailX, topY + ponytailBob, 4, 6, pal.hair);
      px(
        ctx,
        tailX + (facingSign === 1 ? 0 : 2),
        topY + 6 + ponytailBob,
        pal.hair,
      );
      px(ctx, tailX + 1, topY + 2 + ponytailBob, pal.hairHighlight);
    }
  } else if (view === "SIDE") {
    // Hair top + back of skull
    box(ctx, headX + 1, topY, headW - 2, 4, pal.hair);
    const backX = facingSign === 1 ? headX : headX + headW - 4;
    box(ctx, backX, topY + 1, 4, 8, pal.hair);
    box(ctx, backX + 1, topY + 2, 2, 2, pal.hairHighlight);
    // Eye & nose profile
    const frontX = facingSign === 1 ? headX + headW - 1 : headX;
    px(ctx, frontX + facingSign, topY + 5, pal.skin); // nose
    px(ctx, frontX - facingSign * 1, topY + 4, PALETTE.INK_BLACK); // eye
    px(ctx, frontX - facingSign * 1, topY + 3, pal.hair); // brow
    if (!pal.hasPonytail) {
      px(ctx, headX + 2, topY - 1, pal.hair);
      px(ctx, headX + 5, topY - 1, pal.hair);
      if (pal.hasBeard) {
        const beardX = facingSign === 1 ? headX + 2 : headX;
        box(ctx, beardX, topY + 6, headW - 2, 4, pal.beard);
        px(ctx, frontX, topY + 7, pal.beard);
      }
    } else {
      const tailX = facingSign === 1 ? headX - 4 : headX + headW;
      box(
        ctx,
        backX + (facingSign === 1 ? -1 : 3),
        topY + ponytailBob,
        2,
        2,
        pal.hairTie,
      );
      box(ctx, tailX, topY + 1 + ponytailBob, 4, 5, pal.hair);
      box(
        ctx,
        tailX + (facingSign === 1 ? -1 : 1),
        topY + 5 + ponytailBob,
        3,
        4,
        pal.hair,
      );
      px(ctx, tailX + 1, topY + 2 + ponytailBob, pal.hairHighlight);
    }
  } else if (view === "FRONT_Q") {
    box(ctx, headX + 1, topY, headW - 2, 3, pal.hair);
    box(ctx, headX, topY + 1, headW, 2, pal.hair);
    box(ctx, headX + 2, topY + 1, 3, 1, pal.hairHighlight);
    if (!pal.hasPonytail) {
      px(ctx, headX + 2, topY - 1, pal.hair);
      px(ctx, headX + 5, topY - 1, pal.hair);
    } else {
      const tailX = facingSign === 1 ? headX - 2 : headX + headW - 1;
      box(ctx, tailX, topY + 1 + ponytailBob, 3, 6, pal.hair);
      px(ctx, tailX + 1, topY + ponytailBob, pal.hairTie);
    }
    const eye1 = cx;
    const eye2 = cx + facingSign * 3;
    px(ctx, eye1, topY + 4, PALETTE.INK_BLACK);
    px(ctx, eye2, topY + 4, PALETTE.INK_BLACK);
    px(ctx, eye1, topY + 3, pal.hair);
    px(ctx, eye2, topY + 3, pal.hair);
    if (pal.hasBeard) {
      box(ctx, headX + 1, topY + 7, headW - 2, 3, pal.beard);
      box(ctx, cx - 1 + facingSign, topY + 6, 4, 1, pal.beard);
      px(ctx, cx + facingSign, topY + 7, pal.skinLight);
    } else {
      px(ctx, cx + facingSign, topY + 7, PALETTE.HERO_CRIMSON_DARK);
    }
  } else {
    // FRONT
    box(ctx, headX + 1, topY, headW - 2, 3, pal.hair);
    box(ctx, headX, topY + 1, headW, 2, pal.hair);
    box(ctx, headX + 2, topY + 1, 4, 1, pal.hairHighlight);
    if (!pal.hasPonytail) {
      px(ctx, headX + 2, topY - 1, pal.hair);
      px(ctx, headX + 5, topY - 1, pal.hair);
      px(ctx, headX - 1, topY + 2, pal.hair);
      px(ctx, headX + headW, topY + 2, pal.hair);
    } else {
      box(ctx, cx - 2, topY - 2 + ponytailBob, 4, 2, pal.hair);
      box(ctx, cx - 1, topY - 1 + ponytailBob, 2, 1, pal.hairTie);
    }
    px(ctx, cx - 2, topY + 4, PALETTE.INK_BLACK);
    px(ctx, cx + 2, topY + 4, PALETTE.INK_BLACK);
    px(ctx, cx - 2, topY + 3, pal.hair);
    px(ctx, cx + 2, topY + 3, pal.hair);
    if (pal.hasBeard) {
      box(ctx, headX + 1, topY + 7, headW - 2, 3, pal.beard);
      box(ctx, cx - 2, topY + 6, 5, 1, pal.beard);
      px(ctx, cx, topY + 7, pal.skinLight);
    } else {
      box(ctx, cx - 1, topY + 7, 3, 1, PALETTE.HERO_CRIMSON_DARK);
    }
  }
}

function drawShoe(
  ctx: CanvasRenderingContext2D,
  pal: CharacterPalette,
  x: number,
  y: number,
  w: number,
  dirSign: 1 | -1 | 0,
): void {
  if (pal.isFlipFlops) {
    // Exposed toes / foot + flip-flop strap & sole
    box(ctx, x, y, w, 2, pal.skin);
    box(ctx, x + (dirSign >= 0 ? 1 : 0), y, Math.max(2, w - 1), 1, pal.shoe);
    box(ctx, x, y + 2, w, 1, pal.shoeSole);
  } else {
    // Chunky white sneaker
    box(ctx, x, y, w, 3, pal.shoe);
    if (dirSign !== 0) {
      const toeX = dirSign > 0 ? x + w - 1 : x;
      px(ctx, toeX, y + 1, pal.shoe);
      px(ctx, x + (dirSign > 0 ? 0 : w - 1), y + 1, pal.shoeShade);
    } else {
      box(ctx, x, y + 1, w, 1, pal.shoeShade);
    }
    box(ctx, x, y + 2, w, 1, pal.shoeSole);
  }
}

function drawLegSegment(
  ctx: CanvasRenderingContext2D,
  pal: CharacterPalette,
  x: number,
  y: number,
  w: number,
  isShortsViewSideStripe: boolean,
  shoeDir: 1 | -1 | 0,
): void {
  if (pal.isCargoShorts) {
    // Shorts upper thigh
    box(ctx, x, y, w, 7, pal.bottom);
    box(ctx, x, y + 5, w, 2, pal.bottomShadow);
    // Cargo pocket flap
    box(ctx, x + 1, y + 2, Math.max(2, w - 2), 3, pal.bottomShadow);
    px(ctx, x + 1, y + 2, pal.bottom);
    // Exposed lower calf
    box(ctx, x + 1, y + 7, Math.max(2, w - 1), 5, pal.skin);
    px(ctx, x + 1, y + 7, pal.skinShadow);
    drawShoe(ctx, pal, x, y + 12, w + (shoeDir !== 0 ? 1 : 0), shoeDir);
  } else {
    // Dark charcoal track pants (#1C1B29) + crisp single PURE_WHITE side stripe
    box(ctx, x, y, w, 12, pal.bottom);
    box(ctx, x + w - 1, y, 1, 12, pal.bottomShadow);
    if (pal.bottomStripe && isShortsViewSideStripe) {
      const stripeX = x + Math.floor(w / 2);
      box(ctx, stripeX, y, 1, 12, pal.bottomStripe);
    } else if (pal.bottomStripe) {
      const outerX = x === 11 ? x : x + w - 1;
      box(ctx, outerX, y, 1, 12, pal.bottomStripe);
    }
    drawShoe(ctx, pal, x, y + 12, w + (shoeDir !== 0 ? 1 : 0), shoeDir);
  }
}

function drawCharacterTurntableAngle(
  id: CharacterId,
  angleIndex: number,
): HTMLCanvasElement {
  const pal = CHAR_PALETTES[id];
  const { canvas, ctx } = createPixelCanvas(32, 48);
  const cx = 16;

  // Map 0..7 -> view + facingSign
  let view: "REAR" | "REAR_Q" | "SIDE" | "FRONT_Q" | "FRONT" = "REAR";
  let facingSign: 1 | -1 = 1;
  switch (angleIndex) {
    case 0:
      view = "REAR";
      break;
    case 1:
      view = "REAR_Q";
      facingSign = 1;
      break;
    case 2:
      view = "SIDE";
      facingSign = 1;
      break;
    case 3:
      view = "FRONT_Q";
      facingSign = 1;
      break;
    case 4:
      view = "FRONT";
      break;
    case 5:
      view = "FRONT_Q";
      facingSign = -1;
      break;
    case 6:
      view = "SIDE";
      facingSign = -1;
      break;
    case 7:
      view = "REAR_Q";
      facingSign = -1;
      break;
  }

  const isSide = view === "SIDE";
  const torsoW = isSide ? 8 : view === "REAR_Q" || view === "FRONT_Q" ? 10 : 12;
  const torsoX = Math.round(cx - torsoW / 2);

  // Legs (y=29..44)
  if (isSide) {
    const backLegX = facingSign === 1 ? cx - 4 : cx;
    const frontLegX = facingSign === 1 ? cx - 1 : cx - 4;
    drawLegSegment(ctx, pal, backLegX, 29, 4, false, facingSign);
    drawLegSegment(ctx, pal, frontLegX, 29, 5, true, facingSign);
  } else {
    const gap = 1;
    const legW = 4;
    const leftX = cx - legW - gap;
    const rightX = cx + gap;
    drawLegSegment(
      ctx,
      pal,
      leftX,
      29,
      legW,
      view !== "REAR" && view !== "FRONT",
      0,
    );
    drawLegSegment(
      ctx,
      pal,
      rightX,
      29,
      legW,
      view !== "REAR" && view !== "FRONT",
      0,
    );
    box(ctx, leftX + 2, 29, 5, 4, pal.bottom);
    // Outer white track stripes on Maya in front/rear
    if (pal.bottomStripe && (view === "REAR" || view === "FRONT")) {
      box(ctx, leftX, 29, 1, 12, pal.bottomStripe);
      box(ctx, rightX + legW - 1, 29, 1, 12, pal.bottomStripe);
    }
  }

  // Torso (y=17..29)
  box(ctx, torsoX, 17, torsoW, 12, pal.top);
  drawGarmentDetails(ctx, pal, torsoX, 17, torsoW, 12);

  // Neck
  box(ctx, cx - 1, 15, 3, 3, pal.skinShadow);

  // Arms in guard pose
  if (view === "REAR" || view === "FRONT") {
    // Symmetric athletic guard pose (index 0 = Ref 03 rear guard pose)
    // Left arm
    box(ctx, torsoX - 3, 18, 3, 6, pal.top);
    box(ctx, torsoX - 4, 21, 3, 4, pal.skin);
    box(ctx, torsoX - 3, 17, 3, 4, pal.skinLight); // raised guard fist
    // Right arm
    box(ctx, torsoX + torsoW, 18, 3, 6, pal.top);
    box(ctx, torsoX + torsoW + 1, 21, 3, 4, pal.skin);
    box(ctx, torsoX + torsoW, 17, 3, 4, pal.skinLight); // raised guard fist

    if (view === "FRONT") {
      // Crew-neck collar
      box(ctx, cx - 2, 17, 4, 2, pal.skin);
      px(ctx, cx - 1, 18, pal.skinShadow);
      px(ctx, cx + 1, 18, pal.skinShadow);
    }
  } else if (isSide) {
    // Far guard hand peeking forward
    const leadX = facingSign === 1 ? cx + 3 : cx - 6;
    box(ctx, leadX, 18, 4, 3, pal.skinShadow);
    // Near arm bent in guard
    const shoulderX = facingSign === 1 ? cx - 2 : cx - 1;
    box(ctx, shoulderX, 18, 4, 5, pal.top);
    box(ctx, shoulderX + facingSign * 2, 21, 4, 3, pal.skin);
    box(ctx, shoulderX + facingSign * 4, 18, 3, 4, pal.skinLight);
  } else {
    // 3/4 view guard arms
    const frontSide = facingSign === 1 ? torsoX + torsoW - 1 : torsoX - 2;
    const backSide = facingSign === 1 ? torsoX - 2 : torsoX + torsoW - 1;
    box(ctx, backSide, 18, 3, 5, pal.topShadow);
    box(ctx, backSide + facingSign, 17, 3, 4, pal.skinShadow);
    box(ctx, frontSide, 18, 3, 5, pal.top);
    box(ctx, frontSide, 22, 3, 3, pal.skin);
    box(ctx, frontSide + facingSign, 18, 3, 4, pal.skinLight);
  }

  // Head (y=6..16)
  drawCharacterHead(ctx, pal, cx, 6, view, facingSign, 0);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function drawCharacterRearRunFrame(
  id: CharacterId,
  frameIdx: number,
): HTMLCanvasElement {
  const pal = CHAR_PALETTES[id];
  const { canvas, ctx } = createPixelCanvas(32, 48);
  const cx = 16;

  // 6-frame run cycle kinematics
  const bobY = [0, -1, -2, 0, -1, -2][frameIdx];
  const ponytailBob = [0, -2, -3, 0, -2, -3][frameIdx];
  const leanX = [0, 0, 0, 0, 0, 0][frameIdx];

  // Leg states: [leftY, leftH, leftFootSole, rightY, rightH, rightFootSole]
  const legStates: ReadonlyArray<
    readonly [number, number, boolean, number, number, boolean]
  > = [
    [29, 13, false, 27, 9, true], // 0: left planted, right lifted kicking back
    [28, 12, false, 28, 11, false], // 1: passing
    [27, 10, true, 28, 13, false], // 2: push-off airborne
    [27, 9, true, 29, 13, false], // 3: right planted, left lifted kicking back
    [28, 11, false, 28, 12, false], // 4: passing opposite
    [28, 13, false, 27, 10, true], // 5: push-off opposite
  ];
  const [lY, lH, lSole, rY, rH, rSole] = legStates[frameIdx];

  const drawRunLeg = (
    x: number,
    y: number,
    h: number,
    showSole: boolean,
    isLeft: boolean,
  ): void => {
    const w = 4;
    if (pal.isCargoShorts) {
      const shortsH = Math.min(7, Math.max(5, Math.floor(h * 0.55)));
      box(ctx, x, y, w, shortsH, pal.bottom);
      box(ctx, x, y + shortsH - 2, w, 2, pal.bottomShadow);
      box(ctx, x + 1, y + shortsH, 3, Math.max(2, h - shortsH - 2), pal.skin);
    } else {
      box(ctx, x, y, w, Math.max(4, h - 2), pal.bottom);
      box(
        ctx,
        x + (isLeft ? 3 : 0),
        y,
        1,
        Math.max(4, h - 2),
        pal.bottomShadow,
      );
      if (pal.bottomStripe) {
        box(
          ctx,
          isLeft ? x : x + w - 1,
          y,
          1,
          Math.max(4, h - 2),
          pal.bottomStripe,
        );
      }
    }
    const footY = y + h - 2;
    if (showSole) {
      box(ctx, x, footY - 1, w, 3, pal.shoeSole);
      box(ctx, x + 1, footY, w - 2, 1, pal.shoe);
    } else {
      drawShoe(ctx, pal, x, footY, w, 0);
    }
  };

  drawRunLeg(11, lY + bobY, lH, lSole, true);
  drawRunLeg(17, rY + bobY, rH, rSole, false);
  // Hip bridge
  box(ctx, 12, 28 + bobY, 8, 3, pal.bottom);

  // Arms swinging opposite to legs
  const armPhase = [
    [-2, 3], // 0: left arm back/up, right forward/down
    [0, 1],
    [2, -1],
    [3, -2], // 3: right arm back/up, left forward/down
    [1, 0],
    [-1, 2],
  ][frameIdx];

  // Left arm
  box(ctx, 7, 18 + bobY + armPhase[0], 3, 5, pal.top);
  box(ctx, 7, 22 + bobY + armPhase[0], 3, 4, pal.skin);
  // Right arm
  box(ctx, 22, 18 + bobY + armPhase[1], 3, 5, pal.top);
  box(ctx, 22, 22 + bobY + armPhase[1], 3, 4, pal.skin);

  // Torso
  box(ctx, 10 + leanX, 17 + bobY, 12, 12, pal.top);
  drawGarmentDetails(ctx, pal, 10 + leanX, 17 + bobY, 12, 12);

  // Neck + Head
  box(ctx, cx - 1, 15 + bobY, 3, 3, pal.skinShadow);
  drawCharacterHead(ctx, pal, cx, 6 + bobY, "REAR", 1, ponytailBob);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function drawCharacterVaultPose(id: CharacterId): HTMLCanvasElement {
  const pal = CHAR_PALETTES[id];
  const { canvas, ctx } = createPixelCanvas(32, 48);

  // Elevated airborne parkour vault over obstacle
  // Trailing back leg
  if (pal.isCargoShorts) {
    box(ctx, 8, 24, 5, 5, pal.bottom);
    box(ctx, 6, 28, 4, 4, pal.skin);
  } else {
    box(ctx, 7, 24, 6, 7, pal.bottom);
    if (pal.bottomStripe) box(ctx, 7, 24, 1, 6, pal.bottomStripe);
  }
  drawShoe(ctx, pal, 5, 31, 4, -1);

  // Lead tucked knee forward
  if (pal.isCargoShorts) {
    box(ctx, 17, 22, 6, 5, pal.bottom);
    box(ctx, 20, 26, 4, 5, pal.skin);
  } else {
    box(ctx, 17, 22, 7, 8, pal.bottom);
    if (pal.bottomStripe) box(ctx, 22, 22, 1, 7, pal.bottomStripe);
  }
  drawShoe(ctx, pal, 20, 30, 5, 1);

  // Torso leaning diagonally forward
  box(ctx, 11, 14, 11, 10, pal.top);
  drawGarmentDetails(ctx, pal, 11, 14, 11, 10);

  // Planted vault hand reaching down-left, trailing arm tucked up-right
  box(ctx, 7, 16, 4, 4, pal.topShadow);
  box(ctx, 6, 20, 3, 6, pal.skin);
  box(ctx, 21, 12, 4, 4, pal.top);
  box(ctx, 24, 10, 3, 4, pal.skinLight);

  // Head
  drawCharacterHead(ctx, pal, 17, 4, "REAR_Q", 1, -2);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function drawCharacterSlidePose(id: CharacterId): HTMLCanvasElement {
  const pal = CHAR_PALETTES[id];
  const { canvas, ctx } = createPixelCanvas(32, 48);

  // Low baseball/parkour slide close to ground (y=24..44)
  // Extended lead leg low along ground
  if (pal.isCargoShorts) {
    box(ctx, 14, 34, 7, 5, pal.bottom);
    box(ctx, 21, 35, 6, 4, pal.skin);
  } else {
    box(ctx, 14, 34, 13, 5, pal.bottom);
    if (pal.bottomStripe) box(ctx, 14, 36, 13, 1, pal.bottomStripe);
  }
  drawShoe(ctx, pal, 26, 35, 3, 1);

  // Tucked under leg
  box(ctx, 10, 36, 7, 4, pal.bottomShadow);
  drawShoe(ctx, pal, 12, 40, 4, 1);

  // Reclined torso
  box(ctx, 7, 25, 10, 10, pal.top);
  drawGarmentDetails(ctx, pal, 7, 25, 10, 10);

  // Trailing stabilizing hand + forward arm
  box(ctx, 4, 31, 4, 4, pal.topShadow);
  box(ctx, 3, 35, 3, 4, pal.skin);
  box(ctx, 16, 27, 4, 3, pal.top);
  box(ctx, 19, 28, 3, 3, pal.skinLight);

  // Upright head looking ahead
  drawCharacterHead(ctx, pal, 12, 16, "REAR_Q", 1, 1);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function drawCharacterCombat2DFrame(
  id: CharacterId,
  moveIdx: number,
): HTMLCanvasElement {
  const pal = CHAR_PALETTES[id];
  const { canvas, ctx } = createPixelCanvas(32, 48);

  // Keep character within x=[3..28], y=[4..44] so +1px INK_BLACK +2px PURE_WHITE fit inside 32x48!
  const drawLegs2D = (
    backX: number,
    backY: number,
    frontX: number,
    frontY: number,
    frontKneeLift = 0,
  ): void => {
    // Back leg
    if (pal.isCargoShorts) {
      box(ctx, backX, backY, 4, 7, pal.bottomShadow);
      box(ctx, backX, backY + 7, 3, 5, pal.skinShadow);
    } else {
      box(ctx, backX, backY, 4, 12, pal.bottomShadow);
      if (pal.bottomStripe) box(ctx, backX + 1, backY, 1, 12, pal.bottomStripe);
    }
    drawShoe(ctx, pal, backX, backY + 12, 5, 1);

    // Front leg
    if (frontKneeLift > 0) {
      // Raised knee strike
      if (pal.isCargoShorts) {
        box(ctx, frontX, frontY - frontKneeLift, 6, 5, pal.bottom);
        box(ctx, frontX + 3, frontY - frontKneeLift + 4, 3, 6, pal.skin);
      } else {
        box(ctx, frontX, frontY - frontKneeLift, 6, 5, pal.bottom);
        box(ctx, frontX + 3, frontY - frontKneeLift + 4, 4, 6, pal.bottom);
        if (pal.bottomStripe)
          box(
            ctx,
            frontX + 4,
            frontY - frontKneeLift + 2,
            1,
            7,
            pal.bottomStripe,
          );
      }
      drawShoe(ctx, pal, frontX + 3, frontY - frontKneeLift + 10, 5, 1);
    } else {
      if (pal.isCargoShorts) {
        box(ctx, frontX, frontY, 5, 7, pal.bottom);
        box(ctx, frontX + 1, frontY + 2, 3, 3, pal.bottomShadow);
        box(ctx, frontX + 1, frontY + 7, 3, 5, pal.skin);
      } else {
        box(ctx, frontX, frontY, 5, 12, pal.bottom);
        if (pal.bottomStripe)
          box(ctx, frontX + 2, frontY, 1, 12, pal.bottomStripe);
      }
      drawShoe(ctx, pal, frontX, frontY + 12, 5, 1);
    }
  };

  switch (moveIdx) {
    case 0: {
      // 0: Jab (lead left fist snaps straight forward)
      drawLegs2D(9, 29, 15, 29);
      box(ctx, 11, 17, 9, 12, pal.top);
      drawGarmentDetails(ctx, pal, 11, 17, 9, 12);
      // Rear guard fist
      box(ctx, 10, 19, 3, 4, pal.topShadow);
      box(ctx, 13, 18, 3, 3, pal.skinShadow);
      // Extended jab arm
      box(ctx, 18, 18, 5, 3, pal.top);
      box(ctx, 22, 18, 6, 3, pal.skinLight);
      drawCharacterHead(ctx, pal, 15, 7, "SIDE", 1, 0);
      break;
    }
    case 1: {
      // 1: Cross (torso twist, heavy rear right straight punch)
      drawLegs2D(8, 29, 16, 29);
      box(ctx, 12, 17, 10, 12, pal.top);
      drawGarmentDetails(ctx, pal, 12, 17, 10, 12);
      // Lead arm pulled back
      box(ctx, 10, 19, 4, 4, pal.skinShadow);
      // Power cross punch forward
      box(ctx, 18, 17, 5, 4, pal.top);
      box(ctx, 22, 17, 7, 3, pal.skinLight);
      px(ctx, 28, 17, PALETTE.ACID_YELLOW); // impact glint
      drawCharacterHead(ctx, pal, 17, 7, "SIDE", 1, -1);
      break;
    }
    case 2: {
      // 2: Elbow (close-range horizontal/upward elbow)
      drawLegs2D(9, 29, 16, 29);
      box(ctx, 12, 17, 9, 12, pal.top);
      drawGarmentDetails(ctx, pal, 12, 17, 9, 12);
      // Rear hand
      box(ctx, 11, 20, 3, 4, pal.skinShadow);
      // Sharp bent elbow thrusting right
      box(ctx, 19, 16, 5, 4, pal.top);
      box(ctx, 22, 15, 5, 4, pal.skinLight);
      box(ctx, 18, 14, 3, 3, pal.skin); // fist tucked at chest/chin
      drawCharacterHead(ctx, pal, 16, 7, "SIDE", 1, -1);
      break;
    }
    case 3: {
      // 3: Knee strike
      drawLegs2D(9, 29, 15, 29, 8);
      box(ctx, 11, 17, 9, 12, pal.top);
      drawGarmentDetails(ctx, pal, 11, 17, 9, 12);
      // Arms pulling down in Muay Thai clinch
      box(ctx, 18, 17, 4, 4, pal.top);
      box(ctx, 21, 19, 4, 3, pal.skinLight);
      drawCharacterHead(ctx, pal, 15, 7, "SIDE", 1, -2);
      break;
    }
    case 4: {
      // 4: Uppercut (coiled crouch rising into skyward fist)
      drawLegs2D(9, 30, 16, 30);
      box(ctx, 12, 18, 9, 12, pal.top);
      drawGarmentDetails(ctx, pal, 12, 18, 9, 12);
      box(ctx, 10, 21, 3, 4, pal.skinShadow);
      // Rising uppercut arm
      box(ctx, 19, 14, 4, 6, pal.top);
      box(ctx, 21, 8, 4, 7, pal.skinLight);
      drawCharacterHead(ctx, pal, 15, 8, "SIDE", 1, -2);
      break;
    }
    default: {
      // 5: Flying kick (airborne horizontal strike)
      // Tucked rear leg
      if (pal.isCargoShorts) {
        box(ctx, 8, 23, 5, 5, pal.bottomShadow);
        box(ctx, 7, 27, 4, 4, pal.skinShadow);
      } else {
        box(ctx, 7, 23, 6, 7, pal.bottomShadow);
        if (pal.bottomStripe) box(ctx, 7, 23, 1, 6, pal.bottomStripe);
      }
      drawShoe(ctx, pal, 6, 30, 4, -1);

      // Extended kicking leg pointing right
      if (pal.isCargoShorts) {
        box(ctx, 16, 22, 6, 4, pal.bottom);
        box(ctx, 21, 21, 5, 4, pal.skin);
      } else {
        box(ctx, 16, 22, 10, 4, pal.bottom);
        if (pal.bottomStripe) box(ctx, 16, 23, 10, 1, pal.bottomStripe);
      }
      drawShoe(ctx, pal, 25, 20, 4, 1);

      // Tilted torso
      box(ctx, 9, 14, 9, 10, pal.top);
      drawGarmentDetails(ctx, pal, 9, 14, 9, 10);
      // Counter-balance arms
      box(ctx, 6, 15, 4, 3, pal.skinShadow);
      box(ctx, 17, 14, 4, 3, pal.skinLight);
      drawCharacterHead(ctx, pal, 12, 5, "SIDE", 1, -3);
      break;
    }
  }

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

export function bakeCharacterSprites(
  id: "INBARAJ" | "MAYA",
): CharacterSpriteSet {
  const turntable: HTMLCanvasElement[] = [];
  for (let angle = 0; angle < 8; angle++) {
    turntable.push(drawCharacterTurntableAngle(id, angle));
  }

  const rearRun: HTMLCanvasElement[] = [];
  const rearRunRim: HTMLCanvasElement[] = [];
  for (let frame = 0; frame < 6; frame++) {
    const sprite = drawCharacterRearRunFrame(id, frame);
    rearRun.push(sprite);
    rearRunRim.push(addRimGlowOutline(sprite));
  }

  const vaultPose = drawCharacterVaultPose(id);
  const slidePose = drawCharacterSlidePose(id);

  const combat2D: HTMLCanvasElement[] = [];
  const combat2DWhite: HTMLCanvasElement[] = [];
  for (let move = 0; move < 6; move++) {
    const sprite = drawCharacterCombat2DFrame(id, move);
    combat2D.push(sprite);
    combat2DWhite.push(addStickerOutline(sprite));
  }

  return {
    turntable,
    rearRun,
    rearRunRim,
    vaultPose,
    slidePose,
    combat2D,
    combat2DWhite,
  };
}

// ---------------------------------------------------------------------------
// Villain Sprite Baking (Easwaran, 32x48)
// ---------------------------------------------------------------------------

const EASWARAN_PAL = {
  hair: "#1A1328",
  hairGloss: "#433266",
  skin: PALETTE.SKIN_MID,
  skinLight: PALETTE.SKIN_LIGHT,
  skinShadow: PALETTE.SKIN_SHADOW,
  jacket: PALETTE.DARK_PURPLE,
  jacketShade: "#1A042B",
  jacketTrim: PALETTE.HOT_MAGENTA,
  shirt: PALETTE.HERO_CRIMSON_DARK,
  chain: PALETTE.GOLD_COIN,
  pants: "#1C172B",
  pantsShade: PALETTE.ASPHALT_DARK,
  shoe: PALETTE.SILVER_DARK,
  shoeTrim: PALETTE.HERO_CRIMSON,
};

function drawEaswaranHead(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  view: "REAR" | "TURN_BACK" | "LEFT",
): void {
  const headW = view === "LEFT" ? 8 : 9;
  const hx = Math.round(cx - headW / 2);
  box(ctx, hx, topY + 1, headW, 9, EASWARAN_PAL.skin);
  box(ctx, hx + 1, topY, headW - 2, 10, EASWARAN_PAL.skin);

  if (view === "REAR") {
    box(ctx, hx, topY + 1, headW, 8, EASWARAN_PAL.hair);
    box(ctx, hx + 1, topY, headW - 2, 9, EASWARAN_PAL.hair);
    // Slicked swept-up pomp highlight
    box(ctx, hx + 2, topY - 1, headW - 4, 2, EASWARAN_PAL.hairGloss);
    box(ctx, hx - 1, topY + 5, 1, 2, EASWARAN_PAL.skinShadow);
    box(ctx, hx + headW, topY + 5, 1, 2, EASWARAN_PAL.skinShadow);
  } else if (view === "TURN_BACK") {
    box(ctx, hx + 1, topY, headW - 2, 4, EASWARAN_PAL.hair);
    box(ctx, hx + 3, topY + 1, headW - 3, 7, EASWARAN_PAL.hair);
    box(ctx, hx + 2, topY - 1, 4, 2, EASWARAN_PAL.hairGloss);
    // Sharp side-eye / sunglasses glint
    box(ctx, hx + 1, topY + 4, 3, 2, PALETTE.INK_BLACK);
    px(ctx, hx + 1, topY + 4, PALETTE.HOT_MAGENTA);
  } else {
    // Facing LEFT in 2D combat
    box(ctx, hx + 1, topY, headW - 2, 3, EASWARAN_PAL.hair);
    box(ctx, hx + headW - 3, topY + 1, 3, 7, EASWARAN_PAL.hair);
    box(ctx, hx + 2, topY - 1, 4, 2, EASWARAN_PAL.hairGloss);
    // Sunglasses + sneer
    box(ctx, hx, topY + 4, 4, 2, PALETTE.INK_BLACK);
    px(ctx, hx + 1, topY + 4, PALETTE.ELECTRIC_CYAN);
    px(ctx, hx - 1, topY + 5, EASWARAN_PAL.skin);
    px(ctx, hx + 1, topY + 7, PALETTE.INK_BLACK);
  }
}

function drawEaswaranRearRunFrame(frameIdx: number): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(32, 48);
  const bobY = [0, -1, -2, 0, -1, -2][frameIdx];

  const legs: ReadonlyArray<readonly [number, number, number, number]> = [
    [29, 13, 27, 9],
    [28, 12, 28, 11],
    [27, 10, 28, 13],
    [27, 9, 29, 13],
    [28, 11, 28, 12],
    [28, 13, 27, 10],
  ];
  const [lY, lH, rY, rH] = legs[frameIdx];

  // Legs
  box(ctx, 11, lY + bobY, 4, lH - 2, EASWARAN_PAL.pants);
  box(ctx, 11, lY + lH - 2 + bobY, 4, 3, EASWARAN_PAL.shoe);
  px(ctx, 12, lY + lH - 1 + bobY, EASWARAN_PAL.shoeTrim);

  box(ctx, 17, rY + bobY, 4, rH - 2, EASWARAN_PAL.pantsShade);
  box(ctx, 17, rY + rH - 2 + bobY, 4, 3, EASWARAN_PAL.shoe);
  px(ctx, 18, rY + rH - 1 + bobY, EASWARAN_PAL.shoeTrim);

  box(ctx, 11, 28 + bobY, 10, 3, EASWARAN_PAL.pants);

  // Arms
  const armOffset = [
    [-2, 2],
    [0, 1],
    [2, -1],
    [2, -2],
    [1, 0],
    [-1, 2],
  ][frameIdx];
  box(ctx, 7, 18 + bobY + armOffset[0], 3, 5, EASWARAN_PAL.jacket);
  box(ctx, 7, 23 + bobY + armOffset[0], 3, 3, EASWARAN_PAL.skin);
  box(ctx, 22, 18 + bobY + armOffset[1], 3, 5, EASWARAN_PAL.jacket);
  box(ctx, 22, 23 + bobY + armOffset[1], 3, 3, EASWARAN_PAL.skin);

  // Jacket torso with hot-magenta V-trim on back
  box(ctx, 10, 17 + bobY, 12, 12, EASWARAN_PAL.jacket);
  box(ctx, 11, 18 + bobY, 10, 2, EASWARAN_PAL.jacketTrim);
  box(ctx, 14, 20 + bobY, 4, 7, EASWARAN_PAL.jacketShade);

  drawEaswaranHead(ctx, 16, 6 + bobY, "REAR");
  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function drawEaswaranTauntTossFrame(frameIdx: number): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(32, 48);

  // Legs braced
  box(ctx, 11, 29, 4, 13, EASWARAN_PAL.pants);
  box(ctx, 10, 41, 5, 3, EASWARAN_PAL.shoe);
  box(ctx, 17, 29, 4, 13, EASWARAN_PAL.pantsShade);
  box(ctx, 17, 41, 5, 3, EASWARAN_PAL.shoe);

  // Torso twisted back to toss
  box(ctx, 10, 17, 12, 12, EASWARAN_PAL.jacket);
  box(ctx, 13, 18, 4, 7, EASWARAN_PAL.shirt);
  box(ctx, 13, 19, 4, 1, EASWARAN_PAL.chain); // gold chain
  box(ctx, 10, 17, 12, 2, EASWARAN_PAL.jacketTrim);

  if (frameIdx === 0) {
    // Winding up with glowing magenta/crimson hazard charge
    box(ctx, 6, 17, 4, 5, EASWARAN_PAL.jacket);
    box(ctx, 5, 13, 3, 4, EASWARAN_PAL.skin);
    box(ctx, 21, 18, 4, 5, EASWARAN_PAL.jacketShade);
    box(ctx, 22, 23, 3, 3, EASWARAN_PAL.skinShadow);
    // Telegraph glow orb in raised left hand
    drawEllipse(ctx, 6, 11, 3, 3, PALETTE.HERO_CRIMSON);
    drawEllipse(ctx, 6, 11, 2, 2, PALETTE.HOT_MAGENTA);
    px(ctx, 6, 11, PALETTE.PURE_WHITE);
  } else {
    // Follow-through toss with bright magenta/crimson telegraph flare
    box(ctx, 6, 19, 4, 4, EASWARAN_PAL.jacket);
    box(ctx, 4, 21, 4, 4, EASWARAN_PAL.skin);
    box(ctx, 22, 16, 4, 4, EASWARAN_PAL.jacketShade);
    box(ctx, 24, 13, 3, 4, EASWARAN_PAL.skin);
    // Telegraph aura bursts
    drawEllipse(ctx, 6, 22, 4, 4, PALETTE.HERO_CRIMSON);
    drawEllipse(ctx, 6, 22, 2, 2, PALETTE.HOT_MAGENTA);
    px(ctx, 5, 22, PALETTE.ACID_YELLOW);
    px(ctx, 25, 11, PALETTE.HOT_MAGENTA);
    px(ctx, 9, 15, PALETTE.HERO_CRIMSON);
    px(ctx, 23, 16, PALETTE.HOT_MAGENTA);
  }

  drawEaswaranHead(ctx, 15, 6, "TURN_BACK");
  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function drawEaswaranCombat2DFrame(frameIdx: number): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(32, 48);

  switch (frameIdx) {
    case 0: {
      // 0: Block (facing left, forearms raised in guard)
      box(ctx, 11, 29, 4, 13, EASWARAN_PAL.pants);
      box(ctx, 10, 41, 5, 3, EASWARAN_PAL.shoe);
      box(ctx, 17, 29, 4, 13, EASWARAN_PAL.pantsShade);
      box(ctx, 17, 41, 5, 3, EASWARAN_PAL.shoe);

      box(ctx, 12, 17, 10, 12, EASWARAN_PAL.jacket);
      box(ctx, 12, 17, 2, 10, EASWARAN_PAL.jacketTrim);
      // Crossed guard forearms in front
      box(ctx, 9, 15, 4, 9, EASWARAN_PAL.jacket);
      box(ctx, 9, 12, 4, 4, EASWARAN_PAL.skinLight);
      drawEaswaranHead(ctx, 16, 7, "LEFT");
      break;
    }
    case 1: {
      // 1: Recoil (leaning back in hit stun)
      box(ctx, 10, 29, 4, 13, EASWARAN_PAL.pants);
      box(ctx, 9, 41, 5, 3, EASWARAN_PAL.shoe);
      box(ctx, 17, 29, 4, 13, EASWARAN_PAL.pantsShade);
      box(ctx, 17, 41, 5, 3, EASWARAN_PAL.shoe);

      box(ctx, 13, 18, 10, 11, EASWARAN_PAL.jacket);
      box(ctx, 13, 19, 3, 6, EASWARAN_PAL.shirt);
      box(ctx, 9, 19, 4, 4, EASWARAN_PAL.skin);
      box(ctx, 22, 17, 4, 5, EASWARAN_PAL.skinShadow);
      drawEaswaranHead(ctx, 19, 8, "LEFT");
      break;
    }
    case 2: {
      // 2: Counter-push (lunging left with two-hand strike + magenta flare)
      box(ctx, 9, 29, 5, 13, EASWARAN_PAL.pants);
      box(ctx, 7, 41, 6, 3, EASWARAN_PAL.shoe);
      box(ctx, 18, 29, 4, 13, EASWARAN_PAL.pantsShade);
      box(ctx, 18, 41, 5, 3, EASWARAN_PAL.shoe);

      box(ctx, 10, 17, 10, 12, EASWARAN_PAL.jacket);
      box(ctx, 10, 18, 3, 6, EASWARAN_PAL.jacketTrim);
      // Extended counter-push arms left
      box(ctx, 5, 17, 6, 4, EASWARAN_PAL.jacket);
      box(ctx, 3, 17, 4, 4, EASWARAN_PAL.skinLight);
      px(ctx, 2, 18, PALETTE.HOT_MAGENTA);
      px(ctx, 2, 19, PALETTE.HERO_CRIMSON);
      drawEaswaranHead(ctx, 14, 7, "LEFT");
      break;
    }
    default: {
      // 3: Knockout launch (airborne horizontal tumble)
      box(ctx, 6, 20, 11, 7, EASWARAN_PAL.pants);
      box(ctx, 3, 18, 4, 4, EASWARAN_PAL.shoe);
      box(ctx, 5, 25, 4, 4, EASWARAN_PAL.shoe);
      box(ctx, 16, 19, 9, 8, EASWARAN_PAL.jacket);
      box(ctx, 18, 20, 4, 3, EASWARAN_PAL.jacketTrim);
      box(ctx, 19, 14, 3, 5, EASWARAN_PAL.skin);
      box(ctx, 18, 27, 3, 4, EASWARAN_PAL.skinShadow);
      drawEaswaranHead(ctx, 26, 20, "LEFT");
      break;
    }
  }

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

export function bakeEaswaranSprites(): VillainSpriteSet {
  const rearRun: HTMLCanvasElement[] = [];
  for (let i = 0; i < 6; i++) {
    rearRun.push(drawEaswaranRearRunFrame(i));
  }

  const tauntToss: HTMLCanvasElement[] = [
    drawEaswaranTauntTossFrame(0),
    drawEaswaranTauntTossFrame(1),
  ];

  const combat2D: HTMLCanvasElement[] = [];
  for (let i = 0; i < 4; i++) {
    combat2D.push(drawEaswaranCombat2DFrame(i));
  }

  return {
    rearRun,
    tauntToss,
    combat2D,
  };
}

// ---------------------------------------------------------------------------
// Collectibles & Hazards
// ---------------------------------------------------------------------------

function bakeBitcoinFrames(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  const rxList = [9, 7, 4, 2, 4, 7];
  const rimShift = [0, 2, 2, 0, -2, -2];

  for (let f = 0; f < 6; f++) {
    const { canvas, ctx } = createPixelCanvas(24, 24);
    const cx = 12;
    const cy = 12;
    const rx = rxList[f];
    const ry = 9;
    const shift = rimShift[f];

    // Extruded edge for 3/4 rotation depth
    if (shift !== 0) {
      drawEllipse(ctx, cx + shift, cy, rx, ry, PALETTE.GOLD_SHADOW);
    }

    // Main gold coin face
    drawEllipse(ctx, cx, cy, rx, ry, PALETTE.GOLD_COIN);
    if (rx >= 4) {
      drawEllipse(
        ctx,
        cx,
        cy,
        Math.max(1, rx - 2),
        ry - 2,
        PALETTE.ACID_YELLOW,
      );
      drawEllipse(ctx, cx, cy, Math.max(1, rx - 3), ry - 3, PALETTE.GOLD_COIN);
    }

    // Specular glint sweeping across frames
    const glintX = cx - Math.floor(rx * 0.4) + (f % 3);
    px(ctx, glintX, cy - 6, PALETTE.PURE_WHITE);
    px(ctx, glintX + 1, cy - 5, PALETTE.PURE_WHITE);

    if (rx === 2) {
      // Edge-on coin
      box(ctx, cx - 1, cy - 8, 2, 17, PALETTE.GOLD_COIN);
      box(ctx, cx, cy - 6, 1, 10, PALETTE.ACID_YELLOW);
      box(ctx, cx, cy - 4, 1, 3, PALETTE.PURE_WHITE);
    } else if (rx === 4) {
      // Narrow foreshortened 'B' + vertical bars
      box(ctx, cx - 1, cy - 6, 1, 13, PALETTE.GOLD_SHADOW);
      box(ctx, cx + 1, cy - 6, 1, 13, PALETTE.GOLD_SHADOW);
      box(ctx, cx - 1, cy - 4, 3, 2, PALETTE.GOLD_SHADOW);
      box(ctx, cx - 1, cy, 3, 2, PALETTE.GOLD_SHADOW);
      box(ctx, cx - 1, cy + 3, 3, 2, PALETTE.GOLD_SHADOW);
    } else {
      // Crisp 'B' with twin top/bottom vertical Bitcoin bars
      const bw = 1;
      const leftBar = cx - 2;
      const rightBar = cx + (rx >= 8 ? 1 : 0);
      // Top & bottom vertical Bitcoin ticks
      box(ctx, leftBar, cy - 6, bw, 2, PALETTE.GOLD_SHADOW);
      box(ctx, rightBar, cy - 6, bw, 2, PALETTE.GOLD_SHADOW);
      box(ctx, leftBar, cy + 5, bw, 2, PALETTE.GOLD_SHADOW);
      box(ctx, rightBar, cy + 5, bw, 2, PALETTE.GOLD_SHADOW);
      // Spine & loops of 'B'
      box(ctx, leftBar - 1, cy - 4, 2, 9, PALETTE.GOLD_SHADOW);
      box(ctx, leftBar + 1, cy - 4, rx >= 8 ? 3 : 2, 2, PALETTE.GOLD_SHADOW);
      box(ctx, leftBar + 1, cy - 1, rx >= 8 ? 3 : 2, 2, PALETTE.GOLD_SHADOW);
      box(ctx, leftBar + 1, cy + 3, rx >= 8 ? 3 : 2, 2, PALETTE.GOLD_SHADOW);
      const bulgeX = leftBar + (rx >= 8 ? 4 : 3);
      box(ctx, bulgeX, cy - 3, 1, 2, PALETTE.GOLD_SHADOW);
      box(ctx, bulgeX, cy + 1, 1, 2, PALETTE.GOLD_SHADOW);
      // Bright highlight on left edge of 'B'
      box(ctx, leftBar - 1, cy - 4, 1, 8, PALETTE.ACID_YELLOW);
    }

    frames.push(addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4"));
  }

  return frames;
}

function bakeAngryEmojiBob(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  const headDy = [0, -1, -2, -1];
  const handDy = [0, 1, -1, 0];

  for (let f = 0; f < 4; f++) {
    const { canvas, ctx } = createPixelCanvas(32, 28);
    const hy = 12 + headDy[f];

    // Angry orange emoji face
    drawEllipse(ctx, 13, hy, 10, 9, PALETTE.EMOJI_ORANGE);
    drawEllipse(ctx, 13, hy + 2, 9, 7, PALETTE.EMOJI_ORANGE_DARK);
    drawEllipse(ctx, 13, hy, 9, 7, PALETTE.EMOJI_ORANGE);
    // Rage brow red tint
    box(ctx, 7, hy - 6, 12, 3, PALETTE.HERO_CRIMSON);
    // Top specular
    box(ctx, 9, hy - 7, 5, 1, PALETTE.ACID_YELLOW);

    // Eyes
    box(ctx, 8, hy - 2, 3, 3, PALETTE.PURE_WHITE);
    box(ctx, 15, hy - 2, 3, 3, PALETTE.PURE_WHITE);
    px(ctx, 10, hy - 1, PALETTE.INK_BLACK);
    px(ctx, 16, hy - 1, PALETTE.INK_BLACK);

    // Furrowed V-brows
    drawPixelLine(ctx, 7, hy - 4, 11, hy - 2, 1, PALETTE.INK_BLACK);
    drawPixelLine(ctx, 19, hy - 4, 15, hy - 2, 1, PALETTE.INK_BLACK);

    // Angry scowl mouth
    box(ctx, 9, hy + 4, 8, 2, PALETTE.INK_BLACK);
    px(ctx, 8, hy + 5, PALETTE.INK_BLACK);
    px(ctx, 17, hy + 5, PALETTE.INK_BLACK);
    box(ctx, 11, hy + 4, 4, 1, PALETTE.PURE_WHITE);

    // Overlapping white thumbs-down hand (lower right)
    const ty = 13 + handDy[f];
    const thumbMatrix = [
      "..kkkkkk..",
      ".kWWWWWWk.",
      "kWWWWWWWWk",
      "kWWWWWWSSk",
      "kWWkWWWSSk",
      "kWWkWWWSSk",
      ".kk.kWWk..",
      "....kWWk..",
      "....kWwk..",
      ".....kk...",
    ];
    drawMatrix(
      ctx,
      thumbMatrix,
      {
        k: PALETTE.INK_BLACK,
        W: PALETTE.PURE_WHITE,
        S: PALETTE.SILVER_LIGHT,
        w: PALETTE.SILVER_DARK,
      },
      19,
      ty,
    );

    frames.push(addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4"));
  }

  return frames;
}

function bakeAngryEmojiShatter(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];

  for (let f = 0; f < 4; f++) {
    const { canvas, ctx } = createPixelCanvas(32, 28);
    if (f === 0) {
      // Cracked emoji splitting apart
      drawEllipse(ctx, 12, 13, 9, 8, PALETTE.EMOJI_ORANGE);
      drawEllipse(ctx, 15, 13, 8, 7, PALETTE.EMOJI_ORANGE_DARK);
      // Fracture lightning lines
      drawPixelLine(ctx, 8, 6, 15, 14, 1, PALETTE.ACID_YELLOW);
      drawPixelLine(ctx, 15, 14, 11, 21, 1, PALETTE.PURE_WHITE);
      drawPixelLine(ctx, 15, 14, 22, 11, 1, PALETTE.ACID_YELLOW);
      // Initial shards
      box(ctx, 21, 16, 4, 4, PALETTE.PURE_WHITE);
      box(ctx, 4, 9, 3, 3, PALETTE.EMOJI_ORANGE);
    } else if (f === 1) {
      // Medium burst shards
      const chunks: ReadonlyArray<
        readonly [number, number, number, number, string]
      > = [
        [5, 5, 4, 4, PALETTE.EMOJI_ORANGE],
        [13, 3, 4, 3, PALETTE.HERO_CRIMSON],
        [22, 6, 4, 4, PALETTE.EMOJI_ORANGE_DARK],
        [4, 14, 4, 3, PALETTE.EMOJI_ORANGE],
        [23, 14, 5, 4, PALETTE.PURE_WHITE],
        [8, 20, 4, 4, PALETTE.EMOJI_ORANGE_DARK],
        [18, 21, 4, 4, PALETTE.SILVER_LIGHT],
        [14, 12, 3, 3, PALETTE.ACID_YELLOW],
      ];
      for (const [x, y, w, h, c] of chunks) {
        box(ctx, x, y, w, h, c);
      }
    } else if (f === 2) {
      // Wider flying fragments
      const sparks: ReadonlyArray<readonly [number, number, number, string]> = [
        [3, 3, 3, PALETTE.EMOJI_ORANGE],
        [15, 2, 2, PALETTE.ACID_YELLOW],
        [25, 4, 3, PALETTE.HERO_CRIMSON],
        [2, 14, 3, PALETTE.EMOJI_ORANGE_DARK],
        [26, 15, 3, PALETTE.PURE_WHITE],
        [6, 22, 3, PALETTE.EMOJI_ORANGE],
        [22, 23, 3, PALETTE.PURE_WHITE],
        [13, 10, 2, PALETTE.PURE_WHITE],
        [18, 16, 2, PALETTE.ACID_YELLOW],
      ];
      for (const [x, y, s, c] of sparks) {
        box(ctx, x, y, s, s, c);
      }
    } else {
      // Perimeter confetti dust
      const dust: ReadonlyArray<readonly [number, number, string]> = [
        [2, 2, PALETTE.EMOJI_ORANGE],
        [28, 3, PALETTE.HERO_CRIMSON],
        [1, 13, PALETTE.ACID_YELLOW],
        [29, 15, PALETTE.PURE_WHITE],
        [4, 24, PALETTE.EMOJI_ORANGE_DARK],
        [26, 24, PALETTE.SILVER_LIGHT],
        [15, 1, PALETTE.ACID_YELLOW],
        [16, 25, PALETTE.EMOJI_ORANGE],
      ];
      for (const [x, y, c] of dust) {
        box(ctx, x, y, 2, 2, c);
      }
    }

    frames.push(addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4"));
  }

  return frames;
}

function bakeAutoRickshaw(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(48, 36);

  // Black rounded canopy top
  box(ctx, 11, 3, 26, 13, "#221C30");
  box(ctx, 8, 6, 32, 11, "#221C30");
  box(ctx, 13, 4, 22, 2, "#3A3152"); // top crease highlight
  box(ctx, 10, 10, 28, 1, "#332A47");

  // Front windshield frame & cyan glass
  box(ctx, 12, 8, 24, 9, PALETTE.INK_BLACK);
  box(ctx, 13, 9, 22, 7, PALETTE.ELECTRIC_CYAN_DIM);
  box(ctx, 14, 9, 10, 6, PALETTE.ELECTRIC_CYAN);
  drawPixelLine(ctx, 16, 14, 21, 9, 1, PALETTE.PURE_WHITE);
  drawPixelLine(ctx, 25, 14, 30, 9, 1, PALETTE.PURE_WHITE);

  // Side mirrors
  box(ctx, 6, 11, 3, 3, PALETTE.SILVER_DARK);
  box(ctx, 39, 11, 3, 3, PALETTE.SILVER_DARK);

  // Yellow body / cowl
  box(ctx, 7, 17, 34, 12, PALETTE.ACID_YELLOW);
  box(ctx, 9, 21, 30, 8, PALETTE.GOLD_COIN);
  box(ctx, 9, 26, 30, 3, PALETTE.GOLD_SHADOW);

  // Red stripes, bumper & mudguard accents
  box(ctx, 7, 19, 34, 2, PALETTE.HERO_CRIMSON);
  box(ctx, 16, 27, 16, 3, PALETTE.HERO_CRIMSON_DARK);
  box(ctx, 8, 27, 7, 2, PALETTE.HERO_CRIMSON);
  box(ctx, 33, 27, 7, 2, PALETTE.HERO_CRIMSON);

  // Center front headlight & grille
  drawEllipse(ctx, 24, 21, 3, 3, PALETTE.SILVER_LIGHT);
  drawEllipse(ctx, 24, 21, 2, 2, PALETTE.PURE_WHITE);
  px(ctx, 23, 20, PALETTE.ACID_YELLOW);
  box(ctx, 19, 25, 10, 2, PALETTE.INK_BLACK);

  // Three wheels (rear left, rear right, front center)
  box(ctx, 6, 27, 6, 7, "#1B1726");
  box(ctx, 36, 27, 6, 7, "#1B1726");
  box(ctx, 21, 28, 6, 7, "#1B1726");
  box(ctx, 22, 30, 4, 3, PALETTE.SILVER_LIGHT);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function bakeSpiceSacks(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(28, 24);

  // Back/right taller closed burlap sack
  drawEllipse(ctx, 18, 15, 7, 7, PALETTE.KHAKI_SHADOW);
  drawEllipse(ctx, 18, 14, 6, 6, PALETTE.KHAKI_SHORTS);
  // Tied neck & gathered ruffle
  box(ctx, 15, 5, 6, 3, PALETTE.KHAKI_SHORTS);
  box(ctx, 16, 8, 4, 2, PALETTE.BAZAAR_TERRACOTTA_DARK);

  // Front/left open spice sack spilling red chili & turmeric
  drawEllipse(ctx, 10, 16, 7, 6, PALETTE.KHAKI_SHORTS);
  drawEllipse(ctx, 10, 18, 6, 4, PALETTE.KHAKI_SHADOW);
  // Rolled burlap rim
  box(ctx, 5, 10, 10, 3, PALETTE.BAZAAR_MARIGOLD);
  // Bright chili / turmeric mound on top
  drawEllipse(ctx, 10, 9, 4, 2, PALETTE.HERO_CRIMSON);
  box(ctx, 9, 7, 3, 2, PALETTE.BAZAAR_MARIGOLD_BRIGHT);

  // Burlap weave cross-stitches
  px(ctx, 8, 15, PALETTE.KHAKI_SHADOW);
  px(ctx, 11, 16, PALETTE.KHAKI_SHADOW);
  px(ctx, 17, 13, PALETTE.KHAKI_SHADOW);
  px(ctx, 20, 15, PALETTE.KHAKI_SHADOW);
  px(ctx, 18, 17, PALETTE.KHAKI_SHADOW);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function bakePedestrianFrames(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];

  for (let f = 0; f < 2; f++) {
    const { canvas, ctx } = createPixelCanvas(24, 44);
    const bob = f === 1 ? -1 : 0;

    // Sandals + ankles
    box(ctx, 7, 39, 4, 3, PALETTE.SKIN_SHADOW);
    box(ctx, 7, 41, 4, 1, PALETTE.KHAKI_SHADOW);
    box(ctx, 13, 39 + (f === 1 ? -1 : 0), 4, 3, PALETTE.SKIN_SHADOW);
    box(ctx, 13, 41 + (f === 1 ? -1 : 0), 4, 1, PALETTE.KHAKI_SHADOW);

    // Traditional teal checked lungi / dhoti wrap
    box(ctx, 7, 25 + bob, 10, 14, PALETTE.BAZAAR_TEAL);
    box(ctx, 12, 25 + bob, 5, 14, "#1F7A6F");
    // Subtle check stripes
    box(ctx, 7, 30 + bob, 10, 1, PALETTE.BAZAAR_CREAM);
    box(ctx, 10, 25 + bob, 1, 14, PALETTE.BAZAAR_CREAM);

    // Cream cotton shirt
    box(ctx, 6, 15 + bob, 12, 10, PALETTE.BAZAAR_CREAM);
    box(ctx, 11, 15 + bob, 2, 3, PALETTE.SKIN_MID); // open collar
    // Arms (frame 1 slight wave/gesture)
    box(ctx, 4, 16 + bob, 2, 8, PALETTE.BAZAAR_CREAM);
    box(ctx, 4, 24 + bob, 2, 3, PALETTE.SKIN_MID);
    box(ctx, 18, 16 + bob - (f === 1 ? 2 : 0), 2, 7, PALETTE.BAZAAR_CREAM);
    box(ctx, 18, 23 + bob - (f === 1 ? 3 : 0), 2, 3, PALETTE.SKIN_MID);

    // Head + dark hair + mustache
    box(ctx, 8, 6 + bob, 8, 8, PALETTE.SKIN_MID);
    box(ctx, 8, 5 + bob, 8, 3, "#1C1629");
    px(ctx, 10, 9 + bob, PALETTE.INK_BLACK);
    px(ctx, 14, 9 + bob, PALETTE.INK_BLACK);
    box(ctx, 10, 11 + bob, 4, 1, "#1C1629"); // mustache

    frames.push(addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4"));
  }

  return frames;
}

function bakeTrophyCup(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(32, 44);

  // Twin curved cup handles
  box(ctx, 4, 9, 4, 2, PALETTE.GOLD_COIN);
  box(ctx, 3, 11, 2, 6, PALETTE.GOLD_COIN);
  box(ctx, 4, 17, 5, 2, PALETTE.GOLD_SHADOW);

  box(ctx, 24, 9, 4, 2, PALETTE.GOLD_COIN);
  box(ctx, 27, 11, 2, 6, PALETTE.GOLD_SHADOW);
  box(ctx, 23, 17, 5, 2, PALETTE.GOLD_SHADOW);

  // Fluted trophy bowl (white/gold finish)
  box(ctx, 7, 6, 18, 3, PALETTE.ACID_YELLOW);
  box(ctx, 8, 9, 16, 10, PALETTE.GOLD_COIN);
  box(ctx, 10, 19, 12, 4, PALETTE.GOLD_COIN);
  box(ctx, 12, 23, 8, 3, PALETTE.GOLD_SHADOW);

  // Left specular white/silver sheen + right gold shadow
  box(ctx, 8, 7, 5, 2, PALETTE.PURE_WHITE);
  box(ctx, 9, 9, 4, 9, PALETTE.PURE_WHITE);
  box(ctx, 13, 9, 2, 8, PALETTE.SILVER_LIGHT);
  box(ctx, 20, 9, 4, 10, PALETTE.GOLD_SHADOW);
  box(ctx, 18, 19, 4, 4, PALETTE.GOLD_SHADOW);

  // Stem & collar ring
  box(ctx, 14, 26, 4, 6, PALETTE.GOLD_COIN);
  box(ctx, 14, 26, 2, 6, PALETTE.PURE_WHITE);
  box(ctx, 12, 28, 8, 2, PALETTE.ACID_YELLOW);

  // Stepped pedestal base
  box(ctx, 9, 32, 14, 3, PALETTE.SILVER_LIGHT);
  box(ctx, 10, 32, 5, 3, PALETTE.PURE_WHITE);
  box(ctx, 7, 35, 18, 5, PALETTE.GOLD_COIN);
  box(ctx, 8, 36, 5, 3, PALETTE.PURE_WHITE);
  box(ctx, 19, 35, 6, 5, PALETTE.GOLD_SHADOW);
  box(ctx, 12, 37, 8, 2, PALETTE.PURE_WHITE); // nameplate plaque

  // Top star glint
  px(ctx, 6, 4, PALETTE.PURE_WHITE);
  px(ctx, 5, 4, PALETTE.ACID_YELLOW);
  px(ctx, 7, 4, PALETTE.ACID_YELLOW);
  px(ctx, 6, 3, PALETTE.ACID_YELLOW);
  px(ctx, 6, 5, PALETTE.ACID_YELLOW);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

export function bakeCollectiblesAndHazards(): CollectibleAndHazardSprites {
  return {
    bitcoinFrames: bakeBitcoinFrames(),
    angryEmojiBob: bakeAngryEmojiBob(),
    angryEmojiShatter: bakeAngryEmojiShatter(),
    autoRickshaw: bakeAutoRickshaw(),
    spiceSacks: bakeSpiceSacks(),
    pedestrianFrames: bakePedestrianFrames(),
    trophyCup: bakeTrophyCup(),
  };
}

// ---------------------------------------------------------------------------
// HUD Icons
// ---------------------------------------------------------------------------

const HEART_MASK: readonly string[] = [
  "..bbbb..bbbb..",
  ".bRRRRbbRRRRb.",
  "bRWWWRRRRDRRRb",
  "bRWWRRRRRRRRRb",
  "bRRRRRRRRRRDRb",
  "bRRRRRRRRRRDRb",
  ".bRRRRRRRRDRb.",
  "..bRRRRRRDRb..",
  "...bRRRRDRb...",
  "....bRRDRb....",
  ".....bRDb.....",
  "......bb......",
];

function bakeHeart(
  variant: "FULL" | "HALF" | "EMPTY" | "CYAN",
): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(16, 14);

  if (variant === "HALF") {
    for (let y = 0; y < HEART_MASK.length; y++) {
      const row = HEART_MASK[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === ".") continue;
        const isLeft = x < 7;
        let color: string = PALETTE.INK_BLACK;
        if (ch === "R" || ch === "D") {
          color = isLeft
            ? ch === "D"
              ? PALETTE.HERO_CRIMSON_DARK
              : PALETTE.HERO_CRIMSON
            : PALETTE.PURE_WHITE;
        } else if (ch === "W") {
          color = PALETTE.PURE_WHITE;
        }
        if (!isLeft && ch === "D") color = PALETTE.SILVER_LIGHT;
        px(ctx, x + 1, y + 1, color);
      }
    }
    return canvas;
  }

  const palMap: Record<string, Record<string, string>> = {
    FULL: {
      b: PALETTE.INK_BLACK,
      R: PALETTE.HERO_CRIMSON,
      D: PALETTE.HERO_CRIMSON_DARK,
      W: PALETTE.PURE_WHITE,
    },
    EMPTY: {
      b: PALETTE.INK_BLACK,
      R: PALETTE.PURE_WHITE,
      D: PALETTE.SILVER_LIGHT,
      W: PALETTE.PURE_WHITE,
    },
    CYAN: {
      b: PALETTE.INK_BLACK,
      R: PALETTE.ELECTRIC_CYAN,
      D: PALETTE.ELECTRIC_CYAN_DIM,
      W: PALETTE.PURE_WHITE,
    },
  };

  drawMatrix(ctx, HEART_MASK, palMap[variant], 1, 1);
  return canvas;
}

function bakeDpadArrow(dir: Direction, active: boolean): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(20, 20);
  const bg = active ? PALETTE.ELECTRIC_CYAN : "#17223B";
  const bevel = active ? PALETTE.PURE_WHITE : PALETTE.ELECTRIC_CYAN_DIM;
  const arrow = active ? PALETTE.PURE_WHITE : PALETTE.ELECTRIC_CYAN;

  // Rounded square button body (pointing UP, then rotated)
  box(ctx, 2, 1, 16, 18, bg);
  box(ctx, 1, 2, 18, 16, bg);
  box(ctx, 3, 2, 14, 1, bevel);
  box(ctx, 3, 17, 14, 1, PALETTE.ELECTRIC_CYAN_DIM);

  // Upward pixel arrow
  const arrowRows = [
    "....AA....",
    "...AAAA...",
    "..AAAAAA..",
    ".AAAAAAAA.",
    "AAAA..AAAA",
    "AAA....AAA",
  ];
  drawMatrix(ctx, arrowRows, { A: arrow }, 5, 6);

  const outlined = addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
  const rotMap: Record<Direction, 0 | 1 | 2 | 3> = {
    UP: 0,
    RIGHT: 1,
    DOWN: 2,
    LEFT: 3,
  };
  return rotateCanvas90(outlined, rotMap[dir]);
}

function bakeSilverButton(glyph: "O" | "SQUARE"): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(22, 22);

  drawEllipse(ctx, 11, 11, 9, 9, PALETTE.SILVER_DARK);
  drawEllipse(ctx, 11, 10, 8, 8, PALETTE.SILVER_LIGHT);
  box(ctx, 7, 3, 8, 2, PALETTE.PURE_WHITE);
  drawEllipse(ctx, 11, 11, 6, 6, PALETTE.SILVER_DARK);
  drawEllipse(ctx, 11, 11, 5, 5, PALETTE.SILVER_LIGHT);

  if (glyph === "O") {
    const oGlyph = [
      "..WWWW..",
      ".W....W.",
      "W......W",
      "W......W",
      "W......W",
      "W......W",
      ".W....W.",
      "..WWWW..",
    ];
    drawMatrix(ctx, oGlyph, { W: PALETTE.PURE_WHITE }, 7, 7);
  } else {
    const sqGlyph = [
      "WWWWWWWW",
      "W......W",
      "W......W",
      "W......W",
      "W......W",
      "W......W",
      "W......W",
      "WWWWWWWW",
    ];
    drawMatrix(ctx, sqGlyph, { W: PALETTE.PURE_WHITE }, 7, 7);
  }

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function bakeRedDiamondPair(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(28, 28);

  const drawDiamond = (cx: number, cy: number): void => {
    const rows = [
      "...R...",
      "..RWR..",
      ".RMMMR.",
      "RMMMMMR",
      ".RMMDR.",
      "..RDR..",
      "...D...",
    ];
    drawMatrix(
      ctx,
      rows,
      {
        R: PALETTE.HERO_CRIMSON,
        M: PALETTE.HOT_MAGENTA,
        D: PALETTE.ARCADE_PINK_SHADOW,
        W: PALETTE.PURE_WHITE,
      },
      cx - 3,
      cy - 3,
    );
  };

  // 2x2 diamond chevron cluster
  drawDiamond(9, 9);
  drawDiamond(19, 9);
  drawDiamond(9, 19);
  drawDiamond(19, 19);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function bakeHouseIcon(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(24, 24);

  // Chimney
  box(ctx, 16, 4, 3, 5, PALETTE.HERO_CRIMSON_DARK);
  // Red pitched roof
  for (let i = 0; i < 8; i++) {
    box(
      ctx,
      11 - i,
      4 + i,
      2 + i * 2,
      1,
      i < 4 ? PALETTE.HERO_CRIMSON : PALETTE.HERO_CRIMSON_DARK,
    );
  }
  box(ctx, 3, 11, 18, 2, PALETTE.HERO_CRIMSON);

  // Yellow pixel house body
  box(ctx, 5, 13, 14, 9, PALETTE.ACID_YELLOW);
  box(ctx, 15, 13, 4, 9, PALETTE.GOLD_COIN);
  // Door & glowing window
  box(ctx, 10, 16, 4, 6, PALETTE.INK_BLACK);
  box(ctx, 11, 17, 2, 5, PALETTE.BAZAAR_TERRACOTTA_DARK);
  box(ctx, 6, 15, 3, 3, PALETTE.ELECTRIC_CYAN);
  px(ctx, 6, 15, PALETTE.PURE_WHITE);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function bakeLightningBolt(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(20, 26);

  const boltMatrix = [
    "......YYYYY..",
    ".....YWYYYY..",
    "....YWWYYY...",
    "...YWWYYY....",
    "..YWWYYY.....",
    ".YWWYYYYYYYY.",
    "YWWYYYYYYYYG.",
    "......YYYYG..",
    ".....YYYYG...",
    "....YYYYG....",
    "...YYYYG.....",
    "..YYYG.......",
    ".YYG.........",
    "YG...........",
  ];
  // Scale 1px cleanly into crisp centered 20x26 bolt
  drawMatrix(
    ctx,
    boltMatrix,
    {
      Y: PALETTE.ACID_YELLOW,
      W: PALETTE.PURE_WHITE,
      G: PALETTE.GOLD_SHADOW,
    },
    3,
    4,
  );
  // Extra length tail for 20x26 silhouette
  box(ctx, 5, 18, 3, 2, PALETTE.ACID_YELLOW);
  box(ctx, 4, 20, 3, 2, PALETTE.GOLD_COIN);
  px(ctx, 4, 22, PALETTE.GOLD_SHADOW);
  // Upper thickness fill
  box(ctx, 9, 2, 5, 2, PALETTE.ACID_YELLOW);
  px(ctx, 9, 3, PALETTE.PURE_WHITE);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function bakeControllerIcon(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(28, 18);

  // White gamepad body & grips
  box(ctx, 5, 4, 18, 8, PALETTE.PURE_WHITE);
  box(ctx, 3, 6, 5, 8, PALETTE.PURE_WHITE);
  box(ctx, 20, 6, 5, 8, PALETTE.PURE_WHITE);
  box(ctx, 2, 10, 4, 5, PALETTE.SILVER_LIGHT);
  box(ctx, 22, 10, 4, 5, PALETTE.SILVER_LIGHT);
  box(ctx, 8, 11, 12, 1, PALETTE.SILVER_LIGHT);

  // Left D-pad cross
  box(ctx, 6, 7, 4, 2, PALETTE.INK_BLACK);
  box(ctx, 7, 6, 2, 4, PALETTE.INK_BLACK);

  // Center select/start pills
  box(ctx, 12, 8, 2, 1, PALETTE.SILVER_DARK);
  box(ctx, 15, 8, 2, 1, PALETTE.SILVER_DARK);

  // Right face buttons
  px(ctx, 20, 6, PALETTE.HERO_CRIMSON);
  px(ctx, 22, 8, PALETTE.ELECTRIC_CYAN);
  px(ctx, 18, 8, PALETTE.HOT_MAGENTA);
  px(ctx, 20, 10, PALETTE.ACID_YELLOW);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

function bakeCoinDigitZero(): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(14, 16);

  drawEllipse(ctx, 7, 8, 5, 6, PALETTE.GOLD_COIN);
  drawEllipse(ctx, 7, 8, 4, 5, PALETTE.ACID_YELLOW);
  drawEllipse(ctx, 7, 8, 3, 4, PALETTE.GOLD_COIN);
  // Crisp inner vertical bar / zero slot
  box(ctx, 6, 5, 2, 6, PALETTE.GOLD_SHADOW);
  box(ctx, 4, 3, 2, 2, PALETTE.PURE_WHITE);
  box(ctx, 10, 6, 1, 5, PALETTE.GOLD_SHADOW);

  return addContourOutline(canvas, PALETTE.INK_BLACK, 1, "4");
}

export function bakeHudIcons(): HudSpriteIcons {
  return {
    heartFull: bakeHeart("FULL"),
    heartHalf: bakeHeart("HALF"),
    heartEmpty: bakeHeart("EMPTY"),
    heartCyan: bakeHeart("CYAN"),
    dpadArrows: {
      UP: {
        normal: bakeDpadArrow("UP", false),
        active: bakeDpadArrow("UP", true),
      },
      DOWN: {
        normal: bakeDpadArrow("DOWN", false),
        active: bakeDpadArrow("DOWN", true),
      },
      LEFT: {
        normal: bakeDpadArrow("LEFT", false),
        active: bakeDpadArrow("LEFT", true),
      },
      RIGHT: {
        normal: bakeDpadArrow("RIGHT", false),
        active: bakeDpadArrow("RIGHT", true),
      },
    },
    silverButtonO: bakeSilverButton("O"),
    silverButtonSquare: bakeSilverButton("SQUARE"),
    redDiamondPair: bakeRedDiamondPair(),
    houseIcon: bakeHouseIcon(),
    lightningBolt: bakeLightningBolt(),
    controllerIcon: bakeControllerIcon(),
    coinDigitZero: bakeCoinDigitZero(),
  };
}
