// Sobe esta versão sempre que alterares recursos estáticos.
const CACHE_NAME = 'raizdigital-v23';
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
  './js/legacy.js',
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
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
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
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(request) {
  let cache;
  try {
    cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
  } catch (error) {
    console.warn('Não foi possível ler a cache local.', error);
  }

  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    if (request.mode === 'navigate') {
      try {
        cache = cache || await caches.open(CACHE_NAME);
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      } catch (cacheError) {
        console.warn('Não foi possível carregar a página offline em cache.', cacheError);
      }
    }
    return new Response('Este recurso não está disponível offline.', {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  if (response?.status === 200 && new URL(request.url).origin === self.location.origin) {
    try {
      cache = cache || await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    } catch (error) {
      console.warn('Não foi possível guardar o recurso na cache offline.', error);
    }
  }
  return response;
}
