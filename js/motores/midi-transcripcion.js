/* MusicDetectStudio — Transcripción de audio a notas MIDI (Basic Pitch).
 *
 * Qué hace: toma un archivo de audio (MP3/WAV/M4A…), lo decodifica y lo pasa
 * por el motor Basic Pitch de Spotify (versión TypeScript oficial, Apache-2.0,
 * ejecutada LOCALMENTE en el navegador con TensorFlow.js) para obtener notas
 * con tono, inicio, duración, amplitud (confianza) y pitch-bends.
 *
 * Decisiones que conviene conocer:
 *   · PRIVACIDAD: la inferencia es 100 % local. El audio NO sale del equipo.
 *   · DESCARGA ÚNICA Y AVISADA: la primera vez se cargan el motor
 *     TensorFlow.js (~1,3 MB) y el modelo (~0,9 MB) desde este mismo
 *     servidor; después quedan en la caché del navegador. Nada se descarga
 *     sin que el usuario pulse "Transcribir".
 *   · CONFIRMANZA: el motor da una amplitud por nota (0-1); se conserva como
 *     velocidad MIDI (1-127), que es como la arquitectura ya pondera volumen.
 *   · POLIFONÍA: Basic Pitch transcribe polifonía con precisión limitada
 *     (modelo ligero pensado sobre todo para voz/piano/monofónico): se
 *     avisa en la interfaz, no se promete perfección.
 *   · CANCELACIÓN: aborta EN CALIENTE — el motor (con el parche declarado
 *     de bp/inference.mjs) comprueba `cancelada()` al inicio de cada ventana
 *     del modelo y lanza un error con .cancelada=true; la CPU deja de
 *     trabajar en ese momento y el resultado parcial se descarta.
 *   · El audio original NUNCA se modifica ni se guarda: solo se lee.
 *
 * Las funciones PURAS (validación, conversión de eventos a notas del modelo)
 * están separadas para poder probarlas en Node sin navegador ni motor.
 */

(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};

  var SR_MOTOR = 22050;          /* Basic Pitch trabaja a 22050 Hz mono */
  var RUTA_MODELO = "js/motores/basic-pitch/model/model.json";

  function txt(clave, reserva) {
    if (typeof T === "function") return T(clave, reserva);
    if (typeof window !== "undefined" && typeof window.T === "function") return window.T(clave, reserva);
    return reserva;
  }

  /* --------------------------------------------------- funciones puras */

  /* Eventos del motor (NoteEventTime: startTimeSeconds, durationSeconds,
     pitchMidi, amplitude, pitchBends) → notas del modelo MIDI de MDS
     ({nota, vel, t, dur} con tiempos en SEGUNDOS, el mismo formato que
     devuelve MDS.mid.leerMid, para que fluyan al editor sin conversión). */
  function eventosANotas(eventos) {
    var notas = [];
    (eventos || []).forEach(function (ev) {
      if (!ev || !isFinite(ev.pitchMidi) || !isFinite(ev.startTimeSeconds) || !isFinite(ev.durationSeconds)) return;
      var dur = ev.durationSeconds;
      if (dur <= 0) return;
      var nota = Math.max(21, Math.min(108, Math.round(ev.pitchMidi)));
      var vel = Math.max(1, Math.min(127, Math.round((ev.amplitude || 0.5) * 127)));
      notas.push({ nota: nota, vel: vel, t: Math.max(0, ev.startTimeSeconds), dur: dur });
    });
    notas.sort(function (a, b) { return a.t - b.t; });
    return notas;
  }

  /* Validación del audio decodificado (AudioBuffer). Devuelve
     {ok: true} o {ok: false, motivo}. */
  function validarAudio(buffer) {
    if (!buffer || typeof buffer.duration !== "number" || !isFinite(buffer.duration)) {
      return { ok: false, motivo: txt("transcripcion.audioIlegible", "no se pudo leer el audio") };
    }
    if (!(buffer.duration > 0.15)) {
      return { ok: false, motivo: txt("transcripcion.demasiadoCorto", "el audio dura menos de 0,15 segundos") };
    }
    if (buffer.duration > 60 * 12) {
      return { ok: false, motivo: txt("transcripcion.demasiadoLargo", "el audio dura más de 12 minutos: recórtalo antes") };
    }
    return { ok: true };
  }

  /* Eventos → secuencia MDS completa (formato MDS.mid.leerMid), con la
     duración total y el tempo por defecto del proyecto. */
  function eventosASecuencia(eventos, nombre, bpm) {
    var notas = eventosANotas(eventos);
    var duracion = 0;
    notas.forEach(function (n) { var f = n.t + n.dur; if (f > duracion) duracion = f; });
    return {
      tempo: (bpm > 0) ? bpm : 120,
      tempos: [{ t: 0, bpm: (bpm > 0) ? bpm : 120 }],
      compas: { numerador: 4, denominador: 4 },
      compases: [{ t: 0, numerador: 4, denominador: 4 }],
      pulsosPorNegra: 480,
      smpte: null,
      pistas: [{ nombre: nombre || txt("transcripcion.nombrePista", "audio transcrito"), canal: 0, programa: 0, notas: notas }],
      duracion: duracion
    };
  }

  /* --------------------------------------------------- motor (navegador) */

  var _motor = null;          /* {BasicPitch, outputToNotesPoly, …} del puente */
  var _modelo = null;         /* GraphModel cargado */
  var _cargando = null;       /* promesa de carga única */

  function motorDisponible() {
    return !!(raiz.MDS && raiz.MDS.motorTranscripcion);
  }

  /* Carga perezosa del motor: 1) script clásico tf.min.js → window.tf;
     2) import dinámico del puente ESM (que reexporta window.tf vía el
     import map); 3) carga del modelo. Todo local, avisando antes. */
  function cargarMotor(alEstado) {
    if (_cargando) return _cargando;
    _cargando = (async function () {
      if (motorDisponible() && _modelo) return _modelo;

      if (!motorDisponible()) {
        if (alEstado) alEstado(txt("transcripcion.descargandoMotor", "descargando el motor de transcripción (~2,5 MB, solo la primera vez)…"));
        await new Promise(function (res, rej) {
          var s = document.createElement("script");
          s.src = "js/motores/basic-pitch/tf.min.js";
          s.onload = function () { res(); };
          s.onerror = function () { rej(new Error(txt("transcripcion.motorFalloCarga", "no se pudo cargar TensorFlow.js"))); };
          document.head.appendChild(s);
        });
        await import("./basic-pitch/puente.mjs");   /* import() dinámico: vale también en scripts clásicos */
      }

      if (!_modelo) {
        if (alEstado) alEstado(txt("transcripcion.cargandoModelo", "cargando el modelo…"));
        var tf = raiz.MDS.motorTranscripcion.tf;
        /* CPU en vez de WebGL: el modelo es pequeño (unas pocas ventanas de
           2 s) y en CPU tarda segundos; a cambio evita entornos donde el
           backend WebGL responde sin error pero con activaciones vacías
           (resultado: 0 notas). Es el mismo backend verificado en Node. */
        if (typeof tf.setBackend === "function") {
          try { await tf.setBackend("cpu"); } catch (e) { /* si no hay cpu, el que haya */ }
          try { await tf.ready(); } catch (e) { /* el backend por defecto vale */ }
        }
        _modelo = await tf.loadGraphModel(RUTA_MODELO);
      }
      return _modelo;
    })();
    _cargando.catch(function () { _cargando = null; });   /* permitir reintento */
    return _cargando;
  }

  /* Re-muestrear un AudioBuffer cualquiera a mono 22050 Hz Float32Array
     (lo que exige el motor). Usa un OfflineAudioContext del propio motor
     de audio de la página. */
  async function reMuestrear(buffer) {
    var AC = raiz.AudioContext || raiz.webkitAudioContext;
    if (!AC) throw new Error(txt("midi.sinWebAudio", "este navegador no tiene Web Audio"));
    var dur = buffer.duration;
    var offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(dur * SR_MOTOR)), SR_MOTOR);
    var fuente = offline.createBufferSource();
    fuente.buffer = buffer;
    fuente.connect(offline.destination);
    fuente.start(0);
    var render = await offline.startRendering();
    return render.getChannelData(0);
  }

  /* Transcripción completa: AudioBuffer → eventos de nota.
     alProgreso(0..1) y alEstado(texto) alimentan la interfaz.
     `cancelada()` se consulta EN CALIENTE: el motor comprueba al inicio de
     cada ventana del modelo (parche declarado en bp/inference.mjs, ver el
     LEEME de basic-pitch) y aborta lanzando un error con .cancelada=true.
     Si cancelara entre el último chequeo del motor y aquí, el chequeo de
     abajo lo cubre: el resultado se descarta igualmente. */
  async function transcribirAudio(buffer, opciones) {
    var op = opciones || {};
    var modelo = await cargarMotor(op.alEstado);
    if (op.alEstado) op.alEstado(txt("transcripcion.reMuestreando", "preparando el audio (mono 22050 Hz)…"));
    var muestras = await reMuestrear(buffer);

    var Motor = raiz.MDS.motorTranscripcion;
    var bp = new Motor.BasicPitch(modelo);
    var frames = [], onsets = [], contornos = [];
    /* cancelación EN CALIENTE: el motor comprueba `cancelada` al inicio de
       cada ventana del modelo y aborta (error con .cancelada=true) — no hay
       que esperar a que termine toda la inferencia para descartar. */
    await bp.evaluateModel(muestras, function (f, o, c) {
      frames.push.apply(frames, f);
      onsets.push.apply(onsets, o);
      contornos.push.apply(contornos, c);
    }, function (p) {
      if (op.alProgreso) op.alProgreso(p);
    }, { cancelada: op.cancelada });

    if (op.cancelada && op.cancelada()) {
      var errC = new Error(txt("transcripcion.cancelado", "transcripción cancelada"));
      errC.cancelada = true;
      throw errC;
    }

    var eventos = Motor.noteFramesToTime(
      Motor.addPitchBendsToNoteEvents(
        contornos,                                  /* ¡primero los contornos! */
        Motor.outputToNotesPoly(frames, onsets, 0.25, 0.25, 5)
      )
    );
    return eventos;
  }

  /* ------------------------------------------------ interfaz (editor) */

  /* Panel de transcripción dentro de la caja MIDI del Editor musical.
     No duplica nada del panel editable: al terminar, la secuencia
     transcrita se carga en el panel editable con cargarSecuencia(). */
  function montar(contenedor) {
    if (!contenedor || contenedor.getAttribute("data-transcripcion-montado")) return null;
    contenedor.setAttribute("data-transcripcion-montado", "1");

    function el(tag, atributos, contenido) {
      var e = document.createElement(tag);
      if (atributos) Object.keys(atributos).forEach(function (k) {
        if (k === "clase") e.className = atributos[k];
        else if (k === "estilo") e.setAttribute("style", atributos[k]);
        else if (k === "texto") e.textContent = atributos[k];
        else e[k] = atributos[k];
      });
      if (contenido !== undefined && contenido !== null) e.textContent = contenido;
      return e;
    }

    var panelMidi = function () {
      var destino = document.getElementById("midi-panel-editor");
      return destino && destino.__panelMidi ? destino.__panelMidi : null;
    };

    var fila = el("div", { estilo: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;" });
    var inpAudio = el("input", { type: "file", accept: "audio/*,.mp3,.wav,.m4a,.ogg,.flac" });
    inpAudio.style.display = "none";
    var btnTranscribir = el("button", { clase: "mini primario", texto: txt("transcripcion.transcribir", "\u266a Transcribir audio \u2192 MIDI") });
    var btnCancelar = el("button", { clase: "mini", texto: txt("transcripcion.cancelar", "Cancelar") });
    btnCancelar.style.display = "none";
    var spanEstado = el("span", { clase: "ayuda", estilo: "flex:1;min-width:220px;", texto: txt("transcripcion.descripcion", "convierte un audio en notas editables (se ejecuta en tu equipo, sin subir nada)") });
    var barraFondo = el("div", { estilo: "height:10px;background:#e8e4f2;border-radius:5px;overflow:hidden;margin-top:4px;" });
    var barraLlena = el("div", { estilo: "height:100%;width:0%;background:#e08a3c;border-radius:5px;transition:width .2s;" });
    barraFondo.appendChild(barraLlena);
    var spanAviso = el("div", { clase: "ayuda", estilo: "margin-top:6px;color:#8a6d1a;min-height:1em;" });

    fila.appendChild(inpAudio);
    fila.appendChild(btnTranscribir);
    fila.appendChild(btnCancelar);
    fila.appendChild(spanEstado);
    contenedor.appendChild(fila);
    contenedor.appendChild(barraFondo);
    contenedor.appendChild(spanAviso);

    function estado(texto) { spanEstado.textContent = texto || ""; }
    function aviso(texto) { spanAviso.textContent = texto || ""; }
    function progreso(f) { barraLlena.style.width = Math.round(100 * Math.max(0, Math.min(1, f))) + "%"; }

    var cancelada = false;
    var ocupado = false;
    /* true cuando el selector lo ha abierto el propio botón «Transcribir»:
       al elegir archivo, la transcripción arranca sola. */
    var empezarAlElegir = false;

    btnTranscribir.addEventListener("click", async function () {
      if (ocupado) return;
      var pm = panelMidi();
      if (!pm) { aviso(txt("transcripcion.panelNoListo", "el panel MIDI aún se está cargando")); return; }
      if (!MDS.audio || !MDS.audio.soportado()) { aviso(txt("midi.sinWebAudio", "este navegador no tiene Web Audio")); return; }

      /* Tres orígenes posibles, en este orden: un archivo ya elegido; el
       * audio que el Editor musical tiene abierto (lo normal: se pica
       * «Transcribir» con la canción delante); o —si no hay nada— se abre
       * aquí mismo el selector de archivo. Antes el botón respondía
       * «elige primero un archivo de audio» SIN FORMA de elegirlo: el
       * input estaba oculto y nada lo abría, así que nunca podía
       * transcribir. */
      var archivo = (inpAudio.files && inpAudio.files[0]) || null;
      var origenEditor = null;
      if (!archivo && typeof MDS.editorAudioActual === "function") {
        try { origenEditor = MDS.editorAudioActual(); } catch (e) { origenEditor = null; }
      }
      if (!archivo && !origenEditor) {
        aviso("");
        empezarAlElegir = true;
        inpAudio.click();
        return;
      }

      ocupado = true;
      cancelada = false;
      aviso("");
      btnTranscribir.disabled = true;
      inpAudio.disabled = true;
      btnCancelar.style.display = "";
      var cancelarAlTerminar = false;
      var buffer = null;
      var nombreOrigen = "audio";

      try {
        progreso(0);
        if (archivo) {
          /* Un .mid no es audio: es el caso típico del «Unable to decode
           * audio data» (se elige el MIDI recién exportado por error). Se
           * dice claro y se apunta al sitio correcto. */
          if (/\.(mid|midi)$/i.test(archivo.name || "")) {
            throw new Error(txt("transcripcion.esMidi",
              "eso es un archivo MIDI, no audio: impórtalo con «＋ Importar MIDI…»"));
          }
          estado(txt("transcripcion.leyendo", "leyendo el audio…"));
          var datos = await archivo.arrayBuffer();
          if (cancelada) throw cancelarError();

          var ctx = MDS.audio.listo();
          if (!ctx) throw new Error(txt("midi.sinWebAudio", "este navegador no tiene Web Audio"));
          try {
            buffer = await ctx.decodeAudioData(datos.slice(0));
          } catch (eDecode) {
            /* El navegador dice «Unable to decode audio data», que no
             * explica nada. Se traduce a algo accionable. */
            throw new Error(txt("transcripcion.audioIlegible",
              "no se pudo leer el audio: comprueba que es un archivo de audio válido (MP3, WAV, M4A…)"));
          }
          nombreOrigen = archivo.name || "audio";
        } else {
          /* El audio del editor ya está decodificado: es el mismo que suena
           * y se dibuja ahí; no hay que leerlo del disco ni decodificarlo
           * otra vez. */
          if (cancelada) throw cancelarError();
          buffer = origenEditor.buffer;
          nombreOrigen = origenEditor.nombre || "audio";
        }
        var validez = validarAudio(buffer);
        if (!validez.ok) throw new Error(validez.motivo);

        estado(txt("transcripcion.inferencia", "transcribiendo… (el audio se procesa en tu equipo)"));
        var eventos = await transcribirAudio(buffer, {
          alProgreso: function (f) { progreso(f); },
          alEstado: function (texto) { estado(texto); },
          cancelada: function () { return cancelada || cancelarAlTerminar; }
        });

        if (cancelada || cancelarAlTerminar) throw cancelarError();

        if (!eventos.length) {
          aviso(txt("transcripcion.sinNotas", "el motor no encontró notas en ese audio (¿demasiado silencioso o muy corto?)"));
          return;
        }

        var secuencia = eventosASecuencia(eventos, nombreOrigen + " (transcrito)", 120);
        pm.cargarSecuencia(secuencia, nombreOrigen + " (transcrito)");
        progreso(1);
        estado(txt("transcripcion.terminado", "listo: {n} nota(s) en la pista transcrita — edítalas abajo y expórtalas")
          .replace("{n}", String(eventos.length)));
        if (cancelarAlTerminar) throw cancelarError();
      } catch (e) {
        progreso(0);
        if (e && e.cancelada) aviso(txt("transcripcion.canceladoAviso", "transcripción cancelada (el resultado se descartó)"));
        else aviso((e && e.message) || String(e));
        estado(txt("transcripcion.descripcion", "convierte un audio en notas editables (se ejecuta en tu equipo, sin subir nada)"));
      } finally {
        ocupado = false;
        btnTranscribir.disabled = false;
        inpAudio.disabled = false;
        btnCancelar.style.display = "none";
      }

      function cancelarError() {
        var err = new Error(txt("transcripcion.cancelado", "transcripción cancelada"));
        err.cancelada = true;
        return err;
      }
    });

    btnCancelar.addEventListener("click", function () {
      cancelada = true;
      estado(txt("transcripcion.cancelando", "cancelando… (el motor terminará la ventana en curso y el resultado se descartará)"));
    });

    inpAudio.addEventListener("change", function () {
      if (inpAudio.files && inpAudio.files[0]) {
        /* Si el selector lo abrió el propio botón «Transcribir», la
         * transcripción arranca sola al elegir: no se le pide a la persona
         * que pise dos veces el mismo botón. El texto traducido se queda
         * sin añadidos en español sueltos. */
        var autEmpezar = empezarAlElegir;
        empezarAlElegir = false;
        estado(txt("transcripcion.audioListo", "audio listo: ") + inpAudio.files[0].name);
        aviso("");
        if (autEmpezar) btnTranscribir.click();
      } else {
        empezarAlElegir = false;
      }
    });

    return true;
  }

  /* Repinta el panel en el idioma ACTUAL: sus rótulos se crean con txt()
     al montarse y no llevan data-i18n. Si hay una transcripción en curso
     (botón deshabilitado), no se toca — no se interrumpe a la persona. */
  function rePintar() {
    if (typeof document === "undefined") return;
    var c = document.getElementById("midi-transcripcion-editor");
    if (!c || !c.getAttribute("data-transcripcion-montado")) return;
    var boton = c.querySelector("button");
    if (boton && boton.disabled) return;
    c.removeAttribute("data-transcripcion-montado");
    c.innerHTML = "";
    montar(c);
  }

  /* ------------------------------------------------------------ API */

  MDS.transcripcion = {
    SR_MOTOR: SR_MOTOR,
    eventosANotas: eventosANotas,
    validarAudio: validarAudio,
    eventosASecuencia: eventosASecuencia,
    motorDisponible: motorDisponible,
    cargarMotor: cargarMotor,
    transcribirAudio: transcribirAudio,
    montar: montar,
    rePintar: rePintar
  };

  function montarPaneles() {
    if (typeof document === "undefined") return;
    if (!MDS.mid || !MDS.midiTransporte || !MDS.midiRoll || !MDS.midiExporta) return;
    montar(document.getElementById("midi-transcripcion-editor"));
  }
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", montarPaneles);
    } else {
      montarPaneles();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
