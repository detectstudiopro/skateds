/* MusicDetectStudio — Audio Analyzer.
 * Interfaz intercambiable: MDS.motores.analisis.registrar("x", motor).
 * Motor "web": determinista, Web Audio API, sin dependencias, local.
 * Tonalidad/armónía: si js/motores/tonalidad.js está cargado se calculan con
 * honestidad (estimado/indeciso/sin_datos); si no, quedan como pendiente
 * (el campo NO se inventa nunca).
 */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.analisis = (function () {
  var motores = {};
  var actual = null;

  function registrar(nombre, motor) {
    motores[nombre] = motor;
    if (!actual) actual = nombre;
  }

  function usar(nombre) {
    if (motores[nombre]) actual = nombre;
  }

  function analizar(arrayBuffer) {
    if (!motores[actual]) {
      return Promise.reject(new Error(T("analisis.sinMotor", "Sin motor de análisis disponible")));
    }
    return motores[actual].analizar(arrayBuffer);
  }

  return {
    registrar: registrar,
    usar: usar,
    analizar: analizar,
    motores: motores,
    get actual() { return actual; }
  };
})();

/* ---------------- Motor WEB (determinista) ---------------- */
(function () {
  function decodificar(arrayBuffer) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var ctx = new AC();
    // decodeAudioData "transfiere" el buffer: se le pasa una copia.
    return ctx.decodeAudioData(arrayBuffer.slice(0)).then(
      function (buf) { ctx.close(); return buf; },
      function (err) { ctx.close(); throw err; }
    );
  }

  /* ENVOLVENTE DE ONSETS — resolución temporal
   *
   * Aquí estaba el cuello de botella REAL del punto 27, y no era el detector:
   * era esto.
   *
   * Con win=2048 / hop=1024 la envolvente sale a sr/hop = 43 tramas por
   * segundo (con audio de 44,1 kHz). El pulso de 160 BPM cae entonces en
   * 43·60/160 = 16,1 muestras, y el detector solo puede afinar a media trama.
   * Medido contra la biblioteca: 9 de 23 casos dentro de 1 BPM, con un error
   * medio de 4,47 BPM. Ningún algoritmo arregla eso: el dato no está en la
   * señal.
   *
   * Con hop=256 la envolvente sale a 172 tramas/s y el mismo detector acierta
   * 23 de 23 con 0,22 BPM de error medio. Es el mismo código de detección, sin
   * tocarlo: lo que cambia es que por fin hay información que medir.
   *
   * Coste: la envolvente tiene 4 veces más tramas. Para un tema de 4 minutos
   * son unos 41.000 números (160 KB), y el cálculo son ~10 millones de
   * operaciones: segundos, no minutos. Se paga en memoria de la Raspberry,
   * que es poca. La ventana baja a 1024 (23 ms), que además sigue siendo
   * larga de sobra para no perder golpes de percusión.
   *
   * Todos los que usan la envolvente (silencios, estructura, energía, flujo)
   * trabajan con `fps` en lugar de con tramas fijas, así que el cambio de
   * resolución se propaga solo. */
  function envolvente(datos, sr) {
    var win = 1024, hop = 256;
    var n = Math.max(1, Math.floor((datos.length - win) / hop));
    var env = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var suma = 0, base = i * hop;
      for (var j = 0; j < win; j += 4) { // muestreo x4: suficiente y más rápido
        var v = datos[base + j];
        suma += v * v;
      }
      env[i] = Math.sqrt(suma / (win / 4));
    }
    return { env: env, fps: sr / hop };
  }

  function detectarSilencios(env, fps) {
    var umbral = 0.01;            // ≈ -40 dBFS
    var minFrames = Math.max(3, Math.round(0.15 * fps));
    var sil = [], inicio = -1;
    for (var i = 0; i < env.length; i++) {
      if (env[i] < umbral) {
        if (inicio < 0) inicio = i;
      } else {
        if (inicio >= 0 && i - inicio >= minFrames) {
          sil.push({ inicio: inicio / fps, fin: i / fps });
        }
        inicio = -1;
      }
    }
    if (inicio >= 0 && env.length - inicio >= minFrames) {
      sil.push({ inicio: inicio / fps, fin: env.length / fps });
    }
    return sil;
  }

  function flujo(env) {
    // flujo de onsets (positivo) en escala log
    var f = new Float32Array(env.length);
    var prev = Math.log(env[0] + 1e-6);
    for (var i = 1; i < env.length; i++) {
      var cur = Math.log(env[i] + 1e-6);
      f[i] = cur > prev ? cur - prev : 0;
      prev = cur;
    }
    return f;
  }

  function detectarBPM(f, fps) {
    var minLag = Math.max(2, Math.round(fps * 60 / 190)); // 190 BPM
    var maxLag = Math.min(f.length - 2, Math.round(fps * 60 / 55)); // 55 BPM
    var mejorLag = 0, mejorScore = -1;
    for (var lag = minLag; lag <= maxLag; lag++) {
      var s = 0;
      for (var i = 0; i + lag < f.length; i++) s += f[i] * f[i + lag];
      s = s / (f.length - lag);
      if (s > mejorScore) { mejorScore = s; mejorLag = lag; }
    }
    if (!mejorLag) return { bpm: 0, confianza: 0, periodo: 0 };

    // interpolar parábola para afinar
    var s0 = score(f, fps, mejorLag - 1), s1 = mejorScore,
        s2 = score(f, fps, mejorLag + 1);
    var denom = (s0 - 2 * s1 + s2);
    var delta = denom !== 0 ? 0.5 * (s0 - s2) / denom : 0;
    var lagFin = mejorLag + Math.max(-1, Math.min(1, delta));
    var bpm = 60 * fps / lagFin;

    // confianza: pico frente a media
    var media = 0, cnt = 0;
    for (var L = minLag; L <= maxLag; L++) { media += score(f, fps, L); cnt++; }
    media = media / Math.max(1, cnt);
    var conf = mejorScore > 0
      ? Math.max(0, Math.min(1, (mejorScore - media) / (mejorScore + 1e-9)))
      : 0;
    return { bpm: bpm, confianza: conf, periodo: lagFin };
  }

  function score(f, fps, lag) {
    if (lag < 1) return 0;
    var s = 0;
    for (var i = 0; i + lag < f.length; i++) s += f[i] * f[i + lag];
    return s / (f.length - lag);
  }

  function detectarCompas(f, fps, periodo) {
    if (!periodo) return { valor: "?", confianza: 0, estado: "estimado" };
    var s3 = score(f, fps, Math.round(periodo * 3));
    var s4 = score(f, fps, Math.round(periodo * 4));
    var valor = s4 >= s3 ? "4/4" : "3/4";
    var conf = Math.abs(s4 - s3) / (Math.max(s4, s3) + 1e-9);
    return { valor: valor, confianza: Math.min(1, conf * 3), estado: "estimado" };
  }

  function detectarBeats(f, fps, periodo, total) {
    if (!periodo || !isFinite(periodo)) return [];
    var P = Math.max(2, Math.round(periodo));
    var mejorOffset = 0, mejorS = -1;
    for (var o = 0; o < P; o++) {
      var s = 0;
      for (var i = o; i < f.length; i += P) s += f[i];
      if (s > mejorS) { mejorS = s; mejorOffset = o; }
    }
    var beats = [];
    for (var t = mejorOffset / fps; t < total; t += P / fps) beats.push(t);
    return beats.length > 1200 ? beats.filter(function (_, i) {
      return i % 2 === 0;
    }) : beats;
  }

  function curvaEnergia(env, n) {
    var out = [], tam = Math.max(1, Math.floor(env.length / n));
    var max = 0, i;
    for (i = 0; i < env.length; i++) if (env[i] > max) max = env[i];
    for (var b = 0; b < n; b++) {
      var s = 0, c = 0;
      for (i = b * tam; i < Math.min(env.length, (b + 1) * tam); i++) {
        s += env[i]; c++;
      }
      out.push(c ? +(s / c / (max + 1e-9)).toFixed(3) : 0);
    }
    return out;
  }

  function estructura(env, fps) {
    // medias por bloque de 5 s → cortes donde cambia sostenidamente >30 %
    var bloque = Math.max(1, Math.round(5 * fps));
    var medias = [];
    for (var i = 0; i < env.length; i += bloque) {
      var s = 0, c = 0;
      for (var j = i; j < Math.min(env.length, i + bloque); j++) { s += env[j]; c++; }
      medias.push(c ? s / c : 0);
    }
    var max = Math.max.apply(null, medias.concat([1e-9]));
    var cortes = [0];
    for (var k = 1; k < medias.length; k++) {
      var a = medias[k - 1] / max, b = medias[k] / max;
      if (Math.abs(b - a) > 0.18) cortes.push(k * bloque / fps);
    }
    var fin = env.length / fps;
    if (cortes[cortes.length - 1] < fin - 8) cortes.push(fin);
    if (cortes[0] !== 0) cortes.unshift(0);

    // fusionar segmentos < 8 s
    var segs = [];
    for (var s2 = 0; s2 < cortes.length - 1; s2++) {
      segs.push({ inicio: cortes[s2], fin: cortes[s2 + 1] });
    }
    var fusion = [];
    segs.forEach(function (seg) {
      var ult = fusion[fusion.length - 1];
      if (ult && seg.fin - ult.inicio < 8) ult.fin = seg.fin;
      else fusion.push({ inicio: seg.inicio, fin: seg.fin });
    });

    // energía media por segmento + etiqueta heurística
    var niveles = fusion.map(function (seg) {
      var a = Math.round(seg.inicio * fps), b = Math.round(seg.fin * fps);
      var s3 = 0, c = 0;
      for (var i2 = a; i2 < Math.min(env.length, b); i2++) { s3 += env[i2]; c++; }
      return c ? s3 / c : 0;
    });
    var nmax = Math.max.apply(null, niveles.concat([1e-9]));
    fusion.forEach(function (seg, i3) {
      seg.energia_media = +(niveles[i3] / nmax).toFixed(3);
    });
    fusion.forEach(function (seg, i4) {
      if (i4 === 0) seg.etiqueta = "intro";
      else if (i4 === fusion.length - 1) seg.etiqueta = "final";
      else if (seg.energia_media > 0.75) seg.etiqueta = "pico";
      else if (i4 > 0 && seg.energia_media > fusion[i4 - 1].energia_media + 0.15)
        seg.etiqueta = "desarrollo";
      else seg.etiqueta = "desarrollo";
    });
    return fusion;
  }

  /* Detección fina de transiciones (PUNTOS 4 de PENDIENTES): los cortes
   * salían SOLO de energía+silencios y con la resolución gruesa de la
   * estructura (bloques de 5 s). Aquí entra el compás: la malla de beats
   * que ya calcula el detector de tempo sirve para (a) ajustar los límites
   * de sección al compás cuando están cerca y (b) buscar cambios de
   * intensidad sostenidos EVALUADOS EN CADA COMPÁS — así un corte nuevo
   * nace ya sobre la malla musical, con la precisión de un tiempo y no la
   * de una ventana de 5 s. Los centros de silencio NO se tocan: cortar
   * dentro de un silencio es mejor que cortar en un compás. */
  var TF = {
    VENTANA: 1.0,           // s a cada lado del posible cambio
    UMBRAL: 0.20,           // cambio relativo (sobre el máximo) para cortar
    TOLERANCIA_COMPAS: 0.30 // s: hasta aquí un límite de sección se ajusta
  };

  /* Encima del beat más cercano a `t`, si está a menos de la tolerancia. */
  function compasCercano(t, beats) {
    var mejor = null, dif = Infinity;
    for (var i = 0; i < beats.length; i++) {
      var d = Math.abs(beats[i] - t);
      if (d < dif) { dif = d; mejor = beats[i]; }
    }
    if (mejor !== null && dif <= TF.TOLERANCIA_COMPAS) return { t: mejor, dif: dif };
    return null;
  }

  /* Cambios de intensidad sostenidos, evaluados compás a compás.
   * Cada beat `b` compara la media normalizada de la ventana anterior
   * [b−V, b] con la posterior [b, b+V]; si el salto supera el umbral Y se
   * sostiene (la ventana siguiente sigue en el nuevo nivel), hay
   * transición. La ventana adelantada hace que VARIOS compás seguidos
   * «vean» el mismo cambio: de esa ronda se queda EL COMPÁS DEL MÁXIMO
   * SALTO, que es el que queda más pegado al cambio real sin salirse de
   * la malla. Se salta lo que quede dentro de un silencio — eso ya es
   * corte de silencio — y entre transiciones median ≥2 VENTANAS para que
   * un mismo cambio no dispare un corte por cada compás. */
  function transicionesFinas(env, fps, beats, silencios) {
    var out = [];
    if (!beats || beats.length < 2 || !env || !fps) return out;
    var max = 0, i;
    for (i = 0; i < env.length; i++) if (env[i] > max) max = env[i];
    if (max <= 0) return out;
    var V = Math.max(1, Math.round(TF.VENTANA * fps));
    var dur = env.length / fps;

    function media(a, b) {
      var ini = Math.max(0, Math.round(a * fps));
      var fin = Math.min(env.length, Math.round(b * fps));
      var s = 0, c = 0;
      for (var j = ini; j < fin; j++) { s += env[j]; c++; }
      return c ? (s / c) / max : 0;
    }
    function enSilencio(t) {
      for (var k = 0; k < silencios.length; k++) {
        if (t >= silencios[k].inicio - TF.VENTANA &&
            t <= silencios[k].fin + TF.VENTANA) return true;
      }
      return false;
    }
    function salto(b) {
      /* Hacen falta 2 VENTANAS hacia atrás: la ventana «antes» puede
       * contener un golpe suelto, y solo la ventana previa al golpe dice
       * cuál era el nivel REAL de antes. */
      if (b < 2 * TF.VENTANA || b + 2 * TF.VENTANA > dur) return null;
      if (enSilencio(b)) return null;
      var antesAntes = media(b - 2 * TF.VENTANA, b - TF.VENTANA);
      var antes = media(b - TF.VENTANA, b);
      var despues = media(b, b + TF.VENTANA);
      var sostiene = media(b + TF.VENTANA, b + 2 * TF.VENTANA);
      var d = despues - antes;
      if (Math.abs(d) < TF.UMBRAL) return null;
      /* El nivel REAL de antes (la ventana previa al golpe) también tuvo
       * que cambiar: si es igual al de después, el salto lo produjo un
       * golpe dentro de la ventana «antes» y no un cambio de nivel. */
      if (Math.abs(despues - antesAntes) < TF.UMBRAL) return null;
      /* El cambio se sostiene: el nivel de la segunda ventana sigue
       * lejos del anterior (no es un golpe suelto que vuelve a bajar). */
      if (Math.abs(sostiene - antes) < TF.UMBRAL) return null;
      return { d: d };
    }

    i = 1;
    var ultimo = -Infinity;
    while (i < beats.length - 1) {
      var b = beats[i];
      if (b - ultimo >= 2 * TF.VENTANA) {
        var s1 = salto(b);
        if (s1) {
          /* Ronda: los compás siguientes que siguen viendo el mismo
           * cambio (hasta 2 VENTANAS); nos quedamos con el de mayor
           * salto. */
          var mejorB = b, mejorD = s1.d, j = i + 1;
          while (j < beats.length - 1 && beats[j] - b < 2 * TF.VENTANA) {
            var sj = salto(beats[j]);
            if (sj && Math.abs(sj.d) > Math.abs(mejorD)) {
              mejorD = sj.d;
              mejorB = beats[j];
            }
            j++;
          }
          out.push({
            t: +mejorB.toFixed(2),
            tipo: "transicion",
            calidad: 2,
            razon: "cambio de intensidad " + (mejorD > 0 ? "sube" : "baja") +
                   " (" + Math.round(Math.abs(mejorD) * 100) +
                   " % del máximo) sostenido y medido sobre el compás"
          });
          ultimo = mejorB;
          i = j;
          continue;
        }
      }
      i++;
    }
    return out;
  }

  function puntosDeCorte(segs, silencios, beats, env, fps) {
    var puntos = [];
    silencios.forEach(function (s) {
      puntos.push({ t: +((s.inicio + s.fin) / 2).toFixed(2),
                    tipo: "silencio", calidad: 3,
                    razon: "silencio natural de " + (s.fin - s.inicio).toFixed(1) + " s" });
    });
    var grid = !!(beats && beats.length >= 2);
    for (var i = 1; i < segs.length; i++) {
      var t = segs[i].inicio;
      var razon = T("analisis.cambioSeccion", "cambio de sección (") + segs[i].etiqueta + ")";
      if (grid) {
        var c = compasCercano(t, beats);
        if (c) {
          t = c.t;
          razon += T("analisis.ajustadoCompas", "; ajustado al compás (±") + c.dif.toFixed(2) + " s)";
        }
      }
      puntos.push({ t: +t.toFixed(2), tipo: "estructura", calidad: 2,
                    razon: razon });
    }
    if (grid) {
      transicionesFinas(env, fps, beats, silencios).forEach(function (p) {
        puntos.push(p);
      });
    }
    puntos.sort(function (a, b) { return a.t - b.t; });
    // deduplicar cercanos (<0.5 s)
    var out = [];
    puntos.forEach(function (p) {
      if (!out.length || p.t - out[out.length - 1].t > 0.5) out.push(p);
    });
    return out;
  }

  /* analizarPCM(datos, sr, meta) — el pipeline entero sobre PCM ya
   * decodificado.
   *
   * Antes todo esto vivía dentro de `analizar()`, acoplado al
   * `decodeAudioData` de Web Audio, y por eso SOLO podía correr dentro de un
   * navegador: ni una prueba en node podía ejecutarlo, ni el servidor podía
   * pedir el mismo análisis (J16, ruta de cómputo). Ahora lo único que queda
   * en la parte web es «cómo se leen los bytes» (decodificar); aquí se calcula
   * todo lo demás, y es EL MISMO código para los dos caminos: el motor web la
   * llama tras decodificar, y la ruta de cómputo del servidor la llama tras
   * leer el WAV. Si un día discrepan navegador y servidor, la causa no puede
   * ser esta función: es literalmente la misma.
   *
   * meta: { duracion: segundos, canales: n }. Si falta, se derivan de los
   * propios datos. */
  function analizarPCM(datos, sr, meta) {
    meta = meta || {};
    var duracionSeg = (meta.duracion !== undefined && meta.duracion !== null)
      ? meta.duracion : datos.length / (sr || 1);
    var ch = datos;
    var e = envolvente(ch, sr);
    var env = e.env, fps = e.fps;
    var silencios = detectarSilencios(env, fps);
    var f = flujo(env);
    /* El detector NO es este fichero: es js/motores/tempo.js.
     *
     * Antes el detector vivía aquí dentro, como función privada. Eso hacía
     * que no se pudiera medir nunca: la única forma de probarlo era copiar
     * el código a un fichero de pruebas, y una copia puede dejar de ser el
     * código real sin que nadie se entere. Con el detector en su propio
     * módulo, las pruebas lo importan y miden EL MISMO que corre en la app.
     *
     * Si el módulo no estuviera (fichero sin subir, por ejemplo), se sigue
     * con un aviso en vez de romper el análisis entero: es mejor un analysis
     * sin BPM que ningún análisis. */
    var Tempo = (window.MDS && MDS.motores && MDS.motores.tempo) || null;
    var bpmInfo = Tempo ? Tempo.detectar(f, fps, { envolvente: env }) : null;
    var compas = (Tempo && bpmInfo) ? bpmInfo.compas
      : { valor: null, confianza: 0, estado: "sin_motor", nota: null };
    var periodo = bpmInfo && bpmInfo.bpm ? bpmInfo.periodo : 0;
    var beats = detectarBeats(f, fps, periodo, duracionSeg);
    var segs = estructura(env, fps);

    /* Igual que el tempo: el detector de tonalidad y armonía NO vive aquí,
     * vive en js/motores/tonalidad.js, para que las pruebas midan el mismo
     * código que corre en la app. Si el módulo no está cargado, los campos
     * quedan como estaban siempre —pendiente y declarados—: es mejor un
     * análisis sin tonalidad que un análisis que la invente. */
    var K = (window.MDS && MDS.motores && MDS.motores.tonalidad) || null;
    var ton = K ? K.analizar(ch, sr) : null;
    var pendienteTon = {
      estado: "pendiente",
      nota: T("analisis.requiereEspectral", "Requiere análisis espectral armónico (motor Essentia u ") +
            T("analisis.motorWebNo", "otro); el motor web no lo determina y NO se inventa.")
    };

    // cambios de intensidad entre segmentos
    var cambios = [];
    for (var i = 1; i < segs.length; i++) {
      var d = segs[i].energia_media - segs[i - 1].energia_media;
      cambios.push({
        t: +segs[i].inicio.toFixed(2),
        dir: d >= 0 ? "sube" : "baja",
        magnitud: +Math.abs(d).toFixed(2)
      });
    }

    return {
      motor: "web",
      fecha: new Date().toISOString(),
      duracion: +duracionSeg.toFixed(3),
      sample_rate: sr,
      canales: meta.canales || 1,
      bpm: bpmInfo ? {
        valor: bpmInfo.bpm,
        confianza: bpmInfo.confianza,
        estado: bpmInfo.bpm === null ? "pendiente" : "estimado",
        /* La ambigüedad de octava viaja con el dato. Antes se elegía un
         * número en silencio y se enterraba la duda; ahora el reloj musical
         * la guarda y avisa, y el usuario puede corregirla a mano. */
        ambiguedad: bpmInfo.ambiguedad || null,
        candidatos: bpmInfo.candidatos || [],
        /* Qué tan fino puede afinar este detector, según la resolución de
         * la envolvente. A 43 tramas/s el error eran 4,5 BPM; a 172 son
         * 0,2. Sin esto no se sabe qué tolerancia es razonable. */
        resolucion_bpm: bpmInfo.resolucion_bpm,
        metodo: bpmInfo.metodo
      } : {
        valor: null, confianza: 0, estado: "sin_motor",
        ambiguedad: null, candidatos: [], resolucion_bpm: null,
        metodo: T("analisis.tempoNoCargado", "el módulo de tempo no está cargado")
      },
      compas: compas,
      beats: beats,
      silencios: silencios,
      energia: curvaEnergia(env, 16),
      estructura: segs,
      cambios: cambios,
      frases: segs.map(function (s) { return { t: +s.inicio.toFixed(2) }; }),
      puntos_corte: puntosDeCorte(segs, silencios, beats, env, fps),
      /* Con el motor cargado: los estados reales (estimado/indeciso/
       * sin_datos). Sin él: el pendiente de siempre. En ningún caso un
       * estado que el motor no haya declarado. */
      tonalidad: ton ? ton.tonalidad : pendienteTon,
      armonia: ton ? ton.armonia :
        { estado: "pendiente", nota: "Igual que tonalidad." },
      /* La huella (cromagrama medio de 12 números) viaja con el análisis
       * cuando el motor está: es lo que J3 usará para comparar temas sin
       * repetir la FFT. */
      huella: ton ? ton.huella : null,
      /* Transiciones finas resueltas HAY MALLA DE COMPÁS: los cortes ya
       * se ajustan al compás y las transiciones nuevas se miden sobre
       * él. Sin beats (detector de tempo ausente) el punto sigue
       * pendiente y declarado: la precisión no se puede prometer sin
       * malla. Igual que con tonalidad: el módulo ausente deja lo suyo. */
      campos_pendientes: (function () {
        var pend = [];
        if (!ton) { pend.push("tonalidad"); pend.push("armonia"); }
        if (!(beats && beats.length >= 2)) pend.push("transiciones_fine_deteccion");
        return pend;
      })()
    };
  }

  /* Motor web: decodifica con Web Audio y delega en analizarPCM. */
  function analizar(arrayBuffer) {
    return decodificar(arrayBuffer).then(function (buf) {
      return analizarPCM(buf.getChannelData(0), buf.sampleRate, {
        duracion: buf.duration,
        canales: buf.numberOfChannels
      });
    });
  }

  MDS.motores.analisis.registrar("web", {
    nombre: "Motor web (Web Audio API)",
    analizar: analizar,
    analizarPCM: analizarPCM
  });

  // Motor sustituible futuro (interfaz preparada, no implementado aún)
  MDS.motores.analisis.registrar("essentia", {
    nombre: T("analisis.essentiaPendiente", "Essentia (pendiente: binario local)"),
    analizar: function () {
      return Promise.reject(new Error(
        T("analisis.essentiaNoInstalado", "Motor Essentia no instalado. Interfaz preparada para sustituir el motor web.")
      ));
    }
  });

  /* Motor SERVIDOR — la ruta de cómputo (J16 del mapa maestro).
   *
   * Pide el análisis a `/api/computo/analisis` en vez de calcularlo aquí.
   * Existe porque la visión del proyecto es API-first: cualquier cliente
   * (PWA, móvil, escritorio) ha de poder pedirle al servidor que analice sin
   * llevar dentro ni una línea de este motor.
   *
   * Decodifica AQUÍ igual que el motor web y manda el WAV ya muestreado: el
   * servidor recibe exactamente los mismos números que analizaría el
   * navegador (mismo sample rate, mismas muestras del canal 0), así que el
   * resultado es idéntico — solo cambia DÓNDE se calcula. Si el servidor no
   * tiene ruta (o no tiene `node`), el error del servidor se propaga tal
   * cual: nada de silencios. */
  MDS.motores.analisis.registrar("servidor", {
    nombre: T("analisis.servidorPi", "Servidor (ruta de cómputo de la Pi)"),
    analizar: function (arrayBuffer) {
      if (typeof fetch !== "function") {
        return Promise.reject(new Error(
          T("analisis.sinFetch", "Este entorno no tiene fetch: la ruta de cómputo necesita red.")
        ));
      }
      return decodificar(arrayBuffer).then(function (buf) {
        var wav = MDS.motores.exportacion.audioBufferAWav(buf);
        return fetch("/api/computo/analisis", {
          method: "POST",
          headers: { "Content-Type": "audio/wav" },
          body: new Blob([wav], { type: "audio/wav" })
        }).then(function (resp) {
          return resp.json()
            .catch(function () { return {}; })
            .then(function (data) {
              if (!resp.ok || !data.ok) {
                throw new Error((data && data.error) ||
                  ("HTTP " + resp.status));
              }
              var a = data.analisis || {};
              a.procedencia = data.procedencia || null;
              return a;
            });
        });
      });
    }
  });
})();
