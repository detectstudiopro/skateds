/* MusicDetectStudio — Motor de idiomas.
 *
 * Idiomas: español, catalán, gallego y euskera.
 * El español es el original: si falta una clave en otro idioma se cae
 * al español, y si tampoco está se muestra la propia clave (para que se
 * vea qué falta, en vez de dejar un hueco en blanco).
 *
 * Uso desde el HTML:   <button data-i18n="btn.guardar">Guardar</button>
 *                      <input data-i18n-ph="ph.nombre" placeholder="…">
 * Uso desde el JS:     el("btn.guardar")   (o MDS.i18n.t)
 */
(function () {
  var ORDEN = ["es", "ca", "gl", "eu"];
  var NOMBRES = {
    es: "Español",
    ca: "Català",
    gl: "Galego",
    eu: "Euskera"
  };
  var CLAVE = "mds_idioma";

  var dic = { es: {}, ca: {}, gl: {}, eu: {} };
  var actual = "es";
  var oyentes = [];          // funciones a las que avisar al cambiar

  function limpio(s) {
    return String(s === null || s === undefined ? "" : s);
  }

  /* Buscar la clave en el idioma actual y, si no está, en español. */
  function t(clave, vars) {
    var v = dic[actual] && dic[actual][clave];
    if (v === undefined) v = dic.es[clave];
    if (v === undefined) v = clave;
    v = limpio(v);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        v = v.split("{" + k + "}").join(limpio(vars[k]));
      });
    }
    return v;
  }

  /* Igual que t(), pero para HTML: no escapa (los textos son nuestros). */
  function th(clave, vars) { return t(clave, vars); }

  function disponible(id) { return ORDEN.indexOf(id) >= 0; }

  function leerGuardado() {
    try {
      var v = window.localStorage.getItem(CLAVE);
      if (v && disponible(v)) return v;
    } catch (e) { /* modo privado: se ignora */ }
    var m = document.cookie.match(/(?:^|;\s*)mds_idioma=([a-z]{2})/);
    if (m && disponible(m[1])) return m[1];
    return null;
  }

  function guardar(id) {
    try { window.localStorage.setItem(CLAVE, id); } catch (e) {}
    document.cookie = "mds_idioma=" + id + ";path=/;max-age=31536000;samesite=lax";
  }

  /* Poner las traducciones en el DOM ya pintado. */
  function aplicar() {
    console.log("[i18n] aplicar() called, actual:", actual);
    var sel = "es";
    var raiz = document.documentElement;
    raiz.setAttribute("lang", actual);

    Array.prototype.forEach.call(
      document.querySelectorAll("[data-i18n]"), function (el) {
        sel = t(el.getAttribute("data-i18n"));
        if (el.hasAttribute("data-i18n-html")) {
          el.innerHTML = sel;
          return;
        }
        // Si el elemento tiene hijos (un desplegable, un <strong>…), poner
        // textContent los borraría. En ese caso se sustituye SOLO el
        // primer nodo de texto con contenido, que es la parte traducible
        // (el resto suele ser el hueco antes del campo de formulario).
        var hijos = el.childNodes;
        var destino = null;
        for (var i = 0; i < hijos.length; i++) {
          if (hijos[i].nodeType === 3 && hijos[i].nodeValue.trim()) {
            destino = hijos[i];
            break;
          }
        }
        if (!destino && hijos.length) return;   // no hay texto propio: no tocar
        if (destino) destino.nodeValue = sel;
        else el.textContent = sel;
      });
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-i18n-ph]"), function (el) {
        el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph")));
      });
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-i18n-title]"), function (el) {
        el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
      });
    var docT = document.querySelector("title[data-i18n-title-doc]");
    if (docT) docT.textContent = t(docT.getAttribute("data-i18n-title-doc"));
  }

  /* Cambiar de idioma: se repinta el DOM y se avisa a los módulos JS
     para que vuelvan a pintar lo que generan dinámicamente. */
  function fijar(id, sinGuardar) {
    if (!disponible(id)) return actual;
    actual = id;
    if (!sinGuardar) guardar(id);
    aplicar();
    var selEl = document.getElementById("sel-idioma");
    if (selEl) selEl.value = id;
    oyentes.forEach(function (f) {
      try { f(id); } catch (e) {}
    });
    return id;
  }

  function alCambiar(f) { oyentes.push(f); }

  function pintarSelector() {
    var sel = document.getElementById("sel-idioma");
    if (!sel || sel.dataset.yaPintado) return;
    sel.innerHTML = ORDEN.map(function (id) {
      return '<option value="' + id + '"' + (id === actual ? " selected" : "") +
             ">" + NOMBRES[id] + "</option>";
    }).join("");
    sel.dataset.yaPintado = "1";
    sel.onchange = function () { fijar(sel.value); };
  }

  function init() {
    var guardado = leerGuardado();
    actual = guardado || "es";
    try {
      var nav = (window.navigator.languages || [window.navigator.language || "es"])
        .join(",").toLowerCase();
      if (!guardado) {
        // Antes se autodetectaba con el idioma del navegador, pero entonces
        // la app se abría en gallego o catalán según el ordenador de cada
        // usuario, que desconcierta. Ahora el idioma por defecto es español y
        // cada uno elige el suyo arriba (y se recuerda). Para volver a
        // autodetectar, quita los tres «if» de aquí.
        actual = "es";
      }
    } catch (e) {}
    aplicar();
    pintarSelector();
  }

  window.MDS = window.MDS || {};
  MDS.i18n = {
    ORDEN: ORDEN,
    NOMBRES: NOMBRES,
    dic: dic,
    t: t,
    th: th,
    aplicar: aplicar,
    fijar: fijar,
    init: init,
    alCambiar: alCambiar,
    get actual() { return actual; },
    set dicES(v) { dic.es = v || {}; },
    set dicCA(v) { dic.ca = v || {}; },
    set dicGL(v) { dic.gl = v || {}; },
    set dicEU(v) { dic.eu = v || {}; }
  };

  /* Atajo corto y cómodo para el resto de la app. */
  window.el = function (clave, vars) { return t(clave, vars); };

  /* T() traduce desde el JavaScript, con texto de reserva.
   *
   * El motor solo puede traducir el HTML ya pintado al arrancar. Todo lo que
   * el JavaScript escribe después (tablas, avisos, mensajes de las cajas) se
   * quedaba en español para siempre, y por eso al cambiar de idioma se veían
   * las pantallas a medias. Con T() cada uno de esos textos se pide al
   * diccionario y sale en el idioma que esté puesto.
   *
   * El segundo parámetro es el texto por si faltara la traducción: es mejor
   * ver el español que un hueco vacío, y de paso se ve qué falta por traducir.
   */
  window.T = function (clave, porDefecto, tercero) {
    /* Admite las dos formas que hacen falta:
     *   T("clave")                    → solo la traducción
     *   T("clave", "texto de reserva")→ si falta, el texto de reserva
     *   T("clave", {t: "2027"})       → con variables {t}, {f}…
     * Si además se quiere variable Y reserva: T("clave", {t: x}, "reserva").
     *
     * Y TAMBIÉN la que se usa en el importador y en otros sitios, que es la
     * misma con los dos últimos al revés: T("clave", "reserva", {t: x}).
     * Antes ese tercer argumento se guardaba como reserva y las variables se
     * ignoraban: la clave existe en el diccionario, se devolvía tal cual y el
     * usuario veía las llaves en crudo («No se pudo descargar el vídeo: {e}»).
     * Se arregla aquí, en un único sitio, en vez de en cada llamada. */
    var variables = null;
    var reserva;
    if (porDefecto && typeof porDefecto === "object") {
      variables = porDefecto;
    } else {
      reserva = porDefecto;
    }
    if (tercero !== undefined) {
      if (tercero && typeof tercero === "object") {
        variables = tercero;                 // (clave, vars, reserva)
      } else if (typeof tercero === "string") {
        reserva = tercero;                   // (clave, es, ca): el último manda
      }
    }
    var v = t(clave, variables);
    if (v === clave || v === "" || v === null || v === undefined) {
      /* La clave no está en ningún diccionario: sale el texto de reserva.
       * El reserva TAMBIÉN puede llevar variables («{n} archivo(s)…»): sin
       * esta sustitución el usuario ve las llaves en crudo, tal como pasó
       * al importar sin proyecto. */
      var r = (reserva !== undefined && reserva !== null) ? reserva : clave;
      if (variables) {
        Object.keys(variables).forEach(function (k) {
          r = r.split("{" + k + "}").join(limpio(variables[k]));
        });
      }
      return r;
    }
    return v;
  };
})();