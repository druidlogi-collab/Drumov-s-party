export interface FrameCandidate {
  timeSec: number;
  score: number;
  dataUrl: string;
}

const ADMIN_FRAME_IDB_NAME = 'drumov_best_frames_db_v4';
const ADMIN_FRAME_IDB_STORE = 'frames';
const MAX_CONCURRENT_FRAME_EXTRACTORS = 2;

const memoryBestFrameCache = new Map<string, string>();
const inFlightFrameExtractions = new Map<string, Promise<string | null>>();

interface FrameQueueTask {
  run: () => Promise<void>;
}

const extractionQueue: FrameQueueTask[] = [];
let activeExtractors = 0;

function runNextQueuedExtraction(): void {
  while (activeExtractors < MAX_CONCURRENT_FRAME_EXTRACTORS && extractionQueue.length > 0) {
    const task = extractionQueue.shift();
    if (!task) break;
    activeExtractors += 1;
    void task
      .run()
      .catch(() => {})
      .finally(() => {
        activeExtractors = Math.max(0, activeExtractors - 1);
        runNextQueuedExtraction();
      });
  }
}

function enqueueExtraction<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    extractionQueue.push({
      run: async () => {
        try {
          resolve(await fn());
        } catch (err) {
          reject(err);
        }
      },
    });
    runNextQueuedExtraction();
  });
}

function openFrameDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(ADMIN_FRAME_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          if (!req.result.objectStoreNames.contains(ADMIN_FRAME_IDB_STORE)) {
            req.result.createObjectStore(ADMIN_FRAME_IDB_STORE);
          }
        } catch {
          // ignore
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetFrame(key: string): Promise<string | null> {
  const db = await openFrameDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(ADMIN_FRAME_IDB_STORE, 'readonly');
      const store = tx.objectStore(ADMIN_FRAME_IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSetFrame(key: string, dataUrl: string): Promise<void> {
  const db = await openFrameDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(ADMIN_FRAME_IDB_STORE, 'readwrite');
      const store = tx.objectStore(ADMIN_FRAME_IDB_STORE);
      store.put(dataUrl, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Scores a candidate RGBA frame buffer on portrait aesthetic quality:
 * - balanced natural lighting (strongly penalizes black/dark/washed-out frames)
 * - center-weighted edge sharpness (favors crisp eyes/smile over motion blur or solid surfaces)
 * - central color saturation & natural skin balance (penalizes extreme hand-on-lens / cheek close-ups)
 * - gentle penalty only at extreme clip boundaries (<4% or >94%) so early clean smiles compete fairly
 */
export function evaluateStopFrameAestheticScore(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  normalizedPosition = 0.5
): number {
  if (!rgba || width < 8 || height < 8 || rgba.length < width * height * 4) {
    return 0;
  }

  const totalPixels = width * height;
  let lumaSum = 0;
  let centerWeightSum = 0;
  let centerLumaSum = 0;
  let sharpnessSum = 0;
  let saturationSum = 0;
  let warmSkinHits = 0;
  let centerPixelCount = 0;

  const lumaBuf = new Float32Array(totalPixels);

  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    // Portraits usually sit slightly above vertical center
    const dy = (ny - 0.44) / 0.38;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      lumaBuf[idx] = luma;
      lumaSum += luma;

      const nx = (x + 0.5) / width;
      const dx = (nx - 0.5) / 0.34;
      const distSq = dx * dx + dy * dy;
      const isCenter = distSq <= 1.0;

      if (isCenter) {
        centerPixelCount += 1;
        centerLumaSum += luma;
        const maxCh = r > g ? (r > b ? r : b) : g > b ? g : b;
        const minCh = r < g ? (r < b ? r : b) : g < b ? g : b;
        saturationSum += maxCh - minCh;
        if (r > g && r >= b && r - b >= 12 && r - b <= 115 && luma >= 55 && luma <= 225) {
          warmSkinHits += 1;
        }
      }
    }
  }

  for (let y = 0; y < height - 1; y++) {
    const ny = (y + 0.5) / height;
    const dy = (ny - 0.44) / 0.38;
    for (let x = 0; x < width - 1; x++) {
      const idx = y * width + x;
      const gx = Math.abs(lumaBuf[idx] - lumaBuf[idx + 1]);
      const gy = Math.abs(lumaBuf[idx] - lumaBuf[idx + width]);
      const grad = gx + gy;

      const nx = (x + 0.5) / width;
      const dx = (nx - 0.5) / 0.36;
      const weight = dx * dx + dy * dy <= 1.0 ? 2.0 : 0.65;
      sharpnessSum += grad * weight;
      centerWeightSum += weight;
    }
  }

  const avgLuma = lumaSum / totalPixels;
  const centerAvgLuma = centerPixelCount > 0 ? centerLumaSum / centerPixelCount : avgLuma;
  const effectiveLuma = 0.4 * avgLuma + 0.6 * centerAvgLuma;

  // Exposure curve: ideal portrait luminance ~95..185; heavy penalty for near-black or blown-out frames
  let exposureFactor = 1.0;
  if (effectiveLuma < 24) {
    exposureFactor = 0.05;
  } else if (effectiveLuma < 75) {
    exposureFactor = 0.25 + 0.75 * ((effectiveLuma - 24) / 51);
  } else if (effectiveLuma > 238) {
    exposureFactor = 0.12;
  } else if (effectiveLuma > 200) {
    exposureFactor = 1.0 - 0.65 * ((effectiveLuma - 200) / 38);
  }

  const avgSharpness = centerWeightSum > 0 ? sharpnessSum / centerWeightSum : 0;
  const sharpnessScore = Math.min(54, avgSharpness * 1.55);

  const avgSat = centerPixelCount > 0 ? saturationSum / centerPixelCount : 0;
  const vibrancyScore = Math.min(18, avgSat * 0.32);

  const skinRatio = centerPixelCount > 0 ? warmSkinHits / centerPixelCount : 0;
  // Natural portrait frames have balanced skin tones (~12%-60%); hands covering camera push skinRatio > 65%
  const portraitScore =
    skinRatio <= 0.62
      ? Math.min(22, skinRatio * 48)
      : Math.max(4, 22 - (skinRatio - 0.62) * 52);

  const clampedPos = Math.max(0, Math.min(1, normalizedPosition));
  const clipBoundaryFactor = clampedPos >= 0.04 && clampedPos <= 0.94 ? 1.0 : 0.9;

  const rawScore =
    (10 + sharpnessScore + vibrancyScore + portraitScore) *
    exposureFactor *
    clipBoundaryFactor;
  return Math.round(rawScore * 100) / 100;
}

export function selectBestFrameCandidate(
  candidates: readonly FrameCandidate[]
): FrameCandidate | null {
  if (!candidates || candidates.length === 0) return null;
  let best: FrameCandidate | null = null;
  for (const c of candidates) {
    if (!c || !c.dataUrl) continue;
    if (!best || c.score > best.score) {
      best = c;
    }
  }
  return best;
}

const SCORE_CANVAS_SIZE = 64;
let sharedScoreCanvas: HTMLCanvasElement | null = null;

export function scoreVideoElementFrame(
  video: HTMLVideoElement,
  normalizedPosition = 0.5
): number {
  if (
    typeof document === 'undefined' ||
    !video ||
    video.videoWidth <= 0 ||
    video.videoHeight <= 0 ||
    video.readyState < 2
  ) {
    return 0;
  }
  try {
    if (!sharedScoreCanvas) {
      sharedScoreCanvas = document.createElement('canvas');
      sharedScoreCanvas.width = SCORE_CANVAS_SIZE;
      sharedScoreCanvas.height = SCORE_CANVAS_SIZE;
    }
    const ctx = sharedScoreCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 0;
    ctx.drawImage(video, 0, 0, SCORE_CANVAS_SIZE, SCORE_CANVAS_SIZE);
    const imgData = ctx.getImageData(0, 0, SCORE_CANVAS_SIZE, SCORE_CANVAS_SIZE);
    return evaluateStopFrameAestheticScore(
      imgData.data,
      SCORE_CANVAS_SIZE,
      SCORE_CANVAS_SIZE,
      normalizedPosition
    );
  } catch {
    return 0;
  }
}

export function renderVideoElementFrameDataUrl(
  video: HTMLVideoElement,
  mode: 'full-vignette' | 'circle' | 'avatar-square'
): string | null {
  if (
    typeof document === 'undefined' ||
    !video ||
    video.videoWidth <= 0 ||
    video.videoHeight <= 0 ||
    video.readyState < 2
  ) {
    return null;
  }
  try {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const canvas = document.createElement('canvas');

    if (mode === 'full-vignette') {
      const targetW = 360;
      const targetH = Math.max(240, Math.min(540, Math.round((targetW * vh) / vw)));
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(video, 0, 0, vw, vh, 0, 0, targetW, targetH);
      let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      if (dataUrl.length > 75_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.68);
      }
      return dataUrl;
    }

    const size = mode === 'avatar-square' ? 192 : 360;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const sSize = Math.min(vw, vh);
    const sx = Math.max(0, Math.round((vw - sSize) / 2));
    // For tall vertical videos, bias slightly upward so heads/faces stay centered in the circular avatar
    const syRatio = vh > vw * 1.15 ? 0.34 : 0.5;
    const sy = Math.max(0, Math.round((vh - sSize) * syRatio));
    ctx.drawImage(video, sx, sy, sSize, sSize, 0, 0, size, size);
    const quality = mode === 'avatar-square' ? 0.82 : 0.78;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length > 75_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.66);
    }
    return dataUrl;
  } catch {
    return null;
  }
}

async function seekVideoTo(video: HTMLVideoElement, targetTimeSec: number): Promise<void> {
  if (!Number.isFinite(targetTimeSec) || targetTimeSec < 0) return;
  if (Math.abs((video.currentTime || 0) - targetTimeSec) < 0.04 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', finish);
      video.removeEventListener('error', finish);
      window.clearTimeout(timerId);
      resolve();
    };
    const timerId = window.setTimeout(finish, 450);
    video.addEventListener('seeked', finish, { once: true });
    video.addEventListener('error', finish, { once: true });
    try {
      video.currentTime = targetTimeSec;
    } catch {
      finish();
    }
  });
  await new Promise<void>((resolve) => window.setTimeout(resolve, 14));
}

/**
 * Samples candidate frames across a loaded HTMLVideoElement and returns the
 * highest-scoring portrait stop-frame as a JPEG data URL.
 */
export async function extractBestCoverFromVideoElement(
  video: HTMLVideoElement,
  mode: 'full-vignette' | 'circle' | 'avatar-square'
): Promise<string | null> {
  if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }

  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  const candidateFractions = [0.06, 0.22, 0.38, 0.54, 0.70, 0.86];
  const sampleTimes =
    duration >= 0.75
      ? candidateFractions.map((f) =>
          Math.max(0.05, Math.min(duration - 0.06, Math.round(f * duration * 100) / 100))
        )
      : [0.15, 0.65, 1.35];

  let bestScore = -1;
  let bestTimeSec = sampleTimes[0];
  const startedAt = Date.now();

  for (let i = 0; i < sampleTimes.length; i++) {
    if (Date.now() - startedAt > 4500 && bestScore >= 0) break;
    const t = sampleTimes[i];
    await seekVideoTo(video, t);
    if (video.readyState < 2) continue;
    const normPos = duration > 0 ? Math.min(1, t / duration) : candidateFractions[i] ?? 0.5;
    const score = scoreVideoElementFrame(video, normPos);
    if (score > bestScore) {
      bestScore = score;
      bestTimeSec = t;
    }
  }

  if (bestScore >= 0) {
    if (Math.abs((video.currentTime || 0) - bestTimeSec) >= 0.04) {
      await seekVideoTo(video, bestTimeSec);
    }
    const finalDataUrl = renderVideoElementFrameDataUrl(video, mode);
    if (finalDataUrl) {
      return finalDataUrl;
    }
  }

  return renderVideoElementFrameDataUrl(video, mode);
}

export function buildVideoFrameCacheSignature(
  videoSrc?: string,
  updatedAtIso?: string
): string {
  const src = (videoSrc || '').trim();
  const sigPart =
    src.length <= 80
      ? src
      : `${src.length}:${src.slice(0, 32)}:${src.slice(-32)}`;
  return `${updatedAtIso || ''}|${sigPart}`;
}

function dataUrlToTempBlobUrl(dataUrl: string): string | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const base64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : 'video/mp4';
    const binStr = atob(base64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  } catch {
    return null;
  }
}

export function getCachedAdminAvatarStopFrameSync(
  _id: string,
  videoSrc?: string,
  _updatedAtIso?: string
): string | null {
  if (!videoSrc) return null;
  const key = buildVideoFrameCacheSignature(videoSrc);
  return memoryBestFrameCache.get(key) || null;
}

export async function getOrExtractAdminAvatarStopFrame(
  _id: string,
  videoSrc?: string,
  _updatedAtIso?: string,
  fallbackVideoLoader?: () => Promise<string | undefined>
): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  let resolvedSrc = videoSrc?.trim() || undefined;
  if (!resolvedSrc && fallbackVideoLoader) {
    resolvedSrc = await fallbackVideoLoader().catch(() => undefined);
  }
  if (!resolvedSrc) return null;

  const cacheKey = buildVideoFrameCacheSignature(resolvedSrc);
  const memHit = memoryBestFrameCache.get(cacheKey);
  if (memHit) return memHit;

  const existingInFlight = inFlightFrameExtractions.get(cacheKey);
  if (existingInFlight) return existingInFlight;

  const jobPromise = (async () => {
    const idbHit = await idbGetFrame(cacheKey);
    if (idbHit) {
      memoryBestFrameCache.set(cacheKey, idbHit);
      return idbHit;
    }

    const extracted = await enqueueExtraction(async () => {
      const video = document.createElement('video');
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.disablePictureInPicture = true;
      video.preload = 'auto';
      let tempBlobUrl: string | null = null;
      if (resolvedSrc!.startsWith('data:')) {
        tempBlobUrl = dataUrlToTempBlobUrl(resolvedSrc!);
      } else if (!resolvedSrc!.startsWith('blob:')) {
        video.crossOrigin = 'anonymous';
      }
      video.src = tempBlobUrl || resolvedSrc!;

      try {
        await Promise.race([
          new Promise<void>((res, rej) => {
            video.onloadeddata = () => res();
            video.oncanplay = () => res();
            video.onerror = () => rej(new Error('video decode failed'));
          }),
          new Promise<void>((res) => window.setTimeout(res, 4500)),
        ]);

        if (video.videoWidth <= 0 || video.videoHeight <= 0 || video.readyState < 2) {
          return null;
        }
        return await extractBestCoverFromVideoElement(video, 'avatar-square');
      } catch {
        return null;
      } finally {
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {
          // ignore
        }
        if (tempBlobUrl) {
          URL.revokeObjectURL(tempBlobUrl);
        }
      }
    });

    if (extracted) {
      memoryBestFrameCache.set(cacheKey, extracted);
      void idbSetFrame(cacheKey, extracted);
    }
    return extracted;
  })().finally(() => {
    inFlightFrameExtractions.delete(cacheKey);
  });

  inFlightFrameExtractions.set(cacheKey, jobPromise);
  return jobPromise;
}
