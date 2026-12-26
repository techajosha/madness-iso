// sw.js — keeps THE HOUSE on the device (tools/publish.js --house writes it; 47f476fb · 2026-12-27 02:41): its own scope (this folder) and its own caches
const CACHE = 'ghhouse-' + "626f9dd7f2-a654bec3ccd792570d4a7ed9";
const FILES = ["./","index.html","game.626f9dd7f2.js","sfx.a654be8ff5.js","sfxg.c3ccd76e94.js","sfxw.92570d8c65.js","sfxa.4a7ed992d7.js","js/lib/three.min.js","manifest.json","icon.png","js/cobra-config.js","js/cobra.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('ghhouse-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
