// sw.js — keeps the PREVIEW on the device (tools/publish.js --preview writes it; 8623bde · 2026-12-15 05:15): its own scope (this folder) and its own caches
const CACHE = 'ghpreview-' + "22b137653d-a654bec3ccd7";
const FILES = ["./","index.html","game.22b137653d.js","sfx.a654be8ff5.js","sfxg.c3ccd76e94.js","js/lib/three.min.js","manifest.json","icon.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('ghpreview-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
