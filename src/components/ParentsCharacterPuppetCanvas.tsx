import React, { useEffect, useRef, useState } from 'react';
import {
  computeCharacterChoreographyTargets,
  computeEyebrowVerticalOffset,
  computeFacePerspectiveStripOffsets,
  computeHumanBlinkEnvelope,
  computeMamaFacialSculptAdjustment,
  computeMamaNecklaceAndPendantMask,
  enhanceMamaRealBlueShirtPixel,
  darkenMamaHairPixel,
  computePapaFacialSculptAdjustment,
  computeSmoothSkinMaskWeight,
  computeSmoothSmileCurve,
  computeSmileOpticalWarpOffset,
  computeSmileExpressionBlendWeight,
  recolorPapa3DIrisPixel,
  stepDampedSpring,
} from '../utils/characterAnimationMath';
import mamaTuckedCalmUrl from '../assets/images/mama_tucked_calm_1797078398771.jpg';
import mamaTuckedSmileUrl from '../assets/images/mama_tucked_smile_1797078398350.jpg';

export const MAMA_3D_PIXAR_CHAR_SRC = mamaTuckedCalmUrl;
export const MAMA_3D_PIXAR_SMILE_SRC = mamaTuckedSmileUrl;
export const MAMA_3D_PIXAR_SNAP_SRC = '/assets/aistudio/mama_3d_pixar_snap.jpg';
export const MAMA_3D_PIXAR_SNAPPED_SRC = '/assets/aistudio/mama_3d_pixar_snapped.jpg';

export const PAPA_3D_PIXAR_CHAR_SRC = '/assets/aistudio/papa_3d_pixar_char.jpg';
export const PAPA_3D_PIXAR_SMILE_SRC = '/assets/aistudio/papa_3d_pixar_smile.jpg';
export const PAPA_3D_PIXAR_SNAP_SRC = '/assets/aistudio/papa_3d_pixar_snap.jpg';
export const PAPA_3D_PIXAR_SNAPPED_SRC = '/assets/aistudio/papa_3d_pixar_snapped.jpg';

export type ParentsOneSecActionStage =
  | 'hidden'
  | 'peeking'
  | 'smiling'
  | 'snapping_ready'
  | 'snapped';

export interface ParentCharacterPuppetProps {
  parent: 'papa' | 'mama';
  stage: ParentsOneSecActionStage;
  smileAmount: number; // 0..1
  className?: string;
}

/**
 * Gently harmonizes a 3D character pixel into the same soft pastel nursery color palette
 * as the cloud background (#CFE9FA / #FAD8E6 / #4A4453) WITHOUT changing the actual colors:
 * - Softens harsh pure-black shadows toward the pastel lavender-charcoal shadow tone (#3D3746)
 * - Softens excessive orange/red studio skin saturation by ~11% into a creamy pastel warmth
 * - Blends a delicate 5% airy pastel ambient daylight lift into midtones/highlights
 */
function harmonizePixelToNurseryPalette(
  r: number,
  g: number,
  b: number,
  isPapa: boolean
): [number, number, number] {
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;

  const satFactor = isPapa ? 0.89 : 0.92;
  let hr = luma + (r - luma) * satFactor;
  let hg = luma + (g - luma) * satFactor;
  let hb = luma + (b - luma) * satFactor;

  const shadowWeight = Math.max(0, 1 - luma / 135);
  const shadowFloor = shadowWeight * shadowWeight * (isPapa ? 0.18 : 0.14);
  hr = hr * (1 - shadowFloor) + 64 * shadowFloor;
  hg = hg * (1 - shadowFloor) + 58 * shadowFloor;
  hb = hb * (1 - shadowFloor) + 74 * shadowFloor;

  const highlightWeight = Math.max(0, (luma - 70) / 185) * (isPapa ? 0.055 : 0.045);
  const ambR = isPapa ? 236 : 244;
  const ambG = isPapa ? 246 : 238;
  const ambB = isPapa ? 255 : 236;
  hr = hr * (1 - highlightWeight) + ambR * highlightWeight;
  hg = hg * (1 - highlightWeight) + ambG * highlightWeight;
  hb = hb * (1 - highlightWeight) + ambB * highlightWeight;

  return [
    Math.max(0, Math.min(255, Math.round(hr))),
    Math.max(0, Math.min(255, Math.round(hg))),
    Math.max(0, Math.min(255, Math.round(hb))),
  ];
}

/**
 * Applies a studio-grade 3x3 unsharp-mask clarity pass strictly on interior opaque pixels
 * so irises, catchlights, eyelashes, eyebrows, hair strands, and lips are razor-sharp
 * without introducing any edge halo along the silhouette boundary.
 */
/**
 * Applies a studio-grade 3x3 unsharp-mask clarity pass strictly on detailed interior features
 * (eyes, irises, eyelashes, eyebrows, lips, T-shirt folds) while skipping smooth facial skin
 * so JPEG skin micro-grain is never re-amplified.
 */
function apply3DStudioClaritySharpen(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  strength = 0.48,
  minYToSharpen = 1,
  isPapaForSkinSkip?: boolean
): void {
  const srcCopy = new Uint8ClampedArray(rgba);
  const yStart = Math.max(1, minYToSharpen);
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = isPapaForSkinSkip ? 25 : 35;
  const cropSh = 1100;

  for (let y = yStart; y < h - 1; y++) {
    const row = y * w;
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const p = idx << 2;
      if (srcCopy[p + 3] < 245) continue;

      const r = srcCopy[p];
      const g = srcCopy[p + 1];
      const b = srcCopy[p + 2];

      let activeStrength = strength;
      if (typeof isPapaForSkinSkip === 'boolean') {
        const x1024 = cropSx + (x / w) * cropSw;
        const skinW = computeSmoothSkinMaskWeight(x1024, y1024, r, g, b, isPapaForSkinSkip);
        if (skinW > 0.25) {
          activeStrength = strength * Math.max(0, 1 - (skinW - 0.25) / 0.35);
          if (activeStrength <= 0.02) continue;
        }
      }

      const pL = (idx - 1) << 2;
      const pR = (idx + 1) << 2;
      const pU = (idx - w) << 2;
      const pD = (idx + w) << 2;

      if (
        srcCopy[pL + 3] < 210 ||
        srcCopy[pR + 3] < 210 ||
        srcCopy[pU + 3] < 210 ||
        srcCopy[pD + 3] < 210
      ) {
        continue;
      }

      const avgR = (srcCopy[pL] + srcCopy[pR] + srcCopy[pU] + srcCopy[pD]) * 0.25;
      const avgG =
        (srcCopy[pL + 1] + srcCopy[pR + 1] + srcCopy[pU + 1] + srcCopy[pD + 1]) * 0.25;
      const avgB =
        (srcCopy[pL + 2] + srcCopy[pR + 2] + srcCopy[pU + 2] + srcCopy[pD + 2]) * 0.25;

      rgba[p] = Math.max(0, Math.min(255, Math.round(r + (r - avgR) * activeStrength)));
      rgba[p + 1] = Math.max(0, Math.min(255, Math.round(g + (g - avgG) * activeStrength)));
      rgba[p + 2] = Math.max(0, Math.min(255, Math.round(b + (b - avgB) * activeStrength)));
    }
  }
}

/**
 * Edge-preserving bilateral skin denoiser & even-tone harmonizer ("кожа однотонная без шумов"):
 * - Removes 100% of JPEG noise, pore grain, and blotchy chroma unevenness across forehead, cheeks,
 *   jawline, chin, and neck while preserving crisp bone/rim contours, eyes, brows, lips, and beauty mark.
 * - Normalizes local warm chroma dispersion toward an even, silky 3D Pixar complexion.
 */
async function smoothCharacterSkinEvenly(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  isPapa: boolean,
  sliceRef: { last: number }
): Promise<Uint8ClampedArray> {
  const out = new Uint8ClampedArray(pixels);
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = isPapa ? 25 : 35;
  const cropSh = 1100;

  const yMin = Math.max(3, Math.floor(((210 - cropSy) / cropSh) * h));
  const yMax = Math.min(h - 4, Math.ceil((((isPapa ? 886 : 930) - cropSy) / cropSh) * h));
  const xMin = Math.max(3, Math.floor(((240 - cropSx) / cropSw) * w));
  const xMax = Math.min(w - 4, Math.ceil(((784 - cropSx) / cropSw) * w));

  // Precompute 5x5 spatial Gaussian weights (sigma = 1.95)
  const kRadius = 2;
  const spatialWeights = new Float32Array(25);
  for (let dy = -kRadius; dy <= kRadius; dy++) {
    for (let dx = -kRadius; dx <= kRadius; dx++) {
      spatialWeights[(dy + kRadius) * 5 + (dx + kRadius)] = Math.exp(
        -(dx * dx + dy * dy) / (2 * 1.95 * 1.95)
      );
    }
  }

  // Precompute 1D range Gaussian LUT (sigma = 26) to avoid Math.exp inside the 5x5 inner loop
  const invColorTwoSigmaSq = 1 / (2 * 26 * 26);
  const rangeLutMax = 8192;
  const rangeLut = new Float32Array(rangeLutMax);
  for (let i = 0; i < rangeLutMax; i++) {
    rangeLut[i] = Math.exp(-i * invColorTwoSigmaSq);
  }

  // Precompute character's clean mid-tone skin chroma signature so blotchy red/orange patches homogenize cleanly
  let anchorDrSum = 0;
  let anchorDgSum = 0;
  let anchorDbSum = 0;
  let anchorCount = 0;
  for (let y = yMin; y <= yMax; y += 2) {
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = xMin; x <= xMax; x += 2) {
      const p = (y * w + x) << 2;
      if (pixels[p + 3] < 220) continue;
      const r = pixels[p];
      const g = pixels[p + 1];
      const b = pixels[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma < 125 || luma > 218) continue;
      const x1024 = cropSx + (x / w) * cropSw;
      const wSkin = computeSmoothSkinMaskWeight(x1024, y1024, r, g, b, isPapa);
      if (wSkin < 0.78) continue;
      anchorDrSum += r - luma;
      anchorDgSum += g - luma;
      anchorDbSum += b - luma;
      anchorCount++;
    }
  }
  const hasAnchor = anchorCount > 60;
  const anchorDr = hasAnchor ? anchorDrSum / anchorCount : isPapa ? 28 : 26;
  const anchorDg = hasAnchor ? anchorDgSum / anchorCount : -7;
  const anchorDb = hasAnchor ? anchorDbSum / anchorCount : -22;

  for (let y = yMin; y <= yMax; y++) {
    if ((y & 15) === 0) await yieldSliceIfNeeded(sliceRef);
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = xMin; x <= xMax; x++) {
      const p = (y * w + x) << 2;
      if (pixels[p + 3] < 210) continue;

      const cR = pixels[p];
      const cG = pixels[p + 1];
      const cB = pixels[p + 2];
      const x1024 = cropSx + (x / w) * cropSw;
      const skinMask = computeSmoothSkinMaskWeight(x1024, y1024, cR, cG, cB, isPapa);
      if (skinMask <= 0.02) continue;

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumW = 0;

      for (let dy = -kRadius; dy <= kRadius; dy++) {
        const ny = y + dy;
        const rowBase = ny * w;
        const swRow = (dy + kRadius) * 5 + kRadius;
        for (let dx = -kRadius; dx <= kRadius; dx++) {
          const np = (rowBase + x + dx) << 2;
          if (pixels[np + 3] < 190) continue;

          const nr = pixels[np];
          const ng = pixels[np + 1];
          const nb = pixels[np + 2];
          // Skip non-skin neighbor outliers (e.g. hair or eyelash boundary)
          if (nr - nb < 10) continue;

          const dR = nr - cR;
          const dG = ng - cG;
          const dB = nb - cB;
          const distScale = isPapa ? 1 : 2.1;
          const distBin = ((dR * dR * 0.35 + dG * dG * 0.45 + dB * dB * 0.20) * distScale) | 0;
          if (distBin >= rangeLutMax) continue;
          const weight = spatialWeights[swRow + dx] * rangeLut[distBin];

          sumR += nr * weight;
          sumG += ng * weight;
          sumB += nb * weight;
          sumW += weight;
        }
      }

      if (sumW > 0.001) {
        const bilatR = sumR / sumW;
        const bilatG = sumG / sumW;
        const bilatB = sumB / sumW;
        const bilatLuma = 0.299 * bilatR + 0.587 * bilatG + 0.114 * bilatB;

        // Keep Dad's proven smoothing exact; for Mom use balanced edge-preserving denoising for smooth velvety Pixar skin
        let evenWeight = (isPapa ? 0.34 : 0.14) * skinMask;
        if (isPapa && y1024 >= 455 && y1024 <= 645 && Math.abs(x1024 - 512) > 55) {
          evenWeight = Math.min(0.62, evenWeight + 0.24 * skinMask);
        }
        const evenR = bilatLuma + (isPapa ? anchorDr * 0.90 : anchorDr);
        const evenG = bilatLuma + anchorDg;
        const evenB = bilatLuma + (isPapa ? anchorDb * 0.92 : anchorDb);

        const targetR = bilatR * (1 - evenWeight) + evenR * evenWeight;
        const targetG = bilatG * (1 - evenWeight) + evenG * evenWeight;
        const targetB = bilatB * (1 - evenWeight) + evenB * evenWeight;
        const blendFactor = skinMask * (isPapa ? 0.90 : 0.52);

        out[p] = Math.max(0, Math.min(255, Math.round(cR * (1 - blendFactor) + targetR * blendFactor)));
        out[p + 1] = Math.max(0, Math.min(255, Math.round(cG * (1 - blendFactor) + targetG * blendFactor)));
        out[p + 2] = Math.max(0, Math.min(255, Math.round(cB * (1 - blendFactor) + targetB * blendFactor)));
      }
    }
  }

  return out;
}

/**
 * Removes the exterior solid white background from the 3D character render at Ultra-HD resolution
 * using a border-connected flood-fill matte + smooth anti-aliased edge feathering,
 * harmonizes the character's tonal palette with the pastel nursery background,
 * and enhances fine facial details with a studio clarity pass.
 */
function extract3DPixarCharacterAlphaMatte(
  imgData: ImageData,
  w: number,
  h: number,
  isPapa: boolean
): Uint8ClampedArray {
  const data = imgData.data;
  const total = w * h;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isWhiteBgPixel = (idx: number): boolean => {
    const p = idx * 4;
    if (data[p + 3] < 32) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= 220 && maxC - minC <= 26;
  };

  // Pre-mark transparent pixels and define a wide, natural lower torso boundary
  // below the shoulders (y1024 > 945) so the full outer shoulder slope and extended
  // T-shirt chest/sleeves are completely preserved ("дорисованы").
  // In normalized crop space (Papa: sx=32, sy=25, sw=960, sh=1100; Mama: sx=32, sy=35, sw=960, sh=1100):
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = isPapa ? 25 : 35;
  const cropSh = 1100;

  const isExteriorWhiteBgPixel = (idx: number): boolean => {
    if (!isWhiteBgPixel(idx)) return false;
    const cx = idx % w;
    const cy = (idx - cx) / w;
    const x1024 = cropSx + (cx / w) * cropSw;
    const y1024 = cropSy + (cy / h) * cropSh;
    // Never allow exterior white background flood-fill to enter the character's center neck/chest!
    if (y1024 > 820 && Math.abs(x1024 - 512) < 255) {
      return false;
    }
    // Preserve bright sky-blue shoulder highlights on Mom's real 3D Pixar baby-blue T-shirt
    if (!isPapa && y1024 > 760) {
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      if (b - r >= 8 || Math.min(r, g, b) < 232) {
        return false;
      }
    }
    return true;
  };

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const y1024 = cropSy + ny * cropSh;
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (data[p + 3] < 32) {
        isBg[idx] = 1;
        continue;
      }
      const nx = x / w;
      const x1024 = cropSx + nx * cropSw;

      if (isPapa) {
        // Smoothly round Dad's lower torso capsule starting at y1024 = 905 down to y1024 = 1072
        if (y1024 > 905) {
          const dx = Math.abs(x1024 - 512) / 452;
          const dy = Math.max(0, y1024 - 905) / 167;
          if (Math.pow(dx, 2.6) + Math.pow(dy, 2.2) > 1.0) {
            isBg[idx] = 1;
            continue;
          }
        }
      } else if (y1024 > 922) {
        // Smoothly round Mom's lower portrait bust capsule while keeping her full real shoulders & sleeves intact
        const dx = Math.abs(x1024 - 512) / 462;
        const dy = Math.max(0, y1024 - 922) / 158;
        if (Math.pow(dx, 2.8) + Math.pow(dy, 2.2) > 1.0) {
          isBg[idx] = 1;
          continue;
        }
      }
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (isBg[idx]) {
        queue[tail++] = idx;
        continue;
      }
      const isEdge = x === 0 || x === w - 1 || y === 0;
      if (isEdge && isExteriorWhiteBgPixel(idx)) {
        isBg[idx] = 1;
        queue[tail++] = idx;
      }
    }
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = (curr - cx) / w;

    if (cx > 0) {
      const n = curr - 1;
      if (!isBg[n] && isExteriorWhiteBgPixel(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cx < w - 1) {
      const n = curr + 1;
      if (!isBg[n] && isExteriorWhiteBgPixel(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cy > 0) {
      const n = curr - w;
      if (!isBg[n] && isExteriorWhiteBgPixel(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cy < h - 1) {
      const n = curr + w;
      if (!isBg[n] && isExteriorWhiteBgPixel(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  const out = new Uint8ClampedArray(data.length);

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const y1024 = cropSy + ny * cropSh;
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      let r = data[p];
      let g = data[p + 1];
      let b = data[p + 2];

      if (isBg[idx]) {
        out[p + 3] = 0;
        continue;
      }

      const nx = x / w;
      const x1024 = cropSx + nx * cropSw;
      const absDx1024 = Math.abs(x1024 - 512);
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const rawWarmth = r - b;

      let bgNeighbors = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          if (isBg[yy * w + xx]) bgNeighbors++;
        }
      }

      let alpha = 255;
      if (bgNeighbors > 0) {
        const edgeFactor = Math.max(0.05, 1 - bgNeighbors * 0.055);
        alpha = Math.round(255 * edgeFactor);
        if (minC > 180 && maxC - minC < 26 && (isPapa || y1024 < 760 || b - r < 8)) {
          const spill = (minC - 180) / 75;
          alpha = Math.round(alpha * Math.max(0, 1 - spill * 0.85));
          r = Math.round(r * 0.94);
          g = Math.round(g * 0.94);
          b = Math.round(b * 0.95);
        } else if (!isPapa && y1024 < 760 && minC > 105 && maxC - minC < 26) {
          // Eliminate light-grey JPEG edge halo on outer dark hair silhouette
          const rimSpill = Math.min(1, (minC - 105) / 80);
          alpha = Math.round(alpha * Math.max(0.15, 1 - rimSpill * 0.72));
          r = Math.round(r * 0.55 + 48 * 0.45);
          g = Math.round(g * 0.50 + 34 * 0.50);
          b = Math.round(b * 0.45 + 26 * 0.55);
        }
      }

      // Crisp 2.5px anti-aliased bottom bust rim for both Dad and Mom
      if (isPapa && y1024 > 905) {
        const dx = absDx1024 / 452;
        const dy = Math.max(0, y1024 - 905) / 167;
        const bustDist = Math.pow(dx, 2.6) + Math.pow(dy, 2.2);
        if (bustDist > 0.962) {
          const rimFade = Math.max(0, Math.min(1, (1.0 - bustDist) / 0.038));
          alpha = Math.round(alpha * rimFade);
        }
      } else if (!isPapa && y1024 > 922) {
        const dx = absDx1024 / 462;
        const dy = Math.max(0, y1024 - 922) / 158;
        const bustDist = Math.pow(dx, 2.8) + Math.pow(dy, 2.2);
        if (bustDist > 0.962) {
          const rimFade = Math.max(0, Math.min(1, (1.0 - bustDist) / 0.038));
          alpha = Math.round(alpha * rimFade);
        }
      }

      const rawR = r;
      const rawG = g;
      const rawB = b;
      [r, g, b] = harmonizePixelToNurseryPalette(r, g, b, isPapa);

      if (isPapa && y1024 >= 410 && y1024 <= 450) {
        const [ir, ig, ib] = recolorPapa3DIrisPixel(x1024, y1024, rawR, rawG, rawB);
        if (ir !== rawR || ig !== rawG || ib !== rawB) {
          r = ir;
          g = ig;
          b = ib;
        }
      }

      // Subtly deepen Mom's hair tone into a rich espresso brunette (strictly protecting eyes, brows, skin, ears, and shirt)
      if (!isPapa && y1024 <= 850) {
        [r, g, b] = darkenMamaHairPixel(x1024, y1024, rawR, rawG, rawB, r, g, b);
      }

      // ======================================================================
      // CRISP, GAP-FREE, ANATOMICALLY FITTED 3D T-SHIRTS:
      // - Dad (pink T-shirt): follows his EXACT natural 3D ribbed crew-neck collar and
      //   cotton jersey fabric folds (zero double-collar bleed onto neck skin, zero gaps)
      // - Mom (blue T-shirt): cleanly separates her curved brown hair tips resting ON TOP
      //   of her shoulders from her crisp 3D blue jersey T-shirt and ribbed scoop collar
      //   below her pearl necklace & gold pendant (zero black jagged pixels, zero gaps)
      // ======================================================================
      if (isPapa && y1024 > 785) {
        const absDx = Math.abs(x1024 - 512);
        // Dad's neck skin has rawWarmth >= 41 everywhere; his real 3D grey T-shirt has rawWarmth <= 14.
        // Below y1024 = 1012 the entire width is pure T-shirt fabric.
        let shirtWeight = 0;
        if (y1024 >= 1012) {
          shirtWeight = 1.0;
        } else if (rawWarmth < 32) {
          shirtWeight = Math.max(0, Math.min(1, (32 - rawWarmth) / 15));
        }

        if (shirtWeight > 0.01) {
          // Preserve full 3D fabric contrast, ribbed collar ridges, and subtle jersey knit texture
          // while softly rounding the extended lower chest volume (y1024 > 1018) to avoid flat streaking.
          let fabricLuma = luma;
          if (y1024 > 1016) {
            const extT = Math.min(1, (y1024 - 1016) / 60);
            const horizWrap = Math.max(0, 1 - Math.pow(absDx / 440, 2));
            const synthWeave =
              Math.sin(x1024 * 0.85 + y1024 * 0.45) * 1.8 +
              Math.sin(x1024 * 0.22 - y1024 * 0.32) * 2.4;
            const targetChestLuma = 78 + horizWrap * 42 - extT * 18 + synthWeave;
            fabricLuma = luma * (1 - extT * 0.65) + targetChestLuma * (extT * 0.65);
          }

          const t = Math.max(0, Math.min(1, (fabricLuma - 38) / 128));
          // Crisp, rich pastel rose-pink (#BE5F85 shadow -> #EA92B5 mid -> #FFD4E6 highlight)
          const pinkR = Math.round(190 + t * 65);
          const pinkG = Math.round(95 + t * 117);
          const pinkB = Math.round(133 + t * 97);

          r = Math.round(r * (1 - shirtWeight) + pinkR * shirtWeight);
          g = Math.round(g * (1 - shirtWeight) + pinkG * shirtWeight);
          b = Math.round(b * (1 - shirtWeight) + pinkB * shirtWeight);
        }
      } else if (!isPapa && y1024 >= 780) {
        const neckJ = computeMamaNecklaceAndPendantMask(x1024, y1024);

        // Crisp 3D pearl necklace & gold pendant contour enhancement while keeping neck skin untouched
        if (neckJ.pearlMask > 0.04 && rawWarmth >= -2) {
          const beadContrast = (luma - 186) * 0.28 * neckJ.pearlMask;
          const pearlBoost = luma > 205 ? (luma - 205) * 0.14 * neckJ.pearlMask : 0;
          r = Math.max(0, Math.min(255, Math.round(rawR * 0.75 + r * 0.25 + beadContrast + pearlBoost)));
          g = Math.max(0, Math.min(255, Math.round(rawG * 0.75 + g * 0.25 + beadContrast + pearlBoost)));
          b = Math.max(0, Math.min(255, Math.round(rawB * 0.75 + b * 0.25 + beadContrast + pearlBoost * 0.92)));
        } else if (neckJ.pendantMask > 0.04 && rawWarmth >= 6) {
          const goldContrast = (luma - 148) * 0.24 * neckJ.pendantMask;
          r = Math.max(0, Math.min(255, Math.round(rawR * 0.8 + r * 0.2 + goldContrast * 1.1)));
          g = Math.max(0, Math.min(255, Math.round(rawG * 0.8 + g * 0.2 + goldContrast * 0.92)));
          b = Math.max(0, Math.min(255, Math.round(rawB * 0.8 + b * 0.2 + goldContrast * 0.68)));
        }

        // Enrich Mom's genuine 3D Pixar baby-blue cotton T-shirt pixels (cool blue fabric only: rawB - rawR >= 5)
        // preserving 100% of real 3D folds, ribbed collar, full rounded shoulders, and long tucked hair behind her back!
        if (rawB - rawR >= 5) {
          [r, g, b] = enhanceMamaRealBlueShirtPixel(rawR, rawG, rawB);
        }
      }

      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = alpha;
    }
  }

  // Keep clarity crisp ONLY on eyes, eyebrows, lips & T-shirt folds while preserving silky noise-free skin
  const faceMinY = Math.round((((isPapa ? 320 : 295) - cropSy) / cropSh) * h);
  apply3DStudioClaritySharpen(out, w, h, 0.42, faceMinY, isPapa);
  return out;
}

/**
 * Builds an offscreen high-resolution canvas from an RGBA pixel buffer.
 */
function createHighResCanvasFromPixels(
  pixels: Uint8ClampedArray,
  w: number,
  h: number
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(w, h);
    imgData.data.set(pixels);
    ctx.putImageData(imgData, 0, 0);
  }
  return c;
}


/**
 * Refines Mom's 3D portrait texture once at load time using 4-tap bilinear resampling:
 * - Straightens & fills natural sable eyebrows slightly closer to her eyes
 * - Softens protruding black cat-eye eyeliner wings & rounds warm chestnut eyes
 * - Sculpts soft, full, rounded cheeks & clean symmetrical oval without gaunt hollowing
 * - Sculpts Mom's signature warm closed-lip upturned smile & dimpled cheeks while locking her beauty mark
 */
async function sculptMama3DFacialFeatures(
  pixels: Uint8ClampedArray,
  calmRefPixels: Uint8ClampedArray | null,
  w: number,
  h: number,
  smileStrength: number,
  sliceRef: { last: number }
): Promise<Uint8ClampedArray> {
  const src = new Uint8ClampedArray(pixels);
  // Anchor ONLY outer hair curtains & ears (absDx > 190) so sculpted face oval applies cleanly across calm & smile
  if (calmRefPixels && calmRefPixels.length === src.length) {
    const cropSx = 32;
    const cropSw = 960;
    const cropSy = 35;
    const cropSh = 1100;
    for (let y = 0; y < h; y++) {
      const y1024 = cropSy + (y / h) * cropSh;
      if (y1024 < 530 || y1024 > 835) continue;
      for (let x = 0; x < w; x++) {
        const x1024 = cropSx + (x / w) * cropSw;
        const absDx = Math.abs(x1024 - 512);
        if (absDx <= 190) continue;
        const edgeW = Math.max(0, Math.min(1, (absDx - 190) / 36));
        const p = (y * w + x) << 2;
        src[p] = Math.round(src[p] * (1 - edgeW) + calmRefPixels[p] * edgeW);
        src[p + 1] = Math.round(src[p + 1] * (1 - edgeW) + calmRefPixels[p + 1] * edgeW);
        src[p + 2] = Math.round(src[p + 2] * (1 - edgeW) + calmRefPixels[p + 2] * edgeW);
        src[p + 3] = Math.round(src[p + 3] * (1 - edgeW) + calmRefPixels[p + 3] * edgeW);
      }
    }
  }

  const out = new Uint8ClampedArray(src);
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = 35;
  const cropSh = 1100;

  const yMin = Math.max(1, Math.floor(((168 - cropSy) / cropSh) * h));
  const yMax = Math.min(h - 2, Math.ceil(((775 - cropSy) / cropSh) * h));
  const xMin = Math.max(1, Math.floor(((285 - cropSx) / cropSw) * w));
  const xMax = Math.min(w - 2, Math.ceil(((739 - cropSx) / cropSw) * w));

  for (let y = yMin; y <= yMax; y++) {
    if ((y & 31) === 0) await yieldSliceIfNeeded(sliceRef);
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = xMin; x <= xMax; x++) {
      const x1024 = cropSx + (x / w) * cropSw;
      const p = (y * w + x) << 2;
      if (src[p + 3] < 20) continue;

      const absDx = Math.abs(x1024 - 512);
      const adj = computeMamaFacialSculptAdjustment(x1024, y1024, smileStrength);
      const distFromMole = Math.hypot(x1024 - 440.2, y1024 - 710.8);
      const minIrisDist = Math.min(
        Math.hypot(x1024 - 405.1, y1024 - 424.8),
        Math.hypot(x1024 - 617.9, y1024 - 424.9)
      );

      // Smooth C1 full-face bilinear sculpt warp (protects pupils/irises, outer hair, and beauty mark crisp)
      let faceWarpW = 0;
      if (y1024 >= 170 && y1024 <= 762 && absDx <= 194) {
        const topFade = y1024 < 205 ? (y1024 - 170) / 35 : 1;
        const botFade = y1024 > 732 ? Math.max(0, 1 - (y1024 - 732) / 30) : 1;
        const hairFade = absDx > 168 ? Math.max(0, 1 - (absDx - 168) / 26) : 1;
        const irisGuard =
          minIrisDist < 20 ? 0 : minIrisDist < 28 ? (minIrisDist - 20) / 8 : 1;
        const nostrilGuard =
          absDx < 22 && Math.abs(y1024 - 532) < 12 ? 0.25 : 1;
        const moleGuard =
          distFromMole < 11 ? 0 : distFromMole < 17 ? (distFromMole - 11) / 6 : 1;
        faceWarpW = topFade * botFade * hairFade * irisGuard * nostrilGuard * moleGuard;
      }

      let r = src[p];
      let g = src[p + 1];
      let b = src[p + 2];
      let a = src[p + 3];

      if (faceWarpW > 0.01 && (Math.abs(adj.srcOffsetX) > 0.04 || Math.abs(adj.srcOffsetY) > 0.04)) {
        const sx = Math.max(1, Math.min(w - 2, x + ((adj.srcOffsetX * faceWarpW) / cropSw) * w));
        const sy = Math.max(1, Math.min(h - 2, y + ((adj.srcOffsetY * faceWarpW) / cropSh) * h));
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const fx = sx - x0;
        const fy = sy - y0;
        const invFx = 1 - fx;
        const invFy = 1 - fy;

        const p00 = (y0 * w + x0) << 2;
        const p10 = (y0 * w + x0 + 1) << 2;
        const p01 = ((y0 + 1) * w + x0) << 2;
        const p11 = ((y0 + 1) * w + x0 + 1) << 2;
        const w00 = invFx * invFy;
        const w10 = fx * invFy;
        const w01 = invFx * fy;
        const w11 = fx * fy;

        r = src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11;
        g = src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11;
        b = src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11;
        a = src[p00 + 3] * w00 + src[p10 + 3] * w10 + src[p01 + 3] * w01 + src[p11 + 3] * w11;
      }

      // Gently soften protruding sharp black cat-eye eyeliner wing tips into warm natural eyelid skin
      if (adj.eyelinerWingSoften > 0.04) {
        const lumaWing = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lumaWing < 172 && r - b < 32) {
          const yAbove = Math.max(1, Math.round(y - (13 / cropSh) * h));
          const yBelow = Math.min(h - 2, Math.round(y + (13 / cropSh) * h));
          const xOuter = x1024 < 512
            ? Math.max(1, Math.round(x - (6 / cropSw) * w))
            : Math.min(w - 2, Math.round(x + (6 / cropSw) * w));
          const pAbove = (yAbove * w + x) << 2;
          const pBelow = (yBelow * w + x) << 2;
          const pOut = (y * w + xOuter) << 2;
          const lAbove = 0.299 * src[pAbove] + 0.587 * src[pAbove + 1] + 0.114 * src[pAbove + 2];
          const lBelow = 0.299 * src[pBelow] + 0.587 * src[pBelow + 1] + 0.114 * src[pBelow + 2];
          const lOut = 0.299 * src[pOut] + 0.587 * src[pOut + 1] + 0.114 * src[pOut + 2];
          let lidP = lAbove >= lBelow ? pAbove : pBelow;
          let lidLuma = Math.max(lAbove, lBelow);
          if (lOut > lidLuma && src[pOut] - src[pOut + 2] >= 12) {
            lidP = pOut;
            lidLuma = lOut;
          }
          if (lidLuma > lumaWing + 10) {
            const wingW = Math.min(0.95, adj.eyelinerWingSoften * 1.25);
            r = r * (1 - wingW) + src[lidP] * wingW;
            g = g * (1 - wingW) + src[lidP + 1] * wingW;
            b = b * (1 - wingW) + src[lidP + 2] * wingW;
          }
        }
      }

      // Rich natural sable depth on straighter fuller eyebrows
      if (adj.browSableDepth > 0.12 && y1024 >= 332 && y1024 <= 384) {
        const lumaBrow = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lumaBrow < 174 && r - b < 36) {
          const bd = Math.min(0.42, adj.browSableDepth * ((174 - lumaBrow) / 174) * 0.48);
          r = r * (1 - bd) + 40 * bd;
          g = g * (1 - bd) + 32 * bd;
          b = b * (1 - bd) + 30 * bd;
        }
      }

      // Deep warm dark-espresso umber iris depth while leaving crisp dark pupil & specular glints intact
      if (adj.irisWarmth > 0.04) {
        const lumaIris = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lumaIris > 26 && lumaIris < 126 && r - b < 34) {
          const iw = adj.irisWarmth * 0.72;
          r = r * (1 - iw * 0.22) + 48 * (iw * 0.22);
          g = g * (1 - iw * 0.26) + 32 * (iw * 0.26);
          b = b * (1 - iw * 0.30) + 24 * (iw * 0.30);
        }
      }

      const warmth = r - b;
      const isSkin = warmth >= 12 && r > 125;

      // Subtle clean under-chin separation & soft studio illumination (zero gaunt cheek hollowing!)
      if (isSkin && distFromMole > 13.0) {
        if (adj.jawBalanceShadow > 0.02) {
          const js = adj.jawBalanceShadow * 0.05;
          r = r * (1 - js) + 176 * js;
          g = g * (1 - js) + 132 * js;
          b = b * (1 - js) + 116 * js;
        }
        if (adj.noseSculptShadow > 0.02) {
          const nss = adj.noseSculptShadow * 0.038;
          r = r * (1 - nss) + 180 * nss;
          g = g * (1 - nss) + 134 * nss;
          b = b * (1 - nss) + 120 * nss;
        }
        if (adj.highlightGlow > 0.02 && r > 142) {
          const hg = adj.highlightGlow * 4.2;
          r = Math.min(255, r + hg);
          g = Math.min(255, g + hg * 0.90);
          b = Math.min(255, b + hg * 0.84);
        }
      }

      // Subtle rose-mauve lip warmth & sweet smile corner / cheek apple glow
      if (adj.lipRoseBoost > 0.02 && warmth > 18 && r > 108 && y1024 >= 596 && y1024 <= 654) {
        const lr = adj.lipRoseBoost * 0.42;
        r = Math.min(255, r + 8.5 * lr);
        g = Math.min(255, g + 1.8 * lr);
        b = Math.min(255, b + 3.4 * lr);
      }

      const smileExprScale = 0.35 + 0.65 * smileStrength;
      if (distFromMole > 13.0) {
        if (adj.creaseSoften > 0.02) {
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          if (luma < 178) {
            const lift = ((178 - luma) / 178) * adj.creaseSoften * 0.28 * smileExprScale;
            r = Math.min(255, r + (232 - r) * lift);
            g = Math.min(255, g + (190 - g) * lift);
            b = Math.min(255, b + (172 - b) * lift);
          }
        }
        if (adj.cheekGlow > 0.02 && r > 148) {
          const cg = adj.cheekGlow * 0.44 * smileExprScale;
          r = Math.min(255, r + 7.2 * cg);
          g = Math.min(255, g + 2.0 * cg);
          b = Math.min(255, b + 3.6 * cg);
        }
      }

      out[p] = Math.max(0, Math.min(255, Math.round(r)));
      out[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
      out[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
      out[p + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }

  return out;
}

/**
 * Refines Dad's 3D portrait texture once at load time using 4-tap bilinear resampling:
 * - Balances lower-jaw corners symmetrically into a cohesive Pixar 3D oval matching Mom
 * - Adds subtle brow lift, Duchenne lower-lid warmth, smile cheek glow & crease relief
 * - Adds crisp studio dual catchlights matched to his smoky green-grey irises
 */
async function sculptPapa3DFacialFeatures(
  pixels: Uint8ClampedArray,
  calmRefPixels: Uint8ClampedArray | null,
  w: number,
  h: number,
  smileStrength: number,
  sliceRef: { last: number }
): Promise<Uint8ClampedArray> {
  const src = new Uint8ClampedArray(pixels);
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = 25;
  const cropSh = 1100;

  // Keep ears & outer silhouette anchored outside sculpted jawline contour (absDx > 198) across calm <-> smile frames
  if (calmRefPixels && calmRefPixels.length === src.length) {
    for (let y = 0; y < h; y++) {
      const y1024 = cropSy + (y / h) * cropSh;
      if (y1024 < 530 || y1024 > 835) continue;
      for (let x = 0; x < w; x++) {
        const x1024 = cropSx + (x / w) * cropSw;
        const absDx = Math.abs(x1024 - 512);
        if (absDx <= 198) continue;
        const edgeW = Math.max(0, Math.min(1, (absDx - 198) / 36));
        const p = (y * w + x) << 2;
        src[p] = Math.round(src[p] * (1 - edgeW) + calmRefPixels[p] * edgeW);
        src[p + 1] = Math.round(src[p + 1] * (1 - edgeW) + calmRefPixels[p + 1] * edgeW);
        src[p + 2] = Math.round(src[p + 2] * (1 - edgeW) + calmRefPixels[p + 2] * edgeW);
        src[p + 3] = Math.round(src[p + 3] * (1 - edgeW) + calmRefPixels[p + 3] * edgeW);
      }
    }
  }

  const out = new Uint8ClampedArray(src);
  const yMin = Math.max(1, Math.floor(((210 - cropSy) / cropSh) * h));
  const yMax = Math.min(h - 2, Math.ceil(((790 - cropSy) / cropSh) * h));
  const xMin = Math.max(1, Math.floor(((210 - cropSx) / cropSw) * w));
  const xMax = Math.min(w - 2, Math.ceil(((814 - cropSx) / cropSw) * w));

  for (let y = yMin; y <= yMax; y++) {
    if ((y & 31) === 0) await yieldSliceIfNeeded(sliceRef);
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = xMin; x <= xMax; x++) {
      const x1024 = cropSx + (x / w) * cropSw;
      const p = (y * w + x) << 2;
      if (src[p + 3] < 20) continue;

      const adj = computePapaFacialSculptAdjustment(x1024, y1024, smileStrength);
      const sx = Math.max(1, Math.min(w - 2, x + (adj.srcOffsetX / cropSw) * w));
      const sy = Math.max(1, Math.min(h - 2, y + (adj.srcOffsetY / cropSh) * h));

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const invFx = 1 - fx;
      const invFy = 1 - fy;

      const p00 = (y0 * w + x0) << 2;
      const p10 = (y0 * w + x0 + 1) << 2;
      const p01 = ((y0 + 1) * w + x0) << 2;
      const p11 = ((y0 + 1) * w + x0 + 1) << 2;

      const w00 = invFx * invFy;
      const w10 = fx * invFy;
      const w01 = invFx * fy;
      const w11 = fx * fy;

      let r = src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11;
      let g = src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11;
      let b = src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11;
      const a = src[p00 + 3] * w00 + src[p10 + 3] * w10 + src[p01 + 3] * w01 + src[p11 + 3] * w11;

      if (adj.creaseSoften > 0.02) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma < 172) {
          const lift = ((172 - luma) / 172) * adj.creaseSoften * 0.36;
          r = Math.min(255, r + (222 - r) * lift);
          g = Math.min(255, g + (180 - g) * lift);
          b = Math.min(255, b + (162 - b) * lift);
        }
      }

      if (adj.cheekGlow > 0.02 && r > 142) {
        const cg = adj.cheekGlow;
        r = Math.min(255, r + 2.2 * cg);
        g = Math.min(255, g + 1.4 * cg);
        b = Math.min(255, b + 1.5 * cg);
      }

      if (adj.highlightGlow > 0.02 && r > 136) {
        const hg = adj.highlightGlow * 7.2;
        r = Math.min(255, r + hg);
        g = Math.min(255, g + hg * 0.90);
        b = Math.min(255, b + hg * 0.82);
      }

      if (adj.lipWarmth > 0.02 && r - b > 22) {
        const lw = adj.lipWarmth;
        r = Math.min(255, r + 9.5 * lw);
        g = Math.min(255, g + 2.2 * lw);
        b = Math.min(255, b + 4.5 * lw);
      }

      if (adj.jawBalanceShadow > 0.02 && r > 140) {
        const js = adj.jawBalanceShadow * 0.04;
        r = r * (1 - js) + 186 * js;
        g = g * (1 - js) + 144 * js;
        b = b * (1 - js) + 128 * js;
      }

      // Dad's signature single beauty mark / mole ("родинка" on his outer-mid right cheek, without the pimple above)
      if (adj.beautyMarkRim > 0.01 && r > 120) {
        const rimLift = adj.beautyMarkRim * 3.8;
        r = Math.min(255, r + rimLift);
        g = Math.min(255, g + rimLift * 0.86);
        b = Math.min(255, b + rimLift * 0.76);
      }
      if (adj.beautyMarkCore > 0.01) {
        const bm = Math.min(0.86, adj.beautyMarkCore * 0.84);
        // Warm natural medium-brown skin mole (#614030) matching Dad's photo without looking harsh black or washed out
        r = r * (1 - bm) + 97 * bm;
        g = g * (1 - bm) + 64 * bm;
        b = b * (1 - bm) + 48 * bm;
      }

      out[p] = Math.max(0, Math.min(255, Math.round(r)));
      out[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
      out[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
      out[p + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }

  return out;
}

/**
 * Deterministically enhances Dad's 3D hair at 520x600 resolution identically across calm & smile poses:
 * 1. Expands crown & upper-side volume outward by cloning his real 3D Pixar hair texture with organic tuft contours ("волос больше, голова гуще")
 * 2. Thickens front hairline & blends natural dense crop strands into the bare temple fade ("голова гуще")
 * 3. Deepens his hair shade into a richer, slightly darker warm dark-espresso chestnut while preserving 3D crown highlights ("слегка темнее волосы")
 */
async function enhancePapa3DHairVolumeAndTone(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  sliceRef: { last: number }
): Promise<Uint8ClampedArray> {
  const src = new Uint8ClampedArray(pixels);
  const out = new Uint8ClampedArray(pixels);

  const cropSx = 32;
  const cropSw = 960;
  const cropSy = 25;
  const cropSh = 1100;

  const sampleBilinear = (sx: number, sy: number): [number, number, number, number] => {
    const cx = Math.max(0, Math.min(w - 1.001, sx));
    const cy = Math.max(0, Math.min(h - 1.001, sy));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(w - 1, x0 + 1);
    const y1 = Math.min(h - 1, y0 + 1);
    const fx = cx - x0;
    const fy = cy - y0;
    const invFx = 1 - fx;
    const invFy = 1 - fy;
    const p00 = (y0 * w + x0) << 2;
    const p10 = (y0 * w + x1) << 2;
    const p01 = (y1 * w + x0) << 2;
    const p11 = (y1 * w + x1) << 2;
    const w00 = invFx * invFy;
    const w10 = fx * invFy;
    const w01 = invFx * fy;
    const w11 = fx * fy;
    return [
      src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11,
      src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11,
      src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11,
      src[p00 + 3] * w00 + src[p10 + 3] * w10 + src[p01 + 3] * w01 + src[p11 + 3] * w11,
    ];
  };

  // Pass 1: Build a smooth, naturally swept fuller crown (NOT a spiky "ежик" buzz cut)
  const crownCenterX = 512;
  const crownCenterY = 258;
  const maxGrowY = Math.ceil(((346 - cropSy) / cropSh) * h);

  const isNearOriginalExterior = (px: number, py: number): boolean => {
    const rScan = 4;
    for (let dy = -rScan; dy <= rScan; dy += 2) {
      const yy = py + dy;
      if (yy < 0 || yy >= h) return true;
      for (let dx = -rScan; dx <= rScan; dx += 2) {
        const xx = px + dx;
        if (xx < 0 || xx >= w) return true;
        if (src[((yy * w + xx) << 2) + 3] < 245) return true;
      }
    }
    return false;
  };

  for (let y = 2; y <= maxGrowY; y++) {
    if ((y & 31) === 0) await yieldSliceIfNeeded(sliceRef);
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = 2; x < w - 2; x++) {
      const x1024 = cropSx + (x / w) * cropSw;
      const dx = x1024 - crownCenterX;
      const dy = y1024 - crownCenterY;
      const dist = Math.hypot(dx, dy);
      if (dist < 40) continue;

      const angle = Math.atan2(dy, dx); // -PI..PI; top crown is around -PI/2
      const topness = Math.max(0, -Math.sin(angle)); // 1 at top center, 0 at horizontal ears
      const sideFalloff = y1024 > 320 ? Math.max(0, 1 - (y1024 - 320) / 24) : 1;
      if (sideFalloff <= 0.01) continue;

      // Gentle asymmetric layered crop contour (soft rounded top, zero spiky radial bristles)
      const smoothSweepContour =
        Math.sin(angle * 3.2 + 0.7) * 1.35 + Math.cos(angle * 7.0 - 0.4) * 0.4;

      const p = (y * w + x) << 2;
      const curAlpha = src[p + 3];
      const nearOldRim = curAlpha < 245 || isNearOriginalExterior(x, y);

      if (nearOldRim && y1024 < 338 && dist > 135) {
        const growth1024 = (5.0 + 8.4 * Math.pow(topness, 0.85) + smoothSweepContour) * sideFalloff;
        if (growth1024 > 1.2) {
          const ux = dx / dist;
          const uy = dy / dist;
          // Tangential unit vector along scalp arc to smooth vertical bristles into soft combed hair
          const txVec = -uy;
          const tyVec = ux;

          let foundDist1024 = -1;
          for (let step1024 = 4; step1024 <= growth1024 + 12; step1024 += 3.5) {
            const tx = x - ((ux * step1024) / cropSw) * w;
            const ty = y - ((uy * step1024) / cropSh) * h;
            const [tr, tg, tb, ta] = sampleBilinear(tx, ty);
            if (ta > 246 && tr - tb < 29 && tr < 176 && !isNearOriginalExterior(Math.round(tx), Math.round(ty))) {
              foundDist1024 = step1024;
              break;
            }
          }

          if (foundDist1024 >= 0 && foundDist1024 <= growth1024 + 4.5) {
            // Pull smoothly into solid crown & blend 5 tangential arc samples so hair flows softly
            const fiberPull = foundDist1024 + 7.2;
            const baseSx = x - ((ux * fiberPull) / cropSw) * w;
            const baseSy = y - ((uy * fiberPull) / cropSh) * h;

            let sumR = 0;
            let sumG = 0;
            let sumB = 0;
            let weightSum = 0;
            const tanOffsets = [-4.0, -2.0, 0, 2.0, 4.0];
            const tanWeights = [0.15, 0.22, 0.26, 0.22, 0.15];
            for (let k = 0; k < tanOffsets.length; k++) {
              const tOff = tanOffsets[k];
              const sx = baseSx + ((txVec * tOff) / cropSw) * w;
              const sy = baseSy + ((tyVec * tOff) / cropSh) * h;
              const [sr, sg, sb, sa] = sampleBilinear(sx, sy);
              if (sa > 220 && sr - sb < 30 && sr < 180) {
                sumR += sr * tanWeights[k];
                sumG += sg * tanWeights[k];
                sumB += sb * tanWeights[k];
                weightSum += tanWeights[k];
              }
            }

            if (weightSum > 0.35) {
              const avgR = sumR / weightSum;
              const avgG = sumG / weightSum;
              const avgB = sumB / weightSum;
              const edgeDepth = growth1024 + 4.5 - foundDist1024;
              // Soft feathered plush outer edge (zero harsh jagged rim)
              const outerAlpha = Math.max(
                0,
                Math.min(255, Math.round(255 * Math.min(1, edgeDepth / 4.8)))
              );
              if (outerAlpha > 4) {
                const replaceW = curAlpha < 10 ? 1 : Math.min(1, outerAlpha / 255);
                out[p] = Math.round(out[p] * (1 - replaceW) + avgR * replaceW);
                out[p + 1] = Math.round(out[p + 1] * (1 - replaceW) + avgG * replaceW);
                out[p + 2] = Math.round(out[p + 2] * (1 - replaceW) + avgB * replaceW);
                out[p + 3] = Math.max(curAlpha >= 245 ? 255 : 0, outerAlpha);
              }
            }
          }
        }
      }

      // Velvet-soft smoothing across upper crown & hairline so hair looks plush and soft rather than prickly
      if (curAlpha > 200) {
        if (y1024 < 252 && topness > 0.15) {
          const ux = dx / dist;
          const uy = dy / dist;
          const txVec = -uy;
          const tyVec = ux;
          const [lR, lG, lB, lA] = sampleBilinear(x - ((txVec * 3.2) / cropSw) * w, y - ((tyVec * 3.2) / cropSh) * h);
          const [rR, rG, rB, rA] = sampleBilinear(x + ((txVec * 3.2) / cropSw) * w, y + ((tyVec * 3.2) / cropSh) * h);
          const [inR, inG, inB, inA] = sampleBilinear(x - ((ux * 2.2) / cropSw) * w, y - ((uy * 2.2) / cropSh) * h);
          if (lA > 230 && rA > 230 && lR - lB < 30 && rR - rB < 30) {
            const softBlend = 0.42 + 0.20 * topness;
            const hasInner = inA > 235 && inR - inB < 30;
            const tangR = hasInner ? lR * 0.36 + rR * 0.36 + inR * 0.28 : (lR + rR) * 0.5;
            const tangG = hasInner ? lG * 0.36 + rG * 0.36 + inG * 0.28 : (lG + rG) * 0.5;
            const tangB = hasInner ? lB * 0.36 + rB * 0.36 + inB * 0.28 : (lB + rB) * 0.5;
            out[p] = Math.round(out[p] * (1 - softBlend) + tangR * softBlend);
            out[p + 1] = Math.round(out[p + 1] * (1 - softBlend) + tangG * softBlend);
            out[p + 2] = Math.round(out[p + 2] * (1 - softBlend) + tangB * softBlend);
          }
        }

        const absDx = Math.abs(dx);
        const absNx = absDx / 215;
        const hairlineCurveY =
          216 - 11 * Math.sin(Math.min(1, absNx) * Math.PI * 0.85) + absNx * absNx * 16;
        const hairlineWave = Math.sin(x1024 * 0.16 + 0.5) * 2.4;
        const targetHairlineY = hairlineCurveY + hairlineWave;

        if (y1024 >= targetHairlineY - 4 && y1024 <= targetHairlineY + 9 && absDx < 235) {
          const [upR, upG, upB, upA] = sampleBilinear(x, y - (9 / cropSh) * h);
          if (upA > 210 && upR - upB < 28 && upR < 165) {
            const fringeT =
              y1024 <= targetHairlineY + 2
                ? 0.65
                : Math.max(0, 1 - (y1024 - (targetHairlineY + 2)) / 7) * 0.55;
            out[p] = Math.round(out[p] * (1 - fringeT) + upR * fringeT);
            out[p + 1] = Math.round(out[p + 1] * (1 - fringeT) + upG * fringeT);
            out[p + 2] = Math.round(out[p + 2] * (1 - fringeT) + upB * fringeT);
          }
        }
      }
    }
  }

  // Pass 2: Slightly darker warm dark-brown hair tone ("волосы папы чуть-чуть темнее, слегка") + smooth natural temple fullness
  for (let y = 1; y < h - 1; y++) {
    const y1024 = cropSy + (y / h) * cropSh;
    if (y1024 > 395) break;
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) << 2;
      if (out[p + 3] < 20) continue;

      const x1024 = cropSx + (x / w) * cropSw;
      const absDx = Math.abs(x1024 - 512);
      const r = out[p];
      const g = out[p + 1];
      const b = out[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const warmth = r - b;

      // Protect eyebrows (y ~ 342..405, absDx < 188) & eyes/ears cleanly
      const inBrowZone = y1024 >= 342 && absDx < 188;
      if (inBrowZone) continue;

      // Moderate, smooth temple fullness above ears (no spiky speckles)
      let templeDensityW = 0;
      if (absDx >= 194 && absDx <= 262 && y1024 >= 185 && y1024 <= 385) {
        const horizW = Math.min(1, (absDx - 194) / 28);
        const vertW =
          y1024 < 328
            ? 1
            : Math.max(0, 1 - (y1024 - 328) / 57);
        if (warmth < 46 && y1024 < 374) {
          templeDensityW = horizW * vertW;
        }
      }

      // Main hair fiber mask (covers crown & upper temples cleanly without touching warm forehead skin)
      let hairToneW = 0;
      if (warmth < 34 && luma < 194 && y1024 < 356) {
        const vertFade = y1024 < 328 ? 1 : Math.max(0, 1 - (y1024 - 328) / 28);
        hairToneW = Math.min(1, (34 - warmth) / 14) * Math.min(1, (194 - luma) / 42) * vertFade;
      }

      const activeHairW = Math.max(hairToneW, templeDensityW * 0.78);
      if (activeHairW > 0.01) {
        const gentleWave = Math.sin(x1024 * 0.25 + y1024 * 0.4) * 2.0;

        // Slightly darker warm espresso-brown (clean step darker than pale taupe, preserving soft 3D sheen)
        let dr = r * 0.64 + 4;
        let dg = g * 0.60 + 3;
        let db = b * 0.55 + 2;

        if (templeDensityW > 0.05 && warmth > 17) {
          const templeTargetR = 62 + gentleWave;
          const templeTargetG = 48 + gentleWave * 0.84;
          const templeTargetB = 40 + gentleWave * 0.74;
          const tw = Math.min(0.52, templeDensityW * 0.50);
          dr = dr * (1 - tw) + templeTargetR * tw;
          dg = dg * (1 - tw) + templeTargetG * tw;
          db = db * (1 - tw) + templeTargetB * tw;
        }

        out[p] = Math.max(0, Math.min(255, Math.round(r * (1 - activeHairW) + dr * activeHairW)));
        out[p + 1] = Math.max(0, Math.min(255, Math.round(g * (1 - activeHairW) + dg * activeHairW)));
        out[p + 2] = Math.max(0, Math.min(255, Math.round(b * (1 - activeHairW) + db * activeHairW)));
      }
    }
  }

  // Gentle vertical/horizontal plushness pass over all dark hair pixels (y1024 < 332) while keeping crisp strands
  const preSoft = new Uint8ClampedArray(out);
  const softMaxY = Math.ceil(((332 - cropSy) / cropSh) * h);
  for (let y = 2; y < softMaxY; y++) {
    for (let x = 2; x < w - 2; x++) {
      const p = (y * w + x) << 2;
      if (preSoft[p + 3] < 210) continue;
      const r = preSoft[p];
      const g = preSoft[p + 1];
      const b = preSoft[p + 2];
      if (r - b > 30 || r > 172) continue;

      const pL = (y * w + (x - 1)) << 2;
      const pR = (y * w + (x + 1)) << 2;
      const pU = ((y - 1) * w + x) << 2;
      const pD = ((y + 1) * w + x) << 2;
      if (
        preSoft[pL + 3] < 190 ||
        preSoft[pR + 3] < 190 ||
        preSoft[pU + 3] < 190 ||
        preSoft[pD + 3] < 190
      ) {
        continue;
      }

      const avgR = (preSoft[pL] + preSoft[pR] + preSoft[pU] + preSoft[pD]) * 0.25;
      const avgG = (preSoft[pL + 1] + preSoft[pR + 1] + preSoft[pU + 1] + preSoft[pD + 1]) * 0.25;
      const avgB = (preSoft[pL + 2] + preSoft[pR + 2] + preSoft[pU + 2] + preSoft[pD + 2]) * 0.25;

      const softnessW = 0.20;
      out[p] = Math.round(r * (1 - softnessW) + avgR * softnessW);
      out[p + 1] = Math.round(g * (1 - softnessW) + avgG * softnessW);
      out[p + 2] = Math.round(b * (1 - softnessW) + avgB * softnessW);
    }
  }

  return out;
}

/**
 * Gently smooths Mom's long brunette hair strands, flattens harsh horizontal clay grooves along her crown,
 * heals the jagged center hair-part V-cleft ("пробор"), removes the thin detached left-forehead strand,
 * and harmonizes hair tone into natural cool-dark espresso brunette matching her real photo.
 */
function softenMamaHairStrands(
  pixels: Uint8ClampedArray,
  w: number,
  h: number
): Uint8ClampedArray {
  const work = new Uint8ClampedArray(pixels);
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = 35;
  const cropSh = 1100;

  // Pass 1: Remove thin detached left-temple forehead strand & smoothly heal deep center part cleft ("пробор")
  for (let y = 2; y < h - 2; y++) {
    const y1024 = cropSy + (y / h) * cropSh;
    if (y1024 > 312) break;
    for (let x = 2; x < w - 2; x++) {
      const p = (y * w + x) << 2;
      if (pixels[p + 3] < 210) continue;
      const x1024 = cropSx + (x / w) * cropSw;

      // A. Blend ONLY the thin detached left forehead wire-strand (never biting into the solid temple hair edge)
      if (y1024 >= 248 && y1024 <= 300 && x1024 >= 346 && x1024 <= 378) {
        const ribbonCx = 368 - (y1024 - 252) * 0.34;
        const ribbonDist = Math.abs(x1024 - ribbonCx);
        if (ribbonDist < 10.5) {
          const r = pixels[p];
          const g = pixels[p + 1];
          const b = pixels[p + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const skinProbeRightX = Math.min(w - 2, Math.round(x + (15 / cropSw) * w));
          const skinProbeLeftX = Math.max(1, Math.round(x - (5 / cropSw) * w));
          const spR = (y * w + skinProbeRightX) << 2;
          const spL = (y * w + skinProbeLeftX) << 2;
          const isSkinRight = pixels[spR] > 162 && pixels[spR] - pixels[spR + 2] > 18;
          const hasSkinGapLeft = pixels[spL] > 152 && pixels[spL] - pixels[spL + 2] > 15;
          if (luma < 142 && isSkinRight && (hasSkinGapLeft || x1024 >= 354)) {
            const yFade = y1024 <= 284 ? 1 : Math.max(0, 1 - (y1024 - 284) / 16);
            const blendW = Math.max(0, Math.min(1, (1 - ribbonDist / 10.5) * 1.3 * yFade));
            if (blendW > 0.02) {
              const sUp = (Math.max(1, y - 2) * w + skinProbeRightX) << 2;
              const sDn = (Math.min(h - 2, y + 2) * w + skinProbeRightX) << 2;
              const skR = (pixels[spR] * 2 + pixels[sUp] + pixels[sDn]) * 0.25;
              const skG = (pixels[spR + 1] * 2 + pixels[sUp + 1] + pixels[sDn + 1]) * 0.25;
              const skB = (pixels[spR + 2] * 2 + pixels[sUp + 2] + pixels[sDn + 2]) * 0.25;
              work[p] = Math.round(r * (1 - blendW) + skR * blendW);
              work[p + 1] = Math.round(g * (1 - blendW) + skG * blendW);
              work[p + 2] = Math.round(b * (1 - blendW) + skB * blendW);
              continue;
            }
          }
        }
      }

      // B. Heal asymmetrical deep black vertical canyon along center part ("пробор") strictly inside dark hair
      if (y1024 >= 106 && y1024 <= 212 && x1024 >= 496 && x1024 <= 544) {
        const r = pixels[p];
        const g = pixels[p + 1];
        const b = pixels[p + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const partDist = Math.abs(x1024 - 520);
        if (partDist < 17 && luma < 66 && r < 120) {
          const off = Math.max(4, Math.round((10 / cropSw) * w));
          const pLeft = (y * w + Math.max(1, x - off)) << 2;
          const pRight = (y * w + Math.min(w - 2, x + off)) << 2;
          const pUp = (Math.max(1, y - Math.round((6 / cropSh) * h)) * w + x) << 2;
          const allDarkHair =
            pixels[pLeft] < 130 &&
            pixels[pRight] < 130 &&
            pixels[pUp] < 130 &&
            pixels[pLeft + 3] > 210 &&
            pixels[pRight + 3] > 210;
          if (allDarkHair) {
            const avgR = (pixels[pLeft] + pixels[pRight] + pixels[pUp]) / 3;
            const avgG = (pixels[pLeft + 1] + pixels[pRight + 1] + pixels[pUp + 1]) / 3;
            const avgB = (pixels[pLeft + 2] + pixels[pRight + 2] + pixels[pUp + 2]) / 3;
            const centerW = 1 - partDist / 17;
            const yFade = y1024 <= 192 ? 1 : Math.max(0, 1 - (y1024 - 192) / 20);
            const fillW = Math.min(0.84, 0.72 * (0.4 + 0.6 * centerW) * yFade);
            work[p] = Math.round(r * (1 - fillW) + Math.max(46, avgR) * fillW);
            work[p + 1] = Math.round(g * (1 - fillW) + Math.max(38, avgG) * fillW);
            work[p + 2] = Math.round(b * (1 - fillW) + Math.max(35, avgB) * fillW);
          }
        }
      }
    }
  }

  const out = new Uint8ClampedArray(work);
  const maxHairY = Math.min(h - 2, Math.ceil(((855 - cropSy) / cropSh) * h));
  const stepWideX = Math.max(2, Math.round((4.5 / cropSw) * w));

  // Pass 2: Smooth puffy horizontal crown clay grooves & enrich natural cool-dark brunette strand flow
  for (let y = 2; y < maxHairY; y++) {
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = 2; x < w - 2; x++) {
      const p = (y * w + x) << 2;
      if (work[p + 3] < 220) continue;

      const x1024 = cropSx + (x / w) * cropSw;
      const absDx = Math.abs(x1024 - 512);
      const isCrownGrooveZone = y1024 < 236 && absDx < 192;
      const isHairRegion = y1024 < 212 || absDx > 174;
      if (!isHairRegion && !isCrownGrooveZone) continue;

      const r = work[p];
      const g = work[p + 1];
      const b = work[p + 2];
      if (r > 136 || b > r + 4 || r - b > 34) continue;

      const pU = ((y - 1) * w + x) << 2;
      const pD = ((y + 1) * w + x) << 2;
      const pL = (y * w + (x - 1)) << 2;
      const pR = (y * w + (x + 1)) << 2;
      if (
        work[pU + 3] < 200 ||
        work[pD + 3] < 200 ||
        work[pL + 3] < 200 ||
        work[pR + 3] < 200
      ) {
        continue;
      }

      const crownSmoothFade =
        isCrownGrooveZone && y1024 < 220
          ? y1024 <= 192
            ? 1
            : Math.max(0, 1 - (y1024 - 192) / 28)
          : 0;

      let silkR = r;
      let silkG = g;
      let silkB = b;
      let k = 0;

      if (crownSmoothFade > 0.02) {
        const pU2 = (Math.max(1, y - stepWideX) * w + x) << 2;
        const pD2 = (Math.min(h - 2, y + stepWideX) * w + x) << 2;
        const pL2 = (y * w + Math.max(1, x - stepWideX)) << 2;
        const pR2 = (y * w + Math.min(w - 2, x + stepWideX)) << 2;
        const isHairTap = (idx: number) =>
          work[idx + 3] > 205 && work[idx] < 130 && work[idx] - work[idx + 2] < 32;
        const uIdx = isHairTap(pU2) ? pU2 : isHairTap(pU) ? pU : p;
        const dIdx = isHairTap(pD2) ? pD2 : isHairTap(pD) ? pD : p;
        const lIdx = isHairTap(pL2) ? pL2 : isHairTap(pL) ? pL : p;
        const rIdx = isHairTap(pR2) ? pR2 : isHairTap(pR) ? pR : p;
        silkR = (work[uIdx] + work[dIdx]) * 0.27 + (work[lIdx] + work[rIdx]) * 0.23;
        silkG = (work[uIdx + 1] + work[dIdx + 1]) * 0.27 + (work[lIdx + 1] + work[rIdx + 1]) * 0.23;
        silkB = (work[uIdx + 2] + work[dIdx + 2]) * 0.27 + (work[lIdx + 2] + work[rIdx + 2]) * 0.23;
        k = (Math.abs(x1024 - 518) < 28 ? 0.68 : 0.56) * crownSmoothFade;
      } else if (isHairRegion && work[pU] < 140 && work[pD] < 140) {
        silkR = work[pU] * 0.34 + work[pD] * 0.34 + work[pL] * 0.16 + work[pR] * 0.16;
        silkG = work[pU + 1] * 0.34 + work[pD + 1] * 0.34 + work[pL + 1] * 0.16 + work[pR + 1] * 0.16;
        silkB = work[pU + 2] * 0.34 + work[pD + 2] * 0.34 + work[pL + 2] * 0.16 + work[pR + 2] * 0.16;
        k = 0.34;
      }

      let nr = r * (1 - k) + silkR * k;
      let ng = g * (1 - k) + silkG * k;
      let nb = b * (1 - k) + silkB * k;

      // Subtle natural dark cool-espresso brunette balance matching Mom's real dark hair
      if (y1024 < 330 || absDx > 176) {
        nr = nr * 0.84 + 3;
        ng = ng * 0.85 + 3;
        nb = nb * 0.88 + 4;
      }

      out[p] = Math.max(0, Math.min(255, Math.round(nr)));
      out[p + 1] = Math.max(0, Math.min(255, Math.round(ng)));
      out[p + 2] = Math.max(0, Math.min(255, Math.round(nb)));
    }
  }
  return out;
}

/**
 * Locks 100% of hair, crown, hairline, temples, outer head contour, ears, neck, and shoulders
 * of the smiling frame strictly to `calmPixels`, blending ONLY the inner facial expression
 * (eyes, lower lids, cheeks, nose, mouth, chin) via `computeSmileExpressionBlendWeight`.
 * Result: zero hair volume jump or outline shift during calm -> smile transitions.
 */
function lockOuterSilhouetteAndHairToCalm(
  calmPixels: Uint8ClampedArray,
  smilePixels: Uint8ClampedArray,
  w: number,
  h: number,
  isPapa: boolean
): Uint8ClampedArray {
  const locked = new Uint8ClampedArray(calmPixels);
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = isPapa ? 25 : 35;
  const cropSh = 1100;

  for (let y = 0; y < h; y++) {
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) << 2;
      if (calmPixels[p + 3] < 16) continue;

      const x1024 = cropSx + (x / w) * cropSw;
      let wExpr = computeSmileExpressionBlendWeight(x1024, y1024, isPapa);
      if (wExpr <= 0.001) continue;

      // Guard Mom's temple hair & her left-chin beauty mark ("родинку не меняй") from shifting
      if (!isPapa) {
        if (y1024 < 425 && Math.abs(x1024 - 512) > 118 && calmPixels[p] < 135) {
          wExpr = 0;
        } else if (Math.hypot(x1024 - 445.5, y1024 - 711.8) < 15.0) {
          wExpr = 0;
        }
      }

      if (wExpr <= 0.001) continue;
      locked[p] = Math.round(calmPixels[p] * (1 - wExpr) + smilePixels[p] * wExpr);
      locked[p + 1] = Math.round(calmPixels[p + 1] * (1 - wExpr) + smilePixels[p + 1] * wExpr);
      locked[p + 2] = Math.round(calmPixels[p + 2] * (1 - wExpr) + smilePixels[p + 2] * wExpr);
      locked[p + 3] = calmPixels[p + 3];
    }
  }
  return locked;
}

/**
 * Bakes 5 crisp intermediate facial expression frames (m = 0.0, 0.25, 0.5, 0.75, 1.0)
 * using bidirectional optical smile warping inside the facial expression zone while keeping
 * hair, crown, temples, and outer contour 100% locked to the calm portrait volume.
 */
let isParentsTextureBakePaused = false;
let pauseWaiters: Array<() => void> = [];

export function setParentsTextureBakePaused(paused: boolean): void {
  isParentsTextureBakePaused = paused;
  if (!paused && pauseWaiters.length > 0) {
    const waiters = pauseWaiters;
    pauseWaiters = [];
    waiters.forEach((fn) => fn());
  }
}

const yieldToMainThread = (): Promise<void> =>
  new Promise((resolve) => window.setTimeout(resolve, 0));

async function yieldSliceIfNeeded(sliceRef: { last: number }): Promise<void> {
  if (isParentsTextureBakePaused) {
    await new Promise<void>((resolve) => pauseWaiters.push(resolve));
    sliceRef.last = performance.now();
    return;
  }
  if (performance.now() - sliceRef.last >= 7) {
    await yieldToMainThread();
    if (isParentsTextureBakePaused) {
      await new Promise<void>((resolve) => pauseWaiters.push(resolve));
    }
    sliceRef.last = performance.now();
  }
}

async function bakeProgressiveSmileMorphFrames(
  calmPixels: Uint8ClampedArray,
  smilePixels: Uint8ClampedArray,
  w: number,
  h: number,
  isPapa: boolean,
  sliceRef: { last: number }
): Promise<HTMLCanvasElement[]> {
  const steps = [0, 0.25, 0.5, 0.75, 1.0];
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = isPapa ? 25 : 35;
  const cropSh = 1100;

  const sampleRgba = (
    buf: Uint8ClampedArray,
    sx: number,
    sy: number
  ): [number, number, number, number] => {
    const cx = Math.max(0, Math.min(w - 1.001, sx));
    const cy = Math.max(0, Math.min(h - 1.001, sy));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(w - 1, x0 + 1);
    const y1 = Math.min(h - 1, y0 + 1);
    const fx = cx - x0;
    const fy = cy - y0;
    const invFx = 1 - fx;
    const invFy = 1 - fy;
    const p00 = (y0 * w + x0) << 2;
    const p10 = (y0 * w + x1) << 2;
    const p01 = (y1 * w + x0) << 2;
    const p11 = (y1 * w + x1) << 2;
    const w00 = invFx * invFy;
    const w10 = fx * invFy;
    const w01 = invFx * fy;
    const w11 = fx * fy;
    return [
      buf[p00] * w00 + buf[p10] * w10 + buf[p01] * w01 + buf[p11] * w11,
      buf[p00 + 1] * w00 + buf[p10 + 1] * w10 + buf[p01 + 1] * w01 + buf[p11 + 1] * w11,
      buf[p00 + 2] * w00 + buf[p10 + 2] * w10 + buf[p01 + 2] * w01 + buf[p11 + 2] * w11,
      buf[p00 + 3] * w00 + buf[p10 + 3] * w10 + buf[p01 + 3] * w01 + buf[p11 + 3] * w11,
    ];
  };

  const yMin = Math.max(1, Math.floor(((340 - cropSy) / cropSh) * h));
  const yMax = Math.min(h - 2, Math.ceil(((760 - cropSy) / cropSh) * h));
  const xMin = Math.max(1, Math.floor(((330 - cropSx) / cropSw) * w));
  const xMax = Math.min(w - 2, Math.ceil(((694 - cropSx) / cropSw) * w));

  const outCanvases: HTMLCanvasElement[] = [];
  for (let i = 0; i < steps.length; i++) {
    const m = steps[i];
    if (m <= 0.001) {
      outCanvases.push(createHighResCanvasFromPixels(calmPixels, w, h));
      continue;
    }
    if (m >= 0.999) {
      outCanvases.push(createHighResCanvasFromPixels(smilePixels, w, h));
      continue;
    }

    const frame = new Uint8ClampedArray(calmPixels);
    for (let y = yMin; y <= yMax; y++) {
      if ((y & 31) === 0) await yieldSliceIfNeeded(sliceRef);
      const y1024 = cropSy + (y / h) * cropSh;
      for (let x = xMin; x <= xMax; x++) {
        const p = (y * w + x) << 2;
        if (calmPixels[p + 3] < 200) continue;

        const x1024 = cropSx + (x / w) * cropSw;
        let exprW = computeSmileExpressionBlendWeight(x1024, y1024, isPapa);
        if (!isPapa) {
          if (y1024 < 425 && Math.abs(x1024 - 512) > 118 && calmPixels[p] < 135) {
            exprW = 0;
          } else if (Math.hypot(x1024 - 445.5, y1024 - 711.8) < 15.0) {
            exprW = 0;
          }
        }
        if (exprW <= 0.001) continue;

        const warpForward = computeSmileOpticalWarpOffset(x1024, y1024, m, isPapa);
        const warpBack = computeSmileOpticalWarpOffset(x1024, y1024, -(1 - m), isPapa);

        const [cr, cg, cb] = sampleRgba(
          calmPixels,
          x + (warpForward.dx / cropSw) * w,
          y + (warpForward.dy / cropSh) * h
        );
        const [sr, sg, sb] = sampleRgba(
          smilePixels,
          x + (warpBack.dx / cropSw) * w,
          y + (warpBack.dy / cropSh) * h
        );

        const morphedR = cr * (1 - m) + sr * m;
        const morphedG = cg * (1 - m) + sg * m;
        const morphedB = cb * (1 - m) + sb * m;

        frame[p] = Math.round(calmPixels[p] * (1 - exprW) + morphedR * exprW);
        frame[p + 1] = Math.round(calmPixels[p + 1] * (1 - exprW) + morphedG * exprW);
        frame[p + 2] = Math.round(calmPixels[p + 2] * (1 - exprW) + morphedB * exprW);
        frame[p + 3] = calmPixels[p + 3];
      }
    }
    outCanvases.push(createHighResCanvasFromPixels(frame, w, h));
    await yieldSliceIfNeeded(sliceRef);
  }
  return outCanvases;
}

/**
 * Pre-bakes a natural 3D closed-eyelid patch ONCE at load time at full 520x596 resolution
 * using true 4-tap sub-pixel bilinear interpolation so blinking runs at 60fps on the GPU
 * with zero per-frame pixel loops and crystal-clear Retina sharpness.
 */
function createBilinear3DEyelidBlinkCanvas(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  isPapa: boolean
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const imgData = ctx.createImageData(w, h);
  const dst = imgData.data;

  // Exact measured eye coordinates mapped from 1024-space to normCrop (sx=32, sw=960; sy=25/35, sh=1100)
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = isPapa ? 25 : 35;
  const cropSh = 1100;
  const eyeY = (((isPapa ? 430 : 420.5) - cropSy) / cropSh) * h;
  const eyeXL = (((isPapa ? 415 : 402.5) - cropSx) / cropSw) * w;
  const eyeXR = (((isPapa ? 609 : 615.0) - cropSx) / cropSw) * w;
  const eyeRx = ((isPapa ? 67.2 : 60.0) / cropSw) * w;
  const eyeRy = ((isPapa ? 43.0 : 28.0) / cropSh) * h;
  const maxPullY = ((isPapa ? 28.4 : 20.5) / cropSh) * h;

  const yMin = Math.max(1, Math.floor(eyeY - eyeRy * 1.15));
  const yMax = Math.min(h - 2, Math.ceil(eyeY + eyeRy * 1.15));

  for (let y = yMin; y <= yMax; y++) {
    const dy = (y - eyeY) / eyeRy;
    const dySq = dy * dy;
    if (dySq >= 1) continue;

    for (let x = 1; x < w - 1; x++) {
      const dxL = (x - eyeXL) / eyeRx;
      const dxR = (x - eyeXR) / eyeRx;
      const dxSq = Math.min(dxL * dxL, dxR * dxR);
      const norm = dxSq + dySq;
      if (norm >= 1) continue;

      const idx = y * w + x;
      const p = idx << 2;
      if (pixels[p + 3] < 250) continue;

      const falloff = 1 - norm;
      const smoothMask = falloff * falloff * (3 - 2 * falloff);

      // Pull upper eyelid skin smoothly downward across the eye opening using 4-tap bilinear sampling
      const sy = Math.max(1, Math.min(h - 2, y - maxPullY * falloff));
      const y0 = Math.floor(sy);
      const y1 = y0 + 1;
      const fy = sy - y0;
      const invFy = 1 - fy;

      const p0 = (y0 * w + x) << 2;
      const p1 = (y1 * w + x) << 2;

      let r = pixels[p0] * invFy + pixels[p1] * fy;
      let g = pixels[p0 + 1] * invFy + pixels[p1 + 1] * fy;
      let b = pixels[p0 + 2] * invFy + pixels[p1 + 2] * fy;

      // Natural feathered upper-eyelash crease fold along the lowered lid curve (eliminates blank eyelid feel)
      const localDx = Math.min(Math.abs(dxL), Math.abs(dxR));
      const archDy = 0.22 - (1 - Math.min(1, localDx * localDx)) * 0.10;
      const distFromLashLine = Math.abs(dy - archDy);
      if (distFromLashLine < 0.11 && localDx < 0.86) {
        const lashFade = (1 - distFromLashLine / 0.11) * (1 - localDx / 0.86);
        const lashStrength = lashFade * lashFade * (isPapa ? 0.38 : 0.48);
        r = r * (1 - lashStrength) + 64 * lashStrength;
        g = g * (1 - lashStrength) + 46 * lashStrength;
        b = b * (1 - lashStrength) + 42 * lashStrength;
      }

      dst[p] = Math.round(r);
      dst[p + 1] = Math.round(g);
      dst[p + 2] = Math.round(b);
      dst[p + 3] = Math.round(255 * Math.min(1, smoothMask * 1.15));
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

/**
 * Pre-bakes a feathered raised-eyebrow patch once at load time using `computeEyebrowVerticalOffset`
 * so live 60fps eyebrow expressiveness renders cleanly with zero dark double-edge ghosts.
 */
function createBilinear3DBrowLiftCanvas(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  isPapa: boolean
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const imgData = ctx.createImageData(w, h);
  const dst = imgData.data;

  const browCenterNy = isPapa ? 0.306 : 0.294;
  const browHalfH = isPapa ? 0.029 : 0.028;
  const yMin = Math.max(2, Math.floor((browCenterNy - browHalfH) * h));
  const yMax = Math.min(h - 3, Math.ceil((browCenterNy + browHalfH) * h));

  for (let y = yMin; y <= yMax; y++) {
    const ny = y / h;
    // Vertically fade strictly to 0 before reaching the upper eyelid / eyelash crease
    const verticalNorm = Math.abs(ny - browCenterNy) / browHalfH;
    if (verticalNorm >= 1) continue;
    const verticalEnvelope = Math.pow(1 - verticalNorm * verticalNorm, 1.5);

    for (let x = 2; x < w - 2; x++) {
      const nx = x / w;
      const p = (y * w + x) << 2;
      if (pixels[p + 3] < 245) continue;

      // Use computeEyebrowVerticalOffset calibrated to actual brow Y in normalized canvas coordinates
      const calNy = (ny - browCenterNy) + (isPapa ? 0.438 : 0.345);
      const lift = computeEyebrowVerticalOffset(nx, calNy, 2.0, isPapa) * verticalEnvelope;
      if (lift <= 0.03) continue;

      const sy = Math.max(1, Math.min(h - 2, y + lift));
      const y0 = Math.floor(sy);
      const y1 = Math.min(h - 1, y0 + 1);
      const fy = sy - y0;
      const invFy = 1 - fy;

      const p0 = (y0 * w + x) << 2;
      const p1 = (y1 * w + x) << 2;
      const r = pixels[p0] * invFy + pixels[p1] * fy;
      const g = pixels[p0 + 1] * invFy + pixels[p1 + 1] * fy;
      const b = pixels[p0 + 2] * invFy + pixels[p1 + 2] * fy;

      const alpha = Math.min(255, Math.round(255 * Math.min(1, lift / 2.0)));
      dst[p] = Math.round(r);
      dst[p + 1] = Math.round(g);
      dst[p + 2] = Math.round(b);
      dst[p + 3] = alpha;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

/**
 * Extracts an isolated 3D-rendered snapping hand (pre-snap or post-snap) at 2x Ultra-HD resolution
 * from its pure white studio background using border-connected flood-fill alpha matting,
 * harmonized into the pastel nursery palette and sharpened with a 3D clarity pass.
 */
function extractIsolated3DHandCanvas(
  handImg: HTMLImageElement,
  isPapa: boolean
): HTMLCanvasElement {
  const HAND_W = 280;
  const HAND_H = 350;
  const canvas = document.createElement('canvas');
  canvas.width = HAND_W;
  canvas.height = HAND_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const scaleX = (handImg.naturalWidth || 1024) / 1024;
  const scaleY = (handImg.naturalHeight || 1024) / 1024;
  const crop = {
    sx: 215 * scaleX,
    sy: 45 * scaleY,
    sw: 594 * scaleX,
    sh: 930 * scaleY,
  };
  ctx.clearRect(0, 0, HAND_W, HAND_H);
  ctx.drawImage(handImg, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, HAND_W, HAND_H);

  const imgData = ctx.getImageData(0, 0, HAND_W, HAND_H);
  const data = imgData.data;
  const total = HAND_W * HAND_H;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isWhiteBg = (idx: number): boolean => {
    const p = idx * 4;
    if (data[p + 3] < 32) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= 224 && maxC - minC <= 24;
  };

  for (let x = 0; x < HAND_W; x++) {
    const topIdx = x;
    const botIdx = (HAND_H - 1) * HAND_W + x;
    if (isWhiteBg(topIdx) && !isBg[topIdx]) {
      isBg[topIdx] = 1;
      queue[tail++] = topIdx;
    }
    if (isWhiteBg(botIdx) && !isBg[botIdx]) {
      isBg[botIdx] = 1;
      queue[tail++] = botIdx;
    }
  }
  for (let y = 0; y < HAND_H; y++) {
    const leftIdx = y * HAND_W;
    const rightIdx = y * HAND_W + (HAND_W - 1);
    if (isWhiteBg(leftIdx) && !isBg[leftIdx]) {
      isBg[leftIdx] = 1;
      queue[tail++] = leftIdx;
    }
    if (isWhiteBg(rightIdx) && !isBg[rightIdx]) {
      isBg[rightIdx] = 1;
      queue[tail++] = rightIdx;
    }
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % HAND_W;
    const cy = (curr - cx) / HAND_W;

    if (cx > 0) {
      const n = curr - 1;
      if (!isBg[n] && isWhiteBg(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cx < HAND_W - 1) {
      const n = curr + 1;
      if (!isBg[n] && isWhiteBg(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cy > 0) {
      const n = curr - HAND_W;
      if (!isBg[n] && isWhiteBg(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
    if (cy < HAND_H - 1) {
      const n = curr + HAND_W;
      if (!isBg[n] && isWhiteBg(n)) {
        isBg[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // Remove interior enclosed bright neutral pockets (e.g. closed finger-thumb rings in mama_3d_pixar_snap)
  const visitedInterior = new Uint8Array(total);
  const pocketComp = new Int32Array(total);
  for (let i = 0; i < total; i++) {
    if (isBg[i] || visitedInterior[i] || !isWhiteBg(i)) continue;
    let cHead = 0;
    let cTail = 0;
    visitedInterior[i] = 1;
    pocketComp[cTail++] = i;
    while (cHead < cTail) {
      const curr = pocketComp[cHead++];
      const cx = curr % HAND_W;
      const cy = (curr - cx) / HAND_W;
      if (cx > 0) {
        const n = curr - 1;
        if (!isBg[n] && !visitedInterior[n] && isWhiteBg(n)) {
          visitedInterior[n] = 1;
          pocketComp[cTail++] = n;
        }
      }
      if (cx < HAND_W - 1) {
        const n = curr + 1;
        if (!isBg[n] && !visitedInterior[n] && isWhiteBg(n)) {
          visitedInterior[n] = 1;
          pocketComp[cTail++] = n;
        }
      }
      if (cy > 0) {
        const n = curr - HAND_W;
        if (!isBg[n] && !visitedInterior[n] && isWhiteBg(n)) {
          visitedInterior[n] = 1;
          pocketComp[cTail++] = n;
        }
      }
      if (cy < HAND_H - 1) {
        const n = curr + HAND_W;
        if (!isBg[n] && !visitedInterior[n] && isWhiteBg(n)) {
          visitedInterior[n] = 1;
          pocketComp[cTail++] = n;
        }
      }
    }
    if (cTail >= 24 && cTail <= 4200) {
      for (let k = 0; k < cTail; k++) {
        isBg[pocketComp[k]] = 1;
      }
    }
  }

  for (let y = 0; y < HAND_H; y++) {
    const ny = y / HAND_H;
    for (let x = 0; x < HAND_W; x++) {
      const idx = y * HAND_W + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);

      if (isBg[idx]) {
        data[p + 3] = 0;
        continue;
      }

      let bgNeighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= HAND_H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= HAND_W) continue;
          const nIdx = yy * HAND_W + xx;
          if (isBg[nIdx]) {
            bgNeighbors++;
          }
        }
      }

      let alpha = 255;
      if (bgNeighbors > 0) {
        alpha = Math.round(255 * Math.max(0.06, 1 - bgNeighbors * 0.20));
        if (minC > 188 && maxC - minC < 28) {
          const spill = (minC - 188) / 67;
          alpha = Math.round(alpha * Math.max(0, 1 - spill * 0.94));
        }
      }
      if (ny > 0.65) {
        const dyFade = (ny - 0.65) / 0.22;
        const sidePinch = Math.abs(x / HAND_W - 0.5) * 0.45;
        const fade = Math.max(0, 1 - (dyFade + sidePinch * dyFade));
        alpha = Math.round(alpha * fade * fade);
      }
      // Remove dark neutral wrist/sleeve cuff shadows near the bottom wrist boundary
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (ny > 0.60 && luma < 145 && r - b < 18) {
        const cuffFade = Math.max(0, 1 - (ny - 0.60) / 0.14);
        alpha = Math.round(alpha * cuffFade);
      }

      const [hr, hg, hb] = harmonizePixelToNurseryPalette(r, g, b, isPapa);
      data[p] = hr;
      data[p + 1] = hg;
      data[p + 2] = hb;
      data[p + 3] = alpha;
    }
  }

  apply3DStudioClaritySharpen(data, HAND_W, HAND_H, 0.28);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

interface SharedCharacterLayers {
  smileFrames: HTMLCanvasElement[];
  calmBlink: HTMLCanvasElement;
  smileBlink: HTMLCanvasElement;
  calmBrowsRaised: HTMLCanvasElement;
  smileBrowsRaised: HTMLCanvasElement;
  handPreSnap: HTMLCanvasElement;
  handPostSnap: HTMLCanvasElement;
}

interface HighResCharacterLayers extends SharedCharacterLayers {
  morphScratch: HTMLCanvasElement;
}

const PUPPET_CHAR_W = 520;
const PUPPET_CHAR_H = 600;
const sharedCharacterLayersCache: Partial<
  Record<'papa' | 'mama', Promise<SharedCharacterLayers>>
> = {};

function loadHtmlImageAsync(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function harmonizeSmileSkinToneToCalm(
  calmPixels: Uint8ClampedArray,
  smilePixels: Uint8ClampedArray,
  w: number,
  h: number,
  isPapa: boolean
): void {
  if (isPapa) return;
  const cropSx = 32;
  const cropSw = 960;
  const cropSy = 35;
  const cropSh = 1100;

  let calmR = 0;
  let calmG = 0;
  let calmB = 0;
  let smileR = 0;
  let smileG = 0;
  let smileB = 0;
  let count = 0;

  const yMin = Math.max(1, Math.floor(((450 - cropSy) / cropSh) * h));
  const yMax = Math.min(h - 2, Math.ceil(((545 - cropSy) / cropSh) * h));
  for (let y = yMin; y <= yMax; y += 2) {
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = 1; x < w - 1; x += 2) {
      const x1024 = cropSx + (x / w) * cropSw;
      const absDx = Math.abs(x1024 - 512);
      if (absDx < 52 || absDx > 128) continue;
      const p = (y * w + x) << 2;
      if (calmPixels[p + 3] < 220 || smilePixels[p + 3] < 220) continue;
      const wCalm = computeSmoothSkinMaskWeight(
        x1024,
        y1024,
        calmPixels[p],
        calmPixels[p + 1],
        calmPixels[p + 2],
        false
      );
      if (wCalm < 0.8) continue;
      calmR += calmPixels[p];
      calmG += calmPixels[p + 1];
      calmB += calmPixels[p + 2];
      smileR += smilePixels[p];
      smileG += smilePixels[p + 1];
      smileB += smilePixels[p + 2];
      count++;
    }
  }
  if (count < 30) return;

  const dr = (calmR - smileR) / count;
  const dg = (calmG - smileG) / count;
  const db = (calmB - smileB) / count;

  const yMinMask = Math.max(1, Math.floor(((398 - cropSy) / cropSh) * h));
  const yMaxMask = Math.min(h - 2, Math.ceil(((695 - cropSy) / cropSh) * h));
  for (let y = yMinMask; y <= yMaxMask; y++) {
    const y1024 = cropSy + (y / h) * cropSh;
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) << 2;
      if (smilePixels[p + 3] < 210) continue;
      const x1024 = cropSx + (x / w) * cropSw;
      const wExpr = computeSmileExpressionBlendWeight(x1024, y1024, false);
      if (wExpr <= 0.01) continue;
      const r = smilePixels[p];
      const g = smilePixels[p + 1];
      const b = smilePixels[p + 2];
      const warmth = r - b;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      // Only warm/tone skin pixels (preserve dark pupils, irises, catchlights, lashes)
      if (luma < 85 || warmth < 14) continue;
      const k = wExpr * 0.72;
      smilePixels[p] = Math.max(0, Math.min(255, Math.round(r + dr * k)));
      smilePixels[p + 1] = Math.max(0, Math.min(255, Math.round(g + dg * k)));
      smilePixels[p + 2] = Math.max(0, Math.min(255, Math.round(b + db * k)));
    }
  }
}

async function buildSharedParentCharacterLayers(
  parent: 'papa' | 'mama'
): Promise<SharedCharacterLayers> {
  const isPapa = parent === 'papa';
  const [calmImg, smileImg, preSnapImg, postSnapImg] = await Promise.all([
    loadHtmlImageAsync(isPapa ? PAPA_3D_PIXAR_CHAR_SRC : MAMA_3D_PIXAR_CHAR_SRC),
    loadHtmlImageAsync(isPapa ? PAPA_3D_PIXAR_SMILE_SRC : MAMA_3D_PIXAR_SMILE_SRC),
    loadHtmlImageAsync(isPapa ? PAPA_3D_PIXAR_SNAP_SRC : MAMA_3D_PIXAR_SNAP_SRC),
    loadHtmlImageAsync(isPapa ? PAPA_3D_PIXAR_SNAPPED_SRC : MAMA_3D_PIXAR_SNAPPED_SRC),
  ]);

  const off = document.createElement('canvas');
  off.width = PUPPET_CHAR_W;
  off.height = PUPPET_CHAR_H;
  const octx = off.getContext('2d', { willReadFrequently: true });
  if (!octx) {
    throw new Error('Could not allocate offscreen 2d context');
  }

  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';

  const drawWithExtendedTorso = (
    img: HTMLImageElement,
    srcCrop: { sx: number; sy: number; sw: number; sh: number },
    scaleX: number,
    scaleY: number
  ) => {
    octx.clearRect(0, 0, PUPPET_CHAR_W, PUPPET_CHAR_H);
    const validSrcH = Math.min(srcCrop.sh, 1022 - srcCrop.sy);
    const destSplitY = Math.round((PUPPET_CHAR_H * validSrcH) / srcCrop.sh);

    octx.drawImage(
      img,
      srcCrop.sx * scaleX,
      srcCrop.sy * scaleY,
      srcCrop.sw * scaleX,
      validSrcH * scaleY,
      0,
      0,
      PUPPET_CHAR_W,
      destSplitY
    );

    if (validSrcH < srcCrop.sh) {
      octx.drawImage(
        img,
        srcCrop.sx * scaleX,
        1012 * scaleY,
        srcCrop.sw * scaleX,
        10 * scaleY,
        0,
        destSplitY - 2,
        PUPPET_CHAR_W,
        PUPPET_CHAR_H - (destSplitY - 2)
      );
    }
  };

  // Exact sub-pixel eye/lip alignment between Mom's full-shoulder calm portrait (0.87x scale) and smile portrait (1.0x scale)
  const calmSrcCrop = isPapa
    ? { sx: 32, sy: 25, sw: 960, sh: 1100 }
    : { sx: 93, sy: 27, sw: 836, sh: 958 };
  const smileSrcCrop = isPapa
    ? { sx: 32, sy: 25, sw: 960, sh: 1100 }
    : { sx: 32, sy: 35, sw: 960, sh: 1100 };

  const sliceRef = { last: performance.now() };
  await yieldSliceIfNeeded(sliceRef);

  drawWithExtendedTorso(
    calmImg,
    calmSrcCrop,
    (calmImg.naturalWidth || 1024) / 1024,
    (calmImg.naturalHeight || 1024) / 1024
  );
  const rawCalmPixels = extract3DPixarCharacterAlphaMatte(
    octx.getImageData(0, 0, PUPPET_CHAR_W, PUPPET_CHAR_H),
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa
  );
  await yieldSliceIfNeeded(sliceRef);

  drawWithExtendedTorso(
    smileImg,
    smileSrcCrop,
    (smileImg.naturalWidth || 1024) / 1024,
    (smileImg.naturalHeight || 1024) / 1024
  );
  const rawSmilePixels = extract3DPixarCharacterAlphaMatte(
    octx.getImageData(0, 0, PUPPET_CHAR_W, PUPPET_CHAR_H),
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa
  );
  await yieldSliceIfNeeded(sliceRef);

  // Preserve Mom's exact user-provided Pixar portraits (zero face distortion/blur); keep Dad's full 3D sculpt pipeline
  const calmPixels = isPapa
    ? await sculptPapa3DFacialFeatures(
        await enhancePapa3DHairVolumeAndTone(
          await smoothCharacterSkinEvenly(rawCalmPixels, PUPPET_CHAR_W, PUPPET_CHAR_H, true, sliceRef),
          PUPPET_CHAR_W,
          PUPPET_CHAR_H,
          sliceRef
        ),
        null,
        PUPPET_CHAR_W,
        PUPPET_CHAR_H,
        0.04,
        sliceRef
      )
    : rawCalmPixels;
  await yieldSliceIfNeeded(sliceRef);

  const sculptedSmilePixels = isPapa
    ? await sculptPapa3DFacialFeatures(
        await enhancePapa3DHairVolumeAndTone(
          await smoothCharacterSkinEvenly(rawSmilePixels, PUPPET_CHAR_W, PUPPET_CHAR_H, true, sliceRef),
          PUPPET_CHAR_W,
          PUPPET_CHAR_H,
          sliceRef
        ),
        calmPixels,
        PUPPET_CHAR_W,
        PUPPET_CHAR_H,
        1.0,
        sliceRef
      )
    : rawSmilePixels;
  await yieldSliceIfNeeded(sliceRef);

  harmonizeSmileSkinToneToCalm(calmPixels, sculptedSmilePixels, PUPPET_CHAR_W, PUPPET_CHAR_H, isPapa);

  const smilePixels = lockOuterSilhouetteAndHairToCalm(
    calmPixels,
    sculptedSmilePixels,
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa
  );
  await yieldSliceIfNeeded(sliceRef);

  const smileFrames = await bakeProgressiveSmileMorphFrames(
    calmPixels,
    smilePixels,
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa,
    sliceRef
  );

  const calmBlink = createBilinear3DEyelidBlinkCanvas(
    calmPixels,
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa
  );
  await yieldSliceIfNeeded(sliceRef);

  const smileBlink = createBilinear3DEyelidBlinkCanvas(
    smilePixels,
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa
  );
  await yieldSliceIfNeeded(sliceRef);

  const calmBrowsRaised = createBilinear3DBrowLiftCanvas(
    calmPixels,
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa
  );
  await yieldSliceIfNeeded(sliceRef);

  const smileBrowsRaised = createBilinear3DBrowLiftCanvas(
    smilePixels,
    PUPPET_CHAR_W,
    PUPPET_CHAR_H,
    isPapa
  );
  await yieldSliceIfNeeded(sliceRef);

  const handPreSnap = extractIsolated3DHandCanvas(preSnapImg, isPapa);
  await yieldSliceIfNeeded(sliceRef);

  const handPostSnap = extractIsolated3DHandCanvas(postSnapImg, isPapa);

  return {
    smileFrames,
    calmBlink,
    smileBlink,
    calmBrowsRaised,
    smileBrowsRaised,
    handPreSnap,
    handPostSnap,
  };
}

function getOrBakeParentCharacterLayers(
  parent: 'papa' | 'mama'
): Promise<SharedCharacterLayers> {
  const existing = sharedCharacterLayersCache[parent];
  if (existing) return existing;
  const promise = buildSharedParentCharacterLayers(parent);
  sharedCharacterLayersCache[parent] = promise;
  return promise;
}

/**
 * Starts cooperative async background preparation of Dad's & Mom's smoothed 3D layers
 * during the roulette wheel spin so the 7-second countdown renders smoothly at 60fps from frame 1.
 */
export function preloadParentsPuppetTextures(): void {
  if (typeof window === 'undefined') return;
  void getOrBakeParentCharacterLayers('papa')
    .catch(() => undefined)
    .then(() => getOrBakeParentCharacterLayers('mama').catch(() => undefined));
}

/**
 * Ultra-HD 2x Retina 60fps 3D Character Animation Engine ("3D мультипликационные человечки папы и мамы"):
 * - Renders at 580x640 Retina resolution (2x supersampled from 290x320 logical space)
 *   using pre-baked, async-cached 520x600 even-skinned textures and clean unified GPU compositing
 *   so there are zero facial strip tears, zero edge shimmering, and zero countdown hangs.
 */
export const ParentCharacterPuppetCanvas: React.FC<ParentCharacterPuppetProps> = ({
  parent,
  stage,
  smileAmount,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layersRef = useRef<HighResCharacterLayers | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const stageRef = useRef<ParentsOneSecActionStage>(stage);
  stageRef.current = stage;
  const smileRef = useRef<number>(smileAmount);
  smileRef.current = smileAmount;
  const wakeLoopRef = useRef<(() => void) | null>(null);

  const CHAR_W = PUPPET_CHAR_W;
  const CHAR_H = PUPPET_CHAR_H;

  // Logical coordinate system (290x320) rendered at 2x Retina resolution (580x640)
  const LOGICAL_W = 290;
  const LOGICAL_H = 320;
  const RENDER_SCALE = 2;
  const CANVAS_W = LOGICAL_W * RENDER_SCALE;
  const CANVAS_H = LOGICAL_H * RENDER_SCALE;

  // 1. Acquire pre-baked or cooperatively yielded 3D character layers
  useEffect(() => {
    let cancelled = false;
    void getOrBakeParentCharacterLayers(parent)
      .then((shared) => {
        if (cancelled) return;
        const morphScratch = document.createElement('canvas');
        morphScratch.width = CHAR_W;
        morphScratch.height = CHAR_H;
        layersRef.current = {
          ...shared,
          morphScratch,
        };
        setIsLoaded(true);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [parent]);

  // 2. 60fps Ultra-HD GPU Layered 3D Head & Hand Rig
  useEffect(() => {
    if (!isLoaded) return;
    let rafId: number | null = null;
    const mountTime = performance.now();
    const isPapa = parent === 'papa';

    interface SnapBurstParticle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      rot: number;
      vRot: number;
      color: string;
      kind: 'star' | 'heart' | 'orb';
    }

    let snapParticles: SnapBurstParticle[] = [];

    const spawnSnapParticles = () => {
      const palette = isPapa
        ? ['#7CC6F2', '#F6CC76', '#BAE3FF', '#F497B6', '#FFF6D6']
        : ['#F497B6', '#F6CC76', '#FFD6E7', '#7CC6F2', '#FFF6D6'];
      const kinds: Array<SnapBurstParticle['kind']> = ['star', 'heart', 'orb', 'star', 'heart'];
      const next: SnapBurstParticle[] = [];
      for (let i = 0; i < 18; i++) {
        const angle = -Math.PI * 1.18 + (i / 17) * Math.PI * 1.12 + (Math.random() - 0.5) * 0.14;
        const speed = 1.7 + (i % 4) * 0.68 + Math.random() * 0.85;
        next.push({
          x: Math.cos(angle) * 5,
          y: Math.sin(angle) * 5,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.7,
          size: 5.4 + (i % 3) * 1.9,
          alpha: 1,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.13,
          color: palette[i % palette.length],
          kind: kinds[i % kinds.length],
        });
      }
      snapParticles = next;
    };

    let curPeekProgress = 0;
    let peekVelocity = 0;
    let curSmileMorph = 0;
    let curHandVisibility = 0;
    let handVelocity = 0;
    let curSnapBurst = 0;
    let curHeadTiltDeg = 0;
    let headTiltVelocity = 0;
    let curHeadYaw = isPapa ? 0.25 : -0.25;
    let headYawVelocity = 0;
    let curHeadPitch = 0.2;
    let headPitchVelocity = 0;
    let curBrowLift = 0;
    let curBodyBounceY = 0;
    let bounceVelocity = 0;
    let curBreathScaleX = 1;
    let curBreathScaleY = 1;

    // Dirty-tracking for 520x600 morphScratch buffer so we only re-composite when expression, brow, or blink changes
    let lastMorphIdx0 = -1;
    let lastMorphFracQuant = -1;
    let lastBlinkQuant = -1;
    let lastBrowQuant = -1;
    let lastSmileHalf = false;

    let lastStage: ParentsOneSecActionStage = 'hidden';
    let stageEnteredAt = mountTime;
    let snapTriggeredAt = 0;
    let smileStartedAt = 0;
    let prevFrameAt = mountTime;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      const layers = layersRef.current;
      if (!canvas || !layers) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dtSec = Math.min(0.033, Math.max(0.004, (now - prevFrameAt) / 1000));
      prevFrameAt = now;
      const dt60 = dtSec * 60;

      const tSec = (now - mountTime) / 1000;
      const curStage = stageRef.current;
      const targetSmile = smileRef.current;

      if (curStage !== lastStage) {
        lastStage = curStage;
        stageEnteredAt = now;
        if (curStage === 'snapped') {
          snapTriggeredAt = now;
          spawnSnapParticles();
        } else if (curStage === 'smiling' && smileStartedAt === 0) {
          smileStartedAt = now;
        } else if (curStage === 'hidden') {
          snapTriggeredAt = 0;
          smileStartedAt = 0;
          curSmileMorph = 0;
          curPeekProgress = 0;
          peekVelocity = 0;
          snapParticles = [];
        }
      }

      const stageElapsedSec = (now - stageEnteredAt) / 1000;

      // Organic asymmetric human eye blinks (~260ms natural lid sweep, offset between Dad & Mom)
      let blinkAmount = 0;
      if (curStage === 'peeking' && stageElapsedSec >= 0.46 && stageElapsedSec <= 0.74) {
        blinkAmount = computeHumanBlinkEnvelope((stageElapsedSec - 0.46) / 0.28) * 0.96;
      }
      if (smileStartedAt > 0) {
        const sinceSmile = now - smileStartedAt;
        const offsetMs = isPapa ? 680 : 830;
        if (sinceSmile >= offsetMs && sinceSmile <= offsetMs + 270) {
          blinkAmount = Math.max(
            blinkAmount,
            computeHumanBlinkEnvelope((sinceSmile - offsetMs) / 270) * 0.92
          );
        }
      }
      if (curStage === 'snapped' && stageElapsedSec <= 0.24) {
        blinkAmount = Math.max(
          blinkAmount,
          computeHumanBlinkEnvelope(stageElapsedSec / 0.24) * 0.88
        );
      }
      const periodicCycle = (tSec + (isPapa ? 0.35 : 1.25)) % 3.3;
      if (periodicCycle > 2.96 && periodicCycle < 3.24 && curStage !== 'smiling') {
        blinkAmount = Math.max(
          blinkAmount,
          computeHumanBlinkEnvelope((periodicCycle - 2.96) / 0.28) * 0.92
        );
      }

      const targets = computeCharacterChoreographyTargets(
        curStage,
        tSec,
        stageElapsedSec,
        isPapa
      );

      // Frame-rate independent critically-damped harmonic spring physics (high damping = silky zero-wobble motion)
      const stepExp = (val: number, target: number, rate: number): number =>
        val + (target - val) * (1 - Math.exp(-rate * dtSec));

      [curPeekProgress, peekVelocity] = stepDampedSpring(
        curPeekProgress,
        peekVelocity,
        targets.targetPeek,
        curStage === 'peeking' ? 5.8 : 7.8,
        curStage === 'peeking' ? 0.94 : 0.88,
        dtSec
      );
      curPeekProgress = Math.max(0, Math.min(1.04, curPeekProgress));

      // Continuous human expression tracking: warms naturally during peeking -> blooms briskly on smile -> beams on snap
      if (targetSmile >= 0.99) {
        if (smileStartedAt === 0) smileStartedAt = now;
        const smileElapsedSec = (now - smileStartedAt) / 1000;
        const curveTarget = Math.max(
          targets.targetSmileWarmth,
          0.26 + 0.74 * computeSmoothSmileCurve(smileElapsedSec * 1.25)
        );
        const smileGoal =
          curStage === 'snapping_ready'
            ? Math.min(curveTarget, targets.targetSmileWarmth)
            : curveTarget;
        curSmileMorph = stepExp(curSmileMorph, smileGoal, 10.2);
      } else if (targetSmile <= 0.01) {
        curSmileMorph = stepExp(curSmileMorph, targets.targetSmileWarmth, 7.2);
      } else {
        curSmileMorph = stepExp(
          curSmileMorph,
          Math.max(targetSmile, targets.targetSmileWarmth),
          8.6
        );
      }

      curBrowLift = stepExp(curBrowLift, targets.targetBrowLift, 7.8);

      [curHandVisibility, handVelocity] = stepDampedSpring(
        curHandVisibility,
        handVelocity,
        targets.targetHandVis,
        10.2,
        0.86,
        dtSec
      );
      curHandVisibility = Math.max(0, Math.min(1.04, curHandVisibility));

      [curHeadTiltDeg, headTiltVelocity] = stepDampedSpring(
        curHeadTiltDeg,
        headTiltVelocity,
        targets.targetTiltDeg,
        8.8,
        0.88,
        dtSec
      );
      [curHeadYaw, headYawVelocity] = stepDampedSpring(
        curHeadYaw,
        headYawVelocity,
        targets.targetYaw,
        9.0,
        0.88,
        dtSec
      );
      [curHeadPitch, headPitchVelocity] = stepDampedSpring(
        curHeadPitch,
        headPitchVelocity,
        targets.targetPitch,
        9.0,
        0.88,
        dtSec
      );
      [curBodyBounceY, bounceVelocity] = stepDampedSpring(
        curBodyBounceY,
        bounceVelocity,
        targets.targetBounceY,
        9.6,
        0.86,
        dtSec
      );

      curBreathScaleX = stepExp(curBreathScaleX, targets.targetScaleX, 7.0);
      curBreathScaleY = stepExp(curBreathScaleY, targets.targetScaleY, 7.0);

      if (curStage === 'snapped') {
        const snapElapsed = (now - snapTriggeredAt) / 1000;
        curSnapBurst = Math.min(1, snapElapsed / 0.58);
      } else {
        curSnapBurst = 0;
      }

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      if (curStage === 'hidden' && curPeekProgress < 0.01) {
        rafId = null;
        return;
      }
      if (curPeekProgress < 0.01) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      ctx.save();
      ctx.scale(RENDER_SCALE, RENDER_SCALE);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Smooth 88px curved 3D emergence trajectory tucked deep behind the center "1" medallion so heads never pop abruptly at the rim
      const hiddenX = isPapa ? 232 : 58;
      const peekedX = isPapa ? 144 : 146;
      const clampedPeek = Math.max(0, Math.min(1, curPeekProgress));
      const peekGlide = 1 - Math.pow(1 - clampedPeek, 2.35);
      const charCenterX =
        hiddenX + (peekedX - hiddenX) * peekGlide + curHeadYaw * 2.8;
      const peekArcLiftY = -Math.sin(clampedPeek * Math.PI) * 8.0;
      const charCenterY = 148 + peekArcLiftY + curBodyBounceY;

      // ========================================================================
      // LAYER 0: VOLUMETRIC PASTEL 3D RIM AURA BEHIND CHARACTER HEAD
      // ========================================================================
      if (curPeekProgress > 0.18) {
        ctx.save();
        const auraPulse = 1 + 0.03 * Math.sin(tSec * 2.6 + (isPapa ? 0 : 1.2));
        const auraAlpha = Math.min(
          0.38,
          (curPeekProgress - 0.18) * 0.36 + curSmileMorph * 0.12
        );
        const auraGrad = ctx.createRadialGradient(
          charCenterX,
          charCenterY - 10,
          16,
          charCenterX,
          charCenterY - 10,
          102 * auraPulse
        );
        auraGrad.addColorStop(
          0,
          isPapa
            ? `rgba(214, 240, 255, ${auraAlpha.toFixed(3)})`
            : `rgba(255, 222, 238, ${auraAlpha.toFixed(3)})`
        );
        auraGrad.addColorStop(
          0.6,
          isPapa
            ? `rgba(124, 198, 242, ${(auraAlpha * 0.45).toFixed(3)})`
            : `rgba(244, 151, 182, ${(auraAlpha * 0.45).toFixed(3)})`
        );
        auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(charCenterX, charCenterY - 10, 102 * auraPulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // ========================================================================
      // LAYER 1: ULTRA-HD 520x600 3D CHARACTER WITH UNIFIED GPU PERSPECTIVE TURN
      // ========================================================================
      {
        ctx.save();
        const drawW = 248;
        const drawH = 282;
        const drawTopY = -124;
        const neckPivotOffsetY = 72;

        // Silky cosine fade-in from behind the medallion over 6%..54% of emergence
        const alphaT = Math.max(0, Math.min(1, (curPeekProgress - 0.06) / 0.48));
        ctx.globalAlpha = 0.5 - 0.5 * Math.cos(alphaT * Math.PI);

        // Pivot naturally around the anatomical lower neck / collar joint
        ctx.translate(charCenterX, charCenterY + neckPivotOffsetY + curHeadPitch * 1.4);
        ctx.rotate((curHeadTiltDeg * Math.PI) / 180);
        const baseScale = 0.62 + 0.38 * Math.min(1.03, peekGlide);
        const yawDepthScale = 1 - Math.abs(curHeadYaw) * 0.009;
        ctx.scale(
          baseScale * curBreathScaleX * yawDepthScale,
          baseScale * curBreathScaleY
        );
        // Continuous 2.5D head-turn perspective transform (zero strip seams or vertical step artifacts!)
        ctx.transform(1, curHeadYaw * 0.011, -curHeadYaw * 0.005, 1, 0, 0);
        ctx.translate(0, -neckPivotOffsetY);

        const sBlend = Math.max(0, Math.min(1, curSmileMorph));
        const frames = layers.smileFrames;
        const maxIdx = frames.length - 1;
        const scaledIdx = sBlend * maxIdx;
        const idx0 = Math.min(maxIdx, Math.floor(scaledIdx));
        const idx1 = Math.min(maxIdx, idx0 + 1);
        const frac = scaledIdx - idx0;

        const fracQuant = Math.round(frac * 50);
        const blinkQuant = Math.round(blinkAmount * 50);
        const browLiftBlend = Math.max(0, Math.min(0.58, (curBrowLift - 0.18) * 0.72));
        const browQuant = Math.round(browLiftBlend * 35);
        const smileHalf = sBlend > 0.5;

        // Only composite into morphScratch when expression blend, brow lift, or blink changes
        let activeFaceSource: HTMLCanvasElement = frames[idx0];
        if (fracQuant === 0 && blinkQuant === 0 && browQuant === 0) {
          activeFaceSource = frames[idx0];
        } else {
          if (
            idx0 !== lastMorphIdx0 ||
            fracQuant !== lastMorphFracQuant ||
            blinkQuant !== lastBlinkQuant ||
            browQuant !== lastBrowQuant ||
            smileHalf !== lastSmileHalf
          ) {
            lastMorphIdx0 = idx0;
            lastMorphFracQuant = fracQuant;
            lastBlinkQuant = blinkQuant;
            lastBrowQuant = browQuant;
            lastSmileHalf = smileHalf;

            const mctx = layers.morphScratch.getContext('2d');
            if (mctx) {
              mctx.globalCompositeOperation = 'source-over';
              mctx.globalAlpha = 1;
              mctx.clearRect(0, 0, CHAR_W, CHAR_H);
              mctx.drawImage(frames[idx0], 0, 0);
              if (idx1 !== idx0 && frac > 0.01) {
                mctx.globalCompositeOperation = 'source-atop';
                mctx.globalAlpha = frac;
                mctx.drawImage(frames[idx1], 0, 0);
              }
              if (browLiftBlend > 0.03) {
                const activeBrowLayer = smileHalf ? layers.smileBrowsRaised : layers.calmBrowsRaised;
                mctx.globalCompositeOperation = 'source-atop';
                mctx.globalAlpha = browLiftBlend;
                mctx.drawImage(activeBrowLayer, 0, 0);
              }
              if (blinkAmount > 0.02) {
                const activeBlink = smileHalf ? layers.smileBlink : layers.calmBlink;
                const cropSx = 32;
                const cropSw = 960;
                const cropSy = isPapa ? 25 : 35;
                const cropSh = 1100;
                const eyeY = (((isPapa ? 430 : 423.0) - cropSy) / cropSh) * CHAR_H;
                const eyeXL = (((isPapa ? 415 : 406.0) - cropSx) / cropSw) * CHAR_W;
                const eyeXR = (((isPapa ? 609 : 615.5) - cropSx) / cropSw) * CHAR_W;
                const eyeRx = ((isPapa ? 69 : 62) / cropSw) * CHAR_W;
                const eyeRy = ((isPapa ? 45 : 31) / cropSh) * CHAR_H;
                const wipeReach = Math.min(1, blinkAmount * 1.12);
                const wipeBottomY = eyeY - eyeRy + 2 * eyeRy * wipeReach;

                mctx.save();
                mctx.beginPath();
                mctx.rect(
                  eyeXL - eyeRx,
                  eyeY - eyeRy - 2,
                  eyeRx * 2,
                  Math.max(0, wipeBottomY - (eyeY - eyeRy - 2))
                );
                mctx.rect(
                  eyeXR - eyeRx,
                  eyeY - eyeRy - 2,
                  eyeRx * 2,
                  Math.max(0, wipeBottomY - (eyeY - eyeRy - 2))
                );
                mctx.clip();
                mctx.globalCompositeOperation = 'source-atop';
                mctx.globalAlpha = Math.min(1, blinkAmount * 5.0);
                mctx.drawImage(activeBlink, 0, 0);
                mctx.restore();
              }
              mctx.globalCompositeOperation = 'source-over';
              mctx.globalAlpha = 1;
            }
          }
          activeFaceSource = layers.morphScratch;
        }

        const centerDepthOff = computeFacePerspectiveStripOffsets(0.5, curHeadYaw, curHeadPitch);
        const headShiftX = curHeadYaw * 1.35 + centerDepthOff.dx * 0.45;
        const headShiftY = curHeadPitch * 0.95 + centerDepthOff.dy * 0.38;

        // Single unified GPU-bilinear portrait draw (silky-smooth eyebrows, eyes & lips at 60fps!)
        ctx.drawImage(
          activeFaceSource,
          0,
          0,
          CHAR_W,
          CHAR_H,
          -drawW / 2 + headShiftX,
          drawTopY + headShiftY,
          drawW,
          drawH
        );

        // Warm rosy pastel cheek-apple blush synced dynamically to joyful smile bloom (kept very subtle on Dad)
        const blushOpacity = Math.max(
          0,
          Math.min(isPapa ? 0.065 : 0.16, sBlend * (isPapa ? 0.055 : 0.14))
        );
        if (blushOpacity > 0.015) {
          ctx.save();
          const cheekCenters = isPapa
            ? [
                { x: -31.5, y: 12.5 },
                { x: 31.5, y: 12.5 },
              ]
            : [
                { x: -29.0, y: 8.5 },
                { x: 29.0, y: 8.5 },
              ];
          cheekCenters.forEach(({ x, y }) => {
            const cGrad = ctx.createRadialGradient(
              x + headShiftX,
              y + headShiftY,
              1,
              x + headShiftX,
              y + headShiftY,
              16.5
            );
            cGrad.addColorStop(0, `rgba(244, 143, 177, ${blushOpacity.toFixed(3)})`);
            cGrad.addColorStop(1, 'rgba(244, 143, 177, 0)');
            ctx.fillStyle = cGrad;
            ctx.beginPath();
            ctx.arc(x + headShiftX, y + headShiftY, 16.5, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
        }

        ctx.restore();
      }

      // ========================================================================
      // LAYER 2: SOLID OPAQUE 3D HAND WITH SMOOTH 85ms SNAP CROSS-BLEND & BURST
      // ========================================================================
      const isSnappedPose = curStage === 'snapped';
      const isReadyPose = curStage === 'snapping_ready';
      const activeHandCanvas = isSnappedPose
        ? layers.handPostSnap
        : layers.handPreSnap;

      if (activeHandCanvas && curHandVisibility > 0.02) {
        ctx.save();
        const snapElapsed = isSnappedPose ? (now - snapTriggeredAt) / 1000 : 0;
        const snapBlend = isSnappedPose ? Math.min(1, snapElapsed / 0.085) : 0;
        const snapKick =
          isSnappedPose && snapElapsed < 0.30
            ? Math.sin((snapElapsed / 0.30) * Math.PI)
            : 0;

        const handCurveOffset =
          (1 - Math.min(1, curHandVisibility)) * (isPapa ? 18 : -18) +
          (isSnappedPose ? snapKick * (isPapa ? 4.5 : -4.5) : 0);
        const handAnchorX =
          (isPapa ? charCenterX - 97 : charCenterX + 97) + handCurveOffset;
        const handStartY = charCenterY + 98;
        const handTargetY = charCenterY + 32 - snapKick * 6.0;
        const handY =
          handStartY +
          (handTargetY - handStartY) * curHandVisibility -
          Math.sin(Math.min(1, curHandVisibility) * Math.PI) * 7.5;

        // Curved golden-pastel emergence trail while the hand sweeps upward
        if (curHandVisibility > 0.12 && curHandVisibility < 0.92 && !isSnappedPose) {
          ctx.save();
          const trailAlpha = Math.sin(curHandVisibility * Math.PI) * 0.34;
          ctx.strokeStyle = isPapa
            ? `rgba(124, 198, 242, ${trailAlpha.toFixed(3)})`
            : `rgba(244, 151, 182, ${trailAlpha.toFixed(3)})`;
          ctx.lineWidth = 3.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(handAnchorX + (isPapa ? 10 : -10), handY + 24);
          ctx.quadraticCurveTo(
            handAnchorX + (isPapa ? -6 : 6),
            handY + 10,
            handAnchorX,
            handY - 6
          );
          ctx.stroke();
          ctx.restore();
        }

        // Ramp to 100% opaque early in the rise so hands NEVER appear as semi-transparent ghosts
        const baseHandAlpha = Math.min(1, curHandVisibility * 4.2);
        ctx.globalAlpha = baseHandAlpha;
        ctx.translate(handAnchorX, handY);

        if (!isPapa) {
          ctx.scale(-1, 1);
        }

        const wristAnticipation = isReadyPose
          ? 7.5 + Math.sin(tSec * 8.2) * 1.8
          : 2;
        const snappedTargetTilt = -16 - snapKick * 14;
        const wristTilt = isSnappedPose
          ? wristAnticipation + (snappedTargetTilt - wristAnticipation) * snapBlend
          : wristAnticipation;
        ctx.rotate((wristTilt * Math.PI) / 180);
        const handSnapScale = 1 + snapKick * 0.13;
        ctx.scale(handSnapScale, handSnapScale);

        const handDrawW = 56;
        const handDrawH = 71;
        if (isSnappedPose && snapBlend < 1 && layers.handPreSnap && layers.handPostSnap) {
          ctx.globalAlpha = baseHandAlpha * (1 - snapBlend);
          ctx.drawImage(
            layers.handPreSnap,
            -handDrawW / 2,
            -handDrawH * 0.56,
            handDrawW,
            handDrawH
          );
          ctx.globalAlpha = baseHandAlpha * snapBlend;
          ctx.drawImage(
            layers.handPostSnap,
            -handDrawW / 2,
            -handDrawH * 0.56,
            handDrawW,
            handDrawH
          );
          ctx.globalAlpha = baseHandAlpha;
        } else {
          ctx.drawImage(
            activeHandCanvas,
            -handDrawW / 2,
            -handDrawH * 0.56,
            handDrawW,
            handDrawH
          );
        }

        // Celebratory 3D Snap Dual Shockwaves, Sparkle Rays, Hearts & Stars
        if (isSnappedPose) {
          const accentHex = isPapa ? '#63B3ED' : '#F497B6';
          const goldHex = '#F6CC76';

          ctx.save();
          ctx.translate(-6, -28);

          // 1. Dual Concentric Expanding 3D Shockwave Halos
          if (curSnapBurst < 0.96) {
            const outerRadius = 7 + curSnapBurst * 32;
            ctx.beginPath();
            ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
            ctx.strokeStyle = isPapa
              ? `rgba(124, 198, 242, ${(1 - curSnapBurst) * 0.78})`
              : `rgba(244, 151, 182, ${(1 - curSnapBurst) * 0.78})`;
            ctx.lineWidth = 2.6 * (1 - curSnapBurst * 0.55);
            ctx.stroke();

            const innerBurst = Math.max(0, Math.min(1, (curSnapBurst - 0.08) / 0.75));
            if (innerBurst > 0 && innerBurst < 1) {
              const innerRadius = 4 + innerBurst * 22;
              ctx.beginPath();
              ctx.arc(0, 0, innerRadius, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(246, 204, 118, ${(1 - innerBurst) * 0.72})`;
              ctx.lineWidth = 1.9 * (1 - innerBurst * 0.5);
              ctx.stroke();
            }
          }

          // 2. Soft Golden Core Glow
          const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 23);
          glow.addColorStop(0, 'rgba(255, 252, 238, 0.94)');
          glow.addColorStop(
            0.55,
            isPapa ? 'rgba(124, 198, 242, 0.42)' : 'rgba(244, 151, 182, 0.42)'
          );
          glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, 23, 0, Math.PI * 2);
          ctx.fill();

          // 3. Outward Fan of Crisp Snap Rays
          for (let i = 0; i < 7; i++) {
            const rayAngle = -Math.PI * 1.05 + (i / 6) * Math.PI * 0.84;
            const rInner = 6 + curSnapBurst * 6;
            const rOuter = 15 + curSnapBurst * 15;
            ctx.beginPath();
            ctx.moveTo(Math.cos(rayAngle) * rInner, Math.sin(rayAngle) * rInner);
            ctx.lineTo(Math.cos(rayAngle) * rOuter, Math.sin(rayAngle) * rOuter);
            ctx.lineWidth = 2.3;
            ctx.lineCap = 'round';
            ctx.strokeStyle = i % 2 === 0 ? goldHex : accentHex;
            ctx.stroke();
          }

          // 4. Frame-rate independent physics-driven Floating Pastel Hearts, 4-Point Stars & Fairy Dust Orbs
          for (let i = 0; i < snapParticles.length; i++) {
            const p = snapParticles[i];
            p.x += p.vx * dt60;
            p.y += p.vy * dt60;
            p.vy += 0.042 * dt60;
            p.vx *= Math.pow(0.96, dt60);
            p.rot += p.vRot * dt60;
            p.alpha = Math.max(0, p.alpha - 0.017 * dt60);
            if (p.alpha <= 0.02) continue;

            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;

            if (p.kind === 'star') {
              const s = p.size * 0.65;
              ctx.beginPath();
              ctx.moveTo(0, -s);
              ctx.lineTo(s * 0.28, -s * 0.28);
              ctx.lineTo(s, 0);
              ctx.lineTo(s * 0.28, s * 0.28);
              ctx.lineTo(0, s);
              ctx.lineTo(-s * 0.28, s * 0.28);
              ctx.lineTo(-s, 0);
              ctx.lineTo(-s * 0.28, -s * 0.28);
              ctx.closePath();
              ctx.fill();
            } else if (p.kind === 'heart') {
              const hs = p.size * 0.28;
              ctx.beginPath();
              ctx.moveTo(0, hs * 1.7);
              ctx.bezierCurveTo(-hs * 2.2, 0, -hs * 1.2, -hs * 1.9, 0, -hs * 0.6);
              ctx.bezierCurveTo(hs * 1.2, -hs * 1.9, hs * 2.2, 0, 0, hs * 1.7);
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(0, 0, p.size * 0.32, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // 5. Primary 4-point Golden Sparkle Star above the snapping fingers
          ctx.fillStyle = goldHex;
          ctx.beginPath();
          const starS = 7.4 + Math.sin(curSnapBurst * Math.PI) * 3.2;
          ctx.moveTo(0, -starS);
          ctx.lineTo(starS * 0.28, -starS * 0.28);
          ctx.lineTo(starS, 0);
          ctx.lineTo(starS * 0.28, starS * 0.28);
          ctx.lineTo(0, starS);
          ctx.lineTo(-starS * 0.28, starS * 0.28);
          ctx.lineTo(-starS, 0);
          ctx.lineTo(-starS * 0.28, -starS * 0.28);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (isReadyPose) {
          // Coiled anticipation aura + orbiting charge sparkles at the fingertips before the snap
          ctx.save();
          ctx.translate(-6, -29);
          const chargePulse = 0.82 + 0.2 * Math.sin(tSec * 13);
          const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 15 * chargePulse);
          glow.addColorStop(0, 'rgba(255, 248, 220, 0.74)');
          glow.addColorStop(
            0.6,
            isPapa ? 'rgba(124, 198, 242, 0.36)' : 'rgba(244, 151, 182, 0.36)'
          );
          glow.addColorStop(1, 'rgba(246, 204, 118, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, 15 * chargePulse, 0, Math.PI * 2);
          ctx.fill();

          for (let k = 0; k < 2; k++) {
            const orbitAng = tSec * 7.5 + k * Math.PI;
            const ox = Math.cos(orbitAng) * 8.5;
            const oy = Math.sin(orbitAng) * 5.5;
            ctx.fillStyle = k === 0 ? '#F6CC76' : isPapa ? '#7CC6F2' : '#F497B6';
            ctx.beginPath();
            ctx.arc(ox, oy, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    wakeLoopRef.current = () => {
      if (rafId === null) {
        prevFrameAt = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    if (stageRef.current !== 'hidden') {
      rafId = window.requestAnimationFrame(renderFrame);
    }
    return () => {
      wakeLoopRef.current = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isLoaded, parent]);

  useEffect(() => {
    if (isLoaded && stage !== 'hidden') {
      wakeLoopRef.current?.();
    }
  }, [isLoaded, stage]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      data-testid={`parent-peeking-head-${parent}`}
      data-character-stage={stage}
      data-smile-active={smileAmount > 0.3 ? 'true' : 'false'}
      className={`select-none pointer-events-none ${className}`}
    />
  );
};
