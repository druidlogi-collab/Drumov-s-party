import React, { useEffect, useRef, useState } from 'react';
import { TopBar, type ActiveSection } from './components/TopBar';
import { QuestionnaireWizard } from './components/QuestionnaireWizard';
import { PersonalCabinet } from './components/PersonalCabinet';
import { SuspenseRevealModal } from './components/SuspenseRevealModal';
import { preloadParentsPuppetTextures } from './components/ParentsCharacterPuppetCanvas';
import { warmVignetteExportAssets } from './components/PhotoWishStudio';
import { OrganizerModal } from './components/OrganizerModal';
import { HeartOnlyEmblem, PARTY_EMBLEM_SRC } from './components/BabyAvatarBuilder';
import { warmRevealVideoCache } from './utils/videoCacheService';
import {
  createQuestionnaireRecord,
  deduplicateQuestionnairesKeepOriginal,
  filterOutDuplicateNewSubmissions,
  type BabyQuestionnaire,
  type QuestionnaireInput,
  type OrganizerConfig,
} from './utils/revealLogic';
import {
  BACKGROUND_BGM_PLAYBACK_RATE,
  soundEngine,
} from './utils/soundEngine';
import {
  MUSIC_PLAYLIST,
  normalizeTrackIndex,
  getNextTrackIndex,
  getPrevTrackIndex,
} from './utils/musicPlaylist';
import {
  loadInitialQuestionnairesSync,
  loadOrganizerConfigSync,
  hydratePartyStateFromStorage,
  subscribeToRealtimePartyUpdates,
  persistNewQuestionnaires,
  persistQuestionnaireVideoOnly,
  persistDeleteQuestionnaire,
  persistClearAllQuestionnaires,
  persistOrganizerConfig,
  getOrCreateDeviceIdSync,
  loadDeviceAccessSync,
  saveDeviceAccessState,
  doesDeviceQuestionnaireExist,
  clearQuestionnaireDraftMediaFromIdb,
  type DeviceAccessState,
} from './utils/storageService';
import {
  clearQuestionnaireDraftSync,
  loadQuestionnaireDraftSync,
  loadSavedActiveSectionSync,
  resolvePostSubmitQuestionnaireAction,
  resolveTopBarLogoAction,
  saveActiveSectionSync,
  shouldSkipSplashForResume,
} from './utils/questionnaireDraft';
import { Lock, BookOpen, Sparkles, CheckCircle2 } from 'lucide-react';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m } from 'motion/react';
import { PAGE_SPRING, SPLASH_TRANSITION_TIMING, STEP_SPRING } from './utils/motionEngine';

const ADMIN_UNLOCKED_KEY = 'drumov_party_admin_unlocked_v1';

function isAdminQueryParamPresent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('admin') === '1';
  } catch {
    return window.location.search.includes('admin=1');
  }
}

export default function App() {
  const [questionnaires, setQuestionnaires] = useState<BabyQuestionnaire[]>(
    loadInitialQuestionnairesSync
  );
  const [deviceAccess, setDeviceAccess] = useState<DeviceAccessState>(loadDeviceAccessSync);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(() => isAdminQueryParamPresent());

  const initialDraftSnapshotRef = useRef<ReturnType<typeof loadQuestionnaireDraftSync> | undefined>(
    undefined
  );
  if (initialDraftSnapshotRef.current === undefined) {
    initialDraftSnapshotRef.current = isAdminQueryParamPresent()
      ? null
      : loadQuestionnaireDraftSync();
  }
  const initialDraftSnapshot = initialDraftSnapshotRef.current;

  const initialRestoredSectionRef = useRef<ActiveSection | null>(null);
  if (initialRestoredSectionRef.current === null) {
    const initialHistoryUnlocked = Boolean(
      isAdminQueryParamPresent() ||
        deviceAccess.isPredictionBookPinUnlocked ||
        (doesDeviceQuestionnaireExist(deviceAccess, questionnaires) &&
          deviceAccess.hasLearnedGender)
    );
    initialRestoredSectionRef.current = loadSavedActiveSectionSync(
      initialHistoryUnlocked,
      isAdminQueryParamPresent()
    );
  }
  const initialRestoredSection = initialRestoredSectionRef.current;

  const [activeSection, setActiveSection] = useState<ActiveSection>(initialRestoredSection);
  const [renderedSection, setRenderedSection] = useState<ActiveSection>(initialRestoredSection);
  const [exitingSection, setExitingSection] = useState<ActiveSection | null>(null);
  const [sectionTransitionPhase, setSectionTransitionPhase] = useState<
    'idle' | 'entering'
  >('idle');
  const [sectionTransitionDir, setSectionTransitionDir] = useState<'forward' | 'backward'>(
    'forward'
  );

  // Smooth full-screen Family Emblem splash ALWAYS appears on load/reload/re-entry (then dissolves cleanly onto the saved step/section)
  const [splashPhase, setSplashPhase] = useState<'entering' | 'visible' | 'fading' | 'hidden'>(() => {
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const skip = shouldSkipSplashForResume({
      isAutostartQuery: search.includes('autostart=1'),
      isTestHoldQuery: search.includes('testHold1=1') || search.includes('testWheelEnd=1'),
      isAdminQuery: isAdminQueryParamPresent(),
      draft: initialDraftSnapshot,
      restoredSection: initialRestoredSection,
    });
    return skip ? 'hidden' : 'entering';
  });

  const [hasSelectedRelation, setHasSelectedRelation] = useState<boolean>(() => {
    return Boolean(
      deviceAccess.hasCompletedQuestionnaire ||
        deviceAccess.isPredictionBookPinUnlocked ||
        deviceAccess.unlocked ||
        (initialDraftSnapshot &&
          (initialDraftSnapshot.wizardStage !== 'intro' ||
            initialDraftSnapshot.hasClickedRelation))
    );
  });
  const [isMusicPaused, setIsMusicPaused] = useState<boolean>(false);
  const [isActuallyMusicPlaying, setIsActuallyMusicPlaying] = useState<boolean>(false);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(0);

  const isMusicPausedRef = useRef<boolean>(false);
  isMusicPausedRef.current = isMusicPaused;
  const currentTrack =
    MUSIC_PLAYLIST[normalizeTrackIndex(currentTrackIndex)] || MUSIC_PLAYLIST[0];
  const currentTrackRateRef = useRef<number>(currentTrack.playbackRate);
  currentTrackRateRef.current = currentTrack.playbackRate;
  const shouldPlayAfterTrackSwitchRef = useRef<boolean>(false);
  const pendingAutoPlayAfterLoadRef = useRef<boolean>(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const [activeRevealItem, setActiveRevealItem] = useState<BabyQuestionnaire | null>(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.search.includes('testHold1=1') ||
        window.location.search.includes('testWheelEnd=1'))
    ) {
      return createQuestionnaireRecord(
        {
          parentName: 'Артём',
          relation: 'Дядя',
          gender: 'girl',
          babyName: 'Есения',
          eyeColor: 'Б) Мамины (Карие)',
          hairColor: 'А) Папины',
          noseShape: 'Б) Мамина',
          resemblance: 'В) На обоих поровну 50/50',
          gait: 'А) Как у папы',
          character: 'Б) Спокойный и рассудительный',
          cuteTraits: ['Заливистый смех'],
          familyWish: 'Счастья и крепкого здоровья!',
        },
        'test_device',
        'q_test_hold_1',
        new Date().toISOString()
      );
    }
    return null;
  });
  const [activeRevealPairItems, setActiveRevealPairItems] = useState<BabyQuestionnaire[] | null>(
    null
  );
  const [organizerConfig, setOrganizerConfig] = useState<OrganizerConfig>(loadOrganizerConfigSync);
  const [isOrganizerOpen, setIsOrganizerOpen] = useState(false);
  const [isFillingNewQuestionnaire, setIsFillingNewQuestionnaire] = useState<boolean>(() =>
    Boolean(initialDraftSnapshot?.isFillingNewQuestionnaire)
  );
  const [isAdminRestoreMode, setIsAdminRestoreMode] = useState(false);
  const [isAdminPreviewReveal, setIsAdminPreviewReveal] = useState(false);
  const [wizardResetKey, setWizardResetKey] = useState(0);
  const [manualAdminSavedNotice, setManualAdminSavedNotice] = useState<string | null>(null);
  const [pendingEditQuestionnaire, setPendingEditQuestionnaire] =
    useState<BabyQuestionnaire | null>(null);

  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const mutationVersionRef = useRef<number>(0);
  const latestSubmittedRecordsRef = useRef<BabyQuestionnaire[]>([]);
  const latestSubmissionWasManualAdminRef = useRef<boolean>(false);
  const questionnairesRef = useRef<BabyQuestionnaire[]>(questionnaires);
  questionnairesRef.current = questionnaires;
  const activeSectionRef = useRef<ActiveSection>(activeSection);
  activeSectionRef.current = activeSection;
  const renderedSectionRef = useRef<ActiveSection>(renderedSection);
  renderedSectionRef.current = renderedSection;
  const activeRevealItemRef = useRef<BabyQuestionnaire | null>(activeRevealItem);
  activeRevealItemRef.current = activeRevealItem;

  const sectionExitTimerRef = useRef<number | null>(null);
  const sectionEnterTimerRef = useRef<number | null>(null);
  const splashFadeTimeoutRef = useRef<number | null>(null);
  const splashHideTimeoutRef = useRef<number | null>(null);

  const clearSectionTransitionTimers = React.useCallback(() => {
    if (sectionExitTimerRef.current !== null) {
      window.clearTimeout(sectionExitTimerRef.current);
      sectionExitTimerRef.current = null;
    }
    if (sectionEnterTimerRef.current !== null) {
      window.clearTimeout(sectionEnterTimerRef.current);
      sectionEnterTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearSectionTransitionTimers();
    };
  }, [clearSectionTransitionTimers]);

  const hasHydratedStorageRef = useRef<boolean>(false);

  const syncPartyStateFromServer = React.useCallback(async () => {
    const versionAtStart = mutationVersionRef.current;
    try {
      const {
        questionnaires: hydratedList,
        organizerConfig: hydratedCfg,
        deviceAccess: hydratedAccess,
      } = await hydratePartyStateFromStorage();
      hasHydratedStorageRef.current = true;
      if (mutationVersionRef.current !== versionAtStart) {
        return;
      }
      if (Array.isArray(hydratedList)) {
        setQuestionnaires((prev) => {
          const prevKey = prev
            .map(
              (q) =>
                `${q.id}:${q.createdAtIso}:${q.updatedAtIso || ''}:${q.babyName}:${q.gender}:${q.voiceWishDataUrl || ''}:${q.guestPhotoDataUrl ? 1 : 0}`
            )
            .join('|');
          const nextKey = hydratedList
            .map(
              (q) =>
                `${q.id}:${q.createdAtIso}:${q.updatedAtIso || ''}:${q.babyName}:${q.gender}:${q.voiceWishDataUrl || ''}:${q.guestPhotoDataUrl ? 1 : 0}`
            )
            .join('|');
          return prevKey === nextKey ? prev : hydratedList;
        });
        setDeviceAccess(hydratedAccess || loadDeviceAccessSync());
      }
      if (hydratedCfg) {
        const nextMode = hydratedCfg.secretGenderMode === 'boy' ? 'boy' : 'girl';
        setOrganizerConfig((prev) =>
          prev.secretGenderMode === nextMode && prev.contrastColorMode === false
            ? prev
            : {
                ...hydratedCfg,
                secretGenderMode: nextMode,
                contrastColorMode: false,
              }
        );
      }
    } catch {
      // ignore transient poll errors
    }
  }, []);

  const navigateToSection = React.useCallback(
    (targetSection: ActiveSection, options?: { syncServer?: boolean }) => {
      clearSectionTransitionTimers();

      const currentVisible = renderedSectionRef.current;
      setActiveSection(targetSection);
      saveActiveSectionSync(targetSection);

      if (currentVisible === targetSection) {
        setExitingSection(null);
        setSectionTransitionPhase('idle');
        if (options?.syncServer && targetSection === 'cabinet') {
          void syncPartyStateFromServer();
        }
        if (typeof window !== 'undefined' && window.scrollY > 4) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      const dir: 'forward' | 'backward' =
        targetSection === 'cabinet' ? 'forward' : 'backward';
      setSectionTransitionDir(dir);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const transitionMs = prefersReducedMotion ? 80 : 280;

      if (typeof window !== 'undefined' && window.scrollY > 2) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }

      setExitingSection(currentVisible);
      setRenderedSection(targetSection);
      setSectionTransitionPhase('entering');

      sectionEnterTimerRef.current = window.setTimeout(() => {
        sectionEnterTimerRef.current = null;
        setExitingSection(null);
        setSectionTransitionPhase('idle');
        if (options?.syncServer && targetSection === 'cabinet') {
          void syncPartyStateFromServer();
        }
      }, transitionMs);
    },
    [clearSectionTransitionTimers, syncPartyStateFromServer]
  );

  const triggerSmoothSplashExit = React.useCallback(() => {
    setSplashPhase((prev) => {
      if (prev === 'hidden' || prev === 'fading') return prev;
      return 'fading';
    });
    if (splashFadeTimeoutRef.current !== null) {
      window.clearTimeout(splashFadeTimeoutRef.current);
      splashFadeTimeoutRef.current = null;
    }
    if (splashHideTimeoutRef.current !== null) {
      window.clearTimeout(splashHideTimeoutRef.current);
    }
    splashHideTimeoutRef.current = window.setTimeout(() => {
      setSplashPhase('hidden');
    }, SPLASH_TRANSITION_TIMING.exitTotalDurationMs);
  }, []);

  // Smooth full-screen Family Emblem splash lifecycle (+2s hold on start screen + silky layered dissolve)
  useEffect(() => {
    if (splashPhase === 'hidden') return;
    const enterTimer = window.setTimeout(() => {
      setSplashPhase('visible');
    }, SPLASH_TRANSITION_TIMING.enterDelayMs);
    splashFadeTimeoutRef.current = window.setTimeout(() => {
      setSplashPhase('fading');
    }, SPLASH_TRANSITION_TIMING.holdDurationMs);
    splashHideTimeoutRef.current = window.setTimeout(() => {
      setSplashPhase('hidden');
    }, SPLASH_TRANSITION_TIMING.hideAtMs);

    return () => {
      window.clearTimeout(enterTimer);
      if (splashFadeTimeoutRef.current !== null) {
        window.clearTimeout(splashFadeTimeoutRef.current);
      }
      if (splashHideTimeoutRef.current !== null) {
        window.clearTimeout(splashHideTimeoutRef.current);
      }
    };
  }, []);



  // Hydrate full persistent history from Firebase, Server API & IndexedDB on mount and subscribe in real-time
  useEffect(() => {
    try {
      window.localStorage.removeItem(ADMIN_UNLOCKED_KEY);
    } catch {
      // ignore
    }
    setDeviceAccess(loadDeviceAccessSync());
    void syncPartyStateFromServer();

    const unsubscribeRealtime = subscribeToRealtimePartyUpdates({
      onQuestionnairesUpdated: (realtimeQuestionnaires) => {
        setQuestionnaires((prev) => {
          const prevKey = prev
            .map(
              (q) =>
                `${q.id}:${q.createdAtIso}:${q.updatedAtIso || ''}:${q.babyName}:${q.gender}:${q.voiceWishDataUrl || ''}:${q.guestPhotoDataUrl ? 1 : 0}`
            )
            .join('|');
          const nextKey = realtimeQuestionnaires
            .map(
              (q) =>
                `${q.id}:${q.createdAtIso}:${q.updatedAtIso || ''}:${q.babyName}:${q.gender}:${q.voiceWishDataUrl || ''}:${q.guestPhotoDataUrl ? 1 : 0}`
            )
            .join('|');
          return prevKey === nextKey ? prev : realtimeQuestionnaires;
        });
        setDeviceAccess(loadDeviceAccessSync());
      },
      onOrganizerConfigUpdated: (nextGenderMode) => {
        const nextMode = nextGenderMode === 'boy' ? 'boy' : 'girl';
        setOrganizerConfig((prev) =>
          prev.secretGenderMode === nextMode && prev.contrastColorMode === false
            ? prev
            : {
                ...prev,
                secretGenderMode: nextMode,
                contrastColorMode: false,
              }
        );
      },
      onDeviceLockReset: () => {
        setDeviceAccess(loadDeviceAccessSync());
      },
    });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && !activeRevealItemRef.current) {
        void syncPartyStateFromServer();
      }
    };

    const warmVideoAfterLoad = () => {
      void warmRevealVideoCache();
    };

    const warmEngines = () => {
      preloadParentsPuppetTextures();
      warmVignetteExportAssets();
      soundEngine.warmBuffers();
      if (document.readyState === 'complete') {
        warmVideoAfterLoad();
      } else {
        window.addEventListener('load', warmVideoAfterLoad, { once: true });
      }
    };

    let idleCallbackId: number | null = null;
    let idlePreloadTimer: number | null = null;
    if (typeof window.requestIdleCallback === 'function') {
      idleCallbackId = window.requestIdleCallback(warmEngines, { timeout: 900 });
    } else {
      idlePreloadTimer = window.setTimeout(warmEngines, 450);
    }

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('load', warmVideoAfterLoad);
      if (idleCallbackId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleCallbackId);
      }
      if (idlePreloadTimer !== null) {
        window.clearTimeout(idlePreloadTimer);
      }
      unsubscribeRealtime();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [syncPartyStateFromServer]);

  // Whenever questionnaires change after hydration, verify if the current device's saved questionnaire was explicitly deleted by Admin
  useEffect(() => {
    if (!hasHydratedStorageRef.current) return;
    const current = loadDeviceAccessSync();
    if (
      current.hasCompletedQuestionnaire &&
      !doesDeviceQuestionnaireExist(current, questionnaires) &&
      latestSubmittedRecordsRef.current.length === 0
    ) {
      const resetState = saveDeviceAccessState({
        hasCompletedQuestionnaire: false,
        hasLearnedGender: false,
        unlocked: false,
        questionnaireId: undefined,
        questionnaireIds: [],
        participantName: undefined,
        relation: undefined,
      });
      setDeviceAccess(resetState);
    }
  }, [questionnaires]);

  const markGenderLearnedOnDevice = () => {
    setLockedNotice(null);
    if (latestSubmissionWasManualAdminRef.current) {
      const updatedAccess = saveDeviceAccessState({
        isPredictionBookPinUnlocked: true,
        unlocked: true,
      });
      setDeviceAccess(updatedAccess);
      return;
    }
    const submitted = latestSubmittedRecordsRef.current;
    const primaryRec = submitted[0];
    const combinedNames =
      submitted.length > 1
        ? submitted.map((r) => r.parentName).join(' и ')
        : primaryRec?.parentName;
    const updatedAccess = saveDeviceAccessState({
      hasCompletedQuestionnaire: true,
      hasLearnedGender: true,
      unlocked: true,
      ...(primaryRec
        ? {
            participantName: combinedNames || primaryRec.parentName,
            relation: primaryRec.vignetteRelation || primaryRec.relation,
            questionnaireId: primaryRec.id,
            questionnaireIds: submitted.map((r) => r.id),
          }
        : {}),
    });
    setDeviceAccess(updatedAccess);
  };

  const markAdminUnlocked = () => {
    setIsAdminUnlocked(true);
    setLockedNotice(null);
  };

  const handleLongPressAdminTrigger = React.useCallback(() => {
    setIsAdminUnlocked(true);
    setLockedNotice(null);
    setActiveRevealItem(null);
    setActiveRevealPairItems(null);
    setIsOrganizerOpen(false);
    if (activeSectionRef.current !== 'cabinet') {
      navigateToSection('cabinet', { syncServer: true });
    }
  }, [navigateToSection]);

  const handleUnlockPredictionBookByPin = () => {
    const nextAccess = saveDeviceAccessState({
      isPredictionBookPinUnlocked: true,
      unlocked: true,
    });
    setDeviceAccess(nextAccess);
    setHasSelectedRelation(true);
    setLockedNotice(null);
  };

  // Background melody plays after relation selection, cabinet unlock, or manual Start toggle (never overrides user Pause)
  useEffect(() => {
    const audioEl = bgmAudioRef.current;
    if (!audioEl) return;

    const rate = currentTrackRateRef.current || BACKGROUND_BGM_PLAYBACK_RATE;
    audioEl.defaultPlaybackRate = rate;
    audioEl.playbackRate = rate;
    audioEl.volume = 0.65;
    audioEl.muted = false;
    audioEl.onplay = () => {
      setIsActuallyMusicPlaying(true);
    };
    audioEl.onplaying = () => {
      soundEngine.stopMusicBox();
      setIsActuallyMusicPlaying(true);
    };
    audioEl.onpause = () => {
      if (!soundEngine.isMusicBoxCurrentlyPlaying()) {
        setIsActuallyMusicPlaying(false);
      }
    };

    if (!hasSelectedRelation || isMusicPaused || activeRevealItem) {
      if (!audioEl.paused) {
        audioEl.pause();
      }
      if (activeRevealItem) {
        soundEngine.pauseBackgroundTrackForRoulette();
      } else if (isMusicPaused) {
        soundEngine.pauseBackgroundTrack();
        setIsActuallyMusicPlaying(false);
      }
      return;
    }

    if (soundEngine.isBackgroundPaused()) {
      return;
    }
    soundEngine.activateBackgroundMusicAfterRelation();
    if (audioEl.paused) {
      audioEl
        .play()
        .then(() => {
          soundEngine.stopMusicBox();
          setIsActuallyMusicPlaying(true);
        })
        .catch(() => {
          if (!isMusicPausedRef.current && !activeRevealItemRef.current) {
            soundEngine.startMusicBox();
            setIsActuallyMusicPlaying(soundEngine.isMusicBoxCurrentlyPlaying());
          }
        });
    } else {
      setIsActuallyMusicPlaying(true);
    }
  }, [hasSelectedRelation, isMusicPaused, activeRevealItem]);

  // Reload and resume playback cleanly whenever the active playlist track changes
  useEffect(() => {
    const audioEl = bgmAudioRef.current;
    if (!audioEl) return;

    const rate = currentTrack.playbackRate || BACKGROUND_BGM_PLAYBACK_RATE;
    audioEl.defaultPlaybackRate = rate;
    audioEl.playbackRate = rate;
    audioEl.volume = 0.65;
    audioEl.muted = false;
    audioEl.load();

    const wantsPlay =
      shouldPlayAfterTrackSwitchRef.current &&
      !isMusicPausedRef.current &&
      !activeRevealItemRef.current;
    shouldPlayAfterTrackSwitchRef.current = false;
    pendingAutoPlayAfterLoadRef.current = wantsPlay;

    if (wantsPlay) {
      audioEl
        .play()
        .then(() => {
          pendingAutoPlayAfterLoadRef.current = false;
          soundEngine.stopMusicBox();
          setIsActuallyMusicPlaying(true);
        })
        .catch(() => {
          // Will also retry cleanly onCanPlay once the new track finishes buffering
        });
    }
  }, [currentTrack.src, currentTrack.playbackRate]);

  // Resume background audio on user click/touch/key if browser autoplay policy deferred playback (strictly respects Pause)
  useEffect(() => {
    if (!hasSelectedRelation || isMusicPaused || activeRevealItem) return;
    const unlockAudioOnGesture = (evt: Event) => {
      if (activeRevealItemRef.current || isMusicPausedRef.current || soundEngine.isBackgroundPaused()) {
        return;
      }
      const target = evt.target as HTMLElement | null;
      if (
        target &&
        typeof target.closest === 'function' &&
        (target.closest('[data-testid="continuous-bgm-badge"]') ||
          target.closest('[data-testid="top-bar-music-controls"]'))
      ) {
        return;
      }
      soundEngine.unlockAudioContext();
      const audioEl = bgmAudioRef.current;
      if (audioEl) {
        const rate = currentTrackRateRef.current || BACKGROUND_BGM_PLAYBACK_RATE;
        audioEl.defaultPlaybackRate = rate;
        audioEl.playbackRate = rate;
        audioEl.volume = 0.65;
        audioEl.muted = false;
        audioEl.onplaying = () => {
          soundEngine.stopMusicBox();
          setIsActuallyMusicPlaying(true);
        };
        if (audioEl.paused) {
          audioEl
            .play()
            .then(() => {
              soundEngine.stopMusicBox();
              setIsActuallyMusicPlaying(true);
            })
            .catch(() => {
              if (!isMusicPausedRef.current && !activeRevealItemRef.current) {
                soundEngine.startMusicBox();
                setIsActuallyMusicPlaying(soundEngine.isMusicBoxCurrentlyPlaying());
              }
            });
        } else {
          soundEngine.stopMusicBox();
          setIsActuallyMusicPlaying(true);
        }
      } else {
        soundEngine.ensureBackgroundTrackPlaying();
      }
    };
    window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
    window.addEventListener('touchstart', unlockAudioOnGesture, { passive: true });
    window.addEventListener('click', unlockAudioOnGesture, { passive: true });
    window.addEventListener('keydown', unlockAudioOnGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudioOnGesture);
      window.removeEventListener('touchstart', unlockAudioOnGesture);
      window.removeEventListener('click', unlockAudioOnGesture);
      window.removeEventListener('keydown', unlockAudioOnGesture);
    };
  }, [hasSelectedRelation, isMusicPaused, activeRevealItem]);

  const startOrResumeAudioPlayback = () => {
    soundEngine.unlockAudioContext();
    setHasSelectedRelation(true);
    setIsMusicPaused(false);
    isMusicPausedRef.current = false;
    soundEngine.setBackgroundPaused(false);
    const audioEl = bgmAudioRef.current;
    if (audioEl && !activeRevealItem) {
      const rate = currentTrackRateRef.current || BACKGROUND_BGM_PLAYBACK_RATE;
      audioEl.defaultPlaybackRate = rate;
      audioEl.playbackRate = rate;
      audioEl.volume = 0.65;
      audioEl.muted = false;
      audioEl
        .play()
        .then(() => {
          soundEngine.stopMusicBox();
          setIsActuallyMusicPlaying(true);
        })
        .catch(() => {
          soundEngine.startMusicBox();
          setIsActuallyMusicPlaying(true);
        });
    }
    setIsActuallyMusicPlaying(true);
  };

  const handleToggleMusic = () => {
    const audioEl = bgmAudioRef.current;
    const isPlayingNow = Boolean(
      (audioEl && !audioEl.paused) || soundEngine.isMusicBoxCurrentlyPlaying()
    );
    if (!isPlayingNow) {
      startOrResumeAudioPlayback();
    } else {
      pendingAutoPlayAfterLoadRef.current = false;
      setIsMusicPaused(true);
      isMusicPausedRef.current = true;
      setIsActuallyMusicPlaying(false);
      if (audioEl && !audioEl.paused) {
        audioEl.pause();
      }
      soundEngine.setBackgroundPaused(true);
    }
  };

  const handleNextTrack = () => {
    soundEngine.unlockAudioContext();
    setHasSelectedRelation(true);
    setIsMusicPaused(false);
    isMusicPausedRef.current = false;
    soundEngine.setBackgroundPaused(false);
    shouldPlayAfterTrackSwitchRef.current = true;
    setCurrentTrackIndex((prev) => getNextTrackIndex(prev));
  };

  const handlePrevTrack = () => {
    soundEngine.unlockAudioContext();
    setHasSelectedRelation(true);
    setIsMusicPaused(false);
    isMusicPausedRef.current = false;
    soundEngine.setBackgroundPaused(false);
    shouldPlayAfterTrackSwitchRef.current = true;
    setCurrentTrackIndex((prev) => getPrevTrackIndex(prev));
  };

  const handleRelationSelected = () => {
    setManualAdminSavedNotice(null);
    soundEngine.unlockAudioContext();
    setHasSelectedRelation(true);
    if (isMusicPausedRef.current || soundEngine.isBackgroundPaused()) {
      return;
    }
    soundEngine.activateBackgroundMusicAfterRelation();
    const audioEl = bgmAudioRef.current;
    if (audioEl && !activeRevealItem) {
      const rate = currentTrackRateRef.current || BACKGROUND_BGM_PLAYBACK_RATE;
      audioEl.defaultPlaybackRate = rate;
      audioEl.playbackRate = rate;
      audioEl.volume = 0.65;
      audioEl.muted = false;
      audioEl.onplaying = () => {
        soundEngine.stopMusicBox();
        setIsActuallyMusicPlaying(true);
      };
      if (audioEl.paused) {
        audioEl
          .play()
          .then(() => {
            soundEngine.stopMusicBox();
            setIsActuallyMusicPlaying(true);
          })
          .catch(() => {
            if (!isMusicPausedRef.current && !activeRevealItemRef.current) {
              soundEngine.startMusicBox();
              setIsActuallyMusicPlaying(soundEngine.isMusicBoxCurrentlyPlaying());
            }
          });
      }
    }
  };

  const handleCompleteQuestionnaire = (
    primaryInput: QuestionnaireInput,
    secondInput?: QuestionnaireInput,
    options?: { skipRevealAndGoToCabinet?: boolean }
  ) => {
    mutationVersionRef.current += 1;
    const deviceId = getOrCreateDeviceIdSync();
    const nowMs = Date.now();
    const randomSuffix = Math.random().toString(36).slice(2, 6);
    const customIso1 = primaryInput.customCreatedAtIso?.trim();
    const baseIso1 = customIso1 || new Date(nowMs).toISOString();
    const record1 = createQuestionnaireRecord(
      { ...primaryInput, hasArrived: true },
      deviceId,
      `q_${nowMs}_${randomSuffix}_1`,
      baseIso1
    );

    const candidateRecords: BabyQuestionnaire[] = [record1];

    if (secondInput) {
      const customIso2 = secondInput.customCreatedAtIso?.trim() || customIso1;
      const baseMs2 = customIso2 ? new Date(customIso2).getTime() : nowMs;
      const baseIso2 = !Number.isNaN(baseMs2)
        ? new Date(baseMs2 + 1).toISOString()
        : new Date(nowMs + 1).toISOString();
      const record2 = createQuestionnaireRecord(
        {
          ...secondInput,
          guestPhotoDataUrl: secondInput.guestPhotoDataUrl || primaryInput.guestPhotoDataUrl,
          voiceWishDataUrl: secondInput.voiceWishDataUrl || primaryInput.voiceWishDataUrl,
          hasArrived: true,
          customCreatedAtIso: baseIso2,
          isManualAdminEntry: secondInput.isManualAdminEntry ?? primaryInput.isManualAdminEntry,
        },
        deviceId,
        `q_${nowMs}_${randomSuffix}_2`,
        baseIso2
      );
      candidateRecords.push(record2);
    }

    const baseList = questionnairesRef.current;
    const createdRecords = filterOutDuplicateNewSubmissions(candidateRecords, baseList);
    if (createdRecords.length === 0) {
      return;
    }

    latestSubmittedRecordsRef.current = createdRecords;

    const combinedList = [...createdRecords, ...baseList];
    const { kept: deduplicatedList } = deduplicateQuestionnairesKeepOriginal(combinedList);

    questionnairesRef.current = deduplicatedList;
    setQuestionnaires(deduplicatedList);

    const keptPrimary = createdRecords[0] || record1;
    const keptPair: BabyQuestionnaire[] | null =
      createdRecords.length > 1 ? createdRecords : null;

    const combinedNames =
      createdRecords.length > 1
        ? createdRecords.map((r) => r.parentName).join(' и ')
        : keptPrimary.parentName;

    setLockedNotice(null);
    setIsFillingNewQuestionnaire(false);
    setIsAdminRestoreMode(false);
    clearQuestionnaireDraftSync();
    void clearQuestionnaireDraftMediaFromIdb();
    setWizardResetKey((prev) => prev + 1);

    const postAction = resolvePostSubmitQuestionnaireAction({
      skipRevealAndGoToCabinet: Boolean(options?.skipRevealAndGoToCabinet),
      isManualAdminEntry: Boolean(
        primaryInput.isManualAdminEntry || options?.skipRevealAndGoToCabinet
      ),
    });
    latestSubmissionWasManualAdminRef.current = !postAction.shouldMarkDeviceAsCompleted;

    if (!postAction.shouldOpenRevealModal) {
      if (postAction.shouldUnlockPredictionBookByPin) {
        const nextAccess = saveDeviceAccessState({
          isPredictionBookPinUnlocked: true,
          unlocked: true,
        });
        setDeviceAccess(nextAccess);
      }
      setActiveRevealItem(null);
      setActiveRevealPairItems(null);
      setManualAdminSavedNotice(
        `Анкета «${combinedNames}» сохранена в Книгу предсказаний. Перед вами новая пустая анкета.`
      );
      navigateToSection(postAction.targetSection);
    } else {
      setManualAdminSavedNotice(null);
      const nextAccess = saveDeviceAccessState(
        postAction.shouldMarkDeviceAsCompleted
          ? {
              hasCompletedQuestionnaire: true,
              hasLearnedGender: false,
              unlocked: false,
              participantName: combinedNames,
              relation: keptPrimary.vignetteRelation || keptPrimary.relation,
              questionnaireId: keptPrimary.id,
              questionnaireIds: createdRecords.map((r) => r.id),
            }
          : {
              isPredictionBookPinUnlocked: true,
              unlocked: true,
            }
      );
      setDeviceAccess(nextAccess);

      if (bgmAudioRef.current && !bgmAudioRef.current.paused) {
        bgmAudioRef.current.pause();
      }
      soundEngine.pauseBackgroundTrackForRoulette();
      setActiveRevealPairItems(keptPair);
      setActiveRevealItem(keptPrimary);
    }

    void (async () => {
      const syncedList = await persistNewQuestionnaires(createdRecords, deduplicatedList);
      if (Array.isArray(syncedList)) {
        setQuestionnaires(syncedList);
        const syncedById = new Map(syncedList.map((item) => [item.id, item]));
        const updatedPrimary = syncedById.get(keptPrimary.id);
        if (updatedPrimary) {
          setActiveRevealItem((prev) =>
            prev && prev.id === updatedPrimary.id ? updatedPrimary : prev
          );
        }
        if (keptPair && keptPair.length > 0) {
          setActiveRevealPairItems((prev) =>
            prev ? prev.map((item) => syncedById.get(item.id) || item) : prev
          );
        }
      }
    })();
  };

  const handleDeleteQuestionnaire = (id: string) => {
    mutationVersionRef.current += 1;
    const idsToDelete = new Set<string>([id]);
    const next = questionnaires.filter((item) => !idsToDelete.has(item.id));

    latestSubmittedRecordsRef.current = latestSubmittedRecordsRef.current.filter(
      (item) => !idsToDelete.has(item.id)
    );

    setQuestionnaires(next);

    const currentAccess = loadDeviceAccessSync();
    const stillHasRecord = doesDeviceQuestionnaireExist(currentAccess, next);
    if (currentAccess.hasCompletedQuestionnaire && !stillHasRecord) {
      const resetState = saveDeviceAccessState({
        hasCompletedQuestionnaire: false,
        hasLearnedGender: false,
        unlocked: false,
        questionnaireId: undefined,
        questionnaireIds: [],
        participantName: undefined,
        relation: undefined,
      });
      setDeviceAccess(resetState);
    }

    void Promise.all(
      Array.from(idsToDelete).map((delId) => persistDeleteQuestionnaire(delId, next))
    ).then((results) => {
      const latestServerList = results[results.length - 1];
      if (Array.isArray(latestServerList)) {
        setQuestionnaires(latestServerList);
      }
    });
  };

  const handleUpdateQuestionnaires = (updatedRecords: BabyQuestionnaire[]) => {
    if (!updatedRecords || updatedRecords.length === 0) return;
    mutationVersionRef.current += 1;
    const nowIso = new Date().toISOString();
    const stampedRecords = updatedRecords.map((rec) => ({
      ...rec,
      updatedAtIso: nowIso,
      finalBackgroundColor: (rec.gender === 'boy' ? 'blue' : 'pink') as 'blue' | 'pink',
    }));
    const updatedById = new Map(stampedRecords.map((r) => [r.id, r]));
    const nextList = questionnaires
      .map((item) => updatedById.get(item.id) || item)
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));

    setQuestionnaires(nextList);

    void (async () => {
      const syncedList = await persistNewQuestionnaires(stampedRecords, nextList);
      if (Array.isArray(syncedList)) {
        setQuestionnaires(syncedList);
      }
    })();
  };

  const handleReplaceQuestionnaireVideoOnly = React.useCallback(
    async (questionnaireId: string, newVideoDataUrl: string) => {
      mutationVersionRef.current += 1;
      const nowIso = new Date().toISOString();
      const baseList = questionnairesRef.current;
      const optimisticList = baseList.map((item) =>
        item.id === questionnaireId
          ? {
              ...item,
              voiceWishDataUrl: newVideoDataUrl,
              updatedAtIso: nowIso,
            }
          : item
      );
      setQuestionnaires(optimisticList);
      const syncedList = await persistQuestionnaireVideoOnly(
        questionnaireId,
        newVideoDataUrl,
        optimisticList
      );
      if (Array.isArray(syncedList)) {
        setQuestionnaires(syncedList);
      }
    },
    []
  );

  const handleClearAllQuestionnaires = () => {
    mutationVersionRef.current += 1;
    latestSubmittedRecordsRef.current = [];
    setQuestionnaires([]);
    clearQuestionnaireDraftSync();
    void clearQuestionnaireDraftMediaFromIdb();
    saveActiveSectionSync('questionnaire');
    const resetState = saveDeviceAccessState({
      hasCompletedQuestionnaire: false,
      hasLearnedGender: false,
      unlocked: false,
      questionnaireId: undefined,
      questionnaireIds: [],
      participantName: undefined,
      relation: undefined,
    });
    setDeviceAccess(resetState);

    void persistClearAllQuestionnaires().then((serverList) => {
      if (Array.isArray(serverList)) {
        setQuestionnaires(serverList);
      }
    });
  };

  const isDeviceCompletedAndActive = doesDeviceQuestionnaireExist(deviceAccess, questionnaires);

  const isHistoryUnlocked = Boolean(
    isAdminUnlocked ||
      deviceAccess.isPredictionBookPinUnlocked ||
      (isDeviceCompletedAndActive && deviceAccess.hasLearnedGender)
  );

  const ownDeviceRecords = questionnaires.filter((q) => {
    if (deviceAccess.questionnaireIds && deviceAccess.questionnaireIds.includes(q.id)) {
      return true;
    }
    if (deviceAccess.questionnaireId && q.id === deviceAccess.questionnaireId) {
      return true;
    }
    if (deviceAccess.deviceId && q.ownerId === deviceAccess.deviceId) {
      return true;
    }
    return false;
  });

  const adminSelectedGender =
    organizerConfig.secretGenderMode === 'boy' ? 'boy' : 'girl';

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
    <div
      data-testid="app-root-container"
      data-admin-gender={adminSelectedGender}
      data-admin-bg-color={adminSelectedGender === 'girl' ? 'pink' : 'blue'}
      data-device-unlocked={isHistoryUnlocked ? 'true' : 'false'}
      data-motion-engine="spring-gpu"
      className="min-h-screen flex flex-col text-[#4A4453] relative overflow-x-clip bg-transparent"
    >
      {/* Full-Screen Smooth Family Emblem Intro Splash */}
      {splashPhase !== 'hidden' && (
        <div
          data-testid="family-emblem-splash"
          data-splash-phase={splashPhase}
          onClick={triggerSmoothSplashExit}
          className={`splash-cloud-wallpaper fixed inset-0 z-50 flex flex-col items-center justify-center p-6 select-none overflow-hidden cursor-pointer ${
            splashPhase === 'fading' ? 'pointer-events-none' : ''
          }`}
          style={{
            willChange: 'opacity',
            transition: `opacity ${SPLASH_TRANSITION_TIMING.backdropFadeDurationMs}ms cubic-bezier(0.33, 0, 0.2, 1) ${
              splashPhase === 'fading' ? SPLASH_TRANSITION_TIMING.backdropFadeDelayMs : 0
            }ms`,
            opacity: splashPhase === 'fading' ? 0 : 1,
          }}
        >
          {/* Full-Screen Sparkling Nursery Starfield (strictly outside the central text band) */}
          <div
            data-testid="splash-ambient-starfield"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
            style={{
              willChange: 'opacity, transform',
              transition: `opacity ${SPLASH_TRANSITION_TIMING.starfieldExitMs}ms cubic-bezier(0.25, 0.1, 0.25, 1), transform ${SPLASH_TRANSITION_TIMING.starfieldExitMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
              opacity: splashPhase === 'fading' ? 0 : 1,
              transform: splashPhase === 'fading' ? 'scale3d(1.024, 1.024, 1)' : 'scale3d(1, 1, 1)',
            }}
          >
            {[
              // Upper sky constellation (above the emblem)
              { top: '5%', left: '9%', size: 'w-6 h-6', color: 'text-[#F497B6]', delay: '0s', dur: '1.9s', glow: 'drop-shadow-[0_0_8px_rgba(244,151,182,0.75)]' },
              { top: '8%', left: '26%', size: 'w-4 h-4', color: 'text-[#5CAEE6]', delay: '0.4s', dur: '2.3s', glow: 'drop-shadow-[0_0_6px_rgba(92,174,230,0.7)]' },
              { top: '5%', left: '50%', size: 'w-5 h-5', color: 'text-[#EC407A]', delay: '0.8s', dur: '2.0s', glow: 'drop-shadow-[0_0_8px_rgba(236,64,122,0.65)]' },
              { top: '7%', left: '75%', size: 'w-6 h-6', color: 'text-[#3B97E3]', delay: '0.2s', dur: '2.1s', glow: 'drop-shadow-[0_0_8px_rgba(59,151,227,0.75)]' },
              { top: '11%', left: '90%', size: 'w-4 h-4', color: 'text-[#F497B6]', delay: '1.1s', dur: '1.8s', glow: 'drop-shadow-[0_0_6px_rgba(244,151,182,0.7)]' },
              { top: '15%', left: '15%', size: 'w-5 h-5', color: 'text-[#3B97E3]', delay: '0.9s', dur: '2.2s', glow: 'drop-shadow-[0_0_7px_rgba(59,151,227,0.7)]' },
              { top: '14%', left: '38%', size: 'w-4 h-4', color: 'text-[#F497B6]', delay: '0.5s', dur: '2.1s', glow: 'drop-shadow-[0_0_6px_rgba(244,151,182,0.7)]' },
              { top: '14%', left: '63%', size: 'w-4 h-4', color: 'text-[#5CAEE6]', delay: '1.4s', dur: '2.0s', glow: 'drop-shadow-[0_0_6px_rgba(92,174,230,0.7)]' },
              { top: '17%', left: '84%', size: 'w-5 h-5', color: 'text-[#5CAEE6]', delay: '0.6s', dur: '2.4s', glow: 'drop-shadow-[0_0_7px_rgba(92,174,230,0.75)]' },
              // Side flanks alongside the narrow emblem frame only (22% - 48%)
              { top: '23%', left: '7%', size: 'w-5 h-5', color: 'text-[#EC407A]', delay: '0.3s', dur: '1.9s', glow: 'drop-shadow-[0_0_7px_rgba(236,64,122,0.65)]' },
              { top: '22%', left: '91%', size: 'w-6 h-6', color: 'text-[#F497B6]', delay: '1.2s', dur: '2.1s', glow: 'drop-shadow-[0_0_8px_rgba(244,151,182,0.75)]' },
              { top: '33%', left: '5%', size: 'w-6 h-6', color: 'text-[#3B97E3]', delay: '0.7s', dur: '2.0s', glow: 'drop-shadow-[0_0_8px_rgba(59,151,227,0.75)]' },
              { top: '34%', left: '92%', size: 'w-5 h-5', color: 'text-[#5CAEE6]', delay: '0.15s', dur: '1.85s', glow: 'drop-shadow-[0_0_7px_rgba(92,174,230,0.75)]' },
              { top: '45%', left: '6%', size: 'w-4 h-4', color: 'text-[#F497B6]', delay: '1.3s', dur: '2.2s', glow: 'drop-shadow-[0_0_6px_rgba(244,151,182,0.7)]' },
              { top: '46%', left: '92%', size: 'w-5 h-5', color: 'text-[#EC407A]', delay: '0.5s', dur: '2.0s', glow: 'drop-shadow-[0_0_8px_rgba(236,64,122,0.7)]' },
              // Lower sky constellation (strictly below the greeting text, >= 77%)
              { top: '77%', left: '10%', size: 'w-5 h-5', color: 'text-[#F497B6]', delay: '0.25s', dur: '2.05s', glow: 'drop-shadow-[0_0_7px_rgba(244,151,182,0.75)]' },
              { top: '78%', left: '32%', size: 'w-4 h-4', color: 'text-[#5CAEE6]', delay: '0.95s', dur: '1.95s', glow: 'drop-shadow-[0_0_6px_rgba(92,174,230,0.75)]' },
              { top: '78%', left: '68%', size: 'w-4 h-4', color: 'text-[#3B97E3]', delay: '0.35s', dur: '2.15s', glow: 'drop-shadow-[0_0_6px_rgba(59,151,227,0.7)]' },
              { top: '77%', left: '88%', size: 'w-6 h-6', color: 'text-[#F497B6]', delay: '1.05s', dur: '1.9s', glow: 'drop-shadow-[0_0_8px_rgba(244,151,182,0.75)]' },
              { top: '84%', left: '20%', size: 'w-6 h-6', color: 'text-[#3B97E3]', delay: '0.65s', dur: '2.2s', glow: 'drop-shadow-[0_0_8px_rgba(59,151,227,0.75)]' },
              { top: '83%', left: '50%', size: 'w-5 h-5', color: 'text-[#EC407A]', delay: '1.5s', dur: '1.85s', glow: 'drop-shadow-[0_0_7px_rgba(236,64,122,0.7)]' },
              { top: '85%', left: '78%', size: 'w-5 h-5', color: 'text-[#5CAEE6]', delay: '0.45s', dur: '2.1s', glow: 'drop-shadow-[0_0_7px_rgba(92,174,230,0.75)]' },
              { top: '91%', left: '9%', size: 'w-4 h-4', color: 'text-[#5CAEE6]', delay: '1.15s', dur: '2.3s', glow: 'drop-shadow-[0_0_6px_rgba(92,174,230,0.7)]' },
              { top: '92%', left: '35%', size: 'w-6 h-6', color: 'text-[#F497B6]', delay: '0.1s', dur: '1.95s', glow: 'drop-shadow-[0_0_8px_rgba(244,151,182,0.75)]' },
              { top: '92%', left: '63%', size: 'w-5 h-5', color: 'text-[#3B97E3]', delay: '0.85s', dur: '2.0s', glow: 'drop-shadow-[0_0_7px_rgba(59,151,227,0.75)]' },
              { top: '90%', left: '89%', size: 'w-5 h-5', color: 'text-[#EC407A]', delay: '1.35s', dur: '2.15s', glow: 'drop-shadow-[0_0_7px_rgba(236,64,122,0.7)]' },
            ].map((star, idx) => (
              <svg
                key={idx}
                viewBox="0 0 24 24"
                style={{
                  top: star.top,
                  left: star.left,
                  animationDelay: star.delay,
                  animationDuration: star.dur,
                }}
                className={`absolute ${star.size} ${star.color} ${star.glow} animate-splash-twinkle`}
              >
                <path
                  fill="currentColor"
                  d="M12 1 L14.5 9.5 L23 12 L14.5 14.5 L12 23 L9.5 14.5 L1 12 L9.5 9.5 Z"
                />
              </svg>
            ))}
          </div>

          <div
            className="relative z-20 flex flex-col items-center text-center space-y-5"
            style={{
              willChange: 'opacity, transform',
              transition:
                splashPhase === 'fading'
                  ? `opacity ${SPLASH_TRANSITION_TIMING.emblemExitMs}ms cubic-bezier(0.25, 0.1, 0.25, 1), transform ${SPLASH_TRANSITION_TIMING.emblemExitMs}ms cubic-bezier(0.25, 0.1, 0.25, 1)`
                  : 'opacity 900ms cubic-bezier(0.16, 1, 0.3, 1), transform 960ms cubic-bezier(0.16, 1, 0.3, 1)',
              opacity: splashPhase === 'visible' ? 1 : 0,
              transform:
                splashPhase === 'entering'
                  ? 'translate3d(0, 12px, 0) scale3d(0.972, 0.972, 1)'
                  : splashPhase === 'visible'
                    ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
                    : 'translate3d(0, -10px, 0) scale3d(0.978, 0.978, 1)',
            }}
          >
            <div className="relative p-3 sm:p-4 rounded-[36px] bg-white shadow-[0_20px_54px_rgba(105,165,210,0.26)] border-4 border-[#EBF6FF]">
              <div
                data-testid="splash-gentle-sparkles"
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 z-20"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-7 h-7 absolute -top-1 -left-1 text-[#F497B6] drop-shadow-[0_0_8px_rgba(244,151,182,0.8)] animate-splash-twinkle"
                  style={{ animationDelay: '0s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 1 L14.5 9.5 L23 12 L14.5 14.5 L12 23 L9.5 14.5 L1 12 L9.5 9.5 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-4 h-4 absolute top-5 -left-4 text-[#5CAEE6] drop-shadow-[0_0_6px_rgba(92,174,230,0.75)] animate-splash-twinkle"
                  style={{ animationDelay: '0.35s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 absolute -top-3 left-1/3 text-[#3B97E3] drop-shadow-[0_0_7px_rgba(59,151,227,0.75)] animate-splash-twinkle"
                  style={{ animationDelay: '0.7s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-4 h-4 absolute -top-3 right-1/3 text-[#F497B6] drop-shadow-[0_0_6px_rgba(244,151,182,0.75)] animate-splash-twinkle"
                  style={{ animationDelay: '0.2s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 absolute -top-2 right-2 text-[#5CAEE6] drop-shadow-[0_0_8px_rgba(92,174,230,0.8)] animate-splash-twinkle"
                  style={{ animationDelay: '0.55s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-4 h-4 absolute top-4 -right-4 text-[#EC407A] drop-shadow-[0_0_6px_rgba(236,64,122,0.75)] animate-splash-twinkle"
                  style={{ animationDelay: '1.25s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 absolute top-1/2 -right-4 text-[#F497B6] drop-shadow-[0_0_8px_rgba(244,151,182,0.8)] animate-splash-twinkle"
                  style={{ animationDelay: '1.1s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 absolute bottom-6 -right-4 text-[#3B97E3] drop-shadow-[0_0_7px_rgba(59,151,227,0.75)] animate-splash-twinkle"
                  style={{ animationDelay: '0.45s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 absolute top-1/3 -left-4 text-[#5CAEE6] drop-shadow-[0_0_7px_rgba(92,174,230,0.8)] animate-splash-twinkle"
                  style={{ animationDelay: '1.75s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 absolute bottom-6 -left-4 text-[#F497B6] drop-shadow-[0_0_7px_rgba(244,151,182,0.8)] animate-splash-twinkle"
                  style={{ animationDelay: '0.95s' }}
                >
                  <path
                    fill="currentColor"
                    d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z"
                  />
                </svg>
              </div>

              <div className="relative overflow-hidden rounded-[28px] border-2 border-dashed border-[#A8D8F8] bg-white p-5 sm:p-7 flex items-center justify-center">
                <img
                  src={PARTY_EMBLEM_SRC}
                  alt="Эмблема семьи Drumov's party"
                  data-testid="splash-family-emblem-img"
                  referrerPolicy="no-referrer"
                  className="relative z-10 w-40 h-40 sm:w-52 sm:h-52 object-contain bg-white mix-blend-multiply brightness-[1.03] contrast-[1.02]"
                />
              </div>
            </div>

            <div
              data-testid="splash-greeting-text"
              className="relative z-30 space-y-2 pt-1 max-w-md mx-auto px-2"
            >
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/95 border border-dashed border-[#A8D8F8] text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#5B82A6] shadow-xs">
                <span className="text-[#F497B6]">♛</span>
                <span>Drumov&apos;s Gender Party</span>
                <span className="text-[#7CC6F2]">★</span>
              </div>
              <p
                data-testid="splash-welcome-heading"
                className="font-display text-2xl sm:text-4xl font-black text-[#4A4453] leading-tight tracking-tight drop-shadow-[0_2px_10px_rgba(255,255,255,0.9)]"
              >
                Добро пожаловать на семейный праздник!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Background Audio Track */}
      <audio
        ref={bgmAudioRef}
        src={currentTrack.src}
        preload="auto"
        onCanPlay={(e) => {
          if (
            pendingAutoPlayAfterLoadRef.current &&
            !isMusicPausedRef.current &&
            !activeRevealItemRef.current
          ) {
            const el = e.currentTarget;
            if (el.paused) {
              el.play()
                .then(() => {
                  pendingAutoPlayAfterLoadRef.current = false;
                  soundEngine.stopMusicBox();
                  setIsActuallyMusicPlaying(true);
                })
                .catch(() => {});
            } else {
              pendingAutoPlayAfterLoadRef.current = false;
            }
          }
        }}
        onEnded={() => {
          const shouldContinue = !isMusicPausedRef.current && !activeRevealItemRef.current;
          shouldPlayAfterTrackSwitchRef.current = shouldContinue;
          pendingAutoPlayAfterLoadRef.current = shouldContinue;
          setCurrentTrackIndex((prev) => getNextTrackIndex(prev));
          if (!shouldContinue) {
            setIsActuallyMusicPlaying(false);
          }
        }}
        onError={() => {
          if (hasSelectedRelation && !isMusicPausedRef.current && !activeRevealItemRef.current) {
            soundEngine.startMusicBox();
            setIsActuallyMusicPlaying(soundEngine.isMusicBoxCurrentlyPlaying());
          }
        }}
        data-testid="continuous-bgm-audio"
        data-track-id={currentTrack.id}
        data-playback-rate={currentTrack.playbackRate}
        className="hidden"
      />

      <div
        data-testid="main-page-transition-wrapper"
        className="relative z-10 flex-1 flex flex-col w-full max-w-full overflow-x-clip"
        style={
          splashPhase === 'hidden'
            ? {
                opacity: 1,
                transform: 'none',
              }
            : {
                willChange: 'opacity, transform',
                transition: `opacity ${SPLASH_TRANSITION_TIMING.mainPageEnterDurationMs}ms cubic-bezier(0.16, 1, 0.3, 1) ${SPLASH_TRANSITION_TIMING.mainPageEnterDelayMs}ms, transform ${SPLASH_TRANSITION_TIMING.mainPageEnterDurationMs}ms cubic-bezier(0.16, 1, 0.3, 1) ${SPLASH_TRANSITION_TIMING.mainPageEnterDelayMs}ms`,
                opacity: splashPhase === 'fading' ? 1 : 0,
                transform:
                  splashPhase === 'fading'
                    ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
                    : 'translate3d(0, 14px, 0) scale3d(0.986, 0.986, 1)',
                pointerEvents: splashPhase === 'fading' ? 'auto' : 'none',
              }
        }
      >
        <TopBar
          activeSection={activeSection}
          hasCompletedQuestionnaire={isDeviceCompletedAndActive}
          hasLearnedGender={deviceAccess.hasLearnedGender}
          isPredictionBookPinUnlocked={Boolean(deviceAccess.isPredictionBookPinUnlocked)}
          isAdminUnlocked={isAdminUnlocked}
          isMusicPlaying={isActuallyMusicPlaying && !isMusicPaused && !activeRevealItem}
          onToggleMusic={handleToggleMusic}
          onPrevTrack={handlePrevTrack}
          onNextTrack={handleNextTrack}
          onNavigate={(section) => {
            setLockedNotice(null);
            setManualAdminSavedNotice(null);
            setActiveRevealItem(null);
            setActiveRevealPairItems(null);
            setIsOrganizerOpen(false);
            if (section === 'cabinet') {
              setHasSelectedRelation(true);
            }
            navigateToSection(section, { syncServer: section === 'cabinet' });
          }}
          onLogoClick={() => {
            setLockedNotice(null);
            setManualAdminSavedNotice(null);
            if (activeRevealItemRef.current) {
              setIsAdminPreviewReveal(false);
              soundEngine.resumeBackgroundTrackAfterRoulette();
            }
            setActiveRevealItem(null);
            setActiveRevealPairItems(null);
            setIsOrganizerOpen(false);

            const logoAction = resolveTopBarLogoAction({
              hasCompletedActiveQuestionnaire: isDeviceCompletedAndActive,
              isFillingNewQuestionnaire,
              isAdminRestoreMode,
            });
            if (logoAction.shouldClearDraft) {
              clearQuestionnaireDraftSync();
              void clearQuestionnaireDraftMediaFromIdb();
            }
            if (logoAction.shouldResetToCompletedScreen) {
              setIsAdminRestoreMode(false);
              setIsFillingNewQuestionnaire(false);
            }
            navigateToSection(logoAction.targetSection);
          }}
          onUnlockPredictionBookByPin={handleUnlockPredictionBookByPin}
          onAdminUnlock={markAdminUnlocked}
          onLongPressAdminTrigger={handleLongPressAdminTrigger}
          onOpenOrganizer={() => setIsOrganizerOpen(true)}
        />

        <AnimatePresence initial={false}>
          {lockedNotice && !isHistoryUnlocked && (
            <m.div
              key="questionnaire-locked-notice"
              role="status"
              data-testid="questionnaire-locked-notice"
              initial={{ opacity: 0, y: -10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.985 }}
              transition={STEP_SPRING}
              className="max-w-[760px] w-full mx-auto px-2.5 sm:px-4 pt-2.5"
            >
              <div className="rounded-2xl bg-[#FFF0F6]/95 border-[1.5px] border-dashed border-[#F497B6] px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#C86D8E]">
                  <Lock className="w-4 h-4 shrink-0 text-[#D46A8E]" />
                  <span>{lockedNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLockedNotice(null)}
                  className="text-xs font-bold text-[#857F92] hover:text-[#4A4453] px-2 py-1 rounded-lg cursor-pointer shrink-0"
                >
                  Понятно
                </button>
              </div>
            </m.div>
          )}
        </AnimatePresence>

        <main
          className="flex-1 w-full max-w-full overflow-x-clip"
          data-active-section={activeSection}
          data-rendered-section={renderedSection}
          data-section-transition={sectionTransitionPhase}
          data-transition-engine="motion-spring-gpu"
        >
          <div className="page-stack-grid">
            <m.div
              key="section-pane-questionnaire"
              aria-hidden={renderedSection !== 'questionnaire'}
              initial={false}
              animate={{
                opacity: renderedSection === 'questionnaire' ? 1 : 0,
                x:
                  renderedSection === 'questionnaire'
                    ? 0
                    : sectionTransitionDir === 'forward'
                      ? -26
                      : 26,
                scale: renderedSection === 'questionnaire' ? 1 : 0.99,
              }}
              transition={{
                x: PAGE_SPRING,
                scale: PAGE_SPRING,
                opacity: {
                  duration: renderedSection === 'questionnaire' ? 0.2 : 0.15,
                  ease: [0.22, 1, 0.36, 1],
                },
              }}
              style={{ willChange: 'transform, opacity' }}
              className={`page-stack-pane transform-gpu ${
                renderedSection !== 'questionnaire' && exitingSection !== 'questionnaire'
                  ? 'page-stack-pane-hidden'
                  : exitingSection === 'questionnaire' && renderedSection !== 'questionnaire'
                    ? 'page-stack-pane-exit'
                    : 'page-stack-pane-enter'
              }`}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <m.div
                  key={
                    isDeviceCompletedAndActive && !isAdminUnlocked && !isFillingNewQuestionnaire && !activeRevealItem
                      ? 'questionnaire-completed-banner-view'
                      : 'questionnaire-wizard-form-view'
                  }
                  initial={{ opacity: 0, y: 10, scale: 0.992 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.992 }}
                  transition={{
                    y: STEP_SPRING,
                    scale: STEP_SPRING,
                    opacity: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
                  }}
                >
                {isDeviceCompletedAndActive && !isAdminUnlocked && !isFillingNewQuestionnaire && !activeRevealItem ? (
                  <section
                    data-testid="device-already-completed-banner"
                    className="max-w-[680px] w-full mx-auto px-2.5 sm:px-4 py-4 sm:py-6"
                  >
                    <div className="cloud-card-pink p-1.5 shadow-lg">
                      <div className="cloud-stitch-pink p-5 sm:p-7 bg-gradient-to-b from-white via-[#FFFBFD] to-[#F2F9FE] text-center space-y-4">
                        <div className="flex justify-center">
                          <HeartOnlyEmblem className="w-14 h-14 sm:w-16 sm:h-16" />
                        </div>

                        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#EBF7FF] via-[#FFF9FC] to-[#FFF0F6] border border-dashed border-[#A8D8F8] text-xs font-extrabold text-[#3B7EA8]">
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#C86D8E]" />
                          <span>Ваша анкета сохранена в семейной истории</span>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs sm:text-sm text-[#5A5365] font-medium leading-relaxed max-w-lg mx-auto">
                            Ваше предсказание, портрет малыша и видео-виньетка бережно сохранены. Если вы хотите посмотреть, что думают другие члены семьи — нажмите кнопку вверху <strong>«Книга предсказаний»</strong> (или кнопку ниже).
                          </p>
                        </div>

                        <div className="pt-2 flex flex-col items-center justify-center gap-2.5 max-w-md mx-auto">
                          {ownDeviceRecords.length > 0 && (
                            <button
                              type="button"
                              data-testid="resume-gender-reveal-btn"
                              onClick={() => {
                                if (bgmAudioRef.current && !bgmAudioRef.current.paused) {
                                  bgmAudioRef.current.pause();
                                }
                                soundEngine.pauseBackgroundTrackForRoulette();
                                setActiveRevealPairItems(
                                  ownDeviceRecords.length > 1 ? ownDeviceRecords : null
                                );
                                setActiveRevealItem(ownDeviceRecords[0]);
                              }}
                              className="btn-filter-all-pink-blue w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold text-[#4A4453] border-[1.5px] border-dashed inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.985]"
                            >
                              <Sparkles className="w-4 h-4 shrink-0 text-[#C86D8E]" />
                              <span>Узнать пол малыша</span>
                            </button>
                          )}

                          <button
                            type="button"
                            data-testid="completed-open-prediction-book-btn"
                            onClick={() => {
                              const updated = saveDeviceAccessState({
                                hasLearnedGender: true,
                                unlocked: true,
                              });
                              setDeviceAccess(updated);
                              navigateToSection('cabinet', { syncServer: true });
                            }}
                            className="btn-white-pink-blue-shimmer-frame w-full p-[2.5px] rounded-2xl cursor-pointer transition-transform active:scale-[0.985] animate-prediction-book-glow"
                          >
                            <span className="btn-white-pink-blue-shimmer-inner relative overflow-hidden w-full py-2.5 px-5 rounded-[13.5px] text-xs sm:text-sm font-extrabold text-[#3F3947] inline-flex items-center justify-center gap-2">
                              {/* Left organic nursery cloud & heart accent (1:1 true proportions, never overlapping text) */}
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 64 44"
                                className="pointer-events-none absolute left-0 top-0 h-full w-auto select-none"
                              >
                                <defs>
                                  <linearGradient id="btnCloudPinkL" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#FFF0F6" />
                                    <stop offset="100%" stopColor="#FBCFE2" />
                                  </linearGradient>
                                  <linearGradient id="btnCloudBlueL" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#EBF7FF" />
                                    <stop offset="100%" stopColor="#C3E5FC" />
                                  </linearGradient>
                                </defs>
                                {/* Soft blush-pink stitched cloud peeking from top-left (slightly smaller) */}
                                <g transform="translate(1.5, 1.5) scale(0.76)">
                                  <path
                                    d="M8 21h18.5a6.2 6.2 0 0 0 .7-12.3A7.6 7.6 0 0 0 13.6 6a6.8 6.8 0 0 0-6.5 4.8A5.1 5.1 0 0 0 8 21Z"
                                    fill="url(#btnCloudPinkL)"
                                    stroke="#FFFFFF"
                                    strokeWidth="2"
                                  />
                                  <path
                                    d="M8.8 19.6h16.9a4.9 4.9 0 0 0 .5-9.7A6.2 6.2 0 0 0 13.8 7.5a5.5 5.5 0 0 0-5.3 3.9A3.9 3.9 0 0 0 8.8 19.6Z"
                                    fill="none"
                                    stroke="#F293B6"
                                    strokeWidth="1.15"
                                    strokeDasharray="2.2 1.8"
                                  />
                                </g>
                                {/* Smaller sky-blue stitched cloud floating lower-left */}
                                <g transform="translate(15, 22)">
                                  <path
                                    d="M6 17h14a4.7 4.7 0 0 0 .5-9.3A5.8 5.8 0 0 0 10.3 5.5a5.2 5.2 0 0 0-4.9 3.6A3.9 3.9 0 0 0 6 17Z"
                                    fill="url(#btnCloudBlueL)"
                                    stroke="#FFFFFF"
                                    strokeWidth="1.8"
                                  />
                                  <path
                                    d="M6.7 15.8h12.6a3.6 3.6 0 0 0 .4-7.1A4.6 4.6 0 0 0 10.5 6.8a4.1 4.1 0 0 0-3.9 2.9A2.9 2.9 0 0 0 6.7 15.8Z"
                                    fill="none"
                                    stroke="#6BBBF0"
                                    strokeWidth="0.95"
                                    strokeDasharray="2 1.6"
                                  />
                                </g>
                                {/* Tiny pastel heart & pearl dot */}
                                <path
                                  d="M34 12.5c-.8-1.1-2.4-1.1-3.1 0-.7-1.1-2.3-1.1-3.1 0-.9 1.2-.1 2.8 3.1 4.6 3.2-1.8 4-3.4 3.1-4.6Z"
                                  fill="#F6B0CA"
                                  opacity="0.7"
                                />
                                <circle cx="9" cy="29" r="1.5" fill="#89C9F4" opacity="0.65" />
                              </svg>

                              {/* Right organic nursery cloud & heart accent (1:1 true proportions, asymmetric balance) */}
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 64 44"
                                className="pointer-events-none absolute right-0 top-0 h-full w-auto select-none"
                              >
                                <defs>
                                  <linearGradient id="btnCloudBlueR" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#EBF7FF" />
                                    <stop offset="100%" stopColor="#C3E5FC" />
                                  </linearGradient>
                                  <linearGradient id="btnCloudPinkR" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#FFF0F6" />
                                    <stop offset="100%" stopColor="#FBCFE2" />
                                  </linearGradient>
                                </defs>
                                {/* Soft sky-blue stitched cloud peeking from top-right (slightly smaller) */}
                                <g transform="translate(36.5, 2) scale(0.76)">
                                  <path
                                    d="M7 20h17.5a5.9 5.9 0 0 0 .6-11.7A7.2 7.2 0 0 0 12.4 5.8a6.5 6.5 0 0 0-6.2 4.5A4.8 4.8 0 0 0 7 20Z"
                                    fill="url(#btnCloudBlueR)"
                                    stroke="#FFFFFF"
                                    strokeWidth="2"
                                  />
                                  <path
                                    d="M7.8 18.6h15.9a4.6 4.6 0 0 0 .5-9.1A5.9 5.9 0 0 0 12.6 7.2a5.2 5.2 0 0 0-5 3.7A3.7 3.7 0 0 0 7.8 18.6Z"
                                    fill="none"
                                    stroke="#6BBBF0"
                                    strokeWidth="1.15"
                                    strokeDasharray="2.2 1.8"
                                  />
                                </g>
                                {/* Smaller blush-pink stitched cloud floating lower-right */}
                                <g transform="translate(21, 22)">
                                  <path
                                    d="M6 17h14a4.7 4.7 0 0 0 .5-9.3A5.8 5.8 0 0 0 10.3 5.5a5.2 5.2 0 0 0-4.9 3.6A3.9 3.9 0 0 0 6 17Z"
                                    fill="url(#btnCloudPinkR)"
                                    stroke="#FFFFFF"
                                    strokeWidth="1.8"
                                  />
                                  <path
                                    d="M6.7 15.8h12.6a3.6 3.6 0 0 0 .4-7.1A4.6 4.6 0 0 0 10.5 6.8a4.1 4.1 0 0 0-3.9 2.9A2.9 2.9 0 0 0 6.7 15.8Z"
                                    fill="none"
                                    stroke="#F293B6"
                                    strokeWidth="0.95"
                                    strokeDasharray="2 1.6"
                                  />
                                </g>
                                {/* Tiny pastel heart & pearl dot */}
                                <path
                                  d="M27 14c-.8-1.1-2.4-1.1-3.1 0-.7-1.1-2.3-1.1-3.1 0-.9 1.2-.1 2.8 3.1 4.6 3.2-1.8 4-3.4 3.1-4.6Z"
                                  fill="#85C7F2"
                                  opacity="0.7"
                                />
                                <circle cx="52" cy="31" r="1.6" fill="#F5A9C4" opacity="0.65" />
                              </svg>

                              <BookOpen className="relative z-10 w-4 h-4 shrink-0 text-[#3B82C4]" />
                              <span className="relative z-10">Открыть «Книгу предсказаний»</span>
                            </span>
                          </button>
                        </div>

                        <div className="pt-1 max-w-md mx-auto">
                          <button
                            type="button"
                            data-testid="start-another-questionnaire-btn"
                            onClick={() => {
                              setIsFillingNewQuestionnaire(true);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="btn-nursery-bg w-full py-2.5 px-4 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                          >
                            <Sparkles className="w-4 h-4 text-[#4A8DB7] shrink-0" />
                            <span>Заполнить новую анкету</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>
                ) : (
                  <>
                    {manualAdminSavedNotice && (
                      <div
                        role="status"
                        data-testid="manual-admin-saved-notice"
                        className="max-w-[760px] w-full mx-auto px-2.5 sm:px-4 pt-2.5"
                      >
                        <div className="rounded-2xl bg-[#EEF9F3] border-[1.5px] border-dashed border-[#8FD4B0] px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-2xs">
                          <div className="flex items-center gap-2 text-xs font-extrabold text-[#226646]">
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#2E8F61]" />
                            <span>{manualAdminSavedNotice}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setManualAdminSavedNotice(null)}
                            className="text-xs font-bold text-[#527A66] hover:text-[#226646] px-2 py-1 rounded-lg cursor-pointer shrink-0"
                          >
                            Скрыть
                          </button>
                        </div>
                      </div>
                    )}
                    <QuestionnaireWizard
                      key={`${isAdminRestoreMode ? 'admin-restore-wizard' : 'guest-wizard'}-${wizardResetKey}`}
                      onCompleteQuestionnaire={handleCompleteQuestionnaire}
                      onRelationSelected={handleRelationSelected}
                      isAdminUnlocked={isAdminUnlocked}
                      isAdminRestoreMode={isAdminRestoreMode}
                      isFillingNewQuestionnaire={isFillingNewQuestionnaire}
                      onCancelAdminRestore={() => {
                        setIsAdminRestoreMode(false);
                        setIsFillingNewQuestionnaire(false);
                        navigateToSection('cabinet');
                      }}
                    />
                  </>
                )}
                </m.div>
              </AnimatePresence>
            </m.div>

            <m.div
              key="section-pane-cabinet"
              aria-hidden={renderedSection !== 'cabinet'}
              initial={false}
              animate={{
                opacity: renderedSection === 'cabinet' ? 1 : 0,
                x:
                  renderedSection === 'cabinet'
                    ? 0
                    : sectionTransitionDir === 'forward'
                      ? 26
                      : -26,
                scale: renderedSection === 'cabinet' ? 1 : 0.99,
              }}
              transition={{
                x: PAGE_SPRING,
                scale: PAGE_SPRING,
                opacity: {
                  duration: renderedSection === 'cabinet' ? 0.2 : 0.15,
                  ease: [0.22, 1, 0.36, 1],
                },
              }}
              style={{ willChange: 'transform, opacity' }}
              className={`page-stack-pane transform-gpu ${
                renderedSection !== 'cabinet' && exitingSection !== 'cabinet'
                  ? 'page-stack-pane-hidden'
                  : exitingSection === 'cabinet' && renderedSection !== 'cabinet'
                    ? 'page-stack-pane-exit'
                    : 'page-stack-pane-enter'
              }`}
            >
              <PersonalCabinet
                questionnaires={questionnaires}
                secretGenderMode={adminSelectedGender}
                isAdminUnlocked={isAdminUnlocked}
                ownQuestionnaireIds={ownDeviceRecords.map((q) => q.id)}
                onDeleteQuestionnaire={handleDeleteQuestionnaire}
                onUpdateQuestionnaires={handleUpdateQuestionnaires}
                onReplaceQuestionnaireVideoOnly={handleReplaceQuestionnaireVideoOnly}
                onLongPressAdminTrigger={handleLongPressAdminTrigger}
                onClearAllQuestionnaires={handleClearAllQuestionnaires}
                initialEditQuestionnaire={pendingEditQuestionnaire}
                onConsumedInitialEditQuestionnaire={() => setPendingEditQuestionnaire(null)}
                onStartNewQuestionnaire={() => {
                  setManualAdminSavedNotice(null);
                  setIsAdminRestoreMode(false);
                  setIsFillingNewQuestionnaire(true);
                  navigateToSection('questionnaire');
                }}
                onStartAdminRestoreQuestionnaire={() => {
                  markAdminUnlocked();
                  setManualAdminSavedNotice(null);
                  setIsAdminRestoreMode(true);
                  setIsFillingNewQuestionnaire(true);
                  navigateToSection('questionnaire');
                }}
              />
            </m.div>
          </div>
        </main>
      </div>

      {/* Suspense 3-2-1, Fortune Wheel & Reveal Modal */}
      {activeRevealItem && (
        <SuspenseRevealModal
          questionnaire={activeRevealItem}
          pairQuestionnaires={activeRevealPairItems || undefined}
          trueGender={adminSelectedGender}
          contrastColorMode={false}
          onGenderLearned={isAdminPreviewReveal ? undefined : markGenderLearnedOnDevice}
          onClose={() => {
            setIsAdminPreviewReveal(false);
            setActiveRevealItem(null);
            setActiveRevealPairItems(null);
            soundEngine.resumeBackgroundTrackAfterRoulette();
          }}
          onGoToCabinet={() => {
            const wasPreview = isAdminPreviewReveal;
            setIsAdminPreviewReveal(false);
            setActiveRevealItem(null);
            setActiveRevealPairItems(null);
            soundEngine.resumeBackgroundTrackAfterRoulette();
            if (!wasPreview) {
              markGenderLearnedOnDevice();
            }
            navigateToSection('cabinet');
          }}
        />
      )}

      {/* Organizer Secret Modal (•) */}
      {isOrganizerOpen && (
        <OrganizerModal
          config={organizerConfig}
          questionnaires={questionnaires}
          isAdminUnlocked={isAdminUnlocked}
          onAdminUnlock={markAdminUnlocked}
          onOpenHistoryCabinet={() => {
            markAdminUnlocked();
            setIsOrganizerOpen(false);
            navigateToSection('cabinet');
          }}
          onStartAdminRestoreQuestionnaire={() => {
            markAdminUnlocked();
            setManualAdminSavedNotice(null);
            setIsOrganizerOpen(false);
            setIsAdminRestoreMode(true);
            setIsFillingNewQuestionnaire(true);
            navigateToSection('questionnaire');
          }}
          onEditQuestionnaire={(item) => {
            markAdminUnlocked();
            setManualAdminSavedNotice(null);
            setIsOrganizerOpen(false);
            setPendingEditQuestionnaire(item);
            navigateToSection('cabinet', { syncServer: true });
          }}
          onTestReveal={(selectedGender) => {
            const normalizedGender = selectedGender === 'boy' ? 'boy' : 'girl';
            const normalizedConfig: OrganizerConfig = {
              ...organizerConfig,
              secretGenderMode: normalizedGender,
              contrastColorMode: false,
              updatedAtIso: new Date().toISOString(),
            };
            setOrganizerConfig(normalizedConfig);
            void persistOrganizerConfig(normalizedConfig);
            markAdminUnlocked();
            setIsOrganizerOpen(false);

            if (bgmAudioRef.current && !bgmAudioRef.current.paused) {
              bgmAudioRef.current.pause();
            }
            soundEngine.pauseBackgroundTrackForRoulette();

            const previewRecord = createQuestionnaireRecord(
              {
                parentName: 'Артём и Настя',
                relation: 'Папа и Мама',
                gender: normalizedGender,
                babyName: normalizedGender === 'boy' ? 'Малыш Друмов' : 'Малышка Друмова',
                eyeColor: 'В) Будет своя магия!',
                hairColor: 'В) На обоих 50/50',
                noseShape: 'В) Мама и Папа вместе',
                resemblance: 'В) На обоих поровну 50/50',
                gait: 'В) Идеальный микс',
                character: 'А) Душа компании',
                sleepHabit: 'В) На обоих!',
                humor: 'В) Самую очаровательную!',
                appetite: 'В) Бабушки и дедушки!',
                firstWord: 'А) Мама',
                cuteTraits: ['Заливистый смех', 'Нежные щёчки'],
                familyWish: 'Пусть малыш растёт здоровым, счастливым и окружённым любовью!',
              },
              'admin_preview',
              `admin_preview_${Date.now()}`,
              new Date().toISOString()
            );

            setIsAdminPreviewReveal(true);
            setActiveRevealPairItems(null);
            setActiveRevealItem(previewRecord);
          }}
          onDeleteQuestionnaire={handleDeleteQuestionnaire}
          onClearAllQuestionnaires={handleClearAllQuestionnaires}
          onSaveConfig={(nextConfig) => {
            const normalizedConfig: OrganizerConfig = {
              ...nextConfig,
              secretGenderMode: nextConfig.secretGenderMode === 'boy' ? 'boy' : 'girl',
              contrastColorMode: false,
              updatedAtIso: new Date().toISOString(),
            };
            setOrganizerConfig(normalizedConfig);
            void persistOrganizerConfig(normalizedConfig);
            markAdminUnlocked();
          }}
          onClose={() => setIsOrganizerOpen(false)}
        />
      )}
    </div>
      </MotionConfig>
    </LazyMotion>
  );
}

