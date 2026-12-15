const VIDEO_CACHE_NAME = 'drumov-reveal-video-v6';
const RANGE_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB chunks stay well below Cloud Run 32 MiB response limit

export const REVEAL_VIDEO_URL = `${import.meta.env.BASE_URL || '/'}assets/reveal_video.mp4?v=6`.replace(
  /\/{2,}/g,
  '/'
);

let cachedObjectUrl: string | null = null;
let warmInFlightPromise: Promise<string | null> | null = null;
let liveVideoStreamingPriority = false;
const readyListeners = new Set<(blobUrl: string) => void>();

export function setLiveVideoStreamingPriority(active: boolean): void {
  liveVideoStreamingPriority = active;
  if (!active && !cachedObjectUrl) {
    void warmRevealVideoCache();
  }
}

function notifyReady(blobUrl: string): void {
  for (const listener of readyListeners) {
    try {
      listener(blobUrl);
    } catch {
      // ignore listener errors
    }
  }
}

export function getReadyRevealVideoSrc(): string {
  return cachedObjectUrl || REVEAL_VIDEO_URL;
}

export function isRevealVideoCachedInMemory(): boolean {
  return cachedObjectUrl !== null;
}

export function subscribeRevealVideoReady(cb: (blobUrl: string) => void): () => void {
  if (cachedObjectUrl) {
    cb(cachedObjectUrl);
  }
  readyListeners.add(cb);
  return () => {
    readyListeners.delete(cb);
  };
}

export function registerRevealVideoServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => {
        // Gracefully ignore in restricted preview contexts where SW is blocked
      });
  };
  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}

function getCanonicalCacheRequest(): Request {
  const fullUrl = new URL(REVEAL_VIDEO_URL, window.location.origin);
  return new Request(`${fullUrl.origin}${fullUrl.pathname}`, { method: 'GET' });
}

async function fetchServerVideoMeta(): Promise<{ size: number; etag: string } | null> {
  try {
    const res = await fetch(REVEAL_VIDEO_URL, {
      method: 'HEAD',
      cache: 'no-cache',
      headers: { 'X-Bypass-Video-SW': '1' },
    });
    if (!res.ok) return null;
    const lenStr = res.headers.get('Content-Length');
    const size = lenStr ? Number.parseInt(lenStr, 10) : 0;
    const etag = res.headers.get('ETag') || '';
    if (!Number.isFinite(size) || size <= 0) return null;
    return { size, etag };
  } catch {
    return null;
  }
}

async function downloadCompleteVideoBlob(expectedSize: number): Promise<Blob | null> {
  try {
    const chunks: Blob[] = [];
    let offset = 0;

    while (offset < expectedSize) {
      if (liveVideoStreamingPriority) {
        return null;
      }

      const end = Math.min(expectedSize - 1, offset + RANGE_CHUNK_BYTES - 1);
      const res = await fetch(REVEAL_VIDEO_URL, {
        method: 'GET',
        headers: {
          Range: `bytes=${offset}-${end}`,
          'X-Bypass-Video-SW': '1',
        },
      });

      if (res.status === 200) {
        const fullBlob = await res.blob();
        return fullBlob.size > 0 ? fullBlob : null;
      }

      if (res.status !== 206) {
        return null;
      }

      const part = await res.blob();
      if (part.size === 0) {
        return null;
      }
      chunks.push(part);
      offset += part.size;
    }

    const assembled = new Blob(chunks, { type: 'video/mp4' });
    return assembled.size === expectedSize ? assembled : null;
  } catch {
    return null;
  }
}

async function storeBlobInCache(blob: Blob, etag: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(VIDEO_CACHE_NAME);
    const headers: Record<string, string> = {
      'Content-Type': 'video/mp4',
      'Content-Length': String(blob.size),
      'Accept-Ranges': 'bytes',
      'X-Video-Size': String(blob.size),
    };
    if (etag) {
      headers['X-Video-ETag'] = etag;
    }
    await cache.put(
      getCanonicalCacheRequest(),
      new Response(blob, {
        status: 200,
        statusText: 'OK',
        headers,
      })
    );
  } catch {
    // QuotaExceededError or private browsing: in-memory Blob URL still works smoothly
  }
}

function setCachedBlobUrl(blob: Blob): string {
  if (cachedObjectUrl) {
    return cachedObjectUrl;
  }
  const url = URL.createObjectURL(blob);
  cachedObjectUrl = url;
  notifyReady(url);
  return url;
}

/**
 * Quietly warms the persistent Service Worker Cache API + local in-memory Blob URL
 * for the reveal video so playback starts instantaneously with zero network stutter.
 */
export function warmRevealVideoCache(): Promise<string | null> {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedObjectUrl) {
    return Promise.resolve(cachedObjectUrl);
  }
  if (warmInFlightPromise) {
    return warmInFlightPromise;
  }

  warmInFlightPromise = (async () => {
    try {
      // 1. Check persistent Cache API first for instant zero-network hit on subsequent viewings
      if (typeof caches !== 'undefined') {
        try {
          const allKeys = await caches.keys();
          await Promise.all(
            allKeys
              .filter((k) => k.startsWith('drumov-reveal-video-') && k !== VIDEO_CACHE_NAME)
              .map((k) => caches.delete(k))
          );
        } catch {
          // ignore cache key cleanup errors
        }
        const cache = await caches.open(VIDEO_CACHE_NAME);
        const cachedResp = await cache.match(getCanonicalCacheRequest());
        if (cachedResp) {
          const cachedSizeHeader = cachedResp.headers.get('X-Video-Size');
          const cachedEtag = cachedResp.headers.get('X-Video-ETag') || '';
          const cachedBlob = await cachedResp.blob();

          if (cachedBlob.size > 0) {
            const url = setCachedBlobUrl(cachedBlob);

            // Non-blocking freshness check: if server video changed (e.g. replaced with 70 MB original),
            // refresh the cache quietly in background for next view
            void fetchServerVideoMeta().then(async (meta) => {
              if (!meta) return;
              const sizeChanged =
                meta.size !== cachedBlob.size ||
                (cachedSizeHeader && Number.parseInt(cachedSizeHeader, 10) !== meta.size);
              const etagChanged = Boolean(meta.etag && cachedEtag && meta.etag !== cachedEtag);
              if (sizeChanged || etagChanged) {
                const freshBlob = await downloadCompleteVideoBlob(meta.size);
                if (freshBlob) {
                  await storeBlobInCache(freshBlob, meta.etag);
                }
              }
            });

            return url;
          }
        }
      }

      // 2. Not cached yet: download cleanly in 4 MiB Range chunks and persist in Cache API + memory
      const meta = await fetchServerVideoMeta();
      if (!meta) {
        return null;
      }

      const blob = await downloadCompleteVideoBlob(meta.size);
      if (!blob) {
        return null;
      }

      await storeBlobInCache(blob, meta.etag);
      return setCachedBlobUrl(blob);
    } catch {
      return null;
    } finally {
      warmInFlightPromise = null;
    }
  })();

  return warmInFlightPromise;
}
