import { base64DataUrlToBlob } from './videoOptimization';
import {
  buildZipArchive,
  detectVideoFormatFromBytes,
  isLikelyHtmlPayload,
  sanitizeArchiveEntryFilename,
  type ZipArchiveEntry,
} from './zipExporter';
import {
  isStaticBuiltInQuestionnaireId,
  loadLiveVideoChunksFromFirestore,
} from '../lib/firebase';
import { formatVignetteDateBadge, type BabyQuestionnaire } from './revealLogic';

export interface ResolvedPlayableVideo {
  blob: Blob;
  bytes: Uint8Array;
  ext: 'webm' | 'mp4' | 'mov';
  mimeType: string;
  dataUrl?: string;
}

async function validateAndWrapBlob(
  blob: Blob,
  mimeHint?: string,
  dataUrl?: string
): Promise<ResolvedPlayableVideo | null> {
  if (!blob || blob.size < 128) return null;
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (isLikelyHtmlPayload(bytes, blob.type || mimeHint)) {
    return null;
  }
  const detected = detectVideoFormatFromBytes(bytes, blob.type || mimeHint);
  const typedBlob =
    blob.type === detected.mimeType ? blob : new Blob([bytes], { type: detected.mimeType });
  return {
    blob: typedBlob,
    bytes,
    ext: detected.ext,
    mimeType: detected.mimeType,
    dataUrl,
  };
}

/**
 * Resolves any stored vignette video source (`data:`, `blob:`, `/assets/...`, or `https://`)
 * into validated binary bytes + correct container extension, falling back to Firestore
 * `questionnaire_media` chunks if the HTTP `/assets/` file is unavailable or returns HTML.
 */
export async function resolvePlayableVideoBlob(
  videoUrl?: string,
  questionnaireId?: string
): Promise<ResolvedPlayableVideo | null> {
  if (videoUrl && videoUrl.startsWith('data:')) {
    const blob = base64DataUrlToBlob(videoUrl);
    if (blob) {
      const wrapped = await validateAndWrapBlob(blob, blob.type, videoUrl);
      if (wrapped) return wrapped;
    }
  } else if (videoUrl && (videoUrl.startsWith('blob:') || videoUrl.startsWith('/assets/') || videoUrl.startsWith('http'))) {
    try {
      const resp = await fetch(videoUrl);
      if (resp.ok) {
        const contentType = resp.headers.get('Content-Type') || '';
        if (!contentType.toLowerCase().includes('text/html')) {
          const blob = await resp.blob();
          const wrapped = await validateAndWrapBlob(blob, contentType || videoUrl);
          if (wrapped) return wrapped;
        }
      }
    } catch {
      // Fall through to Firestore chunk recovery
    }
  }

  if (questionnaireId && !isStaticBuiltInQuestionnaireId(questionnaireId)) {
    try {
      const recoveredDataUrl = await loadLiveVideoChunksFromFirestore(questionnaireId, true);
      if (recoveredDataUrl && recoveredDataUrl.startsWith('data:')) {
        const blob = base64DataUrlToBlob(recoveredDataUrl);
        if (blob) {
          const wrapped = await validateAndWrapBlob(blob, blob.type, recoveredDataUrl);
          if (wrapped) return wrapped;
        }
      } else if (recoveredDataUrl && recoveredDataUrl.startsWith('/assets/')) {
        const resp = await fetch(recoveredDataUrl);
        if (resp.ok) {
          const contentType = resp.headers.get('Content-Type') || '';
          const blob = await resp.blob();
          const wrapped = await validateAndWrapBlob(blob, contentType || recoveredDataUrl);
          if (wrapped) return wrapped;
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export interface BatchVignetteDownloadProgress {
  processed: number;
  total: number;
  currentName: string;
}

export interface BatchVignetteDownloadResult {
  downloadedCount: number;
  totalCount: number;
  missingNames: string[];
}

function getPairExportGroupKey(item: BabyQuestionnaire): string {
  const id = String(item.id || '');
  if (id.endsWith('_1') || id.endsWith('_2')) {
    return id.slice(0, -2);
  }
  return id;
}

/**
 * Resolves all available guest video vignettes across server assets, local cache,
 * and Firestore chunks, bundles them into a single valid `.zip` file with clean
 * Cyrillic filenames, and triggers browser download.
 */
export async function downloadAllVignettesArchive(
  questionnaires: BabyQuestionnaire[],
  onProgress?: (progress: BatchVignetteDownloadProgress) => void
): Promise<BatchVignetteDownloadResult> {
  if (typeof document === 'undefined' || !Array.isArray(questionnaires) || questionnaires.length === 0) {
    return { downloadedCount: 0, totalCount: 0, missingNames: [] };
  }

  const seenGroups = new Set<string>();
  const uniqueTargets: BabyQuestionnaire[] = [];
  for (const item of questionnaires) {
    if (!item?.id) continue;
    const groupKey = getPairExportGroupKey(item);
    if (seenGroups.has(groupKey)) continue;
    seenGroups.add(groupKey);
    uniqueTargets.push(item);
  }

  const entries: ZipArchiveEntry[] = [];
  const missingNames: string[] = [];

  for (let i = 0; i < uniqueTargets.length; i += 1) {
    const item = uniqueTargets[i];
    const displayName = item.vignetteParentName || item.parentName || `Гость_${i + 1}`;
    onProgress?.({
      processed: i + 1,
      total: uniqueTargets.length,
      currentName: displayName,
    });

    const resolved = await resolvePlayableVideoBlob(item.voiceWishDataUrl, item.id);
    if (!resolved) {
      missingNames.push(displayName);
      continue;
    }

    const namePart = sanitizeArchiveEntryFilename(displayName, `guest_${i + 1}`);
    const datePart = sanitizeArchiveEntryFilename(
      formatVignetteDateBadge(item.createdAtIso),
      'date'
    );
    const indexPart = String(entries.length + 1).padStart(2, '0');
    const parsedDate = item.createdAtIso ? new Date(item.createdAtIso) : new Date();
    const modifiedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    entries.push({
      name: `${indexPart}_${namePart}_${datePart}.${resolved.ext}`,
      data: resolved.bytes,
      modifiedAt,
    });
  }

  if (entries.length === 0) {
    return {
      downloadedCount: 0,
      totalCount: uniqueTargets.length,
      missingNames,
    };
  }

  const zipBytes = buildZipArchive(entries);
  const zipArrayBuffer = new ArrayBuffer(zipBytes.byteLength);
  new Uint8Array(zipArrayBuffer).set(zipBytes);
  const zipBlob = new Blob([zipArrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `drumovs-party-vignettes-${new Date().toISOString().slice(0, 10)}.zip`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, 15000);

  return {
    downloadedCount: entries.length,
    totalCount: uniqueTargets.length,
    missingNames,
  };
}
