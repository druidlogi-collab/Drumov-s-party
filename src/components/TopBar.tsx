import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { PARTY_EMBLEM_SRC } from './BabyAvatarBuilder';
import { verifyPredictionBookPin, verifyOrganizerPin } from '../utils/revealLogic';
import { Play, Pause, SkipBack, SkipForward, X } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import {
  MICRO_SPRING,
  MODAL_BACKDROP_TWEEN,
  MODAL_CARD_SPRING,
  TACTILE_TAP_TRANSITION,
} from '../utils/motionEngine';
import { lockBodyScroll } from '../utils/scrollLock';
import { PinPadEntry } from './PinPadEntry';
import {
  applyPinBackspace,
  applyPinDigit,
  submitPinCandidate,
  type PinEntryState,
} from '../utils/pinPadLogic';

export type ActiveSection = 'questionnaire' | 'cabinet';

interface TopBarProps {
  activeSection: ActiveSection;
  hasCompletedQuestionnaire: boolean;
  hasLearnedGender?: boolean;
  isPredictionBookPinUnlocked?: boolean;
  isAdminUnlocked?: boolean;
  isMusicPlaying?: boolean;
  onToggleMusic?: () => void;
  onPrevTrack?: () => void;
  onNextTrack?: () => void;
  onNavigate: (section: ActiveSection) => void;
  onLogoClick?: () => void;
  onUnlockPredictionBookByPin: () => void;
  onAdminUnlock?: () => void;
  onLongPressAdminTrigger?: () => void;
  onOpenOrganizer: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  hasCompletedQuestionnaire,
  hasLearnedGender = false,
  isPredictionBookPinUnlocked = false,
  isAdminUnlocked = false,
  isMusicPlaying = false,
  onToggleMusic,
  onPrevTrack,
  onNextTrack,
  onNavigate,
  onLogoClick,
  onUnlockPredictionBookByPin,
  onAdminUnlock,
  onLongPressAdminTrigger,
  onOpenOrganizer,
}) => {
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinState, setPinState] = useState<PinEntryState>({ pin: '', hasError: false });
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const handleBannerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    clearLongPressTimer();
    longPressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressOriginRef.current = null;
      onLongPressAdminTrigger?.();
    }, 700);
  };

  const handleBannerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = longPressOriginRef.current;
    if (!origin) return;
    if (Math.abs(e.clientX - origin.x) > 12 || Math.abs(e.clientY - origin.y) > 12) {
      clearLongPressTimer();
    }
  };

  const isCabinetUnlocked = Boolean(
    isAdminUnlocked ||
      isPredictionBookPinUnlocked ||
      (hasCompletedQuestionnaire && hasLearnedGender)
  );

  useEffect(() => {
    if (!isPinModalOpen) return;
    const unlock = lockBodyScroll();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPinModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unlock();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPinModalOpen]);

  const handleClickCabinet = () => {
    if (isCabinetUnlocked) {
      onNavigate('cabinet');
      return;
    }
    setPinState({ pin: '', hasError: false });
    setIsPinModalOpen(true);
  };

  const verifyBookOrAdminPin = (candidatePin: string): boolean =>
    verifyPredictionBookPin(candidatePin) || verifyOrganizerPin(candidatePin);

  const completeBookUnlock = (matchedPin: string) => {
    const isAdminPin = verifyOrganizerPin(matchedPin);
    setIsPinModalOpen(false);
    setPinState({ pin: '', hasError: false });
    onUnlockPredictionBookByPin();
    if (isAdminPin && onAdminUnlock) {
      onAdminUnlock();
    }
    onNavigate('cabinet');
  };

  const handleBookPinDigit = (digit: string) => {
    const projectedPin = (pinState.hasError ? '' : pinState.pin) + digit.replace(/\D/g, '').slice(0, 1);
    const res = applyPinDigit(pinState, digit, verifyBookOrAdminPin);
    if (res.unlocked) {
      completeBookUnlock(projectedPin);
      return;
    }
    setPinState(res.state);
  };

  const handleBookPinBackspace = () => {
    setPinState((prev) => applyPinBackspace(prev));
  };

  const handleBookPinSubmit = () => {
    const currentPin = pinState.pin;
    const res = submitPinCandidate(pinState, verifyBookOrAdminPin);
    if (res.unlocked) {
      completeBookUnlock(currentPin);
      return;
    }
    setPinState(res.state);
  };

  return (
    <>
      <header
        data-testid="top-bar-header"
        className="sticky top-0 left-0 right-0 z-30 w-full max-w-full box-border pt-1 sm:pt-1.5 px-2.5 sm:px-3 overflow-x-clip"
      >
        <div className="w-full max-w-[752px] mx-auto bg-white/98 backdrop-blur-xs rounded-[20px] border-2 border-[#EBF6FF] shadow-[0_6px_20px_rgba(105,165,210,0.16)] overflow-hidden">
          <div className="m-1 rounded-[16px] border-[1.5px] border-dashed border-[#A8D8F8] bg-white px-2.5 sm:px-4 pt-1.5 sm:pt-2 pb-1.5 sm:pb-2 overflow-hidden">
            {/* Top Row: Left = Emblem, Center = Festive Party Title & Section Heading, Right = Compact Music Indicator + Admin Dot */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2 pb-1.5 sm:pb-2 min-w-0">
              <a
                href="#questionnaire"
                onClick={(e) => {
                  e.preventDefault();
                  setIsPinModalOpen(false);
                  if (onLogoClick) {
                    onLogoClick();
                  } else {
                    onNavigate('questionnaire');
                  }
                }}
                aria-label="Drumov's party"
                data-testid="top-left-party-emblem-link"
                className="shrink-0 flex items-center justify-center group bg-white p-0.5 rounded-xl border border-[#D4ECFC]"
              >
                <img
                  src={PARTY_EMBLEM_SRC}
                  alt="Эмблема Drumov's party"
                  data-testid="top-left-party-emblem"
                  referrerPolicy="no-referrer"
                  className="h-[42px] sm:h-[52px] w-auto object-contain rounded-lg bg-white mix-blend-multiply brightness-[1.03] contrast-[1.02] transition-transform group-hover:scale-105"
                />
              </a>

              {/* Center Festive Banner (supports hidden long-press ~700ms admin unlock) */}
              <div
                data-testid="top-bar-center-banner"
                onPointerDown={handleBannerPointerDown}
                onPointerMove={handleBannerPointerMove}
                onPointerUp={clearLongPressTimer}
                onPointerCancel={clearLongPressTimer}
                onPointerLeave={clearLongPressTimer}
                onContextMenu={(e) => {
                  if (longPressTimerRef.current !== null) e.preventDefault();
                }}
                className="flex-1 min-w-0 px-2 sm:px-3 py-[5px] sm:py-2 rounded-xl bg-gradient-to-r from-[#FFF5F9] via-[#FDFBFF] to-[#F2F9FE] border border-dashed border-[#E2EEF9] text-center flex flex-col items-center justify-center select-none touch-manipulation overflow-hidden"
              >
                <div className="inline-flex items-center justify-center gap-0.5 sm:gap-1 max-w-full text-[9px] sm:text-[11px] font-extrabold uppercase tracking-[0.03em] sm:tracking-[0.11em] text-[#7A7288] whitespace-nowrap overflow-hidden">
                  <span className="text-[#F497B6] shrink-0" aria-hidden="true">♛</span>
                  <span className="truncate">Drumov&apos;s Gender Party</span>
                  <span className="text-[#7CC6F2] shrink-0" aria-hidden="true">★</span>
                </div>
                <h1
                  id="questionnaire-heading"
                  className="font-display text-[14px] sm:text-[17px] font-extrabold text-[#4A4453] leading-tight grid place-items-center max-w-full overflow-hidden min-h-[20px] sm:min-h-[22px]"
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    <m.span
                      key={activeSection}
                      initial={{
                        opacity: 0,
                        y: activeSection === 'cabinet' ? 8 : -8,
                        scale: 0.97,
                      }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{
                        opacity: 0,
                        y: activeSection === 'cabinet' ? -8 : 8,
                        scale: 0.97,
                      }}
                      transition={{
                        y: MICRO_SPRING,
                        scale: MICRO_SPRING,
                        opacity: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
                      }}
                      className="col-start-1 row-start-1 truncate max-w-full"
                    >
                      {activeSection === 'questionnaire'
                        ? 'Анкета предсказаний'
                        : 'Книга предсказаний'}
                    </m.span>
                  </AnimatePresence>
                </h1>
              </div>

              <div className="flex items-center gap-0.5 sm:gap-1 shrink-0" data-testid="top-bar-music-controls">
                {/* Previous Track Button */}
                <button
                  type="button"
                  onClick={onPrevTrack}
                  data-testid="bgm-prev-btn"
                  aria-label="Предыдущая песня"
                  title="Предыдущая песня"
                  className="w-[27px] h-[32px] sm:w-[32px] sm:h-[36px] rounded-lg bg-[#F3FAFF] hover:bg-[#E7F4FF] border border-dashed border-[#C2E2FA] text-[#6697BF] inline-flex items-center justify-center cursor-pointer active:translate-y-[1px] shrink-0 transition-colors"
                >
                  <SkipBack className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current/10" strokeWidth={2.1} />
                </button>

                {/* Center Start / Pause Music Button with gentle pastel Blue <-> Pink shimmer */}
                <button
                  type="button"
                  onClick={onToggleMusic}
                  data-testid="continuous-bgm-badge"
                  data-music-playing={isMusicPlaying ? 'true' : 'false'}
                  data-music-state={isMusicPlaying ? 'playing' : 'paused'}
                  aria-label={
                    isMusicPlaying
                      ? 'Пауза — поставить музыку на паузу'
                      : 'Старт — включить музыку'
                  }
                  title={
                    isMusicPlaying
                      ? 'Пауза (нажмите, чтобы приостановить музыку)'
                      : 'Старт (нажмите, чтобы продолжить музыку)'
                  }
                  className={`relative inline-flex items-center justify-center w-[32px] h-[32px] sm:w-[36px] sm:h-[36px] rounded-lg border-[1.5px] border-dashed select-none transition-transform cursor-pointer active:translate-y-[1px] hover:scale-[1.03] shrink-0 ${
                    isMusicPlaying
                      ? 'btn-music-blue-pink-shimmer--playing ring-1 ring-[#C9E6FC]/55'
                      : 'btn-music-blue-pink-shimmer'
                  }`}
                >
                  {isMusicPlaying ? (
                    <Pause
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current/15 shrink-0"
                      strokeWidth={2.2}
                    />
                  ) : (
                    <Play
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current/15 shrink-0 translate-x-[0.5px]"
                      strokeWidth={2.2}
                    />
                  )}
                </button>

                {/* Next Track Button */}
                <button
                  type="button"
                  onClick={onNextTrack}
                  data-testid="bgm-next-btn"
                  aria-label="Следующая песня"
                  title="Следующая песня"
                  className="w-[27px] h-[32px] sm:w-[32px] sm:h-[36px] rounded-lg bg-[#FFF6FA] hover:bg-[#FFEBF2] border border-dashed border-[#F7CBD9] text-[#C67B98] inline-flex items-center justify-center cursor-pointer active:translate-y-[1px] shrink-0 transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current/10" strokeWidth={2.1} />
                </button>

                <button
                  type="button"
                  onClick={onOpenOrganizer}
                  aria-label="Вход для администратора"
                  title="Вход для администратора (пин-код)"
                  data-testid="admin-dot-button"
                  className="w-3.5 sm:w-4.5 h-[32px] sm:h-[36px] text-sm font-extrabold text-[#9E97A8]/80 hover:text-[#4A8DB7] rounded-lg transition-all cursor-pointer flex items-center justify-center shrink-0"
                >
                  •
                </button>
              </div>
            </div>

            {/* Second Row: Symmetrical 2-Column Top Navigation: Soft Red "Анкета" & Soft Blue "Книга предсказаний" (with star icon ★ and PIN 1501 lock) */}
            <nav
              aria-label="Разделы приложения"
              data-testid="top-symmetrical-nav"
              className="grid grid-cols-2 items-center gap-2 sm:gap-2.5 pt-1.5 sm:pt-2 border-t border-dashed border-[#CBE6FA]"
            >
              <m.button
                type="button"
                data-testid="nav-questionnaire-button"
                whileTap={{ scale: 0.97 }}
                transition={TACTILE_TAP_TRANSITION}
                onClick={() => onNavigate('questionnaire')}
                className={`w-full h-[36px] sm:h-[39px] px-1.5 sm:px-3.5 text-[12px] sm:text-[14.5px] font-extrabold rounded-xl border-[1.5px] border-dashed transition-[box-shadow,opacity,border-color] duration-200 cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 sm:gap-1.5 text-center bg-gradient-to-r from-[#FFE4EE] via-[#FFF0F6] to-[#FCE4EE] text-[#B83B66] border-[#F497B6] ${
                  activeSection === 'questionnaire'
                    ? 'ring-2 ring-[#F497B6]/45 shadow-[0_3px_12px_rgba(244,151,182,0.3)] -translate-y-[0.5px]'
                    : 'opacity-85 hover:opacity-100'
                }`}
              >
                <span className="text-[#EA7CA6]" aria-hidden="true">♛&#xFE0E;</span>
                <span className="truncate">Анкета</span>
              </m.button>

              <m.button
                type="button"
                data-testid="nav-cabinet-button"
                data-locked={!isCabinetUnlocked ? 'true' : 'false'}
                whileTap={{ scale: 0.97 }}
                transition={TACTILE_TAP_TRANSITION}
                onClick={handleClickCabinet}
                className={`w-full h-[36px] sm:h-[39px] px-1.5 sm:px-3.5 text-[12px] sm:text-[14.5px] font-extrabold rounded-xl border-[1.5px] border-dashed transition-[box-shadow,opacity,border-color] duration-200 cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 sm:gap-1.5 text-center bg-gradient-to-r from-[#DCEFFE] via-[#EBF7FF] to-[#E1F3FF] text-[#1E6091] border-[#7CC6F2] ${
                  activeSection === 'cabinet'
                    ? 'ring-2 ring-[#7CC6F2]/50 shadow-[0_3px_12px_rgba(124,198,242,0.32)] -translate-y-[0.5px]'
                    : 'opacity-90 hover:opacity-100'
                }`}
              >
                <span
                  data-testid="nav-cabinet-star-icon"
                  className="text-[#5CAEE6] shrink-0"
                  aria-hidden="true"
                >
                  ★&#xFE0E;
                </span>
                <span className="truncate">Книга предсказаний</span>
              </m.button>
            </nav>
          </div>
        </div>
      </header>

      {/* PIN Modal (1501) for locked "Книга предсказаний" rendered in document.body so it always centers in the viewport */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isPinModalOpen && (
              <m.div
                key="prediction-book-pin-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="prediction-book-pin-title"
                data-testid="prediction-book-pin-modal"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={MODAL_BACKDROP_TWEEN}
                onClick={() => setIsPinModalOpen(false)}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#3F3947]/45 backdrop-blur-xs overscroll-contain"
              >
                <m.div
                  initial={{ opacity: 0, y: 14, scale: 0.965 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.97 }}
                  transition={MODAL_CARD_SPRING}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-[96vw] sm:max-w-md cloud-card-blue p-1 sm:p-1.5 shadow-2xl"
                >
                  <div className="cloud-stitch-blue bg-white/98 flex flex-col max-h-[90dvh] overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-dashed border-[#CBE6FA] bg-white shrink-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={PARTY_EMBLEM_SRC}
                          alt="Drumov's party"
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white p-1 border border-[#D4ECFC] object-contain shrink-0"
                        />
                        <div className="min-w-0">
                          <h2
                            id="prediction-book-pin-title"
                            className="font-display text-lg sm:text-xl font-extrabold text-[#3F3947] leading-tight truncate"
                          >
                            Книга предсказаний
                          </h2>
                          <p className="text-xs text-[#736B80] truncate mt-0.5">
                            Доступ по пин-коду или после заполнения анкеты
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid="prediction-book-pin-close-btn"
                        aria-label="Закрыть окно пин-кода"
                        onClick={() => setIsPinModalOpen(false)}
                        className="w-10 h-10 rounded-xl bg-[#F6FBFF] text-[#6E6878] hover:text-[#3F3947] hover:bg-[#EAF4FD] transition-colors flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="p-5 sm:p-6 overflow-y-auto">
                      <PinPadEntry
                        pin={pinState.pin}
                        hasError={pinState.hasError}
                        errorMessage="Неверный пин-код. Спросите пин-код у кого-то из семьи Друмовых!"
                        title="Введите 4-значный пин-код"
                        subtitle={
                          <>
                            Пин-код знают <strong>Папа и Мама малыша</strong> (можно спросить у семьи Друмовых). Или вернитесь к анкете и заполните её — книга откроется автоматически!
                          </>
                        }
                        hintTestId="prediction-book-pin-hint"
                        errorTestId="prediction-book-pin-error"
                        testIdPrefix="prediction-book-pin"
                        submitLabel="Войти"
                        submitTestId="prediction-book-pin-submit-btn"
                        enableKeyboardCapture={isPinModalOpen}
                        onDigitPress={handleBookPinDigit}
                        onBackspace={handleBookPinBackspace}
                        onSubmit={handleBookPinSubmit}
                        footerAction={
                          <div className="pt-1 text-center">
                            <button
                              type="button"
                              onClick={() => setIsPinModalOpen(false)}
                              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold text-[#AD3967] bg-[#FFF5F9] border border-dashed border-[#F7BFD5] hover:bg-[#FCEBF2] cursor-pointer"
                            >
                              Назад к анкете
                            </button>
                          </div>
                        }
                      />
                    </div>
                  </div>
                </m.div>
              </m.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};

