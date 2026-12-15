import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveScrollLockCount,
  lockBodyScroll,
  resetScrollLockForTests,
} from './scrollLock';

function createMockDocument(initialScrollY = 240) {
  let scrollRestoredTo: number | null = null;
  const doc = {
    defaultView: {
      scrollY: initialScrollY,
      pageYOffset: initialScrollY,
      scrollTo: (opts: { top?: number } | number, y?: number) => {
        scrollRestoredTo = typeof opts === 'number' ? (y ?? 0) : (opts.top ?? 0);
      },
    },
    documentElement: {
      style: {
        overflow: '',
        overscrollBehavior: 'auto',
      },
    },
    body: {
      style: {
        overflow: 'visible',
        overscrollBehavior: '',
        position: '',
        top: '',
        left: '',
        right: '',
        width: '',
      },
    },
  };
  return {
    doc: doc as unknown as Document,
    getScrollRestoredTo: () => scrollRestoredTo,
  };
}

test('lockBodyScroll locks both html and body with fixed offset and preserves original styles across nested modals', () => {
  resetScrollLockForTests();
  const { doc, getScrollRestoredTo } = createMockDocument(315);

  const unlockOuter = lockBodyScroll(doc);
  assert.equal(getActiveScrollLockCount(), 1);
  assert.equal(doc.documentElement.style.overflow, 'hidden');
  assert.equal(doc.documentElement.style.overscrollBehavior, 'none');
  assert.equal(doc.body.style.overflow, 'hidden');
  assert.equal(doc.body.style.overscrollBehavior, 'none');
  assert.equal(doc.body.style.position, 'fixed');
  assert.equal(doc.body.style.top, '-315px');
  assert.equal(doc.body.style.width, '100%');

  const unlockInner = lockBodyScroll(doc);
  assert.equal(getActiveScrollLockCount(), 2);

  // Unlocking inner modal must keep background scroll locked until outer also closes
  unlockInner();
  assert.equal(getActiveScrollLockCount(), 1);
  assert.equal(doc.documentElement.style.overflow, 'hidden');
  assert.equal(doc.body.style.overflow, 'hidden');
  assert.equal(doc.body.style.position, 'fixed');
  assert.equal(getScrollRestoredTo(), null);

  // Calling release twice is idempotent
  unlockInner();
  assert.equal(getActiveScrollLockCount(), 1);

  unlockOuter();
  assert.equal(getActiveScrollLockCount(), 0);
  assert.equal(doc.documentElement.style.overflow, '');
  assert.equal(doc.documentElement.style.overscrollBehavior, 'auto');
  assert.equal(doc.body.style.overflow, 'visible');
  assert.equal(doc.body.style.overscrollBehavior, '');
  assert.equal(doc.body.style.position, '');
  assert.equal(doc.body.style.top, '');
  assert.equal(getScrollRestoredTo(), 315);
});
