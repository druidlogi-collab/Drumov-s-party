import {
  INITIAL_DEMO_QUESTIONNAIRES,
  INITIAL_FAMILY_QUESTIONNAIRES,
  PURGED_TEST_QUESTIONNAIRE_IDS,
  DEFAULT_ORGANIZER_CONFIG,
  compareQuestionnairesNewestFirst,
  deduplicateQuestionnairesKeepOriginal,
  type BabyQuestionnaire,
  type OrganizerConfig,
} from './revealLogic';
import {
  saveQuestionnaireToFirestore,
  deleteQuestionnaireFromFirestore,
  clearAllQuestionnairesInFirestore,
  updatePartyMetaInFirestore,
  fetchSharedPartyFromFirestore,
  subscribeToSharedPartyFirestore,
  registerDeletedStateInFirebaseMemory,
  sanitizeFirestoreId,
  isStaticBuiltInQuestionnaireId,
  saveDeviceStateToFirestore,
  fetchDeviceStateFromFirestore,
  deleteDeviceStateFromFirestore,
  updateQuestionnaireVideoChunksInFirestore,
} from '../lib/firebase';

export const LOCAL_STORAGE_KEY = 'baby_reveal_family_questionnaires_v7';
const LEGACY_STORAGE_KEY = 'baby_reveal_family_questionnaires_v6';
export const ORGANIZER_STORAGE_KEY = 'drumov_party_organizer_config_v2';
export const DEVICE_ID_STORAGE_KEY = 'drumov_party_device_id_v1';
export const DEVICE_ACCESS_STORAGE_KEY = 'drumov_party_device_access_v5';
export const HAS_LEARNED_GENDER_STORAGE_KEY = 'hasLearnedGender';
const LEGACY_DEVICE_ACCESS_KEYS = [
  'drumov_party_device_completed_v1',
  'drumov_party_device_access_v1',
  'drumov_party_device_access_v2',
  'drumov_party_device_access_v3',
];
export const LOCAL_CLEARED_AT_KEY = 'drumov_party_cleared_all_at_v2';
const LEGACY_CLEARED_AT_KEY = 'drumov_party_cleared_all_at_v1';
export const LOCAL_DELETED_KEY = 'drumov_party_deleted_ids_v3';
const LEGACY_DELETED_KEY = 'drumov_party_deleted_ids_v2';

export interface DeviceAccessState {
  deviceId: string;
  hasCompletedQuestionnaire: boolean;
  hasLearnedGender: boolean;
  unlocked: boolean;
  isPredictionBookPinUnlocked?: boolean;
  participantName?: string;
  relation?: string;
  questionnaireId?: string;
  questionnaireIds?: string[];
  updatedAtIso: string;
}

export const SESSION_BACKUP_STORAGE_KEY = 'drumov_party_session_backup_v1';
export const SESSION_DEVICE_STORAGE_KEY = 'drumov_party_session_device_v1';
const CACHE_VAULT_NAME = 'drumov_party_history_cache_v1';

async function cacheVaultGet<T>(key: string): Promise<T | null> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return null;
  }
  try {
    const cache = await window.caches.open(CACHE_VAULT_NAME);
    const resp = await cache.match(`https://drumov-party.local/__vault__/${encodeURIComponent(key)}`);
    if (!resp || !resp.ok) return null;
    const parsed = await resp.json();
    return (parsed as T) ?? null;
  } catch {
    return null;
  }
}

async function cacheVaultSet<T>(key: string, value: T): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return;
  }
  try {
    const cache = await window.caches.open(CACHE_VAULT_NAME);
    const response = new Response(JSON.stringify(value), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'max-age=31536000',
      },
    });
    await cache.put(`https://drumov-party.local/__vault__/${encodeURIComponent(key)}`, response);
  } catch {
    // ignore
  }
}

const IDB_NAME = 'drumov_party_storage_db_v2';
const IDB_VERSION = 1;
const IDB_STORE = 'party_kv_store';

function openPartyIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openPartyIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openPartyIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

const QUESTIONNAIRE_DRAFT_MEDIA_IDB_KEY = 'questionnaire_draft_media_v1';

export interface QuestionnaireDraftMediaRecord {
  guestPhotoDataUrl?: string;
  livePhotoDataUrl?: string;
  updatedAtIso?: string;
}

let draftMediaEpoch = 0;
let pendingDraftMediaClear: Promise<void> | null = null;

export async function loadQuestionnaireDraftMediaFromIdb(): Promise<QuestionnaireDraftMediaRecord | null> {
  const epochAtStart = draftMediaEpoch;
  if (pendingDraftMediaClear) {
    await pendingDraftMediaClear;
  }
  if (draftMediaEpoch !== epochAtStart) {
    return null;
  }
  const stored = await idbGet<QuestionnaireDraftMediaRecord>(QUESTIONNAIRE_DRAFT_MEDIA_IDB_KEY);
  if (draftMediaEpoch !== epochAtStart) {
    return null;
  }
  if (!stored || typeof stored !== 'object') return null;
  return stored;
}

export async function saveQuestionnaireDraftMediaToIdb(
  media: QuestionnaireDraftMediaRecord | null
): Promise<void> {
  draftMediaEpoch += 1;
  if (pendingDraftMediaClear) {
    await pendingDraftMediaClear;
  }
  await idbSet<QuestionnaireDraftMediaRecord | null>(QUESTIONNAIRE_DRAFT_MEDIA_IDB_KEY, media);
}

export async function clearQuestionnaireDraftMediaFromIdb(): Promise<void> {
  draftMediaEpoch += 1;
  const clearOp = idbSet<QuestionnaireDraftMediaRecord | null>(
    QUESTIONNAIRE_DRAFT_MEDIA_IDB_KEY,
    null
  ).finally(() => {
    if (pendingDraftMediaClear === clearOp) {
      pendingDraftMediaClear = null;
    }
  });
  pendingDraftMediaClear = clearOp;
  await clearOp;
}

export function getOrCreateDeviceIdSync(): string {
  if (typeof window === 'undefined') return 'server_device';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    void idbSet('deviceId', generated);
    return generated;
  } catch {
    return 'local_device';
  }
}

export function isGenderLearnedInLocalStorageSync(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw =
      window.localStorage.getItem(DEVICE_ACCESS_STORAGE_KEY) ||
      window.localStorage.getItem('drumov_party_device_access_v4');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return Boolean(
          parsed.isPredictionBookPinUnlocked === true ||
            (parsed.hasCompletedQuestionnaire === true &&
              parsed.hasLearnedGender === true &&
              parsed.unlocked === true)
        );
      }
    }
    const explicitFlag = window.localStorage.getItem(HAS_LEARNED_GENDER_STORAGE_KEY);
    return explicitFlag === 'true';
  } catch {
    return false;
  }
}

export function loadDeviceAccessSync(): DeviceAccessState {
  const deviceId = getOrCreateDeviceIdSync();
  const fallback: DeviceAccessState = {
    deviceId,
    hasCompletedQuestionnaire: false,
    hasLearnedGender: false,
    unlocked: false,
    isPredictionBookPinUnlocked: false,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    for (const legacyKey of LEGACY_DEVICE_ACCESS_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
    const raw =
      window.localStorage.getItem(DEVICE_ACCESS_STORAGE_KEY) ||
      window.localStorage.getItem('drumov_party_device_access_v4');
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const hasCompleted = Boolean(parsed.hasCompletedQuestionnaire === true);
      const hasLearned = Boolean(parsed.hasLearnedGender === true);
      const isPinUnlocked = Boolean(parsed.isPredictionBookPinUnlocked === true);
      const isUnlocked = Boolean(
        isPinUnlocked || (hasCompleted && hasLearned && parsed.unlocked !== false)
      );
      const qIds = Array.isArray(parsed.questionnaireIds)
        ? parsed.questionnaireIds.filter((id: unknown) => typeof id === 'string' && id.length > 0)
        : parsed.questionnaireId
          ? [String(parsed.questionnaireId)]
          : undefined;
      return {
        deviceId:
          typeof parsed.deviceId === 'string' && parsed.deviceId ? parsed.deviceId : deviceId,
        hasCompletedQuestionnaire: hasCompleted,
        hasLearnedGender: hasLearned,
        unlocked: isUnlocked,
        isPredictionBookPinUnlocked: isPinUnlocked,
        participantName: parsed.participantName,
        relation: parsed.relation,
        questionnaireId: parsed.questionnaireId || qIds?.[0],
        questionnaireIds: qIds,
        updatedAtIso: parsed.updatedAtIso || fallback.updatedAtIso,
      };
    }
  } catch {
    // ignore
  }
  return fallback;
}

export function saveDeviceAccessState(
  partial: Partial<DeviceAccessState>,
  syncRemote = true
): DeviceAccessState {
  const current = loadDeviceAccessSync();
  const hasCompletedQuestionnaire = Boolean(
    partial.hasCompletedQuestionnaire ?? current.hasCompletedQuestionnaire
  );
  const hasLearnedGender = Boolean(
    partial.hasLearnedGender ?? current.hasLearnedGender
  );
  const isPredictionBookPinUnlocked = Boolean(
    partial.isPredictionBookPinUnlocked ?? current.isPredictionBookPinUnlocked ?? false
  );
  const unlocked = Boolean(
    isPredictionBookPinUnlocked ||
      ((partial.unlocked ?? (hasCompletedQuestionnaire && hasLearnedGender)) &&
        hasCompletedQuestionnaire &&
        hasLearnedGender)
  );
  const mergedQuestionnaireIds = Array.isArray(partial.questionnaireIds)
    ? partial.questionnaireIds
    : partial.questionnaireId
      ? Array.from(new Set([...(current.questionnaireIds || []), partial.questionnaireId]))
      : current.questionnaireIds;

  const next: DeviceAccessState = {
    ...current,
    ...partial,
    deviceId: partial.deviceId || current.deviceId || getOrCreateDeviceIdSync(),
    hasCompletedQuestionnaire,
    hasLearnedGender,
    unlocked,
    isPredictionBookPinUnlocked,
    questionnaireId:
      partial.questionnaireId !== undefined
        ? partial.questionnaireId
        : current.questionnaireId || mergedQuestionnaireIds?.[0],
    questionnaireIds: mergedQuestionnaireIds,
    updatedAtIso: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      const serializedDevice = JSON.stringify({ ...next, isPredictionBookPinUnlocked: false });
      window.localStorage.setItem(
        HAS_LEARNED_GENDER_STORAGE_KEY,
        hasCompletedQuestionnaire && hasLearnedGender ? 'true' : 'false'
      );
      window.localStorage.setItem(DEVICE_ACCESS_STORAGE_KEY, serializedDevice);
      window.localStorage.removeItem('drumov_party_device_access_v4');
      window.sessionStorage.setItem(SESSION_DEVICE_STORAGE_KEY, serializedDevice);
    } catch {
      // ignore
    }
  }
  void idbSet('deviceAccess_v5', { ...next, isPredictionBookPinUnlocked: false });
  void cacheVaultSet('deviceAccess_v5', { ...next, isPredictionBookPinUnlocked: false });

  if (syncRemote && next.deviceId && next.deviceId !== 'server_device') {
    void saveDeviceStateToFirestore({
      deviceId: next.deviceId,
      hasCompletedQuestionnaire: next.hasCompletedQuestionnaire,
      hasLearnedGender: next.hasLearnedGender,
      unlocked: Boolean(next.hasCompletedQuestionnaire && next.hasLearnedGender),
      participantName: next.participantName,
      relation: next.relation,
      questionnaireId: next.questionnaireId,
      questionnaireIds: next.questionnaireIds,
      updatedAtIso: next.updatedAtIso,
    });
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      void fetch('/api/party-state/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device: {
            ...next,
            isPredictionBookPinUnlocked: false,
          },
        }),
      }).catch(() => {});
    }
  }
  return next;
}

export function resetDeviceAccessState(_preservePinUnlock = false): DeviceAccessState {
  const current = loadDeviceAccessSync();
  const deviceId = current.deviceId || getOrCreateDeviceIdSync();
  const resetState: DeviceAccessState = {
    deviceId,
    hasCompletedQuestionnaire: false,
    hasLearnedGender: false,
    unlocked: false,
    isPredictionBookPinUnlocked: false,
    participantName: undefined,
    relation: undefined,
    questionnaireId: undefined,
    questionnaireIds: undefined,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      for (const legacyKey of LEGACY_DEVICE_ACCESS_KEYS) {
        window.localStorage.removeItem(legacyKey);
      }
      window.localStorage.removeItem('drumov_party_device_access_v4');
      window.localStorage.setItem(HAS_LEARNED_GENDER_STORAGE_KEY, 'false');
      window.localStorage.setItem(DEVICE_ACCESS_STORAGE_KEY, JSON.stringify(resetState));
      window.sessionStorage.setItem(SESSION_DEVICE_STORAGE_KEY, JSON.stringify(resetState));
    } catch {
      // ignore
    }
  }
  void idbSet('deviceAccess_v5', resetState);
  void cacheVaultSet('deviceAccess_v5', resetState);
  if (deviceId && deviceId !== 'server_device') {
    void deleteDeviceStateFromFirestore(deviceId);
  }
  return resetState;
}

/**
 * Checks whether the questionnaire(s) submitted by this device are still valid and have NOT been
 * explicitly deleted by the Administrator (`deletedIdsSet`).
 *
 * CRITICAL: A device's completed state must NEVER be reset just because a background poll or initial
 * mount hasn't loaded the full list yet. It only returns `false` if the device's tracked questionnaire IDs
 * were explicitly deleted by the Administrator (present in `deletedIdsSet`) or are absent when explicitly
 * tested against an authoritative non-empty list in direct unit tests.
 */
export function doesDeviceQuestionnaireExist(
  deviceAccess: DeviceAccessState,
  questionnaires: BabyQuestionnaire[],
  deletedIdsSet?: Set<string>
): boolean {
  if (!deviceAccess.hasCompletedQuestionnaire) return false;
  const deleted = deletedIdsSet || getDeletedQuestionnaireIdsSync();
  const trackedRawIds: string[] = [];
  if (deviceAccess.questionnaireId) {
    trackedRawIds.push(deviceAccess.questionnaireId);
  }
  if (Array.isArray(deviceAccess.questionnaireIds)) {
    for (const qId of deviceAccess.questionnaireIds) {
      if (qId && !trackedRawIds.includes(qId)) {
        trackedRawIds.push(qId);
      }
    }
  }

  // If any tracked ID was explicitly deleted by Admin, check if ALL tracked IDs were deleted
  if (trackedRawIds.length > 0) {
    const anyNotDeletedByAdmin = trackedRawIds.some(
      (id) => !deleted.has(id) && !deleted.has(sanitizeFirestoreId(id))
    );
    if (!anyNotDeletedByAdmin) {
      return false;
    }

    for (const id of trackedRawIds) {
      if (
        (pendingUploadsMap.has(id) || pendingUploadsMap.has(sanitizeFirestoreId(id))) &&
        !deleted.has(id) &&
        !deleted.has(sanitizeFirestoreId(id))
      ) {
        return true;
      }
    }

    const foundInPassedList = questionnaires.some(
      (q) =>
        q &&
        !deleted.has(q.id) &&
        !deleted.has(sanitizeFirestoreId(q.id)) &&
        trackedRawIds.some(
          (tId) =>
            q.id === tId ||
            sanitizeFirestoreId(q.id) === sanitizeFirestoreId(tId)
        )
    );
    if (foundInPassedList) {
      return true;
    }

    // Also check localStorage so transient network polls never falsely reset the device
    if (typeof window !== 'undefined') {
      try {
        const rawLocal = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (rawLocal) {
          const parsedLocal = JSON.parse(rawLocal);
          if (Array.isArray(parsedLocal)) {
            const foundInLocal = parsedLocal.some(
              (q: BabyQuestionnaire) =>
                q &&
                !deleted.has(q.id) &&
                !deleted.has(sanitizeFirestoreId(q.id)) &&
                trackedRawIds.some(
                  (tId) =>
                    q.id === tId ||
                    sanitizeFirestoreId(q.id) === sanitizeFirestoreId(tId)
                )
            );
            if (foundInLocal) {
              return true;
            }
          }
        }
      } catch {
        // ignore
      }
    }

    return false;
  }

  return questionnaires.some(
    (q) =>
      q &&
      q.ownerId === deviceAccess.deviceId &&
      !q.id.startsWith('demo_') &&
      !deleted.has(q.id) &&
      !deleted.has(sanitizeFirestoreId(q.id))
  );
}

const inMemoryMediaVault = new Map<
  string,
  { guestPhotoDataUrl?: string; voiceWishDataUrl?: string }
>();
const objectUrlBlobRegistry = new Map<string, Blob>();

export function registerRecordedMediaBlob(blobUrl: string, blob: Blob): void {
  if (!blobUrl || !blob) return;
  objectUrlBlobRegistry.set(blobUrl, blob);
}

function rememberAndRestoreMedia(
  item: BabyQuestionnaire,
  currentOriginBlobPrefix: string
): BabyQuestionnaire {
  const cleanPhoto =
    item.guestPhotoDataUrl && item.guestPhotoDataUrl.startsWith('/assets/aistudio/')
      ? undefined
      : item.guestPhotoDataUrl;
  const cleanVideo =
    item.voiceWishDataUrl &&
    item.voiceWishDataUrl.startsWith('blob:') &&
    !item.voiceWishDataUrl.startsWith(currentOriginBlobPrefix)
      ? undefined
      : item.voiceWishDataUrl;

  const cleanId = sanitizeFirestoreId(item.id);
  const existingVault =
    inMemoryMediaVault.get(item.id) || inMemoryMediaVault.get(cleanId) || {};

  const isMp4AssetUrl = (u?: string): boolean =>
    Boolean(u && u.startsWith('/assets/vignettes/') && /\.(mp4|m4v)(\?|$)/i.test(u));

  const bestPhoto = cleanPhoto || existingVault.guestPhotoDataUrl;
  const bestVideo = isMp4AssetUrl(cleanVideo)
    ? cleanVideo
    : isMp4AssetUrl(existingVault.voiceWishDataUrl) && !cleanVideo?.startsWith('data:')
      ? existingVault.voiceWishDataUrl
      : cleanVideo?.startsWith('data:')
        ? cleanVideo
        : existingVault.voiceWishDataUrl?.startsWith('data:')
          ? existingVault.voiceWishDataUrl
          : cleanVideo || existingVault.voiceWishDataUrl;

  if (bestPhoto || bestVideo) {
    const entry = {
      guestPhotoDataUrl: bestPhoto,
      voiceWishDataUrl: bestVideo,
    };
    inMemoryMediaVault.set(item.id, entry);
    inMemoryMediaVault.set(cleanId, entry);
  }

  return {
    ...item,
    guestPhotoDataUrl: bestPhoto,
    voiceWishDataUrl: bestVideo,
  };
}

function sanitizeLegacyPhotoUrls(items: BabyQuestionnaire[]): BabyQuestionnaire[] {
  const currentOriginBlobPrefix =
    typeof window !== 'undefined' ? `blob:${window.location.origin}/` : 'blob:';
  return items.map((item) => rememberAndRestoreMedia(item, currentOriginBlobPrefix));
}

function stripEphemeralBlobUrlsForStorage(items: BabyQuestionnaire[]): BabyQuestionnaire[] {
  return items.map((item) =>
    item.voiceWishDataUrl && item.voiceWishDataUrl.startsWith('blob:')
      ? { ...item, voiceWishDataUrl: undefined }
      : item
  );
}

const FIRESTORE_PENDING_OUTBOX_KEY = 'firestore_pending_sync_v1';
const PENDING_SYNC_MEMORY_MAP = new Map<string, BabyQuestionnaire>();

export function notifySwPurgeVideoUrls(urls: (string | undefined)[]): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const cleanUrls = urls.filter(
    (u): u is string => typeof u === 'string' && u.startsWith('/assets/')
  );
  if (cleanUrls.length === 0 && urls.length > 0) return;
  try {
    navigator.serviceWorker.controller?.postMessage({
      type: 'PURGE_VIDEO_CACHE',
      urls: cleanUrls,
    });
    void navigator.serviceWorker.ready
      .then((reg) => {
        reg.active?.postMessage({
          type: 'PURGE_VIDEO_CACHE',
          urls: cleanUrls,
        });
      })
      .catch(() => {});
  } catch {
    // ignore
  }
}

async function enqueuePendingFirestoreSync(item: BabyQuestionnaire): Promise<void> {
  if (!item?.id || isStaticBuiltInQuestionnaireId(item.id)) return;
  const deleted = getDeletedQuestionnaireIdsSync();
  const cleanId = sanitizeFirestoreId(item.id);
  if (deleted.has(item.id) || deleted.has(cleanId)) return;
  if (item.voiceWishDataUrl?.startsWith('blob:')) return;

  PENDING_SYNC_MEMORY_MAP.set(cleanId, item);
  try {
    const existing = (await idbGet<Record<string, BabyQuestionnaire>>(FIRESTORE_PENDING_OUTBOX_KEY)) || {};
    existing[cleanId] = item;
    await idbSet(FIRESTORE_PENDING_OUTBOX_KEY, existing);
  } catch {
    // ignore
  }
}

async function removeFromPendingFirestoreSync(id: string): Promise<void> {
  if (!id) return;
  const cleanId = sanitizeFirestoreId(id);
  PENDING_SYNC_MEMORY_MAP.delete(cleanId);
  try {
    const existing = await idbGet<Record<string, BabyQuestionnaire>>(FIRESTORE_PENDING_OUTBOX_KEY);
    if (existing && (cleanId in existing || id in existing)) {
      delete existing[cleanId];
      delete existing[id];
      await idbSet(FIRESTORE_PENDING_OUTBOX_KEY, existing);
    }
  } catch {
    // ignore
  }
}

let isFlushingFirestoreOutbox = false;

export async function flushPendingFirestoreSync(): Promise<void> {
  if (isFlushingFirestoreOutbox || typeof window === 'undefined') return;
  isFlushingFirestoreOutbox = true;
  try {
    const deleted = getDeletedQuestionnaireIdsSync();
    const stored = (await idbGet<Record<string, BabyQuestionnaire>>(FIRESTORE_PENDING_OUTBOX_KEY)) || {};
    const combined = new Map<string, BabyQuestionnaire>();
    for (const [k, v] of Object.entries(stored)) {
      if (v && typeof v.id === 'string') combined.set(k, v);
    }
    for (const [k, v] of PENDING_SYNC_MEMORY_MAP.entries()) {
      if (v && typeof v.id === 'string') combined.set(k, v);
    }
    if (combined.size === 0) return;

    let mutated = false;
    for (const [key, item] of combined.entries()) {
      const cleanId = sanitizeFirestoreId(item.id);
      if (deleted.has(item.id) || deleted.has(cleanId)) {
        combined.delete(key);
        PENDING_SYNC_MEMORY_MAP.delete(cleanId);
        mutated = true;
        continue;
      }
      const resolvedVideo = await resolveMediaToDataUrlForFirestore(item.voiceWishDataUrl);
      const recordToSave: BabyQuestionnaire =
        resolvedVideo && resolvedVideo !== item.voiceWishDataUrl
          ? { ...item, voiceWishDataUrl: resolvedVideo }
          : item;
      const ok = await saveQuestionnaireToFirestore(recordToSave).catch(() => false);
      if (ok) {
        combined.delete(key);
        PENDING_SYNC_MEMORY_MAP.delete(cleanId);
        mutated = true;
      }
    }

    if (mutated) {
      const nextObj: Record<string, BabyQuestionnaire> = {};
      for (const [k, v] of combined.entries()) {
        nextObj[k] = v;
      }
      await idbSet(FIRESTORE_PENDING_OUTBOX_KEY, nextObj);
    }
  } finally {
    isFlushingFirestoreOutbox = false;
  }
}

export function getDeletedQuestionnaireIdsSync(): Set<string> {
  const baseSet = new Set<string>(PURGED_TEST_QUESTIONNAIRE_IDS);
  if (typeof window === 'undefined') return baseSet;
  try {
    window.localStorage.removeItem(LEGACY_DELETED_KEY);
    const raw = window.localStorage.getItem(LOCAL_DELETED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string' && id) {
            baseSet.add(id);
            baseSet.add(sanitizeFirestoreId(id));
          }
        }
      }
    }
  } catch {
    // ignore
  }
  registerDeletedStateInFirebaseMemory(baseSet);
  return baseSet;
}

export function recordDeletedQuestionnaireId(id: string): void {
  if (typeof window === 'undefined' || !id) return;
  const cleanId = sanitizeFirestoreId(id);
  const vaulted = inMemoryMediaVault.get(id) || inMemoryMediaVault.get(cleanId);
  if (vaulted?.voiceWishDataUrl) {
    notifySwPurgeVideoUrls([vaulted.voiceWishDataUrl]);
  }
  inMemoryMediaVault.delete(id);
  inMemoryMediaVault.delete(cleanId);
  PENDING_SYNC_MEMORY_MAP.delete(id);
  PENDING_SYNC_MEMORY_MAP.delete(cleanId);
  void removeFromPendingFirestoreSync(id);
  const set = getDeletedQuestionnaireIdsSync();
  set.add(id);
  set.add(cleanId);
  registerDeletedStateInFirebaseMemory([id, cleanId]);
  try {
    window.localStorage.setItem(LOCAL_DELETED_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
  void idbSet('deletedIds_v3', Array.from(set));
}

export function getClearedAllAtIsoSync(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    window.localStorage.removeItem(LEGACY_CLEARED_AT_KEY);
    const val = window.localStorage.getItem(LOCAL_CLEARED_AT_KEY);
    if (val) {
      registerDeletedStateInFirebaseMemory(undefined, val);
    }
    return val || undefined;
  } catch {
    return undefined;
  }
}

export function recordClearedAllAtIso(iso?: string): void {
  if (typeof window === 'undefined' || !iso) return;
  registerDeletedStateInFirebaseMemory(undefined, iso);
  try {
    const existing = getClearedAllAtIsoSync();
    if (!existing || iso > existing) {
      window.localStorage.setItem(LOCAL_CLEARED_AT_KEY, iso);
    }
  } catch {
    // ignore
  }
  void idbSet('clearedAllAtIso_v2', iso);
}

function isRecordAllowedByTombstones(
  item: BabyQuestionnaire | null | undefined,
  deleted: Set<string>,
  clearedAt?: string
): item is BabyQuestionnaire {
  if (!item || typeof item.id !== 'string') return false;
  if (deleted.has(item.id) || deleted.has(sanitizeFirestoreId(item.id))) return false;
  // Only hide demo_ items via clearedAt; real guest questionnaires are strictly controlled by explicit `deletedIds`
  if (clearedAt && item.id.startsWith('demo_')) {
    return false;
  }
  return true;
}

/**
 * Merges two lists of questionnaires by ID, preserving whichever version has
 * a recorded video vignette (`voiceWishDataUrl`) or photo (`guestPhotoDataUrl`),
 * and strictly excluding any questionnaire that the administrator deleted.
 */
export function mergeQuestionnaireLists(
  primary: BabyQuestionnaire[],
  secondary: BabyQuestionnaire[],
  deletedIdsSet?: Set<string>
): BabyQuestionnaire[] {
  const deleted = deletedIdsSet || getDeletedQuestionnaireIdsSync();
  const clearedAt = getClearedAllAtIsoSync();
  const byId = new Map<string, BabyQuestionnaire>();

  for (const item of sanitizeLegacyPhotoUrls(primary)) {
    if (isRecordAllowedByTombstones(item, deleted, clearedAt)) {
      byId.set(item.id, item);
    }
  }

  for (const sec of sanitizeLegacyPhotoUrls(secondary)) {
    if (!isRecordAllowedByTombstones(sec, deleted, clearedAt)) continue;
    const existing = byId.get(sec.id);
    if (!existing) {
      byId.set(sec.id, sec);
    } else {
      const secIsNewerEdit = Boolean(
        sec.updatedAtIso && (!existing.updatedAtIso || sec.updatedAtIso > existing.updatedAtIso)
      );
      const existingIsNewerEdit = Boolean(
        existing.updatedAtIso && (!sec.updatedAtIso || existing.updatedAtIso > sec.updatedAtIso)
      );
      const winner = secIsNewerEdit ? sec : existing;
      const loser = secIsNewerEdit ? existing : sec;

      const isMp4Asset = (u?: string): boolean =>
        Boolean(u && u.startsWith('/assets/vignettes/') && /\.(mp4|m4v)(\?|$)/i.test(u));

      const preferredVideo =
        secIsNewerEdit || existingIsNewerEdit
          ? winner.voiceWishDataUrl || loser.voiceWishDataUrl
          : isMp4Asset(winner.voiceWishDataUrl)
            ? winner.voiceWishDataUrl
            : isMp4Asset(loser.voiceWishDataUrl)
              ? loser.voiceWishDataUrl
              : winner.voiceWishDataUrl?.startsWith('data:')
                ? winner.voiceWishDataUrl
                : loser.voiceWishDataUrl?.startsWith('data:')
                  ? loser.voiceWishDataUrl
                  : winner.voiceWishDataUrl || loser.voiceWishDataUrl;

      byId.set(sec.id, {
        ...loser,
        ...winner,
        voiceWishDataUrl: preferredVideo,
        guestPhotoDataUrl: winner.guestPhotoDataUrl || loser.guestPhotoDataUrl,
        vignetteSplitGenders: winner.vignetteSplitGenders || loser.vignetteSplitGenders,
        wishCorner: winner.wishCorner || loser.wishCorner,
        updatedAtIso: winner.updatedAtIso || loser.updatedAtIso,
      });
    }
  }

  const combined = sanitizeLegacyPhotoUrls(
    Array.from(byId.values()).sort(compareQuestionnairesNewestFirst)
  );

  const { kept } = deduplicateQuestionnairesKeepOriginal(combined);
  return kept;
}

export function loadInitialQuestionnairesSync(): BabyQuestionnaire[] {
  const deletedSet = getDeletedQuestionnaireIdsSync();
  const clearedAt = getClearedAllAtIsoSync();
  const initialFamily = INITIAL_FAMILY_QUESTIONNAIRES.filter((item) =>
    isRecordAllowedByTombstones(item, deletedSet, clearedAt)
  );
  try {
    const raw =
      window.localStorage.getItem(LOCAL_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const sanitized = sanitizeLegacyPhotoUrls(
          parsed.filter((item) => isRecordAllowedByTombstones(item, deletedSet, clearedAt))
        );
        return mergeQuestionnaireLists(sanitized, initialFamily, deletedSet);
      }
    }
  } catch {
    // fallback
  }
  if (clearedAt) return initialFamily;
  return mergeQuestionnaireLists(
    initialFamily,
    INITIAL_DEMO_QUESTIONNAIRES.filter((item) =>
      isRecordAllowedByTombstones(item, deletedSet, clearedAt)
    ),
    deletedSet
  );
}

export function loadOrganizerConfigSync(): OrganizerConfig {
  try {
    const raw = window.localStorage.getItem(ORGANIZER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.contrastColorMode === 'boolean') {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_ORGANIZER_CONFIG;
}

let lastSavedStorageSignature: string | null = null;
let latestMergedQuestionnairesCache: BabyQuestionnaire[] = [];

export function saveQuestionnairesToLocalAndIdb(items: BabyQuestionnaire[]): void {
  const deletedSet = getDeletedQuestionnaireIdsSync();
  const clearedAt = getClearedAllAtIsoSync();
  const cleanItems = items.filter((item) =>
    isRecordAllowedByTombstones(item, deletedSet, clearedAt)
  );
  const { kept } = deduplicateQuestionnairesKeepOriginal(cleanItems);
  const serializable = stripEphemeralBlobUrlsForStorage(sanitizeLegacyPhotoUrls(kept));
  latestMergedQuestionnairesCache = serializable;

  const currentSignature =
    serializable.length === 0
      ? '__EMPTY__'
      : serializable
          .map(
            (q) =>
              `${q.id}:${q.createdAtIso}:${q.updatedAtIso || ''}:${q.parentName}:${q.relation || ''}:${q.babyName}:${q.gender}:${q.wishCorner || ''}:${q.resemblance}:${q.eyeColor}:${q.hairColor}:${q.gait}:${q.noseShape}:${q.sleepHabit || ''}:${q.humor || ''}:${q.appetite || ''}:${q.character}:${q.firstWord || ''}:${q.familyWish}:${q.guestPhotoDataUrl?.length || 0}:${q.voiceWishDataUrl?.length || 0}`
          )
          .join('|');
  if (currentSignature === lastSavedStorageSignature) {
    return;
  }
  lastSavedStorageSignature = currentSignature;

  // 1. Save full records (including full base64 video vignettes!) to IndexedDB & Browser CacheStorage Vault
  void idbSet('questionnaires', serializable);
  void cacheVaultSet('questionnaires', serializable);

  // 2. Save to localStorage & sessionStorage (keep metadata + compact media so storage never hits QuotaExceededError)
  try {
    const compact = serializable.map((item) => ({
      ...item,
      voiceWishDataUrl:
        item.voiceWishDataUrl && item.voiceWishDataUrl.length > 180_000
          ? undefined
          : item.voiceWishDataUrl,
    }));
    const serializedCompact = JSON.stringify(compact);
    window.localStorage.setItem(LOCAL_STORAGE_KEY, serializedCompact);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.sessionStorage.setItem(SESSION_BACKUP_STORAGE_KEY, serializedCompact);
  } catch {
    try {
      const ultraCompact = serializable.map((item) => ({
        ...item,
        voiceWishDataUrl: undefined,
        guestPhotoDataUrl:
          item.guestPhotoDataUrl && item.guestPhotoDataUrl.length > 80_000
            ? undefined
            : item.guestPhotoDataUrl,
      }));
      const serializedUltra = JSON.stringify(ultraCompact);
      window.localStorage.setItem(LOCAL_STORAGE_KEY, serializedUltra);
      window.sessionStorage.setItem(SESSION_BACKUP_STORAGE_KEY, serializedUltra);
    } catch {
      // ignore
    }
  }
}

const pendingUploadsMap = new Map<string, BabyQuestionnaire>();

async function blobToDataUrl(blob: Blob): Promise<string | undefined> {
  return await new Promise<string | undefined>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        resolve(undefined);
      }
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(blob);
  });
}

async function ensureMediaDataUrl(url?: string): Promise<string | undefined> {
  if (!url) return undefined;
  if (!url.startsWith('blob:')) return url;
  if (typeof window === 'undefined') return undefined;
  const registeredBlob = objectUrlBlobRegistry.get(url);
  if (registeredBlob) {
    const fromMem = await blobToDataUrl(registeredBlob);
    if (fromMem) return fromMem;
  }
  try {
    const resp = await fetch(url);
    const blob = await resp.blob();
    return await blobToDataUrl(blob);
  } catch {
    return undefined;
  }
}

async function resolveMediaToDataUrlForFirestore(url?: string): Promise<string | undefined> {
  if (!url) return undefined;
  if (url.startsWith('data:')) return url;
  if (url.startsWith('blob:')) return await ensureMediaDataUrl(url);
  if (url.startsWith('/assets/') && typeof window !== 'undefined') {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return undefined;
      const cType = (resp.headers.get('Content-Type') || '').toLowerCase();
      if (cType.includes('text/html')) return undefined;
      const blob = await resp.blob();
      if (!blob || blob.size === 0 || blob.size > 6_200_000) return undefined;
      return await blobToDataUrl(blob);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function prepareRecordsWithDataUrls(
  records: BabyQuestionnaire[]
): Promise<BabyQuestionnaire[]> {
  const prepared: BabyQuestionnaire[] = [];
  for (const item of records) {
    const photoUrl = await ensureMediaDataUrl(item.guestPhotoDataUrl);
    const videoUrl = await ensureMediaDataUrl(item.voiceWishDataUrl);
    const nextItem: BabyQuestionnaire = {
      ...item,
      guestPhotoDataUrl: photoUrl || item.guestPhotoDataUrl,
      voiceWishDataUrl: videoUrl || item.voiceWishDataUrl,
    };
    const cleanId = sanitizeFirestoreId(nextItem.id);
    if (nextItem.guestPhotoDataUrl || nextItem.voiceWishDataUrl) {
      const entry = {
        guestPhotoDataUrl: nextItem.guestPhotoDataUrl,
        voiceWishDataUrl: nextItem.voiceWishDataUrl,
      };
      inMemoryMediaVault.set(nextItem.id, entry);
      inMemoryMediaVault.set(cleanId, entry);
    }
    prepared.push(nextItem);
  }
  return prepared;
}

export async function hydratePartyStateFromStorage(): Promise<{
  questionnaires: BabyQuestionnaire[];
  organizerConfig?: OrganizerConfig;
  deviceAccess?: DeviceAccessState;
}> {
  const currentDeviceId = getOrCreateDeviceIdSync();
  const [
    idbDeviceId,
    idbDeviceAccess,
    idbDeleted,
    idbClearedAt,
    idbItems,
    cacheVaultItems,
    cacheVaultDeviceAccess,
    firestoreData,
    firestoreDevice,
  ] = await Promise.all([
    idbGet<string>('deviceId'),
    idbGet<DeviceAccessState>('deviceAccess_v5'),
    idbGet<string[]>('deletedIds_v3'),
    idbGet<string>('clearedAllAtIso_v2'),
    idbGet<BabyQuestionnaire[]>('questionnaires'),
    cacheVaultGet<BabyQuestionnaire[]>('questionnaires'),
    cacheVaultGet<DeviceAccessState>('deviceAccess_v5'),
    fetchSharedPartyFromFirestore(),
    fetchDeviceStateFromFirestore(currentDeviceId),
  ]);

  if (idbDeviceId && (!currentDeviceId || currentDeviceId === 'local_device')) {
    try {
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, idbDeviceId);
    } catch {
      // ignore
    }
  }

  if (Array.isArray(idbDeleted)) {
    for (const dId of idbDeleted) {
      recordDeletedQuestionnaireId(dId);
    }
  }
  if (idbClearedAt) {
    recordClearedAllAtIso(idbClearedAt);
  }
  if (firestoreData) {
    for (const dId of firestoreData.deletedIds) {
      recordDeletedQuestionnaireId(dId);
    }
    if (firestoreData.clearedAllAtIso) {
      recordClearedAllAtIso(firestoreData.clearedAllAtIso);
    }
  }

  let serverItems: BabyQuestionnaire[] = [];
  let serverConfig: OrganizerConfig | undefined = undefined;
  let serverStoreUpdatedAtIso: string | undefined = undefined;
  let serverDevice: DeviceAccessState | undefined = undefined;
  let serverReachable = false;

  try {
    const res = await fetch('/api/party-state', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (res.ok) {
      serverReachable = true;
      const serverData = await res.json();
      if (typeof serverData?.updatedAtIso === 'string') {
        serverStoreUpdatedAtIso = serverData.updatedAtIso;
      }
      if (Array.isArray(serverData?.deletedIds)) {
        for (const dId of serverData.deletedIds) {
          recordDeletedQuestionnaireId(dId);
        }
      }
      if (typeof serverData?.clearedAllAtIso === 'string') {
        recordClearedAllAtIso(serverData.clearedAllAtIso);
      }
      const updatedDeletedSet = getDeletedQuestionnaireIdsSync();
      const clearedAt = getClearedAllAtIsoSync();
      serverItems = Array.isArray(serverData?.questionnaires)
        ? sanitizeLegacyPhotoUrls(serverData.questionnaires).filter((q) =>
            isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt)
          )
        : [];
      if (
        serverData?.organizerConfig &&
        typeof serverData.organizerConfig.contrastColorMode === 'boolean'
      ) {
        serverConfig = serverData.organizerConfig;
      }
      if (
        serverData?.devices &&
        typeof serverData.devices === 'object' &&
        currentDeviceId &&
        serverData.devices[currentDeviceId]
      ) {
        serverDevice = serverData.devices[currentDeviceId] as DeviceAccessState;
      }
    }
  } catch {
    // Offline fallback
  }

  const updatedDeletedSet = getDeletedQuestionnaireIdsSync();
  const clearedAt = getClearedAllAtIsoSync();
  const inFlightItems = Array.from(pendingUploadsMap.values()).filter((q) =>
    isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt)
  );
  const firestoreItems = (firestoreData?.questionnaires || []).filter((q) =>
    isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt)
  );
  const cachedIdbItems = Array.isArray(idbItems)
    ? idbItems.filter((q) => isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt))
    : [];
  const cachedVaultList = Array.isArray(cacheVaultItems)
    ? cacheVaultItems.filter((q) => isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt))
    : [];
  const localItems = loadInitialQuestionnairesSync().filter((q) =>
    isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt)
  );
  let sessionItems: BabyQuestionnaire[] = [];
  if (typeof window !== 'undefined') {
    try {
      const rawSession = window.sessionStorage.getItem(SESSION_BACKUP_STORAGE_KEY);
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession);
        if (Array.isArray(parsedSession)) {
          sessionItems = sanitizeLegacyPhotoUrls(parsedSession).filter((q) =>
            isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt)
          );
        }
      }
    } catch {
      // ignore
    }
  }

  const initialFamily = INITIAL_FAMILY_QUESTIONNAIRES.filter((q) =>
    isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt)
  );
  let merged = mergeQuestionnaireLists(inFlightItems, serverItems, updatedDeletedSet);
  merged = mergeQuestionnaireLists(merged, cachedIdbItems, updatedDeletedSet);
  merged = mergeQuestionnaireLists(merged, cachedVaultList, updatedDeletedSet);
  merged = mergeQuestionnaireLists(merged, localItems, updatedDeletedSet);
  merged = mergeQuestionnaireLists(merged, sessionItems, updatedDeletedSet);
  merged = mergeQuestionnaireLists(merged, initialFamily, updatedDeletedSet);
  merged = mergeQuestionnaireLists(merged, firestoreItems, updatedDeletedSet);

  lastSavedStorageSignature = null;
  saveQuestionnairesToLocalAndIdb(merged);

  // Sync any missing active questionnaires or enriched media payload to Express server
  if (serverReachable) {
    const serverById = new Map(serverItems.map((s) => [s.id, s]));
    const missingOnServer = merged.filter((item) => {
      if (isStaticBuiltInQuestionnaireId(item.id)) return false;
      if (!isRecordAllowedByTombstones(item, updatedDeletedSet, clearedAt)) return false;
      const existingOnServer = serverById.get(item.id);
      if (!existingOnServer) return true;
      if (item.voiceWishDataUrl && !existingOnServer.voiceWishDataUrl) return true;
      if (item.guestPhotoDataUrl && !existingOnServer.guestPhotoDataUrl) return true;
      return false;
    });
    if (missingOnServer.length > 0) {
      void fetch('/api/party-state/questionnaires', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: missingOnServer, isNewSubmission: false }),
      }).catch(() => {});
    }
  }

  // Self-heal Firestore if it is missing any active non-built-in questionnaires created on this device
  const firestoreById = new Map(
    firestoreItems.map((f) => [sanitizeFirestoreId(f.id), f])
  );
  const missingInFirestore = merged.filter((item) => {
    if (isStaticBuiltInQuestionnaireId(item.id)) return false;
    if (!isRecordAllowedByTombstones(item, updatedDeletedSet, clearedAt)) return false;
    // Only self-heal items explicitly owned by this device so unrelated records aren't redundantly re-uploaded
    if (!item.ownerId || item.ownerId !== currentDeviceId) return false;
    const existingInFs = firestoreById.get(sanitizeFirestoreId(item.id));
    if (!existingInFs) return true;
    if (item.guestPhotoDataUrl && !existingInFs.guestPhotoDataUrl) return true;
    if (item.voiceWishDataUrl && !existingInFs.voiceWishDataUrl) return true;
    return false;
  });
  void (async () => {
    for (const item of missingInFirestore) {
      const fsVideoUrl = item.voiceWishDataUrl?.startsWith('data:')
        ? item.voiceWishDataUrl
        : await resolveMediaToDataUrlForFirestore(item.voiceWishDataUrl);
      const fsPhotoUrl = item.guestPhotoDataUrl?.startsWith('data:')
        ? item.guestPhotoDataUrl
        : await resolveMediaToDataUrlForFirestore(item.guestPhotoDataUrl);
      const fsRecord: BabyQuestionnaire = {
        ...item,
        guestPhotoDataUrl: fsPhotoUrl || item.guestPhotoDataUrl,
        voiceWishDataUrl: fsVideoUrl || item.voiceWishDataUrl,
      };
      const ok = await saveQuestionnaireToFirestore(fsRecord).catch(() => false);
      if (!ok) {
        await enqueuePendingFirestoreSync(fsRecord);
      }
    }
    await flushPendingFirestoreSync();
  })();

  const baseLocalConfig = serverConfig || loadOrganizerConfigSync();
  const baseConfigUpdatedAtIso = serverConfig?.updatedAtIso || serverStoreUpdatedAtIso || '';
  const firestoreConfigUpdatedAtIso = firestoreData?.organizerConfigUpdatedAtIso || '';
  const shouldPreferFirestoreConfig = Boolean(
    firestoreData?.secretGenderMode &&
      (!serverConfig ||
        (firestoreConfigUpdatedAtIso &&
          (!baseConfigUpdatedAtIso || firestoreConfigUpdatedAtIso >= baseConfigUpdatedAtIso)))
  );
  const resolvedGenderMode: 'boy' | 'girl' = shouldPreferFirestoreConfig
    ? firestoreData!.secretGenderMode === 'boy'
      ? 'boy'
      : 'girl'
    : baseLocalConfig.secretGenderMode === 'boy'
      ? 'boy'
      : 'girl';
  const effectiveConfig: OrganizerConfig = {
    ...baseLocalConfig,
    secretGenderMode: resolvedGenderMode,
    contrastColorMode: false,
    updatedAtIso:
      shouldPreferFirestoreConfig && firestoreConfigUpdatedAtIso
        ? firestoreConfigUpdatedAtIso
        : baseConfigUpdatedAtIso || baseLocalConfig.updatedAtIso,
  };

  if (effectiveConfig.updatedAtIso && effectiveConfig.updatedAtIso > latestResolvedConfigUpdatedAtIso) {
    latestResolvedConfigUpdatedAtIso = effectiveConfig.updatedAtIso;
  }

  // Self-heal Firestore & local stores if serverConfig (e.g. girl default) is newer than legacy Firestore meta
  if (
    !shouldPreferFirestoreConfig &&
    serverConfig &&
    firestoreData?.secretGenderMode !== resolvedGenderMode
  ) {
    void updatePartyMetaInFirestore({
      secretGenderMode: resolvedGenderMode,
      organizerConfigUpdatedAtIso: effectiveConfig.updatedAtIso || new Date().toISOString(),
    });
  }
  try {
    window.localStorage.setItem(ORGANIZER_STORAGE_KEY, JSON.stringify(effectiveConfig));
  } catch {
    // ignore
  }

  // Restore deviceAccess from LocalStorage, IndexedDB, CacheStorage Vault, Firestore, Server, or matching questionnaires in merged
  let candidateAccess = loadDeviceAccessSync();
  if (!candidateAccess.hasCompletedQuestionnaire) {
    const remoteSource =
      (idbDeviceAccess?.hasCompletedQuestionnaire ? idbDeviceAccess : null) ||
      (cacheVaultDeviceAccess?.hasCompletedQuestionnaire ? cacheVaultDeviceAccess : null) ||
      (firestoreDevice?.hasCompletedQuestionnaire ? firestoreDevice : null) ||
      (serverDevice?.hasCompletedQuestionnaire ? serverDevice : null);

    if (remoteSource) {
      candidateAccess = saveDeviceAccessState(
        {
          deviceId: currentDeviceId,
          hasCompletedQuestionnaire: remoteSource.hasCompletedQuestionnaire,
          hasLearnedGender: remoteSource.hasLearnedGender,
          unlocked: remoteSource.unlocked,
          participantName: remoteSource.participantName,
          relation: remoteSource.relation,
          questionnaireId: remoteSource.questionnaireId,
          questionnaireIds: remoteSource.questionnaireIds,
        },
        false
      );
    } else {
      const ownQuestionnaires = merged.filter(
        (q) =>
          q &&
          !q.id.startsWith('demo_') &&
          q.ownerId === currentDeviceId &&
          isRecordAllowedByTombstones(q, updatedDeletedSet, clearedAt)
      );
      if (ownQuestionnaires.length > 0) {
        const primary = ownQuestionnaires[0];
        candidateAccess = saveDeviceAccessState(
          {
            deviceId: currentDeviceId,
            hasCompletedQuestionnaire: true,
            hasLearnedGender: true,
            unlocked: true,
            participantName:
              ownQuestionnaires.length > 1
                ? ownQuestionnaires.map((r) => r.parentName).join(' и ')
                : primary.parentName,
            relation: primary.vignetteRelation || primary.relation,
            questionnaireId: primary.id,
            questionnaireIds: ownQuestionnaires.map((r) => r.id),
          },
          true
        );
      }
    }
  } else {
    // Ensure completed device state is synced to Firestore & Server
    void saveDeviceStateToFirestore({
      deviceId: candidateAccess.deviceId,
      hasCompletedQuestionnaire: candidateAccess.hasCompletedQuestionnaire,
      hasLearnedGender: candidateAccess.hasLearnedGender,
      unlocked: Boolean(
        candidateAccess.hasCompletedQuestionnaire && candidateAccess.hasLearnedGender
      ),
      participantName: candidateAccess.participantName,
      relation: candidateAccess.relation,
      questionnaireId: candidateAccess.questionnaireId,
      questionnaireIds: candidateAccess.questionnaireIds,
      updatedAtIso: candidateAccess.updatedAtIso,
    });
  }

  // Only reset deviceAccess if the device's questionnaire(s) were explicitly deleted by Admin
  let effectiveAccess = candidateAccess;
  if (candidateAccess.hasCompletedQuestionnaire) {
    const stillExists = doesDeviceQuestionnaireExist(
      candidateAccess,
      merged,
      updatedDeletedSet
    );
    if (!stillExists) {
      effectiveAccess = resetDeviceAccessState(true);
    }
  }

  return {
    questionnaires: merged,
    organizerConfig: effectiveConfig,
    deviceAccess: effectiveAccess,
  };
}

export async function persistNewQuestionnaires(
  newRecords: BabyQuestionnaire[],
  allItems: BabyQuestionnaire[]
): Promise<BabyQuestionnaire[] | null> {
  const preparedNew = await prepareRecordsWithDataUrls(newRecords);
  const deletedSet = getDeletedQuestionnaireIdsSync();
  let deletedChanged = false;
  for (const rec of preparedNew) {
    if (rec?.id) {
      if (deletedSet.delete(rec.id)) deletedChanged = true;
      if (deletedSet.delete(sanitizeFirestoreId(rec.id))) deletedChanged = true;
      pendingUploadsMap.set(rec.id, rec);
    }
  }
  if (deletedChanged && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_DELETED_KEY, JSON.stringify(Array.from(deletedSet)));
    } catch {
      // ignore
    }
  }

  const preparedById = new Map(preparedNew.map((r) => [r.id, r]));
  const updatedAll = allItems.map((item) => preparedById.get(item.id) || item);
  lastSavedStorageSignature = null;
  saveQuestionnairesToLocalAndIdb(updatedAll);

  // 1. Push to Express backend store first so the server extracts base64 media into permanent /assets/vignettes/ files,
  // while keeping preparedNew (with original data: URLs!) intact for Firestore video chunk upload.
  let mergedResult: BabyQuestionnaire[] = updatedAll;
  try {
    const res = await fetch('/api/party-state/questionnaires', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: preparedNew, isNewSubmission: true }),
    });
    if (res.ok) {
      const serverData = await res.json();
      if (Array.isArray(serverData?.questionnaires)) {
        mergedResult = mergeQuestionnaireLists(updatedAll, serverData.questionnaires);
        lastSavedStorageSignature = null;
        saveQuestionnairesToLocalAndIdb(mergedResult);
      }
    }
  } catch {
    // Offline fallback: Firestore receives preparedNew directly
  }

  // 2. Push preparedNew (preserving data: video chunks & photo data URLs) to Firebase Firestore
  // and enqueue any timed-out/offline items into persistent IDB outbox for guaranteed cross-device retry.
  try {
    await Promise.all(
      preparedNew.map(async (rec) => {
        const savedOk = await saveQuestionnaireToFirestore(rec).catch(() => false);
        if (!savedOk) {
          await enqueuePendingFirestoreSync(rec);
        } else {
          await removeFromPendingFirestoreSync(rec.id);
        }
      })
    );
  } catch {
    await Promise.all(preparedNew.map((rec) => enqueuePendingFirestoreSync(rec)));
  } finally {
    for (const rec of preparedNew) {
      if (rec?.id) pendingUploadsMap.delete(rec.id);
    }
  }
  return mergedResult;
}

/**
 * Overwrites ONLY the video field (`voiceWishDataUrl`) on an existing questionnaire
 * across server storage, IndexedDB/CacheStorage/localStorage, and Firebase media chunks,
 * leaving guest name, baby name, answers, wish, and timestamps completely intact.
 */
export async function persistQuestionnaireVideoOnly(
  questionnaireId: string,
  newVideoUrl: string,
  allItems: BabyQuestionnaire[]
): Promise<BabyQuestionnaire[]> {
  const cleanId = sanitizeFirestoreId(questionnaireId);
  const resolvedVideoDataUrl = (await ensureMediaDataUrl(newVideoUrl)) || newVideoUrl;
  const nowIso = new Date().toISOString();

  let targetRecord: BabyQuestionnaire | undefined;
  const updatedAll = allItems.map((item) => {
    if (item.id === questionnaireId || sanitizeFirestoreId(item.id) === cleanId) {
      targetRecord = {
        ...item,
        voiceWishDataUrl: resolvedVideoDataUrl,
        updatedAtIso: nowIso,
      };
      return targetRecord;
    }
    return item;
  });

  if (!targetRecord) {
    return allItems;
  }

  const previousVideoUrl = targetRecord.voiceWishDataUrl;
  pendingUploadsMap.set(targetRecord.id, targetRecord);
  inMemoryMediaVault.set(targetRecord.id, {
    guestPhotoDataUrl: targetRecord.guestPhotoDataUrl,
    voiceWishDataUrl: resolvedVideoDataUrl,
  });
  inMemoryMediaVault.set(cleanId, {
    guestPhotoDataUrl: targetRecord.guestPhotoDataUrl,
    voiceWishDataUrl: resolvedVideoDataUrl,
  });

  lastSavedStorageSignature = null;
  saveQuestionnairesToLocalAndIdb(updatedAll);

  let mergedResult: BabyQuestionnaire[] = updatedAll;
  try {
    const res = await fetch(
      `/api/party-state/questionnaires/${encodeURIComponent(targetRecord.id)}/video`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voiceWishDataUrl: resolvedVideoDataUrl,
          updatedAtIso: nowIso,
        }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const serverItem = data?.item as BabyQuestionnaire | undefined;
      let normalizedAll = updatedAll;
      if (serverItem?.voiceWishDataUrl) {
        normalizedAll = updatedAll.map((item) =>
          item.id === serverItem.id || sanitizeFirestoreId(item.id) === sanitizeFirestoreId(serverItem.id)
            ? {
                ...item,
                voiceWishDataUrl: serverItem.voiceWishDataUrl,
                updatedAtIso: serverItem.updatedAtIso || item.updatedAtIso,
              }
            : item
        );
        inMemoryMediaVault.set(serverItem.id, {
          guestPhotoDataUrl: serverItem.guestPhotoDataUrl,
          voiceWishDataUrl: serverItem.voiceWishDataUrl,
        });
        inMemoryMediaVault.set(sanitizeFirestoreId(serverItem.id), {
          guestPhotoDataUrl: serverItem.guestPhotoDataUrl,
          voiceWishDataUrl: serverItem.voiceWishDataUrl,
        });
      }
      if (Array.isArray(data?.questionnaires)) {
        mergedResult = mergeQuestionnaireLists(data.questionnaires, normalizedAll);
      } else {
        mergedResult = normalizedAll;
      }
      lastSavedStorageSignature = null;
      saveQuestionnairesToLocalAndIdb(mergedResult);
    }
  } catch {
    // Offline fallback: local IDB/CacheStorage already holds resolvedVideoDataUrl
  } finally {
    pendingUploadsMap.delete(targetRecord.id);
  }

  if (previousVideoUrl && previousVideoUrl !== resolvedVideoDataUrl) {
    notifySwPurgeVideoUrls([previousVideoUrl]);
  }

  if (resolvedVideoDataUrl.startsWith('data:')) {
    const updatedFs = await updateQuestionnaireVideoChunksInFirestore(
      targetRecord.id,
      resolvedVideoDataUrl,
      nowIso
    ).catch(() => false);
    if (!updatedFs) {
      await enqueuePendingFirestoreSync(targetRecord);
    }
  }

  return mergedResult;
}

export async function persistDeleteQuestionnaire(
  id: string,
  remainingItems: BabyQuestionnaire[]
): Promise<BabyQuestionnaire[]> {
  const cleanId = sanitizeFirestoreId(id);
  const removedRecord =
    remainingItems.find((q) => q && (q.id === id || sanitizeFirestoreId(q.id) === cleanId)) ||
    latestMergedQuestionnairesCache.find(
      (q) => q && (q.id === id || sanitizeFirestoreId(q.id) === cleanId)
    );
  if (removedRecord?.voiceWishDataUrl) {
    notifySwPurgeVideoUrls([removedRecord.voiceWishDataUrl]);
  }
  pendingUploadsMap.delete(id);
  pendingUploadsMap.delete(cleanId);
  inMemoryMediaVault.delete(id);
  inMemoryMediaVault.delete(cleanId);
  recordDeletedQuestionnaireId(id);
  recordDeletedQuestionnaireId(cleanId);

  const deletedSet = getDeletedQuestionnaireIdsSync();
  const cleanRemaining = remainingItems.filter(
    (q) => q && q.id !== id && sanitizeFirestoreId(q.id) !== cleanId && !deletedSet.has(q.id)
  );
  lastSavedStorageSignature = null;
  saveQuestionnairesToLocalAndIdb(cleanRemaining);
  await Promise.all([
    idbSet('questionnaires', cleanRemaining),
    cacheVaultSet('questionnaires', cleanRemaining),
  ]);

  const currentAccess = loadDeviceAccessSync();
  if (
    currentAccess.hasCompletedQuestionnaire &&
    !doesDeviceQuestionnaireExist(currentAccess, cleanRemaining, deletedSet)
  ) {
    resetDeviceAccessState(true);
  }

  const firestoreDeletePromise = deleteQuestionnaireFromFirestore(id).catch(() => {});

  try {
    const [res] = await Promise.all([
      fetch(`/api/party-state/questionnaires/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
      firestoreDeletePromise,
    ]);
    if (res.ok) {
      const serverData = await res.json();
      if (Array.isArray(serverData?.deletedIds)) {
        for (const dId of serverData.deletedIds) {
          recordDeletedQuestionnaireId(dId);
        }
      }
      if (Array.isArray(serverData?.questionnaires)) {
        const latestDeleted = getDeletedQuestionnaireIdsSync();
        const latestClearedAt = getClearedAllAtIsoSync();
        const filtered = serverData.questionnaires.filter((q: BabyQuestionnaire) =>
          isRecordAllowedByTombstones(q, latestDeleted, latestClearedAt)
        );
        const mergedRemaining = mergeQuestionnaireLists(cleanRemaining, filtered, latestDeleted);
        lastSavedStorageSignature = null;
        saveQuestionnairesToLocalAndIdb(mergedRemaining);
        return mergedRemaining;
      }
    }
  } catch {
    await firestoreDeletePromise;
  }
  return cleanRemaining;
}

export async function persistClearAllQuestionnaires(): Promise<BabyQuestionnaire[]> {
  pendingUploadsMap.clear();
  PENDING_SYNC_MEMORY_MAP.clear();
  inMemoryMediaVault.clear();
  objectUrlBlobRegistry.clear();
  notifySwPurgeVideoUrls([]);
  const clearedIso = new Date().toISOString();
  recordClearedAllAtIso(clearedIso);
  resetDeviceAccessState(true);

  const allKnownIds: string[] = [];
  for (const d of INITIAL_DEMO_QUESTIONNAIRES) {
    recordDeletedQuestionnaireId(d.id);
    allKnownIds.push(d.id);
  }
  const localItems = loadInitialQuestionnairesSync();
  for (const item of localItems) {
    if (item?.id) {
      recordDeletedQuestionnaireId(item.id);
      allKnownIds.push(item.id);
    }
  }
  const idbItems = await idbGet<BabyQuestionnaire[]>('questionnaires');
  if (Array.isArray(idbItems)) {
    for (const item of idbItems) {
      if (item?.id) {
        recordDeletedQuestionnaireId(item.id);
        allKnownIds.push(item.id);
      }
    }
  }
  const cacheVaultItems = await cacheVaultGet<BabyQuestionnaire[]>('questionnaires');
  if (Array.isArray(cacheVaultItems)) {
    for (const item of cacheVaultItems) {
      if (item?.id) {
        recordDeletedQuestionnaireId(item.id);
        allKnownIds.push(item.id);
      }
    }
  }
  lastSavedStorageSignature = '__EMPTY__';
  latestMergedQuestionnairesCache = [];
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([]));
    window.sessionStorage.setItem(SESSION_BACKUP_STORAGE_KEY, JSON.stringify([]));
  } catch {
    // ignore
  }
  await Promise.all([
    idbSet('questionnaires', []),
    cacheVaultSet('questionnaires', []),
    idbSet(QUESTIONNAIRE_DRAFT_MEDIA_IDB_KEY, null),
    idbSet(FIRESTORE_PENDING_OUTBOX_KEY, {}),
  ]);

  const firestoreClearPromise = clearAllQuestionnairesInFirestore(
    allKnownIds,
    clearedIso
  ).catch(() => {});

  try {
    const [res] = await Promise.all([
      fetch('/api/party-state/questionnaires', {
        method: 'DELETE',
      }),
      firestoreClearPromise,
    ]);
    if (res.ok) {
      const serverData = await res.json();
      if (Array.isArray(serverData?.deletedIds)) {
        for (const dId of serverData.deletedIds) {
          recordDeletedQuestionnaireId(dId);
        }
      }
      if (typeof serverData?.clearedAllAtIso === 'string') {
        recordClearedAllAtIso(serverData.clearedAllAtIso);
      }
      await idbSet('questionnaires', []);
    }
  } catch {
    await firestoreClearPromise;
  }
  return [];
}

let latestResolvedConfigUpdatedAtIso = '';

export async function persistOrganizerConfig(config: OrganizerConfig): Promise<void> {
  const stampedConfig: OrganizerConfig = {
    ...config,
    secretGenderMode: config.secretGenderMode === 'boy' ? 'boy' : 'girl',
    contrastColorMode: false,
    updatedAtIso: config.updatedAtIso || new Date().toISOString(),
  };
  if (stampedConfig.updatedAtIso && stampedConfig.updatedAtIso > latestResolvedConfigUpdatedAtIso) {
    latestResolvedConfigUpdatedAtIso = stampedConfig.updatedAtIso;
  }
  try {
    window.localStorage.setItem(ORGANIZER_STORAGE_KEY, JSON.stringify(stampedConfig));
  } catch {
    // ignore
  }
  void idbSet('organizerConfig', stampedConfig);
  void updatePartyMetaInFirestore({
    secretGenderMode: stampedConfig.secretGenderMode === 'boy' ? 'boy' : 'girl',
    organizerConfigUpdatedAtIso: stampedConfig.updatedAtIso,
  });
  try {
    await fetch('/api/party-state/organizer-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizerConfig: stampedConfig }),
    });
  } catch {
    // ignore
  }
}

export function subscribeToRealtimePartyUpdates(callbacks: {
  onQuestionnairesUpdated: (mergedList: BabyQuestionnaire[]) => void;
  onOrganizerConfigUpdated?: (nextGenderMode: 'boy' | 'girl') => void;
  onDeviceLockReset?: () => void;
}): () => void {
  let latestServerItems: BabyQuestionnaire[] = [];
  let latestFirestoreItems: BabyQuestionnaire[] = [];
  const syncStamp = loadOrganizerConfigSync().updatedAtIso || '';
  if (syncStamp > latestResolvedConfigUpdatedAtIso) {
    latestResolvedConfigUpdatedAtIso = syncStamp;
  }

  const checkDeviceLockAgainstList = (list: BabyQuestionnaire[], deletedSet: Set<string>) => {
    const currentAccess = loadDeviceAccessSync();
    if (currentAccess.hasCompletedQuestionnaire) {
      const stillExists = doesDeviceQuestionnaireExist(currentAccess, list, deletedSet);
      if (!stillExists) {
        resetDeviceAccessState(true);
        callbacks.onDeviceLockReset?.();
      }
    }
  };

  const pollServerState = async () => {
    try {
      const knownMediaIds: string[] = [];
      for (const [id, media] of inMemoryMediaVault.entries()) {
        if (media?.voiceWishDataUrl && media.voiceWishDataUrl.startsWith('data:')) {
          knownMediaIds.push(id);
        }
      }
      const querySuffix =
        knownMediaIds.length > 0
          ? `?knownMediaIds=${encodeURIComponent(knownMediaIds.join(','))}`
          : '';
      const res = await fetch(`/api/party-state${querySuffix}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const serverData = await res.json();
      if (Array.isArray(serverData?.deletedIds)) {
        for (const dId of serverData.deletedIds) {
          recordDeletedQuestionnaireId(dId);
        }
      }
      if (typeof serverData?.clearedAllAtIso === 'string') {
        recordClearedAllAtIso(serverData.clearedAllAtIso);
      }
      const deletedSet = getDeletedQuestionnaireIdsSync();
      const clearedAt = getClearedAllAtIsoSync();

      const validServerItems = Array.isArray(serverData?.questionnaires)
        ? sanitizeLegacyPhotoUrls(serverData.questionnaires).filter((q: BabyQuestionnaire) =>
            isRecordAllowedByTombstones(q, deletedSet, clearedAt)
          )
        : [];
      latestServerItems = validServerItems;

      const inFlight = Array.from(pendingUploadsMap.values()).filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );
      const validFirestore = latestFirestoreItems.filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );
      const validCachedMerged = latestMergedQuestionnairesCache.filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );
      const currentLocal = loadInitialQuestionnairesSync().filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );

      let merged = mergeQuestionnaireLists(inFlight, validServerItems, deletedSet);
      merged = mergeQuestionnaireLists(merged, validCachedMerged, deletedSet);
      merged = mergeQuestionnaireLists(merged, currentLocal, deletedSet);
      merged = mergeQuestionnaireLists(merged, validFirestore, deletedSet);

      const serverById = new Map(validServerItems.map((s) => [s.id, s]));
      const missingOnServer = merged.filter((item) => {
        if (isStaticBuiltInQuestionnaireId(item.id)) return false;
        if (!isRecordAllowedByTombstones(item, deletedSet, clearedAt)) return false;
        const existingOnServer = serverById.get(item.id);
        if (!existingOnServer) return true;
        if (item.voiceWishDataUrl && !existingOnServer.voiceWishDataUrl) return true;
        if (item.guestPhotoDataUrl && !existingOnServer.guestPhotoDataUrl) return true;
        return false;
      });
      if (missingOnServer.length > 0) {
        void fetch('/api/party-state/questionnaires', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: missingOnServer, isNewSubmission: false }),
        }).catch(() => {});
      }

      saveQuestionnairesToLocalAndIdb(merged);
      callbacks.onQuestionnairesUpdated(merged);
      checkDeviceLockAgainstList(merged, deletedSet);
      void flushPendingFirestoreSync();

      if (serverData?.organizerConfig?.secretGenderMode) {
        const serverCfgStamp =
          typeof serverData.organizerConfig.updatedAtIso === 'string'
            ? serverData.organizerConfig.updatedAtIso
            : typeof serverData.updatedAtIso === 'string'
              ? serverData.updatedAtIso
              : '';
        if (!latestResolvedConfigUpdatedAtIso || serverCfgStamp >= latestResolvedConfigUpdatedAtIso) {
          if (serverCfgStamp) {
            latestResolvedConfigUpdatedAtIso = serverCfgStamp;
          }
          const mode: 'boy' | 'girl' =
            serverData.organizerConfig.secretGenderMode === 'boy' ? 'boy' : 'girl';
          callbacks.onOrganizerConfigUpdated?.(mode);
        }
      }
    } catch {
      // ignore offline
    }
  };

  const unsubFirestore = subscribeToSharedPartyFirestore({
    onQuestionnairesSnapshot: (firestoreDocs, meta) => {
      if (Array.isArray(meta?.deletedIds)) {
        for (const dId of meta.deletedIds) {
          recordDeletedQuestionnaireId(dId);
        }
      }
      if (meta?.clearedAllAtIso) {
        recordClearedAllAtIso(meta.clearedAllAtIso);
      }

      // If an item disappeared from an authoritative server Firestore snapshot (not fromCache/pending),
      // treat it as deleted unless this device currently has an active pending upload for it.
      if (!meta?.fromCache && !meta?.hasPendingWrites && Array.isArray(meta?.removedIds)) {
        for (const rId of meta.removedIds) {
          const cleanRId = sanitizeFirestoreId(rId);
          if (!pendingUploadsMap.has(rId) && !pendingUploadsMap.has(cleanRId)) {
            recordDeletedQuestionnaireId(rId);
          }
        }
      }

      const deletedSet = getDeletedQuestionnaireIdsSync();
      const clearedAt = getClearedAllAtIsoSync();
      latestFirestoreItems = firestoreDocs.filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );

      latestServerItems = latestServerItems.filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );
      const validCachedMerged = latestMergedQuestionnairesCache.filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );
      const currentLocal = loadInitialQuestionnairesSync().filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );
      const inFlight = Array.from(pendingUploadsMap.values()).filter((q) =>
        isRecordAllowedByTombstones(q, deletedSet, clearedAt)
      );

      let merged = mergeQuestionnaireLists(inFlight, latestServerItems, deletedSet);
      merged = mergeQuestionnaireLists(merged, validCachedMerged, deletedSet);
      merged = mergeQuestionnaireLists(merged, currentLocal, deletedSet);
      merged = mergeQuestionnaireLists(merged, latestFirestoreItems, deletedSet);

      saveQuestionnairesToLocalAndIdb(merged);
      callbacks.onQuestionnairesUpdated(merged);
      checkDeviceLockAgainstList(merged, deletedSet);
    },
    onMetaSnapshot: (meta) => {
      let deletedChanged = false;
      const prevDeleted = getDeletedQuestionnaireIdsSync();
      for (const dId of meta.deletedIds) {
        if (!prevDeleted.has(dId)) {
          recordDeletedQuestionnaireId(dId);
          deletedChanged = true;
        }
      }
      const prevClearedAt = getClearedAllAtIsoSync();
      if (meta.clearedAllAtIso && (!prevClearedAt || meta.clearedAllAtIso > prevClearedAt)) {
        recordClearedAllAtIso(meta.clearedAllAtIso);
        deletedChanged = true;
      }
      if (deletedChanged) {
        const deletedSet = getDeletedQuestionnaireIdsSync();
        const clearedAt = getClearedAllAtIsoSync();
        latestServerItems = latestServerItems.filter((q) =>
          isRecordAllowedByTombstones(q, deletedSet, clearedAt)
        );
        latestFirestoreItems = latestFirestoreItems.filter((q) =>
          isRecordAllowedByTombstones(q, deletedSet, clearedAt)
        );
        const validCachedMerged = latestMergedQuestionnairesCache.filter((q) =>
          isRecordAllowedByTombstones(q, deletedSet, clearedAt)
        );
        const currentLocal = loadInitialQuestionnairesSync().filter((q) =>
          isRecordAllowedByTombstones(q, deletedSet, clearedAt)
        );
        let merged = mergeQuestionnaireLists(latestServerItems, validCachedMerged, deletedSet);
        merged = mergeQuestionnaireLists(merged, currentLocal, deletedSet);
        merged = mergeQuestionnaireLists(merged, latestFirestoreItems, deletedSet);
        saveQuestionnairesToLocalAndIdb(merged);
        callbacks.onQuestionnairesUpdated(merged);
        checkDeviceLockAgainstList(merged, deletedSet);
      }
      if (meta.organizerConfig?.secretGenderMode) {
        const metaStamp =
          typeof meta.organizerConfig.updatedAtIso === 'string'
            ? meta.organizerConfig.updatedAtIso
            : '';
        // Ignore legacy unstamped Firestore snapshots so initial girl default never flickers
        const canApplyMetaConfig = Boolean(
          metaStamp &&
            (!latestResolvedConfigUpdatedAtIso || metaStamp >= latestResolvedConfigUpdatedAtIso)
        );
        if (canApplyMetaConfig) {
          latestResolvedConfigUpdatedAtIso = metaStamp;
          const mode: 'boy' | 'girl' =
            meta.organizerConfig.secretGenderMode === 'boy' ? 'boy' : 'girl';
          callbacks.onOrganizerConfigUpdated?.(mode);
        }
      }
    },
  });

  const pollIntervalId =
    typeof window !== 'undefined' ? window.setInterval(() => void pollServerState(), 6000) : null;
  const handleFocus = () => void pollServerState();
  const handleOnline = () => {
    void flushPendingFirestoreSync();
    void pollServerState();
  };
  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void flushPendingFirestoreSync();
      void pollServerState();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return () => {
    unsubFirestore();
    if (pollIntervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(pollIntervalId);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}
