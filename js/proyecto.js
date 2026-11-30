/* MusicDetectStudio — Project Manager.
 * Entidad Proyecto + persistencia. Sin dependencias de DetectStudio.
 * - Metadatos/proyecto: localStorage
 * - Audio: IndexedDB (blobs), separado del JSON del proyecto
 *
 * Los proyectos son POR USUARIO: cada uno tiene sus propias claves en el
 * almacenamiento del navegador. Si dos personas usan el mismo
 * dispositivo, cada una ve solo lo suyo y no se pisan.
 */
window.MDS = window.MDS || {};

(function () {
  var PREFIJO_VIEJO = "mds_proyectos";
  var PREFIJO_VIEJO_ID = "mds_proyecto_";
  var USUARIO = "";            // lo fija setUsuario() al iniciar sesión

  /* Las claves dependen del usuario: nadie ve los proyectos de otro. */
  function CLAVE_LISTA() { return "mds_" + USUARIO + "_proyectos"; }
  function CLAVE_ACTUAL() { return "mds_" + USUARIO + "_proyecto_actual"; }
  function CLAVE_ID(pid) { return "mds_" + USUARIO + "_proyecto_" + pid; }

  function id() {
    return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* Los proyectos antiguos (sin usuario) se pasan al primer usuario que
     entra, para no perderlos. Después quedan bajo su nombre. */
  function migrarSiHaceFalta() {
    if (USUARIO === "migrado") return;      // solo una vez por sesión
    try {
      var viejo = localStorage.getItem(PREFIJO_VIEJO);
      if (viejo && !localStorage.getItem(CLAVE_LISTA())) {
        localStorage.setItem(CLAVE_LISTA(), viejo);
      }
      var viejoActual = localStorage.getItem(PREFIJO_VIEJO_ID + "actual");
      if (viejoActual && !localStorage.getItem(CLAVE_ACTUAL())) {
        localStorage.setItem(CLAVE_ACTUAL(), viejoActual);
      }
      // Los proyectos sueltos también cambian de clave.
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf(PREFIJO_VIEJO_ID) === 0 &&
            k !== PREFIJO_VIEJO_ID + "actual") {
          var pid = k.slice(PREFIJO_VIEJO_ID.length);
          if (!localStorage.getItem(CLAVE_ID(pid))) {
            localStorage.setItem(CLAVE_ID(pid), localStorage.getItem(k));
          }
        }
      });
    } catch (e) { /* sin almacenamiento: no hay nada que migrar */ }
  }

  /* La app llama a esto con el nombre de usuario al iniciar sesión. */
  function setUsuario(usuario) {
    var nuevo = (usuario || "sinesper").replace(/[^A-Za-z0-9_-]/g, "");
    USUARIO = nuevo || "sinesper";
    /* Se deja rastro del último usuario conocido. Si el servicio de roles
       falla al arrancar, la app puede seguir viendo los proyectos de ESTA
       persona en lugar de quedarse vacía (ver el catch del arranque en
       app.js). Los permisos no dependen de esto: solo de qué proyectos
       locales se ven. */
    try { localStorage.setItem("mds_ultimo_usuario", USUARIO); } catch (e) { /* sin almacenamiento */ }
    migrarSiHaceFalta();
    return USUARIO;
  }

  function ahora() {
    return new Date().toISOString();
  }

  /* ---------- Audio en IndexedDB ---------- */
  var _db = null;
  function db() {
    return new Promise(function (resolve, reject) {
      if (_db) return resolve(_db);
      if (!window.indexedDB) return reject(new Error(T("proyecto.sinIndexedDB", "IndexedDB no disponible")));
      var req = indexedDB.open("mds_audio", 1);
      req.onupgradeneeded = function (e) {
        e.target.result.createObjectStore("temas");
      };
      req.onsuccess = function (e) { _db = e.target.result; resolve(_db); };
      req.onerror = function () { reject(req.error); };
    });
  }

  var audio = {
    guardar: function (temaId, blob) {
      return db().then(function (d) {
        return new Promise(function (resolve, reject) {
          var tx = d.transaction("temas", "readwrite");
          tx.objectStore("temas").put(blob, temaId);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { reject(tx.error); };
        });
      });
    },
    obtener: function (temaId) {
      return db().then(function (d) {
        return new Promise(function (resolve, reject) {
          var tx = d.transaction("temas", "readonly");
          var req = tx.objectStore("temas").get(temaId);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { reject(req.error); };
        });
      });
    },
    borrar: function (temaId) {
      return db().then(function (d) {
        var tx = d.transaction("temas", "readwrite");
        tx.objectStore("temas").delete(temaId);
      }).catch(function () {});
    },
    /* Vacía todo el audio guardado. Se usa al borrar el proyecto:
       si no, los archivos siguen en el móvil ocupando sitio. */
    borrarTodo: function () {
      return db().then(function (d) {
        return new Promise(function (resolve) {
          var tx = d.transaction("temas", "readwrite");
          tx.objectStore("temas").clear();
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
      }).catch(function () { return false; });
    }
  };

  /* ---------- Proyecto ---------- */
  function nuevo(datos) {
    var p = {
      id: id(),
      nombre: (datos && datos.nombre) || T("proyecto.sinNombre", "Proyecto sin nombre"),
      creado: ahora(),
      modificado: ahora(),
      programa: (datos && datos.programa) || {
        temporada: "", categoria: "", modalidad: "", programa: ""
      },
      reglamento: null,       // snapshot {temporada, version, fuente, fecha, estado}
      planned: {              // datos para el Content Sheet oficial WS:
        patinador: "",        //   opcionales al crear el proyecto,
        club: "",             //   exigidos al generar el Planned;
        federacion: "",       //   club y federación por separado (nombre oficial PLP-… RFEP §4.11)
        sexo: ""              //   "F"/"M": solo se usa en Libre y Solo Dance (FREE-F/M, SD-F/M)
      },
      fuentes: [],            // fuentes reglamentarias al crear/proyectar
      musica: {
        modo: "archivos",     // archivos | concepto | ambos
        concepto: "",
        temas: [],            // {id, nombre, duracion, analisis}
        narracion_veces: null,  // dato usuario para MUS-01 (null = pendiente)
        narracion_segundos: null
      },
      retraso_inicio_s: null, // dato usuario: música → primer movimiento (MUS-03)
      composicion: { fragmentos: [] },
      validacion: null,
      coreografia: { elementos: [], propuestas: [] },
      adaptaciones: [],
      resultado: null,
      memoria: []            // F13: qué se probó y por qué se descartó (MDS.memoria)
    };
    return p;
  }

  /* Último fallo al LEER la lista de proyectos (JSON ilegible). La lista se
   * devuelve vacía para que la app arranque igual, pero el motivo se guarda
   * aquí para que «Abrir…» lo enseñe en vez de fingir que no hay proyectos. */
  var ultimoError = null;

  function lista() {
    try {
      var v = JSON.parse(localStorage.getItem(CLAVE_LISTA()));
      ultimoError = null;
      return v || [];
    } catch (e) {
      ultimoError = String((e && e.message) || e);
      return [];
    }
  }

  function errorLectura() { return ultimoError; }

  /* Reconstruye el índice a partir de los proyectos que de verdad existen en
     su clave propia. Hace falta cuando el índice no se puede leer: si se
     guardara encima, la lista se quedaría con UN solo proyecto y los demás
     desaparecerían de «Abrir…» aunque sus datos siguieran intactos.
     Devuelve también las claves que no se pudieron leer, con su motivo, para
     que la causa quede registrada en vez de perderse en un silencio. */
  function reconstruirIndice() {
    var prefijo = "mds_" + USUARIO + "_proyecto_";
    var proyectos = [];
    var ilegibles = [];
    Object.keys(localStorage).forEach(function (k) {
      if (k.indexOf(prefijo) !== 0) return;
      if (k === CLAVE_LISTA() || k === CLAVE_ACTUAL()) return;
      var crudo = null;
      try { crudo = localStorage.getItem(k); } catch (e) { return; }
      if (!crudo) return;
      try {
        var p = JSON.parse(crudo);
        if (p && p.id) proyectos.push(p); else ilegibles.push({ clave: k, motivo: "sin id" });
      } catch (e) {
        ilegibles.push({ clave: k, motivo: String((e && e.message) || e) });
      }
    });
    return { proyectos: proyectos, ilegibles: ilegibles };
  }

  function guardar(p) {
    if (!p) return false;
    p.modificado = ahora();
    var todas = lista();
    /* Si el índice no se pudo leer, NO se escribe una lista nueva encima: se
       recupera lo que hay de verdad en las claves propias y se sigue con eso.
       Así, guardar con el índice corrupto no borra de la vista a los demás
       proyectos. */
    var ilegiblesIndice = [];
    if (ultimoError !== null) {
      var rec = reconstruirIndice();
      todas = rec.proyectos;
      ilegiblesIndice = rec.ilegibles;
      try { localStorage.setItem(CLAVE_LISTA(), JSON.stringify(todas)); } catch (e) { /* se abajo */ }
    }
    var i = todas.findIndex(function (x) { return x.id === p.id; });
    /* El replacer NO filtra nada (es `return v` a propósito) y este comentario
     * decía lo contrario: prometía «no serializar análisis pesados repetidos».
     *
     * Medido en el navegador (§7.5, 2026-10-05): el análisis de un tema de
     * 3 minutos serializa 8 KB (361 beats ≈ 6 KB, el resto son cifras sueltas),
     * o sea ~16 KB por tema contando las DOS copias (índice + clave propia).
     * Son texto y números, no audio, y guardarlos tal cual es lo que `cargar()`
     * y la interfaz esperan encontrar al reabrir: filtrarlos aquí rompería el
     * proyecto al recargar.
     *
     * El único filtro real está en el llamante: `guardarLocal()` de app.js
     * pone `composicion.temas = undefined` (referencias vivas que se
     * serializarían como `[{}]`) antes de llamar y las restaura después.
     *
     * El JSON.parse(stringify(...)) de aquí sirve además de copia profunda:
     * en el índice se guarda una instantánea, no la referencia viva. */
    var copia = JSON.parse(JSON.stringify(p, function (k, v) {
      return v;
    }));
    if (i >= 0) todas[i] = copia; else todas.push(copia);
    /* El índice como estaba ANTES de este guardado. Si algo falla a mitad, se
       vuelve a este texto: mejor un guardado que no cuajó que un índice a
       medias que ya no se puede leer. */
    var indiceAntes = null;
    var actualAntes = null;
    try { indiceAntes = localStorage.getItem(CLAVE_LISTA()); } catch (e) { /* seguir */ }
    try { actualAntes = localStorage.getItem(CLAVE_ACTUAL()); } catch (e) { /* seguir */ }
    try {
      localStorage.setItem(CLAVE_LISTA(), JSON.stringify(todas));
      localStorage.setItem(CLAVE_ACTUAL(), p.id);
      /* Y TAMBIÉN en su propia clave. Esto no sobraba: el diseño es de dos
       * sitios, y lo dice `borrar()` («hay que quitarlo de los DOS sitios»).
       *
       * Aquí solo se escribía el índice. Pero `limpiarFantasmas()`, que se
       * ejecuta en cada arranque, conserva solo los proyectos cuya clave
       * propia existe. Medido: un proyecto recién creado y guardado con
       * normalidad desaparecía del índice al recargar, y la lista se quedaba
       * en "[]". O sea, todos los proyectos que no tuvieras abiertos en ese
       * momento.
       *
       * Ahora se escriben los dos, y `limpiarFantasmas()` vuelve a hacer lo que
       * dice: quitar índices viejos y huérfanos. */
      try {
        localStorage.setItem(CLAVE_ID(p.id), JSON.stringify(copia));
      } catch (e2) {
        /* Guardado parcial: el proyecto se quedaría SOLO en el índice, y
           `limpiarFantasmas()` lo borraría al recargar. El usuario vería
           desaparecer de «Abrir…» un proyecto que se le dio por guardado.
           Se devuelve el índice a como estaba y se informa del fallo: los
           datos anteriores siguen recuperables, que es lo importante. */
        try {
          if (indiceAntes === null) localStorage.removeItem(CLAVE_LISTA());
          else localStorage.setItem(CLAVE_LISTA(), indiceAntes);
          /* El puntero al «último abierto» vuelve también a donde estaba: si
             se quedara señalando a un proyecto cuya clave propia no existe,
             al recargar no se abriría ninguno. */
          if (actualAntes === null) localStorage.removeItem(CLAVE_ACTUAL());
          else localStorage.setItem(CLAVE_ACTUAL(), actualAntes);
        } catch (e3) { /* no se puede ni restaurar: se informa abajo */ }
        return false;
      }
      return true;
    } catch (e) {
      // sin espacio: intentar guardar solo el actual
      try {
        localStorage.setItem(CLAVE_ID(p.id), JSON.stringify(copia));
        return true;
      } catch (e2) { return false; }
    }
  }

  function cargar(proyId) {
    var idc = proyId || localStorage.getItem(CLAVE_ACTUAL());
    if (!idc) return null;
    var todas = lista();
    var p = todas.find(function (x) { return x.id === idc; });
    if (!p) {
      try { p = JSON.parse(localStorage.getItem(CLAVE_ID(idc))); }
      catch (e) { p = null; }
    }
    if (p) localStorage.setItem(CLAVE_ACTUAL(), p.id);
    return p || null;
  }

  function exportar(p) {
    if (!p) return null;
    return JSON.stringify(p, null, 2);
  }

  function importar(texto) {
    var p = JSON.parse(texto);
    if (!p || !p.programa) throw new Error(T("proyecto.jsonInvalido", "JSON de proyecto no válido"));
    if (!p.id) p.id = id();
    guardar(p);
    return p;
  }

  /* Borra un proyecto del navegador. Devuelve true si existía.
     OJO: hay que quitarlo de los DOS sitios. El proyecto está en
     "mds_<usuario>_proyecto_<id>" y además aparece en el índice.
     Si solo se borra uno, queda un fantasma en el índice que aparece
     en «Abrir…» pero al abrirlo no tiene datos. */
  function borrar(proyId) {
    var idc = proyId || localStorage.getItem(CLAVE_ACTUAL());
    if (!idc) return false;

    var p = null;
    try { p = JSON.parse(localStorage.getItem(CLAVE_ID(idc))); }
    catch (e) { p = null; }

    // El audio del proyecto, que si no se queda ocupando sitio en el móvil.
    if (p && p.musica && (p.musica.temas || []).length) {
      try {
        p.musica.temas.forEach(function (t) {
          if (t && t.id) audio.borrar(t.id);
        });
      } catch (e) { /* el audio no es crítico */ }
    }

    try { localStorage.removeItem(CLAVE_ID(idc)); } catch (e) {}

    // Quitarlo también del índice (si no, queda fantasma).
    var restantes = lista().filter(function (x) { return x.id !== idc; });
    try { localStorage.setItem(CLAVE_LISTA(), JSON.stringify(restantes)); }
    catch (e) {}

    if (localStorage.getItem(CLAVE_ACTUAL()) === idc) {
      try { localStorage.removeItem(CLAVE_ACTUAL()); } catch (e) {}
      MDS.proyecto.actual = null;
    }
    return true;
  }

  /* Borra TODOS los proyectos del navegador. Para empezar de cero. */
  function borrarTodos() {
    var todos = lista();
    todos.forEach(function (p) { borrar(p.id); });
    // Limpieza final por si quedara algo suelto.
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf("mds_" + USUARIO + "_proyecto_") === 0) localStorage.removeItem(k);
      });
    } catch (e) {}
    try { localStorage.removeItem(CLAVE_LISTA()); } catch (e) {}
    try { localStorage.removeItem(CLAVE_ACTUAL()); } catch (e) {}
    MDS.proyecto.actual = null;
    return todos.length;
  }

  /* Limpia proyectos fantasma: ids que están en el índice pero sin datos.
     Se ejecuta al arrancar, por si alguna versión anterior los dejó así. */
  function limpiarFantasmas() {
    var todas = lista();
    if (!todas.length) return 0;
    var buenas = todas.filter(function (p) {
      return p && p.id && localStorage.getItem(CLAVE_ID(p.id)) !== null;
    });
    if (buenas.length !== todas.length) {
      try { localStorage.setItem(CLAVE_LISTA(), JSON.stringify(buenas)); } catch (e) {}
    }
    return todas.length - buenas.length;
  }

  /* J16c — La lista de este equipo mirada junto a la del servidor
   * (`X-Metodo: LIST`, solo metadatos). Lo que está en los dos sitios no se
   * duplica y manda la copia de este equipo; lo que solo está en el servidor
   * se marca con `_soloServidor`: en un equipo nuevo es lo único que hay y
   * esa lista es la puerta de rescate. `remotos` se toma como nada si no
   * llega (sin servidor la lista local no se toca), y los objetos de entrada
   * no se modifican: la respuesta del servidor es ajena a esta función. */
  function fusionarServidor(local, remotos) {
    var mios = Array.isArray(local) ? local : [];
    var suyos = Array.isArray(remotos) ? remotos : [];
    var ids = Object.create(null);
    mios.forEach(function (p) { if (p && p.id) ids[p.id] = true; });
    var solo = suyos.filter(function (p) {
      return p && p.id && !ids[p.id];
    }).map(function (p) {
      var copia = {};
      Object.keys(p).forEach(function (k) { copia[k] = p[k]; });
      copia._soloServidor = true;
      return copia;
    });
    return mios.concat(solo);
  }

  MDS.proyecto = {
    nuevo: nuevo,
    lista: lista,
    errorLectura: errorLectura,
    guardar: guardar,
    cargar: cargar,
    setUsuario: setUsuario,
    borrar: borrar,
    borrarTodos: borrarTodos,
    limpiarFantasmas: limpiarFantasmas,
    fusionarServidor: fusionarServidor,
    exportar: exportar,
    importar: importar,
    audio: audio,
    actual: null
  };

  /* ------------------------------------------------------------------
   * «Mis músicas»: registro INDEPENDIENTE del proyecto activo.
   *
   * POR QUÉ: los archivos que la persona trae de su equipo se guardaban
   * solo dentro del proyecto (p.musica.temas). Sin proyecto activo, la
   * colección entera quedaba inaccesible. El AUDIO ya vive en IndexedDB
   * (mds_audio, store "temas", por id de tema), que NO depende del
   * proyecto; lo que faltaba era un registro de metadatos por usuario.
   * Este registro complementa al proyecto: mismo id de tema → mismo
   * audio. Al borrar el proyecto, «Mis músicas» conserva lo del usuario.
   * ------------------------------------------------------------------ */
  function CLAVE_MIAS() { return "mds_" + USUARIO + "_mias"; }

  MDS.mias = {
    listar: function () {
      try {
        var v = JSON.parse(localStorage.getItem(CLAVE_MIAS()));
        return Array.isArray(v) ? v : [];
      } catch (e) { return []; }
    },
    /** registrar(t) — id_duplicado se actualiza, devuelven de nuevo. */
    registrar: function (reg) {
      if (!reg || !reg.id) return false;
      var lista = MDS.mias.listar();
      var i = lista.findIndex(function (x) { return x && x.id === reg.id; });
      var entrada = {
        id: reg.id,
        nombre: reg.nombre || ("audio-" + reg.id),
        duracion: reg.duracion != null ? reg.duracion : null,
        cuando: ahora(),
        /* Referencia a la fuente si el archivo vino de fuera; null si es
           un archivo local del dispositivo de la persona. */
        origen: reg.origen || null
      };
      if (i >= 0) lista[i] = entrada; else lista.push(entrada);
      try {
        localStorage.setItem(CLAVE_MIAS(), JSON.stringify(lista));
        return true;
      } catch (e) { return false; }
    },
    quitar: function (temaId) {
      var lista = MDS.mias.listar().filter(function (x) {
        return x && x.id !== temaId;
      });
      try {
        localStorage.setItem(CLAVE_MIAS(), JSON.stringify(lista));
        return true;
      } catch (e) { return false; }
    }
  };
})();
