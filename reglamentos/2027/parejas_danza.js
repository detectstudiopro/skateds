/* Reglamento 2027 — PAREJAS DANZA (World Skate, "Dance 2027", jul-2026).
 *
 * Honestidad de datos:
 *  - Style Dance 3:00 ±10 → confirmado (valor único en el documento,
 *    para las categorías con style dance: Cadet/Youth/Junior/Senior).
 *  - Free Dance → el documento da varios valores (3:50, 3:30, 3:00,
 *    2:45, 2:30 ±10) pero el MAPEO exacto categoría↔duración requiere
 *    releer el PDF por bloques: queda como PENDIENTE DE CONFIRMACIÓN,
 *    con valor candidato. El motor mostrará ⚠ en vez de validar en duro. */
(function () {
  var m = MDS.regl.base("2027");
  var FUENTE = "Dance 2027 — Official Regulation Artistic (World Skate)";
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
      nota: "Valor observado en Dance 2027: " + observado +
            ". Asignación por categoría pendiente de confirmación."
    };
  }

  m.modalidades.parejas_danza = {
    id: "parejas_danza",
    nombre: "Parejas Danza",
    excluida: false,
    programas: {
      style_dance: {
        id: "style_dance",
        nombre: "Style Dance",
        estado: "confirmado",
        categorias_aplicables: ["Cadet", "Youth", "Junior", "Senior"],
        categorias_aplicables_estado: "confirmado",
        categorias_aplicables_nota:
          "Dance 2027: «one style dance and one free dance for Cadet, " +
          "Youth, Junior and Senior; compulsory dances and free dance for " +
          "the other categories».",
        duracion: {
          "Cadet": conf(180, 10),
          "Youth": conf(180, 10),
          "Junior": conf(180, 10),
          "Senior": conf(180, 10)
        }
      },
      free_dance: {
        id: "free_dance",
        nombre: "Free Dance",
        estado: "pendiente_confirmacion",
        valores_observados_s: [230, 210, 180, 165, 150],
        valores_observados_txt:
          "3:50, 3:30, 3:00, 2:45 y 2:30 minutos (todos ±10 s).",
        duracion: {
          "Senior": pend(230, 10, "3:50 ±10"),
          "Junior": pend(230, 10, "3:50 ±10"),
          "Cadet":  pend(210, 10, "3:30 ±10"),
          "Youth":  pend(210, 10, "3:30 ±10"),
          "Espoir": pend(180, 10, "3:00 ±10 (2 danzas obligatorias)"),
          "Minis":  pend(165, 10, "2:45 ±10 (2 danzas obligatorias)"),
          "Tots":   pend(150, 10, "2:30 ±10 (1 danza obligatoria)")
        }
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
      apertura_max_beats_estado: "confirmado",
      tema_anual: {
        estado: "pendiente",
        nota: "El tema anual del Style Dance y el ritmo exigido para el " +
              "Pattern Dance Sequence figuran en el Requirements Document " +
              "2027, pendiente de localizar."
      }
    }
  };

  MDS.regl.pendiente(
    "2027",
    "Parejas Danza: mapeo exacto categoría → duración del Free Dance " +
    "pendiente de confirmación directa sobre el PDF Dance 2027 " +
    "(valores oficiales: 3:50, 3:30, 3:00, 2:45, 2:30 ±10 s).",
    "https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html"
  );
})();
