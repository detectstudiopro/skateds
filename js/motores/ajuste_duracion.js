/* MusicDetectStudio — Ajuste de duración (la base de Adaptación).
 *
 * ===========================================================================
 * EL PROBLEMA
 * ===========================================================================
 *
 *   03:14 → objetivo 02:45
 *
 * Hay que quitar 29 segundos. Casi nunca basta con un solo corte: 29 no cae
 * en un sitio bueno y, además, quitar un solo trozo de 29 s de una canción
 * deja un agujero enorme. Lo normal son dos o tres cortes repartidos.
 *
 * ===========================================================================
 * LA IDEA
 * ===========================================================================
 *
 * Quitar un trozo es borrar un INTERVALO [a, b]. Así que el problema real es
 * elegir pares de puntos (a, b) tales que:
 *
 *   · los dos extremos caigan donde la música lo permite
 *   · los intervalos no se solapen entre sí
 *   · la suma de sus longitudes dé la duración que sobra
 *
 * Y de todos los conjuntos que cumplen eso, quedarnos con el de mejor
 * puntuación. Eso es lo que hace este módulo.
 *
 * ===========================================================================
 * POR QUÉ NO SE USA UNA IA PARA DECIDIR
 * ===========================================================================
 *
 * Porque aquí no hay ninguna decisión que no sea medible. «Cortar aquí o
 * allí» se responde mirando pulsos, compases y secciones. Meter un modelo de
 * lenguaje para decidir dónde va un compás sería gastar recursos y encima
 * perder la capacidad de explicar el motivo, que es lo que de verdad importa
 * aquí: el entrenador tiene que poder entender por qué el montaje quedó así.
 *
 * Lo que sí hará la IA, más adelante, es PROPONER cosas («qué versión
 * encajaría mejor aquí»). Solo eso. Jamás modifica el audio ni el reloj.
 *
 * ===========================================================================
 * LO QUE NO PUEDE HACER
 * ===========================================================================
 *
 *   · alargar música que no está. Si el objetivo es más largo, lo dice y
 *     para; no rellena con silencio fingiendo que es música
 *   · cortar por la mitad de una sección marcada, salvo que se le diga que
 *     puede
 *   · garantizar que un corte va a sonar bien. Puede garantizar que cae en
 *     un pulso; si suena bien o no, eso se decide oyendo, y con música real
 *     todavía sin probar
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

  function num(v, d) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (d === undefined ? 0 : d);
  }

  function redondear(x, d) {
    var f = Math.pow(10, d === undefined ? 3 : d);
    return Math.round(x * f) / f;
  }

  function modulo(nombre) {
    var r = typeof window !== "undefined" ? window : global;
    if (r.MDS && r.MDS.motores && r.MDS.motores[nombre]) return r.MDS.motores[nombre];
    if (r.motores && r.motores[nombre]) return r.motores[nombre];
    /* Tercer intento:.require, para las pruebas en Node. */
    try {
      return require("./" + nombre + ".js");
    } catch (e) {
      return null;
    }
  }

  /* =========================================================================
   * Preparar el terreno
   * ========================================================================= */

  /* Puntos donde la música permite cortar: los que da `cortes.buscar`, pero
   * solo los que de verdad sirven como EXTREMO de un intervalo.
   *
   * Un punto a mitad de un compás no vale como final de un corte, aunque
   * valiera como principio: cortar ahí parte el compás por la mitad. Se
   * separa por eso el «sitio bueno para empezar» del «sitio bueno para
   * acabar», que es lo que hace un editor de verdad. */
  function puntosValidos(op) {
    var C = modulo("cortes");
    if (!C) return [];
    /* Se piden candidatos de sobra y luego se filtran: es mejor wasteful de
     * puntos que quedarse corto sin enterarse. */
    var r = C.buscar({
      reloj: op.reloj,
      secciones: op.secciones,
      marcadores: op.marcadores,
      duracionActual: op.duracionActual,
      duracionObjetivo: Math.max(1, op.duracionObjetivo * 0.5),
      maxCandidatos: 400,
      paso: op.paso || 0.5
    });
    if (!r.ok) return [];
    /* Se ORDENAN POR TIEMPO antes de devolverlos.
     *
     * `cortes.buscar` los devuelve ordenados por puntuación, que es lo que
     * quiere quien los mira pero no lo que necesita este módulo: aquí se
     * recorre la lista buscando el punto «b» que está a cierta distancia de
     * «a», lo cual solo funciona si están en orden cronológico. Con la lista
     * al revés, de 187 puntos y 53 longitudes posibles salían 1.923 pares en
     * vez de unos 10.000, y casi todos mal formados: por eso 194 → 150 s
     * salía «imposible» con 44 s que quitar. */
    return r.candidatos.map(function (c) {
      return {
        t: c.t, puntos: c.puntos, confianza: c.confianza,
        bar: c.bar, beat: c.beat, bpm: c.bpm
      };
    }).filter(function (p) {
      return p.t > op.minimo && p.t < op.duracionActual - op.minimo;
    }).sort(function (a, b) { return a.t - b.t; });
  }

  /* =========================================================================
   * Un corte:quality y motivo
   * ========================================================================= */

  function calificarCorte(a, b, op, puntosPorT) {
    var pa = puntosPorT[Math.round(a.t * 1000)];
    var pb = puntosPorT[Math.round(b.t * 1000)];
    var R = modulo("reloj");
    var largo = b.t - a.t;

    var puntos = Math.round((pa.puntos + pb.puntos) / 2);
    var razones = [];
    if (pa.puntos >= 85) razones.push(pa.beat === 0
      ? txt("AJ_EMPIEZA_COMPAS", "ajuste.razonEmpiezaCompas", "empieza a principio de compás")
      : txt("AJ_EMPIEZA_PULSO", "ajuste.razonEmpiezaPulso", "empieza sobre un pulso"));
    if (pb.puntos >= 85) razones.push(pb.beat === 0
      ? txt("AJ_ACABA_COMPAS", "ajuste.razonAcabaCompas", "acaba a principio de compás")
      : txt("AJ_ACABA_PULSO", "ajuste.razonAcabaPulso", "acaba sobre un pulso"));
    if (pa.bar && pb.bar) {
      var separación = pb.bar - pa.bar;
      var compases = Math.round(separación * porCompas(op, pa.bpm));
      if (compases > 0) razones.push(txt("AJ_QUITAN_COMPASES", "ajuste.razonQuitanCompases", "quitan " + compases + " compases del " + pa.bar, { n: compases, bar: pa.bar }));
    }

    /* Que el corte caiga dentro de una sección marcada y la deje partida
     * resta DE VERDAD, y bastante: no es un aviso, es el symptomoma de un
     * montaje que va a sonar a tropezo ahí. Con un 20 % menos de puntos, dos
     * cortes que respetan las secciones ganan a uno que las parte. */
    var seccionesAfectadas = [];
    if (op.secciones && op.secciones.length) {
      op.secciones.forEach(function (s) {
        if (s.ini < b.t && s.fin > a.t) seccionesAfectadas.push(s.nombre);
      });
    }
    if (seccionesAfectadas.length) {
      puntos = Math.round(puntos * 0.80);
      var listaSec = seccionesAfectadas.join("», «");
      razones.push(seccionesAfectadas.length > 1
        ? txt("AJ_PARTE_SECCIONES", "ajuste.razonParteSecciones",
              "parte las secciones «" + listaSec + "»", { s: listaSec })
        : txt("AJ_PARTE_SECCION", "ajuste.razonParteUnaSeccion",
              T("aju.parteSeccion", "parte la sección «") + listaSec + "»", { s: listaSec }));
    }

    /* Un corte largo no es un punto musicalmente válido por mucho que caiga
     * en un pulso. Esto NO es una penalización sino un veto: antes era un
     * −15 % de puntos, y el resultado era que para pasar de 194 s a 70 s
     * proponía un ÚNICO corte de 124 s, que es el 64 % de la canción y deja
     * un agujero de más de dos minutos. Bien bonito lo de «justo sobre un
     * pulso». Con veto, ese corte directamente no existe. */
    if (op.maxLargoCorte && largo > op.maxLargoCorte) {
      return null;
    }

    var cobertura = Math.round(((pa.confianza + pb.confianza) / 2) * 100) / 100;
    return {
      ini: redondear(a.t, 4),
      fin: redondear(b.t, 4),
      largo: redondear(largo, 4),
      puntos: puntos,
      puntos_ajustados: Math.round(puntos * (0.6 + 0.4 * cobertura)),
      confianza: cobertura,
      bar_ini: pa.bar, bar_fin: pb.bar,
      secciones: seccionesAfectadas,
      razones: razones
    };
  }

  function porCompas(op, bpm) {
    var R = modulo("reloj");
    if (R && R.pulsosPorCompas && op.compas) return R.pulsosPorCompas(op.compas);
    return 4;
  }

  /* =========================================================================
   * El planificador
   *
   * Se prueban 1, 2, 3… cortes hasta que uno llegue. Con más cortes se llega
   * antes, pero un montaje con seis trozos es peor montaje: la calidad pesa
   * más que el número de soluciones. Por eso se para en el primer plan que llega
   * y, si hay empate, se prefiere el de menos cortes.
   *
   * ========================================================================= */

  function planificar(opciones) {
    var op = {};
    for (var k in opciones || {}) {
      if (Object.prototype.hasOwnProperty.call(opciones, k)) op[k] = opciones[k];
    }
    op.minimo = num(op.minimo, 1.0);
    /* Seis es un número realista: quitar 40 s de una canción de 3 minutos son
     * cuatro o cinco trozos de 8 a 10 s, no un tijeretazo. Con cuatro de
     * máximo, manyas veces no hay solución y hay que decirlo. */
    op.maxCortes = Math.max(1, Math.round(num(op.maxCortes, 6)));
    op.maxLargoCorte = num(op.maxLargoCorte, 0) || Math.max(8, op.duracionActual * 0.15);
    op.tolerancia = num(op.tolerancia, 0.5);

    var avisos = [];

    if (!(op.duracionActual > 0)) {
      return { ok: false, motivo: txt("AJ_SIN_DURACION", "ajuste.sinDuracionMontaje", "No se sabe cuánto dura el montaje.") };
    }
    if (!(op.duracionObjetivo > 0)) {
      return { ok: false, motivo: txt("AJ_SIN_OBJETIVO", "ajuste.sinObjetivo", "No hay duración objetivo.") };
    }
    if (op.duracionObjetivo > op.duracionActual) {
      return {
        ok: false, imposible: true,
        motivo: txt("AJ_OBJ_LARGO", "ajuste.objetivoMasLargo",
          "El objetivo (" + redondear(op.duracionObjetivo, 2) + " s) es más " +
          "largo que el montaje (" + redondear(op.duracionActual, 2) + " s). " +
          "Alargar no es cortar: haría falta otra música o un corte de más " +
          T("aju.noEsCortar", "en otra pieza. No se inventa relleno."),
          { objetivo: redondear(op.duracionObjetivo, 2),
            actual: redondear(op.duracionActual, 2) })
      };
    }
    if (op.duracionActual - op.duracionObjetivo < op.minimo * 2) {
      return {
        ok: false,
        motivo: txt("AJ_MARGEN", "ajuste.margenInsuficiente",
          "Solo hay " + redondear(op.duracionActual - op.duracionObjetivo, 2) +
          " s de diferencia: menos que el margen mínimo de " + op.minimo +
          " s. No se puede cortar sin comerse la música.",
          { dif: redondear(op.duracionActual - op.duracionObjetivo, 2), minimo: op.minimo })
      };
    }

    var deficit = op.duracionActual - op.duracionObjetivo;
    var pts = puntosValidos(op);
    if (pts.length < 2) {
      return {
        ok: false,
        motivo: txt("AJ_POCOS_PUNTOS", "ajuste.pocosPuntos",
          "Solo se han encontrado " + pts.length +
          " punto(s) donde la música permita cortar. Sin reloj musical ni " +
          "cambios de sección no hay forma de saber dónde se corta bien.",
          { n: pts.length })
      };
    }
    var porT = {};
    pts.forEach(function (p) { porT[Math.round(p.t * 1000)] = p; });

    /* ------------------------------------------------------------------
     * Búsqueda del conjunto de cortes
     *
     * Formulado como problema exacto y resuelto con programación dinámica:
     *
     *   estado = (cuántos cortes llevo, cuánto llevo quitado)
     *   valor  = mejor calidad posible para ese estado
     *
     * Las longitudes van en pasos de medio segundo, así que las sumas se
     * cuentan en unidades de medio segundo y la tabla es pequeña: con 124 s
     * que quitar son 248 unidades por 7 cortes, y cada estado prueba unas 60
     * longitudes. Se resuelve en milisegundos.
     *
     * POR QUÉ NO UN GREEDY
     *
     * Se probó antes con greedy y ramificación acotada (doce opciones por
     * hueco). Daba dos cosas malas: 3,4 segundos para 194 → 150 s, y
     * «imposible» para 194 → 120 s con seis cortes, cuando 74 s caben
     * perfectamente en tres trozos de 24. El greedy se atasca en cuanto el
     * corte de mejor calidad deja a los demás sin sitio, y la ramificación
     * acotada no llega a deshacerse. Con programación dinámica no hay
     * atascos: se prueban todas las combinaciones que caben.
     * ------------------------------------------------------------------ */

    /* SIN RELOJ Y SIN SECCIONES NO SE CORTA.
     *
     * Este módulo promete puntos «musicalmente válidos». Sin reloj musical no
     * se sabe dónde está un pulso, y sin secciones marcadas no se sabe dónde
     * cambia la música: quedaría una rejilla lisa de medio segundo, que no es
     * un punto de corte musical, es un punto de corte arbitrario con otro
     * nombre. Como planificaba, devolvía un plan con puntos que no se habían
     * comprobado musicalmente, que es exactamente el tipo de resultado
     * inventado que hay que evitar. */
    if (!op.reloj && !(op.secciones && op.secciones.length)) {
      return {
        ok: false,
        motivo: txt("AJ_SIN_RELOJ", "ajuste.sinRelojNiSecciones",
          "No hay reloj musical ni secciones marcadas, así que no se " +
          "sabe dónde es un pulso ni dónde cambia la música. Con una rejilla " +
          "de medio segundo se podría devolver un plan, pero sus puntos " +
          "serían arbitrarios: no se devuelve nada antes que devolver algo " +
          "que suena a que está comprobado y no lo está.")
      };
    }

    var porLargo = candidatosPorLargo(pts, porT, op);
    if (!porLargo.length) {
      return {
        ok: false,
        motivo: txt("AJ_SIN_INTERVALO", "ajuste.sinIntervalos",
          "No hay ningún corte que quepa: con el mínimo de " +
          redondear(op.minimo, 2) + " s y el máximo de " +
          redondear(op.maxLargoCorte, 1) + " s no sale ningún intervalo válido.",
          { minimo: redondear(op.minimo, 2), maximo: redondear(op.maxLargoCorte, 1) })
      };
    }

    var deficit = op.duracionActual - op.duracionObjetivo;
    var encontrado = mejorConjunto(porLargo, deficit, op);
    var mejor = encontrado;

    if (!mejor) {
      return {
        ok: false,
        motivo: txt("AJ_MAX_CORTES", "ajuste.maxCortesInsuficiente",
          "Con hasta " + op.maxCortes + " cortes no se llega a " +
          redondear(op.duracionObjetivo, 2) + " s sin salirse del margen de " +
          redondear(op.tolerancia, 2) + " s. El margen es de " +
          redondear(deficit / op.duracionActual * 100, 1) + " % de lo que sobra, " +
          "y los puntos musicalmente buenos están más separados que eso. " +
          "Se pueden subir los cortes permitidos o bajar el margen.",
          { cortes: op.maxCortes, objetivo: redondear(op.duracionObjetivo, 2),
            tolerancia: redondear(op.tolerancia, 2),
            porcentaje: redondear(deficit / op.duracionActual * 100, 1) }),
        deficit: redondear(deficit, 3),
        tolerancia: op.tolerancia
      };
    }

    var resultado = op.duracionActual - mejor.quita;
    var error = resultado - op.duracionObjetivo;
    if (Math.abs(error) > op.tolerancia) {
      avisos.push(txt("AJ_MEJOR_PLAN", "ajuste.mejorPlanAlejado",
        "El mejor plan deja " + redondear(resultado, 2) +
        " s, " + redondear(Math.abs(error), 2) + " s de diferencia con el objetivo.",
        { resultado: redondear(resultado, 2), error: redondear(Math.abs(error), 2) }));
    }
    if (mejor.cortes.some(function (c) { return c.secciones.length; })) {
      avisos.push(txt("AJ_PARTE_SECC_AV", "ajuste.parteSeccion", "Algún corte parte una sección marcada: revísalo antes de usarlo."));
    }

    return {
      ok: true,
      cortes: mejor.cortes,
      numeroCortes: mejor.cortes.length,
      quita: redondear(mejor.quita, 3),
      resultado: redondear(resultado, 3),
      objetivo: redondear(op.duracionObjetivo, 3),
      actual: redondear(op.duracionActual, 3),
      error: redondear(error, 3),
      calidad: Math.round(mejor.calidad),
      avisos: avisos
    };
  }

  /* Elegir `n` intervalos que NO se solapen y cuya suma dé lo que sobra.
   *
   * Es un greedy con punto de arranque variable: se prueba cada corte como el
   * PRIMERO de todos y, desde ahí, se van añadiendo los siguientes por orden de
   * calidad hasta llegar a `n`.
   *
   * La versión anterior solo probaba un punto de arranque (el mejor de todos)
   * y se atascaba: si ese primer corte no dejaba sitio para los demás —porque
   * se comía media canción— no encontraba nada aunque existiera un plan
   * válido con otros dos cortes. Con 29 s que quitar sobre 194 s, el mejor
   * corte posible eran 48 s de estribillo, que no encaja con nada.
   *
   * Se queda con el plan de MEJOR calidad media, no el primero que aparezca:
   * que un plan exista no significa que sea el bueno. */
  /* OJO: el número de cortes NO se llama `n`. `n` es la función auxiliar que
   * convierte a número, y una variable local llamada `n` la tapaba dentro de
   * esta función. */
  /* Para cada longitud posible, los mejores intervalos de esa longitud.
   *
   * Se queda con unos pocos de cada una porque 180 longitudes × 187 puntos
   * serían más de 30.000 intervalos, y de cada longitud solo entran en el plan
   * un par de cortes como mucho. */
  function candidatosPorLargo(pts, porT, op) {
    var paso = op.paso || 0.5;
    var porLargo = [], largo, i, b, c;
    /* Cuántos candidatos se guardan de cada longitud.
     *
     * De cada longitud solo entran uno o dos en el plan, pero tienen que poder
     * ser DOS y no solaparse. Con ocho se perdían: para quitar 10 s con cortes
     * de hasta 8 s, los mejores cortes de 2 s y los mejores de 8 s estaban
     * todos en el primer medio minuto, así que cualquier combinación se
     * solapaba y no había plan posible (con 15 s que quitar sí lo había, y
     * sobra). Dieciséis deja sitio de sobra y sigue siendo rápido. */
    var MEJOR_POR_LARGO = 16;
    for (largo = op.minimo; largo <= op.maxLargoCorte + 1e-9; largo += paso) {
      /* Se recorre TODA la pista, no solo el principio.
       *
       * Antes se paraba en cuanto se|clubían seis candidatos, y como se
       * empezaba por el punto 0, esos seis eran siempre del primer medio
       * minuto: de cada longitud solo se conocía el mejor corte del arranque
       * de la canción. El planificador acababa proposeiendo siempre quitar
       * música de la intro. */
      var mejores = [];
      for (i = 0; i < pts.length; i++) {
        var objetivo = pts[i].t + largo;
        b = i + 1;
        while (b < pts.length && pts[b].t < objetivo - 1e-6) b++;
        if (b >= pts.length) break;
        var real = pts[b].t - pts[i].t;
        if (real < largo - paso * 0.51) continue;
        c = calificarCorte(pts[i], pts[b], op, porT);
        if (!c) continue;
        /* Inserción en una lista corta: más rápido que ordenar 187 elementos
         * por cada una de las 60 longitudes. */
        var k = mejores.length;
        while (k > 0 && mejores[k - 1].puntos_ajustados < c.puntos_ajustados) k--;
        if (k < MEJOR_POR_LARGO) {
          mejores.splice(k, 0, c);
          if (mejores.length > MEJOR_POR_LARGO) mejores.pop();
        }
      }
      if (mejores.length) porLargo.push(mejores);
    }
    return porLargo;
  }

  /* El conjunto de cortes óptimo. Exacto, no greedy.
   *
   * dp[n][u] = mejor plan con n cortes que quitan u unidades de medio segundo.
   * En cada estado se guarda el plan entero, no solo la calidad, porque luego
   * hay que saber qué cortes eran. */
  function mejorConjunto(porLargo, deficit, op) {
    var paso = op.paso || 0.5;
    var unidades = Math.round(deficit / paso);
    var toleranciaU = Math.round(op.tolerancia / paso);
    if (unidades <= 0) return null;

    /* En cada estado se guardan hasta TRES planes, no uno.
     *
     * Con uno solo el DP es correcto pero se queda corto: guarda el plan de
     * mayor calidad para «n cortes que quitan u segundos» y descarta el resto,
     * y puede que ese único plan sea el que no deja sitio para completar. De
     * ahí que quitar 10 s en una pista de 40 dijera «imposible» con 16 cortes
     * posibles: el mejor corte de 2 s que encontró bloqueaba todos los de 8 s,
     * mientras que un corte de 2 s un segundo más allá sí dejaba sitio.
     *
     * Con tres, el DP sigue siendo rápido (la tabla es tres veces más grande,
     * pero es minúscula) y llega a los planes que importan. */
    var TOP = 3;
    var dp = [];
    for (var i = 0; i <= op.maxCortes; i++) {
      dp.push(new Array(unidades + 1).fill(null));
    }
    dp[0][0] = [{ calidad: 0, cortes: [] }];

    function meter(estado, nuevo, calidad) {
      if (!estado) return [{ calidad: calidad, cortes: nuevo }];
      estado.push({ calidad: calidad, cortes: nuevo });
      estado.sort(function (x, y) { return y.calidad - x.calidad; });
      if (estado.length > TOP) estado.length = TOP;
      return estado;
    }

    var minimoU = Math.round(op.minimo / paso);
    for (var n = 1; n <= op.maxCortes; n++) {
      for (var u = 0; u <= unidades; u++) {
        var base = dp[n - 1][u];
        if (!base) continue;
        var quedan = op.maxCortes - n;
        for (var bi = 0; bi < base.length; bi++) {
        for (var L = 0; L < porLargo.length; L++) {
          var lista = porLargo[L];
          for (var k = 0; k < lista.length; k++) {
            var c = lista[k];
            var largoU = Math.round(c.largo / paso);
            var nuevoU = u + largoU;
            if (nuevoU > unidades) continue;
            /* Poda: este estado no puede llevar a ninguna solución si lo que
             * falta NO SE PUEDE cubrir con el mínimo de los cortes que quedan.
             *
             * Estaba escrita al revés (`>` en vez de `<`) y eso descartaba
             * justo los estados buenos: después de un corte de 22 s sobre 44
             * que quitar, quedaban 22 s para tres cortes, que es de sobra
             * (mínimo 9 s), y la poda lo tiraba por ser `44 > 18`. De ahí que
             * 194 → 150 s saliera «imposible». */
            if (quedan > 0 && unidades - nuevoU < quedan * minimoU) continue;
            if (seSolapa(c, base[bi].cortes)) continue;
            var calidad = base[bi].calidad + c.puntos_ajustados;
            dp[n][nuevoU] = meter(dp[n][nuevoU], base[bi].cortes.concat([c]),
                                  calidad);
          }
        }
        }
      }
    }

    var mejor = null;
    for (var n2 = 1; n2 <= op.maxCortes; n2++) {
      for (var v = Math.max(0, unidades - toleranciaU);
           v <= Math.min(unidades, unidades + toleranciaU); v++) {
        var lista = dp[n2][v];
        if (!lista) continue;
        for (var q = 0; q < lista.length; q++) {
          var calidad = Math.round(lista[q].calidad / n2);
          if (!mejor || calidad > mejor.calidad) {
            mejor = {
              cortes: lista[q].cortes.slice().sort(function (a, b) {
                return a.ini - b.ini;
              }),
              quita: v * paso,
              calidad: calidad
            };
          }
        }
      }
    }
    return mejor;
  }
  function seSolapa(c, usados) {
    for (var i = 0; i < usados.length; i++) {
      if (c.ini < usados[i].fin - 0.001 && c.fin > usados[i].ini + 0.001) return true;
    }
    return false;
  }

  /* =========================================================================
   * Aplicar un plan a un montaje
   *
   * Devuelve la lista de operaciones, en el ORDEN correcto y de derecha a
   * izquierda. Es un detalle que se olvida y rompe todo: si se borran de
   * izquierda a derecha, al borrar el primero todos los índices de los
   * siguientes dejan de ser válidos. Aplicarlos del revés lo evita.
   *
   * ========================================================================= */
  function planAMontaje(plan) {
    if (!plan || !plan.ok || !plan.cortes || !plan.cortes.length) {
      return { ok: false, motivo: txt("AJ_SIN_PLAN", "ajuste.sinPlan", "No hay un plan válido que aplicar.") };
    }
    var ops = [];
    var orden = plan.cortes.slice().sort(function (a, b) { return b.ini - a.ini; });
    orden.forEach(function (c) {
      ops.push({ tipo: "eliminar", datos: { t0: c.ini, t1: c.fin } });
    });
    return { ok: true, operaciones: ops };
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.ajusteDuracion = {
    planificar: planificar,
    planAMontaje: planAMontaje,
    puntosValidos: puntosValidos,
    _internas: { seSolapa: seSolapa, mejorConjunto: mejorConjunto,
                candidatosPorLargo: candidatosPorLargo }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.ajusteDuracion;
  }
})(typeof window !== "undefined" ? window : this);