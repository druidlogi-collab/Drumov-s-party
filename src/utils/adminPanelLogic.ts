import {
  formatGuestSignature,
  formatVignetteDateBadge,
  type BabyQuestionnaire,
} from './revealLogic';

export interface AdminQuestionnaireSummary {
  total: number;
  girlCount: number;
  boyCount: number;
}

export function summarizeAdminQuestionnaires(
  items: readonly BabyQuestionnaire[]
): AdminQuestionnaireSummary {
  let girlCount = 0;
  let boyCount = 0;
  for (const item of items) {
    if (item.gender === 'boy') {
      boyCount += 1;
    } else {
      girlCount += 1;
    }
  }
  return {
    total: items.length,
    girlCount,
    boyCount,
  };
}

export function formatRussianQuestionnaireCount(count: number): string {
  const abs = Math.abs(Math.trunc(count));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) {
    return `${abs} анкет`;
  }
  if (mod10 === 1) {
    return `${abs} анкета`;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return `${abs} анкеты`;
  }
  return `${abs} анкет`;
}

export function filterAdminQuestionnaires(
  items: readonly BabyQuestionnaire[],
  rawQuery: string
): BabyQuestionnaire[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return [...items];
  }

  return items.filter((item) => {
    const signature = formatGuestSignature(item.parentName, item.relation).toLowerCase();
    const parentName = (item.parentName || '').toLowerCase();
    const relation = (item.relation || '').toLowerCase();
    const babyName = (item.babyName || '').toLowerCase();
    const familyWish = (item.familyWish || '').toLowerCase();
    const dateBadge = formatVignetteDateBadge(item.createdAtIso).toLowerCase();
    const genderLabel = item.gender === 'boy' ? 'мальчик малыш' : 'девочка малышка';

    return (
      signature.includes(query) ||
      parentName.includes(query) ||
      relation.includes(query) ||
      babyName.includes(query) ||
      familyWish.includes(query) ||
      dateBadge.includes(query) ||
      genderLabel.includes(query)
    );
  });
}

export function buildAdminBackupJson(items: readonly BabyQuestionnaire[]): string {
  return JSON.stringify(items, null, 2);
}
