/* MusicDetectStudio — Choreography Engine.
 * Timeline musical + propuestas de posiciones de elementos ancladas a
 * cambios musicales REALES (frases, silencios, energía).
 * La IA (si se configura) propone; el motor determinista garantiza que
 * SIEMPRE haya propuestas. El usuario acepta o mueve. */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.coreografia = (function () {

  function txt(s) {
    s = Math.max(0, s);
    var m = Math.floor(s / 60), r = Math.floor(s % 60);
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  /* Marcadores de la composición: offsets globales de cambios musicales. */
  function marcadores(comp, analisisPorTema) {
    var offs = MDS.motores.composicion.offsets(comp);
    var out = [];
    offs.forEach(function (o) {
      var an = analisisPorTema[o.temaId];
      if (!an) return;
      var base = o.offset_inicio - o.inicio_local;
      (an.puntos_corte || []).forEach(function (p) {
        var t = base + p.t;
        if (t >= o.offset_inicio - 0.01 && t <= o.offset_fin + 0.01) {
          out.push({ t: +t.toFixed(2), tipo: p.tipo, razon: p.razon,
                     tema: o.temaNombre });
        }
      });
      (an.cambios || []).forEach(function (c) {
        var t = base + c.t;
        if (t >= o.offset_inicio - 0.01 && t <= o.offset_fin + 0.01) {
          out.push({ t: +t.toFixed(2), tipo: "energia",
                     razon: T("coreo.laEnergia", "la energía ") + (c.dir === "sube" ? T("coreo.laEnergia", "sube") : T("coreo.laEnergia", "baja")) +
                            " (Δ" + c.magnitud + ")",
                     tema: o.temaNombre });
        }
      });
    });
    // energía máxima global (candidata a clímax)
    var mejor = null;
    offs.forEach(function (o) {
      var an = analisisPorTema[o.temaId];
      if (!an || !an.estructura) return;
      an.estructura.forEach(function (seg) {
        if (!mejor || seg.energia_media > mejor.e) {
          mejor = { e: seg.energia_media,
                    t: o.offset_inicio - o.inicio_local + seg.inicio };
        }
      });
    });
    if (mejor) {
      out.push({ t: +mejor.t.toFixed(2), tipo: "pico",
                 razon: "sección de máxima energía de la composición",
                 tema: "" });
    }
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  /* Propuestas deterministas por tipo de elemento. */
  function proponer(comp, analisisPorTema, durTotal, existentes) {
    var marc = marcadores(comp, analisisPorTema);
    var props = [];

    function masCerca(t, durMin) {
      var cands = marc.filter(function (m) {
        return m.t + (durMin || 0) <= durTotal + 0.1;
      });
      if (!cands.length) return { t: Math.min(4, durTotal), razon: "inicio (sin marcadores)" };
      return cands.reduce(function (a, b) {
        return Math.abs(b.t - t) <= Math.abs(a.t - t) ? b : a;
      });
    }

    // 1) Clímax → pico de energía
    var pico = marc.filter(function (m) { return m.tipo === "pico"; })[0] ||
               masCerca(durTotal * 0.75);
    props.push({
      id: "prop-climax", tipo: "Clímax",
      t: Math.max(0, Math.min(durTotal - 10, pico.t - 3)),
      dur: 10,
      razon: "cerca de " + pico.razon,
      base: "reglas"
    });

    // 2) Transiciones → cambios de energía
    marc.filter(function (m) { return m.tipo === "energia" || m.tipo === "estructura"; })
      .slice(0, 4).forEach(function (m, i) {
        props.push({
          id: "prop-trans-" + i, tipo: "Transición",
          t: Math.max(0, m.t - 1), dur: 6,
          razon: "en " + txt(m.t) + ": " + m.razon,
          base: "reglas"
        });
      });

    // 3) Traveling → huecos largos entre marcadores
    for (var i = 1; i < marc.length; i++) {
      var hueco = marc[i].t - marc[i - 1].t;
      if (hueco >= 8) {
        props.push({
          id: "prop-travel-" + i, tipo: "Traveling",
          t: marc[i - 1].t + 1, dur: Math.min(15, Math.floor(hueco - 2)),
          razon: "bloque musical continuo de " + Math.floor(hueco) + " s " +
                 "entre cambios (" + txt(marc[i - 1].t) + "–" + txt(marc[i].t) + ")",
          base: "reglas"
        });
        break;
      }
    }

    // 4) Final → última frase antes del cierre
    var fin = marc.length
      ? marc[marc.length - 1]
      : { t: Math.max(0, durTotal - 12), razon: "cierre de la composición" };
    props.push({
      id: "prop-final", tipo: "Final",
      t: Math.max(0, Math.min(durTotal - 5, fin.t)),
      dur: 5,
      razon: "en " + txt(fin.t) + ": " + fin.razon,
      base: "reglas"
    });

    // 5) Inicio
    props.push({
      id: "prop-inicio", tipo: "Inicio",
      t: 0, dur: 4,
      razon: "comienzo de la música",
      base: "reglas"
    });

    // deduplicar contra ya existentes
    var usados = (existentes || []).map(function (e) {
      return e.tipo + "@" + Math.round(e.inicio_s);
    });
    return props.filter(function (p) {
      return usados.indexOf(p.tipo + "@" + Math.round(p.t)) < 0;
    });
  }

  function añadirElemento(proy, datos) {
    proy.coreografia.elementos.push({
      tipo: datos.tipo,
      inicio_s: +datos.inicio_s.toFixed(2),
      dur_s: +datos.dur_s.toFixed(2),
      origen: datos.origen || "manual",   // manual | propuesta
      nota: datos.nota || ""
    });
    proy.coreografia.elementos.sort(function (a, b) {
      return a.inicio_s - b.inicio_s;
    });
  }

  function timeline(proy) {
    var filas = [];
    filas.push({ t: 0, texto: T("coreo.inicioSalida", "Inicio — salida de la música"), tipo: "Inicio" });
    proy.coreografia.elementos.forEach(function (e) {
      filas.push({
        t: e.inicio_s,
        texto: e.tipo + (e.dur_s ? " (" + e.dur_s + " s)" : "") +
               (e.origen === "propuesta" ? " · propuesta aceptada" : ""),
        tipo: e.tipo,
        fin: e.inicio_s + (e.dur_s || 0)
      });
    });
    var dur = MDS.motores.composicion.duracion(proy.composicion);
    if (dur > 0) filas.push({ t: dur, texto: "Final", tipo: "Final" });
    filas.sort(function (a, b) { return a.t - b.t; });
    return filas;
  }

  return {
    marcadores: marcadores,
    proponer: proponer,
    añadirElemento: añadirElemento,
    timeline: timeline,
    txt: txt
  };
})();
