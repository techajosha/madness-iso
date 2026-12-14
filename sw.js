// sw.js — keeps the game on the device (tools/publish.js writes it; 9ef1743 · 2026-12-14)
const CACHE = 'madness-' + "566b41470f-a654bea3ae02";
const FILES = ["./","index.html","game.566b41470f.js","sfx.a654be8ff5.js","sfxg.a3ae02d32d.js","js/lib/three.min.js","manifest.json","icon.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('madness-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if ((new URL(e.request.url).pathname + '/').startsWith(new URL('preview/', self.registration.scope).pathname)) return;   // the preview has its own worker and caches (preview/sw.js)
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
