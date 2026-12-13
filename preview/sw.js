// sw.js — keeps the PREVIEW on the device (tools/publish.js --preview writes it; ebb5b18 · 2026-12-13 18:17): its own scope (this folder) and its own caches
const CACHE = 'ghpreview-' + "1be3c7f0b2-a654bea3ae02";
const FILES = ["./","index.html","game.1be3c7f0b2.js","sfx.a654be8ff5.js","sfxg.a3ae02d32d.js","js/lib/three.min.js","manifest.json","icon.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('ghpreview-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
