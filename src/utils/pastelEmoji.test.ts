import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizePastelEmojiText } from './pastelEmoji';
import {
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
} from './revealLogic';

test('tokenizePastelEmojiText splits emoji strings cleanly and maps all questionnaire option emojis', () => {
  const allOptionGroups = [
    ...RESEMBLANCE_OPTIONS,
    ...EYE_COLOR_OPTIONS,
    ...HAIR_COLOR_OPTIONS,
    ...GAIT_OPTIONS,
    ...NOSE_SHAPE_OPTIONS,
    ...SLEEP_OPTIONS,
    ...HUMOR_OPTIONS,
    ...APPETITE_OPTIONS,
    ...CHARACTER_OPTIONS,
    ...FIRST_WORD_OPTIONS,
  ];

  let matchedEmojiCount = 0;
  for (const opt of allOptionGroups) {
    const segments = tokenizePastelEmojiText(opt);
    const reconstructed = segments.map((s) => s.raw).join('');
    assert.equal(reconstructed, opt, `Round-trip mismatch for "${opt}"`);
    const emojiSegments = segments.filter((s) => s.type === 'emoji');
    assert.ok(emojiSegments.length >= 1, `Expected at least one mapped pastel emoji in "${opt}"`);
    matchedEmojiCount += emojiSegments.length;
  }

  assert.ok(matchedEmojiCount >= 30);

  // Verify variation selector emojis (🌪️, ❤️) and multi-emoji suffixes (🚗💨, 😍✨)
  const tornadoSegs = tokenizePastelEmojiText('Б) Маленький ураган 🌪️');
  assert.equal(tornadoSegs.length, 2);
  assert.equal(tornadoSegs[1].key, 'tornado');

  const heartSegs = tokenizePastelEmojiText('А) На маму ❤️');
  assert.equal(heartSegs[1].key, 'pink_heart');

  const carSegs = tokenizePastelEmojiText('Ж) Биби 🚗💨');
  assert.equal(carSegs.filter((s) => s.type === 'emoji').length, 2);
});
