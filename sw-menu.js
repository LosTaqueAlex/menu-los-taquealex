/* sw-menu.js — Service worker del menú digital de pedidos de Los Taquealex.
   Debe vivir EN LA MISMA CARPETA que la página del menú (la raíz del repo),
   porque un service worker solo puede cuidar las páginas de su carpeta.

   Qué hace:
   - Guarda la página y sus recursos locales (logo, fotos de apartados)
     para que el menú se pueda ABRIR y navegar SIN conexión si el cliente
     ya lo había visitado antes.
   - Las fotos remotas de cada producto se guardan de forma oportunista:
     las que el cliente ya vio quedan en caché; las que no, se piden a la
     red y, si no hay conexión, la página muestra la imagen de su apartado
     como respaldo (el onerror que ya trae).
   - NUNCA intercepta los envíos de pedidos (POST a Supabase) ni guarda
     respuestas de la API: los datos del negocio siempre van frescos por
     la red, y si no hay red la propia página guarda el pedido en el
     teléfono del cliente hasta que vuelva el internet.

   Al publicar una versión nueva del menú, sube también este archivo y
   cambia el número de CACHE (v1 -> v2) para que los teléfonos tomen la
   versión nueva y borren la anterior. */
var CACHE = "lt-menu-v2";
var SHELL = [
  "./",
  "index.html",
  "assets/logo.jpg",
  "assets/hero.webp",
  "assets/tacos.jpg",
  "assets/chilaquiles.jpg",
  "assets/huevos.jpg",
  "assets/bebidas.jpg"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return; // pedidos y lecturas POST: red directa, sin tocar
  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* Navegación (abrir la página): red primero, para ver cambios al
     instante cuando hay internet; sin conexión se sirve la copia
     guardada de la última visita. */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put("index.html", copy); });
        return res;
      }).catch(function () {
        return caches.match("index.html", { ignoreSearch: true }).then(function (m) {
          return m || caches.match("./", { ignoreSearch: true });
        });
      })
    );
    return;
  }

  /* Recursos del propio sitio (fotos locales, etc.): caché primero y,
     si no están, red y se guardan para la próxima. */
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        });
      })
    );
    return;
  }

  /* Fotos remotas de productos y fuentes: caché oportunista (lo ya visto
     queda guardado). Si no hay caché ni red, la petición falla y la
     página usa su imagen de respaldo, como siempre. */
  var dest = req.destination;
  if (dest === "image" || dest === "font" || dest === "style" ||
      url.hostname.indexOf("unsplash.com") >= 0 ||
      url.hostname.indexOf("wikimedia.org") >= 0 ||
      url.hostname.indexOf("fonts.g") >= 0) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && (res.ok || res.type === "opaque")) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        });
      })
    );
    return;
  }

  /* Todo lo demás (lecturas GET de Supabase/OSRM/Nominatim, WhatsApp):
     red directa, sin caché, para no servir datos viejos del negocio. */
});
