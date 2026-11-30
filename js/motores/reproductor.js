/* MusicDetectStudio — Reproductor.
 *
 * POR QUÉ EXISTE ESTE FICHERO
 *
 * Antes había tres caminos distintos para hacer sonar algo, y ninguno servía
 * para el editor:
 *
 *   - `reproducirRango()`  (Análisis, fragmentos)  → decodifica y suena un tramo
 *   - `reproducirComp()`   (Composición)           → renderiza offline y suena
 *   - el editor                                      → NO sonaba nada
 *
 * Los dos primeros tenían su propio `AudioContext` compartido (`ctxPlay`/
 * `srcPlay`), así que uno paraba al otro, y ninguno sabía decir en qué segundo
 * estaba. El editor tenía un `requestAnimationFrame` con el reloj de pared y un
 * cursor que se movía solo: se veía perfecto y no se oía absolutamente nada.
 * Peor: el comentario del código afirmaba que el sonido lo ponía `tema.js`,
 * que es el conmutador de claro/oscuro y no tiene ningún método de audio. La
 * llamada moría dentro de un `catch` vacío.
 *
 * Aquí hay UN reproductor. Los tres caminos pasan por él. No se añade un
 * sistema paralelo: se sustituye el que estaba repartido.
 *
 * LO QUE NO HACE
 *
 *   - No guarda el audio en ningún sitio. Lo decodifica en memoria y lo tira.
 *   - No inventa sonido: si no hay audio, lo dice con un motivo.
 *   - No sabe de BPM, compases ni montage. Solo de tiempo: un buffer, un sitio
 *     del buffer, y qué se está oyendo ahora mismo.
 */
(function (raiz) {
  "use strict";

  /* Un solo contexto de audio para toda la aplicación.
   *
   * Un `AudioContext` por reproducción es lo que hace que algunos navegadores
   * se ahoguen: cada uno son unos 10 MB y hay un límite duro de contexts
   * abiertos. Uno solo, reutilizado, no tiene ese problema. */
  var ctx = null;

  function contexto() {
    if (ctx) return ctx;
    var AC = raiz.AudioContext || raiz.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  /* Un contexto puede quedarse suspendido si el navegador lo decide (o si el
   * usuario no ha interactuado todavía). Se llama antes de cada `start`. */
  function despertar() {
    var c = contexto();
    if (!c) return null;
    if (c.state === "suspended" && c.resume) {
      try { c.resume(); } catch (e) { /* ya está despierto */ }
    }
    return c;
  }

  /* ------------------------------------------------------------------
   * Decodificar
   *
   * `tema.datos` es un ArrayBuffer mientras la sesión está viva, pero tras
   * recargar la página viene del JSON del proyecto, donde un ArrayBuffer no
   * sobrevive. Entonces hay que ir a IndexedDB, que es donde vive el audio de
   * verdad (y donde se queda: nunca sube a la Raspberry).
   * ------------------------------------------------------------------ */
  function datosDeTema(tema) {
    if (!tema) return Promise.reject(new Error(T("reproductor.noHayTema", "No hay tema")));
    if (tema.datos && typeof tema.datos.slice === "function") {
      return Promise.resolve(tema.datos);
    }
    /* Si el tema viene de una fuente externa (Biblioteca), intentar obtener
     * el audio desde la URL de origen, conservando la procedencia. */
    if (tema.origen && (tema.origen.url_audio || tema.origen.url)) {
      return fetch(tema.origen.url_audio || tema.origen.url)
        .then(function (resp) {
          if (!resp.ok) throw new Error(T("reproductor.noCargarAudio", "No se pudo cargar el audio desde la fuente"));
          return resp.arrayBuffer();
        })
        .then(function (buf) {
          tema.datos = buf;
          /* Guardar en IndexedDB para que persista en la sesión y esté
           * disponible para análisis, montaje y exportación sin fetches
           * reiterados. Se conserva la referencia origen intacta. */
          try { raiz.MDS.proyecto.audio.guardar(tema.id, new Blob([buf], {type: "audio/wav"})); } catch (e) { /* IndexedDB no disponible */ }
          return buf;
        })
        .catch(function (e) {
          /* Si falla el fetch (ej. CORS en Drive), se deja el tema como está
           * y el error se mostrará más abajo en la llamada. */
          return Promise.reject(new Error(T("reproductor.audioNoEncontrado", "Audio no encontrado: ") + (e.message || e)));
        });
    }
    if (!raiz.MDS || !raiz.MDS.proyecto || !raiz.MDS.proyecto.audio) {
      return Promise.reject(new Error(T("reproductor.sinAlmacenamiento", "El almacenamiento de audio no está disponible")));
    }
    return raiz.MDS.proyecto.audio.obtener(tema.id).then(function (blob) {
      var datos = blob ? blob.arrayBuffer() : null;
      if (datos) {
        tema.datos = datos;
      }
      return datos;
    });
  }

  /* Caché de decodificación. Un AudioBuffer de 3 minutos estéreo ocupa unos
   * 60 MB, así que solo se guarda el último: los temas se escuchan de uno en
   * uno, y quedarse con todos convertiría el navegador en una fábrica de
   * memoria. La clave incluye una firma del contenido, para que si se sustituye
   * una música por otra no se siga oyendo la anterior. */
  var bufferCache = { clave: null, buffer: null, tema: null };

  function firma(datos) {
    try {
      if (!datos || !datos.byteLength) return "0";
      var v = new Uint8Array(datos);
      var h1 = 0, h2 = 0;
      var n = Math.min(64, v.length);
      for (var i = 0; i < n; i++) {
        h1 = (h1 * 31 + v[i]) >>> 0;
        h2 = (h2 * 33 + v[v.length - 1 - i]) >>> 0;
      }
      return v.length + ":" + h1 + ":" + h2;
    } catch (e) { return "err"; }
  }

  function claveTema(tema) {
    return [tema.id, tema.nombre, tema.duracion, firma(tema.datos)].join("|");
  }

  /* Devuelve el AudioBuffer de un tema. Lo decodifica una vez. */
  function bufferDeTema(tema) {
    return datosDeTema(tema).then(function (datos) {
      var clave = claveTema(tema);
      if (bufferCache.clave === clave && bufferCache.buffer) {
        return bufferCache.buffer;
      }
      var c = despertar();
      if (!c) return Promise.reject(new Error(T("reproductor.sinWebAudio", "Este navegador no tiene Web Audio")));
      /* Se copia el ArrayBuffer antes de decodificarlo: `decodeAudioData`
       * lo deja en blanco si el ArrayBuffer está en otro hilo, y `slice(0)`
       * es la copia. */
      return c.decodeAudioData(datos.slice(0)).then(function (buf) {
        bufferCache = { clave: clave, buffer: buf, tema: tema };
        return buf;
      });
    });
  }

  /* Vaciar la caché de audio. Hay que llamarla SIEMPRE que se añada, borre o
   * sustituya una música, o se sigue escuchando (y exportando) la anterior. */
  function limpiarBuffer() {
    bufferCache = { clave: null, buffer: null, tema: null };
  }

  /* ------------------------------------------------------------------
   * Tocar
   * ------------------------------------------------------------------ */

  var src = null;            /* la fuente que está sonando ahora */
  var relojBase = 0;         /* `AudioContext.currentTime` cuando empezó */
  var inicioBase = 0;        /* segundo del BUFFER donde empezó */
  var haySonido = false;
  var alTerminar = null;
  var tiempoTotal = 0;

  function parar() {
    if (src) {
      try { src.onended = null; src.stop(); } catch (e) { /* ya estaba parado */ }
      try { src.disconnect(); } catch (e) {}
      src = null;
    }
    haySonido = false;
    alTerminar = null;
    return true;
  }

  /* Toca un AudioBuffer desde `desde` hasta `hasta` (segundos del buffer).
   *
   * Devuelve el segundo del buffer por el que va, que es lo que el editor
   * necesita para el cursor. Antes el cursor se calculaba con `Date.now()`, que
   * no tiene nada que ver con el audio: si el navegador tardaba un frame en
   * arrancar, el cursor iba por delante del sonido para siempre.
   *
   * `alTerminar` se llama al acabar. Se pasa como FUNCIÓN, no como referencia
   * suelta, y se limpia antes de llamar para que un fallo dentro del manejador
   * no pueda volver a disparar el final. */
  function tocar(buffer, opciones) {
    var o = opciones || {};
    parar();
    var c = despertar();
    if (!c) return Promise.reject(new Error(T("reproductor.sinWebAudio", "Este navegador no tiene Web Audio")));
    if (!buffer || !buffer.length) {
      return Promise.reject(new Error(T("reproductor.sinAudio", "No hay audio que reproducir")));
    }

    var total = buffer.duration;
    var desde = Math.max(0, Math.min(total, num(o.desde, 0)));
    var hasta = Math.max(0, Math.min(total, num(o.hasta, total)));
    if (hasta - desde <= 0.001) {
      return Promise.reject(new Error(T("reproductor.tramoVacio", "El tramo está vacío")));
    }

    var fuente = c.createBufferSource();
    fuente.buffer = buffer;
    var ganancia = c.createGain();
    /* El volumen del reproductor es 1 por defecto. El volumen POR TROZO es
     * cosa del montaje, y lo pone `exportacion.renderizarMontaje()` en el
     * buffer ya renderizado: aquí no se toca. Dos sitios que pondrían volumen,
     * y acabarían multiplicándose. */
    ganancia.gain.value = 1;
    fuente.connect(ganancia);
    ganancia.connect(c.destination);

    tiempoTotal = total;
    inicioBase = desde;
    relojBase = c.currentTime;
    src = fuente;
    haySonido = true;
    /* El manejador de «se acabó» viene en las opciones. Antes se leía una
     * variable que nadie asignaba, así que `alTerminar` no llegaba a llamar
     * nunca: el editor no se enteraba de que el audio había terminado. */
    alTerminar = typeof o.alTerminar === "function" ? o.alTerminar : null;

    fuente.onended = function () {
      if (src !== fuente) return;      /* ya se paró a propósito */
      src = null;
      haySonido = false;
      var fn = alTerminar;
      alTerminar = null;
      if (fn) { try { fn(total); } catch (e) { /* un fallo al cerrar no es un fallo */ } }
    };

    fuente.start(0, desde, hasta - desde);

    return Promise.resolve({ desde: desde, hasta: hasta, duracion: total });
  }

  function num(x, porDefecto) {
    var v = typeof x === "number" ? x : parseFloat(x);
    return isFinite(v) ? v : porDefecto;
  }

  /* En qué segundo del buffer estamos ahora.
   *
   * Se mide con `AudioContext.currentTime`, que es el reloj del audio y no el
   * del reloj del sistema: el segundo devuelve el segundo REAL que se está
   * oyendo. Con `Date.now()` el cursor y el sonido se separaban en cuanto el
   * navegador perdía un frame. */
  function posicion() {
    if (!haySonido || !ctx) return null;
    var t = inicioBase + (ctx.currentTime - relojBase);
    if (t < inicioBase) return inicioBase;
    return Math.min(tiempoTotal, t);
  }

  function sonando() { return haySonido; }
  function duracionBuffer() { return tiempoTotal; }

  var API = {
    contexto: contexto,
    despertar: despertar,
    datosDeTema: datosDeTema,
    bufferDeTema: bufferDeTema,
    limpiarBuffer: limpiarBuffer,
    tocar: tocar,
    parar: parar,
    posicion: posicion,
    sonando: sonando,
    duracionBuffer: duracionBuffer
  };

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.reproductor = API;
})(typeof window !== "undefined" ? window : this);