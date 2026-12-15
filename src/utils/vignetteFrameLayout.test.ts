import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getEdgeCollageToys,
  rectsOverlapWithPadding,
  ORIGINAL_VIGNETTE_CLOUDS,
  VIGNETTE_VIEWBOX_W,
  VIGNETTE_VIEWBOX_H,
  VIGNETTE_PIN_EXCLUSIONS,
  buildVignetteFrameSvgInnerContent,
} from './vignetteFrameLayout';

test('yesterday 4:3 vignette collage renders 6 dashed clouds and balanced side toys without overlap', () => {
  assert.equal(VIGNETTE_VIEWBOX_W, 360);
  assert.equal(VIGNETTE_VIEWBOX_H, 270);
  assert.equal(ORIGINAL_VIGNETTE_CLOUDS.length, 6);

  for (const cloud of ORIGINAL_VIGNETTE_CLOUDS) {
    // Cloud Bezier control points span local x in [-36, 34], y in [-20, 14], plus stroke margin 0.6
    const minX = cloud.tx - 36.6 * cloud.scale;
    const maxX = cloud.tx + 34.6 * cloud.scale;
    const minY = cloud.ty - 20.6 * cloud.scale;
    const maxY = cloud.ty + 14.6 * cloud.scale;
    assert.ok(minX >= 4, `${cloud.id} minX (${minX.toFixed(1)}) must not clip left edge`);
    assert.ok(maxX <= VIGNETTE_VIEWBOX_W - 4, `${cloud.id} maxX (${maxX.toFixed(1)}) must not clip right edge`);
    assert.ok(minY >= 4, `${cloud.id} minY (${minY.toFixed(1)}) must not clip top edge`);
    assert.ok(maxY <= VIGNETTE_VIEWBOX_H - 4, `${cloud.id} maxY (${maxY.toFixed(1)}) must not clip bottom edge`);
  }

  const configs: Array<[boolean, boolean, string]> = [
    [false, false, 'girl'],
    [true, true, 'boy'],
    [true, false, 'split-boy-girl'],
    [false, true, 'split-girl-boy'],
  ];

  for (const [leftIsBoy, rightIsBoy, label] of configs) {
    const toys = getEdgeCollageToys(leftIsBoy, rightIsBoy);
    assert.ok(toys.length >= 21 && toys.length <= 24, `${label}: unexpected toy count ${toys.length}`);

    for (const toy of toys) {
      assert.ok(toy.x >= 0, `${label} ${toy.id} x >= 0`);
      assert.ok(toy.y >= 0, `${label} ${toy.id} y >= 0`);
      assert.ok(toy.x + toy.width <= VIGNETTE_VIEWBOX_W, `${label} ${toy.id} within width`);
      assert.ok(toy.y + toy.height <= VIGNETTE_VIEWBOX_H, `${label} ${toy.id} within height`);

      // Confirm no corner of the toy sits inside the R=130 center photo medallion outer ring on DOM/export
      const corners: Array<[number, number]> = [
        [toy.x, toy.y],
        [toy.x + toy.width, toy.y],
        [toy.x, toy.y + toy.height],
        [toy.x + toy.width, toy.y + toy.height],
      ];
      for (const [cx, cy] of corners) {
        const dist = Math.hypot(cx - 180, cy - 135);
        assert.ok(dist >= 130, `${label} ${toy.id} corner (${cx},${cy}) dist ${dist.toFixed(1)} too close to medallion outer ring`);
      }

      for (const pin of VIGNETTE_PIN_EXCLUSIONS) {
        assert.equal(
          rectsOverlapWithPadding(toy, pin, 1),
          false,
          `${label} ${toy.id} must not overlap sparkle pin`
        );
      }
    }

    for (let i = 0; i < toys.length; i++) {
      for (let j = i + 1; j < toys.length; j++) {
        assert.equal(
          rectsOverlapWithPadding(toys[i], toys[j], 0),
          false,
          `${label}: ${toys[i].id} overlaps ${toys[j].id}`
        );
      }
    }
  }

  const boyOnlyMarkup = buildVignetteFrameSvgInnerContent(true, true);
  assert.ok(boyOnlyMarkup.includes('data-toy-type="airplane"'));
  assert.ok(boyOnlyMarkup.includes('data-toy-type="sailboat"'));
  assert.ok(boyOnlyMarkup.includes('data-toy-type="toy_train"'));
  assert.ok(boyOnlyMarkup.includes('data-toy-type="bowtie"'));
  assert.ok(boyOnlyMarkup.includes('data-toy-type="star_block"'));
  assert.equal(boyOnlyMarkup.includes('<text'), false);
  assert.equal(boyOnlyMarkup.includes('>А<'), false);
  assert.equal(boyOnlyMarkup.includes('soccer_ball'), false);

  const girlOnlyMarkup = buildVignetteFrameSvgInnerContent(false, false);
  assert.ok(girlOnlyMarkup.includes('data-toy-type="unicorn"'));
  assert.ok(girlOnlyMarkup.includes('data-toy-type="butterfly"'));
  assert.ok(girlOnlyMarkup.includes('data-toy-type="ballet_shoes"'));
  assert.ok(girlOnlyMarkup.includes('data-toy-type="magic_wand"'));

  const splitBoyGirlMarkup = buildVignetteFrameSvgInnerContent(true, false);
  assert.ok(splitBoyGirlMarkup.includes('data-toy-type="spaceship"'));
  assert.ok(splitBoyGirlMarkup.includes('data-toy-type="airplane"'));
  assert.ok(splitBoyGirlMarkup.includes('data-toy-type="sailboat"'));
  assert.ok(splitBoyGirlMarkup.includes('data-toy-type="star_block"'));
  assert.ok(splitBoyGirlMarkup.includes('data-toy-type="unicorn"'));
  assert.ok(splitBoyGirlMarkup.includes('data-toy-type="ballet_shoes"'));
  assert.ok(splitBoyGirlMarkup.includes('data-toy-type="magic_wand"'));
  assert.equal(splitBoyGirlMarkup.includes('<text'), false);
  assert.equal(splitBoyGirlMarkup.includes('>А<'), false);
  assert.equal(splitBoyGirlMarkup.includes('soccer_ball'), false);

  const splitGirlBoyMarkup = buildVignetteFrameSvgInnerContent(false, true);
  assert.ok(splitGirlBoyMarkup.includes('data-toy-type="crown"'));
  assert.ok(splitGirlBoyMarkup.includes('data-toy-type="unicorn"'));
  assert.ok(splitGirlBoyMarkup.includes('data-toy-type="toy_train"'));
  assert.ok(splitGirlBoyMarkup.includes('data-toy-type="toy_car"'));
  assert.ok(splitGirlBoyMarkup.includes('data-toy-type="sailboat"'));
  assert.equal(splitGirlBoyMarkup.includes('<text'), false);
  assert.equal(splitGirlBoyMarkup.includes('>А<'), false);
});

import {
  isPlayableVignetteVideoSrc,
  buildCompositeVideoCacheKey,
} from './vignetteFrameLayout';

test('isPlayableVignetteVideoSrc handles data/blob/http/relative URLs and playback error state cleanly', () => {
  assert.equal(isPlayableVignetteVideoSrc('blob:http://localhost:3000/abc'), true);
  assert.equal(isPlayableVignetteVideoSrc('data:video/webm;base64,AAAA'), true);
  assert.equal(isPlayableVignetteVideoSrc('data:application/octet-stream;base64,AAAA'), true);
  assert.equal(isPlayableVignetteVideoSrc('https://cdn.example.com/v.mp4'), true);
  assert.equal(isPlayableVignetteVideoSrc('/assets/reveal_video.mp4'), true);
  assert.equal(isPlayableVignetteVideoSrc('', false), false);
  assert.equal(isPlayableVignetteVideoSrc('blob:http://localhost:3000/abc', true), false);
});

test('buildCompositeVideoCacheKey avoids collisions when familyWish or media tail bytes differ', () => {
  const sharedHeader = 'data:video/webm;base64,' + 'A'.repeat(80);
  const key1 = buildCompositeVideoCacheKey({
    parentName: 'Артём',
    babyName: 'Есения',
    gender: 'girl',
    familyWish: 'Счастья!',
    wishCorner: 'bottom-right',
    livePhotoDataUrl: sharedHeader + '_TAKE_1',
    photoDataUrl: 'data:image/jpeg;base64,PHOTO1',
  });
  const key2 = buildCompositeVideoCacheKey({
    parentName: 'Артём',
    babyName: 'Есения',
    gender: 'girl',
    familyWish: 'Радости!',
    wishCorner: 'bottom-right',
    livePhotoDataUrl: sharedHeader + '_TAKE_1',
    photoDataUrl: 'data:image/jpeg;base64,PHOTO1',
  });
  const key3 = buildCompositeVideoCacheKey({
    parentName: 'Артём',
    babyName: 'Есения',
    gender: 'girl',
    familyWish: 'Счастья!',
    wishCorner: 'bottom-right',
    livePhotoDataUrl: sharedHeader + '_TAKE_2',
    photoDataUrl: 'data:image/jpeg;base64,PHOTO1',
  });

  assert.notEqual(key1, key2);
  assert.notEqual(key1, key3);
  assert.notEqual(key2, key3);
});

