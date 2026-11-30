/* MusicDetectStudio — tema claro / oscuro / automático.
 *
 * «Automático» VA POR HORA: de 7:00 a 19:59 se pinta claro (Día) y el
 * resto oscuro (Noche). No depende de cómo tenga el móvil el «modo
 * oscuro» del sistema: a las 10:41 de la mañana, en automático, la app
 * se ve clara. Se revisa solo —cada minuto y al volver a la app—, así
 * que el cambio de día a noche ocurre sin recargar la página.
 *
 * «Automático» NUNCA deja la interfaz sin tema: se resuelve a «dia» o
 * «noche» y se escribe en `data-tema`. Antes se quitaba el atributo, y
 * el `:root` de la hoja de estilos ES el oscuro: automático era «oscuro
 * siempre», a cualquier hora y sin cambiar jamás.
 *
 * Uso desde el HTML:  <select id="sel-tema"> con valores auto | dia | noche
 */
window.MDS = window.MDS || {};
MDS.tema = (function () {

  var CLAVE = "mds_tema";
  var COCIE = "mds_tema_auto";
  var DIA_DESDE = 7;   // 07:00 …
  var DIA_HASTA = 20;  // … 19:59
  var CADA = 60000;    // revisión del automático: 1 minuto

  function guardado() {
    try { return localStorage.getItem(CLAVE) || "auto"; } catch (e) { return "auto"; }
  }

  /* ¿Es de día AHORA, por el reloj? Única regla de todo el sistema: la
     misma usa el script del <head> (para no pintar dos veces) y este
     módulo. Si se cambia aquí, se cambia allí. */
  function esDeDia() {
    var h = new Date().getHours();
    return h >= DIA_DESDE && h < DIA_HASTA;
  }

  /* «auto», vacío o un valor raro → tema concreto, ya. */
  function resolver(tema) {
    if (tema === "dia" || tema === "noche") return tema;
    return esDeDia() ? "dia" : "noche";
  }

  function quererAhora() {
    return resolver(guardado());
  }

  function aplicar(tema) {
    var concreto = resolver(tema);
    /* Siempre concreto: «dia» pinta claro y «noche» deja el `:root`
       oscuro de la hoja. Ninguno de los dos deja la app a medio vestir. */
    document.documentElement.setAttribute("data-tema", concreto);
    try {
      if (tema === "auto") document.cookie = COCIE + "=" + concreto + ";path=/;max-age=31536000;samesite=lax";
    } catch (e) { /* sin cookies: da igual */ }
    /* El selector muestra la ELECCIÓN («Auto» sigue seleccionado aunque
       se esté pintando el claro), no el color resuelto. */
    var sel = document.getElementById("sel-tema");
    if (sel && sel.value !== tema) sel.value = tema;
  }

  function poner(valor) {
    try {
      if (valor === "auto") localStorage.removeItem(CLAVE);
      else localStorage.setItem(CLAVE, valor);
    } catch (e) { /* modo privado: no persiste, pero se aplica igual */ }
    /* Aplicar el valor ELEGIDO directamente (no volver a deducirlo de
       localStorage, que en privada puede no haberse guardado y recaía en
       Auto/noche, dejando «Día» en oscuro). */
    aplicar(valor);
  }

  var vigilando = false;
  function vigilarAuto() {
    if (vigilando) return;
    vigilando = true;
    var revisar = function () {
      /* Solo el automático se revisa: en Día o Noche manda el usuario. */
      if (guardado() === "auto") aplicar("auto");
    };
    /* Pasan las 20:00 (o las 7:00) con la app abierta: cambia solo. */
    setInterval(revisar, CADA);
    /* El móvil estuvo en segundo plano toda la tarde: al volver, se
       pone al día antes de que se vea un fotograma con el tema viejo. */
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) revisar();
    });
    window.addEventListener("focus", revisar);
    window.addEventListener("pageshow", revisar);
  }

  function iniciar() {
    // Pinta antes de nada, para que no haya un destello del tema equivocado.
    aplicar(quererAhora());

    var sel = document.getElementById("sel-tema");
    if (sel) {
      sel.value = guardado();
      sel.onchange = function () { poner(sel.value); };
    }

    vigilarAuto();
  }

  return {
    iniciar: iniciar,
    aplicar: aplicar,
    poner: poner,
    valor: guardado
  };
})();