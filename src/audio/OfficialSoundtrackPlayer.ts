export type OfficialTrackId = "CHASE" | "CLIMAX";

interface YouTubePlayerVars {
  autoplay?: 0 | 1;
  controls?: 0 | 1;
  disablekb?: 0 | 1;
  fs?: 0 | 1;
  modestbranding?: 0 | 1;
  playsinline?: 0 | 1;
  rel?: 0 | 1;
  start?: number;
  end?: number;
  origin?: string;
}

interface YouTubePlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  mute(): void;
  unMute(): void;
  setVolume(volume: number): void;
  getPlayerState(): number;
  destroy(): void;
}

interface YouTubeNamespace {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      videoId: string;
      playerVars?: YouTubePlayerVars;
      events?: {
        onReady?: (event: { target: YouTubePlayerInstance }) => void;
        onStateChange?: (event: {
          data: number;
          target: YouTubePlayerInstance;
        }) => void;
        onError?: () => void;
      };
    },
  ) => YouTubePlayerInstance;
  PlayerState?: {
    ENDED?: number;
    PLAYING?: number;
    PAUSED?: number;
    CUED?: number;
  };
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface OfficialTrackConfig {
  videoId: string;
  startSeconds: number;
  endSeconds?: number;
  volume: number;
}

/**
 * Official Sony Music South album tracks from SCENE (OST by Sushin Shyam):
 * - CHASE ("Aathi Iva Yarraa"): Official lyric video (`bN1t-9ZH-uU`)
 * - CLIMAX ("Aathiram"): Official SCENE Jukebox (`ksaiXJ66jrA`, chapter 30:23–32:21)
 */
export const OFFICIAL_TRACKS: Readonly<
  Record<OfficialTrackId, OfficialTrackConfig>
> = {
  CHASE: {
    videoId: "bN1t-9ZH-uU",
    startSeconds: 0,
    volume: 62,
  },
  CLIMAX: {
    videoId: "ksaiXJ66jrA",
    startSeconds: 1823,
    endSeconds: 1941,
    volume: 74,
  },
};

const YT_ENDED_STATE = 0;
const YT_PLAYING_STATE = 1;

let youtubeApiPromise: Promise<boolean> | null = null;

function loadYouTubeIframeApi(): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(false);
  }
  if (window.YT && typeof window.YT.Player === "function") {
    return Promise.resolve(true);
  }
  if (youtubeApiPromise) {
    return youtubeApiPromise;
  }

  youtubeApiPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") {
        try {
          prevReady();
        } catch {
          // Ignore prior handler errors
        }
      }
      finish(Boolean(window.YT && typeof window.YT.Player === "function"));
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => finish(false);
      document.head.appendChild(script);
    }

    // Never stall offline sessions waiting on YouTube API
    setTimeout(() => finish(Boolean(window.YT?.Player)), 5000);
  });

  return youtubeApiPromise;
}

export interface SoundtrackCallbacks {
  onOfficialPlaying?: (track: OfficialTrackId) => void;
  onTrackUnavailable?: (track: OfficialTrackId) => void;
}

/**
 * Dual pre-cued album music player supporting:
 * 1) Optional Tier-B local MP3/M4A/WAV overrides from public/assets/manifest.json
 * 2) Official Sony Music South YouTube IFrame API tracks (Aathi Iva Yarraa + Aathiram)
 *
 * Gracefully degrades to AudioEngine's procedural synth if offline or embed-blocked.
 */
export class OfficialSoundtrackPlayer {
  private readonly callbacks: SoundtrackCallbacks;
  private hostEl: HTMLDivElement | null = null;
  private players: Partial<Record<OfficialTrackId, YouTubePlayerInstance>> = {};
  private ready: Record<OfficialTrackId, boolean> = {
    CHASE: false,
    CLIMAX: false,
  };
  private failed: Record<OfficialTrackId, boolean> = {
    CHASE: false,
    CLIMAX: false,
  };
  private playing: Record<OfficialTrackId, boolean> = {
    CHASE: false,
    CLIMAX: false,
  };
  private customAudios: Partial<Record<OfficialTrackId, HTMLAudioElement>> = {};
  private customUrls: Partial<Record<OfficialTrackId, string>> = {};

  private desiredTrack: OfficialTrackId | null = null;
  private desiredRestart = false;
  private silentMode = false;
  private initialized = false;
  private disposed = false;

  constructor(callbacks: SoundtrackCallbacks = {}) {
    this.callbacks = callbacks;
  }

  init(): void {
    if (
      this.disposed ||
      this.initialized ||
      typeof window === "undefined" ||
      typeof document === "undefined"
    ) {
      return;
    }
    this.initialized = true;

    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.position = "fixed";
    host.style.right = "0";
    host.style.bottom = "0";
    host.style.width = "220px";
    host.style.height = "220px";
    host.style.opacity = "0.001";
    host.style.pointerEvents = "none";
    host.style.zIndex = "-1";
    host.style.overflow = "hidden";

    const chaseSlot = document.createElement("div");
    const climaxSlot = document.createElement("div");
    host.appendChild(chaseSlot);
    host.appendChild(climaxSlot);
    document.body.appendChild(host);
    this.hostEl = host;

    void loadYouTubeIframeApi().then((ok) => {
      if (!ok || this.disposed || !window.YT?.Player) {
        this.failed.CHASE = true;
        this.failed.CLIMAX = true;
        if (this.desiredTrack && !this.hasCustomTrack(this.desiredTrack)) {
          this.callbacks.onTrackUnavailable?.(this.desiredTrack);
        }
        return;
      }

      this.mountYouTubeTrack("CHASE", chaseSlot);
      this.mountYouTubeTrack("CLIMAX", climaxSlot);
    });
  }

  setCustomTrackUrls(urls: {
    chaseLoop?: string | null;
    aathiramDrop?: string | null;
  }): void {
    if (this.disposed || typeof Audio === "undefined") {
      return;
    }
    if (urls.chaseLoop) {
      this.registerCustomTrack("CHASE", urls.chaseLoop, 0.52);
    }
    if (urls.aathiramDrop) {
      this.registerCustomTrack("CLIMAX", urls.aathiramDrop, 0.65);
    }
  }

  unlock(): void {
    if (this.disposed) return;
    if (!this.initialized) {
      this.init();
    }
    if (this.desiredTrack && !this.silentMode) {
      this.applyPlayback(this.desiredTrack, false);
    }
  }

  setSilentMode(silent: boolean): void {
    this.silentMode = silent;
    if (this.disposed) return;

    if (silent) {
      this.pauseTrack("CHASE");
      this.pauseTrack("CLIMAX");
      return;
    }

    if (this.desiredTrack) {
      this.applyPlayback(this.desiredTrack, false);
    }
  }

  playTrack(track: OfficialTrackId, restartFromStart: boolean): boolean {
    if (this.disposed) return false;
    if (!this.initialized) {
      this.init();
    }

    this.desiredTrack = track;
    this.desiredRestart = restartFromStart;

    const other: OfficialTrackId = track === "CHASE" ? "CLIMAX" : "CHASE";
    this.pauseTrack(other);

    if (this.silentMode) {
      return false;
    }

    return this.applyPlayback(track, restartFromStart);
  }

  stopAll(): void {
    this.desiredTrack = null;
    this.desiredRestart = false;
    this.pauseTrack("CHASE");
    this.pauseTrack("CLIMAX");
  }

  isTrackActive(track: OfficialTrackId): boolean {
    if (this.disposed || this.silentMode) return false;
    if (this.hasCustomTrack(track)) return true;
    return this.playing[track] && !this.failed[track];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopAll();

    for (const track of ["CHASE", "CLIMAX"] as const) {
      const audio = this.customAudios[track];
      if (audio) {
        try {
          audio.pause();
          audio.src = "";
        } catch {
          // Ignore teardown errors
        }
      }
      const yt = this.players[track];
      if (yt) {
        try {
          yt.destroy();
        } catch {
          // Ignore YT destroy errors
        }
      }
    }

    this.customAudios = {};
    this.players = {};
    if (this.hostEl && this.hostEl.parentNode) {
      this.hostEl.parentNode.removeChild(this.hostEl);
    }
    this.hostEl = null;
  }

  private hasCustomTrack(track: OfficialTrackId): boolean {
    return Boolean(this.customUrls[track] && this.customAudios[track]);
  }

  private registerCustomTrack(
    track: OfficialTrackId,
    url: string,
    volume: number,
  ): void {
    const existing = this.customAudios[track];
    if (existing) {
      existing.pause();
    }
    const el = new Audio(url);
    el.loop = true;
    el.preload = "auto";
    el.volume = volume;
    el.addEventListener("error", () => {
      delete this.customAudios[track];
      delete this.customUrls[track];
      if (this.desiredTrack === track && !this.applyPlayback(track, false)) {
        this.callbacks.onTrackUnavailable?.(track);
      }
    });
    this.customUrls[track] = url;
    this.customAudios[track] = el;
  }

  private mountYouTubeTrack(track: OfficialTrackId, slot: HTMLElement): void {
    if (!window.YT?.Player || this.disposed) return;
    const cfg = OFFICIAL_TRACKS[track];
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : undefined;

    try {
      const player = new window.YT.Player(slot, {
        width: 200,
        height: 200,
        videoId: cfg.videoId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          start: cfg.startSeconds,
          ...(cfg.endSeconds !== undefined ? { end: cfg.endSeconds } : {}),
          ...(origin ? { origin } : {}),
        },
        events: {
          onReady: (ev) => {
            if (this.disposed) return;
            this.ready[track] = true;
            try {
              ev.target.setVolume(cfg.volume);
              if (this.silentMode) {
                ev.target.mute();
              } else {
                ev.target.unMute();
              }
            } catch {
              // Ignore YT readiness timing quirks
            }
            if (this.desiredTrack === track && !this.silentMode) {
              this.applyPlayback(track, this.desiredRestart);
            }
          },
          onStateChange: (ev) => {
            if (this.disposed) return;
            const playingState =
              window.YT?.PlayerState?.PLAYING ?? YT_PLAYING_STATE;
            const endedState = window.YT?.PlayerState?.ENDED ?? YT_ENDED_STATE;

            if (ev.data === playingState) {
              this.playing[track] = true;
              if (this.desiredTrack === track && !this.silentMode) {
                this.callbacks.onOfficialPlaying?.(track);
              } else {
                try {
                  ev.target.pauseVideo();
                } catch {
                  // Ignore late state transition
                }
              }
            } else if (ev.data === endedState) {
              this.playing[track] = false;
              if (this.desiredTrack === track && !this.silentMode) {
                try {
                  ev.target.seekTo(cfg.startSeconds, true);
                  ev.target.playVideo();
                } catch {
                  this.callbacks.onTrackUnavailable?.(track);
                }
              }
            } else {
              this.playing[track] = false;
            }
          },
          onError: () => {
            if (this.disposed) return;
            this.failed[track] = true;
            this.playing[track] = false;
            if (this.desiredTrack === track) {
              this.callbacks.onTrackUnavailable?.(track);
            }
          },
        },
      });
      this.players[track] = player;
    } catch {
      this.failed[track] = true;
      if (this.desiredTrack === track) {
        this.callbacks.onTrackUnavailable?.(track);
      }
    }
  }

  private applyPlayback(
    track: OfficialTrackId,
    restartFromStart: boolean,
  ): boolean {
    const custom = this.customAudios[track];
    if (custom) {
      if (restartFromStart) {
        try {
          custom.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata load
        }
      }
      custom.muted = this.silentMode;
      void custom.play().catch(() => {
        // Fallback smoothly if autoplay blocked before user gesture
      });
      this.playing[track] = true;
      this.callbacks.onOfficialPlaying?.(track);
      return true;
    }

    const yt = this.players[track];
    if (!yt || !this.ready[track] || this.failed[track]) {
      return false;
    }

    const cfg = OFFICIAL_TRACKS[track];
    try {
      yt.setVolume(cfg.volume);
      if (this.silentMode) {
        yt.mute();
      } else {
        yt.unMute();
      }
      if (restartFromStart) {
        yt.seekTo(cfg.startSeconds, true);
      }
      yt.playVideo();
      return this.playing[track];
    } catch {
      this.failed[track] = true;
      return false;
    }
  }

  private pauseTrack(track: OfficialTrackId): void {
    this.playing[track] = false;
    const custom = this.customAudios[track];
    if (custom) {
      try {
        custom.pause();
      } catch {
        // Ignore pause errors
      }
    }
    const yt = this.players[track];
    if (yt && this.ready[track]) {
      try {
        yt.pauseVideo();
      } catch {
        // Ignore pause errors
      }
    }
  }
}
