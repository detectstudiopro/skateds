/* MusicDetectStudio — Memoria del proyecto (F13).
 *
 * Qué es: la memoria de CADA proyecto: qué se probó y por qué se
 * descartó. El mapa maestro lo define como «lo que hace que todo
 * lo anterior se pueda recordar»: cuando una composición se prueba
 * y se descarta, el POR QUÉ se queda escrito en el proyecto —
 * para que la próxima sesión (o el motor de IA, vía `paraIA()`)
 * no vuelva a probar el mismo callejón sin salida, y para que un
 * what-if (J8) tenga historia con la que comparar.
 *
 * Diseño, por coherencia con el resto del proyecto:
 *
 *   · VIVE EN EL PROYECTO (`proyecto.memoria`), no aparte: viaja
 *     con el JSON del proyecto (localStorage, importar/exportar y,
 *     desde J16, la copia del servidor) sin ninguna otra vía.
 *   · Append-only: registrar añade; NADA borra. Un descarte no es
 *     una borrado, es una entrada con acción "descarte" — igual
 *     que B8 («nunca destruir el original»).
 *   · Puro y funcional: `registrar()` NO muta el array que recibe,
 *     devuelve `{memoria, entrada}`. Así se prueba en node y se
 *     razona sin efectos ocultos (la misma razón de tempo.js).
 *   · Sin dependencias de navegador: corre en la app y en node.
 *
 * Acciones:
 *   prueba   — se probó algo (un fragmento, una duración, un tempo…)
 *   descarte — se descartó, con el motivo
 *   decision — se eligió algo, con el porqué
 *   nota     — contexto libre
 */
window.MDS = window.MDS || {};

MDS.memoria = (function () {
  var ACCIONES = ["prueba", "descarte", "decision", "nota"];
  var MAX_ENTRADAS = 500;   // techo: las más recientes, como
                             // MAX_MIS_PROYECTOS hace con proyectos
  var MAX_DETALLE = 1000;
  var MAX_MOTIVO = 2000;
  var MAX_CONTEXTO = 200;

  function acciones() {
    return ACCIONES.slice();
  }

  function texto(v) {
    return (v === null || v === undefined) ? "" :
      String(v).replace(/\s+/g, " ").trim();
  }

  /* Solo entradas con forma: un proyecto antiguo (o un JSON a
   * mano) puede traer cualquier cosa, y la memoria no debe
   * romperse ni pintar basura por ello. */
  function crear(memoria) {
    if (!Array.isArray(memoria)) return [];
    return memoria.filter(function (e) {
      return e && typeof e === "object" &&
        typeof e.id === "string" && e.id !== "" &&
        ACCIONES.indexOf(e.accion) >= 0 &&
        typeof e.detalle === "string" && e.detalle.trim() !== "";
    });
  }

  function validar(entrada) {
    if (!entrada || typeof entrada !== "object") {
      throw new Error(T("memoria.entradaInvalida", "entrada de memoria no válida: debe ser un objeto"));
    }
    var accion = texto(entrada.accion).toLowerCase();
    if (ACCIONES.indexOf(accion) < 0) {
      throw new Error(T("memoria.accionDesconocida", "acción desconocida: usa ") + ACCIONES.join(", "));
    }
    var detalle = texto(entrada.detalle);
    var motivo = texto(entrada.motivo);
    var contexto = texto(entrada.contexto);
    if (!detalle) {
      throw new Error(T("memoria.detalleVacio", "el detalle no puede estar vacío"));
    }
    if (detalle.length > MAX_DETALLE) {
      throw new Error(T("memoria.detalleLargo", "detalle demasiado largo (máx. ") +
                      MAX_DETALLE + T("memoria.caracteres", " caracteres)"));
    }
    if (motivo.length > MAX_MOTIVO) {
      throw new Error(T("memoria.motivoLargo", "motivo demasiado largo (máx. ") +
                      MAX_MOTIVO + T("memoria.caracteres", " caracteres)"));
    }
    if (contexto.length > MAX_CONTEXTO) {
      throw new Error(T("memoria.contextoLargo", "contexto demasiado largo (máx. ") +
                      MAX_CONTEXTO + T("memoria.caracteres", " caracteres)"));
    }
    return { accion: accion, detalle: detalle,
             motivo: motivo, contexto: contexto };
  }

  /* Registra una entrada. No muta: devuelve la memoria nueva y la
   * entrada tal como se guardó (con id y fecha ISO). */
  function registrar(memoria, entrada) {
    var limpia = crear(memoria);
    var e = validar(entrada);
    e.id = "m" + Date.now().toString(36) +
           Math.random().toString(36).slice(2, 7);
    e.fecha = new Date().toISOString();
    limpia.push(e);
    if (limpia.length > MAX_ENTRADAS) {
      /* Techo alcanzado: se quedan las más recientes. La memoria
       * es para no repetir callejones, no un archivo infinito. */
      limpia = limpia.slice(limpia.length - MAX_ENTRADAS);
    }
    return { memoria: limpia, entrada: e };
  }

  /* Lectura con filtros. `limite` y `desde` se aplican al final:
   * se devuelven las ÚLTIMAS entradas (la memoria se lee de abajo
   * arriba: lo último es lo más relevante). */
  function historial(memoria, filtro) {
    filtro = filtro || {};
    var out = crear(memoria);
    if (filtro.accion && ACCIONES.indexOf(filtro.accion) >= 0) {
      out = out.filter(function (e) { return e.accion === filtro.accion; });
    }
    if (filtro.texto) {
      var t = texto(filtro.texto).toLowerCase();
      if (t) {
        out = out.filter(function (e) {
          var todo = (e.detalle + " " + (e.motivo || "") + " " +
                      (e.contexto || "")).toLowerCase();
          return todo.indexOf(t) >= 0;
        });
      }
    }
    if (filtro.desde) {
      /* fechas ISO: se comparan como texto, que ordena igual */
      var d = String(filtro.desde);
      out = out.filter(function (e) { return (e.fecha || "") >= d; });
    }
    if (typeof filtro.limite === "number" && filtro.limite > 0) {
      out = out.slice(-Math.floor(filtro.limite));
    }
    return out;
  }

  function conteos(memoria) {
    var c = { total: 0 };
    ACCIONES.forEach(function (a) { c[a] = 0; });
    crear(memoria).forEach(function (e) {
      c[e.accion] += 1;
      c.total += 1;
    });
    return c;
  }

  function ultimas(memoria, n) {
    var todas = crear(memoria);
    var cuantas = typeof n === "number" && n > 0 ? Math.floor(n) : 10;
    return todas.slice(-cuantas);
  }

  /* Lo que se le cuenta a la IA (orquestador, J15) cuando pregunta
   * por el proyecto: compacto, cronológico, con el porqué. */
  function paraIA(memoria, limite) {
    var ult = ultimas(memoria, typeof limite === "number" ? limite : 20);
    if (!ult.length) return "";
    return ult.map(function (e) {
      var linea = "· [" + String(e.fecha || "?").slice(0, 10) + "] " +
                  e.accion.toUpperCase() + ": " + e.detalle;
      if (e.motivo) linea += T("memoria.porQue", " — por qué: ") + e.motivo;
      if (e.contexto) linea += " (" + e.contexto + ")";
      return linea;
    }).join("\n");
  }

  return {
    acciones: acciones,
    crear: crear,
    validar: validar,
    registrar: registrar,
    historial: historial,
    conteos: conteos,
    ultimas: ultimas,
    paraIA: paraIA,
    MAX_ENTRADAS: MAX_ENTRADAS
  };
})();
