/* MusicDetectStudio — Piano roll de MIDI (canvas).
 *
 * Un componente, dos modos:
 *   · NAVEGACIÓN (Música y Multipista): dibuja las notas, las líneas de
 *     compás (según el mapa de tempos real), el teclado a la izquierda y un
 *     cabezal que sigue la reproducción; un clic lleva la reproducción ahí.
 *   · EDICIÓN (Editor musical): además, mover notas arrastrando, estirar su
 *     duración por el borde derecho, crear con doble clic en el vacío y
 *     borrar con doble clic sobre la nota. Las notas editadas son LAS MISMAS
 *     del transporte: lo que mueves suena diferente al instante.
 *
 * Lo que NO es: un secuenciador completo. Sin loop, sin CC, sin pistas
 * nuevas — eso queda para fases posteriores. Honestidad del alcance.
 *
 * Las funciones puras (líneas de compás, hit-testing, layout) están separadas
 * en `MDS.midiRoll.util` para poder probarlas en Node sin canvas.
 */

(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};

  var PALETA = ["#7c5cff", "#21a68c", "#e08a3c", "#c94f7c",
                "#3c8ce0", "#8aa13c", "#9b5ce0", "#3cb0c9"];

  /* ----------------------------------------------------- utilidades puras */

  var util = {

    /* Dónde cae cada línea de compás, en segundos, recorriendo el mapa de
       tempos y los cambios de compás. Devuelve [t0, t1, t2, …] hasta `hasta`. */
    lineasDeCompas: function (secuencia, hasta) {
      var tempos = (secuencia && secuencia.tempos && secuencia.tempos.length)
        ? secuencia.tempos : [{ t: 0, bpm: (secuencia && secuencia.tempo) || 120 }];
      var compases = (secuencia && secuencia.compases && secuencia.compases.length)
        ? secuencia.compases : [{ t: 0, numerador: 4, denominador: 4 }];
      var negrasPorCompas = compases[0].numerador * (4 / compases[0].denominador);

      /* convierte un BPM a segundos por negra */
      function segPorNegra(bpm) { return bpm > 0 ? 60 / bpm : 0.5; }

      var lineas = [];
      var iTempo = 0, iCompas = 0;
      var t = 0;                       /* instante del próximo compás */
      var dur = segPorNegra(tempos[0].bpm) * negrasPorCompas;
      var guardia = 0;
      while (t <= hasta && guardia < 10000) {
        guardia++;
        lineas.push(t);
        /* avanza un compás, respetando cualquier cambio DENTRO del tramo */
        var fin = t + dur;
        t = fin;
        /* si un cambio de tempo/compás cae dentro del tramo que venimos de
           recorrer, el PRÓXIMO compás se calcula con lo vigente ahora */
        while (iTempo + 1 < tempos.length && tempos[iTempo + 1].t <= t) { iTempo++; }
        while (iCompas + 1 < compases.length && compases[iCompas + 1].t <= t) {
          iCompas++;
          negrasPorCompas = compases[iCompas].numerador * (4 / compases[iCompas].denominador);
        }
        dur = segPorNegra(tempos[iTempo].bpm) * negrasPorCompas;
      }
      return lineas;
    },

    /* Layout vertical: rango de notas usadas (con margen) y altura de fila. */
    rangoNotas: function (pistas) {
      var min = 127, max = 0, hay = false;
      (pistas || []).forEach(function (p) {
        (p.notas || []).forEach(function (n) {
          if (n.nota < min) min = n.nota;
          if (n.nota > max) max = n.nota;
          hay = true;
        });
      });
      if (!hay) { min = 60; max = 72; }
      min = Math.max(21, min - 2);
      max = Math.min(108, max + 2);
      return { min: min, max: max, filas: max - min + 1 };
    },

    /* Historial de deshacer/rehacer: dos pilas de ESTADOS serializados.
       Puro y sin DOM, para probarlo en Node. El panel guarda snapshots del
       modelo ANTES de cada mutación y los restaura en las mismas arrays
       (así las referencias del transporte siguen vivas). */
    crearHistorial: function (limite) {
      var max = limite || 50;
      var pasado = [], futuro = [];
      function meter(pila, estado) {
        pila.push(String(estado));
        if (pila.length > max) pila.shift();
      }
      return {
        /* guardar = el usuario acaba de HACER un cambio: el estado actual
           pasa al pasado y el futuro se invalida */
        guardar: function (estadoActual) {
          meter(pasado, estadoActual);
          futuro.length = 0;
        },
        deshacer: function (estadoActual) {
          if (!pasado.length) return null;
          meter(futuro, estadoActual);
          return JSON.parse(pasado.pop());
        },
        rehacer: function (estadoActual) {
          if (!futuro.length) return null;
          meter(pasado, estadoActual);
          return JSON.parse(futuro.pop());
        },
        hayPasado: function () { return pasado.length > 0; },
        hayFuturo: function () { return futuro.length > 0; },
        tamanos: function () { return { pasado: pasado.length, futuro: futuro.length }; }
      };
    },

    /* ¿Hay nota bajo este punto (px del área de notas)? Devuelve {pista, indice, borde}
       donde borde = "derecha" si el punto cae en la zona de estirar. */
    notaEnPunto: function (x, y, pistas, lo) {
      /* lo: {pxPorSeg, scrollX, yDeNota(nota), altoFila}.
         La `y` viene RELATIVA al área de notas (sin yMin) y el dibujo pone
         las notas agudas ARRIBA: fila = max − floor(y / altoFila). */
      var fila = lo.max - Math.floor(y / lo.altoFila);
      for (var i = pistas.length - 1; i >= 0; i--) {
        var notas = (pistas[i] && pistas[i].notas) || [];
        for (var j = notas.length - 1; j >= 0; j--) {
          var n = notas[j];
          if (n.nota !== fila) continue;
          var x0 = n.t * lo.pxPorSeg - lo.scrollX;
          var x1 = x0 + Math.max(3, n.dur * lo.pxPorSeg);
          if (x >= x0 - 2 && x <= x1 + 4) {
            return { pista: i, indice: j, borde: (x > x1 - 5) ? "derecha" : "cuerpo" };
          }
        }
      }
      return null;
    }
  };

  /* ---------------------------------------------------------- componente */

  function crear(canvas, opciones) {
    var op = opciones || {};
    var ctx2d = canvas.getContext("2d");
    var ALTO_TECLADO = op.altoTeclado || 46;
    var editable = !!op.editable;

    var S = {
      secuencia: null,
      pistas: [],
      pxPorSeg: op.pxPorSeg || 34,
      scrollX: 0,
      posicion: 0,
      duracion: 0,
      pistaActiva: 0,
      colores: [],
      arrastre: null,          /* {pista, indice, modo:"mover"|"estirar", x0, t0, nota0} */
      seleccion: [],           /* objetos NOTA (no índices): sobreviven a reordenar */
      _laid: null
    };

    /* --- operaciones de edición internas (compartidas por el doble clic,
           la API pública y las pruebas) --- */
    function crearNotaInterna(i, t, nota, dur) {
      var p = S.pistas[i];
      if (!p) return null;
      var lo = S._laid || layout();
      var n = {
        nota: Math.max(lo.min, Math.min(lo.max, Math.round(nota))),
        vel: 90,
        t: Math.max(0, t),
        dur: Math.max(0.05, dur || 0.3)
      };
      p.notas.push(n);
      p.notas.sort(function (a, b) { return a.t - b.t; });
      pintar();
      if (op.alCambiar) op.alCambiar();
      return n;
    }
    function borrarNotaInterna(i, notaObj) {
      var p = S.pistas[i];
      if (!p) return false;
      var j = p.notas.indexOf(notaObj);
      if (j < 0) return false;
      p.notas.splice(j, 1);
      var pos = S.seleccion.indexOf(notaObj);
      if (pos >= 0) S.seleccion.splice(pos, 1);
      pintar();
      if (op.alCambiar) op.alCambiar();
      return true;
    }

    function ancho() { return canvas.clientWidth || canvas.width; }
    function alto() { return canvas.clientHeight || canvas.height; }

    function recolocar() {
      var dpr = raiz.devicePixelRatio || 1;
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function layout() {
      var rango = util.rangoNotas(S.pistas);
      var h = alto();
      var altoFila = Math.max(3, Math.min(12, Math.floor((h - 8) / rango.filas)));
      var yMin = (h - altoFila * rango.filas) / 2;   /* centrado vertical */
      var lo = {
        min: rango.min, max: rango.max, altoFila: altoFila, yMin: yMin,
        pxPorSeg: S.pxPorSeg, scrollX: S.scrollX
      };
      lo.yDeNota = function (nota) {
        return yMin + (lo.max - nota) * altoFila;    /* grave abajo, agudo arriba */
      };
      S._laid = lo;
      return lo;
    }

    function colorDePista(i) {
      return S.colores[i % PALETA.length] || PALETA[i % PALETA.length];
    }

    function pistaVisible(i) {
      var p = S.pistas[i];
      if (!p) return false;
      var haySolo = S.pistas.some(function (q) { return q.solo; });
      if (p.silencio) return false;
      if (haySolo && !p.solo) return false;
      return true;
    }

    /* ------------------------------------------------------------ pintar */

    function pintar(posicion) {
      if (typeof posicion === "number") S.posicion = posicion;
      recolocar();
      var lo = layout();
      var w = ancho(), h = alto();
      ctx2d.clearRect(0, 0, w, h);
      ctx2d.fillStyle = "#fbfaff";
      ctx2d.fillRect(0, 0, w, h);

      if (!S.secuencia) {
        ctx2d.fillStyle = "#9a94ad";
        ctx2d.font = "12px sans-serif";
        ctx2d.fillText(op.textoVacio || "", ALTO_TECLADO + 8, h / 2);
        return;
      }

      /* líneas de compás */
      var lineas = util.lineasDeCompas(S.secuencia, (S.scrollX + w) / S.pxPorSeg + 1);
      ctx2d.strokeStyle = "#e4e0ee";
      ctx2d.beginPath();
      lineas.forEach(function (t) {
        var x = Math.round(t * S.pxPorSeg - S.scrollX) + ALTO_TECLADO + 0.5;
        if (x < ALTO_TECLADO) return;
        ctx2d.moveTo(x, 0); ctx2d.lineTo(x, h);
      });
      ctx2d.stroke();

      /* teclado */
      ctx2d.fillStyle = "#f1eef8";
      ctx2d.fillRect(0, 0, ALTO_TECLADO, h);
      ctx2d.strokeStyle = "#e4e0ee";
      ctx2d.beginPath(); ctx2d.moveTo(ALTO_TECLADO + 0.5, 0); ctx2d.lineTo(ALTO_TECLADO + 0.5, h); ctx2d.stroke();
      var negras = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
      for (var nota = lo.min; nota <= lo.max; nota++) {
        var y = lo.yDeNota(nota);
        if (y < -lo.altoFila || y > h) continue;
        var dentro = (nota % 12);
        ctx2d.fillStyle = negras[dentro] ? "#3a3550" : "#ffffff";
        ctx2d.fillRect(0, y, ALTO_TECLADO - 6, lo.altoFila);
        if (lo.altoFila >= 6 && dentro === 0) {
          ctx2d.fillStyle = "#9a94ad";
          ctx2d.font = "8px sans-serif";
          ctx2d.fillText("C" + (Math.floor(nota / 12) - 1), ALTO_TECLADO - 20, y + lo.altoFila - 1);
        }
      }

      /* notas */
      S.pistas.forEach(function (p, i) {
        var visible = pistaVisible(i);
        var color = colorDePista(i);
        (p.notas || []).forEach(function (n) {
          var x0 = n.t * S.pxPorSeg - S.scrollX + ALTO_TECLADO;
          var anchura = Math.max(3, n.dur * S.pxPorSeg - 1);
          if (x0 + anchura < ALTO_TECLADO || x0 > w) return;
          var y = lo.yDeNota(n.nota);
          if (y < -lo.altoFila || y > h) return;
          ctx2d.fillStyle = visible ? color : "#d5d1e0";
          ctx2d.globalAlpha = visible ? 0.35 + 0.65 * Math.min(1, (n.vel || 64) / 127) : 0.5;
          var radio = Math.min(3, lo.altoFila / 2);
          if (typeof ctx2d.roundRect === "function") {
            ctx2d.beginPath();
            ctx2d.roundRect(x0, y + 1, anchura, lo.altoFila - 2, radio);
            ctx2d.fill();
          } else {
            ctx2d.fillRect(x0, y + 1, anchura, lo.altoFila - 2);
          }
          ctx2d.globalAlpha = 1;
          if (editable && S.seleccion.indexOf(n) >= 0) {
            ctx2d.strokeStyle = "#ffffff";
            ctx2d.lineWidth = 1.5;
            ctx2d.strokeRect(x0 - 1, y, anchura + 2, lo.altoFila);
            ctx2d.lineWidth = 1;
          }
        });
      });

      /* cabezal */
      var xPlay = S.posicion * S.pxPorSeg - S.scrollX + ALTO_TECLADO;
      if (xPlay >= ALTO_TECLADO && xPlay <= w) {
        ctx2d.strokeStyle = "#c94f7c";
        ctx2d.lineWidth = 1.5;
        ctx2d.beginPath();
        ctx2d.moveTo(xPlay, 0); ctx2d.lineTo(xPlay, h);
        ctx2d.stroke();
        ctx2d.lineWidth = 1;
      }

      /* marcar la pista activa en edición */
      if (editable) {
        ctx2d.fillStyle = colorDePista(S.pistaActiva);
        ctx2d.fillRect(0, 0, 3, h);
      }
    }

    /* ------------------------------------------------------------ vista */

    function seguirCabezal() {
      var x = S.posicion * S.pxPorSeg;
      var visibleDesde = S.scrollX;
      var visibleHasta = S.scrollX + (ancho() - ALTO_TECLADO);
      if (x > visibleHasta - 40) S.scrollX = x - (ancho() - ALTO_TECLADO) * 0.7;
      if (x < visibleDesde) S.scrollX = Math.max(0, x - 40);
    }

    function aSegundos(clientX) {
      var rect = canvas.getBoundingClientRect();
      return Math.max(0, (clientX - rect.left - ALTO_TECLADO + S.scrollX) / S.pxPorSeg);
    }

    function aNota(clientY) {
      var rect = canvas.getBoundingClientRect();
      var lo = S._laid || layout();
      var fila = lo.max - Math.floor((clientY - rect.top - lo.yMin) / lo.altoFila);
      /* limitar al RANGO VISIBLE: una nota creada o movida fuera del rango
         sería invisible e intocable (lo descubrió la prueba de navegador) */
      return Math.max(lo.min, Math.min(lo.max, fila));
    }

    /* ------------------------------------------------------- interacción */

    canvas.addEventListener("mousedown", function (e) {
      var rect = canvas.getBoundingClientRect();
      var x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (!S.secuencia) return;
      if (x <= ALTO_TECLADO) return;
      var lo = S._laid || layout();

      if (!editable) {
        if (op.alNavegar) op.alNavegar(aSegundos(e.clientX));
        return;
      }

      var golpe = util.notaEnPunto(x - ALTO_TECLADO, y - lo.yMin, S.pistas, lo);
      if (golpe) {
        S.pistaActiva = golpe.pista;
        var notaGolpeada = S.pistas[golpe.pista].notas[golpe.indice];
        /* la edición va a tocar el modelo: aviso ANTES de mutar, para que
           el panel guarde su snapshot de deshacer */
        if (op.alAntesDeEditar) op.alAntesDeEditar();
        if (e.shiftKey) {
          var pos = S.seleccion.indexOf(notaGolpeada);
          if (pos >= 0) S.seleccion.splice(pos, 1);
          else S.seleccion.push(notaGolpeada);
        } else if (S.seleccion.indexOf(notaGolpeada) < 0) {
          S.seleccion = [notaGolpeada];
        }
        var seleccionadas = (S.seleccion.indexOf(notaGolpeada) >= 0) ? S.seleccion : [notaGolpeada];
        S.arrastre = {
          pista: golpe.pista, indice: golpe.indice,
          modo: golpe.borde === "derecha" ? "estirar" : "mover",
          x0: e.clientX, t0: notaGolpeada.t,
          nota0: notaGolpeada.nota,
          dur0: notaGolpeada.dur,
          seleccion: seleccionadas,
          /* anclas: el delta se aplica sobre ESTOS valores, no sobre los
             ya movidos por el latido anterior */
          originales: seleccionadas.map(function (n) { return { n: n, t: n.t, nota: n.nota, dur: n.dur }; })
        };
        if (op.alSeleccion) op.alSeleccion(S.seleccion.slice(), golpe.pista);
        pintar();
      } else if (op.alNavegar) {
        if (op.alAntesDeEditar) op.alAntesDeEditar();  /* navegar no edita: no hay snapshot */
        op.alNavegar(aSegundos(e.clientX));
      }
    });

    canvas.addEventListener("mousemove", function (e) {
      if (!S.arrastre || !S.secuencia) return;
      var a = S.arrastre;
      var nota = S.pistas[a.pista].notas[a.indice];
      if (!nota) return;
      if (a.modo === "mover") {
        var dt = (e.clientX - a.x0) / S.pxPorSeg;
        var dAltura = aNota(e.clientY) - a.nota0;
        /* mueve TODAS las seleccionadas partiendo de sus ANCLAS capturadas
           en el mousedown: los deltas nunca se acumulan entre latidos */
        (a.originales || []).forEach(function (o) {
          o.n.t = Math.max(0, o.t + dt);
          o.n.nota = Math.max(21, Math.min(108, o.nota + dAltura));
        });
      } else if (a.modo === "estirar") {
        var dt2 = (e.clientX - a.x0) / S.pxPorSeg;
        nota.dur = Math.max(0.05, a.originales ? a.originales[0].dur + dt2 : a.dur0 + dt2);
      }
      pintar();
      if (op.alCambiar) op.alCambiar();
    });

    canvas.addEventListener("mouseup", function () {
      if (S.arrastre && op.alCambiar) op.alCambiar();
      S.arrastre = null;
    });

    canvas.addEventListener("dblclick", function (e) {
      if (!editable || !S.secuencia) return;
      var rect = canvas.getBoundingClientRect();
      var x = e.clientX - rect.left - ALTO_TECLADO, y = e.clientY - rect.top;
      var lo = S._laid || layout();
      var golpe = util.notaEnPunto(x, y, S.pistas, lo);
      if (golpe) {
        borrarNotaInterna(golpe.pista, S.pistas[golpe.pista].notas[golpe.indice]);
      } else if (x > 0) {
        crearNotaInterna(S.pistaActiva, aSegundos(e.clientX), aNota(e.clientY), 0.3);
      }
      pintar();
      if (op.alCambiar) op.alCambiar();
    });

    canvas.addEventListener("wheel", function (e) {
      if (!S.secuencia) return;
      S.scrollX = Math.max(0, S.scrollX + (e.deltaY || e.deltaX) * 0.6);
      pintar();
      e.preventDefault();
    }, { passive: false });

    /* -------------------------------------------------------------- API */

    return {
      fijar: function (secuencia, pistas) {
        S.secuencia = secuencia;
        S.pistas = pistas || [];
        S.seleccion = [];
        S.scrollX = 0;
        S.posicion = 0;
        S.colores = S.pistas.map(function (p, i) { return PALETA[i % PALETA.length]; });
        pintar(0);
        return this;
      },
      pintar: pintar,
      seguir: function (posicion) {
        S.posicion = typeof posicion === "number" ? posicion : S.posicion;
        seguirCabezal();
        pintar();
        return this;
      },
      pistaActiva: function (i) { S.pistaActiva = i; pintar(); return this; },
      /* Crear una nota en la pista i (con límites del rango visible).
         Devuelve la nota creada. La usa el doble clic y las pruebas. */
      crearNota: function (i, t, nota, dur) { return crearNotaInterna(i, t, nota, dur); },
      borrarNota: function (i, notaObj) { return borrarNotaInterna(i, notaObj); },
      /* Coordenadas REALES de una nota según el layout vigente (la verdad
         del componente): las verificaciones de navegador y los tooltips
         deben clicar donde el roll dibuja, no donde otro layout supondría. */
      coordenadasDe: function (i, j) {
        var p = S.pistas[i];
        if (!p || !p.notas || !p.notas[j]) return null;
        var lo = S._laid || layout();
        var n = p.notas[j];
        return {
          x: ALTO_TECLADO + n.t * S.pxPorSeg - S.scrollX,
          y: lo.yDeNota(n.nota),
          w: Math.max(3, n.dur * S.pxPorSeg - 1),
          h: lo.altoFila,
          scrollX: S.scrollX
        };
      },
      seleccionadas: function () { return S.seleccion.slice(); },
      limpiarSeleccion: function () { S.seleccion = []; pintar(); return this; },
      seleccionarTodas: function (i) {
        /* selección de TODA la pista i (o de todas si i es undefined) */
        S.seleccion = [];
        S.pistas.forEach(function (p, j) {
          if (i === undefined || j === i) (p.notas || []).forEach(function (n) { S.seleccion.push(n); });
        });
        pintar();
        if (op.alSeleccion) op.alSeleccion(S.seleccion.slice(), S.pistaActiva);
        return this;
      },
      zoom: function (factor) {
        S.pxPorSeg = Math.max(6, Math.min(300, S.pxPorSeg * factor));
        pintar();
        return this;
      },
      colorDePista: colorDePista,
      destruir: function () {
        /* los listeners mueren con el canvas; no hay temporizadores aquí */
        S.secuencia = null; S.pistas = [];
      }
    };
  }

  MDS.midiRoll = { crear: crear, util: util, PALETA: PALETA };
})(typeof window !== "undefined" ? window : globalThis);
