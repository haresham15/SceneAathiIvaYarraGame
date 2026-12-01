/**
 * High-density 48x64 3-tone cel-shaded character sprite specs + secondary motion
 * (2-frame lag on Maya's ponytail, Inbaraj's curly hair tufts, and shirt hems)
 * and dynamic rim-light outlines.
 */

export type RimLightMode = 'CHASE_3D' | 'OVERDRIVE' | 'CLASH_2D' | 'NONE';

export interface HighResSpriteSpec {
  id: 'INBARAJ' | 'MAYA' | 'EASWARAN';
  width: 48;
  height: 64;
  inkOutlineHex: '#0D0A14';
  baseHex: string;
  shadowHex: string;
  rimHighlightHex: string;
  secondaryMotionParts: Array<{
    name: string;
    lagFrames: 2;
    amplitudePx: number;
  }>;
}

export const HIGH_RES_SPRITES: Record<'INBARAJ' | 'MAYA' | 'EASWARAN', HighResSpriteSpec> = {
  INBARAJ: {
    id: 'INBARAJ',
    width: 48,
    height: 64,
    inkOutlineHex: '#0D0A14',
    baseHex: '#FF2A85',
    shadowHex: '#7A0E3D',
    rimHighlightHex: '#00F0FF',
    secondaryMotionParts: [
      { name: 'curly_hair_tuft', lagFrames: 2, amplitudePx: 2.5 },
      { name: 'shirt_hem', lagFrames: 2, amplitudePx: 2.0 },
    ],
  },
  MAYA: {
    id: 'MAYA',
    width: 48,
    height: 64,
    inkOutlineHex: '#0D0A14',
    baseHex: '#00F0FF',
    shadowHex: '#006B80',
    rimHighlightHex: '#FFEE00',
    secondaryMotionParts: [
      { name: 'ponytail', lagFrames: 2, amplitudePx: 3.5 },
      { name: 'jacket_hem', lagFrames: 2, amplitudePx: 2.0 },
    ],
  },
  EASWARAN: {
    id: 'EASWARAN',
    width: 48,
    height: 64,
    inkOutlineHex: '#0D0A14',
    baseHex: '#FFEE00',
    shadowHex: '#9E8400',
    rimHighlightHex: '#FF2A85',
    secondaryMotionParts: [{ name: 'coat_tail', lagFrames: 2, amplitudePx: 2.5 }],
  },
};

export function getRimLightColors(mode: RimLightMode): string[] {
  if (mode === 'CHASE_3D') return ['#00F0FF'];
  if (mode === 'OVERDRIVE') return ['#FFEE00', '#00F0FF'];
  if (mode === 'CLASH_2D') return ['#FFFFFF'];
  return [];
}

/**
 * Computes 2-frame lagged secondary motion offset for hair/cloth pixels.
 */
export function computeSecondaryMotionOffset(frameIndex: number, amplitudePx: number): number {
  const laggedFrame = Math.max(0, frameIndex - 2);
  return Math.sin(laggedFrame * 0.45) * amplitudePx;
}
