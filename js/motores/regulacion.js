/* MusicDetectStudio — Regulation Engine (motor reglamentario).
 * Lee reglamentos/<temporada>/*.js (datos, no código). Determinista.
 * Añadir 2028 = crear carpeta 2028/ + entrada en indice.js. SIN cambios
 * de código del motor. */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.regulacion = (function () {
  var _cargando = {}; // temporada -> Promise

  function indiceDe(temporada) {
    var ts = (MDS.regl && MDS.regl.indice && MDS.regl.indice.temporadas) || [];
    return ts.find(function (t) { return t.id === temporada; }) || null;
  }

  function cargarScripts(temporada, ficheros) {
    return ficheros.reduce(function (prom, fichero) {
      return prom.then(function () {
        return new Promise(function (resolve) {
          var s = document.createElement("script");
          s.src = "reglamentos/" + temporada + "/" + fichero + ".js";
          s.onload = function () { resolve(true); };
          s.onerror = function () { resolve(false); }; // un fichero que
          // falle no rompe el motor: queda como pendiente.
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
  }

  function cargar(temporada) {
    if (MDS.regl.obtener(temporada)) {
      return Promise.resolve(MDS.regl.obtener(temporada));
    }
    if (_cargando[temporada]) return _cargando[temporada];

    var idx = indiceDe(temporada);
    if (!idx) return Promise.resolve(null);
    if (!idx.ficheros || !idx.ficheros.length) {
      // Temporada listada sin datos: NO inventar nada.
      return Promise.resolve({ vacia: true, indice: idx });
    }

    _cargando[temporada] = cargarScripts(temporada, idx.ficheros)
      .then(function () {
        return MDS.regl.obtener(temporada) || null;
      });
    return _cargando[temporada];
  }

  function datos(temporada) { return MDS.regl.obtener(temporada); }

  function modalidades(temporada, marco) {
    var mp = marcoParts(marco);
    if (mp.tipo === "federacion") {
      var niveles = nivelesDe(temporada, mp.federacion);
      if (!niveles) return [];
      return Object.keys(niveles).filter(function (k) {
        return Array.isArray(niveles[k]) || (niveles[k] && niveles[k].niveles);
      }).map(function (k) {
        var esLista = Array.isArray(niveles[k]);
        var alias = (niveles.nombre_modalidad || {})[k];
        return { id: k, nombre: alias || nombreBonito(k), origen: "federacion",
                 nota: esLista ? "Nivells publicados: " + niveles[k].length
                               : "Nivells: " + (niveles[k].niveles || []).join(", ") };
      });
    }
    var d = datos(temporada);
    if (!d) return [];
    var lista = Object.keys(d.modalidades).map(function (k) {
      var m = d.modalidades[k];
      return { id: m.id || k, nombre: m.nombre || k, excluida: !!m.excluida };
    }).filter(function (m) {
      return !m.excluida && m.id !== "precision";
    });
    if (!lista.some(function (m) { return m.id === "pal"; })) {
      lista.push({
        id: "pal", nombre: T("reg.pal", "PAL (patinaje en línea)"), estado: "pendiente",
        nota: T("reg.modEsp", "Modalidad española; duraciones por categoría " +
              "pendientes de codificar."),
        origen: "fuente"
      });
    }
    if (mp.tipo === "rfep") {
      lista.forEach(function (m) {
        m.estado = "pendiente";
        m.nota = m.nota || "Datos RFEP 2027 pendientes de codificar " +
          "(traducciones ya descargadas; fuente oficial en fep.es).";
      });
    }
    return lista;
  }

  function modalidad(temporada, modId, marco) {
    var d = datos(temporada);
    if (d && d.modalidades[modId]) return d.modalidades[modId];
    return modalidades(temporada, marco).filter(function (x) {
      return x.id === modId;
    })[0] || null;
  }

  function categorias(temporada, modId, marco) {
    var mp = marcoParts(marco);
    if (mp.tipo === "federacion") {
      var niveles = nivelesDe(temporada, mp.federacion);
      if (!niveles) return [];
      var sub = Array.isArray(niveles[modId]) ? niveles[modId]
               : (niveles[modId] && niveles[modId].niveles) || null;
      if (!sub) return [];
      return sub.map(function (n) {
        return { id: String(n.nivell),
                 nombre: n.etiqueta || ("Nivell " + n.nivell),
                 estado: n.estado || "confirmado", nota: n.nota || n.texto || "" };
      });
    }
    var d = datos(temporada);
    if (!d) return [];
    var m = d.modalidades[modId];
    if (m && m.usa_categorias_propias && m.categorias) return m.categorias.slice();
    if (m && m.categorias_aplicables) return m.categorias_aplicables.slice();
    return (d.meta && d.meta.categorias) ? d.meta.categorias.slice() : [];
  }

  function programas(temporada, modId, marco) {
    var mp = marcoParts(marco);
    if (mp.tipo === "federacion") return [];   // sin programas propios publicados
    var d = datos(temporada);
    var m = d && d.modalidades ? d.modalidades[modId] : null;
    if (!m || !m.programas) return [];
    return Object.keys(m.programas).map(function (k) { return m.programas[k]; });
  }

  /* Rango concreto: devuelve SIEMPRE con estado explícito. */
  function rango(temporada, categoria, modId, progId, marco) {
    var mp = marcoParts(marco);
    if (mp.tipo === "federacion") {
      var niveles = nivelesDe(temporada, mp.federacion);
      var lista = niveles && (Array.isArray(niveles[modId]) ? niveles[modId]
                : (niveles[modId] && niveles[modId].niveles) || null);
      if (!lista) {
        return { estado: "sin_reglamento",
                 nota: T("reg.sinNiveles", "La federación no publica niveles para esta modalidad.") };
      }
      var n = lista.filter(function (x) {
        return String(x.nivell) === String(categoria);
      })[0];
      if (!n) return { estado: "sin_reglamento" };
      if (n.estado === "pendiente") {
        return { estado: "pendiente", nota: n.nota || T("reg.noPublicada", "Duración no publicada.") };
      }
      if (n.solo_maximo && n.max_s) {
        return {
          estado: "solo_maximo",
          objetivo_s: null,
          tolerancia_s: null,
          min_s: null,
          max_s: n.max_s,
          texto_fuente: n.texto || "",
          nota: n.nota || T("reg.maximo", { n: n.max_s },
            "Máximo {n} s; sin tiempo mínimo reglamentario."),
          fuente: niveles.fuente || "Federación",
          marco: "federacion:" + mp.federacion
        };
      }
      if (n.objetivo_s === null || n.objetivo_s === undefined) {
        return { estado: "pendiente",
                 nota: T("reg.rangoNoValor", { t: (n.texto || "") },
                   "La federación publica un rango, no un valor exacto: " +
                   "{t}") };
      }
      return {
        estado: "confirmado",
        objetivo_s: n.objetivo_s,
        tolerancia_s: n.tolerancia_s !== undefined ? n.tolerancia_s : null,
        min_s: n.min_s !== undefined ? n.min_s : null,
        max_s: n.max_s !== undefined ? n.max_s : null,
        fuente: niveles.fuente || "Federación",
        texto_fuente: n.texto || "",
        marco: "federacion:" + mp.federacion
      };
    }
    var d = datos(temporada);
    var m = d && d.modalidades ? d.modalidades[modId] : null;
    if (m && m.id === "pal" && !m.programas) {
      return { estado: "pendiente",
               nota: T("reg.sinDatos", "PAL (patinaje en linea): sin datos cargados.") };
    }
    if (!m) return { estado: "sin_reglamento" };
    var prog = m.programas && m.programas[progId];
    if (!prog) return { estado: "sin_reglamento" };

    if (prog.no_aplica && prog.no_aplica.indexOf(categoria) >= 0) {
      return { estado: "no_aplica", nota: prog.no_aplica_nota || "" };
    }
    var r = prog.duracion ? prog.duracion[categoria] : null;
    if (!r) {
      return {
        estado: "pendiente",
        nota: T("reg.sinDuracion", "Sin duración publicada para esta combinación ") +
              "categoría/programa en la fuente oficial."
      };
    }
    if (r.estado === "pendiente_confirmacion") {
      return { estado: "pendiente_confirmacion", detalle: r };
    }
    if (r.estado === "pendiente") {
      return { estado: "pendiente", nota: r.nota || "" };
    }
    return {
      estado: "confirmado",
      objetivo_s: r.objetivo_s !== undefined ? r.objetivo_s : null,
      objetivo_min_s: r.objetivo_min_s !== undefined ? r.objetivo_min_s : null,
      objetivo_max_s: r.objetivo_max_s !== undefined ? r.objetivo_max_s : null,
      tolerancia_s: r.tolerancia_s,
      min_s: r.min_s,
      max_s: r.max_s,
      fuente: r.fuente,
      fecha_verificacion: r.fecha_verificacion
    };
  }

  /* Reglas musicales de una modalidad.
   *
   * El `marco` se pasó siempre omitido, y el motor usaba el valor por defecto
   * (`ws`): en un proyecto de la Federació Catalana con modalidad «lliure» (que
   * no existe en World Skate) la respuesta eran las reglas generales de WS
   * (MUS-02…MUS-05), presentadas como si fueran de la federación elegida.
   *
   * Ahora se mira el marco real. Y si ese reglamento no publica reglas
   * musicales propias, se devuelve una lista VACÍA con la explicación: es
   * distinto de «no hay datos» y de «las reglas son estas». La app no rellena
   * un hueco con las reglas de otro reglamento. */
  function reglasMusicales(temporada, modId, marco) {
    var d = datos(temporada);
    if (!d) return [];
    var m = modalidad(temporada, modId, marco);
    /* Si el reglamento ELEGIDO no define esa modalidad, no se le pregunta a
     * World Skate: se devuelve vacío. Antes caía en `ws` por defecto y un
     * proyecto catalán acababa con las reglas generales de WS. */
    if (!m) return [];
    var aplicables = m.requisitos_musicales || null;
    return d.reglas_musicales.filter(function (r) {
      if (!aplicables) return r.aplicable_a === "todas";
      if (r.aplicable_a === "todas") return true;
      return aplicables.indexOf(r.id) >= 0 ||
             (Array.isArray(r.aplicable_a) && r.aplicable_a.indexOf(modId) >= 0);
    });
  }

  function fuentes(temporada) {
    var d = datos(temporada);
    if (d) return d.fuentes.slice();
    var idx = indiceDe(temporada);
    var out = [];
    if (idx) {
      out.push({
        titulo: idx.fuente_principal,
        url: idx.url,
        fecha_consulta: idx.fecha_consulta,
        estado: idx.estado === "oficial_publicado" ? "confirmado" : "pendiente"
      });
      if (idx.rfep) {
        out.push({
          titulo: T("reg.rfepLista",
            { e: (idx.rfep.estado === "pendiente" ? "pendiente" : "") },
            "RFEP (España) — {e}"),
          url: idx.rfep.url,
          fecha_consulta: idx.rfep.fecha_consulta,
          estado: idx.rfep.estado === "pendiente" ? "pendiente" : "confirmado",
          nota: idx.rfep.nota
        });
      }
    }
    return out;
  }

  function pendientes(temporada) {
    var d = datos(temporada);
    return d ? d.pendientes.slice() : [];
  }

  /* Nomenclatura de archivos y programas (si la temporada la define). */
  function nomenclatura(temporada) {
    var d = datos(temporada);
    return (d && d.nomenclatura) ? d.nomenclatura : null;
  }

  /* ============ MARCOS DE REGLAMENTO (Tipo) ============
   * El "marco" indica de que reglamento se trata: internacional (WS),
   * nacional (RFEP) o el de una federacion autonoma. Cada marco decide
   * que modalidades, categorias y programas existen. Nada se inventa:
   * si un marco no tiene datos, sus listas salen vacias o en pendiente. */
  function marcos(temporada) {
    var salida = [];
    var d = datos(temporada);
    if (d && Object.keys(d.modalidades || {}).length) {
      salida.push({ id: "ws", nombre: "World Skate", tipo: "internacional",
                    estado: "confirmado", con_datos: true });
    }
    var idx = indiceDe(temporada);
    if (idx && idx.rfep) {
      salida.push({ id: "rfep", nombre: T("reg.rfep", "RFEP (España)"), tipo: "nacional",
                    estado: idx.rfep.estado || "pendiente",
                    con_datos: true,
                    nota: idx.rfep.nota || "" });
    }
    var nom = nomenclatura(temporada);
    ((nom && nom.autonomicas) || []).forEach(function (a) {
      var conDatos = !!nivelesDe(temporada, a.id);
      salida.push({
        id: "federacion:" + a.id, federacion: a.id,
        nombre: a.nombre || a.id, tipo: "autonomico",
        estado: conDatos ? (a.estado || "confirmado") : "pendiente",
        con_datos: conDatos,
        nota: conDatos ? (a.nombre || a.id)
          : "Sin datos cargados (categorias, programas y duraciones). " +
            T("reg.consulta", "Consulta el reglamento de la federación y " +
              "añádelos desde ") +
            "Admin -> Nomenclatura."
      });
    });
    return salida;
  }

  function marcoParts(marco) {
    marco = marco || "ws";
    if (marco.indexOf("federacion:") === 0) {
      return { tipo: "federacion", federacion: marco.split(":")[1] };
    }
    return { tipo: marco };
  }

  /* Niveles publicados por una federacion.
   * Fuente de verdad: reglamentos/<temporada>/autonomicas.js
   * (datos base de cada federacion). Si la capa del admin anade niveles a
   * una federacion, esa manda (es una correccion sobre el dato base). */
  function nivelesDe(temporada, federacionId) {
    var nom = nomenclatura(temporada);
    var a = ((nom && nom.autonomicas) || []).filter(function (x) {
      return x.id === federacionId;
    })[0];
    if (a && a.niveles) return a.niveles;          // capa admin: manda
    var d = datos(temporada);
    var base = (d && d.autonomicas && d.autonomicas[federacionId]);
    return (base && base.niveles) || null;
  }

  function nombreBonito(id) {
    var mapa = { lliure: "Lliure", solo_dance: "Solo Dance",
                 libre: "Libre", parejas: "Parejas",
                 parejas_danza: "Parejas Danza", cuartetos: "Cuartetos",
                 show: "Show", shows: "Shows", pal: T("reg.pal", "PAL (patinaje en línea)") };
    if (mapa[id]) return mapa[id];
    return String(id).replace(/_/g, " ").replace(/^./, function (c) {
      return c.toUpperCase();
    });
  }

  /* Snapshot que se asocia al proyecto ("Reglamento utilizado: 2027") */
  function snapshot(temporada) {
    var d = datos(temporada);
    var idx = indiceDe(temporada);
    if (d && d.meta) {
      return {
        temporada: temporada,
        version: d.meta.version,
        organizacion: d.meta.organizacion,
        estado: d.meta.estado,
        fecha_consulta: d.meta.fecha_consulta,
        fuente: (d.fuentes[0] && d.fuentes[0].url) || (idx && idx.url) || ""
      };
    }
    if (idx) {
      return {
        temporada: temporada,
        version: idx.fuente_principal,
        organizacion: idx.organismo,
        estado: idx.estado,
        fecha_consulta: idx.fecha_consulta,
        fuente: idx.url || "",
        datos_cargados: false
      };
    }
    return null;
  }

  /* ------------------------------------------------------------------
   * El reglamento ELEGIDO del proyecto (A10 + A2).
   *
   * Antes `snapshot(temporada)` miraba solo la temporada y devolvía SIEMPRE lo
   * de World Skate: un proyecto de la Federació Catalana se guardaba y se
   * mostraba —y se citaba en la validación— como «World Skate — Artistic
   * Technical Rules 2027». El síntoma era doble: el reglamento equivocado en
   * pantalla y, sobre todo, la impresión de que el proyecto usaba WS cuando el
   * usuario había elegido otra federación.
   *
   * Esta función describe el reglamento que el proyecto ha ELEGIDO: con su
   * marco, su documento, su fuente exacta y, si el dato lo trae, su fecha. No
   * decide nada: solo junta lo que ya está en el índice y en los datos de la
   * temporada, de modo que lo que se muestra es rastreable hasta el documento.
   * ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------
   * Vigencia (decisión de producto del 2026-10-06)
   *
   * «Nunca usar silenciosamente material de otra temporada.»
   *
   * Qué se puede saber sin inventar política: el proyecto pide una TEMPORADA
   * («2027») y el dato encontrado lleva la FECHA del documento («2018»). Si el
   * documento es anterior a la temporada consultada, la aplicación no puede
   * afirmar que ese reglamento rige para esa temporada: no lo sabe. Eso es
   * aritmética sobre los datos, no una interpretación.
   *
   * Aquí no se decide nada: se dice en qué situación está la vigencia. Quien
   * decide es la persona, con [Sí, continuar] o [No, cancelar], y su decisión
   * se guarda con el proyecto (`vigencia.decision`), que es lo que hace que la
   * respuesta sobreviva a cerrar la aplicación.
   * ---------------------------------------------------------------- */
  function anioDe(algo) {
    var m = String(algo === undefined || algo === null ? "" : algo).match(/(19|20)\d{2}/);
    return m ? parseInt(m[0], 10) : null;
  }

  function vigenciaDe(temporada, fechaDocumento, estado) {
    var anioTemporada = anioDe(temporada);
    var anioDoc = anioDe(fechaDocumento);
    var v = {
      estado: "confirmada",
      anio_temporada: anioTemporada,
      anio_documento: anioDoc,
      fecha_documento: fechaDocumento || null,
      motivo: "",
      /* `decision`: null (nadie ha dicho nada) | "si" | "no" */
      decision: null,
      decided_en: null
    };
    if (anioTemporada && anioDoc && anioDoc < anioTemporada) {
      v.estado = "sin_confirmar";
      v.motivo = "El documento es del " + anioDoc + " y el proyecto es de la temporada " +
                 anioTemporada + ".";
    } else if (!anioDoc && estado === "pendiente") {
      /* Sin fecha y además pendiente: menos se puede confirmar. */
      v.estado = "sin_confirmar";
      v.motivo = "No consta la fecha del documento y el reglamento está pendiente.";
    }
    return v;
  }

  /* ¿Se puede usar este reglamento para validar?
   *
   * Regla: si la vigencia está sin confirmar y quien decide ha dicho «No», no
   * se usa. Si está sin confirmar y nadie ha dicho nada, tampoco se usa de
   * forma silenciosa: se quedan pendientes, que es justo lo que la pregunta
   * evita. Solo con [Sí, continuar] se usa. */
  function vigenciaAdmite(v) {
    if (!v) return true;
    if (v.estado !== "sin_confirmar") return true;
    return v.decision === "si";
  }

  function elegido(temporada, marco, ambito) {
    if (!temporada) return null;
    var mp = marcoParts(marco || "ws");
    var a = (ambito || {});
    var out = {
      temporada: temporada,
      marco: mp.tipo === "federacion" ? "federacion:" + mp.federacion
                                       : (marco || "ws"),
      tipo: mp.tipo,
      modalidad: a.modalidad || "",
      categoria: a.categoria || "",
      programa: a.programa || null
    };

    if (mp.tipo === "federacion") {
      var niveles = nivelesDe(temporada, mp.federacion) || {};
      var nom = nomenclatura(temporada);
      var ficha = ((nom && nom.autonomicas) || []).filter(function (x) {
        return x.id === mp.federacion;
      })[0];
      var d = datos(temporada);
      var base = d && d.autonomicas ? d.autonomicas[mp.federacion] : null;
      out.organizacion = (ficha && ficha.nombre) || (base && base.nombre) ||
                         (mp.federacion || "");
      out.documento = (ficha && ficha.documento) || (base && base.documento) || "";
      out.url_documento = (ficha && ficha.url_documento) ||
                         (base && base.url_documento) || "";
      /* La fuente del enunciado de las reglas (la sección exacta del PDF). Es
       * lo que la Validación ya citaba como fuente de REG-01: ahora también se
       * ve en la cabecera del proyecto. */
      out.fuente = (niveles && niveles.fuente) || out.documento || "";
      out.estado = (ficha && ficha.estado) || (niveles && niveles.estado) ||
                   "pendiente";
      /* Vigencia: la fecha del dato, cuando el reglamento la trae. No se
       * corrige ni se juzga aquí; se enseña tal cual, que es lo que permite
       * que quien decide vea que un dato es de 2018. */
      out.fecha_documento = (niveles && (niveles.fecha || niveles.anyo)) ||
                            (ficha && (ficha.fecha || ficha.anyo)) || null;
      out.nota = (niveles && niveles.nota) || (ficha && ficha.nota) || "";
      out.vigencia = vigenciaDe(temporada, out.fecha_documento, out.estado);
      return out;
    }

    var snap = snapshot(temporada);
    if (!snap) return null;
    out.organizacion = snap.organizacion;
    out.documento = snap.version;
    out.version = snap.version;
    out.fuente = snap.fuente;
    out.estado = snap.estado;
    out.fecha_consulta = snap.fecha_consulta;
    out.fecha_documento = null;
    out.nota = "";
    /* World Skate: el documento se publica por temporada, así que la vigencia
     * no necesita comparación. Aun así se calcula igual, para que el recuadro
     * del proyecto y las pruebas hablen del mismo campo. */
    out.vigencia = vigenciaDe(temporada, null, out.estado);
    return out;
  }

  return {
    cargar: cargar,
    datos: datos,
    marcos: marcos,
    modalidades: modalidades,
    modalidad: modalidad,
    categorias: categorias,
    programas: programas,
    rango: rango,
    reglasMusicales: reglasMusicales,
    fuentes: fuentes,
    pendientes: pendientes,
    nomenclatura: nomenclatura,
    snapshot: snapshot,
    elegido: elegido,
    /* Exportadas para que la decisión se pueda probar sin montar nada:
     * `vigenciaAdmite` es la regla que decide si un reglamento sin confirmar
     * puede usarse, y es la que protege la validación. */
    vigenciaDe: vigenciaDe,
    vigenciaAdmite: vigenciaAdmite,
    anioDe: anioDe
  };
})();
