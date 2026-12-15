import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPORT_AUDIO_BITRATE,
  EXPORT_DEFAULT_VIDEO_BITRATE,
  EXPORT_FALLBACK_VIDEO_BITRATE,
  EXPORT_FIXED_FPS,
  clearAndFillOpaqueBackdrop,
  patchWebmBufferDuration,
  selectVideoExportMimeType,
  toEvenDimension,
} from './videoExporter';

test('videoExporter constants enforce 30 FPS and 6-8 Mbps bitrates', () => {
  assert.equal(EXPORT_FIXED_FPS, 30);
  assert.equal(EXPORT_DEFAULT_VIDEO_BITRATE, 8_000_000);
  assert.equal(EXPORT_FALLBACK_VIDEO_BITRATE, 6_000_000);
  assert.equal(EXPORT_AUDIO_BITRATE, 128_000);
});

test('toEvenDimension always produces an even positive integer divisible by 2', () => {
  assert.equal(toEvenDimension(1080), 1080);
  assert.equal(toEvenDimension(1350), 1350);
  assert.equal(toEvenDimension(1351), 1352);
  assert.equal(toEvenDimension(719.4), 720);
  assert.equal(toEvenDimension(0), 1080);
  assert.equal(toEvenDimension(-10), 1080);
  assert.equal(toEvenDimension(1), 2);
});

test('selectVideoExportMimeType prioritizes MP4 H.264/AAC first, then VP9/Opus, then VP8/Opus', () => {
  const allSupported = new Set([
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/mp4',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  ]);

  assert.equal(
    selectVideoExportMimeType((m) => allSupported.has(m)),
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2'
  );

  assert.equal(
    selectVideoExportMimeType((m) => m === 'video/mp4' || m === 'video/webm;codecs=vp9,opus'),
    'video/mp4'
  );

  // When muxing an audio track and browser lacks AAC (mp4a.40.2), skip audio-less MP4 & pick WebM+Opus
  assert.equal(
    selectVideoExportMimeType(
      (m) => m === 'video/mp4;codecs=avc1' || m === 'video/mp4' || m === 'video/webm;codecs=vp9,opus',
      { requireAudioSupport: true }
    ),
    'video/webm;codecs=vp9,opus'
  );

  assert.equal(
    selectVideoExportMimeType((m) => allSupported.has(m), { preferWebmOnly: true }),
    'video/webm;codecs=vp9,opus'
  );

  assert.equal(
    selectVideoExportMimeType((m) => m === 'video/webm;codecs=vp8,opus', { preferWebmOnly: true }),
    'video/webm;codecs=vp8,opus'
  );

  assert.equal(
    selectVideoExportMimeType(() => false),
    undefined
  );
});

test('clearAndFillOpaqueBackdrop clears canvas and paints opaque backdrop without leaving transparent/black corners', () => {
  const calls: string[] = [];
  const fakeCtx = {
    fillStyle: '',
    globalAlpha: 0.4,
    globalCompositeOperation: 'lighter',
    save: () => calls.push('save'),
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) =>
      calls.push(`setTransform:${a},${b},${c},${d},${e},${f}`),
    clearRect: (x: number, y: number, w: number, h: number) =>
      calls.push(`clearRect:${x},${y},${w},${h}`),
    fillRect: (x: number, y: number, w: number, h: number) =>
      calls.push(`fillRect:${x},${y},${w},${h}:${fakeCtx.fillStyle}`),
    restore: () => calls.push('restore'),
  } as unknown as CanvasRenderingContext2D;

  clearAndFillOpaqueBackdrop(fakeCtx, 1080, 1350, '#FFFFFF');

  assert.deepEqual(calls, [
    'save',
    'setTransform:1,0,0,1,0,0',
    'clearRect:0,0,1080,1350',
    'fillRect:0,0,1080,1350:#FFFFFF',
    'restore',
  ]);
  assert.equal(fakeCtx.globalAlpha, 1);
  assert.equal(fakeCtx.globalCompositeOperation, 'source-over');
});

function buildSyntheticWebm(options: {
  unknownSegmentSize?: boolean;
  includeDurationMs?: number;
  timecodeScaleNs?: number;
}): Uint8Array {
  const scale = options.timecodeScaleNs ?? 1_000_000;
  // Info children: TimecodeScale (0x2AD7B1, 4 bytes) + MuxingApp (0x4D80, "test") + optional Duration (0x4489)
  const infoChildren: number[] = [
    0x2a, 0xd7, 0xb1, 0x84,
    (scale >>> 24) & 0xff,
    (scale >>> 16) & 0xff,
    (scale >>> 8) & 0xff,
    scale & 0xff,
    0x4d, 0x80, 0x84, 0x74, 0x65, 0x73, 0x74,
  ];
  if (typeof options.includeDurationMs === 'number') {
    const durBuf = new ArrayBuffer(8);
    new DataView(durBuf).setFloat64(0, (options.includeDurationMs * 1_000_000) / scale, false);
    infoChildren.push(0x44, 0x89, 0x88, ...new Uint8Array(durBuf));
  }

  // Info element: 0x1549A966 + 1-byte VINT size
  const infoEl = [0x15, 0x49, 0xa9, 0x66, 0x80 | infoChildren.length, ...infoChildren];
  // Fake Cluster element: 0x1F43B675 + 1-byte VINT size 4 + 4 zero bytes
  const clusterEl = [0x1f, 0x43, 0xb6, 0x75, 0x84, 0x00, 0x00, 0x00, 0x00];
  const segPayload = [...infoEl, ...clusterEl];

  const segSizeBytes = options.unknownSegmentSize
    ? [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]
    : [0x80 | segPayload.length];

  // Minimal EBML Header (0x1A45DFA3, size 4, version 1) + Segment (0x18538067)
  return new Uint8Array([
    0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x86, 0x81, 0x01,
    0x18, 0x53, 0x80, 0x67,
    ...segSizeBytes,
    ...segPayload,
  ]);
}

function findFloat64DurationTag(bytes: Uint8Array): number | null {
  for (let i = 0; i <= bytes.length - 11; i++) {
    if (bytes[i] === 0x44 && bytes[i + 1] === 0x89 && bytes[i + 2] === 0x88) {
      return new DataView(bytes.buffer, bytes.byteOffset + i + 3, 8).getFloat64(0, false);
    }
  }
  return null;
}

test('patchWebmBufferDuration injects missing Duration into live MediaRecorder WebM (unknown segment size)', () => {
  const raw = buildSyntheticWebm({ unknownSegmentSize: true });
  assert.equal(findFloat64DurationTag(raw), null);

  const patched = patchWebmBufferDuration(raw, 5240);
  assert.equal(patched.length, raw.length + 11);

  const durationVal = findFloat64DurationTag(patched);
  assert.equal(durationVal, 5240);

  // Verify Info size VINT increased cleanly by 11 bytes and trailing Cluster remained intact
  const segStart = 9 + 4 + 8; // EBML (9) + SegID (4) + UnknownSegVint (8)
  const infoId = patched.subarray(segStart, segStart + 4);
  assert.deepEqual(Array.from(infoId), [0x15, 0x49, 0xa9, 0x66]);
  const infoSizeByte = patched[segStart + 4];
  assert.equal(infoSizeByte & 0x7f, 15 + 11);
  assert.deepEqual(Array.from(patched.subarray(patched.length - 9)), [
    0x1f, 0x43, 0xb6, 0x75, 0x84, 0x00, 0x00, 0x00, 0x00,
  ]);
});

test('patchWebmBufferDuration updates existing Duration in-place and respects finite Segment size & TimecodeScale', () => {
  const raw = buildSyntheticWebm({
    unknownSegmentSize: false,
    includeDurationMs: 1200,
    timecodeScaleNs: 500_000, // 0.5 ms ticks -> 5000ms = 10000 ticks
  });

  const patched = patchWebmBufferDuration(raw, 5000);
  assert.equal(patched.length, raw.length);
  assert.equal(findFloat64DurationTag(patched), 10000);
});
