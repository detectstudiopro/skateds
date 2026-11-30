/* MusicDetectStudio — Interfaz visual de los paneles MIDI.
 *
 * Un solo constructor, tres usos:
 *   · Música:      roll de LECTURA + escucha + exportaciones.
 *   · Multipista:  igual (para montar el MIDI junto a los audios).
 *   · Editor musical ({editable:true}): además, EDICIÓN de notas —
 *     selección (clic, Mayús-clic, seleccionar todo), inspector de
 *     tono/inicio/duración/velocidad, crear con doble clic, borrar,
 *     mover/estirar arrastrando, y DESHACER/REHACER con historial.
 *
 * Reglas de honestidad que sostiene esta interfaz:
 *   · las ediciones tocan el MODELO (las notas del transporte), no solo el
 *     dibujo: lo editado suena distinto al instante y sale en las
 *     exportaciones;
 *   · las exportaciones .mid originales son los bytes importados, intactos;
 *   · si un instrumento no carga o una nota no tiene muestra, se dice en
 *     pantalla; no se simula que suena.
 */

(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};

  function txt(clave, reserva) {
    if (typeof T === "function") return T(clave, reserva);
    if (typeof window !== "undefined" && typeof window.T === "function") return window.T(clave, reserva);
    return reserva;
  }

  function el(tag, atributos, contenido) {
    var e = document.createElement(tag);
    if (atributos) Object.keys(atributos).forEach(function (k) {
      if (k === "clase") e.className = atributos[k];
      else if (k === "estilo") e.setAttribute("style", atributos[k]);
      else if (k === "texto") e.textContent = atributos[k];
      else if (k.slice(0, 5) === "data-") e.setAttribute(k, atributos[k]);
      else e[k] = atributos[k];
    });
    if (contenido !== undefined && contenido !== null) e.textContent = contenido;
    return e;
  }

  function fmt(seg) {
    if (!isFinite(seg) || seg < 0) seg = 0;
    var m = Math.floor(seg / 60);
    var s = seg - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
  }

  function nombreTono(n) {
    var LETRAS = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
    return LETRAS[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  }

  /* ------------------------------------------------------------ panel */

  function montar(contenedor, opciones) {
    if (!contenedor || contenedor.getAttribute("data-midi-montado")) return null;
    contenedor.setAttribute("data-midi-montado", "1");

    var op = opciones || {};
    var editable = !!op.editable;

    var panel = {
      transporte: null,
      roll: null,
      bytesOriginal: null,
      nombreArchivo: "",
      preparando: false,
      historial: MDS.midiRoll.util.crearHistorial(50)
    };

    /* ---------- DOM ---------- */
    var filaImport = el("div", { estilo: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;" });
    var btnImportar = el("button", { clase: "mini primario", texto: txt("midi.importar", "\uff0b Importar MIDI\u2026") });
    /* «♪ Pistas»: muestra/oculta la lista de pistas del MIDI cargado.
     * Deshabilitado hasta que haya un MIDI cargado. */
    var btnPistas = el("button", { clase: "mini", texto: txt("midi.pistasBtn", "\u266a Pistas") });
    btnPistas.disabled = true;
    btnPistas.title = txt("midi.pistasBtnTitle", "Muestra las pistas del MIDI cargado");
    btnPistas.addEventListener("click", function () {
      listaPistas.style.display = (listaPistas.style.display === "none") ? "flex" : "none";
    });
    var inpArchivo = el("input", { type: "file", accept: ".mid,.midi,audio/midi,audio/x-midi" });
    inpArchivo.style.display = "none";
    var spanInfo = el("span", { clase: "ayuda", estilo: "flex:1;min-width:200px;" });

    /* barra de preparación de sonidos */
    var filaCarga = el("div", { estilo: "margin:6px 0 2px 0;" });
    var textoCarga = el("span", { clase: "ayuda", texto: txt("midi.sonidosEnEspera", "Sonidos sin preparar") });
    var barraCargaFondo = el("div", { estilo: "height:10px;background:#e8e4f2;border-radius:5px;overflow:hidden;margin-top:3px;" });
    var barraCargaLlena = el("div", { estilo: "height:100%;width:0%;background:#7c5cff;border-radius:5px;transition:width .15s;" });
    barraCargaFondo.appendChild(barraCargaLlena);
    filaCarga.appendChild(textoCarga);
    filaCarga.appendChild(barraCargaFondo);

    /* piano roll */
    var lienzo = el("canvas", { estilo: "width:100%;height:150px;display:block;border:1px solid #e4e0ee;border-radius:6px;background:#fbfaff;margin-top:8px;", title: txt("midi.rollAyuda", editable ? "piano roll editable: clic para seleccionar, arrastrar para mover, doble clic para crear o borrar" : "piano roll: clic para navegar") });

    /* transporte */
    var filaTransporte = el("div", { estilo: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;" });
    var btnPlay = el("button", { clase: "mini primario", texto: "\u25b6 " + txt("midi.reproducir", "Reproducir") });
    var btnPausa = el("button", { clase: "mini", texto: "\u2759\u2759 " + txt("midi.pausar", "Pausa") });
    var btnStop = el("button", { clase: "mini", texto: "\u25a0 " + txt("midi.detener", "Detener") });
    var spanTiempo = el("span", { estilo: "font-variant-numeric:tabular-nums;margin-left:4px;" });
    var selVelocidad = el("select", { estilo: "margin-left:auto;", title: txt("midi.velocidad", "Velocidad") });
    [50, 75, 100, 125, 150].forEach(function (pct) {
      var op2 = el("option", { value: String(pct / 100) });
      op2.textContent = pct + "%";
      if (pct === 100) op2.selected = true;
      selVelocidad.appendChild(op2);
    });
    filaTransporte.appendChild(btnPlay);
    filaTransporte.appendChild(btnPausa);
    filaTransporte.appendChild(btnStop);
    filaTransporte.appendChild(spanTiempo);
    filaTransporte.appendChild(el("span", { clase: "ayuda", texto: txt("midi.velocidad", "Velocidad") }));
    filaTransporte.appendChild(selVelocidad);

    /* barra de reproducción */
    var barraPosFondo = el("div", { estilo: "height:12px;background:#e8e4f2;border-radius:6px;overflow:hidden;margin-top:8px;cursor:pointer;", title: txt("midi.barraAyuda", "clic para ir a ese punto") });
    var barraPosLlena = el("div", { estilo: "height:100%;width:0%;background:#21a68c;border-radius:6px;" });
    barraPosFondo.appendChild(barraPosLlena);

    /* pistas */
    var listaPistas = el("div", { estilo: "margin-top:10px;display:none;flex-direction:column;gap:6px;" });

    /* exportaciones */
    var filaExport = el("div", { estilo: "display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:10px;" });
    filaExport.appendChild(el("span", { clase: "ayuda", texto: txt("midi.exportar", "Exportar:") }));
    var botonesExport = {};
    [["mid", txt("midi.exportarMid", ".mid (editado)")],
     ["midOriginal", txt("midi.exportarMidOriginal", ".mid (original)")],
     ["wav", "WAV"], ["mp3", "MP3"], ["musicxml", "MusicXML"]].forEach(function (par) {
      var b = el("button", { clase: "mini", texto: "\u2b07 " + par[1] });
      b.addEventListener("click", function () { exportar(par[0]); });
      botonesExport[par[0]] = b;
      filaExport.appendChild(b);
    });

    /* inspector de edición (solo panel editable) */
    var filaInspector = null;
    var inspector = null;
    if (editable) {
      filaInspector = el("div", { estilo: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;" });
      filaInspector.appendChild(el("span", { clase: "ayuda", texto: txt("midi.inspector", "Nota seleccionada:") }));
      var selTono = el("select", { title: txt("midi.tono", "Tono") });
      for (var nn = 21; nn <= 108; nn++) {
        var opT = el("option", { value: String(nn) });
        opT.textContent = nombreTono(nn) + " (" + nn + ")";
        selTono.appendChild(opT);
      }
      var inpInicio = el("input", { type: "number", step: "0.01", min: "0", style_width: 0 });
      inpInicio.style.width = "80px";
      inpInicio.title = txt("midi.inicio", "Inicio (s)");
      var inpDur = el("input", { type: "number", step: "0.01", min: "0.05", style_width: 0 });
      inpDur.style.width = "80px";
      inpDur.title = txt("midi.duracion", "Duración (s)");
      var inpVel = el("input", { type: "number", step: "1", min: "1", max: "127", style_width: 0 });
      inpVel.style.width = "60px";
      inpVel.title = txt("midi.velocidadNota", "Velocidad (1-127)");
      var btnBorrar = el("button", { clase: "mini", texto: txt("midi.borrarSeleccion", "Borrar selección") });
      var btnSelTodo = el("button", { clase: "mini", texto: txt("midi.seleccionarTodo", "Seleccionar toda la pista") });
      var btnDeshacer = el("button", { clase: "mini", texto: "\u21b6 " + txt("midi.deshacer", "Deshacer") });
      var btnRehacer = el("button", { clase: "mini", texto: "\u21b7 " + txt("midi.rehacer", "Rehacer") });
      filaInspector.appendChild(selTono);
      filaInspector.appendChild(inpInicio);
      filaInspector.appendChild(inpDur);
      filaInspector.appendChild(inpVel);
      filaInspector.appendChild(btnBorrar);
      filaInspector.appendChild(btnSelTodo);
      filaInspector.appendChild(btnDeshacer);
      filaInspector.appendChild(btnRehacer);
      inspector = { selTono: selTono, inpInicio: inpInicio, inpDur: inpDur, inpVel: inpVel };
    }

    /* avisos y pie */
    var spanAviso = el("div", { clase: "ayuda", estilo: "margin-top:8px;color:#8a6d1a;min-height:1em;" });
    var pie = el("div", { clase: "ayuda", estilo: "margin-top:6px;font-size:.85em;" });
    pie.textContent = (MDS.midiSonido ? txt("midi.creditoSonidos", MDS.midiSonido.LICENCIA) : "") + " \u00b7 " + txt("midi.originalIntacto", "el archivo MIDI original no se modifica ni se analiza como audio");

    filaImport.appendChild(btnImportar);
    filaImport.appendChild(btnPistas);
    filaImport.appendChild(inpArchivo);
    filaImport.appendChild(spanInfo);
    contenedor.appendChild(filaImport);
    contenedor.appendChild(filaCarga);
    contenedor.appendChild(lienzo);
    contenedor.appendChild(filaTransporte);
    contenedor.appendChild(barraPosFondo);
    if (filaInspector) contenedor.appendChild(filaInspector);
    contenedor.appendChild(listaPistas);
    contenedor.appendChild(filaExport);
    contenedor.appendChild(spanAviso);
    contenedor.appendChild(pie);

    function aviso(texto) { spanAviso.textContent = texto || ""; }

    function progresoCarga(hecho, total) {
      if (!total || hecho >= total) {
        textoCarga.textContent = txt("midi.sonidosListos", "Sonidos listos");
        barraCargaLlena.style.width = "100%";
        return;
      }
      textoCarga.textContent = txt("midi.preparando", "Preparando sonidos\u2026") + " " + hecho + "/" + total;
      barraCargaLlena.style.width = Math.round(100 * hecho / Math.max(1, total)) + "%";
    }

    function pintarPosicion(pos, esFin) {
      var t = panel.transporte;
      if (!t) return;
      var total = t.duracion || 1;
      spanTiempo.textContent = fmt(pos) + " / " + fmt(t.duracion);
      barraPosLlena.style.width = Math.min(100, 100 * pos / total) + "%";
      if (panel.roll) panel.roll.seguir(pos);
      if (esFin) btnPlay.textContent = "\u25b6 " + txt("midi.reproducir", "Reproducir");
    }

    /* ------------------------------------------------ historial (undo) */

    function snapshot() {
      var t = panel.transporte;
      if (!t) return null;
      return JSON.stringify(t.pistas.map(function (p) {
        return { notas: p.notas };
      }));
    }

    function restaurar(estado) {
      var t = panel.transporte;
      if (!t || !estado) return;
      var datos = JSON.parse(estado);
      t.pistas.forEach(function (p, i) {
        if (!datos[i]) return;
        p.notas.length = 0;
        datos[i].notas.forEach(function (n) { p.notas.push(n); });
      });
      pintarPistas();
      if (panel.roll) panel.roll.pintar();
      if (t.alEstado) t.alEstado();
    }

    function guardarHistorial() {
      var s = snapshot();
      if (s !== null) panel.historial.guardar(s);
      actualizarHistorial();
    }

    function deshacer() {
      var t = panel.transporte;
      if (!t) return;
      if (!panel.historial.hayPasado()) { aviso(txt("midi.historialVacio", "no hay nada que deshacer")); return; }
      restaurar(panel.historial.deshacer(snapshot()));
      pintarInspector();
      actualizarHistorial();
    }

    function rehacer() {
      var t = panel.transporte;
      if (!t) return;
      if (!panel.historial.hayFuturo()) { aviso(txt("midi.historialVacio", "no hay nada que rehacer")); return; }
      restaurar(panel.historial.rehacer(snapshot()));
      pintarInspector();
      actualizarHistorial();
    }

    function actualizarHistorial() {
      if (!btnDeshacer) return;
      btnDeshacer.disabled = !panel.historial.hayPasado();
      btnRehacer.disabled = !panel.historial.hayFuturo();
    }

    /* ------------------------------------------------------ pistas */

    function pintarPistas() {
      var t = panel.transporte;
      while (listaPistas.firstChild) listaPistas.removeChild(listaPistas.firstChild);
      if (!t) return;

      t.pistas.forEach(function (p, i) {
        var fila = el("div", { estilo: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;border:1px solid #e4e0ee;border-radius:6px;padding:4px 8px;" });
        if (MDS.midiRoll && MDS.midiRoll.PALETA) {
          fila.style.borderLeft = "5px solid " + (i === t.pistaActivaEstado ? "#c94f7c" : MDS.midiRoll.PALETA[i % MDS.midiRoll.PALETA.length]);
        }

        var etqNombre = el("span", { estilo: "min-width:110px;font-weight:600;", texto: p.nombre });
        if (editable) {
          etqNombre.style.cursor = "pointer";
          etqNombre.title = txt("midi.pistaActiva", "marcar como pista activa (donde se crean notas)");
          etqNombre.addEventListener("click", function () {
            t.pistaActivaEstado = i;
            if (panel.roll) panel.roll.pistaActiva(i);
            pintarPistas();
          });
        }
        fila.appendChild(etqNombre);
        fila.appendChild(el("span", { clase: "ayuda", texto: txt("midi.canal", "canal") + " " + (p.canal + 1) }));

        var sel = el("select", { estilo: "max-width:180px;" });
        var nombreActual = typeof p.programa === "string" ? p.programa : (MDS.midiSonido ? MDS.midiSonido.NOMBRES[p.programa] : null);
        if (nombreActual && MDS.midiSonido.NOMBRES.indexOf(nombreActual) < 0) {
          var opExtra = el("option", { value: nombreActual });
          opExtra.textContent = nombreActual + (p.sustituto ? " (" + txt("midi.sustituto", "sustituto") + ")" : "");
          sel.appendChild(opExtra);
        }
        MDS.midiSonido.NOMBRES.forEach(function (nombre, programa) {
          var op3 = el("option", { value: String(programa) });
          op3.textContent = nombre.replace(/_/g, " ");
          if (nombre === nombreActual) op3.selected = true;
          sel.appendChild(op3);
        });
        sel.addEventListener("change", function () {
          var valor = sel.value;
          aviso("");
          t.setPrograma(i, valor === "percussion" ? "percussion" : +valor)
            .then(function () { pintarEstados(); });
        });
        fila.appendChild(sel);

        if (p.sustituto) {
          fila.appendChild(el("span", { clase: "ayuda", estilo: "color:#8a6d1a;", texto: "\u26a0 " + txt("midi.percusionSustituta", "el banco no incluye bater\u00eda: suena timpani como sustituto") }));
        } else if (p.sintetizada) {
          fila.appendChild(el("span", { clase: "ayuda", estilo: "color:#5a7d9a;", texto: "\u2139 " + txt("midi.percusionSintetizada", "bater\u00eda sintetizada local (el banco no trae bater\u00eda)") }));
        }

        var chkSilencio = el("input", { type: "checkbox" });
        chkSilencio.checked = p.silencio;
        var etqSilencio = el("label", { estilo: "display:flex;gap:3px;align-items:center;", texto: txt("midi.silencio", "Silencio") });
        etqSilencio.insertBefore(chkSilencio, etqSilencio.firstChild);
        chkSilencio.addEventListener("change", function () { t.setSilencio(i, chkSilencio.checked); });
        fila.appendChild(etqSilencio);

        var chkSolo = el("input", { type: "checkbox" });
        chkSolo.checked = p.solo;
        var etqSolo = el("label", { estilo: "display:flex;gap:3px;align-items:center;", texto: txt("midi.solo", "Solo") });
        etqSolo.insertBefore(chkSolo, etqSolo.firstChild);
        chkSolo.addEventListener("change", function () { t.setSolo(i, chkSolo.checked); });
        fila.appendChild(etqSolo);

        var rango = el("input", { type: "range", min: "0", max: "1.5", step: "0.05", title: txt("midi.volumenPista", "Volumen de la pista") });
        rango.value = String(p.volumen);
        rango.style.width = "90px";
        rango.addEventListener("input", function () { t.setVolumen(i, parseFloat(rango.value)); });
        fila.appendChild(rango);

        var chip = el("span", { estilo: "margin-left:auto;font-size:.85em;" });
        chip.setAttribute("data-chip", String(i));
        fila.appendChild(chip);

        listaPistas.appendChild(fila);
      });

      pintarEstados();
    }

    function pintarEstados() {
      var t = panel.transporte;
      if (!t) return;
      t.pistas.forEach(function (p, i) {
        var chip = listaPistas.querySelector('[data-chip="' + i + '"]');
        if (!chip) return;
        var sin = t.sinMuestraDe(i);
        var fallo = t.fallosDeCarga().filter(function (f) { return f.programa === p.programa; })[0];
        if (fallo) {
          chip.textContent = "\u2717 " + (fallo.motivo || txt("midi.errorCarga", "no se pudo cargar"));
          chip.style.color = "#a12622";
        } else if (sin.length) {
          chip.textContent = "\u26a0 " + txt("midi.sinMuestra", "{n} nota(s) sin muestra")
            .replace("{n}", String(sin.length)) + ": " + sin.slice(0, 4).join(", ") + (sin.length > 4 ? "\u2026" : "");
          chip.style.color = "#8a6d1a";
        } else if (t.pistas[i].programa !== null) {
          var estado = MDS.midiSonido.estado(p.programa);
          chip.textContent = estado.notas ? "\u2713 " + txt("midi.listo", "listo") + " (" + estado.notas + ")" : "\u2713";
          chip.style.color = "#1c7c54";
        } else {
          chip.textContent = "";
        }
      });
    }

    /* -------------------------------------------------- inspector */

    function pintarInspector() {
      if (!inspector) return;
      var sel = panel.roll ? panel.roll.seleccionadas() : [];
      if (!sel.length) {
        inspector.selTono.disabled = true;
        inspector.inpInicio.disabled = true;
        inspector.inpDur.disabled = true;
        inspector.inpVel.disabled = true;
        return;
      }
      var primera = sel[0];
      inspector.selTono.disabled = false;
      inspector.inpInicio.disabled = false;
      inspector.inpDur.disabled = false;
      inspector.inpVel.disabled = false;
      inspector.selTono.value = String(primera.nota);
      inspector.inpInicio.value = primera.t.toFixed(2);
      inspector.inpDur.value = primera.dur.toFixed(2);
      inspector.inpVel.value = String(Math.round(primera.vel));
    }

    function aplicarASeleccion(campo, valor) {
      var sel = panel.roll ? panel.roll.seleccionadas() : [];
      if (!sel.length) return;
      guardarHistorial();
      sel.forEach(function (n) {
        if (campo === "nota") n.nota = Math.max(21, Math.min(108, Math.round(valor)));
        else if (campo === "t") n.t = Math.max(0, valor);
        else if (campo === "dur") n.dur = Math.max(0.05, valor);
        else if (campo === "vel") n.vel = Math.max(1, Math.min(127, Math.round(valor)));
      });
      if (panel.roll) panel.roll.pintar();
      pintarInspector();
    }

    if (inspector) {
      inspector.selTono.addEventListener("change", function () { guardarHistorial(); aplicarASeleccion("nota", +inspector.selTono.value); });
      inspector.inpInicio.addEventListener("change", function () { aplicarASeleccion("t", parseFloat(inspector.inpInicio.value)); });
      inspector.inpDur.addEventListener("change", function () { aplicarASeleccion("dur", parseFloat(inspector.inpDur.value)); });
      inspector.inpVel.addEventListener("change", function () { aplicarASeleccion("vel", parseFloat(inspector.inpVel.value)); });
      btnBorrar.addEventListener("click", function () {
        var sel = panel.roll ? panel.roll.seleccionadas() : [];
        if (!sel.length) { aviso(txt("midi.sinSeleccion", "no hay notas seleccionadas")); return; }
        guardarHistorial();
        var t = panel.transporte;
        t.pistas.forEach(function (p) {
          for (var j = p.notas.length - 1; j >= 0; j--) {
            if (sel.indexOf(p.notas[j]) >= 0) p.notas.splice(j, 1);
          }
        });
        if (panel.roll) { panel.roll.limpiarSeleccion(); panel.roll.pintar(); }
        pintarInspector();
        pintarEstados();
      });
      btnSelTodo.addEventListener("click", function () {
        if (panel.roll) panel.roll.seleccionarTodas(panel.transporte ? panel.transporte.pistaActivaEstado || 0 : 0);
      });
      btnDeshacer.addEventListener("click", deshacer);
      btnRehacer.addEventListener("click", rehacer);
    }

    /* -------------------------------------------------- importar */

    function importarArchivo(archivo) {
      aviso("");
      if (!archivo) return;
      spanInfo.textContent = txt("midi.leer", "Leyendo {n}\u2026").replace("{n}", archivo.name);
      var promesa = (typeof archivo.arrayBuffer === "function")
        ? archivo.arrayBuffer()
        : new Promise(function (res, rej) {
            var lector = new FileReader();
            lector.onload = function () { res(lector.result); };
            lector.onerror = function () { rej(new Error("FileReader")); };
            lector.readAsArrayBuffer(archivo);
          });
      promesa.then(function (ab) {
        cargarDesdeBytes(ab, archivo.name);
      }).catch(function (e) {
        panel.bytesOriginal = null;
        spanInfo.textContent = "";
        aviso(archivo.name + ": " + ((e && e.message) || txt("midi.noEsMid", "ese archivo no es un MIDI v\u00e1lido")));
      });
    }


    /* Carga unos bytes de .mid ya leídos: mismo camino que
       importarArchivo(), pero partiendo de los bytes. La re-pinta de
       idioma la usa para no perder la secuencia que había cargada. */
    function cargarDesdeBytes(ab, nombre) {      /* el MIDI original NO se toca: los bytes se guardan intactos para
         la exportación ".mid (original)" y solo se LEEN aquí */
      panel.bytesOriginal = ab.slice(0);
      var secuencia = MDS.mid.leerMid(ab);
      panel.secuenciaActual = secuencia;
      if (panel.transporte) panel.transporte.parar();
      panel.transporte = MDS.midiTransporte.crear(MDS.midiSonido, {});
      panel.transporte.cargar(secuencia);
      panel.transporte.pistaActivaEstado = 0;
      panel.nombreArchivo = nombre;
      panel.historial = MDS.midiRoll.util.crearHistorial(50);
      cablearTransporte();
      if (panel.roll) panel.roll.fijar(secuencia, panel.transporte.pistas);

      var notas = 0;
      secuencia.pistas.forEach(function (p) { notas += p.notas.length; });
      spanInfo.textContent = nombre + " \u2014 " +
        txt("midi.info", "{pistas} pista(s), {notas} nota(s), {tempo} BPM, {dur}")
          .replace("{pistas}", String(secuencia.pistas.length))
          .replace("{notas}", String(notas))
          .replace("{tempo}", String(Math.round(secuencia.tempo)))
          .replace("{dur}", fmt(panel.transporte.duracion));
      pintarPistas();
      pintarInspector();
      btnPistas.disabled = false;   /* ya hay MIDI: la lista de pistas se puede mostrar */
      progresoCarga(0, 0);
      textoCarga.textContent = txt("midi.sonidosEnEspera", "Sonidos sin preparar");
      barraCargaLlena.style.width = "0%";
      pintarPosicion(0, false);
      actualizarHistorial();    }

    btnImportar.addEventListener("click", function () { inpArchivo.click(); });
    inpArchivo.addEventListener("change", function () {
      if (inpArchivo.files && inpArchivo.files[0]) importarArchivo(inpArchivo.files[0]);
      inpArchivo.value = "";
    });

    /* -------------------------------------------------- transporte */

    function cablearTransporte() {
      var t = panel.transporte;
      if (!t) return;
      t.alPosicion = function (pos, esFin) { pintarPosicion(pos, esFin); };
      t.alPreparando = function (hecho, total) { progresoCarga(hecho, total); };
      t.alEstado = function () { pintarEstados(); if (panel.roll) panel.roll.pintar(); };
      t.alAviso = function (texto) { aviso(texto || ""); };
    }

    function reproducir() {
      var t = panel.transporte;
      if (!t || panel.preparando) return;
      aviso("");
      panel.preparando = true;
      btnPlay.textContent = "\u23f3 " + txt("midi.preparando", "Preparando sonidos\u2026");
      t.preparar().then(function (resumen) {
        panel.preparando = false;
        btnPlay.textContent = "\u25b6 " + txt("midi.reproducir", "Reproducir");
        pintarEstados();
        if (resumen && resumen.fallos && resumen.fallos.length) {
          var nombres = resumen.fallos.map(function (f) { return f.programa; }).join(", ");
          aviso(txt("midi.errorSonidos", "algunos instrumentos no se pudieron cargar") + ": " + nombres + " \u2014 " + resumen.fallos[0].motivo);
        }
        try {
          t.reproducir(t.posicion);
          btnPlay.textContent = "\u2759\u2759 " + txt("midi.pausar", "Pausa");
        } catch (e) {
          aviso((e && e.message) || String(e));
        }
      }).catch(function (e) {
        panel.preparando = false;
        btnPlay.textContent = "\u25b6 " + txt("midi.reproducir", "Reproducir");
        aviso((e && e.message) || String(e));
      });
    }

    btnPlay.addEventListener("click", function () {
      var t = panel.transporte;
      if (!t) { aviso(txt("midi.sinCargar", "no hay ning\u00fan MIDI cargado")); return; }
      if (t.reproduciendo) { t.pausar(); btnPlay.textContent = "\u25b6 " + txt("midi.reproducir", "Reproducir"); }
      else if (panel.preparando) { /* ya en camino */ }
      else reproducir();
    });
    btnPausa.addEventListener("click", function () {
      var t = panel.transporte;
      if (t && t.reproduciendo) { t.pausar(); btnPlay.textContent = "\u25b6 " + txt("midi.reproducir", "Reproducir"); }
    });
    btnStop.addEventListener("click", function () {
      var t = panel.transporte;
      if (t) { t.parar(); btnPlay.textContent = "\u25b6 " + txt("midi.reproducir", "Reproducir"); pintarPosicion(0, false); }
    });
    selVelocidad.addEventListener("change", function () {
      var t = panel.transporte;
      if (t) t.setVelocidad(parseFloat(selVelocidad.value));
    });
    barraPosFondo.addEventListener("click", function (e) {
      var t = panel.transporte;
      if (!t) return;
      var rect = barraPosFondo.getBoundingClientRect();
      var fraccion = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      t.irA(fraccion * t.duracion);
    });

    /* -------------------------------------------------- exportar */

    function exportar(tipo) {
      var t = panel.transporte;
      if (tipo !== "midOriginal" && (!t || !t.secuencia)) {
        aviso(txt("midi.sinCargar", "no hay ning\u00fan MIDI cargado"));
        return;
      }
      if (!MDS.midiExporta) { aviso(txt("midi.exportadorAusente", "el módulo de exportación no está disponible")); return; }
      aviso("");
      var nombre = panel.nombreArchivo;
      try {
        if (tipo === "midOriginal") {
          var ex = MDS.midiExporta.aMidOriginal(panel.bytesOriginal, panel.nombreArchivo);
          if (!ex) { aviso(txt("midi.sinOriginal", "no hay archivo original guardado para esta sesión")); return; }
          MDS.midiExporta.descargar(ex.blob, ex.nombre);
          aviso(txt("midi.exportado", "exportado:") + " " + ex.nombre);
          return;
        }
        if (tipo === "mid") {
          var ex2 = MDS.midiExporta.aMidEditado(t.secuencia, panel.nombreArchivo);
          MDS.midiExporta.descargar(ex2.blob, ex2.nombre);
          aviso(txt("midi.exportado", "exportado:") + " " + ex2.nombre);
          return;
        }
        if (tipo === "musicxml") {
          var ex3 = MDS.midiExporta.aMusicXML(t.secuencia, panel.nombreArchivo);
          MDS.midiExporta.descargar(ex3.blob, ex3.nombre);
          aviso(txt("midi.exportado", "exportado:") + " " + ex3.nombre);
          return;
        }
        panel.preparando = true;
        var trabajo = (tipo === "wav")
          ? MDS.midiExporta.aWav(t, nombre, function (f) { progresoCarga(f * 30, 30); })
          : MDS.midiExporta.aMp3(t, nombre, function (f) { progresoCarga(f * 30, 30); });
        trabajo.then(function (res) {
          panel.preparando = false;
          progresoCarga(1, 1);
          MDS.midiExporta.descargar(res.blob, res.nombre);
          aviso(txt("midi.exportado", "exportado:") + " " + res.nombre);
        }).catch(function (e) {
          panel.preparando = false;
          progresoCarga(0, 0);
          var extra = (tipo === "mp3") ? " \u2014 " + txt("midi.mp3Alternativa", "la exportación WAV sigue funcionando") : "";
          aviso(((e && e.message) || String(e)) + extra);
        });
      } catch (e) {
        panel.preparando = false;
        aviso((e && e.message) || String(e));
      }
    }

    /* el roll vive FUERA del transporte: se re-fija en cada importación */
    panel.roll = MDS.midiRoll.crear(lienzo, {
      editable: editable,
      alNavegar: function (seg) {
        if (panel.transporte && !panel.preparando) panel.transporte.irA(seg);
      },
      alSeleccion: function () { pintarInspector(); },
      alAntesDeEditar: function () { guardarHistorial(); },
      alCambiar: function () { pintarEstados(); pintarInspector(); },
      textoVacio: txt("midi.rollVacio", "importa un MIDI para ver sus notas aquí")
    });
    raiz.addEventListener("resize", function () {
      if (panel.roll) panel.roll.pintar();
    });

    /* Carga una secuencia YA construida (p. ej. por la transcripción de
       audio) en el panel, como si se acabara de importar un .mid. */
    panel.cargarSecuencia = function (secuencia, nombre) {
      if (panel.transporte) panel.transporte.parar();
      panel.transporte = MDS.midiTransporte.crear(MDS.midiSonido, {});
      panel.transporte.cargar(secuencia);
      panel.transporte.pistaActivaEstado = 0;
      panel.nombreArchivo = nombre || txt("midi.pistaSinNombre", "pista");
      panel.bytesOriginal = null;      /* no hay .mid original: es material nuevo */
      panel.secuenciaActual = secuencia;
      panel.historial = MDS.midiRoll.util.crearHistorial(50);
      cablearTransporte();
      if (panel.roll) panel.roll.fijar(secuencia, panel.transporte.pistas);
      var notas = 0;
      secuencia.pistas.forEach(function (p) { notas += p.notas.length; });
      spanInfo.textContent = (nombre || "") + " \u2014 " +
        txt("midi.info", "{pistas} pista(s), {notas} nota(s), {tempo} BPM, {dur}")
          .replace("{pistas}", String(secuencia.pistas.length))
          .replace("{notas}", String(notas))
          .replace("{tempo}", String(Math.round(secuencia.tempo)))
          .replace("{dur}", fmt(panel.transporte.duracion));
      pintarPistas();
      pintarInspector();
      progresoCarga(0, 0);
      textoCarga.textContent = txt("midi.sonidosEnEspera", "Sonidos sin preparar");
      barraCargaLlena.style.width = "0%";
      pintarPosicion(0, false);
      actualizarHistorial();
      aviso("");
    };

    /* asa de prueba (misma filosofía que EMUI en editor-musical-ui.js):
       las verificaciones de navegador necesitan tocar el estado real */
    /* expuesta para que la re-pinta de idioma restaure sin archivo */
    panel.cargarDesdeBytes = cargarDesdeBytes;
    contenedor.__panelMidi = panel;

    return panel;
  }

  /* Auto-montaje: Música y Multipista en lectura; Editor musical en edición. */
  function montarPaneles() {
    if (!MDS.mid || !MDS.midiSonido || !MDS.midiTransporte || !MDS.midiRoll || !MDS.midiExporta) return;
    montar(document.getElementById("midi-panel-musica"), { prefijo: "musica" });
    montar(document.getElementById("midi-panel-multipista"), { prefijo: "multi" });
    montar(document.getElementById("midi-panel-editor"), { prefijo: "editor", editable: true });
  }

  /* Repinta los rótulos de los tres paneles en el idioma ACTUAL sin
     perder lo cargado: los rótulos se generan con txt() al montar y no
     llevan data-i18n, así que el panel se reconstruye y se restaura la
     secuencia (los bytes del .mid o las notas ya cargadas). El historial
     de «deshacer» no sobrevive al cambio: es un cambio de idioma, no una
     edición. Si la persona no tiene nada cargado, es solo repintar. */
  function rePintar() {
    if (typeof document === "undefined") return;
    [["midi-panel-musica", { prefijo: "musica" }],
     ["midi-panel-multipista", { prefijo: "multi" }],
     ["midi-panel-editor", { prefijo: "editor", editable: true }]
    ].forEach(function (par) {
      var c = document.getElementById(par[0]);
      if (!c || !c.getAttribute("data-midi-montado")) return;
      var viejo = c.__panelMidi;
      if (!viejo) return;
      var bytes = viejo.bytesOriginal || null;
      var secu = viejo.secuenciaActual || null;
      var nombre = viejo.nombreArchivo || "";
      try { if (viejo.transporte) viejo.transporte.parar(); } catch (e) { /* nada */ }
      c.removeAttribute("data-midi-montado");
      c.innerHTML = "";
      c.__panelMidi = null;
      try {
        var nuevo = montar(c, par[1]);
        if (!nuevo) return;
        if (bytes) nuevo.cargarDesdeBytes(bytes.slice(0), nombre);
        else if (secu) nuevo.cargarSecuencia(secu, nombre);
      } catch (e) {
        if (window.console && console.warn) console.warn("midi-ui: rePintar", e);
      }
    });
  }

  MDS.midiUI = { montar: montar, rePintar: rePintar };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", montarPaneles);
    } else {
      montarPaneles();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
