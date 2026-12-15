import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CONCURRENT_VIGNETTE_VIDEOS,
  VIGNETTE_VIDEO_BITRATE,
  VIGNETTE_CAMERA_CONSTRAINTS,
  PREFERRED_VIDEO_RECORDER_MIME_TYPES,
  TARGET_VIGNETTE_DURATION_MS,
  LIVE_RECORD_BASELINE_BUFFER_MS,
  selectPreferredVideoRecorderMime,
  base64DataUrlToBlob,
  ConcurrentVideoPlaybackCoordinator,
  estimateFirstEncodedFrameDelayMs,
  computeRequiredStopAtMs,
  computeLiveCountdownSecondsLeft,
} from './videoOptimization';

describe('videoOptimization helpers', () => {
  it('configures mute 480x480 @ 24-30fps camera constraints and 600kbps bitrate', () => {
    assert.equal(VIGNETTE_VIDEO_BITRATE, 600_000);
    assert.equal(MAX_CONCURRENT_VIGNETTE_VIDEOS, 2);

    const primary = VIGNETTE_CAMERA_CONSTRAINTS[0];
    assert.equal(primary.audio, false);
    assert.ok(typeof primary.video === 'object' && primary.video !== null);
    assert.deepEqual(primary.video.width, { ideal: 480 });
    assert.deepEqual(primary.video.height, { ideal: 480 });
    assert.deepEqual(primary.video.frameRate, { ideal: 24, max: 30 });

    for (const candidate of VIGNETTE_CAMERA_CONSTRAINTS) {
      assert.equal(candidate.audio, false);
    }
  });

  it('selects hardware-accelerated codec in exact priority order: avc1 -> vp8 -> webm', () => {
    assert.deepEqual(
      [...PREFERRED_VIDEO_RECORDER_MIME_TYPES],
      ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp8', 'video/webm']
    );

    assert.equal(
      selectPreferredVideoRecorderMime(() => true),
      'video/mp4;codecs=avc1.42E01F'
    );
    assert.equal(
      selectPreferredVideoRecorderMime(() => true, new Set(['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1'])),
      'video/webm;codecs=vp8'
    );
    assert.equal(
      selectPreferredVideoRecorderMime((mime) => mime !== 'video/mp4;codecs=avc1.42E01F' && mime !== 'video/mp4;codecs=avc1'),
      'video/webm;codecs=vp8'
    );
    assert.equal(
      selectPreferredVideoRecorderMime((mime) => mime === 'video/webm'),
      'video/webm'
    );
    assert.equal(
      selectPreferredVideoRecorderMime(() => false),
      undefined
    );
  });

  it('converts Base64 data:video URLs to Blob and ignores non-data URLs cleanly', async () => {
    assert.equal(base64DataUrlToBlob('/assets/vignettes/example.mp4'), null);
    assert.equal(base64DataUrlToBlob('blob:http://localhost:3000/abc'), null);

    const sampleBytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
    const sampleB64 = Buffer.from(sampleBytes).toString('base64');
    const mp4Blob = base64DataUrlToBlob(`data:video/mp4;base64,${sampleB64}`);
    assert.ok(mp4Blob !== null);
    assert.equal(mp4Blob.type, 'video/mp4');
    assert.equal(mp4Blob.size, sampleBytes.length);

    const webmBlob = base64DataUrlToBlob(`data:video/webm;codecs=vp8;base64,${sampleB64}`);
    assert.ok(webmBlob !== null);
    assert.equal(webmBlob.type, 'video/webm');
    const buf = new Uint8Array(await webmBlob.arrayBuffer());
    assert.deepEqual(Array.from(buf), Array.from(sampleBytes));
  });

  it('caps simultaneous playing videos at maxConcurrent and pauses excess/offscreen videos', () => {
    const coordinator = new ConcurrentVideoPlaybackCoordinator(2);
    const states = new Map<string, 'playing' | 'paused'>();

    for (const id of ['v1', 'v2', 'v3', 'v4']) {
      states.set(id, 'paused');
      coordinator.register(
        id,
        () => states.set(id, 'playing'),
        () => states.set(id, 'paused')
      );
    }

    coordinator.setVisibility('v1', true, 0.9);
    coordinator.setVisibility('v2', true, 0.85);
    assert.deepEqual(coordinator.getActivePlayingIds().sort(), ['v1', 'v2']);
    assert.equal(states.get('v1'), 'playing');
    assert.equal(states.get('v2'), 'playing');

    // A 3rd card becomes fully visible (higher ratio): oldest/lowest-priority visible card pauses
    coordinator.setVisibility('v3', true, 1.0);
    assert.equal(coordinator.getActivePlayingIds().length, 2);
    assert.equal(states.get('v3'), 'playing');
    assert.equal(states.get('v1'), 'playing');
    assert.equal(states.get('v2'), 'paused');

    // v1 scrolls offscreen -> v2 resumes automatically while still capping at 2
    coordinator.setVisibility('v1', false, 0);
    assert.equal(states.get('v1'), 'paused');
    assert.deepEqual(coordinator.getActivePlayingIds().sort(), ['v2', 'v3']);

    // Unregistering v3 leaves only v2 active
    coordinator.unregister('v3');
    assert.deepEqual(coordinator.getActivePlayingIds(), ['v2']);
    assert.equal(states.get('v3'), 'paused');
  });

  it('compensates for encoder warmup and codec-fallback reset so recorded videos always span >= 5.0 seconds', () => {
    assert.equal(TARGET_VIGNETTE_DURATION_MS, 5000);
    assert.equal(estimateFirstEncodedFrameDelayMs(1000, null), 0);
    // First chunk right at 1 timeslice (200ms) -> zero warmup lag
    assert.equal(estimateFirstEncodedFrameDelayMs(1000, 1200, 200), 0);
    // First chunk arrived 750ms after start -> 550ms warmup lag before first keyframe
    assert.equal(estimateFirstEncodedFrameDelayMs(1000, 1750, 200), 550);
    // Extreme stall clamped cleanly at maxExtensionMs
    assert.equal(estimateFirstEncodedFrameDelayMs(1000, 12000, 200, 8000), 8000);

    // Baseline before any chunk arrives includes full 5000ms + baseline buffer
    const baselineStop = computeRequiredStopAtMs({
      recorderStartedAtMs: 1000,
      firstChunkAtMs: null,
    });
    assert.equal(baselineStop, 1000 + TARGET_VIGNETTE_DURATION_MS + LIVE_RECORD_BASELINE_BUFFER_MS);

    // With 550ms warmup lag, stop time advances to guarantee >= 5.0s encoded duration from first frame
    const extendedStop = computeRequiredStopAtMs({
      recorderStartedAtMs: 1000,
      firstChunkAtMs: 1750,
    });
    assert.equal(extendedStop, 1000 + 550 + 5000 + 300);
    assert.ok(extendedStop - (1000 + 550) >= 5000);

    // Fallback codec reset at t=1800ms with 300ms warmup gives full 5.0+ seconds from fallback start
    const fallbackStop = computeRequiredStopAtMs({
      recorderStartedAtMs: 1800,
      firstChunkAtMs: 2300,
    });
    assert.equal(fallbackStop, 1800 + 5000 + Math.max(LIVE_RECORD_BASELINE_BUFFER_MS, 300 + 300));
    assert.ok(fallbackStop - 2100 >= 5000);

    // Countdown distributes 5..4..3..2..1 evenly across planned recording window
    assert.equal(computeLiveCountdownSecondsLeft(5500, 5500), 5);
    assert.equal(computeLiveCountdownSecondsLeft(4000, 5500), 4);
    assert.equal(computeLiveCountdownSecondsLeft(2800, 5500), 3);
    assert.equal(computeLiveCountdownSecondsLeft(1700, 5500), 2);
    assert.equal(computeLiveCountdownSecondsLeft(500, 5500), 1);
    assert.equal(computeLiveCountdownSecondsLeft(0, 5500), 1);
  });
});

