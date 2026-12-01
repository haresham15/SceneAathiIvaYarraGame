export interface GhostFrame {
  tick: number;
  action: 0 | 1 | 2 | 3 | 4 | 5; // LEFT, RIGHT, JUMP, SLIDE, OVERDRIVE, PERFECT_DROP
}

export interface GhostReplay {
  schemaVersion: 2;
  seed: number;
  mode: 'TAKEDOWN_SPEEDRUN' | 'DAILY_SCENE';
  playerTag: string;
  character: 'INBARAJ' | 'MAYA';
  catchTimeMs: number;
  score: number;
  frames: GhostFrame[];
}

export type WaveThemeId = 'SUNSET_SYNTH' | 'MONSOON_DUSK' | 'MIDNIGHT_NEON';

export interface WaveAtmosphere {
  waveIndex: number;
  theme: WaveThemeId;
  skyTopHex: string;
  skyHorizonHex: string;
  asphaltHex: string;
  rainDensity: number; // 0 for dry, 0.7 for Monsoon Dusk
  puddleReflectivity: number; // 0.0 .. 0.45
  bloomIntensity: number; // 0.8 .. 1.4
}

export interface PostFXConfig {
  bloomEnabled: boolean;
  crtEnabled: boolean;
  reducedFlash: boolean;
  chromaticImpulse: number; // 0.0 .. 1.0 decaying each frame
  glitchSliceIntensity: number; // 0.0 .. 1.0
  violetFreezeMix: number; // 0.0 .. 1.0 for MISSION COMPLETED
}

export const DEFAULT_POST_FX_CONFIG: PostFXConfig = {
  bloomEnabled: true,
  crtEnabled: false,
  reducedFlash: false,
  chromaticImpulse: 0,
  glitchSliceIntensity: 0,
  violetFreezeMix: 0,
};

export function getWaveAtmosphere(waveIndex: number): WaveAtmosphere {
  const mod = ((Math.max(1, waveIndex) - 1) % 3) as 0 | 1 | 2;
  if (mod === 0) {
    return {
      waveIndex,
      theme: 'SUNSET_SYNTH',
      skyTopHex: '#180828',
      skyHorizonHex: '#FF2A85',
      asphaltHex: '#1D1230',
      rainDensity: 0,
      puddleReflectivity: 0.05,
      bloomIntensity: 0.9,
    };
  }
  if (mod === 1) {
    return {
      waveIndex,
      theme: 'MONSOON_DUSK',
      skyTopHex: '#0A1026',
      skyHorizonHex: '#00B8D9',
      asphaltHex: '#151228',
      rainDensity: 0.7,
      puddleReflectivity: 0.42,
      bloomIntensity: 1.15,
    };
  }
  return {
    waveIndex,
    theme: 'MIDNIGHT_NEON',
    skyTopHex: '#14062E',
    skyHorizonHex: '#7A1FA2',
    asphaltHex: '#0E091E',
    rainDensity: 0,
    puddleReflectivity: 0.18,
    bloomIntensity: 1.35,
  };
}
