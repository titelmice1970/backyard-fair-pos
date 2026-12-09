// Offline cache of the app shell. Bump VERSION on every deploy.
const VERSION = 'bypos-v5';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'logo-white.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png',
  'oswald-cyr.woff2', 'oswald-lat.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first with a 3 s limit (so updates arrive when online), cache when offline or slow.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const cached = () => caches.match(e.request, { ignoreSearch: true });
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return r;
  });
  const timeout = new Promise((_, rej) => setTimeout(() => rej('slow'), 3000));
  e.respondWith(Promise.race([net, timeout]).catch(() => cached().then(c => c || net)));
});
