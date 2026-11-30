/* MusicDetectStudio — iconos de navegación (set propio, sin dependencias)
 *
 * Sustituyen a los emojis de la barra lateral. Son SVG dibujados aquí:
 * trazo de 1,7 px, remates redondos, 24×24, `currentColor` (así cogen el color
 * del botón solos) y NO son los iconos de siempre:
 *
 *   proyecto      carpeta, pero con la esquina «despegada» (una pista que arranca)
 *   reglamento    pergamino con el sello de World Skate estilizado
 *   música        no unos cascos: un altavoz del que salen ondas
 *   biblioteca    no unos libros: particiones de disco apiladas (música en la nube)
 *   multipista    no un pentagrama: tres carriles con ondas distintas
 *   editor        no una nota: forma de onda sobre una regla (se edita audio)
 *   compositor    no un compás: un modulo de ondas (sintetizador)
 *   análisis      no una gráfica: un dial con aguja (medir)
 *   composición   no unas tijeras: dos bloques que se unen (montaje)
 *   validación    no un check: un escudo con la marca de verificación dentro
 *   coreografía   no unas zapatillas: una figura de patinaje (línea continua)
 *   mapa energía  no un rayo: un mapa de calor en gradiente
 *   resultado     no una bandera: un podio con la copa
 *   manual        no un libro: una pantalla con ondas (documentación viva)
 *   admin         no un engranaje: una consola de mezclas (mando y cuenta)
 *
 * Uso: en el HTML, `<span class="ico" data-ico="musica"></span>`; este módulo
 * rellena el interior con el SVG. Si el JavaScript no llega, el botón se queda
 * con su texto, que es lo importante.
 */
(function () {
  "use strict";

  var ICONOS = {
    proyecto:
      '<path d="M3 8.2A2.2 2.2 0 0 1 5.2 6h3.4l2 2.4h8.2A2.2 2.2 0 0 1 21 10.6v7.2A2.2 2.2 0 0 1 18.8 20H5.2A2.2 2.2 0 0 1 3 17.8Z"/>' +
      '<path d="M3 12.6c2.6-1.5 4.4 1.1 7 0s4.4-1.6 7 .2"/>',
    reglamento:
      '<path d="M6 3.6h9.4L19 7.2v13.2H6Z"/>' +
      '<path d="M15.2 3.6v3.8H19"/>' +
      '<circle cx="12.5" cy="13.4" r="2.6"/>' +
      '<path d="M12.5 11.3v4.2M10.7 13.4h3.6"/>',
    musica:
      '<path d="M4 9.4h3l4.6-3.4v12l-4.6-3.4H4Z"/>' +
      '<path d="M15.4 8.6a4.4 4.4 0 0 1 0 6.8M18.2 6a8 8 0 0 1 0 12"/>',
    biblioteca:
      '<rect x="3.4" y="4.4" width="17.2" height="5.2" rx="1.6"/>' +
      '<rect x="3.4" y="11" width="17.2" height="5.2" rx="1.6"/>' +
      '<path d="M7 7h.01M7 13.6h.01M16.6 7h.01M16.6 13.6h.01"/>',
    multipista:
      '<rect x="3.2" y="4.6" width="17.6" height="14.8" rx="2.2"/>' +
      '<path d="M6.6 8.4c1.6-2 3.2 2 4.8 0s3.2 2 4.8 0"/>' +
      '<path d="M6.6 12.6c1.6-2 3.2 2 4.8 0s3.2 2 4.8 0"/>' +
      '<path d="M6.6 16.2c1.6-2 3.2 2 4.8 0s3.2 2 4.8 0"/>',
    "editor-musical":
      '<path d="M4 9.4v5.2M8 6.6v10.8M12 3.8v16.4M16 7v10M20 10.4v3.2"/>',
    compositor:
      '<rect x="3.2" y="5.4" width="17.6" height="13.2" rx="2.4"/>' +
      '<path d="M7 9.6v4.8M11.4 7.4v9.2M15.8 10.4v3.2M20.2 12h-2.4"/>',
    analisis:
      '<path d="M4.6 17.4a8.4 8.4 0 1 1 14.8 0"/>' +
      '<path d="M12 17.4 16.4 8.6"/>' +
      '<circle cx="12" cy="17.4" r="1.5"/>' +
      '<path d="M3.4 20.6h17.2"/>',
    composicion:
      '<rect x="3.2" y="6.4" width="8.2" height="11.2" rx="1.8"/>' +
      '<rect x="12.6" y="6.4" width="8.2" height="11.2" rx="1.8"/>' +
      '<path d="M8.3 10.6c1-1.3 2 1.3 0 2.6M17.7 10.6c1-1.3 2 1.3 0 2.6"/>',
    validacion:
      '<path d="M12 3.4 19 6v6.2c0 4-3 7.2-7 8.4-4-1.2-7-4.4-7-8.4V6Z"/>' +
      '<path d="M8.6 12.2l2.6 2.6 4.4-4.8"/>',
    coreografia:
      '<circle cx="12" cy="5.2" r="2.1"/>' +
      '<path d="M12 7.6c-2.6 1.4-4.4 4-4.8 7M12 7.6c2.6 1.4 4.4 4 4.8 7"/>' +
      '<path d="M7.2 14.6c-1.2 2.4-1 4.6-.6 6M16.8 14.6c1.2 2.4 1 4.6.6 6"/>',
    "mapa-energia":
      '<rect x="3.2" y="4.4" width="17.6" height="15.2" rx="2.4"/>' +
      '<path d="M6.6 8.4h2.2M11 8.4h2.2M15.4 8.4h2"/>' +
      '<path d="M6.6 12.2h2.2M11 12.2h2.2M15.4 12.2h2"/>' +
      '<path d="M6.6 16h2.2M11 16h2.2M15.4 16h2"/>',
    resultado:
      '<path d="M4.4 20.4V12M9.8 20.4V8.6M15.2 20.4V5.4M20.6 20.4v-9"/>' +
      '<circle cx="20.6" cy="9.6" r="2.2"/>',
    /* La lupa del mapa conceptual: no busca un texto, mira el conjunto.
       Lente con el «mapa» dentro (tres nodos unidos), no un simple círculo. */
    lupa: '<circle cx="10.6" cy="10.6" r="6.2"/><path d="M15.2 15.2 20 20"/>' +
          '<path d="M8.2 11.4h4.8M10.6 9v4.8"/>',
    /* Un PDF de verdad: hoja con la esquina doblada y las siglas dentro. */
    pdf: '<path d="M6.4 3.4h7.4l4.2 4.2v13H6.4Z"/><path d="M13.6 3.4v4.4h4.2"/>' +
        '<path d="M9.2 12.2h5.6M9.2 14.6h5.6M9.2 17h3.4"/>',
    /* Métodos de acceso: una llave (entrar), no un engranaje. */
    llave: '<circle cx="8.2" cy="15.8" r="3.4"/><path d="M10.6 13.6 19.4 4.8M17.2 7l2.4 2.4M14.6 9.6l2.4 2.4"/>',
    /* Cerrar sesión: una puerta con la flecha de salida. */
    salir: '<path d="M14.4 4.4H6.2v15.2h8.2"/><path d="M12.6 12h8M17.4 9.2 20.6 12l-3.2 2.8"/>',
    manual:
      '<rect x="3.4" y="4.4" width="17.2" height="15.2" rx="2.4"/>' +
      '<path d="M6.8 9.2c1.6-2.2 3.2 2.2 4.8 0s3.2 2.2 4.8 0"/>' +
      '<path d="M6.8 13.4c1.6-2.2 3.2 2.2 4.8 0s3.2 2.2 4.8 0"/>' +
      '<path d="M6.8 17.4h10.4"/>',
    admin:
      '<rect x="3.4" y="5.4" width="17.2" height="13.2" rx="2.4"/>' +
      '<path d="M7 9.6v4.8M11 7.6v8.8M15 9.6v4.8M19 11.4v1.2"/>'
  };

  function pintar(raiz) {
    raiz = raiz || document;
    var lista = raiz.querySelectorAll('[data-ico]');
    for (var i = 0; i < lista.length; i++) {
      var el = lista[i];
      var nombre = el.getAttribute("data-ico");
      var cuerpo = ICONOS[nombre];
      if (!cuerpo || el.getAttribute("data-ico-listo") === "1") continue;
      el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false">' + cuerpo + '</svg>';
      el.setAttribute("data-ico-listo", "1");
    }
  }

  function listo() {
    pintar(document);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", listo);
  } else {
    listo();
  }

  /* Para que el manual (otra pestaña) y las pruebas puedan reutilizarlos. */
  window.MDS_ICONOS = { pintar: pintar, svg: function (n) { return ICONOS[n] || ""; } };
})();
