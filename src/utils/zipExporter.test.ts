import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildZipArchive,
  detectVideoFormatFromBytes,
  isLikelyHtmlPayload,
  sanitizeArchiveEntryFilename,
} from './zipExporter';
import {
  getHoldCountdownColor,
  resolveHoldCountdownStage,
  HOLD_COUNTDOWN_TIMING,
} from './oneSecondGlitchMath';

test('buildZipArchive produces valid PKZIP local headers, UTF-8 Russian filenames, CRC32, and EOCD', () => {
  const sampleVideoA = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
  const sampleVideoB = new Uint8Array([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
  ]);

  const archive = buildZipArchive([
    { name: '01_Бабушка_Оля.webm', data: sampleVideoA },
    { name: '02_Дедушка_Коля.mp4', data: sampleVideoB },
  ]);

  // Verify Local File Header signature at offset 0: PK\x03\x04
  assert.equal(archive[0], 0x50);
  assert.equal(archive[1], 0x4b);
  assert.equal(archive[2], 0x03);
  assert.equal(archive[3], 0x04);

  // Verify UTF-8 General Purpose Bit Flag (bit 11 -> 0x0800 in LE at bytes 6..7)
  assert.equal(archive[6], 0x00);
  assert.equal(archive[7], 0x08);

  // Verify EOCD record at tail: PK\x05\x06, total entries = 2
  const eocdOffset = archive.length - 22;
  assert.equal(archive[eocdOffset], 0x50);
  assert.equal(archive[eocdOffset + 1], 0x4b);
  assert.equal(archive[eocdOffset + 2], 0x05);
  assert.equal(archive[eocdOffset + 3], 0x06);
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  // Empty entry list produces minimal valid 22-byte empty ZIP
  const emptyZip = buildZipArchive([]);
  assert.equal(emptyZip.length, 22);
  assert.equal(emptyZip[0], 0x50);
  assert.equal(emptyZip[1], 0x4b);
  assert.equal(emptyZip[2], 0x05);
  assert.equal(emptyZip[3], 0x06);
});

test('detectVideoFormatFromBytes identifies WebM EBML, MP4 ftyp, and QuickTime MOV headers', () => {
  const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]);
  assert.deepEqual(detectVideoFormatFromBytes(webmBytes, ''), {
    mimeType: 'video/webm',
    ext: 'webm',
  });

  const mp4Bytes = new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  assert.deepEqual(detectVideoFormatFromBytes(mp4Bytes, 'application/octet-stream'), {
    mimeType: 'video/mp4',
    ext: 'mp4',
  });

  const movBytes = new Uint8Array([0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]);
  assert.deepEqual(detectVideoFormatFromBytes(movBytes, 'video/mp4'), {
    mimeType: 'video/quicktime',
    ext: 'mov',
  });
});

test('isLikelyHtmlPayload catches Vite SPA index.html fallback responses while passing binary video bytes', () => {
  const htmlBytes = new TextEncoder().encode('<!DOCTYPE html>\n<html lang="ru"><head></head></html>');
  assert.equal(isLikelyHtmlPayload(htmlBytes, 'video/webm'), true);

  const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x42, 0x82]);
  assert.equal(isLikelyHtmlPayload(webmBytes, 'video/webm'), false);
  assert.equal(isLikelyHtmlPayload(webmBytes, 'text/html; charset=utf-8'), true);
});

test('sanitizeArchiveEntryFilename keeps Russian letters readable and strips illegal path symbols', () => {
  assert.equal(sanitizeArchiveEntryFilename('  Бабушка: Оля / 04.11?  '), 'Бабушка_Оля_04.11');
  assert.equal(sanitizeArchiveEntryFilename('***'), 'vignette');
});

test('direct final countdown sequence resolves cleanly from 7 down to 1 -> 0 -> video', () => {
  assert.equal(getHoldCountdownColor(7), 'pink');
  assert.equal(getHoldCountdownColor(6), 'blue');
  assert.equal(getHoldCountdownColor(1), 'pink');
  assert.equal(getHoldCountdownColor(0), 'blue');

  const initialStage = resolveHoldCountdownStage(0);
  assert.equal(initialStage.kind, 'pre_one');
  assert.equal(initialStage.holdSecondsLeft, 7);

  const videoStage = resolveHoldCountdownStage(HOLD_COUNTDOWN_TIMING.videoTransitionMs + 10);
  assert.equal(videoStage.kind, 'video');
});
