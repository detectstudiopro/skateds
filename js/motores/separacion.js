/* MusicDetectStudio — Separation Engine (interfaz intercambiable).
 *
 * Motor principal: web-audio-separation (MIT) + UVR_MDXNET_KARA_2 (MIT).
 * Procesa en el navegador mediante ONNX Runtime Web (WebGPU/WASM).
 * El modelo (~53 MB) se descarga del primer uso y se cachea en el navegador.
 * Sin servidor, sin claves, sin dependencias globales.
 *
 * Interfaz:
 *   MDS.motores.separacion.separar(arrayBuffer) -> Promise<Array<{nombre, buffer}>>
 *     Entrada corta tal cual (una sola llamada al motor).
 *   MDS.motores.separacion.separarLargo(entrada, opciones) -> Promise<Array<{nombre, buffer}>>
 *     Entrada de cualquier duración: trocea en bloques, reutiliza UNA
 *     instancia del motor y del modelo, reconstruye con solape y crossfade.
 *     opciones.alProgreso(info) y opciones.debeCancelar() opcionales.
 *   MDS.motores.separacion.estaEnCurso() -> bool
 *
 * POR QUÉ EL TROCEADO
 *    La librería CDN (web-audio-separation@0.3.1) trunca entradas largas,
 *    medido en pruebas reales: una entrada de ~172 s produce salidas de
 *    ~10 s. El troceado externo con solape de 2 s y crossfade equal-power
 *    reconstruye la duración completa.
 */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.separacion = (function () {
  var motores = {};
  var actual = "web-audio-separation";

  /* Estado de los trabajos largos: un solo trabajo en curso. */
  var largoEnCurso = false;
  var NOMBRES_FUENTES = ["Voz", "Instrumental"];

  function registrar(id, motor) { motores[id] = motor; }
  function usar(id) { if (motores[id]) actual = id; }

  function estado() {
    var m = motores[actual];
    return {
      motor: actual,
      disponible: !!(m && m.disponible),
      nombre: m ? m.nombre : "—",
      nota: m ? m.nota : "",
      enCurso: largoEnCurso,
      instalables: Object.keys(motores).map(function (k) {
        return { id: k, nombre: motores[k].nombre,
                 disponible: !!motores[k].disponible };
      })
    };
  }

  function separar(arrayBuffer) {
    var m = motores[actual];
    if (!m || !m.disponible) {
      return Promise.reject(new Error(
        T("sep.noMotor", "Motor de separación no disponible.")
      ));
    }
    return m.separar(arrayBuffer);
  }

  function estaEnCurso() { return largoEnCurso; }

  /* ------------------------------------------------------------------
   * Utilidades del motor real.
   * ------------------------------------------------------------------ */

  /* leerFrecuenciaMuestras(ab) -> número | null
   * Frecuencia de muestreo del CONTENEDOR original, mirando la cabecera:
   * WAV (bytes 24-27) o MP3 (primera trama tras ID3v2). Si no se puede
   * determinar, devuelve null (el remuestreo del navegador decide). */
  function leerFrecuenciaMuestras(ab) {
    try {
      var dv = new DataView(ab);
      if (ab.byteLength > 44 && dv.getUint32(0, false) === 0x52494646) {
        /* "RIFF" + "WAVE" + "fmt " */
        var fmt = dv.getUint32(8, false);
        if (fmt === 0x57415645 && ab.byteLength > 28) return dv.getUint32(24, true);
        return null;
      }
      /* MP3: saltar ID3v2 y localizar la primera trama sincrónica. */
      var off = 0;
      if (ab.byteLength > 10 &&
          (dv.getUint32(0, false) & 0xFFFFFF00) === 0x49443300) { /* "ID3" */
        var t = (dv.getUint8(6) & 127) << 21 | (dv.getUint8(7) & 127) << 14 |
                (dv.getUint8(8) & 127) << 7 | (dv.getUint8(9) & 127);
        off = 10 + t;
      }
      var fin = Math.min(off + 8192, ab.byteLength - 4);
      var TABLAS = { 3: [44100, 48000, 32000], 0: [44100, 48000, 32000],
                     2: [22050, 24000, 16000], 1: [11025, 12000, 8000] };
      for (var o = off; o < fin; o++) {
        if (dv.getUint8(o) !== 0xFF || (dv.getUint8(o + 1) & 0xE0) !== 0xE0)
          continue;
        var version = (dv.getUint8(o + 1) >> 3) & 3;
        var idx = (dv.getUint8(o + 2) >> 2) & 3;
        var tabla = TABLAS[version === 3 ? 0 : version];
        if (version === 1 || !tabla || idx > 2) continue;
        return tabla[idx];
      }
    } catch (e) { /* cabecera no legible: sin dato */ }
    return null;
  }

  /* decodificarAudio(ab) -> Promise<AudioBuffer>
   * Decodifica respetando la frecuencia del original si se puede leer
   * (decodeAudioData resamplea a la frecuencia del contexto). */
  function decodificarAudio(ab) {
    if (!ab || !ab.byteLength) {
      return Promise.reject(new Error(T("sep.bufferVacio", "Buffer de audio vacío.")));
    }
    var srObjetivo = leerFrecuenciaMuestras(ab) || 44100;
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return new Promise(function (res, rej) {
      try {
        var oc = new Ctx(2, 1, srObjetivo);
        oc.decodeAudioData(ab.slice(0), res, rej);
      } catch (e) { rej(e); }
    });
  }

  /* remuestrear(buffer, srFinal) -> Promise<AudioBuffer>
   * Último paso de coherencia: si el motor devuelve otra frecuencia que
   * la del original, se remuestrea con un OfflineAudioContext. */
  function remuestrear(buffer, srFinal) {
    if (!srFinal || buffer.sampleRate === srFinal) {
      return Promise.resolve(buffer);
    }
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    try {
      var oc = new Ctx(buffer.numberOfChannels,
        Math.max(1, Math.round(buffer.duration * srFinal)), srFinal);
      var src = oc.createBufferSource();
      src.buffer = buffer;
      src.connect(oc.destination);
      src.start(0);
      return oc.startRendering();
    } catch (e) {
      return Promise.resolve(buffer); /* sin remuestreo: señal directa */
    }
  }

  /* wavEstereo16(buffer, p0, p1) -> ArrayBuffer (WAV PCM16 estéreo)
   * Codifica el trozo [p0, p1) del AudioBuffer. Mono se duplica (el
   * modelo separa en estéreo); más de 2 canales: primeros 2. */
  function wavEstereo16(buffer, p0, p1) {
    var SR = buffer.sampleRate;
    var n = Math.max(0, p1 - p0);
    var bytes = n * 2 * 2;
    var buf = new ArrayBuffer(44 + bytes);
    var dv = new DataView(buf);
    function ws(o, s) {
      for (var q = 0; q < s.length; q++) dv.setUint8(o + q, s.charCodeAt(q));
    }
    ws(0, "RIFF"); dv.setUint32(4, 36 + bytes, true); ws(8, "WAVE");
    ws(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
    dv.setUint16(22, 2, true); dv.setUint32(24, SR, true);
    dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true);
    dv.setUint16(34, 16, true);
    ws(36, "data"); dv.setUint32(40, bytes, true);
    var canales = buffer.numberOfChannels;
    var c0 = buffer.getChannelData(0);
    var c1 = (canales >= 2) ? buffer.getChannelData(1) : c0;
    var off = 44;
    for (var i = 0; i < n; i++) {
      var a = c0[p0 + i], b = c1[p0 + i];
      a = a < -1 ? -1 : (a > 1 ? 1 : a);
      b = b < -1 ? -1 : (b > 1 ? 1 : b);
      dv.setInt16(off, a * 32767, true); off += 2;
      dv.setInt16(off, b * 32767, true); off += 2;
    }
    return buf;
  }

  /* nivelFundido(i, V_E, k, modo) -> {previo, nuevo}
   *
   * Dos reglas, elegidas por correlación del solape:
   *   - "equal-power": old=cos(x), new=sin(x). Para contenido independiente
   *     evita la caída de potencia del fundido lineal.
   *   - "lineal": old=1-x, new=x. Para contenido correlacionado (música
   *     continua, misma señal en el solape) evita la abolladura del equal-power:
   *     con old=new, el equal-power llega a 1,304x en el centro del solape.
   * El primer bloque no mezcla nada y, si el solape es de una muestra, no hay
   * tramo intermedio. */
  function nivelFundido(i, V_E, k, modo) {
    if (k <= 0 || !(V_E > 1) || i >= V_E) return { previo: 0, nuevo: 1 };
    var x = i / (V_E - 1);
    if (modo === "lineal") {
      return { previo: 1 - x, nuevo: x };
    }
    return {
      previo: Math.cos(Math.PI * 0.5 * x),
      nuevo: Math.sin(Math.PI * 0.5 * x)
    };
  }

  /* modoFundido(dest, origen, q0, V_E) -> "lineal" | "equal-power"
   * Mide la correlación entre lo ya reconstruido y lo que entra. Si son muy
   * parecidos, lo seguro es el fundido lineal; si son independientes, manda
   * el equal-power. No se inventa: si no se puede medir, se usa equal-power. */
  function modoFundido(dest, origen, q0, V_E) {
    if (!(V_E > 1) || !dest || !origen) return "equal-power";
    var paso = Math.max(1, Math.round(V_E / 4000));
    var sx = 0, sy = 0, axx = 0, ayy = 0, axy = 0, n = 0;
    for (var i = 0; i < V_E; i += paso) {
      var t = q0 + i;
      if (t >= dest.length || i >= origen.length) break;
      var x = dest[t], y = origen[i];
      if (!isFinite(x) || !isFinite(y)) continue;
      sx += x; sy += y; axx += x * x; ayy += y * y; axy += x * y; n++;
    }
    if (n < 8) return "equal-power";
    var mx = sx / n, my = sy / n;
    var cov = axy / n - mx * my;
    var vx = axx / n - mx * mx;
    var vy = ayy / n - my * my;
    var corr = cov / Math.sqrt(Math.max(1e-30, vx * vy));
    if (!isFinite(corr)) return "equal-power";
    return corr >= 0.5 ? "lineal" : "equal-power";
  }

  /* medirBuffers(buffers) -> diagnóstico por pista
   * Cuenta lo que no se puede permitir en silencio: NaN/Infinity, clipping,
   * pico y RMS reales. Es de diagnóstico y no altera el audio. */
  function medirBuffers(buffers) {
    return (buffers || []).map(function (b) {
      var pico = 0, suma = 0, sumaNoFinitos = 0, clipping = 0, muestras = 0;
      var canales = b ? b.numberOfChannels : 0;
      for (var c = 0; c < canales; c++) {
        if (!b.getChannelData) continue;
        var d = b.getChannelData(c);
        for (var i = 0; i < d.length; i++) {
          var v = d[i];
          if (!isFinite(v)) { sumaNoFinitos++; continue; }
          var a = v < 0 ? -v : v;
          if (a > pico) pico = a;
          if (a > 1) clipping++;
          suma += v * v;
          muestras++;
        }
      }
      return {
        muestras: muestras,
        pico: +pico.toFixed(6),
        rms: +(muestras ? Math.sqrt(suma / muestras) : 0).toFixed(6),
        noFinitos: sumaNoFinitos,
        clipping: clipping
      };
    });
  }

  /* ------------------------------------------------------------------
   * Motor real: web-audio-separation + UVR_MDXNET_KARA_2 (MIT)
   * ------------------------------------------------------------------ */

  /* Motor real: web-audio-separation + UVR_MDXNET_KARA_2 (MIT).
   *
   * REUTILIZACIÓN DE LA INSTANCIA (medido el 22-10-2026 con checksums):
   * la instancia de `separator` re-crea la sesión ONNX en cada
   * `loadModel()`, y el defecto de CACHED STEMS (21-10-2026: la 2.ª
   * llamada devolvía las pistas de la 1.ª y las canciones largas acababan
   * con el primer bloque repetido) viene de las referencias internas
   * `primarySource`/`secondarySource`, que el motor no limpia entre
   * llamadas. Poniéndolas a null ANTES de cada `separate()` la instancia
   * reutilizada devuelve contenido nuevo en cada llamada (verificado:
   * stem_1 ≠ stem_2 y stem_1 de nuevo = stem_1; con WebGPU aproximada-
   * mente 13 s por llamada de 4 s, sin recargar la sesión). Por eso cada
   * carrera larga usa UNA instancia para todos sus bloques; el guardia de
   * checksums por bloque de `separarLargo()` sigue en pie como red de
   * seguridad: si algún día volviera a aparecer el defecto, la carrera se
   * suspende y no se entrega una mestura arruinada. Una carrera nueva
   * siempre parte de instancia nueva (varias canciones seguidas no
   * comparten estado). El módulo CDN sí se carga una sola vez por página. */
  var moduloListo = null;
  function obtenerModulo() {
    if (moduloListo) return moduloListo;
    moduloListo = (window.__wasModule
      ? Promise.resolve(window.__wasModule)
      : import("https://cdn.jsdelivr.net/npm/web-audio-separation@0.3.1/+esm")
    ).then(function (mod) {
      window.__wasModule = mod;
      return mod;
    });
    moduloListo.catch(function () { moduloListo = null; });
    return moduloListo;
  }

  /* ------------------------------------------------------------------
   * Preparación del modelo (descarga y caché con progreso REAL)
   * ------------------------------------------------------------------
   * La librería baja el modelo dentro de `loadModel()` con un simple
   * `fetch().arrayBuffer()`: no hay progreso, no hay cancelación y el
   * usuario no ve nada hasta que no pasan los ~53 MB. Aquí se prepara
   * el modelo con los MISMOS caminos que usa la propia librería (Cache
   * Storage y la URL exacta de su catálogo), de manera que al llegar a
   * `loadModel()` la caché acierta y no se descarga dos veces; si el
   * navegador no permite guardar en caché (poco espacio, etc.), los
   * bytes se conservan en memoria y se le ceden al separador por su
   * opción `modelUrl` (un blob URL), así que tampoco hay segunda
   * descarga en esta ejecución. Nada se simula: si el servidor no
   * envía `Content-Length`, el progreso se declara indeterminado. */
  var URL_MODELO =
    "https://huggingface.co/AI4future/RVC/resolve/main/UVR_MDXNET_KARA_2.onnx";
  var CACHE_MODELOS = "web-demix2-models"; /* idéntico al de la librería */
  /* Referencias del modelo ACTUAL, no de uno futuro. Tamaño y hash se han
     leído de la propia respuesta de Hugging Face para esta URL:
     x-linked-size = 52786726 y x-xet-hash = SHA-256. No es un hash inventado:
     es el valor que publica el origen para este fichero. */
  var MODELO_BYTES = 52786726;
  var MODELO_SHA256 =
    "3eafe8641235c06f5af4826af1f7b5b9b846e485222a2b201c528a9b6cfbe76b";
  /* ArrayBuffer del modelo si no se pudo cachear; crearSeparador() lo usa
     en los bloques de esta ejecución para no repetir la descarga. */
  var bytesFallbackModelo = null;
  /* El hash solo se calcula una vez por página; no se recalcula en cada
     separación. Se vuelve a false si una verificación falla. */
  var modeloHashVerificado = false;

  /* Verificación de integridad del modelo bajado. Es la comprobación
     mínima que evita cachear bytes corruptos (se han visto navegadores
     entregar trozos de `getReader()` fuera de orden): (1) si el servidor
     declaró Content-Length, los bytes leídos deben medir EXACTAMENTE eso;
     (2) el documento debe empezar con la forma canónica de un ONNX
     ModelProto: campo 1 (ir_version, varint 0x08, versión 3..9) seguido
     de campo 2 (producer_name, 0x12). No es una valicación de contenido
     completo; es un respaldo barato contra trozos en desorden: si no
     cuadra, no se cachea y el motor repite la descarga a su manera
     fiable (fetch().arrayBuffer()). */
  function pareceOnnx(bytes) {
    try {
      var u8 = new Uint8Array(bytes, 0, 4);
      return u8[0] === 0x08 && u8[1] >= 3 && u8[1] <= 9 && u8[2] === 0x12;
    } catch (e) { return false; }
  }

  function bytesValidosModelo(bytes, total) {
    if (total && bytes.byteLength !== total) return false;
    /* Tamaño conocido del modelo actual: aunque el servidor no mande
       Content-Length, una descarga truncada ya no pasa por estructural. */
    if (bytes.byteLength !== MODELO_BYTES) return false;
    return pareceOnnx(bytes);
  }

  function hexDe(ab) {
    var u8 = new Uint8Array(ab), s = "";
    for (var i = 0; i < u8.length; i++) {
      var h = u8[i].toString(16);
      s += (h.length === 1 ? "0" + h : h);
    }
    return s;
  }

  /* sha256Modelo(bytes) -> Promise<hash|null>
   * Si el navegador no ofrece Web Crypto, devuelve null: no se inventa que se
   * comprobó el hash. La validación estructural sigue en pie. */
  function sha256Modelo(bytes) {
    if (!bytes || bytes.byteLength !== MODELO_BYTES) {
      return Promise.resolve(null);
    }
    var c = (typeof window !== "undefined") ? window.crypto : null;
    if (!c || !c.subtle || typeof c.subtle.digest !== "function") {
      return Promise.resolve(null);
    }
    try {
      return c.subtle.digest("SHA-256", bytes).then(function (ab) {
        return hexDe(ab);
      }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  /* verificacionModelo(bytes, total) ->
   *   {aceptable, hash_revisado, motivo}
   * Primero se comprueban tamaño y cabecera ONNX. Si hay Web Crypto, se
   * compara además con el SHA-256 publicado por el origen. */
  function verificacionModelo(bytes, total) {
    if (!bytesValidosModelo(bytes, total)) {
      return Promise.resolve({ aceptable: false, hash_revisado: false,
                               motivo: T("sep.onnx", "tamaño o cabecera ONNX no válidos") });
    }
    /* Una vez comprobado el hash en esta página, no se recalcula: son 53 MB
       y el resultado no cambia mientras no se descargue otro modelo. */
    if (modeloHashVerificado) {
      return Promise.resolve({ aceptable: true, hash_revisado: true,
                               motivo: "sha-256 ya comprobado" });
    }
    return sha256Modelo(bytes).then(function (h) {
      if (h === null) {
        return { aceptable: true, hash_revisado: false,
                 motivo: T("sep.sinCrypto", "sin Web Crypto: validación estructural solamente") };
      }
      if (h !== MODELO_SHA256) {
        modeloHashVerificado = false;
        return { aceptable: false, hash_revisado: true,
                 motivo: "sha-256 distinto al publicado" };
      }
      modeloHashVerificado = true;
      return { aceptable: true, hash_revisado: true,
               motivo: T("sep.shaOk", "sha-256 correcto") };
    });
  }

  /* prepararModelo(opciones) ->
   *   { cacheado: bool, memoria: bool, cancelada: bool, validada: bool }
   * opciones: alEstado(info) con
   *   {evento: preparando|descarga-inicio|descarga|cacheando|cache|listo}
   *   y en descarga: {recibido (bytes), total (bytes|undefined), pct}.
   * debeCancelar() se consulta entre trozos de la descarga; al pedir
   * cancelación se aborta la petición y se devuelve {cancelada: true}. */
  function prepararModelo(opciones) {
    var op = opciones || {};
    var alEstado = (typeof op.alEstado === "function")
      ? op.alEstado : function () {};
    var debeCancelar = (typeof op.debeCancelar === "function")
      ? op.debeCancelar : function () { return false; };
    var url = (typeof op.url === "string") ? op.url : URL_MODELO;
    bytesFallbackModelo = null;
    return new Promise(function (res, rej) {
      if (typeof caches === "undefined" || !caches || !caches.open) {
        /* La librería por sí sola aún puede descargar (hace igual), pero sin
           caché y sin progreso por partes; aquí no se finge lo contrario. */
        rej(new Error(T("sep.sinCache",
            "Este navegador no ofrece Cache Storage: no se puede mostrar el " +
            "progreso de la descarga del modelo ni guardarla para más tarde.")));
        return;
      }
      var pedidoCancelado = false;
      var control = (typeof AbortController === "function")
        ? new AbortController() : null;
      alEstado({ evento: "preparando" });
      caches.open(CACHE_MODELOS).then(function (c) {
        return c.match(url).then(function (hit) {
          if (hit) {
            /* Si la entrada guardada no pasa la comprobación (una caché
               sembrada con trozos en desorden), se descarta y se vuelve a
               bajar; jamás se presenta como válida sin más. */
            return hit.arrayBuffer().then(function (bytes) {
              return verificacionModelo(bytes, null).then(function (v) {
                if (v.aceptable) {
                  alEstado({ evento: "cache", hash: v.hash_revisado });
                  alEstado({ evento: "listo", cacheado: true,
                             hash: v.hash_revisado });
                  res({ cacheado: true, memoria: false, cancelada: false,
                        validada: true, hash_revisado: v.hash_revisado,
                        motivo_validacion: v.motivo });
                  return;
                }
                return c.delete(url).then(function () {
                  alEstado({ evento: "cache-invalida", motivo: v.motivo });
                  return bajar();
                });
              });
            });
          }
          return bajar();

          /* No está (o no valía): descarga por streaming con progreso
             real. Al terminar se comprueba la integridad; solo si pasa la
             comprobación se guarda en la caché del navegador. */
          function bajar() {
          alEstado({ evento: "descarga-inicio" });
          var recibido = 0, trozos = [], total = null, ultimoAviso = 0;
          fetch(url, control ? { signal: control.signal } : undefined)
            .then(function (r) {
              if (!r.ok) {
                throw new Error(T("sep.servidorRespondio",
                  { c: r.status + " (" + r.statusText + ")." },
                  "El servidor del modelo respondió {c}"));
              }
              if (r.body && typeof r.body.getReader === "function") {
                var cl = r.headers.get("content-length");
                total = cl ? parseInt(cl, 10) : null;
                if (!total || !isFinite(total)) total = null;
                var lector = r.body.getReader();
                var marcar = function (avisoFinal) {
                  var ahora = (window.performance &&
                               window.performance.now) || Date.now();
                  var pct = total ? (recibido / total * 100) : undefined;
                  if (avisoFinal || ahora - ultimoAviso > 250) {
                    ultimoAviso = ahora;
                    alEstado({ evento: "descarga", recibido: recibido,
                               total: total, pct: pct });
                  }
                };
                var paso = function () {
                  if (debeCancelar()) {
                    pedidoCancelado = true;
                    try { lector.cancel(); } catch (eCan) { /* ya parado */ }
                    try { if (control) control.abort(); } catch (eAb) {}
                    res({ cacheado: false, memoria: false,
                          cancelada: true, validada: false });
                    return;
                  }
                  lector.read().then(function (part) {
                    if (part.done) {
                      var entero = new Uint8Array(recibido);
                      var off = 0;
                      trozos.forEach(function (t) {
                        entero.set(new Uint8Array(t), off); off += t.length;
                      });
                      var bytes = entero.buffer;
                      marcar(true);
                      return verificacionModelo(bytes, total).then(
                        function (v) {
                        if (!v.aceptable) {
                          /* Trozos corruptos, tamaño incompleto o hash
                             distinto: no se cachea ni se usa. */
                          alEstado({ evento: "descarga-invalida",
                                     motivo: v.motivo });
                          res({ cacheado: false, memoria: false,
                                cancelada: false, validada: false,
                                motivo_validacion: v.motivo });
                          return;
                        }
                        alEstado({ evento: "cacheando", hash: v.hash_revisado });
                        return c.put(url, new Response(bytes)).then(
                          function () {
                            alEstado({ evento: "listo", cacheado: true,
                                       hash: v.hash_revisado });
                            res({ cacheado: true, memoria: false,
                                  cancelada: false, validada: true,
                                  hash_revisado: v.hash_revisado,
                                  motivo_validacion: v.motivo });
                          }, function (ePut) {
                            /* Sin sitio o caché invalidada: queda en memoria
                               y los bloques la usan (sin segunda descarga). */
                            bytesFallbackModelo = bytes;
                            alEstado({ evento: "listo", cacheado: false,
                                       memoria: true, hash: v.hash_revisado });
                            res({ cacheado: false, memoria: true,
                                  cancelada: false, validada: true,
                                  hash_revisado: v.hash_revisado,
                                  motivo_validacion: v.motivo });
                          });
                        }, function (eV) {
                          res({ cacheado: false, memoria: false,
                                cancelada: false, validada: false,
                                motivo_validacion: T("sep.noVerificado", "verificación no ejecutada") });
                        });
                      return;
                    }
                    trozos.push(part.value.buffer.slice(
                      part.value.byteOffset,
                      part.value.byteOffset + part.value.byteLength));
                    recibido += part.value.byteLength;
                    marcar(false);
                    paso();
                  }, function (e) {
                    if (pedidoCancelado) return; /* ya se respondió */
                    rej(new Error(T("sep.descargaCortada",
                        { e: ((e && (e.message || e.name)) || "red") },
                        "La descarga del modelo se interrumpió: {e}. Revisa " +
                        "la conexión y vuelve a intentarlo; lo recibido se " +
                        "descarta.")));
                  });
                };
                paso();
                return;
              }
              /* Sin streaming (navegadores muy antiguos): como la librería,
                 sin progreso de bytes, con el aviso de fase y sin fingir. */
              return r.arrayBuffer().then(function (bytes) {
                alEstado({ evento: "descarga", recibido: bytes.byteLength,
                           total: bytes.byteLength, pct: 100 });
                return verificacionModelo(bytes, total).then(function (v) {
                  if (!v.aceptable) {
                    alEstado({ evento: "descarga-invalida",
                               motivo: v.motivo });
                    res({ cacheado: false, memoria: false,
                          cancelada: false, validada: false,
                          motivo_validacion: v.motivo });
                    return;
                  }
                  alEstado({ evento: "cacheando", hash: v.hash_revisado });
                  return c.put(url, new Response(bytes)).then(function () {
                    alEstado({ evento: "listo", cacheado: true,
                               hash: v.hash_revisado });
                    res({ cacheado: true, memoria: false, cancelada: false,
                          validada: true, hash_revisado: v.hash_revisado,
                          motivo_validacion: v.motivo });
                  }, function () {
                    bytesFallbackModelo = bytes;
                    alEstado({ evento: "listo", cacheado: false,
                               memoria: true, hash: v.hash_revisado });
                    res({ cacheado: false, memoria: true, cancelada: false,
                          validada: true, hash_revisado: v.hash_revisado,
                          motivo_validacion: v.motivo });
                  });
                });
              });
            })
            .catch(function (e) {
              if (pedidoCancelado ||
                  (e && (e.name === "AbortError" ||
                         (debeCancelar && debeCancelar())))) {
                res({ cacheado: false, memoria: false, cancelada: true,
                      validada: false });
                return;
              }
              rej(new Error(T("sep.noDescargar",
                  { e: ((e && (e.message || e.name)) || e) },
                  "No se pudo descargar el modelo: {e}. Revisa la conexión " +
                  "y vuelve a intentarlo.")));
            });
          }
          return;
        }, function (eMatch) {
          rej(new Error(T("sep.noCache",
              { e: ((eMatch && (eMatch.message || eMatch.name)) || eMatch) },
              "No se pudo consultar la caché del modelo: {e}")));
        });
      }, function (eOpen) {
        rej(new Error(T("sep.noAbrirCache",
            { e: ((eOpen && (eOpen.message || eOpen.name)) || eOpen) },
            "No se pudo abrir la caché de modelos: {e}")));
      });
    });
  }

  /* estadoModelo() -> {enCache, soportado}: solo CONSULTA, sin descargar
     ni preparar nada. Para avisar al usuario antes de pedir confirmación. */
  function estadoModelo() {
    if (typeof caches === "undefined" || !caches || !caches.open) {
      return Promise.resolve({ enCache: false, soportado: false });
    }
    return caches.open(CACHE_MODELOS).then(function (c) {
      return c.match(URL_MODELO).then(function (hit) {
        return { enCache: !!hit, soportado: true };
      }, function () {
        return { enCache: false, soportado: true };
      });
    }, function () {
      return { enCache: false, soportado: false };
    });
  }

  /* estadoAceleracion() -> Promise<{gpu: bool, hilos: n, nucleos: n|null,
   *                                 modo: "gpu"|"cpu", rapido: bool}>
   * Consulta HONESTA del entorno, para que el diálogo diga la verdad
   * antes de empezar (nada se adivina durante la carrera):
   * - `gpu`: hay adaptador WebGPU disponible; con él la inferencia va por
   *   GPU (medido ~9× más rápido que WASM en la misma máquina).
   * - `hilos`: ONNX multi-hilo exige `crossOriginIsolated` (COOP/COEP del
   *   servidor), que aquí NO se envía — `COEP: credentialless` no existe
   *   en Safari (MDN) y `require-corp` rompería los embeds de YouTube.
   *   Sin aislamiento es 1 hilo, y ese es el motivo del ~19× tiempo real
   *   medido en WASM (≈ 2-3 min por cada 10 s de canción, lo que ve el
   *   usuario en Safari sin WebGPU).
   * `requestAdapter()` es solo una petición al sistema: no carga el
   * modelo ni inicia nada pesado. */
  function estadoAceleracion() {
    var nucleos = (typeof navigator !== "undefined" &&
                   navigator.hardwareConcurrency) || null;
    var coi = (typeof crossOriginIsolated !== "undefined")
      ? !!crossOriginIsolated : false;
    var hilos = coi ? Math.max(1, Math.min(4, nucleos || 1)) : 1;
    function respuesta(gpu) {
      return { gpu: gpu, hilos: hilos, nucleos: nucleos,
               modo: gpu ? "gpu" : "cpu", rapido: gpu };
    }
    if (typeof navigator === "undefined" || !navigator.gpu ||
        typeof navigator.gpu.requestAdapter !== "function") {
      return Promise.resolve(respuesta(false));
    }
    return navigator.gpu.requestAdapter().then(function (a) {
      return respuesta(!!a);
    }, function () { return respuesta(false); });
  }

  /* Gancho de progreso por bloque: la librería emite {stage, fraction,
     chunk, totalChunks} durante la inferencia (Demixing) y al guardar los
     stems (WritingOutput). separarLargo() pone en `ganchoProgreso` un
     traductor al formato `alProgreso` de la carrera actual. */
  var ganchoProgreso = null;
  /* Contexto de la carrera en vuelo, para etiquetar el progreso interno de
     la librería con el número de bloque al que pertenece. */
  var bloqueActivo = { k: 0, n: 0 };

  /* crearSeparador() -> Promise<{separator, mod}>
   * Instancia NUEVA por bloque con el modelo cargado. `descartarMotor()`
   * queda por compatibilidad (la instancia muere con su bloque). */
  function crearSeparador() {
    return obtenerModulo().then(function (mod) {
      var extra = null;
      var urlTemp = null;
      if (bytesFallbackModelo) {
        try {
          urlTemp = URL.createObjectURL(new Blob([bytesFallbackModelo]));
          /* OJO: la librería baja con `modelUrl` (no con `modelPath`): con
             blob:// su Cache Storage no aplica y no hay red alguna. */
          extra = { common: { modelUrl: urlTemp } };
        } catch (eUrl) { extra = null; }
      }
      if (ganchoProgreso) {
        extra = extra || { common: {} };
        extra.common.onProgress = ganchoProgreso;
      }
      var separator = mod.createSeparator("UVR_MDXNET_KARA_2", extra);
      return separator.loadModel().then(function () {
        if (urlTemp) { try { URL.revokeObjectURL(urlTemp); } catch (eRe) {} }
        return { separator: separator, mod: mod };
      }, function (eLoad) {
        if (urlTemp) { try { URL.revokeObjectURL(urlTemp); } catch (eRe2) {} }
        throw eLoad;
      });
    });
  }
  function descartarMotor() { /* la instancia es por bloque: no hay nada */ }

  /* separarBytesConMotor(conj, bytes) -> Promise<Array<AudioBuffer>>
   * Una llamada `separate` con bytes codificados (WAV/MP3); devuelve los
   * stems decodificados (AudioBuffer, frecuencia DEL MOTOR). */
  function separarBytesConMotor(conj, bytes) {
    var objectUrl = URL.createObjectURL(new Blob([bytes]));
    /* Reset de las fuentes internas antes de cada `separate()`: sin esto,
       una instancia reutilizada devuelve las pistas CACHEADAS de la
       llamada anterior (defecto documentado arriba). Verificado con
       checksums (22-10-2026): con este reset cada llamada recibe las
       pistas de SUS propios bytes. La instancia nueva también tolera el
       reset: los campos empiezan sin valor y `separate()` los crea. */
    try { conj.separator.primarySource = null; } catch (eR1) { /* campo no existe */ }
    try { conj.separator.secondarySource = null; } catch (eR2) { /* idem */ }
    return conj.separator.separate(objectUrl).then(function (stemUrls) {
      URL.revokeObjectURL(objectUrl);
      if (!stemUrls || !stemUrls.length) {
        throw new Error(T("sep.sinPistas", "El motor no devolvió pistas."));
      }
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var decode = Promise.all(stemUrls.map(function (u) {
        return fetch(u).then(function (r) { return r.arrayBuffer(); })
          .then(function (ab) { return ctx.decodeAudioData(ab); })
          .then(function (buf) {
            try { URL.revokeObjectURL(u); } catch (e2) { /* ya revocado */ }
            return buf;
          });
      }));
      /* Los AudioContexts son FINITOS en el navegador: sin cerrarlos, la
         carrera larga (un bloque = un contexto) topaba con el techo del
         sistema y la separación moría sin aviso cerca del final. Cada
         contexto muere aquí, tras decodificar SUS 2 stems. */
      return decode.then(function (bufs) {
        try { ctx.close(); } catch (e3) { /* cierre opcional */ }
        /* La voz se recalcula como residuo de la MEZCLA real frente al
           instrumental, en la misma escala: sin esto la «voz» arrastra
           música en cuanto el pico del original baja de ~0,94 (ver
           reconstruirVozResidual). */
        return reconstruirVozResidual(bytes, bufs);
      }, function (e) {
        try { ctx.close(); } catch (e3) { /* cierre opcional */ }
        throw e;
      });
    });
  }
  /* separarBytesDesdeCero(bytes) -> Promise<Array<AudioBuffer>>
   * Reintento del bloque: instancia NUEVA de separator (el modelo ya está
     en caché del navegador). */
  function separarBytesDesdeCero(bytes) {
    return crearSeparador().then(function (conj) {
      return separarBytesConMotor(conj, bytes);
    });
  }

  /* ------------------------------------------------------------------
   * RECONSTRUCCIÓN DE LA VOZ COMO RESIDUO (corrección 25-10-2026)
   * ------------------------------------------------------------------
   * La librería construye la voz así (verificado en su fuente, 0.3.1):
   *
   *     i = normalizar(mezcla)            // dominio normalizado
   *     f = demix(i) × maxAbs(mezcla)     // instrumental, OTRA escala
   *     voz = i − f × compensate
   *
   * Resta dos señales en escalas distintas, así que en la voz queda un
   * resto de la música proporcional a (1 − pico·compensate). Medido sobre
   * su propio código: con pico 0,99 el resto es −6 % (inaudible); con pico
   * 0,80 queda un 15 % de la música; con 0,50 un 47 %. Eso es exactamente
   * «la pista de voz suena a voz y música juntas» mientras el
   * instrumental —salida directa del modelo, renormalizada al guardarse—
   * sí se oye bien.
   *
   * Aquí se vuelve a calcular la voz en la MISMA escala que la mezcla, con
   * la ganancia que mejor encaja (mínimos cuadrados, calculada del bloque
   * real, no una constante):
   *
   *     k   = Σ(mezcla·inst) / Σ(inst·inst)
   *     voz = mezcla − k·inst
   *
   * Propiedades, sin inventar contenido:
   *   - tramo sin voz  → k ≈ 1 → voz ≈ 0 (silencio, como debe);
   *   - tramo con voz  → voz ≈ la voz del modelo, sin la música;
   *   - voz + instrumental ≡ mezcla CON SUMA BRUTA: el instrumental se
   *     entrega ya multiplicado por k, así dos pistas a volumen 1 reconstruyen
   *     el disco sin que nadie tenga que conocer esa ganancia.
   *
   * Si los dos stems que entrega el motor son casi idénticos (corr > 0,97)
   * NO se tocan: ese caso lo lleva la guardia de salida degenerada de
   * `separarLargo`, que reintenta el bloque con una instancia nueva.
   * ------------------------------------------------------------------ */

  function reconstruirVozResidual(bytesMezcla, stems) {
    if (!stems || stems.length < 2 || !stems[0] || !stems[1]) {
      return Promise.resolve(stems);
    }
    if (!bytesMezcla || !bytesMezcla.byteLength) {
      return Promise.resolve(stems);
    }
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var oc;
    try {
      /* La mezcla de referencia se decodifica a la frecuencia de los stems:
         así la resta es muestra a muestra, sin remuestreo a mano. */
      oc = new Ctx(2, 1, stems[0].sampleRate);
    } catch (eCtx) {
      return Promise.resolve(stems);
    }
    return new Promise(function (res) {
      function fin(b) {
        try { oc.close(); } catch (eC) { /* cierre opcional */ }
        res(b);
      }
      try {
        oc.decodeAudioData(bytesMezcla.slice(0), function (mixBuf) {
          try { fin(aplicarResidualVoz(mixBuf, stems)); }
          catch (eA) { fin(stems); }
        }, function () {
          /* Sin mezcla de referencia no hay residuo honesto: se entrega lo
             que produjo el motor, tal cual. */
          fin(stems);
        });
      } catch (eD) { fin(stems); }
    });
  }

  function aplicarResidualVoz(mixBuf, stems) {
    var inst = stems[1];  /* primario del modelo: instrumental (KARA_2) */
    var voz = stems[0];
    var n = Math.min(mixBuf.length, inst.length, voz.length);
    if (n < 1) return stems;
    var nCh = Math.min(2, mixBuf.numberOfChannels,
                       inst.numberOfChannels, voz.numberOfChannels);
    var a0 = voz.getChannelData(0);
    var b0 = inst.getChannelData(0);
    /* Correlación entre los DOS stems, con el mismo estimador que usa la
       guardia de `separarLargo`: si el motor no separó, no se toca nada. */
    var sx = 0, sy = 0, axx = 0, ayy = 0, axy = 0, mG = 0;
    var pasoG = Math.max(1, Math.round(n / 8000));
    for (var g = 0; g < n; g += pasoG) {
      var xv = a0[g], yv = b0[g];
      sx += xv; sy += yv; axx += xv * xv; ayy += yv * yv;
      axy += xv * yv; mG += 1;
    }
    var mx = sx / mG, my = sy / mG;
    var covX = (axy - mG * mx * my) / mG;
    var vXv = (axx - mG * mx * mx) / mG;
    var vYv = (ayy - mG * my * my) / mG;
    var corr = covX / Math.sqrt(Math.max(1e-30, vXv * vYv));
    if (isFinite(corr) && corr > 0.97) return stems;
    /* Ganancia de encaje por mínimos cuadrados sobre la señal que se ENTREGA.
       Antes la voz se reconstruía contra el instrumental tal y como lo daba el
       modelo, pero cada stem se renormaliza al guardar: el instrumental podía
       salir a otra escala y entonces voz + k·instrumental no era la mezcla que
       oye el usuario. Primero se mide el pico real de ambos, se escala el
       instrumental al pico de la mezcla y sólo después se ajusta `k`. */
    var num = 0, den = 0, picoMezcla = 0, picoInst = 0;
    var sumaMix2 = 0, sumaInst2 = 0;
    for (var c = 0; c < nCh; c++) {
      var mixCh = mixBuf.getChannelData(c);
      var sCh = inst.getChannelData(
        (inst.numberOfChannels === 1) ? 0 : Math.min(c, inst.numberOfChannels - 1));
      for (var i = 0; i < n; i++) {
        var sv = sCh[i], mv = mixCh[i];
        num += mv * sv; den += sv * sv;
        var am = mv < 0 ? -mv : mv;
        if (am > picoMezcla) picoMezcla = am;
        var as = sv < 0 ? -sv : sv;
        if (as > picoInst) picoInst = as;
        sumaMix2 += mv * mv;
        sumaInst2 += sv * sv;
      }
    }
    var totalMuestras = Math.max(1, n * nCh);
    var rmsMezcla = Math.sqrt(sumaMix2 / totalMuestras);
    var rmsInstAntes = Math.sqrt(sumaInst2 / totalMuestras);
    if (!(den > 1e-12)) return stems;         /* instrumental vacío */
    var g = 1;
    if (picoInst > 1e-12 && picoMezcla > 1e-12) g = picoMezcla / picoInst;
    if (!isFinite(g) || g <= 0) return stems; /* escala absurda: nada */
    /* Se escala en el sitio: sin otra copia del bloque en memoria. */
    for (var cg = 0; cg < nCh; cg++) {
      var sChG = inst.getChannelData(
        (inst.numberOfChannels === 1) ? 0 : Math.min(cg, inst.numberOfChannels - 1));
      for (var ig = 0; ig < n; ig++) {
        var vg = sChG[ig] * g;
        if (!isFinite(vg)) vg = 0;
        sChG[ig] = vg;
      }
    }
    /* Ahora sí: `k` se calcula contra el instrumental escalado que se entrega. */
    var num2 = 0, den2 = 0;
    for (var ck = 0; ck < nCh; ck++) {
      var mixChk = mixBuf.getChannelData(ck);
      var sChk = inst.getChannelData(
        (inst.numberOfChannels === 1) ? 0 : Math.min(ck, inst.numberOfChannels - 1));
      for (var ik = 0; ik < n; ik++) {
        var svk = sChk[ik], mvk = mixChk[ik];
        num2 += mvk * svk; den2 += svk * svk;
      }
    }
    if (!(den2 > 1e-12)) return stems;        /* quedó silencio: nada */
    var k = num2 / den2;
    if (!isFinite(k) || k <= 0) return stems; /* encaje absurdo: nada */
    for (var c2 = 0; c2 < nCh; c2++) {
      var mixCh2 = mixBuf.getChannelData(c2);
      var sCh2 = inst.getChannelData(
        (inst.numberOfChannels === 1) ? 0 : Math.min(c2, inst.numberOfChannels - 1));
      var vCh2 = voz.getChannelData(
        (voz.numberOfChannels === 1) ? 0 : Math.min(c2, voz.numberOfChannels - 1));
      for (var j = 0; j < n; j++) {
        /* Se ENTREGA el instrumental ya multiplicado por k. Así la mezcla se
           reconstruye con la suma bruta Voz + Instrumental, sin que el usuario
           tenga que conocer ni aplicar la ganancia k. La reconstrucción con
           ganancias seguía siendo exacta, pero no era la que producen dos
           pistas reproducidas a volumen 1. */
        var instEntregado = sCh2[j] * k;
        if (!isFinite(instEntregado)) instEntregado = 0;
        if (instEntregado > 1) instEntregado = 1;
        else if (instEntregado < -1) instEntregado = -1;
        sCh2[j] = instEntregado;
        var v = mixCh2[j] - instEntregado;
        if (!isFinite(v)) v = 0;
        vCh2[j] = (v > 1) ? 1 : (v < -1 ? -1 : v);
      }
    }
    try {
      window.__sepBloques = window.__sepBloques || [];
      window.__sepBloques.push({ fase: "voz-residual", k: +k.toFixed(4),
                                 gInst: +g.toFixed(4),
                                 picoInst: +picoInst.toFixed(3),
                                 picoMezcla: +picoMezcla.toFixed(3),
                                 rmsMix: +rmsMezcla.toFixed(4),
                                 rmsInstAntes: +rmsInstAntes.toFixed(4),
                                 rmsInstDespues: +(rmsInstAntes * g).toFixed(4),
                                 corr2s: +corr.toFixed(3) });
    } catch (eDbg) { /* depuración opcional */ }
    return stems;
  }

  /* ------------------------------------------------------------------
   * separarLargo(entrada, opciones)
   *
   * entrada: ArrayBuffer (MP3/WAV codificado) o AudioBuffer decodificado.
   * opciones:
   *   alProgreso(info): info = {fase, hecho, total, segHecho, segTotal, ms}
   *   debeCancelar(): se consulta ENTRE bloques; si devuelve true se
   *     cancela el trabajo y NO se devuelven pistas parciales.
   *
   * Reconstrucción:
   *   bloques de ~10 s, solape de 2 s, crossfade equal-power
   *   sin(π/2 · i/(V−1)). El primer bloque se copia entero; cada bloque
   *   siguiente mezcla sus primeros V segundos con lo ya reconstruido
   *   (aportado por el bloque ANTERIOR). El bloque final llega hasta el
   *   final exacto, aunque sea más corto. Los límites se anclan en
   *   TIEMPO para que no haya deriva si la frecuencia del motor difiere.
   * ------------------------------------------------------------------ */
  function separarLargo(entrada, opciones) {
    var op = opciones || {};
    var alProgreso = (typeof op.alProgreso === "function")
      ? op.alProgreso : function () {};
    var debeCancelar = (typeof op.debeCancelar === "function")
      ? op.debeCancelar : function () { return false; };
    var B_SEG = 10, V_SEG = 2, P_SEG = B_SEG - V_SEG;

    if (largoEnCurso) {
      return Promise.reject(new Error(T("sep.enCurso", "Ya hay una separación en curso.")));
    }
    /* Se marca SINCRÓNICAMENTE, antes de decodificar nada. Antes se marcaba
       dentro de la primera promesa, así que dos llamadas muy seguidas (doble
       toque en el iPhone, o separar de nuevo antes de que llegara la
       confirmación) entraban las dos: dos carreras a la vez, el doble de
       memoria, y el navegador mata la página. Eso era el «refresco» que
       parecía un reinicio de la aplicación. */
    largoEnCurso = true;

    var buffer = null, cancelada = false;
    /* UNA instancia del motor para TODA la carrera (visible también desde
       los handlers finales, que la sueltan). Reutilizarla entre bloques es
       seguro solo con el reset de fuentes de `separarBytesConMotor()`
       (verificado con checksums); así se elimina el coste de re-crear la
       sesión ONNX en cada bloque, que en una CPU lenta son varios
       segundos × N bloques. Si la instancia falla, el reintento crea una
       nueva y esa queda adoptada para los siguientes bloques. */
    var conjSeparador = null;
    function asegurarSeparador() {
      if (conjSeparador) return Promise.resolve(conjSeparador);
      return crearSeparador().then(function (conj) {
        conjSeparador = conj;
        return conj;
      });
    }
    function soltarSeparador() {
      if (conjSeparador && conjSeparador.separator &&
          typeof conjSeparador.separator.dispose === "function") {
        try { conjSeparador.separator.dispose(); } catch (eDisp) { /* opcional */ }
      }
      conjSeparador = null;
    }

    return (function () {
      if (entrada && typeof entrada.length === "number" &&
          typeof entrada.getChannelData === "function") {
        buffer = entrada;
        return Promise.resolve(buffer);
      }
      return decodificarAudio(entrada).then(function (b) {
        buffer = b;
        return b;
      });
    })().then(function (buffer) {
      largoEnCurso = true;
      return buffer;
    }, function (e) {
      largoEnCurso = false;
      throw e;
    }).then(function (buffer) {
      /* Fase de modelo: consulta/descarga REAL con progreso y cancelación
         ANTES de la inferencia (la librería no comunica nada de esto). */
      if (op.prepararModelo === false) return buffer;
      return prepararModelo({
        alEstado: function (m) {
          alProgreso({
            fase: "modelo", etapa: m.evento,
            recibido: m.recibido, total: m.total, pct: m.pct,
            cacheado: m.cacheado, memoria: m.memoria
          });
        },
        debeCancelar: debeCancelar
      }).then(function (resultado) {
        if (resultado.cancelada) throw { cancelado: true };
        return buffer;
      });
    }).then(function (buffer) {
      var L = buffer.length, SR = buffer.sampleRate;
      var DUR = L / SR;
      alProgreso({ fase: "inicio", hecho: 0, total: 0,
                   segHecho: 0, segTotal: DUR });

      /* Traductor del progreso interno de la librería para ESTA carrera:
         Demixing avanza por trozos de audio del bloque y WritingOutput al
         guardar los stems. La librería envía stages en minúscula
         ("demixing"/"writing-output"). `bloqueActivo` dice a qué bloque
         pertenece lo que se notifica. */
      bloqueActivo.k = 0; bloqueActivo.n = 1;
      ganchoProgreso = function (p) {
        if (!p || (p.stage !== "demixing" && p.stage !== "writing-output")) {
          return;
        }
        alProgreso({
          fase: (p.stage === "demixing") ? "inferencia" : "exportando",
          k: bloqueActivo.k, n: bloqueActivo.n,
          hecho: p.chunk, total: p.totalChunks,
          pct: (p.fraction || 0) * 100
        });
      };

      /* Audio corto (≤ B_SEG): una sola llamada, como toda la vida. */
      if (DUR <= B_SEG) {
        return crearSeparador().then(function (conj) {
          alProgreso({ fase: "bloque", hecho: 0, total: 1,
                       segHecho: 0, segTotal: DUR });
          var t0 = performance.now();
          return separarBytesConMotor(conj, wavEstereo16(buffer, 0, L))
            .catch(function () { return separarBytesDesdeCero(
              wavEstereo16(buffer, 0, L)); })
            .then(function (stems) {
              if (debeCancelar()) { cancelada = true; throw { cancelado: true }; }
              alProgreso({ fase: "bloque", hecho: 1, total: 1,
                           segHecho: DUR, segTotal: DUR,
                           ms: Math.round(performance.now() - t0) });
              return Promise.all(stems.map(function (b, i) {
                return remuestrear(b, SR);
              })).then(function (bs) {
                return bs.map(function (b, i) {
                  return {
                    nombre: NOMBRES_FUENTES[i] || ("Pista " + (i + 1)),
                    buffer: b
                  };
                });
              });
          });
        });
      }

      /* Bloques largos. */
      var B = Math.round(B_SEG * SR), V = Math.round(V_SEG * SR);
      V = Math.max(1, Math.min(V, B - 1));
      var P = B - V;
      var inicios = [];
      for (var s = 0; s < L; s += P) {
        inicios.push(s);
        if (s + B >= L) break;
      }
      var TOTAL = inicios.length;
      bloqueActivo.n = TOTAL;
      var srE = null, masterLen = 0, maestro = null;
      var t0 = performance.now();
      /* Tramos reconstruidos por fallo del modelo: se consulta al final. */
      var reconstruidos = [];
      /* Muestras que el motor no entregó dentro de un bloque; con 0 la
         reconstrucción es completa. Sirve para detectar colas perdidas. */
      var perdidas = [0, 0];
      /* Diagnóstico limpio en cada trabajo: checksums/rms por bloque. */
      window.__sepBloques = [];
      alProgreso({ fase: "bloque", hecho: 0, total: TOTAL,
                   segHecho: 0, segTotal: DUR });

      function prepararMaestros(srStem) {
        srE = srStem;
        masterLen = Math.max(1, Math.round(L / SR * srE));
        maestro = [];
        for (var f = 0; f < 2; f++) {
          maestro.push([]);
          for (var c = 0; c < 2; c++) maestro[f].push(new Float32Array(masterLen));
        }
      }

      function escribirBloque(k, stems) {
        var p0 = inicios[k], p1 = Math.min(p0 + B, L);
        var q0 = Math.round(p0 / SR * srE);
        var q1 = Math.max(q0, Math.min(masterLen,
                                       Math.round(p1 / SR * srE)));
        var bl = q1 - q0;
        var V_E = Math.min(V > 0 ? Math.round(V / SR * srE) : 0, bl);
        for (var f = 0; f < stems.length && f < 2; f++) {
          var stem = stems[f];
          var chIn = stem.numberOfChannels;
          for (var c = 0; c < 2; c++) {
            var origen = stem.getChannelData(
              (chIn === 1) ? 0 : Math.min(c, chIn - 1));
            var dest = maestro[f][c];
            var modo = modoFundido(dest, origen, q0, V_E);
            for (var i = 0; i < bl; i++) {
              var t = q0 + i;
              if (t >= masterLen) break;
              var v = (i < origen.length) ? origen[i] : 0;
              if (!isFinite(v)) v = 0;
              var g = nivelFundido(i, V_E, k, modo);
              if (i >= origen.length) perdidas[f]++;
              dest[t] = (g.nuevo >= 1) ? v
                : (dest[t] * g.previo + v * g.nuevo);
            }
          }
        }
        return q0;
      }

      function corrida(k, reintento) {
        if (k >= TOTAL) {
          if (debeCancelar()) { cancelada = true; throw { cancelado: true }; }
          /* Instrumentación del ensamblado final: qué salió por bloque,
             para poder depurar fallos del motor sin repetir la carrera. */
          try {
            window.__sepBloques = window.__sepBloques || [];
            window.__sepBloques.push({ k: TOTAL, fase: "fin", total: TOTAL });
          } catch (e) { /* depuración opcional */ }
          var ctx2 = new (window.AudioContext || window.webkitAudioContext)();
          return Promise.all([0, 1].map(function (f) {
            var buf = ctx2.createBuffer(2, masterLen, srE);
            buf.copyToChannel(maestro[f][0], 0);
            buf.copyToChannel(maestro[f][1], 1);
            return buf;
          })).then(function (bufs) {
            maestro = null; /* liberar el PCM intermedio */
            try { ctx2.close(); } catch (eCtx) { /* cierre opcional */ }
            /* Coherencia final: la frecuencia de salida es la del ORIGINAL. */
            return Promise.all(bufs.map(function (b) {
              return remuestrear(b, SR);
            })).then(function (bs) {
              var fuentes = bs.map(function (b, i) {
                return { nombre: NOMBRES_FUENTES[i], buffer: b };
              });
              /* Qué tramos se reconstruyeron (para el aviso visible). */
              fuentes.__tramosReconstruidos = reconstruidos;
              /* Diagnóstico honesto: duración, muestras de salida frente a la
                 original, muestras que faltaron por bloque, pico, RMS, no
                 finitos y clipping. No cambia el audio; sólo lo hace visible. */
              var medidas = medirBuffers(bs);
              fuentes.__diagnostico = {
                duracionEntrada: { seg: +(DUR.toFixed(6)),
                                   muestras: L, sampleRate: SR },
                duracionSalida: medidas.map(function (m, i) {
                  var b = bs[i] || {};
                  return { nombre: NOMBRES_FUENTES[i],
                           seg: +(b.duration || 0).toFixed(6),
                           muestras: b.length || 0,
                           sampleRate: b.sampleRate || 0,
                           diferenciaMuestras: (b.length || 0) - L };
                }),
                muestrasPerdidas: perdidas,
                noFinitos: medidas.reduce(function (t, m) {
                  return t + m.noFinitos;
                }, 0),
                clipping: medidas.reduce(function (t, m) {
                  return t + m.clipping;
                }, 0),
                medidas: medidas
              };
              return fuentes;
            });
          });
        }
        if (debeCancelar()) { cancelada = true; throw { cancelado: true }; }
        bloqueActivo.k = k + 1;
        var p0 = inicios[k];
        var p1 = Math.min(p0 + B, L);
        var wav = wavEstereo16(buffer, p0, p1);
        var tb = performance.now();
        /* Instancia reutilizada de la carrera (con reset de fuentes, ver
           `separarBytesConMotor`): no re-crea la sesión ONNX por bloque. */
        return asegurarSeparador()
          .then(function (conj) {
            return separarBytesConMotor(conj, wav);
          })
          .catch(function () {
            /* La instancia en vuelo puede quedar herida por el fallo: el
               reintento va con una NUEVA y esa se queda adoptada (los
               siguientes bloques reutilizan también la nueva). */
            soltarSeparador();
            return crearSeparador().then(function (conjNueva) {
              conjSeparador = conjNueva;
              return separarBytesConMotor(conjNueva, wav);
            }).catch(function (e2) {
              conjSeparador = null;
              throw new Error(T("sep.bloque",
                  { k: (k + 1), total: TOTAL, e: ((e2 && e2.message) || e2) },
                  "Bloque {k}/{total}: {e}"));
            });
          })
          .then(function (stems) {
            var ms = Math.round(performance.now() - tb);
            if (!stems || stems.length < 2) {
              throw new Error(T("sep.sinDosFuentes",
                  { k: (k + 1), total: TOTAL },
                  "Bloque {k}/{total}: el motor no devolvió dos fuentes."));
            }
            /* Medición de sanidad del bloque:
               - corrDeg entre los 2 stems (si ~1, no hay separación).
               - checksum de contenido (dos idénticos ⇒ sale copia cacheada
                 del contenido de otro bloque y ARRUINA la mestura).
               - rms de ambos, para no confundir silencio con fallo. */
            var a = stems[0].getChannelData(0);
            var bd = stems[1].getChannelData(0);
            var lenS = Math.min(a.length, bd.length);
            var n2 = Math.min(lenS, 176400); /* 2 s a 44,1 k */
            var pasoG = Math.max(1, Math.round(n2 / 8000));
            var sx = 0, sy = 0, axx = 0, ayy = 0, axy = 0, mG = 0;
            for (var g = 0; g < n2; g += pasoG) {
              var xv = a[g], yv = bd[g];
              sx += xv; sy += yv; axx += xv * xv; ayy += yv * yv;
              axy += xv * yv; mG += 1;
            }
            var mx = sx / mG, my = sy / mG;
            var covX = (axy - mG * mx * my) / mG;
            var vXv = (axx - mG * mx * mx) / mG;
            var vYv = (ayy - mG * my * my) / mG;
            var corrDeg = covX / Math.sqrt(Math.max(1e-30, vXv * vYv));
            /* checksum de TODO el bloque (paso muy grueso). */
            var h0 = 0, h1 = 0, pasoH = Math.max(1, Math.round(lenS / 4096));
            var q0 = 0, q1 = 0;
            for (g = 0; g < lenS; g += pasoH) {
              h0 = (h0 * 131.0 + Math.abs(a[g]) * 1e7) % 9e14;
              h1 = (h1 * 131.0 + Math.abs(bd[g]) * 1e7) % 9e14;
              q0 += a[g] * a[g]; q1 += bd[g] * bd[g];
            }
            h0 = Math.round(h0); h1 = Math.round(h1);
            /* Instrumentación por bloque: ver window.__sepBloques. */
            try {
              window.__sepBloques = window.__sepBloques || [];
              window.__sepBloques.push({
                k: k, ms: ms, corr2s: +corrDeg.toFixed(3), h0: h0, h1: h1,
                rmsS0: +(Math.sqrt(q0 / (lenS / pasoH))).toExponential(2),
                rmsS1: +(Math.sqrt(q1 / (lenS / pasoH))).toExponential(2)
              });
            } catch (eDbg) { /* depuración opcional */ }
            /* Guardia de salida degenerada: si el motor no separa (los dos
               stems casi idénticos) el resultado sería un eco de la mezcla.
               El contenido NO se presenta nunca como separación aceptable. */
            var energia = vXv + vYv;
            var degenerado = (!isFinite(corrDeg) || corrDeg > 0.97) &&
                             energia > 1e-10;
            /* Con guardia disparada se REINTENTA el bloque una sola vez
               (fallo puntual del motor en una carrera larga no debe matar
               15 minutos de trabajo). El contenido repetido de otro bloque
               SÍ suspende de inmediato: copiar el consejo entero no tiene
               desmentido posible. */
            if (degenerado && reintento) {
              /* Reconstrucción honesta del tramo (2.º intento): el modelo
                 devuelve la MISMA señal en las dos fuentes (medido: suma
                 ≈ 1,5·mezcla, diferencia ≈ 0,16·mezcla; tipico de un paso
                 sin voz clara). La voz queda como el residual entre ambas
                 y el instrumental se ANCLA a la mezcla real del original:
                 en este tramo, voz + instrumental == mezcla. Sin inventar
                 contenido: la energía total es la del disco. */
              var srL = stems[0].sampleRate;
              var q0r = Math.round(p0 / SR * srL);
              var nS = Math.min(stems[0].length, stems[1].length);
              var mixL = buffer.getChannelData(0);
              var mixR = (buffer.numberOfChannels >= 2)
                ? buffer.getChannelData(1) : mixL;
              for (var fch = 0; fch < 2; fch++) {
                var s0r = stems[0];
                var s1r = stems[1];
                var a = s0r.getChannelData(
                  (s0r.numberOfChannels === 1) ? 0
                    : Math.min(fch, s0r.numberOfChannels - 1));
                var b = s1r.getChannelData(
                  (s1r.numberOfChannels === 1) ? 0
                    : Math.min(fch, s1r.numberOfChannels - 1));
                var mixCh = (fch === 0) ? mixL : mixR;
                for (var gr = 0; gr < nS; gr++) {
                  var voz = 0.5 * (a[gr] - b[gr]);
                  if (!isFinite(voz)) voz = 0;
                  var idx = q0r + gr;
                  var mval = (idx < mixCh.length) ? mixCh[idx] : 0;
                  if (!isFinite(mval)) mval = 0;
                  a[gr] = voz;
                  var ins = mval - voz;
                  if (ins > 1) ins = 1; else if (ins < -1) ins = -1;
                  b[gr] = ins;
                }
              }
              reconstruidos.push({
                desde: Math.round(p0 / SR),
                hasta: Math.round(Math.min(p0 + B, L) / SR)
              });
              try {
                window.__sepBloques.push({
                  k: k, reconstruido: true, corr2s: +corrDeg.toFixed(3)
                });
              } catch (eDbg2) { /* depuración opcional */ }
            }
            var previo = (window.__sepBloques || []).filter(function (x) {
              return x && x.k === k - 1;
            })[0];
            if (previo && k > 0 && (previo.h0 === h0 && previo.h1 === h1)) {
              throw new Error(T("sep.mismoContenido",
                  { k: (k + 1), total: TOTAL, previo: k, corr: corrDeg.toFixed(3) },
                  "Bloque {k}/{total}: el motor devolvió el mismo contenido " +
                  "que el bloque {previo} (copia cacheada), corr fuente " +
                  "1/2 {corr}"));
            }
            if (degenerado && !reintento) {
              return corrida(k, true);
            }
            if (!maestro) prepararMaestros(stems[0].sampleRate);
            escribirBloque(k, stems);
            alProgreso({
              fase: "bloque", hecho: k + 1, total: TOTAL,
              segHecho: p1 / SR, segTotal: DUR,
              ms: Math.round(performance.now() - t0)
            });
            return corrida(k + 1, false);
          });
      }

      return obtenerModulo().then(function () { return corrida(0); });
    }).then(function (fuentes) {
      largoEnCurso = false;
      ganchoProgreso = null;
      soltarSeparador();
      /* Memoria: los bytes en memoria eran sólo para no volver a bajar el
         modelo DURANTE esta carrera. Ya no hay bloque en vuelo: soltarlos
         evita retener ~53 MB en Safari/iOS. El coste es que, si el navegador
         no pudo cachear, la siguiente separación los descargue de nuevo. */
      bytesFallbackModelo = null;
      return fuentes;
    }, function (e) {
      largoEnCurso = false;
      ganchoProgreso = null;
      soltarSeparador();
      bytesFallbackModelo = null;
      if (cancelada || (e && e.cancelado)) {
        throw new Error(T("sep.cancelada", "Separación cancelada."));
      }
      throw (e && e.message !== undefined) ? new Error(e.message) : e;
    });
  }

  /* ---- Motor real: camino directo (cortos o usos existentes) ---- */
  registrar("web-audio-separation", {
    nombre: T("sep.local", "Separación local (UVR MDX-Net KARA 2, MIT)"),
    disponible: true,
    nota: "Procesa en el navegador. Primera descarga ~53 MB (una sola vez, " +
          "cacheada). Produce Voz e Instrumental. Licencia MIT.",
    separar: function (arrayBuffer) {
      if (!arrayBuffer || !arrayBuffer.byteLength) {
        return Promise.reject(new Error(T("sep.bufferVacio", "Buffer de audio vacío.")));
      }
      var objectUrl = URL.createObjectURL(new Blob([arrayBuffer]));
      var separator = null;
      return (function () {
        // Dynamic import of the library from CDN
        if (window.__wasModule) return Promise.resolve(window.__wasModule);
        return import("https://cdn.jsdelivr.net/npm/web-audio-separation@0.3.1/+esm")
          .then(function (mod) {
            window.__wasModule = mod;
            return mod;
          });
      })().then(function (mod) {
        separator = mod.createSeparator("UVR_MDXNET_KARA_2");
        // loadModel downloads the model on first use (~53 MB)
        return separator.loadModel();
      }).then(function () {
        return separator.separate(objectUrl);
      }).then(function (stemUrls) {
        URL.revokeObjectURL(objectUrl);
        if (!stemUrls || !stemUrls.length) {
          return Promise.reject(new Error(T("sep.sinPistas", "El motor no devolvió pistas.")));
        }
        // Fetch each stem URL and decode to AudioBuffer
        var ctx = new (window.AudioContext || window.webkitAudioContext)();
        var nombres = ["Voz", "Instrumental"];
        var promesas = stemUrls.map(function (url, idx) {
          return fetch(url).then(function (r) { return r.arrayBuffer(); })
            .then(function (ab) { return ctx.decodeAudioData(ab); })
            .then(function (buf) {
              return { nombre: nombres[idx] || ("Pista " + (idx + 1)), buffer: buf };
            });
        });
        return Promise.all(promesas).then(function (fuentes) {
          /* Misma corrección que en separarBytesConMotor: la voz como
             residuo de la mezcla real (ver reconstruirVozResidual). */
          return reconstruirVozResidual(arrayBuffer, fuentes.map(function (f) {
            return f.buffer;
          })).then(function (bufs) {
            return fuentes.map(function (f, i) {
              return { nombre: f.nombre, buffer: bufs[i] };
            });
          });
        });
      }).catch(function (e) {
        URL.revokeObjectURL(objectUrl);
        throw e;
      });
    }
  });

  /* Motor por defecto: ninguno (estado honesto hasta que se active). */
  registrar("ninguno", {
    nombre: T("sep.sinSeparacion", "Sin separación (por defecto)"),
    disponible: true,
    nota: T("sep.noSepara", "No separa. Selecciona un motor real para activar la función."),
    separar: function () {
      return Promise.reject(new Error(
        T("sep.sinMotorActivo", "Sin motor de separación activo. Selecciona un motor real.")
      ));
    }
  });

  return {
    registrar: registrar, usar: usar, estado: estado,
    separar: separar,
    separarLargo: separarLargo,
    estaEnCurso: estaEnCurso,
    prepararModelo: prepararModelo,
    estadoModelo: estadoModelo,
    estadoAceleracion: estadoAceleracion,
    get motores() { return motores; }
  };
})();
