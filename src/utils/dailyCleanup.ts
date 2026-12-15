import fs from 'node:fs';
import path from 'node:path';

export const DAILY_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const ORPHAN_MEDIA_GRACE_MS = 24 * 60 * 60 * 1000;
export const STALE_TMP_GRACE_MS = 60 * 60 * 1000;
export const STALE_DEVICE_GRACE_MS = 24 * 60 * 60 * 1000;

export interface MediaReferenceCarrier {
  id?: string;
  guestPhotoDataUrl?: string;
  voiceWishDataUrl?: string;
}

export interface CleanupDeviceRecord {
  deviceId?: string;
  hasCompletedQuestionnaire?: boolean;
  hasLearnedGender?: boolean;
  unlocked?: boolean;
  participantName?: string;
  relation?: string;
  questionnaireId?: string;
  questionnaireIds?: string[];
  updatedAtIso?: string;
}

export interface DailyCleanupState {
  lastRunAtIso: string;
  lastSummary: {
    removedFiles: string[];
    removedDeviceCount: number;
  };
}

export interface DailyCleanupOptions<T extends CleanupDeviceRecord = CleanupDeviceRecord> {
  rootDir: string;
  dataDir: string;
  publicAssetsDir: string;
  publicVignettesDir: string;
  vaultVignettesDir: string;
  stateFilePath: string;
  activeQuestionnaires: readonly MediaReferenceCarrier[];
  protectedMediaBasenames?: readonly string[];
  devices?: Record<string, T>;
  nowMs?: number;
  force?: boolean;
  intervalMs?: number;
  orphanMediaGraceMs?: number;
  staleTmpGraceMs?: number;
  staleDeviceGraceMs?: number;
}

export interface DailyCleanupResult<T extends CleanupDeviceRecord = CleanupDeviceRecord> {
  skipped: boolean;
  ranAtIso: string;
  removedFiles: string[];
  removedDeviceIds: string[];
  prunedDevices?: Record<string, T>;
}

const PROTECTED_JSON_AND_DATA_NAMES = new Set([
  'party-history-store.json',
  'party-history-store.backup.json',
  'party-history-backup.json',
  'daily-cleanup-state.json',
]);

const EXACT_JUNK_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

const JUNK_SUFFIXES = [
  '.tmp',
  '.tmp.json',
  '.bak',
  '.orig',
  '.rej',
  '.swp',
  '.swo',
  '.log',
];

const PROTECTED_AISTUDIO_ASSET_NAMES = new Set([
  '1796982354935_ef8550a4.jpg',
  'keys_in_sunlight_d605704e.mp3',
  'kontraa_skeleton_improvisation_soft_bgm__1__659d05ff.mp3',
  'streetlamps_at_two__1__1b50d3af.mp3',
  'mama_3d_pixar_char.jpg',
  'mama_3d_pixar_smile.jpg',
  'mama_3d_pixar_snap.jpg',
  'mama_3d_pixar_snapped.jpg',
  'media_1796976545800_2a8a8625_451bbf53.jpg',
  'media_1796976546249_a8f1cae9_c7f5ce5b.jpg',
  'papa_3d_pixar_char.jpg',
  'papa_3d_pixar_smile.jpg',
  'papa_3d_pixar_snap.jpg',
  'papa_3d_pixar_snapped.jpg',
  'step_1236_media_0_ef8550a4.jpg',
]);

export function isStrictlyInsideDir(targetPath: string, baseDir: string): boolean {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

export function isJunkTempFileName(fileName: string): boolean {
  const base = path.basename(String(fileName || '').trim());
  if (!base || PROTECTED_JSON_AND_DATA_NAMES.has(base)) {
    return false;
  }
  if (EXACT_JUNK_NAMES.has(base)) {
    return true;
  }
  const lower = base.toLowerCase();
  return JUNK_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

export function isTempChatAttachmentInAistudioDir(fileName: string): boolean {
  const base = path.basename(String(fileName || '').trim());
  if (!base || PROTECTED_AISTUDIO_ASSET_NAMES.has(base)) {
    return false;
  }
  return (
    isJunkTempFileName(base) ||
    /^Screenshot_\d/i.test(base) ||
    /^Image_[A-Z][a-z]+_\d/i.test(base)
  );
}

export function shouldRunDailyCleanup(
  lastRunAtIso: string | undefined | null,
  nowMs: number = Date.now(),
  intervalMs: number = DAILY_CLEANUP_INTERVAL_MS
): boolean {
  if (!lastRunAtIso || typeof lastRunAtIso !== 'string') {
    return true;
  }
  const lastMs = Date.parse(lastRunAtIso);
  if (!Number.isFinite(lastMs)) {
    return true;
  }
  return nowMs - lastMs >= intervalMs;
}

export function extractLocalAssetBasename(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return null;
  }
  const withoutQuery = trimmed.split('?')[0].split('#')[0];
  if (!withoutQuery) return null;
  const base = path.basename(withoutQuery);
  return base && base !== '.' && base !== '..' ? base : null;
}

export function collectReferencedMediaBasenames(
  questionnaires: readonly MediaReferenceCarrier[],
  extraProtectedBasenames: readonly string[] = []
): Set<string> {
  const referenced = new Set<string>();
  for (const name of extraProtectedBasenames) {
    const clean = extractLocalAssetBasename(name) || String(name || '').trim();
    if (clean) referenced.add(clean);
  }
  for (const item of questionnaires) {
    if (!item) continue;
    const photoBase = extractLocalAssetBasename(item.guestPhotoDataUrl);
    if (photoBase) referenced.add(photoBase);
    const videoBase = extractLocalAssetBasename(item.voiceWishDataUrl);
    if (videoBase) referenced.add(videoBase);
  }
  return referenced;
}

export function pruneStaleDeviceRecords<T extends CleanupDeviceRecord>(
  devices: Record<string, T> | undefined,
  activeQuestionnaireIds: ReadonlySet<string>,
  nowMs: number = Date.now(),
  graceMs: number = STALE_DEVICE_GRACE_MS
): { devices: Record<string, T>; removedIds: string[] } {
  const next: Record<string, T> = {};
  const removedIds: string[] = [];
  if (!devices || typeof devices !== 'object') {
    return { devices: next, removedIds };
  }

  for (const [devId, rec] of Object.entries(devices)) {
    if (!rec || typeof rec !== 'object') {
      removedIds.push(devId);
      continue;
    }

    const updatedMs =
      typeof rec.updatedAtIso === 'string' ? Date.parse(rec.updatedAtIso) : Number.NaN;
    const isFresh = Number.isFinite(updatedMs) && nowMs - updatedMs < graceMs;

    const linkedIds = new Set<string>();
    if (typeof rec.questionnaireId === 'string' && rec.questionnaireId.trim()) {
      linkedIds.add(rec.questionnaireId.trim());
    }
    if (Array.isArray(rec.questionnaireIds)) {
      for (const qId of rec.questionnaireIds) {
        if (typeof qId === 'string' && qId.trim()) {
          linkedIds.add(qId.trim());
        }
      }
    }

    const hasAnyActiveLink = Array.from(linkedIds).some((id) => activeQuestionnaireIds.has(id));
    if (hasAnyActiveLink) {
      next[devId] = rec;
      continue;
    }

    // If device explicitly points ONLY to deleted/non-existent questionnaires and grace passed, prune it
    if (linkedIds.size > 0 && !isFresh) {
      removedIds.push(devId);
      continue;
    }

    const hasMeaningfulState = Boolean(
      rec.hasCompletedQuestionnaire ||
        rec.hasLearnedGender ||
        (typeof rec.participantName === 'string' && rec.participantName.trim().length > 0)
    );

    if (!hasMeaningfulState && !isFresh) {
      removedIds.push(devId);
      continue;
    }

    next[devId] = rec;
  }

  return { devices: next, removedIds };
}

function readCleanupState(stateFilePath: string): DailyCleanupState | null {
  try {
    if (!fs.existsSync(stateFilePath)) return null;
    const raw = fs.readFileSync(stateFilePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.lastRunAtIso === 'string') {
      return parsed as DailyCleanupState;
    }
  } catch {
    // ignore corrupted state file; will refresh on next run
  }
  return null;
}

function writeCleanupState(stateFilePath: string, state: DailyCleanupState): void {
  try {
    const dir = path.dirname(stateFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${stateFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmp, stateFilePath);
  } catch (err) {
    console.warn('Could not persist daily cleanup state:', err);
  }
}

function cleanJunkFilesInDir(
  dirPath: string,
  nowMs: number,
  staleTmpGraceMs: number,
  removedFiles: string[]
): void {
  if (!fs.existsSync(dirPath)) return;
  const resolvedDir = path.resolve(dirPath);

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!isJunkTempFileName(entry.name)) continue;

    const target = path.resolve(resolvedDir, entry.name);
    if (!isStrictlyInsideDir(target, resolvedDir)) continue;

    try {
      const stat = fs.statSync(target);
      const isImmediateJunk = EXACT_JUNK_NAMES.has(entry.name);
      if (!isImmediateJunk && nowMs - stat.mtimeMs < staleTmpGraceMs) {
        continue;
      }
      fs.unlinkSync(target);
      removedFiles.push(target);
    } catch {
      // skip locked/missing file
    }
  }
}

function cleanStaleDirIfExpired(
  dirPath: string,
  parentDir: string,
  nowMs: number,
  graceMs: number,
  removedFiles: string[]
): void {
  const resolvedTarget = path.resolve(dirPath);
  const resolvedParent = path.resolve(parentDir);
  if (!isStrictlyInsideDir(resolvedTarget, resolvedParent)) return;
  if (!fs.existsSync(resolvedTarget)) return;

  try {
    const stat = fs.statSync(resolvedTarget);
    if (!stat.isDirectory()) return;
    if (nowMs - stat.mtimeMs < graceMs) return;
    fs.rmSync(resolvedTarget, { recursive: true, force: true });
    removedFiles.push(resolvedTarget);
  } catch {
    // skip if inaccessible
  }
}

function cleanOrphanMediaInDir(
  dirPath: string,
  referencedBasenames: ReadonlySet<string>,
  nowMs: number,
  graceMs: number,
  removedFiles: string[]
): void {
  if (!fs.existsSync(dirPath)) return;
  const resolvedDir = path.resolve(dirPath);

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const target = path.resolve(resolvedDir, entry.name);
    if (!isStrictlyInsideDir(target, resolvedDir)) continue;

    if (referencedBasenames.has(entry.name)) {
      continue;
    }

    try {
      const stat = fs.statSync(target);
      if (isJunkTempFileName(entry.name)) {
        if (nowMs - stat.mtimeMs >= STALE_TMP_GRACE_MS || EXACT_JUNK_NAMES.has(entry.name)) {
          fs.unlinkSync(target);
          removedFiles.push(target);
        }
        continue;
      }

      if (nowMs - stat.mtimeMs >= graceMs) {
        fs.unlinkSync(target);
        removedFiles.push(target);
      }
    } catch {
      // skip locked/missing file
    }
  }
}

export function deleteSpecificOrphanMediaFiles(
  candidateUrls: readonly (string | undefined)[],
  remainingQuestionnaires: readonly MediaReferenceCarrier[],
  protectedMediaBasenames: readonly string[],
  publicVignettesDir: string,
  vaultVignettesDir: string
): string[] {
  const stillReferenced = collectReferencedMediaBasenames(
    remainingQuestionnaires,
    protectedMediaBasenames
  );
  const removed: string[] = [];

  for (const rawUrl of candidateUrls) {
    if (!rawUrl || !rawUrl.startsWith('/assets/vignettes/')) continue;
    const baseName = extractLocalAssetBasename(rawUrl);
    if (!baseName || stillReferenced.has(baseName)) continue;

    for (const baseDir of [publicVignettesDir, vaultVignettesDir]) {
      const resolvedDir = path.resolve(baseDir);
      const target = path.resolve(resolvedDir, baseName);
      if (!isStrictlyInsideDir(target, resolvedDir)) continue;
      try {
        if (fs.existsSync(target) && fs.statSync(target).isFile()) {
          fs.unlinkSync(target);
          removed.push(target);
        }
      } catch {
        // ignore missing/locked file
      }
    }
  }

  return removed;
}

function cleanTempChatAttachmentsInAistudioDir(
  aistudioDirPath: string,
  nowMs: number,
  staleTmpGraceMs: number,
  removedFiles: string[]
): void {
  if (!fs.existsSync(aistudioDirPath)) return;
  const resolvedDir = path.resolve(aistudioDirPath);

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!isTempChatAttachmentInAistudioDir(entry.name)) continue;

    const target = path.resolve(resolvedDir, entry.name);
    if (!isStrictlyInsideDir(target, resolvedDir)) continue;

    try {
      const stat = fs.statSync(target);
      const isImmediateJunk = EXACT_JUNK_NAMES.has(entry.name);
      if (!isImmediateJunk && nowMs - stat.mtimeMs < staleTmpGraceMs) {
        continue;
      }
      fs.unlinkSync(target);
      removedFiles.push(target);
    } catch {
      // skip locked/missing file
    }
  }
}

export function runCarefulDailyCleanup<T extends CleanupDeviceRecord = CleanupDeviceRecord>(
  options: DailyCleanupOptions<T>
): DailyCleanupResult<T> {
  const nowMs = options.nowMs ?? Date.now();
  const intervalMs = options.intervalMs ?? DAILY_CLEANUP_INTERVAL_MS;
  const orphanMediaGraceMs = options.orphanMediaGraceMs ?? ORPHAN_MEDIA_GRACE_MS;
  const staleTmpGraceMs = options.staleTmpGraceMs ?? STALE_TMP_GRACE_MS;
  const staleDeviceGraceMs = options.staleDeviceGraceMs ?? STALE_DEVICE_GRACE_MS;
  const ranAtIso = new Date(nowMs).toISOString();

  const existingState = readCleanupState(options.stateFilePath);
  if (!options.force && !shouldRunDailyCleanup(existingState?.lastRunAtIso, nowMs, intervalMs)) {
    return {
      skipped: true,
      ranAtIso,
      removedFiles: [],
      removedDeviceIds: [],
    };
  }

  const removedFiles: string[] = [];

  // 1. Clean temporary/junk leftovers in safe workspace & data folders
  cleanJunkFilesInDir(options.rootDir, nowMs, staleTmpGraceMs, removedFiles);
  cleanJunkFilesInDir(options.dataDir, nowMs, staleTmpGraceMs, removedFiles);
  cleanJunkFilesInDir(options.publicAssetsDir, nowMs, staleTmpGraceMs, removedFiles);
  cleanTempChatAttachmentsInAistudioDir(
    path.join(options.publicAssetsDir, 'aistudio'),
    nowMs,
    staleTmpGraceMs,
    removedFiles
  );
  cleanStaleDirIfExpired(
    path.join(options.rootDir, '.playwright-cli'),
    options.rootDir,
    nowMs,
    staleTmpGraceMs,
    removedFiles
  );

  // 2. Clean orphaned vignette files not referenced by any active or protected questionnaire
  const referencedBasenames = collectReferencedMediaBasenames(
    options.activeQuestionnaires,
    options.protectedMediaBasenames || []
  );
  cleanOrphanMediaInDir(
    options.publicVignettesDir,
    referencedBasenames,
    nowMs,
    orphanMediaGraceMs,
    removedFiles
  );
  cleanOrphanMediaInDir(
    options.vaultVignettesDir,
    referencedBasenames,
    nowMs,
    orphanMediaGraceMs,
    removedFiles
  );

  // 3. Prune empty/stale device sessions without touching active guests
  const activeQIds = new Set<string>();
  for (const q of options.activeQuestionnaires) {
    if (q && typeof q.id === 'string' && q.id.trim()) {
      activeQIds.add(q.id.trim());
    }
  }
  const deviceResult = options.devices
    ? pruneStaleDeviceRecords(options.devices, activeQIds, nowMs, staleDeviceGraceMs)
    : { devices: undefined, removedIds: [] };

  writeCleanupState(options.stateFilePath, {
    lastRunAtIso: ranAtIso,
    lastSummary: {
      removedFiles: removedFiles.map((f) => path.basename(f)),
      removedDeviceCount: deviceResult.removedIds.length,
    },
  });

  return {
    skipped: false,
    ranAtIso,
    removedFiles,
    removedDeviceIds: deviceResult.removedIds,
    prunedDevices: deviceResult.devices,
  };
}
