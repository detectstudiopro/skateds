/* MusicDetectStudio — Laboratorio de audio (J11).
 *
 * Motor puro de procesamiento de audio (DSP) para:
 *   · Ecualización paramétrica (picos, shelves, paso alto/bajo)
 *   · Compresión dinámica (threshold, ratio, attack, release, knee, makeup)
 *   · Medición LUFS (integrated, short-term, momentary) según ITU-R BS.1770
 *   · Utilidades de ganancia, normalización, análisis espectral
 *
 * Diseño:
 *   · Funcional/puro: no muta buffers, devuelve nuevos Float32Array
 *   · Sin dependencias de navegador: corre en Node y en app
 *   · Determinista: mismos inputs → mismos outputs
 *   · Sin i18n: motor puro, UI aparte
 *
 *   node herramientas/laboratorio_prueba.js
 */
(function (raiz) {
  "use strict";

  /* ----------------------------------------------------------------
   * Utilidades matemáticas y de audio
   * ---------------------------------------------------------------- */

  function clamp(x, min, max) { return Math.max(min, Math.min(max, x)); }
  function dbToLin(db) { return Math.pow(10, db / 20); }
  function linToDb(lin) { return lin > 0 ? 20 * Math.log10(lin) : -Infinity; }
  function hzToRad(hz, sr) { return 2 * Math.PI * hz / sr; }

  function copiarBuffer(buffer) {
    var out = new Float32Array(buffer.length);
    out.set(buffer);
    return out;
  }

  function mezclarCanales(buffer, sr) {
    if (!buffer || buffer.length === 0) return new Float32Array(0);
    // Si ya es Float32Array (mono), devolverlo
    if (buffer instanceof Float32Array) return buffer;
    // Si es AudioBuffer-like
    if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
    var ch1 = buffer.getChannelData(0);
    var ch2 = buffer.getChannelData(1);
    var len = Math.min(ch1.length, ch2.length);
    var mono = new Float32Array(len);
    for (var i = 0; i < len; i++) mono[i] = (ch1[i] + ch2[i]) * 0.5;
    return mono;
  }

  function rms(buffer) {
    var sum = 0;
    for (var i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
    return Math.sqrt(sum / buffer.length);
  }

  function pico(buffer) {
    var p = 0;
    for (var i = 0; i < buffer.length; i++) {
      var a = Math.abs(buffer[i]);
      if (a > p) p = a;
    }
    return p;
  }

  /* ----------------------------------------------------------------
   * Filtros IIR (biquad) — base para EQ
   * ---------------------------------------------------------------- */

  function biquadCoefs(tipo, freq, q, gainDb, sr) {
    var w0 = hzToRad(freq, sr);
    var cosw = Math.cos(w0);
    var sinw = Math.sin(w0);
    var A = dbToLin(gainDb);
    var alpha = sinw / (2 * q);
    var b0, b1, b2, a0, a1, a2;

    switch (tipo) {
      case "lowpass":
        b0 = (1 - cosw) / 2;
        b1 = 1 - cosw;
        b2 = (1 - cosw) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cosw;
        a2 = 1 - alpha;
        break;
      case "highpass":
        b0 = (1 + cosw) / 2;
        b1 = -(1 + cosw);
        b2 = (1 + cosw) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cosw;
        a2 = 1 - alpha;
        break;
      case "bandpass":
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
        a0 = 1 + alpha;
        a1 = -2 * cosw;
        a2 = 1 - alpha;
        break;
      case "notch":
        b0 = 1;
        b1 = -2 * cosw;
        b2 = 1;
        a0 = 1 + alpha;
        a1 = -2 * cosw;
        a2 = 1 - alpha;
        break;
      case "peak":
        b0 = 1 + alpha * A;
        b1 = -2 * cosw;
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
        a1 = -2 * cosw;
        a2 = 1 - alpha / A;
        break;
      case "lowshelf":
        var twoSqrtA = 2 * Math.sqrt(A);
        b0 = A * ((A + 1) - (A - 1) * cosw + twoSqrtA * alpha);
        b1 = 2 * A * ((A - 1) - (A + 1) * cosw);
        b2 = A * ((A + 1) - (A - 1) * cosw - twoSqrtA * alpha);
        a0 = (A + 1) + (A - 1) * cosw + twoSqrtA * alpha;
        a1 = -2 * ((A - 1) + (A + 1) * cosw);
        a2 = (A + 1) + (A - 1) * cosw - twoSqrtA * alpha;
        break;
      case "highshelf":
        var twoSqrtA2 = 2 * Math.sqrt(A);
        b0 = A * ((A + 1) + (A - 1) * cosw + twoSqrtA2 * alpha);
        b1 = -2 * A * ((A - 1) + (A + 1) * cosw);
        b2 = A * ((A + 1) + (A - 1) * cosw - twoSqrtA2 * alpha);
        a0 = (A + 1) - (A - 1) * cosw + twoSqrtA2 * alpha;
        a1 = 2 * ((A - 1) - (A + 1) * cosw);
        a2 = (A + 1) - (A - 1) * cosw - twoSqrtA2 * alpha;
        break;
      default:
        return null;
    }
    return { b0: b0/a0, b1: b1/a0, b2: b2/a0, a1: a1/a0, a2: a2/a0 };
  }

  function aplicarBiquad(input, coefs) {
    var out = new Float32Array(input.length);
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < input.length; i++) {
      var x0 = input[i];
      var y0 = coefs.b0 * x0 + coefs.b1 * x1 + coefs.b2 * x2
               - coefs.a1 * y1 - coefs.a2 * y2;
      out[i] = y0;
      x2 = x1; x1 = x0;
      y2 = y1; y1 = y0;
    }
    return out;
  }

  /* ----------------------------------------------------------------
   * Ecualizador paramétrico (cadena de biquads)
   * ---------------------------------------------------------------- */

  function ecualizador() {
    var bandas = [];
    var sr = 44100;

    return {
      setSampleRate: function (s) { sr = s; },

      addPeak: function (freq, q, gainDb) {
        var c = biquadCoefs("peak", freq, q, gainDb, sr);
        if (c) bandas.push({ tipo: "peak", coefs: c, freq: freq, q: q, gain: gainDb });
        return this;
      },
      addLowShelf: function (freq, q, gainDb) {
        var c = biquadCoefs("lowshelf", freq, q, gainDb, sr);
        if (c) bandas.push({ tipo: "lowshelf", coefs: c, freq: freq, q: q, gain: gainDb });
        return this;
      },
      addHighShelf: function (freq, q, gainDb) {
        var c = biquadCoefs("highshelf", freq, q, gainDb, sr);
        if (c) bandas.push({ tipo: "highshelf", coefs: c, freq: freq, q: q, gain: gainDb });
        return this;
      },
      addLowPass: function (freq, q) {
        var c = biquadCoefs("lowpass", freq, q, 0, sr);
        if (c) bandas.push({ tipo: "lowpass", coefs: c, freq: freq, q: q });
        return this;
      },
      addHighPass: function (freq, q) {
        var c = biquadCoefs("highpass", freq, q, 0, sr);
        if (c) bandas.push({ tipo: "highpass", coefs: c, freq: freq, q: q });
        return this;
      },
      clear: function () { bandas = []; return this; },

      procesar: function (input) {
        var out = copiarBuffer(input);
        bandas.forEach(function (b) { out = aplicarBiquad(out, b.coefs); });
        return out;
      },

      getBandas: function () { return bandas.map(function (b) { return { tipo: b.tipo, freq: b.freq, q: b.q, gain: b.gain }; }); }
    };
  }

  /* ----------------------------------------------------------------
   * Compresor dinámico
   * ---------------------------------------------------------------- */

  function crearCompresor(opts) {
    opts = opts || {};
    var threshold = dbToLin(opts.thresholdDb || -18);
    var ratio = opts.ratio || 4;
    var attackMs = opts.attackMs || 10;
    var releaseMs = opts.releaseMs || 100;
    var kneeDb = opts.kneeDb || 6;
    var makeupDb = opts.makeupGainDb || 0;
    var sr = opts.sampleRate || 44100;

    var attackCoef = Math.exp(-1 / (attackMs * 0.001 * sr));
    var releaseCoef = Math.exp(-1 / (releaseMs * 0.001 * sr));
    var kneeLin = dbToLin(kneeDb);
    var makeupLin = dbToLin(makeupDb);

    var env = 0;

    function gainComputer(absx) {
      if (absx < threshold) return 1;
      if (kneeDb > 0 && absx < threshold * kneeLin) {
        var xDb = linToDb(absx);
        var threshDb = linToDb(threshold);
        var kneeUpper = threshDb + kneeDb / 2;
        var kneeLower = threshDb - kneeDb / 2;
        if (xDb <= kneeLower) return 1;
        if (xDb >= kneeUpper) return Math.pow(absx / threshold, 1 - 1/ratio);
        var frac = (xDb - linToDb(threshold * kneeLin)) / kneeDb;
        var g = 1 + frac * (1/ratio - 1);
        return Math.pow(absx, g - 1) * Math.pow(threshold, 1 - g);
      }
      return Math.pow(absx / threshold, 1 - 1/ratio);
    }

    return {
      procesar: function (input) {
        var out = new Float32Array(input.length);
        var localEnv = 0;
        for (var i = 0; i < input.length; i++) {
          var x = input[i];
          var absx = Math.abs(x);
          var g = gainComputer(absx);
          // Attack: si g < env (necesitamos más ganancia), attack rápido
          // Release: si g > env (necesitamos menos ganancia), release lento
          if (g < localEnv) {
            localEnv = attackCoef * localEnv + (1 - attackCoef) * g;
          } else {
            localEnv = releaseCoef * localEnv + (1 - releaseCoef) * g;
          }
          out[i] = x * localEnv * makeupLin;
        }
        return out;
      },
      reset: function () { /* stateless per call */ },
      getState: function () { return {}; }
    };
  }

  /* ----------------------------------------------------------------
   * Medición LUFS (ITU-R BS.1770-4 simplificado)
   * ---------------------------------------------------------------- */

  /* Filtros K-weighting: pre-filter high-pass + shelf high */
  function crearFiltrosK(sr) {
    var hp = biquadCoefs("highpass", 38, 0.707, 0, sr);  // 38 Hz, Q=0.707
    var shelf = biquadCoefs("highshelf", 1680, 0.707, 4, sr); // +4dB shelf @ 1.68kHz
    return { hp: hp, shelf: shelf };
  }

  function kWeighting(input, sr) {
    var filtros = crearFiltrosK(sr);
    var tmp = aplicarBiquad(input, filtros.hp);
    return aplicarBiquad(tmp, filtros.shelf);
  }

  function medirLufs(buffer, sr, ventanaMs) {
    var mono = Array.isArray(buffer) ? new Float32Array(buffer) : mezclarCanales(buffer, sr);
    var k = kWeighting(mono, sr);
    var ventana = Math.max(1, Math.floor((ventanaMs || 400) * sr / 1000));
    var hop = Math.max(1, Math.floor(ventana * 0.75)); // 75% overlap

    var valores = [];
    for (var i = 0; i + ventana <= k.length; i += hop) {
      var sum = 0;
      for (var j = 0; j < ventana; j++) sum += k[i + j] * k[i + j];
      var meanSq = sum / ventana;
      if (meanSq > 1e-12) {
        var lufs = -0.691 + 10 * Math.log10(meanSq); // -0.691 dB offset per BS.1770
        valores.push(lufs);
      }
    }
    if (!valores.length) return { momentary: -Infinity, shortTerm: -Infinity, integrated: -Infinity };

    var momentary = valores[valores.length - 1] || -Infinity;

    var stLen = Math.min(3000, valores.length); // 3s short-term aprox
    var stSum = 0;
    for (var i = valores.length - stLen; i < valores.length; i++) stSum += Math.pow(10, valores[i] / 10);
    var shortTerm = stSum > 0 ? 10 * Math.log10(stSum / stLen) : -Infinity;

    var intSum = 0;
    for (var i = 0; i < valores.length; i++) intSum += Math.pow(10, valores[i] / 10);
    var integrated = intSum > 0 ? 10 * Math.log10(intSum / valores.length) : -Infinity;

    return { momentary: momentary, shortTerm: shortTerm, integrated: integrated };
  }

  function medirLufsIntegrado(buffer, sr) {
    return medirLufs(buffer, sr, 400).integrated;
  }

  function normalizarALufs(buffer, sr, targetLufs) {
    var actual = medirLufsIntegrado(buffer, sr);
    if (actual === -Infinity) return copiarBuffer(buffer);
    var gainDb = targetLufs - actual;
    var gain = dbToLin(gainDb);
    var out = copiarBuffer(buffer);
    for (var i = 0; i < out.length; i++) out[i] *= gain;
    return out;
  }

  /* ----------------------------------------------------------------
   * Utilidades varias
   * ---------------------------------------------------------------- */

  function aplicarGanancia(buffer, gainDb) {
    var g = dbToLin(gainDb);
    var out = copiarBuffer(buffer);
    for (var i = 0; i < out.length; i++) out[i] *= g;
    return out;
  }

  function normalizarPico(buffer, targetDb) {
    var p = pico(buffer);
    if (p === 0) return copiarBuffer(buffer);
    var target = dbToLin(targetDb);
    return aplicarGanancia(buffer, linToDb(target / p));
  }

  function analisisEspectral(buffer, sr, bandas) {
    var mono = Array.isArray(buffer) ? new Float32Array(buffer) : mezclarCanales(buffer, sr);
    var N = mono.length;
    var out = new Float32Array(bandas || 128);
    // DFT simple para bandas logarítmicas (aprox)
    var minHz = 20, maxHz = sr / 2;
    for (var b = 0; b < out.length; b++) {
      var f = minHz * Math.pow(maxHz / minHz, b / out.length);
      var k = Math.round(f * N / sr);
      if (k >= N) k = N - 1;
      out[b] = Math.abs(mono[k]); // muy aproximado, solo para visualización
    }
    return out;
  }

  /* ----------------------------------------------------------------
   * API pública
   * ---------------------------------------------------------------- */

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.laboratorio = {
    ecualizador: ecualizador,
    crearCompresor: crearCompresor,
    medirLufs: medirLufs,
    medirLufsIntegrado: medirLufsIntegrado,
    normalizarALufs: normalizarALufs,
    aplicarGanancia: aplicarGanancia,
    normalizarPico: normalizarPico,
    analisisEspectral: analisisEspectral,
    copiarBuffer: copiarBuffer,
    mezclarCanales: mezclarCanales,
    rms: rms,
    pico: pico,
    linToDb: linToDb,
    dbToLin: dbToLin,
    biquadCoefs: biquadCoefs,
    aplicarBiquad: aplicarBiquad
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.laboratorio;
  }
})(typeof window !== "undefined" ? window : this);