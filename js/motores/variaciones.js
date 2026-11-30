/* MusicDetectStudio — Variaciones A/B/C de la composición (J7).
 *
 * ===========================================================================
 * LA IDEA, EN UNA FRASE
 * ===========================================================================
 *
 * «¿Y si quitamos el Tema A? ¿Y si el B va primero?». Una
 * variación es OTRA composición nacida de una anterior, con
 * nombre y con el POR QUÉ escrito (F13). A/B/C = la base y
 * dos formas de oírla, side by side, sin que ninguna toque
 * a la otra.
 *
 * ===========================================================================
 * POR QUÉ ES CÓMO ES
 * ===========================================================================
 *
 *   · Las variantes guardan la composición ENTERA (la lista
 *     de fragmentos), no una lista de operaciones. Una
 *     variación puede nacer de una cirugía (J5) y luego de
 *     otra, y al final lo que importa es QUÉ se oye, no
 *     cómo se llegó. Y una composición pesa bytes, no MB
 *     (la lección de montaje.js, B8).
 *   · NADA muta. `nueva`, `establecer`, `activar` devuelven
 *     el estado NUEVO. Dos variantes pueden compartir el
 *     mismo fragmento-editado sin saberlo, y eso es seguro
 *     porque nadie edita un fragmento en su sitio.
 *   · Una variación se EDITA con cirugía (J5): `nueva` crea
 *     la copia, `MDS.motores.cirugia` la opera (pura) y
 *     `establecer` escribe el resultado. Así la variación
 *     lleva aparejada su historia de cirugía en la memoria
 *     del proyecto (F13), que es exactamente «qué se probó
 *     y por qué se descartó».
 *   · `comparar` mira RESULTADOS (duración, nº de
 *     fragmentos, temas, dónde empiezan) — la misma filosofía
 *     de `versiones.comparar` (B8): dos caminos distintos
 *     pueden sonar igual, y lo que interesa es lo que se
 *     oye. Las diferencias llevan POSICIÓN, para poder
 *     dibujar dónde.
 *
 * ===========================================================================
 * DEPENDE DE composicion.js (como cirugia.js)
 * ===========================================================================
 *
 * `duracion` se delega a `MDS.motores.composicion`: la regla
 * de solape de los fundidos existe UNA vez en el proyecto.
 * Hay que cargar composicion.js antes de USAR este motor.
 *
 *   node herramientas/variaciones_prueba.js
 */
(function (raiz) {
  "use strict";

  function n(v, d) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (d === undefined ? 0 : d);
  }

  function s(x) {
    return String(Math.round(n(x) * 10) / 10);
  }

  function id() {
    return "v" + Date.now().toString(36) +
           Math.random().toString(36).slice(2, 7);
  }

  function clonarFrag(f) {
    var c = {}, k;
    for (k in f) {
      if (f.hasOwnProperty(k)) c[k] = f[k];
    }
    return c;
  }

  function clonar(comp) {
    return {
      fragmentos: ((comp && comp.fragmentos) || []).map(clonarFrag)
    };
  }

  function nombreDe(f) {
    return (f.temaNombre || f.temaId || "sin tema");
  }

  function temasDe(comp) {
    return (comp.fragmentos || []).map(nombreDe);
  }

  function resumenDe(comp) {
    return {
      nFragmentos: (comp.fragmentos || []).length,
      duracion: MDS.motores.composicion.duracion(comp),
      temas: temasDe(comp)
    };
  }

  /* El paso es una entrada de memoria (F13) lista para
   * registrar: qué variación se probó y, si lo dice el
   * operador, por qué. */
  function paso(detalle, motivo) {
    return {
      accion: "prueba",
      detalle: "variación " + detalle,
      motivo: (motivo === null || motivo === undefined)
        ? "" : String(motivo).replace(/\s+/g, " ").trim(),
      contexto: "variaciones"
    };
  }

  /* ————— ESTADO ———————————————— */

  function estadoNuevo(base, datos) {
    return {
      base: clonar(base),
      baseNota: (datos && datos.nota) || "",
      creada: new Date().toISOString(),
      variantes: [],
      activa: null
    };
  }

  function clonarEstado(estado) {
    return {
      base: clonar(estado.base),
      baseNota: estado.baseNota,
      creada: estado.creada,
      variantes: estado.variantes.map(function (v) {
        return {
          id: v.id, nombre: v.nombre, nota: v.nota,
          desde: v.desde, creada: v.creada,
          comp: clonar(v.comp)
        };
      }),
      activa: estado.activa
    };
  }

  /* ————— CREAR UNA VARIACIÓN ———————————————— */

  /* `desde`: "base" (por defecto) o el id/nombre de otra
   * variante — así C puede nacer de B y no de A. */
  function nueva(estado, datos) {
    var nombre = String((datos && datos.nombre) || "")
      .replace(/\s+/g, " ").trim();
    if (!nombre) {
      throw new Error(T("var.sinNombre", "La variación necesita un nombre (A, B, C…)"));
    }
    var existe = estado.variantes.some(function (v) {
      return v.nombre === nombre || v.id === nombre;
    });
    if (existe) {
      throw new Error(T("var.yaHay", "Ya hay una variación llamada «") + nombre + "»");
    }
    var desde = String((datos && datos.desde) || "base").trim();
    var origen;
    if (desde === "base") {
      origen = estado.base;
    } else {
      origen = estado.variantes.filter(function (v) {
        return v.nombre === desde || v.id === desde;
      })[0];
      if (!origen) {
        throw new Error("No hay variación «" + desde +
                          "» de la que nacer (usa «base» o " +
                          "una variación existente)");
      }
      origen = origen.comp;
    }
    var variante = {
      id: id(),
      nombre: nombre,
      nota: (datos && datos.nota) || "",
      desde: desde,
      creada: new Date().toISOString(),
      comp: clonar(origen)
    };
    var salida = clonarEstado(estado);
    salida.variantes.push(variante);
    /* La primera variación se activa sola: A/B/C se oyen
     * comparando, y la primera comparación es contra ella. */
    if (salida.variantes.length === 1) {
      salida.activa = variante.id;
    }
    return {
      estado: salida,
      variante: variante,
      paso: paso(
        "«" + nombre + "» nacida de " +
        (desde === "base" ? "la base" : "«" + desde + "»") +
        " (" + resumenDe(variante.comp).nFragmentos +
        " fragmentos, " + s(resumenDe(variante.comp).duracion) +
        " s)",
        datos && datos.nota)
    };
  }

  /* ————— ESCRIBIR EL RESULTADO DE UNA CIRUGÍA ———————— */

  /* La variación se edita con cirugía (J5): se opera sobre
   * `variante.comp` (pura) y aquí se escribe el resultado. */
  function establecer(estado, nombreOId, comp, datos) {
    var v = estado.variantes.filter(function (x) {
      return x.nombre === nombreOId || x.id === nombreOId;
    })[0];
    if (!v) {
      throw new Error("No hay variación «" + nombreOId + "»");
    }
    var salida = clonarEstado(estado);
    var g = salida.variantes.filter(function (x) {
      return x.id === v.id;
    })[0];
    var antes = resumenDe(v.comp);
    g.comp = clonar(comp);
    var despues = resumenDe(g.comp);
    return {
      estado: salida,
      variante: g,
      paso: paso(
        "«" + v.nombre + "» reescrita: " +
        antes.nFragmentos + " → " + despues.nFragmentos +
        " fragmentos, " + s(antes.duracion) + " → " +
        s(despues.duracion) + " s",
        datos && datos.nota)
    };
  }

  /* ————— LECTURA ———————————————— */

  function obtener(estado, nombreOId) {
    if (nombreOId === "base" || nombreOId === null ||
        nombreOId === undefined) {
      return { id: "base", nombre: "base",
               nota: estado.baseNota, desde: "—",
               creada: estado.creada, comp: estado.base };
    }
    return estado.variantes.filter(function (v) {
      return v.nombre === nombreOId || v.id === nombreOId;
    })[0] || null;
  }

  function activa(estado) {
    if (!estado.activa) return null;
    return obtener(estado, estado.activa);
  }

  function listar(estado) {
    var base = resumenDe(estado.base);
    return {
      base: {
        nota: estado.baseNota, creada: estado.creada,
        nFragmentos: base.nFragmentos,
        duracion: base.duracion, temas: base.temas
      },
      variantes: estado.variantes.map(function (v) {
        var r = resumenDe(v.comp);
        return {
          id: v.id, nombre: v.nombre, nota: v.nota,
          desde: v.desde, creada: v.creada,
          activa: estado.activa === v.id,
          nFragmentos: r.nFragmentos,
          duracion: r.duracion, temas: r.temas
        };
      }),
      activa: estado.activa
    };
  }

  function activar(estado, nombreOId) {
    var v = obtener(estado, nombreOId);
    if (!v || v.id === "base") {
      throw new Error("No hay variación «" + nombreOId +
                      "» que activar (la base no se activa)");
    }
    var salida = clonarEstado(estado);
    salida.activa = v.id;
    return { estado: salida, activa: obtener(salida, v.id) };
  }

  /* ————— COMPARAR (resultados, con posiciones) ———————— */

  function comparar(estado, a, b) {
    var cA = obtener(estado, a);
    var cB = obtener(estado, b);
    if (!cA) throw new Error("No hay variación «" + a + "»");
    if (!cB) throw new Error("No hay variación «" + b + "»");
    var fA = cA.comp.fragmentos || [];
    var fB = cB.comp.fragmentos || [];
    var dif = [], i;

    /* 1) paseo por posiciones: qué se oye en cada sitio */
    var max = Math.max(fA.length, fB.length);
    for (i = 0; i < max; i++) {
      var x = fA[i], y = fB[i];
      if (x && y) {
        if (x.temaId === y.temaId) {
          if (x.inicio !== y.inicio || x.fin !== y.fin) {
            dif.push({
              tipo: "recorte", posicion: i,
              tema: nombreDe(x),
              a: [x.inicio, x.fin], b: [y.inicio, y.fin]
            });
          }
        } else {
          dif.push({
            tipo: "cambio", posicion: i,
            temaA: nombreDe(x), temaB: nombreDe(y)
          });
        }
      } else if (x) {
        dif.push({
          tipo: T("var.soloA", "solo en A"), posicion: i, tema: nombreDe(x)
        });
      } else {
        dif.push({
          tipo: T("var.soloB", "solo en B"), posicion: i, tema: nombreDe(y)
        });
      }
    }

    /* 2) movidos: el mismo tema, UNA SOLA VEZ en cada
     * lado, en distinta posición. Con temas repetidos
     * la posición es ambigua — «el Tema A de la posición
     * 0» y «el de la 2» son dos fragmentos distintos,
     * y aquí no se inventa cuál se movió. */
    fA.forEach(function (x, ia) {
      var vecesA = 0, vecesB = 0, ib = -1;
      fA.forEach(function (z) {
        if (z.temaId === x.temaId) vecesA += 1;
      });
      fB.forEach(function (z, j) {
        if (z.temaId === x.temaId) { vecesB += 1; ib = j; }
      });
      if (vecesA === 1 && vecesB === 1 && ib !== ia) {
        dif.push({
          tipo: "movido", tema: nombreDe(x), de: ia, a: ib
        });
      }
    });

    var rA = resumenDe(cA.comp), rB = resumenDe(cB.comp);
    return {
      nombreA: cA.nombre, nombreB: cB.nombre,
      duracionA: rA.duracion, duracionB: rB.duracion,
      fragmentosA: rA.nFragmentos, fragmentosB: rB.nFragmentos,
      temasA: rA.temas, temasB: rB.temas,
      iguales: dif.length === 0,
      diferencias: dif
    };
  }

  /* ————— PARA LA IA (orquestador, J15) ———————————————— */

  function paraIA(estado) {
    var base = resumenDe(estado.base);
    var lineas = [
      "Base" +
      (estado.baseNota ? " — " + estado.baseNota : "") +
      ": " + base.nFragmentos + " fragmentos, " +
      s(base.duracion) + " s — " + base.temas.map(function (t) {
        return "«" + t + "»";
      }).join(", ")
    ];
    estado.variantes.forEach(function (v) {
      var r = resumenDe(v.comp);
      var linea = "· «" + v.nombre + "» (de " +
        (v.desde === "base" ? "base" : "«" + v.desde + "»") +
        "): " + r.nFragmentos + " fragmentos, " +
        s(r.duracion) + " s — " +
        r.temas.map(function (t) { return "«" + t + "»"; })
          .join(", ");
      if (v.nota) linea += " — " + v.nota;
      lineas.push(linea);
    });
    return lineas.join("\n");
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.variaciones = {
    estadoNuevo: estadoNuevo,
    nueva: nueva,
    establecer: establecer,
    obtener: obtener,
    activa: activa,
    activar: activar,
    listar: listar,
    comparar: comparar,
    paraIA: paraIA,
    /* la duración es la de composicion.js: UNA regla */
    duracion: function (comp) {
      return MDS.motores.composicion.duracion(comp);
    }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.variaciones;
  }
})(typeof window !== "undefined" ? window : this);
