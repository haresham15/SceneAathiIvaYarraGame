import { PALETTE } from "./Palette";

// Same faces as the UI (see src/index.css); loaded before results can show.
const DISPLAY_FONT = '"Press Start 2P", "Courier New", monospace';
const UI_FONT = '"Silkscreen", "Press Start 2P", monospace';
const CARD_BG_TOP = "#14062E";
const CARD_BG_MID = "#2A0B4D";
const TEXT_MAX_W = 920; // inside the 984px frame with margin

/** Draw centred text at `px`, shrinking until it fits the card frame. */
function fillFitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  px: number,
  y: number,
): void {
  let size = px;
  ctx.font = `${size}px ${family}`;
  while (ctx.measureText(text).width > TEXT_MAX_W && size > 14) {
    size -= 2;
    ctx.font = `${size}px ${family}`;
  }
  ctx.fillText(text, 540, y);
}

export interface ShareCardData {
  playerTag: string;
  grade: string;
  score: number;
  catchTimeMs: number;
  wave: number;
  character: "INBARAJ" | "MAYA";
  challengeUrl: string;
}

export function renderShareCardCanvas(
  data: ShareCardData,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 1920);
  grad.addColorStop(0, CARD_BG_TOP);
  grad.addColorStop(0.55, CARD_BG_MID);
  grad.addColorStop(1, PALETTE.INK_BLACK);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
  ctx.lineWidth = 10;
  ctx.strokeRect(48, 48, 984, 1824);

  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.ACID_YELLOW;
  fillFitted(ctx, "MISSION COMPLETED", DISPLAY_FONT, 56, 220);

  ctx.fillStyle = PALETTE.ARCADE_PINK;
  fillFitted(ctx, data.grade, DISPLAY_FONT, 150, 440);

  ctx.fillStyle = PALETTE.ACID_YELLOW;
  fillFitted(ctx, `${data.score}!`, DISPLAY_FONT, 88, 640);

  ctx.fillStyle = PALETTE.PURE_WHITE;
  fillFitted(
    ctx,
    `AGENT: ${data.playerTag} (${data.character})`,
    UI_FONT,
    48,
    820,
  );
  fillFitted(
    ctx,
    `CATCH TIME: ${(data.catchTimeMs / 1000).toFixed(2)}s`,
    UI_FONT,
    48,
    900,
  );
  fillFitted(ctx, `ENDLESS WAVE: ${data.wave}`, UI_FONT, 48, 980);

  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  fillFitted(ctx, data.challengeUrl.slice(0, 56), UI_FONT, 28, 1740);
  return canvas;
}
