/* MusicDetectStudio — Inventario y snapshots de la biblioteca.
 *
 * QUÉ ES (Y QUÉ NO)
 *
 * El inventario es una LISTA DE REFERENCIAS: nombre, identificador, ruta,
 * metadatos que la fuente dice y poco más. NO contiene archivos de audio, ni
 * enlaces firmados, ni cookies, ni nada que sirva para tener la música.
 *
 * Un snapshot es el inventario congelado en una fecha. Sirve para una cosa muy
 * concreta: poder decir qué música había disponible cuando se hizo una prueba,
 * aunque la fuente después haya cambiado. Sin eso, una validación de detector
 * hecha en marzo no se puede repetir en junio.
 *
 * Por qué todo esto es un módulo PURO:
 *   - Lo que se guarda en un proyecto es una REFERENCIA. Si una fuente
 *     desaparece, el proyecto sigue ahí con su referencia, marcada como
 *     «fuente no disponible». Nunca se borra un proyecto porque una fuente
 *     dejó de estar en línea.
 *   - Un `null` significa «la fuente no lo dice». Nunca se rellena con 0, ni
 *     con una estimación, ni con el nombre del fichero.
 */
(function (raiz) {
  "use strict";

  var VERSION = 1;

  function n(x, porDefecto) {
    var v = typeof x === "number" ? x : parseFloat(x);
    return isFinite(v) ? v : (porDefecto === undefined ? 0 : porDefecto);
  }

  function txt(codigo, clave, reserva, vars) {
    /* El orden de `T()` es `T(clave, variables, reserva)`. Poner la reserva en
     * segundo lugar hacía que `T` la tomara por un objeto de variables y la
     * sustitución salía literal: «Pieza: {n}» en vez del nombre de la pieza. */
    try {
      if (typeof T === "function") return T(clave, vars, reserva);
    } catch (e) { /* sin i18n */ }
    return reserva;
  }

  /* ------------------------------------------------------------------
   * Procedencia
   *
   * QUÉ ES Y QUÉ NO ES
   *
   * La Biblioteca de MDS NO es una biblioteca de música libre. Es una puerta a
   * música que está en fuentes externas accesibles, y esas fuentes pueden
   * contener música comercial o conocida. Que el catálogo sea openly legible no
   * dice NADA sobre si cada obra es libre, con derechos, o de lo que sea: MDS no
   * lo sabe y no va a suponerlo.
   *
   * Por eso aquí hay TRES cosas, y solo tres, que se distinguen a propósito:
   *
   *   1. Que la FUENTE se puede leer.      → `acceso_fuente`
   *   2. Que la fuente DECLARA una licencia. → `estado_licencia`
   *   3. Que no hay información.             → `NO_INDICADA`
   *
   * Y hay una cuarta cosa que NO existe aquí, aposta: una clasificación de
   * música «permitida» o «prohibida». MDS no la puede hacer y no la va a
   * hacer: no verifica derechos, no concede permisos y no los deniega.
   *
   * LO MÁS IMPORTANTE: nada de esto BLOQUEA NADA. Un tema sin información
   * jurídica se puede montar, exportar y mezclar con otros como cualquier otro.
   * `puedeUsar` siempre es true cuando hay referencia. La procedencia se
   * conserva y se muestra; no es una puerta.
   * ---------------------------------------------------------------- */

  var JURIDICO = {
    /* La fuente no dice nada sobre derechos. Es el caso normal, no un fallo. */
    NO_INDICADA: {
      id: "NO_INDICADA",
      nota: T("biblioteca.sinDerechos", "La fuente no indica información sobre derechos.")
    },
    /* La fuente DECLARA algo. Se copia TAL CUAL y se atribuye a la fuente. MDS
     * no lo verifica, no lo amplía y no lo interpreta. */
    DECLARADA_POR_FUENTE: {
      id: "DECLARADA_POR_FUENTE",
      nota: T("biblioteca.conDerechos", "La fuente declara información sobre derechos. SkateDS la reproduce tal cual y no la verifica.")
    }
  };

  /* Lo que el audio puede aportar, o no, además de metadatos. Una fuente puede
   * dar audio, catálogo, o las dos cosas. Que no dé audio NO significa que no
   * sirva: un catálogo sin audio es perfectamente válido para referenciar. */
  var APORTA = {
    AUDIO: "audio",
    CATALOGO: "catalogo",
    AMBOS: "ambos"
  };

  function aporta(tipo) {
    if (tipo === "local_usuario") return APORTA.AUDIO;
    /* Drive: se listingan nombres (catálogo) y se puede descargar el archivo
     * (audio). Para MDS, el acceso directo a audio no existe: hay que
     * descargar. */
    if (tipo === "gdrive_publico") return APORTA.AMBOS;
    if (tipo === "http_manifiesto") return APORTA.AMBOS;
    return APORTA.CATALOGO;
  }

  /* Construye el bloque de procedencia.
   *
   * `declarado` es lo que la fuente dice, VERBATIM. Si viene vacío, se queda
   * en `null` y el estado es NO_INDICADA. MDS no normaliza, no traduce y no
   * deduce: «CC BY 4.0» se guarda como «CC BY 4.0», y «todos los derechos
   * reservados» se guarda como eso, sin Discrete que es lo mismo o distinto. */
  function procedencia(fuente, datosFuente) {
    var d = datosFuente || {};
    var declarado = d.licencia || d.licence || d.derechos || d.copyright || null;
    var hay = typeof declarado === "string" && declarado.trim().length > 0;
    var f = fuente || {};
    return {
      /* 1) ¿Se puede leer la fuente? Es un hecho técnico, no jurídico. */
      acceso_fuente: f.estado || "NO_VERIFICADA",
      fuente_id: f.id || "",
      fuente_nombre: f.nombre || "",
      fuente_tipo: f.tipo || "",
      /* 2) y 3) Lo que la fuente declara, o que no declara nada. */
      estado_licencia: hay ? JURIDICO.DECLARADA_POR_FUENTE.id : JURIDICO.NO_INDICADA.id,
      /* Verbatim. attributed: siempre dice QUIÉN lo ha dicho. */
      licencia: hay ? String(declarado).trim() : null,
      declarada_por: hay ? (d.licencia_por || f.nombre || "la fuente") : null,
      url_declaracion: d.url_licencia || null,
      fecha_consulta: new Date().toISOString(),
      /* Lo que MDS NO hace, dicho en el dato, para que quien lo lea lo sepa. */
      mds_verifica: false,
      mds_concede_uso: null,
      nota: hay
        ? JURIDICO.DECLARADA_POR_FUENTE.nota
        : JURIDICO.NO_INDICADA.nota,
      /* Clave para leerlo en pantalla con el idioma de la persona. */
      etiqueta_estado: hay ? "JURIDICO_DECLARADA" : "JURIDICO_NO_INDICADA"
    };
  }

  /* Lo que la fuente puede aportar. Se guarda por pieza, no por fuente, porque
   * un mismo catálogo puede tener una entrada con audio enlazado y otra que solo
   * sea una ficha. */
  function aportaPieza(bruto) {
    var b = bruto || {};
    if (b.audio_url || b.url_audio || b.enlace_audio) return APORTA.AMBOS;
    if (b.mime && /\b(audio|video)\b/i.test(b.mime)) return APORTA.AMBOS;
    return APORTA.CATALOGO;
  }

  /* ------------------------------------------------------------------
   * Mezclar piezas de fuentes distintas
   *
   * El caso normal: música X de una fuente y música Y de otra, en el mismo
   * proyecto. Cada una conserva SU procedencia, y el montaje no se bloquea
   * porque a una le falte información jurídica y a otra no.
   *
   * Esto NO es una mezcla de archivos: es una lista de referencias. No hay
   * audio aquí ni puede haberlo.
   * ---------------------------------------------------------------- */
  function mezclar(listas) {
    var salida = [];
    var repetidas = [];
    var vistas = {};
    (listas || []).forEach(function (lista) {
      (lista || []).forEach(function (p) {
        if (!p || !p.clave) return;
        if (vistas[p.clave]) { repetidas.push(p.clave); return; }
        vistas[p.clave] = 1;
        /* La procedencia es de la pieza, no de la lista: aunque venga agrupada
         * por fuente, cada elemento la lleva consigo. */
        salida.push(p);
      });
    });
    return {
      piezas: salida,
      total: salida.length,
      repetidas: repetidas,
      fuentes: (function () {
        var ids = {};
        salida.forEach(function (p) {
          if (p.procedencia && p.procedencia.fuente_id) ids[p.procedencia.fuente_id] = 1;
        });
        return Object.keys(ids);
      })()
    };
  }

  /* ¿Se puede montar una pieza? SIEMPRE que haya referencia.
   *
   * Esta función existe para que quede escrito y probado. Un día alguien
   * querrá poner aquí un «si no hay licencia, no puedes usarlo», y esta prueba
   * se lo impide. La procedencia se MUESTRA; no es una puerta. */
  function puedeUsar(pieza) {
    if (!pieza || !pieza.clave) return false;
    /* Lo único que impide usar una pieza es que no exista. Nada más. */
    return true;
  }

  /* ------------------------------------------------------------------
   * Un elemento del inventario
   *
   * Cada campo es o lo que la fuente dijo, o `null`. Se distingue a propósito
   * «no lo sé» de «vale cero»: un BPM de 0 no existe, así que `bpm: null`.
   * ---------------------------------------------------------------- */
  function elemento(fuenteId, bruto, contexto) {
    var b = bruto || {};
    var c = contexto || {};
    var nombre = String(b.nombre || b.title || b.name || "").trim();
    var idExterno = String(b.id_externo || b.idExterno || b.id || "").trim();
    return {
      fuente_id: fuenteId,
      id_externo: idExterno,
      /* Clave única para poder comparar inventarios: fuente + id externo. Sin
       * ella no se puede saber si un elemento es el mismo de antes. */
      clave: fuenteId + ":" + idExterno,
      nombre: nombre,
      ruta: b.ruta || b.path || null,
      carpeta: b.carpeta || b.folder || null,
      tipo: b.tipo || b.mime || b.mimeType || null,
      /* Tamaño y fecha solo si la fuente los da. `null` significa que no los
       * dio, no que valen cero. */
      bytes: (b.bytes !== undefined && b.bytes !== null && isFinite(n(b.bytes, -1)) && n(b.bytes, -1) >= 0)
             ? n(b.bytes) : null,
      modificado: b.modificado || b.modifiedTime || null,
      duracion: (b.duracion !== undefined && n(b.duracion, -1) >= 0) ? n(b.duracion) : null,
      bpm: (b.bpm !== undefined && n(b.bpm, -1) > 0) ? n(b.bpm) : null,
      compas: b.compas || null,
      /* Aquí se acabó. Todo lo de derechos, licencias y titularidad NO existe
       * en este dato y no se puede añadir: MDS no lo sabe y no lo va a
       * suponer. */
      meta: b.meta && typeof b.meta === "object" ? b.meta : {},
      /* Si la fuente dice que necesita autenticación, se anota. No se intenta
       * nada para CONSEGUIRLO. */
      acceso: b.acceso === "publico" ? "publico" : "restringido",
      /* Qué puede dar esta fuente: audio, catálogo, o las dos cosas. Que solo
       * dé catálogo NO la invalida: referenciar un catálogo sin descargar es
       * un uso normal y completo. */
      aporta: aportaPieza(b),
      /* El enlace al AUDIO, si la fuente lo da. Se conserva como REFERENCIA,
       * y hace dos cosas: que el botón de descarga sepa si puede funcionar, y
       * que quien quiera la pieza pueda abrirla.
       *
       * Esto NO descarga nada. Es una dirección, como el `id_externo`. Que
       * este dato llegue hasta aquí es lo que permite que «Descargar música»
       * sepa si tiene sentido ofrecerlo. */
      url_audio: b.url_audio || b.enlace_audio || b.url_descarga || null,
      /* La procedencia va CON LA PIEZA, no con la fuente. Esto es lo que hace
       * que una música de Drive y otra de otra plataforma se puedan mezclar sin
       * que se pierdan de vista de dónde vino cada una. */
      procedencia: procedencia(
        { id: fuenteId,
          /* El estado de la fuente lo trae el inventario, no el elemento: se
           * acaba de leer, y una pieza consultada de una fuente caída no
           * puede salir diciendo que la fuente no está comprobada. */
          nombre: c.nombre || b.fuente_nombre || null,
          tipo: c.tipo || b.fuente_tipo || null,
          estado: c.estado || b.fuente_estado || null },
        b)
    };
  }

  /* ------------------------------------------------------------------
   * Construir el inventario a partir de lo que devolvió la fuente
   * ---------------------------------------------------------------- */
  /* ------------------------------------------------------------------
   * El árbol de carpetas de una fuente
   *
   * `niveles` es lo que ya se ha LEÍDO, indexado por id de carpeta (la raíz
   * es la cadena vacía): `{leido, carpetas:[{id_externo,nombre}], piezas:[]}`.
   * `ruta` es el camino abierto, de la raíz a la carpeta en la que se está.
   *
   * Devuelve la lista ORDENADA de nodos que hay que pintar, cada uno con sus
   * hijos inmediatos ya resueltos. Solo entra lo que está leído: un nivel que
   * no se ha abierto no se enseña, y al abrirlo se pide. Así una biblioteca
   * con 400 carpetas no se lee entera nunca.
   *
   * Va aquí, y no en la interfaz, porque es decisión —qué se enseña, en qué
   * orden y hasta qué profundidad— y porque así se puede probar sin pantalla.
   * ------------------------------------------------------------------ */
  function arbol(niveles, ruta) {
    var mapa = niveles || {};
    var camino = ruta || [];
    var nodos = [];
    var raiz = mapa[""];
    if (raiz && raiz.leido) {
      nodos.push({ id: "", nombre: null, raiz: true, abierto: camino.length === 0,
                   carpetas: (raiz.carpetas || []).slice(),
                   piezas: (raiz.piezas || []).slice(),
                   cuenta: _cuenta(raiz), leido: true });
    }
    for (var i = 0; i < camino.length; i++) {
      var paso = camino[i];
      var id = paso && paso.id !== undefined ? paso.id : paso;
      var n = mapa[id] || null;
      /* Un nivel del camino que no se ha leído (o que ya no existe en la
       * fuente) NO se inventa: se salta, y quien llama lo ve como un hueco en
       * el camino en vez de como una carpeta con contenido inventado. */
      if (!n || !n.leido) {
        nodos.push({ id: id, nombre: (paso && paso.nombre) || id, raiz: false,
                     abierto: false, ausente: true, carpetas: [], piezas: [],
                     cuenta: null, leido: false });
        continue;
      }
      var abierto = (i === camino.length - 1);
      nodos.push({ id: id, nombre: (paso && paso.nombre) || id, raiz: false,
                   abierto: abierto, ausente: false,
                   carpetas: (n.carpetas || []).slice(),
                   piezas: abierto ? (n.piezas || []).slice() : [],
                   cuenta: _cuenta(n), leido: true });
    }
    return nodos;
  }

  function _cuenta(n) {
    return { carpetas: (n.carpetas || []).length, piezas: (n.piezas || []).length };
  }

  /* Cuenta cuántos niveles hay que pedir para tener abierto el camino entero.
   * Sirve para no tener Discover abierto y que se note. */
  function faltanPorLeer(niveles, ruta) {
    var mapa = niveles || {};
    var faltan = 0;
    (ruta || []).forEach(function (paso) {
      var id = paso && paso.id !== undefined ? paso.id : paso;
      var n = mapa[id];
      if (!n || !n.leido) faltan += 1;
    });
    return faltan;
  }

  function inventario(fuenteId, elementos, meta) {
    var m = meta || {};
    /* El contexto se pasa a cada elemento para que su procedencia sepa de qué
     * fuente viene y en qué estado estaba cuando se leyó. */
    var ctx = { nombre: m.nombre || null, tipo: m.tipo || null,
                estado: m.estado_fuente || null };
    var lista = (elementos || []).map(function (e) {
      return elemento(fuenteId, e, ctx);
    });
    /* Sin identificador no se puede seguir una pieza: no es un dato que MDS
     * pueda inventar, así que se queda fuera del inventario y se cuenta
     * aparte. Perder un nombre no es grave; inventar un identificador, sí. */
    var sinId = lista.filter(function (e) { return !e.id_externo; }).length;
    lista = lista.filter(function (e) { return !!e.id_externo; });
    return {
      v: VERSION,
      fuente_id: fuenteId,
      fecha: m.fecha || new Date().toISOString(),
      /* Lo que la fuente dice de sí misma, tal cual. Sin Ibero. */
      nombre_fuente: m.nombre || null,
      total: lista.length,
      omitidos_sin_id: sinId,
      elementos: lista,
      /* Lo que la fuente NO ha dicho, dicho aquí para que se vea el hueco. */
      sin_bpm: lista.filter(function (e) { return e.bpm === null; }).length,
      sin_duracion: lista.filter(function (e) { return e.duracion === null; }).length
    };
  }

  /* ------------------------------------------------------------------
   * Comparar el inventario de antes con el de ahora
   *
   * Esto es lo que detecta que una fuente ha cambiado. Y lo detecta por
   * CLAVE, no por posición: un Drive reordena los archivos, y comparar por
   * posición daría «todo ha cambiado» cada vez.
   * ---------------------------------------------------------------- */
  function comparar(anterior, nuevo) {
    var a = anterior && anterior.elementos ? anterior.elementos : [];
    var b = nuevo && nuevo.elementos ? nuevo.elementos : [];
    var porClaveA = {}, porClaveB = {};
    a.forEach(function (e) { porClaveA[e.clave] = e; });
    b.forEach(function (e) { porClaveB[e.clave] = e; });

    var nuevos = [], quitados = [], cambiados = [], iguales = 0;
    b.forEach(function (e) {
      var prev = porClaveA[e.clave];
      if (!prev) { nuevos.push(e.clave); return; }
      if (haCambiado(prev, e)) cambiados.push({ clave: e.clave, cambios: diferencias(prev, e) });
      else iguales++;
    });
    a.forEach(function (e) { if (!porClaveB[e.clave]) quitados.push(e.clave); });

    return {
      sin_inventario_previo: !anterior || !anterior.elementos,
      total_antes: a.length,
      total_ahora: b.length,
      nuevos: nuevos,
      quitados: quitados,
      cambiados: cambiados,
      iguales: iguales,
      /* «Ha cambiado» NO es lo mismo que «ha desaparecido una pieza». Lo
       * primero es normal; lo segundo puede ser un problema de la fuente. */
      cambio: (nuevos.length || quitados.length || cambiados.length) > 0
    };
  }

  /* Solo estos campos cuentan como «cambio». Los de estado (`acceso`) no: que
   * una fuente pase a pedir acceso no convierte la pieza en otra. */
  var CAMPOS_COMPARADOS = ["nombre", "bytes", "modificado", "duracion", "bpm", "compas"];

  function diferencias(prev, ahora) {
    var out = [];
    CAMPOS_COMPARADOS.forEach(function (k) {
      var a = prev[k] === undefined ? null : prev[k];
      var b = ahora[k] === undefined ? null : ahora[k];
      if (a !== b) out.push({ campo: k, antes: a, ahora: b });
    });
    return out;
  }

  function haCambiado(prev, ahora) {
    return diferencias(prev, ahora).length > 0;
  }

  /* ------------------------------------------------------------------
   * La referencia: lo único que entra en un proyecto
   *
   * Un proyecto NO contiene el archivo de audio. Contiene esto: un puntero, un
   * nombre y unos metadatos. Si la fuente desaparece, esto sigue siendo cierto,
   * y el proyecto se puede seguir abriendo y EDITANDO. Lo único que se pierde
   * es poder escuchar el original otra vez, y eso se dice con claridad en
   * pantalla, en vez de romper el proyecto.
   * ---------------------------------------------------------------- */
  function referencia(fuente, elementoInv) {
    var f = fuente || {};
    var e = elementoInv || {};
    return {
      v: VERSION,
      /* De dónde viene. */
      origen: "fuente_externa",
      fuente_id: f.id || "",
      fuente_nombre: f.nombre || "",
      fuente_tipo: f.tipo || "",
      /* El puntero. La URL canónica de la pieza en la fuente, NO una descarga. */
      id_externo: e.id_externo || "",
      url: e.url || "",
      nombre: e.nombre || "",
      /* Metadatos que la fuente dio. Si no los dio, `null`. */
      bpm_fuente: e.bpm === undefined ? null : e.bpm,
      compas_fuente: e.compas === undefined ? null : e.compas,
      duracion_fuente: e.duracion === undefined ? null : e.duracion,
      bytes: e.bytes === undefined ? null : e.bytes,
      modificado: e.modificado || null,
      /* Cuándo se creó la referencia. NO cuándo se consultó la fuente: eso es
       * otro dato, y son cosas distintas. */
      fecha: new Date().toISOString(),
      /* Si el proyecto se guardó y la fuente luego dejó de estar, aquí se
       * anota el estado. El proyecto NO se borra ni se toca por eso. */
      fuente_estado: f.estado || null,
      fuente_comprobada: f.ultima_comprobacion || null,
      /* LA PROCEDENCIA, entera, en la referencia. Esto es lo que hace que la
       * procedencia sobreviva al proyecto, al guardado, a la exportación y al
       * montaje: va dentro de la pieza, no en un sitio aparte que se pueda
       * perder. */
      procedencia: e.procedencia || procedencia(f, e),
      /* Qué puede dar esta fuente: audio, catálogo o ambos. */
      aporta: e.aporta || aporta(f.tipo)
    };
  }

  /* La referencia que se guarda en un tema del proyecto.
   *
   * Un tema del proyecto puede venir de tres sitios y los tres se guardan con
   * el mismo formato: un archivo que aporta el usuario, una fuente externa, o
   * un catálogo. Así el editor, el montaje y la exportación no tienen que
   * preguntar de dónde salió cada música. */
  function referenciaTema(p) {
    if (!p) return null;
    return {
      origen: p.origen || "fuente_externa",
      fuente_id: p.fuente_id || "",
      fuente_nombre: p.fuente_nombre || "",
      id_externo: p.id_externo || "",
      url: p.url || "",
      /* Procedencia tal cual. Si no la hay (un archivo del usuario), se
       * construye una mínima que dice exactamente eso, sin inventar nada. */
      procedencia: p.procedencia || procedencia(
        { id: p.fuente_id || "", nombre: p.fuente_nombre || "",
          tipo: p.origen === "usuario" ? "local_usuario" : (p.fuente_tipo || ""),
          estado: p.fuente_estado || null },
        p),
      aporta: p.aporta || (p.origen === "usuario" ? APORTA.AUDIO : APORTA.CATALOGO),
      fecha: p.fecha || new Date().toISOString()
    };
  }

  /* ¿La referencia sigue sirviendo de algo?
   *
   * Solo se responde con lo que se sabe. Con la fuente caída, la referencia
   * sirve para el HISTORIAL (qué música se usó, cuándo, con qué BPM anotado),
   * que es lo único que no depende de que la fuente esté en línea. */
  function vigencia(ref, fuenteActual) {
    var f = fuenteActual;
    if (!f) f = { estado: null };
    var estado = f.estado || "NO_VERIFICADA";
    var disponible = (estado === "DISPONIBLE" || estado === "CONTENIDO_CAMBIADO");
    return {
      estado: estado,
      disponible: disponible,
      /* Lo que se puede hacer con esta referencia ahora mismo. */
      permite_reanalizar: disponible,
      permite_descargar: disponible && !!(f.capacidades && f.capacidades.descargar),
      /* Siempre: los metadatos que se copiaron al proyecto están en el
       * proyecto, no en la fuente. */
      conserva_metadatos: true,
      texto: disponible
        ? txt("VIGENTE", "biblioteca.refVigente", "La fuente está disponible.")
        : txt("NO_VIGENTE", "biblioteca.refNoVigente",
              "Fuente externa no disponible actualmente. Los datos guardados siguen aquí.")
    };
  }

  /* ------------------------------------------------------------------
   * Snapshots
   *
   * Congelan el inventario en una fecha. NO contienen archivos de audio: solo
   * identificadores, nombres y los metadatos que la fuente ya había dado.
   * ---------------------------------------------------------------- */
  function snapshot(inv, meta) {
    var m = meta || {};
    var i = inv || { elementos: [] };
    return {
      v: VERSION,
      fecha: i.fecha || new Date().toISOString(),
      fuente_id: i.fuente_id,
      fuente_nombre: i.nombre_fuente,
      total: i.total || 0,
      /* Qué se selectede para validar. Es una MARCA, no un filtro: el snapshot
       * guarda el inventario entero y además dice qué se singled out. */
      seleccionados: (m.seleccionados || []).slice(),
      motivo: m.motivo || null,
      elementos: (i.elementos || []).map(function (e) {
        return {
          id_externo: e.id_externo,
          clave: e.clave,
          nombre: e.nombre,
          tipo: e.tipo,
          bytes: e.bytes,
          modificado: e.modificado,
          duracion: e.duracion,
          bpm: e.bpm,
          compas: e.compas,
          /* La procedencia también se guarda. Un snapshot sirve para saber qué
           * música había y de dónde venía; si al congelar se perdiera quién lo
           * declaró, el snapshot valdría la mitad. */
          procedencia: e.procedencia || null,
          aporta: e.aporta || null
        };
      })
    };
  }

  /* Un snapshot no puede pesar lo que pesa la música. Si alguna vez lo hiciera,
   * es un fallo de este módulo y aquí se ve. */
  function peso(snap) {
    return JSON.stringify(snap || {}).length;
  }

  var API = {
    VERSION: VERSION,
    /* Procedencia */
    JURIDICO: JURIDICO,
    APORTA: APORTA,
    procedencia: procedencia,
    aportaPieza: aportaPieza,
    aporta: aporta,
    mezclar: mezclar,
    puedeUsar: puedeUsar,
    /* Árbol de carpetas */
    arbol: arbol,
    faltanPorLeer: faltanPorLeer,
    /* Inventario y referencias */
    elemento: elemento,
    inventario: inventario,
    comparar: comparar,
    diferencias: diferencias,
    referencia: referencia,
    referenciaTema: referenciaTema,
    vigencia: vigencia,
    snapshot: snapshot,
    peso: peso
  };

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.biblioteca = API;

  /* Dual: como script en la app, y con `require` en Node para poder medirlo
   * entero sin navegador. Igual que `montaje.js`. */
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  }
})(typeof window !== "undefined" ? window : this);