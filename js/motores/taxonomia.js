/* MusicDetectStudio — Taxonomía del Reglamento.
 *
 * POR QUÉ ESTE MÓDULO
 *
 * El mapa de Reglamentos mezclaba dos ejes distintos en una lista plana (la
 * disciplina y quién lo firma) y, dentro de cada lado, las claves no siempre
 * significaban lo mismo:
 *
 *   · «inline» es el nombre del DOCUMENTO oficial del que salen los datos de
 *     PAL, pero la clave interna de la modalidad es «pal». Con «inline» en
 *     `aplicable_a` la regla MUS-01 no llegaba a PAL.
 *   · «solo_danza» y «solo_dance» son la MISMA disciplina con dos nombres: la
 *     usan Galega y Vasca la primera, la Catalana la segunda. Cualquier
 *     recuento por clave se perdía los 5 niveles de la Catalana.
 *   · «lliure» y «parejaias» son nombres en catalán de Libre y Parejas
 *     Artísticas, y conviven en el mismo espacio de claves que las demás
 *     disciplinas, que van en español.
 *   · «categorias» NO es una disciplina: son requisitos o mínimos por edad.
 *     Aparecía como hermana de «Libre» en todas partes.
 *   · «xou», «planned» y «nota» tampoco son disciplinas.
 *
 * AQUÍ SOLO SE NORMALIZA Y SE LEE. No se inventa ninguna categoría: la lista de
 * disciplinas sale de los documentos oficiales de la temporada, que ya son la
 * columna vertebral de los datos (`reglamentos/<año>/<modalidad>.js` cita uno
 * cada una), y las claves que no son disciplina se leen de los nombres que el
 * propio dato les da.
 *
 * Es lógica pura, sin DOM: se puede medir en Node (herramientas/taxonomia_prueba.js).
 */
(function () {
  var MDS = window.MDS = window.MDS || {};
  MDS.motores = MDS.motores || {};

  /* ------------------------------------------------------------------
   * 1. LAS DISCIPLINAS, en el orden de los documentos oficiales.
   *
   * `clave` es la clave INTERNA (la de `modalidades`), que no siempre coincide
   * con el nombre del documento. `documento` es el nombre oficial; `nombre` es
   * el que se enseña en España. Los dos se ven a la vez en el mapa: el
   * oficial no puede desaparecer detrás del español.
   * ------------------------------------------------------------------ */
  var DISCIPLINAS = [
    { clave: "libre",         documento: "Free 2027",      nombre: "Libre" },
    { clave: "parejas",       documento: "Pairs 2027",     nombre: "Parejas Artísticas" },
    { clave: "parejas_danza", documento: "Dance 2027",     nombre: "Parejas Danza" },
    { clave: "solo_danza",    documento: T("tax.soloDance", "Solo Dance 2027"), nombre: "Solo Dance" },
    { clave: "cuartetos",     documento: "Quartets 2027",  nombre: "Cuartetos" },
    { clave: "show",          documento: "Show 2027",      nombre: "Shows" },
    { clave: "precision",     documento: "Precision 2027", nombre: "Precisión" },
    { clave: "pal",           documento: "Inline 2027",    nombre: "Inline (PAL)" }
  ];

  /* ------------------------------------------------------------------
   * 2. ALIAS. Cualquier clave que aparezca en los datos apunta a su disciplina.
   *
   * Es normalización, no migración: no se toca ningún fichero de datos, solo se
   * lee la clave correcta cuando se encuentra otra. Por eso «solo_dance» (la
   * Catalana) se suma a «solo_danza» (Galega y Vasca) en vez de perderse.
   * ------------------------------------------------------------------ */
  var ALIAS = {
    libre: "libre", lliure: "libre",
    parejas: "parejas", parejaias: "parejas",
    parejas_danza: "parejas_danza",
    solo_danza: "solo_danza", solo_dance: "solo_danza",
    cuartetos: "cuartetos",
    show: "show",
    precision: "precision",
    /* «inline» es el documento, no la clave interna. Aceptarlo aquí evita
       que alguien lo escriba y acabe creando una disciplina fantasma. */
    pal: "pal", inline: "pal"
  };

  /* ------------------------------------------------------------------
   * 3. CLAVES QUE NO SON DISCIPLINAS.
   *
   * Los títulos no son inventados: cada uno sale del nombre que el propio dato
   * usa (`categorias`, `xou`, `planned`) y de lo que dice su `nota`.
   * ------------------------------------------------------------------ */
  var NO_DISCIPLINA = {
    categorias: { titulo: T("tax.categorias", "Categorías: requisitos por edad"),
                  que: "Mínimos, edades o equivalencias que la federación exige por categoría. No es una disciplina." },
    xou:        { titulo: T("tax.escuela", "Programa escolar propio"),
                  que: T("tax.escuelaFed", "Programa escolar de la federación (Xou en Cataluña). No es una disciplina nacional.") },
    planned:    { titulo: "Planned Program",
                  que: T("tax.planned", "Cómo se entrega el Planned Program y qué códigos de elementos exige. No es una disciplina.") },
    nota:       { titulo: "Nota de la federación",
                  que: T("tax.texto", "Texto de la federación sobre sus datos. No son datos, es una nota.") }
  };

  /* Claves de `niveles` que son metadatos, ni disciplina ni programa propio. */
  var META_NIVELES = { nombre_modalidad: 1, fuente: 1, estado: 1 };

  /* ------------------------------------------------------------------
   * Utilidades
   * ------------------------------------------------------------------ */
  function datosDe(temporada) {
    return MDS.regl && MDS.regl.obtener ? MDS.regl.obtener(temporada) : null;
  }

  function esFilaNivel(x) {
    return x && typeof x === "object" &&
      (x.nivell !== undefined || x.etiqueta !== undefined);
  }

  /* Segundos con el formato que usa el resto de la app. */
  function seg(v) {
    var n = Number(v);
    if (!isFinite(n)) return "";
    var s = Math.round(n * 10) / 10;
    var entero = Math.floor(s);
    var dec = Math.round((s - entero) * 10);
    if (dec === 10) { entero++; dec = 0; }
    return entero + (dec ? "," + dec : "");
  }

  /* ------------------------------------------------------------------
   * 4. Consultas de taxonomía
   * ------------------------------------------------------------------ */

  /* Clave canónica de una clave cualquiera. null si no es disciplina. */
  function clave(c) {
    if (!c) return null;
    var k = String(c);
    if (Object.prototype.hasOwnProperty.call(ALIAS, k)) return ALIAS[k];
    return null;
  }

  function esDisciplina(c) { return clave(c) !== null; }

  /* Las disciplinas que existen de verdad en esta temporada, en orden oficial.
   *
   * El nombre que se enseña es el de la tabla de arriba, NO el que traiga el
   * dato: el de Inline es «Inline (PAL)» y el del dato era «PAL (Patinaje
   * artístico en línea)», que no deja ver que es hermana de Precisión. Si
   * algún día aparece una disciplina que no está en la tabla, se usa el
   * nombre del dato y se avisa con `fueraDeTabla`. */
  function disciplinas(temporada) {
    var d = datosDe(temporada);
    var hay = {};
    Object.keys((d && d.modalidades) || {}).forEach(function (k) { hay[clave(k) || k] = 1; });
    return DISCIPLINAS.filter(function (x) { return hay[x.clave]; })
                      .map(function (x) {
                        var m = d.modalidades[x.clave];
                        return {
                          clave: x.clave,
                          documento: x.documento,
                          nombre: x.nombre,
                          nombreDato: (m && m.nombre) || x.nombre,
                          oficial: x.documento,
                          fueraDeTabla: false
                        };
                      })
                .concat(Object.keys(hay).filter(function (k) {
                  return !DISCIPLINAS.some(function (x) { return x.clave === k; });
                }).map(function (k) {
                  var m = d.modalidades[k] || {};
                  return { clave: k, documento: "", nombre: m.nombre || k,
                           nombreDato: m.nombre || k, oficial: "",
                           fueraDeTabla: true };
                }));
  }

  function disciplinaPorClave(temporada, c) {
    var k = clave(c);
    if (!k) return null;
    var todas = disciplinas(temporada);
    for (var i = 0; i < todas.length; i++) if (todas[i].clave === k) return todas[i];
    return null;
  }

  /* ------------------------------------------------------------------
   * 5. Los 13 documentos oficiales, separados en comunes y de disciplina.
   *
   * Se leen de `meta.fuentes` (registrados en general.js con su `tipo`), no
   * de una lista escrita aquí: si mañana cambia el índice de World Skate, sale
   * de ahí.
   * ------------------------------------------------------------------ */
  /* Documentos oficiales, según el tipo con el que se registraron en
   * general.js. Se separa lo que tiene descarga de lo que solo está en el
   * índice (Elements Value 2027 no tiene PDF propio), porque son dos cosas
   * distintas y el recuento tiene que ser verdad. */
  function documentos(temporada) {
    var d = datosDe(temporada);
    var comunes = [], dis = [], indice = [], otros = [], sinDescarga = [];
    ((d && d.fuentes) || []).forEach(function (f) {
      var base = { titulo: f.titulo, url: f.url,
                   fecha_consulta: f.fecha_consulta, estado: f.estado,
                   nota: f.nota || "",
                   /* El índice de World Skate abre los PDF con «?download=»;
                      si no lo lleva, el título está publicado pero el fichero
                      no: se cuenta aparte y no se le inventa una URL. */
                   conDescarga: /[?&]download=/.test(f.url || "") };
      var t = f.tipo;
      if (t === "comun") {
        if (base.conDescarga) comunes.push(base); else sinDescarga.push(base);
      }
      else if (t === "disciplina") dis.push(base);
      else if (t === "indice") indice.push(base);
      else otros.push(base);
    });
    return {
      indice: indice, comunes: comunes, disciplinas: dis, otros: otros,
      sinDescarga: sinDescarga,
      /* Los 13 documentos oficiales con descarga: 8 de disciplina y 5 comunes. */
      totalConDescarga: comunes.length + dis.length,
      totalListados: comunes.length + dis.length + sinDescarga.length
    };
  }

  /* ------------------------------------------------------------------
   * 6. Niveles de una federación para una disciplina.
   *
   * Recorre TODOS los alias de la disciplina y los concatena: si una
   * federación usara «solo_danza» y otra «solo_dance», aquí salen las dos.
   * Las claves que no son disciplina (categorias, xou, planned, nota) NO se
   * cuelan: para eso está esDisciplina().
   * ------------------------------------------------------------------ */
  function nivelesDe(datos, fedId, c) {
    var k = clave(c);
    if (!k || !datos) return [];
    var a = (datos.autonomicas || {})[fedId];
    var nv = (a && a.niveles) || {};
    var salida = [];
    DISCIPLINAS.forEach(function (dis) {
      if (dis.clave !== k) return;
      /* Todas las claves de datos que apuntan a esta disciplina. */
      Object.keys(ALIAS).forEach(function (alias) {
        if (ALIAS[alias] !== k) return;
        var v = nv[alias];
        if (!Array.isArray(v)) return;
        v.forEach(function (x) {
          if (!esFilaNivel(x)) return;
          salida.push({
            clave: alias,             /* la clave tal como venía: se ve de dónde sale */
            etiqueta: x.etiqueta || x.nivell,
            fila: x
          });
        });
      });
    });
    return salida;
  }

  /* ------------------------------------------------------------------
   * 7. Federaciones que tienen datos de una disciplina, ordenadas por número
   *    de niveles de mayor a menor (que es como se lee mejor: primero las que
   *    tienen más que contar).
   * ------------------------------------------------------------------ */
  function federacionesDe(temporada, c) {
    var d = datosDe(temporada);
    if (!d) return [];
    var salida = [];
    Object.keys(d.autonomicas || {}).forEach(function (fedId) {
      var a = d.autonomicas[fedId];
      var n = nivelesDe(d, fedId, c);
      if (!n.length) return;
      var nv = a.niveles || {};
      var nombres = nv.nombre_modalidad || {};
      /* El nombre de la modalidad lo pone la federación en su idioma; se
         busca con cualquiera de los alias. */
      var nombrePropio = "";
      Object.keys(ALIAS).forEach(function (alias) {
        if (!nombrePropio && ALIAS[alias] === clave(c) && nombres[alias]) nombrePropio = nombres[alias];
      });
      salida.push({
        id: fedId,
        nombre: a.nombre || fedId,
        niveles: n.length,
        aviso: n.pendientes || 0,
        estado: nv.estado || a.estado || "",
        nombrePropio: nombrePropio,
        documento: a.documento || "",
        url_documento: a.url_documento || "",
        fuente: nv.fuente || "",
        esPendiente: nv.estado === "pendiente",
        /* La clave de datos desde la que salen los niveles, por si hay que
           mostrarla. */
        claves: n.map(function (x) { return x.clave; })
                  .filter(function (x, i, arr) { return arr.indexOf(x) === i; })
      });
    });
    salida.sort(function (x, y) {
      if (y.niveles !== x.niveles) return y.niveles - x.niveles;
      return String(x.nombre).localeCompare(String(y.nombre), "es");
    });
    return salida;
  }

  /* ------------------------------------------------------------------
   * 8. Recuento con significado de una disciplina.
   *
   * Todo sale de los datos; si no hay algo, se dice que no lo hay en vez de
   * poner un 0 que parece un dato.
   * ------------------------------------------------------------------ */
  function recuento(temporada, c) {
    var d = datosDe(temporada);
    var k = clave(c);
    var feds = federacionesDe(temporada, k);
    var res = {
      clave: k,
      categorias: 0,
      programas: 0,
      reglas: 0,
      federaciones: feds.length,
      niveles: feds.reduce(function (a, f) { return a + f.niveles; }, 0),
      sinAutonomicos: feds.length === 0
    };
    if (!d || !k) return res;

    var m = (d.modalidades || {})[k];
    if (m) {
      res.reglas = (m.requisitos_musicales || []).length;
      var progs = m.programas || {};
      res.programas = Object.keys(progs).length;
      /* «categorías con duración»: cuántas filas de duración publica el
         documento de la disciplina. No es el total de la pantalla de Rangos
         (que mezcla nacional y autónomo): es solo lo de esta disciplina. */
      Object.keys(progs).forEach(function (p) {
        var pr = progs[p] || {};
        if (pr.duracion) res.categorias += Object.keys(pr.duracion).length;
        else if (Array.isArray(pr.duracion)) res.categorias += pr.duracion.length;
      });
    }
    return res;
  }

  /* ------------------------------------------------------------------
   * 9. Lo que una federación tiene Y NO es disciplina.
   *
   * `categorias` aparece con tres formas distintas según la federación
   * (objeto con `minimos_tvp`, objeto con las edades como claves, y array de
   * filas). Se normaliza para LEERLAS IGUAL, sin inventar ni tirar nada: cada
   * entrada conserva su texto y su nota de origen.
   * ------------------------------------------------------------------ */
  function normalizarCategorias(v) {
    var salida = [], forma = "";
    if (!v) return { filas: salida, forma: forma };
    if (Array.isArray(v)) {
      forma = "filas";
      v.forEach(function (x) {
        if (!x) return;
        salida.push({ etiqueta: x.etiqueta || x.nivell || "",
                      texto: x.texto || "",
                      estado: x.estado || "" });
      });
      return { filas: salida, forma: forma };
    }
    if (typeof v === "object") {
      /* Objeto con metadatos: las claves que NO son metadatos son los datos. */
      var META = { estado: 1, fuente: 1, nota: 1, fecha_verificacion: 1 };
      if (v.minimos_tvp && typeof v.minimos_tvp === "object") {
        forma = "minimos_tvp";
        Object.keys(v.minimos_tvp).forEach(function (k) {
          var val = v.minimos_tvp[k];
          salida.push({ etiqueta: k,
                        texto: (typeof val === "number" ? seg(val) : String(val)),
                        estado: v.estado || "" });
        });
        return { filas: salida, forma: forma, nota: v.nota || "" };
      }
      /* Un solo dato suelto en la raíz (Madrileña guarda «Benjamín» ahí). */
      var sueltas = Object.keys(v).filter(function (k) { return !META[k]; });
      if (sueltas.length) {
        forma = sueltas.length === 1 && sueltas[0] === "solo_danza_danzas"
          ? "danzas" : "directo";
        sueltas.forEach(function (k) {
          var val = v[k];
          if (val && typeof val === "object") {
            salida.push({ etiqueta: k,
                          texto: val.texto || "",
                          estado: val.estado || v.estado || "" });
          } else {
            salida.push({ etiqueta: k, texto: String(val),
                          estado: v.estado || "" });
          }
        });
      }
      return { filas: salida, forma: forma, nota: v.nota || "" };
    }
    return { filas: salida, forma: forma };
  }

  function programasPropios(temporada, fedId) {
    var d = datosDe(temporada);
    if (!d) return [];
    var a = (d.autonomicas || {})[fedId];
    if (!a) return [];
    var salida = [];

    var nv = a.niveles || {};
    Object.keys(nv).forEach(function (k) {
      if (META_NIVELES[k]) return;
      if (esDisciplina(k)) return;
      var meta = NO_DISCIPLINA[k];
      if (!meta) return;                 /* clave desconocida: no se inventa título */
      var info;
      if (k === "categorias") info = normalizarCategorias(nv[k]);
      else if (Array.isArray(nv[k])) {
        info = { filas: nv[k].map(function (x) {
                   return { etiqueta: (x && (x.etiqueta || x.nivell)) || "",
                            texto: (x && x.texto) || "", estado: (x && x.estado) || "" };
                 }), forma: "filas" };
      } else {
        info = { filas: [], forma: typeof nv[k] };
      }
      /* Si además está a nivel de federación (que es el caso de
         `categorias` en 5 de las 11), se lee también esa forma y se
         preferencian sus datos: son los mismos, con más nota. */
      var fed = (k === "categorias" && a.categorias) ? normalizarCategorias(a.categorias) : null;
      if (fed && fed.filas.length) info = fed;
      salida.push({
        clave: k, titulo: meta.titulo, que: meta.que,
        filas: info.filas, forma: info.forma,
        nota: info.nota || "",
        fuente: (nv.fuente || a.categorias && a.categorias.fuente) || ""
      });
    });
    return salida;
  }

  /* ------------------------------------------------------------------
   * 10. Las dos categorías oficiales de Show.
   *
   * NO están escritas aquí: se leen de los tags de PROGRAMA de §7.7
   * (nomenclatura RFEP), que es donde el dato ya las nombra. Si algún día
   * dejan de estar, aquí no hay nada y la app lo dice.
   * ------------------------------------------------------------------ */
  function subcategoriasShow(temporada) {
    var d = datosDe(temporada);
    var nom = (d && d.nomenclatura) || null;
    var g = nom && nom.rfep && nom.rfep.grupos;
    if (!g || !Array.isArray(g.campos)) return [];
    var salida = [];
    g.campos.forEach(function (c) {
      if (!c || !c.tags) return;
      c.tags.forEach(function (t) {
        if (!t || !t.tag) return;
        if (t.tag !== "SWP" && t.tag !== "SWG") return;
        salida.push({ tag: t.tag, nombre: t.significado || t.tag });
      });
    });
    return salida;
  }

  /* ------------------------------------------------------------------
   * 11. Los tres avisos de la franja.
   *
   * Solo los tres acordados. Si algún día cambian, se cambia la lista; no se
   * generan avisos nuevos automáticamente, porque un aviso que aparece solo
   * por un cambio de recuento asusta sin motivo.
   * ------------------------------------------------------------------ */
  function avisos(temporada) {
    var d = datosDe(temporada);
    var salida = [];

    /* 1. La RFEP no ha publicado la temporada. */
    var rfep = MDS.regl.indice.temporadas.filter(function (t) { return t.id === temporada; })[0];
    if (rfep && rfep.rfep && rfep.rfep.estado === "pendiente") {
      salida.push({ texto: rfep.rfep.nota || "", url: rfep.rfep.url || "" });
    }

    /* 2. Federaciones con un documento viejo sin vigencia confirmada. */
    var viejas = [];
    Object.keys((d && d.autonomicas) || {}).forEach(function (k) {
      var a = d.autonomicas[k];
      var nv = a.niveles || {};
      if (nv.estado !== "pendiente") return;
      viejas.push({ nombre: a.nombre, documento: a.documento || "" });
    });
    if (viejas.length) {
      salida.push({
        texto:T("tax.docViejo",
          { n: viejas.map(function (v) { return v.nombre; }).join(", "),
            a: (viejas[0].documento.match(/\b(19|20)\d{2}\b/) || ["—"])[0] },
          "{n}: su documento es de {a} y la vigencia de la temporada no " +
          "está confirmada"),
        url: viejas[0].url_documento || ""
      });
    }

    /* 3. Una federación cuya nomenclatura propia no está confirmada.
       Se busca en la lista de pendientes real (no en un texto escrito aquí):
       el pendiente que dice que no se sabe si delega en la RFEP. */
    var pend = (d && d.pendientes) || [];
    var sinNom = pend.filter(function (p) {
      return p && typeof p.texto === "string" &&
        /nomenclatura propia o delega/i.test(p.texto);
    })[0];
    if (sinNom) {
      salida.push({ texto: sinNom.texto, url: sinNom.url || "" });
    }

    return salida;
  }

  /* ------------------------------------------------------------------
   * 12. Las cuentas de la franja.
   *
   * Se calculan aquí y NO se escriben a mano, para que no se puedan quedar
   * desfasadas. La unidad es explícita: son FILAS DE RANGO, es decir una
   * combinación modalidad × programa × categoría en el nivel nacional, o un
   * nivel de federación en el autonómico. No son documentos ni disciplinas.
   * ------------------------------------------------------------------ */
  function cuentas(temporada) {
    var d = datosDe(temporada);
    var res = { nacionales: 0, autonomicos: 0, confirmedos: 0, pendientes: 0,
                filasNivel: 0, filasCategoria: 0, total: 0 };
    if (!d) return res;
    var reg = MDS.motores.regulacion;

    /* ---------- nivel nacional ----------
     * Se cuenta con la MISMA API que usa la pantalla de Rangos (modalidades ×
     * programas × categorías), a propósito: si se calculara de otra forma, un
     * día los dos sitios dirían números distintos. */
    if (reg && typeof reg.modalidades === "function") {
      reg.modalidades(temporada).forEach(function (m) {
        reg.programas(temporada, m.id).forEach(function (prog) {
          reg.categorias(temporada, m.id).forEach(function (cat) {
            var r = reg.rango(temporada, cat, m.id, prog.id);
            if (!r || r.estado === "no_aplica") return;
            res.nacionales++;
            if (r.estado !== "confirmado") res.pendientes++;
          });
        });
      });
    }

    /* ---------- nivel autonómico ---------- */
    var aut = d.autonomicas || {};
    Object.keys(aut).forEach(function (fk) {
      var nv = (aut[fk].niveles) || {};
      Object.keys(nv).forEach(function (k) {
        if (META_NIVELES[k]) return;
        var v = nv[k];
        if (!Array.isArray(v)) return;
        var filas = v.filter(esFilaNivel);
        if (!filas.length) return;
        /* Las que NO son disciplina se cuentan aparte: son requisitos por
           edad. La pantalla de Rangos las enseña (por eso 118 y no 107), pero
           en el mapa no pueden aparecer como una disciplina más. */
        if (esDisciplina(k)) res.filasNivel += filas.length;
        else res.filasCategoria += filas.length;
        filas.forEach(function (x) {
          res.autonomicos++;
          if (x.estado && x.estado !== "confirmado") res.pendientes++;
        });
      });
    });

    res.total = res.nacionales + res.autonomicos;
    res.confirmados = res.total - res.pendientes;
    return res;
  }

  MDS.motores.taxonomia = {
    DISCIPLINAS: DISCIPLINAS,
    ALIAS: ALIAS,
    NO_DISCIPLINA: NO_DISCIPLINA,
    clave: clave,
    esDisciplina: esDisciplina,
    disciplinas: disciplinas,
    disciplinaPorClave: disciplinaPorClave,
    documentos: documentos,
    nivelesDe: nivelesDe,
    federacionesDe: federacionesDe,
    recuento: recuento,
    programasPropios: programasPropios,
    normalizarCategorias: normalizarCategorias,
    subcategoriasShow: subcategoriasShow,
    avisos: avisos,
    cuentas: cuentas
  };
})();