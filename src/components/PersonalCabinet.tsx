import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  computeCabinetStats,
  compareQuestionnairesNewestFirst,
  resolvePopularNameGender,
  getGuestParticipantGenderColor,
  formatGuestSignature,
  splitTextWithParensToSecondLine,
  pickRandomParentBeautyMark,
  pickRandomParentEyelashes,
  pickRandomParentFaceShape,
  parseCustomDateInputToIso,
  hasQuestionnaireEdits,
  shouldRenderReadyMadeFullVignette,
  RELATION_OPTIONS,
  RESEMBLANCE_OPTIONS,
  EYE_COLOR_OPTIONS,
  HAIR_COLOR_OPTIONS,
  GAIT_OPTIONS,
  NOSE_SHAPE_OPTIONS,
  SLEEP_OPTIONS,
  HUMOR_OPTIONS,
  APPETITE_OPTIONS,
  CHARACTER_OPTIONS,
  FIRST_WORD_OPTIONS,
  POETIC_WISH_PRESETS,
  type BabyGender,
  type BabyQuestionnaire,
  type OrganizerConfig,
  type WishCornerPosition,
} from '../utils/revealLogic';
import {
  Sparkles,
  Award,
  Search,
  Download,
  UserPlus,
  CheckCircle2,
  XCircle,
  Film,
  Trash2,
  Smile,
  X,
  PenLine,
  Upload,
  Check,
  Wand2,
} from 'lucide-react';
import {
  BabyAvatarBuilder,
  HeartOnlyEmblem,
} from './BabyAvatarBuilder';
import {
  PhotoWithCornerWish,
  downloadVignetteCompositeVideo,
  extractVideoCoverAndDataUrl,
} from './PhotoWishStudio';
import { PastelEmojiText, PastelEmojiIcon } from './PastelEmoji';
import {
  VideoSmoothingModal,
  type ManualUploadedVideoCandidate,
} from './VideoSmoothingModal';
import { downloadSingleVideoFile } from '../utils/videoSmoother';
import {
  downloadAllVignettesArchive,
  type BatchVignetteDownloadProgress,
} from '../utils/videoSourceResolver';
import { lockBodyScroll } from '../utils/scrollLock';

interface PersonalCabinetProps {
  questionnaires: BabyQuestionnaire[];
  secretGenderMode: OrganizerConfig['secretGenderMode'];
  isAdminUnlocked?: boolean;
  ownQuestionnaireIds?: string[];
  onDeleteQuestionnaire?: (id: string) => void;
  onUpdateQuestionnaires?: (updatedItems: BabyQuestionnaire[]) => void;
  onReplaceQuestionnaireVideoOnly?: (
    questionnaireId: string,
    newVideoDataUrl: string
  ) => Promise<void> | void;
  onLongPressAdminTrigger?: () => void;
  onClearAllQuestionnaires?: () => void;
  onReplayReveal?: (item: BabyQuestionnaire) => void;
  onStartNewQuestionnaire: () => void;
  onStartAdminRestoreQuestionnaire?: () => void;
  initialEditQuestionnaire?: BabyQuestionnaire | null;
  onConsumedInitialEditQuestionnaire?: () => void;
}

const ADMIN_EDIT_QUESTION_FIELDS: Array<{
  key:
    | 'resemblance'
    | 'eyeColor'
    | 'hairColor'
    | 'gait'
    | 'noseShape'
    | 'sleepHabit'
    | 'humor'
    | 'appetite'
    | 'character'
    | 'firstWord';
  num: number;
  label: string;
  options: readonly string[];
}> = [
  { key: 'resemblance', num: 1, label: '1. Внешне похож(а)?', options: RESEMBLANCE_OPTIONS },
  { key: 'eyeColor', num: 2, label: '2. Чьи глаза унаследует?', options: EYE_COLOR_OPTIONS },
  { key: 'hairColor', num: 3, label: '3. Чьи будут волосы?', options: HAIR_COLOR_OPTIONS },
  { key: 'gait', num: 4, label: '4. Чей будет носик?', options: GAIT_OPTIONS },
  { key: 'noseShape', num: 5, label: '5. Кто будет главным авторитетом?', options: NOSE_SHAPE_OPTIONS },
  { key: 'sleepHabit', num: 6, label: '6. На кого будет больше обижаться?', options: SLEEP_OPTIONS },
  { key: 'humor', num: 7, label: '7. Чью улыбку унаследует?', options: HUMOR_OPTIONS },
  { key: 'appetite', num: 8, label: '8. Кто будет больше баловать?', options: APPETITE_OPTIONS },
  { key: 'character', num: 9, label: '9. Каким будет темперамент?', options: CHARACTER_OPTIONS },
  { key: 'firstWord', num: 10, label: '10. Какое будет первое слово?', options: FIRST_WORD_OPTIONS },
];

const SEAL_SCALLOP_PATH = (() => {
  const lobes = 16;
  const cx = 60;
  const cy = 60;
  const rValley = 52.6;
  const rPeak = 55.6;
  let d = '';
  for (let i = 0; i < lobes; i++) {
    const a1 = (i / lobes) * Math.PI * 2;
    const aMid = ((i + 0.5) / lobes) * Math.PI * 2;
    const a2 = ((i + 1) / lobes) * Math.PI * 2;
    const x1 = (cx + Math.cos(a1) * rValley).toFixed(2);
    const y1 = (cy + Math.sin(a1) * rValley).toFixed(2);
    const xm = (cx + Math.cos(aMid) * rPeak).toFixed(2);
    const ym = (cy + Math.sin(aMid) * rPeak).toFixed(2);
    const x2 = (cx + Math.cos(a2) * rValley).toFixed(2);
    const y2 = (cy + Math.sin(a2) * rValley).toFixed(2);
    if (i === 0) d += `M ${x1} ${y1} `;
    d += `Q ${xm} ${ym} ${x2} ${y2} `;
  }
  return `${d}Z`;
})();

// Soft, rounded-tip dreamy cosmic star path (zero sharp military medal spikes or facets)
const SEAL_COSMIC_STAR_PATH = (() => {
  const cx = 60;
  const cy = 59.5;
  const rOut = 20.5;
  const rIn = 10.8;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 10; i++) {
    const angle = (-90 + i * 36) * (Math.PI / 180);
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  let d = '';
  for (let i = 0; i < 10; i++) {
    const prev = pts[(i + 9) % 10];
    const curr = pts[i];
    const next = pts[(i + 1) % 10];
    const roundFrac = i % 2 === 0 ? 0.24 : 0.30;
    const pInX = (curr.x + (prev.x - curr.x) * roundFrac).toFixed(2);
    const pInY = (curr.y + (prev.y - curr.y) * roundFrac).toFixed(2);
    const pOutX = (curr.x + (next.x - curr.x) * roundFrac).toFixed(2);
    const pOutY = (curr.y + (next.y - curr.y) * roundFrac).toFixed(2);
    if (i === 0) d += `M ${pInX} ${pInY} `;
    else d += `L ${pInX} ${pInY} `;
    d += `Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${pOutX} ${pOutY} `;
  }
  return `${d}Z`;
})();

export const PersonalCabinet: React.FC<PersonalCabinetProps> = ({
  questionnaires,
  secretGenderMode,
  isAdminUnlocked = false,
  onDeleteQuestionnaire,
  onUpdateQuestionnaires,
  onReplaceQuestionnaireVideoOnly,
  onLongPressAdminTrigger,
  onClearAllQuestionnaires,
  onStartNewQuestionnaire,
  onStartAdminRestoreQuestionnaire,
  initialEditQuestionnaire = null,
  onConsumedInitialEditQuestionnaire,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'girl' | 'boy'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePortraitItem, setActivePortraitItem] = useState<BabyQuestionnaire | null>(null);
  const [downloadingVideoId, setDownloadingVideoId] = useState<string | null>(null);
  const [confirmClearAllOpen, setConfirmClearAllOpen] = useState(false);
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);

  const [editingDraft, setEditingDraft] = useState<BabyQuestionnaire | null>(null);
  const [editDateStr, setEditDateStr] = useState<string>('');
  const [syncPairVignette, setSyncPairVignette] = useState<boolean>(true);
  const [isUploadingEditVideo, setIsUploadingEditVideo] = useState<boolean>(false);
  const [editUploadError, setEditUploadError] = useState<string | null>(null);
  const editVideoFileRef = useRef<HTMLInputElement | null>(null);
  const lastUploadedEditFileRef = useRef<File | null>(null);

  const [smoothingTargetItem, setSmoothingTargetItem] = useState<BabyQuestionnaire | null>(null);
  const [smoothingManualCandidate, setSmoothingManualCandidate] =
    useState<ManualUploadedVideoCandidate | null>(null);
  const cardManualUploadTargetRef = useRef<BabyQuestionnaire | null>(null);
  const cardManualFileInputRef = useRef<HTMLInputElement | null>(null);
  const headingLongPressTimerRef = useRef<number | null>(null);
  const headingLongPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearHeadingLongPress = () => {
    if (headingLongPressTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(headingLongPressTimerRef.current);
      headingLongPressTimerRef.current = null;
    }
    headingLongPressOriginRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (headingLongPressTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(headingLongPressTimerRef.current);
      }
    };
  }, []);

  const handleHeadingPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    clearHeadingLongPress();
    headingLongPressOriginRef.current = { x: e.clientX, y: e.clientY };
    headingLongPressTimerRef.current = window.setTimeout(() => {
      headingLongPressTimerRef.current = null;
      headingLongPressOriginRef.current = null;
      onLongPressAdminTrigger?.();
    }, 700);
  };

  const handleHeadingPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = headingLongPressOriginRef.current;
    if (!origin) return;
    if (Math.abs(e.clientX - origin.x) > 12 || Math.abs(e.clientY - origin.y) > 12) {
      clearHeadingLongPress();
    }
  };

  const handleCardManualFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetItem = cardManualUploadTargetRef.current;
    cardManualUploadTargetRef.current = null;
    if (!file || !targetItem) return;

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
            resolve(reader.result);
          } else {
            reject(new Error('Не удалось прочитать видеофайл.'));
          }
        };
        reader.onerror = () => reject(new Error('Ошибка чтения видеофайла.'));
        reader.readAsDataURL(file);
      });
      const blobUrl = URL.createObjectURL(file);
      setSmoothingManualCandidate({
        blobUrl,
        dataUrl,
        mimeType: file.type || 'video/mp4',
        durationSec: 5,
      });
      setSmoothingTargetItem(targetItem);
    } catch {
      // Fallback: open modal directly so user can retry upload inside modal
      setSmoothingManualCandidate(null);
      setSmoothingTargetItem(targetItem);
    }
  };

  const toLocalDateInputStr = (iso?: string): string => {
    const clean = (iso || '').trim();
    if (clean) {
      const d = new Date(clean);
      if (!Number.isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };

  const openAdminEditModal = (item: BabyQuestionnaire) => {
    setEditingDraft({
      ...item,
      wishCorner: item.wishCorner || 'bottom-right',
    });
    setEditDateStr(toLocalDateInputStr(item.createdAtIso));
    setSyncPairVignette(true);
    setEditUploadError(null);
    lastUploadedEditFileRef.current = null;
  };

  useEffect(() => {
    if (!initialEditQuestionnaire) return;
    openAdminEditModal(initialEditQuestionnaire);
    onConsumedInitialEditQuestionnaire?.();
  }, [initialEditQuestionnaire, onConsumedInitialEditQuestionnaire]);

  const findPairSiblingRecord = (target: BabyQuestionnaire | null): BabyQuestionnaire | undefined => {
    if (!target) return undefined;
    const siblingId = target.id.endsWith('_1')
      ? `${target.id.slice(0, -2)}_2`
      : target.id.endsWith('_2')
        ? `${target.id.slice(0, -2)}_1`
        : undefined;
    if (!siblingId) return undefined;
    return questionnaires.find((q) => q.id === siblingId);
  };

  const handleEditModalVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingDraft) return;
    lastUploadedEditFileRef.current = file;
    setEditUploadError(null);
    setIsUploadingEditVideo(true);
    try {
      const mode = editingDraft.wishCorner === 'full-vignette' ? 'full-vignette' : 'circle';
      const extracted = await extractVideoCoverAndDataUrl(file, mode);
      if (extracted) {
        setEditingDraft((prev) =>
          prev
            ? {
                ...prev,
                guestPhotoDataUrl: extracted.coverDataUrl,
                voiceWishDataUrl: extracted.videoDataUrl,
              }
            : prev
        );
      } else {
        setEditUploadError('Не удалось обработать видеофайл. Пожалуйста, выберите другое видео.');
      }
    } catch {
      setEditUploadError('Ошибка при чтении видеофайла.');
    } finally {
      setIsUploadingEditVideo(false);
    }
  };

  const handleSwitchEditVignetteMode = async (nextCorner: WishCornerPosition) => {
    if (!editingDraft) return;
    setEditingDraft((prev) => (prev ? { ...prev, wishCorner: nextCorner } : prev));
    if (lastUploadedEditFileRef.current) {
      setIsUploadingEditVideo(true);
      try {
        const extracted = await extractVideoCoverAndDataUrl(
          lastUploadedEditFileRef.current,
          nextCorner === 'full-vignette' ? 'full-vignette' : 'circle'
        );
        if (extracted) {
          setEditingDraft((prev) =>
            prev
              ? {
                  ...prev,
                  wishCorner: nextCorner,
                  guestPhotoDataUrl: extracted.coverDataUrl,
                  voiceWishDataUrl: extracted.videoDataUrl,
                }
              : prev
          );
        }
      } finally {
        setIsUploadingEditVideo(false);
      }
    }
  };

  const mergeEditedDateWithOriginalTime = (
    dateStr: string,
    originalIso?: string
  ): string | undefined => {
    const cleanOrig = (originalIso || '').trim();
    const origDatePart = cleanOrig ? toLocalDateInputStr(cleanOrig) : '';
    if (origDatePart && dateStr === origDatePart) {
      return cleanOrig;
    }
    const baseParsedIso = parseCustomDateInputToIso(dateStr);
    if (!baseParsedIso) return originalIso;
    if (cleanOrig) {
      const origDateObj = new Date(cleanOrig);
      const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (match && !Number.isNaN(origDateObj.getTime())) {
        const nextDate = new Date(
          Number(match[1]),
          Number(match[2]) - 1,
          Number(match[3]),
          origDateObj.getHours(),
          origDateObj.getMinutes(),
          origDateObj.getSeconds(),
          origDateObj.getMilliseconds()
        );
        if (!Number.isNaN(nextDate.getTime())) {
          return nextDate.toISOString();
        }
      }
    }
    return baseParsedIso;
  };

  const handleSaveEditedQuestionnaire = () => {
    if (!editingDraft || !onUpdateQuestionnaires) return;
    const originalRecord =
      questionnaires.find((q) => q.id === editingDraft.id) || editingDraft;
    const baseParsedIso = mergeEditedDateWithOriginalTime(editDateStr, editingDraft.createdAtIso);
    const parsedIso = baseParsedIso || editingDraft.createdAtIso;
    const sibling = findPairSiblingRecord(editingDraft);

    let nextSplitGenders = editingDraft.vignetteSplitGenders;
    if (sibling) {
      nextSplitGenders = editingDraft.id.endsWith('_1')
        ? [editingDraft.gender, sibling.gender]
        : [sibling.gender, editingDraft.gender];
    }

    const nowUpdatedIso = new Date().toISOString();
    const candidatePrimary: BabyQuestionnaire = {
      ...editingDraft,
      parentName: (editingDraft.parentName || 'Гость').trim(),
      babyName: (editingDraft.babyName || 'Малыш').trim(),
      familyWish: (editingDraft.familyWish || POETIC_WISH_PRESETS[0].text).trim(),
      createdAtIso: parsedIso,
      vignetteSplitGenders: nextSplitGenders,
      finalBackgroundColor: editingDraft.gender === 'boy' ? 'blue' : 'pink',
    };

    const primaryChanged = hasQuestionnaireEdits(originalRecord, candidatePrimary);
    const recordsToUpdate: BabyQuestionnaire[] = [];

    if (primaryChanged) {
      recordsToUpdate.push({
        ...candidatePrimary,
        updatedAtIso: nowUpdatedIso,
      });
    }

    if (sibling && syncPairVignette) {
      const siblingIso = baseParsedIso
        ? sibling.id.endsWith('_2')
          ? baseParsedIso.replace(/\.000Z$/, '.001Z')
          : baseParsedIso
        : sibling.createdAtIso;
      const candidateSibling: BabyQuestionnaire = {
        ...sibling,
        vignetteParentName: candidatePrimary.vignetteParentName || sibling.vignetteParentName,
        vignetteRelation: candidatePrimary.vignetteRelation || sibling.vignetteRelation,
        vignetteSplitGenders: nextSplitGenders,
        guestPhotoDataUrl: candidatePrimary.guestPhotoDataUrl,
        voiceWishDataUrl: candidatePrimary.voiceWishDataUrl,
        wishCorner: candidatePrimary.wishCorner,
        familyWish: candidatePrimary.familyWish,
        createdAtIso: siblingIso,
      };
      if (hasQuestionnaireEdits(sibling, candidateSibling)) {
        recordsToUpdate.push({
          ...candidateSibling,
          updatedAtIso: nowUpdatedIso,
        });
      }
    }

    if (recordsToUpdate.length === 0) {
      setEditingDraft(null);
      return;
    }

    onUpdateQuestionnaires(recordsToUpdate);
    setEditingDraft(null);
  };

  useEffect(() => {
    if (!activePortraitItem) return;
    const unlockScroll = lockBodyScroll();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePortraitItem(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unlockScroll();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activePortraitItem]);

  useEffect(() => {
    if (!editingDraft) return;
    const unlockScroll = lockBodyScroll();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingDraft(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unlockScroll();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [Boolean(editingDraft)]);

  const targetTrueGender: BabyGender =
    secretGenderMode === 'boy' ? 'boy' : 'girl';

  const stats = computeCabinetStats(questionnaires, targetTrueGender);
  const { boyPercent, girlPercent, guessedCount, guessedPercent } = stats;

  const filteredItems = questionnaires
    .filter((item) => {
      if (filterMode === 'girl' && item.gender !== 'girl') return false;
      if (filterMode === 'boy' && item.gender !== 'boy') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchParent = (item.parentName || '').toLowerCase().includes(q);
        const matchBaby = (item.babyName || '').toLowerCase().includes(q);
        const matchRel = (item.relation || '').toLowerCase().includes(q);
        return matchParent || matchBaby || matchRel;
      }
      return true;
    })
    .sort(compareQuestionnairesNewestFirst);

  const [batchDownloadProgress, setBatchDownloadProgress] =
    useState<BatchVignetteDownloadProgress | null>(null);
  const [batchDownloadStatus, setBatchDownloadStatus] = useState<string | null>(null);

  const handleExportJson = () => {
    const dataStr = JSON.stringify(questionnaires, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `drumovs-party-predictions-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      URL.revokeObjectURL(url);
    }, 15000);
  };

  const handleDownloadAllVignettes = async () => {
    if (batchDownloadProgress) return;
    setBatchDownloadStatus(null);
    try {
      const summary = await downloadAllVignettesArchive(questionnaires, (p) => {
        setBatchDownloadProgress(p);
      });
      if (summary.downloadedCount === 0) {
        setBatchDownloadStatus(
          `Не найдено сохранённых видео-виньеток (без видео: ${summary.missingNames.length}).`
        );
      } else {
        const missingNote =
          summary.missingNames.length > 0
            ? ` · без видео (${summary.missingNames.length}): ${summary.missingNames.join(', ')}`
            : '';
        setBatchDownloadStatus(
          `Скачано видео-виньеток: ${summary.downloadedCount} из ${summary.totalCount}${missingNote}`
        );
      }
    } catch (err) {
      console.error('Cabinet batch vignette download failed:', err);
      setBatchDownloadStatus('Не удалось скачать архив видео-виньеток. Попробуйте ещё раз.');
    } finally {
      setBatchDownloadProgress(null);
    }
  };

  return (
    <section
      id="cabinet-section"
      aria-labelledby="cabinet-heading"
      className="max-w-[760px] w-full mx-auto px-2.5 sm:px-4 py-3 sm:py-4 space-y-3.5 overflow-x-hidden"
    >
      {/* Hero Banner styled as a Symmetrical Soft Pastel Stitched Cloud Card matching TopBar */}
      <div className="cloud-card-pink p-1">
        <div
          data-testid="cabinet-hero-stitch-card"
          className="cloud-stitch-pink p-3 sm:p-4 space-y-2.5 bg-white"
        >
          {/* Top Row: Left Heart Emblem + Symmetrical Centered Title Plaque + Right Count Badge matching TopBar */}
          <div className="flex items-center justify-between gap-2 sm:gap-2.5">
            <HeartOnlyEmblem className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />

            <div
              data-testid="cabinet-title-plaque"
              onPointerDown={handleHeadingPointerDown}
              onPointerMove={handleHeadingPointerMove}
              onPointerUp={clearHeadingLongPress}
              onPointerCancel={clearHeadingLongPress}
              onPointerLeave={clearHeadingLongPress}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-2xl bg-white border border-dashed border-[#FAD2E1] text-center flex flex-col items-center justify-center select-none touch-manipulation"
            >
              <div className="inline-flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.11em] text-[#7A7288] whitespace-nowrap">
                <span className="text-[#F497B6]" aria-hidden="true">♛</span>
                <span>Семья Друмовых</span>
                <span className="text-[#7CC6F2]" aria-hidden="true">★</span>
              </div>

              <h1
                id="cabinet-heading"
                className="font-display text-[19px] sm:text-2xl font-extrabold text-[#4A4453] leading-tight text-center whitespace-nowrap"
              >
                Книга предсказаний
              </h1>
            </div>

            <div
              data-testid="cabinet-header-count-badge"
              className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-2xl bg-white border border-dashed border-[#FAD2E1] inline-flex flex-col items-center justify-center leading-none select-none"
              aria-label={`Всего анкет: ${stats.totalCount}`}
            >
              <span className="font-display text-sm sm:text-base font-extrabold text-[#4A4453]">
                {stats.totalCount}
              </span>
              <span className="text-[8px] font-extrabold uppercase tracking-wider text-[#7A7288] mt-0.5">
                анкет
              </span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-[#6E6878] font-medium text-center leading-relaxed max-w-xs sm:max-w-md mx-auto">
            <span className="block">Тёплые пожелания, интуиция родных</span>
            <span className="block">и памятные виньетки в ожидании чуда</span>
          </p>

          <div className="pt-0.5 space-y-2">
            <button
              type="button"
              onClick={onStartNewQuestionnaire}
              className="btn-nursery-bg w-full h-10 inline-flex items-center justify-center gap-2 px-4 text-xs sm:text-sm font-extrabold rounded-xl cursor-pointer shadow-2xs"
            >
              <UserPlus className="w-4 h-4 text-[#4A8DB7] shrink-0" />
              <span>Заполнить ещё анкету</span>
            </button>

            {isAdminUnlocked && (
              <div
                data-testid="cabinet-admin-tools-box"
                className="pt-2.5 mt-2 border-t border-dashed border-[#CBE6FA] space-y-2"
              >
                <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] font-bold text-[#6E677A]">
                  <span>Инструменты администратора</span>
                  <span>видны только вам</span>
                </div>

                {onStartAdminRestoreQuestionnaire && (
                  <button
                    type="button"
                    data-testid="cabinet-admin-restore-questionnaire-btn"
                    onClick={onStartAdminRestoreQuestionnaire}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-extrabold text-[#1E6091] bg-gradient-to-r from-[#DCEFFE] via-[#FFF9FC] to-[#FCE4EE] border-[1.5px] border-dashed border-[#7CC6F2] hover:border-[#3B97E3] rounded-xl transition-all cursor-pointer shadow-2xs"
                  >
                    <Film className="w-4 h-4 text-[#D84378] shrink-0" />
                    <span>Добавить анкету за гостя (с датой и видео из галереи)</span>
                  </button>
                )}

                <div className="space-y-2">
                  <button
                    type="button"
                    data-testid="cabinet-download-questionnaires-btn"
                    onClick={handleExportJson}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-[#356F9C] bg-[#F2F9FE] border border-dashed border-[#A8D8F8] hover:bg-[#E6F4FE] rounded-xl transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#5B9BD5] shrink-0" />
                    <span>Скачать анкеты</span>
                  </button>

                  <button
                    type="button"
                    data-testid="cabinet-download-all-vignettes-btn"
                    disabled={questionnaires.length === 0 || Boolean(batchDownloadProgress)}
                    onClick={() => void handleDownloadAllVignettes()}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-extrabold text-[#AD3967] bg-[#FFF0F6] border border-dashed border-[#F497B6] hover:bg-[#FCE4EE] rounded-xl transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Film className="w-3.5 h-3.5 text-[#D84378] shrink-0" />
                    <span>
                      {batchDownloadProgress
                        ? `Скачивание ${batchDownloadProgress.processed} из ${batchDownloadProgress.total}...`
                        : 'Скачать видеовиньетки'}
                    </span>
                  </button>

                  {batchDownloadStatus && (
                    <p
                      data-testid="cabinet-download-all-vignettes-status"
                      className="text-[11px] font-bold text-[#4A4453] text-center bg-white/90 px-2.5 py-1.5 rounded-lg border border-dashed border-[#CBE6FA]"
                    >
                      {batchDownloadStatus}
                    </p>
                  )}

                  {onClearAllQuestionnaires && questionnaires.length > 0 && (
                    <button
                      type="button"
                      data-testid="cabinet-admin-clear-all-btn"
                      onClick={() => setConfirmClearAllOpen(true)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-extrabold text-[#B83B62] bg-[#FFF4F7] border border-dashed border-[#F2B3C8] hover:bg-[#FCE3EC] rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Очистить всю книгу</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {isAdminUnlocked && confirmClearAllOpen && onClearAllQuestionnaires && (
              <div
                role="alertdialog"
                aria-modal="false"
                aria-label="Подтверждение удаления всей истории"
                data-testid="cabinet-clear-all-confirm-box"
                className="p-3 sm:p-3.5 rounded-2xl bg-[#FFF5F8] border-[1.5px] border-dashed border-[#E88BA8] space-y-2.5 text-center shadow-xs"
              >
                <p className="text-xs sm:text-sm font-extrabold text-[#B83B62]">
                  Вы точно хотите удалить всю историю?
                </p>
                <p className="text-[11px] sm:text-xs text-[#787185]">
                  Все анкеты, предсказания и памятные видео-виньетки гостей будут удалены со всех устройств без возможности возврата.
                </p>
                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    data-testid="cabinet-confirm-clear-all-cancel-btn"
                    onClick={() => setConfirmClearAllOpen(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-[#4A4453] bg-white border border-dashed border-[#CBE6FA] hover:bg-[#F2F9FE] transition-colors cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    data-testid="cabinet-confirm-clear-all-yes-btn"
                    onClick={() => {
                      setConfirmClearAllOpen(false);
                      onClearAllQuestionnaires();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-white bg-[#D45B7A] hover:bg-[#B84764] transition-colors cursor-pointer shadow-2xs"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Да, удалить всю историю</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Standalone True Gender Reveal Plaque above Summary Cards */}
      <div className={targetTrueGender === 'boy' ? 'cloud-card-blue p-1' : 'cloud-card-pink p-1'}>
        <div
          data-testid="cabinet-true-gender-banner"
          className={`px-4 py-3 sm:py-3.5 text-center ${
            targetTrueGender === 'boy'
              ? 'cloud-stitch-blue bg-gradient-to-r from-[#EFF8FF] via-[#F8FCFF] to-[#E8F4FE]'
              : 'cloud-stitch-pink bg-gradient-to-r from-[#FFF0F6] via-[#FFF8FB] to-[#FFEAF3]'
          }`}
        >
          <div
            className={`text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.14em] ${
              targetTrueGender === 'boy' ? 'text-[#5A8CAE]' : 'text-[#D17E9F]'
            }`}
          >
            Истинный пол
          </div>
          <div
            data-testid="cabinet-true-gender-label"
            data-true-gender={targetTrueGender}
            className={`font-display text-[22px] sm:text-[26px] font-extrabold leading-snug mt-0.5 ${
              targetTrueGender === 'boy' ? 'text-[#4A8DB7]' : 'text-[#DE749D]'
            }`}
          >
            {targetTrueGender === 'boy'
              ? '★ Малыш Друмов (Мальчик)'
              : '♛ Малышка Друмова (Девочка)'}
          </div>
        </div>
      </div>

      {/* 3 Soft Pastel Stitched Cloud Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="cloud-card-blue p-1">
          <div className="cloud-stitch-blue p-3.5 sm:p-4 h-full flex flex-col justify-between space-y-2.5 bg-white/95">
            <div className="flex items-center justify-between gap-2 text-xs font-extrabold tracking-wider text-[#857F92] uppercase">
              <span className="truncate">ГОЛОСОВАНИЕ СЕМЬИ</span>
              <span className="font-mono tabular-nums text-[#5B9BD5] shrink-0">
                Анкет: {stats.totalCount}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between text-[11px] sm:text-xs font-extrabold gap-1.5">
              <span className="text-[#4A8DB7] font-mono tabular-nums">
                ★ Малыш Друмов {boyPercent}% ({stats.boyCount})
              </span>
              <span className="text-[#C86D8E] font-mono tabular-nums">
                ♛ Малышка Друмова {girlPercent}% ({stats.girlCount})
              </span>
            </div>

            <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#F2F9FE] p-0.5 border border-[#D4ECFC]">
              <div
                className="h-full bg-[#84CAFA] rounded-l-full transition-all duration-300"
                style={{ width: `${boyPercent}%` }}
              />
              <div
                className="h-full bg-[#F6A5C0] rounded-r-full transition-all duration-300"
                style={{ width: `${girlPercent}%` }}
              />
            </div>

            <p className="text-xs text-center text-[#857F92] font-medium">
              {boyPercent === girlPercent
                ? 'Интуиция семьи разделилась ровно поровну!'
                : boyPercent > girlPercent
                  ? 'Большинство голосов за Малыша Друмова!'
                  : 'Большинство голосов за Малышку Друмову!'}
            </p>
          </div>
        </div>

        <div className="cloud-card-pink p-1">
          <div
            data-testid="intuition-accuracy-card"
            className="cloud-stitch-pink p-3.5 sm:p-4 h-full flex flex-col justify-between space-y-2 bg-white/95"
          >
            <div className="flex items-center justify-between text-xs font-extrabold tracking-wider text-[#857F92] uppercase">
              <span>СТАТИСТИКА УГАДАВШИХ</span>
              <Award className="w-4 h-4 text-[#E598B4] shrink-0" />
            </div>

            <div className="flex items-baseline gap-2 flex-wrap">
              <span
                data-testid="cabinet-total-count"
                className="font-display text-3xl sm:text-4xl font-extrabold text-[#4A4453]"
              >
                {guessedPercent}%
              </span>
              <span
                data-testid="cabinet-guessed-summary"
                className="text-xs sm:text-sm text-[#3B7EA8] font-extrabold"
              >
                Угадали: {guessedCount} из {stats.totalCount}
              </span>
            </div>

            <div className="space-y-1.5 pt-0.5">
              <div className="text-[11px] font-extrabold tracking-wide text-[#2D8862] uppercase">
                <span>✓ УГАДАЛИ</span>
              </div>

              {stats.guessedNames.length > 0 && (
                <div
                  data-testid="guessed-guests-badges"
                  className="flex flex-wrap gap-1"
                >
                  {Array.from(new Set(stats.guessedNames)).map((gName, idx) => (
                    <span
                      key={`guessed-${gName}-${idx}`}
                      data-testid={`guessed-guest-badge-${idx}`}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold border border-dashed bg-[#EEFAF3] text-[#2D8862] border-[#8FD9B8]"
                    >
                      ✓ {gName}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-dashed border-[#FECACA]">
              <div
                data-testid="not-guessed-heading"
                className="text-[11px] font-extrabold tracking-wide text-[#DC2626] uppercase"
              >
                <span>✗ НЕ УГАДАЛИ</span>
              </div>

              {stats.notGuessedNames.length > 0 && (
                <div
                  data-testid="not-guessed-guests-badges"
                  className="flex flex-wrap gap-1"
                >
                  {Array.from(new Set(stats.notGuessedNames)).map((gName, idx) => (
                    <span
                      key={`missed-${gName}-${idx}`}
                      data-testid={`not-guessed-guest-badge-${idx}`}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold border border-dashed bg-[#FEF2F2] text-[#DC2626] border-[#FCA5A5]"
                    >
                      ✗ {gName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {(() => {
          const popularNamesWithGender = stats.popularNames.map((name) => ({
            name,
            gender: resolvePopularNameGender(name, questionnaires),
          }));
          const girlNameCount = popularNamesWithGender.filter((n) => n.gender === 'girl').length;
          const boyNameCount = popularNamesWithGender.filter((n) => n.gender === 'boy').length;
          const isPopularCardPink =
            popularNamesWithGender.length > 0
              ? girlNameCount > boyNameCount ||
                (girlNameCount === boyNameCount && popularNamesWithGender[0].gender === 'girl')
              : stats.girlCount > stats.boyCount;

          return (
            <div
              data-testid="cabinet-popular-names-card"
              className={`${isPopularCardPink ? 'cloud-card-pink' : 'cloud-card-blue'} p-1`}
            >
              <div
                className={`${
                  isPopularCardPink ? 'cloud-stitch-pink' : 'cloud-stitch-blue'
                } p-3.5 sm:p-4 h-full flex flex-col justify-between space-y-2.5 bg-white/95`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold tracking-wider text-[#857F92] uppercase">
                  <span>ЛЮБИМЫЕ ИМЕНА БЛИЗКИХ</span>
                  <Sparkles
                    className={`w-4 h-4 shrink-0 ${
                      isPopularCardPink ? 'text-[#E598B4]' : 'text-[#7CC6F2]'
                    }`}
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {popularNamesWithGender.length === 0 ? (
                    <span className="text-xs text-[#857F92]">Пока нет имён</span>
                  ) : (
                    popularNamesWithGender.map(({ name, gender }) => (
                      <span
                        key={name}
                        data-testid={`popular-name-chip-${name}`}
                        data-gender={gender}
                        className={`px-2.5 py-1 text-xs font-bold rounded-xl border border-dashed ${
                          gender === 'boy'
                            ? 'bg-[#F2F9FE] text-[#4A8DB7] border-[#A8D8F8]'
                            : 'bg-[#FFF5F9] text-[#C86D8E] border-[#F7BFD5]'
                        }`}
                      >
                        {name}
                      </span>
                    ))
                  )}
                </div>

                <p className="text-xs text-[#857F92] font-medium">
                  Предложенные имена из семейных анкет
                </p>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Filter Tabs & Search */}
      <div className="cloud-card-blue p-1">
        <div className="cloud-stitch-blue p-3 sm:p-4 space-y-2.5 bg-white/95">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="filter-tab-all"
              onClick={() => setFilterMode('all')}
              className={`col-span-2 sm:col-span-1 h-9 px-2.5 text-xs font-extrabold rounded-xl border-[1.5px] border-dashed transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] cursor-pointer inline-flex items-center justify-center text-center ${
                filterMode === 'all'
                  ? 'btn-filter-all-pink-blue text-[#4A4453]'
                  : 'btn-filter-all-pink-blue-soft text-[#6E6878] opacity-90 hover:opacity-100'
              }`}
            >
              Все анкеты ({stats.totalCount})
            </button>

            <button
              type="button"
              data-testid="filter-tab-girl"
              onClick={() => setFilterMode('girl')}
              className={`h-9 px-2.5 text-xs font-bold rounded-xl border-[1.5px] border-dashed transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] cursor-pointer inline-flex items-center justify-center text-center ${
                filterMode === 'girl'
                  ? 'bg-[#FFF5F9] text-[#C86D8E] border-[#F5B0CB]'
                  : 'bg-[#F9FBFD] text-[#787185] border-[#E2EEF9] hover:border-[#F7BFD5]'
              }`}
            >
              ♛ Малышка ({stats.girlCount})
            </button>

            <button
              type="button"
              data-testid="filter-tab-boy"
              onClick={() => setFilterMode('boy')}
              className={`h-9 px-2.5 text-xs font-bold rounded-xl border-[1.5px] border-dashed transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] cursor-pointer inline-flex items-center justify-center text-center ${
                filterMode === 'boy'
                  ? 'bg-[#F2F9FE] text-[#4A8DB7] border-[#96CEF5]'
                  : 'bg-[#F9FBFD] text-[#787185] border-[#E2EEF9] hover:border-[#C5E4FA]'
              }`}
            >
              ★ Малыш ({stats.boyCount})
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#7CC6F2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по имени гостя..."
              aria-label="Поиск по имени гостя"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F8FCFF] border-[1.5px] border-dashed border-[#BDE3FA] rounded-2xl text-[#4A4453] placeholder:text-[#9E97A8] focus:outline-none focus:border-[#7CC6F2]"
            />
          </div>
        </div>
      </div>

      {/* Guest Prediction Stitched Cloud Cards */}
      <div className="space-y-3.5 transition-opacity duration-200">
        {filteredItems.length === 0 ? (
          <div
            data-testid="cabinet-empty-state"
            className="cloud-card-blue p-1 text-center"
          >
            <div className="cloud-stitch-blue p-6 sm:p-8 bg-white/95 space-y-3">
              <p className="text-base font-extrabold text-[#4A4453]">
                История предсказаний пуста
              </p>
              <button
                type="button"
                onClick={onStartNewQuestionnaire}
                className="btn-nursery-bg inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-[#4A8DB7]" />
                <span>Заполнить первую анкету</span>
              </button>
            </div>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isExactMatch = item.gender === targetTrueGender;
            const isBoy = item.gender === 'boy';
            const deduplicatedGuest = formatGuestSignature(item.parentName, item.relation);

            return (
              <article
                key={item.id}
                data-testid="saved-questionnaire-card"
                data-guest-id={item.id}
                className={`${
                  isBoy ? 'cloud-card-blue' : 'cloud-card-pink'
                } prediction-book-card-perf p-1 sm:p-1.5 transition-all duration-300 overflow-hidden`}
              >
                <div
                  className={`${
                    isBoy ? 'cloud-stitch-blue' : 'cloud-stitch-pink'
                  } p-3 sm:p-5 space-y-3 transition-colors duration-300 bg-white/95`}
                >
                  {/* Top Header Block with Gentle Dreamy Pastel Seal on Top-Right */}
                  <div className="relative overflow-hidden py-1 min-h-[144px] sm:min-h-[164px] flex flex-col justify-center">
                    {/* Large Soft Translucent Pastel Cosmic/Princess Seal in Top-Right Empty Space */}
                    {(() => {
                      const sealUid = item.id.replace(/[^a-zA-Z0-9_-]/g, '_');
                      return (
                        <div
                          data-testid="card-gender-tattoo-stamp"
                          data-stamp-gender={isBoy ? 'boy' : 'girl'}
                          aria-hidden="true"
                          className={`pointer-events-none select-none absolute top-1/2 -translate-y-1/2 right-0 sm:right-2 z-0 w-[140px] h-[140px] sm:w-[162px] sm:h-[162px] opacity-[0.62] transition-transform duration-300 ${
                            isBoy ? 'rotate-[7deg]' : '-rotate-[7deg]'
                          }`}
                        >
                          <svg viewBox="0 0 120 120" className="w-full h-full overflow-visible">
                            <defs>
                              <radialGradient id={`seal-dome-${sealUid}`} cx="35%" cy="30%" r="72%">
                                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                                <stop
                                  offset="50%"
                                  stopColor={isBoy ? '#EBF7FF' : '#FFF1F6'}
                                  stopOpacity="0.72"
                                />
                                <stop
                                  offset="86%"
                                  stopColor={isBoy ? '#C2E4FB' : '#FAD0E1'}
                                  stopOpacity="0.56"
                                />
                                <stop
                                  offset="100%"
                                  stopColor={isBoy ? '#9BD1F5' : '#EEACC6'}
                                  stopOpacity="0.6"
                                />
                              </radialGradient>

                              <linearGradient id={`seal-bevel-${sealUid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                                <stop
                                  offset="52%"
                                  stopColor={isBoy ? '#B5DFF9' : '#F8C6D9'}
                                  stopOpacity="0.65"
                                />
                                <stop
                                  offset="100%"
                                  stopColor={isBoy ? '#7DC0EB' : '#E394B3'}
                                  stopOpacity="0.72"
                                />
                              </linearGradient>

                              <linearGradient id={`seal-center-${sealUid}`} x1="20%" y1="12%" x2="85%" y2="90%">
                                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                                <stop
                                  offset="46%"
                                  stopColor={isBoy ? '#C9E9FD' : '#FCD7E5'}
                                  stopOpacity="0.78"
                                />
                                <stop
                                  offset="100%"
                                  stopColor={isBoy ? '#7BC0EE' : '#E58FB1'}
                                  stopOpacity="0.82"
                                />
                              </linearGradient>

                              <radialGradient id={`seal-pearl-${sealUid}`} cx="34%" cy="30%" r="68%">
                                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
                                <stop offset="60%" stopColor="#FCD4E3" stopOpacity="0.85" />
                                <stop offset="100%" stopColor="#E18EAD" stopOpacity="0.85" />
                              </radialGradient>

                              <path id={`seal-arc-top-${sealUid}`} d="M 23.2,60 A 36.8,36.8 0 1,1 96.8,60" />
                              <path id={`seal-arc-bot-${sealUid}`} d="M 18.5,60 A 41.5,41.5 0 0,0 101.5,60" />
                            </defs>

                            {/* Soft Cloud-Petal Pastel Seal Body */}
                            <g>
                              <path
                                d={SEAL_SCALLOP_PATH}
                                transform="translate(0.9, 1.4)"
                                fill={isBoy ? 'rgba(124, 195, 240, 0.22)' : 'rgba(229, 143, 177, 0.22)'}
                              />
                              <path
                                d={SEAL_SCALLOP_PATH}
                                fill={`url(#seal-dome-${sealUid})`}
                                stroke={`url(#seal-bevel-${sealUid})`}
                                strokeWidth="1.2"
                              />
                            </g>

                            {/* Delicate Pearlescent Outer Hairline & Dotted Stardust Track */}
                            <circle
                              cx="60"
                              cy="60"
                              r="46.8"
                              fill="none"
                              stroke="#FFFFFF"
                              strokeWidth="1.0"
                              opacity="0.72"
                            />
                            <circle
                              cx="60"
                              cy="60"
                              r="44.9"
                              fill="none"
                              stroke={isBoy ? '#82C3EE' : '#E597B6'}
                              strokeWidth="1.15"
                              strokeDasharray="0.9 3.6"
                              strokeLinecap="round"
                              opacity="0.65"
                            />
                            <circle
                              cx="60"
                              cy="60"
                              r="32.5"
                              fill={isBoy ? 'rgba(242, 250, 255, 0.48)' : 'rgba(255, 246, 250, 0.5)'}
                              stroke={`url(#seal-bevel-${sealUid})`}
                              strokeWidth="1.05"
                            />

                            {/* Gentle Pastel Curved Lettering */}
                            <text
                              fontSize="6.4"
                              fontWeight="700"
                              letterSpacing="1.5"
                              fill={isBoy ? '#69AEE0' : '#DA80A3'}
                              opacity="0.72"
                            >
                              <textPath
                                href={`#seal-arc-top-${sealUid}`}
                                startOffset="50%"
                                textAnchor="middle"
                              >
                                DRUMOV&apos;S PARTY
                              </textPath>
                            </text>
                            <text
                              fontSize="6.1"
                              fontWeight="700"
                              letterSpacing="1.6"
                              fill={isBoy ? '#69AEE0' : '#DA80A3'}
                              opacity="0.68"
                            >
                              <textPath
                                href={`#seal-arc-bot-${sealUid}`}
                                startOffset="50%"
                                textAnchor="middle"
                              >
                                {isBoy ? '✦ МАЛЫШ ✦' : '♡ МАЛЫШКА ♡'}
                              </textPath>
                            </text>

                            {/* Soft Dreamy Centerpiece */}
                            {isBoy ? (
                              <g>
                                {/* Orbiting cosmic stardust trail behind the star */}
                                <ellipse
                                  cx="60"
                                  cy="60"
                                  rx="26.5"
                                  ry="9.5"
                                  transform="rotate(-24 60 60)"
                                  fill="none"
                                  stroke="#8AC8F0"
                                  strokeWidth="1.0"
                                  strokeDasharray="3.2 2.4"
                                  opacity="0.62"
                                />
                                {/* Soft pillowy glow behind celestial star */}
                                <path
                                  d={SEAL_COSMIC_STAR_PATH}
                                  transform="translate(1.0, 1.4)"
                                  fill="rgba(116, 189, 238, 0.24)"
                                />
                                <path
                                  d={SEAL_COSMIC_STAR_PATH}
                                  transform="translate(-0.6, -0.6)"
                                  fill="rgba(255, 255, 255, 0.86)"
                                />
                                {/* Smooth rounded dreamy cosmic star */}
                                <path
                                  d={SEAL_COSMIC_STAR_PATH}
                                  fill={`url(#seal-center-${sealUid})`}
                                  stroke="#72BBE9"
                                  strokeWidth="1.15"
                                  strokeLinejoin="round"
                                />
                                {/* Inner dreamy star highlight */}
                                <circle cx="56" cy="55.5" r="4.5" fill="#FFFFFF" opacity="0.48" />
                                {/* Tiny orbiting planet & 4-point celestial sparkles */}
                                <circle
                                  cx="82.5"
                                  cy="49.5"
                                  r="2.4"
                                  fill="#FFFFFF"
                                  stroke="#7ABFE9"
                                  strokeWidth="0.85"
                                />
                                <path
                                  d="M 41 44 Q 41 47.2 44.2 47.2 Q 41 47.2 41 50.4 Q 41 47.2 37.8 47.2 Q 41 47.2 41 44 Z"
                                  fill="#FFFFFF"
                                  stroke="#8AC8F0"
                                  strokeWidth="0.45"
                                />
                                <path
                                  d="M 79 71.5 Q 79 73.8 81.3 73.8 Q 79 73.8 79 76.1 Q 79 73.8 76.7 73.8 Q 79 73.8 79 71.5 Z"
                                  fill="#FFFFFF"
                                  stroke="#8AC8F0"
                                  strokeWidth="0.45"
                                />
                                <circle cx="43.5" cy="74" r="1.25" fill="#8AC8F0" opacity="0.7" />
                              </g>
                            ) : (
                              <g>
                                {/* Soft pillowy shadow under fairytale crown */}
                                <g
                                  transform="translate(1.0, 1.4)"
                                  fill="rgba(218, 128, 163, 0.24)"
                                >
                                  <path d="M37.5 72 Q33.5 59 33 50.5 Q42.5 58 47.5 60 Q54 48 60 40.5 Q66 48 72.5 60 Q77.5 58 87 50.5 Q86.5 59 82.5 72 Q60 76 37.5 72 Z" />
                                  <path d="M38.5 75.5 Q60 79.8 81.5 75.5 L80.5 79.8 Q60 84 39.5 79.8 Z" />
                                </g>
                                <g
                                  transform="translate(-0.6, -0.6)"
                                  fill="rgba(255, 255, 255, 0.88)"
                                >
                                  <path d="M37.5 72 Q33.5 59 33 50.5 Q42.5 58 47.5 60 Q54 48 60 40.5 Q66 48 72.5 60 Q77.5 58 87 50.5 Q86.5 59 82.5 72 Q60 76 37.5 72 Z" />
                                  <path d="M38.5 75.5 Q60 79.8 81.5 75.5 L80.5 79.8 Q60 84 39.5 79.8 Z" />
                                </g>
                                {/* Main soft arched fairytale crown */}
                                <path
                                  d="M37.5 72 Q33.5 59 33 50.5 Q42.5 58 47.5 60 Q54 48 60 40.5 Q66 48 72.5 60 Q77.5 58 87 50.5 Q86.5 59 82.5 72 Q60 76 37.5 72 Z"
                                  fill={`url(#seal-center-${sealUid})`}
                                  stroke="#DF8AAB"
                                  strokeWidth="1.15"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M60 43 L60 72.5"
                                  stroke="#FFFFFF"
                                  strokeWidth="1.0"
                                  opacity="0.65"
                                />
                                <path
                                  d="M38.5 75.5 Q60 79.8 81.5 75.5 L80.5 79.8 Q60 84 39.5 79.8 Z"
                                  fill={`url(#seal-center-${sealUid})`}
                                  stroke="#DF8AAB"
                                  strokeWidth="1.05"
                                  strokeLinejoin="round"
                                />
                                {/* 3 Soft Luminous Tip Pearls */}
                                {[
                                  { cx: 33, cy: 48, r: 2.6 },
                                  { cx: 60, cy: 38, r: 3.1 },
                                  { cx: 87, cy: 48, r: 2.6 },
                                ].map((pearl, pIdx) => (
                                  <g key={pIdx}>
                                    <circle
                                      cx={pearl.cx}
                                      cy={pearl.cy}
                                      r={pearl.r}
                                      fill={`url(#seal-pearl-${sealUid})`}
                                      stroke="#DF8AAB"
                                      strokeWidth="0.95"
                                    />
                                    <circle
                                      cx={pearl.cx - pearl.r * 0.28}
                                      cy={pearl.cy - pearl.r * 0.28}
                                      r={pearl.r * 0.28}
                                      fill="#FFFFFF"
                                      opacity="0.92"
                                    />
                                  </g>
                                ))}
                                {/* Soft Rose Quartz Heart-Gem */}
                                <path
                                  d="M60 58.2 C58.2 55.8, 55.2 57.6, 57.4 61 L60 64.2 L62.6 61 C64.8 57.6, 61.8 55.8, 60 58.2 Z"
                                  fill="#FFFFFF"
                                  fillOpacity="0.82"
                                  stroke="#DF8AAB"
                                  strokeWidth="0.85"
                                />
                                {/* Gentle sparkles */}
                                <path
                                  d="M 43.5 39.5 Q 43.5 42.2 46.2 42.2 Q 43.5 42.2 43.5 44.9 Q 43.5 42.2 40.8 42.2 Q 43.5 42.2 43.5 39.5 Z"
                                  fill="#FFFFFF"
                                  stroke="#E597B6"
                                  strokeWidth="0.45"
                                />
                                <path
                                  d="M 76.5 40.5 Q 76.5 42.6 78.6 42.6 Q 76.5 42.6 76.5 44.7 Q 76.5 42.6 74.4 42.6 Q 76.5 42.6 76.5 40.5 Z"
                                  fill="#FFFFFF"
                                  stroke="#E597B6"
                                  strokeWidth="0.45"
                                />
                              </g>
                            )}
                          </svg>
                        </div>
                      );
                    })()}

                    <div className="relative z-10 space-y-2.5 sm:space-y-3">
                      <div className="flex flex-col items-start gap-2">
                        <div className="min-w-0 w-full">
                          {(() => {
                            const guestTitleSplit = splitTextWithParensToSecondLine(deduplicatedGuest);
                            const guestParticipantColor = getGuestParticipantGenderColor(
                              item.parentName,
                              item.relation
                            );
                            return (
                              <div className="flex flex-wrap items-center gap-2">
                                <h2
                                  data-testid="card-guest-gender-badge"
                                  data-guest-color={guestParticipantColor}
                                  className={`inline-flex flex-col px-3 py-1 rounded-xl border font-display text-lg sm:text-xl font-extrabold break-words leading-tight transition-colors ${
                                    guestParticipantColor === 'blue'
                                      ? 'bg-[#E6F4FF] border-[#7CC4FA] text-[#0B4A6F]'
                                      : 'bg-[#FCE7F3] border-[#F472B6] text-[#831843]'
                                  }`}
                                >
                                  <span className="block">{guestTitleSplit.mainText}</span>
                                  {guestTitleSplit.parensText && (
                                    <span className="block text-sm sm:text-base opacity-90 mt-0.5">
                                      {guestTitleSplit.parensText}
                                    </span>
                                  )}
                                </h2>
                              </div>
                            );
                          })()}
                          <div
                            data-testid="card-match-status-line"
                            className="flex items-center gap-1.5 text-xs font-bold mt-2"
                          >
                            {isExactMatch ? (
                              <span className="inline-flex items-center gap-1.5 text-[#3B7EA8]">
                                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#C86D8E]" />
                                <span>Интуиция угадала!</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[#9E97A8]">
                                <XCircle className="w-4 h-4 shrink-0" />
                                <span>Сюрприз судьбы</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            data-testid="card-selected-gender-pill"
                            className={`px-3 py-1 rounded-2xl text-xs font-extrabold border-[1.5px] border-dashed shrink-0 ${
                              isBoy
                                ? 'bg-[#F2F9FE] text-[#4A8DB7] border-[#A8D8F8]'
                                : 'bg-[#FFF5F9] text-[#C86D8E] border-[#F7BFD5]'
                            }`}
                          >
                            {isBoy ? 'Малыш Друмов' : 'Малышка Друмова'}
                          </span>
                        </div>
                      </div>

                      {/* Baby Name Line */}
                      <div
                        data-testid="card-baby-name-line"
                        className="text-xs text-[#857F92] font-medium break-words"
                      >
                        Имя ребёнка: <strong>{item.babyName}</strong>
                      </div>
                    </div>
                  </div>

                  {/* All 10 Questions Summary */}
                  <div
                    data-testid="card-answers-list"
                    className={`rounded-2xl p-3 sm:p-4 text-xs border border-dashed divide-y divide-dashed ${
                      isBoy
                        ? 'bg-[#F7FBFF] border-[#CBE6FA] divide-[#DCEFFC]'
                        : 'bg-[#FFF9FC] border-[#FAD2E1] divide-[#FBE2EC]'
                    }`}
                  >
                    {[
                      { label: '1. Внешне похож(а):', value: item.resemblance, emphasize: false },
                      { label: '2. Чьи глаза:', value: item.eyeColor, emphasize: false },
                      { label: '3. Чьи волосы:', value: item.hairColor, emphasize: false },
                      { label: '4. Чей будет носик:', value: item.gait, emphasize: false },
                      { label: '5. Главный авторитет:', value: item.noseShape, emphasize: false },
                      {
                        label: '6. На кого обижается:',
                        value: item.sleepHabit || SLEEP_OPTIONS[0],
                        emphasize: false,
                      },
                      {
                        label: '7. Чья улыбка:',
                        value: item.humor || HUMOR_OPTIONS[0],
                        emphasize: false,
                      },
                      {
                        label: '8. Кто будет баловать:',
                        value: item.appetite || APPETITE_OPTIONS[0],
                        emphasize: false,
                      },
                      { label: '9. Темперамент:', value: item.character, emphasize: false },
                      {
                        label: '10. Первое слово:',
                        value: item.firstWord || FIRST_WORD_OPTIONS[0],
                        emphasize: false,
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 py-1.5 first:pt-0 last:pb-0"
                      >
                        <span className="text-[#857F92] whitespace-nowrap">{row.label}</span>
                        <span
                          className={`${
                            row.emphasize
                              ? 'font-extrabold text-[#4A4453]'
                              : 'font-semibold text-[#5A5365]'
                          } text-right [overflow-wrap:anywhere] leading-snug`}
                        >
                          <PastelEmojiText text={row.value} />
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Video Vignette with Automatic Live Motion & Wish (loads and plays automatically inline) */}
                  <div
                    data-testid="history-card-video-vignette"
                    className="relative"
                  >
                    <PhotoWithCornerWish
                      questionnaireId={item.id}
                      photoSrc={item.guestPhotoDataUrl}
                      livePhotoDataUrl={item.voiceWishDataUrl}
                      parentName={item.parentName}
                      vignetteParentName={item.vignetteParentName}
                      relation={item.relation}
                      vignetteRelation={item.vignetteRelation}
                      babyName={item.babyName}
                      gender={item.gender}
                      splitGenders={item.vignetteSplitGenders}
                      familyWish={item.familyWish || POETIC_WISH_PRESETS[0].text}
                      wishCorner={item.wishCorner || 'bottom-right'}
                      createdAtIso={item.createdAtIso}
                      compact
                      animateInHistory
                    />
                  </div>

                  {/* Symmetrical Card Footer Actions: Baby Portrait Modal, Download Video Vignette, Edit, and Delete */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="cabinet-view-baby-portrait-btn"
                      onClick={() => setActivePortraitItem(item)}
                      className="btn-nursery-bg w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-extrabold cursor-pointer"
                    >
                      <Smile className="w-3.5 h-3.5 text-[#3B7EA8] shrink-0" />
                      <span>Портрет ребёнка</span>
                    </button>

                    <button
                      type="button"
                      data-testid="cabinet-download-video-vignette-btn"
                      disabled={downloadingVideoId === item.id}
                      onClick={async () => {
                        if (downloadingVideoId) return;
                        setDownloadingVideoId(item.id);
                        try {
                          if (
                            shouldRenderReadyMadeFullVignette(
                              item.wishCorner,
                              item.guestPhotoDataUrl,
                              item.voiceWishDataUrl
                            ) &&
                            (item.voiceWishDataUrl || item.id)
                          ) {
                            await downloadSingleVideoFile(
                              item.voiceWishDataUrl || '',
                              `${item.vignetteParentName || item.parentName || 'vignette'}_vignette`,
                              item.id
                            );
                          } else {
                            await downloadVignetteCompositeVideo({
                              questionnaireId: item.id,
                              photoDataUrl: item.guestPhotoDataUrl,
                              livePhotoDataUrl: item.voiceWishDataUrl,
                              parentName: item.vignetteParentName || item.parentName,
                              relation: item.vignetteRelation || item.relation,
                              babyName: item.babyName,
                              gender: item.gender,
                              splitGenders: item.vignetteSplitGenders,
                              familyWish: item.familyWish || POETIC_WISH_PRESETS[0].text,
                              wishCorner: item.wishCorner || 'bottom-right',
                              createdAtIso: item.createdAtIso,
                            });
                          }
                        } catch (err) {
                          console.error('Cabinet video export failed:', err);
                        } finally {
                          setDownloadingVideoId(null);
                        }
                      }}
                      className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-extrabold text-[#AD3967] bg-[#FFF0F6] border border-dashed border-[#F497B6] hover:bg-[#FCE4EE] rounded-xl transition-colors cursor-pointer disabled:opacity-65"
                    >
                      <Film className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {downloadingVideoId === item.id
                          ? 'Создаём HD видео...'
                          : 'Скачать видео-виньетку'}
                      </span>
                    </button>

                    {isAdminUnlocked && (
                      <div className="sm:col-span-2 pt-2.5 mt-1 border-t border-dashed border-[#D4ECFC] space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#736B80]">
                          <span>Управление анкетой</span>
                          <span>видно только администратору</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {onUpdateQuestionnaires && (
                            <button
                              type="button"
                              data-testid={`cabinet-admin-edit-${item.id}`}
                              onClick={() => openAdminEditModal(item)}
                              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-extrabold text-[#1E6091] bg-gradient-to-r from-[#E1F3FF] via-white to-[#FFE8F3] border border-dashed border-[#5CAEE6] hover:bg-[#DCEFFE] transition-colors cursor-pointer shadow-2xs"
                            >
                              <PenLine className="w-3.5 h-3.5 shrink-0 text-[#2E86DE]" />
                              <span>Редактировать анкету</span>
                            </button>
                          )}

                          {onDeleteQuestionnaire && (
                            <button
                              type="button"
                              data-testid={`cabinet-admin-delete-${item.id}`}
                              onClick={() =>
                                setConfirmDeleteCardId((prev) =>
                                  prev === item.id ? null : item.id
                                )
                              }
                              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-extrabold text-[#B83B62] bg-[#FFF4F7] border border-dashed border-[#F2B3C8] hover:bg-[#FCE3EC] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Удалить анкету</span>
                            </button>
                          )}
                        </div>

                        {confirmDeleteCardId === item.id && onDeleteQuestionnaire && (
                          <div
                            role="alertdialog"
                            aria-label={`Подтверждение удаления анкеты ${item.parentName}`}
                            data-testid={`cabinet-admin-delete-confirm-${item.id}`}
                            className="p-2.5 rounded-xl bg-[#FFF4F7] border border-[#F2B3C8] flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-xs font-bold text-[#9C2B50]">
                              Удалить анкету гостя навсегда?
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCardId(null)}
                                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold text-[#524B5E] bg-white border border-[#D8E5F2] hover:bg-[#F5F9FD] cursor-pointer"
                              >
                                Отмена
                              </button>
                              <button
                                type="button"
                                data-testid={`cabinet-admin-delete-yes-${item.id}`}
                                onClick={() => {
                                  setConfirmDeleteCardId(null);
                                  onDeleteQuestionnaire(item.id);
                                }}
                                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold text-white bg-[#CC3D68] hover:bg-[#B23158] cursor-pointer"
                              >
                                Да, удалить
                              </button>
                            </div>
                          </div>
                        )}

                        <div
                          data-testid={`cabinet-admin-smooth-bar-${item.id}`}
                          className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                        >
                          <button
                            type="button"
                            data-testid={`cabinet-admin-smooth-${item.id}`}
                            onClick={() => {
                              setSmoothingManualCandidate(null);
                              setSmoothingTargetItem(item);
                            }}
                            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl text-xs font-bold text-[#5B3B78] bg-[#F8F4FF] border border-dashed border-[#D6C3F0] hover:bg-[#EFE7FC] transition-colors cursor-pointer"
                          >
                            <Wand2 className="w-3.5 h-3.5 shrink-0 text-[#8E3A75]" />
                            <span>Плавность видео</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`cabinet-admin-upload-raw-${item.id}`}
                            onClick={() => {
                              cardManualUploadTargetRef.current = item;
                              cardManualFileInputRef.current?.click();
                            }}
                            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl text-xs font-bold text-[#AD3967] bg-[#FFF5F9] border border-dashed border-[#F497B6] hover:bg-[#FCE4EE] transition-colors cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span>Заменить видео</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`cabinet-admin-download-raw-${item.id}`}
                            disabled={!item.voiceWishDataUrl && !item.id}
                            onClick={() => {
                              void downloadSingleVideoFile(
                                item.voiceWishDataUrl || '',
                                `${item.parentName}_${item.id}_original`,
                                item.id
                              );
                            }}
                            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl text-xs font-bold text-[#1E6091] bg-[#F2F9FE] border border-dashed border-[#7CC6F2] hover:bg-[#E1F3FF] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>Скачать оригинал</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Modal: Предположительный портрет ребёнка с крестиком выхода в верхнем правом углу — рендерится через createPortal в document.body по центру текущего экрана */}
      {activePortraitItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Предположительный портрет ребёнка"
            data-testid="cabinet-baby-portrait-modal"
            onClick={() => setActivePortraitItem(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-[#3F3947]/45 backdrop-blur-xs overflow-y-auto overscroll-contain modal-backdrop-enter"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative my-auto w-full max-w-[440px] ${
                activePortraitItem.gender === 'boy' ? 'cloud-card-blue' : 'cloud-card-pink'
              } p-1.5 shadow-2xl modal-card-enter`}
            >
              <div
                className={`relative ${
                  activePortraitItem.gender === 'boy' ? 'cloud-stitch-blue' : 'cloud-stitch-pink'
                } bg-gradient-to-b from-white via-[#FFFBFD] to-[#F4FAFF] p-4 sm:p-5 space-y-3.5 text-center`}
              >
                {/* Top-Right Close Cross Button */}
                <button
                  type="button"
                  data-testid="baby-portrait-modal-close-btn"
                  aria-label="Закрыть портрет ребёнка"
                  onClick={() => setActivePortraitItem(null)}
                  className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-white hover:bg-[#FFF0F6] text-[#5A5365] hover:text-[#C86D8E] border border-dashed border-[#D4ECFC] shadow-xs inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="pr-7 pl-7">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-dashed border-[#CBE6FA] text-[11px] font-extrabold text-[#4A4453] shadow-2xs">
                    <span>Предположительный портрет малыша</span>
                    <PastelEmojiIcon emoji="😊" className="w-[18px] h-[18px] inline-block shrink-0" />
                  </div>
                </div>

                <div className="flex items-center justify-center py-1">
                  <BabyAvatarBuilder
                    eyeColor={activePortraitItem.eyeColor}
                    hairColor={activePortraitItem.hairColor}
                    noseShape={activePortraitItem.noseShape}
                    resemblance={activePortraitItem.resemblance}
                    gait={activePortraitItem.gait}
                    character={activePortraitItem.character}
                    humor={activePortraitItem.humor || ''}
                    cuteTraits={activePortraitItem.cuteTraits}
                    babyName={activePortraitItem.babyName}
                    gender={activePortraitItem.gender}
                    randomFaceParent={pickRandomParentFaceShape(activePortraitItem.id)}
                    randomEyelashParent={pickRandomParentEyelashes(activePortraitItem.id)}
                    randomBeautyMark={pickRandomParentBeautyMark(activePortraitItem.id)}
                    size="md"
                  />
                </div>

                <div className="space-y-2">
                  <div>
                    <h3
                      data-testid="modal-portrait-baby-title"
                      className="font-display text-lg sm:text-xl font-extrabold text-[#3F3947] break-words"
                    >
                      {activePortraitItem.gender === 'boy'
                        ? '★ Малыш Друмов'
                        : '♛ Малышка Друмова'}
                      {(activePortraitItem.babyName || '').trim()
                        ? `: ${(activePortraitItem.babyName || '').trim()}`
                        : ''}
                    </h3>
                    {(() => {
                      const guestSig = formatGuestSignature(
                        activePortraitItem.parentName,
                        activePortraitItem.relation
                      );
                      const splitSig = splitTextWithParensToSecondLine(`Автор портрета: ${guestSig}`);
                      return (
                        <p className="text-xs font-semibold text-[#787185] mt-0.5 leading-snug">
                          <span className="block">{splitSig.mainText}</span>
                          {splitSig.parensText && (
                            <span className="block text-[11px] mt-0.5">{splitSig.parensText}</span>
                          )}
                        </p>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#D4ECFC] text-[#3B5E78] shadow-2xs">
                      Похож(а): {(activePortraitItem.resemblance || '').replace(/^[А-Г]\)\s*/, '')}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#FAD2E1] text-[#6E4054] shadow-2xs">
                      Глазки: {(activePortraitItem.eyeColor || '').replace(/^[А-Г]\)\s*/, '')}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#D4ECFC] text-[#3B5E78] shadow-2xs">
                      Волосы: {(activePortraitItem.hairColor || '').replace(/^[А-Г]\)\s*/, '')}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#FAD2E1] text-[#6E4054] shadow-2xs">
                      Носик: {(activePortraitItem.gait || '').replace(/^[А-Г]\)\s*/, '')}
                    </span>
                    {activePortraitItem.humor && (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white border border-[#D4ECFC] text-[#3B5E78] shadow-2xs">
                        Улыбка: {(activePortraitItem.humor || '').replace(/^[А-Г]\)\s*/, '')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Редактирование / исправление готовой анкеты администратором */}
      {editingDraft &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Исправление анкеты администратором"
            data-testid="admin-edit-questionnaire-modal"
            onClick={() => setEditingDraft(null)}
            className="fixed inset-0 z-[110] flex items-start justify-center p-2.5 sm:p-5 bg-[#3F3947]/55 backdrop-blur-xs overflow-y-auto overscroll-contain modal-backdrop-enter"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative my-4 w-full max-w-[720px] cloud-card-blue p-1.5 shadow-2xl modal-card-enter"
            >
              <div className="relative cloud-stitch-blue bg-gradient-to-b from-white via-[#FFFBFD] to-[#F4FAFF] p-4 sm:p-6 space-y-5 text-left">
                <button
                  type="button"
                  data-testid="admin-edit-modal-close-btn"
                  aria-label="Закрыть редактирование анкеты"
                  onClick={() => setEditingDraft(null)}
                  className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full bg-white hover:bg-[#FFF0F6] text-[#5A5365] hover:text-[#C86D8E] border border-dashed border-[#D4ECFC] shadow-xs inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="pr-9 space-y-1">
                  <div className="text-xs font-bold text-[#6E677A]">
                    Режим администратора · Редактирование анкеты
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#3F3947]">
                    Анкета: {formatGuestSignature(editingDraft.parentName, editingDraft.relation)}
                  </h3>
                  <p className="text-xs font-medium text-[#6C647A]">
                    Здесь можно поправить имя, дату, прогноз пола, ответы на вопросы или заменить видео-виньетку.
                  </p>
                </div>

                {/* Блок 1: Участник, дата, пол и имя малыша */}
                <div className="rounded-2xl bg-white/95 border border-dashed border-[#B8DDF8] p-3.5 sm:p-4 space-y-3.5 shadow-2xs">
                  <h4 className="font-display text-sm font-extrabold text-[#1E6091]">
                    1. Кто заполнял анкету и прогноз
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                        Имя участника
                      </label>
                      <input
                        type="text"
                        data-testid="admin-edit-parent-name"
                        value={editingDraft.parentName}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, parentName: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#3F3947] bg-[#F8FCFF] border border-[#B8DDF8] focus:outline-none focus:border-[#2E86DE]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                        Кем приходится малышу
                      </label>
                      <input
                        type="text"
                        list="admin-edit-relation-list"
                        data-testid="admin-edit-relation"
                        value={editingDraft.relation || ''}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, relation: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#3F3947] bg-[#F8FCFF] border border-[#B8DDF8] focus:outline-none focus:border-[#2E86DE]"
                      />
                      <datalist id="admin-edit-relation-list">
                        {RELATION_OPTIONS.map((rel) => (
                          <option key={rel} value={rel} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                        Дата прохождения анкеты
                      </label>
                      <input
                        type="date"
                        data-testid="admin-edit-date-input"
                        value={editDateStr}
                        onChange={(e) => setEditDateStr(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#3F3947] bg-[#F8FCFF] border border-[#B8DDF8] focus:outline-none focus:border-[#2E86DE]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                        Предсказанный пол малыша
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="admin-edit-gender-girl"
                          onClick={() =>
                            setEditingDraft((prev) =>
                              prev
                                ? { ...prev, gender: 'girl', finalBackgroundColor: 'pink' }
                                : prev
                            )
                          }
                          className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                            editingDraft.gender === 'girl'
                              ? 'bg-[#D84378] text-white border-[#D84378] shadow-xs'
                              : 'bg-[#FFF5F9] text-[#A83860] border-[#F497B6]'
                          }`}
                        >
                          ♛ Девочка
                        </button>
                        <button
                          type="button"
                          data-testid="admin-edit-gender-boy"
                          onClick={() =>
                            setEditingDraft((prev) =>
                              prev
                                ? { ...prev, gender: 'boy', finalBackgroundColor: 'blue' }
                                : prev
                            )
                          }
                          className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                            editingDraft.gender === 'boy'
                              ? 'bg-[#2E86DE] text-white border-[#2E86DE] shadow-xs'
                              : 'bg-[#F2F9FE] text-[#1E6091] border-[#7CC6F2]'
                          }`}
                        >
                          ★ Мальчик
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                        Предложенное имя для малыша
                      </label>
                      <input
                        type="text"
                        data-testid="admin-edit-baby-name"
                        value={editingDraft.babyName}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, babyName: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#3F3947] bg-[#FFF8FB] border border-[#F497B6] focus:outline-none focus:border-[#D84378]"
                      />
                    </div>
                  </div>
                </div>

                {/* Блок 2: Видео-виньетка (уже с обрамлением или кружок) и пожелание */}
                <div className="rounded-2xl bg-gradient-to-r from-[#EBF7FF]/95 via-white to-[#FFF0F6]/95 border-[1.5px] border-dashed border-[#7CC6F2] p-3.5 sm:p-4 space-y-3.5 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-extrabold text-[#1E6091]">
                      2. Видео-виньетка и пожелание
                    </h4>
                    <span className="text-xs font-semibold text-[#736B80]">
                      Выберите формат и при желании замените видео
                    </span>
                  </div>

                  {/* Переключатель формата: Готовая виньетка уже с обрамлением ИЛИ Кружок */}
                  <div
                    data-testid="admin-edit-vignette-mode-switcher"
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      data-testid="admin-edit-mode-full-vignette"
                      onClick={() => void handleSwitchEditVignetteMode('full-vignette')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer text-left flex items-center justify-between gap-2 ${
                        editingDraft.wishCorner === 'full-vignette'
                          ? 'bg-gradient-to-r from-[#1E6091] to-[#D81B60] text-white border-white shadow-sm'
                          : 'bg-white text-[#4A4453] border-[#CBE6FA] hover:bg-[#F2FAFF]'
                      }`}
                    >
                      <span>Готовая виньетка уже с обрамлением</span>
                      {editingDraft.wishCorner === 'full-vignette' && (
                        <Check className="w-4 h-4 shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="admin-edit-mode-circle"
                      onClick={() => void handleSwitchEditVignetteMode('bottom-right')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer text-left flex items-center justify-between gap-2 ${
                        editingDraft.wishCorner !== 'full-vignette'
                          ? 'bg-gradient-to-r from-[#2E86DE] to-[#D84378] text-white border-white shadow-sm'
                          : 'bg-white text-[#4A4453] border-[#CBE6FA] hover:bg-[#F2FAFF]'
                      }`}
                    >
                      <span>Кружок (видео внутри круглой рамки)</span>
                      {editingDraft.wishCorner !== 'full-vignette' && (
                        <Check className="w-4 h-4 shrink-0" />
                      )}
                    </button>
                  </div>

                  {/* Загрузка видео из галереи */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-white/90 p-3 rounded-xl border border-dashed border-[#F497B6]">
                    <div className="text-xs font-semibold text-[#5A5365]">
                      {editingDraft.wishCorner === 'full-vignette'
                        ? 'Видео будет показано целиком как готовая виньетка вместе с её собственным обрамлением и пожеланием.'
                        : 'Видео будет помещено в круглый медальон с автоматическим обрамлением, игрушками, датой и пожеланием.'}
                    </div>

                    <input
                      ref={editVideoFileRef}
                      type="file"
                      accept="video/*"
                      data-testid="admin-edit-upload-video-input"
                      onChange={handleEditModalVideoUpload}
                      className="sr-only"
                    />

                    <button
                      type="button"
                      data-testid="admin-edit-upload-video-btn"
                      disabled={isUploadingEditVideo}
                      onClick={() => editVideoFileRef.current?.click()}
                      className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-[#2E86DE] via-[#8E3A75] to-[#D81B60] hover:opacity-95 transition-opacity cursor-pointer shadow-xs disabled:opacity-60"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>
                        {isUploadingEditVideo
                          ? 'Обработка видео...'
                          : editingDraft.wishCorner === 'full-vignette'
                            ? 'Загрузить готовую виньетку с обрамлением'
                            : 'Загрузить видео-кружок из галереи'}
                      </span>
                    </button>
                  </div>

                  {editUploadError && (
                    <p className="text-xs font-bold text-[#D81B60] bg-[#FFF0F6] px-3 py-2 rounded-xl border border-dashed border-[#F497B6]">
                      {editUploadError}
                    </p>
                  )}

                  {/* Предпросмотр виньетки */}
                  <div className="max-w-[330px] mx-auto pt-1">
                    <PhotoWithCornerWish
                      questionnaireId={editingDraft.id}
                      photoSrc={editingDraft.guestPhotoDataUrl}
                      livePhotoDataUrl={editingDraft.voiceWishDataUrl}
                      parentName={editingDraft.parentName}
                      vignetteParentName={editingDraft.vignetteParentName}
                      relation={editingDraft.relation}
                      vignetteRelation={editingDraft.vignetteRelation}
                      babyName={editingDraft.babyName}
                      gender={editingDraft.gender}
                      splitGenders={editingDraft.vignetteSplitGenders}
                      familyWish={editingDraft.familyWish || POETIC_WISH_PRESETS[0].text}
                      wishCorner={editingDraft.wishCorner || 'bottom-right'}
                      createdAtIso={
                        parseCustomDateInputToIso(editDateStr) || editingDraft.createdAtIso
                      }
                      compact
                    />
                  </div>

                  {/* Подпись на виньетке и текст пожелания */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                        Заголовок родства на виньетке (напр. Дедушка и Бабушка)
                      </label>
                      <input
                        type="text"
                        data-testid="admin-edit-vignette-relation"
                        value={editingDraft.vignetteRelation || editingDraft.relation || ''}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, vignetteRelation: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#3F3947] bg-white border border-[#B8DDF8]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                        Имена на виньетке (напр. Виктор и Нина)
                      </label>
                      <input
                        type="text"
                        data-testid="admin-edit-vignette-parent-name"
                        value={editingDraft.vignetteParentName || editingDraft.parentName || ''}
                        onChange={(e) =>
                          setEditingDraft((prev) =>
                            prev ? { ...prev, vignetteParentName: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#3F3947] bg-white border border-[#B8DDF8]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-[#5A5365] mb-1">
                      Семейное пожелание малышу
                    </label>
                    <textarea
                      rows={2}
                      data-testid="admin-edit-family-wish"
                      value={editingDraft.familyWish}
                      onChange={(e) =>
                        setEditingDraft((prev) =>
                          prev ? { ...prev, familyWish: e.target.value } : prev
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#3F3947] bg-white border border-[#F497B6] focus:outline-none"
                    />
                  </div>

                  {findPairSiblingRecord(editingDraft) && (
                    <label className="flex items-center gap-2 text-xs font-extrabold text-[#1E6091] bg-white/90 px-3 py-2 rounded-xl border border-dashed border-[#7CC6F2] cursor-pointer">
                      <input
                        type="checkbox"
                        data-testid="admin-edit-sync-pair-checkbox"
                        checked={syncPairVignette}
                        onChange={(e) => setSyncPairVignette(e.target.checked)}
                        className="rounded text-[#2E86DE]"
                      />
                      <span>
                        Обновить общую видео-виньетку, дату и пожелание также у второго участника пары (
                        {findPairSiblingRecord(editingDraft)?.parentName})
                      </span>
                    </label>
                  )}
                </div>

                {/* Блок 3: Ответы на 10 вопросов внутри анкеты */}
                <div className="rounded-2xl bg-white/95 border border-dashed border-[#F497B6] p-3.5 sm:p-4 space-y-3.5 shadow-2xs">
                  <h4 className="font-display text-sm font-extrabold text-[#AD3967]">
                    3. Ответы на вопросы анкеты
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {ADMIN_EDIT_QUESTION_FIELDS.map((qField) => {
                      const currentVal = String(editingDraft[qField.key] || '');
                      return (
                        <div
                          key={qField.key}
                          className="rounded-xl bg-[#FFFBFD] border border-[#CBE6FA] p-2.5 space-y-1.5"
                        >
                          <label className="block text-[11px] font-extrabold text-[#3F3947]">
                            {qField.label}
                          </label>
                          <div className="flex flex-wrap gap-1">
                            {qField.options.map((opt, idx) => {
                              const isSelected = currentVal === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  data-testid={`admin-edit-q-${qField.key}-opt-${idx}`}
                                  onClick={() =>
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, [qField.key]: opt } : prev
                                    )
                                  }
                                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition-colors cursor-pointer text-left ${
                                    isSelected
                                      ? 'bg-[#2E86DE] text-white border-[#2E86DE]'
                                      : 'bg-white text-[#4A4453] border-[#D4ECFC] hover:bg-[#F2FAFF]'
                                  }`}
                                >
                                  <PastelEmojiText text={opt} />
                                </button>
                              );
                            })}
                          </div>
                          <input
                            type="text"
                            data-testid={`admin-edit-q-${qField.key}-input`}
                            value={currentVal}
                            onChange={(e) =>
                              setEditingDraft((prev) =>
                                prev ? { ...prev, [qField.key]: e.target.value } : prev
                              )
                            }
                            placeholder="Или впишите свой вариант ответа..."
                            className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#3F3947] bg-white border border-[#D4ECFC]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Кнопки сохранения / отмены */}
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="admin-edit-cancel-btn"
                    onClick={() => setEditingDraft(null)}
                    className="py-2.5 px-5 rounded-xl text-xs font-extrabold text-[#6E677A] bg-white border border-dashed border-[#D4ECFC] hover:bg-[#F4FAFF] cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    data-testid="admin-edit-save-btn"
                    onClick={handleSaveEditedQuestionnaire}
                    className="py-2.5 px-6 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-[#2E86DE] via-[#8E3A75] to-[#D81B60] hover:opacity-95 shadow-md cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Сохранить изменения в анкете</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Hidden file input for per-card manual video replacement */}
      <input
        ref={cardManualFileInputRef}
        type="file"
        accept="video/*"
        data-testid="cabinet-admin-manual-upload-input"
        onChange={handleCardManualFileUpload}
        className="sr-only"
      />

      {/* Modal: Встроенный инструмент «Исправить плавность» */}
      {smoothingTargetItem && (
        <VideoSmoothingModal
          questionnaire={smoothingTargetItem}
          initialManualCandidate={smoothingManualCandidate}
          onSaveVideoOnly={async (qId, newVideoDataUrl) => {
            if (onReplaceQuestionnaireVideoOnly) {
              await onReplaceQuestionnaireVideoOnly(qId, newVideoDataUrl);
            } else if (onUpdateQuestionnaires) {
              const target = questionnaires.find((q) => q.id === qId);
              if (target) {
                onUpdateQuestionnaires([
                  {
                    ...target,
                    voiceWishDataUrl: newVideoDataUrl,
                    updatedAtIso: new Date().toISOString(),
                  },
                ]);
              }
            }
          }}
          onClose={() => {
            setSmoothingTargetItem(null);
            setSmoothingManualCandidate(null);
          }}
        />
      )}
    </section>
  );
};

