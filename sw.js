// Offline support: app shell cached on install, puzzle data cached as it's used.
// Bump VERSION whenever you change any file, so phones pick up the update.
const VERSION = 'wordy-30';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'chalkboard.jpg', 'manifest.webmanifest',
  'fonts/GeistSerifVF.woff2', 'fonts/heros-regular.woff2', 'fonts/heros-bold.woff2',
  'data/valid.txt', 'data/archaic.txt', 'data/amer.json', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
