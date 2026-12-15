import React, { useRef, useState, useEffect, useCallback, useId } from 'react';
import { PARTY_EMBLEM_SRC, NURSERY_BG_SRC } from './BabyAvatarBuilder';
import {
  formatVignetteSignature,
  formatVignetteBabyTitle,
  formatVignetteDateBadge,
  isSplitGenderVignette,
  shouldRenderReadyMadeFullVignette,
  splitTextWithParensToSecondLine,
  type BabyGender,
  type WishCornerPosition,
} from '../utils/revealLogic';
import { registerRecordedMediaBlob } from '../utils/storageService';
import {
  isStaticBuiltInQuestionnaireId,
  loadLiveVideoChunksFromFirestore,
} from '../lib/firebase';
import { resolvePlayableVideoBlob } from '../utils/videoSourceResolver';
import { getVignetteVideoQualityTiers } from '../utils/characterAnimationMath';
import { downloadSingleVideoFile } from '../utils/videoSmoother';
import {
  clearAndFillOpaqueBackdrop,
  exportCompositeCanvasVideo,
  fixWebmDuration,
  toEvenDimension,
} from '../utils/videoExporter';
import {
  extractBestCoverFromVideoElement,
  renderVideoElementFrameDataUrl,
  scoreVideoElementFrame,
} from '../utils/bestVideoFrame';
import {
  base64DataUrlToBlob,
  computeLiveCountdownSecondsLeft,
  computeRequiredStopAtMs,
  createOptimizedMediaRecorder,
  globalVignettePlaybackCoordinator,
  LIVE_CODEC_FALLBACK_TIMEOUT_MS,
  LIVE_RECORD_BASELINE_BUFFER_MS,
  LIVE_RECORD_TAIL_MARGIN_MS,
  LIVE_RECORD_TIMESLICE_MS,
  TARGET_VIGNETTE_DURATION_MS,
  VIGNETTE_CAMERA_CONSTRAINTS,
} from '../utils/videoOptimization';
import {
  buildCompositeVideoCacheKey,
  buildVignetteFrameSvgInnerContent,
  isPlayableVignetteVideoSrc,
  VIGNETTE_VIEWBOX_W,
  VIGNETTE_VIEWBOX_H,
} from '../utils/vignetteFrameLayout';
import { VignettePerimeterToysSvg } from './VignettePerimeterToysSvg';
import {
  Camera,
  Sparkles,
  X,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Film,
  Upload,
} from 'lucide-react';

/**
 * Module-level cache mapping base64 video data URLs to persistent Object URLs
 * for composite video export helpers.
 */
const VIDEO_DATA_URL_BLOB_CACHE = new Map<string, string>();

/**
 * Fast synchronous in-memory conversion from `data:video/...;base64,...` to a browser `blob:` URL
 * without going through `fetch()` so video export helpers mount with zero network/decode lag.
 */
export function dataUrlToBlobUrl(dataUrl: string): string {
  if (!dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
  const cached = VIDEO_DATA_URL_BLOB_CACHE.get(dataUrl);
  if (cached) return cached;
  try {
    const blob = base64DataUrlToBlob(dataUrl);
    if (!blob) return dataUrl;
    const blobUrl = URL.createObjectURL(blob);
    registerRecordedMediaBlob(blobUrl, blob);
    VIDEO_DATA_URL_BLOB_CACHE.set(dataUrl, blobUrl);
    return blobUrl;
  } catch {
    return dataUrl;
  }
}

/**
 * Converts Base64 `data:video/...` strings to lightweight Blob Object URLs for `<video src>`,
 * transparently recovers missing/broken sources from Firestore `questionnaire_media` chunks,
 * and cleans up generated Object URLs on unmount or source change.
 */
function useOptimizedVideoBlobSrc(
  rawVideoSrc?: string,
  questionnaireId?: string
): {
  resolvedSrc: string | undefined;
  forceFallbackRaw: () => void;
  recoverFromFirestore: () => Promise<boolean>;
} {
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(() => {
    if (!rawVideoSrc) return undefined;
    return rawVideoSrc.startsWith('data:')
      ? undefined
      : appendVignetteAssetCacheBuster(rawVideoSrc) || rawVideoSrc;
  });
  const recoveredBlobUrlRef = useRef<string | null>(null);
  const recoveryAttemptedRef = useRef<boolean>(false);

  const revokeRecoveredBlobUrl = useCallback(() => {
    if (recoveredBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(recoveredBlobUrlRef.current);
      } catch {
        // ignore
      }
      recoveredBlobUrlRef.current = null;
    }
  }, []);

  const applyRecoveredSource = useCallback(
    (recovered: string | undefined): boolean => {
      if (!recovered) return false;
      if (recovered.startsWith('data:')) {
        const blob = base64DataUrlToBlob(recovered);
        if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const objUrl = URL.createObjectURL(blob);
          registerRecordedMediaBlob(objUrl, blob);
          revokeRecoveredBlobUrl();
          recoveredBlobUrlRef.current = objUrl;
          setResolvedSrc(objUrl);
          return true;
        }
        setResolvedSrc(recovered);
        return true;
      }
      const normalized = appendVignetteAssetCacheBuster(recovered) || recovered;
      setResolvedSrc(normalized);
      return true;
    },
    [revokeRecoveredBlobUrl]
  );

  const recoverFromFirestore = useCallback(async (): Promise<boolean> => {
    if (!questionnaireId || isStaticBuiltInQuestionnaireId(questionnaireId)) {
      return false;
    }
    try {
      const recovered = await loadLiveVideoChunksFromFirestore(questionnaireId, true);
      return applyRecoveredSource(recovered);
    } catch {
      return false;
    }
  }, [questionnaireId, applyRecoveredSource]);

  useEffect(() => {
    let cancelled = false;
    recoveryAttemptedRef.current = false;
    revokeRecoveredBlobUrl();

    if (!rawVideoSrc) {
      setResolvedSrc(undefined);
      if (questionnaireId && !isStaticBuiltInQuestionnaireId(questionnaireId)) {
        void loadLiveVideoChunksFromFirestore(questionnaireId, false)
          .then((recovered) => {
            if (!cancelled && recovered) {
              applyRecoveredSource(recovered);
            }
          })
          .catch(() => {});
      }
      return () => {
        cancelled = true;
        revokeRecoveredBlobUrl();
      };
    }

    if (!rawVideoSrc.startsWith('data:')) {
      const normalized = appendVignetteAssetCacheBuster(rawVideoSrc) || rawVideoSrc;
      setResolvedSrc((prev) => (prev === normalized ? prev : normalized));
      return () => {
        cancelled = true;
        revokeRecoveredBlobUrl();
      };
    }

    const blob = base64DataUrlToBlob(rawVideoSrc);
    if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setResolvedSrc(rawVideoSrc);
      return () => {
        cancelled = true;
        revokeRecoveredBlobUrl();
      };
    }

    const objectUrl = URL.createObjectURL(blob);
    registerRecordedMediaBlob(objectUrl, blob);
    setResolvedSrc(objectUrl);

    return () => {
      cancelled = true;
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
      revokeRecoveredBlobUrl();
    };
  }, [rawVideoSrc, questionnaireId, applyRecoveredSource, revokeRecoveredBlobUrl]);

  const forceFallbackRaw = useCallback(() => {
    if (rawVideoSrc) {
      setResolvedSrc(rawVideoSrc);
    }
  }, [rawVideoSrc]);

  const recoverOnceOnError = useCallback(async (): Promise<boolean> => {
    if (recoveryAttemptedRef.current) return false;
    recoveryAttemptedRef.current = true;
    return await recoverFromFirestore();
  }, [recoverFromFirestore]);

  return { resolvedSrc, forceFallbackRaw, recoverFromFirestore: recoverOnceOnError };
}

function appendVignetteAssetCacheBuster(url?: string): string | undefined {
  if (!url) return url;
  if (url.startsWith('/assets/vignettes/') && !url.includes('?')) {
    return `${url}?v=bg8`;
  }
  return url;
}

/**
 * Generates a square portrait illustration when a device has no physical webcam
 * or before a custom Live is recorded. Uses "ВАШ LIVE" as requested.
 */
export function createSampleGuestPortraitDataUrl(
  guestName: string,
  babyName: string,
  gender: BabyGender,
  splitGenders?: [BabyGender, BabyGender]
): string {
  const isSplit = isSplitGenderVignette(splitGenders);
  const leftIsBoy = isSplit && splitGenders ? splitGenders[0] === 'boy' : gender === 'boy';
  const isBoy = gender === 'boy';
  const skyTop = isBoy ? '#CEE9FF' : '#FFDAE9';
  const skyMid = isBoy ? '#EAF6FF' : '#FFF0F7';
  const skyBot = isBoy ? '#F8FCFF' : '#FFFBFD';
  const accentMain = isBoy ? '#55A3DC' : '#DF74A0';
  const accentSoft = isBoy ? '#90CAF9' : '#F6ADC9';
  void guestName;
  void babyName;

  const svg = isSplit
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="1800" height="1800">
    <defs>
      <linearGradient id="portraitGlow" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${leftIsBoy ? '#CEE9FF' : '#FFDAE9'}"/>
        <stop offset="50%" stop-color="#FFFFFF"/>
        <stop offset="100%" stop-color="${leftIsBoy ? '#FFDAE9' : '#CEE9FF'}"/>
      </linearGradient>
      <linearGradient id="heartGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${leftIsBoy ? '#63ACE3' : '#E580AA'}"/>
        <stop offset="50%" stop-color="#B08AC4"/>
        <stop offset="100%" stop-color="${leftIsBoy ? '#E580AA' : '#63ACE3'}"/>
      </linearGradient>
      <linearGradient id="splitDashGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${leftIsBoy ? '#6AB5E8' : '#EA84AE'}"/>
        <stop offset="50%" stop-color="#B68AC8"/>
        <stop offset="100%" stop-color="${leftIsBoy ? '#EA84AE' : '#6AB5E8'}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="600" fill="url(#portraitGlow)"/>
    <circle cx="300" cy="300" r="248" fill="none" stroke="url(#splitDashGrad)" stroke-width="5.5" stroke-dasharray="14 10"/>
    <circle cx="300" cy="300" r="198" fill="#FFFFFF" fill-opacity="0.82"/>
    <path d="M90 175 H210 A28 28 0 0 0 215 122 A40 40 0 0 0 135 108 A32 32 0 0 0 82 138 A24 24 0 0 0 90 175 Z" fill="#FFFFFF" fill-opacity="0.94"/>
    <path d="M390 185 H510 A28 28 0 0 0 515 132 A40 40 0 0 0 435 118 A32 32 0 0 0 382 148 A24 24 0 0 0 390 185 Z" fill="#FFFFFF" fill-opacity="0.94"/>
    <path d="M145 110 Q145 126 161 126 Q145 126 145 142 Q145 126 129 126 Q145 126 145 110 Z" fill="#F9CF6B"/>
    <path d="M465 112 Q465 128 481 128 Q465 128 465 144 Q465 128 449 128 Q465 128 465 112 Z" fill="#F9CF6B"/>
    <path d="M300 435 C300 435 162 338 162 240 C162 182 210 150 253 175 C280 190 300 218 300 218 C300 218 320 190 347 175 C390 150 438 182 438 240 C438 338 300 435 300 435 Z" fill="url(#heartGrad)" stroke="#FFFFFF" stroke-width="10"/>
    <g transform="translate(248, 236) rotate(-14)" fill="#FFFFFF">
      <ellipse cx="22" cy="46" rx="15" ry="23"/>
      <circle cx="6" cy="16" r="5.5"/>
      <circle cx="16" cy="11" r="5"/>
      <circle cx="26" cy="12" r="4.8"/>
      <circle cx="35" cy="17" r="4.2"/>
    </g>
    <g transform="translate(306, 230) rotate(14)" fill="#FFFFFF">
      <ellipse cx="22" cy="46" rx="15" ry="23"/>
      <circle cx="9" cy="17" r="4.2"/>
      <circle cx="18" cy="12" r="4.8"/>
      <circle cx="28" cy="11" r="5"/>
      <circle cx="38" cy="16" r="5.5"/>
    </g>
  </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="1800" height="1800">
    <defs>
      <radialGradient id="portraitGlow" cx="50%" cy="45%" r="60%">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="58%" stop-color="${skyMid}"/>
        <stop offset="100%" stop-color="${skyTop}"/>
      </radialGradient>
      <linearGradient id="heartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${accentSoft}"/>
        <stop offset="100%" stop-color="${accentMain}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="600" fill="url(#portraitGlow)"/>
    <circle cx="300" cy="300" r="248" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-dasharray="14 10"/>
    <circle cx="300" cy="300" r="198" fill="${skyBot}" fill-opacity="0.86"/>
    <path d="M90 175 H210 A28 28 0 0 0 215 122 A40 40 0 0 0 135 108 A32 32 0 0 0 82 138 A24 24 0 0 0 90 175 Z" fill="#FFFFFF" fill-opacity="0.92"/>
    <path d="M390 185 H510 A28 28 0 0 0 515 132 A40 40 0 0 0 435 118 A32 32 0 0 0 382 148 A24 24 0 0 0 390 185 Z" fill="#FFFFFF" fill-opacity="0.92"/>
    <path d="M145 110 Q145 126 161 126 Q145 126 145 142 Q145 126 129 126 Q145 126 145 110 Z" fill="#F9CF6B"/>
    <path d="M465 112 Q465 128 481 128 Q465 128 465 144 Q465 128 449 128 Q465 128 465 112 Z" fill="#F9CF6B"/>
    <path d="M300 435 C300 435 162 338 162 240 C162 182 210 150 253 175 C280 190 300 218 300 218 C300 218 320 190 347 175 C390 150 438 182 438 240 C438 338 300 435 300 435 Z" fill="url(#heartGrad)" stroke="#FFFFFF" stroke-width="10"/>
    <g transform="translate(248, 236) rotate(-14)" fill="#FFFFFF">
      <ellipse cx="22" cy="46" rx="15" ry="23"/>
      <circle cx="6" cy="16" r="5.5"/>
      <circle cx="16" cy="11" r="5"/>
      <circle cx="26" cy="12" r="4.8"/>
      <circle cx="35" cy="17" r="4.2"/>
    </g>
    <g transform="translate(306, 230) rotate(14)" fill="#FFFFFF">
      <ellipse cx="22" cy="46" rx="15" ry="23"/>
      <circle cx="9" cy="17" r="4.2"/>
      <circle cx="18" cy="12" r="4.8"/>
      <circle cx="28" cy="11" r="5"/>
      <circle cx="38" cy="16" r="5.5"/>
    </g>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const TOYS_SVG_DATA_URL_CACHE = new Map<string, string>();
const STATIC_ASSET_IMG_CACHE = new Map<string, Promise<HTMLImageElement | null>>();

function getToysBackdropSvgDataUrl(leftIsBoy: boolean, rightIsBoy = leftIsBoy): string {
  const key = `${leftIsBoy ? 1 : 0}_${rightIsBoy ? 1 : 0}`;
  const existing = TOYS_SVG_DATA_URL_CACHE.get(key);
  if (existing) return existing;
  const innerContent = buildVignetteFrameSvgInnerContent(leftIsBoy, rightIsBoy);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIGNETTE_VIEWBOX_W} ${VIGNETTE_VIEWBOX_H}" width="2880" height="2160">${innerContent}</svg>`;
  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  TOYS_SVG_DATA_URL_CACHE.set(key, url);
  return url;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(() => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function loadCachedStaticAssetImage(src: string): Promise<HTMLImageElement | null> {
  const cached = STATIC_ASSET_IMG_CACHE.get(src);
  if (cached) return cached;
  const pending = loadImageElement(src).then((img) => {
    if (!img) {
      STATIC_ASSET_IMG_CACHE.delete(src);
    }
    return img;
  });
  STATIC_ASSET_IMG_CACHE.set(src, pending);
  return pending;
}

/**
 * Pre-decodes the shared nursery background, party emblem, and SVG backdrop themes during idle time
 * so composite vignette PNG/MP4 exports start instantaneously.
 */
export function warmVignetteExportAssets(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  void loadCachedStaticAssetImage(NURSERY_BG_SRC);
  void loadCachedStaticAssetImage(PARTY_EMBLEM_SRC);
  void loadCachedStaticAssetImage(getToysBackdropSvgDataUrl(true, true));
  void loadCachedStaticAssetImage(getToysBackdropSvgDataUrl(false, false));
}

/**
 * Draws the subtle radial edge-feather vignette filter inside the circular video frame
 * so the camera feed blends organically into the pastel medallion rim without a harsh edge.
 */
function drawCircularVideoSoftEdgeFilter(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  leftIsBoy: boolean,
  rightIsBoy: boolean
) {
  const edgeGrad = ctx.createRadialGradient(
    centerX,
    centerY,
    radius * 0.68,
    centerX,
    centerY,
    radius
  );
  const tintRgba =
    leftIsBoy === rightIsBoy
      ? leftIsBoy
        ? 'rgba(199, 232, 255, 0.38)'
        : 'rgba(255, 198, 224, 0.38)'
      : 'rgba(232, 220, 248, 0.38)';
  edgeGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  edgeGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.10)');
  edgeGrad.addColorStop(0.84, tintRgba);
  edgeGrad.addColorStop(1, 'rgba(255, 255, 255, 0.62)');
  ctx.fillStyle = edgeGrad;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draws the exact vector MiniBabyCollageAccents divider (baby footprints, golden star, heart, dot)
 * inside the wish card so the downloaded vignette matches the DOM SVG 1:1.
 */
function drawMiniBabyCollageAccentsCanvas(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  isBoy: boolean,
  isSplit = false
) {
  const primaryHex = isSplit ? '#3B97E3' : isBoy ? '#3B97E3' : '#E0578B';
  const secondaryHex = isSplit ? '#64B5F6' : isBoy ? '#64B5F6' : '#F48FB1';
  const heartHex = '#E0578B';
  const dotHex = isSplit ? '#F48FB1' : secondaryHex;

  ctx.save();
  // Translate so the 68x22 SVG viewBox is centered at (centerX, centerY) with scale 0.65 (width ~44px)
  const s = 0.65;
  ctx.translate(centerX - (68 * s) / 2, centerY - (16 * s) / 2);
  ctx.scale(s, s);

  // Left footprint
  ctx.save();
  ctx.translate(4, 2);
  ctx.rotate((-15 * Math.PI) / 180);
  ctx.fillStyle = primaryHex;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.ellipse(5, 9.5, 3.1, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [tx, ty, tr] of [
    [1.6, 3.4, 1.15],
    [3.8, 2.5, 1.05],
    [5.8, 2.8, 1.0],
    [7.6, 3.7, 0.9],
  ]) {
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Right footprint
  ctx.save();
  ctx.translate(16, 1);
  ctx.rotate((14 * Math.PI) / 180);
  ctx.fillStyle = secondaryHex;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.ellipse(5, 9.5, 3.1, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [tx, ty, tr] of [
    [2.4, 3.7, 0.9],
    [4.2, 2.8, 1.0],
    [6.2, 2.5, 1.05],
    [8.4, 3.4, 1.15],
  ]) {
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Golden 4-point star
  ctx.save();
  ctx.fillStyle = '#F5C05B';
  ctx.beginPath();
  ctx.moveTo(36, 3);
  ctx.quadraticCurveTo(36, 8, 41, 8);
  ctx.quadraticCurveTo(36, 8, 36, 13);
  ctx.quadraticCurveTo(36, 8, 31, 8);
  ctx.quadraticCurveTo(36, 8, 36, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Small pink heart
  ctx.save();
  ctx.fillStyle = heartHex;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.moveTo(50, 13);
  ctx.bezierCurveTo(50, 13, 46, 10.6, 46, 8);
  ctx.bezierCurveTo(46, 6, 48.4, 4.8, 50, 6.4);
  ctx.bezierCurveTo(51.6, 4.8, 54, 6, 54, 8);
  ctx.bezierCurveTo(54, 10.6, 50, 13, 50, 13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Small dot
  ctx.save();
  ctx.fillStyle = dotHex;
  ctx.globalAlpha = 0.82;
  ctx.beginPath();
  ctx.arc(61, 7.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

interface ExactVignetteLayoutMetrics {
  LOGICAL_W: number;
  LOGICAL_H: number;
  stagePad: number;
  stageW: number;
  stageH: number;
  toysStageX: number;
  toysStageY: number;
  toysStageW: number;
  toysStageH: number;
  centerX: number;
  centerY: number;
  radius: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  lines: string[];
  lineH: number;
  sigParts: { mainText: string; parensText?: string };
  sigH: number;
}

/**
 * Computes the exact 1:1 dynamic layout metrics of the on-screen website vignette (`PhotoWithCornerWish`)
 * so that the downloaded vignette has the exact same format and proportions as on the website
 * with zero vertical or horizontal stretching.
 */
let cachedMeasureCtx: CanvasRenderingContext2D | null = null;

function getSharedMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!cachedMeasureCtx) {
    cachedMeasureCtx = document.createElement('canvas').getContext('2d');
  }
  if (cachedMeasureCtx) {
    cachedMeasureCtx.font =
      '700 16.5px "Caveat", "Marck Script", "Cormorant Infant", Georgia, serif';
  }
  return cachedMeasureCtx;
}

function measureExactVignetteLayout(params: {
  familyWish: string;
  parentName: string;
  relation?: string;
  wishCorner?: WishCornerPosition;
}): ExactVignetteLayoutMetrics {
  const { familyWish, parentName, relation, wishCorner = 'bottom-right' } = params;
  const LOGICAL_W = 360;
  const stagePad = 16;
  const stageW = LOGICAL_W - stagePad * 2; // 328
  const cardX = stagePad + 11; // 27
  const cardW = stageW - 22; // 306
  const maxTextW = cardW - 32; // 274

  const wishText = `«${
    familyWish.trim() ||
    'Пусть этот мир окружит тебя безграничной любовью и самой счастливой судьбой!'
  }»`;

  const measureCtx = getSharedMeasureContext();

  const words = wishText.split(' ');
  const lines: string[] = [];
  let currentLine = '';
  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const testWidth = measureCtx ? measureCtx.measureText(testLine).width : testLine.length * 8.2;
    if (testWidth > maxTextW && currentLine !== '') {
      lines.push(currentLine);
      currentLine = word;
      if (lines.length >= 8) break;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine && lines.length < 8) {
    lines.push(currentLine);
  }
  if (lines.length === 0) {
    lines.push(wishText);
  }

  const sigText = `С любовью, ${formatVignetteSignature(parentName, relation)}`;
  const sigParts = splitTextWithParensToSecondLine(sigText);
  const sigH = sigParts.parensText ? 34 : 25;
  const lineH = 19.5;
  const totalTextH = lines.length * lineH;

  // Compact website-matched wish card height (auto-wraps the wish lines & signature pill tightly like the DOM card)
  const cardH = Math.round(36 + totalTextH + 14 + sigH + 11);

  const toysStageW = stageW - 16; // 312
  const toysStageH = 234; // 312 * (270/360) = 234 (exact 4:3 aspect ratio matching yesterday's vignette)
  const toysStageX = stagePad + 8;

  // Top header row (10px offset + 22px pill + 4px gap = 36px) + toysStageH (234px) + 8px gap + cardH + 10px bottom pad
  const stageH = 36 + toysStageH + 8 + cardH + 10;
  // Ensure LOGICAL_H is an even integer so 2x/3x/4x scaled video heights are always even-numbered for H.264/MP4 encoders
  const rawLogicalH = stageH + stagePad * 2;
  const LOGICAL_H = rawLogicalH % 2 === 0 ? rawLogicalH : rawLogicalH + 1;

  const toysStageY = wishCorner === 'top-right' ? stagePad + 44 + cardH + 8 : stagePad + 36;
  const cardY = wishCorner === 'top-right' ? stagePad + 44 : toysStageY + toysStageH + 8;
  const centerX = LOGICAL_W / 2;
  const centerY = toysStageY + toysStageH / 2;
  const radius = 104;

  return {
    LOGICAL_W,
    LOGICAL_H,
    stagePad,
    stageW,
    stageH: LOGICAL_H - stagePad * 2,
    toysStageX,
    toysStageY,
    toysStageW,
    toysStageH,
    centerX,
    centerY,
    radius,
    cardX,
    cardY,
    cardW,
    cardH,
    lines,
    lineH,
    sigParts,
    sigH,
  };
}

/**
 * Draws a source media element (video or image) into a circular medallion using
 * true center-square source cropping (`sx, sy, sSize, sSize`) so non-square webcam streams
 * (16:9, 4:3, portrait or landscape) are NEVER stretched.
 */
function drawCenterCroppedSquareMedia(
  ctx: CanvasRenderingContext2D,
  mediaSource: CanvasImageSource,
  mediaWidth: number,
  mediaHeight: number,
  centerX: number,
  centerY: number,
  radius: number,
  zoomFactor = 1
): void {
  const mw = Math.max(1, mediaWidth);
  const mh = Math.max(1, mediaHeight);
  const dSize = radius * 2;
  if (mh > mw * 1.18 && mw >= 300) {
    const logicalScale = mw / 360;
    const sSize = (192 * logicalScale) / Math.max(1, zoomFactor);
    const sx = 180 * logicalScale - sSize / 2;
    const sy = 169 * logicalScale - sSize / 2;
    ctx.drawImage(
      mediaSource,
      sx,
      sy,
      sSize,
      sSize,
      centerX - radius,
      centerY - radius,
      dSize,
      dSize
    );
    return;
  }
  const baseSquare = Math.min(mw, mh);
  const sSize = baseSquare / Math.max(1, zoomFactor);
  const sx = (mw - sSize) / 2;
  const sy = (mh - sSize) / 2;
  ctx.drawImage(
    mediaSource,
    sx,
    sy,
    sSize,
    sSize,
    centerX - radius,
    centerY - radius,
    dSize,
    dSize
  );
}

/**
 * Draws the exact 1:1 replica of the on-screen PhotoWithCornerWish card onto a 2D canvas
 * using uniform proportional scaling (`scaleX === scaleY`) and the exact dynamic website card height
 * so both downloaded PNGs and downloaded Live videos match the on-screen vignette without any stretching.
 */
async function drawExactVignetteFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  params: {
    mediaSource: CanvasImageSource;
    mediaWidth: number;
    mediaHeight: number;
    bgImg: HTMLImageElement | null;
    emblemImg: HTMLImageElement | null;
    toysSvgImg: HTMLImageElement | null;
    parentName: string;
    relation?: string;
    gender: BabyGender;
    splitGenders?: [BabyGender, BabyGender];
    familyWish: string;
    wishCorner?: WishCornerPosition;
    hasRecordedLive?: boolean;
    createdAtIso?: string;
    layout?: ExactVignetteLayoutMetrics;
  }
) {
  const {
    mediaSource,
    mediaWidth,
    mediaHeight,
    bgImg,
    emblemImg,
    toysSvgImg,
    parentName,
    relation,
    gender,
    splitGenders,
    familyWish,
    wishCorner = 'bottom-right',
    hasRecordedLive = false,
    createdAtIso,
  } = params;

  const layout =
    params.layout ||
    measureExactVignetteLayout({
      familyWish,
      parentName,
      relation,
      wishCorner,
    });

  const isSplit = isSplitGenderVignette(splitGenders);
  const leftIsBoy = isSplit ? splitGenders[0] === 'boy' : gender === 'boy';
  const rightIsBoy = isSplit ? splitGenders[1] === 'boy' : gender === 'boy';
  const isBoy = leftIsBoy;
  const cloudStroke = isSplit ? '#948BD8' : leftIsBoy ? '#6AB5E8' : '#EA84AE';

  const {
    LOGICAL_W,
    LOGICAL_H,
    stagePad,
    stageW,
    stageH,
    toysStageX,
    toysStageY,
    toysStageW,
    toysStageH,
    centerX,
    centerY,
    radius,
    cardX,
    cardY,
    cardW,
    cardH,
    lines,
    lineH,
    sigParts,
    sigH,
  } = layout;

  // Strict uniform scaling (scaleX === scaleY) so nothing is ever stretched.
  // Rule 2: Always clear & fill opaque white backdrop before drawing rounded corners so no black triangles appear.
  const uniformScale = W / LOGICAL_W;

  ctx.save();
  clearAndFillOpaqueBackdrop(ctx, W, H, '#FFFFFF');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(uniformScale, uniformScale);

  const lW = LOGICAL_W;
  const lH = LOGICAL_H;

  // 1. Outer rounded card shell (rx=25) — soft pastel tones matching website
  ctx.save();
  if (isSplit) {
    const shellGrad = ctx.createLinearGradient(0, 0, lW, 0);
    const leftShell = leftIsBoy ? '#E3F4FF' : '#FFE8F3';
    const rightShell = rightIsBoy ? '#E3F4FF' : '#FFE8F3';
    shellGrad.addColorStop(0, leftShell);
    shellGrad.addColorStop(0.5, '#F5EFFB');
    shellGrad.addColorStop(1, rightShell);
    ctx.fillStyle = shellGrad;
  } else {
    ctx.fillStyle = isBoy ? '#E3F4FF' : '#FFE8F3';
  }
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, lW - 3, lH - 3, 25);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 2. Inner Stitched Frame (p-2.5 = 10px inset) — soft pastel tones
  const inPad = 10;
  ctx.save();
  if (isSplit) {
    const stitchGrad = ctx.createLinearGradient(inPad, 0, lW - inPad, 0);
    const leftStitch = leftIsBoy ? '#CEE9FF' : '#FFD8EA';
    const rightStitch = rightIsBoy ? '#CEE9FF' : '#FFD8EA';
    stitchGrad.addColorStop(0, leftStitch);
    stitchGrad.addColorStop(0.5, '#F2EAFA');
    stitchGrad.addColorStop(1, rightStitch);
    ctx.fillStyle = stitchGrad;
    const stitchStrokeGrad = ctx.createLinearGradient(inPad, 0, lW - inPad, 0);
    stitchStrokeGrad.addColorStop(0, leftIsBoy ? '#6AB5E8' : '#EA84AE');
    stitchStrokeGrad.addColorStop(0.5, '#B085C4');
    stitchStrokeGrad.addColorStop(1, rightIsBoy ? '#6AB5E8' : '#EA84AE');
    ctx.strokeStyle = stitchStrokeGrad;
  } else {
    const stitchGrad = ctx.createLinearGradient(0, inPad, 0, lH - inPad);
    if (isBoy) {
      stitchGrad.addColorStop(0, '#CEE9FF');
      stitchGrad.addColorStop(1, '#ECF7FF');
    } else {
      stitchGrad.addColorStop(0, '#FFD8EA');
      stitchGrad.addColorStop(1, '#FFF1F7');
    }
    ctx.fillStyle = stitchGrad;
    ctx.strokeStyle = cloudStroke;
  }
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 3.5]);
  ctx.beginPath();
  ctx.roundRect(inPad, inPad, lW - inPad * 2, lH - inPad * 2, 21);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 3. Inner Wallpaper Stage (p-1.5 = +6px inset -> stagePad = 16)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(stagePad, stagePad, stageW, stageH, 17);
  ctx.clip();

  if (bgImg) {
    const imgW = Math.max(1, bgImg.width);
    const imgH = Math.max(1, bgImg.height);
    const coverScale = Math.max(stageW / imgW, stageH / imgH);
    const drawW = imgW * coverScale;
    const drawH = imgH * coverScale;
    const drawX = stagePad + (stageW - drawW) * 0.5;
    const drawY = stagePad + (stageH - drawH) * 0.5;
    ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
  }

  if (isSplit) {
    const splitOverlayGrad = ctx.createLinearGradient(stagePad, 0, stagePad + stageW, 0);
    const leftTint = leftIsBoy ? 'rgba(202, 234, 255, 0.91)' : 'rgba(255, 212, 234, 0.91)';
    const leftMid = leftIsBoy ? 'rgba(222, 242, 255, 0.92)' : 'rgba(255, 228, 242, 0.92)';
    const rightMid = rightIsBoy ? 'rgba(222, 242, 255, 0.92)' : 'rgba(255, 228, 242, 0.92)';
    const rightTint = rightIsBoy ? 'rgba(202, 234, 255, 0.91)' : 'rgba(255, 212, 234, 0.91)';
    splitOverlayGrad.addColorStop(0, leftTint);
    splitOverlayGrad.addColorStop(0.42, leftMid);
    splitOverlayGrad.addColorStop(0.58, rightMid);
    splitOverlayGrad.addColorStop(1, rightTint);
    ctx.fillStyle = splitOverlayGrad;
    ctx.fillRect(stagePad, stagePad, stageW, stageH);
  } else {
    const overlayGrad = ctx.createLinearGradient(0, stagePad, 0, stagePad + stageH);
    if (isBoy) {
      overlayGrad.addColorStop(0, 'rgba(202, 234, 255, 0.90)');
      overlayGrad.addColorStop(0.6, 'rgba(226, 244, 255, 0.93)');
      overlayGrad.addColorStop(1, 'rgba(242, 250, 255, 0.96)');
    } else {
      overlayGrad.addColorStop(0, 'rgba(255, 212, 234, 0.90)');
      overlayGrad.addColorStop(0.6, 'rgba(255, 230, 243, 0.93)');
      overlayGrad.addColorStop(1, 'rgba(255, 244, 250, 0.96)');
    }
    ctx.fillStyle = overlayGrad;
    ctx.fillRect(stagePad, stagePad, stageW, stageH);
  }

  // 4. Row 1: Top Header Pill ("Drumov’s party") on left + Authentic Handwritten Date Badge on right
  const pillX = stagePad + 11;
  const pillY = stagePad + 10;
  const pillW = 108;
  const pillH = 22;
  ctx.save();
  ctx.fillStyle = leftIsBoy ? 'rgba(214, 239, 255, 0.96)' : 'rgba(255, 228, 241, 0.96)';
  ctx.strokeStyle = leftIsBoy ? '#7CC6F2' : '#F497B6';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 11);
  ctx.fill();
  ctx.stroke();

  if (emblemImg) {
    ctx.drawImage(emblemImg, pillX + 7, pillY + 3, 16, 16);
  }
  ctx.fillStyle = leftIsBoy ? '#266594' : '#AD426D';
  ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Drumov’s party', pillX + 26, pillY + pillH / 2 + 0.5);
  ctx.restore();

  // Top-Right Recording Date Badge
  const dateText = formatVignetteDateBadge(createdAtIso);
  ctx.save();
  ctx.font = '700 13.5px "Caveat", "Marck Script", "Cormorant Infant", Georgia, serif';
  const dateW = Math.max(68, ctx.measureText(dateText).width + 20);
  const dateH = 22;
  const dateX = stagePad + stageW - 11 - dateW;
  const dateY = pillY;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = rightIsBoy ? '#7CC6F2' : '#F497B6';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(dateX, dateY, dateW, dateH, 11);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rightIsBoy ? '#266594' : '#AD426D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dateText, dateX + dateW / 2, dateY + dateH / 2 + 0.5);
  ctx.restore();

  // 5. Draw the exact 6 clouds + 22 toys SVG backdrop (exact 4:3 aspect ratio = zero distortion)
  if (toysSvgImg) {
    ctx.drawImage(toysSvgImg, toysStageX, toysStageY, toysStageW, toysStageH);
  }

  // 6. Center Circular Medallion — dashed border begins directly at radius + 3.5 with no outer halo
  ctx.save();
  if (isSplit) {
    const innerFillGrad = ctx.createLinearGradient(
      centerX - radius - 4,
      centerY,
      centerX + radius + 4,
      centerY
    );
    innerFillGrad.addColorStop(0, leftIsBoy ? '#DBF0FF' : '#FFDFEE');
    innerFillGrad.addColorStop(0.5, '#F6F1FC');
    innerFillGrad.addColorStop(1, rightIsBoy ? '#DBF0FF' : '#FFDFEE');
    ctx.fillStyle = innerFillGrad;

    const dashGrad = ctx.createLinearGradient(
      centerX - radius - 4,
      centerY,
      centerX + radius + 4,
      centerY
    );
    dashGrad.addColorStop(0, leftIsBoy ? '#6AB5E8' : '#EA84AE');
    dashGrad.addColorStop(0.5, '#B085C4');
    dashGrad.addColorStop(1, rightIsBoy ? '#6AB5E8' : '#EA84AE');
    ctx.strokeStyle = dashGrad;
  } else {
    ctx.fillStyle = isBoy ? '#DBF0FF' : '#FFDFEE';
    ctx.strokeStyle = isBoy ? '#6AB5E8' : '#EA84AE';
  }
  ctx.lineWidth = 2.0;
  ctx.setLineDash([5, 3.5]);
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius + 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // Clipped Circular Photo / Video Frame using true center-square source crop (NEVER stretched)
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.save();
  if ('filter' in ctx) {
    ctx.filter = 'contrast(1.04) saturate(1.06) brightness(1.015)';
  }
  drawCenterCroppedSquareMedia(
    ctx,
    mediaSource,
    mediaWidth,
    mediaHeight,
    centerX,
    centerY,
    radius
  );
  ctx.restore();

  // Subtle edge filter so video blends naturally into the medallion
  drawCircularVideoSoftEdgeFilter(ctx, centerX, centerY, radius, leftIsBoy, rightIsBoy);
  ctx.restore();

  // Crisp pastel "Ваш Live" Badge with vector sparkle placed strictly INSIDE the circular vignette frame
  if (!hasRecordedLive) {
    const botBadgeW = 72;
    const botBadgeH = 18;
    const botBadgeX = centerX - botBadgeW / 2;
    const botBadgeY = centerY + radius - 24;
    ctx.fillStyle = isBoy ? 'rgba(92, 162, 219, 0.92)' : 'rgba(229, 134, 173, 0.92)';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(botBadgeX, botBadgeY, botBadgeW, botBadgeH, 9);
    ctx.fill();
    ctx.stroke();

    // Soft buttercream-gold 4-point vector sparkle icon matching nursery light
    const spX = centerX - 24;
    const spY = botBadgeY + botBadgeH / 2;
    ctx.fillStyle = '#FFF3C4';
    ctx.beginPath();
    ctx.moveTo(spX, spY - 4.2);
    ctx.lineTo(spX + 1.3, spY - 1.3);
    ctx.lineTo(spX + 4.2, spY);
    ctx.lineTo(spX + 1.3, spY + 1.3);
    ctx.lineTo(spX, spY + 4.2);
    ctx.lineTo(spX - 1.3, spY + 1.3);
    ctx.lineTo(spX - 4.2, spY);
    ctx.lineTo(spX - 1.3, spY - 1.3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Ваш Live', centerX + 5, botBadgeY + botBadgeH / 2 + 0.5);
  }
  ctx.restore();

  // 7. Draw Exact Royal Keepsake Wish Card (1:1 dynamic height & proportions with website DOM `corner-wish-overlay`)
  ctx.save();
  ctx.shadowColor = 'rgba(63, 57, 71, 0.10)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  if (isSplit) {
    const cardGrad = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
    cardGrad.addColorStop(0, leftIsBoy ? 'rgba(241, 250, 255, 0.98)' : 'rgba(255, 242, 248, 0.98)');
    cardGrad.addColorStop(0.5, 'rgba(255, 252, 254, 0.98)');
    cardGrad.addColorStop(1, rightIsBoy ? 'rgba(241, 250, 255, 0.98)' : 'rgba(255, 242, 248, 0.98)');
    ctx.fillStyle = cardGrad;
  } else {
    ctx.fillStyle = isBoy ? 'rgba(243, 250, 255, 0.98)' : 'rgba(255, 245, 250, 0.98)';
  }
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = 'transparent';

  // Inner dashed parchment border
  if (isSplit) {
    const wishDashGrad = ctx.createLinearGradient(cardX + 5, 0, cardX + cardW - 5, 0);
    wishDashGrad.addColorStop(0, leftIsBoy ? '#6AB5E8' : '#EA84AE');
    wishDashGrad.addColorStop(0.5, '#B085C4');
    wishDashGrad.addColorStop(1, rightIsBoy ? '#6AB5E8' : '#EA84AE');
    ctx.strokeStyle = wishDashGrad;
  } else {
    ctx.strokeStyle = isBoy ? 'rgba(106, 181, 232, 0.85)' : 'rgba(234, 132, 174, 0.85)';
  }
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 3.5]);
  ctx.beginPath();
  ctx.roundRect(cardX + 5, cardY + 5, cardW - 10, cardH - 10, 16);
  ctx.stroke();
  ctx.setLineDash([]);

  // Floating Top Royal Ribbon Crest on Wish Card — soft pastel gradient
  const babyTitle = formatVignetteBabyTitle(gender, splitGenders, true);
  ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
  const crestW = Math.min(cardW - 24, Math.max(146, ctx.measureText(babyTitle).width + 28));
  const crestH = 23;
  const crestX = centerX - crestW / 2;
  const crestY = cardY - 10;
  if (isSplit) {
    const crestGrad = ctx.createLinearGradient(crestX, 0, crestX + crestW, 0);
    crestGrad.addColorStop(0, leftIsBoy ? '#4B97D6' : '#DF6695');
    crestGrad.addColorStop(0.5, '#A77BB9');
    crestGrad.addColorStop(1, rightIsBoy ? '#4B97D6' : '#DF6695');
    ctx.fillStyle = crestGrad;
  } else {
    const crestGrad = ctx.createLinearGradient(crestX, 0, crestX + crestW, 0);
    crestGrad.addColorStop(0, isBoy ? '#4B97D6' : '#DF6695');
    crestGrad.addColorStop(0.5, isBoy ? '#6EB3EC' : '#F088B0');
    crestGrad.addColorStop(1, isBoy ? '#4B97D6' : '#DF6695');
    ctx.fillStyle = crestGrad;
  }
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(crestX, crestY, crestW, crestH, 11.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(babyTitle, centerX, crestY + crestH / 2 + 0.5);

  // Corner ✦ stars & exact MiniBabyCollageAccents vector divider inside the dashed wish card
  ctx.fillStyle = leftIsBoy ? '#6AB5E8' : '#EA84AE';
  ctx.font = '800 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦', cardX + 15, cardY + 16);
  ctx.fillStyle = rightIsBoy ? '#6AB5E8' : '#EA84AE';
  ctx.fillText('✦', cardX + cardW - 15, cardY + 16);

  // Decorative divider lines + exact vector footprints/star/heart
  const divY = cardY + 24;
  ctx.strokeStyle = leftIsBoy ? '#89CFF8' : '#F4A6C1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(centerX - 52, divY);
  ctx.lineTo(centerX - 28, divY);
  ctx.stroke();
  ctx.strokeStyle = rightIsBoy ? '#89CFF8' : '#F4A6C1';
  ctx.beginPath();
  ctx.moveTo(centerX + 28, divY);
  ctx.lineTo(centerX + 52, divY);
  ctx.stroke();

  drawMiniBabyCollageAccentsCanvas(ctx, centerX, divY, isBoy, isSplit);

  // Handwritten Wish Text (.font-wish) matching DOM 16.5px Caveat
  ctx.fillStyle = '#322B3C';
  ctx.font = '700 16.5px "Caveat", "Marck Script", "Cormorant Infant", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const sigY = cardY + cardH - sigH - 11;
  const availTextTop = cardY + 35;
  const availTextBot = sigY - 5;
  const totalTextH = lines.length * lineH;
  let textY = availTextTop + Math.max(4, (availTextBot - availTextTop - totalTextH) / 2) + lineH / 2;
  for (const l of lines) {
    ctx.fillText(l, centerX, textY);
    textY += lineH;
  }

  // Vignette Guest Signature Pill ("С любовью, ...")
  ctx.font = '800 11.5px "Plus Jakarta Sans", sans-serif';
  const line1W = ctx.measureText(sigParts.mainText).width;
  const line2W = sigParts.parensText ? ctx.measureText(sigParts.parensText).width : 0;
  const sigW = Math.min(cardW - 22, Math.max(142, Math.max(line1W, line2W) + 32));
  const sigX = centerX - sigW / 2;
  if (isSplit) {
    const sigGrad = ctx.createLinearGradient(sigX, 0, sigX + sigW, 0);
    sigGrad.addColorStop(0, leftIsBoy ? '#EAF6FF' : '#FFF0F7');
    sigGrad.addColorStop(0.5, '#FFFFFF');
    sigGrad.addColorStop(1, rightIsBoy ? '#EAF6FF' : '#FFF0F7');
    ctx.fillStyle = sigGrad;
    ctx.strokeStyle = '#C5B4E6';
  } else {
    ctx.fillStyle = isBoy ? '#EAF6FF' : '#FFF0F7';
    ctx.strokeStyle = isBoy ? '#89CFF8' : '#F4A6C1';
  }
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(sigX, sigY, sigW, sigH, 12.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isSplit ? '#45345C' : isBoy ? '#1D5E8F' : '#A23561';
  if (sigParts.parensText) {
    ctx.fillText(sigParts.mainText, centerX, sigY + 11);
    ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sigParts.parensText, centerX, sigY + 24);
  } else {
    ctx.fillText(sigParts.mainText, centerX, sigY + sigH / 2 + 0.5);
  }
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

/**
 * Downloads the exact 1:1 Ultra-HD composite vignette PNG matching the on-screen website card format
 * without any vertical or aspect-ratio stretching (4x Retina scale = 1440px width).
 */
export async function downloadVignetteCompositePng(params: {
  photoDataUrl?: string;
  photoSrc?: string;
  parentName: string;
  relation?: string;
  babyName: string;
  gender: BabyGender;
  splitGenders?: [BabyGender, BabyGender];
  familyWish: string;
  wishCorner?: WishCornerPosition;
  createdAtIso?: string;
}): Promise<void> {
  const {
    photoDataUrl,
    photoSrc,
    parentName,
    relation,
    babyName,
    gender,
    splitGenders,
    familyWish,
    wishCorner = 'bottom-right',
    createdAtIso,
  } = params;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const isSplit = isSplitGenderVignette(splitGenders);
  const leftIsBoy = isSplit ? splitGenders[0] === 'boy' : gender === 'boy';
  const rightIsBoy = isSplit ? splitGenders[1] === 'boy' : gender === 'boy';
  const fallbackSvgUrl = createSampleGuestPortraitDataUrl(
    parentName,
    babyName,
    gender,
    splitGenders
  );
  const srcToDraw = photoDataUrl || photoSrc || fallbackSvgUrl;

  const svgDataUrl = getToysBackdropSvgDataUrl(leftIsBoy, rightIsBoy);

  let [guestImg, bgImg, emblemImg, toysSvgImg] = await Promise.all([
    loadImageElement(srcToDraw),
    loadCachedStaticAssetImage(NURSERY_BG_SRC),
    loadCachedStaticAssetImage(PARTY_EMBLEM_SRC),
    loadCachedStaticAssetImage(svgDataUrl),
  ]);

  if (!guestImg && srcToDraw !== fallbackSvgUrl) {
    guestImg = await loadImageElement(fallbackSvgUrl);
  }
  if (!guestImg) return;

  const layout = measureExactVignetteLayout({
    familyWish,
    parentName,
    relation,
    wishCorner,
  });

  // 5x Master Print Ultra-HD Resolution with 100% uniform scale (scaleX === scaleY = 5, 1800px width) matching the exact website card format
  const SCALE = 5;
  const W = layout.LOGICAL_W * SCALE; // 1800
  const H = layout.LOGICAL_H * SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  await drawExactVignetteFrame(ctx, W, H, {
    mediaSource: guestImg,
    mediaWidth: guestImg.naturalWidth || guestImg.width || 1440,
    mediaHeight: guestImg.naturalHeight || guestImg.height || 1440,
    bgImg,
    emblemImg,
    toysSvgImg,
    parentName,
    relation,
    gender,
    splitGenders,
    familyWish,
    wishCorner,
    hasRecordedLive: Boolean(photoDataUrl || photoSrc),
    createdAtIso,
    layout,
  });

  const blob = await new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((res) => resolve(res), 'image/png', 1.0);
    } else {
      resolve(null);
    }
  });

  const link = document.createElement('a');
  link.download = `drumov-vignette-${Date.now()}.png`;
  link.style.display = 'none';
  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    link.href = objectUrl;
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    }, 10000);
  } else {
    link.href = canvas.toDataURL('image/png', 1.0);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

const CACHED_VIGNETTE_VIDEOS = new Map<string, { blob: Blob; ext: string }>();

function triggerVideoBlobDownload(blob: Blob, ext: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = `drumov-live-vignette-${Date.now()}.${ext}`;
  link.href = url;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    URL.revokeObjectURL(url);
  }, 15000);
}

/**
 * Exports and downloads the vignette as a crystal-clear fixed-30fps 5-second video (.mp4 / .webm)
 * using the isolated `videoExporter.ts` module:
 * - Uniform proportional scale (1080px Full-HD 8 Mbps or 720px Retina-HD 6 Mbps, strictly even dimensions)
 * - Clean frame-0 start (`seeked` + particle reset + rAF commit before `MediaRecorder.start()`)
 * - Full opaque `#FFFFFF` backdrop clear on every frame (zero black corners behind rounded shell)
 * - Real embedded or gentle pastel nursery audio + WebM EBML duration repair
 */
export async function downloadVignetteCompositeVideo(params: {
  questionnaireId?: string;
  photoDataUrl?: string;
  photoSrc?: string;
  livePhotoDataUrl?: string;
  parentName: string;
  relation?: string;
  babyName: string;
  gender: BabyGender;
  splitGenders?: [BabyGender, BabyGender];
  familyWish: string;
  wishCorner?: WishCornerPosition;
  createdAtIso?: string;
}): Promise<void> {
  const {
    questionnaireId,
    photoDataUrl,
    photoSrc,
    livePhotoDataUrl,
    parentName,
    relation,
    babyName,
    gender,
    splitGenders,
    familyWish,
    wishCorner = 'bottom-right',
    createdAtIso,
  } = params;

  const cacheKey = buildCompositeVideoCacheKey({
    parentName,
    relation,
    babyName,
    gender,
    splitGenders,
    familyWish,
    wishCorner,
    createdAtIso,
    livePhotoDataUrl,
    photoDataUrl,
    photoSrc,
  });
  const cachedVideo = CACHED_VIGNETTE_VIDEOS.get(cacheKey);
  if (cachedVideo && cachedVideo.blob.size > 500) {
    triggerVideoBlobDownload(cachedVideo.blob, cachedVideo.ext);
    return;
  }

  // Fallback to PNG if MediaRecorder or captureStream is unavailable
  if (
    typeof window === 'undefined' ||
    !('MediaRecorder' in window) ||
    typeof HTMLCanvasElement.prototype.captureStream !== 'function'
  ) {
    await downloadVignetteCompositePng(params);
    return;
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const isSplit = isSplitGenderVignette(splitGenders);
  const leftIsBoy = isSplit ? splitGenders[0] === 'boy' : gender === 'boy';
  const rightIsBoy = isSplit ? splitGenders[1] === 'boy' : gender === 'boy';
  const fallbackSvgUrl = createSampleGuestPortraitDataUrl(
    parentName,
    babyName,
    gender,
    splitGenders
  );
  const srcToDraw = photoDataUrl || photoSrc || fallbackSvgUrl;

  const svgDataUrl = getToysBackdropSvgDataUrl(leftIsBoy, rightIsBoy);

  let [guestImg, bgImg, emblemImg, toysSvgImg] = await Promise.all([
    loadImageElement(srcToDraw),
    loadCachedStaticAssetImage(NURSERY_BG_SRC),
    loadCachedStaticAssetImage(PARTY_EMBLEM_SRC),
    loadCachedStaticAssetImage(svgDataUrl),
  ]);

  if (!guestImg && srcToDraw !== fallbackSvgUrl) {
    guestImg = await loadImageElement(fallbackSvgUrl);
  }
  if (!guestImg) {
    await downloadVignetteCompositePng(params);
    return;
  }

  // Keep hidden video & canvas inside the active viewport (2x2px, opacity 0.01) so Chrome/Safari never throttles decoding
  let videoEl: HTMLVideoElement | null = null;
  let resolvedLiveVideoSrc: string | undefined;
  let resolvedTempObjectUrl: string | null = null;
  let hiddenVideoHost: HTMLDivElement | null = null;
  if (typeof document !== 'undefined' && document.body) {
    hiddenVideoHost = document.createElement('div');
    hiddenVideoHost.style.position = 'fixed';
    hiddenVideoHost.style.left = '0px';
    hiddenVideoHost.style.bottom = '0px';
    hiddenVideoHost.style.width = '2px';
    hiddenVideoHost.style.height = '2px';
    hiddenVideoHost.style.overflow = 'hidden';
    hiddenVideoHost.style.opacity = '0.01';
    hiddenVideoHost.style.pointerEvents = 'none';
    hiddenVideoHost.style.zIndex = '-1';
    document.body.appendChild(hiddenVideoHost);
  }

  try {
    if (livePhotoDataUrl || questionnaireId) {
      const resolvedBlobResult = await resolvePlayableVideoBlob(livePhotoDataUrl, questionnaireId);
      if (resolvedBlobResult) {
        resolvedTempObjectUrl = URL.createObjectURL(resolvedBlobResult.blob);
        resolvedLiveVideoSrc = resolvedTempObjectUrl;
      } else if (livePhotoDataUrl) {
        resolvedLiveVideoSrc = dataUrlToBlobUrl(livePhotoDataUrl);
      }
      if (resolvedLiveVideoSrc) {
        videoEl = document.createElement('video');
        videoEl.src = resolvedLiveVideoSrc;
        videoEl.muted = true;
        videoEl.defaultMuted = true;
        videoEl.loop = false;
        videoEl.playsInline = true;
        videoEl.disablePictureInPicture = true;
        videoEl.crossOrigin = 'anonymous';
      videoEl.setAttribute('muted', '');
      videoEl.setAttribute('playsinline', 'true');
      videoEl.setAttribute('webkit-playsinline', 'true');
      videoEl.preload = 'auto';
      if (hiddenVideoHost) {
        hiddenVideoHost.appendChild(videoEl);
      }
      try {
        await Promise.race([
          new Promise<void>((res) => {
            if (!videoEl) return res();
            if (videoEl.readyState >= 2) return res();
            videoEl.onloadedmetadata = () => res();
            videoEl.onloadeddata = () => res();
            videoEl.oncanplay = () => res();
            videoEl.onerror = () => res();
          }),
          new Promise<void>((res) => setTimeout(res, 2000)),
        ]);
      } catch {
        videoEl = null;
      }
      }
    }

    const layout = measureExactVignetteLayout({
      familyWish,
      parentName,
      relation,
      wishCorner,
    });

    const qualityTiers = getVignetteVideoQualityTiers(layout.LOGICAL_W, layout.LOGICAL_H);
    const primaryTier = qualityTiers[0];
    const fallbackTier = qualityTiers[qualityTiers.length - 1] || primaryTier;

    const canvas = document.createElement('canvas');
    canvas.width = toEvenDimension(primaryTier.width, 1080);
    canvas.height = toEvenDimension(primaryTier.height, 1374);
    if (hiddenVideoHost) {
      hiddenVideoHost.appendChild(canvas);
    }

    const staticCanvas = document.createElement('canvas');
    staticCanvas.width = canvas.width;
    staticCanvas.height = canvas.height;
    const staticCtx = staticCanvas.getContext('2d', { alpha: false });
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!staticCtx || !ctx) {
      await downloadVignetteCompositePng(params);
      return;
    }
    staticCtx.imageSmoothingEnabled = true;
    staticCtx.imageSmoothingQuality = 'high';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    await drawExactVignetteFrame(staticCtx, canvas.width, canvas.height, {
      mediaSource: guestImg,
      mediaWidth: guestImg.naturalWidth || guestImg.width || 1800,
      mediaHeight: guestImg.naturalHeight || guestImg.height || 1800,
      bgImg,
      emblemImg,
      toysSvgImg,
      parentName,
      relation,
      gender,
      splitGenders,
      familyWish,
      wishCorner,
      hasRecordedLive: true,
      createdAtIso,
      layout,
    });

    const { LOGICAL_W, centerX, centerY, radius } = layout;
    const loopCrossfadeWindowSec = 0.38;
    let maxCrossfadeAlphaReached = 0;

    const exportResult = await exportCompositeCanvasVideo({
      canvas,
      ctx,
      sourceVideoEl: videoEl,
      sourceAudioUrl: resolvedLiveVideoSrc,
      targetDurationMs: TARGET_VIGNETTE_DURATION_MS,
      videoBitsPerSecond: primaryTier.videoBitsPerSecond,
      opaqueBackdropColor: '#FFFFFF',
      onResetAnimations: () => {
        maxCrossfadeAlphaReached = 0;
      },
      onResizeForFallback: () => ({
        width: toEvenDimension(fallbackTier.width, 720),
        height: toEvenDimension(fallbackTier.height, 916),
        bitrate: fallbackTier.videoBitsPerSecond,
      }),
      onRenderFrame: (frameCtx, elapsedSec, activeTotalSec) => {
        const curW = frameCtx.canvas.width;
        const curH = frameCtx.canvas.height;
        const uniformScale = curW / LOGICAL_W;

        // 1. Always clear & paint opaque white backdrop, then draw full crisp static card (zero black corners / trails)
        clearAndFillOpaqueBackdrop(frameCtx, curW, curH, '#FFFFFF');
        frameCtx.drawImage(
          staticCanvas,
          0,
          0,
          staticCanvas.width,
          staticCanvas.height,
          0,
          0,
          curW,
          curH
        );

        frameCtx.save();
        frameCtx.imageSmoothingEnabled = true;
        frameCtx.imageSmoothingQuality = 'high';
        frameCtx.scale(uniformScale, uniformScale);

        // 2. Medallion interior: 1:1 center-cropped video (or gentle animated still portrait) + seamless loop crossfade
        frameCtx.save();
        frameCtx.beginPath();
        frameCtx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        frameCtx.clip();

        if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
          drawCenterCroppedSquareMedia(
            frameCtx,
            videoEl,
            videoEl.videoWidth,
            videoEl.videoHeight,
            centerX,
            centerY,
            radius
          );

          const vidDur =
            Number.isFinite(videoEl.duration) && videoEl.duration > 1.0
              ? Math.min(activeTotalSec, videoEl.duration)
              : activeTotalSec;
          const remByElapsed = Math.max(0, activeTotalSec - elapsedSec);
          const remByVideo = Math.max(0, vidDur - videoEl.currentTime);
          const effectiveRemaining = Math.min(remByElapsed, remByVideo);

          if (guestImg && (effectiveRemaining <= loopCrossfadeWindowSec || maxCrossfadeAlphaReached > 0)) {
            const progress = Math.min(
              1,
              Math.max(0, (loopCrossfadeWindowSec - effectiveRemaining) / loopCrossfadeWindowSec)
            );
            const smoothAlpha = Math.max(
              maxCrossfadeAlphaReached,
              0.5 * (1 - Math.cos(Math.PI * progress))
            );
            maxCrossfadeAlphaReached = smoothAlpha;
            if (smoothAlpha > 0.01) {
              frameCtx.save();
              frameCtx.globalAlpha = smoothAlpha;
              drawCenterCroppedSquareMedia(
                frameCtx,
                guestImg,
                guestImg.naturalWidth || guestImg.width || 1080,
                guestImg.naturalHeight || guestImg.height || 1080,
                centerX,
                centerY,
                radius
              );
              frameCtx.restore();
            }
          }
        } else if (guestImg) {
          const mw = guestImg.naturalWidth || guestImg.width || 1440;
          const mh = guestImg.naturalHeight || guestImg.height || 1440;
          const pulse = 1 + 0.026 * Math.sin(elapsedSec * Math.PI * 1.4);
          drawCenterCroppedSquareMedia(
            frameCtx,
            guestImg,
            mw,
            mh,
            centerX,
            centerY,
            radius,
            pulse
          );

          // Deterministic star/heart orbit anchored strictly to elapsedSec = 0 at frame 0
          const angles = [0, 1.2, 2.4, 3.6, 4.8];
          for (let i = 0; i < angles.length; i++) {
            const a = angles[i] + elapsedSec * 0.9;
            const rDist = 56 + 18 * Math.sin(elapsedSec * 2 + i);
            const sx = centerX + Math.cos(a) * rDist;
            const sy = centerY + Math.sin(a) * rDist;
            frameCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(253, 224, 71, 0.9)';
            frameCtx.font = '800 11px sans-serif';
            frameCtx.textAlign = 'center';
            frameCtx.textBaseline = 'middle';
            frameCtx.fillText(i % 2 === 0 ? '♥' : '✦', sx, sy);
          }
        }

        drawCircularVideoSoftEdgeFilter(frameCtx, centerX, centerY, radius, leftIsBoy, rightIsBoy);
        frameCtx.restore();
        frameCtx.restore();
      },
    });

    if (exportResult && exportResult.blob.size > 500) {
      CACHED_VIGNETTE_VIDEOS.set(cacheKey, {
        blob: exportResult.blob,
        ext: exportResult.extension,
      });
      triggerVideoBlobDownload(exportResult.blob, exportResult.extension);
    } else {
      await downloadVignetteCompositePng(params);
    }
  } finally {
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      } catch {
        // ignore
      }
    }
    if (hiddenVideoHost && hiddenVideoHost.parentNode) {
      hiddenVideoHost.parentNode.removeChild(hiddenVideoHost);
    }
    if (resolvedTempObjectUrl) {
      try {
        URL.revokeObjectURL(resolvedTempObjectUrl);
      } catch {
        // ignore
      }
    }
  }
}

// 5-second live video vignette recording (5450ms baseline + encoder warmup compensation ensures >=5.0s encoded video)
export const LIVE_PHOTO_DURATION_SECONDS = 5;
export const LIVE_PHOTO_ACTUAL_RECORD_MS =
  TARGET_VIGNETTE_DURATION_MS + LIVE_RECORD_BASELINE_BUFFER_MS;
export const LIVE_PREP_COUNTDOWN_SECONDS = 5;

const GPU_LAYER_STYLE: React.CSSProperties = {
  transform: 'translateZ(0)',
  willChange: 'transform',
};

const GenderPhotoStageWithManyToys: React.FC<{
  questionnaireId?: string;
  isBoy: boolean;
  splitGenders?: [BabyGender, BabyGender];
  effectiveSrc: string;
  livePhotoDataUrl?: string;
  parentName: string;
  compact: boolean;
  hasRecordedLive?: boolean;
  animateInHistory?: boolean;
  onRecordLiveClick?: () => void;
}> = React.memo(({
  questionnaireId,
  isBoy,
  splitGenders,
  effectiveSrc,
  livePhotoDataUrl,
  parentName,
  compact,
  hasRecordedLive = false,
  animateInHistory = false,
  onRecordLiveClick,
}) => {
  const playbackId = useId();
  const inlineVideoRef = useRef<HTMLVideoElement | null>(null);
  const isAllowedToPlayRef = useRef<boolean>(false);
  const [videoPlaybackError, setVideoPlaybackError] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const {
    resolvedSrc: resolvedVideoSrc,
    forceFallbackRaw,
    recoverFromFirestore,
  } = useOptimizedVideoBlobSrc(livePhotoDataUrl, questionnaireId);
  const [isTallCompositeImg, setIsTallCompositeImg] = useState(false);
  const [isTallCompositeVideo, setIsTallCompositeVideo] = useState(false);

  const configureVideoAttributes = useCallback((vid: HTMLVideoElement | null) => {
    if (!vid) return;
    vid.defaultMuted = true;
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.disablePictureInPicture = true;
    vid.setAttribute('muted', '');
    vid.setAttribute('playsinline', 'true');
    vid.setAttribute('webkit-playsinline', 'true');
    if (vid.readyState >= 2) {
      setIsVideoReady(true);
    }
  }, []);

  const handleInlineVideoRef = useCallback(
    (node: HTMLVideoElement | null) => {
      inlineVideoRef.current = node;
      if (node) {
        configureVideoAttributes(node);
      }
    },
    [configureVideoAttributes]
  );

  useEffect(() => {
    setVideoPlaybackError(false);
    setIsTallCompositeVideo(false);
    if (!livePhotoDataUrl) {
      setIsVideoReady(false);
    }
  }, [livePhotoDataUrl]);

  const [imgLoadError, setImgLoadError] = useState(false);

  useEffect(() => {
    setImgLoadError(false);
    setIsTallCompositeImg(false);
  }, [effectiveSrc]);

  const syncSmoothLoopOpacity = useCallback((vid: HTMLVideoElement | null) => {
    if (!vid) return;
    vid.style.opacity = '1';
  }, []);

  useEffect(() => {
    const vid = inlineVideoRef.current;
    if (!resolvedVideoSrc || !vid) return;

    const startPlayback = () => {
      isAllowedToPlayRef.current = true;
      const currentVid = inlineVideoRef.current;
      if (!currentVid) return;
      configureVideoAttributes(currentVid);
      if (currentVid.paused) {
        currentVid.play().catch(() => {});
      }
    };

    const pausePlayback = () => {
      isAllowedToPlayRef.current = false;
      const currentVid = inlineVideoRef.current;
      if (currentVid && !currentVid.paused) {
        currentVid.pause();
      }
    };

    globalVignettePlaybackCoordinator.register(playbackId, startPlayback, pausePlayback);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            globalVignettePlaybackCoordinator.setVisibility(
              playbackId,
              entry.isIntersecting,
              entry.intersectionRatio
            );
          }
        },
        { rootMargin: '0px', threshold: 0.15 }
      );
      observer.observe(vid);
    } else {
      globalVignettePlaybackCoordinator.setVisibility(playbackId, true, 1);
    }

    const handleUserGesture = () => {
      const currentVid = inlineVideoRef.current;
      if (currentVid && currentVid.paused && isAllowedToPlayRef.current) {
        currentVid.play().catch(() => {});
      }
    };

    window.addEventListener('touchstart', handleUserGesture, { passive: true });
    window.addEventListener('click', handleUserGesture, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('touchstart', handleUserGesture);
      window.removeEventListener('click', handleUserGesture);
      globalVignettePlaybackCoordinator.unregister(playbackId);
    };
  }, [resolvedVideoSrc, playbackId, configureVideoAttributes]);

  const isSplit = isSplitGenderVignette(splitGenders);
  const leftIsBoy = isSplit && splitGenders ? splitGenders[0] === 'boy' : isBoy;
  const rightIsBoy = isSplit && splitGenders ? splitGenders[1] === 'boy' : isBoy;

  const circleSizeClass = compact
    ? 'w-[188px] h-[188px] xs:w-[200px] xs:h-[200px] sm:w-[218px] sm:h-[218px]'
    : 'w-[196px] h-[196px] xs:w-[216px] xs:h-[216px] sm:w-[266px] sm:h-[266px]';

  const handleCircleClick = useCallback(() => {
    if (!hasRecordedLive && onRecordLiveClick) {
      onRecordLiveClick();
      return;
    }
    if (inlineVideoRef.current) {
      inlineVideoRef.current.currentTime = 0;
      inlineVideoRef.current.play().catch(() => {});
    }
  }, [hasRecordedLive, onRecordLiveClick]);

  return (
    <div
      data-testid="dedicated-photo-toys-stage"
      data-clouds-color={isSplit ? 'split' : isBoy ? 'blue' : 'pink'}
      className={`relative w-full ${
        compact ? 'h-[222px] sm:h-[248px]' : 'h-[250px] xs:h-[276px] sm:h-[342px]'
      } flex items-center justify-center overflow-hidden sm:overflow-visible select-none`}
    >
      <VignettePerimeterToysSvg leftIsBoy={leftIsBoy} rightIsBoy={rightIsBoy} />

      {/* Circular Guest Live Medallion isolated on its own GPU compositor layer */}
      <div
        data-testid="vignette-live-circle-frame"
        data-dashed-circle-theme={isSplit ? 'blue-pink-gradient' : isBoy ? 'blue' : 'pink'}
        data-live-active={Boolean(livePhotoDataUrl || hasRecordedLive || animateInHistory)}
        onClick={
          (!hasRecordedLive && onRecordLiveClick) || livePhotoDataUrl
            ? handleCircleClick
            : undefined
        }
        style={GPU_LAYER_STYLE}
        className={`relative z-10 ${circleSizeClass} rounded-full p-1 overflow-hidden ${
          (!hasRecordedLive && onRecordLiveClick) || livePhotoDataUrl ? 'cursor-pointer group' : ''
        } ${
          isSplit
            ? leftIsBoy
              ? 'border-0 bg-gradient-to-r from-[#DBF0FF] via-[#F7F0FC] to-[#FFDFEE]'
              : 'border-0 bg-gradient-to-r from-[#FFDFEE] via-[#F7F0FC] to-[#DBF0FF]'
            : isBoy
              ? 'border-[2px] border-dashed border-[#6AB5E8] bg-[#DBF0FF]'
              : 'border-[2px] border-dashed border-[#EA84AE] bg-[#FFDFEE]'
        }`}
      >
          {/* Smooth Blue-to-Pink Dashed Circle Ring when two participants' gender votes are split */}
          {isSplit && (
            <SplitBluePinkDashedCircle
              leftIsBoy={leftIsBoy}
              rightIsBoy={rightIsBoy}
              testId="split-blue-pink-dashed-circle"
            />
          )}
          {(() => {
            const activeVideoUrl = resolvedVideoSrc;
            const isValidVideoSrc = isPlayableVignetteVideoSrc(activeVideoUrl, videoPlaybackError);
            return (
              <>
                <img
                  data-testid="guest-circular-photo"
                  src={
                    imgLoadError
                      ? createSampleGuestPortraitDataUrl(
                          parentName,
                          'Малыш',
                          isBoy ? 'boy' : 'girl',
                          splitGenders
                        )
                      : appendVignetteAssetCacheBuster(effectiveSrc) || effectiveSrc
                  }
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    if (el.naturalWidth >= 300 && el.naturalHeight > el.naturalWidth * 1.18) {
                      setIsTallCompositeImg(true);
                    }
                  }}
                  onError={() => {
                    if (!imgLoadError) setImgLoadError(true);
                  }}
                  alt={`Ваш Live ${parentName || 'Гость'}`}
                  referrerPolicy="no-referrer"
                  style={
                    isTallCompositeImg
                      ? {
                          objectPosition: '50% 0%',
                          transform: 'translateZ(0) scale(1.875) translateY(3.056%)',
                          willChange: 'transform',
                        }
                      : GPU_LAYER_STYLE
                  }
                  className={`w-full h-full rounded-full object-cover object-center transition-opacity duration-150 ${
                    !isValidVideoSrc && (hasRecordedLive || animateInHistory)
                      ? 'opacity-100 scale-[1.02]'
                      : 'opacity-100'
                  }`}
                />
                {isValidVideoSrc && (
                  <video
                    key={activeVideoUrl}
                    ref={handleInlineVideoRef}
                    data-testid="guest-live-photo-video"
                    data-video-mirrored="false"
                    data-smooth-loop="true"
                    src={activeVideoUrl}
                    poster={appendVignetteAssetCacheBuster(effectiveSrc) || effectiveSrc}
                    loop
                    muted
                    playsInline
                    disablePictureInPicture
                    preload="metadata"
                    style={
                      isTallCompositeVideo
                        ? {
                            objectPosition: '50% 0%',
                            transform: 'translateZ(0) scaleX(1) scale(1.875) translateY(3.056%)',
                            willChange: 'transform',
                            opacity: isVideoReady ? 1 : 0,
                          }
                        : {
                            transform: 'translateZ(0) scaleX(1)',
                            willChange: 'transform',
                            opacity: isVideoReady ? 1 : 0,
                          }
                    }
                    onError={() => {
                      if (
                        resolvedVideoSrc &&
                        resolvedVideoSrc.startsWith('blob:') &&
                        livePhotoDataUrl &&
                        livePhotoDataUrl.startsWith('data:') &&
                        resolvedVideoSrc !== livePhotoDataUrl
                      ) {
                        forceFallbackRaw();
                        return;
                      }
                      void recoverFromFirestore().then((recovered) => {
                        if (!recovered) {
                          setVideoPlaybackError(true);
                          setIsVideoReady(false);
                        }
                      });
                    }}
                    onLoadedMetadata={(e) => {
                      const vidEl = e.currentTarget;
                      if (vidEl.videoWidth >= 300 && vidEl.videoHeight > vidEl.videoWidth * 1.18) {
                        setIsTallCompositeVideo(true);
                      }
                      configureVideoAttributes(vidEl);
                      if (isAllowedToPlayRef.current && vidEl.paused) {
                        vidEl.play().catch(() => {});
                      }
                    }}
                    onLoadedData={(e) => {
                      const vidEl = e.currentTarget;
                      if (vidEl.videoWidth >= 300 && vidEl.videoHeight > vidEl.videoWidth * 1.18) {
                        setIsTallCompositeVideo(true);
                      }
                      setIsVideoReady(true);
                      if (isAllowedToPlayRef.current && vidEl.paused) {
                        vidEl.play().catch(() => {});
                      }
                    }}
                    onCanPlay={(e) => {
                      setIsVideoReady(true);
                      if (isAllowedToPlayRef.current && e.currentTarget.paused) {
                        e.currentTarget.play().catch(() => {});
                      }
                    }}
                    onPlaying={(e) => {
                      setIsVideoReady(true);
                      syncSmoothLoopOpacity(e.currentTarget);
                    }}
                    onTimeUpdate={(e) => {
                      if (!isVideoReady) {
                        setIsVideoReady(true);
                      }
                      syncSmoothLoopOpacity(e.currentTarget);
                    }}
                    onEnded={(e) => {
                      if (!isAllowedToPlayRef.current) return;
                      const vid = e.currentTarget;
                      vid.currentTime = 0;
                      vid.play().catch(() => {});
                    }}
                    className="absolute inset-1 w-[calc(100%-8px)] h-[calc(100%-8px)] rounded-full object-cover object-center z-10 transition-opacity duration-100"
                  />
                )}

                {/* Subtle radial edge tint without heavy inset box-shadow */}
                <div
                  data-testid="vignette-video-edge-filter"
                  aria-hidden="true"
                  style={{
                    background: isSplit
                      ? 'radial-gradient(circle, rgba(255,255,255,0) 64%, rgba(255,255,255,0.12) 80%, rgba(236,226,250,0.36) 93%, rgba(255,255,255,0.62) 100%)'
                      : isBoy
                        ? 'radial-gradient(circle, rgba(255,255,255,0) 64%, rgba(255,255,255,0.12) 80%, rgba(214,239,255,0.36) 93%, rgba(255,255,255,0.62) 100%)'
                        : 'radial-gradient(circle, rgba(255,255,255,0) 64%, rgba(255,255,255,0.12) 80%, rgba(255,214,234,0.36) 93%, rgba(255,255,255,0.62) 100%)',
                  }}
                  className="pointer-events-none absolute inset-1 w-[calc(100%-8px)] h-[calc(100%-8px)] rounded-full z-15"
                />

                {/* Animated floating Live sparkles/hearts overlay for vignettes in History when no raw camera stream was recorded */}
                {!isValidVideoSrc && (hasRecordedLive || animateInHistory) && (
                  <div
                    data-testid="guest-live-animated-overlay"
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full pointer-events-none overflow-hidden"
                  >
                    <span className="absolute top-4 left-6 text-white/90 text-xs">
                      ✦
                    </span>
                    <span className="absolute bottom-5 right-6 text-[#FFEBA8] text-xs">
                      ✦
                    </span>
                    <span className="absolute top-5 right-7 text-white/90 text-xs">
                      ♥
                    </span>
                  </div>
                )}

                {/* High-contrast, clearly legible "Тёплая улыбка и привет малышу" ribbon inside the circular vignette before recording */}
                {!hasRecordedLive && !animateInHistory && (
                  <div
                    data-testid="circle-inside-your-live-callout"
                    className="absolute inset-0 rounded-full bg-gradient-to-t from-[#2B2533]/48 via-[#2B2533]/12 to-transparent flex flex-col items-center justify-end pb-11 sm:pb-13 px-2.5 text-center pointer-events-none z-10"
                  >
                    <div
                      className={`inline-flex items-center justify-center px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-2xl bg-white/95 border-2 shadow-2xs max-w-[92%] ${
                        isSplit
                          ? 'border-[#CBB0E8]'
                          : isBoy
                            ? 'border-[#7CC6F2]'
                            : 'border-[#F497B6]'
                      }`}
                    >
                      <span
                        data-testid="circle-authentic-smile-caption"
                        className="font-wish font-bold text-[15px] xs:text-[16px] sm:text-[17.5px] tracking-wide text-[#251E30] leading-tight"
                      >
                        Тёплая улыбка и привет малышу
                      </span>
                    </div>
                  </div>
                )}

                {/* "Ваш Live" Badge placed strictly INSIDE the circular frame ONLY before video is recorded */}
                {!hasRecordedLive && !animateInHistory && (
                  <div
                    data-testid="live-photo-medallion-badge"
                    className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-[9.5px] sm:text-[10.5px] font-extrabold border border-white/95 whitespace-nowrap ${
                      isSplit
                        ? 'bg-gradient-to-r from-[#387AB8]/95 to-[#C2527F]/95 text-white'
                        : isBoy
                          ? 'bg-[#387AB8]/90 text-white'
                          : 'bg-[#C2527F]/90 text-white'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5 text-[#FDE047] shrink-0" />
                    <span>Ваш Live</span>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </div>
  );
});

const SplitBluePinkDashedCircle: React.FC<{
  leftIsBoy: boolean;
  rightIsBoy: boolean;
  testId?: string;
}> = ({ leftIsBoy, rightIsBoy, testId }) => {
  const uid = React.useId().replace(/:/g, '');
  const startHex = leftIsBoy ? '#6AB5E8' : '#EA84AE';
  const endHex = rightIsBoy ? '#6AB5E8' : '#EA84AE';
  return (
    <svg
      data-testid={testId}
      viewBox="0 0 240 240"
      className="pointer-events-none absolute inset-0 w-full h-full z-25 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`splitCircleDash-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={startHex} />
          <stop offset="50%" stopColor="#B085C4" />
          <stop offset="100%" stopColor={endHex} />
        </linearGradient>
      </defs>
      <circle
        cx="120"
        cy="120"
        r="118.5"
        fill="none"
        stroke={`url(#splitCircleDash-${uid})`}
        strokeWidth="2.2"
        strokeDasharray="6 4.5"
        strokeLinecap="round"
      />
    </svg>
  );
};

const SplitBluePinkDashedRect: React.FC<{
  leftIsBoy: boolean;
  rightIsBoy: boolean;
  rx: number;
  testId?: string;
}> = ({ leftIsBoy, rightIsBoy, rx, testId }) => {
  const uid = React.useId().replace(/:/g, '');
  const startHex = leftIsBoy ? '#6AB5E8' : '#EA84AE';
  const endHex = rightIsBoy ? '#6AB5E8' : '#EA84AE';
  return (
    <svg
      data-testid={testId}
      className="pointer-events-none absolute inset-0 w-full h-full z-20 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`splitRectDash-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={startHex} />
          <stop offset="50%" stopColor="#B085C4" />
          <stop offset="100%" stopColor={endHex} />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="calc(100% - 2px)"
        height="calc(100% - 2px)"
        rx={rx}
        ry={rx}
        fill="none"
        stroke={`url(#splitRectDash-${uid})`}
        strokeWidth="1.75"
        strokeDasharray="6 4.5"
        strokeLinecap="round"
      />
    </svg>
  );
};

const MiniBabyCollageAccents: React.FC<{ isBoy: boolean; isSplit?: boolean }> = ({
  isBoy,
  isSplit = false,
}) => {
  const primaryHex = isSplit ? '#5CAEE6' : isBoy ? '#5CAEE6' : '#EA84AE';
  const secondaryHex = isSplit ? '#89CFF8' : isBoy ? '#89CFF8' : '#F497B6';
  const heartHex = '#EA84AE';
  const dotHex = isSplit ? '#F497B6' : secondaryHex;
  return (
    <svg
      data-testid="mini-baby-collage-accents"
      viewBox="0 0 68 22"
      className="w-11 h-3.5 shrink-0 overflow-visible pointer-events-none select-none"
      aria-hidden="true"
    >
      <g transform="translate(4, 2) rotate(-15)" fill={primaryHex} opacity="0.9">
        <ellipse cx="5" cy="9.5" rx="3.1" ry="4.5" />
        <circle cx="1.6" cy="3.4" r="1.15" />
        <circle cx="3.8" cy="2.5" r="1.05" />
        <circle cx="5.8" cy="2.8" r="1" />
        <circle cx="7.6" cy="3.7" r="0.9" />
      </g>
      <g transform="translate(16, 1) rotate(14)" fill={secondaryHex} opacity="0.9">
        <ellipse cx="5" cy="9.5" rx="3.1" ry="4.5" />
        <circle cx="2.4" cy="3.7" r="0.9" />
        <circle cx="4.2" cy="2.8" r="1" />
        <circle cx="6.2" cy="2.5" r="1.05" />
        <circle cx="8.4" cy="3.4" r="1.15" />
      </g>
      <path d="M36 3 Q36 8 41 8 Q36 8 36 13 Q36 8 31 8 Q36 8 36 3 Z" fill="#F5C05B" />
      <path
        data-testid="vignette-mini-heart"
        data-heart-color="pink"
        d="M54 8 C54 6 51.6 4.8 50 6.4 C48.4 4.8 46 6 46 8 C46 10.6 50 13 50 13 C50 13 54 10.6 54 8 Z"
        fill={heartHex}
        opacity="0.9"
      />
      <circle cx="61" cy="7.5" r="1.5" fill={dotHex} opacity="0.82" />
    </svg>
  );
};

interface PhotoWithCornerWishProps {
  questionnaireId?: string;
  photoSrc?: string;
  livePhotoDataUrl?: string;
  parentName: string;
  vignetteParentName?: string;
  relation?: string;
  vignetteRelation?: string;
  babyName: string;
  gender: BabyGender;
  splitGenders?: [BabyGender, BabyGender];
  familyWish: string;
  wishCorner?: WishCornerPosition;
  compact?: boolean;
  animateInHistory?: boolean;
  createdAtIso?: string;
  onCloseVignette?: () => void;
  onRetakeVignette?: () => void;
  showDownloadButton?: boolean;
}

interface FullReadyMadeVignetteStageProps {
  questionnaireId?: string;
  photoSrc?: string;
  effectiveSrc: string;
  livePhotoDataUrl?: string;
  parentName: string;
  gender: BabyGender;
  isSplit: boolean;
  leftIsBoy: boolean;
  isBoy: boolean;
  compact: boolean;
  animateInHistory?: boolean;
  hasRecordedLive: boolean;
  retakeOrCloseHandler?: () => void;
  showDownloadButton: boolean;
  isExportingVideo: boolean;
  onDownloadVideo: (e: React.MouseEvent) => void;
}

const FullReadyMadeVignetteStage: React.FC<FullReadyMadeVignetteStageProps> = React.memo(({
  questionnaireId,
  photoSrc,
  effectiveSrc,
  livePhotoDataUrl,
  parentName,
  gender,
  isSplit,
  leftIsBoy,
  isBoy,
  compact,
  hasRecordedLive,
  retakeOrCloseHandler,
  showDownloadButton,
  isExportingVideo,
  onDownloadVideo,
}) => {
  const playbackId = useId();
  const [videoPlaybackError, setVideoPlaybackError] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const {
    resolvedSrc: resolvedVideoSrc,
    forceFallbackRaw,
    recoverFromFirestore,
  } = useOptimizedVideoBlobSrc(livePhotoDataUrl, questionnaireId);
  const inlineVideoRef = useRef<HTMLVideoElement | null>(null);
  const isAllowedToPlayRef = useRef<boolean>(false);

  const configureVideoAttributes = useCallback((vid: HTMLVideoElement | null) => {
    if (!vid) return;
    vid.defaultMuted = true;
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.disablePictureInPicture = true;
    vid.setAttribute('muted', '');
    vid.setAttribute('playsinline', '');
    vid.setAttribute('webkit-playsinline', '');
    if (vid.readyState >= 2) {
      setIsVideoReady(true);
    }
  }, []);

  const handleInlineVideoRef = useCallback(
    (node: HTMLVideoElement | null) => {
      inlineVideoRef.current = node;
      if (node) {
        configureVideoAttributes(node);
      }
    },
    [configureVideoAttributes]
  );

  useEffect(() => {
    setVideoPlaybackError(false);
    if (!livePhotoDataUrl) {
      setIsVideoReady(false);
    }
  }, [livePhotoDataUrl]);

  const [imgLoadError, setImgLoadError] = useState(false);

  useEffect(() => {
    setImgLoadError(false);
  }, [photoSrc, effectiveSrc]);

  const syncSmoothLoopOpacity = useCallback((vid: HTMLVideoElement | null) => {
    if (!vid) return;
    vid.style.opacity = '1';
  }, []);

  useEffect(() => {
    const vid = inlineVideoRef.current;
    if (!resolvedVideoSrc || !vid) return;

    const startPlayback = () => {
      isAllowedToPlayRef.current = true;
      const currentVid = inlineVideoRef.current;
      if (!currentVid) return;
      configureVideoAttributes(currentVid);
      if (currentVid.paused) {
        currentVid.play().catch(() => {});
      }
    };

    const pausePlayback = () => {
      isAllowedToPlayRef.current = false;
      const currentVid = inlineVideoRef.current;
      if (currentVid && !currentVid.paused) {
        currentVid.pause();
      }
    };

    globalVignettePlaybackCoordinator.register(playbackId, startPlayback, pausePlayback);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            globalVignettePlaybackCoordinator.setVisibility(
              playbackId,
              entry.isIntersecting,
              entry.intersectionRatio
            );
          }
        },
        { rootMargin: '0px', threshold: 0.15 }
      );
      observer.observe(vid);
    } else {
      globalVignettePlaybackCoordinator.setVisibility(playbackId, true, 1);
    }

    return () => {
      observer?.disconnect();
      globalVignettePlaybackCoordinator.unregister(playbackId);
    };
  }, [resolvedVideoSrc, playbackId, configureVideoAttributes]);

  const isValidVideoSrc = isPlayableVignetteVideoSrc(resolvedVideoSrc, videoPlaybackError);

  const safeImgSrc = imgLoadError
    ? createSampleGuestPortraitDataUrl(parentName, 'Малыш', gender)
    : photoSrc || effectiveSrc;

  return (
    <div
      data-testid="photo-with-corner-wish"
      data-full-vignette-mode="true"
      data-gender-theme={isSplit ? 'split' : gender}
      className={`relative mx-auto w-full select-none rounded-[24px] sm:rounded-[26px] p-1.5 sm:p-2 shadow-xs border-2 border-white ${
        isSplit
          ? leftIsBoy
            ? 'bg-gradient-to-r from-[#E3F4FF] via-[#F3EDF9] to-[#FFE8F3]'
            : 'bg-gradient-to-r from-[#FFE8F3] via-[#F3EDF9] to-[#E3F4FF]'
          : isBoy
            ? 'bg-[#E3F4FF]'
            : 'bg-[#FFE8F3]'
      } ${compact ? 'max-w-[295px] sm:max-w-[330px]' : 'max-w-[440px] sm:max-w-[500px]'}`}
    >
      {hasRecordedLive ? (
        <div
          data-testid="full-vignette-dashed-frame"
          data-dashed-border-theme={isSplit ? 'blue-pink-gradient' : isBoy ? 'blue' : 'pink'}
          className={`relative w-full rounded-[22px] sm:rounded-[24px] p-1 ${
            isSplit
              ? 'border-0'
              : isBoy
                ? 'border-[2px] border-dashed border-[#6AB5E8]'
                : 'border-[2px] border-dashed border-[#EA84AE]'
          }`}
        >
          {isSplit && (
            <SplitBluePinkDashedRect
              leftIsBoy={leftIsBoy}
              rightIsBoy={!leftIsBoy}
              rx={21}
              testId="split-blue-pink-full-vignette-dashed-rect"
            />
          )}
          <div
            data-testid="full-vignette-video-card"
            style={GPU_LAYER_STYLE}
            onClick={
              retakeOrCloseHandler
                ? (e) => {
                    e.stopPropagation();
                    retakeOrCloseHandler();
                  }
                : undefined
            }
            title={retakeOrCloseHandler ? 'Нажмите, чтобы заменить готовую видео-виньетку' : undefined}
            className={`relative w-full rounded-[18px] sm:rounded-[20px] overflow-hidden bg-white ${
              retakeOrCloseHandler ? 'cursor-pointer' : ''
            }`}
          >
          <img
            data-testid="guest-live-photo-image"
            src={safeImgSrc}
            onError={() => {
              if (!imgLoadError) setImgLoadError(true);
            }}
            alt={`Готовая видео-виньетка — ${parentName || 'Гость'}`}
            referrerPolicy="no-referrer"
            className="w-full h-auto block object-cover scale-[1.016] rounded-[18px] sm:rounded-[20px]"
          />

          {isValidVideoSrc && (
            <video
              key={resolvedVideoSrc}
              ref={handleInlineVideoRef}
              data-testid="guest-live-photo-video"
              data-video-ready={isVideoReady ? 'true' : 'false'}
              src={resolvedVideoSrc}
              poster={safeImgSrc}
              loop
              muted
              playsInline
              disablePictureInPicture
              preload="metadata"
              style={{
                transform: 'translateZ(0) scale(1.016)',
                willChange: 'transform',
                opacity: isVideoReady ? 1 : 0,
              }}
              onError={() => {
                if (
                  livePhotoDataUrl &&
                  resolvedVideoSrc !== livePhotoDataUrl &&
                  livePhotoDataUrl.startsWith('data:')
                ) {
                  forceFallbackRaw();
                  return;
                }
                void recoverFromFirestore().then((recovered) => {
                  if (!recovered) {
                    setVideoPlaybackError(true);
                    setIsVideoReady(false);
                  }
                });
              }}
              onLoadedMetadata={(e) => {
                configureVideoAttributes(e.currentTarget);
                if (isAllowedToPlayRef.current && e.currentTarget.paused) {
                  e.currentTarget.play().catch(() => {});
                }
              }}
              onLoadedData={(e) => {
                setIsVideoReady(true);
                if (isAllowedToPlayRef.current && e.currentTarget.paused) {
                  e.currentTarget.play().catch(() => {});
                }
              }}
              onCanPlay={(e) => {
                setIsVideoReady(true);
                if (isAllowedToPlayRef.current && e.currentTarget.paused) {
                  e.currentTarget.play().catch(() => {});
                }
              }}
              onPlaying={(e) => {
                setIsVideoReady(true);
                syncSmoothLoopOpacity(e.currentTarget);
              }}
              onTimeUpdate={(e) => {
                if (!isVideoReady) {
                  setIsVideoReady(true);
                }
                syncSmoothLoopOpacity(e.currentTarget);
              }}
              onEnded={(e) => {
                if (!isAllowedToPlayRef.current) return;
                const vid = e.currentTarget;
                vid.currentTime = 0;
                vid.play().catch(() => {});
              }}
              className="absolute inset-0 w-full h-full object-cover rounded-[18px] sm:rounded-[20px] z-10 transition-opacity duration-100"
            />
          )}
          </div>
        </div>
      ) : (
        <div
          data-testid="full-vignette-upload-placeholder"
          role={retakeOrCloseHandler ? 'button' : undefined}
          tabIndex={retakeOrCloseHandler ? 0 : undefined}
          onClick={() => retakeOrCloseHandler?.()}
          onKeyDown={(e) => {
            if (retakeOrCloseHandler && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              retakeOrCloseHandler();
            }
          }}
          className="relative w-full min-h-[340px] sm:min-h-[370px] rounded-[20px] sm:rounded-[22px] border-2 border-dashed border-[#7CC6F2] bg-gradient-to-b from-[#F2FAFF] via-[#FFFDFE] to-[#FFF2F8] p-5 flex flex-col items-center justify-center text-center gap-3 cursor-pointer hover:border-[#2E86DE] transition-colors"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#E1F3FF] via-white to-[#FFE8F3] border-2 border-white shadow-xs flex items-center justify-center text-[#2E86DE]">
            <Film className="w-8 h-8 text-[#D81B60]" />
          </div>
          <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10.5px] font-extrabold bg-gradient-to-r from-[#2E86DE] to-[#D84378] text-white shadow-2xs">
            <Sparkles className="w-3 h-3 text-[#FDE047]" />
            <span>Готовая видео-виньетка целиком</span>
          </div>
          <p className="font-display text-sm sm:text-base font-extrabold text-[#3A3244] leading-snug max-w-[260px]">
            Загрузить готовую видео-виньетку (вместе с обрамлением и пожеланием)
          </p>
          <p className="text-[11.5px] font-semibold text-[#6E677A] leading-relaxed max-w-[260px]">
            Нажмите сюда, чтобы выбрать из галереи уже готовую видео-виньетку целиком вместо кружка
          </p>
          <span className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-[#1E6091] bg-white border border-[#7CC6F2] shadow-2xs">
            <Upload className="w-3.5 h-3.5 text-[#2E86DE]" />
            <span>Выбрать готовую виньетку из галереи</span>
          </span>
        </div>
      )}

      {showDownloadButton && (
        <div className="pt-2 pb-0.5 px-1.5 flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            data-testid="vignette-inline-video-download-btn"
            onClick={onDownloadVideo}
            disabled={isExportingVideo}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full font-extrabold text-[10.5px] bg-white text-[#AD3967] hover:bg-[#FFF0F6] border border-[#F497B6] shadow-xs cursor-pointer shrink-0"
          >
            <Film className="w-3.5 h-3.5 text-[#D84378]" />
            <span>
              {isExportingVideo ? 'Скачиваем видео...' : 'Скачать видео-виньетку'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
});

export const PhotoWithCornerWish: React.FC<PhotoWithCornerWishProps> = React.memo(({
  questionnaireId,
  photoSrc,
  livePhotoDataUrl,
  parentName,
  vignetteParentName,
  relation,
  vignetteRelation,
  babyName,
  gender,
  splitGenders,
  familyWish,
  wishCorner = 'bottom-right',
  compact = false,
  animateInHistory = false,
  createdAtIso,
  onCloseVignette,
  onRetakeVignette,
  showDownloadButton = false,
}) => {
  const [isExportingVideo, setIsExportingVideo] = useState(false);

  const effectiveSrc =
    photoSrc || createSampleGuestPortraitDataUrl(parentName, babyName, gender, splitGenders);
  const isBoy = gender === 'boy';
  const isSplit = isSplitGenderVignette(splitGenders);
  const leftIsBoy = isSplit && splitGenders ? splitGenders[0] === 'boy' : isBoy;
  const rightIsBoy = isSplit && splitGenders ? splitGenders[1] === 'boy' : isBoy;
  const hasRecordedLive = Boolean(photoSrc || livePhotoDataUrl);
  const effectiveVignetteRelation = vignetteRelation || relation;
  const effectiveVignetteParentName = vignetteParentName || parentName;
  const formattedDateBadge = formatVignetteDateBadge(createdAtIso);

  // When two participants' gender predictions differ, display "МАЛЫШ(КА) ДРУМОВ(А)"
  const babyFullTitle = isSplit
    ? formatVignetteBabyTitle(gender, splitGenders, true)
    : isBoy
      ? 'Малыш Друмов ★'
      : 'Малышка Друмова ♛';

  // Vignette guest signature ("С любовью, Папа", "С любовью, Папа и Мама", or "Друзья семьи (Имя1 и Имя2)")
  const guestFullSignature = formatVignetteSignature(
    effectiveVignetteParentName,
    effectiveVignetteRelation
  );
  const signatureSplit = splitTextWithParensToSecondLine(
    `С любовью, ${guestFullSignature}`
  );

  const handleDownloadVideo = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isExportingVideo) return;
    setIsExportingVideo(true);
    try {
      if (
        shouldRenderReadyMadeFullVignette(wishCorner, photoSrc, livePhotoDataUrl) &&
        (livePhotoDataUrl || questionnaireId)
      ) {
        await downloadSingleVideoFile(
          livePhotoDataUrl || '',
          `${effectiveVignetteParentName || 'vignette'}_vignette`,
          questionnaireId
        );
      } else {
        await downloadVignetteCompositeVideo({
          questionnaireId,
          photoDataUrl: photoSrc,
          livePhotoDataUrl,
          parentName: effectiveVignetteParentName,
          relation: effectiveVignetteRelation,
          babyName,
          gender,
          splitGenders,
          familyWish,
          wishCorner,
          createdAtIso,
        });
      }
    } catch (err) {
      console.error('Vignette video export failed:', err);
    } finally {
      setIsExportingVideo(false);
    }
  }, [
    questionnaireId,
    isExportingVideo,
    photoSrc,
    livePhotoDataUrl,
    effectiveVignetteParentName,
    effectiveVignetteRelation,
    babyName,
    gender,
    splitGenders,
    familyWish,
    wishCorner,
    createdAtIso,
  ]);

  const wishCardElement = (
    <div className="relative z-20 w-full pt-3 sm:pt-4">
      <div
        data-testid="corner-wish-overlay"
        className={`relative w-full mx-auto rounded-[20px] p-1 shadow-xs border-2 border-white transition-colors duration-200 ${
          isSplit
            ? leftIsBoy
              ? 'bg-gradient-to-r from-[#F0F9FF]/98 via-[#FFFDFEFF]/98 to-[#FFF2F8]/98'
              : 'bg-gradient-to-r from-[#FFF2F8]/98 via-[#FFFDFEFF]/98 to-[#F0F9FF]/98'
            : isBoy
              ? 'bg-gradient-to-b from-[#F0F9FF]/98 via-[#F9FDFF]/98 to-[#EAF6FF]/98'
              : 'bg-gradient-to-b from-[#FFF5FA]/98 via-[#FFFDFE]/98 to-[#FFF0F7]/98'
        }`}
      >
        <div className="flex justify-center -mt-3.5 mb-1 relative z-20 px-2">
          <div
            data-testid="vignette-baby-title-pill"
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full border-2 border-white shadow-[0_4px_12px_rgba(63,57,71,0.12)] text-center max-w-full ${
              isSplit
                ? leftIsBoy
                  ? 'bg-gradient-to-r from-[#4B97D6] via-[#A77BB9] to-[#DF6695] text-white'
                  : 'bg-gradient-to-r from-[#DF6695] via-[#A77BB9] to-[#4B97D6] text-white'
                : isBoy
                  ? 'bg-gradient-to-r from-[#4B97D6] via-[#6EB3EC] to-[#4B97D6] text-white'
                  : 'bg-gradient-to-r from-[#DF6695] via-[#F088B0] to-[#DF6695] text-white'
            }`}
          >
            <span className="text-[9.5px] sm:text-[11px] font-extrabold uppercase tracking-[0.05em] leading-tight truncate">
              {babyFullTitle}
            </span>
          </div>
        </div>

        <div
          data-testid="wish-inner-dashed-frame"
          data-dashed-border-theme={isSplit ? 'blue-pink-gradient' : isBoy ? 'blue' : 'pink'}
          className={`relative rounded-[16px] px-2.5 sm:px-4 pt-2 pb-2.5 text-center flex flex-col items-center gap-1.5 ${
            isSplit
              ? 'border-0'
              : isBoy
                ? 'border-[1.5px] border-dashed border-[#74BBE8]/85'
                : 'border-[1.5px] border-dashed border-[#EE88B0]/85'
          }`}
        >
          {isSplit && (
            <SplitBluePinkDashedRect
              leftIsBoy={leftIsBoy}
              rightIsBoy={rightIsBoy}
              rx={15}
              testId="split-blue-pink-wish-dashed-rect"
            />
          )}
          <span
            aria-hidden="true"
            className={`absolute top-1.5 left-2.5 text-[10px] select-none ${
              leftIsBoy ? 'text-[#6AB5E8]' : 'text-[#EA84AE]'
            }`}
          >
            ✦
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1.5 right-2.5 text-[10px] select-none ${
              rightIsBoy ? 'text-[#6AB5E8]' : 'text-[#EA84AE]'
            }`}
          >
            ✦
          </span>

          <div className="flex items-center justify-center gap-2 opacity-95">
            <span
              aria-hidden="true"
              className={`h-[1px] w-5 sm:w-6 rounded-full ${
                leftIsBoy ? 'bg-[#89CFF8]' : 'bg-[#F4A6C1]'
              }`}
            />
            <MiniBabyCollageAccents isBoy={isBoy} isSplit={isSplit} />
            <span
              aria-hidden="true"
              className={`h-[1px] w-5 sm:w-6 rounded-full ${
                rightIsBoy ? 'bg-[#89CFF8]' : 'bg-[#F4A6C1]'
              }`}
            />
          </div>

          <p
            data-testid="vignette-wish-text"
            className="font-wish font-bold text-[#322B3C] text-[14.5px] sm:text-[17px] leading-[1.3] tracking-[0.01em] text-center max-w-[96%] mx-auto break-words"
          >
            {familyWish.trim() ? (
              `«${familyWish.trim()}»`
            ) : (
              <span className="text-[#4E465B]">
                «Пусть этот мир окружит тебя безграничной любовью и самой счастливой судьбой!»
              </span>
            )}
          </p>

          <div
            data-testid="vignette-guest-signature"
            className={`mt-0.5 inline-flex flex-col items-center justify-center px-4 sm:px-5 py-1.5 rounded-2xl text-[11px] sm:text-[12.5px] font-extrabold tracking-wide border shadow-2xs text-center leading-tight max-w-full ${
              isSplit
                ? leftIsBoy
                  ? 'bg-gradient-to-r from-[#EAF6FF] via-white to-[#FFF0F7] border-[#C5B4E6] text-[#45345C]'
                  : 'bg-gradient-to-r from-[#FFF0F7] via-white to-[#EAF6FF] border-[#C5B4E6] text-[#45345C]'
                : isBoy
                  ? 'bg-[#EAF6FF] border-[#89CFF8] text-[#1D5E8F]'
                  : 'bg-[#FFF0F7] border-[#F4A6C1] text-[#A23561]'
            }`}
          >
            <span className="block text-center break-words">{signatureSplit.mainText}</span>
            {signatureSplit.parensText && (
              <span
                data-testid="vignette-guest-signature-parens"
                className="block text-center mt-0.5 text-[10.5px] sm:text-[12px] font-extrabold opacity-95"
              >
                {signatureSplit.parensText}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const retakeOrCloseHandler = onRetakeVignette || onCloseVignette;

  if (shouldRenderReadyMadeFullVignette(wishCorner, photoSrc, livePhotoDataUrl)) {
    return (
      <FullReadyMadeVignetteStage
        questionnaireId={questionnaireId}
        photoSrc={photoSrc}
        effectiveSrc={effectiveSrc}
        livePhotoDataUrl={livePhotoDataUrl}
        parentName={effectiveVignetteParentName}
        gender={gender}
        isSplit={isSplit}
        leftIsBoy={leftIsBoy}
        isBoy={isBoy}
        compact={compact}
        animateInHistory={animateInHistory}
        hasRecordedLive={hasRecordedLive}
        retakeOrCloseHandler={retakeOrCloseHandler}
        showDownloadButton={showDownloadButton}
        isExportingVideo={isExportingVideo}
        onDownloadVideo={handleDownloadVideo}
      />
    );
  }

  const splitBackgroundStyle = isSplit
    ? {
        backgroundImage: leftIsBoy
          ? `linear-gradient(90deg, rgba(196, 232, 255, 0.88) 0%, rgba(218, 240, 255, 0.90) 42%, rgba(255, 224, 240, 0.90) 58%, rgba(255, 206, 231, 0.88) 100%), url('${NURSERY_BG_SRC}')`
          : `linear-gradient(90deg, rgba(255, 206, 231, 0.88) 0%, rgba(255, 224, 240, 0.90) 42%, rgba(218, 240, 255, 0.90) 58%, rgba(196, 232, 255, 0.88) 100%), url('${NURSERY_BG_SRC}')`,
        backgroundRepeat: 'no-repeat, no-repeat',
        backgroundSize: '100% 100%, cover',
        backgroundPosition: 'center, center',
      }
    : {
        backgroundImage: isBoy
          ? `linear-gradient(180deg, rgba(196, 232, 255, 0.86) 0%, rgba(224, 243, 255, 0.91) 60%, rgba(240, 250, 255, 0.95) 100%), url('${NURSERY_BG_SRC}')`
          : `linear-gradient(180deg, rgba(255, 206, 231, 0.86) 0%, rgba(255, 228, 242, 0.91) 60%, rgba(255, 244, 250, 0.95) 100%), url('${NURSERY_BG_SRC}')`,
        backgroundRepeat: 'no-repeat, no-repeat',
        backgroundSize: '100% 100%, cover',
        backgroundPosition: 'center, center',
      };

  return (
    <div
      data-testid="photo-with-corner-wish"
      data-gender-theme={isSplit ? 'split' : gender}
      data-split-left={isSplit ? (leftIsBoy ? 'boy' : 'girl') : undefined}
      data-split-right={isSplit ? (rightIsBoy ? 'boy' : 'girl') : undefined}
      className={`relative mx-auto w-full select-none rounded-[24px] sm:rounded-[26px] p-1.5 sm:p-2.5 shadow-xs border-2 border-white ${
        isSplit
          ? leftIsBoy
            ? 'bg-gradient-to-r from-[#E3F4FF] via-[#F3EDF9] to-[#FFE8F3]'
            : 'bg-gradient-to-r from-[#FFE8F3] via-[#F3EDF9] to-[#E3F4FF]'
          : isBoy
            ? 'bg-[#E3F4FF]'
            : 'bg-[#FFE8F3]'
      } ${compact ? 'max-w-[295px] sm:max-w-[330px]' : 'max-w-[440px] sm:max-w-[500px]'}`}
    >
      {/* Inner Stitched Collage Frame */}
      <div
        data-testid="vignette-outer-dashed-frame"
        data-dashed-border-theme={isSplit ? 'blue-pink-gradient' : isBoy ? 'blue' : 'pink'}
        className={`relative rounded-[20px] sm:rounded-[22px] p-1 sm:p-1.5 ${
          isSplit
            ? leftIsBoy
              ? 'border-0 bg-gradient-to-r from-[#CEE9FF] via-[#EFE7FA] to-[#FFD8EA]'
              : 'border-0 bg-gradient-to-r from-[#FFD8EA] via-[#EFE7FA] to-[#CEE9FF]'
            : isBoy
              ? 'border-[1.5px] border-dashed border-[#6AB5E8] bg-gradient-to-b from-[#CEE9FF] to-[#EAF6FF]'
              : 'border-[1.5px] border-dashed border-[#EA84AE] bg-gradient-to-b from-[#FFD8EA] to-[#FFF0F7]'
        }`}
      >
        {isSplit && (
          <SplitBluePinkDashedRect
            leftIsBoy={leftIsBoy}
            rightIsBoy={rightIsBoy}
            rx={20}
            testId="split-blue-pink-outer-dashed-rect"
          />
        )}
        <div
          style={splitBackgroundStyle}
          className="relative w-full rounded-[16px] sm:rounded-[18px] overflow-hidden p-2 sm:p-3 flex flex-col justify-between gap-0.5 sm:gap-1"
        >
          {/* Row 1: Top Header with Emblem & Retake Control */}
          <div className="relative z-30 flex items-center justify-between gap-1 flex-wrap">
            <div
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border shadow-2xs ${
                leftIsBoy
                  ? 'bg-[#E3F4FF]/95 border-[#89CFF8] text-[#266594]'
                  : 'bg-[#FFEBF4]/95 border-[#F4A6C1] text-[#AD426D]'
              }`}
            >
              <img
                src={PARTY_EMBLEM_SRC}
                alt="Drumov's party"
                referrerPolicy="no-referrer"
                className="w-4 h-4 object-contain"
              />
              <span className="text-[9px] sm:text-[9.5px] font-extrabold tracking-wide">
                Drumov’s party
              </span>
            </div>

            <div className="flex items-center gap-1">
              {retakeOrCloseHandler ? (
                <button
                  type="button"
                  data-testid="vignette-retake-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    retakeOrCloseHandler();
                  }}
                  aria-label="Записать Ваш Live ещё раз"
                  title="Записать Ваш Live ещё раз"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9.5px] sm:text-[10px] font-extrabold bg-white text-[#C8376D] hover:bg-[#FFF0F6] border border-[#F4A6C1] shadow-xs cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 stroke-[2.5]" />
                  <span>Ещё раз</span>
                </button>
              ) : (
                <div
                  data-testid="vignette-recorded-date-badge"
                  className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full border shadow-2xs ${
                    rightIsBoy
                      ? 'bg-white/95 border-[#89CFF8] text-[#266594]'
                      : 'bg-white/95 border-[#F4A6C1] text-[#AD426D]'
                  }`}
                >
                  <span className="font-wish text-[12.5px] sm:text-[13.5px] font-bold tracking-wide leading-none py-0.5">
                    {formattedDateBadge}
                  </span>
                </div>
              )}
            </div>
          </div>

          {wishCorner === 'top-right' && wishCardElement}

          <GenderPhotoStageWithManyToys
            questionnaireId={questionnaireId}
            isBoy={isBoy}
            splitGenders={splitGenders}
            effectiveSrc={effectiveSrc}
            livePhotoDataUrl={livePhotoDataUrl}
            parentName={parentName}
            compact={compact}
            hasRecordedLive={hasRecordedLive}
            animateInHistory={animateInHistory}
            onRecordLiveClick={onRetakeVignette}
          />

          {wishCorner !== 'top-right' && wishCardElement}
        </div>

        {/* Download Video Action Strip ONLY */}
        {showDownloadButton && (
          <div className="pt-2 pb-0.5 px-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              data-testid="vignette-inline-video-download-btn"
              onClick={handleDownloadVideo}
              disabled={isExportingVideo}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full font-extrabold text-[10.5px] bg-white text-[#AD3967] hover:bg-[#FFF0F6] border border-[#F497B6] shadow-xs cursor-pointer shrink-0"
            >
              <Film className="w-3.5 h-3.5 text-[#D84378]" />
              <span>
                {isExportingVideo ? 'Создаём видео (5с)...' : 'Скачать видео-виньетку'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

interface PhotoWishStudioProps {
  photoDataUrl?: string;
  livePhotoDataUrl?: string;
  onChangePhoto: (nextDataUrl: string | undefined, nextLiveVideoUrl?: string | undefined) => void;
  onRecordingStateChange?: (isRecordingActive: boolean, isFinalizing?: boolean) => void;
  wishCorner: WishCornerPosition;
  onChangeWishCorner: (corner: WishCornerPosition) => void;
  parentName: string;
  relation?: string;
  babyName: string;
  gender: BabyGender;
  splitGenders?: [BabyGender, BabyGender];
  familyWish: string;
  createdAtIso?: string;
  allowGalleryUpload?: boolean;
  errorMessage?: string;
}

type CameraCapturePhase = 'idle' | 'prep_countdown' | 'recording';

export async function extractVideoCoverAndDataUrl(
  file: File,
  mode: 'full-vignette' | 'circle'
): Promise<{ coverDataUrl: string; videoDataUrl: string; blobUrl: string } | null> {
  const blobUrl = URL.createObjectURL(file);
  registerRecordedMediaBlob(blobUrl, file);
  const tempVid = document.createElement('video');
  tempVid.muted = true;
  tempVid.playsInline = true;
  tempVid.disablePictureInPicture = true;
  tempVid.preload = 'auto';
  tempVid.src = blobUrl;

  try {
    await Promise.race([
      new Promise<void>((res, rej) => {
        tempVid.onloadeddata = () => res();
        tempVid.oncanplay = () => res();
        tempVid.onerror = () => rej(new Error('video load error'));
      }),
      new Promise<void>((res) => setTimeout(res, 3500)),
    ]);

    const coverDataUrl =
      (await extractBestCoverFromVideoElement(tempVid, mode)) ||
      renderVideoElementFrameDataUrl(tempVid, mode);

    if (!coverDataUrl) {
      return null;
    }

    const videoDataUrl = await new Promise<string>((resolve) => {
      try {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
            VIDEO_DATA_URL_BLOB_CACHE.set(reader.result, blobUrl);
            resolve(reader.result);
          } else {
            resolve(blobUrl);
          }
        };
        reader.onerror = () => resolve(blobUrl);
        reader.readAsDataURL(file);
      } catch {
        resolve(blobUrl);
      }
    });

    return {
      coverDataUrl,
      videoDataUrl,
      blobUrl,
    };
  } catch {
    return null;
  }
}

export const PhotoWishStudio: React.FC<PhotoWishStudioProps> = ({
  photoDataUrl,
  livePhotoDataUrl,
  onChangePhoto,
  onRecordingStateChange,
  wishCorner,
  onChangeWishCorner,
  parentName,
  relation,
  babyName,
  gender,
  splitGenders,
  familyWish,
  createdAtIso,
  allowGalleryUpload = false,
  errorMessage,
}) => {
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [capturePhase, setCapturePhase] = useState<CameraCapturePhase>('idle');
  const [prepSecondsLeft, setPrepSecondsLeft] = useState<number>(LIVE_PREP_COUNTDOWN_SECONDS);
  const [secondsLeft, setSecondsLeft] = useState<number>(LIVE_PHOTO_DURATION_SECONDS);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [localLiveBlobUrl, setLocalLiveBlobUrl] = useState<string | undefined>(undefined);
  const [isSavingLiveVideo, setIsSavingLiveVideo] = useState(false);
  const [isFinalizingCapture, setIsFinalizingCapture] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const nativeVideoInputRef = useRef<HTMLInputElement | null>(null);
  const galleryVideoInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const pendingCoverFrameRef = useRef<string | undefined>(undefined);
  const cancelCaptureRef = useRef<(() => void) | null>(null);
  const prepIntervalRef = useRef<number | null>(null);
  const prepTimeoutRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const frameSampleIntervalRef = useRef<number | null>(null);

  const onRecordingStateChangeRef = useRef(onRecordingStateChange);
  onRecordingStateChangeRef.current = onRecordingStateChange;

  useEffect(() => {
    onRecordingStateChangeRef.current?.(
      isCameraOpen || capturePhase !== 'idle' || isFinalizingCapture || isSavingLiveVideo,
      isFinalizingCapture || isSavingLiveVideo
    );
  }, [isCameraOpen, capturePhase, isFinalizingCapture, isSavingLiveVideo]);

  const attachCameraPreviewRef = useCallback((node: HTMLVideoElement | null) => {
    videoRef.current = node;
    if (node && streamRef.current) {
      node.defaultMuted = true;
      node.muted = true;
      node.playsInline = true;
      node.disablePictureInPicture = true;
      node.setAttribute('muted', '');
      node.setAttribute('playsinline', 'true');
      node.setAttribute('webkit-playsinline', 'true');
      if (node.srcObject !== streamRef.current) {
        node.srcObject = streamRef.current;
      }
      node.play().catch(() => {});
    }
  }, []);

  const clearRecordingTimers = () => {
    if (prepIntervalRef.current !== null) {
      window.clearInterval(prepIntervalRef.current);
      prepIntervalRef.current = null;
    }
    if (prepTimeoutRef.current !== null) {
      window.clearTimeout(prepTimeoutRef.current);
      prepTimeoutRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (frameSampleIntervalRef.current !== null) {
      window.clearInterval(frameSampleIntervalRef.current);
      frameSampleIntervalRef.current = null;
    }
  };

  const stopCameraStream = () => {
    clearRecordingTimers();
    cancelCaptureRef.current?.();
    cancelCaptureRef.current = null;
    triggerFinalizeRef.current = null;
    recordedChunksRef.current = [];
    const activeRec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (activeRec) {
      activeRec.ondataavailable = null;
      activeRec.onstart = null;
      activeRec.onstop = null;
      activeRec.onerror = null;
      if (activeRec.state !== 'inactive') {
        try {
          activeRec.stop();
        } catch {
          // ignore
        }
      }
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setIsFinalizingCapture(false);
    setIsSavingLiveVideo(false);
    setCapturePhase('idle');
    setPrepSecondsLeft(LIVE_PREP_COUNTDOWN_SECONDS);
    setSecondsLeft(LIVE_PHOTO_DURATION_SECONDS);
    setIsCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      clearRecordingTimers();
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  // Attach camera stream to videoRef once when camera opens without re-attaching on countdown state re-renders
  useEffect(() => {
    if (isCameraOpen && videoRef.current && streamRef.current) {
      const vid = videoRef.current;
      vid.defaultMuted = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.disablePictureInPicture = true;
      if (vid.srcObject !== streamRef.current) {
        vid.srcObject = streamRef.current;
      }
      vid.play().catch(() => {});
    }
  }, [isCameraOpen]);

  const captureVideoElementFrameAsDataUrl = (video: HTMLVideoElement | null): string | undefined => {
    if (!video || !video.videoWidth || !video.videoHeight || video.readyState < 2) {
      return undefined;
    }
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const size = 360;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return undefined;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const sSize = Math.min(vw, vh);
    const sx = (vw - sSize) / 2;
    const sy = (vh - sSize) / 2;
    ctx.drawImage(video, sx, sy, sSize, sSize, 0, 0, size, size);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    if (dataUrl.length > 75_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    return dataUrl;
  };

  const captureFullVignetteFrameAsDataUrl = (
    video: HTMLVideoElement | null
  ): string | undefined => {
    if (!video || !video.videoWidth || !video.videoHeight || video.readyState < 2) {
      return undefined;
    }
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const targetW = 360;
    const targetH = Math.max(240, Math.min(540, Math.round((targetW * vh) / vw)));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return undefined;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, 0, 0, vw, vh, 0, 0, targetW, targetH);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    if (dataUrl.length > 75_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    return dataUrl;
  };

  const captureCurrentVideoFrameAsDataUrl = (): string | undefined => {
    return captureVideoElementFrameAsDataUrl(videoRef.current);
  };

  const createSafeMediaRecorder = (targetStream: MediaStream): MediaRecorder | null => {
    return createOptimizedMediaRecorder(targetStream);
  };

  const onChangePhotoRef = useRef(onChangePhoto);
  onChangePhotoRef.current = onChangePhoto;
  const triggerFinalizeRef = useRef<(() => void) | null>(null);

  const commitRecordedVideoBlob = (blob: Blob, finalCover: string) => {
    const finalizeBlobCommit = (resolvedBlob: Blob) => {
      const liveVideoUrl = URL.createObjectURL(resolvedBlob);
      registerRecordedMediaBlob(liveVideoUrl, resolvedBlob);
      setLocalLiveBlobUrl(liveVideoUrl);
      onChangePhotoRef.current(finalCover, liveVideoUrl);
      setIsFinalizingCapture(false);

      setIsSavingLiveVideo(true);
      window.setTimeout(() => {
        try {
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
              VIDEO_DATA_URL_BLOB_CACHE.set(reader.result, liveVideoUrl);
              onChangePhotoRef.current(finalCover, reader.result);
            }
            setIsSavingLiveVideo(false);
          };
          reader.onerror = () => {
            setIsSavingLiveVideo(false);
          };
          reader.readAsDataURL(resolvedBlob);
        } catch {
          setIsSavingLiveVideo(false);
        }
      }, 0);
    };

    if ((blob.type || '').toLowerCase().includes('webm')) {
      void Promise.race([
        fixWebmDuration(blob, TARGET_VIGNETTE_DURATION_MS).catch(() => blob),
        new Promise<Blob>((resolve) => {
          window.setTimeout(() => resolve(blob), 2500);
        }),
      ]).then(finalizeBlobCommit);
    } else {
      finalizeBlobCommit(blob);
    }
  };

  /**
   * Starts recording raw camera MediaStream directly (zero CPU canvas cropping)
   * with encoder warmup & codec-fallback timing compensation so the encoded video
   * reliably spans >= 5.0 seconds while displaying a 5 -> 4 -> 3 -> 2 -> 1 countdown.
   */
  const startFiveSecondLiveEmotionCapture = (stream: MediaStream) => {
    clearRecordingTimers();
    recordedChunksRef.current = [];
    setCapturePhase('recording');
    setSecondsLeft(LIVE_PHOTO_DURATION_SECONDS);

    pendingCoverFrameRef.current = undefined;
    let bestCapturedScore = -1;
    const captureScoredCandidate = (elapsedFraction: number) => {
      const vid = videoRef.current;
      if (!vid || vid.readyState < 2 || vid.videoWidth <= 0 || vid.videoHeight <= 0) return;
      const score = scoreVideoElementFrame(vid, elapsedFraction);
      if (score > bestCapturedScore) {
        const snap = renderVideoElementFrameDataUrl(vid, 'circle');
        if (snap) {
          bestCapturedScore = score;
          pendingCoverFrameRef.current = snap;
        }
      }
    };
    const initialSnap = captureCurrentVideoFrameAsDataUrl();
    if (initialSnap) {
      pendingCoverFrameRef.current = initialSnap;
      if (videoRef.current) {
        bestCapturedScore = scoreVideoElementFrame(videoRef.current, 0.06);
      }
    }
    const captureStartedAtMs = performance.now();
    frameSampleIntervalRef.current = window.setInterval(() => {
      const elapsedMs = performance.now() - captureStartedAtMs;
      if (elapsedMs < 320) return;
      const normPos = Math.min(0.92, elapsedMs / TARGET_VIGNETTE_DURATION_MS);
      captureScoredCandidate(normPos);
    }, 600);

    const hasLiveVideoTrack =
      typeof stream.getVideoTracks === 'function' &&
      stream.getVideoTracks().some((t) => t.readyState === 'live');

    let activeRecorder: MediaRecorder | null = null;
    let recordedMime = 'video/webm';
    let codecFallbackTimer: number | null = null;
    let recorderStartedAtMs = performance.now();
    let firstChunkAtMs: number | null = null;
    let totalRecordedBytes = 0;
    let plannedStopAtMs = computeRequiredStopAtMs({
      recorderStartedAtMs,
      firstChunkAtMs: null,
      targetDurationMs: TARGET_VIGNETTE_DURATION_MS,
      baselineBufferMs: LIVE_RECORD_BASELINE_BUFFER_MS,
      tailMarginMs: LIVE_RECORD_TAIL_MARGIN_MS,
      timesliceMs: LIVE_RECORD_TIMESLICE_MS,
    });
    let finalized = false;
    let cancelled = false;
    let lastShownSecond = LIVE_PHOTO_DURATION_SECONDS;

    cancelCaptureRef.current = () => {
      cancelled = true;
      finalized = true;
      if (codecFallbackTimer !== null) {
        window.clearTimeout(codecFallbackTimer);
        codecFallbackTimer = null;
      }
      if (frameSampleIntervalRef.current !== null) {
        window.clearInterval(frameSampleIntervalRef.current);
        frameSampleIntervalRef.current = null;
      }
    };

    const finalizeCaptureAfterStop = () => {
      if (cancelled) return;
      if (codecFallbackTimer !== null) {
        window.clearTimeout(codecFallbackTimer);
        codecFallbackTimer = null;
      }
      if (frameSampleIntervalRef.current !== null) {
        window.clearInterval(frameSampleIntervalRef.current);
        frameSampleIntervalRef.current = null;
      }
      cancelCaptureRef.current = null;
      const finalCover =
        pendingCoverFrameRef.current ||
        captureCurrentVideoFrameAsDataUrl() ||
        (photoDataUrl && !photoDataUrl.startsWith('data:image/svg+xml')
          ? photoDataUrl
          : createSampleGuestPortraitDataUrl(parentName, babyName, gender, splitGenders));

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }

      const effectiveChunks = recordedChunksRef.current;
      const rawMime = recordedMime.toLowerCase();
      const cleanMime = rawMime.includes('mp4') ? 'video/mp4' : 'video/webm';

      if (effectiveChunks.length > 0) {
        const blob = new Blob(effectiveChunks, { type: cleanMime });
        if (blob.size > 0) {
          commitRecordedVideoBlob(blob, finalCover);
          return;
        }
      }
      setIsFinalizingCapture(false);
      setIsSavingLiveVideo(false);
      setCameraError(
        'Не удалось сохранить 5-секундное видео. Пожалуйста, нажмите «Записать Ваш Live» ещё раз.'
      );
    };

    const triggerFinalizeOnce = () => {
      if (finalized || cancelled) return;
      finalized = true;
      triggerFinalizeRef.current = null;
      finalizeCaptureAfterStop();
    };
    triggerFinalizeRef.current = triggerFinalizeOnce;

    const rescheduleStopTimer = () => {
      if (finalized) return;
      plannedStopAtMs = computeRequiredStopAtMs({
        recorderStartedAtMs,
        firstChunkAtMs,
        targetDurationMs: TARGET_VIGNETTE_DURATION_MS,
        baselineBufferMs: LIVE_RECORD_BASELINE_BUFFER_MS,
        tailMarginMs: LIVE_RECORD_TAIL_MARGIN_MS,
        timesliceMs: LIVE_RECORD_TIMESLICE_MS,
      });
      if (stopTimeoutRef.current !== null) {
        window.clearTimeout(stopTimeoutRef.current);
      }
      const delayMs = Math.max(0, plannedStopAtMs - performance.now());
      stopTimeoutRef.current = window.setTimeout(() => {
        finishLiveEmotionCapture(triggerFinalizeOnce);
      }, delayMs);
    };

    const attachLiveRecorderHandlers = (rec: MediaRecorder, mime: string) => {
      recordedMime = mime || 'video/webm';
      rec.ondataavailable = (evt) => {
        if (mediaRecorderRef.current !== rec) return;
        if (evt.data && evt.data.size > 0) {
          recordedChunksRef.current.push(evt.data);
          totalRecordedBytes += evt.data.size;
          if (firstChunkAtMs === null && totalRecordedBytes >= 256) {
            firstChunkAtMs = performance.now();
            rescheduleStopTimer();
          }
        }
      };
      rec.onstop = () => {
        if (mediaRecorderRef.current === rec || activeRecorder === rec) {
          window.setTimeout(triggerFinalizeOnce, 40);
        }
      };
    };

    if (hasLiveVideoTrack) {
      const directRec = createSafeMediaRecorder(stream);
      if (directRec) {
        try {
          activeRecorder = directRec;
          mediaRecorderRef.current = directRec;
          const attemptedMime = directRec.mimeType || 'video/webm';
          attachLiveRecorderHandlers(directRec, attemptedMime);
          recorderStartedAtMs = performance.now();
          directRec.start(LIVE_RECORD_TIMESLICE_MS);

          // Safety watchdog: if the selected codec (e.g. avc1) emits < 256 bytes after 800ms,
          // switch cleanly to vp8/webm AND reset the 5-second clock so the fallback records a full 5s!
          codecFallbackTimer = window.setTimeout(() => {
            if (
              totalRecordedBytes < 256 &&
              mediaRecorderRef.current === directRec &&
              stream.getVideoTracks().some((t) => t.readyState === 'live')
            ) {
              try {
                directRec.ondataavailable = null;
                directRec.onstart = null;
                directRec.onstop = null;
                if (directRec.state !== 'inactive') directRec.stop();
              } catch {
                // ignore
              }
              const excluded = new Set([
                attemptedMime,
                'video/mp4;codecs=avc1.42E01F',
                'video/mp4;codecs=avc1',
                'video/mp4',
              ]);
              const fallbackRec = createOptimizedMediaRecorder(stream, excluded);
              if (fallbackRec) {
                try {
                  recordedChunksRef.current = [];
                  totalRecordedBytes = 0;
                  firstChunkAtMs = null;
                  recorderStartedAtMs = performance.now();
                  activeRecorder = fallbackRec;
                  mediaRecorderRef.current = fallbackRec;
                  attachLiveRecorderHandlers(fallbackRec, fallbackRec.mimeType || 'video/webm');
                  setSecondsLeft(LIVE_PHOTO_DURATION_SECONDS);
                  lastShownSecond = LIVE_PHOTO_DURATION_SECONDS;
                  fallbackRec.start(LIVE_RECORD_TIMESLICE_MS);
                  rescheduleStopTimer();
                } catch {
                  // ignore
                }
              }
            }
          }, LIVE_CODEC_FALLBACK_TIMEOUT_MS);
        } catch {
          activeRecorder = null;
        }
      }
    }

    mediaRecorderRef.current = activeRecorder;

    if (!pendingCoverFrameRef.current && videoRef.current) {
      const vid = videoRef.current;
      const tryCaptureOnReady = () => {
        if (!pendingCoverFrameRef.current) {
          const snap = captureVideoElementFrameAsDataUrl(vid);
          if (snap) pendingCoverFrameRef.current = snap;
        }
      };
      vid.addEventListener('loadeddata', tryCaptureOnReady, { once: true });
      vid.addEventListener('timeupdate', tryCaptureOnReady, { once: true });
    }

    // Evenly paced 5 -> 4 -> 3 -> 2 -> 1 countdown anchored to first encoded frame (or active recorder start)
    countdownTimerRef.current = window.setInterval(() => {
      const now = performance.now();
      if (firstChunkAtMs === null && now - recorderStartedAtMs <= 4000) {
        return;
      }
      const countdownAnchorMs =
        firstChunkAtMs !== null
          ? Math.max(recorderStartedAtMs, firstChunkAtMs - LIVE_RECORD_TIMESLICE_MS)
          : recorderStartedAtMs;
      const totalPlannedMs = Math.max(
        TARGET_VIGNETTE_DURATION_MS,
        plannedStopAtMs - countdownAnchorMs
      );
      const remainingMs = Math.max(0, plannedStopAtMs - now);
      const nextSecond = computeLiveCountdownSecondsLeft(
        remainingMs,
        totalPlannedMs,
        LIVE_PHOTO_DURATION_SECONDS
      );
      if (nextSecond < lastShownSecond) {
        lastShownSecond = nextSecond;
        setSecondsLeft(nextSecond);
      }
    }, 100);

    rescheduleStopTimer();
  };

  /**
   * 5-second preparation countdown ("Запись через 5... 4... 3... 2... 1...")
   * alternating background from blue to pink every second as requested.
   */
  const startFiveSecondPreparationCountdown = (stream: MediaStream) => {
    clearRecordingTimers();
    setCapturePhase('prep_countdown');
    setPrepSecondsLeft(LIVE_PREP_COUNTDOWN_SECONDS);

    let prepRemaining = LIVE_PREP_COUNTDOWN_SECONDS;
    prepIntervalRef.current = window.setInterval(() => {
      prepRemaining -= 1;
      if (prepRemaining >= 1) {
        setPrepSecondsLeft(prepRemaining);
      }
    }, 1000);

    prepTimeoutRef.current = window.setTimeout(() => {
      startFiveSecondLiveEmotionCapture(stream);
    }, LIVE_PREP_COUNTDOWN_SECONDS * 1000);
  };

  const finishLiveEmotionCapture = (onFinalizedCallback?: () => void) => {
    setIsFinalizingCapture(true);
    setIsSavingLiveVideo(true);

    if (!pendingCoverFrameRef.current) {
      const snap = captureCurrentVideoFrameAsDataUrl();
      if (snap) {
        pendingCoverFrameRef.current = snap;
      }
    }

    if (prepIntervalRef.current !== null) {
      window.clearInterval(prepIntervalRef.current);
      prepIntervalRef.current = null;
    }
    if (prepTimeoutRef.current !== null) {
      window.clearTimeout(prepTimeoutRef.current);
      prepTimeoutRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }

    const finalizeFn = onFinalizedCallback || triggerFinalizeRef.current;

    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
        if (finalizeFn) {
          window.setTimeout(finalizeFn, 1200);
        }
      } catch {
        if (finalizeFn) {
          finalizeFn();
        } else {
          setIsFinalizingCapture(false);
          setIsSavingLiveVideo(false);
        }
      }
    } else {
      if (finalizeFn) {
        finalizeFn();
      } else {
        setIsFinalizingCapture(false);
        setIsSavingLiveVideo(false);
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    }

    setCapturePhase('idle');
    setPrepSecondsLeft(LIVE_PREP_COUNTDOWN_SECONDS);
    setSecondsLeft(LIVE_PHOTO_DURATION_SECONDS);
    setIsCameraOpen(false);
  };

  const handleNativeVideoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError(null);
    setIsSavingLiveVideo(true);

    const tempUrl = URL.createObjectURL(file);
    const tempVid = document.createElement('video');
    tempVid.muted = true;
    tempVid.playsInline = true;
    tempVid.disablePictureInPicture = true;
    tempVid.preload = 'metadata';
    tempVid.src = tempUrl;

    try {
      await Promise.race([
        new Promise<void>((res, rej) => {
          tempVid.onloadeddata = () => res();
          tempVid.oncanplay = () => res();
          tempVid.onerror = () => rej(new Error('video load error'));
        }),
        new Promise<void>((res) => setTimeout(res, 2500)),
      ]);
      try {
        tempVid.currentTime = 0;
      } catch {
        // ignore
      }
      await new Promise<void>((res) => setTimeout(res, 120));
      const coverUrl = captureVideoElementFrameAsDataUrl(tempVid);
      if (coverUrl) {
        if (wishCorner === 'full-vignette') {
          onChangeWishCorner('bottom-right');
        }
        commitRecordedVideoBlob(file, coverUrl);
      } else {
        setIsSavingLiveVideo(false);
        setCameraError('Не удалось обработать видеофайл. Пожалуйста, попробуйте записать ещё раз.');
      }
    } catch {
      setIsSavingLiveVideo(false);
      setCameraError('Не удалось загрузить видео. Пожалуйста, попробуйте ещё раз.');
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  };

  const handleGalleryFullVignetteSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError(null);
    setIsSavingLiveVideo(true);

    const tempUrl = URL.createObjectURL(file);
    const tempVid = document.createElement('video');
    tempVid.muted = true;
    tempVid.playsInline = true;
    tempVid.disablePictureInPicture = true;
    tempVid.preload = 'metadata';
    tempVid.src = tempUrl;

    try {
      await Promise.race([
        new Promise<void>((res, rej) => {
          tempVid.onloadeddata = () => res();
          tempVid.oncanplay = () => res();
          tempVid.onerror = () => rej(new Error('video load error'));
        }),
        new Promise<void>((res) => setTimeout(res, 2500)),
      ]);
      try {
        tempVid.currentTime = 0;
      } catch {
        // ignore
      }
      await new Promise<void>((res) => setTimeout(res, 120));
      const isFullMode = wishCorner === 'full-vignette';
      const coverUrl = isFullMode
        ? captureFullVignetteFrameAsDataUrl(tempVid) || captureVideoElementFrameAsDataUrl(tempVid)
        : captureVideoElementFrameAsDataUrl(tempVid) || captureFullVignetteFrameAsDataUrl(tempVid);
      if (coverUrl) {
        onChangeWishCorner(isFullMode ? 'full-vignette' : 'bottom-right');
        commitRecordedVideoBlob(file, coverUrl);
      } else {
        setIsSavingLiveVideo(false);
        setCameraError('Не удалось обработать видео-виньетку. Пожалуйста, выберите другой видеофайл.');
      }
    } catch {
      setIsSavingLiveVideo(false);
      setCameraError('Не удалось загрузить видео-виньетку из галереи. Пожалуйста, попробуйте ещё раз.');
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  };

  const handleOpenCamera = useCallback(async () => {
    setCameraError(null);
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Прямой доступ к камере ограничен браузером — запишите 5-секундное видео через камеру устройства.'
      );
      nativeVideoInputRef.current?.click();
      return;
    }

    let stream: MediaStream | null = null;
    for (const constraints of VIGNETTE_CAMERA_CONSTRAINTS) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream) break;
      } catch {
        // try next constraint
      }
    }

    if (stream) {
      streamRef.current = stream;
      setIsCameraOpen(true);
      startFiveSecondPreparationCountdown(stream);
    } else {
      setCameraError(
        'Разрешите доступ к камере в браузере или запишите 5-секундное видео через камеру вашего устройства.'
      );
      nativeVideoInputRef.current?.click();
    }
  }, []);

  const handleRetakeVignetteClick = useCallback(() => {
    if (allowGalleryUpload && wishCorner === 'full-vignette') {
      galleryVideoInputRef.current?.click();
    } else {
      void handleOpenCamera();
    }
  }, [allowGalleryUpload, wishCorner, handleOpenCamera]);

  const handleCloseVignetteClick = useCallback(() => {
    setLocalLiveBlobUrl(undefined);
    setIsSavingLiveVideo(false);
    onChangePhotoRef.current(undefined, undefined);
  }, []);

  const progressPercent =
    capturePhase === 'prep_countdown'
      ? ((LIVE_PREP_COUNTDOWN_SECONDS - prepSecondsLeft + 1) / LIVE_PREP_COUNTDOWN_SECONDS) * 100
      : ((LIVE_PHOTO_DURATION_SECONDS - secondsLeft + 1) / LIVE_PHOTO_DURATION_SECONDS) * 100;

  const isStudioSplit = isSplitGenderVignette(splitGenders);
  const studioLeftIsBoy =
    isStudioSplit && splitGenders ? splitGenders[0] === 'boy' : gender === 'boy';
  const studioRightIsBoy =
    isStudioSplit && splitGenders ? splitGenders[1] === 'boy' : gender === 'boy';

  const hasValidRecordedLiveVideo = Boolean(
    photoDataUrl &&
      !photoDataUrl.startsWith('data:image/svg+xml') &&
      (localLiveBlobUrl || livePhotoDataUrl)
  );

  return (
    <div
      data-testid="photo-wish-studio"
      data-dashed-border-theme={isStudioSplit ? 'blue-pink-gradient' : gender}
      className={`relative rounded-2xl p-2.5 sm:p-4 space-y-3 transition-colors overflow-x-hidden ${
        errorMessage
          ? 'bg-[#FFF5F8] border border-dashed border-[#F497B6]'
          : isStudioSplit
            ? studioLeftIsBoy
              ? 'bg-gradient-to-r from-[#E6F4FF] via-[#FFF9FC] to-[#FFEBF4] border-0'
              : 'bg-gradient-to-r from-[#FFEBF4] via-[#FFF9FC] to-[#E6F4FF] border-0'
            : gender === 'boy'
              ? 'bg-gradient-to-b from-[#E6F4FF] to-[#F4FAFF] border border-dashed border-[#7CC6F2]'
              : 'bg-gradient-to-b from-[#FFEBF4] to-[#FFF7FB] border border-dashed border-[#F497B6]'
      }`}
    >
      {isStudioSplit && !errorMessage && (
        <SplitBluePinkDashedRect
          leftIsBoy={studioLeftIsBoy}
          rightIsBoy={studioRightIsBoy}
          rx={15}
          testId="split-blue-pink-studio-dashed-rect"
        />
      )}
      <input
        ref={nativeVideoInputRef}
        type="file"
        accept="video/*"
        capture="user"
        onChange={handleNativeVideoFileSelected}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={galleryVideoInputRef}
        data-testid="gallery-video-file-input"
        type="file"
        accept="video/*"
        onChange={handleGalleryFullVignetteSelected}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      {/* Delicate, Poetic Heading & Description for "Ваш Live" */}
      <div className="text-center space-y-1">
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          <span className="block text-xs sm:text-sm font-extrabold text-[#4A4453]">
            {allowGalleryUpload && wishCorner === 'full-vignette'
              ? 'Готовая видео-виньетка целиком (с обрамлением и пожеланием) *'
              : 'Живое мгновение тепла · Ваш Live в виньетке *'}
          </span>
          {hasValidRecordedLiveVideo ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-[#EBF7FF] via-[#FFF9FC] to-[#FFF0F6] text-[#3B7EA8] border border-dashed border-[#A8D8F8]">
              <CheckCircle2 className="w-3 h-3 text-[#C86D8E]" />
              {wishCorner === 'full-vignette' ? 'Готовая виньетка загружена' : 'Ваш Live готов (5 сек)'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FFF0F6] text-[#C86D8E] border border-dashed border-[#F7BFD5]">
              {allowGalleryUpload && wishCorner === 'full-vignette'
                ? 'Загрузите готовую видео-виньетку из галереи'
                : 'Обязательный шаг · Ваш Live (5 сек)'}
            </span>
          )}
        </div>
        <p className="text-[11px] text-[#787185] leading-relaxed max-w-lg mx-auto">
          {allowGalleryUpload && wishCorner === 'full-vignette'
            ? 'Выберите из галереи уже скачанную готовую видео-виньетку (вместе с рамкой и пожеланием) — она отобразится в Книге предсказаний целиком вместо кружка.'
            : 'Подарите малышу 5 секунд вашей искренней улыбки, нежности и воздушного поцелуя — это тёплое мгновение оживёт в памятной семейной виньетке.'}
        </p>
      </div>

      {allowGalleryUpload && (
        <div
          data-testid="admin-vignette-mode-switcher"
          className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5"
        >
          <button
            type="button"
            data-testid="admin-mode-full-vignette"
            onClick={() => onChangeWishCorner('full-vignette')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
              wishCorner === 'full-vignette'
                ? 'bg-gradient-to-r from-[#2E86DE] to-[#D84378] text-white border-white shadow-xs'
                : 'bg-white/90 text-[#4A4453] border-[#CBE6FA] hover:bg-[#F2FAFF]'
            }`}
          >
            Готовая виньетка целиком (с рамкой и пожеланием)
          </button>
          <button
            type="button"
            data-testid="admin-mode-circle-live"
            onClick={() => {
              if (wishCorner === 'full-vignette') {
                onChangeWishCorner('bottom-right');
              }
            }}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
              wishCorner !== 'full-vignette'
                ? 'bg-gradient-to-r from-[#2E86DE] to-[#D84378] text-white border-white shadow-xs'
                : 'bg-white/90 text-[#4A4453] border-[#CBE6FA] hover:bg-[#F2FAFF]'
            }`}
          >
            Кружок на камеру (с генерацией рамки)
          </button>
        </div>
      )}

      {/* Action Buttons: in Admin Full-Vignette mode, Gallery Upload is the primary capsule button */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
        {allowGalleryUpload && wishCorner === 'full-vignette' ? (
          <button
            type="button"
            data-testid="upload-gallery-video-button"
            onClick={() => galleryVideoInputRef.current?.click()}
            className="group relative rounded-[24px] p-1 transition-all duration-200 cursor-pointer border-2 border-white bg-gradient-to-r from-[#B3E0FF] via-[#FFF6FA] to-[#FFC4E0] shadow-[0_8px_22px_rgba(124,198,242,0.28),0_4px_14px_rgba(244,151,182,0.24)] hover:-translate-y-0.5 active:scale-98"
          >
            <span className="flex items-center justify-between gap-3 sm:gap-3.5 rounded-[19px] px-4 sm:px-6 py-2 sm:py-2.5 bg-gradient-to-r from-[#E6F4FF] via-[#FFFFFF] to-[#FFF0F6] border-[1.5px] border-dashed border-[#F497B6] ring-1 ring-[#7CC6F2]/75 transition-colors">
              <span className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 bg-gradient-to-br from-[#E1F3FF] via-white to-[#FFE8F3] border-2 border-[#F497B6] ring-1 ring-[#7CC6F2]/80 text-[#2E86DE] shadow-2xs">
                <Upload className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#D81B60]" />
              </span>
              <span className="font-display text-sm sm:text-base font-extrabold tracking-wide bg-gradient-to-r from-[#1E6091] via-[#8E3A75] to-[#D81B60] bg-clip-text text-transparent">
                {hasValidRecordedLiveVideo
                  ? 'Заменить готовую видео-виньетку'
                  : 'Загрузить готовую видео-виньетку из галереи'}
              </span>
            </span>
          </button>
        ) : (
          <>
            <button
              type="button"
              data-testid="take-selfie-button"
              data-button-palette="blue-pink"
              onClick={isCameraOpen ? stopCameraStream : handleOpenCamera}
              className="group relative rounded-[24px] p-1 transition-all duration-200 cursor-pointer border-2 border-white bg-gradient-to-r from-[#B3E0FF] via-[#FFF6FA] to-[#FFC4E0] shadow-[0_8px_22px_rgba(124,198,242,0.28),0_4px_14px_rgba(244,151,182,0.24)] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(124,198,242,0.34),0_6px_18px_rgba(244,151,182,0.3)] active:scale-98"
            >
              <span className="flex items-center justify-between gap-3 sm:gap-3.5 rounded-[19px] px-4 sm:px-6 py-2 sm:py-2.5 bg-gradient-to-r from-[#E6F4FF] via-[#FFFFFF] to-[#FFF0F6] border-[1.5px] border-dashed border-[#F497B6] ring-1 ring-[#7CC6F2]/75 transition-colors">
                <span className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 bg-gradient-to-br from-[#E1F3FF] via-white to-[#FFE8F3] border-2 border-[#F497B6] ring-1 ring-[#7CC6F2]/80 text-[#D81B60] shadow-2xs">
                  <Camera className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#D81B60]" />
                </span>

                <span className="font-display text-sm sm:text-base font-extrabold tracking-wide bg-gradient-to-r from-[#1E6091] via-[#8E3A75] to-[#D81B60] bg-clip-text text-transparent">
                  {isCameraOpen ? 'Закрыть камеру' : 'Записать Ваш Live'}
                </span>
              </span>
            </button>

            {allowGalleryUpload && (
              <button
                type="button"
                data-testid="upload-gallery-video-button"
                onClick={() => galleryVideoInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold text-[#1E6091] bg-white border-2 border-dashed border-[#7CC6F2] hover:bg-[#EBF7FF] transition-colors cursor-pointer shadow-2xs"
              >
                <Upload className="w-4 h-4 text-[#2E86DE] shrink-0" />
                <span>Загрузить видео-кружок из галереи</span>
              </button>
            )}

            {hasValidRecordedLiveVideo && !isCameraOpen && (
              <button
                type="button"
                data-testid="retake-selfie-button"
                onClick={handleOpenCamera}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-[#AD3967] bg-white border-2 border-dashed border-[#F497B6] hover:bg-[#FFF0F6] transition-colors cursor-pointer shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Ещё раз</span>
              </button>
            )}
          </>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          data-testid="photo-mandatory-error"
          className="flex items-center gap-2 text-xs font-extrabold text-[#C86D8E] bg-[#FFF0F6] px-3.5 py-2.5 rounded-2xl border-[1.5px] border-dashed border-[#F497B6]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-[#D46A8E]" />
          <span>{errorMessage}</span>
        </div>
      )}

      {isSavingLiveVideo && (
        <div
          role="status"
          aria-live="polite"
          data-testid="live-video-saving-indicator"
          className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1E6091] bg-[#EBF7FF] px-3.5 py-2 rounded-2xl border border-dashed border-[#7CC6F2]"
        >
          <span className="w-3.5 h-3.5 rounded-full border-2 border-[#2E86DE] border-t-transparent animate-spin" />
          <span>Сохраняем 5-секундное видео...</span>
        </div>
      )}

      {cameraError && (
        <p className="text-xs font-semibold text-[#4A8DB7] bg-[#F2F9FE] px-3 py-2 rounded-xl border border-dashed border-[#A8D8F8]">
          {cameraError}
        </p>
      )}

      {/* Redesigned Nursery Cloud Studio Circular Recording Window */}
      {isCameraOpen && (() => {
        const isBluePrepSecond = prepSecondsLeft % 2 === 1; // 5 -> Blue, 4 -> Pink, 3 -> Blue, 2 -> Pink, 1 -> Blue
        const prepTintClass = isBluePrepSecond
          ? 'nursery-cloud-tint-blue border-[#3B97E3]'
          : 'nursery-cloud-tint-pink border-[#E0578B]';
        const prepOverlayGrad = isBluePrepSecond
          ? 'bg-gradient-to-b from-[#2E86DE]/72 via-[#3B97E3]/62 to-[#2E86DE]/78'
          : 'bg-gradient-to-b from-[#D84378]/72 via-[#EC407A]/62 to-[#D84378]/78';

        return (
          <div
            data-testid="live-photo-camera-modal"
            data-camera-phase={capturePhase}
            data-prep-bg-color={
              capturePhase === 'prep_countdown'
                ? isBluePrepSecond
                  ? 'blue'
                  : 'pink'
                : 'recording'
            }
            style={
              capturePhase === 'recording'
                ? {
                    backgroundImage: `linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(235, 247, 255, 0.90) 50%, rgba(255, 240, 246, 0.90) 100%), url('${NURSERY_BG_SRC}')`,
                    backgroundRepeat: 'no-repeat, no-repeat',
                    backgroundSize: '100% 100%, cover',
                    backgroundPosition: 'center, center',
                  }
                : undefined
            }
            className={`relative rounded-[28px] p-3.5 sm:p-5 overflow-hidden border-[2.5px] border-dashed max-w-[440px] sm:max-w-[500px] mx-auto text-center space-y-3 transition-colors duration-300 shadow-sm ${
              capturePhase === 'prep_countdown'
                ? prepTintClass
                : 'border-[#7CC6F2] text-[#3F3947]'
            }`}
          >
            <button
              type="button"
              onClick={stopCameraStream}
              aria-label="Закрыть камеру"
              className="absolute top-2.5 right-2.5 z-30 w-8 h-8 rounded-full bg-white/95 text-[#3F3947] hover:bg-[#FFF0F6] hover:text-[#D81B60] flex items-center justify-center shadow-md border border-[#D4ECFC] cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>

            {capturePhase === 'prep_countdown' && (
              <div
                data-testid="camera-countdown-status-badge"
                className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-white text-[11px] font-extrabold shadow-xs border border-white/80 transition-colors duration-300 ${
                  isBluePrepSecond ? 'bg-[#2E86DE]' : 'bg-[#D84378]'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                <span>Запись через {prepSecondsLeft} сек...</span>
              </div>
            )}

            {/* Larger Circular Studio Viewfinder surrounded by decorative nursery toys along the edges */}
            <div
              data-testid="camera-circle-toys-stage"
              className="relative w-full h-[250px] xs:h-[276px] sm:h-[342px] mx-auto flex items-center justify-center select-none"
            >
              {/* Decorative Non-Overlapping Nursery Toys Framing the Live Camera Viewfinder */}
              <VignettePerimeterToysSvg
                leftIsBoy={true}
                rightIsBoy={false}
                className="absolute inset-0 w-full h-full pointer-events-none z-10"
              />

              {/* Circular Medallion + Progress Ring */}
              <div className="relative w-[196px] h-[196px] xs:w-[216px] xs:h-[216px] sm:w-[266px] sm:h-[266px] flex items-center justify-center z-20">
                <svg
                  viewBox="0 0 240 240"
                  className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none z-20"
                  aria-hidden="true"
                >
                  <circle
                    cx="120"
                    cy="120"
                    r="114"
                    fill="none"
                    stroke="rgba(255,255,255,0.82)"
                    strokeWidth="6.5"
                  />
                  <circle
                    cx="120"
                    cy="120"
                    r="114"
                    fill="none"
                    stroke={
                      capturePhase === 'prep_countdown'
                        ? isBluePrepSecond
                          ? '#2E86DE'
                          : '#D84378'
                        : '#EC407A'
                    }
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 114}
                    strokeDashoffset={
                      2 * Math.PI * 114 * (1 - Math.min(100, Math.max(8, progressPercent)) / 100)
                    }
                    className="transition-all duration-300"
                  />
                </svg>

                {/* Left & Right Sparkle Medallion Pins */}
                <span
                  aria-hidden="true"
                  className="absolute -left-1.5 top-1/2 -translate-y-1/2 z-30 w-6 h-6 rounded-full bg-white border border-[#CBE6FA] shadow-xs flex items-center justify-center text-[11px] text-[#5CAEE6]"
                >
                  ✦
                </span>
                <span
                  aria-hidden="true"
                  className="absolute -right-1.5 top-1/2 -translate-y-1/2 z-30 w-6 h-6 rounded-full bg-white border border-[#FAD2E1] shadow-xs flex items-center justify-center text-[11px] text-[#EA84AE]"
                >
                  ✦
                </span>

                <div
                  style={GPU_LAYER_STYLE}
                  className="relative w-full h-full rounded-full overflow-hidden border-4 border-white"
                >
                  <video
                    ref={attachCameraPreviewRef}
                    data-testid="live-camera-preview-video"
                    data-video-mirrored="false"
                    autoPlay
                    playsInline
                    muted
                    disablePictureInPicture
                    style={{ transform: 'translateZ(0) scaleX(1)', willChange: 'transform' }}
                    className="w-full h-full rounded-full object-cover object-center"
                  />

                  {/* Subtle radial edge tint on live camera preview */}
                  <div
                    aria-hidden="true"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,255,255,0) 64%, rgba(255,255,255,0.14) 80%, rgba(214,239,255,0.38) 93%, rgba(255,255,255,0.65) 100%)',
                    }}
                    className="pointer-events-none absolute inset-0 rounded-full z-10"
                  />

                  {/* Giant 5-4-3-2-1 Pre-Roll Countdown Overlay alternating Blue to Pink every second */}
                  {capturePhase === 'prep_countdown' && (
                    <div
                      data-testid="prep-countdown-overlay"
                      className={`absolute inset-0 ${prepOverlayGrad} flex flex-col items-center justify-center text-white select-none transition-colors duration-300`}
                    >
                      <span className="text-[12px] font-extrabold uppercase tracking-wider bg-white/25 px-3 py-1 rounded-full mb-1.5 border border-white/50">
                        Приготовьте улыбку
                      </span>
                      <span
                        data-testid="prep-countdown-digit"
                        key={prepSecondsLeft}
                        className="font-mono text-6xl sm:text-7xl font-black leading-none"
                      >
                        {prepSecondsLeft}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 5..4..3..2..1 Step Dots (displayed as 5 seconds even while recording lasts 6 seconds) */}
            <div className="flex items-center justify-center gap-1.5 pt-0.5">
              {[5, 4, 3, 2, 1].map((num) => {
                const activeDigit =
                  capturePhase === 'prep_countdown' ? prepSecondsLeft : secondsLeft;
                const isActive = activeDigit === num;
                return (
                  <span
                    key={num}
                    data-testid={`live-countdown-pill-${num}`}
                    className={`w-7 h-7 rounded-full font-mono text-xs font-extrabold flex items-center justify-center transition-all border ${
                      isActive
                        ? capturePhase === 'prep_countdown'
                          ? isBluePrepSecond
                            ? 'bg-[#2E86DE] text-white border-white scale-110 shadow-sm'
                            : 'bg-[#D84378] text-white border-white scale-110 shadow-sm'
                          : 'bg-gradient-to-r from-[#F497B6] to-[#7CC6F2] text-white border-white scale-110 shadow-sm'
                        : 'bg-white/85 text-[#6E6878] border-[#D4ECFC]'
                    }`}
                  >
                    {num}
                  </span>
                );
              })}
            </div>

            <div className="w-full bg-white/80 h-2 rounded-full overflow-hidden border border-[#D4ECFC] p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7CC6F2] via-[#E1F3FF] to-[#F497B6] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(15, progressPercent))}%` }}
              />
            </div>

            {capturePhase === 'prep_countdown' && streamRef.current && (
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  data-testid="start-recording-now-btn"
                  onClick={() => {
                    if (streamRef.current) {
                      startFiveSecondLiveEmotionCapture(streamRef.current);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-extrabold text-white bg-gradient-to-r from-[#3B97E3] to-[#EC407A] hover:opacity-95 shadow-md cursor-pointer border border-white"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Начать запись сразу</span>
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Video Vignette with "Ваш Live" placed right inside the circular frame before recording and hidden after recording */}
      <div className="pt-1">
        <PhotoWithCornerWish
          photoSrc={photoDataUrl}
          livePhotoDataUrl={localLiveBlobUrl || livePhotoDataUrl}
          parentName={parentName}
          relation={relation}
          babyName={babyName}
          gender={gender}
          splitGenders={splitGenders}
          familyWish={familyWish}
          wishCorner={wishCorner}
          createdAtIso={createdAtIso}
          onRetakeVignette={handleRetakeVignetteClick}
          onCloseVignette={photoDataUrl ? handleCloseVignetteClick : undefined}
          showDownloadButton={hasValidRecordedLiveVideo}
        />
      </div>
    </div>
  );
};

