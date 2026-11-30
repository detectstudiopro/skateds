/* Reglamento 2027 — PAREJAS ARTÍSTICAS (World Skate, "Pairs 2027", jul-2026).
 * Datos extraídos del PDF oficial. Nada inventado. */
(function () {
  var m = MDS.regl.base("2027");
  var FUENTE = "Pairs 2027 — Official Regulation Artistic (World Skate)";
  var FECHA = "2026-10-02";

  function d(objetivo, tol) {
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

  m.modalidades.parejas = {
    id: "parejas",
    nombre: "Parejas Artísticas",
    excluida: false,
    programas: {
      corto: {
        id: "corto",
        nombre: "Programa corto",
        estado: "confirmado",
        no_aplica: ["Minis", "Tots"],
        no_aplica_nota:
          "Pairs 2027: «short program and a long program EXCEPT for Minis and Tots».",
        duracion: {
          "Junior": d(180, 5),
          "Senior": d(180, 5),
          "Cadet":  d(150, 5),
          "Youth":  d(150, 5),
          "Espoir": d(135, 5)
        }
      },
      largo: {
        id: "largo",
        nombre: "Programa largo",
        estado: "confirmado",
        duracion: {
          "Junior": d(270, 10),
          "Senior": d(270, 10),
          "Youth":  d(240, 10),
          "Cadet":  d(225, 10),
          "Espoir": d(180, 10),
          "Minis":  d(150, 10),
          "Tots":   d(120, 10)
        }
      }
    },
    requisitos_musicales: [
      "MUS-01", "MUS-02", "MUS-03", "MUS-04", "MUS-05"
    ],
    nota: "El documento completo incluye elementos técnicos por programa; " +
          "MusicDetectStudio solo consume lo musical (duración y reglas de música).",
    nota_clave: "reglamento.etqParejasNota"
  };
})();
