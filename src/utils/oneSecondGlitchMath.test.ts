import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOneSecondGlitchFrame,
  computeParentsHeadingFloatY,
  computeSnapToVideoTransitionState,
  getHoldCountdownColor,
  HOLD_COUNTDOWN_TIMING,
  resolveHoldCountdownStage,
} from './oneSecondGlitchMath';

test('one-second glitch starts on 0, transitions 0->1 with stepped page-freeze bands, and settles onto 1 at Loop 3 end', () => {
  const startOfLoop1 = computeOneSecondGlitchFrame(30, 10000, 1400);
  const rewindLoop3 = computeOneSecondGlitchFrame(2800 + 1020, 13820, 1400);
  const fadeLoop3End = computeOneSecondGlitchFrame(2800 + 1385, 14185, 1400);

  assert.equal(startOfLoop1.loopIdx, 1);
  assert.ok(['0', '1'].includes(startOfLoop1.displayDigit));
  assert.equal(rewindLoop3.loopIdx, 3);
  assert.equal(rewindLoop3.isHeavySpike, true);
  assert.equal(rewindLoop3.displayDigit, '1');

  // Strong page-freeze intensity & wide tear bands
  assert.ok(rewindLoop3.glitchIntensity >= 0.7 && rewindLoop3.glitchIntensity <= 1.0);
  assert.ok(rewindLoop3.chromaOffsetPx >= 4.0 && rewindLoop3.chromaOffsetPx <= 14.0);
  assert.ok(rewindLoop3.fullscreenOpacity >= 0.3 && rewindLoop3.fullscreenOpacity <= 0.98);
  assert.ok(
    fadeLoop3End.fullscreenOpacity < rewindLoop3.fullscreenOpacity,
    'End of loop 3 must taper cleanly into parent emergence'
  );
  assert.equal(rewindLoop3.scanBands.length, 6);
  for (const band of rewindLoop3.scanBands) {
    assert.ok(band.opacity <= 0.92);
    assert.ok(band.heightPx <= 19.0);
  }

  // Stepped page-freeze offsets & distinct slices
  assert.ok(Math.abs(rewindLoop3.stageShiftX) <= 28);
  assert.ok(Math.abs(rewindLoop3.sliceMidShiftX) <= 42);

  // Final frames of Loop 3 settle smoothly at rest on "1" (pink) right before parents appear
  assert.equal(fadeLoop3End.medallionScale, 1);
  assert.equal(fadeLoop3End.stageShiftX, 0);
  assert.equal(fadeLoop3End.displayDigit, '1');
  assert.equal(fadeLoop3End.flickerColor, 'pink');
  assert.ok(fadeLoop3End.overlayOpacity <= 0.02);
});

test('hold countdown color alternation lands on blue for 0 and pink for 1', () => {
  assert.equal(getHoldCountdownColor(7), 'pink');
  assert.equal(getHoldCountdownColor(6), 'blue');
  assert.equal(getHoldCountdownColor(5), 'pink');
  assert.equal(getHoldCountdownColor(4), 'blue');
  assert.equal(getHoldCountdownColor(3), 'pink');
  assert.equal(getHoldCountdownColor(2), 'blue');
  assert.equal(getHoldCountdownColor(1), 'pink');
  assert.equal(getHoldCountdownColor(0), 'blue');
});

test('hold countdown completes 1s, strikes 0 cleanly, glitches 0->1, and flashes final 0 for ~230ms after snap', () => {
  const sec2 = resolveHoldCountdownStage(5500);
  assert.equal(sec2.kind, 'pre_one');
  assert.equal(sec2.holdSecondsLeft, 2);

  // Full 1 second countdown on "1" (6000..7000ms)
  const hit1 = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.preOneDurationMs + 500);
  assert.equal(hit1.kind, 'clean_one');
  assert.equal(hit1.holdSecondsLeft, 1);
  assert.ok(hit1.ringFraction > 0.9 && hit1.ringFraction < 1.0);

  // At 7000ms: "0" strikes and holds for 1585ms (+1000ms more before glitch)
  assert.equal(HOLD_COUNTDOWN_TIMING.hitZeroDurationMs, 1585);
  assert.equal(HOLD_COUNTDOWN_TIMING.prePeekPauseDurationMs, 585);
  const hitZero = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.zeroStartMs + 1200);
  assert.equal(hitZero.kind, 'hit_zero');
  assert.equal(hitZero.holdSecondsLeft, 0);
  assert.equal(hitZero.ringFraction, 1);

  // Right after "0" pause (8585ms): page freeze / 0->1 glitch triggers!
  const glitchStart = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.glitchStartMs + 5);
  assert.equal(glitchStart.kind, 'glitch_one');
  assert.equal(glitchStart.oneElapsedMs, 5);

  // Matching 585ms calm pause on "1" right before Dad & Mom appear!
  const prePeek = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.prePeekPauseStartMs + 350);
  assert.equal(prePeek.kind, 'pre_peek_pause');
  assert.equal(prePeek.holdSecondsLeft, 1);

  // Parents emerge while holding on 1 through the snap sparkle
  assert.equal(resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.peekStartMs).kind, 'peeking');
  const snapReady = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.snapReadyStartMs);
  assert.equal(snapReady.kind, 'snapping_ready');
  assert.equal(snapReady.holdSecondsLeft, 1);
  const snapStart = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.snappedStartMs + 40);
  assert.equal(snapStart.kind, 'snapped');
  assert.equal(snapStart.holdSecondsLeft, 1);

  // Final millisecond flash of "0" (~230ms) right before video
  const zeroFlashMs =
    HOLD_COUNTDOWN_TIMING.videoTransitionMs - HOLD_COUNTDOWN_TIMING.zeroFlashStartMs;
  assert.ok(zeroFlashMs >= 150 && zeroFlashMs <= 300);

  const zeroFlash = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.zeroFlashStartMs + 40);
  assert.equal(zeroFlash.kind, 'snapped');
  assert.equal(zeroFlash.holdSecondsLeft, 0);

  const done = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.videoTransitionMs + 10);
  assert.equal(done.kind, 'video');
  assert.equal(done.holdSecondsLeft, 0);
});

test('computeParentsHeadingFloatY starts at 0 and gently oscillates up and down within ±4.5px', () => {
  assert.equal(computeParentsHeadingFloatY(0), 0);
  assert.equal(computeParentsHeadingFloatY(-100), 0);

  const samples = [200, 500, 650, 1200, 1960, 2600, 3200].map((ms) =>
    computeParentsHeadingFloatY(ms)
  );
  const maxVal = Math.max(...samples);
  const minVal = Math.min(...samples);
  assert.ok(maxVal > 2.0 && maxVal <= 4.5, `Expected gentle upward/downward positive peak <= 4.5, got ${maxVal}`);
  assert.ok(minVal < -2.0 && minVal >= -4.5, `Expected gentle negative peak >= -4.5, got ${minVal}`);
});

test('computeSnapToVideoTransitionState holds parents cleanly after snap and gently dissolves stage over final 360ms without black dip', () => {
  const totalMs = HOLD_COUNTDOWN_TIMING.videoTransitionMs - HOLD_COUNTDOWN_TIMING.snappedStartMs;
  assert.equal(totalMs, 870);

  const start = computeSnapToVideoTransitionState(0, totalMs);
  const snapHold = computeSnapToVideoTransitionState(450, totalMs);
  const midFade = computeSnapToVideoTransitionState(690, totalMs);
  const end = computeSnapToVideoTransitionState(totalMs, totalMs);

  // Clean visibility during the finger-snap reaction
  assert.equal(start.stageOpacity, 1);
  assert.equal(snapHold.stageOpacity, 1);
  assert.equal(snapHold.stageScale, 1);
  assert.equal(snapHold.stageTranslateYPx, 0);

  // Smooth halfway dissolve right before direct cloud-to-video crossfade
  assert.ok(midFade.stageOpacity > 0.35 && midFade.stageOpacity < 0.65);
  assert.ok(midFade.stageScale < 1 && midFade.stageScale > 0.97);
  assert.ok(midFade.stageTranslateYPx < 0 && midFade.stageTranslateYPx > -6);

  // Clean 0 opacity at exact handoff to video
  assert.equal(end.stageOpacity, 0);
  assert.equal(end.stageScale, 0.97);
  assert.equal(end.stageTranslateYPx, -6);

  // Monotonic smoothness across the entire post-snap window
  let prevStage = 1;
  for (let ms = 0; ms <= totalMs; ms += 30) {
    const s = computeSnapToVideoTransitionState(ms, totalMs);
    assert.ok(s.stageOpacity <= prevStage + 0.0001);
    assert.ok(prevStage - s.stageOpacity <= 0.16, `Stage dissolve jump too steep at ${ms}ms`);
    prevStage = s.stageOpacity;
  }
});

