/* MusicDetectStudio — registro del service worker (J17: PWA instalable).
 *
 * Solo esto, sin ventana ni botón: la instalación la decide la persona
 * («Añadir a pantalla de inicio» del navegador o el aviso de instalación
 * de Chrome). Si hubiera un botón de instalar aquí dentro, llevaría texto
 * traducible y eso es la zona de i18n que está ocupada — aparcado en
 * PENDIENTES.md.
 *
 * Sin aviso si falla: el registro es mejora, no requisito. Si el
 * navegador no soporta service worker o la página no está en contexto
 * seguro, la app funciona igual que siempre.
 *
 * Se evalúa en node por pwa_prueba.js: por eso comprueba `typeof
 * navigator`/`typeof window` antes de tocar nada.
 */
(function () {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  if (typeof window === "undefined" || !window.addEventListener) return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js").catch(function () {
      /* Silencio a propósito: ver ESTADO §33.35 */
    });
  });
})();
