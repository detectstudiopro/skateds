/* Reglamento 2027 — SOLO DANZA (World Skate, "Solo Dance 2027", jul-2026).
 *
 * Honestidad de datos:
 *  - Free Dance 3:30 ±10 (Cadet/Youth/Junior/Senior) → confirmado.
 *  - Categorías menores: valores observados 2:30, 2:30 y 2:00 ±10 con
 *    bloques de 2/2/1 danzas obligatorias → mapeo categoría↔duración
 *    PENDIENTE DE CONFIRMACIÓN (valor candidato).
 *  - Duración de Style Dance (solo): no extraída → PENDIENTE, sin valor. */
(function () {
  var m = MDS.regl.base("2027");
  var FUENTE = "Solo Dance 2027 — Official Regulation Artistic (World Skate)";
  var FECHA = "2026-10-02";

  function conf(objetivo, tol) {
    return {
      objetivo_s: objetivo,
      tolerancia_s: tol,
      min_s: objetivo - tol,
      max_s: objetivo + tol,
      estado: "confirmado",
      fuente: FUENTE,
      fecha_verificacion: FECHA
    };
  }

  function pend(candidato, tol, observado) {
    return {
      valor_candidato_s: candidato,
      tolerancia_s: tol,
      estado: "pendiente_confirmacion",
      fuente: FUENTE,
      fecha_verificacion: FECHA,
      nota: "Valor observado en Solo Dance 2027: " + observado +
            ". Asignación por categoría pendiente de confirmación."
    };
  }

  m.modalidades.solo_danza = {
    id: "solo_danza",
    nombre: "Solo Dance",
    excluida: false,
    programas: {
      style_dance: {
        id: "style_dance",
        nombre: "Style Dance",
        estado: "pendiente",
        categorias_aplicables: ["Cadet", "Youth", "Junior", "Senior"],
        categorias_aplicables_estado: "confirmado",
        duracion: {},
        nota: "Duración del Style Dance (solo): pendiente de extracción " +
              "directa del PDF Solo Dance 2027. Sin dato no se valida."
      },
      free_dance: {
        id: "free_dance",
        nombre: "Free Dance",
        estado: "confirmado",
        duracion: {
          "Cadet": conf(210, 10),
          "Youth": conf(210, 10),
          "Junior": conf(210, 10),
          "Senior": conf(210, 10),
          "Espoir": pend(150, 10, "2:30 ±10 (2 danzas obligatorias)"),
          "Minis":  pend(150, 10, "2:30 ±10 (2 danzas obligatorias)"),
          "Tots":   pend(120, 10, "2:00 ±10 (1 danza obligatoria)")
        },
        nota: "Los tres valores de categorías menores (2:30, 2:30, 2:00) " +
              "están publicados; la asignación exacta por categoría queda " +
              "pendiente de confirmación sobre el PDF."
      }
    },
    requisitos_musicales: [
      "MUS-01", "MUS-02", "MUS-03", "MUS-04", "MUS-05", "MUS-07", "MUS-08"
    ],
    rhythmica: {
      pattern_dance_bpm_tolerancia: 2,
      pattern_dance_bpm_estado: "confirmado",
      pattern_dance_bpm_fuente: FUENTE,
      apertura_max_beats: 24,
      apertura_max_beats_estado: "confirmado"
    }
  };

  MDS.regl.pendiente(
    "2027",
    "Solo Dance: duración del Style Dance y mapeo de Free Dance en " +
    "categorías menores (Espoir/Minis/Tots) pendientes de confirmación " +
    "directa sobre el PDF Solo Dance 2027.",
    "https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html"
  );
})();
