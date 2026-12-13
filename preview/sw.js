// sw.js — keeps the PREVIEW on the device (tools/publish.js --preview writes it; 63cd592 · 2026-12-13 12:54): its own scope (this folder) and its own caches
const CACHE = 'ghpreview-' + "d01d5f823d-8bac29a3ae02";
const FILES = ["./","index.html","game.d01d5f823d.js","sfx.8bac292fb8.js","sfxg.a3ae02d32d.js","js/lib/three.min.js","manifest.json","icon.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('ghpreview-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
