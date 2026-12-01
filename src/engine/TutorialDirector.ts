export type TutorialStep =
  | "SWIPE_RIGHT"
  | "SWIPE_UP_JUMP"
  | "SWIPE_DOWN_SLIDE"
  | "FOLLOW_CYAN_PATH"
  | "COMPLETE";

export interface TutorialState {
  enabled: boolean;
  step: TutorialStep;
  timeScale: number; // 0.5x slow-mo assist during first lane switch
  promptText: string;
}

const STEP_PROMPTS: Record<TutorialStep, string> = {
  SWIPE_RIGHT: "SWIPE RIGHT!",
  SWIPE_UP_JUMP: "SWIPE UP TO JUMP!",
  SWIPE_DOWN_SLIDE: "SWIPE DOWN TO SLIDE!",
  FOLLOW_CYAN_PATH: "FOLLOW MY CYAN PATH TO CATCH HIM!",
  COMPLETE: "",
};

export function createTutorialState(isFirstRun: boolean): TutorialState {
  if (!isFirstRun) {
    return { enabled: false, step: "COMPLETE", timeScale: 1.0, promptText: "" };
  }
  return {
    enabled: true,
    step: "SWIPE_RIGHT",
    timeScale: 0.5,
    promptText: STEP_PROMPTS.SWIPE_RIGHT,
  };
}

export function advanceTutorialStep(
  state: TutorialState,
  action: "RIGHT" | "JUMP" | "SLIDE" | "CYAN_SYNC",
): TutorialState {
  if (!state.enabled || state.step === "COMPLETE") return state;

  const transitions: Record<
    Exclude<TutorialStep, "COMPLETE">,
    { expected: string; next: TutorialStep }
  > = {
    SWIPE_RIGHT: { expected: "RIGHT", next: "SWIPE_UP_JUMP" },
    SWIPE_UP_JUMP: { expected: "JUMP", next: "SWIPE_DOWN_SLIDE" },
    SWIPE_DOWN_SLIDE: { expected: "SLIDE", next: "FOLLOW_CYAN_PATH" },
    FOLLOW_CYAN_PATH: { expected: "CYAN_SYNC", next: "COMPLETE" },
  };

  const rule = transitions[state.step];
  if (action !== rule.expected) return state;

  return {
    enabled: rule.next !== "COMPLETE",
    step: rule.next,
    timeScale: 1.0,
    promptText: STEP_PROMPTS[rule.next],
  };
}
