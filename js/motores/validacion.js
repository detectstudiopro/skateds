/* MusicDetectStudio — Validation Engine.
 * REGLAMENTO → REGLAS DETERMINISTAS → RESULTADOS OBJETIVOS.
 * Un LLM NUNCA decide si cumple: la IA solo puede explicar (aparte). */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.validacion = (function () {

  function txt(s) {
    var m = Math.floor(s / 60), r = Math.round(s % 60);
    if (r === 60) { m += 1; r = 0; }
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  /* Texto de una línea con los tempos, para ponerlos al lado de una regla que
   * todavía no se puede cerrar. Dice DE DÓNDE sale cada número, porque un BPM
   * sin su origen es un dato del que no se puede dudar con fundamento. */
  function resumenTempos(relojes) {
    if (!relojes || !relojes.length) return { texto: "" };
    var partes = relojes.map(function (x) {
      if (x.valor === null || x.valor === undefined) {
        return "«" + x.tema + "» sin pulso";
      }
      return x.valor + " BPM (" + (x.resumen || x.origen || "?") + ")";
    });
    return { texto: partes.join(", ") };
  }

  /* «A», «B» y «C» — para citar varios nombres en una frase. */
  function listaNombres(items) {
    var n = items.map(function (x) { return "«" + x.tema + "»"; });
    if (n.length === 1) return n[0];
    if (n.length === 2) return n[0] + " y " + n[1];
    return n.slice(0, -1).join(", ") + " y " + n[n.length - 1];
  }

  /* De dónde sale esta regla, dicho con precisión (A3).
   *
   * Estas reglas generales (retraso música→movimiento, narración, contenido,
   * formato) son de WORLD SKATE. Cuando el proyecto ha elegido una federación
   * —que es lo normal en patinaje sobre hielo (rink skating)— la federación
   * puede que no
   * publique nada equivalente, y decirlo era lo que faltaba: antes ponía
   * «General 2027 §3.10» a secas y un proyecto catalán citaba a World Skate
   * como si fuera su reglamento. Ahora se cita la regla Y se dice de quién es
   * y de quién no. */
  function fuenteGeneral(ctx,extra) {
    var g = ctx.reglamento_elegido || null;
    var temp = (ctx.programa && ctx.programa.temporada) || "2027";
    var ws = extra ? ("World Skate " + extra + " " + temp) : ("General " + temp + " §3.10");
    if (g && g.marco && g.marco !== "ws") {
      return ws + T("val.noRegla", { org: (g.organizacion || g.marco) },
        " — el reglamento elegido ({org}) no publica esta regla");
    }
    return ws;
  }

  function validar(ctx) {
    /* ctx: {programa: {temporada, categoria, modalidad, programa},
     *       rango, reglasMusicales, duracion_comp, propuestas_adapt,
     *       proyecto, rhythmica, relojes} */
    var reglas = [];
    var dur = ctx.duracion_comp;

    /* ---- REG-01: duración en rango (MUS-02) ---- */
    if (ctx.rango && ctx.rango.estado === "vigencia_sin_confirmar") {
      /* Decisión del 2026-10-06: si quien decide ha dicho que este reglamento
       * no vale para esta temporada (o todavía no ha dicho nada), el rango NO
       * se usa. Antes de esto el estado nuevo caía en la rama de «comparar
       * con el rango» y salía «ok» con NaN en los dos lados: un aprobado
       * fabricado a partir de un rango inexistente. */
      reglas.push({
        id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
        estado: "pendiente",
        detalle: ctx.rango.nota ||
                 T("validacion.reg01SinUsar",
                   "No se usa este reglamento hasta que se confirme su vigencia."),
        fuente: ctx.rango.fuente_proyecto || "—"
      });
    } else if (!ctx.rango || ctx.rango.estado === "sin_reglamento" ||
        ctx.rango.estado === "sin_marco") {
      /* A6: el mensaje era el mismo para cuatro fallos distintos, y quien lo
       * leía no tenía forma de saber cuál era. Ahora se dice el eslabón que
       * falta, y la fuente es la del reglamento elegido aunque no haya
       * duración publicada. */
      var pr = ctx.programa || {};
      var detalle;
      if (ctx.rango && ctx.rango.estado === "sin_marco") {
        detalle = T("validacion.reglamentoSinMarco");
      } else if (!pr.temporada) {
        detalle = T("validacion.faltaTemporada");
      } else if (!pr.modalidad) {
        detalle = T("validacion.faltaModalidad");
      } else if (!pr.categoria) {
        detalle = T("validacion.faltaCategoria");
      } else {
        var temporada = pr.temporada;
        var modalidad = pr.modalidad;
        var categoria = pr.categoria || "";
        var catPart = categoria ? " · " + categoria : "";
        detalle = T("validacion.reglamentoSinDuracion", { temporada: temporada, modalidad: modalidad, categoria: catPart });
      }
      reglas.push({
        id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
        estado: "pendiente",
        detalle: detalle,
        fuente: (ctx.reglamento_elegido &&
                  (ctx.reglamento_elegido.fuente ||
                   ctx.reglamento_elegido.documento)) || "—"
      });
    } else if (ctx.rango.estado === "no_aplica") {
      reglas.push({
        id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
        estado: "no_aplica",
        detalle: T("validacion.reg01NoExiste",
                   { nota: ctx.rango.nota || "" },
                   "Esta combinación no existe en la normativa ({nota})"),
        fuente: "reglamento " + ctx.programa.temporada
      });
    } else if (ctx.rango.estado === "pendiente") {
      reglas.push({
        id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
        estado: "pendiente",
        detalle: ctx.rango.nota ||
                 T("validacion.reg01SinConfirmar",
                   "Duración aún no confirmada por la fuente oficial."),
        fuente: "reglamento " + ctx.programa.temporada
      });
    } else if (ctx.rango.estado === "pendiente_confirmacion") {
      var det = ctx.rango.detalle || {};
      reglas.push({
        id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
        estado: "pendiente",
        detalle: T("validacion.reg01Candidato", {
                   valor: det.valor_candidato_s
                     ? txt(det.valor_candidato_s) + " ±" + det.tolerancia_s + " s"
                     : "",
                   nota: det.nota || ""
                 },
                 "Valor candidato {valor} — mapeo por categoría PENDIENTE de confirmación. {nota}"),
        fuente: det.fuente || "reglamento " + ctx.programa.temporada
      });
    } else if (dur === null || dur === undefined) {
      reglas.push({
        id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
        estado: "pendiente",
        detalle: T("validacion.reg01SinComp", "Sin composición que validar."),
        fuente: ctx.rango.fuente || "—"
      });
    } else {
      var min = ctx.rango.min_s, max = ctx.rango.max_s;
      if (dur > max) {
        var exced = dur - max;
        var partes = Math.ceil(exced / 10);
        reglas.push({
          id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
          estado: "no_cumple",
          dato: { duracion_s: dur, min_s: min, max_s: max },
          detalle: T("validacion.reg01Fuera", {
                     dur: txt(dur), min: txt(min), max: txt(max),
                     exced: exced.toFixed(1), partes: partes,
                     pts: (0.5 * partes).toFixed(1),
                     cola: ctx.propuestas_adapt &&
                           ctx.propuestas_adapt.propuestas.length
                       ? T("validacion.propuestasSi",
                           "Hay propuestas de adaptación musical en Composición.")
                       : T("validacion.propuestasNo",
                           "Sin propuestas de adaptación todavía.")
                   },
                   "Composición {dur} fuera del rango {min}–{max}. Excede en {exced} s → penalización orientativa 0,5 × {partes} = {pts} puntos (MUS-02). {cola}"),
          fuente: ctx.rango.fuente
        });
      } else if (dur < min) {
        var falta = min - dur;
        var partes2 = Math.ceil(falta / 10);
        reglas.push({
          id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
          estado: "no_cumple",
          dato: { duracion_s: dur, min_s: min, max_s: max },
          detalle: T("validacion.reg01Debajo", {
                     dur: txt(dur), min: txt(min), falta: falta.toFixed(1),
                     partes: partes2, pts: (0.5 * partes2).toFixed(1)
                   },
                   "Composición {dur} por debajo del mínimo {min}. Faltan {falta} s → penalización orientativa 0,5 × {partes} = {pts} puntos (MUS-02)."),
          fuente: ctx.rango.fuente
        });
      } else if (dur < min + 2 || dur > max - 2) {
        reglas.push({
          id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
          estado: "ajuste",
          dato: { duracion_s: dur, min_s: min, max_s: max },
          detalle: T("validacion.reg01Limite",
                     { min: txt(min), max: txt(max) },
                     "Dentro del rango {min}–{max} pero a menos de 2 s del límite."),
          fuente: ctx.rango.fuente
        });
      } else {
        reglas.push({
          id: "REG-01", nombre: T("validacion.nombreReg01", "Duración del programa"),
          estado: "ok",
          dato: { duracion_s: dur, min_s: min, max_s: max },
          detalle: T("validacion.reg01Dentro",
                     { dur: txt(dur), min: txt(min), max: txt(max) },
                     "{dur} dentro del rango {min}–{max}."),
          fuente: ctx.rango.fuente
        });
      }
    }

    /* ---- REG-02: retraso música → primer movimiento (MUS-03 / MUS-06) ----
     *
     * El máximo sale del reglamento ELEGIDO (A4). Antes venía fijo en el
     * código —10 s, o 15 s para shows— y con una federación que no publica ese
     * dato la validación daba un número como si fuera norma suya. Ahora: si el
     * reglamento elegido no lo publica, la regla queda `pendiente` diciéndolo,
     * y el número que sí existe se enseña como lo que es: una referencia de
     * World Skate, no una regla del reglamento del proyecto. */
    var maxRetraso = 10;
    var maxRetrasoEsReglamento = false;
    if (ctx.rhythmica && ctx.rhythmica.retraso_musica_max_s !== null &&
        ctx.rhythmica.retraso_musica_max_s !== undefined) {
      maxRetraso = ctx.rhythmica.retraso_musica_max_s;
      maxRetrasoEsReglamento = true;
    }
    var sinReglaDeRetraso = !maxRetrasoEsReglamento &&
      !!(ctx.rhythmica && ctx.rhythmica.sin_dato_retraso);
    if (ctx.rhythmica && ctx.rhythmica.retraso_musica_max_s) {
      maxRetraso = ctx.rhythmica.retraso_musica_max_s;
    }
    /* ---- REG-02: retraso (máx) ---- */
    if (ctx.proyecto.retraso_inicio_s === null ||
        ctx.proyecto.retraso_inicio_s === undefined) {
      reglas.push({
        id: "REG-02",
        nombre: sinReglaDeRetraso
          ? T("validacion.nombreReg02")
          : T("validacion.nombreReg02ConMax", { max: maxRetraso }),
        estado: "pendiente",
        detalle: sinReglaDeRetraso
          ? T("validacion.faltaDatoPrimerMovimiento")
          : T("validacion.faltaDatoCoreografia"),
        fuente: sinReglaDeRetraso
          ? ((ctx.reglamento_elegido &&
              (ctx.reglamento_elegido.fuente ||
               ctx.reglamento_elegido.documento)) || "—")
          : fuenteGeneral(ctx, maxRetraso === 15 ? "Show/Quartets" : null)
      });
    } else if (ctx.proyecto.retraso_inicio_s > maxRetraso) {
      reglas.push({
        id: "REG-02",
        nombre: T("validacion.nombreReg02ConMax", { max: maxRetraso }),
        estado: "no_cumple",
        dato: { valor_s: ctx.proyecto.retraso_inicio_s, max_s: maxRetraso },
        detalle: T("validacion.reg02NoCumple",
                   { v: ctx.proyecto.retraso_inicio_s, max: maxRetraso },
                   "{v} s > {max} s → penalización 0,5."),
        fuente: fuenteGeneral(ctx, maxRetraso === 15 ? "Show/Quartets" : null)
      });
    } else {
      reglas.push({
        id: "REG-02",
        nombre: T("validacion.nombreReg02ConMax", { max: maxRetraso }),
        estado: "ok",
        dato: { valor_s: ctx.proyecto.retraso_inicio_s, max_s: maxRetraso },
        detalle: T("validacion.reg02Cumple",
                   { v: ctx.proyecto.retraso_inicio_s, max: maxRetraso },
                   "{v} s ≤ {max} s."),
        fuente: fuenteGeneral(ctx, maxRetraso === 15 ? "Show/Quartets" : null)
      });
    }

    /* ---- REG-03: narración (MUS-01) ---- */
    /* ---- REG-03: narración (MUS-01) ---- */
    var veces = ctx.proyecto.musica.narracion_veces;
    var segs = ctx.proyecto.musica.narracion_segundos;
    if (veces === null || veces === undefined) {
      reglas.push({
        id: "REG-03", nombre: T("validacion.nombreReg03", "Narración / palabra hablada (máx 2×10 s)"),
        estado: "pendiente",
        detalle: T("validacion.sinDatoNarracion"),
        fuente: fuenteGeneral(ctx)
      });
    } else if (veces > 2 || (segs !== null && segs !== undefined && segs > 10)) {
      reglas.push({
        id: "REG-03", nombre: T("validacion.nombreReg03", "Narración / palabra hablada (máx 2×10 s)"),
        estado: "no_cumple",
        dato: { veces: veces, segundos_max: segs },
        detalle: T("validacion.reg03NoCumple", {
                   veces: veces,
                   segs: segs != null
                     ? T("validacion.reg03Usos", { s: segs }, " de {s} s")
                     : ""
                 },
                 "Declarado {veces} uso(s){segs}: excede 2 usos o 10 s por uso."),
        fuente: fuenteGeneral(ctx)
      });
    } else {
      reglas.push({
        id: "REG-03", nombre: T("validacion.nombreReg03", "Narración / palabra hablada (máx 2×10 s)"),
        estado: "ok",
        dato: { veces: veces, segundos_max: segs },
        detalle: T("validacion.sinDatoNarracion"),
        fuente: fuenteGeneral(ctx)
      });
    }

    /* ---- REG-04: BPM del Pattern Dance (MUS-08) ----
     *
     * Sigue en «pendiente», y no por culpa del detector: falta el BPM OFICIAL
     * de la danza obligatoria, que está en un documento que todavía no se ha
     * localizado. Eso no lo arregla ningún algoritmo.
     *
     * Lo que sí se puede hacer es decir cuál es el tempo que ha detectado la
     * app y de dónde sale, para que quien valide vea el número al lado del
     * sitio donde debería estar el oficial. Sin eso la fila no dice nada
     * útil: dice «pendiente» y punto. */
    var esStyle = ctx.programa.programa === "style_dance";
    if (esStyle) {
      var rel = resumenTempos(ctx.relojes);
      var oficial = (ctx.rhythmica && ctx.rhythmica.tema_anual &&
                     ctx.rhythmica.tema_anual.estado === "pendiente")
        ? T("validacion.bpmRequirements",
            "El BPM requerido y el tema anual figuran en el Requirements Document 2027 (pendiente de localizar).")
        : T("validacion.bpmOficial",
            "Falta el BPM oficial de la danza obligatoria (Dance and Solo Dance Book 2027, pendiente).");
      reglas.push({
        id: "REG-04", nombre: T("validacion.nombreReg04", "Ritmo/BPM del Pattern Dance (±2 BPM)"),
        estado: "pendiente",
        detalle: oficial +
          T("validacion.bpmSinDato", " Sin ese dato NO se valida.") +
          (rel.texto
            ? T("validacion.bpmTema", { texto: rel.texto },
                " Tu tema va a {texto}.")
            : "") +
          T("validacion.bpmPendiente",
            " La regla queda en pendiente porque el detector, acierte o no, no puede decir si cumple el oficial."),
        fuente: T("val.dance", "Dance/Solo Dance 2027")
      });
    }

    /* ---- REG-07: el tempo tiene que estar confirmado (punto 27) ----
     *
     * Esta es la razón de que exista el reloj musical: el detector da un
     * NÚMERO, pero un número no es un dato. Si el detector no está seguro, o
     * si la ambigüedad de octava no la ha resuelto nadie, ese número puede
     * ser la mitad o el doble, y todo lo que se calcule con él heredará ese
     * error.
     *
     * No se marca como «no cumple» porque no es una infracción del
     * reglamento: es una verificación que falta. «Pendiente» es lo honesto.
     * Lo que no se hace es fingir que está todo bien. */
    if (ctx.relojes && ctx.relojes.length) {
      var dudosos = ctx.relojes.filter(function (x) { return !x.fiable; });
      reglas.push({
        id: "REG-07",
        nombre: T("val.tituloReg07", "Tempo confirmado antes de validar"),
        estado: dudosos.length ? "pendiente" : "ok",
        /* El texto se ajusta al número: con uno solo dice «el tempo de X», y
         * con varios «los tempos de X e Y». La versión con una lista suelta
         * («El tempo de A, B no está confirmado») se lee mal en cuanto hay
         * más de uno, que es justo cuando más importa. */
        detalle: dudosos.length
          ? (dudosos.length === 1
              ? T("val.tempoDudosoUno",
                  { n: dudosos[0].tema, r: dudosos[0].resumen },
                  "El tempo de «{n}» ({r}) no está confirmado.")
              : T("val.tempoDudosoVarios", { n: listaNombres(dudosos) },
                  "Los tempos de {n} no están confirmados.")) +
            T("val.octava",
              " Con una ambigüedad de octava sin resolver, el BPM puede ser la " +
              "mitad o el doble. Corrígelo a mano en Análisis → Reloj musical " +
              "antes de dar esto por bueno.")
          : T("val.tempoOk", { n: ctx.relojes.length },
              "Los {n} tema(s) tienen el tempo confirmado y sin ambigüedad " +
              "pendiente."),
        fuente: "Punto 27 · reloj musical"
      });
    }

    /* ---- REG-05: contenido de la música (MUS-04) — dato humano ---- */
    reglas.push({
      id: "REG-05", nombre: T("validacion.nombreReg05", "Contenido de la música (letras/temas)"),
      estado: "pendiente",
      detalle: T("validacion.revisionHumana"),
      fuente: fuenteGeneral(ctx)
    });

    /* ---- REG-06: formato de entrega (MUS-05) ---- */
    reglas.push({
      id: "REG-06", nombre: T("validacion.nombreReg06", "Formato de entrega (WAV o MP3)"),
      estado: dur ? "ok" : "pendiente",
      detalle: dur
        ? T("validacion.exportadoWAV")
        : T("validacion.sinComposicionExportada"),
      fuente: fuenteGeneral(ctx, "Entrega")
    });

    /* ---- Resumen: ✓ / ⚠ / ✕ derivado de reglas ---- */
    var resumen;
    var noCumple = reglas.filter(function (r) { return r.estado === "no_cumple"; });
    var ajustes = reglas.filter(function (r) { return r.estado === "ajuste"; });
    if (noCumple.length) {
      /* Solo cuentan propuestas ACCIONABLES: «ampliar_fuera» es un
       * placeholder informativo (no resuelve nada al pulsarlo), así que
       * con él solito el veredicto es ✕ no_compatible, no ⚠ adaptable. */
      var utiles = (ctx.propuestas_adapt && ctx.propuestas_adapt.propuestas)
        ? ctx.propuestas_adapt.propuestas.filter(function (p) {
            return p.tipo !== "ampliar_fuera";
          })
        : [];
      resumen = dur !== null && dur !== undefined && utiles.length
        ? "adaptable"        // ⚠ fuera de rango pero con propuestas reales
        : "no_compatible";   // ✕ fuera de rango sin propuestas aplicables
    } else if (ajustes.length) {
      resumen = "adaptable";
    } else {
      var reg01 = reglas[0];
      resumen = (reg01 && reg01.estado === "ok") ? "compatible" : "pendiente";
    }

    return {
      momento: new Date().toISOString(),
      resumen: resumen,           // compatible | adaptable | no_compatible | pendiente
      reglas: reglas,
      reglamento: ctx.proyecto.reglamento
        ? { temporada: ctx.proyecto.reglamento.temporada,
            version: ctx.proyecto.reglamento.version }
        : null,
      nota: T("validacion.notaDeterminista",
              "Validación determinista. La IA, si hay, solo explica este resultado.")
    };
  }

  return { validar: validar };
})();
