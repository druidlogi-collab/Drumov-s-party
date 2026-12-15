import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuestionnaireRecord } from './revealLogic';
import {
  summarizeAdminQuestionnaires,
  formatRussianQuestionnaireCount,
  filterAdminQuestionnaires,
  buildAdminBackupJson,
} from './adminPanelLogic';

const sampleGirl = createQuestionnaireRecord(
  {
    parentName: 'Ирка',
    relation: 'Друг семьи',
    gender: 'girl',
    babyName: 'Есения',
    eyeColor: 'А) Мамы',
    hairColor: 'А) Мамины',
    noseShape: 'А) Мама',
    resemblance: 'А) На маму',
    gait: 'А) Мамин',
    character: 'А) Спокойный ангелочек',
    cuteTraits: [],
    familyWish: 'Пусть жизнь будет доброй',
  },
  'dev_1',
  'q_test_1',
  '2026-12-02T10:00:00.000Z'
);

const sampleBoy = createQuestionnaireRecord(
  {
    parentName: 'Дедушка Виктор',
    relation: 'Дедушка',
    gender: 'boy',
    babyName: 'Матвей',
    eyeColor: 'Б) Папы',
    hairColor: 'Б) Папины',
    noseShape: 'Б) Папа',
    resemblance: 'Б) На папу',
    gait: 'Б) Папин',
    character: 'Б) Маленький ураган',
    cuteTraits: [],
    familyWish: 'Расти богатырём',
  },
  'dev_2',
  'q_test_2',
  '2026-11-30T10:00:00.000Z'
);

test('summarizeAdminQuestionnaires counts total, girl, and boy accurately', () => {
  assert.deepEqual(summarizeAdminQuestionnaires([]), {
    total: 0,
    girlCount: 0,
    boyCount: 0,
  });
  assert.deepEqual(summarizeAdminQuestionnaires([sampleGirl, sampleBoy, sampleGirl]), {
    total: 3,
    girlCount: 2,
    boyCount: 1,
  });
});

test('formatRussianQuestionnaireCount handles Russian singular, paucal, and plural forms', () => {
  assert.equal(formatRussianQuestionnaireCount(0), '0 анкет');
  assert.equal(formatRussianQuestionnaireCount(1), '1 анкета');
  assert.equal(formatRussianQuestionnaireCount(2), '2 анкеты');
  assert.equal(formatRussianQuestionnaireCount(4), '4 анкеты');
  assert.equal(formatRussianQuestionnaireCount(5), '5 анкет');
  assert.equal(formatRussianQuestionnaireCount(11), '11 анкет');
  assert.equal(formatRussianQuestionnaireCount(14), '14 анкет');
  assert.equal(formatRussianQuestionnaireCount(16), '16 анкет');
  assert.equal(formatRussianQuestionnaireCount(21), '21 анкета');
  assert.equal(formatRussianQuestionnaireCount(23), '23 анкеты');
});

test('filterAdminQuestionnaires matches by guest name, baby name, relation, date, or gender', () => {
  const list = [sampleGirl, sampleBoy];
  assert.equal(filterAdminQuestionnaires(list, '').length, 2);
  assert.equal(filterAdminQuestionnaires(list, 'есения')[0]?.id, 'q_test_1');
  assert.equal(filterAdminQuestionnaires(list, 'виктор')[0]?.id, 'q_test_2');
  assert.equal(filterAdminQuestionnaires(list, '02.12.2026')[0]?.id, 'q_test_1');
  assert.equal(filterAdminQuestionnaires(list, 'мальчик')[0]?.id, 'q_test_2');
  assert.equal(filterAdminQuestionnaires(list, 'несуществующий').length, 0);
});

test('buildAdminBackupJson produces valid formatted JSON array', () => {
  const parsed = JSON.parse(buildAdminBackupJson([sampleGirl]));
  assert.equal(Array.isArray(parsed), true);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'q_test_1');
});
