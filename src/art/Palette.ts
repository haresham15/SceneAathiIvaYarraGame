// Verified Master Frame-Accurate Visual Art Bible Color Palette (PRD Section 8.1)

export const PALETTE = {
  // Primary Neon & Arcade Accents
  ELECTRIC_CYAN: "#00F0FF",
  ELECTRIC_CYAN_DIM: "#0099B8",
  ACID_YELLOW: "#FFEE00",
  GOLD_COIN: "#F4C418",
  GOLD_SHADOW: "#B57C08",
  HOT_MAGENTA: "#FF00AA",
  ARCADE_PINK: "#FF2E7E",
  ARCADE_PINK_BTN: "#C41458",
  ARCADE_PINK_SHADOW: "#A3144F",

  // Synthwave Purples (never pure #000000)
  DEEP_PURPLE: "#4B0082",
  SYNTH_PURPLE: "#6B00D6",
  DARK_PURPLE: "#2A0845",
  ASPHALT_DARK: "#1C0E33",
  ASPHALT_STRIPE: "#3E1C72",

  // Heroes, Hazards & Highlights
  HERO_CRIMSON: "#E62020",
  HERO_CRIMSON_DARK: "#991111",
  NEON_LIME: "#39FF14",
  EMOJI_ORANGE: "#FF6B1A",
  EMOJI_ORANGE_DARK: "#B83D00",

  // South Indian Bazaar Storefront Tones
  BAZAAR_TERRACOTTA: "#C86446",
  BAZAAR_TERRACOTTA_DARK: "#8A3E29",
  BAZAAR_BLUE_BRICK: "#4E67B8",
  BAZAAR_BLUE_BRICK_DARK: "#2D3F7A",
  BAZAAR_MARIGOLD: "#D99B52",
  BAZAAR_MARIGOLD_BRIGHT: "#FF8C24",
  BAZAAR_TEAL: "#2A9D8F",
  BAZAAR_CREAM: "#F3E5C8",
  BAZAAR_LEAF_GREEN: "#2D8B4E",

  // Character Skin, Hair & Garments
  SKIN_LIGHT: "#F2B892",
  SKIN_MID: "#C9845E",
  SKIN_SHADOW: "#8B4F37",
  NAVY_TEE: "#25334E",
  NAVY_TEE_SPECKLE: "#52647F",
  KHAKI_SHORTS: "#C2A373",
  KHAKI_SHADOW: "#8A6F46",
  MAROON_TEE: "#932F3B",
  MAROON_SHADOW: "#601E2B",
  OLIVE_CARGO: "#666047",
  OLIVE_SHADOW: "#3D392F",
  CORAL_TRIM: "#EF795F",

  // Inks, Whites & Boss Key Stealth
  INK_BLACK: "#0D0A14",
  PURE_WHITE: "#FFFFFF",
  SILVER_LIGHT: "#DCE4EC",
  SILVER_DARK: "#7D8B99",
  STEALTH_BG: "#16181D",
  STEALTH_TEXT: "#8B949E",
} as const;

export type PaletteKey = keyof typeof PALETTE;

export function createBenDayPattern(
  fgColor: string,
  bgColor: string | null,
  cellSize = 8,
  dotRadius = 2,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = cellSize;
  tile.height = cellSize;
  const ctx = tile.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, cellSize, cellSize);
  }
  ctx.fillStyle = fgColor;
  const half = Math.floor(cellSize / 2);
  ctx.fillRect(1, 1, dotRadius, dotRadius);
  ctx.fillRect(half + 1, half + 1, dotRadius, dotRadius);
  return tile;
}
