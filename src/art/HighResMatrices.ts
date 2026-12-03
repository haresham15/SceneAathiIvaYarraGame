/**
 * High-density 48x64 3-tone cel-shaded character sprite specs + secondary motion
 * (2-frame lag on Maya's ponytail, Inbaraj's curly hair tufts, and shirt hems)
 * and dynamic rim-light outlines.
 */

export type RimLightMode = "CHASE_3D" | "OVERDRIVE" | "CLASH_2D" | "NONE";

export interface HighResSpriteSpec {
  id: "INBARAJ" | "MAYA" | "EASWARAN";
  width: 48;
  height: 64;
  inkOutlineHex: "#0D0A14";
  baseHex: string;
  shadowHex: string;
  rimHighlightHex: string;
  secondaryMotionParts: Array<{
    name: string;
    lagFrames: 2;
    amplitudePx: number;
  }>;
}

export const HIGH_RES_SPRITES: Record<
  "INBARAJ" | "MAYA" | "EASWARAN",
  HighResSpriteSpec
> = {
  INBARAJ: {
    id: "INBARAJ",
    width: 48,
    height: 64,
    inkOutlineHex: "#0D0A14",
    baseHex: "#FF2A85",
    shadowHex: "#7A0E3D",
    rimHighlightHex: "#00F0FF",
    secondaryMotionParts: [
      { name: "curly_hair_tuft", lagFrames: 2, amplitudePx: 2.5 },
      { name: "shirt_hem", lagFrames: 2, amplitudePx: 2.0 },
    ],
  },
  MAYA: {
    id: "MAYA",
    width: 48,
    height: 64,
    inkOutlineHex: "#0D0A14",
    baseHex: "#00F0FF",
    shadowHex: "#006B80",
    rimHighlightHex: "#FFEE00",
    secondaryMotionParts: [
      { name: "ponytail", lagFrames: 2, amplitudePx: 3.5 },
      { name: "jacket_hem", lagFrames: 2, amplitudePx: 2.0 },
    ],
  },
  EASWARAN: {
    id: "EASWARAN",
    width: 48,
    height: 64,
    inkOutlineHex: "#0D0A14",
    baseHex: "#C82828",
    shadowHex: "#22181E",
    rimHighlightHex: "#FF2A85",
    secondaryMotionParts: [
      { name: "flannel_hem", lagFrames: 2, amplitudePx: 2.5 },
    ],
  },
};

export function getRimLightColors(mode: RimLightMode): string[] {
  if (mode === "CHASE_3D") return ["#00F0FF"];
  if (mode === "OVERDRIVE") return ["#FFEE00", "#00F0FF"];
  if (mode === "CLASH_2D") return ["#FFFFFF"];
  return [];
}

/**
 * Computes 2-frame lagged secondary motion offset for hair/cloth pixels.
 */
export function computeSecondaryMotionOffset(
  frameIndex: number,
  amplitudePx: number,
): number {
  const laggedFrame = Math.max(0, frameIndex - 2);
  return Math.sin(laggedFrame * 0.45) * amplitudePx;
}

/**
 * Draws secondary cloth/hair motion accents & dynamic rim-light frame around a sprite rect.
 */
export function drawSecondaryMotionAndRim(
  ctx: CanvasRenderingContext2D,
  character: "INBARAJ" | "MAYA" | "EASWARAN",
  x: number,
  y: number,
  w: number,
  h: number,
  animTimeMs: number,
  rimMode: RimLightMode,
): void {
  const spec = HIGH_RES_SPRITES[character];
  const frameIndex = Math.floor(animTimeMs / 78);
  const hairLag = computeSecondaryMotionOffset(
    frameIndex,
    spec.secondaryMotionParts[0]?.amplitudePx ?? 2,
  );

  ctx.save();
  // 2-frame lagged hair/ponytail/coat pixel accent
  ctx.fillStyle = spec.shadowHex;
  const tuftW = Math.max(3, Math.round(w * 0.16));
  const tuftH = Math.max(3, Math.round(h * 0.11));
  ctx.fillRect(
    Math.round(x + w * 0.5 + hairLag - tuftW * 0.5),
    Math.round(y + h * 0.14),
    tuftW,
    tuftH,
  );
  ctx.fillStyle = spec.baseHex;
  ctx.fillRect(
    Math.round(x + w * 0.5 + hairLag * 0.85 - tuftW * 0.5),
    Math.round(y + h * 0.12),
    Math.max(2, tuftW - 1),
    Math.max(2, tuftH - 1),
  );

  // Dynamic Rim-Light Outline
  const rims = getRimLightColors(rimMode);
  for (let i = 0; i < rims.length; i++) {
    ctx.strokeStyle = rims[i];
    ctx.lineWidth = rimMode === "CLASH_2D" ? 2 : 1.5;
    ctx.globalAlpha = i === 0 ? 0.82 : 0.65;
    ctx.strokeRect(
      Math.round(x - i * 2 - 1),
      Math.round(y - i * 2 - 1),
      Math.round(w + i * 4 + 2),
      Math.round(h + i * 4 + 2),
    );
  }
  ctx.restore();
}
