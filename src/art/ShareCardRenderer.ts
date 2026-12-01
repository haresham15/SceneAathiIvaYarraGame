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
  grad.addColorStop(0, "#14062E");
  grad.addColorStop(0.55, "#2A0B4D");
  grad.addColorStop(1, "#0D0A14");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.strokeStyle = "#00F0FF";
  ctx.lineWidth = 10;
  ctx.strokeRect(48, 48, 984, 1824);

  ctx.fillStyle = "#FFEE00";
  ctx.font = "bold 72px monospace";
  ctx.textAlign = "center";
  ctx.fillText("MISSION COMPLETED", 540, 220);

  ctx.fillStyle = "#FF2A85";
  ctx.font = "bold 110px monospace";
  ctx.fillText(data.grade, 540, 420);

  ctx.fillStyle = "#FFEE00";
  ctx.font = "bold 96px monospace";
  ctx.fillText(`${data.score}!`, 540, 620);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 42px monospace";
  ctx.fillText(`AGENT: ${data.playerTag} (${data.character})`, 540, 820);
  ctx.fillText(
    `CATCH TIME: ${(data.catchTimeMs / 1000).toFixed(2)}s`,
    540,
    900,
  );
  ctx.fillText(`ENDLESS WAVE: ${data.wave}`, 540, 980);

  ctx.fillStyle = "#00F0FF";
  ctx.font = "28px monospace";
  ctx.fillText(data.challengeUrl.slice(0, 56), 540, 1740);
  return canvas;
}
