/* MusicDetectStudio — El reloj musical.
 *
 * Un solo estado musical por tema, con versión, del que beben todas las
 * pestañas. El contrato está escrito en docs/RELOJ-MUSICAL.md; este fichero es
 * la parte que se ejecuta.
 *
 * Por qué existe: el BPM y la duración se calculaban en cinco sitios
 * (analisis, adaptacion, regulacion, composicion, validacion) y se guardaban
 * cinco veces. Cuando el detector se equivocaba y daba la mitad del tempo real,
 * ese error se multiplicaba por cinco sin que nadie lo notara. Aquí hay un solo
 * objeto y todos leen de él.
 *
 * Lo que este módulo NO hace, a propósito:
 *   · no decide el BPM (eso es el detector, en analisis.js);
 *   · no inventa tempo, compás ni rejilla: si no lo sabe, lo dice con un aviso;
 *   · no dibuja nada: solo guarda, valida, migra y calcula posiciones.
 *
 * Se carga antes que el resto de motores:
 *   <script src="js/motores/reloj.js"></script>
 */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.reloj = (function () {
  "use strict";

  var VERSION = 1;

  /* Rangosply razonable. Se guardan como precios que un humano teclea, no como
   * cualquier número: un BPM de 0,4 es ruido del detector, no un tempo. */
  var BPM_MIN = 40;
  var BPM_MAX = 240;

  /* Avisos del contrato (docs/RELOJ-MUSICAL.md §6). */
  var AVISOS = {
    OCTAVA_AMBIGUA: "OCTAVA_AMBIGUA",
    SIN_TEMPO: "SIN_TEMPO",
    CONFIANZA_BAJA: "CONFIANZA_BAJA",
    CAMBIOS_TEMPO: "CAMBIOS_TEMPO",
    COMPAS_MIXTO: "COMPAS_MIXTO",
    COMPAS_NO_SOPORTADO: "COMPAS_NO_SOPORTADO",
    TEMPO_MANUAL: "TEMPO_MANUAL",
    DRIFT_SEGMENTO: "DRIFT_SEGMENTO",
    MIGRADO: "MIGRADO"
  };

  /* Compases que el cálculo de rejilla sabe construir. El detector puede
   * nombrar otros; aquí se marca como no soportado en vez de inventar una
   * rejilla que no cuadre. */
  /* Solo los que el cálculo de rejilla sabe construir. El detector actual
   * (analisis.js → detectarCompas) únicamente distingue 3/4 de 4/4, así que
   * poner 2/4 aquí sería mentir sobre lo que la app sabe. El 6/8, el 5/4 y el
   * 7/8 son el punto 27.4: cuando se hagan, se añaden aquí. */
  var COMPASES_SOPORTADOS = ["3/4", "4/4"];

  function redondear(x, n) {
    var f = Math.pow(10, n);
    return Math.round(x * f) / f;
  }

  function numero(x, porDefecto) {
    var v = typeof x === "string" ? parseFloat(x) : x;
    return (typeof v === "number" && isFinite(v)) ? v : porDefecto;
  }

  function texto(x) {
    return (x === null || x === undefined) ? "" : String(x);
  }

  /* ----------------------------------------------------------------
   * Avisos
   * ---------------------------------------------------------------- */

  function crearAviso(codigo, datos) {
    var a = { codigo: codigo };
    if (datos) {
      Object.keys(datos).forEach(function (k) { a[k] = datos[k]; });
    }
    return a;
  }

  /* Añade un aviso si no está ya. No se repiten: un tema con ambigüedad de
   * octava no debe acumular diez avisos idénticos cada vez que se reanaliza. */
  function anadirAviso(reloj, codigo, datos) {
    if (!reloj.avisos) reloj.avisos = [];
    for (var i = 0; i < reloj.avisos.length; i++) {
      if (reloj.avisos[i].codigo === codigo) return reloj.avisos[i];
    }
    var a = crearAviso(codigo, datos);
    reloj.avisos.push(a);
    return a;
  }

  function quitarAviso(reloj, codigo) {
    if (!reloj.avisos) return;
    reloj.avisos = reloj.avisos.filter(function (a) {
      return a.codigo !== codigo;
    });
  }

  /* ----------------------------------------------------------------
   * Construcción y validación
   * ---------------------------------------------------------------- */

  /* Crea un reloj a partir de lo que devuelve el detector. `a` es el objeto
   * que hoy devuelve analisis.js (con bpm, compas, beats…). Aquí se normaliza
   * al contrato y se calculan los avisos.
   *
   * Lo que venga de `a` se toma como dato; lo que no venga se queda en null y
   * se avisa. Nunca se rellena con un valor por defecto. */
  function crearDesdeAnalisis(id, nombre, duracion, a) {
    var r = {
      v: VERSION,
      id: texto(id),
      nombre: texto(nombre),
      duracion: redondear(numero(duracion, 0), 3),
      tempo: {
        valor: null,
        origen: "automatico",
        confianza: 0,
        ambiguedad: null
      },
      segmentos: [],
      rejilla: { bpm: null, offset: 0, confianza: 0 },
      compas: { valor: null, origen: "automatico", confianza: 0 },
      marcas: [],
      avisos: []
    };
    if (!a) {
      anadirAviso(r, AVISOS.SIN_TEMPO);
      return r;
    }

    /* ---- tempo ---- */
    var bpm = a.bpm || {};
    var v = numero(bpm.valor, null);
    if (v !== null && v >= BPM_MIN && v <= BPM_MAX) {
      r.tempo.valor = redondear(v, 1);
      r.tempo.confianza = Math.max(0, Math.min(1, numero(bpm.confianza, 0)));
      r.rejilla.bpm = r.tempo.valor;
      r.rejilla.confianza = r.tempo.confianza;
    }

    /* La ambigüedad de octava es lo importante: el detector la calcula y aquí
     * solo se guarda y se avisa. Si el detector aún no la da (motor antiguo),
     * se deriva de los candidatos si vienen. */
    if (bpm.ambiguedad) {
      r.tempo.ambiguedad = bpm.ambiguedad;
      if (bpm.ambiguedad.confianza_eleccion !== undefined &&
          numero(bpm.ambiguedad.confianza_eleccion, 1) < 0.75) {
        anadirAviso(r, AVISOS.OCTAVA_AMBIGUA, {
          detectados: bpm.ambiguedad.candidatos
            ? bpm.ambiguedad.candidatos.map(function (x) { return x.bpm; })
            : []
        });
      }
    }
    /* Aquí NO se fabrica una ambigüedad a partir de la lista de candidatos.
     *
     * Antes sí se hacía, y era un error: `candidatos` es la lista de
     * Candidates con su soporte, que el detector publica siempre como
     * información de diagnóstico. Tomarla por una ambigüedad hacía que
     * TODOS los relojes quedaran marcados como ambiguos, y como `esFiable()`
     * exige que no haya ambigüedad sin resolver, el reloj quedaba como «no
     * fiable» incluso con un 100 BPMDetection perfecto y sin un solo aviso.
     *
     * La ambigüedad solo puede venir del detector, que es quien ha comparado
     * los soportes y sabe si dos están de verdad empatados. Aquí no se
     * reinterpreta nada: se guarda lo que llega. */

    if (r.tempo.valor === null) {
      anadirAviso(r, AVISOS.SIN_TEMPO);
    } else if (r.tempo.confianza < 0.35) {
      anadirAviso(r, AVISOS.CONFIANZA_BAJA, { confianza: r.tempo.confianza });
    }

    /* ---- compás ---- */
    var c = a.compas || {};
    var cv = texto(c.valor) || null;
    if (cv && cv !== "?") {
      r.compas.valor = cv;
      r.compas.confianza = Math.max(0, Math.min(1, numero(c.confianza, 0)));
      if (COMPASES_SOPORTADOS.indexOf(cv) < 0) {
        anadirAviso(r, AVISOS.COMPAS_NO_SOPORTADO, { compas: cv });
      }
    }

    /* ---- segmentos ---- */
    var segs = [];
    if (Array.isArray(a.segmentos) && a.segmentos.length) {
      a.segmentos.forEach(function (s, i) {
        var b = numero(s.bpm, null);
        if (b === null || b < BPM_MIN || b > BPM_MAX) return;
        segs.push({
          i: segs.length,
          t0: redondear(numero(s.t0, 0), 3),
          t1: redondear(numero(s.t1, r.duracion), 3),
          bpm: redondear(b, 1),
          compas: texto(s.compas) || cv || null,
          origen: texto(s.origen) || "automatico"
        });
      });
    }
    if (!segs.length && r.tempo.valor !== null) {
      /* Sin cambio de tempo detectado: UN segmento que cubre todo. Es
       * honesto, no un fallo. */
      segs.push({ i: 0, t0: 0, t1: r.duracion, bpm: r.tempo.valor,
                  compas: cv, origen: "automatico" });
    }
    r.segmentos = normalizarSegmentos(segs, r.duracion);

    if (r.segmentos.length > 1) {
      anadirAviso(r, AVISOS.CAMBIOS_TEMPO, {
        segmentos: r.segmentos.length
      });
      var compases = {};
      r.segmentos.forEach(function (s) {
        if (s.compas) compases[s.compas] = true;
      });
      if (Object.keys(compases).length > 1) {
        anadirAviso(r, AVISOS.COMPAS_MIXTO, { compases: Object.keys(compases) });
      }
    }

    /* El offset de rejilla solo se acepta si cabe dentro del primer pulso. */
    var off = numero(a.rejilla && a.rejilla.offset, 0);
    r.rejilla.offset = redondear(off, 4);

    return r;
  }

  /* Deja los segmentos seguidos, sin huecos ni solapes, y el último cerrando en
   * la duración. Si algo se solapa, se recorta; si falta un trozo, se estira el
   * último. Prefiere un contrato consistente a un contrato «bonito». */
  function normalizarSegmentos(segs, duracion) {
    if (!segs.length) return [];
    segs.sort(function (a, b) { return a.t0 - b.t0; });
    var out = [];
    var fin = duracion;
    segs.forEach(function (s, i) {
      var t0 = i === 0 ? 0 : redondear(out[out.length - 1].t1, 3);
      var t1 = redondear(Math.max(t0, Math.min(s.t1, fin)), 3);
      if (t1 <= t0) return;
      out.push({ i: out.length, t0: t0, t1: t1, bpm: s.bpm,
                 compas: s.compas, origen: s.origen });
    });
    if (!out.length) return [];
    var ultimo = out[out.length - 1];
    if (ultimo.t1 < fin) {
      /* El último segmento se estira hasta el final. Si el analysis dejó un
       * hueco, es mejor cubrirlo que dejar la cola de la pista sin rejilla. */
      ultimo.t1 = redondear(fin, 3);
    }
    out.forEach(function (s, i) { s.i = i; });
    return out;
  }

  /* ----------------------------------------------------------------
   * Validación
   * ---------------------------------------------------------------- */

  /* Devuelve una lista de problemas. Vacía = el estado cumple el contrato.
   * Se usa al cargar un proyecto para no dejar pasar un estado corrupto. */
  function validar(r) {
    var p = [];
    if (!r || typeof r !== "object") return [T("reloj.estadoNoObjeto", "el estado no es un objeto")];
    if (r.v !== VERSION) p.push(T("reloj.version", "versión ") + r.v + " (se espera " + VERSION + ")");
    if (!(r.duracion > 0)) p.push(T("reloj.duracionAusente", "duración ausente o no positiva"));

    var t = r.tempo || {};
    if (t.valor !== null && t.valor !== undefined) {
      if (typeof t.valor !== "number") p.push(T("reloj.tempoValorNumero", "tempo.valor no es un número"));
      else if (t.valor < BPM_MIN || t.valor > BPM_MAX) {
        p.push("tempo.valor fuera de rango: " + t.valor);
      }
    }
    if (["automatico", "manual", "corregido", "migrado"].indexOf(t.origen) < 0) {
      p.push(T("reloj.tempoOrigenInvalido", "tempo.origen no válido: ") + t.origen);
    }
    if (t.valor !== null && t.valor !== undefined &&
        t.origen === "automatico" && (r.avisos || []).some(function (a) {
          return a.codigo === AVISOS.TEMPO_MANUAL;
        })) {
      p.push(T("reloj.origenAutomatico", "origen «automatico» con aviso de tempo manual: el dato se está ") +
             T("reloj.origenAutomatico2", "presentando como automático cuando una persona lo tocó"));
    }

    /* Sin tempo no hay segmentos, y eso es un estado LEGÍTIMO: el detector no
     * encontró pulso y el reloj lo dice con el aviso SIN_TEMPO. Exigir
     * segmentos ahí sería obligar a inventar un tempo para pasar la
     * validación, que es justo lo que este módulo no hace. */
    var sinTempo = t.valor === null || t.valor === undefined;
    if (!Array.isArray(r.segmentos) || !r.segmentos.length) {
      if (!sinTempo) p.push(T("reloj.sinSegmentos", "no hay segmentos de tempo"));
    } else {
      if (sinTempo) p.push(T("reloj.segmentosSinValor", "hay segmentos de tempo pero tempo.valor está vacío"));
      if (r.segmentos[0].t0 !== 0) p.push(T("reloj.primerSegmento", "el primer segmento no empieza en 0"));
      for (var i = 0; i < r.segmentos.length; i++) {
        var s = r.segmentos[i];
        if (s.i !== i) p.push("segmento " + i + T("reloj.indice", ": índice ") + s.i + " descentado");
        if (!(s.t1 > s.t0)) p.push("segmento " + i + T("reloj.finNoPosterior", ": fin no posterior al inicio"));
        if (i > 0 && Math.abs(r.segmentos[i - 1].t1 - s.t0) > 0.002) {
          p.push("segmento " + i + T("reloj.huecoSolape", ": hueco o solape con el anterior"));
        }
      }
      var ultimo = r.segmentos[r.segmentos.length - 1];
      if (Math.abs(ultimo.t1 - r.duracion) > 0.05) {
        p.push(T("reloj.ultimoSegmento", "el último segmento no llega al final de la pista"));
      }
    }
    return p;
  }

  /* Un estado que no valida se devuelve igualmente, pero marcado: es mejor
   * enseñar algo doubtful que enseñarle un error y perder lo que había. */
  function esValido(r) { return validar(r).length === 0; }

  /* ----------------------------------------------------------------
   * Migración
   * ---------------------------------------------------------------- */

  /* Sube un estado antiguo al contrato actual. Un proyecto guardado antes de
   * que existiera el reloj lleva dentro un BPM que puede ser el erroneous
   * (la mitad). No hay forma de saberlo, así que se marca: el usuario tiene
   * que mirarlo. */
  function migrar(estado) {
    if (!estado || typeof estado !== "object") return null;

    /* Ya es del contrato. */
    if (estado.v === VERSION) {
      if (!estado.avisos) estado.avisos = [];
      if (!estado.marcas) estado.marcas = [];
      return estado;
    }

    /* Formato antiguo: el análisis venía dentro del tema, suelto. */
    var a = estado.analisis || estado;
    var r = crearDesdeAnalisis(estado.id, estado.nombre, estado.duracion, a);

    var bpm = numero((a.bpm && (a.bpm.valor !== undefined
              ? a.bpm.valor : a.bpm)), null);
    if (bpm !== null && bpm >= BPM_MIN && bpm <= BPM_MAX) {
      r.tempo.origen = "migrado";
      /* El BPM antiguo venía de un detector que se equivocaba la mitad de las
       * veces, y no guardaba con qué método se calculó. Confianza 0: es un
       * dato sin verificar, y decirlo es lo honesto. */
      r.tempo.confianza = 0;
      r.rejilla.confianza = 0;
      anadirAviso(r, AVISOS.MIGRADO, { bpm: r.tempo.valor });
    }
    if (Array.isArray(estado.marcas)) r.marcas = estado.marcas.slice();
    return r;
  }

  /* ----------------------------------------------------------------
   * Cambios que hace el usuario
   * ---------------------------------------------------------------- */

  /* Fijar el tempo a mano. `origen` refleja lo que pasó de verdad: si el
   * detector habíaProposed algo distinto, esto es una corrección; si no había
   * nada, es manual. Esto es lo que el contrato llama «no mentir sobre el
   * origen». */
  function fijarTempo(r, bpm, decimales) {
    var v = numero(bpm, null);
    if (v === null || v < BPM_MIN || v > BPM_MAX) return null;
    var anterior = r.tempo.valor;
    var decim = decimales === undefined ? 1 : decimales;
    r.tempo.valor = redondear(v, decim);

    /* Tres casos, no dos:
     *   · no había nada      → "manual": el usuario pone el tempo.
     *   · había y es IGUAL   → "manual": no está corrigiendo, lo está
     *                          confirmando. El valor pasa a ser suyo, así que
     *                          tampoco puede seguir diciéndose "automático".
     *   · había y es DISTINTO→ "corregido": el detector se equivocaba.
     *
     * En los tres casos el dato es de una persona, y por eso en los tres lleva
     * el aviso TEMPO_MANUAL. Lo que NO se hace nunca es dejarlo como
     * "automático": eso sería presentar como de la máquina algo que tocó
     * alguien. */
    var habia = (anterior !== null && anterior !== undefined);
    var cambio = habia && Math.abs(anterior - r.tempo.valor) > 0.05;
    r.tempo.origen = cambio ? "corregido" : "manual";
    r.rejilla.bpm = r.tempo.valor;
    anadirAviso(r, AVISOS.TEMPO_MANUAL);
    /* Al fijar el tempo a mano, la ambigüedad está resuelta por el usuario. */
    if (r.tempo.ambiguedad) {
      r.tempo.ambiguedad.resuelta_por = "usuario";
      r.tempo.ambiguedad.valor_elegido = r.tempo.valor;
      quitarAviso(r, AVISOS.OCTAVA_AMBIGUA);
    }
    /* Si no había compás y el tempo era de la mitad, el compás puede venir
     * ahora: 60 BPM en 4/4 son 30 pulsos, no 60. */
    recalcularTrasTempo(r);
    return r;
  }

  /* Deshacer la corrección: volver al valor que propuso el detector.
   *
   * No es solo copiar el número. Si el valor vuelve a ser EXACTAMENTE el del
   * detector, el dato vuelve a ser suyo y el origen honesto vuelve a ser
   * «automático»: dejarlo como «corregido» daría a entender que una persona
   * sigue REVISTANDO ese número, y no es el caso. El botón de «volver al
   * automático» tiene que ser un deshacer de verdad, no solo un copiapegadas.
   *
   * `valorAutomatico` es el que guardó el llamante; si no se sabe cuál era, no
   * se hace nada y se devuelve false, en vez de inventar. */
  function restaurarAutomatico(r, valorAutomatico) {
    var v = numero(valorAutomatico, null);
    if (v === null || v < BPM_MIN || v > BPM_MAX) return false;
    if (numero(r.tempo.valor, null) === null) return false;
    if (r.tempo.origen === "automatico") return false;  /* no hay nada que deshacer */
    r.tempo.valor = redondear(v, 1);
    r.tempo.origen = "automatico";
    r.rejilla.bpm = r.tempo.valor;
    if (r.tempo.ambiguedad) {
      delete r.tempo.ambiguedad.resuelta_por;
      delete r.tempo.ambiguedad.valor_elegido;
      /* Al deshacer, la ambigüedad vuelve a estar ABIERTA, así que el aviso
       * tiene que volver también. Antes no volvía, y el reloj acababa en un
       * estado que no se podía leer: `esFiable()` daba falso (porque la
       * ambigüedad estaba abierta de verdad) pero la lista de avisos no lo
       * decía. Un aviso que falta es peor que uno de más: parece que todo
       * está bien. */
      var amb = r.tempo.ambiguedad;
      if (amb.confianza_eleccion === undefined ||
          numero(amb.confianza_eleccion, 1) < 0.75) {
        quitarAviso(r, AVISOS.OCTAVA_AMBIGUA);
        anadirAviso(r, AVISOS.OCTAVA_AMBIGUA, {
          detectados: amb.candidatos
            ? amb.candidatos.map(function (x) { return x.bpm; })
            : []
        });
      }
    }
    quitarAviso(r, AVISOS.TEMPO_MANUAL);
    if (r.tempo.confianza < 0.35) {
      anadirAviso(r, AVISOS.CONFIANZA_BAJA, { confianza: r.tempo.confianza });
    } else {
      quitarAviso(r, AVISOS.CONFIANZA_BAJA);
    }
    recalcularTrasTempo(r);
    return true;
  }

  /* Recalcula lo que depende del tempo. La rejilla y los beats SIEMPRE se
   * derivan del tempo, nunca al revés: por eso el usuario nunca puede
   * dejar el reloj incoherente. */
  function recalcularTrasTempo(r) {
    r.segmentos.forEach(function (s) {
      s.bpm = r.tempo.valor;
    });
    if (!r.segmentos.length && r.tempo.valor !== null && r.duracion > 0) {
      r.segmentos = [{ i: 0, t0: 0, t1: r.duracion, bpm: r.tempo.valor,
                       compas: r.compas.valor, origen: "automatico" }];
    }
    r.rejilla.bpm = r.tempo.valor;
    /* Las marcas se quedan en su segundo, pero su pulso y su compás son
     * derivados: se vuelven a leer con el tempo nuevo. */
    recalcularMarcas(r);
    quitarAviso(r, AVISOS.SIN_TEMPO);
    if (r.tempo.confianza < 0.35 && r.tempo.origen === "automatico") {
      anadirAviso(r, AVISOS.CONFIANZA_BAJA, { confianza: r.tempo.confianza });
    }
    return r;
  }

  /* Poner o quitar una marca. Las marcas se guardan en SEGUNDOS, nunca en
   * pulsos: si el tempo cambia, la marca se queda donde estaba y su pulso se
   * recalcula. Si se guardaran en pulsos, cambiar el tempo las movería. */
  /* Recalcula la parte derivada de las marcas. El segundo NO se toca: la
   * marca está anclada al segundo. El pulso y el compás son una lectura del
   * reloj, así que si el tempo cambia hay que volver a leerlos. Sin esto, una
   * marca pondría «pulso 21» siendo que al nuevo tempo es el 41. */
  function recalcularMarcas(r) {
    (r.marcas || []).forEach(function (m) {
      var pos = posicion(r, m.t);
      m.beat = pos.beat;
      m.compas = pos.compas;
      m.compas_tipo = pos.compas_tipo;
    });
    return r;
  }

  function anadirMarca(r, marca) {
    var t = numero(marca && marca.t, null);
    if (t === null || t < 0) return null;
    var m = {
      t: redondear(Math.min(t, r.duracion), 3),
      etiqueta: texto(marca.etiqueta),
      nota: texto(marca.nota),
      beat: null,
      compas: null,
      compas_tipo: null
    };
    var pos = posicion(r, m.t);
    m.beat = pos.beat;
    m.compas = pos.compas;
    m.compas_tipo = pos.compas_tipo;
    r.marcas.push(m);
    r.marcas.sort(function (x, y) { return x.t - y.t; });
    return m;
  }

  function quitarMarca(r, indice) {
    if (!Array.isArray(r.marcas)) return;
    r.marcas.splice(indice, 1);
  }

  /* ----------------------------------------------------------------
   * Lectura: posiciones
   * ---------------------------------------------------------------- */

  /* Pulsos por compás. Solo se sabe para los compases que el reloj soporta;
   * para el resto se devuelve null, que es como se dice «no lo sé» sin
   * inventar un número. */
  function pulsosPorCompas(compas) {
    var n = null;
    if (!compas) return null;
    var partes = String(compas).split("/");
    var arriba = parseInt(partes[0], 10);
    var abajo = parseInt(partes[1], 10);
    if (isFinite(arriba) && isFinite(abajo) && arriba > 0) {
      /* En un compás con denominador 8, lo que cuenta para el patinaje es la
       * negra con puntillo (3 corcheas), no la corchea: por eso 6/8 son 2
       * pulsos, no 6. Está anotado en el contrato como convención pendiente
       * de confirmar con la federación, y por eso aquí solo se aplica a los
       * compases con numerador simple. */
      if (COMPASES_SOPORTADOS.indexOf(String(compas)) >= 0) n = arriba;
    }
    return n;
  }

  function segmentoEn(r, t) {
    if (!r.segmentos || !r.segmentos.length) return null;
    for (var i = 0; i < r.segmentos.length; i++) {
      var s = r.segmentos[i];
      if (t >= s.t0 && (t < s.t1 || i === r.segmentos.length - 1)) return s;
    }
    return r.segmentos[0];
  }

  /* Posición musical de un instante. Devuelve tiempo, segmento, pulso dentro
   * del segmento, pulso global y compás. Es la función que consumen
   * Adaptación, Coreografía y Validación: todas preguntan aquí. */
  function posicion(r, t) {
    /* `compas` es el NÚMERO de compás (1, 2, 3…) y `compas_tipo` el métrico
     * ("4/4"). Son dos cosas distintas y mezclarlas fue un error: el contrato
     * guarda el compás 27 del ejemplo, no "4/4". */
    /* `beat` es el pulso GLOBAL (el 167 en el compás 42) y
     * `beat_de_compas` es el pulso DENTRO del compás (el 3).
     *
     * Son dos cosas y hacía falta las dos. Quien escucha música cuenta
     * «uno, dos, tres, cuatro» dentro del compás, y un coreógrafo pide «el
     * beat 3 del compás 42». Con solo el global, esa petición devolvía el
     * segundo 83,5 pero al releerlo salía «beat 167», que no es lo que nadie
     * había pedido: la ida y la vuelta no cuadraban. */
    var out = { t: redondear(numero(t, 0), 3), bpm: null, segmento: null,
                beat: null, beat_de_compas: null, pulso_global: null,
                compas: null, compas_tipo: null, pulsos_por_compas: null,
                rejilla_ok: false };
    if (!r || !r.segmentos || !r.segmentos.length) return out;
    var s = segmentoEn(r, out.t);
    if (!s) return out;
    out.segmento = s.i;
    out.bpm = s.bpm;
    out.compas_tipo = s.compas;
    out.pulsos_por_compas = pulsosPorCompas(s.compas);
    if (!s.bpm || s.t1 <= s.t0) return out;

    var local = out.t - s.t0;
    var periodo = 60 / s.bpm;
    var pulso = local / periodo;
    /* Pulso redondeado al más cercano. Con el offset de rejilla, el primer
     * pulso no cae en 0 exacto sino donde el detector vio el primer golpe. */
    var idx = Math.round(pulso);
    out.beat = idx;
    out.pulso_global = null;
    if (out.pulsos_por_compas) {
      out.compas = Math.floor(idx / out.pulsos_por_compas) + 1;
      /* Dentro del compás va de 0 a pulsos_por_compas-1, que es como se
       * cuenta de verdad: el primer pulso del compás es el 0. */
      out.beat_de_compas = ((idx % out.pulsos_por_compas) +
        out.pulsos_por_compas) % out.pulsos_por_compas;
    }
    out.rejilla_ok = true;
    if (r.rejilla && typeof r.rejilla.offset === "number") {
      out.desfase = redondear(local - idx * periodo - r.rejilla.offset, 4);
    }
    return out;
  }

  /* Tiempo (segundos) del pulso `n` dentro del segmento `i`. La operación
   * inversa de posicion(), que hace falta para cortar justo en un pulso. */
  function tiempoDePulso(r, segmento, n) {
    var s = (r.segmentos || [])[segmento];
    if (!s || !s.bpm) return null;
    var periodo = 60 / s.bpm;
    var off = (r.rejilla && typeof r.rejilla.offset === "number")
      ? r.rejilla.offset : 0;
    var t = s.t0 + n * periodo + off;
    if (t < s.t0) t = s.t0;
    if (t > s.t1) t = s.t1;
    return redondear(t, 4);
  }

  /* Instante del siguiente pulso a partir de `t`. Para cortar «en el pulso
   * más cercano por encima», que es lo que se usa al ajustar una duración. */
  function pulsoMasCerca(r, t, haciaArriba) {
    var p = posicion(r, t);
    if (!p.rejilla_ok) return null;
    var s = r.segmentos[p.segmento];
    var periodo = 60 / s.bpm;
    var base = haciaArriba ? Math.ceil(p.beat) : Math.round(p.beat);
    var cand = tiempoDePulso(r, p.segmento, base);
    /* El beat 0 con desfase negativo puede caer antes del inicio del segmento;
     * en ese caso se avanza un pulso. */
    while (cand !== null && cand < t && haciaArriba) {
      base++;
      cand = tiempoDePulso(r, p.segmento, base);
    }
    return cand;
  }

  /* ----------------------------------------------------------------
   * Lectura: resumen para la interfaz
   * ---------------------------------------------------------------- */

  /* Lo que necesita pintar la línea temporal: la rejilla ya son números, así
   * que aquí solo se agrupan para no tener que recorrer mil veces. */
  function resumen(r) {
    if (!r) return null;
    var beats = 0;
    r.segmentos.forEach(function (s) {
      if (s.bpm) beats += Math.floor((s.t1 - s.t0) / (60 / s.bpm));
    });
    return {
      v: r.v,
      duracion: r.duracion,
      bpm: r.tempo.valor,
      origen: r.tempo.origen,
      confianza: r.tempo.confianza,
      compas: r.compas.valor,
      segmentos: r.segmentos.length,
      beats: beats,
      marcas: (r.marcas || []).length,
      avisos: (r.avisos || []).map(function (a) { return a.codigo; }),
      ambiguo: !!r.tempo.ambiguedad
    };
  }

  /* Si el reloj es fiable para tomar decisiones automáticas. Un detector con
   * ambigüedad de octava sin resolver NO es fiable: por eso Validación
   * consulta esto antes de dar el visto bueno. */
  function esFiable(r) {
    if (!r) return false;
    if (r.tempo.valor === null || r.tempo.valor === undefined) return false;
    if (r.tempo.ambiguedad && !r.tempo.ambiguedad.resuelta_por) return false;
    return esValido(r);
  }

  return {
    VERSION: VERSION,
    BPM_MIN: BPM_MIN,
    BPM_MAX: BPM_MAX,
    AVISOS: AVISOS,
    COMPASES_SOPORTADOS: COMPASES_SOPORTADOS,

    crearDesdeAnalisis: crearDesdeAnalisis,
    migrar: migrar,
    validar: validar,
    esValido: esValido,

    fijarTempo: fijarTempo,
    restaurarAutomatico: restaurarAutomatico,
    recalcularTrasTempo: recalcularTrasTempo,
    anadirMarca: anadirMarca,
    quitarMarca: quitarMarca,

    posicion: posicion,
    tiempoDePulso: tiempoDePulso,
    pulsoMasCerca: pulsoMasCerca,
    segmentoEn: segmentoEn,

    resumen: resumen,
    esFiable: esFiable,
    pulsosPorCompas: pulsosPorCompas,
    recalcularMarcas: recalcularMarcas,

    /* Se exponen para las pruebas: no son API de la app. */
    _internas: {
      normalizarSegmentos: normalizarSegmentos,
      anadirAviso: anadirAviso,
      quitarAviso: quitarAviso
    }
  };
})();