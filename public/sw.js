importScripts('./config.js', './assets.js');
const CACHE = 'flight-__BUILD__';
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(self.ASSETS.map(a => new Request(a, { cache: 'reload' })));
  await self.skipWaiting();
})()));
// The old copy is only removed after the new one has fully downloaded.
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('flight-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), home = self.registration.scope;
  if (e.request.method !== 'GET' || !url.href.startsWith(home) || url.href.startsWith(home + 'api/')) return;
  const key = e.request.mode === 'navigate' ? home : url.origin + url.pathname;
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => hit ?? fetch(e.request)));
});
