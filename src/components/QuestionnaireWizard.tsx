import React, { useState, useEffect, useRef } from 'react';
import {
  RELATION_OPTIONS,
  EYE_COLOR_OPTIONS,
  HAIR_COLOR_OPTIONS,
  NOSE_SHAPE_OPTIONS,
  RESEMBLANCE_OPTIONS,
  GAIT_OPTIONS,
  CHARACTER_OPTIONS,
  APPETITE_OPTIONS,
  HUMOR_OPTIONS,
  SLEEP_OPTIONS,
  FIRST_WORD_OPTIONS,
  CUTE_TRAITS_OPTIONS,
  MAMA_THREE_TRAITS,
  PAPA_THREE_TRAITS,
  POETIC_WISH_PRESETS,
  validateQuestionnaireInput,
  validateQuestionStepAnswer,
  formatVignetteSignature,
  getRelationParticipantSlots,
  getIntroNameValidationError,
  getRelationHighlightTheme,
  getQuestionOptionHighlightTone,
  formatAnsweringTurnLabel,
  splitTextWithParensToSecondLine,
  resolveParticipantNames,
  combinePairAnswer,
  combinePairBabyNames,
  detectBabyNameGender,
  pickRandomParentFaceShape,
  parseCustomDateInputToIso,
  formatVignetteDateBadge,
  type BabyGender,
  type QuestionnaireInput,
  type QuestionOptionHighlightTone,
  type WishCornerPosition,
} from '../utils/revealLogic';
import { BabyAvatarBuilder, ParentTraitSticker } from './BabyAvatarBuilder';
import { PhotoWishStudio } from './PhotoWishStudio';
import { PastelEmojiText, PastelEmojiIcon } from './PastelEmoji';
import { soundEngine } from '../utils/soundEngine';
import {
  clearQuestionnaireDraftSync,
  getTodayDateInputValue,
  loadQuestionnaireDraftSync,
  sanitizeDraftMediaForIdb,
  sanitizeQuestionnaireDraft,
  saveQuestionnaireDraftSync,
  type QuestionnaireDraftState,
  type WizardStage,
} from '../utils/questionnaireDraft';
import {
  clearQuestionnaireDraftMediaFromIdb,
  loadQuestionnaireDraftMediaFromIdb,
  saveQuestionnaireDraftMediaToIdb,
} from '../utils/storageService';
import {
  PenLine,
  Check,
  ChevronLeft,
  ChevronRight,
  Users,
  User,
  AlertCircle,
  Calendar,
  BookOpen,
  X,
} from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import {
  MICRO_SPRING,
  TACTILE_TAP_TRANSITION,
  getStepSlideVariants,
} from '../utils/motionEngine';

interface QuestionnaireWizardProps {
  onCompleteQuestionnaire: (
    primaryInput: QuestionnaireInput,
    secondInput?: QuestionnaireInput,
    options?: { skipRevealAndGoToCabinet?: boolean }
  ) => void;
  onRelationSelected?: () => void;
  isAdminUnlocked?: boolean;
  isAdminRestoreMode?: boolean;
  isFillingNewQuestionnaire?: boolean;
  onCancelAdminRestore?: () => void;
}

const SUGGESTED_GIRL_NAMES = ['Ева', 'София', 'Есения', 'Алиса', 'Милана', 'Полина'];
const SUGGESTED_BOY_NAMES = ['Матвей', 'Мирон', 'Лев', 'Марк', 'Артём', 'Тимофей'];

interface QuestionDefinition {
  index: number;
  questionId: string;
  title: string;
  options: string[];
  customOptionLetter: string;
  customPlaceholder: string;
  columnsClass?: string;
}

const QUESTION_DEFINITIONS: QuestionDefinition[] = [
  {
    index: 0,
    questionId: 'q1-resemblance',
    title: '1. На кого будет похож малыш внешне?',
    options: RESEMBLANCE_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 1,
    questionId: 'q2-eyes',
    title: '2. Чьи глаза унаследует?',
    options: EYE_COLOR_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 2,
    questionId: 'q3-hair',
    title: '3. Чьи волосы будут?',
    options: HAIR_COLOR_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 3,
    questionId: 'q4-nose',
    title: '4. Чей будет носик?',
    options: GAIT_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 4,
    questionId: 'q5-authority',
    title: '5. Кто будет главным авторитетом для малыша?',
    options: NOSE_SHAPE_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
    columnsClass: 'grid-cols-1 sm:grid-cols-3',
  },
  {
    index: 5,
    questionId: 'q6-offended',
    title: '6. На кого малыш будет больше обижаться?',
    options: SLEEP_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 6,
    questionId: 'q7-smile',
    title: '7. Чью улыбку унаследует?',
    options: HUMOR_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 7,
    questionId: 'q8-spoils',
    title: '8. Кто будет баловать малыша больше всех?',
    options: APPETITE_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 8,
    questionId: 'q9-temperament',
    title: '9. Каким будет малыш по темпераменту?',
    options: CHARACTER_OPTIONS,
    customOptionLetter: 'Г',
    customPlaceholder: 'Впишите свой вариант...',
  },
  {
    index: 9,
    questionId: 'q10-firstword',
    title: '10. Каким будет первое слово малыша?',
    options: FIRST_WORD_OPTIONS,
    customOptionLetter: 'З',
    customPlaceholder: 'Впишите свой вариант первого слова...',
    columnsClass: 'grid-cols-1 sm:grid-cols-2',
  },
];

// All questions initially start unselected so each participant chooses their own answer
function createDefaultQuestionAnswers(): string[] {
  return ['', '', '', '', '', '', '', '', '', ''];
}

interface QuestionWithCustomOptionProps {
  questionIndex: number;
  questionId: string;
  title: string;
  options: string[];
  value: string;
  onChange: (nextVal: string) => void;
  customOptionLetter?: string;
  customPlaceholder?: string;
  theme?: 'blue' | 'pink';
  columnsClass?: string;
  errorMessage?: string | null;
}

const OPTION_TONE_STYLES: Record<
  QuestionOptionHighlightTone,
  { inactive: string; active: string }
> = {
  'soft-pink': {
    inactive:
      'bg-[#FFF5F9]/95 text-[#542A3E] border-[#F6C8DC] hover:bg-[#FCE8F1]/95 hover:border-[#F09BB8]',
    active:
      'bg-[#FCE4EE]/96 text-[#4A1C32] border-[#E57B9F] ring-1 ring-[#F497B6]/45 shadow-[0_2px_8px_rgba(244,151,182,0.18)]',
  },
  'soft-blue': {
    inactive:
      'bg-[#F2F9FF]/95 text-[#234564] border-[#BCE0FD] hover:bg-[#E3F2FE]/95 hover:border-[#7CC6F2]',
    active:
      'bg-[#DCEFFE]/96 text-[#1A3857] border-[#5AC2EB] ring-1 ring-[#7CC6F2]/45 shadow-[0_2px_8px_rgba(124,198,242,0.18)]',
  },
  'soft-white': {
    inactive:
      'bg-white/96 text-[#3F3947] border-[#E4E1EA] hover:bg-[#FAF9FC] hover:border-[#CBC5D6]',
    active:
      'bg-[#F8F6FB] text-[#2F2A36] border-[#B4ACBF] ring-1 ring-[#D5CEE0]/55 shadow-[0_2px_8px_rgba(120,113,133,0.14)]',
  },
  'soft-yellow': {
    inactive:
      'bg-[#FFFDF0]/95 text-[#574518] border-[#F5E0A3] hover:bg-[#FFF9DC]/95 hover:border-[#ECC965]',
    active:
      'bg-[#FEF3C7]/96 text-[#4A3810] border-[#DFB54B] ring-1 ring-[#F5D06F]/50 shadow-[0_2px_8px_rgba(236,201,101,0.2)]',
  },
  'soft-green': {
    inactive:
      'bg-[#F2FBF6]/95 text-[#1F4B35] border-[#B9E6CD] hover:bg-[#E4F7ED]/95 hover:border-[#8AD2AB]',
    active:
      'bg-[#DCF4E7]/96 text-[#163D29] border-[#78C79C] ring-1 ring-[#8EDBAF]/45 shadow-[0_2px_8px_rgba(82,179,127,0.16)]',
  },
  'soft-purple': {
    inactive:
      'bg-[#F7F3FF]/95 text-[#3F2A56] border-[#D8C6F7] hover:bg-[#EFE7FF]/95 hover:border-[#C2A6EE]',
    active:
      'bg-[#EDE3FF]/96 text-[#321F47] border-[#B393E5] ring-1 ring-[#C5AAF2]/45 shadow-[0_2px_8px_rgba(159,120,222,0.16)]',
  },
  'soft-brown': {
    inactive:
      'bg-[#FAF4EE]/95 text-[#4E3829] border-[#E3CEBA] hover:bg-[#F4EAE0]/95 hover:border-[#D2B193]',
    active:
      'bg-[#F2E3D2]/96 text-[#3E2A1C] border-[#C9A27E] ring-1 ring-[#D9B89A]/45 shadow-[0_2px_8px_rgba(181,137,99,0.16)]',
  },
  'soft-black': {
    inactive:
      'bg-[#F4F5F8]/95 text-[#3D404A] border-[#D7DAE3] hover:bg-[#ECEEF3]/95 hover:border-[#BCC1CE]',
    active:
      'bg-[#EAECEF]/96 text-[#2C2F38] border-[#AAB1BF] ring-1 ring-[#C9CED9]/50 shadow-[0_2px_8px_rgba(110,118,136,0.14)]',
  },
};

const QuestionWithCustomOption: React.FC<QuestionWithCustomOptionProps> = ({
  questionIndex,
  questionId,
  title,
  options,
  value,
  onChange,
  customOptionLetter = 'Г',
  customPlaceholder = 'Впишите свой вариант...',
  columnsClass = 'grid-cols-1',
  errorMessage,
}) => {
  const customPrefix = `${customOptionLetter}) `;
  const isPresetSelected = options.includes(value);
  const isCustomActive = !isPresetSelected && value.startsWith(`${customOptionLetter})`);
  const initialBody = isCustomActive
    ? value.slice(`${customOptionLetter})`.length).trim()
    : '';
  const [customText, setCustomText] = useState(
    initialBody.toLowerCase() === 'свой вариант' ? '' : initialBody
  );
  const customInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isCustomActive) {
      const nextBody = initialBody.toLowerCase() === 'свой вариант' ? '' : initialBody;
      setCustomText((prev) => (prev === nextBody ? prev : nextBody));
    } else if (!value) {
      setCustomText('');
    }
  }, [isCustomActive, initialBody, value]);

  const customTone = getQuestionOptionHighlightTone(questionIndex, customOptionLetter);
  const customStyle = OPTION_TONE_STYLES[customTone];

  return (
    <div data-testid={`question-block-${questionId}`} className="space-y-2">
      <span className="block text-sm sm:text-base font-extrabold text-[#4A4453]">{title}</span>
      <div className={`grid ${columnsClass} gap-2`}>
        {options.map((opt, idx) => {
          const active = value === opt;
          const letterMatch = opt.trim().match(/^([А-ЯЁA-Z])/i);
          const optionLetter = letterMatch ? letterMatch[1].toUpperCase() : undefined;
          const tone = getQuestionOptionHighlightTone(questionIndex, opt);
          const stylePair = OPTION_TONE_STYLES[tone];
          return (
            <m.button
              key={opt}
              type="button"
              data-highlight-tone={tone}
              data-option-letter={optionLetter}
              data-selected={active ? 'true' : 'false'}
              whileTap={{ scale: 0.985 }}
              transition={TACTILE_TAP_TRANSITION}
              onClick={() => {
                soundEngine.playTraitSelectPop(idx);
                onChange(opt);
              }}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 min-h-[44px] rounded-xl border-[1.5px] border-dashed text-left text-xs sm:text-sm font-extrabold focus:outline-none transition-[background-color,border-color,color,box-shadow] duration-100 cursor-pointer ${
                active ? stylePair.active : stylePair.inactive
              }`}
            >
              <span className="flex-1 leading-snug">
                <PastelEmojiText text={opt} />
              </span>
            </m.button>
          );
        })}

        {/* Option Г) (in Questions 1–9) or З) (in Question 10): Custom write-in input highlighted in soft pastel yellow */}
        <div
          data-testid={`custom-option-card-${questionId}`}
          data-option-letter={customOptionLetter}
          data-highlight-tone={customTone}
          className={`col-span-full flex flex-col sm:flex-row sm:items-center gap-1.5 p-2.5 rounded-xl border-[1.5px] border-dashed transition-[background-color,border-color,color,box-shadow] duration-100 ${
            isCustomActive ? customStyle.active : customStyle.inactive
          }`}
        >
          <button
            type="button"
            data-testid={`custom-option-btn-${questionId}`}
            onClick={() => {
              soundEngine.playTraitSelectPop(3);
              const nextVal = customText.trim()
                ? `${customPrefix}${customText.trim()}`
                : customPrefix;
              onChange(nextVal);
              window.setTimeout(() => {
                customInputRef.current?.focus();
              }, 20);
            }}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold shrink-0 cursor-pointer text-left text-[#574518]"
          >
            <PenLine className="w-3.5 h-3.5 shrink-0 text-[#B8860B]" />
            <span>{customOptionLetter}) Свой вариант:</span>
          </button>

          <input
            ref={customInputRef}
            type="text"
            data-testid={`custom-option-input-${questionId}`}
            value={customText}
            onFocus={() => {
              if (!isCustomActive) {
                const nextVal = customText.trim()
                  ? `${customPrefix}${customText.trim()}`
                  : customPrefix;
                onChange(nextVal);
              }
            }}
            onChange={(e) => {
              const raw = e.target.value;
              setCustomText(raw);
              onChange(
                raw.trim()
                  ? `${customPrefix}${raw.trim()}`
                  : customPrefix
              );
            }}
            placeholder={customPlaceholder}
            maxLength={90}
            className={`w-full px-2.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg border border-dashed focus:outline-none transition-colors ${
              isCustomActive
                ? 'bg-white text-[#3F3947] border-[#D9A738] placeholder:text-[#8A7545]/75'
                : 'bg-white/90 text-[#4A4453] border-[#EED799] placeholder:text-[#8A7545]/70'
            }`}
          />
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          data-testid="custom-option-error"
          className="flex items-center gap-2 text-xs font-extrabold text-[#C86D8E] bg-[#FFF0F6] px-3 py-2 rounded-xl border border-dashed border-[#F497B6]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-[#D46A8E]" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};

export const QuestionnaireWizard: React.FC<QuestionnaireWizardProps> = ({
  onCompleteQuestionnaire,
  onRelationSelected,
  isAdminUnlocked = false,
  isAdminRestoreMode = false,
  isFillingNewQuestionnaire = false,
  onCancelAdminRestore,
}) => {
  // Synchronously load saved mid-questionnaire progress so a reload lands on the exact step without flicker
  const initialDraftRef = useRef<QuestionnaireDraftState | null>(
    isAdminRestoreMode ? null : loadQuestionnaireDraftSync()
  );
  const initialDraft = initialDraftRef.current;

  // Step 1: Intro fields (1. Кем вы приходитесь малышу -> 2. Ваше имя)
  const [relation, setRelation] = useState(() => initialDraft?.relation ?? RELATION_OPTIONS[0]);
  const [hasClickedRelation, setHasClickedRelation] = useState(
    () => initialDraft?.hasClickedRelation ?? false
  );
  const [parentName, setParentName] = useState(() => initialDraft?.parentName ?? '');
  const [secondParentName, setSecondParentName] = useState(
    () => initialDraft?.secondParentName ?? ''
  );
  const [adminCustomDateInput, setAdminCustomDateInput] = useState<string>(() => {
    if (initialDraft?.adminCustomDateInput) {
      return initialDraft.adminCustomDateInput;
    }
    return getTodayDateInputValue();
  });

  // Step-by-step wizard navigation state
  const [wizardStage, setWizardStage] = useState<WizardStage>(
    () => initialDraft?.wizardStage ?? 'intro'
  );
  const [activeParticipantIdx, setActiveParticipantIdx] = useState<0 | 1>(
    () => initialDraft?.activeParticipantIdx ?? 0
  );
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState<number>(
    () => initialDraft?.currentQuestionIdx ?? 0
  );
  const [portraitParticipantIdx, setPortraitParticipantIdx] = useState<0 | 1>(
    () => initialDraft?.portraitParticipantIdx ?? 0
  );
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const hasWizardMountedRef = useRef<boolean>(false);

  useEffect(() => {
    hasWizardMountedRef.current = true;
  }, []);

  // Per-participant answers for Gender, Baby Name, and Questions 1–10
  const [genderByParticipant, setGenderByParticipant] = useState<[BabyGender, BabyGender]>(
    () => initialDraft?.genderByParticipant ?? ['girl', 'girl']
  );
  const [hasSelectedGenderByParticipant, setHasSelectedGenderByParticipant] = useState<
    [boolean, boolean]
  >(() => initialDraft?.hasSelectedGenderByParticipant ?? [false, false]);
  const [babyNameByParticipant, setBabyNameByParticipant] = useState<[string, string]>(
    () => initialDraft?.babyNameByParticipant ?? ['', '']
  );
  const [randomFaceByParticipant] = useState<['mama' | 'papa', 'mama' | 'papa']>(() => [
    pickRandomParentFaceShape(),
    pickRandomParentFaceShape(),
  ]);
  const [randomBrowByParticipant] = useState<['mama' | 'papa', 'mama' | 'papa']>(() =>
    Math.random() < 0.5 ? ['mama', 'papa'] : ['papa', 'mama']
  );
  const [randomEyelashByParticipant] = useState<['mama' | 'papa', 'mama' | 'papa']>(() =>
    Math.random() < 0.5 ? ['mama', 'papa'] : ['papa', 'mama']
  );
  const [randomBeautyMarkByParticipant] = useState<
    ['mama_chin' | 'papa_cheek', 'mama_chin' | 'papa_cheek']
  >(() =>
    Math.random() < 0.5 ? ['mama_chin', 'papa_cheek'] : ['papa_cheek', 'mama_chin']
  );
  const [answersByParticipant, setAnswersByParticipant] = useState<[string[], string[]]>(
    () =>
      initialDraft?.answersByParticipant ?? [
        createDefaultQuestionAnswers(),
        createDefaultQuestionAnswers(),
      ]
  );

  const [cuteTraits] = useState<string[]>([
    CUTE_TRAITS_OPTIONS[0],
    CUTE_TRAITS_OPTIONS[1],
    CUTE_TRAITS_OPTIONS[3],
    CUTE_TRAITS_OPTIONS[4],
  ]);
  const [selectedWishPresetId, setSelectedWishPresetId] = useState<string>(
    () => initialDraft?.selectedWishPresetId ?? ''
  );
  const [familyWish, setFamilyWish] = useState(() => initialDraft?.familyWish ?? '');
  const [guestPhotoDataUrl, setGuestPhotoDataUrl] = useState<string | undefined>(
    () => initialDraft?.guestPhotoDataUrl
  );
  const [livePhotoDataUrl, setLivePhotoDataUrl] = useState<string | undefined>(undefined);
  const [isVignetteRecordingActive, setIsVignetteRecordingActive] = useState<boolean>(false);
  const isVignetteFinalizingRef = useRef<boolean>(false);
  const pendingSubmitOptionRef = useRef<{ skipRevealAndGoToCabinet: boolean } | null>(null);
  const [wishCorner, setWishCorner] = useState<WishCornerPosition>(() =>
    isAdminRestoreMode ? 'full-vignette' : initialDraft?.wishCorner ?? 'bottom-right'
  );
  const [errors, setErrors] = useState<Partial<Record<keyof QuestionnaireInput, string>>>({});
  const [questionStepError, setQuestionStepError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const hasSubmittedSuccessfullyRef = useRef<boolean>(false);
  const hasUserModifiedMediaRef = useRef<boolean>(false);
  const persistedLiveVideoDataUrlRef = useRef<string | undefined>(undefined);
  const latestDraftSnapshotRef = useRef<QuestionnaireDraftState | null>(null);
  const submitCooldownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isAdminRestoreMode) {
      setWishCorner('full-vignette');
    }
  }, [isAdminRestoreMode]);

  // Hydrate persisted heavy media (recorded 5s video & cover photo) from IndexedDB on mount
  useEffect(() => {
    if (isAdminRestoreMode) return;
    let cancelled = false;
    void loadQuestionnaireDraftMediaFromIdb().then((media) => {
      if (cancelled || !media || hasUserModifiedMediaRef.current || hasSubmittedSuccessfullyRef.current) {
        return;
      }
      if (media.livePhotoDataUrl && !media.livePhotoDataUrl.startsWith('blob:')) {
        persistedLiveVideoDataUrlRef.current = media.livePhotoDataUrl;
        setLivePhotoDataUrl((prev) => prev || media.livePhotoDataUrl);
      }
      if (media.guestPhotoDataUrl && !media.guestPhotoDataUrl.startsWith('blob:')) {
        setGuestPhotoDataUrl((prev) => prev || media.guestPhotoDataUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isAdminRestoreMode]);

  // Continuously persist questionnaire progress synchronously and flush on pagehide/beforeunload/visibilitychange
  useEffect(() => {
    if (isAdminRestoreMode || hasSubmittedSuccessfullyRef.current) return;
    const sanitized = sanitizeQuestionnaireDraft({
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
      selectedWishPresetId,
      familyWish,
      wishCorner,
      adminCustomDateInput,
      guestPhotoDataUrl,
      isFillingNewQuestionnaire,
      updatedAtIso: new Date().toISOString(),
    });
    latestDraftSnapshotRef.current = sanitized;
    if (sanitized) {
      saveQuestionnaireDraftSync(sanitized);
    }
  }, [
    isAdminRestoreMode,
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
    selectedWishPresetId,
    familyWish,
    wishCorner,
    adminCustomDateInput,
    guestPhotoDataUrl,
    isFillingNewQuestionnaire,
  ]);

  useEffect(() => {
    if (isAdminRestoreMode || typeof window === 'undefined') return;
    const flushDraftNow = () => {
      if (hasSubmittedSuccessfullyRef.current) return;
      if (latestDraftSnapshotRef.current) {
        saveQuestionnaireDraftSync(latestDraftSnapshotRef.current);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushDraftNow();
      }
    };
    window.addEventListener('pagehide', flushDraftNow);
    window.addEventListener('beforeunload', flushDraftNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushDraftNow);
      window.removeEventListener('beforeunload', flushDraftNow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAdminRestoreMode]);

  useEffect(() => {
    return () => {
      if (submitCooldownTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(submitCooldownTimerRef.current);
        submitCooldownTimerRef.current = null;
      }
    };
  }, []);

  const relationSlots = getRelationParticipantSlots(relation);
  const isPairMode = relationSlots.length >= 2;
  const participants = resolveParticipantNames(parentName, relation, secondParentName);

  const activeSlot = relationSlots[activeParticipantIdx] || relationSlots[0];
  const isDualSingleRole = !isPairMode && getRelationHighlightTheme(relation) === 'blue-red';
  const activeParticipantTheme: 'blue' | 'pink' = activeSlot.colorTheme;
  const currentParticipantRawName =
    activeParticipantIdx === 0 ? parentName.trim() : secondParentName.trim();
  const activeAnsweringLabel = formatAnsweringTurnLabel(
    activeSlot.roleLabel,
    currentParticipantRawName || participants[activeParticipantIdx] || ''
  );

  // Effective combined values for final record, portrait preview, and vignette
  const effectiveParentName = isPairMode
    ? secondParentName.trim()
      ? `${parentName.trim()} и ${secondParentName.trim()}`
      : parentName.trim()
    : parentName.trim();

  const isCurrentGenderSelected = hasSelectedGenderByParticipant[activeParticipantIdx];
  const currentGender = genderByParticipant[activeParticipantIdx];
  const currentBabyName = babyNameByParticipant[activeParticipantIdx];

  const effectiveGender: BabyGender = genderByParticipant[0];
  const splitGenders: [BabyGender, BabyGender] | undefined =
    isPairMode && genderByParticipant[0] !== genderByParticipant[1]
      ? [genderByParticipant[0], genderByParticipant[1]]
      : undefined;
  const effectiveBabyName = isPairMode
    ? combinePairBabyNames(babyNameByParticipant[0], babyNameByParticipant[1])
    : babyNameByParticipant[0].trim();

  const getCombinedQuestionAnswer = (qIdx: number): string => {
    const a1 = answersByParticipant[0][qIdx] || '';
    if (!isPairMode) return a1;
    const a2 = answersByParticipant[1][qIdx] || a1;
    const label1 = participants[0] || relationSlots[0].roleLabel;
    const label2 = participants[1] || relationSlots[1].roleLabel;
    return combinePairAnswer(label1, a1, label2, a2);
  };

  const resemblance = getCombinedQuestionAnswer(0);
  const eyeColor = getCombinedQuestionAnswer(1);
  const hairColor = getCombinedQuestionAnswer(2);
  const gait = getCombinedQuestionAnswer(3);
  const noseShape = getCombinedQuestionAnswer(4);
  const sleepHabit = getCombinedQuestionAnswer(5);
  const humor = getCombinedQuestionAnswer(6);
  const appetite = getCombinedQuestionAnswer(7);
  const character = getCombinedQuestionAnswer(8);
  const firstWord = getCombinedQuestionAnswer(9);

  const setCurrentParticipantGender = (nextGender: BabyGender) => {
    setHasSelectedGenderByParticipant((prev) => {
      const next: [boolean, boolean] = [...prev] as [boolean, boolean];
      next[activeParticipantIdx] = true;
      if (activeParticipantIdx === 0 && !isPairMode) {
        next[1] = true;
      }
      return next;
    });
    setGenderByParticipant((prev) => {
      const next: [BabyGender, BabyGender] = [...prev] as [BabyGender, BabyGender];
      next[activeParticipantIdx] = nextGender;
      if (activeParticipantIdx === 0 && !isPairMode) {
        next[1] = nextGender;
      }
      return next;
    });
  };

  const setCurrentParticipantBabyName = (nextName: string) => {
    setBabyNameByParticipant((prev) => {
      const next: [string, string] = [...prev] as [string, string];
      next[activeParticipantIdx] = nextName;
      return next;
    });
  };

  const setCurrentParticipantQuestionAnswer = (qIdx: number, nextVal: string) => {
    setQuestionStepError(null);
    setAnswersByParticipant((prev) => {
      const next: [string[], string[]] = [[...prev[0]], [...prev[1]]];
      next[activeParticipantIdx][qIdx] = nextVal;
      return next;
    });
  };

  const scrollToTopOfWizard = (forceScroll = false) => {
    const el = document.getElementById('questionnaire-section');
    if (!el) return;
    const rect = el.getBoundingClientRect();
    // Only reposition when switching major stages or if the card header is scrolled off-screen,
    // using instant scroll so browser smooth-scroll never fights GPU step animations
    if (forceScroll || rect.top < -90 || rect.top > window.innerHeight * 0.55) {
      window.scrollTo({
        top: Math.max(0, window.scrollY + rect.top - 12),
        behavior: 'auto',
      });
    }
  };

  // Confirm Step 1 (Intro: Кем вы приходитесь малышу + Ваше имя)
  const handleConfirmIntro = () => {
    const firstTrimmed = parentName.trim();
    const secondTrimmed = secondParentName.trim();

    if (isPairMode && firstTrimmed && !secondTrimmed) {
      // Check if user wrote both names in the first input separated by "и" or ","
      const splitParts = firstTrimmed
        .split(/\s+(?:и|and|&|\+|\/)\s+|\s*[,&+/]\s*/iu)
        .map((p) => p.trim())
        .filter(Boolean);
      if (splitParts.length >= 2) {
        setParentName(splitParts[0]);
        setSecondParentName(splitParts[1]);
      } else {
        const pairErr = getIntroNameValidationError(relation, firstTrimmed, '');
        setErrors((prev) => ({
          ...prev,
          parentName: pairErr || `Пожалуйста, напишите ${relationSlots[1].placeholder.toLowerCase()}`,
        }));
        return;
      }
    } else {
      const introNameError = getIntroNameValidationError(relation, firstTrimmed, secondTrimmed);
      if (introNameError) {
        setErrors((prev) => ({
          ...prev,
          parentName: introNameError,
        }));
        return;
      }
    }

    soundEngine.playConfirmStepChime(0);
    soundEngine.activateBackgroundMusicAfterRelation();
    if (onRelationSelected) {
      onRelationSelected();
    }
    setErrors({});
    setStepDirection(1);
    setActiveParticipantIdx(0);
    setWizardStage('gender_name');
    scrollToTopOfWizard();
  };

  // Confirm Step 2 (Gender & Baby Name for current participant)
  const handleConfirmGenderAndBabyName = () => {
    const trimmedName = currentBabyName.trim();
    const detectedFromName = detectBabyNameGender(trimmedName);
    const hasGender = isCurrentGenderSelected || Boolean(detectedFromName);

    if (!hasGender && !trimmedName) {
      setErrors((prev) => ({
        ...prev,
        babyName: 'Пожалуйста, выберите пол и напишите вариант имени малыша',
      }));
      return;
    }

    if (!hasGender) {
      setErrors((prev) => ({
        ...prev,
        babyName: 'Пожалуйста, выберите пол малыша',
      }));
      return;
    }

    if (!trimmedName) {
      setErrors((prev) => ({
        ...prev,
        babyName: 'Пожалуйста, напишите вариант имени малыша',
      }));
      return;
    }

    if (!isCurrentGenderSelected && detectedFromName) {
      setCurrentParticipantGender(detectedFromName);
    }

    soundEngine.playConfirmStepChime(1);
    setErrors({});
    setStepDirection(1);

    if (isPairMode && activeParticipantIdx === 0) {
      setActiveParticipantIdx(1);
      scrollToTopOfWizard();
      return;
    }

    setActiveParticipantIdx(0);
    setCurrentQuestionIdx(0);
    setWizardStage('question');
    scrollToTopOfWizard();
  };

  // Confirm Current Question (1..10) for current participant (requires non-empty text if Г or З is chosen)
  const handleConfirmQuestionStep = () => {
    const qDef = QUESTION_DEFINITIONS[currentQuestionIdx];
    if (qDef) {
      const currentAns = answersByParticipant[activeParticipantIdx][currentQuestionIdx] || '';
      const check = validateQuestionStepAnswer(
        currentAns,
        qDef.options,
        qDef.customOptionLetter
      );
      if (!check.valid) {
        setQuestionStepError(check.error || 'Пожалуйста, впишите свой вариант ответа!');
        return;
      }
    }

    setQuestionStepError(null);
    setStepDirection(1);
    soundEngine.playConfirmStepChime(currentQuestionIdx + 2);

    if (isPairMode && activeParticipantIdx === 0) {
      setActiveParticipantIdx(1);
      return;
    }

    if (currentQuestionIdx < QUESTION_DEFINITIONS.length - 1) {
      setActiveParticipantIdx(0);
      setCurrentQuestionIdx((prev) => prev + 1);
      return;
    }

    setActiveParticipantIdx(0);
    setPortraitParticipantIdx(0);
    setWizardStage('final');
    scrollToTopOfWizard();
  };

  // Back navigation across steps and participant turns
  const handleBackStep = () => {
    setQuestionStepError(null);
    setStepDirection(-1);
    soundEngine.playTraitSelectPop(0);
    if (wizardStage === 'gender_name') {
      if (isPairMode && activeParticipantIdx === 1) {
        setActiveParticipantIdx(0);
      } else {
        setWizardStage('intro');
      }
      scrollToTopOfWizard();
      return;
    }

    if (wizardStage === 'question') {
      if (isPairMode && activeParticipantIdx === 1) {
        setActiveParticipantIdx(0);
      } else if (currentQuestionIdx > 0) {
        setCurrentQuestionIdx((prev) => prev - 1);
        setActiveParticipantIdx(isPairMode ? 1 : 0);
      } else {
        setWizardStage('gender_name');
        setActiveParticipantIdx(isPairMode ? 1 : 0);
        scrollToTopOfWizard();
      }
      return;
    }

    if (wizardStage === 'final') {
      setWizardStage('question');
      setCurrentQuestionIdx(QUESTION_DEFINITIONS.length - 1);
      setActiveParticipantIdx(isPairMode ? 1 : 0);
      scrollToTopOfWizard();
    }
  };

  const handleSelectPoeticWish = (preset: (typeof POETIC_WISH_PRESETS)[number], idx: number) => {
    soundEngine.playTraitSelectPop(idx + 2);
    if (selectedWishPresetId === preset.id && familyWish === preset.text) {
      setSelectedWishPresetId('');
      setFamilyWish('');
      return;
    }
    setSelectedWishPresetId(preset.id);
    setFamilyWish(preset.text);
  };

  const showAdminTools = Boolean(isAdminUnlocked || isAdminRestoreMode);
  const resolvedCustomCreatedAtIso = showAdminTools
    ? parseCustomDateInputToIso(adminCustomDateInput)
    : undefined;
  const isManualAdminEntry = Boolean(
    showAdminTools && (isAdminRestoreMode || resolvedCustomCreatedAtIso)
  );

  const submitQuestionnaireWithOption = (skipRevealAndGoToCabinet = false) => {
    if (isSubmittingRef.current) {
      return;
    }

    const effectiveWish = familyWish.trim() || POETIC_WISH_PRESETS[0].text;
    const payload: QuestionnaireInput = {
      parentName: effectiveParentName,
      relation,
      vignetteRelation: relation,
      vignetteParentName: effectiveParentName,
      vignetteSplitGenders: splitGenders,
      gender: effectiveGender,
      babyName: effectiveBabyName,
      resemblance,
      eyeColor,
      hairColor,
      gait,
      noseShape,
      sleepHabit,
      humor,
      appetite,
      character,
      firstWord,
      cuteTraits,
      familyWish: effectiveWish,
      guestPhotoDataUrl,
      voiceWishDataUrl: livePhotoDataUrl,
      wishCorner,
      customCreatedAtIso: resolvedCustomCreatedAtIso,
      isManualAdminEntry,
    };

    const result = validateQuestionnaireInput(payload);
    const hasCompletedLiveVideo = Boolean(
      guestPhotoDataUrl &&
        !guestPhotoDataUrl.trim().startsWith('data:image/svg+xml') &&
        livePhotoDataUrl &&
        livePhotoDataUrl.trim().length > 0
    );

    if (!result.valid || isVignetteRecordingActive || !hasCompletedLiveVideo) {
      if (isVignetteRecordingActive && isVignetteFinalizingRef.current) {
        pendingSubmitOptionRef.current = { skipRevealAndGoToCabinet };
        setIsSubmitting(true);
        return;
      }
      const nextErrors = { ...result.errors };
      if (isVignetteRecordingActive) {
        nextErrors.guestPhotoDataUrl =
          'Пожалуйста, дождитесь завершения 5-секундной записи видео-виньетки «Ваш Live»!';
      } else if (!hasCompletedLiveVideo) {
        nextErrors.guestPhotoDataUrl = showAdminTools
          ? 'Пожалуйста, загрузите видео-виньетку из галереи или запишите 5-секундное видео «Ваш Live»!'
          : 'Пожалуйста, запишите 5-секундную видео-виньетку «Ваш Live» в конце анкеты — это обязательный шаг, после которого можно узнать пол!';
      }
      setErrors(nextErrors);
      if (nextErrors.parentName) {
        setWizardStage('intro');
      } else if (nextErrors.babyName) {
        setWizardStage('gender_name');
      } else if (nextErrors.guestPhotoDataUrl) {
        document
          .querySelector('[data-testid="photo-wish-studio"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    pendingSubmitOptionRef.current = null;
    setErrors({});
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    if (submitCooldownTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(submitCooldownTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      submitCooldownTimerRef.current = window.setTimeout(() => {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        submitCooldownTimerRef.current = null;
      }, 1800);
    }

    if (isPairMode && relationSlots.length >= 2) {
      const firstParticipantName = participants[0] || parentName.trim();
      const secondParticipantName =
        participants[1] || secondParentName.trim() || parentName.trim();

      const firstPayload: QuestionnaireInput = {
        parentName: firstParticipantName,
        relation: relationSlots[0].roleLabel,
        vignetteRelation: relation,
        vignetteParentName: effectiveParentName,
        vignetteSplitGenders: splitGenders,
        gender: genderByParticipant[0],
        babyName: babyNameByParticipant[0].trim() || effectiveBabyName,
        resemblance: answersByParticipant[0][0],
        eyeColor: answersByParticipant[0][1],
        hairColor: answersByParticipant[0][2],
        gait: answersByParticipant[0][3],
        noseShape: answersByParticipant[0][4],
        sleepHabit: answersByParticipant[0][5],
        humor: answersByParticipant[0][6],
        appetite: answersByParticipant[0][7],
        character: answersByParticipant[0][8],
        firstWord: answersByParticipant[0][9],
        cuteTraits,
        familyWish: effectiveWish,
        guestPhotoDataUrl,
        voiceWishDataUrl: livePhotoDataUrl,
        wishCorner,
        customCreatedAtIso: resolvedCustomCreatedAtIso,
        isManualAdminEntry,
      };

      const secondPayload: QuestionnaireInput = {
        parentName: secondParticipantName,
        relation: relationSlots[1].roleLabel,
        vignetteRelation: relation,
        vignetteParentName: effectiveParentName,
        vignetteSplitGenders: splitGenders,
        gender: genderByParticipant[1],
        babyName:
          babyNameByParticipant[1].trim() ||
          babyNameByParticipant[0].trim() ||
          effectiveBabyName,
        resemblance: answersByParticipant[1][0],
        eyeColor: answersByParticipant[1][1],
        hairColor: answersByParticipant[1][2],
        gait: answersByParticipant[1][3],
        noseShape: answersByParticipant[1][4],
        sleepHabit: answersByParticipant[1][5],
        humor: answersByParticipant[1][6],
        appetite: answersByParticipant[1][7],
        character: answersByParticipant[1][8],
        firstWord: answersByParticipant[1][9],
        cuteTraits,
        familyWish: effectiveWish,
        guestPhotoDataUrl,
        voiceWishDataUrl: livePhotoDataUrl,
        wishCorner,
        customCreatedAtIso: resolvedCustomCreatedAtIso,
        isManualAdminEntry,
      };

      hasSubmittedSuccessfullyRef.current = true;
      latestDraftSnapshotRef.current = null;
      clearQuestionnaireDraftSync();
      void clearQuestionnaireDraftMediaFromIdb();

      onCompleteQuestionnaire(firstPayload, secondPayload, {
        skipRevealAndGoToCabinet,
      });
      return;
    }

    hasSubmittedSuccessfullyRef.current = true;
    latestDraftSnapshotRef.current = null;
    clearQuestionnaireDraftSync();
    void clearQuestionnaireDraftMediaFromIdb();

    onCompleteQuestionnaire(payload, undefined, {
      skipRevealAndGoToCabinet,
    });
  };

  const submitQuestionnaireLatestRef = useRef(submitQuestionnaireWithOption);
  submitQuestionnaireLatestRef.current = submitQuestionnaireWithOption;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (wizardStage !== 'final') {
      return;
    }
    submitQuestionnaireWithOption(false);
  };

  const activeBabyTitleRu = currentGender === 'boy' ? 'Малыш Друмов' : 'Малышка Друмова';
  const finalBabyTitleRu = splitGenders
    ? 'Малыш(ка) Друмов(а)'
    : effectiveGender === 'boy'
      ? 'Малыш Друмов'
      : 'Малышка Друмова';
  const activeQuestionDef = QUESTION_DEFINITIONS[currentQuestionIdx];

  const activePortraitIdx: 0 | 1 = isPairMode ? portraitParticipantIdx : 0;
  const activePortraitGender: BabyGender = genderByParticipant[activePortraitIdx];
  const activePortraitBabyName: string =
    babyNameByParticipant[activePortraitIdx]?.trim() || effectiveBabyName;
  const activePortraitAnswers: string[] =
    answersByParticipant[activePortraitIdx] || answersByParticipant[0];

  return (
    <section
      id="questionnaire-section"
      aria-labelledby="questionnaire-heading"
      className="max-w-[760px] mx-auto px-2.5 sm:px-4 py-2.5 sm:py-3.5 space-y-3.5"
    >
      {showAdminTools && (
        <div
          data-testid="admin-restore-questionnaire-toolbar"
          className="cloud-card-blue p-1"
        >
          <div className="cloud-stitch-blue p-3 sm:p-3.5 bg-gradient-to-r from-[#EBF7FF] via-white to-[#FFF0F6] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#1E6091]">
                <Calendar className="w-4 h-4 text-[#D84378] shrink-0" />
                <span>Режим администратора: добавление / восстановление анкеты</span>
              </div>
              <p className="text-[11px] text-[#5A5365] font-medium">
                Выберите дату анкеты (отобразится на виньетке и в Книге предсказаний: <strong>{formatVignetteDateBadge(resolvedCustomCreatedAtIso)}</strong>) и на финальном шаге загрузите видео-виньетку из галереи.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor="admin-questionnaire-date-input"
                className="text-xs font-extrabold text-[#4A4453] whitespace-nowrap"
              >
                Дата анкеты:
              </label>
              <input
                id="admin-questionnaire-date-input"
                data-testid="admin-questionnaire-date-input"
                type="date"
                value={adminCustomDateInput}
                onChange={(e) => setAdminCustomDateInput(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-extrabold text-[#1E6091] bg-white border-[1.5px] border-dashed border-[#7CC6F2] rounded-xl focus:outline-none focus:border-[#2E86DE]"
              />
              {isAdminRestoreMode && onCancelAdminRestore && (
                <button
                  type="button"
                  data-testid="admin-cancel-restore-btn"
                  onClick={onCancelAdminRestore}
                  title="Вернуться в Книгу предсказаний"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-[#AD3967] bg-[#FFF0F6] border border-dashed border-[#F497B6] hover:bg-[#FFE4F1] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>В книгу</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="relative space-y-3.5">
        <AnimatePresence mode="popLayout" initial={false}>
        {/* STAGE 1: INTRO — Single Blue-Pink Plaque + 1. Кем вы приходитесь малышу -> 2. Ваше имя -> Подтвердить */}
        {wizardStage === 'intro' && (
          <m.div
            key="wizard-stage-intro"
            variants={getStepSlideVariants(stepDirection)}
            initial={hasWizardMountedRef.current ? 'initial' : false}
            animate="animate"
            exit="exit"
            style={{ willChange: 'transform, opacity' }}
            className="space-y-3"
          >
            {/* Symmetrical Soft Pastel Blue-and-Pink ("сине-розовая") Stitched Keepsake Banner */}
            <div
              data-testid="intro-welcome-compact-notice"
              className="w-full"
            >
              <div
                data-testid="intro-message-1"
                data-plaque-theme="blue-pink"
                className="cloud-card-blue p-1"
              >
                <div className="relative overflow-hidden rounded-[17px] border-[1.5px] border-dashed border-[#A8D8F8] bg-gradient-to-r from-[#EBF7FF]/95 via-white to-[#FFF0F6]/95 px-3.5 sm:px-5 py-2.5 sm:py-3 flex flex-col items-center justify-center text-center gap-1.5">
                  {/* Symmetrical Centered Blue-Pink ("сине-розовая") Plaque (slightly reduced for delicate proportion) */}
                  <div
                    data-testid="intro-blue-pink-plaque"
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#DCEFFE] via-[#FFF9FC] to-[#FCE4EE] border border-dashed border-[#90CAF9] shadow-2xs"
                  >
                    <span className="text-xs sm:text-sm text-[#5CAEE6] leading-none" aria-hidden="true">
                      ★&#xFE0E;
                    </span>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.09em] text-[#4A4453] whitespace-nowrap">
                      Чутьё родных сердец
                    </span>
                    <span className="text-xs sm:text-sm text-[#EA7CA6] leading-none" aria-hidden="true">
                      ♛&#xFE0E;
                    </span>
                  </div>

                  {/* Symmetrical Centered Subtitle (slightly reduced for clean readability) */}
                  <p
                    data-testid="intro-heart-description"
                    className="font-display text-xs sm:text-sm font-bold text-[#4A4453] text-center leading-snug max-w-md mx-auto"
                  >
                    Прислушайтесь к сердцу и угадайте, кто скоро появится в семье Друмовых —{' '}
                    <span className="text-[#2E86DE] font-extrabold">сыночек</span> или{' '}
                    <span className="text-[#D84378] font-extrabold">доченька</span>!
                  </p>
                </div>
              </div>
            </div>

            <div className="cloud-card-blue p-1">
              <div className="cloud-stitch-blue p-3.5 sm:p-4 space-y-3.5 bg-white/95">
                {/* 1. Кем вы приходитесь малышу (сначала) — Symmetrical Grid */}
                <div data-testid="intro-step-2-relation">
                  <span className="block text-xs font-extrabold text-[#4A4453] mb-1.5">
                    Кем вы приходитесь малышу:
                  </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 items-center">
                  {RELATION_OPTIONS.map((rel, idx) => {
                    const isLastAuntBtn = idx === RELATION_OPTIONS.length - 1;
                    const relTheme = getRelationHighlightTheme(rel);
                    const isSelectedRel = hasClickedRelation && relation === rel;
                    const relColorClass = !isSelectedRel
                      ? 'bg-white text-[#4A4453] border-[#D4ECFC] hover:border-[#84CAFA]'
                      : relTheme === 'blue-red'
                        ? 'bg-gradient-to-r from-[#CBE6FA] via-[#FFF5F9] to-[#FAD2E1] text-[#2B2535] border-[#5CAEE6] ring-2 ring-[#F497B6]/55 shadow-[0_2px_12px_rgba(180,170,220,0.28)]'
                        : relTheme === 'red'
                          ? 'bg-[#FAD2E1] text-[#4A152B] border-[#E0578B] ring-2 ring-[#F497B6]/55 shadow-[0_2px_10px_rgba(244,151,182,0.26)]'
                          : 'bg-[#CBE6FA] text-[#123354] border-[#3B97E3] ring-2 ring-[#7CC6F2]/55 shadow-[0_2px_10px_rgba(124,198,242,0.26)]';
                    return (
                      <button
                        key={rel}
                        type="button"
                        data-testid={`relation-option-${idx}`}
                        data-relation-theme={relTheme}
                        data-selected={isSelectedRel ? 'true' : 'false'}
                        onClick={() => {
                          soundEngine.playTraitSelectPop(idx);
                          soundEngine.activateBackgroundMusicAfterRelation();
                          setRelation(rel);
                          setHasClickedRelation(true);
                          const nextSlots = getRelationParticipantSlots(rel);
                          if (nextSlots.length < 2) {
                            setSecondParentName('');
                          }
                          if (errors.parentName) {
                            setErrors((prev) => ({ ...prev, parentName: undefined }));
                          }
                          if (onRelationSelected) {
                            onRelationSelected();
                          }
                        }}
                        className={`border-[1.5px] border-dashed transition-[background-color,border-color,color,box-shadow,transform] duration-100 active:scale-[0.98] cursor-pointer inline-flex items-center justify-center text-center leading-tight rounded-xl font-bold ${
                          isLastAuntBtn
                            ? 'col-span-2 sm:col-span-1 justify-self-center w-[46%] max-w-[170px] sm:w-[88%] sm:max-w-[190px] min-h-[32px] px-2 py-1 text-[11px]'
                            : 'w-full min-h-[36px] px-2.5 py-1.5 text-[11px] sm:text-xs'
                        } ${relColorClass}`}
                      >
                        {rel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Ваше имя (отталкиваемся от того, что выбрали выше: 2 строчки — верхняя синяя, нижняя розовая; или 1 строчка по полу роли) */}
              <div
                data-testid="intro-step-1-parent-name"
                className="pt-2.5 border-t border-dashed border-[#D4ECFC] space-y-2"
              >
                <label
                  htmlFor="parent-name-input"
                  className="block text-xs font-extrabold text-[#4A4453]"
                >
                  Ваше имя *
                </label>

                <div className="space-y-2">
                  {/* Строчка 1 (Синяя для мужской роли / Розовая для женской одиночной роли) */}
                  <input
                    id="parent-name-input"
                    data-testid="first-parent-name-input"
                    data-slot-theme={relationSlots[0].colorTheme}
                    type="text"
                    value={parentName}
                    onChange={(e) => {
                      setParentName(e.target.value);
                      if (errors.parentName) {
                        setErrors((prev) => ({ ...prev, parentName: undefined }));
                      }
                    }}
                    placeholder={relationSlots[0].placeholder}
                    maxLength={60}
                    className={`w-full px-3 py-2 text-xs sm:text-sm border-[1.5px] border-dashed rounded-xl font-semibold placeholder:text-[#9E97A8] focus:outline-none transition-colors ${
                      isDualSingleRole
                        ? 'bg-gradient-to-r from-[#EBF7FF] via-[#FFF9FC] to-[#FFF0F6] border-[#7CC6F2] text-[#352B40] focus:border-[#E0578B]'
                        : relationSlots[0].colorTheme === 'blue'
                          ? 'bg-[#EBF7FF] border-[#7CC6F2] text-[#2B5B80] focus:border-[#3B97E3]'
                          : 'bg-[#FFF0F6] border-[#F497B6] text-[#6E3650] focus:border-[#E0578B]'
                    }`}
                  />

                  {/* Строчка 2 (Нижняя розовая строчка для парных категорий: Мама / Бабушка / Тетя / Подруга семьи) */}
                  {isPairMode && relationSlots[1] && (
                    <input
                      id="second-parent-name-input"
                      data-testid="second-parent-name-input"
                      data-slot-theme={relationSlots[1].colorTheme}
                      type="text"
                      value={secondParentName}
                      onChange={(e) => {
                        setSecondParentName(e.target.value);
                        if (errors.parentName) {
                          setErrors((prev) => ({ ...prev, parentName: undefined }));
                        }
                      }}
                      placeholder={relationSlots[1].placeholder}
                      maxLength={60}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FFF0F6] border-[1.5px] border-dashed border-[#F497B6] rounded-xl font-semibold text-[#6E3650] placeholder:text-[#9E97A8] focus:outline-none focus:border-[#E0578B] transition-colors"
                    />
                  )}
                </div>

                {errors.parentName && (
                  <p role="alert" className="mt-1 text-[11px] font-bold text-[#C86D8E]">
                    {errors.parentName}
                  </p>
                )}
              </div>

              {/* Symmetrical Full-Width Confirm Button */}
              <div className="pt-2.5 border-t border-dashed border-[#D4ECFC]">
                <button
                  type="button"
                  data-testid="confirm-intro-btn"
                  onClick={handleConfirmIntro}
                  className="btn-nursery-bg w-full h-10 inline-flex items-center justify-center gap-1.5 px-5 text-xs sm:text-sm font-extrabold rounded-xl transition-all cursor-pointer shadow-2xs"
                >
                  <Check className="w-4 h-4 text-[#3B7EA8] shrink-0" />
                  <span>Подтвердить</span>
                </button>
              </div>
            </div>
          </div>
          </m.div>
        )}

        {/* STAGE 2: GENDER & BABY NAME (Highlighted blue for male turn, pink for female turn) */}
        {wizardStage === 'gender_name' && (
          <m.div
            key={`wizard-stage-gender-${activeParticipantIdx}`}
            data-testid="gender-name-step-card"
            data-turn-theme={activeParticipantTheme}
            variants={getStepSlideVariants(stepDirection)}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{ willChange: 'transform, opacity' }}
            className={`transition-colors duration-200 ease-out ${
              activeParticipantTheme === 'blue' ? 'cloud-card-blue p-1' : 'cloud-card-pink p-1'
            }`}
          >
            <div
              className={`${
                activeParticipantTheme === 'blue' ? 'cloud-stitch-blue' : 'cloud-stitch-pink'
              } p-3.5 sm:p-4 space-y-3.5 bg-white/95 transition-colors duration-200 ease-out`}
            >
              {/* Who is currently answering banner ("Сейчас отвечает: Папа (Имя)" in blue or "Мама (Имя)" in pink) */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-dashed ${
                  activeParticipantTheme === 'blue' ? 'border-[#CBE6FA]' : 'border-[#FAD2E1]'
                }`}
              >
                {(() => {
                  const turnSplit = splitTextWithParensToSecondLine(
                    `Сейчас отвечает: ${activeAnsweringLabel}`
                  );
                  return (
                    <div
                      data-testid="current-answering-participant"
                      data-turn-theme={isDualSingleRole ? 'blue-pink' : activeParticipantTheme}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs sm:text-sm font-extrabold border-[1.5px] border-dashed ${
                        isDualSingleRole
                          ? 'bg-gradient-to-r from-[#E1F3FF] via-[#FFF9FC] to-[#FFE4F1] text-[#352B40] border-[#7CC6F2]'
                          : activeParticipantTheme === 'blue'
                            ? 'bg-[#E1F3FF] text-[#1E6091] border-[#5AC2EB]'
                            : 'bg-[#FFE4F1] text-[#AD3967] border-[#F497B6]'
                      }`}
                    >
                      <User className="w-3.5 h-3.5 shrink-0" />
                      <span className="inline-flex flex-col items-center text-center leading-tight">
                        <span className="block">{turnSplit.mainText}</span>
                        {turnSplit.parensText && (
                          <span className="block text-[11px] sm:text-xs opacity-95">
                            {turnSplit.parensText}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })()}

                <span className="text-[11px] font-bold text-[#857F92]">
                  {isPairMode
                    ? `Участник ${activeParticipantIdx + 1} из 2 · Пол и имя`
                    : 'Пол и имя малыша'}
                </span>
              </div>

              {/* 3. Выбор пола: */}
              <div data-testid="intro-step-3-gender">
                <span
                  data-testid="gender-selection-label"
                  className="block text-xs font-extrabold text-[#4A4453] mb-2"
                >
                  Выбор пола:
                </span>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                  role="radiogroup"
                  aria-label="Выбор пола"
                >
                  <button
                    type="button"
                    role="radio"
                    data-testid="gender-option-girl"
                    aria-checked={isCurrentGenderSelected && currentGender === 'girl'}
                    onClick={() => {
                      soundEngine.playTraitSelectPop(1);
                      setCurrentParticipantGender('girl');
                    }}
                    className={`px-3 py-2.5 rounded-xl border-[1.5px] border-dashed text-left transition-all cursor-pointer flex items-center justify-between ${
                      isCurrentGenderSelected && currentGender === 'girl'
                        ? 'border-[#E0578B] bg-[#F497B6]/28 text-[#5C1D3B] ring-2 ring-[#F497B6]/45 shadow-2xs'
                        : 'border-[#FAD2E1] bg-white text-[#6E6878] hover:border-[#F497B6]'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-extrabold">♛ Малышка Друмова</span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    data-testid="gender-option-boy"
                    aria-checked={isCurrentGenderSelected && currentGender === 'boy'}
                    onClick={() => {
                      soundEngine.playTraitSelectPop(3);
                      setCurrentParticipantGender('boy');
                    }}
                    className={`px-3 py-2.5 rounded-xl border-[1.5px] border-dashed text-left transition-all cursor-pointer flex items-center justify-between ${
                      isCurrentGenderSelected && currentGender === 'boy'
                        ? 'border-[#3B97E3] bg-[#7CC6F2]/28 text-[#1E3A5F] ring-2 ring-[#7CC6F2]/45 shadow-2xs'
                        : 'border-[#CBE6FA] bg-white text-[#6E6878] hover:border-[#7CC6F2]'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-extrabold">★ Малыш Друмов</span>
                  </button>
                </div>
              </div>

              {/* 4. Женские и мужские имена (пример) */}
              <div
                data-testid="suggested-names-block"
                className="pt-2.5 border-t border-dashed border-[#D4ECFC] space-y-1.5"
              >
                <span className="block text-xs font-extrabold text-[#4A4453]">
                  Примеры имён (нажмите, чтобы выбрать или впишите своё ниже):
                </span>
                <div data-testid="suggested-girl-names" className="space-y-1">
                  <span className="block text-[11px] font-extrabold text-[#C86D8E]">
                    ♛ Женские имена:
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {SUGGESTED_GIRL_NAMES.map((name, idx) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          soundEngine.playTraitSelectPop(idx);
                          setCurrentParticipantGender('girl');
                          setCurrentParticipantBabyName(name);
                          setErrors((prev) => ({ ...prev, babyName: undefined }));
                        }}
                        className={`w-full py-1 px-2 text-[11px] font-bold rounded-lg border border-dashed transition-colors cursor-pointer text-center truncate ${
                          currentBabyName === name && (!isCurrentGenderSelected || currentGender === 'girl')
                            ? 'bg-[#F497B6]/30 text-[#5C1D3B] border-[#E0578B]'
                            : 'bg-[#FFF5F9] text-[#C86D8E] border-[#F7BFD5] hover:bg-[#FCEBF2]'
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>

                <div data-testid="suggested-boy-names" className="space-y-1">
                  <span className="block text-[11px] font-extrabold text-[#3B7EA8]">
                    ★ Мужские имена:
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {SUGGESTED_BOY_NAMES.map((name, idx) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          soundEngine.playTraitSelectPop(idx);
                          setCurrentParticipantGender('boy');
                          setCurrentParticipantBabyName(name);
                          setErrors((prev) => ({ ...prev, babyName: undefined }));
                        }}
                        className={`w-full py-1 px-2 text-[11px] font-bold rounded-lg border border-dashed transition-colors cursor-pointer text-center truncate ${
                          currentBabyName === name && (!isCurrentGenderSelected || currentGender === 'boy')
                            ? 'bg-[#7CC6F2]/30 text-[#1E3A5F] border-[#3B97E3]'
                            : 'bg-[#F2F9FE] text-[#3B7EA8] border-[#BCE0FD] hover:bg-[#E3F2FD]'
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5. Имя ребёнка — подсвечивается нежно-голубым или нежно-розовым светом в зависимости от выбранного пола */}
              <div
                data-testid="intro-step-5-baby-name"
                data-gender-theme={isCurrentGenderSelected ? currentGender : 'neutral'}
                className={`rounded-2xl p-3 border-[1.5px] border-dashed transition-all duration-300 ${
                  !isCurrentGenderSelected
                    ? 'bg-gradient-to-r from-[#F2F9FE]/90 via-white to-[#FFF5F9]/90 border-[#CBE6FA]'
                    : currentGender === 'boy'
                      ? 'bg-[#E8F6FF]/85 border-[#7CC6F2] shadow-[0_0_16px_rgba(124,198,242,0.32)]'
                      : 'bg-[#FFF0F6]/85 border-[#F497B6] shadow-[0_0_16px_rgba(244,151,182,0.32)]'
                }`}
              >
                <label
                  htmlFor="baby-name-input"
                  className={`flex items-center gap-1.5 text-xs font-extrabold mb-1.5 transition-colors ${
                    !isCurrentGenderSelected
                      ? 'text-[#4A4453]'
                      : currentGender === 'boy'
                        ? 'text-[#1E5688]'
                        : 'text-[#9C2B56]'
                  }`}
                >
                  {isCurrentGenderSelected && (
                    <span aria-hidden="true">{currentGender === 'boy' ? '★' : '♛'}</span>
                  )}
                  <span>
                    {isCurrentGenderSelected
                      ? `Имя ребёнка (${activeBabyTitleRu}) *`
                      : 'Имя ребёнка *'}
                  </span>
                </label>
                <input
                  id="baby-name-input"
                  data-testid="baby-name-input"
                  data-gender-highlight={isCurrentGenderSelected ? currentGender : 'neutral'}
                  type="text"
                  value={currentBabyName}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setCurrentParticipantBabyName(nextVal);
                    const detectedGender = detectBabyNameGender(nextVal);
                    if (detectedGender && (!isCurrentGenderSelected || detectedGender !== currentGender)) {
                      setCurrentParticipantGender(detectedGender);
                    }
                    if (errors.babyName) {
                      setErrors((prev) => ({ ...prev, babyName: undefined }));
                    }
                  }}
                  placeholder={
                    !isCurrentGenderSelected
                      ? 'Выберите или введите имя малыша...'
                      : currentGender === 'boy'
                        ? 'Введите имя для мальчика (например: Матвей, Мирон, Лев)...'
                        : 'Введите имя для девочки (например: Ева, София, Аделина)...'
                  }
                  maxLength={80}
                  className={`w-full px-3.5 py-2.5 text-xs sm:text-sm border-[1.5px] border-dashed rounded-xl font-bold focus:outline-none transition-all duration-300 ${
                    !isCurrentGenderSelected
                      ? 'bg-white border-[#CBE6FA] text-[#3F3947] placeholder:text-[#857F92] focus:border-[#7CC6F2]'
                      : currentGender === 'boy'
                        ? 'bg-[#7CC6F2]/24 border-[#3B97E3] text-[#1E3A5F] placeholder:text-[#3B7EA8]/70 ring-2 ring-[#7CC6F2]/45 focus:border-[#2E86DE] focus:ring-[#3B97E3]/60 focus:bg-[#7CC6F2]/32 shadow-[0_0_12px_rgba(124,198,242,0.25)]'
                        : 'bg-[#F497B6]/24 border-[#E0578B] text-[#5C1D3B] placeholder:text-[#C86D8E]/70 ring-2 ring-[#F497B6]/45 focus:border-[#D84378] focus:ring-[#E0578B]/60 focus:bg-[#F497B6]/32 shadow-[0_0_12px_rgba(244,151,182,0.25)]'
                  }`}
                />
                {errors.babyName && (
                  <p role="alert" className="mt-1 text-[11px] font-bold text-[#C86D8E]">
                    {errors.babyName}
                  </p>
                )}
              </div>

              {/* Symmetrical Navigation Bar: Back + Confirm */}
              <div className="pt-2.5 border-t border-dashed border-[#D4ECFC] grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="wizard-back-btn"
                  onClick={handleBackStep}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs sm:text-sm font-bold text-[#6E6878] bg-[#F7FBFF] border border-dashed border-[#CBE6FA] hover:border-[#84CAFA] rounded-xl cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span>Назад</span>
                </button>

                <button
                  type="button"
                  data-testid="confirm-step-btn"
                  onClick={handleConfirmGenderAndBabyName}
                  className="btn-nursery-bg w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs sm:text-sm font-extrabold rounded-xl transition-all cursor-pointer shadow-2xs"
                >
                  <Check className="w-4 h-4 text-[#3B7EA8] shrink-0" />
                  <span>Подтвердить</span>
                </button>
              </div>
            </div>
          </m.div>
        )}

        {/* STAGE 3: QUESTIONS 1 TO 10 (Outer card shell stays mounted for zero-flicker 60fps spring question switching) */}
        {wizardStage === 'question' && activeQuestionDef && (
          <m.div
            key="wizard-stage-question"
            data-testid="question-step-card"
            data-turn-theme={activeParticipantTheme}
            data-transition-engine="motion-spring-gpu"
            variants={getStepSlideVariants(stepDirection)}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{ willChange: 'transform, opacity' }}
            className={`transition-colors duration-150 ease-out ${
              activeParticipantTheme === 'blue' ? 'cloud-card-blue p-1' : 'cloud-card-pink p-1'
            }`}
          >
            <div
              className={`${
                activeParticipantTheme === 'blue' ? 'cloud-stitch-blue' : 'cloud-stitch-pink'
              } p-3.5 sm:p-4 space-y-3.5 bg-white/95 overflow-hidden transition-colors duration-150 ease-out`}
            >
              {/* Header: Who is answering ("Сейчас отвечает: Папа (Имя)") + Question progress */}
              <div
                className={`space-y-2 pb-2.5 border-b border-dashed transition-colors duration-150 ${
                  activeParticipantTheme === 'blue' ? 'border-[#CBE6FA]' : 'border-[#FAD2E1]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {(() => {
                    const turnSplit = splitTextWithParensToSecondLine(
                      `Сейчас отвечает: ${activeAnsweringLabel}`
                    );
                    return (
                      <div
                        data-testid="current-answering-participant"
                        data-turn-theme={isDualSingleRole ? 'blue-pink' : activeParticipantTheme}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs sm:text-sm font-extrabold border-[1.5px] border-dashed transition-colors duration-150 ${
                          isDualSingleRole
                            ? 'bg-gradient-to-r from-[#E1F3FF] via-[#FFF9FC] to-[#FFE4F1] text-[#352B40] border-[#7CC6F2]'
                            : activeParticipantTheme === 'blue'
                              ? 'bg-[#E1F3FF] text-[#1E6091] border-[#5AC2EB]'
                              : 'bg-[#FFE4F1] text-[#AD3967] border-[#F497B6]'
                        }`}
                      >
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span className="inline-flex flex-col items-center text-center leading-tight">
                          <span className="block">{turnSplit.mainText}</span>
                          {turnSplit.parensText && (
                            <span className="block text-[11px] sm:text-xs opacity-95">
                              {turnSplit.parensText}
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })()}

                  <span
                    data-testid="question-step-counter"
                    className="text-xs font-extrabold text-[#787185] tabular-nums"
                  >
                    Вопрос {currentQuestionIdx + 1} из {QUESTION_DEFINITIONS.length}
                  </span>
                </div>

                {/* Smooth 60fps GPU-Composited Spring Progress Bar for Questions 1..10 */}
                <div className="w-full h-1.5 rounded-full bg-[#EBF6FF] overflow-hidden">
                  <m.div
                    data-testid="question-smooth-progress-bar"
                    initial={false}
                    animate={{
                      scaleX: (currentQuestionIdx + 1) / QUESTION_DEFINITIONS.length,
                    }}
                    transition={MICRO_SPRING}
                    style={{
                      transformOrigin: 'left center',
                      willChange: 'transform',
                    }}
                    className={`w-full h-full rounded-full transition-colors duration-200 ${
                      isDualSingleRole
                        ? 'bg-gradient-to-r from-[#5CAEE6] to-[#F497B6]'
                        : activeParticipantTheme === 'blue'
                          ? 'bg-gradient-to-r from-[#7CC6F2] to-[#3B97E3]'
                          : 'bg-gradient-to-r from-[#F497B6] to-[#E0578B]'
                    }`}
                  />
                </div>
              </div>

              {/* Inner Question Step Content: Interruptible GPU spring cross-glide */}
              <div className="relative overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <m.div
                    key={`q-body-${activeQuestionDef.questionId}-${activeParticipantIdx}`}
                    variants={getStepSlideVariants(stepDirection)}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    style={{ willChange: 'transform, opacity' }}
                  >
                    <QuestionWithCustomOption
                      questionIndex={currentQuestionIdx}
                      questionId={activeQuestionDef.questionId}
                      title={activeQuestionDef.title}
                      options={activeQuestionDef.options}
                      value={answersByParticipant[activeParticipantIdx][currentQuestionIdx]}
                      onChange={(nextVal) =>
                        setCurrentParticipantQuestionAnswer(currentQuestionIdx, nextVal)
                      }
                      customOptionLetter={activeQuestionDef.customOptionLetter}
                      customPlaceholder={activeQuestionDef.customPlaceholder}
                      theme={activeParticipantTheme}
                      columnsClass={activeQuestionDef.columnsClass}
                      errorMessage={questionStepError}
                    />
                  </m.div>
                </AnimatePresence>
              </div>

              {/* Symmetrical Navigation Bar: Back + Confirm */}
              <div
                className={`pt-2.5 border-t border-dashed grid grid-cols-2 gap-2.5 transition-colors duration-200 ${
                  activeParticipantTheme === 'blue' ? 'border-[#CBE6FA]' : 'border-[#FAD2E1]'
                }`}
              >
                <button
                  type="button"
                  data-testid="wizard-back-btn"
                  onClick={handleBackStep}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs sm:text-sm font-bold text-[#6E6878] bg-[#F7FBFF] border border-dashed border-[#CBE6FA] hover:border-[#84CAFA] rounded-xl cursor-pointer transition-transform active:scale-98"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span>Назад</span>
                </button>

                <button
                  type="button"
                  data-testid="confirm-step-btn"
                  onClick={handleConfirmQuestionStep}
                  className="btn-nursery-bg w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs sm:text-sm font-extrabold rounded-xl transition-all cursor-pointer shadow-2xs active:scale-98"
                >
                  <Check className="w-4 h-4 text-[#3B7EA8] shrink-0" />
                  <span>Подтвердить</span>
                </button>
              </div>
            </div>
          </m.div>
        )}

        {/* STAGE 4: JOINT FINAL — Пожелание + Видео-кружок в виньетке + Аватар малыша и кнопка "Узнать пол ребёнка" */}
        {wizardStage === 'final' && (
          <m.div
            key="wizard-stage-final"
            variants={getStepSlideVariants(stepDirection)}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{ willChange: 'transform, opacity' }}
            className="cloud-card-blue p-1"
          >
            <div className="cloud-stitch-blue p-3.5 sm:p-4 space-y-3.5 bg-white/95">
              {/* Top bar: Back to questions + Joint participants badge in unified Blue-Pink Duotone */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-dashed border-[#CBE6FA]">
                <button
                  type="button"
                  data-testid="wizard-back-btn"
                  onClick={handleBackStep}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#6E6878] bg-[#F7FBFF] border border-dashed border-[#CBE6FA] hover:border-[#84CAFA] rounded-xl cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Назад к вопросам</span>
                </button>

                {(() => {
                  const jointLabelText = isPairMode
                    ? `Совместно: ${formatVignetteSignature(effectiveParentName, relation)}`
                    : formatAnsweringTurnLabel(relationSlots[0].roleLabel, parentName);
                  const jointSplit = splitTextWithParensToSecondLine(jointLabelText);
                  return (
                    <div
                      data-testid="joint-final-badge"
                      data-joint-theme="blue-pink"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold bg-gradient-to-r from-[#EBF7FF] via-[#FFF9FC] to-[#FFF0F6] text-[#3F3947] border border-dashed border-[#90CAF9] shadow-2xs"
                    >
                      {isPairMode ? (
                        <Users className="w-3.5 h-3.5 shrink-0 text-[#3B7EA8]" />
                      ) : (
                        <User className="w-3.5 h-3.5 shrink-0 text-[#C86D8E]" />
                      )}
                      <span className="inline-flex flex-col items-center text-center leading-tight">
                        <span className="block">{jointSplit.mainText}</span>
                        {jointSplit.parensText && (
                          <span className="block text-[11px] opacity-95">
                            {jointSplit.parensText}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {showAdminTools && wishCorner === 'full-vignette' ? (
                <div
                  data-testid="full-vignette-included-wish-banner"
                  className="rounded-xl px-3.5 py-2.5 bg-gradient-to-r from-[#EBF7FF] via-[#FFF9FC] to-[#FFF0F6] border border-dashed border-[#7CC6F2] text-center"
                >
                  <p className="text-xs font-extrabold text-[#1E6091]">
                    Режим полной готовой видео-виньетки: обрамление, дата и пожелание уже входят в загружаемое видео
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="family-wish-input"
                      className="block text-xs sm:text-sm font-extrabold text-[#4A4453]"
                    >
                      Тёплое напутствие малышу ({finalBabyTitleRu})
                    </label>
                    <span className="text-[10px] font-bold text-[#857F92]">
                      {familyWish.length}/300
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-[#857F92]">
                      Примеры для вдохновения (нажмите или напишите своими словами):
                    </span>
                    <div
                      data-testid="wish-presets-symmetrical-grid"
                      className="grid grid-cols-2 gap-2"
                    >
                      {POETIC_WISH_PRESETS.map((preset, idx) => {
                        const active =
                          selectedWishPresetId === preset.id && familyWish === preset.text;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectPoeticWish(preset, idx)}
                            className={`w-full flex items-center justify-center text-center px-2.5 py-2 rounded-xl border border-dashed text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                              active
                                ? 'bg-gradient-to-r from-[#DCEFFE] via-[#FFF9FC] to-[#FCE4EE] text-[#3F3947] border-[#7CC6F2] ring-2 ring-[#F497B6]/40 shadow-2xs'
                                : 'bg-gradient-to-r from-[#F7FBFF] via-white to-[#FFF9FC] text-[#5A5365] border-[#CBE6FA] hover:border-[#84CAFA]'
                            }`}
                          >
                            Пример: «{preset.title}»
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <textarea
                    id="family-wish-input"
                    data-testid="family-wish-textarea"
                    rows={3}
                    value={familyWish}
                    onChange={(e) => {
                      setFamilyWish(e.target.value);
                      if (selectedWishPresetId) {
                        setSelectedWishPresetId('');
                      }
                    }}
                    maxLength={300}
                    placeholder={`Например: «${POETIC_WISH_PRESETS[0].text}»`}
                    className="font-wish w-full min-h-[88px] px-3 py-2 text-base sm:text-lg leading-snug font-bold bg-[#FFF6FA] border-[1.5px] border-dashed border-[#F7BFD5] rounded-xl text-[#3A3244] placeholder:text-[#9E97A8] focus:outline-none focus:border-[#E598B4] resize-y shadow-2xs"
                  />
                </div>
              )}

              {/* Обязательная памятная виньетка с живым фото (5 секунд эмоций на камеру или загрузка из галереи для администратора) */}
              <PhotoWishStudio
                photoDataUrl={guestPhotoDataUrl}
                livePhotoDataUrl={livePhotoDataUrl}
                onChangePhoto={(nextUrl, nextLiveUrl) => {
                  hasUserModifiedMediaRef.current = true;
                  setGuestPhotoDataUrl(nextUrl);
                  setLivePhotoDataUrl(nextLiveUrl);
                  if (!isAdminRestoreMode) {
                    if (nextUrl === undefined && nextLiveUrl === undefined) {
                      persistedLiveVideoDataUrlRef.current = undefined;
                      void clearQuestionnaireDraftMediaFromIdb();
                    } else {
                      if (nextLiveUrl && !nextLiveUrl.startsWith('blob:')) {
                        persistedLiveVideoDataUrlRef.current = nextLiveUrl;
                      }
                      const cleanMedia = sanitizeDraftMediaForIdb(
                        nextUrl,
                        nextLiveUrl && !nextLiveUrl.startsWith('blob:')
                          ? nextLiveUrl
                          : persistedLiveVideoDataUrlRef.current
                      );
                      if (cleanMedia) {
                        void saveQuestionnaireDraftMediaToIdb(cleanMedia);
                      }
                    }
                  }
                  if (nextUrl && nextLiveUrl) {
                    setErrors((prev) =>
                      prev.guestPhotoDataUrl ? { ...prev, guestPhotoDataUrl: undefined } : prev
                    );
                  }
                }}
                onRecordingStateChange={(isRecording, isFinalizing) => {
                  isVignetteFinalizingRef.current = Boolean(isFinalizing);
                  setIsVignetteRecordingActive(isRecording);
                  if (!isRecording && pendingSubmitOptionRef.current) {
                    const queued = pendingSubmitOptionRef.current;
                    pendingSubmitOptionRef.current = null;
                    setIsSubmitting(false);
                    window.setTimeout(() => {
                      submitQuestionnaireLatestRef.current(queued.skipRevealAndGoToCabinet);
                    }, 0);
                  }
                }}
                wishCorner={wishCorner}
                onChangeWishCorner={setWishCorner}
                parentName={effectiveParentName}
                relation={relation}
                babyName={effectiveBabyName}
                gender={effectiveGender}
                splitGenders={splitGenders}
                familyWish={familyWish}
                createdAtIso={resolvedCustomCreatedAtIso}
                allowGalleryUpload={showAdminTools}
                errorMessage={errors.guestPhotoDataUrl}
              />

              {/* Live Baby Portrait Showcase with Inherited Traits + Submit CTA */}
              <div
                data-testid="baby-portrait-showcase-card"
                className="pt-3.5 border-t border-dashed border-[#FAD2E1] space-y-3.5"
              >
                <div
                  className={`rounded-2xl p-3.5 sm:p-4 border-[1.5px] border-dashed transition-colors ${
                    activePortraitGender === 'boy'
                      ? 'bg-gradient-to-br from-[#EDF7FF] via-white to-[#FFF5F9] border-[#7CC6F2]'
                      : 'bg-gradient-to-br from-[#FFF2F8] via-white to-[#F0F8FF] border-[#F497B6]'
                  }`}
                >
                  <div className="text-center mb-2.5 space-y-2">
                    <span
                      data-testid="baby-portrait-showcase-heading"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold tracking-wide bg-white border border-[#E2EAF4] text-[#4A4453] shadow-2xs leading-snug"
                    >
                      <span>Предположительный портрет малыша по вашим ответам</span>
                      <PastelEmojiIcon emoji="😊" className="w-[18px] h-[18px] inline-block shrink-0" />
                    </span>

                    {/* Flip / Switcher between Participant 1 and Participant 2 when 2 people complete the form */}
                    {isPairMode && relationSlots.length >= 2 && (
                      <div
                        data-testid="pair-portrait-switcher"
                        className="flex flex-col items-center gap-1.5 pt-1"
                      >
                        <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-white/95 border border-dashed border-[#CBE6FA] shadow-2xs max-w-full flex-wrap justify-center">
                          {[0, 1].map((idx) => {
                            const rawBtnText = `${idx + 1}. ${formatAnsweringTurnLabel(
                              relationSlots[idx].roleLabel,
                              idx === 0 ? parentName : secondParentName
                            )}`;
                            const btnSplit = splitTextWithParensToSecondLine(rawBtnText);
                            const isSelected = portraitParticipantIdx === idx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                data-testid={`portrait-slide-btn-${idx}`}
                                onClick={() => {
                                  soundEngine.playTraitSelectPop(idx + 1);
                                  setPortraitParticipantIdx(idx as 0 | 1);
                                }}
                                className={`inline-flex flex-col items-center justify-center text-center leading-tight px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                                  isSelected
                                    ? idx === 0
                                      ? 'bg-[#7CC6F2] text-white shadow-xs'
                                      : 'bg-[#F497B6] text-white shadow-xs'
                                    : idx === 0
                                      ? 'bg-[#F2F9FE] text-[#3B7EA8] hover:bg-[#E1F3FF]'
                                      : 'bg-[#FFF0F6] text-[#AD3967] hover:bg-[#FFE4F1]'
                                }`}
                              >
                                <span className="block text-center">{btnSplit.mainText}</span>
                                {btnSplit.parensText && (
                                  <span className="block text-center text-[10.5px] opacity-95">
                                    {btnSplit.parensText}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <span
                          data-testid="pair-portrait-slide-indicator"
                          className="text-[11px] font-bold text-[#787185]"
                        >
                          Портрет {portraitParticipantIdx + 1} из 2 · Листайте стрелками или кнопками выше
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Center Lifelike Baby Portrait with Left/Right Flip Arrows for Pairs */}
                  <div className="flex items-center justify-center gap-2 sm:gap-4">
                    {isPairMode && (
                      <button
                        type="button"
                        data-testid="portrait-prev-btn"
                        aria-label="Портрет первого участника"
                        onClick={() => {
                          soundEngine.playTraitSelectPop(0);
                          setPortraitParticipantIdx((prev) => (prev === 0 ? 1 : 0));
                        }}
                        className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-[#F2F9FE] text-[#3B7EA8] border border-dashed border-[#84CAFA] shadow-xs transition-transform active:scale-95 cursor-pointer shrink-0"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                    )}

                    <div
                      key={`portrait-participant-${activePortraitIdx}`}
                      data-testid="active-baby-portrait-slide"
                      data-participant-index={activePortraitIdx}
                      className="shrink-0 portrait-slide-animate"
                    >
                      <BabyAvatarBuilder
                        eyeColor={activePortraitAnswers[1]}
                        hairColor={activePortraitAnswers[2]}
                        noseShape={activePortraitAnswers[4]}
                        resemblance={activePortraitAnswers[0]}
                        gait={activePortraitAnswers[3]}
                        character={activePortraitAnswers[8]}
                        humor={activePortraitAnswers[6]}
                        cuteTraits={cuteTraits}
                        babyName={activePortraitBabyName}
                        gender={activePortraitGender}
                        randomFaceParent={randomFaceByParticipant[activePortraitIdx]}
                        randomBrowParent={randomBrowByParticipant[activePortraitIdx]}
                        randomEyelashParent={randomEyelashByParticipant[activePortraitIdx]}
                        randomBeautyMark={randomBeautyMarkByParticipant[activePortraitIdx]}
                        size="md"
                      />
                    </div>

                    {isPairMode && (
                      <button
                        type="button"
                        data-testid="portrait-next-btn"
                        aria-label="Портрет второго участника"
                        onClick={() => {
                          soundEngine.playTraitSelectPop(1);
                          setPortraitParticipantIdx((prev) => (prev === 0 ? 1 : 0));
                        }}
                        className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-[#FFF0F6] text-[#AD3967] border border-dashed border-[#F497B6] shadow-xs transition-transform active:scale-95 cursor-pointer shrink-0"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    )}
                  </div>

                  {/* 3 Visual Trait Stickers for Mom & 3 Visual Trait Stickers for Dad (NO text descriptions) */}
                  <div
                    data-testid="parent-three-traits-grid"
                    className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:gap-3"
                  >
                    {/* 3 черты Мамы (только иконки/эмодзи без описания) */}
                    <div className="inline-flex items-center gap-2 rounded-2xl bg-[#FFF6FA]/95 border border-dashed border-[#F497B6] px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-2xs">
                      <span className="text-[11px] font-extrabold text-[#AD3967]">♛ Мама</span>
                      <div className="flex items-center gap-1.5">
                        {MAMA_THREE_TRAITS.map((trait) => (
                          <div
                            key={trait.id}
                            data-testid={`mama-trait-card-${trait.id}`}
                            className="inline-flex items-center justify-center"
                          >
                            <ParentTraitSticker kind={trait.stickerKind} />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 3 черты Папы (только иконки/эмодзи без описания) */}
                    <div className="inline-flex items-center gap-2 rounded-2xl bg-[#F2F9FE]/95 border border-dashed border-[#7CC6F2] px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-2xs">
                      <span className="text-[11px] font-extrabold text-[#1E6091]">★ Папа</span>
                      <div className="flex items-center gap-1.5">
                        {PAPA_THREE_TRAITS.map((trait) => (
                          <div
                            key={trait.id}
                            data-testid={`papa-trait-card-${trait.id}`}
                            className="inline-flex items-center justify-center"
                          >
                            <ParentTraitSticker kind={trait.stickerKind} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Baby Name & Inherited Parent Traits Pills */}
                  <div className="mt-3 text-center space-y-2">
                    <div>
                      <div
                        data-testid="portrait-baby-title"
                        className="font-display text-base sm:text-lg font-extrabold text-[#3F3947] break-words"
                      >
                        {activePortraitGender === 'boy'
                          ? '★ Малыш Друмов'
                          : '♛ Малышка Друмова'}
                        {activePortraitBabyName.trim()
                          ? `: ${activePortraitBabyName.trim()}`
                          : ''}
                      </div>
                      {(() => {
                        const predSplit = splitTextWithParensToSecondLine(
                          `С любовью, ${formatVignetteSignature(effectiveParentName, relation)}`
                        );
                        return (
                          <div
                            data-testid="predictor-signature-line"
                            className="text-[11px] text-[#787185] font-semibold break-words flex flex-col items-center justify-center text-center leading-tight mt-0.5"
                          >
                            <span className="block">{predSplit.mainText}</span>
                            {predSplit.parensText && (
                              <span className="block text-[10.5px] mt-0.5">
                                {predSplit.parensText}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#D4ECFC] text-[#3B5E78] shadow-2xs">
                        Похож(а): {activePortraitAnswers[0].replace(/^[А-Г]\)\s*/, '')}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#FAD2E1] text-[#6E4054] shadow-2xs">
                        Глазки: {activePortraitAnswers[1].replace(/^[А-Г]\)\s*/, '')}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#D4ECFC] text-[#3B5E78] shadow-2xs">
                        Волосы: {activePortraitAnswers[2].replace(/^[А-Г]\)\s*/, '')}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#FAD2E1] text-[#6E4054] shadow-2xs">
                        Носик: {activePortraitAnswers[3].replace(/^[А-Г]\)\s*/, '')}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#D4ECFC] text-[#3B5E78] shadow-2xs">
                        Улыбка: {activePortraitAnswers[6].replace(/^[А-Г]\)\s*/, '')}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="submit-reveal-gender-btn"
                  disabled={isSubmitting}
                  className="btn-nursery-bg group relative w-full min-h-[100px] sm:min-h-[112px] overflow-hidden grid grid-cols-[74px_1fr_70px] sm:grid-cols-[96px_1fr_88px] items-center gap-1.5 sm:gap-3 px-2 sm:px-5 py-3.5 sm:py-4 rounded-[26px] transition-all cursor-pointer shadow-[0_12px_28px_rgba(105,165,210,0.32)] border-2 border-white hover:shadow-[0_16px_34px_rgba(215,145,175,0.38)] disabled:opacity-75 disabled:pointer-events-none"
                >
                  {/* Twinkling Sparkling Stars Overlay Across Button Sky ("Добавь сверкающие звездочки") */}
                  <div
                    data-testid="button-sparkling-stars"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="w-4 h-4 sm:w-5 sm:h-5 absolute top-1.5 left-[22%] text-[#F497B6] drop-shadow-[0_0_4px_rgba(244,151,182,0.85)] animate-splash-twinkle"
                      style={{ animationDelay: '0s' }}
                    >
                      <path
                        fill="currentColor"
                        d="M12 1 L14.4 9.6 L23 12 L14.4 14.4 L12 23 L9.6 14.4 L1 12 L9.6 9.6 Z"
                      />
                    </svg>
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute bottom-2 left-[27%] text-[#FFFFFF] drop-shadow-[0_0_4px_rgba(124,198,242,0.95)] animate-splash-twinkle"
                      style={{ animationDelay: '0.45s' }}
                    >
                      <path
                        fill="currentColor"
                        d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                      />
                    </svg>
                    <svg
                      viewBox="0 0 24 24"
                      className="w-4 h-4 sm:w-4.5 sm:h-4.5 absolute top-2 right-[23%] text-[#7CC6F2] drop-shadow-[0_0_4px_rgba(124,198,242,0.85)] animate-splash-twinkle"
                      style={{ animationDelay: '0.9s' }}
                    >
                      <path
                        fill="currentColor"
                        d="M12 1 L14.4 9.6 L23 12 L14.4 14.4 L12 23 L9.6 14.4 L1 12 L9.6 9.6 Z"
                      />
                    </svg>
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute bottom-1.5 right-[26%] text-[#FFFFFF] drop-shadow-[0_0_4px_rgba(244,151,182,0.9)] animate-splash-twinkle"
                      style={{ animationDelay: '1.35s' }}
                    >
                      <path
                        fill="currentColor"
                        d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                      />
                    </svg>
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 absolute top-1.5 left-2 text-[#7CC6F2] animate-splash-twinkle"
                      style={{ animationDelay: '0.7s' }}
                    >
                      <path
                        fill="currentColor"
                        d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                      />
                    </svg>
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 absolute top-1.5 right-2 text-[#F497B6] animate-splash-twinkle"
                      style={{ animationDelay: '1.65s' }}
                    >
                      <path
                        fill="currentColor"
                        d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                      />
                    </svg>
                  </div>

                  {/* Dedicated Left Sky Zone: Cute Storybook Blue Rocket with Toddler Boy Pilot (same toddler age & scale as Princess) */}
                  <div
                    data-testid="button-flying-blue-rocket"
                    aria-hidden="true"
                    className="relative w-[82px] h-[72px] sm:w-[100px] sm:h-[82px] flex items-center justify-center pointer-events-none overflow-visible"
                  >
                    <svg
                      viewBox="0 0 96 74"
                      className="w-full h-full overflow-visible animate-blue-rocket-fly"
                    >
                      <defs>
                        <clipPath id="rocketBabyPortholeClip">
                          <circle cx="27" cy="14" r="10.2" />
                        </clipPath>
                      </defs>

                      {/* Sparkling Stars Exhaust Trail */}
                      <path
                        d="M5 30 L6.5 33.5 L10 35 L6.5 36.5 L5 40 L3.5 36.5 L0 35 L3.5 33.5 Z"
                        fill="#FFD54F"
                      />
                      <path
                        d="M84 8 L85.2 11 L88.2 12.2 L85.2 13.4 L84 16.4 L82.8 13.4 L79.8 12.2 L82.8 11 Z"
                        fill="#FFD54F"
                      />

                      {/* Warm Golden-Orange Rocket Flame */}
                      <path
                        d="M20 45 L4 54 L14 37 L7 39 L20 31 Z"
                        fill="#FFA726"
                        stroke="#F57C00"
                        strokeWidth="1"
                        strokeLinejoin="round"
                      />
                      <path d="M19 43 L10 48 L17 37 Z" fill="#FFF176" />

                      {/* Sleek Storybook Blue Rocket Body Scaled Up so Toddler Boy Matches Princess */}
                      <g transform="translate(10, 6) scale(1.32) rotate(7)">
                        {/* Top & Bottom Royal Blue Fins */}
                        <path
                          d="M6 21 L-1 32 L17 25 Z"
                          fill="#1E88E5"
                          stroke="#0D47A1"
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M10 5 L2 -4 L20 7 Z"
                          fill="#1E88E5"
                          stroke="#0D47A1"
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                        />
                        {/* Main Fuselage */}
                        <path
                          d="M2 14 C14 -2 44 -2 58 14 C44 30 14 30 2 14 Z"
                          fill="#64B5F6"
                          stroke="#1565C0"
                          strokeWidth="1.6"
                        />
                        {/* Upper Fuselage Shine */}
                        <path
                          d="M9 8.5 C20 2.2 37 2.2 47 8"
                          fill="none"
                          stroke="#E3F2FD"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                        {/* Royal Blue Nose Cone + White Collar Stripe */}
                        <path
                          d="M44 4.8 C50.5 7.2 55.5 10.5 58 14 C55.5 17.5 50.5 20.8 44 23.2 Z"
                          fill="#1565C0"
                        />
                        <line
                          x1="43.5"
                          y1="4.8"
                          x2="43.5"
                          y2="23.2"
                          stroke="#FFFFFF"
                          strokeWidth="1.6"
                        />

                        {/* Large Cockpit Porthole Window ("Иллюминатор") with Toddler Boy Pilot */}
                        <circle
                          cx="27"
                          cy="14"
                          r="11.4"
                          fill="#FFD54F"
                          stroke="#0D47A1"
                          strokeWidth="1.5"
                        />
                        <circle cx="27" cy="14" r="10.2" fill="#E1F5FE" />

                        {/* Toddler Boy Pilot Inside Porthole (2.5–3 yrs old — exact same toddler age & head scale as the little princess!) */}
                        <g
                          data-testid="rocket-porthole-baby"
                          data-character-age="toddler-peer"
                          clipPath="url(#rocketBabyPortholeClip)"
                        >
                          {/* Space-Pilot Suit Shoulders & White Star Collar */}
                          <path
                            d="M17.5 25 C19.5 19.2 34.5 19.2 36.5 25 Z"
                            fill="#42A5F5"
                            stroke="#0D47A1"
                            strokeWidth="0.95"
                          />
                          <path
                            d="M22.2 20.4 Q27 22.4 31.8 20.4"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="1.25"
                            strokeLinecap="round"
                          />
                          {/* Little Pilot Star Badge */}
                          <circle cx="27" cy="22.5" r="1.05" fill="#FFD54F" />

                          {/* Toddler Boy Ears */}
                          <circle cx="19.5" cy="14.2" r="1.65" fill="#FFE0C8" />
                          <circle cx="34.5" cy="14.2" r="1.65" fill="#FFE0C8" />

                          {/* Toddler Boy Face (matching the princess's golden-middle toddler proportions) */}
                          <circle
                            cx="27"
                            cy="14.0"
                            r="7.4"
                            fill="#FFF0E5"
                            stroke="#E59866"
                            strokeWidth="0.95"
                          />

                          {/* Fuller Toddler Boy Haircut with Swept Side-Part Bangs (matches princess hair color & age) */}
                          <path
                            d="M19.5 13.0 C19.9 6.2 34.1 6.2 34.5 13.0 C32.3 9.8 29.8 10.8 27.2 8.9 C24.6 10.8 21.7 9.8 19.5 13.0 Z"
                            fill="#6D4C41"
                          />
                          <path
                            d="M26.0 6.5 C27.4 4.8 29.8 5.5 29.0 7.5"
                            fill="none"
                            stroke="#6D4C41"
                            strokeWidth="1.35"
                            strokeLinecap="round"
                          />

                          {/* Expressive Toddler Boy Eyebrows */}
                          <path
                            d="M22.4 11.2 Q24.1 10.3 25.6 11.2"
                            fill="none"
                            stroke="#5D4037"
                            strokeWidth="1.0"
                            strokeLinecap="round"
                          />
                          <path
                            d="M28.4 11.2 Q29.9 10.3 31.6 11.2"
                            fill="none"
                            stroke="#5D4037"
                            strokeWidth="1.0"
                            strokeLinecap="round"
                          />

                          {/* Sparkly Toddler Eyes (matching the princess's storybook eyes) */}
                          <ellipse cx="24.1" cy="13.6" rx="1.5" ry="1.7" fill="#3E2723" />
                          <ellipse cx="29.9" cy="13.6" rx="1.5" ry="1.7" fill="#3E2723" />
                          <circle cx="23.6" cy="13.0" r="0.6" fill="#FFFFFF" />
                          <circle cx="29.4" cy="13.0" r="0.6" fill="#FFFFFF" />

                          {/* Rosy Toddler Cheeks */}
                          <ellipse cx="22.0" cy="15.8" rx="1.65" ry="0.95" fill="#FF80AB" opacity="0.6" />
                          <ellipse cx="32.0" cy="15.8" rx="1.65" ry="0.95" fill="#FF80AB" opacity="0.6" />

                          {/* Confident Toddler Boy Smile */}
                          <path
                            d="M24.6 16.4 Q27 18.2 29.4 16.4"
                            fill="none"
                            stroke="#C2185B"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                          />

                          {/* Waving Hand at Porthole Rim */}
                          <circle
                            cx="20.6"
                            cy="18.8"
                            r="1.75"
                            fill="#FFF0E5"
                            stroke="#E59866"
                            strokeWidth="0.75"
                          />
                        </g>

                        {/* Glass Porthole Inner Rim & Reflection Glint */}
                        <circle
                          cx="27"
                          cy="14"
                          r="10.2"
                          fill="none"
                          stroke="#0D47A1"
                          strokeWidth="1.35"
                        />
                        <path
                          d="M19.8 9.4 A8.4 8.4 0 0 1 26.4 6.0"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="1.3"
                          strokeLinecap="round"
                          opacity="0.85"
                        />
                      </g>
                    </svg>
                  </div>

                  {/* Center Safe Zone: Caption ONLY (never overlapped by rocket or princess) */}
                  <div className="relative z-10 flex items-center justify-center px-2 py-1.5 rounded-2xl bg-white/65 backdrop-blur-[2px] border border-white/85 shadow-2xs">
                    <span
                      data-testid="submit-reveal-gender-label"
                      className="font-display text-base sm:text-2xl font-extrabold text-[#2B2535] tracking-tight text-center leading-tight"
                    >
                      Узнать пол ребёнка
                    </span>
                  </div>

                  {/* Dedicated Right Zone: Cute Shy Toddler Princess (2.5–3 yrs old — made slightly younger to match the rocket boy's exact age!) */}
                  <div
                    data-testid="button-walking-princess"
                    data-princess-pose="shy-hands-behind-back"
                    data-character-age="toddler-peer"
                    aria-hidden="true"
                    className="relative w-15 h-17 sm:w-18 sm:h-19 flex items-center justify-center pointer-events-none overflow-visible"
                  >
                    <svg
                      viewBox="-4 -4 76 82"
                      className="w-full h-full overflow-visible animate-princess-walk"
                    >
                      {/* Shorter Chubby Toddler Legs & Mary Jane Baby-Toddler Shoes */}
                      <path
                        d="M29 54 L27.5 62"
                        stroke="#FFE0C8"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M35 54 L36.5 62"
                        stroke="#FFE0C8"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                      {/* Frilly White Toddler Socks */}
                      <line
                        x1="27.8"
                        y1="58.8"
                        x2="27.5"
                        y2="62"
                        stroke="#FFFFFF"
                        strokeWidth="3.6"
                        strokeLinecap="round"
                      />
                      <line
                        x1="36.2"
                        y1="58.8"
                        x2="36.5"
                        y2="62"
                        stroke="#FFFFFF"
                        strokeWidth="3.6"
                        strokeLinecap="round"
                      />
                      <ellipse cx="26.4" cy="63.2" rx="3.5" ry="2.1" fill="#D81B60" />
                      <ellipse cx="37.6" cy="63.2" rx="3.5" ry="2.1" fill="#D81B60" />

                      {/* Short Toddler Arms Tucked Shyly Behind Her Back */}
                      <path
                        d="M24.5 39 C20 41.5 21 46.5 25.5 48"
                        fill="none"
                        stroke="#FFE0C8"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M39.5 39 C44 41.5 43 46.5 38.5 48"
                        fill="none"
                        stroke="#FFE0C8"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                      {/* Cute Rounded Puffed Sleeves */}
                      <circle
                        cx="24"
                        cy="39"
                        r="3.5"
                        fill="#FCE4EC"
                        stroke="#D81B60"
                        strokeWidth="1.2"
                      />
                      <circle
                        cx="40"
                        cy="39"
                        r="3.5"
                        fill="#FCE4EC"
                        stroke="#D81B60"
                        strokeWidth="1.2"
                      />

                      {/* Compact A-Line Toddler Princess Dress (shorter torso & fuller baby-toddler bell skirt) */}
                      <path
                        d="M25.5 37 L38.5 37 L44.5 54 C38.5 56.8 25.5 56.8 19.5 54 Z"
                        fill="#F48FB1"
                        stroke="#C2185B"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                      {/* Center Apron Panel & Peter Pan Collar */}
                      <path
                        d="M28.2 37 L35.8 37 L38.5 54 C34.8 55.4 29.2 55.4 25.5 54 Z"
                        fill="#FCE4EC"
                      />
                      <path
                        d="M26.5 37 Q29.2 40.2 32 37.8 Q34.8 40.2 37.5 37"
                        fill="#FFFFFF"
                        stroke="#D81B60"
                        strokeWidth="1"
                      />
                      {/* White Lace Scalloped Hem */}
                      <path
                        d="M20.5 53.5 Q24 55.8 27.5 54 Q32 56.2 36.5 54 Q40 55.8 43.5 53.5"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                      {/* Little Waist Bow */}
                      <circle cx="32" cy="43" r="1.6" fill="#D81B60" />
                      <path d="M32 43 L28.6 41.3 L29.1 44.7 Z" fill="#EC407A" />
                      <path d="M32 43 L35.4 41.3 L34.9 44.7 Z" fill="#EC407A" />

                      {/* Cute Toddler Princess Head + Crown Group (rounder baby-toddler cheeks & proportions matching rocket boy) */}
                      <g
                        data-testid="princess-disapproving-head"
                        className="animate-princess-head-shake"
                      >
                        {/* Shorter Soft Toddler Side Curls (instead of long older-girl hair) */}
                        <circle cx="20.2" cy="27.5" r="4.2" fill="#6D4C41" />
                        <circle cx="43.8" cy="27.5" r="4.2" fill="#6D4C41" />

                        {/* Toddler Ears */}
                        <circle cx="20.5" cy="26.5" r="2.1" fill="#FFE0C8" />
                        <circle cx="43.5" cy="26.5" r="2.1" fill="#FFE0C8" />

                        {/* Rounder Chubby Toddler Face */}
                        <ellipse
                          cx="32"
                          cy="26"
                          rx="11.4"
                          ry="10.8"
                          fill="#FFF0E5"
                          stroke="#E59866"
                          strokeWidth="1.2"
                        />
                        {/* Soft Scalloped Toddler Bangs */}
                        <path
                          d="M20.8 24 C21.8 15 42.2 15 43.2 24 C39 20.2 34.8 21.8 32 19.5 C29.2 21.8 25 20.2 20.8 24 Z"
                          fill="#6D4C41"
                        />
                        {/* Cute Pastel Pigtail Bows */}
                        <circle cx="20.5" cy="23.5" r="2.2" fill="#F48FB1" />
                        <circle cx="43.5" cy="23.5" r="2.2" fill="#F48FB1" />

                        {/* Shy Arched Eyebrows */}
                        <path
                          d="M25.2 22.2 Q27.2 21.2 29 22.2"
                          fill="none"
                          stroke="#5D4037"
                          strokeWidth="1.15"
                          strokeLinecap="round"
                        />
                        <path
                          d="M35 22.2 Q36.8 21.2 38.8 22.2"
                          fill="none"
                          stroke="#5D4037"
                          strokeWidth="1.15"
                          strokeLinecap="round"
                        />

                        {/* Big Sparkly Toddler Eyes */}
                        <ellipse cx="27.2" cy="25.8" rx="2.2" ry="2.45" fill="#3E2723" />
                        <ellipse cx="36.8" cy="25.8" rx="2.2" ry="2.45" fill="#3E2723" />
                        {/* Eye Sparkle Highlights */}
                        <circle cx="26.5" cy="24.9" r="0.9" fill="#FFFFFF" />
                        <circle cx="36.1" cy="24.9" r="0.9" fill="#FFFFFF" />
                        <circle cx="27.9" cy="26.6" r="0.45" fill="#FFFFFF" />
                        <circle cx="37.5" cy="26.6" r="0.45" fill="#FFFFFF" />

                        {/* Plump Rosy Toddler Cheeks */}
                        <ellipse
                          cx="23.8"
                          cy="29"
                          rx="2.9"
                          ry="1.75"
                          fill="#FF80AB"
                          opacity="0.68"
                        />
                        <ellipse
                          cx="40.2"
                          cy="29"
                          rx="2.9"
                          ry="1.75"
                          fill="#FF80AB"
                          opacity="0.68"
                        />

                        {/* Sweet Toddler Smile */}
                        <path
                          d="M29.8 30.2 Q32 31.6 34.2 30.2"
                          fill="none"
                          stroke="#C2185B"
                          strokeWidth="1.3"
                          strokeLinecap="round"
                        />

                        {/* Petite Golden Royal Crown on Her Head */}
                        <path
                          d="M24.8 16.8 L26.2 9.5 L29.5 13.5 L32 8 L34.5 13.5 L37.8 9.5 L39.2 16.8 Z"
                          fill="#FFD54F"
                          stroke="#D97706"
                          strokeWidth="1.2"
                          strokeLinejoin="round"
                        />
                        <circle cx="32" cy="7.6" r="1.45" fill="#EC407A" />
                        <circle cx="26.2" cy="9.1" r="1.1" fill="#F48FB1" />
                        <circle cx="37.8" cy="9.1" r="1.1" fill="#F48FB1" />
                      </g>
                    </svg>
                  </div>
                </button>

                {showAdminTools && (
                  <button
                    type="button"
                    data-testid="admin-direct-save-to-cabinet-btn"
                    disabled={isSubmitting}
                    onClick={() => submitQuestionnaireWithOption(true)}
                    className="w-full py-3.5 px-5 rounded-2xl text-xs sm:text-sm font-extrabold text-[#1E6091] bg-gradient-to-r from-[#DCEFFE] via-[#FFF9FC] to-[#FCE4EE] border-2 border-dashed border-[#7CC6F2] hover:border-[#2E86DE] inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all disabled:opacity-75 disabled:pointer-events-none"
                  >
                    <BookOpen className="w-4 h-4 text-[#D84378] shrink-0" />
                    <span>
                      Сохранить анкету сразу в Книгу предсказаний ({formatVignetteDateBadge(resolvedCustomCreatedAtIso)})
                    </span>
                  </button>
                )}
              </div>
            </div>
          </m.div>
        )}
        </AnimatePresence>
      </form>
    </section>
  );
};
