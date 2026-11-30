/* Reglamento 2027 — LIBRE (World Skate, "Free 2027", jul-2026).
 * Datos extraídos del PDF oficial. Nada inventado. */
(function () {
  var m = MDS.regl.base("2027");
  var FUENTE = "Free 2027 — Official Regulation Artistic (World Skate)";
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

  m.modalidades.libre = {
    id: "libre",
    nombre: "Libre",
    excluida: false,
    programas: {
      corto: {
        id: "corto",
        nombre: "Programa corto",
        estado: "confirmado",
        no_aplica: ["Minis", "Tots"],
        no_aplica_nota:
          "Free 2027 lista corto solo para Junior/Senior, Cadet/Youth y " +
          "Espoir; Minis y Tots compiten únicamente en programa largo.",
        duracion: {
          "Junior": d(165, 5),
          "Senior": d(165, 5),
          "Cadet":  d(150, 5),
          "Youth":  d(150, 5),
          "Espoir": d(120, 5)
        }
      },
      largo: {
        id: "largo",
        nombre: "Programa largo",
        estado: "confirmado",
        duracion: {
          "Youth":  d(240, 10),
          "Junior": d(240, 10),
          "Senior": d(240, 10),
          "Cadet":  d(210, 10),
          "Espoir": d(195, 10),
          "Minis":  d(165, 10),
          "Tots":   d(150, 10)
        }
      }
    },
    requisitos_musicales: [
      "MUS-01", "MUS-02", "MUS-03", "MUS-04", "MUS-05"
    ]
  };
})();
