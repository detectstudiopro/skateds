/* MusicDetectStudio — montaje → audio.
 *
 * POR QUÉ EXISTE ESTE FICHERO
 *
 * `montaje.js` calcula CON QUÉ TROZOS se compone una versión montada, pero no
 * sabe que existe el audio: es un módulo de números puro, a propósito, para que
 * se pueda probar en Node sin navegador. `exportacion.js` sí sabe fabricar audio,
 * pero su entrada es `composicion.js`, que tiene OTRO vocabulario:
 *
 *      composicion            montaje
 *      ──────────             ───────
 *      f.temaId              (no existe: está en m.fuente.id)
 *      f.inicio              f.ini
 *      f.fin                 f.fin
 *      solape implícito       f.solape, explícito
 *      silencio: no existe    f.silencioso
 *      volumen: no existe     f.vol
 *      posición: la calcula  f.t0, ya calculada
 *
 * No hay ninguna traducción entre los dos en ninguna parte del proyecto. Este
 * fichero es ESA traducción, y nada más: números de un sitio a otro.
 *
 * Lo que NO hace, y por qué está bien que no lo haga:
 *   - No sabe qué es un `AudioBuffer`. No toca Web Audio.
 *   - No sabe deCompases, ni del reloj musical, ni de BPM. Solo tiempo.
 *   - No descarga, ni guarda, ni toca el disco.
 *
 * Con eso se puede medir entero en Node (`herramientas/montaje_audio_prueba.js`),
 * que es la única forma de saber si el render va a sonar bien antes de abrir un
 * navegador.
 *
 * Dual: se carga como script en la app y se importa con `require` en Node.
 */
(function (raiz) {
  "use strict";

  /* Montar y que suene no es lo mismo que calcular una lista de tiempos: aquí
   * solo se calculan tiempos. Quien de verdad fabrica el audio es
   * `exportacion.renderizarMontaje()`, que consume `plan()`. */
  var VERSION = 1;

  function n(x, porDefecto) {
    var v = typeof x === "number" ? x : parseFloat(x);
    return isFinite(v) ? v : (porDefecto === undefined ? 0 : porDefecto);
  }

  /* Los textos que ve una persona salen por `T()` para que se traduzcan, con
   * la frase en español como reserva. En Node no hay `T`, y sale la reserva:
   * las pruebas comprueban el `codigo`, que es lo estable. */
  function txt(codigo, clave, reserva) {
    try {
      if (typeof T === "function") return T(clave, reserva);
    } catch (e) { /* sin i18n: la reserva */ }
    return reserva;
  }

  /* ------------------------------------------------------------------
   * Dónde está `montaje`
   *
   * En el navegador está en `MDS.motores.montaje`. En Node, este fichero se
   * importa con `require` y no hay `window`: su raíz es `module.exports`, que
   * está vacío. Antes de nada se intentaba solo el global y en Node devolvía
   * «montaje inválido» para cualquier cosa, que es la peor forma de fallar:
   * un plan vacío que parece un montaje vacío.
   *
   * Se busca en los dos sitios del navegador y, si no aparece, se pide con
   * `require`. Por eso este módulo se puede probar entero sin montar nada.
   * ---------------------------------------------------------------- */
  function moduloMontaje() {
    var m = raiz.MDS && raiz.MDS.motores && raiz.MDS.motores.montaje;
    if (m && typeof m.estado === "function") return m;
    if (raiz.motores && raiz.motores.montaje &&
        typeof raiz.motores.montaje.estado === "function") {
      return raiz.motores.montaje;
    }
    if (typeof require === "function") {
      try {
        var r = require("./montaje.js");
        if (r && typeof r.estado === "function") return r;
      } catch (e) { /* no se puede: se dirá más abajo */ }
    }
    return null;
  }

  /* ------------------------------------------------------------------
   * El plan
   * ---------------------------------------------------------------- */

  /* Devuelve las instrucciones de render, en el orden en que suenan.
   *
   * Cada pieza dice:
   *   t0         dónde empieza en el MONTAJE (segundos)
   *   dur        cuánto audio aporta
   *   ini, fin   de dónde sale ese audio, en el ORIGINAL
   *   vol        multiplicador de volumen (0 a 4)
   *   fade_in    segundos de fundido de entrada
   *   fade_out   segundos de fundido de salida
   *   silencioso si no hay que leer audio del original
   *
   * `t0` es el MISMO que el que usa el editor para dibujar y colocar el cursor:
   * sale de `montaje.posicionar()`, no se recalcula aquí. Si se recalculara
   * distinto, el cursor iría por un sitio y el sonido por otro, que es el tipo
   * de fallo que solo se nota cuando ya no se puede volver atrás. */
  function plan(m) {
    var M = moduloMontaje();
    if (!m || !m.valido || !m.fuente || !M) {
      return {
        ok: false,
        codigo: "MONTAJE_INVALIDO",
        motivo: txt("MONTAJE_INVALIDO", "montaje.audio.montajeInvalido",
                    T("montajeAudio.sinMontaje", "No hay un montaje válido que convertir en audio.")),
        piezas: [], duracion: 0, avisos: []
      };
    }

    var est;
    try {
      est = M.estado(m);
    } catch (e) {
      return {
        ok: false,
        codigo: "MONTAJE_INVALIDO",
        motivo: txt("MONTAJE_INVALIDO", "montaje.audio.montajeInvalido",
                    T("montajeAudio.sinMontaje", "No hay un montaje válido que convertir en audio.")),
        piezas: [], duracion: 0, avisos: []
      };
    }

    var piezas = [];
    for (var i = 0; i < est.fragmentos.length; i++) {
      var f = est.fragmentos[i];
      var dur = Math.max(0, n(f.dur));
      if (dur <= 0) continue;      /* un trozo de duración cero no suena */
      piezas.push({
        indice: i,
        id: f.id,
        t0: n(f.t0),
        dur: dur,
        /* En un tramo de silencio `ini`/`fin` son relativos, no posiciones del
         * original. Se copian tal cual y `silencioso` lo dice, para que quien
         * los use no los lea como si fueran posiciones reales. */
        ini: n(f.ini),
        fin: n(f.fin),
        vol: f.vol === undefined ? 1 : n(f.vol, 1),
        fade_in: n(f.fade_in),
        fade_out: n(f.fade_out),
        solape: n(f.solape),
        silencioso: !!f.silencioso,
        origen: f.origen || "original"
      });
    }

    var avisos = (est.avisos || []).slice();
    /* Dos cosas que el render tiene que saber aunque no sean avisos del
     * montaje, porque cada una se va a oír:
     *   - un crossfade a tope puede dejar una unión sin aire de por medio;
     *   - un silencio no tiene audio del original que cortar. */
    for (var q = 0; q < piezas.length; q++) {
      var p = piezas[q];
      if (p.silencioso) {
        avisos.push({ tipo: "silencio", operacion: p.indice,
                      motivo: txt("PIEZA_SILENCIOSA", "montaje.audio.piezaSilenciosa",
                                  T("montajeAudio.tramoSilencio", "Hay un tramo de silencio: se genera, no se recorta.")) });
      }
      if (p.fade_in + p.fade_out > p.dur + 0.001) {
        avisos.push({ tipo: "fundido", operacion: p.indice,
                      motivo: txt("FUNDIDO_MAS_LARGO", "montaje.audio.fundidoLargo",
                                  T("montajeAudio.fundidoLargo", "Un fundido es más largo que su trozo: se recorta.")) });
      }
    }

    return {
      ok: true,
      v: VERSION,
      fuente: { id: m.fuente.id, nombre: m.fuente.nombre, duracion: n(m.fuente.duracion) },
      operaciones: est.operaciones,
      piezas: piezas,
      duracion: Math.max(0, n(est.duracion)),
      avisos: avisos
    };
  }

  function duracion(m) {
    var p = plan(m);
    return p.ok ? p.duracion : 0;
  }

  /* ------------------------------------------------------------------
   * La onda del montaje, sin renderizar nada
   *
   * `forma_onda.resumir()` solo sabe barajar el buffer ENTERO: va de la
   * muestra 0 a la última. Para dibujar la silueta de un montaje hay que saltar
   * de una pieza a otra, y eso es un bucle distinto.
   *
   * Aquí se hace al revés y mucho mejor: no se lee el audio, se **mapea** un
   * resumen que ya existe. Se recorre cada pieza y se reparte su tramo de
   * resumen entre las columnas que ocupa en el montaje. Así:
   *   - una pieza repetida (movimiento lento) muestra la onda repetida;
   *   - un silencio dibuja una raya plana, no un hueco arbitrario;
   *   - no se toca ni una muestra de audio: es aritmética sobre picos ya
   *     calculados.
   *
   * `resumenOrig` es lo que devuelve `forma_onda.resumir()` / `derivar()`:
   * `{ min, max, columnas, ... }`. Si no hay resumen (porque no hay audio
   * cargado) se devuelve `null` y quien llama dibuja su mensaje de reserva.
   * ---------------------------------------------------------------- */
  function resumenOnda(pl, resumenOrig, columnas) {
    if (!pl || !pl.ok || !resumenOrig || !resumenOrig.min) return null;
    var cols = Math.max(1, Math.round(n(columnas, 0)) || Math.round(n(resumenOrig.columnas, 0)) || 1);
    var total = Math.round(n(resumenOrig.columnas, 0));
    if (total <= 0) return null;

    var salidaMin = new Float32Array(cols);
    var salidaMax = new Float32Array(cols);
    /* El segundo canal se remapea igual que el primero. Antes aquí solo se
     * remapeaban `min`/`max` —que son el canal izquierdo— y el derecho se
     * perdía: un estéreo se veía como una única onda en el montaje, aunque
     * el resumen original sí trajera los dos canales calculados. */
    var dosCanales = !!(resumenOrig.min2 && resumenOrig.max2);
    var salidaMin2 = dosCanales ? new Float32Array(cols) : null;
    var salidaMax2 = dosCanales ? new Float32Array(cols) : null;
    var q;
    var durOriginal = (pl.fuente && pl.fuente.duracion > 0) ? pl.fuente.duracion : 0;

    for (q = 0; q < pl.piezas.length; q++) {
      var p = pl.piezas[q];
      /* Columnas del MONTAJE que ocupa esta pieza. */
      var mIni = Math.round(p.t0 / pl.duracion * cols);
      var mFin = Math.round((p.t0 + p.dur) / pl.duracion * cols);
      if (mFin <= mIni) mFin = mIni + 1;
      if (mIni < 0) mIni = 0;
      if (mFin > cols) mFin = cols;

      /* Columnas del ORIGINAL que corresponden. Un silencio no tiene columnas
       * de origen: se dibuja como una raya. */
      var cIni = 0, cFin = total, silencioso = p.silencioso;
      if (!silencioso && durOriginal > 0) {
        cIni = Math.round(p.ini / durOriginal * total);
        cFin = Math.round(p.fin / durOriginal * total);
        if (cFin <= cIni) cFin = cIni + 1;
        if (cIni < 0) cIni = 0;
        if (cFin > total) cFin = total;
      }

      for (var j = mIni; j < mFin; j++) {
        if (j < 0 || j >= cols) continue;
          var lo = 0, hi = 0, lo2 = 0, hi2 = 0;
        if (!silencioso) {
          var rel = (mFin - mIni) > 0 ? (j - mIni) / (mFin - mIni) : 0;
          var c = cIni + Math.floor(rel * (cFin - cIni));
          if (c < 0) c = 0;
          if (c >= total) c = total - 1;
          lo = resumenOrig.min[c];
          hi = resumenOrig.max[c];
            if (dosCanales) { lo2 = resumenOrig.min2[c]; hi2 = resumenOrig.max2[c]; }
        }
        /* El volumen del trozo también se ve: un trozo con `vol: 0` se dibuja
         * plano, que es exactamente lo que se oye. */
        var g = p.vol;
        if (salidaMin[j] === 0 && salidaMax[j] === 0) {
          salidaMin[j] = lo * g; salidaMax[j] = hi * g;
        if (dosCanales) { salidaMin2[j] = lo2 * g; salidaMax2[j] = hi2 * g; }
        } else {
          /* Donde dos piezas se solapan (un crossfade), manda la más alta: es
           * lo que hace la suma de las dos. */
          salidaMin[j] = Math.min(salidaMin[j], lo * g);
          salidaMax[j] = Math.max(salidaMax[j], hi * g);
        if (dosCanales) {
          salidaMin2[j] = lo2 * g;
          salidaMax2[j] = hi2 * g;
        }
        }
      }
    }

    /* `posicionar()` cubre `[0, duracion]` sin huecos, así que no debería
     * quedar ninguna columna sin cubrir. Si quedara alguna, se deja a cero: es
     * un hueco real y esconderlo dibujando el valor anterior sería una mentira. */

    return {
      min: salidaMin,
      max: salidaMax,
      min2: salidaMin2,
      max2: salidaMax2,
      carriles: dosCanales ? 2 : 1,
      columnas: cols,
      canales: resumenOrig.canales || 1,
      muestras: resumenOrig.muestras || 0,
      montaje: true
    };
  }

  /* ------------------------------------------------------------------
   * Comprobaciones para el render, antes de gastar memoria
   * ---------------------------------------------------------------- */

  /* Lo que hay que mirar ANTES de pedir un AudioBuffer: si algún trozo se sale
   * del final del original, el render recortaría en silencio y el montaje
   * sonaría más corto de lo que mide. Con un tema de menos duración de la
   * indicada (o el guardado de un proyecto de otra máquina) eso pasa. */
  function comprobar(pl, duracionOriginal) {
    var avisos = [];
    if (!pl || !pl.ok) return { ok: false, avisos: avisos };
    var d = n(duracionOriginal, 0);
    if (d <= 0) return { ok: true, avisos: avisos };
    var EPS = 0.05;
    for (var i = 0; i < pl.piezas.length; i++) {
      var p = pl.piezas[i];
      if (p.silencioso) continue;
      if (p.fin > d + EPS || p.ini < -EPS) {
        avisos.push({
          codigo: "PIEZA_FUERA_DE_RANGO",
          pieza: p.indice,
          ini: p.ini, fin: p.fin, duracion_original: d,
          motivo: txt("PIEZA_FUERA_DE_RANGO", "montaje.audio.fueraDeRango",
                      T("montajeAudio.trozoSale", "Un trozo del montaje se sale del final de la música original."))
        });
      }
    }
    return { ok: true, avisos: avisos };
  }

  var API = {
    VERSION: VERSION,
    plan: plan,
    duracion: duracion,
    resumenOnda: resumenOnda,
    comprobar: comprobar
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  } else {
    raiz.MDS = raiz.MDS || {};
    raiz.MDS.motores = raiz.MDS.motores || {};
    raiz.MDS.motores.montaje_audio = API;
  }
})(typeof window !== "undefined" ? window : this);