import { PALETTE, createBenDayPattern } from "./Palette";

export type ShopfrontKind =
  | "SHUTTERED_TERRACOTTA"
  | "TEXTILE_SHOP"
  | "ELECTRONICS_REPAIR"
  | "SWEET_SHOP"
  | "TEA_STALL"
  | "PROVISION_STORE"
  | "HARDWARE_STORE";

export const STOREFRONT_WIDTH = 120;
export const STOREFRONT_HEIGHT = 110;

const SHOPFRONT_KINDS: readonly ShopfrontKind[] = [
  "SHUTTERED_TERRACOTTA",
  "TEXTILE_SHOP",
  "ELECTRONICS_REPAIR",
  "SWEET_SHOP",
  "TEA_STALL",
  "PROVISION_STORE",
  "HARDWARE_STORE",
];

const PIXEL_FONT: Readonly<Record<string, readonly string[]>> = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: [".###", "#...", "#...", "#...", ".###"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: [".###", "#...", "#.##", "#..#", ".###"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
  N: ["#.#", "###", "###", "###", "#.#"],
  O: [".#.", "#.#", "#.#", "#.#", ".#."],
  P: ["##.", "#.#", "##.", "#..", "#.."],
  Q: [".#.", "#.#", "#.#", ".##", "..#"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: [".###", "#...", ".##.", "...#", "###."],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", ".#.", ".#."],
  W: ["#...#", "#...#", "#.#.#", "##.##", "#...#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  " ": ["..", "..", "..", "..", ".."],
};

function createStorefrontCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = STOREFRONT_WIDTH;
  canvas.height = STOREFRONT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to obtain 2D context for StorefrontPainter");
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function outlineRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string = PALETTE.INK_BLACK,
): void {
  px(ctx, x, y, w, h, stroke);
  if (w > 2 && h > 2) {
    px(ctx, x + 1, y + 1, w - 2, h - 2, fill);
  }
}

function fillBenDayOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fgColor: string,
  cellSize = 6,
  dotRadius = 1,
): void {
  const tile = createBenDayPattern(fgColor, null, cellSize, dotRadius);
  if (!tile) return;
  const pattern = ctx.createPattern(tile, "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function measurePixelText(text: string, scale = 1): number {
  const upper = text.toUpperCase();
  let width = 0;
  for (let i = 0; i < upper.length; i++) {
    const glyph = PIXEL_FONT[upper[i]] ?? PIXEL_FONT[" "];
    width += glyph[0].length * scale;
    if (i < upper.length - 1) {
      width += scale;
    }
  }
  return width;
}

function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  shadowColor?: string,
): void {
  const upper = text.toUpperCase();
  let cursorX = Math.floor(x);
  const startY = Math.floor(y);

  for (let i = 0; i < upper.length; i++) {
    const glyph = PIXEL_FONT[upper[i]] ?? PIXEL_FONT[" "];
    const glyphW = glyph[0].length;
    for (let row = 0; row < glyph.length; row++) {
      const line = glyph[row];
      for (let col = 0; col < glyphW; col++) {
        if (line[col] === "#") {
          if (shadowColor) {
            px(
              ctx,
              cursorX + col * scale + 1,
              startY + row * scale + 1,
              scale,
              scale,
              shadowColor,
            );
          }
          px(
            ctx,
            cursorX + col * scale,
            startY + row * scale,
            scale,
            scale,
            color,
          );
        }
      }
    }
    cursorX += (glyphW + 1) * scale;
  }
}

function drawCenteredPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  color: string,
  scale = 1,
  shadowColor?: string,
): void {
  const w = measurePixelText(text, scale);
  drawPixelText(
    ctx,
    text,
    Math.floor(centerX - w / 2),
    y,
    color,
    scale,
    shadowColor,
  );
}

function drawBrickCourses(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  brickColor: string,
  mortarColor: string,
  highlightColor: string,
): void {
  px(ctx, x, y, w, h, brickColor);
  for (let row = 0; row < h; row += 5) {
    px(ctx, x, y + row, w, 1, mortarColor);
    const offset = (Math.floor(row / 5) % 2) * 5;
    for (let col = offset; col < w; col += 10) {
      px(ctx, x + col, y + row, 1, Math.min(5, h - row), mortarColor);
      if (col + 2 < w && row + 1 < h) {
        px(ctx, x + col + 2, y + row + 1, 2, 1, highlightColor);
      }
    }
  }
}

function drawBaseBuildingShell(
  ctx: CanvasRenderingContext2D,
  wallMain: string,
  wallDark: string,
  corniceFill: string,
  sidewalkTone: string,
): void {
  // Backdrop & side border ink
  px(ctx, 0, 0, STOREFRONT_WIDTH, STOREFRONT_HEIGHT, wallMain);
  px(ctx, 0, 0, 1, STOREFRONT_HEIGHT, PALETTE.INK_BLACK);
  px(ctx, STOREFRONT_WIDTH - 1, 0, 1, STOREFRONT_HEIGHT, PALETTE.INK_BLACK);

  // Rooftop parapet & cornice (y = 0..6)
  px(ctx, 1, 0, STOREFRONT_WIDTH - 2, 2, PALETTE.INK_BLACK);
  px(ctx, 1, 2, STOREFRONT_WIDTH - 2, 3, corniceFill);
  px(ctx, 1, 5, STOREFRONT_WIDTH - 2, 2, wallDark);
  px(ctx, 1, 7, STOREFRONT_WIDTH - 2, 1, PALETTE.INK_BLACK);

  // Subtle Ben-Day plaster texture on upper facade
  fillBenDayOverlay(ctx, 2, 8, STOREFRONT_WIDTH - 4, 28, wallDark, 6, 1);

  // Ground-floor outer pilasters
  px(ctx, 1, 36, 9, 66, wallMain);
  px(ctx, 9, 36, 1, 66, PALETTE.INK_BLACK);
  px(ctx, STOREFRONT_WIDTH - 10, 36, 9, 66, wallMain);
  px(ctx, STOREFRONT_WIDTH - 10, 36, 1, 66, PALETTE.INK_BLACK);

  // Sidewalk plinth & curb (y = 102..110)
  px(ctx, 0, 102, STOREFRONT_WIDTH, 1, PALETTE.INK_BLACK);
  px(ctx, 0, 103, STOREFRONT_WIDTH, 5, sidewalkTone);
  px(ctx, 0, 108, STOREFRONT_WIDTH, 2, PALETTE.ASPHALT_DARK);
  for (let x = 8; x < STOREFRONT_WIDTH; x += 20) {
    px(ctx, x, 103, 1, 5, PALETTE.SILVER_DARK);
  }
}

function drawWoodenGridWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glassColor: string,
  frameColor: string = PALETTE.SKIN_SHADOW,
): void {
  outlineRect(ctx, x, y, w, h, frameColor);
  outlineRect(ctx, x + 2, y + 2, w - 4, h - 4, glassColor);
  // Wooden grid mullions
  const midX = x + Math.floor(w / 2);
  px(ctx, midX, y + 2, 2, h - 4, frameColor);
  const row1 = y + Math.floor(h / 3);
  const row2 = y + Math.floor((h * 2) / 3);
  px(ctx, x + 2, row1, w - 4, 1, frameColor);
  px(ctx, x + 2, row2, w - 4, 1, frameColor);
  // Sill
  outlineRect(ctx, x - 1, y + h - 1, w + 2, 3, PALETTE.KHAKI_SHADOW);
}

function drawSignboardFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bgColor: string,
  borderColor: string,
): void {
  outlineRect(ctx, x, y, w, h, borderColor);
  outlineRect(ctx, x + 2, y + 2, w - 4, h - 4, bgColor);
  // Mounting brackets
  px(ctx, x + 4, y - 2, 2, 2, PALETTE.INK_BLACK);
  px(ctx, x + w - 6, y - 2, 2, 2, PALETTE.INK_BLACK);
}

function drawBurlapSack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  contentsColor?: string,
): void {
  outlineRect(ctx, x, y + 2, w, h - 2, PALETTE.BAZAAR_MARIGOLD);
  px(ctx, x + 1, y + h - 4, w - 2, 3, PALETTE.KHAKI_SHADOW);
  // Burlap weave dots
  for (let sy = y + 4; sy < y + h - 3; sy += 3) {
    for (let sx = x + 2; sx < x + w - 2; sx += 3) {
      px(ctx, sx, sy, 1, 1, PALETTE.KHAKI_SHADOW);
    }
  }
  if (contentsColor) {
    // Open rolled rim showing grain/spices
    outlineRect(ctx, x + 1, y, w - 2, 4, PALETTE.KHAKI_SHORTS);
    px(ctx, x + 2, y + 1, w - 4, 2, contentsColor);
  } else {
    // Tied neck
    px(ctx, x + Math.floor(w / 2) - 2, y, 4, 3, PALETTE.KHAKI_SHADOW);
    px(ctx, x + Math.floor(w / 2) - 3, y + 2, 6, 1, PALETTE.INK_BLACK);
  }
}

function paintShutteredTerracotta(ctx: CanvasRenderingContext2D): void {
  drawBrickCourses(
    ctx,
    0,
    8,
    STOREFRONT_WIDTH,
    94,
    PALETTE.BAZAAR_TERRACOTTA,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
    PALETTE.EMOJI_ORANGE,
  );
  drawBaseBuildingShell(
    ctx,
    PALETTE.BAZAAR_TERRACOTTA,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
    PALETTE.BAZAAR_MARIGOLD,
    PALETTE.SILVER_DARK,
  );
  // Restore brick facade on upper story over shell base
  drawBrickCourses(
    ctx,
    2,
    8,
    STOREFRONT_WIDTH - 4,
    29,
    PALETTE.BAZAAR_TERRACOTTA,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
    PALETTE.BAZAAR_MARIGOLD,
  );
  fillBenDayOverlay(
    ctx,
    2,
    8,
    STOREFRONT_WIDTH - 4,
    29,
    PALETTE.INK_BLACK,
    8,
    1,
  );

  // Upper wooden balcony & shuttered window (y = 11..37)
  // Recessed upper window behind balcony
  outlineRect(ctx, 43, 10, 34, 20, PALETTE.SKIN_SHADOW);
  px(ctx, 45, 12, 30, 16, PALETTE.DARK_PURPLE);
  // Open wooden window shutters flanking left & right
  outlineRect(ctx, 36, 11, 7, 18, PALETTE.KHAKI_SHADOW);
  outlineRect(ctx, 77, 11, 7, 18, PALETTE.KHAKI_SHADOW);
  for (let ly = 13; ly < 27; ly += 3) {
    px(ctx, 37, ly, 5, 1, PALETTE.SKIN_SHADOW);
    px(ctx, 78, ly, 5, 1, PALETTE.SKIN_SHADOW);
  }
  // Wooden balcony ledge & turned balusters
  outlineRect(ctx, 24, 23, 72, 3, PALETTE.SKIN_SHADOW);
  px(ctx, 25, 24, 70, 1, PALETTE.KHAKI_SHORTS);
  outlineRect(ctx, 22, 34, 76, 4, PALETTE.SKIN_SHADOW);
  for (let bx = 26; bx <= 92; bx += 5) {
    px(ctx, bx, 26, 2, 8, PALETTE.KHAKI_SHADOW);
    px(ctx, bx + 2, 26, 1, 8, PALETTE.INK_BLACK);
  }

  // Lintel beam above shutter
  outlineRect(ctx, 10, 38, 100, 10, PALETTE.BAZAAR_TERRACOTTA_DARK);
  px(ctx, 12, 40, 96, 6, PALETTE.BAZAAR_CREAM);
  drawCenteredPixelText(
    ctx,
    "CLOSED",
    60,
    41,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
    1,
  );

  // Recessed corrugated metal rolling shutter (x=13..107, y=49..102)
  outlineRect(ctx, 12, 48, 96, 54, PALETTE.INK_BLACK);
  px(ctx, 14, 50, 92, 50, PALETTE.ASPHALT_DARK);
  // Shutter hood box
  outlineRect(ctx, 13, 49, 94, 7, PALETTE.SILVER_DARK);
  px(ctx, 14, 50, 92, 2, PALETTE.SILVER_LIGHT);
  // Horizontal corrugated ribs
  for (let ry = 57; ry < 98; ry += 4) {
    px(ctx, 14, ry, 92, 1, PALETTE.SILVER_DARK);
    px(ctx, 14, ry + 1, 92, 1, PALETTE.ASPHALT_STRIPE);
    px(ctx, 14, ry + 2, 92, 2, PALETTE.INK_BLACK);
  }
  // Subtle halftone grime & terracotta dust at bottom
  fillBenDayOverlay(ctx, 14, 84, 92, 14, PALETTE.BAZAAR_TERRACOTTA_DARK, 6, 1);
  // Bottom lock rail & twin brass padlocks
  outlineRect(ctx, 14, 97, 92, 4, PALETTE.SILVER_DARK);
  px(ctx, 15, 98, 90, 1, PALETTE.SILVER_LIGHT);
  for (const lx of [28, 86]) {
    outlineRect(ctx, lx, 98, 5, 5, PALETTE.GOLD_COIN);
    px(ctx, lx + 1, 96, 3, 2, PALETTE.SILVER_LIGHT);
  }
}

function paintTextileShop(ctx: CanvasRenderingContext2D): void {
  drawBaseBuildingShell(
    ctx,
    PALETTE.BAZAAR_CREAM,
    PALETTE.KHAKI_SHADOW,
    PALETTE.ARCADE_PINK,
    PALETTE.SILVER_LIGHT,
  );

  // Two upper-story windows with decorative arches
  drawWoodenGridWindow(
    ctx,
    16,
    12,
    26,
    20,
    PALETTE.ASPHALT_STRIPE,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
  );
  drawWoodenGridWindow(
    ctx,
    78,
    12,
    26,
    20,
    PALETTE.ASPHALT_STRIPE,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
  );
  // Center decorative medallion
  outlineRect(ctx, 54, 14, 12, 12, PALETTE.BAZAAR_TEAL);
  px(ctx, 57, 17, 6, 6, PALETTE.GOLD_COIN);

  // Pink/magenta & cyan signboard reading "TEXTILE SHOP"
  drawSignboardFrame(
    ctx,
    6,
    35,
    108,
    16,
    PALETTE.HOT_MAGENTA,
    PALETTE.ELECTRIC_CYAN,
  );
  px(ctx, 8, 37, 104, 1, PALETTE.PURE_WHITE);
  drawCenteredPixelText(
    ctx,
    "TEXTILE SHOP",
    60,
    38,
    PALETTE.PURE_WHITE,
    2,
    PALETTE.INK_BLACK,
  );

  // Storefront bay interior (warm lit boutique)
  outlineRect(ctx, 10, 52, 100, 50, PALETTE.DARK_PURPLE);
  px(ctx, 12, 54, 96, 46, PALETTE.ASPHALT_STRIPE);
  // Interior tube light glow
  px(ctx, 18, 54, 84, 3, PALETTE.PURE_WHITE);
  px(ctx, 16, 57, 88, 2, PALETTE.ELECTRIC_CYAN);

  // Display hanging bar
  px(ctx, 12, 60, 96, 2, PALETTE.SILVER_LIGHT);

  // Colorful hanging sarees (magenta, yellow, cyan, teal)
  const sareeSpecs: ReadonlyArray<{
    x: number;
    main: string;
    dark: string;
    zari: string;
  }> = [
    {
      x: 16,
      main: PALETTE.HOT_MAGENTA,
      dark: PALETTE.ARCADE_PINK_SHADOW,
      zari: PALETTE.GOLD_COIN,
    },
    {
      x: 38,
      main: PALETTE.ACID_YELLOW,
      dark: PALETTE.GOLD_SHADOW,
      zari: PALETTE.HERO_CRIMSON,
    },
    {
      x: 60,
      main: PALETTE.ELECTRIC_CYAN,
      dark: PALETTE.ELECTRIC_CYAN_DIM,
      zari: PALETTE.GOLD_COIN,
    },
    {
      x: 82,
      main: PALETTE.BAZAAR_TEAL,
      dark: PALETTE.BAZAAR_BLUE_BRICK_DARK,
      zari: PALETTE.ACID_YELLOW,
    },
  ];

  for (const saree of sareeSpecs) {
    // Hanger hook
    px(ctx, saree.x + 8, 59, 3, 2, PALETTE.SILVER_LIGHT);
    // Draped saree body
    outlineRect(ctx, saree.x, 62, 18, 30, saree.main);
    // Vertical pleat folds
    px(ctx, saree.x + 4, 63, 2, 27, saree.dark);
    px(ctx, saree.x + 10, 63, 2, 27, saree.dark);
    px(ctx, saree.x + 14, 63, 2, 27, PALETTE.PURE_WHITE);
    // Zari pallu border at bottom
    px(ctx, saree.x + 1, 86, 16, 4, saree.zari);
    px(ctx, saree.x + 1, 88, 16, 1, PALETTE.INK_BLACK);
  }

  // Lower counter with folded silk stacks
  outlineRect(ctx, 14, 93, 92, 9, PALETTE.KHAKI_SHORTS);
  px(ctx, 15, 94, 90, 2, PALETTE.BAZAAR_CREAM);
  px(ctx, 22, 91, 14, 3, PALETTE.ARCADE_PINK);
  px(ctx, 50, 91, 16, 3, PALETTE.GOLD_COIN);
  px(ctx, 80, 91, 14, 3, PALETTE.ELECTRIC_CYAN);
}

function paintElectronicsRepair(ctx: CanvasRenderingContext2D): void {
  drawBaseBuildingShell(
    ctx,
    PALETTE.BAZAAR_BLUE_BRICK,
    PALETTE.BAZAAR_BLUE_BRICK_DARK,
    PALETTE.SILVER_LIGHT,
    PALETTE.SILVER_DARK,
  );
  // Blue brick facade (#4E67B8 / #2D3F7A) on upper wall & pilasters
  drawBrickCourses(
    ctx,
    2,
    8,
    STOREFRONT_WIDTH - 4,
    27,
    PALETTE.BAZAAR_BLUE_BRICK,
    PALETTE.BAZAAR_BLUE_BRICK_DARK,
    PALETTE.NAVY_TEE_SPECKLE,
  );
  drawBrickCourses(
    ctx,
    1,
    51,
    8,
    51,
    PALETTE.BAZAAR_BLUE_BRICK,
    PALETTE.BAZAAR_BLUE_BRICK_DARK,
    PALETTE.NAVY_TEE_SPECKLE,
  );
  drawBrickCourses(
    ctx,
    STOREFRONT_WIDTH - 9,
    51,
    8,
    51,
    PALETTE.BAZAAR_BLUE_BRICK,
    PALETTE.BAZAAR_BLUE_BRICK_DARK,
    PALETTE.NAVY_TEE_SPECKLE,
  );

  // Wooden-grid upper windows
  drawWoodenGridWindow(
    ctx,
    16,
    11,
    28,
    21,
    PALETTE.NAVY_TEE,
    PALETTE.SKIN_SHADOW,
  );
  drawWoodenGridWindow(
    ctx,
    76,
    11,
    28,
    21,
    PALETTE.NAVY_TEE,
    PALETTE.SKIN_SHADOW,
  );
  // Exterior AC/antenna detail between windows
  outlineRect(ctx, 52, 16, 16, 12, PALETTE.SILVER_LIGHT);
  px(ctx, 55, 19, 10, 6, PALETTE.SILVER_DARK);

  // Crisp white/cyan signboard "ELECTRONICS REPAIR"
  drawSignboardFrame(
    ctx,
    5,
    35,
    110,
    15,
    PALETTE.PURE_WHITE,
    PALETTE.ELECTRIC_CYAN,
  );
  px(ctx, 7, 37, 106, 2, PALETTE.ELECTRIC_CYAN_DIM);
  drawCenteredPixelText(
    ctx,
    "ELECTRONICS REPAIR",
    60,
    41,
    PALETTE.INK_BLACK,
    1,
  );

  // Workshop bay interior
  outlineRect(ctx, 10, 51, 100, 51, PALETTE.ASPHALT_DARK);
  px(ctx, 12, 53, 96, 47, PALETTE.DARK_PURPLE);
  // Back wall shelf with radios/circuit boards
  px(ctx, 16, 61, 88, 2, PALETTE.KHAKI_SHADOW);
  outlineRect(ctx, 20, 54, 14, 7, PALETTE.SILVER_DARK);
  px(ctx, 22, 56, 6, 3, PALETTE.NEON_LIME);
  outlineRect(ctx, 44, 55, 18, 6, PALETTE.NAVY_TEE);
  px(ctx, 47, 57, 12, 2, PALETTE.ELECTRIC_CYAN);
  outlineRect(ctx, 74, 54, 16, 7, PALETTE.GOLD_SHADOW);
  px(ctx, 77, 56, 4, 3, PALETTE.ACID_YELLOW);

  // Red counter (#E62020)
  outlineRect(ctx, 14, 81, 92, 20, PALETTE.HERO_CRIMSON);
  px(ctx, 15, 82, 90, 3, PALETTE.PURE_WHITE);
  px(ctx, 15, 95, 90, 5, PALETTE.HERO_CRIMSON_DARK);
  fillBenDayOverlay(ctx, 16, 86, 88, 9, PALETTE.HERO_CRIMSON_DARK, 6, 1);

  // Pixel CRT TV on left/center of red counter
  // Rabbit-ear antenna
  px(ctx, 28, 63, 1, 5, PALETTE.SILVER_LIGHT);
  px(ctx, 35, 63, 1, 5, PALETTE.SILVER_LIGHT);
  px(ctx, 31, 67, 2, 2, PALETTE.INK_BLACK);
  // CRT housing & glowing cyan screen
  outlineRect(ctx, 20, 68, 24, 15, PALETTE.SILVER_DARK);
  outlineRect(ctx, 22, 70, 15, 11, PALETTE.ELECTRIC_CYAN);
  px(ctx, 24, 72, 11, 2, PALETTE.PURE_WHITE);
  px(ctx, 24, 76, 8, 2, PALETTE.ELECTRIC_CYAN_DIM);
  // Knobs & speaker grille
  px(ctx, 39, 71, 2, 2, PALETTE.INK_BLACK);
  px(ctx, 39, 75, 2, 2, PALETTE.HERO_CRIMSON);
  px(ctx, 39, 79, 3, 2, PALETTE.SILVER_LIGHT);

  // Diagnostic equipment (oscilloscope + multimeter + coiled cables) on right of counter
  outlineRect(ctx, 52, 69, 24, 13, PALETTE.SILVER_LIGHT);
  outlineRect(ctx, 54, 71, 12, 8, PALETTE.ASPHALT_DARK);
  // Green oscilloscope sine trace
  px(ctx, 55, 75, 2, 1, PALETTE.NEON_LIME);
  px(ctx, 57, 73, 2, 2, PALETTE.NEON_LIME);
  px(ctx, 59, 76, 2, 2, PALETTE.NEON_LIME);
  px(ctx, 61, 73, 2, 2, PALETTE.NEON_LIME);
  px(ctx, 63, 75, 2, 1, PALETTE.NEON_LIME);
  // Diagnostic LEDs & dials
  px(ctx, 69, 72, 2, 2, PALETTE.HERO_CRIMSON);
  px(ctx, 72, 72, 2, 2, PALETTE.ACID_YELLOW);
  px(ctx, 69, 76, 4, 3, PALETTE.INK_BLACK);
  // Multimeter + soldering unit
  outlineRect(ctx, 82, 73, 14, 9, PALETTE.ACID_YELLOW);
  px(ctx, 84, 75, 10, 3, PALETTE.SILVER_LIGHT);
  px(ctx, 87, 79, 4, 2, PALETTE.INK_BLACK);
  // Hanging diagnostic cable
  px(ctx, 77, 81, 2, 6, PALETTE.HERO_CRIMSON);
  px(ctx, 79, 86, 4, 2, PALETTE.ELECTRIC_CYAN);
}

function drawScallopedAwning(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  px(ctx, x, y, w, h - 3, PALETTE.HERO_CRIMSON);
  px(ctx, x, y, w, 1, PALETTE.INK_BLACK);
  for (let sx = x; sx < x + w; sx += 10) {
    px(ctx, sx + 5, y + 1, 5, h - 4, PALETTE.HERO_CRIMSON_DARK);
    px(ctx, sx + 4, y + 1, 1, h - 4, PALETTE.BAZAAR_CREAM);
    // Scalloped hem
    px(ctx, sx, y + h - 3, 9, 3, PALETTE.HERO_CRIMSON);
    px(ctx, sx + 1, y + h, 7, 1, PALETTE.INK_BLACK);
    px(ctx, sx + 2, y + h - 2, 5, 1, PALETTE.ARCADE_PINK);
  }
}

function drawMarigoldToran(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  baseY: number,
): void {
  const spans = 3;
  const spanW = (endX - startX) / spans;
  for (let s = 0; s < spans; s++) {
    const sx = startX + s * spanW;
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const fx = Math.floor(sx + t * spanW);
      const sag = Math.round(Math.sin(t * Math.PI) * 7);
      const fy = baseY + sag;
      // Mango leaf accents near knots
      if (i <= 2 || i >= 12) {
        px(ctx, fx, fy - 1, 2, 3, PALETTE.BAZAAR_LEAF_GREEN);
      }
      const flowerColor =
        i % 3 === 0
          ? PALETTE.ARCADE_PINK
          : i % 2 === 0
            ? PALETTE.BAZAAR_MARIGOLD_BRIGHT
            : PALETTE.ACID_YELLOW;
      px(ctx, fx, fy, 3, 3, flowerColor);
      px(ctx, fx + 1, fy + 1, 1, 1, PALETTE.EMOJI_ORANGE_DARK);
    }
  }
}

function drawLaddooPyramid(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  color: string,
  highlight: string,
): void {
  // Gold serving tray
  px(ctx, centerX - 9, baseY, 18, 2, PALETTE.GOLD_SHADOW);
  // 3 rows of laddoos: 4, 3, 2, 1
  const rows = [4, 3, 2, 1];
  for (let r = 0; r < rows.length; r++) {
    const count = rows[r];
    const rowY = baseY - (r + 1) * 3;
    const rowStartX = centerX - count * 2;
    for (let c = 0; c < count; c++) {
      const lx = rowStartX + c * 4;
      px(ctx, lx, rowY, 3, 3, color);
      px(ctx, lx, rowY, 1, 1, highlight);
    }
  }
}

function paintSweetShop(ctx: CanvasRenderingContext2D): void {
  drawBaseBuildingShell(
    ctx,
    PALETTE.BAZAAR_CREAM,
    PALETTE.BAZAAR_MARIGOLD,
    PALETTE.EMOJI_ORANGE,
    PALETTE.KHAKI_SHORTS,
  );

  // Upper cornice & decorative sweet-shop signboard
  drawSignboardFrame(
    ctx,
    18,
    12,
    84,
    15,
    PALETTE.BAZAAR_MARIGOLD_BRIGHT,
    PALETTE.HERO_CRIMSON,
  );
  drawCenteredPixelText(
    ctx,
    "SWEETS",
    60,
    15,
    PALETTE.PURE_WHITE,
    2,
    PALETTE.HERO_CRIMSON_DARK,
  );

  // Warm lit interior behind awning
  outlineRect(ctx, 10, 48, 100, 54, PALETTE.EMOJI_ORANGE_DARK);
  px(ctx, 12, 50, 96, 50, PALETTE.BAZAAR_CREAM);
  fillBenDayOverlay(ctx, 12, 50, 96, 50, PALETTE.BAZAAR_MARIGOLD, 8, 1);

  // Interior framed pictures on back wall
  for (const fx of [24, 52, 80]) {
    outlineRect(ctx, fx, 54, 16, 13, PALETTE.GOLD_COIN);
    px(ctx, fx + 2, 56, 12, 9, PALETTE.ARCADE_PINK_SHADOW);
    px(ctx, fx + 5, 58, 6, 5, PALETTE.GOLD_COIN);
    px(ctx, fx + 7, 59, 2, 3, PALETTE.PURE_WHITE);
  }

  // Multi-tier glass/brass sweet display shelves (y=70..95)
  outlineRect(ctx, 15, 70, 90, 26, PALETTE.GOLD_SHADOW);
  px(ctx, 17, 72, 86, 10, PALETTE.SILVER_LIGHT);
  px(ctx, 17, 84, 86, 10, PALETTE.SILVER_LIGHT);

  // Stacked pink, white, and golden laddoo pyramids
  drawLaddooPyramid(ctx, 30, 81, PALETTE.ARCADE_PINK, PALETTE.PURE_WHITE);
  drawLaddooPyramid(ctx, 60, 81, PALETTE.PURE_WHITE, PALETTE.BAZAAR_CREAM);
  drawLaddooPyramid(ctx, 90, 81, PALETTE.GOLD_COIN, PALETTE.ACID_YELLOW);

  drawLaddooPyramid(ctx, 30, 93, PALETTE.GOLD_COIN, PALETTE.ACID_YELLOW);
  drawLaddooPyramid(ctx, 60, 93, PALETTE.ARCADE_PINK, PALETTE.PURE_WHITE);
  drawLaddooPyramid(ctx, 90, 93, PALETTE.BAZAAR_CREAM, PALETTE.PURE_WHITE);

  // Crimson scalloped awning (#E62020)
  drawScallopedAwning(ctx, 4, 32, 112, 14);

  // Drooping orange/pink marigold flower garlands (double-draped torans + side pillars matching Ref 06)
  drawMarigoldToran(ctx, 12, 108, 46);
  drawMarigoldToran(ctx, 16, 104, 51);
  for (let gy = 48; gy <= 84; gy += 4) {
    px(
      ctx,
      13,
      gy,
      3,
      3,
      gy % 8 === 0 ? PALETTE.BAZAAR_MARIGOLD_BRIGHT : PALETTE.ACID_YELLOW,
    );
    px(
      ctx,
      104,
      gy,
      3,
      3,
      gy % 8 === 0 ? PALETTE.BAZAAR_MARIGOLD_BRIGHT : PALETTE.ACID_YELLOW,
    );
  }

  // Sidewalk spice & berry baskets in front
  const baskets: ReadonlyArray<{ x: number; fill: string }> = [
    { x: 12, fill: PALETTE.HERO_CRIMSON },
    { x: 30, fill: PALETTE.ACID_YELLOW },
    { x: 76, fill: PALETTE.ARCADE_PINK },
    { x: 94, fill: PALETTE.BAZAAR_LEAF_GREEN },
  ];
  for (const b of baskets) {
    outlineRect(ctx, b.x, 96, 14, 9, PALETTE.BAZAAR_MARIGOLD);
    px(ctx, b.x + 2, 99, 10, 4, PALETTE.KHAKI_SHADOW);
    px(ctx, b.x + 2, 94, 10, 4, b.fill);
    px(ctx, b.x + 4, 93, 6, 2, b.fill);
  }
}

function paintTeaStall(ctx: CanvasRenderingContext2D): void {
  drawBaseBuildingShell(
    ctx,
    PALETTE.BAZAAR_CREAM,
    PALETTE.KHAKI_SHADOW,
    PALETTE.BAZAAR_TERRACOTTA,
    PALETTE.KHAKI_SHORTS,
  );

  // Upper wall signage
  drawSignboardFrame(
    ctx,
    42,
    14,
    68,
    15,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
    PALETTE.GOLD_COIN,
  );
  drawCenteredPixelText(ctx, "TEA STALL", 76, 19, PALETTE.ACID_YELLOW, 1);

  // Corrugated tin lean-to canopy on stall
  outlineRect(ctx, 28, 34, 86, 10, PALETTE.SILVER_DARK);
  for (let x = 32; x < 112; x += 6) {
    px(ctx, x, 35, 2, 8, PALETTE.SILVER_LIGHT);
  }

  // Warm roadside stall interior
  outlineRect(ctx, 30, 44, 80, 58, PALETTE.EMOJI_ORANGE_DARK);
  px(ctx, 32, 46, 76, 54, PALETTE.SKIN_SHADOW);
  // Warm hanging bulb glow
  px(ctx, 72, 46, 2, 4, PALETTE.INK_BLACK);
  px(ctx, 70, 50, 6, 5, PALETTE.ACID_YELLOW);
  px(ctx, 71, 51, 4, 3, PALETTE.PURE_WHITE);

  // Wooden tea counter
  outlineRect(ctx, 32, 74, 76, 27, PALETTE.BAZAAR_TERRACOTTA_DARK);
  px(ctx, 32, 74, 76, 3, PALETTE.BAZAAR_MARIGOLD);

  // Brass samovar urn on counter
  outlineRect(ctx, 40, 56, 16, 18, PALETTE.GOLD_COIN);
  px(ctx, 42, 58, 3, 14, PALETTE.PURE_WHITE);
  px(ctx, 51, 58, 3, 14, PALETTE.GOLD_SHADOW);
  // Domed lid + chimney + tap
  outlineRect(ctx, 42, 53, 12, 4, PALETTE.GOLD_SHADOW);
  px(ctx, 46, 50, 4, 3, PALETTE.GOLD_COIN);
  px(ctx, 56, 68, 4, 2, PALETTE.GOLD_COIN);
  // Rising pixel steam wisps
  px(ctx, 46, 46, 2, 2, PALETTE.PURE_WHITE);
  px(ctx, 48, 43, 2, 2, PALETTE.SILVER_LIGHT);

  // Stacked tea glasses (pyramid on counter)
  for (let gx = 66; gx <= 82; gx += 5) {
    outlineRect(ctx, gx, 69, 4, 5, PALETTE.ELECTRIC_CYAN);
    px(ctx, gx + 1, 70, 2, 3, PALETTE.PURE_WHITE);
  }
  for (let gx = 68; gx <= 78; gx += 5) {
    outlineRect(ctx, gx, 64, 4, 5, PALETTE.ELECTRIC_CYAN);
  }
  // Biscuit jar
  outlineRect(ctx, 92, 64, 10, 10, PALETTE.SILVER_LIGHT);
  px(ctx, 94, 67, 6, 5, PALETTE.BAZAAR_MARIGOLD);
  px(ctx, 93, 62, 8, 2, PALETTE.HERO_CRIMSON);

  // Wooden bench out front (y=92..105)
  outlineRect(ctx, 46, 93, 56, 4, PALETTE.BAZAAR_MARIGOLD);
  px(ctx, 47, 94, 54, 1, PALETTE.KHAKI_SHORTS);
  px(ctx, 50, 97, 4, 8, PALETTE.SKIN_SHADOW);
  px(ctx, 94, 97, 4, 8, PALETTE.SKIN_SHADOW);

  // Lush green pixelated roadside tree (#2D8B4E) on left side
  // Trunk & roots
  outlineRect(ctx, 9, 46, 12, 58, PALETTE.SKIN_SHADOW);
  px(ctx, 11, 48, 3, 54, PALETTE.KHAKI_SHADOW);
  px(ctx, 17, 44, 5, 10, PALETTE.SKIN_SHADOW);
  // Layered leafy pixel canopy
  const canopyBlobs: ReadonlyArray<
    readonly [number, number, number, number, string]
  > = [
    [1, 6, 36, 26, PALETTE.BAZAAR_TEAL],
    [4, 2, 32, 22, PALETTE.BAZAAR_LEAF_GREEN],
    [16, 12, 28, 22, PALETTE.BAZAAR_LEAF_GREEN],
    [0, 18, 26, 20, PALETTE.BAZAAR_LEAF_GREEN],
    [7, 7, 14, 10, PALETTE.NEON_LIME],
    [22, 15, 12, 8, PALETTE.NEON_LIME],
  ];
  for (const [cx, cy, cw, ch, col] of canopyBlobs) {
    px(ctx, cx, cy, cw, ch, col);
  }
  fillBenDayOverlay(ctx, 2, 4, 38, 34, PALETTE.INK_BLACK, 6, 1);
}

function paintProvisionStore(ctx: CanvasRenderingContext2D): void {
  drawBaseBuildingShell(
    ctx,
    PALETTE.BAZAAR_CREAM,
    PALETTE.KHAKI_SHADOW,
    PALETTE.BAZAAR_TEAL,
    PALETTE.SILVER_LIGHT,
  );

  // Upper louvered vent window
  drawWoodenGridWindow(
    ctx,
    42,
    12,
    36,
    18,
    PALETTE.BAZAAR_TEAL,
    PALETTE.BAZAAR_TERRACOTTA_DARK,
  );

  // Teal signboard & fascia (#2A9D8F)
  drawSignboardFrame(
    ctx,
    8,
    34,
    104,
    15,
    PALETTE.BAZAAR_TEAL,
    PALETTE.PURE_WHITE,
  );
  drawCenteredPixelText(
    ctx,
    "PROVISION STORE",
    60,
    39,
    PALETTE.PURE_WHITE,
    1,
    PALETTE.INK_BLACK,
  );

  // Shop bay with teal door & trim (#2A9D8F)
  outlineRect(ctx, 10, 50, 100, 52, PALETTE.BAZAAR_TEAL);
  px(ctx, 13, 53, 94, 47, PALETTE.DARK_PURPLE);
  // Paneled teal door on left side
  outlineRect(ctx, 14, 54, 22, 47, PALETTE.BAZAAR_TEAL);
  outlineRect(ctx, 17, 58, 16, 16, PALETTE.BAZAAR_BLUE_BRICK_DARK);
  outlineRect(ctx, 17, 78, 16, 18, PALETTE.BAZAAR_BLUE_BRICK_DARK);

  // Interior shelves with spice jars
  px(ctx, 40, 65, 62, 2, PALETTE.KHAKI_SHADOW);
  px(ctx, 40, 78, 62, 2, PALETTE.KHAKI_SHADOW);
  for (let jx = 44; jx < 96; jx += 9) {
    px(ctx, jx, 59, 6, 6, PALETTE.BAZAAR_MARIGOLD_BRIGHT);
    px(ctx, jx + 1, 72, 6, 6, PALETTE.HERO_CRIMSON);
  }

  // Hanging colorful sachet strips along front beam
  const stripColors = [
    PALETTE.HERO_CRIMSON,
    PALETTE.ACID_YELLOW,
    PALETTE.HOT_MAGENTA,
    PALETTE.ELECTRIC_CYAN,
    PALETTE.NEON_LIME,
  ];
  for (let s = 0; s < stripColors.length; s++) {
    const sx = 42 + s * 10;
    for (let sy = 52; sy < 78; sy += 6) {
      outlineRect(
        ctx,
        sx,
        sy,
        6,
        5,
        stripColors[(s + Math.floor(sy / 6)) % stripColors.length],
      );
    }
  }

  // Hanging yellow banana bunches
  for (const bx of [88, 98]) {
    px(ctx, bx + 2, 51, 2, 4, PALETTE.SKIN_SHADOW);
    for (let b = 0; b < 4; b++) {
      px(ctx, bx + b * 2, 55 + b, 3, 8, PALETTE.ACID_YELLOW);
      px(ctx, bx + b * 2 + 1, 61 + b, 2, 2, PALETTE.GOLD_SHADOW);
    }
  }

  // Woven burlap sacks (#D99B52) outside entrance
  drawBurlapSack(ctx, 14, 86, 16, 18, PALETTE.PURE_WHITE);
  drawBurlapSack(ctx, 32, 88, 15, 16, PALETTE.EMOJI_ORANGE);
  drawBurlapSack(ctx, 49, 89, 14, 15, PALETTE.ACID_YELLOW);

  // Blue water bottles & 20L cans on right threshold
  outlineRect(ctx, 72, 84, 14, 19, PALETTE.BAZAAR_BLUE_BRICK);
  px(ctx, 74, 86, 4, 14, PALETTE.ELECTRIC_CYAN);
  px(ctx, 76, 81, 6, 3, PALETTE.PURE_WHITE);

  outlineRect(ctx, 88, 84, 14, 19, PALETTE.BAZAAR_BLUE_BRICK);
  px(ctx, 90, 86, 4, 14, PALETTE.ELECTRIC_CYAN);
  px(ctx, 92, 81, 6, 3, PALETTE.PURE_WHITE);
}

function paintHardwareStore(ctx: CanvasRenderingContext2D): void {
  drawBaseBuildingShell(
    ctx,
    PALETTE.SILVER_LIGHT,
    PALETTE.SILVER_DARK,
    PALETTE.HERO_CRIMSON,
    PALETTE.SILVER_DARK,
  );
  // Industrial weathered upper concrete & grille window
  drawWoodenGridWindow(
    ctx,
    20,
    12,
    80,
    18,
    PALETTE.ASPHALT_DARK,
    PALETTE.SILVER_DARK,
  );

  // Signboard reading "HARDWARE STORE" (designed so mirrorX mirrors to "EROTS ERAWDRAH")
  drawSignboardFrame(
    ctx,
    6,
    34,
    108,
    16,
    PALETTE.ACID_YELLOW,
    PALETTE.HERO_CRIMSON,
  );
  // Left wrench badge & right nut badge
  px(ctx, 10, 39, 4, 6, PALETTE.INK_BLACK);
  px(ctx, 106, 40, 4, 4, PALETTE.INK_BLACK);
  drawCenteredPixelText(ctx, "HARDWARE STORE", 60, 39, PALETTE.INK_BLACK, 1);

  // Dark workshop bay interior
  outlineRect(ctx, 10, 51, 100, 51, PALETTE.INK_BLACK);
  px(ctx, 12, 53, 96, 47, PALETTE.ASPHALT_DARK);

  // Tool pegboard on back wall
  outlineRect(ctx, 16, 55, 88, 30, PALETTE.KHAKI_SHADOW);
  fillBenDayOverlay(ctx, 17, 56, 86, 28, PALETTE.INK_BLACK, 4, 1);

  // Hanging wrenches inside workshop
  for (let wx = 22; wx <= 64; wx += 10) {
    // Wrench head
    px(ctx, wx, 58, 5, 4, PALETTE.SILVER_LIGHT);
    px(ctx, wx + 2, 58, 1, 2, PALETTE.KHAKI_SHADOW);
    // Wrench shaft
    px(ctx, wx + 1, 62, 3, 14, PALETTE.SILVER_LIGHT);
    px(ctx, wx + 3, 62, 1, 14, PALETTE.SILVER_DARK);
    // Bottom jaw
    px(ctx, wx, 76, 5, 3, PALETTE.SILVER_LIGHT);
  }
  // Hanging hand saw & hammer on right side of pegboard
  px(ctx, 78, 59, 6, 5, PALETTE.HERO_CRIMSON);
  px(ctx, 79, 64, 5, 16, PALETTE.SILVER_LIGHT);
  px(ctx, 90, 60, 8, 4, PALETTE.SILVER_DARK);
  px(ctx, 93, 64, 2, 15, PALETTE.BAZAAR_MARIGOLD);

  // Workshop counter
  outlineRect(ctx, 32, 86, 68, 15, PALETTE.BAZAAR_BLUE_BRICK_DARK);
  px(ctx, 33, 87, 66, 2, PALETTE.SILVER_LIGHT);

  // Shovel leaning outside entrance on left
  px(ctx, 17, 62, 2, 28, PALETTE.BAZAAR_MARIGOLD);
  px(ctx, 15, 60, 6, 3, PALETTE.HERO_CRIMSON);
  outlineRect(ctx, 14, 90, 8, 11, PALETTE.SILVER_LIGHT);
  px(ctx, 15, 96, 6, 4, PALETTE.SILVER_DARK);

  // Burlap sacks outside entrance on right
  drawBurlapSack(ctx, 74, 87, 15, 17);
  drawBurlapSack(ctx, 91, 89, 14, 15);
}

const PAINTERS: Readonly<
  Record<ShopfrontKind, (ctx: CanvasRenderingContext2D) => void>
> = {
  SHUTTERED_TERRACOTTA: paintShutteredTerracotta,
  TEXTILE_SHOP: paintTextileShop,
  ELECTRONICS_REPAIR: paintElectronicsRepair,
  SWEET_SHOP: paintSweetShop,
  TEA_STALL: paintTeaStall,
  PROVISION_STORE: paintProvisionStore,
  HARDWARE_STORE: paintHardwareStore,
};

export function bakeAllStorefronts(): Record<ShopfrontKind, HTMLCanvasElement> {
  const result = {} as Record<ShopfrontKind, HTMLCanvasElement>;
  for (const kind of SHOPFRONT_KINDS) {
    const { canvas, ctx } = createStorefrontCanvas();
    PAINTERS[kind](ctx);
    result[kind] = canvas;
  }
  return result;
}

export function drawStorefrontMirrored(
  ctx: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  mirrorX: boolean,
): void {
  if (mirrorX) {
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(tile, 0, 0, w, h);
    ctx.restore();
    return;
  }
  ctx.drawImage(tile, x, y, w, h);
}
