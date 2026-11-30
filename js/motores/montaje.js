/* MusicDetectStudio — Montaje musical NO DESTRUCTIVO.
 *
 * ===================================================================
 * LA IDEA, EN UNA FRASE
 * ===================================================================
 *
 * El montaje NO es una copia del MP3 recortado. El montaje es una LISTA DE
 * TROZOS que apuntan a rangos del MP3 original. El original se abre en solo
 * lectura y no se toca jamás.
 *
 *   fragmento = { id, ini, fin, vol, fade_in, fade_out }
 *
 * `ini` y `fin` son segundos DENTRO DEL ORIGINAL. Montar es juntar esos
 * trozos. Si cortas de 3:10 a 2:45, no copias 2:45 de audio: guardas
 * «este trozo va del segundo 10 al 145» y ya está.
 *
 * ===================================================================
 * POR QUÉ ES IMPORTANTE
 * ===================================================================
 *
 * Con una canción de 4 minutos, «copiar el audio recortado» son 10 MB por
 * versión, y hacer un deshacer son otros 10 MB. Con veinte versiones y un
 * historial de treinta pasos son 600 MB en el navegador, que es donde el
 *IndexedDB revienta primero y donde el móvil se queda sin memoria.
 *
 * Con este modelo, una versión entera pesa unos 400 bytes: una lista de
 * números. Un historial de mil operaciones pesa unos 60 KB. Y deshacer es
 * restar uno al cursor, no recargar nada.
 *
 * El precio es tener que saber EXTRAER los trozos del audio original al
 * exportar. Eso se hace una vez, en streaming, y solo al exportar. Es un
 * intercambio con muy buena pinta.
 *
 * ===================================================================
 * EL HISTORIAL
 * ===================================================================
 *
 * Un registro de operaciones con un cursor:
 *
 *   log     = [op1, op2, op3, ...]   ← TODAS las operaciones, incluidas
 *   cursor  = 2                        ← cuántas están aplicadas ahora
 *
 *   estado real = log[0..cursor-1]
 *
 *   deshacer  → cursor--
 *   rehacer   → cursor++
 *   nueva op  → se recorta log[cursor..] y se añade al final, cursor++
 *
 * Es el modelo estándar y tiene una propiedad que importa: **el estado se
 * recalcula aplicando el log desde cero**, no guardando instantáneas. Con
 * unos cuantos cientos de fragmentos eso tarda menos de un milisegundo, y
 * garantiza que no puede haber un «estado» guardado que se contradiga con
 * las operaciones que lo produjeron.
 *
 * ===================================================================
 * QUÉ NO HACE ESTE FICHERO
 * ===================================================================
 *
 * No toca el audio. No dibuja nada. No sabe de compases. Aquí solo hay
 * números y reglas de edición; lo musical (dónde cae un compás) lo aporta
 * `reloj.js`, y lo visual, `timeline.js`.
 *
 * Lo que sí hace, y lo hace bien:
 *   · aplicar el registro y devolver los trozos con su posición ya calculada
 *   · deshacer y rehacer sin límite artificial
 *   · validar que ninguna operación sea imposible (cortar fuera de rango)
 *   · serializar y recuperar sin perder un solo dato
 *   · decir qué ha cambiado respecto a otro montaje (para comparar versiones)
 *
 * ---------------------------------------------------------------------------
 *
 * Uso en la app:
 *   var m = MDS.motores.montaje.crear({duracion: 190, nombre: "tema.mp3"});
 *   MDS.motores.montaje.anadir(m, "cortar", {t0: 12.3, t1: 145.7});
 *   MDS.motores.montaje.deshacer(m);
 *
 * Uso en las pruebas:
 *   var M = require("./js/motores/montaje.js");
 *   → M.crear(...), M.anadir(...), ...
 */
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

  var VERSION = 1;

  /* El original nunca se toca. Estas son las únicas cosas que este módulo
   * acepta cambiar, y todas están en el montaje. */
  var MAX_SILENCIO = 600;   /* 10 minutos: más que eso no es un silencio, es un error */

  /* ------------------------------------------------------------------
   * Utilidades numéricas
   * ---------------------------------------------------------------- */

  function n(v, porDefecto) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (porDefecto === undefined ? 0 : porDefecto);
  }

  function igual(a, b, tol) {
    return Math.abs(a - b) <= (tol === undefined ? 0.001 : tol);
  }

  function id(prefijo) {
    return (prefijo || "op") + "_" +
      Math.random().toString(36).slice(2, 8) + (contador++).toString(36);
  }

  var contador = 0;

  /* ------------------------------------------------------------------
   * Estado inicial
   * ---------------------------------------------------------------- */

  function crear(opts) {
    var o = opts || {};
    if (n(o.duracion, 0) <= 0) {
      return { v: VERSION, valido: false, error: txt("MONT_ORIGEN_DUR", "montaje.originalDuracionCero", "La duración del original tiene que ser mayor que cero.") };
    }
    return {
      v: VERSION,
      valido: true,
      fuente: {
        id: o.fuenteId || id("f"),
        nombre: o.nombre || "audio",
        duracion: n(o.duracion)
      },
      log: [],
      cursor: 0,
      /* Metadatos que viajan con el montaje pero no son ediciones. */
      config: {
        modo: o.modo || "competicion",   /* competicion | entrenamiento */
        nombre: o.nombre || "Original"
      }
    };
  }

  /* Estado NUEVO cada vez. Es importante que quien lo llama pueda guardarlo
   * sin que un cambio posterior suyo se lo altere por referencias cruzadas.
   * En JavaScript los objetos son referencias: si devolviera el array de
   * internos, cualquier `fragmentos[0].vol = 2` colaría en el estado. */
  function clonarFragmento(f) {
    return {
      id: f.id,
      ini: f.ini,
      fin: f.fin,
      vol: f.vol,
      fade_in: f.fade_in,
      fade_out: f.fade_out,
      origen: f.origen,
      solape: f.solape || 0,
      silencioso: !!f.silencioso
    };
  }

  /* ------------------------------------------------------------------
   * Cálculo de posiciones
   *
   * Un trozo tiene tres tiempos distintos y confundirlos es el error clásico
   * de este tipo de editores:
   *
   *   ini/fin  → dónde está DENTRO DEL ORIGINAL (no cambia nunca)
   *   t0       → dónde CAE EN EL MONTAJE (cambia con cada edición)
   *   dur      → fin - ini, o sea cuánto audio real aporta
   *
   * ---------------------------------------------------------------- */

  /* El identificador se DERIVA de la posición, no se genera al azar.
   *
   * Antes cada `estado()` inventaba identificadores nuevos. Con eso, el
   * identificador de un trozo cambiaba en cada repintado, y una interfaz que
   *-marque un trozo no podía saber cuál era después: el trozo seleccionado se
   * «perdía» al editar. Además se generaban miles de números aleatorios por
   * segundo, que es trabajo tirado.
   *
   * Ahora `g42_7` quiere decir «trozo 42 del estado tras 7 operaciones», y es
   * el mismo en todos los repintados mientras no cambie el historial. */
  function idEstado(indiceEstado, indiceFragmento) {
    return "g" + indiceEstado + "_" + indiceFragmento;
  }

  function posicionar(fragmentos) {
    var t = 0, i;
    for (i = 0; i < fragmentos.length; i++) {
      fragmentos[i].dur = Math.max(0, fragmentos[i].fin - fragmentos[i].ini);
      /* El solape se resta ANTES de fijar `t0`, no después.
       *
       * `solape` significa «empiezo este trozo `solape` segundos antes de que
       * termine el anterior». Para que eso sea verdad, el `t0` de este trozo
       * tiene que estar ya corrido. Antes se hacía al revés: se ponía `t0` y
       * luego se restaba el solape del acumulado, con lo que el solape
       * desplazaba al trozo SIGUIENTE en vez de a este. Medido: con dos trozos
       * de 40 y 60 s y un cruce de 2 s, los dos empezaban en el segundo 40, no
       * en 38 y 40. Es decir: el crossfade no cruzaba, y el segundo trozo
       * acababa 2 s más allá de la duración que declara el montaje.
       *
       * La resta se hace aquí porque es la última cosa que puede pasarle a
       * `t0`: si se hiciera al final, `t0` sería un sitio y la duración otro. */
      fragmentos[i].t0 = Math.max(0, t - (fragmentos[i].solape || 0));
      t = fragmentos[i].t0 + fragmentos[i].dur;
    }
    /* El `solape` NO se anula en el último trozo. Durante un rato se anulaba,
     * con la idea de que «el último no se solapa con nada». Es falso: un
     * crossfade al final del montage solapa el último trozo con el anterior,
     * y al anularlo el montaje medía más de lo que suena. Justamente el tipo
     * de error que no se oye pero que luego aparece como duración en la
     * validación. El solape lo pone `opCruce` y solo él, y por defecto es 0. */
    return { fragmentos: fragmentos, duracion: Math.max(0, t) };
  }

  /* Un montaje sin ninguna operación es el original entero. */
  function inicial(m) {
    return [{ id: id("g"), ini: 0, fin: m.fuente.duracion, vol: 1,
              fade_in: 0, fade_out: 0, origen: "original", silencioso: false }];
  }

  /* ------------------------------------------------------------------
   * Aplicación de una operación sobre una lista de trozos
   *
   * Cada operación devuelve una lista NUEVA. Nunca toca la que recibe. Así
   * el historial es de verdad un historial y no una cadena de estados
   * mutados que nadie puede volver a colocar como estaban.
   *
   * Devuelve { ok, fragmentos, motivo }: si `ok` es falso, el estado NO se
   * modifica. Una edición imposible se rechaza con su motivo, que es lo que
   * la interfaz enseña.
   *
   * ---------------------------------------------------------------- */

  function conVolYFundidos(f, cambios) {
    var g = clonarFragmento(f);
    for (var k in cambios) {
      if (Object.prototype.hasOwnProperty.call(cambios, k)) g[k] = cambios[k];
    }
    return g;
  }

  /* Qué parte de un trozo queda entre dos tiempos DEL MONTAJE.
   *
   * Devuelve el trozo recortado, o null si no queda nada dentro. Es la
   * operación de la que salen «cortar» y «eliminar», y escribirlas por
   * separado eraFallar de forma diferente: se podía cortar bien y eliminar
   * mal, o al revés. Una sola función, un solo sitio donde equivocarse.
   *
   * El truco para no liar los dos sistemas de coordenadas:
   *   desde/hasta vienen en tiempo de MONTAJE (donde está el cursor)
   *   ini/fin viven en tiempo del ORIGINAL (de dónde sale el audio)
   * El desplazamiento entre ambos es `f.ini - f.t0`, constante dentro del
   * trozo. Un tramo de silencio es el caso raro: no tiene posición en el
   * original, así que se recorta en coordenadas relativas y se marca. */
  var EPS = 0.005;   /* 5 ms: por debajo de esto es ruido de coma flotante */

  function parteDe(f, desde, hasta) {
    var a = f.t0, b = f.t0 + f.dur;
    var dentroIni = Math.max(a, desde);
    var dentroFin = Math.min(b, hasta);
    if (dentroFin - dentroIni <= EPS) return null;
    var desplazamiento = f.ini - f.t0;
    if (f.silencioso) {
      /* En un silencio `ini`/`fin` son 0..duración y no significan posición
       * en el original. Se recorta con las mismas magnitudes, pero el
       * resultado sigue siendo «silencio» y no se puede leer como posición. */
      return conVolYFundidos(f, {
        id: id("g"),
        ini: dentroIni - a,
        fin: dentroFin - a,
        origen: "silencio"
      });
    }
    return conVolYFundidos(f, {
      id: id("g"),
      ini: dentroIni + desplazamiento,
      fin: dentroFin + desplazamiento
    });
  }

  /* CORTAR: de lo seleccionado se conserva SOLO lo seleccionado.
   *
   * Es lo que espera cualquiera que corte: entro en 0:12, salgo en 2:26 y
   * me queda lo de dentro. Antes esta función partía el trozo en los BORDES
   * y conservaba el resto, que es justo lo contrario, y encima tiraba el
   * trozo central: de 190 s sacaba 56,6 en vez de 133,4. */
  function opCortar(frag, d) {
    var t0 = Math.min(n(d.t0), n(d.t1, Infinity));
    var t1 = Math.max(n(d.t0), n(d.t1, -Infinity));
    if (!isFinite(t0) || !isFinite(t1)) {
      return { ok: false, motivo: txt("MONT_CORTE_PUNTOS", "montaje.faltaPuntosCorte", "Faltan los dos puntos del corte.") };
    }
    if (t1 - t0 <= EPS) {
      return { ok: false, motivo: txt("MONT_SEL_PEQ", "montaje.seleccionPequena", "La selección es demasiado pequeña para cortar.") };
    }
    var out = [], i, trozo;
    for (i = 0; i < frag.length; i++) {
      trozo = parteDe(frag[i], t0, t1);
      if (trozo) out.push(trozo);
    }
    if (!out.length) {
      return { ok: false, motivo: txt("MONT_SEL_TROZO", "montaje.seleccionSinTrozo", "La selección no toca ningún trozo.") };
    }
    return { ok: true, fragmentos: out };
  }

  /* ELIMINAR: de lo seleccionado se conserva todo menos lo seleccionado.
   * La inversa de cortar, y con la misma función de recorte. */
  function opEliminar(frag, d) {
    var t0 = Math.min(n(d.t0), n(d.t1, Infinity));
    var t1 = Math.max(n(d.t0), n(d.t1, -Infinity));
    if (!isFinite(t0) || !isFinite(t1)) {
      return { ok: false, motivo: txt("MONT_BORRAR_PUNTOS", "montaje.faltaPuntosBorrar", "Faltan los dos puntos de lo que se borra.") };
    }
    var out = [], i, trozo;
    for (i = 0; i < frag.length; i++) {
      var f = frag[i], a = f.t0, b = f.t0 + f.dur;
      var enteroDentro = a >= t0 - EPS && b <= t1 + EPS;
      if (enteroDentro) continue;
      trozo = parteDe(f, -Infinity, t0);
      if (trozo) out.push(trozo);
      trozo = parteDe(f, t1, Infinity);
      if (trozo) out.push(trozo);
    }
    if (!out.length) {
      return { ok: false, motivo: txt("MONT_TODO_BORRADO", "montaje.todoBorrado", "No queda nada: has borrado el montaje entero.") };
    }
    return { ok: true, fragmentos: out };
  }

  function opSilencio(frag, d) {
    /* Insertar silencio en una posición DEL MONTAJE. Con lo que haya detrás,
     * porque si no, insertar antes de un trozo lo desplazaría todo. */
    var pos = n(d.en, -1), out = [], i;
    if (pos < -0.0005) return { ok: false, motivo: txt("MONT_POS_SILENCIO", "montaje.faltaPosSilencio", "Falta la posición del silencio.") };
    var dur = n(d.duracion, 0);
    if (dur <= 0) return { ok: false, motivo: txt("MONT_SILENCIO_DUR", "montaje.silencioCero", "El silencio tiene que durar algo.") };
    if (dur > MAX_SILENCIO) {
      return { ok: false, motivo: txt("MONT_SILENCIO_LARGO", "montaje.silencioLargo", "Un silencio de más de 10 minutos es un error, no un silencio.") };
    }
    var metido = false;
    for (i = 0; i < frag.length; i++) {
      var f = frag[i], a = f.t0, b = f.t0 + f.dur;
      if (!metido && pos >= a - 0.0005 && pos <= b + 0.0005) {
        if (f.silencioso) return { ok: false, motivo: txt("MONT_PARTIR_SILENCIO", "montaje.partirSilencio", "No se puede partir un tramo de silencio.") };
        var izq = pos - a;
        if (izq > 0.0005) out.push(conVolYFundidos(f, { id: id("g"), fin: f.ini + izq }));
        out.push({ id: id("s"), ini: 0, fin: dur, vol: 1, fade_in: 0,
                   fade_out: 0, origen: "silencio", silencioso: true });
        if (b - pos > 0.0005) {
          out.push(conVolYFundidos(f, { id: id("g"), ini: f.fin - (b - pos) }));
        }
        metido = true;
        continue;
      }
      out.push(clonarFragmento(f));
    }
    if (!metido) {
      out.push({ id: id("s"), ini: 0, fin: dur, vol: 1, fade_in: 0,
                 fade_out: 0, origen: "silencio", silencioso: true });
    }
    return { ok: true, fragmentos: out };
  }

  /* DUPLICAR: copia un trozo (o un rango de trozos) y lo coloca.
   *
   * `destino` es un ÍNDICE en la lista final: insertar en el 0 lo pone el
   * primero, en el 2 lo pone tercero. Como es un índice sobre la lista ya
   * con la copia dentro, se hace en dos pasos: se quita el original, se
   * inserta en su sitio, y se mete la copia justo detrás. La versión que
   * había antes mezclaba los dos y con `destino = 0` insertaba dos veces.
   */
  /* DUPLICAR: copia un trozo y lo coloca, CONSERVANDO el original.
   *
   * `destino` es el índice que ocupará la copia en la lista final: con un
   * solo trozo, destino 1 deja [original, copia] y destino 0 deja
   * [copia, original].
   *
   * La versión anterior construía la lista saltándose el original y metiendo
   * la copia en su hueco, así que «duplicar» acababa siendo «mover»: el
   * original desaparecía y el montaje se quedaba igual de largo. Medido:
   * duplicar un trozo de 10 s dentro de otro de 10 s daba 10 s, no 20. */
  function opDuplicar(frag, d) {
    var i = n(d.indice, -1);
    if (i < 0 || i >= frag.length) {
      return { ok: false, motivo: txt("MONT_DUPLICAR_NO", "montaje.duplicarNoExiste", "El trozo a duplicar no existe.") };
    }
    var destino = (d.destino === null || d.destino === undefined)
      ? frag.length : Math.round(n(d.destino, frag.length));
    var salida = [], j;
    for (j = 0; j < frag.length; j++) salida.push(clonarFragmento(frag[j]));
    if (destino < 0) destino = 0;
    if (destino > salida.length) destino = salida.length;
    salida.splice(destino, 0,
      conVolYFundidos(frag[i], { id: id("g"), origen: "duplicado" }));
    return { ok: true, fragmentos: salida };
  }

  function opMover(frag, d) {
    /* Mover un trozo a otra posición del montaje, o mover un RANGO. */
    var i = n(d.desde, -1), destino = n(d.a, 0);
    if (i < 0 || i >= frag.length) return { ok: false, motivo: txt("MONT_MOVER_NO", "montaje.moverNoExiste", "El trozo a mover no existe.") };
    var trozo = clonarFragmento(frag[i]);
    var salida = [], j;
    for (j = 0; j < frag.length; j++) {
      if (j !== i) salida.push(clonarFragmento(frag[j]));
    }
    var donde = destino < 0 ? 0 : (destino > salida.length ? salida.length : destino);
    salida.splice(donde, 0, trozo);
    return { ok: true, fragmentos: salida };
  }

  /* UNIR: dos trozos en UN solo.
   *
   * Solo si son CONTIGUOS en el original. Con un hueco entre medias no hay
   * unión posible: o se conserva el hueco (y entonces son dos trozos, no uno)
   * o se pierde audio.
   *
   * La versión anterior hacía lo segundo en silencio: unía por el final del
   * primero y descartaba el segundo entero. Medido: sobre un montaje de 80 s
   * con dos trozos separados, «unir» lo dejaba en 40 s. Se perdían 40 s de
   * música sin decir nada. Ahora se niega y explica por qué, que es lo que
   * permite al usuario decidir. */
  function opUnir(frag, d) {
    var i = n(d.indice, -1);
    if (i < 0 || i + 1 >= frag.length) {
      return { ok: false, motivo: txt("MONT_UNIR_SEGUIDOS", "montaje.unirSinSeguidos", "No hay dos trozos seguidos que unir.") };
    }
    var a = frag[i], b = frag[i + 1];
    if (a.silencioso || b.silencioso) {
      return { ok: false, motivo: txt("MONT_UNIR_SILENCIO", "montaje.unirSilencio", "Un tramo de silencio no se puede unir a un trozo de música.") };
    }

    /* CASO 1: los dos vienen de un crossfade. Unir es deshacer ese solape:
     * el segundo recupera su principio original y deja de solaparse. Quedan
     * como estaban antes del crossfade, que es justo lo que se pedía.
     *
     * Es el caso que DE VERDAD se da, y merece explicación: con el resto de
     * operaciones no se pueden formar dos trozos que sean contiguos en el
     * original (cortar deja uno, eliminar deja un hueco entre medias, y lo
     * duplicado siempre reinicia el audio). Lo único que pone dos trozos
     * pegados es un crossfade. */
    if ((b.solape || 0) > 0.0005) {
      var salidaSolape = [];
      for (var q = 0; q < frag.length; q++) {
        if (q === i + 1) {
          salidaSolape.push(conVolYFundidos(frag[q], {
            id: id("g"), fade_in: 0, solape: 0
          }));
        } else {
          salidaSolape.push(clonarFragmento(frag[q]));
        }
      }
      return {
        ok: true,
        fragmentos: salidaSolape,
        aviso: txt("MONT_AVISO_CROSSFADE", "montaje.crossfadeDeshicho", "Se ha deshicho el crossfade entre los dos trozos.")
      };
    }

    /* CASO 2: son contiguos en el original. Se funden en uno. */
    if (igual(a.fin, b.ini, 0.02)) {
      var salida = [];
      for (var j = 0; j < frag.length; j++) {
        if (j === i) {
          salida.push(conVolYFundidos(a, {
            id: id("g"), fin: b.fin,
            fade_in: Math.min(a.fade_in, b.fade_in),
            fade_out: b.fade_out
          }));
          continue;
        }
        if (j === i + 1) continue;
        salida.push(clonarFragmento(frag[j]));
      }
      return { ok: true, fragmentos: salida };
    }

    /* CASO 3: hay un hueco de verdad entre medias. Unir aquí elegiría entre
     * conservarlo (y entonces serían dos trozos) o perderlo (y sería música
     * que desaparece sin avisar). Se niega y dice cuánto hay. */
    return {
      ok: false,
      motivo: txt("MONT_HUECO_UNIR", "montaje.huecoUnir",
              "Estos dos trozos tienen un hueco de " +
              Math.round((b.ini - a.fin) * 1000) / 1000 +
              " s entre medias en el original. Unir aquí haría desaparecer " +
              "ese audio. Si lo que quieres es que el montaje no tenga corte, " +
              "usa «eliminar» sobre el hueco; si lo que quieres es que no se " +
              "note, usa «cruce».",
              { hueco: Math.round((b.ini - a.fin) * 1000) / 1000 })
    };
  }

  /* DIVIDIR: un trozo en DOS, por un punto del montaje.
   *
   * No se pierde ni un milisegundo: los dos hijos cubren exactamente el
   * intervalo del padre ([ini,fin) del padre = [ini,t) + [t,fin)). Cada hijo
   * lleva `origen: "dividir:<id-padre>"` para que se sepa de dónde viene, y
   * conserva volumen y fundidos del padre en los bordes EXTERIORES.
   *
   * Los fundidos de los bordes INTERIORES se ponen a 0 a propósito: en el
   * padre esa zona sonaba a volumen pleno (el fundido del padre vive en sus
   * extremos, no en el punto de corte), y conservarlos mentiría sobre lo que
   * se oye. Con los bordes interiores a 0 y los exteriores intactos, el
   * montaje suena EXACTAMENTE igual antes y después de dividir: dividir y
   * volver a unir es la identidad.
   *
   * Se niega con motivo si: falta el punto, el punto no cae estrictamente
   * dentro de un trozo (en un borde ya son dos: no hay nada que dividir; en
   * un hueco no hay nada), o el trozo es de silencio (dividir silencio no
   * cambia nada audible y solo ensuciaría el registro). */
  function opDividir(frag, d) {
    var t = n(d.en, NaN);
    if (!isFinite(t)) {
      return { ok: false, motivo: txt("MONT_PUNTO_DIVIDIR", "montaje.faltaPuntoDividir", "Falta el punto donde dividir.") };
    }
    var i = -1, k;
    for (k = 0; k < frag.length; k++) {
      var a = frag[k].t0, b = frag[k].t0 + frag[k].dur;
      if (t > a + EPS && t < b - EPS) { i = k; break; }
    }
    if (i < 0) {
      return { ok: false,
               motivo: txt("MONT_DIVIDIR_TROZO", "montaje.dividirFueraTrozo",
                       "El punto de división tiene que caer dentro de un " +
                       "trozo: ni en un borde (ahí ya son dos) ni en un " +
                       "hueco (ahí no hay nada).") };
    }
    var f = frag[i];
    if (f.silencioso) {
      return { ok: false,
               motivo: txt("MONT_DIVIDIR_SILENCIO", "montaje.dividirSilencio",
                       "Dividir un silencio no cambia nada de lo que se oye: " +
                       "solo añadiría dos trozos al registro.") };
    }
    var izq = parteDe(f, f.t0, t);
    var der = parteDe(f, t, f.t0 + f.dur);
    if (!izq || !der) {
      return { ok: false, motivo: txt("MONT_MITADES", "montaje.puntoSinMitades", "El punto no deja dos mitades útiles.") };
    }
    izq.fade_out = 0;
    der.fade_in = 0;
    izq.solape = f.solape || 0;
    der.solape = 0;
    izq.origen = "dividir:" + f.id;
    der.origen = "dividir:" + f.id;
    return { ok: true,
             fragmentos: frag.slice(0, i).concat([izq, der], frag.slice(i + 1)) };
  }

  function opFundido(frag, d) {
    var i = n(d.indice, -1);
    if (i < 0 || i >= frag.length) return { ok: false, motivo: txt("MONT_TROZO_NO", "montaje.trozoNoExiste", "El trozo no existe.") };
    var f = frag[i], campo = d.tipo === "out" ? "fade_out" : "fade_in";
    var dur = n(d.duracion, 0.05);
    if (dur <= 0) {
      return { ok: true, fragmentos: cambiarEn(frag, i, { [campo]: 0 }) };
    }
    if (dur > f.dur) {
      return { ok: false, motivo: txt("MONT_FUNDO_LARGO", "montaje.fundoLargo", "El fundido no puede durar más que el trozo.") };
    }
    return { ok: true, fragmentos: cambiarEn(frag, i, { [campo]: dur }) };
  }

  function cambiarEn(frag, i, cambios) {
    var salida = [];
    for (var j = 0; j < frag.length; j++) {
      salida.push(j === i ? conVolYFundidos(frag[j], cambios) : clonarFragmento(frag[j]));
    }
    return salida;
  }

  /* CROSSFADE de verdad: el final del primer trozo y el principio del
   * segundo se SOLAPAN.
   *
   * Importa la diferencia: acortar los dos y ponerlos seguidos es un «fundido
   * de salida seguido de fundido de entrada», es decir un valle de silencio,
   * no un crossfade. Un crossfade real hace que los dos estén sonando a la
   * vez durante la transición, y para eso el segundo tiene que empezar ANTES
   * de que termine el primero.
   *
   * Como los dos occupies el tiempo del montaje, el solape se guarda en
   * `solape` y `posicionar` lo resta. Si no, el montaje mediría más de lo que
   * suena, que es el peor tipo de error: uno que no se oye pero que luego
   * aparece en la duración de la validación. */
  function opCruce(frag, d) {
    var i = n(d.indice, -1), dur = n(d.duracion, 0.1);
    if (i < 0 || i + 1 >= frag.length) {
      return { ok: false, motivo: txt("MONT_CRUCE_SEGUIDOS", "montaje.cruceSinSeguidos", "No hay dos trozos seguidos para encadenar.") };
    }
    if (frag[i].silencioso || frag[i + 1].silencioso) {
      return { ok: false, motivo: txt("MONT_CRUCE_SILENCIO", "montaje.cruceSilencio", "Un tramo de silencio no admite un crossfade.") };
    }
    var a = frag[i], b = frag[i + 1];
    /* OJO: aquí NO se comprueba que los trozos se toquen, y es a propósito.
     *
     * Con el resto de operaciones no se pueden formar dos trozos PEGADOS en el
     * original: «cortar» deja uno, «eliminar» deja un hueco y «duplicar» reinicia
     * el audio. Lo único que junta dos trozos es este crossfade, y por eso
     * `solape` mueve el segundo hacia atrás: si entre medias había un silencio,
     * el crossfade lo **cierra**. En eso consiste «encadenar», que es lo que
     * avisa el botón cuando no hay dos trozos que encadenar. Rechazar el hueco
     * dejaría al usuario sin manera de juntarlos nunca. */
    if (dur > a.dur * 0.5 || dur > b.dur * 0.5) {
      return { ok: false, motivo: txt("MONT_CRUCE_LARGO", "montaje.cruceLargo", "El crossfade no puede ser más que la mitad de los trozos.") };
    }
    var salida = [];
    for (var j = 0; j < frag.length; j++) {
      if (j === i) {
        /* Los dos trozos conservan TODO su audio. El crossfade no recorta
         * nada: lo único que hace es que el segundo empiece a sonar antes de
         * que termine el primero, mientras el primero se apaga.
         *
         * La versión anterior además corría el `ini` del segundo, lo que
         * descartaba 2 s de su audio: un crossfade de 2 s sobre un montaje de
         * 90 s lo dejaba en 86, cuando lo correcto es 88 (los 2 s de
         * solape, contados una sola vez). Perder audio en un crossfade es
         * especialmente grave porque nadie lo nota hasta que se busca. */
        salida.push(conVolYFundidos(a, { id: id("g"), fade_out: dur, solape: 0 }));
        /* `solape` significa «empiezo este trozo `solape` segundos antes de
         * que termine el anterior». Lo consume `posicionar`, que ya lo resta
         * del sitio donde toca. */
        salida.push(conVolYFundidos(b, { id: id("g"), fade_in: dur, solape: dur }));
        continue;
      }
      if (j === i + 1) continue;
      salida.push(clonarFragmento(frag[j]));
    }
    return { ok: true, fragmentos: salida };
  }

  function opRepetir(frag, d) {
    var i = n(d.indice, -1), veces = Math.round(n(d.veces, 2));
    if (i < 0 || i >= frag.length) return { ok: false, motivo: txt("MONT_REPETIR_NO", "montaje.repetirNoExiste", "El trozo a repetir no existe.") };
    if (veces < 1 || veces > 64) {
      return { ok: false, motivo: txt("MONT_REPETIR_RANGO", "montaje.repetirRango", "Las repeticiones van de 1 a 64.") };
    }
    var salida = [], j, k;
    for (j = 0; j < frag.length; j++) {
      salida.push(clonarFragmento(frag[j]));
      if (j === i) {
        for (k = 1; k < veces; k++) {
          salida.push(conVolYFundidos(frag[i], { id: id("g"), origen: "repetido" }));
        }
      }
    }
    return { ok: true, fragmentos: salida };
  }

  function opVolumen(frag, d) {
    var i = n(d.indice, -1), vol = n(d.volumen, 1);
    if (i < 0 || i >= frag.length) return { ok: false, motivo: txt("MONT_TROZO_NO", "montaje.trozoNoExiste", "El trozo no existe.") };
    if (vol < 0 || vol > 4) return { ok: false, motivo: txt("MONT_VOL_RANGO", "montaje.volumenRango", "El volumen va de 0 a 4.") };
    return { ok: true, fragmentos: cambiarEn(frag, i, { vol: vol }) };
  }

  /* ------------------------------------------------------------------
   * El registro de operaciones
   * ---------------------------------------------------------------- */

  var OPERACIONES = {
    cortar: opCortar,
    eliminar: opEliminar,
    silencio: opSilencio,
    duplicar: opDuplicar,
    mover: opMover,
    unir: opUnir,
    dividir: opDividir,
    fade: opFundido,
    cruce: opCruce,
    repetir: opRepetir,
    volumen: opVolumen
  };

  var NOMBRES = {
    cortar: "Cortar",
    eliminar: "Eliminar selección",
    silencio: "Insertar silencio",
    duplicar: T("mon.duplicar", "Duplicar fragmento"),
    mover: T("mon.mover", "Mover fragmento"),
    unir: "Unir fragmentos",
    dividir: T("mon.dividir", "Dividir fragmento"),
    fade: "Fundido",
    cruce: "Crossfade",
    repetir: T("mon.repetir", "Repetir fragmento"),
    volumen: "Volumen"
  };

  function aplicar(m, op) {
    var est = estado(m);
    var fn = OPERACIONES[op.tipo];
    if (!fn) {
      return { ok: false, motivo: txt("MONT_OP_DESC", "montaje.operacionDesconocida", T("mon.desconocida", {e: op.tipo}, "Operación desconocida: {e}"), { tipo: op.tipo }) };
    }
    var r = fn(est.fragmentos, op.datos || {});
    if (!r.ok) return r;
    posicionar(r.fragmentos);
    return r;
  }

  /* El estado DERIVADO: se calcula desde el original y las primeras `cursor`
   * operaciones del registro. Nunca se guarda: se recalcula. */
  function estado(m) {
    var frag = inicial(m);
    var avisos = [];
    var i;
    for (i = 0; i < m.cursor && i < m.log.length; i++) {
      var op = m.log[i];
      var fn = OPERACIONES[op.tipo];
      if (!fn) {
        avisos.push({ operacion: i, tipo: op.tipo,
                      motivo: txt("MONT_OP_RECONOCIDA", "montaje.operacionReconocida", "Esta operación ya no se reconoce; se ha saltado.") });
        continue;
      }
      var r = fn(fragmentosConPosiciones(frag), op.datos || {});
      if (!r.ok) {
        avisos.push({ operacion: i, tipo: op.tipo, motivo: r.motivo });
        continue;
      }
      if (r.aviso) avisos.push({ operacion: i, tipo: op.tipo, motivo: r.aviso });
      frag = posicionar(r.fragmentos).fragmentos;
    }
    var p = posicionar(fragmentosConPosiciones(frag));
    /* Se renumeran los identificadores UNA vez, al final. Es el único sitio
     * donde se hace, así que no importa que las operaciones intermedias
     * inventen los suyos: aquí quedan los definitivos, y son los mismos en
     * cada llamada mientras el historial no cambie. */
    for (var q = 0; q < p.fragmentos.length; q++) {
      p.fragmentos[q].id = idEstado(m.cursor, q);
    }
    return {
      fragmentos: p.fragmentos,
      duracion: p.duracion,
      avisos: avisos,
      operaciones: m.cursor
    };
  }

  /* `posicionar` ya está llamado dentro de estado(), pero las operaciones
   * necesitan las posiciones (para cortar y eliminar, que trabajan en tiempo
   * del MONTAJE). Esta es la única forma de garantizárselo. */
  function fragmentosConPosiciones(frag) {
    var copia = [];
    for (var i = 0; i < frag.length; i++) copia.push(clonarFragmento(frag[i]));
    posicionar(copia);
    return copia;
  }

  /* Añade una operación. Si el registro tenía operaciones deshechas, se
   * borran: eso es lo que significa «deshacer» en cualquier editor. */
  function anadir(m, tipo, datos) {
    var est = estado(m);
    var op = { id: id("op"), tipo: tipo, datos: datos || {},
               nombre: NOMBRES[tipo] || tipo, t: Date.now() };
    var r = aplicar(m, op);
    if (!r.ok) return r;
    if (m.log.length > m.cursor) m.log.length = m.cursor;
    m.log.push(op);
    m.cursor++;
    op.aviso = r.aviso || null;
    return { ok: true, operacion: op, estado: estado(m) };
  }

  function deshacer(m) {
    if (m.cursor <= 0) return { ok: false, motivo: txt("MONT_DESHACER", "montaje.nadaQueDeshacer", "No hay nada que deshacer.") };
    m.cursor--;
    return { ok: true, estado: estado(m) };
  }

  function rehacer(m) {
    if (m.cursor >= m.log.length) return { ok: false, motivo: txt("MONT_REHACER", "montaje.nadaQueRehacer", "No hay nada que rehacer.") };
    m.cursor++;
    return { ok: true, estado: estado(m) };
  }

  /* ------------------------------------------------------------------
   * Trozo en una posición: el pan de oro de la interfaz
   *
   * Devuelve el trozo y la posición DENTRO de él, o null. Va de atrás hacia
   * delante para que, si dos trozos coinciden en un punto (por ejemplo en el
   * 0 tras un corte), gane el último: es el que se oye.
   * ---------------------------------------------------------------- */
  function trozoEn(est, t) {
    var fs = est.fragmentos;
    for (var i = fs.length - 1; i >= 0; i--) {
      if (t >= fs[i].t0 - 0.0005 && t < fs[i].t0 + fs[i].dur) {
        var dentro = t - fs[i].t0;
        var proporcion = fs[i].dur > 0 ? dentro / fs[i].dur : 0;
        return {
          indice: i,
          trozo: fs[i],
          dentro: dentro,
          /* Dónde cae dentro del ORIGINAL. En un tramo de silencio no hay
           * «dentro»: se inventa un 0 y se marca, para que nadie lo use como
           * si fuera una posición real del original. */
          ini: fs[i].ini + (fs[i].silencioso ? 0 : dentro),
          proporcion: proporcion,
          silencioso: !!fs[i].silencioso
        };
      }
    }
    /* Justo al final del montaje. Solo justo: con una tolerancia generosa,
     * pedir el segundo 500 de un montaje de 80 devolvía el último trozo, que
     * es inventarse una posición. El cursor puede quedarse en el final, pero
     * lo que está más allá no existe. */
    if (fs.length && t >= est.duracion - 0.0005 && t <= est.duracion + 0.0005) {
      var ultimo = fs[fs.length - 1];
      return { indice: fs.length - 1, trozo: ultimo,
               dentro: ultimo.dur, ini: ultimo.fin, proporcion: 1,
               silencioso: !!ultimo.silencioso };
    }
    return null;
  }

  /* ------------------------------------------------------------------
   * Serialización
   * ---------------------------------------------------------------- */

  function serializar(m) {
    return {
      v: VERSION,
      fuente: { id: m.fuente.id, nombre: m.fuente.nombre, duracion: m.fuente.duracion },
      log: m.log.map(function (o) {
        return { id: o.id, tipo: o.tipo, datos: o.datos, nombre: o.nombre, t: o.t };
      }),
      cursor: m.cursor,
      config: JSON.parse(JSON.stringify(m.config || {}))
    };
  }

  /* Recuperar un montaje guardado. Un guardado de una versión anterior del
   * formato se sube con `cursor = log.length`: si no, el usuario vería un
   * montaje vacío y pensaría que se ha perdido el trabajo. */
  function deserializar(d) {
    if (!d || typeof d !== "object") return null;
    if (!d.fuente || !(d.fuente.duracion > 0)) return null;
    var m = {
      v: VERSION,
      valido: true,
      fuente: {
        id: d.fuente.id || id("f"),
        nombre: d.fuente.nombre || "audio",
        duracion: n(d.fuente.duracion)
      },
      log: Array.isArray(d.log) ? d.log.filter(function (o) {
        return o && typeof o.tipo === "string";
      }) : [],
      cursor: -1,
      config: d.config || { modo: "competicion", nombre: "Original" }
    };
    var guardado = typeof d.cursor === "number" ? d.cursor : m.log.length;
    m.cursor = Math.max(0, Math.min(guardado, m.log.length));
    return m;
  }

  function clonar(m) {
    return deserializar(serializar(m));
  }

  /* ------------------------------------------------------------------
   * Comparación entre montajes (para el punto 7)
   *
   * Compara dos montajes por lo que se PERCIBE, no por las operaciones: dos
   * montajes hechos con operaciones distintas pueden sonar igual, y eso es
   * lo que interesa saber.
   * ---------------------------------------------------------------- */
  function comparar(mA, mB) {
    var a = estado(mA), b = estado(mB);
    var dif = [];
    if (!igual(a.duracion, b.duracion, 0.01)) {
      dif.push({ tipo: "duracion", a: Math.round(a.duracion * 100) / 100,
                 b: Math.round(b.duracion * 100) / 100,
                 delta: Math.round((b.duracion - a.duracion) * 100) / 100 });
    }
    if (a.fragmentos.length !== b.fragmentos.length) {
      dif.push({ tipo: "trozos", a: a.fragmentos.length, b: b.fragmentos.length,
                 delta: b.fragmentos.length - a.fragmentos.length });
    }
    var cortesA = a.fragmentos.filter(function (f) { return !f.silencioso; }).length;
    var cortesB = b.fragmentos.filter(function (f) { return !f.silencioso; }).length;
    if (cortesA !== cortesB) {
      dif.push({ tipo: "cortes", a: cortesA, b: cortesB, delta: cortesB - cortesA });
    }
    var opsA = mA.cursor, opsB = mB.cursor;
    if (opsA !== opsB) {
      dif.push({ tipo: "operaciones", a: opsA, b: opsB, delta: opsB - opsA });
    }
    /* Punto por punto: dónde empieza cada trozo. Si un corte se ha movido
     * medio segundo, esta es la línea que lo delata. */
    var maxTrozos = Math.max(a.fragmentos.length, b.fragmentos.length);
    var movidos = 0, detalle = [];
    for (var i = 0; i < maxTrozos && i < 200; i++) {
      var fa = a.fragmentos[i], fb = b.fragmentos[i];
      if (!fa || !fb) { movidos++; continue; }
      if (!igual(fa.t0, fb.t0, 0.02) || !igual(fa.ini, fb.ini, 0.02)) {
        movidos++;
        if (detalle.length < 60) {
          detalle.push({ indice: i, t0a: Math.round(fa.t0 * 1000) / 1000,
                         t0b: Math.round(fb.t0 * 1000) / 1000,
                         inia: Math.round(fa.ini * 1000) / 1000,
                         inib: Math.round(fb.ini * 1000) / 1000 });
        }
      }
    }
    if (movidos) dif.push({ tipo: "posiciones", a: a.fragmentos.length,
                            b: b.fragmentos.length, delta: movidos,
                            muestra: detalle });
    return {
      iguales: dif.length === 0,
      diferencias: dif,
      duracionA: a.duracion, duracionB: b.duracion,
      fragmentosA: a.fragmentos.length, fragmentosB: b.fragmentos.length,
      cortesA: cortesA, cortesB: cortesB,
      operacionesA: opsA, operacionesB: opsB
    };
  }

  /* ------------------------------------------------------------------
   * Las zonas de fundido, para poder VERLAS
   *
   * El montaje ya sabía que había un fundido de 1,5 s aquí y un crossfade de
   * 2 s allí, pero nadie lo dibujaba: en pantalla salían dos rectángulos
   * seguidos y la rampa era invisible. Pintarla donde cae es lo que hace que
   * «hay un crossfade» deje de ser una frase del aviso y pase a ser algo que
   * se ve.
   *
   * Devuelve los tramos en TIEMPO DEL MONTAJE, ya recortados al trozo: aquí
   * no se decide nada, solo se traduce lo que el modelo ya tiene. Dibuja
   * quien dibuje.
   * ---------------------------------------------------------------- */
  function zonasVisibles(f) {
    var zonas = [];
    if (!f) return zonas;
    var t0 = Number(f.t0) || 0;
    var dur = Number(f.dur) || 0;
    if (!(dur > 0)) return zonas;
    var entrada = Number(f.fade_in) || 0;
    if (entrada > 0) {
      zonas.push({ tipo: "entrada", ini: t0, fin: t0 + Math.min(entrada, dur) });
    }
    var salida = Number(f.fade_out) || 0;
    if (salida > 0) {
      zonas.push({ tipo: "salida", fin: t0 + dur,
                   ini: t0 + Math.max(0, dur - Math.min(salida, dur)) });
    }
    var solape = Number(f.solape) || 0;
    if (solape > 0) {
      zonas.push({ tipo: "solape", ini: t0, fin: t0 + Math.min(solape, dur) });
    }
    return zonas;
  }

  /* ------------------------------------------------------------------
   * API
   * ---------------------------------------------------------------- */

  var API = {
    VERSION: VERSION,
    crear: crear,
    estado: estado,
    anadir: anadir,
    deshacer: deshacer,
    rehacer: rehacer,
    trozoEn: trozoEn,
    zonasVisibles: zonasVisibles,
    serializar: serializar,
    deserializar: deserializar,
    clonar: clonar,
    comparar: comparar,
    puedeDeshacer: function (m) { return m.cursor > 0; },
    puedeRehacer: function (m) { return m.cursor < m.log.length; },
    nombres: NOMBRES,
    tipos: Object.keys(OPERACIONES),
    /* Exportado para las pruebas, que necesitan construir estados imposibles
     * a propósito y comprobar que se rechazan con su motivo. */
    _internas: { posicionar: posicionar, inicial: inicial, OPERACIONES: OPERACIONES }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  } else {
    /* Se publica en MDS.motores, como todos los demás motores. Antes se
     * publicaba en `raiz.motores`, que es un sitio distinto, así que en el
     * navegador `MDS.motores.montaje` salía `undefined` mientras el fichero
     * «existía». Lopilloso justo con lo que más duele: un módulo que parece
     * cargado y no lo está, sin ningún error. */
    raiz.MDS = raiz.MDS || {};
    raiz.MDS.motores = raiz.MDS.motores || {};
    raiz.MDS.motores.montaje = API;
    raiz.motores = raiz.motores || {};
    raiz.motores.montaje = API;   /* además en el sitio viejo, por si algo lo busca ahí */
  }
})(typeof window !== "undefined" ? window : this);