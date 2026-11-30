/* MusicDetectStudio — Helper común de AudioContext.
 *
 * Por qué existe: la app creaba un AudioContext en doce sitios distintos y
 * cada uno se defendía del mismo problema de Safari a su manera: Safari
 * deja el contexto SUSPENDIDO si se creó sin gesto del usuario, lo vuelve a
 * suspender al pasar la app a segundo plano y en iOS el estado se llama
 * "interrupted" (ni siquiera "suspended"). El editor ya lo resuelve a mano
 * (editor-musical-ui.js, ensureCtx) y multipista tiene su propio resume.
 *
 * Este módulo NO sustituye a esos motores (funcionan y están probados):
 * es el punto de entrada común para los módulos MIDI nuevos, con las tres
 * reglas que ya aprendió esta app a base de fallos:
 *   1. el contexto se crea en diferido y se REANUDA en el gesto del usuario;
 *   2. se escucha "statechange" y la vuelta de segundo plano, porque Safari
 *      no avisa de que se quedó mudo;
 *   3. un solo contexto compartido: cada AudioContext cuesta ~10 MB y los
 *      navegadores ponen un límite duro de contextos abiertos.
 *
 * Uso:
 *   var ctx = MDS.audio.listo();   // dentro de un clic: crea + reanuda
 *   MDS.audio.despertar(ctx);      // por si quedó suspendido más tarde
 */

(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};

  var _ctx = null;
  var _escuchando = false;

  function fabrica() {
    return raiz.AudioContext || raiz.webkitAudioContext;
  }

  /* Reanudar un contexto parado. No lanza: un resume() rechazado (por
   * ejemplo, sin gesto todavía) no debe tumbar a quien llamó. */
  function reanimar(ctx) {
    if (!ctx) return false;
    var parado = ctx.state === "suspended" || ctx.state === "interrupted";
    if (parado && typeof ctx.resume === "function") {
      try {
        var p = ctx.resume();
        if (p && typeof p.catch === "function") p.catch(function () {});
      } catch (e) { /* el navegador dirá que no; no es fatal */ }
    }
    return parado;
  }

  /* Safari/iOS: el contexto que estaba sonando queda "interrupted" al volver
   * de segundo plano y NADIE lo reanuda si nadie se entera. Un listener
   * "statechange" más la vuelta de visibilidad cubren los dos casos. */
  function escuchar(ctx) {
    if (_escuchando || !ctx) return;
    _escuchando = true;
    if (typeof ctx.addEventListener === "function") {
      ctx.addEventListener("statechange", function () { reanimar(ctx); });
    }
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) reanimar(ctx);
      });
    }
  }

  var Audio = {

    /* ¿Este navegador tiene Web Audio? Sin daño si no. */
    soportado: function () {
      return typeof fabrica() === "function";
    },

    /* El contexto compartido. Se crea a la primera; si estaba cerrado (se
     * llamó a cerrar), se vuelve a crear. No reanuda: eso lo hace listo(). */
    obtener: function () {
      if (!this.soportado()) return null;
      if (!_ctx || _ctx.state === "closed") {
        _ctx = new (fabrica())();
        _escuchando = false;      // el contexto nuevo aún no tiene listeners
      }
      escuchar(_ctx);
      return _ctx;
    },

    /* Reanudar si estuviera parado. Devuelve true si había algo que
     * reanimar (aunque el resume siga en vuelo). */
    despertar: function (ctx) {
      return reanimar(ctx || _ctx);
    },

    /* Llamar DENTRO del gesto del usuario (clic de Reproducir): crea el
     * contexto si no existía y lo reanuda si Safari lo tenía parado.
     * Devuelve el contexto, o null si el navegador no tiene Web Audio. */
    listo: function () {
      var ctx = this.obtener();
      if (!ctx) return null;
      reanimar(ctx);
      return ctx;
    },

    /* Cerrar el contexto compartido (libera ~10 MB). Los motores que
     * guardaron nodos de este contexto deben dejar de usarlo antes. */
    cerrar: function () {
      if (_ctx && typeof _ctx.close === "function") {
        try { _ctx.close(); } catch (e) { /* ya estaba cerrado */ }
      }
      _ctx = null;
      _escuchando = false;
    }
  };

  MDS.audio = Audio;
})(typeof window !== "undefined" ? window : globalThis);
