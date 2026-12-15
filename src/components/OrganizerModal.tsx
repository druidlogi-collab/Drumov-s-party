import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ADMIN_PIN_CODE,
  verifyOrganizerPin,
  formatGuestSignature,
  formatAdditionDateTime,
  type BabyGender,
  type BabyQuestionnaire,
  type OrganizerConfig,
} from '../utils/revealLogic';
import { lockBodyScroll } from '../utils/scrollLock';
import {
  getCachedAdminAvatarStopFrameSync,
  getOrExtractAdminAvatarStopFrame,
} from '../utils/bestVideoFrame';
import { loadLiveVideoChunksFromFirestore } from '../lib/firebase';
import { createSampleGuestPortraitDataUrl } from './PhotoWishStudio';
import {
  filterAdminQuestionnaires,
  formatRussianQuestionnaireCount,
  summarizeAdminQuestionnaires,
} from '../utils/adminPanelLogic';
import { PARTY_EMBLEM_SRC } from './BabyAvatarBuilder';
import {
  Check,
  X,
  Trash2,
  PenLine,
  BookOpen,
  UserPlus,
  Play,
  Search,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { PinPadEntry } from './PinPadEntry';
import {
  applyPinBackspace,
  applyPinDigit,
  submitPinCandidate,
  type PinEntryState,
} from '../utils/pinPadLogic';

interface OrganizerModalProps {
  config: OrganizerConfig;
  questionnaires: BabyQuestionnaire[];
  isAdminUnlocked?: boolean;
  onAdminUnlock?: () => void;
  onOpenHistoryCabinet?: () => void;
  onStartAdminRestoreQuestionnaire?: () => void;
  onEditQuestionnaire?: (item: BabyQuestionnaire) => void;
  onTestReveal?: (selectedGender: 'girl' | 'boy') => void;
  onDeleteQuestionnaire: (id: string) => void;
  onClearAllQuestionnaires?: () => void;
  onSaveConfig: (nextConfig: OrganizerConfig) => void;
  onClose: () => void;
}

const AdminGuestAvatar: React.FC<{
  id: string;
  photoSrc?: string;
  voiceWishDataUrl?: string;
  updatedAtIso?: string;
  parentName: string;
  babyName: string;
  gender: BabyGender;
}> = ({
  id,
  photoSrc,
  voiceWishDataUrl,
  updatedAtIso,
  parentName,
  babyName,
  gender,
}) => {
  const [imgError, setImgError] = useState(false);
  const [bestFrameSrc, setBestFrameSrc] = useState<string | null>(() =>
    getCachedAdminAvatarStopFrameSync(id, voiceWishDataUrl, updatedAtIso)
  );
  const isBoy = gender === 'boy';
  const fallbackSrc = createSampleGuestPortraitDataUrl(parentName, babyName || 'Малыш', gender);
  const resolvedSrc = bestFrameSrc || (!imgError && photoSrc ? photoSrc : fallbackSrc);

  useEffect(() => {
    setImgError(false);
  }, [photoSrc, bestFrameSrc]);

  useEffect(() => {
    const syncHit = getCachedAdminAvatarStopFrameSync(id, voiceWishDataUrl, updatedAtIso);
    setBestFrameSrc(syncHit);
    if (syncHit) return;

    let cancelled = false;
    void getOrExtractAdminAvatarStopFrame(
      id,
      voiceWishDataUrl,
      updatedAtIso,
      () => loadLiveVideoChunksFromFirestore(id, false)
    ).then((extracted) => {
      if (!cancelled && extracted) {
        setBestFrameSrc(extracted);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [id, voiceWishDataUrl, updatedAtIso]);

  return (
    <div
      data-testid={`admin-guest-photo-ring-${id}`}
      data-gender-border={isBoy ? 'blue' : 'pink'}
      className={`w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full p-[2.5px] shrink-0 overflow-hidden border-[2px] border-dashed ${
        isBoy
          ? 'border-[#5BAEE6] bg-[#EAF6FF]'
          : 'border-[#EA84AE] bg-[#FFF0F6]'
      }`}
    >
      <img
        src={resolvedSrc}
        alt={`Фото ${parentName || 'гостя'}`}
        data-frame-source={
          bestFrameSrc ? 'video-best-frame' : !imgError && photoSrc ? 'stored-photo' : 'fallback'
        }
        referrerPolicy="no-referrer"
        onError={() => {
          if (!imgError) setImgError(true);
        }}
        className="w-full h-full rounded-full object-cover object-center bg-white"
      />
    </div>
  );
};

export const OrganizerModal: React.FC<OrganizerModalProps> = ({
  config,
  questionnaires,
  isAdminUnlocked = false,
  onAdminUnlock,
  onOpenHistoryCabinet,
  onStartAdminRestoreQuestionnaire,
  onEditQuestionnaire,
  onTestReveal,
  onDeleteQuestionnaire,
  onSaveConfig,
  onClose,
}) => {
  const [pinState, setPinState] = useState<PinEntryState>({ pin: '', hasError: false });
  const [isUnlocked, setIsUnlocked] = useState(isAdminUnlocked);
  const [pinError, setPinError] = useState<string | null>(null);
  const [guestSearch, setGuestSearch] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const savedGenderMode: 'girl' | 'boy' =
    config.secretGenderMode === 'boy' ? 'boy' : 'girl';
  const [secretGenderMode, setSecretGenderMode] = useState<'girl' | 'boy'>(
    savedGenderMode
  );

  const hasUnsavedGenderChange = secretGenderMode !== savedGenderMode;

  const summary = useMemo(
    () => summarizeAdminQuestionnaires(questionnaires),
    [questionnaires]
  );

  const filteredQuestionnaires = useMemo(
    () => filterAdminQuestionnaires(questionnaires, guestSearch),
    [questionnaires, guestSearch]
  );

  const unlockAdmin = () => {
    setIsUnlocked(true);
    setPinState({ pin: '', hasError: false });
    setPinError(null);
    if (onAdminUnlock) {
      onAdminUnlock();
    }
  };

  const handleDigitPress = (digit: string) => {
    const res = applyPinDigit(pinState, digit, (candidate) =>
      verifyOrganizerPin(candidate, ADMIN_PIN_CODE)
    );
    if (res.unlocked) {
      unlockAdmin();
      return;
    }
    setPinState(res.state);
    setPinError(
      res.state.hasError ? 'Неверный пароль. Попробуйте ввести 4 цифры ещё раз.' : null
    );
  };

  const handleBackspace = () => {
    setPinState((prev) => applyPinBackspace(prev));
    setPinError(null);
  };

  const handlePinSubmit = () => {
    const res = submitPinCandidate(pinState, (candidate) =>
      verifyOrganizerPin(candidate, ADMIN_PIN_CODE)
    );
    if (res.unlocked) {
      unlockAdmin();
      return;
    }
    setPinState(res.state);
    setPinError('Неверный пароль. Доступ только для организатора праздника.');
  };

  const buildNextConfig = (): OrganizerConfig => ({
    ...config,
    secretGenderMode,
    contrastColorMode: false,
    pinCode: ADMIN_PIN_CODE,
  });

  const handleSave = () => {
    onSaveConfig(buildNextConfig());
    onClose();
  };

  useEffect(() => {
    if (!isUnlocked || questionnaires.length === 0) return;
    let cancelled = false;
    for (const item of questionnaires) {
      if (cancelled) break;
      if (item.voiceWishDataUrl) {
        void getOrExtractAdminAvatarStopFrame(
          item.id,
          item.voiceWishDataUrl,
          item.updatedAtIso
        );
      }
    }
    return () => {
      cancelled = true;
    };
  }, [isUnlocked, questionnaires]);

  useEffect(() => {
    const unlockScroll = lockBodyScroll();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unlockScroll();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Панель администратора"
      className="fixed inset-0 z-50 bg-[#3F3947]/55 overflow-y-auto overflow-x-hidden overscroll-contain flex items-start sm:items-center justify-center p-2.5 sm:p-4 modal-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[96vw] sm:max-w-xl cloud-card-blue p-1 sm:p-1.5 text-[#3F3947] my-auto modal-card-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cloud-stitch-blue bg-white/98 flex flex-col max-h-[90dvh] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-dashed border-[#CBE6FA] bg-white shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={PARTY_EMBLEM_SRC}
                alt="Drumov's party"
                referrerPolicy="no-referrer"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white p-1 border border-[#D4ECFC] object-contain shrink-0"
              />
              <div className="min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#3F3947] leading-tight truncate">
                  {isUnlocked ? 'Панель администратора' : 'Вход для организатора'}
                </h2>
                <p className="text-xs text-[#736B80] truncate mt-0.5">
                  {isUnlocked
                    ? 'Главные настройки праздника и управление анкетами'
                    : 'Защищённый раздел только для родителей'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть панель администратора"
              className="w-11 h-11 flex items-center justify-center text-[#6E6878] bg-[#F4FAFF] hover:bg-[#E6F4FE] rounded-xl transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B97E3]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {!isUnlocked ? (
            /* PIN Entry Screen (touch keypad + keyboard listener, zero focusable <input> so mobile keyboard stays hidden) */
            <div className="p-5 sm:p-6 overflow-y-auto">
              <PinPadEntry
                pin={pinState.pin}
                hasError={pinState.hasError || Boolean(pinError)}
                errorMessage={
                  pinError || 'Неверный пароль. Попробуйте ввести 4 цифры ещё раз.'
                }
                title="Введите 4-значный пароль"
                subtitle="Нажмите цифры ниже или наберите на клавиатуре"
                testIdPrefix="admin-pin"
                errorTestId="admin-pin-error"
                submitLabel="Войти"
                submitTestId="admin-pin-submit-btn"
                onDigitPress={handleDigitPress}
                onBackspace={handleBackspace}
                onSubmit={handlePinSubmit}
              />
            </div>
          ) : (
            /* Unlocked Admin Workspace */
            <div
              className="flex flex-col min-h-0 flex-1"
              data-testid="organizer-unlocked-panel"
            >
              {/* Centered Single Settings Header */}
              <div className="px-4 sm:px-5 pt-3.5 pb-2.5 bg-[#FAFBFD] border-b border-[#E8F1FA] shrink-0 flex justify-center">
                <div
                  data-testid="admin-single-settings-header"
                  className="inline-flex items-center justify-center gap-2 px-5 min-h-[40px] rounded-2xl bg-white text-[#2E5E8A] border border-[#DCEAF8] shadow-xs text-xs sm:text-sm font-extrabold"
                >
                  <SlidersHorizontal className="w-4 h-4 shrink-0" />
                  <span>Настройки</span>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-5 flex-1">
                {/* 1. Secret Gender Choice */}
                <section className="space-y-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#3F3947]">
                      1. Секретный пол малыша
                    </h3>
                    <p className="text-xs text-[#6E677A] mt-0.5 leading-relaxed">
                      Выберите, кто родится. Этот результат увидят гости во время финального открытия, а оформление автоматически подстроится.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="admin-select-girl-btn"
                      aria-pressed={secretGenderMode === 'girl'}
                      onClick={() => setSecretGenderMode('girl')}
                      className={`relative text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-3 min-h-[72px] ${
                        secretGenderMode === 'girl'
                          ? 'border-[#E66D9B] bg-[#FFF2F7] text-[#8F2852] shadow-xs'
                          : 'border-[#E6EFF8] bg-white text-[#524B5E] hover:border-[#F5B8CE]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold leading-snug">
                          ♛ Девочка
                        </div>
                        <div className="text-xs text-[#7B6D7A] mt-0.5">
                          Малышка Друмова · розовая тема
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          secretGenderMode === 'girl'
                            ? 'bg-[#E66D9B] text-white'
                            : 'border border-[#D5DCE6] bg-white'
                        }`}
                      >
                        {secretGenderMode === 'girl' && (
                          <Check className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="admin-select-boy-btn"
                      aria-pressed={secretGenderMode === 'boy'}
                      onClick={() => setSecretGenderMode('boy')}
                      className={`relative text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-3 min-h-[72px] ${
                        secretGenderMode === 'boy'
                          ? 'border-[#4A9FE5] bg-[#EDF7FF] text-[#1D5484] shadow-xs'
                          : 'border-[#E6EFF8] bg-white text-[#524B5E] hover:border-[#A8D8F8]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold leading-snug">
                          ★ Мальчик
                        </div>
                        <div className="text-xs text-[#647486] mt-0.5">
                          Малыш Друмов · голубая тема
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          secretGenderMode === 'boy'
                            ? 'bg-[#4A9FE5] text-white'
                            : 'border border-[#D5DCE6] bg-white'
                        }`}
                      >
                        {secretGenderMode === 'boy' && (
                          <Check className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>
                  </div>

                  {hasUnsavedGenderChange ? (
                    <p
                      data-testid="admin-unsaved-gender-hint"
                      className="text-xs font-bold text-[#9C4221] bg-[#FFF7ED] border border-[#FBD38D] rounded-xl px-3.5 py-2"
                    >
                      Выбор изменён на «{secretGenderMode === 'boy' ? 'Мальчик' : 'Девочка'}». Нажмите «Сохранить изменения» внизу, чтобы применить для всех гостей.
                    </p>
                  ) : (
                    <p className="text-xs text-[#6E677A]">
                      Сейчас для гостей сохранён выбор:{' '}
                      <strong className="text-[#3F3947]">
                        {savedGenderMode === 'boy'
                          ? 'Мальчик (Малыш Друмов)'
                          : 'Девочка (Малышка Друмова)'}
                      </strong>
                    </p>
                  )}
                </section>

                <hr className="border-dashed border-[#DCECF9]" />

                {/* 2. Preview Reveal */}
                {onTestReveal && (
                  <section className="space-y-2.5">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#3F3947]">
                        2. Проверка сюрприза
                      </h3>
                      <p className="text-xs text-[#6E677A] mt-0.5 leading-relaxed">
                        Откроет отсчёт, колесо фортуны и видео так, как их увидят гости. Никакие сохранённые анкеты не изменятся.
                      </p>
                    </div>

                    <button
                      type="button"
                      data-testid="admin-test-reveal-btn"
                      onClick={() => onTestReveal(secretGenderMode)}
                      className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-extrabold text-white transition-all cursor-pointer shadow-xs hover:brightness-105 active:scale-[0.99] ${
                        secretGenderMode === 'boy'
                          ? 'bg-gradient-to-r from-[#5CB4EE] to-[#2F7CC4]'
                          : 'bg-gradient-to-r from-[#F080AB] to-[#CF3D72]'
                      }`}
                    >
                      <Play className="w-4 h-4 shrink-0 fill-current" />
                      <span>Посмотреть, как пройдёт открытие</span>
                    </button>
                  </section>
                )}

                <hr className="border-dashed border-[#DCECF9]" />

                {/* 3. Book Actions + Embedded Guest Questionnaires */}
                <section
                  data-testid="admin-settings-section-3"
                  className="space-y-3.5"
                >
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#3F3947]">
                      3. Работа с книгой предсказаний
                    </h3>
                    <p className="text-xs text-[#6E677A] mt-0.5">
                      Сейчас в книге: {formatRussianQuestionnaireCount(summary.total)} · за девочку {summary.girlCount} · за мальчика {summary.boyCount}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {onOpenHistoryCabinet && (
                      <button
                        type="button"
                        data-testid="admin-open-history-btn"
                        onClick={() => {
                          onSaveConfig(buildNextConfig());
                          onOpenHistoryCabinet();
                        }}
                        className="w-full min-h-[60px] flex items-center gap-3 p-3.5 rounded-2xl bg-[#F7FBFF] hover:bg-[#ECF6FF] border border-[#D4ECFC] text-left transition-colors cursor-pointer"
                      >
                        <span className="w-10 h-10 rounded-xl bg-white border border-[#D4ECFC] flex items-center justify-center text-[#2E7BB5] shrink-0">
                          <BookOpen className="w-5 h-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-extrabold text-[#3F3947] leading-snug">
                            Открыть «Книгу предсказаний»
                          </span>
                          <span className="block text-xs text-[#6E677A] mt-0.5">
                            Редактировать ответы, менять видео и скачивать виньетки
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#8B97A8] shrink-0" />
                      </button>
                    )}

                    {onStartAdminRestoreQuestionnaire && (
                      <button
                        type="button"
                        data-testid="admin-restore-questionnaire-btn"
                        onClick={() => {
                          onSaveConfig(buildNextConfig());
                          onStartAdminRestoreQuestionnaire();
                        }}
                        className="w-full min-h-[60px] flex items-center gap-3 p-3.5 rounded-2xl bg-[#FFF8FB] hover:bg-[#FFEFF6] border border-[#F7D0E0] text-left transition-colors cursor-pointer"
                      >
                        <span className="w-10 h-10 rounded-xl bg-white border border-[#F7D0E0] flex items-center justify-center text-[#C94477] shrink-0">
                          <UserPlus className="w-5 h-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-extrabold text-[#3F3947] leading-snug">
                            Добавить анкету за гостя
                          </span>
                          <span className="block text-xs text-[#6E677A] mt-0.5">
                            Внести ответы вручную, выбрать дату и загрузить видео из галереи
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#B68FA0] shrink-0" />
                      </button>
                    )}
                  </div>

                  {/* Guest Questionnaires Inside Section 3 */}
                  <div
                    data-testid="admin-guests-section"
                    className="pt-2 space-y-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-[#3F3947]">
                        Анкеты гостей
                      </h4>
                      <div className="text-xs text-[#6E677A] tabular-nums">
                        Всего: {summary.total} · Девочка: {summary.girlCount} · Мальчик: {summary.boyCount}
                      </div>
                    </div>

                    {questionnaires.length > 0 && (
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#7F8EA3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          data-testid="admin-guest-search-input"
                          value={guestSearch}
                          onChange={(e) => setGuestSearch(e.target.value)}
                          placeholder="Найти гостя по имени или имени малыша..."
                          aria-label="Поиск анкеты гостя"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#CFE4F7] rounded-xl text-[#3F3947] placeholder:text-[#8E8899] focus:outline-none focus:border-[#4A9FE5]"
                        />
                      </div>
                    )}

                    {questionnaires.length === 0 ? (
                      <div
                        data-testid="admin-empty-history-state"
                        className="p-6 rounded-2xl bg-[#F8FBFF] border border-dashed border-[#CBE6FA] text-center space-y-2"
                      >
                        <p className="text-sm font-bold text-[#4A4453]">
                          Пока нет ни одной анкеты
                        </p>
                        <p className="text-xs text-[#736B80]">
                          Когда гости заполнят предсказания, они появятся здесь.
                        </p>
                      </div>
                    ) : filteredQuestionnaires.length === 0 ? (
                      <div className="p-5 rounded-2xl bg-[#F8FBFF] border border-dashed border-[#CBE6FA] text-center space-y-1.5">
                        <p className="text-sm font-bold text-[#4A4453]">
                          По запросу «{guestSearch}» ничего не найдено
                        </p>
                        <button
                          type="button"
                          onClick={() => setGuestSearch('')}
                          className="text-xs font-bold text-[#2E7BB5] hover:underline cursor-pointer"
                        >
                          Показать все анкеты
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EDF3FA] border border-[#E2EEF9] rounded-2xl bg-white overflow-hidden">
                        {filteredQuestionnaires.map((item) => {
                          const isBoy = item.gender === 'boy';
                          const isConfirmingThis = pendingDeleteId === item.id;
                          const { dateText, timeText, isEdited } = formatAdditionDateTime(
                            item.createdAtIso,
                            item.updatedAtIso
                          );

                          return (
                            <div
                              key={item.id}
                              data-testid={`admin-questionnaire-row-${item.id}`}
                              className="p-3 sm:p-3.5 transition-colors hover:bg-[#FAFBFD]"
                            >
                              {/* Symmetrical Top Row: Avatar + (Name & Raised Gender/BabyName) on the same level as (Date & Time) */}
                              <div className="flex items-center gap-2.5 sm:gap-3">
                                <AdminGuestAvatar
                                  id={item.id}
                                  photoSrc={item.guestPhotoDataUrl}
                                  voiceWishDataUrl={item.voiceWishDataUrl}
                                  updatedAtIso={item.updatedAtIso}
                                  parentName={item.parentName}
                                  babyName={item.babyName}
                                  gender={item.gender}
                                />

                                <div className="min-w-0 flex-1 flex items-center justify-between gap-2.5">
                                  <div
                                    data-testid={`admin-guest-identity-${item.id}`}
                                    className="min-w-0 flex-1"
                                  >
                                    <div className="text-sm font-extrabold text-[#3F3947] break-words leading-tight">
                                      {formatGuestSignature(item.parentName, item.relation)}
                                    </div>
                                    <div
                                      data-testid={`admin-guest-gender-name-${item.id}`}
                                      className="mt-1 text-xs text-[#6E677A] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums leading-tight"
                                    >
                                      <span
                                        className={
                                          isBoy
                                            ? 'font-bold text-[#2E7BB5]'
                                            : 'font-bold text-[#C24576]'
                                        }
                                      >
                                        {isBoy ? '★ Мальчик' : '♛ Девочка'}
                                      </span>
                                      {item.babyName && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="truncate max-w-[140px] sm:max-w-none">
                                            {item.babyName}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  {dateText && (
                                    <div
                                      data-testid={`admin-guest-datetime-${item.id}`}
                                      className="shrink-0 text-right tabular-nums leading-tight"
                                    >
                                      <span
                                        data-testid={`admin-guest-date-${item.id}`}
                                        className="block text-[11px] font-bold text-[#5A5365]"
                                      >
                                        {dateText}
                                      </span>
                                      {timeText && (
                                        <span
                                          data-testid={`admin-guest-time-${item.id}`}
                                          data-is-edited={isEdited ? 'true' : 'false'}
                                          className={`block text-[10.5px] font-semibold mt-1 ${
                                            isEdited ? 'text-[#7B708C]' : 'text-[#8A8296]'
                                          }`}
                                        >
                                          {timeText}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Centered Action Row BELOW: Редактировать (left) + Удалить (right) */}
                              {!isConfirmingThis && (
                                <div
                                  data-testid={`admin-row-actions-${item.id}`}
                                  className="mt-2.5 pt-2 border-t border-dashed border-[#EDF3FA] flex items-center justify-center gap-2.5"
                                >
                                  <button
                                    type="button"
                                    data-testid={`admin-edit-${item.id}`}
                                    onClick={() => {
                                      onSaveConfig(buildNextConfig());
                                      onEditQuestionnaire?.(item);
                                    }}
                                    aria-label={`Редактировать анкету ${item.parentName}`}
                                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-[#236291] bg-[#F2F9FF] hover:bg-[#E4F2FE] border border-[#B9DCF7] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                                  >
                                    <PenLine className="w-3.5 h-3.5 shrink-0" />
                                    <span>Редактировать</span>
                                  </button>

                                  <button
                                    type="button"
                                    data-testid={`admin-delete-${item.id}`}
                                    onClick={() => setPendingDeleteId(item.id)}
                                    aria-label={`Удалить анкету ${item.parentName}`}
                                    className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-[#B83B62] bg-[#FFF4F7] hover:bg-[#FCE4EC] border border-[#F6C8D8] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>Удалить</span>
                                  </button>
                                </div>
                              )}

                              {isConfirmingThis && (
                                <div
                                  role="alertdialog"
                                  aria-label={`Подтверждение удаления анкеты ${item.parentName}`}
                                  data-testid={`admin-confirm-delete-box-${item.id}`}
                                  className="mt-2.5 p-2.5 rounded-xl bg-[#FFF4F7] border border-[#F3B6CA] flex flex-wrap items-center justify-between gap-2"
                                >
                                  <span className="text-xs font-bold text-[#9C2B50]">
                                    Удалить эту анкету навсегда?
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setPendingDeleteId(null)}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold text-[#524B5E] bg-white border border-[#D8E5F2] hover:bg-[#F5F9FD] cursor-pointer"
                                    >
                                      Отмена
                                    </button>
                                    <button
                                      type="button"
                                      data-testid={`admin-confirm-delete-${item.id}`}
                                      onClick={() => {
                                        setPendingDeleteId(null);
                                        onDeleteQuestionnaire(item.id);
                                      }}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold text-white bg-[#CC3D68] hover:bg-[#B23158] cursor-pointer"
                                    >
                                      Да, удалить
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              </div>

              {/* Sticky Bottom Footer */}
              <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-dashed border-[#CBE6FA] bg-white shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-bold text-[#6E677A] hover:text-[#3F3947] hover:bg-[#F4F8FC] rounded-xl transition-colors cursor-pointer"
                >
                  {hasUnsavedGenderChange ? 'Отмена' : 'Закрыть'}
                </button>
                <button
                  type="button"
                  data-testid="admin-save-close-btn"
                  onClick={handleSave}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-[#E6739F] to-[#4A9FE5] hover:brightness-105 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{hasUnsavedGenderChange ? 'Сохранить изменения' : 'Готово'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};
