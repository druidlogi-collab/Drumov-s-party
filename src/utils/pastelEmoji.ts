export type PastelEmojiKey =
  | 'pink_heart'
  | 'blue_heart'
  | 'face_joy'
  | 'face_smile'
  | 'face_heart_eyes'
  | 'face_smiling_hearts'
  | 'face_angel'
  | 'face_yum'
  | 'face_cool'
  | 'monkey_see_no'
  | 'sparkles'
  | 'gift'
  | 'candy'
  | 'tornado'
  | 'zzz'
  | 'palms_up'
  | 'baby_bottle'
  | 'beer_mug'
  | 'car'
  | 'dash'
  | 'party_popper'
  | 'soccer';

export interface EmojiTextSegment {
  type: 'text' | 'emoji';
  raw: string;
  key?: PastelEmojiKey;
}

const EMOJI_TOKEN_MAP: Record<string, PastelEmojiKey> = {
  '💗': 'pink_heart',
  '🩷': 'pink_heart',
  '❤️': 'pink_heart',
  '❤': 'pink_heart',
  '💙': 'blue_heart',
  '🩵': 'blue_heart',
  '😂': 'face_joy',
  '😄': 'face_smile',
  '😊': 'face_smile',
  '😍': 'face_heart_eyes',
  '🥰': 'face_smiling_hearts',
  '😇': 'face_angel',
  '😋': 'face_yum',
  '😎': 'face_cool',
  '🙈': 'monkey_see_no',
  '✨': 'sparkles',
  '🎁': 'gift',
  '🍬': 'candy',
  '🌪️': 'tornado',
  '🌪': 'tornado',
  '💤': 'zzz',
  '🤲': 'palms_up',
  '🍼': 'baby_bottle',
  '🍺': 'beer_mug',
  '🚗': 'car',
  '💨': 'dash',
  '🎉': 'party_popper',
  '⚽': 'soccer',
};

// Match longest multi-codepoint emoji sequences first (e.g. ❤️, 🌪️) before single codepoints
const SORTED_TOKENS = Object.keys(EMOJI_TOKEN_MAP).sort((a, b) => b.length - a.length);
const EMOJI_SPLIT_REGEX = new RegExp(
  `(${SORTED_TOKENS.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
  'g'
);

/**
 * Splits a string into plain text segments and matched emoji tokens mapped to pastel nursery keys.
 */
export function tokenizePastelEmojiText(text: string): EmojiTextSegment[] {
  if (!text) return [];
  const parts = text.split(EMOJI_SPLIT_REGEX);
  const segments: EmojiTextSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    const key = EMOJI_TOKEN_MAP[part];
    if (key) {
      segments.push({ type: 'emoji', raw: part, key });
    } else {
      segments.push({ type: 'text', raw: part });
    }
  }
  return segments;
}
