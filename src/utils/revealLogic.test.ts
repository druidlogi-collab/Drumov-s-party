import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOppositeRevealColor,
  getRevealPresentation,
  buildSuspenseSchedule,
  computeRouletteTargetAngle,
  getSectorColorAtAngle,
  computeRouletteProgressAngle,
  validateQuestionnaireInput,
  createQuestionnaireRecord,
  computeCabinetStats,
  POETIC_WISH_PRESETS,
} from './revealLogic';

test('matching-color rule for Drumov family: girl shows МАЛЫШКА ДРУМОВА on pink, boy shows МАЛЫШ ДРУМОВ on blue with 7s hold', () => {
  assert.equal(getOppositeRevealColor('girl'), 'pink');
  assert.equal(getOppositeRevealColor('boy'), 'blue');

  const girlReveal = getRevealPresentation('girl');
  assert.equal(girlReveal.finalBackgroundColor, 'pink');
  assert.equal(girlReveal.headlineRu, 'МАЛЫШКА ДРУМОВА');
  assert.equal(girlReveal.pureColorHoldSeconds, 7);

  const boyReveal = getRevealPresentation('boy');
  assert.equal(boyReveal.finalBackgroundColor, 'blue');
  assert.equal(boyReveal.headlineRu, 'МАЛЫШ ДРУМОВ');
  assert.equal(boyReveal.pureColorHoldSeconds, 7);
});

test('natural continuous roulette physics accurately stops strictly BETWEEN sectors and deduplicates questionnaires keeping the original', async () => {
  const {
    isSplitGenderVignette,
    formatVignetteBabyTitle,
    isAngleBetweenSectors,
    deduplicateQuestionnairesKeepOriginal,
    computeRoulettePointerDeflection,
    computeRoulettePointerFlexSkew,
    computeRouletteStageState,
    ROULETTE_DURATION_MS,
    ROULETTE_FINAL_PEG_HIT_PROGRESS,
    ROULETTE_SPLIT_LOCK_PROGRESS,
    ROULETTE_POST_STOP_HOLD_MS,
    ROULETTE_POST_STOP_FADE_LEAD_MS,
  } = await import('./revealLogic');

  // Target angles land strictly on the 22.5° + k * 45° boundary line BETWEEN pink and blue sectors
  const pinkTarget = computeRouletteTargetAngle('pink', 18);
  assert.equal(pinkTarget, 18 * 360 + 202.5);
  assert.equal(pinkTarget % 45, 22.5, 'Must land strictly on a 22.5° boundary between sectors');
  assert.equal(isAngleBetweenSectors(pinkTarget), true);
  // Sector approaching 202.5° clockwise (and sitting to the right of the peg) is Pink (Girl) so the bend teases Girl ("прям вот-вот и укажет на девочку")
  assert.equal(getSectorColorAtAngle(pinkTarget - 6), 'pink');

  const blueTarget = computeRouletteTargetAngle('blue', 18);
  assert.equal(blueTarget, 18 * 360 + 247.5);
  assert.equal(blueTarget % 45, 22.5, 'Must land strictly on a 22.5° boundary between sectors');
  assert.equal(isAngleBetweenSectors(blueTarget), true);
  assert.equal(getSectorColorAtAngle(blueTarget - 6), 'blue');

  // Smooth continuous progression
  const angleAtZero = computeRouletteProgressAngle(0, 0, pinkTarget);
  assert.equal(angleAtZero, 0);

  const angleAtHalf = computeRouletteProgressAngle(0.5, 0, pinkTarget);
  assert.ok(angleAtHalf > pinkTarget * 0.75, 'Physical ease-out should complete most rotation early');

  assert.equal(ROULETTE_DURATION_MS, 19100);
  const pegContactPhaseMs = (1 - ROULETTE_FINAL_PEG_HIT_PROGRESS) * ROULETTE_DURATION_MS;
  assert.ok(
    pegContactPhaseMs >= 5550 && pegContactPhaseMs <= 5750,
    `Final-peg bending & settle phase should be prolonged by +1.5s (~5635ms), got ${pegContactPhaseMs.toFixed(1)}ms`
  );

  const angleAtPeakTease = computeRouletteProgressAngle(0.86, 0, pinkTarget);
  assert.ok(
    angleAtPeakTease - pinkTarget >= 7.0,
    `Wheel should push deeply (+7.0°+) past final peg edge as if about to cross onto Boy, got +${(angleAtPeakTease - pinkTarget).toFixed(2)}°`
  );

  const angleAtEnd = computeRouletteProgressAngle(1, 0, pinkTarget);
  assert.equal(angleAtEnd, pinkTarget);

  // Final peg strike bends the pointer steeply (-35°..-38.5°) with deeper blade skew as if about to snap onto Boy, then springs back to 0°
  const bendOnHit = computeRoulettePointerDeflection(pinkTarget, 0.86);
  const skewOnHit = computeRoulettePointerFlexSkew(pinkTarget, 0.86);
  assert.ok(bendOnHit <= -35, `Expected steep near-crossover bend (<= -35°) around p=0.86, got ${bendOnHit}`);
  assert.ok(skewOnHit >= 9.0, `Expected deeper flexible blade skew (>= 9°) on final peg strain, got ${skewOnHit}`);
  assert.equal(computeRoulettePointerDeflection(pinkTarget, 1), 0);
  assert.equal(computeRoulettePointerFlexSkew(pinkTarget, 1), 0);

  // Stage helper aligns teased glow color with Pink (Girl) during edge tease, then unlocks blue-pink split at ROULETTE_SPLIT_LOCK_PROGRESS
  const stageHold = computeRouletteStageState(0.84, angleAtPeakTease, 'pink');
  assert.equal(stageHold.liveSectorColor, 'pink');
  assert.equal(stageHold.isFinalPegHold, true);
  assert.equal(stageHold.isSplitLocked, false);
  assert.ok(stageHold.glowIntensity > 0.5);

  const stageLocked = computeRouletteStageState(ROULETTE_SPLIT_LOCK_PROGRESS, pinkTarget, 'pink');
  assert.equal(stageLocked.isSplitLocked, true);
  assert.equal(stageLocked.liveSectorColor, 'pink');
  assert.equal(ROULETTE_POST_STOP_HOLD_MS, 1750);
  assert.equal(ROULETTE_POST_STOP_HOLD_MS - ROULETTE_POST_STOP_FADE_LEAD_MS, 1390);

  // Check C^1 continuity across entire final peg approach, prolonged deep bend & settle (progress 0.63 -> 1.0): no sudden angle jumps
  let prevA = computeRouletteProgressAngle(0.63, 0, pinkTarget);
  let prevD = computeRoulettePointerDeflection(prevA, 0.63);
  for (let p = 0.632; p <= 1.0001; p += 0.002) {
    const curA = computeRouletteProgressAngle(p, 0, pinkTarget);
    const curD = computeRoulettePointerDeflection(curA, p);
    assert.ok(Math.abs(curA - prevA) < 1.2, `Wheel angle jump too large at p=${p.toFixed(3)}: ${prevA} -> ${curA}`);
    assert.ok(Math.abs(curD - prevD) < 2.2, `Pointer deflection jump too large at p=${p.toFixed(3)}: ${prevD} -> ${curD}`);
    prevA = curA;
    prevD = curD;
  }

  // Smooth continuous progression with prolonged dramatic deceleration across final 15 pegs
  const sixteenSpinTarget = computeRouletteTargetAngle('pink', 16);
  const findPegStrikeMs = (pegAngle: number): number => {
    let lo = 0;
    let hi = ROULETTE_FINAL_PEG_HIT_PROGRESS;
    for (let iter = 0; iter < 45; iter += 1) {
      const mid = (lo + hi) * 0.5;
      if (computeRouletteProgressAngle(mid, 0, sixteenSpinTarget) < pegAngle) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return ((lo + hi) * 0.5) * ROULETTE_DURATION_MS;
  };
  const finalPegIntervals: number[] = [];
  for (let k = 15; k >= 1; k -= 1) {
    const startPeg = sixteenSpinTarget - k * 45;
    const endPeg = sixteenSpinTarget - (k - 1) * 45;
    finalPegIntervals.push(findPegStrikeMs(endPeg) - findPegStrikeMs(startPeg));
  }
  for (let i = 1; i < finalPegIntervals.length; i += 1) {
    assert.ok(
      finalPegIntervals[i] > finalPegIntervals[i - 1],
      `Final peg interval ${i} (${finalPegIntervals[i].toFixed(1)}ms) must be strictly slower than previous (${finalPegIntervals[i - 1].toFixed(1)}ms)`
    );
  }
  assert.ok(
    finalPegIntervals[finalPegIntervals.length - 1] >= 2000,
    `Final Pink approach sector should crawl slowly >= 2000ms for high suspense, got ${finalPegIntervals[finalPegIntervals.length - 1].toFixed(1)}ms`
  );

  // Deduplicate completed questionnaires by id while preserving cross-device submissions
  const originalQ = createQuestionnaireRecord(
    {
      parentName: 'Иван Друмов',
      relation: 'Папа',
      gender: 'boy',
      babyName: 'Максим Друмов',
      eyeColor: 'Б) Папы',
      hairColor: 'Б) Папины',
      noseShape: 'Б) Папа',
      resemblance: 'Б) На папу 💙',
      gait: 'Б) Папа — энергия и упрямство',
      character: 'Б) Весёлый непоседа 😄',
      cuteTraits: ['Папина улыбка'],
      familyWish: 'Ждём тебя, сынок!',
      guestPhotoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
    },
    'dev_1',
    'q_original',
    '2026-10-30T10:00:00.000Z'
  );
  const duplicateSameIdLaterQ = createQuestionnaireRecord(
    {
      parentName: 'Иван Друмов',
      relation: 'Папа',
      gender: 'girl',
      babyName: 'Алиса Друмова',
      eyeColor: 'А) Мамы',
      hairColor: 'А) Мамины',
      noseShape: 'А) Мама',
      resemblance: 'А) На маму ❤️',
      gait: 'А) Мама — нежность и спокойствие',
      character: 'А) Спокойный ангелочек 😇',
      cuteTraits: ['Мамина улыбка'],
      familyWish: 'Повторная отправка той же анкеты',
      guestPhotoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
    },
    'dev_1',
    'q_original',
    '2026-10-30T11:30:00.000Z'
  );
  const dedupResult = deduplicateQuestionnairesKeepOriginal([duplicateSameIdLaterQ, originalQ]);
  assert.equal(dedupResult.kept.length, 1);
  assert.equal(dedupResult.kept[0].id, 'q_original', 'Must keep the initial/original questionnaire');
  assert.equal(dedupResult.kept[0].babyName, 'Максим Друмов');

  // Two different devices submitting with the same relation/name must BOTH be preserved
  const anotherDeviceQ = createQuestionnaireRecord(
    {
      parentName: 'Иван Друмов',
      relation: 'Дедушка',
      gender: 'girl',
      babyName: 'София Друмова',
      eyeColor: 'А) Мамы',
      hairColor: 'А) Мамины',
      noseShape: 'А) Мама',
      resemblance: 'А) На маму ❤️',
      gait: 'А) Мама — нежность и спокойствие',
      character: 'А) Спокойный ангелочек 😇',
      cuteTraits: ['Мамина улыбка'],
      familyWish: 'С другого устройства!',
    },
    'dev_2',
    'q_other_device',
    '2026-10-30T12:00:00.000Z'
  );
  const multiDeviceResult = deduplicateQuestionnairesKeepOriginal([anotherDeviceQ, originalQ]);
  assert.equal(multiDeviceResult.kept.length, 2, 'Must keep both cross-device questionnaires');

  // Verify Prediction Book PIN 1501
  const { PREDICTION_BOOK_PIN_CODE, verifyPredictionBookPin } = await import('./revealLogic');
  assert.equal(PREDICTION_BOOK_PIN_CODE, '1501');
  assert.equal(verifyPredictionBookPin('1501'), true);
  assert.equal(verifyPredictionBookPin(' 1501 '), true);
  assert.equal(verifyPredictionBookPin('4010'), false);

  // Split-gender dual vignette helpers
  assert.equal(isSplitGenderVignette(undefined), false);
  assert.equal(isSplitGenderVignette(['boy', 'boy']), false);
  assert.equal(isSplitGenderVignette(['girl', 'girl']), false);
  assert.equal(isSplitGenderVignette(['boy', 'girl']), true);
  assert.equal(isSplitGenderVignette(['girl', 'boy']), true);

  assert.equal(formatVignetteBabyTitle('boy', ['boy', 'girl'], true), 'МАЛЫШ(КА) ДРУМОВ(А)');
  assert.equal(formatVignetteBabyTitle('girl', ['girl', 'boy'], true), 'МАЛЫШ(КА) ДРУМОВ(А)');
  assert.equal(formatVignetteBabyTitle('boy', ['boy', 'boy'], true), 'МАЛЫШ ДРУМОВ ★');
  assert.equal(formatVignetteBabyTitle('girl', ['girl', 'girl'], true), 'МАЛЫШКА ДРУМОВА ♛');
});

test('suspense roulette schedule alternates pink and blue and strictly decelerates (+7s longer wheel)', () => {
  const scheduleGirl = buildSuspenseSchedule('girl');
  assert.ok(scheduleGirl.length >= 18);

  for (let i = 1; i < scheduleGirl.length; i++) {
    assert.ok(
      scheduleGirl[i].durationMs > scheduleGirl[i - 1].durationMs,
      `Step ${i} (${scheduleGirl[i].durationMs}ms) should be slower than step ${i - 1} (${scheduleGirl[i - 1].durationMs}ms)`
    );
    assert.notEqual(scheduleGirl[i].color, scheduleGirl[i - 1].color);
    assert.ok(scheduleGirl[i].wheelAngleDeg > scheduleGirl[i - 1].wheelAngleDeg);
  }

  assert.equal(scheduleGirl[0].tempoPhase, 'fast');
  assert.equal(scheduleGirl[scheduleGirl.length - 1].tempoPhase, 'slow');
  assert.equal(scheduleGirl[scheduleGirl.length - 1].color, 'blue');

  const scheduleBoy = buildSuspenseSchedule('boy');
  assert.equal(scheduleBoy[scheduleBoy.length - 1].color, 'pink');
});

test('poetic wish presets and questionnaire validation work accurately', () => {
  assert.equal(POETIC_WISH_PRESETS.length, 4);
  assert.equal(POETIC_WISH_PRESETS[3].title, 'Солнце и Радость');

  const invalid = validateQuestionnaireInput({
    parentName: '   ',
    gender: 'girl',
    babyName: '',
    eyeColor: 'А) Мамы',
    hairColor: 'А) Мамины',
    noseShape: 'А) Мама',
    resemblance: 'А) На маму ❤️',
    gait: 'А) Мама — нежность и спокойствие',
    character: 'А) Спокойный ангелочек 😇',
    cuteTraits: [],
    familyWish: 'Любим!',
  });

  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.parentName);
  assert.ok(invalid.errors.babyName);
  assert.ok(invalid.errors.cuteTraits);
  assert.ok(invalid.errors.guestPhotoDataUrl);

  const valid = validateQuestionnaireInput({
    parentName: 'Мама Настя',
    relation: 'Мама',
    gender: 'boy',
    babyName: 'Максим Друмов',
    eyeColor: 'Б) Папы',
    hairColor: 'А) Мамины',
    noseShape: 'В) Тот, кто чаще покупает подарки 😂',
    resemblance: 'В) 50/50 — смесь двух красавчиков 😂',
    gait: 'Б) Папа — энергия и упрямство',
    character: 'А) Спокойный ангелочек 😇',
    cuteTraits: ['Мамина лучезарная улыбка и нежные щёчки'],
    familyWish: POETIC_WISH_PRESETS[0].text,
    guestPhotoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
  });

  assert.equal(valid.valid, true);
  assert.equal(Object.keys(valid.errors).length, 0);
});

test('createQuestionnaireRecord sets matching finalBackgroundColor and computeCabinetStats aggregates accurately', () => {
  const rec1 = createQuestionnaireRecord(
    {
      parentName: 'Папа Друмов',
      relation: 'Папа',
      gender: 'girl',
      babyName: 'Алиса Друмова',
      eyeColor: 'А) Мамы',
      hairColor: 'А) Мамины',
      noseShape: 'А) Мама',
      resemblance: 'Б) На папу 💙',
      gait: 'А) Мама — нежность и спокойствие',
      character: 'А) Спокойный ангелочек 😇',
      cuteTraits: ['Ямочки', 'Реснички'],
      familyWish: 'Ждем!',
    },
    'user_123',
    'id_1',
    '2026-10-30T10:00:00.000Z'
  );

  assert.equal(rec1.finalBackgroundColor, 'pink');
  assert.equal(rec1.gender, 'girl');

  const stats = computeCabinetStats([rec1]);
  assert.equal(stats.totalCount, 1);
  assert.equal(stats.girlCount, 1);
  assert.equal(stats.boyCount, 0);
  assert.equal(stats.totalCuteTraitsSaved, 2);
});

test('organizer PIN 4010 verification and photo wish corner fields work accurately', async () => {
  const { verifyOrganizerPin, ADMIN_PIN_CODE, DEFAULT_ORGANIZER_CONFIG } = await import('./revealLogic');
  assert.equal(DEFAULT_ORGANIZER_CONFIG.secretGenderMode, 'girl');
  assert.equal(ADMIN_PIN_CODE, '4010');
  assert.equal(verifyOrganizerPin('4010'), true);
  assert.equal(verifyOrganizerPin(' 4010 '), true);
  assert.equal(verifyOrganizerPin('2026'), false);
  assert.equal(verifyOrganizerPin('0000'), false);

  const recWithPhoto = createQuestionnaireRecord({
    parentName: 'Тётя Наташа',
    gender: 'boy',
    babyName: 'Мирон',
    eyeColor: 'Б) Папы',
    hairColor: 'Б) Папины',
    noseShape: 'Б) Папа',
    resemblance: 'Б) На папу 💙',
    gait: 'Б) Папа — энергия и упрямство',
    character: 'А) Спокойный ангелочек 😇',
    cuteTraits: ['Ямочки'],
    familyWish: 'Счастья и улыбок!',
    guestPhotoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
    wishCorner: 'bottom-left',
  });

  assert.equal(recWithPhoto.guestPhotoDataUrl, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');
  assert.equal(recWithPhoto.wishCorner, 'bottom-left');
});

test('exact 10 numbered questions (1-10) options and guest arrival check-in work accurately', async () => {
  const {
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
    MAMA_THREE_TRAITS,
    PAPA_THREE_TRAITS,
    CUTE_TRAITS_OPTIONS,
    INITIAL_DEMO_QUESTIONNAIRES,
    toggleQuestionnaireArrival,
    computeBabyAppearanceProfile,
  } = await import('./revealLogic');

  assert.equal(RELATION_OPTIONS.includes('Крёстные'), false);
  assert.equal(MAMA_THREE_TRAITS.length, 3);
  assert.equal(PAPA_THREE_TRAITS.length, 3);
  assert.equal(MAMA_THREE_TRAITS[0].stickerKind, 'eye_mama');
  assert.equal(PAPA_THREE_TRAITS[0].stickerKind, 'eye_papa');

  for (const trait of [...MAMA_THREE_TRAITS, ...PAPA_THREE_TRAITS]) {
    assert.equal('title' in trait, false);
    assert.equal('subtitle' in trait, false);
  }
  for (const opt of CUTE_TRAITS_OPTIONS) {
    assert.equal(opt.toLowerCase().includes('ямоч'), false);
    assert.equal(opt.toLowerCase().includes('родинк'), false);
  }

  for (const item of INITIAL_DEMO_QUESTIONNAIRES) {
    assert.equal(item.guestPhotoDataUrl, undefined);
  }

  // Verify expanded baby appearance algorithm (computeBabyAppearanceProfile)
  const girlMamaProfile = computeBabyAppearanceProfile({
    gender: 'girl',
    resemblance: 'А) На маму ❤️',
    eyeColor: 'А) Мамы',
    hairColor: 'А) Мамины',
    noseChoice: 'А) Мамин',
    smileChoice: 'А) Мамину',
  });
  assert.equal(girlMamaProfile.eyeTrait.variant, 'mama_brown_almond');
  assert.equal(girlMamaProfile.noseTrait.variant, 'mama_neat');
  assert.equal(girlMamaProfile.faceOval.variant, 'mama_soft_oval');
  assert.equal(girlMamaProfile.hairTrait.style, 'mama_sleek');
  assert.equal(girlMamaProfile.uniqueGenderCharacteristics.length, 2);

  const boyPapaProfile = computeBabyAppearanceProfile({
    gender: 'boy',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'Б) Папы',
    hairColor: 'Б) Папины',
    noseChoice: 'Б) Папин',
    smileChoice: 'Б) Папину',
  });
  assert.equal(boyPapaProfile.eyeTrait.variant, 'papa_grey_green');
  assert.equal(boyPapaProfile.noseTrait.variant, 'papa_sculpted');
  assert.equal(boyPapaProfile.faceOval.variant, 'papa_strong_chin');
  assert.equal(boyPapaProfile.hairTrait.style, 'papa_crop');
  assert.equal(boyPapaProfile.uniqueGenderCharacteristics.length, 2);

  const blendProfile = computeBabyAppearanceProfile({
    gender: 'girl',
    resemblance: 'В) 50/50 — смесь двух красавчиков 😂',
    eyeColor: 'В) Хамелеон (меняют оттенок!) ✨',
    hairColor: 'В) Как у дедушки 😂',
    noseChoice: 'В) Свой собственный — маленькая кнопочка! 🥰',
    smileChoice: 'В) Самую очаровательную!',
  });
  assert.equal(blendProfile.eyeTrait.variant, 'blend_hazel_emerald');
  assert.equal(blendProfile.noseTrait.variant, 'button_blend');
  assert.equal(blendProfile.faceOval.variant, 'balanced_infant');
  assert.equal(blendProfile.hairTrait.style, 'curly_blend');
  assert.equal(blendProfile.hairTrait.genderAdaptedStyle, 'girl_curly_blend');

  // Verify girl with all Papa's traits is feminized (soft waves, pastel bow, feminine arched brows in Papa's shade, rosy Papa smile, pink palette)
  // INCLUDING when the guest selected 'boy' in the questionnaire and a girl is revealed (actualGender: 'girl')
  const girlPapaProfile = computeBabyAppearanceProfile({
    gender: 'boy',
    actualGender: 'girl',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'Б) Папы',
    hairColor: 'Б) Папины',
    noseChoice: 'Б) Папин',
    smileChoice: 'Б) Папину',
  });
  assert.equal(girlPapaProfile.gender, 'girl');
  assert.equal(girlPapaProfile.colorPalette, 'pink');
  assert.equal(girlPapaProfile.isCrossGenderAdapted, true);
  assert.equal(girlPapaProfile.hairTrait.style, 'papa_crop');
  assert.equal(girlPapaProfile.hairTrait.genderAdaptedStyle, 'girl_papa_soft_waves');
  assert.equal(girlPapaProfile.hairTrait.hasPastelBow, true);
  assert.equal(girlPapaProfile.browTrait.variant, 'papa_soft_feminine');
  assert.equal(girlPapaProfile.smileTrait.variant, 'papa_feminine_rosy');
  assert.equal(girlPapaProfile.eyeTrait.variant, 'papa_grey_green');

  // Verify boy with all Mama's traits has boyish crown-lock hair, no bow, boyish arched brows, and blue palette
  // INCLUDING when the guest selected 'girl' in the questionnaire and a boy is revealed (actualGender: 'boy')
  const boyMamaProfile = computeBabyAppearanceProfile({
    gender: 'girl',
    actualGender: 'boy',
    resemblance: 'А) На маму ❤️',
    eyeColor: 'А) Мамы',
    hairColor: 'А) Мамины',
    noseChoice: 'А) Мамин',
    smileChoice: 'А) Мамину',
  });
  assert.equal(boyMamaProfile.gender, 'boy');
  assert.equal(boyMamaProfile.colorPalette, 'blue');
  assert.equal(boyMamaProfile.isCrossGenderAdapted, true);
  assert.equal(boyMamaProfile.hairTrait.style, 'mama_sleek');
  assert.equal(boyMamaProfile.hairTrait.genderAdaptedStyle, 'boy_mama_locks');
  assert.equal(boyMamaProfile.hairTrait.hasPastelBow, false);
  assert.equal(boyMamaProfile.browTrait.variant, 'mama_boyish_arch');
  assert.equal(boyMamaProfile.eyeTrait.variant, 'mama_brown_almond');

  // Verify mixed traits (Papa resemblance + Chameleon eyes + Grandfather curls + Button nose + Charming dimples)
  const boyMixedProfile = computeBabyAppearanceProfile({
    gender: 'boy',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'В) Хамелеон (меняют оттенок!) ✨',
    hairColor: 'В) Как у дедушки 😂',
    noseChoice: 'В) Свой собственный — маленькая кнопочка! 🥰',
    smileChoice: 'В) Самую очаровательную!',
  });
  assert.equal(boyMixedProfile.eyeTrait.variant, 'blend_hazel_emerald');
  assert.equal(boyMixedProfile.hairTrait.genderAdaptedStyle, 'boy_curly_crop');
  assert.equal(boyMixedProfile.noseTrait.variant, 'button_blend');
  assert.equal(boyMixedProfile.smileTrait.hasCharmingDimples, true);

  const {
    BACKGROUND_BGM_PLAYBACK_RATE,
    soundEngine,
    computeRoulettePegSoundParams,
    ROULETTE_SOUND_CUE_SPECS,
  } = await import('./soundEngine');
  assert.equal(BACKGROUND_BGM_PLAYBACK_RATE, 0.98);
  assert.equal(soundEngine.hasActivatedBackgroundMusic(), false);
  soundEngine.activateBackgroundMusicAfterRelation();
  assert.equal(soundEngine.hasActivatedBackgroundMusic(), true);
  assert.equal(soundEngine.isBackgroundPaused(), false);
  soundEngine.setBackgroundPaused(true);
  assert.equal(soundEngine.isBackgroundPaused(), true);
  soundEngine.activateBackgroundMusicAfterRelation();
  assert.equal(soundEngine.isBackgroundPaused(), true, 'User background pause must not be overridden on relation click');
  soundEngine.setBackgroundPaused(false);
  assert.equal(soundEngine.isBackgroundPaused(), false);

  // Verify velocity-aware roulette peg sound curves & suspense cue timings
  const fastClick = computeRoulettePegSoundParams(0.1, 'pink');
  const slowClick = computeRoulettePegSoundParams(0.75, 'pink');
  assert.ok(fastClick.transientFreqHz > slowClick.transientFreqHz, 'Fast ticks should be brighter than heavy slow clacks');
  assert.ok(slowClick.bodyDurationSec > fastClick.bodyDurationSec, 'Slow pegs should ring slightly longer');
  assert.equal(fastClick.heartbeatMix, 0);
  assert.ok(slowClick.heartbeatMix > 0.8, 'Slow final pegs should layer subtle acoustic heartbeat thump');
  assert.ok(
    ROULETTE_SOUND_CUE_SPECS.finalPegHitProgress < ROULETTE_SOUND_CUE_SPECS.suspenseSwellProgress &&
      ROULETTE_SOUND_CUE_SPECS.suspenseSwellProgress < ROULETTE_SOUND_CUE_SPECS.splitLockProgress
  );
  assert.ok(
    ROULETTE_SOUND_CUE_SPECS.suspenseRumbleDurationSec >= 3.9,
    'Rising suspense rumble should span the prolonged +1.5s bending strain'
  );
  assert.ok(
    ROULETTE_SOUND_CUE_SPECS.suspenseRumbleFreqRangeHz[1] >
      ROULETTE_SOUND_CUE_SPECS.suspenseRumbleFreqRangeHz[0],
    'Rising suspense rumble must climb upward in frequency'
  );
  assert.equal(ROULETTE_SOUND_CUE_SPECS.suspenseHeartbeatOffsetsSec.length, 6);

  // Verify Questions 1-10 exact options
  assert.deepEqual(RESEMBLANCE_OPTIONS, [
    'А) На маму 💗',
    'Б) На папу 💙',
    'В) 50/50 — смесь двух красавчиков 😂',
  ]);
  assert.deepEqual(EYE_COLOR_OPTIONS, [
    'А) Мамы 💗',
    'Б) Папы 💙',
    'В) Хамелеон (меняют оттенок!) ✨',
  ]);
  assert.deepEqual(HAIR_COLOR_OPTIONS, [
    'А) Мамины 💗',
    'Б) Папины 💙',
    'В) Как у дедушки 😂',
  ]);
  assert.deepEqual(GAIT_OPTIONS, [
    'А) Мамин 💗',
    'Б) Папин 💙',
    'В) Свой собственный — маленькая кнопочка! 🥰',
  ]);
  assert.deepEqual(NOSE_SHAPE_OPTIONS, [
    'А) Мама 💗',
    'Б) Папа 💙',
    'В) Тот, кто чаще покупает подарки 😂🎁',
  ]);
  assert.deepEqual(SLEEP_OPTIONS, [
    'А) На маму 💗',
    'Б) На папу 💙',
    'В) На обоих! 🙈😂',
  ]);
  assert.deepEqual(HUMOR_OPTIONS, [
    'А) Мамину 💗',
    'Б) Папину 💙',
    'В) Самую очаровательную! 😍✨',
  ]);
  assert.deepEqual(APPETITE_OPTIONS, [
    'А) Мама 💗',
    'Б) Папа 💙',
    'В) Бабушки и дедушки! 🍬😂',
  ]);
  assert.deepEqual(CHARACTER_OPTIONS, [
    'А) Спокойный ангелочек 😇',
    'Б) Маленький ураган 🌪️',
    'В) Ангелочек только во сне 😂💤',
  ]);
  assert.deepEqual(FIRST_WORD_OPTIONS, [
    'А) Мама 💗',
    'Б) Папа 💙',
    'В) Дай 🤲😂',
    'Г) Ам-ам 🍼😋',
    'Д) Нет 😎',
    'Е) Пиво 🍺😂',
    'Ж) Биби 🚗💨',
  ]);

  // Verify guest arrival check-in toggle and stats
  const initialStats = computeCabinetStats(INITIAL_DEMO_QUESTIONNAIRES);
  assert.equal(initialStats.arrivedCount, 2);

  const toggled = toggleQuestionnaireArrival(
    INITIAL_DEMO_QUESTIONNAIRES,
    'demo_drumov_papa'
  );
  const updatedStats = computeCabinetStats(toggled);
  assert.equal(updatedStats.arrivedCount, 3);

  // Verify formatGuestSignature prevents duplicate relations like "Мама мама Настя" or "Мама Настя · Мама"
  const {
    formatGuestSignature,
    formatVignetteSignature,
    formatAnsweringTurnLabel,
    getRelationParticipantSlots,
    isPairRelation,
    resolveParticipantNames,
    combinePairAnswer,
    combinePairBabyNames,
  } = await import('./revealLogic');

  assert.deepEqual(RELATION_OPTIONS, [
    'Папа и Мама',
    'Дедушка и Бабушка',
    'Дядя и Тетя',
    'Друзья семьи',
    'Друг семьи',
    'Папа',
    'Мама',
    'Дедушка',
    'Бабушка',
    'Дядя',
    'Тетя',
  ]);

  assert.equal(formatGuestSignature('Мама Настя', 'Мама'), 'Мама Настя');
  assert.equal(formatGuestSignature('Мама мама Настя', 'Мама'), 'Мама Настя');
  assert.equal(formatGuestSignature('Настя', 'Мама'), 'Мама Настя');
  assert.equal(formatGuestSignature('Мама', 'Мама'), 'Мама');
  assert.equal(formatGuestSignature('Папа Дима', 'Папа'), 'Папа Дима');
  assert.equal(formatGuestSignature('Виктор', 'Папа'), 'Папа Виктор');
  assert.equal(formatGuestSignature('Тётя Наташа', 'Тётя'), 'Тётя Наташа');
  assert.equal(formatGuestSignature('Наташа', 'Тетя'), 'Тетя Наташа');
  assert.equal(formatGuestSignature('Дядя Саша', 'Дядя'), 'Дядя Саша');
  assert.equal(formatGuestSignature('Саша', 'Дядя'), 'Дядя Саша');

  // Verify vignette signature formatting: role ONLY (no name) for family relations,
  // and names in parentheses for "Друзья семьи (Имя1 и Имя2)" and "Друг семьи (Имя)"
  assert.equal(formatVignetteSignature('Виктор и Настя', 'Папа и Мама'), 'Папа и Мама');
  assert.equal(formatVignetteSignature('Коля и Оля', 'Дедушка и Бабушка'), 'Дедушка и Бабушка');
  assert.equal(formatVignetteSignature('Юра и Наташа', 'Дядя и Тетя'), 'Дядя и Тетя');
  assert.equal(formatVignetteSignature('Дима и Катя', 'Друзья семьи'), 'Друзья семьи (Дима и Катя)');
  assert.equal(formatVignetteSignature('Дима', 'Друг семьи'), 'Друг семьи (Дима)');
  assert.equal(formatVignetteSignature('Катя', 'Подруга семьи'), 'Подруга семьи (Катя)');
  assert.equal(formatVignetteSignature('Настя', 'Мама'), 'Мама');
  assert.equal(formatVignetteSignature('Виктор', 'Папа'), 'Папа');
  assert.equal(formatVignetteSignature('Коля', 'Дедушка'), 'Дедушка');
  assert.equal(formatVignetteSignature('Оля', 'Бабушка'), 'Бабушка');
  assert.equal(formatVignetteSignature('Саша', 'Дядя'), 'Дядя');
  assert.equal(formatVignetteSignature('Наташа', 'Тетя'), 'Тетя');

  // Verify intuition accuracy statistics in computeCabinetStats
  const statsForBoy = computeCabinetStats(INITIAL_DEMO_QUESTIONNAIRES, 'boy');
  assert.equal(statsForBoy.totalCount, 4);
  assert.equal(statsForBoy.boyCount, 2);
  assert.equal(statsForBoy.girlCount, 2);
  assert.equal(statsForBoy.guessedCount, 2);
  assert.equal(statsForBoy.notGuessedCount, 2);
  assert.equal(statsForBoy.guessedPercent, 50);
  assert.equal(statsForBoy.boyPercent, 50);
  assert.equal(statsForBoy.girlPercent, 50);
  assert.equal(statsForBoy.guessedNames.length, 2);
  assert.equal(statsForBoy.notGuessedNames.length, 2);

  // Verify slot configurations (top blue row, bottom pink row for pairs)
  assert.deepEqual(getRelationParticipantSlots('Папа и Мама'), [
    { roleLabel: 'Папа', placeholder: 'Имя папы', colorTheme: 'blue' },
    { roleLabel: 'Мама', placeholder: 'Имя мамы', colorTheme: 'pink' },
  ]);
  assert.deepEqual(getRelationParticipantSlots('Дедушка и Бабушка'), [
    { roleLabel: 'Дедушка', placeholder: 'Имя дедушки', colorTheme: 'blue' },
    { roleLabel: 'Бабушка', placeholder: 'Имя бабушки', colorTheme: 'pink' },
  ]);
  assert.deepEqual(getRelationParticipantSlots('Дядя и Тетя'), [
    { roleLabel: 'Дядя', placeholder: 'Имя дяди', colorTheme: 'blue' },
    { roleLabel: 'Тетя', placeholder: 'Имя тети', colorTheme: 'pink' },
  ]);
  assert.deepEqual(getRelationParticipantSlots('Друзья семьи'), [
    { roleLabel: 'Друг семьи', placeholder: 'Имя друга семьи', colorTheme: 'blue' },
    { roleLabel: 'Подруга семьи', placeholder: 'Имя подруги семьи', colorTheme: 'pink' },
  ]);
  assert.deepEqual(getRelationParticipantSlots('Друг семьи'), [
    { roleLabel: 'Друг семьи', placeholder: 'Имя друга семьи', colorTheme: 'blue' },
  ]);
  assert.deepEqual(getRelationParticipantSlots('Мама'), [
    { roleLabel: 'Мама', placeholder: 'Имя мамы', colorTheme: 'pink' },
  ]);

  // Verify answering turn label ("Папа (Виктор)", "Мама (Настя)")
  assert.equal(formatAnsweringTurnLabel('Папа', 'Виктор'), 'Папа (Виктор)');
  assert.equal(formatAnsweringTurnLabel('Мама', 'Настя'), 'Мама (Настя)');
  assert.equal(formatAnsweringTurnLabel('Друг семьи', 'Дима'), 'Друг семьи (Дима)');
  assert.equal(formatAnsweringTurnLabel('Подруга семьи', 'Катя'), 'Подруга семьи (Катя)');

  // Verify pair relation detection and participant name resolution
  assert.equal(isPairRelation('Папа и Мама'), true);
  assert.equal(isPairRelation('Дедушка и Бабушка'), true);
  assert.equal(isPairRelation('Дядя и Тетя'), true);
  assert.equal(isPairRelation('Друзья семьи'), true);
  assert.equal(isPairRelation('Друг семьи'), false);
  assert.equal(isPairRelation('Мама'), false);

  assert.deepEqual(
    resolveParticipantNames('Коля', 'Дедушка и Бабушка', 'Оля'),
    ['Коля', 'Оля']
  );
  assert.deepEqual(
    resolveParticipantNames('Виктор', 'Папа и Мама', 'Настя'),
    ['Виктор', 'Настя']
  );
  assert.deepEqual(
    resolveParticipantNames('Дима', 'Друзья семьи', 'Катя'),
    ['Дима', 'Катя']
  );
  assert.deepEqual(
    resolveParticipantNames('Дима', 'Друг семьи'),
    ['Дима']
  );

  // Verify combinePairAnswer and combinePairBabyNames
  assert.equal(
    combinePairAnswer('Оля', 'А) На маму ❤️', 'Коля', 'А) На маму ❤️'),
    'А) На маму ❤️'
  );
  assert.equal(
    combinePairAnswer('Оля', 'А) На маму ❤️', 'Коля', 'Б) На папу 💙'),
    'Оля: А) На маму ❤️ / Коля: Б) На папу 💙'
  );
  assert.equal(combinePairBabyNames('Ева', 'Ева'), 'Ева');
  assert.equal(combinePairBabyNames('Ева', 'Матвей'), 'Ева / Матвей');

  // Verify computeBabyAppearanceProfile blends harmoniously when pair answers pick opposite parents
  const pairSplitProfile = computeBabyAppearanceProfile({
    gender: 'girl',
    resemblance: 'Оля: А) На маму ❤️ / Коля: Б) На папу 💙',
    eyeColor: 'Оля: А) Мамы / Коля: Б) Папы',
    hairColor: 'Оля: А) Мамины / Коля: Б) Папины',
    noseChoice: 'Оля: А) Мамин / Коля: Б) Папин',
  });
  assert.equal(pairSplitProfile.eyeTrait.variant, 'blend_hazel_emerald');
  assert.equal(pairSplitProfile.noseTrait.variant, 'button_blend');
  assert.equal(pairSplitProfile.faceOval.variant, 'balanced_infant');
  assert.equal(pairSplitProfile.hairTrait.style, 'curly_blend');

  // Verify custom option Г (questions 1-9) and З (question 10) require non-empty text
  const { isCustomOptionAnswerValid, validateQuestionStepAnswer } = await import('./revealLogic');
  assert.equal(isCustomOptionAnswerValid('А) Мамы', 'Г'), true);
  assert.equal(isCustomOptionAnswerValid('Г) ', 'Г'), false);
  assert.equal(isCustomOptionAnswerValid('Г)   ', 'Г'), false);
  assert.equal(isCustomOptionAnswerValid('Г) Изумрудные как у прабабушки', 'Г'), true);

  assert.equal(isCustomOptionAnswerValid('Е) Пиво 🍺', 'З'), true);
  assert.equal(isCustomOptionAnswerValid('З) ', 'З'), false);
  assert.equal(isCustomOptionAnswerValid('З)   ', 'З'), false);
  assert.equal(isCustomOptionAnswerValid('З) Трактор', 'З'), true);

  const emptyGValidation = validateQuestionStepAnswer('Г) ', EYE_COLOR_OPTIONS, 'Г');
  assert.equal(emptyGValidation.valid, false);
  assert.ok(emptyGValidation.error?.includes('Г'));

  const filledGValidation = validateQuestionStepAnswer('Г) Свой чудесный ответ', EYE_COLOR_OPTIONS, 'Г');
  assert.equal(filledGValidation.valid, true);

  const emptyZValidation = validateQuestionStepAnswer('З)   ', FIRST_WORD_OPTIONS, 'З');
  assert.equal(emptyZValidation.valid, false);
  assert.ok(emptyZValidation.error?.includes('З'));

  const filledZValidation = validateQuestionStepAnswer('З) Своё первое слово', FIRST_WORD_OPTIONS, 'З');
  assert.equal(filledZValidation.valid, true);

  // Verify automatic baby name gender detection on manual user input
  const { detectBabyNameGender, resolvePopularNameGender, pickRandomParentFaceShape } = await import('./revealLogic');
  assert.equal(detectBabyNameGender('Матвей'), 'boy');
  assert.equal(detectBabyNameGender('Мирон'), 'boy');
  assert.equal(detectBabyNameGender('Илья'), 'boy');
  assert.equal(detectBabyNameGender('Никита'), 'boy');
  assert.equal(detectBabyNameGender('Лука'), 'boy');
  assert.equal(detectBabyNameGender('Валера'), 'boy');
  assert.equal(detectBabyNameGender('Александр'), 'boy');
  assert.equal(detectBabyNameGender('Ева'), 'girl');
  assert.equal(detectBabyNameGender('София'), 'girl');
  assert.equal(detectBabyNameGender('Полина'), 'girl');
  assert.equal(detectBabyNameGender('Любовь'), 'girl');
  assert.equal(detectBabyNameGender('Адель'), 'girl');
  assert.equal(detectBabyNameGender('Милана'), 'girl');
  assert.equal(detectBabyNameGender(''), null);

  assert.equal(resolvePopularNameGender('Полина'), 'girl');
  assert.equal(resolvePopularNameGender('София'), 'girl');
  assert.equal(resolvePopularNameGender('Валера'), 'boy');
  assert.equal(resolvePopularNameGender('Матвей'), 'boy');

  // Verify random parent face shape selection and explicit face oval override
  const pickedFace = pickRandomParentFaceShape();
  assert.ok(pickedFace === 'mama' || pickedFace === 'papa');

  const boyWithMamaTraitsAndPapaFace = computeBabyAppearanceProfile({
    gender: 'boy',
    resemblance: 'А) На маму 💗',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'А) Мамины 💗',
    noseChoice: 'А) Мамин 💗',
    randomFaceParent: 'papa',
  });
  assert.equal(boyWithMamaTraitsAndPapaFace.hairTrait.genderAdaptedStyle, 'boy_mama_locks');
  assert.equal(boyWithMamaTraitsAndPapaFace.browTrait.variant, 'mama_boyish_arch');
  assert.equal(boyWithMamaTraitsAndPapaFace.faceOval.faceShapeParent, 'papa');
  assert.equal(boyWithMamaTraitsAndPapaFace.faceOval.variant, 'papa_strong_chin');

  const boyWithMamaTraitsAndMamaFace = computeBabyAppearanceProfile({
    gender: 'boy',
    resemblance: 'А) На маму 💗',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'А) Мамины 💗',
    noseChoice: 'А) Мамин 💗',
    randomFaceParent: 'mama',
  });
  assert.equal(boyWithMamaTraitsAndMamaFace.faceOval.faceShapeParent, 'mama');
  assert.equal(boyWithMamaTraitsAndMamaFace.faceOval.variant, 'mama_soft_oval');

  // Verify splitTextWithParensToSecondLine moves parenthetical names onto a symmetrical second line
  const { splitTextWithParensToSecondLine } = await import('./revealLogic');
  assert.deepEqual(
    splitTextWithParensToSecondLine('С любовью, Друзья семьи (Саша и Снежана)'),
    {
      mainText: 'С любовью, Друзья семьи',
      parensText: '(Саша и Снежана)',
    }
  );
  assert.deepEqual(
    splitTextWithParensToSecondLine('Сейчас отвечает: Друг семьи (Саша)'),
    {
      mainText: 'Сейчас отвечает: Друг семьи',
      parensText: '(Саша)',
    }
  );
  assert.deepEqual(
    splitTextWithParensToSecondLine('С любовью, Папа и Мама'),
    {
      mainText: 'С любовью, Папа и Мама',
    }
  );

  // Verify portrait descriptions never mention "овал лица", "родинк", or "ресниц"
  for (const p of [girlMamaProfile, boyPapaProfile, blendProfile, girlPapaProfile, boyMamaProfile]) {
    for (const c of p.uniqueGenderCharacteristics) {
      assert.equal(c.toLowerCase().includes('овал лица'), false);
      assert.equal(c.toLowerCase().includes('родинк'), false);
      assert.equal(c.toLowerCase().includes('ресниц'), false);
      assert.equal(c.toLowerCase().includes('реснич'), false);
    }
  }

  // Verify relation highlight themes ("Кем вы приходитесь малышу:")
  const {
    getRelationHighlightTheme,
    getQuestionOptionHighlightTone,
    pickRandomParentBeautyMark,
    pickRandomParentEyelashes,
    formatVignetteDateBadge,
  } = await import('./revealLogic');

  for (const traitText of CUTE_TRAITS_OPTIONS) {
    assert.equal(traitText.toLowerCase().includes('ресниц'), false);
    assert.equal(traitText.toLowerCase().includes('реснич'), false);
  }

  assert.equal(getRelationHighlightTheme('Папа'), 'blue');
  assert.equal(getRelationHighlightTheme('Дедушка'), 'blue');
  assert.equal(getRelationHighlightTheme('Дядя'), 'blue');
  assert.equal(getRelationHighlightTheme('Друг семьи'), 'blue-red');
  assert.equal(getRelationHighlightTheme('Мама'), 'red');
  assert.equal(getRelationHighlightTheme('Бабушка'), 'red');
  assert.equal(getRelationHighlightTheme('Тетя'), 'red');
  assert.equal(getRelationHighlightTheme('Папа и Мама'), 'blue-red');
  assert.equal(getRelationHighlightTheme('Дедушка и Бабушка'), 'blue-red');
  assert.equal(getRelationHighlightTheme('Дядя и Тетя'), 'blue-red');
  assert.equal(getRelationHighlightTheme('Друзья семьи'), 'blue-red');

  // Verify question option highlight tones for Q1-9 (index 0..8) and Q10 (index 9)
  for (const qIdx of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
    assert.equal(getQuestionOptionHighlightTone(qIdx, 'А) Мамы 💗'), 'soft-pink');
    assert.equal(getQuestionOptionHighlightTone(qIdx, 'Б) Папы 💙'), 'soft-blue');
    assert.equal(getQuestionOptionHighlightTone(qIdx, 'В) Смесь (50/50)'), 'soft-white');
    assert.equal(getQuestionOptionHighlightTone(qIdx, 'Г) '), 'soft-yellow');
  }
  assert.equal(getQuestionOptionHighlightTone(9, 'А) «Мама» 💗'), 'soft-pink');
  assert.equal(getQuestionOptionHighlightTone(9, 'Б) «Папа» 💙'), 'soft-blue');
  assert.equal(getQuestionOptionHighlightTone(9, 'В) «Баба»'), 'soft-white');
  assert.equal(getQuestionOptionHighlightTone(9, 'Г) «Деда»'), 'soft-green');
  assert.equal(getQuestionOptionHighlightTone(9, 'Д) «Дай!»'), 'soft-purple');
  assert.equal(getQuestionOptionHighlightTone(9, 'Е) «Пиво» 🍺'), 'soft-brown');
  assert.equal(getQuestionOptionHighlightTone(9, 'Ж) «Спартак» ⚽'), 'soft-black');
  assert.equal(getQuestionOptionHighlightTone(9, 'З) '), 'soft-yellow');

  // Verify subtle infant beauty mark placement (both Mom's chin mole and Dad's cheek mole)
  const pickedMarkA = pickRandomParentBeautyMark('seed-alpha');
  const pickedMarkB = pickRandomParentBeautyMark('seed-beta');
  assert.ok(pickedMarkA === 'mama_chin' || pickedMarkA === 'papa_cheek');
  assert.ok(pickedMarkB === 'mama_chin' || pickedMarkB === 'papa_cheek');

  const explicitMamaChin = computeBabyAppearanceProfile({
    gender: 'boy',
    resemblance: 'А) На маму 💗',
    randomBeautyMark: 'mama_chin',
  });
  assert.equal(explicitMamaChin.beautyMarkPlacement, 'mama_chin');

  const explicitPapaCheek = computeBabyAppearanceProfile({
    gender: 'girl',
    resemblance: 'Б) На папу 💙',
    randomBeautyMark: 'papa_cheek',
  });
  assert.equal(explicitPapaCheek.beautyMarkPlacement, 'papa_cheek');

  // Verify random beauty mark without seed produces both mama_chin and papa_cheek across trials
  const observedMarks = new Set<string>();
  for (let i = 0; i < 40; i += 1) {
    observedMarks.add(pickRandomParentBeautyMark());
  }
  assert.equal(observedMarks.has('mama_chin'), true);
  assert.equal(observedMarks.has('papa_cheek'), true);

  // Verify random eyelashes (always either Mom's curved lashes or Dad's straight natural lashes)
  const explicitMamaLashes = computeBabyAppearanceProfile({
    gender: 'boy',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'Б) Папы 💙',
    randomEyelashParent: 'mama',
  });
  assert.equal(explicitMamaLashes.eyelashTrait.parent, 'mama');
  assert.equal(explicitMamaLashes.eyelashTrait.variant, 'mama_curved_lush');

  const explicitPapaLashes = computeBabyAppearanceProfile({
    gender: 'girl',
    resemblance: 'А) На маму 💗',
    eyeColor: 'А) Мамы 💗',
    randomEyelashParent: 'papa',
  });
  assert.equal(explicitPapaLashes.eyelashTrait.parent, 'papa');
  assert.equal(explicitPapaLashes.eyelashTrait.variant, 'papa_straight_natural');

  const observedLashes = new Set<string>();
  for (let i = 0; i < 40; i += 1) {
    observedLashes.add(pickRandomParentEyelashes());
  }
  assert.equal(observedLashes.has('mama'), true);
  assert.equal(observedLashes.has('papa'), true);

  // Verify vignette recorded date badge formatting
  assert.equal(formatVignetteDateBadge('2026-11-04T09:40:56.000Z'), '04.11.2026');
  assert.equal(formatVignetteDateBadge('2026-11-29T18:05:15.250Z'), '29.11.2026');

  // Verify INITIAL_FAMILY_QUESTIONNAIRES contains all 12 pinned questionnaires from the party archive
  const { INITIAL_FAMILY_QUESTIONNAIRES } = await import('./revealLogic');
  assert.equal(INITIAL_FAMILY_QUESTIONNAIRES.length, 12);
  const valera = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1795982715251_valera_1');
  const elena = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1795982715251_elena_2');
  const viktor = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796035056687_lxyh_1');
  const nina = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796035056687_lxyh_2');
  const artem = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796060459338_9ful_1');
  const olya = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796150175526_pm8x_1');
  const sasha = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796060498246_s4ri_1');
  const anya = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796060459547_jzni_1');
  const anyaK = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796144738876_nmdb_1');
  const snezhana = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796204655333_a2pn_1');
  const dimka = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796240277297_u2xq_1');
  const irka = INITIAL_FAMILY_QUESTIONNAIRES.find((q) => q.id === 'q_1796240277297_u2xq_2');
  assert.ok(valera, 'Grandfather Valera questionnaire must be present');
  assert.ok(elena, 'Grandmother Elena questionnaire must be present');
  assert.ok(viktor, 'Grandfather Viktor questionnaire must be present');
  assert.ok(nina, 'Grandmother Nina questionnaire must be present');
  assert.ok(artem, 'Artem questionnaire must be present');
  assert.ok(olya, 'Olya questionnaire must be present');
  assert.ok(sasha, 'Aleksandr (Sasha) questionnaire must be present');
  assert.ok(anya, 'Anya Baranova questionnaire must be present');
  assert.ok(anyaK, 'Anya K questionnaire must be present');
  assert.ok(snezhana, 'Snezhana questionnaire must be present');
  assert.ok(dimka, 'Dimka questionnaire must be present');
  assert.ok(irka, 'Irka questionnaire must be present');
  assert.equal(artem.wishCorner, 'bottom-right');
  assert.equal(anya.wishCorner, 'bottom-right');
  assert.equal(sasha.wishCorner, 'bottom-right');
  assert.equal(olya.wishCorner, 'full-vignette');
  assert.equal(anyaK.wishCorner, 'full-vignette');
  assert.equal(snezhana.wishCorner, 'full-vignette');
  assert.equal(dimka.wishCorner, 'full-vignette');
  assert.equal(irka.wishCorner, 'full-vignette');
  assert.equal(irka.relation, 'Друг семьи');
  assert.equal(viktor.voiceWishDataUrl, '/assets/vignettes/q_1796035056687_lxyh_live.mp4');
  assert.equal(nina.voiceWishDataUrl, '/assets/vignettes/q_1796035056687_lxyh_live.mp4');
  assert.equal(valera.parentName, 'Валера');
  assert.equal(valera.relation, 'Дедушка');
  assert.equal(valera.babyName, 'Есения');
  assert.equal(valera.gender, 'girl');
  assert.equal(valera.resemblance, 'Б) На папу 💙');
  assert.equal(valera.eyeColor, 'Б) Папы 💙');
  assert.equal(valera.hairColor, 'Б) Папины 💙');
  assert.equal(valera.gait, 'А) Мамин 💗');
  assert.equal(valera.noseShape, 'Б) Папа 💙');
  assert.equal(valera.sleepHabit, 'В) На обоих! 🙈😂');
  assert.equal(valera.humor, 'Б) Папину 💙');
  assert.equal(valera.appetite, 'В) Бабушки и дедушки! 🍬😂');
  assert.equal(valera.character, 'А) Спокойный ангелочек 😇');
  assert.equal(valera.firstWord, 'А) Мама 💗');
  assert.equal(valera.voiceWishDataUrl, '/assets/vignettes/q_1795982715251_valera_elena_live.mp4');
  assert.equal(valera.guestPhotoDataUrl, '/assets/vignettes/q_1795982715251_valera_photo_ht4f45.jpg');

  assert.equal(elena.parentName, 'Елена');
  assert.equal(elena.relation, 'Бабушка');
  assert.equal(elena.babyName, 'Матвей');
  assert.equal(elena.gender, 'boy');
  assert.equal(elena.resemblance, 'Б) На папу 💙');
  assert.equal(elena.eyeColor, 'А) Мамы 💗');
  assert.equal(elena.hairColor, 'А) Мамины 💗');
  assert.equal(elena.gait, 'Б) Папин 💙');
  assert.equal(elena.noseShape, 'Б) Папа 💙');
  assert.equal(elena.sleepHabit, 'В) На обоих! 🙈😂');
  assert.equal(elena.humor, 'Б) Папину 💙');
  assert.equal(elena.appetite, 'В) Бабушки и дедушки! 🍬😂');
  assert.equal(elena.character, 'Б) Маленький ураган 🌪️');
  assert.equal(elena.firstWord, 'Б) Папа 💙');
  assert.equal(elena.voiceWishDataUrl, '/assets/vignettes/q_1795982715251_valera_elena_live.mp4');
  assert.equal(elena.guestPhotoDataUrl, '/assets/vignettes/q_1795982715251_elena_photo_nl6y2a.jpg');

  // Verify synthetic SVG placeholder URLs are rejected by validateQuestionnaireInput
  const svgValidation = validateQuestionnaireInput({
    parentName: 'Тест',
    relation: 'Папа',
    gender: 'girl',
    babyName: 'Есения',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'А) Мамины 💗',
    noseShape: 'А) Мама 💗',
    resemblance: 'А) На маму 💗',
    gait: 'А) Мамин 💗',
    character: 'А) Спокойный ангелочек 😇',
    cuteTraits: ['Мамина нежная улыбка'],
    familyWish: 'Счастья!',
    guestPhotoDataUrl: 'data:image/svg+xml;utf8,<svg></svg>',
  });
  assert.equal(svgValidation.valid, false);
  assert.ok(svgValidation.errors.guestPhotoDataUrl);

  // Verify getGuestParticipantGenderColor colors male participants blue and female participants pink
  const { getGuestParticipantGenderColor, parseCustomDateInputToIso } = await import(
    './revealLogic'
  );
  assert.equal(getGuestParticipantGenderColor('Дедушка Валера'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Бабушка Елена'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Папа Виктор'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Мама Настя'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Дядя Дима'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Тетя Наташа'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Тётя Наташа'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Друг семьи Саша'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Саша · Друг семьи'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Саша', 'Друг семьи'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Александр', 'Друг семьи'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Димка', 'Друг семьи'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Ирка', 'Друг семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Ирка', 'Подруга семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Снежана', 'Друг семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Аня Баранова', 'Друг семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Артем · Друг семьи'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Артем', 'Друг семьи'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Аня · Друг семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Аня', 'Друг семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Аня К · Друг семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Аня К', 'Друг семьи'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Подруга семьи Снежана'), 'pink');
  assert.equal(getGuestParticipantGenderColor('Валера', 'Дедушка'), 'blue');
  assert.equal(getGuestParticipantGenderColor('Елена', 'Бабушка'), 'pink');

  // Verify parseCustomDateInputToIso and customCreatedAtIso on createQuestionnaireRecord
  const customIso = parseCustomDateInputToIso('2026-11-29');
  assert.ok(customIso, 'Should parse YYYY-MM-DD');
  assert.equal(formatVignetteDateBadge(customIso), '29.11.2026');

  const customRuIso = parseCustomDateInputToIso('28.11.2026');
  assert.ok(customRuIso, 'Should parse DD.MM.YYYY');
  assert.equal(formatVignetteDateBadge(customRuIso), '28.11.2026');

  const restoredRec = createQuestionnaireRecord(
    {
      parentName: 'Валера',
      relation: 'Дедушка',
      gender: 'girl',
      babyName: 'Есения',
      eyeColor: 'Б) Папы 💙',
      hairColor: 'Б) Папины 💙',
      noseShape: 'Б) Папа 💙',
      resemblance: 'Б) На папу 💙',
      gait: 'А) Мамин 💗',
      character: 'А) Спокойный ангелочек 😇',
      cuteTraits: ['Папины глаза'],
      familyWish: 'Счастья!',
      customCreatedAtIso: customIso,
    },
    'admin_restore'
  );
  assert.equal(restoredRec.createdAtIso, customIso);
  assert.equal(formatVignetteDateBadge(restoredRec.createdAtIso), '29.11.2026');

  // Verify deterministic newest-first ordering keeps Аня Баранова and Александр (and all 12 cards) in strict order
  const { compareQuestionnairesNewestFirst } = await import('./revealLogic');
  const reversedCopy = [...INITIAL_FAMILY_QUESTIONNAIRES].reverse();
  const sortedFromReversed = [...reversedCopy].sort(compareQuestionnairesNewestFirst);
  assert.deepEqual(
    sortedFromReversed.map((q) => q.id),
    INITIAL_FAMILY_QUESTIONNAIRES.map((q) => q.id),
    'Reversing input order must yield identical canonical card order'
  );

  // Simulate legacy Firestore/local records where Аня Баранова and Александр share the exact same createdAtIso
  const legacySameTsSasha = { ...sasha, createdAtIso: '2026-11-30T13:00:00.000Z' };
  const legacySameTsAnya = { ...anya, createdAtIso: '2026-11-30T13:00:00.000Z' };
  const orderSashaFirst = [legacySameTsSasha, legacySameTsAnya].sort(compareQuestionnairesNewestFirst);
  const orderAnyaFirst = [legacySameTsAnya, legacySameTsSasha].sort(compareQuestionnairesNewestFirst);
  assert.equal(orderSashaFirst[0].id, anya.id);
  assert.equal(orderSashaFirst[1].id, sasha.id);
  assert.deepEqual(
    orderSashaFirst.map((q) => q.id),
    orderAnyaFirst.map((q) => q.id)
  );

  // Verify 'Тетя' is strictly a single-participant category and never treated as a pair
  const { filterOutDuplicateNewSubmissions } = await import('./revealLogic');
  assert.equal(isPairRelation('Тетя'), false);
  assert.equal(getRelationParticipantSlots('Тетя').length, 1);

  const nowTs = 1_796_300_000_000;
  const auntBaseInput = {
    parentName: 'Тестовый',
    relation: 'Тетя',
    vignetteRelation: 'Тетя',
    gender: 'girl' as const,
    babyName: 'Ева',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'А) Мамины 💗',
    noseShape: 'А) Мама 💗',
    resemblance: 'А) На маму 💗',
    gait: 'А) Мамин 💗',
    sleepHabit: 'А) На маму 💗',
    humor: 'А) Мамину 💗',
    appetite: 'А) Мама 💗',
    character: 'А) Спокойный ангелочек 😇',
    firstWord: 'А) Мама 💗',
    cuteTraits: ['Мамина нежная улыбка'],
    familyWish: 'Пусть малыш растёт счастливым!',
  };

  const auntRec1 = createQuestionnaireRecord(
    auntBaseInput,
    'dev_aunt_test',
    `q_${nowTs}_abcd_1`,
    new Date(nowTs).toISOString()
  );
  const auntRec2Duplicate = createQuestionnaireRecord(
    auntBaseInput,
    'dev_aunt_test',
    `q_${nowTs + 150}_efgh_1`,
    new Date(nowTs + 150).toISOString()
  );

  assert.deepEqual(
    filterOutDuplicateNewSubmissions([auntRec1], []),
    [auntRec1],
    'Initial single Тетя submission should be accepted'
  );
  assert.deepEqual(
    filterOutDuplicateNewSubmissions([auntRec2Duplicate], [auntRec1]),
    [],
    'Rapid duplicate Тетя submission with different random ID within 15s must be blocked'
  );

  // Same ID update must still pass through
  assert.equal(
    filterOutDuplicateNewSubmissions([{ ...auntRec1, updatedAtIso: new Date(nowTs + 200).toISOString() }], [auntRec1]).length,
    1,
    'Same-ID updates must always be allowed'
  );

  // Different name or >15s later must be allowed
  const auntDifferentName = createQuestionnaireRecord(
    { ...auntBaseInput, parentName: 'Ольга' },
    'dev_aunt_test',
    `q_${nowTs + 200}_ijkl_1`,
    new Date(nowTs + 200).toISOString()
  );
  assert.equal(
    filterOutDuplicateNewSubmissions([auntDifferentName], [auntRec1]).length,
    1,
    'Submission with different participant name must be allowed'
  );

  const auntLaterSubmission = createQuestionnaireRecord(
    auntBaseInput,
    'dev_aunt_test',
    `q_${nowTs + 20_000}_mnop_1`,
    new Date(nowTs + 20_000).toISOString()
  );
  assert.equal(
    filterOutDuplicateNewSubmissions([auntLaterSubmission], [auntRec1]).length,
    1,
    'Submission after 15s cooldown window must be allowed'
  );

  // Pair siblings (_1 and _2 sharing base ID) must BOTH be preserved, while a duplicate pair submission is blocked
  const pair1 = createQuestionnaireRecord(
    { ...auntBaseInput, relation: 'Дядя', vignetteRelation: 'Дядя и Тетя', parentName: 'Иван' },
    'dev_pair_test',
    `q_${nowTs}_pair_1`,
    new Date(nowTs).toISOString()
  );
  const pair2 = createQuestionnaireRecord(
    { ...auntBaseInput, relation: 'Тетя', vignetteRelation: 'Дядя и Тетя', parentName: 'Анна' },
    'dev_pair_test',
    `q_${nowTs}_pair_2`,
    new Date(nowTs + 1).toISOString()
  );
  assert.equal(
    filterOutDuplicateNewSubmissions([pair1, pair2], []).length,
    2,
    'Pair questionnaire siblings (_1 and _2) must both be kept'
  );
  const pair1Dup = { ...pair1, id: `q_${nowTs + 100}_dup2_1` };
  const pair2Dup = { ...pair2, id: `q_${nowTs + 100}_dup2_2` };
  assert.deepEqual(
    filterOutDuplicateNewSubmissions([pair1Dup, pair2Dup], [pair1, pair2]),
    [],
    'Rapid duplicate pair submission must be blocked'
  );
});

test('parents animation sound cues use synchronized C-major->Fmaj9->G9sus4->Cmaj9 harmonic progression and reveal BGM guard', async () => {
  const {
    PARENTS_ANIMATION_SOUND_CUE_SPECS,
    getParentsStageSoundCueSpec,
    soundEngine,
  } = await import('./soundEngine');

  const peekSpec = getParentsStageSoundCueSpec('peeking');
  assert.equal(peekSpec.method, 'playParentsPeekPop');
  assert.deepEqual(peekSpec.notesHz, [329.63, 392.0, 493.88, 523.25, 659.25, 783.99]);
  assert.deepEqual(
    peekSpec.noteOnsetsMs,
    [0, 140, 290, 450, 480],
    'Peek cues must synchronize velvet glide (0ms), rising C-major celesta motif (0..450ms), and eye-blink bell shimmer (+480ms)'
  );
  assert.ok(
    peekSpec.durationMs >= 1380,
    'Peek pad must sustain cleanly into smiling stage (1380ms) with zero silence gap'
  );

  const smileSpec = getParentsStageSoundCueSpec('smiling');
  assert.equal(smileSpec.method, 'playParentsWarmSmileChime');
  assert.deepEqual(smileSpec.notesHz, [349.23, 440.0, 523.25, 659.25, 783.99, 1046.5]);
  assert.deepEqual(
    smileSpec.noteOnsetsMs,
    [20, 80, 230, 390, 560, 740],
    'Smile cues must align Fmaj9 pad swell and celesta melody step-by-step to computeSmoothSmileCurve crest (+740ms)'
  );
  assert.ok(
    smileSpec.durationMs >= 1580,
    'Smile velvet pad must reach smoothly into snapping_ready stage'
  );

  const readySpec = getParentsStageSoundCueSpec('snapping_ready');
  assert.equal(readySpec.method, 'playParentsSnapReadyLift');
  assert.deepEqual(readySpec.notesHz, [293.66, 392.0, 440.0, 587.33, 783.99]);
  assert.deepEqual(
    readySpec.noteOnsetsMs,
    [20, 30, 380],
    'Ready cues must synchronize upward hand-lift whoosh (+20ms) and rising coil (+30..+380ms) with pre-snap breath pause'
  );
  assert.ok(
    readySpec.durationMs <= 500,
    'Ready anticipation coil must leave a crisp breath pause before the finger snap at 580ms'
  );

  const snapSpec = getParentsStageSoundCueSpec('snapped');
  assert.equal(snapSpec.method, 'playSynchronizedFingerSnap');
  assert.deepEqual(snapSpec.noteOnsetsMs, [0, 8, 10, 20, 45, 70, 95]);
  assert.deepEqual(snapSpec.notesHz, [1880, 1120, 523.25, 659.25, 783.99, 1046.5]);
  assert.ok(
    snapSpec.durationMs <= 1100,
    'Snap acoustic reflection and Cmaj9 resolution wash must decay cleanly before ultrasound video transition'
  );
  assert.equal(Object.keys(PARENTS_ANIMATION_SOUND_CUE_SPECS).length, 4);

  // Verify reveal modal active guard prevents BGM leak and resets cleanly when closed
  soundEngine.setRevealModalActive(true);
  assert.equal(soundEngine.isRevealSequenceActive(), true);
  assert.equal(soundEngine.isMusicBoxActive(), false);
  soundEngine.setMuted(false);
  assert.equal(soundEngine.isMusicBoxActive(), false);
  soundEngine.setRevealModalActive(false);
  assert.equal(soundEngine.isRevealSequenceActive(), false);
  assert.equal(soundEngine.isMusicBoxActive(), true);

  // Verify safe invocation and mute guard
  const wasMuted = soundEngine.getMuted();
  soundEngine.setMuted(true);
  soundEngine.playParentsPeekPop();
  soundEngine.playParentsWarmSmileChime();
  soundEngine.playParentsSnapReadyLift();
  soundEngine.playSynchronizedFingerSnap();
  soundEngine.setMuted(wasMuted);
});

test('getIntroNameValidationError mentions both participants when both pair fields are empty across all pair roles', async () => {
  const { getIntroNameValidationError } = await import('./revealLogic');

  assert.equal(
    getIntroNameValidationError('Дедушка и Бабушка', '', ''),
    'Пожалуйста, напишите имя дедушки и бабушки'
  );
  assert.equal(
    getIntroNameValidationError('Папа и Мама', '', ''),
    'Пожалуйста, напишите имя папы и мамы'
  );
  assert.equal(
    getIntroNameValidationError('Дядя и Тетя', '', ''),
    'Пожалуйста, напишите имя дяди и тёти'
  );
  assert.equal(
    getIntroNameValidationError('Друзья семьи', '', ''),
    'Пожалуйста, напишите имя друга и подруги семьи'
  );

  // Single missing field in pair mode prompts for that specific missing role
  assert.equal(
    getIntroNameValidationError('Дедушка и Бабушка', 'Виктор', ''),
    'Пожалуйста, напишите имя бабушки'
  );
  assert.equal(
    getIntroNameValidationError('Дедушка и Бабушка', '', 'Нина'),
    'Пожалуйста, напишите имя дедушки'
  );
  assert.equal(getIntroNameValidationError('Дедушка и Бабушка', 'Виктор', 'Нина'), null);

  // Single roles
  assert.equal(
    getIntroNameValidationError('Дедушка', '', ''),
    'Пожалуйста, напишите имя дедушки'
  );
  assert.equal(
    getIntroNameValidationError('Бабушка', '', ''),
    'Пожалуйста, напишите имя бабушки'
  );
  assert.equal(getIntroNameValidationError('Бабушка', 'Нина', ''), null);
});

test('shouldRenderReadyMadeFullVignette distinguishes legacy circular built-in assets from custom/uploaded full vignettes', async () => {
  const { shouldRenderReadyMadeFullVignette } = await import('./revealLogic');

  // Non-full-vignette corner always uses circular toy vignette
  assert.equal(
    shouldRenderReadyMadeFullVignette('bottom-right', 'data:image/jpeg;base64,abc', 'data:video/mp4;base64,def'),
    false
  );
  assert.equal(shouldRenderReadyMadeFullVignette(undefined, undefined, undefined), false);

  // Legacy built-in assets tagged wishCorner='full-vignette' preserve circular frame (including smoothed video replacements)
  assert.equal(
    shouldRenderReadyMadeFullVignette(
      'full-vignette',
      '/assets/vignettes/q_1796150175526_pm8x_photo_4jqdcs.jpg',
      '/assets/vignettes/q_1796150175526_pm8x_live_vpvb7w.mp4?v=bg8'
    ),
    false
  );
  assert.equal(
    shouldRenderReadyMadeFullVignette(
      'full-vignette',
      '/assets/vignettes/q_1796035056687_lxyh_photo.jpg?v=bg8',
      'data:video/webm;base64,smoothed'
    ),
    false
  );
  assert.equal(
    shouldRenderReadyMadeFullVignette(
      'full-vignette',
      undefined,
      '/assets/vignettes/q_1795982715251_valera_elena_live.mp4'
    ),
    false
  );

  // Empty placeholder and custom/uploaded/edited ready-made full vignettes render directly without circular frame
  assert.equal(shouldRenderReadyMadeFullVignette('full-vignette', undefined, undefined), true);
  assert.equal(
    shouldRenderReadyMadeFullVignette(
      'full-vignette',
      'data:image/jpeg;base64,/9j/4AAQ',
      'data:video/mp4;base64,AAAA'
    ),
    true
  );
  assert.equal(
    shouldRenderReadyMadeFullVignette(
      'full-vignette',
      'data:image/jpeg;base64,/9j/4AAQ',
      'blob:http://localhost:3000/1234'
    ),
    true
  );
});

test('formatAdditionDateTime formats DD.MM.YYYY date, HH:MM time, and редактировано status cleanly', async () => {
  const { formatAdditionDateTime, createQuestionnaireRecord, hasQuestionnaireEdits } = await import('./revealLogic');

  const localSample = new Date(2026, 11, 8, 9, 5, 0, 0);
  assert.deepEqual(formatAdditionDateTime(localSample.toISOString()), {
    dateText: '08.12.2026',
    timeText: '09:05',
    isEdited: false,
  });

  const afternoonSample = new Date(2026, 11, 14, 17, 42, 30, 0);
  assert.deepEqual(formatAdditionDateTime(afternoonSample.toISOString()), {
    dateText: '14.12.2026',
    timeText: '17:42',
    isEdited: false,
  });

  assert.deepEqual(
    formatAdditionDateTime(afternoonSample.toISOString(), '2026-12-14T18:00:00.000Z'),
    {
      dateText: '14.12.2026',
      timeText: 'редактировано',
      isEdited: true,
    }
  );

  assert.deepEqual(formatAdditionDateTime(undefined), {
    dateText: '',
    timeText: '',
    isEdited: false,
  });
  assert.deepEqual(formatAdditionDateTime(''), {
    dateText: '',
    timeText: '',
    isEdited: false,
  });
  assert.deepEqual(formatAdditionDateTime('not-a-date'), {
    dateText: '',
    timeText: '',
    isEdited: false,
  });

  const baseRecord = createQuestionnaireRecord({
    parentName: 'Иван',
    relation: 'Дядя',
    gender: 'boy',
    babyName: 'Матвей',
    eyeColor: 'Голубые',
    hairColor: 'Русые',
    noseShape: 'Курносый',
    resemblance: 'На папу',
    gait: 'Уверенная',
    character: 'Весёлый',
    cuteTraits: ['Улыбка'],
    familyWish: 'Счастья!',
    customCreatedAtIso: '2026-12-10T12:30:00.000Z',
  });
  assert.equal(baseRecord.updatedAtIso, undefined);
  assert.equal(hasQuestionnaireEdits(baseRecord, { ...baseRecord }), false);
  assert.equal(
    hasQuestionnaireEdits(baseRecord, { ...baseRecord, babyName: 'Артём' }),
    true
  );

  const manualRecord = createQuestionnaireRecord({
    parentName: 'Мария',
    relation: 'Тётя',
    gender: 'girl',
    babyName: 'Есения',
    eyeColor: 'Карие',
    hairColor: 'Тёмные',
    noseShape: 'Аккуратный',
    resemblance: 'На маму',
    gait: 'Лёгкая',
    character: 'Добрая',
    cuteTraits: ['Смех'],
    familyWish: 'Любви!',
    customCreatedAtIso: '2026-12-09T12:00:00.000Z',
    isManualAdminEntry: true,
  });
  assert.equal(manualRecord.createdAtIso, '2026-12-09T12:00:00.000Z');
  assert.equal(manualRecord.updatedAtIso, '2026-12-09T12:00:00.000Z');
  assert.deepEqual(
    formatAdditionDateTime(manualRecord.createdAtIso, manualRecord.updatedAtIso),
    {
      dateText: '09.12.2026',
      timeText: 'редактировано',
      isEdited: true,
    }
  );
});

