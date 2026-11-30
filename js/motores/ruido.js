/* =====================================================================
   DSP para el editor multipista: inversión y reducción de ruido.
   ---------------------------------------------------------------------
   Deliberadamente NO usa AudioContext ni nada del navegador: son funciones
   puras sobre Float32Array. Así el mismo código se puede ejecutar en la
   aplicación y en Node, y un WAV de prueba generado con él es exactamente lo
   que oirá quien lo escuche.

   Lo que hace:
     · revertir        — da la vuelta a los muestras de un tramo.
     · perfilDeRuido   — saca el «molde» del ruido de fondo de una selección.
     · reducirRuido    — quita ese ruido del resto de la pista restando el
                         perfil, en el dominio de la frecuencia, que es como lo
                         hace Audacity (ruido no blanco: el zumbido de un
                         amplificador no es igual en todas las frecuencias).

   Es NO DESTRUCTIVO desde el punto de vista del usuario: el audio original se
   guarda aparte y siempre se puede volver a él.
   ===================================================================== */

(function () {
  "use strict";
  var MDS = window.MDS = window.MDS || {};

  /* ---------------------------------------------------------------- */
  /* FFT: Cooley-Tukey en base 2, iterativa, sobre potencias de dos.    */
  /* ---------------------------------------------------------------- */

  var cacheTw = {};

  function twiddles(n) {
    var t = cacheTw[n];
    if (t) return t;
    var re = new Float64Array(n / 2);
    var im = new Float64Array(n / 2);
    for (var i = 0; i < n / 2; i++) {
      var a = -2 * Math.PI * i / n;
      re[i] = Math.cos(a);
      im[i] = Math.sin(a);
    }
    t = cacheTw[n] = { re: re, im: im };
    return t;
  }

  function fft(re, im) {
    var n = re.length, i, j = 0, len, h, paso, idx;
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
      paso = n / len;
      for (i = 0; i < n; i += len) {
        for (j = 0; j < h; j++) {
          idx = j * paso;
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

  function ifft(re, im) {
    var n = re.length;
    for (var i = 0; i < n; i++) { im[i] = -im[i]; }
    fft(re, im);
    for (var j = 0; j < n; j++) { re[j] /= n; im[j] = -im[j] / n; }
  }

  var cacheHann = {};

  function hann(n) {
    var w = cacheHann[n];
    if (w) return w;
    w = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      w[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / (n - 1)));
    }
    cacheHann[n] = w;
    return w;
  }

  /* Mayor potencia de dos ≤ n. */
  function potenciaDeDos(n) {
    var p = 1;
    while (p * 2 <= n) p *= 2;
    return p;
  }

  /* ---------------------------------------------------------------- */
  /* INVERSIÓN                                                        */
  /* ---------------------------------------------------------------- */

  /* revertir(canal) -> Float32Array
   * Da la vuelta a las muestras. Es lo más simple que hay y lo que hace
   * Audacity con «Invertir»: no cambia el tono, solo el orden del tiempo, así
   * que un acorde invertido suena como un acorde al revés y no al revés en
   * las notas. */
  function revertir(canal) {
    var n = canal.length;
    var salida = new Float32Array(n);
    for (var i = 0; i < n; i++) salida[i] = canal[n - 1 - i];
    return salida;
  }

  /* revertirRango(canal, desde, hasta) -> Float32Array
   * Invierte SOLO el tramo [desde, hasta) y devuelve el canal entero. */
  function revertirRango(canal, desde, hasta) {
    var n = canal.length;
    var a = Math.max(0, Math.min(n, Math.floor(desde)));
    var b = Math.max(a, Math.min(n, Math.floor(hasta)));
    var salida = new Float32Array(canal);
    /* El intercambio empieza en `a`, no en cero: empezando en cero se
     * invertía el canal entero en vez del tramo pedido. */
    for (var i = a, j = b - 1; i < j; i++, j--) {
      var t = salida[i]; salida[i] = salida[j]; salida[j] = t;
    }
    return salida;
  }

  /* ---------------------------------------------------------------- */
  /* PERFIL DE RUIDO                                                  */
  /* ---------------------------------------------------------------- */

  /* perfilDeRuido(canal, opciones) -> perfil
   *
   * Escoge un trozo «que solo sea ruido» y saca de él la media de la energía
   * en cada frecuencia. Con eso se sabe cuánto hay de zumbido en cada banda, que
   * es lo que hay que restar luego.
   *
   * opciones:
   *   desde, hasta  dónde está el ruido (en muestras). Si no se dicen, se usa
   *                todo el canal —que casi nunca es lo que se quiere.
   *   fft           tamaño de la ventana (por omisión 2048).
   */
  function perfilDeRuido(canal, opciones) {
    opciones = opciones || {};
    var n = canal.length;
    var WIN = opciones.fft || 2048;
    WIN = Math.max(64, Math.min(WIN, potenciaDeDos(n || WIN)));
    var desde = opciones.desde !== undefined ? Math.max(0, Math.floor(opciones.desde)) : 0;
    var hasta = opciones.hasta !== undefined ? Math.min(n, Math.floor(opciones.hasta)) : n;
    if (hasta - desde < WIN) {
      /* El trozo es más corto que la ventana: se reduce la ventana para que
       * quepa, en vez de devolver un perfil vacío. */
      WIN = potenciaDeDos(Math.max(64, hasta - desde));
    }

    var bins = WIN / 2 + 1;
    var suma = new Float64Array(bins);
    var conteo = new Float64Array(bins);
    var re = new Float64Array(WIN);
    var im = new Float64Array(WIN);
    var w = hann(WIN);
    var salto = Math.max(1, Math.floor((hasta - desde - WIN) / 8) || 1);
    var marcos = 0;

    for (var pos = desde; pos + WIN <= hasta; pos += salto) {
      for (var i = 0; i < WIN; i++) { re[i] = canal[pos + i] * w[i]; im[i] = 0; }
      fft(re, im);
      for (var b = 0; b < bins; b++) {
        var m = Math.sqrt(re[b] * re[b] + im[b] * im[b]) / WIN;
        suma[b] += m;
        conteo[b] += 1;
      }
      marcos++;
    }
    /* Si el trozo daba para un solo marco o ninguno, se hace al menos uno. */
    if (!marcos) {
      var ini = Math.min(desde, Math.max(0, n - WIN));
      for (var j = 0; j < WIN; j++) {
        re[j] = (ini + j < n ? canal[ini + j] : 0) * w[j];
        im[j] = 0;
      }
      fft(re, im);
      for (var b2 = 0; b2 < bins; b2++) {
        suma[b2] = Math.sqrt(re[b2] * re[b2] + im[b2] * im[b2]) / WIN;
        conteo[b2] = 1;
      }
    }

    var perfil = new Float32Array(bins);
    for (var k = 0; k < bins; k++) {
      perfil[k] = conteo[k] ? suma[k] / conteo[k] : 0;
    }
    return {
      magnitud: perfil,
      fft: WIN,
      desde: desde,
      hasta: hasta,
      sampleRate: opciones.sampleRate || 44100
    };
  }

  /* ---------------------------------------------------------------- */
  /* REDUCCIÓN DE RUIDO                                               */
  /* ---------------------------------------------------------------- */

  /* reducirRuido(canal, perfil, opciones) -> Float32Array
   *
   * Se quita el ruido en el dominio de la frecuencia, pero NO restando a pelo.
   * Restar directamente el perfil de la señal da dos problemas: en las bandas
   * donde hay voz y el resultado da negativo (que se oye como corte) y donde
   * hay solo ruido se oye un siseo que canta. En vez de eso se calcula una
   * MÁSCARA: en cada banda, cuánta parte de lo que hay parece ruido, y solo se
   * atenúa esa parte. Donde hay señal de verdad la máscara vale cero y el
   * audio no se toca; donde solo hay ruido vale uno y se baja todo lo pedido.
   *
   *   razon  = perfil / magnitud         (>1 = solo ruido, <1 = con señal)
   *   mascara= (razon − umbral) / (1 − umbral)   acotada a 0..1
   *   ganancia = 10^(−reduccion · mascara / 20)
   *
   * opciones:
   *   reduccion     dB que se bajan las bandas que son solo ruido (6–48).
   *   sensibilidad  0–1. Cuanto más alta, antes se considera que una banda es
   *                 ruido: se quita más, y más riesgo de comerse sonido real.
   *   suavizado     0–1, cuánto se promedian las bandas vecinas al decidir.
   *                 Sin esto aparecen tonos musicales cuasi falsos.
   */
  function reducirRuido(canal, perfil, opciones) {
    opciones = opciones || {};
    if (!perfil || !perfil.magnitud || !perfil.magnitud.length) {
      return new Float32Array(canal);
    }
    var n = canal.length;
    var WIN = perfil.fft;
    var bins = WIN / 2 + 1;
    var sens = opciones.sensibilidad === undefined ? 0.5 : opciones.sensibilidad;
    var suavizado = opciones.suavizado === undefined ? 0.5 : opciones.suavizado;
    var db = opciones.reduccion === undefined ? 18 : opciones.reduccion;

    /* Cuanto más sensible, más bajo el listón para decir «esto es ruido». */
    var umbral = 0.9 - Math.max(0, Math.min(1, sens)) * 0.85;
    var salto = Math.max(1, Math.floor(WIN / 4));   // 75 % de solapamiento
    var w = hann(WIN);
    var re = new Float64Array(WIN);
    var im = new Float64Array(WIN);
    var salida = new Float32Array(n);
    var mascara = new Float64Array(bins);
    var mascaraSuav = new Float64Array(bins);
    var magnitudes = new Float64Array(bins);

    for (var pos = 0; pos < n; pos += salto) {
      var fin = Math.min(n, pos + WIN);
      for (var i = 0; i < WIN; i++) {
        var idx = pos + i;
        re[i] = (idx < fin ? canal[idx] : 0) * w[i];
        im[i] = 0;
      }
      fft(re, im);

      /* 1. Qué parte de cada banda parece ruido. */
      for (var f = 0; f < bins; f++) {
        var mag = Math.sqrt(re[f] * re[f] + im[f] * im[f]);
        magnitudes[f] = mag;
        /* El perfil viene normalizado por WIN; aquí se usa la magnitud cruda. */
        var ruido = perfil.magnitud[f] * WIN;
        var razon = mag > 1e-12 ? ruido / mag : 1;
        var m = (razon - umbral) / (1 - umbral);
        if (m < 0) m = 0;
        if (m > 1) m = 1;
        mascara[f] = m;
      }

      /* 2. Suavizar la máscara entre vecinas. Es lo que evita el «siseo musical»:
       * una banda se atenua por lo que hacen sus vecinas, no por lo que tiene
       * ella sola, y así no aparecen picos aislados que se oyen como notas.
       *
       * Pero se promedia PONDERANDO POR LA ENERGÍA de cada vecina. Promediar a
       * partes iguales hacía que las bandas mudas —que son solo ruido y tienen la
       * máscara a 1— arrastraran hacia arriba a las vecinas con tono, y el tono
       * se bajaba con el ruido: entre 5 y 9 dB se iba la voz sin que se notara.
       * Pesar por la energía hace que una vecina silenciosa no tenga voz en la
       * decisión. */
      var radio = Math.round(1 + suavizado * 6);
      for (var s = 0; s < bins; s++) {
        var suma = 0, pesos = 0;
        for (var d = -radio; d <= radio; d++) {
          var q = s + d;
          if (q < 0 || q >= bins) continue;
          suma += magnitudes[q] * mascara[q];
          pesos += magnitudes[q];
        }
        mascaraSuav[s] = pesos > 1e-12 ? suma / pesos : mascara[s];
      }

      /* 3. Aplicar. */
      for (var f2 = 0; f2 < bins; f2++) {
        var gan = Math.pow(10, (-db * mascaraSuav[f2]) / 20);
        re[f2] *= gan;
        im[f2] *= gan;
        if (f2 > 0 && f2 < bins - 1) {
          re[WIN - f2] *= gan;
          im[WIN - f2] *= gan;
        }
      }

      ifft(re, im);

      /* Mezcla con solapamiento (COLA).
       *
       * Se multiplica por la ventana otra vez —ventana de síntesis— y se divide
       * por 1,5, que es lo que suman las Hann solapadas al 75 %: cuatro marcos
       * en 1,5 no en 4. Sin esa división el audio salía cuatro veces más bajo
       * y, al dividir, el ruido bajaba de paso por la voz: parecía funcionar
       * porque el ruido se oía menos, pero era que se oía TODO menos. */
      for (var q2 = 0; q2 < WIN; q2++) {
        var id2 = pos + q2;
        if (id2 >= n) break;
        salida[id2] += re[q2] * w[q2] / 1.5;
      }
      if (fin >= n) break;
    }
    return salida;
  }

  /* ---------------------------------------------------------------- */
  /* MEDIR: cuanto ruido queda                                        */
  /* ---------------------------------------------------------------- */

  /* relacionSenalRuido(senal, canal, desde, hasta) -> dB
   * Sirve para saber si la herramienta ha servido de algo, sin ears: se mide
   * la energía en el tramo donde solo había ruido, antes y después. */
  function relacionSenalRuido(senal, canal, desde, hasta) {
    function rms(a, x, y) {
      var s = 0, n = 0;
      var i0 = Math.max(0, Math.floor(x));
      var i1 = Math.min(a.length, Math.floor(y));
      for (var i = i0; i < i1; i++) { s += a[i] * a[i]; n++; }
      return n ? Math.sqrt(s / n) : 0;
    }
    var antes = rms(canal, desde, hasta);
    var ahora = rms(senal, desde, hasta);
    if (antes <= 0 || ahora <= 0) return { antes: antes, despues: ahora, dB: null };
    return {
      antes: antes, despues: ahora,
      mejora: antes > ahora ? antes / ahora : 1,
      dB: 20 * Math.log10(antes / ahora)
    };
  }

  /* ---------------------------------------------------------------- */
  /* WAV, para poder exportar lo que se ha procesado                   */
  /* ---------------------------------------------------------------- */

  function aWav(canal, sampleRate) {
    var n = canal.length;
    var bytes = 44 + n * 2;
    var v = new DataView(new ArrayBuffer(bytes));
    var t = function (o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    t(0, 'RIFF'); v.setUint32(4, bytes - 8, true); t(8, 'WAVE'); t(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    t(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) {
      var x = Math.max(-1, Math.min(1, canal[i]));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7FFF, true);
    }
    return v.buffer;
  }

  MDS.dsp = {
    fft: fft,
    ifft: ifft,
    revertir: revertir,
    revertirRango: revertirRango,
    perfilDeRuido: perfilDeRuido,
    reducirRuido: reducirRuido,
    relacionSenalRuido: relacionSenalRuido,
    aWav: aWav
  };
})();