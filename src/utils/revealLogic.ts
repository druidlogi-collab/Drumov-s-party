export type BabyGender = 'girl' | 'boy';
export type RevealBgColor = 'blue' | 'pink';

export type WishCornerPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'full-vignette';

export interface OrganizerConfig {
  secretGenderMode: 'guest_choice' | 'girl' | 'boy';
  contrastColorMode: boolean; // true = Girl on Blue, Boy on Pink (default true)
  pinCode: string;
  updatedAtIso?: string;
}

export const ADMIN_PIN_CODE = '4010';
export const PREDICTION_BOOK_PIN_CODE = '1501';

export const DEFAULT_ORGANIZER_CONFIG: OrganizerConfig = {
  secretGenderMode: 'girl',
  contrastColorMode: false,
  pinCode: ADMIN_PIN_CODE,
};

export function verifyOrganizerPin(inputPin: string, expectedPin = ADMIN_PIN_CODE): boolean {
  return inputPin.trim() === expectedPin;
}

export function verifyPredictionBookPin(
  inputPin: string,
  expectedPin = PREDICTION_BOOK_PIN_CODE
): boolean {
  return inputPin.trim() === expectedPin;
}

export interface BabyQuestionnaire {
  id: string;
  ownerId: string;
  parentName: string;
  relation?: string;
  vignetteRelation?: string;
  vignetteParentName?: string;
  vignetteSplitGenders?: [BabyGender, BabyGender];
  gender: BabyGender;
  babyName: string;
  eyeColor: string;
  hairColor: string;
  noseShape: string;
  resemblance: string;
  gait: string;
  character: string;
  appetite?: string;
  humor?: string;
  sleepHabit?: string;
  firstWord?: string;
  cuteTraits: string[];
  familyWish: string;
  voiceWishDataUrl?: string;
  voiceWishDurationSec?: number;
  guestPhotoDataUrl?: string;
  wishCorner?: WishCornerPosition;
  hasArrived?: boolean;
  finalBackgroundColor: RevealBgColor;
  createdAtIso: string;
  updatedAtIso?: string;
}

export interface QuestionnaireInput {
  parentName: string;
  relation?: string;
  vignetteRelation?: string;
  vignetteParentName?: string;
  vignetteSplitGenders?: [BabyGender, BabyGender];
  gender: BabyGender;
  babyName: string;
  eyeColor: string;
  hairColor: string;
  noseShape: string;
  resemblance: string;
  gait: string;
  character: string;
  appetite?: string;
  humor?: string;
  sleepHabit?: string;
  firstWord?: string;
  cuteTraits: string[];
  familyWish: string;
  voiceWishDataUrl?: string;
  voiceWishDurationSec?: number;
  guestPhotoDataUrl?: string;
  wishCorner?: WishCornerPosition;
  hasArrived?: boolean;
  customCreatedAtIso?: string;
  isManualAdminEntry?: boolean;
}

export function isSplitGenderVignette(
  splitGenders?: [BabyGender, BabyGender]
): splitGenders is [BabyGender, BabyGender] {
  return Boolean(
    splitGenders &&
      splitGenders.length === 2 &&
      (splitGenders[0] === 'boy' || splitGenders[0] === 'girl') &&
      (splitGenders[1] === 'boy' || splitGenders[1] === 'girl') &&
      splitGenders[0] !== splitGenders[1]
  );
}

export function formatVignetteBabyTitle(
  gender: BabyGender,
  splitGenders?: [BabyGender, BabyGender],
  uppercase = false
): string {
  if (isSplitGenderVignette(splitGenders)) {
    return uppercase ? 'МАЛЫШ(КА) ДРУМОВ(А)' : 'Малыш(ка) Друмов(а)';
  }
  if (gender === 'boy') {
    return uppercase ? 'МАЛЫШ ДРУМОВ ★' : 'Малыш Друмов ★';
  }
  return uppercase ? 'МАЛЫШКА ДРУМОВА ♛' : 'Малышка Друмова ♛';
}


export interface SuspenseStep {
  index: number;
  color: RevealBgColor;
  durationMs: number;
  wheelAngleDeg: number;
  labelRu: string;
  tempoPhase: 'fast' | 'medium' | 'slow';
}

export interface RevealPresentation {
  gender: BabyGender;
  finalBackgroundColor: RevealBgColor;
  headlineRu: string;
  subHeadlineRu: string;
  subtitleRu: string;
  oppositeColorExplanationRu: string;
  bgHex: string;
  accentHex: string;
  pureColorHoldSeconds: number;
}

export const PAIR_RELATION_OPTIONS = [
  'Папа и Мама',
  'Дедушка и Бабушка',
  'Дядя и Тетя',
  'Друзья семьи',
] as const;

export const RELATION_OPTIONS = [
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
];

export interface ParticipantSlotConfig {
  roleLabel: string;
  placeholder: string;
  colorTheme: 'blue' | 'pink';
}

export function isPairRelation(relation?: string): boolean {
  if (!relation) return false;
  const clean = relation.trim();
  return (
    (PAIR_RELATION_OPTIONS as readonly string[]).includes(clean) ||
    clean === 'Бабушка и Дедушка' ||
    clean === 'Дядя и Тётя'
  );
}

export function getRelationParticipantSlots(
  relation?: string
): ParticipantSlotConfig[] {
  const clean = (relation || '').trim();
  switch (clean) {
    case 'Папа и Мама':
      return [
        { roleLabel: 'Папа', placeholder: 'Имя папы', colorTheme: 'blue' },
        { roleLabel: 'Мама', placeholder: 'Имя мамы', colorTheme: 'pink' },
      ];
    case 'Дедушка и Бабушка':
    case 'Бабушка и Дедушка':
      return [
        { roleLabel: 'Дедушка', placeholder: 'Имя дедушки', colorTheme: 'blue' },
        { roleLabel: 'Бабушка', placeholder: 'Имя бабушки', colorTheme: 'pink' },
      ];
    case 'Дядя и Тетя':
    case 'Дядя и Тётя':
      return [
        { roleLabel: 'Дядя', placeholder: 'Имя дяди', colorTheme: 'blue' },
        { roleLabel: 'Тетя', placeholder: 'Имя тети', colorTheme: 'pink' },
      ];
    case 'Друзья семьи':
    case 'Друзья семьи Друмовых':
      return [
        { roleLabel: 'Друг семьи', placeholder: 'Имя друга семьи', colorTheme: 'blue' },
        { roleLabel: 'Подруга семьи', placeholder: 'Имя подруги семьи', colorTheme: 'pink' },
      ];
    case 'Друг семьи':
      return [
        { roleLabel: 'Друг семьи', placeholder: 'Имя друга семьи', colorTheme: 'blue' },
      ];
    case 'Папа':
      return [{ roleLabel: 'Папа', placeholder: 'Имя папы', colorTheme: 'blue' }];
    case 'Мама':
      return [{ roleLabel: 'Мама', placeholder: 'Имя мамы', colorTheme: 'pink' }];
    case 'Дедушка':
      return [{ roleLabel: 'Дедушка', placeholder: 'Имя дедушки', colorTheme: 'blue' }];
    case 'Бабушка':
      return [{ roleLabel: 'Бабушка', placeholder: 'Имя бабушки', colorTheme: 'pink' }];
    case 'Дядя':
      return [{ roleLabel: 'Дядя', placeholder: 'Имя дяди', colorTheme: 'blue' }];
    case 'Тетя':
    case 'Тётя':
      return [{ roleLabel: 'Тетя', placeholder: 'Имя тети', colorTheme: 'pink' }];
    default:
      return [{ roleLabel: clean || 'Гость', placeholder: 'Ваше имя', colorTheme: 'blue' }];
  }
}

export function getDefaultPairNames(relation?: string): [string, string] {
  const slots = getRelationParticipantSlots(relation);
  if (slots.length >= 2) {
    return [slots[0].roleLabel, slots[1].roleLabel];
  }
  return ['Участник 1', 'Участник 2'];
}

export function getIntroNameValidationError(
  relation: string | undefined,
  firstName: string,
  secondName: string
): string | null {
  const cleanRelation = (relation || '').trim();
  const slots = getRelationParticipantSlots(cleanRelation);
  const firstTrimmed = (firstName || '').trim();
  const secondTrimmed = (secondName || '').trim();

  if (isPairRelation(cleanRelation) && slots.length >= 2) {
    if (!firstTrimmed && !secondTrimmed) {
      switch (cleanRelation) {
        case 'Папа и Мама':
          return 'Пожалуйста, напишите имя папы и мамы';
        case 'Дедушка и Бабушка':
        case 'Бабушка и Дедушка':
          return 'Пожалуйста, напишите имя дедушки и бабушки';
        case 'Дядя и Тетя':
        case 'Дядя и Тётя':
          return 'Пожалуйста, напишите имя дяди и тёти';
        case 'Друзья семьи':
        case 'Друзья семьи Друмовых':
          return 'Пожалуйста, напишите имя друга и подруги семьи';
        default: {
          const secondGenitive = slots[1].placeholder
            .toLowerCase()
            .replace(/^имя\s+/i, '');
          return `Пожалуйста, напишите ${slots[0].placeholder.toLowerCase()} и ${secondGenitive}`;
        }
      }
    }
    if (!firstTrimmed) {
      return `Пожалуйста, напишите ${slots[0].placeholder.toLowerCase()}`;
    }
    if (!secondTrimmed) {
      return `Пожалуйста, напишите ${slots[1].placeholder.toLowerCase()}`;
    }
    return null;
  }

  if (!firstTrimmed) {
    return `Пожалуйста, напишите ${slots[0].placeholder.toLowerCase()}`;
  }
  return null;
}

/**
 * Formats "Сейчас отвечает: Папа (Виктор)", "Мама (Настя)", "Друг семьи (Дима)", etc.
 */
export function formatAnsweringTurnLabel(roleLabel: string, rawName: string): string {
  const cleanRole = (roleLabel || 'Гость').trim();
  let cleanName = (rawName || '').trim().replace(/\s+/g, ' ');
  if (!cleanName || cleanName.toLowerCase() === cleanRole.toLowerCase()) {
    return cleanRole;
  }
  // Strip duplicate role prefix if user typed e.g. "Папа Виктор" inside the "Имя папы" field
  if (cleanName.toLowerCase().startsWith(cleanRole.toLowerCase() + ' ')) {
    cleanName = cleanName.slice(cleanRole.length).trim();
  }
  if (!cleanName) {
    return cleanRole;
  }
  return `${cleanRole} (${cleanName})`;
}

/**
 * Splits a label or signature that contains parenthetical names like
 * "С любовью, Друзья семьи (Саша и Снежана)" or "Друг семьи (Саша)"
 * into a clean first line (`mainText`) and a symmetrical second line (`parensText`)
 * so that parenthetical names never break across lines awkwardly.
 */
export function splitTextWithParensToSecondLine(text: string): {
  mainText: string;
  parensText?: string;
} {
  const clean = (text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { mainText: '' };

  // Case 1: Single trailing parenthetical group, e.g. "С любовью, Друзья семьи (Саша и Снежана)"
  const trailingMatch = clean.match(/^(.*?)\s*(\([^()]+\))$/);
  if (trailingMatch && !trailingMatch[1].includes('(')) {
    const mainPart = trailingMatch[1].trim();
    const parensPart = trailingMatch[2].trim();
    if (mainPart) {
      return { mainText: mainPart, parensText: parensPart };
    }
  }

  // Case 2: Multiple parenthetical name groups, e.g. "Совместно: Друг семьи (Саша) и Подруга семьи (Снежана)"
  const allMatches = Array.from(clean.matchAll(/\(([^()]+)\)/g));
  if (allMatches.length >= 2) {
    const names = allMatches.map((m) => m[1].trim()).filter(Boolean);
    const strippedMain = clean
      .replace(/\s*\([^()]+\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (strippedMain && names.length > 0) {
      return {
        mainText: strippedMain,
        parensText: `(${names.join(' и ')})`,
      };
    }
  }

  return { mainText: clean };
}

/**
 * Resolves 1 or 2 participant names from the entered name field(s) and relation category.
 */
export function resolveParticipantNames(
  rawName: string,
  relation?: string,
  secondRawName?: string
): string[] {
  const firstClean = (rawName || '').trim().replace(/\s+/g, ' ');
  const secondClean = (secondRawName || '').trim().replace(/\s+/g, ' ');
  const pairDefaults = getDefaultPairNames(relation);

  // If explicit second name input is provided, use both
  if (secondClean) {
    return [firstClean || pairDefaults[0], secondClean];
  }

  // Check if firstClean contains two names separated by " и ", ",", "&", "+", "/"
  if (firstClean) {
    const splitParts = firstClean
      .split(/\s+(?:и|and|&|\+|\/)\s+|\s*[,&+/]\s*/iu)
      .map((part) => part.trim())
      .filter(Boolean);
    if (splitParts.length >= 2) {
      return [splitParts[0], splitParts[1]];
    }
  }

  if (isPairRelation(relation)) {
    if (!firstClean) {
      return [pairDefaults[0], pairDefaults[1]];
    }
    const words = firstClean.split(' ').filter(Boolean);
    const roleWords = new Set([
      'мама',
      'папа',
      'бабушка',
      'бабуля',
      'дедушка',
      'дедуля',
      'дядя',
      'тётя',
      'тетя',
      'друг',
      'подруга',
    ]);
    if (
      words.length === 2 &&
      !roleWords.has(words[0].toLowerCase()) &&
      !roleWords.has(words[1].toLowerCase())
    ) {
      return [words[0], words[1]];
    }
    return [firstClean, pairDefaults[1]];
  }

  return [firstClean || (relation || '').trim() || 'Гость'];
}

export function combinePairAnswer(
  p1Name: string,
  p1Answer: string,
  p2Name?: string,
  p2Answer?: string
): string {
  const a1 = (p1Answer || '').trim();
  const a2 = (p2Answer || '').trim();
  if (!p2Name || !a2 || a1 === a2) {
    return a1;
  }
  const n1 = (p1Name || '1').trim();
  const n2 = (p2Name || '2').trim();
  return `${n1}: ${a1} / ${n2}: ${a2}`.slice(0, 100);
}

export function combinePairBabyNames(
  p1BabyName: string,
  p2BabyName?: string
): string {
  const b1 = (p1BabyName || '').trim();
  const b2 = (p2BabyName || '').trim();
  if (!b2 || b1.toLowerCase() === b2.toLowerCase()) {
    return b1;
  }
  return `${b1} / ${b2}`.slice(0, 80);
}

function capitalizeSignatureWords(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower === 'и' || lower === 'семьи') {
        return lower;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Formats the vignette "С любовью, ..." signature as requested:
 * - Family roles ("Папа и Мама", "Дедушка и Бабушка", "Дядя и Тетя", "Папа", "Мама", "Дедушка", "Бабушка", "Дядя", "Тетя"):
 *   ONLY the role/characteristic WITHOUT the person's name (e.g. "Папа", "Мама", "Папа и Мама").
 * - Exception: "Друзья семьи" -> "Друзья семьи (Имя1 и Имя2)" and "Друг семьи" / "Подруга семьи" -> "Друг семьи (Имя)".
 */
export function formatVignetteSignature(parentName: string, relation?: string): string {
  const cleanRel = (relation || '').trim();
  const relLower = cleanRel.toLowerCase();

  if (relLower === 'папа и мама') return 'Папа и Мама';
  if (relLower === 'дедушка и бабушка' || relLower === 'бабушка и дедушка') {
    return 'Дедушка и Бабушка';
  }
  if (relLower === 'дядя и тетя' || relLower === 'дядя и тётя') {
    return 'Дядя и Тетя';
  }
  if (relLower === 'папа') return 'Папа';
  if (relLower === 'мама') return 'Мама';
  if (relLower === 'дедушка') return 'Дедушка';
  if (relLower === 'бабушка') return 'Бабушка';
  if (relLower === 'дядя') return 'Дядя';
  if (relLower === 'тетя' || relLower === 'тётя') return 'Тетя';

  const rawName = (parentName || '')
    .trim()
    .replace(
      /^(друзья семьи|друг семьи|подруга семьи|мама|мамочка|папа|папочка|бабушка|бабуля|дедушка|дедуля|тётя|тетя|дядя)\s+/iu,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();

  if (relLower === 'друзья семьи' || relLower === 'друзья семьи друмовых' || relLower === 'друзья') {
    if (rawName && rawName.toLowerCase() !== 'друзья семьи' && rawName.toLowerCase() !== 'друзья') {
      return `Друзья семьи (${capitalizeSignatureWords(rawName)})`;
    }
    return 'Друзья семьи';
  }

  if (relLower === 'друг семьи' || relLower === 'подруга семьи') {
    const roleTitle = relLower === 'подруга семьи' ? 'Подруга семьи' : 'Друг семьи';
    if (rawName && rawName.toLowerCase() !== relLower) {
      return `${roleTitle} (${capitalizeSignatureWords(rawName)})`;
    }
    return roleTitle;
  }

  if (cleanRel) {
    return capitalizeSignatureWords(cleanRel);
  }
  if (rawName) {
    return capitalizeSignatureWords(rawName);
  }
  return 'Любящий гость';
}

/**
 * Formats the guest's name and relation without duplicating the relation
 * when the guest already wrote e.g. "Мама", "Мама Настя", "Папа", "Тётя Наташа", "Дядя" in the name field,
 * or combines role + name naturally (e.g., relation="Мама", parentName="Настя" -> "Мама Настя").
 */
export function formatGuestSignature(parentName: string, relation?: string): string {
  // Collapse accidental repeated role words inside parentName itself (e.g. "Мама мама Настя" -> "Мама Настя")
  const rawName = (parentName || '')
    .trim()
    .replace(
      /(^|\s)(мама|мамочка|папа|папочка|бабушка|бабуля|дедушка|дедуля|тётя|тетя|дядя)(?:\s+\2)+(?=\s|$)/giu,
      '$1$2'
    )
    .replace(/\s+/g, ' ');
  const cleanRel = (relation || '').trim();

  if (!rawName) {
    return cleanRel || 'Любящий гость';
  }
  if (!cleanRel) {
    return rawName;
  }

  const nameLower = rawName.toLowerCase();
  const relLower = cleanRel.toLowerCase();

  // All role stems that mean the guest already wrote a role in their name field
  const allRoleStems = [
    'мама',
    'мамочка',
    'мамуля',
    'папа',
    'папочка',
    'папуля',
    'батя',
    'бабушка',
    'бабуля',
    'баба',
    'дедушка',
    'дедуля',
    'дед',
    'тётя',
    'тетя',
    'тётушка',
    'тетушка',
    'дядя',
    'дядюшка',
    'крёстная',
    'крестная',
    'крёстный',
    'крестный',
    'друг',
    'подруга',
    'друзья',
  ];

  if (
    nameLower === relLower ||
    nameLower.includes(relLower) ||
    allRoleStems.some((stem) => {
      const regex = new RegExp(`(^|\\s|·|-|,)${stem}(\\s|·|-|,|$)`, 'iu');
      return regex.test(nameLower);
    })
  ) {
    return rawName;
  }

  const prefixTitles = ['Мама', 'Папа', 'Бабушка', 'Дедушка', 'Тётя', 'Тетя', 'Дядя'];
  if (prefixTitles.includes(cleanRel)) {
    return `${cleanRel} ${rawName}`;
  }

  return `${rawName} · ${cleanRel}`;
}

const LEGACY_CIRCULAR_VIGNETTE_PHOTO_PATHS = new Set([
  '/assets/vignettes/q_1796240277297_u2xq_photo_tzkt9j.jpg',
  '/assets/vignettes/q_1796204655333_a2pn_photo_13dx6h.jpg',
  '/assets/vignettes/q_1796144738876_nmdb_photo_se2t7e.jpg',
  '/assets/vignettes/q_1796150175526_pm8x_photo_4jqdcs.jpg',
  '/assets/vignettes/q_1796035056687_lxyh_photo.jpg',
  '/assets/vignettes/q_1795982715251_elena_photo_nl6y2a.jpg',
  '/assets/vignettes/q_1795982715251_valera_photo_ht4f45.jpg',
]);

const LEGACY_CIRCULAR_VIGNETTE_VIDEO_PATHS = new Set([
  '/assets/vignettes/q_1796240277297_u2xq_live.mp4',
  '/assets/vignettes/q_1796204655333_a2pn_live.mp4',
  '/assets/vignettes/q_1796144738876_nmdb_live.mp4',
  '/assets/vignettes/q_1796150175526_pm8x_live_vpvb7w.mp4',
  '/assets/vignettes/q_1796035056687_lxyh_live.mp4',
  '/assets/vignettes/q_1795982715251_valera_elena_live.mp4',
]);

/**
 * Determines whether a questionnaire card with `wishCorner === 'full-vignette'`
 * should render as a full ready-made vignette (without wrapping inside the circular toy frame).
 * Preserves legacy circular built-in assets while rendering all new/uploaded/edited full-vignette videos directly.
 */
export function shouldRenderReadyMadeFullVignette(
  wishCorner: WishCornerPosition | undefined,
  photoSrc?: string,
  livePhotoDataUrl?: string
): boolean {
  if (wishCorner !== 'full-vignette') {
    return false;
  }
  const cleanPhoto = photoSrc ? photoSrc.split('?')[0].trim() : '';
  const cleanLive = livePhotoDataUrl ? livePhotoDataUrl.split('?')[0].trim() : '';
  if (cleanPhoto && LEGACY_CIRCULAR_VIGNETTE_PHOTO_PATHS.has(cleanPhoto)) {
    return false;
  }
  if (!cleanPhoto && cleanLive && LEGACY_CIRCULAR_VIGNETTE_VIDEO_PATHS.has(cleanLive)) {
    return false;
  }
  return true;
}

// 1. На кого будет похож малыш внешне?
export const RESEMBLANCE_OPTIONS = [
  'А) На маму 💗',
  'Б) На папу 💙',
  'В) 50/50 — смесь двух красавчиков 😂',
];

// 2. Чьи глаза унаследует?
export const EYE_COLOR_OPTIONS = [
  'А) Мамы 💗',
  'Б) Папы 💙',
  'В) Хамелеон (меняют оттенок!) ✨',
];

// 3. Чьи волосы будут?
export const HAIR_COLOR_OPTIONS = [
  'А) Мамины 💗',
  'Б) Папины 💙',
  'В) Как у дедушки 😂',
];

// 4. Чей будет носик?
export const GAIT_OPTIONS = [
  'А) Мамин 💗',
  'Б) Папин 💙',
  'В) Свой собственный — маленькая кнопочка! 🥰',
];

// 5. Кто будет главным авторитетом для малыша?
export const NOSE_SHAPE_OPTIONS = [
  'А) Мама 💗',
  'Б) Папа 💙',
  'В) Тот, кто чаще покупает подарки 😂🎁',
];

// 6. На кого малыш будет больше обижаться?
export const SLEEP_OPTIONS = [
  'А) На маму 💗',
  'Б) На папу 💙',
  'В) На обоих! 🙈😂',
];

// 7. Чью улыбку унаследует?
export const HUMOR_OPTIONS = [
  'А) Мамину 💗',
  'Б) Папину 💙',
  'В) Самую очаровательную! 😍✨',
];

// 8. Кто будет баловать малыша больше всех?
export const APPETITE_OPTIONS = [
  'А) Мама 💗',
  'Б) Папа 💙',
  'В) Бабушки и дедушки! 🍬😂',
];

// 9. Каким будет малыш по темпераменту?
export const CHARACTER_OPTIONS = [
  'А) Спокойный ангелочек 😇',
  'Б) Маленький ураган 🌪️',
  'В) Ангелочек только во сне 😂💤',
];

// 10. Каким будет первое слово малыша?
export const FIRST_WORD_OPTIONS = [
  'А) Мама 💗',
  'Б) Папа 💙',
  'В) Дай 🤲😂',
  'Г) Ам-ам 🍼😋',
  'Д) Нет 😎',
  'Е) Пиво 🍺😂',
  'Ж) Биби 🚗💨',
];

const LEGACY_OPTION_EMOJI_MAP: Record<string, string> = {
  'А) На маму ❤️': 'А) На маму 💗',
  'А) На маму 🩷': 'А) На маму 💗',
  'А) На маму': 'А) На маму 💗',
  'Б) На папу': 'Б) На папу 💙',
  'А) Мамы 🩷': 'А) Мамы 💗',
  'А) Мамы': 'А) Мамы 💗',
  'Б) Папы': 'Б) Папы 💙',
  'В) Хамелеон (меняют оттенок!)': 'В) Хамелеон (меняют оттенок!) ✨',
  'А) Мамины 🩷': 'А) Мамины 💗',
  'А) Мамины': 'А) Мамины 💗',
  'Б) Папины': 'Б) Папины 💙',
  'А) Мамин 🩷': 'А) Мамин 💗',
  'А) Мамин': 'А) Мамин 💗',
  'Б) Папин': 'Б) Папин 💙',
  'В) Свой собственный — маленькая кнопочка!': 'В) Свой собственный — маленькая кнопочка! 🥰',
  'А) Мама 🩷': 'А) Мама 💗',
  'А) Мама': 'А) Мама 💗',
  'Б) Папа': 'Б) Папа 💙',
  'В) Тот, кто чаще покупает подарки 😂': 'В) Тот, кто чаще покупает подарки 😂🎁',
  'В) На обоих!': 'В) На обоих! 🙈😂',
  'А) Мамину 🩷': 'А) Мамину 💗',
  'А) Мамину': 'А) Мамину 💗',
  'Б) Папину': 'Б) Папину 💙',
  'В) Самую очаровательную!': 'В) Самую очаровательную! 😍✨',
  'В) Бабушки и дедушки!': 'В) Бабушки и дедушки! 🍬😂',
  'В) Ангелочек только во сне 😂': 'В) Ангелочек только во сне 😂💤',
  'В) Дай': 'В) Дай 🤲😂',
  'Г) Ам-ам': 'Г) Ам-ам 🍼😋',
  'Д) Нет': 'Д) Нет 😎',
  'Е) Пиво 🍺': 'Е) Пиво 🍺😂',
  'Ж) Биби': 'Ж) Биби 🚗💨',
};

export function upgradeOptionEmojiLabel(val: string | undefined): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (LEGACY_OPTION_EMOJI_MAP[trimmed]) {
    return LEGACY_OPTION_EMOJI_MAP[trimmed];
  }
  return val.replace(/🩷/g, '💗').replace(/🩵/g, '💙');
}

export function upgradeQuestionnaireEmojiLabels<T extends {
  resemblance?: string;
  eyeColor?: string;
  hairColor?: string;
  gait?: string;
  noseShape?: string;
  sleepHabit?: string;
  humor?: string;
  humorTrait?: string;
  appetite?: string;
  character?: string;
  characterTrait?: string;
  firstWord?: string;
  cuteTraits?: string[];
  parentName?: string;
  babyName?: string;
  familyWish?: string;
}>(q: T): T {
  const rawChar = q.character || q.characterTrait || CHARACTER_OPTIONS[0];
  return {
    ...q,
    parentName: typeof q.parentName === 'string' ? q.parentName : 'Гость',
    babyName: typeof q.babyName === 'string' ? q.babyName : '',
    familyWish: typeof q.familyWish === 'string' ? q.familyWish : '',
    resemblance: upgradeOptionEmojiLabel(q.resemblance) || q.resemblance || RESEMBLANCE_OPTIONS[0],
    eyeColor: upgradeOptionEmojiLabel(q.eyeColor) || q.eyeColor || EYE_COLOR_OPTIONS[0],
    hairColor: upgradeOptionEmojiLabel(q.hairColor) || q.hairColor || HAIR_COLOR_OPTIONS[0],
    gait: upgradeOptionEmojiLabel(q.gait) || q.gait || GAIT_OPTIONS[0],
    noseShape: upgradeOptionEmojiLabel(q.noseShape) || q.noseShape || NOSE_SHAPE_OPTIONS[0],
    sleepHabit: upgradeOptionEmojiLabel(q.sleepHabit) || q.sleepHabit || SLEEP_OPTIONS[0],
    humor: upgradeOptionEmojiLabel(q.humor) || q.humor || HUMOR_OPTIONS[0],
    humorTrait: upgradeOptionEmojiLabel(q.humorTrait) || q.humorTrait,
    appetite: upgradeOptionEmojiLabel(q.appetite) || q.appetite || APPETITE_OPTIONS[0],
    character: upgradeOptionEmojiLabel(rawChar) || rawChar,
    characterTrait: upgradeOptionEmojiLabel(q.characterTrait) || q.characterTrait,
    firstWord: upgradeOptionEmojiLabel(q.firstWord) || q.firstWord || FIRST_WORD_OPTIONS[0],
    cuteTraits: Array.isArray(q.cuteTraits) ? q.cuteTraits : [],
  };
}

export const MAMA_THREE_TRAITS = [
  {
    id: 'mama_eyes',
    stickerKind: 'eye_mama' as const,
  },
  {
    id: 'mama_brows_hair',
    stickerKind: 'brow_mama' as const,
  },
  {
    id: 'mama_smile_lips',
    stickerKind: 'smile_mama' as const,
  },
] as const;

export const PAPA_THREE_TRAITS = [
  {
    id: 'papa_eyes',
    stickerKind: 'eye_papa' as const,
  },
  {
    id: 'papa_hair_brows',
    stickerKind: 'brow_papa' as const,
  },
  {
    id: 'papa_nose_chin',
    stickerKind: 'nose_papa' as const,
  },
] as const;

const EXPLICIT_MALE_BABY_NAMES = new Set([
  'александр',
  'алексей',
  'анатолий',
  'андрей',
  'антон',
  'аркадий',
  'арсений',
  'артем',
  'артемий',
  'артур',
  'богдан',
  'борис',
  'вадим',
  'валентин',
  'валерий',
  'василий',
  'виктор',
  'виталий',
  'владимир',
  'владислав',
  'всеволод',
  'вячеслав',
  'гавриил',
  'гаврила',
  'геннадий',
  'георгий',
  'герман',
  'глеб',
  'гордей',
  'григорий',
  'давид',
  'дамир',
  'даниил',
  'данил',
  'данила',
  'демид',
  'денис',
  'дмитрий',
  'добрыня',
  'евгений',
  'егор',
  'елисей',
  'захар',
  'иван',
  'игнат',
  'игнатий',
  'игорь',
  'илья',
  'камиль',
  'кирилл',
  'клим',
  'константин',
  'кузьма',
  'лев',
  'лео',
  'леон',
  'леонид',
  'лука',
  'макар',
  'максим',
  'марат',
  'марк',
  'марсель',
  'матвей',
  'мирон',
  'михаил',
  'назар',
  'никита',
  'николай',
  'олег',
  'павел',
  'петр',
  'платон',
  'прохор',
  'рафаэль',
  'ринат',
  'роберт',
  'родион',
  'роман',
  'ростислав',
  'руслан',
  'савва',
  'савелий',
  'святослав',
  'семен',
  'серафим',
  'сергей',
  'станислав',
  'степан',
  'тагир',
  'тигран',
  'тимофей',
  'тимур',
  'тихон',
  'трофим',
  'федор',
  'филипп',
  'фома',
  'эдуард',
  'эльдар',
  'эмиль',
  'юрий',
  'яков',
  'ян',
  'ярослав',
  // Common male diminutives ending in -а/-я
  'валера',
  'валерик',
  'вася',
  'веня',
  'витя',
  'вова',
  'вовка',
  'гена',
  'генка',
  'гоша',
  'гриша',
  'даня',
  'данюша',
  'данилка',
  'дима',
  'димка',
  'димуля',
  'ерема',
  'жека',
  'жора',
  'илюша',
  'илюха',
  'кирюша',
  'кирюха',
  'коля',
  'колян',
  'костя',
  'кузя',
  'леня',
  'леха',
  'леша',
  'алеша',
  'матюша',
  'мироша',
  'митя',
  'миша',
  'мишутка',
  'никитка',
  'паша',
  'пашка',
  'павлуша',
  'петя',
  'петька',
  'рома',
  'ромка',
  'руся',
  'сава',
  'саня',
  'санек',
  'сема',
  'сеня',
  'серега',
  'сережа',
  'слава',
  'степа',
  'степка',
  'тема',
  'тима',
  'тимоша',
  'тимоха',
  'толя',
  'тоха',
  'федя',
  'филя',
  'юра',
  'юрка',
  'яша',
  'яшка',
  'андрюша',
  'антоша',
  'антоха',
  'аркаша',
  'артюша',
  'боря',
  'ваня',
  'ванюша',
]);

const EXPLICIT_FEMALE_BABY_NAMES = new Set([
  'аврора',
  'агата',
  'агния',
  'аделина',
  'адель',
  'александра',
  'алена',
  'алина',
  'алиса',
  'алла',
  'альбина',
  'амалия',
  'амелия',
  'амина',
  'анастасия',
  'ангелина',
  'анна',
  'антонина',
  'арина',
  'ася',
  'белла',
  'валентина',
  'валерия',
  'варвара',
  'василиса',
  'вера',
  'вероника',
  'виктория',
  'виолетта',
  'виталина',
  'влада',
  'владислава',
  'галина',
  'дарина',
  'дарья',
  'диана',
  'ева',
  'евгения',
  'евдокия',
  'екатерина',
  'елена',
  'елизавета',
  'есения',
  'жанна',
  'жасмин',
  'зарина',
  'злата',
  'зоя',
  'инга',
  'инна',
  'ирина',
  'камилла',
  'карина',
  'каролина',
  'кармен',
  'кира',
  'клавдия',
  'кристина',
  'ксения',
  'лада',
  'лариса',
  'лейла',
  'лидия',
  'лилия',
  'лилит',
  'лия',
  'любовь',
  'людмила',
  'майя',
  'маргарита',
  'марианна',
  'марина',
  'мария',
  'марта',
  'марьяна',
  'мелания',
  'милана',
  'милена',
  'мирослава',
  'мишель',
  'мия',
  'надежда',
  'наталия',
  'наталья',
  'ника',
  'николь',
  'нина',
  'нинель',
  'оксана',
  'олеся',
  'оливия',
  'ольга',
  'паулина',
  'пелагея',
  'полина',
  'раиса',
  'рахиль',
  'регина',
  'римма',
  'роза',
  'руслана',
  'руфь',
  'сабина',
  'сара',
  'светлана',
  'серафима',
  'снежана',
  'софия',
  'софья',
  'стефания',
  'таисия',
  'тамара',
  'татьяна',
  'теона',
  'тея',
  'ульяна',
  'фаина',
  'эвелина',
  'элина',
  'элла',
  'эльвира',
  'эмилия',
  'эмма',
  'юлия',
  'яна',
  'ярослава',
  'ясмина',
  // Common female diminutives
  'настя',
  'катя',
  'даша',
  'маша',
  'аня',
  'оля',
  'таня',
  'наташа',
  'лена',
  'ира',
  'света',
  'юля',
  'вика',
  'лера',
  'ксюша',
  'поля',
  'соня',
  'лиза',
  'варя',
  'рита',
  'кристя',
  'мила',
  'аля',
  'надюша',
  'надя',
  'люба',
]);

/**
 * Automatically detects the gender ('boy' | 'girl') of a manually typed baby name
 * so the baby name input and gender selection immediately highlight in blue or pink.
 */
export function detectBabyNameGender(rawName: string): BabyGender | null {
  if (!rawName || typeof rawName !== 'string') return null;
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/^[^a-zа-я]+/i, '');
  if (!cleaned) return null;

  const firstToken = cleaned.split(/[\s,/-]+/).filter(Boolean)[0] || '';
  if (firstToken.length < 2) return null;

  if (EXPLICIT_MALE_BABY_NAMES.has(firstToken)) {
    return 'boy';
  }
  if (EXPLICIT_FEMALE_BABY_NAMES.has(firstToken)) {
    return 'girl';
  }

  // Morphological rules for Russian / Slavic / European first names
  if (firstToken.endsWith('а') || firstToken.endsWith('я') || firstToken.endsWith('a') || firstToken.endsWith('ia') || firstToken.endsWith('ya')) {
    return 'girl';
  }

  if (firstToken.endsWith('ь')) {
    return EXPLICIT_FEMALE_BABY_NAMES.has(firstToken) ? 'girl' : 'boy';
  }

  if (/[бвгджзйклмнпрстфхцчшщbcdfghjklmnpqrstvwxz]$/i.test(firstToken)) {
    return 'boy';
  }

  return null;
}

/**
 * Picks either Mom's ('mama') or Dad's ('papa') face shape randomly (or deterministically when a seed is given).
 */
export function pickRandomParentFaceShape(seed?: string): 'mama' | 'papa' {
  if (seed && seed.trim()) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 2 === 0 ? 'mama' : 'papa';
  }
  return Math.random() < 0.5 ? 'mama' : 'papa';
}

/**
 * Picks either Mom's ('mama') or Dad's ('papa') eyebrow shape randomly for the baby portrait.
 */
export function pickRandomParentEyebrows(): 'mama' | 'papa' {
  return Math.random() < 0.5 ? 'mama' : 'papa';
}

/**
 * Picks either Mom's ('mama') or Dad's ('papa') eyelashes randomly for the baby portrait.
 * Never mentioned or indicated anywhere in text or UI.
 */
export function pickRandomParentEyelashes(seed?: string): 'mama' | 'papa' {
  if (!seed || !seed.trim()) {
    return Math.random() < 0.5 ? 'mama' : 'papa';
  }
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 1) & 1) === 0 ? 'mama' : 'papa';
}

export interface BabyAppearanceInput {
  gender?: BabyGender;
  actualGender?: BabyGender; // Revealed gender (e.g., when guest picked 'boy' + all male traits, but a 'girl' appears)
  resemblance?: string;
  eyeColor?: string;
  hairColor?: string;
  noseChoice?: string; // Question 4 ("Чей будет носик?")
  authorityChoice?: string; // Question 5
  smileChoice?: string; // Question 7 ("Чью улыбку унаследует?")
  temperament?: string; // Question 9
  randomFaceParent?: 'mama' | 'papa'; // Random parent face shape override ("Добавь рандомно форму лица выбирай либо мамы либо папы")
  randomBrowParent?: 'mama' | 'papa'; // Random parent eyebrows override (never mentioned in text)
  randomEyelashParent?: 'mama' | 'papa'; // Random parent eyelashes override (never mentioned in text)
  randomBeautyMark?: 'mama_chin' | 'papa_cheek'; // Random parent beauty mark override (Mom's chin mole vs Dad's cheek mole — never mentioned in text)
}

export interface BabyAppearanceProfile {
  gender: BabyGender;
  colorPalette: 'pink' | 'blue';
  isCrossGenderAdapted: boolean;
  adaptationNoteRu: string;
  // 1. Primary Trait: Eyes (kept as #1)
  eyeTrait: {
    variant: 'mama_brown_almond' | 'papa_grey_green' | 'blend_hazel_emerald';
    irisOuter: string;
    irisMid: string;
    irisInner: string;
    rim: string;
    isMamaEyes: boolean;
    isPapaEyes: boolean;
  };
  // 2. Detailed Nose Shape (from Question 4 "Чей будет носик?" + parent resemblance)
  noseTrait: {
    variant: 'mama_neat' | 'papa_sculpted' | 'button_blend';
    bridgeStyle: 'soft_curved' | 'straight_sculpted' | 'infant_button';
    tipWidth: 'delicate' | 'defined_wings' | 'round_button';
  };
  // 3. Face Oval & Chin Contour (modeled after Mom Nastya's heart-oval or Dad Victor's sculpted square-oval)
  faceOval: {
    variant: 'mama_soft_oval' | 'papa_strong_chin' | 'balanced_infant';
    faceShapeParent: 'mama' | 'papa';
    jawContourPath: string;
    hasStrongChinHighlight: boolean;
  };
  // 4. Hairstyle & Hair Color
  hairTrait: {
    style: 'mama_sleek' | 'papa_crop' | 'curly_blend';
    genderAdaptedStyle:
      | 'girl_mama_sleek'
      | 'girl_papa_soft_waves'
      | 'girl_curly_blend'
      | 'boy_papa_crop'
      | 'boy_mama_locks'
      | 'boy_curly_crop';
    primaryHex: string;
    secondaryHex: string;
    highlightHex: string;
    hasCenterPart: boolean;
    hasPastelBow: boolean;
  };
  // 5. Eyebrows
  browTrait: {
    variant:
      | 'mama_sable_arch'
      | 'mama_boyish_arch'
      | 'papa_wide_straight'
      | 'papa_soft_feminine';
    strokeHex: string;
  };
  // 6. Smile & Lips
  smileTrait: {
    variant:
      | 'mama_full_rosy'
      | 'papa_composed_confident'
      | 'papa_feminine_rosy';
    lipFillHex: string;
    smileStrokeHex: string;
    hasCharmingDimples: boolean;
  };
  // 7. Two additional unique gender/parent characteristics (on top of #1 Eyes)
  uniqueGenderCharacteristics: [string, string];
  // 8. Barely noticeable infant beauty mark inherited from either Mom (chin) or Dad (cheek) — never mentioned in text
  beautyMarkPlacement: 'mama_chin' | 'papa_cheek';
  // 9. Eyelashes randomly inherited from either Mom or Dad — always drawn on every child, never mentioned in text
  eyelashTrait: {
    parent: 'mama' | 'papa';
    variant: 'mama_curved_lush' | 'papa_straight_natural';
  };
}

/**
 * Analyzes questionnaire answers and generates a detailed, parent-resembling
 * appearance profile for the baby.
 * When all male traits (and even male gender in the questionnaire) are chosen
 * but a girl appears (actualGender === 'girl' or gender === 'girl'), the algorithm
 * adapts Papa's traits into a harmonious feminine visualization in a pink palette.
 * Performs the symmetric adaptation for a boy with Mama's traits and for all mixed combinations.
 */
export function computeBabyAppearanceProfile(
  input: BabyAppearanceInput
): BabyAppearanceProfile {
  const resLower = (input.resemblance || '').toLowerCase();
  const eyeLower = (input.eyeColor || '').toLowerCase();
  const hairLower = (input.hairColor || '').toLowerCase();
  const noseLower = (input.noseChoice || input.authorityChoice || '').toLowerCase();
  const smileLower = (input.smileChoice || '').toLowerCase();

  const hasMamaRes = resLower.includes('мам');
  const hasPapaRes = resLower.includes('пап');
  const isMamaResemblance = hasMamaRes && !hasPapaRes;
  const isPapaResemblance = hasPapaRes && !hasMamaRes;
  const isFiftyFifty = (!hasMamaRes && !hasPapaRes) || (hasMamaRes && hasPapaRes);

  const hasMamaEye = eyeLower.includes('мам') && !eyeLower.includes('пап');
  const hasPapaEye = eyeLower.includes('пап') && !eyeLower.includes('мам');
  const hasBothEyes = eyeLower.includes('мам') && eyeLower.includes('пап');

  const hasMamaHair = hairLower.includes('мам') && !hairLower.includes('пап');
  const hasPapaHair = hairLower.includes('пап') && !hairLower.includes('мам');
  const hasBothHair = hairLower.includes('мам') && hairLower.includes('пап');

  const hasMamaNose = noseLower.includes('мам') && !noseLower.includes('пап');
  const hasPapaNose = noseLower.includes('пап') && !noseLower.includes('мам');
  const hasBothNose = noseLower.includes('мам') && noseLower.includes('пап');

  const hasMamaSmile = smileLower.includes('мам') && !smileLower.includes('пап');
  const hasPapaSmile = smileLower.includes('пап') && !smileLower.includes('мам');

  // Effective baby gender: actualGender (from reveal) takes precedence over questionnaire gender
  const resolvedGender: BabyGender =
    input.actualGender ||
    (input.gender === 'boy' || (!input.gender && isPapaResemblance) ? 'boy' : 'girl');

  const colorPalette: 'pink' | 'blue' = resolvedGender === 'girl' ? 'pink' : 'blue';

  // Count how many male (Papa) vs female (Mama) traits were chosen
  const papaTraitCount =
    (isPapaResemblance ? 1 : 0) +
    (hasPapaEye ? 1 : 0) +
    (hasPapaHair ? 1 : 0) +
    (hasPapaNose ? 1 : 0) +
    (hasPapaSmile ? 1 : 0);

  const mamaTraitCount =
    (isMamaResemblance ? 1 : 0) +
    (hasMamaEye ? 1 : 0) +
    (hasMamaHair ? 1 : 0) +
    (hasMamaNose ? 1 : 0) +
    (hasMamaSmile ? 1 : 0);

  const isCrossGenderAdapted =
    (resolvedGender === 'girl' && (papaTraitCount >= 2 || input.gender === 'boy')) ||
    (resolvedGender === 'boy' && (mamaTraitCount >= 2 || input.gender === 'girl'));

  const adaptationNoteRu =
    resolvedGender === 'girl'
      ? papaTraitCount >= 2
        ? 'Папины черты бережно адаптированы в нежный образ малышки в розовой палитре'
        : mamaTraitCount >= 2
          ? 'Нежные мамины черты в образе малышки в розовой палитре'
          : 'Гармоничное сочетание черт мамы и папы в нежном образе девочки'
      : mamaTraitCount >= 2
        ? 'Мамины черты бережно адаптированы в образ маленького джентльмена в голубой палитре'
        : papaTraitCount >= 2
          ? 'Выразительные папины черты в образе малыша в голубой палитре'
          : 'Гармоничное сочетание черт папы и мамы в образе мальчика';

  // 1. Primary Trait: Eyes (Mom Nastya's deep brown almond vs Dad Victor's grey-green/olive vs Chameleon hazel-emerald)
  let eyeTrait: BabyAppearanceProfile['eyeTrait'];
  if (
    hasBothEyes ||
    eyeLower.includes('хамелеон') ||
    eyeLower.includes('сюрприз') ||
    eyeLower.includes('обоих')
  ) {
    eyeTrait = {
      variant: 'blend_hazel_emerald',
      irisOuter: '#2B3622',
      irisMid: '#526B46',
      irisInner: '#9C844B',
      rim: '#1E2417',
      isMamaEyes: true,
      isPapaEyes: true,
    };
  } else if (hasMamaEye || eyeLower.includes('карие') || eyeLower.includes('настин')) {
    eyeTrait = {
      variant: 'mama_brown_almond',
      irisOuter: '#2B1408',
      irisMid: '#5A2D14',
      irisInner: '#965428',
      rim: '#1E0D04',
      isMamaEyes: true,
      isPapaEyes: false,
    };
  } else if (
    hasPapaEye ||
    eyeLower.includes('зелён') ||
    eyeLower.includes('зелен') ||
    eyeLower.includes('изумруд')
  ) {
    eyeTrait = {
      variant: 'papa_grey_green',
      irisOuter: '#233B32',
      irisMid: '#3E6656',
      irisInner: '#78A390',
      rim: '#172822',
      isMamaEyes: false,
      isPapaEyes: true,
    };
  } else if (isPapaResemblance) {
    eyeTrait = {
      variant: 'papa_grey_green',
      irisOuter: '#233B32',
      irisMid: '#3E6656',
      irisInner: '#78A390',
      rim: '#172822',
      isMamaEyes: false,
      isPapaEyes: true,
    };
  } else {
    eyeTrait = {
      variant: 'mama_brown_almond',
      irisOuter: '#2B1408',
      irisMid: '#5A2D14',
      irisInner: '#965428',
      rim: '#1E0D04',
      isMamaEyes: true,
      isPapaEyes: false,
    };
  }

  // 2. Nose Shape (Question 4: "Чей будет носик?" — Мамин vs Папин vs Кнопочка)
  let noseTrait: BabyAppearanceProfile['noseTrait'];
  if (hasBothNose || noseLower.includes('кноп') || noseLower.includes('собствен')) {
    noseTrait = {
      variant: 'button_blend',
      bridgeStyle: 'infant_button',
      tipWidth: 'round_button',
    };
  } else if (hasPapaNose || (!hasMamaNose && isPapaResemblance)) {
    noseTrait = {
      variant: 'papa_sculpted',
      bridgeStyle: 'straight_sculpted',
      tipWidth: resolvedGender === 'girl' ? 'delicate' : 'defined_wings',
    };
  } else if (hasMamaNose || (!hasPapaNose && isMamaResemblance)) {
    noseTrait = {
      variant: 'mama_neat',
      bridgeStyle: 'soft_curved',
      tipWidth: 'delicate',
    };
  } else {
    noseTrait = {
      variant: 'button_blend',
      bridgeStyle: 'infant_button',
      tipWidth: 'round_button',
    };
  }

  // 3. Face Contour (plump, round 1-year-old infant cheeks with Mom Nastya's soft chin vs Dad Victor's structured baby chin)
  const mamaOvalPath =
    resolvedGender === 'boy'
      ? 'M 54 126 C 52 68, 88 44, 140 44 C 192 44, 228 68, 226 126 C 228 160, 212 186, 182 197 C 166 203, 152 204.5, 140 204.5 C 128 204.5, 114 203, 98 197 C 68 186, 52 160, 54 126 Z'
      : 'M 55 126 C 53 68, 89 44, 140 44 C 191 44, 227 68, 225 126 C 227 159, 211 185, 181 196.5 C 165 202.5, 151 204, 140 204 C 129 204, 115 202.5, 99 196.5 C 69 185, 53 159, 55 126 Z';

  const papaSquareOvalPath =
    resolvedGender === 'girl'
      ? 'M 54 126 C 52 68, 88 44, 140 44 C 192 44, 228 68, 226 126 C 228 160, 213 186, 185 197 C 169 203, 154 204.5, 140 204.5 C 126 204.5, 111 203, 95 197 C 67 186, 52 160, 54 126 Z'
      : 'M 53 126 C 51 68, 87 44, 140 44 C 193 44, 229 68, 227 126 C 229 161, 214 187, 187 197.5 C 171 203.5, 155 205, 140 205 C 125 205, 109 203.5, 93 197.5 C 66 187, 51 161, 53 126 Z';

  let faceOval: BabyAppearanceProfile['faceOval'];
  if (input.randomFaceParent === 'papa') {
    faceOval = {
      variant: 'papa_strong_chin',
      faceShapeParent: 'papa',
      jawContourPath: papaSquareOvalPath,
      hasStrongChinHighlight: true,
    };
  } else if (input.randomFaceParent === 'mama') {
    faceOval = {
      variant: 'mama_soft_oval',
      faceShapeParent: 'mama',
      jawContourPath: mamaOvalPath,
      hasStrongChinHighlight: resolvedGender === 'boy',
    };
  } else if (isPapaResemblance) {
    faceOval = {
      variant: 'papa_strong_chin',
      faceShapeParent: 'papa',
      jawContourPath: papaSquareOvalPath,
      hasStrongChinHighlight: true,
    };
  } else if (isMamaResemblance) {
    faceOval = {
      variant: 'mama_soft_oval',
      faceShapeParent: 'mama',
      jawContourPath: mamaOvalPath,
      hasStrongChinHighlight: resolvedGender === 'boy',
    };
  } else {
    const randomFallbackParent: 'mama' | 'papa' = resolvedGender === 'boy' ? 'papa' : 'mama';
    faceOval = {
      variant: 'balanced_infant',
      faceShapeParent: randomFallbackParent,
      jawContourPath: randomFallbackParent === 'papa' ? papaSquareOvalPath : mamaOvalPath,
      hasStrongChinHighlight: resolvedGender === 'boy',
    };
  }

  // 4. Hairstyle & Hair Color (warm, soft infant chestnut shades for Mom Nastya & Dad Victor)
  let hairTrait: BabyAppearanceProfile['hairTrait'];
  if (hasBothHair || hairLower.includes('дедушк') || hairLower.includes('кудр')) {
    hairTrait = {
      style: 'curly_blend',
      genderAdaptedStyle: resolvedGender === 'girl' ? 'girl_curly_blend' : 'boy_curly_crop',
      primaryHex: '#523628',
      secondaryHex: '#6E4B38',
      highlightHex: '#946B54',
      hasCenterPart: resolvedGender === 'girl',
      hasPastelBow: resolvedGender === 'girl',
    };
  } else if (hasMamaHair || hairLower.includes('каштан') || hairLower.includes('тёмн')) {
    hairTrait = {
      style: 'mama_sleek',
      genderAdaptedStyle: resolvedGender === 'girl' ? 'girl_mama_sleek' : 'boy_mama_locks',
      primaryHex: '#462B1F',
      secondaryHex: '#613D2D',
      highlightHex: '#875B46',
      hasCenterPart: resolvedGender === 'girl',
      hasPastelBow: resolvedGender === 'girl',
    };
  } else if (hasPapaHair || hairLower.includes('рус') || isPapaResemblance) {
    hairTrait = {
      style: 'papa_crop',
      genderAdaptedStyle: resolvedGender === 'girl' ? 'girl_papa_soft_waves' : 'boy_papa_crop',
      primaryHex: '#593E2F',
      secondaryHex: '#755441',
      highlightHex: '#9C7660',
      hasCenterPart: false,
      hasPastelBow: resolvedGender === 'girl',
    };
  } else {
    hairTrait = {
      style: resolvedGender === 'boy' ? 'papa_crop' : 'curly_blend',
      genderAdaptedStyle: resolvedGender === 'girl' ? 'girl_curly_blend' : 'boy_curly_crop',
      primaryHex: '#4E3325',
      secondaryHex: '#6A4735',
      highlightHex: '#8E644E',
      hasCenterPart: resolvedGender === 'girl',
      hasPastelBow: resolvedGender === 'girl',
    };
  }

  // 5. Eyebrows — randomly inherited from either Mom or Dad when rendered in BabyAvatarBuilder (never mentioned in text)
  const papaBrowDominant =
    (isPapaResemblance && !hasMamaHair) ||
    (isFiftyFifty && hasPapaHair) ||
    papaTraitCount > mamaTraitCount;

  const browParent: 'mama' | 'papa' =
    input.randomBrowParent === 'mama' || input.randomBrowParent === 'papa'
      ? input.randomBrowParent
      : papaBrowDominant
        ? 'papa'
        : 'mama';

  const browTrait: BabyAppearanceProfile['browTrait'] =
    browParent === 'papa'
      ? resolvedGender === 'girl'
        ? { variant: 'papa_soft_feminine', strokeHex: '#463022' }
        : { variant: 'papa_wide_straight', strokeHex: '#463022' }
      : resolvedGender === 'boy'
        ? { variant: 'mama_boyish_arch', strokeHex: '#3B2318' }
        : { variant: 'mama_sable_arch', strokeHex: '#3B2318' };

  // 6. Smile & Lips (natural masculine tone for boys, rosy for girls)
  const isCharmingBeam = smileLower.includes('очаровательн');
  const useMamaLips =
    smileLower.includes('мам') || (isMamaResemblance && !smileLower.includes('пап'));
  const usePapaLips =
    smileLower.includes('пап') || (isPapaResemblance && !smileLower.includes('мам'));

  const smileTrait: BabyAppearanceProfile['smileTrait'] =
    usePapaLips && !useMamaLips
      ? resolvedGender === 'girl'
        ? {
            variant: 'papa_feminine_rosy',
            lipFillHex: '#EB8496',
            smileStrokeHex: '#B85265',
            hasCharmingDimples: true,
          }
        : {
            variant: 'papa_composed_confident',
            lipFillHex: '#D89688',
            smileStrokeHex: '#9E5A4C',
            hasCharmingDimples: isCharmingBeam || true,
          }
      : {
          variant: 'mama_full_rosy',
          lipFillHex: resolvedGender === 'boy' ? '#DA988A' : '#EE8B9E',
          smileStrokeHex: resolvedGender === 'boy' ? '#9E5A4C' : '#BA5269',
          hasCharmingDimples: isCharmingBeam || isMamaResemblance,
        };

  // 7. Two additional unique characteristics per gender (preserving Eyes as #1, without mentioning face oval, eyebrows, eyelashes, or beauty mark)
  const uniqueGenderCharacteristics: [string, string] =
    resolvedGender === 'girl'
      ? papaTraitCount >= 2
        ? [
            'Папин благородный оттенок прямых волос с нежным розовым бантиком',
            'Утончённые папины черты в нежном девичьем образе и розовой гамме',
          ]
        : [
            'Мамин тёмно-каштановый оттенок волос с нежным розовым бантиком',
            'Мамина лучезарная улыбка, аккуратный носик и нежные пухлые губки',
          ]
      : mamaTraitCount >= 2
        ? [
            'Мамин тёплый каштановый оттенок прямых волос в аккуратной мальчишеской стрижке',
            'Мамина нежная улыбка и выразительный взгляд маленького богатыря',
          ]
        : [
            'Папина аккуратная мальчишеская стрижка и тёплый оттенок волос',
            'Аккуратный папин носик и уверенная улыбка в нежно-голубой гамме',
          ];

  const beautyMarkPlacement: 'mama_chin' | 'papa_cheek' =
    input.randomBeautyMark === 'mama_chin' || input.randomBeautyMark === 'papa_cheek'
      ? input.randomBeautyMark
      : pickRandomParentBeautyMark();

  const eyelashParent: 'mama' | 'papa' =
    input.randomEyelashParent === 'mama' || input.randomEyelashParent === 'papa'
      ? input.randomEyelashParent
      : pickRandomParentEyelashes();

  const eyelashTrait: BabyAppearanceProfile['eyelashTrait'] = {
    parent: eyelashParent,
    variant: eyelashParent === 'papa' ? 'papa_straight_natural' : 'mama_curved_lush',
  };

  return {
    gender: resolvedGender,
    colorPalette,
    isCrossGenderAdapted,
    adaptationNoteRu,
    eyeTrait,
    noseTrait,
    faceOval,
    hairTrait,
    browTrait,
    smileTrait,
    uniqueGenderCharacteristics,
    beautyMarkPlacement,
    eyelashTrait,
  };
}

export const CUTE_TRAITS_OPTIONS = [
  'Мамины выразительные карие миндалевидные глаза',
  'Мамин тёплый каштановый оттенок мягких детских локонов',
  'Мамина нежная улыбка, пухлые губки и аккуратный носик',
  'Папины глубокие серо-зелёные глаза со спокойным взглядом',
  'Папины широкие прямые брови и короткая стрижка «бокс»',
  'Папин чёткий скульптурный носик и волевой подбородок',
];

export interface PoeticWishPreset {
  id: string;
  title: string;
  categoryLabel: string;
  text: string;
}

export const POETIC_WISH_PRESETS: PoeticWishPreset[] = [
  {
    id: 'love',
    title: 'Любовь и Тепло',
    categoryLabel: 'Безграничная любовь',
    text: 'Пусть этот мир окружит тебя безграничной любовью, теплом родных сердец и самой счастливой судьбой!',
  },
  {
    id: 'health',
    title: 'Здоровье и Сила',
    categoryLabel: 'Богатырское здоровье',
    text: 'Расти сильным духом и крепким телом, с богатырским здоровьем и надёжными крыльями за спиной!',
  },
  {
    id: 'dreams',
    title: 'Мудрость и Мечты',
    categoryLabel: 'Светлые мечты',
    text: 'Пусть каждый твой шаг будет озарён любознательностью, большими мечтами, умом и яркими победами!',
  },
  {
    id: 'joy',
    title: 'Солнце и Радость',
    categoryLabel: 'Звонкий смех',
    text: 'Пусть твой звонкий смех каждый день наполняет дом семьи Друмовых светом, а глазки всегда сияют от искреннего счастья!',
  },
];

/**
 * Returns the reveal background color:
 * Always matches the baby's gender by default (contrastColorMode = false):
 * - Girl ('girl') -> 'pink' (Розовый фон)
 * - Boy ('boy') -> 'blue' (Синий фон)
 */
export function getOppositeRevealColor(
  gender: BabyGender,
  contrastColorMode = false
): RevealBgColor {
  if (!contrastColorMode) {
    return gender === 'girl' ? 'pink' : 'blue';
  }
  return gender === 'girl' ? 'blue' : 'pink';
}

export function getRevealPresentation(
  gender: BabyGender,
  contrastColorMode = false
): RevealPresentation {
  const finalBackgroundColor = getOppositeRevealColor(gender, contrastColorMode);
  if (gender === 'girl') {
    return {
      gender: 'girl',
      finalBackgroundColor,
      headlineRu: 'МАЛЫШКА ДРУМОВА',
      subHeadlineRu: 'ЭТО ДЕВОЧКА!',
      subtitleRu:
        finalBackgroundColor === 'blue'
          ? 'Поздравляем Семью Друмовых! На синем фоне раскрыта главная тайна — у вас будет чудесная доченька!'
          : 'Поздравляем Семью Друмовых! У вас будет чудесная доченька!',
      oppositeColorExplanationRu:
        finalBackgroundColor === 'blue'
          ? 'Спец-контраст Семьи Друмовых: «МАЛЫШКА ДРУМОВА» на синем фоне'
          : 'Классический режим: «МАЛЫШКА ДРУМОВА» на розовом фоне',
      bgHex: finalBackgroundColor === 'blue' ? '#1D4ED8' : '#DB2777',
      accentHex: finalBackgroundColor === 'blue' ? '#93C5FD' : '#F9A8D4',
      pureColorHoldSeconds: 7,
    };
  }
  return {
    gender: 'boy',
    finalBackgroundColor,
    headlineRu: 'МАЛЫШ ДРУМОВ',
    subHeadlineRu: 'ЭТО МАЛЬЧИК!',
    subtitleRu:
      finalBackgroundColor === 'pink'
        ? 'Поздравляем Семью Друмовых! На розовом фоне раскрыта главная тайна — у вас будет богатырь-сыночек!'
        : 'Поздравляем Семью Друмовых! У вас будет богатырь-сыночек!',
    oppositeColorExplanationRu:
      finalBackgroundColor === 'pink'
        ? 'Спец-контраст Семьи Друмовых: «МАЛЫШ ДРУМОВ» на розовом фоне'
        : 'Классический режим: «МАЛЫШ ДРУМОВ» на синем фоне',
    bgHex: finalBackgroundColor === 'pink' ? '#DB2777' : '#1D4ED8',
    accentHex: finalBackgroundColor === 'pink' ? '#F9A8D4' : '#93C5FD',
    pureColorHoldSeconds: 7,
  };
}

/**
 * Generates the decelerating Fortune Roulette schedule after the 3-2-1 countdown.
 * Starts lightning-fast (65ms) and progressively slows down to 1150ms with wheel rotation angles.
 */
export function buildSuspenseSchedule(
  finalGender: BabyGender,
  contrastColorMode = false
): SuspenseStep[] {
  // Extended by 7 seconds as requested (+7000ms, total ~12.2s of thrilling deceleration)
  const durations = [
    65, 75, 85, 100, 120, 145, 175, 210, 250, 295, 350, 415, 490, 580, 680, 800,
    940, 1100, 1280, 1480, 1700,
  ];
  const targetFinalColor = getOppositeRevealColor(finalGender, contrastColorMode);
  const lastSuspenseColor: RevealBgColor =
    targetFinalColor === 'blue' ? 'pink' : 'blue';

  const totalSteps = durations.length;
  let cumulativeAngle = 0;

  return durations.map((durationMs, index) => {
    const distanceFromEnd = totalSteps - 1 - index;
    const color: RevealBgColor =
      distanceFromEnd % 2 === 0
        ? lastSuspenseColor
        : lastSuspenseColor === 'pink'
          ? 'blue'
          : 'pink';

    // Rotate wheel by 45 deg per click segment
    cumulativeAngle += 45;

    const tempoPhase: 'fast' | 'medium' | 'slow' =
      durationMs < 180 ? 'fast' : durationMs < 450 ? 'medium' : 'slow';

    const labelRu =
      color === 'pink'
        ? 'Сектор Розовый... Колесо крутится!'
        : 'Сектор Синий... Затаите дыхание!';

    return {
      index,
      color,
      durationMs,
      wheelAngleDeg: cumulativeAngle,
      labelRu,
      tempoPhase,
    };
  });
}

/**
 * Computes exact resting angle for the roulette wheel so the pointer at 12 o'clock
 * stops strictly on the dividing boundary line BETWEEN two sectors (so it is ambiguous who won!).
 * Sectors 0..7 are 45° wide and centered at 0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°.
 * Rotating clockwise onto 202.5° (for pink/girl) approaches through Pink (Girl) and places
 * Pink (♛) on the right side of the dividing peg, so hitting the final peg naturally bends the
 * pointer deep into the Pink (Girl) sector ("прям вот-вот и укажет на девочку") before springing
 * upright onto the divider boundary. Symmetrically 247.5° does the same for Blue (Boy).
 */
export function computeRouletteTargetAngle(
  targetColor: RevealBgColor,
  totalSpins = 16
): number {
  const offset = targetColor === 'pink' ? 202.5 : 247.5;
  return totalSpins * 360 + offset;
}

/**
 * Returns true if the given wheel angle places a sector dividing boundary line (22.5° + k * 45°)
 * directly beneath the 12 o'clock top pointer (within 0.5° tolerance).
 */
export function isAngleBetweenSectors(wheelAngleDeg: number): boolean {
  const distFromBoundary = Math.abs((((wheelAngleDeg - 22.5) % 45) + 45) % 45);
  return distFromBoundary < 0.5 || Math.abs(distFromBoundary - 45) < 0.5;
}

/**
 * Determines which sector color ('pink' | 'blue') is positioned directly beneath the 12 o'clock top pointer
 * at any given wheel rotation angle in degrees.
 * Since Sector 0 is centered at 0° (spanning -22.5° to +22.5°), adding 22.5° aligns sector boundaries to multiples of 45°.
 */
export function getSectorColorAtAngle(wheelAngleDeg: number): RevealBgColor {
  const normAngle = ((360 - (wheelAngleDeg % 360)) % 360 + 360) % 360;
  const shifted = (normAngle + 22.5) % 360;
  const sectorIdx = Math.floor(shifted / 45) % 8;
  return sectorIdx % 2 === 0 ? 'pink' : 'blue';
}

export const ROULETTE_DURATION_MS = 19100;
export const ROULETTE_FINAL_PEG_HIT_PROGRESS = 0.705;
export const ROULETTE_SUSPENSE_SWELL_PROGRESS = 0.732;
export const ROULETTE_SPLIT_LOCK_PROGRESS = 0.941;
export const ROULETTE_POINTER_SETTLE_END = 0.996;
export const ROULETTE_POST_STOP_HOLD_MS = 1750;
export const ROULETTE_POST_STOP_FADE_LEAD_MS = 360;

/**
 * Smooth C^1 continuous friction deceleration curve for a dramatic Wheel of Fortune spin.
 * Crawls slowly across the final approach sector over ~2.3s into the dividing peg
 * at progress = 0.705 (~13.47s), pushes deeply past the boundary (+7.4°..+7.8°) over a prolonged
 * +1.5s suspense bend as if about to cross onto the Boy sector, then rolls back cleanly onto targetAngle.
 */
export function computeRouletteProgressAngle(
  progress: number,
  startAngle: number,
  targetAngle: number
): number {
  const clamped = Math.max(0, Math.min(1, progress));
  const span = targetAngle - startAngle;
  const k = 0.0175;
  const p = 3.05;

  if (clamped <= ROULETTE_FINAL_PEG_HIT_PROGRESS) {
    const u = clamped / ROULETTE_FINAL_PEG_HIT_PROGRESS;
    const inv = 1 - u;
    const easeOut = k * u + (1 - k) * (1 - Math.pow(inv, p));
    return startAngle + span * easeOut;
  }

  const tau = (clamped - ROULETTE_FINAL_PEG_HIT_PROGRESS) / (1 - ROULETTE_FINAL_PEG_HIT_PROGRESS);
  if (tau >= 0.992) {
    return targetAngle;
  }

  // Exact C^1 velocity match with Phase A arrival speed
  const incomingSlopeTau =
    span * ((k / ROULETTE_FINAL_PEG_HIT_PROGRESS) * (1 - ROULETTE_FINAL_PEG_HIT_PROGRESS));
  const peakGive = Math.min(7.4, incomingSlopeTau * 0.165);

  if (tau < 0.30) {
    // Deep forward push past the peg edge (C^1 Hermite from 0 with incoming slope to peakGive)
    const u = tau / 0.30;
    const u2 = u * u;
    const u3 = u2 * u;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    return targetAngle + h10 * (incomingSlopeTau * 0.30) + h01 * peakGive;
  }

  if (tau < 0.80) {
    // Prolonged (+1.5s) razor's-edge suspense hold with intense second-breath surge pushing the Boy sector under 12 o'clock
    const u = (tau - 0.30) / 0.50;
    const sinPiU = Math.sin(Math.PI * u);
    const secondBreathSurge = 0.68 * sinPiU * sinPiU;
    const settleDip = 0.62 * (0.5 - 0.5 * Math.cos(Math.PI * u));
    return targetAngle + peakGive - settleDip + secondBreathSurge;
  }

  // Velvet cushioned roll-back onto the exact dividing boundary
  const endHoldGive = peakGive - 0.62;
  const u = (tau - 0.80) / 0.192;
  const give = endHoldGive * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * u), 1.2);
  return targetAngle + give;
}

/**
 * Computes the physical flapper/pointer deflection angle (in degrees) driven smoothly by peg contact.
 * Pre-yields smoothly ~5.5° before the final peg, bends deeply (~-38°) over a prolonged +1.5s strain
 * as if millimeters from snapping over onto the Boy sector with elastic tremors, then glides back to 0°.
 */
export function computeRoulettePointerDeflection(
  wheelAngleDeg: number,
  progress: number
): number {
  if (progress >= ROULETTE_POINTER_SETTLE_END || wheelAngleDeg <= 2) return 0;

  const distPastPeg = (((wheelAngleDeg + 22.5) % 45) + 45) % 45;
  const distToNextPeg = (45 - distPastPeg) % 45;

  if (progress >= ROULETTE_FINAL_PEG_HIT_PROGRESS) {
    const tau = Math.min(
      1,
      (progress - ROULETTE_FINAL_PEG_HIT_PROGRESS) /
        (ROULETTE_POINTER_SETTLE_END - ROULETTE_FINAL_PEG_HIT_PROGRESS)
    );
    if (tau >= 0.992 || tau >= 1) return 0;

    if (tau < 0.30) {
      // C^1 Hermite continuation from pre-hit slope (-8.2°) into steep near-crossover bend (-35.6°)
      const u = tau / 0.30;
      const u2 = u * u;
      const u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      return h00 * -8.2 + h10 * -33.5 + h01 * -35.6;
    }

    if (tau < 0.80) {
      // Prolonged (+1.5s) razor's-edge strain leaning up to ~-38.4° with tense elastic micro-tremor
      const u = (tau - 0.30) / 0.50;
      const sinU = Math.sin(Math.PI * u);
      const secondBreathPress = -2.45 * sinU * sinU;
      const breathTremor = -0.82 * sinU * sinU * Math.sin(Math.PI * u * 5);
      return -35.6 + 2.6 * (0.5 - 0.5 * Math.cos(Math.PI * u)) + secondBreathPress + breathTremor;
    }

    // Velvet cushioned elastic spring-back onto the dividing peg ("но нет — останавливается на отбойнике")
    const u = (tau - 0.80) / 0.192;
    return -33.0 * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * u), 1.12);
  }

  // Approach contact against the final peg (-5.5°..0° before targetAngle)
  if (progress >= 0.636 && distToNextPeg <= 5.5) {
    const a = Math.max(0, Math.min(1, (5.5 - distToNextPeg) / 5.5));
    return -8.2 * Math.pow(a, 1.6);
  }

  // Normal peg clicks along the spin: contact window spans -3° before peg through +13° after peg
  const shiftedDist = (distPastPeg + 3) % 45;
  if (shiftedDist < 16) {
    const t = shiftedDist / 16;
    const preFinalFade =
      progress > 0.604 ? Math.max(0, (0.636 - progress) / 0.032) : 1;
    const speedFactor = Math.max(0.32, 1 - progress * 0.58) * preFinalFade;
    const kick = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.68);
    return -21 * speedFactor * kick;
  }
  return 0;
}

/**
 * Subtle flexible blade skew (in degrees) synced continuously with pointer deflection under extreme peg pressure.
 */
export function computeRoulettePointerFlexSkew(
  wheelAngleDeg: number,
  progress: number
): number {
  if (progress < 0.636 || progress >= ROULETTE_POINTER_SETTLE_END) {
    return 0;
  }
  const deflection = computeRoulettePointerDeflection(wheelAngleDeg, progress);
  return Math.max(0, Math.min(10.5, -deflection * 0.28));
}

export interface RouletteStageState {
  teasedPegColor: RevealBgColor;
  liveSectorColor: RevealBgColor;
  isPreFinalTease: boolean;
  isFinalPegHold: boolean;
  isSplitLocked: boolean;
  glowIntensity: number;
}

/**
 * Resolves live visual state (active color, tease phase, split-lock trigger, and rim/pointer glow intensity)
 * for any frame of the roulette spin so visual accents remain tightly synchronized with wheel physics.
 */
export function computeRouletteStageState(
  progress: number,
  currentAngleDeg: number,
  targetFinalColor: RevealBgColor
): RouletteStageState {
  const clamped = Math.max(0, Math.min(1, progress));
  // Because targetFinalColor ('pink' for girl -> 202.5°, 'blue' for boy -> 247.5°) places the same color
  // on the approach + right-bend side, the teased sector matches targetFinalColor right up until the blue-pink lock.
  const teasedPegColor = targetFinalColor;
  const isSplitLocked = clamped >= ROULETTE_SPLIT_LOCK_PROGRESS;
  const isPreFinalTease = clamped >= 0.636 && !isSplitLocked;
  const isFinalPegHold = clamped >= ROULETTE_FINAL_PEG_HIT_PROGRESS && !isSplitLocked;
  const liveSectorColor: RevealBgColor =
    isSplitLocked || isPreFinalTease
      ? teasedPegColor
      : getSectorColorAtAngle(currentAngleDeg);

  let glowIntensity = 0;
  if (isFinalPegHold) {
    const holdP =
      (clamped - ROULETTE_FINAL_PEG_HIT_PROGRESS) /
      (ROULETTE_SPLIT_LOCK_PROGRESS - ROULETTE_FINAL_PEG_HIT_PROGRESS);
    glowIntensity = 0.45 + 0.55 * Math.sin(Math.min(1, holdP) * Math.PI);
  } else if (isPreFinalTease) {
    const rampP = (clamped - 0.636) / (ROULETTE_FINAL_PEG_HIT_PROGRESS - 0.636);
    glowIntensity = 0.45 * Math.max(0, Math.min(1, rampP));
  }

  return {
    teasedPegColor,
    liveSectorColor,
    isPreFinalTease,
    isFinalPegHold,
    isSplitLocked,
    glowIntensity,
  };
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof QuestionnaireInput, string>>;
}

/**
 * Checks whether a question answer using a custom write-in option (e.g. "Г) ..." or "З) ...")
 * has non-empty user-provided text.
 * If the answer does not use the custom option prefix, returns true (preset option).
 */
export function isCustomOptionAnswerValid(
  answer: string,
  customOptionLetter = 'Г',
  presetOptions: string[] = []
): boolean {
  const trimmed = (answer || '').trim();
  if (!trimmed) return false;
  if (presetOptions.includes(trimmed)) return true;

  const customPrefix = `${customOptionLetter})`;
  if (trimmed.startsWith(customPrefix)) {
    const customBody = trimmed.slice(customPrefix.length).trim();
    if (!customBody || customBody.toLowerCase() === 'свой вариант') {
      return false;
    }
    return true;
  }

  return true;
}

export function validateQuestionStepAnswer(
  answer: string,
  presetOptions: string[],
  customOptionLetter = 'Г'
): { valid: boolean; error?: string } {
  const trimmed = (answer || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: `Пожалуйста, выберите вариант ответа или заполните пункт «${customOptionLetter}»`,
    };
  }
  if (!isCustomOptionAnswerValid(trimmed, customOptionLetter, presetOptions)) {
    return {
      valid: false,
      error: `Вы выбрали вариант «${customOptionLetter}» — пожалуйста, впишите свой ответ в поле!`,
    };
  }
  return { valid: true };
}

function hasInvalidCustomSegment(
  combinedOrSingleAnswer: string,
  customLetter: string,
  presetOptions: string[]
): boolean {
  const raw = (combinedOrSingleAnswer || '').trim();
  if (!raw) return true;
  // Support pair-combined answers ("Папа: Г) ... / Мама: А) ...") as well as single answers
  const segments = raw.includes(' / ')
    ? raw.split(' / ').map((seg) => {
        const colonIdx = seg.indexOf(': ');
        return colonIdx >= 0 ? seg.slice(colonIdx + 2).trim() : seg.trim();
      })
    : [raw];

  return segments.some((seg) => !isCustomOptionAnswerValid(seg, customLetter, presetOptions));
}

export function validateQuestionnaireInput(input: QuestionnaireInput): ValidationResult {
  const errors: Partial<Record<keyof QuestionnaireInput, string>> = {};

  const parentName = input.parentName.trim();
  if (!parentName) {
    errors.parentName = 'Пожалуйста, укажите ваше имя (например: Настя, Виктор, Наташа)';
  } else if (parentName.length > 80) {
    errors.parentName = 'Имя не должно превышать 80 символов';
  }

  if (input.gender !== 'girl' && input.gender !== 'boy') {
    errors.gender = 'Выберите прогноз пола малыша';
  }

  const babyName = input.babyName.trim();
  if (!babyName) {
    errors.babyName = 'Пожалуйста, напишите вариант имени малыша';
  } else if (babyName.length > 80) {
    errors.babyName = 'Имя малыша не должно превышать 80 символов';
  }

  if (hasInvalidCustomSegment(input.resemblance, 'Г', RESEMBLANCE_OPTIONS)) {
    errors.resemblance = 'Укажите, на кого будет похож малыш (впишите свой вариант для «Г»)';
  }
  if (hasInvalidCustomSegment(input.eyeColor, 'Г', EYE_COLOR_OPTIONS)) {
    errors.eyeColor = 'Выберите чьи глазки или впишите свой вариант для «Г»';
  }
  if (hasInvalidCustomSegment(input.hairColor, 'Г', HAIR_COLOR_OPTIONS)) {
    errors.hairColor = 'Выберите чьи волосики или впишите свой вариант для «Г»';
  }
  if (hasInvalidCustomSegment(input.gait, 'Г', GAIT_OPTIONS)) {
    errors.gait = 'Выберите чей носик или впишите свой вариант для «Г»';
  }
  if (hasInvalidCustomSegment(input.noseShape, 'Г', NOSE_SHAPE_OPTIONS)) {
    errors.noseShape = 'Выберите авторитет или впишите свой вариант для «Г»';
  }
  if (input.sleepHabit && hasInvalidCustomSegment(input.sleepHabit, 'Г', SLEEP_OPTIONS)) {
    errors.sleepHabit = 'Впишите свой вариант ответа для пункта «Г»';
  }
  if (input.humor && hasInvalidCustomSegment(input.humor, 'Г', HUMOR_OPTIONS)) {
    errors.humor = 'Впишите свой вариант ответа для пункта «Г»';
  }
  if (input.appetite && hasInvalidCustomSegment(input.appetite, 'Г', APPETITE_OPTIONS)) {
    errors.appetite = 'Впишите свой вариант ответа для пункта «Г»';
  }
  if (hasInvalidCustomSegment(input.character, 'Г', CHARACTER_OPTIONS)) {
    errors.character = 'Выберите темперамент малыша или впишите свой вариант для «Г»';
  }
  if (input.firstWord && hasInvalidCustomSegment(input.firstWord, 'З', FIRST_WORD_OPTIONS)) {
    errors.firstWord = 'Впишите свой вариант первого слова для пункта «З»';
  }
  if (!Array.isArray(input.cuteTraits) || input.cuteTraits.length === 0) {
    errors.cuteTraits = 'Выберите хотя бы одну милую черту малыша';
  } else if (input.cuteTraits.length > 8) {
    errors.cuteTraits = 'Можно выбрать не более 8 черт';
  }
  if (input.familyWish.trim().length > 300) {
    errors.familyWish = 'Пожелание не должно превышать 300 символов';
  }
  if (
    !input.guestPhotoDataUrl ||
    !input.guestPhotoDataUrl.trim() ||
    input.guestPhotoDataUrl.trim().startsWith('data:image/svg+xml')
  ) {
    errors.guestPhotoDataUrl =
      'Пожалуйста, запишите 5-секундную видео-виньетку «Ваш Live» в конце анкеты — это обязательный шаг, после которого можно узнать пол!';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function createQuestionnaireRecord(
  input: QuestionnaireInput,
  ownerId = 'local_family_member',
  id?: string,
  nowIso?: string
): BabyQuestionnaire {
  // Pack extra traits into cuteTraits if provided so Firestore strict schema is 100% preserved
  const enrichedTraits = [...input.cuteTraits];
  const cleanTraits = enrichedTraits
    .map((t) => t.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 8);

  const generatedId =
    id || `quest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const resolvedCreatedAtIso =
    input.customCreatedAtIso?.trim() || nowIso || new Date().toISOString();

  return {
    id: generatedId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    ownerId: ownerId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'local_user',
    parentName: input.parentName.trim().slice(0, 80),
    relation: input.relation || 'Друзья',
    vignetteRelation: input.vignetteRelation || input.relation || 'Друзья',
    vignetteParentName: (input.vignetteParentName || input.parentName).trim().slice(0, 80),
    vignetteSplitGenders: isSplitGenderVignette(input.vignetteSplitGenders)
      ? [input.vignetteSplitGenders[0], input.vignetteSplitGenders[1]]
      : undefined,
    gender: input.gender,
    babyName: input.babyName.trim().slice(0, 80),
    eyeColor: input.eyeColor.trim().slice(0, 100),
    hairColor: input.hairColor.trim().slice(0, 100),
    noseShape: input.noseShape.trim().slice(0, 100),
    resemblance: input.resemblance.trim().slice(0, 100),
    gait: input.gait.trim().slice(0, 100),
    character: input.character.trim().slice(0, 100),
    appetite: input.appetite || APPETITE_OPTIONS[0],
    humor: input.humor || HUMOR_OPTIONS[0],
    sleepHabit: input.sleepHabit || SLEEP_OPTIONS[0],
    firstWord: input.firstWord || FIRST_WORD_OPTIONS[0],
    cuteTraits: cleanTraits,
    familyWish: input.familyWish.trim().slice(0, 300),
    voiceWishDataUrl: input.voiceWishDataUrl,
    voiceWishDurationSec: input.voiceWishDurationSec,
    guestPhotoDataUrl: input.guestPhotoDataUrl,
    wishCorner: input.wishCorner || 'bottom-right',
    hasArrived: Boolean(input.hasArrived),
    finalBackgroundColor: getOppositeRevealColor(input.gender, false),
    createdAtIso: resolvedCreatedAtIso,
    updatedAtIso: input.isManualAdminEntry ? resolvedCreatedAtIso : undefined,
  };
}

/**
 * Checks whether an edited questionnaire actually differs from the original record
 * (ignoring updatedAtIso metadata) so saving without changes never marks it "редактировано".
 */
export function hasQuestionnaireEdits(
  original: BabyQuestionnaire,
  candidate: BabyQuestionnaire
): boolean {
  const norm = (val?: string) => (val || '').trim();
  if (
    norm(original.parentName) !== norm(candidate.parentName) ||
    norm(original.relation) !== norm(candidate.relation) ||
    norm(original.vignetteRelation) !== norm(candidate.vignetteRelation) ||
    norm(original.vignetteParentName) !== norm(candidate.vignetteParentName) ||
    original.gender !== candidate.gender ||
    norm(original.babyName) !== norm(candidate.babyName) ||
    norm(original.eyeColor) !== norm(candidate.eyeColor) ||
    norm(original.hairColor) !== norm(candidate.hairColor) ||
    norm(original.noseShape) !== norm(candidate.noseShape) ||
    norm(original.resemblance) !== norm(candidate.resemblance) ||
    norm(original.gait) !== norm(candidate.gait) ||
    norm(original.character) !== norm(candidate.character) ||
    norm(original.appetite) !== norm(candidate.appetite) ||
    norm(original.humor) !== norm(candidate.humor) ||
    norm(original.sleepHabit) !== norm(candidate.sleepHabit) ||
    norm(original.firstWord) !== norm(candidate.firstWord) ||
    norm(original.familyWish) !== norm(candidate.familyWish) ||
    norm(original.guestPhotoDataUrl) !== norm(candidate.guestPhotoDataUrl) ||
    norm(original.voiceWishDataUrl) !== norm(candidate.voiceWishDataUrl) ||
    (original.wishCorner || 'bottom-right') !== (candidate.wishCorner || 'bottom-right')
  ) {
    return true;
  }

  const origTraits = original.cuteTraits || [];
  const candTraits = candidate.cuteTraits || [];
  if (origTraits.length !== candTraits.length) return true;
  for (let i = 0; i < origTraits.length; i++) {
    if (norm(origTraits[i]) !== norm(candTraits[i])) return true;
  }

  const origSplit = original.vignetteSplitGenders;
  const candSplit = candidate.vignetteSplitGenders;
  if (Boolean(origSplit) !== Boolean(candSplit)) return true;
  if (origSplit && candSplit && (origSplit[0] !== candSplit[0] || origSplit[1] !== candSplit[1])) {
    return true;
  }

  const origMs = Date.parse(original.createdAtIso || '');
  const candMs = Date.parse(candidate.createdAtIso || '');
  if (Number.isFinite(origMs) && Number.isFinite(candMs)) {
    if (Math.abs(origMs - candMs) > 1000) return true;
  } else if (norm(original.createdAtIso) !== norm(candidate.createdAtIso)) {
    return true;
  }

  return false;
}

export function toggleQuestionnaireArrival(
  items: BabyQuestionnaire[],
  id: string
): BabyQuestionnaire[] {
  return items.map((item) =>
    item.id === id ? { ...item, hasArrived: !item.hasArrived } : item
  );
}

/**
 * Computes a normalized canonical identity key for a questionnaire participant ("лицо")
 * so duplicate questionnaires by the same person can be reliably detected.
 */
export function getQuestionnairePersonIdentityKey(
  item: Pick<BabyQuestionnaire, 'parentName' | 'relation'>
): string {
  const sig = formatGuestSignature(item.parentName, item.relation)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[·.,!?;:()"'«»—–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return sig || 'гость';
}

/**
 * Deduplicates questionnaires strictly by unique record `id`, preserving any attached
 * photo or Live video vignette while ensuring questionnaires submitted from different devices
 * (even with the same family role or name) are ALWAYS kept and never dropped.
 */
const PINNED_FAMILY_SORT_INDEX: Record<string, number> = {
  q_1796240277297_u2xq_2: 0,
  q_1796204655333_a2pn_1: 1,
  q_1796240277297_u2xq_1: 2,
  q_1796144738876_nmdb_1: 3,
  q_1796060459338_9ful_1: 4,
  q_1796150175526_pm8x_1: 5,
  q_1796060459547_jzni_1: 6,
  q_1796060498246_s4ri_1: 7,
  q_1796035056687_lxyh_2: 8,
  q_1795982715251_elena_2: 9,
  q_1796035056687_lxyh_1: 10,
  q_1795982715251_valera_1: 11,
};

/**
 * Deterministic newest-first questionnaire comparator with canonical pinned-order
 * and unique ID tie-breaking so cards never jump/swap during async state merges.
 */
export function compareQuestionnairesNewestFirst(
  a: Pick<BabyQuestionnaire, 'id' | 'createdAtIso'>,
  b: Pick<BabyQuestionnaire, 'id' | 'createdAtIso'>
): number {
  const isoA = a.createdAtIso || '';
  const isoB = b.createdAtIso || '';
  const msA = Date.parse(isoA);
  const msB = Date.parse(isoB);

  if (Number.isFinite(msA) && Number.isFinite(msB)) {
    if (msB !== msA) {
      return msB - msA;
    }
  } else if (isoA !== isoB) {
    return isoB.localeCompare(isoA);
  }

  const pinnedA = PINNED_FAMILY_SORT_INDEX[a.id];
  const pinnedB = PINNED_FAMILY_SORT_INDEX[b.id];
  if (pinnedA !== undefined && pinnedB !== undefined) {
    return pinnedA - pinnedB;
  }
  if (pinnedA !== undefined) return -1;
  if (pinnedB !== undefined) return 1;

  return (a.id || '').localeCompare(b.id || '');
}

export function deduplicateQuestionnairesKeepOriginal(
  items: BabyQuestionnaire[]
): {
  kept: BabyQuestionnaire[];
  removedIds: string[];
} {
  const validItems = items.filter((item) => item && typeof item.id === 'string');

  const indexed = validItems.map((item, idx) => ({ item, idx }));
  indexed.sort((a, b) => {
    const timeA = a.item.createdAtIso || '';
    const timeB = b.item.createdAtIso || '';
    if (timeA !== timeB) {
      return timeA.localeCompare(timeB);
    }
    return b.idx - a.idx;
  });

  const keptById = new Map<string, BabyQuestionnaire>();
  const removedIds: string[] = [];

  for (const { item } of indexed) {
    const existing = keptById.get(item.id);
    if (!existing) {
      keptById.set(item.id, item);
    } else {
      if (
        (!existing.guestPhotoDataUrl && item.guestPhotoDataUrl) ||
        (!existing.voiceWishDataUrl && item.voiceWishDataUrl)
      ) {
        keptById.set(item.id, {
          ...existing,
          ...item,
          guestPhotoDataUrl: existing.guestPhotoDataUrl || item.guestPhotoDataUrl,
          voiceWishDataUrl: existing.voiceWishDataUrl || item.voiceWishDataUrl,
        });
      }
    }
  }

  const kept = Array.from(keptById.values()).sort(compareQuestionnairesNewestFirst);

  return { kept, removedIds };
}

export const DUPLICATE_SUBMISSION_WINDOW_MS = 15_000;

function extractPairBaseId(id?: string): string {
  const clean = (id || '').trim();
  if (clean.endsWith('_1') || clean.endsWith('_2')) {
    return clean.slice(0, -2);
  }
  return clean;
}

function extractSubmissionTimestampFromId(id?: string): number | null {
  if (!id) return null;
  const match = id.match(/^q_(\d{10,15})_/);
  if (!match) return null;
  const ms = Number(match[1]);
  return Number.isFinite(ms) ? ms : null;
}

export function buildQuestionnaireSubmissionFingerprint(
  item: Pick<
    BabyQuestionnaire,
    | 'ownerId'
    | 'relation'
    | 'vignetteRelation'
    | 'parentName'
    | 'babyName'
    | 'gender'
    | 'resemblance'
    | 'eyeColor'
    | 'hairColor'
    | 'gait'
    | 'noseShape'
    | 'sleepHabit'
    | 'humor'
    | 'appetite'
    | 'character'
    | 'firstWord'
    | 'familyWish'
  >
): string {
  const norm = (v?: string) => (v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return [
    norm(item.ownerId),
    norm(item.relation),
    norm(item.vignetteRelation),
    norm(item.parentName),
    norm(item.babyName),
    item.gender === 'boy' ? 'boy' : 'girl',
    norm(item.resemblance),
    norm(item.eyeColor),
    norm(item.hairColor),
    norm(item.gait),
    norm(item.noseShape),
    norm(item.sleepHabit),
    norm(item.humor),
    norm(item.appetite),
    norm(item.character),
    norm(item.firstWord),
    norm(item.familyWish),
  ].join('|');
}

/**
 * Filters out accidental duplicate submissions (e.g., double-tap or ghost click on submit)
 * that carry different newly generated IDs for identical questionnaire payload within `windowMs`,
 * while always preserving same-ID updates and linked pair siblings (`_1` / `_2`).
 */
export function filterOutDuplicateNewSubmissions(
  incomingRecords: BabyQuestionnaire[],
  existingRecords: BabyQuestionnaire[],
  windowMs: number = DUPLICATE_SUBMISSION_WINDOW_MS
): BabyQuestionnaire[] {
  const kept: BabyQuestionnaire[] = [];

  for (const incoming of incomingRecords) {
    if (!incoming || typeof incoming.id !== 'string') continue;
    const pool = [...existingRecords, ...kept];

    // Updates/enrichment for an already-existing exact ID are always allowed
    if (pool.some((ex) => ex && ex.id === incoming.id)) {
      kept.push(incoming);
      continue;
    }

    const incomingFp = buildQuestionnaireSubmissionFingerprint(incoming);
    const incomingBaseId = extractPairBaseId(incoming.id);
    const incomingIdMs = extractSubmissionTimestampFromId(incoming.id);
    const incomingIsoMs = Date.parse(incoming.createdAtIso || '');

    const isAccidentalDuplicate = pool.some((ex) => {
      if (!ex || typeof ex.id !== 'string') return false;
      const exBaseId = extractPairBaseId(ex.id);
      // Pair siblings (_1 and _2) share the same base ID and must never cancel each other
      if (incomingBaseId && exBaseId && incomingBaseId === exBaseId) {
        return false;
      }

      if (buildQuestionnaireSubmissionFingerprint(ex) !== incomingFp) {
        return false;
      }

      const exIdMs = extractSubmissionTimestampFromId(ex.id);
      if (incomingIdMs !== null && exIdMs !== null) {
        return Math.abs(incomingIdMs - exIdMs) <= windowMs;
      }

      const exIsoMs = Date.parse(ex.createdAtIso || '');
      if (Number.isFinite(incomingIsoMs) && Number.isFinite(exIsoMs)) {
        return Math.abs(incomingIsoMs - exIsoMs) <= windowMs;
      }

      return false;
    });

    if (!isAccidentalDuplicate) {
      kept.push(incoming);
    }
  }

  return kept;
}


export interface CabinetStats {
  totalCount: number;
  girlCount: number;
  boyCount: number;
  boyPercent: number;
  girlPercent: number;
  guessedCount: number;
  notGuessedCount: number;
  guessedPercent: number;
  guessedNames: string[];
  notGuessedNames: string[];
  arrivedCount: number;
  totalCuteTraitsSaved: number;
  popularNames: string[];
}

export function computeCabinetStats(
  items: BabyQuestionnaire[],
  targetTrueGender: BabyGender = 'boy'
): CabinetStats {
  let girlCount = 0;
  let boyCount = 0;
  let guessedCount = 0;
  let notGuessedCount = 0;
  let arrivedCount = 0;
  let totalCuteTraitsSaved = 0;
  const guessedNames: string[] = [];
  const notGuessedNames: string[] = [];
  const nameFreq = new Map<string, number>();

  for (const item of items) {
    const normalizedGender: BabyGender = item.gender === 'girl' ? 'girl' : 'boy';
    if (normalizedGender === 'girl') {
      girlCount += 1;
    } else {
      boyCount += 1;
    }

    const guestLabel = formatGuestSignature(item.parentName, item.relation);
    if (normalizedGender === targetTrueGender) {
      guessedCount += 1;
      guessedNames.push(guestLabel);
    } else {
      notGuessedCount += 1;
      notGuessedNames.push(guestLabel);
    }

    if (item.hasArrived) arrivedCount += 1;
    totalCuteTraitsSaved += Array.isArray(item.cuteTraits) ? item.cuteTraits.length : 0;

    if (item.babyName && item.babyName.trim()) {
      const splitNames = item.babyName
        .split(/\s*[/,]\s*/)
        .map((n) => n.trim())
        .filter(Boolean);
      for (const n of splitNames) {
        nameFreq.set(n, (nameFreq.get(n) || 0) + 1);
      }
    }
  }

  const totalCount = items.length;
  const totalVotes = girlCount + boyCount;
  const boyPercent = totalVotes > 0 ? Math.round((boyCount / totalVotes) * 100) : 0;
  const girlPercent = totalVotes > 0 ? 100 - boyPercent : 0;
  const guessedPercent = totalCount > 0 ? Math.round((guessedCount / totalCount) * 100) : 0;

  const sortedPopularNames = Array.from(nameFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .slice(0, 6);

  return {
    totalCount,
    girlCount,
    boyCount,
    boyPercent,
    girlPercent,
    guessedCount,
    notGuessedCount,
    guessedPercent,
    guessedNames,
    notGuessedNames,
    arrivedCount,
    totalCuteTraitsSaved,
    popularNames: sortedPopularNames,
  };
}

/**
 * Resolves the gender ('boy' | 'girl') of a baby name displayed in "ЛЮБИМЫЕ ИМЕНА БЛИЗКИХ"
 * so female names (like "Полина", "София", "Ева") are highlighted in pink and male names
 * (like "Матвей", "Мирон", "Валера") are highlighted in blue.
 */
export function resolvePopularNameGender(
  rawName: string,
  items: BabyQuestionnaire[] = []
): BabyGender {
  const detected = detectBabyNameGender(rawName);
  if (detected) {
    return detected;
  }

  const normalizedTarget = (rawName || '').trim().toLowerCase().replace(/ё/g, 'е');
  if (normalizedTarget && Array.isArray(items)) {
    for (const item of items) {
      if (!item.babyName) continue;
      const splitNames = item.babyName
        .split(/\s*[/,]\s*/)
        .map((n) => n.trim())
        .filter(Boolean);
      const matchIdx = splitNames.findIndex(
        (n) => n.toLowerCase().replace(/ё/g, 'е') === normalizedTarget
      );
      if (matchIdx !== -1) {
        return item.gender === 'girl' ? 'girl' : 'boy';
      }
    }
  }

  return 'boy';
}

export type RelationHighlightTheme = 'blue' | 'red' | 'blue-red';

/**
 * Determines the "Чутьё родных сердец" color highlight pattern for "Кем вы приходитесь малышу?":
 * - Single male roles (Папа, Дедушка, Дядя, Брат, Крёстный) -> 'blue'
 * - Single female roles (Мама, Бабушка, Тетя/Тётя, Подруга, Сестра, Крёстная) -> 'red'
 * - Dual-gender / pair roles and gender-inclusive "Друг семьи" (Папа и Мама, Дедушка и Бабушка, Дядя и Тетя, Друзья семьи, Друг семьи) -> 'blue-red'
 */
export function getRelationHighlightTheme(relation: string): RelationHighlightTheme {
  const norm = (relation || '').trim().toLowerCase().replace(/ё/g, 'е');
  if (
    norm.includes(' и ') ||
    norm.includes('друзья') ||
    norm.includes('друг семьи') ||
    (norm.includes('пап') && norm.includes('мам')) ||
    (norm.includes('дедушк') && norm.includes('бабушк')) ||
    (norm.includes('дяд') && norm.includes('тет'))
  ) {
    return 'blue-red';
  }
  if (
    norm.includes('мам') ||
    norm.includes('бабушк') ||
    norm.includes('тет') ||
    norm.includes('сестр') ||
    norm.includes('подруг') ||
    (norm.includes('крестн') && norm.endsWith('ая'))
  ) {
    return 'red';
  }
  return 'blue';
}

export type GuestParticipantGenderColor = 'blue' | 'pink';

const EXPLICIT_MALE_GUEST_PARTICIPANT_NAMES = new Set([
  'саша',
  'женя',
  'валера',
  'никита',
  'илья',
  'лука',
  'кузьма',
  'фома',
  'данила',
  'гаврила',
  'миша',
  'коля',
  'ваня',
  'петя',
  'вася',
  'толя',
  'боря',
  'леша',
  'сережа',
  'дима',
  'рома',
  'вова',
  'слава',
  'костя',
  'федя',
  'гена',
  'гоша',
  'паша',
  'степа',
  'тима',
  'юра',
  'яша',
  'витя',
]);

/**
 * Determines the participant's own gender color ('blue' for male participants like "Дедушка Валера",
 * "Папа ...", "Дядя ...", "Саша · Друг семьи"; 'pink' for female participants like "Бабушка Елена",
 * "Мама ...", "Тётя ...", "Аня · Друг семьи") for styling badges in the Prediction Book.
 */
export function getGuestParticipantGenderColor(
  guestSignatureOrName: string,
  relation?: string
): GuestParticipantGenderColor {
  const combined = `${relation || ''} ${guestSignatureOrName || ''}`
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е');

  // 1. Check explicit female family roles first
  if (
    combined.includes('бабушк') ||
    combined.includes('бабул') ||
    combined.includes('мам') ||
    combined.includes('тет') ||
    combined.includes('подруг') ||
    combined.includes('сестр') ||
    (combined.includes('крестн') && combined.includes('ая'))
  ) {
    // Only if it is not purely a male role prefix before it
    if (
      !combined.startsWith('дедушк') &&
      !combined.startsWith('пап') &&
      !combined.startsWith('дяд') &&
      !combined.startsWith('друг ')
    ) {
      return 'pink';
    }
  }

  // 2. Check explicit male family roles (excluding generic "друг семьи" when attached to a female name like Аня)
  if (
    combined.startsWith('дедушк') ||
    combined.startsWith('дедул') ||
    combined.startsWith('пап') ||
    combined.startsWith('дяд') ||
    combined.startsWith('брат') ||
    combined.includes('дедушка ') ||
    combined.includes('папа ') ||
    combined.includes('дядя ')
  ) {
    return 'blue';
  }

  // 3. Inspect individual name tokens before falling back to role keywords
  const words = (guestSignatureOrName || '')
    .replace(/[().,!?;:"'«»—–·-]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);

  for (const word of words) {
    const lower = word.toLowerCase().replace(/ё/g, 'е');
    if (EXPLICIT_MALE_GUEST_PARTICIPANT_NAMES.has(lower)) {
      return 'blue';
    }
    if (
      lower === 'дедушка' ||
      lower === 'папа' ||
      lower === 'дядя' ||
      lower === 'брат' ||
      lower === 'друг'
    ) {
      return 'blue';
    }
    if (
      lower === 'бабушка' ||
      lower === 'мама' ||
      lower === 'тетя' ||
      lower === 'подруга' ||
      lower === 'сестра'
    ) {
      return 'pink';
    }
    const detected = detectBabyNameGender(word);
    if (detected === 'girl') return 'pink';
    if (detected === 'boy') return 'blue';
  }

  return 'blue';
}

/**
 * Converts a `YYYY-MM-DD` or `DD.MM.YYYY` date string into a valid ISO timestamp
 * at 15:00 local time so `formatVignetteDateBadge(iso)` always renders the exact chosen calendar date.
 */
export function parseCustomDateInputToIso(dateInput?: string): string | undefined {
  const clean = (dateInput || '').trim();
  if (!clean) return undefined;

  // Format 1: YYYY-MM-DD (from <input type="date" />)
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year >= 2020 && year <= 2035 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day, 15, 0, 0, 0);
      if (!Number.isNaN(d.getTime())) {
        return d.toISOString();
      }
    }
  }

  // Format 2: DD.MM.YYYY
  const ruMatch = clean.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (ruMatch) {
    const day = Number(ruMatch[1]);
    const month = Number(ruMatch[2]);
    const year = Number(ruMatch[3]);
    if (year >= 2020 && year <= 2035 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day, 15, 0, 0, 0);
      if (!Number.isNaN(d.getTime())) {
        return d.toISOString();
      }
    }
  }

  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return undefined;
}

export type QuestionOptionHighlightTone =
  | 'soft-pink'
  | 'soft-blue'
  | 'soft-white'
  | 'soft-yellow'
  | 'soft-green'
  | 'soft-purple'
  | 'soft-brown'
  | 'soft-black';

/**
 * Returns the conceptual, gentle pastel highlight tone for each option in questions 1..10
 * (0-indexed `questionIndex`: 0..8 = Questions 1..9; 9 = Question 10):
 * - А -> 'soft-pink'
 * - Б -> 'soft-blue'
 * - В -> 'soft-white' (all questions 1..10)
 * - Г -> 'soft-yellow' for Questions 1..9 (index 0..8), and 'soft-green' for Question 10 (index 9)
 * - Д -> 'soft-purple' (Question 10)
 * - Е -> 'soft-brown' (Question 10)
 * - Ж -> 'soft-black' (Question 10)
 * - З -> 'soft-yellow' (Question 10 custom write-in option)
 */
export function getQuestionOptionHighlightTone(
  questionIndex: number,
  optionTextOrLetter: string
): QuestionOptionHighlightTone {
  const trimmed = (optionTextOrLetter || '').trim();
  const match = trimmed.match(/^([А-ЯЁA-Z])/i);
  const letter = (match ? match[1] : trimmed.charAt(0)).toUpperCase().replace('Ё', 'Е');

  if (letter === 'А' || letter === 'A') return 'soft-pink';
  if (letter === 'Б' || letter === 'B') return 'soft-blue';
  if (letter === 'В') return 'soft-white';

  if (questionIndex === 9) {
    if (letter === 'Г') return 'soft-green';
    if (letter === 'Д') return 'soft-purple';
    if (letter === 'Е') return 'soft-brown';
    if (letter === 'Ж') return 'soft-black';
    if (letter === 'З') return 'soft-yellow';
  }

  if (letter === 'Г' || letter === 'З') return 'soft-yellow';
  return 'soft-white';
}

/**
 * Picks one of the parents' beauty marks (Mom's lower-right chin beauty mark vs Dad's lower-right cheek beauty mark)
 * for the baby portrait. Never mentioned in any text or description.
 */
export function pickRandomParentBeautyMark(seed?: string): 'mama_chin' | 'papa_cheek' {
  if (!seed || !seed.trim()) {
    return Math.random() < 0.5 ? 'mama_chin' : 'papa_cheek';
  }
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? 'mama_chin' : 'papa_cheek';
}

/**
 * Formats an ISO timestamp into an authentic Russian date badge `DD.MM.YYYY` for the final video vignette corner.
 */
export function formatVignetteDateBadge(createdAtIso?: string): string {
  const dateObj = createdAtIso ? new Date(createdAtIso) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const day = String(validDate.getDate()).padStart(2, '0');
  const month = String(validDate.getMonth() + 1).padStart(2, '0');
  const year = String(validDate.getFullYear());
  return `${day}.${month}.${year}`;
}

/**
 * Formats an ISO creation timestamp into Russian calendar date (`DD.MM.YYYY`)
 * and local addition time (`HH:MM`) for the Admin Panel guest rows.
 * If the questionnaire was edited or manually entered by an administrator (`updatedAtIso`),
 * displays "редактировано" below the date instead of the addition time.
 */
export function formatAdditionDateTime(
  createdAtIso?: string,
  updatedAtIso?: string
): {
  dateText: string;
  timeText: string;
  isEdited: boolean;
} {
  const clean = (createdAtIso || '').trim();
  if (!clean) {
    return { dateText: '', timeText: '', isEdited: false };
  }
  const dateObj = new Date(clean);
  if (Number.isNaN(dateObj.getTime())) {
    return { dateText: '', timeText: '', isEdited: false };
  }
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = String(dateObj.getFullYear());
  const isEdited = Boolean((updatedAtIso || '').trim());
  if (isEdited) {
    return {
      dateText: `${day}.${month}.${year}`,
      timeText: 'редактировано',
      isEdited: true,
    };
  }
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  return {
    dateText: `${day}.${month}.${year}`,
    timeText: `${hours}:${minutes}`,
    isEdited: false,
  };
}

export const INITIAL_DEMO_QUESTIONNAIRES: BabyQuestionnaire[] = [
  {
    id: 'demo_drumov_natasha',
    ownerId: 'demo_family',
    parentName: 'Наташа',
    relation: 'Тётя',
    gender: 'boy',
    babyName: 'Мирон',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'Б) Папы 💙',
    hairColor: 'Б) Папины 💙',
    gait: 'Б) Папин 💙',
    noseShape: 'Б) Папа 💙',
    sleepHabit: 'В) На обоих! 🙈😂',
    humor: 'Б) Папину 💙',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'А) Спокойный ангелочек 😇',
    firstWord: 'Б) Папа 💙',
    hasArrived: true,
    cuteTraits: [
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
      'Папин чёткий скульптурный носик и волевой подбородок',
    ],
    familyWish:
      'Пусть наш дом всегда будет наполнен твоим звонким смехом, теплом родных сердец и бесконечной любовью! Мы тебя безгранично любим!',
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-10-30T14:24:00.000Z',
  },
  {
    id: 'demo_drumov_mama',
    ownerId: 'demo_family',
    parentName: 'Мама Настя',
    relation: 'Мама',
    gender: 'girl',
    babyName: 'Ева',
    resemblance: 'А) На маму 💗',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'А) Мамины 💗',
    gait: 'А) Мамин 💗',
    noseShape: 'А) Мама 💗',
    sleepHabit: 'Б) На папу 💙',
    humor: 'А) Мамину 💗',
    appetite: 'А) Мама 💗',
    character: 'А) Спокойный ангелочек 😇',
    firstWord: 'А) Мама 💗',
    hasArrived: true,
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамины густые соболиные брови дугой и прямой пробор',
      'Мамина нежная улыбка, пухлые губки и аккуратный носик',
    ],
    familyWish:
      'Пусть наш мир наполнится счастьем, теплом родных сердец и звонким детским смехом! Расти самым любимым сокровищем!',
    finalBackgroundColor: 'pink',
    createdAtIso: '2026-10-30T14:22:00.000Z',
  },
  {
    id: 'demo_drumov_papa',
    ownerId: 'demo_family',
    parentName: 'Папа',
    relation: 'Папа',
    gender: 'boy',
    babyName: 'Лев',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'Б) Папы 💙',
    hairColor: 'Б) Папины 💙',
    gait: 'Б) Папин 💙',
    noseShape: 'Б) Папа 💙',
    sleepHabit: 'А) На маму 💗',
    humor: 'Б) Папину 💙',
    appetite: 'Б) Папа 💙',
    character: 'Б) Маленький ураган 🌪️',
    firstWord: 'Б) Папа 💙',
    cuteTraits: [
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
      'Папин чёткий скульптурный носик и волевой подбородок',
    ],
    familyWish:
      'Расти сильным духом, смелым и добрым! Мы всегда будем твоей надежной опорой и защитой!',
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-10-30T14:20:00.000Z',
  },
  {
    id: 'demo_drumov_grandma',
    ownerId: 'demo_family',
    parentName: 'Бабушка',
    relation: 'Бабушка',
    gender: 'girl',
    babyName: 'София',
    resemblance: 'В) 50/50 — смесь двух красавчиков 😂',
    eyeColor: 'В) Хамелеон (меняют оттенок!) ✨',
    hairColor: 'В) Как у дедушки 😂',
    gait: 'В) Свой собственный — маленькая кнопочка! 🥰',
    noseShape: 'В) Тот, кто чаще покупает подарки 😂🎁',
    sleepHabit: 'В) На обоих! 🙈😂',
    humor: 'В) Самую очаровательную! 😍✨',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'В) Ангелочек только во сне 😂💤',
    firstWord: 'Г) Ам-ам 🍼😋',
    cuteTraits: [
      'Мамины карие миндалевидные глаза и папина уверенная улыбка',
    ],
    familyWish:
      'Пусть каждый день будет наполнен волшебством, здоровьем, радостью и бесконечной любовью всей нашей большой семьи Друмовых!',
    finalBackgroundColor: 'pink',
    createdAtIso: '2026-10-30T14:18:00.000Z',
  },
];

export const PURGED_TEST_QUESTIONNAIRE_IDS: readonly string[] = [
  'q_1796030441451_uwxg_1',
  'q_1796026785237_ip4u_1',
  'q_1796026785237_ip4u_2',
  'q_1795949198241_nm5e_1',
  'q_1795949198241_nm5e_2',
  'q_1795951601449_4gbx_1',
  'q_1795952542749_lk4q_1',
  'q_1795980500423_mudv_1',
  'q_1795980500423_mudv_2',
  'q_1795981817822_kns7_1',
  'q_1795981817822_kns7_2',
  'q_test_diag_1',
  'q_1796148513899_zlpm_1',
  'q_1796148894389_y7vc_1',
  'q_1796149258966_fha7_1',
  'q_1796150450183_jrhs_1',
];

/**
 * Authentic family and close friends questionnaires pinned permanently in the Prediction Book (12 entries):
 * - Ирка & Димка (Друзья семьи)
 * - Снежана (Друг семьи)
 * - Аня К (Друг семьи)
 * - Артем (Друг семьи)
 * - Оля (Тетя)
 * - Аня Баранова (Друг семьи)
 * - Александр (Друг семьи)
 * - Нина & Виктор (Бабушка и Дедушка)
 * - Елена & Валера (Бабушка и Дедушка)
 */
export const INITIAL_FAMILY_QUESTIONNAIRES: BabyQuestionnaire[] = [
  {
    id: 'q_1796240277297_u2xq_2',
    ownerId: 'dev_mx6inrf9_cv8v97t',
    parentName: 'Ирка',
    relation: 'Друг семьи',
    vignetteRelation: 'Друзья семьи',
    vignetteParentName: 'Димка и Ирка',
    vignetteSplitGenders: ['boy', 'girl'],
    gender: 'girl',
    babyName: 'Есения',
    eyeColor: 'В) Хамелеон (меняют оттенок!) ✨',
    hairColor: 'А) Мамины 💗',
    noseShape: 'А) Мама 💗',
    resemblance: 'А) На маму 💗',
    gait: 'В) Свой собственный — маленькая кнопочка! 🥰',
    sleepHabit: 'В) На обоих! 🙈😂',
    humor: 'В) Самую очаровательную! 😍✨',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'Б) Маленький ураган 🌪️',
    firstWord: 'Е) Пиво 🍺😂',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Сладкий малыш, пусть в жизни тебя окружает безмерная любовь и теплота близких, верные друзья и интересные и увлекательные события. Пусть нежная любовь твоей мамы  всегда трепетно отзывается в твоем сердце, а любовь и Мега крутое воображение папы помогает достигать высот. Обнимаем и целуем.',
    guestPhotoDataUrl: '/assets/vignettes/q_1796240277297_u2xq_photo_tzkt9j.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796240277297_u2xq_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    finalBackgroundColor: 'pink',
    createdAtIso: '2026-12-02T13:00:03.000Z',
    hasArrived: true,
    updatedAtIso: '2026-12-03T10:50:00.000Z',
  },
  {
    id: 'q_1796204655333_a2pn_1',
    ownerId: 'dev_mx3ji29j_ojdlxqc',
    parentName: 'Снежана',
    relation: 'Друг семьи',
    vignetteRelation: 'Друг семьи',
    vignetteParentName: 'Снежана',
    gender: 'boy',
    babyName: 'Матвей',
    eyeColor: 'Б) Папы 💙',
    hairColor: 'А) Мамины 💗',
    noseShape: 'В) Тот, кто чаще покупает подарки 😂🎁',
    resemblance: 'В) 50/50 — смесь двух красавчиков 😂',
    gait: 'В) Свой собственный — маленькая кнопочка! 🥰',
    sleepHabit: 'Б) На папу 💙',
    humor: 'А) Мамину 💗',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'Б) Маленький ураган 🌪️',
    firstWord: 'Е) Пиво 🍺😂',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Чтобы в жизни были только белые полосы, окружали только искренние люди. И как пожелал д. Саша «желаю всего того, что ты сам бы себе пожелал»',
    guestPhotoDataUrl: '/assets/vignettes/q_1796204655333_a2pn_photo_13dx6h.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796204655333_a2pn_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-12-02T13:00:02.000Z',
    hasArrived: true,
    updatedAtIso: '2026-12-06T11:20:00.000Z',
  },
  {
    id: 'q_1796240277297_u2xq_1',
    ownerId: 'dev_mx6inrf9_cv8v97t',
    parentName: 'Димка',
    relation: 'Друг семьи',
    vignetteRelation: 'Друзья семьи',
    vignetteParentName: 'Димка и Ирка',
    vignetteSplitGenders: ['boy', 'girl'],
    gender: 'boy',
    babyName: 'Матвей',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'Б) Папины 💙',
    noseShape: 'Б) Папа 💙',
    resemblance: 'Б) На папу 💙',
    gait: 'Б) Папин 💙',
    sleepHabit: 'Б) На папу 💙',
    humor: 'В) Самую очаровательную! 😍✨',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'В) Ангелочек только во сне 😂💤',
    firstWord: 'Г) Ам-ам 🍼😋',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Сладкий малыш, пусть в жизни тебя окружает безмерная любовь и теплота близких, верные друзья и интересные и увлекательные события. Пусть нежная любовь твоей мамы  всегда трепетно отзывается в твоем сердце, а любовь и Мега крутое воображение папы помогает достигать высот. Обнимаем и целуем.',
    guestPhotoDataUrl: '/assets/vignettes/q_1796240277297_u2xq_photo_tzkt9j.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796240277297_u2xq_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-12-02T13:00:01.000Z',
    hasArrived: true,
    updatedAtIso: '2026-12-02T20:01:13.171Z',
  },
  {
    id: 'q_1796144738876_nmdb_1',
    ownerId: 'dev_mx4y0xj2_r3bkbpn',
    parentName: 'Аня К',
    relation: 'Друг семьи',
    vignetteRelation: 'Друг семьи',
    vignetteParentName: 'Аня К',
    gender: 'boy',
    babyName: 'Мирон',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'Б) Папины 💙',
    noseShape: 'В) Тот, кто чаще покупает подарки 😂🎁',
    resemblance: 'В) 50/50 — смесь двух красавчиков 😂',
    gait: 'А) Мамин 💗',
    sleepHabit: 'В) На обоих! 🙈😂',
    humor: 'А) Мамину 💗',
    appetite: 'А) Мама 💗',
    character: 'В) Ангелочек только во сне 😂💤',
    firstWord: 'Д) Нет 😎',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Пусть каждый твой шаг будет озарён любознательностью, большими мечтами, умом и яркими победами!',
    guestPhotoDataUrl: '/assets/vignettes/q_1796144738876_nmdb_photo_se2t7e.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796144738876_nmdb_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-12-01T13:00:00.000Z',
    hasArrived: true,
    updatedAtIso: '2026-12-02T20:00:37.275Z',
  },
  {
    id: 'q_1796060459338_9ful_1',
    ownerId: 'dev_mx3ji2sh_crk4ltu',
    parentName: 'Артем',
    relation: 'Друг семьи',
    vignetteRelation: 'Друг семьи',
    vignetteParentName: 'Артем',
    gender: 'boy',
    babyName: 'Матвей',
    eyeColor: 'Г) Бабушки или дедушки',
    hairColor: 'А) Мамины 💗',
    noseShape: 'Г) Оба , т.к. семья авторитетная )',
    resemblance: 'А) На маму 💗',
    gait: 'А) Мамин 💗',
    character: 'Г) Всего по немножку',
    appetite: 'Б) Папа 💙',
    humor: 'Б) Папину 💙',
    sleepHabit: 'Б) На папу 💙',
    firstWord: 'Е) Пиво 🍺😂',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Расти сильным духом и крепким телом, с богатырским здоровьем и надёжными крыльями за спиной!',
    guestPhotoDataUrl: '/assets/vignettes/q_1796060459338_9ful_photo.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796060459338_9ful_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'bottom-right',
    hasArrived: true,
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-11-30T17:40:59.338Z',
  },
  {
    id: 'q_1796150175526_pm8x_1',
    ownerId: 'dev_mx501ysv_645vyyy',
    parentName: 'Оля',
    relation: 'Тетя',
    vignetteRelation: 'Тетя',
    vignetteParentName: 'Оля',
    gender: 'boy',
    babyName: 'Матвей',
    eyeColor: 'В) Хамелеон (меняют оттенок!) ✨',
    hairColor: 'А) Мамины 💗',
    noseShape: 'А) Мама 💗',
    resemblance: 'В) 50/50 — смесь двух красавчиков 😂',
    gait: 'А) Мамин 💗',
    character: 'В) Ангелочек только во сне 😂💤',
    appetite: 'А) Мама 💗',
    humor: 'А) Мамину 💗',
    sleepHabit: 'Б) На папу 💙',
    firstWord: 'А) Мама 💗',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Пусть этот мир окружит тебя безграничной любовью, теплом родных сердец и самой счастливой судьбой!',
    voiceWishDataUrl: '/assets/vignettes/q_1796150175526_pm8x_live_vpvb7w.mp4',
    guestPhotoDataUrl: '/assets/vignettes/q_1796150175526_pm8x_photo_4jqdcs.jpg',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    hasArrived: true,
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-11-30T13:00:03.000Z',
  },
  {
    id: 'q_1796060459547_jzni_1',
    ownerId: 'dev_mx3jhv5n_8spef74',
    parentName: 'Аня Баранова',
    relation: 'Друг семьи',
    vignetteRelation: 'Друзья семьи',
    vignetteParentName: 'Тетя Аня Баранова и Тетя Аня Баранова',
    gender: 'girl',
    babyName: 'Есения',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'В) Как у дедушки 😂',
    noseShape: 'В) Тот, кто чаще покупает подарки 😂🎁',
    resemblance: 'Г) По чуть чуть от мамули и папули',
    gait: 'В) Свой собственный — маленькая кнопочка! 🥰',
    sleepHabit: 'Г) Кто чистит нос !!!',
    humor: 'Г) Самую счастливую !',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'А) Спокойный ангелочек 😇',
    firstWord: 'З) Вокруг шум пусть так!!!',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Будь самым самым счастливым малышом на свете, слушай свое сердце , пусть рядом будут только любящие и верные люди, береги свое здоровье и иди по жизни только с позитивом!',
    guestPhotoDataUrl: '/assets/vignettes/q_1796060459547_jzni_photo_1ddtqa.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796060459547_jzni_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'bottom-right',
    finalBackgroundColor: 'pink',
    createdAtIso: '2026-11-30T13:00:02.000Z',
    hasArrived: true,
    updatedAtIso: '2026-12-01T20:38:43.370Z',
  },
  {
    id: 'q_1796060498246_s4ri_1',
    ownerId: 'dev_mx3jio1g_8zoil0a',
    parentName: 'Александр',
    relation: 'Друг семьи',
    vignetteRelation: 'Друг семьи',
    vignetteParentName: 'Саша',
    gender: 'girl',
    babyName: 'Александра',
    eyeColor: 'Б) Папы 💙',
    hairColor: 'А) Мамины 💗',
    noseShape: 'Г) Я',
    resemblance: 'Б) На папу 💙',
    gait: 'А) Мамин 💗',
    sleepHabit: 'В) На обоих! 🙈😂',
    humor: 'Б) Папину 💙',
    appetite: 'Б) Папа 💙',
    character: 'Б) Маленький ураган 🌪️',
    firstWord: 'Е) Пиво 🍺😂',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish: 'Счастья и здоровья',
    guestPhotoDataUrl: '/assets/vignettes/q_1796060498246_s4ri_photo_4f43df.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796060498246_s4ri_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'bottom-right',
    finalBackgroundColor: 'pink',
    createdAtIso: '2026-11-30T13:00:01.000Z',
    hasArrived: true,
    updatedAtIso: '2026-12-03T06:06:30.837Z',
  },
  {
    id: 'q_1796035056687_lxyh_2',
    ownerId: 'dev_mvz2mx5a_yj2rfea',
    parentName: 'Нина',
    relation: 'Бабушка',
    vignetteRelation: 'Дедушка и Бабушка',
    vignetteParentName: 'Виктор и Нина',
    vignetteSplitGenders: ['boy', 'girl'],
    gender: 'girl',
    babyName: 'Есения',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'А) Мамины 💗',
    noseShape: 'А) Мама 💗',
    resemblance: 'А) На маму 💗',
    gait: 'А) Мамин 💗',
    character: 'В) Ангелочек только во сне 😂💤',
    appetite: 'А) Мама 💗',
    humor: 'А) Мамину 💗',
    sleepHabit: 'А) На маму 💗',
    firstWord: 'А) Мама 💗',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Пусть твой звонкий смех каждый день наполняет дом семьи Друмовых светом, а глазки всегда сияют от искреннего счастья!',
    guestPhotoDataUrl: '/assets/vignettes/q_1796035056687_lxyh_photo.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796035056687_lxyh_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    hasArrived: true,
    finalBackgroundColor: 'pink',
    createdAtIso: '2026-11-29T13:00:04.000Z',
    updatedAtIso: '2026-12-02T06:04:22.743Z',
  },
  {
    id: 'q_1795982715251_elena_2',
    ownerId: 'family_valera_elena',
    parentName: 'Елена',
    relation: 'Бабушка',
    vignetteRelation: 'Дедушка и Бабушка',
    vignetteParentName: 'Валера и Елена',
    vignetteSplitGenders: ['girl', 'boy'],
    gender: 'boy',
    babyName: 'Матвей',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'А) Мамы 💗',
    hairColor: 'А) Мамины 💗',
    gait: 'Б) Папин 💙',
    noseShape: 'Б) Папа 💙',
    sleepHabit: 'В) На обоих! 🙈😂',
    humor: 'Б) Папину 💙',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'Б) Маленький ураган 🌪️',
    firstWord: 'Б) Папа 💙',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамины густые соболиные брови дугой и прямой пробор',
      'Папин чёткий скульптурный носик и волевой подбородок',
    ],
    familyWish:
      'Пусть твой звонкий смех каждый день наполняет дом семьи Друмовых светом, а глазки всегда сияют от искреннего счастья!',
    guestPhotoDataUrl: '/assets/vignettes/q_1795982715251_elena_photo_nl6y2a.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1795982715251_valera_elena_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    hasArrived: true,
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-11-29T13:00:03.000Z',
    updatedAtIso: '2026-12-03T05:43:37.654Z',
  },
  {
    id: 'q_1796035056687_lxyh_1',
    ownerId: 'dev_mvz2mx5a_yj2rfea',
    parentName: 'Виктор',
    relation: 'Дедушка',
    vignetteRelation: 'Дедушка и Бабушка',
    vignetteParentName: 'Виктор и Нина',
    vignetteSplitGenders: ['boy', 'girl'],
    gender: 'boy',
    babyName: 'Матвей',
    eyeColor: 'Б) Папы 💙',
    hairColor: 'Б) Папины 💙',
    noseShape: 'Б) Папа 💙',
    resemblance: 'Б) На папу 💙',
    gait: 'Б) Папин 💙',
    character: 'В) Ангелочек только во сне 😂💤',
    appetite: 'Б) Папа 💙',
    humor: 'А) Мамину 💗',
    sleepHabit: 'А) На маму 💗',
    firstWord: 'А) Мама 💗',
    cuteTraits: [
      'Мамины выразительные карие миндалевидные глаза',
      'Мамин тёплый каштановый оттенок мягких детских локонов',
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
    ],
    familyWish:
      'Пусть твой звонкий смех каждый день наполняет дом семьи Друмовых светом, а глазки всегда сияют от искреннего счастья!',
    guestPhotoDataUrl: '/assets/vignettes/q_1796035056687_lxyh_photo.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1796035056687_lxyh_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    hasArrived: true,
    finalBackgroundColor: 'blue',
    createdAtIso: '2026-11-29T13:00:02.000Z',
    updatedAtIso: '2026-12-02T06:04:22.743Z',
  },
  {
    id: 'q_1795982715251_valera_1',
    ownerId: 'family_valera_elena',
    parentName: 'Валера',
    relation: 'Дедушка',
    vignetteRelation: 'Дедушка и Бабушка',
    vignetteParentName: 'Валера и Елена',
    vignetteSplitGenders: ['girl', 'boy'],
    gender: 'girl',
    babyName: 'Есения',
    resemblance: 'Б) На папу 💙',
    eyeColor: 'Б) Папы 💙',
    hairColor: 'Б) Папины 💙',
    gait: 'А) Мамин 💗',
    noseShape: 'Б) Папа 💙',
    sleepHabit: 'В) На обоих! 🙈😂',
    humor: 'Б) Папину 💙',
    appetite: 'В) Бабушки и дедушки! 🍬😂',
    character: 'А) Спокойный ангелочек 😇',
    firstWord: 'А) Мама 💗',
    cuteTraits: [
      'Папины глубокие серо-зелёные глаза со спокойным взглядом',
      'Папины широкие прямые брови и короткая стрижка «бокс»',
      'Мамина нежная улыбка, пухлые губки и аккуратный носик',
    ],
    familyWish:
      'Пусть твой звонкий смех каждый день наполняет дом семьи Друмовых светом, а глазки всегда сияют от искреннего счастья!',
    guestPhotoDataUrl: '/assets/vignettes/q_1795982715251_valera_photo_ht4f45.jpg',
    voiceWishDataUrl: '/assets/vignettes/q_1795982715251_valera_elena_live.mp4',
    voiceWishDurationSec: 5,
    wishCorner: 'full-vignette',
    hasArrived: true,
    finalBackgroundColor: 'pink',
    createdAtIso: '2026-11-29T13:00:01.000Z',
    updatedAtIso: '2026-12-03T05:44:27.202Z',
  },
];


