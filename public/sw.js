// Offline play once installed. Built assets carry a hash in the name and never change: cache first.
// Everything else (the page, models, sounds) goes to the network first and falls back to the copy
// from the last visit, so an update is never held back by the cache.
const CACHE = 'concrete-lax-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const store = (res) => {
    if (res.ok && res.type === 'basic') {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  };
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(store)));
    return;
  }
  e.respondWith(
    fetch(req)
      .then(store)
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match(new URL('./', self.location).href) : Response.error()))),
  );
});
