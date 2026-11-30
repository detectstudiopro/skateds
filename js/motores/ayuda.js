/* MusicDetectStudio — Ayuda contextual «¿Qué es esto?» (F0).
 *
 * Un modo que explica CUALQUIER elemento de la interfaz con palabras
 * sencillas (para unos 10 años): qué es, para qué sirve, qué se puede hacer
 * con él y cómo se usa, con ejemplo cuando aporte.
 *
 * Cómo funciona:
 *   · La persona activa el modo (de momento con la tecla «?»; el botón de la
 *     barra llegará cuando index.html esté libre) y pulsa un elemento.
 *   · El clic se intercepta en fase de captura: la acción real NO se ejecuta.
 *   · Se resuelve QUÉ es (dataset.ayuda → closest → grupos SVG → regiones
 *     canvas → mensaje honesto) y se muestra la explicación con el elemento
 *     resaltado. Después, el modo se apaga solo (nadie se queda atrapado).
 *   · Con el modo OFF, la app es idéntica a la de siempre: ni un listener.
 *
 * Los TEXTOS no viven aquí: viven en js/i18n/dic_*.js (ayuda.<id>.<campo>).
 * Aquí solo vive el REGISTRO de ids y la maquinaria. Si un elemento no tiene
 * explicación, se dice en voz alta («Aún no tengo explicación para esto»):
 * jamás se inventa y jamás se deja la pantalla vacía.
 *
 * Para las pruebas (node herramientas/ayuda_prueba.js): la lógica pura
 * (resolver, textos, regiones) no toca `document`; el DOM solo se usa en
 * las funciones de modo, marcadas abajo.
 */
(function (raiz) {
  "use strict";

  var PREFIJO = "ayuda.";
  var CAMPOS = ["que", "sirve", "hago", "uso"];   // "ejemplo" es opcional
  var MENSAJE_HONESTO = "ayuda.sinExplicacion";

  /* Ids con explicación registrada. Añadir una función nueva = añadir su id
   * aquí + sus 5 textos en los 4 diccionarios (lo comprueba la suite). */
  var REGISTRO = {
    "btn-analizar": true,
    "energia-linea": true,
    "nav-biblioteca": true,
    "caja-aviso": true,
    "sel-tema-frag": true,
    /* Menús y acciones de la interfaz */
    "dispositivos-audio": true,
    "atajos": true,
    "ver-registro": true,
    "manual": true,
    "acerca-de": true,
    "diagnostico": true
  };

  /* Grupos SVG del timeline y del mapa de energía: granularidad inmediata
   * sin tocar el pintado. La clase ya existe en el SVG; aquí solo se dice
   * a qué id de ayuda corresponde cada una. */
  var GRUPOS_SVG = {
    "energia-group": "energia-linea",
    "secciones-group": null,      // textos en F2 (de momento: mensaje honesto)
    "marcadores-group": null,     // textos en F2
    "elementos-group": null,      // textos en F2
    "cursor-group": null,         // textos en F2
    "timeline-ruler-group": null, // textos en F2
    "tl-secciones-group": null    // textos en F2
  };

  /* Regiones del canvas del editor (el canvas no tiene hijos DOM: se explica
   * por ZONAS, no por píxeles). Cada región: {id, x0, y0, x1, y1} en las
   * mismas unidades que usa el pintado; se enlazan en F3. */
  var REGIONES_CANVAS = [];

  /* ------------------------------------------------------------------
   * Lógica pura (sin document: testeable en node)
   * ---------------------------------------------------------------- */

  function clave(id, campo) { return PREFIJO + id + "." + campo; }

  function registrado(id) {
    /* Los data-ayuda en el HTML vienen con prefijo "ayuda." pero el REGISTRO
     * usa claves sin prefijo. Se quita el prefijo si existe. */
    var clave = id;
    if (clave.indexOf('ayuda.') === 0) clave = clave.slice(6);
    return !!REGISTRO[clave];
  }

  /* Lee los 5 campos con T(). Si T devuelve la propia clave, ese campo
   * falta (así funciona T: sin traducción muestra la clave). */
  function textos(id, T) {
    var out = {}, i, c, v;
    for (i = 0; i < CAMPOS.length; i++) {
      c = CAMPOS[i];
      v = T(clave(id, c), null);
      out[c] = (v === clave(id, c)) ? null : v;
    }
    v = T(clave(id, "ejemplo"), null);
    out.ejemplo = (v === clave(id, "ejemplo")) ? null : v;
    return out;
  }

  function completo(id, T) {
    var t = textos(id, T), i;
    for (i = 0; i < CAMPOS.length; i++) {
      if (!t[CAMPOS[i]]) return false;
    }
    return true;
  }

  /* Variables dinámicas: data-ayuda-vars='{"nombre":"Vals"}'. Si el JSON
   * viene roto, se ignora (mejor sin variables que sin explicación). */
  function leerVars(nodo) {
    try {
      var crudo = nodo.dataset ? nodo.dataset.ayudaVars : null;
      if (!crudo) return null;
      var v = JSON.parse(crudo);
      return (v && typeof v === "object") ? v : null;
    } catch (e) {
      return null;
    }
  }

  /* Resolución de un clic, en el orden del encargo:
   *   1. dataset.ayuda del propio elemento
   *   2. closest('[data-ayuda]') (cubre hijos sin marcar)
   *   3. grupos SVG (clases semánticas que ya existen)
   *   4. canvas → NO aquí (necesita coordenadas: resolverPunto)
   *   5. null → mensaje honesto (lo pone explicar()) */
  function resolverNodo(nodo) {
    if (!nodo) return null;
    if (nodo.dataset && nodo.dataset.ayuda) return nodo.dataset.ayuda;
    var anc = null;
    try {
      anc = (typeof nodo.closest === "function")
        ? nodo.closest("[data-ayuda]") : null;
    } catch (e) { anc = null; }
    if (anc && anc.dataset && anc.dataset.ayuda) return anc.dataset.ayuda;
    var clase;
    for (clase in GRUPOS_SVG) {
      if (!Object.prototype.hasOwnProperty.call(GRUPOS_SVG, clase)) continue;
      try {
        if (typeof nodo.closest === "function" && nodo.closest("." + clase)) {
          return GRUPOS_SVG[clase];   // puede ser null → mensaje honesto
        }
      } catch (e) { /* seguir con la siguiente clase */ }
    }
    if (nodo.classList && typeof nodo.classList.contains === "function") {
      for (clase in GRUPOS_SVG) {
        if (!Object.prototype.hasOwnProperty.call(GRUPOS_SVG, clase)) continue;
        try {
          if (nodo.classList.contains(clase)) return GRUPOS_SVG[clase];
        } catch (e) { /* seguir */ }
      }
    }
    /* Cajas de aviso genéricas (.aviso): también son explicables. */
    try {
      if (typeof nodo.closest === "function" && nodo.closest(".aviso")) {
        return "caja-aviso";
      }
    } catch (e) { /* nada */ }
    return null;
  }

  /* Punto (x,y) dentro del rectángulo del canvas → id de región o null.
   * Puro: las regiones se inyectan (en F3 las enlaza el editor). */
  function resolverPunto(x, y, regiones) {
    var rs = regiones || REGIONES_CANVAS, i, r;
    for (i = 0; i < rs.length; i++) {
      r = rs[i];
      if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return r.id;
    }
    return null;
  }

  /* Construye la explicación o el mensaje honesto. Nunca devuelve vacío. */
  function explicar(id, T, vars) {
    if (!id || !registrado(id) || !completo(id, T)) {
      var mh = T(MENSAJE_HONESTO, null);
      return { honesto: true,
               texto: (mh === MENSAJE_HONESTO)
                 ? "Aún no tengo explicación para esto."
                 : mh };
    }
    function conVars(campo) {
      var t = textos(id, T)[campo];
      if (t && vars) {
        Object.keys(vars).forEach(function (k) {
          t = t.split("{" + k + "}").join(String(vars[k]));
        });
      }
      return t;
    }
    var t = textos(id, T), ej = t.ejemplo;
    if (ej && vars) {
      Object.keys(vars).forEach(function (k) {
        ej = ej.split("{" + k + "}").join(String(vars[k]));
      });
    }
    return { honesto: false,
             que: conVars("que"), sirve: conVars("sirve"),
             hago: conVars("hago"), uso: conVars("uso"), ejemplo: ej };
  }

  /* ------------------------------------------------------------------
   * Modo ayuda (DOM; no se prueba en node, se revisa por lectura)
   * ---------------------------------------------------------------- */

  var activo = false;
  var realce = null;    // div del contorno
  var caja = null;      // panel de la explicación
  var rePintar = null;  // {id, vars} de lo mostrado, para cambio de idioma

  function T() {
    var M = raiz.MDS;
    if (M && M.i18n && typeof M.i18n.t === "function") {
      var f = M.i18n.t;
      return function (c, r) { return f(c, r === null ? undefined : r); };
    }
    return function (c) { return c; };
  }

  function estaActivo() { return activo; }

  function activar() {
    if (activo || typeof document === "undefined") return false;
    activo = true;
    document.addEventListener("click", alClic, true);
    document.addEventListener("keydown", alTecla, true);
    avisarActivacion();
    return true;
  }

  function desactivar() {
    if (!activo) return;
    activo = false;
    if (typeof document !== "undefined") {
      document.removeEventListener("click", alClic, true);
      document.removeEventListener("keydown", alTecla, true);
    }
    quitarRealce();
    quitarCaja();
    rePintar = null;
  }

  function alTecla(ev) {
    if (ev.key === "Escape") { desactivar(); }
    /* La tecla «?» activa el modo (el botón de la barra llegará con F1).
     * No se intercepta nada más: el resto del teclado sigue igual. */
    if (!activo && (ev.key === "?" || ev.key === "¿")) { activar(); }
  }

  function alClic(ev) {
    if (!activo) return;
    ev.stopPropagation();
    ev.preventDefault();
    var id = resolverNodo(ev.target);
    if (!id && ev.target && ev.target.getBoundingClientRect) {
      var r = ev.target.getBoundingClientRect();
      id = resolverPunto(ev.clientX - r.left, ev.clientY - r.top, null);
    }
    mostrar(id ? explicar(id, T(), leerVars(ev.target)) : explicar(null, T()),
            id ? leerVars(ev.target) : null, ev.target, id);
    desactivar();   // después de explicar, el modo se apaga solo
  }

  function resaltar(el) {
    quitarRealce();
    if (!el || !el.getBoundingClientRect || typeof document === "undefined") {
      return;
    }
    var r = el.getBoundingClientRect();
    realce = document.createElement("div");
    realce.setAttribute("data-ayuda-realce", "1");
    realce.style.cssText =
      "position:fixed;left:" + (r.left - 3) + "px;top:" + (r.top - 3) +
      "px;width:" + (r.width + 6) + "px;height:" + (r.height + 6) +
      "px;border:3px solid #f5a623;border-radius:6px;pointer-events:none;" +
      "z-index:99999;box-shadow:0 0 0 9999px rgba(0,0,0,.25);";
    document.body.appendChild(realce);
    try { el.scrollIntoView({ block: "nearest" }); } catch (e) { /* nada */ }
  }

  function quitarRealce() {
    if (realce && realce.parentNode) realce.parentNode.removeChild(realce);
    realce = null;
  }

  function quitarCaja() {
    if (caja && caja.parentNode) caja.parentNode.removeChild(caja);
    caja = null;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function mostrar(exp, vars, el, id) {
    quitarCaja();
    if (typeof document === "undefined") return;
    resaltar(el);
    rePintar = { id: id, vars: vars || null };
    caja = document.createElement("div");
    caja.setAttribute("data-ayuda-caja", "1");
    caja.className = "aviso";
    caja.style.cssText = "position:fixed;z-index:100000;";
    pintarCaja();
    document.body.appendChild(caja);
    var btn = caja.querySelector("[data-ayuda-cerrar]");
    if (btn) {
      btn.addEventListener("click", function () {
        quitarRealce(); quitarCaja(); rePintar = null;
      });
    }
  }

  function pintarCaja() {
    if (!caja) return;
    var exp = rePintar && rePintar.id
      ? explicar(rePintar.id, T(), rePintar.vars)
      : explicar(null, T());
    var h;
    if (exp.honesto) {
      h = "<p><strong>" + esc(T("ayuda.titulo", "¿Qué es esto?")) + "</strong> " +
          esc(exp.texto) + "</p>";
    } else {
      h = "<p><strong>" + esc(T("ayuda.titulo", "¿Qué es esto?")) + "</strong></p>" +
          "<p><strong>" + esc(T("ayuda.cabQue", "Qué es")) + ".</strong> " +
          esc(exp.que) + "</p>" +
          "<p><strong>" + esc(T("ayuda.cabSirve", "Para qué sirve")) + ".</strong> " +
          esc(exp.sirve) + "</p>" +
          "<p><strong>" + esc(T("ayuda.cabHago", "Qué puedes hacer")) + ".</strong> " +
          esc(exp.hago) + "</p>" +
          "<p><strong>" + esc(T("ayuda.cabUso", "Cómo se usa")) + ".</strong> " +
          esc(exp.uso) + "</p>";
      if (exp.ejemplo) {
        h += "<p><strong>" + esc(T("ayuda.cabEjemplo", "Ejemplo")) + ".</strong> " +
             esc(exp.ejemplo) + "</p>";
      }
    }
    h += '<div class="botones"><button type="button" class="primario" ' +
         'data-ayuda-cerrar>' + esc(T("ayuda.cerrar", "Vale")) + "</button></div>";
    caja.innerHTML = h;
  }

  function alCambioIdioma() { pintarCaja(); }

  function init() {
    if (typeof document === "undefined") return false;
    var M = raiz.MDS;
    if (M && M.i18n && typeof M.i18n.alCambiar === "function") {
      try { M.i18n.alCambiar(alCambioIdioma); } catch (e) { /* nada */ }
    }
    return true;
  }

  var API = {
    /* Lógica pura (testeable): */
    REGISTRO: REGISTRO,
    GRUPOS_SVG: GRUPOS_SVG,
    REGIONES_CANVAS: REGIONES_CANVAS,
    CAMPOS: CAMPOS,
    MENSAJE_HONESTO: MENSAJE_HONESTO,
    clave: clave,
    registrado: registrado,
    textos: textos,
    completo: completo,
    leerVars: leerVars,
    resolverNodo: resolverNodo,
    resolverPunto: resolverPunto,
    explicar: explicar,
    /* Modo (DOM): */
    estaActivo: estaActivo,
    activar: activar,
    desactivar: desactivar,
    init: init
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  } else {
    raiz.MDS = raiz.MDS || {};
    raiz.MDS.motores = raiz.MDS.motores || {};
    raiz.MDS.motores.ayuda = API;
  }
})(typeof window !== "undefined" ? window : this);
