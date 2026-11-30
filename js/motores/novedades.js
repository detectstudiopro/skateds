/* MusicDetectStudio — Novedades de la versión.
 *
 * El contenido y los contadores viven en el SERVIDOR (`/api/novedades`), no
 * en el navegador: lo que se ve, cuántas veces se ve y a quién se le muestra
 * se decide allí. Concretamente:
 *
 *   · AUDIENCIA: el servidor quita los mensajes marcados `solo_admin` cuando
 *     la sesión no es de administrador. No es un ajuste de interfaz.
 *   · CONTADORES: por usuario y por novedad, con un margen de segundos para
 *     que una recarga no cuente dos veces.
 *   · FRECUENCIA: cada novedad tiene su máximo de visualizaciones.
 *
 * Este módulo solo presenta:
 *   1. AVISO AUTOMÁTICO: la primera novedad que al usuario le quede por ver,
 *      con cuenta atrás y cierre por X / Escape / fondo.
 *   2. BOTÓN FIJO «Novedades»: consulta sin cuenta atrás de las novedades
 *      activas, incluidas las anteriores.
 */
window.MDS = window.MDS || {};
MDS.novedades = (function () {

  var CLAVE_SESION = "mds_novedad_sesion";   // cero recargas dobles en la pestaña
  var segundos = 10;
  var datos = null;        // novedades ACTIVAS: lo que alimenta el aviso
  var historial = null;    // activas + anteriores: solo para el botón fijo
  var cierre = null;

  function T(clave, porDefecto, vars) {
    if (window.T) return window.T(clave, porDefecto, vars);
    return porDefecto;
  }

  /* `todas` pide también el histórico (versiones ya retiradas): lo usa el
     botón fijo. El aviso automático llama siempre sin él, para no dispararse
     con notas de versiones antiguas. */
  function cargar(todas) {
    var url = "/api/novedades" + (todas ? "?todas=1" : "");
    return fetch(url, {cache: "no-store"})
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) return null;
        if (todas) {
          historial = j;
        } else {
          datos = j;
          try { segundos = Math.max(3, Math.min(60, parseInt(j.segundos, 10) || 10)); }
          catch (e) { segundos = 10; }
        }
        return j;
      })
      .catch(function () { return null; });
  }

  /* Novedades que aún le quedan por ver a este usuario. */
  function pendientes() {
    return ((datos && datos.novedades) || []).filter(function (n) {
      return (n.restantes || 0) > 0;
    });
  }

  /* Todas las que se pueden consultar con el botón fijo: las activas y, si el
     servidor las manda, las de versiones anteriores. */
  function activas() {
    var fuente = historial || datos;
    return ((fuente && fuente.novedades) || []).slice();
  }

  /* Fecha AAAA-MM-DD → DD-MM-AAAA, como pide el formato del encabezado. */
  function fechaLarga(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? (m[3] + "-" + m[2] + "-" + m[1]) : "";
  }

  function cabeceraDe(n) {
    var base = T("novedades.titulo", "Novedades de la versión");
    var f = fechaLarga(n.fecha);
    return base + " " + (n.version || "") + (f ? " — " + f : "");
  }

  function quitarCaja() {
    if (cierre) { clearInterval(cierre); cierre = null; }
    var vieja = document.getElementById("novedades-modal");
    if (vieja && vieja.parentNode) vieja.parentNode.removeChild(vieja);
  }

  function li(texto, esAdmin) {
    var n = document.createElement("li");
    n.textContent = texto;
    if (esAdmin) {
      var etq = document.createElement("em");
      etq.style.cssText = "opacity:.7;font-style:normal;font-size:.9em";
      etq.textContent = " " + T("novedades.soloAdmin", "(administración)");
      n.appendChild(etq);
    }
    return n;
  }

  function cuerpoDe(lista) {
    var caja = document.createElement("div");
    if (!lista.length) {
      var p = document.createElement("p");
      p.className = "ayuda";
      p.textContent = T("novedades.sinNotas",
        "No hay notas guardadas para esta versión.");
      caja.appendChild(p);
      return caja;
    }
    lista.forEach(function (n, indice) {
      var bloque = document.createElement("div");
      bloque.style.marginBottom = indice === lista.length - 1 ? "0" : "16px";
      /* Con VARIAS novedades (panel de consulta), cada una lleva su versión y
         su fecha en una línea pequeña: es la única forma de distinguirlas.
         Con UNA sola, no se repite nada: eso ya está en la cabecera. */
      if (lista.length > 1) {
        var h = document.createElement("p");
        h.className = "iu-id-datos";
        h.style.margin = "0 0 4px";
        var fuerte = document.createElement("strong");
        fuerte.textContent = n.version || "";
        h.appendChild(fuerte);
        /* El separador es TEXTO de verdad, no un margen de CSS: `<strong>` y
           `<span>` son elementos en línea y sin nada entre ellos se pegan
           («15.18.215-11-2026»). Así queda igual que la cabecera. */
        var f = fechaLarga(n.fecha);
        if (f) {
          h.appendChild(document.createTextNode(" — "));
          var s = document.createElement("span");
          s.textContent = f;
          h.appendChild(s);
        }
        bloque.appendChild(h);
      }
      var ul = document.createElement("ul");
      ul.className = "lista";
      (n.puntos || []).forEach(function (x) {
        ul.appendChild(li(x.texto, x.solo_admin));
      });
      bloque.appendChild(ul);
      caja.appendChild(bloque);
    });
    return caja;
  }

  /* `auto` > 0 → con cuenta atrás; 0 → se queda hasta cerrar. */
  function abrir(lista, auto) {
    quitarCaja();
    var velo = document.createElement("div");
    velo.id = "novedades-modal";
    velo.className = "modal-velo";
    velo.setAttribute("role", "dialog");
    velo.setAttribute("aria-modal", "true");

    var caja = document.createElement("div");
    caja.className = "modal-caja";

    var cabeza = document.createElement("div");
    cabeza.className = "iu-cabecera";
    var h = document.createElement("h3");
    h.textContent = lista.length ? cabeceraDe(lista[0])
      : T("novedades.titulo", "Novedades de la versión");
    var x = document.createElement("button");
    x.type = "button";
    x.className = "iu-cerrar";
    x.id = "novedades-cerrar";
    x.setAttribute("aria-label", T("novedades.cerrar", "Cerrar"));
    x.title = T("novedades.cerrar", "Cerrar");
    x.innerHTML = "&#10005;";
    x.onclick = quitarCaja;
    cabeza.appendChild(h);
    cabeza.appendChild(x);
    caja.appendChild(cabeza);

    caja.appendChild(cuerpoDe(lista));

    var estado = null;
    if (auto > 0) {
      estado = document.createElement("p");
      estado.className = "modal-estado";
      estado.setAttribute("role", "status");
      estado.setAttribute("aria-live", "polite");
      var restan = auto;
      var pinta = function () {
        estado.textContent = T("novedades.enSegundos",
          "Se cierra en {n}…", {n: restan});
        if (restan <= 0) { quitarCaja(); }
      };
      pinta();
      caja.appendChild(estado);
      cierre = setInterval(function () {
        restan -= 1;
        pinta();
      }, 1000);
    }

    /* Sin botón «Cerrar» abajo: con la X de la cabecera basta (más Escape y
       tocar el fondo). Tenía las dos formas de cerrar y era redundante. */

    velo.appendChild(caja);
    velo.onclick = function (ev) { if (ev.target === velo) quitarCaja(); };
    document.body.appendChild(velo);
    document.addEventListener("keydown", function tecla(ev) {
      if (ev.key === "Escape") {
        quitarCaja();
        document.removeEventListener("keydown", tecla);
      }
    });
  }

  /* Marca en el navegador SOLO para que una recarga inmediata no vuelva a
     abrir el cuadro: el contador de verdad está en el servidor. */
  function yaEnEstaPestana(id) {
    try { return (sessionStorage.getItem(CLAVE_SESION) || "").split(",").indexOf(id) >= 0; }
    catch (e) { return false; }
  }

  function marcarEnPestana(id) {
    try {
      var vistas = (sessionStorage.getItem(CLAVE_SESION) || "").split(",").filter(Boolean);
      if (vistas.indexOf(id) < 0) {
        vistas.push(id);
        sessionStorage.setItem(CLAVE_SESION, vistas.join(","));
      }
    } catch (e) {}
  }

  /* Registra la visualización en el servidor (cuenta él, no el cliente). */
  function registrarVista(id) {
    if (!id) return;
    return fetch("/api/novedades/vista", {
      method: "POST",
      headers: {"Content-Type": "application/json",
                "X-Metodo": "POST"},
      body: JSON.stringify({id: id})
    }).catch(function () { /* sin red: no se cuenta, no pasa nada */ });
  }

  /* Aviso automático: la primera novedad que al usuario le quede por ver. */
  function avisar() {
    cargar().then(function (j) {
      if (!j) return;
      var lista = pendientes();
      if (!lista.length) return;
      var novedad = lista[0];
      if (yaEnEstaPestana(novedad.id)) return;      // recarga en la misma pestaña
      abrir([novedad], j.segundos || 10);
      marcarEnPestana(novedad.id);
      /* La vista se cuenta cuando el cuadro lleva un momento en pantalla, no
         al abrirlo: si la página se recarga justo después (lo hace el service
         worker cuando cambia de versión), el aviso no se ha visto y debe
         poder salir en la carga siguiente. */
      setTimeout(function () { registrarVista(novedad.id); }, 1500);
    });
  }

  /* Botón fijo: consulta sin cuenta atrás, incluido el histórico de versiones
     anteriores (lo pide al servidor con ?todas=1). */
  function abrirManual() {
    cargar(true).then(function (j) {
      if (!j) return;
      var lista = activas();
      if (!lista.length) {
        abrir([], 0);
        return;
      }
      abrir(lista, 0);
    });
  }

  return {
    avisar: avisar,
    abrir: abrirManual,
    segundos: function () { return segundos; }
  };
})();
