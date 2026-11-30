/* MusicDetectStudio — Buscador de puntos de corte.
 *
 * ===========================================================================
 * QUÉ HACE
 * ===========================================================================
 *
 * Dado un montaje y una duración objetivo, propone dónde cortar. No corta:
 * propone. Y de cada punto dice POR QUÉ es bueno, para que quien decide no
 * tenga que fiarse de un número.
 *
 *   03:14 → objetivo 02:45   («de 194 s a 165 s»)
 *
 * ===========================================================================
 * POR QUÉ NO BASTA CON «CORTA EN EL PULSO MÁS CERCANO»
 * ===========================================================================
 *
 * Porque un pulso es un pulso. Hay sitios donde cortar que suena bien y sitios
 * donde se nota un enganchón, y la diferencia casi nunca está en «¿es un
 * pulso?». Un corte justo antes de un cambio de sección no se oye porque el
 * oído ya esperaba el cambio. Un corte en mitad de una frase se oye porque la
 * frase queda partida.
 *
 * Por eso se puntúan NINEVE cosas a la vez. No para llegar a un número
 * mágico, sino para que el número sea la suma de razones que se pueden
 * discutir una a una.
 *
 * ===========================================================================
 * LOS NUEVE CRITERIOS
 * ===========================================================================
 *
 *   1. Pulso           caer sobre un pulso del reloj
 *   2. Compás          caer al PRINCIPIO de un compás (el mejor sitio)
 *   3. Fin de compás   caer al final, justo antes de que empiece el siguiente
 *   4. Sección         caer en un cambio de sección
 *   5. Tempo           caer en un cambio de tempo
 *   6. Compás musical  caer en un cambio de métrica (3/4 → 4/4)
 *   7. Marcador        caer cerca de un marcador ya puesto
 *   8. Distancia       qué tan lejos queda del objetivo pedido
 *   9. Continuidad     que no esté pegado a otro corte ya existente
 *
 * ===========================================================================
 * LA PUNTUACIÓN
 * ===========================================================================
 *
 * Cada criterio devuelve 0 a 100 y una frase que explica el número. La
 * puntuación final es la MEDIA PONDERADA, y el peso de cada uno está escrito
 * al lado con el motivo. Si dos criterios dicen «perfecto» y los otros siete
 * dicen «normal», el punto es bueno pero no el mejor, y eso se ve.
 *
 * Un detalle importante: un criterio que NO APLICA a un punto concreto no
 * puntúa 0, sino que se queda fuera de la media. Puntuación 0 significa «este
 * punto es malo por este motivo»; «no aplica» significa «este motivo no
 * dice nada aquí». Mezclarlos haría que un punto sin cambio de sección saliera
 * castigado por no tener cambio de sección, que es justo lo contrario de lo
 * que pasa: un corte donde no hay cambio es un corte neutro.
 */
"use strict";

(function (raiz) {
  "use strict";

  /* Pesos. Suman 100. El orden ES la importancia, y está justificado al lado
   * de cada uno: no es una jerarquía inventada, es «qué es lo que más se
   * nota cuando se corta». */
  var PESOS = {
    pulso: 20,        /* caer en el pulso es la base de que no se note */
    compas: 22,       /* el compás es la unidad de arriba; el pulso, de abajo */
    fin_de_compas: 8, /* el final del compás también vale, algo menos */
    seccion: 14,     /* un cambio de sección tapa el corte: es casi invisible */
    tempo: 8,        /* un cambio de tempo también lo tapa, algo menos */
    compas_musical: 6, /* cambiar de métrica se nota, pero menos */
    marcador: 6,     /* un marcador puesto suele querer decir «aquí» */
    distancia: 10,   /* acercarse al objetivo es lo que se pidió */
    continuidad: 6    /* no amontonar cortes */
  };

  /* Separación mínima entre candidatos. Por debajo de medio compás, dos
   * candidatos son el mismo sitio y solo uno puede ser el bueno. */
  var SEPARACION_MIN = 1.0;

  function n(v, d) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (d === undefined ? 0 : d);
  }

  function redondear(x, d) {
    var f = Math.pow(10, d === undefined ? 3 : d);
    return Math.round(x * f) / f;
  }

  function moduloReloj() {
    var r = typeof window !== "undefined" ? window : global;
    return (r.MDS && r.MDS.motores && r.MDS.motores.reloj) || null;
  }

  /* =========================================================================
   * Generar los candidatos
   *
   * No se recorren todas las décimas de segundo. Se generan los sitios que
   * de verdad sirven: los pulsos, más los límites de sección, más los puntos
   * que quedan a cierta distancia del objetivo. Con 194 segundos y un pulso
   * cada medio segundo son unos 400 sitios, que son unos cuantos, y no
   * 200.000 que es lo que sería barrer el tiempo entero.
   *
   * ========================================================================= */

  function candidatosBase(op) {
    var out = [], vistos = {};
    var reloj = op.reloj, dur = n(op.duracionActual, 0);
    var R = moduloReloj();

    function añadir(t) {
      t = redondear(t, 4);
      if (t < op.minimo || t > dur - op.minimo) return;
      var k = String(t);
      if (vistos[k]) return;
      vistos[k] = true;
      out.push({ t: t });
    }

    /* 1. Los pulsos del reloj. */
    if (R && reloj && reloj.segmentos) {
      for (var i = 0; i < reloj.segmentos.length; i++) {
        var sg = reloj.segmentos[i];
        if (!sg.bpm) continue;
        var periodo = 60 / sg.bpm;
        if (periodo <= 0) continue;
        for (var t = sg.t0; t <= sg.t1 + 1e-6; t += periodo) {
          añadir(t);
          /* Los desplazados un poco también sirven: hay gente que corta «en
           * el tres», no «exactamente en el tres». Y hay compases con swing
           * donde el pulso percibido no cae en la rejilla. */
          añadir(t - periodo / 2);
          añadir(t + periodo / 2);
        }
      }
    }

    /* 2. Los límites de sección. */
    (op.secciones || []).forEach(function (s) {
      añadir(s.ini);
      añadir(s.fin);
    });

    /* 3. Los marcadores, que a alguien le han marcado justo ahí. */
    (op.marcadores || []).forEach(function (m) { añadir(m.t); });

    /* 4. Una rejilla gruesa para que no haya partes del montaje donde no haya
     * ningún candidato. Sin esto, un tramo de 30 s sin cambio de sección y
     * con el reloj ausente se quedaría sin una sola propuesta. */
    var paso = op.paso || 0.5;
    for (t = 0; t <= dur; t += paso) añadir(t);

    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  /* =========================================================================
   * Un criterio: devuelve 0-100 y su explicación
   * ========================================================================= */
  function criterio(t, valor, explicacion) {
    return {
      puntos: Math.round(valor),
      explicacion: explicacion,
      aplica: true
    };
  }

  function noAplica(porque) {
    return { puntos: null, explicacion: porque, aplica: false };
  }

  /* =========================================================================
   * Puntuar un candidato
   * ========================================================================= */

  function puntuarUn(t, op, contexto) {
    var R = contexto.relojModulo;
    var reloj = op.reloj;
    var d = {};

    /* --- 1. Pulso -------------------------------------------------------
     * Se mide en fracción de pulso. Caer exactamente sobre el pulso es 100;
     * a medio pulso de distancia, 0. */
    var pos = (R && reloj) ? R.posicion(reloj, t) : null;
    var periodo = pos && pos.bpm ? 60 / pos.bpm : null;
    if (!periodo) {
      d.pulso = noAplica(T("cortes.sinReloj", "sin reloj musical no se sabe dónde están los pulsos"));
    } else {
      var frac = pos.beat !== null && pos.beat !== undefined
        ? Math.abs(t - R.tiempoDePulso(reloj, pos.segmento, Math.round(pos.beat)))
        : 0;
      var cerca = 1 - Math.min(1, frac / (periodo / 2));
      d.pulso = criterio(t, cerca * 100,
        (cerca > 0.9 ? T("cortes.sobrePulso", "justo sobre un pulso")
          : cerca > 0.5 ? T("cortes.cercaPulso", "cerca de un pulso")
          : T("cortes.medioPulso", "a medio pulso de uno")));
    }

    /* --- 2 y 3. Compás y fin de compás --------------------------------- */
    if (!periodo || !pos || !pos.pulsos_por_compas) {
      d.compas = noAplica(T("cortes.sinCompas", "sin compás no hay dónde caer bien"));
      d.fin_de_compas = noAplica(T("cortes.sinCompas", "sin compás no hay dónde caer bien"));
    } else {
      var porBar = pos.pulsos_por_compas;
      var pulsosDesdeCompas = (pos.beat_de_compas !== null &&
        pos.beat_de_compas !== undefined) ? pos.beat_de_compas : 0;
      d.compas = (pulsosDesdeCompas === 0 && frac < periodo * 0.25)
        ? criterio(t, 100, T("cortes.alPrincipio", {e: pos.compas}, "al principio del compás {e}") + ", el mejor sitio para cortar")
        : noAplica(T("cortes.noPrincipio", "no cae al principio de un compás"));

      var alFinal = pulsosDesdeCompas === porBar - 1 && frac < periodo * 0.25;
      d.fin_de_compas = alFinal
        ? criterio(t, 85, T("cortes.alFinal", {e: pos.compas}, "al final del compás {e}"))
        : noAplica(T("cortes.noFinal", "no cae al final de un compás"));
    }

    /* --- 4. Cambio de sección ----------------------------------------- */
    var sec = enCambioDeSeccion(t, op.secciones);
    d.seccion = sec
      ? criterio(t, 100, T("cortes.enSeccion", {e: sec.nombre}, "justo donde empieza la sección «{e}") + "»: el oído ya esperaba el cambio y el corte se tapa")
      : noAplica(T("cortes.noSeccion", "no hay cambio de sección aquí"));

    /* --- 5. Cambio de tempo ------------------------------------------- */
    var cambioTempo = enCambioDeTempo(t, reloj, R);
    d.tempo = cambioTempo
      ? criterio(t, 90, T("cortes.enTempo", {e: cambioTempo.de}, "justo donde el tempo pasa de {e}") +
          " a " + cambioTempo.a + " BPM")
      : noAplica(T("cortes.noTempo", "el tempo no cambia aquí"));

    /* --- 6. Cambio de métrica ----------------------------------------- */
    var cambioMetrica = enCambioDeMetrica(t, reloj, R);
    d.compas_musical = cambioMetrica
      ? criterio(t, 85, T("cortes.enMetrica", {e: cambioMetrica.de}, "justo donde el compás pasa de {e}") +
          " a " + cambioMetrica.a)
      : noAplica(T("cortes.noMetrica", "el compás no cambia aquí"));

    /* --- 7. Marcador ---------------------------------------------------- */
    var mk = marcadorCercano(t, op.marcadores);
    d.marcador = mk
      ? criterio(t, mk.distancia < 0.5 ? 100 : mk.distancia < 2 ? 70 : 40,
          "hay un marcador «" + (mk.marcador.etiqueta || mk.marcador.tipo) +
          "» a " + redondear(mk.distancia, 2) + " s")
      : noAplica(T("cortes.noMarcador", "no hay ningún marcador cerca"));

    /* --- 8. Distancia al objetivo -------------------------------------- */
    if (op.duracionObjetivo && op.duracionActual) {
      var sobra = op.duracionActual - op.duracionObjetivo;
      /* El error que PRODUCIRÍA cortar aquí: si sobra = 29 s y el punto está
       * a 29 s del final, el error es 0. */
      var error = Math.abs(t - sobra);
      /* Referencia: media compás. Estar dentro de medio compás del sitio
       * exacto ya es estar bien; a un compás entero, mal. */
      /* La referencia es el tamaño de UN COMPÁS, que es la unidad con la que
       * el oído mide «cuánto me he pasado». Sale del propio punto: si cae en
       * un 3/4 el compás dura tres pulsos, no cuatro. */
      var porCompas = (pos && pos.pulsos_por_compas) || 4;
      var ref = periodo ? periodo * porCompas : 2;
      var bien = 1 - Math.min(1, error / Math.max(ref * 2, 1));
      d.distancia = criterio(t, bien * 100,
        "cortar aquí deja " + redondear(op.duracionObjetivo, 1) +
        " s (error de " + redondear(error, 2) + " s)");
    } else {
      d.distancia = noAplica(T("cortes.sinObjetivo", "no hay duración objetivo"));
    }

    /* --- 9. Continuidad ------------------------------------------------ */
    var cerca = distanciaAlCorteMasProximo(t, contexto.cortesExistentes);
    if (!op.evitarAglomerados) {
      d.continuidad = noAplica(T("cortes.noAglo", "no hace falta comprobar aglomerados"));
    } else if (cerca === null) {
      d.continuidad = criterio(t, 70, T("cortes.noCorteCerca", "no hay ningún corte cerca"));
    } else if (cerca < 0.3) {
      d.continuidad = criterio(t, 0,
        "hay un corte a " + redondear(cerca, 2) + " s: amontonaría los cortes");
    } else if (cerca < 1) {
      d.continuidad = criterio(t, 45, "hay un corte a " + redondear(cerca, 2) + " s");
    } else {
      d.continuidad = criterio(t, 100, "el corte más próximo está a " + redondear(cerca, 2) + " s");
    }

    return d;
  }

  function enCambioDeSeccion(t, secciones) {
    if (!secciones || !secciones.length) return null;
    for (var i = 0; i < secciones.length; i++) {
      if (Math.abs(secciones[i].ini - t) < 0.05) return secciones[i];
      if (i > 0 && Math.abs(secciones[i - 1].fin - t) < 0.05) return secciones[i - 1];
    }
    return null;
  }

  function enCambioDeTempo(t, reloj, R) {
    if (!reloj || !reloj.segmentos || reloj.segmentos.length < 2) return null;
    for (var i = 1; i < reloj.segmentos.length; i++) {
      if (Math.abs(reloj.segmentos[i].t0 - t) < 0.05) {
        return { de: reloj.segmentos[i - 1].bpm, a: reloj.segmentos[i].bpm };
      }
    }
    return null;
  }

  function enCambioDeMetrica(t, reloj, R) {
    if (!reloj || !reloj.segmentos || reloj.segmentos.length < 2) return null;
    for (var i = 1; i < reloj.segmentos.length; i++) {
      if (Math.abs(reloj.segmentos[i].t0 - t) < 0.05) {
        return { de: reloj.segmentos[i - 1].compas, a: reloj.segmentos[i].compas };
      }
    }
    return null;
  }

  function marcadorCercano(t, marcadores) {
    if (!marcadores || !marcadores.length) return null;
    var mejor = null;
    for (var i = 0; i < marcadores.length; i++) {
      var d = Math.abs(marcadores[i].t - t);
      if (!mejor || d < mejor.distancia) mejor = { marcador: marcadores[i], distancia: d };
    }
    return mejor && mejor.distancia <= 8 ? mejor : null;
  }

  function distanciaAlCorteMasProximo(t, cortes) {
    if (!cortes || !cortes.length) return null;
    var mejor = Infinity;
    for (var i = 0; i < cortes.length; i++) {
      var d = Math.abs(cortes[i] - t);
      if (d < mejor) mejor = d;
    }
    return mejor === Infinity ? null : mejor;
  }

  /* =========================================================================
   * Media ponderada que entiende el «no aplica»
   * ========================================================================= */

  function combinar(criterios) {
    var sumaPesos = 0, sumaPuntos = 0, aplicados = [], reasons = [];
    for (var clave in criterios) {
      if (!Object.prototype.hasOwnProperty.call(criterios, clave)) continue;
      var c = criterios[clave];
      if (!c || !c.aplica || c.puntos === null) continue;
      var peso = PESOS[clave] || 1;
      sumaPesos += peso;
      sumaPuntos += c.puntos * peso;
      aplicados.push(clave);
      if (c.puntos >= 85) reasons.push(c.explicacion);
    }
    var media = sumaPesos > 0 ? sumaPuntos / sumaPesos : 0;
    /* Los criterios que NO aplican no cuentan, pero también seAvisa de ello:
     * un 100 con tres criterios mirando puede ser peor que un 85 con nueve.
     * Por eso la confianza sale de cuántos_entry. */
    var pesoTotal = 0;
    for (var k in PESOS) if (Object.prototype.hasOwnProperty.call(PESOS, k)) pesoTotal += PESOS[k];
    var cobertura = sumaPesos / pesoTotal;
    return {
      puntos: Math.round(media),
      confianza: redondear(cobertura, 2),
      criterios: aplicados.length,
      razones: reasons
    };
  }

  /* =========================================================================
   * La función principal
   * ========================================================================= */

  function buscar(opciones) {
    var op = {};
    for (var k in opciones || {}) {
      if (Object.prototype.hasOwnProperty.call(opciones, k)) op[k] = opciones[k];
    }
    op.minimo = n(op.minimo, 1.0);
    op.maxCandidatos = Math.round(n(op.maxCandidatos, 40));
    op.paso = n(op.paso, 0.5);

    if (!(op.duracionActual > 0)) {
      return { ok: false, motivo: "No se sabe cuánto dura el montaje." };
    }
    if (!(op.duracionObjetivo > 0)) {
      return { ok: false, motivo: T("cortes.noDuracion", "No hay duración objetivo: no se puede buscar.") };
    }
    if (op.duracionObjetivo > op.duracionActual) {
      return {
        ok: true,
        imposible: true,
        candidatos: [],
        motivo: "El objetivo (" + redondear(op.duracionObjetivo, 2) +
          " s) es más largo que el montaje (" + redondear(op.duracionActual, 2) +
          " s). Hay que AÑADIR música, no cortar."
      };
    }

    var R = moduloReloj();
    var contexto = { relojModulo: R, cortesExistentes: op.cortesExistentes || [] };
    var base = candidatosBase(op);
    if (!base.length) {
      return { ok: false, motivo: T("cortes.noPuntos", "No se ha podido generar ningún punto de corte.") };
    }

    var evaluados = base.map(function (c) {
      var d = puntuarUn(c.t, op, contexto);
      var comb = combinar(d);
      var pos = (R && op.reloj) ? R.posicion(op.reloj, c.t) : null;
      /* La puntuación final penaliza la falta de cobertura.
       *
       * Sin esto pasaba algo que invalidate el ranking entero: el punto que
       * clavaba la duración exacta (29,000 s) sacaba 100, pero solo con DOS
       * criterios mirando — porque en ese sitio no hay cambio de sección, no
       * hay marcador, no cambia el tempo, no cambia el compás, y casi todos
       * los criterios «se abstienen». El punto musicalmente mejor (68 s, donde
       * empieza el pre-estribillo y hay un marcador puesto) sacaba 86 con
       * CINCO criterios, pero quedaba segundo.
       *
       * El ajuste es suave a propósito: con cobertura baja el punto vale
       * menos, pero no mucho menos. No se descarta: puede ser justo lo que
       * busca quien tiene prisa, y el número y la confianza se enseñan juntos
       * para que la decisión sea de quien mira y no del número. */
      var ajuste = comb.puntos * (0.6 + 0.4 * comb.confianza);
      return {
        t: c.t,
        mm: c.t >= 60 ? Math.floor(c.t / 60) + ":" +
          String(Math.round(c.t % 60)).padStart(2, "0")
          : String(redondear(c.t, 2)) + " s",
        bar: pos ? pos.compas : null,
        beat: pos ? pos.beat_de_compas : null,
        bpm: pos ? pos.bpm : null,
        puntos: comb.puntos,
        puntos_ajustados: Math.round(ajuste),
        confianza: comb.confianza,
        criterios: comb.criterios,
        detalle: d,
        razones: comb.razones
      };
    });

    /* Se quedan los mejores, separados lo suficiente para que sirvan de
     * alternativas y no de gemelos. */
    evaluados.sort(function (a, b) {
      if (b.puntos_ajustados !== a.puntos_ajustados) {
        return b.puntos_ajustados - a.puntos_ajustados;
      }
      if (b.puntos !== a.puntos) return b.puntos - a.puntos;
      return Math.abs(a.t - (op.duracionActual - op.duracionObjetivo)) -
             Math.abs(b.t - (op.duracionActual - op.duracionObjetivo));
    });
    var elegidos = [];
    for (var i = 0; i < evaluados.length && elegidos.length < op.maxCandidatos; i++) {
      var cand = evaluados[i];
      var pegado = false;
      for (var j = 0; j < elegidos.length; j++) {
        if (Math.abs(elegidos[j].t - cand.t) < SEPARACION_MIN) { pegado = true; break; }
      }
      if (!pegado) elegidos.push(cand);
    }

    return {
      ok: true,
      candidatos: elegidos,
      evaluados: evaluados.length,
      sobra: redondear(op.duracionActual - op.duracionObjetivo, 3),
      objetivo: redondear(op.duracionObjetivo, 3),
      actual: redondear(op.duracionActual, 3)
    };
  }

  /* ------------------------------------------------------------------
   * «NECESITO UNOS 8 SEGUNDOS DE ALTA INTENSIDAD PARA ESTE ELEMENTO»
   *
   * `buscar()` responde a otra pregunta: dónde CORTA el montaje para que mida
   * lo que debe medir. Esta responde a qué trozo de música encaja con un
   * elemento del programa, y para eso la app ya tiene todo lo necesario en el
   * análisis: la curva de energía, los segmentos con su energía media y su
   * etiqueta, los silencios y los puntos de corte naturales.
   *
   * No inventa intensidad: promedia la energía REAL de los segmentos que
   * solapan la ventana, y pone como motivo lo que el análisis ya sabía (un
   * pico, un cambio de sección, un silencio natural). La intensidad es un
   * dato; la interpretación («esto sirve para el clímax») es del coreógrafo.
   * ------------------------------------------------------------------ */
  function momentos(analisis, opciones) {
    var op = {};
    for (var k in opciones || {}) {
      if (Object.prototype.hasOwnProperty.call(opciones, k)) op[k] = opciones[k];
    }
    var objetivo = n(op.duracion, 8);
    if (!(objetivo > 0)) return { ok: false, motivo: "No hay duración que buscar." };
    var max = Math.round(n(op.max, 6));
    var paso = n(op.paso, 0.25);
    if (!(paso > 0)) paso = 0.25;
    var minimo = n(op.minimo, null);

    var segs = (analisis && analisis.estructura) || [];
    var silencios = (analisis && analisis.silencios) || [];
    var puntos = (analisis && analisis.puntos_corte) || [];
    var dur = n(analisis && analisis.duracion, 0);
    if (!(dur > 0)) return { ok: false, motivo: "El tema no está analizado." };
    if (objetivo > dur) {
      return { ok: true, imposible: true, candidatos: [],
               motivo: "Se piden " + redondear(objetivo, 1) +
                       " s y la música solo dura " + redondear(dur, 1) + " s." };
    }
    if (!segs.length) {
      return { ok: false, motivo: "El análisis no trae estructura: no se puede decidir." };
    }

    /* Energía media de la ventana, ponderada por lo que cada segmento aporta.
     * Un segmento que solo entra un instante no puede igualarse a otro que
     * ocupa media ventana. */
    function intensidadDe(t0, t1) {
      var suma = 0, peso = 0, i;
      for (i = 0; i < segs.length; i++) {
        var s = segs[i];
        var a = Math.max(t0, n(s.inicio, 0));
        var b = Math.min(t1, n(s.fin, dur));
        var d = b - a;
        if (d <= 0) continue;
        suma += d * n(s.energia_media, 0);
        peso += d;
      }
      return peso > 0 ? +(suma / peso).toFixed(3) : 0;
    }

    function motivosDe(t0, t1) {
      var motivos = [], i;
      for (i = 0; i < silencios.length; i++) {
        var s = silencios[i];
        if (n(s.fin, 0) > t0 && n(s.inicio, 0) < t1) {
          motivos.push("silencio natural de " +
                       redondear(n(s.fin, 0) - n(s.inicio, 0), 1) + " s");
        }
      }
      for (i = 0; i < puntos.length; i++) {
        var p = puntos[i];
        if (n(p.t, 0) > t0 && n(p.t, 0) < t1) {
          motivos.push(p.razon || ("punto de corte " + p.tipo));
        }
      }
      for (i = 0; i < segs.length; i++) {
        var sg = segs[i];
        if (sg.etiqueta === "pico" && n(sg.inicio, 0) >= t0 - 0.001 &&
            n(sg.inicio, 0) < t1) {
          motivos.push("segmento de intensidad alta");
        }
      }
      return motivos;
    }

    var out = [];
    for (var t = 0; t <= dur - objetivo + 1e-9; t += paso) {
      var fin = t + objetivo;
      var intensidad = intensidadDe(t, fin);
      if (minimo !== null && intensidad < minimo) continue;
      var motivos = motivosDe(t, fin);
      var calidad = motivos.length ? Math.min(3, 1 + motivos.length) : 1;
      /* Un pico es lo que se busca de verdad: a igual ventana, la de más
       * energía. El redondeo a centésimas evita que 0,701 y 0,699 salten
       * entre puestos por debajo de lo que se oye. */
      out.push({ t: +redondear(t, 2), fin: +redondear(fin, 2),
                 duracion: +redondear(objetivo, 2), intensidad: intensidad,
                 calidad: calidad, motivos: motivos });
    }
    out.sort(function (a, b) {
      if (b.intensidad !== a.intensidad) return b.intensidad - a.intensidad;
      if (b.calidad !== a.calidad) return b.calidad - a.calidad;
      return a.t - b.t;
    });
    /* Momentos que se solapan casi del todo no son dos opciones: son la misma
     * con distinto redondeo. Se queda el primero de cada grupo. */
    var elegido = [];
    for (var j = 0; j < out.length && elegido.length < max; j++) {
      var repetido = false;
      for (var q = 0; q < elegido.length; q++) {
        if (Math.abs(elegido[q].t - out[j].t) < objetivo * 0.6) { repetido = true; break; }
      }
      if (!repetido) elegido.push(out[j]);
    }
    return { ok: true, candidatos: elegido, objetivo: objetivo,
             duracion: redondear(dur, 2), evaluados: out.length };
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.cortes = {
    PESOS: PESOS,
    SEPARACION_MIN: SEPARACION_MIN,
    buscar: buscar,
    momentos: momentos,
    _internas: { combinar: combinar, candidatosBase: candidatosBase }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.cortes;
  }
})(typeof window !== "undefined" ? window : this);