/* MusicDetectStudio — Adaptation Engine (determinista).
 * Si la composición no entra en el rango reglamentario, propone soluciones
 * en puntos MUSICALES (silencios, frases, cambios de sección) — nunca un
 * corte seco por el segundo exacto como única opción. Explica; el usuario
 * decide. */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.adaptacion = (function () {

  var PESO = { silencio: 0, estructura: 1, energia: 2, forzado: 6 };

  /* Puntos de corte de un tema, mapeados al local del fragmento. */
  function puntosDelFragmento(frag, analisisTema) {
    if (!analisisTema || !analisisTema.puntos_corte) return [];
    var pts = [];
    analisisTema.puntos_corte.forEach(function (p) {
      if (p.t > frag.inicio + 0.5 && p.t < frag.fin - 0.5) {
        pts.push({
          t_local: +(p.t - frag.inicio).toFixed(2),
          t_tema: p.t,
          tipo: p.tipo,
          calidad: p.calidad,
          razon: p.razon
        });
      }
    });
    return pts;
  }

  /* Propuestas de reducción: recortar cola (y/o cabeza) en punto musical. */
  function propuestasRecorte(comp, analisis, delta, ideal) {
    var salidas = [];
    comp.fragmentos.forEach(function (frag, idx) {
      var d = frag.fin - frag.inicio;
      if (d <= 2) return;
      var puntos = puntosDelFragmento(frag, analisis[frag.temaId]);
      // recortar la cola hasta un punto musical
      puntos.forEach(function (p) {
        var restante = d - p.t_local;
        if (restante < 1) return;
        var durFinal = comp.fragmentos.reduce(function (s, f, i) {
          var dd = (i === idx) ? p.t_local : (f.fin - f.inicio);
          return s + dd;
        }, 0);
        // ajuste por fundidos
        durFinal -= comp.fragmentos.reduce(function (s, f, i) {
          return s + (f.transicion === "fundido" && i > 0 ? Math.min(f.fade_in || 0, (i === idx ? p.t_local : f.fin - f.inicio) / 2) : 0);
        }, 0);
        var esfuerzo = Math.abs(durFinal - ideal);
        salidas.push({
          tipo: "recortar_cola",
          fragmento: idx,
          tema: frag.temaNombre,
          punto: p,
          nuevo_fin_local: +p.t_local.toFixed(2),
          duracion_resultante: +durFinal.toFixed(1),
          desviacion_del_ideal: +esfuerzo.toFixed(1),
          penalizacion_natural: PESO[p.tipo] || 3,
          explicacion:
            "Recortar «" + frag.temaNombre + "» tras " +
            segundosATexto(p.t_tema) + " — punto musical: " + p.razon + "."
        });
      });
      // recortar la cabeza hasta un punto musical (quita delta en la base)
      puntos.forEach(function (p) {
        var nuevaDur = d - p.t_local;
        if (nuevaDur < 1) return;
        var durFinal = comp.fragmentos.reduce(function (s, f, i) {
          return s + (i === idx ? nuevaDur : (f.fin - f.inicio));
        }, 0);
        salidas.push({
          tipo: "recortar_cabeza",
          fragmento: idx,
          tema: frag.temaNombre,
          punto: p,
          nuevo_inicio_local: +(frag.inicio + p.t_local).toFixed(2),
          duracion_resultante: +durFinal.toFixed(1),
          desviacion_del_ideal: +Math.abs(durFinal - ideal).toFixed(1),
          penalizacion_natural: (PESO[p.tipo] || 3) + 1,
          explicacion:
            T("ad.entrarEn", { n: frag.temaNombre,
                               s: segundosATexto(p.t_tema), r: p.razon },
              "Entrar en «{n}» por {s} — punto musical: {r}.")
        });
      });
    });
    // corte seco SOLO como último recurso, marcado como no natural
    var dur0 = compDur(comp);
    salidas.push({
      tipo: "corte_forzado",
      fragmento: comp.fragmentos.length - 1,
      tema: (comp.fragmentos[comp.fragmentos.length - 1] || {}).temaNombre || "",
      duracion_resultante: +(dur0 - Math.max(0, dur0 - ideal)).toFixed(1),
      desviacion_del_ideal: +Math.abs((dur0 - Math.max(0, dur0 - ideal)) - ideal).toFixed(1),
      penalizacion_natural: PESO.forzado,
      explicacion:
        "Corte seco en " + segundosATexto(Math.max(0, dur0 - (dur0 - ideal))) +
        " (NO es un punto musical natural — solo si no hay mejor opción)."
    });
    return salidas;
  }

  /* Propuestas de ampliación: extender fragmento dentro del tema fuente,
   * o repetir un fragmento corto. */
  function propuestasAmpliacion(comp, temas, delta, ideal) {
    var salidas = [];
    comp.fragmentos.forEach(function (frag, idx) {
      var disponible = (frag.duracion_tema_fuente || Infinity) - frag.fin;
      if (disponible >= delta - 0.01) {
        salidas.push({
          tipo: "ampliar_cola",
          fragmento: idx,
          tema: frag.temaNombre,
          segundos_a_sumar: +delta.toFixed(1),
          nuevo_fin_local: +(frag.fin + delta).toFixed(2),
          duracion_resultante: +(compDur(comp) + delta).toFixed(1),
          desviacion_del_ideal: 0,
          penalizacion_natural: 1,
          explicacion:
            "Alargar «" + frag.temaNombre + "» " + delta.toFixed(1) +
            " s hacia adelante (el tema fuente tiene material suficiente)."
        });
      }
      // repetir fragmento completo (loop) si es largo de por sí
      var d = frag.fin - frag.inicio;
      if (d >= 8 && delta <= d) {
        salidas.push({
          tipo: "repetir_fragmento",
          fragmento: idx,
          tema: frag.temaNombre,
          segundos_a_sumar: +delta.toFixed(1),
          duracion_resultante: +(compDur(comp) + delta).toFixed(1),
          desviacion_del_ideal: 0,
          penalizacion_natural: 2,
          explicacion:
            T("ad.repetir", { n: frag.temaNombre, d: delta.toFixed(1) },
              "Repetir el fragmento de «{n}» (+{d} s): extensión musical " +
              "natural.")
        });
      }
    });
    return salidas;
  }

  function compDur(comp) {
    return MDS.motores.composicion.duracion(comp);
  }

  function segundosATexto(s) {
    s = Math.max(0, Math.round(s));
    var m = Math.floor(s / 60), r = s % 60;
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  function ordenarYLimitar(propuestas) {
    return propuestas
      .map(function (p) {
        p.puntuacion = (p.desviacion_del_ideal || 0) +
                       (p.penalizacion_natural || 0) * 2;
        return p;
      })
      .sort(function (a, b) { return a.puntuacion - b.puntuacion; })
      .slice(0, 6);
  }

  function adaptar(comp, rango, temas) {
    var dur = compDur(comp);
    var resultado = {
      duracion_actual: +dur.toFixed(1),
      rango: rango,
      estado: "dentro",
      delta: 0,
      propuestas: [],
      mensajes: []
    };

    if (!rango || rango.estado !== "confirmado") {
      resultado.estado = "sin_dato_reglamentario";
      resultado.mensajes.push(
        T("ad.sinRango", "No hay rango oficial confirmado para esta combinación: no se ") +
        "adapta a ciegas. Consulta la sección Reglamento."
      );
      return resultado;
    }

    var min = rango.min_s, max = rango.max_s;
    var analisis = {};
    (temas || []).forEach(function (t) {
      if (t.analisis) analisis[t.id] = t.analisis;
    });

    if (dur > max) {
      var delta = +(dur - max).toFixed(1);
      var ideal = rango.objetivo_max_s !== null && rango.objetivo_max_s !== undefined
        ? rango.objetivo_max_s
        : (rango.objetivo_s !== null && rango.objetivo_s !== undefined
            ? rango.objetivo_s : (min + max) / 2);
      resultado.estado = "fuera";
      resultado.delta = -delta;
      resultado.propuestas = ordenarYLimitar(
        propuestasRecorte(comp, analisis, delta, ideal)
      );
      resultado.mensajes.push(
        T("ad.excedeMax", { a: segundosATexto(dur), b: segundosATexto(max),
                            d: delta },
          "Composición actual: {a} — excede el máximo ({b}) en {d} s.")
      );
      resultado.mensajes.push(
        "Se proponen cortes en puntos musicales; NO se recorta por el " +
        "segundo exacto salvo que tú lo elijas."
      );
    } else if (dur < min) {
      var delta2 = +(min - dur).toFixed(1);
      var ideal2 = rango.objetivo_s !== null && rango.objetivo_s !== undefined
        ? rango.objetivo_s : min;
      resultado.estado = "fuera";
      resultado.delta = delta2;
      resultado.propuestas = ordenarYLimitar(
        propuestasAmpliacion(comp, temas, delta2, ideal2)
      );
      resultado.mensajes.push(
        "Composición actual: " + segundosATexto(dur) + " — por debajo del " +
        "mínimo (" + segundosATexto(min) + "); faltan " + delta2 + " s."
      );
      if (!resultado.propuestas.length) {
        resultado.propuestas.push({
          tipo: "ampliar_fuera",
          explicacion:
            "No hay material en los temas aportados para alcanzar el " +
            "mínimo. Amplía fragmentos o añade música.",
          desviacion_del_ideal: delta2,
          penalizacion_natural: 0
        });
      }
    } else if (dur < min + 2 || dur > max - 2) {
      resultado.estado = "limite";
      resultado.mensajes.push(
        T("ad.pegado", { a: segundosATexto(dur), b: segundosATexto(min),
                         c: segundosATexto(max) },
          "Dentro del rango pero pegado al límite ({a} / {b}–{c}).")
      );
    } else {
      resultado.mensajes.push(
        T("ad.enRango", { a: segundosATexto(dur), b: segundosATexto(min),
                          c: segundosATexto(max) },
          "La duración ({a}) está dentro del rango permitido ({b}–{c}).")
      );
    }
    return resultado;
  }

  return { adaptar: adaptar, segundosATexto: segundosATexto };
})();
