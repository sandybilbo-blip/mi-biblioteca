/* Permite abrir la app sin conexión. Primero intenta la red, así las actualizaciones llegan solas. */
const CACHE = 'mb-v11.38';
const FILES = ['./', 'index.html', 'styles.css', 'core.js', 'services.js', 'ui.js', 'forms.js', 'views.js', 'share.js', 'app.js', 'zxing.min.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'kalam.woff2', 'extras.js', 'universe.js', 'complete.js', 'cormorant.woff2', 'cormorant-600.woff2', 'cormorant-italic.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('mb-') && x !== CACHE && x !== 'mb-covers-2').map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else if (e.request.destination === 'image') {
    e.respondWith(caches.open('mb-covers-2').then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  }
});
