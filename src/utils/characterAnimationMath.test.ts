import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFaceDepthWeight,
  computeFacePerspectiveStripOffsets,
  computeHeadArticulationWeight,
  computeEyebrowVerticalOffset,
  computeEyeGazeMicroOffset,
  computeHumanBlinkEnvelope,
  computeMamaFacialSculptAdjustment,
  computeMamaCollarCenterY,
  computeMamaShoulderTopY,
  computeMamaTuckedHairMaxAbsDx,
  evaluateMamaTuckedShirtSilhouette,
  computeMamaNecklaceAndPendantMask,
  computeMama3DBabyBlueShirtPixel,
  enhanceMamaRealBlueShirtPixel,
  darkenMamaHairPixel,
  computePapaFacialSculptAdjustment,
  computeCharacterChoreographyTargets,
  computeSmoothSkinMaskWeight,
  computeSmoothSmileCurve,
  computeSmileOpticalWarpOffset,
  computeSmileExpressionBlendWeight,
  getVignetteVideoQualityTiers,
  recolorPapa3DIrisPixel,
  stepDampedSpring,
} from './characterAnimationMath';

test('computeSmoothSkinMaskWeight covers forehead/cheeks/neck skin while protecting eyes, brows, lips, beauty mark, and shirt', () => {
  // Smooth skin regions must get strong smoothing mask weight
  const mamaCheek = computeSmoothSkinMaskWeight(380, 520, 224, 184, 165, false);
  const papaForehead = computeSmoothSkinMaskWeight(512, 300, 212, 168, 148, true);
  assert.ok(mamaCheek > 0.9, `Mama cheek should be smoothed evenly, got ${mamaCheek}`);
  assert.ok(papaForehead > 0.9, `Papa forehead should be smoothed evenly, got ${papaForehead}`);

  // Protected features must NOT be blurred (weight = 0)
  assert.equal(computeSmoothSkinMaskWeight(412, 430, 180, 145, 130, true), 0, 'Papa iris/eye must be protected');
  assert.equal(computeSmoothSkinMaskWeight(406, 423, 180, 145, 130, false), 0, 'Mama iris/eye must be protected');
  assert.equal(computeSmoothSkinMaskWeight(398, 358, 140, 110, 95, false), 0, 'Mama eyebrow must be protected');
  assert.equal(computeSmoothSkinMaskWeight(512, 620, 200, 140, 132, false), 0, 'Lips must be protected');
  assert.equal(computeSmoothSkinMaskWeight(440.2, 710.8, 195, 150, 135, false), 0, 'Mama beauty mark must be protected');
  assert.equal(computeSmoothSkinMaskWeight(512, 904, 240, 215, 205, false), 0, 'Mama pearl necklace center must NEVER be smoothed');
  assert.equal(computeSmoothSkinMaskWeight(614, 881, 246, 225, 214, false), 0, 'Mama pearl necklace side must NEVER be smoothed');
  assert.equal(computeSmoothSkinMaskWeight(512, 926, 178, 120, 88, false), 0, 'Mama gold pendant must NEVER be smoothed');
  assert.equal(computeSmoothSkinMaskWeight(352.0, 594.0, 195, 150, 135, true), 0, 'Papa beauty mark must be protected');
  assert.equal(computeSmoothSkinMaskWeight(512, 920, 142, 193, 233, false), 0, 'Baby-blue T-shirt fabric must be excluded');
});

test('stepDampedSpring converges smoothly toward target without overshoot instability across dt values', () => {
  let val60 = 0;
  let vel60 = 0;
  for (let i = 0; i < 60; i++) {
    [val60, vel60] = stepDampedSpring(val60, vel60, 1, 10, 0.82, 1 / 60);
  }
  let val120 = 0;
  let vel120 = 0;
  for (let i = 0; i < 120; i++) {
    [val120, vel120] = stepDampedSpring(val120, vel120, 1, 10, 0.82, 1 / 120);
  }
  assert.ok(Math.abs(val60 - 1) < 0.02, `Expected 60fps convergence to 1, got ${val60}`);
  assert.ok(Math.abs(val60 - val120) < 0.02, 'Spring trajectory must remain consistent across 60fps and 120fps');

  const gazeSmile = computeEyeGazeMicroOffset('smiling', 0.5, 2.0, true);
  assert.ok(gazeSmile.dx > 0.5, 'Papa smiling gaze should glance softly inward toward partner');
});

test('computeFaceDepthWeight peaks at central nose bridge and drops to zero at borders', () => {
  const centerDepth = computeFaceDepthWeight(0.5, 0.59);
  const cheekDepth = computeFaceDepthWeight(0.38, 0.60);
  const edgeDepth = computeFaceDepthWeight(0.05, 0.1);

  assert.ok(centerDepth > 0.9, `Expected high center depth, got ${centerDepth}`);
  assert.ok(centerDepth > cheekDepth, 'Nose bridge should have higher depth than outer cheek');
  assert.equal(edgeDepth, 0, 'Outer border should have zero parallax distortion');
});

test('computeHeadArticulationWeight keeps head mobile and shoulders grounded', () => {
  assert.equal(computeHeadArticulationWeight(0.35), 1);
  assert.equal(computeHeadArticulationWeight(0.78), 1);
  const midNeck = computeHeadArticulationWeight(0.87);
  assert.ok(midNeck > 0.2 && midNeck < 0.9);
  assert.equal(computeHeadArticulationWeight(0.97), 0.15);
});

test('computeEyebrowVerticalOffset lifts eyebrow region without affecting mouth', () => {
  const browOffset = computeEyebrowVerticalOffset(0.365, 0.438, 1.0, true);
  const mamaBrowOffset = computeEyebrowVerticalOffset(0.365, 0.352, 1.0, false);
  const mouthOffset = computeEyebrowVerticalOffset(0.5, 0.76, 1.0, true);
  assert.ok(browOffset > 1.5, `Expected positive brow lift offset, got ${browOffset}`);
  assert.ok(mamaBrowOffset > 1.5, `Expected positive Mama brow lift offset, got ${mamaBrowOffset}`);
  assert.equal(mouthOffset, 0);
});

test('computeMamaFacialSculptAdjustment symmetrically sculpts sleek part, straighter fuller brows, wingless almond eyes, soft full cheeks, beauty mark, and warm smile', () => {
  const browCalm = computeMamaFacialSculptAdjustment(372, 352, 0.04);
  const browSmile = computeMamaFacialSculptAdjustment(372, 352, 1.0);
  const rightBrowCalm = computeMamaFacialSculptAdjustment(652, 352, 0.04);
  assert.ok(browCalm.srcOffsetY < -1.8, 'Calm brow arch peak should ease downward into Mom straighter shape');
  assert.ok(browSmile.srcOffsetY > browCalm.srcOffsetY, 'Smile should gently lift brows from relaxed baseline');
  assert.ok(Math.abs(browCalm.srcOffsetY - rightBrowCalm.srcOffsetY) < 0.05);
  assert.ok(browCalm.browSableDepth > 0.5, 'Brow arch should receive rich sable depth');

  const partCenter = computeMamaFacialSculptAdjustment(520, 212, 0.5);
  assert.ok(partCenter.partGrooveSmooth > 0.75, 'Center hair part V-notch & grooves should smooth cleanly');
  assert.ok(partCenter.hairEspressoDepth > 0.9, 'Upper crown hair should receive deep dark espresso brunette tone');

  const wingL = computeMamaFacialSculptAdjustment(343, 421, 0.04);
  const wingR = computeMamaFacialSculptAdjustment(679, 421, 0.04);
  assert.ok(wingL.eyelinerWingSoften > 0.8 && wingR.eyelinerWingSoften > 0.8, 'Protruding cat-eye eyeliner wings should soften symmetrically');

  const noseTip = computeMamaFacialSculptAdjustment(512, 538, 0.8);
  const noseLeftSide = computeMamaFacialSculptAdjustment(487, 476, 0.8);
  const noseRightSide = computeMamaFacialSculptAdjustment(537, 476, 0.8);
  assert.ok(noseTip.srcOffsetY > 1.8, 'Nose tip should subtly refine');
  assert.ok(noseLeftSide.srcOffsetX < -1.0 && noseRightSide.srcOffsetX > 1.0, 'Nose bridge should slenderize symmetrically');

  const mole = computeMamaFacialSculptAdjustment(440.2, 710.8, 0.8);
  assert.ok(mole.beautyMarkCore > 0.85, 'Mama signature beauty mark (родинка) should have strong core pigment');

  const calmLeftCorner = computeMamaFacialSculptAdjustment(422, 620, 0.04);
  const leftCorner = computeMamaFacialSculptAdjustment(422, 620, 1.0);
  const rightCorner = computeMamaFacialSculptAdjustment(602, 620, 1.0);
  assert.ok(calmLeftCorner.srcOffsetY > 2.5, 'Even calm expression should carry Mom gentle warm corner upturn');
  assert.ok(leftCorner.srcOffsetY > 7.5 && rightCorner.srcOffsetY > 7.5, 'Smile corners should lift warmly');
  assert.ok(Math.abs(leftCorner.srcOffsetX + rightCorner.srcOffsetX) < 0.05, 'Smile corners must widen symmetrically');

  const irisWarm = computeMamaFacialSculptAdjustment(405.1, 405, 1.0);
  assert.ok(irisWarm.irisWarmth > 0.5, 'Iris rim should gain warm chestnut glow');

  const crease = computeMamaFacialSculptAdjustment(414, 604, 1.0);
  assert.ok(crease.creaseSoften > 0.7, 'Smile corner crease shadow should soften cleanly');

  const leftCheek = computeMamaFacialSculptAdjustment(360, 568, 1.0);
  const rightCheek = computeMamaFacialSculptAdjustment(664, 568, 1.0);
  assert.ok(leftCheek.srcOffsetX > 1.5 && rightCheek.srcOffsetX < -1.5, 'Mid cheeks should gently round outward for soft full cheeks');
  assert.equal(leftCheek.cheekHollowShadow, 0, 'Cheek hollowing must stay zero so cheeks stay soft and full');
});

test('Mom necklace masks, collar clearance, and 3D baby-blue T-shirt produce crisp jewelry contours and rich cotton fold contrast', () => {
  const collarCenter = computeMamaCollarCenterY(0);
  assert.ok(collarCenter >= 960, `Collar must sit cleanly below gold pendant bottom (942), got ${collarCenter}`);

  const pearl = computeMamaNecklaceAndPendantMask(512, 904.5);
  const pendant = computeMamaNecklaceAndPendantMask(512, 924);
  const dropBelow = computeMamaNecklaceAndPendantMask(512, 910.5);
  assert.ok(pearl.pearlMask > 0.9);
  assert.ok(pendant.pendantMask > 0.9);
  assert.ok(dropBelow.dropShadowMask > 0.5);

  const collarTop = computeMama3DBabyBlueShirtPixel(512, collarCenter + 8, 28, false);
  const collarSeam = computeMama3DBabyBlueShirtPixel(512, collarCenter + 17, 28, false);
  assert.ok(collarTop.luma - collarSeam.luma > 25, 'Ribbed collar arch must contrast sharply with recessed collar seam');

  let minShirtLuma = 255;
  let maxShirtLuma = 0;
  for (let y = 920; y <= 1045; y += 8) {
    for (let x = 220; x <= 804; x += 12) {
      const px = computeMama3DBabyBlueShirtPixel(x, y, 28, true);
      assert.ok(px.b > px.g && px.g > px.r, 'T-shirt palette must stay clean pastel baby-blue');
      minShirtLuma = Math.min(minShirtLuma, px.luma);
      maxShirtLuma = Math.max(maxShirtLuma, px.luma);
    }
  }
  assert.ok(maxShirtLuma - minShirtLuma > 55, `Expected rich 3D cotton fold range >= 55, got ${maxShirtLuma - minShirtLuma}`);
});

test('Mom tucked-behind-back hair contour and full-shoulder blue T-shirt silhouette keep shoulders clean and unobstructed', () => {
  // Collar meets upper shoulder contour seamlessly at absDx = 186
  assert.ok(
    Math.abs(computeMamaCollarCenterY(186) - computeMamaShoulderTopY(186)) < 0.01,
    'Collar curve must join upper shoulder line smoothly at absDx=186'
  );

  // Shoulder top line slopes monotonically downward from neck to outer deltoid sleeve
  let prevY = computeMamaShoulderTopY(186);
  for (let absDx = 200; absDx <= 436; absDx += 16) {
    const curY = computeMamaShoulderTopY(absDx);
    assert.ok(curY > prevY, `Shoulder top must slope smoothly down at absDx=${absDx}`);
    prevY = curY;
  }

  // Tucked hair preserves full hair beside face/jaw (y <= 665) and tapers behind shoulders (y = 855)
  assert.equal(computeMamaTuckedHairMaxAbsDx(600), 512);
  assert.ok(computeMamaTuckedHairMaxAbsDx(855) <= 252, 'Hair must tuck cleanly behind inner/mid shoulders');

  // Former protruding hair curls over shoulders (absDx=260, y=872 and absDx=330, y=885) are now 100% solid blue T-shirt
  const innerShoulder = evaluateMamaTuckedShirtSilhouette(512 - 260, 872);
  const outerShoulder = evaluateMamaTuckedShirtSilhouette(512 + 370, 920);
  assert.equal(innerShoulder.insideShirt, true);
  assert.equal(innerShoulder.shirtBlendWeight, 1);
  assert.equal(outerShoulder.insideShirt, true);
  assert.equal(outerShoulder.outerAlpha, 1);

  // Flared stray whisker above outer shoulder (absDx=318, y=830) is trimmed cleanly to alpha 0
  const strayWhisker = evaluateMamaTuckedShirtSilhouette(512 + 318, 830);
  assert.equal(strayWhisker.insideShirt, false);
  assert.equal(strayWhisker.tuckedHairAlpha, 0);

  // Hair directly above the inner shoulder rim receives a subtle behind-shoulder 3D occlusion shadow
  const behindShoulderHair = evaluateMamaTuckedShirtSilhouette(512 - 220, computeMamaShoulderTopY(220) - 4);
  assert.equal(behindShoulderHair.insideShirt, false);
  assert.ok(behindShoulderHair.hairBehindShoulderShadow > 0.12);

  // Upper shoulder receives studio softbox sheen brighter than outer deltoid shadow rolloff
  const shoulderTopLight = computeMama3DBabyBlueShirtPixel(512 + 275, computeMamaShoulderTopY(275) + 15, 28, false);
  const outerSleeveShade = computeMama3DBabyBlueShirtPixel(512 + 422, 968, 28, false);
  assert.ok(
    shoulderTopLight.luma > outerSleeveShade.luma + 20,
    `Expected bright 3D shoulder cap highlight over outer sleeve shade (${shoulderTopLight.luma} vs ${outerSleeveShade.luma})`
  );

  // Genuine 3D Pixar baby-blue shirt pixels get enriched pastel sky-blue contrast; skin & brown hair stay untouched
  const [sr, sg, sb] = enhanceMamaRealBlueShirtPixel(180, 198, 212);
  assert.ok(sb > sg && sg > sr && sb - sr > 65, `Expected crisp baby-blue shirt boost, got ${sr},${sg},${sb}`);
  assert.deepEqual(enhanceMamaRealBlueShirtPixel(220, 180, 160), [220, 180, 160]);
  assert.deepEqual(enhanceMamaRealBlueShirtPixel(72, 54, 44), [72, 54, 44]);

  // Subtle hair darkening deepens crown & side hair without crushing to pure black, and never touches brows/eyes/skin/ears/shirt
  const [hr, hg, hb] = darkenMamaHairPixel(460, 150, 68, 48, 39, 70, 52, 46);
  assert.ok(hr < 62 && hr > 45 && hg < 46 && hb < 40, `Expected subtle espresso darkening on crown hair, got ${hr},${hg},${hb}`);
  const [sr2, sg2, sb2] = darkenMamaHairPixel(295, 580, 53, 36, 26, 58, 42, 34);
  assert.ok(sr2 < 50 && sr2 > 32, `Expected subtle darkening on side hair, got ${sr2},${sg2},${sb2}`);
  // Eyebrow, eye, cheek skin, ear, and blue T-shirt must stay 100% untouched
  assert.deepEqual(darkenMamaHairPixel(400, 355, 70, 50, 39, 70, 50, 39), [70, 50, 39]);
  assert.deepEqual(darkenMamaHairPixel(402, 420, 48, 32, 24, 48, 32, 24), [48, 32, 24]);
  assert.deepEqual(darkenMamaHairPixel(295, 420, 130, 67, 61, 130, 67, 61), [130, 67, 61]);
  assert.deepEqual(darkenMamaHairPixel(300, 880, 171, 189, 203, 171, 189, 203), [171, 189, 203]);
});

test('computePapaFacialSculptAdjustment symmetrically sculpts brow lift, jaw balance, smile corners, and cheek warmth', () => {
  const browL = computePapaFacialSculptAdjustment(384, 364, 0.9);
  const browR = computePapaFacialSculptAdjustment(640, 364, 0.9);
  assert.ok(browL.srcOffsetY > 3.8);
  assert.ok(Math.abs(browL.srcOffsetY - browR.srcOffsetY) < 0.05);

  const cornerL = computePapaFacialSculptAdjustment(416, 654, 1.0);
  const cornerR = computePapaFacialSculptAdjustment(608, 654, 1.0);
  assert.ok(cornerL.srcOffsetY > 5.0 && cornerR.srcOffsetY > 5.0);
  assert.ok(Math.abs(cornerL.srcOffsetX + cornerR.srcOffsetX) < 0.05);

  const jawL = computePapaFacialSculptAdjustment(350, 650, 0.5);
  const jawR = computePapaFacialSculptAdjustment(674, 650, 0.5);
  assert.ok(jawL.srcOffsetX < -3.5 && jawR.srcOffsetX > 3.5);
  assert.ok(jawL.jawBalanceShadow > 0.35);

  const papaMole = computePapaFacialSculptAdjustment(352.0, 594.0, 0.0);
  const aboveMoleNoPimple = computePapaFacialSculptAdjustment(352.0, 572.0, 0.0);
  assert.ok(papaMole.beautyMarkCore > 0.9, 'Papa beauty mark on outer-mid right cheek should have strong core pigment');
  assert.equal(aboveMoleNoPimple.beautyMarkCore, 0, 'Area slightly above the beauty mark must remain clean with zero pimple mark');
});

test('computeFacePerspectiveStripOffsets peaks at nose bridge and drops to zero at hair/ear borders', () => {
  assert.deepEqual(computeFacePerspectiveStripOffsets(0.12, 0.25, -0.15), {
    dx: 0,
    dy: 0,
    profile: 0,
  });
  assert.deepEqual(computeFacePerspectiveStripOffsets(0.88, 0.25, -0.15), {
    dx: 0,
    dy: 0,
    profile: 0,
  });
  const center = computeFacePerspectiveStripOffsets(0.5, 0.25, -0.15);
  const cheek = computeFacePerspectiveStripOffsets(0.32, 0.25, -0.15);
  assert.equal(center.profile, 1);
  assert.ok(center.dx > cheek.dx && cheek.dx > 0);
  assert.ok(center.dy < cheek.dy && cheek.dy < 0);
});

test('recolorPapa3DIrisPixel transforms pale cold grey 3D iris pixels into smoky green-grey while preserving pupil, catchlight, and skin', () => {
  const [irL, igL, ibL] = recolorPapa3DIrisPixel(403, 436, 123, 125, 121);
  const [irR, igR, ibR] = recolorPapa3DIrisPixel(596, 436, 138, 135, 128);
  assert.ok(igL > irL && igL > ibL, `Left iris should be green-grey (got ${irL},${igL},${ibL})`);
  assert.ok(igL - irL >= 8, `Left iris green-grey lead should be >= 8 (got ${igL - irL})`);
  assert.ok(igR > irR && igR > ibR, `Right iris should be green-grey (got ${irR},${igR},${ibR})`);
  assert.ok(igR - irR >= 8, `Right iris green-grey lead should be >= 8 (got ${igR - irR})`);

  // Preserve dark pupil, white catchlight, and warm eyelid skin untouched
  assert.deepEqual(recolorPapa3DIrisPixel(412, 428, 4, 4, 2), [4, 4, 2]);
  assert.deepEqual(recolorPapa3DIrisPixel(621, 420.5, 237, 235, 234), [237, 235, 234]);
  assert.deepEqual(recolorPapa3DIrisPixel(586, 440, 188, 157, 146), [188, 157, 146]);
});

test('computeSmoothSmileCurve blooms smoothly and monotonically over 0.92s without abrupt snap jumps', () => {
  assert.equal(computeSmoothSmileCurve(0), 0);
  assert.equal(computeSmoothSmileCurve(0.95), 1);
  let prev = 0;
  for (let t = 0.04; t <= 0.92; t += 0.04) {
    const val = computeSmoothSmileCurve(t);
    assert.ok(val >= prev, `Smile curve must be monotonic at t=${t}`);
    assert.ok(val - prev < 0.16, `Single step jump too sharp at t=${t}: ${val - prev}`);
    prev = val;
  }
  const anticipation = computeSmoothSmileCurve(0.16);
  const midpoint = computeSmoothSmileCurve(0.46);
  assert.ok(anticipation > 0.07 && anticipation < 0.14);
  assert.ok(midpoint > 0.42 && midpoint < 0.62);
});

test('computeSmileOpticalWarpOffset symmetrically pulls mouth corners outward and upward', () => {
  const left = computeSmileOpticalWarpOffset(416, 656, 0.5, true);
  const right = computeSmileOpticalWarpOffset(608, 656, 0.5, true);
  assert.ok(left.dy > 3.5 && right.dy > 3.5);
  assert.ok(Math.abs(left.dx + right.dx) < 0.01);
});

test('computeSmileExpressionBlendWeight locks hair, crown, temples and neck at 0 while blending inner face at 1', () => {
  // Crown / forehead / eyebrows / temples must stay at 0 for Mom so facial oval & brows stay locked
  assert.equal(computeSmileExpressionBlendWeight(512, 190, true), 0);
  assert.equal(computeSmileExpressionBlendWeight(340, 260, true), 0);
  assert.equal(computeSmileExpressionBlendWeight(310, 480, true), 0);
  assert.equal(computeSmileExpressionBlendWeight(512, 180, false), 0);
  assert.equal(computeSmileExpressionBlendWeight(398, 358, false), 0);
  assert.equal(computeSmileExpressionBlendWeight(320, 520, false), 0);

  // Eyebrows (Dad), eyes, cheeks, and mouth must smoothly transition
  assert.ok(computeSmileExpressionBlendWeight(384, 364, true) > 0.35);
  assert.equal(computeSmileExpressionBlendWeight(512, 650, true), 1);
  assert.equal(computeSmileExpressionBlendWeight(430, 540, true), 1);
  assert.equal(computeSmileExpressionBlendWeight(512, 620, false), 1);
  assert.equal(computeSmileExpressionBlendWeight(412, 423, false), 1);
});

test('computeCharacterChoreographyTargets produces distinct 3D poses and seamless peeking-to-smiling transition', () => {
  const hidden = computeCharacterChoreographyTargets('hidden', 1.0, 0.1, true);
  const peekingEnd = computeCharacterChoreographyTargets('peeking', 2.0, 1.2, true);
  const smilingStart = computeCharacterChoreographyTargets('smiling', 2.0, 0.0, true);
  const smilingSettled = computeCharacterChoreographyTargets('smiling', 2.5, 0.6, true);
  const ready = computeCharacterChoreographyTargets('snapping_ready', 3.0, 0.4, true);
  const snapped = computeCharacterChoreographyTargets('snapped', 3.5, 0.17, true);

  assert.equal(hidden.targetPeek, 0);
  assert.equal(peekingEnd.targetPeek, 1);
  // Zero abrupt pose jump at stageElapsedSec = 0 when entering 'smiling' from 'peeking'
  assert.ok(Math.abs(smilingStart.targetPitch - peekingEnd.targetPitch) < 1e-4);
  assert.ok(Math.abs(smilingStart.targetTiltDeg - peekingEnd.targetTiltDeg) < 1e-4);
  assert.ok(Math.abs(smilingStart.targetYaw - peekingEnd.targetYaw) < 1e-4);
  assert.ok(smilingSettled.targetBrowLift > peekingEnd.targetBrowLift);
  assert.ok(peekingEnd.targetSmileWarmth > 0.15 && smilingSettled.targetSmileWarmth > 0.8);
  assert.equal(ready.targetHandVis, 1);
  assert.ok(snapped.targetBounceY < -4, 'Snapped stage should have crisp upward rebound impulse');

  const closePhase = computeHumanBlinkEnvelope(0.20);
  const peakClosed = computeHumanBlinkEnvelope(0.38);
  const openPhase = computeHumanBlinkEnvelope(0.76);
  assert.equal(peakClosed, 1);
  assert.ok(closePhase > openPhase, 'Eyelid should close faster than it gently opens like a real human blink');
});

test('getVignetteVideoQualityTiers preserves exact aspect ratio and even dimensions up to 3x 1080p 30fps 8Mbps', () => {
  const tiers = getVignetteVideoQualityTiers(360, 458);
  assert.equal(tiers.length, 2);
  assert.equal(tiers[0].width, 1080);
  assert.equal(tiers[0].height, 1374);
  assert.equal(tiers[0].fps, 30);
  assert.equal(tiers[0].videoBitsPerSecond, 8_000_000);
  assert.equal(tiers[1].width, 720);
  assert.equal(tiers[1].height, 916);
  assert.equal(tiers[1].fps, 30);
  assert.equal(tiers[1].videoBitsPerSecond, 6_000_000);

  for (const tier of tiers) {
    assert.equal(tier.width % 2, 0);
    assert.equal(tier.height % 2, 0);
    assert.equal(tier.width / 360, tier.height / 458);
  }
});
