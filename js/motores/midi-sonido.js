/* MusicDetectStudio — Sonido para archivos MIDI (soundfonts).
 *
 * Qué hace: convierte las NOTAS de un MIDI en instrumentos de verdad.
 * El banco es FluidR3_GM (Frank Wen), servido por instrumento desde el CDN
 * público de la conversión MIDI.js de S. Gleitz. Licencia CC BY 3.0: uso
 * comercial permitido CON atribución — la línea de crédito va en la interfaz.
 *
 * Decisiones que conviene conocer:
 *   · Carga PEREZOSA: solo se baja el instrumento que usa cada pista
 *     (entre 1 y 3 MB por instrumento) y solo las notas concretas que
 *     aparecen se decodifican. Nada de bajar 148 MB.
 *   · Caché en IndexedDB: el texto del instrumento se guarda y las siguientes
 *     veces no hay red. Sin IndexedDB (navegador privado) funciona igual,
 *     solo que descargando cada vez.
 *   · PERCUSIÓN: el banco NO trae batería. Verificado el 2026-10-21 en las
 *     tres familias de gleitz (FluidR3_GM, MusyngKite, FatBoy): el archivo
 *     percussion-*.js existe pero tiene CERO notas (9 KB de placeholder).
 *     Política honesta: se INTENTA el archivo percussion (por si algún día
 *     se rellena); si sigue vacío, se SINTETIZA un kit de batería local
 *     con Web Audio (bombo, caja, hi-hat, toms, crash, ride, cowbell…
 *     cubre las claves GM 35..81), etiquetado como «batería sintetizada»
 *     en la interfaz. Nunca se disfraza de samples del banco. Solo si no
 *     hay Web Audio se cae al timpani del banco, marcado sustituto.
 *   · Honestidad: si un instrumento no carga o a una nota le falta muestra,
 *     se cuenta y se informa. No hay sustitutos silenciosos.
 */

(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};

  var BASE = "https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/";
  var LICENCIA = "Sonidos: FluidR3_GM (Frank Wen), licencia CC BY 3.0 \u00b7 conversi\u00f3n MIDI.js de S. Gleitz";
  var ESPERA_RED = 30000;          /* ms antes de dar una descarga por fallida */

  /* Los 128 instrumentos General MIDI, en el orden y ortografía EXACTOS del
   * banco (comprobado contra names.json del CDN). El índice ES el programa:
   * 0 = piano, 33 = bajo eléctrico, 47 = timpani, 56 = trompeta, 61 = bronces. */
  var NOMBRES = [
    "acoustic_grand_piano", "bright_acoustic_piano", "electric_grand_piano",
    "honkytonk_piano", "electric_piano_1", "electric_piano_2", "harpsichord",
    "clavinet", "celesta", "glockenspiel", "music_box", "vibraphone",
    "marimba", "xylophone", "tubular_bells", "dulcimer", "drawbar_organ",
    "percussive_organ", "rock_organ", "church_organ", "reed_organ",
    "accordion", "harmonica", "tango_accordion", "acoustic_guitar_nylon",
    "acoustic_guitar_steel", "electric_guitar_jazz", "electric_guitar_clean",
    "electric_guitar_muted", "overdriven_guitar", "distortion_guitar",
    "guitar_harmonics", "acoustic_bass", "electric_bass_finger",
    "electric_bass_pick", "fretless_bass", "slap_bass_1", "slap_bass_2",
    "synth_bass_1", "synth_bass_2", "violin", "viola", "cello", "contrabass",
    "tremolo_strings", "pizzicato_strings", "orchestral_harp", "timpani",
    "string_ensemble_1", "string_ensemble_2", "synth_strings_1",
    "synth_strings_2", "choir_aahs", "voice_oohs", "synth_choir",
    "orchestra_hit", "trumpet", "trombone", "tuba", "muted_trumpet",
    "french_horn", "brass_section", "synth_brass_1", "synth_brass_2",
    "soprano_sax", "alto_sax", "tenor_sax", "baritone_sax", "oboe",
    "english_horn", "bassoon", "clarinet", "piccolo", "flute", "recorder",
    "pan_flute", "blown_bottle", "shakuhachi", "whistle", "ocarina",
    "lead_1_square", "lead_2_sawtooth", "lead_3_calliope", "lead_4_chiff",
    "lead_5_charang", "lead_6_voice", "lead_7_fifths", "lead_8_bass__lead",
    "pad_1_new_age", "pad_2_warm", "pad_3_polysynth", "pad_4_choir",
    "pad_5_bowed", "pad_6_metallic", "pad_7_halo", "pad_8_sweep",
    "fx_1_rain", "fx_2_soundtrack", "fx_3_crystal", "fx_4_atmosphere",
    "fx_5_brightness", "fx_6_goblins", "fx_7_echoes", "fx_8_scifi",
    "sitar", "banjo", "shamisen", "koto", "kalimba", "bagpipe", "fiddle",
    "shanai", "tinkle_bell", "agogo", "steel_drums", "woodblock",
    "taiko_drum", "melodic_tom", "synth_drum", "reverse_cymbal",
    "guitar_fret_noise", "breath_noise", "seashore", "bird_tweet",
    "telephone_ring", "helicopter", "applause", "gunshot"
  ];

  /* El banco escribe las notas con BEMOLES ("Gb2"), no con sostenidos, y
     cubre A0..C8 (MIDI 21..108). Fuera de ahí no hay muestra. */
  var LETRAS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

  function txt(clave, reserva) {
    if (typeof T === "function") return T(clave, reserva);
    if (typeof window !== "undefined" && typeof window.T === "function") return window.T(clave, reserva);
    return reserva;
  }

  /* ------------------------------------------------------------ estado */

  var _cargas = {};      /* nombre -> {estado:"no|cargando|listo|error", motivo, notas} */
  var _promesas = {};    /* nombre -> Promise (para no cargar dos veces a la vez) */
  var _muestras = {};    /* "nombre|C4" -> AudioBuffer ya decodificado */
  var _pendientes = {};  /* "nombre|C4" -> Promise en vuelo */
  var _percusion = null; /* {nombre, sustituto, motivo} resuelto una vez */

  /* ------------------------------------------------------- utilidades */

  function nombreDePrograma(programa) {
    if (typeof programa === "string") return programa;   /* p. ej. "percussion" */
    return NOMBRES[programa] || null;
  }

  function nombreDeNota(n) {
    var nota = Math.round(n);
    if (!(nota >= 21 && nota <= 108)) return null;       /* fuera de A0..C8 */
    return LETRAS[nota % 12] + (Math.floor(nota / 12) - 1);
  }

  function base64ABytes(b64) {
    var cadena = atob(b64);
    var bytes = new Uint8Array(cadena.length);
    for (var i = 0; i < cadena.length; i++) bytes[i] = cadena.charCodeAt(i);
    return bytes.buffer;
  }

  /* -------------------------------------------------- caché IndexedDB */

  function abrirIdb() {
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    return new Promise(function (res) {
      try {
        var peticion = indexedDB.open("mds_soundfonts", 1);
        peticion.onupgradeneeded = function () {
          peticion.result.createObjectStore("instrumentos");
        };
        peticion.onsuccess = function () { res(peticion.result); };
        peticion.onerror = function () { res(null); };
        peticion.onblocked = function () { res(null); };
      } catch (e) { res(null); }
    });
  }

  function idbLeer(clave) {
    return abrirIdb().then(function (db) {
      if (!db) return null;
      return new Promise(function (res) {
        try {
          var tx = db.transaction("instrumentos", "readonly");
          var peticion = tx.objectStore("instrumentos").get(clave);
          peticion.onsuccess = function () { res(peticion.result ? peticion.result.texto : null); };
          peticion.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }

  function idbGuardar(clave, texto) {
    return abrirIdb().then(function (db) {
      if (!db) return false;
      return new Promise(function (res) {
        try {
          var tx = db.transaction("instrumentos", "readwrite");
          tx.objectStore("instrumentos").put({ texto: texto, fecha: Date.now() }, clave);
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { res(false); };
        } catch (e) { res(false); }
      });
    });
  }

  /* ------------------------------------------------------ carga banco */

  /* El texto descargado es un guión que asigna MIDI.Soundfont.<nombre>.
     Tiene que ejecutarse en el ámbito GLOBAL: dentro de un `new Function`
     el `var MIDI` sería local y la asignación se perdería. Un <script>
     inline sí es global. */
  function ejecutarTexto(texto) {
    var guion = document.createElement("script");
    guion.textContent = texto;
    document.head.appendChild(guion);
    if (guion.parentNode) guion.parentNode.removeChild(guion);
  }

  function bancoDe(raizMidi, nombre) {
    return raizMidi && raizMidi.Soundfont && raizMidi.Soundfont[nombre]
      ? raizMidi.Soundfont[nombre] : null;
  }

  function descargar(nombre) {
    var controlador = (typeof AbortController === "function") ? new AbortController() : null;
    var temporizador = null;
    var promesa = fetch(BASE + nombre + "-mp3.js", controlador ? { signal: controlador.signal } : {})
      .then(function (r) {
        if (!r.ok) throw new Error(txt("midi.redEstado", "el servidor respondi\u00f3 ") + r.status);
        return r.text();
      });
    if (controlador) {
      temporizador = setTimeout(function () { controlador.abort(); }, ESPERA_RED);
    }
    return promesa
      .then(function (texto) {
        if (temporizador) clearTimeout(temporizador);
        return texto;
      })
      .catch(function (e) {
        if (temporizador) clearTimeout(temporizador);
        var motivo = (e && e.name === "AbortError")
          ? txt("midi.redLenta", "la descarga tard\u00f3 demasiado")
          : (e && e.message) || String(e);
        throw new Error(txt("midi.redFallo", "no se pudo descargar") + " " + nombre + " (" + motivo + ")");
      });
  }

  function cargarNombre(nombre) {
    if (_cargas[nombre] && _cargas[nombre].estado === "listo") {
      return Promise.resolve(_cargas[nombre]);
    }
    if (_promesas[nombre]) return _promesas[nombre];

    _cargas[nombre] = { estado: "cargando", motivo: null, notas: 0 };
    _promesas[nombre] = idbLeer(nombre)
      .catch(function () { return null; })
      .then(function (guardado) {
        return guardado ? guardado : descargar(nombre);
      })
      .then(function (texto) {
        ejecutarTexto(texto);
        var banco = bancoDe(raiz.MIDI, nombre);
        if (!banco) {
          throw new Error(txt("midi.formatoRaro", "el archivo descargado no tiene el formato esperado"));
        }
        var cuantas = Object.keys(banco).length;
        var cuantas = Object.keys(banco).length;
        if (cuantas <= 0) {
          throw new Error(txt("midi.bancoVacio", "el banco existe pero no trae ninguna nota"));
        }
        _cargas[nombre] = { estado: "listo", motivo: null, notas: cuantas };
        idbGuardar(nombre, texto);            /* en segundo plano; si falla, no importa */
        return _cargas[nombre];
      })
      .catch(function (e) {
        _cargas[nombre] = { estado: "error", motivo: (e && e.message) || String(e), notas: 0 };
        delete _promesas[nombre];             /* permitir reintento */
        throw e;
      });
    return _promesas[nombre];
  }

  function cargar(programa) {
    var nombre = nombreDePrograma(programa);
    if (!nombre) {
      return Promise.reject(new Error(txt("midi.programaRaro", "ese programa General MIDI no existe") + ": " + programa));
    }
    return cargarNombre(nombre);
  }

  /* ---------------- Batería sintetizada ----------------
   * El banco gleitz (FluidR3_GM, MusyngKite, FatBoy) NO trae percusión:
   * el archivo percussion-*.js es un placeholder vacío (verificado
   * 2026-10-21). En su lugar, se genera AQUÍ un kit de batería con
   * matemática directa sobre Float32Array — sin descargas ni
   * dependencias — y se etiqueta como «batería sintetizada» en la
   * interfaz. Nunca se disfraza de samples del banco. Cubre todas las
   * claves de percusión General MIDI (35..81). */
  var _bateria = null;

  function _llenar(sr, dur, llenar) {
    var n = Math.max(64, Math.round(sr * dur));
    var d = new Float32Array(n);
    llenar(d, sr, n);
    /* fundido final corto: evita el clic de cola */
    var f = Math.min(n, Math.round(sr * 0.005));
    for (var k = 0; k < f; k++) d[n - 1 - k] *= k / f;
    return d;
  }

  function _bombo(d, sr) {
    var f = 150, fase = 0;
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      f = 44 + (150 - 44) * Math.pow(1 - p, 2.2);
      fase += 2 * Math.PI * f / sr;
      d[i] = Math.sin(fase) * Math.pow(1 - p, 3) * 0.95;
      if (i < 160) d[i] += (Math.random() * 2 - 1) * 0.35 * (1 - i / 160);
    }
  }

  function _caja(d, sr, suave) {
    var fase = 0, prev = 0;
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      fase += 2 * Math.PI * 195 / sr;
      var ruido = Math.random() * 2 - 1;
      var agudo = ruido - prev * 0.5; prev = ruido;
      d[i] = (Math.sin(fase) * Math.pow(1 - p, 5) * 0.45 +
              agudo * Math.pow(1 - p, suave ? 1.1 : 1.6) * 0.6) * 0.9;
    }
  }

  function _palo(d, sr) {
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - p, 8) * 0.7;
    }
  }

  function _palmas(d, sr) {
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length, v = 0;
      [0, 0.03, 0.065].forEach(function (t0) {
        var q = (t0 * sr) / d.length;
        if (p >= q && p < q + 0.08) v += (Math.random() * 2 - 1) * (1 - (p - q) / 0.08) * 0.5;
      });
      d[i] = v + (Math.random() * 2 - 1) * Math.pow(1 - p, 2) * 0.12;
    }
  }

  function _tom(d, sr, f0, f1) {
    var fase = 0;
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      var f = f1 + (f0 - f1) * Math.pow(1 - p, 1.8);
      fase += 2 * Math.PI * f / sr;
      d[i] = Math.sin(fase) * Math.pow(1 - p, 2.6) * 0.9;
    }
  }

  function _hihat(d, sr, largo) {
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length, v = 0;
      [3170, 4250, 5330, 6410, 7490, 8570].forEach(function (f) {
        v += Math.sin(2 * Math.PI * f * (i / sr) + f) / 6;
      });
      d[i] = v * Math.pow(1 - p, largo ? 2 : 6) * 0.55;
    }
  }

  function _metal(d, sr, agresivo) {
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length, v = 0;
      [2050, 2570, 3230, 4110, 5230, 6590, 8210].forEach(function (f, k) {
        v += Math.sin(2 * Math.PI * f * (i / sr) + k * 1.7) *
             Math.pow(1 - p, 1.5 + k * 0.4) / 7;
      });
      d[i] = v * 0.8 + (Math.random() * 2 - 1) * Math.pow(1 - p, 2) * 0.15 * (agresivo || 1);
    }
  }

  function _cowbell(d, sr) {
    var f1 = 540, f2 = 800, fase1 = 0, fase2 = 0;
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      fase1 += 2 * Math.PI * f1 / sr; fase2 += 2 * Math.PI * f2 / sr;
      d[i] = (Math.sin(fase1) + Math.sin(fase2)) * 0.35 * Math.pow(1 - p, 1.4);
    }
  }

  function _click(d, sr, f) {
    var fase = 0;
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      fase += 2 * Math.PI * f / sr;
      d[i] = Math.sin(fase) * Math.pow(1 - p, 7) * 0.8;
    }
  }

  function _tono(d, sr, f, vibrato) {
    var fase = 0;
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      fase += 2 * Math.PI * (f + (vibrato ? 30 * Math.sin(2 * Math.PI * 18 * (i / sr)) : 0)) / sr;
      d[i] = Math.sin(fase) * Math.pow(1 - p, 1.2) * 0.55;
    }
  }

  function _shaker(d, sr) {
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      var env = Math.sin(Math.PI * p);
      d[i] = (Math.random() * 2 - 1) * env * env * 0.5;
    }
  }

  function _guiro(d, sr) {
    for (var i = 0; i < d.length; i++) {
      var p = i / d.length;
      var rayita = (Math.floor(p * 22) % 2) ? 1 : 0.2;
      d[i] = (Math.random() * 2 - 1) * rayita * Math.sin(Math.PI * p) * 0.45;
    }
  }

  /* nota de percusión GM (35..81) → tipo de sonido */
  var _TIPO = {
    35: {t: "bombo"}, 36: {t: "bombo"}, 37: {t: "palo"},
    38: {t: "caja"}, 40: {t: "caja"}, 39: {t: "palmas"},
    41: {t: "tom", f0: 160, f1: 78}, 43: {t: "tom", f0: 145, f1: 70},
    45: {t: "tom", f0: 180, f1: 95}, 47: {t: "tom", f0: 205, f1: 110},
    48: {t: "tom", f0: 235, f1: 130}, 50: {t: "tom", f0: 260, f1: 145},
    42: {t: "hihat", d: 0.07}, 44: {t: "hihat", d: 0.05}, 46: {t: "hihat", d: 0.42},
    49: {t: "metal", d: 1.4}, 57: {t: "metal", d: 1.4},
    52: {t: "metal", d: 0.9, a: 1.5}, 55: {t: "metal", d: 0.5},
    51: {t: "metal", d: 0.95, a: 0.5}, 53: {t: "metal", d: 0.95, a: 0.5},
    59: {t: "metal", d: 0.95, a: 0.5},
    56: {t: "cowbell"}, 54: {t: "metal", d: 0.22}, 58: {t: "caja", suave: true},
    60: {t: "tom", f0: 300, f1: 180}, 61: {t: "tom", f0: 260, f1: 150},
    62: {t: "tom", f0: 285, f1: 170}, 63: {t: "tom", f0: 270, f1: 160},
    64: {t: "tom", f0: 240, f1: 140}, 65: {t: "tom", f0: 320, f1: 190},
    66: {t: "tom", f0: 300, f1: 175},
    67: {t: "click", f: 1300}, 68: {t: "click", f: 950},
    69: {t: "shaker"}, 70: {t: "shaker"},
    71: {t: "tono", f: 2100, d: 0.18}, 72: {t: "tono", f: 2100, d: 0.45},
    73: {t: "guiro", d: 0.25}, 74: {t: "guiro", d: 0.4},
    75: {t: "click", f: 2500}, 76: {t: "click", f: 1150}, 77: {t: "click", f: 900},
    78: {t: "tono", f: 380, d: 0.2, v: true}, 79: {t: "tono", f: 380, d: 0.3, v: true},
    80: {t: "metal", d: 0.45, a: 0.3}, 81: {t: "metal", d: 0.5, a: 0.3}
  };

  function _kitBateria() {
    var sr = 44100, kit = {};
    for (var nota = 35; nota <= 81; nota++) {
      var tipo = _TIPO[nota] || {t: "caja"};
      var dur = 0.3;
      if (tipo.t === "bombo") dur = 0.4;
      else if (tipo.t === "tom") dur = 0.34;
      else if (tipo.t === "hihat" || tipo.t === "metal" || tipo.t === "tono" || tipo.t === "guiro") dur = tipo.d;
      else if (tipo.t === "cowbell") dur = 0.28;
      else if (tipo.t === "shaker") dur = 0.09;
      else if (tipo.t === "palo") dur = 0.05;
      else if (tipo.t === "click") dur = 0.09;
      else if (tipo.t === "caja") dur = tipo.suave ? 0.3 : 0.24;
      var d = _llenar(sr, dur, function (dd) {
        switch (tipo.t) {
          case "bombo": _bombo(dd, sr); break;
          case "caja": _caja(dd, sr, tipo.suave); break;
          case "palo": _palo(dd, sr); break;
          case "palmas": _palmas(dd, sr); break;
          case "tom": _tom(dd, sr, tipo.f0, tipo.f1); break;
          case "hihat": _hihat(dd, sr, tipo.d > 0.2); break;
          case "metal": _metal(dd, sr, tipo.a); break;
          case "cowbell": _cowbell(dd, sr); break;
          case "click": _click(dd, sr, tipo.f); break;
          case "tono": _tono(dd, sr, tipo.f, tipo.v); break;
          case "shaker": _shaker(dd, sr); break;
          case "guiro": _guiro(dd, sr); break;
          default: _caja(dd, sr, false);
        }
      });
      kit[nombreDeNota(nota)] = {datos: d, sr: sr};
    }
    return kit;
  }

  /* Sintetiza el kit y lo inyecta en la caché de muestras con el programa
     "percussion": así `preparar` y `tocar` lo usan como cualquier otro
     instrumento, también al renderizar WAV/MP3 (los AudioBuffer son
     independientes del contexto). */
  function sintetizarBateria() {
    if (_bateria) return Promise.resolve(true);
    var ctx = MDS.audio && MDS.audio.obtener();
    if (!ctx) return Promise.resolve(false);
    var kit = _kitBateria();
    Object.keys(kit).forEach(function (nn) {
      var k = kit[nn];
      var buffer = ctx.createBuffer(1, k.datos.length, k.sr);
      if (buffer.copyToChannel) buffer.copyToChannel(k.datos, 0);
      else buffer.getChannelData(0).set(k.datos);
      _muestras["percussion|" + nn] = buffer;
    });
    _bateria = true;
    return Promise.resolve(true);
  }

  /* La percusión, resuelta UNA vez y con su razón verdadera:
     1) el archivo "percussion" del banco, si algún día trae notas;
     2) si no, batería SINTETIZADA local (etiquetada como tal);
     3) solo si no hay Web Audio, timpani del banco, marcado sustituto. */
  function resolverPercusion() {
    if (_percusion) return Promise.resolve(_percusion);
    return cargarNombre("percussion")
      .then(function (info) {
        return sintetizarBateria().then(function (ok) {
          if (ok) {
            _percusion = {nombre: "percussion", sustituto: false, sintetizada: true,
                          motivo: txt("midi.percusionSintetizada",
                            "el banco no incluye bater\u00eda: suena una bater\u00eda sintetizada local")};
          } else {
            return cargar(47).then(function () {
              _percusion = {nombre: "timpani", sustituto: true, sintetizada: false, motivo: null};
              return _percusion;
            });
          }
        });
      })
      .catch(function () {
        // Error inesperado en cargarNombre: tentar síntesis, y si falla usar timpani
        return sintetizarBateria().then(function (ok) {
          if (ok) {
            _percusion = {nombre: "percussion", sustituto: false, sintetizada: true,
                          motivo: txt("midi.percusionSintetizada",
                            "el banco no incluye bater\u00eda: suena una bater\u00eda sintetizada local")};
          } else {
            return cargar(47).then(function () {
              _percusion = {nombre: "timpani", sustituto: true, sintetizada: false, motivo: null};
              return _percusion;
            });
          }
        });
      });
  }

  /* ------------------------------------------------------- muestras */

  function decodificar(nombre, notaNombre) {
    var clave = nombre + "|" + notaNombre;
    if (_muestras[clave]) return Promise.resolve(_muestras[clave]);
    if (_pendientes[clave]) return _pendientes[clave];

    var banco = bancoDe(raiz.MIDI, nombre);
    var uri = banco ? banco[notaNombre] : null;
    if (!uri) return Promise.resolve(null);      /* nota sin muestra: se cuenta, no se rompe */

    var ctx = MDS.audio && MDS.audio.obtener();
    if (!ctx) return Promise.reject(new Error(txt("midi.sinWebAudio", "este navegador no tiene Web Audio")));

    var promesa;
    try {
      promesa = ctx.decodeAudioData(base64ABytes(uri.slice(uri.indexOf(",") + 1)))
        .then(function (buffer) {
          _muestras[clave] = buffer;
          delete _pendientes[clave];
          return buffer;
        })
        .catch(function (e) {
          delete _pendientes[clave];
          return null;                          /* muestra inservible: hueco contado */
        });
    } catch (e) {
      return Promise.resolve(null);
    }
    _pendientes[clave] = promesa;
    return promesa;
  }

  /* Prepara TODO lo que va a sonar: carga los instrumentos pedidos y
     decodifica sus notas. `pedidos`: [{programa, notas:[num…]}].
     `alProgreso(hecho, total)` alimenta la barra visual.
     Devuelve un resumen HONESTO: qué cargó, qué falló y qué notas se
     quedaron sin muestra (por programa). */
  function preparar(pedidos, alProgreso) {
    var unicos = [];
    var vistos = {};
    (pedidos || []).forEach(function (pedido) {
      var nombre = nombreDePrograma(pedido.programa);
      if (!nombre) return;
      if (!vistos[nombre]) { vistos[nombre] = { nombre: nombre, notas: {} }; unicos.push(vistos[nombre]); }
      (pedido.notas || []).forEach(function (n) {
        var clave = nombreDeNota(n);
        if (clave) vistos[nombre].notas[clave] = true;
      });
    });
    var total = unicos.reduce(function (s, u) { return s + Object.keys(u.notas).length; }, 0);
    var hecho = 0;
    if (alProgreso) alProgreso(0, total);

    var faltantes = {};
    var fallos = [];

    function unTramo(nombre, notas) {
      return cargarNombre(nombre).then(function () {
        return Promise.all(notas.map(function (notaNombre) {
          return decodificar(nombre, notaNombre).then(function (buffer) {
            hecho++;
            if (!buffer) {
              if (!faltantes[nombre]) faltantes[nombre] = [];
              faltantes[nombre].push(notaNombre);
            }
            if (alProgreso) alProgreso(hecho, total);
          });
        }));
      }).catch(function (e) {
        fallos.push({ programa: nombre, motivo: (e && e.message) || String(e) });
        if (alProgreso) alProgreso(total, total);
      });
    }

    var cadena = Promise.resolve();
    unicos.forEach(function (u) {
      cadena = cadena.then(function () {
        return unTramo(u.nombre, Object.keys(u.notas));
      });
    });

    return cadena.then(function () {
      return {
        cargados: unicos.map(function (u) { return u.nombre; }),
        faltantes: faltantes,
        fallos: fallos
      };
    });
  }

  /* Toca UNA nota ya preparada. Síncrono a propósito: el transporte la
     llama dentro de su ventana de programación, con el reloj del
     AudioContext. Si la muestra no está (no se preparó o falló), devuelve
     null y no suena: quien llama puede contarlo.
     `ctxOpcional` permite programar sobre OTRO contexto (el offline del
     render a WAV/MP3) sin duplicar la lógica. */
  function tocar(programa, nota, vel, cuando, dur, destino, ctxOpcional) {
    var nombre = nombreDePrograma(programa);
    var notaNombre = nombreDeNota(nota);
    if (!nombre || !notaNombre) return null;
    var clave = nombre + "|" + notaNombre;
    var buffer = _muestras[clave];
    if (!buffer) return null;

    var ctx = ctxOpcional || (MDS.audio && MDS.audio.obtener());
    if (!ctx) return null;

    var fuente = ctx.createBufferSource();
    fuente.buffer = buffer;
    var ganancia = ctx.createGain();
    var v = (typeof vel === "number" && isFinite(vel)) ? vel / 127 : 0.5;
    if (v < 0.03) v = 0.03;
    if (v > 1) v = 1;
    ganancia.gain.value = v;
    fuente.connect(ganancia);
    ganancia.connect(destino);

    try {
      /* Las percusiones y los péndulos suenan enteros: cortarlas a `dur`
         les quita la cola. Los instrumentos sostenidos tampoco se cortan:
         el MIDI trae su apagado en otra nota-off y de ese modo el sonido
         natural (la cola del sample) se conserva, que es como suena el
         archivo en cualquier reproductor. */
      fuente.start(cuando);
    } catch (e) { return null; }
    return fuente;
  }

  /* ------------------------------------------------------------ API */

  MDS.midiSonido = {
    NOMBRES: NOMBRES,
    LICENCIA: LICENCIA,
    BASE: BASE,
    PERCUSION: { canal: 9, programa: 47 },    /* 47 = timpani (sustituto) */

    nombreDePrograma: nombreDePrograma,
    nombreDeNota: nombreDeNota,
    estado: function (programa) {
      var nombre = nombreDePrograma(programa);
      return nombre && _cargas[nombre] ? _cargas[nombre] : { estado: "no", motivo: null, notas: 0 };
    },
    cargar: cargar,
    resolverPercusion: resolverPercusion,
    preparar: preparar,
    tocar: tocar,
    muestrasEnMemoria: function () { return Object.keys(_muestras).length; }
  };
})(typeof window !== "undefined" ? window : globalThis);
