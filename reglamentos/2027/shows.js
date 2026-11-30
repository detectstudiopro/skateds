/* Reglamento 2027 — SHOWS y PRECISION (World Skate, "Show 2027" y
 * "Precision 2027", jul-2026). Datos extraídos de los PDFs oficiales.
 *
 * Nota sobre el retraso de música: Show 2027 fija 15 s antes del primer
 * movimiento (deducción 0,5); General 2027 §3.10 indica 10 s "para todas
 * las disciplinas". Se registra el valor de la disciplina + la nota de
 * convivencia para verificación con la federación. */
(function () {
  var m = MDS.regl.base("2027");
  var FS = "Show 2027 — Official Regulation Artistic (World Skate)";
  var FP = "Precision 2027 — Official Regulation Artistic (World Skate)";
  var FECHA = "2026-10-02";

  function rango(ini, fin, tol, fuente) {
    return {
      objetivo_min_s: ini,
      objetivo_max_s: fin,
      tolerancia_s: tol,
      min_s: ini - tol,
      max_s: fin + tol,
      estado: "confirmado",
      fuente: fuente,
      fecha_verificacion: FECHA
    };
  }

  function d(objetivo, tol, fuente) {
    return {
      objetivo_s: objetivo,
      tolerancia_s: tol,
      min_s: objetivo - tol,
      max_s: objetivo + tol,
      estado: "confirmado",
      fuente: fuente,
      fecha_verificacion: FECHA
    };
  }

  m.modalidades.show = {
    id: "show",
    nombre: "Shows",
    excluida: false,
    usa_categorias_propias: true,
    categorias: ["Grupo Grande (16–30)", "Grupo Pequeño (6–12)", "Grupo Junior (8–16)"],
    categorias_estado: "confirmado",
    programas: {
      unico: {
        id: "unico",
        nombre: "Programa",
        estado: "confirmado",
        duracion: {
          "Grupo Grande (16–30)":    rango(270, 300, 10, FS),
          "Grupo Pequeño (6–12)":    rango(270, 300, 10, FS),
          "Grupo Junior (8–16)":     rango(210, 240, 10, FS)
        }
      }
    },
    requisitos_musicales: [
      "MUS-02", "MUS-04", "MUS-05", "MUS-06"
    ],
    rhythmica: {
      retraso_musica_max_s: 15,
      retraso_musica_estado: "confirmado",
      coreografia_inicio_max_s: 15,
      coreografia_inicio_estado: "confirmado",
      coreografia_inicio_nota:
        "«Choreography must commence within 15 seconds after the music " +
        "has started» (Show 2027).",
      eleccion_musica:
        "Sin restricciones en la elección de música, pero el patinaje " +
        "debe ir en sintonía con la música elegida.",
      descripcion_25_palabras: true
    }
  };

  m.modalidades.precision = {
    id: "precision",
    // El nombre oficial de la modalidad es «Precisión». El «(Línea)» se le
    // había puesto aquí para diferenciarla de PAL, pero confunde: PAL ya es
    // el patinaje en línea y lo dice en su propio nombre. El reglamento no
    // llama a esta modalidad «(Línea)», así que no se le añade.
    nombre: "Precisión",
    excluida: false,
    usa_categorias_propias: true,
    categorias: ["Senior Precision", "Junior Precision"],
    categorias_estado: "confirmado",
    programas: {
      unico: {
        id: "unico",
        nombre: "Programa",
        estado: "confirmado",
        duracion: {
          "Senior Precision": d(285, 10, FP),
          "Junior Precision": d(270, 10, FP)
        }
      }
    },
    requisitos_musicales: [
      "MUS-01", "MUS-02", "MUS-03", "MUS-04", "MUS-05"
    ],
    nota: "A Senior Precision program is 4:45 ±10; Junior 4:30 ±10 (Precision 2027 §2.2)."
  };
})();
