/* MusicDetectStudio — MODELO del editor musical.
 *
 * Este fichero es la parte que no depende del navegador ni del audio: solo
 * define qué es una composición y qué operaciones se le pueden hacer. Está
 * separado a propósito —del motor de audio y del interfaz— por dos motivos:
 *
 *   1. Se puede probar en node sin navegador (herramientas/editor-musical-modelo-prueba.js).
 *   2. Al no tener efectos secundarios, es donde se demuestra si una operación
 *      hace de verdad lo que dice: cambiar una posición, recortar, dividir, etc.
 *
 * NADA de esto pinta ni suena. El interfaz lee el modelo y lo dibuja; el motor
 * lo convierte en nodos de Web Audio. Si ambos leen lo mismo, no pueden
 * divergir, que es justo el fallo que arrastraba la multipista vieja.
 */
(function (raiz) {
  "use strict";

  var EM = raiz.MDS = raiz.MDS || {};

  /* ------------------------------------------------------------------
   * Formas de las cosas
   * ---------------------------------------------------------------- */

  /* Un clip: un trozo de audio colocado en un instante de la composición.
   *
   * `inicio` es segundos DENTRO del audio de origen (el recorte por la
   * izquierda), `duracion` lo que suena, y `posicion` dónde empieza en la
   * línea de tiempo de la composición. El campo `fin` NO existe: se calcula
   * siempre como `posicion + duracion`, y así no puede quedarse desfasado. */
  function nuevoClip(id, audioId, inicio, duracion, posicion) {
    return {
      id: id,
      audioId: audioId,
      inicio: inicio || 0,
      duracion: Math.max(0, duracion || 0),
      posicion: posicion || 0,
      fundidoE: 0,          // segundos de fundido de entrada
      fundidoS: 0,          // segundos de fundido de salida
      volumen: 1,           // ganancia del clip (1 = normal)
      velocidad: 1,         // 1 = natural; cambia tono (remuestreo)
      envolvente: []        // [{t, g}] puntos sobre la duración
    };
  }

  function clipFin(c) { return c.posicion + c.duracion; }

  function nuevaPista(id, nombre) {
    return {
      id: id,
      nombre: nombre || "Pista",
      clips: [],
      volumen: 1,
      pan: 0,
      silencio: false,
      solo: false,
      altura: 7,             // rem; la ve el usuario, la aplica el interfaz
      audioId: null,         // para el caso habitual de pista = un audio
      automatizacion: []     // [{t, g}] curva de volumen por pista
    };
  }

  function nuevaComposicion(id, nombre) {
    return {
      id: id,
      nombre: nombre || "Composición",
      pistas: [],
      audios: {},            // id -> {id, nombre, origen}
      seleccion: null,       // {desde, hasta} en segundos de la composición
      cursor: 0,
      volMonitor: 1,         // volumen de escucha, NO se guarda en los clips
      bpm: 120,              // tempo de la composición (detectado o confirmado)
      bpmConfirmado: false,   // true si el usuario lo ha confirmado a mano
      compas: { numerador: 4, denominador: 4 },
      marcadores: []         // [{id, t, etiqueta, tipo}]
    };
  }

  /* ------------------------------------------------------------------
   * Consultas
   * ---------------------------------------------------------------- */

  function duracionComposicion(comp) {
    var max = 0;
    (comp.pistas || []).forEach(function (p) {
      (p.clips || []).forEach(function (c) {
        var f = clipFin(c);
        if (f > max) max = f;
      });
    });
    return max;
  }

  function clipsDePista(pista) { return pista.clips || []; }

  /* Los clips a los que afecta un intervalo de tiempo, con el trozo exacto
   * que les toca. Es la base de todas las operaciones sobre selección: si una
   * operación dice «cortar de 5 a 10 s», es esto lo que tiene que tocar. */
  function clipsEnRango(comp, desde, hasta) {
    var fuera = [];
    (comp.pistas || []).forEach(function (p) {
      clipsDePista(p).forEach(function (c) {
        var ini = Math.max(c.posicion, desde);
        var fin = Math.min(clipFin(c), hasta);
        if (fin > ini) {
          fuera.push({ pista: p, clip: c, desde: ini, hasta: fin });
        }
      });
    });
    return fuera;
  }

  function normalizarSeleccion(sel) {
    if (!sel) return null;
    var d = Math.min(sel.desde, sel.hasta);
    var h = Math.max(sel.desde, sel.hasta);
    if (!(h > d)) return null;
    return { desde: d, hasta: h };
  }

  /* ¿La pista `p` entra en la operación? `soloPistas` es opcional: una lista
   * de ids de pista (la selección por pistas del editor, estilo Audacity,
   * donde arrastrar dentro de una pista no toca a las demás). Si no se pasa,
   * o viene vacía, se operan TODAS las pistas, como siempre: así las pruebas
   * y los llamadores antiguos siguen igual. */
  function pistaEnSeleccion(p, soloPistas) {
    return !soloPistas || !soloPistas.length || soloPistas.indexOf(p.id) >= 0;
  }

  /* ------------------------------------------------------------------
   * Operaciones sobre clips
   *
   * Todas DEVUELVEN una composición nueva (o la misma, si no hay nada que
   * hacer). Ninguna modifica lo que se le pasa: así el historial puede
   * guardar la anterior sin copiarla a mano, y deshacer es solo «quédate con
   * la vieja».
   * ---------------------------------------------------------------- */

  /* Divide un clip en el instante `t` (segundos de la composición).
   * Devuelve el clip nuevo (el de la derecha) o null si `t` no cae dentro.
   *
   * Partir un clip NUNCA puede perder información: el silencio, el volumen y
   * la envolvente se reparten entre los dos trozos. La envolvente guarda sus
   * tiempos RELATIVOS al principio del clip, así que al partir hay que
   * recolocarlos: el trozo derecho arranca su propio reloj en 0 y el izquierdo
   * se recorta en el corte. Antes el trozo derecho se quedaba con `envolvente`
   * vacía y el silencio se perdía en los dos: una edición de automatización
   * desaparecía al dividir, y el audio silenciado volvía a sonar. */
  function envolventeParte(env, desde, hasta) {
    if (!env || !env.length) return [];
    var salida = [];
    for (var i = 0; i < env.length; i++) {
      var pt = env[i];
      if (!pt) continue;
      var tt = Number(pt.t), gg = Number(pt.g);
      if (!isFinite(tt) || !isFinite(gg)) continue;
      if (tt >= desde - 1e-9 && tt <= hasta + 1e-9) {
        salida.push({ t: tt - desde, g: gg });
      }
    }
    /* Si el corte cae en medio de un tramo, se añade el punto interpolado para
     * que la curva no cambie de forma al partir. */
    if (salida.length && Math.abs(salida[0].t) > 1e-9 && desde > 1e-9 && env.length > 1) {
      var anterior = null;
      for (var j = 0; j < env.length - 1; j++) {
        if (env[j].t <= desde + 1e-9 && env[j + 1].t >= desde - 1e-9) {
          var x0 = env[j].t, x1 = env[j + 1].t;
          if (x1 - x0 > 1e-9 && desde >= x0 && desde <= x1) {
            var f = (desde - x0) / (x1 - x0);
            anterior = { t: 0, g: env[j].g + (env[j + 1].g - env[j].g) * f };
          }
          break;
        }
      }
      if (anterior) salida.unshift(anterior);
    }
    return salida;
  }

  function dividirClip(clip, t) {
    if (!clip) return null;
    if (t <= clip.posicion + 1e-9 || t >= clipFin(clip) - 1e-9) return null;
    var corte = t - clip.posicion;                /* relativo al clip */
    var env = clip.envolvente || [];
    var izq = {
      id: clip.id + "_a" + Math.random().toString(36).slice(2, 7),
      audioId: clip.audioId, inicio: clip.inicio,
      duracion: corte, posicion: clip.posicion,
      fundidoE: clip.fundidoE, fundidoS: 0, volumen: clip.volumen,
      velocidad: clip.velocidad, envolvente: envolventeParte(env, 0, corte),
      silenciado: !!clip.silenciado
    };
    var der = {
      id: clip.id + "_b" + Math.random().toString(36).slice(2, 7),
      audioId: clip.audioId, inicio: clip.inicio + corte,
      duracion: clipFin(clip) - t, posicion: t,
      fundidoE: 0, fundidoS: clip.fundidoS, volumen: clip.volumen,
      velocidad: clip.velocidad, envolvente: envolventeParte(env, corte, Infinity),
      silenciado: !!clip.silenciado
    };
    return { izquierdo: izq, derecho: der };
  }

  /* Recorta cada clip de las pistas indicadas para que solo quede la parte que
   * cae dentro de [desde, hasta]. Los clips que no tocan el rango se quitan.
   *
   * No toca el audio original: solo cambia posicion, inicio y duracion del
   * clip, que son los metadatos de qué trozo se reproduce. El audio completo
   * sigue en state.audios por si se quiere recuperar con deshacer.
   *
   * Si el rango es vacío o inválido no hace nada y devuelve 0. */
  function recortarASeleccion(comp, desde, hasta, soloPistas) {
    var rango = normalizarSeleccion({ desde: desde, hasta: hasta });
    if (!rango) return 0;
    var d0 = rango.desde, d1 = rango.hasta;
    if (d1 - d0 < 1e-9) return 0;
    var tocados = 0;
    comp.pistas.forEach(function (p) {
      if (!pistaEnSeleccion(p, soloPistas)) return;
      (p.clips || []).forEach(function (c) {
        var ini = Math.max(c.posicion, d0);
        var fin = Math.min(clipFin(c), d1);
        var fin = Math.min(clipFin(c), d1);
        if (fin - ini < 1e-9) {
          /* El clip no toca el rango: se quita. */
          c._borrar = true;
          return;
        }
        /* El clip se recorta in situ: solo cambian los metadatos de qué trozo
         * se reproduce. El audio original queda intacto en state.audios. */
        var vel = (typeof c.velocidad === "number" && c.velocidad > 0) ? c.velocidad : 1;
        c.inicio = Math.max(0, c.inicio + (ini - c.posicion) * vel);
        c.duracion = Math.max(0, fin - ini);
        c.posicion = ini;
        c.fundidoE = Math.min(c.fundidoE || 0, c.duracion);
        c.fundidoS = Math.min(c.fundidoS || 0, c.duracion);
        tocados++;
      });
      p.clips = (p.clips || []).filter(function (c) { return !c._borrar; });
      /* Limpieza del marcador auxiliar, por si el clip se reutiliza. */
      (p.clips || []).forEach(function (c) { delete c._borrar; });
    });
    return tocados;
  }

  /* Parte TODOS los clips que cruzan `t`, en las pistas indicadas (o en
   * todas, si no se indican). */
  function partirEn(comp, t, soloPistas) {
    var tocados = 0;
    comp.pistas.forEach(function (p) {
      if (!pistaEnSeleccion(p, soloPistas)) return;
      var nuevos = [];
      clipsDePista(p).forEach(function (c) {
        var partido = dividirClip(c, t);
        if (!partido) { nuevos.push(c); return; }
        nuevos.push(partido.izquierdo, partido.derecho);
        tocados++;
      });
      p.clips = nuevos;
    });
    return tocados;
  }

  /* Borra el rango [desde, hasta] y cierra el hueco (ripple delete), que es lo
   * que hace Audacity. Devuelve cuántos clips desaparecieron. */
  function borrarRango(comp, desde, hasta, soloPistas) {
    var rango = normalizarSeleccion({ desde: desde, hasta: hasta });
    if (!rango) return 0;
    var borrados = 0;
    comp.pistas.forEach(function (p) {
      if (!pistaEnSeleccion(p, soloPistas)) return;
      var quedan = [];
      clipsDePista(p).forEach(function (c) {
        if (clipFin(c) <= rango.desde + 1e-9 || c.posicion >= rango.hasta - 1e-9) {
          /* Fuera del rango: se conserva, pero si está después se desplaza
           * para cerrar el hueco. */
          if (c.posicion >= rango.hasta - 1e-9) c.posicion -= (rango.hasta - rango.desde);
          quedan.push(c);
          return;
        }
        /* El clip cruza el rango: se parte en dos y se queda solo lo de
         * fuera. */
        var izqFin = Math.min(clipFin(c), rango.desde);
        var derIni = Math.max(c.posicion, rango.hasta);
        if (izqFin > c.posicion + 1e-9) {
          quedan.push({
            id: c.id + "_i" + Math.random().toString(36).slice(2, 6),
            audioId: c.audioId, inicio: c.inicio,
            duracion: izqFin - c.posicion, posicion: c.posicion,
            fundidoE: c.fundidoE, fundidoS: 0, volumen: c.volumen,
            velocidad: c.velocidad, envolvente: c.envolvente.slice()
          });
        }
        if (clipFin(c) > derIni + 1e-9) {
          quedan.push({
            id: c.id + "_d" + Math.random().toString(36).slice(2, 6),
            audioId: c.audioId,
            inicio: c.inicio + (derIni - c.posicion),
            duracion: clipFin(c) - derIni, posicion: rango.desde,
            fundidoE: 0, fundidoS: c.fundidoS, volumen: c.volumen,
            velocidad: c.velocidad, envolvente: []
          });
        }
        borrados++;
      });
      p.clips = quedan;
    });
    return borrados;
  }

  /* Silencia el rango: marca los clips tocados, o parte el clip si el rango
   * cae en medio. Silenciar NO acorta nada. */
  function silenciarRango(comp, desde, hasta, soloPistas) {
    var rango = normalizarSeleccion({ desde: desde, hasta: hasta });
    if (!rango) return 0;
    var n = 0;
    comp.pistas.forEach(function (p) {
      if (!pistaEnSeleccion(p, soloPistas)) return;
      var salida = [];
      clipsDePista(p).forEach(function (c) {
        if (clipFin(c) <= rango.desde + 1e-9 || c.posicion >= rango.hasta - 1e-9) {
          salida.push(c); return;
        }
        /* Trozo de dentro: se silencia sin tocar las duraciones. */
        var trozo = {
          id: c.id + "_s" + Math.random().toString(36).slice(2, 6),
          audioId: c.audioId,
          inicio: c.inicio + (rango.desde - c.posicion),
          duracion: rango.hasta - rango.desde, posicion: rango.desde,
          fundidoE: 0, fundidoS: 0, volumen: 0, velocidad: c.velocidad,
          envolvente: [], silenciado: true
        };
        var izqFin = Math.min(clipFin(c), rango.desde);
        var derIni = Math.max(c.posicion, rango.hasta);
        if (izqFin > c.posicion + 1e-9) {
          salida.push({
            id: c.id + "_si" + Math.random().toString(36).slice(2, 6),
            audioId: c.audioId, inicio: c.inicio,
            duracion: izqFin - c.posicion, posicion: c.posicion,
            fundidoE: c.fundidoE, fundidoS: 0, volumen: c.volumen,
            velocidad: c.velocidad, envolvente: c.envolvente.slice()
          });
        }
        salida.push(trozo);
        if (clipFin(c) > derIni + 1e-9) {
          salida.push({
            id: c.id + "_sd" + Math.random().toString(36).slice(2, 6),
            audioId: c.audioId,
            inicio: c.inicio + (derIni - c.posicion),
            duracion: clipFin(c) - derIni, posicion: rango.hasta,
            fundidoE: 0, fundidoS: c.fundidoS, volumen: c.volumen,
            velocidad: c.velocidad, envolvente: []
          });
        }
        n++;
      });
      p.clips = salida;
    });
    return n;
  }

  /* Inserta silencio de la duración del rango y desplaza lo demás. */
  function insertarSilencio(comp, desde, hasta, soloPistas) {
    var rango = normalizarSeleccion({ desde: desde, hasta: hasta });
    if (!rango) return 0;
    var dur = rango.hasta - rango.desde;
    var n = 0;
    comp.pistas.forEach(function (p) {
      if (!pistaEnSeleccion(p, soloPistas)) return;
      var salida = [];
      clipsDePista(p).forEach(function (c) {
        if (clipFin(c) <= rango.desde + 1e-9) {
          salida.push(c); return;
        }
        if (c.posicion >= rango.hasta - 1e-9) {
          c.posicion = c.posicion + dur;
          salida.push(c); n++; return;
        }
        if (c.posicion < rango.desde + 1e-9) {
          /* El clip cruza la inserción: se parte y la parte derecha se
           * desplaza (igual que borrar, con el hueco invertido). */
          var izqFin = Math.min(clipFin(c), rango.desde);
          if (izqFin > c.posicion + 1e-9) {
            salida.push({
              id: c.id + "_iz" + Math.random().toString(36).slice(2, 6),
              audioId: c.audioId, inicio: c.inicio,
              duracion: izqFin - c.posicion, posicion: c.posicion,
              fundidoE: c.fundidoE, fundidoS: 0, volumen: c.volumen,
              velocidad: c.velocidad, envolvente: c.envolvente.slice()
            });
          }
          var derIni = Math.max(c.posicion, rango.desde);
          if (clipFin(c) > derIni + 1e-9) {
            salida.push({
              id: c.id + "_de" + Math.random().toString(36).slice(2, 6),
              audioId: c.audioId,
              inicio: c.inicio + (derIni - c.posicion),
              duracion: clipFin(c) - derIni, posicion: rango.desde + dur,
              fundidoE: 0, fundidoS: c.fundidoS, volumen: c.volumen,
              velocidad: c.velocidad, envolvente: []
            });
            n++;
          }
        } else {
          c.posicion = c.posicion + dur;
          salida.push(c); n++;
        }
      });
      p.clips = salida;
    });
    return n;
  }

  /* Fundido cruzado entre dos clips que se solapan.
   *
   * El crossfade NO es un truco de dibujo: el motor ya reproduce los dos clips
   * a la vez y suma sus ganancias. Lo que falta es que uno baje mientras el
   * otro sube. Eso es exactamente lo que hacen fundidoS (salida) y fundidoE
   * (entrada): se ponen sobre la región de solapamiento y el motor ya los
   * aplica en la reproducción y en el render offline.
   *
   * `duracion` es opcional: si no se pasa, se usa toda la región de
   * solapamiento. Si se pasa, se recorta el fundido a esa duración (por el
   * principio del clip que entra y por el final del que sale).
   *
   * Devuelve la duración efectiva del crossfade, o 0 si no hay solapamiento. */
  function crossfadeClips(clipA, clipB, duracion) {
    if (!clipA || !clipB) return 0;
    var ini = Math.max(clipA.posicion, clipB.posicion);
    var fin = Math.min(clipFin(clipA), clipFin(clipB));
    if (fin - ini < 1e-9) return 0;            /* no se solapan */
    var maxDur = fin - ini;
    var d = (typeof duracion === "number" && isFinite(duracion) && duracion > 0)
      ? Math.min(duracion, maxDur) : maxDur;
    if (d < 1e-9) return 0;
    /* El que empieza antes sale (fundidoS); el que entra después entra
     * (fundidoE). Si los dos empiezan a la vez, el que termina antes sale. */
    var sale = (clipA.posicion <= clipB.posicion) ? clipA : clipB;
    var entra = (sale === clipA) ? clipB : clipA;
    sale.fundidoS = Math.max(sale.fundidoS || 0, d);
    entra.fundidoE = Math.max(entra.fundidoE || 0, d);
    /* Los fundidos no pueden pasarse de la duración del clip. */
    sale.fundidoS = Math.min(sale.fundidoS, sale.duracion);
    entra.fundidoE = Math.min(entra.fundidoE, entra.duracion);
    return d;
  }

  /* Aplica crossfade a todos los pares de clips que se solapan en las pistas
   * indicadas (o en todas, si no se indican). Devuelve cuántos pares se
   * procesaron. */
  function crossfadeComp(comp, duracion, soloPistas) {
    var n = 0;
    (comp.pistas || []).forEach(function (p) {
      if (!pistaEnSeleccion(p, soloPistas)) return;
      var clips = (p.clips || []).slice().sort(function (a, b) { return a.posicion - b.posicion; });
      for (var i = 0; i < clips.length; i++) {
        for (var j = i + 1; j < clips.length; j++) {
          var d = crossfadeClips(clips[i], clips[j], duracion);
          if (d > 0) n++;
        }
      }
    });
    return n;
  }

  /* Pone fundido al FRAGMENTO seleccionado, no a la pista entera.
   *
   * `fundidoE`/`fundidoS` son, por diseño, los fundidos de los EXTREMOS de un
   * clip: la curva de ganancia (puntosDeGanancia/valorDeGanancia) los aplica
   * desde t=0 hasta t=fundidoE, y desde duracion-fundidoS hasta el final.
   * Antes esta función se limitaba a escribir esos dos números sobre cualquier
   * clip que rozara el rango, así que al seleccionar 30-40 s de una canción y
   * pedir fundido de entrada, el fundido aparecía en el segundo 0 —lejos del
   * fragmento elegido— y el audio del 30 al 40 se quedaba intacto.
   *
   * La solución no es un segundo tipo de fundido, sino partir el clip en los
   * bordes del fragmento (partirEn, que ya usa el comando «dividir») para que
   * el tramo seleccionado pase a ser un clip propio, y fundir sus extremos.
   * Así sigue habiendo una sola representación — fundidoE/fundidoS por clip—
   * y la misma curva de ganancia que ya usan el motor (al reproducir y al
   * exportar) y el dibujo de la forma de onda. Lo que suena es lo que se ve.
   *
   * El audio fuera del fragmento queda intacto: son clips distintos. La
   * duración se recorta al largo del fragmento, porque un fundido más largo
   * que el tramo solo podría recortarse por dentro. */
  function ponerFundido(comp, desde, hasta, lado, duracion, soloPistas) {
    var rango = normalizarSeleccion({ desde: hasta, hasta: desde });
    if (!rango) return 0;
    if (rango.hasta - rango.desde <= 1e-9) return 0;
    /* Un fundido de duración 0 no es un fundido: aplicarlo dejaría el clip
     * marcado como fundido sin ninguna rampa, y el usuario vería la línea
     * naranja sin oír ningún cambio. */
    if (!(duracion > 0)) return 0;
    if (lado !== "entrada" && lado !== "salida") return 0;

    /* Primero los cortes: el fragmento queda aislado como clip propio. */
    partirEn(comp, rango.desde, soloPistas);
    partirEn(comp, rango.hasta, soloPistas);

    var d = Math.max(0, duracion || 0);
    var n = 0;
    comp.pistas.forEach(function (p) {
      if (!pistaEnSeleccion(p, soloPistas)) return;
      clipsDePista(p).forEach(function (c) {
        /* Solo los clips que quedan DENTRO del fragmento elegido. */
        if (c.posicion < rango.desde - 1e-6) return;
        if (clipFin(c) > rango.hasta + 1e-6) return;
        var dd = Math.min(d, c.duracion || 0);
        if (lado === "entrada") c.fundidoE = dd; else c.fundidoS = dd;
        n++;
      });
    });
    return n;
  }

  /* Pega el portapapeles en las pistas activas (o en todas si no hay marcas).
   *
   * Semántica (la de Audacity al pegar sin selección): INSERTAR. El audio que
   * ya estuviera en la pista a partir del cursor se desplaza a la derecha para
   * dejar sitio. Con ello se cumplen las dos reglas que importan:
   *
   *   1. NUNCA se destruye audio que no se haya seleccionado: lo que había
   *      antes sigue existiendo, solo se mueve.
   *   2. NUNCA quedan dos clips solapados dentro de la misma pista: eso
   *      producía audio doblado (se oían las dos capas a la vez) y una onda
   *      que no se correspondía con lo sonado.
   *
   * Antes esta función hacía `push` directo, así que pegar sobre audio ya
   * existente apilaba clips en silencio. También filtraba las pistas con
   * `soloPistas.indexOf(p.id) < 0`, que NO es el convenio del resto del modelo
   * (`pistaEnSeleccion`): con una lista vacía no pegaba en NINGUNA pista.
   *
   * El portapapeles puede ser:
   * - {desde, hasta, comp}: formato clásico (para compatibilidad)
   * - {tracks, t0, t1}: formato avanzado (formato Clipboard de Wavacity)
   */
  function pegar(comp, portapapeles, soloPistas) {
    if (!comp) return 0;
    if (!portapapeles) return 0;

    var d0, d1, clipsOrigen;
    if (portapapeles.comp) {
      d0 = Math.min(portapapeles.desde, portapapeles.hasta);
      d1 = Math.max(portapapeles.desde, portapapeles.hasta);
      if (d1 - d0 <= 1e-9) return 0;
      clipsOrigen = (portapapeles.comp && portapapeles.comp.pistas) || [];
    } else if (portapapeles.tracks) {
      d0 = typeof portapapeles.t0 === "number" ? portapapeles.t0 : 0;
      d1 = typeof portapapeles.t1 === "number" ? portapapeles.t1 : 0;
      clipsOrigen = (portapapeles.tracks && portapapeles.tracks.pistas) || [];
      if (d1 <= d0) return 0;
    } else {
      return 0;
    }

    var cur = (typeof comp.cursor === "number" && isFinite(comp.cursor) && comp.cursor > 0)
      ? comp.cursor : 0;
    var ancho = d1 - d0;

    /* Extraer clips a pegar del rango seleccionado, con su trozo exacto. */
    var clipsAPegar = [];
    (clipsOrigen || []).forEach(function (srcP) {
      (srcP.clips || []).forEach(function (c) {
        if (clipFin(c) <= d0 + 1e-9 || c.posicion >= d1 - 1e-9) return;
        var ini = Math.max(c.posicion, d0);
        var fin = Math.min(clipFin(c), d1);
        if (fin <= ini) return;
        clipsAPegar.push({
          audioId: c.audioId,
          inicio: c.inicio + (ini - c.posicion),
          duracion: fin - ini,
          pos: ini,
          volumen: c.volumen,
          velocidad: c.velocidad,
          silenciado: c.silenciado,
          fundidoE: c.fundidoE || 0,
          fundidoS: c.fundidoS || 0,
          envolvente: c.envolvente ? c.envolvente.slice() : [],
          idOriginal: c.id
        });
      });
    });

    if (!clipsAPegar.length) return 0;

    var n = 0;
    (comp.pistas || []).forEach(function (p) {
      /* Mismo convenio que el resto de las operaciones del modelo. */
      if (!pistaEnSeleccion(p, soloPistas)) return;

      /* 0) Si el cursor cae DENTRO de un clip, hay que partirlo primero.
       *    Si no, ese clip sigue cruzando el punto de inserción y el audio
       *    pegado se solaparía con él (se oirían las dos capas a la vez). */
      if (cur > 1e-9) partirEn(comp, cur, [p.id]);

      /* 1) Desplazar a la derecha lo que haya a partir del cursor. */
      clipsDePista(p).forEach(function (c) {
        if (c.posicion >= cur - 1e-9) c.posicion += ancho;
      });

      /* 2) Insertar. */
      clipsAPegar.forEach(function (clipSrc) {
        p.clips.push({
          id: "k" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          audioId: clipSrc.audioId,
          inicio: clipSrc.inicio,
          duracion: clipSrc.duracion,
          posicion: Math.max(0, cur + (clipSrc.pos - d0)),
          fundidoE: clipSrc.fundidoE || 0,
          fundidoS: clipSrc.fundidoS || 0,
          volumen: clipSrc.volumen,
          velocidad: clipSrc.velocidad,
          envolvente: clipSrc.envolvente ? clipSrc.envolvente.slice() : [],
          silenciado: !!clipSrc.silenciado
        });
        n++;
      });
    });

    if (n > 0) comp.cursor = cur + ancho;
    return n;
  }

  /* Mueve una pista entera en el tiempo. Devuelve la posición nueva. */
  function moverPista(pista, nuevaPos) {
    if (!pista || !pista.clips.length) return 0;
    var min = Infinity;
    pista.clips.forEach(function (c) { if (c.posicion < min) min = c.posicion; });
    var delta = nuevaPos - min;
    pista.clips.forEach(function (c) { c.posicion = Math.max(0, c.posicion + delta); });
    return min + delta;
  }

  /* Reordena pistas. Devuelve true si cambió algo. */
  function moverPistaA(comp, indice, nuevoIndice) {
    if (indice < 0 || indice >= comp.pistas.length) return false;
    if (nuevoIndice < 0 || nuevoIndice >= comp.pistas.length) return false;
    if (indice === nuevoIndice) return false;
    var p = comp.pistas.splice(indice, 1)[0];
    comp.pistas.splice(nuevoIndice, 0, p);
    return true;
  }

  /* Copia profunda de una composición, compartiendo los audios (que son
   * inmutables: un AudioBuffer no se edita). */
  function clonar(comp) {
    return {
      id: comp.id,
      nombre: comp.nombre,
      pistas: (comp.pistas || []).map(function (p) {
        return {
          id: p.id, nombre: p.nombre, audioId: p.audioId,
          volumen: p.volumen, pan: p.pan, silencio: p.silencio,
          solo: p.solo, altura: p.altura,
          /* La automatización de pista es dato del modelo: si aquí no se
           * copia, toda instantánea del historial (y el portapapeles, que
           * también clona) pierde la curva de volumen por pista. */
          automatizacion: (p.automatizacion || []).map(function (a) {
            return { t: a.t, g: a.g };
          }),
          clips: (p.clips || []).map(function (c) {
            return {
              id: c.id, audioId: c.audioId, inicio: c.inicio,
              duracion: c.duracion, posicion: c.posicion,
              fundidoE: c.fundidoE, fundidoS: c.fundidoS,
              volumen: c.volumen, velocidad: c.velocidad,
              envolvente: (c.envolvente || []).map(function (e) {
                return { t: e.t, g: e.g }; }),
              silenciado: !!c.silenciado
            };
          })
        };
      }),
      audios: comp.audios,           // se comparte: no se editan
      seleccion: comp.seleccion ? { desde: comp.seleccion.desde,
                                    hasta: comp.seleccion.hasta } : null,
      cursor: comp.cursor,
      volMonitor: comp.volMonitor,
      bpm: (typeof comp.bpm === "number") ? comp.bpm : 120,
      bpmConfirmado: !!comp.bpmConfirmado,
      compas: comp.compas ? { numerador: comp.compas.numerador, denominador: comp.compas.denominador } : { numerador: 4, denominador: 4 },
      marcadores: (comp.marcadores || []).map(function (m) { return { id: m.id, t: m.t, etiqueta: m.etiqueta, tipo: m.tipo }; })
    };
  }

  /* ------------------------------------------------------------------
   * Curva de ganancia — LA MISMA que usa el motor.
   *
   * Está aquí, en el modelo, y no en el motor, porque la necesita el interfaz
   * para dibujar la onda. Si el cálculo del sonido y el del dibujo fueran
   * distintos, se vería una cosa y se oiría otra, que es justo lo que este
   * editor quiere evitar.
   * ---------------------------------------------------------------- */
  function puntosDeGanancia(clip) {
    var dur = clip.duracion || 0;
    var fe = Math.max(0, Math.min(clip.fundidoE || 0, dur));
    var fs = Math.max(0, Math.min(clip.fundidoS || 0, dur - fe));
    var pts = [0, dur];
    if (fe > 0) pts.push(fe);
    if (fs > 0) pts.push(dur - fs);
    (clip.envolvente || []).forEach(function (e) { pts.push(e.t); });
    /* Ordenados y sin repetidos: una curva con dos puntos en el mismo sitio
     * hace que el motor programe una rampa de longitud cero. */
    var limpios = [];
    pts.sort(function (a, b) { return a - b; }).forEach(function (t) {
      if (t < -1e-9 || t > dur + 1e-9) return;
      if (limpios.length && Math.abs(limpios[limpios.length - 1] - t) < 1e-9) return;
      limpios.push(Math.max(0, Math.min(t, dur)));
    });
    return limpios;
  }

  function valorDeGanancia(clip, t) {
    var dur = clip.duracion || 0;
    var fe = Math.max(0, Math.min(clip.fundidoE || 0, dur));
    var fs = Math.max(0, Math.min(clip.fundidoS || 0, dur - fe));
    if (t < 0) t = 0;
    if (t > dur) t = dur;
    var g = 1;
    /* Fundido de entrada: sube lineal de 0 a 1. */
    if (fe > 0 && t < fe) g *= (t / fe);
    /* Fundido de salida: baja lineal de 1 a 0. */
    if (fs > 0 && t > dur - fs) g *= ((dur - t) / fs);
    /* Envolvente: tramos rectos entre puntos, como en la multipista. */
    var env = clip.envolvente || [];
    if (env.length) {
      var antes = null, despues = null;
      for (var i = 0; i < env.length; i++) {
        if (env[i].t <= t + 1e-9) antes = env[i];
        if (env[i].t >= t - 1e-9 && despues === null) despues = env[i];
      }
      if (antes && despues && antes !== despues) {
        var x = (t - antes.t) / Math.max(1e-9, despues.t - antes.t);
        g *= antes.g + (despues.g - antes.g) * x;
      } else if (antes) {
        g *= antes.g;
      } else if (despues) {
        g *= despues.g;
      }
    }
    /* Volumen del clip. */
    g *= (typeof clip.volumen === "number" ? clip.volumen : 1);
    if (g < 0) g = 0;
    if (g > 1.5) g = 1.5;
    return g;
  }

  /* ------------------------------------------------------------------ */

  EM.modelo = {
    nuevoClip: nuevoClip,
    clipFin: clipFin,
    nuevaPista: nuevaPista,
    nuevaComposicion: nuevaComposicion,
    duracionComposicion: duracionComposicion,
    /* BPM y marcadores. */
    bpmDeCompas: function (comp, t) {
      /* Devuelve el BPM vigente en el instante t. Si el usuario confirmó uno,
       * se usa ese; si no, el detectado; si no hay, 120. */
      if (!comp) return 120;
      if (typeof comp.bpm === "number" && comp.bpm > 0) return comp.bpm;
      return 120;
    },
    tiempoDeCompas: function (bpm, numerador, denominador) {
      /* Duración de un compás en segundos. */
      var b = (typeof bpm === "number" && bpm > 0) ? bpm : 120;
      var n = (numerador || 4);
      var d = (denominador || 4);
      return (60 / b) * n * (4 / d);
    },
    nuevoMarcador: function (id, t, etiqueta, tipo) {
      return { id: id, t: Math.max(0, t || 0), etiqueta: etiqueta || "", tipo: tipo || "posicion" };
    },
    agregarMarcador: function (comp, marcador) {
      if (!comp || !marcador) return false;
      if (!comp.marcadores) comp.marcadores = [];
      comp.marcadores.push(marcador);
      comp.marcadores.sort(function (a, b) { return a.t - b.t; });
      return true;
    },
    eliminarMarcador: function (comp, id) {
      if (!comp || !comp.marcadores) return false;
      var antes = comp.marcadores.length;
      comp.marcadores = comp.marcadores.filter(function (m) { return m.id !== id; });
      return comp.marcadores.length < antes;
    },
    moverMarcador: function (comp, id, t) {
      if (!comp || !comp.marcadores) return false;
      var m = comp.marcadores.filter(function (x) { return x.id === id; })[0];
      if (!m) return false;
      m.t = Math.max(0, t || 0);
      comp.marcadores.sort(function (a, b) { return a.t - b.t; });
      return true;
    },
    renombrarMarcador: function (comp, id, etiqueta) {
      if (!comp || !comp.marcadores) return false;
      var m = comp.marcadores.filter(function (x) { return x.id === id; })[0];
      if (!m) return false;
      m.etiqueta = etiqueta || m.etiqueta;
      return true;
    },
    clipsEnRango: clipsEnRango,
    normalizarSeleccion: normalizarSeleccion,
    dividirClip: dividirClip,
    partirEn: partirEn,
    recortarASeleccion: recortarASeleccion,
    crossfadeClips: crossfadeClips,
    crossfadeComp: crossfadeComp,
    borrarRango: borrarRango,
    silenciarRango: silenciarRango,
    insertarSilencio: insertarSilencio,
    ponerFundido: ponerFundido,
    pegar: pegar,
    moverPista: moverPista,
    moverPistaA: moverPistaA,
    clonar: clonar,
    puntosDeGanancia: puntosDeGanancia,
    valorDeGanancia: valorDeGanancia,
    /* La usan la UI (crossfade por selección) y otras pantallas; al no estar
     * exportada, M.pistaEnSeleccion era undefined y el crossfade del menú
     * Efectos reventaba con TypeError en cuanto había selección. */
    pistaEnSeleccion: pistaEnSeleccion
  };

})(typeof window !== "undefined" ? window : globalThis);
