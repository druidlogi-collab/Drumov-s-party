export const MAX_CONCURRENT_VIGNETTE_VIDEOS = 2;
export const VIGNETTE_VIDEO_BITRATE = 600_000;
export const TARGET_VIGNETTE_DURATION_MS = 5000;
export const LIVE_RECORD_TIMESLICE_MS = 200;
export const LIVE_RECORD_BASELINE_BUFFER_MS = 500;
export const LIVE_RECORD_TAIL_MARGIN_MS = 300;
export const LIVE_CODEC_FALLBACK_TIMEOUT_MS = 1100;
export const MAX_ENCODER_WARMUP_EXTENSION_MS = 8000;

export interface RecordingStopTimingParams {
  recorderStartedAtMs: number;
  firstChunkAtMs: number | null;
  targetDurationMs?: number;
  baselineBufferMs?: number;
  tailMarginMs?: number;
  timesliceMs?: number;
  maxExtensionMs?: number;
}

/**
 * Estimates encoder warmup latency (time between MediaRecorder.start and the first encoded video frame)
 * using the arrival timestamp of the first non-empty chunk minus one timeslice interval.
 */
export function estimateFirstEncodedFrameDelayMs(
  recorderStartedAtMs: number,
  firstChunkAtMs: number | null,
  timesliceMs: number = LIVE_RECORD_TIMESLICE_MS,
  maxExtensionMs: number = MAX_ENCODER_WARMUP_EXTENSION_MS
): number {
  if (
    firstChunkAtMs === null ||
    !Number.isFinite(recorderStartedAtMs) ||
    !Number.isFinite(firstChunkAtMs)
  ) {
    return 0;
  }
  const safeSlice = Math.max(0, Number.isFinite(timesliceMs) ? timesliceMs : LIVE_RECORD_TIMESLICE_MS);
  const safeMax = Math.max(0, Number.isFinite(maxExtensionMs) ? maxExtensionMs : MAX_ENCODER_WARMUP_EXTENSION_MS);
  const rawWarmup = Math.max(0, firstChunkAtMs - recorderStartedAtMs - safeSlice);
  return Math.min(safeMax, rawWarmup);
}

/**
 * Computes the wall-clock timestamp when MediaRecorder.stop() should be called
 * so the resulting container spans at least `targetDurationMs` (5.0s) after encoder warmup.
 */
export function computeRequiredStopAtMs(params: RecordingStopTimingParams): number {
  const {
    recorderStartedAtMs,
    firstChunkAtMs,
    targetDurationMs = TARGET_VIGNETTE_DURATION_MS,
    baselineBufferMs = LIVE_RECORD_BASELINE_BUFFER_MS,
    tailMarginMs = LIVE_RECORD_TAIL_MARGIN_MS,
    timesliceMs = LIVE_RECORD_TIMESLICE_MS,
    maxExtensionMs = MAX_ENCODER_WARMUP_EXTENSION_MS,
  } = params;

  const safeStart = Number.isFinite(recorderStartedAtMs) ? recorderStartedAtMs : 0;
  const safeTarget = Math.max(1000, Number.isFinite(targetDurationMs) ? targetDurationMs : TARGET_VIGNETTE_DURATION_MS);
  const safeBaselineBuffer = Math.max(0, Number.isFinite(baselineBufferMs) ? baselineBufferMs : LIVE_RECORD_BASELINE_BUFFER_MS);
  const safeTailMargin = Math.max(0, Number.isFinite(tailMarginMs) ? tailMarginMs : LIVE_RECORD_TAIL_MARGIN_MS);

  const baselineStopAtMs = safeStart + safeTarget + safeBaselineBuffer;
  if (firstChunkAtMs === null) {
    return baselineStopAtMs;
  }

  const warmupDelayMs = estimateFirstEncodedFrameDelayMs(
    safeStart,
    firstChunkAtMs,
    timesliceMs,
    maxExtensionMs
  );
  const warmupCompensatedStopAtMs = safeStart + warmupDelayMs + safeTarget + safeTailMargin;
  return Math.max(baselineStopAtMs, warmupCompensatedStopAtMs);
}

/**
 * Computes the 5..4..3..2..1 countdown digit from remaining milliseconds until planned stop,
 * evenly pacing the 5 visible seconds across the full recording window (including warmup buffer).
 */
export function computeLiveCountdownSecondsLeft(
  remainingMs: number,
  totalPlannedMs: number,
  totalSeconds: number = 5
): number {
  const safeTotalSec = Math.max(1, Math.round(totalSeconds));
  const safePlanned = Math.max(1000, Number.isFinite(totalPlannedMs) ? totalPlannedMs : TARGET_VIGNETTE_DURATION_MS);
  const safeRem = Math.max(0, Number.isFinite(remainingMs) ? remainingMs : 0);
  if (safeRem <= 0) return 1;
  const ratio = Math.min(1, safeRem / safePlanned);
  return Math.max(1, Math.min(safeTotalSec, Math.ceil(ratio * safeTotalSec)));
}

export const VIGNETTE_CAMERA_CONSTRAINTS: MediaStreamConstraints[] = [
  {
    video: {
      facingMode: 'user',
      width: { ideal: 480 },
      height: { ideal: 480 },
      frameRate: { ideal: 24, max: 30 },
    },
    audio: false,
  },
  {
    video: {
      width: { ideal: 480 },
      height: { ideal: 480 },
      frameRate: { ideal: 24, max: 30 },
    },
    audio: false,
  },
  {
    video: { facingMode: 'user' },
    audio: false,
  },
  {
    video: true,
    audio: false,
  },
];

export const PREFERRED_VIDEO_RECORDER_MIME_TYPES = [
  'video/mp4;codecs=avc1.42E01F',
  'video/mp4;codecs=avc1',
  'video/webm;codecs=vp8',
  'video/webm',
] as const;

const FALLBACK_VIDEO_RECORDER_MIME_TYPES = [
  'video/mp4',
  'video/webm;codecs=vp9',
] as const;

export function selectPreferredVideoRecorderMime(
  isTypeSupported?: (mime: string) => boolean,
  excludeMimes?: ReadonlySet<string>
): string | undefined {
  if (typeof isTypeSupported !== 'function') return undefined;

  for (const mime of PREFERRED_VIDEO_RECORDER_MIME_TYPES) {
    if (excludeMimes?.has(mime)) continue;
    try {
      if (isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // try next candidate
    }
  }

  for (const mime of FALLBACK_VIDEO_RECORDER_MIME_TYPES) {
    if (excludeMimes?.has(mime)) continue;
    try {
      if (isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // try next candidate
    }
  }

  return undefined;
}

export function createOptimizedMediaRecorder(
  targetStream: MediaStream,
  excludeMimes?: ReadonlySet<string>
): MediaRecorder | null {
  if (typeof window === 'undefined' || !('MediaRecorder' in window)) {
    return null;
  }

  const isSupported =
    typeof MediaRecorder.isTypeSupported === 'function'
      ? (mime: string) => MediaRecorder.isTypeSupported(mime)
      : undefined;

  const preferredMime = selectPreferredVideoRecorderMime(isSupported, excludeMimes);
  if (preferredMime) {
    try {
      return new MediaRecorder(targetStream, {
        mimeType: preferredMime,
        videoBitsPerSecond: VIGNETTE_VIDEO_BITRATE,
      });
    } catch {
      try {
        return new MediaRecorder(targetStream, { mimeType: preferredMime });
      } catch {
        // fall through to generic recorder
      }
    }
  }

  try {
    return new MediaRecorder(targetStream, {
      videoBitsPerSecond: VIGNETTE_VIDEO_BITRATE,
    });
  } catch {
    try {
      return new MediaRecorder(targetStream);
    } catch {
      return null;
    }
  }
}

/**
 * Converts a Base64 `data:video/...` (or `data:...`) URL synchronously into a `Blob`
 * so `<video>` tags receive lightweight `blob:` URLs via `URL.createObjectURL(blob)`
 * instead of huge Base64 strings directly in the DOM.
 */
export function base64DataUrlToBlob(dataUrl: string): Blob | null {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  try {
    const base64Marker = ';base64,';
    const markerIdx = dataUrl.indexOf(base64Marker);
    let header = '';
    let base64 = '';
    if (markerIdx !== -1) {
      header = dataUrl.slice(0, markerIdx);
      base64 = dataUrl.slice(markerIdx + base64Marker.length);
    } else {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return null;
      header = dataUrl.slice(0, commaIdx);
      base64 = dataUrl.slice(commaIdx + 1);
    }

    const cleanBase64 = base64.replace(/\s+/g, '');
    if (!cleanBase64) return null;

    const mimeMatch = /^data:([^;,]+)/i.exec(header);
    const detectedMime = mimeMatch?.[1]?.toLowerCase() || '';
    const mimeType =
      detectedMime && detectedMime.startsWith('video/')
        ? detectedMime
        : header.toLowerCase().includes('mp4')
          ? 'video/mp4'
          : 'video/webm';

    const decodeBase64 =
      typeof atob === 'function'
        ? atob
        : (str: string) => Buffer.from(str, 'base64').toString('binary');

    const binaryStr = decodeBase64(cleanBase64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

export interface VideoPlaybackParticipant {
  id: string;
  isVisible: boolean;
  intersectionRatio: number;
  order: number;
  isPlaying: boolean;
  play: () => void;
  pause: () => void;
}

/**
 * Coordinates visible `<video>` elements globally so at most `maxConcurrent` (default 2)
 * play simultaneously, pausing off-screen or excess videos to prevent decoder stutter.
 */
export class ConcurrentVideoPlaybackCoordinator {
  private readonly maxConcurrent: number;
  private readonly entries = new Map<string, VideoPlaybackParticipant>();
  private sequenceCounter = 0;

  constructor(maxConcurrent: number = MAX_CONCURRENT_VIGNETTE_VIDEOS) {
    this.maxConcurrent = Math.max(1, maxConcurrent);
  }

  register(id: string, play: () => void, pause: () => void): void {
    const existing = this.entries.get(id);
    this.entries.set(id, {
      id,
      isVisible: existing?.isVisible ?? false,
      intersectionRatio: existing?.intersectionRatio ?? 0,
      order: existing?.order ?? ++this.sequenceCounter,
      isPlaying: existing?.isPlaying ?? false,
      play,
      pause,
    });
  }

  unregister(id: string): void {
    const existing = this.entries.get(id);
    if (existing) {
      if (existing.isPlaying) {
        existing.isPlaying = false;
        existing.pause();
      }
      this.entries.delete(id);
      this.reconcile();
    }
  }

  setVisibility(id: string, isVisible: boolean, intersectionRatio = isVisible ? 1 : 0): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    const becameVisible = isVisible && !entry.isVisible;
    entry.isVisible = isVisible;
    entry.intersectionRatio = isVisible ? Math.max(0.01, intersectionRatio) : 0;
    if (becameVisible) {
      entry.order = ++this.sequenceCounter;
    }
    this.reconcile();
  }

  getActivePlayingIds(): string[] {
    const active: string[] = [];
    for (const entry of this.entries.values()) {
      if (entry.isPlaying) active.push(entry.id);
    }
    return active;
  }

  private reconcile(): void {
    const visibleEntries: VideoPlaybackParticipant[] = [];
    for (const entry of this.entries.values()) {
      if (entry.isVisible) {
        visibleEntries.push(entry);
      } else if (entry.isPlaying) {
        entry.isPlaying = false;
        entry.pause();
      } else {
        entry.pause();
      }
    }

    visibleEntries.sort((a, b) => {
      if (Math.abs(b.intersectionRatio - a.intersectionRatio) > 0.05) {
        return b.intersectionRatio - a.intersectionRatio;
      }
      return b.order - a.order;
    });

    const allowedIds = new Set(
      visibleEntries.slice(0, this.maxConcurrent).map((entry) => entry.id)
    );

    // Pause excess visible videos BEFORE starting new ones to keep decoder pressure bounded
    for (const entry of visibleEntries) {
      if (!allowedIds.has(entry.id)) {
        if (entry.isPlaying) {
          entry.isPlaying = false;
        }
        entry.pause();
      }
    }

    for (const entry of visibleEntries) {
      if (allowedIds.has(entry.id)) {
        entry.isPlaying = true;
        entry.play();
      }
    }
  }
}

export const globalVignettePlaybackCoordinator = new ConcurrentVideoPlaybackCoordinator(
  MAX_CONCURRENT_VIGNETTE_VIDEOS
);
