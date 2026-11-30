// Network-first: always fetch the newest version when online (auto-update),
// fall back to the cached copy when offline.
const CACHE = 'breathe-cache';
const FILES = ['./', 'index.html', 'style.css', 'js/patterns.js', 'js/app.js', 'icon.svg', 'manifest.webmanifest',
  'audio/breath-in.mp3', 'audio/breath-out.mp3', 'audio/pump-in.mp3', 'audio/pump-out.mp3', 'audio/bell.mp3'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
