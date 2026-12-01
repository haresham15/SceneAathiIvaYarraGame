/**
 * Mode 3: "2D Bazaar Street Dash" Bonus Stage (1:1 Ref 05 Tribute)
 * Ordered street: TEXTILE SHOP -> ELECTRONICS REPAIR -> Marigold Sweet Shop ->
 * Tea Stall -> Parked Auto-Rickshaw -> Provision Store -> HARDWARE STORE.
 */

export const REF05_STREET_ORDER = [
  "TEXTILE SHOP",
  "ELECTRONICS REPAIR",
  "MARIGOLD SWEET SHOP",
  "TEA STALL",
  "PARKED AUTO-RICKSHAW",
  "PROVISION STORE",
  "HARDWARE STORE",
] as const;

export interface BonusEnemy {
  id: number;
  kind: "ANGRY_EMOJI" | "THUMBS_DOWN";
  x: number;
  y: number;
  defeated: boolean;
}

export interface BonusCoin {
  id: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface BonusStageState {
  active: boolean;
  elapsedSec: number;
  durationSec: 20;
  playerX: number;
  playerY: number;
  playerVy: number;
  kickTimerMs: number;
  dutchAngleMs: number;
  score: number;
  coinsCollected: number;
  heartsRestored: number;
  completed: boolean;
  victoryFreezeMs: number;
  enemies: BonusEnemy[];
  coins: BonusCoin[];
  endPointX: number;
}

const BONUS_GROUND_Y = 200;

export function createBonusStageState(): BonusStageState {
  const enemies: BonusEnemy[] = [
    { id: 1, kind: "ANGRY_EMOJI", x: 380, y: 180, defeated: false },
    { id: 2, kind: "THUMBS_DOWN", x: 640, y: 162, defeated: false },
    { id: 3, kind: "ANGRY_EMOJI", x: 920, y: 180, defeated: false },
    { id: 4, kind: "THUMBS_DOWN", x: 1200, y: 160, defeated: false },
  ];
  const coins: BonusCoin[] = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    x: 240 + i * 100,
    y: 155 - Math.sin((i / 11) * Math.PI) * 58,
    collected: false,
  }));
  return {
    active: true,
    elapsedSec: 0,
    durationSec: 20,
    playerX: 80,
    playerY: BONUS_GROUND_Y,
    playerVy: 0,
    kickTimerMs: 0,
    dutchAngleMs: 0,
    score: 0,
    coinsCollected: 0,
    heartsRestored: 0,
    completed: false,
    victoryFreezeMs: 0,
    enemies,
    coins,
    endPointX: 1520,
  };
}

export function triggerBonusJump(state: BonusStageState): BonusStageState {
  if (!state.active || state.completed || state.playerY < BONUS_GROUND_Y - 2) {
    return state;
  }
  return { ...state, playerVy: -290 };
}

export function triggerBonusKick(state: BonusStageState): BonusStageState {
  if (!state.active || state.completed) return state;
  return { ...state, kickTimerMs: 260 };
}

export function stepBonusStage(
  state: BonusStageState,
  dtSec: number,
): BonusStageState {
  if (!state.active) return state;
  if (state.completed) {
    return {
      ...state,
      victoryFreezeMs: Math.max(0, state.victoryFreezeMs - dtSec * 1000),
    };
  }

  const elapsedSec = Math.min(state.durationSec, state.elapsedSec + dtSec);
  const playerX = state.playerX + dtSec * 82;
  let playerVy = state.playerVy + 760 * dtSec;
  let playerY = state.playerY + playerVy * dtSec;
  if (playerY >= BONUS_GROUND_Y) {
    playerY = BONUS_GROUND_Y;
    playerVy = 0;
  }

  const kickTimerMs = Math.max(0, state.kickTimerMs - dtSec * 1000);
  let dutchAngleMs = Math.max(0, state.dutchAngleMs - dtSec * 1000);
  let score = state.score;
  let coinsCollected = state.coinsCollected;

  const coins = state.coins.map((c) => {
    if (
      !c.collected &&
      Math.abs(c.x - playerX) < 34 &&
      Math.abs(c.y - playerY) < 48
    ) {
      score += 250;
      coinsCollected += 1;
      return { ...c, collected: true };
    }
    return c;
  });

  const isAttacking = kickTimerMs > 0 || playerY < BONUS_GROUND_Y - 8;
  const enemies = state.enemies.map((e) => {
    if (
      !e.defeated &&
      isAttacking &&
      Math.abs(e.x - playerX) < 52 &&
      Math.abs(e.y - playerY) < 52
    ) {
      score += 500;
      dutchAngleMs = 220;
      return { ...e, defeated: true };
    }
    return e;
  });

  const reachedTrophy =
    playerX >= state.endPointX || elapsedSec >= state.durationSec;

  return {
    ...state,
    elapsedSec,
    playerX,
    playerY,
    playerVy,
    kickTimerMs,
    dutchAngleMs,
    score,
    coinsCollected,
    enemies,
    coins,
    completed: reachedTrophy,
    victoryFreezeMs: reachedTrophy ? 1800 : 0,
    heartsRestored: reachedTrophy ? 1.5 : state.heartsRestored,
  };
}

export function kickBonusEnemy(
  state: BonusStageState,
  enemyId: number,
): BonusStageState {
  let added = 0;
  const enemies = state.enemies.map((e) => {
    if (e.id === enemyId && !e.defeated) {
      added += 500;
      return { ...e, defeated: true };
    }
    return e;
  });
  return { ...state, enemies, score: state.score + added };
}
