import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SMOOTHED_CANVAS_SIZE,
  SMOOTHED_FPS,
  SMOOTHED_FRAME_BLEND_ALPHA,
  SMOOTHED_VIDEO_BITRATE,
  STALL_SEEK_STEP_SEC,
  STALL_THRESHOLD_MS,
  computeCoverCropRect,
  computeNextStallSeekTime,
  computeSmoothingProgress,
  selectSmoothingRecorderMime,
} from './videoSmoother';

test('videoSmoother constants match smooth 480x480 30fps 700kbps spec', () => {
  assert.equal(SMOOTHED_CANVAS_SIZE, 480);
  assert.equal(SMOOTHED_FPS, 30);
  assert.equal(SMOOTHED_VIDEO_BITRATE, 700_000);
  assert.equal(SMOOTHED_FRAME_BLEND_ALPHA, 0.78);
  assert.equal(STALL_THRESHOLD_MS, 400);
  assert.equal(STALL_SEEK_STEP_SEC, 0.1);
});

test('computeCoverCropRect crops landscape and portrait sources centered like object-fit cover', () => {
  const landscape = computeCoverCropRect(1280, 720, 480, 480);
  assert.equal(landscape.sx, 280);
  assert.equal(landscape.sy, 0);
  assert.equal(landscape.sw, 720);
  assert.equal(landscape.sh, 720);
  assert.equal(landscape.dw, 480);
  assert.equal(landscape.dh, 480);

  const portrait = computeCoverCropRect(720, 1280, 480, 480);
  assert.equal(portrait.sx, 0);
  assert.equal(portrait.sy, 280);
  assert.equal(portrait.sw, 720);
  assert.equal(portrait.sh, 720);

  const square = computeCoverCropRect(480, 480, 480, 480);
  assert.deepEqual(square, { sx: 0, sy: 0, sw: 480, sh: 480, dx: 0, dy: 0, dw: 480, dh: 480 });
});

test('selectSmoothingRecorderMime strictly follows avc1 -> vp8 -> webm priority', () => {
  const allSupported = new Set([
    'video/webm',
    'video/webm;codecs=vp8',
    'video/mp4;codecs=avc1',
  ]);
  assert.equal(
    selectSmoothingRecorderMime((m) => allSupported.has(m)),
    'video/mp4;codecs=avc1'
  );
  assert.equal(
    selectSmoothingRecorderMime(
      (m) => allSupported.has(m),
      new Set(['video/mp4;codecs=avc1'])
    ),
    'video/webm;codecs=vp8'
  );
  assert.equal(
    selectSmoothingRecorderMime(
      (m) => allSupported.has(m),
      new Set(['video/mp4;codecs=avc1', 'video/webm;codecs=vp8'])
    ),
    'video/webm'
  );
  assert.equal(
    selectSmoothingRecorderMime(() => false),
    undefined
  );
});

test('computeNextStallSeekTime steps by +0.1s and stops cleanly at video end', () => {
  assert.equal(computeNextStallSeekTime(1.2, 5.0), 1.3);
  assert.equal(computeNextStallSeekTime(4.85, 5.0), 4.95);
  assert.equal(computeNextStallSeekTime(4.92, 5.0), 4.96);
  assert.equal(computeNextStallSeekTime(4.96, 5.0), null);
  // Broken/infinite metadata falls back to 5s target duration
  assert.equal(computeNextStallSeekTime(2.0, Number.POSITIVE_INFINITY), 2.1);
  assert.equal(computeSmoothingProgress(2500, 5000), 50);
  assert.equal(computeSmoothingProgress(7000, 5000), 100);
});
