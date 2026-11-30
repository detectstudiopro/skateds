/* MusicDetectStudio - Editor musical, interfaz al estilo Audacity. */



(function () {

  "use strict";

  var M = window.MDS && window.MDS.modelo;

  if (!M) { console.error("modelo del editor musical no cargado"); return; }

  var Motor = window.MDS.motor;

  var Pers = window.MDS.persistencia;



  function $(id) { return document.getElementById(id); }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]; }); }

  function genId() { return "e" + Date.now() + "_" + Math.random().toString(36).slice(2, 7); }



  // ---------- Tema Audacity (inyectado una vez) ----------

  (function injectTheme() {

    if (document.getElementById("em-audacity-theme")) return;

    var st = document.createElement("style");

    st.id = "em-audacity-theme";

    st.textContent = [

      /* ===== Tema Wavacity / Audacity clásico (solo Editor musical) =====
         Los colores salen de variables definidas en css/estilo.css
         (--editor-bg, --pista-bg, --onda-trazo…), así que el espacio de trabajo
         sigue al tema día/noche de la aplicación: claro de día, oscuro de noche.
         Antes estaba fijo en oscuro y en tema claro quedaba ilegible. */
      "#sec-editor-musical { background:var(--editor-bg) !important; color:var(--editor-fg) !important; font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif !important; font-size:13px; }",
      "#sec-editor-musical * { box-sizing:border-box; }",
      "#sec-editor-musical .em-aud-root, #sec-editor-musical #em-raiz { display:flex; flex-direction:column; height:calc(100vh - 20px); height:calc(100dvh - 20px); background:var(--editor-bg) !important; position:relative; gap:0 !important; padding:0 !important; }",
      /* En pantalla estrecha la barra lateral se pone ARRIBA y se come casi
         media pantalla: forzar aquí la altura de la ventana hacía que el panel
         empezara debajo de ella y se saliera de la pantalla (había que mover la
         página para llegar al final). Con height:auto el editor crece con su
         contenido y se recorre con la página, como el resto de los apartados.
         `dvh` es el alto dinámico de Safari 15.4+: la barra de direcciones del
         iPhone aparece y desaparece y la medida se ajusta sola. */
      "@media (max-width:700px){ #sec-editor-musical .em-aud-root, #sec-editor-musical #em-raiz { height:auto; } }",
      "@media (max-width:700px){ #sec-editor-musical .em-aud-root, #sec-editor-musical #em-raiz { height:auto; } }",

      "/* ---- Barra de menú ---- */",
      "#sec-editor-musical .aud-menu, #sec-editor-musical .em-aud-menubar { background:var(--barra-bg) !important; border:0 !important; border-bottom:1px solid var(--barra-borde) !important; border-radius:0 !important; padding:2px 3px !important; gap:1px !important; display:flex !important; flex-wrap:wrap !important; }",
      /* v6.1.23: barra de menús como la de cualquier app de escritorio. Los
       * títulos son rótulos de texto (fondo transparente, borde invisible),
       * se iluminan al pasar el ratón y el menú ABIERTO queda resaltado en
       * morado con letra blanca (clase .aud-menu-abierto). */
      "#sec-editor-musical .aud-menu .aud-menu-btn, #sec-editor-musical .em-aud-menubar button { background:transparent !important; color:var(--editor-fg) !important; border:1px solid transparent !important; border-radius:6px !important; padding:5px 10px !important; font:inherit !important; font-weight:500 !important; font-size:13px !important; box-shadow:none !important; white-space:nowrap !important; cursor:pointer !important; }",
      "#sec-editor-musical .aud-menu .aud-menu-btn:hover, #sec-editor-musical .em-aud-menubar button:hover { background:rgba(169,156,255,.16) !important; }",
      "#sec-editor-musical .aud-menu .aud-menu-btn.aud-menu-abierto, #sec-editor-musical .em-aud-menubar button.aud-menu-abierto { background:var(--acento, #5b3fe0) !important; color:#fff !important; border-color:var(--acento, #5b3fe0) !important; }",

      "/* ---- Filas de barra de herramientas ---- */",
      "#sec-editor-musical .aud-toolbar, #sec-editor-musical .em-aud-toolbar, #sec-editor-musical .em-aud-tool-row, #sec-editor-musical .em-barra { background:var(--barra-bg) !important; border:0 !important; border-bottom:1px solid var(--barra-borde) !important; border-radius:0 !important; padding:3px 4px !important; gap:3px !important; display:flex !important; flex-wrap:wrap !important; align-items:center !important; }",

      "/* ---- Botones de herramientas/transporte: morado y blanco ---- */",
      "#sec-editor-musical .aud-herr, #sec-editor-musical .em-aud-tool, #sec-editor-musical .aud-tp-btn { background:linear-gradient(135deg, var(--acento, #5b3fe0) 0%, var(--acento-osc, #4529c6) 100%) !important; color:#fff !important; border:1px solid var(--acento-osc, #4529c6) !important; border-radius:8px !important; padding:6px 12px !important; font:inherit !important; font-size:13px !important; min-height:0 !important; line-height:1.25 !important; box-shadow:none !important; cursor:pointer !important; }",
      "#sec-editor-musical .aud-herr:hover, #sec-editor-musical .em-aud-tool:hover, #sec-editor-musical .aud-tp-btn:hover { filter:brightness(1.1) !important; }",
      "#sec-editor-musical .aud-herr:active, #sec-editor-musical .em-aud-tool:active, #sec-editor-musical .aud-tp-btn:active, #sec-editor-musical .aud-herr.aud-activo, #sec-editor-musical .em-aud-tool.activo { background:linear-gradient(135deg, var(--acento-osc, #4529c6) 0%, var(--acento, #5b3fe0) 100%) !important; border-color:var(--acento-osc, #4529c6) !important; }",

      "/* ---- Transporte: ▶ verde · ⏸ naranja · ⏹ rojo (semánticos) ---- */",
      "#sec-editor-musical .aud-play { background:#0f7a43 !important; color:#fff !important; border-color:#0b5c33 !important; }",
      "#sec-editor-musical .aud-pause { background:#9a5c00 !important; color:#fff !important; border-color:#7a4900 !important; }",
      "#sec-editor-musical .aud-stop { background:#c62b3c !important; color:#fff !important; border-color:#9d2230 !important; }",

      "/* ---- Botones genéricos de la sección (v6.1.23: morado y blanco) ---- */",
      "#sec-editor-musical button { background:linear-gradient(135deg, var(--acento, #5b3fe0) 0%, var(--acento-osc, #4529c6) 100%) !important; color:#fff !important; border:1px solid var(--acento-osc, #4529c6) !important; border-radius:8px !important; padding:6px 12px !important; font-size:13px !important; line-height:1.25 !important; cursor:pointer !important; box-shadow:none !important; }",
      "#sec-editor-musical button:hover { filter:brightness(1.1) !important; }",
      "#sec-editor-musical button:active { filter:brightness(.85) !important; }",
      "#sec-editor-musical button.primario { background:linear-gradient(135deg, var(--acento-osc, #4529c6) 0%, var(--acento, #5b3fe0) 100%) !important; color:#fff !important; border-color:var(--acento, #5b3fe0) !important; }",
      /* Controles compactos que NO se estiran: las marcas rápidas, el «ir» de
       * cada marcador, el ✕ de cerrar pista y los botones de las sesiones.
       * Solo cambian de color; el tamaño pequeño es a propósito (viven en
       * filas de 20-24 px de los paneles laterales). */
      "#sec-editor-musical .em-marca-rapida, #sec-editor-musical .em-marcador-ir, #sec-editor-musical .aud-btn-x, #sec-editor-musical .em-abrir-sesion, #sec-editor-musical .em-borrar-sesion { padding:3px 9px !important; font-size:12.5px !important; min-height:0 !important; border-radius:8px !important; }",
      /* Los iconos del mapa ICONOS llevaban trazo morado (--acento): sobre un
       * fondo morado desaparecían. Dentro de un botón van en blanco; los
       * que están fuera (títulos, paneles) siguen morados como siempre. */
      "#sec-editor-musical button .em-ico { stroke:#fff !important; }",
      "#sec-editor-musical button .em-ico .ac2 { stroke:#fff !important; }",
      "#sec-editor-musical button .em-ico .rel { fill:#fff !important; }",
      "#sec-editor-musical button .em-ico .rell { fill:#fff !important; fill-opacity:.45 !important; }",
      "#sec-editor-musical button .em-ico .relp { fill:#fff !important; fill-opacity:.35 !important; }",
      /* Transporte con los MISMOS colores que el de Multipista: ▶ verde,
       * ⏸ naranja, ⏹ rojo. Van con dos identificadores (sección + id) para
       * ganarle a «#sec-editor-musical button», que con !important se comía
       * cualquier color puesto desde fuera. */
      "#sec-editor-musical #em-play { background:var(--ok) !important; color:#fff !important; border-color:var(--ok) var(--ok-osc) var(--ok-osc) var(--ok) !important; }",
      "#sec-editor-musical #em-play:hover { background:var(--ok) !important; filter:brightness(1.1); }",
      "#sec-editor-musical #em-pausa { background:var(--aviso) !important; color:#fff !important; border-color:var(--aviso) var(--aviso-osc) var(--aviso-osc) var(--aviso) !important; }",
      "#sec-editor-musical #em-pausa:hover { background:var(--aviso) !important; filter:brightness(1.1); }",
      "#sec-editor-musical #em-stop { background:var(--mal) !important; color:#fff !important; border-color:var(--mal) var(--mal-osc) var(--mal-osc) var(--mal) !important; }",
      "#sec-editor-musical #em-stop:hover { background:var(--mal) !important; filter:brightness(1.1); }",
      /* Iconos nuevos (set moderno del mapa ICONOS): trazo morado de la app
       * (--acento) y acentos turquesa (--acento2), tamaño fijo. Las clases
       * .ac2/.rel/.rell/.relp del SVG se pintan AQUÍ y no en el marcado, para
       * que sigan el tema activo (funciona también en Safari, donde el
       * var() en atributos del SVG no es fiable). */
      "#sec-editor-musical .em-ico { width:16px; height:16px; flex:0 0 auto; stroke:var(--acento); fill:none; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }",
      /* C — «Grueso y contundente» para los iconos de la BARRA compacta
       * (.em-barra): trazo 2.6px para que sigan nítidos a 320px de móvil.
       * Los iconos grandes de los paneles (fuera de .em-barra) conservan el
       * trazo fino duotono (A) a 2px, que es el que les va por su tamaño. */
      "#sec-editor-musical .em-barra .em-ico { stroke-width:2.6; }",
      "#sec-editor-musical .em-ico .ac2 { stroke:var(--acento2); }",
      "#sec-editor-musical .em-ico .rel { fill:var(--acento2); stroke:none; }",
      "#sec-editor-musical .em-ico .rell { fill:var(--acento2); fill-opacity:.3; stroke:none; }",
      "#sec-editor-musical .em-ico .relp { fill:var(--acento); fill-opacity:.14; stroke:none; }",
      "#sec-editor-musical button.em-btn-ico { display:inline-flex; align-items:center; gap:5px; }",

      "/* ---- Menús desplegables ---- */",
      "#sec-editor-musical .em-aud-menupanel { display:none !important; position:absolute; top:20px; left:0; z-index:9999; min-width:190px; }",
      "#sec-editor-musical .em-aud-menupanel.activo { display:block !important; }",
      "#sec-editor-musical .em-aud-menupanel, #sec-editor-musical .aud-menu-lista { background:var(--barra-bg) !important; color:var(--editor-fg) !important; border:1px solid #a0a0a0 !important; border-radius:2px !important; box-shadow:2px 2px 6px rgba(0,0,0,.3) !important; padding:2px 0 !important; }",
      "#sec-editor-musical .em-aud-menuitem { background:transparent !important; border:0 !important; border-radius:0 !important; padding:4px 22px 4px 18px !important; display:block !important; width:100% !important; text-align:left !important; color:var(--editor-fg) !important; font-size:13px !important; cursor:pointer !important; white-space:nowrap !important; }",
      "#sec-editor-musical .em-aud-menuitem:hover { background:var(--acento, #5b3fe0) !important; color:#fff !important; }",
      "#sec-editor-musical .em-aud-menusep { height:1px !important; background:var(--panel-borde) !important; margin:2px 4px !important; }",

      "/* ---- Contenedor de pistas + zona vacía ---- */",
      "#sec-editor-musical .em-aud-pistas, #sec-editor-musical .aud-pistas { background:var(--panel-bg) !important; border:0 !important; border-radius:0 !important; }",

      "/* ---- Fila de pista ---- */",
      "#sec-editor-musical .aud-pista { background:var(--pista-bg) !important; border-bottom:1px solid var(--barra-borde) !important; display:flex !important; }",

      "/* ---- Cabecera de pista: lavanda ---- */",
      "#sec-editor-musical .aud-panel { background:var(--panel-bg) !important; color:var(--editor-fg) !important; border-right:1px solid var(--panel-borde) !important; }",
      "#sec-editor-musical .aud-pista-nombre { background:var(--panel-bg) !important; border:1px solid var(--panel-borde) !important; color:var(--editor-fg) !important; }",
      "#sec-editor-musical .aud-botones button { background:linear-gradient(135deg, var(--acento, #5b3fe0) 0%, var(--acento-osc, #4529c6) 100%) !important; color:#fff !important; border:1px solid var(--acento-osc, #4529c6) !important; border-radius:8px !important; padding:.25rem .2rem !important; font-size:13px !important; }",
      "#sec-editor-musical .aud-botones button.aud-activo, #sec-editor-musical .aud-botones button:active { background:linear-gradient(135deg, var(--acento-osc, #4529c6) 0%, var(--acento, #5b3fe0) 100%) !important; border-color:var(--acento-osc, #4529c6) !important; }",
      "#sec-editor-musical .aud-valor, #sec-editor-musical .aud-deslizador span, #sec-editor-musical .aud-altura span { color:var(--editor-fg) !important; }",

      "/* ---- Área de onda ---- */",
      "#sec-editor-musical .aud-onda { background:var(--pista-bg) !important; }",
      "#sec-editor-musical .aud-clip { background:transparent !important; }",
      "#sec-editor-musical .aud-nombre { color:var(--editor-fg) !important; }",

      "/* ---- Regla de tiempo ---- */",
      "#sec-editor-musical .em-aud-ruler, #sec-editor-musical .aud-regla { background:var(--barra-bg) !important; color:var(--regla-fg) !important; }",

      "/* ---- Barra de estado ---- */",
      "#sec-editor-musical .em-aud-status, #sec-editor-musical .aud-estado { background:var(--barra-bg) !important; border-top:1px solid var(--barra-borde) !important; color:var(--editor-fg) !important; border-radius:0 !important; }",

      "/* ---- VU: una fila con barras, como los medidores de Wavacity ---- */",
      "#sec-editor-musical .em-vu-wrap { background:var(--barra-bg) !important; border-top:1px solid var(--barra-borde) !important; border-bottom:1px solid var(--barra-borde) !important; color:var(--editor-fg) !important; border-radius:0 !important; display:flex !important; align-items:center !important; gap:6px !important; padding:3px 8px !important; }",
      "#sec-editor-musical .em-vu-bar { background:var(--panel-borde) !important; height:13px !important; flex:1 1 auto !important; min-width:70px !important; border:1px solid #888 !important; }",
      "#sec-editor-musical .em-vu-fill { height:100% !important; width:0; background:var(--ok) !important; }",
      "/* ---- Tiradores punteados de barra, como en Wavacity ---- */",
      "#sec-editor-musical .aud-grip { display:inline-block !important; width:9px !important; align-self:stretch !important; margin:2px 5px 2px 1px !important; background-image:radial-gradient(#9a9a9a 1px, transparent 1.5px) !important; background-size:4px 5px !important; }",
      "/* ---- Como en Wavacity: el panel de control de la pista no se va con\n * el scroll horizontal; solo se desplaza la onda y la regla. ---- */",
      "#sec-editor-musical .aud-panel { position:sticky !important; left:0 !important; z-index:6 !important; }",
      "#sec-editor-musical .em-regla-y-pistas { position:relative !important; }",
      "#sec-editor-musical .em-regla-esquina { position:absolute !important; left:0 !important; top:0 !important; height:22px !important; background:var(--regla-bg) !important; z-index:3 !important; pointer-events:none !important; }",

      "/* ---- Panel lateral de carga ---- */",
      "#sec-editor-musical .aud-carga { background:var(--barra-bg) !important; border:0 !important; border-right:1px solid var(--panel-borde) !important; border-radius:0 !important; }",

      "/* ---- Ocultar lateral heredado ---- */",
      "#sec-editor-musical .em-lateral, #sec-editor-musical #em-lateral { display:none !important; }",

    ].join("\n");

    document.head.appendChild(st);

  })();



  // ---------- Estado ----------

  var state = {

    comp: null,

    audios: {},

    hist: [],

    redo: [],

    pps: 80,

    tool: "select",

    snap: false,

    monitor: 1,

    playing: false,

    drag: null,

    selAnchor: null,

    /* Selección por pistas (estilo Audacity): ids de las pistas cuyo
     * intervalo está marcado. Vacío = ninguna pista marcada. */
    selPistas: [],

    /* Secuencia MIDI importada, tal cual se leyó del archivo.
     *
     * `null` significa «no hay MIDI». NO es una pista de audio ni un synthe-
     * tizador: es exactamente lo que el archivo contiene (tempo, pistas con
     * nombre, y de cada nota su altura, velocidad, instante y duración), y se
     * puede volver a escribir tal cual. El editor de audio no se mixes con esto
     * ni se inventa nada a partir de él. */
    midi: null,

    /* Marcador que se ha elegido en la pista o en la lista, para poder
     * renombrarlo o borrarlo sin tener que acertar con el clic. */
    marcadorSel: null,

    /* Duración objetivo en segundos. 0 = no hay objetivo fijado; NO recorta ni
     * acelera nada por su cuenta, solo sirve para comparar con la actual. */
    duracionObjetivo: 0,

    /* Interruptores reales del menú Ver. */
    mostrarRegla: true,

    mostrarPaneles: true

  };



  function $e(x) { return document.getElementById(x); }

  /* Al crear una composición NUEVA se limpia también la selección. Antes se
   * quedaban los ids de las pistas de la composición anterior, y como
   * `pistasSel()` devolvía esa lista de ids MUERTOS, operaciones como
   * dividir, recortar o fundido apuntaban a pistas que ya no existían y no
   * hacían nada (el botón «parecía no funcionar»). Demostrado: selPistas
   * ["…cl488"] sobre una pista nueva "…ntt5u" → fundido sin efecto. */
  function nuevaComp(nombre) { state.comp = M.nuevaComposicion(genId(), nombre || nombreCompDefecto()); state.audios = {}; state.hist = []; state.redo = []; state.playing = false; state.sel = null; state.selPistas = []; state.selectedTrack = null; /* El portapapeles guardaba una composición entera ya desconectada: sin limpiarlo, tras «Nuevo» se podía pegar audio de la composición anterior. */ state.clipboard = null; }



  function pushHist() {

    if (!state.comp) return;

    state.hist.push(M.clonar(state.comp));

    if (state.hist.length > 100) state.hist.shift();

    state.redo = [];

  }

  /* Como pushHist, pero guarda la instantánea que se le pasa —la del ANTES
   * de un arrastre— en vez del estado actual. Lo necesitan los arrastres:
   * el movimiento muta el clip DURANTE el mousemove, y en el mouseup el
   * estado actual ya es el nuevo; si se guardaba ese, «deshacer»
   * restauraba el propio arrastre y no se deshacía nada (reproducido por
   * herramientas/historial-arrastre-prueba.js). Y si el ratón se pulsa y
   * se suelta sin mover, no se guarda nada: no debe quedar un paso que no
   * deshace nada, ni perderse la pila de «rehacer» por un clic inofensivo. */
  function pushHistDesde(snap) {
    if (!snap) { pushHist(); return; }
    state.hist.push(snap);
    if (state.hist.length > 100) state.hist.shift();
    state.redo = [];
  }

  function undo() { if (!state.hist.length) return; state.redo.push(M.clonar(state.comp)); state.comp = M.clonar(state.hist.pop()); selSync(); renderAll(); }

  function redo() { if (!state.redo.length) return; state.hist.push(M.clonar(state.comp)); state.comp = M.clonar(state.redo.pop()); selSync(); renderAll(); }



  /* Un AudioContext SUSPENDIDO no está muerto: está parado. Las fuentes se
   * programan igual, `playing` se pone a true y el cursor se mueve, pero no
   * sale NI UNA muestra por el bus maestro. Es el motivo más frecuente de
   * «el editor no suena» y en Safari ocurre a diario: el contexto se crea al
   * abrir la aplicación, antes de que haya ningún gesto del usuario, y Safari
   * lo deja suspendido; también lo suspende al volver de segundo plano.
   *
   * Antes esto solo miraba si el contexto estaba CERRADO, así que de suspendido
   * no se enteraba y se quedaba en silencio. Ahora se reanuda. Se delega en
   * Motor.init() —que ya sabe hacerlo, igual que hace el motor de la
   * multipista— y se traga el fallo porque un `resume()` rechazado (por
   * ejemplo, sin gesto todavía) no puede romper la reproducción: en ese caso
   * sonará en cuanto haya un clic, que es cuando el navegador lo permite. */
  function ensureCtx() {
    if (!Motor.ctx || Motor.ctx.state === "closed") { Motor.init(); return; }
    if (Motor.ctx.state === "suspended") { try { Motor.init(); } catch (e) { try { Motor.ctx.resume(); } catch (e2) {} } }
  }

  function decodeFile(file) {

    return new Promise(function (resolve, reject) {

      var fr = new FileReader();

      fr.onload = function () { ensureCtx(); Motor.ctx.decodeAudioData(fr.result.slice(0)).then(resolve).catch(reject); };

      fr.onerror = function () { reject(new Error(T("em.noLeerArchivo", "No se pudo leer el archivo"))); };

      fr.readAsArrayBuffer(file);

    });

  }

  /* audioPeaks(buf) -> { buckets, por, datos, canales }
   * Picos por CANAL: así una pista estéreo dibuja sus dos formas de onda
   * reales (L/R) y una mono dibuja una sola. `datos` sigue siendo el canal
   * 0 para cualquier código viejo que lo lea. */
  function audioPeaks(buf) {

    var n = buf.length;

    var buckets = Math.min(8192, Math.max(400, Math.floor(n / 128)));

    var por = Math.max(1, Math.floor(n / buckets));

    var canales = [];

    for (var ch = 0; ch < buf.numberOfChannels; ch++) {

      var info = buf.getChannelData(ch);

      var datos = new Float32Array(buckets);

      for (var b = 0; b < buckets; b++) {

        var mn = 0, mx = 0, s = b * por, e = Math.min(s + por, n);

        for (var i = s; i < e; i++) { var v = info[i]; if (v > mx) mx = v; if (v < mn) mn = v; }

        datos[b] = Math.max(Math.abs(mx), Math.abs(mn));

      }

      canales.push(datos);

    }

    return { buckets: buckets, por: por, datos: canales[0], canales: canales };

  }



  /* anadirBufferAEditor(buf, nombre, origen) -> Promise<pista>
   *
   * Camino de importación para cuando el audio YA VIENE DECODIFICADO, que es
   * el caso del importador de URL: ahí no hay un `File` que leer, hay un
   * AudioBuffer que el navegador acaba de decodificar.
   *
   * Reutiliza el MISMO `anadirAudioAEditor` que usan la importación de archivo
   * y la biblioteca —una pista nueva con un clip que ocupa todo el audio y sus
   * picos calculados—, precisamente para que no exista una segunda vía que se
   * comporte distinto de las demás. Aquí no se inventa nada: se llama a la
   * función de siempre y se le encaja encima `fitView` + `renderAll`, que es lo
   * que hacía `importarArchivo`.
   *
   * La diferencia con `importarArchivo` es UNA y es importante: esta promesa
   * RECHAZA si algo falla. `importarArchivo` se traga el error en su `catch` y
   * resuelve igualmente, así que quien la llama no puede saber si la pista
   * entró o no — y desde fuera eso se traduce en «se ha añadido a Música y al
   * Editor» cuando igual no se ha añadido a ninguna parte. */
  function anadirBufferAEditor(buf, nombre, origen) {

    return new Promise(function (resolve, reject) {

      try {

        if (!buf || !buf.duration) { reject(new Error(T("em.noAudio", "no hay audio"))); return; }
        if (!state.comp) nuevaComp();

        var pista = anadirAudioAEditor(buf, nombre ||
            T_("em.pistaPorDefecto", "Pista"), origen || "buffer");

        fitView();
        renderAll();

        setStatus(T_("em.estado.anadidoEditor", {n: nombre || ""}));

        resolve(pista);

      } catch (e) { reject(e); }

    });

  }

  // ---------- Importación ----------

  /* anadirAudioAEditor(buf, nombre, origen) -> pista
   * Camino común de «traer audio a la composición actual»: pista nueva con
   * un clip que ocupa todo el audio. Lo comparten la importación de
   * archivo, la biblioteca y el panel «Del proyecto». */
  function anadirAudioAEditor(buf, nombre, origen) {

    pushHist();

    var aid = genId();

    state.audios[aid] = { id: aid, nombre: nombre, origen: origen, buffer: buf, peaks: audioPeaks(buf) };

    var pista = M.nuevaPista(genId(),
      String(nombre || T_("em.pistaPorDefecto", "Pista"))
        .replace(/\.[^.]+$/, ""));

    pista.audioId = aid;

    pista.clips.push(M.nuevoClip(genId(), aid, 0, buf.duration, 0));

    state.comp.pistas.push(pista);

    state.selectedTrack = pista.id;

    return pista;

  }

  /* Importa varios archivos de audio como pistas independientes, todas
   * empezando en t=0 para conservar la sincronización (p. ej. las pistas
   * de una canción separada con una herramienta externa). */
  function importarPistasSincronizadas() {

    if (!state.comp) nuevaComp();

    var fi = document.createElement("input");
    fi.type = "file";
    fi.accept = "audio/*";
    fi.multiple = true;
    fi.style.display = "none";
    document.body.appendChild(fi);

    fi.onchange = function () {
      var files = Array.prototype.slice.call(fi.files || []);
      fi.remove();
      if (!files.length) { emStatus(T_("em.estado.cancelado", "Cancelado.")); return; }

      /* Decodificar todos los archivos primero, sin tocar el estado. */
      var decodificados = [];
      var pendientes = files.length;
      var errores = [];

      files.forEach(function (file) {
        decodeFile(file).then(function (buf) {
          decodificados.push({ file: file, buf: buf });
        }).catch(function (e) {
          errores.push(file.name + ": " + ((e && e.message) || e));
        }).then(function () {
          pendientes--;
          if (pendientes > 0) return;

          /* Todos decodificados: mostrar resumen y pedir confirmación. */
          if (decodificados.length === 0) {
            emStatus(T_("em.estado.sinAudioDecodificable",
              "Ningún archivo se ha podido decodificar."), true);
            if (errores.length) emStatus(errores.join("; "), true);
            return;
          }

          /* Aviso si las duraciones difieren. */
          var duraciones = decodificados.map(function (d) { return d.buf.duration; });
          var minD = Math.min.apply(null, duraciones);
          var maxD = Math.max.apply(null, duraciones);
          var avisoDur = (maxD - minD > 0.1)
            ? T_("em.estado.duracionesDistintas",
                "Aviso: las pistas tienen duraciones distintas (" +
                minD.toFixed(2) + " s – " + maxD.toFixed(2) + " s). " +
                "Se mantendrá la posición inicial (t=0) sin recortar.")
            : "";

          var nombres = decodificados.map(function (d) { return d.file.name; }).join("\\n  - ");
          var msg = T_("em.estado.confirmarPistas",
            "Se importarán " + decodificados.length + " pista(s) sincronizadas (t=0):\\n  - " +
            nombres + (avisoDur ? "\\n\\n" + avisoDur : "") +
            "\\n\\n¿Continuar?");

          if (!confirm(msg)) { emStatus(T_("em.estado.cancelado", "Cancelado.")); return; }

          pushHist();
          decodificados.forEach(function (d) {
            anadirAudioAEditor(d.buf, d.file.name, "importacion-sincronizada");
          });
          renderAll();
          emStatus(T_("em.estado.pistasImportadas",
            {n: decodificados.length}, "Importadas {n} pista(s) sincronizadas."));
          if (errores.length) emStatus(errores.join("; "), true);
        });
      });

      emStatus(T_("em.estado.seleccionando", "Selecciona los archivos…"));
    };

    fi.click();
  }

  function importarArchivo(file) {

    return decodeFile(file).then(function (buf) {

      anadirAudioAEditor(buf, file.name, "local");

      fitView();

      renderAll();

      setStatus(T_("em.estado.importado", {n: file.name}));

    }).catch(function (e) { setStatus(T_("em.estado.errorImportar", {n: file.name, e: (e && e.message || e)}), true); });

  }



  function importarDesdeBiblioteca(pieza, fuente) {

    try { if (typeof window.navegar === "function") window.navegar("editor-musical"); } catch (e) {}

    if (!state.comp) nuevaComp();

    if (typeof window.bibAudioParaEditor === "function") {

      window.bibAudioParaEditor(pieza, fuente).then(function (ab) {

        ensureCtx();

        Motor.ctx.decodeAudioData(ab.slice(0)).then(function (buf) {

          anadirAudioAEditor(buf, pieza.nombre ||
            T_("em.pistaDefecto", "pista"), "biblioteca");

          renderAll();

          setStatus(T_("em.estado.anadidoEditor", {n: pieza.nombre || ""}));

        }).catch(function (e) { setStatus(T_("em.estado.errorDecodificar", {e: (e && e.message || e)}), true); });

      }).catch(function (e) { setStatus(T_("em.estado.noPudoTraerAudio", {e: (e && e.message || e)}), true); });

    } else setStatus(T_("em.estado.funcionNoDisponible"), true);

  }

  /* Cuánto se espera por pieza antes de darla por perdida.
   *
   * `bibAudioParaEditor` no siempre resuelve: hay archivos (por ejemplo un AIF
   * sin comprimir, que se pasa del tope de 24 MB que pone el servidor) cuya
   * respuesta llega pero nunca llega el audio decodificado, y la promesa se
   * queda esperando para siempre. Comprobado también con el botón de una sola
   * pieza, así que es anterior a este código; aquí solo se evita que un archivo
   * así se lleve por delante las demás del lote.
   *
   * Tres minutos de sobra para una canción normal: si a los tres minutos no ha
   * llegado, no va a llegar. */
  var _TIMEOUT_PIEZA_MS = 180000;

  function _esperarConTope(p, ms) {
    return new Promise(function (resolve, reject) {
      var resuelto = false;
      var reloj = setTimeout(function () {
        if (resuelto) return;
        resuelto = true;
        reject(new Error("TIEMPO_AGOTADO"));
      }, ms);
      p.then(function (v) {
        if (resuelto) return;
        resuelto = true; clearTimeout(reloj); resolve(v);
      }, function (e) {
        if (resuelto) return;
        resuelto = true; clearTimeout(reloj); reject(e);
      });
    });
  }

  /* importarVariasDesdeBiblioteca(lista, fuente) -> Promise<{ok,total,fallos}>
   *
   * Varias piezas de golpe desde la Biblioteca. Va aquí y no en app.js por dos
   * razones: cambiar de pestaña es cosa del editor, y traer el audio y
   * decodificarlo también. Así que la Biblioteca solo pide y cuenta.
   *
   * Se navega UNA vez (no una por canción), y cada pieza se trae por su
   * cuenta. Si una falla, no se corta el resto: se cuenta y se sigue, que es lo
   * que espera quien ha marcado diez canciones y solo una ha salido mala. */
  function importarVariasDesdeBiblioteca(lista, fuente) {
    var piezas = (lista || []).filter(function (p) { return p; });
    var resumen = { total: piezas.length, ok: 0, fallos: [], agotadas: 0 };

    try { if (typeof window.navegar === "function") window.navegar("editor-musical"); }
    catch (e) { /* sin navegación: se sigue, el editor ya estará abierto */ }

    if (!state.comp) nuevaComp();
    if (!piezas.length) return Promise.resolve(resumen);

    if (typeof window.bibAudioParaEditor !== "function") {
      return Promise.resolve({ total: piezas.length, ok: 0,
                               fallos: piezas.slice(),
                               error: "SIN_VIA" });
    }

    try { ensureCtx(); } catch (e) { /* el error sale luego, al decodificar */ }

    /* De una en una y no en paralelo: traer y decodificar diez MP3 a la vez
     * abre diez descargas contra la fuente y satura la memoria del
     * dispositivo, que es donde se hace esto. */
    function siguiente(i) {
      if (i >= piezas.length) {
        if (resumen.ok) renderAll();
        return Promise.resolve(resumen);
      }
      var pieza = piezas[i];
      return _esperarConTope(window.bibAudioParaEditor(pieza, fuente),
                             _TIMEOUT_PIEZA_MS)
        .then(function (ab) {
          return Motor.ctx.decodeAudioData(ab.slice(0));
        })
        .then(function (buf) {
          anadirAudioAEditor(buf, pieza.nombre ||
            T_("em.pistaDefecto", "pista"), "biblioteca");
          resumen.ok++;
        })
        .catch(function (e) {
          resumen.fallos.push(pieza);
          /* Se distingue una de otra: no es lo mismo que el servidor no
           * conteste que un archivo que no acaba de llegar nunca. */
          if (e && e.message === "TIEMPO_AGOTADO") resumen.agotadas++;
        })
        .then(function () { return siguiente(i + 1); });
    }
    return siguiente(0);
  }

  /* importarTemaDelProyecto(tema) -> Promise<bool>
   * Trae el audio de un tema ya guardado en el proyecto (Música) y lo añade
   * como pista. Pasa el tema tal cual a `window.bibAudioTema`, la misma vía
   * que Multipista: así el audio local del proyecto y las referencias
   * externas siguen cada uno su camino. */
  function importarTemaDelProyecto(tema) {

    if (typeof window.bibAudioTema !== "function") {

      setStatus(T_("em.estado.funcionNoDisponible"), true);

      return Promise.resolve(false);

    }

    return window.bibAudioTema(tema).then(function (ab) {

      ensureCtx();

      return Motor.ctx.decodeAudioData(ab.slice(0)).then(function (buf) {

        anadirAudioAEditor(buf, tema.nombre ||
          T_("em.piezaDefecto", "pieza"), "proyecto");

        renderAll();

        setStatus(T_("em.estado.anadidoEditor", {n: tema.nombre || ""}));

        return true;

      });

    }).catch(function (e) {

      setStatus(T_("em.estado.noPudoTraer", {n: tema.nombre || "", e: (e && e.message || e)}), true);

      return false;

    });

  }

  /* importarDelProyecto() -> undefined
   * recoge las piezas YA añadidas al proyecto (Música) y las trae al
   * editor, como hace Multipista. Con proyecto inexistente o sin temas de
   * biblioteca, avisa exacto. */
  function importarDelProyecto() {

    var proj = window.MDS && MDS.proyecto;

    if (!proj || !proj.actual) {

      setStatus(T_("em.noProyecto","No existe proyecto. Créalos primero en la pestaña Proyecto."), true);

      return;

    }

    var temas = (proj.actual.musica && proj.actual.musica.temas) || [];

    if (!temas.length) {

      var msgVacia = T_("multiplay.bibliotecaVacia",

        "No hay piezas de biblioteca en el proyecto. Añádelas antes desde la Biblioteca.");

      setStatus(msgVacia, true);

      /* El botón no se queda en un aviso muerto: te lleva a la Biblioteca,
         donde están los botones que añaden las piezas (y desde ahí,
         «Añadir al editor» te devuelve aquí con la pista cargada). */

      try {

        if (typeof window.navegar === "function") window.navegar("biblioteca");

        if (typeof window.bibAviso === "function") window.bibAviso(msgVacia, false);

      } catch (e) { /* sin navegación: el aviso del editor sigue en pie */ }

      return;

    }

    if (!state.comp) nuevaComp();

    setStatus(T_("multiplay.cargando", "Cargando pistas del proyecto…"));

    temas.reduce(function (p, tema) {

      return p.then(function (oks) {

        return importarTemaDelProyecto(tema).then(function (ok) { oks.push(ok); return oks; });

      });

    }, Promise.resolve([])).then(function (oks) {

      var n = oks.filter(function (x) { return x; }).length;

      fitView();

      renderAll();

      setStatus(n + "/" + temas.length + " piezas del proyecto añadidas", n < temas.length);

    });

  }



  function setStatus(msg, error) {

    /* Como Multipista: los avisos van dentro de la propia barra de
     * estado (`.aud-est-libre` #em-aviso); #em-status queda de reserva. */
    var el = $("em-aviso") || $("em-status"); if (!el) return;

    if (el.id === "em-aviso") el.className = "aud-est-libre" + (error ? " aud-error" : "");

    else el.style.color = error ? "#a00000" : "#000";

    el.textContent = msg || "";

  }

  /* fmtTiempo(seg) -> "m:ss.mmm"
   * Mismo formato que `formatoTiempo` de Multipista, para que la barra
   * inferior del editor muestre el tiempo exactamente igual. */
  function fmtTiempo(seg) {

    if (typeof seg !== "number" || !isFinite(seg) || seg < 0) seg = 0;

    var m = Math.floor(seg / 60);

    var s = seg - m * 60;

    var entero = Math.floor(s);

    var milis = Math.round((s - entero) * 1000);

    if (milis === 1000) { entero += 1; milis = 0; }

    return m + ":" + (entero < 10 ? "0" : "") + entero + "." +

      (milis < 100 ? (milis < 10 ? "00" : "0") : "") + milis;

  }



  // ---------- Geometría ----------

  function totalDur() { if (!state.comp) return 1; var d = M.duracionComposicion(state.comp); return d > 0 ? d : 1; }

  function contentWidth() { return Math.max(600, totalDur() * state.pps + 60); }

  function fitView() {

    var avail = (window.innerWidth || 1000) - 260;

    if (avail < 100) avail = 100;

    state.pps = Math.max(4, avail / Math.max(1, totalDur()));

  }



  /* Pone la vista sobre un trozo concreto de la línea de tiempo: zoom para
   * que el trozo llene el ancho de las pistas, y desplazamiento hasta su
   * principio.
   *
   * Existe por una razón muy concreta: con el zoom de siempre (la
   * composición entera en pantalla) un fundido de 1,5 s ocupa SEIS píxeles de
   * ancho, así que no se veía absolutamente nada —quien lo aplicaba no tenía
   * manera de saber si se había aplicado o no, y se quedaba con la duda—.
   * Ahora toda operación sobre una selección deja la vista encima del trozo
   * que acaba de cambiar, con el resultado delante de los ojos. */
  function verRango(desde, hasta, margen) {

    var cont = $("em-pistas");

    if (!cont) return;

    if (!(hasta > desde)) return;

    var m = (typeof margen === "number") ? margen : Math.max(0.5, (hasta - desde) * 0.25);

    var ini = Math.max(0, desde - m);

    var largo = Math.max(1e-6, (hasta + m) - ini);

    var avail = Math.max(160, cont.clientWidth - 30);

    state.pps = Math.max(4, Math.min(500, avail / largo));

    renderAll();

    try { cont.scrollLeft = Math.max(0, ini * state.pps - 10); } catch (e) { /* sinscroll */ }

  }



  /* Enfoca la selección actual, si la hay: la forma corta que usan las
     operaciones sobre selección para dejar su resultado a la vista. */
  function enfocarSeleccion() {

    var s = sel();

    if (!s) return;

    var ns = M.normalizarSeleccion(s);

    if (!ns) return;

    verRango(ns.desde, ns.hasta);

  }



  function trackH(p) { return Math.max(180, Math.min(720, Math.round((p.altura || 7) * 13) + 40)); }



  // ---------- Rejilla (compartida por la regla y el «ajuste a la cuadrícula») ----------

  var PASOS_REGLA = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60];

  /* pasoRegla() -> segundos por marca mayor de la regla, al zoom actual.
   * Lo usan el dibujo de la regla y el ajuste a la cuadrícula, para que la
   * selección salte exactamente a las marcas que se ven. */
  function pasoRegla() {

    var step = PASOS_REGLA[PASOS_REGLA.length - 1];

    for (var i = 0; i < PASOS_REGLA.length; i++) { if (PASOS_REGLA[i] * state.pps >= 50) { step = PASOS_REGLA[i]; break; } }

    return step;

  }

  /* cuantizar(t) -> t ajustado a la rejilla, solo si el ajuste está activo
   * (menú Ver → «Ajuste a la cuadrícula»). Sin ajuste, devuelve t tal cual. */
  function cuantizar(t) { return state.snap ? Math.round(t / pasoRegla()) * pasoRegla() : t; }

  /* Selección por pistas: `state.selPistas` es la lista de ids marcados.
   * Una selección hecha arrastrando en una pista toca solo a esa; la hecha
   * en la regla o con Ctrl+E marca todas (como Audacity). */
  function pistaMarcada(pid) { return (state.selPistas || []).indexOf(pid) >= 0; }

  function marcarTodasPistas() {

    state.selPistas = (state.comp && state.comp.pistas || []).map(function (p) { return p.id; });

  }



  // ---------- Dibujo ----------

  function dibujarRegla(canvas) {

    if (!canvas) return;

    var pistasDiv = $('em-pistas');

    var panel = pistasDiv ? pistasDiv.querySelector('.aud-panel') : null;

    if (panel) {

      var pw = panel.getBoundingClientRect ? (panel.getBoundingClientRect().width || 0) : 0;

      if (pw > 0) state.panelWidth = pw;

    }

    var off = state.panelWidth || 152;

      /* El lateral de la pista de marcadores mide lo mismo que el panel de las
       * pistas, y lo toma de AQUI, que es donde ya se mide el panel de verdad.
       *
       * Antes su ancho venia de `var(--em-panel-ancho, 152px)` en el CSS, y esa
       * variable no la define nadie: el resultado era SIEMPRE 152 px. En una
       * ventana estrecha el panel real se estrecha (`.aud-panel` pasa de
       * `9.5rem` a `7rem` por debajo de 700 px), el panel bajaba a 112 px y el
       * lateral se quedaba en 152: 40 px de desfase, con los marcadores 40 px a
       * la derecha de donde les tocaba y sin cuadrar con la regla.
       *
       * Se escribe como ancho medido en pixeles, nunca como desplazamiento
       * acumulado: el valor sale siempre del panel, no de lo anterior, asi que
       * no puede derivarse ni acumularse con los repintados. */
      var lateralMk = document.querySelector(".em-marcadores-lateral");

      if (lateralMk && lateralMk.__mkAncho !== off) {

        lateralMk.style.width = off + "px";

        lateralMk.__mkAncho = off;

      }

    /* Esquina fija sobre la regla: tapa la zona que queda encima del panel
     * de la pista cuando las pistas hacen scroll horizontal (el panel es
     * sticky y tapa la onda en ese mismo trozo, así todo queda alineado). */
    var esquina = $("em-regla-esquina");

    if (esquina) esquina.style.width = off + "px";

    var dpr = window.devicePixelRatio || 1;

    var pw = state.panelWidth || 152;
    var w = Math.max((pistasDiv && pistasDiv.scrollWidth) || 0, pw + contentWidth(), pw + 600, 600);
    var h = 22;

    canvas.width = w * dpr; canvas.height = h * dpr;

    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';

    var ctx = canvas.getContext('2d');

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = varCSS('--regla-bg', '#f1f3f8'); ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = varCSS('--regla-linea', '#6f7690'); ctx.beginPath(); ctx.moveTo(off, h - 0.5); ctx.lineTo(w, h - 0.5); ctx.stroke();

    var step = pasoRegla();

    var minor = step / 5;

    ctx.fillStyle = varCSS('--regla-fg', '#3a4260'); ctx.font = '9px Tahoma';

    ctx.strokeStyle = varCSS('--regla-linea', '#6f7690');

    for (var t = 0; t <= totalDur() + step; t += minor) {

      var x = off + t * state.pps;

      if (x < off || x > w) continue;

      var isMajor = Math.abs((t / step) - Math.round(t / step)) < 1e-9;

      ctx.beginPath();

      ctx.moveTo(Math.round(x) + 0.5, h - (isMajor ? 8 : 4));

      ctx.lineTo(Math.round(x) + 0.5, h);

      ctx.stroke();

      if (isMajor) ctx.fillText((Math.round(t * 100) / 100).toFixed(2).replace(/\.?0+$/, ''), x + 2, 9);

    }

  }



  /* sincronizarRegla() — la regla está FUERA del cuadro con scroll
   * (#em-pistas), así que cuando las pistas corren en horizontal se mueve
   * con transform: nunca sobresale del cuadro (el CSS la recorta) y el
   * tick de un segundo queda exactamente sobre la onda de ese segundo. */
  function sincronizarRegla() {

    var regla = $("em-regla");

    var pistas = $("em-pistas");

    if (regla && pistas) {

      regla.style.transform = pistas.scrollLeft ? "translateX(" + (-pistas.scrollLeft) + "px)" : "";

      /* La pista de marcadores se desplaza con las pistas, igual que la regla.
       * Sin esto, al hacer scroll los marcadores se quedan clavados en su sitio
       * en vez de moverse con la música, y dejan de caer sobre su instante. */

      var zona = document.querySelector(".em-marcadores-zona");

      if (zona) {

        zona.scrollLeft = pistas.scrollLeft;

      }

    }

  }



  function dibujarPista(canvas, pista) {

    if (!canvas) return;

    var dpr = window.devicePixelRatio || 1;

    var ps = state.pps;

    /* La altura la manda la CAJA, no el dibujo.
     *
     * Antes se escribia `canvas.style.height = trackH(pista)` en pixeles fijos
     * desde JavaScript. El estilo en linea gana al CSS, asi que el lienzo
     * acababa mas alto que su contenedor (`.aud-clip`, que va de `top:4px` a
     * `bottom:4px`) y, con `overflow: hidden`, se le recortaba la parte de
     * abajo: justo el canal derecho. Ahora se mide la caja ya maquetada y se
     * pinta sobre ella, de modo que no depende de que los numeros cuadren por
     * casualidad y se reajusta solo al cambiar el tamano de la ventana. */
    var cw = contentWidth();

    var th = trackH(pista);

    var caja = canvas.parentElement;               /* .aud-clip */

    var altoCaja = caja ? Math.round(caja.clientHeight) : 0;

    if (altoCaja > 20) th = altoCaja;

    canvas.width = cw * dpr; canvas.height = th * dpr;

    canvas.style.width = cw + "px"; canvas.style.height = th + "px";

    var ctx = canvas.getContext("2d");

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = varCSS('--pista-bg', '#d7dbe6'); ctx.fillRect(0, 0, cw, th);

    // center line

    ctx.strokeStyle = varCSS('--onda-linea', '#707688'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, th / 2); ctx.lineTo(cw, th / 2); ctx.stroke();

    // grid lines

    ctx.strokeStyle = varCSS('--onda-rejilla', '#e2e6ee');

    // clips

    var haySolo = state.comp.pistas.some(function (p) { return p.solo; });

    var pistaVol = pista.silencio ? 0 : (pista.volumen || 1);

    if (haySolo && !pista.solo) pistaVol = 0;

    /* Carriles = máximo de canales REAL de los audios de la pista: estéreo
     * dibuja dos formas de onda (I y D) y mono dibuja una sola; nunca se
     * inventa un segundo canal. */
    var carriles = 1;

    (pista.clips || []).forEach(function (clip) {

      var a = state.audios[clip.audioId];

      if (a && a.peaks && a.peaks.canales && a.peaks.canales.length) carriles = Math.max(carriles, a.peaks.canales.length);

    });

    var altoCarril = th / carriles;



    (pista.clips || []).forEach(function (clip) {

      var audio = state.audios[clip.audioId];

      if (!audio || !audio.buffer) return;

      var x0 = clip.posicion * ps;

      var w = clip.duracion * ps;

      ctx.save();

      // clip background stripe

      ctx.fillStyle = state.selectedTrack === pista.id && state.drag && state.drag.clipId === clip.id ? "rgba(0,0,0,0.06)" : "rgba(0,120,215,0.05)";

      ctx.fillRect(x0, 0, w, th);

      // boundary

      ctx.strokeStyle = "rgba(120,120,120,0.6)"; ctx.lineWidth = 1;

      ctx.strokeRect(x0 + 0.5, 0.5, w - 1, th - 1);

      /* Un carril por canal real del audio.
       *
       * `peaks` puede todavía no existir: al meter una pista nueva, los picos
       * se calculan DESPUÉS del primer dibujado, así que aquí `audio.peaks` es
       * `null` en ese primer momento. Antes se leía sin comprobar
       * (`audio.peaks.canales`) y eso reventaba con «Cannot read properties of
       * null». Como el error pasaba dentro de `renderAll()`, lo recogía el
       * importador de URL y el destino «Añadir al Editor musical» acababa
       * dando error aunque la pista ya estuviera dentro del editor. Ahora, si no
       * hay picos todavía, se dibuja el clip sin su onda y se deja que el
       * dibujado siguiente la ponga. */
      /* Si todavía no hay picos, se calculan aquí en vez de dejar la pista en
         blanco. Antes, sin picos, se leía `audio.peaks.canales` a pelo y
         reventaba; al taparlo para que no fallara se quedó dibujando una caja
         vacía sin decir nada. Calcularlos aquí es barato (una sola pasada por
         el búfer) y garantiza que una pista recién creada muestra su onda. */
      if (!audio.peaks && audio.buffer) {
        try { audio.peaks = audioPeaks(audio.buffer); } catch (e) { audio.peaks = null; }
      }

      var canales = audio.peaks ? (audio.peaks.canales || (audio.peaks.datos ? [audio.peaks.datos] : [])) : [];

      for (var ch = 0; ch < carriles; ch++) {

        if (ch > 0) {

          ctx.strokeStyle = varCSS('--pista-borde', '#818899'); ctx.lineWidth = 1; ctx.beginPath();

          ctx.moveTo(0, Math.round(altoCarril * ch) + 0.5); ctx.lineTo(cw, Math.round(altoCarril * ch) + 0.5); ctx.stroke();

        }

        if (ch >= canales.length) continue;   // el audio es más corto en canales: sin onda inventada

        var datosCh = canales[ch];

        /* Forma de onda por PÍXEL (estilo Audacity): en lugar de reutilizar el
         * pico de un bucket fijo para toda una columna (lo que daba escalones
         * «cuadrados»), se calcula el min/max real de los samples que caen en
         * esa columna cuando el rango es pequeño. Para zoom muy alejado, donde
         * cada columna cubre miles de samples, se reutiliza el bucket precalculado
         * por rendimiento. */
        var rawCh = (audio.buffer && typeof audio.buffer.getChannelData === "function")
          ? audio.buffer.getChannelData(ch) : null;
        var srRaw = (audio.buffer && audio.buffer.sampleRate) ? audio.buffer.sampleRate : 44100;
        var nRaw = (audio.buffer && audio.buffer.length) ? audio.buffer.length : 0;

        var centroY = altoCarril * ch + altoCarril / 2;

        ctx.strokeStyle = clip.silenciado
            ? varCSS('--pista-borde', '#818899')
            : varCSS('--onda-trazo', '#2b3358');

        var colIni = Math.max(0, Math.floor(x0));

        var colFin = Math.min(cw, Math.ceil(x0 + w));

        for (var i = colIni; i <= colFin; i++) {

          var t2 = i / ps;

          if (t2 < clip.posicion - 1e-9 || t2 > clip.posicion + clip.duracion + 1e-9) continue;

          var clipT2 = t2 - clip.posicion;

          if (clipT2 < 0) clipT2 = 0;

          if (clipT2 > clip.duracion) clipT2 = clip.duracion;

          var srcT2 = clip.inicio + clipT2 * (clip.velocidad || 1);

          if (srcT2 < 0 || srcT2 > audio.buffer.duration) continue;

          /* Rango de samples cubierto por esta columna (1 px = 1/ps segundos). */
          var clipT2end = Math.min(clipT2 + (1 / Math.max(1e-9, ps)), clip.duracion);
          var srcT2end = clip.inicio + clipT2end * (clip.velocidad || 1);
          var s0 = Math.floor(srcT2 * srRaw);
          var s1 = Math.ceil(srcT2end * srRaw);
          if (s0 < 0) s0 = 0;
          if (s1 > nRaw) s1 = nRaw;

          var amp2;
          if (rawCh && s1 > s0 && (s1 - s0) <= 4096) {
            var mn = 0, mx = 0;
            for (var si = s0; si < s1; si++) { var v = rawCh[si]; if (v > mx) mx = v; if (v < mn) mn = v; }
            amp2 = Math.max(Math.abs(mx), Math.abs(mn));
          } else {
            var bucket2 = Math.floor(srcT2 / Math.max(1e-9, audio.buffer.duration) * (audio.peaks.buckets - 1));
            if (bucket2 < 0) bucket2 = 0;
            if (bucket2 >= audio.peaks.buckets) bucket2 = audio.peaks.buckets - 1;
            amp2 = datosCh[bucket2];
          }

          var gain2 = M.valorDeGanancia(clip, clipT2);

          if (clip.silenciado) gain2 = 0;

          /* `valorDeGanancia` YA multiplica por el volumen del clip (es la
           * misma curva que usa el motor). Multiplicarlo otra vez aquí dibujaba
           * amplitud² frente a la amplitud real: con ganancia 0,5 se veía la
           * onda a la mitad de alto de lo que suena. Una sola curva, un solo
           * sitio donde se aplique. */

          var hh = amp2 * gain2 * pistaVol * (altoCarril * 0.78);

          ctx.lineWidth = (!clip.silenciado) ? 1.5 : 1;

          ctx.beginPath();

          ctx.moveTo(i, centroY - hh);

          ctx.lineTo(i, centroY + hh);

          ctx.stroke();

        }

      }

      /* Etiquetas de canal (I/D) de las pistas estéreo: en el PANEL FIJO de la
       * pista, no en la onda.
       *
       * Antes se escribían con `fillText` sobre el lienzo, en el borde de
       * CADA clip (`x0 + 2`). En una pista partida en trozos —que es lo que
       * hacen los fundidos, los cortes y los divisiones— cada clip nuevo
       * estrenaba su propia letra, y la onda se llenaba de «I» y «D»
       * sueltas que no significaban nada: el usuario las confundía con
       * marcas del fundido. En Audacity los canales se identifican en el
       * panel de la pista, que además no se va con el scroll horizontal:
       * es el sitio correcto y se ve siempre. */
      var canalesEl = canvas.closest ?
        (canvas.closest(".aud-pista") || {}).querySelector ?
          canvas.closest(".aud-pista").querySelector(".aud-canales") : null : null;
      if (canalesEl) {
        canalesEl.textContent = carriles > 1 ? "I/D" : "";
        canalesEl.hidden = carriles <= 1;
      }



      /* ---- Envolvente: la CURVA manda, no las marcas --------------------
       *
       * Un fundido se reconoce por la ONDA, que encoge y vuelve a crecer: es
       * lo que se ve en Audacity y lo único que necesita quien edita. Antes
       * aquí se pintaban, encima de la pista, círculos amarillos en cada
       * punto de la envolvente y dos líneas naranja diagonales marcando el
       * fundido de entrada y el de salida: eran marcas que no significaban
       * nada para quien no las conocía (parecían letras «D» colgando) y
       * tapaban justo lo que se quería ver, que es la forma de la onda.
       *
       * Ahora:
       *   - la onda lleva el fundido en su propia amplitud (ganancia por
       *     columna, la misma curva que usa el motor al reproducir);
       *   - la curva de la envolvente se dibuja SOLO con la herramienta
       *     Envolvente activa, y sus puntos únicamente mientras se arrastra
       *     uno: es cuando hacen falta para editar;
       *   - las líneas naranja de los fundidos desaparecen por completo.
       * En reposo la pista queda limpia. */
      var envPts = (clip.envolvente || []).slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
      if (envPts.length && state.tool === "envelope") {
        ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 1; ctx.beginPath();
        envPts.forEach(function (e, idx) {
          var ex = x0 + e.t * ps;
          var ey = altoCarril / 2 - (e.g * pistaVol * (altoCarril * 0.44));
          if (idx === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
        });
        ctx.stroke();
        /* Los puntos aparecen SOLO mientras se arrastra uno: sin arrastre no
           hay nada que agarrar, así que no hay nada que dibujar. */
        if (state.drag && state.drag.type === "envelope") {
          ctx.fillStyle = "#fbbf24";
          envPts.forEach(function (e) {
            var ex = x0 + e.t * ps;
            var ey = altoCarril / 2 - (e.g * pistaVol * (altoCarril * 0.44));
            ctx.beginPath(); ctx.arc(ex, ey, 4, 0, Math.PI * 2); ctx.fill();
          });
        }
      }

      /* Curva de automatización de volumen de la PISTA: la curva se ve (es
       * automatización de verdad, no una marca decorativa), los puntos no:
       * mismo criterio que con la envolvente. */
      var autoPts = (pista.automatizacion || []).slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
      if (autoPts.length) {
        ctx.strokeStyle = "rgba(220, 60, 60, 0.85)"; ctx.lineWidth = 1.5; ctx.beginPath();
        autoPts.forEach(function (a, idx) {
          var ax = a.t * ps;
          var ay = altoCarril / 2 - ((typeof a.g === "number" ? a.g : 1) * pistaVol * (altoCarril * 0.44));
          if (idx === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
        });
        ctx.stroke();
      }

      ctx.restore();

    });



    // selection overlay: SOLO en las pistas marcadas (selección por pistas)

    var sel = state.sel || state.comp.seleccion;

    if (sel && pistaMarcada(pista.id)) {

      var ns = M.normalizarSeleccion(sel);

      if (ns) {

        var xs = ns.desde * ps, xe = ns.hasta * ps;

        /* La selección se ve con un velo muy tenue y un filete de 1 px. ANTES
           se pintaban además dos barritas de 4 px de ancho y ALTO COMPLETO en
           los extremos: sobre la onda parecían letras («I», «D») colgando, y
           eran justo lo que el usuario rechazaba —marcas que no significan
           nada y tapan la forma de onda que se está editando—. El velo ya
           marca el principio y el final; las barritas no aportan nada. */
        ctx.fillStyle = "rgba(124,92,255,0.10)"; ctx.fillRect(xs, 0, xe - xs, th);

        ctx.strokeStyle = "rgba(124,92,255,0.55)"; ctx.lineWidth = 1;

        ctx.strokeRect(xs + 0.5, 0.5, xe - xs - 1, th - 1);

      }

    }

    /* El playhead ya no se pinta en el canvas: se usa el elemento DOM
     * `.aud-cursor` (igual que Multipista), que se mueve sin redibujar
     * las ondas durante la reproducción. */

  }



  function textoGanancia(v) {

    if (typeof v !== "number" || v <= 0) return "-inf dB";

    var db = 20 * Math.log(v) / Math.LN10;

    return (db > 0 ? "+" : "") + db.toFixed(1) + " dB";

  }



  function trackRowHtml(p) {

    var anchoTotal = contentWidth();

    var html = '<div class="aud-pista" data-pista="' + esc(p.id) + '" style="min-height:' + (p.altura || 7) + 'rem;">';

    html += '<div class="aud-panel"' + (state.mostrarPaneles === false ? ' style="display:none"' : '') + '>';

    /* Canales que se ven (I/D). Lo rellena dibujarPista, que es quien sabe
       cuántos carriles reales tiene el audio; vive en el panel para no
       repetirse en cada clip de la onda. */
    html += '<span class="aud-canales" hidden></span>';

    html += '<input class="aud-pista-nombre" type="text" value="' + esc(p.nombre) + '" onchange="window.MDS.editorMusicalUI.renombrarPista(\'' + esc(p.id) + '\', this.value)" data-act="name" data-p="' + esc(p.id) + '" title="' + esc(T_("em.pista.nombre", "Nombre de la pista")) + '">';

    html += '<div class="aud-botones">';

    html += '<button class="aud-btn-m' + (p.silencio ? ' aud-activo' : '') + '" data-act="mute" data-p="' + esc(p.id) + '" title="' + esc(T_("em.pista.silenciar", "Silenciar")) + '" aria-label="' + esc(T_("em.pista.silenciar", "Silenciar")) + '">M</button>';

    html += '<button class="aud-btn-s' + (p.solo ? ' aud-activo' : '') + '" data-act="solo" data-p="' + esc(p.id) + '" title="' + esc(T_("em.pista.solo", "Solo")) + '" aria-label="' + esc(T_("em.pista.solo", "Solo")) + '">S</button>';

    html += '<button class="aud-btn-x" data-act="close" data-p="' + esc(p.id) + '" title="' + esc(T_("em.pista.cerrar", "Eliminar esta pista (no borra el archivo original)")) + '" aria-label="' + esc(T_("em.pista.cerrar", "Eliminar esta pista")) + '">✕</button>';

    html += '</div>';

    html += '<div class="aud-deslizadores">';

    html += '<div class="aud-deslizador"><span>G</span><input type="range" min="0" max="2" step="0.01" value="' + (p.volumen || 1) + '" data-act="vol" data-p="' + esc(p.id) + '" title="' + esc(T_("em.pista.ganancia", "Ganancia")) + '"><span class="aud-valor">' + textoGanancia(p.volumen) + '</span></div>';

    html += '</div>';

    html += '<div class="aud-panel-fila">';

    html += '<div class="aud-altura"><span>P</span><input type="range" min="-1" max="1" step="0.01" value="' + (p.pan || 0) + '" data-act="pan" data-p="' + esc(p.id) + '" title="Pan"></div>';

    var hval = p.altura || 7;

    html += '<div class="aud-altura"><span>H</span><input type="range" min="2.5" max="60" step="0.5" value="' + hval + '" data-act="alt" data-p="' + esc(p.id) + '" title="Alto"></div>';

    html += '</div>';

    html += '</div>';

      /* La fila se dimensiona con la altura de la pista, para que quepan los dos
         canales. Antes no llevaba altura y la tomaba del contenido, de modo que el
         lienzo —que si se pintaba a la altura del modelo— se salia de la caja y el
         canal de abajo quedaba cortado. */
    html += '<div class="aud-onda" style="width:' + anchoTotal + 'px;height:' + trackH(p) + 'px" data-pista="' + esc(p.id) + '" data-herramienta="' + esc(state.tool || 'seleccion') + '">';

    html += '<div class="aud-clip" style="left:0px;width:' + anchoTotal + 'px">';

    html += '<canvas data-pista="' + esc(p.id) + '" width="100" height="100"></canvas>';

    html += '<span class="aud-nombre">' + esc(p.nombre) + '</span>';

    html += '</div>';

    html += '<div class="aud-cursor" data-cursor="' + esc(p.id) + '" style="left:0px;display:none;"></div>';

    html += '</div>';

    html += '</div>';

    return html;

  }



  function renderAll() {

    if (!state.comp) return;

    /* El interruptor del menú Ver existe en el estado desde el principio, pero
     * nadie lo aplicaba: la regla se dibujaba siempre. */
    var regla = $("em-regla");

    if (regla) regla.style.display = (state.mostrarRegla === false) ? "none" : "";

    var pistasDiv = $("em-pistas");

    if (pistasDiv) {

      var html = "";

      state.comp.pistas.forEach(function (p) { html += trackRowHtml(p); });

      if (!state.comp.pistas.length) html = '<div style="padding:16px;color:#404040;">' + T_("em.noPistas","No hay pistas. Importa audio o pulsa Archivo → Importar.") + '</div>';
      pistasDiv.innerHTML = html;

      state.comp.pistas.forEach(function (p) {

        var c = pistasDiv.querySelector('canvas[data-pista="' + p.id + '"]');

        if (c) dibujarPista(c, p);

      });

    }

    if (regla) dibujarRegla(regla);

    sincronizarRegla();

    /* Cursor de reproducción/posición: se posiciona el elemento DOM
     * `.aud-cursor` (línea roja) en la posición actual, como Multipista.
     * Durante la reproducción lo mueve `tickReproduccion` sin re-renderizar. */
    var cursores = document.querySelectorAll("#em-pistas .aud-cursor");
    var xc = (state.comp.cursor || 0) * state.pps;
    /* 'block' explícito: la regla CSS .aud-cursor fija display:none, y dejar
     * display vacío (como hace Multipista) no la supera. */
    cursores.forEach(function (cur) { cur.style.left = xc + "px"; cur.style.display = "block"; });

    /* Barra inferior (misma que Multipista): Posición, Duración y
     * Selección con formato m:ss.mmm, con independencia de lo que haya
     * en la barra. */
    var pmp = $("em-mp-posicion");

    var pmd = $("em-mp-duracion");

    var pms = $("em-mp-seleccion");

    if (pmp) pmp.textContent = fmtTiempo(state.comp.cursor || 0);

    if (pmd) pmd.textContent = fmtTiempo(totalDur());

    if (pms) {

      var ss = state.sel || state.comp.seleccion;

      var nss = ss ? M.normalizarSeleccion(ss) : null;

      pms.textContent = nss ? (fmtTiempo(nss.desde) + " \u2013 " + fmtTiempo(nss.hasta)) : "0:00.000 \u2013 0:00.000";

    }

    /* Frecuencia de muestreo del proyecto (del contexto real o del primer
     * audio cargado) y estado del ajuste a la cuadrícula. */
    var pmsr = $("em-mp-sr");

    if (pmsr) {

      var sr = (Motor.ctx && Motor.ctx.sampleRate) || 0;

      if (!sr) {

        Object.keys(state.audios || {}).some(function (k) {

          var a = state.audios[k];

          if (a && a.buffer && a.buffer.sampleRate) { sr = a.buffer.sampleRate; return true; }

          return false;

        });

      }

      pmsr.textContent = sr ? (Math.round(sr) + " Hz") : "\u2014";

    }

    var pmsnap = $("em-mp-snap");

    if (pmsnap) pmsnap.textContent = state.snap ? T_("em.snap.activo", "Activado") : T_("em.snap.inactivo", "Desactivado");

    /* Línea inferior de tiempo (mini-mapa + tiempo transcurrido). */
    actualizarLineaInferior();

    /* El título del panel lateral refleja el nombre de la composición
     * (salvo mientras se está escribiendo en él). */
    var ti = $("em-titulo");

    if (ti && document.activeElement !== ti) ti.value = nombreCompMostrar(state.comp.nombre);

    var tn = $("em-track-name");

    if (tn) tn.textContent = state.selectedTrack ? (state.comp.pistas.filter(function (p) { return p.id === state.selectedTrack; })[0] || {}).nombre || "—" : "—";

    updateToolButtons();

  }



  function updateToolButtons() {

    var btns = document.querySelectorAll("[data-tool]");

    btns.forEach(function (b) {

      b.classList.toggle("activo", b.getAttribute("data-tool") === state.tool);

    });

  }



  // ---------- Línea inferior de tiempo (estilo Wavacity) ----------

  /* Mini-mapa del proyecto en la zona inferior: la selección marcada, el
   * cursor de reproducción y el tiempo transcurrido. Lee SIEMPRE
   * state.comp.cursor (el estado real del reproductor): no hay un segundo
   * reloj que pueda desincronizarse, y funciona con zoom y desplazamiento
   * porque va en coordenadas de tiempo, no de píxel. */
  function dibujarLineaInferior() {

    var cont = $("em-linea-inferior");

    var canvas = $("em-tl-canvas");

    if (!cont || !canvas || !state.comp) return;

    var dpr = window.devicePixelRatio || 1;

    var w = cont.clientWidth || 400, h = 16;

    canvas.width = Math.max(1, w * dpr); canvas.height = h * dpr;

    canvas.style.width = w + "px"; canvas.style.height = h + "px";

    var ctx = canvas.getContext("2d");

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = varCSS('--panel-bg', '#e6e9f1'); ctx.fillRect(0, 0, w, h);

    var dur = totalDur();

    var ss = state.sel || state.comp.seleccion;

    var nss = ss ? M.normalizarSeleccion(ss) : null;

    if (nss) {

      ctx.fillStyle = varCSS('--acento-suave', 'rgba(91,63,224,.16)');

      ctx.fillRect(nss.desde / dur * w, 0, Math.max(1, (nss.hasta - nss.desde) / dur * w), h);

    }

    ctx.strokeStyle = varCSS('--regla-linea', '#6f7690'); ctx.lineWidth = 1;

    for (var i = 1; i < 10; i++) {

      var x = Math.round(w * i / 10) + 0.5;

      ctx.beginPath(); ctx.moveTo(x, h - 4); ctx.lineTo(x, h); ctx.stroke();

    }

    ctx.strokeStyle = varCSS('--regla-linea', '#6f7690'); ctx.beginPath(); ctx.moveTo(0, h - 0.5); ctx.lineTo(w, h - 0.5); ctx.stroke();

    var xc = Math.round((state.comp.cursor || 0) / dur * w);

    ctx.strokeStyle = varCSS('--mal', '#ff6b7d'); ctx.lineWidth = 1.5;

    ctx.beginPath(); ctx.moveTo(xc + 0.5, 0); ctx.lineTo(xc + 0.5, h); ctx.stroke();

  }

  function actualizarLineaInferior() {

    dibujarLineaInferior();

    var t = $("em-tl-tiempo");

    if (t) {

      var pos = state.comp ? (state.comp.cursor || 0) : 0;

      /* Reproduciendo una selección: muestra el tiempo DENTRO de la
       * selección y su final (posición relativa / duración de la selección). */
      if (state.selPlay) t.textContent = fmtTiempo(Math.max(0, pos - state.selPlay.desde)) + " / " + fmtTiempo(state.selPlay.hasta - state.selPlay.desde);

      else t.textContent = fmtTiempo(pos);

    }

  }



  // ---------- Transporte ----------

  /* tickReproduccion(pos, fin) -> undefined
   * Actualización ligera durante la reproducción: mueve el cursor DOM
   * `.aud-cursor` y el texto de Posición sin re-renderizar las pistas
   * (renderAll() reconstruye el DOM, no puede llamarse a 30 ms).
   * Replica el comportamiento de Multipista (moverCursor). */
  function tickReproduccion(pos, fin) {

    if (fin) {

      state.playing = false;

      state.comp.cursor = 0;

      state.selPlay = null;

      _vuDetener();

      renderAll();

      return;

    }

    state.comp.cursor = pos;

    var x = pos * state.pps;

    var cursores = document.querySelectorAll("#em-pistas .aud-cursor");

    cursores.forEach(function (cur) { cur.style.left = x + "px"; cur.style.display = "block"; });

    var pmp = $("em-mp-posicion");

    if (pmp) pmp.textContent = fmtTiempo(pos);

    /* Línea inferior: mismo estado, sin reloj propio. */
    actualizarLineaInferior();

  }

  /* Mueve el cursor 5 s (botones ◀◀ y ▶▶), como en Multipista.
   *
   * Si había reproducción en marcha, se relanza desde el punto nuevo: si no,
   * el cursor se movería en pantalla y el audio seguiría sonando donde estaba,
   * que es una mentira incómoda. */
  function saltarCursor(delta) {

    if (!state.comp) return;

    var nueva = Math.min(totalDur(), Math.max(0, (state.comp.cursor || 0) + delta));

    state.comp.cursor = nueva;

    setStatus(delta < 0 ? T_("multiplay.rebobinado5") : T_("multiplay.avance5"));

    if (state.playing) play(nueva);

    renderAll();

  }

  function play(desde, hasta) {

    ensureCtx();

    Motor.onPosicion = function (pos, fin) { tickReproduccion(pos, fin); };

    var d = (typeof desde === "number") ? desde : (state.comp.cursor || 0);

    var h = (typeof hasta === "number") ? hasta : null;

    /* Si se reproduce una selección, la línea inferior muestra el tiempo
     * dentro de ella (y su final). */
    state.selPlay = h !== null ? { desde: d, hasta: h } : null;

    var ok = Motor.reproducir(state.comp, d, h, state.audios);

    if (ok) { state.playing = true; state.comp.cursor = d; _vuEnganchar(); }

    renderAll();

    return ok;

  }

  function stop() { if (state.playing) { Motor.detener(); state.playing = false; } _vuDetener(); state.selPlay = null; state.comp.cursor = 0; renderAll(); }

  function pausa() { if (state.playing) { var p = Motor.pausar(); state.comp.cursor = p; state.playing = false; _vuDetener(); renderAll(); } }



  // ---------- Edición ----------

  function sel() { return state.sel || state.comp.seleccion; }

  function selSync() { state.sel = state.comp.seleccion; }

  /* Las operaciones de edición actúan SOLO sobre las pistas marcadas
   * (selección por pistas, estilo Audacity). Si no hay ninguna marcada —
   * selección hecha en la recién cargada o en la regla — actúan sobre
   * todas, como hasta ahora. */
  /* Devuelve las pistas marcadas, o null (= todas). OJO: los ids guardados
   * pueden ser de pistas que ya no existen (una importación anulada, una
   * composición nueva que no limpiaba la lista): si se devuelven ids muertos,
   * `pistaEnSeleccion` da falso para TODAS las pistas y operaciones como
   * dividir, recortar o fundido no hacen nada sin avisar. Se filtran los
   * vivos; si no queda ninguno, se trata como «sin marcas» (= todas). */
  function pistasSel() {
    if (!state.selPistas || !state.selPistas.length) return null;
    var vivos = (state.comp && state.comp.pistas || []).map(function (p) { return p.id; });
    var filtrados = state.selPistas.filter(function (id) { return vivos.indexOf(id) >= 0; });
    return filtrados.length ? filtrados : null;
  }



  function clearSel() { state.sel = null; state.comp.seleccion = null; state.selPistas = []; renderAll(); }



  function copiar() {

    var s = sel(); if (!s) return;

    var ns = M.normalizarSeleccion(s); if (!ns) return;

    /* En el portapapeles solo entran las pistas marcadas: copiar en una
     * pista no debe pegar después en las demás. */
    var clon = M.clonar(state.comp);

    var ids = pistasSel();

    if (ids) clon.pistas = clon.pistas.filter(function (p) { return ids.indexOf(p.id) >= 0; });

    state.clipboard = { desde: ns.desde, hasta: ns.hasta, comp: clon };

    setStatus(T_("em.estado.copiado", {d: (ns.hasta - ns.desde).toFixed(3)}));

  }

/* Pegar con comportamiento contextual inspirado en Wavacity.
   * - Pega en pista vacía: crea nuevo clip
   * - Pega en pista con contenido: añade clips sin distorsión
   * - Preserva fundidos y envolventes del clip fuente */
  function pegar() {

    if (!state.clipboard || !state.clipboard.comp) {
      setStatus(T_("em.estado.nadaCopiado"), true);
      return;
    }

    /* Preparar portapapeles para el modelo (formato compatible) */
    var portapapelesParaModelo = {
      desde: state.clipboard.desde || 0,
      hasta: state.clipboard.hasta || 0,
      comp: state.clipboard.comp
    };

    /* El pegado modifica la composición: entra en el historial como el resto
     * de las operaciones. `pushHist()` guarda una instantánea del estado
     * ACTUAL, así que hay que llamarlo ANTES de pegar: si se llamara después,
     * «deshacer» restauraría el estado ya pegado y no desharía nada.
     * Sin esta llamación el pegado era IRREVERSIBLE —Ctrl+Z se llevaba también
     * la operación anterior al pegado— y el audio desplazado no se recuperaba. */
    pushHist();

    /* El pegado es operación del MODELO (M.pegar), no del interfaz: así se
     * prueba sin navegador y pega en cualquier pista destino, nueva o
     * vacío. Si no hay pistas marcadas, pega en todas. */
    var n = M.pegar(state.comp, portapapelesParaModelo, pistasSel());

    if (!n) {
      setStatus(T_("em.estado.nadaCopiado"), true);
      return;
    }

    renderAll(); setStatus(T_("em.estado.pegado"));

  }

  function cortar() {

    var s = sel(); if (!s) return;

    var ns = M.normalizarSeleccion(s); if (!ns) return;

    copiar();

    pushHist();

    M.borrarRango(state.comp, ns.desde, ns.hasta, pistasSel());

    /* Se corta por el borde de la selección: se deja la vista justo ahí, con
       un poco de aire a los dos lados, para que se vea el corte recién hecho
       en vez de una onda cualquiera. */
    verRango(ns.desde - 1, ns.desde + 1, 0.5);

    state.sel = null; state.comp.seleccion = null;

    renderAll();

  }

  function eliminar() {

    var s = sel(); if (!s) return;

    var ns = M.normalizarSeleccion(s); if (!ns) return;

    pushHist();

    M.borrarRango(state.comp, ns.desde, ns.hasta, pistasSel());

    /* Se corta por el borde de la selección: se deja la vista justo ahí, con
       un poco de aire a los dos lados, para que se vea el corte recién hecho
       en vez de una onda cualquiera. */
    verRango(ns.desde - 1, ns.desde + 1, 0.5);

    state.sel = null; state.comp.seleccion = null;

    renderAll();

  }

  function silenciar() {

    var s = sel(); if (!s) return;

    var ns = M.normalizarSeleccion(s); if (!ns) return;

    var redoPrevio = state.redo;

    pushHist();

    var nSil = M.silenciarRango(state.comp, ns.desde, ns.hasta, pistasSel());

    /* Si la selección no tocaba ningún clip no ha cambiado nada: se quita el
     * punto recién pusheado (y se recupera el «rehacer» que pushHist vacía)
     * para no dejar un deshacer que no deshace nada. */
    if (!nSil) { state.hist.pop(); state.redo = redoPrevio; }

    renderAll();

    enfocarSeleccion();

  }

  function dividir() {

    /* Antes salía en SILENCIO si no había selección (o si era de ancho
     * cero): el botón «parecía no hacer nada», que es justo lo que ya se
     * corrigió para el fundido. Aquí se dice con claridad qué falta. */
    var s = sel();
    if (!s) { emStatus(T_("em.estado.seleccionVacia", "No hay selección"), true); return; }

    var ns = M.normalizarSeleccion(s);
    if (!ns) { emStatus(T_("em.estado.seleccionVacia", "No hay selección"), true); return; }

    var redoPrevioDiv = state.redo;

    pushHist();

    var nDiv = M.partirEn(state.comp, ns.desde, pistasSel());

    if (ns.hasta > ns.desde) nDiv += M.partirEn(state.comp, ns.hasta, pistasSel());

    /* Si ningún clip cruzaba los bordes de la selección no ha cambiado nada:
     * se retira el paso recién creado (y el «rehacer») igual que en silenciar. */
    if (!nDiv) { state.hist.pop(); state.redo = redoPrevioDiv; }

    renderAll();

    enfocarSeleccion();

  }

  function recortar() {

    /* Igual que dividir y el fundido: sin selección se AVISA, no se sale
     * en silencio dejando al usuario con la duda de si pulsó o no. */
    var s = sel();
    if (!s) { emStatus(T_("em.estado.seleccionVacia", "No hay selección"), true); return; }

    var ns = M.normalizarSeleccion(s);
    if (!ns) { emStatus(T_("em.estado.seleccionVacia", "No hay selección"), true); return; }

    if (ns.hasta - ns.desde < 1e-9) { emStatus(T_("em.estado.seleccionVacia", "No hay selección"), true); return; }

    pushHist();

    var n = M.recortarASeleccion(state.comp, ns.desde, ns.hasta, pistasSel());

    /* La selección deja de tener sentido: el clip ahora es el trozo elegido. */
    state.sel = null; state.comp.seleccion = null; state.selPistas = [];

    renderAll();

    verRango(ns.desde, ns.hasta);

    emStatus(n ? T_("em.estado.recortado", {n: n}, "Recortado: {n} clip(s).") :
                T_("em.estado.sinRecortar", "Nada que recortar"));

  }

  function crossfade() {

    /* Crossfade real: dos clips que se solapan en una pista. El motor ya los
     * reproduce a la vez y suma sus ganancias; lo que hace falta es que uno
     * baje mientras el otro sube. Eso es fundidoS (salida) y fundidoE
     * (entrada), que el motor ya aplica en la reproducción y en el render.
     *
     * Se puede invocar de dos formas:
     *   - con una selección temporal: se aplica a los pares de clips que se
     *     solapan dentro de esa región;
     *   - sin selección: a todos los pares solapados de la pista (o pistas)
     *     elegidas.
     *
     * Si no hay solapamiento, se avisa y no se toca nada. */
    if (!state.comp) return;

    var s = sel();
    var desde = (s && s.desde != null) ? Math.min(s.desde, s.hasta) : null;
    var hasta = (s && s.hasta != null) ? Math.max(s.desde, s.hasta) : null;

    /* Un SOLO pushHist y justo antes de tocar nada (antes había dos, y el
     * segundo salía después de leer la selección sin cambiar el estado:
     * cada crossfade dejaba pasos de deshacer que no deshacían nada). */
    pushHist();

    var n = 0;
    var solo = pistasSel();
    if (desde != null && hasta != null && hasta - desde > 1e-9) {
      /* Solo los clips que tocan la región. */
      state.comp.pistas.forEach(function (p) {
        if (!M.pistaEnSeleccion(p, solo)) return;
        var clips = (p.clips || []).slice().sort(function (a, b) { return a.posicion - b.posicion; });
        for (var i = 0; i < clips.length; i++) {
          for (var j = i + 1; j < clips.length; j++) {
            var a = clips[i], b = clips[j];
            var ini = Math.max(a.posicion, b.posicion, desde);
            var fin = Math.min(M.clipFin(a), M.clipFin(b), hasta);
            if (fin - ini < 1e-9) continue;
            var d = M.crossfadeClips(a, b, fin - ini);
            if (d > 0) n++;
          }
        }
      });
    } else {
      n = M.crossfadeComp(state.comp, null, solo);
    }

    renderAll();

    enfocarSeleccion();

    if (n > 0) {
      emStatus(T_("em.estado.crossfade", {n: n}, "Crossfade aplicado a {n} par(es)."));
    } else {
      /* Nada cambió: se devuelve el punto del historial para no dejar un
       * deshacer que no deshace nada (mismo criterio que fundido()). */
      state.hist.pop();
      emStatus(T_("em.estado.sinCrossfade", "No hay clips solapados para hacer crossfade."), true);
    }

  }

  /* Fundido sobre el fragmento seleccionado.
   *
   * Antes se salía en silencio si no había selección, y con solo pulsar (sin
   * arrastrar) la selección sale de ancho cero: en los dos casos el botón
   * «parecía» no hacer nada. Ahora se dice con claridad qué falta, que es lo
   * único honesto cuando no se puede aplicar el efecto. */
  function fundido(lado) {

    var ns = M.normalizarSeleccion(sel());

    if (!ns) { emStatus(T_("em.estado.sinSeleccion"), true); return; }

    if (!state.comp || !state.comp.pistas.length) { emStatus(T_("em.estado.sinPistas"), true); return; }

    var dur = parseFloat(($("em-fade-dur") || {}).value) || 0;

    if (!(dur > 0)) { emStatus(T_("em.estado.fundidoDurCero"), true); return; }

    var largo = ns.hasta - ns.desde;

    pushHist();

    var n = M.ponerFundido(state.comp, ns.desde, ns.hasta, lado, dur, pistasSel());

    if (!n) {
      /* Nada cambió: se deshace el punto del historial que se acaba de pushar,
       * para no dejar un deshacer que no deshace nada. */
      state.hist.pop();
      emStatus(T_("em.estado.fundidoSinAudio"), true);
      return;
    }

    renderAll();

    /* El fundido se ve SOLO si se ve la onda: con la composición entera en
       pantalla un fundido de segundo y medio son seis píxeles, así que la
       vista se queda encima del trozo elegido. La selección NO se limpia a
       propósito: se pueden seguir aplicando fundidos (entrada, salida, otra
       duración) sobre el mismo trozo sin volver a marcarlo. */
    enfocarSeleccion();

    /* Se avisa con las cifras de verdad: dónde empieza y dónde acaba el
     * fundido, y si se ha recortado porque no cabía en el fragmento. */
    var real = Math.min(dur, largo);

    emStatus(T_("em.estado.fundidoHecho", {
      d: real.toFixed(2),
      ini: ns.desde.toFixed(2),
      fin: (lado === "entrada" ? ns.desde + real : ns.hasta - real).toFixed(2),
      sel: ns.hasta.toFixed(2),
      seg: real < dur - 1e-6 ? T_("em.estado.fundidoRecortado") : ""
    }));

  }



  // ---------- Interacción canvas ----------

  function timeFromEvent(ev) {

    var row = ev.target.closest ? ev.target.closest(".aud-pista") : null;

    var canvas = row ? row.querySelector("canvas[data-pista]") : ev.target;

    if (!canvas) return { t: 0, x: 0, pista: null };

    var rect = canvas.getBoundingClientRect();

    var x = ev.clientX - rect.left;

    var ps = state.pps;

    var t = x / ps;

    if (t < 0) t = 0;

    return { t: t, x: x, canvas: canvas, pistaId: (row ? row.getAttribute("data-pista") : null) };

  }



  function findClipAt(pista, t) {

    if (!pista) return null;

    for (var i = (pista.clips || []).length - 1; i >= 0; i--) {

      var c = pista.clips[i];

      if (t >= c.posicion - 1e-9 && t <= M.clipFin(c) + 1e-9) return c;

    }

    return null;

  }



  /* ¿El evento de teclado viene de un campo donde se escribe texto o un
   * elemento editable? Si es así, los ATAJOS del editor no deben dispararse.
   *
   * Antes el guardia no existía: mientras se editaba el título de la
   * composición (o el nombre de un marcador, o el BPM), Backspace/Borrar
   * llamaba a `eliminar()` y BORRABA LOS CLIPS SELECCIONADOS; el espacio ni
   * siquiera se tecleaba (se usaba para reproducir). Es el mismo criterio que
   * ya aplica la app principal (js/app.js → edTecla / esEscritura). */
  function esCampoDeEscritura(nodo) {
    if (!nodo) return false;
    var tag = (nodo.tagName || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ||
           nodo.isContentEditable === true;
  }



  /* `wireEvents()` se llama desde `init()`, y `init()` se vuelve a ejecutar en
   * CADA navegación a la sección (envolverNavegar) y en cada cambio de idioma.
   * Los oyentes sobre `document`, `pistasDiv` y `regla` se registraban sin
   * ninguna marca, así que la segunda visita los duplicaba: Espacio hacía
   * play y acto seguido pausa, M/S conmutaba dos veces (sin efecto neto),
   * Ctrl+Z deshacía N pasos de golpe y «Añadir pista» creaba N pistas.
   *
   * `buildLayout()` y `suscribirIdioma()` ya se protegían con sus propias
   * marcas; esta función es la que faltaba. Es seguro ejecutarla una sola vez
   * porque those contenedores son estables (`renderAll` sustituye su
   * `innerHTML`, no los elementos) y los botones llevan su propia marca
   * `_wired`. */
  var _eventosCableados = false;

  function wireEvents() {

    if (_eventosCableados) return;
    _eventosCableados = true;

    var rbt = $("em-rec");

    if (rbt && !rbt._wired){ rbt._wired=true; rbt.addEventListener("click", _grabarToggle); }



    var mbt = $("em-mic");

    if (mbt && !mbt._wired){ mbt._wired=true; mbt.addEventListener("click", _micToggle); }

    /* BPM y compás: el usuario los puede corregir a mano. Se marca como
     * confirmado para que una detección posterior no los sobrescriba. */
    var bpmInp = $("em-bpm");
    if (bpmInp && !bpmInp._wired) {
      bpmInp._wired = true;
      bpmInp.addEventListener("change", function () {
        if (!state.comp) return;
        var v = parseFloat(bpmInp.value);
        if (isNaN(v) || v < 20 || v > 300) { bpmInp.value = state.comp.bpm || 120; return; }
        pushHist();
        state.comp.bpm = v;
        state.comp.bpmConfirmado = true;
        sincronizarBpmUI();
        renderAll();
        emStatus(T_("em.estado.bpmCambiado", "BPM: " + v));
      });
    }
    var compasSel = $("em-compas");
    if (compasSel && !compasSel._wired) {
      compasSel._wired = true;
      compasSel.addEventListener("change", function () {
        if (!state.comp) return;
        var partes = String(compasSel.value || "4/4").split("/");
        var num = parseInt(partes[0], 10) || 4;
        var den = parseInt(partes[1], 10) || 4;
        pushHist();
        state.comp.compas = { numerador: num, denominador: den };
        sincronizarBpmUI();
        renderAll();
      });
    }
    var btnConfirmar = $("em-bpm-confirmar");
    if (btnConfirmar && !btnConfirmar._wired) {
      btnConfirmar._wired = true;
      btnConfirmar.addEventListener("click", function () {
        if (!state.comp) return;
        state.comp.bpmConfirmado = true;
        emStatus(T_("em.estado.bpmConfirmado", "BPM confirmado: " + (state.comp.bpm || 120)));
      });
    }



    // Menú desplegable

    var mb = $("em-menubar");

    if (mb && !mb._wired) {

      mb._wired = true;

      function abrirMenu(b){

        var name = b.getAttribute("data-em-menu");

        var root = document.getElementById("em-raiz");

        var pan = document.getElementById("em-menupanel");

        if (!name) return;

        if (pan && root) {

          var rr = root.getBoundingClientRect();

          var br = b.getBoundingClientRect();

          pan.style.left = (br.left-rr.left) + "px";

          pan.style.top = (br.bottom-rr.top + 2) + "px";

        }

        _menuActual = name; emRenderMenu(name);

        /* El título del menú abierto queda resaltado (como en cualquier app):
           se quita de los demás y se pone en el que acaba de abrirse. */
        Array.prototype.forEach.call(mb.querySelectorAll(".aud-menu-abierto"),

          function (x) { x.classList.remove("aud-menu-abierto"); });

        b.classList.add("aud-menu-abierto");

      }

      mb.addEventListener("click", function(e){

        var b = e.target.closest ? e.target.closest("button") : null;

        if (!b) return;

        if (_menuActual === b.getAttribute("data-em-menu")) { emHideMenu(); _menuActual=null; return; }

        abrirMenu(b);

      });

      mb.addEventListener("mouseover", function(e){

        var b = e.target.closest ? e.target.closest("button") : null;

        if (!b || !_menuActual) return;

        if (b.getAttribute("data-em-menu") !== _menuActual) abrirMenu(b);

      });

      document.addEventListener("click", function(e){

        var mb=$("em-menubar"), pan=$("em-menupanel");

        if (!mb||!pan) return;

        if (mb.contains(e.target) || pan.contains(e.target)) return;

        emHideMenu(); _menuActual=null;

      });

    }

    var pan = $("em-menupanel");

    if (pan && !pan._wired) {

      pan._wired = true;

      pan.addEventListener("click", function(e){

        var it = e.target.closest ? e.target.closest(".em-aud-menuitem") : null;

        if (!it) return;

        var name = decodeURIComponent(it.getAttribute("data-menu")||"");

        /* Ejecutar por el identificador data-run, no por el texto visible:
         * el texto puede venir traducido (i18n) y ya no coincidiría. */
        var label = decodeURIComponent(it.getAttribute("data-run")||"") || it.textContent;

        var item = emMenuItems(name).filter(function(x){return x.t===label;})[0];

        emHideMenu(); _menuActual=null;

        if (item && item.run) { try { item.run(); } catch(e){ emStatus(T_("em.estado.errorMenu", {e: e}), true); } }

      });

    }

    // mode buttons

    document.querySelectorAll("[data-tool]").forEach(function (b) {

      b.addEventListener("click", function () { state.tool = b.getAttribute("data-tool"); updateToolButtons(); renderAll(); });

    });



    // file import

    var fi = $("em-file");

    /* Igual que los escuchas de arrastre, este también necesita marca: si se
       conecta más de una vez, elegir UN archivo importa tres pistas iguales. */
    if (fi && !fi._emConectado) {

      fi._emConectado = true;

      fi.addEventListener("change", function () {
  
        Array.from(fi.files || []).reduce(function (p, f) { return p.then(function () { return importarArchivo(f); }); }, Promise.resolve()).then(function () { fi.value = ""; });
  
      });
  
      // drag & drop
  
      var root = $("em-raiz");
  
      if (root) {
  
        /* Los escuchas del editor se conectan UNA vez.
         *
         * Antes usaban `addEventListener` a pelo, sin marca. Como `wireEvents()`
         * puede llegar a ejecutarse más de una vez (al reconstruir la barra de
         * herramientas), cada pasada añadía otro `drop`: soltar UN archivo
         * acababa importándolo tres veces, con tres pistas iguales. El mismo
         * problema que ya se corrigió en `on()`, aquí en los escuchas directos. */
        if (!root._arrastreCableado) {
          root._arrastreCableado = true;
  
            root.addEventListener("dragover", function (e) { e.preventDefault(); });
  
          /* Soltar un archivo SOBRE el Editor musical lo importa aquí y solo aquí.
           *
           * Antes faltaba el `stopPropagation()`: el evento seguía subiendo hasta
           * `document`, donde el manejador global de arrastrar-y-soltar lo
           * interpretaba como «soltado en Música», llamaba a `navegar("musica")` y
           * después a `añadirArchivos()`, que exige que haya un proyecto. De ahí
           * el síntoma: la pista entraba bien en el editor, pero la aplicación se
           * iba a Música y saltaba el aviso de «crea un proyecto primero».
           *
           * Parar la propagación aquí es lo correcto: este componente ya ha
           * atendido el soltar, y el manejador global no debe volver a hacerlo. */
          root.addEventListener("drop", function (e) {
  
            e.preventDefault();
  
            e.stopPropagation();
  
            Array.from((e.dataTransfer && e.dataTransfer.files) || [])
  
              .filter(function (f) { return /audio/i.test(f.type) || /\.mp3$/i.test(f.name); })
  
              .reduce(function (p, f) { return p.then(function () { return importarArchivo(f); }); }, Promise.resolve());
  
          });
  
          /* El arrastre que pasa por encima del editor no debe encender el aviso
             global de «arrastra hasta Música»: aquí el destino es el editor. Se
             para antes de que llegue al documento, igual que el `drop`. */
            root.addEventListener("dragenter", function (e) { e.stopPropagation(); });
            root.addEventListener("dragover", function (e) { e.stopPropagation(); });
          }
  
      }
  
  
  
      // botón Importar MP3 principal
  
      var btnImp = $("em-importar-mp3");
  
      if (btnImp) btnImp.addEventListener("click", function () { var fi = $("em-file"); if (fi) fi.click(); });
  
      var btnAdd = $("em-anadir-pista");
  
      if (btnAdd) btnAdd.addEventListener("click", function () { pushHist(); state.comp.pistas.push(M.nuevaPista(genId(),
              T_("em.pistaNum", { n: state.comp.pistas.length + 1 }, "Pista {n}"))); state.selectedTrack = state.comp.pistas[state.comp.pistas.length - 1].id; renderAll(); });
  
  
  
      // shortcuts
  
      document.addEventListener("keydown", function (e) {
  
        var sec = $("sec-editor-musical");

        if (!sec || !sec.classList.contains("activo")) return;

        /* Si el foco está en un campo (título, BPM, marcador…), los atajos
         * quedan apagados: Backspace borraba clips mientras se escribía. */
        if (esCampoDeEscritura(e.target)) return;

        if (e.key === " ") { e.preventDefault(); if (state.playing) pausa(); else play(); }
  
        else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); eliminar(); }
  
        else if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
  
        else if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y")) { e.preventDefault(); redo(); }
  
        else if ((e.ctrlKey || e.metaKey) && e.key === "c") { e.preventDefault(); copiar(); }
  
        else if ((e.ctrlKey || e.metaKey) && e.key === "v") { e.preventDefault(); pegar(); }
  
        else if ((e.ctrlKey || e.metaKey) && e.key === "x") { e.preventDefault(); cortar(); }
  
        else if ((e.ctrlKey || e.metaKey) && (e.key === "a" || e.key === "A")) { e.preventDefault(); if (state.comp){ var d=totalDur(); state.sel={desde:0,hasta:d}; state.comp.seleccion=state.sel; state.comp.cursor=0; marcarTodasPistas(); renderAll(); } }
  
        else if ((e.ctrlKey || e.metaKey) && (e.key === "i" || e.key === "I")) { e.preventDefault(); silenciar(); }
  
        else if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+")) { e.preventDefault(); state.pps=Math.min(500,state.pps*1.25); renderAll(); }
  
        else if ((e.ctrlKey || e.metaKey) && (e.key === "-" || e.key === "_")) { e.preventDefault(); state.pps=Math.max(4,state.pps/1.25); renderAll(); }
  
        else if (e.key === "Home") { e.preventDefault(); if (state.comp){ state.comp.cursor=0; renderAll(); } }
  
        else if (e.key === "End") { e.preventDefault(); if (state.comp){ state.comp.cursor=totalDur(); renderAll(); } }
  
        else if (e.key === "Escape") { e.preventDefault(); clearSel(); }
  
        else if (e.key === "F1") { e.preventDefault(); window.open("https://manual.audacityteam.org/","_blank"); }
  
        // tool selection letters
  
        else if (! (e.ctrlKey||e.metaKey||e.altKey) && (e.key==="i"||e.key==="I")) { state.tool="select"; updateToolButtons(); renderAll(); }
  
        else if (! (e.ctrlKey||e.metaKey||e.altKey) && (e.key==="t"||e.key==="T")) { state.tool="timeshift"; updateToolButtons(); renderAll(); }
  
        else if (! (e.ctrlKey||e.metaKey||e.altKey) && (e.key==="e"||e.key==="E")) { state.tool="envelope"; updateToolButtons(); renderAll(); }
  
      });
  
  
  
      // pistas event delegation
  
      var pistasDiv = $("em-pistas");
  
      if (pistasDiv) {
  
        pistasDiv.addEventListener("click", function (e) {
  
          // toolbars buttons inside header
  
          var b = e.target.closest ? e.target.closest("button") : null;
  
          if (b && b.getAttribute("data-act")) {
  
            var act = b.getAttribute("data-act"), pid = b.getAttribute("data-p");
  
            var p = state.comp.pistas.filter(function (x) { return x.id === pid; })[0];
  
            if (act === "close") { cerrarPista(pid); return; }
  
            if (act === "mute" && p) { pushHist(); p.silencio = !p.silencio; renderAll(); return; }
  
            if (act === "solo" && p) { pushHist(); p.solo = !p.solo; renderAll(); return; }
  
            return;
  
          }
  
        });
    }

      pistasDiv.addEventListener("input", function (e) {

        var el = e.target;

        var act = el.getAttribute && el.getAttribute("data-act");

        var pid = el.getAttribute && el.getAttribute("data-p");

        if (!act || !pid) return;

        var p = state.comp.pistas.filter(function (x) { return x.id === pid; })[0];

        if (!p) return;

        if (act === "vol") { p.volumen = parseFloat(el.value) || 0; Motor.setVolumenPista(pid, p.volumen); }

        if (act === "pan") { p.pan = parseFloat(el.value) || 0; Motor.setPaneoPista(pid, p.pan); }

        if (act === "alt") { p.altura = parseFloat(el.value) || 7; }

        renderAll();

      });

      pistasDiv.addEventListener("mousedown", onPistaMouseDown);

      pistasDiv.addEventListener("mousemove", onPistaMouseMove);

      pistasDiv.addEventListener("mouseup", onPistaMouseUp);

      pistasDiv.addEventListener("contextmenu", function (e) {
        e.preventDefault();
        var pistaEl = e.target.closest ? e.target.closest("[data-p]") : null;
        var pid = pistaEl ? pistaEl.getAttribute("data-p") : state.selectedTrack;
        if (pid) state.selectedTrack = pid;
        emMostrarMenuContextual(e.clientX, e.clientY, pid);
      });

      pistasDiv.addEventListener("mouseleave", onPistaMouseUp);

    }

    var regla = $("em-regla");

    if (regla) {

      regla.addEventListener("mousedown", onRulerMouseDown);

      regla.addEventListener("mousemove", onRulerMouseMove);

      regla.addEventListener("mouseup", onRulerMouseUp);

      regla.addEventListener("wheel", onWheel);

    }

    // botones simples

    /* Conecta un botón, una sola vez.
     *
     * `wireEvents()` puede llegar a ejecutarse más de una vez: la barra de
     * herramientas se reconstruye al entrar en la sección, y volver a entrar
     * repetía el cableado. Como cada llamada crea un cierre nuevo, comparar
     * manejadores no servía de nada, así que lo que se marca es el propio botón.
     *
     * El efecto era real y no un detalle teórico: «Deshacer» acababa con DOS
     * manejadores, de modo que un solo clic deshacía dos operaciones seguidas y
     * parecía que el historial estuviese roto. Lo mismo pasaba con el resto de
     * botones de la barra. */
    function on(id, fn) {
      var e = $(id);
      if (!e || e._emCableado) return;
      e._emCableado = true;
      e.addEventListener("click", fn);
    }

    on("em-play", function () { play(); });

    /* Reproducir SOLO lo seleccionado.
     *
     * Antes, si no había selección, caía en `play()` y sonaba la canción
     * entera desde el cursor: el botón «reproducir selección» arrancaba la
     * pista completa y parecía que el intervalo se ignoraba. Con solo pulsar
     * (sin arrastrar) la selección sale de ancho cero y `normalizarSeleccion`
     * devuelve null, con lo que tampoco pasaba nada. Ahora se exige una
     * selección con largo y, si no la hay, se dice por el estado en vez de
     * sonar otra cosa. El cursor en 0 NO cuenta como selección: para eso está
     * el botón de reproducción normal. */
    on("em-play-sel", function () {
      var ns = M.normalizarSeleccion(sel());
      if (!ns) { emStatus(T_("em.estado.sinSeleccion"), true); return; }
      play(ns.desde, ns.hasta);
    });

    on("em-pausa", pausa);

    on("em-stop", stop);

    /* Deshacer y rehacer. Los botones existían en el HTML desde hacía tiempo
       pero NO tenían manejador: se veían, se podían pulsar y no pasaba nada.
       Solo funcionaba el atajo de teclado (Ctrl+Z / Ctrl+Mayús+Z), así que
       quien no lo supiera creería que no había historial. */
    on("em-deshacer", function () {
      if (!state.hist || !state.hist.length) {
        emStatus(T_("em.estado.nadaQueDeshacer", "No hay nada que deshacer."));
        return;
      }
      undo();
      pintarListaMarcadores();
    });
    on("em-rehacer", function () {
      if (!state.redo || !state.redo.length) {
        emStatus(T_("em.estado.nadaQueRehacer", "No hay nada que rehacer."));
        return;
      }
      redo();
      pintarListaMarcadores();
    });

    on("em-inicio", function () { state.comp.cursor = 0; renderAll(); });

    on("em-fin", function () { state.comp.cursor = totalDur(); renderAll(); });

    /* Rebobinar (◀◀) y Adelantar (▶▶): 5 s, igual que en Multipista. Si estaba
     * sonando se vuelve a reproducir desde el punto nuevo; si no, el cursor
     * se movería pero el audio seguiría donde estaba. */
    on("em-rewind", function () { saltarCursor(-5); });

    on("em-forward", function () { saltarCursor(5); });

    on("em-cortar", cortar);

    on("em-copiar", copiar);

    on("em-pegar", pegar);

    on("em-eliminar", eliminar);

    on("em-silenciar", silenciar);

    on("em-dividir", dividir);

    on("em-fade-in", function () { fundido("entrada"); });

    on("em-fade-out", function () { fundido("salida"); });

    on("em-zoom-in", function () { state.pps = Math.min(500, state.pps * 1.25); renderAll(); });

    on("em-zoom-out", function () { state.pps = Math.max(4, state.pps / 1.25); renderAll(); });

    on("em-ajustar", function () {

      var cont = $("em-pistas"); var avail = cont ? cont.clientWidth - 200 : 900;

      state.pps = Math.max(4, avail / Math.max(1, totalDur())); renderAll();

    });

    on("em-guardar", guardarComp);

    on("em-cargar", function () { var id = ($("em-composiciones") || {}).value; if (id) cargarComp(id); });

    /* «Nueva composición» de la barra: hasta ahora solo se le ponía icono
     * y texto (iconoTextoBtn) pero NADIE conectaba su clic, así que el
     * botón no hacía nada — mientras «Archivo ▸ Nuevo» y el «Nueva» del
     * lateral sí funcionaban. Aquí se hace lo MISMO que el menú Archivo. */
    on("em-nueva", function () {
      nuevaComp(T_("em.composicion", "Composición"));
      renderAll();
      emStatus(T_("em.estado.nuevo"));
    });

    on("em-exportar-wav", exportarWav);
    on("em-exportar-mp3", exportarMp3);

    on("em-importar", function () { var fi = $("em-file"); if (fi) fi.click(); });

    on("em-limpiar-seleccion", clearSel);

    on("em-aplicar-seleccion", function () {

      var ini = parseFloat(($("em-sel-ini") || {}).value);

      var fin = parseFloat(($("em-sel-fin") || {}).value);

      if (isNaN(ini) || isNaN(fin)) return;

      state.sel = { desde: ini, hasta: fin };

      state.comp.seleccion = state.sel;

      renderAll();

    });



    // monitor volume

    var vm = $("em-vol-monitor");

    if (vm) vm.addEventListener("input", function () { state.monitor = parseFloat(vm.value) || 1; Motor.setVolumenMonitor(state.monitor); });



    // listar composiciones

    listarComposiciones();

  }



  // ---------- Drag / selección ----------

  /* pistasEntre(y1, y2) -> ids de las pistas cuyo panel/onda cruza el rango
   * vertical del arrastre: así arrastrar desde una pista hacia abajo marca
   * el mismo intervalo en las pistas que se atraviesan. */
  function pistasEntre(y1, y2) {

    var cont = $("em-pistas");

    if (!cont) return [];

    var minY = Math.min(y1, y2), maxY = Math.max(y1, y2);

    var ids = [];

    cont.querySelectorAll(".aud-pista").forEach(function (fila) {

      var r = fila.getBoundingClientRect();

      if (r.top < maxY && r.bottom > minY) ids.push(fila.getAttribute("data-pista"));

    });

    return ids;

  }

  function onPistaMouseDown(ev) {

    if (ev.button !== 0) return;

    /* Los controles del panel (M, S, ✕, deslizadores, nombre) NO arrancan
     * una selección: sus propios manejadores se encargan. */
    if (ev.target.closest && ev.target.closest(".aud-panel")) return;

    var info = timeFromEvent(ev);

    var pista = info.pistaId ? state.comp.pistas.filter(function (p) { return p.id === info.pistaId; })[0] : null;

    if (!pista) return;

    state.selectedTrack = pista.id;

    var clip = findClipAt(pista, info.t);



    if (state.tool === "timeshift" && clip) {

      /* Aviso (Bloque 2): arrastrar con timeshift mueve el clip COMPLETO, no
       * solo la selección (es el modelo de Audacity, que aquí se conserva). Si
       * hay una selección estrictamente DENTRO del clip que se agarra, ese es
       * justo el caso que confundía («al arrastrar desaparece el fragmento»):
       * el trozo seleccionado se va con el clip entero y la selección, que
       * está fijada en el tiempo, deja de alinearse con el audio. Aquí se
       * avisa de que hay que DIVIDIR ANTES para mover solo ese trozo. No
       * cambia el arrastre, solo deja claro qué va a pasar. */
      var _selTs = M.normalizarSeleccion(sel());
      if (_selTs && _selTs.desde > clip.posicion + 1e-9 &&
          _selTs.hasta < M.clipFin(clip) - 1e-9) {
        emStatus(T_("em.estado.arrastreSeleccionDentro",
          "Arrastrar mueve el clip completo. Para mover solo la selección, divide antes (Editar → Dividir por la selección)."));
      }

      /* El snapshot se toma ANTES de que el mousemove mueva el clip: es lo
       * que se guardará en el historial al SOLTAR (ver pushHistDesde). */
      state.drag = { type: "timeshift", pistaId: pista.id, clipId: clip.id, startX: ev.clientX, origPos: clip.posicion, snap: M.clonar(state.comp) };

      ev.preventDefault();

      return;

    }

    if (state.tool === "envelope" && !clip) {

      /* Curva de automatización de la PISTA (P4): se edita sobre el fondo
       * de la pista, donde no hay clip. Misma mecánica que la envolvente
       * de los clips, pero sobre pista.automatizacion. */
      var autoArr = pista.automatizacion = pista.automatizacion || [];
      var localT = Math.max(0, info.t);
      var pt = autoArr.filter(function (e) { return Math.abs(e.t - localT) < 0.15 / Math.max(1, state.pps / 50); })[0];
      var snapAuto = M.clonar(state.comp);
      var puntoNuevo = !pt;
      if (!pt) { pt = { t: localT, g: 1 }; autoArr.push(pt); }
      state.drag = { type: "auto", pistaId: pista.id, point: pt, ps: state.pps, pista: pista, th: trackH(pista), snap: snapAuto, puntoNuevo: puntoNuevo, origT: pt.t, origG: pt.g };
      ev.preventDefault();
      return;

    }

    if (state.tool === "envelope" && clip) {

      // create or pick point

      var localT = Math.max(0, Math.min(clip.duracion, info.t - clip.posicion));

      var pt = (clip.envolvente || []).filter(function (e) { return Math.abs(e.t - localT) < 0.15; })[0];

      /* La instantánea se toma ANTES de crear el punto: un clic con la
       * herramienta envolvente ya cambia la composición (añade el punto) y
       * «deshacer» tiene que poder quitarlo. */
      var snapEnv = M.clonar(state.comp);

      var puntoNuevo = !pt;

      if (!pt) { pt = { t: localT, g: 1 }; clip.envolvente = clip.envolvente || []; clip.envolvente.push(pt); }

      state.drag = { type: "envelope", pistaId: pista.id, clipId: clip.id, point: pt, ps: state.pps, clip: clip, th: trackH(pista), snap: snapEnv, puntoNuevo: puntoNuevo, origT: pt.t, origG: pt.g };

      ev.preventDefault();

      return;

    }

    if (state.tool === "draw" && clip) {

      // pencil: adjust sample via envolvente super-detailed not possible; use draw gain override by inserting points very close

      state.drag = { type: "draw", pistaId: pista.id, clipId: clip.id, clip: clip };

      ev.preventDefault();

      return;

    }

    if (state.tool === "zoom") {

      // keep simple: drag selects zoom region

      state.drag = { type: "zoomsel", startX: ev.clientX, startY: 0, fromTime: info.t };

      ev.preventDefault();

      return;

    }

    // select tool (default): shift extends selection, else new selection / move cursor

    if (ev.shiftKey && (state.sel || state.comp.seleccion)) {

      var cur = state.sel || state.comp.seleccion;

      state.sel = { desde: Math.min(cur.desde, info.t), hasta: Math.max(cur.hasta, info.t) };

      /* Shift añade la pista a las marcadas: el mismo intervalo pasa a
       * valer también para esta pista. */
      if (!pistaMarcada(pista.id)) state.selPistas.push(pista.id);

      // keep anchor

      if (!state.drag || state.drag.type !== "sel") state.selAnchor = (state.sel.desde === info.t ? state.sel.hasta : state.sel.desde);

      // Actually standard: Shift extends from anchor; keep initial

    } else {

      // check if clicking selection endpoint

      var s = state.sel || state.comp.seleccion;

      if (s) {

        var ns = M.normalizarSeleccion(s);

        if (ns && Math.abs(info.t - ns.desde) < (8 / state.pps) && state.tool === "select") {

          state.drag = { type: "selend", which: "desde", pistaId: pista.id };

          ev.preventDefault(); renderAll(); return;

        }

        if (ns && Math.abs(info.t - ns.hasta) < (8 / state.pps)) {

          state.drag = { type: "selend", which: "hasta", pistaId: pista.id };

          ev.preventDefault(); renderAll(); return;

        }

      }

      // new cursor / selection start (ajustado a la rejilla si el ajuste está activo)

      var tIni = cuantizar(info.t);

      state.comp.cursor = tIni;

      state.sel = { desde: tIni, hasta: tIni };

      state.selAnchor = tIni;

      /* Arrastrar DENTRO de una pista selecciona solo esa pista; si el
       * arrastre cruza hacia otras pistas, `pistasEntre` las añade en el
       * movimiento (estilo Audacity/Wavacity). */
      state.selPistas = [pista.id];

      state.drag = { type: "sel", anchor: tIni, startY: ev.clientY };

    }

    state.comp.seleccion = state.sel;

    ev.preventDefault();

    renderAll();

  }



  function onPistaMouseMove(ev) {

    if (!state.drag) return;

    var info = timeFromEvent(ev);

    if (state.drag.type === "timeshift") {

      var clip = state.comp.pistas.filter(function (p) { return p.id === state.drag.pistaId; })[0];

      clip = clip ? (clip.clips || []).filter(function (c) { return c.id === state.drag.clipId; })[0] : null;

      if (clip) {

        var dx = (ev.clientX - state.drag.startX) / state.pps;

        clip.posicion = Math.max(0, state.drag.origPos + dx);

        renderAll();

      }

      return;

    }

    if (state.drag.type === "envelope") {

      var d = state.drag;

      var localT = Math.max(0, Math.min(d.clip.duracion, info.t - d.clip.posicion));

      var localG = 1 - ((ev.clientY - (ev.target.getBoundingClientRect().top + trackH(state.comp.pistas.filter(function (p) { return p.id === d.pistaId; })[0]) / 2)) / (trackH(state.comp.pistas.filter(function (p) { return p.id === d.pistaId; })[0]) * 0.44));

      if (!isFinite(localG)) localG = 0.5;

      if (localG < 0) localG = 0; if (localG > 1.5) localG = 1.5;

      d.point.t = localT; d.point.g = localG;

      renderAll();

      return;

    }

    if (state.drag.type === "auto") {

      var d = state.drag;

      var info2 = timeFromEvent(ev);

      var localT2 = Math.max(0, info2.t);

      var pista2 = state.comp.pistas.filter(function (p) { return p.id === d.pistaId; })[0];

      var th2 = trackH(pista2);

      var centro2 = th2 / 2;

      var localG2 = 1 - ((ev.clientY - (ev.target.getBoundingClientRect().top + centro2)) / (th2 * 0.44));

      if (!isFinite(localG2)) localG2 = 0.5;

      if (localG2 < 0) localG2 = 0; if (localG2 > 1.5) localG2 = 1.5;

      d.point.t = localT2; d.point.g = localG2;

      renderAll();

      return;

    }

    if (state.drag.type === "selend") {

      var s = state.sel || state.comp.seleccion;

      if (s) {

        if (state.drag.which === "desde") s.desde = info.t; else s.hasta = info.t;

        state.comp.seleccion = s;

        state.sel = s;

        renderAll();

      }

      return;

    }

    if (state.drag.type === "sel") {

      var t = cuantizar(info.t);

      var a = state.drag.anchor;

      var newSel = { desde: Math.min(a, t), hasta: Math.max(a, t) };

      if (Math.abs(t - a) < 1e-9) newSel.hasta = a; // cursor

      /* El arrastre puede atravesar otras pistas: esas pasan a estar
       * marcadas con el mismo intervalo. */
      if (typeof state.drag.startY === "number") state.selPistas = pistasEntre(state.drag.startY, ev.clientY);

      if (!state.selPistas.length) state.selPistas = [];

      state.sel = newSel;

      state.comp.seleccion = newSel;

      state.comp.cursor = t;

      renderAll();

      return;

    }

    if (state.drag.type === "zoomsel") {

      // keep start; final on up

      return;

    }

  }



  function onPistaMouseUp(ev) {

    if (!state.drag) return;

    if (state.drag.type === "zoomsel") {

      var info = timeFromEvent(ev);

      var from = state.drag.fromTime; var to = info.t;

      var a = Math.min(from, to), b = Math.max(from, to);

      if (b - a > 0.05) {

        // zoom to region

        var cont = $("em-pistas");

        var avail = cont ? cont.clientWidth - 200 : 900;

        state.pps = Math.max(4, avail / (b - a));

        state.comp.cursor = a;

      } else {

        state.pps = Math.min(500, state.pps * 1.25);

      }

      renderAll();

    }

    /* El historial de un arrastre se guarda con la instantánea PREVIA y
     * solo si algo cambió de verdad (ver pushHistDesde): pulsar y soltar
     * sin mover no deja un paso inútil ni vacía el «rehacer». */
    if (state.drag.type === "envelope") {

      var movidoEnv = Math.abs(state.drag.point.t - state.drag.origT) > 1e-9 ||
                      Math.abs(state.drag.point.g - state.drag.origG) > 1e-9;

      if (state.drag.puntoNuevo || movidoEnv) pushHistDesde(state.drag.snap);

    }

    if (state.drag.type === "auto") {

      var movidoAuto = Math.abs(state.drag.point.t - state.drag.origT) > 1e-9 ||
                       Math.abs(state.drag.point.g - state.drag.origG) > 1e-9;

      /* Si se pulsa sobre un punto existente sin moverlo, se borra (igual
       * que la envolvente de los clips): el clic añade y el clic sobre el
       * punto lo quita. */
      if (state.drag.puntoNuevo) {
        if (movidoAuto) pushHistDesde(state.drag.snap);
      } else if (!movidoAuto) {
        var pistaAuto = state.comp.pistas.filter(function (p) { return p.id === state.drag.pistaId; })[0];
        if (pistaAuto && pistaAuto.automatizacion) {
          pistaAuto.automatizacion = pistaAuto.automatizacion.filter(function (a) { return a !== state.drag.point; });
          pushHistDesde(state.drag.snap);
        }
      } else {
        pushHistDesde(state.drag.snap);
      }

    }

    if (state.drag.type === "timeshift") {

      var pistaTs = (state.comp.pistas || []).filter(function (x) { return x.id === state.drag.pistaId; })[0];

      var clipTs = pistaTs ? (pistaTs.clips || []).filter(function (c) { return c.id === state.drag.clipId; })[0] : null;

      if (clipTs && Math.abs(clipTs.posicion - state.drag.origPos) > 1e-9) pushHistDesde(state.drag.snap);

    }

    state.drag = null;

    renderAll();

  }



  function onRulerMouseDown(ev) {

    var rect = ($("em-regla")).getBoundingClientRect();

    /* El rect ya refleja el transform de desplazamiento: la posición es
     * correcta con scroll horizontal (regla sincronizada). */
    var t = ((ev.clientX - rect.left) - (state.panelWidth || 152)) / state.pps;

    if (t < 0) t = 0;

    t = cuantizar(t);

    /* Arrastrar en la regla selecciona el intervalo en TODAS las pistas,
     * como en Audacity. */
    marcarTodasPistas();

    if (ev.shiftKey && (state.sel || state.comp.seleccion)) {

      var cur = state.sel || state.comp.seleccion;

      var a = Math.min(cur.desde, t), b = Math.max(cur.hasta, t);

      state.sel = { desde: a, hasta: b };

    } else {

      state.comp.cursor = t;

      state.sel = { desde: t, hasta: t };

      state.selAnchor = t;

    }

    state.comp.seleccion = state.sel;

    state.drag = { type: "sel", anchor: state.selAnchor || t, fromRuler: true };

    renderAll();

  }

  function onRulerMouseMove(ev) {

    if (!state.drag) return;

    var rect = ($("em-regla")).getBoundingClientRect();

    var t = ((ev.clientX - rect.left) - (state.panelWidth || 152)) / state.pps;

    if (t < 0) t = 0;

    t = cuantizar(t);

    if (state.drag.type === "sel") {

      var a = state.drag.anchor;

      var newSel = { desde: Math.min(a, t), hasta: Math.max(a, t) };

      if (Math.abs(t - a) < 1e-9) newSel.hasta = a;

      state.sel = newSel; state.comp.seleccion = newSel; state.comp.cursor = t;

      renderAll();

    }

  }

  function onRulerMouseUp(ev) { state.drag = null; renderAll(); }



  function onWheel(ev) {

    if (ev.ctrlKey) {

      ev.preventDefault();

      if (ev.deltaY < 0) state.pps = Math.min(500, state.pps * 1.1);

      else state.pps = Math.max(4, state.pps / 1.1);

      renderAll();

    }

  }



  /* guardarComp() -> Promise — el Guardar común (barra, menú Archivo y
   * panel lateral): antes sincroniza el título del panel si se escribió. */
  function guardarComp() {

    var ti = $("em-titulo");

    if (ti && ti.value.trim() && state.comp) state.comp.nombre = ti.value.trim();

    if (!state.comp) return Promise.resolve();

    return Pers.guardar(state.comp, state.audios).then(function (r) {

      setStatus(r.errores && r.errores.length ? T_("em.estado.guardadoAvisos") : T_("em.estado.guardado"));

      listarComposiciones();

    }).catch(function (e) { setStatus(T_("em.estado.errorGuardar", {e: (e && e.message || e)}), true); });

  }

  /* cargarComp(id) -> Promise — cargar una composición guardada. La usan
   * «Cargar composición» (barra), el menú y los botones Abrir del panel. */
  function cargarComp(id) {

    if (!id) return Promise.resolve();

    return Pers.cargar(id).then(function (res) {

      state.comp = res.comp;

      state.audios = res.audios || {};

      /* La persistencia guarda PCM y devuelve buffers SIN picos: aquí se
       * regeneran (por canal) para que las ondas se dibujen al abrir. */
      Object.keys(state.audios).forEach(function (k) {

        var a = state.audios[k];

        if (a && a.buffer && !a.peaks) { try { a.peaks = audioPeaks(a.buffer); } catch (e) {} }

      });

      state.hist = [];

      state.redo = [];

      state.sel = state.comp.seleccion;

      state.selPistas = [];

      state.selectedTrack = state.comp.pistas.length ? state.comp.pistas[0].id : null;

      renderAll();

      setStatus(T_("em.estado.cargada", {n: nombreCompMostrar(state.comp.nombre)}));

      if (res.fallos && res.fallos.length) {
        /* Los fallos llegan como identificadores internos («aud_3…»), que a
           nadie le dicen nada: al usuario le habla el NOMBRE del audio. Si
           una sesión de otra época no trae nombre, se queda el id. */
        var nombresFaltan = res.fallos.map(function (aid) {
          var meta = (state.comp && state.comp.audios) ? state.comp.audios[aid] : null;
          return (meta && meta.nombre) || aid;
        });
        setStatus(T_("em.estado.faltanAudios", {n: nombresFaltan.join(", ")}), true);
      }

    }).catch(function (e) { setStatus(T_("em.estado.errorCargar", {e: (e && e.message || e)}), true); });

  }

  /* exportarWav() — WAV descargable. Lo comparten menú Archivo, la barra
   * «Exportar WAV» y el botón del panel lateral. */
  /* Candado de exportación: evita que dos pulsaciones seguidas monten la mezcla
     dos veces y descarguen dos archivos encima. */
  var _exportando = false;

  /* ==================================================================
     MIDI —Importar, exportar y escuchar lo importado
     ==================================================================

     Lo primero, y para que no haya malentendidos: UN ARCHIVO MIDI NO ES
     CANCIÓN. Un `.mid` no lleva sonido, lleva instrucciones («toca esta nota,
     en este instante, con esta intensidad»). El sonido lo pone el programa que
     lo abre, con el instrumento que elija. Por eso:

       · Importar un `.mid` NO crea ninguna pista de audio. Si se hiciera, sería
         una pista falsa que no suena a lo que dice el archivo.
       · Exportar MIDI aquí NO es «convertir la música a MIDI». El editor
         musical trabaja con audio; no sabe qué nota suena en cada instante, y
         adivinarlo a partir de la forma de onda inventaría una melodía que
         puede no ser la del archivo.
       · Lo que SÍ se conserva al exportar es lo que realmente existe: lo que se
         importó de un `.mid` y está en `state.midi`. Si no hay nada importado,
         el botón lo dice en vez de soltar un archivo vacío.

     Para escuchar lo importado se usa `MDS.mid.generarAudio`, que ya existía:
     un tono senoidal muy simple. Es una prueba de que las notas están donde
     deben, no un instrumento. */

  /* Un MIDI legible → mensaje, o error claro. */
  function errorDeMid(e) {
    var m = (e && e.message) || String(e);
    if (/MThd|not a MIDI|no es un archivo/i.test(m)) {
      return emStatus(T_("em.midi.noEsMid",
        "Ese archivo no es un MIDI válido."), true);
    }
    return emStatus(T_("em.midi.error", {e: m}, "No se ha podido leer el MIDI: {e}"), true);
  }

  /* Lee el archivo elegido con el selector y guarda lo que tiene dentro. */
  function importarMid(archivo) {
    if (!archivo) return Promise.resolve(null);
    var M = window.MDS.mid;
    if (!M || typeof M.leerMid !== "function") {
      emStatus(T_("em.midi.noDisponible",
        "El módulo MIDI no está disponible."), true);
      return Promise.resolve(null);
    }
    emStatus(T_("em.midi.leyendo", {n: archivo.name}, "Leyendo {n}…"));
    return archivo.arrayBuffer().then(function (ab) {
      var sec;
      try {
        sec = M.leerMid(ab);
      } catch (e) {
        errorDeMid(e);
        return null;
      }
      if (!sec || !sec.pistas || !sec.pistas.length) {
        /* Un `.mid` sin pistas es un archivo MIDI válido pero vacío: se dice,
         * porque el usuario espera un archivo con música y esto no lo es. */
        state.midi = sec;
        pintarMidi();
        emStatus(T_("em.midi.sinPistas", "El MIDI no contiene ninguna pista."), true);
        return null;
      }
      state.midi = sec;
      state.midi.nombreArchivo = archivo.name;
      pintarMidi();
      emStatus(T_("em.midi.importado", {
        pistas: sec.pistas.length,
        notas: contarNotas(sec),
        tempo: Math.round(sec.tempo),
        dur: duracionMidi(sec)
      }, "MIDI importado: {pistas} pista(s), {notas} nota(s), {tempo} BPM, {dur}."));
      return sec;
    }).catch(function (e) { errorDeMid(e); return null; });
  }

  function contarNotas(sec) {
    var n = 0;
    (sec.pistas || []).forEach(function (p) { n += (p.notas || []).length; });
    return n;
  }

  function duracionMidi(sec) {
    var fin = 0;
    (sec.pistas || []).forEach(function (p) {
      (p.notas || []).forEach(function (nt) {
        if (nt.t + nt.dur > fin) fin = nt.t + nt.dur;
      });
    });
    return (T_("em.midi.segundos", {s: fin.toFixed(1)}, "{s} s"));
  }

  /* Pinta lo que se ha importado. No es un editor de partitura: es el resumen
     fiel de lo que dice el archivo, para que se vea qué hay. */
  function pintarMidi() {
    var caja = $("em-midi-info");
    if (!caja) return;
    var sec = state.midi;
    if (!sec) {
      caja.innerHTML = "<p class='ayuda'>" +
        esc(T_("em.midi.sinDatos",
          "No has importado ningún MIDI. Importar un MIDI no crea una pista de audio: guarda las notas del archivo, que aquí solo se pueden escuchar.")) +
        "</p>";
      return;
    }
    var filas = (sec.pistas || []).map(function (p, i) {
      var nombre = p.nombre || (T_("em.midi.pistaN", {n: i + 1}, "Pista {n}"));
      var dur = 0;
      (p.notas || []).forEach(function (nt) { if (nt.t + nt.dur > dur) dur = nt.t + nt.dur; });
      return "<li><b>" + esc(nombre) + "</b> — " +
        (p.notas || []).length + " " +
        esc(T_("em.midi.notas", "nota(s)")) + " · " + dur.toFixed(1) + " s" +
        " · canal " + (p.canal + 1) + "</li>";
    }).join("");
    /* El tempo se escribe como «100 BPM», sin preposición delante. Con una
     * preposición («a 100 BPM») hacía falta una palabra que no existe igual en
     * los cuatro idiomas —en euskera no hay una equivalente a la «a» del
     * castellano— y se quedaba un punto suelto con el número al lado. Un
     * número con su unidad se lee igual en los cuatro. */
    caja.innerHTML =
      "<p><b>" + esc(sec.nombreArchivo || T_("em.midi.titulo", "MIDI cargado")) + "</b> · " +
      Math.round(sec.tempo) + " BPM</p>" +
      "<ul class='em-midi-lista'>" + filas + "</ul>" +
      "<p class='ayuda'>" + esc(T_("em.midi.noEsAudio",
        "Estas notas NO son una pista de audio: no suenan hasta que se pulse «Escuchar».")) + "</p>";
  }

  /* Escribe lo importado y lo descarga. Sin datos no hay archivo.
   *
   * El rebote es por TIEMPO y no el candado que llevan WAV y MP3, porque
   * escribir un MIDI es una operación SÍNCRONA: se arma el búfer, se crea el
   * blob y se dispara el enlace, todo seguido sin esperar nada. Con un candado
   * como el de los otros dos, tres pulsaciones seguidas descargarían tres
   * archivos idénticos sin aviso, porque cada una termina antes de que
   * empiece la siguiente. Con una marca de tiempo, la segunda pulsación dentro
   * del segundo siguiente se ignora y se avisa. */
  var _midUltima = 0;

  function exportarMid() {
    var ahora = Date.now();
    if (ahora - _midUltima < 1200) {
      emStatus(T_("em.midi.enCurso",
        "MIDI ya exportado hace un momento."));
      return false;
    }
    _midUltima = ahora;
    var M = window.MDS.mid;
    if (!M || typeof M.escribirMid !== "function") {
      emStatus(T_("em.midi.noDisponible",
        "El módulo MIDI no está disponible."), true);
      return false;
    }
    var sec = state.midi;
    if (!sec || !contarNotas(sec)) {
      _midUltima = 0;
      /* Esto NO es «convertir la música a MIDI»: no se puede, porque el editor
       * trabaja con audio y no sabe qué nota hay en cada instante. Se explica
       * en vez de fingir una conversión. */
      emStatus(T_("em.midi.nadaQueExportar",
        "No hay MIDI importado que exportar. Exportar aquí solo devuelve lo que "
        + "has importado de un archivo .mid; el editor no puede convertir el "
        + "audio en notas."), true);
      return false;
    }
    var base = (sec.nombreArchivo || "secuencia").replace(/\.midi?$/i, "");
    var ok;
    try {
      ok = M.descargarMid(sec, base);
    } catch (e) {
      emStatus(T_("em.midi.errorDescarga",
        "No se ha podido escribir el archivo MIDI."), true);
      return false;
    }
    if (!ok) {
      emStatus(T_("em.midi.errorDescarga",
        "No se ha podido escribir el archivo MIDI."), true);
      return false;
    }
    emStatus(T_("em.midi.exportado", {
      pistas: sec.pistas.length, notas: contarNotas(sec)
    }, "MIDI exportado: {pistas} pista(s), {notas} nota(s)."));
    return true;
  }

  /* Escucha lo importado con el sintetizador simple que ya había.
   *
   * Se avisa de que es un tono de prueba y no un instrumento: es lo único que
   * `MDS.mid` sabe hacer sin un dispositivo MIDI conectado. */
  var _midTocando = [];
  function escucharMid() {
    var M = window.MDS.mid;
    var sec = state.midi;
    if (!M || typeof M.tocarNota !== "function") {
      emStatus(T_("em.midi.noDisponible",
        "El módulo MIDI no está disponible."), true);
      return;
    }
    if (_midTocando.length) { pararMid(); return; }
    if (!sec || !contarNotas(sec)) {
      emStatus(T_("em.midi.nadaQueEscuchar",
        "Primero importa un archivo MIDI."), true);
      return;
    }
    var todas = [];
    (sec.pistas || []).forEach(function (p) {
      (p.notas || []).forEach(function (nt) { todas.push(nt); });
    });
    todas.sort(function (a, b) { return a.t - b.t; });
    var retardo = 60;   /* margen para que suene todo seguido, no de golpe */
    todas.forEach(function (nt) {
      _midTocando.push(setTimeout(function () {
        M.tocarNota(nt.nota, Math.max(40, nt.dur * 1000), nt.vel);
      }, nt.t * 1000 + retardo));
    });
    emStatus(T_("em.midi.escuchando", {n: todas.length},
      "Escuchando {n} nota(s) con un tono simple de prueba. No es un instrumento."));
  }

  function pararMid() {
    _midTocando.forEach(clearTimeout);
    _midTocando = [];
    if (state.midi) emStatus(T_("em.midi.parado", "Escucha detenida."));
  }

  /* ------------------------------------------------------------------
     MIDI → PISTA DE AUDIO
     ------------------------------------------------------------------
     El editor de pistas trabaja con búferes de audio: un `.mid` no entra
     ahí. Lo que se hace aquí es TOCARLO de verdad —con los mismos
     instrumentos de siempre (MDS.midiSonido), no con un pitido— dentro de
     un OfflineAudioContext, y el audio resultante se añade como una pista
     más de la composición. A partir de ahí es una pista normal: se corta, se
     funde, se ecualiza, se exporta.

     Las notas se programan con `tocar(programa, nota, vel, cuando, dur, …)`,
     que acepta el contexto como último argumento: por eso se puede renderizar
     fuera de línea. Los instrumentos usados se cargan antes (`preparar`), con
     su progreso, porque si no las notas no suenan. */
  function _midiRenderizar(notas, duracion) {
    return new Promise(function (res, rej) {
      var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OAC) { rej(new Error("OfflineAudioContext no disponible")); return; }
      var sr = 44100;
      var frames = Math.max(1, Math.ceil(duracion * sr));
      var ctx;
      try { ctx = new OAC(2, frames, sr); } catch (e) { rej(e); return; }
      var master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      /* Un compresor suave: los MIDI vienen con todas las notas al mismo
         nivel y la mezcla de varios instrumentos satura. */
      var comp = null;
      try {
        comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -8; comp.knee.value = 12;
        comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
        comp.connect(master);
      } catch (e) { comp = null; }
      var salida = comp || master;
      var programadas = 0;
      notas.forEach(function (nt) {
        try {
          var f = window.MDS.midiSonido.tocar(
            nt.programa, nt.nota, nt.vel, nt.t, nt.dur, salida, ctx);
          if (f) programadas++;
        } catch (e) { /* esta nota no suena: se sigue con las demás */ }
      });
      if (!programadas) { rej(new Error("no hay muestras para estas notas")); return; }
      ctx.startRendering().then(res, rej);
    });
  }

  function importarMidComoAudio(archivo) {
    if (!archivo) return Promise.resolve(null);
    var M = window.MDS.mid;
    var S = window.MDS && window.MDS.midiSonido;
    if (!M || typeof M.leerMid !== "function") {
      emStatus(T_("em.midi.noDisponible",
        "El módulo MIDI no está disponible."), true);
      return Promise.resolve(null);
    }
    if (!S || typeof S.preparar !== "function" || typeof S.tocar !== "function") {
      emStatus(T_("em.midi.audioNoDisponible",
        "No puedo convertir MIDI en audio en esta instalación."), true);
      return Promise.resolve(null);
    }
    emStatus(T_("em.midi.leyendo", {n: archivo.name}, "Leyendo {n}…"));
    return archivo.arrayBuffer().then(function (ab) {
      var sec;
      try { sec = M.leerMid(ab); } catch (e) { errorDeMid(e); return null; }
      var pistas = (sec && sec.pistas) || [];
      var notas = [];
      pistas.forEach(function (p) {
        (p.notas || []).forEach(function (nt) {
          notas.push({ programa: p.programa, nota: nt.nota, vel: nt.vel,
                       t: nt.t, dur: nt.dur });
        });
      });
      if (!notas.length) {
        state.midi = sec; pintarMidi();
        emStatus(T_("em.midi.sinNotas",
          "El MIDI no tiene notas que convertir."), true);
        return null;
      }
      var fin = 0;
      notas.forEach(function (nt) {
        var f = (nt.t || 0) + (nt.dur || 0);
        if (f > fin) fin = f;
      });
      var duracion = Math.max(0.5, fin + 0.5);
      /* Los instrumentos que hacen falta, una sola vez cada uno. */
      var porPrograma = {};
      notas.forEach(function (nt) {
        if (!porPrograma[nt.programa]) {
          porPrograma[nt.programa] = { programa: nt.programa, notas: [] };
        }
        porPrograma[nt.programa].notas.push(nt.nota);
      });
      var pedidos = Object.keys(porPrograma).map(function (k) {
        return porPrograma[k];
      });
      emStatus(T_("em.midi.cargandoInstrumentos",
        "Cargando los instrumentos del MIDI…"));
      return S.preparar(pedidos, function (hecho, total) {
        emStatus(T_("em.midi.progreso", {h: hecho, n: total},
          "Cargando instrumentos: {h} de {n}…"));
      }).then(function () {
        emStatus(T_("em.midi.renderizando",
          "Convirtiendo el MIDI en audio…"));
        return _midiRenderizar(notas, duracion);
      }).then(function (buffer) {
        var nombre = "MIDI: " + String(archivo.name || "midi")
          .replace(/\.[^.]+$/, "").slice(0, 40);
        return anadirBufferAEditor(buffer, nombre);
      }).then(function (pista) {
        if (!pista) return null;
        fitView();
        emStatus(T_("em.midi.comoPista",
          { n: notas.length, d: duracion.toFixed(1) },
          "MIDI convertido en pista de audio: {n} notas, {d} s."));
        return pista;
      }).catch(function (e) {
        emStatus(T_("em.midi.errorAudio",
          { e: (e && e.message) || e },
          "No pude convertir el MIDI en audio: {e}"), true);
        return null;
      });
    }).catch(function (e) {
      emStatus(T_("em.estado.errorImportar", {n: archivo.name, e: (e && e.message) || e}), true);
      return null;
    });
  }

  function exportarWav() {

    if (!state.comp) return;

    /* Una exportación cada vez: sin esto, dos pulsaciones seguidas montan
     * la mezcla dos veces y descargan dos archivos, y el segundo tapa al
     * primero sin que el usuario sepa cuál se ha quedado. */
    if (_exportando) {
      emStatus(T_("em.export.enCurso", "Ya hay una exportación en curso…"));
      return;
    }
    _exportando = true;
    emStatus(T_("em.export.enCurso", "Exportando la mezcla…"));

    Motor.renderizar(state.comp, state.audios).then(function (buf) {

      /* El candado se suelta en TODAS las salidas. Antes solo se soltaba en la
       * ruta buena: si el render devolvía null o la promesa se rechazaba,
       * `_exportando` se quedaba a true y WAV y MP3 decían «ya hay una
       * exportación en curso» hasta recargar la página. */
      if (!buf) {
        _exportando = false;
        setStatus(T_("em.estado.noSePudoExportar"), true);
        return;
      }

      var blob = window.MDS.audioAWav(buf);

      if (window.MDS && window.MDS.descargarArchivo) {
        window.MDS.descargarArchivo(blob, nombreCompMostrar(state.comp.nombre || "mezcla") + ".wav");
      } else {
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url; a.download = nombreCompMostrar(state.comp.nombre || "mezcla") + ".wav";
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      }

      _exportando = false;
      setStatus(T_("em.estado.exportadoWav", {d: buf.duration.toFixed(1)}));

    }).catch(function (e) {
      _exportando = false;
      setStatus(T_("em.estado.errorExportando", {e: (e && e.message || e)}), true);
    });

  }

  /* ------------------------------------------------------------------
     .aup3 — proyectos de Audacity
     ------------------------------------------------------------------
     Un `.aup3` es un ZIP con `project.xml` y los trozos de audio en
     ficheros `.au`. El trabajo de leer y escribirlo está en
     `js/motores/editor-aup3.js`, que no usa ninguna librería: el ZIP lo
     resuelve el propio navegador (`DecompressionStream`) y el formato es
     abierto, así que no arrastramos nada de Audacity (que es GPL) sino el
     estándar del fichero. Lo que se conserva al abrir y al guardar:
     pistas, clips en su posición, fundidos y marcadores. */

  function _bufferDeCanales(canales, rate) {
    var buf = Motor.ctx.createBuffer(canales.length, canales[0].length, rate);
    for (var ch = 0; ch < canales.length; ch++) {
      buf.getChannelData(ch).set(canales[ch]);
    }
    return buf;
  }

  function importarAup3(archivo) {
    if (!archivo) return Promise.resolve(null);
    var A = window.MDS && window.MDS.editorAup3;
    if (!A || typeof A.leerProyecto !== "function") {
      emStatus(T_("em.aup3.noDisponible",
        "No puedo leer proyectos .aup3 en esta instalación."), true);
      return Promise.resolve(null);
    }
    emStatus(T_("em.aup3.leyendo", {n: archivo.name}, "Leyendo {n}…"));
    return archivo.arrayBuffer().then(function (ab) {
      /* Dos formatos con la misma extensión: el ZIP de siempre y el SQLite
         que usa Audacity desde 3.5. Se elige por la firma del fichero. */
      var v = new Uint8Array(ab);
      var tipo = A.firmado(v);
      if (tipo === "sqlite") {
        emStatus(T_("em.aup3.leyendoNuevo",
          "Es un proyecto de Audacity nuevo (SQLite). Leyéndolo…"));
        return A.leerProyectoSqlite(v);
      }
      return A.leerProyecto(v);
    }).then(function (proy) {
      if (!proy || !proy.pistas.length) throw new Error("sin pistas");
      if (!state.comp) nuevaComp();
      ensureCtx();
      pushHist();
      var nombreCorto = String(archivo.name || "proyecto").replace(/\.[^.]+$/, "");
      var puestas = 0, notas = 0;
      proy.pistas.forEach(function (pa) {
        /* Una pista de Audacity = una pista nuestra. Cada clip entra con su
           propia posición y sus propios fundidos: es lo que hace que el
           montaje se vea igual aquí que allá. */
        pa.clips.forEach(function (c) {
          if (!c.canales || !c.canales[0] || !c.canales[0].length) return;
          var buf = _bufferDeCanales(c.canales, c.rate || proy.rate || 44100);
          var pista = anadirAudioAEditor(buf, pa.nombre + " · " + (c.nombre || nombreCorto), "aup3");
          var clip = pista.clips[0];
          if (clip) {
            if (c.inicio > 0) clip.inicio = c.inicio;
            if (c.fundidoE) clip.fundidoE = Math.min(c.fundidoE, clip.duracion / 2);
            if (c.fundidoS) clip.fundidoS = Math.min(c.fundidoS, clip.duracion / 2);
            notas += (c.fundidoE ? 1 : 0) + (c.fundidoS ? 1 : 0);
          }
          puestas++;
        });
      });
      renderAll();
      fitView();
      emStatus(T_("em.aup3.importado",
        { p: puestas, t: proy.pistas.length, f: notas },
        "Proyecto importado: {t} pista(s), {p} trozo(s), {f} fundido(s)."));
      return proy;
    }).catch(function (e) {
      emStatus(T_("em.aup3.errorImportar",
        { e: (e && e.message) || e },
        "No pude abrir el .aup3: {e}"), true);
      return null;
    });
  }

  function guardarAup3() {
    if (!state.comp || !state.comp.pistas.length) {
      emStatus(T_("em.estado.nadaQueGuardar", "No hay nada que guardar."), true);
      return;
    }
    var A = window.MDS && window.MDS.editorAup3;
    if (!A || typeof A.escribirProyecto !== "function") {
      emStatus(T_("em.aup3.noDisponible",
        "No puedo guardar proyectos .aup3 en esta instalación."), true);
      return;
    }
    emStatus(T_("em.aup3.guardando", "Guardando el proyecto .aup3…"));
    var zip;
    try {
      zip = A.escribirProyecto(state.comp, state.audios,
        nombreCompMostrar(state.comp.nombre || "proyecto"));
    } catch (e) {
      emStatus(T_("em.aup3.errorGuardar",
        { e: (e && e.message) || e }, "No pude guardar el .aup3: {e}"), true);
      return;
    }
    var blob = new Blob([zip], { type: "application/zip" });
    var sugerido = nombreCompMostrar(state.comp.nombre || "proyecto") + ".aup3";
    if (window.MDS && window.MDS.descargarArchivo) {
      window.MDS.descargarArchivo(blob, sugerido).then(function (n) {
        if (n) emStatus(T_("em.aup3.guardado", { n: n }, "Proyecto guardado: {n}"));
      });
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = sugerido;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    emStatus(T_("em.aup3.guardado", { n: a.download }, "Proyecto guardado: {n}"));
  }
  function exportarMarcadores() {
    if (!state.comp || !(state.comp.marcadores || []).length) {
      emStatus(T_("em.estado.sinMarcadores", "No hay marcadores que exportar."), true);
      return;
    }
    var filas = ["tiempo,etiqueta,tipo"];
    state.comp.marcadores.forEach(function (m) {
      filas.push([ (typeof m.t === "number" ? m.t.toFixed(3) : m.t),
                   '"' + String(m.etiqueta == null ? "" : m.etiqueta).replace(/"/g, '""') + '"',
                   m.tipo == null ? "" : m.tipo ].join(","));
    });
    var blob = new Blob([filas.join("\\n")], { type: "text/csv;charset=utf-8" });
    if (window.MDS && window.MDS.descargarArchivo) {
      window.MDS.descargarArchivo(blob, (nombreCompMostrar(state.comp.nombre || "marcadores")) + ".csv");
    } else {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = (nombreCompMostrar(state.comp.nombre || "marcadores")) + ".csv";
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    }
    emStatus(T_("em.estado.marcadoresExportados", "Marcadores exportados."));
  }

  /* Exporta los marcadores a SRT (subtítulos), con el tiempo de cada marcador
   * como inicio y el del siguiente (o +2 s en el último) como fin. */
  function exportarMarcadoresSrt() {
    if (!state.comp || !(state.comp.marcadores || []).length) {
      emStatus(T_("em.estado.sinMarcadores", "No hay marcadores que exportar."), true);
      return;
    }
    var ms = state.comp.marcadores.slice().sort(function (a, b) { return a.t - b.t; });
    function srtTime(t) {
      if (t < 0) t = 0;
      var h = Math.floor(t / 3600);
      var m = Math.floor((t % 3600) / 60);
      var s = Math.floor(t % 60);
      var ms = Math.round((t - Math.floor(t)) * 1000);
      function pad(n, w) { var s = String(n); while (s.length < w) s = "0" + s; return s; }
      return pad(h, 2) + ":" + pad(m, 2) + ":" + pad(s, 2) + "," + pad(ms, 3);
    }
    var bloques = [];
    for (var i = 0; i < ms.length; i++) {
      var ini = ms[i].t;
      var fin = (i + 1 < ms.length) ? ms[i + 1].t : (ini + 2);
      if (fin <= ini) fin = ini + 0.5;
      bloques.push((i + 1) + "\\n" + srtTime(ini) + " --> " + srtTime(fin) + "\\n" +
                   (ms[i].etiqueta == null ? "" : String(ms[i].etiqueta)));
    }
    var blob = new Blob([bloques.join("\\n\\n") + "\\n"], { type: "text/srt;charset=utf-8" });
    if (window.MDS && window.MDS.descargarArchivo) {
      window.MDS.descargarArchivo(blob, (nombreCompMostrar(state.comp.nombre || "marcadores")) + ".srt");
    } else {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = (nombreCompMostrar(state.comp.nombre || "marcadores")) + ".srt";
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    }
    emStatus(T_("em.estado.marcadoresExportados", "Marcadores exportados."));
  }

  function listarComposiciones() {

    var lista = Pers.listar();

    var sel = $("em-composiciones");

    if (sel) sel.innerHTML = lista.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(nombreCompMostrar(x.nombre || x.id)) + '</option>'; }).join("");

    /* Lista del panel lateral, como la de Multipista: cada composición
     * guardada con su botón Abrir y otro para borrarla. */
    var div = $("em-sesiones-lista"); if (!div) return;

    if (!lista.length) {

      div.innerHTML = '<p class="ayuda">' + esc(T_("multipista.noSesiones", "No hay sesiones guardadas todavía.")) + '</p>';

      return;

    }

    div.innerHTML = '<div style="margin-bottom:0.5rem;"><strong>' +

      esc(T_("multiplay.sesiones", "Sesiones")) + '</strong></div>' +

      lista.map(function (x) {

        var nombre = nombreCompMostrar(x.nombre || x.id);

        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:0.2rem 0;">' +

          '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + esc(nombre) + '">' + esc(nombre) + '</span>' +

          '<button class="mini em-abrir-sesion" data-id="' + esc(x.id) + '">' + esc(T_("multiplay.abrir", "Abrir")) + '</button>' +

          '<button class="mini em-borrar-sesion" data-id="' + esc(x.id) + '" style="color:#c0392b;">X</button>' +

          '</div>';

      }).join("");

    div.querySelectorAll(".em-abrir-sesion").forEach(function (b) {

      b.addEventListener("click", function () { cargarComp(b.getAttribute("data-id")); });

    });

    div.querySelectorAll(".em-borrar-sesion").forEach(function (b) {

      b.addEventListener("click", function () {

        try { Pers.borrar(b.getAttribute("data-id")); } catch (e) {}

        listarComposiciones();

        setStatus(T_("em.estado.compBorrada"));

      });

    });

  }



  // ---------- Menú completo estilo Audacity ----------

  /* T_(clave[, variables][, texto de reserva]).
   * Se reenvía el tercer argumento a T() para poder dar variable Y reserva a
   * la vez, que es lo que necesitan los mensajes con cifras. */
  function T_(k, fb, reserva) {
    if (reserva !== undefined) return (window.T ? window.T(k, fb, reserva) : (typeof fb === "string" ? fb : k));
    return (window.T ? window.T(k, fb) : (fb || k));
  }

  /* ---------------------------------------------------------------------
     Color para los canvas: se lee la MISMA variable CSS que usa la
     interfaz, así la onda, la regla y el lienzo siguen al tema día/noche.
     Antes los colores estaban escritos a mano en el JS y el editor se
     quedaba oscuro incluso con el tema claro puesto (y al revés).
     La lectura se cachea por tema para no llamar a getComputedStyle en
     cada fotograma: una vez por tema, no por píxel.
     --------------------------------------------------------------------- */
  var _cssVars = null, _cssVarsTema = null;
  function varCSS(nombre, reserva) {
    try {
      var tema = document.documentElement.getAttribute("data-tema") || "";
      if (_cssVarsTema !== tema || !_cssVars) {
        _cssVars = getComputedStyle(document.documentElement);
        _cssVarsTema = tema;
      }
      var v = _cssVars.getPropertyValue(nombre);
      return (v && String(v).trim()) ? String(v).trim() : reserva;
    } catch (e) {
      return reserva;
    }
  }

  /* ---------- BPM, compás y marcadores ----------

   * El modelo ya guarda bpm, bpmConfirmado, compas y marcadores. Aquí solo se
   * conecta la interfaz: un campo numérico para el BPM, un selector de
   * compás y la rejilla temporal pintada sobre la regla. */

  function bpmActual() {
    if (!state.comp) return 120;
    return (typeof state.comp.bpm === "number" && state.comp.bpm > 0) ? state.comp.bpm : 120;
  }

  function compasActual() {
    if (!state.comp || !state.comp.compas) return { numerador: 4, denominador: 4 };
    return state.comp.compas;
  }

  function segundosPorCompas() {
    var c = compasActual();
    return M.tiempoDeCompas(bpmActual(), c.numerador, c.denominador);
  }

  function segundosPorPulso() {
    return 60 / bpmActual();
  }

  /* Dibuja la rejilla musical sobre la regla, encima de las marcas de tiempo.
   * Líneas finas para pulsos, gruesas para compases, con el número de compás. */
  function dibujarRejillaMusical(canvas, off, w, h) {
    if (!canvas || !state.comp) return;
    var ctx = canvas.getContext('2d');
    var pps = state.pps;
    var bpm = bpmActual();
    var c = compasActual();
    var sp = segundosPorPulso();
    var sc = segundosPorCompas();
    var pulsoPorCompas = c.numerador;
    /* Origen del compás 1: segundo 0 (o state.comp.inicioCompas si existiera). */
    var origen = (state.comp.inicioCompas || 0);
    var dur = totalDur();

    ctx.strokeStyle = 'rgba(100, 140, 220, 0.35)';
    ctx.lineWidth = 1;
    ctx.font = '8px Tahoma';
    ctx.fillStyle = 'rgba(60, 90, 160, 0.9)';

    /* Pulsos. */
    for (var t = origen; t <= dur + sp; t += sp) {
      var x = off + t * pps;
      if (x < off || x > w) continue;
      var esCompas = Math.abs((t - origen) / sc - Math.round((t - origen) / sc)) < 1e-9;
      if (esCompas) {
        ctx.strokeStyle = 'rgba(60, 90, 180, 0.7)';
        ctx.lineWidth = 1.5;
      } else {
        ctx.strokeStyle = 'rgba(100, 140, 220, 0.3)';
        ctx.lineWidth = 0.5;
      }
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, h);
      ctx.stroke();
      if (esCompas) {
        var numCompas = Math.round((t - origen) / sc) + 1;
        ctx.fillText(String(numCompas), x + 2, 8);
      }
    }
  }

  function sincronizarBpmUI() {
    /* No se repinta la lista si hay el foco dentro: se reharía el <input> que
       se está escribiendo y se perdería el texto a medio palabra. La duración
       objetivo se repinta siempre, que es solo texto. */
    var activo = document.activeElement;
    var escribiendo = activo && activo.classList && activo.classList.contains("em-marcador-nom");
    if (!escribiendo) pintarListaMarcadores();
    pintarDuracionObjetivo();
    var inp = $("em-bpm");
    if (inp && document.activeElement !== inp) inp.value = bpmActual();
    var sel = $("em-compas");
    if (sel) {
      var c = compasActual();
      var v = c.numerador + "/" + c.denominador;
      if (sel.value !== v) {
        /* Si la métrica actual no está en la lista, se añade. */
        var existe = false;
        for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === v) existe = true;
        if (!existe) { var o = document.createElement("option"); o.value = v; o.textContent = v; sel.appendChild(o); }
        sel.value = v;
      }
    }
    /* Marcadores: se pintan en la regla. */
    dibujarMarcadores();
  }

  function dibujarMarcadores() {
    if (!state.comp || !state.comp.marcadores) return;
    var pistasDiv = $("em-pistas");
    if (!pistasDiv) return;
    var canvas = $("em-marcadores-canvas");
    if (!canvas) return;
    var off = state.panelWidth || 152;
    /* El lateral se ajusta aqui tambien, para que la pista de marcadores se
       * ponga al dia aunque solo se repinte ella (por ejemplo al añadir un
       * marcador) y no la regla entera. La misma marca `__mkAncho` evita
       * escribir el estilo si el valor no ha cambiado. */
    var latMk = document.querySelector(".em-marcadores-lateral");

    if (latMk && latMk.__mkAncho !== off) {

      latMk.style.width = off + "px";

      latMk.__mkAncho = off;

    }
    var w = Math.max((pistasDiv.scrollWidth || 0), off + contentWidth(), off + 600, 600);
    var h = 20;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(192,57,43,0.06)";
    ctx.fillRect(0, 0, w, h);
    var cursor = state.comp.cursor || 0;
    state.comp.marcadores.forEach(function (m) {
      var x = off + m.t * state.pps;
      if (x < off - 40 || x > w + 40) return;
      /* El marcador sobre el que está el cursor se destaca, para saber de
         un vistazo cuál se va a borrar o a renombrar. */
      var cerca = Math.abs(m.t - cursor) < 0.15;
      ctx.strokeStyle = cerca ? "#8e1b10" : "#c0392b";
      ctx.lineWidth = cerca ? 2.5 : 1.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      /* Un triángulo arriba hace de bandera y de punto de agarrar. */
      ctx.fillStyle = cerca ? "#8e1b10" : "#c0392b";
      ctx.beginPath();
      ctx.moveTo(x - 4, 0); ctx.lineTo(x + 4, 0); ctx.lineTo(x, 6);
      ctx.closePath(); ctx.fill();
      ctx.font = (cerca ? "bold " : "") + "9px Tahoma";
      ctx.fillText(m.etiqueta || "M", x + 3, 16);
    });
  }

  /* Clic sobre la pista de marcadores: mueve el cursor al marcador más cercano
     y lo deja seleccionado para poder renombrarlo o borrarlo. Lo hace la propia
     pista, no el menú, porque es la forma natural de comprobar que un marcador
     cae donde debe. */
  function cablearClicMarcadores() {
    var canvas = $("em-marcadores-canvas");
    if (!canvas || canvas._marcadoresCableados) return;
    canvas._marcadoresCableados = true;
    canvas.addEventListener("click", function (ev) {
      if (!state.comp) return;
      var rect = canvas.getBoundingClientRect();
      var off = state.panelWidth || 152;
      var x = (ev.clientX - rect.left) + (canvas.parentElement ? canvas.parentElement.scrollLeft : 0);
      var t = (x - off) / state.pps;
      if (t < 0) t = 0;
      var ms = state.comp.marcadores || [];
      if (!ms.length) { state.comp.cursor = t; renderAll(); return; }
      var mejor = null, mejorD = Infinity;
      ms.forEach(function (m) {
        var d = Math.abs(m.t - t);
        if (d < mejorD) { mejorD = d; mejor = m; }
      });
      /* Solo lo elige si el clic cae cerca; si está lejos, solo mueve el cursor. */
      if (mejor && mejorD <= 12 / state.pps) {
        state.comp.cursor = mejor.t;
        state.marcadorSel = mejor.id;
      } else {
        state.comp.cursor = t;
        state.marcadorSel = null;
      }
      renderAll();
      pintarListaMarcadores();
    });
  }

  /* Marcas típicas de un programa de patinaje. Son SOLO un atajo de escritura:
     el nombre se puede cambiar después, y cualquiera de ellas se puede borrar.
     No imponen una coreografía: el marcador es solo una nota de tiempo con un
     nombre, y quien programa decide cuáles pone. */
  /* Devuelve pares [etiqueta traducida, icono] — el icono da significado al
   * tipo de figura (I = Inicio, huella = Pasos, arco = Salto, eje = Pirueta,
   * metrónomo = Cambio de ritmo, bandera = Final). */
  function MARCAS_PATINAJE() {
    return [[T_("tipo.inicio","Inicio"), "reloj"],
            [T_("tipo.pasos","Pasos"), "pasos"],
            [T_("tipo.salto","Salto"), "salto"],
            [T_("tipo.pirueta","Pirueta"), "pirueta"],
            [T_("tipo.cambioRitmo","Cambio de ritmo"), "ritmo"],
            [T_("tipo.final","Final"), "final"]];
  }

  function agregarMarcadorActual() {
    if (!state.comp) return;
    var t = state.comp.cursor || 0;
    var entrada = $("em-marcador-nombre");
    var etiqueta = entrada ? entrada.value : "";
    etiqueta = (etiqueta || "").trim() || T_("em.marcadorPorDefecto", "Marcador");
    pushHist();
    var m = M.nuevoMarcador(genId(), t, etiqueta, "posicion");
    M.agregarMarcador(state.comp, m);
    if (entrada) entrada.value = "";
    renderAll();
    pintarListaMarcadores();
    emStatus(T_("em.estado.marcadorAgregado", {t: t.toFixed(2), e: etiqueta},
      "Marcador «{e}» añadido en {t} s."));
  }

  /* Añade un marcador con uno de los nombres típicos, sin ventana de diálogo. */
  function agregarMarcadorRapido(etiqueta) {
    if (!state.comp) return;
    pushHist();
    var m = M.nuevoMarcador(genId(), state.comp.cursor || 0, etiqueta, "posicion");
    M.agregarMarcador(state.comp, m);
    renderAll();
    pintarListaMarcadores();
    emStatus(T_("em.estado.marcadorAgregado", {t: (state.comp.cursor || 0).toFixed(2), e: etiqueta},
      "Marcador «{e}» añadido en {t} s."));
  }

  /* Pinta la lista de marcadores: nombre editable, tiempo y botón de borrar.
     Sirve para lo que la línea de tiempo no puede: escribir un nombre largo. */
  function pintarListaMarcadores() {
    var caja = $("em-marcadores-lista");
    if (!caja) return;
    var ms = (state.comp && state.comp.marcadores) || [];
    if (!ms.length) {
      caja.innerHTML = "<p class='ayuda'>" +
        esc(T_("em.marcadoresVacio",
          "Todavía no hay marcadores. Pon el cursor donde toque y pulsa «Añadir».")) +
        "</p>";
      return;
    }
    caja.innerHTML = ms.map(function (m) {
      var sel = state.marcadorSel === m.id ? " sel" : "";
      return "<li class='em-marcador-item" + sel + "' data-id='" + esc(m.id) + "'>" +
        "<button type='button' class='em-marcador-ir' title='" +
          esc(T_("em.marcadorIr", "Mover el cursor aquí")) + "'>⏱ " +
          (m.t || 0).toFixed(2) + " s</button>" +
        "<input class='em-marcador-nom' type='text' value='" + esc(m.etiqueta || "") +
          "' aria-label='" + esc(T_("em.marcadorNombre", "Nombre del marcador")) + "'>" +
        "<button type='button' class='em-marcador-borrar' title='" +
          esc(T_("em.marcadorBorrar", "Eliminar este marcador")) + "'>✕</button>" +
        "</li>";
    }).join("");

    caja.querySelectorAll(".em-marcador-item").forEach(function (li) {
      var id = li.getAttribute("data-id");
      var ir = li.querySelector(".em-marcador-ir");
      if (ir) ir.onclick = function () {
        var mm = (state.comp.marcadores || []).filter(function (x) { return x.id === id; })[0];
        if (!mm) return;
        state.comp.cursor = mm.t;
        state.marcadorSel = id;
        renderAll(); pintarListaMarcadores();
      };
      var nom = li.querySelector(".em-marcador-nom");
      if (nom) nom.onchange = function () {
        pushHist();
        M.renombrarMarcador(state.comp, id, nom.value.trim() || T_("em.marcadorPorDefecto", "Marcador"));
        renderAll(); pintarListaMarcadores();
      };
      var bo = li.querySelector(".em-marcador-borrar");
      if (bo) bo.onclick = function () {
        pushHist();
        M.eliminarMarcador(state.comp, id);
        if (state.marcadorSel === id) state.marcadorSel = null;
        renderAll(); pintarListaMarcadores();
        emStatus(T_("em.estado.marcadorEliminado", "Marcador eliminado."));
      };
    });
  }

  /* Duración objetivo: se compara con la actual, sin tocar el audio. */
  function pintarDuracionObjetivo() {
    var actual = totalDur();
    var caja = $("em-duracion-info");
    if (!caja) return;
    var ob = state.duracionObjetivo;
    if (!(ob > 0)) {
      caja.textContent = T_("em.duracionActual", {d: fmtTiempo(actual)},
        "Duración actual: {d}");
      return;
    }
    var dif = actual - ob;
    var signo = dif > 0 ? "+" : (dif < 0 ? "−" : "±");
    var clase = Math.abs(dif) < 0.05 ? "igual" : (dif > 0 ? "larga" : "corta");
    caja.innerHTML = esc(T_("em.duracionActual", {d: fmtTiempo(actual)}, "Duración actual: {d}")) +
      " · " + esc(T_("em.duracionObjetivoTexto", {d: fmtTiempo(ob)}, "Objetivo: {d}")) +
      " <span class='em-duracion-dif " + clase + "'>" + signo +
      fmtTiempo(Math.abs(dif)) + "</span>";
    caja.title = dif > 0
      ? T_("em.duracionExcede", "La música es más larga que el objetivo.")
      : (dif < 0 ? T_("em.duracionFalta", "La música es más corta que el objetivo.")
                 : T_("em.duracionJusto", "La duración coincide con el objetivo."));
  }

  function eliminarMarcadorActual() {
    if (!state.comp || !state.comp.marcadores || !state.comp.marcadores.length) {
      emStatus(T_("em.estado.sinMarcadores", "No hay marcadores."), true); return;
    }
    /* Eliminar el marcador más cercano al cursor. */
    var cursor = state.comp.cursor || 0;
    var masCercano = null, dist = Infinity;
    state.comp.marcadores.forEach(function (m) {
      var d = Math.abs(m.t - cursor);
      if (d < dist) { dist = d; masCercano = m; }
    });
    if (!masCercano) return;
    pushHist();
    M.eliminarMarcador(state.comp, masCercano.id);
    renderAll();
    emStatus(T_("em.estado.marcadorEliminado", "Marcador eliminado."));
  }

  function emStatus(msg,err){ setStatus(msg,err); }

  /* El panel MIDI se repinta cuando el editor entero se repinta, para que no
     se quede con el resumen de una importación anterior. */
  var _pintarMidiAntes = renderAll;
  renderAll = function () {
    var r = _pintarMidiAntes.apply(this, arguments);
    try { pintarMidi(); } catch (e) { /* el panel puede no existir aun */ }
    /* La pista de marcadores se repinta con el resto. Antes solo se dibujaba al
       cambiar el BPM, así que tras añadir o borrar un marcador la línea de
       tiempo se quedaba como estaba y no se veía el cambio. */
    try { dibujarMarcadores(); } catch (e) { /* el panel puede no existir aun */ }
    try { pintarDuracionObjetivo(); } catch (e) { /* idem */ }
    return r;
  };

  /* ---------- Nombre de la composición ----------

   * El nombre por defecto se pide al diccionario y no se escribe fijo en el
   * código. Antes la línea nuevaComp(v || "Composición") grababa el texto en
   * español dentro de los datos, así que ese nombre ya no era traducción: era
   * un valor guardado, y salía en español aunque se pusiera la pantalla en
   * catalán, gallego o euskera. */

  function nombreCompDefecto() { return T_("em.composicion", "Composición"); }

  /* Los nombres AUTOMÁTICOS en los cuatro idiomas. Si una composición guardada
   * se llama así, ese nombre no lo eligió el usuario: se lo puso el editor al
   * crearla, así que se enseña en el idioma de ahora. Un nombre escrito a mano
   * se enseña tal cual, que es lo que el usuario quiere ver. */
  var _NOMBRES_DEFECTO_COMP = ["composición", "composició", "konposizioa",
                              T_("em.compDefecto", "composición")];

  function nombreCompMostrar(nombre) {
    var n = String(nombre === null || nombre === undefined ? "" : nombre).trim();
    if (!n) return nombreCompDefecto();
    if (_NOMBRES_DEFECTO_COMP.indexOf(n.toLowerCase()) >= 0) return nombreCompDefecto();
    return n;
  }

  /* Separar la pista ACTIVA en voz e instrumental (menú Archivo). La pista
     activa es la última pulsada (state.selectedTrack); si no hay ninguna,
     pero solo hay UNA pista con audio, es esa; si no, aviso y nada más (no
     se inventa trabajo). Pide el trabajo común de separación con ESTA
     pestaña como origen: el progreso se ve aquí y al terminar las dos
     fuentes entran en esta composición como pistas nuevas. */
  function emSepararPistaActiva() {

    var pista = null;
    if (state.comp && state.selectedTrack) {
      pista = state.comp.pistas.filter(function (p) { return p.id === state.selectedTrack; })[0] || null;
    }
    var audio = pista && pista.audioId ? state.audios[pista.audioId] : null;
    if (!audio || !audio.buffer) {
      var con = (state.comp && state.comp.pistas || []).filter(function (p) {
        return p.audioId && state.audios[p.audioId] && state.audios[p.audioId].buffer;
      });
      if (con.length === 1) {
        pista = con[0];
        audio = state.audios[pista.audioId];
      } else {
        setStatus(T_("biblioteca.separacionSinPistaActiva",
          "Pulsa una pista con audio y vuelve a separar."), true);
        return;
      }
    }
    var cb = (window.MDS &&
              typeof window.biblioSepararBuffer === "function")
      ? window.biblioSepararBuffer : null;
    if (!cb) {
      setStatus(T_("biblioteca.separacionNoDisponible",
        "El motor de separación no está disponible en esta instalación."), true);
      return;
    }
    cb(audio.buffer, pista.nombre || "Pista", "editor");
  }

  function emMenuItems(nombre){

    var menus = {

      "Archivo": [

        {t:"Nuevo", k:"menu.archivo.nueva", run:function(){ nuevaComp(T_("em.composicion","Composición")); renderAll(); emStatus(T_("em.estado.nuevo")); }},

        {t:"Importar MP3…", k:"menu.archivo.importar", run:function(){ var fi=$("em-file"); if(fi) fi.click(); }},

        {t:"Importar pistas sincronizadas…", k:"menu.archivo.importarPistas", run:importarPistasSincronizadas},

        {t:"Guardar", k:"menu.archivo.guardar", run:guardarComp},

        {t:"Importar MIDI…", k:"em.midi.importar", run:function(){ var fi=$("em-file-midi"); if(fi) fi.click(); else { var b=$("em-lat-importar-midi"); if(b) b.click(); } }},

        /* El MIDI como PISTA DE AUDIO: se toca con los instrumentos reales
           (los mismos que usa el resto de la app) y el resultado entra en la
           composición como una pista más —se puede cortar, fundir, ecualizar
           y exportar como cualquier otra—. Antes el MIDI solo vivía en su
           panel de notas y el editor profesional no sabía qué hacer con él. */
        {t:"Importar MIDI como pista de audio…", k:"em.midi.importarAudio", run:function(){ var fi=$("em-file-midi-audio"); if(fi) fi.click(); }},
        {t:"Exportar MIDI…", k:"em.midi.exportar", run:exportarMid},
        {t:"Escuchar MIDI importado", k:"em.midi.escuchar", run:escucharMid},
        {t:"Exportar WAV…", k:"menu.archivo.exportar", run:exportarWav},

        /* El MP3 lleva meses en el panel lateral (botón «⬇ MP3») pero NO
           estaba en el menú de Archivo: para bajarlo había que saber que ese
           botón existía. En Archivo es donde se busca, al lado del WAV. */
        {t:"Exportar MP3…", k:"menu.archivo.exportar.mp3", run:exportarMp3},
        {t:"Exportar marcadores (CSV)…", k:"menu.archivo.exportarMarcadores", run:exportarMarcadores},

        {t:"Exportar marcadores (SRT)…", k:"menu.archivo.exportarMarcadoresSrt", run:exportarMarcadoresSrt},

        /* Proyectos de Audacity: se abren como una composición más y se
           guardan en ese mismo formato, con pistas, clips en su sitio,
           fundidos y marcadores. Es el formato estándar de los proyectos
           de audio, y poder entrar y salir de él evita que nadie se quede
           encerrado en un editor solo porque el cliente trabaja con otro. */
        {t:"Importar .aup3…", k:"em.aup3.importar", run:function(){ var fi=$("em-file-aup3"); if(fi) fi.click(); }},

        {t:"Guardar .aup3…", k:"em.aup3.guardar", run:guardarAup3},

        {t:null},

        /* Separar la pista activa en voz e instrumental: el trabajo común de
           separación (motor por bloques, progreso con cancelación). El
           resultado entra en esta composición como dos pistas nuevas. */
        {t:"Separar voz e instrumentos", k:"biblioteca.separar", run:emSepararPistaActiva},

        {t:"Salir", k:"menu.archivo.salir", run:function(){
          /* «Salir» cierra la PANTALLA, no el trabajo: si la ventana
             profesional está abierta se cierra y se vuelve a la pestaña con
             la composición intacta —mismos clips, mismos fundidos, mismo
             historial de deshacer—. Antes decía «cierra la aplicación desde
             el sistema» y no hacía nada, que es exactamente lo contrario de
             lo que uno espera de este menú. */
          var prof = window.MDS && MDS.editorProfesional;
          if (prof && typeof prof.abierto === "function" && prof.abierto()) {
            prof.cerrar();
            emStatus(T_("em.estado.salirVentana",
              "Ventana cerrada. Tu trabajo sigue aquí, tal cual lo dejaste."));
            return;
          }
          /* En la pestaña no hay ventana que cerrar: se vuelve al mapa de la
             aplicación sin tocar la composición (queda en memoria y se puede
             guardar cuando se quiera). */
          if (typeof window.navegar === "function") window.navegar("proyecto");
          emStatus(T_("em.estado.salirVentana",
            "Ventana cerrada. Tu trabajo sigue aquí, tal cual lo dejaste."));
        }}

      ],

      "Editar": [

        {t:"Deshacer", k:"menu.editar.deshacer", run:undo}, {t:"Rehacer", k:"menu.editar.rehacer", run:redo}, {t:null},

        {t:"Cortar", k:"menu.editar.cortar", run:cortar}, {t:"Copiar", k:"menu.editar.copiar", run:copiar}, {t:"Pegar", k:"menu.editar.pegar", run:pegar}, {t:"Eliminar", k:"menu.editar.eliminar", run:eliminar},

        {t:"Silenciar", k:"menu.editar.silenciar", run:silenciar}, {t:"Dividir", k:"menu.editar.dividir", run:dividir}, {t:"Recortar", k:"menu.editar.recortar", run:recortar}, {t:null},
        {t:"Añadir marcador", k:"menu.editar.marcador", run:agregarMarcadorActual}, {t:"Eliminar marcador cercano", k:"menu.editar.eliminarMarcador", run:eliminarMarcadorActual}, {t:null},

        {t:"Seleccionar todo", k:"menu.editar.todo", run:function(){ if(!state.comp) return; var d=totalDur(); state.sel={desde:0,hasta:d}; state.comp.seleccion=state.sel; state.comp.cursor=0; renderAll(); }}

      ],

      "Ver": [

        {t:"Zoom acercar", k:"menu.ver.zoom-in", run:function(){ state.pps=Math.min(500,state.pps*1.25); renderAll(); }},

        {t:"Zoom alejar", k:"menu.ver.zoom-out", run:function(){ state.pps=Math.max(4,state.pps/1.25); renderAll(); }},

        {t:"Ver todo", k:"menu.ver.zoom-fit", run:function(){ var cont=$("em-pistas"); var avail=cont?cont.clientWidth-200:900; state.pps=Math.max(4,avail/Math.max(1,totalDur())); renderAll(); }},

        {t:null},

        {t:"Mostrar regla", k:"em.mostrarRegla", run:function(){ state.mostrarRegla = (state.mostrarRegla === false); renderAll(); emStatus(T_("em.estado.reglaVisible") + " · " + (state.mostrarRegla ? T_("em.si","sí") : T_("em.no","no"))); }},

        {t:"Mostrar pistas", k:"em.mostrarPistas", run:function(){ state.mostrarPaneles = (state.mostrarPaneles === false); renderAll(); emStatus(T_("em.estado.pistasVisibles") + " · " + (state.mostrarPaneles ? T_("em.si","sí") : T_("em.no","no"))); }}

      ],

      "Pistas": [

        {t:"Añadir pista", k:"menu.pistas.nueva-pista-audio", run:function(){ pushHist(); state.comp.pistas.push(M.nuevaPista(genId(),"Pista "+(state.comp.pistas.length+1))); state.selectedTrack=state.comp.pistas[state.comp.pistas.length-1].id; renderAll(); }},

        {t:"Eliminar pista", k:"menu.pistas.eliminar-pistas", run:function(){ if(state.selectedTrack){ cerrarPista(state.selectedTrack); } else { emStatus(T_("em.estado.seleccionaPista")); } }},

        {t:"Duplicar pista", k:"menu.editar.duplicar", run:function(){ duplicarPista(); }},

        {t:null},

        {t:"Silenciar todas", k:"em.silenciarTodas", run:function(){ state.comp.pistas.forEach(function(p){p.silencio=true;}); renderAll(); }},

        {t:"Activar solo todas", k:"em.activarSoloTodas", run:function(){ state.comp.pistas.forEach(function(p){p.solo=false;}); renderAll(); }}

      ],

      "Generar": [

        {t:"Grabar", k:"menu.transporte.grabar", run:_grabarToggle},

        {t:null},

        {t:"Silencio…", k:"em.generarSilencio", run:function(){ _generarSilencio(); }},

        {t:"Ruido…", k:"em.generarRuido", run:_generarRuido},

        {t:"Tono…", k:"em.generarTono", run:_generarTono},

        {t:"Barrido…", k:"em.generarBarrido", run:_generarBarrido}

      ],

      "Efecto": [

        {t:"Amplificar…", k:"menu.efecto.amplificar", run:function(){ var g=parseFloat(prompt(T_("em.pGanancia", "Ganancia (1.0 = sin cambio):"), "1.5")); if(isNaN(g)||g<=0) return; _aplicarGanancia(g); }},

        {t:"Normalizar…", k:"menu.efecto.normalizar", run:_normalizarAudio},

        {t:"Fundido entrada", k:"menu.efecto.fundido-entrada", run:function(){ fundido("entrada"); }},

        {t:"Fundido salida", k:"menu.efecto.fundido-salida", run:function(){ fundido("salida"); }},

        {t:"Filtro paso alto…", k:"menu.efecto.filtro-alto", run:_filtroPasoAlto},

        {t:"Filtro paso bajo…", k:"menu.efecto.filtro-bajo", run:_filtroPasoBajo},

        {t:"Limitador…", k:"menu.efecto.limitador", run:_limitador},

        {t:"Reverb…", k:"menu.efecto.reverb", run:_reverb},

        {t:"Delay…", k:"menu.efecto.delay", run:_delay},

        {t:"De-click", k:"menu.efecto.declick", run:_deClick},

        {t:"De-hum…", k:"menu.efecto.dehum", run:_deHum},

        {t:"Reducción de ruido…", k:"menu.efecto.reduccionRuido", run:_reduccionRuido},

        {t:"Crossfade", k:"menu.efecto.crossfade", run:crossfade},

        {t:"Invertir", k:"menu.efecto.invertir", run:_invertirAudio},

        {t:"EQ 3 bandas…", k:"menu.efecto.ecualizacion", run:_aplicarEQ},

        {t:"Compresión…", k:"menu.efecto.compresor", run:_aplicarCompresion},

        {t:"Cambiar tono…", k:"menu.efecto.cambiar-tono", run:_cambiarTono},

        {t:"Cambiar duración (conservar tono)…", k:"menu.efecto.cambiar-duracion-tono", run:cambiarDuracionTono},

        {t:"Cambiar tempo…", k:"em.cambiarTempo", run:_cambiarTempo},

        {t:"Borrar clip activo", k:"em.borrarClipActivo", run:_borrarClipActivo}

      ],

      "Analizar": [

        {t:"Detectar BPM", k:"em.detectarBpm", run:_detectarBPM},

        {t:"Medir (pico/RMS)", k:"em.medir", run:_analizarAudio},

        {t:"Espectro…", k:"em.espectro", run:_espectro},

        {t:"Encontrar picos…", k:"em.encontrarPicos", run:_encontrarPicos},

        {t:"Medir RMS", k:"em.medirRms", run:_analizarAudio}

      ],

      "Herramientas": [

        {t:"Selección", k:"em.seleccion", run:function(){ state.tool="select"; updateToolButtons(); renderAll(); }},

        {t:"Desplazar pistas", k:"em.desplazarPistas", run:function(){ state.tool="timeshift"; updateToolButtons(); renderAll(); }},

        {t:"Envolvente", k:"em.envolvente", run:function(){ state.tool="envelope"; updateToolButtons(); renderAll(); }},

        {t:"Dibujo", k:"em.dibujo", run:function(){ state.tool="draw"; updateToolButtons(); renderAll(); }},

        {t:"Zoom", k:"menu.ver.zoom-fit", run:function(){ state.tool="zoom"; updateToolButtons(); renderAll(); }},

        {t:null},

        {t:"Nyquist", k:"em.nyquist", run:_nyquist},

        {t:"Monitor de micrófono", k:"em.monitorMicrofono", run:_micToggle}

      ],

      /* Como en Wavacity: el transporte también vive en el menú, así que el
       * botón «▶ I» (reproducir selección) se va de la barra sin perderse. */
      "Transporte": [

        {t:"Reproducir", k:"menu.transporte.play", run:function(){ var b=$("em-play"); if(b) b.click(); }},

        {t:"Reproducir selección", k:"em.reproducirSeleccion", run:function(){ var b=$("em-play-sel"); if(b) b.click(); }},

        {t:"Pausar", k:"menu.transporte.pausar", run:function(){ var b=$("em-pausa"); if(b) b.click(); }},

        {t:"Detener", k:"menu.transporte.stop", run:function(){ var b=$("em-stop"); if(b) b.click(); }},

        {t:null},

        {t:"Ir al inicio", k:"menu.transporte.ir-inicio", run:function(){ var b=$("em-inicio"); if(b) b.click(); }},

        {t:"Ir al final", k:"menu.transporte.ir-fin", run:function(){ var b=$("em-fin"); if(b) b.click(); }}

      ],

      "Ayuda": [

        {t:"Manual de Audacity", k:"menu.ayuda.manual", run:function(){ window.open("https://manual.audacityteam.org/","_blank"); }},

        {t:"Atajos de teclado", k:"menu.ayuda.atajos", run:function(){ var ay=$("em-ayuda"); emStatus(ay && ay.textContent ? ay.textContent.replace(/\s+/g," ").trim() : T("em.atajos", "Espacio: play/pausa; Supr: elimina la selección")); }},

        {t:"Acerca de Audacity", k:"menu.ayuda.acerca-de", run:function(){ emStatus(T_("em.estado.acercaDe")); }}

      ]

    };

    return menus[nombre]||[];

  }



  function emRenderMenu(nombre){

    var pan = $("em-menupanel");

    if (!pan) return;

    var items = emMenuItems(nombre);

    var html = "";

    items.forEach(function(it){

      if (!it.t) { html += '<div class="em-aud-menusep"></div>'; return; }

      /* data-run conserva it.t como identificador; el texto visible usa la
       * clave i18n k (si existe en el diccionario) y si no, el español. */
      var texto = it.k ? T_(it.k, it.t) : it.t;

      html += '<div class="em-aud-menuitem" data-run="'+encodeURIComponent(it.t)+'" data-menu="'+encodeURIComponent(nombre)+'">'+esc(texto)+'</div>';

    });

    pan.innerHTML = html;

    pan.classList.add("activo");

  }



  function emHideMenu(){

    var pan = $("em-menupanel");

    if (pan) pan.classList.remove("activo");

    /* Se apaga también el resaltado del título del menú (.aud-menu-abierto),
       para que la barra se comporte como la de cualquier app. */
    var mb = $("em-menubar");

    if (mb) Array.prototype.forEach.call(mb.querySelectorAll(".aud-menu-abierto"),

      function (x) { x.classList.remove("aud-menu-abierto"); });

  }

  function emMostrarMenuContextual(x, y, pid){
    var pan = $("em-menupanel");
    if(!pan) return;
    var items = [
      {t:"Cortar", k:"menu.editar.cortar", run:function(){ cortar(); }},
      {t:"Copiar", k:"menu.editar.copiar", run:function(){ copiar(); }},
      {t:"Pegar", k:"menu.editar.pegar", run:function(){ pegar(); }},
      {t:"Eliminar", k:"menu.editar.eliminar", run:function(){ eliminar(); }},
      {t:"Dividir", k:"menu.editar.dividir", run:function(){ dividir(); }},
      {t:null},
      {t:"Duplicar pista", k:"menu.editar.duplicar", run:function(){ duplicarPista(); }},
      {t:"Eliminar pista", k:"menu.pistas.eliminar-pistas", run:function(){ if(pid) cerrarPista(pid); }}
    ];
    var html = "";
    items.forEach(function(it){
      if(!it){ html += '<hr>'; return; }
      html += '<button type="button" data-run="'+esc(it.k)+'">'+esc(T_(it.k, it.t))+'</button>';
    });
    pan.innerHTML = html;
    pan.style.left = Math.min(x, window.innerWidth - 200) + "px";
    pan.style.top = Math.min(y, window.innerHeight - 250) + "px";
    pan.classList.add("activo");
    pan.querySelectorAll("button").forEach(function(b){
      b.addEventListener("click", function(){
        var it = items.filter(function(i){ return i && i.k === b.getAttribute("data-run"); })[0];
        if(it && it.run) it.run();
        emHideMenu();
      });
    });
  }



  var _menuActual = null;



  // ---------- Procesado de audio (bloque 3) ----------

  function _clonarBuffer(buf){

    if (!buf || !Motor.ctx) return null;

    var c = Motor.ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);

    for (var ch=0; ch<buf.numberOfChannels; ch++){

      var src = buf.getChannelData(ch);

      var dst = c.getChannelData(ch);

      for (var i=0;i<src.length;i++) dst[i]=src[i];

    }

    return c;

  }

  function _audioActivo(){

    if (!state.comp || !state.selectedTrack) return null;

    var p = state.comp.pistas.filter(function(x){return x.id===state.selectedTrack;})[0];

    if (!p || !p.clips || !p.clips.length) return null;

    return state.audios[p.clips[0].audioId] || null;

  }

  /* Pistas sobre las que actúan los efectos: la seleccionada, o —si no hay
   * ninguna— la primera que tenga audio (el comportamiento de siempre). */
  function _pistasObjetivo() {
    if (!state.comp || !state.comp.pistas) return [];
    if (state.selectedTrack) {
      var p = state.comp.pistas.filter(function (x) { return x.id === state.selectedTrack; })[0];
      return p ? [p] : [];
    }
    for (var i = 0; i < state.comp.pistas.length; i++) {
      var pp = state.comp.pistas[i];
      if (pp && pp.clips && pp.clips.length && pp.clips[0].audioId) return [pp];
    }
    return [];
  }

  /* Reapunta al audio nuevo TODOS los clips de la pista que apuntaban al
   * audio procesado, y ajusta su recorte si el efecto cambió la longitud.
   *
   * ANTES solo se repuntaba `clips[0]`: con una pista partida en trozos
   * (cortar, dividir por el cursor…) el efecto se veía en el primer trozo y
   * el resto se quedaba con el audio original —la amplificación sonaba a
   * medias, medio track procesado y medio no—.
   *
   * Y cuando el efecto CAMBIABA LA DURACIÓN (tempo, tono, duración) el clip
   * conservaba su `duracion` antigua: la pista se dibujaba (y se reservaba
   * sitio en la línea de tiempo) con el tamaño de antes, no con el del audio
   * nuevo. Ahora el recorte se escala en la misma proporción que el audio,
   * que es lo que corresponde: si el audio pasa de 10 s a 12 s, un clip que
   * ocupaba de 2 a 5 s pasa a ocupar de 2,4 a 6 s. Las envolventes y los
   * fundidos se descartan porque sus puntos estaban calculados sobre las
   * muestras viejas, que ya no caen donde caían. */
  function _reapuntarClips(aidNuevo, audioAntiguo, durNueva) {
    var durVieja = audioAntiguo && audioAntiguo.buffer ? audioAntiguo.buffer.duration : 0;
    var ratio = durVieja > 0 && durNueva > 0 ? durNueva / durVieja : 1;
    _pistasObjetivo().forEach(function (p) {
      (p.clips || []).forEach(function (c) {
        if (c.audioId !== audioAntiguo.id) return;
        c.audioId = aidNuevo;
        if (Math.abs(ratio - 1) > 0.002) {
          c.inicio = Math.max(0, (c.inicio || 0) * ratio);
          c.duracion = Math.max(0.01, (c.duracion || durVieja) * ratio);
          c.envolvente = [];
          c.fundidoE = 0;
          c.fundidoS = 0;
        }
      });
    });
  }

  /* Aplica un buffer procesado SIN destruir el audio original.
   *
   * Antes, los efectos hacían `a.buffer = b`, modificando el mismo objeto de
   * audio que compartían la composición actual y la del historial: deshacer
   * restauraba los metadatos del clip pero el buffer seguía siendo el procesado.
   * Ahora se crea una entrada nueva en state.audios y se apuntan los clips a
   * ella; la vieja sigue disponible para cuando se deshaga. */
  function _aplicarBufferProcesado(buf, audioAntiguo) {
    if (!buf || !audioAntiguo) return null;
    var aid = genId();
    state.audios[aid] = { id: aid, nombre: audioAntiguo.nombre || "pista",
                          origen: "procesado", buffer: buf, peaks: audioPeaks(buf) };
    _reapuntarClips(aid, audioAntiguo, buf.duration);
    renderAll();
    return aid;
  }

  function _aplicarGanancia(gain){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    pushHist();

    var b = _clonarBuffer(a.buffer);

    for (var ch=0; ch<b.numberOfChannels; ch++){

      var d = b.getChannelData(ch);

      for (var i=0;i<d.length;i++) d[i]*=gain;

    }

    _aplicarBufferProcesado(b, a);

    emStatus(T_("em.estado.amplificado", {g: gain.toFixed(2)}));

  }

  function cambiarDuracionTono() {

    var a = _audioActivo();

    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    var actual = a.buffer.duration;

    var objetivoStr = prompt(T_("em.duracionObjetivoPregunta",
      "Duración objetivo en segundos (actual: " + actual.toFixed(2) + "):"),
      actual.toFixed(2));

    if (objetivoStr === null) return; // cancelado

    var objetivo = parseFloat(objetivoStr);

    if (!isFinite(objetivo) || objetivo <= 0) {
      emStatus(T_("em.estado.duracionInvalida", "Duración inválida."), true);
      return;
    }

    if (Math.abs(objetivo - actual) < 0.01) {
      emStatus(T_("em.estado.duracionSinCambio", "La duración ya es esa."), true);
      return;
    }

    if (!window.MDS || !window.MDS.timeStretch) {
      emStatus(T_("em.estado.sinTimeStretch", "El módulo de time-stretch no está disponible."), true);
      return;
    }

    pushHist();

    var ratio = objetivo / actual;

    var b;
    try {
      b = window.MDS.timeStretch.estirar(Motor.ctx, a.buffer, ratio);
    } catch (e) {
      state.hist.pop();
      emStatus(T_("em.estado.errorTimeStretch", {e: (e && e.message) || e}), true);
      return;
    }

    if (!b || !b.duration || !isFinite(b.duration)) {
      state.hist.pop();
      emStatus(T_("em.estado.errorTimeStretch", {e: "buffer inválido"}), true);
      return;
    }

    _aplicarBufferProcesado(b, a);

    /* El recorte de los clips ya lo ajusta _reapuntarClips al reapuntarlos al
     * audio estirado (duración y desplazamiento escalados, envolvente y
     * fundidos descartados): antes se hacía aquí a mano y solo para
     * clips[0], así que una pista partida en trozos se quedaba con las
     * duraciones viejas. */

    emStatus(T_("em.estado.duracionCambiada",
      {d: b.duration.toFixed(2)}, "Duración cambiada a {d} s (tono conservado)."));

  }

  function _normalizarAudio(){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();

    var b = _clonarBuffer(a.buffer);

    var peak=0;

    for (var ch=0; ch<b.numberOfChannels; ch++){

      var d = b.getChannelData(ch);

      for (var i=0;i<d.length;i++){ var v=Math.abs(d[i]); if(v>peak) peak=v; }

    }

    if (peak<=0){ emStatus(T_("em.estado.silencioNoNormalizable"), true); return; }

    var g = 1/peak;

    for (var ch=0; ch<b.numberOfChannels; ch++){

      var d = b.getChannelData(ch);

      for (var i=0;i<d.length;i++) d[i]*=g;

    }

    _aplicarBufferProcesado(b, a);

    emStatus(T_("em.estado.normalizado", {g: g.toFixed(2)}));

  }

  function _invertirAudio(){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();

    var b = _clonarBuffer(a.buffer);

    for (var ch=0; ch<b.numberOfChannels; ch++){

      var d = b.getChannelData(ch);

      for (var i=0;i<d.length;i++) d[i]*=-1;

    }

    _aplicarBufferProcesado(b, a);

    emStatus(T_("em.estado.invertido"));

  }

  /* ---------- Generadores ----------

   * Tres generadores reales (tono, ruido, barrido) + la detección de picos
   * y el límite de Nyquist. Antes eran solo `emStatus("…pendiente")`.
   *
   * Todos crean un AudioBuffer de verdad con el AudioContext del motor y lo
   * añaden como pista, igual que una importación. No se reutiliza código de
   * síntesis externo: el navegador ya da todo lo que hace falta. */

  function _bufferVacio(dur, sr, canales) {
    if (!Motor.ctx) return null;
    sr = sr || Motor.ctx.sampleRate || 44100;
    canales = canales || 1;
    dur = Math.max(0.01, Math.min(dur, 600));
    return Motor.ctx.createBuffer(canales, Math.ceil(dur * sr), sr);
  }

  function _anadirBufferComoPista(buf, nombre) {
    if (!buf) return false;
    if (!state.comp) nuevaComp();
    pushHist();
    var aid = genId();
    state.audios[aid] = { id: aid, nombre: nombre, origen: "generado", buffer: buf, peaks: audioPeaks(buf) };
    var pista = M.nuevaPista(genId(),
      String(nombre || T_("em.pistaPorDefecto", "Pista"))
        .replace(/\.[^.]+$/, ""));
    pista.audioId = aid;
    pista.clips.push(M.nuevoClip(genId(), aid, 0, buf.duration, 0));
    state.comp.pistas.push(pista);
    state.selectedTrack = pista.id;
    renderAll();
    emStatus(T_("em.estado.generado", {n: nombre}) + " " + buf.duration.toFixed(2) + " s");
    return true;
  }

  function _generarTono() {
    var f = parseFloat(prompt(T_("em.gen.frecuencia", "Frecuencia (Hz):"), "440"));
    if (isNaN(f) || f <= 0 || f > 20000) { emStatus(T_("em.estado.errorGenerandoTono", {e: "frecuencia inválida"}), true); return; }
    pushHist();
    var dur = parseFloat(prompt(T_("em.gen.duracion", "Duración (s):"), "2"));
    if (isNaN(dur) || dur <= 0) return;
    var tipo = prompt(T_("em.pForma", "Forma de onda (sin, square, sawtooth, triangle):"), "sine");
    if (!tipo) tipo = "sine";
    if (["sine","square","sawtooth","triangle"].indexOf(tipo) < 0) tipo = "sine";
    var amp = parseFloat(prompt(T_("em.pAmplitud", "Amplitud (0-1):"), "0.5"));
    if (isNaN(amp) || amp <= 0) amp = 0.5;
    if (amp > 1) amp = 1;

    var buf = _bufferVacio(dur, null, 1);
    if (!buf) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    var sr = buf.sampleRate;
    var ch = buf.getChannelData(0);
    var w = 2 * Math.PI * f / sr;
    for (var i = 0; i < ch.length; i++) {
      var t = i / sr;
      var v = 0;
      if (tipo === "sine") v = Math.sin(w * i);
      else if (tipo === "square") v = Math.sin(w * i) >= 0 ? 1 : -1;
      else if (tipo === "sawtooth") { var ph = (w * i) / (2 * Math.PI); v = 2 * (ph - Math.floor(ph + 0.5)); }
      else if (tipo === "triangle") { var ph2 = (w * i) / (2 * Math.PI); v = 1 - 4 * Math.abs(Math.round(ph2) - ph2); }
      /* Fade corto de 5 ms para evitar el clic inicial. */
      var fade = Math.min(1, i / (sr * 0.005));
      ch[i] = v * amp * fade;
    }
    /* Fade de salida. */
    var fadeOut = Math.min(ch.length, Math.floor(sr * 0.005));
    for (var j = 0; j < fadeOut; j++) ch[ch.length - 1 - j] *= j / fadeOut;
    _anadirBufferComoPista(buf, "Tono " + f + "Hz");
  }

  function _generarRuido() {
    var dur = parseFloat(prompt(T_("em.gen.duracion", "Duración (s):"), "2"));
    if (isNaN(dur) || dur <= 0) return;
    pushHist();
    var color = prompt(T_("em.pColor", "Color (blanco/rosa):"), "blanco");
    if (color !== "rosa") color = "blanco";
    var amp = parseFloat(prompt(T_("em.pAmplitud", "Amplitud (0-1):"), "0.3"));
    if (isNaN(amp) || amp <= 0) amp = 0.3;
    if (amp > 1) amp = 1;

    var buf = _bufferVacio(dur, null, 1);
    if (!buf) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    var sr = buf.sampleRate;
    var ch = buf.getChannelData(0);
    if (color === "blanco") {
      for (var i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * amp;
    } else {
      /* Rosa: filtro de Paul Kellet sobre ruido blanco. */
      var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (var i = 0; i < ch.length; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        var pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        ch[i] = pink * amp * 0.11;
      }
    }
    _anadirBufferComoPista(buf, "Ruido " + color);
  }

  function _generarBarrido() {
    var f1 = parseFloat(prompt(T_("em.gen.frecInicio", "Frecuencia inicial (Hz):"), "100"));
    if (isNaN(f1) || f1 <= 0) return;
    pushHist();
    var f2 = parseFloat(prompt(T_("em.gen.frecFin", "Frecuencia final (Hz):"), "2000"));
    if (isNaN(f2) || f2 <= 0) return;
    var dur = parseFloat(prompt(T_("em.gen.duracion", "Duración (s):"), "3"));
    if (isNaN(dur) || dur <= 0) return;
    var lin = confirm("¿Barrido lineal? (Cancelar = logarítmico)");
    var amp = parseFloat(prompt(T_("em.pAmplitud", "Amplitud (0-1):"), "0.5"));
    if (isNaN(amp) || amp <= 0) amp = 0.5;
    if (amp > 1) amp = 1;

    var buf = _bufferVacio(dur, null, 1);
    if (!buf) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    var sr = buf.sampleRate;
    var ch = buf.getChannelData(0);
    var n = ch.length;
    for (var i = 0; i < n; i++) {
      var x = i / (n - 1);
      var f = lin ? (f1 + (f2 - f1) * x) : (f1 * Math.pow(f2 / f1, x));
      /* Fase acumulada para no saltar. */
      if (i === 0) { ch[i] = 0; continue; }
      var prevF = lin ? (f1 + (f2 - f1) * ((i - 1) / (n - 1))) : (f1 * Math.pow(f2 / f1, (i - 1) / (n - 1)));
      var phase = 0;
      /* Recalcular la fase desde el principio es O(n²); en su lugar se integra
       * incrementalmente guardando la fase en una variable fuera del bucle. */
    }
    /* Segunda pasada: integración de fase. */
    var fase = 0;
    for (var i = 0; i < n; i++) {
      var x = i / (n - 1);
      var f = lin ? (f1 + (f2 - f1) * x) : (f1 * Math.pow(f2 / f1, x));
      var dt = 1 / sr;
      /* Frecuencia en el punto medio del intervalo. */
      var fm = lin ? (f1 + (f2 - f1) * ((i + 0.5) / (n - 1))) : (f1 * Math.pow(f2 / f1, (i + 0.5) / (n - 1)));
      fase += 2 * Math.PI * fm * dt;
      var fade = Math.min(1, i / (sr * 0.01));
      var fadeOut = Math.min(1, (n - i) / (sr * 0.01));
      ch[i] = Math.sin(fase) * amp * fade * fadeOut;
    }
    _anadirBufferComoPista(buf, "Barrido " + f1 + "-" + f2 + "Hz");
  }

  function _encontrarPicos() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    var umbral = parseFloat(prompt(T_("em.pUmbralNeg", "Umbral (dB, negativo):"), "-6"));
    if (isNaN(umbral)) umbral = -6;
    var thrLin = Math.pow(10, umbral / 20);
    var buf = a.buffer;
    var ch0 = buf.getChannelData(0);
    var sr = buf.sampleRate;
    var picos = [];
    /* Máximos locales por encima del umbral, con distancia mínima de 50 ms. */
    var minDist = Math.floor(sr * 0.05);
    var last = -minDist;
    for (var i = 1; i < ch0.length - 1; i++) {
      var v = Math.abs(ch0[i]);
      if (v >= thrLin && v > Math.abs(ch0[i - 1]) && v >= Math.abs(ch0[i + 1])) {
        if (i - last >= minDist) {
          picos.push({ t: i / sr, amp: v, db: 20 * Math.log10(Math.max(v, 1e-9)) });
          last = i;
        }
      }
    }
    if (!picos.length) { emStatus(T_("em.estado.picosSin", "Sin picos por encima de " + umbral + " dB")); return; }
    var txt = T_("em.estado.picosTit", "Picos ≥ " + umbral + " dB:") + " " + picos.length + " · " +
      picos.slice(0, 6).map(function (p) { return p.t.toFixed(2) + "s"; }).join(", ");
    if (picos.length > 6) txt += "…";
    emStatus(txt);
    /* Guardar para navegación. */
    state._picos = picos;
  }

  function _nyquist() {
    var a = _audioActivo();
    var sr = a && a.buffer ? a.buffer.sampleRate : (Motor.ctx ? Motor.ctx.sampleRate : 44100);
    var nyq = sr / 2;
    emStatus("Nyquist: " + nyq.toFixed(0) + " Hz (fs=" + sr + " Hz). " +
             "Frecuencias por encima se reflejan (aliasing).");
  }

  /* ---------- Síntesis por dibujo ----------

   * El usuario dibuja una forma de onda sobre un lienzo; cada columna del
   * lienzo se convierte en una muestra (interpolando entre los puntos que ha
   * trazado). El resultado es un AudioBuffer real, que se añade como pista y
   * puede editarse, guardarse y exportarse como cualquier otro.
   *
   * No se usa un segundo sistema de audio: todo pasa por Motor.ctx y por
   * _anadirBufferComoPista, igual que los generadores de tono y ruido. */

  var _dibujoPuntos = null;   /* Float32Array con la amplitud por columna */
  var _dibujoCanvas = null;
  var _dibujoDibujando = false;

  function _abrirDibujo() {
    if (!Motor.ctx) { try { Motor.init(); } catch (e) {} }
    if (!Motor.ctx) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    /* Lienzo modal. Se crea una sola vez y se reutiliza. */
    var modal = document.getElementById("em-dibujo-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "em-dibujo-modal";
      modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.6);" +
        "display:flex;align-items:center;justify-content:center;z-index:9999;";
      modal.innerHTML =
        '<div style="background:#1b1e27;border:1px solid #323848;border-radius:8px;' +
        'padding:12px 14px;width:min(720px,92vw);">' +
        '<h3 style="margin:0 0 8px;font-size:14px;">Dibujar una forma de onda</h3>' +
        '<p class="ayuda" style="margin:0 0 8px;">Arrastra sobre el lienzo para dibujar la amplitud. ' +
        'Cada columna se convierte en una muestra.</p>' +
        '<canvas id="em-dibujo-canvas" width="640" height="200" ' +
        'style="width:100%;height:200px;background:#0b0d12;border:1px solid #323848;' +
        'border-radius:4px;cursor:crosshair;touch-action:none;"></canvas>' +
        '<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap;">' +
        '<label class="ayuda">Duración (s): <input type="number" id="em-dibujo-dur" value="1" min="0.05" max="10" step="0.05" style="width:70px;"></label>' +
        '<label class="ayuda">Frecuencia de muestreo: <select id="em-dibujo-sr"><option value="44100">44100</option><option value="22050">22050</option></select></label>' +
        '<label class="ayuda">Amplitud: <input type="range" id="em-dibujo-amp" min="0.1" max="1" step="0.05" value="0.8" style="width:90px;"></label>' +
        '<span class="ayuda" id="em-dibujo-info">0 puntos</span>' +
        '</div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;">' +
        '<button type="button" id="em-dibujo-limpiar">Limpiar</button>' +
        '<button type="button" id="em-dibujo-generar" class="primario">Generar audio</button>' +
        '<button type="button" id="em-dibujo-cerrar">Cerrar</button>' +
        '</div></div>';
      document.body.appendChild(modal);
      _dibujoCanvas = modal.querySelector("#em-dibujo-canvas");
      _dibujoPuntos = new Float32Array(_dibujoCanvas.width);
      _dibujoPuntos.fill(0);

      function posEnCanvas(ev) {
        var rect = _dibujoCanvas.getBoundingClientRect();
        var x = Math.max(0, Math.min(_dibujoCanvas.width - 1,
              Math.floor((ev.clientX - rect.left) * _dibujoCanvas.width / rect.width)));
        var y = (ev.clientY - rect.top) * _dibujoCanvas.height / rect.height;
        var amp = 1 - (y / _dibujoCanvas.height) * 2;   /* 1 arriba, -1 abajo */
        amp = Math.max(-1, Math.min(1, amp));
        return { x: x, amp: amp };
      }

      function pintar() {
        var ctx = _dibujoCanvas.getContext("2d");
        var w = _dibujoCanvas.width, h = _dibujoCanvas.height;
        ctx.fillStyle = "#0b0d12"; ctx.fillRect(0, 0, w, h);
        /* línea cero */
        ctx.strokeStyle = "#323848"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
        /* señal */
        ctx.strokeStyle = "#7c5cff"; ctx.lineWidth = 2;
        ctx.beginPath();
        for (var i = 0; i < w; i++) {
          var y = (1 - _dibujoPuntos[i]) * h / 2;
          if (i === 0) ctx.moveTo(i, y); else ctx.lineTo(i, y);
        }
        ctx.stroke();
        /* puntos marcados */
        var info = document.getElementById("em-dibujo-info");
        if (info) {
          var n = 0;
          for (var i = 0; i < w; i++) if (_dibujoPuntos[i] !== 0) n++;
          info.textContent = n + " puntos";
        }
      }

      _dibujoCanvas.addEventListener("pointerdown", function (ev) {
        _dibujoDibujando = true;
        _dibujoCanvas.setPointerCapture(ev.pointerId);
        var p = posEnCanvas(ev);
        _dibujoPuntos[p.x] = p.amp;
        pintar();
      });
      _dibujoCanvas.addEventListener("pointermove", function (ev) {
        if (!_dibujoDibujando) return;
        var p = posEnCanvas(ev);
        /* Interpolar entre la columna anterior y la actual para que un
         * trazo rápido no deje huecos. */
        var prev = null;
        for (var i = p.x - 1; i >= 0; i--) { if (_dibujoPuntos[i] !== 0) { prev = i; break; } }
        if (prev !== null && p.x - prev > 1) {
          for (var x = prev + 1; x <= p.x; x++) {
            var t = (x - prev) / (p.x - prev);
            _dibujoPuntos[x] = _dibujoPuntos[prev] + (_dibujoPuntos[p.x] - _dibujoPuntos[prev]) * t;
          }
        } else {
          _dibujoPuntos[p.x] = p.amp;
        }
        /* Suavizado: si el punto anterior es 0, se arranca desde 0. */
        if (_dibujoPuntos[p.x] === 0) _dibujoPuntos[p.x] = p.amp;
        pintar();
      });
      _dibujoCanvas.addEventListener("pointerup", function () { _dibujoDibujando = false; });
      _dibujoCanvas.addEventListener("pointerleave", function () { _dibujoDibujando = false; });

      modal.querySelector("#em-dibujo-limpiar").addEventListener("click", function () {
        _dibujoPuntos.fill(0); pintar();
      });
      modal.querySelector("#em-dibujo-cerrar").addEventListener("click", function () {
        modal.style.display = "none";
      });
      modal.querySelector("#em-dibujo-generar").addEventListener("click", function () {
        var dur = parseFloat(modal.querySelector("#em-dibujo-dur").value) || 1;
        var sr = parseInt(modal.querySelector("#em-dibujo-sr").value, 10) || 44100;
        var amp = parseFloat(modal.querySelector("#em-dibujo-amp").value) || 0.8;
        /* Contar puntos distintos de cero para saber si hay algo dibujado. */
        var nPuntos = 0;
        for (var i = 0; i < _dibujoPuntos.length; i++) if (_dibujoPuntos[i] !== 0) nPuntos++;
        if (nPuntos < 2) {
          emStatus(T_("em.estado.dibujoVacio", "Dibuja algo antes de generar."), true);
          return;
        }
        var buf = Motor.ctx.createBuffer(1, Math.ceil(dur * sr), sr);
        var ch = buf.getChannelData(0);
        var w = _dibujoPuntos.length;
        for (var i = 0; i < ch.length; i++) {
          /* Cada muestra toma la columna correspondiente, con interpolación
           * lineal entre columnas para que no haya escalones. */
          var x = (i / (ch.length - 1)) * (w - 1);
          var i0 = Math.floor(x);
          var i1 = Math.min(w - 1, i0 + 1);
          var frac = x - i0;
          var v = _dibujoPuntos[i0] + (_dibujoPuntos[i1] - _dibujoPuntos[i0]) * frac;
          ch[i] = v * amp;
        }
        /* Fade anti-clic de 5 ms. */
        var fade = Math.min(ch.length, Math.floor(sr * 0.005));
        for (var j = 0; j < fade; j++) { ch[j] *= j / fade; ch[ch.length - 1 - j] *= j / fade; }
        modal.style.display = "none";
        _anadirBufferComoPista(buf, "Dibujo");
      });
      pintar();
    }
    modal.style.display = "flex";
    /* Limpiar al abrir. */
    _dibujoPuntos.fill(0);
    var c = _dibujoCanvas.getContext("2d");
    c.fillStyle = "#0b0d12"; c.fillRect(0, 0, _dibujoCanvas.width, _dibujoCanvas.height);
  }

  /* Conectar el botón de la barra de herramientas y el menú. */
  /* El botón de la toolbar ya existe con data-tool="draw"; se reasigna
   * para abrir el diálogo en lugar de solo cambiar el cursor. */
  (function () {
    var btn = document.querySelector('[data-tool="draw"]');
    if (btn) {
      btn.onclick = function () { _abrirDibujo(); };
    }
  })();

  /* ---------- Filtros, limitador, reverb, delay, de-click ----------

   * Todos siguen el mismo patrón que la EQ y la compresión: se crea un
   * OfflineAudioContext, se monta la cadena de nodos, se renderiza y se
   * sustituye el buffer del clip activo. El original se clona antes, así
   * que la operación es destructiva pero reversible con deshacer. */

  function _procesarOffline(configurar) {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { emStatus(T_("em.estado.offlineNoDisp"), true); return; }
    var ctx = new OAC(a.buffer.numberOfChannels, a.buffer.length, a.buffer.sampleRate);
    var src = ctx.createBufferSource(); src.buffer = a.buffer;
    var salida = configurar(ctx, src, a.buffer);
    if (!salida) { emStatus(T_("em.estado.errorEq", {e: "cadena inválida"}), true); return; }
    src.connect(salida); salida.connect(ctx.destination);
    src.start(0);
    ctx.startRendering().then(function (rendered) {
      _aplicarBufferProcesado(rendered, a);
    }).catch(function (e) { emStatus(T_("em.estado.errorEq", {e: (e && e.message || e)}), true); });
    return a;
  }

  function _filtroPasoAlto() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    var fc = parseFloat(prompt(T_("em.pFrecCorte", "Frecuencia de corte (Hz):"), "1000"));
    if (isNaN(fc) || fc <= 0) return;
    var q = parseFloat(prompt(T_("em.pResonancia", "Resonancia (Q):"), "0.7"));
    if (isNaN(q) || q <= 0) q = 0.7;
    _procesarOffline(function (ctx, src) {
      var f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = fc; f.Q.value = q;
      src.connect(f); return f;
    });
    emStatus(T_("em.estado.filtroAplicado", "Filtro paso alto aplicado (" + fc + " Hz)."));
  }

  function _filtroPasoBajo() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    var fc = parseFloat(prompt(T_("em.pFrecCorte", "Frecuencia de corte (Hz):"), "1000"));
    if (isNaN(fc) || fc <= 0) return;
    var q = parseFloat(prompt(T_("em.pResonancia", "Resonancia (Q):"), "0.7"));
    if (isNaN(q) || q <= 0) q = 0.7;
    _procesarOffline(function (ctx, src) {
      var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = fc; f.Q.value = q;
      src.connect(f); return f;
    });
    emStatus(T_("em.estado.filtroAplicado", "Filtro paso bajo aplicado (" + fc + " Hz)."));
  }

  function _limitador() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    var thr = parseFloat(prompt(T_("em.pUmbral", "Umbral (dB):"), "-1"));
    if (isNaN(thr)) thr = -1;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { emStatus(T_("em.estado.offlineNoDisp"), true); return; }
    var ctx = new OAC(a.buffer.numberOfChannels, a.buffer.length, a.buffer.sampleRate);
    var src = ctx.createBufferSource(); src.buffer = a.buffer;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = thr; comp.knee.value = 0; comp.ratio.value = 20;
    comp.attack.value = 0.001; comp.release.value = 0.05;
    src.connect(comp); comp.connect(ctx.destination);
    src.start(0);
    ctx.startRendering().then(function (rendered) {
      _aplicarBufferProcesado(rendered, a);
      emStatus(T_("em.estado.limitadorAplicado", "Limitador aplicado (" + thr + " dB)."));
    }).catch(function (e) { emStatus(T_("em.estado.errorEq", {e: (e && e.message || e)}), true); });
  }

  function _reverb() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    var dur = parseFloat(prompt(T("em.colaDur", "Duración de la cola (s):"), "2"));
    if (isNaN(dur) || dur <= 0) dur = 2;
    var decay = parseFloat(prompt(T_("em.pDecaimiento", "Decaimiento:"), "2"));
    if (isNaN(decay) || decay <= 0) decay = 2;
    var wet = parseFloat(prompt(T_("em.pMezcla", "Mezcla wet (0-1):"), "0.3"));
    if (isNaN(wet)) wet = 0.3;
    if (wet < 0) wet = 0; if (wet > 1) wet = 1;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { emStatus(T_("em.estado.offlineNoDisp"), true); return; }
    var sr = a.buffer.sampleRate;
    /* Respuesta al impulso: ruido decreciente exponencialmente. */
    var irLen = Math.floor(sr * dur);
    var ir = Motor.ctx.createBuffer(2, irLen, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = ir.getChannelData(ch);
      for (var i = 0; i < irLen; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, decay);
      }
    }
    var ctx = new OAC(a.buffer.numberOfChannels, a.buffer.length, sr);
    var src = ctx.createBufferSource(); src.buffer = a.buffer;
    var conv = ctx.createConvolver(); conv.buffer = ir;
    var dry = ctx.createGain(); dry.gain.value = 1 - wet;
    var wetg = ctx.createGain(); wetg.gain.value = wet;
    src.connect(dry); dry.connect(ctx.destination);
    src.connect(conv); conv.connect(wetg); wetg.connect(ctx.destination);
    src.start(0);
    ctx.startRendering().then(function (rendered) {
      _aplicarBufferProcesado(rendered, a);
      emStatus(T_("em.estado.reverbAplicada", "Reverb aplicada."));
    }).catch(function (e) { emStatus(T_("em.estado.errorEq", {e: (e && e.message || e)}), true); });
  }

  function _delay() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    var time = parseFloat(prompt(T_("em.pDelay", "Tiempo de delay (s):"), "0.3"));
    if (isNaN(time) || time <= 0) return;
    var fb = parseFloat(prompt(T("em.retro", "Retroalimentación (0-0.9):"), "0.4"));
    if (isNaN(fb)) fb = 0.4;
    if (fb < 0) fb = 0; if (fb > 0.9) fb = 0.9;
    var wet = parseFloat(prompt(T_("em.pMezcla", "Mezcla wet (0-1):"), "0.3"));
    if (isNaN(wet)) wet = 0.3;
    if (wet < 0) wet = 0; if (wet > 1) wet = 1;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { emStatus(T_("em.estado.offlineNoDisp"), true); return; }
    var ctx = new OAC(a.buffer.numberOfChannels, a.buffer.length, a.buffer.sampleRate);
    var src = ctx.createBufferSource(); src.buffer = a.buffer;
    var delay = ctx.createDelay(5); delay.delayTime.value = time;
    var feedback = ctx.createGain(); feedback.gain.value = fb;
    var wetg = ctx.createGain(); wetg.gain.value = wet;
    var dry = ctx.createGain(); dry.gain.value = 1 - wet;
    src.connect(dry); dry.connect(ctx.destination);
    src.connect(delay); delay.connect(feedback); feedback.connect(delay);
    delay.connect(wetg); wetg.connect(ctx.destination);
    src.start(0);
    ctx.startRendering().then(function (rendered) {
      _aplicarBufferProcesado(rendered, a);
      emStatus(T_("em.estado.delayAplicado", "Delay aplicado."));
    }).catch(function (e) { emStatus(T_("em.estado.errorEq", {e: (e && e.message || e)}), true); });
  }

  function _deClick() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    /* Repara chasquidos: picos de una o pocas muestras que no pertenecen a la
     * música, rellenándolos con interpolación lineal entre las muestras buenas
     * de los lados. No toca el ataque: solo tapa el clic.
     *
     * RENDIMIENTO (y con esto se quedaba colgado): la primera versión
     * recalculaba la mediana del salto PARA CADA MUESTRA (ventana de 1024).
     * Con la canción real del usuario (172 s, estéreo, 7,6 M de muestras por
     * canal) el navegador dejaba de responder; en Node no terminaba en 300 s.
     * Ahora los saltos se calculan una sola vez y el umbral se decide POR
     * BLOQUE de 512 muestras: 172 s de estéreo se procesan en ~2 s.
     *
     * FALSOS POSITIVOS —las tres lecciones, todas medidas con la canción
     * real—, porque un detector que «arregla» música que está bien es peor
     * que no arreglar nada:
     *   1. suelo fijo (0,05): 9.398 detecciones, casi todas falsas;
     *   2. umbral por pico o salto local: los transitorios musicales (platos,
     *      arranques) siguen colándose;
     *   3. los pasajes tranquilos, donde la propia música ya salta más que el
     *      suelo: hace falta comparar con el TERRENO de alrededor.
     * El criterio que queda, y con el que se mide, es que la muestra se
     * desvíe de nivel respecto a su entorno MÁS que la mitad del pico local
     * y más que 8 veces el terreno, Y que ese desvío esté AISLADO —la señal
     * tiene que volver a su sitio dos y tres muestras más allá—. Eso es un
     * chasquido; un ataque musical no vuelve, se queda.
     * Además el arreglo se acota a huecos de 8 muestras: un clic dura una o
     * dos. Si no se encuentra una muestra buena en 8, se deja en paz: mejor
     * un clic superviviente que un trozo de música interpolado. */
    var b = _clonarBuffer(a.buffer);
    for (var ch = 0; ch < b.numberOfChannels; ch++) {
      var d = b.getChannelData(ch);
      var n = d.length;

      /* 1) los saltos, una sola vez. */
      var saltos = new Float64Array(n);
      for (var j0 = 1; j0 < n; j0++) saltos[j0] = Math.abs(d[j0] - d[j0 - 1]);

      /* 2) umbral de cada bloque (pico local y terreno), por adelantado. */
      var BLOQUE = 512, VENTANA = 1024, STRIDE = 8, HUECO_MAX = 8;
      var nBloques = Math.ceil(n / BLOQUE);
      var umbrales = new Float64Array(nBloques);
      for (var q = 0; q < nBloques; q++) {
        var ini = Math.max(3, q * BLOQUE - VENTANA / 2);
        var fin = Math.min(n - 3, q * BLOQUE + VENTANA / 2);
        var pico = 0, vals = [];
        for (var k = ini; k < fin; k += STRIDE) {
          var muestra = d[k]; if (muestra < 0) muestra = -muestra;
          if (muestra > pico) pico = muestra;
          vals.push(saltos[k]);
        }
        vals.sort(function (x, y) { return x - y; });
        var terreno = vals.length ? vals[Math.floor(vals.length / 2)] : 0.1;
        umbrales[q] = Math.max(pico * 0.5, terreno * 8, 0.03);
      }

      /* 3) detección y reparación, bloque a bloque. */
      for (var bloque = 0; bloque < n; bloque += BLOQUE) {
        var umbral = umbrales[Math.floor(bloque / BLOQUE)] || 0.05;
        var aislado = Math.max(umbral * 0.6, 0.02);
        var finBloque = Math.min(n - 3, bloque + BLOQUE);
        for (var i = Math.max(3, bloque); i < finBloque; i++) {
          /* Desvío respecto al nivel de SU alrededor (sin la muestra del
             medio): para un chasquido eso es la música que había debajo. */
          var alrededor = (d[i - 3] + d[i - 2] + d[i - 1] +
                          d[i + 1] + d[i + 2] + d[i + 3]) / 6;
          if (Math.abs(d[i] - alrededor) <= umbral) continue;
          /* Y aislado: si la señal sigue en el sitio nuevo, es música. */
          if (Math.abs(d[i + 2] - d[i - 2]) > aislado) continue;
          if (Math.abs(d[i + 3] - d[i - 3]) > aislado) continue;
          /* Relleno lineal entre la última muestra buena de la izquierda y la
             primera de la derecha, saltando el clic. Acotado a HUECO_MAX: si
             no se encuentra el terreno cerca, esto no es un clic. */
          var izq = i - 1, pasos = 0;
          while (izq > 0 && pasos < HUECO_MAX &&
                 Math.abs(d[izq] - d[izq - 1]) > umbral) { izq--; pasos++; }
          var der = i + 1; pasos = 0;
          while (der < n - 1 && pasos < HUECO_MAX &&
                 Math.abs(d[der + 1] - d[der]) > umbral) { der++; pasos++; }
          if (der > izq && der - izq <= HUECO_MAX) {
            for (var k = izq + 1; k < der; k++) {
              var t = (k - izq) / (der - izq);
              d[k] = d[izq] + (d[der] - d[izq]) * t;
            }
          }
        }
      }
    }
    _aplicarBufferProcesado(b, a);
    emStatus(T_("em.estado.declickAplicado", "De-click aplicado."));
  }

  function _deHum() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    var f0 = parseFloat(prompt(T_("em.pZumbido", "Frecuencia del zumbido (50 o 60 Hz):"), "50"));
    if (isNaN(f0) || f0 <= 0) f0 = 50;
    var prof = parseFloat(prompt(T_("em.pProfundidad", "Profundidad (dB):"), "20"));
    if (isNaN(prof) || prof <= 0) prof = 20;
    var sr = a.buffer.sampleRate;
    var nyq = sr / 2;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { emStatus(T_("em.estado.offlineNoDisp"), true); return; }
    var ctx = new OAC(a.buffer.numberOfChannels, a.buffer.length, sr);
    var src = ctx.createBufferSource(); src.buffer = a.buffer;
    /* Cadena de notch en f0 y sus armónicos hasta Nyquist. */
    var node = src;
    for (var h = 1; h * f0 < nyq; h++) {
      var notch = ctx.createBiquadFilter();
      notch.type = "notch";
      notch.frequency.value = h * f0;
      notch.Q.value = Math.max(1, prof);
      node.connect(notch);
      node = notch;
    }
    node.connect(ctx.destination);
    src.start(0);
    ctx.startRendering().then(function (rendered) {
      _aplicarBufferProcesado(rendered, a);
      emStatus(T_("em.estado.dehumAplicado", "De-hum aplicado (" + f0 + " Hz)."));
    }).catch(function (e) { emStatus(T_("em.estado.errorEq", {e: (e && e.message || e)}), true); });
  }

  function _reduccionRuido() {
    var a = _audioActivo();
    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();
    /* Perfil de ruido: se pide al usuario que seleccione un tramo de silencio
     * (o ruido puro) y se calcula su espectro medio. Luego se resta ese
     * espectro del audio completo (sustracción espectral con piso). */
    var dur = a.buffer.duration;
    var ini = parseFloat(prompt(T("em.perfilRuido", "Inicio del perfil de ruido (s):"), "0"));
    var fin = parseFloat(prompt(T_("em.pFinRuido", "Fin del perfil de ruido (s):"), "0.5"));
    if (isNaN(ini) || isNaN(fin) || fin <= ini) {
      emStatus(T_("em.estado.errorEq", {e: "rango de perfil inválido"}), true); return;
    }
    ini = Math.max(0, Math.min(dur, ini));
    fin = Math.max(0, Math.min(dur, fin));
    var amount = parseFloat(prompt(T("em.cantReduccion", "Cantidad de reducción (0-1):"), "0.8"));
    if (isNaN(amount)) amount = 0.8;
    if (amount < 0) amount = 0; if (amount > 1) amount = 1;
    var piso = parseFloat(prompt(T_("em.pPiso", "Piso espectral (0-0.1):"), "0.02"));
    if (isNaN(piso)) piso = 0.02;

    var buf = a.buffer;
    var sr = buf.sampleRate;
    var nCh = buf.numberOfChannels;
    var n = buf.length;
    /* Tamaño de ventana FFT. */
    var N = 2048;
    var hop = N / 4;
    var numFrames = Math.floor((n - N) / hop) + 1;

    /* Calcular el perfil de ruido: media de magnitudes por bin. */
    var perfil = new Float32Array(N / 2 + 1);
    var framesPerfil = 0;
    var iniFrame = Math.floor(ini * sr / hop);
    var finFrame = Math.floor(fin * sr / hop);
    if (finFrame <= iniFrame) finFrame = iniFrame + 1;

    /* FFT radix-2 (reutiliza la del espectro). */
    function fft(re, im) {
      var nn = re.length;
      for (var i = 1, j = 0; i < nn; i++) {
        var bit = nn >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
      }
      for (var len = 2; len <= nn; len <<= 1) {
        var ang = -2 * Math.PI / len;
        var wRe = Math.cos(ang), wIm = Math.sin(ang);
        for (var i = 0; i < nn; i += len) {
          var wr = 1, wi = 0;
          for (var j = 0; j < len / 2; j++) {
            var uRe = re[i + j], uIm = im[i + j];
            var vRe = re[i + j + len / 2] * wr - im[i + j + len / 2] * wi;
            var vIm = re[i + j + len / 2] * wi + im[i + j + len / 2] * wr;
            re[i + j] = uRe + vRe; im[i + j] = uIm + vIm;
            re[i + j + len / 2] = uRe - vRe; im[i + j + len / 2] = uIm - vIm;
            var nwr = wr * wRe - wi * wIm;
            wi = wr * wIm + wi * wRe;
            wr = nwr;
          }
        }
      }
    }

    function ifft(re, im) {
      var nn = re.length;
      /* Conjugado. */
      for (var i = 0; i < nn; i++) im[i] = -im[i];
      fft(re, im);
      for (var i = 0; i < nn; i++) { re[i] /= nn; im[i] = -im[i] / nn; }
    }

    /* Calcular perfil de ruido. */
    var ventana = new Float32Array(N);
    for (var i = 0; i < N; i++) ventana[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));

    for (var fr = iniFrame; fr < finFrame; fr++) {
      var offset = fr * hop;
      if (offset + N > n) break;
      for (var ch = 0; ch < nCh; ch++) {
        var data = buf.getChannelData(ch);
        var re = new Float32Array(N), im = new Float32Array(N);
        for (var i = 0; i < N; i++) { re[i] = data[offset + i] * ventana[i]; im[i] = 0; }
        fft(re, im);
        for (var i = 0; i <= N / 2; i++) {
          var mag = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
          perfil[i] += mag;
        }
      }
      framesPerfil++;
    }
    if (framesPerfil === 0) { emStatus(T_("em.estado.errorEq", {e: "perfil vacío"}), true); return; }
    for (var i = 0; i <= N / 2; i++) perfil[i] /= framesPerfil;

    /* Procesar cada frame del audio completo. */
    var salida = [];
    for (var ch = 0; ch < nCh; ch++) {
      var data = buf.getChannelData(ch);
      var out = new Float32Array(n);
      var norm = new Float32Array(n);
      var peso = new Float32Array(n);
      for (var fr = 0; fr < numFrames; fr++) {
        var offset = fr * hop;
        if (offset + N > n) break;
        var re = new Float32Array(N), im = new Float32Array(N);
        for (var i = 0; i < N; i++) { re[i] = data[offset + i] * ventana[i]; im[i] = 0; }
        fft(re, im);
        /* Magnitudes y fases. */
        var mags = new Float32Array(N / 2 + 1);
        var phases = new Float32Array(N / 2 + 1);
        for (var i = 0; i <= N / 2; i++) {
          mags[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
          phases[i] = Math.atan2(im[i], re[i]);
        }
        /* Sustracción espectral. */
        for (var i = 0; i <= N / 2; i++) {
          var limpia = mags[i] - amount * perfil[i];
          if (limpia < piso * perfil[i]) limpia = piso * perfil[i];
          mags[i] = limpia;
        }
        /* Reconstruir espectro completo (simétrico). */
        var re2 = new Float32Array(N), im2 = new Float32Array(N);
        for (var i = 0; i <= N / 2; i++) {
          re2[i] = mags[i] * Math.cos(phases[i]);
          im2[i] = mags[i] * Math.sin(phases[i]);
        }
        for (var i = N / 2 + 1; i < N; i++) {
          re2[i] = re2[N - i];
          im2[i] = -im2[N - i];
        }
        ifft(re2, im2);
        /* Ventana de síntesis y solapamiento (OLA). */
        for (var i = 0; i < N; i++) {
          out[offset + i] += re2[i] * ventana[i];
          peso[offset + i] += ventana[i] * ventana[i];
        }
      }
      /* Normalizar por el peso de solapamiento. */
      for (var i = 0; i < n; i++) {
        if (peso[i] > 1e-8) out[i] /= peso[i];
        else out[i] = data[i];
      }
      salida.push(out);
    }

    var b = _clonarBuffer(a.buffer);
    for (var ch = 0; ch < nCh; ch++) {
      var d = b.getChannelData(ch);
      var o = salida[ch];
      for (var i = 0; i < n; i++) d[i] = o[i];
    }
    _aplicarBufferProcesado(b, a);
    emStatus(T_("em.estado.ruidoReduccion", "Reducción de ruido aplicada."));
  }

  function _analizarAudio(){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    var peak=0, rmsAcc=0, n=0;

    for (var ch=0; ch<a.buffer.numberOfChannels; ch++){

      var d = a.buffer.getChannelData(ch);

      for (var i=0;i<d.length;i++){ var v=d[i]; var av=Math.abs(v); if(av>peak) peak=av; rmsAcc+=v*v; n++; }

    }

    var rms = Math.sqrt(rmsAcc/Math.max(1,n));

    var dur = a.buffer.duration;

    emStatus(T_("em.estado.medida", {d: dur.toFixed(2), p: peak.toFixed(4), db: (20*Math.log10(Math.max(peak,1e-9))).toFixed(1), r: rms.toFixed(4)}));

  }

  function _fundidoLogico(lado){

    fundido(lado);

  }

  function _borrarClipActivo(){

    if (!state.comp || !state.selectedTrack) { emStatus(T_("em.estado.sinPistaSel"), true); return; }

    pushHist();

    var p = state.comp.pistas.filter(function(x){return x.id===state.selectedTrack;})[0];

    if (!p) return;

    // borrar el clip que contiene el cursor

    var cur = state.comp.cursor||0;

    var idx = -1;

    (p.clips||[]).forEach(function(c,i){ if (cur>=c.posicion && cur<=M.clipFin(c)) idx=i; });

    if (idx<0 && (p.clips||[]).length) idx = (p.clips||[]).length-1;

    if (idx>=0){ p.clips.splice(idx,1); renderAll(); emStatus(T_("em.estado.clipEliminado")); }

    else emStatus(T_("em.estado.sinClipBorrar"));

  }





  // ---------- Monitor de entrada (bloque 4) ----------

  var _micStream = null, _micCtx = null, _micAnalyser = null, _micRaf = null;

  function _micActualizarNivel(){

    if (!_micAnalyser) return;

    var arr = new Uint8Array(_micAnalyser.frequencyBinCount);

    _micAnalyser.getByteTimeDomainData(arr);

    var peak = 0;

    for (var i=0;i<arr.length;i++){ var v = Math.abs((arr[i]-128)/128); if (v>peak) peak=v; }

    var pct = Math.min(100, peak*100*1.6);

    var el = $("em-vu-l");

    if (el) el.style.width = pct + "%";

    var el2 = $("em-vu-r");

    if (el2) el2.style.width = (pct*0.95) + "%";

    var st = $("em-mic-estado");

    if (st) st.textContent = "Monitor: " + (20*Math.log10(Math.max(peak,1e-6))).toFixed(1) + " dB";

    _micRaf = requestAnimationFrame(_micActualizarNivel);

  }

  var _recStream=null, _recorder=null, _recChunks=[];

  function _grabarToggle(){

    if (_recorder && _recorder.state === "recording"){ _recorder.stop(); return; }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ emStatus(T_("em.estado.microNoSoportado"), true); return; }

    navigator.mediaDevices.getUserMedia({audio:true}).then(function(stream){

      _recStream = stream; _recChunks = [];

      var rec = new MediaRecorder(stream);

      _recorder = rec;

      rec.ondataavailable = function(e){ if (e.data && e.data.size) _recChunks.push(e.data); };

      rec.onstop = function(){

        stream.getTracks().forEach(function(t){ t.stop(); });

        var blob = new Blob(_recChunks, {type: rec.mimeType || "audio/webm"});

        blob.arrayBuffer().then(function(buf){

          ensureCtx();

          Motor.ctx.decodeAudioData(buf.slice(0)).then(function(audioBuf){

            pushHist();

            var aid = genId();

            state.audios[aid] = {id:aid, nombre:"Grabación "+new Date().toLocaleTimeString(), origen:"mic", buffer:audioBuf, peaks:audioPeaks(audioBuf)};

            var pista = M.nuevaPista(genId(), "Grabación "+(state.comp.pistas.length+1));

            pista.audioId = aid;

            pista.clips.push(M.nuevoClip(genId(), aid, 0, audioBuf.duration, 0));

            state.comp.pistas.push(pista);

            state.selectedTrack = pista.id;

            renderAll();

            emStatus(T_("em.estado.grabado", {d: audioBuf.duration.toFixed(1)}));

          }).catch(function(e){ emStatus(T_("em.estado.noDecodificarGrab"), true); });

        }).catch(function(e){ emStatus(T_("em.estado.errorLeyendoGrab"), true); });

        _recorder = null;

      };

      rec.start();

      emStatus(T_("em.estado.grabando"));

    }).catch(function(e){ emStatus(T_("em.estado.errorAbrirMicro", {e: (e&&e.message||e)}), true); });

  }

  function _micToggle(){

    if (_micStream){ _micStream.getTracks().forEach(function(t){t.stop();}); _micStream=null; if(_micRaf) cancelAnimationFrame(_micRaf); _micRaf=null; _micAnalyser=null; if(_micCtx) _micCtx.close(); _micCtx=null; var st=$("em-mic-estado"); if(st) st.textContent=T_("em.monitorApagado","Monitor apagado"); emStatus(T_("em.monitorOff","Monitor de micrófono apagado")); return; }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ emStatus(T_("em.estado.microNoSoportado"), true); return; }

    navigator.mediaDevices.getUserMedia({audio:true}).then(function(stream){

      _micStream = stream;

      _micCtx = new (window.AudioContext||window.webkitAudioContext)();

      _micAnalyser = _micCtx.createAnalyser();

      _micAnalyser.fftSize = 512;

      var src = _micCtx.createMediaStreamSource(stream);

      src.connect(_micAnalyser);

      _micActualizarNivel();

      emStatus(T_("em.estado.monitorActivo"));

    }).catch(function(e){ emStatus(T_("em.estado.errorAbrirMicro", {e: (e&&e.message||e)}), true); });

  }

  // boton mic fuera de wireEvents (delegación simple)



  function _aplicarEQ(){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();

    var bass = parseFloat(prompt(T_("em.pBajos", "Bajos (dB):"),"0"));

    var mid = parseFloat(prompt(T_("em.pMedios", "Medios (dB):"),"0"));

    var treb = parseFloat(prompt(T_("em.pAgudos", "Agudos (dB):"),"0"));

    if (isNaN(bass)||isNaN(mid)||isNaN(treb)) return;

    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

    if (!OAC){ emStatus(T_("em.estado.offlineNoDisp"), true); return; }

    var ctx = new OAC(a.buffer.numberOfChannels, a.buffer.length, a.buffer.sampleRate);

    var src = ctx.createBufferSource(); src.buffer = a.buffer;

    var low = ctx.createBiquadFilter(); low.type="lowshelf"; low.frequency.value=250; low.gain.value=bass;

    var midf = ctx.createBiquadFilter(); midf.type="peaking"; midf.frequency.value=1000; midf.Q.value=1; midf.gain.value=mid;

    var high = ctx.createBiquadFilter(); high.type="highshelf"; high.frequency.value=4000; high.gain.value=treb;

    src.connect(low); low.connect(midf); midf.connect(high); high.connect(ctx.destination);

    src.start(0);

    ctx.startRendering().then(function(rendered){

      _aplicarBufferProcesado(rendered, a);

      emStatus(T_("em.estado.eqAplicada"));

    }).catch(function(e){ emStatus(T_("em.estado.errorEq", {e: (e&&e.message||e)}), true); });

  }



  function _aplicarCompresion(){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }
    pushHist();

    var thr = parseFloat(prompt(T_("em.pThreshold", "Threshold (dB):"),"-20"));

    var ratio = parseFloat(prompt(T_("em.pRatio", "Ratio (1-20):"),"4"));

    var att = parseFloat(prompt(T_("em.pAttack", "Attack (s):"),"0.003"));

    var rel = parseFloat(prompt(T_("em.pRelease", "Release (s):"),"0.25"));

    if (isNaN(thr)||isNaN(ratio)||isNaN(att)||isNaN(rel)) return;

    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

    if (!OAC){ emStatus(T_("em.estado.offlineNoDisp"), true); return; }

    var ctx = new OAC(a.buffer.numberOfChannels, a.buffer.length, a.buffer.sampleRate);

    var src = ctx.createBufferSource(); src.buffer = a.buffer;

    var comp = ctx.createDynamicsCompressor();

    comp.threshold.value = thr; comp.knee.value = 30; comp.ratio.value = ratio;

    comp.attack.value = att; comp.release.value = rel;

    src.connect(comp); comp.connect(ctx.destination); src.start(0);

    ctx.startRendering().then(function(rendered){

      _aplicarBufferProcesado(rendered, a);

      emStatus(T_("em.estado.compresionAplicada"));

    }).catch(function(e){ emStatus(T_("em.estado.errorCompresion", {e: (e&&e.message||e)}), true); });

  }



  function _renderTempo(factor){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

    if (!OAC){ emStatus(T_("em.estado.offlineNoDisp"), true); return; }

    var sr = a.buffer.sampleRate;

    var dur = a.buffer.duration / factor;

    var frames = Math.max(1, Math.ceil(dur*sr));

    var ctx = new OAC(a.buffer.numberOfChannels, frames, sr);

    var src = ctx.createBufferSource(); src.buffer = a.buffer; src.playbackRate.value = factor;

    src.connect(ctx.destination); src.start(0);

    ctx.startRendering().then(function(rendered){

      _aplicarBufferProcesado(rendered, a);

      emStatus(T_("em.estado.tempoAplicado", {f: factor.toFixed(2)}));

    }).catch(function(e){ emStatus(T_("em.estado.errorTempo", {e: (e&&e.message||e)}), true); });

  }

  function _cambiarTempo(){

    var v = parseFloat(prompt(T_("em.pTempo", "Factor de tempo (1.0 = igual):"), "1.1"));

    if (isNaN(v) || v<=0) return;
    pushHist();

    _renderTempo(v);

  }

  function _cambiarTono(){

    var st = parseFloat(prompt(T_("em.pSemitonos", "Semitonos (+/-):"), "2"));

    if (isNaN(st)) return;
    pushHist();

    var f = Math.pow(2, st/12);

    _renderTempo(f);

  }

  // FFT radix-2 (in-place)

  function _fft(re, im){

    var n = re.length;

    // bit reversal

    for (var i=1,j=0;i<n;i++){

      var bit = n>>1;

      for (; j&bit; bit>>=1) j ^= bit;

      j ^= bit;

      if (i<j){ var t=re[i];re[i]=re[j];re[j]=t; t=im[i];im[i]=im[j];im[j]=t; }

    }

    for (var len=2; len<=n; len<<=1){

      var ang = -2*Math.PI/len;

      var wpr=Math.cos(ang), wpi=Math.sin(ang);

      for (var i=0;i<n;i+=len){

        var wr=1,wi=0;

        for (var j=0;j<len/2;j++){

          var u0=re[i+j], u1=im[i+j];

          var vr=re[i+j+len/2]*wr - im[i+j+len/2]*wi;

          var vi=re[i+j+len/2]*wi + im[i+j+len/2]*wr;

          re[i+j]=u0+vr; im[i+j]=u1+vi;

          re[i+j+len/2]=u0-vr; im[i+j+len/2]=u1-vi;

          var nwr=wr*wpr - wi*wpi; wi=wr*wpi + wi*wpr; wr=nwr;

        }

      }

    }

  }

  function _espectro(){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    var N = 2048;

    var data = a.buffer.getChannelData(0);

    var start = Math.max(0, Math.floor(data.length/2) - N/2);

    var re = new Float32Array(N), im = new Float32Array(N);

    for (var i=0;i<N;i++){

      var win = 0.5 - 0.5*Math.cos(2*Math.PI*i/(N-1)); // Hann

      var s = (start+i < data.length) ? data[start+i] : 0;

      re[i] = s*win;

    }

    _fft(re, im);

    var mags = new Float32Array(N/2);

    var peak=0, peakBin=0;

    for (var i=0;i<N/2;i++){

      var m = Math.sqrt(re[i]*re[i]+im[i]*im[i])/(N/2);

      mags[i]=m; if (m>peak){peak=m;peakBin=i;}

    }

    var sr = a.buffer.sampleRate;

    var freq = peakBin*sr/N;

    var db = 20*Math.log10(Math.max(peak,1e-9));

    // modal simple con canvas

    var wrap = document.createElement("div");

    wrap.style.cssText = "position:fixed;right:18px;bottom:18px;background:#c0c0c0;border:2px outset #fff;padding:6px;z-index:9999;font-family:Tahoma;font-size:10px;";

    var title = document.createElement("div"); title.textContent = "Espectro (centro)"; title.style.fontWeight="bold";

    var canvas = document.createElement("canvas"); canvas.width=360; canvas.height=120;

    var ctxc = canvas.getContext("2d");

    ctxc.fillStyle="#000"; ctxc.fillRect(0,0,canvas.width,canvas.height);

    var barW = canvas.width/(mags.length);

    // draw only up to Nyquist/4 for readability

    var bins = Math.min(mags.length, 256);

    var slice = Array.prototype.slice.call(mags, 0, bins);

    var mx = 0; for (var si=0; si<slice.length; si++) if (slice[si]>mx) mx=slice[si];

    var scale = (canvas.height-4)/Math.max(1e-9, mx);

    for (var b=0;b<bins;b++){

      var h = mags[b]*scale*0.8;

      ctxc.fillStyle = "#00ff00";

      ctxc.fillRect(b*(canvas.width/bins), canvas.height-h, (canvas.width/bins)-1, h);

    }

    var info = document.createElement("div"); info.textContent = "Pico: "+freq.toFixed(1)+" Hz  ("+db.toFixed(1)+" dB)";

    var close = document.createElement("button"); close.textContent="Cerrar";

    close.onclick = function(){ wrap.remove(); };

    wrap.appendChild(title); wrap.appendChild(canvas); wrap.appendChild(info); wrap.appendChild(close);

    document.body.appendChild(wrap);

    emStatus(T_("em.estado.picoEspectral", {f: freq.toFixed(1)}));

  }



  function _detectarBPM(){

    var a = _audioActivo();

    if (!a || !a.buffer){ emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    if (!window.MDS || !MDS.motores || !MDS.motores.analisis){ emStatus(T_("em.estado.motorAnalisisNoDisp"), true); return; }

    emStatus(T_("em.estado.detectandoBpm"));

    var blob = window.MDS.audioAWav(a.buffer);

    blob.arrayBuffer().then(function(buf){

      MDS.motores.analisis.analizar(buf).then(function(res){

        var v = (res && res.bpm && (res.bpm.valor || res.bpm)) || 0;

        /* Antes aquí solo se ENSEÑABA el número por la barra de estado y la
           composición se quedaba con el BPM de antes: el usuario leía «128» y
           toda la rejilla, los marcadores y los cálculos seguían medidos en
           120. Detectar para no aplicar es peor que no detectar.
           Ahora se aplica de verdad, con historial para poder volver atrás. */
        if (!state.comp) return;
        if (typeof v !== "number" || !v || v < 20 || v > 300) {
          emStatus(T_("em.estado.bpmDetectado",
                      {v: (typeof v === "number" ? v.toFixed(1) : v)})
                   + " · " + T_("em.estado.fueraDeRangoNoAplicado",
                                "fuera de rango (20-300), no se aplica"), true);
          return;
        }
        var aplicado = Math.round(v * 10) / 10;
        pushHist();
        state.comp.bpm = aplicado;
        state.comp.bpmConfirmado = true;
        sincronizarBpmUI();
        renderAll();
        emStatus(T_("em.estado.bpmDetectadoAplicado",
                    {v: aplicado.toFixed(1)}));

      }).catch(function(e){ emStatus(T_("em.estado.errorAnalisis", {e: (e&&e.message||e)}), true); });

    }).catch(function(e){ emStatus(T_("em.estado.errorConvirtiendo"), true); });

  }

  /* cerrarPista(pid) — elimina la pista del EDITOR (panel, onda, clips y
   * estados asociados). NO toca el archivo original: ni de la Biblioteca ni
   * el local; el audio sigue en state.audios (y en su origen) por si se
   * deshace (Ctrl+Z restaura la pista). */
  // ---------- Pista duplicada (menú Pistas) ----------

  /* duplicarPista() — clona la pista seleccionada con clips nuevos y los
   * MISMOS audios (un AudioBuffer no se copia: se comparte, como al
   * guardar). La copia queda justo debajo y seleccionada. */
  function duplicarPista() {

    if (!state.comp) return;

    var idx = state.comp.pistas.map(function (p) { return p.id; }).indexOf(state.selectedTrack);

    if (idx < 0) { emStatus(T_("em.sinPista", "No hay pista seleccionada"), true); return; }

    pushHist();

    var orig = state.comp.pistas[idx];

    var copia = {

      id: genId(), nombre: orig.nombre + " (copia)", audioId: orig.audioId,

      volumen: orig.volumen, pan: orig.pan, silencio: orig.silencio,

      solo: orig.solo, altura: orig.altura,

      automatizacion: (orig.automatizacion || []).map(function (a) { return { t: a.t, g: a.g }; }),

      clips: (orig.clips || []).map(function (c) {

        return { id: genId(), audioId: c.audioId, inicio: c.inicio,

                 duracion: c.duracion, posicion: c.posicion,

                 fundidoE: c.fundidoE, fundidoS: c.fundidoS,

                 volumen: c.volumen, velocidad: c.velocidad,

                 envolvente: (c.envolvente || []).map(function (e) { return { t: e.t, g: e.g }; }),

                 silenciado: !!c.silenciado };

      })

    };

    state.comp.pistas.splice(idx + 1, 0, copia);

    state.selectedTrack = copia.id;

    renderAll();

    emStatus(T_("em.pista.duplicada", "Pista duplicada"));

  }



  // ---------- Generadores reales (menú Generar) ----------

  function _generarNuevo(buf, nombre) {

    ensureCtx();

    anadirAudioAEditor(buf, nombre, "generado");

    fitView();

    renderAll();

    emStatus(T_("em.gen.generado", "Generado: ") + nombre);

  }

  function _genCtxOffline(d) {

    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

    if (!OAC) return null;

    ensureCtx();

    var sr = (Motor.ctx && Motor.ctx.sampleRate) || 44100;

    return new OAC(1, Math.max(1, Math.ceil(d * sr)), sr);

  }

  /* Tono senoidal real (oscilador en un OfflineAudioContext). */
  function _generarTono() {

    var f = parseFloat(prompt(T_("em.gen.frecuencia", "Frecuencia (Hz):"), "440"));

    if (isNaN(f) || f <= 0) return;

    var d = parseFloat(prompt(T_("em.gen.duracion", "Duración (s):"), "2"));

    if (isNaN(d) || d <= 0) return;

    var ctx = _genCtxOffline(d);

    if (!ctx) { emStatus(T_("em.estado.offlineNoDisp"), true); return; }

    var osc = ctx.createOscillator();

    osc.frequency.value = f;

    osc.connect(ctx.destination); osc.start(0); osc.stop(d);

    ctx.startRendering().then(function (buf) { _generarNuevo(buf, "Tono " + f + " Hz"); })

      .catch(function (e) { emStatus(T_("em.estado.errorGenerandoTono", {e: (e && e.message || e)}), true); });

  }

  /* Barrido senoidal (de f1 a f2, exponencial, como el «Chirp» de Audacity). */
  function _generarBarrido() {

    var f1 = parseFloat(prompt(T_("em.gen.frecInicio", "Frecuencia inicial (Hz):"), "100"));

    var f2 = parseFloat(prompt(T_("em.gen.frecFin", "Frecuencia final (Hz):"), "2000"));

    var d = parseFloat(prompt(T_("em.gen.duracion", "Duración (s):"), "3"));

    if (isNaN(f1) || isNaN(f2) || isNaN(d) || f1 <= 0 || f2 <= 0 || d <= 0) return;

    var ctx = _genCtxOffline(d);

    if (!ctx) { emStatus(T_("em.estado.offlineNoDisp"), true); return; }

    var osc = ctx.createOscillator();

    osc.frequency.setValueAtTime(f1, 0);

    osc.frequency.exponentialRampToValueAtTime(f2, d);

    osc.connect(ctx.destination); osc.start(0); osc.stop(d);

    ctx.startRendering().then(function (buf) { _generarNuevo(buf, "Barrido " + f1 + "-" + f2 + " Hz"); })

      .catch(function (e) { emStatus(T_("em.estado.errorGenerandoBarrido", {e: (e && e.message || e)}), true); });

  }

  /* Ruido blanco: muestras aleatorias reales en un AudioBuffer. */
  function _generarRuido() {

    var d = parseFloat(prompt(T_("em.gen.duracion", "Duración (s):"), "2"));

    if (isNaN(d) || d <= 0) return;

    ensureCtx();

    var sr = (Motor.ctx && Motor.ctx.sampleRate) || 44100;

    var buf = Motor.ctx.createBuffer(1, Math.max(1, Math.ceil(d * sr)), sr);

    var datos = buf.getChannelData(0);

    for (var i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;

    _generarNuevo(buf, "Ruido " + d + " s");

  }

  /* Silencio: un AudioBuffer de ceros (crearBuffer ya devuelve ceros). */
  function _generarSilencio() {

    var d = parseFloat(prompt(T_("em.gen.duracion", "Duración (s):"), "1"));

    if (isNaN(d) || d <= 0) return;

    ensureCtx();

    var sr = (Motor.ctx && Motor.ctx.sampleRate) || 44100;

    _generarNuevo(Motor.ctx.createBuffer(1, Math.max(1, Math.ceil(d * sr)), sr), "Silencio " + d + " s");

  }

  /* Encontrar picos reales: muestras por encima de un umbral, con
   * separación mínima, devueltas como tiempos. */
  function _encontrarPicos() {

    var a = _audioActivo();

    if (!a || !a.buffer) { emStatus(T_("em.estado.sinAudioActivo"), true); return; }

    var d = a.buffer.getChannelData(0);

    var umbral = 0.5;   // -6 dBFS

    var minDist = Math.floor(a.buffer.sampleRate * 0.1);

    var picos = [], ult = -minDist, tope = 20;

    for (var i = 0; i < d.length && picos.length < tope; i++) {

      if (Math.abs(d[i]) >= umbral && i - ult >= minDist) { picos.push(i / a.buffer.sampleRate); ult = i; }

    }

    if (!picos.length) { emStatus(T_("em.picos.sin", "Sin picos por encima de -6 dB")); return; }

    emStatus((picos.length >= tope ? tope + "+" : String(picos.length)) + " " +

      T_("em.picos.tit", "picos ≥ -6 dB:") + " " +

      picos.slice(0, 8).map(function (t) { return t.toFixed(2) + " s"; }).join(", "));

  }



  // ---------- Exportación MP3 (lamejs, codificador YA incluido en el repo) ----------

  /* lame.min.js está en js/motores/ desde hace tiempo pero sin usar: se
   * carga bajo demanda al exportar, sin añadir ninguna dependencia nueva. */
  function cargarLame() {

    if (window.lamejs && window.lamejs.Mp3Encoder) return Promise.resolve();

    if (cargarLame._p) return cargarLame._p;

    cargarLame._p = new Promise(function (resolve, reject) {

      var s = document.createElement("script");

      s.src = "js/motores/lame.min.js";

      s.onload = function () {

        if (window.lamejs && window.lamejs.Mp3Encoder) resolve();

        else { cargarLame._p = null; reject(new Error(T("em.sinLame", "codificador MP3 no disponible"))); }

      };

      s.onerror = function () { cargarLame._p = null; reject(new Error("no se pudo cargar lame.min.js")); };

      document.head.appendChild(s);

    });

    return cargarLame._p;

  }

  function _aInt16(flotante) {

    var salida = new Int16Array(flotante.length);

    for (var i = 0; i < flotante.length; i++) {

      var v = Math.max(-1, Math.min(1, flotante[i]));

      salida[i] = v < 0 ? v * 0x8000 : v * 0x7FFF;

    }

    return salida;

  }

  /* Codifica a MP3 cediendo el hilo cada 64 bloques de 1152 muestras: así el
     navegador no se queda congelado 8-10 s («página no responde»). El audio
     resultante es idéntico; solo se reparte el trabajo en trozos. */
  function _codificarMp3(buf) {

    var canales = Math.min(2, buf.numberOfChannels);

    var enc;

    try { enc = new window.lamejs.Mp3Encoder(canales, buf.sampleRate, 192); }

    catch (e) {

      return Promise.reject(new Error(T_("em.freqNo",
        { f: buf.sampleRate }, "frecuencia no soportada ({f} Hz)")));

    }

    var l = _aInt16(buf.getChannelData(0));

    var r = canales > 1 ? _aInt16(buf.getChannelData(1)) : null;

    var trozos = [], tam = 1152, i = 0;

    function paso() {

      var hasta = Math.min(i + tam * 64, l.length);

      for (; i < hasta; i += tam) {

        var bl = l.subarray(i, i + tam);

        var mp3 = r ? enc.encodeBuffer(bl, r.subarray(i, i + tam)) : enc.encodeBuffer(bl);

        if (mp3.length) trozos.push(new Uint8Array(mp3));

      }

      if (i < l.length) {

        return new Promise(function (res) { setTimeout(res, 0); }).then(paso);

      }

      var fin = enc.flush();

      if (fin.length) trozos.push(new Uint8Array(fin));

      return Promise.resolve(new Blob(trozos, { type: "audio/mpeg" }));

    }

    return paso();

  }

  /* exportarMp3() — mezcla REAL a MP3 192 kbps (máx. 2 canales) con
   * OfflineAudioContext + lamejs. La exportación WAV sigue intacta. */
  function exportarMp3() {

    if (!state.comp) return;

    if (_exportando) {
      emStatus(T_("em.export.enCurso", "Ya hay una exportación en curso…"));
      return;
    }
    _exportando = true;
    var _nombreMp3 = nombreCompMostrar(state.comp.nombre || "mezcla") + ".mp3";
    emStatus(T_("em.mp3.preparando", "Exportando a MP3…"));

    /* Elegir el destino ANTES de codificar: el selector de carpeta necesita un
       gesto reciente del usuario. Si codificamos primero (6-10 s en Mac), el
       gesto caduca y el navegador baja directo sin dejar elegir. */
    var _pedirDestino = (window.MDS && window.MDS.prepararGuardado)
      ? window.MDS.prepararGuardado(_nombreMp3)
      : Promise.resolve("tiempo-real");

    _pedirDestino.then(function (dest) {
      if (dest === null) {
        _exportando = false;
        emStatus(T_("em.export.cancelado", "Exportación cancelada."));
        return;
      }
      return Motor.renderizar(state.comp, state.audios).then(function (buf) {
        if (!buf) { _exportando = false; emStatus(T_("em.estado.noSePudoExportar"), true); return; }
        return cargarLame().then(function () {
          return _codificarMp3(buf);
        }).then(function (blob) {
          return window.MDS.escribirEn(dest, blob, _nombreMp3).then(function () {
            _exportando = false;
            emStatus(T_("em.estado.exportadoMp3", {d: buf.duration.toFixed(1), k: Math.round(blob.size / 1024)}));
          });
        });
      });
    }).catch(function (e) {
      _exportando = false;
      var msg = (e && e.message) || String(e);
      if (/lame|codificador|Mp3Encoder/i.test(msg)) {
        emStatus(T_("em.mp3.sinCodificador",
          "No se ha podido cargar el codificador de MP3. Puedes exportar la "
          + "misma mezcla en WAV, que no necesita codificador."), true);
      } else {
        emStatus(T_("em.exportarError","Error al exportar: ") + msg, true);
      }
    });

  }




  // ---------- Medidores VU: escala real + medición real ----------

  /* Escala de decibelios sobre las barras: refs reales (0 dB = nivel de
   * referencia) mapeadas con la MISMA ley que la barra (pico·100·1.6 %). */
  function dibujarEscalaVU() {

    var canvas = $("em-vu-escala");

    if (!canvas) return;

    var dpr = window.devicePixelRatio || 1;

    var w = canvas.clientWidth || 120, h = 12;

    canvas.width = Math.max(1, w * dpr); canvas.height = h * dpr;

    canvas.style.width = w + "px"; canvas.style.height = h + "px";

    var ctx = canvas.getContext("2d");

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = varCSS('--panel-bg', '#e6e9f1'); ctx.fillRect(0, 0, w, h);

    ctx.font = "8px Tahoma";

    [0, -6, -20, -54].forEach(function (db) {

      var amp = Math.pow(10, db / 20);

      var pct = Math.min(100, amp * 100 * 1.6);

      var x = Math.round(w * pct / 100) + 0.5;

      ctx.strokeStyle = "#2b3358"; ctx.beginPath(); ctx.moveTo(x, 3); ctx.lineTo(x, h); ctx.stroke();

      ctx.fillStyle = "#a3aecb";

      var tx = db === 0 ? x - 9 : x + 1;

      ctx.fillText(db === 0 ? "0" : String(db), Math.max(0, Math.min(w - 11, tx)), 9);

    });

  }

  /* Nivel de reproducción REAL: un analizador enganchado al bus maestro
   * (solo mientras suena). No hay actividad simulada: sin señal, las
   * barras se quedan a cero. */
  var _vuPlayback = null, _vuRaf = null;

  function _vuPonerNivel(l, r) {

    var el = $("em-vu-l"); if (el) el.style.width = Math.min(100, l * 100 * 1.6) + "%";

    var el2 = $("em-vu-r"); if (el2) el2.style.width = Math.min(100, r * 100 * 1.6) + "%";

  }

  function _vuEnganchar() {

    try {

      if (!Motor.ctx || Motor.ctx.state === "closed" || !Motor.maestro) return;

      if (!_vuPlayback || _vuPlayback.ctx !== Motor.ctx) {

        var an = Motor.ctx.createAnalyser();

        an.fftSize = 512;

        _vuPlayback = { ctx: Motor.ctx, analyser: an, data: new Uint8Array(an.frequencyBinCount) };

        Motor.maestro.connect(an);

      }

      _vuPintar();

    } catch (e) { /* sin analizador: los medidores se quedan a cero */ }

  }

  function _vuPintar() {

    if (!_vuPlayback) return;

    if (!state.playing) { _vuDetener(); return; }

    var an = _vuPlayback.analyser;

    an.getByteTimeDomainData(_vuPlayback.data);

    var peak = 0;

    for (var i = 0; i < _vuPlayback.data.length; i++) {

      var v = Math.abs((_vuPlayback.data[i] - 128) / 128);

      if (v > peak) peak = v;

    }

    _vuPonerNivel(peak, peak * 0.95);

    _vuRaf = requestAnimationFrame(_vuPintar);

  }

  function _vuDetener() {

    if (_vuRaf) cancelAnimationFrame(_vuRaf);

    _vuRaf = null;

    _vuPonerNivel(0, 0);

  }



  // ---------- Iconos de barra (SVG en línea, al estilo Wavacity) ----------

  /* Iconos del Editor musical — set MODERNO (trazo limpio, 24×24, esquinas
   * redondeadas) a dos tintas, con la MISMA paleta que el resto de la app:
   * morado/lila (--acento) para el trazo principal y turquesa (--acento2)
   * para los acentos (rellenos suaves y trazos secundarios). El color no va
   * en el SVG sino en el CSS inyectado (.em-ico), para que siga el tema.
   *
   * Clases dentro del SVG:
   *   .ac2 → trazo turquesa (secundario)
   *   .rel → relleno turquesa sólido (puntos, triángulos)
   *   .rell → relleno turquesa translúcido (acabados suaves)
   *   .relp → relleno morado translúcido (fondos/atasco)                    */
  var ICONOS = {

    cortar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="rell" cx="6" cy="6" r="3"/><circle class="rell" cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88"/><path d="M14.47 14.48 20 20"/><path d="m8.12 8.12 3.88 3.88"/></svg>',

    copiar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><rect class="relp" x="9" y="9" width="12" height="12" rx="2.5"/><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',

    pegar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect class="rell" x="8" y="2" width="8" height="4.5" rx="1.2"/><rect x="8" y="2" width="8" height="4.5" rx="1.2"/><path d="M8.5 12.5h7"/><path class="ac2" d="M8.5 16.5h4.5"/></svg>',

    silenciar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="relp" d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M11 5 6 9H2v6h4l5 4V5z"/><path class="ac2" d="m16.5 9.5 5 5"/><path class="ac2" d="m21.5 9.5-5 5"/></svg>',

    eliminar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M3 6h18l-1 14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2L3 6z"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="m5 6 1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/><path d="M9.5 11v6"/><path class="ac2" d="M14.5 11v6"/></svg>',

    dividir: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v3"/><path d="M12 18.5v3"/><path class="ac2" d="M8.5 8.5v7"/><path class="ac2" d="M15.5 8.5v7"/><path d="M2.5 12h5"/><path d="m5.5 9 2.5 3-2.5 3"/><path d="M21.5 12h-5"/><path d="m18.5 9-2.5 3 2.5 3"/></svg>',

    deshacer: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="relp" d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/></svg>',

    rehacer: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',

    zoomAcercar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="relp" cx="11" cy="11" r="7"/><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.3-4.3"/><path d="M11 8.2v5.6"/><path class="ac2" d="M8.2 11h5.6"/></svg>',

    zoomAlejar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="relp" cx="11" cy="11" r="7"/><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.3-4.3"/><path class="ac2" d="M8.2 11h5.6"/></svg>',

    ajustar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V5a2 2 0 0 1 2-2h3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M21 16v3a2 2 0 0 1-2 2h-3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path class="ac2" d="M8.5 12h7"/><path class="ac2" d="m11 9.5-2.5 2.5 2.5 2.5"/><path class="ac2" d="m13 9.5 2.5 2.5-2.5 2.5"/></svg>',

    playSel: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rel" d="M6 4.5v15l12-7.5z"/><path d="M6 4.5v15l12-7.5z"/><path class="ac2" d="M21 4.5v15"/></svg>',

    seleccion: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18"/><path d="M8.5 3.5h7"/><path class="ac2" d="M8.5 20.5h7"/></svg>',

    desplazar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16"/><path d="M4 12h16"/><path d="m7 9-3 3 3 3"/><path d="m17 9 3 3-3 3"/><path class="ac2" d="m9 7 3-3 3 3"/><path class="ac2" d="m9 17 3 3 3-3"/></svg>',

    envolvente: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path class="ac2" d="m3.5 7.5 8.5 5.8 8.5-5.8"/></svg>',

    dibujo: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M17 3.5a2.12 2.12 0 0 1 3 3L7.5 19 3 20.5 4.5 16 17 3.5z"/><path d="M17 3.5a2.12 2.12 0 0 1 3 3L7.5 19 3 20.5 4.5 16 17 3.5z"/><path class="ac2" d="m14.8 5.7 3 3"/></svg>',

    zoom: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="relp" cx="11" cy="11" r="7"/><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.3-4.3"/></svg>',

    exportar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11"/><path class="ac2" d="m7 10 5 5 5-5"/><path d="M4 20h16"/></svg>',

    fadeEntrada: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="ac2" d="M3 20.5h18"/><circle class="rel" cx="4" cy="19" r="1.8"/><path d="M4 19c8.5 0 7.5-13 17-13"/></svg>',

    fadeSalida: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="ac2" d="M3 20.5h18"/><circle class="rel" cx="4" cy="5" r="1.8"/><path d="M4 5c8.5 0 7.5 13 17 13"/></svg>',

    anadirPista: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="relp" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path class="ac2" d="M8 12h8"/></svg>',

    importar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/><path d="M12 15V3"/><path class="ac2" d="m7 8 5-5 5 5"/></svg>',

    nueva: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path class="ac2" d="M12 12.5v5"/><path class="ac2" d="M9.5 15h5"/></svg>',

    guardar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path class="ac2" d="M7 3v5h7"/></svg>',

    cargar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.5a2 2 0 0 1-1.6-.8L9.4 3.6A2 2 0 0 0 7.8 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/><path class="ac2" d="M7.5 12.5h9"/></svg>',

    importarMp3: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13.5v3"/><path class="ac2" d="M12 11v8"/><path d="M16 13.5v3"/></svg>',

    exportarWav: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10"/><path class="ac2" d="m7.5 9.5 4.5 4.5 4.5-4.5"/><path d="M4 20h16"/><path d="M7 16.5v2"/><path class="ac2" d="M12 15.5v3"/><path d="M17 16.5v2"/></svg>',

    exportarMp3: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle class="rel" cx="16.5" cy="16" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',

    aplicar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="relp" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path class="ac2" d="m8 12.5 2.6 2.6L16 9.5"/></svg>',

    limpiar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path class="ac2" d="m9 9 6 6"/><path class="ac2" d="m15 9-6 6"/></svg>',

    solo: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path class="rell" d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/><path class="rell" d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',

    biblioteca: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M4 3h4v18H4z"/><path d="M4 3h4v18H4z"/><path class="rell" d="M10 3h4v18h-4z"/><path d="M10 3h4v18h-4z"/><path class="rell" d="m16.5 4.2 3.9 1a.7.7 0 0 1 .5.8l-3.3 15.3a.7.7 0 0 1-.8.5l-3.9-1a.7.7 0 0 1-.5-.8L15.7 4.7a.7.7 0 0 1 .8-.5z"/><path d="m16.5 4.2 3.9 1a.7.7 0 0 1 .5.8l-3.3 15.3a.7.7 0 0 1-.8.5l-3.9-1a.7.7 0 0 1-.5-.8L15.7 4.7a.7.7 0 0 1 .8-.5z"/></svg>',

    proyecto: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path class="ac2" d="M3 11h18"/></svg>',

    pistaVacia: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><rect class="relp" x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 9h19"/><path d="M2.5 15h19"/><path class="ac2" d="M12 10.5v3"/></svg>',

    midi: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><rect class="rell" x="3" y="4" width="18" height="16" rx="2.5"/><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M8 4v9"/><path d="M12 4v9"/><path d="M16 4v9"/><path class="ac2" d="M6 13h12"/><path class="ac2" d="M8 13v3"/><path class="ac2" d="M12 13v3"/><path class="ac2" d="M16 13v3"/></svg>',

    escuchar: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M3 10v4h3.5L12 19V5L6.5 10z"/><path d="M3 10v4h3.5L12 19V5L6.5 10z"/><path class="ac2" d="M16 9.5a4 4 0 0 1 0 5"/><path d="M18.5 7a7.5 7.5 0 0 1 0 10"/></svg>',

    abrir: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path class="ac2" d="M3 11h18"/><path d="M12 14v4"/><path class="ac2" d="m9.8 15.8 2.2-2.2 2.2 2.2"/></svg>',

    reloj: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="rell" cx="12" cy="4.6" r="1.6"/><path d="M12 6.1c-.3 1.9-.3 3.7-.2 5.5"/><path d="M11.9 7.4 8.8 8.6 6.4 8"/><path d="M12 7.2 14.8 5.4 16 3.2"/><path d="M11.8 11.6 10.2 16 9.6 20.2"/><path d="M11.8 11.6 13.6 16 14.2 20.2"/><path class="rell" d="M9.8 10.4h4l1.8 3.8c-2.5 1-4.9 1-7.4 0z"/><path class="ac2" d="M8.2 21.3c1-.5 2-.5 3 0"/><path class="ac2" d="M12.8 21.3c1-.5 2-.5 3 0"/></svg>',

    pasos: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="rell" cx="11" cy="4.7" r="1.6"/><path d="M11 6.2c.1 1.9.4 3.6 1 5.3"/><path d="M11.2 7.6 8 8.8 5.4 8.4"/><path d="M11.4 7.8 14.4 9.4 16.4 9.2"/><path d="M12 11.6 9.4 15.8 7.8 20"/><path d="M12 11.6 14.6 15.2 16.6 19.2"/><path class="rell" d="M10 10.6h4l1.4 3.6c-2.4.9-4.7.9-7 0z"/><path class="ac2" d="M6.4 21c1-.5 2-.5 3 0"/><path class="ac2" d="M15.2 20.3c1-.5 2-.5 3 0"/></svg>',

    salto: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="rell" cx="10.2" cy="4.8" r="1.6"/><path d="M10.2 6.3c.6 1.7 1.1 3.4 1.6 5.1"/><path d="M11 7.4 13.8 5.6 15.2 3.4"/><path d="M10.8 7.6 7.6 6.6 5 6.8"/><path d="M11.8 11.4c1.7-.3 3.3.1 4.9 1 1 .6 2 .9 3 .9"/><path d="M11.8 11.4 10.4 14.6 8.2 16.8"/><path class="rell" d="M10.2 10.4h3.4l1.4 3.4c-2 .8-4 .8-6 0z"/><path class="ac2" d="M6.4 20.6c3.2-1.4 6.4-1.6 9.6-.6"/></svg>',

    pirueta: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="rell" cx="12" cy="4.2" r="1.6"/><path d="M12 5.7c.1 1.9 0 3.8-.2 5.7"/><path d="M11.9 7.2 8.6 8 5.8 7.2"/><path d="M12 7.2 15.2 8 17.8 7.4"/><path d="M11.8 11.4 11.9 16 12 20.2"/><path d="M11.8 11.4c1.4.6 2.7 1.4 3.9 2.4.9.8 1.9 1.3 3 1.5"/><path class="rell" d="M9.8 10.4h4l1.8 3.6c-2.5 1-4.9 1-7.4 0z"/><path class="ac2" d="M7.4 18.8c1.4 1.9 3.5 2.9 6.4 2.9 1.2 0 2.3-.2 3.2-.6"/><path class="ac2" d="M10.6 21.2c1-.4 2-.4 3 0"/></svg>',

    ritmo: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="rell" cx="11.4" cy="4.7" r="1.6"/><path d="M11.4 6.2c.1 1.9.4 3.6.9 5.3"/><path d="M11.6 7.6 8.6 8.6 6 8"/><path d="M11.8 7.8 14.8 9 16.8 8.6"/><path d="M12.4 11.5 10 15.6 8.6 19.8"/><path d="M12.4 11.5 14.8 15 16.2 18.8"/><path class="rell" d="M10.4 10.4h4l1.5 3.6c-2.5.9-4.9.9-7.3 0z"/><path class="ac2" d="M4.2 6.4h2.4"/><path class="ac2" d="M3.4 13.6h4"/><path class="ac2" d="M7.6 20.8c1-.5 2-.5 3 0"/><path class="ac2" d="M15 19.9c1-.5 2-.5 3 0"/></svg>',

    final: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><circle class="rell" cx="9.8" cy="4.6" r="1.6"/><path d="M9.8 6.1c.5 1.8 1 3.5 1.7 5.1"/><path d="M10.2 7.4 8.2 5 7 2.8"/><path d="M10.4 7.8 13.4 8.8 15.4 8.4"/><path d="M11.5 11.3 10.2 15.8 9.6 20.2"/><path d="M11.5 11.3 13.8 15 15.6 18.4"/><path class="rell" d="M9.6 10.2h3.6l1.6 3.6c-2.3.9-4.5.9-6.8 0z"/><path class="ac2" d="M18.4 3.4v17.6"/><path class="ac2" d="M18.4 4h3.4l-1.3 2.2 1.3 2.2h-3.4"/><path class="ac2" d="M8.2 21.2c1-.4 2-.4 3 0"/></svg>',

    anadir: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M12 4.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/><path d="M12 4.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/><path class="rell" d="M5 20a7 7 0 0 1 14 0z"/><path d="M5 20a7 7 0 0 1 14 0"/><path class="ac2" d="M18.5 5.5v5"/><path class="ac2" d="M16 8h5"/></svg>',

    fadeEntrada2: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M4 19.5c7 0 8-12 16-12v12H4z"/><path d="M4 19.5h16"/><path class="ac2" d="M4 19.5c7 0 8-12 16-12"/></svg>',

    fadeSalida2: '<svg class="em-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="rell" d="M4 4.5c7 0 8 12 16 12v-12z"/><path d="M4 19.5h16"/><path class="ac2" d="M4 4.5c7 0 8 12 16 12"/></svg>'

  };

  /* iconoBtn(id, icono, clave, reserva) — sustituye el TEXTO del botón por
   * su icono y le pone título traducido (y aria-label). La acción no toca
   * el texto: sigue en el mismo id con su manejador. */
  function iconoBtn(id, icono, clave, reserva) {

    var b = $(id);

    if (!b) return;

    b.innerHTML = ICONOS[icono] || "";

    b.setAttribute("data-i18n-title", clave);

    var texto = T_(clave, reserva);

    b.setAttribute("title", texto);

    b.setAttribute("aria-label", texto);

  }

  /* iconoTextoBtn(id, icono, clave, reserva) — icono + ETIQUETA visible, para
   * los botones que siempre llevaron texto (Fundido entrada, Guardar,
   * Exportar WAV/MP3…). La etiqueta va en un <span data-i18n> aparte: así,
   * al cambiar de idioma, i18n.js sustituye SOLO el nodo de texto del span
   * y el SVG se queda donde está (si el data-i18n estuviera en el botón
   * también funcionaría, pero el span deja el marcado más limpio). */
  function iconoTextoBtn(id, icono, clave, reserva) {

    var b = $(id);

    if (!b) return;

    var texto = T_(clave, reserva);

    b.removeAttribute("data-i18n");

    b.removeAttribute("data-i18n-html");

    b.innerHTML = (ICONOS[icono] || "") + '<span data-i18n="' + clave + '"></span>';

    var et = b.querySelector("span");

    if (et) et.textContent = texto;

    b.classList.add("em-btn-ico");

    b.setAttribute("title", texto);

    b.setAttribute("aria-label", texto);

  }

  /* Guarda la clave del icono en data-em-ico; el SVG real lo inyecta
   * pintarIconosAtributo() (el CSS ::before con attr() NO sirve: attr()
   * devolvería la clave, no el marcado SVG). Conserva la etiqueta. Para
   * botones GENERADOS por JavaScript que ya llevan su texto
   * traducido en el <button data-i18n>: no tocamos el contenido, así la
   * traducción de i18n.js sigue funcionando igual. Devuelve el botón. */
  function ponIcoEm(b, icono) {

    if (b) b.setAttribute("data-em-ico", icono);

    return b;

  }

  /* Crea un botón con icono + etiqueta traducida (para toolrow y barras
   * generadas). opts: {cls, icono, clave, reserva, title, onclick}. */
  function creaBtnIco(opts) {

    var b = document.createElement("button");

    b.type = "button";

    b.className = opts.cls || "aud-herr em-btn-ico";

    if (opts.icono) b.setAttribute("data-em-ico", opts.icono);

    var clave = opts.clave;

    if (clave) {

      b.setAttribute("data-i18n", clave);

      b.textContent = T_(clave, opts.reserva || opts.texto || "");

    } else {

      b.textContent = opts.texto || "";

    }

    var titulo = opts.title || (clave ? T_(clave, opts.reserva || "") : (opts.texto || ""));

    b.setAttribute("title", titulo);

    b.setAttribute("aria-label", titulo);

    if (opts.onclick) b.addEventListener("click", opts.onclick);

    return b;

  }

  /* Rellena por JS los botones que solo llevan el atributo data-em-ico
   * (toolrow, marcadores rápidos, barra lateral, botones creados a mano).
   * El SVG del mapa ICONOS se inserta como PRIMER hijo: así la etiqueta
   * sigue siendo el primer nodo de texto y i18n.aplicar() —que solo
   * sustituye el primer nodo de texto con contenido— la traduce sin tocar
   * el icono. Idempotente: si el botón ya tiene su svg.em-ico, no se toca.
   * (No existe regla ::before con attr() que haga esto: el atributo es una
   * clave, no el marcado SVG.) */
  function pintarIconosAtributo() {

    var botones = document.querySelectorAll("#sec-editor-musical [data-em-ico]");

    Array.prototype.forEach.call(botones, function (b) {

      if (b.querySelector("svg.em-ico")) return;

      var svg = ICONOS[b.getAttribute("data-em-ico")];

      if (!svg) return;

      b.insertAdjacentHTML("afterbegin", svg);

    });

  }

  function cerrarPista(pid){

    if (!state.comp) return;

    pushHist();

    state.comp.pistas = state.comp.pistas.filter(function (x) { return x.id !== pid; });

    state.selPistas = (state.selPistas || []).filter(function (id) { return id !== pid; });

    if (state.selectedTrack === pid) state.selectedTrack = state.comp.pistas.length ? state.comp.pistas[0].id : null;

    renderAll();

    emStatus(T_("em.pista.eliminada", "Pista eliminada (deshacer con Ctrl+Z; el archivo no se borra)"));

  }
  function renombrarPista(pid, nombre) {
    if (!state.comp) return;
    state.comp.pistas.forEach(function (p) { if (p.id === pid) p.nombre = nombre; });
  }





  /* Iconos de la barra.
   *
   * SOLO van iconos donde aportan (edición, zoom, reproducir selección). El
   * transporte (▶ ⏸ ⏹ ⏮ ⏭ ◀◀ ▶▶) y los botones de sesión/archivo conservan
   * su glifo o su texto, igual que en Multipista: antes aquí se les cambiaba
   * el contenido por un SVG que NO correspondía —«Detener» salía con cara de
   * papelera, «Pausar» con la de silenciar y «Ir al inicio/final» con la de
   * «ver todo»—, y por eso la barra del editor se veía confusa y distinta de
   * la de Multipista, que es la que al usuario le gusta. */
  function ponerIconos() {

    /* Botones de SOLO icono (con tooltip). */
    iconoBtn("em-cortar", "cortar", "menu.editar.cortar");

    iconoBtn("em-copiar", "copiar", "menu.editar.copiar");

    iconoBtn("em-pegar", "pegar", "menu.editar.pegar");

    iconoBtn("em-eliminar", "eliminar", "menu.editar.eliminar");

    iconoBtn("em-silenciar", "silenciar", "menu.editar.silenciar");

    iconoBtn("em-dividir", "dividir", "menu.editar.dividir");

    iconoBtn("em-deshacer", "deshacer", "menu.editar.deshacer");

    iconoBtn("em-rehacer", "rehacer", "menu.editar.rehacer");

    iconoBtn("em-play-sel", "playSel", "em.reproducirSeleccion");

    iconoBtn("em-zoom-in", "zoomAcercar", "menu.ver.zoom-in");

    iconoBtn("em-zoom-out", "zoomAlejar", "menu.ver.zoom-out");

    iconoBtn("em-pista-silencio", "silenciar", "menu.editar.silenciar");

    iconoBtn("em-pista-solo", "solo", "em.pista.solo");

    /* Botones de icono + etiqueta (antes sólo texto). */
    iconoTextoBtn("em-fade-in", "fadeEntrada", "em.fundidoEntrada");

    iconoTextoBtn("em-fade-out", "fadeSalida", "em.fundidoSalida");

    iconoTextoBtn("em-ajustar", "ajustar", "em.verTodo");

    iconoTextoBtn("em-anadir-pista", "anadirPista", "em.anadirPista");

    iconoTextoBtn("em-importar", "importar", "em.importarMp3");

    iconoTextoBtn("em-nueva", "nueva", "em.nuevaComposicion");

    iconoTextoBtn("em-importar-mp3", "importarMp3", "em.importarMp3");

    iconoTextoBtn("em-guardar", "guardar", "em.guardarComposicion");

    iconoTextoBtn("em-cargar", "cargar", "em.cargarComposicion");

    iconoTextoBtn("em-exportar-wav", "exportarWav", "em.exportarWav");

    iconoTextoBtn("em-exportar-mp3", "exportarMp3", "em.exportarMp3");

    iconoTextoBtn("em-aplicar-seleccion", "aplicar", "em.aplicar");

    iconoTextoBtn("em-limpiar-seleccion", "limpiar", "em.limpiarSeleccion");

    /* Botones generados a mano (toolrow, marcas rápidas, barra lateral):
     * llevan data-em-ico y aquí reciben su SVG. */
    pintarIconosAtributo();

  }

  /* Títulos traducidos para los botones que ya no se internacionalizan en el
   * HTML (algunos se modifican aquí al vuelo). Vive fuera de init() porque al
   * cambiar de idioma hay que volver a aplicarlos sin rearmar el editor. */
  var TITULOS_BOTONES = {
    'em-play': 'menu.transporte.play',
    'em-play-sel': 'em.playSeleccion',
    'em-pausa': 'menu.transporte.pausar',
    'em-stop': 'menu.transporte.stop',
    'em-inicio': 'menu.transporte.ir-inicio',
    'em-fin': 'menu.transporte.ir-fin',
    'em-vol-monitor': 'em.volMonitor',
    'em-cortar': 'menu.editar.cortar',
    'em-copiar': 'menu.editar.copiar',
    'em-pegar': 'menu.editar.pegar',
    'em-eliminar': 'menu.editar.eliminar',
    'em-silenciar': 'menu.editar.silenciar',
    'em-dividir': 'menu.editar.dividir',
    'em-deshacer': 'menu.editar.deshacer',
    'em-rehacer': 'menu.editar.rehacer',
    'em-fade-in': 'menu.efecto.fundido-entrada',
    'em-fade-out': 'menu.efecto.fundido-salida',
    'em-fade-dur': 'em.duracionFundido',
    'em-zoom-in': 'menu.ver.zoom-in',
    'em-zoom-out': 'menu.ver.zoom-out',
    'em-ajustar': 'menu.ver.zoom-fit',
    'em-anadir-pista': 'menu.pistas.nueva-pista-audio',
    'em-importar': 'menu.archivo.importar',
    'em-importar-mp3': 'menu.archivo.importar',
    'em-guardar': 'menu.archivo.guardar',
    'em-cargar': 'menu.archivo.abrir',
    'em-exportar-wav': 'menu.archivo.exportar',
    'em-exportar-mp3': 'menu.archivo.exportar.mp3',
    'em-composiciones': 'em.composiciones'
  };

  function aplicarTitulosBotones() {
    Object.keys(TITULOS_BOTONES).forEach(function (id) {
      var el = $(id); if (!el) return;
      var k = TITULOS_BOTONES[id];
      el.setAttribute('data-i18n-title', k);
      var v = T_(k, id);
      if (v) { el.setAttribute('title', v); el.setAttribute('aria-label', v); }
    });
  }

  // ---------- Init ----------

  /* Los nombres típicos de patinaje, como atajos de escritura. Cada uno
     sigue siendo un marcador normal: se renombra y se borra. Se rellena
     cada vez que cambia el idioma, para que las etiquetas sigan al idioma
     activo sin recargar la página. */
  function pintarMarcasRapidas() {
    var cajaRapidas = $("em-marcas-rapidas");
    if (!cajaRapidas) return;
    cajaRapidas.innerHTML = "";
    MARCAS_PATINAJE().forEach(function (par) {
      var nombre = par[0], icono = par[1];
      var b = document.createElement("button");
      b.type = "button";
      b.className = "aud-herr mini em-marca-rapida em-btn-ico";
      b.setAttribute("data-em-ico", icono);
      b.textContent = nombre;
      b.title = T_("em.marcadorRapido", {n: nombre},
        "Añadir el marcador «{n}» en la posición del cursor");
      b.addEventListener("click", function () { agregarMarcadorRapido(nombre); });
      cajaRapidas.appendChild(b);
    });
    /* El SVG de cada marca se inyecta al acabar (data-em-ico → ICONOS). */
    pintarIconosAtributo();
  }

  function init() {

    if (!$("em-raiz")) {

      // construir interfaz dentro del contenedor existente si falta

      return;

    }

    // reorganizar DOM en layout Audacity si no se hizo

    if (!$("em-aud-built")) {

      buildLayout();

    }

    // ya con app.js cargado: envuelve window.navegar (idempotente)

    envolverNavegar();

    if (!state.comp) nuevaComp(T_("em.composicion","Composición"));

    fitView();

    wireEvents();

    ponerIconos();

    aplicarTitulosBotones();

    /* El botón «Dibujo» de la barra de herramientas abre el diálogo de
     * síntesis en lugar de solo cambiar el cursor. Se conecta aquí porque el
     * toolbar se construye en buildLayout, antes de init. */
    var btnDibujo = document.querySelector('[data-tool="draw"]');
    if (btnDibujo) btnDibujo.onclick = function () { _abrirDibujo(); };

    suscribirIdioma();

    renderAll();

    ensureCtx();

    Motor.setVolumenMonitor(state.monitor);

    listarComposiciones();

  }

  /* ---------- Al cambiar de idioma ----------

   * El motor de idiomas solo repinta el HTML que ya está en la página, lo que
   * lleva data-i18n. Casi todo el editor lo escribe el JavaScript después
   * (cabeceras de pista, estados vacíos, lista de composiciones, mensajes), y
   * eso se quedaba en el idioma con el que se pintó la primera vez: al poner
   * la pantalla en catalán se veían menús y botones en catalán y, debajo, «No
   * hay pistas…» y «No hay sesiones…» en español.
   *
   * Aquí se suscribe el editor para repintarse entero al cambiar de idioma.
   * Solo si la pestaña del editor es la que está delante: repintar pistas y
   * lienzos que nadie está mirando no hace falta, y cada cambio de idioma
   *costaría un trabajo que no se ve. */
  var _idiomaSuscrito = false;

  function suscribirIdioma() {
    if (_idiomaSuscrito) return;
    if (!window.MDS || !MDS.i18n || typeof MDS.i18n.alCambiar !== "function") return;
    _idiomaSuscrito = true;
    MDS.i18n.alCambiar(function () {
      try {
        /* Las etiquetas data-i18n de lo construido a mano (barra de menús,
         * iconos, VU, línea inferior). */
        if (window.MDS && MDS.i18n && typeof MDS.i18n.aplicar === "function") MDS.i18n.aplicar();
        ponerIconos();
        /* Los títulos que se ponen al vuelo, no por data-i18n. */
        if (typeof init === "function") init();
        /* Y lo que escribe el JavaScript. */
        if ($("em-raiz")) { renderAll(); listarComposiciones(); pintarListaMarcadores(); pintarMarcasRapidas(); }
      } catch (e) {
        console.warn("[editor-musical] no se pudo repintar al cambiar de idioma:", e);
      }
    });
  }



  // ---------- Layout Audacity ----------

  function buildLayout() {

    var root = $("em-raiz");

    if (!root || $("em-aud-built")) return;

    var oldBar = $("em-barra");

    if (oldBar) oldBar.style.display = "none";



    // Menubar estilo Audacity (completo, con desplegables)

    if (!$("em-menubar")) {

      var mb = document.createElement("div");

      mb.id = "em-menubar"; mb.className = "aud-menu mds-audacity";

      /* Como Wavacity: …View, Transport, Tracks… — «Transporte» reúne las
       * acciones de reproducción que antes eran botones sueltos en la barra.
       * El data-i18n usa las claves menu.* de los diccionarios (ca/es/gl/eu). */
      var _menus = ["Archivo","Editar","Ver","Transporte","Pistas","Generar","Efecto","Analizar","Herramientas","Ayuda"];

      _menus.forEach(function(m){

        var b = document.createElement("button");

        b.className = "aud-menu-btn";

        b.textContent = m;

        b.setAttribute("data-em-menu", m);

        b.setAttribute("data-i18n", "menu." + m.toLowerCase());

        mb.appendChild(b);

      });

      root.insertBefore(mb, root.firstChild);

      if (!$("em-menupanel")) {

        var pan = document.createElement("div");

        pan.id = "em-menupanel"; pan.className = "em-aud-menupanel aud-menu-lista";

        root.insertBefore(pan, mb.nextSibling);

      }

    }

    // Toolbar de herramientas Audacity

    if (!$("em-toolrow")) {

      var tr = document.createElement("div");

      tr.id = "em-toolrow"; tr.className = "aud-toolbar aud-tp mds-audacity";

      var tools = [
        {key:"select",    label:"I",     icono:"seleccion",   clave:"multiplay.herramientas.seleccion",   reserva:"Selección"},
        {key:"timeshift", label:"↔",     icono:"desplazar",   clave:"multiplay.herramientas.mover",       reserva:"Desplazar"},
        {key:"envelope",  label:"Env",   icono:"envolvente",  clave:"multiplay.herramientas.envolvente",  reserva:"Envolvente"},
        {key:"draw",      label:"Draw",  icono:"dibujo",      clave:"multiplay.herramientas.dibujo",      reserva:"Dibujo"},
        {key:"zoom",      label:"Zoom",  icono:"zoom",        clave:"menu.ver.zoom-fit",                  reserva:"Zoom"}
      ];

      tools.forEach(function (t) {

        var b = document.createElement("button");

        /* Icono moderno (A) + la tecla corta como etiqueta; el título lleva la
         * palabra completa traducida. El icono va en data-em-ico. */
        b.className = "aud-herr em-btn-ico";

        b.setAttribute("data-tool", t.key);

        b.setAttribute("data-em-ico", t.icono);

        b.textContent = t.label;

        b.title = T_(t.clave, t.reserva);

        b.setAttribute("aria-label", b.title);

        tr.appendChild(b);

      });

      // Fade buttons (icono + etiqueta, igual que el resto de la app)
      var fb = creaBtnIco({ cls: "aud-herr em-btn-ico", icono: "fadeEntrada2", clave: "em.fundidoEntrada", reserva: "Fundido de entrada", onclick: function(){ fundido("entrada"); } });
      tr.appendChild(fb);
      var fo = creaBtnIco({ cls: "aud-herr em-btn-ico", icono: "fadeSalida2", clave: "em.fundidoSalida", reserva: "Fundido de salida", onclick: function(){ fundido("salida"); } });
      tr.appendChild(fo);

      /* El campo de duración es el ÚNICO sitio de la interfaz donde se elige
       * cuánto dura un fundido (fundido() lee su valor). Al ocultarlo junto a
       * los botones «porque ya tiene equivalente en un menú» —ningún menú lo
       * tiene— todo fundido quedó pillado a 1,5 s: con selecciones largas la
       * rampa resulta casi invisible y apenas se oye. Se recoloca al lado de
       * los botones que lo usan, con la misma clase que el resto de campos. */
      var fadeDur = $("em-fade-dur");
      if (fadeDur) { fadeDur.classList.add("aud-herr"); tr.appendChild(fadeDur); }

      root.insertBefore(tr, (root.children[1] || null));

    }

    // Restaurar la barra original ahora con estilo Multipista (transporte + gestión).
    if (oldBar) {
      oldBar.style.display = "flex";
      oldBar.classList.add("aud-toolbar", "aud-tp");
      Array.prototype.forEach.call(oldBar.querySelectorAll("button"), function (b) {
        if (b.id === "em-play") b.classList.add("aud-tp-btn", "aud-play");
        else if (b.id === "em-stop") b.classList.add("aud-tp-btn", "aud-stop");
        else b.classList.add("aud-tp-btn");
      });
      // Select inputs/volumes
      Array.prototype.forEach.call(oldBar.querySelectorAll("input, select"), function (inp) {
        inp.classList.add("aud-herr");
      });
    }

    /* ---- Barra superior como Wavacity: transporte y herramientas en la
     * misma fila, medidores debajo y edición+zoom después. Todo lo que
     * sobra pasa a un contenedor oculto: sigue cableado y alcanzable desde
     * los menús o desde el panel «Mi sesión», pero ya no ensucia la barra
     * (Wavacity tiene muchos menos botones). */
    if (!$("em-fila-top")) {

      var respaldo = document.createElement("div");

      respaldo.id = "em-respaldo";
      respaldo.style.display = "none";
      root.appendChild(respaldo);

      var guardarOculto = function (el) { if (el) respaldo.appendChild(el); };

      var fila = document.createElement("div");

      fila.id = "em-fila-top"; fila.className = "aud-toolbar aud-tp mds-audacity";

      var gripT = document.createElement("span"); gripT.className = "aud-grip"; fila.appendChild(gripT);

      /* Orden del transporte como en Wavacity: pausa, play, stop, inicio, fin. */
      ["em-pausa","em-play","em-stop","em-inicio","em-fin"].forEach(function (id) { var b = $(id); if (b) fila.appendChild(b); });

      var trEl = $("em-toolrow");

      /* Dónde va la fila: donde ahora mismo está la de herramientas. */
      var anclaFila = (trEl && trEl.nextSibling) || root.children[1] || null;

      var gripH = document.createElement("span"); gripH.className = "aud-grip"; fila.appendChild(gripH);

      /* Los fundidos que había en la fila de herramientas viven en Efecto. */
      if (trEl) Array.prototype.forEach.call(trEl.querySelectorAll("button"), function (b) {

        if (b.textContent === "Fade In" || b.textContent === "Fundido salida") guardarOculto(b);

      });

      if (trEl) fila.appendChild(trEl);

      root.insertBefore(fila, anclaFila);

      if (oldBar) {

        /* Botones que sobran en la barra: cada uno ya tiene equivalente en
         * un menú (Editar/Efecto/Ver/Pistas/Archivo) o en «Mi sesión».
         * OJO: `em-fade-dur` no va aquí: es un campo, no un botón, y no
         * tiene equivalente en ningún menú (fundido() lo lee para saber la
         * duración). Ocultarlo dejó los fundidos clavados en 1,5 s. */
        ["em-play-sel","em-fade-in","em-fade-out",
         "em-eliminar","em-dividir","em-anadir-pista","em-importar-mp3",
         "em-guardar","em-cargar","em-composiciones","em-exportar-wav"].forEach(function (id) { guardarOculto($(id)); });

        /* Separadores antiguos: los grupos se rehacen con los que quedan. */
        Array.prototype.forEach.call(oldBar.querySelectorAll(".sep"), guardarOculto);

        /* El monitor se queda al final, donde Wavacity pone el mezclador,
         * y cada grupo lleva su tirador al estilo Audacity/Wavacity. */
        var volm = $("em-vol-monitor");

        if (volm) oldBar.appendChild(volm);

        var gripBar = document.createElement("span"); gripBar.className = "aud-grip";
        oldBar.insertBefore(gripBar, oldBar.firstChild);

        var mkSep = function () { var s = document.createElement("span"); s.className = "sep"; return s; };

        if ($("em-deshacer")) oldBar.insertBefore(mkSep(), $("em-deshacer"));

        if ($("em-zoom-in")) oldBar.insertBefore(mkSep(), $("em-zoom-in"));

        if (volm) oldBar.insertBefore(mkSep(), volm);

      }

      /* El bloque de ayuda textual se retira de la vista: la misma
       * información está en Ayuda → Atajos de teclado, y arrastrar y soltar
       * sigue activo sobre toda la página. */
      var ayudaEl = $("em-ayuda");

      if (ayudaEl) ayudaEl.style.display = "none";

    }

    /* Esquina fija de la regla sobre el panel de la pista (el ancho lo
     * ajusta dibujarRegla con el ancho real del panel). */
    if (!$("em-regla-esquina")) {

      var ypRegla = document.querySelector(".em-regla-y-pistas");

      if (ypRegla) {

        var esquinaEl = document.createElement("div");

        esquinaEl.id = "em-regla-esquina"; esquinaEl.className = "em-regla-esquina";
        esquinaEl.style.width = "152px";

        ypRegla.appendChild(esquinaEl);

      }

    }

    // asegurar layout visible (si no, el canvas queda oculto/colapsado)

    /* ---- Panel lateral estilo Multipista: Sesiones y Carga ---- */
    if (!$("em-lado-carga")) {
      var lateral = document.createElement("div");
      lateral.id = "em-lado-carga";
      lateral.className = "aud-carga mds-audacity";
      lateral.innerHTML = '<div class="aud-carga-fila em-panel-botones"><input class="aud-carga-fila" id="em-titulo" type="text" placeholder="Mi sesión" data-i18n-ph="multipista.tituloDefault" aria-label="Título de la sesión">'+
          '<button id="em-lat-nueva" class="aud-herr mini" data-em-ico="nueva" data-i18n="multiplay.nueva">Nueva</button>'+
          '<button id="em-lat-abrir" class="aud-herr mini" data-em-ico="abrir" data-i18n="multiplay.abrir">Abrir</button>'+
          '<button id="em-lat-guardar" class="aud-herr mini" data-em-ico="guardar" data-i18n="multiplay.guardar">Guardar</button></div>'+
          '<div class="aud-carga-fila em-panel-botones"><button id="em-lat-importar" class="aud-herr mini" data-em-ico="importar" data-i18n="multiplay.importar">＋ Importar audio…</button>'+
          '<button id="em-lat-biblioteca" class="aud-herr mini" data-em-ico="biblioteca" data-i18n="multiplay.biblioteca">＋ De la biblioteca</button>'+
          '<button id="em-lat-proyecto" class="aud-herr mini" data-em-ico="proyecto" data-i18n="multiplay.proyecto">📂 Del proyecto</button>'+
          '<button id="em-lat-vacia" class="aud-herr mini" data-em-ico="pistaVacia" data-i18n="multiplay.vacia">＋ Pista vacía</button></div>'+
          '<div class="aud-carga-fila em-panel-botones"><button id="em-lat-exportar" class="aud-herr mini" data-em-ico="exportarWav" data-i18n-title="multiplay.exportar.title" data-i18n="multiplay.exportar">⬇ Exportar WAV</button><button id="em-lat-exportar-mp3" class="aud-herr mini" data-em-ico="exportarMp3" data-i18n-title="menu.archivo.exportar.mp3" data-i18n="menu.archivo.exportar.mp3">⬇ MP3</button></div>'+
          '<div class="aud-carga-fila" id="em-midi-fila">'+
            '<input type="file" id="em-file-midi" accept=".mid,.midi,audio/midi,audio/x-midi" style="display:none">'+
            /* El MISMO tipo de fichero, otro destino: en vez de dejarlo en el
               panel de notas, se convierte en una pista de audio de verdad. */
            '<input type="file" id="em-file-midi-audio" accept=".mid,.midi,audio/midi,audio/x-midi" style="display:none">'+
            /* Proyectos de Audacity: se abren como una composición más, con
               sus pistas, sus clips en su sitio y sus fundidos. */
            '<input type="file" id="em-file-aup3" accept=".aup3,application/zip" style="display:none"></div>'+
            '<div id="em-midi-info" class="ayuda"></div>'+
            /* Panel de marcadores de coreografía y duración objetivo. */
            '<div class="aud-carga-fila em-panel-marcadores">'+
            '<span class="em-panel-titulo" data-i18n="em.marcadores">Marcadores</span>'+
            '<input type="text" id="em-marcador-nombre" class="em-inp" placeholder="' +
              T_("em.marcadorNombrePorDefecto", "Nombre del marcador") +
              '" aria-label="' + T_("em.marcadorNombre", "Nombre del marcador") + '">'+
            '<button type="button" id="em-marcador-anadir" class="aud-herr mini em-btn-ico" data-em-ico="anadir" data-i18n="em.marcadorAnadir">＋ Añadir</button>'+
            '</div>'+
            '<div class="em-marcas-rapidas" id="em-marcas-rapidas"></div>'+
            '<ul id="em-marcadores-lista" class="em-marcadores-lista"></ul>'+
            '<div class="aud-carga-fila em-panel-duracion">'+
            '<span class="em-panel-titulo" data-i18n="em.duracionTitulo">Duración</span>'+
            '<input type="number" id="em-duracion-objetivo" class="em-inp" min="0" step="0.5" ' +
              'placeholder="' + T_("em.duracionObjetivo", "Objetivo") +
              '" aria-label="' + T_("em.duracionTitulo", "Duración") + '">'+
            '<span class="ayuda" id="em-duracion-info"></span>'+
            '</div>'+
            '<div id="em-sesiones-lista" class="aud-sesiones"></div>';
      root.appendChild(lateral);

      /* Cablear el panel: antes estos botones se pintaban SIN manejador y
       * no hacían nada. Cada uno llama a la operación ya existente del
       * editor (mismas que en Multipista: sesión, importar, biblioteca,
       * proyecto, pista vacía y exportar). */
      var latAl = function (id, fn) { var b = lateral.querySelector("#" + id); if (b) b.addEventListener("click", fn); };

      /* MIDI: Importar, Exportar y Escuchar lo importado.
       *
       * «Exportar MIDI» NO convierte el audio en notas: solo devuelve lo que se
       * haya importado de un archivo .mid. Si no hay nada importado, lo dice en
       * lugar de soltar un archivo vacío o inventado.
       * (Los botones visibles de esta fila se retiraron: el flujo de MIDI
       * vive ahora en el panel «MIDI — notas editables». El input oculto se
       * conserva porque lo usa el menú Archivo → Importar MIDI….) */
      var inpMid = lateral.querySelector("#em-file-midi");
      if (inpMid) inpMid.addEventListener("change", function (e) {
        var f = e.target.files && e.target.files[0];
        e.target.value = "";            /* poder reimportar el mismo archivo */
        if (f) importarMid(f);
      });
      var inpMidAudio = lateral.querySelector("#em-file-midi-audio");
      if (inpMidAudio) inpMidAudio.addEventListener("change", function (e) {
        var f = e.target.files && e.target.files[0];
        e.target.value = "";
        if (f) importarMidComoAudio(f);
      });
      var inpAup3 = lateral.querySelector("#em-file-aup3");
      if (inpAup3) inpAup3.addEventListener("change", function (e) {
        var f = e.target.files && e.target.files[0];
        e.target.value = "";
        if (f) importarAup3(f);
      });
      pintarMidi();
      /* --- Marcadores y duración objetivo --- */
      var inpNombre = $("em-marcador-nombre");
      var btnAnadir = $("em-marcador-anadir");
      if (btnAnadir && inpNombre && !btnAnadir._conectado) {
        btnAnadir._conectado = true;
        btnAnadir.addEventListener("click", function () { agregarMarcadorActual(); });
        inpNombre.addEventListener("keydown", function (e) {
          if (e.key === "Enter") { e.preventDefault(); agregarMarcadorActual(); }
        });
      }
      /* Los nombres típicos de patinaje, como atajos de escritura. Cada uno
         sigue siendo un marcador normal: se renombra y se borra. */
      pintarMarcasRapidas();
      var inpDur = $("em-duracion-objetivo");
      if (inpDur && !inpDur._conectado) {
        inpDur._conectado = true;
        inpDur.addEventListener("input", function () {
          var v = parseFloat(inpDur.value);
          state.duracionObjetivo = (isFinite(v) && v > 0) ? v : 0;
          pintarDuracionObjetivo();
        });
      }
      cablearClicMarcadores();
      pintarListaMarcadores();
      pintarDuracionObjetivo();

      var tituloEl = lateral.querySelector("#em-titulo");

      if (tituloEl) tituloEl.addEventListener("change", function () {

        if (!state.comp) nuevaComp();

        var v = tituloEl.value.trim();

        if (v) state.comp.nombre = v;

      });

      latAl("em-lat-nueva", function () {

        var v = tituloEl ? tituloEl.value.trim() : "";

        nuevaComp(v || nombreCompDefecto());

        renderAll();

        listarComposiciones();

        setStatus(T_("em.estado.nuevaComposicion"));

      });

      latAl("em-lat-guardar", guardarComp);

      latAl("em-lat-abrir", function () {

        var v = tituloEl ? tituloEl.value.trim() : "";

        if (!v) { setStatus(T_("em.estado.escribeTitulo"), true); return; }

        var lista = Pers.listar(), hit = null;

        for (var i = 0; i < lista.length; i++) {

          if (String(lista[i].id) === v || String(lista[i].nombre || "") === v) { hit = lista[i]; break; }

        }

        if (!hit) { setStatus(T_("em.estado.sinCompConTitulo"), true); return; }

        cargarComp(hit.id);

      });

      latAl("em-lat-importar", function () { var fi = $("em-file"); if (fi) fi.click(); });

      latAl("em-lat-biblioteca", function () {
      var msgVacia = T_("multiplay.bibliotecaVacia",
        "No hay piezas de biblioteca en el proyecto. Añádelas antes desde la Biblioteca.");
      setStatus(msgVacia, true);
      try {
        if (typeof window.navegar === "function") window.navegar("biblioteca");
        if (typeof window.bibAviso === "function") window.bibAviso(msgVacia, false);
      } catch (e) {}
    });
      latAl("em-lat-proyecto", importarDelProyecto);

      latAl("em-lat-vacia", function () {

        if (!state.comp) nuevaComp();

        pushHist();

        state.comp.pistas.push(M.nuevaPista(genId(), "Pista " + (state.comp.pistas.length + 1)));

        state.selectedTrack = state.comp.pistas[state.comp.pistas.length - 1].id;

        renderAll();

      });

      latAl("em-lat-exportar", exportarWav);
      latAl("em-lat-exportar-mp3", exportarMp3);

      listarComposiciones();

      /* Mover la regla cuando las pistas hacen scroll horizontal (una vez). */
      var pistasEl = $("em-pistas");

      if (pistasEl) pistasEl.addEventListener("scroll", sincronizarRegla);
    }

    /* La altura la pone el CSS (tema inyectado y estilo.css): en pantalla
       ancha `calc(100dvh - 20px)` —panel único, como una app de escritorio—
       y en pantalla estrecha `auto`, porque la barra va ARRIBA y con una
       altura fija el panel se salía de la pantalla. Aquí NO se fija a
       propósito: un estilo en línea manda sobre el CSS y dejaría el recorte
       de antes. */

    root.style.display = "flex";

    root.style.flexDirection = "column";

    root.style.background = "#f4f4f4";

    var cont = $("em-contenedor");

    if (cont) {

      cont.style.flex = "1";

      cont.style.minHeight = "0";

      cont.style.display = "flex";

      cont.style.flexDirection = "column";

      cont.style.overflow = "hidden";

    }

    var regla = $("em-regla");

    if (regla) {

      regla.style.flex = "0 0 22px";

      regla.style.minHeight = "22px";

    }

    var pistas = $("em-pistas");

    if (pistas) {

      pistas.style.flex = "1";

      pistas.style.minHeight = "0";

      pistas.style.overflow = "auto";

      pistas.style.backgroundColor = "#ffffff";

    }

    var marcador = document.createElement("div");

    marcador.id = "em-aud-built";

    // reordenar contenedor

    var cont = $("em-contenedor");

    // envolver en nueva estructura visual manteniendo ids del canvas

    // asegurar layout visible (si no, el canvas queda oculto/colapsado)

    /* La altura la pone el CSS (tema inyectado y estilo.css): en pantalla
       ancha `calc(100dvh - 20px)` —panel único, como una app de escritorio— y
       en pantalla estrecha `auto`, porque la barra va ARRIBA y con una altura
       fija el panel se salía de la pantalla. Aquí NO se fija altura a propósito:
       un estilo en línea mandaría sobre el CSS y dejaría el recorte de antes. */

    root.style.display = "flex";

    root.style.flexDirection = "column";

    root.style.background = "#f4f4f4";

    var cont = $("em-contenedor");

    if (cont) {

      cont.style.flex = "1";

      cont.style.minHeight = "0";

      cont.style.display = "flex";

      cont.style.flexDirection = "column";

      cont.style.overflow = "hidden";

    }

    var regla = $("em-regla");

    if (regla) {

      regla.style.flex = "0 0 22px";

      regla.style.minHeight = "22px";

    }

    var pistas = $("em-pistas");

    if (pistas) {

      pistas.style.flex = "1";

      pistas.style.minHeight = "0";

      pistas.style.overflow = "auto";

      pistas.style.backgroundColor = "#ffffff";

    }

    var marcador = document.createElement("div");

    marcador.id = "em-aud-built";

    // header toolbar ya en HTML? Asegurar existencia de regla/pistas/status

    if (!cont) {

      cont = document.createElement("div");

      cont.id = "em-contenedor";

      cont.className = "em-aud-cont";

      root.appendChild(cont);

    }

    cont.classList.add("em-aud-cont");

    var pistas = $("em-pistas");

    if (pistas) {

      pistas.classList.remove("em-aud-pistas");

      pistas.classList.add("aud-pistas");

      pistas.classList.add("em-aud-pistas");

      pistas.style.flex = "1";

    }

    var regla = $("em-regla");

    if (regla) {

      regla.classList.add("aud-regla");

      regla.classList.add("em-aud-ruler");

    }

    // status bar (misma estructura que Multipista: los avisos van DENTRO
    // de la barra, en el ítem libre; no hay línea de estado aparte)

    if (!$("em-statusmp")) {
      var mp = document.createElement("div");
      mp.id = "em-statusmp";
      mp.className = "aud-estado mds-audacity";
      mp.innerHTML =
        '<span class="aud-est-item"><span data-i18n="multiplay.posicion">Posición</span>: <b id="em-mp-posicion">0:00.000</b></span>' +
        '<span class="aud-est-item"><span data-i18n="multiplay.duracion">Duración</span>: <b id="em-mp-duracion">0:00.000</b></span>' +
        '<span class="aud-est-item"><span data-i18n="multiplay.seleccion">Selección</span>: <b id="em-mp-seleccion">0:00.000 \u2013 0:00.000</b></span>' +
        '<span class="aud-est-item"><span data-i18n="em.bpm">BPM</span>: <input type="number" id="em-bpm" value="120" min="20" max="300" step="1" style="width:56px;" title="Tempo de la composición"> <button type="button" id="em-bpm-confirmar" class="aud-herr" style="font-size:11px;padding:1px 6px;" title="Confirmar BPM (no sobrescribir con detección)">✓</button></span>' +
        '<span class="aud-est-item"><span data-i18n="em.compas">Compás</span>: <select id="em-compas" style="font-size:11px;"><option value="4/4">4/4</option><option value="3/4">3/4</option><option value="2/4">2/4</option><option value="6/8">6/8</option></select></span>' +
        '<span class="aud-est-item aud-est-libre" id="em-aviso"></span>';
      root.appendChild(mp);

    }

    // file input already present?

    if (!$("em-file")) {

      var fi = document.createElement("input");

      fi.type = "file"; fi.id = "em-file"; fi.accept = "audio/mpeg,audio/mp3,audio/*"; fi.multiple = true; fi.style.display = "none";

      root.appendChild(fi);

    }

    if (!$("em-vu-wrap")) {

      var vu = document.createElement("div");

      vu.id = "em-vu-wrap"; vu.className = "em-vu-wrap";

      vu.innerHTML = '<span class="aud-grip"></span><span>VU L</span><div class="em-vu-bar"><div id="em-vu-l" class="em-vu-fill"></div></div>' +

                     '<span>R</span><div class="em-vu-bar"><div id="em-vu-r" class="em-vu-fill"></div></div>' +

                     '<button id="em-mic" class="em-aud-tool" data-i18n-title="em.monitorMic" title="Monitorizar entrada de micrófono">🎤 Mic</button>' +

                     '<span id="em-mic-estado" class="ayuda" data-i18n="em.monitorApagado">Monitor apagado</span>';

      /* Como en Wavacity: medidores entre la fila de transporte/herramientas
       * y la barra de edición, no al final de la página. */
      if (oldBar) root.insertBefore(vu, oldBar);
      else root.appendChild(vu);

    }

    root.classList.add("em-aud-root");
    root.classList.add("mds-audacity");

    /* El contenido del panel MIDI (título + piano roll) se coloca DIRECTO
     * al final del propio contenedor de la página (em-raiz), sin caja
     * propia: el holder estático vive fuera de em-raiz porque este árbol
     * se reconstruye al montar. Aire extra sobre el título. */
    var origenMidi = document.getElementById("midi-editor-holder") ||
                     document.getElementById("caja-midi-editor");
    if (origenMidi) {
      var fragMidi = document.createDocumentFragment();
      while (origenMidi.firstChild) fragMidi.appendChild(origenMidi.firstChild);
      var h2Midi = fragMidi.querySelector("h2");
      if (h2Midi) h2Midi.style.marginTop = "18px";
      root.appendChild(fragMidi);
    }

    /* «♪ Transcribir audio → MIDI» justo debajo del botón ⬇ MusicXML
     * (último de la fila de exportaciones del panel). */
    var transcripcion = document.getElementById("midi-transcripcion-editor");
    var panelMidi = document.getElementById("midi-panel-editor");
    if (transcripcion && panelMidi) {
      var botonXml = null;
      var bs = panelMidi.querySelectorAll("button");
      for (var bi = 0; bi < bs.length; bi++) {
        if (/MusicXML/.test(bs[bi].textContent)) { botonXml = bs[bi]; break; }
      }
      if (botonXml && botonXml.parentElement && botonXml.parentElement.parentNode === panelMidi) {
        botonXml.parentElement.parentNode.insertBefore(transcripcion, botonXml.parentElement.nextSibling);
      } else {
        root.appendChild(transcripcion);
      }
    }

    /* Posición/Duración/Selección/BPM/Compás: justo debajo del contenedor
     * de composición (donde estaba «♪ Transcribir»), encima del panel de
     * Composición. */
    var statusmp = document.getElementById("em-statusmp");
    var contComp = root.querySelector(":scope > .em-contenedor");
    if (statusmp && contComp) {
      contComp.parentNode.insertBefore(statusmp, contComp.nextSibling);
    }

    /* Traducir lo recién construido (etiquetas de la barra, botones…):
     * buildLayout corre después de i18n.init, así que sin esto solo se
     * vería el texto español de reserva en los demás idiomas. */
    if (window.MDS && MDS.i18n && typeof MDS.i18n.aplicar === "function") MDS.i18n.aplicar();

  }



  // ---------- Navegación ----------

  /* app.js (que es donde vive `navegar`) carga DESPUÉS que este archivo, así
     que aquí `window.navegar` aún no existe y el envoltorio de antes jamás se
     instalaba (`origNav` era undefined). El envolvimiento se hace en init(),
     que ya corre con todas las funciones cargadas: al entrar en el editor se
     asegura el contexto, se repinta y se lista las composiciones. */
  var navEnvuelta = false;

  function envolverNavegar() {

    if (navEnvuelta || typeof window.navegar !== "function") return;

    navEnvuelta = true;

    var origNav = window.navegar;

    window.navegar = function (sec) {

      var r = origNav(sec);

      if (sec === "editor-musical") {
        ensureCtx(); setTimeout(init, 50); renderAll();
        listarComposiciones();
        /* Al entrar se recalcula el alto: la barra de arriba puede medir otra
           cosa que cuando se construyó el panel (y en el móvil es la diferencia
           entre que el editor quepa en pantalla o se salga). */
      }

      return r;

    };

  }

  window.MDS = window.MDS || {};

  window.MDS.editorMusicalUI = {

    importarDesdeBiblioteca: importarDesdeBiblioteca,

    /* Varias piezas de golpe desde la Biblioteca (botón «Añadir a Editor
       musical» de la barra de selección). */
    importarVariasDesdeBiblioteca: importarVariasDesdeBiblioteca,

    importarArchivo: importarArchivo,

      /* Importar desde URL: el audio llega ya decodificado (viene de
         `/api/importar-url`), así que no hay `File` que leer. Reutiliza el
         camino de siempre y, a diferencia de `importarArchivo`, avisa si
         falla en vez de dejar al que llama creyendo que todo fue bien. */
      anadirBufferAEditor: anadirBufferAEditor,
      /* MIDI: se exponen para que las pruebas puedan ejercitar la MISMA ruta
       * que los botones, en vez de una copia que se podría divergir. */
      importarMid: importarMid,
      importarMidComoAudio: importarMidComoAudio,
      exportarMid: exportarMid,
      escucharMid: escucharMid,
      pintarMidi: pintarMidi,
      /* .aup3: se exponen igual que el MIDI, para que las pruebas pasen por
         la misma ruta que los menús (y para que el editor profesional pueda
         ofrecer «Guardar .aup3» sin duplicar código). */
      importarAup3: importarAup3,
      guardarAup3: guardarAup3,

    init: init,

    state: state,

    /* Repintar los lienzos (onda de cada pista y regla de tiempo) sin tocar
       nada más. Lo usa el editor profesional cuando cambia los colores del
       área de trabajo: el color de la onda se lee de variables del documento
       y se cachea por tema, así que sin un repintado el cambio no se vería
       hasta la siguiente acción del usuario. También sirve para refrescar la
       onda cuando se cambia el tema con el editor abierto. */
    repintar: function () { renderAll(); },

    cerrarPista: cerrarPista,
    renombrarPista: renombrarPista,

    exportarMp3: exportarMp3

  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(init, 250); });

  else setTimeout(init, 250);



})();
