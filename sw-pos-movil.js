// Service worker del Punto de Venta MÓVIL Los Taquealex (v47.12).
// Igual que el de la tablet, pero con caché y página propias, para no
// compartir ni reemplazar el service worker de la tablet.
// Su función principal es permitir que la página se instale como app
// (pantalla completa, sin barra del navegador). Siempre busca la versión
// más nueva de la página en la red; la caché solo es respaldo sin conexión.
const CACHE = 'taquealex-pos-movil-v47.12';
const PAGE = 'punto-de-venta-movil-los-taquealex.html';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.add(PAGE)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('taquealex-pos-movil-') && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.search.indexOf('lt_vcheck') !== -1 || url.search.indexOf('lt_update') !== -1) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
