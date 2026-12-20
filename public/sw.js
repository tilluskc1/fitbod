/*
 * Minimal offline shell for the strength app.
 *
 * Data lives in localStorage, so the only job here is to keep the built app
 * shell and previously loaded media available when the network disappears.
 * Uncached images still fall back to the text placeholder in ExerciseMedia.
 */
// The build (vite.config.ts, swBuildManifest) replaces BUILD_ID and BUILD_ASSETS with the
// hashed JS and CSS it emitted. Precaching them on install means one online visit is enough
// to open offline (#251); a new deploy changes BUILD_ID, so the old cache is dropped.
const BUILD_ID = 'dev';
const BUILD_ASSETS = [];
const CACHE = `fitbod-clone-shell-v6-${BUILD_ID}`;
// Exercise photos and clips seen online. Kept across deploys: a new build must not wipe them.
const MEDIA = 'fitbod-clone-media-v1';
const SHELL = [
  ...BUILD_ASSETS,
  // '/' only: with cleanUrls Vercel answers /index.html with a redirect, which a page navigation refuses to use.
  '/',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/fonts/material-symbols-outlined.woff2',
  '/fonts/outfit-latin-var.woff2',
  '/fonts/plus-jakarta-sans-400.woff2',
  '/fonts/plus-jakarta-sans-500.woff2',
  '/fonts/plus-jakarta-sans-600.woff2',
  '/fonts/plus-jakarta-sans-700.woff2',
];
const NETWORK_TIMEOUT_MS = 4000;
// (#360) Published additions and their photos. The app writes the list; photos seen online are kept
// here. Its name does not start with `fitbod-clone-`, so activate never deletes it on a deploy.
const CATALOG = 'catalog-v1';
const STORAGE_HOST = 'firebasestorage.googleapis.com';
// (#431) The exercise library's text files (/library/index.<hash>.json, /library/text.<hash>.json).
// Named by content hash, so a kept copy never goes stale: cache first, and a new file of the same kind
// replaces the old one. Like CATALOG, the name does not start with `fitbod-clone-`, so deploys keep it.
// Bump it only if the files' shape changes.
const LIBRARY = 'library-v1';

async function serveLibrary(request, event) {
  const cache = await caches.open(LIBRARY);
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetchWithTimeout(request);
  if (response.ok) {
    const copy = response.clone();
    const kind = new URL(request.url).pathname.split('/')[2].split('.')[0];
    event.waitUntil(
      cache
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => new URL(key.url).pathname.startsWith(`/library/${kind}.`)).map((key) => cache.delete(key))))
        .then(() => cache.put(request, copy))
        .catch(() => {}),
    );
  }
  return response;
}

// (#387) A clip the owner attached to a built-in exercise. A <video> asks for byte ranges, which a plain
// cache hit can't answer: the first time, the request goes through and the whole clip (10 MB at most) is
// kept in `catalog-v1`; from then on the kept copy is cut into the range asked for, offline included.
const clipsLoading = new Set();

async function serveClip(request, event) {
  const cache = await caches.open(CATALOG);
  const hit = await cache.match(request.url, { ignoreVary: true });
  if (!hit) {
    if (!clipsLoading.has(request.url)) {
      clipsLoading.add(request.url);
      event.waitUntil(
        fetch(request.url)
          .then((response) => (response.ok && response.status === 200 ? cache.put(request.url, response) : undefined))
          .catch(() => undefined)
          .finally(() => clipsLoading.delete(request.url)),
      );
    }
    return fetchWithTimeout(request);
  }
  const clip = await hit.blob();
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  const type = { 'Content-Type': clip.type || 'video/mp4', 'Accept-Ranges': 'bytes' };
  if (!range || (!range[1] && !range[2])) return new Response(clip, { status: 200, headers: type });
  const start = range[1] ? Number(range[1]) : Math.max(0, clip.size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), clip.size - 1) : clip.size - 1;
  if (start > end) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${clip.size}` } });
  return new Response(clip.slice(start, end + 1), {
    status: 206,
    headers: { ...type, 'Content-Range': `bytes ${start}-${end}/${clip.size}` },
  });
}

function offlineResponse() {
  return new Response('', { status: 504, statusText: 'Offline' });
}

/**
 * A dead origin does not always reject promptly: proxies and mobile networks
 * can leave a request hanging. Bound the wait so uncached media reaches the
 * component's error handler instead of spinning forever.
 */
function fetchWithTimeout(request) {
  return tryFetch(request).then((response) => response || offlineResponse());
}

/** Like fetchWithTimeout, but null when the fetch rejected or hung (offline, or CORS-blocked). */
function tryFetch(request) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), NETWORK_TIMEOUT_MS);
    fetch(request).then(
      (response) => {
        clearTimeout(timer);
        resolve(response);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('fitbod-clone-') && key !== CACHE && key !== MEDIA)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // (#387) Only built-in overlay clips (catalog/media-<id>/...); added-exercise videos stay network-only.
  if (url.hostname === STORAGE_HOST && request.destination === 'video' && url.pathname.includes('/o/catalog%2Fmedia-')) {
    event.respondWith(serveClip(request, event));
    return;
  }
  if (url.hostname === STORAGE_HOST && request.destination === 'image') {
    // (#420) Stale-while-revalidate. Show the cached photo at once, refetch behind it, and replace
    // the entry only with a response confirmed ok. A plain <img> sends a no-cors request whose
    // response is opaque (status 0, error or not), so refetch it as cors (Storage allows any
    // origin) to read the status; if that is blocked, pass the original through uncached.
    event.respondWith(
      caches.open(CATALOG).then(async (cache) => {
        const cached = await cache.match(request, { ignoreVary: true });
        const refresh = (async () => {
          const noCors = request.mode === 'no-cors';
          const response = await tryFetch(noCors ? new Request(request.url, { mode: 'cors' }) : request);
          if (response) {
            if (response.ok) event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
            return response;
          }
          // No answer: offline, hung, or the cors read was blocked. Pass the original through, uncached.
          return noCors ? fetchWithTimeout(request) : offlineResponse();
        })();
        if (cached) {
          event.waitUntil(refresh.catch(() => {}));
          return cached;
        }
        return refresh;
      }),
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/library/')) {
    event.respondWith(serveLibrary(request, event));
    return;
  }

  // (ship-fix, P0-3) The policy pages are their own documents: never answered with, or cached as, the app shell.
  if (request.mode === 'navigate' && (url.pathname === '/privacy' || url.pathname === '/terms')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const response = await tryFetch(request);
        if (response && response.ok) {
          await cache.put(request, response.clone());
          return response;
        }
        return (
          (await cache.match(request, { ignoreVary: true })) ||
          new Response('Offline. Open this page again when you are online.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })(),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const response = await fetchWithTimeout(request);
        // A non-OK response can come from an intermediary when the origin is
        // down; that is still effectively offline, so prefer the cached shell.
        if (response.ok) {
          const copy = response.clone();
          await cache.put('/index.html', copy);
          return response;
        }
        return (
          (await cache.match('/index.html', { ignoreVary: true })) ||
          (await cache.match('/', { ignoreVary: true })) ||
          new Response('Offline and no cached app shell is available.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })(),
    );
    return;
  }

  // Module scripts carry an Origin header and hosts often answer with `Vary: Origin`, so a
  // precached script would never match without ignoreVary (#251).
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      if (cached) return cached;
      return fetchWithTimeout(request).then((response) => {
        const kind = request.destination;
        if (response.ok && ['image', 'video', 'script', 'style', 'font'].includes(kind)) {
          const copy = response.clone();
          const name = kind === 'image' || kind === 'video' ? MEDIA : CACHE;
          caches.open(name).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});

// (S10) Push reminders. The server (api/push/send.ts) sends JSON { title, body, tag, url } built by
// api/_lib/reminders.ts. A push with no readable payload still shows something: Safari revokes push
// for a site whose push events show no notification.
const PUSH_FALLBACK = { title: 'Home Strength', body: 'Your workout is ready when you are.', tag: 'reminder', url: '/' };

function sameOriginPath(value) {
  try {
    const url = new URL(typeof value === 'string' ? value : '/', self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search : '/';
  } catch {
    return '/';
  }
}

self.addEventListener('push', (event) => {
  let message = PUSH_FALLBACK;
  try {
    const data = event.data ? event.data.json() : null;
    if (data && typeof data.title === 'string' && data.title) {
      message = {
        title: data.title.slice(0, 80),
        body: typeof data.body === 'string' ? data.body.slice(0, 200) : '',
        tag: typeof data.tag === 'string' ? data.tag.slice(0, 64) : PUSH_FALLBACK.tag,
        url: sameOriginPath(data.url),
      };
    }
  } catch {
    // Not JSON: keep the fallback.
  }
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      tag: message.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: message.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = sameOriginPath(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) return open.focus();
      return self.clients.openWindow(path);
    }),
  );
});

// The browser rotated the subscription (Chrome and Firefox; Safari does not fire this). Subscribe again
// with the same key and let the server move the saved plan to the new endpoint.
self.addEventListener('pushsubscriptionchange', (event) => {
  const old = event.oldSubscription;
  const key = old && old.options && old.options.applicationServerKey;
  if (!old || !key) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .then((fresh) =>
        fetch('/api/push/move', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: old.endpoint, subscription: fresh.toJSON() }),
        }),
      )
      .catch(() => undefined),
  );
});
