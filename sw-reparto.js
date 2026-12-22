/* ============================================================
   Los Taquealex · Reparto v17 (20-dic-2026) — Service Worker (sw-reparto.js)
   ------------------------------------------------------------
   · Cachea el SHELL de la página (HTML, manifiesto e iconos)
     para que la app abra sin internet tras la primera visita.
   · Los DATOS de Supabase (pedidos, sesión) NUNCA se cachean:
     son de otro origen y siempre van por red.
   · Maneja el push (muestra la notificación) y el toque en la
     notificación (abre o enfoca la página de Reparto).
   ============================================================ */
var CACHE = "taquealex-reparto-v17";
var SHELL = [
  "./repartidor.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function(u){ return c.add(u).catch(function(){}); }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('taquealex-reparto-') === 0 && k !== CACHE;
      }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  /* Otro origen (Supabase, OSRM, Nominatim…): siempre red,
     nunca caché. Aquí viajan los pedidos y la sesión. */
  if (url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") {
    /* Solo Reparto: nunca interceptar POS/menú de la misma carpeta. */
    if (url.pathname.indexOf("repartidor.html") === -1) return;
    e.respondWith(fetch(e.request).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function(c){ c.put("./repartidor.html", copy); }); return r; }
      return caches.match("./repartidor.html").then(function(hit){ return hit || r; });
    }).catch(function () {
      return caches.match("./repartidor.html");
    }));
    return;
  }
  /* Archivos del shell en este origen: caché primero. */
  e.respondWith(caches.match(e.request).then(function (hit) {
    return hit || fetch(e.request);
  }));
});

self.addEventListener("push", function (e) {
  var data = {};
  try {
    if (e.data) data = e.data.json();
  } catch (err) {
    data = {};
  }
  var title = data.title || "🛵 Nuevo pedido a domicilio";
  var body = data.body || "Hay un pedido nuevo esperando entrega.";
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: data.tag || "nuevo-pedido",
    renotify: true,
    data: { url: data.url || "./repartidor.html", orderId: data.orderId || null }
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || "./repartidor.html";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf("repartidor.html") !== -1) {
        var c = list[i];
        var dia = null;
        try { dia = new URL(url, self.location.href).searchParams.get("dia"); } catch (err) {}
        if (c.postMessage) c.postMessage({ type: "lt-open-order", orderId: e.notification.data.orderId, dia: dia });
        return c.focus();
      }
    }
    return clients.openWindow(url);
  }));
});

/* v17: si el navegador rota/expira la suscripción push, se recrea
   sola y se avisa a la página para que la re-guarde en la base. */
self.addEventListener("pushsubscriptionchange", function (e) {
  var opts = (e.oldSubscription && e.oldSubscription.options) || { userVisibleOnly: true };
  e.waitUntil(
    self.registration.pushManager.subscribe(opts).catch(function () { return null; })
      .then(function () {
        return clients.matchAll({ type: "window", includeUncontrolled: true });
      }).then(function (list) {
        list.forEach(function (c) {
          if (c.postMessage) c.postMessage({ type: "lt-push-resubscribed" });
        });
      })
  );
});
