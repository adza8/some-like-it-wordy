// Offline support: app shell cached on install, puzzle data cached as it's used.
// Bump VERSION whenever you change any file, so phones pick up the update.
const VERSION = 'wordy-42';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'chalkboard.jpg', 'manifest.webmanifest',
  'fonts/GeistSerifVF.woff2', 'fonts/heros-regular.woff2', 'fonts/heros-bold.woff2',
  'data/valid.txt', 'data/archaic.txt', 'data/amer.json', 'data/forms.json', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // the game's own code and page: always try the network first, so an update shows up straight away;
  // the cached copy is only for when there's no connection
  if (e.request.mode === 'navigate' || /\.(html|js|css|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/')) {
    e.respondWith(caches.open(VERSION).then(c => fetch(e.request, { cache: 'no-cache' })
      .then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })
      .catch(() => c.match(e.request, { ignoreSearch: true }))));
    return;
  }
  // puzzles, fonts, images: cached copy first, refreshed in the background
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
