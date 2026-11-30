/* ---------- Time-stretch con conservación del tono ----------
 *
 * Granular synthesis por solape-suma (Overlap-Add, OLA) con ventana Hann.
 * Cambia la duración del audio sin cambiar su tono. La calidad es buena para
 * factores entre ~0,5 y ~2,0; fuera de ese rango aparecen artefactos
 * (granularidad audible), como en cualquier implementación granular sin
 * phase vocoder.
 *
 * No usa dependencias ni instalaciones: solo Web Audio API estándar.
 *
 * Uso:
 *   var buf2 = MDS.timeStretch.estirar(audioCtx, buf, ratio);
 *   // ratio = duración_salida / duración_entrada (ej. 1,5 = 50% más largo)
 *
 * Devuelve un AudioBuffer nuevo (el original no se toca). */
(function () {
  "use strict";

  function estirar(audioCtx, inputBuffer, ratio) {
    if (!audioCtx) throw new Error(T("ts.sinCtx", "falta AudioContext"));
    if (!inputBuffer || !inputBuffer.length || !inputBuffer.sampleRate) {
      throw new Error(T("ts.buffer", "buffer de audio inválido"));
    }
    ratio = Number(ratio);
    if (!isFinite(ratio) || ratio <= 0) throw new Error(T("ts.ratio", "ratio inválido"));

    var sr = inputBuffer.sampleRate;
    var channels = inputBuffer.numberOfChannels;
    var inLen = inputBuffer.length;

    // Sin cambio real: devolver copia para no mutar el original.
    if (Math.abs(ratio - 1) < 1e-6) {
      var copia = audioCtx.createBuffer(channels, inLen, sr);
      for (var ch = 0; ch < channels; ch++) {
        copia.getChannelData(ch).set(inputBuffer.getChannelData(ch));
      }
      return copia;
    }

    var outLen = Math.max(1, Math.round(inLen * ratio));

    // Tamaño de grano: mayor = mejor tono, peor transitorios. 2048 a 44,1 kHz
    // son ~46 ms, buen compromiso. Para audio muy corto se reduce.
    var grainSize = Math.min(2048, inLen);
    if (grainSize < 64) grainSize = inLen; // audio mínimo: sin granos, copia
    if (grainSize < 4) {
      var c = audioCtx.createBuffer(channels, outLen, sr);
      return c;
    }

    var hopIn = Math.max(1, Math.floor(grainSize / 4));   // solape 75 %
    var hopOut = Math.max(1, Math.round(hopIn * ratio));

    // Ventana Hann.
    var win = new Float32Array(grainSize);
    for (var i = 0; i < grainSize; i++) {
      win[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / (grainSize - 1)));
    }

    var inData = [];
    for (var ch = 0; ch < channels; ch++) inData.push(inputBuffer.getChannelData(ch));

    var out = [];
    var norm = [];
    for (var ch = 0; ch < channels; ch++) {
      out.push(new Float32Array(outLen));
      norm.push(new Float32Array(outLen));
    }

    var posIn = 0;
    var posOut = 0;
    var guardia = 0;
    var maxGranos = Math.ceil(outLen / hopOut) + 4;
    while (posOut + grainSize <= outLen && posIn + grainSize <= inLen && guardia < maxGranos) {
      guardia++;
      for (var ch = 0; ch < channels; ch++) {
        var o = out[ch], nrm = norm[ch], d = inData[ch];
        for (var i = 0; i < grainSize; i++) {
          var inIdx = posIn + i;
          if (inIdx < inLen) {
            var w = win[i];
            o[posOut + i] += d[inIdx] * w;
            nrm[posOut + i] += w;
          }
        }
      }
      posIn += hopIn;
      posOut += hopOut;
    }

    // Último grano parcial para cubrir el final de la salida.
    if (posOut < outLen && posIn < inLen) {
      var restante = outLen - posOut;
      if (restante > 0 && restante <= grainSize) {
        for (var ch = 0; ch < channels; ch++) {
          var o = out[ch], nrm = norm[ch], d = inData[ch];
          for (var i = 0; i < restante; i++) {
            var inIdx = posIn + i;
            if (inIdx < inLen && (posIn + i) < inLen) {
              var w = win[i];
              o[posOut + i] += d[inIdx] * w;
              nrm[posOut + i] += w;
            }
          }
        }
      }
    }

    // Normalización por la suma de ventanas (evita modulación de amplitud).
    for (var ch = 0; ch < channels; ch++) {
      var o = out[ch], nrm = norm[ch];
      for (var i = 0; i < outLen; i++) {
        if (nrm[i] > 1e-9) o[i] /= nrm[i];
        // Sanidad: evitar NaN/Infinity.
        if (!isFinite(o[i])) o[i] = 0;
      }
    }

    var outBuf = audioCtx.createBuffer(channels, outLen, sr);
    for (var ch = 0; ch < channels; ch++) {
      outBuf.getChannelData(ch).set(out[ch]);
    }
    return outBuf;
  }

  window.MDS = window.MDS || {};
  window.MDS.timeStretch = { estirar: estirar };
})();
