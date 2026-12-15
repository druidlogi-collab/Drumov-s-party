import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGE_SPRING,
  STEP_SPRING,
  MICRO_SPRING,
  MODAL_CARD_SPRING,
  SPLASH_TRANSITION_TIMING,
  computeSpringDampingRatio,
  getPageSlideVariants,
  getStepSlideVariants,
  normalizeMotionDirection,
} from './motionEngine';
import {
  QUESTIONNAIRE_SELECT_PEAK_GAIN,
  QUESTIONNAIRE_SELECT_HARMONIC_GAIN,
  QUESTIONNAIRE_CONFIRM_PEAK_GAIN,
  getQuestionnaireSelectSoundSpec,
  getQuestionnaireConfirmSoundSpec,
} from './soundEngine';

test('motionEngine springs are near critically damped for snappy, silky, bounce-free transitions', () => {
  const springs = [
    { name: 'PAGE_SPRING', cfg: PAGE_SPRING },
    { name: 'STEP_SPRING', cfg: STEP_SPRING },
    { name: 'MICRO_SPRING', cfg: MICRO_SPRING },
    { name: 'MODAL_CARD_SPRING', cfg: MODAL_CARD_SPRING },
  ];

  for (const { name, cfg } of springs) {
    assert.equal(cfg.type, 'spring', `${name} must use spring physics`);
    assert.ok(cfg.stiffness >= 400 && cfg.stiffness <= 700, `${name} stiffness should be snappy`);
    const zeta = computeSpringDampingRatio(cfg);
    assert.ok(
      zeta >= 0.85 && zeta <= 1.15,
      `${name} damping ratio ${zeta.toFixed(2)} must be near critically damped [0.85..1.15]`
    );
  }
});

test('motionEngine directional variants mirror forward and backward transitions cleanly', () => {
  assert.equal(normalizeMotionDirection('forward'), 1);
  assert.equal(normalizeMotionDirection(1), 1);
  assert.equal(normalizeMotionDirection('backward'), -1);
  assert.equal(normalizeMotionDirection(-1), -1);

  const pageFwd = getPageSlideVariants('forward');
  const pageBack = getPageSlideVariants('backward');
  assert.ok(pageFwd.initial.x > 0 && pageFwd.exit.x < 0);
  assert.ok(pageBack.initial.x < 0 && pageBack.exit.x > 0);
  assert.equal(pageFwd.animate.x, 0);
  assert.equal(pageFwd.animate.opacity, 1);

  const stepFwd = getStepSlideVariants(1);
  const stepBack = getStepSlideVariants(-1);
  assert.ok(stepFwd.initial.x > 0 && stepFwd.exit.x < 0);
  assert.ok(stepBack.initial.x < 0 && stepBack.exit.x > 0);
  assert.equal(stepFwd.animate.x, 0);
});

test('SPLASH_TRANSITION_TIMING adds +2s hold on start screen and completes all soft crossfade layers before unmount', () => {
  assert.equal(SPLASH_TRANSITION_TIMING.holdDurationMs, 5900);
  assert.equal(
    SPLASH_TRANSITION_TIMING.hideAtMs,
    SPLASH_TRANSITION_TIMING.holdDurationMs + SPLASH_TRANSITION_TIMING.exitTotalDurationMs
  );

  // Emblem melts first, cloud backdrop dissolves smoothly, first page floats in while veil parts
  assert.ok(SPLASH_TRANSITION_TIMING.backdropFadeDelayMs > 0);
  assert.ok(
    SPLASH_TRANSITION_TIMING.mainPageEnterDelayMs >= SPLASH_TRANSITION_TIMING.backdropFadeDelayMs
  );

  const backdropFinish =
    SPLASH_TRANSITION_TIMING.backdropFadeDelayMs + SPLASH_TRANSITION_TIMING.backdropFadeDurationMs;
  const mainPageFinish =
    SPLASH_TRANSITION_TIMING.mainPageEnterDelayMs +
    SPLASH_TRANSITION_TIMING.mainPageEnterDurationMs;

  assert.ok(
    backdropFinish < SPLASH_TRANSITION_TIMING.exitTotalDurationMs,
    `Backdrop fade (${backdropFinish}ms) must finish before splash unmount (${SPLASH_TRANSITION_TIMING.exitTotalDurationMs}ms)`
  );
  assert.ok(
    mainPageFinish < SPLASH_TRANSITION_TIMING.exitTotalDurationMs,
    `First page entrance (${mainPageFinish}ms) must settle before splash unmount (${SPLASH_TRANSITION_TIMING.exitTotalDurationMs}ms)`
  );
});

test('questionnaire answer selection & confirmation sounds are soft, velvety, warmly filtered, and clearly audible', () => {
  assert.ok(
    QUESTIONNAIRE_SELECT_PEAK_GAIN >= 0.16 && QUESTIONNAIRE_SELECT_PEAK_GAIN <= 0.28,
    `Expected warm audible answer select gain in [0.16..0.28], got ${QUESTIONNAIRE_SELECT_PEAK_GAIN}`
  );
  assert.ok(
    QUESTIONNAIRE_SELECT_HARMONIC_GAIN >= 0.03 && QUESTIONNAIRE_SELECT_HARMONIC_GAIN <= 0.08,
    `Expected soft harmonic halo gain in [0.03..0.08], got ${QUESTIONNAIRE_SELECT_HARMONIC_GAIN}`
  );
  assert.ok(
    QUESTIONNAIRE_CONFIRM_PEAK_GAIN >= 0.16 && QUESTIONNAIRE_CONFIRM_PEAK_GAIN <= 0.26,
    `Expected warm audible confirm chime gain in [0.16..0.26], got ${QUESTIONNAIRE_CONFIRM_PEAK_GAIN}`
  );

  for (let i = 0; i < 6; i++) {
    const selectVoices = getQuestionnaireSelectSoundSpec(i);
    assert.equal(selectVoices.length, 3, 'selection sound uses warm bass + primary + subtle fifth halo');
    for (const v of selectVoices) {
      assert.ok(v.attackSec >= 0.022, 'soft cushioned attack >= 22ms avoids harsh clicks');
      assert.ok(v.filterStartHz <= 1700 && v.filterEndHz < v.filterStartHz, 'warm lowpass sweep prevents shrillness');
      assert.ok(v.freqHz <= 1050, `frequency ${v.freqHz}Hz must stay in soft non-piercing register`);
    }
  }

  for (let s = 0; s < 4; s++) {
    const confirmVoices = getQuestionnaireConfirmSoundSpec(s);
    assert.equal(confirmVoices.length, 4, 'confirm chime uses warm bass + 2-note ascending cadence + halo');
    // Ascending two-note melodic cadence
    assert.ok(confirmVoices[2].freqHz > confirmVoices[1].freqHz, 'confirm cadence must ascend gently');
    assert.ok(confirmVoices[2].delaySec > 0.04 && confirmVoices[2].delaySec < 0.09, 'graceful arpeggio spacing');
    for (const v of confirmVoices) {
      assert.ok(v.attackSec >= 0.024, 'confirm chime attack must be plush and click-free');
      assert.ok(v.filterStartHz <= 1750 && v.filterEndHz < v.filterStartHz, 'lowpass warmth sweep required');
      assert.ok(v.durationSec >= 0.4, 'graceful velvet decay tail');
    }
  }
});
