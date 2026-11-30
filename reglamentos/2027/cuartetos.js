/* Reglamento 2027 — CUARTETOS (World Skate, "Quartets 2027", jul-2026).
 * Datos extraídos del PDF oficial. Nada inventado.
 * Los "eventos" actúan aquí de categoría (no usan la lista de edad). */
(function () {
  var m = MDS.regl.base("2027");
  var FUENTE = "Quartets 2027 — Official Regulation Artistic (World Skate)";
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

  m.modalidades.cuartetos = {
    id: "cuartetos",
    nombre: "Cuartetos",
    excluida: false,
    usa_categorias_propias: true,
    categorias: ["Quartet", "Junior Quartet", "Cadet Quartet"],
    categorias_estado: "confirmado",
    programas: {
      unico: {
        id: "unico",
        nombre: "Programa",
        estado: "confirmado",
        duracion: {
          "Quartet":       d(195, 10),
          "Junior Quartet": d(195, 10),
          "Cadet Quartet":  d(180, 10)
        }
      }
    },
    requisitos_musicales: [
      "MUS-02", "MUS-04", "MUS-05", "MUS-06"
    ],
    rhythmica: {
      retraso_musica_max_s: 15,
      retraso_musica_estado: "confirmado",
      eleccion_musica:
        "Sin restricciones en la elección de música, pero el patinaje " +
        "debe ir en sintonía con la música elegida (Quartets 2027 §3.1)."
    },
    nota: "«Time starts with the first movement»; hasta 15 s de música " +
          "antes del primer movimiento (deducción 0,5 si se excede)."
  };
})();
