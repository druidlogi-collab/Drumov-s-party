const VIDEO_CACHE_NAME = 'drumov-reveal-video-v6';

function isRevealVideoRequest(url) {
  return (
    url.origin === self.location.origin &&
    /^\/assets\/.+\.(mp4|m4v|webm)$/i.test(url.pathname)
  );
}

function getCacheKey(url) {
  return new Request(`${url.origin}${url.pathname}`, { method: 'GET' });
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('drumov-reveal-video-') && k !== VIDEO_CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function buildRangeResponseFromCached(cachedResponse, rangeHeader, isHead) {
  const blob = await cachedResponse.blob();
  const totalSize = blob.size;
  const contentType = cachedResponse.headers.get('Content-Type') || 'video/mp4';
  const etag = cachedResponse.headers.get('X-Video-ETag') || cachedResponse.headers.get('ETag') || '';

  const baseHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=86400',
    'X-Video-Cache': 'HIT',
  };
  if (etag) {
    baseHeaders['ETag'] = etag;
  }

  if (isHead) {
    return new Response(null, {
      status: 200,
      statusText: 'OK',
      headers: {
        ...baseHeaders,
        'Content-Length': String(totalSize),
      },
    });
  }

  if (!rangeHeader || !/^bytes=/i.test(rangeHeader)) {
    return new Response(blob, {
      status: 200,
      statusText: 'OK',
      headers: {
        ...baseHeaders,
        'Content-Length': String(totalSize),
      },
    });
  }

  const rangeSpec = rangeHeader.replace(/^bytes=/i, '').split(',')[0].trim();
  const dashIdx = rangeSpec.indexOf('-');
  if (dashIdx === -1) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${totalSize}` },
    });
  }

  const startStr = rangeSpec.slice(0, dashIdx).trim();
  const endStr = rangeSpec.slice(dashIdx + 1).trim();

  let start;
  let end;
  if (startStr === '' && endStr !== '') {
    const suffixLen = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${totalSize}` },
      });
    }
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(startStr, 10);
    end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${totalSize}` },
    });
  }

  end = Math.min(end, totalSize - 1);
  const sliced = blob.slice(start, end + 1, contentType);

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${totalSize}`,
      'Content-Length': String(end - start + 1),
    },
  });
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'PURGE_VIDEO_CACHE') return;
  const rawUrls = Array.isArray(data.urls) ? data.urls : [];
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(VIDEO_CACHE_NAME);
        if (rawUrls.length === 0) {
          await caches.delete(VIDEO_CACHE_NAME);
          return;
        }
        for (const rawUrl of rawUrls) {
          if (typeof rawUrl !== 'string' || !rawUrl.trim()) continue;
          try {
            const parsed = new URL(rawUrl, self.location.origin);
            await cache.delete(getCacheKey(parsed));
            await cache.delete(parsed.toString());
          } catch {
            // ignore malformed URL
          }
        }
      } catch {
        // ignore CacheStorage error
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return;
  }

  const url = new URL(req.url);
  if (!isRevealVideoRequest(url)) {
    return;
  }

  // Allow explicit cache-bypass probe requests used by the background preloader
  if (req.headers.get('X-Bypass-Video-SW') === '1') {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(VIDEO_CACHE_NAME);
        const key = getCacheKey(url);
        const cached = await cache.match(key);
        if (cached) {
          const cachedType = (cached.headers.get('Content-Type') || '').toLowerCase();
          if (cached.ok && (!cachedType || cachedType.startsWith('video/') || cachedType === 'application/octet-stream')) {
            return await buildRangeResponseFromCached(
              cached,
              req.headers.get('Range'),
              req.method === 'HEAD'
            );
          }
          await cache.delete(key);
        }
      } catch {
        // Fall through cleanly to network if Cache API is unavailable
      }
      return fetch(req);
    })()
  );
});
