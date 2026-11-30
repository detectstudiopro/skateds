/* MusicDetectStudio — Similitud entre temas (J3).
 *
 * Módulo puro: compara dos análisis de música y dice, con honestidad, qué
 * tan parecidos son. Sin DOM, sin Web Audio, sin i18n: se carga en la app
 * Y se mide desde Node con la misma función, que es la razón de que esté
 * aquí y no dentro de app.js.
 *
 * ----------------------------------------------------------------------------
 * POR QUÉ EXISTE Y QUÉ DECLARACIÓN ARREGLA
 * ----------------------------------------------------------------------------
 * J3 es «analizador musical avanzado (tonalidad, similitud)». La tonalidad
 * la resolvió A6 (`tonalidad.js`); la similitud no existía: no había ninguna
 * forma de preguntar «¿qué temas se parecen a este?» sin que alguien los
 * oyera uno a uno. Además, A6 dejó en cada análisis una `huella` —el
 * cromagrama medio de 12 números— precisamente declarada como «lo que J3
 * usará para comparar temas sin repetir la FFT». Este módulo es esa promesa
 * cumplida.
 *
 * CÓMO COMPARA (tres componentes, cada uno pesado y declarado):
 *
 *   1. ARMÓNICA. Coseno entre las dos huellas de 12 clases de tono. Es el
 *      componente principal: la huella resume qué notas domina la pieza.
 *      Una huella sin datos (silencio o análisis anterior a A6) no se
 *      compara: no hay vector que comparar, y fingir que lo hay sería
 *      inventar. Tampoco se compara una huella PLANA (distancia a la
 *      distribución uniforme < umbral): el coseno de una huella plana
 *      contra cualquier otra se acerca a 0,9 y declararía «parecido» a
 *      ruido — el umbral UMBRAL_ESTRUCTURA está calibrado con señales
 *      reales (música ≥ 0,21; ruido 0,075; clics 0,047).
 *
 *   2. TEMPO. Distancia relativa entre los dos BPM con PLEGADO DE OCTAVA:
 *      120 y 60 BPM son el mismo tempo a medio tiempo, y el propio detector
 *      de BPM ya declara esa ambigüedad — llamarlos «distintos» sería
 *      contradecir al reloj musical. Si alguno de los dos BPM no existe
 *      (análisis sin tempo detectado), el componente no se computa.
 *
 *   3. TONALIDAD. Solo si ambas están `estimado` (A6): misma tónica y modo
 *      → 1; misma tónica con modo distinto (Do mayor / Do menor) → 0,7;
 *      relativa (Do mayor / La menor, tercera menor arriba) → 0,6;
 *      tónicas distintas sin relación → 0. Si alguna es `indeciso` o
 *      `sin_datos`, el componente no se computa: lo que A6 no afirmó, aquí
 *      no se usa.
 *
 *   puntuacion = Σ(peso × valor) / Σ(peso de los componentes disponibles)
 *   confianza  = Σ(peso disponible) / Σ(peso total)
 *
 *   La confianza es literalmente «cuánto del comparador se pudo usar»: dos
 *   temas sin huella no pueden dar un 100 % de confianza por mucho BPM que
 *   tengan.
 *
 * ESTADOS (los mismos tres que A6, por la misma razón):
 *
 *   · `estimado`   — se computó la parte armónica (el componente principal).
 *                    Trae `puntuacion` (0–1), `confianza` y `veredicto`.
 *   · `indeciso`   — la huella no se pudo comparar (falta o está vacía) pero
 *                    hay algo de tempo/tonalidad. Trae `puntuacion` de lo
 *                    poco que hubo y `veredicto: null`: NO se juzga con una
 *                    parte menor del comparador.
 *   · `sin_datos`  — no había nada que comparar. `puntuacion: null`.
 *
 *   El `veredicto` (solo con `estimado`) es `parecido` / `zona_gris` /
 *   `distinto` según dos umbrales declarados. La zona gris existe porque
 *   decir «parecido» o «distinto» a un valor intermedio sería una
 *   simplificación mentirosa; la zona gris es la respuesta honesta.
 *
 * LO QUE ESTE MÓDULO NO HACE
 *
 *   · No oye audio: compara ANÁLISIS ya calculados (huella/BPM/tonalidad).
 *   · No decide por el usuario: devuelve números y un veredicto con sus
 *     umbrales a la vista; quién elige un tema es quien lo usa.
 *   · No compara forma de onda, letra ni estructura de secciones (A3/A4 ya
 *     la miden, pero meterlas aquí sería cambiar el peso de los componentes
 *     sin calibrarlos).
 *   · No empareja pistas de vídeo ni detecta plagios.
 *
 * Uso en la app:
 *   var r = MDS.motores.similitud.comparar(analisisA, analisisB);
 *   → { estado, puntuacion, confianza, veredicto, componentes, nota }
 *   var lista = MDS.motores.similitud.ordenar(ref, [a, b, c]);
 *
 * Uso en las pruebas:
 *   var s = require("./js/motores/similitud.js");
 */
(function (raiz, fabrica) {
  "use strict";

  var API = {};

  /* ---------------- Parámetros ----------------
   * Cada número está justificado en su comentario; se pueden sobreescribir
   * por opts en cualquier llamada (mismo patrón que tonalidad.js). */
  var PARAMETROS = {
    /* Pesos de los tres componentes. La armónica manda porque es la única
     * que resume la pieza entera (12 clases de tono); el tempo y la
     * tonalidad son señales auxiliares — dos temas al mismo tempo pueden
     * ser de géneros opuestos. */
    PESO_ARMONICA: 0.60,
    PESO_TEMPO: 0.25,
    PESO_TONALIDAD: 0.15,
    /* Veredicto sobre la puntuación global, calibrado con huellas REALES
     * (señales sintéticas pasadas por tonalidad.js), no con perfiles
     * ideales: misma pieza → 1,00; relativa (Do mayor / La menor) → 0,97;
     * tónica vecina (Do/Re) → 0,81; tónica cromática (Do/Do#) → 0,71;
     * trítona (Do/Fa#) → 0,46. Por encima de 0,90 solo entran piezas que
     * comparten casi todo su material armónico (la propia o su relativa);
     * por debajo de 0,75 quedan las claves sin relación. */
    UMBRAL_PARECIDO: 0.90,
    UMBRAL_DISTINTO: 0.75,
    /* Estructura mínima de una huella para compararla: distancia de
     * variación total contra la distribución plana (1/12 en cada clase).
     * Medido con señales reales: música ≥ 0,21 (Do 0,229 · La menor 0,212
     * · Re 0,260 · Fa# 0,339), ruido 0,075 y clics de metrónomo 0,047.
     * Por debajo de 0,15 la huella es «plana»: el coseno contra cualquier
     * cosa daría ~0,9 y declararía «parecido» a ruido — con este umbral,
     * ese caso cae a indeciso con la razón dicha. */
    UMBRAL_ESTRUCTURA: 0.15
  };

  function mezclar(opts) {
    var P = {};
    for (var k in PARAMETROS) P[k] = PARAMETROS[k];
    if (opts) {
      for (var j in PARAMETROS) {
        if (Object.prototype.hasOwnProperty.call(opts, j) &&
            typeof opts[j] === "number" && isFinite(opts[j])) {
          P[j] = opts[j];
        }
      }
    }
    return P;
  }

  /* ---------------- Utilidades de datos ---------------- */

  function esHuella(v) {
    if (!v || (typeof v !== "object")) return false;
    if (typeof v.length !== "number" || v.length !== 12) return false;
    for (var i = 0; i < 12; i++) {
      if (typeof v[i] !== "number" || !isFinite(v[i]) || v[i] < 0) return false;
    }
    return true;
  }

  function norma(v) {
    var s = 0;
    for (var i = 0; i < 12; i++) s += v[i] * v[i];
    return Math.sqrt(s);
  }

  /* Distancia de variación total contra la distribución plana: 0 = huella
   * plana (sin estructura tonal), cuanto más alto, más definida. */
  function estructura(v) {
    var s = 0, i;
    for (i = 0; i < 12; i++) s += v[i];
    if (s === 0) return 0;
    var t = 0;
    for (i = 0; i < 12; i++) t += Math.abs(v[i] / s - 1 / 12);
    return t / 2;
  }

  /* Coseno entre dos huellas. Solo se llama con huellas válidas. */
  function coseno(a, b) {
    var dot = 0, na = 0, nb = 0;
    for (var i = 0; i < 12; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    if (na === 0 || nb === 0) return null;
    var c = dot / (Math.sqrt(na) * Math.sqrt(nb));
    if (c < 0) c = 0;        // las huellas no tienen negativos; el 0 es suelo
    if (c > 1) c = 1;
    return c;
  }

  /* Extrae la huella de cualquier entrada aceptada:
   *   · array de 12 números (la huella en crudo), o
   *   · objeto análisis con `.huella` (lo normal). */
  function huellaDe(x) {
    if (esHuella(x)) return x;
    if (x && typeof x === "object" && esHuella(x.huella)) return x.huella;
    return null;
  }

  /* BPM aceptando número suelto o { valor }. Devuelve null si no hay. */
  function bpmDe(x) {
    if (typeof x === "number") return (isFinite(x) && x > 0) ? x : null;
    if (x && typeof x === "object") {
      var v = x.valor;
      if (typeof v === "number" && isFinite(v) && v > 0) return v;
    }
    return null;
  }

  /* Similitud de tempo con plegado de octava: 120 y 60 son el mismo tempo
   * a medio tiempo. El detector de BPM declara esa ambigüedad, así que
   * compararlos como «distintos» contradeciría al reloj musical. */
  function valorTempo(b1, b2) {
    if (b1 === null || b2 === null) return null;
    var mejor = Math.abs(b1 - b2);
    var pliegues = [b2 / 2, b2, b2 * 2];
    for (var i = 0; i < pliegues.length; i++) {
      var d = Math.abs(b1 - pliegues[i]);
      if (d < mejor) mejor = d;
    }
    var base = Math.max(b1, b2);
    var v = 1 - (mejor / base);
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  /* Similitud de tonalidad: solo con ambas `estimado` (A6). */
  function valorTonalidad(t1, t2) {
    if (!t1 || !t2 || t1.estado !== "estimado" || t2.estado !== "estimado") {
      return null;
    }
    if (t1.tonica === t2.tonica && t1.modo === t2.modo) return 1;
    if (t1.tonica === t2.tonica) return 0.7;              // misma tónica, modo distinto
    /* Relativa: mayor X ↔ menor (X + 9 semitonos) — comparten las mismas
     * notas escalares, son la pareja clásica. */
    var sostenidos = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#",
                      "Sol", "Sol#", "La", "La#", "Si"];
    var i1 = sostenidos.indexOf(t1.tonica);
    var i2 = sostenidos.indexOf(t2.tonica);
    if (i1 >= 0 && i2 >= 0) {
      var relativa = ((i2 - i1 + 12) % 12) === 9 && t1.modo !== t2.modo;
      var relativaInv = ((i1 - i2 + 12) % 12) === 9 && t1.modo !== t2.modo;
      if (relativa || relativaInv) return 0.6;
    }
    return 0;
  }

  function redondear(x, n) {
    var p = Math.pow(10, n);
    return Math.round(x * p) / p;
  }

  function pct(x) {
    return Math.round(x * 100) + " %";
  }

  /* ---------------- comparar ---------------- */

  /* comparar(a, b, opts) → { estado, puntuacion, confianza, veredicto,
   *                          componentes, faltan, nota }
   *
   * `a` y `b` pueden ser un análisis completo ({ huella, bpm, tonalidad })
   * o una huella suelta de 12 números. */
  function comparar(a, b, opts) {
    var P = mezclar(opts);

    var ha = huellaDe(a);
    var hb = huellaDe(b);
    var ba = bpmDe(a && a.bpm !== undefined ? a.bpm : a);
    var bb = bpmDe(b && b.bpm !== undefined ? b.bpm : b);
    var ta = (a && a.tonalidad) || null;
    var tb = (b && b.tonalidad) || null;

    var comp = { armonica: null, tempo: null, tonalidad: null };
    var faltan = [];

    /* Armónica: hace falta una huella con datos Y con estructura tonal en
     * los dos lados. Una huella plana (ruido, metrónomo) no se compara: su
     * coseno contra cualquier cosa se acerca a 0,9 y diría «parecido» a
     * ruido. El motivo se guarda para la nota. */
    var motivoArmonica = null;
    if (!ha || !hb) {
      motivoArmonica = T("sim.faltaHuella", "falta la huella en uno de los dos temas");
    } else if (norma(ha) === 0 || norma(hb) === 0) {
      /* Huella existente pero vacía: análisis de silencio. No hay vector. */
      motivoArmonica = T("sim.huellaVacia", "huella vacía (silencio)");
    } else if (estructura(ha) < P.UMBRAL_ESTRUCTURA ||
               estructura(hb) < P.UMBRAL_ESTRUCTURA) {
      motivoArmonica = "huella sin estructura tonal (plana: parece ruido " +
                       "o percusión, el coseno no significaría nada)";
    } else {
      comp.armonica = coseno(ha, hb);
      if (comp.armonica === null) motivoArmonica = T("sim.cosenoNo", "coseno no computable");
    }
    if (motivoArmonica) faltan.push("armonica");

    comp.tempo = valorTempo(ba, bb);
    if (comp.tempo === null) faltan.push("tempo");

    comp.tonalidad = valorTonalidad(ta, tb);
    if (comp.tonalidad === null) faltan.push("tonalidad");

    /* Puntuación y confianza sobre los componentes disponibles. */
    var pesos = { armonica: P.PESO_ARMONICA,
                  tempo: P.PESO_TEMPO,
                  tonalidad: P.PESO_TONALIDAD };
    var pesoTotal = pesos.armonica + pesos.tempo + pesos.tonalidad;
    var pesoUsado = 0, suma = 0;
    var usados = [];
    for (var k in pesos) {
      if (comp[k] !== null) {
        pesoUsado += pesos[k];
        suma += pesos[k] * comp[k];
        usados.push(k);
      }
    }

    var puntuacion = pesoUsado > 0 ? suma / pesoUsado : null;
    var confianza = pesoTotal > 0 ? pesoUsado / pesoTotal : 0;

    /* Estado: la armónica es el componente que define la comparación.
     * Sin ella no se juzga, por mucho tempo que haya. */
    var estado;
    if (comp.armonica !== null) {
      estado = "estimado";
    } else if (usados.length > 0) {
      estado = "indeciso";
    } else {
      estado = "sin_datos";
    }

    /* Veredicto: solo con la comparación completa. */
    var veredicto = null;
    if (estado === "estimado" && puntuacion !== null) {
      if (puntuacion >= P.UMBRAL_PARECIDO) veredicto = "parecido";
      else if (puntuacion < P.UMBRAL_DISTINTO) veredicto = "distinto";
      else veredicto = "zona_gris";
    }

    /* Nota: en español, diciendo qué se usó y qué no. */
    var nota;
    if (estado === "estimado") {
      nota = "Comparados " + usados.join(" + ") +
        " (confianza " + pct(confianza) + "). Puntuación " +
        pct(puntuacion) + " → " +
        (veredicto === "parecido" ? "parecido (≥ " + pct(P.UMBRAL_PARECIDO) + ")"
         : veredicto === "distinto" ? "distinto (< " + pct(P.UMBRAL_DISTINTO) + ")"
         : "zona gris: ni ≥ " + pct(P.UMBRAL_PARECIDO) + " ni < " +
           pct(P.UMBRAL_DISTINTO) + ", no se juzga de los dos extremos.");
      if (faltan.length) {
        nota += " Sin comparar: " + faltan.join(", ") + " (sin datos).";
      }
    } else if (estado === "indeciso") {
      nota = T("sim.sinArmonica",
        { m: (motivoArmonica || "falta"),
          p: puntuacion === null ? "no existe"
            : "es solo de " + usados.join(" + ") + " (" + pct(puntuacion) + ")" },
        "Sin huella armónica comparable ({m}): la puntuación {p} y NO se " +
        "emite veredicto con una parte menor del comparador.");
    } else {
      /* sin_datos: la armónica no se pudo computar (su motivo es el real)
       * y tampoco hay tempo ni tonalidad completos. Se dice el motivo de la
       * huella en vez de una fórmula genérica que podría no ser cierta. */
      nota = T("sim.nadaComparar",
        { m: (motivoArmonica || "faltan los datos de ambos temas"),
          f: (faltan.length > 1
              ? "; tampoco hay " + faltan.slice(1).join(" ni ") : "") },
        "Nada que comparar: {m}{f} (¿análisis anterior a A6 o sin " +
        "analizar?).");
    }

    return {
      estado: estado,
      puntuacion: puntuacion === null ? null : redondear(puntuacion, 4),
      confianza: redondear(confianza, 4),
      veredicto: veredicto,
      componentes: {
        armonica: comp.armonica === null ? null : redondear(comp.armonica, 4),
        tempo: comp.tempo === null ? null : redondear(comp.tempo, 4),
        tonalidad: comp.tonalidad === null ? null : redondear(comp.tonalidad, 4)
      },
      faltan: faltan,
      nota: nota,
      metodo: "coseno de huellas + tempo con pliegue de octava + " +
              "tonalidad Krumhansl-Schmuckler (A6), pesos declarados"
    };
  }

  /* ---------------- ordenar ---------------- */

  /* ordenar(referencia, lista, opts) → [{ indice, puntuacion, estado,
   *                                       veredicto, confianza }]
   *
   * De más parecida a menos. Lo que no se pudo puntuar (sin_datos) queda al
   * final sin alterar su orden relativo (estable); nada se muta. */
  function ordenar(ref, lista, opts) {
    if (!lista || typeof lista.length !== "number") return [];
    var filas = [];
    for (var i = 0; i < lista.length; i++) {
      var r = comparar(ref, lista[i], opts);
      filas.push({
        indice: i,
        puntuacion: r.puntuacion,
        estado: r.estado,
        veredicto: r.veredicto,
        confianza: r.confianza
      });
    }
    filas.sort(function (x, y) {
      var px = x.puntuacion, py = y.puntuacion;
      if (px === null && py === null) return x.indice - y.indice;
      if (px === null) return 1;              // sin datos: al final
      if (py === null) return -1;
      if (py !== px) return py - px;          // de mayor a menor
      return x.indice - y.indice;             // empates: orden original
    });
    return filas;
  }

  API.comparar = comparar;
  API.ordenar = ordenar;
  API.coseno = coseno;
  API.PARAMETROS = PARAMETROS;
  API.VERSION = 1;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  } else {
    raiz.MDS = raiz.MDS || {};
    raiz.MDS.motores = raiz.MDS.motores || {};
    raiz.MDS.motores.similitud = API;
  }
})(typeof window !== "undefined" ? window : this, null);
