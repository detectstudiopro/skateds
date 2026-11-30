/* MusicDetectStudio — Editor profesional: el Editor musical a pantalla grande.

 * QUÉ ES Y QUÉ NO ES
 * Esto no es un editor nuevo: es una FORMA DE PRESENTAR el que ya existe. El
 * Editor musical de SkateDS (modelo + motor + persistencia, y sus ~187
 * funciones de interfaz) está hecho y probado; lo que no tenía era sitio para
 * trabajar con él. Esta ventana se lo da.
 *
 * POR QUÉ SE HACE FLOTAR LA SECCIÓN Y NO SE MUEVE EL NODO
 * La primera versión movía `#em-raiz` a un contenedor flotante. Funcionaba a
 * medias: el editor se inyecta su propio tema con selectores del tipo
 * «#sec-editor-musical #em-raiz», y al sacar el nodo de ese ámbito perdía TODAS
 * esas reglas —la barra de pistas se desmontaba, los paneles aparcados
 * volvían a la página y el resultado era un mosaico sin sentido.
 *
 * Haciendo flotar la SECCIÓN ENTERA el nodo no se mueve de su sitio en el DOM:
 * el tema sigue aplicando, los listeners siguen en su sitio y el editor se ve
 * exactamente igual que en la pestaña, solo que ocupando la pantalla. Al cerrar
 * se quita la clase y la sección vuelve a ser una sección normal de la página.
 */
(function () {
  "use strict";

  var ID_SECCION = "sec-editor-musical";
  var CLASE_FLOTANDO = "em-pro-flotando";
  var CLASE_MAX = "em-pro-max";
  var CLASE_SIN_PANEL = "em-pro-sin-panel";
  var ID_BARRA = "em-pro-barra";
  var CLAVE_PANEL = "mds_editor_panel";
  var ID_BTN_PANEL = "em-pro-panel";

  var maximizado = false;

  function $(id) { return document.getElementById(id); }

  function T(clave, porDefecto) {
    if (window.T) return window.T(clave, porDefecto);
    return porDefecto;
  }

  function seccion() { return $(ID_SECCION); }

  /* ------------------------------------------------------------------ */
  /* Barra de ventana                                                      */
  /* ------------------------------------------------------------------ */

  function _barra() {
    var b = $(ID_BARRA);
    if (b) return b;

    b = document.createElement("div");
    b.className = "em-pro-barra";
    b.id = ID_BARRA;

    var t = document.createElement("strong");
    t.className = "em-pro-titulo";
    t.textContent = T("em.pro.titulo", "Editor profesional");
    b.appendChild(t);

    var info = document.createElement("span");
    info.className = "em-pro-info";
    info.id = "em-pro-info";
    b.appendChild(info);

    var sep = document.createElement("span");
    sep.className = "em-pro-sep";
    b.appendChild(sep);

    var bPanel = document.createElement("button");
    bPanel.type = "button";
    bPanel.className = "em-pro-btn";
    bPanel.id = "em-pro-panel";
    bPanel.textContent = T("em.pro.panel", "Panel");
    bPanel.title = T("em.pro.panelTitulo", "Mostrar u ocultar el panel de sesión");
    bPanel.onclick = alternarPanel;
    b.appendChild(bPanel);

    var bMax = document.createElement("button");
    bMax.type = "button";
    bMax.className = "em-pro-btn";
    bMax.id = "em-pro-max";
    bMax.textContent = T("em.pro.ampliar", "Ampliar");
    bMax.title = T("em.pro.ampliarTitulo", "Ocupar toda la pantalla");
    bMax.onclick = alternar;
    b.appendChild(bMax);

    var bCerrar = document.createElement("button");
    bCerrar.type = "button";
    bCerrar.className = "em-pro-btn em-pro-cerrar";
    bCerrar.id = "em-pro-cerrar";
    bCerrar.textContent = "✕ " + T("comun.cerrar", "Cerrar");
    bCerrar.title = T("em.pro.cerrarTitulo", "Volver a la pestaña");
    bCerrar.onclick = cerrar;
    b.appendChild(bCerrar);

    return b;
  }

  /* ------------------------------------------------------------------ */
  /* Composición del interior: pistas + panel de sesión en fila            */
  /* ------------------------------------------------------------------ */

  /* `#em-raiz` es una columna: menús, herramientas, medidores, transporte,
   * pistas, estado y —AL FINAL— el panel de sesión (421 px). En la pestaña
   * eso está bien porque la sección hace scroll; en la ventana no: el panel
   * se comía la mitad de la pantalla, la barra de estado quedaba en medio y
   * el scroll terminaba a 274 px de los menús (el editor «no se veía»).
   *
   * Al ABRIR se envuelven `.em-contenedor` (pistas) y `#em-lado-carga`
   * (sesión) en un `.em-pro-cuerpo` que pasa a fila: pistas a la izquierda
   * con todo el alto, panel a la derecha. Al CERRAR se devuelve el DOM al
   * orden exacto de buildLayout, así la pestaña queda idéntica a como
   * estaba. Los selectores del tema (`#sec-editor-musical #em-raiz …`) no
   * se tocan: los nodos siguen dentro del mismo ámbito. */
  function componer() {
    var raiz = $("em-raiz");
    if (!raiz) return;
    var cont = raiz.querySelector(":scope > .em-contenedor");
    var lado = $("em-lado-carga");
    /* Si el editor aún no ha montado su árbol no hay nada que envolver: se
       reintenta en el setTimeout de abrir(). */
    if (!cont || !lado) return;

    var cuerpo = raiz.querySelector(".em-pro-cuerpo");
    if (!cuerpo) {
      cuerpo = document.createElement("div");
      cuerpo.className = "em-pro-cuerpo";
      cont.parentNode.insertBefore(cuerpo, cont);
    }
    if (cont.parentNode !== cuerpo) cuerpo.appendChild(cont);
    if (lado.parentNode !== cuerpo) cuerpo.appendChild(lado);
    raiz.scrollTop = 0;
    coloresLienzo(true);
  }

  /* Restaura el orden original: `.em-contenedor` vuelve a ser hijo directo
   * justo ANTES de la barra de estado (que es el orden que buildLayout
   * espera con `:scope > .em-contenedor`), y el panel de sesión vuelve a su
   * sitio, justo antes del contenedor vacío `#em-contenedor`. */
  function descomponer() {
    var raiz = $("em-raiz");
    if (!raiz) return;
    var cuerpo = raiz.querySelector(".em-pro-cuerpo");
    if (!cuerpo) return;

    var cont = cuerpo.querySelector(":scope > .em-contenedor");
    var lado = $("em-lado-carga");
    var status = $("em-statusmp");
    if (cont) {
      if (status && status.parentNode === raiz) raiz.insertBefore(cont, status);
      else raiz.insertBefore(cont, raiz.firstChild);
    }
    var ref = $("em-contenedor");
    if (lado) {
      if (ref && ref.parentNode === raiz) raiz.insertBefore(lado, ref);
      else raiz.appendChild(lado);
    }
    if (cuerpo.parentNode) cuerpo.parentNode.removeChild(cuerpo);
  }

  /* ------------------------------------------------------------------ */
  /* Colores del lienzo mientras la ventana está abierta                  */
  /* ------------------------------------------------------------------ */

  /* La onda, la regla y el fondo de pista NO los pinta el CSS: el motor los
   * dibuja en el lienzo leyendo variables del DOCUMENTO (varCSS hace
   * getComputedStyle(document.documentElement)). Unas variables con alcance
   * `.em-pro-flotando` no llegarían hasta ahí, así que mientras la ventana
   * está abierta se cambian en el <html> —y se devuelven al cerrar— para que
   * el área de trabajo se vuelva AZUL SOBRE GRIS, que es el aspecto de un
   * editor de audio de verdad y no de una pestaña web.
   *
   * Son variables que SOLO usa el editor musical (comprobado: nadie más las
   * lee), así que el cambio no tiñe ninguna otra sección. Al cerrar se
   * quitan y el <html> vuelve exactamente a lo que dicen las hojas. */
  var VARS_LIENZO = {
    claro: {
      "--pista-bg": "#d3d3d8", "--onda-linea": "#8f8f96", "--onda-rejilla": "#e2e2e6",
      "--onda-trazo": "#1e3f8f", "--regla-bg": "#dcdce0", "--regla-fg": "#33333a",
      "--regla-linea": "#8f8f96"
    },
    oscuro: {
      "--pista-bg": "#2b2c31", "--onda-linea": "#6f7076", "--onda-rejilla": "#33343a",
      "--onda-trazo": "#8fb4e8", "--regla-bg": "#34343a", "--regla-fg": "#d6d6da",
      "--regla-linea": "#6f7076"
    }
  };

  var vigiTema = null;

  function esDia() { return document.documentElement.getAttribute("data-tema") === "dia"; }

  /* El color de la onda lo pinta el motor leyendo las variables del documento
     y cacheándolas por tema: al cambiarlas hay que pedirle un repintado o el
     lienzo se quedaría con los colores de antes. */
  function repintarEditor() {
    var ui = window.MDS && window.MDS.editorMusicalUI;
    if (ui && typeof ui.repintar === "function") {
      try { ui.repintar(); } catch (e) { /* el editor aún no está listo */ }
    }
  }

  function coloresLienzo(aplicar) {
    var raizDoc = document.documentElement;
    if (aplicar) {
      var juego = esDia() ? VARS_LIENZO.claro : VARS_LIENZO.oscuro;
      Object.keys(juego).forEach(function (k) { raizDoc.style.setProperty(k, juego[k]); });
      /* Si el usuario cambia el tema con la ventana abierta, el juego cambia
         con él: si no, la onda se quedaría con los colores de antes. */
      if (!vigiTema && window.MutationObserver) {
        vigiTema = new MutationObserver(function () { coloresLienzo(true); repintarEditor(); });
        vigiTema.observe(raizDoc, { attributes: true, attributeFilter: ["data-tema"] });
      }
    } else {
      Object.keys(VARS_LIENZO.claro).forEach(function (k) { raizDoc.style.removeProperty(k); });
      if (vigiTema) { vigiTema.disconnect(); vigiTema = null; }
    }
    repintarEditor();
  }

  /* ------------------------------------------------------------------ */
  /* Abrir / cerrar                                                        */
  /* ------------------------------------------------------------------ */

  function abrir() {
    var s = seccion();
    if (!s) return;
    if (s.classList.contains(CLASE_FLOTANDO)) return;

    /* La barra de ventana va al FINAL de la sección, no al principio: el
       editor ya tiene su propia barra de menús arriba y poner otra encima la
       empujaría fuera de la pantalla en portátiles pequeños. */
    s.appendChild(_barra());
    s.classList.add(CLASE_FLOTANDO);
    document.body.classList.add("em-pro-abierto");
    componer();
    aplicarPanel(s);
    _info();
    /* El editor mide sus lienzos al pintar. Al cambiar de ancho hace falta un
       repintado; se dispara un resize, que es su vía oficial. */
    setTimeout(function () {
      componer();                /* por si el árbol se montó tarde */
      repintarEditor();          /* lienzos con el tamaño y los colores nuevos */
      window.dispatchEvent(new Event("resize"));
    }, 80);
  }

  function cerrar() {
    var s = seccion();
    if (!s) return;
    coloresLienzo(false);
    s.classList.remove(CLASE_FLOTANDO);
    s.classList.remove(CLASE_MAX);
    /* La preferencia del panel se guarda, pero la clase se quita: la pestaña
       tiene que quedarse exactamente como estaba. */
    s.classList.remove(CLASE_SIN_PANEL);
    document.body.classList.remove("em-pro-abierto");
    descomponer();
    var b = $(ID_BARRA);
    if (b && b.parentNode) b.parentNode.removeChild(b);
    maximizado = false;
    window.dispatchEvent(new Event("resize"));
  }

  function alternar() {
    var s = seccion();
    if (!s || !s.classList.contains(CLASE_FLOTANDO)) return;
    maximizado = !maximizado;
    s.classList.toggle(CLASE_MAX, maximizado);
    var b = $("em-pro-max");
    if (b) {
      b.textContent = maximizado
        ? T("em.pro.reducir", "Reducir")
        : T("em.pro.ampliar", "Ampliar");
    }
    _info();
    setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 80);
  }

  /* ---- Panel de sesión: mostrarlo u ocultarlo -------------------------
     En la ventana profesional el panel ocupa 276 px a la derecha. Quien
     prefiera darle todo el ancho a las pistas lo plega con este botón, y la
     elección se recuerda (localStorage) para no tener que plegarlo cada vez.
     Fuera de la ventana la clase no hace nada: la pestaña no cambia. */
  function panelVisible() {
    try { return localStorage.getItem(CLAVE_PANEL) !== "no"; } catch (e) { return true; }
  }

  function aplicarPanel(s) {
    if (!s) return;
    s.classList.toggle(CLASE_SIN_PANEL, !panelVisible());
    var b = $(ID_BTN_PANEL);
    if (b) {
      b.setAttribute("aria-pressed", panelVisible() ? "true" : "false");
      b.textContent = panelVisible()
        ? T("em.pro.panel", "Panel")
        : T("em.pro.panelOculto", "Panel ✕");
    }
  }

  function alternarPanel() {
    var s = seccion();
    if (!s) return;
    try { localStorage.setItem(CLAVE_PANEL, panelVisible() ? "no" : "si"); } catch (e) { /* sin storage */ }
    aplicarPanel(s);
    _info();
    setTimeout(function () {
      window.dispatchEvent(new Event("resize"));
      repintarEditor();
    }, 80);
  }

  function _info() {
    var info = $("em-pro-info");
    if (!info) return;
    info.textContent = "· " + (maximizado
      ? T("em.pro.pantallaCompleta", "Pantalla completa")
      : T("em.pro.ventanaGrande", "Ventana grande"));
  }

  /* ------------------------------------------------------------------ */

  function init() {
    var b = $("em-pro-abrir");
    if (b && !b._wiredPro) {
      b._wiredPro = true;
      b.addEventListener("click", abrir);
    }
    document.addEventListener("keydown", function (e) {
      var s = seccion();
      if (e.key === "Escape" && s && s.classList.contains(CLASE_FLOTANDO)) {
        e.stopPropagation();
        cerrar();
      }
    });
  }

  window.MDS = window.MDS || {};
  MDS.editorProfesional = {
    init: init,
    abrir: abrir,
    cerrar: cerrar,
    alternar: alternar,
    abierto: function () {
      var s = seccion();
      return !!(s && s.classList.contains(CLASE_FLOTANDO));
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(init, 300); });
  } else {
    setTimeout(init, 300);
  }
})();
