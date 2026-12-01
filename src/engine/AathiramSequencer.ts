import type { AathiramState, AathiramSubPhase } from "../types/game";

export const TOTAL_AATHIRAM_MS = 3450;
export const BEAT_DROP_MS = 3350;
export const AATHIRAM_SUBTITLE_WORDS = [
  "AVAN",
  "INGA",
  "THAN",
  "IRUKAN...",
  "I",
  "FEEL",
  "IT.",
] as const;

const VAULT_START_MS = 500;
const I_FEEL_IT_START_MS = 1800;
const CHROMATIC_SLICE_START_MS = 1740;
const CHROMATIC_SLICE_DURATION_MS = 60;
const SUBTITLE_END_MS = 3150;
const NEGATIVE_FLASH_DURATION_MS = 50;

export interface AathiramTickResult {
  state: AathiramState;
  enteredVault: boolean;
  enteredIFeelIt: boolean;
  triggeredBeatDrop: boolean;
  completed: boolean;
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function resolveSubPhase(elapsedMs: number): AathiramSubPhase {
  if (elapsedMs < VAULT_START_MS) return "TRAFFIC_LOCK";
  if (elapsedMs < I_FEEL_IT_START_MS) return "CAR_ROOF_VAULT";
  if (elapsedMs < BEAT_DROP_MS) return "I_FEEL_IT";
  return "I_SEE_YOU_DROP";
}

function computeWordsVisible(elapsedMs: number): number {
  if (elapsedMs < I_FEEL_IT_START_MS) return 0;
  const maxWords = AATHIRAM_SUBTITLE_WORDS.length;
  if (elapsedMs >= SUBTITLE_END_MS) return maxWords;
  const spanMs = SUBTITLE_END_MS - I_FEEL_IT_START_MS;
  const steps = maxWords - 1;
  const progressed = Math.floor(
    ((elapsedMs - I_FEEL_IT_START_MS) * steps) / spanMs,
  );
  return clamp(1 + progressed, 1, maxWords);
}

function createInitialState(): AathiramState {
  return {
    elapsedMs: 0,
    totalDurationMs: TOTAL_AATHIRAM_MS,
    subPhase: "TRAFFIC_LOCK",
    subtitleText: "",
    wordsVisible: 0,
    beatRingProgress: 0,
    negativeFlashMs: 0,
    chromaticSliceMs: 0,
  };
}

/**
 * Deterministic 3.45s (3450ms) Aathiram car-rooftop climax choreography sequencer.
 */
export class AathiramSequencer {
  private state: AathiramState = createInitialState();
  private vaultEntered = false;
  private iFeelItEntered = false;
  private beatDropTriggered = false;

  reset(): AathiramState {
    this.state = createInitialState();
    this.vaultEntered = false;
    this.iFeelItEntered = false;
    this.beatDropTriggered = false;
    return { ...this.state };
  }

  step(dtMs: number): AathiramTickResult {
    const safeDt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    const elapsedMs = clamp(
      this.state.elapsedMs + safeDt,
      0,
      TOTAL_AATHIRAM_MS,
    );

    const enteredVault = !this.vaultEntered && elapsedMs >= VAULT_START_MS;
    if (enteredVault) {
      this.vaultEntered = true;
    }

    const enteredIFeelIt =
      !this.iFeelItEntered && elapsedMs >= I_FEEL_IT_START_MS;
    if (enteredIFeelIt) {
      this.iFeelItEntered = true;
    }

    const triggeredBeatDrop =
      !this.beatDropTriggered && elapsedMs >= BEAT_DROP_MS;
    if (triggeredBeatDrop) {
      this.beatDropTriggered = true;
    }

    const subPhase = resolveSubPhase(elapsedMs);
    const wordsVisible = computeWordsVisible(elapsedMs);
    const subtitleText =
      wordsVisible > 0
        ? AATHIRAM_SUBTITLE_WORDS.slice(0, wordsVisible).join(" ")
        : "";

    const beatRingProgress = clamp(
      (elapsedMs - I_FEEL_IT_START_MS) / (BEAT_DROP_MS - I_FEEL_IT_START_MS),
      0,
      1,
    );

    const chromaticSliceMs =
      elapsedMs >= CHROMATIC_SLICE_START_MS && elapsedMs < I_FEEL_IT_START_MS
        ? CHROMATIC_SLICE_DURATION_MS
        : 0;

    const negativeFlashMs =
      elapsedMs >= BEAT_DROP_MS
        ? Math.max(0, NEGATIVE_FLASH_DURATION_MS - (elapsedMs - BEAT_DROP_MS))
        : 0;

    this.state = {
      elapsedMs,
      totalDurationMs: TOTAL_AATHIRAM_MS,
      subPhase,
      subtitleText,
      wordsVisible,
      beatRingProgress,
      negativeFlashMs,
      chromaticSliceMs,
    };

    return {
      state: { ...this.state },
      enteredVault,
      enteredIFeelIt,
      triggeredBeatDrop,
      completed: elapsedMs >= TOTAL_AATHIRAM_MS,
    };
  }

  getState(): AathiramState {
    return { ...this.state };
  }
}
