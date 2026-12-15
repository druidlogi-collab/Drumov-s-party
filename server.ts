import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INITIAL_DEMO_QUESTIONNAIRES,
  INITIAL_FAMILY_QUESTIONNAIRES,
  PURGED_TEST_QUESTIONNAIRE_IDS,
  DEFAULT_ORGANIZER_CONFIG,
  compareQuestionnairesNewestFirst,
  filterOutDuplicateNewSubmissions,
  upgradeQuestionnaireEmojiLabels,
  type BabyQuestionnaire,
  type OrganizerConfig,
} from './src/utils/revealLogic.ts';
import {
  deleteSpecificOrphanMediaFiles,
  runCarefulDailyCleanup,
} from './src/utils/dailyCleanup.ts';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT =
  process.env.PORT && process.env.PORT !== process.env.NGINX_PORT
    ? Number(process.env.PORT) || 3000
    : Number(process.env.DEFAULT_APP_PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'party-history-store.json');
const STORE_BACKUP_FILE = path.join(DATA_DIR, 'party-history-store.backup.json');
const STORE_TMP_FILE = path.join(DATA_DIR, 'party-history-store.tmp.json');
const DAILY_CLEANUP_STATE_FILE = path.join(DATA_DIR, 'daily-cleanup-state.json');
const VAULT_VIGNETTES_DIR = path.join(DATA_DIR, 'vignettes-vault');
const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets');
const PUBLIC_VIGNETTES_DIR = path.join(PUBLIC_ASSETS_DIR, 'vignettes');
const PUBLIC_STORE_BACKUP_FILE = path.join(PUBLIC_ASSETS_DIR, 'party-history-backup.json');
const PROTECTED_MEDIA_BASENAMES = [
  'q_1795982715251_valera_elena_live.mp4',
  'q_1796035056687_lxyh_live.mp4',
];

// Cap each 206 Partial Content video chunk to 8 MiB so every HTTP response stays
// well below Cloud Run's 32 MiB HTTP/1.1 response size limit while buffering smoothly on mobile.
const VIDEO_RANGE_CHUNK_BYTES = 8 * 1024 * 1024;
const VIDEO_MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

function getPairSharedBaseId(rawId: string): string {
  const clean = String(rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
  if (clean.endsWith('_1') || clean.endsWith('_2')) {
    return clean.slice(0, -2);
  }
  return clean || `q_${Date.now()}`;
}

function computeShortBase64Hash(base64Body: string): string {
  let h = 2166136261;
  const step = Math.max(1, Math.floor(base64Body.length / 512));
  for (let i = 0; i < base64Body.length; i += step) {
    h ^= base64Body.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= base64Body.length;
  return (h >>> 0).toString(36).slice(0, 6);
}

function extractBase64MediaToPublicFile(
  rawId: string,
  dataUrl: string | undefined,
  kind: 'photo' | 'video'
): string | undefined {
  if (!dataUrl || typeof dataUrl !== 'string') return undefined;
  if (!dataUrl.startsWith('data:')) return dataUrl;

  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  const base64Body = dataUrl.slice(commaIdx + 1);
  if (!base64Body) return undefined;

  let ext = kind === 'photo' ? '.jpg' : '.mp4';
  if (kind === 'photo') {
    if (header.includes('image/png')) ext = '.png';
    else if (header.includes('image/webp')) ext = '.webp';
  } else {
    if (header.includes('video/webm')) ext = '.webm';
    else if (header.includes('video/quicktime')) ext = '.mov';
  }

  const baseId = getPairSharedBaseId(rawId);
  const contentHash = computeShortBase64Hash(base64Body);
  const fileName = `${baseId}_${kind === 'photo' ? 'photo' : 'live'}_${contentHash}${ext}`;
  const publicUrl = `/assets/vignettes/${fileName}`;
  const fullTarget = path.join(PUBLIC_VIGNETTES_DIR, fileName);
  const vaultDir = path.join(DATA_DIR, 'vignettes-vault');
  const vaultTarget = path.join(vaultDir, fileName);

  try {
    const buf = Buffer.from(base64Body, 'base64');
    if (!fs.existsSync(PUBLIC_VIGNETTES_DIR)) {
      fs.mkdirSync(PUBLIC_VIGNETTES_DIR, { recursive: true });
    }
    if (!fs.existsSync(fullTarget)) {
      fs.writeFileSync(fullTarget, buf);
    }
    if (!fs.existsSync(vaultDir)) {
      fs.mkdirSync(vaultDir, { recursive: true });
    }
    if (!fs.existsSync(vaultTarget)) {
      fs.writeFileSync(vaultTarget, buf);
    }
    return publicUrl;
  } catch (err) {
    console.warn(`Could not extract ${kind} to ${fullTarget}:`, err);
    return dataUrl;
  }
}

function syncVignettesVaultOnStartup(): void {
  const vaultDir = path.join(DATA_DIR, 'vignettes-vault');
  try {
    if (!fs.existsSync(PUBLIC_VIGNETTES_DIR)) {
      fs.mkdirSync(PUBLIC_VIGNETTES_DIR, { recursive: true });
    }
    if (!fs.existsSync(vaultDir)) {
      fs.mkdirSync(vaultDir, { recursive: true });
    }
    for (const f of fs.readdirSync(vaultDir)) {
      const src = path.join(vaultDir, f);
      const dst = path.join(PUBLIC_VIGNETTES_DIR, f);
      if (!fs.existsSync(dst) && fs.statSync(src).isFile()) {
        fs.copyFileSync(src, dst);
      }
    }
    for (const f of fs.readdirSync(PUBLIC_VIGNETTES_DIR)) {
      const src = path.join(PUBLIC_VIGNETTES_DIR, f);
      const dst = path.join(vaultDir, f);
      if (!fs.existsSync(dst) && fs.statSync(src).isFile()) {
        fs.copyFileSync(src, dst);
      }
    }
  } catch (err) {
    console.warn('Could not sync vignettes vault on startup:', err);
  }
}
syncVignettesVaultOnStartup();

function externalizeQuestionnaireMedia(item: BabyQuestionnaire): BabyQuestionnaire {
  const extractedPhoto = extractBase64MediaToPublicFile(item.id, item.guestPhotoDataUrl, 'photo');
  const extractedVideo = extractBase64MediaToPublicFile(item.id, item.voiceWishDataUrl, 'video');
  const nextPhoto =
    extractedPhoto &&
    extractedPhoto.startsWith('/assets/vignettes/') &&
    !resolvePublicOrDistAsset(extractedPhoto)
      ? item.guestPhotoDataUrl
      : extractedPhoto;
  const nextVideo =
    extractedVideo &&
    extractedVideo.startsWith('/assets/vignettes/') &&
    !resolvePublicOrDistAsset(extractedVideo)
      ? item.voiceWishDataUrl
      : extractedVideo;
  if (nextPhoto === item.guestPhotoDataUrl && nextVideo === item.voiceWishDataUrl) {
    return item;
  }
  return {
    ...item,
    guestPhotoDataUrl: nextPhoto,
    voiceWishDataUrl: nextVideo,
  };
}

function resolvePublicOrDistAsset(reqPath: string): string | null {
  let decodedPath = reqPath;
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch {
    return null;
  }
  const normalizedRel = decodedPath.replace(/^\/+/, '');
  if (!normalizedRel || normalizedRel.includes('..') || normalizedRel.includes('\0')) {
    return null;
  }
  const candidateRoots = Array.from(
    new Set([
      path.join(process.cwd(), 'public'),
      path.join(SERVER_DIR, 'public'),
      path.join(process.cwd(), 'dist'),
      path.join(SERVER_DIR, 'dist'),
    ])
  );
  for (const root of candidateRoots) {
    const resolvedRoot = path.resolve(root);
    const candidate = path.resolve(resolvedRoot, normalizedRel);
    if (!candidate.startsWith(resolvedRoot + path.sep)) {
      continue;
    }
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // try next root
    }
  }
  if (normalizedRel.startsWith('assets/vignettes/')) {
    const baseName = path.basename(normalizedRel);
    const vaultCandidate = path.resolve(DATA_DIR, 'vignettes-vault', baseName);
    if (vaultCandidate.startsWith(path.resolve(DATA_DIR, 'vignettes-vault') + path.sep)) {
      try {
        if (fs.existsSync(vaultCandidate) && fs.statSync(vaultCandidate).isFile()) {
          return vaultCandidate;
        }
      } catch {
        // ignore
      }
    }
  }
  return null;
}

interface PersistedDeviceRecord {
  deviceId: string;
  hasCompletedQuestionnaire: boolean;
  hasLearnedGender: boolean;
  unlocked: boolean;
  participantName?: string;
  relation?: string;
  questionnaireId?: string;
  questionnaireIds?: string[];
  updatedAtIso: string;
}

interface PersistedPartyStore {
  questionnaires: BabyQuestionnaire[];
  deletedIds?: string[];
  clearedAllAtIso?: string;
  devices?: Record<string, PersistedDeviceRecord>;
  organizerConfig: OrganizerConfig;
  updatedAtIso: string;
}

function hydrateQuestionnairesList(
  rawList: BabyQuestionnaire[],
  deletedSet: Set<string>,
  clearedAllAtIso?: string
): BabyQuestionnaire[] {
  const hydrated = rawList
    .filter((q) => {
      if (!q || typeof q.id !== 'string' || q.id === 'verify-q-1' || deletedSet.has(q.id)) {
        return false;
      }
      if (clearedAllAtIso && q.id.startsWith('demo_')) {
        return false;
      }
      return true;
    })
    .map((q) => externalizeQuestionnaireMedia(upgradeQuestionnaireEmojiLabels(q)));

  const videoById = new Map<string, string>();
  const photoById = new Map<string, string>();
  for (const item of hydrated) {
    if (item.voiceWishDataUrl) {
      videoById.set(item.id, item.voiceWishDataUrl);
    }
    if (item.guestPhotoDataUrl) {
      photoById.set(item.id, item.guestPhotoDataUrl);
    }
  }
  return hydrated.map((item) => {
    const siblingId = item.id.endsWith('_1')
      ? `${item.id.slice(0, -2)}_2`
      : item.id.endsWith('_2')
        ? `${item.id.slice(0, -2)}_1`
        : undefined;
    if (!siblingId) return item;
    const siblingVideo = !item.voiceWishDataUrl ? videoById.get(siblingId) : undefined;
    const siblingPhoto = !item.guestPhotoDataUrl ? photoById.get(siblingId) : undefined;
    if (!siblingVideo && !siblingPhoto) return item;
    return {
      ...item,
      guestPhotoDataUrl: item.guestPhotoDataUrl || siblingPhoto,
      voiceWishDataUrl: item.voiceWishDataUrl || siblingVideo,
    };
  });
}

let cachedStoreInMemory: PersistedPartyStore | null = null;

function readPersistedStore(): PersistedPartyStore {
  if (cachedStoreInMemory) {
    return cachedStoreInMemory;
  }
  const candidateFiles = [STORE_FILE, STORE_BACKUP_FILE, PUBLIC_STORE_BACKUP_FILE];
  for (const filePath of candidateFiles) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.questionnaires)) {
          const deletedIds: string[] = Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [];
          const deletedSet = new Set<string>([...deletedIds, ...PURGED_TEST_QUESTIONNAIRE_IDS]);
          const clearedAllAtIso =
            typeof parsed.clearedAllAtIso === 'string' ? parsed.clearedAllAtIso : undefined;
          const devices: Record<string, PersistedDeviceRecord> =
            parsed.devices && typeof parsed.devices === 'object' ? parsed.devices : {};

          const primaryQuestionnaires = hydrateQuestionnairesList(
            [...INITIAL_FAMILY_QUESTIONNAIRES, ...(parsed.questionnaires as BabyQuestionnaire[])],
            deletedSet,
            clearedAllAtIso
          );

          const byId = new Map<string, BabyQuestionnaire>();
          for (const q of primaryQuestionnaires) {
            byId.set(q.id, q);
          }
          const questionnaires = Array.from(byId.values()).sort(
            compareQuestionnairesNewestFirst
          );

          cachedStoreInMemory = {
            questionnaires,
            deletedIds: Array.from(deletedSet),
            clearedAllAtIso,
            devices,
            organizerConfig:
              parsed.organizerConfig &&
              typeof parsed.organizerConfig.contrastColorMode === 'boolean'
                ? parsed.organizerConfig
                : DEFAULT_ORGANIZER_CONFIG,
            updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
          };
          return cachedStoreInMemory;
        }
      }
    } catch (err) {
      console.warn(`Could not read persisted store from ${filePath}:`, err);
    }
  }

  cachedStoreInMemory = {
    questionnaires: [...INITIAL_FAMILY_QUESTIONNAIRES, ...INITIAL_DEMO_QUESTIONNAIRES],
    deletedIds: [...PURGED_TEST_QUESTIONNAIRE_IDS],
    devices: {},
    organizerConfig: DEFAULT_ORGANIZER_CONFIG,
    updatedAtIso: new Date().toISOString(),
  };
  return cachedStoreInMemory;
}

function writePersistedStore(store: PersistedPartyStore): void {
  store.questionnaires = store.questionnaires.map((q) => externalizeQuestionnaireMedia(q));
  cachedStoreInMemory = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized = JSON.stringify(store, null, 2);
    fs.writeFileSync(STORE_TMP_FILE, serialized, 'utf-8');
    fs.renameSync(STORE_TMP_FILE, STORE_FILE);
    fs.writeFileSync(STORE_BACKUP_FILE, serialized, 'utf-8');
    if (fs.existsSync(PUBLIC_ASSETS_DIR)) {
      fs.writeFileSync(PUBLIC_STORE_BACKUP_FILE, serialized, 'utf-8');
    }
  } catch (err) {
    console.error('Failed to write persisted store:', err);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  // Serve Service Worker script directly with strict no-cache headers so updates propagate cleanly
  app.get('/sw.js', (_req, res, next) => {
    const swPath = resolvePublicOrDistAsset('/sw.js');
    if (!swPath) {
      next();
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    res.sendFile(swPath);
  });

  // Stream video files from public/ or dist/ in <= 2 MiB HTTP 206 chunks so large MP4s
  // stream reliably through Cloud Run's 32 MiB HTTP/1.1 response size limit in production.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const ext = path.extname(req.path).toLowerCase();
    const contentType = VIDEO_MIME_BY_EXT[ext];
    if (!contentType) {
      next();
      return;
    }

    const filePath = resolvePublicOrDistAsset(req.path);
    if (!filePath) {
      next();
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      next();
      return;
    }

    const fileSize = stat.size;
    const etag = `W/"${fileSize.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const commonHeaders: Record<string, string | number> = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=86400',
      ETag: etag,
      'Last-Modified': stat.mtime.toUTCString(),
      'X-Content-Type-Options': 'nosniff',
    };

    const rangeHeader = req.headers.range;
    if (!rangeHeader && req.headers['if-none-match'] === etag) {
      res.writeHead(304, commonHeaders);
      res.end();
      return;
    }

    if (req.method === 'HEAD') {
      res.writeHead(200, {
        ...commonHeaders,
        'Content-Length': fileSize,
      });
      res.end();
      return;
    }

    if (rangeHeader && /^bytes=/i.test(rangeHeader)) {
      const rangeSpec = rangeHeader.replace(/^bytes=/i, '').split(',')[0].trim();
      const dashIdx = rangeSpec.indexOf('-');
      if (dashIdx === -1) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        res.end();
        return;
      }

      const startStr = rangeSpec.slice(0, dashIdx).trim();
      const endStr = rangeSpec.slice(dashIdx + 1).trim();

      let start: number;
      let requestedEnd: number;

      if (startStr === '' && endStr !== '') {
        // Suffix byte-range request (e.g., bytes=-131072) used to read moov atom at EOF
        const suffixLen = Number.parseInt(endStr, 10);
        if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
          res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
          res.end();
          return;
        }
        start = Math.max(0, fileSize - suffixLen);
        requestedEnd = fileSize - 1;
      } else {
        start = Number.parseInt(startStr, 10);
        requestedEnd = endStr ? Number.parseInt(endStr, 10) : fileSize - 1;
      }

      if (
        !Number.isFinite(start) ||
        !Number.isFinite(requestedEnd) ||
        start < 0 ||
        start >= fileSize ||
        requestedEnd < start
      ) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        res.end();
        return;
      }

      const end = Math.min(
        requestedEnd,
        start + VIDEO_RANGE_CHUNK_BYTES - 1,
        fileSize - 1
      );
      const chunkLength = end - start + 1;

      res.writeHead(206, {
        ...commonHeaders,
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': chunkLength,
      });

      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) {
          res.sendStatus(500);
        } else {
          res.end();
        }
      });
      res.on('close', () => {
        stream.destroy();
      });
      stream.pipe(res);
      return;
    }

    // For non-Range GET requests on large video files (> 2 MiB), return the first 2 MiB chunk
    // with 206 Partial Content? No: RFC requires 200 for non-Range requests, so stream chunked
    // without exceeding small buffers; small files include exact Content-Length.
    if (fileSize <= VIDEO_RANGE_CHUNK_BYTES) {
      res.writeHead(200, {
        ...commonHeaders,
        'Content-Length': fileSize,
      });
    } else {
      res.writeHead(200, commonHeaders);
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.sendStatus(500);
      } else {
        res.end();
      }
    });
    res.on('close', () => {
      stream.destroy();
    });
    stream.pipe(res);
  });

  app.use(express.static(path.join(process.cwd(), 'public')));
  if (SERVER_DIR !== process.cwd()) {
    app.use(express.static(path.join(SERVER_DIR, 'public')));
  }

  // Ensure initial store exists on disk
  const initialStore = readPersistedStore();
  if (!fs.existsSync(STORE_FILE)) {
    writePersistedStore(initialStore);
  }

  const executeScheduledDailyCleanup = () => {
    try {
      const store = readPersistedStore();
      const result = runCarefulDailyCleanup({
        rootDir: process.cwd(),
        dataDir: DATA_DIR,
        publicAssetsDir: PUBLIC_ASSETS_DIR,
        publicVignettesDir: PUBLIC_VIGNETTES_DIR,
        vaultVignettesDir: VAULT_VIGNETTES_DIR,
        stateFilePath: DAILY_CLEANUP_STATE_FILE,
        activeQuestionnaires: store.questionnaires,
        protectedMediaBasenames: PROTECTED_MEDIA_BASENAMES,
        devices: store.devices,
      });
      if (!result.skipped) {
        if (result.removedDeviceIds.length > 0 && result.prunedDevices) {
          store.devices = result.prunedDevices;
          store.updatedAtIso = result.ranAtIso;
          writePersistedStore(store);
        }
        if (result.removedFiles.length > 0 || result.removedDeviceIds.length > 0) {
          console.log(
            `Daily cleanup completed: removed ${result.removedFiles.length} stale file(s), ${result.removedDeviceIds.length} stale device record(s).`
          );
        }
      }
    } catch (err) {
      console.warn('Daily cleanup check failed:', err);
    }
  };

  executeScheduledDailyCleanup();
  const cleanupCheckTimer = setInterval(executeScheduledDailyCleanup, 60 * 60 * 1000);
  if (typeof cleanupCheckTimer.unref === 'function') {
    cleanupCheckTimer.unref();
  }

  // GET /api/party-state -> returns persisted questionnaires, devices & organizer config
  app.get('/api/party-state', (req, res) => {
    const store = readPersistedStore();
    const knownParam = typeof req.query.knownMediaIds === 'string' ? req.query.knownMediaIds : '';
    if (knownParam) {
      const knownSet = new Set(
        knownParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
      if (knownSet.size > 0) {
        res.json({
          ...store,
          questionnaires: store.questionnaires.map((q) =>
            knownSet.has(q.id) && q.voiceWishDataUrl
              ? { ...q, voiceWishDataUrl: undefined }
              : q
          ),
        });
        return;
      }
    }
    res.json(store);
  });

  // POST /api/party-state/devices -> persists device completion state on server
  app.post('/api/party-state/devices', (req, res) => {
    const store = readPersistedStore();
    const device = req.body?.device as PersistedDeviceRecord | undefined;
    if (device && typeof device.deviceId === 'string' && device.deviceId.trim()) {
      const cleanDevId = device.deviceId.trim();
      store.devices = store.devices || {};
      store.devices[cleanDevId] = {
        deviceId: cleanDevId,
        hasCompletedQuestionnaire: Boolean(device.hasCompletedQuestionnaire),
        hasLearnedGender: Boolean(device.hasLearnedGender),
        unlocked: Boolean(device.unlocked),
        participantName: device.participantName,
        relation: device.relation,
        questionnaireId: device.questionnaireId,
        questionnaireIds: Array.isArray(device.questionnaireIds)
          ? device.questionnaireIds
          : device.questionnaireId
            ? [device.questionnaireId]
            : undefined,
        updatedAtIso: device.updatedAtIso || new Date().toISOString(),
      };
      store.updatedAtIso = new Date().toISOString();
      writePersistedStore(store);
    }
    res.json({ ok: true, devices: store.devices });
  });

  // POST /api/party-state/questionnaires -> adds 1 or 2 new questionnaires from any device to shared history
  app.post('/api/party-state/questionnaires', (req, res) => {
    const store = readPersistedStore();
    const deletedSet = new Set(store.deletedIds || []);
    const isExplicitNewSubmission = Boolean(req.body?.isNewSubmission === true);
    const incoming: BabyQuestionnaire[] = Array.isArray(req.body?.items)
      ? req.body.items
      : Array.isArray(req.body?.questionnaires)
        ? req.body.questionnaires
        : Array.isArray(req.body?.records)
          ? req.body.records
          : req.body?.item
            ? [req.body.item]
            : [];

    if (incoming.length > 0) {
      const validIncoming = incoming.filter((item) => {
        if (!item || typeof item.id !== 'string') return false;
        // Background sync must NEVER resurrect an admin-deleted record or a demo record after clear
        if (!isExplicitNewSubmission) {
          if (deletedSet.has(item.id)) return false;
          if (store.clearedAllAtIso && item.id.startsWith('demo_')) {
            return false;
          }
        }
        return true;
      });

      const targetIncoming = isExplicitNewSubmission
        ? filterOutDuplicateNewSubmissions(validIncoming, store.questionnaires)
        : validIncoming;

      for (const item of targetIncoming) {
        if (isExplicitNewSubmission) {
          deletedSet.delete(item.id);
        }

        const existingSameId = store.questionnaires.find((q) => q && q.id === item.id);
        const mergedItem: BabyQuestionnaire = existingSameId
          ? {
              ...existingSameId,
              ...item,
              guestPhotoDataUrl: item.guestPhotoDataUrl || existingSameId.guestPhotoDataUrl,
              voiceWishDataUrl: item.voiceWishDataUrl || existingSameId.voiceWishDataUrl,
            }
          : item;

        store.questionnaires = [
          mergedItem,
          ...store.questionnaires.filter(
            (q) => q && q.id !== mergedItem.id && !deletedSet.has(q.id)
          ),
        ];
      }

      store.questionnaires.sort(compareQuestionnairesNewestFirst);
      store.deletedIds = Array.from(deletedSet);
      store.updatedAtIso = new Date().toISOString();
      writePersistedStore(store);
    }

    res.json(store);
  });

  // PATCH /api/party-state/questionnaires/:id/video -> overwrites ONLY the video on this questionnaire, preserving name, wish & answers
  app.patch('/api/party-state/questionnaires/:id/video', (req, res) => {
    const store = readPersistedStore();
    const targetId = req.params.id;
    const rawVideo = typeof req.body?.voiceWishDataUrl === 'string' ? req.body.voiceWishDataUrl : '';
    if (!targetId || !rawVideo) {
      res.status(400).json({ error: 'Missing questionnaire id or voiceWishDataUrl' });
      return;
    }

    const sanitizedTargetId = targetId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const idx = store.questionnaires.findIndex(
      (q) =>
        q &&
        (q.id === targetId ||
          q.id === sanitizedTargetId ||
          q.id.replace(/[^a-zA-Z0-9_-]/g, '_') === sanitizedTargetId)
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }

    const existing = store.questionnaires[idx];
    const extractedVideoUrl =
      extractBase64MediaToPublicFile(existing.id, rawVideo, 'video') || rawVideo;
    const updatedAtIso =
      typeof req.body?.updatedAtIso === 'string' && req.body.updatedAtIso
        ? req.body.updatedAtIso
        : new Date().toISOString();

    const updatedItem: BabyQuestionnaire = {
      ...existing,
      voiceWishDataUrl: extractedVideoUrl,
      updatedAtIso,
    };

    store.questionnaires = store.questionnaires.map((q, i) => (i === idx ? updatedItem : q));
    store.updatedAtIso = updatedAtIso;
    writePersistedStore(store);

    if (existing.voiceWishDataUrl && existing.voiceWishDataUrl !== extractedVideoUrl) {
      deleteSpecificOrphanMediaFiles(
        [existing.voiceWishDataUrl],
        store.questionnaires,
        PROTECTED_MEDIA_BASENAMES,
        PUBLIC_VIGNETTES_DIR,
        VAULT_VIGNETTES_DIR
      );
    }

    res.json({ ok: true, item: updatedItem, questionnaires: store.questionnaires });
  });

  // PUT /api/party-state/questionnaires -> replaces full list (used on sync/clear/delete)
  app.put('/api/party-state/questionnaires', (req, res) => {
    const store = readPersistedStore();
    const deletedSet = new Set(store.deletedIds || []);
    if (Array.isArray(req.body?.questionnaires)) {
      const incoming = (req.body.questionnaires as BabyQuestionnaire[]).filter(
        (q: BabyQuestionnaire) => q && typeof q.id === 'string' && !deletedSet.has(q.id)
      );
      const incomingIds = new Set(incoming.map((q) => q.id));
      for (const prev of store.questionnaires) {
        if (prev?.id && !incomingIds.has(prev.id)) {
          deletedSet.add(prev.id);
        }
      }
      store.questionnaires = incoming;
      store.deletedIds = Array.from(deletedSet);
      store.updatedAtIso = new Date().toISOString();
      writePersistedStore(store);
    }
    res.json(store);
  });

  // DELETE /api/party-state/questionnaires/:id -> permanently deletes a questionnaire
  app.delete('/api/party-state/questionnaires/:id', (req, res) => {
    const store = readPersistedStore();
    const targetId = req.params.id;
    const sanitizedTargetId = targetId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const deletedSet = new Set(store.deletedIds || []);
    deletedSet.add(targetId);
    deletedSet.add(sanitizedTargetId);

    const remaining: BabyQuestionnaire[] = [];
    const affectedOwnerIds = new Set<string>();
    const candidateRemovedUrls: (string | undefined)[] = [];
    for (const q of store.questionnaires) {
      if (!q || typeof q.id !== 'string') continue;
      const isSameTarget =
        q.id === targetId ||
        q.id === sanitizedTargetId ||
        q.id.replace(/[^a-zA-Z0-9_-]/g, '_') === sanitizedTargetId;
      if (isSameTarget) {
        deletedSet.add(q.id);
        candidateRemovedUrls.push(q.guestPhotoDataUrl, q.voiceWishDataUrl);
        if (q.ownerId) {
          affectedOwnerIds.add(q.ownerId);
        }
      } else {
        remaining.push(q);
      }
    }

    // Only clear a device record if none of its questionnaires remain active
    for (const ownerId of affectedOwnerIds) {
      const stillHasRemaining = remaining.some((r) => r.ownerId === ownerId);
      if (!stillHasRemaining && store.devices && store.devices[ownerId]) {
        delete store.devices[ownerId];
      }
    }

    store.questionnaires = remaining;
    store.deletedIds = Array.from(deletedSet);
    store.updatedAtIso = new Date().toISOString();
    writePersistedStore(store);

    deleteSpecificOrphanMediaFiles(
      candidateRemovedUrls,
      remaining,
      PROTECTED_MEDIA_BASENAMES,
      PUBLIC_VIGNETTES_DIR,
      VAULT_VIGNETTES_DIR
    );

    res.json(store);
  });

  // DELETE /api/party-state/questionnaires -> permanently clears all questionnaires
  app.delete('/api/party-state/questionnaires', (_req, res) => {
    const store = readPersistedStore();
    const deletedSet = new Set(store.deletedIds || []);
    const candidateRemovedUrls: (string | undefined)[] = [];
    for (const q of store.questionnaires) {
      if (q && q.id) {
        deletedSet.add(q.id);
        candidateRemovedUrls.push(q.guestPhotoDataUrl, q.voiceWishDataUrl);
      }
    }
    for (const demo of INITIAL_DEMO_QUESTIONNAIRES) {
      deletedSet.add(demo.id);
    }
    store.questionnaires = [];
    store.deletedIds = Array.from(deletedSet);
    store.devices = {};
    store.clearedAllAtIso = new Date().toISOString();
    store.updatedAtIso = new Date().toISOString();
    writePersistedStore(store);

    deleteSpecificOrphanMediaFiles(
      candidateRemovedUrls,
      [],
      PROTECTED_MEDIA_BASENAMES,
      PUBLIC_VIGNETTES_DIR,
      VAULT_VIGNETTES_DIR
    );

    res.json(store);
  });

  // PUT /api/party-state/organizer-config -> saves organizer config
  app.put('/api/party-state/organizer-config', (req, res) => {
    const store = readPersistedStore();
    if (req.body?.organizerConfig) {
      store.organizerConfig = req.body.organizerConfig;
      store.updatedAtIso = new Date().toISOString();
      writePersistedStore(store);
    }
    res.json(store);
  });

  const distPath = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'))
    ? path.join(process.cwd(), 'dist')
    : path.join(SERVER_DIR, 'dist');
  const publicPath = fs.existsSync(path.join(process.cwd(), 'public'))
    ? path.join(process.cwd(), 'public')
    : path.join(SERVER_DIR, 'public');
  const distIndexHtml = path.join(distPath, 'index.html');
  const isProductionStart =
    process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';

  if (!isProductionStart || !fs.existsSync(distIndexHtml)) {
    app.use((req, res, next) => {
      if (req.path.startsWith('/assets/') || req.path.startsWith('/api/')) {
        if (!resolvePublicOrDistAsset(req.path)) {
          res.sendStatus(404);
          return;
        }
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.use(express.static(publicPath));
    app.use((req, res) => {
      if (req.path.startsWith('/assets/') || req.path.startsWith('/api/')) {
        res.sendStatus(404);
        return;
      }
      res.sendFile(distIndexHtml);
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
  httpServer.on('error', (err) => {
    console.error(`Server failed to listen on port ${PORT}:`, err);
    process.exit(1);
  });
}

startServer();
