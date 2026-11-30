/* ---------- Importador desde URL ----------

   QUÉ HACE ESTO

   Pega una dirección y se trae el audio a MDS. El audio se DECODIFICA aquí, en
   el navegador, con `decodeAudioData`. El análisis musical entero lo hace
   también el navegador (`js/motores/analisis.js`). El servidor no decodifica
   ni analiza: solo descarga el archivo y lo pasa de largo.

   EL AUDIO SE GUARDA DOS VECES Y SON DOS COSAS DISTINTAS

     - `estado.bytes`  los bytes tal cual llegaron (el .m4a de YouTube). Es lo
                       que se guarda en la biblioteca, para no perder calidad
                       ni gastarse CPU re-encoding a WAV.
     - `estado.buffer` el AudioBuffer ya decodificado. Es lo que se analiza y
                       lo que usa el editor musical.

   LAS TRES RUTAS DE ENTRADA

     1. DIRECTA: un enlace que YA es un archivo de audio (.mp3, .wav, .m4a…),
        un `blob:` o un `data:audio/`. Se baja con `fetch` normal, de la
        manera más rápida que hay. No toca el servidor.

     2. YOUTUBE: el servidor descarga con yt-dlp y devuelve el .m4a en crudo.

     3. VIMEO / SOUNDCLOUD: se detecta y se enseña el reproductor oficial
        embebido, pero NO se descarga. Se dice claramente, sin fingir.

   POR QUÉ EL .m4a Y NO UN MP3

   Convertir a MP3 necesita ffmpeg, que no está instalado en esta máquina y no
   se va a instalar. yt-dlp SÍ puede descargar el audio sin ffmpeg, pero no lo
   puede transformar: descargar y convertir son dos cosas distintas. El .m4a
   (AAC) lo decodifican de serie Safari, iOS, Chrome y Android — que es donde
   se usa MDS — y además ocupa menos que un MP3 de la misma calidad. Por eso
   se pide el .m4a y se entrega tal cual. */

window.MDS = window.MDS || {};
window.MDS.importadorUrl = (function () {
  "use strict";

  /* `T()` es el atajo de i18n: en este modulo (strict mode) se delega a
     `window.T`. Sin esto, `_analisis()` lanzaba "T is not a function". */
  function T() {
    if (window.T) return window.T.apply(null, arguments);
    return (arguments.length > 1 && typeof arguments[1] !== "object")
      ? arguments[1] : arguments[0];
  }

  /* AudioContext propio para decodificar audio sin depender del motor del editor. */
  var _audioCtx = null;
  function _getAudioCtx() {
    if (!_audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) _audioCtx = new AC();
    }
    return _audioCtx;
  }

  /* ---------- Downloading por el servidor (YouTube y compañía) ---------- */

  var RUTA_INICIAR = "/api/importar-url";
  var RUTA_ESTADO = "/api/importar-url/estado";
  var RUTA_ARCHIVO = "/api/importar-url/archivo";

  function _fallo(e) {
    var msg = (e && e.message) || String(e);
    var err = new Error(msg);
    err.codigo = (e && e.codigo) || "";
    return err;
  }

  /* Pregunta al servidor cómo va la descarga y devuelve los bytes cuando
     están listos.

     El progreso que se enseña NO es inventado: es el tamaño y la velocidad que
     yt-dlp va diciendo en el servidor. El navegador solo lo consulta cada medio
     segundo y lo enseña tal cual. */
  function _traerDelServidor(url, trabajo, onProgreso, pedirVideo) {
    return new Promise(function (resolver, rechazar) {
      var cancelado = false;
      var intentos = 0;
      var MAX_INTENTOS = 900;          // 7 min y medio a 0,5 s: abunda
      var trabajoActual = trabajo;

      if (!trabajoActual) {
        // Primer paso: pedir que empiece la descarga.
        fetch(RUTA_INICIAR, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ url: url, video: !!pedirVideo })
        }).then(function (r) {
          return r.json().catch(function () { return {}; });
        }).then(function (j) {
          if (!j || !j.ok) throw _fallo({ message: (j && j.error) || T("importar.noIniciar", "No se pudo iniciar la descarga."),
                                          codigo: (j && j.codigo) || "" });
          trabajoActual = j.trabajo;
          esperar();
        }).catch(rechazar);
        return;
      }
      esperar();

      function esperar() {
        if (cancelado) return;
        if (++intentos > MAX_INTENTOS) {
          rechazar(_fallo({ message: "Se ha agotado el tiempo de espera." }));
          return;
        }
        fetch(RUTA_ESTADO + "?trabajo=" + encodeURIComponent(trabajoActual), {
          credentials: "same-origin",
          cache: "no-store"
        }).then(function (r) {
          return r.json().catch(function () { return {}; });
        }).then(function (j) {
          if (cancelado) return;
          if (!j || !j.ok) {
            // El trabajo ya no existe: normalmente caducó. Se reintenta una vez
            // desde cero antes de rendirse.
            if (intentos < 4) { trabajoActual = null; empezar(); return; }
            rechazar(_fallo({ message: (j && j.error) || T("importar.trabajoYaNo", "Ese trabajo ya no existe."),
                              codigo: (j && j.codigo) || "" }));
            return;
          }
          if (j.progreso && onProgreso) onProgreso(j.progreso, j.pct || 0);

          if (j.estado === "error") {
            rechazar(_fallo({ message: j.error || T("importar.noAudio", "No se ha podido obtener el audio."),
                              codigo: "IMPORTAR_ERROR" }));
            return;
          }
          /* Cancelado (por esta pestaña o por otra): se acaba con el mensaje
             del servidor. Sin esto, una pestaña que no canceló se quedaba
             preguntando hasta que el trabajo caducara. */
          if (j.estado === "cancelado") {
            rechazar(_fallo({ message: j.error || T("importar.cancelada", "Importación cancelada."),
                              codigo: "IMPORTAR_CANCELADO" }));
            return;
          }
          if (j.estado === "listo") { recoger(); return; }
          setTimeout(esperar, 500);
        }).catch(function (e) {
          if (cancelado) return;
          if (intentos < 4) { setTimeout(esperar, 800); return; }
          rechazar(_fallo({ message: T("importar.sinConexion", "Se perdió la conexión con el servidor durante la descarga.") }));
        });
      }

      function empezar() {
        fetch(RUTA_INICIAR, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ url: url })
        }).then(function (r) { return r.json().catch(function () { return {}; }); })
          .then(function (j) {
            if (!j || !j.ok) throw _fallo({ message: (j && j.error) || T("importar.noIniciar", "No se pudo iniciar la descarga.") });
            trabajoActual = j.trabajo;
            esperar();
          }).catch(rechazar);
      }

      function recoger() {
        fetch(RUTA_ARCHIVO + "?trabajo=" + encodeURIComponent(trabajoActual), {
          credentials: "same-origin",
          cache: "no-store"
        }).then(function (r) {
          if (!r.ok) {
            return r.json().catch(function () { return {}; }).then(function (j) {
              throw _fallo({ message: (j && j.error) || T("importar.noRecoger", "No se pudo recoger el audio."),
                              codigo: (j && j.codigo) || "" });
            });
          }
          var titulo = "";
          var duracion = null;
          try { titulo = decodeURIComponent(r.headers.get("X-MDS-Titulo") || ""); } catch (e) {}
          var d = parseInt(r.headers.get("X-MDS-Duracion") || "0", 10);
          if (d > 0) duracion = d;
          return r.arrayBuffer().then(function (ab) {
            resolver({ bytes: ab, titulo: titulo, duracion: duracion });
          });
        }).catch(function (e) { if (!cancelado) rechazar(e); });
      }
    });
  }

  /* ---------- Conectores ---------- */

  var conectores = [
    { id: "directo", nombre: "archivo de audio",
      detectar: function (url) {
        return /\.(mp3|wav|ogg|oga|m4a|aac|flac|aif|aiff|opus)(\?|#|$)/i.test(url)
            || /^blob:/i.test(url)
            || /^data:audio\//i.test(url);
      },
      compatible: true,
      audio: true,
      obtenerAudio: function (url, onProgreso) {
        if (/^data:audio\//i.test(url)) {
          onProgreso(window.T("biblioteca.urlObteniendo", "Obteniendo audio…"));
          var partes = url.split(",");
          if (partes.length !== 2) throw new Error(T("importar.dataUrl", "data URL inválida"));
          var bin = atob(partes[1]);
          var ab = new ArrayBuffer(bin.length);
          var v = new Uint8Array(ab);
          for (var i = 0; i < bin.length; i++) v[i] = bin.charCodeAt(i);
          return Promise.resolve({ bytes: ab, titulo: "", duracion: null });
        }
        onProgreso(window.T("biblioteca.urlDescargando", "Descargando…"));
        /* "same-origin": las URL de ESTE servidor (p. ej. un MP3 de
         * /canciones) traen su audio; sin cookie de sesión el servidor
         * devuelve la página de entrada y el decode falla. A un origen
         * externo no se le manda cookie (igual que antes con "omit"). */
        return fetch(url, { credentials: "same-origin", mode: "cors" })
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            var len = parseInt(r.headers.get("content-length") || "0", 10);
            if (!r.body || !r.body.getReader) {
              return r.arrayBuffer().then(function (ab) {
                onProgreso(window.T("biblioteca.urlObteniendo", "Obteniendo audio…"));
                return { bytes: ab, titulo: "", duracion: null };
              });
            }
            var reader = r.body.getReader();
            var trozos = [];
            var recibido = 0;
            /* OJO: este `return` es imprescindible. Sin él, la IIFE de abajo
               arrancaba la lectura pero su promesa se descartaba, así que
               `obtenerAudio` resolvía con `undefined` y la importación directa
               de un archivo de audio (una URL .mp3/.wav) acababa en «archivo
               vacío» aunque la descarga hubiera ido bien. */
            return (function leer() {
              return reader.read().then(function (res) {
                if (res.done) {
                  var total = 0;
                  trozos.forEach(function (t) { total += t.length; });
                  var cab = new ArrayBuffer(total);
                  var vista = new Uint8Array(cab);
                  var off = 0;
                  trozos.forEach(function (t) { vista.set(t, off); off += t.length; });
                  onProgreso(window.T("biblioteca.urlObteniendo", "Obteniendo audio…"));
                  return { bytes: cab, titulo: "", duracion: null };
                }
                trozos.push(res.value);
                recibido += res.value.length;
                if (len > 0) {
                  var pct = Math.min(99, Math.round(recibido * 100 / len));
                  onProgreso(window.T("biblioteca.urlDescargando", "Descargando…") + " " + pct + "%", pct);
                }
                return leer();
              });
            })();
          });
      }
    },
    { id: "video", nombre: "archivo de video",
      detectar: function (url) {
        return /\.(mp4|webm|mov|m4v|ogv|avi|mkv|mpeg|mpg|wmv|flv)(\?|#|$)/i.test(url);
      },
      compatible: true,
      audio: false,
      obtenerAudio: function (url, onProgreso) {
        onProgreso(window.T("biblioteca.urlDescargando", "Descargando…"));
        /* "same-origin": las URL de ESTE servidor (p. ej. un MP3 de
         * /canciones) traen su audio; sin cookie de sesión el servidor
         * devuelve la página de entrada y el decode falla. A un origen
         * externo no se le manda cookie (igual que antes con "omit"). */
        return fetch(url, { credentials: "same-origin", mode: "cors" })
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            var len = parseInt(r.headers.get("content-length") || "0", 10);
            if (!r.body || !r.body.getReader) {
              return r.arrayBuffer().then(function (ab) {
                onProgreso(window.T("biblioteca.urlObteniendo", "Obteniendo…"));
                return { bytes: ab, titulo: "", duracion: null };
              });
            }
            var reader = r.body.getReader();
            var trozos = [];
            var recibido = 0;
            return (function leer() {
              return reader.read().then(function (res) {
                if (res.done) {
                  var total = 0;
                  trozos.forEach(function (t) { total += t.length; });
                  var cab = new ArrayBuffer(total);
                  var vista = new Uint8Array(cab);
                  var off = 0;
                  trozos.forEach(function (t) { vista.set(t, off); off += t.length; });
                  onProgreso(window.T("biblioteca.urlObteniendo", "Obteniendo…"));
                  return { bytes: cab, titulo: "", duracion: null };
                }
                trozos.push(res.value);
                recibido += res.value.length;
                if (len > 0) {
                  var pct = Math.min(99, Math.round(recibido * 100 / len));
                  onProgreso(window.T("biblioteca.urlDescargando", "Descargando…") + " " + pct + "%", pct);
                }
                return leer();
              });
            })();
          });
      }
    },
    { id: "youtube", nombre: "YouTube",
      detectar: function (url) { return /youtube\.com|youtu\.be/i.test(url); },
      compatible: true,
      obtenerAudio: function (url, onProgreso) {
        onProgreso(window.T("biblioteca.urlBuscando", "Contactando con YouTube…"), 0);
        return _traerDelServidor(url, null, function (msg, pct) { onProgreso(msg, pct); });
      },
      obtenerVideo: function (url, onProgreso) {
        /* Vídeo completo: el servidor lo baja con yt-dlp y lo combina con
           FFmpeg (el binario estático que ya hay en el entorno). Devuelve
           los bytes del .mp4 ya con imagen y sonido. */
        onProgreso(window.T("biblioteca.urlBuscando", "Contactando con YouTube…"), 0);
        return _traerDelServidor(url, null, function (msg, pct) { onProgreso(msg, pct); }, true);
      },
      embedUrl: function (url) {
        var id = idYouTube(url);
        return id ? "https://www.youtube.com/embed/" + id : null;
      }
    },
    /* Vimeo: oEmbed público para los metadatos y reproductor OFICIAL
       (`player.vimeo.com/video/<id>`). Sólo identifica: el audio sale del
       candidato confirmado, nunca de Vimeo. */
    { id: "vimeo", nombre: "Vimeo",
      detectar: function (url) { return /vimeo\.com/i.test(url); },
      capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
      compatible: false, obtenerAudio: null,
      embedUrl: function (url) {
        var m = url.match(/vimeo\.com\/(\d+)/);
        return m ? "https://player.vimeo.com/video/" + m[1] : null;
      }
    },
    { id: "soundcloud", nombre: "SoundCloud",
      detectar: function (url) { return /soundcloud\.com/i.test(url); },
      /* Sí compatible: yt-dlp trae extractor de SoundCloud y el host ya estaba
         en la lista blanca del servidor. Estaba declarado «no compatible» y el
         motor rechazaba la descarga aunque la plataforma sí deja obtener el
         audio por su vía pública. */
      compatible: true,
      obtenerAudio: function (url, onProgreso) {
        onProgreso(window.T("biblioteca.urlBuscando", "Contactando con SoundCloud…"), 0);
        return _traerDelServidor(url, null, function (msg, pct) { onProgreso(msg, pct); });
      },
      embedUrl: function (url) { return "https://w.soundcloud.com/player/?url=" + encodeURIComponent(url); }
      },
      /* ---- Plataformas del sistema universal (v15.17.0) ----
         Reconocimiento y capacidades reales de cada una. La descarga sigue
         siendo del motor de siempre: aquí solo se declara qué se puede
         hacer con cada plataforma, para que el reproductor mini lo muestre. */
      { id: "spotify", nombre: "Spotify",
        detectar: function (url) { return /open\.spotify\.com/i.test(url); },
        /* Vista previa SÍ, y es la legítima: Spotify PUBLICA su reproductor
           para insertar (el `<iframe>` que devuelve su oEmbed público, con
           `iframe_url`). Se ofrece tal cual, sin tocar su flujo protegido.
           Descargar el audio de Spotify seguiría estando prohibido porque su
           transmisión va protegida: identificar y buscar candidato, no sacar
           el archivo de aquí. */
        capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
        compatible: false, obtenerAudio: null,
        embedUrl: function (url) {
          var m = String(url).match(
            /open\.spotify\.com\/(?:intl-\w+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/);
          return m ? "https://open.spotify.com/embed/" + m[1] + "/" + m[2] : null;
        } },
      /* Amazon Music: la página es DRM y no se lee; el servidor busca el
         tema por el nombre que trae el enlace y devuelve la coincidencia
         con su vista previa de 30 s del catálogo. El audio sale del
         candidato confirmado, nunca de aquí. */
      { id: "amazon", nombre: "Amazon Music",
        detectar: function (url) { return /(music\.amazon\.|amazon\.com.*\/music\/)/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
        compatible: false, obtenerAudio: null, embedUrl: null },
      /* Apple Music: reproductor OFICIAL insertable. Apple publica su
         embed en `embed.music.apple.com` con la misma ruta que la página
         (comprobado: devuelve su reproductor). Es el suyo, no un apaño. */
      { id: "apple", nombre: "Apple Music",
        detectar: function (url) { return /(music\.apple\.com|itunes\.apple\.com)/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
        compatible: false, obtenerAudio: null,
        embedUrl: function (url) {
          var m = String(url).match(/https?:\/\/(?:www\.)?(music\.apple\.com|itunes\.apple\.com)(\/[^?#]*)?/i);
          if (!m) return null;
          return "https://embed.music.apple.com" + (m[2] || "");
        } },
      /* TIDAL: reproductor OFICIAL incrustable (`embed.tidal.com/tracks/<id>`,
         comprobado con un enlace vivo el 2026-11-15). Es el mismo jugador
         que TIDAL publica para insertar; el audio protegido no se toca. */
      { id: "tidal", nombre: "TIDAL",
        detectar: function (url) { return /(tidal\.com|listen\.tidal\.com)/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
        compatible: false, obtenerAudio: null,
        embedUrl: function (url) {
          var m = String(url).match(/(?:tidal\.com|listen\.tidal\.com)\/(?:browse\/)?track\/(\d+)/i);
          return m ? "https://embed.tidal.com/tracks/" + m[1] : null;
        } },
      /* Deezer: reproductor OFICIAL insertable. Su widget público vive en
         `widget.deezer.com/widget/<tema>/<tipo>/<id>` (el antiguo
         `/plugins/player` ya redirige ahí). */
      { id: "deezer", nombre: "Deezer",
        detectar: function (url) { return /(deezer\.com|deezer\.page\.link)/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
        compatible: false, obtenerAudio: null,
        embedUrl: function (url) {
          var m = String(url).match(/deezer\.com(?:\/[a-z]{2})?\/(track|album|playlist|artist)\/(\d+)/i);
          if (!m) return null;
          return "https://widget.deezer.com/widget/dark/" + m[1] + "/" + m[2];
        } },
    /* Mixcloud: oEmbed público (sin clave) + reproductor oficial. Lo suyo son
         SESIONES de DJ y programas: la pantalla lo dice («sesión»), y el
         audio sale del candidato confirmado, nunca de Mixcloud. */
      { id: "mixcloud", nombre: "Mixcloud",
        detectar: function (url) { return /mixcloud\.com/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
        compatible: false, obtenerAudio: null, embedUrl: null },
    /* Bandcamp: metadatos y reproductor OFICIAL salen de la página pública
         del artista (etiquetas og: y su EmbeddedPlayer, que el servidor
         descubre y manda en `metadatos.reproductor`). No es origen de
         descarga: el audio sale del candidato confirmado. */
      { id: "bandcamp", nombre: "Bandcamp",
        detectar: function (url) { return /bandcamp\.com/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: true, audio: false},
        compatible: false, obtenerAudio: null, embedUrl: null },
    /* TikTok: MISMO CAMINO que Spotify, TIDAL y el resto. Se leen los
       metadatos del vídeo (leyenda y cuenta, ya limpios), se busca la
       canción en YouTube, la pantalla enseña el nombre y la persona
       confirma: si es esa, se descarga de YOUTUBE; si no, siguiente opción.
       El enlace de TikTok sólo identifica: aquí NUNCA se descarga audio de
       la red social. Tampoco hay minireproductor de TikTok: lo que se
       enseña es el nombre, la cuenta y la carátula de los metadatos. */
    { id: "tiktok", nombre: "TikTok",
        detectar: function (url) { return /(tiktok\.com|vm\.tiktok\.com)/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: false, audio: false},
        compatible: false, obtenerAudio: null, embedUrl: null },
    /* Instagram: MISMO CAMINO que Spotify, TIDAL y el resto. El servidor
       lee la publicación con yt-dlp en modo «solo información» (sin
       descargar) y de ahí salen el título, la cuenta y la miniatura; con
       eso se busca la canción en YouTube y la persona confirma el
       candidato. Si la publicación es privada, el intento acaba con el
       motivo real: no se elude ninguna protección. Sin minireproductor:
       nombre, cuenta y carátula de los metadatos. */
    { id: "instagram", nombre: "Instagram",
        detectar: function (url) { return /(instagram\.com|instagr\.am)/i.test(url); },
        capacidades: {metadatos: true, caratula: true, previa: false, audio: false},
        compatible: false, obtenerAudio: null, embedUrl: null }
    ];

  function detectar(url) {
    for (var i = 0; i < conectores.length; i++) {
      if (conectores[i].detectar(url)) return conectores[i];
    }
    return null;
  }

  /* ---------- Estado de la importación en curso ---------- */
  var estado = null;

  /* Lee las etiquetas del archivo descargado (ID3, MP4, Vorbis, RIFF).
     Es el ÚLTIMO eslabón de la cadena de metadatos y solo se usa cuando el
     audio ya está en el navegador: una URL directa o el resultado de una
     descarga confirmada. Devuelve el resultado del lector o null; nunca
     lanza — un archivo raro no puede tumbar la importación. */
  function _leerEtiquetas(bytes) {
    try {
      var E = window.MDS && MDS.etiquetasAudio;
      if (!E || typeof E.leer !== "function" || !bytes) return null;
      var r = E.leer(bytes);
      if (!r) return null;
      return r;
    } catch (e) {
      return null;
    }
  }

  function iniciar(url, opciones) {
    url = String(url || "").trim();
    if (!url) return Promise.reject(new Error(T("importar.urlVacia", "URL vacía")));
    try { new URL(url); } catch (e) { return Promise.reject(new Error(T("importar.urlInvalida", "URL inválida"))); }

    var conector = detectar(url);
    if (!conector) return Promise.reject(new Error("PROVEEDOR_DESCONOCIDO"));
    if (!conector.compatible) {
      return Promise.reject(new Error("PROVEEDOR_NO_COMPATIBLE:" + conector.id));
    }

    /* Identidad del candidato que la persona CONFIRMÓ (flujo universal).
       Vive en la importación de principio a fin: el título que se guarda, el
       nombre del archivo y el origen del destino salen de aquí, no de lo que
       la fuente de descarga diga por su cuenta. Así confirmar una canción no
       puede acabar poniéndole a la banda otro nombre en silencio. */
    var candidato = (opciones && opciones.candidato) || null;
    var plataformaOrigen = (opciones && opciones.plataformaOrigen) || "";

    /* Referencia ESTABLE a esta importación. Las promesas de abajo siguen en
       vuelo aunque el usuario cancle (`cancelar()` anula el puntero de módulo
       `estado`) o empiece OTRA importación (que reemplaza `estado`). Si las
       callbacks leyeran el puntero de módulo, al cancelar verían `null` y
       reventarían con un TypeError ininteligible, y al reimportar escribirían
       sobre la importación NUEVA (la canción B heredaba el análisis de la A).
       Cada cadena trabaja sobre SU `est` y solo comprueba `est.cancelado`. */
    var est = {
      url: url, conector: conector,
      bytes: null,        // bytes originales (para guardar sin re-encoding)
      buffer: null,       // AudioBuffer decodificado (para analizar y editar)
      nombre: "", titulo: "", tituloFuente: "", duracionPlataforma: null,
      candidato: candidato,                 // identidad confirmada (o null)
      plataformaOrigen: plataformaOrigen,   // de dónde salió el enlace original
      etiquetas: null,      // metadatos leídos del archivo, si se leyeron
      analisis: null,     // se calcula UNA vez y se reutiliza
      analizando: false,
      cancelado: false, pct: 0,
      progreso: window.T("biblioteca.urlComprobando", "Comprobando la fuente…")
    };
    estado = est;

    var onProgreso = function (msg, pct) {
      if (est.cancelado) return;
      if (msg) est.progreso = msg;
      if (typeof pct === "number") est.pct = pct;
    };

    return Promise.resolve()
      .then(function () { return conector.obtenerAudio(url, onProgreso); })
      .then(function (r) {
        if (est.cancelado) throw new Error("CANCELADO");
        var bytes = r && r.bytes;
        if (!bytes || !bytes.byteLength) throw new Error(T("importar.archivoVacio", "archivo vacío"));
        est.bytes = bytes;
        est.tituloFuente = (r && r.titulo) || "";
        /* El título que manda es el del candidato confirmado; si no se
           confirmó ninguno (importación directa de siempre), el de la fuente.
           El título provisional que el servidor pone cuando la plataforma no
           da datos («Contenido de …») NO sustituye a uno real de la fuente. */
        var tituloCandidato = (candidato && !candidato.metadatos_incompletos &&
                               candidato.titulo) ? candidato.titulo : "";
        est.titulo = tituloCandidato || est.tituloFuente;
        est.duracionPlataforma = (r && r.duracion) ||
          (candidato && candidato.duracion) || null;

        /* ÚLTIMO RECURSO de metadatos: las etiquetas del propio archivo.
           Solo se leen cuando el audio YA está aquí y la fuente no ha dado
           título; nunca se baja nada para leer etiquetas. Si el archivo no
           las tiene o no se pueden leer, el título se queda vacío y más
           adelante se dirá SIN_METADATOS: no se inventa. */
        if (!est.titulo) {
          est.etiquetas = _leerEtiquetas(bytes);
          if (est.etiquetas && est.etiquetas.titulo) est.titulo = est.etiquetas.titulo;
        }

        // Nombre: el título que manda la plataforma si lo hay; si no, el
        // último trozo de la URL.
        var nombre = est.titulo || "";
        var nombreEsTitulo = !!nombre;
        if (!nombre) {
          // Un `data:` URL NO tiene un final de ruta útil: su "último trozo"
          // es el base64 entero del archivo, que no es un nombre sino un
          // kilobyte de letras y signos. Se detecta y se descarta.
          if (!/^data:/i.test(url)) {
            nombre = url.split("/").pop().split("?")[0] || "";
            try { nombre = decodeURIComponent(nombre); } catch (e) {}
          }
        }
        // Si aun así sale algo sin parecido a nombre (larguísimo, o solo
        // caracteres de base64), se usa un nombre genérico con la extensión.
        // OJO: el límite de 80 se aplica SOLO a lo que sale de la URL: un
        // título real largo (los títulos de SoundCloud pasan de 90 caracteres
        // con toda normalidad) no se tira a la basura, se recorta. Antes,
        // confirmar una canción con título largo acababa guardando el tema
        // como «audio importado» y se perdía su identidad.
        var ext = (nombre.match(/\.([A-Za-z0-9]{2,4})$/) || [])[1];
        var soloBase64 = /^[A-Za-z0-9+/=_-]{40,}$/.test(nombre);
        if (!nombre || soloBase64 || (!nombreEsTitulo && nombre.length > 80)) {
          nombre = "audio importado" + (ext ? "." + ext.toLowerCase() : "");
        } else if (nombre.length > 80) {
          nombre = nombre.slice(0, 80);
        }
        est.nombre = nombre.slice(0, 200);

        if (conector.audio === false) {
          // Vídeo: intentar extraer la pista de audio (decodeAudioData puede
          // decodificar el audio de un MP4 si el códec es compatible). Si
          // funciona, el MP3 queda disponible; si no, solo el vídeo.
          return _decodificar(bytes).then(function (buf) {
            if (est.cancelado) throw new Error("CANCELADO");
            est.buffer = buf;
            if (!est.duracionPlataforma) est.duracionPlataforma = buf.duration;
            est.progreso = window.T("biblioteca.urlListo", "Audio extraído del vídeo.");
            est.pct = 100;
            return est;
          }).catch(function () {
            // Sin audio extraíble: el vídeo sigue descargable, pero no hay MP3.
            est.buffer = null;
            est.progreso = window.T("biblioteca.urlListo", "Vídeo listo para descargar.");
            est.pct = 100;
            return est;
          });
        }
        est.progreso = window.T("biblioteca.urlAnalizando", "Analizando audio…");
        return _decodificar(bytes).then(function (buf) {
          if (est.cancelado) throw new Error("CANCELADO");
          est.buffer = buf;
          if (!est.duracionPlataforma) est.duracionPlataforma = buf.duration;
          est.progreso = window.T("biblioteca.urlListo", "Audio listo para importar.");
          est.pct = 100;
          return est;
        });
      })
      .catch(function (e) {
        if (est) est.estadoError = (e && e.message) || String(e);
        throw e;
      });
  }

  /* Decodifica los bytes a AudioBuffer. */
  function _decodificar(bytes) {
    var ctx = _getAudioCtx();
    if (!ctx) return Promise.reject(new Error(T("importar.noDecodificar", "Este navegador no puede decodificar audio.")));
    // `decodeAudioData` se lleva el ArrayBuffer por detros: se le pasa una
    // COPIA, porque si se destruyera el original, los bytes que se van a
    // guardar en la biblioteca se quedarían inservibles.
    return ctx.decodeAudioData(bytes.slice(0)).then(function (buf) {
      return buf;
    }).catch(function () {
      throw new Error("El archivo que ha llegado no es audio que este navegador "
                    + "entienda. Si es un .m4a muy raro, prueba otro enlace.");
    });
  }

  /* El análisis musical. Se hace UNA SOLA VEZ por canción: la primera vez que
     se pide, se calcula y se guarda en el estado; las siguientes devuelven la
     misma cifra sin volver a mirar el audio. Esto es lo que hace que añadir a
     Música y al Editor a la vez no cueste el doble de trabajo.

     OJO CON QUÉ SE LE PASA: `analisis.analizar()` quiere el ArrayBuffer CRUDO
     (los bytes tal cual llegaron), porque el motor de análisis se decodifica
     por su cuenta. Si se le pasa el AudioBuffer revienta con "slice is not a
     function", porque un AudioBuffer no tiene `.slice()`. El AudioBuffer se
     queda para el editor, que sí lo necesita ya decodificado. */
  function _analisis() {
    /* Referencia ESTABLE a la importación de la que se analiza el audio. Las
       callbacks de `analizar` siguen en vuelo aunque se cancle o se reimporta:
       escribir sobre el puntero de módulo `estado` dejaba que la canción B
       heredara el ANÁLISIS de la cancelada A (corrupción silenciosa). Se trabaja
       sobre `est` (el objeto de ESTA importación), que `cancelar()` no toca. */
    var est = estado;
    if (!est || !est.bytes) return Promise.reject(new Error("sin audio"));
    if (est.analisis) return Promise.resolve(est.analisis);
    if (est.analizando) return est.promesaAnalisis;

    est.analizando = true;
    est.progreso = window.T("biblioteca.urlAnalizando", "Analizando audio…");
    var A = window.MDS && MDS.motores && MDS.motores.analisis;
    if (!A || !A.analizar) { est.analizando = false; return Promise.reject(new Error(T("importar.analisisNo", "análisis no disponible"))); }

    // Se le pasa una COPIA: `decodificar` llama a `.slice(0)` sobre lo que
    // recibe, y aunque hoy no destruya nada, regalar el original que después
    // hay que guardar en la biblioteca sería tirar dos veces con la misma
    // ficha.
    est.promesaAnalisis = A.analizar(est.bytes.slice(0)).then(function (an) {
      est.analisis = an;
      est.analizando = false;
      est.promesaAnalisis = null;
      est.progreso = window.T("biblioteca.urlListo", "Audio listo para importar.");
      return an;
    }).catch(function (e) {
      est.analizando = false;
      est.promesaAnalisis = null;
      throw e;
    });
    return est.promesaAnalisis;
  }

  function cancelar() { if (estado) estado.cancelado = true; estado = null; }
  function estadoActual() { return estado; }
  function limpiar() { estado = null; }

  /* ---------- Guardar los bytes originales en la biblioteca ----------
     `MDS.proyecto.audio.guardar` espera un BLOB y devuelve una PROMESA. Las dos
     cosas importan: pasar un AudioBuffer (que es lo que se hacía antes) deja el
     tema guardado pero imposible de reproducir, porque el resto de la app lee
     el audio con `blob.arrayBuffer()`, y eso es justo lo que guarda. Además la
     promesa hay que ESPERARLA, o el tema aparece antes de que el audio esté
     dentro y parece que funciona cuando en realidad no. */
  /* `_blobOriginal(est)` — recibe la referencia estable de la importación (que
     es con la que se está trabajando); sin ella, cae al puntero de módulo. */
  function _blobOriginal(est) {
    var e = est || estado;
    if (!e || !e.bytes) return null;
    try { return new Blob([e.bytes], { type: "audio/mp4" }); } catch (err) { return null; }
  }

  /* ---------- Los cuatro destinos ---------- */

  function _analisisYCodigo() {
    return _analisis().then(function (an) {
      return {
        analisis: an,
        contrato: (window.MDS && MDS.motores && MDS.motores.reloj
                    && MDS.motores.reloj.VERSION) || 1
      };
    });
  }

  /* ---------- Los destinos ----------
     Cada uno devuelve `{ok, destino, ...}` en vez derejectar sin más, para que
     quien llama (el modal) pueda decir qué se ha hecho y qué no.

     Hay cuatro destinos independientes (Música, Editor musical, Multipista y
     proyecto), cada uno con su botón. «Ambos» se retiró: quien quiere Música y
     Editor pulsa los dos, y así se ve cuál de los dos falla si falla.

     NADA de esto navega. La navegación es de `app.js`, que es quien tiene
     `navegar()`. Aquí solo se hace el trabajo y se cuenta. */

  /* Las cuatro rutas de destino (`anadirAMusica`, `anadirAEditor`,
     `anadirAMultipista`, `anadirAProyecto`) devuelven SIEMPRE una promesa: es
     lo que espera quien las llama (`irA()` hace `p.then(...)`, y un `return`
     suelto desde el cuerpo de la función no lleva promesa).

     Antes estas dos auxiliares devolvían un objeto pelado. Los `return _ok(...)`
     que están DENTRO de un `.then(...)` funcionaban porque la cadena adopta el
     valor; el `return _ok(...)` con el que acaba `anadirAMultipista` salía del
     cuerpo principal y llegaba como objeto, así que `p.then` reventaba con
     «TypeError: p.then is not a function». El audio sí entraba en Multipista,
     pero el modal se quedaba en «Preparando…» para siempre y con los botones de
     destino deshabilitados: el usuario no sabía si se había hecho o no.

     Devolviendo promesas aquí, el contrato se cumple estructuralmente y no
     depende de que cada `return` se acuerde de envolverse. */
  function _ok(destino, extra) {
    var r = { ok: true, destino: destino };
    for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) r[k] = extra[k];
    return Promise.resolve(r);
  }

  function _mal(destino, e) {
    return Promise.resolve({
      ok: false, destino: destino, error: ((e && e.message) || String(e))
    });
  }

  /* ---- 1. Añadir a Música -------------------------------------------
     Usa EXACTAMENTE el camino que usa `añadirArchivos` al meter un archivo
     desde el disco: `MDS.proyecto.audio.guardar(temaId, blob)` y después el
     tema a `proyecto.actual.musica.temas`. Se espera la promesa del guardado,
     porque si no el tema aparece antes de que el audio esté dentro y parece
     que funciona cuando en realidad no. */
  function anadirAMusica() {
    if (!estado || !estado.bytes) return Promise.resolve(_mal("musica", T("importar.noAudioDescargado", "no hay audio descargado")));
    /* Referencia ESTABLE: `_analisisYCodigo()` tarda, y mientras tanto el
       usuario puede cancelar o reimportar (el puntero `estado` cambia). Los
       datos del tema se leen de ESTA importación, no de la vigente. */
    var est = estado;
    var p = window.MDS && MDS.proyecto && MDS.proyecto.actual;
    if (!p) return Promise.resolve(_mal("musica", T("importar.noProyecto", "no hay un proyecto abierto")));

    return _analisisYCodigo().then(function (r) {
      var nombre = est.nombre;
      var temas = (p.musica && p.musica.temas) || [];

      function crearTema() {
        var tema = {
          id: "u" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
          nombre: nombre,
          duracion: est.duracionPlataforma || (est.buffer && est.buffer.duration) || 0,
          datos: null,
          analisis: r.analisis,
          analisis_contrato: r.contrato,
          origen: {
            tipo: "importado_url", url: est.url, proveedor: est.conector.id,
            titulo: est.titulo || "",
            /* De dónde salió el enlace que pegó la persona, cuando NO es la
               propia fuente de descarga (Spotify → candidato de YouTube):
               identificarse en una plataforma y bajar el candidato de otra
               son dos cosas distintas y el origen guarda las dos. */
            plataforma_origen: est.plataformaOrigen || est.conector.id,
            /* Identidad del candidato confirmado: qué canción se eligió, de
               qué fuente y con qué puntuación. Sin esto, un Spotify que
               acaba en un candidato de YouTube quedaría registrado como un
               YouTube a secas y se perdería la relación. */
            candidato: est.candidato ? {
              titulo: est.candidato.titulo || "",
              fuente: est.candidato.fuente || "",
              enlace: est.candidato.enlace || "",
              puntuacion: est.candidato.puntuacion
            } : null
          },
          solo_referencia: false
        };

        var blob = _blobOriginal(est);
        if (!blob || !(MDS.proyecto.audio && MDS.proyecto.audio.guardar)) {
          return _mal("musica", T("importar.noGuardar", "este navegador no puede guardar el audio"));
        }

        return MDS.proyecto.audio.guardar(tema.id, blob).then(function () {
          temas.push(tema);
          // La lista de Música se repinta aquí mismo, para que quien llegue
          // después vea la canción ya en su sitio.
          try { if (typeof window.pintarTemas === "function") window.pintarTemas(); } catch (e) {}
          try { if (window.MDS && MDS.motores && MDS.motores.exportacion
                 && MDS.motores.exportacion.limpiarCache) {
          MDS.motores.exportacion.limpiarCache();
        } } catch (e) {}
        return _ok("musica", { tema: tema, id: tema.id });
      }).catch(function (e) {
        return _mal("musica", T("importar.noGuardarAudio", {e: ((e && e.message) || e)}, "no se pudo guardar el audio: {e}"));
      });
      }

      /* Sin duplicados reales: si hay un tema con el mismo nombre PERO su
         audio no está en este equipo, declararlo duplicado deja una canción
         que no suena. En ese caso se vuelve a guardar el audio. */
      var existente = temas.filter(function (t) { return t.nombre === nombre; })[0];
      if (existente && existente.id &&
          MDS.proyecto.audio && MDS.proyecto.audio.obtener) {
        return MDS.proyecto.audio.obtener(existente.id).then(function (blob) {
          if (blob) {
            return _ok("musica", { duplicado: true, tema: existente, id: existente.id });
          }
          return crearTema();
        });
      }
      return crearTema();
    }).catch(function (e) { return _mal("musica", e); });
  }

  /* ---- 2. Añadir a Editor musical -----------------------------------
     Delega en `editorMusicalUI.anadirBufferAEditor`, que es el camino de
     importación del propio editor: el MISMO que usan «importar archivo» y la
     biblioteca. Así la pista sale con sus picos calculados (que es lo que
     dibuja la forma de onda), entra en el historial de deshacer, y se ve al
     ajustar la vista. Nada de una segunda vía.

     No pide proyecto: el Editor musical trabaja por su cuenta, y obligarlo a
     haber uno cerraría la ventana justo en el caso más normal (probar una
     canción antes de decidir nada). */
  function anadirAEditor() {
    if (!estado || !estado.buffer) return Promise.resolve(_mal("editor", T("importar.noDecodificado", "no hay audio decodificado")));
    var EMUI = window.MDS && MDS.editorMusicalUI;
    if (!EMUI || !EMUI.anadirBufferAEditor) {
      return Promise.resolve(_mal("editor", T("importar.editorNo", "el Editor musical no está disponible")));
    }
    return EMUI.anadirBufferAEditor(estado.buffer, estado.nombre, "importado_url")
      .then(function (pista) {
        return _analisis().then(function (an) {
          return _ok("editor", { pista: pista, idPista: pista && pista.id, analisis: an });
        }).catch(function () {
          // El análisis es un extra: si el detector falla, la pista sigue
          // dentro y es utilizable. No se pierde el audio por eso.
          return _ok("editor", { pista: pista, idPista: pista && pista.id, sinAnalisis: true });
        });
      })
      .catch(function (e) { return _mal("editor", e); });
  }

  /* ---- 3. Añadir a Multipista --------------------------------------
     La pista del importador ya viene con su buffer decodificado; el flujo de
     Multipista es `anyadirPista()` (crea la pista) y `anyadirClip()` (le da el
     clip con el audio). Se reutilizan los dos tal cual, y el clip se queda con
     el MISMO buffer que ya se descargó: no se vuelve a descargar ni a
     analizar.

     Multipista vive dentro del proyecto: sin proyecto activo no hay sesión
     donde poner la pista, y crear una a dejaría música en un sitio que no
     existe. Por eso se comprueba el proyecto, igual que en Música. */
  function anadirAMultipista() {
    if (!estado || !estado.buffer) return Promise.resolve(_mal("multipista", T("importar.noDecodificado", "no hay audio decodificado")));
    var P = window.MDS && MDS.proyecto && MDS.proyecto.actual;
    if (!P) return Promise.resolve(_mal("multipista", T("importar.noProyecto", "no hay un proyecto abierto")));

    var MP = window.MDS && MDS.multiplay;
    if (!MP || !MP.anyadirPista || !MP.anyadirClip) {
      return Promise.resolve(_mal("multipista", T("importar.multipistaNo", "Multipista no está disponible")));
    }

    /* Sesión: Multipista siempre trabaja sobre una sesión. Si no hay ninguna
       abierta, se abre una; si tampoco se puede, se dice y se deja. */
    if (!MP.sesionActual && typeof MP.iniciarSesion === "function") {
      try { MP.iniciarSesion(window.T("multiplay.tituloDefault", "Mi sesión")); }
      catch (e) { /* sin sesión no hay pista que poner */ }
    }
    if (!MP.sesionActual) {
      return Promise.resolve(_mal("multipista", T("importar.noSesion", "no hay una sesión abierta")));
    }

    var nombre = estado.nombre || (estado.titulo || "Pista");
    var duracion = estado.buffer.duration || estado.duracionPlataforma || 0;

    var idPista = MP.anyadirPista("", nombre, duracion);
    if (!idPista) return Promise.resolve(_mal("multipista", T("importar.noPista", "no se pudo crear la pista")));
    var pista = (MP.sesionActual.pistas || []).filter(function (p) {
      return p && p.id === idPista;
    })[0];
    if (!pista) return Promise.resolve(_mal("multipista", T("importar.noPistaNueva", "no se encontró la pista creada")));

    var idClip = MP.anyadirClip(idPista, "", nombre, duracion, 0);
    if (!idClip) return Promise.resolve(_mal("multipista", T("importar.noClip", "no se pudo añadir el clip")));
    var clip = pista.clips.filter(function (c) { return c && c.id === idClip; })[0];
    if (!clip) return Promise.resolve(_mal("multipista", T("importar.noClipNuevo", "no se encontró el clip creado")));

    clip.buffer = estado.buffer;
    clip.fin = estado.buffer.duration;
    clip.largoOriginal = estado.buffer.duration;
    try { MP.seleccionarPista(idPista); } catch (e) { /* es un detalle, no un fallo */ }
    try { if (typeof MP.actualizarPistasUI === "function") MP.actualizarPistasUI(); } catch (e) {}
    /* Autoguardado silencioso: cerrar la pestaña justo después de importar
       no debe perder la pista recién creada. */
    try { MP.guardarSilencioso(); } catch (e) { /* guardar sigue siendo manual si falla */ }
    return _ok("multipista", { pista: pista, idPista: idPista, clip: clip, idClip: idClip });
  }

  /* ---- 5. Añadir al proyecto ----------------------------------------
     En SkateDS la música de un proyecto vive en
     `proyecto.actual.musica.temas`: es el mismo sitio que la pestaña Música.
     Lo que cambia al decirlo "al proyecto" es que además hay que GUARDAR el
     proyecto, para que la canción siga ahí cuando se cierre la app o se
     recargue. Sin ese paso, añadir "al proyecto" y cerrar sin guardar
     perdería la canción. */
  function anadirAProyecto() {
    return anadirAMusica().then(function (r) {
      if (!r.ok) return r;
      var P = window.MDS && MDS.proyecto;
      if (!P) return r;
      try {
        if (typeof window.guardarLocal === "function") { window.guardarLocal(); return r; }
      } catch (e) { /* se intenta el guardado del servidor */ }
      try {
        if (typeof P.guardar === "function") return P.guardar(P.actual).then(function () { return r; })
          .catch(function () { return r; });
      } catch (e) { /* si no se puede guardar, el tema sigue en memoria */ }
      return r;
    });
  }

  function embedUrl(url) {
    var c = detectar(url);
    if (!c || !c.embedUrl) return null;
    return c.embedUrl(url);
  }

  /* ---------- YouTube: identificador real del vídeo ---------- */

  /* idYouTube(url) -> "dQw4w9WgXcQ" | null
   *
   * Antes solo se miraba `[?&]v=` y `youtu.be/`. Con eso fallaban tres formas
   * muy corrientes de copiar un enlace, y en las tres el reproductor no aparecía
   * sin decir nada:
   *
   *   · /shorts/ABC…          -> null
   *   · /embed/ABC…            -> null   (es justo una URL de inserción)
   *   · youtu.be/ABC…&t=…      -> atención: `t` y el resto van detrás
   *
   * También se cuelgan sin querer el `list=` de una lista de reproducción: si
   * se leyera ese parámetro como si fuera el vídeo, la previsualización sería
   * de la lista y no de la pieza elegida. Por eso el parámetro `v` se busca con
   * anclas (`?v=` o `&v=`) y por ruta, nunca como «lo que va después de =».
   *
   * Se usa `URL` porque normaliza el texto pegado (espacios, mayúsculas) y
   * separa bien los parámetros de la ruta; el texto puede venir de cualquier
   * sitio y no siempre está limpio. */
  function idYouTube(url) {
    var u = String(url || "");
    var ID = "([A-Za-z0-9_-]{11})";
    var m;
    try {
      var p = new URL(u);
      /* 1) El parámetro `v` manda: es el vídeo concreto, y da igual que
         detrás venga `list`, `t`, `index` u otros. */
      m = p.searchParams.get("v");
      if (m && /^[A-Za-z0-9_-]{11}$/.test(m)) return m;
      /* 2) Si no hay `v`, el identificador va en la ruta: /shorts/, /embed/,
         /live/, /v/ y el propio youtu.be. */
      m = p.pathname.match(/\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      if (m && /^[A-Za-z0-9_-]{11}$/.test(m[1])) return m[1];
      /* 3) Enlace corto youtu.be: el identificador es el primer trozo. */
      if (/(^|\.)youtu\.be$/i.test(p.hostname)) {
        m = p.pathname.match(/^\/([^/?#]+)/);
        if (m && /^[A-Za-z0-9_-]{11}$/.test(m[1])) return m[1];
      }
    } catch (e) {
      /* URL no válida: se intenta a pelo, que cubre texto sin esquema. */
      m = u.match(/[?&]v=([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
      m = u.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
    }
    return null;
  }

  /* ---------- Comprobar si el vídeo se puede insertar ---------- */

  /* Es una IP suelta, sin nombre de dominio. YouTube NO reproduce el vídeo
   * incrustado cuando la página que lo incrusta se sirve así: su reproductor
   * necesita identificar la web que lo aloja y una IP no le sirve. Comprobado
   * con el mismo vídeo: desde `http://localhost:PORT` se ve, y desde
   * `http://127.0.0.1:PORT` responde «Este vídeo no está disponible».
   *
   * `localhost` NO cuenta: es un nombre, y sí funciona. */
  function servidoDesdeIp(origen) {
    var o = String(origen || "");
    if (!o && typeof location !== "undefined") o = location.origin || "";
    var m = o.match(/^[a-z][a-z0-9+.-]*:\/\/(\[[0-9a-f:.]+\]|[^/:?#]+)/i);
    if (!m) return false;
    var host = m[1].toLowerCase();
    if (host.charAt(0) === "[") return true;                 /* IPv6 literal */
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false; /* es un nombre */
    return true;                                             /* IPv4 literal */
  }

  /* comprobarEnlace(url) -> Promise
   *
   * Dice si lo que se ha pegado se puede previsualizar, y por qué no si no se
   * puede. Distingue tres cosas que antes salían todas como el mismo cuadro
   * negro:
   *
   *   { estado: "ok",    ... }  el vídeo existe y admite inserción
   *   { estado: "ip",    ... }  el vídeo está bien, pero la página se sirve
   *                             desde una IP y YouTube no lo reproduce aquí
   *   { estado: "vacio", ... }  el vídeo no existe, es privado o su dueño
   *                             quitó la inserción
   *   { estado: "sin-preview" } la fuente no tiene reproductor propio
   *
   * La comprobación usa la ficha pública de YouTube (`oembed`). Responde 200
   * con los datos del vídeo y 400 cuando no se puede insertar, y además
   * permite consultas desde el navegador, así que no hace falta tocar el
   * servidor ni instalar nada. */
  function comprobarEnlace(url) {
    var c = detectar(url);
    if (!c) return Promise.resolve({ estado: "sin-preview", motivo: "PROVEEDOR_DESCONOCIDO" });
    if (!c.embedUrl || !c.embedUrl(url)) {
      return Promise.resolve({ estado: "sin-preview", motivo: "SIN_REPRODUCTOR" });
    }
    if (c.id !== "youtube") return Promise.resolve({ estado: "ok", url: c.embedUrl(url) });

    var id = idYouTube(url);
    if (!id) return Promise.resolve({ estado: "sin-preview", motivo: "SIN_ID" });

    var ficha = "https://www.youtube.com/oembed?format=json&url=" +
      encodeURIComponent("https://www.youtube.com/watch?v=" + id);

    return fetch(ficha, { credentials: "omit" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (j) {
        var base = { url: c.embedUrl(url), id: id,
                     titulo: j && j.title ? j.title : "",
                     autor: j && j.author_name ? j.author_name : "" };
        if (servidoDesdeIp()) {
          /* El vídeo está bien; el que no encaja es el sitio que lo aloja. */
          return Object.assign(base, { estado: "ip" });
        }
        return Object.assign(base, { estado: "ok" });
      })
      .catch(function () {
        return { estado: "vacio", id: id, url: c.embedUrl(url) };
      });
  }

    /* ================================================================
       SISTEMA UNIVERSAL DE IDENTIFICACIÓN (v15.17.0)
       ----------------------------------------------------------------
       Una sola arquitectura para las nueve plataformas. Identificar y
       descargar son operaciones separadas: pegar un enlace NUNCA arranca
       una descarga. El audio se baja después, con el motor de siempre,
       sólo cuando la persona confirma un candidato.
       ================================================================ */

    var RUTA_IDENTIFICAR = "/api/identificar";

    /* Contexto de la operación en curso. Vive en el módulo, no en la
       interfaz: así minimizar y volver a ampliar el reproductor mini no
       lo pierde, aunque la pantalla se repinte. */
    var operacion = null;

    function identificar(url) {
      url = String(url || "").trim();
      if (!url) return Promise.reject(new Error(T("importar.urlVacia", "URL vacía")));
      return fetch(RUTA_IDENTIFICAR, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        credentials: "same-origin",
        body: JSON.stringify({url: url})
      }).then(function (r) {
        return r.json().then(function (j) { return {s: r.status, j: j}; });
      }).then(function (x) {
        var j = x.j || {};
        if (!j.ok) {
          var e = new Error(j.error || "no se pudo identificar");
          e.codigo = j.codigo || "";
          e.plataforma = j.plataforma || "";
          throw e;
        }
        /* Sin duplicados: el mismo enlace no se presenta dos veces. El
           servidor ya los filtra por URL; aquí se vuelve a filtrar por si
           acaso, porque un candidato repetido gasta un «No, siguiente» del
           usuario y le hace pensar que la búsqueda se ha quedado sin
           alternativas cuando no es así. */
        var vistos = {};
        var candidatos = [];
        (j.candidatos || []).forEach(function (c) {
          var k = (c && c.enlace) || ((c && c.titulo) + "|" + (c && c.artista));
          if (!k || vistos[k]) return;
          vistos[k] = 1;
          candidatos.push(c);
        });
        operacion = {
          url: url,
          plataforma: j.plataforma,
          nombrePlataforma: j.nombre_plataforma || j.plataforma,
          capacidades: j.capacidades || {},
          metadatos: j.metadatos || {},
          candidatos: candidatos,
          indice: 0,
          decisiones: [],
          confirmado: null,
          descargando: false,
          destino: null
        };
        return operacion;
      });
    }

    function operacionActual() { return operacion; }

    function candidatoActual() {
      if (!operacion || !operacion.candidatos.length) return null;
      if (operacion.indice >= operacion.candidatos.length) return null;
      return operacion.candidatos[operacion.indice];
    }

    function quedanCandidatos() {
      return !!operacion && operacion.indice < operacion.candidatos.length - 1;
    }

    /* «No, siguiente»: se rechaza el candidato actual (queda registrado) y se
       muestra el siguiente. No se reinicia la identificación ni se pierde el
       enlace original. */
    function rechazarCandidato() {
      if (!operacion) return null;
      var c = candidatoActual();
      if (c) {
        operacion.decisiones.push({
          titulo: c.titulo, artista: c.artista,
          /* El enlace identifica a la decisión de forma única: sin él no se
             puede demostrar (ni auditar) que ningún candidato rechazado se
             presenta dos veces. */
          enlace: c.enlace || "",
          decision: "rechazado",
          cuando: Date.now()
        });
      }
      operacion.indice += 1;
      return candidatoActual();
    }

    /* «Sí, es esta»: se detiene la presentación de alternativas y se devuelve
       el candidato para que la interfaz llame a `iniciar()` —el motor de
       descarga de siempre—. No descarga nada por sí sola. */
    function confirmarCandidato() {
      if (!operacion) return null;
      var c = candidatoActual();
      if (!c) return null;
      operacion.confirmado = c;
      return c;
    }

    function limpiarOperacion() { operacion = null; }

  return {
    conectores: conectores,
    identificar: identificar,
    operacionActual: operacionActual,
    candidatoActual: candidatoActual,
    quedanCandidatos: quedanCandidatos,
    rechazarCandidato: rechazarCandidato,
    confirmarCandidato: confirmarCandidato,
    limpiarOperacion: limpiarOperacion,
    detectar: detectar,
    iniciar: iniciar,
    cancelar: cancelar,
    estado: estadoActual,
    limpiar: limpiar,
    anadirAMusica: anadirAMusica,
    anadirAEditor: anadirAEditor,
    anadirAMultipista: anadirAMultipista,
    anadirAProyecto: anadirAProyecto,
    embedUrl: embedUrl,
    idYouTube: idYouTube,
    servidoDesdeIp: servidoDesdeIp,
    comprobarEnlace: comprobarEnlace
  };
})();