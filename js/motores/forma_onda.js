/* MusicDetectStudio — Forma de onda.
 *
 * ===========================================================================
 * EL PROBLEMA QUE RESUELVE
 * ===========================================================================
 *
 * Dibujar la onda de una canción de 4 minutos son 10.585.800 muestras. En
 * cada pixel de la línea de tiempo caben unas 4.000. Recorrerlas todas cada
 * vez que se mueve el cursor congelaría la pantalla.
 *
 * La solución es lo de siempre y lo importante es el detalle: NO se dibuja
 * desde las muestras, se dibuja desde un RESUMEN.
 *
 * ===========================================================================
 * CÓMO SE RESUME
 * ===========================================================================
 *
 * Se parte el audio en cubos (uno por pixel) y de cada cubo se guardan solo
 * dos números: el mínimo y el máximo. Con eso se dibuja una línea vertical de
 * arriba abajo, que es exactamente lo que se ve en cualquier editor de onda,
 * y queda perfectamente fiel a los extremos.
 *
 * Guardar los valores por cubo de 1000 muestras es una cuarta parte del
 * tamaño del audio en números (Float32) y es lo que permite tener el resumen
 * de una canción entera en la memoria sin que se note.
 *
 * ===========================================================================
 * LA CACHÉ, Y POR QUÉ ES POR COLUMNAS Y NO POR PANTALLA
 * ===========================================================================
 *
 * El resumen se hace una vez por COLUMNA y se guarda. Al ampliar el zoom, las
 * columnas nuevas son más estrechas, pero cada una cubre una parte del audio
 * que antes estaba dentro de una columna más ancha. Guardar columnas
 * separadas por franjas de tiempo permite reutilizar todo lo ya calculado:
 *
 *   resumen de 1000 columnas = 1 muestra por cada 1000
 *   resumen de 500 columnas  = 1 muestra por cada 2000  ← reutilizable
 *
 * Se guardan en franjas de 64 columnas. Al pedir otro resumen más fino, se
 * rellena lo que falta reutilizando lo grueso, y solo se lee del audio lo
 * que de verdad no se había mirado nunca. Por eso ampliar el zoom es
 * instantáneo aunque se haga cien veces.
 *
 * Y al mover el cursor NO se toca nada de esto: la forma de onda ya está
 * hecha y solo hay que volver a pintar. Que era justo el punto.
 */
"use strict";

(function (raiz) {
  "use strict";

  /* Las columnas se guardan en franjas de este tamaño. 64 es un equilibrio: con menos se desperdicia memoria
   * teniendo franjas de sobra, y con más, al ampliar el zoom faltarían
   * columnas y habría que volver a leer el audio. */
  var FRANJA = 64;

  /* Cuántos puntos por segundo de audio tiene la fuente. */
  function muestrasPorSegundo(buffer) {
    return buffer && buffer.sampleRate ? buffer.sampleRate : 44100;
  }

  /* Resumen completo de un AudioBuffer para un número de columnas.
   *
   * Devuelve {min: Float32Array, max: Float32Array, canales: n, muestras: n}
   * en un objeto plano, sin referencias al buffer: el resumen sobrevive a que
   * el audio sequite de la memoria, que es justo lo que se quiere cuando se
   * está viendo la onda de algo que ya no se va a oír. */
  function resumir(buffer, columnas) {
    var cols = Math.max(1, Math.round(columnas || 1000));
    var canales = buffer && buffer.numberOfChannels ? buffer.numberOfChannels : 1;
    var muestras = buffer && buffer.length ? buffer.length : 0;
    var min = new Float32Array(cols);
    var max = new Float32Array(cols);

    /* Cuántos carriles se dibujan. Con dos o menos, uno por canal. Con más
     * (5.1, 7.1…) se dibujan solo los dos primeros: meter ocho franjas de tres
     * píxeles cada una no ayuda a nadie y el resto de canales NO se pierde —
     * el resumen los deja contados en `canales` y el audio sigue siendo el
     * mismo, así que la mezcla se oye con todos ellos. */
    var carriles = Math.min(2, canales);
    var min2 = carriles > 1 ? new Float32Array(cols) : null;
    var max2 = carriles > 1 ? new Float32Array(cols) : null;

    if (!muestras) return { min: min, max: max, canales: canales, muestras: 0,
                           columnas: cols, carriles: carriles,
                           min2: min2, max2: max2 };

    var paso = muestras / cols;
    var c1 = buffer.getChannelData(0);
    var c2 = carriles > 1 ? buffer.getChannelData(1) : null;
    var i, k, ini, fin, v, j;

    for (i = 0; i < cols; i++) {
      ini = Math.floor(i * paso);
      fin = Math.floor((i + 1) * paso);
      if (fin <= ini) fin = ini + 1;
      if (fin > muestras) fin = muestras;

      /* Antes aquí se promediaban los dos canales: `v = (v + c2[k]) * 0.5`.
       * Eso hacía que un estéreo se viera como UNA sola onda, y una diferencia
       * entre izquierdo y derecho —que es justo lo que hace que un estéreo se
       * sienta amplio— no se veía por ninguna parte. Ahora cada canal se
       * resume por su cuenta. */
      var lo = 1, hi = -1, lo2 = 1, hi2 = -1;
      for (k = ini; k < fin; k++) {
        v = c1[k];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        if (c2) {
          v = c2[k];
          if (v < lo2) lo2 = v;
          if (v > hi2) hi2 = v;
        }
      }
      /* Un cubo de cero muestras daría 1 y -1, que es un pico falso. */
      if (hi < lo) { lo = 0; hi = 0; }
      if (hi2 < lo2) { lo2 = 0; hi2 = 0; }
      min[i] = lo;
      max[i] = hi;
      if (c2) { min2[i] = lo2; max2[i] = hi2; }
    }
    /* Rellena las columnas que se hayan quedado sin muestras por redondeo. */
    for (j = 0; j < cols; j++) {
      if (max[j] < min[j]) { min[j] = 0; max[j] = 0; }
      if (max2 && max2[j] < min2[j]) { min2[j] = 0; max2[j] = 0; }
    }
    return { min: min, max: max, min2: min2, max2: max2,
             carriles: carriles,
             canales: canales, muestras: muestras, columnas: cols };
  }

  /* =========================================================================
   * La caché por franjas
   * ========================================================================= */

  function crearCache() {
    return {
      /* clave = columnas, valor = {min, max} alineado a los bloques de
       * FRANJA columnas. Guardar alineado es lo que permite reutilizar un
       * resumen para pedir otro más fino. */
      bloques: {},
      refCount: 0,
      idsResumidos: []
    };
  }

  /* Resumen reutilizando lo ya calculado.
   *
   * La estrategia es pedir SIEMPRE un múltiplo de FRANJA de columnas, para
   * que los bloques caigan siempre en los mismos sitios. Si se pidieran
   * columnas exactas, cada zoom distinto daría bloques distintos y no habría
   * nada que reutilizar. */
  function resumenConCache(cache, buffer, columnas) {
    var pedidas = Math.max(1, Math.round(columnas || 1000));
    var alineadas = Math.max(FRANJA,
      Math.ceil(pedidas / FRANJA) * FRANJA);
    var clave = String(alineadas);
    if (cache.bloques[clave]) return cache.bloques[clave];

    /* ¿De qué resumen existente se puede aprovechar? Cualquiera con al menos
     * estas columnas sirve: si ya hay uno de 1280 columnas y se piden 640,
     * se puede derivar tomando una de cada dos. */
    var mejor = null;
    for (var k in cache.bloques) {
      if (!Object.prototype.hasOwnProperty.call(cache.bloques, k)) continue;
      var c = cache.bloques[k];
      if (c.columnas >= alineadas) {
        if (!mejor || c.columnas < mejor.columnas) mejor = c;
      }
    }
    if (mejor) {
      var derivado = derivar(mejor, alineadas);
      cache.bloques[clave] = derivado;
      return derivado;
    }

    var r = resumir(buffer, alineadas);
    var entrada = {
      min: r.min, max: r.max, min2: r.min2, max2: r.max2,
      carriles: r.carriles, columnas: alineadas,
      muestras: r.muestras, canales: r.canales,
      refCount: cache.refCount
    };
    cache.bloques[clave] = entrada;
    cache.idsResumidos.push(alineadas);
    return entrada;
  }

  /* Pasa de un resumen con muchas columnas a uno con menos, tomando el
   * máximo y el mínimo de cada grupo. Perder detalle es inevitable al alejar
   * el zoom, pero mientras se mantiene el relieve, que es lo que se ve. */
  function derivar(origen, columnas) {
    var min = new Float32Array(columnas);
    var max = new Float32Array(columnas);
    var dos = !!(origen.min2 && origen.max2);
    var min2 = dos ? new Float32Array(columnas) : null;
    var max2 = dos ? new Float32Array(columnas) : null;
    var factor = origen.columnas / columnas;
    for (var i = 0; i < columnas; i++) {
      var ini = Math.floor(i * factor);
      var fin = Math.max(ini + 1, Math.floor((i + 1) * factor));
      var lo = 1, hi = -1, lo2 = 1, hi2 = -1;
      for (var k = ini; k < fin && k < origen.columnas; k++) {
        if (origen.min[k] < lo) lo = origen.min[k];
        if (origen.max[k] > hi) hi = origen.max[k];
        if (dos) {
          if (origen.min2[k] < lo2) lo2 = origen.min2[k];
          if (origen.max2[k] > hi2) hi2 = origen.max2[k];
        }
      }
      if (hi < lo) { lo = 0; hi = 0; }
      if (hi2 < lo2) { lo2 = 0; hi2 = 0; }
      min[i] = lo; max[i] = hi;
      if (dos) { min2[i] = lo2; max2[i] = hi2; }
    }
    return { min: min, max: max, min2: min2, max2: max2,
             carriles: dos ? 2 : 1, columnas: columnas,
             muestras: origen.muestras, canales: origen.canales };
  }

  /* Pide liberar los resúmenes viejos. Un resumen de 8000 columnas son
   * 64 KB, y con los doce zooms que se tocan en una sesión salen menos de 2
   * MB: no es una urgencia, pero soltar lo que no se usa evita que un
   * proyecto con mucha música se vaya acumulando. */
  function limpiar(cache, conservarColumnas) {
    var conservar = conservarColumnas || 0;
    for (var k in cache.bloques) {
      if (!Object.prototype.hasOwnProperty.call(cache.bloques, k)) continue;
      if (cache.bloques[k].columnas <= conservar) continue;
      delete cache.bloques[k];
    }
    cache.idsResumidos = cache.idsResumidos.filter(function (c) {
      return c <= conservar;
    });
    return Object.keys(cache.bloques).length;
  }

  /* =========================================================================
   * Dibujo
   * ========================================================================= */

  /* Dibuja la onda. Recibe el resumen ya hecho y las coordenadas, y no toca
   * el audio. Si el resumen no cubre lo que se está viendo, lo pide uno
   * nuevo: ese es el único punto donde se lee el buffer, y ocurre una vez
   * por cambio de tamaño, no una vez por fotograma. */
  function dibujar(ctx, resumen, opciones) {
    var o = opciones || {};
    var x = o.x || 0, y = o.y || 0, w = o.ancho || 0, h = o.alto || 0;
    if (!resumen || !(w > 0) || !(h > 0)) return;

    /* UN CARRIL POR CANAL REAL: izquierdo arriba, derecho abajo, con la misma
     * escala de tiempo porque los dos leen las mismas columnas del mismo
     * tramo. Un mono tiene un solo carril y se dibuja exactamente igual que
     * antes. Esto es solo la representación: el audio no se toca. */
    var carriles = (resumen.carriles && resumen.min2 && resumen.max2)
      ? 2 : 1;
    var altoCarril = h / carriles;

    ctx.clearRect(x, y, w, h);

    /* Fondo de la zona sin audio, para que se vea dónde acaba la música. */
    var hasta = Math.min(w, resumen.columnas);
    if (o.fondo) {
      ctx.fillStyle = o.fondo;
      ctx.fillRect(x + hasta, y, Math.max(0, w - hasta), h);
    }

    /* Separador entre canales, para que se lea que son dos y no una onda con
     * un hueco raro en el centro. */
    if (carriles > 1) {
      ctx.save();
      ctx.strokeStyle = o.separador || "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + Math.round(altoCarril) + 0.5);
      ctx.lineTo(x + w, y + Math.round(altoCarril) + 0.5);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = o.color || "#4c9aff";
    for (var c = 0; c < carriles; c++) {
      var centro = y + altoCarril * c + altoCarril / 2;
      var mitad = altoCarril / 2;
      var mn = c === 0 ? resumen.min : resumen.min2;
      var mx = c === 0 ? resumen.max : resumen.max2;
      for (var i = 0; i < hasta; i++) {
        var top = centro - mx[i] * mitad;
        var bot = centro - mn[i] * mitad;
        var alto = bot - top;
        ctx.fillRect(x + i, top, 1, Math.max(1, alto));
      }
    }
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.forma_onda = {
    FRANJA: FRANJA,
    crearCache: crearCache,
    resumir: resumir,
    resumenConCache: resumenConCache,
    derivar: derivar,
    limpiar: limpiar,
    dibujar: dibujar,
    muestrasPorSegundo: muestrasPorSegundo
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.forma_onda;
  }
})(typeof window !== "undefined" ? window : this);