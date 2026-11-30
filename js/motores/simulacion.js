/* MusicDetectStudio — Simulación «TEST MY PROGRAM» (J10).
 *
 * ===========================================================================
 * LA IDEA, EN UNA FRASE
 * ===========================================================================
 *
 * Antes de ir a competición, el patinador/entrenador pulsa «TEST MY
 * PROGRAM» y ve QUÉ PASARÍA: el reglamento validado (C6), la energía
 * musical medida (A3), y una predicción de puntuación/feedback. Todo
 * determinista, sin IA, y explicable regla a regla.
 *
 * ===========================================================================
 * QUÉ SIMULA (y qué NO)
 * ===========================================================================
 *
 *   SÍ:
 *     · REG-01..REG-07 (validacion.js) con el reglamento elegido del proyecto
 *     · Análisis de energía por segmento (montaje_audio.js) contra las
 *       reglasMusicales (MUS-01..MUS-04)
 *     · Comprobación de montajes por tema (tiene montaje, solapes, silencios)
 *     · Resumen: compatible | adaptable | no_compatible | pendiente
 *     · Lista de reglas con estado, detalle y fuente (para explicación)
 *     · predicción: «si esto no cambia, el panel de jueces verá X»
 *
 *   NO:
 *     · No juzga la coreografía artística (eso es subjetivo)
 *     · No predice la nota de componentes (PCS) — solo lo reglado
 *     · No toca audio ni Web Audio (solo números)
 *
 * ===========================================================================
 * DEPENDE DE (ya existentes)
 * ===========================================================================
 *
 *   · validacion.js (C6) — reglas deterministas REG-01..REG-07
 *   · montaje_audio.js (A3) — plan + comprobar (energía, tiempos)
 *   · composicion.js — duracion/offsets (fundidos)
 *   · reloj.js — análisis de tempo
 *   · reglamentos/<año>/ — datos de rangos y reglasMusicales
 *
 *   node herramientas/simulacion_prueba.js
 */
(function (raiz) {
  "use strict";

  function n(x, d) {
    var v = typeof x === "number" ? x : parseFloat(x);
    return isFinite(v) ? v : (d === undefined ? 0 : d);
  }

  function s(x) { return String(Math.round(n(x) * 10) / 10); }

  function txt(codigo, clave, reserva) {
    try { if (typeof T === "function") return T(clave, reserva); }
    catch (e) { /* sin i18n */ }
    return reserva;
  }

  function clonar(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /* ------------------------------------------------------------------
   * Construir el contexto para validacion.validar()
   * ------------------------------------------------------------------ */

  function construirContexto(proyecto) {
    var p = proyecto || {};
    var prog = p.programa || {};
    var mus = p.musica || { temas: [] };
    var comp = p.composicion || { fragmentos: [] };
    var core = p.coreografia || { elementos: [] };
    var reg = p.reglamento_elegido || null;

    /* Rango de duración según reglamento/temporada/categoría/modalidad */
    var rango = { estado: "sin_reglamento", nota: "", fuente_proyecto: "—" };
    if (reg && reg.marco && reg.documento) {
      /* Aquí se usaría MDS.regl.base().obtenerRango(...) si existiera.
       * Por ahora devolvemos pendiente si falta algo. */
      var temp = prog.temporada || "2027";
      var cat = prog.categoria || "";
      var mod = prog.modalidad || "";
      if (temp && mod && cat) {
        /* Buscar en el reglamento cargado */
        var base = raiz.MDS && raiz.MDS.regl && raiz.MDS.regl.base(temp);
        if (base && typeof base.obtenerRango === "function") {
          var r = base.obtenerRango({ categoria: cat, modalidad: mod });
          if (r && r.min !== undefined && r.max !== undefined) {
            rango = {
              estado: "vigente",
              min: r.min, max: r.max,
              unidad: r.unidad || "segundos",
              fuente_proyecto: reg.documento
            };
          }
        }
      }
      if (rango.estado === "sin_reglamento") {
        rango = { estado: "pendiente",
          nota: T("simulacion.faltaRango", "Falta rango publicado para ") + temp + " · " + mod + " · " + cat,
          fuente_proyecto: reg.documento };
      }
    }

    /* Reglas musicales del reglamento (MUS-01..MUS-04) */
    var reglasMusicales = { estado: "sin_reglamento", items: [] };
    if (reg && reg.marco && reg.documento) {
      var temp2 = prog.temporada || "2027";
      var base2 = raiz.MDS && raiz.MDS.regl && raiz.MDS.regl.base(temp2);
      if (base2 && base2.reglasMusicales) {
        reglasMusicales = {
          estado: "vigente",
          items: base2.reglasMusicales
        };
      }
    }

    /* Duración de la composición (incluye solapes de fundidos) */
    var duracion_comp = 0;
    if (raiz.MDS && raiz.MDS.motores &&
        raiz.MDS.motores.composicion &&
        typeof raiz.MDS.motores.composicion.duracion === "function") {
      duracion_comp = raiz.MDS.motores.composicion.duracion(comp);
    }

    /* Relojes de los temas analizados */
    var relojes = (mus.temas || []).map(function (t) {
      return {
        tema: t.nombre || t.id,
        valor: t.analisis && t.analisis.bpm && t.analisis.bpm.valor,
        origen: t.analisis && t.analisis.bpm && t.analisis.bpm.origen,
        resumen: t.analisis && t.analisis.bpm && t.analisis.bpm.resumen
      };
    });

    return {
      programa: prog,
      rango: rango,
      reglasMusicales: reglasMusicales,
      duracion_comp: duracion_comp,
      propuestas_adapt: p.adaptaciones || [],
      proyecto: p,
      rhythmica: core.elementos || [],
      relojes: relojes
    };
  }

  /* ------------------------------------------------------------------
   * Ejecutar validación (C6)
   * ------------------------------------------------------------------ */

  function ejecutarValidacion(proyecto) {
    if (!raiz.MDS || !raiz.MDS.motores ||
        !raiz.MDS.motores.validacion ||
        !raiz.MDS.motores.validacion.validar) {
      return {
        ok: false,
        codigo: "VALIDACION_NO_DISPONIBLE",
        motivo: T("simulacion.validacionNoCargado", "MDS.motores.validacion no está cargado")
      };
    }
    var ctx = construirContexto(proyecto);
    var res = raiz.MDS.motores.validacion.validar(ctx);
    return { ok: true, resultado: res, contexto: ctx };
  }

  /* ------------------------------------------------------------------
   * Resolver módulos: funciona en navegador (MDS.motores) y en Node
   * (require). El test suite hace require y adjunta a MDS.motores.
   * ------------------------------------------------------------------ */

  function obtenerModulo(nombre) {
    /* 1) navegador: ya está en MDS.motores */
    if (raiz.MDS && raiz.MDS.motores &&
        raiz.MDS.motores[nombre]) {
      return raiz.MDS.motores[nombre];
    }
    /* 2) Node: si el test suite hizo require y adjuntó, estarán ahí */
    if (raiz.MDS && raiz.MDS.motores &&
        raiz.MDS.motores[nombre]) {
      return raiz.MDS.motores[nombre];
    }
    /* 3) Node puro: intentar require relativo */
    if (typeof require === "function") {
      try {
        var r = require("./" + nombre + ".js");
        if (r) return r;
      } catch (e) { /* ignorar */ }
    }
    return null;
  }

  /* ------------------------------------------------------------------
   * Ejecutar análisis de energía / montaje_audio (A3) por tema
   * ------------------------------------------------------------------ */

  function ejecutarAnalisisEnergia(proyecto) {
    var MA = obtenerModulo("montaje_audio");
    if (!MA || !MA.plan) {
      return { ok: false, codigo: "MONTAJE_AUDIO_NO_DISPONIBLE",
        motivo: T("simulacion.montajeAudioNoDisp", "montaje_audio no está disponible (ni en MDS ni en require)") };
    }
    var mus = (proyecto && proyecto.musica) || { temas: [] };
    var resultados = [];

    for (var i = 0; i < (mus.temas || []).length; i++) {
      var tema = mus.temas[i];
      if (!tema.montaje) {
        resultados.push({
          temaId: tema.id,
          temaNombre: tema.nombre || tema.id,
          ok: false,
          codigo: "SIN_MONTAJE",
          motivo: T("simulacion.sinMontaje", "El tema no tiene montaje (no se ha editado)")
        });
        continue;
      }
      var pl = MA.plan(tema.montaje);
      if (!pl.ok) {
        resultados.push({
          temaId: tema.id,
          temaNombre: tema.nombre || tema.id,
          ok: false,
          codigo: pl.codigo,
          motivo: pl.motivo
        });
        continue;
      }
      var comp = MA.comprobar(pl, tema.duracion);
      resultados.push({
        ok: true,
        temaId: tema.id,
        temaNombre: tema.nombre || tema.id,
        duracion: pl.duracion,
        duracionOriginal: tema.duracion,
        piezas: pl.piezas.length,
        energia: comp.energia,
        avisos: comp.avisos
      });
    }
    return { ok: true, resultados: resultados };
  }

  /* ------------------------------------------------------------------
   * Consolidar: resumen global + lista de reglas
   * ------------------------------------------------------------------ */

  function consolidar(validacionRes, energiaRes, proyecto) {
    var v = validacionRes && validacionRes.resultado;
    var e = energiaRes && energiaRes.resultados;

    /* Resumen global: el peor de los dos */
    var orden = { "compatible": 0, "adaptable": 1, "pendiente": 2,
                  "no_compatible": 3 };
    var vEstado = v && v.resumen ? orden[v.resumen] : 3;
    var eEstado = 0;
    if (e) {
      for (var i = 0; i < e.length; i++) {
        if (!e[i].ok) { eEstado = 3; break; }
        if (e[i].avisos && e[i].avisos.length) eEstado = Math.max(eEstado, 1);
      }
    }
    var global = Math.max(vEstado, eEstado);
    var globalTexto = Object.keys(orden).find(function (k) {
      return orden[k] === global;
    }) || "no_compatible";

    /* Lista unificada de reglas para explicación */
    var reglas = [];
    if (v && v.reglas) {
      v.reglas.forEach(function (r) {
        reglas.push({
          id: r.id, nombre: r.nombre, estado: r.estado,
          detalle: r.detalle, fuente: r.fuente,
          origen: "validacion"
        });
      });
    }
    if (e) {
      e.forEach(function (t) {
        if (t.avisos) {
          t.avisos.forEach(function (a) {
            reglas.push({
              id: a.codigo || "ENERGIA",
              nombre: T("simulacion.energia", "Energía: ") + (a.codigo || "regla"),
              estado: a.estado || "adaptable",
              detalle: a.motivo || a.mensaje || a,
              fuente: T("simulacion.analisisEnergia", "Análisis de energía (") + t.temaNombre + ")",
              origen: "energia"
            });
          });
        }
      });
    }

    return {
      global: globalTexto,
      reglas: reglas,
      validacion: v,
      energia: e,
      proyecto: {
        id: proyecto.id,
        nombre: proyecto.nombre,
        programa: proyecto.programa,
        duracion_comp: validacionRes && validacionRes.contexto
          ? validacionRes.contexto.duracion_comp : 0
      }
    };
  }

  /* ------------------------------------------------------------------
   * Punto de entrada principal
   * ------------------------------------------------------------------ */

  function simular(proyecto) {
    var v = ejecutarValidacion(proyecto);
    var e = ejecutarAnalisisEnergia(proyecto);
    var c = consolidar(v, e, proyecto);

    var resumenTempos = "";
    if (raiz.MDS && raiz.MDS.motores &&
        raiz.MDS.motores.validacion &&
        raiz.MDS.motores.validacion.resumenTempos) {
      resumenTempos = raiz.MDS.motores.validacion.resumenTempos(
        v && v.contexto ? v.contexto.relojes : []).texto;
    }

    return {
      ok: true,
      timestamp: new Date().toISOString(),
      simulacion: "TEST_MY_PROGRAM",
      resumen: c.global,
      resumenTempos: resumenTempos,
      reglas: c.reglas,
      energia: c.energia,
      validacion: c.validacion,
      proyecto: c.proyecto,
      nota: T("simulacion.determinista", "Simulación determinista. La IA, si hay, solo explica este resultado.")
    };
  }

  /* ------------------------------------------------------------------
   * Para la IA (orquestador J15): contexto compacto
   * ------------------------------------------------------------------ */

  function paraIA(proyecto) {
    var s = simular(proyecto);
    var lineas = [
      "TEST MY PROGRAM — " + (proyecto.nombre || "sin nombre"),
      "Programa: " + (proyecto.programa.temporada || "?") + " · " +
        (proyecto.programa.modalidad || "?") + " · " +
        (proyecto.programa.categoria || "?"),
      "Resumen: " + s.resumen.toUpperCase(),
      s.resumenTempos ? "Tempos: " + s.resumenTempos : "",
      "Reglas: " + s.reglas.filter(function (r) {
        return r.estado !== "compatible" && r.estado !== "no_aplica";
      }).map(function (r) {
        return "· " + r.id + " (" + r.estado + "): " + r.detalle;
      }).join("; ")
    ];
    return lineas.filter(function (x) { return x; }).join("\n");
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.simulacion = {
    simular: simular,
    paraIA: paraIA,
    construirContexto: construirContexto,
    ejecutarValidacion: ejecutarValidacion,
    ejecutarAnalisisEnergia: ejecutarAnalisisEnergia,
    consolidar: consolidar
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.simulacion;
  }
})(typeof window !== "undefined" ? window : this);