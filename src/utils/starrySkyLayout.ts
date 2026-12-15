export interface StarryVideoBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  vw: number;
  vh: number;
}

export type StarZone =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'corner_tl'
  | 'corner_tr'
  | 'corner_bl'
  | 'corner_br'
  | 'center';

export type StarColorHex = '#7CC6F2' | '#F497B6' | '#FFF2C2' | '#EAF4FF';

export interface PlacedStar {
  id: number;
  zone: StarZone;
  left: number;
  top: number;
  sizePx: number;
  color: StarColorHex;
  delaySec: number;
  durationSec: number;
  /** Subtle per-star peak brightness variance [0.56..0.98] for natural celestial depth */
  peakOpacity: number;
}

const STAR_PALETTE: StarColorHex[] = [
  '#7CC6F2',
  '#F497B6',
  '#FFF2C2',
  '#EAF4FF',
  '#7CC6F2',
  '#F497B6',
];

/** Fast deterministic Mulberry32 PRNG for truly chaotic, non-symmetrical, yet render-stable starfields */
function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a genuinely chaotic, non-symmetrical night sky around the video frame using
 * variable-spacing Poisson-disc dart throwing with mathematical guarantees:
 * 1. Zero grid rows, zero columns, zero left-right mirror symmetry (organic clusters & quiet pockets)
 * 2. No two visible stars ever overlap (strict pairwise clearance >= 9px even at peak 1.08x shimmer scale)
 * 3. Margin stars stay cleanly outside the video frame and clear of top-left/top-right UI buttons
 * 4. Gentle, asynchronous pearlescent shimmer durations (4.6s..8.2s) with varied celestial depth sizes (8px..19px)
 */
export function computeNonOverlappingStarryLayout(
  bounds: StarryVideoBounds,
  hideCenterStars = false
): PlacedStar[] {
  const { left, right, top, bottom, vw, vh } = bounds;
  const strictFloorGapPx = 9;
  const maxAnimScale = 1.08;

  // Independent chaotic PRNG stream (non-symmetrical seed)
  const rand = createMulberry32(0x9e3779b9 ^ Math.round(vw * 31) ^ Math.round(vh * 17));

  const isClearlyOutsideVideo = (
    cx: number,
    cy: number,
    sizePx: number,
    minEdgeGap: number
  ): boolean => {
    const half = sizePx * 0.5;
    const dx = Math.max(0, Math.max(left - (cx + half), cx - half - right));
    const dy = Math.max(0, Math.max(top - (cy + half), cy - half - bottom));
    return Math.hypot(dx, dy) >= minEdgeGap;
  };

  const isClearOfTopButtons = (cx: number, cy: number, sizePx: number): boolean => {
    const half = sizePx * 0.5;
    // Top-left Drumov's party emblem
    if (cx - half < 74 && cy - half < 74) return false;
    // Top-right mute & close buttons
    if (cx + half > vw - 114 && cy - half < 74) return false;
    return true;
  };

  const isInsideViewport = (cx: number, cy: number, sizePx: number): boolean => {
    const half = sizePx * 0.5 + 4;
    return cx >= half && cx <= vw - half && cy >= half && cy <= vh - half;
  };

  interface InternalStar extends PlacedStar {
    personalPad: number;
  }

  const placed: InternalStar[] = [];
  let nextId = 1;

  const pickChaoticSize = (maxAllowed: number): number => {
    const r = rand();
    let sz: number;
    if (r < 0.34) {
      // Tiny distant twinkle stars
      sz = 8 + rand() * 2.8;
    } else if (r < 0.78) {
      // Mid-sized soft stars
      sz = 11 + rand() * 3.8;
    } else {
      // Occasional larger hero sparkles
      sz = 15 + rand() * 3.8;
    }
    return Math.round(Math.min(maxAllowed, Math.max(8, sz)));
  };

  const pickChaoticColor = (): StarColorHex =>
    STAR_PALETTE[Math.floor(rand() * STAR_PALETTE.length)];

  const canPlace = (
    cx: number,
    cy: number,
    sizePx: number,
    zone: StarZone,
    personalPad: number
  ): boolean => {
    if (!isInsideViewport(cx, cy, sizePx)) return false;
    if (zone !== 'center') {
      if (!isClearOfTopButtons(cx, cy, sizePx)) return false;
      const edgeGap = zone === 'left' || zone === 'right' ? 12 : 16;
      if (!isClearlyOutsideVideo(cx, cy, sizePx, edgeGap)) return false;
    }

    const rNew = sizePx * 0.5 * maxAnimScale;
    for (let i = 0; i < placed.length; i++) {
      const other = placed[i];
      const rOther = other.sizePx * 0.5 * maxAnimScale;
      // Variable chaotic spacing (at least strictFloorGapPx, often more for natural sky breathing)
      const neededGap = Math.max(strictFloorGapPx, (personalPad + other.personalPad) * 0.5);
      const dist = Math.hypot(cx - other.left, cy - other.top);
      if (dist < rNew + rOther + neededGap) {
        return false;
      }
    }
    return true;
  };

  const tryCommitStar = (
    cx: number,
    cy: number,
    sizePx: number,
    zone: StarZone,
    personalPad: number
  ): boolean => {
    if (!canPlace(cx, cy, sizePx, zone, personalPad)) return false;
    const id = nextId++;
    // Slow, dreamy asynchronous twinkle cycle (4.6s..8.2s) with chaotic phase offset
    const durationSec = Number((4.6 + rand() * 3.6).toFixed(2));
    const delaySec = Number((-rand() * durationSec).toFixed(2));
    // Larger hero stars shine brighter; tiny distant stars stay softer & subtler
    const sizeDepthBoost = Math.max(0, Math.min(1, (sizePx - 8) / 10));
    const peakOpacity = Number((0.58 + sizeDepthBoost * 0.24 + rand() * 0.16).toFixed(2));

    placed.push({
      id,
      zone,
      left: Number(cx.toFixed(1)),
      top: Number(cy.toFixed(1)),
      sizePx,
      color: pickChaoticColor(),
      delaySec,
      durationSec,
      peakOpacity: Math.min(0.98, peakOpacity),
      personalPad,
    });
    return true;
  };

  const areaScale = (vw * vh) / (390 * 844);

  // 1. TOP BLACK SKY — completely chaotic dart throwing across full top band & upper corners
  if (top > 36) {
    const topMinY = 14;
    const topMaxY = top - 20;
    const topArea = vw * Math.max(0, topMaxY - topMinY);
    const targetTop = Math.max(14, Math.min(48, Math.round(topArea / 2450)));
    let placedTop = 0;
    for (let attempt = 0; attempt < targetTop * 26 && placedTop < targetTop; attempt++) {
      const cx = 12 + rand() * (vw - 24);
      const cy = topMinY + rand() * (topMaxY - topMinY);
      const sizePx = pickChaoticSize(18);
      // Chaotic breathing pocket (9..24px) breaks uniformity so stars form organic constellations & voids
      const personalPad = 9 + Math.pow(rand(), 1.35) * 16;
      const zone: StarZone =
        cx < left + 8 ? 'corner_tl' : cx > right - 8 ? 'corner_tr' : 'top';
      if (tryCommitStar(cx, cy, sizePx, zone, personalPad)) {
        placedTop++;
      }
    }
  }

  // 2. BOTTOM BLACK SKY — completely chaotic dart throwing across full bottom band & lower corners
  if (vh - bottom > 36) {
    const botMinY = bottom + 20;
    const botMaxY = vh - 14;
    const botArea = vw * Math.max(0, botMaxY - botMinY);
    const targetBot = Math.max(16, Math.min(54, Math.round(botArea / 2300)));
    let placedBot = 0;
    for (let attempt = 0; attempt < targetBot * 26 && placedBot < targetBot; attempt++) {
      const cx = 12 + rand() * (vw - 24);
      const cy = botMinY + rand() * (botMaxY - botMinY);
      const sizePx = pickChaoticSize(19);
      const personalPad = 9 + Math.pow(rand(), 1.35) * 16;
      const zone: StarZone =
        cx < left + 8 ? 'corner_bl' : cx > right - 8 ? 'corner_br' : 'bottom';
      if (tryCommitStar(cx, cy, sizePx, zone, personalPad)) {
        placedBot++;
      }
    }
  }

  // 3. LEFT & RIGHT SIDE MARGINS — independent chaotic vertical & horizontal scatter (ZERO mirror symmetry!)
  const scatterSideStrip = (zone: 'left' | 'right', minX: number, maxX: number, marginWidth: number) => {
    if (marginWidth < 24) return;
    const videoH = Math.max(60, bottom - top);
    const usableW = Math.max(2, maxX - minX);
    const maxStar = marginWidth < 38 ? 13 : marginWidth < 68 ? 15 : 18;
    const sideArea = Math.max(marginWidth, 34) * videoH;
    // Slight intentional organic count asymmetry between left and right
    const asymmetryJitter = zone === 'left' ? 0.94 : 1.07;
    const targetSide = Math.max(
      8,
      Math.min(46, Math.round((sideArea / 2550) * asymmetryJitter))
    );
    let placedSide = 0;
    for (let attempt = 0; attempt < targetSide * 34 && placedSide < targetSide; attempt++) {
      const sizePx = pickChaoticSize(maxStar);
      const cy = top + 10 + rand() * Math.max(10, videoH - 20);
      let cx: number;
      if (usableW <= 4) {
        const minSafe = zone === 'left' ? 6 + sizePx * 0.5 : right + 12 + sizePx * 0.5;
        const maxSafe = zone === 'left' ? left - 12 - sizePx * 0.5 : vw - 6 - sizePx * 0.5;
        if (maxSafe < minSafe) continue;
        cx = minSafe + rand() * (maxSafe - minSafe);
      } else {
        cx = minX + rand() * usableW;
      }
      // Chaotic vertical gaps between 10px and 30px so side stars never look like evenly-spaced ladder rungs
      const personalPad = 10 + Math.pow(rand(), 1.2) * 22;
      // On narrow mobile side strips, prevent accidental left-right horizontal mirroring at the same Y height
      if (zone === 'right' && marginWidth < 90) {
        const mirrorsLeft = placed.some(
          (other) => other.zone === 'left' && Math.abs(other.top - cy) < 24
        );
        if (mirrorsLeft) continue;
      }
      if (tryCommitStar(cx, cy, sizePx, zone, personalPad)) {
        placedSide++;
      }
    }
  };

  scatterSideStrip('left', 10, left - 18, left);
  scatterSideStrip('right', right + 18, vw - 10, vw - right);

  // 4. CENTER SKY (visible behind the video on initial load / fade-out) — chaotic scatter
  if (!hideCenterStars) {
    const innerW = right - left - 32;
    const innerH = bottom - top - 32;
    if (innerW > 40 && innerH > 40) {
      const targetCenter = Math.max(16, Math.min(42, Math.round(24 * Math.sqrt(areaScale))));
      let placedCenter = 0;
      for (let attempt = 0; attempt < targetCenter * 24 && placedCenter < targetCenter; attempt++) {
        const cx = left + 16 + rand() * innerW;
        const cy = top + 16 + rand() * innerH;
        const sizePx = pickChaoticSize(17);
        const personalPad = 12 + rand() * 18;
        if (tryCommitStar(cx, cy, sizePx, 'center', personalPad)) {
          placedCenter++;
        }
      }
    }
  }

  return placed.map(({ personalPad: _pad, ...star }) => star);
}
