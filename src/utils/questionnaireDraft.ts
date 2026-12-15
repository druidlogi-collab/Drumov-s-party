import {
  RELATION_OPTIONS,
  getRelationParticipantSlots,
  type BabyGender,
  type WishCornerPosition,
} from './revealLogic';

export type WizardStage = 'intro' | 'gender_name' | 'question' | 'final';

export const QUESTION_COUNT = 10;
export const QUESTIONNAIRE_DRAFT_STORAGE_KEY = 'drumov_party_questionnaire_draft_v1';
export const QUESTIONNAIRE_DRAFT_SESSION_KEY = 'drumov_party_questionnaire_draft_session_v1';
export const ACTIVE_SECTION_STORAGE_KEY = 'drumov_party_active_section_v1';
export const MAX_INLINE_DRAFT_COVER_CHARS = 120_000;

export interface QuestionnaireDraftMedia {
  guestPhotoDataUrl?: string;
  livePhotoDataUrl?: string;
  updatedAtIso?: string;
}

export interface QuestionnaireDraftState {
  version: 1;
  wizardStage: WizardStage;
  activeParticipantIdx: 0 | 1;
  currentQuestionIdx: number;
  portraitParticipantIdx: 0 | 1;
  relation: string;
  hasClickedRelation: boolean;
  parentName: string;
  secondParentName: string;
  genderByParticipant: [BabyGender, BabyGender];
  hasSelectedGenderByParticipant: [boolean, boolean];
  babyNameByParticipant: [string, string];
  answersByParticipant: [string[], string[]];
  selectedWishPresetId: string;
  familyWish: string;
  wishCorner: WishCornerPosition;
  adminCustomDateInput?: string;
  guestPhotoDataUrl?: string;
  isFillingNewQuestionnaire?: boolean;
  updatedAtIso: string;
}

const VALID_STAGES: ReadonlySet<WizardStage> = new Set([
  'intro',
  'gender_name',
  'question',
  'final',
]);

const VALID_WISH_CORNERS: ReadonlySet<WishCornerPosition> = new Set([
  'bottom-right',
  'bottom-left',
  'top-right',
  'full-vignette',
]);

export function createDefaultQuestionAnswersArray(): string[] {
  return Array.from({ length: QUESTION_COUNT }, () => '');
}

export function getTodayDateInputValue(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createEmptyQuestionnaireDraft(
  overrides?: Partial<QuestionnaireDraftState>
): QuestionnaireDraftState {
  return {
    version: 1,
    wizardStage: 'intro',
    activeParticipantIdx: 0,
    currentQuestionIdx: 0,
    portraitParticipantIdx: 0,
    relation: RELATION_OPTIONS[0],
    hasClickedRelation: false,
    parentName: '',
    secondParentName: '',
    genderByParticipant: ['girl', 'girl'],
    hasSelectedGenderByParticipant: [false, false],
    babyNameByParticipant: ['', ''],
    answersByParticipant: [
      createDefaultQuestionAnswersArray(),
      createDefaultQuestionAnswersArray(),
    ],
    selectedWishPresetId: '',
    familyWish: '',
    wishCorner: 'bottom-right',
    adminCustomDateInput: getTodayDateInputValue(),
    guestPhotoDataUrl: undefined,
    isFillingNewQuestionnaire: false,
    updatedAtIso: new Date().toISOString(),
    ...overrides,
  };
}

function normalizeAnswersRow(rawRow: unknown): string[] {
  const out = createDefaultQuestionAnswersArray();
  if (!Array.isArray(rawRow)) return out;
  for (let i = 0; i < QUESTION_COUNT; i += 1) {
    const val = rawRow[i];
    out[i] = typeof val === 'string' ? val : '';
  }
  return out;
}

function normalizeGender(val: unknown): BabyGender {
  return val === 'boy' ? 'boy' : 'girl';
}

export function sanitizeInlineCoverDataUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('blob:')) return undefined;
  if (trimmed.length > MAX_INLINE_DRAFT_COVER_CHARS) return undefined;
  return trimmed;
}

export function sanitizeDraftMediaForIdb(
  guestPhotoDataUrl?: unknown,
  livePhotoDataUrl?: unknown
): QuestionnaireDraftMedia | null {
  const cleanCover =
    typeof guestPhotoDataUrl === 'string' &&
    guestPhotoDataUrl.trim().length > 0 &&
    !guestPhotoDataUrl.trim().startsWith('blob:')
      ? guestPhotoDataUrl.trim()
      : undefined;

  const cleanLive =
    typeof livePhotoDataUrl === 'string' &&
    livePhotoDataUrl.trim().length > 0 &&
    !livePhotoDataUrl.trim().startsWith('blob:')
      ? livePhotoDataUrl.trim()
      : undefined;

  if (!cleanCover && !cleanLive) {
    return null;
  }

  return {
    guestPhotoDataUrl: cleanCover,
    livePhotoDataUrl: cleanLive,
    updatedAtIso: new Date().toISOString(),
  };
}

export function sanitizeQuestionnaireDraft(raw: unknown): QuestionnaireDraftState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawRelation = typeof obj.relation === 'string' ? obj.relation : '';
  const relation = (RELATION_OPTIONS as readonly string[]).includes(rawRelation)
    ? rawRelation
    : RELATION_OPTIONS[0];

  const slots = getRelationParticipantSlots(relation);
  const isPairMode = slots.length >= 2;

  const parentName = typeof obj.parentName === 'string' ? obj.parentName.slice(0, 60) : '';
  const secondParentName =
    isPairMode && typeof obj.secondParentName === 'string'
      ? obj.secondParentName.slice(0, 60)
      : '';

  const rawStage = obj.wizardStage;
  let wizardStage: WizardStage =
    typeof rawStage === 'string' && VALID_STAGES.has(rawStage as WizardStage)
      ? (rawStage as WizardStage)
      : 'intro';

  // Safety guard: never restore into a post-intro stage if participant name is missing
  if (wizardStage !== 'intro' && !parentName.trim()) {
    wizardStage = 'intro';
  }

  const rawQuestionIdx =
    typeof obj.currentQuestionIdx === 'number' && Number.isFinite(obj.currentQuestionIdx)
      ? Math.trunc(obj.currentQuestionIdx)
      : 0;
  const currentQuestionIdx = Math.max(0, Math.min(QUESTION_COUNT - 1, rawQuestionIdx));

  let activeParticipantIdx: 0 | 1 =
    isPairMode && obj.activeParticipantIdx === 1 ? 1 : 0;
  if (wizardStage === 'intro') {
    activeParticipantIdx = 0;
  }

  const portraitParticipantIdx: 0 | 1 =
    isPairMode && obj.portraitParticipantIdx === 1 ? 1 : 0;

  const rawGenders = Array.isArray(obj.genderByParticipant) ? obj.genderByParticipant : [];
  const genderByParticipant: [BabyGender, BabyGender] = [
    normalizeGender(rawGenders[0]),
    normalizeGender(rawGenders[1]),
  ];

  const rawGenderSelected = Array.isArray(obj.hasSelectedGenderByParticipant)
    ? obj.hasSelectedGenderByParticipant
    : [];
  const hasSelectedGenderByParticipant: [boolean, boolean] = [
    Boolean(rawGenderSelected[0]),
    Boolean(rawGenderSelected[1]),
  ];

  const rawBabyNames = Array.isArray(obj.babyNameByParticipant)
    ? obj.babyNameByParticipant
    : [];
  const babyNameByParticipant: [string, string] = [
    typeof rawBabyNames[0] === 'string' ? rawBabyNames[0].slice(0, 80) : '',
    typeof rawBabyNames[1] === 'string' ? rawBabyNames[1].slice(0, 80) : '',
  ];

  const rawAnswers = Array.isArray(obj.answersByParticipant) ? obj.answersByParticipant : [];
  const answersByParticipant: [string[], string[]] = [
    normalizeAnswersRow(rawAnswers[0]),
    normalizeAnswersRow(rawAnswers[1]),
  ];

  const wishCorner: WishCornerPosition =
    typeof obj.wishCorner === 'string' && VALID_WISH_CORNERS.has(obj.wishCorner as WishCornerPosition)
      ? (obj.wishCorner as WishCornerPosition)
      : 'bottom-right';

  const hasClickedRelation =
    Boolean(obj.hasClickedRelation) || wizardStage !== 'intro';

  return {
    version: 1,
    wizardStage,
    activeParticipantIdx,
    currentQuestionIdx,
    portraitParticipantIdx,
    relation,
    hasClickedRelation,
    parentName,
    secondParentName,
    genderByParticipant,
    hasSelectedGenderByParticipant,
    babyNameByParticipant,
    answersByParticipant,
    selectedWishPresetId:
      typeof obj.selectedWishPresetId === 'string' ? obj.selectedWishPresetId : '',
    familyWish: typeof obj.familyWish === 'string' ? obj.familyWish.slice(0, 300) : '',
    wishCorner,
    adminCustomDateInput:
      typeof obj.adminCustomDateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.adminCustomDateInput)
        ? obj.adminCustomDateInput
        : undefined,
    guestPhotoDataUrl: sanitizeInlineCoverDataUrl(obj.guestPhotoDataUrl),
    isFillingNewQuestionnaire: Boolean(obj.isFillingNewQuestionnaire),
    updatedAtIso:
      typeof obj.updatedAtIso === 'string' && obj.updatedAtIso
        ? obj.updatedAtIso
        : new Date().toISOString(),
  };
}

export function parseQuestionnaireDraftJson(rawJson: string | null | undefined): QuestionnaireDraftState | null {
  if (!rawJson || typeof rawJson !== 'string') return null;
  try {
    const parsed = JSON.parse(rawJson);
    return sanitizeQuestionnaireDraft(parsed);
  } catch {
    return null;
  }
}

export function hasMeaningfulQuestionnaireDraft(
  draft: QuestionnaireDraftState | null | undefined
): boolean {
  if (!draft) return false;
  if (draft.wizardStage !== 'intro') return true;
  if (draft.hasClickedRelation) return true;
  if (draft.parentName.trim().length > 0) return true;
  if (draft.secondParentName.trim().length > 0) return true;
  if (draft.babyNameByParticipant[0].trim().length > 0) return true;
  if (draft.babyNameByParticipant[1].trim().length > 0) return true;
  if (draft.hasSelectedGenderByParticipant[0] || draft.hasSelectedGenderByParticipant[1]) {
    return true;
  }
  if (draft.answersByParticipant[0].some((a) => a.trim().length > 0)) return true;
  if (draft.answersByParticipant[1].some((a) => a.trim().length > 0)) return true;
  if (draft.familyWish.trim().length > 0) return true;
  if (Boolean(draft.guestPhotoDataUrl)) return true;
  if (Boolean(draft.isFillingNewQuestionnaire)) return true;
  return false;
}

export function shouldSkipSplashForResume(params: {
  isAutostartQuery: boolean;
  isTestHoldQuery: boolean;
  isAdminQuery: boolean;
  draft: QuestionnaireDraftState | null;
  restoredSection: 'questionnaire' | 'cabinet';
}): boolean {
  return Boolean(params.isAutostartQuery || params.isTestHoldQuery || params.isAdminQuery);
}

export function loadQuestionnaireDraftSync(): QuestionnaireDraftState | null {
  if (typeof window === 'undefined') return null;
  try {
    const localRaw = window.localStorage.getItem(QUESTIONNAIRE_DRAFT_STORAGE_KEY);
    const localDraft = parseQuestionnaireDraftJson(localRaw);
    if (localDraft && hasMeaningfulQuestionnaireDraft(localDraft)) {
      return localDraft;
    }
    const sessionRaw = window.sessionStorage.getItem(QUESTIONNAIRE_DRAFT_SESSION_KEY);
    const sessionDraft = parseQuestionnaireDraftJson(sessionRaw);
    if (sessionDraft && hasMeaningfulQuestionnaireDraft(sessionDraft)) {
      return sessionDraft;
    }
    return localDraft || sessionDraft;
  } catch {
    return null;
  }
}

export function saveQuestionnaireDraftSync(draft: QuestionnaireDraftState): boolean {
  if (typeof window === 'undefined') return false;
  const sanitized = sanitizeQuestionnaireDraft(draft);
  if (!sanitized) return false;

  if (!hasMeaningfulQuestionnaireDraft(sanitized)) {
    clearQuestionnaireDraftSync();
    return false;
  }

  const payload = JSON.stringify(sanitized);
  try {
    window.localStorage.setItem(QUESTIONNAIRE_DRAFT_STORAGE_KEY, payload);
  } catch {
    // Retry without inline cover image in case storage quota is tight
    try {
      const compactPayload = JSON.stringify({ ...sanitized, guestPhotoDataUrl: undefined });
      window.localStorage.setItem(QUESTIONNAIRE_DRAFT_STORAGE_KEY, compactPayload);
    } catch {
      // ignore localStorage quota errors
    }
  }

  try {
    window.sessionStorage.setItem(QUESTIONNAIRE_DRAFT_SESSION_KEY, payload);
  } catch {
    // ignore sessionStorage quota errors
  }
  return true;
}

export function clearQuestionnaireDraftSync(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(QUESTIONNAIRE_DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.removeItem(QUESTIONNAIRE_DRAFT_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function loadSavedActiveSectionSync(
  isHistoryUnlocked: boolean,
  isAdminQuery: boolean
): 'questionnaire' | 'cabinet' {
  if (isAdminQuery) return 'cabinet';
  if (typeof window === 'undefined') return 'questionnaire';
  try {
    const saved = window.localStorage.getItem(ACTIVE_SECTION_STORAGE_KEY);
    if (saved === 'cabinet' && isHistoryUnlocked) {
      return 'cabinet';
    }
  } catch {
    // ignore
  }
  return 'questionnaire';
}

export function saveActiveSectionSync(section: 'questionnaire' | 'cabinet'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_SECTION_STORAGE_KEY, section);
  } catch {
    // ignore
  }
}

export interface TopBarLogoActionInput {
  hasCompletedActiveQuestionnaire: boolean;
  isFillingNewQuestionnaire: boolean;
  isAdminRestoreMode: boolean;
}

export interface TopBarLogoActionResult {
  targetSection: 'questionnaire';
  shouldResetToCompletedScreen: boolean;
  shouldClearDraft: boolean;
}

export function resolveTopBarLogoAction(
  input: TopBarLogoActionInput
): TopBarLogoActionResult {
  const shouldResetToCompletedScreen = Boolean(input.hasCompletedActiveQuestionnaire);
  return {
    targetSection: 'questionnaire',
    shouldResetToCompletedScreen,
    shouldClearDraft: shouldResetToCompletedScreen,
  };
}

export interface PostSubmitActionInput {
  skipRevealAndGoToCabinet: boolean;
  isManualAdminEntry: boolean;
}

export interface PostSubmitActionResult {
  targetSection: 'questionnaire' | 'cabinet';
  shouldOpenRevealModal: boolean;
  shouldMarkDeviceAsCompleted: boolean;
  shouldUnlockPredictionBookByPin: boolean;
  shouldResetWizardToEmpty: boolean;
}

export function resolvePostSubmitQuestionnaireAction(
  input: PostSubmitActionInput
): PostSubmitActionResult {
  const isAdminDirectSave = Boolean(input.skipRevealAndGoToCabinet);
  const isManualAdmin = Boolean(input.isManualAdminEntry || isAdminDirectSave);

  if (isAdminDirectSave) {
    return {
      targetSection: 'questionnaire',
      shouldOpenRevealModal: false,
      shouldMarkDeviceAsCompleted: false,
      shouldUnlockPredictionBookByPin: true,
      shouldResetWizardToEmpty: true,
    };
  }

  return {
    targetSection: 'questionnaire',
    shouldOpenRevealModal: true,
    shouldMarkDeviceAsCompleted: !isManualAdmin,
    shouldUnlockPredictionBookByPin: isManualAdmin,
    shouldResetWizardToEmpty: true,
  };
}

