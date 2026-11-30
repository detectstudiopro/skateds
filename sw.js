/* sw.js — LOCAL/DEBUG: desactiva el service worker.

   El SW antiguo cachea por RUTA (ignora el ?v= e incluso ?r=1) y devuelve
   siempre el index.html/JS/CSS viejos: por eso en el móvil no se veían los
   cambios de diseño ni el color real del modo Día seguían apareciendo los
   ficheros cacheados pese a subir la versión.

   Esta versión, en cuanto el navegador la detecta (siempre pide /sw.js por
   red), se instala, BORRA todas las cachés y se DESREGISTRA. A partir de ahí
   no hay SW que intercepte: la app carga siempre del servidor, con el diseño
   y los colores reales. Es solo para pruebas locales; NO es para producción
   (el SW de producción es el que está en git antes de este cambio). */
self.addEventListener("install", function (event) {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    try {
      if (self.caches && self.caches.keys) {
        var claves = await self.caches.keys();
        for (var i = 0; i < claves.length; i++) {
          await self.caches.delete(claves[i]);
        }
      }
    } catch (e) { /* sin cachés: nada que borrar */ }
    try { await self.registration.unregister(); } catch (e) { /* ya fuera */ }
    try { await self.clients.claim(); } catch (e) { /* sin clientes: da igual */ }
  })());
});

/* Sin fetch handler: nada se sirve desde caché. */