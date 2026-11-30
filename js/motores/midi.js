/* MusicDetectStudio — Motor MIDI para la pestaña multipista.
 *
 * Implementa un motor MIDI que:
 * 1. Detecta si el navegador soporta Web MIDI (navigator.requestMIDIAccess).
 * 2. Lee notas de un controlador MIDI (pitch, velocity).
 * 3. Genera audio con Web Audio API (BufferSourceNode + GainNode).
 * 4. Proporciona una API similar a MDS.multiplayMotor para reproducir clips.
 *
 * Compatibilidad:
 *   - Chrome/Edge/Firefox/Opera 108+: Web MIDI completo.
 *   - Safari: NO soporta Web MIDI (WebKit bug 107250).
 *     En Safari, el motor devuelve null/false en todas sus funciones
 *     y deja que la app use importación WAV/AIFF (Camino A).
 *
 * Uso: MDS.mid.soportaWebMIDI(), MDS.mid.leerNota(), MDS.mid.generarAudio()
 */

(function () {
  "use strict";

  /* Pulsos por negra en un segundo, para un tempo dado.
     A 120 BPM una negra dura medio segundo, así que un segundo son dos negras:
     480 pulsos por negra × 2 = 960 pulsos por segundo. */
  /* Traducir un texto.
   *
   * Este módulo no tiene `T_` a mano (ese lo usan los módulos de la interfaz,
   * que se cargan con la página). Preguntando antes, si está disponible se usa
   * —y el mensaje sale en el idioma activo—; si no, sale el texto de reserva, que
   * está en castellano. Antes se llamaba `T_` sin más: al fallar la lectura de un
   * archivo que no era MIDI, el `ReferenceError` se comía el error de verdad y el
   * usuario veía «T_ is not defined» en vez de «ese archivo no es un MIDI». */
  function txt(clave, reserva) {
    if (typeof T === "function") return T(clave, reserva);
    if (typeof window !== "undefined" && typeof window.T === "function") return window.T(clave, reserva);
    return reserva;
  }

  function pulsoPorNegraNegra(ppm, tempo) {
    return ppm * (tempo / 60);
  }

  /* La longitud de un chunk MIDI NO es un número de longitud variable: son
     SIEMPRE 4 bytes, de arriba abajo y con los de mássignificantos primero.
     Leerla como variable es el error clásico al abrir un .mid a mano, y
     descuadra todo lo que viene detrás. */
  function entero32(v, p) {
    var n = ((v[p.i] << 24) | (v[p.i + 1] << 16) | (v[p.i + 2] << 8) | v[p.i + 3]) >>> 0;
    p.i += 4;
    return n;
  }

  var MDS = window.MDS = window.MDS || {};

  var MidiDriver = {

    /* ------------------------------------------------------------------ */
    /* 1. Detección de navegador y compatibilidad Web MIDI               */
    /* ------------------------------------------------------------------ */

    /* Devuelve true si el navegador soporta Web MIDI. En Safari devuelve
     * false (no existe navigator.requestMIDIAccess). No lanza errores. */
    soportaWebMIDI: function () {
      if (typeof navigator === "undefined") return false;
      return typeof navigator.requestMIDIAccess === "function";
    },

    /* Devuelve true si estamos en Safari (no hay Web MIDI). */
    esSafari: function () {
      return typeof navigator !== "undefined" &&
        /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    },

    /* Devuelve {soporta: boolean, motivo: string} para mostrar en UI. */
    estadoWebMIDI: function () {
      if (!this.soportaWebMIDI()) {
        return {
          soporta: false,
          motivo: T("midi.sinWebMidi", "Safari no soporta Web MIDI (WebKit bug 107250). Usa importación WAV/AIFF.")
        };
      }
      return { soporta: true, motivo: null };
    },

    /* ------------------------------------------------------------------ */
    /* 2. Acceso a controladores MIDI                                     */
    /* ------------------------------------------------------------------ */

    /* Solicita acceso al sistema MIDI y devuelve el primer input disponible.
     * Promise que resuelve con {inputs: array, access: MIDIAccess} o null. */
    accesoMIDI: function () {
      if (!this.soportaWebMIDI()) return Promise.resolve(null);
      return navigator.requestMIDIAccess({ sysex: false }).then(
        function (access) {
          var inputs = [];
          if (access.inputs) {
            access.inputs.forEach(function (input) {
              inputs.push({ id: input.id, name: input.name, input: input });
            });
          }
          return inputs.length ? { inputs: inputs, access: access } : null;
        },
        function (err) {
          console.warn(T("midi.permisoDenegado", "[MIDI Driver] Permiso denegado o error:"), err.message);
          return null;
        }
      );
    },

    /* Lee una nota MIDI desde el primer controlador disponible.
     * Devuelve {pitch, velocity, time} o null si no hay controlador. */
    leerNota: function () {
      var self = this;
      return this.accesoMIDI().then(function (result) {
        if (!result) return null;
        var input = result.inputs[0].input;
        return new Promise(function (resolve) {
          var listener = function (event) {
            var data = event.data;
            // MIDI status bytes: 0x90 = note on, 0x80 = note off
            var status = data[0];
            var pitch = data[1];
            var velocity = data[2];
            if ((status & 0xF0) === 0x90) {
              input.onmidimessage = null; // solo una nota
              resolve({ pitch: pitch, velocity: velocity, time: Date.now() });
            }
          };
          input.onmidimessage = listener;
          setTimeout(function () { input.onmidimessage = null; resolve(null); }, 5000);
        });
      });
    },

    /* ------------------------------------------------------------------ */
    /* 3. Generación de audio (síntesis simple Web Audio)                */
    /* ------------------------------------------------------------------ */

    /* Genera un tono simple a partir de una nota MIDI (pitch en Hz calculada). */
    generarAudio: function (pitch, durationMs, velocity) {
      var ctx = window.AudioContext || window.webkitAudioContext;
      if (!ctx) return null;

      // Convertir número MIDI a frecuencia (A4=69=440Hz)
      var frecuencia = 440 * Math.pow(2, (pitch - 69) / 12);
      var vel = velocity || 127;
      var volumen = vel / 127;

      var source = ctx.createBufferSource();
      var length = Math.max(1, Math.round((durationMs / 1000) * ctx.sampleRate));
      var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      var data = buffer.getChannelData(0);

      for (var i = 0; i < length; i++) {
        data[i] = Math.sin(2 * Math.PI * frecuencia * (i / ctx.sampleRate)) * volumen;
      }

      source.buffer = buffer;
      source.connect(ctx.destination);
      return source;
    },

    /* Reproduce inmediatamente una nota MIDI (crea fuente y la lanza). */
    tocarNota: function (pitch, durationMs, velocity) {
      var source = this.generarAudio(pitch, durationMs, velocity);
      if (!source) return false;
      var ahora = (window.AudioContext || window.webkitAudioContext).currentTime;
      source.start(ahora);
      source.stop(ahora + (durationMs || 500) / 1000);
      return true;
    },

    /* ------------------------------------------------------------------ */
    /* 4. Envío de notas al dispositivo (opcional)                       */
    /* ------------------------------------------------------------------ */

    /* Envía una nota MIDI al primer output disponible. */
    enviarNota: function (pitch, velocity) {
      if (!this.soportaWebMIDI()) return false;
      var self = this;
      return this.accesoMIDI().then(function (result) {
        if (!result) return false;
        var outputs = result.access.outputs || [];
        var output = outputs[0] || outputs[0];
        if (!output) return false;
        var ahora = (window.AudioContext || window.webkitAudioContext).currentTime;
        // Mensaje MIDI: [status, pitch, velocity]
        output.send([0x90, pitch, velocity || 127], ahora);
        output.send([0x80, pitch, 0], ahora + (500 / 1000));
        return true;
      }).catch(function () { return false; });
    },

    /* Obtiene información del controlador activo. */
    /* ==================================================================
       ARCHIVOS MIDI (.mid) — LEER Y ESCRIBIR
       ==================================================================
       Esto NO es Web MIDI: es el formato de archivo. Se puede hacer en
       cualquier navegador, Safari incluido, porque solo es mathematics sobre
       bytes. Web MIDI (los dos apartados de arriba) es lo que Safari no
       soporta; esto no tiene ese problema.

       Un archivo MIDI NO contiene sonido: contiene INSTRUCCIONES (toca esta
       nota, en este instante, con esta intensidad). El sonido lo pone quien
       lo abre, con el instrumento que elija. Por eso exportar un MIDI y
       abrirlo en GarageBand conserva la música pero no el sonido, y por eso
       exportar a WAV/MP3 conserva el sonido pero no las notas.

       Las dos cosas sirven para distinto, y por eso existen las dos. */

    /* --- leer --- */
    _leerVarLen: function (v, p) {
      var r = 0, b;
      do {
        if (p.i >= v.length) return r;
        b = v[p.i++];
        r = (r << 7) | (b & 0x7F);
      } while (b & 0x80);
      return r;
    },

    _texto: function (v, p, n) {
      var s = "";
      for (var i = 0; i < n && p.i < v.length; i++) s += String.fromCharCode(v[p.i++]);
      return s;
    },

    /* Pulsos -> segundos, con el mapa de tempos.
       En SMPTE no hay tempos: el tiempo por pulso es fijo (1 / (fps·pulsos)). */
    _mapaDeTiempo: function (temposCrudos, pulsosPorNegra, esSmpte, segPorPulsoSmpte) {
      if (esSmpte) return function (tick) { return tick * segPorPulsoSmpte; };
      var lista = temposCrudos.slice().sort(function (a, b) { return a.tick - b.tick; });
      var tramos = [];                      /* {tick, seg, bpm}: tempo VIGENTE desde ese pulso */
      var seg = 0, tickPrev = 0, bpm = 120;
      for (var i = 0; i < lista.length; i++) {
        if (lista[i].tick > tickPrev) {
          seg += (lista[i].tick - tickPrev) * 60 / (pulsosPorNegra * bpm);
          tickPrev = lista[i].tick;
        }
        bpm = lista[i].bpm;                 /* dos cambios en el mismo pulso: gana el último */
        tramos.push({ tick: lista[i].tick, seg: seg, bpm: bpm });
      }
      return function (tick) {
        var segT = 0, bpmT = 120, tickT = 0;
        for (var j = 0; j < tramos.length; j++) {
          if (tramos[j].tick <= tick) { segT = tramos[j].seg; bpmT = tramos[j].bpm; tickT = tramos[j].tick; }
          else break;
        }
        return segT + (tick - tickT) * 60 / (pulsosPorNegra * bpmT);
      };
    },

    /* Un archivo .mid -> {tempo, tempos, pulsosPorNegra, pistas:[…]}
       Cada nota lleva `t` y `dur` en SEGUNDOS, calculados con el tempo que
       estuviera VIGENTE en ese pulso (no con el último visto, como antes).
       `tempos` es la lista [{t, bpm}] de los cambios; cada pista trae además
       `programa` (el instrumento General MIDI declarado con 0xC0, si lo hay)
       y `canal`.
       La lectura es de DOS pasadas por una razón real: en un formato 1 el
       tempo puede cambiar en CUALQUIER pista y después de las notas, así que
       convertir a segundos sobre la marcha salía desfasado. Y los cambios
       de programa (0xC0) y de presión (0xD0) llevan UN solo dato, no dos:
       leer dos descuadraba el resto de la pista y se perdían notas. */
    leerMid: function (arrayBuffer) {
      var v = new Uint8Array(arrayBuffer);
      var p = { i: 0 };
      if (v.length < 14 || this._texto(v, p, 4) !== "MThd") {
        throw new Error(txt("midi.noEsMid", "Ese archivo no es un MIDI válido."));
      }
      entero32(v, p);                               /* longitud de la cabecera (4 bytes fijos) */
      var formato = (v[p.i] << 8) | v[p.i + 1]; p.i += 2;
      var nPistas = (v[p.i] << 8) | v[p.i + 1]; p.i += 2;
      var division = (v[p.i] << 8) | v[p.i + 1]; p.i += 2;

      /* La división puede ser de tiempo métrico (pulsos por negra) o SMPTE
         (byte alto = fps en complemento, byte bajo = pulsos por fotograma).
         Tratar SMPTE como si fueran pulsos por negra disparaba el tempo. */
      var esSmpte = (division & 0x8000) !== 0;
      var pulsosPorNegra = 480;
      var segPorPulsoSmpte = 0;
      if (esSmpte) {
        var fps = 256 - ((division >> 8) & 0xFF);
        var porFotograma = division & 0xFF;
        if (fps > 0 && porFotograma > 0) {
          segPorPulsoSmpte = 1 / (fps * porFotograma);
        } else {
          esSmpte = false;                          /* división sin sentido: métrica por defecto */
        }
      }
      if (!esSmpte && division > 0 && division < 0x8000) pulsosPorNegra = division;

      var temposCrudos = [];                        /* {tick, bpm} de TODAS las pistas */
      var compas = null;                            /* primer 0x58: {numerador, denominador} */
      var compasesCrudos = [];                      /* {tick, numerador, denominador} */
      var crudas = [];
      for (var t = 0; t < nPistas && p.i < v.length; t++) {
        if (this._texto(v, p, 4) !== "MTrk") {
          /* Si no es una pista, se salta lo que quede: un archivo raro no debe
           * ser un error que_impida abrirlo entero. */
          break;
        }
        var largo = entero32(v, p);
        var fin = Math.min(p.i + largo, v.length);
        var cruda = { nombre: "", canal: -1, programa: null, eventos: [] };
        var absoluto = 0;
        var ultimoEstado = 0;
        var abiertas = {};

        while (p.i < fin) {
          var delta = this._leerVarLen(v, p);
          absoluto += delta;
          if (p.i >= fin) break;
          var b0 = v[p.i];

          if (b0 === 0xFF) {                   /* meta */
            p.i++;
            if (p.i >= fin) break;
            var tipo = v[p.i++];
            var len = this._leerVarLen(v, p);
            if (tipo === 0x51 && len === 3 && p.i + 3 <= v.length) {
              var micros = (v[p.i] << 16) | (v[p.i + 1] << 8) | v[p.i + 2];
              if (micros > 0) temposCrudos.push({ tick: absoluto, bpm: 60000000 / micros });
            } else if (tipo === 0x03) {       /* nombre de la pista */
              /* Se lee DESDE el puntero sin avanzarlo: el avance va al final,
               * común para todos los meta. (Antes el nombre y el puntero se
               * pisaban y desaparecía la primera nota de la pista.) */
              var nom = "";
              for (var qn = 0; qn < len && p.i + qn < v.length; qn++) {
                nom += String.fromCharCode(v[p.i + qn]);
              }
              cruda.nombre = nom;
            } else if (tipo === 0x58 && len >= 2 && p.i + 2 <= v.length) {
              /* Compás: numerador + denominador en potencia de dos (0x58: 04 02 = 4/4).
                 Se guarda el primero y todos los cambios (para las líneas del
                 piano roll y para MusicXML). */
              var num = v[p.i];
              var den = Math.pow(2, v[p.i + 1]);
              if (num > 0 && den > 0) {
                if (!compas) compas = { numerador: num, denominador: den };
                compasesCrudos.push({ tick: absoluto, numerador: num, denominador: den });
              }
            } else if (tipo === 0x2F) {       /* fin de pista */
              p.i += len;
              break;
            }
            p.i += len;
            continue;
          }
          if (b0 === 0xF0 || b0 === 0xF7) {   /* exclusivos de sistema: se saltan */
            p.i++;
            p.i += this._leerVarLen(v, p);
            continue;
          }
          if (b0 >= 0xF1 && b0 <= 0xFE) {
            /* Mensajes de sistema que NO deben estar en un archivo. Antes se
             * leían como notas y descuartizaban la pista; ahora se sueltan. */
            p.i++;
            continue;
          }

          var estado, d1, d2;
          if (b0 < 0x80) {                     /* dato continuando el estado anterior (running status) */
            estado = ultimoEstado;
            d1 = p.i < v.length ? v[p.i++] : 0;
            d2 = p.i < v.length ? v[p.i++] : 0;
          } else {
            estado = b0; p.i++;
            d1 = p.i < v.length ? v[p.i++] : 0;
            d2 = 0;
            var familia = estado & 0xF0;
            /* 0xC0 (programa) y 0xD0 (presión de canal) llevan UN dato. */
            if (familia !== 0xC0 && familia !== 0xD0) {
              d2 = p.i < v.length ? v[p.i++] : 0;
            }
          }
          ultimoEstado = estado;
          var alto = estado & 0xF0;
          if (alto === 0x90 && d2 > 0) {
            /* Se guarda el instante Y la intensidad del encendido. Antes solo
             * se guardaba el instante, y al cerrar la nota se usaba la
             * intensidad del apagado —que en MIDI es un valor de arranque, no la
             * velocidad real— así que todas las notas salían a 64 y se perdía
             * cómo se había tocado la música. */
            if (cruda.canal < 0) cruda.canal = estado & 0x0F;
            abiertas[d1] = { t: absoluto, vel: d2 };
          } else if (alto === 0x80 || (alto === 0x90 && d2 === 0)) {
            var ab = abiertas[d1];
            if (ab && absoluto > ab.t) {
              cruda.eventos.push({ nota: d1, vel: ab.vel, on: ab.t, off: absoluto });
            }
            delete abiertas[d1];
          } else if (alto === 0xC0) {
            if (cruda.programa === null) cruda.programa = d1;
          }
          /* El resto (0xA0, 0xB0, 0xD0, 0xE0) se consume y no se guarda:
             para reproducir bastan las notas, el programa y el tempo. */
        }
        p.i = fin;
        crudas.push(cruda);
      }

      /* Segunda pasada: pulsos -> segundos con el mapa de tempos. */
      var aSeg = this._mapaDeTiempo(temposCrudos, pulsosPorNegra, esSmpte, segPorPulsoSmpte);
      var tempos = temposCrudos
        .map(function (ev) { return { t: aSeg(ev.tick), bpm: ev.bpm }; })
        .sort(function (a, b) { return a.t - b.t; });

      var pistas = [];
      crudas.forEach(function (c) {
        var notas = c.eventos.map(function (e) {
          var t0 = aSeg(e.on);
          return { nota: e.nota, vel: e.vel, t: t0, dur: aSeg(e.off) - t0 };
        });
        notas.sort(function (a, b) { return a.t - b.t; });
        if (notas.length || c.nombre) {
          pistas.push({
            nombre: c.nombre,
            canal: c.canal < 0 ? 0 : c.canal,
            programa: c.programa,
            notas: notas
          });
        }
      });

      return {
        tempo: tempos.length ? tempos[0].bpm : 120,
        tempos: tempos,
        compas: compas,
        compases: compasesCrudos
          .map(function (c) { return { t: aSeg(c.tick), numerador: c.numerador, denominador: c.denominador }; })
          .sort(function (a, b) { return a.t - b.t; }),
        pulsosPorNegra: pulsosPorNegra,
        smpte: esSmpte ? { fps: fps, porFotograma: porFotograma } : null,
        pistas: pistas
      };
    },

    /* --- escribir ---
       {tempo, pistas:[{nombre, notas:[{nota, vel, t, dur}]}]} -> ArrayBuffer
       Se escribe en formato 0 (una pista con todo), que es el más simple y el
       que todos los programas aceptan, GarageBand incluido. */
    _escribirVarLen: function (n) {
      var b = [n & 0x7F];
      n >>= 7;
      while (n > 0) { b.unshift((n & 0x7F) | 0x80); n >>= 7; }
      return b;
    },

    /* Inverso del mapa de tempos: segundos -> pulsos. Necesario para volver
       a escribir un archivo con cambios de tempo: los ticks NO dependen del
       tempo, así que cada tramo se convierte con el bpm VIGENTE en él. */
    _mapaInverso: function (tempos, pulsosPorNegra) {
      var lista = (tempos && tempos.length ? tempos.slice() : [{ t: 0, bpm: 120 }])
        .sort(function (a, b) { return a.t - b.t; });
      var tramos = [];
      var tick = 0, tPrev = lista[0].t, bpm = lista[0].bpm;
      for (var i = 0; i < lista.length; i++) {
        if (lista[i].t > tPrev) {
          tick += (lista[i].t - tPrev) * bpm * pulsosPorNegra / 60;
          tPrev = lista[i].t;
        }
        bpm = lista[i].bpm;
        tramos.push({ t: lista[i].t, tick: tick, bpm: bpm });
      }
      return function (seg) {
        var tickT = 0, tT = lista[0].t, bpmT = lista[0].bpm;
        for (var j = 0; j < tramos.length; j++) {
          if (tramos[j].t <= seg) { tickT = tramos[j].tick; tT = tramos[j].t; bpmT = tramos[j].bpm; }
          else break;
        }
        return tickT + (seg - tT) * bpmT * pulsosPorNegra / 60;
      };
    },

    escribirMid: function (secuencia) {
      /* FORMATO 1 multipista: pista 0 = mapa de tempos y compases; una pista
         musical por cada pista, con SU canal y SU cambio de programa. Antes
         todo se fundía en una sola pista del canal 0: la percusión del canal
         10 perdía su canal al reimportar y los archivos con varios tempos
         salían con uno solo. Los nombres de pista usan VLQ (el `& 0x7F`
         anterior corrompía los nombres largos). */
      var sec = secuencia || {};
      var tempo = (sec.tempo > 0) ? sec.tempo : 120;
      var pulsosPorNegra = sec.pulsosPorNegra || 480;
      var self = this;
      var pistas = sec.pistas || [];
      var esSmpte = !!(sec.smpte && sec.smpte.fps > 0 && sec.smpte.porFotograma > 0);

      /* segundos -> pulsos */
      var aTick;
      if (esSmpte) {
        var pulsosPorSegundo = sec.smpte.fps * sec.smpte.porFotograma;
        aTick = function (seg) { return seg * pulsosPorSegundo; };
      } else {
        aTick = this._mapaInverso(sec.tempos, pulsosPorNegra);
      }

      function eventoNombre(nombre) {
        var nb = [];
        var nom = String(nombre).slice(0, 200);
        for (var q = 0; q < nom.length; q++) nb.push(nom.charCodeAt(q) & 0xFF);
        return [0x00, 0xFF, 0x03].concat(self._escribirVarLen(nb.length), nb);
      }

      function cuerpoDe(eventos, nombre) {
        var cuerpo = [];
        var anadir = function (arr) { for (var i = 0; i < arr.length; i++) cuerpo.push(arr[i]); };
        if (nombre) anadir(eventoNombre(nombre));
        var anterior = 0;
        eventos.forEach(function (e) {
          var dt = Math.max(0, Math.round(e.t) - anterior);
          anterior = Math.round(e.t);
          anadir(self._escribirVarLen(dt));
          anadir(e.d);
        });
        anadir([0x00, 0xFF, 0x2F, 0x00]);
        return cuerpo;
      }

      /* --- pista 0: el mapa de tempos y compases (solo en métrico) --- */
      var trozos = [];
      var mapaEventos = [];
      if (!esSmpte) {
        var tempos = (sec.tempos && sec.tempos.length) ? sec.tempos : [{ t: 0, bpm: tempo }];
        tempos.forEach(function (ev, i) {
          var bpm = (ev.bpm > 0) ? ev.bpm : 120;
          var micros = Math.round(60000000 / bpm);
          var t = (i === 0) ? 0 : aTick(ev.t);
          mapaEventos.push({ t: t, orden: 0, d: [0xFF, 0x51, 0x03,
            (micros >> 16) & 0xFF, (micros >> 8) & 0xFF, micros & 0xFF] });
        });
        (sec.compases || []).forEach(function (c) {
          if (!(c.numerador > 0)) return;
          var denExp = 0, den = c.denominador;
          while (den > 1 && den % 2 === 0) { den /= 2; denExp++; }
          mapaEventos.push({ t: aTick(c.t), orden: 1, d: [0xFF, 0x58, 0x04,
            c.numerador & 0xFF, denExp & 0xFF, 24, 8] });
        });
        mapaEventos.sort(function (a, b) { return a.t - b.t || a.orden - b.orden; });
      }
      trozos.push(cuerpoDe(mapaEventos, ""));

      /* --- pistas musicales --- */
      pistas.forEach(function (p) {
        if (!(p.notas && p.notas.length) && !p.nombre) return;
        var canal = (typeof p.canal === "number") ? (p.canal & 0x0F) : 0;
        var eventos = [];
        if (typeof p.programa === "number") {
          eventos.push({ t: 0, orden: 0, d: [0xC0 | canal, p.programa & 0x7F] });
        }
        (p.notas || []).forEach(function (nt) {
          if (!(nt.dur > 0)) return;
          var inicio = Math.max(0, aTick(nt.t));
          var fin = Math.max(inicio + 1, aTick(nt.t + nt.dur));
          var vel = Math.max(1, Math.min(127, Math.round(nt.vel || 64)));
          eventos.push({ t: inicio, orden: 2, d: [0x90 | canal, nt.nota & 0x7F, vel] });
          eventos.push({ t: fin, orden: 1, d: [0x80 | canal, nt.nota & 0x7F, 0x40] });
        });
        eventos.sort(function (a, b) { return a.t - b.t || a.orden - b.orden; });
        trozos.push(cuerpoDe(eventos, p.nombre || ""));
      });

      /* --- montar el archivo --- */
      var total = 14;
      trozos.forEach(function (c) { total += 8 + c.length; });
      var buf = new ArrayBuffer(total);
      var out = new Uint8Array(buf);
      var o = 0;
      var str = function (s) { for (var i = 0; i < s.length; i++) out[o++] = s.charCodeAt(i); };
      var u32 = function (n) {
        out[o++] = (n >> 24) & 0xFF; out[o++] = (n >> 16) & 0xFF;
        out[o++] = (n >> 8) & 0xFF; out[o++] = n & 0xFF;
      };
      var u16 = function (n) { out[o++] = (n >> 8) & 0xFF; out[o++] = n & 0xFF; };

      str("MThd"); u32(6);
      u16(1);                                   /* formato 1 */
      u16(trozos.length);                       /* mapa + pistas musicales */
      u16(pulsosPorNegra);
      trozos.forEach(function (cuerpo) {
        str("MTrk"); u32(cuerpo.length);
        for (var i = 0; i < cuerpo.length; i++) out[o++] = cuerpo[i] & 0xFF;
      });
      return buf;
    },

    descargarMid: function (secuencia, nombre) {
      try {
        var buf = this.escribirMid(secuencia);
        var blob = new Blob([buf], { type: "audio/midi" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = (nombre || "secuencia") + ".mid";
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
        return true;
      } catch (e) { return false; }
    },

    getControladorActivo: function () {
      if (!this.soportaWebMIDI()) return null;
      var self = this;
      return this.accesoMIDI().then(function (result) {
        if (!result) return null;
        var inp = result.inputs[0];
        return { id: inp.id, name: inp.name, tipo: "midi" };
      });
    },

    /* ------------------------------------------------------------------ */
    /* 5. Integración con multipista                                     */
    /* ------------------------------------------------------------------ */

    /* Nota: El motor multipista (multipista.js) sigue funcionando de
     * forma independiente. Este módulo MIDI es separado y se puede
     * llamar desde cualquier parte sin modificar el motor existente. */
  };

  MDS.mid = MidiDriver;
})();
