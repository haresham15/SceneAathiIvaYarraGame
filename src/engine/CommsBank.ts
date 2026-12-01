export type CommsCategory =
  | "STEERING"
  | "OVERDRIVE"
  | "NEAR_MISS"
  | "STUMBLE"
  | "SIGNAL_JAM"
  | "ROLE_SWAP";

export const COMMS_BANK: Record<CommsCategory, string[]> = {
  STEERING: [
    "LEFT, INBA!",
    "CUT RIGHT!",
    "VAULT IT!",
    "DUCK LOW!",
    "HARD LEFT, NOW!",
    "SLIDE UNDER THAT!",
    "JUMP THE AUTO!",
    "THREAD THE NEEDLE!",
  ],
  OVERDRIVE: [
    "FULL THROTTLE!",
    "TEAR RIGHT THROUGH!",
    "NO BRAKES, INBA!",
    "LIGHT UP THE BAZAAR!",
    "MAXIMUM OVERDRIVE!",
    "BREAK THROUGH EVERYTHING!",
  ],
  NEAR_MISS: [
    "WHOA, CLEAN CUT!",
    "TOO CLOSE, INBA!",
    "MASS DODGE!",
    "RAZOR THIN!",
    "WHAT A REFLEX!",
    "HEART IN MY THROAT!",
    "PURE INSTINCT!",
  ],
  STUMBLE: [
    "WATCH THE AUTO!",
    "SHAKE IT OFF, DON'T LOSE HIM!",
    "HE'S PULLING AWAY!",
    "EYES UP, INBA!",
    "RECOVER FAST!",
    "STAY ON HIS TAIL!",
  ],
  SIGNAL_JAM: [
    "STATIC ON THE LINE... TRUST ME, RIGHT!",
    "EASWARAN'S RIGHT THERE!",
    "SIGNAL BREAKING—FOLLOW THE CYAN!",
    "LOCK IN, ALMOST GOT HIM!",
    "PUSH THROUGH THE JAM!",
    "NO MERCY AT THIS RANGE!",
  ],
  ROLE_SWAP: [
    "AATHI IVA YAARAA?!",
    "LEFT, MAYA!",
    "UNSTOPPABLE!",
    "SAVE SOME FOR ME!",
    "MAYA ON THE LOOSE!",
    "WATCH THAT CORNER, MAYA!",
    "PURE FIRE, MAYA!",
  ],
};

export function getTotalCommsLineCount(): number {
  return Object.values(COMMS_BANK).reduce(
    (sum, lines) => sum + lines.length,
    0,
  );
}

export function pickCommsLine(
  category: CommsCategory,
  seedIndex: number,
): string {
  const list = COMMS_BANK[category];
  return list[Math.abs(seedIndex) % list.length];
}
