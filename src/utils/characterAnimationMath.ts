export type CharacterRigStage =
  | 'hidden'
  | 'peeking'
  | 'smiling'
  | 'snapping_ready'
  | 'snapped';

export interface CharacterChoreographyTargets {
  targetPeek: number;
  targetYaw: number;
  targetPitch: number;
  targetTiltDeg: number;
  targetBrowLift: number;
  targetBounceY: number;
  targetScaleX: number;
  targetScaleY: number;
  targetHandVis: number;
  targetSmileWarmth: number;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function smootherstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Silky multi-phase Pixar-style progressive smile bloom over ~0.92s:
 * 1. 0.00..0.16s: Gentle eye-warmth & lip-corner anticipation (0 -> 0.10)
 * 2. 0.16..0.76s: Silky quintic ease-in-out smile bloom (0.10 -> 0.92)
 * 3. 0.76..0.92s: Feather-soft cushion settle (0.92 -> 1.00)
 */
export function computeSmoothSmileCurve(elapsedSec: number): number {
  if (elapsedSec <= 0) return 0;
  if (elapsedSec < 0.16) {
    return 0.10 * smootherstep01(0, 0.16, elapsedSec);
  }
  if (elapsedSec < 0.76) {
    return 0.10 + 0.82 * smootherstep01(0.16, 0.76, elapsedSec);
  }
  if (elapsedSec < 0.92) {
    return 0.92 + 0.08 * smootherstep01(0.76, 0.92, elapsedSec);
  }
  return 1;
}

/**
 * Computes subtle bidirectional geometric warp (in 1024-space) between the calm mouth/cheek/eye pose
 * and the smiling pose so intermediate morph frames slide lips & cheeks smoothly without double-exposure.
 * Positive `shiftScale` warps calm -> smile; negative warps smile -> calm.
 */
export function computeSmileOpticalWarpOffset(
  x1024: number,
  y1024: number,
  shiftScale: number,
  isPapa: boolean
): { dx: number; dy: number } {
  if (Math.abs(shiftScale) < 1e-4) return { dx: 0, dy: 0 };

  const gauss = (dx: number, dy: number, rx: number, ry: number): number => {
    const nx = dx / rx;
    const ny = dy / ry;
    const d2 = nx * nx + ny * ny;
    if (d2 >= 4.2) return 0;
    return Math.exp(-d2);
  };

  // Mouth corner horizontal & vertical smile lift
  const cornerXOffset = isPapa ? 96 : 84;
  const mouthY = isPapa ? 656 : 620;
  const cornerL = gauss(x1024 - (512 - cornerXOffset), y1024 - mouthY, 46, 28);
  const cornerR = gauss(x1024 - (512 + cornerXOffset), y1024 - mouthY, 46, 28);

  // Mid-lip gently draws back/up slightly when smiling
  const centerLip = gauss(x1024 - 512, y1024 - (mouthY + 4), 50, 22);

  // Cheek apples lift gently beneath the eyes ("Duchenne cheek lift")
  const cheekY = isPapa ? 546 : 522;
  const cheekL = gauss(x1024 - (isPapa ? 384 : 396), y1024 - cheekY, 56, 40);
  const cheekR = gauss(x1024 - (isPapa ? 640 : 628), y1024 - cheekY, 56, 40);

  // Gentle lower-cheek crinkle well below the lower lash rim (never stretching or squishing the eyeballs)
  const eyeY = isPapa ? 456 : 446;
  const lowerLidL = gauss(x1024 - (isPapa ? 414 : 406), y1024 - eyeY, 42, 12);
  const lowerLidR = gauss(x1024 - (isPapa ? 610 : 615), y1024 - eyeY, 42, 12);

  // Soft chin cushion follow-through
  const chinFollow = gauss(x1024 - 512, y1024 - (isPapa ? 730 : 708), 52, 24);

  const cornerLiftY = isPapa ? 10.8 : 9.2;
  const cornerSpreadX = isPapa ? 7.2 : 5.8;

  const dy =
    shiftScale *
    (cornerLiftY * (cornerL + cornerR) +
      2.2 * centerLip +
      4.4 * (cheekL + cheekR) +
      0.85 * (lowerLidL + lowerLidR) +
      1.1 * chinFollow);

  const dx = shiftScale * (cornerSpreadX * cornerL - cornerSpreadX * cornerR);

  return { dx, dy };
}

/**
 * Computes a smooth C1-feathered facial expression mask [0..1] in 1024-space for calm -> smile transitions.
 * Covers strictly inner eyes, cheeks, nose, and mouth for Mom (keeping forehead, authentic brows,
 * jawline oval, beauty mark, hair, and clothing locked cleanly to calm), and full inner expression for Dad.
 */
export function computeSmileExpressionBlendWeight(
  x1024: number,
  y1024: number,
  isPapa: boolean
): number {
  const cx = 512;
  const cy = isPapa ? 534 : 526;
  const rx = isPapa ? 176 : 156;
  const ry = isPapa ? 228 : 170;

  // Hard guard: crown, forehead hair, and Mom's authentic calm eyebrows stay locked so brows/oval never morph unexpectedly
  const topHairGuardY = isPapa ? 330 : 390;
  if (y1024 <= topHairGuardY) return 0;

  const nx = Math.abs(x1024 - cx) / rx;
  const ny = Math.abs(y1024 - cy) / ry;
  const superDist = Math.pow(Math.pow(nx, 3.6) + Math.pow(ny, 3.6), 1 / 3.6);

  if (superDist >= 1.0) return 0;
  if (superDist <= 0.78) return 1;

  // Quintic feather from 0.78 -> 1.00
  return 1 - smootherstep01(0.78, 1.0, superDist);
}

/**
 * Computes the normalized 2.5D / 3D facial depth weight [0..1] for a given normalized pixel (nx, ny).
 * Peaks around the nose bridge / central face mask (nx=0.5, ny=0.52) and tapers to 0 at the outer hair/shoulders,
 * allowing genuine 3D yaw & pitch perspective parallax without distorting the outer silhouette.
 */
export function computeFaceDepthWeight(nx: number, ny: number): number {
  const dx = (nx - 0.5) / 0.29;
  const dy = (ny - 0.58) / 0.28;
  const distSq = dx * dx + dy * dy;
  if (distSq >= 1) return 0;
  const radial = 1 - distSq;
  // Nose ridge enhancement near nx=0.5, ny=0.52..0.66
  const noseDx = (nx - 0.5) / 0.095;
  const noseDy = (ny - 0.59) / 0.12;
  const noseDistSq = noseDx * noseDx + noseDy * noseDy;
  const noseBoost = noseDistSq < 1 ? (1 - noseDistSq) * 0.35 : 0;
  return Math.min(1, radial * radial + noseBoost);
}

/**
 * Computes the head-on-neck articulation weight [0..1] for vertical coordinate ny [0..1].
 * The head and face (ny <= 0.80) pivot fully (1.0), while the lower neck and shoulders (ny >= 0.95)
 * remain grounded (0.15), eliminating the "stiff rotating cutout" artifact.
 */
export function computeHeadArticulationWeight(ny: number): number {
  if (ny <= 0.8) return 1;
  if (ny >= 0.95) return 0.15;
  const t = (ny - 0.8) / 0.15;
  const smooth = t * t * (3 - 2 * t);
  return 1 - smooth * 0.85;
}

/**
 * Computes vertical eyebrow sampling offset (in pixels) to create expressive 3D eyebrow raises
 * during curious peeking, warm smiling, and finger-snap excitement.
 */
export function computeEyebrowVerticalOffset(
  nx: number,
  ny: number,
  browLift: number,
  isPapa: boolean
): number {
  if (Math.abs(browLift) < 0.01) return 0;
  const browCenterY = isPapa ? 0.438 : 0.352;
  const dy = (ny - browCenterY) / 0.056;
  if (Math.abs(dy) >= 1) return 0;

  const leftBrowDx = (nx - (isPapa ? 0.368 : 0.402)) / 0.132;
  const rightBrowDx = (nx - (isPapa ? 0.632 : 0.622)) / 0.132;
  const leftDistSq = leftBrowDx * leftBrowDx + dy * dy;
  const rightDistSq = rightBrowDx * rightBrowDx + dy * dy;
  const minSq = Math.min(leftDistSq, rightDistSq);
  if (minSq >= 1) return 0;

  const falloff = 1 - minSq;
  return browLift * falloff * falloff * 2.8;
}

export interface MamaFacialSculptAdjustment {
  srcOffsetX: number;
  srcOffsetY: number;
  irisWarmth: number;
  eyelinerWingSoften: number;
  partGrooveSmooth: number;
  cheekGlow: number;
  lipRoseBoost: number;
  creaseSoften: number;
  highlightGlow: number;
  browSableDepth: number;
  hairEspressoDepth: number;
  beautyMarkCore: number;
  beautyMarkRim: number;
  noseSculptShadow: number;
  jawBalanceShadow: number;
  cheekHollowShadow: number;
}

/**
 * Pure 1024-normalized facial sculpture field for Mom's 3D portrait textures,
 * calibrated directly against Mom's real reference photos:
 * 1. Hair Part & Forehead ("пробор и лоб"): sleek flat dark brunette center part without harsh clay grooves or V-cleft gap.
 * 2. Eyes & Brows ("глаза и брови"): fuller straighter-arched dark sable brows slightly closer to the eyes,
 *    softer rounded almond dark-brown eyes without sharp protruding cat-eye eyeliner wings.
 * 3. Cheeks & Face Oval ("щёки и овал лица"): soft, rounded, naturally full cheeks and balanced feminine oval with zero gaunt hollowing.
 * 4. Smile ("улыбка"): signature warm gentle closed-lip corner lift & sweet soft dimple curve in both resting and smiling poses.
 * 5. Beauty Mark ("родинка"): Mama's signature delicate beauty mark at (x1024 ≈ 440.2, y1024 ≈ 710.8).
 */
export function computeMamaFacialSculptAdjustment(
  x1024: number,
  y1024: number,
  smileStrength: number
): MamaFacialSculptAdjustment {
  const s = Math.max(0, Math.min(1, smileStrength));
  let srcOffsetX = 0;
  let srcOffsetY = 0;

  const gauss = (dx: number, dy: number, rx: number, ry: number): number => {
    const nx = dx / rx;
    const ny = dy / ry;
    const d2 = nx * nx + ny * ny;
    if (d2 >= 4.5) return 0;
    return Math.exp(-d2);
  };

  const absDx = Math.abs(x1024 - 512);
  const signX = x1024 < 512 ? -1 : 1;

  // 1. Hair Part & Forehead Framing ("пробор и лоб" — sleek natural center part without puffy clay ridges)
  const hairlineTargetY = 216 + Math.pow(absDx / 175, 1.55) * 66;
  const hairlineBand = gauss(absDx - 82, y1024 - hairlineTargetY, 118, 32);
  const centerPartForehead = gauss(x1024 - 512, y1024 - 224, 52, 24);
  const templeCurtainL = gauss(x1024 - 344, y1024 - 285, 38, 56);
  const templeCurtainR = gauss(x1024 - 680, y1024 - 285, 38, 56);
  srcOffsetY -= 1.4 * hairlineBand + 1.0 * centerPartForehead;
  srcOffsetX -= signX * 2.2 * (templeCurtainL + templeCurtainR);

  const partGrooveSmooth = Math.min(
    1,
    gauss(x1024 - 518, y1024 - 196, 116, 46) * 0.90 +
      gauss(x1024 - 520, y1024 - 212, 28, 24) * 0.98
  );

  // Natural cool dark espresso-brunette tone weight matching Mom's real dark hair
  let hairEspressoDepth = 0;
  if (y1024 < 318 || absDx > 166) {
    const crownHairW = y1024 < 255 ? 1 : Math.max(0, 1 - (y1024 - 255) / 65);
    const sideHairW = absDx > 170 ? Math.min(1, (absDx - 170) / 36) : 0;
    hairEspressoDepth = Math.max(crownHairW, sideHairW);
  }

  // 2. Straighter, Fuller Natural Sable Eyebrows ("брови" — thicker & slightly straighter closer to eyes)
  const browCrestL = gauss(x1024 - 372, y1024 - 352, 48, 22);
  const browCrestR = gauss(x1024 - 652, y1024 - 352, 48, 22);
  const browOuterL = gauss(x1024 - 338, y1024 - 358, 26, 17);
  const browOuterR = gauss(x1024 - 686, y1024 - 358, 26, 17);
  const browInnerL = gauss(x1024 - 442, y1024 - 364, 24, 18);
  const browInnerR = gauss(x1024 - 582, y1024 - 364, 24, 18);
  srcOffsetY +=
    (-5.2 + 3.2 * s) * (browCrestL + browCrestR) +
    (-2.6 + 2.0 * s) * (browOuterL + browOuterR) +
    (1.2 + 1.5 * s) * (browInnerL + browInnerR);

  const browBodyL = gauss(x1024 - 392, y1024 - 358, 66, 21);
  const browBodyR = gauss(x1024 - 632, y1024 - 358, 66, 21);
  const browSableDepth = Math.min(1, browBodyL + browBodyR);

  // 3. Relaxed Warm Almond Deep-Brown Eyes Without Protruding Cat-Eye Wings ("глаза")
  // Gently relax upper lid slightly & lift lower lid subtly for Mom's authentic soulful almond shape
  const eyeUpperLidL = gauss(x1024 - 405, y1024 - 406, 28, 13);
  const eyeUpperLidR = gauss(x1024 - 618, y1024 - 406, 28, 13);
  const eyeLowerLidL = gauss(x1024 - 405, y1024 - 442, 32, 12);
  const eyeLowerLidR = gauss(x1024 - 618, y1024 - 442, 32, 12);
  const eyeOuterCornerL = gauss(x1024 - 362, y1024 - 420, 18, 12);
  const eyeOuterCornerR = gauss(x1024 - 662, y1024 - 420, 18, 12);
  srcOffsetY +=
    -0.8 * (eyeUpperLidL + eyeUpperLidR) +
    (1.6 + 1.2 * s) * (eyeLowerLidL + eyeLowerLidR) -
    1.4 * (eyeOuterCornerL + eyeOuterCornerR);

  // Protruding black cat-eye wing tips strictly outside the outer almond eye corners (x<=353 & x>=669)
  const wingL = gauss(x1024 - 343, y1024 - 421, 11, 10);
  const wingR = gauss(x1024 - 679, y1024 - 421, 11, 10);
  const eyelinerWingSoften = Math.min(1, wingL + wingR);

  const distIrisL = Math.hypot(x1024 - 405.1, y1024 - 424.8);
  const distIrisR = Math.hypot(x1024 - 617.9, y1024 - 424.9);
  const minIrisDist = Math.min(distIrisL, distIrisR);
  const irisWarmth =
    minIrisDist >= 7.5 && minIrisDist <= 31
      ? Math.sin(((minIrisDist - 7.5) / 23.5) * Math.PI)
      : 0;

  // 4. Refined Feminine Nose Bridge & Soft Tip
  const noseBridgeSide = gauss(absDx - 24, y1024 - 472, 18, 42);
  const noseAlarWing = gauss(absDx - 38, y1024 - 532, 20, 22);
  const noseTipLift = gauss(x1024 - 512, y1024 - 538, 28, 20);
  srcOffsetX += signX * (2.0 * noseBridgeSide + 2.4 * noseAlarWing);
  srcOffsetY += (1.6 + 1.2 * s) * noseTipLift;

  const noseSculptShadow = Math.min(
    1,
    gauss(absDx - 25, y1024 - 478, 13, 38) * 0.36 +
      gauss(absDx - 36, y1024 - 534, 14, 16) * 0.42
  );

  // 5. Warm Signature Gentle Smile, Soft Corner Dimples & Natural Rose-Mauve Lips ("улыбка")
  const cornerL = gauss(x1024 - 420, y1024 - 620, 44, 27);
  const cornerR = gauss(x1024 - 604, y1024 - 620, 44, 27);
  srcOffsetY += (4.4 + 6.0 * s) * (cornerL + cornerR);
  srcOffsetX += (2.0 + 3.0 * s) * cornerL - (2.0 + 3.0 * s) * cornerR;

  const upperLipSleek = gauss(x1024 - 512, y1024 - 605, 38, 11);
  const lowerLipPlump = gauss(x1024 - 512, y1024 - 634, 46, 15);
  srcOffsetY += -0.6 * upperLipSleek - (0.6 + 1.4 * s) * lowerLipPlump;

  const lipRoseBoost =
    gauss(x1024 - 512, y1024 - 620, 72, 19) * (0.28 + 0.62 * s);

  // Soft, full lifted cheek apples ("мягкие округлые щёки")
  const cheekAppleL = gauss(x1024 - 392, y1024 - (524 - 6 * s), 58, 46);
  const cheekAppleR = gauss(x1024 - 632, y1024 - (524 - 6 * s), 58, 46);
  srcOffsetY += (1.2 + 3.2 * s) * (cheekAppleL + cheekAppleR);
  const cheekGlow = Math.min(1, cheekAppleL + cheekAppleR) * (0.24 + 0.62 * s);

  // Gently soften harsh corner shadow creases for a sweet warm dimpled smile
  const creaseL = gauss(x1024 - 414, y1024 - 604, 26, 28);
  const creaseR = gauss(x1024 - 610, y1024 - 604, 26, 28);
  const creaseSoften = Math.min(1, creaseL + creaseR) * (0.28 + 0.58 * s);

  // Subtle 3D studio luminance across forehead, nose bridge, cheek apples, lips & soft rounded chin
  const foreheadGlow = gauss(x1024 - 512, y1024 - 284, 58, 26) * 0.16;
  const noseBridgeGlow = gauss(x1024 - 512, y1024 - 476, 12, 42) * 0.30;
  const noseTipButtonGlow = gauss(x1024 - 512, y1024 - 524, 14, 12) * 0.28;
  const cheekBoneHiL = gauss(x1024 - 388, y1024 - 492, 40, 26) * (0.22 + 0.22 * s);
  const cheekBoneHiR = gauss(x1024 - 636, y1024 - 492, 40, 26) * (0.22 + 0.22 * s);
  const lipHighlight = gauss(x1024 - 512, y1024 - 626, 22, 6) * (0.16 + 0.20 * s);
  const chinGlow = gauss(x1024 - 512, y1024 - 696, 30, 16) * 0.16;
  const highlightGlow = Math.min(
    1,
    foreheadGlow +
      noseBridgeGlow +
      noseTipButtonGlow +
      cheekBoneHiL +
      cheekBoneHiR +
      lipHighlight +
      chinGlow
  );

  // 6. Soft Rounded Cheeks & Symmetrical Feminine Oval ("мягкие полные щёки" — zero gaunt pinching!)
  const fullCheekRound = gauss(absDx - 152, y1024 - 568, 42, 62);
  const lowerJawRound = gauss(absDx - 128, y1024 - 676, 36, 36);
  if ((fullCheekRound > 0.01 || lowerJawRound > 0.01) && absDx > 64) {
    // Negative signX gently expands & rounds soft cheeks symmetrically outward without touching inner mouth
    srcOffsetX -= signX * (3.0 * fullCheekRound + 1.2 * lowerJawRound);
  }
  const chinSoftRound = gauss(x1024 - 512, y1024 - 712, 52, 22);
  srcOffsetY -= 0.6 * chinSoftRound;

  // Clean subtle under-chin separation shadow ONLY (zero cheek hollow darkening!)
  const jawBalanceShadow = Math.min(
    1,
    gauss(x1024 - 512, y1024 - 742, 82, 16) * 0.42
  );
  const cheekHollowShadow = 0;

  // 7. Mama's Signature Beauty Mark / Mole ("родинка" on lower left chin at x1024 ≈ 440.2, y1024 ≈ 710.8)
  const moleCenterX = 440.2;
  const moleCenterY = 710.8;
  const moleDist = Math.hypot(x1024 - moleCenterX, y1024 - moleCenterY);
  const beautyMarkCore =
    moleDist < 5.4 ? Math.pow(Math.max(0, 1 - moleDist / 5.4), 1.45) : 0;
  const beautyMarkRim =
    moleDist >= 3.2 && moleDist < 7.2
      ? Math.sin(((moleDist - 3.2) / 4.0) * Math.PI) * 0.35
      : 0;

  return {
    srcOffsetX,
    srcOffsetY,
    irisWarmth,
    eyelinerWingSoften,
    partGrooveSmooth,
    cheekGlow,
    lipRoseBoost,
    creaseSoften,
    highlightGlow,
    browSableDepth,
    hairEspressoDepth,
    beautyMarkCore,
    beautyMarkRim,
    noseSculptShadow,
    jawBalanceShadow,
    cheekHollowShadow,
  };
}

export interface PapaFacialSculptAdjustment {
  srcOffsetX: number;
  srcOffsetY: number;
  cheekGlow: number;
  creaseSoften: number;
  highlightGlow: number;
  lipWarmth: number;
  jawBalanceShadow: number;
  beautyMarkCore: number;
  beautyMarkRim: number;
}

/**
 * Pure 1024-normalized facial sculpture field for Dad's 3D portrait textures (`papa_3d_pixar_char.jpg` & `papa_3d_pixar_smile.jpg`):
 * - Sculpts a cohesive, handsome masculine oval face (softening boxy gonial jaw corners and tapering lower chin cleanly)
 * - Adds lively brow lift, Duchenne lower-lid & smile corner uplift, warm cheek glow, and crease relief
 * - Adds Dad's signature natural beauty mark ("родинка") on his right cheek (left side of the 3D portrait)
 */
export function computePapaFacialSculptAdjustment(
  x1024: number,
  y1024: number,
  smileStrength: number
): PapaFacialSculptAdjustment {
  const s = Math.max(0, Math.min(1, smileStrength));
  const gauss = (dx: number, dy: number, rx: number, ry: number): number => {
    const nx = dx / rx;
    const ny = dy / ry;
    const d2 = nx * nx + ny * ny;
    if (d2 >= 4.5) return 0;
    return Math.exp(-d2);
  };

  const absDx = Math.abs(x1024 - 512);
  const signX = x1024 < 512 ? -1 : 1;

  let srcOffsetX = 0;
  let srcOffsetY = 0;

  // 1. Expressive sympathetic brow arch lift ("живые брови при эмоции и улыбке")
  const browArchL = gauss(x1024 - 384, y1024 - 364, 58, 22);
  const browArchR = gauss(x1024 - 640, y1024 - 364, 58, 22);
  const browOuterL = gauss(x1024 - 336, y1024 - 368, 26, 16);
  const browOuterR = gauss(x1024 - 688, y1024 - 368, 26, 16);
  srcOffsetY += (1.0 + 3.8 * s) * (browArchL + browArchR) + (0.6 + 1.8 * s) * (browOuterL + browOuterR);

  // 2. Preserve Dad's natural original eye geometry & eyelids while keeping lively smile corner uplift
  const cornerL = gauss(x1024 - 416, y1024 - 654, 42, 26);
  const cornerR = gauss(x1024 - 608, y1024 - 654, 42, 26);
  srcOffsetY += (1.0 + 5.2 * s) * (cornerL + cornerR);
  srcOffsetX += (0.5 + 2.6 * s) * cornerL - (0.5 + 2.6 * s) * cornerR;

  // 3. Balanced Male Face Oval Refinement ("овал лица" — softens boxy outer jaw corners & tapers lower chin cleanly)
  const jawCorner = gauss(absDx - 178, y1024 - 648, 52, 72);
  const lowerChinTaper = gauss(absDx - 114, y1024 - 720, 46, 42);
  const templeSmooth = gauss(absDx - 182, y1024 - 530, 34, 52);
  if ((jawCorner > 0.01 || lowerChinTaper > 0.01 || templeSmooth > 0.01) && absDx > 78) {
    srcOffsetX += signX * (5.8 * jawCorner + 4.0 * lowerChinTaper + 2.2 * templeSmooth);
  }
  const chinBaseLift = gauss(x1024 - 512, y1024 - 756, 56, 22);
  srcOffsetY -= 1.8 * chinBaseLift;
  const jawBalanceShadow = Math.min(1, jawCorner * 0.48 + lowerChinTaper * 0.25);

  // 4. Subtle cheek apple lift & gentle warmth (reduced blush so Dad's cheeks aren't overly rosy)
  const cheekAppleL = gauss(x1024 - 382, y1024 - (546 - 6 * s), 58, 44);
  const cheekAppleR = gauss(x1024 - 642, y1024 - (546 - 6 * s), 58, 44);
  srcOffsetY += (0.6 + 2.8 * s) * (cheekAppleL + cheekAppleR);
  const cheekGlow = Math.min(1, cheekAppleL + cheekAppleR) * (0.04 + 0.16 * s);

  const creaseL = gauss(x1024 - 404, y1024 - 636, 26, 30);
  const creaseR = gauss(x1024 - 620, y1024 - 636, 26, 30);
  const creaseSoften = Math.min(1, creaseL + creaseR) * (0.20 + 0.50 * s);

  // 5. Balanced 3D studio highlights (forehead, nose bridge, cheekbones, chin) matching Mom's illumination
  const foreheadGlow = gauss(x1024 - 512, y1024 - 282, 64, 28) * 0.22;
  const noseBridgeGlow = gauss(x1024 - 512, y1024 - 486, 14, 40) * 0.34;
  const cheekHiL = gauss(x1024 - 376, y1024 - 512, 36, 22) * (0.22 + 0.28 * s);
  const cheekHiR = gauss(x1024 - 648, y1024 - 512, 36, 22) * (0.22 + 0.28 * s);
  const chinGlow = gauss(x1024 - 512, y1024 - 722, 34, 18) * 0.22;
  const highlightGlow = Math.min(1, foreheadGlow + noseBridgeGlow + cheekHiL + cheekHiR + chinGlow);

  const lipWarmth = gauss(x1024 - 512, y1024 - 662, 68, 16) * (0.18 + 0.48 * s);

  // 6. Dad's Signature Single Beauty Mark / Mole ("родинка" on his outer-mid right cheek at x1024 ≈ 352.0, y1024 ≈ 594.0; no pimple above)
  const moleCenterX = 352.0 - s * 1.1;
  const moleCenterY = 594.0 - s * 2.0;
  const moleDist = Math.hypot(x1024 - moleCenterX, y1024 - moleCenterY);
  const beautyMarkCore =
    moleDist < 7.2 ? Math.pow(Math.max(0, 1 - moleDist / 7.2), 1.35) : 0;
  const beautyMarkRim =
    moleDist >= 4.4 && moleDist < 9.2
      ? Math.sin(((moleDist - 4.4) / 4.8) * Math.PI) * 0.28
      : 0;

  return {
    srcOffsetX,
    srcOffsetY,
    cheekGlow,
    creaseSoften,
    highlightGlow,
    lipWarmth,
    jawBalanceShadow,
    beautyMarkCore,
    beautyMarkRim,
  };
}

/**
 * Pure 2.5D cylindrical face-turn perspective displacement for normalized horizontal coordinate u in [0..1].
 * Strictly 0 at outer hair/ear silhouettes (u <= 0.16 or u >= 0.84) so outer outlines remain rock-solid,
 * while shifting inner facial features (nose bridge, eyes, cheeks, mouth) smoothly up to ±7.5px on head turns.
 */
export function computeFacePerspectiveStripOffsets(
  u: number,
  yaw: number,
  pitch: number
): { dx: number; dy: number; profile: number } {
  if (u <= 0.16 || u >= 0.84) {
    return { dx: 0, dy: 0, profile: 0 };
  }
  const t = (u - 0.16) / (0.84 - 0.16);
  const s = Math.sin(t * Math.PI);
  const profile = s * s; // C1 smooth bell curve: 0 gradient at both boundaries, 1.0 at nose bridge (u=0.5)
  return {
    dx: yaw * profile * 16.5,
    dy: pitch * profile * 9.5,
    profile,
  };
}

/**
 * Pure 1024-space iris color transformation for Dad's 3D portrait textures (`papa_3d_pixar_char.jpg` & `papa_3d_pixar_smile.jpg`).
 * Replaces the raw 3D render's cold slate-grey irises with Dad's natural smoky green-grey ("зелено-серые / серо-зелёные")
 * eye color, while preserving the dark pupil core, white sclera, eyelid skin, and specular catchlights.
 */
export function recolorPapa3DIrisPixel(
  x1024: number,
  y1024: number,
  r: number,
  g: number,
  b: number
): [number, number, number] {
  if (y1024 < 410 || y1024 > 450) return [r, g, b];

  const distL = Math.hypot(x1024 - 412.0, y1024 - 430.0);
  const distR = Math.hypot(x1024 - 609.2, y1024 - 430.8);
  const dist = Math.min(distL, distR);
  const maxRad = 24.8;
  if (dist >= maxRad) return [r, g, b];

  // Preserve crisp top-right white specular catchlights
  const glintDistL = Math.hypot(x1024 - 423.5, y1024 - 420.5);
  const glintDistR = Math.hypot(x1024 - 620.8, y1024 - 421.0);
  if (Math.min(glintDistL, glintDistR) < 4.3) return [r, g, b];

  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const warmth = r - b;

  // Exclude deep black pupil center, bright white sclera/catchlights, and warm eyelid skin
  if (luma < 14 || luma > 162 || warmth > 28) return [r, g, b];
  if (dist < 8.0 && luma < 24) return [r, g, b];

  const normL = Math.max(0, Math.min(1, (luma - 14) / 140));
  const radialT = Math.min(1, dist / maxRad);

  // Distinct dark charcoal-slate outer limbal ring matching the reference eye photo + subtle inner iris depth
  const limbalShade =
    radialT > 0.60 ? Math.max(0.42, 1 - ((radialT - 0.60) / 0.40) * 0.58) : 1.0;
  const lowerBounce = y1024 > 432 ? 1.06 : 0.92;
  const shade = limbalShade * lowerBounce;

  // Photo-matched deep smoky slate grey-green ("серо-зелёные"): low-chroma dark smoky grey with subtle olive-sage green lead
  const targetR = (33 + Math.pow(normL, 0.88) * 42) * shade;
  const targetG = (41 + Math.pow(normL, 0.86) * 49) * shade;
  const targetB = (35 + Math.pow(normL, 0.89) * 43) * shade;

  // Smoothly feather blend weight near outer iris rim, pupil edge, and warm skin threshold
  const rimFeather = dist > 21.2 ? Math.max(0, 1 - (dist - 21.2) / (maxRad - 21.2)) : 1;
  const skinFeather = warmth > 19 ? Math.max(0, 1 - (warmth - 19) / 9) : 1;
  const pupilFeather = luma < 22 ? Math.max(0, (luma - 14) / 8) : 1;
  const blend = Math.min(0.88, rimFeather * skinFeather * pupilFeather * 0.88);

  return [
    Math.max(0, Math.min(255, Math.round(r * (1 - blend) + targetR * blend))),
    Math.max(0, Math.min(255, Math.round(g * (1 - blend) + targetG * blend))),
    Math.max(0, Math.min(255, Math.round(b * (1 - blend) + targetB * blend))),
  ];
}

/**
 * Evaluates whether a 1024-space pixel belongs to smooth facial/neck skin [0..1]
 * while strictly protecting eyes, eyebrows, lips, nostrils, hair, Mom's beauty mark, and clothing
 * so noise-free skin smoothing produces an even-toned porcelain Pixar finish without blurring crisp facial features.
 */
export function computeSmoothSkinMaskWeight(
  x1024: number,
  y1024: number,
  r: number,
  g: number,
  b: number,
  isPapa: boolean
): number {
  const maxNeckY = isPapa ? 888 : 895;
  if (y1024 < 185 || y1024 > maxNeckY) return 0;

  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const warmth = r - b;
  // Genuine skin chromaticity guard (excludes dark hair, white sclera, neutral grey/blue/pink T-shirts)
  if (luma < 68 || luma > 246 || warmth < 14 || r < g - 4) {
    return 0;
  }

  let mask = 1.0;

  const ellipseProtect = (
    px: number,
    py: number,
    cx: number,
    cy: number,
    rx: number,
    ry: number
  ): number => {
    const nx = (px - cx) / rx;
    const ny = (py - cy) / ry;
    const d = Math.hypot(nx, ny);
    if (d <= 0.72) return 0;
    if (d >= 1.0) return 1;
    return smoothstep01(0.72, 1.0, d);
  };

  // 1. Protect eyes (irises, catchlights, eyelashes, eyelid rims)
  const eyeY = isPapa ? 430 : 420.5;
  const eyeLx = isPapa ? 412 : 402.5;
  const eyeRx = isPapa ? 609 : 615.0;
  const eyeHalfW = isPapa ? 66 : 62;
  const eyeHalfH = isPapa ? 35 : 31;
  mask *= ellipseProtect(x1024, y1024, eyeLx, eyeY, eyeHalfW, eyeHalfH);
  mask *= ellipseProtect(x1024, y1024, eyeRx, eyeY, eyeHalfW, eyeHalfH);

  // 2. Protect eyebrow arches & hairs
  const browY = isPapa ? 364 : 356;
  const browLx = isPapa ? 388 : 396;
  const browRx = isPapa ? 636 : 626;
  mask *= ellipseProtect(x1024, y1024, browLx, browY, 88, 29);
  mask *= ellipseProtect(x1024, y1024, browRx, browY, 88, 29);

  // 3. Protect lips, mouth corners, and nostril creases
  const mouthY = isPapa ? 656 : 620;
  mask *= ellipseProtect(x1024, y1024, 512, mouthY, 88, isPapa ? 28 : 34);
  mask *= ellipseProtect(x1024, y1024, 512, isPapa ? 548 : 532, 42, 22);

  // 4. Protect Dad's & Mom's signature beauty marks ("родинки") + Mom's pearl necklace & gold pendant + jaw oval rim
  if (isPapa) {
    const papaMoleDist = Math.hypot(x1024 - 352.0, y1024 - 594.0);
    if (papaMoleDist < 11.5) {
      mask *= smoothstep01(6.8, 11.5, papaMoleDist);
    }
  } else {
    const moleDist = Math.hypot(x1024 - 445.5, y1024 - 711.8);
    if (moleDist < 12.5) {
      mask *= smoothstep01(6.5, 12.5, moleDist);
    }

    // Strictly protect Mom's pearl necklace chain & gold charm so beads NEVER blur into neck skin
    const absDx = Math.abs(x1024 - 512);
    if (absDx <= 172 && y1024 >= 785 && y1024 <= 952) {
      const pearlChainY = 904.5 - Math.pow(Math.min(1, absDx / 160), 2.45) * 74;
      const distFromChain = Math.abs(y1024 - pearlChainY);
      if (distFromChain < 15.0) {
        mask *= smoothstep01(8.0, 15.0, distFromChain);
      }
      const distFromPendant = Math.hypot((x1024 - 512) / 17.5, (y1024 - 924) / 24.0);
      if (distFromPendant < 1.0) {
        mask *= smoothstep01(0.55, 1.0, distFromPendant);
      }
    }

    // Keep outer jawline rim crisp so skin denoising never softens Mom's sculpted face oval contour
    if (absDx > 142 && y1024 > 540 && y1024 < 745) {
      const rimFeather = Math.max(0.22, 1 - (absDx - 142) / 48);
      mask *= rimFeather;
    }
  }

  return Math.max(0, Math.min(1, mask));
}

/**
 * Mom's baby-blue T-shirt ribbed scoop-crew collar curve in 1024-space:
 * sits 18px cleanly below the gold pendant bottom (y=942) at center (960) and sweeps smoothly
 * up around the base of her neck to meet her upper shoulder contour (y=846) at absDx = 186.
 */
export function computeMamaCollarCenterY(absDx: number): number {
  const t = Math.min(1, Math.max(0, absDx) / 186);
  return 960 - Math.pow(t, 1.88) * 114;
}

/**
 * Mom's graceful anatomical upper-shoulder & rounded deltoid contour in 1024-space ("форма плеч"):
 * seamlessly joins her collar at (absDx = 186, y = 846), slopes gently outward along her collarbone,
 * and rounds smoothly over her deltoid cap / upper T-shirt sleeves out to absDx = 444.
 */
export function computeMamaShoulderTopY(absDx: number): number {
  const clampedX = Math.max(186, absDx);
  const u = Math.min(1, (clampedX - 186) / (444 - 186));
  const clavicleSlope = 846 + u * 30;
  const deltoidT = Math.max(0, (clampedX - 304) / (444 - 304));
  const deltoidRoll = Math.pow(deltoidT, 2.35) * 108;
  return clavicleSlope + deltoidRoll;
}

/**
 * Clean outer hair contour in 1024-space for Mom's long brunette hair tucked smoothly behind her back:
 * preserves 100% of her hair framing her face & jaw (y <= 665), then tapers smoothly slightly inward
 * behind her neck & upper shoulders so detached side whiskers and outward-flaring shoulder curls are gone.
 */
export function computeMamaTuckedHairMaxAbsDx(y1024: number): number {
  if (y1024 <= 665) return 512;
  const t = Math.min(1, (y1024 - 665) / (860 - 665));
  const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
  return 306 - ease * 58;
}

export interface MamaTuckedShirtSilhouetteSample {
  /** True when the pixel lies inside Mom's full drawn blue T-shirt (chest + full rounded shoulders + bust). */
  insideShirt: boolean;
  /** Smooth 0..1 anti-aliased opacity for the outer shoulder top rim & rounded lower bust hem. */
  outerAlpha: number;
  /** Smooth 0..1 blend weight for the shirt over the neck/collar & behind-shoulder hair seam. */
  shirtBlendWeight: number;
  /** Signed vertical distance below the upper shoulder top line (positive inside shoulder, negative above). */
  distBelowShoulderTop: number;
  /** Smooth 0..1 mask for the behind-shoulder 3D occlusion shadow cast onto hair right above her shoulder rim. */
  hairBehindShoulderShadow: number;
  /** Smooth 0..1 opacity multiplier [1 inside tucked hair -> 0 outside] to cleanly trim flared hair tips above shoulders. */
  tuckedHairAlpha: number;
}

/**
 * Evaluates Mom's complete tucked-hair + drawn full-shoulder blue T-shirt silhouette at (x1024, y1024).
 */
export function evaluateMamaTuckedShirtSilhouette(
  x1024: number,
  y1024: number
): MamaTuckedShirtSilhouetteSample {
  const absDx = Math.abs(x1024 - 512);
  const collarY = computeMamaCollarCenterY(absDx);
  const shoulderTopY = computeMamaShoulderTopY(absDx);
  const topBoundaryY = absDx < 186 ? collarY : shoulderTopY;
  const distBelowTop = y1024 - topBoundaryY;
  const distBelowShoulderTop = y1024 - shoulderTopY;

  // Lower rounded portrait bust capsule aligned vertically to Dad's bust bottom (1082 - 35 === 1072 - 25)
  const bustRx = 446;
  const bustStartY = 944;
  const bustRy = 138;
  let bustDist = 0;
  if (y1024 > bustStartY) {
    const bx = absDx / bustRx;
    const by = (y1024 - bustStartY) / bustRy;
    bustDist = Math.pow(bx, 3.0) + Math.pow(by, 2.2);
  } else if (absDx >= bustRx) {
    bustDist = 2.0;
  }

  // Smooth anti-aliased bottom bust rim (2.5px feather)
  const bottomAlpha =
    bustDist >= 1.0
      ? 0
      : bustDist > 0.955
        ? Math.max(0, Math.min(1, (1.0 - bustDist) / 0.045))
        : 1;

  // Smooth anti-aliased upper shoulder outer contour (for absDx >= 186)
  const topEdgeAlpha =
    absDx >= 186
      ? distBelowShoulderTop <= -1.8
        ? 0
        : distBelowShoulderTop >= 1.8
          ? 1
          : smoothstep01(-1.8, 1.8, distBelowShoulderTop)
      : distBelowTop <= -1.4
        ? 0
        : distBelowTop >= 1.2
          ? 1
          : smoothstep01(-1.4, 1.2, distBelowTop);

  const insideShirt = distBelowTop >= -1.8 && bustDist < 1.0 && absDx < bustRx;
  const outerAlpha = insideShirt ? Math.min(bottomAlpha, absDx >= 186 ? topEdgeAlpha : 1) : 0;
  const shirtBlendWeight = insideShirt ? Math.min(bottomAlpha, topEdgeAlpha) : 0;

  // Subtle 3D occlusion shadow on hair pixels 0..16px directly above the blue shoulder rim
  let hairBehindShoulderShadow = 0;
  if (absDx >= 176 && absDx <= 300 && distBelowShoulderTop < 0 && distBelowShoulderTop >= -16) {
    const prox = 1 - Math.abs(distBelowShoulderTop) / 16;
    hairBehindShoulderShadow = prox * prox * 0.28;
  }

  // Smoothly trim flared outward hair curls / detached whiskers so hair tucks cleanly behind her back
  let tuckedHairAlpha = 1;
  if (y1024 > 665) {
    const maxHairX = computeMamaTuckedHairMaxAbsDx(y1024);
    if (absDx >= maxHairX + 2.0) {
      tuckedHairAlpha = 0;
    } else if (absDx > maxHairX - 3.0) {
      tuckedHairAlpha = 1 - smoothstep01(maxHairX - 3.0, maxHairX + 2.0, absDx);
    }
  }

  return {
    insideShirt,
    outerAlpha,
    shirtBlendWeight,
    distBelowShoulderTop,
    hairBehindShoulderShadow,
    tuckedHairAlpha,
  };
}

/**
 * Computes crisp masks [0..1] in 1024-space for Mom's pearl necklace chain, gold charm pendant,
 * and subtle 3D ambient drop shadow cast onto her collarbone/chest skin right below them.
 */
export function computeMamaNecklaceAndPendantMask(
  x1024: number,
  y1024: number
): { pearlMask: number; pendantMask: number; dropShadowMask: number } {
  const absDx = Math.abs(x1024 - 512);
  if (absDx > 168 || y1024 < 785 || y1024 > 954) {
    return { pearlMask: 0, pendantMask: 0, dropShadowMask: 0 };
  }

  const pearlChainY = 904.5 - Math.pow(Math.min(1, absDx / 160), 2.45) * 74;
  const chainDist = Math.abs(y1024 - pearlChainY);
  const pearlMask = chainDist < 6.8 ? 1 - smoothstep01(3.2, 6.8, chainDist) : 0;

  const pendantDist = Math.hypot((x1024 - 512) / 10.5, (y1024 - 924) / 16.5);
  const pendantMask = pendantDist < 1.0 ? 1 - smoothstep01(0.62, 1.0, pendantDist) : 0;

  // Ambient occlusion shadow 3..9px directly below the pearls and pendant
  const dyBelowChain = y1024 - pearlChainY;
  const chainDrop =
    dyBelowChain > 2.8 && dyBelowChain < 9.8
      ? Math.sin(((dyBelowChain - 2.8) / 7.0) * Math.PI) * 0.72
      : 0;
  const pendShadowDist = Math.hypot((x1024 - 512) / 12.0, (y1024 - 928) / 18.0);
  const pendantDrop =
    y1024 > 916 && pendShadowDist >= 0.78 && pendShadowDist < 1.25
      ? Math.sin(((pendShadowDist - 0.78) / 0.47) * Math.PI) * 0.68
      : 0;

  return {
    pearlMask,
    pendantMask,
    dropShadowMask: Math.max(chainDrop, pendantDrop),
  };
}

/**
 * Computes photorealistic 3D cotton jersey T-shirt RGB & luma for Mom's pastel baby-blue shirt,
 * with sculpted upper-shoulder studio softbox sheen, rounded deltoid & sleeve volume,
 * natural chest drape folds, ribbed scoop-crew collar stitch definition, and heather cotton knit grain.
 */
export function computeMama3DBabyBlueShirtPixel(
  x1024: number,
  y1024: number,
  origLuma: number,
  hasShirtDetail: boolean
): { r: number; g: number; b: number; luma: number } {
  const dx = x1024 - 512;
  const absDx = Math.abs(dx);
  const collarY = computeMamaCollarCenterY(absDx);
  const shoulderTopY = computeMamaShoulderTopY(absDx);
  const distFromCollar = y1024 - collarY;
  const distBelowShoulder = y1024 - shoulderTopY;

  // Deterministic 2D woven cotton jersey heather grain (eliminates smooth vector/plastic look)
  const ix = Math.floor(x1024 * 0.9);
  const iy = Math.floor(y1024 * 0.9);
  const hashA = Math.sin(ix * 12.9898 + iy * 78.233) * 43758.5453;
  const hashB = Math.sin(Math.floor(x1024 * 0.35) * 39.346 + Math.floor(y1024 * 0.35) * 11.135) * 24634.6345;
  const cottonGrain = (hashA - Math.floor(hashA) - 0.5) * 10.5 + (hashB - Math.floor(hashB) - 0.5) * 7.5;
  const knitCourse = Math.sin(x1024 * 1.45) * 1.6 + Math.cos(y1024 * 1.65) * 1.3;

  // 1. Natural anatomical 3D torso wrap + diagonal collarbone & shoulder tension creases matching Dad's cotton T-shirt
  const horizWrap = Math.max(0, 1 - Math.pow(absDx / 435, 1.85));
  const verticalDepth = Math.max(0, Math.min(1, (y1024 - 846) / 235));

  const crease1 =
    Math.exp(-Math.pow((x1024 - 358 + (y1024 - 915) * 0.68) / 15, 2)) *
    Math.exp(-Math.pow((y1024 - 965) / 58, 2)) *
    -19;
  const crease2 =
    Math.exp(-Math.pow((x1024 - 666 - (y1024 - 915) * 0.68) / 15, 2)) *
    Math.exp(-Math.pow((y1024 - 965) / 58, 2)) *
    -19;
  const ridge1 =
    Math.exp(-Math.pow((x1024 - 376 + (y1024 - 915) * 0.68) / 18, 2)) *
    Math.exp(-Math.pow((y1024 - 970) / 60, 2)) *
    13;
  const ridge2 =
    Math.exp(-Math.pow((x1024 - 648 - (y1024 - 915) * 0.68) / 18, 2)) *
    Math.exp(-Math.pow((y1024 - 970) / 60, 2)) *
    13;
  const centerDrapeFold =
    Math.sin((dx - 14) * 0.042 + (y1024 - 945) * 0.024) * 4.8 * Math.max(0, 1 - absDx / 270);
  const collarboneHollow =
    Math.exp(-Math.pow((absDx - 128) / 54, 2)) *
    Math.exp(-Math.pow((y1024 - 938) / 36, 2)) *
    -11.5;

  // 2. Sculpted 3D shoulder cap & sleeve anatomy ("что было видно форму плеч"):
  //    - Upward-facing collarbone/trapezius softbox studio sheen along upper shoulder contour
  //    - Gentle rounded 3D Fresnel roll-off along the very top silhouette rim (0..6px)
  //    - Subtle front-shoulder/armpit indentation separating torso chest from rounded upper sleeves
  //    - Rounded deltoid highlight + cylindrical outer-sleeve shading with soft pastel sky rim bounce
  let shoulderSculpt = 0;
  if (absDx >= 176 && distBelowShoulder >= -2) {
    const xRamp = smoothstep01(176, 212, absDx);
    if (distBelowShoulder >= 0 && distBelowShoulder < 64) {
      const topSheen = Math.exp(-Math.pow((distBelowShoulder - 15) / 22, 2)) * 24;
      const topFresnelEdge = distBelowShoulder < 5.5 ? -8.5 * (1 - distBelowShoulder / 5.5) : 0;
      const outerTaper = 1 - smoothstep01(340, 438, absDx) * 0.52;
      shoulderSculpt += (topSheen * outerTaper + topFresnelEdge) * xRamp;
    }

    // Gentle anatomical torso-to-sleeve seam shadow near front armpit/shoulder fold
    const sleeveFold =
      Math.exp(-Math.pow((absDx - 324 - Math.max(0, y1024 - 930) * 0.14) / 24, 2)) *
      Math.exp(-Math.pow((y1024 - 995) / 62, 2)) *
      -15.5;
    // Soft rounded 3D deltoid dome highlight on upper outer shoulder
    const deltoidDome =
      Math.exp(-Math.pow((absDx - 368) / 36, 2)) *
      Math.exp(-Math.pow((y1024 - 934) / 44, 2)) *
      16.5;
    // Cylindrical outer-arm falloff + subtle pastel daylight rim lift near outermost sleeve contour
    const outerSleeveShade = -smoothstep01(368, 438, absDx) * 24;
    const outerRimBounce =
      absDx >= 404 && absDx <= 438
        ? Math.sin(((absDx - 404) / 34) * Math.PI) * 9.5 * (1 - smoothstep01(975, 1020, y1024) * 0.5)
        : 0;

    shoulderSculpt += (sleeveFold + deltoidDome + outerSleeveShade + outerRimBounce) * xRamp;
  }

  let fabricLuma =
    74 +
    horizWrap * 56 * (1 - verticalDepth * 0.2) +
    crease1 +
    crease2 +
    ridge1 +
    ridge2 +
    centerDrapeFold +
    collarboneHollow +
    shoulderSculpt +
    cottonGrain +
    knitCourse;

  if (hasShirtDetail) {
    const mod = Math.max(-14, Math.min(14, (origLuma - 28) * 0.42));
    fabricLuma += mod;
  }

  // 3. Plump 3D ribbed knit scoop-crew collar trim + crisp double-stitched recessed collar seam
  //    sweeping smoothly around the neck and blending cleanly into the upper shoulder seam at absDx = 196
  if (distFromCollar >= -1.2 && distFromCollar <= 15.0 && absDx < 198) {
    const ribEdgeFade = absDx > 178 ? Math.max(0, 1 - (absDx - 178) / 20) : 1;
    const ribPhase = Math.max(0, Math.min(1, distFromCollar / 15.0));
    const ribArch = Math.sin(ribPhase * Math.PI);
    const ribStitch = Math.sin(x1024 * 1.38) * 6.0 * (0.4 + 0.6 * ribArch);
    const innerRimShadow = ribPhase < 0.14 ? -12 * (1 - ribPhase / 0.14) : 0;
    const outerSeamTrench = ribPhase > 0.76 ? -25 * ((ribPhase - 0.76) / 0.24) : 0;
    fabricLuma += (ribArch * 24 + ribStitch + innerRimShadow + outerSeamTrench) * ribEdgeFade;
  } else if (distFromCollar > 15.0 && distFromCollar <= 23.5 && absDx < 198) {
    const ribEdgeFade = absDx > 178 ? Math.max(0, 1 - (absDx - 178) / 20) : 1;
    const belowT = (distFromCollar - 15.0) / 8.5;
    fabricLuma -= Math.sin(belowT * Math.PI) * 15.5 * ribEdgeFade;
  }

  // Map across rich crisp 3D blue cotton range ("синяя футболка") pairing harmoniously with Dad's pink T-shirt
  const tBlue = Math.max(0, Math.min(1, (fabricLuma - 38) / 130));
  const r = Math.round(44 + tBlue * 144);
  const g = Math.round(106 + tBlue * 116);
  const b = Math.round(184 + tBlue * 68);

  return { r, g, b, luma: fabricLuma };
}

/**
 * Enhances the genuine 3D Pixar pastel baby-blue cotton T-shirt pixels on Mom's portrait
 * so the blue tone pairs richly with Dad's pink T-shirt against the pastel cloud wallpaper
 * while preserving 100% of the real 3D fabric folds, ribbed collar knit, and soft studio shading.
 */
export function enhanceMamaRealBlueShirtPixel(
  r: number,
  g: number,
  b: number
): [number, number, number] {
  const coolness = b - r;
  if (coolness < 5) return [r, g, b];
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  // Smooth blend weight ramps from 0 at coolness=5 to 1 at coolness>=16 (never touches warm skin, pearls, or brown hair)
  const w = Math.max(0, Math.min(1, (coolness - 5) / 11));
  // Preserve full 3D fold contrast across luma range 95..225 mapped into rich pastel sky-blue (#4D95DC -> #78B9F2 -> #BDE0FC)
  const t = Math.max(0, Math.min(1, (luma - 95) / 130));
  const targetR = 72 + t * 112;
  const targetG = 140 + t * 84;
  const targetB = 208 + t * 44;

  return [
    Math.max(0, Math.min(255, Math.round(r * (1 - w * 0.82) + targetR * (w * 0.82)))),
    Math.max(0, Math.min(255, Math.round(g * (1 - w * 0.82) + targetG * (w * 0.82)))),
    Math.max(0, Math.min(255, Math.round(b * (1 - w * 0.82) + targetB * (w * 0.82)))),
  ];
}

/**
 * Subtly deepens Mom's dark brunette hair ("волосы у мамы чуть-чуть темнее") into a richer
 * cool-espresso tone matching her real photo while strictly preserving her face, eyes, eyebrows,
 * ears, neck skin, pearl necklace, and baby-blue T-shirt untouched.
 */
export function darkenMamaHairPixel(
  x1024: number,
  y1024: number,
  rawR: number,
  rawG: number,
  rawB: number,
  curR: number,
  curG: number,
  curB: number
): [number, number, number] {
  if (y1024 > 855) return [curR, curG, curB];

  // Strictly exclude baby-blue T-shirt and bright white/pale neutral pixels
  const rawLuma = 0.299 * rawR + 0.587 * rawG + 0.114 * rawB;
  const rawWarmth = rawR - rawB;
  if (rawB - rawR >= 5 || rawLuma >= 182 || rawWarmth >= 44) {
    return [curR, curG, curB];
  }

  // Strictly protect inner face oval (eyebrows, eyes, eyelashes, nostrils, lips, mole, neck)
  const absDx = Math.abs(x1024 - 512);
  if (y1024 >= 268 && y1024 <= 778 && absDx < 178) {
    return [curR, curG, curB];
  }
  // Protect upper forehead skin border smoothly
  if (y1024 >= 238 && y1024 < 268 && absDx < 158) {
    return [curR, curG, curB];
  }

  // Protect warm rosy ears & outer cheek/jaw skin (y1024 440..660, absDx 170..235)
  const nearEarOrCheek = y1024 >= 435 && y1024 <= 665 && absDx < 238;
  const isPureCrown = y1024 < 238;
  const maxHairLuma = isPureCrown ? 178 : nearEarOrCheek ? 124 : 162;
  const maxHairWarmth = nearEarOrCheek ? 34 : 42;
  if (rawLuma >= maxHairLuma || rawWarmth >= maxHairWarmth) {
    return [curR, curG, curB];
  }

  // Smooth feather near luma & warmth boundaries so hairline edges & glossy highlights stay 100% silky
  const lumaFeatherStart = maxHairLuma - 46;
  const lumaWeight =
    rawLuma <= lumaFeatherStart
      ? 1
      : Math.max(0, 1 - (rawLuma - lumaFeatherStart) / 46);
  const warmFeatherStart = maxHairWarmth - 10;
  const warmWeight =
    rawWarmth <= warmFeatherStart
      ? 1
      : Math.max(0, 1 - (rawWarmth - warmFeatherStart) / 10);
  const w = lumaWeight * warmWeight;
  if (w <= 0.01) return [curR, curG, curB];

  // Cohesive rich cool-espresso deepening anchored to raw pigment (removes lavender shadow washout while keeping glossy 3D sheen)
  const darkR = rawR * 0.67;
  const darkG = rawG * 0.69;
  const darkB = rawB * 0.73;

  return [
    Math.max(0, Math.min(255, Math.round(curR * (1 - w * 0.88) + darkR * (w * 0.88)))),
    Math.max(0, Math.min(255, Math.round(curG * (1 - w * 0.88) + darkG * (w * 0.88)))),
    Math.max(0, Math.min(255, Math.round(curB * (1 - w * 0.88) + darkB * (w * 0.88)))),
  ];
}

/**
 * Time-step independent critically-damped harmonic spring solver ("улучшенный физический движок"):
 * eliminates jitter and framerate dependence between 30fps software rendering, 60fps, and 120fps screens.
 */
export function stepDampedSpring(
  value: number,
  velocity: number,
  target: number,
  omega: number,
  dampingRatio: number,
  dtSec: number
): [number, number] {
  const safeDt = Math.min(0.035, Math.max(0.001, dtSec));
  const f = 1 + 2 * safeDt * dampingRatio * omega;
  const oo = omega * omega;
  const dtOo = safeDt * oo;
  const dt2Oo = safeDt * dtOo;
  const detInv = 1 / (f + dt2Oo);
  const nextVal = (f * value + safeDt * velocity + dt2Oo * target) * detInv;
  const nextVel = (velocity + dtOo * (target - value)) * detInv;
  return [nextVal, nextVel];
}

/**
 * Subtle organic eye-catchlight & gaze shift (in logical canvas px) aligned with stage choreography:
 * keeps eye sparkles lively as parents peek out, share a warm partner glance, focus before the snap, and celebrate.
 */
export function computeEyeGazeMicroOffset(
  stage: CharacterRigStage,
  stageElapsedSec: number,
  tSec: number,
  isPapa: boolean
): { dx: number; dy: number } {
  const sideSign = isPapa ? -1 : 1;
  if (stage === 'hidden') return { dx: 0, dy: 0 };
  if (stage === 'peeking') {
    const settle = smootherstep01(0.15, 0.9, stageElapsedSec);
    return {
      dx: -sideSign * (1 - settle) * 0.9 + Math.sin(tSec * 1.4) * 0.25,
      dy: -0.25 * settle,
    };
  }
  if (stage === 'smiling') {
    const glance = Math.sin(smootherstep01(0.08, 1.15, stageElapsedSec) * Math.PI);
    return {
      dx: -sideSign * glance * 0.95 + Math.sin(tSec * 1.6) * 0.22,
      dy: -0.35 - glance * 0.2,
    };
  }
  if (stage === 'snapping_ready') {
    return { dx: sideSign * 0.65, dy: -0.45 };
  }
  const impulse = stageElapsedSec < 0.35 ? Math.sin((stageElapsedSec / 0.35) * Math.PI) : 0;
  return { dx: 0, dy: -0.6 * impulse };
}

/**
 * Natural asymmetric human eyelid blink envelope [0..1] over a normalized blink window [0..1]:
 * fast gentle lid drop (0..0.34), brief natural closure dwell (0.34..0.44),
 * and soft organic opening release (0.44..1.00) with zero robotic shutter symmetry.
 */
export function computeHumanBlinkEnvelope(phase01: number): number {
  if (phase01 <= 0 || phase01 >= 1) return 0;
  if (phase01 < 0.34) {
    return smootherstep01(0, 0.34, phase01);
  }
  if (phase01 < 0.44) {
    return 1;
  }
  const openT = (phase01 - 0.44) / 0.56;
  return Math.max(0, Math.pow(1 - openT, 1.55));
}

/**
 * Computes silky, C2-continuous 60fps 3D character animation choreography targets for each stage.
 * Smoothly cross-fades pose & facial warmth across stage boundaries so there is zero stiff stare or velocity jump
 * when transitioning from 'peeking' to 'smiling', plus lively human partner nuance and Pixar snap anticipation.
 */
export function computeCharacterChoreographyTargets(
  stage: CharacterRigStage,
  tSec: number,
  stageElapsedSec: number,
  isPapa: boolean
): CharacterChoreographyTargets {
  const phaseOffset = isPapa ? 0 : 0.72;
  const sideSign = isPapa ? -1 : 1; // Papa peeks to the left (-1), Mama peeks to the right (+1)

  if (stage === 'hidden') {
    return {
      targetPeek: 0,
      targetYaw: -sideSign * 0.58,
      targetPitch: 0.20,
      targetTiltDeg: 0,
      targetBrowLift: 0,
      targetBounceY: 0,
      targetScaleX: 1,
      targetScaleY: 1,
      targetHandVis: 0,
      targetSmileWarmth: 0,
    };
  }

  // Silky organic breathing and fluid, unhurried micro-gaze motion
  const breathWave = Math.sin(tSec * 1.65 + phaseOffset);
  const microNod = Math.cos(tSec * 1.32 + phaseOffset * 1.25);
  const stageBlend = smootherstep01(0, 0.72, stageElapsedSec);

  const basePeekTilt = isPapa ? 10.2 : 7.6;
  const peekSteadyYaw = Math.sin(tSec * 1.5 + phaseOffset) * 0.14;
  const peekSteadyPitch = microNod * 0.10;
  const peekSteadyTilt =
    sideSign * basePeekTilt + Math.sin(tSec * 1.48 + phaseOffset) * 0.95;
  const peekSteadyBrow = 0.62 + 0.14 * Math.sin(tSec * 1.85 + phaseOffset);
  const peekSteadyBounceY = breathWave * 1.8;
  const peekSmileWarmth = 0.24 * smootherstep01(0.24, 1.12, stageElapsedSec);

  if (stage === 'peeking') {
    const lookTurn = smootherstep01(0.02, 0.84, stageElapsedSec);
    const gentleArc = Math.sin(smootherstep01(0, 0.90, stageElapsedSec) * Math.PI);
    const curYaw =
      -sideSign * (1 - lookTurn) * 0.66 +
      sideSign * gentleArc * 0.17 +
      peekSteadyYaw;
    const curPitch = -0.16 * (1 - lookTurn) + peekSteadyPitch;
    return {
      targetPeek: 1 + gentleArc * 0.022,
      targetYaw: curYaw,
      targetPitch: curPitch,
      targetTiltDeg:
        sideSign * (basePeekTilt + gentleArc * (isPapa ? 2.2 : 1.6)) +
        Math.sin(tSec * 1.48 + phaseOffset) * 0.95,
      targetBrowLift: peekSteadyBrow + gentleArc * 0.18,
      targetBounceY: -gentleArc * 2.9 + peekSteadyBounceY,
      targetScaleX: 1 - gentleArc * 0.012 + breathWave * 0.008,
      targetScaleY: 1 + gentleArc * 0.015 - breathWave * 0.008,
      targetHandVis: 0,
      targetSmileWarmth: peekSmileWarmth,
    };
  }

  if (stage === 'smiling') {
    // Seamless C2 cross-fade from warmed-up 'peeking' pose into affectionate shared 'smiling' pose over 0.72s
    const partnerStagger = isPapa ? 0 : 0.12;
    const adjustedElapsed = Math.max(0, stageElapsedSec - partnerStagger);
    const partnerGlance =
      Math.sin(smootherstep01(0.05, 1.22, adjustedElapsed) * Math.PI) * 0.46;
    const happyNod =
      Math.sin(smootherstep01(0.08, 0.98, adjustedElapsed) * Math.PI * 2) * 0.15;
    const baseSmileTilt = isPapa ? 9.0 : 6.6;

    const fullSmileYaw =
      -sideSign * partnerGlance + Math.sin(tSec * 1.62 + phaseOffset) * 0.14;
    const fullSmilePitch = -0.20 - happyNod + microNod * 0.11;
    const fullSmileTilt =
      sideSign * (baseSmileTilt - partnerGlance * 2.2) +
      Math.sin(tSec * 1.72 + phaseOffset) * 1.05;
    const fullSmileBrow = 0.84 + 0.14 * stageBlend;
    const fullSmileBounceY = -2.6 * stageBlend + Math.sin(tSec * 1.85 + phaseOffset) * 1.8;

    return {
      targetPeek: 1 + 0.032 * stageBlend,
      targetYaw: peekSteadyYaw * (1 - stageBlend) + fullSmileYaw * stageBlend,
      targetPitch: peekSteadyPitch * (1 - stageBlend) + fullSmilePitch * stageBlend,
      targetTiltDeg: peekSteadyTilt * (1 - stageBlend) + fullSmileTilt * stageBlend,
      targetBrowLift: peekSteadyBrow * (1 - stageBlend) + fullSmileBrow * stageBlend,
      targetBounceY: peekSteadyBounceY * (1 - stageBlend) + fullSmileBounceY * stageBlend,
      targetScaleX: 1 + (0.014 + breathWave * 0.006) * stageBlend + breathWave * 0.008 * (1 - stageBlend),
      targetScaleY: 1 - (0.011 + breathWave * 0.006) * stageBlend - breathWave * 0.008 * (1 - stageBlend),
      targetHandVis: 0,
      targetSmileWarmth: 0.24 * (1 - stageBlend) + 1.0 * stageBlend,
    };
  }

  if (stage === 'snapping_ready') {
    const pulse = Math.sin(tSec * 4.1);
    const coilBell = smootherstep01(0, 0.45, stageElapsedSec);
    return {
      targetPeek: 1.035,
      targetYaw: sideSign * 0.36 * coilBell + pulse * 0.06,
      targetPitch: 0.25 * coilBell + pulse * 0.035,
      targetTiltDeg: sideSign * (isPapa ? 6.4 : 4.8) + pulse * 0.72,
      targetBrowLift: 0.96 + 0.08 * coilBell,
      targetBounceY: 2.6 * coilBell + pulse * 0.65,
      targetScaleX: 1 + 0.020 * coilBell,
      targetScaleY: 1 - 0.018 * coilBell,
      targetHandVis: 1,
      targetSmileWarmth: 1.0,
    };
  }

  // stage === 'snapped'
  const snapImpulse =
    stageElapsedSec < 0.46
      ? Math.sin(smootherstep01(0, 0.46, stageElapsedSec) * Math.PI)
      : 0;
  const afterGroove = Math.sin(tSec * 2.6 + phaseOffset);
  return {
    targetPeek: 1.05,
    targetYaw: -sideSign * 0.34 * snapImpulse + afterGroove * 0.14,
    targetPitch: -0.44 * snapImpulse + microNod * 0.1,
    targetTiltDeg:
      sideSign * ((isPapa ? 10.6 : 7.8) + snapImpulse * (isPapa ? 4.0 : 3.0)) +
      afterGroove * 0.95,
    targetBrowLift: 1.0,
    targetBounceY: -snapImpulse * 9.0 + afterGroove * 1.6,
    targetScaleX: 1 - snapImpulse * 0.024,
    targetScaleY: 1 + snapImpulse * 0.030,
    targetHandVis: 1,
    targetSmileWarmth: 1.0,
  };
}

export interface VideoExportQualityTier {
  scale: number;
  width: number;
  height: number;
  fps: number;
  videoBitsPerSecond: number;
  label: string;
}

/**
 * Returns prioritized Full-HD (1080px) -> Retina-HD (720px) fixed-30fps video export tiers
 * with guaranteed even dimensions and strict 1:1 uniform aspect ratio (scaleX === scaleY).
 */
export function getVignetteVideoQualityTiers(
  logicalW: number,
  logicalH: number
): VideoExportQualityTier[] {
  const evenLWidth = logicalW % 2 === 0 ? logicalW : logicalW + 1;
  const evenLHeight = logicalH % 2 === 0 ? logicalH : logicalH + 1;
  return [
    {
      scale: 3,
      width: evenLWidth * 3, // 1080px Full-HD even vertical vignette
      height: evenLHeight * 3,
      fps: 30,
      videoBitsPerSecond: 8_000_000, // 8 Mbps studio master bitrate
      label: '3x Full-HD 30fps (8 Mbps)',
    },
    {
      scale: 2,
      width: evenLWidth * 2, // 720px Retina-HD even fallback for constrained hardware encoders
      height: evenLHeight * 2,
      fps: 30,
      videoBitsPerSecond: 6_000_000, // 6 Mbps crisp mobile bitrate
      label: '2x Retina-HD 30fps (6 Mbps)',
    },
  ];
}
