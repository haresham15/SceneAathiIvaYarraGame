import type { GamePhase, InputAction } from "../types/game";

export type InputCallback = (
  action: InputAction,
  source: "KEYBOARD" | "SWIPE" | "TAP" | "DPAD",
) => void;

interface ActivePointer {
  startX: number;
  startY: number;
  handled: boolean;
  clashSwipeHandled?: boolean;
}

const SWIPE_THRESHOLD_PX = 22;
const DOUBLE_TAP_WINDOW_MS = 260;
// Both taps of an overdrive double-tap must land near each other, so a
// left-thumb tap followed by a right-thumb tap is not misread.
const DOUBLE_TAP_MAX_DIST_PX = 48;

/** Swipe distance scaled to the screen (22px on a 400px-wide phone). */
function swipeThresholdPx(): number {
  if (typeof window === "undefined") return SWIPE_THRESHOLD_PX;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return Math.min(34, Math.max(18, shortSide * 0.055));
}
const CLASH_LOWER_REGION_START_RATIO = 0.45; // Lower 55% of target rect

export function classifySwipeDelta(
  dx: number,
  dy: number,
  thresholdPx = SWIPE_THRESHOLD_PX,
): "LEFT" | "RIGHT" | "JUMP" | "SLIDE" | null {
  if (Math.hypot(dx, dy) < thresholdPx) {
    return null;
  }

  if (Math.abs(dx) > Math.abs(dy)) {
    return dx > 0 ? "RIGHT" : "LEFT";
  }

  return dy < 0 ? "JUMP" : "SLIDE";
}

function isActiveGameplayPhase(phase: GamePhase): boolean {
  return (
    phase === "CHASE_3D" ||
    phase === "CLASH_2D" ||
    phase === "AATHIRAM_CLIMAX" ||
    phase === "BONUS_2D" ||
    phase === "RESUME_COUNTDOWN"
  );
}

function mapKeyboardAction(
  event: KeyboardEvent,
  phase: GamePhase,
): InputAction | null {
  const code = event.code;
  const key = event.key;

  if (
    code === "KeyA" ||
    code === "ArrowLeft" ||
    key === "a" ||
    key === "A" ||
    key === "ArrowLeft"
  ) {
    return "LEFT";
  }
  if (
    code === "KeyD" ||
    code === "ArrowRight" ||
    key === "d" ||
    key === "D" ||
    key === "ArrowRight"
  ) {
    return "RIGHT";
  }
  if (
    code === "KeyW" ||
    code === "ArrowUp" ||
    key === "w" ||
    key === "W" ||
    key === "ArrowUp"
  ) {
    return "JUMP";
  }
  if (
    code === "KeyS" ||
    code === "ArrowDown" ||
    key === "s" ||
    key === "S" ||
    key === "ArrowDown"
  ) {
    return "SLIDE";
  }
  if (
    code === "ShiftLeft" ||
    code === "ShiftRight" ||
    code === "KeyE" ||
    key === "Shift" ||
    key === "e" ||
    key === "E"
  ) {
    return "OVERDRIVE";
  }

  const isSpace = code === "Space" || key === " " || key === "Spacebar";
  const isEnter = code === "Enter" || key === "Enter";

  if (isSpace || isEnter) {
    if (phase === "CLASH_2D") {
      return "CLASH_TAP";
    }
    if (phase === "AATHIRAM_CLIMAX") {
      return "AATHIRAM_DROP";
    }
    if (phase === "BONUS_2D") {
      return isSpace ? "JUMP" : "CLASH_TAP";
    }
    if (phase === "CHASE_3D" && isSpace) {
      return "JUMP";
    }
    return null;
  }

  if (
    code === "KeyP" ||
    code === "Escape" ||
    key === "p" ||
    key === "P" ||
    key === "Escape"
  ) {
    return "PAUSE";
  }
  if (code === "KeyB" || key === "b" || key === "B") {
    return "BOSS_KEY";
  }
  if (code === "KeyM" || key === "m" || key === "M") {
    return "TOGGLE_SILENT";
  }

  return null;
}

function isScrollOrSpaceKey(event: KeyboardEvent): boolean {
  const code = event.code;
  const key = event.key;
  return (
    code === "Space" ||
    key === " " ||
    key === "Spacebar" ||
    code === "ArrowUp" ||
    key === "ArrowUp" ||
    code === "ArrowDown" ||
    key === "ArrowDown" ||
    code === "ArrowLeft" ||
    key === "ArrowLeft" ||
    code === "ArrowRight" ||
    key === "ArrowRight"
  );
}

function isClashTapButton(eventTarget: EventTarget | null): boolean {
  if (!eventTarget || typeof (eventTarget as Element).closest !== "function") {
    return false;
  }
  return Boolean(
    (eventTarget as Element).closest(
      '[data-clash-tap], [data-action="clash-tap"]',
    ),
  );
}

export class InputManager {
  private activeDetach: (() => void) | null = null;

  public attach(
    target: HTMLElement,
    win: Window,
    getPhase: () => GamePhase,
    onAction: InputCallback,
    onFirstGesture: () => void,
  ): () => void {
    this.activeDetach?.();

    const pointers = new Map<number, ActivePointer>();
    let lastCleanTapMs = -Infinity;
    let lastTapX = 0;
    let lastTapY = 0;

    const isInLowerClashRegion = (clientY: number): boolean => {
      const rect = target.getBoundingClientRect();
      if (rect.height > 0) {
        return (
          clientY >= rect.top + rect.height * CLASH_LOWER_REGION_START_RATIO
        );
      }
      return win.innerHeight > 0
        ? clientY >= win.innerHeight * CLASH_LOWER_REGION_START_RATIO
        : true;
    };

    const handlePointerDown = (event: PointerEvent): void => {
      const phase = getPhase();
      if (phase === "PASSWORD_MODAL") return;

      onFirstGesture();

      const entry: ActivePointer = {
        startX: event.clientX,
        startY: event.clientY,
        handled: false,
      };
      pointers.set(event.pointerId, entry);

      if (phase === "AATHIRAM_CLIMAX") {
        entry.handled = true;
        onAction("AATHIRAM_DROP", "TAP");
      } else if (phase === "BONUS_2D") {
        entry.handled = true;
        onAction("CLASH_TAP", "TAP");
      } else if (phase === "CLASH_2D") {
        if (
          event.pointerType === "mouse" ||
          isInLowerClashRegion(event.clientY) ||
          isClashTapButton(event.target)
        ) {
          entry.handled = true;
          onAction("CLASH_TAP", "TAP");
        }
      }
    };

    const handlePointerMove = (event: PointerEvent): void => {
      const entry = pointers.get(event.pointerId);
      if (!entry) return;

      const phase = getPhase();
      const dx = event.clientX - entry.startX;
      const dy = event.clientY - entry.startY;
      const swipeAction = classifySwipeDelta(dx, dy, swipeThresholdPx());
      if (swipeAction === null) return;

      if (phase === "CLASH_2D" && !entry.clashSwipeHandled) {
        if (swipeAction === "LEFT" || swipeAction === "SLIDE") {
          entry.clashSwipeHandled = true;
          onAction(swipeAction, "SWIPE");
        }
        return;
      }

      if (phase === "BONUS_2D" && !entry.clashSwipeHandled) {
        entry.clashSwipeHandled = true;
        onAction(swipeAction === "JUMP" ? "JUMP" : "CLASH_TAP", "SWIPE");
        return;
      }

      if (entry.handled) return;

      entry.handled = true;
      lastCleanTapMs = -Infinity;

      if (phase === "CHASE_3D") {
        onAction(swipeAction, "SWIPE");
      }
    };

    const handlePointerUp = (event: PointerEvent): void => {
      const entry = pointers.get(event.pointerId);
      pointers.delete(event.pointerId);
      if (!entry || entry.handled) return;

      if (getPhase() !== "CHASE_3D") return;

      const dx = event.clientX - entry.startX;
      const dy = event.clientY - entry.startY;
      const swipeAction = classifySwipeDelta(dx, dy, swipeThresholdPx());

      if (swipeAction !== null) {
        lastCleanTapMs = -Infinity;
        onAction(swipeAction, "SWIPE");
        return;
      }

      const now = performance.now();
      const nearLastTap =
        Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) <=
        DOUBLE_TAP_MAX_DIST_PX;
      if (now - lastCleanTapMs < DOUBLE_TAP_WINDOW_MS && nearLastTap) {
        lastCleanTapMs = -Infinity;
        onAction("OVERDRIVE", "TAP");
      } else {
        lastCleanTapMs = now;
        lastTapX = event.clientX;
        lastTapY = event.clientY;
      }
    };

    const handlePointerCancel = (event: PointerEvent): void => {
      pointers.delete(event.pointerId);
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      const phase = getPhase();
      if (phase === "PASSWORD_MODAL") return;

      const action = mapKeyboardAction(event, phase);
      const activeGameplay = isActiveGameplayPhase(phase);

      if (activeGameplay && (action !== null || isScrollOrSpaceKey(event))) {
        event.preventDefault();
      }

      if (event.repeat || action === null) return;

      onFirstGesture();
      onAction(action, "KEYBOARD");
    };

    const handleWindowBlur = (): void => {
      pointers.clear();
      lastCleanTapMs = -Infinity;
    };

    target.addEventListener("pointerdown", handlePointerDown);
    target.addEventListener("pointermove", handlePointerMove);
    target.addEventListener("pointerup", handlePointerUp);
    target.addEventListener("pointercancel", handlePointerCancel);
    win.addEventListener("keydown", handleKeyDown);
    win.addEventListener("blur", handleWindowBlur);

    const detach = (): void => {
      target.removeEventListener("pointerdown", handlePointerDown);
      target.removeEventListener("pointermove", handlePointerMove);
      target.removeEventListener("pointerup", handlePointerUp);
      target.removeEventListener("pointercancel", handlePointerCancel);
      win.removeEventListener("keydown", handleKeyDown);
      win.removeEventListener("blur", handleWindowBlur);
      pointers.clear();
      lastCleanTapMs = -Infinity;
      if (this.activeDetach === detach) {
        this.activeDetach = null;
      }
    };

    this.activeDetach = detach;
    return detach;
  }
}
