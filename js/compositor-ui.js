/* MusicDetectStudio — Compositor musical (interfaz).
 *
 * Cablea el motor `MDS.motores.compositor` a la pestaña «🎼 Compositor
 * musical». El motor hace la música; aquí solo hay DOM, estado de la sesión
 * y los caminos de salida que ya existen en SkateDS (Editor musical,
 * Multipista, Mis músicas, exportadores). No se duplica ningún motor.
 *
 * Qué hay que no olvidar:
 *   · Nada de IA en el camino por defecto: «Interpretar» es el parser local
 *     y determinista del motor. Si el usuario lo quiere con IA, es otra
 *     pieza y no se disfraza.
 *   · Lo que se oye y lo que se exporta WAV es AUDIO SINTETIZADO con
 *     osciladores locales. El MIDI es la SECUENCIA. La interfaz lo dice
 *     siempre con esas palabras, no con «audio generado por IA».
 *   · Deshacer: pila de instantáneas de los parámetros. Generar no destruye
 *     nada: cada generación parte de los parámetros que hay en pantalla.
 *   · Bloqueos: una sola generación a la vez; los botones se desactivan
 *     mientras renderiza.
 */
(function () {
  "use strict";

  var MDS = window.MDS = window.MDS || {};
  var $ = function (id) { return document.getElementById(id); };
  /* Envoltorio de traducción. CUIDADO con el orden: `window.el` NO admite
     texto de reserva (devuelve la clave en crudo si no está en el
     diccionario, que es justo lo que se veía: «compositor.interpretarIA»).
     `window.T` sí: T(clave, reserva, variables). Así que se usa T y se
     traduce la forma (clave, vars, reserva) de este módulo. */
  var T = function (clave, vars, reserva) {
    if (typeof window.T === "function") {
      /* Orden correcto: T(clave, variables, reserva). Antes iban reserva y
         vars intercambiados: `window.T` recibía la reserva como 2.º
         argumento y las variables como 3.º, las descartaba y los mensajes
         salían con los marcadores sin sustituir («Composición lista: {d} s»). */
      try { return window.T(clave, vars, reserva); } catch (e) { /* sigue */ }
    }
    if (typeof window.el === "function") {
      try { return window.el(clave, vars); } catch (e2) { /* sigue */ }
    }
    if (reserva !== undefined && reserva !== null) return reserva;
    return clave;
  };
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "\u0026amp;")
      .replace(/</g, "\u0026lt;")
      .replace(/>/g, "\u0026gt;")
      .replace(/"/g, "\u0026quot;");
  }

  var C = MDS.motores.compositor;

  /* Estado de la sesión del compositor. Vive solo en memoria: los PARÁMETROS
     se pueden volver a escribir a mano y el audio se regenera en segundos;
     guardar buffers de audio no aporta nada y ocupa mucho. */
  var estado = {
    params: null,        // parámetros actuales (los de la pantalla)
    comp: null,          // última composición generada
    buffer: null,        // último AudioBuffer renderizado (síntesis local)
    fuente: null,        // AudioBufferSourceNode en reproducción
    ctx: null,           // AudioContext de reproducción
    reproduciendo: false,
    t0: 0,               // ctx.currentTime al arrancar
    generando: false,
    interpretando: false,// hay una consulta de IA de texto en vuelo
    /* Audio generado por IA EXTERNA: va aparte del buffer local a propósito,
       para que nunca se confunda un audio con otro en la interfaz. */
    bufferIA: null,      // AudioBuffer devuelto por el generador externo
    fuenteIA: null,      // reproducción del audio de IA
    iaGenerando: false,  // hay una generación de audio IA en vuelo
    pilaDeshacer: [],
    MAX_PILA: 40,
    lista: false         // selects ya rellenados
  };

  function aviso(html, esError) {
    var caja = $("comp-estado");
    if (!caja) return;
    caja.innerHTML = '<p class="' + (esError ? "aviso" : "ayuda") + '">' + html + "</p>";
  }
  function avisoSalida(html, esError) {
    var caja = $("comp-salida");
    if (!caja) return;
    caja.innerHTML = '<p class="' + (esError ? "aviso" : "ayuda") + '">' + html + "</p>";
  }

  /* ------------------------------------------------------------ opciones */
  function rellenar(selector, claves, valorActual, etiqueta) {
    var s = $(selector);
    if (!s) return;
    s.innerHTML = claves.map(function (c) {
      var sel = (c === valorActual) ? " selected" : "";
      return '<option value="' + esc(c) + '"' + sel + ">" + esc(etiqueta(c)) + "</option>";
    }).join("");
  }

  function llenarSelects() {
    if (!C || estado.lista) return;
    var p = paramsActuales();
    rellenar("sel-comp-estilo", Object.keys(C.ESTILOS), p.estilo, function (c) {
      return T("compositor.estilo." + c, null,
               { suave: "Suave", elegante: "Elegante", romantico: "Romántico",
                 energetico: "Enérgico", dramatico: "Dramático", epico: "Épico",
                 nostalgico: "Nostálgico", patinaje: "Patinaje" }[c] || c);
    });
    var notas = C.NOTAS.map(function (n, i) {
      return { v: i, t: n };
    });
    var sel = $("sel-comp-tonica");
    if (sel) {
      sel.innerHTML = notas.map(function (n) {
        return '<option value="' + n.v + '"' + (n.v === p.tonica ? " selected" : "") +
               ">" + esc(n.t) + "</option>";
      }).join("");
    }
    rellenar("sel-comp-mel", Object.keys(C.FAMILIAS).filter(function (f) {
      return f !== "percusion" && f !== "bajo";
    }), p.instrumentos.melodia, function (c) {
      return T("compositor.fam." + c, null, C.FAMILIAS[c].etiqueta);
    });
    rellenar("sel-comp-arm", Object.keys(C.FAMILIAS).filter(function (f) {
      return ["cuerdas", "pad", "organo"].indexOf(f) >= 0;
    }), p.instrumentos.armonia, function (c) {
      return T("compositor.fam." + c, null, C.FAMILIAS[c].etiqueta);
    });
    rellenar("sel-comp-bajo", ["bajo", "synth", "piano"], p.instrumentos.bajo,
             function (c) { return T("compositor.fam." + c, null, C.FAMILIAS[c].etiqueta); });
    estado.lista = true;
  }

  /* ------------------------------------------------------------ parámetros */
  function paramsActuales() {
    var p = estado.params || C.porDefecto();
    var v = function (id, def) {
      var e = $(id);
      return e ? e.value : def;
    };
    p.duracion = Math.max(10, Math.min(300, parseInt(v("inp-comp-dur", 120), 10) || 120));
    p.tempo = Math.max(40, Math.min(200, parseInt(v("inp-comp-tempo", 98), 10) || 98));
    var comp = v("sel-comp-compas", "4/4").split("/");
    p.numerador = parseInt(comp[0], 10) || 4;
    p.denominador = parseInt(comp[1], 10) || 4;
    p.tonica = parseInt(v("sel-comp-tonica", 0), 10) || 0;
    p.modo = v("sel-comp-modo", "mayor") === "menor" ? "menor" : "mayor";
    p.instrumentos.melodia = v("sel-comp-mel", "piano");
    p.instrumentos.armonia = v("sel-comp-arm", "cuerdas");
    p.instrumentos.bajo = v("sel-comp-bajo", "bajo");
    p.instrumentos.percusion = v("sel-comp-perc", "1") === "1";
    var prog = String(v("inp-comp-prog", "0 5 3 4")).trim().split(/[^0-9]+/)
      .filter(function (x) { return x !== ""; }).map(function (x) { return parseInt(x, 10) % 7; });
    p.progresion = prog.length ? prog : [0, 5, 3, 4];
    p.semilla = parseInt(v("inp-comp-semilla", 20261025), 10) || 20261025;
    return p;
  }

  function ponerParamsEnPantalla(p) {
    if (!p) return;
    llenarSelects();
    var set = function (id, v) { var e = $(id); if (e) e.value = v; };
    set("inp-comp-dur", p.duracion);
    set("inp-comp-tempo", p.tempo);
    set("sel-comp-compas", p.numerador + "/" + p.denominador);
    set("sel-comp-tonica", p.tonica);
    set("sel-comp-modo", p.modo);
    set("sel-comp-mel", p.instrumentos.melodia);
    set("sel-comp-arm", p.instrumentos.armonia);
    set("sel-comp-bajo", p.instrumentos.bajo);
    set("sel-comp-perc", p.instrumentos.percusion ? "1" : "0");
    set("inp-comp-prog", (p.progresion || []).join(" "));
    set("inp-comp-semilla", p.semilla);
  }

  /* ------------------------------------------------------------ deshacer */
  function recordar() {
    if (!estado.params) return;
    estado.pilaDeshacer.push(JSON.stringify(estado.params));
    if (estado.pilaDeshacer.length > estado.MAX_PILA) estado.pilaDeshacer.shift();
    var b = $("btn-comp-deshacer");
    if (b) b.disabled = estado.pilaDeshacer.length === 0;
  }
  function deshacer() {
    if (!estado.pilaDeshacer.length) return;
    estado.params = JSON.parse(estado.pilaDeshacer.pop());
    ponerParamsEnPantalla(estado.params);
    pintarSecciones();
    /* La composición generada ya no corresponde a estos parámetros: se
       retira (igual que al editar una sección) para no ofrecer reproducir
       o exportar audio que ya no es lo que dice la pantalla. */
    borrarComp();
    var b = $("btn-comp-deshacer");
    if (b) b.disabled = estado.pilaDeshacer.length === 0;
    aviso(esc(T("compositor.deshacecho", "Parámetros restaurados.")), false);
  }

  /* ------------------------------------------------------------ entender */
  function interpretar() {
    if (!C) return;
    var texto = ($("txt-compositor") || {}).value || "";
    var r = C.interpretar(texto);
    var caja = $("comp-entendido");
    if (!caja) return;
    if (r.vacia) {
      caja.innerHTML = '<p class="ayuda">' + esc(T("compositor.sinTexto",
        "Escribe primero qué música quieres.")) + "</p>";
      return;
    }
    estado.params = r.params;
    ponerParamsEnPantalla(r.params);
    pintarSecciones();

    var filas = r.trazas.map(function (tr) {
      return "<li><b>" + esc(T("compositor.campo." + tr.campo, null, {
        duracion: "Duración", tempo: "Tempo", compas: "Compás",
        tonalidad: "Tonalidad", estilo: "Estilo", melodia: "Melodía",
        armonia: "Armonía", percusion: "Percusión", estructura: "Estructura",
        ambiente: "Ambiente"
      }[tr.campo] || tr.campo)) + "</b>: «" + esc(tr.texto) + "» → " +
        esc(String(tr.valor)) + "</li>";
    }).join("");
    var html = '<div class="grupo"><h3>' +
      esc(T("compositor.loQueHeEntendido", "Esto es lo que he entendido (puedes corregirlo abajo):")) +
      "</h3>";
    html += filas ? "<ul>" + filas + "</ul>"
                  : '<p class="ayuda">' + esc(T("compositor.nadaEntendido",
                      "No he reconocido nada concreto; se usan los valores de la pantalla.")) + "</p>";
    if (r.sinEntender.length) {
      html += '<p class="ayuda">' + esc(T("compositor.noEntendido",
        { p: r.sinEntender.join(", ") },
        "Palabras que no he sabido interpretar: {p}. No se les ha dado ningún significado.")) + "</p>";
    }
    html += "</div>";
    caja.innerHTML = html;
  }

  /* ------------------------------------------------------------------
   * INTERPRETAR CON IA DE TEXTO (solo administrador)
   * ------------------------------------------------------------------
   * Usa el proxy del servidor (`/api/ia`), que es quien tiene la clave:
   * el navegador nunca ve ninguna clave. El parser LOCAL sigue siendo la
   * base: lo que la IA traiga se funde ENCIMA, y si la IA falla, no
   * responde o dice algo que no se puede usar, se queda la interpretación
   * local y se dice con claridad. NUNCA se presenta el parser local como
   * si fuera un modelo de IA.
   * ------------------------------------------------------------------ */
  function esAdmin() {
    try { return !!(MDS.roles && MDS.roles.esAdmin && MDS.roles.esAdmin()); }
    catch (e) { return false; }
  }

  function promptIA(texto) {
    var base = C.porDefecto();
    var estructura = base.estructura.map(function (s) { return s.id; });
    var familias = Object.keys(C.FAMILIAS).filter(function (f) {
      return f !== "percusion";
    });
    return [
      "Analiza la petición de música y responde SOLO con un objeto JSON,",
      "sin explicaciones, sin markdown y sin texto alrededor.",
      "Rellena solo lo que la petición justifique; deja fuera lo demás.",
      "",
      "Campos posibles:",
      '  "titulo": string corto (máx 48 caracteres),',
      '  "duracion": segundos, entero entre 10 y 300,',
      '  "tempo": bpm entero entre 40 y 200,',
      '  "compas": uno de "4/4", "3/4", "6/8", "2/4",',
      '  "tonica": uno de ' + JSON.stringify(C.NOTAS) + ',',
      '  "modo": "mayor" o "menor",',
      '  "progresion": array de grados 0-6 (0=I, 1=ii, 2=iii, 3=IV, 4=V, 5=vi, 6=vii), 3 o 4 valores,',
      '  "instrumentos": {"melodia": familia, "armonia": familia, "bajo": familia, "percusion": true|false},',
      "        familias posibles: " + JSON.stringify(familias) + ', "bajo" solo para bajo,',
      '  "estructura": array de secciones con {"id": uno de ' + JSON.stringify(estructura) + ', "compases": entero|null, "intensidad": 0.15-1, "crescendo": true|false},',
      "",
      T("comp.descripcion", "Descripción de la persona:"),
      JSON.stringify(String(texto).slice(0, 600))
    ].join("\n");
  }

  /* Funde lo que trae la IA ENCIMA de la interpretación local, con los
     MISMOS recortes que el motor. Nada entra sin validar. */
  function fundirIA(local, crudo) {
    var r = JSON.parse(JSON.stringify(local));
    if (!crudo || typeof crudo !== "object") return r;
    var q = function (v, a, b, dflt) {
      var n = parseInt(v, 10);
      return (isFinite(n)) ? Math.max(a, Math.min(b, n)) : dflt;
    };
    if (typeof crudo.titulo === "string" && crudo.titulo.trim()) {
      r.titulo = crudo.titulo.trim().slice(0, 48);
    }
    if (crudo.duracion !== undefined) r.duracion = q(crudo.duracion, 10, 300, r.duracion);
    if (crudo.tempo !== undefined) r.tempo = q(crudo.tempo, 40, 200, r.tempo);
    if (typeof crudo.compas === "string" && /^\d\/\d$/.test(crudo.compas)) {
      var partes = crudo.compas.split("/");
      var num = parseInt(partes[0], 10), den = parseInt(partes[1], 10);
      if ([2, 3, 4, 6, 8].indexOf(den) >= 0 && num > 0 && num <= 12) {
        r.numerador = num; r.denominador = den;
      }
    }
    if (typeof crudo.tonica === "string") {
      var i = C.NOTAS.map(function (n) { return n.toLowerCase(); })
        .indexOf(crudo.tonica.toLowerCase());
      if (i >= 0) r.tonica = i;
    }
    if (crudo.modo === "mayor" || crudo.modo === "menor") r.modo = crudo.modo;
    if (Array.isArray(crudo.progresion) && crudo.progresion.length) {
      var grados = crudo.progresion.slice(0, 8).map(function (g) {
        return ((parseInt(g, 10) % 7) + 7) % 7;
      }).filter(function (g) { return isFinite(g); });
      if (grados.length) r.progresion = grados;
    }
    var ins = crudo.instrumentos;
    if (ins && typeof ins === "object") {
      /* Cada hueco solo admite las familias que le corresponden: la IA no
         puede poner un bajo de melodía ni un colchón de bajo. */
      var ADMITE = {
        melodia: ["piano", "cuerdas", "flauta", "campanas", "synth", "organo"],
        armonia: ["cuerdas", "pad", "organo"],
        bajo: ["bajo", "synth", "piano"]
      };
      ["melodia", "armonia", "bajo"].forEach(function (k) {
        if (ADMITE[k].indexOf(ins[k]) >= 0) r.instrumentos[k] = ins[k];
      });
      if (typeof ins.percusion === "boolean") r.instrumentos.percusion = ins.percusion;
    }
    if (Array.isArray(crudo.estructura) && crudo.estructura.length) {
      var validas = crudo.estructura.filter(function (s) {
        return s && C.SECCIONES[s.id];
      }).slice(0, 8).map(function (s) {
        return {
          id: s.id,
          compases: (s.compases > 0) ? Math.min(200, Math.round(s.compases)) : null,
          intensidad: (typeof s.intensidad === "number")
            ? Math.max(0.15, Math.min(1, s.intensidad)) : C.SECCIONES[s.id].int,
          crescendo: s.crescendo === true
        };
      });
      if (validas.length) r.estructura = validas;
    }
    return r;
  }

  function llamarIA(texto) {
    return new Promise(function (res, rej) {
      /* El proveedor sale de la SELECCIÓN VIGENTE (y si el administrador fijó
         uno, el servidor lo impone igualmente). Antes iba «auto» escrito a
         mano aquí: el compositor se saltaba la selección global. */
      var est = (MDS.motores && MDS.motores.ia && MDS.motores.ia.estado)
                ? MDS.motores.ia.estado() : { activo: false };
      var proveedor = (est && est.id) ? est.id : "auto";
      /* El corte se adecua al proveedor: NVIDIA Step 5 es de razonamiento y
         tarda 30-150 s; cortarle 60 s era perder la respuesta. El resto se
         queda como estaba. */
      var espera = (proveedor === "nvidia") ? 190000 : 60000;
      var control = ("AbortController" in window) ? new AbortController() : null;
      var reloj = setTimeout(function () {
        if (control) control.abort();
        rej(new Error("tiempo agotado"));
      }, espera);
      fetch("api/ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proveedor: proveedor, prompt: promptIA(texto),
                               tarea: "compositor" }),
        signal: control ? control.signal : undefined
      }).then(function (r) {
        clearTimeout(reloj);
        if (r.status === 403 || r.status === 429) {
          /* Permiso denegado o límite alcanzado: se reenvía TAL CUAL, que es lo
             que tiene que leer la persona. */
          return r.json().then(function (j) {
            var e = new Error((j && j.error) || "HTTP " + r.status);
            e.bloqueado = !!(j && j.ia_bloqueada);
            e.codigo = (j && j.codigo) || "";
            rej(e);
          }, function () { rej(new Error("HTTP " + r.status)); });
        }
        if (!r.ok) return rej(new Error("HTTP " + r.status));
        return r.json();
      }).then(function (j) {
        if (!j || !j.ok) return rej(new Error((j && j.error) || "sin respuesta"));
        res(j);
      }).catch(function (e) {
        clearTimeout(reloj);
        rej(e);
      });
    });
  }

  /* De la respuesta del modelo a un objeto: los modelos añaden prosa o
     ```json …```. Se corta lo que sobra antes de parsear. */
  function jsonDeTexto(t) {
    var s = String(t || "").trim();
    var a = s.indexOf("{"), b = s.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
  }

  function pintarEntendido(r, ia) {
    var caja = $("comp-entendido");
    if (!caja) return;
    var filas = r.trazas.map(function (tr) {
      return "<li><b>" + esc(T("compositor.campo." + tr.campo, null, {
        duracion: "Duración", tempo: "Tempo", compas: "Compás",
        tonalidad: "Tonalidad", estilo: "Estilo", melodia: "Melodía",
        armonia: "Armonía", percusion: "Percusión", estructura: "Estructura",
        ambiente: "Ambiente"
      }[tr.campo] || tr.campo)) + "</b>: «" + esc(tr.texto) + "» → " +
        esc(String(tr.valor)) + "</li>";
    }).join("");
    var html = '<div class="grupo"><h3>' +
      esc(T("compositor.loQueHeEntendido", "Esto es lo que he entendido (puedes corregirlo abajo):")) +
      "</h3>";
    if (ia) {
      html += '<p class="ayuda"><b>' + esc(T("compositor.viaIA",
        { p: ia.proveedor, m: ia.modelo },
        "Interpretado con IA ({p} · {m}), revisado con las reglas locales.")) + "</b></p>";
    }
    html += filas ? "<ul>" + filas + "</ul>"
                  : '<p class="ayuda">' + esc(T("compositor.nadaEntendido",
                      "No he reconocido nada concreto; se usan los valores de la pantalla.")) + "</p>";
    if (ia && ia.aviso) {
      html += '<p class="ayuda">' + esc(ia.aviso) + "</p>";
    }
    if (r.sinEntender.length) {
      html += '<p class="ayuda">' + esc(T("compositor.noEntendido",
        { p: r.sinEntender.join(", ") },
        "Palabras que no he sabido interpretar: {p}. No se les ha dado ningún significado.")) + "</p>";
    }
    html += "</div>";
    caja.innerHTML = html;
  }

  function interpretarConIA() {
    if (!C || estado.interpretando) return;
    var texto = ($("txt-compositor") || {}).value || "";
    if (!texto.trim()) {
      $("comp-entendido").innerHTML = '<p class="ayuda">' +
        esc(T("compositor.sinTexto", "Escribe primero qué música quieres.")) + "</p>";
      return;
    }
    /* Quién puede usar la IA lo dice el SERVIDOR (interruptor global + permiso
       individual), no el rol. Sin permiso se cae a la interpretación local —que
       funciona igual sin conexión— y se dice por qué. */
    var iaSes = (MDS.roles && MDS.roles.ia) ? MDS.roles.ia() : null;
    if (!(iaSes && iaSes.disponible)) {
      interpretar();
      var caja2 = $("comp-entendido");
      if (caja2) caja2.innerHTML += '<p class="ayuda">' + esc((iaSes && iaSes.mensaje)
        ? iaSes.mensaje
        : T("compositor.iaSoloAdmin",
            "La interpretación con IA es solo del administrador (es quien paga las claves). Se ha usado la interpretación local, que funciona igual sin conexión.")) + "</p>";
      return;
    }
    estado.interpretando = true;
    var btn = $("btn-comp-inter-ia");
    if (btn) btn.disabled = true;
    $("comp-entendido").innerHTML = '<p class="ayuda">' +
      esc(T("compositor.iaConsultando", "Preguntando a la IA…")) + "</p>";
    llamarIA(texto).then(function (j) {
      /* Base SIEMPRE local: si la IA no trae un campo, manda lo local. */
      var local = C.interpretar(texto);
      var crudo = jsonDeTexto(j.texto);
      var avisos = [];
      if (!crudo) avisos.push(T("compositor.iaSinJson",
        "La IA no devolvió datos utilizables; se ha usado la interpretación local."));
      var fundido = fundirIA(local.params, crudo);
      var local2 = { ok: true, vacia: false, params: fundido,
                     trazas: local.trazas, sinEntender: local.sinEntender };
      estado.params = fundido;
      ponerParamsEnPantalla(fundido);
      pintarSecciones();
      pintarEntendido(local2, {
        proveedor: j.proveedor || "IA",
        modelo: j.modelo || "",
        aviso: avisos.join(" ")
      });
      estado.interpretando = false;
      if (btn) btn.disabled = false;
    }).catch(function (e) {
      /* Respaldo AUTOMÁTICO al parser local: la app no se queda sin nada. */
      var motivo = (e && e.bloqueado)
        ? (e.message || T("compositor.iaSoloAdmin",
            "La interpretación con IA es solo del administrador (es quien paga las claves)."))
        : T("compositor.iaFallo", { e: (e && e.message) || e },
            "IA no disponible ({e}); se ha usado la interpretación local.");
      interpretar();
      var caja = $("comp-entendido");
      if (caja) caja.innerHTML += '<p class="ayuda">' + esc(motivo) + "</p>";
      estado.interpretando = false;
      if (btn) btn.disabled = false;
    });
  }

  /* ------------------------------------------------------------ estructura */
  function pintarSecciones() {
    var caja = $("comp-secciones");
    if (!caja) return;
    var p = estado.params || C.porDefecto();
    if (!p.estructura || !p.estructura.length) {
      caja.innerHTML = '<p class="ayuda">' + esc(T("compositor.sinSecciones",
        "Genera la composición para ver y editar sus secciones.")) + "</p>";
      return;
    }
    /* Clave de sección: la MISMA que usa el motor. Si no, «Variar» guardaba
       la variación bajo «climax» y el motor la buscaba bajo «climax#2», y la
       variación no se oía nunca. */
    p.estructura.forEach(function (s, i) {
      if (!s._k) s._k = (s.id || "seccion") + "#" + i;
    });
    caja.innerHTML = p.estructura.map(function (s, i) {
      return '<div class="comp-sec" data-k="' + esc(s._k) + '">' +
        '<span class="comp-sec-nombre">' + esc(s.id) + "</span>" +
        '<label class="campo-corto">' + esc(T("compositor.compases", "Compases")) +
        ' <input type="number" min="1" max="200" step="1" value="' +
        esc(s.compases > 0 ? s.compases : "") + '" data-comp-k="' + esc(s._k) + '"></label>' +
        '<label class="campo-corto">' + esc(T("compositor.intensidad", "Intensidad")) +
        ' <input type="range" min="15" max="100" step="5" value="' +
        Math.round((s.intensidad === undefined ? 0.6 : s.intensidad) * 100) +
        '" data-int-k="' + esc(s._k) + '"></label>' +
        '<span class="comp-sec-int">' + Math.round((s.intensidad || 0.6) * 100) + "%</span>" +
        '<button type="button" class="mini" data-rep-k="' + esc(s._k) + '">' +
        esc(T("compositor.repetir", "Repetir")) + "</button>" +
        '<button type="button" class="mini" data-var-k="' + esc(s._k) + '">' +
        esc(T("compositor.variar", "Variar")) + "</button>" +
        '<button type="button" class="mini" data-del-k="' + esc(s._k) + '"' +
        (p.estructura.length <= 1 ? " disabled" : "") + ">✕</button>" +
        "</div>";
    }).join("");
  }

  function buscarSeccion(k) {
    var p = estado.params || C.porDefecto();
    return (p.estructura || []).filter(function (s) { return (s._k || s.id) === k; })[0] || null;
  }

  function engancharSecciones() {
    var caja = $("comp-secciones");
    if (!caja) return;
    caja.addEventListener("input", function (ev) {
      var t = ev.target;
      var kc = t.getAttribute && t.getAttribute("data-comp-k");
      var ki = t.getAttribute && t.getAttribute("data-int-k");
      var s = buscarSeccion(kc || ki);
      if (!s) return;
      if (kc) {
        var n = parseInt(t.value, 10);
        s.compases = (n > 0) ? Math.min(200, n) : null;
      } else if (ki) {
        s.intensidad = parseInt(t.value, 10) / 100;
        var salida = t.parentElement ? t.parentElement.querySelector(".comp-sec-int") : null;
        if (salida) salida.textContent = t.value + "%";
      }
      borrarComp();
    });
    caja.addEventListener("click", function (ev) {
      var b = ev.target.closest ? ev.target.closest("button") : null;
      if (!b) return;
      var kr = b.getAttribute("data-rep-k");
      var kv = b.getAttribute("data-var-k");
      var kd = b.getAttribute("data-del-k");
      var p = estado.params || C.porDefecto();
      if (kr) {
        var s = buscarSeccion(kr);
        if (!s) return;
        recordar();
        var copia = JSON.parse(JSON.stringify(s));
        copia._k = s.id + "#" + Date.now().toString(36);
        p.estructura.splice(p.estructura.indexOf(s) + 1, 0, copia);
        pintarSecciones();
        borrarComp();
        aviso(esc(T("compositor.seccionRepetida", "Sección repetida. Vuelve a generar para oírla.")), false);
      } else if (kv) {
        var sv = buscarSeccion(kv);
        if (!sv) return;
        recordar();
        p.variaciones = p.variaciones || {};
        p.variaciones[sv._k] = (p.variaciones[sv._k] || 0) + 1;
        borrarComp();
        aviso(esc(T("compositor.seccionVariada",
          "Variación preparada para esa sección. Vuelve a generar: el resto no cambia.")), false);
      } else if (kd) {
        var sd = buscarSeccion(kd);
        if (!sd || p.estructura.length <= 1) return;
        recordar();
        p.estructura.splice(p.estructura.indexOf(sd), 1);
        pintarSecciones();
        borrarComp();
      }
    });
  }

  /* ------------------------------------------------------------ generar */
  function borrarComp() {
    estado.comp = null;
    estado.buffer = null;
    parar();
    ["btn-comp-play", "btn-comp-stop", "btn-comp-editor", "btn-comp-multi",
     "btn-comp-mias", "btn-comp-wav", "btn-comp-mid", "btn-comp-mp3"]
      .forEach(function (id) { var b = $(id); if (b) b.disabled = true; });
    var caja = $("comp-estructura");
    if (caja) caja.innerHTML = "";
  }

  function componerAhora() {
    if (!C || estado.generando) return;
    var p = paramsActuales();
    estado.params = p;
    /* Invalida el audio anterior ANTES de componer: si no, «Reproducir»
       suena el búfer de la generación anterior aunque en pantalla haya una
       composición nueva (generar dos veces seguidas sonaba igual). */
    estado.buffer = null;
    parar();
    var g = C.componer(p);
    if (!g.ok || !g.comp) { aviso(T("comp.noCompuesto", "No se ha podido componer."), true); return; }
    estado.comp = g.comp;
    pintarEstructura(g.comp);
    ["btn-comp-play", "btn-comp-editor", "btn-comp-multi", "btn-comp-mias",
     "btn-comp-wav", "btn-comp-mid"].forEach(function (id) {
      var b = $(id); if (b) b.disabled = false;
    });
    var bMp3 = $("btn-comp-mp3");
    if (bMp3) {
      var EX = MDS.motores && MDS.motores.exportacion;
      bMp3.disabled = !(EX && typeof EX.disponibleMp3 === "function" && EX.disponibleMp3());
    }
    var adv = g.advertencias || [];
    var texto = esc(T("compositor.generada",
      { d: g.comp.duracionReal.toFixed(1), n: g.comp.pistas.reduce(function (a, pi) {
          return a + pi.notas.length; }, 0) },
      "Composición lista: {d} s y {n} notas. Audio sintetizado localmente con osciladores (no es audio de IA)."));
    if (adv.indexOf("duracion-ajustada") >= 0) {
      texto += " " + esc(T("compositor.duracionAjustada",
        "La duración se ha ajustado a compases completos."));
    }
    if (adv.indexOf("estructura-larga") >= 0) {
      texto += " " + esc(T("compositor.estructuraLarga",
        "La estructura marcada a mano pasaba de la duración: se ha recortado."));
    }
    aviso(texto, false);
  }

  function pintarEstructura(comp) {
    var caja = $("comp-estructura");
    if (!caja) return;
    var total = comp.duracionReal || 1;
    caja.innerHTML = '<div class="comp-linia">' +
      comp.secciones.map(function (s) {
        var ancho = Math.max(2, (s.duracion / total) * 100);
        return '<span class="comp-bloque" style="width:' + ancho.toFixed(2) +
          '%" title="' + esc(s.nombre + " · " + s.compases + "c · " +
          Math.round(s.intensidad * 100) + "%") + '">' + esc(s.nombre) + "</span>";
      }).join("") + "</div>" +
      '<p class="ayuda">' + comp.secciones.map(function (s) {
        return esc(s.nombre + " " + s.compases + "c (" +
          s.inicio.toFixed(0) + "–" + (s.inicio + s.duracion).toFixed(0) + " s)");
      }).join(" · ") + "</p>";
  }

  /* ------------------------------------------------------------ reproducir */
  function contextoAudio() {
    if (!estado.ctx || estado.ctx.state === "closed") {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      estado.ctx = new AC();
    }
    if (estado.ctx.state === "suspended" && estado.ctx.resume) estado.ctx.resume();
    return estado.ctx;
  }

  function reproducir() {
    if (!estado.comp || estado.reproduciendo) return;
    var ctx = contextoAudio();
    if (!ctx) { aviso(esc(T("compositor.sinAudio", "Este navegador no tiene Web Audio.")), true); return; }
    var yaHabia = !!estado.buffer;
    var lanzar = function () {
      var src = ctx.createBufferSource();
      src.buffer = estado.buffer;
      src.connect(ctx.destination);
      src.onended = function () { if (estado.fuente === src) parar(); };
      src.start(0);
      estado.fuente = src;
      estado.reproduciendo = true;
      estado.t0 = ctx.currentTime;
      var bp = $("btn-comp-play"), bs = $("btn-comp-stop");
      if (bp) bp.disabled = true;
      if (bs) bs.disabled = false;
      aviso(esc(T("compositor.reproduciendo",
        "Reproduciendo (audio sintetizado con osciladores locales).")), false);
      marcarTiempo();
    };
    if (yaHabia) { lanzar(); return; }
    estado.generando = true;
    var bp = $("btn-comp-play");
    if (bp) bp.disabled = true;
    aviso(esc(T("compositor.renderizando", "Sintetizando el audio…")), false);
    C.renderizar(estado.comp).then(function (buf) {
      estado.buffer = buf;
      estado.generando = false;
      lanzar();
    }).catch(function (e) {
      estado.generando = false;
      if (bp) bp.disabled = false;
      aviso(esc(T("compositor.errorRender", { e: (e && e.message) || e },
        "No se ha podido sintetizar el audio: {e}")), true);
    });
  }

  function parar() {
    if (estado.fuente) {
      try { estado.fuente.onended = null; estado.fuente.stop(); } catch (e) {}
      try { estado.fuente.disconnect(); } catch (e) {}
      estado.fuente = null;
    }
    estado.reproduciendo = false;
    var bp = $("btn-comp-play"), bs = $("btn-comp-stop"), ti = $("comp-tiempo");
    if (estado.comp) { if (bp) bp.disabled = false; }
    if (bs) bs.disabled = true;
    if (ti) ti.textContent = "";
  }

  function marcarTiempo() {
    if (!estado.reproduciendo) return;
    var ti = $("comp-tiempo");
    if (ti && estado.ctx && estado.comp) {
      var t = estado.ctx.currentTime - estado.t0;
      ti.textContent = t.toFixed(1) + " / " + (estado.comp.duracionReal || 0).toFixed(1) + " s";
    }
    setTimeout(marcarTiempo, 200);
  }

  /* ------------------------------------------------------------ salidas */
  /* Todo lo que necesita AUDIO (exportar, guardar, enviar) pasa por aquí:
     si todavía no se ha sintetizado, se sintetiza ahora. Antes había que
     pulsar «Reproducir» primero, y exportar WAV sin hacerlo se quedaba
     callando. */
  function asegurarBuffer() {
    if (estado.buffer) return Promise.resolve(estado.buffer);
    if (!estado.comp) {
      return Promise.reject(new Error(T("compositor.sinComposicion",
        null, "No hay composición generada.")));
    }
    var ctx = contextoAudio();
    if (!ctx) {
      return Promise.reject(new Error(T("compositor.sinAudio", null,
        "Este navegador no tiene Web Audio.")));
    }
    estado.generando = true;
    return C.renderizar(estado.comp).then(function (buf) {
      estado.generando = false;
      estado.buffer = buf;
      return buf;
    }, function (e) {
      estado.generando = false;
      throw e;
    });
  }

  /* Los cuatro destinos aceptan un buffer y un nombre EXPLÍCITOS: la
     síntesis local pasa su buffer y el generador de IA el suyo, y así cada
     botón actúa sobre el origen correcto. `nombre` lleva el rótulo, que en
     el caso de IA dice claramente de dónde viene. */
  function aEditor(buf, nombre) {
    buf = buf || estado.buffer;
    nombre = nombre || tituloComp();
    var EMUI = MDS.editorMusicalUI;
    if (!EMUI || typeof EMUI.anadirBufferAEditor !== "function") {
      avisoSalida(esc(T("compositor.sinEditor",
        "El Editor musical no está disponible en esta instalación.")), true);
      return;
    }
    avisoSalida(esc(T("compositor.preparando", "Sintetizando el audio…")), false);
    /* `buf || asegurarBuffer()`: el audio se sintetiza aquí si todavía no
       existía. Antes el manejador recibía el EVENTO del clic como `buf` y
       el editor rechazaba siempre el envío («no hay audio»). */
    Promise.resolve(buf || asegurarBuffer()).then(function (b) {
      return EMUI.anadirBufferAEditor(b, nombre, buf === estado.buffer
        ? "compositor" : "compositor_ia");
    }).then(function () {
      if (typeof window.navegar === "function") window.navegar("editor-musical");
      avisoSalida(esc(T("compositor.enviadoEditor",
        "Enviado al Editor musical como pista nueva.")), false);
    }).catch(function (e) {
      avisoSalida(esc(T("compositor.errorEnviar", { e: (e && e.message) || e },
        "No se ha podido enviar: {e}")), true);
    });
  }

  function tituloComp() {
    var p = estado.params || {};
    var base = String(p.titulo || T("compositor.sinTitulo", "Composición"));
    return base.slice(0, 48) || "Composición";
  }

  /* Añade la composición a la sesión de Multipista como UNA pista. */
  function aMultipista(buf, nombre) {
    buf = buf || estado.buffer;
    nombre = nombre || tituloComp();
    var M = MDS.multiplay;
    if (!M || typeof M.anyadirPista !== "function") {
      avisoSalida(esc(T("compositor.sinMultipista",
        "Multipista no está disponible en esta instalación.")), true);
      return;
    }
    avisoSalida(esc(T("compositor.preparando", "Sintetizando el audio…")), false);
    /* Igual que en aEditor: sin `asegurarBuffer()` el manejador recibía el
       EVENTO del clic y creaba una pista y un clip corruptos (duración
       undefined, buffer = evento). */
    Promise.resolve(buf || asegurarBuffer()).then(function (b) {
      if (!M.sesionActual) {
        var campo = $("multiplay-titulo");
        M.iniciarSesion((campo && campo.value.trim()) ||
          T("multiplay.sesionPorDefecto", "Sesión multipista"));
      }
      var pid = M.anyadirPista("", nombre, b.duration);
      if (!pid) throw new Error("no se pudo crear la pista");
      var cid = M.anyadirClip(pid, "", nombre, b.duration, 0);
      var pista = M.sesionActual.pistas.filter(function (x) { return x.id === pid; })[0];
      var clip = (pista && cid) ? pista.clips.filter(function (c) { return c.id === cid; })[0] : null;
      if (!clip) throw new Error(T("comp.noClip", "no se pudo crear el clip"));
      clip.buffer = b;
      clip.fin = b.duration;
      M.actualizarPistasUI();
      if (typeof window.navegar === "function") window.navegar("multipista");
      avisoSalida(esc(T("compositor.enviadoMultipista",
        "Añadido a la sesión de Multipista como pista nueva.")), false);
    }).catch(function (e) {
      avisoSalida(esc(T("compositor.errorEnviar", { e: (e && e.message) || e },
        "No se ha podido enviar: {e}")), true);
    });
  }

  /* Guarda el audio en «Mis músicas» (y en el proyecto si hay uno abierto),
     con el mismo criterio que el resto de la app: sin proyecto también
     funciona, y repetir no duplica. */
  function aMisMusicas(buf, nombre) {
    buf = buf || estado.buffer;
    nombre = nombre || tituloComp();
    var EX = MDS.motores && MDS.motores.exportacion;
    if (!EX || typeof EX.audioBufferAWav !== "function" ||
        !MDS.proyecto || typeof MDS.proyecto.audio.guardar !== "function") {
      avisoSalida(esc(T("compositor.sinAlmacen",
        "No hay almacén de audio disponible para guardar la composición.")), true);
      return;
    }
    avisoSalida(esc(T("compositor.preparando", "Sintetizando el audio…")), false);
    /* Con `asegurarBuffer()` guarda aunque no se haya reproducido antes;
       antes el EVENTO del clic llegaba aquí y el codificador WAV reventaba. */
    Promise.resolve(buf || asegurarBuffer()).then(function (b) {
      return guardarAudio(b, EX, nombre);
    }).catch(function (e) {
      avisoSalida(esc(T("compositor.errorGuardar", { e: (e && e.message) || e },
        "No se ha podido guardar: {e}")), true);
    });
  }

  function guardarAudio(buf, EX, nombre) {
    var dur = buf.duration;
    var proyecto = MDS.proyecto.actual;
    var existente = null;
    if (proyecto) {
      existente = (proyecto.musica.temas || []).filter(function (t) {
        return t && t.nombre === nombre &&
               Math.abs((t.duracion || 0) - dur) < 0.5;
      })[0];
    }
    if (!existente && MDS.mias) {
      existente = (MDS.mias.listar() || []).filter(function (r) {
        return r && r.nombre === nombre && r.duracion != null &&
               Math.abs(r.duracion - dur) < 0.5;
      })[0];
    }
    var tid = existente ? existente.id
      : "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var blob;
    try {
      /* Igual que en la exportación WAV: sin la cola de 1,4 s del render. */
      blob = new Blob([EX.audioBufferAWav(buf, dur)], { type: "audio/wav" });
    } catch (e) {
      avisoSalida(esc(T("compositor.errorWav", { e: (e && e.message) || e },
        "No se ha podido codificar el audio: {e}")), true);
      return Promise.resolve();
    }
    return MDS.proyecto.audio.guardar(tid, blob).then(function () {
      if (proyecto) {
        if (existente && existente.nombre) {
          existente.duracion = dur;
          existente.analisis = null;
          existente.datos = null;
        } else {
          proyecto.musica.temas.push({ id: tid, nombre: nombre, duracion: dur,
                                       analisis: null, datos: null });
        }
      }
      if (MDS.mias) MDS.mias.registrar({ id: tid, nombre: nombre, duracion: dur });
      if (typeof window.pintarTemas === "function") window.pintarTemas();
      if (typeof window.biblioPintarMias === "function") window.biblioPintarMias();
      if (EX.limpiarCache) EX.limpiarCache();
      avisoSalida(esc(T("compositor.guardadoMias",
        { n: nombre }, "Guardada en Mis músicas como «{n}».")), false);
    });
  }

  function descargar(blob, nombre) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click();
    /* El revoke inmediato deja descargas vacías (defecto ya conocido y
       documentado en midi-exporta): 60 s de margen. */
    setTimeout(function () {
      try { URL.revokeObjectURL(url); a.remove(); } catch (e) {}
    }, 60000);
  }

  /* Descarga fiable tras un trabajo asíncrono largo.
   *
   * El navegador solo permite una descarga automática mientras la
   * «activación de usuario» está viva, y esa activación MUERE en unos
   * segundos: sintetizar 2 minutos de audio tarda más, así que el
   * `a.click()` dentro del `.then()` llegaba tarde y el archivo salía
   * VACÍO (0 bytes, comprobado). Por eso: si la activación sigue viva se
   * descarga directa, y si no, se ofrece un ENLACE real en el propio aviso,
   * que es un clic del usuario y siempre funciona. */
  function descargarOEnlazar(blob, nombre, avisoTexto) {
    var activa = !!(navigator.userActivation && navigator.userActivation.isActive);
    var enlace = '<a href="' + URL.createObjectURL(blob) + '" download="' +
      esc(nombre) + '" class="mini">' + esc(nombre) + "</a>";
    if (activa) {
      descargar(blob, nombre);
      avisoSalida(avisoTexto, false);
    } else {
      avisoSalida(avisoTexto + " " + enlace +
        " <span class=\"ayuda\">" + esc(T("compositor.pulsaEnlace",
        "Pulsa el nombre del archivo para descargarlo.")) + "</span>", false);
    }
    /* El enlace del aviso vive 10 minutos; pasado eso, el blob se libera. */
    setTimeout(function () {
      try { URL.revokeObjectURL(enlace.match(/href="([^"]+)"/)[1]); } catch (e) {}
    }, 600000);
  }

  function exportarWav(buf, nombre) {
    buf = buf || estado.buffer;
    nombre = nombre || C.nombreArchivo(estado.params, "wav");
    var EX = MDS.motores && MDS.motores.exportacion;
    if (!EX || typeof EX.audioBufferAWav !== "function") {
      avisoSalida(esc(T("compositor.sinExport",
        "El exportador de audio no está disponible.")), true);
      return;
    }
    avisoSalida(esc(T("compositor.preparando", "Sintetizando el audio…")), false);
    /* Mismo camino que «Exportar MP3»: si el audio aún no existe se
       sintetiza ahora. Antes el EVENTO del clic ocupaba el hueco de `buf`,
       el codificador WAV reventaba y el botón no exportaba nunca. */
    Promise.resolve(buf || asegurarBuffer()).then(function (b) {
      /* El render lleva 1,4 s de cola de silencio para no cortar las sueltas:
         se recorta a la duración real de la composición, igual que hace ya
         «Exportar MP3». Sin esto el WAV duraba 1,4 s más que la música. */
      var real = (estado.comp && estado.comp.duracionReal) || b.duration;
      var ab = EX.audioBufferAWav(b, real);
      descargarOEnlazar(new Blob([ab], { type: "audio/wav" }), nombre,
        esc(T("compositor.wavListo",
          "WAV exportado: el audio sintetizado que se oye aquí.")));
    }).catch(function (e) {
      avisoSalida(esc(T("compositor.errorWav", { e: (e && e.message) || e },
        "No se ha podido codificar el audio: {e}")), true);
    });
  }

  function exportarMid() {
    if (!estado.comp) return;
    if (!MDS.mid || typeof MDS.mid.escribirMid !== "function") {
      avisoSalida(esc(T("compositor.sinMid",
        "El escritor MIDI no está disponible en esta instalación.")), true);
      return;
    }
    try {
      var smf = MDS.mid.escribirMid(C.midiDe(estado.comp));
      descargarOEnlazar(new Blob([smf], { type: "audio/midi" }),
        C.nombreArchivo(estado.params, "mid"),
        esc(T("compositor.midListo",
          "MIDI exportado: la secuencia de notas, editable en cualquier programa.")));
    } catch (e) {
      avisoSalida(esc(T("compositor.errorMid", { e: (e && e.message) || e },
        "No se ha podido escribir el MIDI: {e}")), true);
    }
  }

  function exportarMp3() {
    if (!estado.comp) return;
    var EX = MDS.motores && MDS.motores.exportacion;
    if (!EX || typeof EX.audioBufferAMp3 !== "function") {
      avisoSalida(esc(T("compositor.sinExport",
        "El exportador de audio no está disponible.")), true);
      return;
    }
    avisoSalida(esc(T("compositor.preparando", "Sintetizando el audio…")), false);
    asegurarBuffer().then(function (buf) {
      avisoSalida(esc(T("compositor.mp3Codificando", "Codificando MP3…")), false);
      /* audioBufferAMp3 es SÍNCRONA y devuelve un Blob: llamarle `.then`
         era un TypeError que dejaba «MP3 no disponible» siempre. */
      return Promise.resolve(EX.audioBufferAMp3(buf)).then(function (ab) {
        descargarOEnlazar(new Blob([ab], { type: "audio/mpeg" }),
          C.nombreArchivo(estado.params, "mp3"),
          esc(T("compositor.mp3Listo", "MP3 exportado.")));
      });
    }).catch(function (e) {
      avisoSalida(esc(T("compositor.mp3NoDisponible",
        { e: (e && e.message) || e },
        "MP3 no disponible ({e}); el WAV sí funciona."), true));
    });
  }

  /* ================================================================
     AUDIO GENERADO POR IA EXTERNA
     ================================================================
     Nada aquí se simula: el estado del generador lo dice el SERVIDOR
     (`/api/compositor/ia/estado`), y si no hay clave configurada el
     bloque lo cuenta y no hay botón que finja generar nada. El audio
     que entra por aquí va marcado como IA y NO se presenta nunca como
     secuencia editable: para editar notas está la síntesis local. */

  function avisoIA(html, esError) {
    var caja = $("comp-ia-estado");
    if (caja) caja.innerHTML = '<p class="' + (esError ? "aviso" : "ayuda") + '">' + html + "</p>";
  }

  function estadoIAAudio() {
    return fetch("api/compositor/ia/estado", { method: "GET" })
      .then(function (r) {
        if (r.status === 403) return { ok: false, soloAdmin: true };
        return r.json();
      }).catch(function () { return { ok: false, sinConexion: true }; });
  }

  function pintarEstadoIAAudio() {
    var nota = $("comp-ia-nota");
    if (!esAdmin()) {
      var b = $("btn-comp-ia-generar");
      if (b) b.disabled = true;
      if (nota) nota.innerHTML = esc(T("compositor.iaSoloAdmin",
        "La interpretación con IA es solo del administrador (es quien paga las claves). Se ha usado la interpretación local, que funciona igual sin conexión."));
      avisoIA(esc(T("compositor.iaSoloAdmin", "La interpretación con IA es solo del administrador (es quien paga las claves).")), false);
      return;
    }
    estadoIAAudio().then(function (e) {
      if (e && e.sinConexion) {
        avisoIA(esc(T("compositor.iaAudioSinConexion",
          "No se ha podido consultar el estado del generador (sin conexión con el servidor). La síntesis local sigue funcionando.")), true);
        return;
      }
      if (e && e.soloAdmin) {
        avisoIA(esc(T("compositor.iaSoloAdmin",
          "La interpretación con IA es solo del administrador (es quien paga las claves).")), true);
        return;
      }
      if (!e || !e.ok) {
        avisoIA(esc(T("compositor.iaAudioEstadoMal",
          "El servidor no ha podido decir el estado del generador de audio.")), true);
        return;
      }
      if (!e.configurado) {
        avisoIA('<b>' + esc(T("compositor.iaAudioNoConfig",
          "No configurado: no hay generador de audio activo en el servidor.")) + "</b> " +
          esc(e.motivo || ""), false);
        if (nota) nota.innerHTML = esc(T("compositor.iaAudioComoActivar",
          "Para activarlo hace falta una clave del generador guardada como «ia_audio.key» en el servidor. Mientras falte, este bloque no hace ninguna llamada y la síntesis local es el único camino."));
        return;
      }
      avisoIA(esc(T("compositor.iaAudioConfig",
        { m: e.modelo || "IA" },
        "Configurado: modelo «{m}». La duración se recorta a lo que admite el modelo.")), false);
      var btn = $("btn-comp-ia-generar");
      if (btn) btn.disabled = false;
    });
  }

  function generarAudioIA() {
    if (estado.iaGenerando) return;
    var desc = ($("inp-comp-ia-desc") || {}).value ||
               ($("txt-compositor") || {}).value || "";
    if (!desc.trim()) {
      avisoIA(esc(T("compositor.sinTexto", "Escribe primero qué música quieres.")), true);
      return;
    }
    var p = estado.params || C.porDefecto();
    var dur = (p.duracion || 120);
    var inten = (typeof p.intensidadBase === "number") ? p.intensidadBase : 0.6;
    /* La intensidad real de la pieza: si hay estructura, la media de sus
       secciones dice mejor lo que se pide que un valor suelto. */
    if (Array.isArray(p.estructura) && p.estructura.length) {
      var suma = 0;
      p.estructura.forEach(function (s) { suma += (s.intensidad || 0.6); });
      inten = suma / p.estructura.length;
    }
    estado.iaGenerando = true;
    var btn = $("btn-comp-ia-generar");
    if (btn) btn.disabled = true;
    avisoIA(esc(T("compositor.iaAudioTardando",
      "Generando audio en el servidor… puede tardar un rato.")), false);
    var control = ("AbortController" in window) ? new AbortController() : null;
    var reloj = setTimeout(function () {
      if (control) control.abort();
    }, 330000);
    fetch("api/compositor/ia/audio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ descripcion: desc.slice(0, 600),
                             duracion: dur, intensidad: inten }),
      signal: control ? control.signal : undefined
    }).then(function (r) {
      clearTimeout(reloj);
      estado.iaGenerando = false;
      if (btn) btn.disabled = false;
      if (r.status === 403) {
        avisoIA(esc(T("compositor.iaSoloAdmin",
          "La interpretación con IA es solo del administrador (es quien paga las claves).")), true);
        return null;
      }
      var tipo = (r.headers.get("Content-Type") || "").toLowerCase();
      if (tipo.indexOf("audio") >= 0 || tipo.indexOf("octet-stream") >= 0) {
        return r.arrayBuffer().then(function (ab) { return { audio: ab }; });
      }
      return r.json().then(function (j) { return { json: j }; });
    }).then(function (sal) {
      if (!sal) return;
      if (sal.json) {
        var j = sal.json;
        if (j.configurado === false) { pintarEstadoIAAudio(); return; }
        avisoIA(esc(T("compositor.iaAudioFallo", { e: j.error || "error" },
          "No se ha podido generar el audio: {e}")), true);
        return;
      }
      var ctx = contextoAudio();
      if (!ctx) { avisoIA(esc(T("compositor.sinAudio",
        "Este navegador no tiene Web Audio.")), true); return; }
      ctx.decodeAudioData(sal.audio).then(function (buf) {
        estado.bufferIA = buf;
        estado.bufferIAEsIA = true;
        /* El contenedor de los botones de IA arranca oculto (no hay audio
           todavía); al llegar el audio se muestra. Sin esto los botones de
           reproducir/enviar/descargar quedaban inalcanzables. */
        var cbot = $("comp-ia-botones");
        if (cbot) cbot.hidden = false;
        var bs = $("btn-comp-ia-stop"), bp = $("btn-comp-ia-play");
        if (bp) bp.disabled = false;
        if (bs) bs.disabled = true;
        ["btn-comp-ia-editor", "btn-comp-ia-multi", "btn-comp-ia-mias",
         "btn-comp-ia-descargar"].forEach(function (id) {
          var e2 = $(id); if (e2) e2.disabled = false;
        });
        avisoIA(esc(T("compositor.iaAudioLista",
          { d: buf.duration.toFixed(1), m: "IA" },
          "Audio de IA listo: {d} s. Generado por un modelo externo; NO es una secuencia editable como notas.")), false);
      }).catch(function (e2) {
        avisoIA(esc(T("compositor.iaAudioFallo", { e: (e2 && e2.message) || e2 },
          "No se ha podido generar el audio: {e}")), true);
      });
    }).catch(function (e) {
      clearTimeout(reloj);
      estado.iaGenerando = false;
      if (btn) btn.disabled = false;
      var fueTiempo = e && (e.name === "AbortError");
      avisoIA(esc(fueTiempo
        ? T("compositor.iaAudioTiempo",
            "El servidor no ha contestado a tiempo. Revisa la conexión y vuelve a intentarlo; no se ha gastado nada si el proveedor tampoco llegó a responder.")
        : T("compositor.iaAudioFallo", { e: (e && e.message) || e },
            "No se ha podido generar el audio: {e}")), true);
    });
  }

  /* Reproducir/parar el audio de IA, sin mezclarlo con el buffer local. */
  function reproducirIA() {
    var ctx = contextoAudio();
    if (!ctx || !estado.bufferIA || estado.fuenteIA) return;
    var src = ctx.createBufferSource();
    src.buffer = estado.bufferIA;
    src.connect(ctx.destination);
    src.onended = function () { if (estado.fuenteIA === src) pararIA(); };
    src.start(0);
    estado.fuenteIA = src;
    var bp = $("btn-comp-ia-play"), bs = $("btn-comp-ia-stop");
    if (bp) bp.disabled = true;
    if (bs) bs.disabled = false;
  }
  function pararIA() {
    if (estado.fuenteIA) {
      try { estado.fuenteIA.onended = null; estado.fuenteIA.stop(); } catch (e) {}
      try { estado.fuenteIA.disconnect(); } catch (e2) {}
      estado.fuenteIA = null;
    }
    var bp = $("btn-comp-ia-play"), bs = $("btn-comp-ia-stop");
    if (estado.bufferIA && bp) bp.disabled = false;
    if (bs) bs.disabled = true;
  }

  /* ================================================================ */

  function pintarCompositor() {
    if (!C) return;
    llenarSelects();
    if (!estado.params) estado.params = C.porDefecto();
    if (estado.comp) pintarEstructura(estado.comp);
    else pintarSecciones();
    /* El estado del generador de audio lo dice el SERVIDOR cada vez que se
       entra: si el administrador añade la clave, aparece sin recargar. */
    pintarEstadoIAAudio();
  }

  function iniciar() {
    if (!C || estado.iniciado) return;
    estado.iniciado = true;
    estado.params = C.porDefecto();

    var bi = $("btn-comp-inter");
    if (bi) bi.onclick = interpretar;
    var bl = $("btn-comp-limpiar");
    if (bl) bl.onclick = function () {
      var t = $("txt-compositor"); if (t) t.value = "";
      var c = $("comp-entendido"); if (c) c.innerHTML = "";
    };
    var bg = $("btn-comp-generar");
    if (bg) bg.onclick = function () {
      if (estado.generando) return;
      recordar();
      /* La semilla nueva solo se pide si el usuario no la ha tocado: así
         «Generar» dos veces seguidas no cambia la música por sorpresa. */
      var p = estado.params || C.porDefecto();
      var semEnPantalla = parseInt(($("inp-comp-semilla") || {}).value, 10);
      if (semEnPantalla === p.semilla) {
        var e = $("inp-comp-semilla");
        if (e) e.value = p.semilla = (p.semilla + 1) % 2147483647;
      }
      componerAhora();
    };
    var bp = $("btn-comp-play");
    if (bp) bp.onclick = reproducir;
    var bs = $("btn-comp-stop");
    if (bs) bs.onclick = parar;
    var bd = $("btn-comp-deshacer");
    if (bd) bd.onclick = deshacer;
    var be = $("btn-comp-editor");
    /* Envoltorios: los manejadores reciben el EVENTO del clic como primer
       argumento. `aEditor(buf, …)` lo tomaba por un AudioBuffer y el envío
       fallaba siempre (o creaba pistas corruptas en Multipista). */
    if (be) be.onclick = function () { aEditor(); };
    var bm = $("btn-comp-multi");
    if (bm) bm.onclick = function () { aMultipista(); };
    var bmu = $("btn-comp-mias");
    if (bmu) bmu.onclick = function () { aMisMusicas(); };
    var bw = $("btn-comp-wav");
    if (bw) bw.onclick = function () { exportarWav(); };
    var bmi = $("btn-comp-mid");
    if (bmi) bmi.onclick = exportarMid;
    var bmp = $("btn-comp-mp3");
    if (bmp) bmp.onclick = exportarMp3;
    /* --- IA: texto y audio --- */
    var bia = $("btn-comp-inter-ia");
    if (bia) bia.onclick = interpretarConIA;
    var bag = $("btn-comp-ia-generar");
    if (bag) bag.onclick = generarAudioIA;
    var bap = $("btn-comp-ia-play");
    if (bap) bap.onclick = reproducirIA;
    var bas = $("btn-comp-ia-stop");
    if (bas) bas.onclick = pararIA;
    var bae = $("btn-comp-ia-editor");
    if (bae) bae.onclick = function () {
      aEditor(estado.bufferIA,
              T("compositor.iaPrefijo", "Audio IA") + " — " + tituloComp());
    };
    var bam = $("btn-comp-ia-multi");
    if (bam) bam.onclick = function () {
      aMultipista(estado.bufferIA,
                  T("compositor.iaPrefijo", "Audio IA") + " — " + tituloComp());
    };
    var bami = $("btn-comp-ia-mias");
    if (bami) bami.onclick = function () {
      aMisMusicas(estado.bufferIA,
                  T("compositor.iaPrefijo", "Audio IA") + " — " + tituloComp());
    };
    var bad = $("btn-comp-ia-descargar");
    if (bad) bad.onclick = function () {
      if (!estado.bufferIA) return;
      var EXia = MDS.motores && MDS.motores.exportacion;
      if (!EXia || typeof EXia.audioBufferAWav !== "function") {
        avisoSalida(esc(T("compositor.sinExport",
          "El exportador de audio no está disponible.")), true);
        return;
      }
      /* Un AudioBuffer no es un Blob: `new Blob([buffer])` producía un
         archivo con «[object AudioBuffer]», no un WAV. Hay que codificarlo. */
      descargarOEnlazar(new Blob([EXia.audioBufferAWav(estado.bufferIA)], { type: "audio/wav" }),
        C.nombreArchivo({ titulo: tituloComp() }, "wav"),
        esc(T("compositor.iaAudioDescargado",
          "WAV del audio de IA listo para descargar.")));
    };

    engancharSecciones();
    pintarSecciones();
    pintarEstadoIAAudio();
  }

  window.pintarCompositor = pintarCompositor;
  window.compositorIniciar = iniciar;

  /* Acceso de LECTURA para las pruebas, igual que hace midi-ui: permite
     ejercitar la misma ruta que los botones sin duplicar el estado. No da
     acceso de escritura a nada. */
  window.compositorEstado = function () {
    return {
      hayComp: !!estado.comp,
      hayBuffer: !!estado.buffer,
      notas: estado.comp ? estado.comp.pistas.reduce(function (a, pi) {
        return a + pi.notas.length;
      }, 0) : 0,
      duracion: estado.comp ? estado.comp.duracionReal : 0,
      generando: estado.generando,
      bufferLen: estado.buffer ? estado.buffer.length : 0,
      bufferCanales: estado.buffer ? estado.buffer.numberOfChannels : 0
    };
  };
  window.compositorBuffer = function () { return estado.buffer || null; };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();
