import type { ChaseTier } from "../types/game";
import {
  BeatClock,
  getCoinStreakFrequency,
  type BeatListener,
} from "./BeatClock";
import { OfficialSoundtrackPlayer } from "./OfficialSoundtrackPlayer";

export type SfxKind =
  | "LANE_ZIP"
  | "COMMS_CHIRP"
  | "COIN_CHIME"
  | "PUNCH_CRUNCH"
  | "GLITCH_BURST"
  | "STUMBLE_BUZZ"
  | "LEVEL_UP"
  | "MISSION_COMPLETED"
  | "OVERDRIVE_IGNITE";

export const CHASE_BPM_BY_TIER: Readonly<Record<ChaseTier, number>> = {
  1: 132,
  2: 148,
  3: 162,
};

export const AATHIRAM_DROP_DELAY_SEC = 3.35;

const MASTER_NOMINAL_GAIN = 0.75;
const MUSIC_NOMINAL_GAIN = 0.42;
const SFX_NOMINAL_GAIN = 0.65;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;
const MAX_CONCURRENT_SFX_PER_KIND = 3;

// D Mohanam / Hamsadhwani pentatonic palette (South Indian arcade lead)
const SITAR_MELODY_TIER_1: readonly (number | null)[] = [
  293.66, // D4 (Sa)
  null,
  369.99, // F#4 (Ga3)
  440.0, // A4 (Pa)
  null,
  369.99, // F#4
  329.63, // E4 (Ri2)
  null,
  293.66, // D4
  440.0, // A4
  493.88, // B4 (Da2)
  null,
  587.33, // D5 (Sa')
  null,
  493.88, // B4
  440.0, // A4
];

const SITAR_MELODY_TIER_2: readonly (number | null)[] = [
  293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 329.63, 293.66, 440.0,
  587.33, 659.25, 587.33, 493.88, 440.0, 369.99,
];

const SITAR_MELODY_TIER_3: readonly (number | null)[] = [
  587.33, // D5
  440.0, // A4
  659.25, // E5
  739.99, // F#5
  587.33, // D5
  493.88, // B4
  587.33, // D5
  440.0, // A4
  369.99, // F#4
  440.0, // A4
  587.33, // D5
  739.99, // F#5
  659.25, // E5
  587.33, // D5
  493.88, // B4
  440.0, // A4
];

// Driving 16-bit synth bass frequencies (D2 root)
const BASS_PATTERN_TIER_1: readonly (number | null)[] = [
  73.42,
  null,
  73.42,
  null,
  92.5,
  null,
  110.0,
  null,
  73.42,
  null,
  73.42,
  null,
  123.47,
  null,
  110.0,
  null,
];

const BASS_PATTERN_TIER_2: readonly (number | null)[] = [
  73.42,
  null,
  73.42,
  146.83,
  92.5,
  null,
  110.0,
  146.83,
  73.42,
  null,
  73.42,
  146.83,
  123.47,
  null,
  110.0,
  92.5,
];

const BASS_PATTERN_TIER_3: readonly (number | null)[] = [
  73.42, 146.83, 73.42, 146.83, 92.5, 146.83, 110.0, 164.81, 73.42, 146.83,
  73.42, 146.83, 123.47, 138.59, 146.83, 110.0,
];

type AudioContextConstructor = new (
  contextOptions?: AudioContextOptions,
) => AudioContext;

interface ScheduledStoppable {
  stop(when?: number): void;
  disconnect(): void;
}

function resolveAudioContextCtor(): AudioContextConstructor | null {
  if (typeof globalThis === "undefined") return null;
  const globalObj = globalThis as typeof globalThis & {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return globalObj.AudioContext ?? globalObj.webkitAudioContext ?? null;
}

function getNowMs(): number {
  if (
    typeof performance !== "undefined" &&
    typeof performance.now === "function"
  ) {
    return performance.now();
  }
  return Date.now();
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function createNoiseBuffer(ctx: AudioContext, durationSec = 1.5): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    channelData[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createDistortionCurve(drive = 28): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(samples);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + drive) * x * 20 * deg) / (Math.PI + drive * Math.abs(x));
  }
  return curve;
}

export class AudioEngine {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private peakLimiter: DynamicsCompressorNode | null = null;
  private onVisibilityResume: (() => void) | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private distortionCurve: Float32Array<ArrayBuffer> | null = null;

  private chaseBusGain: GainNode | null = null;
  private chaseDisconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private aathiramBusGain: GainNode | null = null;
  private aathiramNodes: ScheduledStoppable[] = [];
  private aathiramClearTimer: ReturnType<typeof setTimeout> | null = null;

  private silentMode = false;
  private disposed = false;

  private chaseLoopActive = false;
  private chaseTier: ChaseTier = 1;
  private currentBpm: number = CHASE_BPM_BY_TIER[1];
  private beatAnchorMs: number = getNowMs();
  private beatPhaseBase = 0;

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;

  private activeSfxEndTimes: Map<SfxKind, number[]> = new Map();
  private readonly soundtrack: OfficialSoundtrackPlayer;
  private readonly beatClock = new BeatClock(CHASE_BPM_BY_TIER[1]);

  constructor() {
    this.soundtrack = new OfficialSoundtrackPlayer({
      onOfficialPlaying: (track) => {
        if (track === "CHASE") {
          this.stopProceduralChaseOnly();
        } else if (track === "CLIMAX") {
          this.stopAathiramNodes();
        }
      },
      onTrackUnavailable: (track) => {
        if (
          track === "CHASE" &&
          this.chaseLoopActive &&
          !this.silentMode &&
          this.audioCtx &&
          this.musicGain &&
          this.schedulerTimer === null
        ) {
          this.ensureChaseBus();
          this.nextNoteTime = this.audioCtx.currentTime + 0.02;
          this.startSchedulerTimer();
        }
      },
    });
  }

  attachTierBAudio(audio?: {
    chaseLoop?: string | null;
    aathiramDrop?: string | null;
  }): void {
    if (!audio || this.disposed) return;
    this.soundtrack.setCustomTrackUrls(audio);
  }

  async init(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.soundtrack.init();
    if (this.audioCtx) {
      return;
    }

    const Ctor = resolveAudioContextCtor();
    if (!Ctor) {
      // Safe no-op in headless/SSR environments without Web Audio
      return;
    }

    let created: AudioContext | null = null;
    try {
      const ctx = new Ctor({ latencyHint: "interactive" });
      created = ctx;
      const masterGain = ctx.createGain();
      const musicGain = ctx.createGain();
      const sfxGain = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      const peakLimiter = ctx.createDynamicsCompressor();

      // Bus compressor (glue): evens out SFX stacking against the music.
      // Threshold is dBFS, not LUFS; this stage shapes the mix, it does not
      // guarantee a ceiling.
      limiter.threshold.setValueAtTime(-14, ctx.currentTime);
      limiter.knee.setValueAtTime(6, ctx.currentTime);
      limiter.ratio.setValueAtTime(8, ctx.currentTime);
      limiter.attack.setValueAtTime(0.003, ctx.currentTime);
      limiter.release.setValueAtTime(0.15, ctx.currentTime);

      // Brick-wall peak catcher: hard knee, high ratio, fast attack at -1 dBFS
      // so stacked hits never clip the output.
      peakLimiter.threshold.setValueAtTime(-1, ctx.currentTime);
      peakLimiter.knee.setValueAtTime(0, ctx.currentTime);
      peakLimiter.ratio.setValueAtTime(20, ctx.currentTime);
      peakLimiter.attack.setValueAtTime(0.001, ctx.currentTime);
      peakLimiter.release.setValueAtTime(0.08, ctx.currentTime);

      masterGain.gain.setValueAtTime(
        this.silentMode ? 0 : MASTER_NOMINAL_GAIN,
        ctx.currentTime,
      );
      musicGain.gain.setValueAtTime(MUSIC_NOMINAL_GAIN, ctx.currentTime);
      sfxGain.gain.setValueAtTime(SFX_NOMINAL_GAIN, ctx.currentTime);

      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(peakLimiter);
      peakLimiter.connect(ctx.destination);

      // Phone calls / Siri / lock screen leave the context "interrupted" or
      // "suspended"; try to resume as soon as the page is visible again
      // (unlock() still covers browsers that insist on a fresh gesture).
      this.onVisibilityResume = () => {
        if (document.visibilityState !== "visible" || this.disposed) return;
        const state = ctx.state as string;
        if (state === "suspended" || state === "interrupted") {
          void ctx.resume().catch(() => {
            // Needs a user gesture; unlock() will retry on the next tap.
          });
        }
      };
      document.addEventListener("visibilitychange", this.onVisibilityResume);

      this.audioCtx = ctx;
      this.masterGain = masterGain;
      this.musicGain = musicGain;
      this.sfxGain = sfxGain;
      this.limiter = limiter;
      this.peakLimiter = peakLimiter;
      this.noiseBuffer = createNoiseBuffer(ctx, 1.5);
      this.distortionCurve = createDistortionCurve(28);

      // If chase loop was started before AudioContext initialization, engage synth fallback unless official OST is active
      if (
        this.chaseLoopActive &&
        !this.silentMode &&
        !this.soundtrack.isTrackActive("CHASE") &&
        this.schedulerTimer === null
      ) {
        this.ensureChaseBus();
        this.nextNoteTime = ctx.currentTime + 0.02;
        this.startSchedulerTimer();
      }
    } catch {
      if (created && created.state !== "closed") {
        void created.close().catch(() => undefined);
      }
      this.audioCtx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.limiter = null;
      this.peakLimiter = null;
      this.noiseBuffer = null;
    }
  }

  unlock(): void {
    if (this.disposed) {
      return;
    }
    this.soundtrack.unlock();
    if (!this.audioCtx) {
      void this.init();
      return;
    }
    const ctxState = this.audioCtx.state as string;
    if (ctxState === "suspended" || ctxState === "interrupted") {
      void this.audioCtx.resume().catch(() => {
        // Ignore browser autoplay rejection until subsequent user gesture
      });
    }
  }

  setSilentMode(silent: boolean): void {
    this.silentMode = silent;
    this.soundtrack.setSilentMode(silent);
    if (silent) {
      if (this.schedulerTimer !== null) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      this.stopAathiramNodes();
    } else if (
      this.chaseLoopActive &&
      !this.soundtrack.isTrackActive("CHASE") &&
      this.audioCtx &&
      this.musicGain &&
      !this.disposed
    ) {
      this.ensureChaseBus();
      this.nextNoteTime = this.audioCtx.currentTime + 0.02;
      this.startSchedulerTimer();
    }
    if (this.disposed || !this.audioCtx || !this.masterGain) {
      return;
    }

    const now = this.audioCtx.currentTime;
    const target = silent ? 0 : MASTER_NOMINAL_GAIN;
    this.masterGain.gain.cancelScheduledValues(now);
    if (this.audioCtx.state === "running") {
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(target, now + 0.012);
    } else {
      this.masterGain.gain.setValueAtTime(target, now);
    }
  }

  isSilent(): boolean {
    return this.silentMode;
  }

  startChaseLoop(tier: ChaseTier): void {
    if (this.disposed) {
      return;
    }

    if (this.chaseLoopActive) {
      this.setChaseTier(tier);
      this.soundtrack.playTrack("CHASE", false);
      return;
    }

    this.chaseTier = tier;
    this.currentBpm = CHASE_BPM_BY_TIER[tier];
    this.beatAnchorMs = getNowMs();
    this.beatPhaseBase = 0;
    this.chaseLoopActive = true;
    this.stepIndex = 0;

    const officialActive = this.soundtrack.playTrack("CHASE", false);
    if (
      !officialActive &&
      !this.silentMode &&
      this.audioCtx &&
      this.musicGain
    ) {
      this.ensureChaseBus();
      this.nextNoteTime = this.audioCtx.currentTime + 0.02;
      this.startSchedulerTimer();
    }
  }

  setChaseTier(tier: ChaseTier): void {
    if (this.disposed) {
      return;
    }

    const now = getNowMs();
    const elapsedMs = now - this.beatAnchorMs;
    const currentBeats =
      this.beatPhaseBase + (elapsedMs / 60000) * this.currentBpm;
    const wrapped = ((currentBeats % 1) + 1) % 1;

    this.beatPhaseBase = wrapped >= 1 ? 0 : wrapped;
    this.beatAnchorMs = now;
    this.chaseTier = tier;
    this.currentBpm = CHASE_BPM_BY_TIER[tier];
  }

  stopChaseLoop(): void {
    this.chaseLoopActive = false;
    this.stopProceduralChaseOnly();
  }

  private stopProceduralChaseOnly(): void {
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }

    if (this.audioCtx && this.chaseBusGain) {
      const bus = this.chaseBusGain;
      const now = this.audioCtx.currentTime;
      try {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.linearRampToValueAtTime(0, now + 0.025);
      } catch {
        // Ignore teardown errors
      }
      this.chaseBusGain = null;
      if (this.chaseDisconnectTimer !== null) {
        clearTimeout(this.chaseDisconnectTimer);
      }
      this.chaseDisconnectTimer = setTimeout(() => {
        this.chaseDisconnectTimer = null;
        try {
          bus.disconnect();
        } catch {
          // Ignore already disconnected nodes
        }
      }, 60);
    }
  }

  triggerAathiramCue(): void {
    if (this.disposed) {
      return;
    }

    this.stopChaseLoop();
    this.stopAathiramNodes();

    // Anchor visual beat to the climax buildup (162 BPM urgency)
    this.chaseTier = 3;
    this.currentBpm = CHASE_BPM_BY_TIER[3];
    this.beatAnchorMs = getNowMs();
    this.beatPhaseBase = 0;

    // Switch official soundtrack immediately to Aathiram climax track
    const officialClimaxPlaying = this.soundtrack.playTrack("CLIMAX", true);

    if (
      officialClimaxPlaying ||
      this.silentMode ||
      !this.audioCtx ||
      this.audioCtx.state !== "running" ||
      !this.musicGain ||
      !this.noiseBuffer
    ) {
      return;
    }

    const ctx = this.audioCtx;
    const t0 = ctx.currentTime;
    const dropTime = t0 + AATHIRAM_DROP_DELAY_SEC;
    const preDropCutoff = dropTime - 0.035;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1.0, t0);
    bus.connect(this.musicGain);
    this.aathiramBusGain = bus;

    const tracked: ScheduledStoppable[] = [];

    // 1. Sub-bass tension sweep (0.00s -> 3.315s, brief 35ms vacuum before 3.35s drop)
    const subOsc = ctx.createOscillator();
    const subSaw = ctx.createOscillator();
    const subFilter = ctx.createBiquadFilter();
    const subGain = ctx.createGain();

    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(38, t0);
    subOsc.frequency.exponentialRampToValueAtTime(92, preDropCutoff);

    subSaw.type = "sawtooth";
    subSaw.frequency.setValueAtTime(38, t0);
    subSaw.frequency.exponentialRampToValueAtTime(92, preDropCutoff);

    subFilter.type = "lowpass";
    subFilter.Q.setValueAtTime(4.5, t0);
    subFilter.frequency.setValueAtTime(95, t0);
    subFilter.frequency.exponentialRampToValueAtTime(1450, preDropCutoff);

    subGain.gain.setValueAtTime(0.05, t0);
    subGain.gain.linearRampToValueAtTime(0.46, preDropCutoff - 0.04);
    subGain.gain.linearRampToValueAtTime(0.001, dropTime - 0.005);

    subOsc.connect(subFilter);
    subSaw.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(bus);

    subOsc.start(t0);
    subSaw.start(t0);
    subOsc.stop(dropTime);
    subSaw.stop(dropTime);
    tracked.push(subOsc, subSaw);

    // 2. Accelerating snare build (0.00s -> 3.315s)
    let snareTime = t0 + 0.06;
    while (snareTime < preDropCutoff) {
      const progress = clamp((snareTime - t0) / AATHIRAM_DROP_DELAY_SEC, 0, 1);
      const snareAmp = 0.08 + progress * 0.34;
      const snareFreq = 1050 + progress * 1900;
      this.scheduleSnareBuildHit(
        ctx,
        bus,
        snareTime,
        snareAmp,
        snareFreq,
        tracked,
      );

      if (progress < 0.42) {
        snareTime += 0.2;
      } else if (progress < 0.72) {
        snareTime += 0.11;
      } else {
        snareTime += 0.055;
      }
    }

    // 3. Mid-sequence title slam accent at ~1.80s ("AATHIRAM")
    const slamTime = t0 + 1.8;
    const slamOsc = ctx.createOscillator();
    const slamGain = ctx.createGain();
    slamOsc.type = "triangle";
    slamOsc.frequency.setValueAtTime(160, slamTime);
    slamOsc.frequency.exponentialRampToValueAtTime(42, slamTime + 0.26);
    slamGain.gain.setValueAtTime(0.001, slamTime);
    slamGain.gain.linearRampToValueAtTime(0.38, slamTime + 0.01);
    slamGain.gain.exponentialRampToValueAtTime(0.001, slamTime + 0.28);
    slamOsc.connect(slamGain);
    slamGain.connect(bus);
    slamOsc.start(slamTime);
    slamOsc.stop(slamTime + 0.3);
    tracked.push(slamOsc);

    // 4. Exact t = 3.35s distorted heavy bass + percussion drop
    const dropEnd = dropTime + 1.25;

    // Distorted 808 / Reese sub drop
    const dropBassA = ctx.createOscillator();
    const dropBassB = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    const dropFilter = ctx.createBiquadFilter();
    const dropBassGain = ctx.createGain();

    dropBassA.type = "sawtooth";
    dropBassA.frequency.setValueAtTime(124, dropTime);
    dropBassA.frequency.exponentialRampToValueAtTime(36.71, dropTime + 0.18); // D1

    dropBassB.type = "square";
    dropBassB.frequency.setValueAtTime(62, dropTime);
    dropBassB.frequency.exponentialRampToValueAtTime(36.71, dropTime + 0.16);
    dropBassB.detune.setValueAtTime(14, dropTime);

    shaper.curve = this.distortionCurve;
    shaper.oversample = "2x";

    dropFilter.type = "lowpass";
    dropFilter.Q.setValueAtTime(3.2, dropTime);
    dropFilter.frequency.setValueAtTime(2200, dropTime);
    dropFilter.frequency.exponentialRampToValueAtTime(240, dropEnd);

    dropBassGain.gain.setValueAtTime(0.001, dropTime);
    dropBassGain.gain.linearRampToValueAtTime(0.72, dropTime + 0.012);
    dropBassGain.gain.setValueAtTime(0.65, dropTime + 0.25);
    dropBassGain.gain.exponentialRampToValueAtTime(0.001, dropEnd);

    dropBassA.connect(shaper);
    dropBassB.connect(shaper);
    shaper.connect(dropFilter);
    dropFilter.connect(dropBassGain);
    dropBassGain.connect(bus);

    dropBassA.start(dropTime);
    dropBassB.start(dropTime);
    dropBassA.stop(dropEnd + 0.02);
    dropBassB.stop(dropEnd + 0.02);
    tracked.push(dropBassA, dropBassB);

    // Heavy kick impact + crash burst + brass power chord at t = 3.35s
    this.scheduleKick(ctx, bus, dropTime, 0.85, tracked);
    this.scheduleDropCrash(ctx, bus, dropTime, 0.55, tracked);
    this.scheduleDropStab(ctx, bus, dropTime, 0.32, tracked);

    // Aftershock percussion punches
    this.scheduleKick(ctx, bus, dropTime + 0.37, 0.65, tracked);
    this.scheduleDholakSlap(ctx, bus, dropTime + 0.74, 0.55, tracked);

    this.aathiramNodes = tracked;
    this.aathiramClearTimer = setTimeout(
      () => {
        this.aathiramNodes = [];
        if (this.aathiramBusGain === bus) {
          try {
            bus.disconnect();
          } catch {
            // Ignore teardown errors
          }
          this.aathiramBusGain = null;
        }
        this.aathiramClearTimer = null;
      },
      Math.ceil((AATHIRAM_DROP_DELAY_SEC + 1.4) * 1000),
    );
  }

  resumeClimaxLoop(): void {
    if (this.disposed || this.silentMode) {
      return;
    }
    this.soundtrack.playTrack("CLIMAX", false);
  }

  stopAllLoops(): void {
    this.stopChaseLoop();
    this.stopAathiramNodes();
    this.soundtrack.stopAll();
  }

  playSfx(kind: SfxKind, intensity = 1): void {
    if (
      this.disposed ||
      this.silentMode ||
      !this.audioCtx ||
      !this.sfxGain ||
      this.audioCtx.state !== "running"
    ) {
      return;
    }

    const scaled = clamp(intensity, 0, 1.5);
    if (scaled <= 0.01) {
      return;
    }

    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    const durationSec = this.getSfxDurationSec(kind);

    if (!this.tryAcquireSfxSlot(kind, now, durationSec)) {
      return;
    }

    switch (kind) {
      case "LANE_ZIP":
        this.playLaneZip(ctx, this.sfxGain, now, scaled);
        break;
      case "COMMS_CHIRP":
        this.playCommsChirp(ctx, this.sfxGain, now, scaled);
        break;
      case "COIN_CHIME":
        this.playCoinChime(ctx, this.sfxGain, now, scaled);
        break;
      case "PUNCH_CRUNCH":
        this.playPunchCrunch(ctx, this.sfxGain, now, scaled);
        break;
      case "GLITCH_BURST":
        this.playGlitchBurst(ctx, this.sfxGain, now, scaled);
        break;
      case "STUMBLE_BUZZ":
        this.playStumbleBuzz(ctx, this.sfxGain, now, scaled);
        break;
      case "LEVEL_UP":
        this.playLevelUpFanfare(ctx, this.sfxGain, now, scaled);
        break;
      case "MISSION_COMPLETED":
        this.playMissionCompletedFanfare(ctx, this.sfxGain, now, scaled);
        break;
      case "OVERDRIVE_IGNITE":
        this.playOverdriveIgnite(ctx, this.sfxGain, now, scaled);
        break;
    }
  }

  public onBeat(listener: BeatListener): () => void {
    return this.beatClock.subscribe(listener);
  }

  public syncBeatClock(
    nowMs: number,
    tier: ChaseTier,
    overdrive: boolean,
    aathiram: boolean,
  ): { beatIndex: number; phase: number } {
    this.beatClock.setTierStems(tier, overdrive, aathiram);
    return this.beatClock.tick(nowMs);
  }

  public playCoinStreak(streakIndex: number, intensity = 0.85): void {
    if (
      this.disposed ||
      this.silentMode ||
      !this.audioCtx ||
      !this.sfxGain ||
      this.audioCtx.state !== "running"
    ) {
      return;
    }
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    if (!this.tryAcquireSfxSlot("COIN_CHIME", now, 0.16)) {
      return;
    }
    const baseFreq = getCoinStreakFrequency(streakIndex);
    const notes = [baseFreq, baseFreq * 1.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.045;
      const dur = idx === 0 ? 0.055 : 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.15 * intensity, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + dur + 0.005);
    });
  }

  getBeatPhase(nowMs?: number): number {
    const now = nowMs ?? getNowMs();
    const elapsedMs = now - this.beatAnchorMs;
    const beats = this.beatPhaseBase + (elapsedMs / 60000) * this.currentBpm;
    const phase = ((beats % 1) + 1) % 1;
    return phase >= 1 ? 0 : phase;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.stopAllLoops();
    this.soundtrack.dispose();
    if (this.chaseDisconnectTimer !== null) {
      clearTimeout(this.chaseDisconnectTimer);
      this.chaseDisconnectTimer = null;
    }
    this.activeSfxEndTimes.clear();

    try {
      this.musicGain?.disconnect();
      this.sfxGain?.disconnect();
      this.masterGain?.disconnect();
      this.limiter?.disconnect();
      this.peakLimiter?.disconnect();
    } catch {
      // Ignore disconnect errors on shutdown
    }

    if (this.audioCtx && this.audioCtx.state !== "closed") {
      void this.audioCtx.close().catch(() => {
        // Ignore close errors
      });
    }

    if (this.onVisibilityResume && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.onVisibilityResume);
      this.onVisibilityResume = null;
    }

    this.audioCtx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.limiter = null;
    this.peakLimiter = null;
    this.noiseBuffer = null;
    this.distortionCurve = null;
  }

  private ensureChaseBus(): void {
    if (!this.audioCtx || !this.musicGain || this.chaseBusGain) {
      return;
    }
    const bus = this.audioCtx.createGain();
    bus.gain.setValueAtTime(1.0, this.audioCtx.currentTime);
    bus.connect(this.musicGain);
    this.chaseBusGain = bus;
  }

  private startSchedulerTimer(): void {
    if (this.schedulerTimer !== null) {
      return;
    }
    this.schedulerTimer = setInterval(() => {
      this.schedulerTick();
    }, LOOKAHEAD_MS);
  }

  private schedulerTick(): void {
    if (
      this.silentMode ||
      !this.chaseLoopActive ||
      !this.audioCtx ||
      !this.chaseBusGain ||
      this.audioCtx.state !== "running"
    ) {
      return;
    }

    const ctx = this.audioCtx;
    // Prevent catch-up burst if tab was backgrounded
    if (this.nextNoteTime < ctx.currentTime - 0.25) {
      this.nextNoteTime = ctx.currentTime + 0.02;
    }

    const bpm = CHASE_BPM_BY_TIER[this.chaseTier];
    const sixteenthSec = 15 / bpm;

    while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      this.scheduleChaseStep(
        ctx,
        this.chaseBusGain,
        this.stepIndex,
        this.nextNoteTime,
        sixteenthSec,
      );
      this.nextNoteTime += sixteenthSec;
      this.stepIndex = (this.stepIndex + 1) % 16;
    }
  }

  private scheduleChaseStep(
    ctx: AudioContext,
    bus: GainNode,
    step: number,
    time: number,
    stepSec: number,
  ): void {
    const tier = this.chaseTier;

    // 1. 16-bit synth bass
    const bassPattern =
      tier === 1
        ? BASS_PATTERN_TIER_1
        : tier === 2
          ? BASS_PATTERN_TIER_2
          : BASS_PATTERN_TIER_3;
    const bassFreq = bassPattern[step];
    if (bassFreq !== null) {
      this.scheduleSynthBassNote(
        ctx,
        bus,
        bassFreq,
        time,
        stepSec * 1.45,
        tier === 3 ? 0.34 : 0.28,
      );
    }

    // 2. Dholak / kick percussion
    const isKickStep =
      step === 0 ||
      step === 6 ||
      step === 8 ||
      (tier >= 2 && (step === 3 || step === 10)) ||
      (tier === 3 && step === 14);
    if (isKickStep) {
      this.scheduleKick(ctx, bus, time, step === 0 || step === 8 ? 0.56 : 0.42);
    }

    const isDholakSlap =
      step === 4 ||
      step === 12 ||
      (tier >= 2 && (step === 2 || step === 14)) ||
      (tier === 3 && step === 11);
    if (isDholakSlap) {
      this.scheduleDholakSlap(
        ctx,
        bus,
        time,
        step === 4 || step === 12 ? 0.36 : 0.22,
      );
    }

    const isShaker = step % 2 === 1 && (tier >= 2 || step % 4 === 1);
    if (isShaker) {
      this.scheduleGhungrooTick(ctx, bus, time, tier === 3 ? 0.14 : 0.1);
    }

    // 3. South Indian pentatonic sitar-pluck pattern
    const melody =
      tier === 1
        ? SITAR_MELODY_TIER_1
        : tier === 2
          ? SITAR_MELODY_TIER_2
          : SITAR_MELODY_TIER_3;
    const sitarFreq = melody[step];
    if (sitarFreq !== null) {
      const gamaka = step === 0 || step === 6 || step === 10 || step === 14;
      this.scheduleSitarPluck(
        ctx,
        bus,
        sitarFreq,
        time,
        stepSec * 1.85,
        gamaka,
        tier === 3 ? 0.24 : 0.2,
      );
    }
  }

  private scheduleSynthBassNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    durationSec: number,
    gainLevel: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, time);

    filter.type = "lowpass";
    filter.Q.setValueAtTime(3.0, time);
    filter.frequency.setValueAtTime(920, time);
    filter.frequency.exponentialRampToValueAtTime(220, time + durationSec);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainLevel, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    osc.stop(time + durationSec + 0.01);
  }

  private scheduleSitarPluck(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    durationSec: number,
    withGamaka: boolean,
    gainLevel: number,
  ): void {
    const mainOsc = ctx.createOscillator();
    const sympatheticOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    mainOsc.type = "sawtooth";
    sympatheticOsc.type = "triangle";

    if (withGamaka) {
      // Subtle Carnatic meend / gamaka slide into the target swara
      mainOsc.frequency.setValueAtTime(freq * 0.94, time);
      mainOsc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);
      sympatheticOsc.frequency.setValueAtTime(freq * 2 * 0.96, time);
      sympatheticOsc.frequency.exponentialRampToValueAtTime(
        freq * 2,
        time + 0.045,
      );
    } else {
      mainOsc.frequency.setValueAtTime(freq, time);
      sympatheticOsc.frequency.setValueAtTime(freq * 2, time);
    }

    filter.type = "bandpass";
    filter.Q.setValueAtTime(2.6, time);
    filter.frequency.setValueAtTime(Math.min(4800, freq * 5.2), time);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(480, freq * 1.4),
      time + durationSec,
    );

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainLevel, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

    mainOsc.connect(filter);
    sympatheticOsc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    mainOsc.start(time);
    sympatheticOsc.start(time);
    mainOsc.stop(time + durationSec + 0.01);
    sympatheticOsc.stop(time + durationSec + 0.01);
  }

  private scheduleKick(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainLevel: number,
    tracked?: ScheduledStoppable[],
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.095);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainLevel, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.14);
    if (tracked) tracked.push(osc);
  }

  private scheduleDholakSlap(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainLevel: number,
    tracked?: ScheduledStoppable[],
  ): void {
    // Resonant dayan drum skin tone
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = "triangle";
    bodyOsc.frequency.setValueAtTime(410, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(245, time + 0.055);
    bodyGain.gain.setValueAtTime(gainLevel * 0.7, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(dest);
    bodyOsc.start(time);
    bodyOsc.stop(time + 0.07);
    if (tracked) tracked.push(bodyOsc);

    // Crisp rim transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1950, time);
      filter.Q.setValueAtTime(3.2, time);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(gainLevel * 0.6, time);
      nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(time);
      noise.stop(time + 0.055);
      if (tracked) tracked.push(noise);
    }
  }

  private scheduleGhungrooTick(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainLevel: number,
  ): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(6400, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(time);
    noise.stop(time + 0.03);
  }

  private scheduleSnareBuildHit(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainLevel: number,
    cutoffHz: number,
    tracked: ScheduledStoppable[],
  ): void {
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(cutoffHz, time);
      filter.Q.setValueAtTime(1.8, time);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(gainLevel, time);
      nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(time);
      noise.stop(time + 0.06);
      tracked.push(noise);
    }

    const tone = ctx.createOscillator();
    const tGain = ctx.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(195, time);
    tone.frequency.exponentialRampToValueAtTime(115, time + 0.045);
    tGain.gain.setValueAtTime(gainLevel * 0.5, time);
    tGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    tone.connect(tGain);
    tGain.connect(dest);
    tone.start(time);
    tone.stop(time + 0.055);
    tracked.push(tone);
  }

  private scheduleDropCrash(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainLevel: number,
    tracked: ScheduledStoppable[],
  ): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(1900, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.85);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(time);
    noise.stop(time + 0.88);
    tracked.push(noise);
  }

  private scheduleDropStab(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainLevel: number,
    tracked: ScheduledStoppable[],
  ): void {
    const freqs = [146.83, 220.0, 293.66]; // D3 + A3 + D4 power chord
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(3400, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + 0.9);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainLevel, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.95);

    filter.connect(gain);
    gain.connect(dest);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + 0.98);
      tracked.push(osc);
    }
  }

  private stopAathiramNodes(): void {
    if (this.aathiramClearTimer !== null) {
      clearTimeout(this.aathiramClearTimer);
      this.aathiramClearTimer = null;
    }

    for (const node of this.aathiramNodes) {
      try {
        node.stop(0);
      } catch {
        // Ignore already stopped nodes
      }
      try {
        node.disconnect();
      } catch {
        // Ignore already disconnected nodes
      }
    }
    this.aathiramNodes = [];

    if (this.aathiramBusGain) {
      try {
        this.aathiramBusGain.disconnect();
      } catch {
        // Ignore already disconnected bus
      }
      this.aathiramBusGain = null;
    }
  }

  private tryAcquireSfxSlot(
    kind: SfxKind,
    nowSec: number,
    durationSec: number,
  ): boolean {
    const list = this.activeSfxEndTimes.get(kind) ?? [];
    const active = list.filter((endTime) => endTime > nowSec);
    if (active.length >= MAX_CONCURRENT_SFX_PER_KIND) {
      this.activeSfxEndTimes.set(kind, active);
      return false;
    }
    active.push(nowSec + durationSec);
    this.activeSfxEndTimes.set(kind, active);
    return true;
  }

  private getSfxDurationSec(kind: SfxKind): number {
    switch (kind) {
      case "LANE_ZIP":
        return 0.095;
      case "COMMS_CHIRP":
        return 0.14;
      case "COIN_CHIME":
        return 0.19;
      case "PUNCH_CRUNCH":
        return 0.11;
      case "GLITCH_BURST":
        return 0.15;
      case "STUMBLE_BUZZ":
        return 0.25;
      case "LEVEL_UP":
        return 0.42;
      case "MISSION_COMPLETED":
        return 0.58;
      case "OVERDRIVE_IGNITE":
        return 0.4;
    }
  }

  private playLaneZip(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.095);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(3400, now + 0.08);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14 * intensity, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.09);
    }
  }

  private playCommsChirp(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    // Brief radio squelch burst
    if (this.noiseBuffer) {
      const squelch = ctx.createBufferSource();
      squelch.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(2400, now);
      filter.Q.setValueAtTime(3.0, now);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.16 * intensity, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      squelch.connect(filter);
      filter.connect(sGain);
      sGain.connect(dest);
      squelch.start(now);
      squelch.stop(now + 0.035);
    }

    // Maya dual-tone radio chirp
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1320, now + 0.025);
    osc.frequency.setValueAtTime(1760, now + 0.07);

    gain.gain.setValueAtTime(0.001, now + 0.025);
    gain.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.032);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.135);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now + 0.025);
    osc.stop(now + 0.14);
  }

  private playCoinChime(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    const notes = [987.77, 1318.51]; // B5 -> E6 arcade chime
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const dur = idx === 0 ? 0.065 : 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16 * intensity, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(start);
      osc.stop(start + dur + 0.005);
    });
  }

  private playPunchCrunch(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    // Sub impact thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45 * intensity, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);

    // Distorted mid crunch noise
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(980, now);
      filter.Q.setValueAtTime(1.4, now);
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.distortionCurve;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.3 * intensity, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      noise.connect(filter);
      filter.connect(shaper);
      shaper.connect(nGain);
      nGain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.08);
    }
  }

  private playGlitchBurst(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    // Stuttered cyan white-noise bursts
    if (this.noiseBuffer) {
      const slices = [0, 0.055, 0.1];
      slices.forEach((offset, idx) => {
        const start = now + offset;
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer!;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.setValueAtTime(1800 + idx * 950, start);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.28 * intensity, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.036);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        noise.start(start);
        noise.stop(start + 0.04);
      });
    }

    // Brief digital square drop
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.setValueAtTime(96, now + 0.055);
    oscGain.gain.setValueAtTime(0.14 * intensity, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playStumbleBuzz(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const gain = ctx.createGain();

    oscA.type = "sawtooth";
    oscB.type = "square";
    oscA.frequency.setValueAtTime(118, now);
    oscA.frequency.linearRampToValueAtTime(74, now + 0.23);
    oscB.frequency.setValueAtTime(124, now);
    oscB.frequency.linearRampToValueAtTime(79, now + 0.23);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26 * intensity, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(dest);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.25);
    oscB.stop(now + 0.25);
  }

  private playLevelUpFanfare(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    const notes = [587.33, 739.99, 880.0, 1174.66]; // D5 -> F#5 -> A5 -> D6
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.07;
      const dur = idx === notes.length - 1 ? 0.2 : 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18 * intensity, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    });
  }

  private playMissionCompletedFanfare(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    const notes = [587.33, 880.0, 987.77, 1174.66, 1479.98]; // D5 A5 B5 D6 F#6
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const dur = idx === notes.length - 1 ? 0.24 : 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2 * intensity, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    });

    // Warm root support
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = "triangle";
    bass.frequency.setValueAtTime(293.66, now);
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.22 * intensity, now + 0.02);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    bass.connect(bGain);
    bGain.connect(dest);
    bass.start(now);
    bass.stop(now + 0.58);
  }

  private playOverdriveIgnite(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    intensity: number,
  ): void {
    // Rising overdrive engine roar
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.34);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.39);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.4);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(3600, now + 0.32);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22 * intensity, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.38);
    }
  }
}
