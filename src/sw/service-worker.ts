interface ExtendableEventLike extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface FetchEventLike extends ExtendableEventLike {
  request: Request;
  respondWith(response: Promise<Response>): void;
}

interface ServiceWorkerScope {
  addEventListener(type: 'install' | 'activate', listener: (event: ExtendableEventLike) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEventLike) => void): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
}

const sw = self as unknown as ServiceWorkerScope;
// O vite-plugin-pwa substitui esta expressão pelo manifesto de pré-cache no build.
// @ts-expect-error __WB_MANIFEST é injetado pelo vite-plugin-pwa.
const manifest: Array<{ url: string; revision: string | null }> = self.__WB_MANIFEST;

function fingerprint(entries: Array<{ url: string; revision: string | null }>): string {
  let hash = 0x811c9dc5;
  for (const entry of entries) {
    const value = `${entry.url}:${entry.revision ?? ''}`;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const uniqueManifest = [...new Map(manifest.map(entry => [entry.url, entry])).values()];
const CACHE_NAME = `raiz-digital-${fingerprint(uniqueManifest)}`;
const PRECACHE = uniqueManifest.map(entry => entry.url);

sw.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => sw.skipWaiting())
  );
});

sw.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('raiz-digital-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => sw.clients.claim())
  );
});

sw.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(handleRequest(event.request));
});

sw.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') void sw.skipWaiting();
});

async function handleRequest(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok && new URL(request.url).origin === new URL(self.location.href).origin) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    if (request.mode === 'navigate') {
      const fallback = await cache.match('index.html') ?? await cache.match('/');
      if (fallback) return fallback;
    }
    return new Response('Este recurso não está disponível offline.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}
