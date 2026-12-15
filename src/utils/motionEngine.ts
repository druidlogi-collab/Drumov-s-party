/**
 * Unified GPU-Composited Interruptible Spring Motion Engine (powered by Framer Motion / motion/react).
 *
 * Design principles combining instant response ("отклик"), silky fluidity ("плавность"), and crisp speed ("скорость"):
 * 1. Interruptible critically-damped springs: rapid clicks reverse direction smoothly mid-flight with preserved velocity (0ms lockout).
 * 2. Strict GPU-compositor-only properties (`x`, `y`, `scale`, `scaleX`, `opacity`) — zero layout reflow or expensive CSS blur filters.
 * 3. Tuned perceptual settlement (~190ms–260ms): fast enough to feel instantaneous, smooth enough to feel bespoke and velvety.
 */

export interface SpringPhysicsConfig {
  type: 'spring';
  stiffness: number;
  damping: number;
  mass: number;
  restDelta?: number;
  restSpeed?: number;
}

export interface TweenPhysicsConfig {
  type: 'tween';
  duration: number;
  ease: [number, number, number, number];
}

/** Page-to-page directional cross-glide (Анкета <-> Книга предсказаний): silky, fast (~240ms), zero wobble */
export const PAGE_SPRING: SpringPhysicsConfig = {
  type: 'spring',
  stiffness: 430,
  damping: 36,
  mass: 0.72,
  restDelta: 0.4,
  restSpeed: 0.5,
};

/** Frame-to-frame / question-to-question step glide (Intro -> Gender -> Q1..Q10 -> Final): ultra-snappy (~195ms) */
export const STEP_SPRING: SpringPhysicsConfig = {
  type: 'spring',
  stiffness: 490,
  damping: 38,
  mass: 0.64,
  restDelta: 0.4,
  restSpeed: 0.5,
};

/** Header title / progress bar / soft UI state shift */
export const MICRO_SPRING: SpringPhysicsConfig = {
  type: 'spring',
  stiffness: 520,
  damping: 36,
  mass: 0.58,
};

/** Modal card entrance & exit spring */
export const MODAL_CARD_SPRING: SpringPhysicsConfig = {
  type: 'spring',
  stiffness: 460,
  damping: 34,
  mass: 0.68,
};

/** Modal backdrop fade */
export const MODAL_BACKDROP_TWEEN: TweenPhysicsConfig = {
  type: 'tween',
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
};

/** Instant tactile press response (0ms input lag) */
export const TACTILE_TAP_TRANSITION: SpringPhysicsConfig = {
  type: 'spring',
  stiffness: 650,
  damping: 32,
  mass: 0.45,
};

/**
 * Silky layered transition choreography from the Family Emblem start splash to the first page:
 * - Extended hold duration on the start screen: 5900ms (+2000ms over original 3900ms)
 * - Emblem & ambient stars dissolve first (0..920ms), then pearlescent cloud veil parts (160..1280ms)
 *   while the first page floats softly into place (220..1320ms) — settling cleanly before unmount (1380ms).
 */
export const SPLASH_TRANSITION_TIMING = {
  enterDelayMs: 40,
  holdDurationMs: 5900,
  emblemExitMs: 860,
  starfieldExitMs: 920,
  backdropFadeDelayMs: 160,
  backdropFadeDurationMs: 1120,
  mainPageEnterDelayMs: 220,
  mainPageEnterDurationMs: 1100,
  exitTotalDurationMs: 1380,
  hideAtMs: 5900 + 1380,
} as const;

export type MotionDirection = 'forward' | 'backward' | 1 | -1;

export function normalizeMotionDirection(dir: MotionDirection): 1 | -1 {
  if (dir === 'backward' || dir === -1) return -1;
  return 1;
}

/**
 * Calculates natural damping ratio zeta = damping / (2 * sqrt(stiffness * mass)).
 * Ideal UI springs live near critical damping [0.85..1.15]: silky deceleration without rubbery bounce.
 */
export function computeSpringDampingRatio(cfg: SpringPhysicsConfig): number {
  return cfg.damping / (2 * Math.sqrt(cfg.stiffness * cfg.mass));
}

/**
 * Directional GPU-only variants for simultaneous page-to-page transitions.
 */
export function getPageSlideVariants(direction: MotionDirection) {
  const sign = normalizeMotionDirection(direction);
  return {
    initial: {
      opacity: 0,
      x: sign * 28,
      scale: 0.992,
    },
    animate: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        x: PAGE_SPRING,
        scale: PAGE_SPRING,
        opacity: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
      },
    },
    exit: {
      opacity: 0,
      x: -sign * 22,
      scale: 0.992,
      transition: {
        x: PAGE_SPRING,
        scale: PAGE_SPRING,
        opacity: { duration: 0.16, ease: [0.37, 0, 0.63, 1] as [number, number, number, number] },
      },
    },
  };
}

/**
 * Directional GPU-only variants for frame-to-frame wizard stage & question switches.
 */
export function getStepSlideVariants(direction: MotionDirection) {
  const sign = normalizeMotionDirection(direction);
  return {
    initial: {
      opacity: 0,
      x: sign * 22,
      scale: 0.994,
    },
    animate: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        x: STEP_SPRING,
        scale: STEP_SPRING,
        opacity: { duration: 0.17, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
      },
    },
    exit: {
      opacity: 0,
      x: -sign * 18,
      scale: 0.994,
      transition: {
        x: STEP_SPRING,
        scale: STEP_SPRING,
        opacity: { duration: 0.13, ease: [0.37, 0, 0.63, 1] as [number, number, number, number] },
      },
    },
  };
}
