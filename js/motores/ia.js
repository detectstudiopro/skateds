/* MusicDetectStudio — IA Engine (enchufable).
 * Filosofía: SIN dependencia central. Por defecto NO hay IA configurada y
 * la app funciona igual (heurísticas deterministas de concepto).
 * El LLM NUNCA valida reglamento: solo explica/propone, y siempre queda
 * claro qué es propuesta de la IA (aceptada por el usuario) y qué es dato.
 *
 * Proveedores se registran: MDS.motores.ia.registrarProveedor(id, desc)
 * desc: {nombre, gratis, modelos, llamar(prompt, contexto) -> Promise<texto>}
 */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.ia = (function () {
  var proveedores = {};
  var activo = null;

  function registrarProveedor(id, desc) {
    proveedores[id] = desc;
  }

  function configurar(id) {
    if (id && !proveedores[id]) {
      /* Silenciar aquí fue un fallo real: el desplegable ofrecía proveedores
         que el cliente no tenía registrados y la IA quedaba «sin usar» sin
         explicación. */
      try { console.warn("Proveedor de IA no registrado:", id); } catch (e) {}
      activo = null;
    } else {
      activo = id || null;
    }
    if (MDS.proyecto && typeof MDS.proyecto.marcarSucio === "function") {
      MDS.proyecto.marcarSucio();
    }
  }

  /* Lo que dice el SERVIDOR (/api/rol): interruptor global, proveedor elegido
     por el administrador y si ESTA cuenta puede usar la IA. La comprobación de
     seguridad está en el servidor; esto solo hace que la interfaz no prometa lo
     que se va a rechazar. */
  var iaServidor = { disponible: true, codigo: "", mensaje: "",
                     global_activa: true, proveedor_global: "auto",
                     proveedor_efectivo: "auto", admin: false };

  function iaMarcarServidor(datos) {
    if (!datos) return;
    for (var k in datos) {
      if (Object.prototype.hasOwnProperty.call(datos, k)) {
        iaServidor[k] = datos[k];
      }
    }
    /* Si el administrador fijó un proveedor, el selector LO RESPETA: se pone
       ese. Así ningún módulo puede ir por libre. */
    var g = iaServidor.proveedor_global;
    if (g && g !== "auto" && g !== "ninguna" && proveedores[g]) {
      configurar(g);
    }
  }

  function iaDisponible() {
    return iaServidor.disponible !== false &&
           iaServidor.global_activa !== false &&
           iaServidor.proveedor_global !== "ninguna";
  }

  function hayIA() {
    return !!(activo && proveedores[activo] && iaDisponible());
  }

  function estado() {
    if (!activo) {
      return {
        activo: false,
        mensaje: "IA no configurada. Las propuestas usan heurísticas " +
                 "deterministas: la app funciona completa sin IA."
      };
    }
    if (!iaDisponible()) {
      return {
        activo: false,
        mensaje: iaServidor.mensaje ||
                 "La IA está desactivada en estos momentos.",
        bloqueado: true,
        codigo: iaServidor.codigo
      };
    }
    return { activo: true, proveedor: proveedores[activo].nombre, id: activo };
  }

  /* ---------- Heurísticas deterministas de concepto (fuente B) ---------- */
  /* Extraen ideas de palabras clave del texto. NO usan IA: son reglas. */
  var LEXICO = [
    { palabras: ["fuego", "llamas", "ardor", "pasión", "calor"], clima: "intenso", mood: "energía" },
    { palabras: ["mar", "olas", "agua", "río", "playa"], clima: "fluido", mood: "composición" },
    { palabras: ["noche", "luna", "estrellas", "oscuridad", "sombra"], clima: "misterio", mood: "variedad" },
    { palabras: ["amanecer", "luz", "sol", "dorado", "primavera"], clima: "luminoso", mood: "alegría" },
    { palabras: ["invierno", "nieve", "frío", "hielo"], clima: "frío", mood: "tensión" },
    { palabras: ["lucha", "guerra", "poder", "fuerza", "victoria"], clima: "épico", mood: "energía" },
    { palabras: ["amor", "ternura", "abrazo", "corazón"], clima: "cálido", mood: "composición" },
    { palabras: ["libertad", "vuelo", "cielo", "alas"], clima: "abierto", mood: "alegría" },
    { palabras: ["ritmo", "baile", "fiesta", "groove"], clima: "rítmico", mood: "energía" },
    { palabras: ["tristeza", "llanto", "ausencia", "perder"], clima: "melancólico", mood: "tensión" }
  ];

  function concepto(texto) {
    var t = (texto || "").toLowerCase();
    var out = {
      clima: "neutral",
      mood: "composición",
      palabras_clave: [],
      estructura_sugerida: null
    };
    var any = false;
    LEXICO.forEach(function (e) {
      e.palabras.forEach(function (p) {
        if (t.indexOf(p) >= 0) {
          out.palabras_clave.push(p);
          if (!any) { out.clima = e.clima; out.mood = e.mood; any = true; }
        }
      });
    });
    // heurística de arco por densidad de palabras
    var palabras = t.split(/\s+/).filter(Boolean).length;
    out.estructura_sugerida = palabras > 60
      ? "arco con desarrollo (intro → clímax → cierre)"
      : "arco simple (entrada → clímax → salida)";
    return out;
  }

  /* Propuesta de coreografía desde concepto, determinista y verificable. */
  function proponerDesdeConcepto(texto, durTotal) {
    var c = concepto(texto);
    var props = [];
    props.push({
      id: "ia-inicio", tipo: "Inicio",
      t: 0, dur: 4,
      razon: "entrada «" + c.clima + "» (" + c.mood + ")",
      base: "heuristica_concepto"
    });
    props.push({
      id: "ia-trans", tipo: "Transición",
      t: +(durTotal * 0.35).toFixed(1), dur: 6,
      razon: "desarrollo del concepto " + c.estructura_sugerida,
      base: "heuristica_concepto"
    });
    props.push({
      id: "ia-climax", tipo: "Clímax",
      t: +(durTotal * 0.72).toFixed(1), dur: 10,
      razon: "punto de mayor intensidad del arco",
      base: "heuristica_concepto"
    });
    props.push({
      id: "ia-final", tipo: "Final",
      t: Math.max(0, +(durTotal - 6).toFixed(1)), dur: 5,
      razon: "cierre coherente con el clima",
      base: "heuristica_concepto"
    });
    return { propuestas: props, concepto: c };
  }

  /* ---------- Llamada real a proveedor (solo si está configurado) ---------- */
  function explicarValidacion(resumen, contexto) {
    if (!hayIA()) {
      return Promise.resolve({
        texto: null,
        nota: T("ia.sinIa",
              "Sin IA: lee la explicación determinista de cada regla " +
              "(es la fuente oficial de verdad)."),
        origen: "ninguno"
      });
    }
    var p = proveedores[activo];
    var prompt =
      T("ia.promptExplicar", { reglamento: (contexto.reglamento || ""),
                                 resumen: resumen.resumen },
        "Explica en español, para el usuario, este resultado de validación " +
        "DETERMINISTA de un programa de patinaje artístico. NO cambies ni " +
        "juzgues el cumplimiento: el resultado es de la regla, no tuyo.\n" +
        "Reglamento: {reglamento}\nResumen: {resumen}\n") +
      JSON.stringify(resumen.reglas, null, 1);
    return p.llamar(prompt, { tipo: "explicacion" }).then(function (texto) {
      return { texto: texto, origen: "ia", proveedor: p.nombre };
    }).catch(function (e) {
      /* Bloqueo del administrador: se dice TAL CUAL, en todos los módulos. No
         es un fallo del proveedor. */
      if (e && e.bloqueado) {
        return { texto: null, origen: "bloqueado", proveedor: p.nombre,
                 nota: e.message, codigo: e.codigo };
      }
      var parcial = (e && e.parcial) ? String(e.parcial) : "";
      if (parcial.trim()) {
        return { texto: null, origen: "parcial", proveedor: p.nombre,
                 parcial: parcial, ruta: (e && e.ruta) || [],
                 nota: T("ia.parcial",
                     "La IA dejó una respuesta PARCIAL, no completa. " +
                     "No se presenta como explicación definitiva; la " +
                     "validación determinista sigue disponible."),
                 error: String(e && e.message || e) };
      }
      return { texto: null, origen: "error_oculto",
               nota: T("ia.sinRespuesta",
                     "El proveedor de IA no respondió; la validación " +
                     "determinista sigue disponible."),
             error: String(e && e.message || e) };
    });
  }

  function proponerConIA(texto, durTotal) {
    if (!hayIA()) {
      return Promise.resolve(proponerDesdeConcepto(texto, durTotal));
    }
    var p = proveedores[activo];
    var prompt =
      T("ia.promptCoreo", { d: durTotal.toFixed(0) },
        "Propón 4 posiciones (tipo, inicio_s, dur_s, razón) para elementos " +
        "de coreografía en una pieza de {d} s, según este concepto. " +
        "Responde SOLO JSON: ") +
      '{"propuestas":[{"tipo":"Inicio","inicio_s":0,"dur_s":4,"razon":"..."}]}\n' +
      "Concepto: " + texto;
    return p.llamar(prompt, { tipo: "coreografia" }).then(function (t) {
      var json = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      return {
        propuestas: (json.propuestas || []).map(function (x, i) {
          return {
            id: "ia-llm-" + i, tipo: x.tipo,
            t: Math.max(0, Math.min(durTotal, +x.inicio_s || 0)),
            dur: +x.dur_s || 5, razon: x.razon || T("ia.propuesta", "propuesta IA"),
            base: "ia_" + activo
          };
        }),
        concepto: concepto(texto),
        origen: "ia"
      };
    }).catch(function (e) {
      // fallo silencioso → heurística determinista (nunca se pierde la función)
      var fallback = proponerDesdeConcepto(texto, durTotal);
      if (e && e.bloqueado) {
        fallback.nota = e.message;
        fallback.origen = "bloqueado";
        fallback.codigo = e.codigo;
        return fallback;
      }
      var parcial = (e && e.parcial) ? String(e.parcial) : "";
      if (parcial.trim()) {
        fallback.parcial = parcial;
        fallback.nota = T("ia.respuestaIncompleta",
                        "La IA no dio respuesta completa; la propuesta usa " +
                        "la heurística determinista y se conserva el avance " +
                        "parcial para revisión.");
      } else {
        fallback.nota = T("ia.noRespondio", "IA no respondió; propuesta por heurística determinista.");
      }
      return fallback;
    });
  }

  /* Proveedores candidatos: declarados, NO incorporados automáticamente.
   * El usuario los activa manualmente desde Ajustes (formato de la política
   * de DetectStudio: solo candidato explícito, nunca auto). */
  var candidatos = [];

  function registrarCandidato(desc) {
    // solo si nadie lo ha aprobado ya
    if (!proveedores[desc.id]) candidatos.push(desc);
  }

  function listarCandidatos() { return candidatos.slice(); }
  function listarProveedores() {
    return Object.keys(proveedores).map(function (k) {
      return { id: k, nombre: proveedores[k].nombre, activo: k === activo };
    });
  }

  return {
    registrarProveedor: registrarProveedor,
    configurar: configurar,
    hayIA: hayIA,
    estado: estado,
    iaMarcarServidor: iaMarcarServidor,
    iaDisponible: iaDisponible,
    concepto: concepto,
    proponerDesdeConcepto: proponerDesdeConcepto,
    proponer: proponerConIA,
    explicarValidacion: explicarValidacion,
    registrarCandidato: registrarCandidato,
    listarCandidatos: listarCandidatos,
    listarProveedores: listarProveedores
  };
})();
