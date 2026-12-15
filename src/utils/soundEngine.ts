// Polyphonic Swiss Music Box & Web Audio Engine for Drumov's Party
// Features:
// 1. Warm Polyphonic Brahms' Lullaby ("Колыбельная Брамса") with soft harp chords & bell sustain
// 2. "Тест звука" crystal chime
// 3. Harmonic heartbeat for 3 - 2 - 1 countdown
// 4. Mechanical Fortune Wheel clicks (fast -> slow) with cached noise buffers
// 5. 5-Second Pure Color rising harmonic suspense drone
// 6. Grand Fanfare on reveal

import {
  ROULETTE_FINAL_PEG_HIT_PROGRESS,
  ROULETTE_SUSPENSE_SWELL_PROGRESS,
  ROULETTE_SPLIT_LOCK_PROGRESS,
} from './revealLogic';

interface LullabyEvent {
  melodyFreq: number;
  bassFreq?: number;
  harmonyFreq?: number;
  beats: number; // duration in eighth-note steps
}

// Authentic Brahms' Lullaby in C Major (3/4 waltz feel) with warm bass & harmony
const BRAHMS_LULLABY_SCORE: LullabyEvent[] = [
  // Pickup: E5 E5
  { melodyFreq: 659.25, beats: 1 },
  { melodyFreq: 659.25, beats: 1 },
  // Bar 1: G5 (4) E5 (1) E5 (1)
  { melodyFreq: 783.99, bassFreq: 261.63, harmonyFreq: 392.0, beats: 4 },
  { melodyFreq: 659.25, beats: 1 },
  { melodyFreq: 659.25, beats: 1 },
  // Bar 2: G5 (4) E5 (1) G5 (1)
  { melodyFreq: 783.99, bassFreq: 261.63, harmonyFreq: 523.25, beats: 4 },
  { melodyFreq: 659.25, beats: 1 },
  { melodyFreq: 783.99, beats: 1 },
  // Bar 3: C6 (2) B5 (2) A5 (2)
  { melodyFreq: 1046.5, bassFreq: 349.23, harmonyFreq: 523.25, beats: 2 },
  { melodyFreq: 987.77, beats: 2 },
  { melodyFreq: 880.0, harmonyFreq: 523.25, beats: 2 },
  // Bar 4: A5 (2) G5 (2) D5 (1) E5 (1)
  { melodyFreq: 880.0, bassFreq: 392.0, harmonyFreq: 493.88, beats: 2 },
  { melodyFreq: 783.99, harmonyFreq: 523.25, beats: 2 },
  { melodyFreq: 587.33, beats: 1 },
  { melodyFreq: 659.25, beats: 1 },
  // Bar 5: F5 (2) D5 (2) D5 (1) E5 (1)
  { melodyFreq: 698.46, bassFreq: 196.0, harmonyFreq: 493.88, beats: 2 },
  { melodyFreq: 587.33, beats: 2 },
  { melodyFreq: 587.33, beats: 1 },
  { melodyFreq: 659.25, beats: 1 },
  // Bar 6: F5 (4) D5 (1) F5 (1)
  { melodyFreq: 698.46, bassFreq: 196.0, harmonyFreq: 493.88, beats: 4 },
  { melodyFreq: 587.33, beats: 1 },
  { melodyFreq: 698.46, beats: 1 },
  // Bar 7: B5 (1) A5 (1) G5 (2) B5 (2)
  { melodyFreq: 987.77, bassFreq: 196.0, harmonyFreq: 493.88, beats: 1 },
  { melodyFreq: 880.0, beats: 1 },
  { melodyFreq: 783.99, harmonyFreq: 493.88, beats: 2 },
  { melodyFreq: 987.77, beats: 2 },
  // Bar 8: C6 (4) C5 (1) C5 (1)
  { melodyFreq: 1046.5, bassFreq: 261.63, harmonyFreq: 523.25, beats: 4 },
  { melodyFreq: 523.25, beats: 1 },
  { melodyFreq: 523.25, beats: 1 },
  // Bar 9: C6 (4) A5 (1) F5 (1)
  { melodyFreq: 1046.5, bassFreq: 349.23, harmonyFreq: 698.46, beats: 4 },
  { melodyFreq: 880.0, beats: 1 },
  { melodyFreq: 698.46, beats: 1 },
  // Bar 10: G5 (4) E5 (1) C5 (1)
  { melodyFreq: 783.99, bassFreq: 261.63, harmonyFreq: 523.25, beats: 4 },
  { melodyFreq: 659.25, beats: 1 },
  { melodyFreq: 523.25, beats: 1 },
  // Bar 11: F5 (2) G5 (2) A5 (2)
  { melodyFreq: 698.46, bassFreq: 196.0, harmonyFreq: 493.88, beats: 2 },
  { melodyFreq: 783.99, beats: 2 },
  { melodyFreq: 880.0, harmonyFreq: 587.33, beats: 2 },
  // Bar 12: G5 (4) C5 (1) C5 (1)
  { melodyFreq: 783.99, bassFreq: 261.63, harmonyFreq: 523.25, beats: 4 },
  { melodyFreq: 523.25, beats: 1 },
  { melodyFreq: 523.25, beats: 1 },
  // Bar 13: C6 (4) A5 (1) F5 (1)
  { melodyFreq: 1046.5, bassFreq: 349.23, harmonyFreq: 698.46, beats: 4 },
  { melodyFreq: 880.0, beats: 1 },
  { melodyFreq: 698.46, beats: 1 },
  // Bar 14: G5 (4) E5 (1) C5 (1)
  { melodyFreq: 783.99, bassFreq: 261.63, harmonyFreq: 523.25, beats: 4 },
  { melodyFreq: 659.25, beats: 1 },
  { melodyFreq: 523.25, beats: 1 },
  // Bar 15: F5 (2) E5 (2) D5 (2)
  { melodyFreq: 698.46, bassFreq: 196.0, harmonyFreq: 493.88, beats: 2 },
  { melodyFreq: 659.25, beats: 2 },
  { melodyFreq: 587.33, harmonyFreq: 493.88, beats: 2 },
  // Bar 16: C5 (4)
  { melodyFreq: 523.25, bassFreq: 261.63, harmonyFreq: 392.0, beats: 4 },
];

export const BACKGROUND_BGM_SRC =
  '/assets/aistudio/kontraa_skeleton_improvisation_soft_bgm__1__659d05ff.mp3';

export const BACKGROUND_BGM_PLAYBACK_RATE = 0.98;

export const QUESTIONNAIRE_SELECT_PEAK_GAIN = 0.19;
export const QUESTIONNAIRE_SELECT_HARMONIC_GAIN = 0.045;
export const QUESTIONNAIRE_CONFIRM_PEAK_GAIN = 0.185;

export interface VelvetNoteSpec {
  freqHz: number;
  delaySec: number;
  durationSec: number;
  attackSec: number;
  peakGain: number;
  filterStartHz: number;
  filterEndHz: number;
}

const SOFT_SELECT_SCALE_HZ = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25] as const;

const SOFT_CONFIRM_CADENCES: ReadonlyArray<readonly [number, number, number]> = [
  [392.0, 523.25, 659.25], // G4 -> C5 -> E5 (warm Cmaj bloom)
  [440.0, 587.33, 659.25], // A4 -> D5 -> E5 (soft hopeful lift)
  [493.88, 659.25, 783.99], // B4 -> E5 -> G5 (gentle tender glow)
  [523.25, 659.25, 783.99], // C5 -> E5 -> G5 (joyful lullaby smile)
];

/**
 * Pure acoustic recipe for soft, pillowy felt-kalimba / silk-harp option selection:
 * warm mid-register fundamental + cozy sub-octave cushion + whispered fifth shimmer,
 * all sculpted with a soft low-pass sweep (< 1650Hz) and cushioned 24ms+ attack.
 */
export function getQuestionnaireSelectSoundSpec(pitchIndex = 0): VelvetNoteSpec[] {
  const freq = SOFT_SELECT_SCALE_HZ[Math.abs(pitchIndex) % SOFT_SELECT_SCALE_HZ.length];
  return [
    // Warm sub-octave cushion for plush acoustic roundness
    {
      freqHz: freq * 0.5,
      delaySec: 0,
      durationSec: 0.32,
      attackSec: 0.028,
      peakGain: 0.052,
      filterStartHz: 720,
      filterEndHz: 400,
    },
    // Silky primary felt-harp voice
    {
      freqHz: freq,
      delaySec: 0,
      durationSec: 0.4,
      attackSec: 0.024,
      peakGain: QUESTIONNAIRE_SELECT_PEAK_GAIN,
      filterStartHz: 1580,
      filterEndHz: 740,
    },
    // Whisper-soft consonant fifth halo (gentle magic bloom, never shrill)
    {
      freqHz: Number((freq * 1.498).toFixed(2)),
      delaySec: 0.016,
      durationSec: 0.3,
      attackSec: 0.028,
      peakGain: QUESTIONNAIRE_SELECT_HARMONIC_GAIN,
      filterStartHz: 1520,
      filterEndHz: 760,
    },
  ];
}

/**
 * Pure acoustic recipe for tender, velvety two-note ascending harp confirmation ("Подтвердить"):
 * warm pillowy bass root + gentle rising 2-note grace cadence + delicate consonant major halo.
 */
export function getQuestionnaireConfirmSoundSpec(stepIndex = 0): VelvetNoteSpec[] {
  const [firstHz, secondHz, haloHz] =
    SOFT_CONFIRM_CADENCES[Math.abs(stepIndex) % SOFT_CONFIRM_CADENCES.length];
  return [
    // Pillowy warm bass cushion holding softly beneath the confirmation cadence
    {
      freqHz: firstHz * 0.5,
      delaySec: 0,
      durationSec: 0.54,
      attackSec: 0.034,
      peakGain: 0.06,
      filterStartHz: 680,
      filterEndHz: 380,
    },
    // First velvet harp pluck
    {
      freqHz: firstHz,
      delaySec: 0,
      durationSec: 0.44,
      attackSec: 0.026,
      peakGain: 0.145,
      filterStartHz: 1540,
      filterEndHz: 720,
    },
    // Second ascending velvet bloom (soft joyful resolution)
    {
      freqHz: secondHz,
      delaySec: 0.062,
      durationSec: 0.56,
      attackSec: 0.028,
      peakGain: QUESTIONNAIRE_CONFIRM_PEAK_GAIN,
      filterStartHz: 1700,
      filterEndHz: 760,
    },
    // Delicate airy consonant chord shimmer
    {
      freqHz: haloHz,
      delaySec: 0.118,
      durationSec: 0.48,
      attackSec: 0.032,
      peakGain: 0.044,
      filterStartHz: 1580,
      filterEndHz: 740,
    },
  ];
}

class RevealSoundEngine {
  private ctx: AudioContext | null = null;
  private hasUserGesture = false;
  private isMuted = false;
  private activeNodes: Set<AudioNode> = new Set();
  private musicBoxTimer: number | null = null;
  private musicBoxPlaying = false;
  private scoreIndex = 0;
  private bgmAudio: HTMLAudioElement | null = null;
  private isRouletteActive = false;
  private isRevealModalActive = false;
  private isRelationChosen = false;
  private isBackgroundPausedByUser = false;
  private lastPegClickMs = 0;
  private cachedApplauseBuffer: AudioBuffer | null = null;
  private cachedBufferMap: Map<string, AudioBuffer> = new Map();

  private getOrCreateBuffer(
    ctx: AudioContext,
    key: string,
    lengthSamples: number,
    fill: (data: Float32Array) => void
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate || 44100;
    const cacheKey = `${key}:${sampleRate}:${lengthSamples}`;
    const existing = this.cachedBufferMap.get(cacheKey);
    if (existing) return existing;
    const buf = ctx.createBuffer(1, lengthSamples, sampleRate);
    fill(buf.getChannelData(0));
    this.cachedBufferMap.set(cacheKey, buf);
    return buf;
  }

  /**
   * Pre-generates noise/impulse AudioBuffers once on idle/unlock so spin clicks, rumble swell,
   * velvet whooshes, glitches, and finger snaps run with zero main-thread sample-loop spikes.
   */
  public warmBuffers() {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    const sampleRate = ctx.sampleRate || 44100;

    const snapSamples = Math.max(128, Math.floor(sampleRate * 0.014));
    this.getOrCreateBuffer(ctx, 'peg_snap', snapSamples, (data) => {
      for (let i = 0; i < snapSamples; i++) {
        const env = Math.pow(1 - i / snapSamples, 2.8);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    });

    const totalRumbleSamples = Math.max(
      1,
      Math.floor(sampleRate * ROULETTE_SOUND_CUE_SPECS.suspenseRumbleDurationSec)
    );
    this.getOrCreateBuffer(ctx, 'brown_rumble', totalRumbleSamples, (data) => {
      let lastBrown = 0;
      for (let i = 0; i < totalRumbleSamples; i += 1) {
        const white = Math.random() * 2 - 1;
        lastBrown = (lastBrown + 0.045 * white) / 1.045;
        data[i] = Math.max(-1, Math.min(1, lastBrown * 3.1));
      }
    });

    const crackLen = Math.max(64, Math.floor(sampleRate * 0.036));
    this.getOrCreateBuffer(ctx, 'snap_crack', crackLen, (data) => {
      for (let i = 0; i < crackLen; i++) {
        const tNorm = i / crackLen;
        const env =
          tNorm < 0.18 ? 0.28 * (tNorm / 0.18) : Math.pow(1 - (tNorm - 0.18) / 0.82, 3.1);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    });

    const roomLen = Math.max(64, Math.floor(sampleRate * 0.076));
    this.getOrCreateBuffer(ctx, 'snap_room', roomLen, (data) => {
      for (let i = 0; i < roomLen; i++) {
        const decay = Math.pow(1 - i / roomLen, 2.4);
        data[i] = (Math.random() * 2 - 1) * decay * 0.22;
      }
    });
  }

  private getBgmElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgmAudio) {
      const audio = new Audio(BACKGROUND_BGM_SRC);
      audio.loop = true;
      audio.volume = 0.65;
      audio.defaultPlaybackRate = BACKGROUND_BGM_PLAYBACK_RATE;
      audio.playbackRate = BACKGROUND_BGM_PLAYBACK_RATE;
      audio.preload = 'auto';
      audio.onplaying = () => {
        this.stopMusicBox();
      };
      audio.onerror = () => {
        if (this.hasUserGesture && this.isRelationChosen && !this.isRouletteActive && !this.isMuted) {
          this.startMusicBox();
        }
      };
      this.bgmAudio = audio;
    }
    this.bgmAudio.defaultPlaybackRate = BACKGROUND_BGM_PLAYBACK_RATE;
    this.bgmAudio.playbackRate = BACKGROUND_BGM_PLAYBACK_RATE;
    return this.bgmAudio;
  }

  public unlockAudioContext() {
    this.hasUserGesture = true;
    const ctx = this.getContext();
    if (ctx) {
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => this.warmBuffers(), { timeout: 600 });
      } else {
        this.warmBuffers();
      }
    }
  }

  public activateBackgroundMusicAfterRelation() {
    this.isRelationChosen = true;
    if (this.isBackgroundPausedByUser || this.isMuted) {
      return;
    }
    this.isMuted = false;
    this.ensureBackgroundTrackPlaying();
  }

  public setBackgroundPaused(paused: boolean) {
    this.isBackgroundPausedByUser = paused;
    if (paused) {
      this.pauseBackgroundTrack();
    } else {
      this.isMuted = false;
      this.isRelationChosen = true;
      this.ensureBackgroundTrackPlaying();
    }
  }

  public isBackgroundPaused(): boolean {
    return this.isBackgroundPausedByUser;
  }

  public hasActivatedBackgroundMusic(): boolean {
    return this.isRelationChosen;
  }

  public setRevealModalActive(active: boolean) {
    this.isRevealModalActive = active;
    if (active) {
      this.pauseBackgroundTrack();
    } else {
      this.isRouletteActive = false;
      if (this.isRelationChosen && !this.isMuted && !this.isBackgroundPausedByUser) {
        this.ensureBackgroundTrackPlaying();
      }
    }
  }

  public isRevealSequenceActive(): boolean {
    return this.isRouletteActive || this.isRevealModalActive;
  }

  public ensureBackgroundTrackPlaying() {
    if (
      !this.isRelationChosen ||
      this.isRouletteActive ||
      this.isRevealModalActive ||
      this.isMuted ||
      this.isBackgroundPausedByUser
    ) {
      return;
    }
    if (typeof document !== 'undefined') {
      const domAudio = document.querySelector<HTMLAudioElement>(
        'audio[data-testid="continuous-bgm-audio"]'
      );
      if (domAudio) {
        const trackRate = Number(domAudio.dataset.playbackRate) || BACKGROUND_BGM_PLAYBACK_RATE;
        domAudio.muted = domAudio.dataset.userMuted === 'true';
        domAudio.volume = 0.65;
        domAudio.defaultPlaybackRate = trackRate;
        domAudio.playbackRate = trackRate;
        domAudio.onplaying = () => {
          this.stopMusicBox();
        };
        if (domAudio.paused) {
          domAudio
            .play()
            .then(() => {
              this.stopMusicBox();
            })
            .catch(() => {
              if (
                this.hasUserGesture &&
                !this.isMuted &&
                !this.isRouletteActive &&
                !this.isRevealModalActive
              ) {
                this.startMusicBox();
              }
            });
        } else {
          this.stopMusicBox();
        }
        return;
      }
    }
    const audio = this.getBgmElement();
    if (!audio) return;
    audio.muted = false;
    audio.defaultPlaybackRate = BACKGROUND_BGM_PLAYBACK_RATE;
    audio.playbackRate = BACKGROUND_BGM_PLAYBACK_RATE;
    if (audio.paused) {
      audio
        .play()
        .then(() => {
          this.stopMusicBox();
        })
        .catch(() => {
          if (
            this.hasUserGesture &&
            !this.isMuted &&
            !this.isRouletteActive &&
            !this.isRevealModalActive
          ) {
            this.startMusicBox();
          }
        });
    } else {
      this.stopMusicBox();
    }
  }

  public pauseBackgroundTrack() {
    this.stopMusicBox();
    if (typeof document !== 'undefined') {
      const domAudio = document.querySelector<HTMLAudioElement>(
        'audio[data-testid="continuous-bgm-audio"]'
      );
      if (domAudio && !domAudio.paused) {
        domAudio.pause();
      }
    }
    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
  }

  public pauseBackgroundTrackForRoulette() {
    this.isRouletteActive = true;
    this.pauseBackgroundTrack();
  }

  public startRouletteSpin() {
    this.hasUserGesture = true;
    this.isRouletteActive = true;
    this.lastPegClickMs = 0;
    this.pauseBackgroundTrackForRoulette();
  }

  public stopRouletteSpin() {
    this.isRouletteActive = false;
  }

  public resumeBackgroundTrackAfterRoulette() {
    this.isRouletteActive = false;
    this.isRevealModalActive = false;
    if (this.isRelationChosen && !this.isMuted && !this.isBackgroundPausedByUser) {
      this.ensureBackgroundTrackPlaying();
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.hasUserGesture) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    this.isBackgroundPausedByUser = muted;
    if (muted) {
      this.pauseBackgroundTrack();
    } else {
      this.isRelationChosen = true;
      if (!this.isRouletteActive && !this.isRevealModalActive) {
        this.ensureBackgroundTrackPlaying();
      }
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public isMusicBoxActive(): boolean {
    return !this.isRouletteActive && !this.isRevealModalActive && !this.isMuted;
  }

  public isMusicBoxCurrentlyPlaying(): boolean {
    return (
      this.musicBoxPlaying &&
      !this.isMuted &&
      !this.isRouletteActive &&
      !this.isRevealModalActive
    );
  }

  public stopAll() {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    this.activeNodes.clear();
  }

  /**
   * Gracefully ramps down all currently playing WebAudio nodes (e.g. the velvet snap resolution chord)
   * over `fadeDurationSec` so the handoff into the reveal video soundtrack has zero abrupt audio clicks.
   */
  public fadeOutActiveAudio(fadeDurationSec = 0.38) {
    const ctx = this.ctx;
    if (!ctx || this.activeNodes.size === 0) {
      this.stopAll();
      return;
    }

    const now = ctx.currentTime;
    const safeFade = Math.max(0.06, Math.min(1.2, fadeDurationSec));
    const snapshot = Array.from(this.activeNodes);

    for (const node of snapshot) {
      if ('gain' in node && (node as GainNode).gain) {
        const gainParam = (node as GainNode).gain;
        try {
          const currentVal = Math.max(0.0001, gainParam.value);
          gainParam.cancelScheduledValues(now);
          gainParam.setValueAtTime(currentVal, now);
          gainParam.linearRampToValueAtTime(0.0001, now + safeFade);
        } catch {
          // ignore locked AudioParam
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        for (const node of snapshot) {
          if (!this.activeNodes.has(node)) continue;
          try {
            if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
              (node as OscillatorNode).stop();
            }
            node.disconnect();
          } catch {
            // ignore already stopped
          }
          this.activeNodes.delete(node);
        }
      }, Math.ceil((safeFade + 0.05) * 1000));
    }
  }

  /**
   * Ultra-lightweight celesta note (1 oscillator + 1 gain node, zero BiquadFilter overhead)
   */
  private playWarmCelestaNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    peakGain: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0005, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    this.activeNodes.add(osc);
    this.activeNodes.add(gain);

    osc.start(startTime);
    const stopTime = startTime + durationSec + 0.02;
    osc.stop(stopTime);

    osc.onended = () => {
      this.activeNodes.delete(osc);
      this.activeNodes.delete(gain);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  public playSoundTestChime() {
    this.hasUserGesture = true;
    this.isMuted = false;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chimeNotes = [523.25, 659.25, 783.99, 1046.5];

    chimeNotes.forEach((freq, idx) => {
      this.playWarmCelestaNote(ctx, freq, now + idx * 0.12, 0.9, 0.18);
    });
  }

  public startMusicBox() {
    if (typeof window === 'undefined' || !this.hasUserGesture) return;
    this.isMuted = false;
    const ctx = this.getContext();
    if (!ctx) return;

    if (this.musicBoxTimer !== null) {
      window.clearTimeout(this.musicBoxTimer);
      this.musicBoxTimer = null;
    }
    this.musicBoxPlaying = true;

    const eighthNoteMs = 310;

    const scheduleNextEvent = () => {
      if (!this.musicBoxPlaying || this.isMuted) return;
      const c = this.getContext();
      if (!c) return;

      const ev = BRAHMS_LULLABY_SCORE[this.scoreIndex % BRAHMS_LULLABY_SCORE.length];
      this.scoreIndex += 1;

      const now = c.currentTime;
      const noteDurationSec = Math.max(0.8, ((ev.beats * eighthNoteMs) / 1000) * 1.35);

      this.playWarmCelestaNote(c, ev.melodyFreq, now, noteDurationSec, 0.13);
      if (ev.bassFreq) {
        this.playWarmCelestaNote(c, ev.bassFreq, now, noteDurationSec * 1.2, 0.08);
      }

      this.musicBoxTimer = window.setTimeout(
        scheduleNextEvent,
        ev.beats * eighthNoteMs
      );
    };

    scheduleNextEvent();
  }

  public stopMusicBox() {
    this.musicBoxPlaying = false;
    if (this.musicBoxTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.musicBoxTimer);
      this.musicBoxTimer = null;
    }
  }

  public toggleMusicBox(): boolean {
    this.hasUserGesture = true;
    if (this.musicBoxPlaying) {
      this.stopMusicBox();
      return false;
    } else {
      this.startMusicBox();
      return true;
    }
  }

  /**
   * Soft, acoustic-grade velvet felt-harp voice: pure sine + whisper-quiet detuned triangle body
   * sculpted through a gently closing low-pass filter so every tap sounds plush, warm, and musical.
   */
  private playVelvetHarpNote(ctx: AudioContext, startTime: number, spec: VelvetNoteSpec) {
    const t0 = startTime + spec.delaySec;
    const oscSine = ctx.createOscillator();
    const oscWarm = ctx.createOscillator();
    const warmMix = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();

    oscSine.type = 'sine';
    oscSine.frequency.setValueAtTime(spec.freqHz, t0);

    oscWarm.type = 'triangle';
    oscWarm.frequency.setValueAtTime(spec.freqHz, t0);
    oscWarm.detune.setValueAtTime(2.5, t0);
    warmMix.gain.setValueAtTime(0.14, t0);

    lp.type = 'lowpass';
    lp.Q.setValueAtTime(0.55, t0);
    lp.frequency.setValueAtTime(spec.filterStartHz, t0);
    lp.frequency.exponentialRampToValueAtTime(
      Math.max(240, spec.filterEndHz),
      t0 + spec.durationSec
    );

    env.gain.setValueAtTime(0.0003, t0);
    env.gain.linearRampToValueAtTime(spec.peakGain, t0 + spec.attackSec);
    env.gain.exponentialRampToValueAtTime(0.0005, t0 + spec.durationSec);

    oscSine.connect(lp);
    oscWarm.connect(warmMix);
    warmMix.connect(lp);
    lp.connect(env);
    env.connect(ctx.destination);

    this.activeNodes.add(oscSine);
    this.activeNodes.add(oscWarm);
    this.activeNodes.add(warmMix);
    this.activeNodes.add(lp);
    this.activeNodes.add(env);

    const stopAt = t0 + spec.durationSec + 0.025;
    oscSine.start(t0);
    oscWarm.start(t0);
    oscSine.stop(stopAt);
    oscWarm.stop(stopAt);

    oscSine.onended = () => {
      this.activeNodes.delete(oscSine);
      this.activeNodes.delete(oscWarm);
      this.activeNodes.delete(warmMix);
      this.activeNodes.delete(lp);
      this.activeNodes.delete(env);
      try {
        oscSine.disconnect();
        oscWarm.disconnect();
        warmMix.disconnect();
        lp.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }

  public playTraitSelectPop(pitchIndex = 0) {
    this.hasUserGesture = true;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const voices = getQuestionnaireSelectSoundSpec(pitchIndex);
    voices.forEach((voice) => {
      this.playVelvetHarpNote(ctx, now, voice);
    });
  }

  public playConfirmStepChime(stepIndex = 0) {
    this.hasUserGesture = true;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const voices = getQuestionnaireConfirmSoundSpec(stepIndex);
    voices.forEach((voice) => {
      this.playVelvetHarpNote(ctx, now, voice);
    });
  }

  public playCountdownBeat(countNumber: 3 | 2 | 1) {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseFreq = countNumber === 3 ? 175 : countNumber === 2 ? 196 : 220;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.24);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    this.activeNodes.add(osc);
    this.activeNodes.add(gain);
    osc.start(now);
    osc.stop(now + 0.3);
    osc.onended = () => {
      this.activeNodes.delete(osc);
      this.activeNodes.delete(gain);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {}
    };

    const bellFreq = countNumber === 3 ? 523.25 : countNumber === 2 ? 659.25 : 783.99;
    this.playWarmCelestaNote(ctx, bellFreq, now, 0.55, 0.14);
  }

  public playColorFlashPulse(
    color: 'pink' | 'blue',
    stepIndex: number,
    totalSteps: number,
    durationMs: number
  ) {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const progress = stepIndex / Math.max(1, totalSteps - 1);
    const baseNote = color === 'pink' ? 659.25 : 523.25;
    const pitchShift = 1 + progress * 0.25;
    const decaySec = Math.min(0.45, Math.max(0.07, (durationMs / 1000) * 0.8));

    this.playWarmCelestaNote(ctx, baseNote * pitchShift, now, decaySec, 0.14);
  }

  /**
   * Velocity-aware mechanical Fortune Wheel peg click:
   * fast whirl = crisp leather/acrylic tick; slow final crawl = weighty wooden rim clack + subtle heartbeat pulse.
   */
  public playRoulettePegClick(progress: number, color: 'pink' | 'blue') {
    if (this.isMuted) return;
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Never miss a peg strike once the wheel enters the dramatic slowdown phase (progress >= 0.45)
    if (progress < 0.45 && nowPerf - this.lastPegClickMs < 34) {
      return;
    }
    this.lastPegClickMs = nowPerf;

    const ctx = this.getContext();
    if (!ctx) return;

    const params = computeRoulettePegSoundParams(progress, color);
    const now = ctx.currentTime;
    const sampleRate = ctx.sampleRate || 44100;

    // 1. Crisp brief flapper-on-peg mechanical snap transient (10..15ms, cached)
    const snapSamples = Math.max(128, Math.floor(sampleRate * 0.014));
    const snapBuf = this.getOrCreateBuffer(ctx, 'peg_snap', snapSamples, (snapData) => {
      for (let i = 0; i < snapSamples; i++) {
        const env = Math.pow(1 - i / snapSamples, 2.8);
        snapData[i] = (Math.random() * 2 - 1) * env;
      }
    });
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = snapBuf;

    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    snapFilter.frequency.setValueAtTime(params.transientFreqHz, now);
    snapFilter.Q.setValueAtTime(1.8, now);

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.001, now);
    snapGain.gain.linearRampToValueAtTime(params.peakGain * 0.62, now + 0.002);
    snapGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.014);

    snapSrc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(ctx.destination);
    this.activeNodes.add(snapSrc);
    this.activeNodes.add(snapFilter);
    this.activeNodes.add(snapGain);
    snapSrc.start(now);
    snapSrc.stop(now + 0.016);
    snapSrc.onended = () => {
      this.activeNodes.delete(snapSrc);
      this.activeNodes.delete(snapFilter);
      this.activeNodes.delete(snapGain);
      try {
        snapSrc.disconnect();
        snapFilter.disconnect();
        snapGain.disconnect();
      } catch {}
    };

    // 2. Warm wooden wheel-cavity resonance ("clack") stretching cleanly as wheel slows
    const oscBody = ctx.createOscillator();
    const gainBody = ctx.createGain();
    oscBody.type = 'triangle';
    oscBody.frequency.setValueAtTime(params.bodyStartHz, now);
    oscBody.frequency.exponentialRampToValueAtTime(
      params.bodyEndHz,
      now + params.bodyDurationSec * 0.85
    );

    gainBody.gain.setValueAtTime(0.001, now);
    gainBody.gain.linearRampToValueAtTime(params.peakGain, now + 0.003);
    gainBody.gain.exponentialRampToValueAtTime(0.0005, now + params.bodyDurationSec);

    oscBody.connect(gainBody);
    gainBody.connect(ctx.destination);
    this.activeNodes.add(oscBody);
    this.activeNodes.add(gainBody);
    oscBody.start(now);
    oscBody.stop(now + params.bodyDurationSec + 0.006);
    oscBody.onended = () => {
      this.activeNodes.delete(oscBody);
      this.activeNodes.delete(gainBody);
      try {
        oscBody.disconnect();
        gainBody.disconnect();
      } catch {}
    };

    // 3. Soft acoustic timpani/heartbeat thump underneath the final slow pegs
    if (params.heartbeatMix > 0.05) {
      this.playWarmHeartbeatThump(
        ctx,
        now + 0.004,
        color === 'pink' ? 128 : 114,
        46,
        0.13,
        0.095 * params.heartbeatMix
      );
    }
  }

  /**
   * Multi-layered final-peg catch & flexible blade tension bend as the wheel strains into the final peg.
   */
  public playRouletteFinalPegBounce(color: 'pink' | 'blue') {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Cushioned warm low-mid peg catch thud
    this.playWarmHeartbeatThump(
      ctx,
      now,
      color === 'pink' ? 248 : 218,
      62,
      0.16,
      0.16
    );

    // 2. Flexible blade tension bend ("creak/flex" rising smoothly as deflection reaches -24°)
    const flexOsc = ctx.createOscillator();
    const flexFilter = ctx.createBiquadFilter();
    const flexGain = ctx.createGain();
    flexOsc.type = 'triangle';
    const baseHz = color === 'pink' ? 293.66 : 261.63;
    flexOsc.frequency.setValueAtTime(baseHz, now + 0.015);
    flexOsc.frequency.exponentialRampToValueAtTime(baseHz * 1.48, now + 0.34);

    flexFilter.type = 'lowpass';
    flexFilter.frequency.setValueAtTime(620, now + 0.015);
    flexFilter.frequency.exponentialRampToValueAtTime(1180, now + 0.28);

    flexGain.gain.setValueAtTime(0.0005, now + 0.015);
    flexGain.gain.linearRampToValueAtTime(0.072, now + 0.09);
    flexGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.38);

    flexOsc.connect(flexFilter);
    flexFilter.connect(flexGain);
    flexGain.connect(ctx.destination);
    this.activeNodes.add(flexOsc);
    this.activeNodes.add(flexFilter);
    this.activeNodes.add(flexGain);
    flexOsc.start(now + 0.015);
    flexOsc.stop(now + 0.4);
    flexOsc.onended = () => {
      this.activeNodes.delete(flexOsc);
      this.activeNodes.delete(flexFilter);
      this.activeNodes.delete(flexGain);
      try {
        flexOsc.disconnect();
        flexFilter.disconnect();
        flexGain.disconnect();
      } catch {}
    };

    // 3. Soft silky air motion accompanying the deep blade bend
    this.playSoftVelvetAirWhoosh(ctx, now + 0.01, 0.42, 320, 960, 440, 0.068, 0.48);
  }

  /**
   * Delicate velvety air exhale + harmonic lock triad played as the pointer springs upright onto the peg and turns blue-pink.
   */
  public playRouletteFinalLockTone(color: 'pink' | 'blue') {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Soft release exhale matching the blade springing upright
    this.playSoftVelvetAirWhoosh(ctx, now, 0.42, 860, 620, 310, 0.055, 0.32);

    // Unified C-Major / celebratory harmonic chord bridging smoothly into the 7s countdown
    const chord =
      color === 'pink' ? [523.25, 659.25, 783.99, 1046.5] : [493.88, 659.25, 783.99, 987.77];
    chord.forEach((freq, idx) => {
      this.playWarmCelestaNote(ctx, freq, now + idx * 0.055, 0.72, idx === 0 ? 0.074 : 0.052);
    });
  }

  /**
   * Cinematic 3.95s razor's-edge suspense swell with intensifying rising low-frequency rumble/hum ("нарастающий гул"),
   * suspended glass-harp chord, rising crystal shimmer, and escalating triple acoustic heartbeats
   * while the pointer bends dramatically on the verge of crossing onto the Boy sector.
   */
  public playRouletteSuspenseSwell(color: 'pink' | 'blue') {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const totalDur = ROULETTE_SOUND_CUE_SPECS.suspenseRumbleDurationSec; // 3.95s
    const peakAt = now + 3.62;
    const endAt = now + totalDur;
    const [subStartHz, subPeakHz] = ROULETTE_SOUND_CUE_SPECS.suspenseRumbleFreqRangeHz;

    // 1. Intensifying Rising Low-Frequency Cinema Rumble / Hum ("нарастающий гул")
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.Q.setValueAtTime(1.65, now);
    rumbleFilter.frequency.setValueAtTime(92, now);
    rumbleFilter.frequency.exponentialRampToValueAtTime(360, peakAt);
    rumbleFilter.frequency.exponentialRampToValueAtTime(135, endAt);

    const rumbleMaster = ctx.createGain();
    rumbleMaster.gain.setValueAtTime(0.0008, now);
    rumbleMaster.gain.linearRampToValueAtTime(0.042, now + 0.85);
    rumbleMaster.gain.linearRampToValueAtTime(0.115, now + 2.35);
    rumbleMaster.gain.linearRampToValueAtTime(0.205, peakAt);
    rumbleMaster.gain.exponentialRampToValueAtTime(0.0005, endAt);

    // Subtle accelerating tension pulse on the rising hum
    const rumbleTremoloGain = ctx.createGain();
    rumbleTremoloGain.gain.setValueAtTime(0.92, now);
    const rumbleLfo = ctx.createOscillator();
    const rumbleLfoDepth = ctx.createGain();
    rumbleLfo.type = 'sine';
    rumbleLfo.frequency.setValueAtTime(3.0, now);
    rumbleLfo.frequency.exponentialRampToValueAtTime(7.2, peakAt);
    rumbleLfoDepth.gain.setValueAtTime(0.05, now);
    rumbleLfoDepth.gain.linearRampToValueAtTime(0.11, peakAt);
    rumbleLfo.connect(rumbleLfoDepth);
    rumbleLfoDepth.connect(rumbleTremoloGain.gain);

    rumbleFilter.connect(rumbleTremoloGain);
    rumbleTremoloGain.connect(rumbleMaster);
    rumbleMaster.connect(ctx.destination);

    const rumbleVoices: Array<{ type: OscillatorType; f0: number; f1: number; level: number }> = [
      { type: 'sine', f0: subStartHz, f1: subPeakHz, level: 0.72 },
      { type: 'triangle', f0: subStartHz * 2, f1: subPeakHz * 2, level: 0.42 },
      { type: 'sawtooth', f0: subStartHz * 2.015, f1: subPeakHz * 2.015, level: 0.2 },
      { type: 'sine', f0: subStartHz * 3, f1: subPeakHz * 3, level: 0.14 },
    ];

    const createdRumbleOscs: OscillatorNode[] = [];
    const createdRumbleGains: GainNode[] = [];
    rumbleVoices.forEach(({ type, f0, f1, level }) => {
      const vOsc = ctx.createOscillator();
      const vGain = ctx.createGain();
      vOsc.type = type;
      vOsc.frequency.setValueAtTime(f0, now);
      vOsc.frequency.exponentialRampToValueAtTime(f1, peakAt);
      vOsc.frequency.exponentialRampToValueAtTime(f1 * 0.92, endAt);
      vGain.gain.setValueAtTime(level, now);
      vOsc.connect(vGain);
      vGain.connect(rumbleFilter);
      this.activeNodes.add(vOsc);
      this.activeNodes.add(vGain);
      createdRumbleOscs.push(vOsc);
      createdRumbleGains.push(vGain);
      vOsc.start(now);
      vOsc.stop(endAt + 0.03);
    });

    // Filtered warm brown-ish rumble bed underneath the rising drone (cached)
    const rumbleSamples = Math.max(1, Math.floor(ctx.sampleRate * totalDur));
    const rumbleNoiseBuf = this.getOrCreateBuffer(ctx, 'brown_rumble', rumbleSamples, (data) => {
      let lastBrown = 0;
      for (let i = 0; i < rumbleSamples; i += 1) {
        const white = Math.random() * 2 - 1;
        lastBrown = (lastBrown + 0.045 * white) / 1.045;
        data[i] = Math.max(-1, Math.min(1, lastBrown * 3.1));
      }
    });
    const rumbleNoiseSrc = ctx.createBufferSource();
    rumbleNoiseSrc.buffer = rumbleNoiseBuf;
    const rumbleNoiseGain = ctx.createGain();
    rumbleNoiseGain.gain.setValueAtTime(0.32, now);
    rumbleNoiseSrc.connect(rumbleNoiseGain);
    rumbleNoiseGain.connect(rumbleFilter);

    this.activeNodes.add(rumbleFilter);
    this.activeNodes.add(rumbleTremoloGain);
    this.activeNodes.add(rumbleMaster);
    this.activeNodes.add(rumbleLfo);
    this.activeNodes.add(rumbleLfoDepth);
    this.activeNodes.add(rumbleNoiseSrc);
    this.activeNodes.add(rumbleNoiseGain);

    rumbleLfo.start(now);
    rumbleLfo.stop(endAt + 0.03);
    rumbleNoiseSrc.start(now);
    rumbleNoiseSrc.stop(endAt + 0.03);

    rumbleNoiseSrc.onended = () => {
      createdRumbleOscs.forEach((n) => {
        this.activeNodes.delete(n);
        try {
          n.disconnect();
        } catch {}
      });
      createdRumbleGains.forEach((n) => {
        this.activeNodes.delete(n);
        try {
          n.disconnect();
        } catch {}
      });
      [
        rumbleFilter,
        rumbleTremoloGain,
        rumbleMaster,
        rumbleLfo,
        rumbleLfoDepth,
        rumbleNoiseSrc,
        rumbleNoiseGain,
      ].forEach((n) => {
        this.activeNodes.delete(n);
        try {
          n.disconnect();
        } catch {}
      });
    };

    // 2. Suspended velvet glass-harp tension pad blooming across the prolonged 3.95s balance strain
    const chordFreqs =
      color === 'pink' ? [349.23, 392.0, 523.25, 587.33] : [329.63, 392.0, 493.88, 587.33];
    this.playVelvetAuraSwellPad(ctx, now, totalDur, chordFreqs, 0.036, 280, 1480, 3.35);

    // 3. Subtle rising crystal breath shimmer climbing continuously until release
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startFreq = color === 'pink' ? 523.25 : 493.88;
    osc.frequency.setValueAtTime(startFreq, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.24, now + 3.65);

    gain.gain.setValueAtTime(0.0005, now + 0.05);
    gain.gain.linearRampToValueAtTime(0.048, now + 3.35);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 3.9);

    osc.connect(gain);
    gain.connect(ctx.destination);
    this.activeNodes.add(osc);
    this.activeNodes.add(gain);
    osc.start(now + 0.05);
    osc.stop(endAt);
    osc.onended = () => {
      this.activeNodes.delete(osc);
      this.activeNodes.delete(gain);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {}
    };

    // 4. Escalating triple acoustic double-heartbeats while the needle trembles on the razor's edge
    this.playWarmHeartbeatThump(ctx, now + 0.42, 114, 44, 0.14, 0.115);
    this.playWarmHeartbeatThump(ctx, now + 0.60, 128, 48, 0.15, 0.132);
    this.playWarmHeartbeatThump(ctx, now + 1.56, 122, 46, 0.15, 0.138);
    this.playWarmHeartbeatThump(ctx, now + 1.74, 138, 50, 0.16, 0.158);
    this.playWarmHeartbeatThump(ctx, now + 2.68, 130, 48, 0.16, 0.155);
    this.playWarmHeartbeatThump(ctx, now + 2.86, 148, 54, 0.17, 0.178);
  }

  /**
   * Plays a unified, velvety glass-harp & music-box harmonic pulse used across both
   * the 7-second countdown (7 -> 6 -> 5 -> 4 -> 3 -> 2) and the tender 4x loop on "1",
   * so there is never an abrupt timbre or volume mismatch when reaching "1".
   */
  private playVelvetCountdownHarmonicChord(
    ctx: AudioContext,
    harmonics: Array<{ freq: number; peak: number; dur: number; delay: number }>
  ) {
    const now = ctx.currentTime;
    harmonics.forEach(({ freq, peak, dur, delay }) => {
      const t0 = now + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      gain.gain.setValueAtTime(0.0003, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + 0.055);
      gain.gain.exponentialRampToValueAtTime(0.0004, t0 + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      this.activeNodes.add(osc);
      this.activeNodes.add(gain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        this.activeNodes.delete(gain);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };
    });
  }

  public playPureColorHoldPulse(secondsRemaining: number) {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    // Warm nursery lullaby glass-harp progression in C Major / G Major leading smoothly into "1"
    const chordMap: Record<number, [number, number, number]> = {
      7: [261.63, 392.0, 523.25],  // C4 - G4 - C5
      6: [293.66, 440.0, 587.33],  // D4 - A4 - D5
      5: [329.63, 493.88, 659.25], // E4 - B4 - E5
      4: [349.23, 523.25, 698.46], // F4 - C5 - F5
      3: [392.0, 523.25, 783.99],  // G4 - C5 - G5
      2: [392.0, 587.33, 698.46],  // G4 - D5 - F5
      1: [392.0, 587.33, 783.99],  // G4 - D5 - G5
      0: [523.25, 659.25, 1046.5], // C5 - E5 - C6 crisp "0" strike
    };
    const [f1, f2, f3] = chordMap[secondsRemaining] || [392.0, 587.33, 783.99];
    const isZeroStrike = secondsRemaining === 0;

    this.playVelvetCountdownHarmonicChord(ctx, [
      { freq: f1, peak: isZeroStrike ? 0.088 : 0.068, dur: isZeroStrike ? 0.95 : 0.92, delay: 0 },
      { freq: f2, peak: isZeroStrike ? 0.052 : 0.036, dur: isZeroStrike ? 0.88 : 0.86, delay: 0.022 },
      { freq: f3, peak: isZeroStrike ? 0.064 : 0.044, dur: isZeroStrike ? 0.84 : 0.82, delay: 0.044 },
    ]);
  }

  private getOrCreateApplauseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.cachedApplauseBuffer) return this.cachedApplauseBuffer;
    const sampleRate = ctx.sampleRate || 44100;
    const durationSec = 2.4;
    const totalSamples = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const data = buffer.getChannelData(0);

    // Pre-bake 32 festive claps into a single reusable AudioBuffer so playback uses only 1 node!
    const totalClaps = 32;
    const clapSamples = Math.floor(sampleRate * 0.085);
    for (let c = 0; c < totalClaps; c++) {
      const progress = c / totalClaps;
      const startSample = Math.min(
        totalSamples - clapSamples - 1,
        Math.max(0, Math.floor((progress * 2.1 + (c % 3) * 0.02) * sampleRate))
      );
      const envScale =
        progress < 0.15
          ? progress / 0.15
          : progress > 0.7
            ? Math.max(0.15, (1 - progress) / 0.3)
            : 1.0;
      const amp = 0.14 * envScale;
      for (let i = 0; i < clapSamples; i++) {
        const decay = Math.pow(1 - i / clapSamples, 1.9);
        data[startSample + i] += (Math.random() * 2 - 1) * decay * amp;
      }
    }
    this.cachedApplauseBuffer = buffer;
    return buffer;
  }

  /**
   * Single-buffer applause & celebratory chord (uses only 1 BufferSource + 1 Filter + 3 chord notes)
   */
  public playApplauseAndCheer() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const buffer = this.getOrCreateApplauseBuffer(ctx);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.85, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    this.activeNodes.add(src);
    this.activeNodes.add(filter);
    this.activeNodes.add(gain);

    src.start(now);
    src.stop(now + buffer.duration);
    src.onended = () => {
      this.activeNodes.delete(src);
      this.activeNodes.delete(filter);
      this.activeNodes.delete(gain);
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {}
    };

    const cheerChord = [523.25, 659.25, 783.99, 1046.5];
    cheerChord.forEach((freq, idx) => {
      this.playWarmCelestaNote(ctx, freq, now + 0.04 + idx * 0.04, 1.1, 0.11);
    });
  }

  public playFestiveSalute() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const burstOffsets = [0, 0.32, 0.68];
    const sparkleNotes = [1046.5, 1318.5, 1567.98];

    burstOffsets.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const popGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195 + idx * 25, now + offset);
      osc.frequency.exponentialRampToValueAtTime(55, now + offset + 0.18);

      popGain.gain.setValueAtTime(0.001, now + offset);
      popGain.gain.linearRampToValueAtTime(0.2, now + offset + 0.012);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);

      osc.connect(popGain);
      popGain.connect(ctx.destination);
      this.activeNodes.add(osc);
      this.activeNodes.add(popGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.22);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        this.activeNodes.delete(popGain);
        try {
          osc.disconnect();
          popGain.disconnect();
        } catch {}
      };

      const noteFreq = sparkleNotes[idx % sparkleNotes.length];
      this.playWarmCelestaNote(ctx, noteFreq, now + offset + 0.04, 0.55, 0.11);
    });
  }

  /**
   * Plays a punchy, unmistakable digital buffer-freeze & VHS tape-stutter glitch sound for each 0->1 loop:
   * crisp "0" freeze-jam -> quantized bit-stutter hiccups -> segmented tape-rewind rip -> firm snap back onto "1".
   */
  public playOneSecondGlitchLoop(loopNumber: number) {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clampedLoop = Math.max(1, Math.min(3, loopNumber));
    const loopGain = 0.88 + (clampedLoop - 1) * 0.11;

    // Punchy sawtooth+square digital buffer-freeze chop
    const scheduleFreezeChop = (
      offsetSec: number,
      freqStartHz: number,
      freqEndHz: number,
      durSec: number,
      peakGain: number
    ) => {
      const t0 = now + offsetSec;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'square';
      oscA.frequency.setValueAtTime(freqStartHz, t0);
      oscA.frequency.linearRampToValueAtTime(freqEndHz, t0 + durSec);
      oscB.frequency.setValueAtTime(freqStartHz * 1.5, t0);
      oscB.frequency.linearRampToValueAtTime(freqEndHz * 0.5, t0 + durSec);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, t0);
      filter.frequency.exponentialRampToValueAtTime(780, t0 + durSec);
      filter.Q.setValueAtTime(2.2, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(peakGain * loopGain, t0 + 0.004);
      gain.gain.setValueAtTime(peakGain * loopGain * 0.82, t0 + durSec * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0005, t0 + durSec);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      this.activeNodes.add(oscA);
      this.activeNodes.add(oscB);
      this.activeNodes.add(filter);
      this.activeNodes.add(gain);

      oscA.start(t0);
      oscB.start(t0);
      oscA.stop(t0 + durSec + 0.01);
      oscB.stop(t0 + durSec + 0.01);
      oscA.onended = () => {
        this.activeNodes.delete(oscA);
        this.activeNodes.delete(oscB);
        this.activeNodes.delete(filter);
        this.activeNodes.delete(gain);
        try {
          oscA.disconnect();
          oscB.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {}
      };
    };

    // Sample-and-hold quantized digital freeze-tear noise burst
    const scheduleSteppedNoiseBurst = (
      offsetSec: number,
      durSec: number,
      holdSamples: number,
      centerFreqHz: number,
      peakGain: number
    ) => {
      const sampleRate = ctx.sampleRate || 44100;
      const totalSamples = Math.max(256, Math.floor(sampleRate * durSec));
      const buffer = this.getOrCreateBuffer(
        ctx,
        `stepped_${holdSamples}`,
        totalSamples,
        (data) => {
          let held = 0;
          for (let i = 0; i < totalSamples; i++) {
            if (i % holdSamples === 0) {
              held = Math.random() * 2 - 1;
            }
            const env = 1 - (i / totalSamples) * 0.45;
            data[i] = held * env;
          }
        }
      );

      const t0 = now + offsetSec;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(centerFreqHz, t0);
      bp.Q.setValueAtTime(1.4, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(peakGain * loopGain, t0 + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + durSec);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);

      this.activeNodes.add(src);
      this.activeNodes.add(bp);
      this.activeNodes.add(gain);

      src.start(t0);
      src.stop(t0 + durSec + 0.01);
      src.onended = () => {
        this.activeNodes.delete(src);
        this.activeNodes.delete(bp);
        this.activeNodes.delete(gain);
        try {
          src.disconnect();
          bp.disconnect();
          gain.disconnect();
        } catch {}
      };
    };

    // 1. Immediate "0" frame freeze-jam (+0.00s..+0.25s)
    scheduleFreezeChop(0.00, 175, 145, 0.068, 0.095);
    scheduleFreezeChop(0.085, 165, 132, 0.064, 0.090);
    scheduleFreezeChop(0.17, 196, 155, 0.072, 0.098);
    scheduleSteppedNoiseBurst(0.00, 0.16, 140, 1850, 0.085);

    // 2. Mid-loop 0<->1 screen-stutter hiccups (+0.31s..+0.64s)
    scheduleFreezeChop(0.31, 240, 180, 0.075, 0.088);
    scheduleSteppedNoiseBurst(0.34, 0.11, 210, 2300, 0.075);
    scheduleFreezeChop(0.45, 360, 210, 0.070, 0.092);
    scheduleFreezeChop(0.57, 290, 460, 0.078, 0.096);
    scheduleSteppedNoiseBurst(0.56, 0.12, 165, 2600, 0.082);

    // 3. Punchy segmented tape-rewind rip pulling back onto "1" (+0.76s..+1.14s)
    scheduleFreezeChop(0.76, 190, 620, 0.12, 0.105);
    scheduleFreezeChop(0.90, 580, 320, 0.11, 0.098);
    scheduleSteppedNoiseBurst(0.76, 0.28, 120, 2100, 0.095);
    this.playSoftVelvetAirWhoosh(ctx, now + 0.76, 0.34, 650, 2600, 900, 0.055 * loopGain);

    // 4. Solid low-end lock thump back onto "1" (+1.08s)
    this.playWarmHeartbeatThump(ctx, now + 1.08, 138, 46, 0.15, 0.13 * loopGain);
  }

  /**
   * Generates a warm, silky pink-noise air whoosh (using Paul Kellet's pink-noise filter so it sounds
   * like soft air movement & fabric motion, never harsh white static) with a smooth bandpass glide.
   */
  private playSoftVelvetAirWhoosh(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    startFreqHz: number,
    peakFreqHz: number,
    endFreqHz: number,
    peakGain: number,
    peakTimeRatio = 0.45
  ) {
    const sampleRate = ctx.sampleRate || 44100;
    const len = Math.max(64, Math.floor(sampleRate * durationSec));
    const buf = this.getOrCreateBuffer(
      ctx,
      `pink_whoosh_${Math.round(peakTimeRatio * 100)}`,
      len,
      (data) => {
        // Paul Kellet pink-noise approximation for organic, warm air texture
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          const pink = (b0 + b1 + b2 + white * 0.1848) * 0.18;
          const tNorm = i / len;
          const env =
            tNorm < peakTimeRatio
              ? Math.sin((tNorm / peakTimeRatio) * (Math.PI * 0.5))
              : Math.pow(1 - (tNorm - peakTimeRatio) / Math.max(0.05, 1 - peakTimeRatio), 1.8);
          data[i] = pink * env;
        }
      }
    );

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.15, startTime);
    bp.frequency.setValueAtTime(startFreqHz, startTime);
    bp.frequency.exponentialRampToValueAtTime(
      peakFreqHz,
      startTime + durationSec * peakTimeRatio
    );
    bp.frequency.exponentialRampToValueAtTime(endFreqHz, startTime + durationSec);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0004, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + durationSec * peakTimeRatio);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + durationSec);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);

    this.activeNodes.add(src);
    this.activeNodes.add(bp);
    this.activeNodes.add(lp);
    this.activeNodes.add(gain);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.02);
    src.onended = () => {
      this.activeNodes.delete(src);
      this.activeNodes.delete(bp);
      this.activeNodes.delete(lp);
      this.activeNodes.delete(gain);
      try {
        src.disconnect();
        bp.disconnect();
        lp.disconnect();
        gain.disconnect();
      } catch {}
    };
  }

  /**
   * Plays a continuous, breathing velvet harmonic pad swell (zero percussive pluck or xylophone attack!)
   * whose low-pass filter and volume smoothly bloom in sync with the character animation curve.
   */
  private playVelvetAuraSwellPad(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    frequencies: number[],
    peakGainPerVoice: number,
    startCutoffHz: number,
    peakCutoffHz: number,
    bloomPeakOffsetSec: number
  ) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(0.65, startTime);
    filter.frequency.setValueAtTime(startCutoffHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      peakCutoffHz,
      startTime + bloomPeakOffsetSec
    );
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(280, startCutoffHz * 1.15),
      startTime + durationSec
    );

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0004, startTime);
    masterGain.gain.linearRampToValueAtTime(1.0, startTime + bloomPeakOffsetSec);
    masterGain.gain.exponentialRampToValueAtTime(0.0006, startTime + durationSec);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);
    this.activeNodes.add(filter);
    this.activeNodes.add(masterGain);

    frequencies.forEach((freq, idx) => {
      const oscSine = ctx.createOscillator();
      const oscTri = ctx.createOscillator();
      const voiceGain = ctx.createGain();

      oscSine.type = 'sine';
      oscSine.frequency.setValueAtTime(freq, startTime);
      oscSine.detune.setValueAtTime(idx % 2 === 0 ? -4 : 4, startTime);

      oscTri.type = 'triangle';
      oscTri.frequency.setValueAtTime(freq, startTime);
      oscTri.detune.setValueAtTime(idx % 2 === 0 ? 5 : -5, startTime);

      const voiceLevel = peakGainPerVoice * (idx === 0 ? 1.0 : idx === frequencies.length - 1 ? 0.72 : 0.85);
      voiceGain.gain.setValueAtTime(voiceLevel * 0.55, startTime);

      oscSine.connect(voiceGain);
      oscTri.connect(voiceGain);
      voiceGain.connect(filter);

      this.activeNodes.add(oscSine);
      this.activeNodes.add(oscTri);
      this.activeNodes.add(voiceGain);

      oscSine.start(startTime);
      oscTri.start(startTime);
      const stopAt = startTime + durationSec + 0.03;
      oscSine.stop(stopAt);
      oscTri.stop(stopAt);

      oscSine.onended = () => {
        this.activeNodes.delete(oscSine);
        this.activeNodes.delete(oscTri);
        this.activeNodes.delete(voiceGain);
        try {
          oscSine.disconnect();
          oscTri.disconnect();
          voiceGain.disconnect();
        } catch {}
      };
    });

    const cleanupTimer = setTimeout(() => {
      this.activeNodes.delete(filter);
      this.activeNodes.delete(masterGain);
      try {
        filter.disconnect();
        masterGain.disconnect();
      } catch {}
    }, Math.ceil((durationSec + 0.1) * 1000));
    if (typeof cleanupTimer === 'object' && cleanupTimer && 'unref' in cleanupTimer) {
      (cleanupTimer as { unref: () => void }).unref();
    }
  }

  /**
   * Warm low-pass filtered acoustic heartbeat pulse ("тук-тук" lub-dub) matching the countdown style,
   * giving warm emotional presence without any harsh click or synthetic buzz.
   */
  private playWarmHeartbeatThump(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    peakGain: number
  ) {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + durationSec);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, startTime);

    gain.gain.setValueAtTime(0.0005, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + durationSec);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    this.activeNodes.add(osc);
    this.activeNodes.add(lp);
    this.activeNodes.add(gain);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
    osc.onended = () => {
      this.activeNodes.delete(osc);
      this.activeNodes.delete(lp);
      this.activeNodes.delete(gain);
      try {
        osc.disconnect();
        lp.disconnect();
        gain.disconnect();
      } catch {}
    };
  }

  /**
   * Stage 1 (`peeking`, 0..1380ms):
   * Synchronized with Dad & Mom sliding smoothly from behind the "1" medallion and blinking together:
   * - +0ms..+440ms: Silky velvet air-glide matching their 3D emergence arc
   * - +0ms, +140ms, +290ms, +450ms: Delicate celesta-harp pickup (E4 -> G4 -> B4 -> C5) in unified C Major
   * - +480ms: Crystal double-bell eye-blink shimmer (E5 + G5) timed strictly to their 420..610ms blink & head-tilt settle
   * - +120ms..+1400ms: Soft breathing Cmaj7 velvet pad (C4 - G4 - B4) carrying smoothly into the smiling phrase
   */
  public playParentsPeekPop() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Silky air glide as Dad & Mom peek out around the medallion
    this.playSoftVelvetAirWhoosh(ctx, now, 0.44, 280, 740, 320, 0.085, 0.45);

    // 2. Melodic celesta pickup rising synchronously as heads enter & un-tilt
    this.playWarmCelestaNote(ctx, 329.63, now, 0.56, 0.068); // E4 (0ms)
    this.playWarmCelestaNote(ctx, 392.0, now + 0.14, 0.62, 0.072); // G4 (140ms)
    this.playWarmCelestaNote(ctx, 493.88, now + 0.29, 0.68, 0.074); // B4 (290ms)
    this.playWarmCelestaNote(ctx, 523.25, now + 0.45, 0.82, 0.082); // C5 (450ms)

    // 3. Synchronized eye-blink twinkle chime at +480ms (center of 420..610ms dual character blink)
    this.playWarmCelestaNote(ctx, 659.25, now + 0.48, 0.72, 0.056); // E5
    this.playWarmCelestaNote(ctx, 783.99, now + 0.48, 0.76, 0.048); // G5

    // 4. Seamless breathing Cmaj7 velvet pad holding through 1380ms
    this.playVelvetAuraSwellPad(
      ctx,
      now + 0.12,
      1.32,
      [261.63, 392.0, 493.88],
      0.032,
      300,
      920,
      0.48
    );
  }

  /**
   * Stage 2 (`smiling`, 0..1600ms):
   * Strictly follows `computeSmoothSmileCurve` (0.16s..0.92s) and Duchenne eye-flutter (0.72s..0.90s):
   * - +0ms..+1560ms: Warm Fmaj9 velvet pad swelling continuously from 310Hz -> 1480Hz, peaking at +740ms
   * - +80ms, +230ms, +390ms, +560ms: Tender harp-celesta ascending phrase (F4 -> A4 -> C5 -> E5) aligned to lip/cheek bloom
   * - +740ms: Radiant smile-apex & eye-flutter chord sparkle (G5 + C6) hitting on full smile radiance
   */
  public playParentsWarmSmileChime() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Continuous Fmaj9 harmonic pad swelling strictly with smile morph progression
    this.playVelvetAuraSwellPad(
      ctx,
      now + 0.02,
      1.56,
      [349.23, 440.0, 523.25, 659.25],
      0.036,
      310,
      1480,
      0.74
    );

    // 2. Melodic smile-bloom celesta motif synchronized to mouth corner lift & partner glance
    this.playWarmCelestaNote(ctx, 349.23, now + 0.08, 0.68, 0.068); // F4 (80ms)
    this.playWarmCelestaNote(ctx, 440.0, now + 0.23, 0.72, 0.072); // A4 (230ms)
    this.playWarmCelestaNote(ctx, 523.25, now + 0.39, 0.78, 0.076); // C5 (390ms)
    this.playWarmCelestaNote(ctx, 659.25, now + 0.56, 0.85, 0.08); // E5 (560ms)

    // 3. Radiant smile-apex shimmer at +740ms right when full smile locks in & eyes flutter
    this.playWarmCelestaNote(ctx, 783.99, now + 0.74, 0.92, 0.078); // G5
    this.playWarmCelestaNote(ctx, 1046.5, now + 0.77, 0.88, 0.046); // C6 soft halo
  }

  /**
   * Stage 3 (`snapping_ready`, 0..580ms):
   * Synced to hands sweeping upward (20..420ms) and cocking wrists back before the beat:
   * - +20ms..+420ms: Airy upward hand-raise whoosh (340 -> 1480 -> 660 Hz)
   * - +30ms..+475ms: Smooth rising G9sus4 coil (D4->G4 & A4->D5 + subtle G5 chime at 410ms),
   *   leaving a crisp 105ms dramatic breath before the finger snap at 580ms!
   */
  public playParentsSnapReadyLift() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Upward hand-raise air swoosh as both 3D hands arc up into frame
    this.playSoftVelvetAirWhoosh(ctx, now + 0.02, 0.4, 340, 1480, 660, 0.105, 0.58);

    // 2. Smooth dominant suspension coil stopping ~105ms prior to the snap
    const voices = [
      { startHz: 293.66, endHz: 392.0, gainPeak: 0.044 },
      { startHz: 440.0, endHz: 587.33, gainPeak: 0.036 },
    ];
    voices.forEach(({ startHz, endHz, gainPeak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, now + 0.03);
      osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.44);

      gain.gain.setValueAtTime(0.0004, now + 0.03);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.37);
      gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.475);

      osc.connect(gain);
      gain.connect(ctx.destination);
      this.activeNodes.add(osc);
      this.activeNodes.add(gain);
      osc.start(now + 0.03);
      osc.stop(now + 0.485);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        this.activeNodes.delete(gain);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };
    });

    // 3. Soft wrist-cock sparkle cue at +380ms
    this.playWarmCelestaNote(ctx, 783.99, now + 0.38, 0.14, 0.042);
  }

  /**
   * Stage 4 (`snapped`, 0..1100ms):
   * - 0ms & +10ms: Hyper-realistic 4-layer studio acoustic duo finger snap:
   *   1) Pre-snap thumb-finger skin friction micro-slide (0..7ms, highpass 3100 Hz)
   *   2) Primary finger-to-palm flesh impact crack (6..28ms, dual resonant bandpass 2180 Hz & 2680 Hz)
   *   3) Woody palm-cup cavity pop (6..34ms, pitched resonant drop 1880 -> 410 Hz & 1120 -> 680 Hz)
   *   4) Natural studio room early-reflection tail (16..95ms, warm acoustic decay around 1420 Hz)
   * - +8ms: Deep cinematic medallion shockwave sub-bass pulse (145 Hz -> 52 Hz) matching the +8.5% medallion bounce
   * - +20ms..+980ms: Warm, slow-blooming velvet resolution chord pad (C5 + E5 + G5, zero busy arpeggio!) fading cleanly into the ultrasound video
   */
  public playSynchronizedFingerSnap() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const sampleRate = ctx.sampleRate || 44100;

    // 1. Trigger two tightly-coupled studio acoustic snaps (0ms and +10ms) for Mom & Dad snapping together
    [0, 0.01].forEach((snapOffset, snapIdx) => {
      const t0 = now + snapOffset;

      // Layer A: Pre-snap skin friction slide (0..7ms) + primary flesh impact crack (7..34ms, cached)
      const crackLen = Math.max(64, Math.floor(sampleRate * 0.036));
      const crackBuf = this.getOrCreateBuffer(ctx, 'snap_crack', crackLen, (crackData) => {
        for (let i = 0; i < crackLen; i++) {
          const tNorm = i / crackLen;
          const env =
            tNorm < 0.18
              ? 0.28 * (tNorm / 0.18)
              : Math.pow(1 - (tNorm - 0.18) / 0.82, 3.1);
          crackData[i] = (Math.random() * 2 - 1) * env;
        }
      });

      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = crackBuf;

      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.frequency.setValueAtTime(snapIdx === 0 ? 2180 : 2540, t0);
      crackFilter.Q.setValueAtTime(2.2, t0);

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.95, t0);
      crackGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.036);

      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(ctx.destination);

      this.activeNodes.add(crackSrc);
      this.activeNodes.add(crackFilter);
      this.activeNodes.add(crackGain);
      crackSrc.start(t0);
      crackSrc.stop(t0 + 0.038);
      crackSrc.onended = () => {
        this.activeNodes.delete(crackSrc);
        this.activeNodes.delete(crackFilter);
        this.activeNodes.delete(crackGain);
        try {
          crackSrc.disconnect();
          crackFilter.disconnect();
          crackGain.disconnect();
        } catch {}
      };

      // Layer B: Woody palm-cup cavity pop (1880 Hz -> 410 Hz in 22ms)
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = 'triangle';
      popOsc.frequency.setValueAtTime(snapIdx === 0 ? 1880 : 2040, t0 + 0.005);
      popOsc.frequency.exponentialRampToValueAtTime(410, t0 + 0.026);

      popGain.gain.setValueAtTime(0.001, t0 + 0.004);
      popGain.gain.linearRampToValueAtTime(0.62, t0 + 0.007);
      popGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.032);

      popOsc.connect(popGain);
      popGain.connect(ctx.destination);
      this.activeNodes.add(popOsc);
      this.activeNodes.add(popGain);
      popOsc.start(t0 + 0.004);
      popOsc.stop(t0 + 0.034);
      popOsc.onended = () => {
        this.activeNodes.delete(popOsc);
        this.activeNodes.delete(popGain);
        try {
          popOsc.disconnect();
          popGain.disconnect();
        } catch {}
      };

      // Layer C: Mid-body hollow hand resonance (~1120 Hz -> 680 Hz)
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(1120, t0 + 0.006);
      bodyOsc.frequency.exponentialRampToValueAtTime(680, t0 + 0.03);

      bodyGain.gain.setValueAtTime(0.001, t0 + 0.005);
      bodyGain.gain.linearRampToValueAtTime(0.44, t0 + 0.008);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.034);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      this.activeNodes.add(bodyOsc);
      this.activeNodes.add(bodyGain);
      bodyOsc.start(t0 + 0.005);
      bodyOsc.stop(t0 + 0.036);
      bodyOsc.onended = () => {
        this.activeNodes.delete(bodyOsc);
        this.activeNodes.delete(bodyGain);
        try {
          bodyOsc.disconnect();
          bodyGain.disconnect();
        } catch {}
      };

      // Layer D: Studio room acoustic early-reflection tail (16..92ms, cached)
      const roomLen = Math.max(64, Math.floor(sampleRate * 0.076));
      const roomBuf = this.getOrCreateBuffer(ctx, 'snap_room', roomLen, (roomData) => {
        for (let i = 0; i < roomLen; i++) {
          const decay = Math.pow(1 - i / roomLen, 2.4);
          roomData[i] = (Math.random() * 2 - 1) * decay * 0.22;
        }
      });
      const roomSrc = ctx.createBufferSource();
      roomSrc.buffer = roomBuf;

      const roomBp = ctx.createBiquadFilter();
      roomBp.type = 'bandpass';
      roomBp.frequency.setValueAtTime(1420, t0 + 0.014);
      roomBp.Q.setValueAtTime(1.4, t0 + 0.014);

      const roomGain = ctx.createGain();
      roomGain.gain.setValueAtTime(0.32, t0 + 0.014);
      roomGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);

      roomSrc.connect(roomBp);
      roomBp.connect(roomGain);
      roomGain.connect(ctx.destination);
      this.activeNodes.add(roomSrc);
      this.activeNodes.add(roomBp);
      this.activeNodes.add(roomGain);
      roomSrc.start(t0 + 0.014);
      roomSrc.stop(t0 + 0.092);
      roomSrc.onended = () => {
        this.activeNodes.delete(roomSrc);
        this.activeNodes.delete(roomBp);
        this.activeNodes.delete(roomGain);
        try {
          roomSrc.disconnect();
          roomBp.disconnect();
          roomGain.disconnect();
        } catch {}
      };
    });

    // 2. Deep cinematic medallion shockwave bass pulse (+8ms) matching the "1" medallion bounce
    this.playWarmHeartbeatThump(ctx, now + 0.008, 145, 52, 0.24, 0.21);

    // 3. Soft, slow-blooming velvet resolution chord wash (+20ms..+960ms, matching the countdown chord timbre)
    this.playVelvetCountdownHarmonicChord(ctx, [
      { freq: 523.25, peak: 0.048, dur: 0.92, delay: 0.02 },
      { freq: 659.25, peak: 0.038, dur: 0.88, delay: 0.045 },
      { freq: 783.99, peak: 0.042, dur: 0.84, delay: 0.07 },
      { freq: 1046.5, peak: 0.036, dur: 0.82, delay: 0.095 },
    ]);
  }

  public playRevealFanfare() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      this.playWarmCelestaNote(ctx, freq, now + idx * 0.07, 1.4, 0.16);
    });

    this.playFestiveSalute();
    this.playApplauseAndCheer();
  }
}

export interface ParentsStageSoundCueSpec {
  stage: 'peeking' | 'smiling' | 'snapping_ready' | 'snapped';
  method:
    | 'playParentsPeekPop'
    | 'playParentsWarmSmileChime'
    | 'playParentsSnapReadyLift'
    | 'playSynchronizedFingerSnap';
  noteOnsetsMs: number[];
  durationMs: number;
  notesHz: number[];
}

export const PARENTS_ANIMATION_SOUND_CUE_SPECS: Record<
  ParentsStageSoundCueSpec['stage'],
  ParentsStageSoundCueSpec
> = {
  peeking: {
    stage: 'peeking',
    method: 'playParentsPeekPop',
    noteOnsetsMs: [0, 140, 290, 450, 480],
    durationMs: 1440,
    notesHz: [329.63, 392.0, 493.88, 523.25, 659.25, 783.99],
  },
  smiling: {
    stage: 'smiling',
    method: 'playParentsWarmSmileChime',
    noteOnsetsMs: [20, 80, 230, 390, 560, 740],
    durationMs: 1580,
    notesHz: [349.23, 440.0, 523.25, 659.25, 783.99, 1046.5],
  },
  snapping_ready: {
    stage: 'snapping_ready',
    method: 'playParentsSnapReadyLift',
    noteOnsetsMs: [20, 30, 380],
    durationMs: 485,
    notesHz: [293.66, 392.0, 440.0, 587.33, 783.99],
  },
  snapped: {
    stage: 'snapped',
    method: 'playSynchronizedFingerSnap',
    noteOnsetsMs: [0, 8, 10, 20, 45, 70, 95],
    durationMs: 960,
    notesHz: [1880, 1120, 523.25, 659.25, 783.99, 1046.5],
  },
};

export function getParentsStageSoundCueSpec(
  stage: ParentsStageSoundCueSpec['stage']
): ParentsStageSoundCueSpec {
  return PARENTS_ANIMATION_SOUND_CUE_SPECS[stage];
}

export interface RoulettePegSoundParams {
  transientFreqHz: number;
  bodyStartHz: number;
  bodyEndHz: number;
  bodyDurationSec: number;
  peakGain: number;
  heartbeatMix: number;
}

/**
 * Pure deterministic parameter curve for roulette peg impacts as wheel decelerates from 0 -> 1.
 * Shifts smoothly from crisp light ticks while spinning fast into warm, resonant wooden clacks
 * with subtle acoustic heartbeat presence on the slowest final pegs.
 */
export function computeRoulettePegSoundParams(
  progress: number,
  color: 'pink' | 'blue'
): RoulettePegSoundParams {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const slowCurve = Math.pow(p, 1.45);
  const colorPitchFactor = color === 'pink' ? 1.07 : 0.96;

  const transientFreqHz = (2420 - slowCurve * 980) * colorPitchFactor;
  const bodyStartHz = (680 - slowCurve * 260) * colorPitchFactor;
  const bodyEndHz = Math.max(120, bodyStartHz * (0.44 - slowCurve * 0.08));
  const bodyDurationSec = 0.032 + slowCurve * 0.044;
  const peakGain = 0.14 + slowCurve * 0.05;
  const heartbeatMix = p >= 0.54 ? Math.min(1, (p - 0.54) / 0.22) : 0;

  return {
    transientFreqHz,
    bodyStartHz,
    bodyEndHz,
    bodyDurationSec,
    peakGain,
    heartbeatMix,
  };
}

export const ROULETTE_SOUND_CUE_SPECS = {
  pegClickThrottleCutoffProgress: 0.45,
  finalPegHitProgress: ROULETTE_FINAL_PEG_HIT_PROGRESS,
  suspenseSwellProgress: ROULETTE_SUSPENSE_SWELL_PROGRESS,
  splitLockProgress: ROULETTE_SPLIT_LOCK_PROGRESS,
  suspenseHeartbeatOffsetsSec: [0.42, 0.6, 1.56, 1.74, 2.68, 2.86],
  suspenseRumbleDurationSec: 3.95,
  suspenseRumbleFreqRangeHz: [48, 86] as const,
};

export const soundEngine = new RevealSoundEngine();
