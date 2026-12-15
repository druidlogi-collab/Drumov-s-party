export type RevealGlitchColor = 'blue' | 'pink';

/**
 * Alternating background color order for the final countdown (7 -> 6 -> 5 -> 4 -> 3 -> 2 -> 1 -> 0):
 * 7 (pink) -> 6 (blue) -> 5 (pink) -> 4 (blue) -> 3 (pink) -> 2 (blue) -> 1 (pink) -> 0 (blue),
 * so "0" always lands cleanly on blue.
 */
export function getHoldCountdownColor(secondsLeft: number): RevealGlitchColor {
  return secondsLeft % 2 === 0 ? 'blue' : 'pink';
}

export interface GlitchScanBand {
  topPct: number;
  heightPx: number;
  offsetX: number;
  color: string;
  opacity: number;
}

export interface OneSecondGlitchFrame {
  loopIdx: 1 | 2 | 3;
  loopProgress: number;
  isHeavySpike: boolean;
  isInvertFlash: boolean;
  isFreezeHold: boolean;
  glitchIntensity: number;
  sweepWave: number;
  displayDigit: '0' | '1';
  flickerColor: RevealGlitchColor;
  stageShiftX: number;
  stageShiftY: number;
  stageSkewDeg: number;
  medallionShiftX: number;
  medallionShiftY: number;
  medallionScale: number;
  medallionSkewDeg: number;
  medallionRotateDeg: number;
  numeralShiftX: number;
  numeralShiftY: number;
  numeralScale: number;
  numeralSkewDeg: number;
  sliceTopShiftX: number;
  sliceMidShiftX: number;
  sliceBotShiftX: number;
  chromaOffsetPx: number;
  ringColor: string;
  corruptedGlyph: '0' | '1';
  overlayOpacity: number;
  fullscreenOpacity: number;
  scanBands: GlitchScanBand[];
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Stepped quantization for authentic page-freeze / frame-drop hiccups ("заедание").
 */
function freezeStepNoise(nowMs: number, stepMs: number, salt: number): number {
  const idx = Math.floor(nowMs / stepMs);
  return pseudoRand(idx * 7.13 + salt);
}

/**
 * Page-freeze & 0->1 time-catch glitch calculator:
 * - Triggered right AFTER "0" strikes!
 * - Transitions from "0" -> stutter flicker ("0"<->"1") -> rewind back to "1" across 3 loops
 * - Uses stepped frame-freeze holds ("заедание страницы") with crisp horizontal tear bands & page jolts
 * - Settles cleanly back onto "1" at the end of Loop 3 before Mom & Dad emerge
 */
export function computeOneSecondGlitchFrame(
  oneElapsedMs: number,
  nowMs: number,
  oneLoopDurationMs = 1400
): OneSecondGlitchFrame {
  const safeElapsed = Math.max(0, oneElapsedMs);
  const loopIdx = Math.min(
    3,
    Math.max(1, Math.floor(safeElapsed / oneLoopDurationMs) + 1)
  ) as 1 | 2 | 3;
  const loopProgress = (safeElapsed % oneLoopDurationMs) / oneLoopDurationMs;

  // 3 punchy freeze/hiccup bursts inside each loop:
  // 1) Initial "0" freeze-catch right at loop entry (0.02..0.22)
  // 2) Mid-loop 0<->1 stutter hiccup (0.30..0.52)
  // 3) Hard rewind pull-back to "1" (0.60..0.88, settling earlier on Loop 3)
  const inZeroFreeze = loopProgress >= 0.02 && loopProgress <= 0.22;
  const inMidStutter = loopProgress >= 0.30 && loopProgress <= 0.52;
  const inRewindPull =
    loopProgress >= 0.60 &&
    loopProgress <= (loopIdx === 3 ? 0.82 : 0.92);

  const isHeavySpike = inZeroFreeze || inMidStutter || inRewindPull;

  // Uneven quantized step intervals (92ms / 138ms holds) create genuine frame-freeze stutters ("заедание страницы")
  const stepMs = isHeavySpike ? (loopIdx % 2 === 0 ? 118 : 94) : 135;
  const r1 = freezeStepNoise(nowMs, stepMs, loopIdx * 17 + 3.1);
  const r2 = freezeStepNoise(nowMs, stepMs + 28, loopIdx * 29 + 41.0);
  const r3 = freezeStepNoise(nowMs, Math.max(52, stepMs - 22), loopIdx * 43 + 13.0);

  const isFreezeHold = isHeavySpike && r1 > 0.24;
  const isInvertFlash =
    ((inZeroFreeze && r3 > 0.60) ||
      (inMidStutter && r2 > 0.56) ||
      (inRewindPull && loopProgress <= (loopIdx === 3 ? 0.79 : 0.89) && r1 > 0.48)) &&
    !(loopIdx === 3 && loopProgress > 0.79);

  const chaosFactor = 0.90 + (loopIdx - 1) * 0.18; // 0.90 -> 1.26 across loops 1..3

  // Smooth cosine settle over the final 22% of Loop 3 (~310ms) so Mom & Dad enter seamlessly on "1"
  const loop3SettleT =
    loopIdx === 3 && loopProgress > 0.78
      ? Math.min(1, (loopProgress - 0.78) / 0.22)
      : 0;
  const loop3SettleEase = 0.5 - 0.5 * Math.cos(loop3SettleT * Math.PI);
  const endDissolve =
    loopIdx === 3 && loopProgress > 0.78
      ? Math.max(0, 1 - loop3SettleEase)
      : loopProgress > 0.94
        ? Math.max(0.28, 1 - (loopProgress - 0.94) / 0.06)
        : 1;

  const baseIntensity = inRewindPull
    ? 0.98
    : inMidStutter
      ? 0.88
      : inZeroFreeze
        ? 0.82
        : 0.36;
  const glitchIntensity = Math.min(1, baseIntensity * chaosFactor) * endDissolve;

  // Ring progress wave: starts depleted ("0" just hit: sweepWave = 0 -> ringFraction ~ 0.97),
  // stutters, then rewinds back up toward "1" (sweepWave -> 1 -> ringFraction ~ 0.24),
  // then drops back toward "0" (settling onto "1" at end of Loop 3)
  let sweepWave = 0;
  if (loopProgress < 0.24) {
    // Frozen on 0 with tiny stutter twitches
    sweepWave = r1 * 0.14;
  } else if (loopProgress < 0.54) {
    // Starts pulling backwards from 0 toward 1 in stepped hiccups
    const p = (loopProgress - 0.24) / 0.30;
    const quantizedP = Math.floor(p * 5) / 5;
    sweepWave = quantizedP * 0.68 + (r2 - 0.5) * 0.10;
  } else if (loopProgress < 0.76) {
    // Slams back up to "1"
    const p = (loopProgress - 0.54) / 0.22;
    sweepWave = 0.68 + p * 0.30 + (r3 - 0.5) * 0.06;
  } else {
    // Counts back down toward 0 (Loop 3 settles gently onto "1" hold before parents peek)
    const p = (loopProgress - 0.76) / 0.24;
    const dropWave = 1 - p * p;
    sweepWave = dropWave * (loopIdx === 3 ? endDissolve : 1);
  }
  sweepWave = Math.max(0, Math.min(1, sweepWave));

  // Transitions from "0" -> flickering "0/1" -> settled back on "1"
  let displayDigit: '0' | '1' = '1';
  if (loopIdx === 3 && loopProgress > 0.76) {
    displayDigit = '1';
  } else if (loopProgress < 0.24) {
    // Just struck 0! Frozen & glitching on 0 (rare micro-blink to 1)
    displayDigit = r3 > 0.82 ? '1' : '0';
  } else if (loopProgress < 0.54) {
    // Fighting between 0 and 1 as page stutters
    displayDigit = r2 > 0.45 ? '1' : '0';
  } else if (loopIdx < 3 && loopProgress >= 0.90) {
    // About to strike 0 again right as the next loop snaps!
    displayDigit = '0';
  } else {
    displayDigit = '1';
  }

  // Rapid Blue/Pink page polarity hiccup synced with freeze steps
  const baseLoopColor: RevealGlitchColor = loopIdx % 2 === 1 ? 'blue' : 'pink';
  const oppLoopColor: RevealGlitchColor = baseLoopColor === 'blue' ? 'pink' : 'blue';
  const inQuickFlip =
    endDissolve > 0.22 &&
    ((inZeroFreeze && r2 > 0.38) ||
      (inMidStutter && r3 > 0.34) ||
      (inRewindPull && r1 > 0.42) ||
      isInvertFlash);
  const flickerColor: RevealGlitchColor =
    loopIdx === 3 && loopProgress > 0.84
      ? getHoldCountdownColor(1)
      : inQuickFlip
        ? oppLoopColor
        : baseLoopColor;

  const pulseBell = inRewindPull
    ? Math.sin(((loopProgress - 0.60) / (loopIdx === 3 ? 0.22 : 0.32)) * Math.PI)
    : inMidStutter
      ? Math.sin(((loopProgress - 0.30) / 0.22) * Math.PI)
      : inZeroFreeze
        ? Math.sin(((loopProgress - 0.02) / 0.20) * Math.PI)
        : 0.38;
  const amp = (0.45 + 0.55 * Math.max(0, pulseBell)) * glitchIntensity;

  // Unmistakable whole-page freeze-step jolts ("заедания страницы")
  const stageShiftX = Number(
    (isHeavySpike ? (r1 - 0.5) * (inRewindPull ? 26.0 : 18.0) * endDissolve : 0).toFixed(2)
  );
  const stageShiftY = Number(
    (isHeavySpike ? (r2 - 0.5) * (inRewindPull ? 14.0 : 9.0) * endDissolve : 0).toFixed(2)
  );
  const stageSkewDeg = Number(
    (isHeavySpike ? (r3 - 0.5) * (inRewindPull ? 4.4 : 2.8) * endDissolve : 0).toFixed(2)
  );

  // Medallion freeze-snap & stutter offset
  const medallionShiftX = Number(((r2 - 0.5) * 16.0 * amp).toFixed(2));
  const medallionShiftY = Number(((r1 - 0.5) * 9.5 * amp).toFixed(2));
  const medallionScale = Number(
    (1.0 + sweepWave * 0.052 * endDissolve + (isHeavySpike ? (r3 - 0.5) * 0.08 * amp : 0)).toFixed(3)
  );
  const medallionSkewDeg = Number(((r1 - 0.5) * 5.2 * amp).toFixed(2));
  const medallionRotateDeg = Number(((r3 - 0.5) * 3.8 * amp).toFixed(2));

  // Crisp numeral glitch slices
  const numeralShiftX = Number(((r1 - 0.5) * 18.0 * amp).toFixed(2));
  const numeralShiftY = Number(((r3 - 0.5) * 8.5 * amp).toFixed(2));
  const numeralScale = Number(
    (1 + sweepWave * 0.07 * endDissolve + (r2 - 0.5) * 0.09 * amp).toFixed(3)
  );
  const numeralSkewDeg = Number(((r2 - 0.5) * 11.0 * amp).toFixed(1));

  const sliceBoost = isHeavySpike ? 1.25 : 0.48;
  const sliceTopShiftX = Number(((r1 - 0.5) * 24.0 * amp * sliceBoost).toFixed(2));
  const sliceMidShiftX = Number(((0.5 - r2) * 28.0 * amp * sliceBoost).toFixed(2));
  const sliceBotShiftX = Number(((r3 - 0.5) * 22.0 * amp * sliceBoost).toFixed(2));

  const chromaOffsetPx = Number(
    ((isHeavySpike ? 5.2 + amp * 7.8 : 1.6 + amp * 3.0) * endDissolve).toFixed(1)
  );

  const ringColor =
    loopIdx === 3 && loopProgress > 0.85
      ? '#FFFFFF'
      : isInvertFlash
        ? '#FFFFFF'
        : flickerColor === 'blue'
          ? '#3B97E3'
          : '#EC407A';

  // Corrupted ghost matches opposite digit on rapid flicker spikes for sharp double-exposure freeze
  const corruptedGlyph: '0' | '1' = displayDigit === '0' ? '1' : '0';

  const overlayOpacity = Number(((isHeavySpike ? 0.68 + amp * 0.30 : 0.18 + amp * 0.24) * endDissolve).toFixed(2));
  const fullscreenOpacity = Number(((isHeavySpike ? 0.68 + amp * 0.28 : 0.18 + amp * 0.20) * endDissolve).toFixed(2));

  const bandColors = [
    'rgba(46, 134, 222, 0.92)',  // Saturated party blue tear
    'rgba(236, 64, 122, 0.92)',  // Saturated party pink tear
    'rgba(255, 255, 255, 0.96)', // Crisp white freeze flash bar
    'rgba(63, 57, 71, 0.28)',    // Crisp slate contrast tear line (cuts cleanly through pastel clouds)
  ];
  const bandStep = Math.floor(nowMs / stepMs);
  const scanBands: GlitchScanBand[] = [0, 1, 2, 3, 4, 5].map((idx) => {
    const br = freezeStepNoise(nowMs, stepMs, idx * 29 + loopIdx * 7);
    const br2 = freezeStepNoise(nowMs, Math.max(48, stepMs - 14), idx * 41 + loopIdx * 11);
    return {
      topPct: Math.round(5 + br * 88),
      heightPx: Number((4.0 + br2 * (isHeavySpike ? 14.0 : 5.0)).toFixed(1)),
      offsetX: Math.round((br2 - 0.5) * (isHeavySpike ? 160 : 34)),
      color: bandColors[(bandStep + idx) % bandColors.length],
      opacity: Number(
        (Math.min(0.90, (0.42 + amp * 0.48) * (0.72 + br * 0.28)) * endDissolve).toFixed(2)
      ),
    };
  });

  return {
    loopIdx,
    loopProgress,
    isHeavySpike,
    isInvertFlash,
    isFreezeHold,
    glitchIntensity,
    sweepWave,
    displayDigit,
    flickerColor,
    stageShiftX,
    stageShiftY,
    stageSkewDeg,
    medallionShiftX,
    medallionShiftY,
    medallionScale,
    medallionSkewDeg,
    medallionRotateDeg,
    numeralShiftX,
    numeralShiftY,
    numeralScale,
    numeralSkewDeg,
    sliceTopShiftX,
    sliceMidShiftX,
    sliceBotShiftX,
    chromaOffsetPx,
    ringColor,
    corruptedGlyph,
    overlayOpacity,
    fullscreenOpacity,
    scanBands,
  };
}

export const HOLD_COUNTDOWN_TIMING = {
  preOneDurationMs: 6000, // 7 -> 6 -> 5 -> 4 -> 3 -> 2 (1000ms each)
  cleanOneDurationMs: 1000, // Full 1 second on "1" before "0" strikes (6000..7000ms)
  hitZeroDurationMs: 1585, // "0" strikes and holds for 1585ms (+1s more) right before glitch catches (7000..8585ms)
  oneLoopDurationMs: 1400, // 3x page-freeze & 0->1 glitch loops (3 * 1400 = 4200ms)
  prePeekPauseDurationMs: 585, // Calm pause on "1" right before Dad & Mom appear (12785..13370ms)
  glitchLoopsCount: 3,
  zeroStartMs: 7000, // 6000 + 1000
  glitchStartMs: 8585, // 7000 + 1585
  prePeekPauseStartMs: 12785, // 8585 + 4200
  peekStartMs: 13370, // 12785 + 585
  smileStartMs: 14720, // + 1350ms
  snapReadyStartMs: 16370, // + 1650ms
  snappedStartMs: 17130, // + 760ms
  zeroFlashStartMs: 17770, // + 640ms snap sparkle reaction on "1", then flash "0" briefly at the end
  videoTransitionMs: 18000, // + 230ms millisecond flash of "0" right before ultrasound video starts
} as const;

export type HoldCountdownStage =
  | {
      kind: 'pre_one';
      holdSecondsLeft: number;
      ringFraction: number;
    }
  | {
      kind: 'clean_one';
      holdSecondsLeft: 1;
      cleanProgress: number;
      ringFraction: number;
    }
  | {
      kind: 'hit_zero';
      holdSecondsLeft: 0;
      zeroProgress: number;
      ringFraction: number;
    }
  | {
      kind: 'glitch_one';
      oneElapsedMs: number;
    }
  | {
      kind: 'pre_peek_pause' | 'peeking' | 'smiling' | 'snapping_ready';
      holdSecondsLeft: 1;
    }
  | {
      kind: 'snapped';
      holdSecondsLeft: 1 | 0;
    }
  | {
      kind: 'video';
      holdSecondsLeft: 0;
    };

export function resolveHoldCountdownStage(elapsedMs: number): HoldCountdownStage {
  const t = HOLD_COUNTDOWN_TIMING;
  const safeElapsed = Math.max(0, elapsedMs);

  if (safeElapsed < t.preOneDurationMs) {
    const holdSecondsLeft = Math.max(2, Math.min(7, 7 - Math.floor(safeElapsed / 1000)));
    return {
      kind: 'pre_one',
      holdSecondsLeft,
      ringFraction: safeElapsed / 7000,
    };
  }

  if (safeElapsed < t.zeroStartMs) {
    const cleanProgress = (safeElapsed - t.preOneDurationMs) / t.cleanOneDurationMs;
    const startFrac = t.preOneDurationMs / 7000;
    return {
      kind: 'clean_one',
      holdSecondsLeft: 1,
      cleanProgress,
      ringFraction: startFrac + (1 - startFrac) * cleanProgress,
    };
  }

  if (safeElapsed < t.glitchStartMs) {
    const zeroProgress = (safeElapsed - t.zeroStartMs) / t.hitZeroDurationMs;
    return {
      kind: 'hit_zero',
      holdSecondsLeft: 0,
      zeroProgress,
      ringFraction: 1,
    };
  }

  if (safeElapsed < t.prePeekPauseStartMs) {
    return {
      kind: 'glitch_one',
      oneElapsedMs: safeElapsed - t.glitchStartMs,
    };
  }

  if (safeElapsed < t.peekStartMs) {
    return { kind: 'pre_peek_pause', holdSecondsLeft: 1 };
  }

  if (safeElapsed < t.smileStartMs) {
    return { kind: 'peeking', holdSecondsLeft: 1 };
  }

  if (safeElapsed < t.snapReadyStartMs) {
    return { kind: 'smiling', holdSecondsLeft: 1 };
  }

  if (safeElapsed < t.snappedStartMs) {
    return { kind: 'snapping_ready', holdSecondsLeft: 1 };
  }

  if (safeElapsed < t.zeroFlashStartMs) {
    return { kind: 'snapped', holdSecondsLeft: 1 };
  }

  if (safeElapsed < t.videoTransitionMs) {
    return { kind: 'snapped', holdSecondsLeft: 0 };
  }

  return { kind: 'video', holdSecondsLeft: 0 };
}

/**
 * Subtle vertical float (±4.5px) for the "Финальный отсчёт до чуда..." badge once parents emerge.
 */
export function computeParentsHeadingFloatY(elapsedSincePeekMs: number): number {
  if (elapsedSincePeekMs <= 0) return 0;
  const elapsedSec = elapsedSincePeekMs / 1000;
  const fadeIn = Math.min(1, elapsedSec / 0.45);
  const smoothFadeIn = fadeIn * fadeIn * (3 - 2 * fadeIn);
  return Number((Math.sin(elapsedSec * 2.4) * 4.5 * smoothFadeIn).toFixed(2));
}

export interface SnapToVideoTransitionState {
  /** 1 -> 0 gentle dissolve of parents + countdown stage over the last ~360ms before direct video crossfade */
  stageOpacity: number;
  /** Subtle recede scale (1 -> 0.97) during the gentle dissolve */
  stageScale: number;
  /** Subtle upward drift (0 -> -6px) during dissolve */
  stageTranslateYPx: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function cosineEaseInOut(t: number): number {
  const p = clamp01(t);
  return 0.5 - 0.5 * Math.cos(p * Math.PI);
}

/**
 * Pure deterministic curve for the gentle direct cross-dissolve out of the post-snap stage
 * without any dip-to-black: holds the parents + snap cleanly, then softly dissolves the stage
 * over the final 360ms right into the simultaneous cloud-to-video crossfade.
 */
export function computeSnapToVideoTransitionState(
  snapElapsedMs: number,
  snapTotalMs: number = HOLD_COUNTDOWN_TIMING.videoTransitionMs - HOLD_COUNTDOWN_TIMING.snappedStartMs
): SnapToVideoTransitionState {
  const safeTotal = Math.max(200, Number.isFinite(snapTotalMs) ? snapTotalMs : 870);
  const safeElapsed = Math.max(0, Number.isFinite(snapElapsedMs) ? snapElapsedMs : 0);
  const fadeWindowMs = Math.min(360, safeTotal * 0.45);
  const fadeStartMs = Math.max(0, safeTotal - fadeWindowMs);
  const fadeRaw = safeElapsed <= fadeStartMs ? 0 : clamp01((safeElapsed - fadeStartMs) / fadeWindowMs);
  const stageDissolve = cosineEaseInOut(fadeRaw);

  return {
    stageOpacity: Number((1 - stageDissolve).toFixed(4)),
    stageScale: Number((1 - stageDissolve * 0.03).toFixed(4)),
    stageTranslateYPx: Number((-stageDissolve * 6).toFixed(2)),
  };
}

