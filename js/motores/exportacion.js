/* MusicDetectStudio — Export Engine.
 * Renderiza la composición en un AudioBuffer vía OfflineAudioContext
 * (Web Audio, local) y codifica WAV con encoder propio (PCM 16-bit).
 * Sin dependencias externas. */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.exportacion = (function () {

  /* Precarga de los buffers de audio de los temas.
   * La clave NO es solo el id del tema: incluye una firma del contenido
   * (nombre, duración y un resumen del audio). Así, si una música se sustituye
   * por otra —incluso si reutiliza el mismo id y el mismo nombre— la caché
   * devuelve el audio viejo (suena y se exporta la canción equivocada).
   * Aun así, al añadir o borrar música se llama a limpiarCache(). */
  var cache = {}; // clave -> Promise<AudioBuffer>

  /* Resumen rápido de los primeros y últimos bytes del audio: cambia en
     cuanto cambia el contenido, y es barato de calcular. */
  function firmaAudio(datos) {
    try {
      if (!datos || !datos.byteLength) return "0";
      var v = new Uint8Array(datos);
      var n = Math.min(64, v.length);
      var h1 = 0, h2 = 0;
      for (var i = 0; i < n; i++) {
        h1 = (h1 * 31 + v[i]) >>> 0;
        h2 = (h2 * 33 + v[v.length - 1 - i]) >>> 0;
      }
      return v.length + ":" + h1 + ":" + h2;
    } catch (e) {
      return "err";
    }
  }

  function claveTema(tema) {
    return [tema.id, tema.nombre, tema.duracion, firmaAudio(tema.datos)].join("|");
  }

  /* Un único `AudioContext` para decodificar, reutilizado. Antes se creaba uno
   * por música y se cerraba al terminar: el motor de reproducción avisa
   * justamente de eso (cada contexto son ~10 MB y los navegadores ponen un
   * límite duro de contextos abiertos), y con una biblioteca de diez temas la
   * exportación iba abriendo y cerrando contextos sin parar. Este se abre una
   * vez, se reutiliza y se cierra al vaciar la caché, que es cuando ya no
   * puede hacer falta para nada. */
  var ctxDec = null;

  function contextoDecodificar() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctxDec || ctxDec.state === "closed") ctxDec = new AC();
    return ctxDec;
  }

  function cargarTema(tema) {
    var clave = claveTema(tema);
    if (cache[clave]) return cache[clave];
    var ctx = contextoDecodificar();
    if (!ctx) return Promise.reject(new Error(T("exportacion.sinWebAudio", "Este navegador no tiene Web Audio")));
    cache[clave] = ctx.decodeAudioData(tema.datos.slice(0)).then(
      function (b) { return b; },
      function (e) { delete cache[clave]; throw e; }
    );
    return cache[clave];
  }

  /* Vaciar la caché de audio. Hay que llamarla SIEMPRE que se añadan, borren o
   * sustituyan músicas: si no, al recargar una música se sigue escuchando (y
   * exportando) la anterior. Al vaciarla se cierra también el contexto de
   * decodificación, para que no siga ocupando memoria sin usarse. */
  function limpiarCache() {
    cache = {};
    if (ctxDec) {
      try { ctxDec.close(); } catch (e) { /* ya estaba cerrado */ }
      ctxDec = null;
    }
  }

  /* Renderiza la composición → AudioBuffer a 44100 Hz estéreo. */
  function renderizar(comp, progreso) {
    var offs = MDS.motores.composicion.offsets(comp);
    if (!offs.length) return Promise.reject(new Error(T("exportacion.composicionVacia", "Composición vacía")));
    var dur = MDS.motores.composicion.duracion(comp);

    var AC = window.AudioContext || window.webkitAudioContext;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var sr = 44100;
    var ctx = new OAC(2, Math.ceil((dur + 0.5) * sr), sr);

    var cargados = 0;
    var promesas = offs.map(function (o, i) {
      var frag = comp.fragmentos[i];
      var tema = null;
      for (var k = 0; k < (comp.temas || []).length; k++) {
        if (comp.temas[k].id === frag.temaId) { tema = comp.temas[k]; break; }
      }
      if (!tema) return Promise.reject(new Error(T("exportacion.temaNoEncontrado", "Tema no encontrado: ") + frag.temaId));
      return cargarTema(tema).then(function (buf) {
        cargados++;
        if (progreso) progreso(cargados / offs.length);
        return buf;
      });
    });

    return Promise.all(promesas).then(function (buffers) {
      offs.forEach(function (o, i) {
        var frag = comp.fragmentos[i];
        var src = ctx.createBufferSource();
        src.buffer = buffers[i];

        // fades por fragmento
        var ganancia = ctx.createGain();
        var d = o.duracion;
        var g = ganancia.gain;
        var t0 = Math.max(0, o.offset_inicio);
        if (o.fade_in > 0) {
          g.setValueAtTime(0.0001, t0);
          g.linearRampToValueAtTime(1, t0 + Math.min(o.fade_in, d / 2));
        }
        if (o.fade_out > 0) {
          var tf = Math.max(t0, t0 + d - Math.min(o.fade_out, d / 2));
          g.setValueAtTime(1, tf);
          g.linearRampToValueAtTime(0.0001, t0 + d);
        }

        src.connect(ganancia);
        ganancia.connect(ctx.destination);
        // recorte dentro del tema fuente (offset) + posición global
        src.start(t0, o.inicio_local, d);
        src.stop(t0 + d);
      });
      return ctx.startRendering().then(function (salida) {
        /* Igual que en el montaje: la duración del programa es la de la
         * composición, no la del buffer con su margen de 0,5 s. */
        salida.informe = { duracion_real: dur };
        return salida;
      });
    });
  }

  /* ==================================================================
   * Montaje
   *
   * Lo de arriba renderiza una COMPOSICIÓN. Esto renderiza un MONTAJE, que es
   * otra cosa y usa otro vocabulario (ver `montaje_audio.js`). Se podría
   * intentar traducir un montaje a una composición y pasarle por `renderizar`,
   * pero entonces se perderían tres cosas que el montaje sí sabe:
   *
   *   - el volumen por trozo (`vol`), que aquí va de 0 a 4;
   *   - los tramos de silencio (`silencioso`), que no salen de ningún audio;
   *   - el solape del crossfade, que hace que dos trozos suenen A LA VEZ y es
   *     justo lo que un crossfade es.
   *
   * Probarlo por la vía de la composición daba un resultado que no era el
   * montaje: el mismo plan de números, otro sonido. Por eso hay un renderizador
   * propio, hermano del otro, no una adaptación.
   * ================================================================== */

  function contextoOffline(duracion, canales, sr) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var margen = 0.5;   /* como en renderizar: el último fundido no se corta */
    return new OAC(canales || 2, Math.ceil((duracion + margen) * sr), sr);
  }

  /* Devuelve el nombre de la fuente del montaje: `tema` ha de ser el audio del
   * que bebe ese montaje, no uno cualquiera. Se comprueba por id para que no
   * se renderice el montaje entero con la canción equivocada sin que se note:
   * dos canciones distintas con el mismo nombre y duración suenan distintas. */
  function temaDelMontaje(m, tema) {
    if (!tema) return null;
    if (m.fuente && m.fuente.id && tema.id && m.fuente.id !== tema.id) return null;
    return tema;
  }

  /* ------------------------------------------------------------------
   * Crossfade de potencia constante (coseno / seno)
   *
   * QUÉ CAMBIA Y QUÉ NO.
   * NO cambia cuándo empieza ni cuándo acaba nada: el intervalo de solape, el
   * `t0` de cada pieza, la duración total del montaje, los límites de las
   * piezas, el punto inicial y el punto final son EXACTAMENTE los de siempre.
   * Lo único que cambia es la FORMA de la ganancia mientras dura el solape.
   *
   * POR QUÉ. En el centro del cruce el fundido lineal deja las dos piezas al
   * 0,5. Entre dos trozos distintos las señales no están correlacionadas, así
   * que la potencia que suena es 0,5² + 0,5² = 0,5: TRES DECIBELIOS menos que
   * a cada lado del cruce. Se oye como un valle justo en la transición, y así
   * es como se midió antes de tocar nada.
   *
   * La curva coseno/seno reparte la ganancia para que la suma de potencias no
   * se mueva. En el centro las dos valen √2/2 ≈ 0,7071 (más el 0.0001 de
   * reserva) y 0,7071² + 0,7071² = 1. Es la misma potencia que a los lados.
   *
   * POR QUÉ CON RECTAS. Web Audio solo hace rampas lineales de verdad
   * (`linearRampToValueAtTime`). `setValueCurveAtTime` admitiría la curva de
   * una vez, pero choca con los `setValueAtTime` que ya hay programados en el
   * mismo instante y en algunos navegadores lanza `NotSupportedError` en mitad
   * del render: un fallo que deja la exportación sin audio y que no sale hasta
   * que alguien intenta exportar. Se muestrea la curva con rectas cortas, con
   * los MISMOS dos llamados de siempre repetidos `TROSOS_CURVA` veces, así que
   * el camino de la reproducción no cambia.
   *
   * Error del troceado: `1 − cos((π/2)/N ÷ 2)`. Con N = 32 sale 0,000301,
   * unos 70 dB por debajo de la señal, es decir inaudible.
   *
   * SOLO EL CROSSFADE. Un fundido puesto a mano —el de una pieza suelta, o el
   * de salida de la última— no se toca: encima no hay ninguna otra pieza
   * sonando, con lo que no es un crossfade y conserva su rampa lineal.
   * ---------------------------------------------------------------- */
  var TROSOS_CURVA = 32;

  /* Escribe la ganancia de un fundido que forma parte de un crossfade.
   *
   *   "sale":  g(u) = último  + (primero − último) · cos(u·π/2)
   *   "entra": g(u) = primero + (último − primero) · sen(u·π/2)
   *
   * Con `primero`/`ultimo` los MISMOS valores que usa el fundido lineal: para
   * el que sale, `destino` y `0.0001`; para el que entra, al revés. Por eso el
   * punto de partida y el de llegada no cambian, y solo cambia el camino. */
  function curvaCrossfade(g, desde, hasta, primero, ultimo, tipo) {
    var largo = hasta - desde;
    /* El primer punto es un `set`, igual que en el fundido lineal: fija de
     * dónde se parte y evita un `set` duplicado en el mismo instante. */
    g.setValueAtTime(primero, desde);
    if (!(largo > 0)) return;
    for (var k = 1; k <= TROSOS_CURVA; k++) {
      var u = k / TROSOS_CURVA;
      var v;
      if (k === TROSOS_CURVA) {
        /* Último punto EXACTO. `Math.cos(π/2)` no es 0 sino 6,1e−17, y con él
         * el fundido acabaría en 0.00010000000000000006 en vez de 0.0001: un
         * error de nada, pero el punto final tiene que ser el de siempre. */
        v = ultimo;
      } else if (tipo === "sale") {
        v = ultimo + (primero - ultimo) * Math.cos(u * Math.PI / 2);
      } else {
        v = primero + (ultimo - primero) * Math.sin(u * Math.PI / 2);
      }
      g.linearRampToValueAtTime(v, desde + u * largo);
    }
  }

  /* Rampa de ganancia de un trozo, con su volumen.
   * `0.0001` en lugar de `0` porque una ganancia exactamente 0 en Web Audio es
   * un caso degenerado en algunos navegadores; es inaudible de todos modos.
   *
   * `crossfade_in` / `crossfade_out` dicen si ese fundido está dentro de un
   * solape con otra pieza. Si lo está, va con la curva coseno/seno; si no, con
   * la rampa lineal de siempre. Los dos parámetros son opcionales: quien no
   * los pase (la ruta de la composición) sigue igual que antes. */
  function automatizarGanancia(ganancia, t0, dur, vol, fade_in, fade_out,
                               crossfade_in, crossfade_out) {
    var g = ganancia.gain;
    var destino = vol === undefined || vol === null ? 1 : vol;
    /* Con fundido de entrada el valor inicial es casi cero, así que no se
     * emite un `set` del volumen destino en el mismo instante: sería un
     * `set` duplicado en el mismo segundo, del que solo gana el último. */
    if (fade_in > 0) {
      var wi = Math.min(fade_in, dur / 2);
      if (crossfade_in) {
        curvaCrossfade(g, t0, t0 + wi, 0.0001, destino, "entra");
      } else {
        g.setValueAtTime(0.0001, t0);
        g.linearRampToValueAtTime(destino, t0 + wi);
      }
    } else {
      g.setValueAtTime(destino, t0);
    }
    if (fade_out > 0) {
      var wo = Math.min(fade_out, dur / 2);
      var tf = t0 + dur - wo;
      if (crossfade_out) {
        curvaCrossfade(g, tf, t0 + dur, destino, 0.0001, "sale");
      } else {
        g.setValueAtTime(destino, tf);
        g.linearRampToValueAtTime(0.0001, t0 + dur);
      }
    }
  }

  /* Renderiza un MONTAJE → AudioBuffer.
   *
   * `tema` es el tema del que bebe el montaje: `{id, nombre, duracion, datos}`
   * con `datos` siendo el ArrayBuffer, igual que en `renderizar`.
   *
   * Devuelve el AudioBuffer con una propiedad `informe` añadida, que dice qué
   * se ha omitido y por qué. Un render que deja fuera un trozo en silencio
   * porque se salía del original DEBE contarlo: si no, el archivo sale más
   * corto de lo que la pantalla enseña y el usuario no se entera. */
  function renderizarMontaje(m, tema, progreso) {
    var MA = MDS.motores.montaje_audio;
    var pl = MA && MA.plan ? MA.plan(m) : null;
    if (!pl || !pl.ok) {
      return Promise.reject(new Error(T("exportacion.montajeInvalido", "El montaje no es válido")));
    }
    var t = temaDelMontaje(m, tema);
    if (!t) {
      return Promise.reject(new Error(
        T("exportacion.montajeSinMusica", "La música del montaje no está cargada. Ábrela en la sección Música antes.")));
    }
    if (!pl.piezas.length) {
      return Promise.reject(new Error(T("exportacion.montajeSinTrozos", "El montaje no tiene ningún trozo que suene")));
    }

    return cargarTema(t).then(function (buf) {
      if (progreso) progreso(0.5);
      var canales = Math.max(1, Math.min(2, buf.numberOfChannels));
      var ctx = contextoOffline(pl.duracion, canales, buf.sampleRate);
      var informe = { omitidos: [], piezas: pl.piezas.length, avisos: pl.avisos };
      var EPS = 0.0005;

      /* DÓNDE HAY SOLAPE DE VERDAD.
       *
       * Un fundido forma parte de un crossfade solo mientras dura hay OTRO
       * trozo sonando encima. Eso es lo que distingue un crossfade de un
       * fundido suelto, y se decide aquí mirando los tiempos: no depende de cómo
       * se llamó la operación, ni de montaje.js, ni de por qué ruta llegó el
       * usuario a ese montaje.
       *
       * Se resuelve ANTES de montar las fuentes porque el resultado no depende
       * del orden en que se monten, y así cada trozo sabe al automatizar su
       * ganancia si le toca la curva coseno/seno o la rampa lineal de siempre.
       *
       * `sonando[i]` reproduce el mismo recorte que el bucle de abajo: si un
       * trozo no llega a sonar, no cuenta como pareja de nadie. */
      var sonando = pl.piezas.map(function (q) {
        if (q.silencioso) return null;
        var d0 = q.ini;
        var h0 = q.ini + q.dur;
        if (d0 >= buf.duration - EPS) return null;
        var l0 = q.dur - (h0 > buf.duration ? h0 - buf.duration : 0);
        if (l0 <= EPS) return null;
        return { t0: q.t0, fin: q.t0 + l0 };
      });

      function hayOtroSonando(i, a, b) {
        if (!(b > a)) return false;
        for (var j = 0; j < sonando.length; j++) {
          if (j === i || !sonando[j]) continue;
          var ini = Math.max(a, sonando[j].t0);
          var fin = Math.min(b, sonando[j].fin);
          if (fin - ini > 1e-6) return true;
        }
        return false;
      }

      pl.piezas.forEach(function (p, i) {
        if (p.silencioso) return;   /* un tramo de silencio no se crea: el
                                      contexto ya está a cero ahí */
        var desde = p.ini;
        var hasta = p.ini + p.dur;
        /* Un trozo que se sale del original se recorta y se cuenta. */
        if (desde >= buf.duration - EPS) {
          informe.omitidos.push({ pieza: p.indice, motivo: "fuera_de_rango" });
          return;
        }
        var recorte = 0;
        if (hasta > buf.duration) {
          recorte = hasta - buf.duration;
          informe.omitidos.push({ pieza: p.indice, motivo: "recortado",
                                  segundos: Math.round(recorte * 1000) / 1000 });
        }
        var largo = p.dur - recorte;
        if (largo <= EPS) return;

        var src = ctx.createBufferSource();
        src.buffer = buf;
        var ganancia = ctx.createGain();
        src.connect(ganancia);
        ganancia.connect(ctx.destination);
        /* El recorte es por el FINAL, así que el audio NO se desplaza: suena
         * desde donde le toca y simplemente se acaba antes, dejando el resto en
         * silencio. Antes se desplazaba `t0` por el recorte y el trozo
         * entero acababa corrido, que es otra música. */
        var t0 = p.t0;
        /* Si mientras dura el fundido de entrada o el de salida suena otra
         * pieza encima, ese fundido es un crossfade y va con curva
         * coseno/seno. Si no suena nadie encima, es un fundido suelto y se queda
         * exactamente como estaba. */
        var dentroIn = p.fade_in > 0 &&
                       hayOtroSonando(i, t0, t0 + Math.min(p.fade_in, largo / 2));
        var dentroOut = p.fade_out > 0 &&
                        hayOtroSonando(i, t0 + largo - Math.min(p.fade_out, largo / 2),
                                           t0 + largo);
        automatizarGanancia(ganancia, t0, largo, p.vol, p.fade_in, p.fade_out,
                            dentroIn, dentroOut);
        src.start(t0, Math.max(0, desde), largo);
        src.stop(t0 + largo);
      });

      return ctx.startRendering().then(function (salida) {
        if (progreso) progreso(1);
        /* `duracion_real` es la duración del montaje, sin el margen de 0,5 s
         * que se reserva para que el último fundido no se corte. La
         * exportación usa esta cifra: el fichero tiene que durar lo que dura
         * el programa, no lo que dura el render. */
        informe.duracion_real = pl.duracion;
        salida.informe = informe;
        return salida;
      });
    });
  }

  /* ---- MP3 (LAME, incluido en js/motores/lame.min.js) ----
   * Se exporta en MP3 porque es lo que sirve para entregar: un WAV de 2-3
   * minutos ocupa 40 MB y no lo acepta nadie. El MP3 de 128 kbps ronda 3 MB
   * y es el formato que piden losmetrics y los-objectivos de Competencia. */

  /* lamejs es una función que, al ejecutarse, deja los codificadores colgados
     del objeto global «lamejs». Hay que comprobar Mp3Encoder sobre ese
     objeto, no sobre window.lamejs directamente (que es una función). */
  function disponibleMp3() {
    return typeof window.lamejs !== "undefined" &&
           typeof window.lamejs.Mp3Encoder === "function";
  }

  /* Int16 a partir de float (-1..1), que es lo que espera LAME. */
  function floatAInt16(canal, nMuestras) {
    var n = (nMuestras === undefined || nMuestras === null)
      ? canal.length : Math.min(canal.length, nMuestras);
    var salida = new Int16Array(n);
    for (var i = 0; i < n; i++) {
      var v = canal[i];
      if (v > 1) v = 1; else if (v < -1) v = -1;
      salida[i] = v < 0 ? v * 0x8000 : v * 0x7FFF;
    }
    return salida;
  }

  /* Codifica un AudioBuffer ya renderizado → Blob MP3.
   *
   * Acepta lo que sea: una composición o un montaje. Quien lo llama es quien
   * decide de dónde sale el AudioBuffer, así que aquí solo hay un bucle de
   * codificación y no dos copias que se puedan desincronizar. */
  function audioBufferAMp3(buffer, kbps, segundos) {
    /* `segundos` recorta, igual que en el WAV: el render lleva 0,5 s de margen
     * y el MP3 no debe.exportar ese silencio de más. */
    /* Esto es una función SÍNCRONA: devuelve un Blob, no una promesa. En el
       camino de error lanzaba una excepción, lo que dejaba un rechazo de
       promesa sin nadie esperando detrás: en el navegador salía como error sin
       relación con el fallo real, y en Node abortaba el proceso. Al ser
       síncrona, lo correcto es lanzar. Los dos que la llaman están dentro de un
       `.then()`, así que el error se propaga bien al que espera el resultado. */
    if (!disponibleMp3()) {
      throw new Error(T("exportacion.mp3NoCargado", "El codificador MP3 no está cargado"));
    }
    var nCanales = Math.min(2, buffer.numberOfChannels);
    var sr = buffer.sampleRate;
    var nMuestras = buffer.length;
    if (segundos !== undefined && segundos !== null && segundos > 0) {
      nMuestras = Math.min(nMuestras, Math.floor(segundos * sr));
    }
    var izq = floatAInt16(buffer.getChannelData(0), nMuestras);
    var der = nCanales > 1 ? floatAInt16(buffer.getChannelData(1), nMuestras) : null;

    var cod = new window.lamejs.Mp3Encoder(nCanales, sr, kbps || 128);
    var bloque = 1152;                       // tamaño de fotograma MPEG-1
    var trozos = [];
    var i = 0;
    var total = nMuestras;
    while (i < total) {
      var fin = Math.min(i + bloque, total);
      var trozoL = izq.subarray(i, fin);
      var trozoR = der ? der.subarray(i, fin) : null;
      var out = (nCanales === 1)
        ? cod.encodeBuffer(trozoL)
        : cod.encodeBuffer(trozoL, trozoR);
      if (out.length > 0) trozos.push(new Int8Array(out));
      i = fin;
    }
    // Vaciar el búfer interno del codificador: si no, se pierde el último
    // fotograma y el archivo acaba cortado.
    var cola = cod.flush();
    if (cola.length > 0) trozos.push(new Int8Array(cola));

    return new Blob(trozos, { type: "audio/mpeg" });
  }

  /* Exporta una COMPOSICIÓN → Blob MP3. progreso(0..1) */
  function exportarMp3(comp, progreso, kbps) {
    return renderizar(comp, progreso).then(function (buf) {
      var real = (buf.informe && buf.informe.duracion_real) || buf.duration;
      return descriptorMp3(buf, audioBufferAMp3(buf, kbps, real), kbps, buf.informe);
    });
  }

  /* Exporta un MONTAJE → Blob MP3. progreso(0..1) */
  function exportarMontajeMp3(m, tema, progreso, kbps) {
    return renderizarMontaje(m, tema, progreso).then(function (buf) {
      var real = (buf.informe && buf.informe.duracion_real) || buf.duration;
      return descriptorMp3(buf, audioBufferAMp3(buf, kbps, real), kbps, buf.informe);
    });
  }

  function descriptorMp3(buf, blob, kbps, informe) {
    var real = (informe && informe.duracion_real) || buf.duration;
    return {
      blob: blob,
      duracion: +real.toFixed(2),
      sample_rate: buf.sampleRate,
      canales: buf.numberOfChannels,
      formato: "MP3",
      kbps: kbps || 128,
      motor: "offline_web_audio + LAME " + (window.lamejs.version || ""),
      informe: informe || null
    };
  }

  /* ---- WAV PCM 16-bit (encoder propio, little-endian) ----
   *
   * `segundos` recorta el audio que se codifica. Hace falta porque el render
   * se hace con 0,5 s de margen (para que el último fundido no se corte a
   * media rampa) y, sin recortar, el WAV exportado duraba medio segundo MÁS
   * que el montaje: un programa de 1:55 salía como 1:55,5, que es justo lo que
   * el reglamento no permite. Sin el parámetro se comporta como antes. */
  function audioBufferAWav(buffer, segundos) {
    var nCanales = buffer.numberOfChannels;
    var sr = buffer.sampleRate;
    var nMuestras = buffer.length;
    if (segundos !== undefined && segundos !== null && segundos > 0) {
      nMuestras = Math.min(nMuestras, Math.floor(segundos * sr));
    }
    var bytesPorMuestra = 2;
    var dataSize = nMuestras * nCanales * bytesPorMuestra;
    var ab = new ArrayBuffer(44 + dataSize);
    var vista = new DataView(ab);

    function esTexto(off, s) {
      for (var i = 0; i < s.length; i++) vista.setUint8(off + i, s.charCodeAt(i));
    }
    esTexto(0, "RIFF");
    vista.setUint32(4, 36 + dataSize, true);
    esTexto(8, "WAVE");
    esTexto(12, "fmt ");
    vista.setUint32(16, 16, true);          // tamaño chunk fmt
    vista.setUint16(20, 1, true);           // PCM
    vista.setUint16(22, nCanales, true);
    vista.setUint32(24, sr, true);
    vista.setUint32(28, sr * nCanales * bytesPorMuestra, true);
    vista.setUint16(32, nCanales * bytesPorMuestra, true);
    vista.setUint16(34, 8 * bytesPorMuestra, true);
    esTexto(36, "data");
    vista.setUint32(40, dataSize, true);

    var canales = [];
    for (var c = 0; c < nCanales; c++) canales.push(buffer.getChannelData(c));
    var off = 44;
    for (var i = 0; i < nMuestras; i++) {
      for (var ch = 0; ch < nCanales; ch++) {
        var v = Math.max(-1, Math.min(1, canales[ch][i]));
        vista.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7FFF, true);
        off += 2;
      }
    }
    return ab;
  }

  /* Exporta una COMPOSICIÓN → Blob WAV. progreso(0..1) */
  function exportarWav(comp, progreso) {
    return renderizar(comp, progreso).then(function (buf) {
      return descriptorWav(buf, buf.informe);
    });
  }

  /* Exporta un MONTAJE → Blob WAV. progreso(0..1) */
  function exportarMontajeWav(m, tema, progreso) {
    return renderizarMontaje(m, tema, progreso).then(function (buf) {
      return descriptorWav(buf, buf.informe);
    });
  }

  function descriptorWav(buf, informe) {
    var real = (informe && informe.duracion_real) || buf.duration;
    return {
      blob: new Blob([audioBufferAWav(buf, real)], { type: "audio/wav" }),
      duracion: +real.toFixed(2),
      sample_rate: buf.sampleRate,
      canales: buf.numberOfChannels,
      motor: "offline_web_audio + encoder_wav propio",
      informe: informe || null
    };
  }

  function nombreArchivo(proyecto, formato) {
    var n = (proyecto.nombre || "composicion").replace(/[^\w\-]+/g, "_");
    var ext = (formato || "mp3").toLowerCase();
    return n + "_" + (proyecto.programa ? proyecto.programa.temporada : "temporada") + "." + ext;
  }

  return {
    /* Composición (lo de siempre, sin cambios) */
    renderizar: renderizar,
    exportarWav: exportarWav,
    exportarMp3: exportarMp3,
    /* Montaje (nuevo: hermano, no sustituto) */
    renderizarMontaje: renderizarMontaje,
    exportarMontajeWav: exportarMontajeWav,
    exportarMontajeMp3: exportarMontajeMp3,
    /* Codificadores: sirven para los dos caminos */
    audioBufferAMp3: audioBufferAMp3,
    disponibleMp3: disponibleMp3,
    audioBufferAWav: audioBufferAWav,
    nombreArchivo: nombreArchivo,
    limpiarCache: limpiarCache
  };
})();
