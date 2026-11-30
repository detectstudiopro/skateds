/* Reglamento 2027 — PAL / Inline (World Skate, "Inline 2027", jul-2026).
 * Duraciones extraídas del texto oficial (§2 FREE SKATING):
 *   "Junior and Senior   2:45 minutes +/- 5 seconds."
 *   "Cadet and Youth     2:30 minutes +/- 5 seconds."
 *   "Junior and senior ladies  4:00 minutes +/- 10 seconds."
 *   "Junior and senior men     4:00 minutes +/- 10 seconds."
 *   "Youth  3:30 minutes +/- 10 seconds." … "Tots  2:00 minutes +/- 10 seconds."
 * Nada inventado: si la fuente no da un valor, queda pendiente. */
(function () {
  var m = MDS.regl.base("2027");
  var FUENTE = "Inline 2027 — Official Regulation Artistic (World Skate), §2 Free Skating";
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

  m.modalidades.pal = {
    id: "pal",
    nombre: "PAL (Patinaje artístico en línea)",
    excluida: false,
    programas: {
      corto: {
        id: "corto",
        nombre: "Programa corto",
        estado: "confirmado",
        duracion: {
          "Junior": d(165, 5),   // 2:45 ±5
          "Senior": d(165, 5),   // 2:45 ±5
          "Cadet":  d(150, 5),   // 2:30 ±5
          "Youth":  d(150, 5)    // 2:30 ±5
        },
        nota: "El reglamento de Inline 2027 solo define programa corto para " +
              "Junior/Senior y Cadet/Youth; para Minis y Tots no hay dato."
      },
      largo: {
        id: "largo",
        nombre: "Programa largo",
        estado: "confirmado",
        duracion: {
          "Senior": d(240, 10),  // 4:00 ±10
          "Junior": d(240, 10),  // 4:00 ±10
          "Youth":  d(210, 10),  // 3:30 ±10
          "Cadet":  d(210, 10),  // 3:30 ±10
          "Espoir": d(180, 10),  // 3:00 ±10
          "Minis":  d(150, 10),  // 2:30 ±10
          "Tots":   d(120, 10)   // 2:00 ±10
        }
      }
    },
    requisitos_musicales: ["MUS-01", "MUS-02", "MUS-03", "MUS-04"],
    nota_musical: "Inline 2027 §2: el warm-up se contabiliza con el tiempo de " +
      "patinaje si el tiempo lo permite, más dos minutos."
  };
})();