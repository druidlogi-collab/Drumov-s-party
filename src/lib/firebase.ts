import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  setLogLevel,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  PURGED_TEST_QUESTIONNAIRE_IDS,
  compareQuestionnairesNewestFirst,
  upgradeQuestionnaireEmojiLabels,
  type BabyGender,
  type BabyQuestionnaire,
  type OrganizerConfig,
  type WishCornerPosition,
} from '../utils/revealLogic';

export const SHARED_PARTY_ID = 'drumov_family_party_v1';
const CHUNK_MAX_CHARS = 350_000;
export const MAX_VIDEO_CHUNKS = 24;

export interface FirestoreDeviceRecord {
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

// Suppress noisy internal @firebase/firestore WebChannel retry console.error logs on restricted networks
try {
  setLogLevel('silent');
} catch {
  // Ignore if setLogLevel is unavailable
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function initResilientFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache:
          typeof window !== 'undefined' && 'indexedDB' in window
            ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
            : undefined,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
}

export const db: Firestore = initResilientFirestore();
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  return code.includes('resource-exhausted') || msg.includes('quota');
}

let isFirestoreQuotaExhausted = false;

function withFirestoreWriteTimeout<T>(promise: Promise<T>, timeoutMs = 15000): Promise<T> {
  if (isFirestoreQuotaExhausted) {
    return Promise.reject(new Error('firestore-quota-exhausted'));
  }
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('firestore-write-timeout'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        if (isQuotaError(err)) {
          isFirestoreQuotaExhausted = true;
        }
        reject(err);
      }
    );
  });
}

function withFirestoreReadTimeout<T>(promise: Promise<T>, timeoutMs = 5000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('firestore-read-timeout'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        if (isQuotaError(err)) {
          isFirestoreQuotaExhausted = true;
        }
        reject(err);
      }
    );
  });
}

function isTransientNetworkError(error: unknown): boolean {
  if (isQuotaError(error)) {
    isFirestoreQuotaExhausted = true;
    return true;
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  return (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    code.includes('failed-precondition') ||
    code.includes('resource-exhausted') ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes('code=unavailable') ||
    msg.includes('operation could not be completed') ||
    msg.includes('network-request-failed') ||
    msg.includes('timeout') ||
    msg.includes('quota')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isQuotaError(error)) {
    isFirestoreQuotaExhausted = true;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (!isTransientNetworkError(error)) {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (isFirestoreQuotaExhausted) return;
  try {
    await withFirestoreReadTimeout(getDocFromServer(doc(db, 'party_meta', SHARED_PARTY_ID)), 2000);
  } catch (error) {
    if (isQuotaError(error)) {
      isFirestoreQuotaExhausted = true;
      return;
    }
    if (
      error instanceof Error &&
      error.message.includes('the client is offline') &&
      (!firebaseConfig.projectId || !firebaseConfig.apiKey)
    ) {
      console.warn('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGooglePopup(): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged, type User };

export function sanitizeFirestoreId(rawId: string): string {
  const cleaned = String(rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `q_${Date.now()}`;
}

// Local in-memory cache of reassembled Live video vignettes by questionnaireId
const liveVideoCacheByQuestionnaireId = new Map<string, string>();
const liveVideoFailedAtMap = new Map<string, number>();
const liveVideoInFlightMap = new Map<string, Promise<string | undefined>>();
const LIVE_VIDEO_RETRY_COOLDOWN_MS = 12_000;

// Module-level tombstone state so explicitly admin-deleted questionnaires are never re-emitted
const globalDeletedIdsSet = new Set<string>(PURGED_TEST_QUESTIONNAIRE_IDS);
let globalClearedAllAtIso: string | undefined = undefined;

export function registerDeletedStateInFirebaseMemory(
  deletedIds?: Iterable<string>,
  clearedAllAtIso?: string
): void {
  if (deletedIds) {
    for (const id of deletedIds) {
      if (id && typeof id === 'string') {
        const cleanId = sanitizeFirestoreId(id);
        globalDeletedIdsSet.add(id);
        globalDeletedIdsSet.add(cleanId);
        liveVideoCacheByQuestionnaireId.delete(id);
        liveVideoCacheByQuestionnaireId.delete(cleanId);
        liveVideoFailedAtMap.delete(id);
        liveVideoFailedAtMap.delete(cleanId);
        syncedFirestoreQuestionnaireSigs.delete(id);
        syncedFirestoreQuestionnaireSigs.delete(cleanId);
      }
    }
  }
  if (
    clearedAllAtIso &&
    typeof clearedAllAtIso === 'string' &&
    (!globalClearedAllAtIso || clearedAllAtIso > globalClearedAllAtIso)
  ) {
    globalClearedAllAtIso = clearedAllAtIso;
  }
}

const BUILTIN_STATIC_QUESTIONNAIRE_IDS = new Set<string>([
  'q_1795982715251_valera_1',
  'q_1795982715251_elena_2',
  'q_1796035056687_lxyh_1',
  'q_1796035056687_lxyh_2',
  'q_1796060459338_9ful_1',
  'q_1796060459547_jzni_1',
  'q_1796060498246_s4ri_1',
  'q_1796144738876_nmdb_1',
  'q_1796150175526_pm8x_1',
  'q_1796204655333_a2pn_1',
  'q_1796240277297_u2xq_1',
  'q_1796240277297_u2xq_2',
]);

const lastSavedDevicePayloadSig = new Map<string, string>();
const syncedFirestoreQuestionnaireSigs = new Map<string, string>();

export function isStaticBuiltInQuestionnaireId(id: string): boolean {
  const clean = sanitizeFirestoreId(id);
  return (
    id.startsWith('demo_') ||
    clean.startsWith('demo_') ||
    BUILTIN_STATIC_QUESTIONNAIRE_IDS.has(id) ||
    BUILTIN_STATIC_QUESTIONNAIRE_IDS.has(clean)
  );
}

export function isFirestoreWriteQuotaExhausted(): boolean {
  return isFirestoreQuotaExhausted;
}

export async function saveDeviceStateToFirestore(
  device: FirestoreDeviceRecord
): Promise<void> {
  if (isFirestoreQuotaExhausted) return;
  const cleanDeviceId = sanitizeFirestoreId(device.deviceId);
  if (!cleanDeviceId || cleanDeviceId === 'server_device') return;

  const sig = `${cleanDeviceId}:${Boolean(device.hasCompletedQuestionnaire)}:${Boolean(device.hasLearnedGender)}:${Boolean(device.unlocked)}:${device.questionnaireId || ''}:${(device.questionnaireIds || []).join(',')}`;
  if (lastSavedDevicePayloadSig.get(cleanDeviceId) === sig) {
    return;
  }
  lastSavedDevicePayloadSig.set(cleanDeviceId, sig);

  const path = `party_devices/${cleanDeviceId}`;
  const ref = doc(db, 'party_devices', cleanDeviceId);

  const payload: Record<string, unknown> = {
    partyId: SHARED_PARTY_ID,
    deviceId: cleanDeviceId,
    hasCompletedQuestionnaire: Boolean(device.hasCompletedQuestionnaire),
    hasLearnedGender: Boolean(device.hasLearnedGender),
    unlocked: Boolean(device.unlocked),
    updatedAtIso: (device.updatedAtIso || new Date().toISOString()).slice(0, 40),
    updatedAt: serverTimestamp(),
  };

  if (device.participantName && device.participantName.trim()) {
    payload.participantName = device.participantName.trim().slice(0, 120);
  }
  if (device.relation && device.relation.trim()) {
    payload.relation = device.relation.trim().slice(0, 80);
  }
  if (device.questionnaireId && device.questionnaireId.trim()) {
    payload.questionnaireId = sanitizeFirestoreId(device.questionnaireId);
  }
  if (Array.isArray(device.questionnaireIds) && device.questionnaireIds.length > 0) {
    payload.questionnaireIds = device.questionnaireIds
      .filter((id) => typeof id === 'string' && id.trim().length > 0)
      .map((id) => sanitizeFirestoreId(id))
      .slice(0, 10);
  }

  try {
    await withFirestoreWriteTimeout(setDoc(ref, payload));
  } catch (error) {
    lastSavedDevicePayloadSig.delete(cleanDeviceId);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Ignore offline error
    }
  }
}

export async function fetchDeviceStateFromFirestore(
  deviceId: string
): Promise<FirestoreDeviceRecord | null> {
  const cleanDeviceId = sanitizeFirestoreId(deviceId);
  if (!cleanDeviceId || cleanDeviceId === 'server_device') return null;
  try {
    const snap = await withFirestoreReadTimeout(getDoc(doc(db, 'party_devices', cleanDeviceId)));
    if (!snap.exists()) return null;
    const d = snap.data();
    const qIds = Array.isArray(d.questionnaireIds)
      ? d.questionnaireIds.map(String).filter(Boolean)
      : typeof d.questionnaireId === 'string' && d.questionnaireId
        ? [d.questionnaireId]
        : undefined;
    return {
      deviceId: cleanDeviceId,
      hasCompletedQuestionnaire: Boolean(d.hasCompletedQuestionnaire === true),
      hasLearnedGender: Boolean(d.hasLearnedGender === true),
      unlocked: Boolean(d.unlocked === true),
      participantName: typeof d.participantName === 'string' ? d.participantName : undefined,
      relation: typeof d.relation === 'string' ? d.relation : undefined,
      questionnaireId: typeof d.questionnaireId === 'string' ? d.questionnaireId : qIds?.[0],
      questionnaireIds: qIds,
      updatedAtIso:
        typeof d.updatedAtIso === 'string' ? d.updatedAtIso : new Date().toISOString(),
    };
  } catch (error) {
    if (isQuotaError(error)) {
      isFirestoreQuotaExhausted = true;
    }
    return null;
  }
}

export async function deleteDeviceStateFromFirestore(deviceId: string): Promise<void> {
  const cleanDeviceId = sanitizeFirestoreId(deviceId);
  if (!cleanDeviceId || cleanDeviceId === 'server_device') return;
  lastSavedDevicePayloadSig.delete(cleanDeviceId);
  try {
    await withFirestoreWriteTimeout(deleteDoc(doc(db, 'party_devices', cleanDeviceId)));
  } catch {
    // Ignore if doc did not exist
  }
}

function mapDocToQuestionnaire(docId: string, d: Record<string, unknown>): BabyQuestionnaire {
  const gender: BabyGender = d.gender === 'boy' ? 'boy' : 'girl';
  const rawSplit = Array.isArray(d.vignetteSplitGenders) ? d.vignetteSplitGenders : undefined;
  const vignetteSplitGenders: [BabyGender, BabyGender] | undefined =
    rawSplit && rawSplit.length === 2
      ? [
          rawSplit[0] === 'boy' ? 'boy' : 'girl',
          rawSplit[1] === 'boy' ? 'boy' : 'girl',
        ]
      : undefined;

  const isValeraElenaFamilyRecord =
    docId === 'q_1795982715251_valera_1' || docId === 'q_1795982715251_elena_2';
  const isViktorNinaFamilyRecord =
    docId === 'q_1796035056687_lxyh_1' || docId === 'q_1796035056687_lxyh_2';
  const siblingPrimaryId = docId.endsWith('_2') ? `${docId.slice(0, -2)}_1` : undefined;
  const rawPhoto =
    typeof d.guestPhotoDataUrl === 'string' && d.guestPhotoDataUrl.length > 0
      ? d.guestPhotoDataUrl
      : isValeraElenaFamilyRecord
        ? '/assets/valera_elena_photo.jpg'
        : isViktorNinaFamilyRecord
          ? '/assets/viktor_nina_photo.jpg'
          : undefined;
  const directAssetVideo =
    typeof d.voiceWishDataUrl === 'string' &&
    (d.voiceWishDataUrl.startsWith('/assets/') || d.voiceWishDataUrl.startsWith('data:'))
      ? d.voiceWishDataUrl
      : undefined;
  const derivedVignetteVideoFromPhoto =
    isStaticBuiltInQuestionnaireId(docId) &&
    Boolean(d.hasLiveVideo) &&
    rawPhoto &&
    rawPhoto.startsWith('/assets/vignettes/') &&
    rawPhoto.includes('_photo')
      ? rawPhoto.replace(/_photo(?:_[a-z0-9]+)?(\.[a-z0-9]+)$/i, '_live.mp4')
      : undefined;
  const cachedVideo =
    directAssetVideo ||
    liveVideoCacheByQuestionnaireId.get(docId) ||
    (siblingPrimaryId ? liveVideoCacheByQuestionnaireId.get(siblingPrimaryId) : undefined) ||
    derivedVignetteVideoFromPhoto ||
    (isValeraElenaFamilyRecord
      ? '/assets/vignettes/q_1795982715251_valera_elena_live.mp4'
      : isViktorNinaFamilyRecord
        ? '/assets/vignettes/q_1796035056687_lxyh_live.mp4'
        : undefined);

  return upgradeQuestionnaireEmojiLabels({
    id: docId,
    ownerId: String(d.ownerId || 'guest_device'),
    parentName: String(d.parentName || ''),
    relation: typeof d.relation === 'string' ? d.relation : undefined,
    vignetteRelation: typeof d.vignetteRelation === 'string' ? d.vignetteRelation : undefined,
    vignetteParentName: typeof d.vignetteParentName === 'string' ? d.vignetteParentName : undefined,
    vignetteSplitGenders,
    gender,
    babyName: String(d.babyName || ''),
    eyeColor: String(d.eyeColor || ''),
    hairColor: String(d.hairColor || ''),
    noseShape: String(d.noseShape || ''),
    resemblance: String(d.resemblance || ''),
    gait: String(d.gait || ''),
    sleepHabit: typeof d.sleepHabit === 'string' ? d.sleepHabit : undefined,
    humor: typeof d.humor === 'string' ? d.humor : undefined,
    appetite: typeof d.appetite === 'string' ? d.appetite : undefined,
    character: String(d.character || ''),
    firstWord: typeof d.firstWord === 'string' ? d.firstWord : undefined,
    cuteTraits: Array.isArray(d.cuteTraits) ? d.cuteTraits.map(String).slice(0, 8) : [],
    familyWish: String(d.familyWish || ''),
    guestPhotoDataUrl: rawPhoto,
    voiceWishDataUrl: cachedVideo,
    wishCorner: (typeof d.wishCorner === 'string' ? d.wishCorner : 'bottom-right') as WishCornerPosition,
    finalBackgroundColor: d.finalBackgroundColor === 'pink' ? 'pink' : 'blue',
    createdAtIso: String(d.createdAtIso || new Date().toISOString()),
    updatedAtIso: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : undefined,
  });
}

async function saveLiveVideoChunksToFirestore(
  cleanQId: string,
  voiceWishDataUrl?: string
): Promise<boolean> {
  if (!voiceWishDataUrl || !voiceWishDataUrl.startsWith('data:')) {
    return false;
  }
  const chunks: string[] = [];
  for (let i = 0; i < voiceWishDataUrl.length; i += CHUNK_MAX_CHARS) {
    chunks.push(voiceWishDataUrl.slice(i, i + CHUNK_MAX_CHARS));
  }
  if (chunks.length === 0 || chunks.length > MAX_VIDEO_CHUNKS) {
    return false;
  }

  liveVideoCacheByQuestionnaireId.set(cleanQId, voiceWishDataUrl);
  // If this is the primary record of a pair (_1), also cache under _2 in memory so pair shares it without writing duplicate chunks to Firestore
  if (cleanQId.endsWith('_1')) {
    liveVideoCacheByQuestionnaireId.set(`${cleanQId.slice(0, -2)}_2`, voiceWishDataUrl);
  }
  // Never write duplicate video chunks to Firestore for the second record of a pair (_2); _1 holds the shared chunks
  if (cleanQId.endsWith('_2')) {
    const primarySiblingId = `${cleanQId.slice(0, -2)}_1`;
    liveVideoCacheByQuestionnaireId.set(primarySiblingId, voiceWishDataUrl);
    return true;
  }

  const results = await Promise.all(
    chunks.map(async (chunkData, idx) => {
      const chunkDocId = sanitizeFirestoreId(`${cleanQId}_c${idx}`);
      const path = `questionnaire_media/${chunkDocId}`;
      try {
        await withFirestoreWriteTimeout(
          setDoc(doc(db, 'questionnaire_media', chunkDocId), {
            partyId: SHARED_PARTY_ID,
            questionnaireId: cleanQId,
            chunkIndex: idx,
            totalChunks: chunks.length,
            dataChunk: chunkData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, path);
        } catch {
          return false;
        }
      }
    })
  );

  return results.every(Boolean);
}

export async function updateQuestionnaireVideoChunksInFirestore(
  rawQuestionnaireId: string,
  voiceWishDataUrl?: string,
  updatedAtIso?: string
): Promise<boolean> {
  if (!rawQuestionnaireId || !voiceWishDataUrl) return false;
  const cleanId = sanitizeFirestoreId(rawQuestionnaireId);
  liveVideoCacheByQuestionnaireId.set(cleanId, voiceWishDataUrl);
  liveVideoFailedAtMap.delete(cleanId);
  if (isFirestoreQuotaExhausted) return false;
  if (voiceWishDataUrl.startsWith('data:')) {
    const saved = await saveLiveVideoChunksToFirestore(cleanId, voiceWishDataUrl).catch(() => false);
    if (saved) {
      try {
        await withFirestoreWriteTimeout(
          setDoc(
            doc(db, 'questionnaires', cleanId),
            {
              hasLiveVideo: true,
              ...(updatedAtIso ? { updatedAtIso: updatedAtIso.slice(0, 40) } : {}),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          )
        );
      } catch {
        // Metadata touch best-effort; chunks already persisted
      }
    }
    return saved;
  }
  return false;
}

async function fetchVideoChunksByQuery(cleanQId: string): Promise<string | undefined> {
  try {
    const snap = await withFirestoreReadTimeout(
      getDocs(
        query(
          collection(db, 'questionnaire_media'),
          where('partyId', '==', SHARED_PARTY_ID),
          where('questionnaireId', '==', cleanQId)
        )
      ),
      7000
    );
    if (snap.empty) return undefined;
    const chunks: Array<{ idx: number; total: number; data: string }> = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (typeof d.dataChunk === 'string' && typeof d.chunkIndex === 'number') {
        chunks.push({
          idx: d.chunkIndex,
          total: Number(d.totalChunks ?? 1),
          data: d.dataChunk,
        });
      }
    });
    if (chunks.length === 0) return undefined;
    chunks.sort((a, b) => a.idx - b.idx);
    const expectedTotal = Math.max(1, chunks[0].total);
    if (chunks.length < expectedTotal) {
      return undefined;
    }
    const joined = chunks.slice(0, expectedTotal).map((c) => c.data).join('');
    return joined.startsWith('data:') || joined.startsWith('/assets/') ? joined : undefined;
  } catch (error) {
    if (isQuotaError(error)) {
      isFirestoreQuotaExhausted = true;
    }
    return undefined;
  }
}

async function fetchVideoChunksOnce(cleanQId: string): Promise<string | undefined> {
  const firstChunkId = sanitizeFirestoreId(`${cleanQId}_c0`);
  try {
    const firstSnap = await withFirestoreReadTimeout(
      getDoc(doc(db, 'questionnaire_media', firstChunkId)),
      5000
    );
    if (firstSnap.exists()) {
      const firstData = firstSnap.data();
      if (typeof firstData.dataChunk === 'string') {
        const totalChunks = Math.min(
          MAX_VIDEO_CHUNKS,
          Math.max(1, Number(firstData.totalChunks ?? 1))
        );
        if (totalChunks === 1) {
          const single = firstData.dataChunk;
          if (single.startsWith('data:') || single.startsWith('/assets/')) {
            return single;
          }
        } else {
          const remainingIndices = Array.from({ length: totalChunks - 1 }, (_, i) => i + 1);
          const remainingSnaps = await Promise.all(
            remainingIndices.map(async (idx) => {
              const cId = sanitizeFirestoreId(`${cleanQId}_c${idx}`);
              const snap = await withFirestoreReadTimeout(
                getDoc(doc(db, 'questionnaire_media', cId)),
                5000
              );
              return snap.exists() ? { idx, data: snap.data().dataChunk as string } : null;
            })
          );
          if (!remainingSnaps.some((r) => !r || typeof r.data !== 'string')) {
            const fullDataUrl = [
              firstData.dataChunk,
              ...remainingSnaps.map((r) => (r as { idx: number; data: string }).data),
            ].join('');
            if (fullDataUrl.startsWith('data:')) {
              return fullDataUrl;
            }
          }
        }
      }
    }
  } catch (error) {
    if (isQuotaError(error)) {
      isFirestoreQuotaExhausted = true;
      return undefined;
    }
  }

  return await fetchVideoChunksByQuery(cleanQId);
}

export async function loadLiveVideoChunksFromFirestore(
  cleanQId: string,
  forceRetry = false
): Promise<string | undefined> {
  if (!cleanQId || isStaticBuiltInQuestionnaireId(cleanQId)) {
    return undefined;
  }
  const normalizedId = sanitizeFirestoreId(cleanQId);
  if (globalDeletedIdsSet.has(cleanQId) || globalDeletedIdsSet.has(normalizedId)) {
    return undefined;
  }
  const cached =
    liveVideoCacheByQuestionnaireId.get(cleanQId) ||
    liveVideoCacheByQuestionnaireId.get(normalizedId);
  if (cached) return cached;

  // For the second member of a pair (_2), check if the primary sibling (_1) already has chunks cached or in Firestore
  const primaryId = normalizedId.endsWith('_2')
    ? `${normalizedId.slice(0, -2)}_1`
    : normalizedId;
  const cachedPrimary = liveVideoCacheByQuestionnaireId.get(primaryId);
  if (cachedPrimary) {
    liveVideoCacheByQuestionnaireId.set(cleanQId, cachedPrimary);
    liveVideoCacheByQuestionnaireId.set(normalizedId, cachedPrimary);
    return cachedPrimary;
  }

  if (forceRetry) {
    liveVideoFailedAtMap.delete(normalizedId);
    liveVideoFailedAtMap.delete(primaryId);
  } else {
    const failedAt = liveVideoFailedAtMap.get(normalizedId);
    if (failedAt && Date.now() - failedAt < LIVE_VIDEO_RETRY_COOLDOWN_MS) {
      return undefined;
    }
  }

  const existingInFlight = liveVideoInFlightMap.get(primaryId);
  if (existingInFlight) {
    const res = await existingInFlight;
    if (res) {
      liveVideoCacheByQuestionnaireId.set(cleanQId, res);
      liveVideoCacheByQuestionnaireId.set(normalizedId, res);
    }
    return res;
  }

  const fetchPromise = (async (): Promise<string | undefined> => {
    let fullDataUrl = await fetchVideoChunksOnce(primaryId);
    if (!fullDataUrl && primaryId !== normalizedId) {
      fullDataUrl = await fetchVideoChunksOnce(normalizedId);
    }
    if (fullDataUrl && (fullDataUrl.startsWith('data:') || fullDataUrl.startsWith('/assets/'))) {
      liveVideoFailedAtMap.delete(normalizedId);
      liveVideoFailedAtMap.delete(primaryId);
      liveVideoCacheByQuestionnaireId.set(cleanQId, fullDataUrl);
      liveVideoCacheByQuestionnaireId.set(normalizedId, fullDataUrl);
      liveVideoCacheByQuestionnaireId.set(primaryId, fullDataUrl);
      return fullDataUrl;
    }
    liveVideoFailedAtMap.set(normalizedId, Date.now());
    return undefined;
  })();

  liveVideoInFlightMap.set(primaryId, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    liveVideoInFlightMap.delete(primaryId);
  }
}

export async function saveQuestionnaireToFirestore(
  item: BabyQuestionnaire,
  forceSaveEvenIfBuiltIn = false
): Promise<boolean> {
  const cleanId = sanitizeFirestoreId(item.id);
  const isBuiltIn =
    isStaticBuiltInQuestionnaireId(item.id) || isStaticBuiltInQuestionnaireId(cleanId);
  if (
    (!forceSaveEvenIfBuiltIn && !item.updatedAtIso && isBuiltIn) ||
    globalDeletedIdsSet.has(item.id) ||
    globalDeletedIdsSet.has(cleanId)
  ) {
    return true;
  }
  if (item.voiceWishDataUrl && item.voiceWishDataUrl.startsWith('data:')) {
    liveVideoCacheByQuestionnaireId.set(cleanId, item.voiceWishDataUrl);
    liveVideoFailedAtMap.delete(cleanId);
    if (cleanId.endsWith('_1')) {
      liveVideoCacheByQuestionnaireId.set(`${cleanId.slice(0, -2)}_2`, item.voiceWishDataUrl);
    }
  }
  if (isFirestoreQuotaExhausted) return false;

  const itemSig = `${cleanId}:${item.createdAtIso}:${item.updatedAtIso || ''}:${item.babyName}:${item.gender}:${item.wishCorner || ''}:${Boolean(item.guestPhotoDataUrl)}:${Boolean(item.voiceWishDataUrl)}:${item.voiceWishDataUrl?.length || 0}`;
  if (syncedFirestoreQuestionnaireSigs.get(cleanId) === itemSig) {
    return true;
  }

  const cleanOwnerId = sanitizeFirestoreId(item.ownerId || 'guest_device');
  const path = `questionnaires/${cleanId}`;
  const docRef = doc(db, 'questionnaires', cleanId);

  const hasValidVideo = Boolean(
    item.voiceWishDataUrl &&
      item.voiceWishDataUrl.startsWith('data:') &&
      item.voiceWishDataUrl.length <= CHUNK_MAX_CHARS * MAX_VIDEO_CHUNKS
  );

  let firestoreSafePhotoUrl =
    item.guestPhotoDataUrl &&
    (item.guestPhotoDataUrl.startsWith('data:') || item.guestPhotoDataUrl.startsWith('/assets/'))
      ? item.guestPhotoDataUrl
      : undefined;
  // Compress cover photo above 75 KB down to a crisp 360x360 JPEG (~25-35 KB) so each questionnaire write uses minimal Firestore write units
  if (
    firestoreSafePhotoUrl &&
    firestoreSafePhotoUrl.startsWith('data:') &&
    firestoreSafePhotoUrl.length > 75_000 &&
    typeof document !== 'undefined'
  ) {
    try {
      firestoreSafePhotoUrl = await new Promise<string | undefined>((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            const isFullVignetteCover =
              item.wishCorner === 'full-vignette' || img.height > img.width * 1.12;
            const targetW = 360;
            const targetH = isFullVignetteCover
              ? Math.max(360, Math.round(targetW * (img.height / Math.max(1, img.width))))
              : 360;
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d', { alpha: false });
            if (!ctx) {
              resolve(undefined);
              return;
            }
            if (isFullVignetteCover) {
              ctx.drawImage(img, 0, 0, targetW, targetH);
            } else {
              const sSize = Math.min(img.width, img.height);
              const sx = (img.width - sSize) / 2;
              const sy = (img.height - sSize) / 2;
              ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, targetW, targetH);
            }
            let compressed = canvas.toDataURL('image/jpeg', 0.76);
            if (compressed.length > 75_000) {
              compressed = canvas.toDataURL('image/jpeg', 0.66);
            }
            resolve(compressed.length <= 440_000 ? compressed : undefined);
          } catch {
            resolve(undefined);
          }
        };
        img.onerror = () => resolve(undefined);
        img.src = firestoreSafePhotoUrl!;
      });
    } catch {
      firestoreSafePhotoUrl = undefined;
    }
  }

  const buildPayload = (
    ownerIdToUse: string,
    createdAtIsoToUse: string,
    createdAtToUse: unknown,
    preserveHasLiveVideo = false
  ): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      partyId: SHARED_PARTY_ID,
      ownerId: sanitizeFirestoreId(ownerIdToUse || cleanOwnerId),
      parentName: (item.parentName || 'Гость').trim().slice(0, 120),
      gender: item.gender === 'boy' ? 'boy' : 'girl',
      babyName: (item.babyName || 'Малыш').trim().slice(0, 120),
      eyeColor: (item.eyeColor || 'А) Мамы 💗').trim().slice(0, 160),
      hairColor: (item.hairColor || 'А) Мамины 💗').trim().slice(0, 160),
      noseShape: (item.noseShape || 'А) Мама 💗').trim().slice(0, 160),
      resemblance: (item.resemblance || 'А) На маму 💗').trim().slice(0, 160),
      gait: (item.gait || 'А) Мамин 💗').trim().slice(0, 160),
      character: (item.character || 'А) Спокойный ангелочек 😇').trim().slice(0, 160),
      cuteTraits: (item.cuteTraits || []).map((t) => String(t).trim().slice(0, 100)).slice(0, 8),
      familyWish: (item.familyWish || '').trim().slice(0, 400),
      hasLiveVideo: Boolean(
        hasValidVideo ||
          preserveHasLiveVideo ||
          (item.voiceWishDataUrl && item.voiceWishDataUrl.startsWith('/assets/'))
      ),
      finalBackgroundColor: item.finalBackgroundColor === 'pink' ? 'pink' : 'blue',
      createdAtIso: (createdAtIsoToUse || item.createdAtIso || new Date().toISOString()).slice(
        0,
        40
      ),
      createdAt: createdAtToUse,
      updatedAt: serverTimestamp(),
    };

    if (item.relation) payload.relation = item.relation.trim().slice(0, 80);
    if (item.vignetteRelation) payload.vignetteRelation = item.vignetteRelation.trim().slice(0, 80);
    if (item.vignetteParentName)
      payload.vignetteParentName = item.vignetteParentName.trim().slice(0, 120);
    if (item.vignetteSplitGenders && item.vignetteSplitGenders.length === 2) {
      payload.vignetteSplitGenders = [
        item.vignetteSplitGenders[0] === 'boy' ? 'boy' : 'girl',
        item.vignetteSplitGenders[1] === 'boy' ? 'boy' : 'girl',
      ];
    }
    if (item.sleepHabit) payload.sleepHabit = item.sleepHabit.trim().slice(0, 160);
    if (item.humor) payload.humor = item.humor.trim().slice(0, 160);
    if (item.appetite) payload.appetite = item.appetite.trim().slice(0, 160);
    if (item.firstWord) payload.firstWord = item.firstWord.trim().slice(0, 160);
    if (item.wishCorner) payload.wishCorner = item.wishCorner.slice(0, 30);
    if (item.updatedAtIso) payload.updatedAtIso = item.updatedAtIso.slice(0, 40);
    if (
      firestoreSafePhotoUrl &&
      (firestoreSafePhotoUrl.startsWith('data:') || firestoreSafePhotoUrl.startsWith('/assets/')) &&
      firestoreSafePhotoUrl.length <= 440_000
    ) {
      payload.guestPhotoDataUrl = firestoreSafePhotoUrl;
    }
    return payload;
  };

  // 1. Write the lightweight main questionnaire document FIRST; never skip setDoc if getDoc times out
  let mainDocSaved = false;
  try {
    let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
    try {
      existingSnap = await withFirestoreReadTimeout(getDoc(docRef), 4500);
    } catch {
      existingSnap = null;
    }

    if (existingSnap && existingSnap.exists()) {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const preservedOwnerId =
        typeof existingData.ownerId === 'string' && existingData.ownerId
          ? existingData.ownerId
          : cleanOwnerId;
      const preservedCreatedAtIso =
        item.updatedAtIso && item.createdAtIso
          ? item.createdAtIso
          : typeof existingData.createdAtIso === 'string' && existingData.createdAtIso
            ? existingData.createdAtIso
            : item.createdAtIso || new Date().toISOString();
      const preservedCreatedAt = existingData.createdAt || serverTimestamp();
      const existingHadVideo = Boolean(existingData.hasLiveVideo === true);
      await withFirestoreWriteTimeout(
        setDoc(
          docRef,
          buildPayload(
            preservedOwnerId,
            preservedCreatedAtIso,
            preservedCreatedAt,
            existingHadVideo
          )
        )
      );
    } else {
      const newPayload = buildPayload(
        cleanOwnerId,
        item.createdAtIso || new Date().toISOString(),
        serverTimestamp(),
        false
      );
      await withFirestoreWriteTimeout(
        existingSnap === null
          ? setDoc(docRef, newPayload, { merge: true })
          : setDoc(docRef, newPayload)
      );
    }
    mainDocSaved = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Fall back gracefully if offline or quota exhausted
    }
  }

  // 2. Write video chunks when present (for single or primary pair _1 questionnaires)
  let videoChunksSaved = true;
  if (hasValidVideo && !isFirestoreQuotaExhausted) {
    videoChunksSaved = await saveLiveVideoChunksToFirestore(cleanId, item.voiceWishDataUrl);
  }

  if (mainDocSaved && videoChunksSaved) {
    syncedFirestoreQuestionnaireSigs.set(cleanId, itemSig);
  }
  return mainDocSaved && videoChunksSaved;
}

export async function updatePartyMetaInFirestore(updates: {
  secretGenderMode?: 'boy' | 'girl';
  organizerConfigUpdatedAtIso?: string;
  deletedIdsToAdd?: string[];
  clearedAllAtIso?: string;
}): Promise<void> {
  registerDeletedStateInFirebaseMemory(updates.deletedIdsToAdd, updates.clearedAllAtIso);
  if (isFirestoreQuotaExhausted) return;
  const metaRef = doc(db, 'party_meta', SHARED_PARTY_ID);
  const path = `party_meta/${SHARED_PARTY_ID}`;
  try {
    let existingData: Record<string, unknown> | null = null;
    try {
      const existingSnap = await withFirestoreReadTimeout(getDoc(metaRef), 4500);
      existingData = existingSnap.exists() ? existingSnap.data() : null;
    } catch {
      existingData = null;
    }
    const prevDeleted: string[] = Array.isArray(existingData?.deletedIds)
      ? existingData.deletedIds.map(String)
      : [];
    const nextDeletedSet = new Set<string>(prevDeleted);
    for (const memId of globalDeletedIdsSet) {
      nextDeletedSet.add(sanitizeFirestoreId(memId));
    }
    if (Array.isArray(updates.deletedIdsToAdd)) {
      for (const id of updates.deletedIdsToAdd) {
        if (id && typeof id === 'string') {
          nextDeletedSet.add(sanitizeFirestoreId(id));
        }
      }
    }
    const nextDeleted = Array.from(nextDeletedSet).slice(-950);
    const secretGenderMode: 'boy' | 'girl' =
      updates.secretGenderMode ||
      (existingData?.secretGenderMode === 'boy' ? 'boy' : 'girl');
    const organizerConfigUpdatedAtIso =
      updates.organizerConfigUpdatedAtIso ||
      (updates.secretGenderMode ? new Date().toISOString() : undefined) ||
      (typeof existingData?.organizerConfigUpdatedAtIso === 'string'
        ? existingData.organizerConfigUpdatedAtIso
        : undefined);
    const clearedAllAtIso =
      updates.clearedAllAtIso ??
      globalClearedAllAtIso ??
      (typeof existingData?.clearedAllAtIso === 'string'
        ? existingData.clearedAllAtIso
        : undefined);

    const payload: Record<string, unknown> = {
      partyId: SHARED_PARTY_ID,
      secretGenderMode,
      deletedIds: nextDeleted,
      updatedAt: serverTimestamp(),
    };
    if (organizerConfigUpdatedAtIso) {
      payload.organizerConfigUpdatedAtIso = organizerConfigUpdatedAtIso.slice(0, 40);
    }
    if (clearedAllAtIso) {
      payload.clearedAllAtIso = clearedAllAtIso.slice(0, 40);
    }

    await withFirestoreWriteTimeout(setDoc(metaRef, payload));
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Ignore if offline
    }
  }
}

export async function deleteQuestionnaireFromFirestore(id: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(id);
  registerDeletedStateInFirebaseMemory([id, cleanId]);
  liveVideoCacheByQuestionnaireId.delete(cleanId);
  if (isFirestoreQuotaExhausted) return;

  let ownerDeviceIdToDelete: string | undefined;
  try {
    const snap = await withFirestoreReadTimeout(getDoc(doc(db, 'questionnaires', cleanId)));
    if (snap.exists()) {
      const data = snap.data();
      if (typeof data.ownerId === 'string' && data.ownerId) {
        ownerDeviceIdToDelete = data.ownerId;
      }
    }
  } catch {
    // Ignore
  }

  const deleteMainPromise = (async () => {
    try {
      await withFirestoreWriteTimeout(deleteDoc(doc(db, 'questionnaires', cleanId)));
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, `questionnaires/${cleanId}`);
      } catch {
        // Ignore if doc did not exist in Firestore
      }
    }
  })();

  const deleteChunksPromise = (async () => {
    const chunkIdsToDelete = new Set<string>(
      Array.from({ length: MAX_VIDEO_CHUNKS }, (_, idx) => sanitizeFirestoreId(`${cleanId}_c${idx}`))
    );
    try {
      const mediaSnap = await withFirestoreReadTimeout(
        getDocs(
          query(
            collection(db, 'questionnaire_media'),
            where('partyId', '==', SHARED_PARTY_ID),
            where('questionnaireId', '==', cleanId)
          )
        ),
        5000
      );
      mediaSnap.forEach((dSnap) => chunkIdsToDelete.add(dSnap.id));
    } catch {
      // Fall back to bounded prefix IDs
    }
    await Promise.all(
      Array.from(chunkIdsToDelete).map(async (chunkDocId) => {
        try {
          await withFirestoreWriteTimeout(deleteDoc(doc(db, 'questionnaire_media', chunkDocId)));
        } catch {
          // Ignore
        }
      })
    );
  })();

  const deleteDevicePromise = ownerDeviceIdToDelete
    ? deleteDeviceStateFromFirestore(ownerDeviceIdToDelete)
    : Promise.resolve();

  await Promise.all([
    updatePartyMetaInFirestore({ deletedIdsToAdd: [cleanId] }),
    deleteMainPromise,
    deleteChunksPromise,
    deleteDevicePromise,
  ]);
}

export async function clearAllQuestionnairesInFirestore(
  knownIds: string[],
  clearedIsoOverride?: string
): Promise<void> {
  const clearedIso = clearedIsoOverride || new Date().toISOString();
  const allToDelete = new Set<string>(knownIds.map(sanitizeFirestoreId));
  const mediaChunkIdsToDelete = new Set<string>();
  const deviceIdsToClear = new Set<string>();
  registerDeletedStateInFirebaseMemory(allToDelete, clearedIso);
  liveVideoCacheByQuestionnaireId.clear();
  liveVideoFailedAtMap.clear();
  syncedFirestoreQuestionnaireSigs.clear();

  const qQuery = query(
    collection(db, 'questionnaires'),
    where('partyId', '==', SHARED_PARTY_ID)
  );
  const mQuery = query(
    collection(db, 'questionnaire_media'),
    where('partyId', '==', SHARED_PARTY_ID)
  );
  const dQuery = query(
    collection(db, 'party_devices'),
    where('partyId', '==', SHARED_PARTY_ID)
  );

  try {
    const [qSnap, mSnap, dSnap] = await Promise.all([
      getDocs(qQuery),
      getDocs(mQuery),
      getDocs(dQuery),
    ]);
    qSnap.forEach((docSnap) => {
      allToDelete.add(docSnap.id);
      globalDeletedIdsSet.add(docSnap.id);
      const data = docSnap.data();
      if (typeof data.ownerId === 'string' && data.ownerId) {
        deviceIdsToClear.add(data.ownerId);
      }
    });
    mSnap.forEach((docSnap) => {
      mediaChunkIdsToDelete.add(docSnap.id);
    });
    dSnap.forEach((docSnap) => {
      deviceIdsToClear.add(docSnap.id);
    });
  } catch {
    // Ignore
  }

  for (const docId of allToDelete) {
    for (let idx = 0; idx < MAX_VIDEO_CHUNKS; idx += 1) {
      mediaChunkIdsToDelete.add(sanitizeFirestoreId(`${docId}_c${idx}`));
    }
  }

  await updatePartyMetaInFirestore({
    deletedIdsToAdd: Array.from(allToDelete),
    clearedAllAtIso: clearedIso,
  });

  await Promise.all([
    ...Array.from(allToDelete).map(async (docId) => {
      try {
        await deleteDoc(doc(db, 'questionnaires', docId));
      } catch {
        // Ignore
      }
    }),
    ...Array.from(mediaChunkIdsToDelete).map(async (chunkDocId) => {
      try {
        await deleteDoc(doc(db, 'questionnaire_media', chunkDocId));
      } catch {
        // Ignore
      }
    }),
    ...Array.from(deviceIdsToClear).map((devId) => deleteDeviceStateFromFirestore(devId)),
  ]);
}

export async function fetchSharedPartyFromFirestore(): Promise<{
  questionnaires: BabyQuestionnaire[];
  deletedIds: string[];
  clearedAllAtIso?: string;
  secretGenderMode?: 'boy' | 'girl';
  organizerConfigUpdatedAtIso?: string;
} | null> {
  try {
    const [metaSnap, qSnap] = await Promise.all([
      getDoc(doc(db, 'party_meta', SHARED_PARTY_ID)),
      getDocs(
        query(collection(db, 'questionnaires'), where('partyId', '==', SHARED_PARTY_ID))
      ),
    ]);

    const metaData = metaSnap.exists() ? metaSnap.data() : null;
    const deletedIds: string[] = Array.isArray(metaData?.deletedIds)
      ? metaData.deletedIds.map(String)
      : [];
    const clearedAllAtIso =
      typeof metaData?.clearedAllAtIso === 'string'
        ? metaData.clearedAllAtIso
        : globalClearedAllAtIso;

    registerDeletedStateInFirebaseMemory(deletedIds, clearedAllAtIso);
    const effectiveDeletedSet = new Set<string>([...deletedIds, ...globalDeletedIdsSet]);
    const effectiveClearedAt = globalClearedAllAtIso || clearedAllAtIso;

    const secretGenderMode: 'boy' | 'girl' | undefined =
      metaData?.secretGenderMode === 'girl'
        ? 'girl'
        : metaData?.secretGenderMode === 'boy'
          ? 'boy'
          : undefined;
    const organizerConfigUpdatedAtIso =
      typeof metaData?.organizerConfigUpdatedAtIso === 'string'
        ? metaData.organizerConfigUpdatedAtIso
        : undefined;

    const docs: BabyQuestionnaire[] = [];
    const needVideoIds: string[] = [];

    qSnap.forEach((docSnap) => {
      if (effectiveDeletedSet.has(docSnap.id)) return;
      const d = docSnap.data();
      // Only hide demo_ items on clearedAllAtIso; real guest questionnaires in Firestore are only hidden if explicitly in deletedIds
      if (effectiveClearedAt && docSnap.id.startsWith('demo_')) {
        return;
      }
      const mapped = mapDocToQuestionnaire(docSnap.id, d);
      if (!docSnap.id.startsWith('demo_') && !mapped.voiceWishDataUrl) {
        needVideoIds.push(docSnap.id);
      }
      docs.push(mapped);
    });

    if (needVideoIds.length > 0) {
      await Promise.all(
        needVideoIds.map(async (qId) => {
          const videoDataUrl = await loadLiveVideoChunksFromFirestore(qId);
          if (videoDataUrl) {
            const target = docs.find((item) => item.id === qId);
            if (target) {
              target.voiceWishDataUrl = videoDataUrl;
            }
          }
        })
      );
    }

    // Share video between pair records (_1 / _2) if one has it
    for (const item of docs) {
      if (!item.voiceWishDataUrl) {
        const siblingId = item.id.endsWith('_1')
          ? `${item.id.slice(0, -2)}_2`
          : item.id.endsWith('_2')
            ? `${item.id.slice(0, -2)}_1`
            : undefined;
        const sibling = siblingId ? docs.find((d) => d.id === siblingId) : undefined;
        if (sibling?.voiceWishDataUrl) {
          item.voiceWishDataUrl = sibling.voiceWishDataUrl;
          liveVideoCacheByQuestionnaireId.set(item.id, sibling.voiceWishDataUrl);
        }
      }
    }

    docs.sort(compareQuestionnairesNewestFirst);
    return {
      questionnaires: docs,
      deletedIds: Array.from(effectiveDeletedSet),
      clearedAllAtIso: effectiveClearedAt,
      secretGenderMode,
      organizerConfigUpdatedAtIso,
    };
  } catch (error) {
    if (isQuotaError(error)) {
      isFirestoreQuotaExhausted = true;
    }
    return null;
  }
}

export interface RealtimeQuestionnairesMeta {
  removedIds: string[];
  deletedIds: string[];
  clearedAllAtIso?: string;
  fromCache?: boolean;
  hasPendingWrites?: boolean;
}

export function subscribeToSharedPartyFirestore(callbacks: {
  onQuestionnairesSnapshot: (
    items: BabyQuestionnaire[],
    meta: RealtimeQuestionnairesMeta
  ) => void;
  onMetaSnapshot?: (meta: {
    deletedIds: string[];
    clearedAllAtIso?: string;
    organizerConfig?: Partial<OrganizerConfig>;
  }) => void;
}): Unsubscribe {
  const qQuery = query(
    collection(db, 'questionnaires'),
    where('partyId', '==', SHARED_PARTY_ID)
  );

  const latestRawDocs = new Map<string, Record<string, unknown>>();
  const authoritativeSeenIds = new Set<string>();
  const latestDeletedSet = new Set<string>(globalDeletedIdsSet);
  let latestClearedAllAtIso: string | undefined = globalClearedAllAtIso;
  let hasReceivedDocsSnapshot = false;

  const emitFilteredQuestionnaires = (
    newlyRemovedIds: string[] = [],
    snapshotFlags?: { fromCache: boolean; hasPendingWrites: boolean }
  ) => {
    if (!hasReceivedDocsSnapshot) return;

    for (const id of globalDeletedIdsSet) {
      latestDeletedSet.add(id);
    }
    if (
      globalClearedAllAtIso &&
      (!latestClearedAllAtIso || globalClearedAllAtIso > latestClearedAllAtIso)
    ) {
      latestClearedAllAtIso = globalClearedAllAtIso;
    }

    const docs: BabyQuestionnaire[] = [];
    const needVideoIds: string[] = [];

    for (const [docId, d] of latestRawDocs.entries()) {
      if (latestDeletedSet.has(docId) || globalDeletedIdsSet.has(docId)) continue;
      if (latestClearedAllAtIso && docId.startsWith('demo_')) {
        continue;
      }
      const mapped = mapDocToQuestionnaire(docId, d);
      if (!docId.startsWith('demo_') && !mapped.voiceWishDataUrl) {
        needVideoIds.push(docId);
      }
      docs.push(mapped);
    }

    docs.sort(compareQuestionnairesNewestFirst);
    const snapshotMeta: RealtimeQuestionnairesMeta = {
      removedIds: newlyRemovedIds,
      deletedIds: Array.from(latestDeletedSet),
      clearedAllAtIso: latestClearedAllAtIso,
      fromCache: snapshotFlags?.fromCache,
      hasPendingWrites: snapshotFlags?.hasPendingWrites,
    };
    callbacks.onQuestionnairesSnapshot(docs, snapshotMeta);

    if (needVideoIds.length > 0) {
      void Promise.all(
        needVideoIds.map(async (qId) => {
          const videoUrl = await loadLiveVideoChunksFromFirestore(qId);
          return { qId, videoUrl };
        })
      ).then((loaded) => {
        if (loaded.some((entry) => Boolean(entry.videoUrl))) {
          const enriched = docs
            .filter((item) => !latestDeletedSet.has(item.id) && !globalDeletedIdsSet.has(item.id))
            .map((item) => {
              let cached = liveVideoCacheByQuestionnaireId.get(item.id);
              if (!cached) {
                const siblingId = item.id.endsWith('_1')
                  ? `${item.id.slice(0, -2)}_2`
                  : item.id.endsWith('_2')
                    ? `${item.id.slice(0, -2)}_1`
                    : undefined;
                if (siblingId) {
                  cached = liveVideoCacheByQuestionnaireId.get(siblingId);
                }
              }
              return cached ? { ...item, voiceWishDataUrl: cached } : item;
            });
          callbacks.onQuestionnairesSnapshot(enriched, snapshotMeta);
        }
      });
    }
  };

  const unsubQuestionnaires = onSnapshot(
    qQuery,
    (snapshot) => {
      hasReceivedDocsSnapshot = true;
      const fromCache = Boolean(snapshot.metadata?.fromCache);
      const hasPendingWrites = Boolean(snapshot.metadata?.hasPendingWrites);

      const currentSnapshotIds = new Set<string>();
      snapshot.forEach((docSnap) => {
        if (latestDeletedSet.has(docSnap.id) || globalDeletedIdsSet.has(docSnap.id)) {
          return;
        }
        currentSnapshotIds.add(docSnap.id);
        latestRawDocs.set(docSnap.id, docSnap.data());
        if (!fromCache && !hasPendingWrites) {
          authoritativeSeenIds.add(docSnap.id);
        }
      });

      const disappearedFromAuthoritativeServer: string[] = [];
      for (const existingId of Array.from(latestRawDocs.keys())) {
        if (!currentSnapshotIds.has(existingId)) {
          latestRawDocs.delete(existingId);
          if (!fromCache && !hasPendingWrites && authoritativeSeenIds.has(existingId)) {
            authoritativeSeenIds.delete(existingId);
            disappearedFromAuthoritativeServer.push(existingId);
          }
        }
      }

      emitFilteredQuestionnaires(disappearedFromAuthoritativeServer, {
        fromCache,
        hasPendingWrites,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'questionnaires');
      } catch {
        // Ignore snapshot error when offline
      }
    }
  );

  const metaRef = doc(db, 'party_meta', SHARED_PARTY_ID);
  const unsubMeta = onSnapshot(
    metaRef,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const deletedIds = Array.isArray(d.deletedIds) ? d.deletedIds.map(String) : [];
      for (const id of deletedIds) {
        latestDeletedSet.add(id);
        globalDeletedIdsSet.add(id);
        latestRawDocs.delete(id);
      }
      const clearedAllAtIso =
        typeof d.clearedAllAtIso === 'string' ? d.clearedAllAtIso : undefined;
      if (
        clearedAllAtIso &&
        (!latestClearedAllAtIso || clearedAllAtIso > latestClearedAllAtIso)
      ) {
        latestClearedAllAtIso = clearedAllAtIso;
        globalClearedAllAtIso = clearedAllAtIso;
      }
      const secretGenderMode: 'boy' | 'girl' | undefined =
        d.secretGenderMode === 'girl'
          ? 'girl'
          : d.secretGenderMode === 'boy'
            ? 'boy'
            : undefined;
      const organizerConfigUpdatedAtIso =
        typeof d.organizerConfigUpdatedAtIso === 'string'
          ? d.organizerConfigUpdatedAtIso
          : undefined;
      callbacks.onMetaSnapshot?.({
        deletedIds: Array.from(latestDeletedSet),
        clearedAllAtIso: latestClearedAllAtIso,
        organizerConfig: secretGenderMode
          ? { secretGenderMode, updatedAtIso: organizerConfigUpdatedAtIso }
          : undefined,
      });
      emitFilteredQuestionnaires(deletedIds);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `party_meta/${SHARED_PARTY_ID}`);
      } catch {
        // Ignore snapshot error when offline
      }
    }
  );

  return () => {
    unsubQuestionnaires();
    unsubMeta();
  };
}
