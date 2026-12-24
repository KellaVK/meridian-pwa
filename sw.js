const CACHE_PREFIX = 'meridian-stopwatch-';
const CACHE = `${CACHE_PREFIX}v4`;
const BASE = self.registration.scope;
const ASSETS = [
  './', 'index.html', 'styles.css', 'app.mjs', 'stopwatch.mjs', 'clock.mjs', 'clock-ui.mjs',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png'
].map(path => new URL(path, BASE).href);
const SHELL = new URL('index.html', BASE).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!url.href.startsWith(BASE)) return;
  url.search = '';
  const isShell = url.href === BASE || url.href === SHELL;
  if (!ASSETS.includes(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(isShell ? SHELL : url.href);
    return cached || fetch(request);
  })());
});
