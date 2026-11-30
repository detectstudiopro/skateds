/* MusicDetectStudio — Ensayo: sincronización y práctica con notas (J6).
 *
 * ===========================================================================
 * LA IDEA, EN UNA FRASE
 * ===========================================================================
 *
 * El ensayo es la sesión de PRÁCTICA real: repetir un tramo,
 * bajar el tempo, poner metrónomo, escuchar con cuenta, anotar
 * correcciones ancladas al compás exacto — todo sincronizado con
 * el reloj musical (reloj.js) y la coreografía (coreografia.js).
 *
 * ===========================================================================
 * POR QUÉ ES OTRO MOTOR
 * ===========================================================================
 *
 *   · reloj.js  → el contrato musical (BPM, compás, rejilla, avisos).
 *   · coreografia.js → timeline de elementos anclados a la música.
 *   · ensayo.js → estado de PRÁCTICA: loops, tempo de práctica,
 *     metrónomo, cuenta, notas ancladas, historial de sesiones.
 *
 * No mezclamos porque:
 *   - El reloj es INMUTABLE (lo dicta el análisis + usuario).
 *   - La coreografía es INTENCIÓN artística (qué elementos, dónde).
 *   - El ensayo es TRABAJO técnico (cómo practicarlo hoy).
 *
 * ===========================================================================
 * CONTRATO MÍNIMO
 * ===========================================================================
 *
 *   estado = {
 *     loops: [{ id, nombre, inicio_s, fin_s, repeticiones, tempo_pct }],
 *     metrónomo: { activado, sonido, volumen, acento_compas },
 *     cuenta: { activada, compases, voz },
 *     tempo_pct: 100,        // % del tempo original (50-150)
 *     notas: [{ id, t_s, beat, compas, texto, tipo }],
 *     sesiones: [{ id, fecha, duracion_s, loops_usados, notas_añadidas }]
 *   }
 *
 * Operaciones puras: nada muta, todo devuelve estado nuevo.
 * Cada operación relevante devuelve un `paso` para F13 (memoria).
 *
 * ===========================================================================
 * DEPENDE DE
 * ===========================================================================
 *
 *   · reloj.js → posicion(), tiempoDePulso(), esFiable(), resumen()
 *   · coreografia.js → timeline(), proponer()
 *   · composicion.js → duracion()
 *
 *   node herramientas/ensayo_prueba.js
 */
(function (raiz) {
  "use strict";

  function n(x, d) {
    var v = typeof x === "number" ? x : parseFloat(x);
    return isFinite(v) ? v : (d === undefined ? 0 : d);
  }

  function s(x) { return String(Math.round(n(x) * 10) / 10); }

  function id(prefijo) {
    return (prefijo || "e") + Date.now().toString(36) +
           Math.random().toString(36).slice(2, 7);
  }

  function clonar(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function texto(v) {
    return (v === null || v === undefined) ? "" : String(v).trim();
  }

  /* ------------------------------------------------------------------
   * Estado inicial
   * ------------------------------------------------------------------ */

  function estadoInicial() {
    return {
      v: 1,
      loops: [],
      metronomo: { activado: false, sonido: "click", volumen: 0.7, acento_compas: true },
      cuenta: { activada: false, compases: 2, voz: "es" },
      tempo_pct: 100,
      notas: [],
      sesiones: []
    };
  }

  /* ------------------------------------------------------------------
   * Loops de práctica (tramos para repetir)
   * ------------------------------------------------------------------ */

  function loopNuevo(datos) {
    var ini = n(datos && datos.inicio_s, 0);
    var fin = n(datos && datos.fin_s, 0);
    if (!(fin > ini + 0.5)) return null;
    return {
      id: id("lp"),
      nombre: texto(datos.nombre) || "Loop " + (Date.now() % 1000),
      inicio_s: +ini.toFixed(2),
      fin_s: +fin.toFixed(2),
      repeticiones: Math.max(1, Math.floor(n(datos.repeticiones, 3))),
      tempo_pct: Math.min(150, Math.max(50, n(datos.tempo_pct, 100)))
    };
  }

  function anadirLoop(estado, loop) {
    var l = loopNuevo(loop);
    if (!l) return null;
    var out = clonar(estado);
    out.loops.push(l);
    return { estado: out, loop: l, paso: paso("loop_anadir", "Loop «" + l.nombre + "» " + s(l.inicio_s) + "–" + s(l.fin_s) + " s", T("ens.loopCrear", "crear loop de práctica")) };
  }

  function quitarLoop(estado, loopId) {
    var i = (estado.loops || []).findIndex(function (l) { return l.id === loopId; });
    if (i < 0) return null;
    var out = clonar(estado);
    var l = out.loops.splice(i, 1)[0];
    return { estado: out, paso: paso("loop_quitar", "Loop «" + l.nombre + "» eliminado", T("ens.loopQuitar", "quitar loop de práctica")) };
  }

  function actualizarLoop(estado, loopId, cambios) {
    var i = (estado.loops || []).findIndex(function (l) { return l.id === loopId; });
    if (i < 0) return null;
    var out = clonar(estado);
    var l = out.loops[i];
    if (cambios.nombre !== undefined) l.nombre = texto(cambios.nombre) || l.nombre;
    if (cambios.inicio_s !== undefined) {
      var ini = +n(cambios.inicio_s).toFixed(2);
      if (ini < l.fin_s - 0.5) l.inicio_s = ini;
    }
    if (cambios.fin_s !== undefined) {
      var fin = +n(cambios.fin_s).toFixed(2);
      if (fin > l.inicio_s + 0.5) l.fin_s = fin;
    }
    if (cambios.repeticiones !== undefined) l.repeticiones = Math.max(1, Math.floor(n(cambios.repeticiones)));
    if (cambios.tempo_pct !== undefined) l.tempo_pct = Math.min(150, Math.max(50, n(cambios.tempo_pct)));
    return { estado: out, loop: l, paso: paso("loop_actualizar", "Loop «" + l.nombre + "» modificado", T("ens.loopAct", "actualizar loop de práctica")) };
  }

  /* ------------------------------------------------------------------
   * Metrónomo
   * ------------------------------------------------------------------ */

  function setMetronomo(estado, cfg) {
    var out = clonar(estado);
    var m = out.metronomo;
    if (cfg.activado !== undefined) m.activado = !!cfg.activado;
    if (cfg.sonido) m.sonido = String(cfg.sonido);
    if (cfg.volumen !== undefined) m.volumen = Math.max(0, Math.min(1, n(cfg.volumen)));
    if (cfg.acento_compas !== undefined) m.acento_compas = !!cfg.acento_compas;
    return { estado: out, paso: paso("metronomo", m.activado ? T("ens.metOn", "Metrónomo activado") : T("ens.metOff", "Metrónomo desactivado"), T("ens.metConf", "configurar metrónomo")) };
  }

  /* ------------------------------------------------------------------
   * Cuenta (count-in)
   * ------------------------------------------------------------------ */

  function setCuenta(estado, cfg) {
    var out = clonar(estado);
    var c = out.cuenta;
    if (cfg.activada !== undefined) c.activada = !!cfg.activada;
    if (cfg.compases !== undefined) c.compases = Math.max(1, Math.min(8, Math.floor(n(cfg.compases))));
    if (cfg.voz) c.voz = String(cfg.voz);
    return { estado: out, paso: paso("cuenta", c.activada ? T("ens.cuentaOn", "Cuenta activada (") + c.compases + " compases)" : T("ens.cuentaOff", "Cuenta desactivada"), T("ens.cuentaConf", "configurar cuenta")) };
  }

  /* ------------------------------------------------------------------
   * Tempo de práctica (% del original)
   * ------------------------------------------------------------------ */

  function setTempoPct(estado, pct) {
    var v = Math.min(150, Math.max(50, Math.floor(n(pct))));
    var out = clonar(estado);
    out.tempo_pct = v;
    return { estado: out, paso: paso("tempo_pct", "Tempo de práctica " + v + "%", T("ens.tempoCambiar", "cambiar tempo de práctica")) };
  }

  /* ------------------------------------------------------------------
   * Notas ancladas a posición musical
   * ------------------------------------------------------------------ */

  function notaNueva(datos, reloj) {
    var t = n(datos && datos.t_s, null);
    if (t === null || t < 0) return null;
    var pos = reloj ? raiz.MDS.motores.reloj.posicion(reloj, t) : null;
    return {
      id: id("nt"),
      t_s: +t.toFixed(2),
      beat: pos && pos.rejilla_ok ? pos.beat : null,
      beat_de_compas: pos && pos.rejilla_ok ? pos.beat_de_compas : null,
      compas: pos && pos.rejilla_ok ? pos.compas : null,
      compas_tipo: pos && pos.rejilla_ok ? pos.compas_tipo : null,
      texto: texto(datos.texto),
      tipo: datos.tipo || "general"  // general | correccion | dinamica | artic | respiracion
    };
  }

  function anadirNota(estado, datos, reloj) {
    var nt = notaNueva(datos, reloj);
    if (!nt || !nt.texto) return null;
    var out = clonar(estado);
    out.notas.push(nt);
    out.notas.sort(function (a, b) { return a.t_s - b.t_s; });
    return { estado: out, nota: nt, paso: paso("nota_anadir", "Nota en " + s(nt.t_s) + " s (" + (nt.compas ? "compás " + nt.compas + " " + nt.compas_tipo : "sin reloj") + "): " + nt.texto.slice(0, 60), "anotar en ensayo") };
  }

  function quitarNota(estado, notaId) {
    var i = (estado.notas || []).findIndex(function (n) { return n.id === notaId; });
    if (i < 0) return null;
    var out = clonar(estado);
    var nt = out.notas.splice(i, 1)[0];
    return { estado: out, paso: paso("nota_quitar", "Nota en " + s(nt.t_s) + " s eliminada", T("ens.quitarNota", "quitar anotación")) };
  }

  function notasEnRango(estado, ini_s, fin_s) {
    return (estado.notas || []).filter(function (n) {
      return n.t_s >= ini_s - 0.01 && n.t_s <= fin_s + 0.01;
    });
  }

  /* ------------------------------------------------------------------
   * Sesiones de práctica (historial)
   * ------------------------------------------------------------------ */

  function iniciarSesion(estado) {
    var out = clonar(estado);
    var ses = {
      id: id("ses"),
      fecha: new Date().toISOString(),
      inicio_s: 0,
      fin_s: null,
      duracion_s: 0,
      loops_usados: (estado.loops || []).map(function (l) { return l.id; }),
      tempo_pct_inicio: estado.tempo_pct,
      metronomo: { activado: estado.metronomo.activado },
      cuenta: { activada: estado.cuenta.activada },
      notas_añadidas: 0
    };
    out.sesiones.unshift(ses);  // la más reciente primero
    if (out.sesiones.length > 50) out.sesiones.length = 50;
    return { estado: out, sesion: ses, paso: paso("sesion_iniciar", T("ens.iniciada", "Sesión de ensayo iniciada"), T("ens.iniciar", "iniciar práctica")) };
  }

  function cerrarSesion(estado, sesionId) {
    var i = (estado.sesiones || []).findIndex(function (s) { return s.id === sesionId; });
    if (i < 0) return null;
    var out = clonar(estado);
    var ses = out.sesiones[i];
    var ahora = Date.now();
    var ini = new Date(ses.fecha).getTime();
    ses.fin_s = ahora;
    ses.duracion_s = Math.round((ahora - ini) / 1000);
    return { estado: out, sesion: ses, paso: paso("sesion_cerrar", "Sesión de " + Math.round(ses.duracion_s / 60) + " min finalizada", T("ens.cerrar", "cerrar práctica")) };
  }

  function registrarNotaEnSesion(estado, sesionId) {
    var i = (estado.sesiones || []).findIndex(function (s) { return s.id === sesionId; });
    if (i < 0) return estado;
    var out = clonar(estado);
    out.sesiones[i].notas_añadidas = (out.sesiones[i].notas_añadidas || 0) + 1;
    return out;
  }

  /* ------------------------------------------------------------------
   * Pasos para memoria (F13)
   * ------------------------------------------------------------------ */

  function paso(accion, detalle, motivo) {
    return {
      accion: "prueba",
      detalle: "ensayo " + accion + ": " + detalle,
      motivo: motivo || "",
      contexto: "ensayo"
    };
  }

  /* ------------------------------------------------------------------
   * Integración con coreografía: proponer loops desde elementos
   * ------------------------------------------------------------------ */

  function loopsDesdeCoreografia(estado, proy) {
    if (!proy || !proy.coreografia || !proy.coreografia.elementos) return estado;
    var out = clonar(estado);
    var dur = raiz.MDS.motores.composicion.duracion(proy.composicion);
    proy.coreografia.elementos.forEach(function (e, idx) {
      if (!out.loops.some(function (l) { return l.nombre === "Loop " + e.tipo; })) {
        var l = loopNuevo({
          nombre: "Loop " + e.tipo,
          inicio_s: Math.max(0, e.inicio_s - 2),
          fin_s: Math.min(dur, (e.inicio_s + (e.dur_s || 5)) + 2),
          repeticiones: 3,
          tempo_pct: 80
        });
        if (l) out.loops.push(l);
      }
    });
    return out;
  }

  /* ------------------------------------------------------------------
   * Resumen para IA (J15) y UI
   * ------------------------------------------------------------------ */

  function resumen(estado, proy) {
    var dur = proy ? raiz.MDS.motores.composicion.duracion(proy.composicion) : 0;
    return {
      loops: (estado.loops || []).length,
      metronomo: estado.metronomo.activado ? "on" : "off",
      cuenta: estado.cuenta.activada ? estado.cuenta.compases + " compases" : "off",
      tempo_pct: estado.tempo_pct + "%",
      notas: (estado.notas || []).length,
      sesiones: (estado.sesiones || []).length,
      duracion_total_s: dur
    };
  }

  function paraIA(estado, proy) {
    var r = resumen(estado, proy);
    var lines = [
      "ENSAYO — " + (proy ? proy.nombre : T("ens.sinProyecto", "sin proyecto")),
      "Duración: " + s(r.duracion_total_s) + " s",
      "Tempo práctica: " + r.tempo_pct,
      "Metrónomo: " + r.metronomo,
      "Cuenta: " + r.cuenta,
      "Loops (" + r.loops + "): " +
        (estado.loops || []).map(function (l) {
          return "· " + l.nombre + " " + s(l.inicio_s) + "–" + s(l.fin_s) + " s ×" + l.repeticiones + " @" + l.tempo_pct + "%";
        }).join("; "),
      "Notas (" + r.notas + "): " +
        (estado.notas || []).slice(0, 5).map(function (n) {
          return "· " + s(n.t_s) + " s [" + (n.tipo || "general") + "]: " + n.texto.slice(0, 50);
        }).join("; ")
    ];
    return lines.filter(function (x) { return x; }).join("\n");
  }

  /* ------------------------------------------------------------------
   * API pública
   * ------------------------------------------------------------------ */

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.ensayo = {
    estadoInicial: estadoInicial,
    anadirLoop: anadirLoop,
    quitarLoop: quitarLoop,
    actualizarLoop: actualizarLoop,
    setMetronomo: setMetronomo,
    setCuenta: setCuenta,
    setTempoPct: setTempoPct,
    anadirNota: anadirNota,
    quitarNota: quitarNota,
    notasEnRango: notasEnRango,
    iniciarSesion: iniciarSesion,
    cerrarSesion: cerrarSesion,
    registrarNotaEnSesion: registrarNotaEnSesion,
    loopsDesdeCoreografia: loopsDesdeCoreografia,
    resumen: resumen,
    paraIA: paraIA
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.ensayo;
  }
})(typeof window !== "undefined" ? window : this);