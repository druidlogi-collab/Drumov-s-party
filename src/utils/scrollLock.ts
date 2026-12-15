interface SavedScrollStyles {
  htmlOverflow: string;
  htmlOverscrollBehavior: string;
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  savedScrollY: number;
}

let activeLockCount = 0;
let savedStyles: SavedScrollStyles | null = null;

/**
 * Reference-counted scroll lock for modal overlays.
 * Locks both <html> and <body> (pinning <body> with position: fixed at -scrollY)
 * so neither desktop wheel/programmatic scroll nor mobile touch drag can move
 * the underlying page behind an open modal, then restores exact scroll position
 * once the last modal closes.
 */
export function lockBodyScroll(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): () => void {
  if (!doc || !doc.documentElement || !doc.body) {
    return () => {};
  }

  const win = doc.defaultView || (typeof window !== 'undefined' ? window : undefined);

  if (activeLockCount === 0) {
    const currentScrollY = win ? Math.max(0, win.scrollY || win.pageYOffset || 0) : 0;

    savedStyles = {
      htmlOverflow: doc.documentElement.style.overflow,
      htmlOverscrollBehavior: doc.documentElement.style.overscrollBehavior,
      bodyOverflow: doc.body.style.overflow,
      bodyOverscrollBehavior: doc.body.style.overscrollBehavior,
      bodyPosition: doc.body.style.position,
      bodyTop: doc.body.style.top,
      bodyLeft: doc.body.style.left,
      bodyRight: doc.body.style.right,
      bodyWidth: doc.body.style.width,
      savedScrollY: currentScrollY,
    };

    doc.documentElement.style.overflow = 'hidden';
    doc.documentElement.style.overscrollBehavior = 'none';
    doc.body.style.overflow = 'hidden';
    doc.body.style.overscrollBehavior = 'none';
    doc.body.style.position = 'fixed';
    doc.body.style.top = currentScrollY > 0 ? `-${currentScrollY}px` : '0px';
    doc.body.style.left = '0';
    doc.body.style.right = '0';
    doc.body.style.width = '100%';
  }

  activeLockCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    activeLockCount = Math.max(0, activeLockCount - 1);
    if (activeLockCount === 0 && savedStyles) {
      const { savedScrollY } = savedStyles;
      doc.documentElement.style.overflow = savedStyles.htmlOverflow;
      doc.documentElement.style.overscrollBehavior = savedStyles.htmlOverscrollBehavior;
      doc.body.style.overflow = savedStyles.bodyOverflow;
      doc.body.style.overscrollBehavior = savedStyles.bodyOverscrollBehavior;
      doc.body.style.position = savedStyles.bodyPosition;
      doc.body.style.top = savedStyles.bodyTop;
      doc.body.style.left = savedStyles.bodyLeft;
      doc.body.style.right = savedStyles.bodyRight;
      doc.body.style.width = savedStyles.bodyWidth;
      savedStyles = null;

      if (savedScrollY > 0 && win && typeof win.scrollTo === 'function') {
        win.scrollTo({ top: savedScrollY, behavior: 'auto' });
      }
    }
  };
}

export function getActiveScrollLockCount(): number {
  return activeLockCount;
}

export function resetScrollLockForTests(): void {
  activeLockCount = 0;
  savedStyles = null;
}
