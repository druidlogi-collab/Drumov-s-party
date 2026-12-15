import React, { useEffect, useLayoutEffect, useState, useRef } from 'react';
import {
  getRevealPresentation,
  getOppositeRevealColor,
  computeRouletteTargetAngle,
  getSectorColorAtAngle,
  computeRouletteProgressAngle,
  computeRoulettePointerDeflection,
  computeRoulettePointerFlexSkew,
  computeRouletteStageState,
  ROULETTE_DURATION_MS,
  ROULETTE_FINAL_PEG_HIT_PROGRESS,
  ROULETTE_SUSPENSE_SWELL_PROGRESS,
  ROULETTE_SPLIT_LOCK_PROGRESS,
  ROULETTE_POST_STOP_HOLD_MS,
  ROULETTE_POST_STOP_FADE_LEAD_MS,
  isAngleBetweenSectors,
  formatGuestSignature,
  isSplitGenderVignette,
  shouldRenderReadyMadeFullVignette,
  splitTextWithParensToSecondLine,
  type BabyGender,
  type BabyQuestionnaire,
  type RevealBgColor,
} from '../utils/revealLogic';
import { lockBodyScroll } from '../utils/scrollLock';
import { soundEngine } from '../utils/soundEngine';
import {
  computeOneSecondGlitchFrame,
  computeParentsHeadingFloatY,
  computeSnapToVideoTransitionState,
  getHoldCountdownColor,
  HOLD_COUNTDOWN_TIMING,
  resolveHoldCountdownStage,
} from '../utils/oneSecondGlitchMath';
import { BabyAvatarBuilder, HeartOnlyEmblem, PARTY_EMBLEM_SRC } from './BabyAvatarBuilder';
import {
  ParentCharacterPuppetCanvas,
  preloadParentsPuppetTextures,
  type ParentsOneSecActionStage,
} from './ParentsCharacterPuppetCanvas';
import { UltrasoundVideoStarryOverlay } from './UltrasoundVideoStarryOverlay';
import {
  REVEAL_VIDEO_URL,
  getReadyRevealVideoSrc,
  subscribeRevealVideoReady,
  warmRevealVideoCache,
  setLiveVideoStreamingPriority,
} from '../utils/videoCacheService';
import {
  PhotoWithCornerWish,
  downloadVignetteCompositeVideo,
} from './PhotoWishStudio';
import { downloadSingleVideoFile } from '../utils/videoSmoother';
import { PastelEmojiText } from './PastelEmoji';
import {
  Volume2,
  VolumeX,
  FolderHeart,
  X,
  Sparkles,
  Film,
  ChevronLeft,
  ChevronRight,
  Play,
} from 'lucide-react';

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
  decay: number;
  rotation: number;
  rotationSpeed: number;
  shape: 'circle' | 'star' | 'heart' | 'foil';
}

interface FallingConfettiPiece {
  x: number;
  y: number;
  vy: number;
  vx: number;
  width: number;
  height: number;
  color: string;
  secondaryColor: string;
  rotation: number;
  rotationSpeed: number;
  swayPhase: number;
  swaySpeed: number;
  tumblePhase: number;
  tumbleSpeed: number;
  shape: 'ribbon' | 'streamer' | 'circle' | 'heart' | 'star';
}

const SALUTE_COLORS = [
  '#FFFFFF',
  '#E1F3FF',
  '#B3E5FC',
  '#7CC6F2',
  '#42A5F5',
  '#2E86DE',
  '#FFF0F6',
  '#F8BBD0',
  '#F497B6',
  '#EC407A',
  '#D84378',
];

const SPRITE_CACHE = new Map<string, HTMLCanvasElement>();

function getParticleSprite(
  shape: 'ribbon' | 'streamer' | 'circle' | 'heart' | 'star' | 'foil',
  color: string
): HTMLCanvasElement {
  const key = `${shape}:${color}`;
  const cached = SPRITE_CACHE.get(key);
  if (cached) return cached;

  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    g.translate(size / 2, size / 2);
    g.fillStyle = color;

    if (shape === 'ribbon' || shape === 'foil') {
      g.beginPath();
      g.roundRect(-11, -6, 22, 12, 2.5);
      g.fill();
    } else if (shape === 'streamer') {
      g.strokeStyle = color;
      g.lineWidth = 3.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-12, -2);
      g.quadraticCurveTo(-4, 6, 4, -2);
      g.quadraticCurveTo(9, -6, 12, 1);
      g.stroke();
    } else if (shape === 'heart') {
      const s = 4.6;
      g.beginPath();
      g.moveTo(0, s * 2);
      g.bezierCurveTo(-s * 2.5, 0, -s * 1.4, -s * 2.2, 0, -s * 0.8);
      g.bezierCurveTo(s * 1.4, -s * 2.2, s * 2.5, 0, 0, s * 2);
      g.fill();
    } else if (shape === 'star') {
      const r = 12;
      g.beginPath();
      g.moveTo(0, -r);
      g.quadraticCurveTo(0, 0, r, 0);
      g.quadraticCurveTo(0, 0, 0, r);
      g.quadraticCurveTo(0, 0, -r, 0);
      g.quadraticCurveTo(0, 0, 0, -r);
      g.fill();
    } else {
      g.beginPath();
      g.arc(0, 0, 9, 0, Math.PI * 2);
      g.fill();
    }
  }

  SPRITE_CACHE.set(key, c);
  return c;
}

export const FestiveFireworksSalute: React.FC<{ burstTrigger: number }> = ({
  burstTrigger,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<FireworkParticle[]>([]);
  const confettiRef = useRef<FallingConfettiPiece[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const resize = () => {
      const rawW = window.innerWidth || 1024;
      const rawH = window.innerHeight || 768;
      const scale = rawW > 960 ? 960 / rawW : 1;
      canvas.width = Math.max(320, Math.round(rawW * scale));
      canvas.height = Math.max(480, Math.round(rawH * scale));
    };
    resize();
    window.addEventListener('resize', resize);

    const w = canvas.width;
    const h = canvas.height;

    const confettiShapes: Array<FallingConfettiPiece['shape']> = [
      'ribbon',
      'streamer',
      'ribbon',
      'star',
      'heart',
      'circle',
    ];
    if (confettiRef.current.length === 0) {
      for (let i = 0; i < 48; i++) {
        const shape = confettiShapes[i % confettiShapes.length];
        const initialY =
          i < 34
            ? -20 + Math.random() * (h * 0.65)
            : -Math.random() * h * 0.75;
        confettiRef.current.push({
          x: Math.random() * w,
          y: initialY,
          vy: 2.0 + Math.random() * 2.5,
          vx: (Math.random() - 0.5) * 1.3,
          width: shape === 'streamer' ? 16 + Math.random() * 8 : 10 + Math.random() * 7,
          height: shape === 'streamer' ? 4 + Math.random() * 3 : 6 + Math.random() * 5,
          color: SALUTE_COLORS[i % SALUTE_COLORS.length],
          secondaryColor: SALUTE_COLORS[(i + 3) % SALUTE_COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.085,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.032 + Math.random() * 0.034,
          tumblePhase: Math.random() * Math.PI * 2,
          tumbleSpeed: 0.06 + Math.random() * 0.07,
          shape,
        });
      }
    }

    const spawnBurst = (cx: number, cy: number, count = 32) => {
      if (particlesRef.current.length > 160) return;
      const shapes: Array<FireworkParticle['shape']> = ['foil', 'star', 'heart', 'circle'];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
        const speed = 2.6 + Math.random() * 6.8;
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          color: SALUTE_COLORS[i % SALUTE_COLORS.length],
          alpha: 1,
          size: 4.5 + Math.random() * 4.5,
          decay: 0.0085 + Math.random() * 0.008,
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.14,
          shape: shapes[i % shapes.length],
        });
      }
    };

    const spawnSideCannons = () => {
      if (particlesRef.current.length > 160) return;
      const shapes: Array<FireworkParticle['shape']> = ['foil', 'star', 'heart', 'foil'];
      for (let i = 0; i < 24; i++) {
        const leftAngle = -Math.PI * (0.16 + Math.random() * 0.28);
        const leftSpeed = 7.5 + Math.random() * 8;
        particlesRef.current.push({
          x: 18,
          y: h * 0.72,
          vx: Math.cos(leftAngle) * leftSpeed,
          vy: Math.sin(leftAngle) * leftSpeed,
          color: SALUTE_COLORS[i % SALUTE_COLORS.length],
          alpha: 1,
          size: 5 + Math.random() * 4.5,
          decay: 0.0075 + Math.random() * 0.0065,
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.16,
          shape: shapes[i % shapes.length],
        });

        const rightAngle = -Math.PI * (0.84 - Math.random() * 0.28);
        const rightSpeed = 7.5 + Math.random() * 8;
        particlesRef.current.push({
          x: w - 18,
          y: h * 0.72,
          vx: Math.cos(rightAngle) * rightSpeed,
          vy: Math.sin(rightAngle) * rightSpeed,
          color: SALUTE_COLORS[(i + 4) % SALUTE_COLORS.length],
          alpha: 1,
          size: 5 + Math.random() * 4.5,
          decay: 0.0075 + Math.random() * 0.0065,
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.16,
          shape: shapes[(i + 1) % shapes.length],
        });
      }
    };

    spawnSideCannons();
    spawnBurst(w * 0.24, h * 0.22, 30);
    spawnBurst(w * 0.76, h * 0.2, 30);
    spawnBurst(w * 0.5, h * 0.16, 36);

    const volleyTimers: number[] = [];
    const scheduleFollowup = [420, 980, 1650, 2400];
    scheduleFollowup.forEach((delay, idx) => {
      const tid = window.setTimeout(() => {
        if (idx === 1) {
          spawnSideCannons();
        }
        const rx = w * (0.2 + ((idx * 0.22) % 0.6));
        const ry = h * (0.16 + ((idx * 0.12) % 0.28));
        spawnBurst(rx, ry, 30);
      }, delay);
      volleyTimers.push(tid);
    });

    let rafId = 0;
    let lastFrameTime = performance.now();

    const render = (now: number) => {
      const rawDt = (now - lastFrameTime) / 16.667;
      lastFrameTime = now;
      // Smoothly clamp dt so even if a browser GC pause occurs, confetti glides instead of jumping
      const dt = Math.min(1.5, Math.max(0.5, rawDt));

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const confettiList = confettiRef.current;
      ctx.globalAlpha = 0.94;

      for (let i = 0; i < confettiList.length; i++) {
        const c = confettiList[i];
        c.swayPhase += c.swaySpeed * dt;
        c.tumblePhase += c.tumbleSpeed * dt;
        c.x += (c.vx + Math.sin(c.swayPhase) * 1.2) * dt;
        c.y += c.vy * dt;
        c.rotation += c.rotationSpeed * dt;

        if (c.y > canvas.height + 28) {
          c.y = -20 - Math.random() * 45;
          c.x = Math.random() * canvas.width;
        }
        if (c.x < -28) c.x = canvas.width + 18;
        if (c.x > canvas.width + 28) c.x = -18;

        const flipCos = Math.cos(c.tumblePhase);
        const activeFill = flipCos >= 0 ? c.color : c.secondaryColor;
        const cosR = Math.cos(c.rotation);
        const sinR = Math.sin(c.rotation);
        const flutterY =
          c.shape === 'ribbon' || c.shape === 'streamer'
            ? Math.max(0.28, Math.abs(flipCos))
            : 0.85 + 0.15 * Math.abs(flipCos);
        const scaleBase = c.width / 18;

        ctx.setTransform(
          cosR * scaleBase,
          sinR * scaleBase,
          -sinR * scaleBase * flutterY,
          cosR * scaleBase * flutterY,
          c.x,
          c.y
        );
        const sprite = getParticleSprite(c.shape, activeFill);
        ctx.drawImage(sprite, -16, -16);
      }

      const list = particlesRef.current;
      let writeIdx = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.095 * dt;
        p.vx *= Math.pow(0.986, dt);
        p.rotation += p.rotationSpeed * dt;
        p.alpha -= p.decay * dt;

        if (p.alpha <= 0.02) {
          continue;
        }

        list[writeIdx++] = p;

        ctx.globalAlpha = Math.min(1, Math.max(0, p.alpha));
        const cosR = Math.cos(p.rotation);
        const sinR = Math.sin(p.rotation);
        const flutterY =
          p.shape === 'foil'
            ? Math.max(0.28, Math.abs(Math.cos(p.rotation * 2)))
            : 1;
        const scaleBase = p.size / 8.5;

        ctx.setTransform(
          cosR * scaleBase,
          sinR * scaleBase,
          -sinR * scaleBase * flutterY,
          cosR * scaleBase * flutterY,
          p.x,
          p.y
        );
        const sprite = getParticleSprite(p.shape, p.color);
        ctx.drawImage(sprite, -16, -16);
      }
      list.length = writeIdx;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
      volleyTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [burstTrigger]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="festive-fireworks-canvas"
      data-confetti-active="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-50"
      aria-hidden="true"
    />
  );
};

interface SuspenseRevealModalProps {
  questionnaire: BabyQuestionnaire;
  pairQuestionnaires?: BabyQuestionnaire[];
  trueGender?: BabyGender;
  contrastColorMode?: boolean;
  onGenderLearned?: () => void;
  onClose: () => void;
  onGoToCabinet: () => void;
}

type RevealPhase = 'countdown' | 'flashing' | 'color_hold' | 'ultrasound_video' | 'revealed';

const PURE_COLOR_HOLD_SECONDS = 7;

export const SuspenseRevealModal: React.FC<SuspenseRevealModalProps> = ({
  questionnaire,
  pairQuestionnaires,
  trueGender,
  contrastColorMode = false,
  onGenderLearned,
  onClose,
  onGoToCabinet,
}) => {
  const [phase, setPhase] = useState<RevealPhase>('countdown');
  const [countdownNum, setCountdownNum] = useState<3 | 2 | 1>(3);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [isPointerSplitBluePink, setIsPointerSplitBluePink] = useState(false);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState(PURE_COLOR_HOLD_SECONDS);
  const [oneSecondLoopCount, setOneSecondLoopCount] = useState<0 | 1 | 2 | 3>(0);
  const [parentsActionStage, setParentsActionStage] =
    useState<ParentsOneSecActionStage>('hidden');
  const [parentsSmileAmount, setParentsSmileAmount] = useState(0);
  const [activeColor, setActiveColor] = useState<RevealBgColor>('blue');
  const [isMuted, setIsMuted] = useState(soundEngine.getMuted());
  const [saluteBurstCount, setSaluteBurstCount] = useState(0);
  const [isDownloadingVideo, setIsDownloadingVideo] = useState(false);
  const [pairSlideIdx, setPairSlideIdx] = useState<0 | 1>(0);
  const [isVideoBuffering, setIsVideoBuffering] = useState(false);
  const [needsManualPlayOverlay, setNeedsManualPlayOverlay] = useState(false);
  const [isAutoplayMutedFallback, setIsAutoplayMutedFallback] = useState(false);
  const [showUnmuteOverlay, setShowUnmuteOverlay] = useState(false);
  const [isVideoFadingOut, setIsVideoFadingOut] = useState(false);
  const [hasVideoFirstFrame, setHasVideoFirstFrame] = useState(false);
  const [videoPlaybackError, setVideoPlaybackError] = useState(false);
  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string>(() =>
    getReadyRevealVideoSrc()
  );

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const countdownStageRef = useRef<HTMLDivElement | null>(null);
  const wheelStageRef = useRef<HTMLDivElement | null>(null);
  const wheelSpinGroupRef = useRef<SVGGElement | null>(null);
  const pointerNeedleRef = useRef<HTMLDivElement | null>(null);
  const pointerBladeGroupRef = useRef<SVGGElement | null>(null);
  const initialRingCircleRef = useRef<SVGCircleElement | null>(null);
  const holdMedallionRef = useRef<HTMLDivElement | null>(null);
  const wholePageRef = useRef<HTMLDivElement | null>(null);
  const holdStageRef = useRef<HTMLDivElement | null>(null);
  const holdHeadingRef = useRef<HTMLDivElement | null>(null);
  const holdRingCircleRef = useRef<SVGCircleElement | null>(null);
  const holdRippleRingRef = useRef<HTMLDivElement | null>(null);
  const holdNumeralRef = useRef<HTMLSpanElement | null>(null);
  const holdGlitchOverlayRef = useRef<HTMLDivElement | null>(null);
  const holdFullscreenGlitchRef = useRef<HTMLDivElement | null>(null);
  const glitchBandRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const glitchSliceTopRef = useRef<HTMLSpanElement | null>(null);
  const glitchSliceMidRef = useRef<HTMLSpanElement | null>(null);
  const glitchSliceBotRef = useRef<HTMLSpanElement | null>(null);
  const glitchSymbolGhostRef = useRef<HTMLSpanElement | null>(null);
  const holdMedallionCyanGhostRef = useRef<HTMLDivElement | null>(null);
  const holdMedallionPinkGhostRef = useRef<HTMLDivElement | null>(null);
  const ultrasoundVideoRef = useRef<HTMLVideoElement | null>(null);
  const ultrasoundVideoWrapperRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<RevealPhase>(phase);
  phaseRef.current = phase;
  const isVideoPrimedRef = useRef(false);
  const isVideoUnmutedPrimedRef = useRef(false);
  const primeAttemptIdRef = useRef(0);
  const primeInFlightRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const videoErrorRetryCountRef = useRef(0);
  const playAttemptPendingRef = useRef(false);
  const hasRevealedRef = useRef(false);
  const onGenderLearnedRef = useRef(onGenderLearned);
  onGenderLearnedRef.current = onGenderLearned;

  const lockedRevealGenderForIdRef = useRef<{ id: string; gender: BabyGender } | null>(null);
  if (
    !lockedRevealGenderForIdRef.current ||
    lockedRevealGenderForIdRef.current.id !== questionnaire.id
  ) {
    lockedRevealGenderForIdRef.current = {
      id: questionnaire.id,
      gender: trueGender || questionnaire.gender,
    };
  }
  const effectiveRevealGender: BabyGender = lockedRevealGenderForIdRef.current.gender;
  const hasPairSlides = Boolean(pairQuestionnaires && pairQuestionnaires.length >= 2);
  const activeDisplayedQuestionnaire: BabyQuestionnaire =
    hasPairSlides && pairQuestionnaires
      ? pairQuestionnaires[pairSlideIdx] || questionnaire
      : questionnaire;

  // Detect if the pair of guests had split gender opinions
  const effectiveSplitGenders: [BabyGender, BabyGender] | undefined =
    activeDisplayedQuestionnaire.vignetteSplitGenders ||
    (hasPairSlides &&
    pairQuestionnaires &&
    pairQuestionnaires[0].gender !== pairQuestionnaires[1].gender
      ? [pairQuestionnaires[0].gender, pairQuestionnaires[1].gender]
      : undefined);

  const finalPresentation = getRevealPresentation(
    effectiveRevealGender,
    contrastColorMode
  );

  const clearAllTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
    timersRef.current = [];
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    return lockBodyScroll();
  }, []);

  useEffect(() => {
    soundEngine.stopMusicBox();
    soundEngine.setRevealModalActive(true);
    preloadParentsPuppetTextures();
    clearAllTimers();
    hasRevealedRef.current = false;
    if (typeof window !== 'undefined' && window.location.search.includes('fastReveal=1')) {
      hasRevealedRef.current = true;
      setActiveColor(finalPresentation.finalBackgroundColor);
      setPhase('revealed');
      onGenderLearnedRef.current?.();
      return;
    }
    setPhase('countdown');
    setCountdownNum(3);
    setWheelAngle(0);
    setIsPointerSplitBluePink(false);
    setHoldSecondsLeft(PURE_COLOR_HOLD_SECONDS);
    setOneSecondLoopCount(0);
    setParentsActionStage('hidden');
    setParentsSmileAmount(0);
    setActiveColor('blue');

    if (wheelSpinGroupRef.current) {
      wheelSpinGroupRef.current.style.transform = 'rotate(0deg)';
    }
    if (pointerNeedleRef.current) {
      pointerNeedleRef.current.style.transform = 'translateX(-50%) rotate(0deg)';
    }
    if (pointerBladeGroupRef.current) {
      pointerBladeGroupRef.current.style.transform = 'skewX(0deg)';
    }

    const targetFinalColor = getOppositeRevealColor(effectiveRevealGender, contrastColorMode);
    const targetAngleDeg = computeRouletteTargetAngle(targetFinalColor, 16);
    const rouletteDurationMs = ROULETTE_DURATION_MS; // ~19.1s spin with slow Girl-sector crawl & 4.1s razor's-edge peg tease

    const startHoldCountdown = (initialElapsedOffsetMs = 0) => {
      setPhase('color_hold');
      let lastHoldSec = initialElapsedOffsetMs >= 5000 ? 2 : PURE_COLOR_HOLD_SECONDS; // 7
      setHoldSecondsLeft(lastHoldSec);
      setOneSecondLoopCount(0);
      setParentsActionStage('hidden');
      setParentsSmileAmount(0);
      const initialHoldColor: RevealBgColor = getHoldCountdownColor(lastHoldSec);
      setActiveColor(initialHoldColor);
      soundEngine.playPureColorHoldPulse(lastHoldSec);

      let logicalElapsed = initialElapsedOffsetMs;
      let lastHoldNow = performance.now();
      const t = HOLD_COUNTDOWN_TIMING;
      const circumference = 2 * Math.PI * 88;
      let lastOneLoopIdx = 0;
      let lastGlitchColor: RevealBgColor = initialHoldColor;
      let currentActionStage: ParentsOneSecActionStage = 'hidden';

      const resetAllGlitchEffects = () => {
        if (wholePageRef.current) {
          wholePageRef.current.style.transform = '';
          wholePageRef.current.style.filter = '';
        }
        if (holdStageRef.current) {
          holdStageRef.current.style.transform = '';
          holdStageRef.current.style.filter = '';
          holdStageRef.current.style.opacity = '';
        }
        if (holdHeadingRef.current) {
          holdHeadingRef.current.style.transform = '';
          holdHeadingRef.current.style.textShadow = '';
        }
        if (holdRingCircleRef.current) {
          holdRingCircleRef.current.style.stroke = '';
          holdRingCircleRef.current.style.filter = '';
        }
        if (holdMedallionRef.current) {
          holdMedallionRef.current.style.filter = '';
        }
        if (holdNumeralRef.current) {
          holdNumeralRef.current.style.transform = 'scale(1)';
          holdNumeralRef.current.style.opacity = '1';
          holdNumeralRef.current.style.textShadow = '';
          holdNumeralRef.current.style.filter = '';
        }
        if (holdGlitchOverlayRef.current) {
          holdGlitchOverlayRef.current.style.opacity = '0';
          holdGlitchOverlayRef.current.style.transform = 'translate3d(0, 0, 0)';
        }
        if (holdFullscreenGlitchRef.current) {
          holdFullscreenGlitchRef.current.style.opacity = '0';
          holdFullscreenGlitchRef.current.style.backgroundImage = '';
        }
        glitchBandRefs.current.forEach((el) => {
          if (el) el.style.opacity = '0';
        });
        if (holdMedallionCyanGhostRef.current) {
          holdMedallionCyanGhostRef.current.style.opacity = '0';
        }
        if (holdMedallionPinkGhostRef.current) {
          holdMedallionPinkGhostRef.current.style.opacity = '0';
        }
      };

      const stepHold = (now: number) => {
        const rawDt = Math.max(0, now - lastHoldNow);
        const dtMs = rawDt > 1500 ? 16 : rawDt;
        lastHoldNow = now;
        logicalElapsed += dtMs;
        const elapsed = logicalElapsed;
        const stage = resolveHoldCountdownStage(elapsed);

        if (stage.kind === 'pre_one') {
          // Normal countdown for seconds 7 -> 6 -> 5 -> 4 -> 3 -> 2
          if (holdRingCircleRef.current) {
            holdRingCircleRef.current.style.strokeDashoffset = `${(circumference * stage.ringFraction).toFixed(2)}`;
            holdRingCircleRef.current.style.strokeLinecap = 'round';
          }
          if (holdMedallionRef.current) {
            const baseScale = 0.72 + (elapsed / t.preOneDurationMs) * (1.06 - 0.72);
            const subSecondPhase = (elapsed % 1000) / 1000;
            const beatBoost = Math.sin(subSecondPhase * Math.PI) * 0.024;
            holdMedallionRef.current.style.transform = `scale(${(baseScale + beatBoost).toFixed(3)})`;
          }
          if (holdRippleRingRef.current) {
            holdRippleRingRef.current.style.opacity = '0';
          }
          resetAllGlitchEffects();

          if (stage.holdSecondsLeft !== lastHoldSec) {
            lastHoldSec = stage.holdSecondsLeft;
            setHoldSecondsLeft(stage.holdSecondsLeft);
            const nextColor: RevealBgColor = getHoldCountdownColor(stage.holdSecondsLeft);
            lastGlitchColor = nextColor;
            setActiveColor(nextColor);
            soundEngine.playPureColorHoldPulse(stage.holdSecondsLeft);
          }

          rafRef.current = window.requestAnimationFrame(stepHold);
          return;
        }

        if (stage.kind === 'clean_one') {
          // "1" strikes cleanly and counts right up toward "0" before time catches it
          if (lastHoldSec !== 1) {
            lastHoldSec = 1;
            setHoldSecondsLeft(1);
            setOneSecondLoopCount(0);
            lastGlitchColor = getHoldCountdownColor(1);
            setActiveColor(lastGlitchColor);
            soundEngine.playPureColorHoldPulse(1);
          }

          if (holdRingCircleRef.current) {
            holdRingCircleRef.current.style.strokeDashoffset = `${(circumference * stage.ringFraction).toFixed(2)}`;
            holdRingCircleRef.current.style.strokeLinecap = 'round';
          }
          if (holdMedallionRef.current) {
            const cleanScale =
              1.06 +
              stage.cleanProgress * 0.04 +
              Math.sin(stage.cleanProgress * Math.PI) * 0.022;
            holdMedallionRef.current.style.transform = `scale(${cleanScale.toFixed(3)})`;
          }
          if (holdRippleRingRef.current) {
            holdRippleRingRef.current.style.opacity = '0';
          }
          resetAllGlitchEffects();

          rafRef.current = window.requestAnimationFrame(stepHold);
          return;
        }

        if (stage.kind === 'hit_zero') {
          // "0" actually strikes cleanly right after "1" finishes its second before the glitch catches it!
          if (lastHoldSec !== 0) {
            lastHoldSec = 0;
            setHoldSecondsLeft(0);
            setOneSecondLoopCount(0);
            lastGlitchColor = getHoldCountdownColor(0);
            setActiveColor(lastGlitchColor);
            soundEngine.playPureColorHoldPulse(0);
          }

          if (holdRingCircleRef.current) {
            holdRingCircleRef.current.style.strokeDashoffset = `${(circumference * stage.ringFraction).toFixed(2)}`;
            holdRingCircleRef.current.style.strokeLinecap = 'butt';
          }
          if (holdMedallionRef.current) {
            const zeroScale = 1.1 + Math.sin(stage.zeroProgress * Math.PI) * 0.055;
            holdMedallionRef.current.style.transform = `scale(${zeroScale.toFixed(3)})`;
          }
          if (holdRippleRingRef.current) {
            holdRippleRingRef.current.style.opacity = '0';
          }
          resetAllGlitchEffects();

          rafRef.current = window.requestAnimationFrame(stepHold);
          return;
        }

        if (stage.kind === 'glitch_one') {
          // Triggered right AFTER "0" strikes: 4x page-freeze & 0 -> 1 rewind glitch
          const gf = computeOneSecondGlitchFrame(stage.oneElapsedMs, now, t.oneLoopDurationMs);
          const targetSec = gf.displayDigit === '0' ? 0 : 1;
          if (lastHoldSec !== targetSec) {
            lastHoldSec = targetSec;
            setHoldSecondsLeft(targetSec);
          }

          if (gf.loopIdx !== lastOneLoopIdx) {
            lastOneLoopIdx = gf.loopIdx;
            setOneSecondLoopCount(gf.loopIdx);
            soundEngine.playOneSecondGlitchLoop(gf.loopIdx);
          }

          if (gf.flickerColor !== lastGlitchColor) {
            lastGlitchColor = gf.flickerColor;
            setActiveColor(gf.flickerColor);
          }

          if (wholePageRef.current) {
            wholePageRef.current.style.transform = `translate3d(${(gf.stageShiftX * 0.55).toFixed(2)}px, ${(gf.stageShiftY * 0.55).toFixed(2)}px, 0) skewX(${(gf.stageSkewDeg * 0.55).toFixed(2)}deg)`;
            wholePageRef.current.style.filter = gf.isInvertFlash
              ? 'contrast(1.22) brightness(1.06) saturate(1.16)'
              : gf.isFreezeHold
                ? 'contrast(1.08) saturate(1.06)'
                : '';
          }

          if (holdStageRef.current) {
            holdStageRef.current.style.transform = `translate3d(${(gf.stageShiftX * 0.45).toFixed(2)}px, ${(gf.stageShiftY * 0.45).toFixed(2)}px, 0) skewX(${(gf.stageSkewDeg * 0.45).toFixed(2)}deg)`;
            holdStageRef.current.style.filter = '';
          }

          if (holdHeadingRef.current) {
            holdHeadingRef.current.style.transform = gf.isHeavySpike
              ? `translate3d(${(gf.numeralShiftX * 0.42).toFixed(2)}px, ${(gf.stageShiftY * 0.35).toFixed(2)}px, 0) skewX(${(gf.stageSkewDeg * 1.25).toFixed(2)}deg)`
              : '';
            holdHeadingRef.current.style.textShadow = gf.isHeavySpike
              ? `${(-gf.chromaOffsetPx * 0.55).toFixed(1)}px 0 0 rgba(59,151,227,0.88), ${(gf.chromaOffsetPx * 0.55).toFixed(1)}px 0 0 rgba(236,64,122,0.9)`
              : '';
          }

          if (holdRingCircleRef.current) {
            const baseLoopRingFraction = 0.24 + (1 - gf.sweepWave) * 0.76;
            const settleBlend =
              gf.loopIdx === 3 && gf.loopProgress > 0.76
                ? 0.5 - 0.5 * Math.cos(Math.min(1, (gf.loopProgress - 0.76) / 0.24) * Math.PI)
                : 0;
            const loopRingFraction =
              baseLoopRingFraction * (1 - settleBlend) + 1.0 * settleBlend;
            holdRingCircleRef.current.style.strokeDashoffset = `${(circumference * loopRingFraction).toFixed(2)}`;
            holdRingCircleRef.current.style.strokeLinecap = loopRingFraction >= 0.995 ? 'butt' : 'round';
            holdRingCircleRef.current.style.stroke = gf.ringColor;
            holdRingCircleRef.current.style.filter = gf.isHeavySpike && settleBlend < 0.7
              ? `drop-shadow(0 0 11px ${gf.ringColor})`
              : `drop-shadow(0 0 5px ${gf.ringColor})`;
          }

          if (holdMedallionRef.current) {
            holdMedallionRef.current.style.transform = `translate3d(${gf.medallionShiftX}px, ${gf.medallionShiftY}px, 0) scale(${gf.medallionScale}) skewX(${gf.medallionSkewDeg}deg) rotate(${gf.medallionRotateDeg}deg)`;
            holdMedallionRef.current.style.filter = gf.isInvertFlash
              ? 'contrast(1.16) brightness(1.10) drop-shadow(0 0 18px rgba(255,255,255,0.92))'
              : gf.isHeavySpike
                ? 'drop-shadow(0 0 12px rgba(255,255,255,0.78))'
                : '';
          }

          const showGhostDouble = gf.isHeavySpike && gf.isFreezeHold;

          if (holdNumeralRef.current) {
            holdNumeralRef.current.style.transform = `translate3d(${gf.numeralShiftX}px, ${gf.numeralShiftY}px, 0) scale(${gf.numeralScale}) skewX(${gf.numeralSkewDeg}deg)`;
            holdNumeralRef.current.style.opacity = showGhostDouble
              ? '0.72'
              : gf.isHeavySpike
                ? '0.88'
                : '1';
            const shadowAlpha = gf.isHeavySpike ? 0.92 : 0.45;
            holdNumeralRef.current.style.textShadow = `${-gf.chromaOffsetPx}px -0.5px 0 rgba(59,151,227,${shadowAlpha}), ${gf.chromaOffsetPx}px 0.5px 0 rgba(236,64,122,${shadowAlpha}), 0 0 20px rgba(255,255,255,0.95)`;
            holdNumeralRef.current.style.filter = gf.isInvertFlash
              ? 'brightness(1.16) drop-shadow(0 0 18px rgba(255,255,255,0.95))'
              : '';
          }

          if (holdGlitchOverlayRef.current) {
            holdGlitchOverlayRef.current.style.opacity = `${showGhostDouble ? 1 : gf.overlayOpacity}`;
            holdGlitchOverlayRef.current.style.transform = `translate3d(${-gf.numeralShiftX * 0.56}px, ${gf.numeralShiftY * 0.44}px, 0)`;
          }
          if (glitchSliceTopRef.current) {
            glitchSliceTopRef.current.style.opacity = showGhostDouble ? '0.88' : '1';
            glitchSliceTopRef.current.style.transform = `translate3d(${gf.sliceTopShiftX}px, -1px, 0)`;
          }
          if (glitchSliceMidRef.current) {
            glitchSliceMidRef.current.style.opacity = showGhostDouble ? '0.88' : '1';
            glitchSliceMidRef.current.style.transform = `translate3d(${gf.sliceMidShiftX}px, 0px, 0)`;
          }
          if (glitchSliceBotRef.current) {
            glitchSliceBotRef.current.style.opacity = showGhostDouble ? '0.88' : '1';
            glitchSliceBotRef.current.style.transform = `translate3d(${gf.sliceBotShiftX}px, 1px, 0)`;
          }
          if (glitchSymbolGhostRef.current) {
            glitchSymbolGhostRef.current.textContent = gf.corruptedGlyph;
            glitchSymbolGhostRef.current.style.opacity = showGhostDouble ? '0.68' : '0';
            glitchSymbolGhostRef.current.style.transform = showGhostDouble
              ? `translate3d(${(gf.numeralShiftX * 0.65).toFixed(1)}px, ${(gf.numeralShiftY * 0.5).toFixed(1)}px, 0) scale(1.08) skewX(${(gf.numeralSkewDeg * 0.9).toFixed(1)}deg)`
              : 'scale(1)';
          }

          if (holdMedallionCyanGhostRef.current) {
            holdMedallionCyanGhostRef.current.style.opacity = gf.isHeavySpike ? '0.94' : '0.16';
            holdMedallionCyanGhostRef.current.style.transform = `translate3d(${(-gf.chromaOffsetPx * 1.15).toFixed(2)}px, ${(-gf.numeralShiftY * 0.48).toFixed(2)}px, 0) scale(${(gf.medallionScale * 1.038).toFixed(3)})`;
          }
          if (holdMedallionPinkGhostRef.current) {
            holdMedallionPinkGhostRef.current.style.opacity = gf.isHeavySpike ? '0.94' : '0.16';
            holdMedallionPinkGhostRef.current.style.transform = `translate3d(${(gf.chromaOffsetPx * 1.15).toFixed(2)}px, ${(gf.numeralShiftY * 0.48).toFixed(2)}px, 0) scale(${(gf.medallionScale * 0.968).toFixed(3)})`;
          }

          if (holdFullscreenGlitchRef.current) {
            holdFullscreenGlitchRef.current.style.opacity = `${gf.fullscreenOpacity}`;
            holdFullscreenGlitchRef.current.style.backgroundImage = gf.isFreezeHold
              ? 'repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 2px, transparent 2px, transparent 5px)'
              : '';
          }
          gf.scanBands.forEach((band, idx) => {
            const el = glitchBandRefs.current[idx];
            if (!el) return;
            el.style.top = `${band.topPct}%`;
            el.style.height = `${band.heightPx}px`;
            el.style.transform = `translate3d(${band.offsetX}px, 0, 0)`;
            el.style.background = `linear-gradient(90deg, transparent 0%, ${band.color} 6%, ${band.color} 94%, transparent 100%)`;
            el.style.boxShadow = '0 1px 0 rgba(255,255,255,0.82), 0 -1px 0 rgba(59,151,227,0.45)';
            el.style.opacity = `${band.opacity}`;
          });

          if (holdRippleRingRef.current) {
            const rippleScale = 1.0 + gf.loopProgress * 0.42;
            const rippleAlpha =
              gf.loopProgress < 0.18
                ? (gf.loopProgress / 0.18) * 0.62
                : Math.pow(1 - (gf.loopProgress - 0.18) / 0.82, 1.5) * 0.62;
            holdRippleRingRef.current.style.transform = `scale(${rippleScale.toFixed(3)})`;
            holdRippleRingRef.current.style.opacity = `${rippleAlpha.toFixed(3)}`;
          }

          rafRef.current = window.requestAnimationFrame(stepHold);
          return;
        }

        // After the 3rd loop: Dad & Mom peek out, smile, snap fingers -> "1" unlocks and becomes "0" before ultrasound video
        resetAllGlitchEffects();
        if (lastOneLoopIdx !== 0) {
          lastOneLoopIdx = 0;
          setOneSecondLoopCount(0);
        }
        // Keep the white progress runner completely stopped at 100% finished once the glitch loops settle
        if (holdRingCircleRef.current) {
          holdRingCircleRef.current.style.strokeDashoffset = `${circumference.toFixed(2)}`;
          holdRingCircleRef.current.style.strokeLinecap = 'butt';
        }
        if (holdRippleRingRef.current) {
          holdRippleRingRef.current.style.opacity = '0';
        }
        if (holdHeadingRef.current && stage.kind !== 'video') {
          const floatElapsed =
            stage.kind === 'snapped'
              ? t.snappedStartMs - t.peekStartMs
              : elapsed - t.peekStartMs;
          const floatY = Math.round(computeParentsHeadingFloatY(floatElapsed));
          holdHeadingRef.current.style.transform = `translate3d(0, ${floatY}px, 0)`;
        }

        if (stage.kind === 'pre_peek_pause') {
          if (lastHoldSec !== 1) {
            lastHoldSec = 1;
            setHoldSecondsLeft(1);
          }
          const holdOneColor = getHoldCountdownColor(1);
          if (lastGlitchColor !== holdOneColor) {
            lastGlitchColor = holdOneColor;
            setActiveColor(holdOneColor);
          }
          if (holdMedallionRef.current) {
            holdMedallionRef.current.style.transform = 'scale(1)';
          }
        } else if (stage.kind === 'peeking') {
          if (lastHoldSec !== 1) {
            lastHoldSec = 1;
            setHoldSecondsLeft(1);
          }
          if (currentActionStage !== 'peeking') {
            currentActionStage = 'peeking';
            setParentsActionStage('peeking');
            const holdOneColor = getHoldCountdownColor(1);
            lastGlitchColor = holdOneColor;
            setActiveColor(holdOneColor);
            soundEngine.playParentsPeekPop();
          }
          const peekTransitionP = Math.min(1, (elapsed - t.peekStartMs) / 1080);
          const easedPeekP = 0.5 - 0.5 * Math.cos(peekTransitionP * Math.PI);
          const medallionScale = 1.0 - easedPeekP * (1.0 - 0.95);
          if (holdMedallionRef.current) {
            holdMedallionRef.current.style.transform = `scale(${medallionScale.toFixed(3)})`;
          }
        } else if (stage.kind === 'smiling') {
          if (currentActionStage !== 'smiling') {
            currentActionStage = 'smiling';
            setParentsActionStage('smiling');
            setParentsSmileAmount(1);
            soundEngine.playParentsWarmSmileChime();
          }
          if (holdMedallionRef.current) {
            holdMedallionRef.current.style.transform = 'scale(0.95)';
          }
        } else if (stage.kind === 'snapping_ready') {
          if (currentActionStage !== 'snapping_ready') {
            currentActionStage = 'snapping_ready';
            setParentsActionStage('snapping_ready');
            setParentsSmileAmount(1);
            soundEngine.playParentsSnapReadyLift();
          }
          const readyP = Math.min(1, (elapsed - t.snapReadyStartMs) / 620);
          const readyDip = Math.sin(readyP * Math.PI) * 0.016;
          if (holdMedallionRef.current) {
            holdMedallionRef.current.style.transform = `scale(${(0.95 - readyDip).toFixed(3)})`;
          }
        } else if (stage.kind === 'snapped') {
          if (currentActionStage !== 'snapped') {
            currentActionStage = 'snapped';
            setParentsActionStage('snapped');
            setParentsSmileAmount(1);
            window.requestAnimationFrame(() => {
              if (phaseRef.current === 'color_hold') {
                soundEngine.playSynchronizedFingerSnap();
              }
            });
          }
          if (stage.holdSecondsLeft === 0 && lastHoldSec !== 0) {
            lastHoldSec = 0;
            setHoldSecondsLeft(0);
            const zeroColor = getHoldCountdownColor(0);
            lastGlitchColor = zeroColor;
            setActiveColor(zeroColor);
          }
          const snapElapsed = elapsed - t.snappedStartMs;
          const snapBounceProgress = Math.min(1, snapElapsed / 420);
          const snapPulse = Math.sin(snapBounceProgress * Math.PI) * 0.082;
          if (holdMedallionRef.current) {
            holdMedallionRef.current.style.transform = `scale(${(0.95 + snapPulse).toFixed(3)})`;
          }
          if (holdNumeralRef.current) {
            holdNumeralRef.current.style.transform = `scale(${(1 + snapPulse * 1.12).toFixed(3)})`;
          }
          if (holdRippleRingRef.current) {
            const snapWaveP = Math.min(1, snapElapsed / 720);
            const rippleScale = 1.0 + snapWaveP * 0.52;
            const rippleAlpha = Math.pow(1 - snapWaveP, 1.5) * 0.68;
            holdRippleRingRef.current.style.transform = `scale(${rippleScale.toFixed(3)})`;
            holdRippleRingRef.current.style.opacity = `${rippleAlpha.toFixed(3)}`;
          }
          const snapTransition = computeSnapToVideoTransitionState(
            snapElapsed,
            t.videoTransitionMs - t.snappedStartMs
          );
          if (holdStageRef.current) {
            holdStageRef.current.style.opacity = `${snapTransition.stageOpacity.toFixed(3)}`;
            holdStageRef.current.style.transform = `translate3d(0, ${snapTransition.stageTranslateYPx.toFixed(2)}px, 0) scale3d(${snapTransition.stageScale.toFixed(4)}, ${snapTransition.stageScale.toFixed(4)}, 1)`;
          }
        } else {
          if (holdStageRef.current) {
            holdStageRef.current.style.opacity = '0';
          }
          // Finger snap & "0" moment complete -> directly cross-dissolve into the uploaded ultrasound video!
          setPhase('ultrasound_video');
          return;
        }

        rafRef.current = window.requestAnimationFrame(stepHold);
      };

      rafRef.current = window.requestAnimationFrame(stepHold);
    };

    if (typeof window !== 'undefined' && window.location.search.includes('testHold1=1')) {
      startHoldCountdown(5400);
      return () => {
        clearAllTimers();
        soundEngine.stopAll();
        soundEngine.setRevealModalActive(false);
      };
    }

    const startWheelSpin = (initialSpinElapsedMs = 0) => {
      setPhase('flashing');
      soundEngine.startRouletteSpin();

      let logicalElapsed = initialSpinElapsedMs;
      let lastFrameNow = performance.now();
      const initProgress = Math.min(1, initialSpinElapsedMs / rouletteDurationMs);
      const initAngle = computeRouletteProgressAngle(initProgress, 0, targetAngleDeg);
      let lastPegCrossIndex = Math.floor((initAngle + 22.5) / 45);
      const initStage = computeRouletteStageState(initProgress, initAngle, targetFinalColor);
      let lastSectorColor: RevealBgColor = initStage.liveSectorColor;
      let lastColorSyncAt = performance.now();
      let didPlayFinalPegHit = initProgress >= ROULETTE_FINAL_PEG_HIT_PROGRESS;
      let didPlaySuspenseSwell = initProgress >= ROULETTE_SUSPENSE_SWELL_PROGRESS;
      let didLockSplitPointer = initStage.isSplitLocked;
      setActiveColor(lastSectorColor);
      setIsPointerSplitBluePink(didLockSplitPointer);

      const stepPhysics = (now: number) => {
        const dt = Math.min(85, Math.max(0, now - lastFrameNow));
        lastFrameNow = now;
        logicalElapsed += dt;

        const progress = Math.min(1, logicalElapsed / rouletteDurationMs);
        const currentAngle = computeRouletteProgressAngle(progress, 0, targetAngleDeg);
        const pointerDeflection = computeRoulettePointerDeflection(currentAngle, progress);
        const pointerFlexSkew = computeRoulettePointerFlexSkew(currentAngle, progress);
        const stageState = computeRouletteStageState(progress, currentAngle, targetFinalColor);

        // Direct GPU transform updates without triggering React re-renders on every frame
        if (wheelSpinGroupRef.current) {
          wheelSpinGroupRef.current.style.transform = `rotate(${currentAngle.toFixed(3)}deg)`;
        }
        if (pointerNeedleRef.current) {
          pointerNeedleRef.current.style.transform = `translateX(-50%) rotate(${pointerDeflection.toFixed(2)}deg)`;
          if (stageState.glowIntensity > 0.02) {
            const glowRgba =
              stageState.teasedPegColor === 'pink'
                ? `rgba(229, 115, 153, ${(0.55 * stageState.glowIntensity).toFixed(3)})`
                : `rgba(85, 168, 226, ${(0.55 * stageState.glowIntensity).toFixed(3)})`;
            pointerNeedleRef.current.style.filter = `drop-shadow(0 4px ${(10 * stageState.glowIntensity + 2).toFixed(1)}px ${glowRgba})`;
          } else {
            pointerNeedleRef.current.style.filter = '';
          }
        }
        if (pointerBladeGroupRef.current) {
          pointerBladeGroupRef.current.style.transform = `skewX(${pointerFlexSkew.toFixed(2)}deg)`;
        }

        // Pegs sit strictly at sector boundaries: 22.5° + k * 45°.
        const currentPegCrossIndex = Math.floor((currentAngle + 22.5) / 45);
        const liveSectorColor = stageState.liveSectorColor;

        if (progress >= ROULETTE_FINAL_PEG_HIT_PROGRESS && !didPlayFinalPegHit) {
          didPlayFinalPegHit = true;
          soundEngine.playRouletteFinalPegBounce(stageState.teasedPegColor);
        } else if (
          progress < ROULETTE_FINAL_PEG_HIT_PROGRESS - 0.006 &&
          currentAngle < targetAngleDeg - 3.5 &&
          currentPegCrossIndex > lastPegCrossIndex
        ) {
          lastPegCrossIndex = currentPegCrossIndex;
          soundEngine.playRoulettePegClick(progress, liveSectorColor);
        }

        if (progress >= ROULETTE_SUSPENSE_SWELL_PROGRESS && !didPlaySuspenseSwell) {
          didPlaySuspenseSwell = true;
          soundEngine.playRouletteSuspenseSwell(stageState.teasedPegColor);
        }

        // Right as the needle starts springing upright back onto the peg, smoothly blush blue-pink & shift backdrop
        if (stageState.isSplitLocked && !didLockSplitPointer) {
          didLockSplitPointer = true;
          setIsPointerSplitBluePink(true);
          lastSectorColor = targetFinalColor;
          setActiveColor(targetFinalColor);
          soundEngine.playRouletteFinalLockTone(targetFinalColor);
        } else if (
          !stageState.isSplitLocked &&
          liveSectorColor !== lastSectorColor &&
          (progress >= 0.45 || now - lastColorSyncAt >= 240)
        ) {
          lastSectorColor = liveSectorColor;
          lastColorSyncAt = now;
          setActiveColor(liveSectorColor);
        }

        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(stepPhysics);
        } else {
          if (wheelSpinGroupRef.current) {
            wheelSpinGroupRef.current.style.transform = `rotate(${targetAngleDeg}deg)`;
          }
          if (pointerNeedleRef.current) {
            pointerNeedleRef.current.style.transform = 'translateX(-50%) rotate(0deg)';
            pointerNeedleRef.current.style.filter = '';
          }
          if (pointerBladeGroupRef.current) {
            pointerBladeGroupRef.current.style.transform = 'skewX(0deg)';
          }
          setWheelAngle(targetAngleDeg);
          if (!didLockSplitPointer) {
            didLockSplitPointer = true;
            setIsPointerSplitBluePink(true);
            soundEngine.playRouletteFinalLockTone(targetFinalColor);
          }
          setActiveColor(targetFinalColor);
          soundEngine.stopRouletteSpin();

          // Hold calmly for 1.75 seconds (-0.25s) on the stopped blue-pink divider before Stage 3 enters
          const tWheelFade = window.setTimeout(() => {
            if (wheelStageRef.current) {
              wheelStageRef.current.style.transition =
                'opacity 360ms cubic-bezier(0.32, 0, 0.2, 1), transform 360ms cubic-bezier(0.32, 0, 0.2, 1)';
              wheelStageRef.current.style.opacity = '0';
              wheelStageRef.current.style.transform = 'translate3d(0, -8px, 0) scale(0.975)';
            }
          }, ROULETTE_POST_STOP_HOLD_MS - ROULETTE_POST_STOP_FADE_LEAD_MS);
          const tHoldTransition = window.setTimeout(() => {
            startHoldCountdown();
          }, ROULETTE_POST_STOP_HOLD_MS);
          timersRef.current.push(tWheelFade, tHoldTransition);
        }
      };

      rafRef.current = window.requestAnimationFrame(stepPhysics);
    };

    if (typeof window !== 'undefined' && window.location.search.includes('testWheelEnd=1')) {
      startWheelSpin(10800);
      return () => {
        clearAllTimers();
        soundEngine.stopAll();
        soundEngine.setRevealModalActive(false);
      };
    }

    const startInitialCountdown = () => {
      setPhase('countdown');
      let currentDigit: 3 | 2 | 1 = 3;
      setCountdownNum(3);
      setActiveColor('blue');
      soundEngine.playCountdownBeat(3);

      const COUNTDOWN_TOTAL_MS = 3000;
      const circumference = 2 * Math.PI * 98;
      if (initialRingCircleRef.current) {
        initialRingCircleRef.current.style.strokeDashoffset = '0';
      }

      let logicalElapsed = 0;
      let lastNow = performance.now();

      const stepInitialCountdown = (now: number) => {
        const dt = Math.min(85, Math.max(0, now - lastNow));
        lastNow = now;
        logicalElapsed += dt;

        const progress = Math.min(1, logicalElapsed / COUNTDOWN_TOTAL_MS);
        if (initialRingCircleRef.current) {
          initialRingCircleRef.current.style.strokeDashoffset = (
            circumference * progress
          ).toFixed(2);
        }

        const nextDigit: 3 | 2 | 1 =
          logicalElapsed < 1000 ? 3 : logicalElapsed < 2000 ? 2 : 1;
        if (nextDigit !== currentDigit) {
          currentDigit = nextDigit;
          setCountdownNum(nextDigit);
          setActiveColor(nextDigit === 2 ? 'pink' : 'blue');
          soundEngine.playCountdownBeat(nextDigit);
        }

        if (logicalElapsed < COUNTDOWN_TOTAL_MS) {
          rafRef.current = window.requestAnimationFrame(stepInitialCountdown);
        } else {
          startWheelSpin(0);
        }
      };

      rafRef.current = window.requestAnimationFrame(stepInitialCountdown);
    };

    startInitialCountdown();

    return () => {
      clearAllTimers();
      soundEngine.stopAll();
      soundEngine.setRevealModalActive(false);
    };
    // Only restart if a different questionnaire is opened; async config polls must not restart an in-progress reveal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionnaire.id]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    soundEngine.setMuted(nextMuted);
  };

  const handleFireExtraSalute = () => {
    setSaluteBurstCount((c) => c + 1);
    soundEngine.playFestiveSalute();
    soundEngine.playApplauseAndCheer();
  };

  const handleDownloadVideo = async () => {
    if (isDownloadingVideo) return;
    setIsDownloadingVideo(true);
    try {
      if (
        shouldRenderReadyMadeFullVignette(
          activeDisplayedQuestionnaire.wishCorner,
          activeDisplayedQuestionnaire.guestPhotoDataUrl,
          activeDisplayedQuestionnaire.voiceWishDataUrl
        ) &&
        (activeDisplayedQuestionnaire.voiceWishDataUrl || activeDisplayedQuestionnaire.id)
      ) {
        await downloadSingleVideoFile(
          activeDisplayedQuestionnaire.voiceWishDataUrl || '',
          `${
            activeDisplayedQuestionnaire.vignetteParentName ||
            activeDisplayedQuestionnaire.parentName ||
            'vignette'
          }_vignette`,
          activeDisplayedQuestionnaire.id
        );
      } else {
        await downloadVignetteCompositeVideo({
          questionnaireId: activeDisplayedQuestionnaire.id,
          photoDataUrl: activeDisplayedQuestionnaire.guestPhotoDataUrl,
          livePhotoDataUrl: activeDisplayedQuestionnaire.voiceWishDataUrl,
          parentName:
            activeDisplayedQuestionnaire.vignetteParentName ||
            activeDisplayedQuestionnaire.parentName,
          relation:
            activeDisplayedQuestionnaire.vignetteRelation ||
            activeDisplayedQuestionnaire.relation,
          babyName: activeDisplayedQuestionnaire.babyName,
          gender: isSplitGenderVignette(effectiveSplitGenders)
            ? effectiveSplitGenders[0]
            : effectiveRevealGender,
          splitGenders: effectiveSplitGenders,
          familyWish: activeDisplayedQuestionnaire.familyWish,
          wishCorner: activeDisplayedQuestionnaire.wishCorner || 'bottom-right',
          createdAtIso: activeDisplayedQuestionnaire.createdAtIso,
        });
      }
    } catch (err) {
      console.error('Reveal vignette video download failed:', err);
    } finally {
      setIsDownloadingVideo(false);
    }
  };

  const finalBgColorRef = useRef<RevealBgColor>(finalPresentation.finalBackgroundColor);
  finalBgColorRef.current = finalPresentation.finalBackgroundColor;

  const completeUltrasoundVideoAndReveal = React.useCallback(() => {
    if (hasRevealedRef.current) return;
    hasRevealedRef.current = true;
    const vid = ultrasoundVideoRef.current;
    if (vid && !vid.paused) {
      vid.pause();
    }
    setPhase('revealed');
    setActiveColor(finalBgColorRef.current);
    setSaluteBurstCount((c) => c + 1);
    soundEngine.playRevealFanfare();
    onGenderLearnedRef.current?.();
  }, []);

  // Silently prime/unlock the persistent <video> element during the opening click / user taps
  // WITH unmuted audio permission (`vid.muted = false`) so audio plays automatically right when the video starts.
  const primeUltrasoundVideoElement = React.useCallback((fromUserGesture = false) => {
    const vid = ultrasoundVideoRef.current;
    if (
      !vid ||
      phaseRef.current === 'ultrasound_video' ||
      phaseRef.current === 'revealed'
    ) {
      return;
    }
    if (
      primeInFlightRef.current ||
      isVideoUnmutedPrimedRef.current ||
      (isVideoPrimedRef.current && !fromUserGesture)
    ) {
      return;
    }

    primeInFlightRef.current = true;
    const attemptId = ++primeAttemptIdRef.current;
    isVideoPrimedRef.current = true;
    vid.setAttribute('playsinline', '');
    vid.setAttribute('webkit-playsinline', 'true');

    const wantUnmuted = !isMutedRef.current;
    vid.muted = !wantUnmuted;
    vid.volume = wantUnmuted ? 0.001 : 1;

    const finishSilentReset = () => {
      if (attemptId !== primeAttemptIdRef.current) {
        primeInFlightRef.current = false;
        return;
      }
      if (phaseRef.current !== 'ultrasound_video') {
        vid.pause();
        try {
          vid.currentTime = 0;
        } catch {
          // ignore if not seekable yet
        }
        vid.volume = 1;
      } else {
        vid.volume = 1;
        vid.muted = isMutedRef.current;
      }
      primeInFlightRef.current = false;
    };

    const playPromise = vid.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (attemptId !== primeAttemptIdRef.current) {
            primeInFlightRef.current = false;
            return;
          }
          if (wantUnmuted && !vid.muted) {
            isVideoUnmutedPrimedRef.current = true;
          }
          finishSilentReset();
        })
        .catch(() => {
          if (attemptId !== primeAttemptIdRef.current) {
            primeInFlightRef.current = false;
            return;
          }
          if (wantUnmuted) {
            // Fallback to muted prime so video frame decode is ready; next user gesture upgrades unmuted unlock
            vid.muted = true;
            vid.volume = 1;
            const mutedRetry = vid.play();
            if (mutedRetry && typeof mutedRetry.then === 'function') {
              mutedRetry
                .then(() => {
                  finishSilentReset();
                })
                .catch(() => {
                  if (attemptId === primeAttemptIdRef.current) {
                    isVideoPrimedRef.current = false;
                    primeInFlightRef.current = false;
                  }
                });
            } else {
              primeInFlightRef.current = false;
            }
          } else {
            isVideoPrimedRef.current = false;
            primeInFlightRef.current = false;
          }
        });
    } else {
      finishSilentReset();
    }
  }, []);

  useEffect(() => {
    void warmRevealVideoCache();
    const unsubscribe = subscribeRevealVideoReady((blobUrl) => {
      if (phaseRef.current !== 'ultrasound_video' && phaseRef.current !== 'revealed') {
        // Never swap <video src> once unmuted gesture unlock is already acquired,
        // because replacing `src` revokes mobile Safari/Chrome unmuted playback permission.
        if (isVideoUnmutedPrimedRef.current) {
          return;
        }
        setResolvedVideoSrc((prev) => {
          if (prev === blobUrl) return prev;
          isVideoPrimedRef.current = false;
          return blobUrl;
        });
      }
    });
    return () => {
      unsubscribe();
      setLiveVideoStreamingPriority(false);
    };
  }, []);

  // Run synchronously in useLayoutEffect on mount so the user click that opened the modal unlocks unmuted video audio immediately
  useLayoutEffect(() => {
    primeUltrasoundVideoElement(true);
  }, [primeUltrasoundVideoElement, resolvedVideoSrc]);

  useEffect(() => {
    const handleGesturePrime = () => {
      primeUltrasoundVideoElement(true);
    };
    window.addEventListener('pointerdown', handleGesturePrime, { passive: true });
    window.addEventListener('touchstart', handleGesturePrime, { passive: true });
    window.addEventListener('click', handleGesturePrime, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleGesturePrime);
      window.removeEventListener('touchstart', handleGesturePrime);
      window.removeEventListener('click', handleGesturePrime);
    };
  }, [primeUltrasoundVideoElement]);

  const attemptStartUltrasoundVideo = React.useCallback(
    async (preferUnmuted: boolean) => {
      const vid = ultrasoundVideoRef.current;
      if (!vid || playAttemptPendingRef.current) return;

      primeAttemptIdRef.current += 1;
      primeInFlightRef.current = false;
      playAttemptPendingRef.current = true;
      setVideoPlaybackError(false);
      setNeedsManualPlayOverlay(false);

      vid.setAttribute('playsinline', '');
      vid.setAttribute('webkit-playsinline', 'true');

      // Only reload if the element has an error or hasn't started fetching at all.
      // Never call vid.load() while networkState === NETWORK_LOADING (2), or we abort
      // the in-flight range buffer already downloading in production.
      const needsReload =
        Boolean(vid.error) ||
        vid.networkState === HTMLMediaElement.NETWORK_EMPTY ||
        vid.networkState === HTMLMediaElement.NETWORK_NO_SOURCE;
      if (needsReload) {
        if (!vid.getAttribute('src')) {
          vid.src = resolvedVideoSrc || REVEAL_VIDEO_URL;
        }
        vid.load();
      }
      if (vid.readyState >= 1 && vid.currentTime > 0.02) {
        try {
          vid.currentTime = 0;
        } catch {
          // ignore if metadata isn't seekable yet
        }
      }

      setIsVideoBuffering(vid.readyState < 2);
      const shouldStartMuted = preferUnmuted ? isMutedRef.current : true;
      vid.volume = 1;
      vid.muted = shouldStartMuted;
      setIsAutoplayMutedFallback(!preferUnmuted && !isMutedRef.current);

      try {
        await vid.play();
        if (!vid.muted) {
          isVideoUnmutedPrimedRef.current = true;
        }
        setIsVideoBuffering(false);
        setNeedsManualPlayOverlay(false);
        setShowUnmuteOverlay(Boolean(vid.muted && !isMutedRef.current));
      } catch {
        // If unmuted autoplay was blocked, fallback immediately to muted autoplay
        if (preferUnmuted && !vid.muted) {
          try {
            vid.muted = true;
            setIsAutoplayMutedFallback(true);
            await vid.play();
            setIsVideoBuffering(false);
            setNeedsManualPlayOverlay(false);
            setShowUnmuteOverlay(!isMutedRef.current);
            return;
          } catch {
            // Fall through to manual play button overlay
          }
        }
        setIsVideoBuffering(false);
        setNeedsManualPlayOverlay(true);
      } finally {
        playAttemptPendingRef.current = false;
      }
    },
    [resolvedVideoSrc]
  );

  // Keep mute state synced on the video element without React JSX `muted` prop conflicts
  useEffect(() => {
    const vid = ultrasoundVideoRef.current;
    if (!vid) return;
    if (phase === 'ultrasound_video') {
      if (isMuted) {
        vid.muted = true;
        setShowUnmuteOverlay(false);
      } else if (!isAutoplayMutedFallback) {
        vid.muted = false;
        vid.volume = 1;
      }
    }
  }, [isMuted, isAutoplayMutedFallback, phase]);

  // Auto-start and manage the persistent preloaded ultrasound video when entering `phase === 'ultrasound_video'`
  useEffect(() => {
    const vid = ultrasoundVideoRef.current;
    if (phase !== 'ultrasound_video') {
      setLiveVideoStreamingPriority(false);
      if (vid && !vid.paused) {
        vid.pause();
      }
      return;
    }

    // If the video isn't in local memory yet, yield background chunk fetches so live playback gets 100% bandwidth
    if (!resolvedVideoSrc.startsWith('blob:')) {
      setLiveVideoStreamingPriority(true);
    }

    // Gracefully fade out the trailing velvet snap chord pad so the video soundtrack enters cleanly with zero click
    soundEngine.fadeOutActiveAudio(0.32);
    videoErrorRetryCountRef.current = 0;
    setIsVideoFadingOut(false);
    setHasVideoFirstFrame(Boolean(vid && vid.readyState >= 2));
    setIsAutoplayMutedFallback(false);
    setShowUnmuteOverlay(false);
    setNeedsManualPlayOverlay(false);
    setVideoPlaybackError(false);

    let fallbackId: number | null = null;
    let retryTimerId: number | null = null;

    const scheduleSafetyFallback = (delayMs: number) => {
      if (fallbackId !== null) {
        window.clearTimeout(fallbackId);
      }
      fallbackId = window.setTimeout(() => {
        if (vid && vid.paused && !vid.ended) {
          return;
        }
        completeUltrasoundVideoAndReveal();
      }, delayMs);
    };

    // Initial safe cap; dynamically refined once metadata duration is known
    scheduleSafetyFallback(180000);

    const handleLoadedMetadata = () => {
      if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
        scheduleSafetyFallback(Math.ceil(vid.duration * 1000) + 15000);
      }
    };

    if (vid) {
      if (Number.isFinite(vid.duration) && vid.duration > 0) {
        handleLoadedMetadata();
      } else {
        vid.addEventListener('loadedmetadata', handleLoadedMetadata);
      }
    }

    void attemptStartUltrasoundVideo(true);

    // Gentle verification 700ms later: if still paused (and no play() call is still pending), retry unmuted first!
    retryTimerId = window.setTimeout(() => {
      if (
        vid &&
        vid.paused &&
        !vid.ended &&
        !hasRevealedRef.current &&
        !playAttemptPendingRef.current
      ) {
        void attemptStartUltrasoundVideo(true);
      }
    }, 700);

    return () => {
      if (fallbackId !== null) {
        window.clearTimeout(fallbackId);
      }
      if (retryTimerId !== null) {
        window.clearTimeout(retryTimerId);
      }
      if (vid) {
        vid.removeEventListener('loadedmetadata', handleLoadedMetadata);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, completeUltrasoundVideoAndReveal]);

  const isLastSecondWhiteBg = false;
  const isUltrasoundVideoPhase = phase === 'ultrasound_video';
  const isSplitNeutralCloudBg = phase === 'flashing' && isPointerSplitBluePink;

  // Preserve original cloud background pattern edited to Blue or Pink across the entire countdown including "1",
  // and switch to pure black (#000000) during ultrasound_video so the video merges seamlessly without borders
  const bgStyleClass = isLastSecondWhiteBg
    ? 'bg-white text-[#3F3947]'
    : isUltrasoundVideoPhase
      ? 'bg-black text-white'
      : activeColor === 'blue'
        ? 'nursery-cloud-tint-blue text-white'
        : 'nursery-cloud-tint-pink text-white';

  const deduplicatedGuestLabel = formatGuestSignature(
    activeDisplayedQuestionnaire.parentName,
    activeDisplayedQuestionnaire.relation
  );

  // Progressive scale for 7 -> 6 -> 5 -> 4 -> 3 -> 2 -> 1 countdown:
  // 7 smallest (0.72), 6 bigger (0.84), 5 bigger (0.96), 4 (1.10), 3 (1.24), 2 (1.38), 1 largest (1.54)
  const holdScaleMap: Record<number, number> = {
    7: 0.72,
    6: 0.84,
    5: 0.96,
    4: 1.1,
    3: 1.24,
    2: 1.38,
    1: 1.54,
    0: 1.54,
  };
  const currentHoldScale = holdScaleMap[holdSecondsLeft] ?? 1;

  const renderOrganicIntuitionButton = (testId: string) => (
    <div className="py-2.5 flex justify-center w-full max-w-full px-3 overflow-hidden box-border">
      <button
        type="button"
        data-testid={testId}
        data-edge-accent="enhanced"
        data-breathing-glow="true"
        onClick={onGoToCabinet}
        className="btn-white-pink-blue-shimmer-frame group relative w-full max-w-lg rounded-[30px] p-1.5 ring-4 ring-white/95 cursor-pointer transition-transform duration-300 ease-out hover:-translate-y-0.5 active:scale-98 overflow-visible"
      >
        {/* Full-Perimeter Smooth Breathing Halo Aura (covers 100% of button width and height) */}
        <span
          aria-hidden="true"
          className="animate-prediction-book-aura pointer-events-none absolute -inset-2 rounded-[36px] bg-gradient-to-r from-[#7CC6F2]/85 via-[#F497B6]/80 to-[#E57399]/85 blur-md -z-10"
        />

        {/* Prominent Left & Right Sparkle Edge Medallions */}
        <span
          aria-hidden="true"
          className="animate-prediction-book-cta-pulse pointer-events-none absolute -left-2 top-1/2 -translate-y-1/2 z-30 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-[#EBF7FF] via-white to-[#B8E2FC] border-2 border-white shadow-[0_0_16px_rgba(100,181,246,0.75)] flex items-center justify-center text-xs sm:text-sm font-black text-[#2C6B9E] transition-transform duration-500 group-hover:scale-105"
        >
          ✦
        </span>
        <span
          aria-hidden="true"
          className="animate-prediction-book-cta-pulse pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 z-30 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-[#FFF0F6] via-white to-[#F8C6DA] border-2 border-white shadow-[0_0_16px_rgba(229,115,153,0.75)] flex items-center justify-center text-xs sm:text-sm font-black text-[#A6446C] transition-transform duration-500 group-hover:scale-105"
        >
          ✦
        </span>

        <span className="btn-white-pink-blue-shimmer-inner relative z-10 flex items-center justify-center gap-3 sm:gap-4 w-full rounded-[24px] px-4 sm:px-6 py-3.5 sm:py-4 overflow-hidden">
          {/* Left Pure Heart-Only Emblem Badge */}
          <span className="relative z-20 shrink-0">
            <HeartOnlyEmblem className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 drop-shadow-xs" />
          </span>

          {/* Symmetrical Centered Nursery Title, Subtitle & Call-to-Action */}
          <span className="relative z-20 flex flex-col items-center justify-center text-center flex-1 min-w-0 pr-2 sm:pr-4">
            <span className="inline-flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#6E647C]">
              <span className="text-[#E57399]">♛</span>
              <span>Семья Друмовых</span>
              <span className="text-[#4B9CD8]">★</span>
            </span>
            <span className="font-display text-base sm:text-xl font-extrabold text-[#3F3947] leading-tight text-center">
              Книга предсказаний
            </span>
            <span
              data-testid={`${testId}-cta-hint`}
              className="animate-prediction-book-cta-pulse mt-1 inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-dashed border-[#E57399]/65 text-[10.5px] sm:text-xs font-extrabold text-[#A6446C] text-center leading-snug shadow-2xs"
            >
              <span>Нажмите, чтобы перейти и посмотреть анкеты и видео близких →</span>
            </span>
          </span>
        </span>
      </button>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Заставка открытия пола ребёнка"
      data-testid="reveal-stage"
      data-reveal-phase={phase}
      data-reveal-gender={effectiveRevealGender}
      data-reveal-bg={
        isLastSecondWhiteBg ? 'white' : isSplitNeutralCloudBg ? 'neutral' : activeColor
      }
      onPointerDown={() => primeUltrasoundVideoElement(true)}
      className={`fixed inset-0 z-50 overscroll-contain ${
        phase === 'revealed' ? 'overflow-y-auto overflow-x-hidden' : 'overflow-hidden'
      } ${
        isUltrasoundVideoPhase || (phase === 'color_hold' && oneSecondLoopCount > 0)
          ? 'transition-none'
          : `transition-colors ${
              phase === 'color_hold' && holdSecondsLeft <= 1
                ? 'duration-200'
                : phase === 'flashing' && isPointerSplitBluePink
                  ? 'duration-1000'
                  : 'duration-700'
            }`
      } ${bgStyleClass}`}
    >
      {/* Smooth GPU cross-fade to the original untinted pastel cloud wallpaper when the roulette pointer turns blue-pink */}
      {phase === 'flashing' && (
        <div
          aria-hidden="true"
          data-testid="roulette-neutral-cloud-layer"
          data-active={isSplitNeutralCloudBg ? 'true' : 'false'}
          style={{
            opacity: isSplitNeutralCloudBg ? 1 : 0,
            transition: 'opacity 850ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'opacity',
          }}
          className="pointer-events-none fixed inset-0 z-0 nursery-cloud-neutral"
        />
      )}

      {/* Direct pastel-cloud-to-video cross-dissolve layer (smoothly melts the cloud sky straight into the video with zero black pause) */}
      {isUltrasoundVideoPhase && (
        <div
          data-testid="snap-cloud-crossfade-out"
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[5] snap-cloud-dissolve-out ${
            activeColor === 'blue' ? 'nursery-cloud-tint-blue' : 'nursery-cloud-tint-pink'
          }`}
        />
      )}

      {/* Full-Screen Starry Sky Behind the Video (center stars pause while opaque video plays, appear immediately on load/fade-out) */}
      {isUltrasoundVideoPhase && (
        <UltrasoundVideoStarryOverlay
          videoWrapperRef={ultrasoundVideoWrapperRef}
          hideCenterStars={hasVideoFirstFrame && !isVideoFadingOut}
        />
      )}

      {/* Festive Fireworks Salute Layer when Revealed */}
      {phase === 'revealed' && (
        <FestiveFireworksSalute burstTrigger={saluteBurstCount} />
      )}

      {/* Full-stage freeze-frame horizontal tear & scanline overlay isolated outside wholePageRef so fixed inset-0 spans the exact viewport */}
      {phase === 'color_hold' && (
        <div
          ref={holdFullscreenGlitchRef}
          data-testid="one-second-fullscreen-glitch-fx"
          aria-hidden="true"
          style={{ opacity: 0, willChange: 'opacity' }}
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
        >
          {[0, 1, 2, 3, 4, 5].map((bandIdx) => (
            <span
              key={bandIdx}
              ref={(el) => {
                glitchBandRefs.current[bandIdx] = el;
              }}
              className="absolute inset-x-0 w-full"
            />
          ))}
        </div>
      )}

      {/* Fixed Top Bar isolated from center stage flow so countdown, wheel, parents & video sit at exact (50%, 50%) viewport center on all phones */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-40">
        <div
          data-testid="reveal-top-bar"
          className="w-full max-w-[820px] mx-auto box-border flex items-center justify-between gap-2 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1"
        >
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <img
              src={PARTY_EMBLEM_SRC}
              alt="Drumov's party"
              data-testid="reveal-top-left-emblem"
              referrerPolicy="no-referrer"
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white p-1 object-contain shrink-0 shadow-sm border border-[#D4ECFC]"
            />
          </div>

          <div
            data-testid="reveal-top-right-controls"
            className="pointer-events-auto flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              data-testid="reveal-mute-toggle-btn"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Включить звук' : 'Выключить звук'}
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl transition-colors cursor-pointer shrink-0 border ${
                isLastSecondWhiteBg
                  ? 'bg-[#F2F9FE] hover:bg-[#E1F3FF] text-[#3F3947] border-[#A8D8F8]'
                  : 'bg-white/25 hover:bg-white/35 text-white border-white/50'
              }`}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              data-testid="reveal-close-x-btn"
              onClick={onClose}
              aria-label="Закрыть заставку"
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl transition-colors cursor-pointer shrink-0 border shadow-xs ${
                isLastSecondWhiteBg
                  ? 'bg-[#FFF0F6] hover:bg-[#FFE4F1] text-[#3F3947] border-[#F497B6]'
                  : 'bg-white/30 hover:bg-white/45 text-white border-white/60'
              }`}
            >
              <X className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </div>

      {/* Center Stage Wrapper: true geometric viewport centering during suspense phases, scrollable safe padding when revealed */}
      <div
        className={`relative z-30 w-full max-w-[820px] mx-auto box-border flex flex-col items-center ${
          phase === 'revealed'
            ? 'min-h-full justify-start pt-16 sm:pt-20 pb-8 px-3 sm:px-5'
            : 'h-full justify-center px-3 sm:px-5'
        }`}
      >
        {/* Center Stage (glitch transforms apply only here, never shifting the top bar or fixed video overlay) */}
        <div
          ref={wholePageRef}
          style={{ willChange: 'transform, filter' }}
          className="w-full max-w-full text-center box-border flex flex-col items-center justify-center"
        >
          {/* STAGE 1: 3-SECOND VISUAL COUNTDOWN TIMER WITH LARGE NUMBERS & EXACT EMBLEM */}
          {phase === 'countdown' && (
            <div
              ref={countdownStageRef}
              data-testid="suspense-countdown-timer"
              className="w-full space-y-3.5 max-w-md mx-auto px-2 reveal-splash-stage-enter"
            >
              <h1 className="font-display text-xl sm:text-3xl font-extrabold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.25)] leading-tight">
                Вы узнаете пол ребёнка через...
              </h1>

              {/* Unified Suspense Timer Medallion: Giant Digit + Drumov's Party Emblem + 60fps Progress Ring */}
              <div className="relative w-52 h-52 xs:w-60 xs:h-60 sm:w-72 sm:h-72 mx-auto flex items-center justify-center">
                <div className="absolute inset-2 rounded-full border-4 border-white/35 animate-ping" />

                <svg
                  viewBox="0 0 220 220"
                  className="absolute inset-0 w-full h-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="110"
                    cy="110"
                    r="98"
                    fill="rgba(255, 255, 255, 0.22)"
                    stroke="rgba(255, 255, 255, 0.45)"
                    strokeWidth="8"
                  />
                  <circle
                    ref={initialRingCircleRef}
                    cx="110"
                    cy="110"
                    r="98"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 98}
                    strokeDashoffset={0}
                  />
                </svg>

                <div className="relative z-10 flex flex-col items-center justify-center gap-1">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-1.5 shadow-lg border-2 border-white flex items-center justify-center">
                    <img
                      src={PARTY_EMBLEM_SRC}
                      alt="Эмблема Drumov's party"
                      data-testid="countdown-party-emblem"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div
                    key={countdownNum}
                    data-testid="countdown-number"
                    className="countdown-digit-pop font-mono tabular-nums text-6xl sm:text-8xl font-black leading-none tracking-tighter text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.28)]"
                  >
                    {countdownNum}
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center justify-center gap-2.5 px-4 py-1.5 rounded-full bg-white/25 border border-white/50">
                {[3, 2, 1].map((n) => (
                  <span
                    key={n}
                    className={`w-7 h-7 rounded-full font-mono text-xs font-extrabold flex items-center justify-center transition-transform duration-200 ${
                      countdownNum === n
                        ? 'bg-white text-[#3F3947] scale-115 shadow-sm'
                        : 'bg-white/25 text-white/80'
                    }`}
                  >
                    {n}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* STAGE 2: REALISTIC TACTILE WHEEL OF FORTUNE (GPU-ACCELERATED WITHOUT SVG FILTER THRASHING) */}
          {phase === 'flashing' && (
            <div
              ref={wheelStageRef}
              className="w-full space-y-3.5 max-w-lg mx-auto px-2 reveal-splash-stage-enter"
            >
              <div
                data-testid="roulette-title-badge"
                className="inline-block -translate-y-[22px] sm:-translate-y-[24px] bg-white/94 border-2 border-white rounded-2xl px-4 py-2 shadow-[0_8px_22px_rgba(35,45,75,0.18)]"
              >
                <h1 className="font-display text-lg sm:text-2xl font-extrabold text-[#3F3947] leading-tight">
                  {activeColor === 'pink'
                    ? 'Малышка Друмова или Малыш Друмов?'
                    : 'Малыш Друмов или Малышка Друмова?'}
                </h1>
              </div>

              <div
                data-testid="roulette-wheel-container"
                className="relative w-72 h-72 xs:w-80 xs:h-80 sm:w-96 sm:h-96 max-w-[86vw] max-h-[86vw] aspect-square mx-auto flex items-center justify-center my-2 rounded-full shadow-[0_14px_32px_rgba(25,35,60,0.28)]"
              >
                {/* 3D Mechanical Carnival Pointer (Flapper) at 12 o'clock: turns Blue-Pink (сине-розовый) when stopping at the end */}
                <div
                  ref={pointerNeedleRef}
                  data-testid="roulette-pointer-needle"
                  data-pointer-color={isPointerSplitBluePink ? 'blue-pink' : activeColor}
                  className="absolute -top-4 left-1/2 z-30 pointer-events-none transform-gpu will-change-transform"
                  style={{
                    transform: 'translateX(-50%) rotate(0deg)',
                    transformOrigin: '50% 28%',
                  }}
                >
                  <svg viewBox="0 0 56 64" className="w-12 h-14 sm:w-14 sm:h-16 overflow-visible">
                    <defs>
                      <linearGradient id="pointerGoldRing" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#FFF9E2" />
                        <stop offset="50%" stopColor="#F6CC76" />
                        <stop offset="100%" stopColor="#E0AE52" />
                      </linearGradient>
                      {/* Blue-Pink (Сине-розовый) Split Gradient for the Pointer at the End of the Spin in the same pastel palette */}
                      <linearGradient id="pointerBluePinkSplit" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#55A8E2" />
                        <stop offset="47%" stopColor="#7CC6F2" />
                        <stop offset="53%" stopColor="#F497B6" />
                        <stop offset="100%" stopColor="#E57399" />
                      </linearGradient>
                      <linearGradient id="pointerBluePinkRing" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#7CC6F2" />
                        <stop offset="50%" stopColor="#FDE68A" />
                        <stop offset="100%" stopColor="#F497B6" />
                      </linearGradient>
                    </defs>
                    {/* Teardrop / Shield Pointer Body (flexes gently on final peg impact) */}
                    <g ref={pointerBladeGroupRef} style={{ transformOrigin: '28px 18px' }}>
                      <path
                        d="M28 58 L11 22 C8 14 14 4 28 4 C42 4 48 14 45 22 Z"
                        fill="#FFFFFF"
                        stroke="url(#pointerGoldRing)"
                        strokeWidth="4"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M28 58 L11 22 C8 14 14 4 28 4 C42 4 48 14 45 22 Z"
                        fill="none"
                        stroke="url(#pointerBluePinkRing)"
                        strokeWidth="4"
                        strokeLinejoin="round"
                        style={{
                          opacity: isPointerSplitBluePink ? 1 : 0,
                          transition: 'opacity 640ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                      <path
                        data-testid="roulette-pointer-inner-fill"
                        d="M28 50 L17 23 C15 17 20 10 28 10 C36 10 41 17 39 23 Z"
                        fill={activeColor === 'pink' ? '#E57399' : '#55A8E2'}
                        style={{ transition: 'fill 360ms ease' }}
                      />
                      <path
                        d="M28 50 L17 23 C15 17 20 10 28 10 C36 10 41 17 39 23 Z"
                        fill="url(#pointerBluePinkSplit)"
                        style={{
                          opacity: isPointerSplitBluePink ? 1 : 0,
                          transition: 'opacity 640ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </g>
                    {/* Pivot Cap */}
                    <circle
                      cx="28"
                      cy="18"
                      r="6"
                      fill="#FFFFFF"
                      stroke="#E5B85B"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="28"
                      cy="18"
                      r="6"
                      fill="none"
                      stroke="url(#pointerBluePinkSplit)"
                      strokeWidth="2.5"
                      style={{
                        opacity: isPointerSplitBluePink ? 1 : 0,
                        transition: 'opacity 640ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  </svg>
                </div>

                <svg
                  data-testid="roulette-wheel-svg"
                  viewBox="0 0 240 240"
                  className="w-full h-full"
                  role="img"
                  aria-label="Колесо фортуны гендер-пати Drumov's party"
                >
                  <defs>
                    <radialGradient id="pinkSliceGrad" cx="50%" cy="50%" r="55%">
                      <stop offset="0%" stopColor="#FAD2E2" />
                      <stop offset="68%" stopColor="#F497B6" />
                      <stop offset="100%" stopColor="#E2769B" />
                    </radialGradient>
                    <radialGradient id="blueSliceGrad" cx="50%" cy="50%" r="55%">
                      <stop offset="0%" stopColor="#BCE6FF" />
                      <stop offset="68%" stopColor="#7CC6F2" />
                      <stop offset="100%" stopColor="#52A5DE" />
                    </radialGradient>
                    <linearGradient id="rimPearlGrad" x1="0%" y1="0%" y2="100%" x2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="55%" stopColor="#F8FAFC" />
                      <stop offset="100%" stopColor="#E2E8F0" />
                    </linearGradient>
                    <clipPath id="hubEmblemClip">
                      <circle cx="120" cy="120" r="39" />
                    </clipPath>
                  </defs>

                  {/* Outer Stationary Pearl Rim */}
                  <circle
                    cx="120"
                    cy="120"
                    r="116"
                    fill="url(#rimPearlGrad)"
                    stroke="#FFFFFF"
                    strokeWidth="3"
                  />
                  <circle
                    cx="120"
                    cy="120"
                    r="110"
                    fill="none"
                    stroke="#FDE68A"
                    strokeWidth="2.5"
                  />

                  {/* Rotating Wheel Group: Sectors 0..7 are centered at 0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°; stops strictly on 22.5°+k*45° boundary between sectors */}
                  <g
                    ref={wheelSpinGroupRef}
                    data-testid="roulette-wheel-spin-group"
                    data-wheel-angle={Number(wheelAngle.toFixed(1))}
                    data-stopped-between-sectors={isAngleBetweenSectors(wheelAngle) ? 'true' : 'false'}
                    style={{
                      transform: `rotate(${wheelAngle}deg)`,
                      transformOrigin: '120px 120px',
                    }}
                    className="transform-gpu will-change-transform"
                  >
                    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => {
                      const isPinkSector = i % 2 === 0;
                      return (
                        <g key={deg} transform={`rotate(${deg} 120 120)`}>
                          {/* 45° wedge spanning -22.5° to +22.5° so its exact midpoint is at 0° (12 o'clock) */}
                          <path
                            d="M 120 120 L 78.67 20.22 A 108 108 0 0 1 161.33 20.22 Z"
                            fill={isPinkSector ? 'url(#pinkSliceGrad)' : 'url(#blueSliceGrad)'}
                            stroke="#FFFFFF"
                            strokeWidth="2.2"
                            strokeLinejoin="round"
                          />
                          {/* Soft inner stitched arc along the middle of the slice */}
                          <path
                            d="M 87.8 42.3 A 84 84 0 0 1 152.2 42.3"
                            fill="none"
                            stroke="rgba(255,255,255,0.55)"
                            strokeWidth="1.5"
                            strokeDasharray="4 3"
                          />
                          {/* Sector Center Icon strictly at 0° centerline of the slice */}
                          <g transform="translate(120, 46)">
                            <circle
                              cx="0"
                              cy="0"
                              r="13.5"
                              fill="rgba(255, 255, 255, 0.92)"
                              stroke={isPinkSector ? '#F497B6' : '#7CC6F2'}
                              strokeWidth="1.8"
                            />
                            <text
                              x="0"
                              y="4.5"
                              textAnchor="middle"
                              fontSize="13.5"
                              fontWeight="900"
                              fill={isPinkSector ? '#D96B94' : '#4B9CD8'}
                            >
                              {isPinkSector ? '♛' : '★'}
                            </text>
                          </g>
                        </g>
                      );
                    })}

                    {/* 8 Physical Boundary Pegs strictly on the dividing lines (+22.5° from each sector center) */}
                    {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((pegDeg) => (
                      <g key={pegDeg} transform={`rotate(${pegDeg} 120 120)`}>
                        <circle
                          cx="120"
                          cy="14"
                          r="5"
                          fill="#FFFFFF"
                          stroke="#F59E0B"
                          strokeWidth="2.2"
                        />
                        <circle cx="120" cy="14" r="2" fill="#FBBF24" />
                      </g>
                    ))}
                  </g>

                  {/* Stationary Center Hub with Drumov's Party Emblem */}
                  <circle
                    cx="120"
                    cy="120"
                    r="46"
                    fill="#FFFFFF"
                    stroke="#FDE68A"
                    strokeWidth="3.5"
                  />
                  <circle
                    cx="120"
                    cy="120"
                    r="41"
                    fill="none"
                    stroke="#CBE6FA"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                  <image
                    href={PARTY_EMBLEM_SRC}
                    x="84"
                    y="84"
                    width="72"
                    height="72"
                    clipPath="url(#hubEmblemClip)"
                    preserveAspectRatio="xMidYMid meet"
                  />
                </svg>
              </div>
            </div>
          )}

          {/* STAGE 3: 7 SECONDS OF PURE COLOR -> 3x LOOP ON "1" -> PARENTS PEEK, SMILE SLIGHTLY & SNAP FINGERS */}
          {phase === 'color_hold' && (
            <div
              ref={holdStageRef}
              data-testid="pure-color-hold-stage"
              data-hold-seconds={holdSecondsLeft}
              data-one-loop-count={holdSecondsLeft <= 1 && oneSecondLoopCount > 0 ? oneSecondLoopCount : 0}
              data-parents-action-stage={parentsActionStage}
              data-hold-scale={currentHoldScale}
              style={{ willChange: 'transform, filter, opacity' }}
              className="relative w-full space-y-4 sm:space-y-5 max-w-xl mx-auto py-2 px-2 flex flex-col items-center justify-center reveal-splash-stage-enter"
            >
              <div
                ref={holdHeadingRef}
                data-testid="pure-color-hold-heading"
                style={{ willChange: 'transform' }}
                className={`inline-block rounded-2xl px-4 py-1.5 shadow-sm border-2 transition-colors ${
                  isLastSecondWhiteBg
                    ? 'bg-gradient-to-r from-[#EBF7FF] via-white to-[#FFF0F6] border-[#A8D8F8]'
                    : 'bg-white/92 border-white'
                }`}
              >
                <p className="font-display text-sm sm:text-base font-extrabold text-[#3F3947]">
                  Финальный отсчёт до чуда...
                </p>
              </div>

              <div className="relative flex items-center justify-center min-h-[270px] xs:min-h-[300px] sm:min-h-[355px] w-full max-w-full">
                {/* Dad (Left) and Mom (Right) Full Animated Character Puppets pre-mounted silently during countdown so texture smoothing completes before second "1" */}
                <div
                  data-testid="parents-peeking-container"
                  data-stage={parentsActionStage}
                  className={`pointer-events-none absolute inset-x-0 -inset-y-4 flex items-center justify-center z-10 ${
                    holdSecondsLeft <= 1 ? 'visible' : 'invisible opacity-0'
                  }`}
                >
                    {/* LEFT: Dad's 3D Animated Character ("Папа-человечек") */}
                    <div
                      data-testid="papa-peeking-wrapper"
                      className={`absolute left-1/2 top-1/2 flex items-center -translate-x-[196px] xs:-translate-x-[224px] sm:-translate-x-[298px] -translate-y-[52%] transition-opacity duration-300 ease-out ${
                        parentsActionStage === 'hidden' ? 'opacity-0' : 'opacity-100'
                      }`}
                    >
                      <ParentCharacterPuppetCanvas
                        parent="papa"
                        stage={parentsActionStage}
                        smileAmount={parentsSmileAmount}
                        className="w-[208px] h-[229px] xs:w-[238px] xs:h-[263px] sm:w-[306px] sm:h-[338px]"
                      />
                    </div>

                    {/* RIGHT: Mom's 3D Animated Character ("Мама-человечек") */}
                    <div
                      data-testid="mama-peeking-wrapper"
                      className={`absolute left-1/2 top-1/2 flex items-center translate-x-[-12px] xs:translate-x-[-14px] sm:translate-x-[-8px] -translate-y-[52%] transition-opacity duration-300 ease-out ${
                        parentsActionStage === 'hidden' ? 'opacity-0' : 'opacity-100'
                      }`}
                    >
                      <ParentCharacterPuppetCanvas
                        parent="mama"
                        stage={parentsActionStage}
                        smileAmount={parentsSmileAmount}
                        className="w-[208px] h-[229px] xs:w-[238px] xs:h-[263px] sm:w-[306px] sm:h-[338px]"
                      />
                    </div>
                  </div>

                {/* Center "1" Medallion (z-20 so Dad & Mom character heads smoothly peek out from behind it) */}
                <div
                  ref={holdMedallionRef}
                  data-testid="pure-color-hold-medallion"
                  style={{
                    transform: `scale(${currentHoldScale})`,
                    willChange: 'transform',
                  }}
                  className="relative z-20 w-40 h-40 xs:w-44 xs:h-44 sm:w-48 sm:h-48 mx-auto flex items-center justify-center transform-gpu"
                >
                  {/* Soft Sky Blue & Blush Pink Chromatic Echo Rings for 1-second time-catch */}
                  <div
                    ref={holdMedallionCyanGhostRef}
                    aria-hidden="true"
                    style={{ opacity: 0, willChange: 'transform, opacity' }}
                    className="pointer-events-none absolute inset-1 rounded-full border-[3px] border-[#5CAEE6]/85 shadow-[0_0_16px_rgba(92,174,230,0.45)]"
                  />
                  <div
                    ref={holdMedallionPinkGhostRef}
                    aria-hidden="true"
                    style={{ opacity: 0, willChange: 'transform, opacity' }}
                    className="pointer-events-none absolute inset-1 rounded-full border-[3px] border-[#F497B6]/85 shadow-[0_0_16px_rgba(244,151,182,0.45)]"
                  />

                  {/* Delicate Expanding Silk Aura Ripple Ring for the 4x Loop on "1" */}
                  <div
                    ref={holdRippleRingRef}
                    aria-hidden="true"
                    style={{ opacity: 0, willChange: 'transform, opacity' }}
                    className="pointer-events-none absolute inset-1.5 rounded-full border-[2px] border-white/80 shadow-[0_0_24px_rgba(255,255,255,0.45),inset_0_0_16px_rgba(255,255,255,0.28)]"
                  />

                  <svg
                    viewBox="0 0 200 200"
                    className="absolute inset-0 w-full h-full -rotate-90"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="whiteBgOneRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#3B97E3" />
                        <stop offset="50%" stopColor="#F497B6" />
                        <stop offset="100%" stopColor="#EC407A" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="100"
                      cy="100"
                      r="88"
                      fill={
                        isLastSecondWhiteBg
                          ? 'rgba(255, 255, 255, 0.98)'
                          : 'rgba(255, 255, 255, 0.24)'
                      }
                      stroke={
                        isLastSecondWhiteBg
                          ? '#E3F2FD'
                          : 'rgba(255, 255, 255, 0.45)'
                      }
                      strokeWidth="6.5"
                    />
                    <circle
                      ref={holdRingCircleRef}
                      cx="100"
                      cy="100"
                      r="88"
                      fill="none"
                      stroke={
                        isLastSecondWhiteBg ? 'url(#whiteBgOneRingGrad)' : '#FFFFFF'
                      }
                      strokeWidth="7.5"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 88}
                      strokeDashoffset={0}
                    />
                  </svg>

                  <div className="relative z-10 w-32 h-32 xs:w-36 xs:h-36 sm:w-40 sm:h-40 rounded-full flex flex-col items-center justify-center gap-1 overflow-hidden">
                    <div
                      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white p-1.5 shadow-md flex items-center justify-center ${
                        isLastSecondWhiteBg ? 'border border-[#D4ECFC]' : ''
                      }`}
                    >
                      <img
                        src={PARTY_EMBLEM_SRC}
                        alt="Эмблема Drumov's party"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="relative flex items-center justify-center">
                      <span
                        ref={holdNumeralRef}
                        data-testid="pure-color-hold-countdown"
                        style={{ willChange: 'transform' }}
                        className={`inline-block font-mono tabular-nums text-5xl sm:text-6xl font-black leading-none select-none transform-gpu ${
                          isLastSecondWhiteBg
                            ? 'bg-gradient-to-r from-[#2E86DE] via-[#3F3947] to-[#EC407A] bg-clip-text text-transparent drop-shadow-[0_2px_8px_rgba(59,151,227,0.2)]'
                            : 'text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.24)]'
                        }`}
                      >
                        {holdSecondsLeft}
                      </span>

                      {/* Playful Time-Catch Echo Overlay on "1" with Sky Blue / Blush Pink horizontal film-skip slices & "0" tease */}
                      <div
                        ref={holdGlitchOverlayRef}
                        data-testid="one-second-glitch-overlay"
                        aria-hidden="true"
                        style={{ opacity: 0, willChange: 'transform, opacity' }}
                        className="pointer-events-none absolute -inset-x-8 -inset-y-3 flex items-center justify-center"
                      >
                        <span
                          ref={glitchSliceTopRef}
                          style={{ clipPath: 'inset(0 0 66% 0)' }}
                          className="absolute font-mono tabular-nums text-5xl sm:text-6xl font-black leading-none text-[#5CAEE6]/95 select-none"
                        >
                          {holdSecondsLeft}
                        </span>
                        <span
                          ref={glitchSliceMidRef}
                          style={{ clipPath: 'inset(34% 0 34% 0)' }}
                          className="absolute font-mono tabular-nums text-5xl sm:text-6xl font-black leading-none text-[#F497B6]/95 select-none"
                        >
                          {holdSecondsLeft}
                        </span>
                        <span
                          ref={glitchSliceBotRef}
                          style={{ clipPath: 'inset(66% 0 0 0)' }}
                          className="absolute font-mono tabular-nums text-5xl sm:text-6xl font-black leading-none text-white/95 select-none"
                        >
                          {holdSecondsLeft}
                        </span>
                        <span
                          ref={glitchSymbolGhostRef}
                          style={{ opacity: 0 }}
                          className="absolute font-mono tabular-nums text-5xl sm:text-6xl font-black leading-none text-white drop-shadow-[0_0_16px_rgba(255,255,255,0.92)] select-none"
                        >
                          0
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 4: GRAND REVEAL AFTER ULTRASOUND VIDEO */}
          {phase === 'revealed' && (
            <div className="space-y-3 max-w-2xl mx-auto w-full reveal-final-smooth-entrance">
              <div
                data-testid="reveal-final-celebration-banner"
                className={`relative mx-auto max-w-xl rounded-[28px] px-4 py-4 sm:px-7 sm:py-5 border-4 shadow-[0_18px_44px_rgba(20,58,112,0.34)] overflow-hidden ${
                  effectiveRevealGender === 'girl'
                    ? 'bg-gradient-to-b from-white via-[#FFF5F8] to-[#FFE4EE] border-[#D84378]'
                    : 'bg-gradient-to-b from-white via-[#F2F9FF] to-[#DFF0FF] border-[#1E6091]'
                }`}
              >
                <h1
                  data-testid="reveal-final-headline"
                  className={`font-display text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-none drop-shadow-[0_3px_0_rgba(255,255,255,0.95)] ${
                    effectiveRevealGender === 'girl'
                      ? 'text-[#B21E53]'
                      : 'text-[#0D47A1]'
                  }`}
                >
                  {effectiveRevealGender === 'girl' ? 'Это Девочка!' : 'Это Мальчик!'}
                </h1>

                <p
                  data-testid="reveal-final-subheadline"
                  className={`mt-2 text-xs sm:text-sm font-extrabold ${
                    effectiveRevealGender === 'girl'
                      ? 'text-[#9E2A5B]'
                      : 'text-[#1E6091]'
                  }`}
                >
                  {effectiveRevealGender === 'girl'
                    ? '♛ Главный секрет семьи Друмовых раскрыт — у нас будет доченька! ♛'
                    : '★ Главный секрет семьи Друмовых раскрыт — у нас будет сыночек! ★'}
                </p>
              </div>

              {/* TOP ORGANIC BUTTON: "Посмотреть, что подсказывает интуиция другим" */}
              {renderOrganicIntuitionButton('reveal-view-others-intuition-btn')}

              {/* Stitched Cloud Baby Card with Exact Emblem, Realistic Parent-Blended Avatar & All 10 Answers */}
              <div className="mt-2 bg-white/96 rounded-[20px] sm:rounded-[22px] p-1 sm:p-1.5 text-left text-[#4A4453] shadow-md border-2 border-white/90 overflow-hidden">
                {/* Pair Switcher inside Reveal Card if 2 people completed the questionnaire */}
                {hasPairSlides && pairQuestionnaires && (
                  <div
                    data-testid="reveal-pair-portrait-switcher"
                    className="px-3 pt-2.5 pb-1 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-sky-100"
                  >
                    <span className="text-[11px] font-extrabold text-[#787185]">
                      Анкеты и портреты участников ({pairSlideIdx + 1} из 2):
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      {[0, 1].map((idx) => {
                        const sigParts = splitTextWithParensToSecondLine(
                          `${idx + 1}. ${formatGuestSignature(pairQuestionnaires[idx].parentName, pairQuestionnaires[idx].relation)}`
                        );
                        const isSelected = pairSlideIdx === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            data-testid={`reveal-portrait-slide-btn-${idx}`}
                            onClick={() => setPairSlideIdx(idx as 0 | 1)}
                            className={`px-3 py-1 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex flex-col items-center justify-center text-center leading-tight ${
                              isSelected
                                ? idx === 0
                                  ? 'bg-[#7CC6F2] text-white shadow-2xs'
                                  : 'bg-[#F497B6] text-white shadow-2xs'
                                : idx === 0
                                  ? 'bg-[#F2F9FE] text-[#3B7EA8] hover:bg-[#E1F3FF]'
                                  : 'bg-[#FFF0F6] text-[#AD3967] hover:bg-[#FFE4F1]'
                            }`}
                          >
                            <span className="block text-center">{sigParts.mainText}</span>
                            {sigParts.parensText && (
                              <span className="block text-center text-[10.5px] opacity-95">
                                {sigParts.parensText}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="rounded-[16px] sm:rounded-[17px] border border-dashed border-[#A8D8F8] p-2.5 sm:p-4 flex flex-col items-center gap-3.5 sm:gap-4">
                  <div className="shrink-0 flex items-center gap-1.5">
                    {hasPairSlides && (
                      <button
                        type="button"
                        onClick={() => setPairSlideIdx((p) => (p === 0 ? 1 : 0))}
                        aria-label="Предыдущий участник"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F2F9FE] text-[#3B7EA8] border border-dashed border-[#84CAFA] cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    )}

                    <BabyAvatarBuilder
                      eyeColor={activeDisplayedQuestionnaire.eyeColor}
                      hairColor={activeDisplayedQuestionnaire.hairColor}
                      noseShape={activeDisplayedQuestionnaire.noseShape}
                      resemblance={activeDisplayedQuestionnaire.resemblance}
                      gait={activeDisplayedQuestionnaire.gait}
                      character={activeDisplayedQuestionnaire.character}
                      humor={activeDisplayedQuestionnaire.humor}
                      cuteTraits={activeDisplayedQuestionnaire.cuteTraits}
                      babyName={activeDisplayedQuestionnaire.babyName}
                      gender={activeDisplayedQuestionnaire.gender}
                      actualGender={effectiveRevealGender}
                      accentMode={finalPresentation.finalBackgroundColor}
                      size="md"
                      showParentBadges
                    />

                    {hasPairSlides && (
                      <button
                        type="button"
                        onClick={() => setPairSlideIdx((p) => (p === 0 ? 1 : 0))}
                        aria-label="Следующий участник"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#FFF0F6] text-[#AD3967] border border-dashed border-[#F497B6] cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex-1 w-full min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pb-2 border-b border-dashed border-[#CBE6FA]">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={PARTY_EMBLEM_SRC}
                          alt="Drumov's party"
                          data-testid="reveal-report-emblem"
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg border border-[#D4ECFC] p-0.5 bg-white object-contain shrink-0"
                        />
                        <h2 className="font-display text-base sm:text-xl font-extrabold text-[#3F3947] break-words">
                          {effectiveRevealGender === 'girl'
                            ? 'Малышка Друмова'
                            : 'Малыш Друмов'}
                          : {activeDisplayedQuestionnaire.babyName}
                        </h2>
                      </div>
                      {(() => {
                        const fromSplit = splitTextWithParensToSecondLine(
                          `От: ${deduplicatedGuestLabel}`
                        );
                        return (
                          <div className="text-[11px] font-bold text-[#787185] break-words flex flex-col items-center sm:items-end text-center sm:text-right leading-tight">
                            <span className="block">{fromSplit.mainText}</span>
                            {fromSplit.parensText && (
                              <span className="block text-[10.5px] mt-0.5">
                                {fromSplit.parensText}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Guest's Vignette Preview & Video Vignette Download right below baby portrait */}
                    <div className="mt-2.5 p-2.5 sm:p-3 rounded-[16px] bg-gradient-to-r from-[#F7FBFF] via-white to-[#FFF9FC] border border-dashed border-[#BDE3FA] space-y-2.5">
                      <div className="flex flex-col items-center justify-center text-center gap-2">
                        <span
                          data-testid="reveal-video-vignette-heading"
                          className="font-display text-sm sm:text-base font-extrabold text-[#4A4453] text-center"
                        >
                          Ваша памятная видео-виньетка
                        </span>
                        <button
                          type="button"
                          data-testid="download-vignette-video-reveal-btn"
                          onClick={handleDownloadVideo}
                          disabled={isDownloadingVideo}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-[#FFF0F6] text-[#AD3967] border border-[#F497B6] hover:bg-[#FCE4EE] cursor-pointer"
                        >
                          <Film className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isDownloadingVideo
                              ? 'Создаём видео-виньетку...'
                              : 'Скачать видео-виньетку'}
                          </span>
                        </button>
                      </div>
                      <PhotoWithCornerWish
                        questionnaireId={activeDisplayedQuestionnaire.id}
                        photoSrc={activeDisplayedQuestionnaire.guestPhotoDataUrl}
                        livePhotoDataUrl={activeDisplayedQuestionnaire.voiceWishDataUrl}
                        parentName={activeDisplayedQuestionnaire.parentName}
                        vignetteParentName={activeDisplayedQuestionnaire.vignetteParentName}
                        relation={activeDisplayedQuestionnaire.relation}
                        vignetteRelation={activeDisplayedQuestionnaire.vignetteRelation}
                        babyName={activeDisplayedQuestionnaire.babyName}
                        gender={
                          isSplitGenderVignette(effectiveSplitGenders)
                            ? effectiveSplitGenders[0]
                            : effectiveRevealGender
                        }
                        splitGenders={effectiveSplitGenders}
                        familyWish={activeDisplayedQuestionnaire.familyWish}
                        wishCorner={activeDisplayedQuestionnaire.wishCorner || 'bottom-right'}
                        createdAtIso={activeDisplayedQuestionnaire.createdAtIso}
                        compact
                        animateInHistory
                      />
                    </div>

                    <dl className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">1. Внешне похож(а)</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.resemblance} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">2. Чьи глаза</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.eyeColor} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">3. Чьи волосы</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.hairColor} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">4. Чей будет носик</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.gait} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">5. Главный авторитет</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.noseShape} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">6. На кого обижается</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.sleepHabit || 'В) На обоих!'} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">7. Чья улыбка</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.humor || 'В) Самую очаровательную!'} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">8. Кто будет баловать</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.appetite || 'В) Бабушки и дедушки!'} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">9. Темперамент</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.character} />
                        </dd>
                      </div>
                      <div className="bg-gradient-to-r from-[#F7FBFF] to-[#FFF9FC] rounded-lg p-1.5 border border-[#D4ECFC]">
                        <dt className="text-[#857F92]">10. Первое слово</dt>
                        <dd className="font-bold text-[#4A4453] mt-0.5 break-words">
                          <PastelEmojiText text={activeDisplayedQuestionnaire.firstWord || 'А) Мама'} />
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>

              {/* Symmetrical Action Buttons Grid (without "Карточка на память" and without "Крутить ещё раз") */}
              <div className="pt-1.5 pb-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-md mx-auto w-full">
                <button
                  type="button"
                  data-testid="download-vignette-video-primary-btn"
                  onClick={handleDownloadVideo}
                  disabled={isDownloadingVideo}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 px-3.5 text-xs sm:text-sm font-extrabold rounded-xl bg-[#FFF0F6] text-[#AD3967] border-2 border-[#F497B6] hover:bg-[#FCE4EE] shadow-xs cursor-pointer transition-colors"
                >
                  <Film className="w-4 h-4 shrink-0" />
                  <span>
                    {isDownloadingVideo
                      ? 'Создаём HD видео...'
                      : 'Скачать видео-виньетку'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="fire-festive-salute-button"
                  onClick={handleFireExtraSalute}
                  className="btn-nursery-bg w-full h-11 inline-flex items-center justify-center gap-2 px-3.5 text-xs sm:text-sm font-extrabold text-[#3F3947] rounded-xl transition-colors cursor-pointer shadow-2xs"
                >
                  <Sparkles className="w-4 h-4 text-[#DF749E] shrink-0" />
                  <span>
                    <PastelEmojiText text="🎉 Салют и овации!" />
                  </span>
                </button>
              </div>

              {/* BOTTOM DUPLICATE ORGANIC BUTTON: "Книга предсказаний" */}
              {renderOrganicIntuitionButton('reveal-view-others-intuition-bottom-btn')}
            </div>
          )}
        </div>
      </div>

      {/* STAGE 3.5: PERSISTENT PRELOADED ULTRASOUND VIDEO RIGHT AFTER PARENTS SNAP THEIR FINGERS (direct child of reveal-stage for true viewport centering) */}
      <div
        data-testid="ultrasound-video-stage"
        aria-hidden={!isUltrasoundVideoPhase}
        className={
          isUltrasoundVideoPhase
            ? `fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 pointer-events-auto transition-opacity duration-500 ${
                isVideoFadingOut ? 'opacity-0' : 'opacity-100 video-stage-smooth-in'
              }`
            : 'fixed bottom-0 right-0 w-px h-px opacity-0 pointer-events-none overflow-hidden -z-10'
        }
      >
        <div
          ref={ultrasoundVideoWrapperRef}
          className={`relative mx-auto overflow-hidden aspect-[1088/1728] w-[min(78vw,calc(74dvh*1088/1728),calc(74vh*1088/1728))] max-h-[76%] flex items-center justify-center transition-colors duration-300 ${
            hasVideoFirstFrame && !isVideoFadingOut ? 'bg-black' : 'bg-transparent'
          }`}
        >
          <video
            ref={ultrasoundVideoRef}
            data-testid="ultrasound-reveal-video"
            src={resolvedVideoSrc}
            preload="auto"
            playsInline
            disablePictureInPicture
            controls={isUltrasoundVideoPhase && (needsManualPlayOverlay || videoPlaybackError)}
            onLoadedData={() => {
              setIsVideoBuffering(false);
              setHasVideoFirstFrame(true);
            }}
            onCanPlay={() => {
              setIsVideoBuffering(false);
              setHasVideoFirstFrame(true);
            }}
            onCanPlayThrough={() => {
              setIsVideoBuffering(false);
              setHasVideoFirstFrame(true);
            }}
            onWaiting={() => {
              if (phase === 'ultrasound_video') {
                setIsVideoBuffering(true);
              }
            }}
            onPlaying={(e) => {
              const v = e.currentTarget;
              if (phaseRef.current !== 'ultrasound_video') {
                if (!primeInFlightRef.current) {
                  v.pause();
                  try {
                    v.currentTime = 0;
                  } catch {
                    // ignore
                  }
                }
                return;
              }
              setIsVideoBuffering(false);
              setHasVideoFirstFrame(true);
              setNeedsManualPlayOverlay(false);
              setVideoPlaybackError(false);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (phaseRef.current !== 'ultrasound_video') {
                if (!primeInFlightRef.current) {
                  v.pause();
                  if (v.currentTime > 0.05) {
                    try {
                      v.currentTime = 0;
                    } catch {
                      // ignore
                    }
                  }
                }
                return;
              }
              if (!hasVideoFirstFrame && v.readyState >= 2) {
                setHasVideoFirstFrame(true);
              }
              if (isVideoBuffering && !v.paused && v.readyState >= 3) {
                setIsVideoBuffering(false);
              }
              if (
                phase === 'ultrasound_video' &&
                Number.isFinite(v.duration) &&
                v.duration > 1 &&
                v.currentTime >= v.duration - 0.55 &&
                !isVideoFadingOut
              ) {
                setIsVideoFadingOut(true);
              }
            }}
            onEnded={() => {
              if (phase === 'ultrasound_video') {
                completeUltrasoundVideoAndReveal();
              }
            }}
            onError={() => {
              if (phase !== 'ultrasound_video') return;
              const vid = ultrasoundVideoRef.current;
              if (resolvedVideoSrc.startsWith('blob:')) {
                setResolvedVideoSrc(REVEAL_VIDEO_URL);
              }
              if (vid && videoErrorRetryCountRef.current < 2) {
                videoErrorRetryCountRef.current += 1;
                window.setTimeout(() => {
                  vid.load();
                  void attemptStartUltrasoundVideo(false);
                }, 450);
              } else {
                setIsVideoBuffering(false);
                setVideoPlaybackError(true);
                setNeedsManualPlayOverlay(true);
              }
            }}
            className={`w-full h-full object-contain transform-gpu transition-opacity duration-500 ease-out ${
              hasVideoFirstFrame ? 'opacity-100 bg-black' : 'opacity-0 bg-transparent'
            }`}
          />

          {isUltrasoundVideoPhase && isVideoBuffering && !needsManualPlayOverlay && (
            <div
              className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-white gap-2 ${
                hasVideoFirstFrame ? 'bg-black/45' : 'bg-transparent'
              }`}
            >
              <div className="w-10 h-10 rounded-full border-4 border-white/30 border-t-white animate-spin" />
              <span className="text-xs font-bold tracking-wide text-white/90">
                Загружаем видео...
              </span>
            </div>
          )}

          {isUltrasoundVideoPhase && showUnmuteOverlay && !needsManualPlayOverlay && (
            <button
              type="button"
              data-testid="ultrasound-unmute-btn"
              onClick={() => {
                const vid = ultrasoundVideoRef.current;
                setIsAutoplayMutedFallback(false);
                setIsMuted(false);
                soundEngine.setMuted(false);
                setShowUnmuteOverlay(false);
                if (vid) {
                  vid.muted = false;
                  void vid.play().catch(() => {});
                }
              }}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 text-[#3F3947] text-xs font-extrabold shadow-lg border border-[#A8D8F8] hover:bg-white cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#2E86DE]" />
              <span>Включить звук видео</span>
            </button>
          )}

          {isUltrasoundVideoPhase && needsManualPlayOverlay && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/65 px-4 text-center">
              <button
                type="button"
                data-testid="ultrasound-manual-play-btn"
                onClick={() => {
                  const vid = ultrasoundVideoRef.current;
                  if (!vid) return;
                  if (videoPlaybackError) {
                    vid.load();
                  }
                  setVideoPlaybackError(false);
                  setNeedsManualPlayOverlay(false);
                  setIsAutoplayMutedFallback(false);
                  setIsVideoBuffering(true);
                  vid.muted = isMuted;
                  vid.play().catch(() => {
                    vid.muted = true;
                    setIsAutoplayMutedFallback(true);
                    vid.play().catch(() => {
                      setIsVideoBuffering(false);
                      setNeedsManualPlayOverlay(true);
                    });
                  });
                }}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-white text-[#3F3947] font-extrabold text-sm sm:text-base shadow-xl border-2 border-[#A8D8F8] hover:scale-105 transition-transform cursor-pointer"
              >
                <Play className="w-5 h-5 fill-[#2E86DE] text-[#2E86DE]" />
                <span>Нажмите, чтобы включить видео</span>
              </button>

              {videoPlaybackError && (
                <button
                  type="button"
                  data-testid="ultrasound-skip-fallback-btn"
                  onClick={completeUltrasoundVideoAndReveal}
                  className="text-xs font-bold text-white/85 underline underline-offset-4 hover:text-white cursor-pointer"
                >
                  Перейти к финальному результату →
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
