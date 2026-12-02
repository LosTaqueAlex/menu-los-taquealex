/* Service worker del Punto de Venta Los Taquealex — v2 (MODO SIN INTERNET).
   Novedad v2: al INSTALARSE precarga la app completa (la página, el logo
   y el manifiesto), para que el POS ABRA sin conexión aunque sea la
   primera vez que se abre tras instalar el SW. Antes (v1) la caché se
   llenaba solo con lo que se iba pidiendo, y la página principal podía
   no quedar guardada en la primera visita.
   Solo atiende archivos propios (mismo origen): red primero, caché como
   respaldo. Nunca intercepta la base de datos (Supabase) ni otros
   orígenes: los datos del negocio siempre van en vivo a la red, y el
   modo local del POS trabaja con su propia bandeja de salida. */
var CACHE = "lt-pos-v2";
var PRECACHE = ["./", "assets/logo.jpg", "manifest-pos.webmanifest"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* Cada archivo se precarga por separado: si uno falla (nombre
         distinto al exportar), los demás sí quedan guardados. */
      return Promise.all(PRECACHE.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        /* Navegación sin conexión y sin copia exacta: sirve la app
           guardada (la entrada del scope) para que el POS abra igual. */
        if (e.request.mode === "navigate") return caches.match("./", { ignoreSearch: true });
        return hit;
      });
    })
  );
});
