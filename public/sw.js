// Emergency removal: set KILL to true for one deploy to activate, clear old caches, and unregister this worker.
const KILL = false;
const VERSION = 'v2';
const CACHE_PREFIX = 'killsect-';
const STATIC_CACHE = `${CACHE_PREFIX}static-${VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${VERSION}`;
const CURRENT_CACHES = new Set([STATIC_CACHE, RUNTIME_CACHE]);
const MAX_RUNTIME_ENTRIES = 300;

function cacheable(response) {
  if (response.status !== 200 || response.type === 'opaque') return false;
  const url = new URL(response.url);
  return url.origin === self.location.origin && url.pathname !== '/api' && !url.pathname.startsWith('/api/');
}

function isHashedBuildFile(pathname) {
  return /^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(pathname);
}

function isPublicGameFile(pathname) {
  return /^\/assets\/(?:art|hd2d2|fonts|ui|sfx)\//.test(pathname)
    || pathname.startsWith('/icons/')
    || pathname === '/manifest.webmanifest';
}

function isHtmlRequest(request, pathname) {
  return request.mode === 'navigate' || pathname === '/' || pathname === '/index.html';
}

async function store(cacheName, request, response) {
  if (!cacheable(response)) return;
  const cache = await caches.open(cacheName);
  await cache.delete(request);
  await cache.put(request, response.clone());
  if (cacheName === RUNTIME_CACHE) await trimRuntimeCache(cache);
}

async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  while (keys.length > MAX_RUNTIME_ENTRIES) {
    await cache.delete(keys.shift());
  }
}

async function primeShell() {
  const response = await fetch('/', { cache: 'no-store' });
  if (!cacheable(response)) return;
  const html = await response.clone().text();
  await store(STATIC_CACHE, new Request(new URL('/', self.location.origin)), response);
  const buildFiles = new Set(html.match(/(?:src|href)=["'](\/assets\/[^"']+-[A-Za-z0-9_-]{8,}\.(?:js|css))["']/g) ?? []);
  for (const attribute of buildFiles) {
    const match = attribute.match(/["'](\/assets\/[^"']+)["']/);
    if (!match) continue;
    const request = new Request(new URL(match[1], self.location.origin));
    try {
      const asset = await fetch(request);
      await store(STATIC_CACHE, request, asset);
    } catch { /* The shell can still install without an optional build asset. */ }
  }
}

self.addEventListener('install', (event) => {
  if (KILL) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(primeShell().catch(() => undefined));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && (KILL || !CURRENT_CACHES.has(name))).map((name) => caches.delete(name)));
    if (KILL) {
      await self.registration.unregister();
      return;
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (KILL) return;
  if (event.data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
    return;
  }
  if (event.data?.type !== 'CACHE_URLS' || !Array.isArray(event.data.urls)) return;
  event.waitUntil((async () => {
    const runtime = await caches.open(RUNTIME_CACHE);
    const urls = event.data.urls.slice(0, MAX_RUNTIME_ENTRIES);
    await Promise.all(urls.map(async (value) => {
      if (typeof value !== 'string') return;
      let url;
      try { url = new URL(value, self.location.origin); }
      catch { return; }
      if (url.origin !== self.location.origin || !isPublicGameFile(url.pathname) && !isHashedBuildFile(url.pathname)) return;
      const request = new Request(url.href, { method: 'GET' });
      try {
        const response = await fetch(request);
        await store(isHashedBuildFile(url.pathname) ? STATIC_CACHE : RUNTIME_CACHE, request, response);
      } catch { /* A missing or offline asset stays uncached. */ }
    }));
    await trimRuntimeCache(runtime);
  })());
});

self.addEventListener('fetch', (event) => {
  if (KILL) return;
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname === '/sw.js' || url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  if (isHtmlRequest(request, url.pathname)) {
    event.respondWith((async () => {
      let timeoutId;
      const network = fetch(request).then(async (response) => {
        await store(STATIC_CACHE, new Request(new URL('/', self.location.origin)), response);
        return response;
      });
      try {
        return await Promise.race([
          network,
          new Promise((_, reject) => { timeoutId = setTimeout(() => reject(new Error('Navigation timed out')), 4000); }),
        ]);
      } catch {
        return await caches.match(request)
          ?? await caches.match(new URL('/', self.location.origin).href)
          ?? await caches.match(new URL('/index.html', self.location.origin).href)
          ?? Response.error();
      } finally {
        clearTimeout(timeoutId);
      }
    })());
    return;
  }

  if (isHashedBuildFile(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      await store(STATIC_CACHE, request, response);
      return response;
    })());
    return;
  }

  if (isPublicGameFile(url.pathname)) {
    const update = fetch(request).then(async (response) => {
      await store(RUNTIME_CACHE, request, response);
      return response;
    });
    event.waitUntil(update.then(() => undefined).catch(() => undefined));
    event.respondWith(caches.open(RUNTIME_CACHE).then(async (cache) => await cache.match(request) ?? await update));
  }
});