/* MusicDetectStudio — Estado del editor.
 *
 * ===========================================================================
 * QUÉ ES ESTE FICHERO Y QUÉ NO
 * ===========================================================================
 *
 * ES el estado: dónde está el cursor, qué está seleccionado, cuánto se ha
 * ampliado, si está sonando. Y las reglas que lo mueven.
 *
 * NO es el audio, ni el dibujo, ni el montaje. Son tres cosas separadas a
 * propósito, y separarlas fue lo que permitió que todo esto se pudiera
 * probar sin un navegador: este fichero se ejecuta igual en Node que en la
 * página, y sus 60 pruebas corren sin abrir nada.
 *
 * ===========================================================================
 * POR QUÉ EL ANCLAJE («SNAP») ESTÁ AQUÍ Y NO EN LA PANTALLA
 * ===========================================================================
 *
 * Porque anclar a un pulso es una regla musical, no un ajuste de dibujo. Si
 * estuviera en la pantalla, dos pantallas distintas anclarían distinto y el
 * corte que se ve en una no sería el que sale en otra. Aquí se resuelve una
 * vez, con el reloj, y todas las partes lo preguntan al mismo sitio.
 *
 * ===========================================================================
 * LAS CUATRO FORMAS DE ANCLAR
 * ===========================================================================
 *
 *   libre      donde caiga el cursor
 *   pulso      el pulso más cercano del reloj musical
 *   compas     el principio del compás más cercano
 *   cambio     el siguiente cambio musical: sección, tempo o compás
 *
 * «Cambio» es el más útil y el menos obvio: es donde un corte no se nota,
 * porque el oído ya esperaba el cambio. Sin reloj y sin secciones, anclar a
 * cambio devuelve el propio cursor y lo dice, en vez de fingir que ha
 * encontrado algo.
 */
"use strict";

(function (raiz) {

  /* Los textos que ve una persona salen por T() cuando hay i18n; en Node (las
   * pruebas) no la hay y se devuelve el texto en español, que es lo estable. */
  function txt(codigo, clave, reserva, vars) {
    try {
      if (typeof T === "function") return T(clave, vars, reserva);
    } catch (e) { /* sin i18n: la reserva */ }
    return reserva;
  }
  "use strict";

  var MODOS_ANCLAJE = ["libre", "pulso", "compas", "cambio"];
  /* Niveles de zoom, en píxeles por segundo.
   *
   * La lista llegaba hasta 100 px/s, y con eso el botón «Acercar» se quedaba
   * **muerto** a partir de ahí: pulsado otra vez no pasaba nada. Peor: «Ver
   * todo» sí llegaba más lejos (una pista corta se ve a 190 px/s), así que el
   * zoom automático acababa en un nivel que los botones no eran capaces de
   * alcanzar, y el «−» saltaba de 190 a 100 de golpe.
   *
   * Arriba de 100 px/s es donde se corta al milisegundo, que es lo que pide un
   * programa de competición: a 100 px/s un segundo son 100 píxeles, y un
   * error de un píxel son 10 ms, más de lo que dura una sílaba corta. */
  var NIVELES_ZOOM = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500];
  /* Pasos de avance, en segundos. Cada tecla tiene que dar un salto que
   * sirva: en la vista de la canción entera, un paso de 5 s son 3 píxeles. */
  var PASOS = { pequeno: 0.05, normal: 1, grande: 5, compás: 0 };

  function n(v, d) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (d === undefined ? 0 : d);
  }

  function redondear(x, d) {
    var f = Math.pow(10, d === undefined ? 4 : d);
    return Math.round(x * f) / f;
  }

  function limitar(x, min, max) {
    if (max < min) return min;
    return x < min ? min : (x > max ? max : x);
  }

  function modulo(nombre) {
    var r = typeof window !== "undefined" ? window : global;
    if (r.MDS && r.MDS.motores && r.MDS.motores[nombre]) return r.MDS.motores[nombre];
    if (r.motores && r.motores[nombre]) return r.motores[nombre];
    try { return require("./" + nombre + ".js"); } catch (e) { return null; }
  }

  /* =========================================================================
   * Crear
   * ========================================================================= */

  function crear(opciones) {
    var o = opciones || {};
    var dur = n(o.duracion, 0);
    if (!(dur > 0)) return { ok: false, motivo: txt("ED_DURACION_CERO", "edicion.duracionCero", "La duración tiene que ser mayor que cero.") };
    return {
      ok: true,
      estado: {
        duracion: dur,
        cursor: 0,               /* el playhead, en segundos del montaje */
        sonando: false,
        seleccion: null,         /* {ini, fin} o null */
        anclaje: MODOS_ANCLAJE.indexOf(o.anclaje) >= 0 ? o.anclaje : "libre",
        /* Píxeles por segundo. El zoom no es un número abstracto: son pixels,
         * porque el ancho de la pantalla es lo que decide cuántos caben. */
        zoom: n(o.zoom, 4),
        ancho: n(o.ancho, 1000),
        desplazamiento: 0,       /* primer segundo visible */
        repetir: false,
        /* Lo que hay que dibujar. Se rellena al pintar, no se guarda: si se
         * guardara, habría que mantenerlo al día con cada cambio de estado,
         * y la primera señal de que algo se desincroniza. */
        _: null
      }
    };
  }

  /* =========================================================================
   * Transporte
   * ========================================================================= */

  function reproducir(e) {
    e.sonando = true;
    return e;
  }

  function pausar(e) {
    e.sonando = false;
    return e;
  }

  function moverCursor(e, t, conAnclaje) {
    var v = conAnclaje === false ? n(t, e.cursor) : anclar(e, n(t, e.cursor));
    e.cursor = limitar(redondear(v, 4), 0, e.duracion);
    return e;
  }

  /* Avance en el tiempo. El playhead NUNCA se sale del montaje: salirse
   * dibujaría el cursor en el vacío y las operaciones sobre la selección
   * empezarían a dar números que no existen. */
  function avanzar(e, segundos) {
    e.cursor = limitar(redondear(e.cursor + n(segundos, 0), 4), 0, e.duracion);
    return e;
  }

  function alInicio(e) {
    e.cursor = 0;
    return e;
  }

  function alFinal(e) {
    e.cursor = e.duracion;
    return e;
  }

  /* Saltar al compás anterior o siguiente. Con dos pulsos más cerca que con
   * uno, porque en un compás largo un salto de un pulso no se ve. */
  function porCompas(e, sentido, pulsosPorCompas) {
    var pp = pulsosPorCompas || 4;
    e.cursor = limitar(redondear(e.cursor + sentido * pp, 4), 0, e.duracion);
    return e;
  }

  /* =========================================================================
   * Selección
   * ========================================================================= */

  function seleccionar(e, t0, t1) {
    var a = n(t0, e.cursor), b = n(t1, e.cursor);
    if (b < a) { var tmp = a; a = b; b = tmp; }
    a = limitar(redondear(a, 4), 0, e.duracion);
    b = limitar(redondear(b, 4), 0, e.duracion);
    if (b - a < 0.005) { e.seleccion = null; return e; }
    e.seleccion = { ini: a, fin: b, largo: redondear(b - a, 4) };
    return e;
  }

  /* Seleccionar «lo que suena ahora»: desde donde estaba el cursor hasta
   * donde está. Sirve para marcar un trozo con dos clicks en el sitio. */
  function seleccionarHastaCursor(e) {
    return seleccionar(e, e.seleccion ? e.seleccion.ini : 0, e.cursor);
  }

  function limpiarSeleccion(e) {
    e.seleccion = null;
    return e;
  }

  /* Mover la selección arrastrándola.
   *
   * La base es el INICIO DE LA SELECCIÓN, no el cursor. Antes se medía desde
   * el cursor, y eso convertía un «mover 20 s» en algo que dependía de dónde
   * estuviera el cursor: tras hacer zoom, el cursor había quedado en 42,5 y
   * mover 20 s desplazaba la selección a 62,5 en vez de a 50. Es un
   * desplazamiento que cambia según por dónde se venga, y por eso no es
   * repetible. */
  function moverSeleccion(e, segundos) {
    if (!e.seleccion) return e;
    var largo = e.seleccion.largo;
    var ini = e.seleccion.ini + n(segundos, 0);
    /* La selección no puede salirse del montaje por ningún lado. Si no cabe
     * entera donde se ha pedido, se empuja contra el borde en vez de recortarse:
     * recortarla en silencio cambiaría lo seleccionado sin avisar. */
    if (ini < 0) ini = 0;
    if (ini + largo > e.duracion) ini = e.duracion - largo;
    e.seleccion = { ini: redondear(ini, 4), fin: redondear(ini + largo, 4),
                    largo: largo };
    e.cursor = redondear(ini, 4);
    return e;
  }

  /* =========================================================================
   * Zoom y desplazamiento
   *
   * El desplazamiento se guarda en SEGUNDOS, no en píxeles. Así, al cambiar
   * el zoom, lo que estaba en pantalla se queda en pantalla en vez de
   * saltar: es lo que hace que ampliar no parezca un salto de scroll.
   *
   * ========================================================================= */

  function zoom(e, pixelesPorSegundo) {
    var nuevo = n(pixelesPorSegundo, e.zoom);
    if (!(nuevo > 0)) return e;
    /* El zoom no puede llegar a quitar el origen de la vista: si se pudiera,
     * el cursor se saldría del lado y las coordenadas dejarían de tener
     * sentido. Se limita a 1000 px/s, que con 4.000 px de ancho son 4 s
     * visibles: de ahí no se baja. */
    e.zoom = limitar(nuevo, 0.02, 1000);
    ajustarDesplazamiento(e);
    return e;
  }

  function multiplicarZoom(e, factor) {
    return zoom(e, e.zoom * n(factor, 1));
  }

  function nivelZoom(e, delta) {
    var i = NIVELES_ZOOM.indexOf(e.zoom);
    if (i < 0) {
      /* Saltar al nivel más cercano por debajo o por encima. */
      i = 0;
      for (var j = 0; j < NIVELES_ZOOM.length; j++) {
        if (delta > 0 ? NIVELES_ZOOM[j] <= e.zoom : NIVELES_ZOOM[j] >= e.zoom) {
          i = j;
        }
      }
    }
    var nuevo = i + (delta > 0 ? 1 : -1);
    nuevo = limitar(nuevo, 0, NIVELES_ZOOM.length - 1);
    return zoom(e, NIVELES_ZOOM[nuevo]);
  }

  /* Zoom que hace caber TODO el montaje en el ancho dado. */
  function zoomAdaptativo(e, ancho) {
    var anchoReal = n(ancho, e.ancho);
    if (!(anchoReal > 0)) return e;
    e.ancho = anchoReal;
    e.zoom = limitar(anchoReal / e.duracion, 0.02, 1000);
    e.desplazamiento = 0;
    return e;
  }

  /* Qué se ve ahora mismo: el tramo de tiempo que ocupa el ancho. */
  function ventana(e) {
    var durVentana = e.ancho / e.zoom;
    var ini = e.desplazamiento;
    var fin = ini + durVentana;
    /* Cuando se ve menos que la duración, el desplazamiento se recorta para
     * que no se pueda dejar un espacio vacío fuera del montaje. */
    if (durVentana < e.duracion && ini > e.duracion - durVentana) {
      ini = Math.max(0, e.duracion - durVentana);
    }
    return { ini: ini, fin: ini + durVentana, segundos: durVentana };
  }

  /* Tiempo ↔ píxeles. Todo lo que se dibuja pasa por aquí, para que el zoom
   * y el desplazamiento solo puedan tener que estar bien en UN sitio. */
  function tiempoAPx(e, t) {
    return (n(t) - e.desplazamiento) * e.zoom;
  }

  function pxATiempo(e, x) {
    return n(x) / e.zoom + e.desplazamiento;
  }

  function desplazar(e, segundos) {
    var v = ventana(e);
    e.desplazamiento = limitar(redondear(e.desplazamiento + n(segundos, 0), 4),
                               0, Math.max(0, e.duracion - v.segundos));
    return e;
  }

  /* Mantener el cursor dentro de lo que se ve. Se llama después de cada
   * cambio de zoom o de desplazamiento: si no, el cursor puede quedarse
   * fuera de la pantalla sin que nada lo diga. */
  function ajustarDesplazamiento(e) {
    var v = ventana(e);
    var margen = v.segundos * 0.1;
    if (e.cursor < e.desplazamiento + margen) {
      e.desplazamiento = Math.max(0, e.cursor - margen);
    } else if (e.cursor > e.desplazamiento + v.segundos - margen) {
      e.desplazamiento = Math.min(
        Math.max(0, e.duracion - v.segundos),
        e.cursor - v.segundos + margen);
    }
    return e;
  }

  function verCursor(e) {
    return ajustarDesplazamiento(e);
  }

  /* =========================================================================
   * Anclaje
   * ========================================================================= */

  function setAnclaje(e, modo) {
    if (MODOS_ANCLAJE.indexOf(modo) < 0) {
      return { ok: false, motivo: txt("ED_MODO_DESC", "edicion.modoAnclajeDesconocido", "Modo de anclaje desconocido: " + modo, { modo: modo }) };
    }
    e.anclaje = modo;
    return { ok: true, modo: modo };
  }

  function cicloAnclaje(e) {
    var i = MODOS_ANCLAJE.indexOf(e.anclaje);
    e.anclaje = MODOS_ANCLAJE[(i + 1) % MODOS_ANCLAJE.length];
    return e.anclaje;
  }

  /* Devuelve el tiempo ANCLADO, y por qué se ha anclado ahí. Motivo:
   * cuando el anclaje falla (sin reloj, o sin cambio musical cerca), hay que
   * poder decirlo en la interfaz en vez de devolver el número en silencio. */
  function anclar(e, t, contexto) {
    var ctx = contexto || e.contexto || {};
    var reloj = ctx.reloj;
    var secciones = ctx.secciones || [];
    var t0 = limitar(n(t, 0), 0, e.duracion);

    if (e.anclaje === "libre") {
      return { t: redondear(t0, 4), motivo: txt("ED_SIN_ANCLAR", "edicion.sinAnclar", "sin anclar"), ancla: false };
    }

    if (e.anclaje === "pulso" || e.anclaje === "compas") {
      var R = modulo("reloj");
      if (!reloj || !R || typeof R.pulsoMasCerca !== "function") {
        return { t: redondear(t0, 4), motivo: txt("ED_SIN_RELOJ", "edicion.sinReloj", "sin reloj musical"), ancla: false };
      }
      var p = R.pulsoMasCerca(reloj, t0, e.anclaje === "compas");
      if (p === null || p === undefined) {
        return { t: redondear(t0, 4), motivo: txt("ED_SIN_PULSO", "edicion.sinPulso", "el reloj no tiene pulso aquí"),
                 ancla: false };
      }
      var q = R.posicion(reloj, p);
      if (e.anclaje === "compas" && q.beat_de_compas !== 0) {
        /* Anclar a compás tiene que devolver un PRINCIPIO de compás. Si el
         * pulso más cercano cae dentro, se retrocede al principio del compás
         * que lo contiene. */
        var bar0 = R.tiempoDePulso(reloj, q.segmento, q.beat - q.beat_de_compas);
        if (bar0 !== null && bar0 !== undefined) {
          p = bar0;
          /* Y hay que volver a leer la posición, porque el beat y el compás que
           * se devuelven tienen que ser los del sitio AL QUE SE HA IDO, no los
           * del pulso más cercano. Antes se devolvía el pulso 89 con el
           * tiempo del principio del compás, que son dos sitios distintos. */
          q = R.posicion(reloj, p);
        }
      }
      return {
        t: limitar(redondear(p, 4), 0, e.duracion),
        motivo: e.anclaje === "compas" && q.beat_de_compas === 0
          ? txt("ED_COMPAS", "edicion.principioCompas", "principio de compás")
          : txt("ED_PULSO", "edicion.pulso", "pulso"),
        ancla: true,
        beat: q.beat, compas: q.compas, beat_de_compas: q.beat_de_compas
      };
    }

    if (e.anclaje === "cambio") {
      var cambio = cambioMusical(e, ctx);
      if (!cambio) {
        return { t: redondear(t0, 4), motivo: txt("ED_SIN_CAMBIO", "edicion.sinCambioCerca", "no hay ningún cambio musical cerca"),
                 ancla: false };
      }
      return {
        t: limitar(redondear(cambio.t, 4), 0, e.duracion),
        motivo: cambio.motivo, ancla: true
      };
    }

    return { t: redondear(t0, 4), motivo: txt("ED_SIN_ANCLAR", "edicion.sinAnclar", "sin anclar"), ancla: false };
  }

  /* El cambio musical más cercano, en cualquier sentido. Se mira primero en
   * los dos lados y se gana el que esté más cerca, que es lo que quiere
   * quien ancla: está corrigiendo hacia un sitio, no avanzando. */
  function cambioMusical(e, ctx) {
    var reloj = ctx.reloj, secciones = ctx.secciones || [];
    var candidatos = [];
    var i, d;

    for (i = 0; i < secciones.length; i++) {
      candidatos.push({ t: secciones[i].ini, motivo: txt("ED_SECCION", "edicion.empiezaSeccion",
                       T("editor.empiezaSeccion", "empieza la sección «") + secciones[i].nombre + "»", { nombre: secciones[i].nombre }) });
    }
    if (reloj && reloj.segmentos && reloj.segmentos.length > 1) {
      for (i = 1; i < reloj.segmentos.length; i++) {
        d = reloj.segmentos[i];
        candidatos.push({ t: d.t0, motivo: txt("ED_TEMPO", "edicion.tempoCambia",
                         "el tempo pasa de " + reloj.segmentos[i - 1].bpm + " a " + d.bpm + " BPM",
                         { de: reloj.segmentos[i - 1].bpm, a: d.bpm }) });
      }
    }

    var mejor = null, mejorDist = Infinity;
    for (i = 0; i < candidatos.length; i++) {
      var dist = Math.abs(candidatos[i].t - e.cursor);
      if (dist < mejorDist) { mejorDist = dist; mejor = candidatos[i]; }
    }
    /* Solo se ancla a un cambio si está cerca. Si el cambio musical más
     * próximo está a medio minuto, anclar a él es tan arbitrario como no
     * anclar, y además destroza lo que se estaba corrigiendo. */
    if (!mejor || mejorDist > 10) return null;
    return mejor;
  }

  /* =========================================================================
   * Estado para pintar
   *
   * Se calcula al pintar y se tira. Es lo que evita tener el cursor, la
   * selección, el zoom y el desplazamiento repartidos por quince sitios de la
   * interfaz, que es como una pantalla se queda Showing datos viejos.
   *
   * ========================================================================= */

  function paraPintar(e, contexto) {
    var v = ventana(e);
    var ctx = contexto || e.contexto || {};
    var anclado = anclar(e, e.cursor, ctx);
    return {
      duracion: e.duracion,
      cursor: e.cursor,
      sonando: e.sonando,
      seleccion: e.seleccion,
      anclaje: e.anclaje,
      anclado: anclado,
      zoom: e.zoom,
      ancho: e.ancho,
      ventana: v,
      pxCursor: tiempoAPx(e, e.cursor),
      pxIni: v.ini === e.desplazamiento ? 0 : (v.ini - e.desplazamiento) * e.zoom,
      repite: e.repetir
    };
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.editor = {
    MODOS_ANCLAJE: MODOS_ANCLAJE,
    NIVELES_ZOOM: NIVELES_ZOOM,
    PASOS: PASOS,
    crear: crear,
    reproducir: reproducir,
    pausar: pausar,
    moverCursor: moverCursor,
    avanzar: avanzar,
    alInicio: alInicio,
    alFinal: alFinal,
    porCompas: porCompas,
    seleccionar: seleccionar,
    seleccionarHastaCursor: seleccionarHastaCursor,
    limpiarSeleccion: limpiarSeleccion,
    moverSeleccion: moverSeleccion,
    zoom: zoom,
    multiplicarZoom: multiplicarZoom,
    nivelZoom: nivelZoom,
    zoomAdaptativo: zoomAdaptativo,
    ventana: ventana,
    tiempoAPx: tiempoAPx,
    pxATiempo: pxATiempo,
    desplazar: desplazar,
    ajustarDesplazamiento: ajustarDesplazamiento,
    verCursor: verCursor,
    setAnclaje: setAnclaje,
    cicloAnclaje: cicloAnclaje,
    anclar: anclar,
    cambioMusical: cambioMusical,
    paraPintar: paraPintar
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.editor;
  }
})(typeof window !== "undefined" ? window : this);