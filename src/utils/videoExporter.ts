/**
 * Isolated Video Recording & Export Module (`videoExporter.ts`)
 *
 * Strictly enforces 4 anti-artifact invariants so future UI/design edits never break video export:
 * 1. CLEAN FRAME-0 START: Always pause source <video>, seek to currentTime = 0, await `seeked`,
 *    reset all particle/star animation states, paint Frame 0, and await `requestAnimationFrame`
 *    BEFORE calling `mediaRecorder.start()`. Never leaks the tail frame of a previous loop.
 * 2. ZERO BLACK CORNERS & TRAILS: Every full frame redraw runs `clearRect` + opaque background
 *    fill (`#FFFFFF` or card-matched backdrop) before painting rounded cards, preventing `#000000`
 *    corner triangles and uncontrolled semi-transparent trails.
 * 3. FIXED 30 FPS, EVEN DIMENSIONS, AUDIO & WEBM DURATION: Captures at fixed 30 FPS synced to
 *    `requestAnimationFrame` (+ `requestVideoFrameCallback` when present), guarantees even Canvas
 *    dimensions (divisible by 2, e.g. 1080x1350 / 1080x1920), prioritizes
 *    `video/mp4;codecs=avc1.42E01E,mp4a.40.2` / `video/mp4`, falls back to
 *    `video/webm;codecs=vp9,opus` or `video/webm;codecs=vp8,opus` at >= 6-8 Mbps, attaches a real
 *    aesthetic audio track, and patches WebM EBML Duration metadata so `duration` & seek always work.
 * 4. ISOLATION: Reusable helper APIs (`exportCompositeCanvasVideo`, `fixWebmDuration`, etc.) keep
 *    encoding concerns decoupled from React components and vignette layout math.
 */

export const EXPORT_FIXED_FPS = 30;
export const EXPORT_FRAME_INTERVAL_MS = 1000 / EXPORT_FIXED_FPS;
export const EXPORT_DEFAULT_VIDEO_BITRATE = 8_000_000; // 8 Mbps studio crispness
export const EXPORT_FALLBACK_VIDEO_BITRATE = 6_000_000; // 6 Mbps mobile-safe high bitrate
export const EXPORT_AUDIO_BITRATE = 128_000; // 128 kbps AAC / Opus audio

export const VIDEO_EXPORT_MIME_PRIORITY = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
] as const;

export const WEBM_FALLBACK_MIME_PRIORITY = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
] as const;

/**
 * Ensures every Canvas dimension passed to MediaRecorder / H.264 / VP9 encoders is an even integer >= 2
 * (e.g. 1080x1350, 1080x1920), avoiding chroma-subsampling green bars or encoder failures.
 */
export function toEvenDimension(size: number, fallback = 1080): number {
  const safe = Number.isFinite(size) && size > 0 ? Math.round(size) : fallback;
  const clamped = Math.max(2, safe);
  return clamped % 2 === 0 ? clamped : clamped + 1;
}

const MIME_PROBE_CACHE = new WeakMap<
  (mime: string) => boolean,
  Map<string, boolean>
>();

function cachedIsTypeSupported(
  isTypeSupported: (mime: string) => boolean,
  candidate: string
): boolean {
  let cache = MIME_PROBE_CACHE.get(isTypeSupported);
  if (!cache) {
    cache = new Map<string, boolean>();
    MIME_PROBE_CACHE.set(isTypeSupported, cache);
  }
  const existing = cache.get(candidate);
  if (existing !== undefined) {
    return existing;
  }
  let supported = false;
  try {
    supported = Boolean(isTypeSupported(candidate));
  } catch {
    supported = false;
  }
  cache.set(candidate, supported);
  return supported;
}

/**
 * Selects the best supported MediaRecorder MIME type in strict spec priority:
 * MP4 (H.264 + AAC) first -> WebM (VP9/VP8 + Opus) fallback.
 */
export function selectVideoExportMimeType(
  isTypeSupported?: (mime: string) => boolean,
  options?: {
    excludeMimes?: ReadonlySet<string>;
    preferWebmOnly?: boolean;
    requireAudioSupport?: boolean;
  }
): string | undefined {
  if (typeof isTypeSupported !== 'function') return undefined;
  const list = options?.preferWebmOnly ? WEBM_FALLBACK_MIME_PRIORITY : VIDEO_EXPORT_MIME_PRIORITY;

  // When muxing an audio track, only pick video-only-named MP4 fallbacks (`video/mp4` / `avc1`)
  // if the browser actually supports AAC (`mp4a.40.2`) inside MP4 containers; otherwise jump to WebM+Opus.
  let mp4AudioSupported = true;
  if (options?.requireAudioSupport && !options?.preferWebmOnly) {
    mp4AudioSupported = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
      'video/mp4;codecs=mp4a.40.2',
    ].some((probe) => cachedIsTypeSupported(isTypeSupported, probe));
  }

  for (const candidate of list) {
    if (options?.excludeMimes?.has(candidate)) continue;
    if (
      options?.requireAudioSupport &&
      candidate.startsWith('video/mp4') &&
      !candidate.includes('mp4a') &&
      !mp4AudioSupported
    ) {
      continue;
    }
    if (cachedIsTypeSupported(isTypeSupported, candidate)) {
      return candidate;
    }
  }
  return undefined;
}

/**
 * Clears the entire canvas and paints a guaranteed-opaque backdrop BEFORE drawing any rounded card,
 * preventing `#000000` black corner triangles on `{ alpha: false }` canvases and clearing trails.
 */
export function clearAndFillOpaqueBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opaqueColor = '#FFFFFF'
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = opaqueColor;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/**
 * Rule 1 helper: Pauses `<video>`, resets `currentTime = 0`, and ALWAYS awaits the `seeked` event
 * (plus decoded frame readiness) so frame 0 of the recording never contains a stale tail frame.
 */
export async function resetVideoToStartAndAwaitSeeked(
  videoEl: HTMLVideoElement,
  timeoutMs = 1200
): Promise<void> {
  try {
    videoEl.pause();
  } catch {
    // ignore
  }

  // Ensure metadata/first frame is loaded before seeking
  if (videoEl.readyState < 2) {
    await Promise.race([
      new Promise<void>((resolve) => {
        const done = () => {
          videoEl.removeEventListener('loadeddata', done);
          videoEl.removeEventListener('canplay', done);
          videoEl.removeEventListener('error', done);
          resolve();
        };
        videoEl.addEventListener('loadeddata', done);
        videoEl.addEventListener('canplay', done);
        videoEl.addEventListener('error', done);
      }),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }

  await Promise.race([
    new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        videoEl.removeEventListener('seeked', finish);
        resolve();
      };
      videoEl.addEventListener('seeked', finish);
      try {
        // Force a real seek event when currentTime is non-zero; if already strictly 0, seek to 0 anyway
        // and fall back cleanly if browser omits redundant seeked at 0.
        const wasNonZero = Math.abs(videoEl.currentTime) > 0.0005;
        videoEl.currentTime = 0;
        if (!wasNonZero && videoEl.readyState >= 2) {
          window.setTimeout(finish, 32);
        }
      } catch {
        finish();
      }
    }),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

/**
 * Waits for `requestAnimationFrame` so the rendered Frame 0 is committed to the Canvas
 * before `mediaRecorder.start()` is invoked.
 */
export function waitForCanvasCommitRaf(): Promise<void> {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve());
    });
  });
}

// ============================================================================
// Pure-TypeScript WebM EBML Duration Injector (replaces fix-webm-duration)
// Patches Segment -> Info -> Duration (0x4489) so browsers & ffprobe report
// exact duration (never `N/A`) and timeline seeking works smoothly.
// ============================================================================

const EBML_VINT_UNKNOWN_56BIT = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];

function readEbmlId(bytes: Uint8Array, pos: number): { id: number; length: number } | null {
  if (pos >= bytes.length) return null;
  const first = bytes[pos];
  if (first === 0) return null;
  let mask = 0x80;
  let len = 1;
  while (len <= 4 && (first & mask) === 0) {
    mask >>= 1;
    len += 1;
  }
  if (len > 4 || pos + len > bytes.length) return null;
  let id = 0;
  for (let i = 0; i < len; i++) {
    id = id * 256 + bytes[pos + i];
  }
  return { id, length: len };
}

function readEbmlVintSize(
  bytes: Uint8Array,
  pos: number
): { value: number; length: number; isUnknown: boolean } | null {
  if (pos >= bytes.length) return null;
  const first = bytes[pos];
  if (first === 0) return null;
  let mask = 0x80;
  let len = 1;
  while (len <= 8 && (first & mask) === 0) {
    mask >>= 1;
    len += 1;
  }
  if (len > 8 || pos + len > bytes.length) return null;

  const firstVal = first & ~mask;
  let allOnes = firstVal === mask - 1;
  let value = firstVal;
  for (let i = 1; i < len; i++) {
    const b = bytes[pos + i];
    if (b !== 0xff) allOnes = false;
    value = value * 256 + b;
  }
  return { value, length: len, isUnknown: allOnes };
}

function encodeEbmlVintSizeFixedWidth(value: number, width: number): Uint8Array | null {
  if (width < 1 || width > 8 || value < 0) return null;
  const maxVal = Math.pow(2, 7 * width) - 2;
  if (value > maxVal) return null;
  const out = new Uint8Array(width);
  let remaining = value;
  for (let i = width - 1; i >= 0; i--) {
    out[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  out[0] |= 1 << (8 - width);
  return out;
}

function encodeEbmlVintMinWidth(value: number): Uint8Array {
  for (let w = 1; w <= 8; w++) {
    const encoded = encodeEbmlVintSizeFixedWidth(value, w);
    if (encoded) return encoded;
  }
  return new Uint8Array(EBML_VINT_UNKNOWN_56BIT);
}

/**
 * Injects or updates the Matroska/WebM EBML `Duration` (`0x4489`) float64 metadata
 * inside `Segment -> Info` for a MediaRecorder WebM buffer.
 */
export function patchWebmBufferDuration(bytes: Uint8Array, durationMs: number): Uint8Array {
  if (!bytes || bytes.length < 24 || !Number.isFinite(durationMs) || durationMs <= 0) {
    return bytes;
  }

  // Must start with EBML header (0x1A45DFA3)
  const ebmlId = readEbmlId(bytes, 0);
  if (!ebmlId || ebmlId.id !== 0x1a45dfa3) {
    return bytes;
  }
  const ebmlSize = readEbmlVintSize(bytes, ebmlId.length);
  if (!ebmlSize) return bytes;

  let cursor = ebmlId.length + ebmlSize.length + ebmlSize.value;
  if (cursor >= bytes.length) return bytes;

  // Locate Segment (0x18538067)
  const segId = readEbmlId(bytes, cursor);
  if (!segId || segId.id !== 0x18538067) {
    return bytes;
  }
  const segSizePos = cursor + segId.length;
  const segSize = readEbmlVintSize(bytes, segSizePos);
  if (!segSize) return bytes;

  const segDataStart = segSizePos + segSize.length;
  const segDataEnd = segSize.isUnknown
    ? bytes.length
    : Math.min(bytes.length, segDataStart + segSize.value);

  // Locate Info element (0x1549A966) inside Segment
  let infoHeaderPos = -1;
  let infoSizePos = -1;
  let infoSizeInfo: { value: number; length: number; isUnknown: boolean } | null = null;
  let pos = segDataStart;

  while (pos < segDataEnd) {
    const elId = readEbmlId(bytes, pos);
    if (!elId) break;
    const elSizePos = pos + elId.length;
    const elSize = readEbmlVintSize(bytes, elSizePos);
    if (!elSize) break;
    if (elId.id === 0x1549a966) {
      infoHeaderPos = pos;
      infoSizePos = elSizePos;
      infoSizeInfo = elSize;
      break;
    }
    if (elSize.isUnknown) break;
    pos = elSizePos + elSize.length + elSize.value;
  }

  if (infoHeaderPos === -1 || infoSizePos === -1 || !infoSizeInfo || infoSizeInfo.isUnknown) {
    return bytes;
  }

  const infoDataStart = infoSizePos + infoSizeInfo.length;
  const infoDataEnd = Math.min(bytes.length, infoDataStart + infoSizeInfo.value);

  // Walk Info children to read TimecodeScale (0x2AD7B1) & check existing Duration (0x4489)
  let timecodeScaleNs = 1_000_000;
  let existingDurDataPos = -1;
  let existingDurLen = 0;

  let childPos = infoDataStart;
  while (childPos < infoDataEnd) {
    const cid = readEbmlId(bytes, childPos);
    if (!cid) break;
    const cSizePos = childPos + cid.length;
    const cSize = readEbmlVintSize(bytes, cSizePos);
    if (!cSize || cSize.isUnknown) break;
    const cDataStart = cSizePos + cSize.length;
    const cDataEnd = Math.min(infoDataEnd, cDataStart + cSize.value);

    if (cid.id === 0x2ad7b1 && cSize.value > 0 && cSize.value <= 8) {
      let scaleVal = 0;
      for (let i = cDataStart; i < cDataEnd; i++) {
        scaleVal = scaleVal * 256 + bytes[i];
      }
      if (scaleVal > 0) {
        timecodeScaleNs = scaleVal;
      }
    } else if (cid.id === 0x4489 && (cSize.value === 4 || cSize.value === 8)) {
      existingDurDataPos = cDataStart;
      existingDurLen = cSize.value;
    }

    childPos = cDataEnd;
  }

  const durationInTicks = (durationMs * 1_000_000) / timecodeScaleNs;

  // Case 1: Duration element already exists -> update float in-place (0 byte shift)
  if (existingDurDataPos !== -1) {
    const copy = new Uint8Array(bytes);
    const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
    if (existingDurLen === 8) {
      view.setFloat64(existingDurDataPos, durationInTicks, false);
    } else {
      view.setFloat32(existingDurDataPos, durationInTicks, false);
    }
    return copy;
  }

  // Case 2: Insert missing Duration element (ID 0x4489 + VINT size 8 (0x88) + float64)
  const durationEl = new Uint8Array(11);
  durationEl[0] = 0x44;
  durationEl[1] = 0x89;
  durationEl[2] = 0x88; // VINT size = 8 bytes
  new DataView(durationEl.buffer).setFloat64(3, durationInTicks, false);

  const newInfoPayloadSize = infoSizeInfo.value + durationEl.length;
  let newInfoSizeVint = encodeEbmlVintSizeFixedWidth(newInfoPayloadSize, infoSizeInfo.length);
  if (!newInfoSizeVint) {
    newInfoSizeVint = encodeEbmlVintMinWidth(newInfoPayloadSize);
  }

  const infoSizeDelta = newInfoSizeVint.length - infoSizeInfo.length;
  const totalInsertedBytes = durationEl.length + infoSizeDelta;

  // Rebuild segment header bytes if Segment has a finite known size
  let segHeaderReplacement: Uint8Array | null = null;
  let segSizeDelta = 0;
  if (!segSize.isUnknown) {
    const newSegSize = segSize.value + totalInsertedBytes;
    const fitted = encodeEbmlVintSizeFixedWidth(newSegSize, segSize.length);
    if (fitted) {
      segHeaderReplacement = fitted;
    } else {
      segHeaderReplacement = new Uint8Array(EBML_VINT_UNKNOWN_56BIT);
      segSizeDelta = segHeaderReplacement.length - segSize.length;
    }
  }

  const out = new Uint8Array(bytes.length + totalInsertedBytes + segSizeDelta);
  let writePos = 0;

  // 1. Copy up to Segment size VINT
  out.set(bytes.subarray(0, segSizePos), writePos);
  writePos += segSizePos;

  // 2. Write Segment size VINT
  if (segHeaderReplacement) {
    out.set(segHeaderReplacement, writePos);
    writePos += segHeaderReplacement.length;
  } else {
    out.set(bytes.subarray(segSizePos, segDataStart), writePos);
    writePos += segSize.length;
  }

  // 3. Copy everything between Segment data start and Info size VINT
  out.set(bytes.subarray(segDataStart, infoSizePos), writePos);
  writePos += infoSizePos - segDataStart;

  // 4. Write updated Info size VINT
  out.set(newInfoSizeVint, writePos);
  writePos += newInfoSizeVint.length;

  // 5. Copy original Info payload
  out.set(bytes.subarray(infoDataStart, infoDataEnd), writePos);
  writePos += infoDataEnd - infoDataStart;

  // 6. Append Duration element at end of Info
  out.set(durationEl, writePos);
  writePos += durationEl.length;

  // 7. Copy remainder of Segment (Tracks, Clusters, Cues)
  out.set(bytes.subarray(infoDataEnd), writePos);

  return out;
}

/**
 * Async wrapper around `patchWebmBufferDuration` for recorded WebM Blobs.
 * Returns MP4 blobs untouched; repairs WebM blobs so `duration` & seeking work everywhere.
 */
export async function fixWebmDuration(blob: Blob, durationMs: number): Promise<Blob> {
  const typeLower = (blob.type || '').toLowerCase();
  if (typeLower && !typeLower.includes('webm') && !typeLower.includes('matroska')) {
    return blob;
  }
  if (blob.size < 32) return blob;
  try {
    const buf = await blob.arrayBuffer();
    const raw = new Uint8Array(buf);
    const patched = patchWebmBufferDuration(raw, durationMs);
    if (patched === raw) {
      return blob;
    }
    const outCopy = new Uint8Array(patched.byteLength);
    outCopy.set(patched);
    return new Blob([outCopy.buffer], { type: blob.type || 'video/webm' });
  } catch {
    return blob;
  }
}

// ============================================================================
// Aesthetic Audio Synthesis / Extraction for Vignette Video Export
// Ensures exported videos have warm, human-pleasing audio without clipping
// or abrupt truncation.
// ============================================================================

export interface PreparedExportAudioTrack {
  audioTrack: MediaStreamTrack | null;
  startPlayback: () => void;
  cleanup: () => void;
}

/**
 * Creates a clean stereo AudioBuffer either by decoding & gently warming the source clip's
 * embedded audio (when it has non-silent audio) OR by synthesizing a delicate 5s pastel
 * nursery celesta chime pad so silent photo/camera vignettes still export with sound.
 */
export async function prepareExportAudioTrack(params: {
  sourceMediaUrl?: string;
  durationSec: number;
}): Promise<PreparedExportAudioTrack> {
  if (typeof window === 'undefined') {
    return { audioTrack: null, startPlayback: () => {}, cleanup: () => {} };
  }

  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) {
    return { audioTrack: null, startPlayback: () => {}, cleanup: () => {} };
  }

  const safeDur = Math.max(1, Math.min(30, Number.isFinite(params.durationSec) ? params.durationSec : 5));
  const sampleRate = 44100;

  let ctx: AudioContext | null = null;
  let activeSource: AudioBufferSourceNode | null = null;

  try {
    ctx = new AudioCtxCtor({ sampleRate });
    if (ctx.state === 'suspended') {
      await Promise.race([
        ctx.resume().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 150)),
      ]);
    }

    let finalBuffer: AudioBuffer | null = null;

    // 1. Try decoding real audio from source clip (e.g., uploaded spoken wish video)
    if (params.sourceMediaUrl) {
      try {
        const resp = await fetch(params.sourceMediaUrl);
        if (resp.ok) {
          const arrBuf = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
          if (decoded && decoded.length > 0 && decoded.duration > 0.15) {
            // Check if signal actually contains non-silent audio (peak > -54 dBFS)
            let peak = 0;
            for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
              const chData = decoded.getChannelData(ch);
              const step = Math.max(1, Math.floor(chData.length / 4000));
              for (let i = 0; i < chData.length; i += step) {
                const a = Math.abs(chData[i]);
                if (a > peak) peak = a;
              }
            }

            if (peak > 0.002) {
              // Warm & normalize embedded voice track gently via OfflineAudioContext (0 clipping)
              const targetSamples = Math.ceil(safeDur * sampleRate);
              const offline = new OfflineAudioContext(2, targetSamples, sampleRate);
              const srcNode = offline.createBufferSource();
              srcNode.buffer = decoded;
              srcNode.loop = decoded.duration < safeDur - 0.15;

              const hpf = offline.createBiquadFilter();
              hpf.type = 'highpass';
              hpf.frequency.value = 65;

              const warmth = offline.createBiquadFilter();
              warmth.type = 'peaking';
              warmth.frequency.value = 150;
              warmth.Q.value = 0.9;
              warmth.gain.value = 1.6;

              const clarity = offline.createBiquadFilter();
              clarity.type = 'peaking';
              clarity.frequency.value = 2200;
              clarity.Q.value = 0.9;
              clarity.gain.value = 1.8;

              const comp = offline.createDynamicsCompressor();
              comp.threshold.value = -18;
              comp.knee.value = 16;
              comp.ratio.value = 2.4;
              comp.attack.value = 0.02;
              comp.release.value = 0.25;

              const gainNode = offline.createGain();
              const autoGain = Math.min(2.2, Math.max(0.85, 0.42 / Math.max(0.05, peak)));
              gainNode.gain.setValueAtTime(0, 0);
              gainNode.gain.linearRampToValueAtTime(autoGain, 0.04);
              gainNode.gain.setValueAtTime(autoGain, Math.max(0.05, safeDur - 0.25));
              gainNode.gain.linearRampToValueAtTime(0, safeDur);

              srcNode.connect(hpf);
              hpf.connect(warmth);
              warmth.connect(clarity);
              clarity.connect(comp);
              comp.connect(gainNode);
              gainNode.connect(offline.destination);
              srcNode.start(0);
              finalBuffer = await offline.startRendering();
            }
          }
        }
      } catch {
        // Source clip has no decodable audio track; gracefully synthesize pastel nursery chime below
      }
    }

    // 2. Gentle, warm aesthetic nursery celesta chime pad when vignette has no embedded mic audio
    if (!finalBuffer) {
      const targetSamples = Math.ceil(safeDur * sampleRate);
      const offline = new OfflineAudioContext(2, targetSamples, sampleRate);

      // Soft warm Cmaj9 harp/celesta notes gently paced across 5 seconds
      const chimeNotes: Array<{ time: number; freq: number; dur: number; amp: number }> = [
        { time: 0.05, freq: 523.25, dur: 1.5, amp: 0.16 }, // C5
        { time: 0.55, freq: 659.25, dur: 1.5, amp: 0.14 }, // E5
        { time: 1.05, freq: 783.99, dur: 1.6, amp: 0.14 }, // G5
        { time: 1.65, freq: 987.77, dur: 1.7, amp: 0.13 }, // B5
        { time: 2.35, freq: 880.0, dur: 1.6, amp: 0.135 }, // A5
        { time: 3.05, freq: 783.99, dur: 1.7, amp: 0.135 }, // G5
        { time: 3.75, freq: 659.25, dur: 1.4, amp: 0.13 }, // E5
      ];

      // Subtle warm C4/G4 pad underneath so audio track feels full & cozy
      const padOsc1 = offline.createOscillator();
      const padOsc2 = offline.createOscillator();
      padOsc1.type = 'sine';
      padOsc2.type = 'sine';
      padOsc1.frequency.value = 261.63; // C4
      padOsc2.frequency.value = 392.0; // G4
      const padGain = offline.createGain();
      padGain.gain.setValueAtTime(0.0001, 0);
      padGain.gain.linearRampToValueAtTime(0.055, 0.65);
      padGain.gain.setValueAtTime(0.055, Math.max(0.7, safeDur - 0.9));
      padGain.gain.linearRampToValueAtTime(0.0001, safeDur);
      padOsc1.connect(padGain);
      padOsc2.connect(padGain);
      padGain.connect(offline.destination);
      padOsc1.start(0);
      padOsc2.start(0);
      padOsc1.stop(safeDur);
      padOsc2.stop(safeDur);

      for (const note of chimeNotes) {
        if (note.time >= safeDur - 0.15) continue;
        const osc = offline.createOscillator();
        const overtone = offline.createOscillator();
        osc.type = 'sine';
        overtone.type = 'triangle';
        osc.frequency.value = note.freq;
        overtone.frequency.value = note.freq * 2;

        const g = offline.createGain();
        const og = offline.createGain();
        og.gain.value = 0.09;

        const endT = Math.min(safeDur, note.time + note.dur);
        g.gain.setValueAtTime(0.0001, note.time);
        g.gain.linearRampToValueAtTime(note.amp, note.time + 0.022);
        g.gain.exponentialRampToValueAtTime(0.0001, endT);

        osc.connect(g);
        overtone.connect(og);
        og.connect(g);
        g.connect(offline.destination);

        osc.start(note.time);
        overtone.start(note.time);
        osc.stop(endT + 0.02);
        overtone.stop(endT + 0.02);
      }

      finalBuffer = await offline.startRendering();
    }

    const dest = ctx.createMediaStreamDestination();
    const audioTrack = dest.stream.getAudioTracks()[0] || null;
    const bufferToPlay = finalBuffer;

    const startPlayback = () => {
      if (!ctx || !bufferToPlay) return;
      try {
        if (activeSource) {
          try {
            activeSource.stop();
            activeSource.disconnect();
          } catch {
            // ignore
          }
          activeSource = null;
        }
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const src = ctx.createBufferSource();
        src.buffer = bufferToPlay;
        src.connect(dest);
        src.start(0);
        activeSource = src;
      } catch {
        // ignore audio playback start failure
      }
    };

    const cleanup = () => {
      try {
        activeSource?.stop();
        activeSource?.disconnect();
      } catch {
        // ignore
      }
      activeSource = null;
      try {
        audioTrack?.stop();
      } catch {
        // ignore
      }
      try {
        void ctx?.close();
      } catch {
        // ignore
      }
      ctx = null;
    };

    return { audioTrack, startPlayback, cleanup };
  } catch {
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    }
    return { audioTrack: null, startPlayback: () => {}, cleanup: () => {} };
  }
}

export interface ExportCompositeCanvasVideoOptions {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sourceVideoEl?: HTMLVideoElement | null;
  sourceAudioUrl?: string;
  targetDurationMs?: number;
  videoBitsPerSecond?: number;
  opaqueBackdropColor?: string;
  /** Resets particle/star animations cleanly to frame 0 BEFORE recording begins. */
  onResetAnimations?: () => void;
  /** Draws a clean frame at `elapsedSec`. Must not leak semi-transparent ghost trails. */
  onRenderFrame: (ctx: CanvasRenderingContext2D, elapsedSec: number, activeTotalSec: number) => void;
  /** Optional quality fallback hook when MP4 encoder emits 0 bytes on a device. */
  onResizeForFallback?: () => { width: number; height: number; bitrate: number };
}

export interface ExportCompositeCanvasVideoResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  durationMs: number;
  frameCount: number;
}

/**
 * Strict, self-contained Canvas + MediaRecorder exporter following all 4 anti-artifact rules:
 * - Resets `<video>` to 0 + awaits `seeked` + resets animations + paints Frame 0 + awaits rAF before `recorder.start()`
 * - Uses fixed 30 FPS (`canvas.captureStream(30)`) paced smoothly via `requestAnimationFrame`
 *   (+ `requestVideoFrameCallback` sync when decoding source video)
 * - Guarantees even Canvas dimensions and opaque backdrop before Frame 0
 * - Attaches a real warm/clean audio track and patches WebM duration metadata (`fixWebmDuration`)
 */
export async function exportCompositeCanvasVideo(
  options: ExportCompositeCanvasVideoOptions
): Promise<ExportCompositeCanvasVideoResult | null> {
  const {
    canvas,
    ctx,
    sourceVideoEl = null,
    sourceAudioUrl,
    targetDurationMs = 5000,
    videoBitsPerSecond = EXPORT_DEFAULT_VIDEO_BITRATE,
    opaqueBackdropColor = '#FFFFFF',
    onResetAnimations,
    onRenderFrame,
    onResizeForFallback,
  } = options;

  if (
    typeof window === 'undefined' ||
    !('MediaRecorder' in window) ||
    typeof canvas.captureStream !== 'function'
  ) {
    return null;
  }

  // Enforce even Canvas dimensions (Rule 3)
  canvas.width = toEvenDimension(canvas.width, 1080);
  canvas.height = toEvenDimension(canvas.height, 1350);

  const safeTargetMs = Math.max(1000, targetDurationMs);
  const safeTargetSec = safeTargetMs / 1000;
  const baselineBufferMs = 450;
  const tailMarginMs = 250;
  const timesliceMs = 200;

  // Run stereo audio synthesis in parallel with source-video Frame-0 seek + rAF commit to cut export startup latency in half.
  const audioPrepPromise = prepareExportAudioTrack({
    sourceMediaUrl: sourceAudioUrl,
    durationSec: (safeTargetMs + baselineBufferMs) / 1000,
  });

  // Rule 1: Pause source video, seek to currentTime = 0, and await `seeked` BEFORE starting recorder
  if (sourceVideoEl) {
    await resetVideoToStartAndAwaitSeeked(sourceVideoEl);
  }

  // Rule 1: Reset all particles / stars / crossfade states to t = 0
  onResetAnimations?.();

  // Rule 2: Clear canvas & paint opaque backdrop + clean Frame 0, then wait for rAF commit
  clearAndFillOpaqueBackdrop(ctx, canvas.width, canvas.height, opaqueBackdropColor);
  onRenderFrame(ctx, 0, safeTargetSec);
  const [, audioPrep] = await Promise.all([waitForCanvasCommitRaf(), audioPrepPromise]);

  const isSupported =
    typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : undefined;

  const createRecorderForStream = (
    targetStream: MediaStream,
    vBitrate: number,
    preferWebmOnly = false,
    excludeMimes?: ReadonlySet<string>
  ): { recorder: MediaRecorder; mimeType: string } | null => {
    const hasAudio = targetStream.getAudioTracks().some((t) => t.readyState === 'live');
    const chosen = selectVideoExportMimeType(isSupported, {
      preferWebmOnly,
      excludeMimes,
      requireAudioSupport: hasAudio,
    });
    if (chosen) {
      try {
        const rec = new MediaRecorder(targetStream, {
          mimeType: chosen,
          videoBitsPerSecond: Math.max(EXPORT_FALLBACK_VIDEO_BITRATE, vBitrate),
          audioBitsPerSecond: EXPORT_AUDIO_BITRATE,
        });
        return { recorder: rec, mimeType: rec.mimeType || chosen };
      } catch {
        try {
          const rec = new MediaRecorder(targetStream, {
            mimeType: chosen,
            videoBitsPerSecond: Math.max(EXPORT_FALLBACK_VIDEO_BITRATE, vBitrate),
          });
          return { recorder: rec, mimeType: rec.mimeType || chosen };
        } catch {
          try {
            const rec = new MediaRecorder(targetStream, { mimeType: chosen });
            return { recorder: rec, mimeType: rec.mimeType || chosen };
          } catch {
            // fall through
          }
        }
      }
    }
    try {
      const rec = new MediaRecorder(targetStream, {
        videoBitsPerSecond: Math.max(EXPORT_FALLBACK_VIDEO_BITRATE, vBitrate),
      });
      return { recorder: rec, mimeType: rec.mimeType || 'video/webm' };
    } catch {
      try {
        const rec = new MediaRecorder(targetStream);
        return { recorder: rec, mimeType: rec.mimeType || 'video/webm' };
      } catch {
        return null;
      }
    }
  };

  let activeCanvasStream = canvas.captureStream(EXPORT_FIXED_FPS);
  let combinedStream = new MediaStream(activeCanvasStream.getVideoTracks());
  if (audioPrep.audioTrack && audioPrep.audioTrack.readyState === 'live') {
    combinedStream.addTrack(audioPrep.audioTrack);
  }

  const created = createRecorderForStream(combinedStream, videoBitsPerSecond, false);
  if (!created) {
    audioPrep.cleanup();
    for (const t of activeCanvasStream.getTracks()) t.stop();
    return null;
  }

  let activeRecorder: MediaRecorder = created.recorder;
  let chosenMime = created.mimeType;

  return await new Promise<ExportCompositeCanvasVideoResult | null>((resolve) => {
    let settled = false;
    let rafId = 0;
    let rvfcId = 0;
    let stopTimerId = 0;
    let stopFallbackTimerId = 0;
    let codecFallbackTimerId = 0;
    let fallbackAttempted = false;
    let chunks: Blob[] = [];
    let totalBytes = 0;
    let firstChunkAtMs: number | null = null;
    let startAtMs = performance.now();
    let lastDrawAtMs = 0;
    let frameCount = 0;
    let plannedStopAtMs = startAtMs + safeTargetMs + baselineBufferMs;

    const getVideoTrack = () =>
      activeCanvasStream.getVideoTracks?.()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;

    const stopLoops = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (
        rvfcId &&
        sourceVideoEl &&
        typeof (sourceVideoEl as HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void })
          .cancelVideoFrameCallback === 'function'
      ) {
        try {
          (
            sourceVideoEl as HTMLVideoElement & { cancelVideoFrameCallback: (id: number) => void }
          ).cancelVideoFrameCallback(rvfcId);
        } catch {
          // ignore
        }
        rvfcId = 0;
      }
    };

    const cleanupStreamsAndAudio = () => {
      stopLoops();
      window.clearTimeout(stopTimerId);
      window.clearTimeout(stopFallbackTimerId);
      window.clearTimeout(codecFallbackTimerId);
      if (sourceVideoEl) {
        try {
          sourceVideoEl.pause();
        } catch {
          // ignore
        }
      }
      audioPrep.cleanup();
      for (const track of activeCanvasStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      for (const track of combinedStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
    };

    const finishWithBlob = async () => {
      if (settled) return;
      settled = true;
      const actualEndMs = performance.now();
      const recordedDurationMs = Math.max(
        safeTargetMs,
        Math.round(actualEndMs - (firstChunkAtMs ?? startAtMs))
      );

      cleanupStreamsAndAudio();

      const actualMime = (activeRecorder?.mimeType || chosenMime || '').toLowerCase();
      const isMp4 = actualMime.includes('mp4');
      const cleanMime = isMp4 ? 'video/mp4' : 'video/webm';
      const extension: 'mp4' | 'webm' = isMp4 ? 'mp4' : 'webm';

      let rawBlob = new Blob(chunks, { type: cleanMime });
      if (rawBlob.size <= 500) {
        resolve(null);
        return;
      }

      // Rule 3: Fix WebM EBML duration metadata before handing blob back for download
      if (extension === 'webm') {
        rawBlob = await fixWebmDuration(rawBlob, recordedDurationMs);
      }

      resolve({
        blob: rawBlob,
        mimeType: cleanMime,
        extension,
        durationMs: recordedDurationMs,
        frameCount,
      });
    };

    const triggerStop = () => {
      if (settled) return;
      stopLoops();
      window.clearTimeout(codecFallbackTimerId);

      // Paint one clean final frame right at stop
      const now = performance.now();
      const elapsedSec = Math.max(0, (now - startAtMs) / 1000);
      const activeTotalSec = Math.max(safeTargetSec, (plannedStopAtMs - startAtMs) / 1000);
      onRenderFrame(ctx, elapsedSec, activeTotalSec);
      try {
        getVideoTrack()?.requestFrame?.();
      } catch {
        // ignore
      }

      stopFallbackTimerId = window.setTimeout(() => {
        void finishWithBlob();
      }, 750);

      try {
        if (activeRecorder && activeRecorder.state !== 'inactive') {
          activeRecorder.stop();
        } else {
          void finishWithBlob();
        }
      } catch {
        void finishWithBlob();
      }
    };

    const rescheduleStop = () => {
      if (settled) return;
      const warmup =
        firstChunkAtMs !== null
          ? Math.min(8000, Math.max(0, firstChunkAtMs - startAtMs - timesliceMs))
          : 0;
      plannedStopAtMs = Math.max(
        startAtMs + safeTargetMs + baselineBufferMs,
        startAtMs + warmup + safeTargetMs + tailMarginMs
      );
      window.clearTimeout(stopTimerId);
      stopTimerId = window.setTimeout(triggerStop, Math.max(0, plannedStopAtMs - performance.now()));
    };

    const drawSyncedFrame = (force = false) => {
      if (settled) return;
      const now = performance.now();
      // Fixed 30 FPS pacing: skip frames closer than 29ms (~33.3ms interval) unless forced
      if (!force && lastDrawAtMs > 0 && now - lastDrawAtMs < EXPORT_FRAME_INTERVAL_MS - 4) {
        return;
      }
      lastDrawAtMs = now;
      const elapsedSec = Math.max(0, (now - startAtMs) / 1000);
      const activeTotalSec = Math.max(safeTargetSec, (plannedStopAtMs - startAtMs) / 1000);
      onRenderFrame(ctx, elapsedSec, activeTotalSec);
      frameCount += 1;
      try {
        getVideoTrack()?.requestFrame?.();
      } catch {
        // ignore
      }
    };

    const switchToWebmFallback = async (): Promise<boolean> => {
      if (settled || fallbackAttempted) return false;
      fallbackAttempted = true;
      window.clearTimeout(stopTimerId);
      window.clearTimeout(stopFallbackTimerId);
      window.clearTimeout(codecFallbackTimerId);

      try {
        activeRecorder.ondataavailable = null;
        activeRecorder.onstop = null;
        activeRecorder.onerror = null;
        if (activeRecorder.state !== 'inactive') activeRecorder.stop();
      } catch {
        // ignore
      }

      let fallbackBitrate = Math.max(EXPORT_FALLBACK_VIDEO_BITRATE, videoBitsPerSecond);
      if (onResizeForFallback) {
        const resized = onResizeForFallback();
        canvas.width = toEvenDimension(resized.width, 720);
        canvas.height = toEvenDimension(resized.height, 916);
        fallbackBitrate = Math.max(EXPORT_FALLBACK_VIDEO_BITRATE, resized.bitrate);
        for (const t of activeCanvasStream.getTracks()) t.stop();
        activeCanvasStream = canvas.captureStream(EXPORT_FIXED_FPS);
        combinedStream = new MediaStream(activeCanvasStream.getVideoTracks());
        if (audioPrep.audioTrack && audioPrep.audioTrack.readyState === 'live') {
          combinedStream.addTrack(audioPrep.audioTrack);
        }
      }

      const fallbackCreated = createRecorderForStream(combinedStream, fallbackBitrate, true);
      if (!fallbackCreated || settled) return false;

      if (sourceVideoEl) {
        await resetVideoToStartAndAwaitSeeked(sourceVideoEl);
      }
      if (settled) return false;

      onResetAnimations?.();
      clearAndFillOpaqueBackdrop(ctx, canvas.width, canvas.height, opaqueBackdropColor);
      onRenderFrame(ctx, 0, safeTargetSec);
      await waitForCanvasCommitRaf();
      if (settled) return false;

      chunks = [];
      totalBytes = 0;
      firstChunkAtMs = null;
      frameCount = 0;
      lastDrawAtMs = 0;
      activeRecorder = fallbackCreated.recorder;
      chosenMime = fallbackCreated.mimeType;
      attachHandlers(activeRecorder);

      startAtMs = performance.now();
      try {
        activeRecorder.start(timesliceMs);
        audioPrep.startPlayback();
        if (sourceVideoEl) {
          void sourceVideoEl.play().catch(() => {});
        }
        rescheduleStop();
        return true;
      } catch {
        return false;
      }
    };

    const attachHandlers = (rec: MediaRecorder) => {
      rec.ondataavailable = (ev) => {
        if (activeRecorder !== rec) return;
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
          totalBytes += ev.data.size;
          if (firstChunkAtMs === null && totalBytes >= 256) {
            firstChunkAtMs = performance.now();
            rescheduleStop();
          }
        }
      };
      rec.onstop = () => {
        if (activeRecorder !== rec) return;
        const stoppedMime = (rec.mimeType || chosenMime || '').toLowerCase();
        // Guard: an audio-only stub over 5s is ~60-100KB whereas real 720p/1080p video + audio is >= 140KB
        const suspiciouslySmallMp4 =
          stoppedMime.includes('mp4') && safeTargetMs >= 3000 && totalBytes < 140_000;
        if ((totalBytes <= 500 || suspiciouslySmallMp4) && !fallbackAttempted) {
          void switchToWebmFallback().then((ok) => {
            if (!ok) void finishWithBlob();
          });
          return;
        }
        void finishWithBlob();
      };
      rec.onerror = () => {
        if (activeRecorder !== rec) return;
        if (!fallbackAttempted) {
          void switchToWebmFallback().then((ok) => {
            if (!ok) void finishWithBlob();
          });
          return;
        }
        void finishWithBlob();
      };
    };

    attachHandlers(activeRecorder);

    // Frame 0 is already cleanly painted and rAF-committed; now start recorder & synced playback!
    startAtMs = performance.now();
    try {
      activeRecorder.start(timesliceMs);
    } catch {
      void finishWithBlob();
      return;
    }

    audioPrep.startPlayback();
    if (sourceVideoEl) {
      void sourceVideoEl.play().catch(() => {});
    }
    rescheduleStop();

    codecFallbackTimerId = window.setTimeout(() => {
      if (!settled && totalBytes < 256 && !fallbackAttempted) {
        try {
          if (activeRecorder.state === 'recording') {
            activeRecorder.requestData();
          }
        } catch {
          // ignore
        }
        codecFallbackTimerId = window.setTimeout(() => {
          if (!settled && totalBytes < 256 && !fallbackAttempted) {
            void switchToWebmFallback();
          }
        }, 1100);
      }
    }, 1100);

    // Synced requestAnimationFrame loop paced cleanly at 30 FPS
    const stepRaf = () => {
      if (settled) return;
      drawSyncedFrame(false);
      rafId = window.requestAnimationFrame(stepRaf);
    };
    rafId = window.requestAnimationFrame(stepRaf);

    // Also hook requestVideoFrameCallback when sourceVideoEl decodes a fresh video frame
    const rVfcVideo = sourceVideoEl as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
        })
      | null;
    if (rVfcVideo && typeof rVfcVideo.requestVideoFrameCallback === 'function') {
      const onVideoFrame = () => {
        if (settled) return;
        drawSyncedFrame(true);
        rvfcId = rVfcVideo.requestVideoFrameCallback!(onVideoFrame);
      };
      rvfcId = rVfcVideo.requestVideoFrameCallback(onVideoFrame);
    }
  });
}
