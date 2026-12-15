import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MUSIC_PLAYLIST,
  normalizeTrackIndex,
  getNextTrackIndex,
  getPrevTrackIndex,
  formatAudioTime,
  clampSeekTime,
} from './musicPlaylist';

test('MUSIC_PLAYLIST always opens with the original first song followed by Streetlamps at Two and Keys in Sunlight', () => {
  assert.equal(MUSIC_PLAYLIST.length, 3);
  assert.equal(
    MUSIC_PLAYLIST[0].src,
    '/assets/aistudio/kontraa_skeleton_improvisation_soft_bgm__1__659d05ff.mp3'
  );
  assert.equal(MUSIC_PLAYLIST[0].id, 'soft-festival-bgm');
  assert.equal(MUSIC_PLAYLIST[1].id, 'streetlamps-at-two');
  assert.equal(MUSIC_PLAYLIST[1].src, '/assets/aistudio/streetlamps_at_two__1__1b50d3af.mp3');
  assert.equal(MUSIC_PLAYLIST[2].id, 'keys-in-sunlight');
  assert.equal(MUSIC_PLAYLIST[2].src, '/assets/aistudio/keys_in_sunlight_d605704e.mp3');

  for (const track of MUSIC_PLAYLIST) {
    const filePath = path.join(process.cwd(), 'public', track.src.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(filePath), true, `Missing audio file: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 0, `Empty audio file: ${filePath}`);
  }
});

test('track index navigation wraps forward and backward seamlessly', () => {
  assert.equal(normalizeTrackIndex(-1, 3), 2);
  assert.equal(normalizeTrackIndex(3, 3), 0);
  assert.equal(getNextTrackIndex(0, 3), 1);
  assert.equal(getNextTrackIndex(2, 3), 0);
  assert.equal(getPrevTrackIndex(0, 3), 2);
  assert.equal(getPrevTrackIndex(1, 3), 0);
});

test('formatAudioTime formats seconds cleanly as M:SS', () => {
  assert.equal(formatAudioTime(0), '0:00');
  assert.equal(formatAudioTime(5), '0:05');
  assert.equal(formatAudioTime(65.8), '1:05');
  assert.equal(formatAudioTime(163), '2:43');
  assert.equal(formatAudioTime(Number.NaN), '0:00');
  assert.equal(formatAudioTime(-12), '0:00');
});

test('clampSeekTime keeps seek targets within valid track bounds', () => {
  assert.equal(clampSeekTime(-5, 160), 0);
  assert.equal(clampSeekTime(42.5, 160), 42.5);
  assert.equal(clampSeekTime(999, 160), 160);
  assert.equal(clampSeekTime(10, 0), 0);
});
