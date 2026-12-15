import {
  base64DataUrlToBlob,
  computeRequiredStopAtMs,
  MAX_ENCODER_WARMUP_EXTENSION_MS,
  TARGET_VIGNETTE_DURATION_MS,
} from './videoOptimization';
import {
  clearAndFillOpaqueBackdrop,
  fixWebmDuration,
  resetVideoToStartAndAwaitSeeked,
  waitForCanvasCommitRaf,
} from './videoExporter';

export const SMOOTHED_CANVAS_SIZE = 480;
export const SMOOTHED_FPS = 30;
export const SMOOTHED_VIDEO_BITRATE = 700_000;
export const SMOOTHED_FRAME_BLEND_ALPHA = 0.78;
export const STALL_THRESHOLD_MS = 400;
export const STALL_SEEK_STEP_SEC = 0.1;
export const DEFAULT_FIVE_SECOND_DURATION_SEC = 5;

export const SMOOTHING_RECORDER_MIME_TYPES = [
  'video/mp4;codecs=avc1',
  'video/webm;codecs=vp8',
  'video/webm',
] as const;

export interface CoverCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Computes source & destination rectangles matching CSS `object-fit: cover`
 * centered inside a square or rectangular target canvas.
 */
export function computeCoverCropRect(
  srcWidth: number,
  srcHeight: number,
  dstWidth: number = SMOOTHED_CANVAS_SIZE,
  dstHeight: number = SMOOTHED_CANVAS_SIZE
): CoverCropRect {
  const safeSrcW = Math.max(1, Number.isFinite(srcWidth) ? srcWidth : dstWidth);
  const safeSrcH = Math.max(1, Number.isFinite(srcHeight) ? srcHeight : dstHeight);
  const safeDstW = Math.max(1, Number.isFinite(dstWidth) ? dstWidth : SMOOTHED_CANVAS_SIZE);
  const safeDstH = Math.max(1, Number.isFinite(dstHeight) ? dstHeight : SMOOTHED_CANVAS_SIZE);

  const srcAspect = safeSrcW / safeSrcH;
  const dstAspect = safeDstW / safeDstH;

  let sx = 0;
  let sy = 0;
  let sw = safeSrcW;
  let sh = safeSrcH;

  if (srcAspect > dstAspect) {
    sw = safeSrcH * dstAspect;
    sx = (safeSrcW - sw) / 2;
  } else if (srcAspect < dstAspect) {
    sh = safeSrcW / dstAspect;
    sy = (safeSrcH - sh) / 2;
  }

  return {
    sx,
    sy,
    sw,
    sh,
    dx: 0,
    dy: 0,
    dw: safeDstW,
    dh: safeDstH,
  };
}

/**
 * Picks the best supported codec strictly following the priority:
 * `video/mp4;codecs=avc1` -> `video/webm;codecs=vp8` -> `video/webm`.
 */
export function selectSmoothingRecorderMime(
  isTypeSupported?: (mime: string) => boolean,
  excludeMimes?: ReadonlySet<string>
): string | undefined {
  if (typeof isTypeSupported !== 'function') return undefined;

  for (const mime of SMOOTHING_RECORDER_MIME_TYPES) {
    if (excludeMimes?.has(mime)) continue;
    try {
      if (isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // try next codec
    }
  }

  return undefined;
}

/**
 * Calculates the gentle `+0.1s` forward seek when a broken keyframe stalls for > 0.4s.
 * Returns `null` when playback is already at the tail end of the clip.
 */
export function computeNextStallSeekTime(
  currentTime: number,
  durationSec: number,
  stepSec: number = STALL_SEEK_STEP_SEC
): number | null {
  const safeCur = Math.max(0, Number.isFinite(currentTime) ? currentTime : 0);
  const safeStep = Math.max(0.05, Number.isFinite(stepSec) ? stepSec : STALL_SEEK_STEP_SEC);
  const effectiveDuration =
    Number.isFinite(durationSec) && durationSec > 0.4
      ? durationSec
      : DEFAULT_FIVE_SECOND_DURATION_SEC;

  const maxAllowedTime = Math.max(0, effectiveDuration - 0.04);
  if (safeCur >= maxAllowedTime - 0.01) {
    return null;
  }
  return Math.min(maxAllowedTime, Number((safeCur + safeStep).toFixed(3)));
}

export function computeSmoothingProgress(elapsedMs: number, targetDurationMs: number): number {
  const safeDuration = Math.max(1000, Number.isFinite(targetDurationMs) ? targetDurationMs : 5000);
  const clamped = Math.max(0, Math.min(1, elapsedMs / safeDuration));
  return Math.round(clamped * 100);
}

export interface SmoothedVideoResult {
  blob: Blob;
  blobUrl: string;
  dataUrl: string;
  mimeType: string;
  durationSec: number;
  frameCount: number;
  stallRecoveries: number;
}

export interface RebuildSmoothVideoOptions {
  sourceVideoUrl: string;
  onProgress?: (info: {
    percent: number;
    elapsedSec: number;
    durationSec: number;
    frameCount: number;
    stallRecoveries: number;
  }) => void;
  signal?: AbortSignal;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to convert smoothed video Blob to data URL'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader failed on smoothed video Blob'));
    reader.readAsDataURL(blob);
  });
}

function createSmoothingMediaRecorder(
  stream: MediaStream,
  excludeMimes?: ReadonlySet<string>
): { recorder: MediaRecorder; mimeType: string } {
  if (typeof window === 'undefined' || !('MediaRecorder' in window)) {
    throw new Error('MediaRecorder is not supported in this browser');
  }

  const isSupported =
    typeof MediaRecorder.isTypeSupported === 'function'
      ? (mime: string) => MediaRecorder.isTypeSupported(mime)
      : undefined;

  const preferredMime = selectSmoothingRecorderMime(isSupported, excludeMimes);
  if (preferredMime) {
    try {
      const recorder = new MediaRecorder(stream, {
        mimeType: preferredMime,
        videoBitsPerSecond: SMOOTHED_VIDEO_BITRATE,
      });
      return { recorder, mimeType: recorder.mimeType || preferredMime };
    } catch {
      try {
        const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
        return { recorder, mimeType: recorder.mimeType || preferredMime };
      } catch {
        // fall through
      }
    }
  }

  const fallbackRecorder = new MediaRecorder(stream, {
    videoBitsPerSecond: SMOOTHED_VIDEO_BITRATE,
  });
  return {
    recorder: fallbackRecorder,
    mimeType: fallbackRecorder.mimeType || 'video/webm',
  };
}

/**
 * Re-encodes an existing ~5s mute video in-browser onto a 480x480 30 FPS canvas
 * with subtle previous-frame blending (ctx.globalAlpha = 0.78), center-cover crop,
 * and automatic +0.1s recovery if the source decoder stalls > 0.4s.
 */
export async function rebuildSmoothFiveSecondVideo(
  options: RebuildSmoothVideoOptions
): Promise<SmoothedVideoResult> {
  if (typeof document === 'undefined') {
    throw new Error('Browser DOM is required to smooth video');
  }

  const { sourceVideoUrl, onProgress, signal } = options;
  if (!sourceVideoUrl) {
    throw new Error('Missing source video URL');
  }

  // Pre-buffer source video into an in-memory Blob URL so network pauses never trigger false decoder stalls
  let bufferedObjectUrl: string | null = null;
  let effectiveSourceUrl = sourceVideoUrl;

  if (sourceVideoUrl.startsWith('data:')) {
    const srcBlob = base64DataUrlToBlob(sourceVideoUrl);
    if (srcBlob) {
      bufferedObjectUrl = URL.createObjectURL(srcBlob);
      effectiveSourceUrl = bufferedObjectUrl;
    }
  } else if (
    !sourceVideoUrl.startsWith('blob:') &&
    typeof fetch === 'function'
  ) {
    try {
      const resp = await fetch(sourceVideoUrl, { signal, cache: 'force-cache' });
      if (resp.ok) {
        const fetchedBlob = await resp.blob();
        if (fetchedBlob.size > 0) {
          bufferedObjectUrl = URL.createObjectURL(fetchedBlob);
          effectiveSourceUrl = bufferedObjectUrl;
        }
      }
    } catch {
      // fall back to direct source URL
    }
  }

  try {
    const excludedMimes = new Set<string>();

    for (let attempt = 0; attempt < SMOOTHING_RECORDER_MIME_TYPES.length; attempt++) {
      if (signal?.aborted) {
        throw new Error('Aborted');
      }

      const result = await runSingleSmoothingPass({
        sourceUrl: effectiveSourceUrl,
        excludeMimes: excludedMimes,
        onProgress,
        signal,
      });

      if (result.kind === 'retry_codec') {
        excludedMimes.add(result.failedMime);
        continue;
      }

      return result.value;
    }

    throw new Error('Не удалось пересобрать видео с поддерживаемым кодеком.');
  } finally {
    if (bufferedObjectUrl) {
      try {
        URL.revokeObjectURL(bufferedObjectUrl);
      } catch {
        // ignore
      }
    }
  }
}

type SinglePassOutcome =
  | { kind: 'ok'; value: SmoothedVideoResult }
  | { kind: 'retry_codec'; failedMime: string };

async function runSingleSmoothingPass(params: {
  sourceUrl: string;
  excludeMimes: ReadonlySet<string>;
  onProgress?: RebuildSmoothVideoOptions['onProgress'];
  signal?: AbortSignal;
}): Promise<SinglePassOutcome> {
  const { sourceUrl, excludeMimes, onProgress, signal } = params;

  const hiddenStage = document.createElement('div');
  hiddenStage.setAttribute('aria-hidden', 'true');
  hiddenStage.style.position = 'fixed';
  hiddenStage.style.left = '-9999px';
  hiddenStage.style.top = '0';
  hiddenStage.style.width = `${SMOOTHED_CANVAS_SIZE}px`;
  hiddenStage.style.height = `${SMOOTHED_CANVAS_SIZE}px`;
  hiddenStage.style.opacity = '0';
  hiddenStage.style.pointerEvents = 'none';
  hiddenStage.style.overflow = 'hidden';

  const sourceVideo = document.createElement('video');
  sourceVideo.muted = true;
  sourceVideo.playsInline = true;
  sourceVideo.disablePictureInPicture = true;
  sourceVideo.preload = 'auto';
  sourceVideo.crossOrigin = 'anonymous';
  sourceVideo.width = SMOOTHED_CANVAS_SIZE;
  sourceVideo.height = SMOOTHED_CANVAS_SIZE;
  sourceVideo.src = sourceUrl;

  const canvas = document.createElement('canvas');
  canvas.width = SMOOTHED_CANVAS_SIZE;
  canvas.height = SMOOTHED_CANVAS_SIZE;

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  hiddenStage.appendChild(sourceVideo);
  hiddenStage.appendChild(canvas);
  document.body.appendChild(hiddenStage);

  let stream: MediaStream | null = null;
  let rafId: number | null = null;
  let rvfcId: number | null = null;
  let stallWatchdogId: number | null = null;
  let codecWatchdogId: number | null = null;
  let maxDurationTimerId: number | null = null;
  let recorder: MediaRecorder | null = null;

  const cancelFrameLoops = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (
      rvfcId !== null &&
      typeof (sourceVideo as HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void })
        .cancelVideoFrameCallback === 'function'
    ) {
      try {
        (
          sourceVideo as HTMLVideoElement & { cancelVideoFrameCallback: (id: number) => void }
        ).cancelVideoFrameCallback(rvfcId);
      } catch {
        // ignore
      }
      rvfcId = null;
    }
  };

  const cleanupDomAndTimers = () => {
    cancelFrameLoops();
    if (stallWatchdogId !== null) {
      window.clearInterval(stallWatchdogId);
      stallWatchdogId = null;
    }
    if (codecWatchdogId !== null) {
      window.clearTimeout(codecWatchdogId);
      codecWatchdogId = null;
    }
    if (maxDurationTimerId !== null) {
      window.clearTimeout(maxDurationTimerId);
      maxDurationTimerId = null;
    }
    try {
      sourceVideo.pause();
      sourceVideo.removeAttribute('src');
      sourceVideo.load();
    } catch {
      // ignore
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      stream = null;
    }
    if (hiddenStage.parentNode) {
      hiddenStage.parentNode.removeChild(hiddenStage);
    }
  };

  try {
    // 1. Wait until metadata and first frame are decoded
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const onReady = () => {
        if (settled) return;
        if (sourceVideo.videoWidth > 0 && sourceVideo.readyState >= 2) {
          settled = true;
          clearListeners();
          resolve();
        }
      };
      const onError = () => {
        if (settled) return;
        settled = true;
        clearListeners();
        reject(new Error('Не удалось загрузить исходное видео для пересборки.'));
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        clearListeners();
        reject(new Error('Aborted'));
      };
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        clearListeners();
        if (sourceVideo.readyState >= 1 && sourceVideo.videoWidth > 0) {
          resolve();
        } else {
          reject(new Error('Таймаут загрузки исходного видео.'));
        }
      }, 8000);

      const clearListeners = () => {
        window.clearTimeout(timeout);
        sourceVideo.removeEventListener('loadeddata', onReady);
        sourceVideo.removeEventListener('canplay', onReady);
        sourceVideo.removeEventListener('error', onError);
        signal?.removeEventListener('abort', onAbort);
      };

      sourceVideo.addEventListener('loadeddata', onReady);
      sourceVideo.addEventListener('canplay', onReady);
      sourceVideo.addEventListener('error', onError);
      signal?.addEventListener('abort', onAbort);
      if (sourceVideo.readyState >= 2 && sourceVideo.videoWidth > 0) {
        onReady();
      }
    });

    const rawDuration = sourceVideo.duration;
    const durationSec =
      Number.isFinite(rawDuration) && rawDuration > 0.5 && rawDuration <= 15
        ? rawDuration
        : DEFAULT_FIVE_SECOND_DURATION_SEC;

    // Rule 1: Pause source video, reset to currentTime = 0 and strictly wait for `seeked`
    await resetVideoToStartAndAwaitSeeked(sourceVideo, 1500);

    // Paint guaranteed-opaque initial frame BEFORE starting captureStream / MediaRecorder
    const vw = sourceVideo.videoWidth || SMOOTHED_CANVAS_SIZE;
    const vh = sourceVideo.videoHeight || SMOOTHED_CANVAS_SIZE;
    const initialCrop = computeCoverCropRect(vw, vh, SMOOTHED_CANVAS_SIZE, SMOOTHED_CANVAS_SIZE);
    clearAndFillOpaqueBackdrop(ctx, SMOOTHED_CANVAS_SIZE, SMOOTHED_CANVAS_SIZE, '#FFFFFF');
    if (sourceVideo.readyState >= 2) {
      ctx.drawImage(
        sourceVideo,
        initialCrop.sx,
        initialCrop.sy,
        initialCrop.sw,
        initialCrop.sh,
        initialCrop.dx,
        initialCrop.dy,
        initialCrop.dw,
        initialCrop.dh
      );
    }
    await waitForCanvasCommitRaf();

    // 2. Capture 30 FPS video-only stream from 480x480 canvas
    stream = canvas.captureStream(SMOOTHED_FPS);
    const { recorder: createdRecorder, mimeType: chosenMime } = createSmoothingMediaRecorder(
      stream,
      excludeMimes
    );
    recorder = createdRecorder;

    const chunks: Blob[] = [];
    let totalChunkBytes = 0;
    let frameCount = 0;
    let stallRecoveries = 0;
    let finished = false;
    let abortedForCodecRetry = false;
    let startWallMs = performance.now();
    let firstChunkAtMs: number | null = null;
    let lastProgressWallMs = startWallMs;
    let lastObservedVideoTime = sourceVideo.currentTime || 0;
    let stalledEventAtMs: number | null = null;
    const smoothingTimesliceMs = 200;
    const targetDurationMs = Math.max(TARGET_VIGNETTE_DURATION_MS, Math.round(durationSec * 1000));
    const effectiveDurationSec = targetDurationMs / 1000;
    let requiredStopAtMs = computeRequiredStopAtMs({
      recorderStartedAtMs: startWallMs,
      firstChunkAtMs: null,
      targetDurationMs,
      baselineBufferMs: 400,
      tailMarginMs: 250,
      timesliceMs: smoothingTimesliceMs,
    });

    let lastDrawnVideoTime = -1;
    const drawVideoFrame = (force = false) => {
      if (sourceVideo.readyState >= 2 && sourceVideo.videoWidth > 0 && sourceVideo.videoHeight > 0) {
        const curTime = sourceVideo.currentTime || 0;
        if (!force && frameCount > 0 && Math.abs(curTime - lastDrawnVideoTime) < 0.0005) {
          return;
        }
        lastDrawnVideoTime = curTime;
        const crop = computeCoverCropRect(
          sourceVideo.videoWidth,
          sourceVideo.videoHeight,
          SMOOTHED_CANVAS_SIZE,
          SMOOTHED_CANVAS_SIZE
        );
        // Rule 2: Full clear + opaque backdrop before every draw, zero uncontrolled ghost trails
        clearAndFillOpaqueBackdrop(ctx, SMOOTHED_CANVAS_SIZE, SMOOTHED_CANVAS_SIZE, '#FFFFFF');
        ctx.globalAlpha = 1;
        ctx.drawImage(
          sourceVideo,
          crop.sx,
          crop.sy,
          crop.sw,
          crop.sh,
          crop.dx,
          crop.dy,
          crop.dw,
          crop.dh
        );
        frameCount += 1;
      }
    };

    return await new Promise<SinglePassOutcome>((resolve, reject) => {
      const stopRecorderGracefully = () => {
        if (finished) return;
        finished = true;
        cancelFrameLoops();
        if (stallWatchdogId !== null) {
          window.clearInterval(stallWatchdogId);
          stallWatchdogId = null;
        }
        if (codecWatchdogId !== null) {
          window.clearTimeout(codecWatchdogId);
          codecWatchdogId = null;
        }
        if (maxDurationTimerId !== null) {
          window.clearTimeout(maxDurationTimerId);
          maxDurationTimerId = null;
        }

        try {
          sourceVideo.pause();
        } catch {
          // ignore
        }

        if (recorder && recorder.state !== 'inactive') {
          try {
            recorder.requestData();
          } catch {
            // ignore
          }
          window.setTimeout(() => {
            try {
              if (recorder && recorder.state !== 'inactive') {
                recorder.stop();
              }
            } catch {
              // ignore
            }
          }, 45);
        }
      };

      const onAbortSignal = () => {
        if (finished) return;
        finished = true;
        try {
          if (recorder && recorder.state !== 'inactive') {
            recorder.stop();
          }
        } catch {
          // ignore
        }
        cleanupDomAndTimers();
        reject(new Error('Aborted'));
      };

      signal?.addEventListener('abort', onAbortSignal, { once: true });

      recorder!.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
          totalChunkBytes += ev.data.size;
          if (firstChunkAtMs === null && totalChunkBytes >= 256) {
            firstChunkAtMs = performance.now();
            requiredStopAtMs = computeRequiredStopAtMs({
              recorderStartedAtMs: startWallMs,
              firstChunkAtMs,
              targetDurationMs,
              baselineBufferMs: 400,
              tailMarginMs: 250,
              timesliceMs: smoothingTimesliceMs,
            });
          }
        }
      };

      recorder!.onerror = () => {
        if (abortedForCodecRetry) return;
        if (chosenMime && excludeMimes.size < SMOOTHING_RECORDER_MIME_TYPES.length - 1) {
          abortedForCodecRetry = true;
          cleanupDomAndTimers();
          resolve({ kind: 'retry_codec', failedMime: chosenMime });
          return;
        }
        cleanupDomAndTimers();
        reject(new Error('Ошибка записи пересобранного видео.'));
      };

      recorder!.onstop = async () => {
        signal?.removeEventListener('abort', onAbortSignal);
        if (abortedForCodecRetry) return;
        if (signal?.aborted) {
          cleanupDomAndTimers();
          reject(new Error('Aborted'));
          return;
        }

        const outMime = chunks[0]?.type || chosenMime || 'video/webm';
        let outBlob = new Blob(chunks, { type: outMime });
        if (outBlob.size === 0) {
          cleanupDomAndTimers();
          if (chosenMime && !excludeMimes.has(chosenMime)) {
            resolve({ kind: 'retry_codec', failedMime: chosenMime });
            return;
          }
          reject(new Error('Пересобранное видео оказалось пустым.'));
          return;
        }

        try {
          const recordedDurationMs = Math.max(
            targetDurationMs,
            Math.round(performance.now() - (firstChunkAtMs ?? startWallMs))
          );
          if (outMime.toLowerCase().includes('webm')) {
            outBlob = await fixWebmDuration(outBlob, recordedDurationMs);
          }
          const dataUrl = await blobToDataUrl(outBlob);
          const blobUrl = URL.createObjectURL(outBlob);
          onProgress?.({
            percent: 100,
            elapsedSec: Number(durationSec.toFixed(2)),
            durationSec,
            frameCount,
            stallRecoveries,
          });
          cleanupDomAndTimers();
          resolve({
            kind: 'ok',
            value: {
              blob: outBlob,
              blobUrl,
              dataUrl,
              mimeType: outMime,
              durationSec,
              frameCount,
              stallRecoveries,
            },
          });
        } catch (err) {
          cleanupDomAndTimers();
          reject(err);
        }
      };

      const handleStallEvent = () => {
        if (stalledEventAtMs === null) {
          stalledEventAtMs = performance.now();
        }
      };

      const handleProgressEvent = () => {
        const cur = sourceVideo.currentTime || 0;
        if (cur > lastObservedVideoTime + 0.005) {
          lastObservedVideoTime = cur;
          lastProgressWallMs = performance.now();
          stalledEventAtMs = null;
        }
      };

      sourceVideo.addEventListener('waiting', handleStallEvent);
      sourceVideo.addEventListener('stalled', handleStallEvent);
      sourceVideo.addEventListener('timeupdate', handleProgressEvent);
      sourceVideo.addEventListener('ended', () => {
        drawVideoFrame(true);
        if (performance.now() >= requiredStopAtMs) {
          stopRecorderGracefully();
        }
      });

      // Check for stalls > 400ms (0.4s) and nudge currentTime by +0.1s so rebuild never hangs
      stallWatchdogId = window.setInterval(() => {
        if (finished || abortedForCodecRetry || sourceVideo.ended) return;
        const now = performance.now();
        const cur = sourceVideo.currentTime || 0;
        if (cur > lastObservedVideoTime + 0.005) {
          lastObservedVideoTime = cur;
          lastProgressWallMs = now;
          stalledEventAtMs = null;
          return;
        }

        const stallDurationMs =
          stalledEventAtMs !== null
            ? now - Math.min(stalledEventAtMs, lastProgressWallMs)
            : now - lastProgressWallMs;

        if (stallDurationMs > STALL_THRESHOLD_MS) {
          const nextSeek = computeNextStallSeekTime(cur, durationSec, STALL_SEEK_STEP_SEC);
          if (nextSeek === null) {
            if (now >= requiredStopAtMs) {
              stopRecorderGracefully();
            }
            return;
          }
          try {
            sourceVideo.currentTime = nextSeek;
            void sourceVideo.play().catch(() => {});
          } catch {
            // ignore
          }
          stallRecoveries += 1;
          lastObservedVideoTime = nextSeek;
          lastProgressWallMs = now;
          stalledEventAtMs = null;
        }
      }, 100);

      // Watchdog: if the selected codec (e.g. video/mp4;codecs=avc1 on Linux Chromium) emits 0 bytes
      // after 750ms, cleanly switch to the next supported codec (video/webm;codecs=vp8 -> video/webm)
      codecWatchdogId = window.setTimeout(() => {
        if (finished || abortedForCodecRetry) return;
        if (
          totalChunkBytes === 0 &&
          chosenMime &&
          excludeMimes.size < SMOOTHING_RECORDER_MIME_TYPES.length - 1
        ) {
          abortedForCodecRetry = true;
          try {
            if (recorder && recorder.state !== 'inactive') {
              recorder.stop();
            }
          } catch {
            // ignore
          }
          cleanupDomAndTimers();
          resolve({ kind: 'retry_codec', failedMime: chosenMime });
        }
      }, 750);

      // Safety upper bound preserving full >=5s video length even if `ended` fires early or stalls occur
      maxDurationTimerId = window.setTimeout(() => {
        stopRecorderGracefully();
      }, targetDurationMs + MAX_ENCODER_WARMUP_EXTENSION_MS + 800);

      const rvfcFn = (
        sourceVideo as HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
        }
      ).requestVideoFrameCallback;

      const stepVideoFrame = () => {
        if (finished || abortedForCodecRetry) return;
        drawVideoFrame(true);
        if (typeof rvfcFn === 'function') {
          rvfcId = rvfcFn.call(sourceVideo, stepVideoFrame);
        }
      };

      const stepAnimation = () => {
        if (finished || abortedForCodecRetry) return;
        drawVideoFrame(false);
        const now = performance.now();
        const wallElapsedMs = now - startWallMs;
        const plannedTotalMs = Math.max(targetDurationMs, requiredStopAtMs - startWallMs);
        onProgress?.({
          percent: computeSmoothingProgress(wallElapsedMs, plannedTotalMs),
          elapsedSec: Number(Math.min(effectiveDurationSec, wallElapsedMs / 1000).toFixed(1)),
          durationSec: effectiveDurationSec,
          frameCount,
          stallRecoveries,
        });

        const hasPlayedFullSource =
          sourceVideo.ended || (sourceVideo.currentTime || 0) >= Math.max(0.1, durationSec - 0.06);
        if (now >= requiredStopAtMs && hasPlayedFullSource) {
          stopRecorderGracefully();
          return;
        }

        rafId = requestAnimationFrame(stepAnimation);
      };

      // Start MediaRecorder + playback
      recorder!.start(smoothingTimesliceMs);
      startWallMs = performance.now();
      requiredStopAtMs = computeRequiredStopAtMs({
        recorderStartedAtMs: startWallMs,
        firstChunkAtMs: null,
        targetDurationMs,
        baselineBufferMs: 400,
        tailMarginMs: 250,
        timesliceMs: smoothingTimesliceMs,
      });
      lastProgressWallMs = startWallMs;
      if (typeof rvfcFn === 'function') {
        rvfcId = rvfcFn.call(sourceVideo, stepVideoFrame);
      }
      rafId = requestAnimationFrame(stepAnimation);
      void sourceVideo.play().catch(() => {
        // Autoplay fallback handled by stall watchdog
      });
    });
  } catch (err) {
    cleanupDomAndTimers();
    throw err;
  }
}

/**
 * Triggers a clean download of any video URL (or data URL) with an explicit file extension
 * verified via container magic bytes, falling back to Firestore chunks if needed.
 */
export async function downloadSingleVideoFile(
  videoUrl: string,
  baseFilename: string,
  questionnaireId?: string
): Promise<boolean> {
  if (typeof document === 'undefined' || (!videoUrl && !questionnaireId)) return false;

  let blobToDownload: Blob | null = null;
  let ext = '.mp4';

  try {
    const { resolvePlayableVideoBlob } = await import('./videoSourceResolver');
    const resolved = await resolvePlayableVideoBlob(videoUrl, questionnaireId);
    if (resolved) {
      blobToDownload = resolved.blob;
      ext = `.${resolved.ext}`;
    }
  } catch {
    // Fallback below if dynamic import fails
  }

  let href = '';
  let objectUrlToRevoke: string | null = null;

  if (blobToDownload) {
    objectUrlToRevoke = URL.createObjectURL(blobToDownload);
    href = objectUrlToRevoke;
  } else if (videoUrl) {
    const lower = videoUrl.toLowerCase();
    if (lower.includes('webm')) ext = '.webm';
    else if (lower.includes('.mov') || lower.includes('quicktime')) ext = '.mov';

    if (videoUrl.startsWith('data:')) {
      const blob = base64DataUrlToBlob(videoUrl);
      if (blob) {
        objectUrlToRevoke = URL.createObjectURL(blob);
        href = objectUrlToRevoke;
        if (blob.type.includes('webm')) ext = '.webm';
      }
    } else if (videoUrl.startsWith('blob:')) {
      href = videoUrl;
    } else {
      return false;
    }
  } else {
    return false;
  }

  if (!href) return false;

  const safeName = baseFilename
    .replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const a = document.createElement('a');
  a.href = href;
  a.download = `${safeName || 'vignette_5s'}${ext}`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();

  window.setTimeout(() => {
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
    if (objectUrlToRevoke) {
      try {
        URL.revokeObjectURL(objectUrlToRevoke);
      } catch {
        // ignore
      }
    }
  }, 15000);

  return true;
}
