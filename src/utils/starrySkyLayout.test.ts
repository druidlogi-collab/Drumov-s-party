import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNonOverlappingStarryLayout, type StarryVideoBounds } from './starrySkyLayout';

const VIEWPORTS: Array<{ name: string; bounds: StarryVideoBounds; minMarginStars: number }> = [
  {
    name: 'mobile 390x844',
    bounds: { left: 42, right: 348, top: 180, bottom: 660, vw: 390, vh: 844 },
    minMarginStars: 40,
  },
  {
    name: 'compact mobile 360x780',
    bounds: { left: 36, right: 324, top: 168, bottom: 612, vw: 360, vh: 780 },
    minMarginStars: 36,
  },
  {
    name: 'desktop 1440x900',
    bounds: { left: 495, right: 945, top: 110, bottom: 790, vw: 1440, vh: 900 },
    minMarginStars: 70,
  },
];

test('computeNonOverlappingStarryLayout guarantees zero overlap, chaotic non-symmetrical scatter, and gentle shimmer across viewports', () => {
  for (const vp of VIEWPORTS) {
    const stars = computeNonOverlappingStarryLayout(vp.bounds, true);
    assert.ok(
      stars.length >= vp.minMarginStars,
      `${vp.name}: expected >= ${vp.minMarginStars} stars, got ${stars.length}`
    );

    // 1. Strict pairwise non-overlap even at peak 1.08x shimmer scale
    for (let i = 0; i < stars.length; i++) {
      for (let j = i + 1; j < stars.length; j++) {
        const a = stars[i];
        const b = stars[j];
        const dist = Math.hypot(a.left - b.left, a.top - b.top);
        const minAllowed = (a.sizePx + b.sizePx) * 0.5 * 1.08 + 8.5;
        assert.ok(
          dist >= minAllowed,
          `${vp.name}: stars #${a.id} and #${b.id} overlap/crowd (${dist.toFixed(1)}px < ${minAllowed.toFixed(1)}px)`
        );
      }
    }

    // 2. Stay cleanly outside video rectangle & top buttons, inside viewport
    for (const s of stars) {
      assert.notEqual(s.zone, 'center');
      const half = s.sizePx * 0.5;
      assert.ok(s.left >= half && s.left <= vp.bounds.vw - half, `${vp.name}: star X out of bounds`);
      assert.ok(s.top >= half && s.top <= vp.bounds.vh - half, `${vp.name}: star Y out of bounds`);
      assert.ok(
        !(s.left - half < 74 && s.top - half < 74),
        `${vp.name}: star intrudes on top-left emblem`
      );
      assert.ok(
        !(s.left + half > vp.bounds.vw - 114 && s.top - half < 74),
        `${vp.name}: star intrudes on top-right buttons`
      );

      const dx = Math.max(0, Math.max(vp.bounds.left - (s.left + half), s.left - half - vp.bounds.right));
      const dy = Math.max(0, Math.max(vp.bounds.top - (s.top + half), s.top - half - vp.bounds.bottom));
      assert.ok(
        Math.hypot(dx, dy) >= 11.5,
        `${vp.name}: star #${s.id} too close to video edge (${Math.hypot(dx, dy).toFixed(1)}px)`
      );

      // Gentle slow shimmer duration (4.6s..8.2s) & negative staggered delay
      assert.ok(s.durationSec >= 4.6 && s.durationSec <= 8.2, `${vp.name}: shimmer duration out of gentle range`);
      assert.ok(s.delaySec <= 0, `${vp.name}: delay should be negative for immediate asynchronous phase`);
    }

    // 3. Chaotic / non-symmetrical distribution checks:
    // Left and right side margins must NOT mirror each other's Y coordinates
    const leftStars = stars.filter((s) => s.zone === 'left');
    const rightStars = stars.filter((s) => s.zone === 'right');
    assert.ok(leftStars.length >= 4 && rightStars.length >= 4, `${vp.name}: both sides must have stars`);
    let mirroredMatches = 0;
    for (const l of leftStars) {
      if (rightStars.some((r) => Math.hypot(vp.bounds.vw - l.left - r.left, l.top - r.top) < 22)) {
        mirroredMatches++;
      }
    }
    assert.ok(
      mirroredMatches <= Math.max(2, Math.floor(Math.min(leftStars.length, rightStars.length) * 0.3)),
      `${vp.name}: left/right stars appear too mirrored (${mirroredMatches} mirrored pairs)`
    );

    // Top/bottom stars must span continuous Y coordinates (not locked onto 2-3 rigid horizontal rows)
    const botStars = stars.filter((s) => s.zone === 'bottom' || s.zone === 'corner_bl' || s.zone === 'corner_br');
    const uniqueYBins = new Set(botStars.map((s) => Math.round(s.top / 14)));
    assert.ok(
      uniqueYBins.size >= 5,
      `${vp.name}: bottom stars look row-aligned (only ${uniqueYBins.size} distinct Y bands)`
    );
  }
});

test('computeNonOverlappingStarryLayout also places non-overlapping chaotic center stars when video is hidden/fading', () => {
  const bounds: StarryVideoBounds = { left: 42, right: 348, top: 180, bottom: 660, vw: 390, vh: 844 };
  const stars = computeNonOverlappingStarryLayout(bounds, false);
  const centerStars = stars.filter((s) => s.zone === 'center');
  assert.ok(centerStars.length >= 12, `expected >= 12 center stars, got ${centerStars.length}`);

  for (let i = 0; i < stars.length; i++) {
    for (let j = i + 1; j < stars.length; j++) {
      const a = stars[i];
      const b = stars[j];
      const dist = Math.hypot(a.left - b.left, a.top - b.top);
      const minAllowed = (a.sizePx + b.sizePx) * 0.5 * 1.08 + 8.5;
      assert.ok(dist >= minAllowed, `center/margin stars overlap (${dist.toFixed(1)}px < ${minAllowed.toFixed(1)}px)`);
    }
  }
});
