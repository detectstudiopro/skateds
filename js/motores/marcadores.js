/* MusicDetectStudio — Marcadores.
 *
 * Un marcador es un instante con nombre. Suena simple, y no lo es, por una
 * razón: el mismo instante se puede describir de cuatro maneras y las cuatro
 * tienen que quedar de acuerdo.
 *
 *   01:23.420 en tiempo   →  83,420 s
 *   compás 42              →  dentro del compás 42
 *   beat 3                 →  el tercer pulso de ese compás
 *   original 01:23.420     →  dónde está en el MP3 de origen
 *
 * La regla que hay que respetar en todo el módulo:
 *
 *   EL TIEMPO ES LA VERDAD. EL BEAT Y EL COMPÁS SON DERIVADOS.
 *
 * Por eso se guarda el tiempo en segundos del ORIGINAL (no del montaje, que
 * cambia con cada edición), y el beat y el compás se recalculan cuando hace
 * falta. Si se guardara el beat y se moviera el tiempo sin recalcular,
 * acabarían diciendo cosas distintas del mismo instante, que es justo lo que
 * un coreógrafo nota en la pista y no sabe explicar.
 *
 * ---------------------------------------------------------------------------
 * POR QUÉ EL TIEMPO SE GUARDA EN EL ORIGINAL Y NO EN EL MONTAJE
 * ---------------------------------------------------------------------------
 *
 * Un marcador es una referencia («aquí empieza el giro»), no una posición en
 * un montaje. Los montajes cambian: se recorta, se duplica, se reordena. Si
 * el marcador guardara el tiempo del montaje, al deshacer un corte se
 * desplazaría, que es justo lo contrario de lo que tiene que pasar: la
 * música no se ha movido, ha cambiado el montaje que la reproduce.
 *
 * El módulo lleva, eso sí, el tiempo de montaje de cada marcador, que se
 * recalcula en cada cambio para poder dibujarlo sin tener que preguntar.
 */
"use strict";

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

  /* ------------------------------------------------------------------
   * Tipos de marcador
   *
   * No es decoración: cada tipo tiene una consecuencia. Un marcador
   * reglamentario puede acabar bloqueando una validación; uno de corte
   * puede acabar siendo un punto de corte real. Con un solo tipo genérico,
   * eso no se puede expresar.
   *
   * ---------------------------------------------------------------- */
  var TIPOS = {
    coreografico: { etiqueta: "Coreográfico", color: "#4c9aff", musically: true },
    musical:     { etiqueta: "Musical",     color: "#34c77b", musically: true },
    corte:       { etiqueta: "Corte",       color: "#f2994a", musically: true },
    seccion:     { etiqueta: "Sección",     color: "#9b51e0", musically: false },
    acento:      { etiqueta: "Acento",      color: "#eb5757", musically: true },
    reglamentario: { etiqueta: "Reglamentario", color: "#2d9cdb", musically: false }
  };

  var COLOR_POR_DEFECTO = "#8a94a6";

  function n(v, porDefecto) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (porDefecto === undefined ? 0 : porDefecto);
  }

  function redondear(x, d) {
    var f = Math.pow(10, d === undefined ? 3 : d);
    return Math.round(x * f) / f;
  }

  /* ------------------------------------------------------------------
   * Crear y validar
   * ---------------------------------------------------------------- */

  function crear(datos, duracionTotal) {
    var d = datos || {};
    var tipo = TIPOS[d.tipo] ? d.tipo : "musical";
    var m = {
      id: d.id || id(),
      t: redondear(n(d.t, 0)),
      tipo: tipo,
      etiqueta: (d.etiqueta || "").toString().slice(0, 120),
      comentario: (d.comentario || "").toString().slice(0, 2000),
      color: d.color || TIPOS[tipo].color,
      /* Lo que el reloj sitúa. Se rellena con `sincronizar`, no aquí: hace
       * falta el reloj, y en el momento de crear puede no existir todavía. */
      beat: null,
      beat_de_compas: null,
      compas: null,
      compas_tipo: null,
      bpm: null,
      /* Marca de si una persona lo ha movido a mano. Si no, un detector
       * podría recolocarlo sin avisar. */
      movido_manual: !!d.movido_manual
    };
    var problemas = validar(m, duracionTotal);
    if (problemas.length) {
      return { ok: false, motivo: problemas.join(" ") };
    }
    return { ok: true, marcador: m };
  }

  function validar(m, duracionTotal) {
    var p = [];
    if (!m || typeof m !== "object") return [txt("MARC_NO_ES", "marcador.noEsMarcador", "no es un marcador")];
    if (!(m.t >= 0)) p.push(txt("MARC_TIEMPO", "marcador.tiempoNegativo", "el tiempo tiene que ser 0 o más"));
    if (duracionTotal > 0 && m.t > duracionTotal + 0.05) {
      p.push(txt("MARC_DURACION", "marcador.fueraDuracion",
             T("marcador.enSegundo", "el marcador está en el segundo ") + m.t + " y el audio dura " +
             redondear(duracionTotal, 2), { t: m.t, duracion: redondear(duracionTotal, 2) }));
    }
    if (!TIPOS[m.tipo]) p.push(txt("MARC_TIPO", "comun.tipoDesconocido", "tipo desconocido: " + m.tipo, { tipo: m.tipo }));
    if (m.etiqueta && m.etiqueta.length > 120) p.push(txt("MARC_ETIQUETA", "marcador.etiquetaLarga", "la etiqueta es demasiado larga"));
    return p;
  }

  function id() {
    return "m" + Math.random().toString(36).slice(2, 9);
  }

  /* ------------------------------------------------------------------
   * El módulo del reloj
   *
   * `posicion()` y `tiempoDePulso()` son funciones del MÓDULO, no métodos de
   * un reloj concreto: el reloj es solo el dato. Por eso no se pueden pedir
   * como `reloj.posicion(...)`. Al principio se escribieron así y
   * `sincronizar` devolvía siempre nulos sin quejarse, que es la peor forma
   * de fallar: los marcadores se guardaban, se movían y no tenían ni un solo
   * dato musical, sin ningún error visible.
   *
   * ---------------------------------------------------------------- */
  function moduloReloj() {
    var raiz = typeof window !== "undefined" ? window : global;
    if (raiz.MDS && raiz.MDS.motores && raiz.MDS.motores.reloj) {
      return raiz.MDS.motores.reloj;
    }
    /* Segundo intento, para cuando el motor se ha cargado suelto y sin el
     * reloj en el mismo sitio. */
    if (raiz.motores && raiz.motores.reloj) return raiz.motores.reloj;
    try {
      return require("./reloj.js");
    } catch (e) {
      return null;
    }
  }

  /* ------------------------------------------------------------------
   * Sincronizar con el reloj
   *
   * Recalcula beat, compás y BPM a partir del tiempo. Es lo que se llama
   * después de mover un marcador, y también después de cambiar el tempo.
   * ---------------------------------------------------------------- */
  function sincronizar(m, reloj) {
    if (!m) return m;
    var R = moduloReloj();
    if (!R || typeof R.posicion !== "function" || !reloj) {
      m.beat = null; m.beat_de_compas = null; m.compas = null;
      m.compas_tipo = null; m.bpm = null;
      return m;
    }
    var p = R.posicion(reloj, m.t);
    m.beat = p.beat;
    m.beat_de_compas = p.beat_de_compas;
    m.compas = p.compas;
    m.compas_tipo = p.compas_tipo;
    m.bpm = p.bpm;
    return m;
  }

  /* Mover un marcador a un tiempo nuevo y recalcular su sitio musical.
   *
   * El orden importa: primero se mueve el tiempo, después se vuelve a leer
   * la posición musical. Si se hiciera al revés, el beat sería el del sitio
   * viejo. */
  function mover(m, t, reloj) {
    var problemas = validar({ t: n(t, -1), tipo: m.tipo, etiqueta: m.etiqueta }, 0);
    if (problemas.length) return { ok: false, motivo: problemas.join(" ") };
    m.t = redondear(n(t, m.t));
    m.movido_manual = true;
    sincronizar(m, reloj);
    return { ok: true, marcador: m };
  }

  /* ------------------------------------------------------------------
   * Ir a un sitio musical: el caso contrario
   *
   * Colocar un marcador «en el beat 3 del compás 42» es una petición
   * distinta de «colócalo en el segundo 83,4». Aquí se traduce con el reloj,
   * que es quien sabe dónde cae cada pulso.
   * ---------------------------------------------------------------- */
  function enMusical(reloj, comp, beat) {
    var R = moduloReloj();
    if (!R || typeof R.tiempoDePulso !== "function" || !reloj) {
      return { ok: false, motivo: txt("MARC_SIN_RELOJ", "marcador.sinReloj", "No hay reloj musical: no se puede calcular el tiempo.") };
    }
    var bar = Math.round(n(comp, 1));
    var pulsoEnBar = Math.round(n(beat, 0));
    if (bar < 1) return { ok: false, motivo: txt("MARC_COMPAS_CERO", "marcador.compasCero", "El compás 0 no existe: se empieza en el 1.") };

    /* Se recorre segmento por segmento contando cuántos compás aporta cada
     * uno. Con un solo tempo es un cálculo directo; con varios (un
     * accelerando, un ritardando) hay que llevarlos todos, porque el compás 42
     * puede caer dentro del segundo de los tres. */
    var segs = reloj.segmentos || [];
    var acumulado = 0, tBase = 0;
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (!sg.bpm) continue;
      var porCompas = R.pulsosPorCompas(sg.compas);
      if (!porCompas) {
        return { ok: false, motivo: txt("MARC_PULSOS", "marcador.pulsosDesconocidos",
          "El compás " + sg.compas +
          " todavía no se sabe cuántos pulsos tiene.", { compas: sg.compas }) };
      }
      var durSeg = Math.max(0, sg.t1 - sg.t0);
      var pulsosSeg = Math.floor(durSeg * sg.bpm / 60);
      var compasesSeg = Math.floor(pulsosSeg / porCompas);
      if (bar <= acumulado + compasesSeg) {
        var dentro = bar - acumulado - 1;              /* 0 desde el primero */
        if (pulsoEnBar < 0 || pulsoEnBar >= porCompas) {
          return { ok: false, motivo: txt("MARC_BEAT", "marcador.beatFueraCompas",
            "El beat " + pulsoEnBar +
            T("marcador.noExisteCompas", " no existe en un compás de ") + porCompas + " pulsos (van del 0 al " +
            (porCompas - 1) + ").", { beat: pulsoEnBar, pulsos: porCompas, ultimo: porCompas - 1 }) };
        }
        var pulsoGlobal = dentro * porCompas + pulsoEnBar;
        /* `tiempoDePulso` recibe el RELOJ como primer argumento, no el
         * índice del segmento: es una función del módulo, no un método.
         * Por eso el compás 42 daba «fuera de la música» siendo que
         * cabía de sobra. */
        var t = R.tiempoDePulso(reloj, i, pulsoGlobal);
        if (t === null || t === undefined) {
          return { ok: false, motivo: txt("MARC_FUERA", "marcador.compasFueraMusica", T("marcador.compasFuera", "El compás ") + bar + T("marcador.compasFuera2", " cae fuera de la música."), { compas: bar }) };
        }
        return { ok: true, t: redondear(t), segmento: i, pulso: pulsoGlobal };
      }
      acumulado += compasesSeg;
      tBase += durSeg;
    }
    return { ok: false, motivo: txt("MARC_MAS_ALLA", "marcador.compasMasAlla",
      T("marcador.compasMasAlla", "El compás ") + bar + T("marcador.compasMasAlla2", " está más allá de la música ") +
      "(" + acumulado + " compases).", { compas: bar, compases: acumulado }) };
  }

  /* ------------------------------------------------------------------
   * La lista completa
   * ---------------------------------------------------------------- */

  function lista() {
    return { v: 1, marcadores: [] };
  }

  function anadir(ls, m) {
    if (!ls || !Array.isArray(ls.marcadores)) {
      return { ok: false, motivo: txt("MARC_LISTA", "marcador.listaInvalida", "La lista de marcadores no es válida.") };
    }
    if (!m || !m.id) return { ok: false, motivo: txt("MARC_SIN_ID", "marcador.sinId", "El marcador no tiene identificador.") };
    for (var i = 0; i < ls.marcadores.length; i++) {
      if (ls.marcadores[i].id === m.id) {
        return { ok: false, motivo: txt("MARC_ID_DUP", "marcador.idRepetida", "Ya hay un marcador con ese identificador.") };
      }
    }
    ls.marcadores.push(m);
    ls.marcadores.sort(function (a, b) { return a.t - b.t; });
    return { ok: true, total: ls.marcadores.length };
  }

  function quitar(ls, idMarcador) {
    if (!ls || !Array.isArray(ls.marcadores)) return false;
    var antes = ls.marcadores.length;
    ls.marcadores = ls.marcadores.filter(function (m) {
      return m.id !== idMarcador;
    });
    return ls.marcadores.length !== antes;
  }

  function obtener(ls, idMarcador) {
    if (!ls || !Array.isArray(ls.marcadores)) return null;
    for (var i = 0; i < ls.marcadores.length; i++) {
      if (ls.marcadores[i].id === idMarcador) return ls.marcadores[i];
    }
    return null;
  }

  /* ------------------------------------------------------------------
   * Cambiar el tempo: hay que re-sincronizarlo TODO
   *
   * Es el punto donde se contradijo el estado musical durante tiempo. Si el
   * BPM pasa de 120 a 100, el marcador que estaba en el segundo 60 ya no
   * está en el beat 30: está en el 25. Sin recalcular, la línea de tiempo
   * dibujaba el beat viejo sobre el tempo nuevo y la cuenta de compases
   *acia un compás distinto al que se oía.
   *
   * ---------------------------------------------------------------- */
  function resincronizar(ls, reloj) {
    if (!ls || !Array.isArray(ls.marcadores)) return 0;
    var n2 = 0;
    for (var i = 0; i < ls.marcadores.length; i++) {
      var antes = ls.marcadores[i].beat;
      sincronizar(ls.marcadores[i], reloj);
      if (ls.marcadores[i].beat !== antes) n2++;
    }
    return n2;
  }

  /* ------------------------------------------------------------------
   * Consultas
   * ---------------------------------------------------------------- */

  function porRango(ls, desde, hasta) {
    if (!ls || !Array.isArray(ls.marcadores)) return [];
    return ls.marcadores.filter(function (m) {
      return m.t >= desde && m.t <= hasta;
    });
  }

  function porTipo(ls, tipo) {
    if (!ls || !Array.isArray(ls.marcadores)) return [];
    return ls.marcadores.filter(function (m) { return m.tipo === tipo; });
  }

  function entre(ls, t) {
    /* El marcador inmediatamente anterior. Sirve para «¿desde cuándo?» y
     * para colocar el siguiente automáticamente. */
    var r = null;
    for (var i = 0; i < (ls ? ls.marcadores.length : 0); i++) {
      if (ls.marcadores[i].t <= t && (!r || ls.marcadores[i].t > r.t)) {
        r = ls.marcadores[i];
      }
    }
    return r;
  }

  /* ------------------------------------------------------------------
   * Serialización
   * ---------------------------------------------------------------- */

  function serializar(ls) {
    return {
      v: ls.v,
      marcadores: ls.marcadores.map(function (m) {
        return {
          id: m.id, t: m.t, tipo: m.tipo, etiqueta: m.etiqueta,
          comentario: m.comentario, color: m.color,
          movido_manual: !!m.movido_manual
        };
      })
    };
  }

  /* Al recuperar NO se guardan beat ni compás: se vuelven a calcular. Motivo:
   * son datos DERIVADOS. Guardarlos y no recalcularlos es exactamente el
   * error que este módulo existe para evitar, y guardar el derivado al menos
   * hace que la corrupción se note pronto. */
  function deserializar(d) {
    if (!d || !Array.isArray(d.marcadores)) return lista();
    return {
      v: d.v || 1,
      marcadores: d.marcadores.filter(function (m) {
        return m && isFinite(parseFloat(m.t)) && isFinite(parseFloat(m.t)) &&
               parseFloat(m.t) >= 0;
      }).map(function (m) {
        var r = crear({
          id: m.id, t: m.t, tipo: m.tipo, etiqueta: m.etiqueta,
          comentario: m.comentario, color: m.color,
          movido_manual: m.movido_manual
        });
        return r.ok ? r.marcador : null;
      }).filter(Boolean).sort(function (a, b) { return a.t - b.t; })
    };
  }

  /* ------------------------------------------------------------------
   * API
   * ---------------------------------------------------------------- */

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.marcadores = {
    TIPOS: TIPOS,
    COLOR_POR_DEFECTO: COLOR_POR_DEFECTO,
    crear: crear,
    validar: validar,
    lista: lista,
    anadir: anadir,
    quitar: quitar,
    obtener: obtener,
    mover: mover,
    sincronizar: sincronizar,
    resincronizar: resincronizar,
    enMusical: enMusical,
    porRango: porRango,
    porTipo: porTipo,
    entre: entre,
    serializar: serializar,
    deserializar: deserializar,
    /* Para las pruebas: se pueden fabricar marcadores imposibles. */
    _internas: { redondear: redondear }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.marcadores;
  }
})(typeof window !== "undefined" ? window : this);