// sw.js — the "service worker" that makes the app work offline.
// On first visit it downloads every file below into a cache. After that the
// app loads from the cache, even in airplane mode.
// IMPORTANT: bump VERSION whenever any file changes, so phones fetch the update
// (it is picked up in the background and used from the next launch).
const VERSION = 'v1';
const CACHE = `surd-sprint-${VERSION}`;
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/questions.js', 'js/render.js', 'js/storage.js', 'js/charts.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('surd-sprint-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)),
  );
});
