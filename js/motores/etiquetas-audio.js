/* ---------- Etiquetas de audio (ID3 y equivalentes) ----------

   QUÉ HACE ESTO

   Lee los metadatos que van DENTRO del archivo de audio: título, artista,
   álbum, número de pista, año y portada. Es el ÚLTIMO eslabón de la cadena
   de recuperación de metadatos, no el primero:

     1. metadatos que da la plataforma de origen;
     2. endpoints públicos legítimos (oEmbed, API de Deezer, iTunes…);
     3. identificación de la canción y búsqueda de candidatos en YouTube;
     4. etiquetas del archivo, CUANDO SE TIENE EL ARCHIVO de forma legítima;
     5. si aún no hay nada: SIN_METADATOS, sin inventar nada.

   CUÁNDO SE TIENE EL ARCHIVO

   Sólo en dos casos, y en los dos el archivo ya está en el navegador porque
   SkateDS lo ha bajado por su cuenta:

     · una URL DIRECTA de audio (.mp3, .m4a, .ogg, .flac, .wav…);
     · el audio descargado de YouTube una vez confirmado el candidato.

   NO se usa para Spotify, Amazon Music ni TIDAL: esas plataformas no entregan
   un archivo con etiquetas, dan flujo protegido. Bajar su audio para leerle
   las etiquetas sería eludir sus condiciones de acceso, así que no se hace.

   QUÉ FORMATOS SE LEEN

     MP3      ID3v2.2 / 2.3 / 2.4 (TIT2, TPE1, TPE2, TALB, TRCK, TDRC, TYER,
              TLEN, APIC) y, si no hay ID3v2, la etiqueta ID3v1 del final.
     M4A/MP4  átomos ©nam, ©ART, aART, ©alb, trkn, ©day, covr.
     FLAC     bloque VORBIS_COMMENT (title, artist, album, tracknumber, date)
              y, si viene, un bloque PICTURE con la portada.
     OGG      cabecera de comentarios de Vorbis (mismo formato que Vorbis
              comments: vendor + lista clave=valor).
     WAV      chunk LIST/INFO (INAM, IART, IPRD, ITRK, ICRD).

   Este módulo NUNCA lanza y NUNCA inventa: si no hay etiquetas, devuelve
   `campos` vacío. Si el archivo está cortado, devuelve lo que se pudo leer
   antes de encontrarse el final. */

window.MDS = window.MDS || {};
window.MDS.etiquetasAudio = (function () {
  "use strict";

  /* ---------- utilidades ---------- */

  function u8a(x) { return new Uint8Array(x); }

  function textoLatin1(v) {
    var s = "", i;
    for (i = 0; i < v.length; i++) s += String.fromCharCode(v[i]);
    return s;
  }

  /* Texto de un frame ID3 según su byte inicial de codificación. */
  function textoID3(v) {
    if (!v || !v.length) return "";
    var enc = v[0], cuerpo = v.subarray(1);
    if (enc === 0) return textoLatin1(cuerpo).replace(/\0+$/, "");
    if (enc === 3) {
      try { return new TextDecoder("utf-8").decode(cuerpo).replace(/\0+$/, ""); }
      catch (e) { return textoLatin1(cuerpo).replace(/\0+$/, ""); }
    }
    // enc 1 (UTF-16 con BOM) o 2 (UTF-16BE)
    try {
      var d = new TextDecoder(enc === 2 ? "utf-16be" : "utf-16").decode(cuerpo);
      return d.replace(/\0+$/, "");
    } catch (e) { return textoLatin1(cuerpo).replace(/\0+$/, ""); }
  }

  /* Enteros big-endian de cualquier longitud (para tamaños de caja). */
function be32(v, o) { return ((v[o] << 24) | (v[o + 1] << 16) |
                                (v[o + 2] << 8) | v[o + 3]) >>> 0; }

  /* Entero little-endian: RIFF (WAV) y los bloques Vorbis lo usan. Con be32
     los tamaños de los chunks WAV salían disparatados y no se leía nada. */
  function le32(v, o) { return (v[o] | (v[o + 1] << 8) |
                                (v[o + 2] << 16) | (v[o + 3] << 24)) >>> 0; }

  /* Tamaño "syncsafe" de ID3v2.4 (7 bits por byte). */
  function syncsafe(v, o) {
    return ((v[o] & 0x7f) << 21) | ((v[o + 1] & 0x7f) << 14) |
           ((v[o + 2] & 0x7f) << 7) | (v[o + 3] & 0x7f);
  }

  function str4(v, o) {
    return String.fromCharCode(v[o], v[o + 1], v[o + 2], v[o + 3]);
  }

  /* Comparación de firmas de longitud arbitraria, byte a byte: «ID3» y «TAG»
     tienen 3 letras y con str4 (4 caracteres) NUNCA coincidían — con lo que
     ningún MP3 se reconocía como MP3. */
  function firma(v, o, s) {
    for (var i = 0; i < s.length; i++) {
      if (v[o + i] !== s.charCodeAt(i)) return false;
    }
    return true;
  }

  /** Busca un terminador nulo. Devuelve el índice o -1. */
  function cero(v, desde, cod) {
    var i;
    if (cod === 1 || cod === 2) {           // UTF-16: dos bytes
      for (i = desde; i + 1 < v.length; i += 2)
        if (v[i] === 0 && v[i + 1] === 0) return i;
    } else {
      for (i = desde; i < v.length; i++) if (v[i] === 0) return i;
    }
    return -1;
  }

  /* ---------- ID3v2 (MP3) ---------- */

  var MAPA_ID3 = {
    "TIT2": "titulo", "TT2": "titulo",
    "TPE1": "artista", "TP1": "artista",
    "TPE2": "artista2",
    "TALB": "album", "TAL": "album",
    "TRCK": "pista", "TRK": "pista",
    "TDRC": "ano", "TYER": "ano", "TYE": "ano",
    "TLEN": "duracion_ms"
  };

  /* APIC (portada). El formato depende de la codificación. */
  function _apic(datos) {
    if (!datos || datos.length < 5) return null;
    var enc = datos[0], o = 1, mime = "", i;
    for (i = o; i < datos.length; i++) {
      if (datos[i] === 0) { mime = textoLatin1(datos.subarray(o, i)); o = i + 1; break; }
    }
    if (!mime) return null;
    o += 1;                                   // byte de tipo de imagen
    var fin = cero(datos, o, enc);
    if (fin < 0) return null;                 // descripción sin cerrar
    o = (enc === 1 || enc === 2) ? fin + 2 : fin + 1;
    if (o >= datos.length) return null;
    return { mime: mime, bytes: datos.subarray(o) };
  }

  function _id3v2(v) {
    if (v.length < 10) return null;
    if (!firma(v, 0, "ID3")) return null;
    var mayor = v[3], menor = v[4], flags = v[5];
    var tam = syncsafe(v, 6);
    if (tam <= 0 || 10 + tam > v.length) tam = Math.min(tam, v.length - 10);
    var o = 10, fuera = null;
    var id3v22 = (mayor === 2);

    while (o + (id3v22 ? 6 : 10) <= 10 + tam) {
      var id, tamFrame;
      if (id3v22) {
        /* ID3v2.2: id de 3 letras y tamaño de 3 bytes. Con str4 se leía el
           primer byte del tamaño como cuarta letra y el filtro los echaba. */
        id = String.fromCharCode(v[o], v[o + 1], v[o + 2]);
        tamFrame = (v[o + 3] << 16) | (v[o + 4] << 8) | v[o + 5];
        o += 6;
      } else {
        id = str4(v, o);
        tamFrame = (mayor === 4) ? syncsafe(v, o + 4) : be32(v, o + 4);
        o += 10;
      }
      if (!/^[A-Z0-9]{3}$/.test(id) && !/^[A-Z0-9]{4}$/.test(id)) break;
      if (tamFrame <= 0 || o + tamFrame > v.length) break;
      var datos = v.subarray(o, o + tamFrame);
      o += tamFrame;

      if (id === "APIC" || id === "PIC") {
        /* PIC (v2.2) ya devuelve la portada lista; pasarla por _apic otra vez
           la destrozaba (esperaba bytes crudos, no el objeto). */
        var pic = (id === "PIC") ? _pic22(datos) : _apic(datos);
        if (pic) fuera = fuera || {}, fuera.caratula = pic;
        continue;
      }
      var clave = MAPA_ID3[id];
      if (clave) {
        /* `fuera` nace a null: el PRIMER frame de texto debe crear el
           objeto, no escribir sobre null (con eso el try/catch de `leer`
           se tragaba todo y devolvía null sin explicación). */
        fuera = fuera || {};
        var txt = textoID3(datos);
        /* Un frame VACÍO no pisa el campo si ya trae dato: gana el primero
           que venga con texto. Defecto encontrado con un MP3 real (Sound
           Forge): traía TDRC con «2018-29-11» y unos frames más allá un
           TYER vacío; escrito sin más, el año se perdía en silencio. Si
           ninguno trae nada, se guarda el vacío para saber que el frame
           existía (un archivo con etiquetas vacías no es uno sin ellas). */
        if (txt || !(clave in fuera)) fuera[clave] = txt;
      }
    }
    void menor; void flags;
    return fuera || {};
  }

  /* ID3v2.2 guarda la imagen como PIC, con un formato de 3 letras en vez
     de un MIME con cadena: se traduce a APIC para leerlo todo igual. */
  function _pic22(datos) {
    if (!datos || datos.length < 5) return null;
    var enc = datos[0], fmt = textoLatin1(datos.subarray(1, 4));
    var mimes = { "JPG": "image/jpeg", "PNG": "image/png", "GIF": "image/gif" };
    var mime = mimes[fmt] || "image/jpeg";
    var o = 4 + 1;                              // formato + tipo de imagen
    var fin = cero(datos, o, enc);
    if (fin < 0) return null;
    o = (enc === 1 || enc === 2) ? fin + 2 : fin + 1;
    return { mime: mime, bytes: datos.subarray(o) };
  }

  /* ID3v1: los últimos 128 bytes, si empiezan por "TAG". */
  function _id3v1(v) {
    if (v.length < 128) return null;
    var o = v.length - 128;
    if (!firma(v, o, "TAG")) return null;
    var fijo = function (d, l) {
      var s = textoLatin1(v.subarray(d, d + l));
      return s.replace(/\0.*$/, "").trim();
    };
    var anio = fijo(o + 93, 4);
    return {
      titulo: fijo(o + 3, 30), artista: fijo(o + 33, 30),
      album: fijo(o + 63, 30), ano: anio, pista: ""
    };
  }

  /* ---------- MP4 / M4A ---------- */

  var MAPA_MP4 = {
    "\u00a9nam": "titulo", "\u00a9ART": "artista",
    "aART": "artista2", "\u00a9alb": "album", "\u00a9day": "ano",
    "trkn": "pista"
  };

  /* Recorre las cajas hijas de `padre` llamando a `ver(nombre, inicio, largo)`. */
  function _cajas(v, inicio, fin, ver) {
    var o = inicio;
    while (o + 8 <= fin) {
      var tam = be32(v, o);
      var nombre = str4(v, o + 4);
      var inicioDatos = o + 8;
      if (tam === 1 && o + 16 <= fin) {          // tamaño en 64 bits
        tam = be32(v, o + 8) * 4294967296 + be32(v, o + 12);
        inicioDatos = o + 16;
      } else if (tam === 0) {
        tam = fin - o;                          // llega hasta el final
      }
      if (tam < 8 || o + tam > fin) return;
      ver(nombre, inicioDatos, o + tam);
      o += tam;
    }
  }

  function _mp4(v) {
    var fuera = null;
    if (str4(v, 4) !== "ftyp") return null;

    function dentroMoov(inicio, fin) {
      _cajas(v, inicio, fin, function (nom, ini, finH) {
        if (nom !== "udta") return;
        _cajas(v, ini, finH, function (nom2, ini2, finM) {
          if (nom2 !== "meta") return;
          /* `meta` trae 4 bytes de versión/flags antes de sus hijos. */
          _cajas(v, ini2 + 4, finM, function (nom3, ini3, finI) {
            if (nom3 !== "ilst") return;
            _cajas(v, ini3, finI, function (clave, ini4, finA) {
              var campo = MAPA_MP4[clave];
              _cajas(v, ini4, finA, function (nom5, ini5, finD) {
                if (nom5 !== "data") return;
                /* data: 4 bytes de tipo + 4 de locale, y luego el valor. */
                if (ini5 + 8 > finD) return;
                var tipo = be32(v, ini5);
                var valor = v.subarray(ini5 + 8, finD);
                fuera = fuera || {};
                if (clave === "covr") {
                  /* covr: el tipo declarado dice el formato (13 = jpeg,
                     14 = png). Antes sólo entraba cuando el tipo NO era 13,
                     con lo que la portada JPEG —la normal— no se leía. */
                  fuera.caratula = {
                    mime: (tipo === 14 ? "image/png" : "image/jpeg"),
                    bytes: valor
                  };
                  return;
                }
                if (!campo) return;
                if (clave === "trkn") {
                  fuera.pista = String((valor[2] << 8) | valor[3]);
                  return;
                }
                fuera[campo] = textoID3(new Uint8Array([0].concat(
                  Array.prototype.slice.call(valor))));
              });
            });
          });
        });
      });
    }

    _cajas(v, 0, v.length, function (nom, ini, finH) {
      if (nom === "moov") dentroMoov(ini, finH);
    });
    return fuera;
  }

  /* ---------- FLAC ---------- */

  var MAPA_VORBIS = {
    "title": "titulo", "artist": "artista",
    "albumartist": "artista2", "album": "album",
    "tracknumber": "pista", "date": "ano", "year": "ano"
  };

  /* Bloque PICTURE de FLAC: tipo (4 BE), longitud de MIME + MIME, longitud
     de descripción + descripción, ancho/alto/profundidad/colores (4 BE cada
     uno) y longitud de datos + datos. */
  function _flacPicture(v) {
    try {
      var o = 4;                                  // tipo de imagen
      function lee32() { var n = be32(v, o); o += 4; return n; }
      var lm = lee32();
      if (lm > v.length - o) return null;
      var mime = textoLatin1(v.subarray(o, o + lm)); o += lm;
      var ld = lee32();
      if (ld > v.length - o) return null;
      o += ld;                                    // descripción
      o += 16;                                    // ancho, alto, prof., colores
      var ldat = lee32();
      if (ldat > v.length - o) return null;
      return { mime: mime, bytes: v.subarray(o, o + ldat) };
    } catch (e) { return null; }
  }

  function _flac(v) {
    var fuera = null;
    if (str4(v, 0) !== "fLaC") return null;
    var o = 4;
    while (o + 4 <= v.length) {
      var cab = be32(v, o), tipo = (cab >> 24) & 0x7f;
      var tam = cab & 0xffffff;
      o += 4;
      if (tipo === 127) break;                        // bloque inválido
      var bloque = v.subarray(o, o + tam);
      o += tam;
      if (tipo === 6) {                               // PICTURE
        /* El bloque PICTURE de FLAC NO tiene el formato de APIC: aquí todos
           los campos van con longitud explícita de 32 bits, no con cadenas
           acabadas en nulo. Intentar leerlo como APIC devolvía basura o
           nada, así que tiene su propio lector. */
        var _p = _flacPicture(bloque);
        if (_p) { fuera = fuera || {}; fuera.caratula = _p; }
      } else if (tipo === 4) {                        // VORBIS_COMMENT
        var r = _vorbisComment(bloque);
        if (r) {
          fuera = fuera || {};
          if (r.campos) Object.keys(r.campos).forEach(function (k) {
            if (MAPA_VORBIS[k] && !fuera[MAPA_VORBIS[k]]) {
              fuera[MAPA_VORBIS[k]] = r.campos[k];
            }
          });
        }
      }
      if ((cab >> 31) & 1) break;                     // último bloque
    }
    return fuera;
  }

  /* Estructura común de Vorbis comments (FLAC y OGG): poco-endian de 32 bits. */
  function _vorbisComment(v) {
    try {
      var o = 0;
      function lee32() {
        var n = (v[o] | (v[o + 1] << 8) | (v[o + 2] << 16) | (v[o + 3] << 24)) >>> 0;
        o += 4;
        return n;
      }
      function leeTexto(n) {
        var t = new TextDecoder("utf-8").decode(v.subarray(o, o + n));
        o += n;
        return t;
      }
      var lenVendor = lee32();
      if (lenVendor > v.length) return null;
      o += lenVendor;
      var n = lee32();
      if (n > 4096) return null;
      var campos = {};
      for (var i = 0; i < n; i++) {
        var l = lee32();
        if (l > v.length) break;
        var linea = leeTexto(l);
        var ig = linea.indexOf("=");
        if (ig <= 0) continue;
        campos[linea.slice(0, ig).toLowerCase()] = linea.slice(ig + 1);
      }
      return { campos: campos };
    } catch (e) { return null; }
  }

  /* ---------- OGG (Vorbis/Opus/Theora) ---------- */

  function _ogg(v) {
    var fuera = null;
    var o = 0;
    while (o + 27 <= v.length) {
      if (str4(v, o) !== "OggS") return fuera;
      var nSeg = v[o + 26];
      var tablaSeg = o + 27;
      var cuerpo = tablaSeg + nSeg;
      if (cuerpo > v.length) return fuera;
      /* El primer paquete de comentarios empieza por 0x03 y, si viene
         empaquetado junto al de identificación (0x01), puede ir después. */
      var inicio = -1;
      var pos = cuerpo, seg = 0;
      for (seg = 0; seg < nSeg; seg++) {
        var l = v[tablaSeg + seg];
        if (pos < v.length && v[pos] === 3 && l > 0) { inicio = pos; break; }
        pos += l;
      }
      if (inicio >= 0) {
        /* La cabecera de comentarios de OGG es 0x03 + «vorbis» + el bloque
           de comentarios común. Sin saltar el magic, el primer «vendor_len»
           se leía mal y todo salía vacío. */
        var magico = (inicio + 7 <= v.length) &&
          v[inicio + 1] === 0x76 && v[inicio + 2] === 0x6f &&
          v[inicio + 3] === 0x72 && v[inicio + 4] === 0x62 &&
          v[inicio + 5] === 0x69 && v[inicio + 6] === 0x73;
        var r = magico
          ? _vorbisComment(v.subarray(inicio + 7,
                                      Math.min(v.length, inicio + 200000)))
          : _vorbisComment(v.subarray(inicio + 1,
                                      Math.min(v.length, inicio + 200000)));
        if (r && r.campos) {
          fuera = fuera || {};
          Object.keys(r.campos).forEach(function (k) {
            if (MAPA_VORBIS[k] && !fuera[MAPA_VORBIS[k]]) {
              fuera[MAPA_VORBIS[k]] = r.campos[k];
            }
          });
          return fuera;
        }
      }
      o = cuerpo;
      /* Saltar al final del paquete: recorrer los segmentos. */
      var total = 0;
      for (seg = 0; seg < nSeg; seg++) total += v[tablaSeg + seg];
      if (total <= 0) return fuera;
      o = cuerpo + total;
    }
    return fuera;
  }

  /* ---------- WAV / RIFF ---------- */

  var MAPA_RIFF = {
    "INAM": "titulo", "IART": "artista", "IPRD": "album",
    "ITRK": "pista", "ICRD": "ano", "YEAR": "ano"
  };

  function _wav(v) {
    var fuera = null;
    if (str4(v, 0) !== "RIFF" || str4(v, 8) !== "WAVE") return null;
    var o = 12;
    while (o + 8 <= v.length) {
      var id = str4(v, o);
      /* RIFF es little-endian (a diferencia de MP4 e ID3, que son BE). */
      var tam = le32(v, o + 4);
      var inicio = o + 8;
      if (inicio + tam > v.length) return fuera;
      if (id === "LIST" && str4(v, inicio) === "INFO") {
        var p = inicio + 4;
        while (p + 8 <= inicio + tam) {
          var sid = str4(v, p);
          var st = le32(v, p + 4);          // little-endian, como todo RIFF
          if (p + 8 + st > inicio + tam) break;
          var campo = MAPA_RIFF[sid];
          if (campo) {
            fuera = fuera || {};
            fuera[campo] = textoLatin1(v.subarray(p + 8, p + 8 + st))
              .replace(/\0+$/, "");
          }
          p += 8 + st + (st % 2);          // los chunks se alinean a par
        }
      }
      o = inicio + tam + (tam % 2);
    }
    return fuera;
  }

  /* ---------- detección de formato y lectura ---------- */

  function _formato(v) {
    if (firma(v, 0, "ID3")) return "mp3";
    if (firma(v, 4, "ftyp")) return "m4a";
    if (firma(v, 0, "fLaC")) return "flac";
    if (firma(v, 0, "OggS")) return "ogg";
    if (firma(v, 0, "RIFF") && firma(v, 8, "WAVE")) return "wav";
    /* MP3 sin ID3 al principio: un frame suelto empieza por 0xFF 0xFB/0xF3/0xFA.
       No se asegura; se deja que el decodificador confirme. */
    if (v[0] === 0xff && (v[1] & 0xe0) === 0xe0) return "mp3";
    return "";
  }

  /* Normaliza el resultado: mismos nombres de campo siempre, sin inventar. */
  function _normalizar(f, etiquetas) {
    var c = etiquetas || {};
    var fuera = {
      formato: f,
      titulo: (c.titulo || "").trim(),
      artista: (c.artista || "").trim(),
      artista2: (c.artista2 || "").trim(),
      album: (c.album || "").trim(),
      pista: (c.pista || "").trim(),
      ano: (c.ano || "").trim().slice(0, 4),
      duracion_ms: (c.duracion_ms || "").trim(),
      caratula: c.caratula || null,
      // Qué campos ha dado de verdad el archivo: para saber si se ha
      // completado algo o si las etiquetas estaban vacías.
      disponibles: []
    };
    ["titulo", "artista", "artista2", "album", "pista", "ano"].forEach(function (k) {
      if (fuera[k]) fuera.disponibles.push(k);
    });
    if (fuera.caratula) fuera.disponibles.push("caratula");
    return fuera;
  }

  /** Lee las etiquetas de un ArrayBuffer/Uint8Array. Nunca lanza. */
  function leer(datos) {
    try {
      if (!datos) return null;
      var v = datos instanceof Uint8Array ? datos
        : new Uint8Array(datos.buffer || datos,
                         datos.byteOffset || 0, datos.byteLength || datos.length);
      if (v.length < 12) return null;
      var f = _formato(v);
      if (!f) return null;
      var et = null;
      if (f === "mp3") {
        et = _id3v2(v);
        if (!et || !Object.keys(et).length) et = _id3v1(v);
      } else if (f === "m4a") et = _mp4(v);
      else if (f === "flac") et = _flac(v);
      else if (f === "ogg") et = _ogg(v);
      else if (f === "wav") et = _wav(v);
      /* Formato reconocido SIN etiquetas legibles: se devuelve el resultado
         vacío con `sinEtiquetas`, no null. `null` queda reservado para «no
         he podido leer nada de esto» (formato desconocido, basura, vacío);
         distinguir las dos cosas es lo que permite dar un mensaje honesto. */
      var sinEtiquetas = !et || !Object.keys(et).length;
      var r = _normalizar(f, et || {});
      r.sinEtiquetas = sinEtiquetas;
      return r;
    } catch (e) {
      /* Un archivo raro no puede tumbar la importación: las etiquetas son un
         extra, no la razón de ser del importador. */
      return null;
    }
  }

  return { leer: leer, formatos: ["mp3", "m4a", "flac", "ogg", "wav"] };
})();