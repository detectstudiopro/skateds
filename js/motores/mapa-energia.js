/* MusicDetectStudio — Mapa de energía (J2)
 *
 * Mapa interactivo de energía de toda la biblioteca musical.
 * Extiende la curva de energía del timeline (J1) a todas las piezas: cada
 * pieza se coloca una tras otra en una línea de tiempo común, con su banda,
 * su curva escalonada, sus marcadores (puntos de corte, cambios y pico), y
 * con exportación de regiones de alta/baja energía (JSON y WAV).
 *
 * TODO el trabajo pesado ocurre aquí, en el navegador: el audio de los temas
 * del proyecto vive en IndexedDB (js/proyecto.js) y nunca sale del equipo.
 */
(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};
  MDS.motores = MDS.motores || {};

  var svgNS = "http://www.w3.org/2000/svg";
  var MARGEN_IZQ = 100;      // px reservados a la escala
  var MARGEN_DER = 60;
  var ALTO = 270;            // alto total del SVG
  var UMBRAL_ALTA = 0.66;
  var UMBRAL_BAJA = 0.33;
  var MAX_MARCADORES = 600;  // techo de seguridad para bibliotecas grandes
  var MAX_WAV = 40;          // techo de recortes WAV por exportación

  /* ------------------------------------------------------------------
   * Estado del mapa
   * ------------------------------------------------------------------ */
  var estado = {
    datos: [],           // piezas con análisis de energía
    filtrados: [],       // tras aplicar filtros
    zoom: 1,
    panX: 0,
    cursorPos: 0,
    duracionTotal: 0,
    verSecciones: true,  // bandas de fondo por pieza
    verEnergia: true,    // curva escalonada
    verMarcadores: true, // cortes, cambios y picos
    verPiezas: true,     // fila de barras con nombre
    filtros: {
      fuente: "todas",
      generos: [],
      genero: "",
      tempoMin: 40,
      tempoMax: 300,
      energiaMin: 0,
      energiaMax: 1
    },
    conectado: false     // listeners de documento registrados una sola vez
  };

  /* Estado de arrastre (paneo) a nivel de módulo: los listeners de
   * `window` se registran UNA vez y leen estas variables. */
  var pan = null;             // {x0, pan0, movido}
  var ultimoRaton = null;     // {x, y} para buscar tras soltar
  var clicSuplicado = false;  // hubo arrastre: el click no busca

  /* ------------------------------------------------------------------
   * Utilidades
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }

  function pxPorSeg() { return 100 * estado.zoom; }

  function segAPx(t) {
    return MARGEN_IZQ + t * pxPorSeg() + estado.panX;
  }

  function pxASeg(x) {
    return (x - MARGEN_IZQ - estado.panX) / pxPorSeg();
  }

  function txt(t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function colorEnergia(e) {
    // Gradiente: azul (bajo) → amarillo (medio) → rojo (alto)
    if (e < UMBRAL_BAJA) return "hsl(220, 70%, 50%)";
    if (e < UMBRAL_ALTA) return "hsl(45, 85%, 52%)";
    return "hsl(0, 70%, 50%)";
  }

  function num(v, porDefecto) {
    return (typeof v === "number" && isFinite(v)) ? v : porDefecto;
  }

  function crear(tag) { return document.createElementNS(svgNS, tag); }

  function seguro(s) {
    return String(s || "pieza").replace(/[^\w\-]+/g, "_").slice(0, 40);
  }

  /* ------------------------------------------------------------------
   * Cargar datos: piezas de la biblioteca + temas analizados del proyecto
   * ------------------------------------------------------------------ */
  function desdePieza(pieza, tema) {
    /* El análisis puede venir anidado (`pieza.analisis`) o en el propio
     * elemento (datos de prueba). El motor web NO produce `energia_media`
     * arriba: la media se calcula desde la estructura. */
    var an = pieza.analisis ||
      ((pieza.energia_media !== undefined || pieza.estructura) ? pieza : {});
    var estructura = an.estructura || [];
    if (an.energia_media === undefined && !estructura.length) return null;

    var media = num(an.energia_media, estructura.length
      ? estructura.reduce(function (s, x) {
          return s + num(x.energia_media, 0.5);
        }, 0) / estructura.length
      : 0.5);

    /* `an.bpm` es objeto {valor,…} en el motor web y número en los datos
     * de prueba; `tonalidad` es objeto {estado,…}: no se cuela "[object Object]". */
    var bpm = (an.bpm && typeof an.bpm === "object") ? num(an.bpm.valor, 0)
      : num(an.bpm, 0);
    var ton = (an.tonalidad && typeof an.tonalidad === "object")
      ? (an.tonalidad.nota || an.tonalidad.estado || "")
      : (an.tonalidad || "");

    return {
      id: pieza.id || pieza.nombre || "",
      nombre: pieza.nombre || "(sin nombre)",
      duracion: num(pieza.duracion, 0),
      energia_media: media,
      estructura: estructura,
      cambios: an.cambios || [],
      puntos_corte: an.puntos_corte || [],
      bpm: bpm,
      tonalidad: ton,
      fuente: pieza.fuente || an.fuente || "local",
      genero: pieza.genero || an.genero || "",
      etiquetas: pieza.etiquetas || an.etiquetas || [],
      ruta: pieza.ruta || pieza.path || null,
      /* Referencia directa al tema del proyecto: es la vía para obtener su
       * audio (IndexedDB) al exportar WAV. No se serializa nunca. */
      _tema: tema || null
    };
  }

  function cargarDatos() {
    var p = (MDS.proyecto && MDS.proyecto.actual) || null;
    var datos = [];

    if (p && p.biblioteca && p.biblioteca.piezas) {
      p.biblioteca.piezas.forEach(function (pieza) {
        var d = desdePieza(pieza, null);
        if (d) datos.push(d);
      });
    }
    /* Los temas analizados del propio proyecto también son parte del mapa
     * (y los únicos con audio disponible para exportar WAV). */
    if (p && p.musica && p.musica.temas) {
      p.musica.temas.forEach(function (tema) {
        if (!tema.analisis) return;
        var d = desdePieza({
          id: tema.id, nombre: tema.nombre || "(tema)",
          duracion: num(tema.duracion, 0), analisis: tema.analisis,
          fuente: "proyecto", ruta: null
        }, tema);
        if (d) datos.push(d);
      });
    }

    estado.datos = datos;
    poblarFiltros();
    aplicarFiltros();
  }

  /* Rellena el desplegable de géneros con lo que haya en los datos. */
  function poblarFiltros() {
    var sel = $("mapa-genero");
    if (!sel) return;
    var generos = {};
    estado.datos.forEach(function (d) {
      if (d.genero) generos[d.genero] = true;
    });
    var actual = sel.value;
    while (sel.options.length > 1) sel.remove(1);
    Object.keys(generos).sort().forEach(function (g) {
      var o = document.createElement("option");
      o.value = g;
      o.textContent = g;
      sel.appendChild(o);
    });
    if (actual) sel.value = actual;
  }

  /* ------------------------------------------------------------------
   * Filtrado (admite las dos grafías de clave: tempoMin y tempo-min)
   * ------------------------------------------------------------------ */
  function aplicarFiltros() {
    var f = estado.filtros;
    var fuente = f.fuente || "todas";
    /* Precedencia a la grafía con guion (la que escribe la UI): si no, el
     * valor por defecto de la clave canónica tapaba siempre el filtro. */
    var tMin = num(f["tempo-min"], num(f.tempoMin, 40));
    var tMax = num(f["tempo-max"], num(f.tempoMax, 300));
    var eMin = num(f["energia-min"], num(f.energiaMin, 0));
    var eMax = num(f["energia-max"], num(f.energiaMax, 1));
    var generos = (f.generos && f.generos.length) ? f.generos
      : (f.genero && f.genero !== "" ? [f.genero] : []);

    estado.filtrados = estado.datos.filter(function (d) {
      if (fuente !== "todas" && d.fuente !== fuente) return false;
      if (generos.length && generos.indexOf(d.genero) === -1) return false;
      if (d.bpm && (d.bpm < tMin || d.bpm > tMax)) return false;
      if (d.energia_media < eMin || d.energia_media > eMax) return false;
      return true;
    });
    calcularOffsets();
    pintarLeyenda();
  }

  /* Las piezas se colocan una tras otra: cada una recibe su offset. */
  function calcularOffsets() {
    var t = 0;
    estado.filtrados.forEach(function (d) {
      d._off = t;
      t += (d.duracion || 0);
    });
    estado.duracionTotal = t;
  }

  /* ------------------------------------------------------------------
   * Regiones de alta / baja energía (para exportar)
   * ------------------------------------------------------------------ */
  function regiones(tipo) {
    calcularOffsets();
    var out = [];
    estado.filtrados.forEach(function (d) {
      var segs = (d.estructura && d.estructura.length) ? d.estructura : null;
      if (segs) {
        segs.forEach(function (s, i) {
          var ini = num(s.inicio, 0);
          var fin = (i + 1 < segs.length)
            ? num(segs[i + 1].inicio, d.duracion || 0)
            : (d.duracion || ini);
          if (fin <= ini) fin = ini + 1;
          var e = num(s.energia_media, d.energia_media);
          var querida = (tipo === "alta" && e >= UMBRAL_ALTA) ||
                        (tipo === "baja" && e < UMBRAL_BAJA) ||
                        tipo === "todas";
          if (!querida) return;
          out.push({
            pieza: d.nombre, id: d.id, ruta: d.ruta,
            inicio: +(d._off + ini).toFixed(2),
            fin: +(d._off + fin).toFixed(2),
            inicio_pieza: +ini.toFixed(2),
            fin_pieza: +fin.toFixed(2),
            energia: +e.toFixed(3)
          });
        });
      } else {
        var e = num(d.energia_media, 0.5);
        var querida = (tipo === "alta" && e >= UMBRAL_ALTA) ||
                      (tipo === "baja" && e < UMBRAL_BAJA) ||
                      tipo === "todas";
        if (!querida) return;
        out.push({
          pieza: d.nombre, id: d.id, ruta: d.ruta,
          inicio: +d._off.toFixed(2),
          fin: +(d._off + (d.duracion || 0)).toFixed(2),
          inicio_pieza: 0,
          fin_pieza: +(d.duracion || 0).toFixed(2),
          energia: +e.toFixed(3)
        });
      }
    });
    /* Unir segmentos contiguos de la misma pieza con la misma energía. */
    var unidas = [];
    out.forEach(function (r) {
      var ult = unidas[unidas.length - 1];
      if (ult && ult.id === r.id && Math.abs(ult.fin - r.inicio) < 0.01) {
        ult.fin = r.fin;
        ult.fin_pieza = r.fin_pieza;
        ult.energia = Math.max(ult.energia, r.energia);
      } else {
        unidas.push(r);
      }
    });
    return unidas;
  }

  /* ------------------------------------------------------------------
   * Exportación
   * ------------------------------------------------------------------ */
  function decir(msg, err) {
    var el = $("map-export-status");
    if (!el) return;
    el.textContent = msg || "";
    el.style.color = err ? "var(--mal)" : "";
  }

  function descargarBlob(blob, nombre) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }

  function exportarJSON(tipo) {
    tipo = tipo || "todas";
    var regs = regiones(tipo === "alta" || tipo === "baja" ? tipo : "todas");
    var doc = {
      generado: new Date().toISOString(),
      aplicacion: "SkateDS",
      tipo: tipo,
      filtros: JSON.parse(JSON.stringify(estado.filtros)),
      piezas: estado.filtrados.length,
      duracion_total: +estado.duracionTotal.toFixed(2),
      umbrales: { alta: UMBRAL_ALTA, baja: UMBRAL_BAJA },
      regiones: regs
    };
    descargarBlob(new Blob([JSON.stringify(doc, null, 2)],
                           { type: "application/json" }),
                  "mapa-energia-" + tipo + ".json");
    decir(window.T("mapaEnergia.jsonExportadas", { n: regs.length }));
    return regs;
  }

  /* Recorta un AudioBuffer entre dos segundos y devuelve otro más corto. */
  function recortar(buf, ini, fin) {
    var sr = buf.sampleRate;
    var i0 = Math.max(0, Math.floor(ini * sr));
    var i1 = Math.min(buf.length, Math.floor(fin * sr));
    var n = i1 - i0;
    if (n < 1) return null;
    var out = null;
    if (typeof AudioBuffer !== "undefined") {
      try {
        out = new AudioBuffer({ length: n,
                                numberOfChannels: buf.numberOfChannels,
                                sampleRate: sr });
      } catch (e) { out = null; }
    }
    if (!out) {
      /* Navegadores sin constructor: el contexto del reproductor crea buffers. */
      var rep = MDS.motores.reproductor;
      var ctx = rep && rep.despertar && rep.despertar();
      if (!ctx || !ctx.createBuffer) return null;
      out = ctx.createBuffer(buf.numberOfChannels, n, sr);
    }
    for (var c = 0; c < buf.numberOfChannels; c++) {
      out.getChannelData(c).set(buf.getChannelData(c).subarray(i0, i1));
    }
    return out;
  }

  /* Exporta las regiones de una energía a WAV, recortando el audio que el
   * propio proyecto guarda en IndexedDB. Si una pieza no tiene audio en este
   * dispositivo se cuenta y se avisa: no se inventa nada. */
  function exportarWAV(tipo) {
    tipo = (tipo === "baja") ? "baja" : "alta";
    var regs = regiones(tipo);
    if (!regs.length) {
      decir(tipo === "baja"
        ? window.T("mapaEnergia.sinRegionesBaja")
        : window.T("mapaEnergia.sinRegionesAlta"), true);
      return Promise.resolve(false);
    }
    var motores = MDS.motores || {};
    var exp = motores.exportacion;
    var rep = motores.reproductor;
    if (!exp || typeof exp.audioBufferAWav !== "function" ||
        !rep || typeof rep.bufferDeTema !== "function") {
      decir(window.T("mapaEnergia.wavNoDisponible"), true);
      return Promise.resolve(false);
    }

    var porId = {};
    estado.filtrados.forEach(function (d) {
      if (d._tema && d._tema.id) porId[d.id] = d._tema;
    });
    var conAudio = [], sinAudio = 0;
    regs.forEach(function (r) {
      if (porId[r.id]) conAudio.push(r); else sinAudio++;
    });
    if (!conAudio.length) {
      decir(window.T("mapaEnergia.wavSinPzasAudio", { n: regs.length }), true);
      return Promise.resolve(false);
    }
    if (conAudio.length > MAX_WAV) {
      decir(window.T("mapaEnergia.wavDemasiadas",
                     { n: conAudio.length, max: MAX_WAV }));
      conAudio = conAudio.slice(0, MAX_WAV);
    } else {
      decir(window.T("mapaEnergia.wavRecortando", { n: conAudio.length }));
    }

    var hechos = 0, fallos = 0;
    var n = 0;
    var cadena = Promise.resolve();
    conAudio.forEach(function (r) {
      cadena = cadena.then(function () {
        var tema = porId[r.id];
        return rep.bufferDeTema(tema).then(function (buf) {
          var trozo = recortar(buf, r.inicio_pieza, r.fin_pieza);
          if (!trozo) { fallos++; return; }
          var wav = exp.audioBufferAWav(trozo);
          n++;
          descargarBlob(new Blob([wav], { type: "audio/wav" }),
            "mapa_" + tipo + "_" + n + "_" + seguro(r.pieza) +
            "_" + txt(r.inicio_pieza).replace(":", "") + ".wav");
          hechos++;
        }).catch(function () { fallos++; });
      });
    });
    return cadena.then(function () {
      var msg = window.T("mapaEnergia.wavExportados", { n: hechos });
      if (fallos) {
        msg += " · " + window.T("mapaEnergia.wavSinAudio", { n: fallos });
      }
      if (sinAudio) {
        msg += " · " + window.T("mapaEnergia.wavSinPzas", { n: sinAudio });
      }
      decir(msg + ".");
      return hechos > 0;
    });
  }

  /* ------------------------------------------------------------------
   * Renderizado del mapa
   * ------------------------------------------------------------------ */
  function renderizar() {
    var svg = $("map-svg");
    var contenedor = $("map-main");
    if (!svg || !contenedor) return;
    if (!estado.filtrados.length) calcularOffsets();

    if (!estado.filtrados.length) {
      svg.style.width = "100%";
      svg.style.height = ALTO + "px";
      svg.style.minHeight = "0px";
      svg.textContent = "";
      var aviso = crear("text");
      aviso.setAttribute("x", "50");
      aviso.setAttribute("y", "140");
      aviso.setAttribute("fill", "var(--suave)");
      aviso.setAttribute("font-size", "14");
      aviso.textContent = window.T("mapaEnergia.noPieces");
      svg.appendChild(aviso);
      pintarLeyenda();
      return;
    }

    var pps = pxPorSeg();
    var anchoNecesario = MARGEN_IZQ + estado.duracionTotal * pps + MARGEN_DER;
    var anchoVisible = contenedor.clientWidth || 1200;
    var ancho = Math.max(anchoNecesario, anchoVisible);

    svg.style.width = ancho + "px";
    svg.style.height = ALTO + "px";
    svg.style.minHeight = "0px";
    svg.setAttribute("viewBox", "0 0 " + ancho + " " + ALTO);

    var fragments = [];

    /* ---- 1. Regla de tiempo (ticks adaptativos al zoom) ---- */
    var pasos = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
    var pasoMenor = pasos[pasos.length - 1];
    var pasoEtiqueta = pasos[pasos.length - 1];
    for (var i = 0; i < pasos.length; i++) {
      if (pasos[i] * pps >= 8) { pasoMenor = pasos[i]; break; }
    }
    for (var j = 0; j < pasos.length; j++) {
      if (pasos[j] * pps >= 250) { pasoEtiqueta = pasos[j]; break; }
    }

    var ruler = crear("g");
    ruler.setAttribute("class", "timeline-ruler-group");
    for (var t = 0; t <= estado.duracionTotal; t += pasoMenor) {
      var x = Math.round(segAPx(t)) + 0.5;
      var mayor = (Math.round(t) % pasoEtiqueta) === 0;
      var tick = crear("line");
      tick.setAttribute("x1", x); tick.setAttribute("x2", x);
      tick.setAttribute("y1", mayor ? 10 : 22);
      tick.setAttribute("y2", 30);
      tick.setAttribute("stroke", mayor ? "var(--acento)" : "var(--borde)");
      tick.setAttribute("stroke-width", mayor ? "2" : "1");
      ruler.appendChild(tick);
      if (mayor) {
        var lb = crear("text");
        lb.setAttribute("x", x); lb.setAttribute("y", 8);
        lb.setAttribute("text-anchor", "middle");
        lb.setAttribute("font-size", "10");
        lb.setAttribute("fill", "var(--suave)");
        lb.textContent = txt(t);
        ruler.appendChild(lb);
      }
    }
    fragments.push(ruler);

    /* ---- 2. Bandas de fondo por pieza (checkbox «Secciones») ---- */
    if (estado.verSecciones) {
      var bandas = crear("g");
      bandas.setAttribute("class", "secciones-group");
      estado.filtrados.forEach(function (d, idx) {
        var x0 = segAPx(d._off);
        var x1 = segAPx(d._off + (d.duracion || 0));
        var w = Math.max(2, x1 - x0);
        var rect = crear("rect");
        rect.setAttribute("x", x0);
        rect.setAttribute("y", 34);
        rect.setAttribute("width", w);
        rect.setAttribute("height", ALTO - 44);
        rect.setAttribute("fill", idx % 2 ? "var(--panel2)" : "var(--panel)");
        rect.setAttribute("opacity", "0.55");
        var tit = crear("title");
        tit.textContent = d.nombre + " · " + txt(d.duracion) + " · " +
          Math.round(d.energia_media * 100) + window.T("mapaEnergia.energiaLabel");
        rect.appendChild(tit);
        bandas.appendChild(rect);
        if (w > 30) {
          var borde = crear("line");
          borde.setAttribute("x1", x1); borde.setAttribute("x2", x1);
          borde.setAttribute("y1", 34); borde.setAttribute("y2", ALTO - 10);
          borde.setAttribute("stroke", "var(--borde)");
          borde.setAttribute("stroke-width", "1");
          bandas.appendChild(borde);
        }
      });
      fragments.push(bandas);
    }

    /* ---- 3. Fila de piezas (checkbox «Piezas») ---- */
    if (estado.verPiezas) {
      var piezas = crear("g");
      piezas.setAttribute("class", "piezas-group");
      estado.filtrados.forEach(function (d) {
        var x0 = segAPx(d._off);
        var w = Math.max(3, (d.duracion || 0) * pps);
        var rect = crear("rect");
        rect.setAttribute("class", "seccion-bar");
        rect.setAttribute("x", x0);
        rect.setAttribute("y", 42);
        rect.setAttribute("width", w);
        rect.setAttribute("height", 26);
        rect.setAttribute("fill", colorEnergia(d.energia_media));
        var tit = crear("title");
        tit.textContent = d.nombre + " · " +
          Math.round(d.energia_media * 100) + window.T("mapaEnergia.energiaLabel") +
          (d.bpm ? " · " + d.bpm + window.T("mapaEnergia.bpmLabel") : "") +
          (d.genero ? " · " + d.genero : "");
        rect.appendChild(tit);
        piezas.appendChild(rect);

        if (w > 40) {
          var lab = crear("text");
          lab.setAttribute("class", "seccion-label");
          lab.setAttribute("x", x0 + w / 2);
          lab.setAttribute("y", 55);
          var nombre = d.nombre || "";
          var maxCar = Math.floor(w / 6);
          lab.textContent = nombre.length > maxCar
            ? nombre.slice(0, Math.max(1, maxCar - 1)) + "…"
            : nombre;
          piezas.appendChild(lab);
        }
      });
      fragments.push(piezas);
    }

    /* ---- 4. Curva de energía escalonada por pieza (checkbox «Curva») ---- */
    if (estado.verEnergia) {
      var curvas = crear("g");
      curvas.setAttribute("class", "energia-group");
      var yBase = 180, altoE = 90;
      var yDe = function (e) {
        return yBase - Math.max(0, Math.min(1, num(e, 0.5))) * altoE;
      };

      estado.filtrados.forEach(function (d) {
        var segs = (d.estructura && d.estructura.length)
          ? d.estructura.slice()
          : [{ inicio: 0, energia_media: d.energia_media }];
        var dPath = "", dArea = "";
        segs.forEach(function (s, i) {
          var a = segAPx(d._off + num(s.inicio, 0));
          var b = (i + 1 < segs.length)
            ? segAPx(d._off + num(segs[i + 1].inicio, 0))
            : segAPx(d._off + (d.duracion || 0));
          var y = yDe(s.energia_media);
          if (i === 0) {
            dPath = "M" + a + " " + y;
            dArea = "M" + a + " " + yBase + " L" + a + " " + y;
          }
          dPath += " L" + b + " " + y;
          dArea += " L" + b + " " + y + " L" + b + " " + yBase;
        });
        if (segs.length) {
          var finX = segAPx(d._off + (d.duracion || 0));
          dArea += " L" + finX + " " + yBase + " Z";

          var area = crear("path");
          area.setAttribute("class", "energia-area");
          area.setAttribute("d", dArea);
          area.setAttribute("fill", colorEnergia(d.energia_media));
          area.setAttribute("opacity", "0.12");
          curvas.appendChild(area);

          var path = crear("path");
          path.setAttribute("class", "energia-path");
          path.setAttribute("d", dPath);
          curvas.appendChild(path);
        }
      });

      /* Escala 0–1 a la izquierda de la curva. */
      for (var k = 0; k <= 4; k++) {
        var v = crear("text");
        v.setAttribute("x", MARGEN_IZQ - 8);
        v.setAttribute("y", yBase - (altoE * k / 4) + 3);
        v.setAttribute("text-anchor", "end");
        v.setAttribute("font-size", "9");
        v.setAttribute("fill", "var(--suave)");
        v.textContent = (k / 4).toFixed(2);
        curvas.appendChild(v);
      }
      fragments.push(curvas);
    }

    /* ---- 5. Marcadores (checkbox «Marcadores») ---- */
    if (estado.verMarcadores) {
      var marcas = crear("g");
      marcas.setAttribute("class", "marcadores-group");
      var cuenta = 0;

      var pintar = function (d, t, tipo, razon) {
        if (cuenta >= MAX_MARCADORES) return;
        var x = Math.round(segAPx(d._off + t)) + 0.5;
        if (x < MARGEN_IZQ - 2) return;
        var mayor = (tipo === "pico" || tipo === "estructura" ||
                     tipo === "frase");
        /* Solo presentación: `tipo` es el identificador interno («pico»,
         * «energía»…) y las comparaciones siguen usando ese valor. Lo que
         * viene de los datos del análisis (tipos y razones de los puntos
         * de corte) se muestra tal cual: son datos guardados. */
        var tipoV = ({ "energía": window.T("mapaEnergia.tipoEnergia"),
                       pico: window.T("mapaEnergia.tipoPico") })[tipo] || tipo;
        var ln = crear("line");
        ln.setAttribute("class", "marcador" + (mayor ? " major" : ""));
        ln.setAttribute("x1", x); ln.setAttribute("x2", x);
        ln.setAttribute("y1", 196); ln.setAttribute("y2", 246);
        var tt = crear("title");
        tt.textContent = d.nombre + " · " + tipoV +
          (razon ? " · " + razon : "");
        ln.appendChild(tt);
        marcas.appendChild(ln);
        if (mayor) {
          var lb = crear("text");
          lb.setAttribute("class", "marcador-label");
          lb.setAttribute("x", x);
          lb.setAttribute("y", 192);
          lb.textContent = tipoV;
          marcas.appendChild(lb);
        }
        cuenta++;
      };

      estado.filtrados.forEach(function (d) {
        if (cuenta >= MAX_MARCADORES) return;
        (d.puntos_corte || []).forEach(function (pc) {
          pintar(d, num(pc.t, 0), pc.tipo || "corte", pc.razon || "");
        });
        (d.cambios || []).forEach(function (c) {
          var dir = c.dir === "sube"
            ? window.T("cortes.dir.sube", "sube")
            : window.T("cortes.dir.baja", "baja");
          pintar(d, num(c.t, 0), "energía", c.magnitud
            ? window.T("mapaEnergia.razonEnergiaD",
                       { dir: dir, d: c.magnitud })
            : window.T("mapaEnergia.razonEnergia", { dir: dir }));
        });
        /* Pico: la sección de mayor energía, si llega al umbral alto. */
        if (d.estructura && d.estructura.length) {
          var mejor = d.estructura[0];
          d.estructura.forEach(function (s) {
            if (num(s.energia_media, 0) > num(mejor.energia_media, 0)) {
              mejor = s;
            }
          });
          if (num(mejor.energia_media, 0) >= UMBRAL_ALTA) {
            pintar(d, num(mejor.inicio, 0), "pico",
                   window.T("mapaEnergia.razonPico", "climax"));
          }
        }
      });
      fragments.push(marcas);
    }

    /* ---- 6. Cursor ---- */
    var cur = crear("g");
    cur.setAttribute("class", "cursor-group");
    var xc = Math.round(segAPx(estado.cursorPos)) + 0.5;
    var cl = crear("line");
    cl.setAttribute("x1", xc); cl.setAttribute("x2", xc);
    cl.setAttribute("y1", 30); cl.setAttribute("y2", ALTO - 10);
    cl.setAttribute("stroke", "var(--acento)");
    cl.setAttribute("stroke-width", "1.5");
    cur.appendChild(cl);
    var tri = crear("path");
    tri.setAttribute("d", "M" + (xc - 6) + " 30 L" + (xc + 6) +
                    " 30 L" + xc + " 40 Z");
    tri.setAttribute("fill", "var(--acento)");
    cur.appendChild(tri);
    fragments.push(cur);

    /* ---- RENDER ---- */
    svg.textContent = "";
    fragments.forEach(function (f) { if (f) svg.appendChild(f); });

    pintarLeyenda();
    conectarInteracciones();
  }

  /* Leyenda bajo el mapa. */
  function pintarLeyenda() {
    var el = $("map-legend");
    if (!el) return;
    var n = estado.filtrados.length;
    var regsAlta = regiones("alta").length;
    var regsBaja = regiones("baja").length;
    el.innerHTML =
      '<div class="item"><span class="swatch seccion"></span> ' +
      window.T("mapaEnergia.leyPiezas",
               { n: n, d: txt(estado.duracionTotal) }) + "</div>" +
      '<div class="item"><span class="swatch energia"></span> ' +
      window.T("mapaEnergia.leyEnergia", {
        gradiente: '<span style="display:inline-block;width:90px;height:10px;' +
          "border-radius:4px;background:linear-gradient(to right, " +
          "hsl(220,70%,50%), hsl(45,85%,52%), hsl(0,70%,50%));\"></span>",
        alta: UMBRAL_ALTA, baja: UMBRAL_BAJA }) + "</div>" +
      '<div class="item"><span class="swatch marcador"></span> ' +
      window.T("mapaEnergia.leyRegiones",
               { a: regsAlta, b: regsBaja }) + "</div>";
  }

  /* ------------------------------------------------------------------
   * Interacciones
   *
   * Rueda con Ctrl/Cmd = zoom. Arrastrar (izquierda o central) = paneo.
   * Click sin arrastrar = mover el cursor. Los listeners de `window` se
   * registran una sola vez (navegar a la pestaña no los duplica) y no se
   * tocan los de `document.onmousemove` del timeline (J1), que siguen
   * mandando en SU svg.
   * ------------------------------------------------------------------ */
  function conectarDocumentos() {
    if (estado.conectado) return;
    estado.conectado = true;

    // Connect export buttons
    var btnAlta = $("btn-map-export-alta");
    var btnBaja = $("btn-map-export-baja");
    var btnJSON = $("btn-map-export-json");
    var btnExportar = $("btn-map-exportar");
    var btnActualizar = $("btn-map-actualizar");
    
    if (btnAlta) btnAlta.onclick = function () { exportarWAV("alta"); };
    if (btnBaja) btnBaja.onclick = function () { exportarWAV("baja"); };
    if (btnJSON) btnJSON.onclick = function () { exportarJSON(); };
    if (btnExportar) btnExportar.onclick = function () { 
        MDS.motores.mapaEnergia.exportarWAV("completa"); 
    };
    if (btnActualizar) btnActualizar.onclick = function () { 
        cargarDatos(); 
        renderizar(); 
    };

    window.addEventListener("mousemove", function (e) {
      ultimoRaton = { x: e.clientX, y: e.clientY };
      if (!pan) return;
      var dx = e.clientX - pan.x0;
      if (Math.abs(dx) > 4) pan.movido = true;
      if (!pan.movido) return;
      estado.panX = pan.pan0 + dx;
      if (estado.panX > 0) estado.panX = 0;
      var contenedor = $("map-main");
      var visible = (contenedor && contenedor.clientWidth) || 800;
      var min = MARGEN_IZQ + estado.duracionTotal * pxPorSeg() +
                MARGEN_DER - visible;
      if (min < 0) min = 0;
      if (-estado.panX > min) estado.panX = -min;
      renderizar();
    });

    window.addEventListener("mouseup", function (e) {
      if (!pan) return;
      var movido = pan.movido;
      pan = null;
      if (movido) {
        clicSuplicado = true;
        return;
      }
      /* Click sin arrastrar: el cursor salta a esa posición. */
      buscar(e.clientX, e.clientY);
    });
  }

  function buscar(clientX, clientY) {
    var svg = $("map-svg");
    if (!svg) return;
    var rect = svg.getBoundingClientRect();
    var t = pxASeg(clientX - rect.left);
    if (t < 0) t = 0;
    if (t > estado.duracionTotal) t = estado.duracionTotal;
    estado.cursorPos = t;
    renderizar();
  }

  function conectarInteracciones() {
    var svg = $("map-svg");
    var contenedor = $("map-main");
    if (!svg || !contenedor) return;

    /* Capas y slider de zoom: los controles estaban pintados pero NADA los
       leía. El estado arrancaba con las cuatro capas en true y el zoom solo
       cambiaba con ctrl+rueda, así que desmarcar «Curva energía» o mover el
       deslizador no producía ningún cambio: el mapa se quedaba como estaba
       sin que la persona supiera por qué. Se leen aquí y se repinta. */
    [["chk-map-secciones", "verSecciones"], ["chk-map-energia", "verEnergia"],
     ["chk-map-marcadores", "verMarcadores"], ["chk-map-piezas", "verPiezas"]].forEach(function (par) {
      var c = $(par[0]);
      if (!c || c.dataset.mapCapa === "1") return;
      c.dataset.mapCapa = "1";   // una sola vez, aunque se vuelva a conectar
      c.addEventListener("change", function () {
        estado[par[1]] = c.checked;
        renderizar();
      });
    });
    var zi = $("map-zoom");
    if (zi && zi.dataset.mapZoom !== "1") {
      zi.dataset.mapZoom = "1";
      zi.addEventListener("input", function () {
        var z = parseFloat(zi.value);
        if (isNaN(z) || z <= 0) return;
        estado.zoom = Math.max(0.5, Math.min(5, z));
        var zv = $("map-zoom-val");
        if (zv) zv.textContent = Math.round(estado.zoom * 100) + "%";
        renderizar();
      });
    }

    /* Filtros: los seis campos estaban pintados pero NADIE los leía. El
       estado arrancaba con sus valores por defecto y no se actualizaba desde
       los controles, así que el mapa enseñaba siempre todas las piezas
       pasara lo que pasara en los filtros. Aquí se trasladan al estado y se
       vuelve a filtrar. Un campo vacío vuelve al valor por defecto (quitar el
       filtro funciona), y un mínimo mayor que el máximo deja el mapa vacío,
       que es la respuesta honesta. */
    [["mapa-fuente", "fuente"], ["mapa-genero", "generos"],
     ["mapa-tempo-min", "tempoMin"], ["mapa-tempo-max", "tempoMax"],
     ["mapa-energia-min", "energiaMin"], ["mapa-energia-max", "energiaMax"]].forEach(function (par) {
      var c = $(par[0]);
      if (!c || c.dataset.mapFiltro === "1") return;
      c.dataset.mapFiltro = "1";
      var leer = function () {
        var f = estado.filtros;
        if (par[1] === "fuente") {
          f.fuente = c.value || "todas";
        } else if (par[1] === "generos") {
          var sel = [];
          for (var i = 0; i < c.options.length; i++) {
            if (c.options[i].selected && c.options[i].value) sel.push(c.options[i].value);
          }
          f.generos = sel;
        } else if (c.value === "" || c.value === null) {
          delete f[par[1]];
        } else {
          var v = parseFloat(c.value);
          if (!isNaN(v)) f[par[1]] = v;
        }
        aplicarFiltros();
        renderizar();
      };
      c.addEventListener("change", leer);
      if (par[1] !== "fuente" && par[1] !== "generos") c.addEventListener("input", leer);
    });

    contenedor.onwheel = function (e) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        var z = estado.zoom * (e.deltaY > 0 ? 0.9 : 1.1);
        estado.zoom = Math.max(0.5, Math.min(5, z));
        var zi = $("map-zoom");
        if (zi) zi.value = estado.zoom;
        var zv = $("map-zoom-val");
        if (zv) zv.textContent = Math.round(estado.zoom * 100) + "%";
        renderizar();
      }
    };

    svg.onmousedown = function (e) {
      if (e.button !== 0 && e.button !== 1) return;
      pan = { x0: e.clientX, pan0: estado.panX, movido: false };
      clicSuplicado = false;
      if (e.button === 1) e.preventDefault();
    };

    svg.onclick = function () {
      if (clicSuplicado) { clicSuplicado = false; return; }
      /* El click «limpio» ya lo resolvió el mouseup del documento. */
    };
  }

  /* ------------------------------------------------------------------
   * Arranque (al entrar en la pestaña; idempotente)
   * ------------------------------------------------------------------ */
  function iniciar() {
    window._estadoMapaEnergia = estado;
    conectarDocumentos();
    cargarDatos();
    renderizar();
  }

  MDS.motores.mapaEnergia = {
    iniciar: iniciar,
    renderizar: renderizar,
    cargarDatos: cargarDatos,
    aplicarFiltros: aplicarFiltros,
    poblarFiltros: poblarFiltros,
    regiones: regiones,
    exportarJSON: exportarJSON,
    exportarWAV: exportarWAV,
    estado: estado
  };

})(typeof window !== "undefined" ? window : this);
