/* MusicDetectStudio — Compositor musical (motor).
 *
 * Qué hace: convierte una descripción escrita («dos minutos, introducción
 * suave, crescendo, clímax y final marcado») en parámetros, los parámetros
 * en una composición (notas, con tempo, tonalidad, acordes y secciones) y la
 * composición en audio sintetizado localmente o en un archivo MIDI.
 *
 * Tres reglas que no se saltan, igual que en `idea.js`:
 *
 *   1. SIN IA OBLIGATORIA. Interpretar texto son reglas y léxicos fijos:
 *      sale lo mismo siempre, no cuesta nada y funciona sin conexión ni
 *      proveedor configurado. La IA es opcional y va aparte.
 *   2. DETERMINISTA. Con los mismos parámetros y la misma semilla sale la
 *      misma composición, nota a nota. La aleatoriedad es una PRNG con
 *      semilla, no `Math.random()`.
 *   3. HONESTO sobre lo que es cada cosa. Lo que produce este módulo es
 *      una SECUENCIA (eventos) y un AUDIO SINTETIZADO con osciladores
 *      locales (Web Audio, sin muestras descargadas). Nunca se etiqueta
 *      como «audio generado por IA»: no lo es.
 *
 * No descarga nada, no abre red, no toca la Biblioteca y no usa el banco
 * de soundfonts (ese es de `midi-sonido.js`, que sí baja instrumentos).
 *
 * Formato de salida (el que pide `MDS.mid.escribirMid`):
 *   { tempo, tempos:[{t,bpm}], compases:[{t,numerador,denominador}],
 *     pistas:[{nombre, canal, programa, notas:[{t,dur,nota,vel}]}] }
 * con tiempos en SEGUNDOS. El mismo `comp` sirve para el MIDI y para el
 * render, así que no hay dos representaciones que se puedan desviar.
 *
 * Interfaz:
 *   porDefecto()                      -> parámetros base
 *   interpretar(texto)                -> {ok, params, trazas, sinEntender}
 *   componer(params)                  -> {ok, comp, advertencias}
 *   midiDe(comp)                      -> secuencia para escribirMid
 *   renderizar(comp, opciones)        -> Promise<AudioBuffer> (con Web Audio)
 *   nombreArchivo(params, ext)        -> nombre de fichero sugerido
 */
(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};
  MDS.motores = MDS.motores || {};

  /* ---------------- utilidades ---------------- */

  /* Minúsculas y sin acentos: «Clímax» y «climax» son lo mismo. */
  function plano(t) {
    return String(t === null || t === undefined ? "" : t).toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function acotar(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* PRNG con semilla (mulberry32): reproducible y sin depender de nada. */
  function prng(semilla) {
    var s = (semilla >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function elegir(r, lista) { return lista[Math.floor(r() * lista.length) % lista.length]; }

  /* ---------------- música: notas, escalas y acordes ---------------- */

  /* Nombres de nota en solfeo (el mismo orden que `tonalidad.js`). */
  var NOTAS = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#",
               "Sol", "Sol#", "La", "La#", "Si"];

  var ESCALA_MAYOR = [0, 2, 4, 5, 7, 9, 11];
  var CALIDAD_MAYOR = ["mayor", "menor", "menor", "mayor", "mayor", "menor", "disminuido"];
  var ESCALA_MENOR = [0, 2, 3, 5, 7, 8, 10];
  var CALIDAD_MENOR = ["menor", "disminuido", "mayor", "menor", "menor", "mayor", "mayor"];

  function escalaDe(modo) {
    return (plano(modo) === "menor") ? ESCALA_MENOR : ESCALA_MAYOR;
  }
  function calidadDe(modo) {
    return (plano(modo) === "menor") ? CALIDAD_MENOR : CALIDAD_MAYOR;
  }

  /* Índice de escala (puede pasarse de 7 o ser negativo) -> nota MIDI.
   * `octavaBase` es la octava de referencia (60 = Do4). */
  function midiDeGrado(tonica, modo, indice, octavaBase) {
    var esc = escalaDe(modo);
    var oct = Math.floor(indice / 7);
    var deg = ((indice % 7) + 7) % 7;
    return octavaBase + tonica + esc[deg] + 12 * oct;
  }

  /* Tríada del grado: fundamental, tercera y quinta, según la calidad que
   * toca a ese grado en el modo. Devuelve las tres notas dentro de una
   * octava alrededor de `octavaBase`. */
  function triada(tonica, modo, grado, octavaBase) {
    var cal = calidadDe(modo)[((grado % 7) + 7) % 7];
    var fundamental = midiDeGrado(tonica, modo, grado, octavaBase);
    var salto = (cal === "disminuido") ? 3 : (cal === "mayor") ? 4 : 3;
    var quinta = (cal === "disminuido") ? 6 : 7;
    return [fundamental, fundamental + salto, fundamental + quinta];
  }

  /* ---------------- familias de instrumentos ----------------
   * Cada familia tiene su programa General MIDI (para el .mid) y su voz de
   * síntesis local (para el WAV). Son las mismas familias en los dos
   * caminos: lo que se oye y lo que se exporta describen lo mismo. */
  var FAMILIAS = {
    piano:     { midi: 0,  etiqueta: "Piano" },
    cuerdas:   { midi: 48, etiqueta: "Cuerdas" },
    pad:       { midi: 89, etiqueta: T("cmt.colchon", "Colchón") },
    campanas:  { midi: 9,  etiqueta: "Campanas" },
    flauta:    { midi: 73, etiqueta: "Flauta" },
    organo:    { midi: 16, etiqueta: "Órgano" },
    synth:     { midi: 81, etiqueta: "Sintetizador" },
    bajo:      { midi: 33, etiqueta: "Bajo" },
    percusion: { midi: 0,  etiqueta: "Percusión" }
  };

  var MELODIAS = ["piano", "cuerdas", "flauta", "campanas", "synth", "organo"];
  var ARMONIAS = ["cuerdas", "pad", "organo"];
  var BAJOS = ["bajo", "synth"];

  /* ---------------- estilos ----------------
   * Cada estilo sugiere tempo, modo, progresión (índices de grado, 0 = I) e
   * instrumentos. Son SUGERENCIAS: los parámetros se pueden editar. */
  var ESTILOS = {
    suave:      { tempo: 84,  modo: "mayor", prog: [0, 5, 3, 4],
                  melodia: "campanas", armonia: "pad", bajo: "bajo",
                  percusion: false, int: 0.45 },
    elegante:   { tempo: 92,  modo: "mayor", prog: [0, 5, 3, 4],
                  melodia: "piano", armonia: "cuerdas", bajo: "bajo",
                  percusion: true, int: 0.55 },
    romantico:  { tempo: 88,  modo: "mayor", prog: [5, 3, 0, 4],
                  melodia: "piano", armonia: "cuerdas", bajo: "bajo",
                  percusion: false, int: 0.5 },
    energetico: { tempo: 128, modo: "menor", prog: [0, 5, 2, 6],
                  melodia: "synth", armonia: "pad", bajo: "bajo",
                  percusion: true, int: 0.8 },
    dramatico:  { tempo: 100, modo: "menor", prog: [0, 5, 2, 6],
                  melodia: "cuerdas", armonia: "pad", bajo: "bajo",
                  percusion: true, int: 0.7 },
    epico:      { tempo: 108, modo: "menor", prog: [0, 3, 5, 4],
                  melodia: "cuerdas", armonia: "organo", bajo: "bajo",
                  percusion: true, int: 0.85 },
    nostalgico: { tempo: 76,  modo: "mayor", prog: [5, 3, 0, 4],
                  melodia: "piano", armonia: "pad", bajo: "bajo",
                  percusion: false, int: 0.45 },
    patinaje:   { tempo: 98,  modo: "mayor", prog: [0, 5, 3, 4],
                  melodia: "piano", armonia: "cuerdas", bajo: "bajo",
                  percusion: true, int: 0.6 }
  };

  /* ---------------- secciones ----------------
   * Secciones reconocibles en el texto. `int` es la intensidad que sugiere
   * (0..1) y `peso` su proporción de la pieza cuando no se dicen compases. */
  var SECCIONES = {
    intro:      { nombre: T("cmt.intro", "Introducción"), int: 0.35, peso: 0.15 },
    desarrollo: { nombre: "Desarrollo",   int: 0.55, peso: 0.40 },
    estrofa:    { nombre: "Estrofa",      int: 0.5,  peso: 0.30 },
    estribillo: { nombre: "Estribillo",   int: 0.75, peso: 0.30 },
    puente:     { nombre: "Puente",       int: 0.6,  peso: 0.15 },
    climax:     { nombre: "Clímax",       int: 0.95, peso: 0.25 },
    calma:      { nombre: "Calma",        int: 0.3,  peso: 0.15 },
    final:      { nombre: "Final",        int: 0.7,  peso: 0.15 }
  };

  var ESTRUCTURA_DEFECTO = ["intro", "desarrollo", "climax", "final"];

  /* ------------------------------------------------------------------
   * INTERPRETAR TEXTO
   * ------------------------------------------------------------------
   * Reglas y léxicos fijos. Cada dato reconocido deja TRAZA («2 minutos» ->
   * duración 120 s) y lo que no se entiende va a `sinEntender` en vez de
   * inventarle significado. Nada se adivina por descarte.
   * ------------------------------------------------------------------ */
  function interpretar(texto) {
    var original = String(texto === null || texto === undefined ? "" : texto);
    var t = plano(original);
    var trazas = [];
    var sinEntender = [];
    var p = porDefecto();

    /* --- duración --- */
    var mDur = t.match(/(\d+)\s*(?:min|minutos|minuto)\b/) ||
               t.match(/(?:minutos|min)\s*[:=]?\s*(\d+)/);
    var mSeg = t.match(/(\d+)\s*(?:s\b|seg|segundos|segundo)/) ||
               t.match(/(?:segundos|seg)\s*[:=]?\s*(\d+)/);
    var mReloj = t.match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\b/);
    var duracion = null;
    if (mReloj) {
      duracion = parseInt(mReloj[1], 10) * 60 + parseInt(mReloj[2], 10);
      trazas.push({ campo: "duracion", texto: mReloj[0], valor: duracion });
    } else if (mDur) {
      duracion = parseInt(mDur[1], 10) * 60;
      trazas.push({ campo: "duracion", texto: mDur[0], valor: duracion });
    } else if (mSeg) {
      duracion = parseInt(mSeg[1], 10);
      trazas.push({ campo: "duracion", texto: mSeg[0], valor: duracion });
    } else {
      var NUMEROS = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
                      seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
      var mNum = t.match(/(\w+)\s*(?:min|minutos|minuto)\b/);
      if (mNum && NUMEROS[mNum[1]] !== undefined) {
        duracion = NUMEROS[mNum[1]] * 60;
        trazas.push({ campo: "duracion", texto: mNum[0], valor: duracion });
      }
    }
    if (duracion !== null) p.duracion = acotar(duracion, 10, 300);

    /* --- estilo y ambiente ---
     * Van PRIMERO: son la línea base que sugieren tempo, modo, progresión e
     * instrumentos. Lo que el usuario dice DESPUÉS de forma explícita (bpm,
     * compás, tonalidad, instrumentos) tiene que ganarle, así que esos
     * análisis van detrás. Si no, «en La menor» quedaba pisado por el modo
     * del estilo y «120 bpm» por el tempo del estilo. */
    var encontrados = [];
    Object.keys(ESTILOS).forEach(function (clave) {
      var sinonimos = { suave: ["suave", "dulce", "serena", "sereno", "tierno", "delicado"],
                        elegante: ["elegante", "fino", "clasico"],
                        romantico: ["romantic", "amor", "sentimental"],
                        energetico: ["energetic", "ritmo", "deportiv"],
                        dramatico: ["dramatic", "tension", "intenso", "oscuro"],
                        epico: ["epic", "triunfal", "grandioso", "heroic"],
                        nostalgico: ["nostalg", "melancolic", "triste", "recuerdo"],
                        patinaje: ["patinaje", "patinador", "programa", "figure skating"] }[clave] || [clave];
      for (var j = 0; j < sinonimos.length; j++) {
        if (t.indexOf(sinonimos[j]) >= 0) { encontrados.push(clave); return; }
      }
    });
    var PRIORIDAD_ESTILO = ["patinaje", "epico", "dramatico", "energetico",
                            "elegante", "romantico", "nostalgico", "suave"];
    var elegido = PRIORIDAD_ESTILO.filter(function (c) {
      return encontrados.indexOf(c) >= 0;
    })[0] || encontrados[0];
    if (elegido) {
      p.estilo = elegido;
      aplicarEstilo(p, elegido);
      trazas.push({ campo: "estilo", texto: elegido, valor: elegido });
      /* Ambiente que SOBRA: suaviza o endurece sin cambiar el estilo. */
      var ambiente = null;
      if (elegido !== "suave" && /suave|dulce|delicado|seren/.test(t)) ambiente = "suave";
      if (elegido !== "energetico" && elegido !== "epico" &&
          /energic|potente|fuerte|ritmado/.test(t)) ambiente = "fuerte";
      if (ambiente === "suave") {
        p.intensidadBase = acotar(p.intensidadBase - 0.18, 0.25, 1);
        p.tempo = Math.max(60, Math.round(p.tempo - 8));
        p.instrumentos.percusion = false;
        trazas.push({ campo: "ambiente", texto: "suave", valor: "suave" });
      } else if (ambiente === "fuerte") {
        p.intensidadBase = acotar(p.intensidadBase + 0.15, 0.25, 1);
        p.instrumentos.percusion = true;
        trazas.push({ campo: "ambiente", texto: "fuerte", valor: "fuerte" });
      }
    }

    /* --- tempo por palabras (pierde ante un bpm explícito, que va detrás) --- */
    var TEMPOS = [
      { re: /muy (?:lento|despacio|tranquil)/, bpm: 62 },
      { re: /(?:adagio|lento|despacio|calmado|sereno)/, bpm: 78 },
      { re: /(?:andante|tranquil|moderado|dulce|delicado)/, bpm: 94 },
      { re: /(?:allegro|animado|vivaz|movido)/, bpm: 124 },
      { re: /(?:presto|muy rapid|rapid|vertigin)/, bpm: 144 }
    ];
    for (var i = 0; i < TEMPOS.length; i++) {
      if (TEMPOS[i].re.test(t)) {
        p.tempo = TEMPOS[i].bpm;
        trazas.push({ campo: "tempo", texto: "palabra", valor: p.tempo });
        break;
      }
    }

    /* --- tempo explícito (prioridad máxima) --- */
    var mBpm = t.match(/(\d{2,3})\s*(?:bpm|pulsos)/) || t.match(/(?:bpm)\s*(\d{2,3})/);
    if (mBpm) {
      p.tempo = acotar(parseInt(mBpm[1], 10), 40, 200);
      trazas.push({ campo: "tempo", texto: mBpm[0], valor: p.tempo });
    }

    /* --- compás --- */
    var mComp = t.match(/\b(\d)\s*\/\s*(\d)\b/) ||
                t.match(/compas de (\d)\s*por\s*(\d)/) ||
                t.match(/compas de (\d)\s*(?:cuartos|cuatro|octavos|ocho)/);
    if (mComp) {
      p.numerador = parseInt(mComp[1], 10);
      p.denominador = mComp[2] ? parseInt(mComp[2], 10) : 4;
      trazas.push({ campo: "compas", texto: mComp[0],
                    valor: p.numerador + "/" + p.denominador });
    } else if (/\bvals\b/.test(t)) {
      p.numerador = 3; p.denominador = 4;
      trazas.push({ campo: "compas", texto: "vals", valor: "3/4" });
    }

    /* --- tonalidad (después del estilo: lo explícito manda) --- */
    var mTonal = t.match(/\ben\s+(do|re|mi|fa|sol|la|si)\s*(sostenido|bemol)?\s*(mayor|menor)\b/);
    if (mTonal) {
      p.tonica = NOTAS.map(plano).indexOf(mTonal[1]);
      p.modo = mTonal[3];
      if (mTonal[2] === "sostenido") p.tonica = (p.tonica + 1) % 12;
      if (mTonal[2] === "bemol") p.tonica = (p.tonica + 11) % 12;
      trazas.push({ campo: "tonalidad", texto: mTonal[0],
                    valor: NOTAS[p.tonica] + " " + p.modo });
    }

    /* --- instrumentos --- */
    if (/\b(?:sin|no)\s+(?:bateria|percusion)/.test(t)) {
      p.instrumentos.percusion = false;
      trazas.push({ campo: "percusion", texto: "sin percusión", valor: false });
    } else if (/\b(?:bateria|percusion|ritmado)\b/.test(t)) {
      p.instrumentos.percusion = true;
      trazas.push({ campo: "percusion", texto: T("cmt.percusion", "percusión"), valor: true });
    }
    if (/\bpiano\b/.test(t)) { p.instrumentos.melodia = "piano"; trazas.push({ campo: "melodia", texto: "piano", valor: "piano" }); }
    if (/\b(?:cuerdas|violin|orquesta)\b/.test(t)) { p.instrumentos.melodia = "cuerdas"; p.instrumentos.armonia = "cuerdas"; trazas.push({ campo: "melodia", texto: "cuerdas", valor: "cuerdas" }); }
    if (/\bflauta\b/.test(t)) { p.instrumentos.melodia = "flauta"; trazas.push({ campo: "melodia", texto: "flauta", valor: "flauta" }); }
    if (/\b(?:campana|campanas|celesta|glockenspiel)\b/.test(t)) { p.instrumentos.melodia = "campanas"; trazas.push({ campo: "melodia", texto: "campanas", valor: "campanas" }); }
    if (/\b(?:sintetizador|synth|electronic)/.test(t)) { p.instrumentos.melodia = "synth"; trazas.push({ campo: "melodia", texto: "synth", valor: "synth" }); }
    if (/\borgano\b|\borgue\b/.test(t)) { p.instrumentos.armonia = "organo"; trazas.push({ campo: "armonia", texto: T("cmt.organo", "órgano"), valor: "organo" }); }

    /* --- estructura --- */
    var estructura = [];
    var orden = ["intro", "calma", "desarrollo", "estrofa", "estribillo",
                 "puente", "climax", "final"];
    orden.forEach(function (id) {
      var sinonimos = {
        intro: ["introduccion", "inicio", "comienza", "empieza", "apertura"],
        calma: ["calma", "quietud", "reposo", "pianissimo"],
        desarrollo: ["desarrollo", "crescendo", "crece", "crecimiento", "evolucion"],
        estrofa: ["estrofa", "verso"],
        estribillo: ["estribillo", "coro"],
        puente: ["puente", "transicion", "cambio"],
        climax: ["climax", "clímax", "punto mas alto", "apogeo", "potente"],
        final: ["final", "cierre", "termina", "acaba", "despedida", "remate"]
      }[id];
      for (var j = 0; j < sinonimos.length; j++) {
        if (t.indexOf(sinonimos[j]) >= 0) {
          if (estructura.indexOf(id) < 0) estructura.push(id);
          return;
        }
      }
    });
    /* «final marcado» / «final fuerte»: cierra con energía. */
    var finalMarcado = /final\s+(?:marcado|fuerte|enérgico|energico|decidido)/.test(t) ||
                       /(?:remate|cierre)\s+fuerte/.test(t);
    if (estructura.length) {
      /* Se conservan en el orden musical natural, no en el del texto: así
         «clímax potente y final marcado» no invierte el recorrido. */
      p.estructura = orden.filter(function (id) {
        return estructura.indexOf(id) >= 0;
      }).map(function (id) {
        var s = SECCIONES[id];
        var sec = { id: id, compases: null, intensidad: s.int, crescendo: false };
        if (id === "desarrollo" && /crescendo|crece|crecimiento|evolucion/.test(t)) {
          sec.crescendo = true;
        }
        if (id === "final" && finalMarcado) sec.intensidad = 0.85;
        return sec;
      });
      trazas.push({ campo: "estructura", texto: estructura.join(", "),
                    valor: p.estructura.map(function (s) { return s.id; }).join(" → ") });
    }
    if (finalMarcado && estructura.indexOf("final") < 0) {
      p.estructura.push({ id: "final", compases: null, intensidad: 0.85, crescendo: false });
      trazas.push({ campo: "estructura", texto: T("cmt.final", "final marcado"), valor: "final" });
    }

    /* --- palabras que no se han entendido ---
     * El vocabulario conocido sale de las PROPIAS tablas de este módulo (más
     * una lista de apoyo), así que no hay dos listas que desviar. Se busca
     * sobre el texto en minúsculas y sin acentos, para que «Clímax» y
     * «climax» se traten igual y no queden restos de acentos. */
    var vocabulario = ["musica", "cancion", "pieza", "obra", "banda", "sonora",
      "ambient", "fondo", "instrumental", "programa", "patinaje", "artistic",
      "minutos", "minuto", "segundos", "seg", "bpm", "tempo", "compas",
      "mayor", "menor", "tonalidad", "tono", "acorde", "acordes", "progresion",
      "melodia", "armonia", "bajo", "bateria", "percusion", "crescendo",
      "potente", "marcado", "fuerte", "suave", "dulce", "delicado", "seren",
      "elegante", "romantic", "energic", "dramatic", "epic", "nostalg",
      "calma", "quietud", "reposo", "pianissimo", "estrofa", "verso",
      "estribillo", "coro", "puente", "transicion", "cambio", "climax",
      "desarrollo", "introduccion", "inicio", "comienza", "empieza",
      "apertura", "final", "cierre", "termina", "acaba", "despedida",
      "remate", "evolucion", "crecimiento", "crece", "duracion", "durate",
      "largo", "corta", "sonido", "sonora", "sintetizado", "piano", "cuerdas",
      "violin", "orquesta", "flauta", "campana", "campanas", "celesta",
      "glockenspiel", "sintetizador", "synth", "electronica", "electronico",
      "organo", "vals", "cuartos", "octavos", "por", "durante", "sobre",
      "para", "con", "hasta", "desde", "despues", "antes", "luego", "que",
      "este", "una", "uno", "dos", "tres", "cuatro", "cinco", "seis",
      "siete", "ocho", "nueve", "diez", "algo", "tranquil", "tranquilo",
      "lento", "despacio", "rapid", "movido", "animado", "vivaz", "moderado",
      "andante", "adagio", "presto", "calmado", "muy", "sostenido", "bemol"];
    var sinEntender = [];
    var vistos = {};
    (t.match(/[a-z0-9]{4,}/g) || []).forEach(function (w) {
      if (vistos[w]) return;
      vistos[w] = true;
      if (/^\d/.test(w)) return;
      var tocada = vocabulario.some(function (c) {
        return w === c || w.indexOf(c) === 0 || c.indexOf(w) === 0;
      }) || trazas.some(function (tr) {
        return plano(tr.texto).indexOf(w) >= 0 || tr.campo === w;
      });
      if (!tocada && sinEntender.indexOf(w) < 0) sinEntender.push(w);
    });

    /* Título: primeras palabras útiles de la descripción. */
    var trozos = original.trim().split(/\s+/).slice(0, 6).join(" ")
      .replace(/[.,;:!?]+$/, "");
    if (trozos) p.titulo = trozos.slice(0, 48);

    return {
      ok: true,
      vacia: !plano(original).trim(),
      params: p,
      trazas: trazas,
      sinEntender: sinEntender.slice(0, 12)
    };
  }

  /* Aplica el estilo a los parámetros que el texto aún no ha fijado. */
  function aplicarEstilo(p, estilo) {
    var e = ESTILOS[estilo];
    if (!e) return;
    p.tempo = e.tempo;
    p.modo = e.modo;
    p.progresion = e.prog.slice(0);
    p.instrumentos.melodia = e.melodia;
    p.instrumentos.armonia = e.armonia;
    p.instrumentos.bajo = e.bajo;
    p.instrumentos.percusion = e.percusion;
    p.intensidadBase = e.int;
  }

  /* ------------------------------------------------------------------
   * PARÁMETROS POR DEFECTO
   * ------------------------------------------------------------------ */
  function porDefecto() {
    return {
      titulo: "",
      estilo: "patinaje",
      duracion: 120,
      tempo: 98,
      numerador: 4,
      denominador: 4,
      tonica: 0,
      modo: "mayor",
      progresion: [0, 5, 3, 4],
      instrumentos: { melodia: "piano", armonia: "cuerdas", bajo: "bajo",
                      percusion: true },
      intensidadBase: 0.6,
      estructura: ESTRUCTURA_DEFECTO.map(function (id) {
        return { id: id, compases: null, intensidad: SECCIONES[id].int,
                 crescendo: false };
      }),
      semilla: 20261025,
      /* Variaciones por sección: cada entrada desplaza la semilla de UNA
         sección y de ninguna más, así que «variar el clímax» no cambia el
         resto. La clave `_k` identifica cada sección aunque haya repetidas. */
      variaciones: {}
    };
  }

  /* ------------------------------------------------------------------
   * COMPONER
   * ------------------------------------------------------------------
   * Devuelve SIEMPRE la misma pieza para los mismos parámetros. Los tiempos
   * van en segundos; el MIDI y el render salen de aquí.
   * ------------------------------------------------------------------ */
  function componer(params) {
    var p = Object.assign({}, porDefecto(), params || {});
    p.instrumentos = Object.assign({}, porDefecto().instrumentos,
                                   (params && params.instrumentos) || {});
    p.progresion = (Array.isArray(p.progresion) && p.progresion.length)
      ? p.progresion.slice(0, 8).map(function (g) { return ((g % 7) + 7) % 7; })
      : [0, 5, 3, 4];
    var advertencias = [];

    p.variaciones = (p.variaciones && typeof p.variaciones === "object")
      ? p.variaciones : {};

    p.tempo = acotar(Math.round(p.tempo) || 98, 40, 200);
    p.duracion = acotar(Math.round(p.duracion) || 120, 10, 300);
    p.numerador = acotar(Math.round(p.numerador) || 4, 2, 12);
    p.denominador = [2, 4, 8, 16].indexOf(p.denominador) >= 0 ? p.denominador : 4;
    p.tonica = ((Math.round(p.tonica) % 12) + 12) % 12;
    p.modo = (plano(p.modo) === "menor") ? "menor" : "mayor";

    /* Pulsos de negra por compás: 4/4 -> 4, 3/4 -> 3, 6/8 -> 3. */
    var pulsosPorCompas = p.numerador * 4 / p.denominador;
    var segPorPulso = 60 / p.tempo;
    var segPorCompas = pulsosPorCompas * segPorPulso;

    /* Compases totales: el que hace falta para la duración pedida, y de ahí
       sale la duración REAL (coherente por construcción, no aproximada).
       La advertencia «duracion-ajustada» se calcula AL FINAL, sobre la
       duración ya cuadrada con el reparto de secciones. */
    var compases = Math.max(1, Math.round(p.duracion / segPorCompas));
    var duracionReal = compases * segPorCompas;

    /* --- reparto de secciones --- */
    var estructura = (Array.isArray(p.estructura) && p.estructura.length)
      ? p.estructura : ESTRUCTURA_DEFECTO.map(function (id) {
          return { id: id, compases: null, intensidad: SECCIONES[id].int,
                   crescendo: false };
        });

    var sinPeso = estructura.filter(function (s) { return !(s.compases > 0); });
    var fijos = estructura.filter(function (s) { return s.compases > 0; })
                          .reduce(function (a, s) { return a + s.compases; }, 0);
    /* Clave única por sección: hace falta para poder repetir una sección y
       variarlas por separado sin pisarse. */
    estructura = estructura.map(function (s, i) {
      var copia = Object.assign({}, s);
      if (!copia._k) copia._k = (s.id || "seccion") + "#" + i;
      return copia;
    });
    var libres = Math.max(0, compases - fijos);
    if (fijos > compases) {
      advertencias.push("estructura-larga");
      libres = 0;
    }
    var sumaPeso = sinPeso.reduce(function (a, s) {
      return a + ((SECCIONES[s.id] || SECCIONES.desarrollo).peso);
    }, 0) || 1;

    var secciones = [];
    var acumulado = 0;
    /* Las secciones menos la última se reparten por peso con redondeo; la
     * ÚLTIMA recibe el resto (mínimo un compás). Si no, los redondeos
     * individuales sumaban más que el total y la pieza duraba más de lo
     * pedido. */
    estructura.forEach(function (s, i) {
      var def = SECCIONES[s.id] || SECCIONES.desarrollo;
      var esUltima = (i === estructura.length - 1);
      var n;
      if (s.compases > 0) {
        n = Math.round(s.compases);
      } else if (esUltima) {
        /* El resto es contra el TOTAL de compases ya asignados (fijos y
           libres), no contra `libres` solo: si no, cuando hay secciones con
           compases fijos la última se quedaba con 1 y la pieza duraba menos
           de lo pedido. */
        n = Math.max(1, compases - acumulado);
      } else {
        n = Math.round(libres * def.peso / sumaPeso);
      }
      if (n <= 0) return;
      secciones.push({
        id: s.id,
        nombre: def.nombre,
        _k: s._k,
        compases: n,
        inicioCompas: acumulado,
        inicio: acumulado * segPorCompas,
        duracion: n * segPorCompas,
        intensidad: acotar((s.intensidad !== undefined && s.intensidad !== null)
          ? s.intensidad : def.int, 0.15, 1),
        crescendo: !!s.crescendo
      });
      acumulado += n;
    });
    /* Cuadre del TOTAL. El «mínimo un compás» de la última y los
     * redondeos dejan a veces la pieza 1-2 compases más larga de lo pedido
     * (15 s salían 17,1 s sin ninguna advertencia). Aquí se reparte la
     * diferencia SOLO sobre las secciones libres —nunca sobre las que el
     * usuario fijó a mano—, de la mayor a la menor, de forma determinista.
     * Si las fijas ya se pasan del total, no hay margen y se respeta lo
     * pedido a mano (eso ya sale advertido como «estructura-larga»). */
    if (secciones.length) {
      var fijasK = {};
      estructura.forEach(function (s) {
        if (s.compases > 0) fijasK[s._k] = true;
      });
      var totalC = secciones.reduce(function (a, s) { return a + s.compases; }, 0);
      var dif = compases - totalC;
      var libresSec = secciones.filter(function (s) { return !fijasK[s._k]; })
        .sort(function (a, b) {
          return (b.compases - a.compases) || (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0));
        });
      var vueltas = libresSec.length * 2;
      for (var q = 0; dif !== 0 && q < vueltas; q++) {
        var sl = libresSec[q % libresSec.length];
        if (dif > 0) { sl.compases++; dif--; }
        else if (sl.compases > 1) { sl.compases--; dif++; }
      }
    }
    if (secciones.length) {
      var acc = 0;
      secciones.forEach(function (s) {
        s.inicioCompas = acc;
        s.inicio = acc * segPorCompas;
        s.duracion = s.compases * segPorCompas;
        acc += s.compases;
      });
      duracionReal = acc * segPorCompas;
    }
    /* La advertencia de duración se calcula sobre la duración FINAL ya
       cuadrada, no sobre el primer redondeo de compases. */
    if (Math.abs(duracionReal - p.duracion) > 1.5) {
      advertencias.push("duracion-ajustada");
    }

    /* --- generación de notas --- */
    var melodia = [], armonia = [], bajo = [], percusion = [];
    /* Cada sección lleva su PROPIA semilla derivada: variar una sección no
     * desplaza el azar de las demás. */
    secciones.forEach(function (sec, si) {
      var r = prng((p.semilla >>> 0) + si * 104729 +
                   ((p.variaciones && p.variaciones[sec._k]) || 0));
      var nivelDensidad = Math.floor(acotar(sec.intensidad, 0, 1) * 4.999); /* 0..4 */
      var motivo = crearMotivo(r, nivelDensidad);
      var crescendo = sec.crescendo;
      var crash = sec.intensidad >= 0.7;

      for (var c = 0; c < sec.compases; c++) {
        var compasGlobal = sec.inicioCompas + c;
        var t0 = compasGlobal * segPorCompas;
        var grado = p.progresion[compasGlobal % p.progresion.length];
        var acorde = triada(p.tonica, p.modo, grado, 55);

        /* Intensidad de este compás (crece si la sección lleva crescendo). */
        var frac = sec.compases > 1 ? c / (sec.compases - 1) : 1;
        var inten = acotar(sec.intensidad *
          (crescendo ? (0.55 + 0.45 * frac) : 1), 0.15, 1);
        var vel = acotar(38 + 76 * inten, 20, 118);

        /* --- ARMONÍA: la tríada sostenida todo el compás --- */
        acorde.forEach(function (n, k) {
          armonia.push({ t: t0, dur: segPorCompas * 0.98,
                         nota: acotar(n, 40, 79),
                         vel: Math.round(vel * 0.5),
                         seccion: sec.id });
        });

        /* --- BAJO: fundamental en el 1, y en el 3 si hay energía --- */
        var raizBajo = acotar(p.tonica + escalaDe(p.modo)[((grado % 7) + 7) % 7] + 36, 33, 52);
        bajo.push({ t: t0, dur: segPorPulso * Math.min(2, pulsosPorCompas),
                    nota: raizBajo, vel: Math.round(vel * 0.8), seccion: sec.id });
        if (pulsosPorCompas >= 3 && inten >= 0.5) {
          bajo.push({ t: t0 + segPorPulso * Math.floor(pulsosPorCompas / 2),
                      dur: segPorPulso * Math.min(2, pulsosPorCompas - Math.floor(pulsosPorCompas / 2)),
                      nota: raizBajo, vel: Math.round(vel * 0.62), seccion: sec.id });
        }

        /* --- MELODÍA: el motivo de la sección, sobre el acorde --- */
        var base = grado + 7;                       /* una octava por encima */
        motivo.ritmo.forEach(function (rp, k) {
          var desde = rp[0] * segPorCompas;
          var dur = Math.max(segPorPulso * 0.25, rp[1] * segPorCompas * 0.92);
          var indice = base + motivo.grados[k];
          var n = midiDeGrado(p.tonica, p.modo, indice, 60);
          /* En los clímax la melodía sube una octava: es lo que hace que el
             punto alto se OIGA y no solo se lea en la lista. */
          if (inten >= 0.85 && n < 76) n += 12;
          melodia.push({ t: t0 + desde, dur: dur,
                         nota: acotar(n, 55, 91),
                         vel: Math.round(vel * (0.9 + 0.1 * ((k % 2) ? 0.8 : 1))),
                         seccion: sec.id });
        });

        /* --- PERCUSIÓN --- */
        if (p.instrumentos.percusion) {
          percusion.push({ t: t0, dur: 0.1, nota: 36, vel: Math.round(vel), seccion: sec.id });
          if (pulsosPorCompas >= 3 && inten >= 0.45) {
            percusion.push({ t: t0 + segPorPulso * Math.floor(pulsosPorCompas / 2),
                             dur: 0.1, nota: 36, vel: Math.round(vel * 0.85), seccion: sec.id });
          }
          if (inten >= 0.5) {
            percusion.push({ t: t0 + segPorPulso * 1, dur: 0.1, nota: 38,
                             vel: Math.round(vel * 0.8), seccion: sec.id });
            if (pulsosPorCompas >= 4) {
              percusion.push({ t: t0 + segPorPulso * 3, dur: 0.1, nota: 38,
                               vel: Math.round(vel * 0.8), seccion: sec.id });
            }
          }
          var pasoHat = (inten >= 0.62) ? 0.5 : 1;      /* corcheas o negras */
          for (var h = 0; h < pulsosPorCompas; h += pasoHat) {
            percusion.push({ t: t0 + h * segPorPulso, dur: 0.05, nota: 42,
                             vel: Math.round(vel * 0.45), seccion: sec.id });
          }
          if (crash && c === 0) {
            percusion.push({ t: t0, dur: 0.9, nota: 49, vel: Math.round(vel * 0.9),
                             seccion: sec.id });
          }
        }
      }
    });

    var comp = {
      params: p,
      secciones: secciones,
      duracionReal: duracionReal,
      tempo: p.tempo,
      numerador: p.numerador,
      denominador: p.denominador,
      pistas: [
        { nombre: "Melodía", canal: 0, familia: p.instrumentos.melodia,
          programa: FAMILIAS[p.instrumentos.melodia] ? FAMILIAS[p.instrumentos.melodia].midi : 0,
          notas: melodia },
        { nombre: "Armonía", canal: 1, familia: p.instrumentos.armonia,
          programa: FAMILIAS[p.instrumentos.armonia] ? FAMILIAS[p.instrumentos.armonia].midi : 48,
          notas: armonia },
        { nombre: "Bajo", canal: 2, familia: p.instrumentos.bajo,
          programa: FAMILIAS[p.instrumentos.bajo] ? FAMILIAS[p.instrumentos.bajo].midi : 33,
          notas: bajo }
      ],
      instrumentos: p.instrumentos
    };
    if (p.instrumentos.percusion && percusion.length) {
      comp.pistas.push({ nombre: "Percusión", canal: 9, familia: "percusion",
                         programa: 0, notas: percusion });
    }

    comp.secciones.forEach(function (s) {
      s.notas = [].concat(melodia, armonia, bajo, percusion)
        .filter(function (n) {
          return n.seccion === s.id;
        }).length;
    });

    return { ok: true, comp: comp, advertencias: advertencias };
  }

  /* Ritmo del motivo: fracciones del compás, de modo que sirva igual en 4/4,
     3/4 o 6/8. Nivel 0 = notas largas, 4 = muy movido. */
  var RITMOS = [
    [[0, 0.5]],
    [[0, 0.5], [0.5, 0.5]],
    [[0, 0.25], [0.25, 0.25], [0.5, 0.5]],
    [[0, 0.25], [0.25, 0.25], [0.5, 0.25], [0.75, 0.25]],
    [[0, 0.25], [0.25, 0.25], [0.5, 0.25], [0.75, 0.125], [0.875, 0.125]]
  ];
  /* Saltos melódicos: casi siempre paso conjunto, alguna tercera. */
  var SALTOS = [-2, -1, -1, 0, 1, 1, 2, 3];

  function crearMotivo(r, nivelDensidad) {
    var nivel = acotar(nivelDensidad, 0, 4);
    var ritmo = RITMOS[Math.min(RITMOS.length - 1, nivel)].slice();
    /* El motivo duro (nivel 4) se aligera en secciones suaves y al revés. */
    if (nivelDensidad < 2 && ritmo.length > 2) ritmo = ritmo.slice(0, 2);
    var grados = ritmo.map(function (rp, i) {
      if (i === 0) return elegir(r, [0, 1, 2, 4]);
      return elegir(r, SALTOS);
    });
    return { ritmo: ritmo, grados: grados };
  }

  /* ------------------------------------------------------------------
   * MIDI
   * ------------------------------------------------------------------ */
  function midiDe(comp) {
    var c = comp || {};
    var p = c.params || porDefecto();
    var sec = {
      tempo: p.tempo,
      pulsosPorNegra: 480,
      tempos: [{ t: 0, bpm: p.tempo }],
      compases: [{ t: 0, numerador: p.numerador, denominador: p.denominador }],
      pistas: []
    };
    (c.pistas || []).forEach(function (pista) {
      if (!pista.notas || !pista.notas.length) return;
      sec.pistas.push({
        nombre: pista.nombre,
        canal: pista.canal,
        programa: pista.programa,
        notas: pista.notas.map(function (n) {
          return { t: n.t, dur: n.dur, nota: n.nota, vel: n.vel };
        })
      });
    });
    return sec;
  }

  /* ------------------------------------------------------------------
   * RENDER: audio sintetizado con osciladores locales
   * ------------------------------------------------------------------
   * Sin muestras, sin descargas, sin red. Lo que se oye es lo mismo que
   * describe la secuencia MIDI (mismas notas y mismos tiempos).
   * ------------------------------------------------------------------ */
  function renderizar(comp, opciones) {
    var op = opciones || {};
    var Ctx = raiz.OfflineAudioContext || (raiz.window && raiz.window.OfflineAudioContext);
    if (!Ctx) return Promise.reject(new Error("sin Web Audio"));

    var sr = op.sampleRate || 44100;
    var dur = Math.max(0.5, (comp.duracionReal || 0) + 1.4);
    var ctx = new Ctx(2, Math.ceil(dur * sr), sr);

    var master = ctx.createGain();
    master.gain.value = 0.85;
    var comp2 = null;
    try { comp2 = ctx.createDynamicsCompressor(); } catch (e) { comp2 = null; }
    if (comp2) { master.connect(comp2); comp2.connect(ctx.destination); }
    else { master.connect(ctx.destination); }

    /* Un solo búfer de ruido para toda la percusión. Se rellena con el PRNG
     * sembrado del módulo a partir de la semilla de la composición: así dos
     * renders de la misma pieza suenan EXACTAMENTE igual (antes se rellenaba
     * con Math.random() y «mismos parámetros -> misma música» no llegaba
     * hasta el audio), y semillas distintas dan ruidos distintos. */
    var ruido = null;
    function bufferRuido() {
      if (ruido) return ruido;
      var n = Math.ceil(2 * sr);
      ruido = ctx.createBuffer(1, n, sr);
      var d = ruido.getChannelData(0);
      var azar = prng((comp && comp.params && comp.params.semilla) || 1);
      for (var i = 0; i < n; i++) d[i] = azar() * 2 - 1;
      return ruido;
    }

    function frecuencia(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

    /* Envolvente lineal en tres tramos: ataque, sostenido y suelta. */
    function envolvente(g, t, dur, ataque, suelta, pico) {
      var fin = t + dur + suelta;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(pico, t + ataque);
      g.gain.setValueAtTime(pico, Math.max(t + ataque + 0.001, t + dur));
      g.gain.exponentialRampToValueAtTime(0.0001, Math.max(t + ataque + 0.002, fin));
      return fin;
    }

    function voz(familia, t, dur, midi, vel) {
      var f = frecuencia(midi);
      var pico = 0.22 * (vel / 100);
      var g = ctx.createGain();
      g.connect(master);
      var salida = envolvente(g, t, dur, 0.01, 0.08, pico);

      function osc(tipo, fq, nivel, desafina) {
        var o = ctx.createOscillator();
        o.type = tipo;
        o.frequency.value = fq * (desafina ? Math.pow(2, desafina / 1200) : 1);
        var og = ctx.createGain();
        og.gain.value = nivel;
        o.connect(og); og.connect(g);
        o.start(t); o.stop(salida + 0.02);
        return o;
      }

      switch (familia) {
        case "piano":
          osc("triangle", f, 0.7); osc("sine", f * 2, 0.22);
          envolvente(g, t, dur, 0.004, Math.min(1.6, dur + 0.5), pico * 1.1);
          break;
        case "cuerdas":
          osc("sawtooth", f, 0.34, -6); osc("sawtooth", f, 0.34, 6);
          envolvente(g, t, dur, 0.09, 0.18, pico * 0.9);
          break;
        case "pad":
          osc("triangle", f, 0.3, -8); osc("triangle", f, 0.3, 0);
          osc("triangle", f, 0.24, 8);
          envolvente(g, t, dur, 0.26, 0.5, pico * 0.8);
          break;
        case "campanas":
          osc("sine", f, 0.6); osc("sine", f * 3, 0.16);
          envolvente(g, t, Math.max(dur, 0.4), 0.002, 1.5, pico);
          break;
        case "flauta":
          osc("sine", f, 0.62); osc("sine", f * 2, 0.08);
          envolvente(g, t, dur, 0.07, 0.14, pico * 0.95);
          break;
        case "organo":
          osc("sine", f, 0.5); osc("sine", f * 2, 0.26); osc("sine", f * 3, 0.14);
          envolvente(g, t, dur, 0.03, 0.1, pico * 0.9);
          break;
        case "synth":
          osc("square", f, 0.3); osc("sawtooth", f, 0.18, 4);
          envolvente(g, t, dur, 0.012, 0.12, pico * 0.85);
          break;
        case "bajo":
          osc("sine", f, 0.75); osc("triangle", f, 0.3);
          envolvente(g, t, dur, 0.012, 0.1, pico * 1.15);
          break;
        default:
          osc("triangle", f, 0.5);
      }
    }

    /* Percusión: bombo, caja, hi-hat y crash sintetizados. */
    function percusion(nota, t, vel) {
      var nivel = 0.5 * (vel / 100);
      if (nota === 36) {                       /* bombo */
        var o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
        var g = ctx.createGain();
        g.gain.setValueAtTime(nivel, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + 0.32);
      } else if (nota === 38) {                /* caja */
        var s = ctx.createBufferSource(); s.buffer = bufferRuido();
        var hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1100;
        var gc = ctx.createGain();
        gc.gain.setValueAtTime(nivel * 0.8, t);
        gc.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
        s.connect(hp); hp.connect(gc); gc.connect(master);
        s.start(t); s.stop(t + 0.2);
        var cuerpo = ctx.createOscillator(); cuerpo.type = "triangle";
        cuerpo.frequency.value = 190;
        var gb = ctx.createGain();
        gb.gain.setValueAtTime(nivel * 0.4, t);
        gb.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        cuerpo.connect(gb); gb.connect(master);
        cuerpo.start(t); cuerpo.stop(t + 0.12);
      } else if (nota === 49) {                /* crash */
        var c1 = ctx.createBufferSource(); c1.buffer = bufferRuido();
        var hp2 = ctx.createBiquadFilter(); hp2.type = "highpass"; hp2.frequency.value = 4800;
        var gx = ctx.createGain();
        gx.gain.setValueAtTime(nivel * 0.55, t);
        gx.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        c1.connect(hp2); hp2.connect(gx); gx.connect(master);
        c1.start(t); c1.stop(t + 1.2);
      } else {                                 /* hi-hat y demás metales */
        var hh = ctx.createBufferSource(); hh.buffer = bufferRuido();
        var hp3 = ctx.createBiquadFilter(); hp3.type = "highpass"; hp3.frequency.value = 7200;
        var gh = ctx.createGain();
        gh.gain.setValueAtTime(nivel * 0.4, t);
        gh.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        hh.connect(hp3); hp3.connect(gh); gh.connect(master);
        hh.start(t); hh.stop(t + 0.08);
      }
    }

    var total = 0;
    (comp.pistas || []).forEach(function (pista) {
      if (pista.familia === "percusion") {
        pista.notas.forEach(function (n) { percusion(n.nota, n.t, n.vel); total++; });
      } else {
        pista.notas.forEach(function (n) {
          voz(pista.familia, n.t, n.dur, n.nota, n.vel); total++;
        });
      }
    });

    return ctx.startRendering().then(function (buffer) {
      try { ctx.close && ctx.close(); } catch (e) { /* opcional */ }
      buffer.__compositorNotas = total;
      return buffer;
    });
  }

  /* ------------------------------------------------------------------ */
  function nombreArchivo(params, extension) {
    var base = String((params && params.titulo) || "composicion")
      .replace(/[^\w\-\u00c0-\u017f]+/g, "_").replace(/^_+|_+$/g, "");
    return (base.slice(0, 48) || "composicion") +
           "_" + ((params && params.tempo) || 98) + "bpm" +
           "." + (extension || "wav");
  }

  MDS.motores.compositor = {
    porDefecto: porDefecto,
    interpretar: interpretar,
    componer: componer,
    midiDe: midiDe,
    renderizar: renderizar,
    nombreArchivo: nombreArchivo,
    NOTAS: NOTAS,
    FAMILIAS: FAMILIAS,
    ESTILOS: ESTILOS,
    SECCIONES: SECCIONES,
    VERSION: 1
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = MDS.motores.compositor;
  }
})(typeof window !== "undefined" ? window : this);
