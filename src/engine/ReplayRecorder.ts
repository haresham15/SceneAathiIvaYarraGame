import { GhostFrame, GhostReplay } from "../types/v2";

export class ReplayRecorder {
  private frames: GhostFrame[] = [];

  public reset(): void {
    this.frames = [];
  }

  public record(tick: number, action: GhostFrame["action"]): void {
    this.frames.push({ tick, action });
  }

  public exportReplay(params: {
    seed: number;
    mode: GhostReplay["mode"];
    playerTag: string;
    character: GhostReplay["character"];
    catchTimeMs: number;
    score: number;
  }): GhostReplay {
    return {
      schemaVersion: 2,
      ...params,
      frames: [...this.frames],
    };
  }
}

export class GhostPlayer {
  private cursor = 0;
  private readonly frames: GhostFrame[];

  constructor(replay: GhostReplay) {
    this.frames = replay.frames;
  }

  public reset(): void {
    this.cursor = 0;
  }

  public popActionsForTick(tick: number): GhostFrame["action"][] {
    const actions: GhostFrame["action"][] = [];
    while (
      this.cursor < this.frames.length &&
      this.frames[this.cursor].tick <= tick
    ) {
      if (this.frames[this.cursor].tick === tick) {
        actions.push(this.frames[this.cursor].action);
      }
      this.cursor++;
    }
    return actions;
  }
}

export function buildChallengeUrl(
  baseUrl: string,
  params: {
    seed: number;
    targetScore: number;
    tag: string;
    mode: "speedrun" | "endless" | "daily";
  },
): string {
  const url = new URL(baseUrl);
  url.searchParams.set("challenge", String(params.seed));
  url.searchParams.set("target", String(params.targetScore));
  url.searchParams.set("tag", params.tag);
  url.searchParams.set("mode", params.mode);
  return url.toString();
}
