const CACHE_NAME = 'raizdigital-v19';
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './js/app.js',
  './js/backup-reminders.js',
  './js/weather.js',
  './js/db.js',
  './js/seed.js',
  './js/utils.js',
  './js/views/wiki.js',
  './js/views/gardens.js',
  './js/views/lunar.js',
  './js/views/library.js',
  './js/views/tasks.js',
  './js/backup.js',
  './js/views/backup.js',
  './js/views/trash.js',
  './js/views/pests.js',
  './js/views/harvests.js',
  './js/views/inventory.js',
  './js/views/timeline.js',
  './js/views/water.js',
  './js/views/economics.js',
  './icons/icon-192.svg',
  './icons/icon-512.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('raizdigital-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(response => {
        if (!response || response.status !== 200) return response;
        if (event.request.url.startsWith(self.location.origin)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => {
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
