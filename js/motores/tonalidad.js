/* MusicDetectStudio — Tonalidad y armonía (A6).
 *
 * Módulo puro: FFT propia, perfiles de Krumhansl-Schmuckler y plantillas de
 * tríada. Sin DOM, sin Web Audio, sin i18n: se carga en la app Y se mide
 * desde Node con la misma función, que es la razón de que esté aquí y no
 * dentro de analisis.js.
 *
 * ----------------------------------------------------------------------------
 * POR QUÉ EXISTE Y QUÉ DECLARACIÓN ARREGLA
 * ----------------------------------------------------------------------------
 * `analizarPCM` llevaba desde el principio devolviendo:
 *
 *   tonalidad: { estado: "pendiente",
 *                nota: "Requiere análisis espectral armónico…" }
 *
 * La promesa —«NO se inventa»— se cumplía… dejando el campo sin resolver
 * para siempre. Era honesto, pero eterno: la declaración se cumplía contando
 * tests, no respondiendo. Este módulo lo resuelve con lo mínimo que se puede
 * resolver sin mentir:
 *
 *   1. CROMAGRAMA. FFT radix-2 con ventana Hann de 4096 muestras. Si el
 *      sample rate pasa de 24 kHz se decima ×2 (promediando pares, filtro de
 *      caja barato y suficiente aquí) para trabajar a ≤24 kHz. Los marcos son
 *      uniformes y acotados: ≤900 en toda la pista, con hop mínimo de 2048
 *      (50 % de solape). Cada marco se pliega en las 12 clases de tono
 *      REPARTIENDO la magnitud entre los dos semitonos vecinos según la
 *      fracción del MIDI continuo: así un Do a 261,63 Hz no se cae a un lado
 *      o otro de la frontera por redondeo tonto.
 *
 *   2. TONALIDAD. Correlación de Pearson del cromagrama medio contra los 24
 *      perfiles de Krumhansl-Schmuckler (12 tónicas × mayor/menor). Para
 *      decir «estimado» hacen falta TRES cosas a la vez: confianza ≥ umbral,
 *      margen sobre el segundo candidato ≥ umbral, y ≥3 clases de tono con
 *      energía (una tríada como mínimo). Si no: «indeciso» con candidatos y
 *      tónica = null. Un puente de clics, un tono aislado o ruido no nombran
 *      tonalidad: eso es lo que separa estimar de inventar.
 *
 *   3. ARMONÍA. 24 plantillas de tríada (mayor/menor sobre las 12 ténicas,
 *      vector unitario), similitud de coseno por marco ≥0,75, agrupadas en
 *      segmentos consecutivos de ≥0,3 s. Lo que no llega al umbral no se
 *      rotula; los huecos de silencio cortan segmentos.
 *
 * ----------------------------------------------------------------------------
 * LO QUE ESTE MÓDULO NO HACE
 * ----------------------------------------------------------------------------
 *   · No sigue modulaciones dentro de la pista: da UNA tonalidad global
 *     (los cambios de tono son punto aparte, no declarado todavía).
 *   · Solo tríadas: sin séptimas ni extensiones. Una T7 se rotula por su
 *     tríada, y si ni siquiera eso cuadra, no se rotula.
 *   · No afina microtonalmente ni detecta afinaciones desviadas.
 *   · Tampoco nombra tónica con menos de tres clases de tono, por mucha
 *     confianza que dé la correlación: con una nota no hay tonalidad.
 *
 * Uso en la app:
 *   var r = MDS.motores.tonalidad.analizar(datos, sr);
 *   → { tonalidad, armonia, huella }
 *
 * Uso en las pruebas:
 *   var t = require("./js/motores/tonalidad.js").analizar(datos, sr);
 */
(function (raiz, fabrica) {
  "use strict";

  var API = {};

  /* ---------------- Parámetros ----------------
   * Cada número está justificado en su comentario de arriba; se pueden
   * sobreescribir por opts en cualquier llamada. */
  var PARAMETROS = {
    VENTANA: 4096,          // muestras por marco de FFT (potencia de 2)
    HOP_MIN: 2048,          // 50 % de solape como mínimo
    MAX_MARCOS: 900,        // tope de marcos en toda la pista
    DECIMAR_DESDE: 24000,   // por encima de esto se decima ×2
    FMIN: 55,               // Hz: por debajo (A1) no hay contenido tonal útil
    FMAX: 2100,             // Hz: por encima (C7) solo armonicos que confunden
    UMBRAL_SILENCIO: 0.01,  // marco con <1 % de la energía máxima = silencio
    UMBRAL_CONFIANZA: 0.65, // Pearson mínimo para atreverse a nombrar
    UMBRAL_MARGEN: 0.02,    // ventaja mínima sobre el segundo candidato
    MIN_CLASES: 3,          // clases de tono para nombrar (una tríada)
    UMBRAL_CLASE: 0.15,     // clase «con energía»: ≥15 % del máximo
    UMBRAL_ACORDE: 0.75,    // coseno mínimo contra la tríada
    DUR_MIN_ACORDE: 0.3,    // segundos: segmentos más cortos no se rotulan
    DUR_MIN_TONALIDAD: 1.0  // s: nombrar tonalidad con menos es adivinar
  };

  /* Nombres en español. Para las claves «planas» se usa la notación
   * habitual (Sib, no La#): el motor no juega a armonía de contexto, usa
   * una convención fija y la documenta. */
  var SOSTENIDOS = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#",
                    "Sol", "Sol#", "La", "La#", "Si"];
  var BEMOLES = ["Do", "Reb", "Re", "Mib", "Mi", "Fa", "Solb",
                 "Sol", "Lab", "La", "Sib", "Si"];
  /* Claves planas habituales: Db/Eb/Ab/Bb en mayor; Eb/Bb en menor (C#m y
   * F#m son mucho más corrientes que Dbm y Gbm). */
  var BEMOL_MAYOR = { 1: 1, 3: 1, 8: 1, 10: 1 };
  var BEMOL_MENOR = { 3: 1, 10: 1 };

  /* Perfiles Krumhansl-Schmuckler (1990), en orden semitonal desde la
   * tónica. Son LA referencia clásica de reconocimiento de tonalidad. */
  var PERFIL_MAYOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09,
                      2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  var PERFIL_MENOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53,
                      2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

  var METODO_TONALIDAD =
    "perfiles de Krumhansl-Schmuckler (Pearson sobre cromagrama FFT)";
  var METODO_ARMONIA =
    "24 plantillas de tríada (coseno sobre cromagrama FFT)";

  /* ---------------- Utilidades ---------------- */

  function ceros12() {
    var v = [];
    for (var i = 0; i < 12; i++) v.push(0);
    return v;
  }

  function redondear(x, dec) {
    var p = Math.pow(10, dec === undefined ? 3 : dec);
    return Math.round(x * p) / p;
  }

  function suma(v) {
    var s = 0;
    for (var i = 0; i < v.length; i++) s += v[i];
    return s;
  }

  function maximo(v) {
    var m = -Infinity;
    for (var i = 0; i < v.length; i++) if (v[i] > m) m = v[i];
    return m;
  }

  /* Solo se sobreescriben claves que existen en PARAMETROS y con número
   * válido: opts ajenas (duracion, canales…) no tocan los umbrales. */
  function mezclar(opts) {
    var p = {};
    for (var k in PARAMETROS) {
      if (Object.prototype.hasOwnProperty.call(PARAMETROS, k)) {
        p[k] = PARAMETROS[k];
      }
    }
    if (opts) {
      for (var j in p) {
        if (Object.prototype.hasOwnProperty.call(opts, j) &&
            typeof opts[j] === "number" && isFinite(opts[j])) {
          p[j] = opts[j];
        }
      }
    }
    return p;
  }

  function nombreNota(pc, modo) {
    var bien = (modo === "mayor") ? BEMOL_MAYOR[pc] : BEMOL_MENOR[pc];
    return bien ? BEMOLES[pc] : SOSTENIDOS[pc];
  }

  /* Correlación de Pearson entre dos vectores de 12. Si alguno no varía
   * (chroma plano, perfil constante) no hay correlación que dar: 0. */
  function pearson(a, b) {
    var n = a.length;
    if (!n) return 0;
    var ma = 0, mb = 0, i;
    for (i = 0; i < n; i++) ma += a[i];
    ma /= n;
    for (i = 0; i < n; i++) mb += b[i];
    mb /= n;
    var num = 0, da = 0, db = 0;
    for (i = 0; i < n; i++) {
      var xa = a[i] - ma, xb = b[i] - mb;
      num += xa * xb;
      da += xa * xa;
      db += xb * xb;
    }
    if (da <= 0 || db <= 0) return 0;
    return num / Math.sqrt(da * db);
  }

  /* Perfil rotado para que la tónica caiga en el índice 0 del perfil y
   * compare codo con codo con el cromagrama (índice = clase de tono). */
  function rotar(perfil, tonica) {
    var out = [];
    for (var i = 0; i < 12; i++) out.push(perfil[(i - tonica + 12) % 12]);
    return out;
  }

  /* ---------------- FFT radix-2 ---------------- */

  var twiddleCache = {};

  function twiddles(n) {
    var t = twiddleCache[n];
    if (t) return t;
    var m = n >> 1;
    t = { re: new Float64Array(m), im: new Float64Array(m) };
    for (var i = 0; i < m; i++) {
      var a = -2 * Math.PI * i / n;
      t.re[i] = Math.cos(a);
      t.im[i] = Math.sin(a);
    }
    twiddleCache[n] = t;
    return t;
  }

  /* In-place, iterativa, bit-reversal + mariposas. `re`/`im` deben medir
   * potencia de 2. Precalcula los twiddles por tamaño: con ≤900 marcos del
   * mismo tamaño, se calculan una vez. */
  function fft(re, im) {
    var n = re.length;
    var i, j = 0, len, h;
    for (i = 1; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    var tw = twiddles(n);
    for (len = 2; len <= n; len <<= 1) {
      h = len >> 1;
      var paso = n / len;
      for (i = 0; i < n; i += len) {
        for (j = 0; j < h; j++) {
          var idx = j * paso;
          var wr = tw.re[idx], wi = tw.im[idx];
          var a = i + j, b = a + h;
          var xr = re[b] * wr - im[b] * wi;
          var xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }

  var hannCache = {};

  function hann(n) {
    var w = hannCache[n];
    if (w) return w;
    w = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1));
    }
    hannCache[n] = w;
    return w;
  }

  /* Plegado espectral: de las magnitudes de la FFT a las 12 clases de tono.
   * La magnitud de cada bin se reparte entre los dos semitonos vecinos del
   * MIDI continuo, con lo que la frontera entre notas deja de ser un muro. */
  function cromaFrame(re, im, fs, P, out) {
    var n = re.length;
    var binHz = fs / n;
    var fmax = Math.min(P.FMAX, fs / 2);
    for (var k = 1; k <= n >> 1; k++) {
      var f = k * binHz;
      if (f < P.FMIN || f > fmax) continue;
      var mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      if (!(mag > 0)) continue;
      var midi = 69 + 12 * Math.log2(f / 440);
      var p0 = Math.floor(midi);
      var frac = midi - p0;
      out[((p0 % 12) + 12) % 12] += mag * (1 - frac);
      out[(((p0 + 1) % 12) + 12) % 12] += mag * frac;
    }
  }

  /* ---------------- Cromagrama ---------------- */

  function decimar(x) {
    var n = x.length >> 1;
    var y = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      var a = x[2 * i], b = x[2 * i + 1];
      if (!isFinite(a)) a = 0;
      if (!isFinite(b)) b = 0;
      y[i] = (a + b) / 2;
    }
    return y;
  }

  function cromaVacio() {
    return {
      media: ceros12(),
      marcos: [],
      con_datos: false,
      duracion: 0,
      n_marcos: 0,
      hop_s: 0,
      fps: 0,
      marco_s: 0
    };
  }

  /* cromatico(datos, sr, opts) → { media, marcos, con_datos, … }
   *
   * `media` es el cromagrama medio de los marcos con energía (suma 1) y la
   * base de la detección de tonalidad. `marcos` conserva TODOS los marcos
   * (con `silencio` cuando aplique) porque la armonía necesita ver los
   * huecos: taparlos inventaría acordes sobre silencio.
   *
   * No muta `datos` jamás: la decimación y los marcos son copias. */
  function cromatico(datos, sr, opts) {
    var P = mezclar(opts);
    if (!datos || !datos.length || !(sr > 0)) return cromaVacio();

    var x = datos, fs = sr;
    if (sr > P.DECIMAR_DESDE && datos.length > 1) {
      x = decimar(datos);
      fs = sr / 2;
    }
    var len = x.length;
    var WIN = P.VENTANA;
    var hop, nFrames;
    if (len <= WIN) {
      nFrames = 1;
      hop = 0;
    } else {
      hop = Math.max(P.HOP_MIN,
                     Math.ceil((len - WIN) / (P.MAX_MARCOS - 1)));
      nFrames = Math.floor((len - WIN) / hop) + 1;
    }

    var re = new Float64Array(WIN);
    var im = new Float64Array(WIN);
    var w = hann(WIN);
    var marcos = [];
    var f, i;

    for (f = 0; f < nFrames; f++) {
      var pos = f * hop;
      for (i = 0; i < WIN; i++) {
        var s = (pos + i < len) ? x[pos + i] : 0;
        if (!isFinite(s)) s = 0;
        re[i] = s * w[i];
        im[i] = 0;
      }
      fft(re, im);
      var c = ceros12();
      cromaFrame(re, im, fs, P, c);
      marcos.push({
        t: pos / fs,
        c: c,
        e: suma(c),
        silencio: false
      });
    }

    /* Silencio relativo al marco más ruidoso: un fundido a negro de verdad
     * (todos los marcos iguales de bajitos) no se come la señal por
     * casualidad porque el umbral es relativo a su propio máximo. */
    var eMax = 0;
    for (f = 0; f < marcos.length; f++) {
      if (marcos[f].e > eMax) eMax = marcos[f].e;
    }
    var umbral = eMax * P.UMBRAL_SILENCIO;
    var media = ceros12();
    var nDatos = 0;
    for (f = 0; f < marcos.length; f++) {
      var m = marcos[f];
      m.silencio = !(m.e > 0) || m.e < umbral;
      if (m.silencio) continue;
      nDatos++;
      for (i = 0; i < 12; i++) media[i] += m.c[i];
    }
    if (!nDatos || suma(media) <= 0) {
      return {
        media: ceros12(),
        marcos: marcos,
        con_datos: false,
        duracion: len / fs,
        n_marcos: marcos.length,
        hop_s: hop / fs,
        fps: hop > 0 ? fs / hop : 0,
        marco_s: WIN / fs
      };
    }
    var s = suma(media);
    for (i = 0; i < 12; i++) media[i] /= s;

    return {
      media: media,
      marcos: marcos,
      con_datos: true,
      duracion: len / fs,
      n_marcos: marcos.length,
      hop_s: hop / fs,
      fps: hop > 0 ? fs / hop : 0,
      marco_s: WIN / fs
    };
  }

  /* ---------------- Tonalidad ---------------- */

  /* detectarTonos(crom, opts) — `crom` es la salida de cromatico() o,
   * para probarlo a mano, un array de 12 (media cruda). */
  function detectarTonos(crom, opts) {
    var P = mezclar(opts);
    var media, conDatos, i;
    if (Object.prototype.toString.call(crom) === "[object Array]") {
      media = crom.slice(0, 12);
      while (media.length < 12) media.push(0);
      conDatos = suma(media) > 0;
    } else {
      media = (crom && crom.media) ? crom.media.slice(0, 12) : ceros12();
      while (media.length < 12) media.push(0);
      conDatos = !!(crom && crom.con_datos);
    }

    function base(estado, nota, extra) {
      var out = {
        estado: estado,
        tonica: null,
        modo: null,
        confianza: 0,
        candidatos: [],
        clases_activas: 0,
        nota: nota,
        metodo: METODO_TONALIDAD
      };
      if (extra) {
        for (var k in extra) {
          if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k];
        }
      }
      return out;
    }

    if (!conDatos) {
      return base("sin_datos",
                  "Sin datos: silencio o audio demasiado corto.");
    }

    /* Menos de DUR_MIN_TONALIDAD segundos no es una tonalidad: es un
     * fragmento. Un golpe de acorde de 0,1 s se descompone en un marco con
     * transitorio y la correlación dispara cualquier cosa. Se declara
     * indeciso (con candidatos, por si acaso aportan) y NO se afirma. */
    var dur = (crom && typeof crom.duracion === "number") ? crom.duracion : 0;
    if (dur > 0 && dur < P.DUR_MIN_TONALIDAD) {
      var topCorto = [];
      var tot0 = suma(media);
      if (tot0 > 0) {
        var n0 = [];
        for (i = 0; i < 12; i++) n0.push(media[i] / tot0);
        var c0 = [];
        for (var t0 = 0; t0 < 12; t0++) {
          c0.push({ pc: t0, modo: "mayor",
                    r: pearson(n0, rotar(PERFIL_MAYOR, t0)) });
          c0.push({ pc: t0, modo: "menor",
                    r: pearson(n0, rotar(PERFIL_MENOR, t0)) });
        }
        c0.sort(function (a, b) { return b.r - a.r; });
        for (i = 0; i < 3 && i < c0.length; i++) {
          topCorto.push({
            tonica: nombreNota(c0[i].pc, c0[i].modo),
            modo: c0[i].modo,
            puntuacion: redondear(Math.max(0, c0[i].r), 3)
          });
        }
      }
      return base("indeciso",
        T("ton.pocoAudio", { d: redondear(dur, 3), m: P.DUR_MIN_TONALIDAD },
          "Solo {d} s de audio: con menos de {m} s no se nombra tonalidad " +
          "(es un fragmento, no una pieza)."),
        { candidatos: topCorto, confianza: 0 });
    }

    var total = suma(media);
    if (!(total > 0)) {
      return base("sin_datos",
                  "Sin datos: silencio o audio demasiado corto.");
    }
    var norm = [];
    for (i = 0; i < 12; i++) norm.push(media[i] / total);

    /* Clases de tono con energía: sin tres como mínimo no hay tonalidad
     * que nombrar (una tríada entera). */
    var cMax = maximo(norm);
    var clases = 0;
    for (i = 0; i < 12; i++) {
      if (norm[i] >= cMax * P.UMBRAL_CLASE) clases++;
    }

    /* Las 24 correlaciones, ordenadas de mayor a menor. El orden de
     * inserción (mayores primero, luego menores; tónica creciente) deja
     * los empates deterministas entre motores. */
    var cands = [];
    for (var t = 0; t < 12; t++) {
      cands.push({
        pc: t, modo: "mayor",
        r: pearson(norm, rotar(PERFIL_MAYOR, t))
      });
      cands.push({
        pc: t, modo: "menor",
        r: pearson(norm, rotar(PERFIL_MENOR, t))
      });
    }
    cands.sort(function (a, b) { return b.r - a.r; });

    var top3 = [];
    for (i = 0; i < 3 && i < cands.length; i++) {
      top3.push({
        tonica: nombreNota(cands[i].pc, cands[i].modo),
        modo: cands[i].modo,
        puntuacion: redondear(Math.max(0, cands[i].r), 3)
      });
    }

    var r1 = cands[0].r;
    var margen = r1 - cands[1].r;
    var conf = Math.max(0, Math.min(1, r1));

    if (clases < P.MIN_CLASES) {
      return base("indeciso",
        T("ton.pocasClases", { n: clases, m: P.MIN_CLASES },
          "Solo {n} clase(s) de tono con energía: no hay tonalidad que " +
          "nombrar (mínimo {m})."),
        { candidatos: top3, clases_activas: clases,
          confianza: redondear(conf, 3) });
    }
    if (conf < P.UMBRAL_CONFIANZA || margen < P.UMBRAL_MARGEN) {
      var mot = conf < P.UMBRAL_CONFIANZA
        ? T("ton.confianza", { c: Math.round(conf * 100),
                               u: Math.round(P.UMBRAL_CONFIANZA * 100) },
            "confianza {c} % < umbral {u} %")
        : T("ton.margen", { m: redondear(margen, 3), u: P.UMBRAL_MARGEN },
            "margen {m} sobre el segundo < umbral {u}");
      return base("indeciso",
        T("ton.probable", { t: top3[0].tonica, m: top3[0].modo,
                            p: Math.round(top3[0].puntuacion * 100), r: mot },
          "Lo más probable: {t} {m} ({p} %), pero {r}: no se afirma."),
        { candidatos: top3, clases_activas: clases,
          confianza: redondear(conf, 3) });
    }

    return {
      estado: "estimado",
      tonica: nombreNota(cands[0].pc, cands[0].modo),
      modo: cands[0].modo,
      confianza: redondear(conf, 3),
      candidatos: top3,
      clases_activas: clases,
      nota: nombreNota(cands[0].pc, cands[0].modo) + " " + cands[0].modo +
            " (confianza " + Math.round(conf * 100) + " %)",
      metodo: METODO_TONALIDAD
    };
  }

  /* ---------------- Armonía ---------------- */

  var PLANTILLAS = (function () {
    var lista = [];
    var tipos = ["mayor", "menor"];
    for (var tp = 0; tp < 2; tp++) {
      for (var pc = 0; pc < 12; pc++) {
        var tercera = (tp === 0) ? 4 : 3;
        lista.push({
          pc: pc,
          tipo: tipos[tp],
          pcs: [pc, (pc + tercera) % 12, (pc + 7) % 12]
        });
      }
    }
    return lista;
  })();

  function norma(v) {
    var s = 0;
    for (var i = 0; i < v.length; i++) s += v[i] * v[i];
    return Math.sqrt(s);
  }

  /* Mejor tríada para un marco: coseno contra las 24 plantillas unitarias.
   * Devuelve null si ninguna supera el umbral — ahí NO hay acorde. */
  function mejorTriada(c, P) {
    var n = norma(c);
    if (!(n > 0)) return null;
    var mejor = null;
    for (var i = 0; i < PLANTILLAS.length; i++) {
      var pl = PLANTILLAS[i];
      var dot = (c[pl.pcs[0]] + c[pl.pcs[1]] + c[pl.pcs[2]]) /
                Math.sqrt(3);
      var cos = dot / n;
      if (!mejor || cos > mejor.cos) {
        mejor = { pc: pl.pc, tipo: pl.tipo, cos: cos };
      }
    }
    if (mejor.cos >= P.UMBRAL_ACORDE) return mejor;
    return null;
  }

  /* detectarArmonia(crom, opts) — la salida de cromatico(); `opts.duracion`
   * (si viene) acorta el último segmento al fin de la pista. */
  function detectarArmonia(crom, opts) {
    var P = mezclar(opts);
    var marcos = (crom && crom.marcos) || [];
    var dur = (opts && typeof opts.duracion === "number" &&
               opts.duracion > 0) ? opts.duracion : null;

    function base(estado, nota, acordes, cobertura) {
      return {
        estado: estado,
        acordes: acordes || [],
        cobertura: cobertura,
        nota: nota,
        metodo: METODO_ARMONIA
      };
    }

    if (!crom || !crom.con_datos || !marcos.length) {
      return base("sin_datos",
                  "Sin datos: silencio o audio demasiado corto.", [], 0);
    }

    var marcoS = crom.marco_s || 0;
    var nDatos = 0, nAcorde = 0;
    var segs = [], actual = null;
    var f, i;

    for (f = 0; f < marcos.length; f++) {
      var m = marcos[f];
      if (m.silencio) { actual = null; continue; }
      nDatos++;
      var me = mejorTriada(m.c, P);
      var fin = m.t + marcoS;
      if (me) {
        nAcorde++;
        if (actual && actual.pc === me.pc && actual.tipo === me.tipo) {
          actual.fin = fin;
          actual.s += me.cos;
          actual.n++;
        } else {
          actual = { pc: me.pc, tipo: me.tipo, inicio: m.t, fin: fin,
                     s: me.cos, n: 1 };
          segs.push(actual);
        }
      } else {
        actual = null;   // un marco sin acorde corta el segmento
      }
    }

    var cobertura = nDatos ? nAcorde / nDatos : 0;
    var pct = Math.round(cobertura * 100);

    var acordes = [];
    for (i = 0; i < segs.length; i++) {
      var sg = segs[i];
      var ini = sg.inicio;
      var fin2 = sg.fin;
      if (dur !== null) {
        if (ini > dur) continue;
        fin2 = Math.min(fin2, dur);
      }
      if (fin2 - ini < P.DUR_MIN_ACORDE - 1e-9) continue;
      var nom = nombreNota(sg.pc, sg.tipo);
      acordes.push({
        inicio: redondear(ini, 3),
        fin: redondear(fin2, 3),
        pc: sg.pc,
        raiz: nom,
        tipo: sg.tipo,
        nombre: nom + " " + sg.tipo,
        confianza: redondear(sg.s / sg.n, 3)
      });
    }

    if (acordes.length) {
      return base("estimado",
                  acordes.length + " acorde" +
                  (acordes.length === 1 ? "" : "s") +
                  " (cobertura " + pct + " %)", acordes, redondear(cobertura, 3));
    }
    if (!nAcorde) {
      return base("indeciso",
                  "Sin acordes claros (cobertura " + pct +
                  " %): ninguna tríada supera el umbral.", [], 0);
    }
    return base("indeciso",
                T("ton.sinAcordes", { m: P.DUR_MIN_ACORDE, p: pct },
                  "Solo fragmentos por debajo de {m} s (cobertura {p} %): " +
                  "no se rotulan."), [], 0);
  }

  /* ---------------- API ---------------- */

  /* analizar(datos, sr, opts) → { tonalidad, armonia, huella }
   *
   * `huella` es el cromagrama medio (12 números, suma 1) redondeado: es lo
   * que permite comparar dos temas por similitud armónica sin repetir la
   * FFT (punto J3) y viaja ya en el análisis. */
  API.analizar = function (datos, sr, opts) {
    var crom = cromatico(datos, sr, opts);
    var huella = [];
    for (var i = 0; i < 12; i++) {
      huella.push(redondear(crom.con_datos ? crom.media[i] : 0, 4));
    }
    return {
      tonalidad: detectarTonos(crom, opts),
      armonia: detectarArmonia(crom, opts),
      huella: huella
    };
  };

  API.cromatico = cromatico;
  API.detectarTonos = detectarTonos;
  API.detectarArmonia = detectarArmonia;
  API.PARAMETROS = PARAMETROS;
  API.NOTAS = SOSTENIDOS.slice(0);
  API.VERSION = 1;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  } else {
    raiz.MDS = raiz.MDS || {};
    raiz.MDS.motores = raiz.MDS.motores || {};
    raiz.MDS.motores.tonalidad = API;
  }
})(typeof window !== "undefined" ? window : this, null);
