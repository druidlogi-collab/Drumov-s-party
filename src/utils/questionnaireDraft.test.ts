import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyQuestionnaireDraft,
  hasMeaningfulQuestionnaireDraft,
  parseQuestionnaireDraftJson,
  resolvePostSubmitQuestionnaireAction,
  resolveTopBarLogoAction,
  sanitizeDraftMediaForIdb,
  sanitizeQuestionnaireDraft,
  shouldSkipSplashForResume,
} from './questionnaireDraft';

test('sanitizeQuestionnaireDraft preserves valid mid-quiz progress and custom answers', () => {
  const input = createEmptyQuestionnaireDraft({
    wizardStage: 'question',
    activeParticipantIdx: 0,
    currentQuestionIdx: 4,
    relation: 'Дядя',
    hasClickedRelation: true,
    parentName: 'Артём',
    genderByParticipant: ['boy', 'boy'],
    hasSelectedGenderByParticipant: [true, true],
    babyNameByParticipant: ['Матвей', ''],
    answersByParticipant: [
      ['А) На папу', 'Б) Мамины (Карие)', 'Г) Рыжие кудри', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', ''],
    ],
    familyWish: 'Расти счастливым!',
    isFillingNewQuestionnaire: true,
  });

  const restored = sanitizeQuestionnaireDraft(input);
  assert.ok(restored);
  assert.equal(restored.wizardStage, 'question');
  assert.equal(restored.currentQuestionIdx, 4);
  assert.equal(restored.relation, 'Дядя');
  assert.equal(restored.parentName, 'Артём');
  assert.equal(restored.babyNameByParticipant[0], 'Матвей');
  assert.equal(restored.answersByParticipant[0][2], 'Г) Рыжие кудри');
  assert.equal(restored.isFillingNewQuestionnaire, true);
  assert.equal(hasMeaningfulQuestionnaireDraft(restored), true);
});

test('sanitizeQuestionnaireDraft handles pair mode turns and portrait index', () => {
  const input = createEmptyQuestionnaireDraft({
    wizardStage: 'final',
    activeParticipantIdx: 1,
    portraitParticipantIdx: 1,
    currentQuestionIdx: 9,
    relation: 'Папа и Мама',
    hasClickedRelation: true,
    parentName: 'Дмитрий',
    secondParentName: 'Анастасия',
    genderByParticipant: ['boy', 'girl'],
    hasSelectedGenderByParticipant: [true, true],
    babyNameByParticipant: ['Лев', 'Есения'],
    wishCorner: 'top-right',
  });

  const restored = sanitizeQuestionnaireDraft(input);
  assert.ok(restored);
  assert.equal(restored.wizardStage, 'final');
  assert.equal(restored.activeParticipantIdx, 1);
  assert.equal(restored.portraitParticipantIdx, 1);
  assert.equal(restored.secondParentName, 'Анастасия');
  assert.deepEqual(restored.genderByParticipant, ['boy', 'girl']);
  assert.equal(restored.wishCorner, 'top-right');
});

test('sanitizeQuestionnaireDraft clamps out-of-range steps, invalid relations, and single-mode participant indices', () => {
  const restored = sanitizeQuestionnaireDraft({
    wizardStage: 'question',
    activeParticipantIdx: 1,
    portraitParticipantIdx: 1,
    currentQuestionIdx: 99,
    relation: 'Неизвестная роль',
    parentName: 'Иван',
    secondParentName: 'Лишнее имя',
    answersByParticipant: [['А) Да'], null],
    guestPhotoDataUrl: 'blob:http://localhost:3000/12345',
  });

  assert.ok(restored);
  assert.equal(restored.relation, 'Папа и Мама');
  // Since fallback relation 'Папа и Мама' IS a pair mode, check explicit single role clamping below too:
  const singleRestored = sanitizeQuestionnaireDraft({
    wizardStage: 'question',
    activeParticipantIdx: 1,
    portraitParticipantIdx: 1,
    currentQuestionIdx: -5,
    relation: 'Дядя',
    parentName: 'Иван',
    secondParentName: 'Лишнее имя',
    guestPhotoDataUrl: 'blob:http://localhost:3000/12345',
  });

  assert.ok(singleRestored);
  assert.equal(singleRestored.relation, 'Дядя');
  assert.equal(singleRestored.activeParticipantIdx, 0);
  assert.equal(singleRestored.portraitParticipantIdx, 0);
  assert.equal(singleRestored.currentQuestionIdx, 0);
  assert.equal(singleRestored.secondParentName, '');
  assert.equal(singleRestored.guestPhotoDataUrl, undefined);
  assert.equal(restored.currentQuestionIdx, 9);
  assert.equal(restored.answersByParticipant[0].length, 10);
  assert.equal(restored.answersByParticipant[1].length, 10);
});

test('sanitizeQuestionnaireDraft resets post-intro stage to intro if parentName is empty and handles corrupt JSON', () => {
  assert.equal(parseQuestionnaireDraftJson('{bad json'), null);
  assert.equal(parseQuestionnaireDraftJson('null'), null);

  const restored = sanitizeQuestionnaireDraft({
    wizardStage: 'final',
    parentName: '   ',
    hasClickedRelation: false,
  });
  assert.ok(restored);
  assert.equal(restored.wizardStage, 'intro');
  assert.equal(restored.activeParticipantIdx, 0);
  assert.equal(hasMeaningfulQuestionnaireDraft(createEmptyQuestionnaireDraft()), false);
});

test('sanitizeDraftMediaForIdb strips ephemeral blob URLs and keeps persistent data URLs', () => {
  assert.equal(
    sanitizeDraftMediaForIdb('blob:http://localhost:3000/a', 'blob:http://localhost:3000/b'),
    null
  );

  const media = sanitizeDraftMediaForIdb(
    'data:image/jpeg;base64,abc123',
    'data:video/webm;base64,xyz789'
  );
  assert.ok(media);
  assert.equal(media.guestPhotoDataUrl, 'data:image/jpeg;base64,abc123');
  assert.equal(media.livePhotoDataUrl, 'data:video/webm;base64,xyz789');
});

test('shouldSkipSplashForResume always shows start splash on normal reload/re-entry and skips only for query flags', () => {
  const empty = createEmptyQuestionnaireDraft();
  assert.equal(
    shouldSkipSplashForResume({
      isAutostartQuery: false,
      isTestHoldQuery: false,
      isAdminQuery: false,
      draft: empty,
      restoredSection: 'questionnaire',
    }),
    false
  );

  const inProgress = createEmptyQuestionnaireDraft({
    relation: 'Тетя',
    hasClickedRelation: true,
    wizardStage: 'question',
    currentQuestionIdx: 3,
  });
  assert.equal(
    shouldSkipSplashForResume({
      isAutostartQuery: false,
      isTestHoldQuery: false,
      isAdminQuery: false,
      draft: inProgress,
      restoredSection: 'questionnaire',
    }),
    false
  );

  assert.equal(
    shouldSkipSplashForResume({
      isAutostartQuery: false,
      isTestHoldQuery: false,
      isAdminQuery: false,
      draft: null,
      restoredSection: 'cabinet',
    }),
    false
  );

  assert.equal(
    shouldSkipSplashForResume({
      isAutostartQuery: true,
      isTestHoldQuery: false,
      isAdminQuery: false,
      draft: inProgress,
      restoredSection: 'questionnaire',
    }),
    true
  );

  assert.equal(
    shouldSkipSplashForResume({
      isAutostartQuery: false,
      isTestHoldQuery: true,
      isAdminQuery: false,
      draft: null,
      restoredSection: 'questionnaire',
    }),
    true
  );

  assert.equal(
    shouldSkipSplashForResume({
      isAutostartQuery: false,
      isTestHoldQuery: false,
      isAdminQuery: true,
      draft: null,
      restoredSection: 'cabinet',
    }),
    true
  );
});

test('resolveTopBarLogoAction returns completed user to summary screen and clears accidental new draft', () => {
  assert.deepEqual(
    resolveTopBarLogoAction({
      hasCompletedActiveQuestionnaire: true,
      isFillingNewQuestionnaire: true,
      isAdminRestoreMode: false,
    }),
    {
      targetSection: 'questionnaire',
      shouldResetToCompletedScreen: true,
      shouldClearDraft: true,
    }
  );

  assert.deepEqual(
    resolveTopBarLogoAction({
      hasCompletedActiveQuestionnaire: true,
      isFillingNewQuestionnaire: false,
      isAdminRestoreMode: false,
    }),
    {
      targetSection: 'questionnaire',
      shouldResetToCompletedScreen: true,
      shouldClearDraft: true,
    }
  );

  assert.deepEqual(
    resolveTopBarLogoAction({
      hasCompletedActiveQuestionnaire: false,
      isFillingNewQuestionnaire: false,
      isAdminRestoreMode: false,
    }),
    {
      targetSection: 'questionnaire',
      shouldResetToCompletedScreen: false,
      shouldClearDraft: false,
    }
  );
});

test('resolvePostSubmitQuestionnaireAction routes manual save-to-book back to empty questionnaire without locking device', () => {
  assert.deepEqual(
    resolvePostSubmitQuestionnaireAction({
      skipRevealAndGoToCabinet: true,
      isManualAdminEntry: true,
    }),
    {
      targetSection: 'questionnaire',
      shouldOpenRevealModal: false,
      shouldMarkDeviceAsCompleted: false,
      shouldUnlockPredictionBookByPin: true,
      shouldResetWizardToEmpty: true,
    }
  );

  assert.deepEqual(
    resolvePostSubmitQuestionnaireAction({
      skipRevealAndGoToCabinet: false,
      isManualAdminEntry: true,
    }),
    {
      targetSection: 'questionnaire',
      shouldOpenRevealModal: true,
      shouldMarkDeviceAsCompleted: false,
      shouldUnlockPredictionBookByPin: true,
      shouldResetWizardToEmpty: true,
    }
  );

  assert.deepEqual(
    resolvePostSubmitQuestionnaireAction({
      skipRevealAndGoToCabinet: false,
      isManualAdminEntry: false,
    }),
    {
      targetSection: 'questionnaire',
      shouldOpenRevealModal: true,
      shouldMarkDeviceAsCompleted: true,
      shouldUnlockPredictionBookByPin: false,
      shouldResetWizardToEmpty: true,
    }
  );
});

