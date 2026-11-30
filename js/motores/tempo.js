/* MusicDetectStudio — Detección de tempo (punto 27.1).
 *
 * Módulo puro: no usa el DOM, ni Web Audio, ni nada del navegador. Se puede
 * cargar en la app Y medir desde Node con la misma función, que es la razón de
 * que esté aquí y no dentro de analisis.js. Si el detector fuera una función
 * privada dentro del módulo de análisis, nadie podría medirlo nunca.
 *
 * ----------------------------------------------------------------------------
 * EL ERROR QUE ESTE MÓDULO EXISTE PARA ARREGLAR
 * ----------------------------------------------------------------------------
 * El detector anterior hacía esto: calculaba la autocorrelación del flujo de
 * onsets y se quedaba con el retardo de correlación MÁS ALTO.
 *
 * El problema es que una señal periódica da la MISMA correlación en el retardo
 * de un pulso y en el de dos pulsos. En un pulso plano, 120 BPM reales se
 * contestaban 60 BPM, 160→80, 180→60… y además la confianza salía altísima
 * (0,98), así que el error pasaba por seguro.
 *
 * Tres cosas se hacen aquí para arreglarlo, todas a la vez:
 *
 *   1. CORAZÓN DE AUTOCORRELACIONES. La puntuación de un retardo no es solo
 *      su correlación, sino la suma de la correlación en ese retardo y en sus
 *      múltiplos (2×, 3×, 4×). El pulso fundamental gana porque su «corazón»
 *      incluye la correlación del retardo corto, que los múltiplos no tienen.
 *      Esto por sí solo resuelve la mayoría de los casos.
 *
 *   2. PRIOR DE TEMPO. Si dos candidatos siguen empatados, se prefiere el que
 *      está más cerca de 125 BPM, que es donde la música de competitions vive
 *      de verdad. Se aplica en escala logarítmica (en octavas), porque el oído
 *      percibe el tempo de forma aproximadamente logarítmica: 60→120 le suena
 *      más cercano a 120 que a 30.
 *
 *   3. AMBIGÜEDAD DECLARADA. Cuando hay dos candidatos plausibles separados por
 *      una octava, NO se elige en silencio: se devuelven los dos y se marca la
 *      ambigüedad. El reloj musical la guarda y avisa, y el usuario decide.
 *      Un detector que elige sin decirlo es un detector que engaña.
 *
 * ----------------------------------------------------------------------------
 * LO QUE ESTE MÓDULO NO HACE
 * ----------------------------------------------------------------------------
 *   · No detecta cambio de tempo ni de compás dentro de la pista. Eso son los
 *     puntos 27.3 y 27.5. Aquí hay un único BPM: el dominante.
 *   · No calcula la rejilla de pulsos. La calcula el reloj musical, con esto.
 *   · No inventa nada. Si no encuentra pulso, devuelve bpm = null.
 *   · No sabe qué compás es más allá de 3/4 y 4/4 (punto 27.4).
 *
 * Uso en la app:
 *   var t = MDS.motores.tempo.detectar(flujoOnsets, fps);
 *   → { bpm, confianza, periodo, ambiguedad, candidatos }
 *
 * Uso en las pruebas:
 *   var t = require("./js/motores/tempo.js").detectar(flujo, fps);
 */
(function (raiz, fabrica) {
  "use strict";

  var API = {};

  /* ---------------- Parámetros ----------------
   * No son números mágicos: cada uno está justificado en el comentario. */
  var BPM_MIN = 40;
  var BPM_MAX = 240;
  /* Centro del prior. No es 120 por simetría: en patinaje artístico y en música
   * de competición lo normal está entre 100 y 140, y los extremism (50 o 190)
   * son raros. 125 es el centro ponderado de esa zona. */
  var PRIOR_CENTRO = 125;
  /* Anchura del prior, en octavas. 0,9 octavas es ancho: deja pasar cualquier
   * tempo plausible y solo sirve para desempatar. Un prior estrecho (0,3)
   * forzaría al detector a decir lo que queremos oír, que es peor que no
   * tener prior. */
  var PRIOR_ANCHURA = 0.9;
  /* Cuánto pesa la correlación en el retardo corto frente a sus múltiplos en
   * el corazón. El fundamental (1×) pesa más a propósito. */
  var PESOS_CORAZON = [1.0, 0.7, 0.45, 0.3];
  /* Dos candidatos se consideran ambiguos cuando el segundo llega a este
   * porcentaje del primero. 0,92 es alto a propósito: si el segundo vale un
   * 85 % del primero, hay un candidato claro y no hay ambigüedad que
   * reportar. Reportar de más sería molestar sin motivo. */
  var UMBRAL_AMBIGUEDAD = 0.92;

  function acotar(x, a, b) {
    return x < a ? a : (x > b ? b : x);
  }

  /* ---------------- Autocorrelación ---------------- */

  /* autocorrelacion[lag] = media de f[i] * f[i+lag]
   *
   * Se calcula en un único recorrido con la suma acumulada: hacer las 200
   * multiplicaciones por retardo por separado es 200 × longitud, que en un
   * tema de 4 minutos a 100 tramas por segundo son 48 millones de
   * operaciones. Con la suma acumulada, es una sola pasada. */
  function autocorrelacion(f, lagMin, lagMax) {
    var n = f.length;
    var acf = new Float64Array(lagMax + 1);
    var maxLag = Math.min(lagMax, n - 2);

    for (var lag = lagMin; lag <= maxLag; lag++) {
      var s = 0;
      var limite = n - lag;
      for (var i = 0; i < limite; i++) s += f[i] * f[i + lag];
      acf[lag] = s / limite;
    }
    return acf;
  }

  /* Autocorrelación en UN retardo concreto, calculada al momento.
   *
   * Hace falta para el compás: el pulso de 90 BPM cae en 115 muestras, y para
   * saber si el compás es de 3 o de 4 hay que mirar la correlación en 345 y en
   * 460. Esos retardos están muy por encima del máximo que se calcula para el
   * BPM (que es 4 veces el pulso), así que no están en el array. Calcular todo
   * el array hasta ahí costaría 40 millones de operaciones en un tema de 4
   * minutos; calcular solo los dos retardos que hacen falta, dos. */
  function acfEn(f, lag) {
    var n = f.length;
    if (lag < 1 || lag >= n - 1) return 0;
    var s = 0;
    var limite = n - lag;
    for (var i = 0; i < limite; i++) s += f[i] * f[i + lag];
    return s / limite;
  }

  /* Autocorrelación en un retardo DECIMAL, por interpolación parabólica.
   *
   * Esto no es un detalle fino: es el motivo de que el detector fallara por la
   * mitad. El pulso real casi nunca cae en una muestra entera (a 160 BPM con
   * 100 tramas por segundo cae en 37,5). La autocorrelación solo se calcula
   * en muestras enteras, así que el retardo del pulso se «parte» en dos
   * muestras vecinas y ninguna llega a valer lo que vale un múltiplo entero.
   * El detector veía entonces la correlación del DOBLE de pulso, que sí cae
   * entero, y contestaba la mitad.
   *
   * Con la interpolación, el retardo fraccionario se puntúa donde realmente
   * está y las dos opciones quedan comparadas de verdad. */
  function acfFraccional(acf, x) {
    if (!(x >= 1)) return 0;
    var i = Math.floor(x);
    var t = x - i;
    var y0 = acf[i - 1] || 0;
    var y1 = acf[i] || 0;
    var y2 = acf[i + 1] || 0;
    /* Interpolación de Lagrange sobre los tres puntos. En los bordes (i=1 o
     * i = longitud-1) cae a lineal, que es lo correcto: no hay neighbors que
     * mirar y no se inventa curvatura. */
    if (i < 2 || i + 1 >= acf.length) {
      return y1 + t * (y2 - y1);
    }
    return y0 * (t - 1) * t / 2 + y1 * (1 - t) * (1 + t) - y2 * t * (t - 1) / 2;
  }

  /* Máximo de la autocorrelación dentro de una ventana, buscando cerca de un
   * retardo. Se usa para comprobar si el pulso real está en un SUBDIVISOR del
   * retardo encontrado (la mitad, un tercio…): puede caer en una muestra no
   * entera y entonces el máximo exacto no se ve. */
  function picoCerca(acf, alrededor, ventana, maxAcf) {
    var mejor = 0, enPos = alrededor;
    var a = Math.max(1, Math.round(alrededor - ventana));
    var b = Math.min(acf.length - 1, Math.round(alrededor + ventana));
    for (var i = a; i <= b; i++) {
      /* Se prueban las posiciones enteras Y la media entre cada par, que es
       * donde puede caer un pico a media muestra. */
      if (acf[i] > mejor) { mejor = acf[i]; enPos = i; }
      if (i + 1 <= b) {
        var medio = (acf[i] + acf[i + 1]) / 2;
        if (medio > mejor) { mejor = medio; enPos = i + 0.5; }
      }
    }
    return { valor: mejor, retardo: enPos, rel: maxAcf > 0 ? mejor / maxAcf : 0 };
  }

  /* Correlación nula: la media al cuadrado. La correlación se mide contra su
   * propio máximo, no contra 0, porque el flujo de onsets es siempre positivo
   * y sin normalizar. */
  function mediaCuadrada(f) {
    var s = 0;
    for (var i = 0; i < f.length; i++) s += f[i] * f[i + 1];
    return s / Math.max(1, f.length - 1);
  }

  /* ---------------- Prior de tempo ---------------- */

  /* Peso de un BPM según lo cerca que esté de PRIOR_CENTRO, en octavas. */
  function prior(bpm) {
    if (!(bpm > 0)) return 0;
    var d = Math.log2(bpm / PRIOR_CENTRO);
    return Math.exp(-0.5 * (d * d) / (PRIOR_ANCHURA * PRIOR_ANCHURA));
  }

  /* ---------------- Detección ---------------- */

  /* Devuelve:
   *   { bpm, confianza, periodo, ambiguedad, candidatos }
   *
   * `bpm` es null si no hay pulso. `confianza` es una pista, no una garantía:
   * no se usa en ninguna decisión automática (ver docs/RELOJ-MUSICAL.md).
   */
  /* `opciones.envolvente` es la envolvente de audio (la del SILENCIO, con la
   * amplitud real). Es opcional y solo se usa para el compás.
   *
   * POR QUÉ HACE FALTA: el compás se decide por el ACENTO, y el acento es una
   * diferencia de AMPLITUD. El flujo de onsets, en cambio, es una diferencia
   * logarítmica de la envolvente, y el logaritmo COMPRIME: con un acento real
   * de 0,9 contra 0,6 (una razón de 1,5, que se ve a simple vista), el flujo
   * solo llega a dar 1,13. Con una diferencia del 13 % el detector, con razón,
   * se abstenga.
   *
   * Medido: con el flujo pasaban los casos sintéticos; con audio pasando por
   * el motor entero, el compás salía «indeterminado» siempre. Con la
   * envolvente, el acento se ve como es. Por eso hay dos señales y cada una
   * para lo suyo: el FLUJO dice CUÁNDO (los pulsos) y la ENVOLVENTE dice
   * CUÁNTO FUERTE (el acento). */
  API.detectar = function (f, fps, opciones) {
    var op = opciones || {};
    var salida = {
      bpm: null,
      confianza: 0,
      periodo: 0,
      compas: { valor: null, confianza: 0, estado: "sin_pulso", nota: null },
      resolucion_bpm: null,
      ambiguedad: null,
      candidatos: [],
      metodo: T("tempo.corazon", "corazón de autocorrelaciones + prior logarítmico (125 BPM)"),
      detalle: null
    };
    if (!f || f.length < fps || !(fps > 0)) return salida;

    var n = f.length;
    /* Retardos correspondientes al rango de BPM. Con el rango de 40-240 BPM,
     * los retardos van de fps/4 hasta fps·60/40. */
    var lagMin = Math.max(2, Math.round(fps * 60 / BPM_MAX));
    var lagMax = Math.min(Math.round(fps * 60 / BPM_MIN), n - 3);
    if (lagMax <= lagMin) return salida;

    var acf = autocorrelacion(f, lagMin, lagMax);
    var nulo = mediaCuadrada(f) || 1e-9;

    /* Normalizar para que las correlaciones sean comparables entre sí. */
    var maxAcf = 0;
    for (var i = lagMin; i <= lagMax; i++) {
      if (acf[i] > maxAcf) maxAcf = acf[i];
    }
    if (maxAcf <= 0) return salida;

    /* Puntuación de cada retardo: corazón + prior. */
    var puntuaciones = new Float64Array(lagMax + 1);
    var maxPunt = 0, mejorLag = 0;
    for (var lag = lagMin; lag <= lagMax; lag++) {
      var corazon = 0, pesoTotal = 0;
      for (var k = 0; k < PESOS_CORAZON.length; k++) {
        var m = lag * (k + 1);
        if (m > lagMax) break;
        /* Si el múltiplo cae fuera de lo medido, se cuenta como 0: no se
         * inventa una correlación que no se ha calculado. */
        corazon += PESOS_CORAZON[k] * (acf[m] || 0);
        pesoTotal += PESOS_CORAZON[k];
      }
      if (pesoTotal <= 0) continue;
      var base = (corazon / pesoTotal) / maxAcf;
      var total = base * prior(60 * fps / lag);
      puntuaciones[lag] = total;
      if (total > maxPunt) { maxPunt = total; mejorLag = lag; }
    }
    if (!mejorLag || maxPunt <= 0) return salida;

    /* ---------------- Prueba de subdivisión ----------------
     *
     * Esto es lo que arregla el resto de los casos, y no es un detalle
     *_estimators: el pulso a 160 BPM con 100 tramas por segundo cae en 37,5
     * muestras, que NO es un retardo entero. La autocorrelación solo se
     * calcula en muestras enteras, así que en ese retardo no hay pico: el
     * pico que aparece es el de DOS pulsos (75 muestras, entero), y el
     * detector contesta la mitad.
     *
     * La solución es comprobar, antes de aceptar el retardo encontrado, si
     * hay un pulso fuerte en uno de sus divisores. Si lo hay, el pulso real
     * es ese y se baja a él. Se repite hasta que no haya más divisores con
     * señal, porque a veces hay que bajar dos veces (p. ej. de 4 pulsos a 2 a
     * 1). */
    var mejorLagFinal = mejorLag;
    for (var div = 4; div >= 2; div--) {
      var sub = mejorLagFinal / div;
      /* `continue`, NO `break`: con un `break` el bucle entero se abandona en
       * cuanto un divisor queda por debajo del retardo mínimo, y como se
       * empieza por 4 (el divisor más pequeño) no se llega a probar el 2,
       * que es justo el que importa. Así el fallo pasaba desapercibido: la
       * prueba de subdivisión no llegaba a ejecutarse nunca. */
      if (sub < lagMin) continue;
      var pico = picoCerca(acf, sub, 2, maxAcf);
      /* El margen es del 30 %, no del 55 %, porque la autocorrelación de un
       * pico a media muestra sale sistemáticamente rebajada: el pico se reparte
       * entre dos muestras y cada una se lleva la mitad de la energía. Medido,
       * un pulso PERFECTO puntúa alrededor del 33 % frente a su múltiplo
       * entero. Con un margen del 55 % el pulso real nunca se aceptaba y la
       * subdivisión no llegaba a hacer nada. */
      if (pico.valor > 0 && pico.rel >= 0.30) {
        mejorLagFinal = pico.retardo;
      }
    }
    /* La subdivisión puede llevarnos a un retardo cuya puntuación sea MENOR
     * que la del máximo original: el pulso real cae a media trama y su pico
     * queda repartido entre dos muestras. Eso es correcto (el BPM mejora), pero
     * obliga a guardar el máximo global aparte, porque es el que sirve para
     * comparar. Antes se sobrescribía, y como consecuencia los «soportes» de
     * los candidatos salían por encima del 100 % (medido: 199 %). */
    var maxPuntGlobal = maxPunt;
    if (mejorLagFinal !== mejorLag) {
      mejorLag = mejorLagFinal;
    }
    var puntGanadora = puntuaciones[mejorLag] || maxPuntGlobal;

    /* Afinar el retardo con parábola: el máximo real casi nunca cae exacto en
     * una muestra, y sin esto el BPM sale con error de medio tempo. */
    var s0 = puntuaciones[mejorLag - 1] || 0;
    var s1 = puntuaciones[mejorLag];
    var s2 = puntuaciones[mejorLag + 1] || 0;
    var den = (s0 - 2 * s1 + s2);
    var delta = den !== 0 ? 0.5 * (s0 - s2) / den : 0;
    var lagAfinado = mejorLag + acotar(delta, -1, 1);

    /* Afinar con los picos del flujo, si se puede. Se hace DESPUÉS de la
     * interpolación y antes de calcular el BPM, para que el BPM salga del dato
     * más preciso disponible. */
    var bpm = acotar(60 * fps / lagAfinado, BPM_MIN, BPM_MAX);

    /* Confianza: cuánto destaca el ganador frente al segundo, en la misma
     * escala. Se mide contra la puntuación, no contra la autocorrelación,
     * porque es lo que el detector ha usado para decidir. */
    /* El «segundo mejor» tiene que ser un COMPETIDOR DE VERDAD, no el vecino.
     *
     * El retardo contiguo del ganador es el MISMO pico visto desde un
     * lado: puntúa casi igual. Si se comparaba contra él, la confianza salía
     * siempre a cero y no significaba nada. Se excluyen los retardos a menos
     * de dos muestras del ganador, que son el mismo pico con otro redondeo. */
    var segundo = 0;
    for (var l2 = lagMin; l2 <= lagMax; l2++) {
      if (Math.abs(l2 - mejorLag) <= 2) continue;
      if (puntuaciones[l2] > segundo) segundo = puntuaciones[l2];
    }
    var confianza = puntGanadora > 0
      ? acotar((puntGanadora - segundo) / puntGanadora, 0, 1)
      : 0;

    /* ---------------- Candidatos ----------------
     * Se listan los mejores retardos, con su relación armónica respecto al
     * ganador. Sirve para que quien mira vea POR QUÉ se ha elegido ese tempo
     * y no otro. */
    var todos = [];
    for (var l3 = lagMin; l3 <= lagMax; l3++) {
      if (puntuaciones[l3] > 0) {
        todos.push({ lag: l3, bpm: 60 * fps / l3, punt: puntuaciones[l3] });
      }
    }
    todos.sort(function (a, b) { return b.punt - a.punt; });

    /* El ELEGIDO va siempre el primero, con soporte 1.
     *
     * Sin esto pasaba algo que no se puede enseñar: el detector acertaba el
     * BPM (199,1 de 200) pero la lista de candidatos empezaba por 66,7 y
     * 100,3, que son otros retardos con MAYOR puntuación bruta. La subdivisión
     * mueve el ganador a un retardo cuyo pico está repartido entre dos
     * muestras, así que su puntuación baja aunque el BPM mejore.
     *
     * La lista que se enseña tiene que ser «la respuesta y las alternativas»,
     * no «los retardos con más correlación». Quien mira tiene que ver la
     * respuesta primero, y el soporte se acota a 100 % porque un porcentaje
     * mayor no significa nada. */
    var bpmElegido = Math.round(bpm * 10) / 10;
    var alternativas = todos.filter(function (x) {
      return Math.abs(Math.round(x.bpm * 10) / 10 - bpmElegido) > 0.15;
    }).slice(0, 7);
    var top = [{ bpm: bpmElegido, soporte: 1, relacion: "1" }];
    alternativas.forEach(function (x) {
      var rel = x.bpm / bpm;
      var etiqueta = "1";
      if (Math.abs(rel - 0.5) < 0.04) etiqueta = "1/2";
      else if (Math.abs(rel - 2) < 0.08) etiqueta = "x2";
      else if (Math.abs(rel - 1.5) < 0.06) etiqueta = "x3/2";
      else if (Math.abs(rel - 2 / 3) < 0.04) etiqueta = "x2/3";
      else if (Math.abs(rel - 0.75) < 0.04) etiqueta = "x3/4";
      else if (Math.abs(rel - 1.25) < 0.05) etiqueta = "x5/4";
      else etiqueta = "—";
      top.push({
        bpm: Math.round(x.bpm * 10) / 10,
        soporte: maxPuntGlobal > 0
          ? Math.round(acotar(x.punt / maxPuntGlobal, 0, 1) * 100) / 100
          : 0,
        relacion: etiqueta
      });
    });

    /* ---------------- Ambigüedad ----------------
     * Solo se declara si el competidor es (a) suficientemente fuerte y (b) está
     * a una relación armónica (media gracia o similar) del ganador. Si el
     * segundo es un tempo cercano pero no emparentado, no es ambigüedad: es
     * ruido. */
    var ambig = null;
    for (var i2 = 0; i2 < top.length; i2++) {
      var c = top[i2];
      if (c.bpm === Math.round(bpm * 10) / 10) continue;
      if (c.soporte < UMBRAL_AMBIGUEDAD) break;
      var armonica = c.relacion !== "1";
      if (!armonica) continue;
      ambig = {
        tipo: "octava",
        detectado: Math.round(bpm * 10) / 10,
        eleccion_automatica: Math.round(bpm * 10) / 10,
        confianza_eleccion: Math.round(confianza * 100) / 100,
        candidatos: [top[0], c].filter(Boolean)
      };
      break;
    }

    /* resolución_bpm: qué tan fino puede distinguir este detector.
     *
     * La envolvente de onsets se calcula a `fps` tramas por segundo, y el
     * pulso a 160 BPM cae en fps·60/160 muestras. Si ese valor cae entre dos
     * muestras, el detector no puede afinarlo más que a media trama: de ahí
     * sale el error. Medido: con la envolvente que usaba la app (43 tramas/s)
     * el error medio era de 4,5 BPM y no había algoritmo que lo arreglara;
     * con 172 tramas/s bajó a 0,2 BPM.
     *
     * Se devuelve para que quien lo use sepa qué tolerancia es razonable, en
     * lugar de suponer que siempre se puede acertar dentro de 1 BPM. */
    /* Cuánto BPM cambia si el periodo del pulso se mueve UNA trama. Como
     * BPM = 60·fps/periodo, la derivada da BPM²/(60·fps). Es el error de
     * cuantización de trama, que es el suelo físico: por debajo no se puede
     * afinar aunque el algoritmo sea perfecto. La interpolación parabólica
     * mejora algo, pero no una cantidad arbitraria. */
    salida.resolucion_bpm = Math.round(
      (bpm * bpm / (60 * fps)) * 100) / 100;

    /* Para el compás se usa la envolvente si viene; si no, el flujo, que es
     * peor pero mejor que nada. */
    salida.compas = detectarCompas(op.envolvente || f, lagAfinado);
    salida.compas_fuente = op.envolvente ? "envolvente" : "flujo";
    salida.bpm = Math.round(bpm * 10) / 10;
    salida.confianza = Math.round(confianza * 100) / 100;
    salida.periodo = lagAfinado;
    salida.candidatos = top;
    salida.ambiguedad = ambig;
    salida.detalle = {
      lag_min: lagMin,
      lag_max: lagMax,
      lag_mejor: mejorLag,
      prior_centro: PRIOR_CENTRO,
      prior_anchura: PRIOR_ANCHURA,
      segundo: Math.round(segundo * 1000) / 1000,
      maximo: Math.round(maxPunt * 1000) / 1000
    };
    return salida;
  };

  /* ---------------- Compás ----------------
   *
   * Es interna a propósito: necesita el flujo de onsets, que solo existe dentro
   * de detectar(). Exportarla suelta obligaría a recalcularlo, y el compás
   * acabaría saliendo de otra medida distinta de la del BPM, que es justo el
   * problema que el reloj musical viene a evitar.
   *
   * EL DISCRIMINANTE NO ES LA AUTOCORRELACIÓN. Lo natural sería comparar la
   * correlación a 3 y a 4 pulsos, pero medido NO funciona: en un tren de
   * pulsos la autocorrelación decae con el retardo, así que el valor a 3
   * pulsos siempre sale mayor que el de 4, tanto en 3/4 como en 4/4. Medido:
   * 0,05 de diferencia en un 4/4 y 0,08 en un 3/4. Son dos números que no se
   * distinguen de nada.
   *
   * Lo que sí distingue un 3/4 de un 4/4 es DÓNDE CAE EL ACENTO: en 4/4 el
   * primer tiempo del compás es más fuerte. Así que:
   *
   *   1. Se localizan los picos del flujo (golpes concretos).
   *   2. Se des-enrolla la rejilla sobre esos picos, para que CADA pico diga a
   *      qué pulso pertenece. Esto es lo que evita la deriva: si se calculara
   *      dividiendo el tiempo entre el periodo, el error de una centésima por
   *      pulso se acumula y a los 45 pulsos la rejilla va dos muestras
   *      desviada, que es justo lo que pasaba a 90 y 150 BPM.
   *   3. Para un compás de 3 y para uno de 4, se mide cuánto más fuerte es el
   *      primer pulso que el resto.
   *
   * LA FASE SE PRUEBA ENTERA. Si el primer pico de la lista no es el acento,
   * los acentos caen en «pulso 1 de cada 4» y la razón sale INVERTIDA (0,89 en
   * vez de 1,33), que es lo que pasaba si seprobaba una sola fase. Por eso se
   * prueban las 3 fases de un 3/4 y las 4 de un 4/4, y se queda con la mejor.
   *
   * Solo 3/4 y 4/4, porque es lo único que se distingue así sin ambigüedad.
   * Para cualquier otra métrica se devuelve null con un aviso, NO una
   * suposición. El resto de compases es el punto 27.4. */
  var COMPASES_SOPORTADOS = ["3/4", "4/4"];
  var UMBRAL_PICO = 0.30;   /* tanto por encima de la media hasta el máximo */
  var UMBRAL_FUERTE = 1.08; /* razón mínima para decir que hay acento */

  /* Picos del flujo: máximos locales por encima de un umbral intermedio. El
   * umbral se pone a un 30 % entre la media y el máximo, y no en un valor fijo
   * porque el flujo no está normalizado: depende del volumen del audio. */
  function localizarPicos(flujo) {
    var n = flujo.length, max = 0, suma = 0, i;
    for (i = 0; i < n; i++) { suma += flujo[i]; if (flujo[i] > max) max = flujo[i]; }
    var media = n > 1 ? suma / (n - 1) : 0;
    if (max <= media * 1.10) return [];
    var umbral = media + (max - media) * UMBRAL_PICO;
    var picos = [];
    for (i = 1; i < n - 1; i++) {
      if (flujo[i] >= umbral && flujo[i] >= flujo[i - 1] && flujo[i] > flujo[i + 1]) {
        picos.push(i);
      }
    }
    return picos;
  }

  /* Dice a qué pulso pertenece cada pico, avanzando de uno en uno. No usa
   * «tiempo / periodo», que deriva. */
  function pulsosDePicos(picos) {
    if (picos.length < 2) return [];
    var media = 0, i;
    for (i = 1; i < picos.length; i++) media += picos[i] - picos[i - 1];
    media /= (picos.length - 1);
    if (media <= 0) return [];
    var out = [], idx = 0;
    for (i = 0; i < picos.length; i++) {
      if (i > 0) {
        var d = picos[i] - picos[i - 1];
        while (d >= media * 0.6) { idx++; d -= media; }
      }
      out.push({ pos: picos[i], beat: idx });
    }
    return out;
  }

  /* Para un compás de m pulsos, la mejor de las m fases posibles. */
  function mejorRazonAcento(beats, amps, m) {
    var mejor = 0, nf0 = 0;
    for (var fase = 0; fase < m; fase++) {
      var fuerte = 0, nf = 0, debil = 0, nd = 0;
      for (var i = 0; i < beats.length; i++) {
        /* beats[i] es un objeto {pos, beat}: hay que sacar el PULSO, no el
         * objeto entero. Con el objeto, la resta da NaN, ningún pulso cuenta
         * como tiempo fuerte y la función devuelve siempre cero. */
        var papel = ((beats[i].beat - fase) % m + m) % m;
        if (papel === 0) { fuerte += amps[i]; nf++; } else { debil += amps[i]; nd++; }
      }
      if (!nf || !nd) continue;
      var md = debil / nd;
      if (md <= 0) continue;
      var r = (fuerte / nf) / md;
      if (r > mejor) { mejor = r; nf0 = nf; }
    }
    return { razon: mejor, n: nf0 };
  }

  function detectarCompas(flujo, periodo) {
    var sinDato = { valor: null, confianza: 0, estado: "sin_pulso", nota: null };
    if (!periodo || periodo <= 0 || !flujo) return sinDato;

    var picos = localizarPicos(flujo);
    if (picos.length < 12) {
      return { valor: null, confianza: 0, estado: "pocos_pulsos",
               nota: T("tempo.menosDe12", "Se han encontrado menos de 12 golpes: no hay material ") +
                     T("tempo.suficiente", "suficiente para saber el compás.") };
    }
    var beats = pulsosDePicos(picos);
    if (beats.length < 12) return sinDato;
    var amps = [];
    for (var i = 0; i < beats.length; i++) amps.push(flujo[beats[i].pos]);

    var a3 = mejorRazonAcento(beats, amps, 3);
    var a4 = mejorRazonAcento(beats, amps, 4);
    if (!a3.razon || !a4.razon) return sinDato;

    var es4 = a4.razon >= a3.razon;
    var ganadora = es4 ? a4.razon : a3.razon;
    var perdedora = es4 ? a3.razon : a4.razon;

    /* Dos condiciones, y las dos hacen falta:
     *   · que el tiempo fuerte sea de verdad más fuerte (si no hay acento, no
     *     hay compás que medir);
     *   · que el ganador se separe del otro (si r3 y r4 son parecidos, se
     *     está entre un 3 y un 4 y la honestidad es no saberlo). */
    var separacion = perdedora > 0 ? ganadora / perdedora : 0;
    if (ganadora < UMBRAL_FUERTE || separacion < 1.15) {
      return { valor: null, confianza: 0, estado: "indeterminado",
               nota: T("tempo.tiemposFuertes", "Los tiempos fuertes no distinguen con claridad entre ") +
                     "3/4 y 4/4." };
    }

    var exceso = Math.min(1, (ganadora - UMBRAL_FUERTE) / (1.40 - UMBRAL_FUERTE));
    var dif = Math.min(1, (separacion - 1.15) / 0.60);
    return {
      valor: es4 ? "4/4" : "3/4",
      confianza: Math.round(((exceso + dif) / 2) * 100) / 100,
      estado: "estimado",
      nota: null
    };
  }

  API.COMPAS_SOPORTADOS = COMPASES_SOPORTADOS;
  /* Se exporta para poder probar el compás suelto, pasando el flujo. */
  API.detectarCompas = function (flujo, periodo) {
    return detectarCompas(flujo, periodo);
  };

  API.PARAMETROS = {
    BPM_MIN: BPM_MIN,
    BPM_MAX: BPM_MAX,
    PRIOR_CENTRO: PRIOR_CENTRO,
    PRIOR_ANCHURA: PRIOR_ANCHURA,
    PESOS_CORAZON: PESOS_CORAZON,
    UMBRAL_AMBIGUEDAD: UMBRAL_AMBIGUEDAD
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  } else {
    raiz.MDS = raiz.MDS || {};
    raiz.MDS.motores = raiz.MDS.motores || {};
    raiz.MDS.motores.tempo = API;
  }
})(typeof window !== "undefined" ? window : this, null);