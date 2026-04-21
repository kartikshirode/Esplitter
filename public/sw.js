const VERSION = 'esplitter-v3';
const ASSETS = ['/', '/index.html', '/styles.css', '/app.js', '/db.js', '/vendor/dexie.min.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (!/^https?:$/.test(url.protocol)) return;
  if (url.pathname.startsWith('/api/')) return;
  if (event.request.method !== 'GET') return;

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(event.request);
    if (cached) {
      fetch(event.request).then(r => {
        if (r.ok) cache.put(event.request, r.clone()).catch(() => {});
      }).catch(() => {});
      return cached;
    }
    try {
      const res = await fetch(event.request);
      if (res.ok) cache.put(event.request, res.clone()).catch(() => {});
      return res;
    } catch {
      return cached || Response.error();
    }
  })());
});
