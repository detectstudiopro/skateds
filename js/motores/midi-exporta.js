/* MusicDetectStudio — Exportaciones MIDI (.mid, WAV, MP3, MusicXML).
 *
 * Un solo módulo para los cuatro formatos, con una regla de honestidad:
 *   · el .mid ORIGINAL se descarga byte a byte (nunca re-escrito);
 *   · el .mid EDITADO sale del escritor estándar (MDS.mid.escribirMid);
 *   · WAV y MP3 salen del render offline del transporte (lo que se oye);
 *   · el MP3 usa el codificador lamejs YA incluido en el proyecto
 *     (js/motores/lame.min.js), cargado bajo demanda: si no carga, se
 *     explica y la exportación WAV sigue funcionando.
 *   · MusicXML lo escribe este módulo (escritor propio, pure y probado en
 *     Node): el modelo actual representa notas/pistas/tempos/compases, y
 *     eso es lo que se exporta — sin prometer elementos que no hay.
 */

(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};

  function txt(clave, reserva) {
    if (typeof T === "function") return T(clave, reserva);
    if (typeof window !== "undefined" && typeof window.T === "function") return window.T(clave, reserva);
    return reserva;
  }

  /* ----------------------------------------------------- descarga y base */

  function descargar(blob, nombre) {
    /* «Guardar como»: se pregunta el nombre antes de bajar (MDS.app.js). */
    if (typeof window !== "undefined" && window.MDS &&
        typeof window.MDS.descargarArchivo === "function") {
      window.MDS.descargarArchivo(blob, nombre);
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    /* El revoke NO puede ser inmediato: con blobs grandes (WAV ~10 MB,
       MusicXML ~6 MB) el navegador puede tardar más de 1,5 s en empezar a
       leer la URL, y revocarla antes deja la descarga VACÍA (0 bytes —
       verificado en la prueba de navegador). 60 s de margen es seguro y el
       objeto muere igual al cerrar la pestaña. */
    setTimeout(function () {
      try { URL.revokeObjectURL(url); a.remove(); } catch (e) {}
    }, 60000);
    return nombre;
  }

  function nombreBase(nombre) {
    var base = (nombre || "midi").replace(/\.(mid|midi)$/i, "").replace(/[^\w\-\u00c0-\u017f]+/g, "_");
    return (base.slice(0, 60)) || "midi";
  }

  function exportacion() {
    return MDS.motores && MDS.motores.exportacion;
  }

  /* ------------------------------------------------------------ lamejs */

  var _lame = null;
  function cargarLame() {
    var exp = exportacion();
    if (exp && exp.disponibleMp3 && exp.disponibleMp3()) return Promise.resolve();
    if (_lame) return _lame;
    _lame = new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = "js/motores/lame.min.js";
      s.onload = function () {
        if (exp && exp.disponibleMp3 && exp.disponibleMp3()) res();
        else { _lame = null; rej(new Error(txt("midi.mp3Roto", "el codificador MP3 carg\u00f3 pero no responde"))); }
      };
      s.onerror = function () {
        _lame = null;
        rej(new Error(txt("midi.mp3Falta", "no se pudo cargar el codificador MP3 (lame.min.js)")));
      };
      document.head.appendChild(s);
    });
    return _lame;
  }

  /* --------------------------------------------------------- formatos */

  /* WAV: render offline → PCM 16 (encoder propio de exportacion.js). */
  function aWav(transporte, nombre, alProgreso) {
    if (!transporte || !transporte.secuencia) {
      return Promise.reject(new Error(txt("midi.sinCargar", "no hay ning\u00fan MIDI cargado")));
    }
    var exp = exportacion();
    if (!exp || typeof exp.audioBufferAWav !== "function") {
      return Promise.reject(new Error(txt("midi.exportadorAusente", "el m\u00f3dulo de exportaci\u00f3n no est\u00e1 disponible")));
    }
    return transporte.renderizar(alProgreso).then(function (buffer) {
      var wav = exp.audioBufferAWav(buffer, transporte.duracion);
      return {
        blob: new Blob([wav], { type: "audio/wav" }),
        nombre: nombreBase(nombre) + ".wav",
        buffer: buffer
      };
    });
  }

  /* MP3: igual, con lamejs delante. */
  function aMp3(transporte, nombre, alProgreso) {
    return cargarLame().then(function () {
      var exp = exportacion();
      return transporte.renderizar(alProgreso).then(function (buffer) {
        var blob = exp.audioBufferAMp3(buffer, 192, transporte.duracion);
        return {
          blob: blob,
          nombre: nombreBase(nombre) + ".mp3",
          buffer: buffer
        };
      });
    });
  }

  /* .mid ORIGINAL: los bytes tal y como se importaron. Nada los toca. */
  function aMidOriginal(bytesOriginal, nombre) {
    if (!bytesOriginal) {
      return null;
    }
    return {
      blob: new Blob([bytesOriginal], { type: "audio/midi" }),
      nombre: nombreBase(nombre) + ".mid"
    };
  }

  /* .mid EDITADO: la secuencia viva (con las notas editadas) por el
     escritor estándar. */
  function aMidEditado(secuencia, nombre) {
    if (!MDS.mid || typeof MDS.mid.escribirMid !== "function") {
      throw new Error(txt("midi.escritorAusente", "el escritor MIDI no est\u00e1 disponible"));
    }
    var buf = MDS.mid.escribirMid(secuencia);
    return {
      blob: new Blob([buf], { type: "audio/midi" }),
      nombre: nombreBase(nombre) + ".mid",
      bytes: buf
    };
  }

  /* ------------------------------------------------------- MusicXML */

  /* Escritor propio. El modelo actual sabe representar: pistas (con canal y
     programa GM), notas (altura, inicio, duración, velocidad), tempos y
     compases. Lo que NO sabe el modelo no se inventa en el XML. */

  var ALTURAS = { 0: ["C", 0], 1: ["C", 1], 2: ["D", 0], 3: ["D", 1], 4: ["E", 0],
                  5: ["F", 0], 6: ["F", 1], 7: ["G", 0], 8: ["G", 1], 9: ["A", 0],
                  10: ["A", 1], 11: ["B", 0] };

  function pitchDe(nota) {
    var n = Math.round(nota);
    var dentro = ((n % 12) + 12) % 12;
    return { paso: ALTURAS[dentro][0], alter: ALTURAS[dentro][1], octava: Math.floor(n / 12) - 1 };
  }

  function escapar(s) {
    return String(s)
      .replace(/&/g, "\u0026amp;")
      .replace(/</g, "\u0026lt;")
      .replace(/>/g, "\u0026gt;")
      .replace(/"/g, "\u0026quot;");
  }

  function nombreInstrumento(programa) {
    if (MDS.midiSonido && typeof MDS.midiSonido.nombreDePrograma === "function") {
      var n = MDS.midiSonido.nombreDePrograma(typeof programa === "number" ? programa : 0);
      return n ? n.replace(/_/g, " ") : "Instrumento";
    }
    return "Instrumento";
  }

  /* Escritor puro: secuencia → texto MusicXML (score-partwise 4.0).
     divisions = pulsosPorNegra (coherente con el modelo). Las notas que
     cruzan un compás se parten con ligaduras (tie). Los huecos se rellenan
     con silencios para que cada compás cuadre. */
  function secuenciaAMusicXML(secuencia) {
    var sec = secuencia || {};
    var ppq = sec.pulsosPorNegra || 480;
    var aTick = (MDS.mid && typeof MDS.mid._mapaInverso === "function")
      ? MDS.mid._mapaInverso(sec.tempos, ppq)
      : function (s) { return s * ppq * ((sec.tempo > 0 ? sec.tempo : 120) / 60); };

    var compases = (sec.compases && sec.compases.length)
      ? sec.compases.slice().sort(function (a, b) { return a.t - b.t; })
      : [{ t: 0, numerador: 4, denominador: 4 }];
    var tempos = (sec.tempos && sec.tempos.length)
      ? sec.tempos.slice().sort(function (a, b) { return a.t - b.t; })
      : [{ t: 0, bpm: (sec.tempo > 0 ? sec.tempo : 120) }];

    /* líneas de compás en TICKS: cada cambio de compás arranca un tramo de
       compases de duración fija (numerador × negra/denominador) */
    var limites = [];
    /* la duración REAL de la pieza: sin esto, las líneas de compás se
       generaban hasta 1e9 segundos y el XML salía con decenas de miles de
       compases vacíos (verificado: 39.996 measures para 55 s de música) */
    var duracionSec = 0;
    (sec.pistas || []).forEach(function (p) {
      (p.notas || []).forEach(function (n) {
        var f = (n.t || 0) + (n.dur || 0);
        if (f > duracionSec) duracionSec = f;
      });
    });
    var lineaCompas = (MDS.midiRoll && MDS.midiRoll.util && MDS.midiRoll.util.lineasDeCompas)
      ? MDS.midiRoll.util.lineasDeCompas(sec, duracionSec + 1) : null;
    if (lineaCompas && lineaCompas.length > 1) {
      lineaCompas.forEach(function (t) { limites.push(Math.round(aTick(t))); });
      /* deduplicar y ordenar */
      limites = limites.filter(function (v, i, a) { return i === 0 || v > a[i - 1]; });
    } else {
      var durCompas = compases[0].numerador * ppq * (4 / compases[0].denominador);
      for (var t = 0; t < 1e9; t += durCompas) { limites.push(t); if (limites.length > 2000) break; }
    }

    var salida = [];
    salida.push('<?xml version="1.0" encoding="UTF-8"?>');
    salida.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
    salida.push('<score-partwise version="4.0">');
    salida.push('  <work><work-title>' + escapar(nombreBase(sec.titulo || "midi")) + '</work-title></work>');
    salida.push('  <part-list>');

    var pistas = (sec.pistas || []).filter(function (p) { return p.notas && p.notas.length > 0; });
    pistas.forEach(function (p, i) {
      var id = "P" + (i + 1);
      salida.push('    <score-part id="' + id + '">');
      salida.push('      <part-name>' + escapar(p.nombre || ("Pista " + (i + 1))) + '</part-name>');
      salida.push('      <score-instrument id="' + id + '-I1"><instrument-name>' +
        escapar(nombreInstrumento(p.programa)) + '</instrument-name></score-instrument>');
      salida.push('      <midi-instrument id="' + id + '-I1"><midi-channel>' +
        (((typeof p.canal === "number" ? p.canal : 0) & 0x0F) + 1) + '</midi-channel>');
      if (typeof p.programa === "number" && p.canal !== 9) {
        salida.push('        <midi-program>' + (p.programa + 1) + '</midi-program>');
      }
      salida.push('      </midi-instrument>');
      salida.push('    </score-part>');
    });
    salida.push('  </part-list>');

    function notasDeParte(p) {
      /* devuelve la lista {inicio, fin, nota, vel} en ticks, cuantizada */
      return p.notas.map(function (n) {
        var ini = Math.max(0, Math.round(aTick(n.t)));
        var fin = Math.max(ini + 1, Math.round(aTick(n.t + n.dur)));
        return { inicio: ini, fin: fin, nota: n.nota, vel: n.vel };
      }).sort(function (a, b) { return a.inicio - b.inicio || a.fin - b.fin; });
    }

    function notaXML(n, duracion, esAcorde, ligaduras) {
      var p = pitchDe(n.nota);
      var trozos = [];
      trozos.push('        <note>');
      if (esAcorde) trozos.push('          <chord/>');
      trozos.push('          <pitch>');
      trozos.push('            <step>' + p.paso + '</step>');
      if (p.alter) trozos.push('            <alter>' + p.alter + '</alter>');
      trozos.push('            <octave>' + p.octava + '</octave>');
      trozos.push('          </pitch>');
      trozos.push('          <duration>' + duracion + '</duration>');
      (ligaduras || []).forEach(function (l) {
        trozos.push('          <tie type="' + l + '"/>');
      });
      trozos.push('          <voice>1</voice>');
      if ((ligaduras || []).length) {
        trozos.push('          <notations>');
        (ligaduras || []).forEach(function (l) {
          trozos.push('            <tied type="' + l + '"/>');
        });
        trozos.push('          </notations>');
      }
      trozos.push('        </note>');
      return trozos.join("\n");
    }

    function silencioXML(duracion) {
      return '        <note>\n          <rest/>\n          <duration>' + duracion + '</duration>\n          <voice>1</voice>\n        </note>';
    }

    pistas.forEach(function (p, pi) {
      var id = "P" + (pi + 1);
      salida.push('  <part id="' + id + '">');
      var notas = notasDeParte(p);
      var iTempo = 0;
      var iCompas = 0;

      for (var m = 0; m < limites.length - 1; m++) {
        var m0 = limites[m], m1 = limites[m + 1];
        salida.push('    <measure number="' + (m + 1) + '">');

        /* attributes en el primer compás o cuando cambia el compás */
        var cambiaCompas = (m === 0) ||
          (iCompas + 1 < compases.length && aTick(compases[iCompas + 1].t) <= m0);
        if (cambiaCompas) {
          while (iCompas + 1 < compases.length && aTick(compases[iCompas + 1].t) <= m0) iCompas++;
          salida.push('      <attributes>');
          if (m === 0) salida.push('        <divisions>' + ppq + '</divisions>');
          if (m === 0) salida.push('        <key><fifths>0</fifths></key>');
          salida.push('        <time><beats>' + compases[iCompas].numerador + '</beats><beat-type>' +
            compases[iCompas].denominador + '</beat-type></time>');
          salida.push('      </attributes>');
        }
        /* dirección de tempo (solo en la primera parte, convención habitual) */
        if (pi === 0) {
          while (iTempo + 1 < tempos.length && aTick(tempos[iTempo + 1].t) <= m0) iTempo++;
          var cambioEnEste = false;
          for (var k2 = 0; k2 < tempos.length; k2++) {
            var tk = aTick(tempos[k2].t);
            if (tk >= m0 && tk < m1) { cambioEnEste = true; break; }
          }
          if (m === 0 || cambioEnEste) {
            salida.push('      <direction placement="above">');
            salida.push('        <direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' +
              Math.round(tempos[iTempo].bpm) + '</per-minute></metronome></direction-type>');
            salida.push('        <sound tempo="' + Math.round(tempos[iTempo].bpm) + '"/>');
            salida.push('      </direction>');
          }
        }

        /* notas del compás, con partición en los límites */
        var delCompas = notas.filter(function (n) { return n.inicio < m1 && n.fin > m0; });
        var cursor = m0;
        var ultimoInicio = -1;
        delCompas.forEach(function (n) {
          var ini = Math.max(n.inicio, m0);
          var fin = Math.min(n.fin, m1);
          if (ini > cursor) {
            salida.push(silencioXML(ini - cursor));
            ultimoInicio = -1;
            cursor = ini;
          }
          var dur = fin - ini;
          var ligaduras = [];
          if (n.inicio < m0) ligaduras.push("stop");
          if (n.fin > m1) ligaduras.push("start");
          /* acorde: misma altura de salida que la nota anterior EMITIDA
             (el cursor ya avanzó al final de aquella; por eso se compara
             con ultimoInicio y no con cursor) */
          var esAcorde = (ini === ultimoInicio);
          salida.push(notaXML(n, dur, esAcorde, ligaduras));
          if (!esAcorde) {
            cursor = fin;
            ultimoInicio = ini;
          }
        });
        if (cursor < m1) {
          salida.push(silencioXML(m1 - cursor));
        }
        salida.push('    </measure>');
      }
      salida.push('  </part>');
    });

    salida.push('</score-partwise>');
    return salida.join("\n");
  }

  function aMusicXML(secuencia, nombre) {
    var xml = secuenciaAMusicXML(secuencia);
    return {
      blob: new Blob([xml], { type: "application/vnd.recordare.musicxml+xml" }),
      nombre: nombreBase(nombre) + ".musicxml",
      xml: xml
    };
  }

  MDS.midiExporta = {
    descargar: descargar,
    nombreBase: nombreBase,
    aWav: aWav,
    aMp3: aMp3,
    aMidOriginal: aMidOriginal,
    aMidEditado: aMidEditado,
    aMusicXML: aMusicXML,
    secuenciaAMusicXML: secuenciaAMusicXML,
    cargarLame: cargarLame
  };
})(typeof window !== "undefined" ? window : globalThis);
