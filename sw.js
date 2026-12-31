/* ==========================================================================
   Raiz Digital — Service Worker (app instalável + offline)
   Estratégia cache-first para os ficheiros da app; os dados ficam no
   IndexedDB do navegador e nunca saem do dispositivo.
   Para atualizar a cache, mudar a versão abaixo (ex.: v2, v3...).
   ========================================================================== */

const CACHE = "raiz-digital-v13";

const FICHEIROS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./logo-mark.png",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FICHEIROS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(nomes.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((emCache) => {
      if (emCache) return emCache;
      return fetch(request)
        .then((resposta) => {
          if (resposta && resposta.status === 200) {
            const copia = resposta.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copia));
          }
          return resposta;
        })
        .catch(() => {
          if (request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return new Response("", { status: 504, statusText: "Offline" });
        });
    })
  );
});
