/* MusicDetectStudio — Fuentes externas.
 *
 * QUÉ ES ESTO
 *
 * La Biblioteca NO es una lista de archivos guardados en la Raspberry. Es una
 * puerta a música que está en otro sitio. Para que eso no se convierta en una
 * dependencia estructural, aquí hay un REGISTRO: quién es la fuente, qué tipo
 * es, dónde está, en qué estado está y cuándo se miró por última vez.
 *
 * La URL de la fuente está en UN solo sitio, este. Si mañana se cambia Google
 * Drive por otra nube, se cambia aquí y en el adaptador: los motores musicales
 * no se tocan, el sistema de proyectos no se toca y no se pierde el historial.
 *
 * LO QUE ESTE MÓDULO NO HACE, Y POR QUÉ IMPORTA
 *
 *   - No verifica derechos, licencias ni titularidad. MDS no administra la
 *     fuente y no puede saber de quién es cada obra. Por eso no hay ni una
 *     palabra sobre «legal» o «ilegal» en todo el fichero, y no la habrá.
 *   - No descarga nada. Ni una petición de red.
 *   - No inventa datos: si una fuente no dice el BPM o la duración, aquí no
 *     aparece un BPM ni una duración.
 *
 * Es un módulo PURO: sin DOM, sin red, sin disco. Se mide entero en Node.
 */
(function (raiz) {
  "use strict";

  var VERSION = 1;

  /* ------------------------------------------------------------------
   * Los estados de una fuente
   *
   * Son estados REALES, no adornos: cada uno dice una cosa distinta y obliga a
   * la interfaz a mostrarse de una manera distinta.
   * ---------------------------------------------------------------- */
  var ESTADOS = {
    /* No hay URL configurada. No es un error: es «todavía no me lo han dicho».
     * La app funciona igual sin fuente externa. */
    NO_CONFIGURADA: {
      id: "NO_CONFIGURADA",
      descargable: false,
      analizable: false,
      nota: T("fuente.sinConfigurar", "La fuente externa está sin configurar. La Biblioteca sigue funcionando con «Mis músicas».")
    },
    /* Hay dirección pegada, pero NO es del tipo que se eligió. Es un estado
     * distinto del anterior y hace falta distinguirlo: con «NO_CONFIGURADA»
     * la pantalla decía «pide su dirección al administrador» a quien ya era el
     * administrador, y no decía nada de por qué una dirección de MediaFire (o
     * de cualquier otra página) no sirve para una carpeta de Google Drive. */
    DIRECCION_INCOMPATIBLE: {
      id: "DIRECCION_INCOMPATIBLE",
      descargable: false,
      analizable: false,
      nota: T("biblioteca.estadoDireccionIncompatible",
              "La dirección pegada no es del tipo de fuente elegido.")
    },
    /* Se ha comprobado hace poco y se ha podido leer. */
    DISPONIBLE: {
      id: "DISPONIBLE",
      descargable: true,
      analizable: false,
      nota: "La fuente está disponible."
    },
    /* La fuente existe pero ahora no se puede leer (se cayó, cambió, no
     * contesta). Los proyectos NO se pierden: sus referencias quedan
     * marcadas. */
    NO_DISPONIBLE: {
      id: "NO_DISPONIBLE",
      descargable: false,
      analizable: false,
      nota: T("fuente.noDisponible", "La fuente externa no está disponible ahora mismo.")
    },
    /* Pide iniciar sesión o no deja leer: NO se intenta esquivar. */
    RESTRINGIDA: {
      id: "RESTRINGIDA",
      descargable: false,
      analizable: false,
      nota: T("fuente.restringida", "La fuente exige acceso que SkateDS no tiene. No se intenta rodearlo.")
    },
    /* Se leyó antes y se puede leer ahora, pero el contenido es distinto:
   * hay elementos nuevos o han desaparecido. */
    CONTENIDO_CAMBIADO: {
      id: "CONTENIDO_CAMBIADO",
      descargable: true,
      analizable: false,
      nota: T("fuente.cambio", "La fuente ha cambiado desde la última comprobación.")
    },
    /* Nunca se ha comprobado, o se comprobó hace demasiado. MDS no afirma que
     * esté bien: afirma que no lo sabe. */
    NO_VERIFICADA: {
      id: "NO_VERIFICADA",
      descargable: false,
      analizable: false,
      nota: T("fuente.noVerificada", "Esta fuente no se ha comprobado todavía. SkateDS no puede afirmar que esté bien.")
    },
    /* Fallo de red o respuesta inesperada. */
    ERROR: {
      id: "ERROR",
      descargable: false,
      analizable: false,
      nota: T("fuente.errorComprobar", "No se ha podido comprobar la fuente.")
    }
  };

  function n(x, porDefecto) {
    var v = typeof x === "number" ? x : parseFloat(x);
    return isFinite(v) ? v : (porDefecto === undefined ? 0 : porDefecto);
  }

  /* Sustituye {err}, {n}… en un texto. Se aplica SIEMPRE, también cuando el
   * texto sale del diccionario: si la clave faltara, T devuelve la reserva tal
   * cual, con sus llaves sin tocar, y en Node no hay T del todo. Sin esto, el
   * aviso de una fuente caída se veía como «falló: {err}». */
  function sust(txt, variables) {
    if (!variables || typeof txt !== "string") return txt;
    return txt.replace(/\{([a-zA-Z0-9_]+)\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(variables, k)
        ? String(variables[k]) : m;
    });
  }

  function texto(codigo, clave, reserva, variables) {
    var salida = reserva;
    try {
      if (typeof T === "function") salida = T(clave, variables || undefined, reserva);
    } catch (e) { /* sin i18n */ }
    return sust(salida, variables);
  }

  /* ------------------------------------------------------------------
   * Las fuentes por defecto
   *
   * Google Drive va aquí como fuente #1, con la URL VACÍA a propósito. No
   * porque se haya olvidado: porque el usuario no la ha dado. Escribir una
   * inventada sería inventarse una dirección que lleva a la música de otra
   * persona, que es justo el error que este proyecto no hace nunca.
   * ---------------------------------------------------------------- */
  function POR_DEFECTO() { return [
    {
      id: "gdrive",
      nombre: "Google Drive",
      tipo: "gdrive_publico",
      url: "",
      activa: true,
      nota: T("fuente.driveInfo", "Carpeta pública de Google Drive. Se configura desde Admin → Biblioteca.")
    },
    {
      /* Segunda fuente declarada, apagada. Sirve para demostrar que el
       * registro admite más de una sin tocar nada: añadir una nube nueva es
       * escribir una entrada aquí y su adaptador. */
      id: "http_manifiesto",
      nombre: "Manifiesto web propio",
      tipo: "http_manifiesto",
      url: "",
      activa: false,
      nota: T("fuente.jsonInfo", "Un JSON con la lista de temas. Para quien tenga su catálogo en su web.")
    },
    {
      id: "local",
      nombre: "Mis músicas",
      tipo: "local_usuario",
      url: "",
      activa: true,
      nota: T("fuente.localInfo", "Los archivos que aporta el usuario. Viven en su navegador y nunca suben.")
    }
  ];
  }

  /* ------------------------------------------------------------------
   * Reconocer una URL
   *
   * Cada tipo de fuente tiene su forma de URL y hay que entenderla aquí, una
   * vez. Si mañana hay otro tipo, se añade un caso y ya está.
   * ---------------------------------------------------------------- */
  function idDeGoogleDrive(url) {
    var s = String(url || "").trim();
    if (!s) return "";
    /* Carpeta: /drive/folders/<ID> */
    var m = s.match(/\/drive\/(?:folders|u\/[01]\/folders)\/([A-Za-z0-9_-]{10,})/);
    if (m) return m[1];
    /* Carpeta compartida: ?id=<ID> */
    m = s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
    if (m) return m[1];
    /* Archivo suelto: /file/d/<ID> o /open?id=<ID> */
    m = s.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
    if (m) return m[1];
    return "";
  }

  /* Domains MDS's server is allowed to read catalogs from. Kept in sync with
   * `HOSTS_BIBLIOTECA` in servidor.py. It is NOT an arbitrary list: the server
   * refuses to fetch from outside it, which is what keeps a pasted address
   * from becoming a way to reach into the local network. A source outside this
   * list therefore cannot be added, and saying so plainly is better than
   * accepting it and failing later with no explanation. */
  var HOSTS_BIBLIOTECA = [
    "drive.google.com",
    "docs.google.com",
    "localhost",
    "127.0.0.1"
  ];

  function hostDe(url) {
    var s = String(url || "").trim();
    var m = s.match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i);
    if (!m) return "";
    return m[1].toLowerCase().replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  }

  function hostEnLista(host) {
    if (!host) return false;
    for (var i = 0; i < HOSTS_BIBLIOTECA.length; i++) {
      var p = HOSTS_BIBLIOTECA[i];
      if (host === p || host.endsWith("." + p)) return true;
    }
    return false;
  }

  /* Why an address can't be used for a given source type. Returns null when it
   * is fine, and otherwise a reason code that the interface turns into a
   * translated message.
   *
   * The three cases are kept apart on purpose, because they have different
   * fixes: no address, the wrong kind of address, and a domain the server
   * isn't allowed to read. Telling them apart is the whole point. */
  function problemaDeUrl(tipo, url) {
    var u = String(url || "").trim();
    if (!u) return "SIN_DIRECCION";
    if (variasDirecciones(u)) return "DIRECCIONES_SEGUIDAS";
    if (!/^https?:\/\//i.test(u)) return "DIRECCION_NO_VALIDA";

    if (tipo === "gdrive_publico") {
      if (idDeGoogleDrive(u)) return null;          /* correct: it's a folder */
      if (hostDe(u) === "drive.google.com" || hostDe(u) === "docs.google.com") {
        return "DRIVE_SIN_ID";
      }
      return "NO_ES_DRIVE";
    }
    if (tipo === "http_manifiesto") {
      if (/^http:\/\//i.test(u)) return "MANIFIESTO_SIN_HTTPS";
      if (!hostEnLista(hostDe(u))) return "DOMINIO_FUERA_DE_LISTA";
      return null;
    }
    return null;
  }

  /* What can be done with a concrete source, depending on its type. This does
   * NOT depend on whether it is available: it is what the source ALLOWS by
   * its nature. */
  function capacidades(tipo) {
    switch (tipo) {
      case "gdrive_publico":
        /* Drive deja DESCARGAR un archivo público. No deja ANALIZARLO desde el
         * navegador sin descargarlo antes: su página no envía cabeceras CORS,
         * y MDS no va a montar un rodeo parasaltárselo. */
        return { listar: true, descargar: true, analizar_directo: false,
                 necesita_descarga_para_analizar: true };
      case "http_manifiesto":
        /* Un manifiesto propio lo publica quien lo escribe, así que puede
         * llevar CORS y se puede analizar en el navegador. */
        return { listar: true, descargar: true, analizar_directo: true,
                 necesita_descarga_para_analizar: false };
      case "local_usuario":
        return { listar: false, descargar: false, analizar_directo: true,
                 necesita_descarga_para_analizar: false };
      default:
        return { listar: false, descargar: false, analizar_directo: false,
                 necesita_descarga_para_analizar: false };
    }
  }

  /* ------------------------------------------------------------------
   * Normalizar
   *
   * Devuelve la fuente con TODOS sus campos, calculados. Se llama al leer de
   * cualquier sitio: del fichero de configuración, del servidor, de un
   * proyecto guardado. Un registro viejo que no tenga `estado` lo sale con
   * NO_VERIFICADA, no con un estado inventado.
   * ---------------------------------------------------------------- */
  function normalizar(bruta, guardada) {
    var f = bruta || {};
    var tipo = f.tipo || "gdrive_publico";
    var url = String(f.url || "").trim();
    var id = idDeGoogleDrive(url);
    var cap = capacidades(tipo);

    var esLocal = (tipo === "local_usuario");
    var problema = esLocal ? null : problemaDeUrl(tipo, url);
    var configurada = esLocal ? true : !problema;

    /* Sin dirección es una cosa y con una dirección que no vale es otra: se
     * guardan como estados distintos para que la pantalla pueda decir cuál es
     * el problema en vez de un «sin configurar» que no explica nada. */
    var porDefecto = configurada ? ESTADOS.NO_VERIFICADA.id
      : (problema === "SIN_DIRECCION" ? ESTADOS.NO_CONFIGURADA.id
                                      : ESTADOS.DIRECCION_INCOMPATIBLE.id);
    var estado = f.estado || porDefecto;
    /* Un estado guardado que ya no existe en esta versión, o uno guardado como
       disponible de una dirección que luego se cambió, no se arrastra: se
       vuelve a mirar la dirección, que es el hecho comprobable. */
    if (f.estado && problema && problema !== "SIN_DIRECCION") {
      estado = ESTADOS.DIRECCION_INCOMPATIBLE.id;
    }
    /* Un estado guardado que ya no existe en esta versión no se arrastra: se
     * degrada a NO_VERIFICADA, que es la verdad («no lo sé»). */
    if (!ESTADOS[estado]) estado = ESTADOS.NO_VERIFICADA.id;

    return {
      id: f.id || "",
      nombre: f.nombre || "",
      tipo: tipo,
      url: url,
      /* Solo se guarda lo que la fuente DICE de sí misma. Nada más. */
      carpeta_id: id,
      activa: f.activa === undefined ? true : !!f.activa,
      estado: estado,
      estado_nombre: ESTADOS[estado].nota,
      ultima_comprobacion: f.ultima_comprobacion || null,
      ultimo_error: f.ultimo_error || null,
      elementos: n(f.elementos, 0),
      configurada: configurada,
      capacidades: cap,
      /* Lo que la interfaz tiene que mostrar. Sin esto cada pantalla
       * recalcularía si puede o no, y acabarían discrepando. */
      permite_usar: !!configurada,
      permite_descargar: !!(configurada && cap.descargar),
      permite_analizar_directo: !!(configurada && cap.analizar_directo),
      nota: f.nota || ""
    };
  }

  /* Fusiona lo guardado por el administrador sobre lo que trae el código.
   *
   * El código trae la ESTRUCTURA (qué fuentes existen y de qué tipo). El
   * administrador trae la CONFIGURACIÓN (la URL, que es dato suyo y cambia).
   * Así se puede cambiar la fuente sin tocar el código, y una fuente nueva
   * aparece sola. */
  function fusionar(guardado) {
    var porId = {};
    /* `fuentes` llega de dos formas según de dónde venga: como LISTA (lo que
     * usan las pruebas y el archivo de ejemplo) o como OBJETO indexado por id
     * (lo que devuelve el servidor, donde se guarda así para buscar rápido).
     * Las dos se aceptan. Antes solo se aceptaba una, y con la otra salía un
     * `TypeError` al pintar la Biblioteca. */
    var bruto = (guardado && guardado.fuentes) || [];
    if (Array.isArray(bruto)) {
      bruto.forEach(function (g) { if (g && g.id) porId[g.id] = g; });
    } else if (bruto && typeof bruto === "object") {
      Object.keys(bruto).forEach(function (k) {
        var g = bruto[k];
        if (!g) return;
        /* La clave del objeto es el id; si el valor no lo trae, se usa. */
        if (!g.id) g = Object.assign({}, g, { id: k });
        porId[g.id] = g;
      });
    }
    /* Quitada = el administrador la ha quitado de la fila. La estructura la
     * pone el código (POR_DEFECTO), así que esta marca guardada es lo único
     * que impide que la fuente vuelva a la pantalla al recargar. */
    var salida = POR_DEFECTO().filter(function (def) {
      return !(porId[def.id] && porId[def.id].quitada);
    }).map(function (def) {
      var g = porId[def.id] || {};
      return normalizar({
        id: def.id,
        nombre: g.nombre || def.nombre,
        tipo: def.tipo,
        url: g.url !== undefined ? g.url : def.url,
        activa: g.activa !== undefined ? g.activa : def.activa,
        estado: g.estado,
        ultima_comprobacion: g.ultima_comprobacion,
        ultimo_error: g.ultimo_error,
        elementos: g.elementos,
        nota: g.nota || def.nota
      });
    });
    /* Fuentes que el administrador añadió y no están en el código: se
     * conservan. Si mañana alguien añade una en la configuración, no se
     * pierde. */
    Object.keys(porId).forEach(function (id) {
      if (porId[id].quitada) return;
      var yaEsta = salida.some(function (f) { return f.id === id; });
      if (yaEsta) return;
      salida.push(normalizar(porId[id]));
    });
    return salida;
  }

  /* ------------------------------------------------------------------
   * Decidir el estado a partir del último intento
   *
   * La regla importante: un fallo NO borra la última respuesta buena. Si la
   * fuente se cayó hoy pero ayer se pudo leer, el inventario de ayer sigue
   * valiendo como REFERENCIA, y lo que cambia es el estado. Por eso
   * `inventario_previo` se devuelve aparte: se conserva aunque el estado sea
   * NO_DISPONIBLE.
   * ---------------------------------------------------------------- */
  function evaluar(fuente, resultado) {
    var f = normalizar(fuente);
    if (!f.configurada) {
      /* Con una dirección que no vale, el estado tiene que seguir diciendo
       * eso y no «sin configurar»: si no, al consultar una fuente con una
       * dirección de otra página se pierde el motivo y vuelve el mensaje
       * inútil de siempre. */
      return normalizar({ id: f.id, nombre: f.nombre, tipo: f.tipo, url: f.url,
                          activa: f.activa,
                          estado: f.estado === ESTADOS.DIRECCION_INCOMPATIBLE.id
                                  ? ESTADOS.DIRECCION_INCOMPATIBLE.id
                                  : ESTADOS.NO_CONFIGURADA.id,
                          nota: f.nota });
    }
    var r = resultado || {};
    var estado;
    if (r.ok === true) {
      estado = (r.cambiado ? ESTADOS.CONTENIDO_CAMBIADO.id : ESTADOS.DISPONIBLE.id);
    } else if (r.acceso_requerido === true) {
      estado = ESTADOS.RESTRINGIDA.id;
    } else if (r.ok === false && r.error) {
      estado = ESTADOS.ERROR.id;
    } else if (r.ok === false) {
      estado = ESTADOS.NO_DISPONIBLE.id;
    } else {
      estado = ESTADOS.NO_VERIFICADA.id;
    }
    return normalizar({
      id: f.id, nombre: f.nombre, tipo: f.tipo, url: f.url, activa: f.activa,
      estado: estado,
      ultima_comprobacion: r.fecha || new Date().toISOString(),
      ultimo_error: r.ok === true ? null : (r.error || ESTADOS[estado].nota),
      elementos: r.ok === true ? n(r.elementos, f.elementos) : f.elementos,
      nota: f.nota
    });
  }

  /* ------------------------------------------------------------------
   * Avisos que la fuente debe a quien la mira
   *
   * El principio del proyecto, aplicado aquí: lo que no se sabe, se dice.
   * --------------------------------------------------------------- */
  function avisos(f) {
    var out = [];
    var ff = normalizar(f);
    if (!ff.configurada) {
      out.push({ codigo: "SIN_CONFIGURAR", nivel: "info",
                 texto: texto("SIN_CONFIGURAR", "fuente.sinConfigurar",
                              "Esta fuente no está configurada. Se configura en Admin → Biblioteca.") });
      return out;
    }
    if (ff.estado === ESTADOS.RESTRINGIDA.id) {
      out.push({ codigo: "RESTRINGIDA", nivel: "aviso",
                 texto: texto("RESTRINGIDA", "fuente.restringida",
                              T("fue.pideAcceso", "La fuente pide acceso. SkateDS no lo intenta rodear: usa tu propio archivo.")) });
    }
    if (ff.estado === ESTADOS.ERROR.id) {
      out.push({ codigo: "ERROR", nivel: "aviso",
                 texto: texto("ERROR_FUENTE", "fuente.errorUltima",
                              "El último intento falló: {err}",
                              { err: ff.ultimo_error || "" }) });
    }
    if (ff.estado === ESTADOS.NO_VERIFICADA.id) {
      out.push({ codigo: "NO_VERIFICADA", nivel: "info",
                 texto: texto("NO_VERIFICADA", "fuente.noVerificada",
                              T("fue.sinComprobar", "No se ha comprobado esta fuente. SkateDS no puede afirmar que esté bien.")) });
    }
    if (ff.estado === ESTADOS.CONTENIDO_CAMBIADO.id) {
      out.push({ codigo: "CONTENIDO_CAMBIADO", nivel: "info",
                 texto: texto("CONTENIDO_CAMBIADO", "fuente.cambio",
                              "La fuente ha cambiado desde la última vez. Lo que tenías guardado sigue ahí.") });
    }
    if (ff.capacidades && ff.capacidades.necesita_descarga_para_analizar) {
      out.push({ codigo: "NECESITA_DESCARGA", nivel: "info",
                 texto: texto("NECESITA_DESCARGA", "fuente.necesitaDescarga",
                              "Para analizar una pieza, SkateDS necesita su audio. En esta fuente SkateDS trae el audio " +
                              "al analizarla: pulsa «Analizar en este dispositivo» en la pieza y no hace falta " +
                              "descargarla antes. «Descargar música» guarda una copia en tu equipo si la " +
                              "quieres conservar.") });
    }
    return out;
  }

  /* ------------------------------------------------------------------
   * Adaptadores
   *
   * Un adaptador sabe una cosa: cómo pedirle a una fuente concreta la lista de
   * lo que hay, y qué URL tiene cada pieza. Nada más. No sabe de BPM, ni de
   * proyectos, ni de la interfaz.
   *
   * `leer` recibe una función `pedir` para no depender de `fetch` y poder
   * medirse en Node. `leer` NUNCA hace peticiones por su cuenta.
   *
   * Google Drive, carpeta pública:
   *   - La carpeta se lista por su página pública, que trae los identificadores
   *     de los archivos dentro. Es lo que Drive ofrece a quien no tiene sesión.
   *   - NO se usa ninguna API privada ni se pide token ni se inicia sesión.
   *   - NO se reintenta ni seDeadline: un fallo es un fallo.
   *   - Un archivo suelto NO es una carpeta: se dice, no se raspa el directorio.
   * ------------------------------------------------------------------ */
  function adaptador(tipo) {
    return ADAPTADORES[tipo] || null;
  }

  function listarDrive(fuente, pedir, carpeta) {
    var f = normalizar(fuente);
    if (!f.configurada) {
      return Promise.resolve({
        ok: false, codigo: "SIN_CONFIGURAR",
        error: texto("SIN_CONFIGURAR", "fuente.sinConfigurar",
                   T("fuente.noConfigurada", "Esta fuente no está configurada."))
      });
    }
    /* `carpeta` es una SUBcarpeta de la raíz de la fuente, a la que se llega
     * navegando desde la lista. Se manda como ID y el servidor decide qué
     * leer: aquí no se construye ninguna dirección. */
    return pedir(carpeta || "").then(function (r) {
      if (r.acceso_requerido) {
        return { ok: false, acceso_requerido: true,
                 error: texto("DRIVE_RESTRINGIDA", "fuente.driveRestringida",
                            "La carpeta de Google Drive pide iniciar sesión. SkateDS no lo hace.") };
      }
      if (!r.ok) {
        return { ok: false, error: r.error || T("fuente.errorCarpeta", "no se ha podido leer la carpeta") };
      }
      var html = r.texto || "";
      var leido = parsearCarpetaDrive(html);
      var elementos = leido.elementos;
      var carpetas = leido.carpetas;
      if (!elementos.length && !carpetas.length) {
        /* Una carpeta vacía y una carpeta que se ha movido dan el mismo
         * resultado. Decirlo es mejor que suponer que está vacía. */
        return { ok: false, codigo: "SIN_ELEMENTOS",
                 error: texto("DRIVE_SIN_ELEMENTOS", "fuente.driveSinElementos",
                            "No se ha encontrado ninguna pieza. Puede que la carpeta esté vacía o que ya no sea pública.") };
      }
      /* Puede que SOLO haya subcarpetas (la biblioteca entera está organizada
       * en carpetas): se devuelve `ok` con cero piezas y las carpetas, para
       * que la pantalla enseñe la entrada y no un error. */
      return { ok: true, elementos: elementos, carpetas: carpetas, raw: null };
    });
  }

  /* Lectura de la vista pública de una carpeta de Drive.
   *
   * Cada hijo aparece como un `div` con clase `flip-entry` e id `entry-<id>`,
   * con el nombre dentro (`flip-entry-title`), el enlace al propio hijo y —
   * para los archivos — el tipo en el icono (`.../type/audio/mpeg`). De ahí
   * salen las DOS listas que necesita la pantalla:
   *
   *   - `carpetas`: lo que se puede entrar. Una carpeta NO es una pieza, y
   *     enseñarla como pieza (que es lo que pasaba) deja en la lista nombres
   *     de carpetas con «Usar en proyecto» al lado.
   *   - `elementos`: solo audio. Las portadas y los demás archivos que hay en
   *     la misma carpeta no son música y aquí no se promocionan como tal.
   *
   * No se raspa el directorio: solo se leen los identificadores, los nombres
   * y los tipos que la propia página publica. */
  function parsearCarpetaDrive(html) {
    var texto = String(html || "");
    var elementos = [], carpetas = [], visto = {};
    var trozos = texto.split('class="flip-entry" id="entry-');
    for (var i = 1; i < trozos.length; i++) {
      var trozo = trozos[i];
      var id = trozo.slice(0, trozo.indexOf('"'));
      if (!/^[A-Za-z0-9_-]{10,}$/.test(id) || visto[id]) continue;
      visto[id] = 1;
      var tit = /class="flip-entry-title">([\s\S]*?)<\/div>/.exec(trozo);
      var nombre = limpiarNombre(tit ? tit[1] : "");
      if (!nombre) continue;
      var href = /href="(https:\/\/drive\.google\.com\/[^"]+)"/.exec(trozo);
      if (!href) continue;                 // sin enlace no se puede abrir
      if (href[1].indexOf("/drive/folders/") >= 0) {
        carpetas.push({ id_externo: id, nombre: nombre });
        continue;
      }
      var tipo = /\/type\/([A-Za-z0-9_]+\/[A-Za-z0-9_.+-]+)/.exec(trozo);
      if (esAudio(tipo ? tipo[1] : "", nombre)) {
        elementos.push({ id_externo: id, nombre: nombre });
      }
    }
    return { elementos: elementos, carpetas: carpetas };
  }

  /* ¿Es música? Primero por el tipo que declara la propia página (es el que
   * vale); si no lo trae, por la terminación del nombre. Lo que no es audio
   * no se enseña como pieza. */
  function esAudio(tipo, nombre) {
    if (tipo) return /^audio\//i.test(tipo);
    return /\.(mp3|m4a|flac|wav|ogg|aac|opus|wma)$/i.test(String(nombre || "").trim());
  }

  function limpiarNombre(s) {
    return String(s || "").replace(/\\u([0-9a-fA-F]{4})/g, function (_, h) {
      return String.fromCharCode(parseInt(h, 16));
    })
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, n) {
        return String.fromCharCode(parseInt(n, 16));
      })
      .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); })
      .replace(/&nbsp;/g, " ")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .trim();
  }

  /* La URL de DESCARGA de una pieza suelta.
   *
   * Drive ofrece `uc?export=download&id=` para archivos públicos. El archivo
   * va del Drive al navegador del usuario, NO a la Raspberry. Esta función solo
   * devuelve la dirección: quién la abre y qué hace con ella, lo decide la
   * persona, después de ver el aviso.
   *
   * Devolverla NO descarga nada. Que quede claro en el código también. */
  function urlDescarga(fuente, idExterno) {
    var f = normalizar(fuente);
    if (f.tipo !== "gdrive_publico" || !idExterno) return "";
    return "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(idExterno);
  }

  /* La URL de DESCARGA, para el manifiesto propio.
   *
   * Un manifiesto puede traer el audio enlazado pieza a pieza, y entonces la
   * descarga es ese mismo enlace. Si no lo trae, no hay descarga: se dice, y
   * quien quiera esa pieza la abre en su catálogo y la añade desde su
   * dispositivo.
   *
   * Solo se acepta `http`/`https`: cualquier otro esquema (`file:`, `data:`)
   * se rechaza en vez de devolver algo que el navegador pudiera interpretar
   * de otra manera. */
  function urlDescargaManifiesto(fuente, idExterno, pieza) {
    var p = pieza || {};
    var url = p.url_audio || p.enlace_audio || p.url_descarga || p.url || "";
    url = String(url).trim();
    if (!url) return "";
    if (!/^https?:\/\//i.test(url)) return "";
    return url;
  }

  /* La URL de la PIECEZA (para abrirla en otra pestaña), no la de descarga. */
  /* La dirección de una SUBCARPETA, para abrirla en Drive en otra pestaña. Solo
   * existe para las fuentes de Drive: en un manifiesto no hay carpetas. No se
   * construye nada libre: es la raíz de Drive y el id que ha publicado la propia
   * página de la fuente. */
  function urlCarpeta(fuente, idExterno) {
    var f = normalizar(fuente);
    if (f.tipo !== "gdrive_publico" || !idExterno) return "";
    if (!/^[A-Za-z0-9_-]{10,}$/.test(String(idExterno))) return "";
    return "https://drive.google.com/drive/folders/" + encodeURIComponent(idExterno);
  }

  function urlPieza(fuente, idExterno) {
    var f = normalizar(fuente);
    if (!idExterno) return "";
    if (f.tipo === "gdrive_publico") {
      return "https://drive.google.com/file/d/" + encodeURIComponent(idExterno) + "/view";
    }
    if (f.tipo === "http_manifiesto" && f.url) {
      return f.url + "#" + encodeURIComponent(idExterno);
    }
    return "";
  }

  /* ------------------------------------------------------------------
   * Manifiesto propio (JSON)
   *
   * Para quien tenga el catálogo en su web. Es la vía de futuro: cambiar de
   * Drive a esto es cambiar la CONFIGURACIÓN, no el código.
   * ---------------------------------------------------------------- */
  function listarManifiesto(fuente, pedir) {
    var f = normalizar(fuente);
    if (!f.configurada) {
      return Promise.resolve({ ok: false, codigo: "SIN_CONFIGURAR",
        error: texto("SIN_CONFIGURAR", "fuente.sinConfigurar", T("fuente.noConfigurada", "Esta fuente no está configurada.")) });
    }
    return pedir(f.url).then(function (r) {
      if (r.acceso_requerido) {
        return { ok: false, acceso_requerido: true,
                 error: texto("MANIFIESTO_RESTRINGIDO", "fuente.manifiestoRestringido",
                            "El manifiesto pide acceso que SkateDS no tiene.") };
      }
      if (!r.ok) return { ok: false, error: r.error || T("fuente.errorManifiesto", "no se ha podido leer el manifiesto") };
      var datos;
      try { datos = JSON.parse(r.texto || "null"); }
      catch (e) {
        return { ok: false, error: texto("MANIFIESTO_JSON", "fuente.manifiestoMalformado",
                                       "El manifiesto no es un JSON válido.") };
      }
      if (!datos || !Array.isArray(datos.elementos)) {
        return { ok: false, error: texto("MANIFIESTO_ESTRUCTURA", "fuente.manifiestoEstructura",
                                       "El manifiesto no tiene una lista de elementos.") };
      }
      /* Lo que venga se copia TAL CUAL. Si el manifiesto trae un campo que
       * MDS no conoce, no se inventa su valor ni se le da valor 0. */
      return { ok: true, elementos: datos.elementos, nombre_fuente: datos.nombre || null };
    });
  }

  /* ------------------------------------------------------------------
   * Fuentes que el administrador puede tocar
   *
   * El registro ya admitía varias (el servidor guarda por id y `fusionar`
   * conserva las que no están en el código); lo que faltaba era poder verlas,
   * editarlas y añadir tantas como se quiera desde la interfaz. Estas tres son
   * puras, sin DOM ni red, para poder medirlas en Node como el resto.
   * ---------------------------------------------------------------- */

  /* Externas: todo menos «Mis músicas», que no viene de fuera y no se
   * configura con una dirección. */
  function externas(lista) {
    return (lista || []).filter(function (f) { return f && f.tipo !== "local_usuario"; });
  }

  /* Las que trae el código no se pueden quitar: se ocultan, no se borran. */
  function esPorDefecto(id) {
    return POR_DEFECTO().some(function (d) { return d.id === id; });
  }

  /* Identificador para una fuente nueva. Numerado y estable, sin caracteres
   * raros: el servidor lo guarda como clave y se usa en las URLs de consulta. */
  function idNueva(lista) {
    var usado = {};
    (lista || []).forEach(function (f) { if (f && f.id) usado[f.id] = true; });
    var n = 1;
    while (usado["fuente_" + n]) n += 1;
    return "fuente_" + n;
  }

  /* Las dos direcciones pegadas una tras otra NO las rechaza el navegador
   * («https://a.com/xhttps://b.com/y» es, para él, una URL válida), así que
   * hace falta mirarlo aquí: guardada así, la fuente da 404 y el error no
   * explica nada. Se cuenta el esquema: dos o más es que se pegó de más. */
  function variasDirecciones(url) {
    var t = String(url || "");
    var esquemas = (t.match(/:\/\//g) || []).length;
    return esquemas > 1;
  }

  /* La lista que va al servidor: los mismos campos de la lista blanca de
   * `biblioteca_config_guardar()`, acotados aquí también por si acaso.
   *
   * Si ha cambiado la dirección o el tipo, NO se mandan el estado ni la fecha
   * de la última comprobación: lo que se comprobó valía para lo de antes, y
   * decir «disponible» con una URL nueva sería mentir. */
  function paraGuardar(lista, previas) {
    var antes = {};
    (previas || []).forEach(function (f) { if (f && f.id) antes[f.id] = f; });
    var salida = [];
    externas(lista).forEach(function (f) {
      if (!f || !f.id) return;
      var url = String(f.url || "").trim().slice(0, 500);
      var tipo = f.tipo || "gdrive_publico";
      var p = antes[f.id];
      var cambio = !p || String(p.url || "").trim() !== url ||
                   (p.tipo || "gdrive_publico") !== tipo;
      var o = {
        id: String(f.id).slice(0, 60),
        url: url,
        nombre: String(f.nombre || "").trim().slice(0, 120),
        tipo: tipo,
        activa: f.activa === undefined ? true : !!f.activa
      };
      if (!cambio) {
        if (f.estado) o.estado = f.estado;
        if (f.ultima_comprobacion) o.ultima_comprobacion = f.ultima_comprobacion;
        if (f.ultimo_error !== undefined && f.ultimo_error !== null) {
          o.ultimo_error = f.ultimo_error;
        }
        if (f.elementos) o.elementos = f.elementos;
        if (f.nota) o.nota = f.nota;
        if (f.aporta) o.aporta = f.aporta;
      }
      salida.push(o);
    });
    return salida;
  }

  var ADAPTADORES = {
    gdrive_publico: { listar: listarDrive, urlPieza: urlPieza, urlDescarga: urlDescarga,
                      urlCarpeta: urlCarpeta },
    http_manifiesto: { listar: listarManifiesto, urlPieza: urlPieza,
                       urlDescarga: urlDescargaManifiesto },
    local_usuario: null      /* «Mis músicas» no viene de fuera: la aporta la persona. */
  };

  var API = {
    VERSION: VERSION,
    ESTADOS: ESTADOS,
    POR_DEFECTO: POR_DEFECTO,
    normalizar: normalizar,
    fusionar: fusionar,
    externas: externas,
    esPorDefecto: esPorDefecto,
    idNueva: idNueva,
    variasDirecciones: variasDirecciones,
    paraGuardar: paraGuardar,
    evaluar: evaluar,
    avisos: avisos,
    capacidades: capacidades,
    idDeGoogleDrive: idDeGoogleDrive,
    problemaDeUrl: problemaDeUrl,
    hostDe: hostDe,
    hostEnLista: hostEnLista,
    HOSTS_BIBLIOTECA: HOSTS_BIBLIOTECA,
    adaptador: adaptador,
    ADAPTADORES: ADAPTADORES,
    urlDescarga: urlDescarga,
    urlDescargaManifiesto: urlDescargaManifiesto,
    urlPieza: urlPieza,
    parsearCarpetaDrive: parsearCarpetaDrive
  };

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.fuentes = API;

  /* Dual: como script en la app, y con `require` en Node para poder medirlo
   * entero sin navegador. Igual que `montaje.js`. */
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  }
})(typeof window !== "undefined" ? window : this);