/* MusicDetectStudio — Mapa conceptual de la aplicación
 *
 * La «lupa» de la barra lateral abre este mapa: de un vistazo se ve QUÉ hay en
 * SkateDS, para qué sirve cada pieza y por dónde se camina. No es un índice de
 * pestañas (eso ya es la barra): es el dibujo de cómo encajan.
 *
 * Cómo está hecho, y por qué:
 *   · Los NOMBRES de cadapieza salen de las claves `nav.*` que ya existen y ya
 *     están traducidas a los cuatro idiomas: no se duplican textos.
 *   · La descripción de cada pieza («para qué sirve») es propia del mapa:
 *     claves `mapa.<id>.para` en los cuatro diccionarios.
 *   · Cada tarjeta es un <button> de verdad: se llega con el teclado, tiene
 *     foco visible y al pulsarlo lleva a esa sección (igual que la barra).
 *   · El camino recomendado va pintado con la marca, para que quien entra por
 *     primera vez sepa por dónde empezar.
 *
 * Uso: pone `#sec-mapa` en el HTML y carga este módulo; él pinta el mapa.
 */
(function () {
  "use strict";

  /* ---------- el dibujo: fases y piezas ----------
     `fase` agrupa; `clave` es el nombre (nav.*); `sec` es a dónde lleva;
     `paso` numerito del camino recomendado (vacío = pieza de apoyo). */
  var FASES = [
    {
      id: "empezar",
      clave: "mapa.fase.empezar",
      piezas: [
        { sec: "proyecto", clave: "nav.proyecto", ico: "proyecto", paso: 1 },
        { sec: "musica", clave: "nav.musica", ico: "musica", paso: 2 }
      ]
    },
    {
      id: "trabajar",
      clave: "mapa.fase.trabajar",
      piezas: [
        { sec: "analisis", clave: "nav.analisis", ico: "analisis" },
        { sec: "composicion", clave: "nav.composicion", ico: "composicion" },
        { sec: "multipista", clave: "nav.multipista", ico: "multipista" },
        { sec: "editor-musical", clave: "nav.editorMusical", ico: "editor-musical", paso: 3 }
      ]
    },
    {
      id: "consultar",
      clave: "mapa.fase.consultar",
      piezas: [
        { sec: "biblioteca", clave: "nav.biblioteca", ico: "biblioteca" },
        { sec: "compositor", clave: "nav.compositor", ico: "compositor" },
        { sec: "reglamento", clave: "nav.reglamento", ico: "reglamento" }
      ]
    },
    {
      id: "cerrar",
      clave: "mapa.fase.cerrar",
      piezas: [
        { sec: "coreografia", clave: "nav.coreografia", ico: "coreografia" },
        { sec: "validacion", clave: "nav.validacion", ico: "validacion", paso: 4 },
        { sec: "mapa-energia", clave: "nav.mapaEnergia", ico: "mapa-energia" },
        { sec: "resultado", clave: "nav.resultado", ico: "resultado", paso: 5 }
      ]
    }
  ];

  /* Piezas que no son una sección: viven en la barra o en el manual. */
  var APOYO = [
    { sec: "admin", clave: "nav.admin", ico: "admin", para: "mapa.admin.para" },
    { sec: "manual", clave: "nav.manual", ico: "manual", para: "mapa.manual.para" }
  ];

  function T(clave, reserva) {
    return (window.T ? window.T(clave, reserva) : reserva) || reserva;
  }
  function icono(n) {
    return window.MDS_ICONOS ? window.MDS_ICONOS.svg(n) : "";
  }
  function svg(n) {
    if (!icono(n)) return "";
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icono(n) + "</svg>";
  }

  /* ---------- pintar ---------- */
  function pintar() {
    var caja = document.getElementById("mapa-contenido");
    if (!caja) return;

    var html = '<p class="ayuda" data-i18n="mapa.intro"></p>';

    /* El camino recomendado, arriba y claro. */
    html += '<div class="mapa-camino"><span class="mapa-camino-etq" data-i18n="mapa.camino"></span>';
    [["nav.proyecto", "proyecto"], ["nav.musica", "musica"],
     ["nav.editorMusical", "editor-musical"], ["nav.validacion", "validacion"],
     ["nav.resultado", "resultado"]].forEach(function (p, i) {
      if (i) html += '<span class="mapa-flecha" aria-hidden="true">→</span>';
      html += '<button type="button" class="mapa-paso" data-seccion="' + p[1] + '">' +
              svg(p[1] === "editor-musical" ? "editor-musical" : p[1]) +
              '<span data-i18n="' + p[0] + '"></span></button>';
    });
    html += "</div>";

    /* Las fases, en columnas: se lee de izquierda a derecha. */
    html += '<div class="mapa-fases">';
    FASES.forEach(function (f) {
      html += '<div class="mapa-fase">';
      html += '<h3 class="mapa-fase-tit" data-i18n="' + f.clave + '"></h3>';
      f.piezas.forEach(function (p) {
        var paso = p.paso ? ' <span class="mapa-num">' + p.paso + "</span>" : "";
        html += '<button type="button" class="mapa-tarjeta" data-seccion="' + p.sec + '">' +
                '<span class="mapa-ico">' + svg(p.ico) + "</span>" +
                '<span class="mapa-nombre"><span data-i18n="' + p.clave + '"></span>' + paso +
                '<span class="mapa-para" data-i18n="mapa.' + p.sec + '.para"></span></span>' +
                "</button>";
      });
      html += "</div>";
    });
    html += "</div>";

    /* Piezas de apoyo. */
    html += '<div class="mapa-apoyo"><h3 class="mapa-fase-tit" data-i18n="mapa.fase.apoyo"></h3>';
    APOYO.forEach(function (p) {
      html += '<button type="button" class="mapa-tarjeta" data-seccion="' + p.sec + '">' +
              '<span class="mapa-ico">' + svg(p.ico) + "</span>" +
              '<span class="mapa-nombre"><span data-i18n="' + p.clave + '"></span>' +
              '<span class="mapa-para" data-i18n="' + p.para + '"></span></span></button>';
    });
    html += "</div>";

    caja.innerHTML = html;

    /* Cada tarjeta lleva a su sección, como la barra. */
    Array.prototype.forEach.call(caja.querySelectorAll("[data-seccion]"), function (b) {
      b.addEventListener("click", function () {
        if (typeof window.navegar === "function") window.navegar(b.getAttribute("data-seccion"));
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", pintar);
  } else {
    pintar();
  }

  /* Para las pruebas y para repintar al cambiar de idioma. */
  window.MDS_MAPA = { pintar: pintar, FASES: FASES };
})();
