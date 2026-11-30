/* MusicDetectStudio — Versiones de montaje.
 *
 * «Original», «Montaje 1», «Montaje competición», «Montaje entrenamiento»…
 *
 * ===========================================================================
 * POR QUÉ NO SON CUATRO COPIAS DEL MP3
 * ===========================================================================
 *
 * Porque el montaje no es el audio: es la lista de operaciones. Las cuatro
 * versiones comparten el MISMO `fuente` (el MP3 original, que no se toca) y
 * cada una tiene su propia lista de operaciones. Cuatro montajes de una
 * canción de 4 minutos pesan unos 2 KB juntos, no 40 MB.
 *
 * Eso tiene una consecuencia buena y una mala:
 *
 *   · buena: crear una versión es instantáneo y no consume memoria
 *   · mala: NO se puedeAudio audio de cada versión por separado. Cuando
 *     hace falta oír una versión, se EXTRAE del original en ese momento.
 *     Aquí se deja el sitio hecho (`extraer`) y se explica qué hay que hacer,
 *     pero no se extrae: hacerlo exige decodificar MP3 y mezclar, que es lo
 *     que hace `exportacion.js` al final. Mentir aquí sería fácil y Rompería el
 *     «el original no se toca» en cuanto alguien guardara el resultado.
 *
 * ===========================================================================
 * CÓMO SE GUARDA UNA VERSIÓN
 * ===========================================================================
 *
 * Guardando el objeto `montaje` entero, que ya lleva su registro de
 * operaciones. Cambiar de versión es cambiar de puntero, no reconstruir nada.
 * Y volver a una versión anterior es volver a leer su registro: se recuperan
 * todas sus operaciones intactas.
 *
 * ===========================================================================
 * COMPARAR DOS VERSIONES
 * ===========================================================================
 *
 * `comparar` no compara operaciones sino RESULTADOS: duración, número de
 * trozos, dónde empiezan. Dos versiones hechas con operaciones distintas
 * pueden sonar igual, y eso es lo que interesa saber. Y devuelve la lista de
 * diferencias con las posiciones, para poder dibujar en qué se diferencian.
 */
"use strict";

(function (raiz) {

  /* Los textos que ve una persona salen por T() cuando hay i18n; en Node (las
   * pruebas) no la hay y se devuelve el texto en español, que es lo estable. */
  function txt(codigo, clave, reserva, vars) {
    try {
      if (typeof T === "function") return T(clave, vars, reserva);
    } catch (e) { /* sin i18n: la reserva */ }
    return reserva;
  }
  "use strict";

  function n(v, d) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (d === undefined ? 0 : d);
  }

  function redondear(x, d) {
    var f = Math.pow(10, d === undefined ? 3 : d);
    return Math.round(x * f) / f;
  }

  function id() {
    return "v" + Math.random().toString(36).slice(2, 9);
  }

  function modulo(nombre) {
    var r = typeof window !== "undefined" ? window : global;
    if (r.MDS && r.MDS.motores && r.MDS.motores[nombre]) return r.MDS.motores[nombre];
    if (r.motores && r.motores[nombre]) return r.motores[nombre];
    try { return require("./" + nombre + ".js"); } catch (e) { return null; }
  }

  /* =========================================================================
   * La colección de versiones
   *
   * Todas comparten `fuente`. Se guarda UNA sola vez, no en cada versión: si
   * cada versión guardara su propia referencia al original, un cambio de
   * nombre del fichero se propagaría a todas por separado y se desincronizarían.
   *
   * ========================================================================= */

  function coleccion(fuente, opciones) {
    if (!fuente || !(n(fuente.duracion) > 0)) {
      return { ok: false, motivo: txt("VER_FUENTE_DUR", "version.fuenteSinDuracion", "La fuente no tiene duración: no hay nada que montar.") };
    }
    var M = modulo("montaje");
    if (!M) return { ok: false, motivo: txt("VER_FALTA_MOTOR", "version.faltaMotorMontaje", "Falta el motor de montaje.") };

    var original = M.crear({
      fuenteId: fuente.id,
      nombre: fuente.nombre,
      duracion: n(fuente.duracion)
    });
    if (!original.valido) return { ok: false, motivo: original.error };

    var col = {
      v: 1,
      fuente: { id: fuente.id || id(), nombre: fuente.nombre,
                duracion: n(fuente.duracion) },
      versiones: [],
      activa: null,
      /* Todo lo que cuelga del montaje pero no es edición: marcadores,
       * secciones, configuración. Va aquí y no en cada versión, porque son
       * del PROYECTO, no de una versión concreta. Si cada versión llevara sus
       * propios marcadores, cambiar de versión los perdería de la vista, que
       * es justo cuando más se necesitan. */
      compartidos: { marcadores: [], secciones: [], config: {} }
    };
    var v0 = crearVersion(col, { nombre: "Original", montaje: original });
    col.versiones.push(v0);
    col.activa = v0.id;
    return { ok: true, coleccion: col };
  }

  /* =========================================================================
   * Una versión
   * ========================================================================= */

  function crearVersion(col, datos) {
    var M = modulo("montaje");
    var d = datos || {};
    var montaje = d.montaje;
    if (!montaje) {
      /* Una versión que nace de otra: parte de su montaje, no del original. */
      var base = obtener(col, d.desde);
      if (!base) {
        montaje = M.crear({
          fuenteId: col.fuente.id, nombre: col.fuente.nombre,
          duracion: col.fuente.duracion
        });
      } else {
        montaje = M.clonar(base.montaje);
      }
    }
    var v = {
      id: d.id || id(),
      nombre: (d.nombre || "Montaje").toString().slice(0, 60),
      modo: d.modo || "competicion",
      montaje: montaje,
      creada: new Date().toISOString(),
      nota: (d.nota || "").toString().slice(0, 500)
    };
    return v;
  }

  function anadir(col, datos) {
    if (!col || !Array.isArray(col.versiones)) {
      return { ok: false, motivo: txt("VER_COLECCION", "version.coleccionInvalida", "La colección de versiones no es válida.") };
    }
    var v = crearVersion(col, datos);
    col.versiones.push(v);
    if (!col.activa) col.activa = v.id;
    return { ok: true, version: v, total: col.versiones.length };
  }

  function obtener(col, idVersion) {
    if (!col || !Array.isArray(col.versiones)) return null;
    for (var i = 0; i < col.versiones.length; i++) {
      if (col.versiones[i].id === idVersion) return col.versiones[i];
    }
    return null;
  }

  function activa(col) {
    return obtener(col, col ? col.activa : null);
  }

  function cambiar(col, idVersion) {
    var v = obtener(col, idVersion);
    if (!v) return { ok: false, motivo: txt("VER_SIN_ID", "version.sinIdentificador", "No hay ninguna versión con ese identificador.") };
    col.activa = idVersion;
    return { ok: true, version: v, estado: modulo("montaje").estado(v.montaje) };
  }

  function renombrar(col, idVersion, nombre) {
    var v = obtener(col, idVersion);
    if (!v) return { ok: false, motivo: txt("VER_NO_EXISTE", "version.noExiste", "No existe esa versión.") };
    v.nombre = (nombre || "").toString().slice(0, 60);
    return { ok: true, version: v };
  }

  function quitar(col, idVersion) {
    if (!col || !Array.isArray(col.versiones)) return false;
    if (col.versiones.length <= 1) return false;   /* siempre queda una */
    var antes = col.versiones.length;
    col.versiones = col.versiones.filter(function (v) { return v.id !== idVersion; });
    if (col.versiones.length === antes) return false;
    if (col.activa === idVersion) col.activa = col.versiones[0].id;
    return true;
  }

  function conModo(col, idVersion, modo) {
    if (modo !== "competicion" && modo !== "entrenamiento") {
      return { ok: false, motivo: txt("VER_MODO", "version.modoInvalido", "El modo solo puede ser «competicion» o «entrenamiento».") };
    }
    var v = obtener(col, idVersion);
    if (!v) return { ok: false, motivo: txt("VER_NO_EXISTE", "version.noExiste", "No existe esa versión.") };
    v.modo = modo;
    v.montaje.config.modo = modo;
    return { ok: true, version: v };
  }

  /* =========================================================================
   * Comparar
   * ========================================================================= */

  function comparar(col, idA, idB) {
    var M = modulo("montaje");
    var a = obtener(col, idA), b = obtener(col, idB);
    if (!a || !b) {
      return { ok: false, motivo: txt("VER_COMPARAR", "version.faltaComparar", "Falta alguna de las dos versiones a comparar.") };
    }
    var base = M.comparar(a.montaje, b.montaje);
    var dif = [];
    if (a.nombre !== b.nombre) dif.push({ tipo: "nombre", a: a.nombre, b: b.nombre });
    if (a.modo !== b.modo) dif.push({ tipo: "modo", a: a.modo, b: b.modo });

    var difBase = base.diferencias.map(function (d) {
      if (d.tipo === "posiciones") {
        return {
          tipo: "posiciones", a: d.a, b: d.b, delta: d.delta,
          /* Dónde se separan, para poder dibujar. */
          puntos: (d.muestra || []).map(function (x) {
            return { t: x.t0a, t0b: x.t0b, inia: x.inia, inib: x.inib };
          })
        };
      }
      return d;
    });

    /* Los cortes de cada versión, para poder enseñar «dónde corta esta y no
     * la otra». */
    var cortesDe = function (v) {
      var e = M.estado(v.montaje);
      return e.fragmentos.filter(function (f) {
        return f.ini > 0.001;
      }).map(function (f) {
        return { ini: redondear(f.ini, 2), largo: redondear(f.fin - f.ini, 2) };
      });
    };

    return {
      ok: true,
      iguales: base.iguales && dif.length === 0,
      versiones: { a: { id: a.id, nombre: a.nombre, modo: a.modo },
                   b: { id: b.id, nombre: b.nombre, modo: b.modo } },
      duracion: { a: redondear(base.duracionA, 3), b: redondear(base.duracionB, 3),
                  delta: redondear(base.duracionB - base.duracionA, 3) },
      trozos: { a: base.fragmentosA, b: base.fragmentosB },
      cortes: { a: cortesDe(a), b: cortesDe(b) },
      operaciones: { a: base.operacionesA, b: base.operacionesB },
      diferencias: dif.concat(difBase)
    };
  }

  /* =========================================================================
   * Serialización
   *
   * El ORIGINAL se guarda una vez. Cada versión guarda solo su montaje, que ya
   * lleva su lista de operaciones.
   * ========================================================================= */

  function serializar(col) {
    var M = modulo("montaje");
    return {
      v: 1,
      fuente: col.fuente,
      activa: col.activa,
      versiones: col.versiones.map(function (v) {
        return {
          id: v.id, nombre: v.nombre, modo: v.modo,
          creada: v.creada, nota: v.nota,
          montaje: M.serializar(v.montaje)
        };
      }),
      compartidos: col.compartidos
    };
  }

  function deserializar(d) {
    var M = modulo("montaje");
    if (!d || !d.fuente || !(n(d.fuente.duracion) > 0)) {
      return { ok: false, motivo: txt("VER_GUARD_FUENTE", "version.guardadoSinFuente", "El guardado no tiene fuente válida.") };
    }
    var col = {
      v: 1,
      fuente: d.fuente,
      versiones: [],
      activa: null,
      compartidos: d.compartidos || { marcadores: [], secciones: [], config: {} }
    };
    (Array.isArray(d.versiones) ? d.versiones : []).forEach(function (v) {
      if (!v || !v.montaje) return;
      var m = M.deserializar(v.montaje);
      if (!m) return;   /* una versión corrupta no tira el resto */
      col.versiones.push({
        id: v.id || id(),
        nombre: v.nombre || "Montaje",
        modo: v.modo || "competicion",
        montaje: m,
        creada: v.creada || new Date().toISOString(),
        nota: v.nota || ""
      });
    });
    if (!col.versiones.length) {
      return { ok: false, motivo: txt("VER_GUARD_VERSIONES", "version.guardadoSinVersiones", "El guardado no tenía ninguna versión válida.") };
    }
    var activa = obtener(col, d.activa);
    col.activa = activa ? activa.id : col.versiones[0].id;
    return { ok: true, coleccion: col };
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.versiones = {
    coleccion: coleccion,
    crearVersion: crearVersion,
    anadir: anadir,
    obtener: obtener,
    activa: activa,
    cambiar: cambiar,
    renombrar: renombrar,
    quitar: quitar,
    conModo: conModo,
    comparar: comparar,
    serializar: serializar,
    deserializar: deserializar
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.versiones;
  }
})(typeof window !== "undefined" ? window : this);