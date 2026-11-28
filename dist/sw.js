const CACHE_PREFIX = 'bathymetry-playground-';
const CACHE_NAME = CACHE_PREFIX + 'v5';
const APP_SHELL = [
  '/',
  '/index.html',
  '/conference.html',
  '/style.css',
  '/app.js',
  '/install.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const entries = await Promise.all(APP_SHELL.map(async path => {
      const response = await fetch(path, { cache: 'reload' });
      const finalUrl = new URL(response.url);
      const aliases = path === '/conference.html' ? ['/conference', '/conference/']
        : path === '/index.html' ? ['/']
        : path === '/' ? ['/index.html'] : [];
      if (!response.ok || finalUrl.origin !== self.location.origin ||
          ![path, ...aliases].includes(finalUrl.pathname)) {
        throw new Error('Could not cache ' + path);
      }
      // A followed redirect cannot be replayed as a navigation response.
      const saved = response.redirected
        ? new Response(await response.blob(), {
            headers: { 'Content-Type': response.headers.get('Content-Type') || 'text/html; charset=utf-8' }
          })
        : response;
      return [path, saved];
    }));
    await Promise.all(entries.map(([path, response]) => cache.put(path, response)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(
        names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map(name => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      const path = ['/conference', '/conference/'].includes(url.pathname)
        ? '/conference.html' : url.pathname;
      return (await cache.match(path)) ||
        new Response('Offline. Reconnect and try again.', { status: 503 });
    }));
  } else if (APP_SHELL.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE_NAME)
      .then(cache => cache.match(request))
      .then(cached => cached || fetch(request)));
  }
});
