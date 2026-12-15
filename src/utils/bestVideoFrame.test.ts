import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVideoFrameCacheSignature,
  evaluateStopFrameAestheticScore,
  selectBestFrameCandidate,
} from './bestVideoFrame';

function makeSolidFrame(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    buf[p] = r;
    buf[p + 1] = g;
    buf[p + 2] = b;
    buf[p + 3] = 255;
  }
  return buf;
}

function makePortraitSharpFrame(width: number, height: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const inCenter =
        x >= width * 0.28 &&
        x <= width * 0.72 &&
        y >= height * 0.2 &&
        y <= height * 0.68;
      if (inCenter) {
        // Warm skin tone with crisp eye/smile contrast pattern
        const featureBand = (x + y) % 3 === 0;
        buf[p] = featureBand ? 60 : 210;
        buf[p + 1] = featureBand ? 45 : 158;
        buf[p + 2] = featureBand ? 40 : 132;
      } else {
        buf[p] = 175;
        buf[p + 1] = 195;
        buf[p + 2] = 215;
      }
      buf[p + 3] = 255;
    }
  }
  return buf;
}

test('evaluateStopFrameAestheticScore strongly prefers sharp illuminated portrait over dark, washed, or blurry frames', () => {
  const w = 32;
  const h = 32;
  const blackFrame = makeSolidFrame(w, h, 4, 4, 5);
  const blownOutFrame = makeSolidFrame(w, h, 252, 252, 250);
  const blurryUniformSkin = makeSolidFrame(w, h, 205, 160, 136);
  const crispPortrait = makePortraitSharpFrame(w, h);

  const blackScore = evaluateStopFrameAestheticScore(blackFrame, w, h, 0.5);
  const whiteScore = evaluateStopFrameAestheticScore(blownOutFrame, w, h, 0.5);
  const blurryScore = evaluateStopFrameAestheticScore(blurryUniformSkin, w, h, 0.5);
  const crispEarlyScore = evaluateStopFrameAestheticScore(crispPortrait, w, h, 0.06);
  const crispMidScore = evaluateStopFrameAestheticScore(crispPortrait, w, h, 0.52);

  assert.ok(crispEarlyScore > blurryScore + 25);
  assert.ok(crispEarlyScore > blackScore + 40);
  assert.ok(crispEarlyScore > whiteScore + 40);
  // Early clean smile (0.06) should compete fairly with mid-clip (0.52)
  assert.equal(crispEarlyScore, crispMidScore);
});

test('selectBestFrameCandidate picks the highest-scoring non-empty candidate', () => {
  const best = selectBestFrameCandidate([
    { timeSec: 0.1, score: 12.4, dataUrl: 'data:image/jpeg;base64,dark' },
    { timeSec: 0.4, score: 71.2, dataUrl: 'data:image/jpeg;base64,crisp' },
    { timeSec: 2.5, score: 42.0, dataUrl: 'data:image/jpeg;base64,mid' },
  ]);
  assert.equal(best?.timeSec, 0.4);
  assert.equal(best?.dataUrl, 'data:image/jpeg;base64,crisp');
  assert.equal(selectBestFrameCandidate([]), null);
});

test('buildVideoFrameCacheSignature produces deterministic compact cache keys', () => {
  const shortSig1 = buildVideoFrameCacheSignature('/assets/vignettes/demo.mp4', '2026-12-14T10:00:00Z');
  const shortSig2 = buildVideoFrameCacheSignature('/assets/vignettes/demo.mp4', '2026-12-14T10:00:00Z');
  assert.equal(shortSig1, shortSig2);

  const longSrc = `data:video/mp4;base64,${'A'.repeat(500)}Z`;
  const longSig = buildVideoFrameCacheSignature(longSrc);
  assert.ok(longSig.length < 100);
});
