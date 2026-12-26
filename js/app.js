/* MusicDetectStudio — Application (wiring).
 * Une secciones de la interfaz con los motores. Sin lógica de negocio:
 * todo lo reglamentario/determinista vive en js/motores/. */
window.MDS = window.MDS || {};

/* ---------------- Avisos en pantalla (sustituyen a alert/confirm) ----------------
 *
 * Decisión del usuario (docs/DIALOGOS-DECISIONES.md): los mensajes que antes
 * saltaban en ventanas del navegador pasan a un buzón en la propia pantalla.
 * Se usa donde la pantalla YA tiene uno; si no tiene, MDS.aviso lo crea junto
 * al control que lo provoca, para no inventar infraestructura nueva ni dejar
 * el mensaje en el sitio equivocado.
 *
 * No sustituye a las confirmaciones de acciones que borran datos: esas tienen
 * su propio cuadro (MDS.confirmar), porque un aviso que desaparece solo no es
 * suficiente para algo irreversible. */
(function () {
  var CONTENEDOR = "mds-aviso";
  var temporizador = null;
  // Buzones prestados: qué había escrito antes, para devolverlo al retirar.
  var prestados = {};

  function quitar() {
    var viejo = document.getElementById(CONTENEDOR);
    if (viejo && viejo.parentNode) viejo.parentNode.removeChild(viejo);
    // Si se escribió en un buzón de la pantalla, se restaura su contenido.
    for (var id in prestados) {
      if (!Object.prototype.hasOwnProperty.call(prestados, id)) continue;
      var el = document.getElementById(id);
      if (el) {
        el.className = prestados[id].clase;
        el.textContent = prestados[id].texto;
      }
    }
    prestados = {};
  }

  /* MDS.aviso(texto, {tipo: "error"|"ok", segundos: n}) -> undefined
   * Muestra el mensaje y lo retira solo. Si la pantalla tiene un buzón propio
   * (aviso, avisos o estado), se usa ese en lugar de crear uno nuevo. */
  function aviso(texto, opciones) {
    if (typeof texto !== "string" || !texto) return;
    opciones = opciones || {};
    quitar();
    var destino = null;
    var cand = ["aviso", "avisos", "estado", "editor-avisos",
                "biblioteca-avisos", "multiplay-aviso", "lista-proyectos-aviso"];
    for (var i = 0; i < cand.length && !destino; i++) {
      var el = document.getElementById(cand[i]);
      // Sólo si está visible en la pantalla actual.
      if (el && el.offsetParent !== null) destino = el;
    }
    var caja;
    if (destino) {
      // Se recuerda lo que había, para no pisarlo sin poder devolverlo.
      prestados[destino.id] = { clase: destino.className,
                                texto: destino.textContent };
      caja = destino;
    } else {
      caja = document.createElement("div");
      caja.id = CONTENEDOR;
      caja.setAttribute("role", "status");
      caja.style.cssText = "margin:8px 0;padding:8px 10px;border-radius:8px;" +
        "border:1px solid var(--borde,#333);background:var(--panel,#222);" +
        "font-size:13px";
      var ancla = document.querySelector(".seccion.activa") ||
                  document.body;
      ancla.insertBefore(caja, ancla.firstChild);
    }
    caja.className = "aviso" + (opciones.tipo === "error" ? " aviso-error" : "");
    caja.textContent = texto;
    if (temporizador) clearTimeout(temporizador);
    var espera = typeof opciones.segundos === "number" ? opciones.segundos : 6;
    temporizador = setTimeout(quitar, espera * 1000);
  }

  /* ---- Cuadro de borrado con copia de seguridad real ----
   *
   * Decisiones 1, 3, 4 y 9 (docs/DIALOGOS-DECISIONES.md): antes de borrar
   * algo irreversible se ofrece una COPIA DE SEGURIDAD de verdad —el fichero
   * se descarga de verdad—, y no se deja continuar sin ella. Un clic fuera no
   * cierra el cuadro: equivocarse en un borrado no debe ser tan fácil.
   */
  (function () {
    function confirmarBorrado(o) {
      o = o || {};
      var caja = document.createElement("div");
      caja.id = "mds-borrar";
      caja.setAttribute("role", "dialog");
      caja.setAttribute("aria-modal", "true");
      caja.style.cssText = "position:fixed;inset:0;z-index:9998;" +
        "display:flex;align-items:center;justify-content:center;" +
        "background:rgba(0,0,0,.6);padding:18px";
      var panel = document.createElement("div");
      panel.style.cssText = "max-width:470px;width:100%;" +
        "background:var(--panel,#1d2029);color:var(--texto,#eee);" +
        "border:1px solid var(--borde,#333);border-radius:12px;padding:18px";
      function parrafo(texto, clase) {
        var e = document.createElement("p");
        e.textContent = texto;
        if (clase) e.className = clase;
        e.style.cssText = "margin:0 0 10px";
        panel.appendChild(e);
        return e;
      }
      var h = document.createElement("h3");
      h.textContent = o.titulo || T("borrado.titulo", "¿Seguro?");
      h.style.cssText = "margin:0 0 10px";
      panel.appendChild(h);
      if (o.detalle) parrafo(o.detalle);
      if (o.advertencia) parrafo(o.advertencia, "aviso-error");
      var descargado = null;
      var fila = document.createElement("div");
      fila.className = "botones";
      fila.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:12px 0";
      var bSeg = document.createElement("button");
      bSeg.type = "button";
      bSeg.className = "primario mini";
      bSeg.textContent = T("borrado.descargarCopia",
        "Descargar copia de seguridad primero");
      var bSi = document.createElement("button");
      bSi.type = "button";
      bSi.className = "peligro mini";
      bSi.textContent = T("borrado.siBorrar", "Sí, borrar");
      var bNo = document.createElement("button");
      bNo.type = "button";
      bNo.className = "mini";
      bNo.textContent = T("borrado.cancelar", "Cancelar");
      fila.appendChild(bSeg); fila.appendChild(bSi); fila.appendChild(bNo);
      panel.appendChild(fila);
      var nota = document.createElement("p");
      nota.className = "ayuda";
      nota.style.cssText = "margin:0;font-size:13px";
      nota.textContent = T("borrado.nota",
        "Descarga la copia antes de borrar: lo borrado no se recupera.");
      panel.appendChild(nota);
      caja.appendChild(panel);
      caja.addEventListener("click", function (ev) { ev.stopPropagation(); });
      document.body.appendChild(caja);
      bSeg.focus();

      function cerrar() {
        if (caja.parentNode) caja.parentNode.removeChild(caja);
      }
      bNo.onclick = cerrar;

      /* alDescargar puede devolver un nombre o una promesa (el audio está en
         IndexedDB y hay que leerlo antes de descargarlo). En los dos casos el
         borrado sólo se autoriza si la copia quedó de verdad. */
      function evaluar(resultado) {
        if (resultado) {
          descargado = String(resultado);
          bSeg.textContent = T("borrado.copiaLista",
            "Copia guardada: {f}", { f: descargado });
          nota.textContent = T("borrado.notaOk",
            "Copia descargada. Ya puedes borrar sin perderlo.");
        } else {
          bSeg.disabled = false;
          bSeg.textContent = T("borrado.descargarOtra",
            "Reintentar la copia de seguridad");
          nota.textContent = T("borrado.notaFallo",
            "No se pudo descargar la copia. No borres hasta tenerla.");
        }
      }
      bSeg.onclick = function () {
        bSeg.disabled = true;
        var resultado;
        try {
          resultado = o.alDescargar ? o.alDescargar() : null;
        } catch (e) {
          resultado = null;
        }
        if (resultado && typeof resultado.then === "function") {
          nota.textContent = T("borrado.preparando",
            "Preparando la copia de seguridad…");
          resultado.then(evaluar, function () { evaluar(null); });
          return;
        }
        evaluar(resultado);
      };
      bSi.onclick = function () {
        if (!descargado) {
          nota.textContent = T("borrado.faltaCopia",
            "Descarga primero la copia de seguridad. Si no quieres copia, " +
            "cancela y bórralo más tarde.");
          bSi.disabled = true;
          setTimeout(function () { bSi.disabled = false; }, 1200);
          return;
        }
        cerrar();
        if (o.alBorrar) o.alBorrar();
      };
    }
    window.MDS.confirmarBorrado = confirmarBorrado;
  })();

  /* ---------------------------------------------------------------------
     Incidencia 5 — RETIRAR UNA PISTA (defecto preexistente, reproducido
     también en producción v13.6.1; no es una regresión del rediseño v15).

     El cuadro de antes tenía tres botones pero un solo camino: «Descargar
     copia de seguridad primero» → «Sí, borrar», y «Sí, borrar» no hacía nada
     hasta que la copia se hubiera descargado. Es decir: OBLIGABA a guardar
     antes de retirar, y el usuario que aceptaba se quedaba sin saber si la
     pista se había retirado o no (seguía en la lista).

     Aquí se hace UNA pregunta, con tres salidas claras y honestas:

       «Sí»       → guarda la copia en el disco. Si la copia no queda guardada
                    (falla la lectura del audio, se cancela la descarga…), la
                    pista NO se retira: no se pierde lo que no se ha podido
                    rescatar.
       «No»       → retira la pista sin copia adicional. El archivo original
                    del usuario no se toca, ni se mueve ni se sobrescribe.
       «Cancelar» → no se guarda ni se retira nada.

     `o.alGuardar()` devuelve el nombre del fichero guardado (o una promesa que
     lo resuelva). Si devuelve algo vacío o falla, se trata como fallo.
     `o.alQuitar()` retira la pista y refresca la interfaz.
     --------------------------------------------------------------------- */
  (function () {
    function confirmarRetirar(o) {
      o = o || {};
      var caja = document.createElement("div");
      caja.id = "mds-retirar";
      caja.setAttribute("role", "dialog");
      caja.setAttribute("aria-modal", "true");
      caja.style.cssText = "position:fixed;inset:0;z-index:9998;" +
        "display:flex;align-items:center;justify-content:center;" +
        "background:rgba(0,0,0,.6);padding:18px";
      var panel = document.createElement("div");
      panel.style.cssText = "max-width:470px;width:100%;" +
        "background:var(--panel,#1d2029);color:var(--texto,#eee);" +
        "border:1px solid var(--borde,#333);border-radius:12px;padding:18px";
      var h = document.createElement("h3");
      h.textContent = o.titulo || T("retirar.pregunta",
        "¿Quieres guardar una copia de esta pista en el disco antes de " +
        "quitarla del proyecto?");
      h.style.cssText = "margin:0 0 10px";
      panel.appendChild(h);
      function parrafo(texto, clase) {
        var e = document.createElement("p");
        e.textContent = texto;
        if (clase) e.className = clase;
        e.style.cssText = "margin:0 0 10px";
        panel.appendChild(e);
        return e;
      }
      if (o.detalle) parrafo(o.detalle);
      parrafo(T("retirar.originalIntacto",
        "El archivo original de tu equipo no se modifica en ningún caso."),
        "ayuda");
      var nota = document.createElement("p");
      nota.className = "ayuda";
      nota.style.cssText = "margin:12px 0 0;font-size:13px";
      nota.textContent = T("retirar.explicacion",
        "«Sí» descarga la copia y luego la quita. «No» la quita sin copia " +
        "adicional. «Cancelar» la deja como está.");
      panel.appendChild(nota);

      var fila = document.createElement("div");
      fila.className = "botones";
      fila.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:12px 0";
      var bSi = document.createElement("button");
      bSi.type = "button";
      bSi.className = "primario mini";
      bSi.textContent = T("retirar.si", "Sí, guardar copia y quitar");
      var bNo = document.createElement("button");
      bNo.type = "button";
      bNo.className = "peligro mini";
      bNo.textContent = T("retirar.no", "No, quitar sin copia");
      var bCancelar = document.createElement("button");
      bCancelar.type = "button";
      bCancelar.className = "mini";
      bCancelar.textContent = T("retirar.cancelar", "Cancelar");
      fila.appendChild(bSi); fila.appendChild(bNo); fila.appendChild(bCancelar);
      panel.appendChild(fila);

      caja.appendChild(panel);
      caja.addEventListener("click", function (ev) { ev.stopPropagation(); });
      document.body.appendChild(caja);
      bSi.focus();

      function cerrar() {
        if (caja.parentNode) caja.parentNode.removeChild(caja);
      }
      /* Guardar la copia y comprobar que quedó. Devuelve true solo si hay
         fichero; en ese caso se retira la pista. */
      function guardarYQuitar() {
        bSi.disabled = true; bNo.disabled = true;
        nota.textContent = T("retirar.guardando", "Guardando la copia en el disco…");
        var res;
        try {
          res = o.alGuardar ? o.alGuardar() : null;
        } catch (e) {
          res = null;
        }
        function listo(nombre) {
          if (nombre) {
            cerrar();
            if (o.alQuitar) o.alQuitar(nombre);
          } else {
            bSi.disabled = false; bNo.disabled = false;
            nota.textContent = T("retirar.falloCopia",
              "No se pudo guardar la copia. La pista sigue en SkateDS: " +
              "inténtalo otra vez o cancela.");
          }
        }
        if (res && typeof res.then === "function") res.then(listo, function () { listo(null); });
        else listo(res || null);
      }
      bSi.onclick = guardarYQuitar;
      bNo.onclick = function () {
        cerrar();
        if (o.alQuitar) o.alQuitar(null);
      };
      bCancelar.onclick = cerrar;
      /* Escape: igual que Cancelar. */
      caja.setAttribute("tabindex", "-1");
      caja.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") { ev.stopPropagation(); cerrar(); }
      });
      window.addEventListener("keydown", function tecla(ev) {
        if (ev.key === "Escape") {
          window.removeEventListener("keydown", tecla);
          cerrar();
        }
      });
    }
    window.MDS.confirmarRetirar = confirmarRetirar;
  })();

  /* ---- Precondiciones: explicar AL LADO, no after the fact ----
   *
   * Decisiones 16 a 25: si una acción no se puede hacer porque falta un paso
   * previo (no hay proyecto, no hay tema elegido), lo mejor es decirlo en el
   * sitio donde se iba a pinchar, no dejar pinchar y saltar después. Aquí se
   * marca el control con una explicación breve; el mensaje antiguo
   * (`alert`) desaparece.
   */
  (function () {
    function haceFalta(texto, control) {
      var caja;
      if (control) {
        caja = document.createElement("span");
        caja.className = "aviso falta-paso";
        caja.style.cssText = "display:block;font-size:13px;margin:6px 0";
        caja.setAttribute("role", "status");
        if (control.parentNode) {
          control.parentNode.insertBefore(caja, control.nextSibling);
        } else {
          document.body.appendChild(caja);
        }
      } else {
        caja = document.getElementById("mds-falta-paso") ||
               document.createElement("div");
        caja.id = "mds-falta-paso";
        if (!caja.parentNode) document.body.appendChild(caja);
      }
      caja.textContent = texto;
      return caja;
    }
    window.MDS.haceFalta = haceFalta;
  })();

  /* ---- Cuadro de confirmación genérico (no destructivo) ----
   * Para decisiones como desvincular un método de acceso (caso 10) o
   * compartir un proyecto (caso 8): hacen falta dos botones y ver el texto
   * entero, pero no es un borrado. Se cierra con «Cancelar» o con Escape. */
  (function () {
    function confirmar(o) {
      o = o || {};
      var caja = document.createElement("div");
      caja.id = "mds-confirmar";
      caja.setAttribute("role", "dialog");
      caja.setAttribute("aria-modal", "true");
      caja.style.cssText = "position:fixed;inset:0;z-index:9997;" +
        "display:flex;align-items:center;justify-content:center;" +
        "background:rgba(0,0,0,.6);padding:18px";
      var panel = document.createElement("div");
      panel.style.cssText = "max-width:470px;width:100%;" +
        "background:var(--panel,#1d2029);color:var(--texto,#eee);" +
        "border:1px solid var(--borde,#333);border-radius:12px;padding:18px";
      var h = document.createElement("h3");
      h.textContent = o.titulo || "";
      h.style.cssText = "margin:0 0 10px";
      panel.appendChild(h);
      (o.lineas || []).forEach(function (texto, i) {
        var p = document.createElement("p");
        p.textContent = texto;
        p.style.cssText = "margin:0 0 " + (i === o.lineas.length - 1 ? "12px" : "6px");
        panel.appendChild(p);
      });
      var fila = document.createElement("div");
      fila.className = "botones";
      fila.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
      var bSi = document.createElement("button");
      bSi.type = "button";
      bSi.className = "primario mini";
      bSi.textContent = o.aceptar || T("comun.aceptar", "Aceptar");
      var bNo = document.createElement("button");
      bNo.type = "button";
      bNo.className = "mini";
      bNo.textContent = o.cancelar || T("comun.cancelar", "Cancelar");
      fila.appendChild(bSi); fila.appendChild(bNo);
      panel.appendChild(fila);
      caja.appendChild(panel);
      document.body.appendChild(caja);
      bSi.focus();
      function cerrar() { if (caja.parentNode) caja.parentNode.removeChild(caja); }
      bNo.onclick = cerrar;
      bSi.onclick = function () { cerrar(); if (o.alAceptar) o.alAceptar(); };
      /* Cancelar también es una respuesta: quien llama puede necesitar
         reaccionar (soltar un cerrojo, devolver un estado). Los cuadros que
         no pasan `alCancelar` se quedan como estaban: sólo se cierran. */
      function cancelar() { cerrar(); if (o.alCancelar) o.alCancelar(); }
      bNo.onclick = cancelar;
      /* Escape cancela: es lo que la gente espera de un cuadro. */
      document.addEventListener("keydown", function (ev) {
        if (ev && ev.key === "Escape") cancelar();
      });
      window.MDS.avisoQuitar();
    }
    window.MDS.confirmar = confirmar;
  })();

  window.MDS.aviso = aviso;
  window.MDS.avisoQuitar = quitar;
})();


(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    // Auditoría 2026-12-21: también comillas — esc() se usa dentro de
    // atributos (value="…", data-id="…") y sin escaparlas un nombre con
    // comillas rompía el atributo (XSS almacenado vía nombres de fuente/
    // fichero). roles.js ya escapaba las comillas; aquí faltaban.
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function txt(s) { return MDS.motores.adaptacion.segundosATexto(s); }

  var ICONO = {
    ok: "✅", ajuste: "⚠️", no_cumple: "❌", pendiente: "🕓",
    no_aplica: "ℹ️", sin_reglamento: "🕓",
    confirmado: "✅", pendiente_confirmacion: "🕓",
    solo_maximo: "🕓", delegado: "🕓"
  };
  var RESUMEN_ICONO = {
    compatible: "✅", adaptable: "⚠️", no_compatible: "❌", pendiente: "🕓"
  };
  /* Los estados son palabras NUESTRAS («confirmado», «pendiente»), no texto
   * del reglamento, así que se traducen. Antes salían en español dentro de
   * tablas que ya estaban en catalán, y se notaba a simple vista. */
  var ESTADO_TRAD = {
    confirmado: "estado.confirmado",
    pendiente: "estado.pendiente",
    pendiente_confirmacion: "estado.pendienteConfirmacion",
    no_aplica: "estado.noAplica",
    sin_reglamento: "estado.sinReglamento",
    ok: "estado.ok",
    ajuste: "estado.ajuste",
    no_cumple: "estado.noCumple",
    solo_maximo: "estado.soloMaximo",
    delegado: "estado.delegado",
    oficial_publicado: "estado.oficialPublicado",
    datos_pendientes: "estado.datosPendientes",
    /* Fase 8: identificadores que muestra la tabla de Análisis
     * (compás del reloj). Solo presentación: el valor interno no cambia. */
    estimado: "estado.estimado",
    sin_motor: "estado.sinMotor",
    sin_pulso: "estado.sinPulso",
    pocos_pulsos: "estado.pocosPulsos",
    indeterminado: "estado.indeterminado",
    compatible: "resumen.compatible",
    adaptable: "resumen.adaptable",
    no_compatible: "resumen.noCompatible"
  };
  function nombreEstado(n) {
    var clave = ESTADO_TRAD[n];
    if (clave && window.T) return T(clave);
    return String(n);
  }

  /* ===================================================================
   * BIBLIOTECA
   *
   * Qué es y qué no es, en una frase: es una puerta a música que está en
   * fuentes de fuera, no una copia de esa música.
   *
   * - «Biblioteca externa» guarda REFERENCIAS: de qué fuente viene cada
   *   pieza, cuál es su dirección y los metadatos que la fuente dé.
   * - «Mis músicas» son archivos que ha traído la persona, en su navegador.
   *
   * MDS no verifica derechos. No dice que una música sea libre ni que no lo
   * sea: no lo sabe. Lo que la fuente declara se copia tal cual, con su
   * atribución; si no declara nada, se dice que no hay información. Y en
   * NINGÚN caso se impide usar una música por eso: la procedencia se enseña,
   * no es una puerta.
   *
   * Y lo que NO existe aquí, en ningún sitio: una descarga automática. Ni al
   * abrir la pestaña, ni al buscar, ni al usar una canción en un proyecto.
   * Descargar es un botón aparte, con un aviso y una confirmación.
   * =================================================================== */

  var BIB = {
    config: null,          /* lo que guardó el administrador */
    fuentes: [],           /* el registro normalizado */
    /* Fuentes quitadas en la caja y todavía no mandadas al servidor. Se
     * mandan aparte en el guardado: lo que no se manda, no se borra. */
    quitar: [],
    vista: "externa",
    inventario: null,      /* el catálogo de la última consulta */
    consulta: null,        /* {fecha, estado, codigo} */
    filtro: "",
    pendientes: [],        /* piezas de la página anterior, para el diff */
    /* Carpetas de la última consulta (lo que se puede entrar) y por qué
     * carpetas se ha llegado hasta aquí. Raíz = ruta vacía. */
    carpetas: [],
    ruta: [],
    /* Árbol: qué carpetas están desplegadas ahora mismo. La clave es el id de
       carpeta y la raíz es la cadena vacía. Un nivel se pide al desplegarlo,
       no antes, para no leer 400 carpetas de una biblioteca entera. */
    abiertos: {},
    /* Canciones marcadas para añadirlas juntas a Música. Son clave, no
       posición: así la selección sobrevive a repintar el árbol y vale
       aunque estén en carpetas distintas. */
    selMusica: [],
    /* Lo que el usuario ha marcado para el snapshot. */
    seleccionados: []
  };

  function bibMotores() {
    return {
      F: MDS.motores.fuentes,
      B: MDS.motores.biblioteca
    };
  }

  function bibFuente(id) {
    return BIB.fuentes.filter(function (f) { return f.id === id; })[0] || null;
  }

  function bibFuenteActiva() {
    /* Lo que marque el desplegable de «Fuente», que es donde se escoge cuál de
     * las externas se consulta. Sin selección válida, la primera externa
     * configurada. «Mis músicas» no cuenta: no es externa. */
    var sel = $("biblio-fuente-sel");
    if (sel && sel.value) {
      var elegida = bibFuente(sel.value);
      if (elegida && elegida.id !== "local") return elegida;
    }
    var lista = BIB.fuentes.filter(function (f) {
      return f.configurada && f.id !== "local";
    });
    if (lista.length) return lista[0];
    /* Si no hay ninguna configurada, se enseña la de Google Drive para que se
     * vea que existe y se pueda configurar. */
    return bibFuente("gdrive") || BIB.fuentes[0] || null;
  }

  /* ------------------------------------------------------------------
   * Cargar la configuración
   * ------------------------------------------------------------------ */
  function biblioCargarConfig(forzar) {
    var M = bibMotores();
    if (BIB.config && !forzar) {
      BIB.fuentes = M.F.fusionar(BIB.config);
      return Promise.resolve(BIB.fuentes);
    }
    return fetch("api/biblioteca/config", { credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        BIB.config = (j && j.ok) ? { fuentes: j.fuentes } : null;
        BIB.fuentes = M.F.fusionar(BIB.config);
        return BIB.fuentes;
      })
      .catch(function () {
        /* Sin servidor no hay biblioteca externa, y se dice. El resto de la app
         * no se entera: esto es una captura de red con un mensaje. */
        BIB.config = null;
        BIB.fuentes = M.F.fusionar(null);
        return BIB.fuentes;
      });
  }

  /* ------------------------------------------------------------------
   * Pintar
   * ------------------------------------------------------------------ */
  function pintarBiblioteca() {
    var M = bibMotores();
    if (!M.F || !M.B) return;
    return biblioCargarConfig().then(function () {
      pintarFuentes();
      biblioPintarVista();
      var esAdmin = MDS.roles && MDS.roles.esAdmin();
      var caja = $("biblio-config-caja");
      if (caja) caja.hidden = !esAdmin;
      if (esAdmin) biblioPintarConfig();
      biblioPintarSelector();
      var btnImportar = $("biblio-importar");
      if (btnImportar) btnImportar.hidden = !esAdmin && false;
    });
  }

  function pintarFuentes() {
    var cont = $("biblioteca-fuentes");
    if (!cont) return;
    var M = bibMotores();
    var html = "";
    BIB.fuentes.forEach(function (f) {
      var clase = f.estado || "NO_CONFIGURADA";
      html += '<span class="biblio-fuente">' +
        "<strong>" + esc(f.nombre) + "</strong>" +
        '<span class="estado ' + esc(clase) + '">' + esc(bibEstadoTexto(f)) + "</span>" +
        '<span class="ayuda">' + esc(f.aporta === "audio" ? T("biblioteca.aportaAudio", "audio")
            : (f.aporta === "ambos" ? T("biblioteca.aportaAmbos", "audio y catálogo")
                                    : T("biblioteca.aportaCatalogo", "catálogo"))) + "</span>" +
        "</span>";
    });
    cont.innerHTML = html;
    var avisos = $("biblioteca-avisos");
    if (avisos) {
      var lista = [];
      BIB.fuentes.forEach(function (f) {
        M.F.avisos(f).forEach(function (a) { lista.push(a); });
      });
      avisos.innerHTML = lista.length
        ? lista.map(function (a) {
            return '<p class="' + (a.nivel === "aviso" ? "aviso" : "ayuda") + '">' +
                   esc(a.texto) + "</p>";
          }).join("")
        : "";
    }
  }

  /* ------------------------------------------------------------------
   * Caja de configuración: UNA FILA por fuente externa.
   *
   * El servidor ya guarda un registro por id y `fusionar` ya conserva las que
   * el administrador añada, así que aquí solo se pinta lo que hay y se leen
   * las filas al guardar. No se crea ningún estado aparte: la lista que se
   * pinta sale de `BIB.fuentes`, que es la misma que ve el resto de la app.
   * ---------------------------------------------------------------- */
  function biblioPintarConfig() {
    var cont = $("biblio-config-lista");
    if (!cont) return;
    var M = bibMotores();
    if (!M.F) return;
    var filas = M.F.externas(BIB.fuentes || []);
    var html = "";
    filas.forEach(function (f) {
      var fija = M.F.esPorDefecto(f.id);
      var esManifest = f.tipo === "http_manifiesto";
      html += '<div class="editor-panel-fila biblio-config-fila" data-id="' + esc(f.id) + '">' +
        '<label>' + esc(T("biblioteca.fuenteNombre", "Nombre")) +
        '<input type="text" data-campo="nombre" value="' + esc(f.nombre || "") +
        '" placeholder="' + esc(T("biblioteca.fuenteNombrePh", "Mi fuente")) + '"></label>' +
        (fija
          ? '<span class="tipo-fija">' + esc(esManifest
                ? T("biblioteca.tipoManifiesto", "Manifiesto web (JSON)")
                : T("biblioteca.tipoDrive", "Carpeta de Google Drive")) + '</span>'
          : '<label>' + esc(T("biblioteca.fuenteTipo", "Tipo")) +
            '<select data-campo="tipo">' +
            '<option value="gdrive_publico"' + (esManifest ? "" : " selected") + '>' +
            esc(T("biblioteca.tipoDrive", "Carpeta de Google Drive")) + '</option>' +
            '<option value="http_manifiesto"' + (esManifest ? " selected" : "") + '>' +
            esc(T("biblioteca.tipoManifiesto", "Manifiesto web (JSON)")) + '</option>' +
            '</select></label>') +
        '<label>' + esc(T("biblioteca.fuenteUrl", "Dirección")) +
        '<input type="url" data-campo="url" value="' + esc(f.url || "") +
        '" placeholder="https://drive.google.com/drive/folders/…"></label>' +
        /* Aviso en vivo: si la dirección no es del tipo elegido, se dice
         * aquí y ahora. Antes había que guardar y luego ir a la Biblioteca
         * para descubrir que la fuente salía «Sin configurar», sin más
         * explicación. */
        '<span class="biblio-config-aviso" data-aviso="' + esc(f.id) + '"></span>' +
        /* También en las que trae el código: «la primera fuente que cargo no
         * me deja eliminarla». Quitar no rompe la estructura (la pone el
         * código), solo hace que la fila deje de aparecer. */
        '<button type="button" class="quitar" data-quitar="' + esc(f.id) +
        '">' + esc(T("biblioteca.quitarFuente", "Quitar")) + '</button>' +
        '</div>';
    });
    cont.innerHTML = html;
    /* Los avisos se revisan aquí y no solo al conectar el manejador: el
     * listeners puede haberse conectado en una llamada anterior, con la lista
     * todavía vacía, y entonces las filas nuevas se quedaba sin revisar. */
    if (cont.dataset.avisosConectados === "1") {
      Array.prototype.forEach.call(cont.querySelectorAll(".biblio-config-fila"),
                                   biblioConfigAvisoFila);
    }
  }

  /* El desplegable de «Fuente»: con todas las externas, para escoger cuál se
   * consulta. Se repinta al cargar, al guardar y al añadir o quitar. */
  function biblioPintarSelector() {
    var sel = $("biblio-fuente-sel");
    if (!sel) return;
    var M = bibMotores();
    if (!M.F) return;
    var filas = M.F.externas(BIB.fuentes || []);
    var antes = sel.value;
    sel.innerHTML = filas.map(function (f) {
      return '<option value="' + esc(f.id) + '">' + esc(f.nombre || f.id) +
             (f.configurada ? "" : " · " +
              esc(T("biblioteca.estadoNoConfigurada", "Sin configurar"))) +
             '</option>';
    }).join("");
    if (antes && filas.some(function (f) { return f.id === antes; })) sel.value = antes;
  }

  /* Lo que hay ahora mismo en las filas de la caja, mezclado con lo que ya
   * estaba guardado (los campos que no se ven: estado, fechas, notas). */
  function biblioConfigLeerFilas() {
    var cont = $("biblio-config-lista");
    var M = bibMotores();
    if (!cont || !M.F) return [];
    var previas = BIB.fuentes || [];
    var salida = [];
    [].slice.call(cont.querySelectorAll(".biblio-config-fila")).forEach(function (fila) {
      var id = fila.getAttribute("data-id");
      if (!id) return;
      var base = previas.filter(function (f) { return f.id === id; })[0] || { id: id };
      var campo = function (n) {
        var e = fila.querySelector('[data-campo="' + n + '"]');
        return e ? e.value : null;
      };
      var nombre = campo("nombre");
      var url = campo("url");
      var tipo = campo("tipo");
      salida.push({
        id: id,
        nombre: nombre === null ? (base.nombre || "") : nombre,
        url: url === null ? (base.url || "") : url,
        tipo: tipo === null ? (base.tipo || "gdrive_publico") : tipo,
        activa: base.activa === undefined ? true : base.activa,
        estado: base.estado,
        ultima_comprobacion: base.ultima_comprobacion,
        ultimo_error: base.ultimo_error,
        elementos: base.elementos,
        nota: base.nota,
        aporta: base.aporta
      });
    });
    return salida;
  }

  /* Aviso de que hay filas tocadas que todavía no se han mandado al servidor.
   * Nada se guarda solo: decirlo es mejor que dejarlo implícito. */
  function biblioConfigPendiente() {
    var est = $("biblio-config-estado");
    if (est) {
      est.textContent = T("biblioteca.configSinGuardar",
                           "Cambios sin guardar. Pulsa «Guardar».");
    }
  }

  function bibEstadoTexto(f) {
    var M = bibMotores();
    var e = M.F.ESTADOS[f.estado];
    var t = e ? e.nota : f.estado;
    var claves = {
      NO_CONFIGURADA: "biblioteca.estadoNoConfigurada",
      DIRECCION_INCOMPATIBLE: "biblioteca.estadoDireccionIncompatible",
      DISPONIBLE: "biblioteca.estadoDisponible",
      NO_DISPONIBLE: "biblioteca.estadoNoDisponible",
      RESTRINGIDA: "biblioteca.estadoRestringida",
      CONTENIDO_CAMBIADO: "biblioteca.estadoCambiado",
      NO_VERIFICADA: "biblioteca.estadoNoVerificada",
      ERROR: "biblioteca.estadoError"
    };
    var k = claves[f.estado];
    return k ? T(k, t) : t;
  }

  /* El texto de la línea de estado de la Biblioteca («77 pieza(s) · …»).
   *
   * Se RECONSTRUYE aquí cada vez desde los datos crudos de `BIB.consulta`
   * (estado, número de piezas, error), y no se guarda ya traducido: esta
   * línea se vuelve a pintar al cambiar de idioma y al entrar otra vez en la
   * sección, y con el texto escrito en la consulta se quedaba en el idioma
   * anterior o enseñaba el identificador interno del estado
   * (CONTENIDO_CAMBIADO), que no lo entiende nadie. */
  function bibEstadoConsulta() {
    var c = BIB.consulta;
    if (!c) return T("biblioteca.sinConsultar", "Sin consultar");
    if (c.estado === "ERROR" && c.error) {
      return T("biblioteca.errorConsulta", { err: c.error },
               "Error al consultar: {err}");
    }
    var estado = bibEstadoTexto({ estado: c.estado });
    return (typeof c.n === "number")
      ? T("biblioteca.consultado", { n: c.n, estado: estado },
          "{n} pieza(s) · {estado}")
      : estado;
  }

  function biblioPintarVista() {
    var ext = $("biblio-vista-externa");
    var mias = $("biblio-vista-mias");
    if (ext) ext.hidden = (BIB.vista !== "externa");
    if (mias) mias.hidden = (BIB.vista !== "mias");
    document.querySelectorAll("[data-biblio-vista]").forEach(function (b) {
      var act = b.getAttribute("data-biblio-vista") === BIB.vista;
      b.classList.toggle("activa", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    if (BIB.vista === "externa") biblioPintarInventario();
    else biblioPintarMias();
  }

  /* Las tres cosas de la procedencia, y solo tres. */
  function bibProcedenciaHTML(prov) {
    if (!prov) return "";
    var M = bibMotores();
    var declarada = prov.estado_licencia === M.B.JURIDICO.DECLARADA_POR_FUENTE.id;
    var h = '<div class="biblio-prov">';
    h += '<span class="etiqueta">' + esc(T("biblioteca.provFuente", "Fuente")) + ": " +
         esc(prov.fuente_nombre || prov.fuente_id || "—") + "</span>";
    h += '<span class="etiqueta">' + esc(T("biblioteca.provAcceso", "Acceso")) + ": " +
         esc(bibEstadoTexto({ estado: prov.acceso_fuente })) + "</span>";
    if (declarada) {
      h += '<span class="etiqueta licencia">' +
           esc(T("biblioteca.provDeclara", "La fuente declara")) + ": " +
           esc(prov.licencia) +
           (prov.declarada_por ? " (" + esc(T("biblioteca.provSegun", "según")) + " " +
             esc(prov.declarada_por) + ")" : "") + "</span>";
    } else {
      h += '<span class="etiqueta">' +
           esc(T("biblioteca.provSinInfo", "Sin información indicada")) + "</span>";
    }
    /* Esto se dice SIEMPRE, porque es lo que evita que alguien lea lo de
     * arriba como una garantía. */
    h += '<span class="etiqueta">' +
         esc(T("biblioteca.provNoVerifica", "SkateDS no lo verifica")) + "</span>";
    h += "</div>";
    return h;
  }

  /* ------------------------------------------------------------------
   * El ÁRBOL de la biblioteca
   *
   * Una fuente de carpetas (Drive y compañía) tiene subcarpetas, y antes solo
   * se veía un nivel: se entraba en una carpeta, la anterior desaparecía y no
   * se sabía dónde se estaba salvo por el nombre en mayúsculas. Para volver
   * había que pulsar «Volver atrás» tantas veces como carpetas de profundidad.
   *
   * Ahora el camino entero se ve a la vez: cada nivel que se ha leído tiene su
   * fila con su flechita, y el que está abierto enseña lo que contiene. Los
   * niveles se piden al ABRIRLOS, no al entrar: así una biblioteca con 400
   * carpetas no se lee entera, y al volver a un nivel ya leído no se vuelve a
   * pedir nada.
   *
   * No se inventa estructura: las carpetas son las que la fuente ha devuelto.
   * ------------------------------------------------------------------ */
  function bibMigas() {
    var M = bibMotores();
    if (!M.B || !M.B.arbol) return "";
    /* La decisión de qué se enseña y en qué orden la toma el módulo, que es
     * donde está probada; aquí solo se pinta. */
    var nodos = M.B.arbol(BIB.niveles, BIB.ruta || []);
    if (!nodos.length) return "";
    var h = "<li class='ayuda'>" +
      esc(T("biblioteca.arbolTitulo", "Ruta dentro de la fuente")) + "</li>";
    nodos.forEach(function (nodo) {
      if (nodo.ausente) {
        h += '<li class="biblio-item biblio-miga"><div><div><strong>' +
          esc(nodo.nombre) + "</strong></div>" +
          '<span class="ayuda">' +
          esc(T("biblioteca.arbolAusente",
                "Esta carpeta ya no está donde estaba: vuelve a consultar la fuente.")) +
          "</span></div></li>";
        return;
      }
      var cuenta = "";
      if (nodo.cuenta) {
        var partes = [];
        if (nodo.cuenta.carpetas) {
          partes.push(T("biblioteca.arbolCarpetas", { n: nodo.cuenta.carpetas },
                        "{n} carpeta(s)"));
        }
        if (nodo.cuenta.piezas) {
          partes.push(T("biblioteca.arbolPiezas", { n: nodo.cuenta.piezas },
                        "{n} pieza(s)"));
        }
        cuenta = partes.length ? partes.join(" · ") : T("biblioteca.arbolVacio", "vacío");
      }
      h += '<li class="biblio-item biblio-carpeta biblio-miga" data-carpeta="' +
        esc(nodo.id) + '">' +
        "<div><div><strong>" +
        esc(nodo.raiz ? T("biblioteca.arbolRaiz", "Biblioteca") : nodo.nombre) +
        "</strong></div>" +
        (cuenta ? '<span class="ayuda">' + esc(cuenta) + "</span>" : "") +
        "</div>" +
        '<div class="acciones">' +
        /* El ▼ de cada fila del camino SUBE por el árbol, y dice a dónde:
         * en un nivel que ya no es el abierto, a ese nivel; en el nivel
         * abierto, un nivel más arriba. Un botón que no dijera adónde lleva
         * sería un botón que obliga a adivinar. */
        (nodo.abierto
          ? '<button type="button" class="nivel-volver" title="' +
            esc(T("biblioteca.arbolSubir", "Subir un nivel")) + '">▲</button>'
          : '<button type="button" class="nivel-ir" data-carpeta="' +
            esc(nodo.id) + '" title="' +
            esc(T("biblioteca.arbolVolver", "Volver a este nivel")) + '">▲</button>') +
        "</div></li>";
      /* Los hijos inmediatos del nivel abierto: una fila por subcarpeta y una
       * por pieza. Los nietos no se enseñan: se abren al pulsar su flechita. */
      if (nodo.abierto) {
        nodo.carpetas.forEach(function (c) {
          h += '<li class="biblio-item biblio-carpeta biblio-hijo" data-carpeta="' +
            esc(c.id_externo) + '">' +
            "<div><div><strong>" + esc(c.nombre) + "</strong></div>" +
            '<span class="ayuda">' +
            esc(T("biblioteca.subcarpeta", "Subcarpeta")) + "</span></div>" +
            '<div class="acciones">' +
            /* Las carpetas hijas se entran, y entrar ES verlas: el árbol no
             * tiene un «plegar» aparte porque el ▼ del camino ya sube de
             * nivel. Dos botones que hicieran lo mismo serían ruido. */
            '<button type="button" class="entrar">' +
            esc(T("biblioteca.entrar", "Entrar")) + "</button>" +
            '<button type="button" class="abrir-carpeta" style="display:none">' +
            esc(T("biblioteca.abrir", "Abrir en la fuente")) + "</button>" +
            "</div></li>";
        });
      }
    });
    return h;
  }

  /* ------------------------------------------------------------------
   * El ÁRBOL, en modo plegable
   *
   * Antes el camino se enseñaba como migas y solo se veía el nivel abierto.
   * Ahora es un árbol de verdad: cada carpeta es una fila con su flechita, y
   * debajo están sus subcarpetas y sus canciones. Al consultar la fuente se
   * abre la raíz —que es lo que trae el catálogo entero— y sus carpetas de
   * primer nivel quedan a la vista pero CERRADAS: nada se lee hasta que se
   * despliega, así que una biblioteca con 400 carpetas no se descarga entera.
   *
   * Lo que ya se ha leído se queda en `BIB.niveles`, de modo que abrir y
   * cerrar el árbol no cuesta red.
   * ------------------------------------------------------------------ */

  /* Todas las piezas de todos los niveles ya leídos, indexadas por clave.
   * Con el árbol, una canción ya no está solo en `BIB.inventario` (el nivel
   * abierto): puede venir de cualquier carpeta abierta. */
  function bibTodasLasPiezas() {
    var out = {};
    var niveles = BIB.niveles || {};
    Object.keys(niveles).forEach(function (id) {
      (niveles[id].piezas || []).forEach(function (p) {
        if (p && p.clave) out[p.clave] = p;
      });
    });
    return out;
  }

  /* La pieza de una clave, esté donde esté en el árbol. */
  function bibPiezaDeClave(clave) {
    if (!clave) return null;
    return bibTodasLasPiezas()[clave] || null;
  }

  /* Una fila de canción: checkbox para la selección múltiple y el menú de
   * acciones. Las acciones son las de antes —usar, abrir, descargar, marcar—
   * más escuchar. */
  function bibPiezaHTML(p, f) {
    var M = bibMotores();
    var sePuedeUsar = M.B.puedeUsar(p);
    var marcada = BIB.selMusica.indexOf(p.clave) >= 0;
    var instantanea = BIB.seleccionados.indexOf(p.clave) >= 0;
    return '<li class="arbol-pieza' + (marcada ? " marcada" : "") +
      '" data-clave="' + esc(p.clave) + '">' +
      '<div class="arbol-cab">' +
      '<label class="arbol-elegir"><input type="checkbox" data-elegir="' +
      esc(p.clave) + '"' + (marcada ? " checked" : "") +
      '><span class="ayuda sr-solo">' +
      esc(T("biblioteca.elegirPieza", "Elegir esta canción")) + "</span></label>" +
      "<div><strong>" + esc(p.nombre || p.id_externo) + "</strong>" +
      (p.bpm === null
        ? '<span class="ayuda">' + esc(T("biblioteca.sinBpm", "BPM: no indicado")) + "</span>"
        : '<span class="ayuda">' + esc(T("biblioteca.bpmFuente", "BPM de la fuente")) +
          ": " + esc(p.bpm) + "</span>") +
      bibProcedenciaHTML(p.procedencia) +
      "</div>" +
      '<div class="acciones">' +
      '<button type="button" class="usar"' + (sePuedeUsar ? "" : " disabled") + ">" +
      esc(T("biblioteca.anadirMusica", "Añadir a Música")) + "</button>" +
      '<button type="button" class="editorMusical"' + (sePuedeUsar ? "" : " disabled") + ">" +
      esc(T("biblioteca.anadirEditor", "Añadir al editor")) + "</button>" +
      '<button type="button" class="escuchar">' +
      esc(T("biblioteca.escuchar", "Escuchar")) + "</button>" +
      '<button type="button" class="abrir">' +
      esc(T("biblioteca.abrir", "Abrir en la fuente")) + "</button>" +
      '<button type="button" class="descargar"' +
      (p.aporta === "catalogo" ? " disabled" : "") + ">" +
      esc(T("biblioteca.descargar", "Descargar música")) + "</button>" +
      '<button type="button" class="separar"' +
      (sePuedeUsar ? "" : " disabled") + ">" +
      esc(T("biblioteca.separar", "Separar voz e instrumentos")) + "</button>" +
      '<button type="button" class="marcar">' +
      esc(instantanea
          ? T("biblioteca.desmarcar", "Quitar de la instantánea")
          : T("biblioteca.marcar", "Marcar para instantánea")) + "</button>" +
      /* El análisis se ofrece solo donde tiene sentido: en piezas de una
       * fuente que pueda entregar el audio por el camino seguro del servidor.
       * En las demás, el botón no aparece: no hay a dónde analizar. */
      (f.tipo === "gdrive_publico"
        ? '<button type="button" class="analizar-aqui">' +
          esc(T("biblioteca.analizarAqui", "Analizar en este dispositivo")) +
          "</button>"
        : "") +
      "</div></div></li>";
  }

  /* ------------------------------------------------------------------
   * Búsqueda de piezas por nombre
   *
   * POR QUÉ ANTES NO ENCONTRABA LAS CANCIONES
   *
   * Con una fuente que tiene carpetas se pinta el árbol, y el árbol solo
   * enseñaba las piezas que colgaban de una carpeta cuyo NOMBRE coincidía con
   * lo que se escribía en el buscador. Al buscar «Rapper energetico» se
   * ocultaba la carpeta «Reggaeton» y con ella se iba la canción que estaba
   * dentro. O sea: la búsqueda solo llegaba a los nombres de las carpetas,
   * nunca a los nombres de los MP3 que hay en ellas.
   *
   * Qué se hace ahora, en tres pasos:
   *   1. comparar sin distinguir mayúsculas NI acentos, para que «reggaeton»
   *      encuentre «Reggaetón», que es como se escribe casi siempre;
   *   2. cuando hay texto en el buscador, buscar las piezas en TODOS los
   *      niveles ya leídos y enseñarlas con la carpeta de la que salen, por
   *      encima del árbol. Así el nombre de la canción manda sobre el nombre
   *      de la carpeta que la contiene;
   *   3. ofrecer una búsqueda más honda, que abre carpetas por debajo. Va a
   *      tandas y a petición del usuario: la biblioteca llegó a tener 1289
   *      carpetas y casi 50.000 archivos, y recorrerla entera sin parar son
   *      cientos de peticiones. Lo que no se ha leído no se puede buscar, y
   *      eso se dice en pantalla en vez de callarlo.
   * ------------------------------------------------------------------ */

  function bibNormalizar(s) {
    var t = String(s === null || s === undefined ? "" : s).toLowerCase();
    if (t.normalize) {
      /* «ñ» se deshace en n + tilde combinante, y la tilde se quita en el
       * paso siguiente: queda «n», que es como se escribe al buscar. */
      t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    return t.replace(/\s+/g, " ").trim();
  }

  /* Padre de cada carpeta conocida. Los niveles saben qué carpetas contienen,
   * pero no quién las contiene, así que el camino se reconstruye recorriendo
   * lo ya leído. Es memoria: no se pide nada a la fuente. */
  function bibMapaPadres() {
    var padres = {}, nombres = {};
    var niveles = BIB.niveles || {};
    Object.keys(niveles).forEach(function (id) {
      var n = niveles[id];
      /* Un nivel puede no existir todavía (carpeta vista en la raíz pero sin
       * abrir) o haber quedado a medias si falló una lectura. Se salta en vez
       * de romper: dejar la pantalla en blanco por eso sería peor. */
      if (!n) return;
      (n.carpetas || []).forEach(function (c) {
        if (!c || !c.id_externo) return;
        padres[c.id_externo] = id;
        nombres[c.id_externo] = (n.nombres || {})[c.id_externo] || c.nombre || "";
      });
    });
    return { padres: padres, nombres: nombres };
  }

  function bibRutaDe(idCarpeta, mapa) {
    var partes = [], visto = {}, actual = idCarpeta;
    while (actual && !visto[actual]) {
      visto[actual] = 1;
      var nombre = mapa.nombres[actual];
      if (nombre) partes.unshift(nombre);
      actual = mapa.padres[actual];
    }
    return partes.join(" / ");
  }

  /* Todas las piezas de los niveles ya leídos, con la carpeta de la que
   * salen. Sin duplicados: la misma canción puede aparecer en varios niveles
   * si se ha leído más de una vez, y en la lista se ve una sola vez. */
  function bibIndicePiezas() {
    var mapa = bibMapaPadres();
    var vistos = {}, salida = [];
    var niveles = BIB.niveles || {};
    Object.keys(niveles).forEach(function (id) {
      var n = niveles[id];
      if (!n) return;                 /* nivel a medias: se salta, no se rompe */
      (n.piezas || []).forEach(function (p) {
        if (!p) return;
        var clave = p.clave || p.id_externo || "";
        if (!clave || vistos[clave]) return;
        vistos[clave] = 1;
        salida.push({ pieza: p, clave: clave, carpeta: id,
                      ruta: bibRutaDe(id, mapa) });
      });
    });
    return salida;
  }

  /* ¿Coincide esta pieza con el filtro ya normalizado? Por el título y por
   * el nombre del archivo: no siempre son lo mismo, y quien busca teclea el
   * nombre del MP3 que ha descargado. */
  function bibPiezaCoincide(p, filtroNormalizado) {
    if (!filtroNormalizado) return true;
    p = p || {};
    return bibNormalizar(p.nombre || "").indexOf(filtroNormalizado) >= 0
        || bibNormalizar(p.id_externo || "").indexOf(filtroNormalizado) >= 0;
  }

  function bibBuscarPiezas(texto) {
    var f = bibNormalizar(texto);
    if (!f) return [];
    return bibIndicePiezas().filter(function (e) {
      return bibPiezaCoincide(e.pieza, f);
    });
  }

  /* Carpetas que se conocen y aún no se han leído: lo único que se puede
   * abrir para buscar más adentro. */
  function bibCarpetasPendientes() {
    var vistas = {}, cola = [];
    var niveles = BIB.niveles || {};
    Object.keys(niveles).forEach(function (id) {
      var n = niveles[id];
      if (!n) return;                   /* nivel a medias: se salta */
      (n.carpetas || []).forEach(function (c) {
        if (!c || !c.id_externo || vistas[c.id_externo]) return;
        vistas[c.id_externo] = 1;
        var ya = niveles[c.id_externo];
        if (ya && ya.leido) return;     /* ya se leyó: no se vuelve a pedir */
        cola.push(c.id_externo);
      });
    });
    return cola;
  }

  var BIB_BUSQUEDA = { corriendo: false, cancelado: false, leidas: 0, total: 0 };

  /* Leer un nivel SIN tocar la vista.
   *
   * `biblioConsultar` deja la pantalla en la carpeta que se le ha pedido, que
   * es lo correcto cuando es el usuario quien entra. Para buscar hace falta
   * otra cosa: abrir carpetas por debajo solo para mirar qué hay, sin mover la
   * vista ni perder el árbol que ya estaba abierto. */
  function bibLeerNivel(idCarpeta) {
    var M = bibMotores();
    var f = bibFuenteActiva();
    if (!M.F || !f || !f.configurada || !f.tipo) return Promise.resolve(null);
    var ad = M.F.ADAPTADORES[f.tipo];
    if (!ad || !ad.listar) return Promise.resolve(null);
    if (!BIB.niveles) BIB.niveles = {};
    function pedir(subcarpeta) {
      return fetch("api/biblioteca/leer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: f.id, carpeta: subcarpeta || "" })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) {
          return { ok: false, error: (j && (j.error || j.codigo)) || "sin respuesta" };
        }
        return { ok: true, texto: j.texto || "", tipo: j.tipo };
      });
    }
    return ad.listar(f, pedir, idCarpeta).then(function (r) {
      var nombres = {};
      (r.carpetas || []).forEach(function (c) {
        if (c) nombres[c.id_externo] = c.nombre;
      });
      BIB.niveles[idCarpeta] = {
        carpetas: (r.carpetas || []).slice(),
        piezas: (r.elementos || []).slice(),
        nombres: nombres,
        leido: !!(r && r.ok),
        error: (r && r.ok) ? null : ((r && r.error) || T("app.noLeer", "no se pudo leer"))
      };
      return BIB.niveles[idCarpeta];
    }).catch(function (e) {
      BIB.niveles[idCarpeta] = { carpetas: [], piezas: [], nombres: {},
                                 leido: false,
                                 error: (e && e.message) || String(e) };
      return null;
    });
  }

  /* Una tanda de búsqueda honda. Se leen hasta `tamano` carpetas, de una en
   * una (en paralelo la fuente se satura), y lo ya leído no se vuelve a
   * pedir. Se puede parar en cualquier momento. */
  function bibBuscarProfundo(tamano) {
    if (BIB_BUSQUEDA.corriendo) return Promise.resolve();
    var limite = Math.max(1, Math.min(tamano || 20, 60));
    var pendientes = bibCarpetasPendientes();
    BIB_BUSQUEDA.corriendo = true;
    BIB_BUSQUEDA.cancelado = false;
    BIB_BUSQUEDA.leidas = 0;
    BIB_BUSQUEDA.total = pendientes.length;
    var cola = pendientes.slice(0, limite);
    function siguiente() {
      if (BIB_BUSQUEDA.cancelado || !cola.length) {
        BIB_BUSQUEDA.corriendo = false;
        biblioPintarInventario();
        return Promise.resolve();
      }
      var id = cola.shift();
      BIB_BUSQUEDA.leidas++;
      return bibLeerNivel(id).then(function () {
        /* Se repinta en cada carpeta para que se vea el progreso, que si no
         * parece que no está haciendo nada. */
        biblioPintarInventario();
        return siguiente();
      });
    }
    return siguiente();
  }

  function bibPararBusqueda() {
    BIB_BUSQUEDA.cancelado = true;
  }

  /* Bloque de resultados de la búsqueda, que se enseña por encima del árbol.
   * Todo lo que devuelve son <li> sueltos, como el resto de la lista.
   * Devuelve "" si no hay nada que decir. */
  function bibResultadosHTML(texto) {
    var f = bibNormalizar(texto);
    if (!f) return "";
    var f2 = bibFuenteActiva();
    var halladas = bibBuscarPiezas(texto);
    var pendientes = bibCarpetasPendientes().length;

    var h = '<li class="biblio-busqueda"><div class="biblio-item">' +
      "<div><div><strong>" +
      esc(T("biblioteca.busquedaTitulo", { n: halladas.length },
            "{n} canción(es) encontrada(s)")) +
      "</strong></div><span class=\"ayuda\">" +
      esc(halladas.length
        ? T("biblioteca.busquedaDonde",
             "Se han buscado dentro de las carpetas ya abiertas. Debajo, las carpetas cuyo nombre coincide.")
        : T("biblioteca.busquedaVacia",
             "Ninguna de las carpetas abiertas tiene una canción con ese nombre.")) +
      "</span>";
    if (pendientes) {
      h += '<div class="acciones"><button type="button" class="buscar-abajo">' +
        esc(BIB_BUSQUEDA.corriendo
            ? T("biblioteca.busquedaParar", "Parar la búsqueda")
            : T("biblioteca.busquedaMas", { n: pendientes },
                 "Buscar dentro de {n} carpeta(s) más")) +
        "</button>";
      if (BIB_BUSQUEDA.corriendo) {
        h += '<span class="ayuda">' +
          esc(T("biblioteca.busquedaProgreso",
                { a: BIB_BUSQUEDA.leidas, b: BIB_BUSQUEDA.total },
                "Buscando… {a} de {b}")) +
          "</span>";
      }
      h += "</div>";
    }
    h += "</div></li>";

    /* Cada resultado lleva debajo la carpeta de la que sale: es lo que
       contesta a «¿dónde estaba esta canción?». */
    halladas.forEach(function (e) {
      h += bibPiezaHTML(e.pieza, f2);
      h += '<li class="ayuda arbol-donde">' +
        esc(e.ruta || T("biblioteca.busquedaRaiz", "Biblioteca")) + "</li>";
    });
    return h;
  }

  /* Una carpeta del árbol y, si está abierta, lo que hay debajo. */
  function bibCarpetaHTML(idCarpeta, nombre, esRaiz) {
    var filtro = bibNormalizar(BIB.filtro);
    /* Cuando se busca, solo se muestran las carpetas cuyo nombre coincide
     * con el filtro (o la raíz). Las que no coinciden se ocultan. La
     * comparación va normalizada: si no, buscar «reggaeton» no encuentra la
     * carpeta «Reggaetón». */
    if (filtro && !esRaiz && bibNormalizar(nombre).indexOf(filtro) < 0) {
      return "";
    }
    var nivel = (BIB.niveles || {})[idCarpeta];
    var leido = !!(nivel && nivel.leido);
    /* Al buscar, se fuerza la apertura para ver las subcarpetas que coincidan. */
    var abierto = filtro ? true : !!BIB.abiertos[idCarpeta];
    var cuenta = "";
    if (nivel && nivel.error) {
      /* Falló al abrirse: la cabecera lo dice, no «vacío». */
      cuenta = T("biblioteca.arbolFalloCorto", "no se pudo abrir");
    } else if (nivel) {
      var nc = (nivel.carpetas || []).length, np = (nivel.piezas || []).length;
      var partes = [];
      if (nc) partes.push(T("biblioteca.arbolCarpetas", { n: nc }, "{n} carpeta(s)"));
      if (np) partes.push(T("biblioteca.arbolPiezas", { n: np }, "{n} pieza(s)"));
      cuenta = partes.length ? partes.join(" · ") : T("biblioteca.arbolVacio", "vacío");
    } else {
      cuenta = T("biblioteca.arbolSinLeer", "sin abrir");
    }
    var h = '<li class="arbol-nodo' + (abierto ? " abierto" : "") +
      '" data-carpeta="' + esc(idCarpeta) + '">' +
      '<div class="arbol-cab">' +
      '<button type="button" class="arbol-plegar" data-carpeta="' + esc(idCarpeta) +
      '" aria-expanded="' + (abierto ? "true" : "false") + '">' +
      (abierto ? "▾" : "▸") + "</button>" +
      "<div><strong>" +
      esc(esRaiz ? T("biblioteca.arbolRaiz", "Biblioteca") : nombre) +
      "</strong>" +
      (cuenta ? '<span class="ayuda">' + esc(cuenta) + "</span>" : "") +
      "</div>" +
      '<div class="acciones">' +
      '<button type="button" class="abrir-carpeta">' +
      esc(T("biblioteca.abrir", "Abrir en la fuente")) + "</button>" +
      "</div></div>";
    if (abierto) {
      var hijos = "";
      if (nivel && nivel.error) {
        /* Falló al abrirse: se enseña el MOTIVO y se invita a reintentar.
         * Sin esta rama la carpeta se quedaba en «Abriendo…» para siempre
         * (p. ej. si el servidor estaba caído al pedirla). */
        hijos = '<li class="ayuda">' +
          esc(T("biblioteca.arbolFallo", { motivo: nivel.error },
                "No se pudo abrir: {motivo} — vuelve a intentarlo")) + "</li>";
      } else if (!leido) {
        hijos = '<li class="ayuda">' +
          esc(T("biblioteca.arbolCargando", "Abriendo…")) + "</li>";
      } else {
        (nivel.carpetas || []).forEach(function (c) {
          /* El nombre del nivel se guarda al leerlo: si el árbol se repinta
             sin volver a pedirlo, el texto sale de aquí y no de la fila. */
          var nombreHijo = (nivel.nombres || {})[c.id_externo] || c.nombre;
          hijos += bibCarpetaHTML(c.id_externo, nombreHijo, false);
        });
        (nivel.piezas || []).forEach(function (p) {
          /* Al buscar, solo se pintan las piezas cuyo nombre coincide. Ahora
           * también por el nombre del archivo, y normalizado. */
          if (filtro && !bibPiezaCoincide(p, filtro)) return;
          hijos += bibPiezaHTML(p, bibFuenteActiva());
        });
        if (!hijos) {
          /* Al buscar, decir «vacío» confunde, y tampoco vale el mismo texto
           * en los dos sitios: si es la raíz, lo que no aparece es ninguna
           * carpeta con ese nombre; si es una carpeta que YA coincide con lo
           * escrito, lo que no aparece es ninguna pieza con ese nombre. */
          hijos = '<li class="ayuda">' + esc(
            filtro
              ? (esRaiz
                  ? T("biblioteca.arbolSinCarpeta",
                       "Ninguna carpeta se llama así.")
                  : T("biblioteca.arbolSinPiezaDentro",
                       "Esta carpeta coincide, pero dentro no hay ninguna pieza con ese nombre."))
              : T("biblioteca.arbolVacio", "vacío")) + "</li>";
        }
      }
      h += '<ul class="arbol-hijos">' + hijos + "</ul>";
    }
    return h + "</li>";
  }

  /* El árbol entero, desde la raíz. */
  function bibArbolHTML() {
    return bibCarpetaHTML("", T("biblioteca.arbolRaiz", "Biblioteca"), true);
  }

  /* Barra de arriba: cuántas canciones hay marcadas y añadirlas juntas. */
  function bibBarraSeleccionHTML() {
    var n = BIB.selMusica.length;
    return '<div class="biblio-seleccion">' +
      '<span class="ayuda">' + T("biblioteca.selCount", { n: n },
        "{n} canción(es) elegida(s)") + "</span>" +
      '<button type="button" id="biblio-anadir-seleccion"' +
      (n ? "" : " disabled") + ">" +
      esc(T("biblioteca.anadirSeleccionadas", "Añadir a Música")) + "</button>" +
      /* Al editor musical, de golpe. Es lo mismo que el botón «Añadir al
         editor» que hay en cada pieza, pero para todas las marcadas: quien
         quiere montar un tema marca las pistas que quiere y las pasa enteras,
         sin tener que pulsarlo canción por canción. */
      '<button type="button" id="biblio-anadir-editor"' +
      (n ? "" : " disabled") + ">" +
      esc(T("biblioteca.anadirSeleccionadasEditor",
            "Añadir a Editor musical")) + "</button>" +
      '<button type="button" id="biblio-anadir-multipista"' +
      (n ? "" : " disabled") + ">" +
      esc(T("biblioteca.anadirSeleccionadasMultipista",
            "Añadir a Multipista")) + "</button>" +
      (n ? '<button type="button" id="biblio-quitar-seleccion">' +
        esc(T("biblioteca.quitarSeleccion", "Quitar la selección")) +
        "</button>" : "") +
      "</div>";
  }

  /* ¿Se ha pedido alguna vez la raíz de la fuente? Sin eso no hay árbol que
   * enseñar, y se sigue viendo la lista plana de siempre. */
  function nivelRaizLeido() {
    var n = (BIB.niveles || {})[""];
    return !!(n && n.leido);
  }

  /* «3 carpetas · 12 piezas»: el recuento va en la propia fila, para no tener
   * que abrir un nivel para saber si merece la pena. */
  function bibCuentaNivel(idCarpeta) {
    var n = (BIB.niveles || {})[idCarpeta];
    if (!n) return "";
    var nc = (n.carpetas || []).length, np = (n.piezas || []).length;
    if (!nc && !np) return T("biblioteca.arbolVacio", "vacío");
    var partes = [];
    if (nc) partes.push(T("biblioteca.arbolCarpetas", { n: nc },
                          "{n} carpeta(s)"));
    if (np) partes.push(T("biblioteca.arbolPiezas", { n: np },
                          "{n} pieza(s)"));
    return partes.join(" · ");
  }

  function biblioPintarInventario() {
    var M = bibMotores();
    var ul = $("biblio-lista");
    if (!ul) return;
    var f = bibFuenteActiva();
    var est = $("biblio-estado");
    if (est) est.textContent = bibEstadoConsulta();

    /* La fila de «volver» va primero y se pinta AUNQUE la consulta haya
     * fallado: quien entra en una carpeta que no se puede leer tiene que
     * seguir teniendo salida. */
    var ruta = BIB.ruta || [];
    var html = "";
    /* Con árbol, las migas sustituyen a la fila de «Volver atrás»: el propio
     * nivel abierto trae su flechita para plegarlo, que es lo mismo y sin
     * repetir el camino. Se pintan SIEMPRE que la raíz se haya leído,
     * también estando en la raíz: si no, en la raíz no se veían las carpetas
     * (el árbol no se pintaba y la lista de carpetas se quitaba por no
     * duplicar), y la fuente entera se quedaba sin Gatefolders a la vista. */
    if (nivelRaizLeido()) {
      html += bibMigas();
    }
    if (ruta.length && !nivelRaizLeido()) {
      var enCarpeta = ruta[ruta.length - 1];
      html += '<li class="biblio-item biblio-ruta">' +
        "<div><div><strong>" +
        esc(enCarpeta.nombre || T("biblioteca.carpetaRaiz", "Carpeta de la fuente")) +
        "</strong></div>" +
        '<span class="ayuda">' +
        esc(T("biblioteca.dentroDeCarpeta", "Dentro de esta carpeta")) + "</span></div>" +
        '<div class="acciones"><button type="button" class="volver">' +
        esc(T("biblioteca.volver", "Volver atrás")) + "</button></div></li>";
    }

    if (!f) { ul.innerHTML = html; return; }

    if (!f.configurada) {
      /* Dos motivos distintos, dos textos distintos. Con la dirección
       * equivocada, decir «pide su dirección al administrador» era
       * desconcertante: quien la había pegado era el administrador, y el
       * mensaje no decía qué hacer para arreglarlo. */
      var nombreTipo = f.tipo === "http_manifiesto"
        ? T("biblioteca.tipoManifiesto", "Manifiesto web (JSON)")
        : T("biblioteca.tipoDrive", "Carpeta de Google Drive");
      ul.innerHTML = html + '<li class="ayuda">' +
        esc(f.estado === "DIRECCION_INCOMPATIBLE"
            ? T("biblioteca.estadoDireccionIncompatibleAviso",
                 { nombre: f.nombre || f.id, tipo: nombreTipo },
                 "La fuente guardada se llama «{nombre}» y su dirección no es válida para el tipo elegido ({tipo}). Corrígela en Admin → Fuentes de Biblioteca, o quítala.")
            : T("biblioteca.sinFuenteConfig",
                 "La fuente externa no está configurada. Pide su dirección al administrador, o añade tus propios archivos en «Mis músicas».")) +
        "</li>";
      return;
    }
    if (!BIB.inventario) {
      ul.innerHTML = html + '<li class="ayuda">' +
        esc(T("biblioteca.pulsaConsultar",
              "Pulsa «Consultar la fuente» para ver qué hay ahora mismo en ella.")) +
        "</li>";
      return;
    }

    /* Con árbol hay dos caminos distintos y no se mezclan:
       · fuente CON estructura de carpetas → árbol plegable, y la lista plana
         no se pinta (enseñar las mismas carpetas dos veces seguidas es lo que
         hace ilegible la pantalla);
       · fuente SIN carpetas (manifiesto llano) → la lista de siempre, que es
         lo único que tiene. */
    if (nivelRaizLeido()) {
      ul.className = "arbol";
      /* Con texto en el buscador, los resultados van POR ENCIMA del árbol: si
         no, una canción dentro de una carpeta que no se llama como lo buscado
         (que es el caso normal) queda escondida detrás del pliegue. */
      ul.innerHTML = bibBarraSeleccionHTML()
        + bibResultadosHTML(BIB.filtro || "")
        + bibArbolHTML();
      return;
    }

    /* Las SUBCARPETAS se enseñan como carpetas, con su entrada, y nunca como
     * piezas: entrar en una carpeta es lo que hace falta para llegar a la
     * música que hay dentro. */
    /* Las SUBCARPETAS del nivel abierto las pinta el ÁRBOL, con su flechita.
     * Aquí solo se pintan si NO hay árbol (fuente sin estructura de carpetas),
     * porque enseñar las mismas dos veces seguidas es justo lo que hace
     * ilegible una lista. */
    if (!nivelRaizLeido()) (BIB.carpetas || []).forEach(function (c) {
      html += '<li class="biblio-item biblio-carpeta" data-carpeta="' +
        esc(c.id_externo) + '">' +
        "<div><div><strong>" + esc(c.nombre) + "</strong></div>" +
        '<span class="ayuda">' + esc(T("biblioteca.subcarpeta", "Subcarpeta")) +
        "</span></div>" +
        '<div class="acciones">' +
        '<button type="button" class="entrar">' +
        esc(T("biblioteca.entrar", "Entrar")) + "</button>" +
        '<button type="button" class="abrir-carpeta" style="display:none">' +
        esc(T("biblioteca.abrir", "Abrir en la fuente")) + "</button>" +
        "</div></li>";
    });

    var filtro = bibNormalizar(BIB.filtro);
    var piezas = BIB.inventario.elementos.filter(function (p) {
      if (!filtro) return true;
      /* Normalizada también la lista plana de las fuentes sin carpetas: es el
       * mismo fallo de antes, y buscar «reggaeton» tenía que encontrar
       * «Reggaetón» igual que en el árbol. */
      return bibPiezaCoincide(p, filtro);
    });
    if (!piezas.length) {
      /* «Aquí no hay nada que encaje con lo buscado» y «esta carpeta solo
       * contiene subcarpetas» no dicen lo mismo, y decir el primero cuando
       * pasa el segundo es lo que dejaba la pantalla en blanco. */
      html += '<li class="ayuda">' +
        esc((BIB.carpetas || []).length
            ? T("biblioteca.soloCarpetas",
                 "Esta carpeta contiene subcarpetas y ninguna pieza suelta. Entra en una para ver su música.")
            : T("biblioteca.sinResultados", "Nada coincide.")) + "</li>";
      ul.innerHTML = html;
      return;
    }

    html += piezas.map(function (p) {
      var sePuedeUsar = M.B.puedeUsar(p);
      return '<li class="biblio-item" data-clave="' + esc(p.clave) + '">' +
        "<div>" +
        "<div><strong>" + esc(p.nombre || p.id_externo) + "</strong></div>" +
        (p.bpm === null
          ? '<span class="ayuda">' + esc(T("biblioteca.sinBpm", "BPM: no indicado")) + "</span>"
          : '<span class="ayuda">' + esc(T("biblioteca.bpmFuente", "BPM de la fuente")) + ": " +
            esc(p.bpm) + "</span>") +
        bibProcedenciaHTML(p.procedencia) +
        "</div>" +
        '<div class="acciones">' +
        '<button type="button" class="usar"' + (sePuedeUsar ? "" : " disabled") + ">" +
        esc(T("biblioteca.usar", "Usar en proyecto")) + "</button>" +
        '<button type="button" class="editorMusical"' + (sePuedeUsar ? "" : " disabled") + ">" +
        esc(T("biblioteca.anadirEditor", "Añadir al editor")) + "</button>" +
      '<button type="button" class="multipista"' + (sePuedeUsar ? "" : " disabled") + ">" +
        esc(T("biblioteca.anadirMultipista", "Añadir a Multipista")) + "</button>" +
        '<button type="button" class="abrir">' +
        esc(T("biblioteca.abrir", "Abrir en la fuente")) + "</button>" +
        '<button type="button" class="descargar"' +
        (p.aporta === "catalogo" ? " disabled" : "") + ">" +
        esc(T("biblioteca.descargar", "Descargar música")) + "</button>" +
        '<button type="button" class="marcar">' +
        esc(BIB.seleccionados.indexOf(p.clave) >= 0
            ? T("biblioteca.desmarcar", "Quitar de la instantánea")
            : T("biblioteca.marcar", "Marcar para instantánea")) + "</button>" +
        "</div></li>";
    }).join("");

    ul.innerHTML = html;
  }

  /* ¿Esta pieza tiene el audio AQUÍ, o solo la dirección de dondearlo?
   *
   * Una pieza de la biblioteca entra en el proyecto como REFERENCIA: se sabe de
   * dónde viene y qué es, pero el archivo no está en este equipo. Según la
   * decisión tomada el 6 de octubre, esa pieza se puede consultar, ver,
   * buscar, clasificar y tener en el proyecto… pero no editar, ni analizar,
   * ni montar, ni exportar, porque de audio no hay nada que mirar aquí. Y hay
   * que decirlo, no dejar un botón que no hace nada.
   *
   * `bytes` lo guarda `añadirArchivos()` desde el bloque 2; en proyectos de
   * antes se usa el análisis, que tampoco existe sin audio. */
  function bibAudioLocal(t) {
    if (!t) return false;
    if (t.solo_referencia) return false;
    if (t.bytes !== undefined && t.bytes !== null) return true;
    return !!t.analisis;
  }

  /* ---------------- Audio de una pieza externa, para analizar aquí ---------
   *
   * Una pieza de la biblioteca no está en este equipo: el proyecto guarda una
   * REFERENCIA (de qué fuente viene, qué es y dónde está) y su `datos` está a
   * propósito. Eso es lo que impide hoy analizarla, porque `datosDeTema` solo
   * sabía mirar dos sitios —la memoria del tema e IndexedDB— y en ninguno de
   * los dos está el archivo.
   *
   * Aquí se pide el audio a `/api/biblioteca/audio`. La Raspberry no lo
   * analiza: lo trae de la fuente, lo pasa al navegador y lo tira. Todo el
   * trabajo musical lo hace el dispositivo de quien analiza, con el analizador
   * que ya había. El servidor compone la dirección con la fuente guardada por
   * el administrador y solo admite Drive: aquí no llega ninguna URL.
   */

  /* ¿Este tema es una referencia a una pieza de fuente externa? */
  function bibEsReferencia(tema) {
    if (!tema || !tema.solo_referencia) return false;
    var o = tema.origen;
    return !!(o && o.fuente_id && o.id_externo);
  }

  /* Pide el audio de una pieza y devuelve un ArrayBuffer.
   *
   * `opciones.control` es un AbortController: si se pasa, la petición se corta
   * a mitad. Cuando se corta, el fallo que llega es el del navegador, con
   * `name === "AbortError"`, que es como quien llama distingue «la persona
   * paró» de «la fuente no respondió». */
  function bibAudioDesdeFuente(origen, opciones) {
    var op = opciones || {};
    var peticion = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ id: origen.fuente_id, pieza: origen.id_externo })
    };
    if (op.control) peticion.signal = op.control.signal;
    return fetch("api/biblioteca/audio", peticion).then(function (r) {
      /* Este endpoint contesta 200 también cuando dice que NO (p. ej.
         PIEZA_NO_AUTORIZADA): sin mirar el content-type, ese JSON se mandaba
         a decodeAudioData y el error que salía era «Unable to decode audio
         data», que no dice nada. Si es JSON, es una respuesta del servidor. */
      var esJson = (r.headers.get("content-type") || "")
        .indexOf("application/json") >= 0;
      if (r.ok && !esJson) return r.arrayBuffer();
      return r.json().catch(function () { return {}; }).then(function (j) {
        var e = new Error((j && j.error) || ("HTTP " + r.status));
        e.codigo = (j && j.codigo) || "";
        e.estado = r.status;
        throw e;
      });
    });
  }

  /* Trae el audio de una pieza de biblioteca sea del tipo que sea.
   *
   * Hay tres caminos y NO son intercambiables:
   *
   *   gdrive_publico — el servidor lo trae. `/api/biblioteca/audio` compone la
   *     dirección con la fuente que el administrador guardó y comprueba que la
   *     pieza está en su catálogo antes de soltar un byte. Aquí no llega
   *     ninguna dirección: solo el par (fuente, pieza).
   *
   *   http_manifiesto — el servidor NO lo trae, y a propósito: un manifiesto
   *     puede apuntar a cualquier sitio y proxyarlo abriría la puerta a que la
   *     máquina bajase de direcciones no previstas. Pero el manifiesto declara
   *     el audio pieza a pieza, así que lo pide directamente el navegador, que
   *     es donde esa decisión no compromete al servidor. Si el proveedor no
   *     manda cabeceras CORS, el navegador lo bloquea: se avisa con claridad y
   *     no se intenta rodearlo.
   *
   *   local_usuario — «Mis músicas», ya está en el IndexedDB de este equipo y
   *     no pasa por ninguna de las dos vías.
   *
   * En los tres casos se devuelve un ArrayBuffer, que es lo que el motor de
   * clips necesita. */
  function bibAudioPieza(tema, opciones) {
    var op = opciones || {};
    if (op.abortado && op.abortado()) return Promise.reject(bibError("CANCELADO", ""));

    if (!bibEsReferencia(tema)) {
      return MDS.proyecto.audio.obtener(tema.id).then(function (blob) {
        if (!blob) throw bibError("SIN_AUDIO_LOCAL", "«{nombre}» no tiene audio en este equipo.");
        return blob.arrayBuffer();
      }).catch(function (e) {
        throw bibRechazar(e, tema);
      });
    }

    var tipo = (tema.origen.fuente_tipo || "gdrive_publico");
    if (tipo === "http_manifiesto") {
      return bibAudioDesdeManifiesto(tema, op).catch(function (e) {
        throw bibRechazar(e, tema);
      });
    }
    return bibAudioDesdeFuente(tema.origen, op).catch(function (e) {
      throw bibRechazar(e, tema);
    });
  }

  /* Helper expuesto para el editor musical: trae el audio de una pieza de la
   * Biblioteca usando la misma vía que el resto, sin ir por el proyecto. */
  window.bibAudioParaEditor = function (pieza, fuente) {
    var f = fuente || {};
    var tema = {
      solo_referencia: true,
      origen: {
        fuente_id: f.id,
        id_externo: pieza.id_externo,
        fuente_tipo: f.tipo || (pieza.origen && pieza.origen.fuente_tipo) || "gdrive_publico",
        url_audio: (pieza.origen && pieza.origen.url_audio) || ""
      },
      nombre: pieza.nombre,
      id: pieza.clave
    };
    return bibAudioPieza(tema, {});
  };

  /* Helper para el editor musical con los temas YA guardados en el proyecto
   * (los de Música/Biblioteca): entra directo por `bibAudioPieza` con el tema
   * tal cual, igual que Multipista al «Cargar del proyecto», para que el audio
   * local del proyecto y las referencias externas sigan sus dos caminos. */
  window.bibAudioTema = function (tema) { return bibAudioPieza(tema, {}); };

  /* Pide al navegador el audio que declara un manifiesto. */
  function bibAudioDesdeManifiesto(tema, op) {
    var M = bibMotores();
    var o = tema.origen || {};
    var idExterno = o.id_externo || "";
    /* La pieza guardada en el inventario es la que trae el enlace; si ya no
     * está (fuente quitada, proyecto traído de otra máquina), se intenta con
     * lo que quedó guardado en la referencia. */
    var pieza = bibPiezaInventario(o) || {
      id_externo: idExterno,
      url_audio: o.url_audio || o.url_descarga || o.url || ""
    };
    var dir = (M.F && M.F.urlDescargaManifiesto)
      ? M.F.urlDescargaManifiesto(o, idExterno, pieza)
      : (o.url_audio || o.url_descarga || "");
    if (!dir) {
      return Promise.reject(bibError("SIN_ENLACE",
        "El manifiesto no declara un audio descargable para «{nombre}». " +
        T("app.abreCatalogo", "Ábrela en su catálogo y añádela desde tu equipo.")));
    }
    return fetch(dir, { credentials: "omit", signal: op.control && op.control.signal })
      .then(function (r) {
        if (!r.ok) throw bibError("NO_DISPONIBLE", "");
        return r.arrayBuffer();
      })
      .catch(function (e) {
        if (e && e.nombre) throw e;
        /* Un bloqueo de CORS no se distingue de un 404 en el mensaje del
         * navegador, y se dice lo que sí se sabe: no se ha podido traer. */
        throw bibError("BLOQUEADO_POR_EL_NAVEGADOR",
            T("bib.bloqueado", "El navegador no ha dejado traer el audio de " +
              "«{nombre}» desde su servidor. Ese servidor tiene que permitir " +
              "la lectura desde este origen; si no, descárgalo y añádelo " +
              "desde tu equipo."));
      });
  }

  /* Busca en el inventario la pieza a la que apunta una referencia.
   *
   * El inventario es una LISTA, no un diccionario: se recorre buscando la
   * clave. Es la misma clave que usa el resto de la biblioteca
   * (`fuente_id:id_externo`), así que aquí no se inventa una regla nueva. */
  function bibPiezaInventario(origen) {
    if (!origen || !origen.fuente_id || !BIB.inventario) return null;
    var clave = origen.fuente_id + ":" + (origen.id_externo || "");
    var elementos = BIB.inventario.elementos || [];
    for (var i = 0; i < elementos.length; i++) {
      var e = elementos[i];
      if (!e) continue;
      var k = e.clave || (e.fuente_id + ":" + e.id_externo);
      if (k === clave) return e;
    }
    return null;
  }

  function bibError(codigo, texto) {
    var e = new Error(texto || "");
    e.codigo = codigo;
    return e;
  }

  /* Deja el fallo con el nombre de la pieza, para que quien lo muestre no
   * tenga que adivinar de dónde salió. */
  function bibRechazar(e, tema) {
    if (!e) e = bibError("DESCONOCIDO", "");
    e.nombre = tema && tema.nombre;
    return e;
  }

  function bibAvisoSinAudio(t) {
    var origen = t && t.origen;
    var nombreFuente = (origen && origen.procedencia &&
                        origen.procedencia.fuente_nombre) || "";
    bibAviso(T("biblioteca.refSinAudioAviso",
      { nombre: t ? t.nombre : "",
        fuente: nombreFuente ? " (" + nombreFuente + ")" : "" },
      "«{nombre}» está localizada{fuente} pero su audio no está en este equipo. " +
      "Puedes consultarla y tenerla como referencia; para editarla o montarla, " +
      "descárgala desde la fuente."), true);
  }

  /* Traduce el fallo del endpoint de audio a un motivo entendible.
   *
   * El servidor contesta con un código y un texto. El texto vale, pero sale
   * siempre en español, así que aquí se elige el mensaje según el idioma de la
   * interfaz y el texto del servidor solo se usa si el código no se conoce.
   *
   * `PIEZA_NO_AUTORIZADA` es el caso normal que hay que explicar bien: la
   * pieza no está en el catálogo de la fuente que el administrador configuró.
   * No es un fallo de la aplicación ni de la red, y decirlo así evita que
   * quien la usa piense que se puede arreglar recargando. */
  function bibMotivoSinAudio(e) {
    var codigo = (e && e.codigo) || "";
    if (codigo === "PIEZA_NO_AUTORIZADA") {
      return T("biblioteca.refNoAutorizada",
        { nombre: (e && e.nombre) || T("biblioteca.estaPieza", "Esta pieza") },
        "No se ha podido confirmar «{nombre}» en el catálogo autorizado de la " +
        "fuente: puede que ya no esté, que la fuente haya cambiado o que " +
        "esté en una subcarpeta. El administrador tiene que revisar la biblioteca.");
    }
    if (codigo === "PIEZA_INVALIDA") {
      return T("biblioteca.refIdInvalido",
        "La referencia no tiene un identificador válido. Vuelve a la biblioteca " +
        "y abre la pieza desde su catálogo.");
    }
    if (codigo === "SIN_AUDIO_PROPIO") {
      return T("biblioteca.refSinAudioPropio",
        "Esta fuente no entrega su audio desde aquí. Ábrela en su catálogo.");
    }
    if (codigo === "SIN_ENLACE") {
      return T("biblioteca.refSinEnlace",
        { nombre: (e && e.nombre) || T("biblioteca.estaPieza", "Esta pieza") },
        "El manifiesto no declara un audio descargable para «{nombre}». " +
        "Ábrela en su catálogo y añádela desde tu equipo.");
    }
    if (codigo === "BLOQUEADO_POR_EL_NAVEGADOR") {
      return T("biblioteca.refBloqueado",
        { nombre: (e && e.nombre) || T("biblioteca.estaPieza", "Esta pieza") },
        "El navegador no deja traer el audio de «{nombre}» desde su servidor. " +
        "Ese servidor tiene que permitir la lectura desde este origen; si no, " +
        "descárgalo y añádelo desde tu equipo.");
    }
    if (codigo === "SIN_AUDIO_LOCAL" || codigo === "CANCELADO") {
      return T("biblioteca.refSinAudioLocal",
        { nombre: (e && e.nombre) || T("biblioteca.estaPieza", "Esta pieza") },
        "«{nombre}» no tiene audio guardado en este equipo. Si la has añadido " +
        "desde otro equipo, vuelve a subirla aquí.");
    }
    if (codigo === "NO_ES_AUDIO" || codigo === "VACIO") {
      return T("biblioteca.refAudioNoValido",
        "La fuente no ha entregado un archivo de audio. Puede que el archivo " +
        "sea demasiado grande; descárgalo desde el catálogo.");
    }
    /* Fallo de red, aborted o código desconocido: el mensaje del servidor, que
     * ya viene sin detalles técnicos. */
    return (e && e.message) ||
      T("biblioteca.refTraerAudio", "No se ha podido traer el audio de la fuente.");
  }

  /* El caso hermano: la música SÍ está aquí pero todavía no se ha analizado.
   *
   * El editor solo admite temas con análisis (sin análisis no hay forma de
   * onda ni de reloj), así que pulsar «Usar en el editor» sobre una música sin
   * analizar no podía hacer nada. Se dice exactamente qué falta y dónde se
   * hace, en vez de dejar un botón que no responde. */
  function bibAvisoSinAnalizar(t) {
    bibAviso(T("biblioteca.refSinAnalisisAviso",
      { nombre: t ? t.nombre : "" },
      "«{nombre}» está en el proyecto, pero aún no está analizada. " +
      "Pulsa «Analizar todos los temas» en la sección Música y vuelve a intentarlo."),
      true);
  }

  /* El audio de un tema de «Mis músicas» vive en IndexedDB (mds_audio) por
     su id, INDEPENDIENTE del proyecto: comprobarlo es asíncrono. */
  function bibAudioEnDb(t) {
    return MDS.proyecto.audio.obtener(t.id).then(function (b) { return !!b; });
  }

  /* Unión «Mis músicas»: lo del registro (con proyecto o sin él) MÁS los
     temas del proyecto con audio local. Deduplicado por id; el proyecto
     manda porque trae análisis y montajes, el registro aporta lo que vive
     solo del usuario. Render asíncrono: la presencia del audio se
     comprueba de verdad en IndexedDB, no se presume. */
  function biblioPintarMias() {
    var ul = $("biblio-lista-mias");
    if (!ul) return;
    var p = MDS.proyecto.actual;
    var temasProyecto = (p && p.musica && p.musica.temas) || [];
    var registro = (MDS.mias ? MDS.mias.listar() : [])
      .filter(function (r) { return r && r.id; });
    var visibles = [];
    var vistos = Object.create(null);
    registro.forEach(function (r) {
      var enProyecto = temasProyecto.filter(function (t) {
        return t && t.id === r.id;
      })[0];
      vistos[r.id] = true;
      visibles.push({ tema: enProyecto || r, enProyecto: !!enProyecto });
    });
    temasProyecto.forEach(function (t) {
      if (!t || !t.id || vistos[t.id]) return;
      vistos[t.id] = true;
      visibles.push({ tema: t, enProyecto: true });
    });
    var info = $("biblio-mias-info");
    if (info) {
      info.textContent = T("biblioteca.miasCuenta", { n: visibles.length },
             "{n} archivo(s) en este navegador");
    }
    if (!visibles.length) {
      ul.innerHTML = '<li class="ayuda">' +
        esc(T("biblioteca.miasVacio", "Todavía no has añadido ningún archivo.")) + "</li>";
      return;
    }
    Promise.all(visibles.map(function (v) {
      return bibAudioEnDb(v.tema).then(function (ok) {
        v.conAudio = !!(ok || bibAudioLocal(v.tema));
        return v;
      });
    })).then(function (visibles) {
      ul.innerHTML = visibles.map(function (v) {
        var t = v.tema;
        var origen = t.origen;
        var enlace = (origen && (origen.url_audio || origen.url)) || null;
        var etiqueta = v.enProyecto
          ? T("biblioteca.refLocalizada", "Referencia de la biblioteca")
          : T("biblioteca.miasSinProyecto",
              "Música del usuario (sin proyecto activo)");
        /* Acciones: cada una aplicable o escondida; no hay botones que
         * fallen en silencio. «Separar voz e instrumentos» usa el mismo
         * motor por bloques del resto de la aplicación. */
        var acciones = "";
        if (v.conAudio) {
          if (v.enProyecto) {
            acciones += '<button type="button" class="usar" data-id="' + esc(t.id) + '">' +
              esc(T("biblioteca.seleccionarEditor", "Usar en el editor")) + "</button>";
          } else {
            acciones += '<button type="button" class="anadir-musica" data-id="' + esc(t.id) + '">' +
              esc(T("biblioteca.anadirMusica", "Añadir a Música")) + "</button>";
          }
          acciones += '<button type="button" class="separar" data-id="' + esc(t.id) + '">' +
            esc(T("biblioteca.separar", "Separar voz e instrumentos")) + "</button>";
          acciones += '<button type="button" class="descargar-original" data-id="' + esc(t.id) + '">' +
            esc(T("biblioteca.descargarOriginal",
                  "Descargar el archivo original")) + "</button>";
        } else {
          acciones += '<button type="button" class="usar sin-audio" data-id="' + esc(t.id) + '">' +
            esc(T("biblioteca.usarEnEditor", "Usar en el editor")) + "</button>";
          if (enlace) {
            acciones += '<button type="button" class="abrir-fuente" data-url="' + esc(enlace) + '">' +
              esc(T("biblioteca.abrirFuente", "Abrir en la fuente")) + "</button>";
          }
        }
        return '<li class="biblio-item" data-id-tema="' + esc(t.id) + '">' +
          "<div><div><strong>" + esc(t.nombre) + "</strong></div>" +
          '<span class="ayuda">' + esc(etiqueta) + "</span>" +
          (v.conAudio ? "" :
            '<span class="estado pendiente">🔗 ' +
            esc(T("biblioteca.refSinAudio",
                  "localizada, pero el audio no está en este equipo")) + "</span>") +
          (origen ? bibProcedenciaHTML(origen.procedencia) : "") +
          "</div>" +
          '<div class="acciones">' + acciones +
          /* ✕ para quitar ESTA música: borra el registro de «Mis músicas» y
           * su audio de este navegador. Si el archivo forma parte del
           * proyecto activo, el handler hace las mismas preguntas que el
           * ✕ de la sección Música (fragmentos del montaje). */
          '<button type="button" class="quitar-mia" data-id-tema="' + esc(t.id) +
          '" data-nombre="' + esc(t.nombre || "") + '" title="' +
          esc(T("biblioteca.miasQuitar", "Quitar de Mis músicas")) + '">✕</button>' +
          "</div></li>";
      }).join("");
    }).catch(function (e) {
      ul.innerHTML = '<li class="ayuda">' +
        esc(T("biblioteca.miasError", { err: (e && e.message) || e },
            "No se pudo leer el registro de «Mis músicas»: {err}")) + "</li>";
    });
  }

  /* ✕ de una fila de «Mis músicas»: quita el registro y el audio de este
   * navegador. Si el archivo forma parte del proyecto activo, primero se
   * pasa por el mismo camino que el ✕ de la sección Música (avisos de
   * fragmentos del montaje, limpieza del editor): un solo diálogo visible,
   * las mismas preguntas que en Música. Si el usuario cancela ahí, NO se
   * toca «Mis músicas» — o se quedaría un registro sin audio. */
  function biblioQuitarMia(boton) {
    var idT = boton.getAttribute("data-id-tema");
    var nombre = boton.getAttribute("data-nombre") || "";
    if (!idT) return;
    var p = MDS.proyecto.actual;
    var temaProyecto = p && (p.musica.temas || []).filter(function (x) {
      return x && x.id === idT;
    })[0];
    if (temaProyecto) {
      /* Las confirmaciones (fragmentos en uso / borrar del proyecto) las
         pone quitarTemaProyecto. Si cancela, aquí no se hace nada. */
      var quitado = quitarTemaProyecto(temaProyecto);
      if (!quitado) return;
    } else {
      /* Decisión 1: antes de quitar de «Mis músicas» (eso borra el audio de
         este equipo) se ofrece descargar el fichero REAL. La descarga es
         asíncrona porque el audio está en IndexedDB, y si falla el borrado
         se bloquea: no se pierde lo que no se ha podido rescatar. */
      var reg = (MDS.mias ? MDS.mias.listar() : []).filter(function (r) {
        return String(r && r.id) === String(idT);
      })[0] || {};
      /* Incidencia 5: la pregunta es UNA y con tres salidas (Sí / No /
         Cancelar), no un «descarga primero» que obliga a guardar antes de
         poder retirar. `confirmarRetirar` solo retira si la copia queda, o si
         el usuario elige «No». */
      MDS.confirmarRetirar({
        titulo: T("retirar.pregunta",
          "¿Quieres guardar una copia de esta pista en el disco antes de " +
          "quitarla del proyecto?"),
        detalle: T("biblioteca.miasQuitarConfirm", { t: nombre },
          "¿Quitar «{t}» de «Mis músicas»? Su audio se borra de este navegador."),
        alGuardar: function () {
          return MDS.proyecto.audio.obtener(idT).then(function (blob) {
            if (!blob) return null;
            var f = (reg.nombre || nombre || "musica")
              .replace(/[^\w\-]+/g, "_");
            descargar(blob, f);
            return f;
          }, function () { return null; });
        },
        alQuitar: function () {
          if (MDS.mias) MDS.mias.quitar(idT);
          MDS.proyecto.audio.borrar(idT);
          if (MDS.motores.exportacion) MDS.motores.exportacion.limpiarCache();
          biblioPintarMias();
          bibAviso(T("biblioteca.miasQuitada", { t: nombre },
                   "Quitada de «Mis músicas»: {t}."), false);
        }
      });
      return;
    }
  }

  /* Avisos de la Biblioteca, en SU sección.
 *
 * Antes estos mensajes iban a `edAviso()`, que pinta en el bloque de avisos
 * del EDITOR, que está en la sección Música. Pinchar «Descargar música» desde
 * Biblioteca y que el mensaje salga tres pantallas más allá es una forma
 * segura de que nadie lo lea. */
  function bibAviso(texto, esError) {
    var caja = $("biblioteca-avisos-detalle");
    if (!caja) return;
    caja.innerHTML = '<p class="' + (esError ? "aviso" : "ayuda") + '">' +
                     esc(texto) + "</p>";
    /* Los avisos de error se quedan: son el estado actual. Los otros se van
     * solos, para no dejar la sección llena de mensajes viejos. */
    if (!esError) {
      try {
        setTimeout(function () {
          if (caja.textContent.indexOf(texto) >= 0) caja.innerHTML = "";
        }, 7000);
      } catch (e) { /* sin temporizador: el mensaje se queda */ }
    }
  }

  /* Exportada: el editor musical avisa AQUÍ cuando «De la biblioteca» está
     vacío y te manda a esta pestaña a añadir piezas. El aviso se va solo. */
  window.bibAviso = bibAviso;

  /* ------------------------------------------------------------------
   * Consultar la fuente
   *
   * Lee el CATÁLOGO. No descarga audio, no guarda nada en la Pi y no memoriza
   * nada entre sesiones: cada vez que se pulsa se vuelve a preguntar a la
   * fuente, porque su contenido puede haber cambiado y hay que verlo.
   * ------------------------------------------------------------------ */
  function biblioConsultar(ev) {
    var M = bibMotores();
    var btn = $("biblio-consultar");
    var est = $("biblio-estado");
    var f = bibFuenteActiva();
    if (!M.F || !f) return;
    /* Botón «Consultar la fuente»: llega como EVENTO y se lee la carpeta en
     * la que se está. Desde una subcarpeta llega su ID (string) y se lee esa.
     * La URL no la pone nunca quien llama: el servidor la deriva del id. */
    var carpeta = (typeof ev === "string") ? ev : "";
    if (!f.configurada) {
      BIB.consulta = { estado: "NO_CONFIGURADA", n: null,
                       fecha: new Date().toISOString() };
      if (est) est.textContent = bibEstadoConsulta();
      return;
    }
    if (!f.tipo) { BIB.consulta = { estado: 'SIN_TIPO', n: null, error: 'fuente sin tipo', fecha: new Date().toISOString() }; return; }
    var ad = M.F.ADAPTADORES[f.tipo];
    if (!ad || !ad.listar) {
      BIB.consulta = { estado: "NO_DISPONIBLE", n: null,
                       fecha: new Date().toISOString() };
      if (est) est.textContent = T("biblioteca.tipoSinSoporte",
                                   "Este tipo de fuente todavía no se sabe leer.");
      return;
    }
    if (btn) btn.disabled = true;
    if (est) est.textContent = T("biblioteca.consultando", "Consultando…");

    /* El `pedir` es lo único que toca la red, y va al servidor, que decide qué
     * URL se lee. Nunca se manda una URL desde aquí: solo el id de la fuente y,
     * si se ha navegado hacia dentro, el id de la subcarpeta (un id de Drive,
     * nunca una dirección). */
    function pedir(subcarpeta) {
      return fetch("api/biblioteca/leer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: f.id, carpeta: subcarpeta || "" })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) {
          return { ok: false,
                   acceso_requerido: /sesión|acceso|login/i.test((j && j.error) || ""),
                   error: (j && (j.error || j.codigo)) || "sin respuesta" };
        }
        return { ok: true, texto: j.texto || "", tipo: j.tipo };
      });
    }

    ad.listar(f, pedir, carpeta).then(function (r) {
      var antes = BIB.inventario;
      var nuevo = null;
      if (r.ok) {
        nuevo = M.B.inventario(f.id, r.elementos,
                               { nombre: f.nombre, tipo: f.tipo,
                                 estado_fuente: "DISPONIBLE",
                                 fecha: new Date().toISOString() });
      }
      var evaluada = M.F.evaluar(f, {
        ok: r.ok,
        acceso_requerido: r.acceso_requerido,
        error: r.error,
        fecha: new Date().toISOString(),
        elementos: nuevo ? nuevo.total : undefined,
        cambiado: (nuevo && antes) ? M.B.comparar(antes, nuevo).cambio : false
      });
      BIB.fuentes = BIB.fuentes.map(function (x) {
        return x.id === evaluada.id ? evaluada : x;
      });
      BIB.consulta = { estado: evaluada.estado, fecha: new Date().toISOString(),
                       n: nuevo ? nuevo.total : null };
      BIB.inventario = nuevo;
      /* Subcarpetas de lo que acaba de leerse. Si ha fallado, no hay lista y
       * se vacía: enseñar las carpetas de la carpeta anterior junto al error
       * sería decir que siguen ahí. */
      BIB.carpetas = (r && r.ok && r.carpetas) ? r.carpetas : [];
      /* Árbol: se APUNTA lo que se ha leído en cada nivel, para que la pantalla
       * pueda enseñar el camino entero —raíz, carpeta, subcarpeta…— y no solo
       * el nivel en el que se está. Antes había que entrar y salir, y al
       * entrar en una subcarpeta se perdía de vista el resto.
       *
       * No se lee nada nuevo: solo se guarda lo que ya se había leído, y un
       * nivel al que se vuelve no se pide otra vez. */
      if (typeof carpeta === "string") {
        if (!BIB.niveles) BIB.niveles = {};
        /* El nombre de cada subcarpeta se guarda aquí: al repintar el árbol sin
           volver a pedirlo a la fuente, las filas se nombran desde aquí y no
           desde el DOM. */
        var nombres = {};
        (BIB.carpetas || []).forEach(function (c) { nombres[c.id_externo] = c.nombre; });
        BIB.niveles[carpeta] = {
          carpetas: (BIB.carpetas || []).slice(),
          piezas: nuevo ? nuevo.elementos.slice() : [],
          nombres: nombres,
          leido: !!(r && r.ok),
          /* El motivo del fallo viaja aquí: la fila del árbol lo enseña. */
          error: (r && r.error) || null
        };
        /* El nivel que se acaba de leer queda abierto: quien lo ha pedido lo
           quiere ver. Los que no se han pedido siguen plegados. */
        if (r && r.ok) BIB.abiertos[carpeta] = true;
      }
      pintarFuentes();
      /* La línea de estado la pinta `biblioPintarInventario` (con
       * `bibEstadoConsulta`), no aquí: así se vuelve a traducir al cambiar de
       * idioma y al volver a la sección. */
      biblioPintarInventario();
      biblioGuardarEstado(evaluada, r.error || null);
      if (btn) btn.disabled = false;
    }).catch(function (e) {
      var motivo = (e && e.message) || String(e);
      if (e && e.stack) console.error("[MDS Biblioteca] Error real:", e.stack);
      BIB.consulta = { estado: "ERROR", n: null, error: motivo,
                       fecha: new Date().toISOString() };
      /* El árbol también se entera: sin marcar el nivel, la carpeta se
         quedaba en «Abriendo…» para siempre cuando la petición fallaba
         (servidor caído, red caída…). Se marca el fallo y se repinta. */
      if (!BIB.niveles) BIB.niveles = {};
      BIB.niveles[carpeta] = { carpetas: [], piezas: [], nombres: {},
                               leido: false, error: motivo };
      if (est) est.textContent = bibEstadoConsulta();
      if (btn) btn.disabled = false;
      biblioPintarInventario();
    });
  }

  /* ------------------------------------------------------------------
   * Navegar por dentro de una fuente
   *
   * Una biblioteca de verdad está organizada en carpetas: la de arriba tiene
   * subcarpetas y dentro de cada una están los MP3. Enseñar esas carpetas como
   * si fueran canciones (que es lo que hacía) no lleva a ninguna parte, y
   * leerlas todas de una vez sería cientos de peticiones para una lista que
   * además no cabría en pantalla. Por eso la entrada es la carpeta y se entra
   * de una en una, con el botón «Volver atrás».
   * ------------------------------------------------------------------ */
  function biblioEntrar(idCarpeta, li) {
    if (!idCarpeta) return;
    var fuerte = li ? li.querySelector("strong") : null;
    var nombre = fuerte ? String(fuerte.textContent || "").trim() : "";
    var nivel = (BIB.niveles || {})[idCarpeta];
    /* Si el nivel ya estaba leído, se entra SIN volver a pedirlo a la fuente:
     * abrir y cerrar el árbol no debe costing red. */
    var pedido = !nivel || !nivel.leido;
    if (nombre && nivel) nombre = nivel.nombre || nombre;
    if (!BIB.ruta) BIB.ruta = [];
    /* Reentrar en una carpeta que ya está en el camino no apila dos veces: se
     * recorta el camino a ese punto. */
    var yaEsta = BIB.ruta.map(function (n) { return n.id; }).indexOf(idCarpeta);
    BIB.ruta = yaEsta >= 0 ? BIB.ruta.slice(0, yaEsta + 1)
                           : BIB.ruta.concat([{ id: idCarpeta, nombre: nombre }]);
    if (pedido || !(BIB.inventario && BIB.inventario.elementos)) {
      biblioConsultar(idCarpeta);
    } else {
      var guardados = (BIB.niveles || {})[idCarpeta];
      BIB.inventario = bibInventarioDe(guardados.piezas);
      BIB.carpetas = guardados.carpetas;
      pintarFuentes();
      biblioPintarInventario();
    }
  }

  /* Reconstruye el inventario desde una lista de piezas ya leída. */
  function bibInventarioDe(piezas) {
    var M = bibMotores();
    var f = bibFuenteActiva();
    if (!M.B || !f) return null;
    return M.B.inventario(f.id, piezas,
                          { nombre: f.nombre, tipo: f.tipo,
                            estado_fuente: "DISPONIBLE",
                            fecha: new Date().toISOString() });
  }

  function biblioVolver() {
    var ruta = BIB.ruta || [];
    if (!ruta.length) return;
    ruta.pop();
    /* Cadena vacía = raíz de la fuente configurada (la que puso el admin). */
    biblioConsultar(ruta.length ? ruta[ruta.length - 1].id : "");
  }

  /* Abrir la carpeta en Drive, en otra pestaña. MDS no entra en ella: solo
   * pasa el enlace, igual que con las piezas. */
  function biblioAbrirCarpeta(idCarpeta) {
    var f = bibFuenteActiva();
    var M = bibMotores();
    var ad = (f && M.F) ? M.F.ADAPTADORES[f.tipo] : null;
    var url = (ad && ad.urlCarpeta) ? ad.urlCarpeta(f, idCarpeta) : "";
    if (url) window.open(url, "_blank", "noopener");
    else bibAviso(T("biblioteca.sinEnlace", "Esta pieza no tiene dirección directa."), true);
  }

  /* El estado de la última comprobación se guarda en la Raspberry: son tres
   * datos pequeños (id, estado, fecha) y permite decir «esto se miró ayer» sin
   * volver a preguntar. NO es el inventario: eso se vuelve a leer siempre. */
  function biblioGuardarEstado(f, error) {
    if (!f) return;
    fetch("api/biblioteca/config", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
      credentials: "same-origin",
      body: JSON.stringify({ fuentes: [{
        id: f.id, url: f.url, estado: f.estado,
        ultima_comprobacion: f.ultima_comprobacion,
        ultimo_error: error || null, elementos: f.elementos
      }] })
    }).then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.ok) {
          BIB.config = { fuentes: j.fuentes };
          BIB.fuentes = bibMotores().F.fusionar(BIB.config);
          pintarFuentes();
        }
      }).catch(function () { /* sin permiso o sin red: se queda como estaba */ });
  }

  /* ------------------------------------------------------------------
   * «Usar en proyecto»
   *
   * Esto NO descarga nada. Crea una REFERENCIA dentro del proyecto: de qué
   * fuente viene, su identificador, su dirección y los metadatos que la fuente
   * dio. El proyecto no lleva el archivo de audio.
   *
   * La pieza aparece en «Mis músicas» con su procedencia, para poder usarla en
   * el editor. Para ANALIZARLA o ESCUCHARLA hace falta el archivo, y eso se
   * consigue con «Descargar música», que es otra cosa y pide confirmación.
   * ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------
   * Escuchar una pieza de la fuente externa
   *
   * Una pieza de la biblioteca es una REFERENCIA: el archivo no está en este
   * equipo. Se puede escuchar si la fuente lo sirve en streaming y el
   * navegador lo admite; si no, se dice con claridad en vez de dejar un
   * botón que no hace nada. Nada se descarga al escuchar.
   * ------------------------------------------------------------------ */
  var bibAudio = null;
  function bibEscuchar(pieza, fuente) {
    var M = bibMotores();
    var ad = M.F.ADAPTADORES[fuente.tipo];
    var url = (ad && ad.urlDescarga) ? ad.urlDescarga(fuente, pieza.id_externo) : "";
    if (!url) {
      bibAviso(T("biblioteca.escucharNoHay",
        "Esta fuente no da una dirección de audio para escuchar. Ábrela en su catálogo."),
        true);
      return;
    }
    bibPararEscucha();
    try {
      bibAudio = new Audio();
      bibAudio.src = url;
      bibAudio.preload = "none";
      bibAudio.addEventListener("error", function () {
        bibAviso(T("biblioteca.escucharNoSePudo",
          "No se ha podido reproducir: la fuente no sirve el audio o el navegador lo bloquea. " +
          "Se puede abrir en su catálogo o descargar la música."), true);
      });
      var promesa = bibAudio.play();
      if (promesa && promesa.catch) {
        promesa.catch(function () {
          bibAviso(T("biblioteca.escucharNoSePudo",
            "No se ha podido reproducir: la fuente no sirve el audio o el navegador lo bloquea. " +
            "Se puede abrir en su catálogo o descargar la música."), true);
        });
      }
    } catch (e) {
      bibAviso(T("biblioteca.escucharNoSePudo",
        "No se ha podido reproducir: este navegador no lo permite."), true);
    }
  }

  function bibPararEscucha() {
    if (bibAudio) { try { bibAudio.pause(); } catch (e) {} bibAudio = null; }
  }

  /* ----------------------------- MULTIPISTA -----------------------------
   *
   * Gestión de sesiones de edición multipista. Cada sesión contiene un array
   * de pistas independientes, cada una con su archivo MP3, nombre, duración y
   * posición temporal. La reproducción sincronizada usa el mismo Audio() que
   * ya existía (bibEscucha), por lo que no se añade nueva dependencia.
   *
   * LIMITACIONES ACTUALES (para completar después):
   * - No hay mezcla ni volumen por pista todavía.
   * - La reproducción sincronizada depende de que los archivos MP3 tengan
     la misma duración o se corta el más corto.
   * - No hay ecualización, soloización ni efectos todavía.
   * - El almacenamiento en LocalStorage dura solo sesión actual.
   * - No hay botón en la UI todavía (se añade en la sección 6.2).
   * - No hay guarda en disco ni persistencia entre recargas.
   * ----------------------------- MULTIPISTA ----------------------------- */
  MDS.multiplay = {
    sesiones: {},      // { titulo: { pistas: [...], actual: id } }
    sesionActual: null,
    zoom: 1,           // 1 = 100%, 2 = 200%, 0.5 = 50%

    /* Estado de edición, al estilo del de Audacity */
    herramienta: 'seleccion',   // seleccion | dibujo | envolvente | fundido
    seleccion: null,            // { desde, hasta } en segundos de la linea de tiempo
    clipSeleccionado: null,
    posicionCursor: 0,
    portapapeles: null,         // [{ pista, nombre, clip }]
    arrastre: null,             // lo que se esta arrastrando ahora mismo
    reproduciendo: false,
    /* Posición del último clic en la onda (para pegar ahí con Cmd+V) */
    ultimoClickPos: null,
    /* ID de la pista del último clic (para pegar en esa pista con Cmd+V) */
    ultimoClickPista: null,
    /* Pila de cambios. Cada entrada es una foto de la sesión SIN los buffers:
       los buffers no se copian (son grandes y no se tocan al editar), se
       guardan por identificador y se vuelven a poner al restaurar. */
    pilaDeshacer: [],
    pilaRehacer: [],
    MAX_PILA: 60,
    clipId: 1,                  // contador para ids de clip
    pistaId: 1,

    /* iniciarSesion(titulo) -> sesión
     * Crea una nueva sesión o recupera la existente con ese título. */
    iniciarSesion: function (titulo) {
      if (!titulo) return null;
      if (this.sesiones[titulo]) {
        this.sesionActual = this.sesiones[titulo];
        return this.sesionActual;
      }
      var sesion = {
        pistas: [],
        titulo: titulo,
        creado: new Date().toISOString()
      };
      this.sesiones[titulo] = sesion;
      this.sesionActual = sesion;
      return sesion;
    },

    /* anyadirPista(rutaArchivo, nombre, duracion) -> idPista
     * Añade una pista MP3 a la sesión actual. Devuelve el id de la pista. */
    anyadirPista: function (rutaArchivo, nombre, duracion) {
      if (!this.sesionActual) return null;
      var id = 'mpista_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
      this.sesionActual.pistas.push({
        id: id,
        nombre: nombre || rutaArchivo.split('/').pop().replace('.mp3', ''),
        duracion: duracion || 0,
        archivo: rutaArchivo,
        seleccionada: false,
        posicion: 0,
        /* Selección y arrastre por pista (independiente por pista) */
        seleccion: null,       // { desde, hasta } en segundos
        arrastre: null,        // estado de arrastre en esta pista
        /* Se escriben aquí y no se dejan a `undefined`: una pista sin volumen
         * explícito obliga a que cada consumidor se acuerde del 1 por su
         * cuenta, y el que se olvide suena distinto de como está puesto. La
         * lista de clips también nace vacía y no nula, por lo mismo. Los
         * campos del mezclador (silencio, solo, paneo) nacen con su valor
         * neutro por el mismo motivo: hoy el motor y los botones M/S los
         * tratan igual que un `undefined`, pero escritos aquí ningún
         * consumidor tiene que recordar el valor por su cuenta. */
        volumen: 1,
        clips: [],
        silencio: false,
        solo: false,
        pan: 0,
        audio: null           // elemento Audio que se creará bajo demanda
      });
      return id;
    },

    /* seleccionarPista(id) -> undefined
     * Selecciona una pista y deselecciona las demás de la sesión actual. */
    seleccionarPista: function (id) {
      if (!this.sesionActual) return;
      this.sesionActual.pistas.forEach(function (p) {
        p.seleccionada = (p.id === id);
      });
    },

    /* reproducirPista(id) -> Audio|null
     * Reproduce la pista indicada. Si ya está reproduciendo otra, la para primero.
     * Devuelve el elemento Audio creado. */
    reproducirPista: function (id) {
      if (!this.sesionActual) return null;

      // Detener la pista que estuviera sonando
      this.detenerTodas();

      var pista = this.sesionActual.pistas.find(function (p) { return p.id === id; });
      if (!pista) return null;

      // Si ya tiene elemento Audio creado, reutilízalo
      if (pista.audio && !pista.audio.paused) {
        pista.audio.currentTime = pista.posicion;
        pista.audio.play();
        return pista.audio;
      }

      // Crear nuevo elemento Audio reutilizando la lógica de bibEscucha
      var audio = new Audio();
      audio.src = pista.archivo;
      audio.preload = "none";

      audio.addEventListener("error", function () {
        console.error(T('audio.errorCargar'), pista.archivo);
      });

      audio.addEventListener("timeupdate", function () {
        // Actualizar posición temporal mientras suena
        var p = pista;
        p.posicion = audio.currentTime;
      });

      pista.audio = audio;
      audio.play();
      return audio;
    },

    /* dibujarFormaDeOnda(pista, canvas) -> undefined
     * Dibuja la forma de onda real de una pista en un canvas usando
     * la API Web Audio. Si no se puede decodificar, muestra una línea plana. */
    dibujarFormaDeOnda: function (pista, canvas) {
      if (!canvas) return;
      var ctx = canvas.getContext('2d');
      var ancho = canvas.width;
      var alto = canvas.height;
      ctx.clearRect(0, 0, ancho, alto);
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(0, 0, ancho, alto);
      ctx.fillStyle = '#888';
      ctx.font = '10px sans-serif';
      ctx.fillText(pista.nombre, 4, alto / 2);
      if (!pista.archivo) return;

      // Decodificar audio para obtener datos reales de la forma de onda
      try {
        var audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        fetch(pista.archivo)
          .then(function (response) { return response.arrayBuffer(); })
          .then(function (arrayBuffer) { return audioCtx.decodeAudioData(arrayBuffer); })
          .then(function (buffer) {
            var datos = buffer.getChannelData(0);
            var paso = Math.max(1, Math.floor(datos.length / ancho));
            ctx.fillStyle = '#e8e8e8';
            ctx.fillRect(0, 0, ancho, alto);
            ctx.fillStyle = '#3498db';
            var medio = alto / 2;
            for (var x = 0; x < ancho; x++) {
              var inicio = Math.floor(x * paso);
              var min = 1.0, max = -1.0;
              for (var i = 0; i < paso && inicio + i < datos.length; i++) {
                var v = datos[inicio + i];
                if (v < min) min = v;
                if (v > max) max = v;
              }
              var y1 = medio + (min * medio * 0.9);
              var y2 = medio + (max * medio * 0.9);
              ctx.fillRect(x, y1, 1, Math.max(1, y2 - y1));
            }
            if (audioCtx.state !== 'closed') { audioCtx.close(); }
          })
          .catch(function () {
            ctx.fillStyle = '#e8e8e8';
            ctx.fillRect(0, 0, ancho, alto);
            ctx.fillStyle = '#888';
            ctx.fillText(T('audio.formaOndaNoDisponible'), 4, alto / 2);
          });
      } catch (e) {
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(0, 0, ancho, alto);
        ctx.fillStyle = '#888';
        ctx.fillText(T('audio.formaOndaNoDisponible'), 4, alto / 2);
      }
    },

    /* dibujarMarcaTemporal(canvas, posicion, duracion) -> undefined
     * Dibuja una línea vertical que indica la posición de reproducción. */
    dibujarMarcaTemporal: function (canvas, posicion, duracion) {
      if (!canvas) return;
      var ctx = canvas.getContext('2d');
      var ancho = canvas.width;
      var alto = canvas.height;
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(0, 0, ancho, alto);
      if (duracion > 0) {
        var x = (posicion / duracion) * ancho;
        ctx.fillStyle = 'rgba(231, 76, 60, 0.6)';
        ctx.fillRect(x - 1, 0, 2, alto);
      }
    },

/* ==================================================================
       MULTIPISTA — dibujo ymanejo con la disposición de Audacity
       ------------------------------------------------------------------
       Aquí vive todo lo que hace que esto semaneje como Audacity: el
       panel de control de cada pista a la izquierda (nombre, silencio,
       solo, ganancia, panorama), la regla de tiempo arriba, las ondas
       con sus fundidos dibujados y los tiradores para recortarlos, y
       las cuatro herramientas (selección, dibujo, envolvente, fundido).

       El estado nuevo que se guarda por sesión es:
         herramienta  : 'seleccion' | 'dibujo' | 'envolvente' | 'fundido'
         seleccion    : { desde, hasta }  en segundos de la línea de tiempo
         portapapeles : { pistaId, clip }   para copiar y pegar
       ================================================================== */

    /* ---- utilidades de tiempo, como las muestra Audacity ---- */
    formatoTiempo: function (seg) {
      if (typeof seg !== 'number' || !isFinite(seg) || seg < 0) seg = 0;
      var m = Math.floor(seg / 60);
      var s = seg - m * 60;
      var entero = Math.floor(s);
      var milis = Math.round((s - entero) * 1000);
      if (milis === 1000) { entero += 1; milis = 0; }
      return m + ':' + (entero < 10 ? '0' : '') + entero + '.' +
        (milis < 100 ? (milis < 10 ? '00' : '0') : '') + milis;
    },

    /* ---- cuánto dura la mezcla, en segundos ---- */
    duracionSesion: function () {
      var s = this.sesionActual;
      if (!s) return 0;
      var max = 0;
      s.pistas.forEach(function (p) {
        if (!p) return;
        (p.clips || []).forEach(function (c) {
          if (!c) return;
          var f = c.posicion + (c.duracion || 0);
          if (f > max) max = f;
        });
      });
      return max;
    },

    /* volumenEfectivoPista(p, haySolo) -> número
     *
     * M y S de verdad. Antes los botones solo cambiaban `p.silencio` y
     * `p.solo` y repintaban: el motor leía `pista.volumen` y de los dos
     * botones no sabía nada, así que M y S no se oían hasta la siguiente
     * reproducción (y el deslizador de ganancia los pisaba en caliente).
     * Orden de precedencia, como en Audacity y como en el Editor musical:
     *   1) M (silencio) manda sobre todo;
     *   2) si hay ALGUNA pista en S, las que no estén en S quedan mudas;
     *   3) y por último el volumen de la pista. */
    volumenEfectivoPista: function (p, haySolo) {
      if (!p) return 0;
      if (p.silencio) return 0;
      if (haySolo === undefined) {
        var s = this.sesionActual;
        haySolo = !!(s && s.pistas && s.pistas.some(function (x) {
          return x && x.solo;
        }));
      }
      if (haySolo && !p.solo) return 0;
      var v = (typeof p.volumen === "number" && isFinite(p.volumen))
        ? p.volumen : 1;
      return v < 0 ? 0 : v;
    },

    /* aplicarMezclaEnVivo() -> bool
     * Recalcula el volumen efectivo de TODAS las pistas y lo aplica a los
     * nodos que están sonando ahora mismo. Es lo que ejecutan M y S al
     * pulsarse, y lo que usa el deslizador de ganancia: el cambio se oye
     * al instante, sin parar ni rearrancar la reproducción. */
    aplicarMezclaEnVivo: function () {
      var Motor = window.MDS && window.MDS.multiplayMotor;
      var s = this.sesionActual;
      if (!Motor || !Motor.reproduciendo || !s) return false;
      var haySolo = !!(s.pistas || []).some(function (x) {
        return x && x.solo;
      });
      var self = this;
      (s.pistas || []).forEach(function (p) {
        if (p) Motor.setVolumenPista(p.id, self.volumenEfectivoPista(p, haySolo));
      });
      return true;
    },

    /* píxeles por segundo del dibujo actual */
    pxPorSegundo: function () {
      var base = this.zoom || 1;
      return 30 * base;
    },

    /* segundos <-> píxeles sobre la pista más ancha */
    segundosAX: function (seg) { return seg * this.pxPorSegundo(); },
    xASegundos: function (x) { return x / this.pxPorSegundo(); },

    /* ---------- Deshacer y repetir ---------- */

    /* foto() -> objeto
     * Una copia de la sesión sin los buffers de audio. Los buffers van aparte,
     * en un mapa por identificador de clip: son de varios megas y las
     * ediciones no los tocan, asi que copiarlos en cada paso haria que
     * deshacer acabara con la memoria llena. */
    foto: function () {
      var self = this;
      var s = this.sesionActual;
      if (!s) return null;
      var buffers = {};
      var pistas = s.pistas.map(function (p) {
        return {
          id: p.id, nombre: p.nombre,
          volumen: p.volumen, pan: p.pan, silencio: p.silencio, solo: p.solo,
          altura: p.altura,
          clips: (p.clips || []).map(function (c) {
            if (c.buffer && c.buffer.sampleRate) {
              buffers[c.id] = c.buffer;
            }
            var copia = self.clonarClip(c);
            delete copia.buffer;
            delete copia._elementoOnda;
            return copia;
          })
        };
      });
      return {
        pistas: pistas, buffers: buffers,
        duracion: s.duracion, titulo: s.titulo,
        clipSeleccionado: this.clipSeleccionado
      };
    },

    /* restaurar(f) -> undefined
     * Vuelve a poner la sesión como estaba en esa foto. */
    restaurar: function (f) {
      if (!f) return;
      var self = this;
      var s = this.sesionActual;
      if (!s) return;
      /* Los clips que existen ahora y no estaban en la foto sueltan su buffer;
       * si no, cada deshacer dejaría el audio de un clip que ya no está
       * ocupando memoria para siempre. */
      var vistos = {};
      f.pistas.forEach(function (p) {
        p.clips.forEach(function (c) { vistos[c.id] = true; });
      });
      s.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (!vistos[c.id] && c.buffer) { c.buffer = null; }
        });
      });
      s.pistas = f.pistas.map(function (p) {
        p.clips = (p.clips || []).map(function (c) {
          if (f.buffers[c.id]) c.buffer = f.buffers[c.id];
          c._pistaId = p.id;
          return c;
        });
        return p;
      });
      s.duracion = f.duracion;
      s.titulo = f.titulo;
      this.clipSeleccionado = f.clipSeleccionado;
      this.zoom = this.zoom;
      this.actualizarPistasUI();
      self.actualizarBarraEstado();
    },

    /* recordar(motivo) -> undefined
     * Guarda el estado de AHORA para poder deshacerlo. Se llama ANTES de
     * cambiar algo: lo que se guarda es a lo que se quiere volver.
     *
     * Si el motivo es el mismo que el anterior, se cambia la foto en vez de
     * apilar otra: arrastrar el raton produce cientos de pasos y deshacer
     * uno a uno seria inservible. */
    recordar: function (motivo) {
      var f = this.foto();
      if (!f) return;
      f.motivo = motivo || 'cambio';
      var pila = this.pilaDeshacer;
      if (pila.length && pila[pila.length - 1].motivo === f.motivo) {
        pila[pila.length - 1] = f;
      } else {
        pila.push(f);
        if (pila.length > this.MAX_PILA) pila.shift();
      }
      /* Anyadir algo nuevo deshace lo que habia para rehacer: la historia
       * del futuro ya no existe. */
      this.pilaRehacer.length = 0;
    },

    /* motivoTexto(motivo) -> texto visible del historial
     * El motivo interno se guarda tal cual (es la clave con la que se
     * agrupan los pasos del historial); aquí se traduce SOLO al mostrarlo. */
    motivoTexto: function (motivo) {
      if (!motivo) return T('editar.motivoCambio');
      return T('multiplay.motivo.' + String(motivo).split(' ').join('_'), motivo);
    },

    /* deshacer() -> bool */
    deshacer: function () {
      if (!this.pilaDeshacer.length) {
        this.mensaje(T('editar.noHayNadaDeshacer'), 'error');
        return false;
      }
      var f = this.pilaDeshacer.pop();
      this.pilaRehacer.push(this.foto());
      this.restaurar(f);
      this.mensaje(T('editar.deshucho') + this.motivoTexto(f.motivo), 'ok');
      return true;
    },

    /* rehacer() -> bool */
    rehacer: function () {
      if (!this.pilaRehacer.length) {
        this.mensaje(T('editar.noHayNadaRepetir'), 'error');
        return false;
      }
      var f = this.pilaRehacer.pop();
      this.pilaDeshacer.push(this.foto());
      this.restaurar(f);
      this.mensaje(T('editar.repetido') + this.motivoTexto(f.motivo), 'ok');
      return true;
    },

    /* Forget the history: when a session is loaded or created anew. */
    olvidar: function () {
      this.pilaDeshacer.length = 0;
      this.pilaRehacer.length = 0;
    },

    /* clonarClip(clip) -> copia
     * Copia un clip conservando su audio. No se puede usar JSON para esto: un
     * AudioBuffer se serializa como "{}" y el duplicado se quedaba mudo. Aqui
     * se copian los datos y el buffer se comparte por referencia, que es justo
     * lo que se quiere: es el mismo sonido. */
    clonarClip: function (clip) {
      var copia = {};
      for (var k in clip) {
        if (!Object.prototype.hasOwnProperty.call(clip, k)) continue;
        if (k === 'envolvente' && Array.isArray(clip.envolvente)) {
          copia.envolvente = clip.envolvente.map(function (pt) {
            return { t: pt.t, g: pt.g };
          });
        } else {
          copia[k] = clip[k];
        }
      }
      return copia;
    },

    nuevoIdClip: function () {
      return 'clip_' + Date.now() + '_' + (++this.clipId) +
        '_' + Math.random().toString(36).slice(2, 6);
    },

    /* Atajo seguro: crear un <div> con clases y contenido de una vez. */
    crear: function (etiqueta, clase, texto) {
      var e = document.createElement(etiqueta);
      if (clase) e.className = clase;
      if (texto !== undefined && texto !== null) e.textContent = texto;
      return e;
    },

    /* actualizarPistasUI() -> undefined
     * Redibuja pistas, regla y barra de estado con el aspecto de Audacity. */
    actualizarPistasUI: function () {
      var self = this;
      var contenedor = document.getElementById('multiplay-pistas');
      if (!contenedor) return;
      var sesion = this.sesionActual;
      var pistas = sesion ? sesion.pistas : [];
      var dur = this.duracionSesion();
      var regla = document.getElementById('multiplay-timeline');
      if (regla) regla.style.display = pistas.length ? '' : 'none';

      /* Ancho común: todas las pistas miden lo mismo, como en Audacity, para
       * que la regla de arriba cuadre con las ondas de abajo. */
      var anchoTotal = Math.max(this.segundosAX(dur) + 80, 600);
      /* Se guarda en el objeto porque la regla lo necesita: tiene que medir lo
       * mismo que las pistas para que sus marcas de tiempo caigan donde toca al
       * desplazar. Antes era una variable local y la regla se dibujaba al ancho
       * de la ventana, así que se quedaba atrás. */
      this.anchoTotal = anchoTotal;
      contenedor.innerHTML = '';
      if (!pistas.length) {
        var vacio = this.crear('div', 'aud-vacio');
        vacio.textContent = T('multipista.sinPistas');
        contenedor.appendChild(vacio);
        this.dibujarReglaTemporal();
        this.actualizarBarraEstado();
        if (this.pintarInspectorMuestras) this.pintarInspectorMuestras();
        if (this._refrescarSesiones) this._refrescarSesiones();
        return;
      }

      pistas.forEach(function (p) {
        contenedor.appendChild(self.filaPista(p, anchoTotal, dur));
      });

      this.dibujarReglaTemporal();
      this.actualizarBarraEstado();
      if (this.pintarInspectorMuestras) this.pintarInspectorMuestras();
      if (this._refrescarSesiones) this._refrescarSesiones();
    },

    /* filaPista(pista, anchoTotal, duracion) -> <div>
     * Una pista completa: panel de control a la izquierda, onda a la derecha. */
    filaPista: function (p, anchoTotal, duracion) {
      var self = this;
      var fila = this.crear('div', 'aud-pista');
      /* La altura la fija el deslizador del panel; si no se ha tocado, manda
       * el mínimo del CSS, para que el panel de control nunca se corte.
       *
       * Aquí se pone el tamaño y NADA MÁS: la fila se está construyendo ahora
       * mismo y su onda se dibuja justo después. Llamar a `ponerAlturaPista`
       * (que repinta) desde aquí creaba un bucle: repintar busca la caja, no la
       * encuentra porque la fila aún no está colgada, pide reconstruir todo, y
       * reconstruir vuelve a pasar por aquí. */
      if (p.altura) fila.style.minHeight = Math.max(0, p.altura) + 'rem';

      /* ---- Panel de control (lo de la izquierda en Audacity) ---- */
      var panel = this.crear('div', 'aud-panel');

      var nombre = this.crear('input', 'aud-pista-nombre');
      nombre.type = 'text';
      nombre.value = p.nombre || '';
      nombre.title = T('multiplay.pistaNombre', 'Nombre de la pista');
      nombre.addEventListener('change', function () {
        p.nombre = nombre.value;
        self.actualizarPistasUI();
      });
      panel.appendChild(nombre);

      /* Silencio y solo, como los botones M y S de Audacity */
      var botones = this.crear('div', 'aud-botones');
      var bM = this.crear('button', 'aud-btn-m' + (p.silencio ? ' aud-activo' : ''), 'M');
      bM.title = T('multiplay.pistaSilenciar', 'Silenciar esta pista');
      bM.setAttribute('data-pista', p.id);
      bM.addEventListener('click', function (e) {
        e.stopPropagation();
        self.recordar('silenciar');
        p.silencio = !p.silencio;
        self.actualizarPistasUI();
        /* M de verdad: se aplica a los nodos que están sonando. Antes solo
           se repintaba el botón y el cambio no se oía hasta rearrancar. */
        self.aplicarMezclaEnVivo();
      });
      var bS = this.crear('button', 'aud-btn-s' + (p.solo ? ' aud-activo' : ''), 'S');
      bS.title = T('multiplay.pistaSolo', 'Escuchar solo esta pista');
      bS.setAttribute('data-pista', p.id);
      bS.addEventListener('click', function (e) {
        e.stopPropagation();
        self.recordar('solo');
        p.solo = !p.solo;
        self.actualizarPistasUI();
        /* S de verdad: con alguna pista en S, el resto se apaga en caliente
           y la de S vuelve a su volumen. */
        self.aplicarMezclaEnVivo();
      });
      botones.appendChild(bM);
      botones.appendChild(bS);
      /* X para retirar la pista de la sesión, como en el Editor musical.
         Quita la pista de Multipista y suelta sus nodos de audio; el
         archivo original y el resto de pistas quedan como estaban. */
      var bX = this.crear('button', 'aud-btn-x', '✕');
      bX.title = T('multiplay.pistaEliminar',
                   'Eliminar esta pista (no borra el archivo original)');
      bX.setAttribute('aria-label', T('multiplay.pistaEliminar',
                   'Eliminar esta pista (no borra el archivo original)'));
      bX.setAttribute('data-pista', p.id);
      bX.addEventListener('click', function (e) {
        e.stopPropagation();
        self.recordar('eliminarPista');
        var estaba = self.sesionActual && self.sesionActual.pistas.length;
        self.eliminarPista(p.id);
        if (estaba !== undefined) {
          self.actualizarPistasUI();
          self.actualizarBarraEstado();
          self.mensaje(T('multiplay.pistaEliminada',
            'Pista eliminada de la sesión (deshacer con el botón de deshacer; ' +
            'el archivo original no se borra)'), 'ok');
        }
      });
      botones.appendChild(bX);
      panel.appendChild(botones);

      /* Ganancia y panorama */
      var deslizadores = this.crear('div', 'aud-deslizadores');
      var cajaGan = this.crear('div', 'aud-deslizador');
      var etqGan = this.crear('span', null, T('multiplay.ganancia'));
      var gan = this.crear('input');
      gan.type = 'range';
      gan.min = '0'; gan.max = '2'; gan.step = '0.01';
      gan.value = typeof p.volumen === 'number' ? p.volumen : 1;
      gan.title = T('multiplay.ganancia.title', 'Ganancia de la pista');
      /* Se recuerda una sola vez por arrastre, no en cada pixel: sin esto la
       * pila se llenaba de miles de pasos y deshacer era inutil. */
      var yaRecordado = false;
      gan.addEventListener('pointerdown', function () { yaRecordado = false; });
      gan.addEventListener('input', function () {
        if (!yaRecordado) { self.recordar('ganancia'); yaRecordado = true; }
        p.volumen = parseFloat(gan.value);
        /* Con la música sonando el cambio se oye YA. Antes solo se guardaba el
         * número y el nodo de audio no se tocaba hasta la siguiente vez que se
         * pulsaba reproducir. Se aplica el volumen EFECTIVO (M y S mandan):
         * si no, mover el deslizador de una pista silenciada la destapaba. */
        if (MDS.multiplay.reproduciendo && MDS.multiplayMotor) {
          MDS.multiplayMotor.setVolumenPista(
            p.id, self.volumenEfectivoPista(p));
        }
        self.actualizarBarraEstado();
      });
var valGan = this.crear('span', 'aud-valor', this.textoGanancia(p.volumen));
      gan.addEventListener('input', function () { valGan.textContent = self.textoGanancia(p.volumen); });
      cajaGan.appendChild(etqGan);
      cajaGan.appendChild(gan);
      cajaGan.appendChild(valGan);
      deslizadores.appendChild(cajaGan);
      panel.appendChild(deslizadores);

      var cajaPan = this.crear('div', 'aud-altura');
      cajaPan.appendChild(this.crear('span', null, T('multiplay.pan')));
      var pan = this.crear('input');
      pan.type = 'range';
      pan.min = '-1'; pan.max = '1'; pan.step = '0.01';
      pan.value = typeof p.pan === 'number' ? p.pan : 0;
      pan.title = T('multiplay.pan.title', 'Pan: izquierda a derecha');
      pan.addEventListener('input', function () {
        p.pan = parseFloat(pan.value);
        /* Igual que la ganancia: si está sonando, el paneo se mueve ahora. */
        if (MDS.multiplay.reproduciendo && MDS.multiplayMotor) {
          MDS.multiplayMotor.setPaneoPista(p.id, p.pan);
        }
      });
cajaPan.appendChild(pan);
      panel.appendChild(cajaPan);

      /* Altura de la pista, para poder ver mejor una parte concreta */
      var altura = this.crear('div', 'aud-altura');
      var etqAlt = this.crear('span', null, T('multiplay.alto'));
      var altoIn = this.crear('input');
      altoIn.type = 'range';
      /* Rango amplio a propósito: con el tope de antes (20 rem) no se podía
       * abrir una pista lo bastante para inspeccionar la onda con detalle, que
       * es justo para lo que se quiere poder hacer. El límite técnico real está
       * en el canvas (16384 px), muy por encima de esto. */
      altoIn.min = '2.5'; altoIn.step = '0.5'; altoIn.max = '60';
      altoIn.value = p.altura || 5.5;
      altoIn.title = T('multiplay.alto.title', 'Alto de la pista');
      altoIn.addEventListener('input', function () {
        p.altura = parseFloat(altoIn.value);
        self.ponerAlturaPista(fila, p.id, p.altura);
      });
      altura.appendChild(etqAlt);
      altura.appendChild(altoIn);
      /* Los dos a la vez: una sola fila de dos columnas. */
      var filaDoble = this.crear('div', 'aud-panel-fila');
      filaDoble.appendChild(cajaPan);
      filaDoble.appendChild(altura);
      panel.appendChild(filaDoble);

      fila.appendChild(panel);

      /* ---- Zona de onda ---- */
      var onda = this.crear('div', 'aud-onda');
      onda.style.width = anchoTotal + 'px';
      onda.setAttribute('data-pista', p.id);
      onda.setAttribute('data-herramienta', this.herramienta || 'seleccion');
      /* Se guarda el elemento para poder saber, al dibujar, a qué altura está
       * el puntero dentro de la pista. Sin esto la herramienta de dibujo no
       * tendría con qué decidir si se sube o se baja la onda. */
      p._elementoOnda = onda;
      onda.addEventListener('mousedown', function (e) { self.alPulsarOnda(e, p, onda); });
      onda.addEventListener('mousemove', function (e) { self.alMoverRatonOnda(e, p, onda); });
      onda.addEventListener('mouseup', function (e) { self.alSoltarRaton(e); });
      onda.addEventListener('mouseleave', function (e) {
        /* Un arrastre con documento a favor no muere al salir de la onda: lo
         * termina el soltar de documento, para poder cruzar a otra pista. */
        var a = self.arrastre;
        if (a && a._doc) return;
        self.alSoltarRaton(e);
      });

      (p.clips || []).forEach(function (c) {
        onda.appendChild(self.cajaClip(p, c, self.altoEnPixeles(fila)));
      });

      /* Cursor de reproducción */
      var cursor = this.crear('div', 'aud-cursor');
      cursor.setAttribute('data-cursor', p.id);
      onda.appendChild(cursor);

      fila.appendChild(onda);

      /* ---- Tirador del borde inferior (alto de la pista) ----
       * Se arrastra hacia abajo y la pista CRECE; hacia arriba se ENCOGE,
       * con la línea de arriba fija: el borde de abajo sigue al ratón. El
       * deslizador «Alto» del panel se mueve a la vez, así el número y el
       * tamaño no se pelean. */
      var tirador = this.crear('div', 'aud-tirador-alto');
      tirador.title = T('multiplay.pistaAltoAyuda', 'Arrastra para cambiar el alto de la pista');
      tirador.addEventListener('mousedown', function (e) {
        self.alPulsarTiradorAlto(e, p, fila, altoIn);
      });
      fila.appendChild(tirador);

      /* ---- Arrastrar la cabecera mueve la pista ENTERA a otra ----
       * Se suelta encima de la pista de destino y todo su contenido cambia
       * de pista. Los controles (nombre, M, S, deslizadores) se quedan
       * fuera: arrastrar desde ellos sigue siendo ajustarlos. */
      panel.addEventListener('mousedown', function (e) {
        var et = (e.target || {}).tagName || '';
        if (et === 'INPUT' || et === 'BUTTON' || et === 'SELECT' || et === 'TEXTAREA') return;
        self.alPulsarCabeceraPista(e, p);
      });

      /* Marca para saber qué pista hay bajo el ratón: con esto se puede
       * soltar un clip encima de otra pista y que cambie de pista. */
      fila.setAttribute('data-pista', p.id);
      return fila;
    },

    /* textoGanancia(v) -> '0.0 dB'
     * La ganancia se muestra en decibelios, que es lo que ve un usuario que
     * viene de Audacity. 0 dB = 1.0 (sin tocar); +6 dB = 2.0 (el doble). */
    textoGanancia: function (v) {
      if (typeof v !== 'number' || v <= 0) return '-inf dB';
      var db = 20 * Math.log(v) / Math.LN10;
      return (db > 0 ? '+' : '') + db.toFixed(1) + ' dB';
    },

    /* cajaClip(pista, clip, alto) -> <div>
     * El recuadro de un trozo de audio dentro de una pista. */
    cajaClip: function (p, c, alto) {
      var self = this;
      var caja = this.crear('div', 'aud-clip');
      caja.setAttribute('data-pista-id', p.id);
      caja.setAttribute('data-clip-id', c.id);
      var x = this.segundosAX(c.posicion);
      var ancho = Math.max(2, this.segundosAX(c.duracion || 0));
      caja.style.left = x + 'px';
      caja.style.width = ancho + 'px';
      if (this.clipSeleccionado === c.id) caja.classList.add('aud-sel');

      var onda = this.crear('canvas');
      caja.appendChild(onda);

      var etq = this.crear('div', 'aud-nombre', c.nombre || '');
      caja.appendChild(etq);

      /* Overlay de selección temporal (estilo Audacity): se muestra si hay
       * selección temporal que intersecta con este clip. */
      if (this.seleccion && this.seleccion.hasta > this.seleccion.desde) {
        var sel = this.seleccion;
        var clipIni = c.posicion;
        var clipFin = c.posicion + c.duracion;
        var interIni = Math.max(clipIni, sel.desde);
        var interFin = Math.min(clipFin, sel.hasta);
        if (interFin > interIni) {
          var left = Math.max(0, this.segundosAX(interIni - clipIni));
          var width = Math.max(1, this.segundosAX(interFin - interIni));
          var overlay = this.crear('div', 'aud-seleccion-clip');
          overlay.style.left = left + 'px';
          overlay.style.width = width + 'px';
          caja.appendChild(overlay);
        }
      }

      /* OJO: aquí NO se vuelve a crear el canvas ni la etiqueta. Estaba el
       * bloque duplicado tal cual, y como `var` redeclara, el segundo tapaba al
       * primero: quedaban dos canvas en cada clip y el de arriba, transparente,
       * tapaba el de la onda. `refrescarClip` hace `querySelector('canvas')`,
       * que devuelve el PRIMERO, así que al mover un clip o cambiar el volumen
       * la onda se pintaba en el canvas equivocado y desaparecía de la vista. */

      /* Fundidos: una línea que baja de la esquina al centro del clip, como
       * los dibuja Audacity, con un velo clarísimo debajo para que se vea el
       * tramo afectado sin tapar la onda. */
      this._ponerFundidos(caja, c);

      var izq = this.crear('div', 'aud-asa izq');
      izq.setAttribute('data-asa', 'izq');
      caja.appendChild(izq);
      var der = this.crear('div', 'aud-asa der');
      der.setAttribute('data-asa', 'der');
      caja.appendChild(der);

      /* Velocidad, si no es la natural, como el aviso de Audacity */
      if (typeof c.velocidad === 'number' && c.velocidad !== 1) {
        caja.appendChild(this.crear('div', 'aud-velocidad', this.textoVelocidad(c.velocidad)));
      }

      /* Dibujar la onda real dentro de su caja */
      requestAnimationFrame(function () {
        self.pintarOndaClip(caja, onda, c, alto);
      });
      return caja;
    },

    /* _ponerFundidos(caja, clip, destino)
     * Pinta los fundidos dentro del recuadro de un clip. Se separa del resto
     * porque hay dos caminos que los necesitan: pintar el clip entero y
     * refrescar uno solo mientras se arrastra. */
    _ponerFundidos: function (caja, c, destino) {
      var self = this;
      destino = destino || caja;
      var svgNS = 'http://www.w3.org/2000/svg';
      function lineaFundido(anchoPx, color, entrada) {
        var caja2 = document.createElement('div');
        caja2.className = 'aud-fundido ' + (entrada ? 'entrada' : 'salida');
        caja2.style.width = anchoPx + 'px';
        var svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('preserveAspectRatio', 'none');
        var velo = document.createElementNS(svgNS, 'polygon');
        velo.setAttribute('points', entrada ? '0,0 100,50 0,50' : '0,50 100,0 100,100');
        velo.setAttribute('fill', color);
        velo.setAttribute('fill-opacity', '0.10');
        var linea = document.createElementNS(svgNS, 'line');
        linea.setAttribute('x1', '0');
        linea.setAttribute('y1', entrada ? '0' : '50');
        linea.setAttribute('x2', '100');
        linea.setAttribute('y2', entrada ? '50' : '0');
        linea.setAttribute('stroke', color);
        linea.setAttribute('stroke-width', '1.2');
        linea.setAttribute('vector-effect', 'non-scaling-stroke');
        svg.appendChild(velo);
        svg.appendChild(linea);
        caja2.appendChild(svg);
        return caja2;
      }
      if (c.fundidoEntrada > 0) {
        destino.appendChild(lineaFundido(
          Math.max(2, self.segundosAX(Math.min(c.fundidoEntrada, c.duracion))),
          '#2f9e44', true));
      }
      if (c.fundidoSalida > 0) {
        destino.appendChild(lineaFundido(
          Math.max(2, self.segundosAX(Math.min(c.fundidoSalida, c.duracion))),
          '#e8590c', false));
      }
    },

    textoVelocidad: function (v) {
      return (v > 1 ? '+' : '') + Math.round((v - 1) * 100) + T('multiplay.velocidad.sufijo', '% vel.');
    },

    /* valorEnvolvente(puntos, x) -> ganancia interpolada en el instante x */
    valorEnvolvente: function (puntos, x) {
      if (!puntos || !puntos.length) return 1;
      if (puntos.length === 1) return puntos[0].g;
      if (x <= puntos[0].t) return puntos[0].g;
      var ultimo = puntos[puntos.length - 1];
      if (x >= ultimo.t) return ultimo.g;
      for (var i = 0; i < puntos.length - 1; i++) {
        var a = puntos[i], b = puntos[i + 1];
        if (x >= a.t && x <= b.t) {
          var span = b.t - a.t;
          return span > 1e-9 ? a.g + (b.g - a.g) * ((x - a.t) / span) : a.g;
        }
      }
      return 1;
    },

    /* pintarOndaClip(caja, canvas, clip, alto)
     * Dibuja la onda dentro del recuadro del clip, con su color de pista. */
    /* gananciaDeClip(clip) -> funcion(segundos) -> número
     *
     * La ganancia que el motor aplica a este clip en cada segundo de su
     * recorrido: fundidos de entrada y salida, más la envolvente si la tiene.
     *
     * Devuelve una función y no un número porque la ganancia cambia a lo largo
     * del clip. Si el motor no está, se devuelve 1 (onda completa), que es lo
     * que se veía antes de que existiera esto. */
    gananciaDeClip: function (c) {
      var sinCambio = function () { return 1; };
      if (!c) return sinCambio;
      var Motor = MDS.multiplayMotor;
      if (!Motor || typeof Motor.curvaGanancia !== 'function') return sinCambio;
      var fe = Math.max(0, Math.min(c.fundidoEntrada || 0, c.duracion || 0));
      var fs = Math.max(0, Math.min(c.fundidoSalida || 0, (c.duracion || 0) - fe));
      /* Sin fundidos ni envolvente no hay nada que calcular. */
      if (!fe && !fs && !(c.envolvente && c.envolvente.length)) return sinCambio;
      try {
        var curva = Motor.curvaGanancia(c, fe, fs);
        return function (t) {
          var v = curva.valorEn(Math.max(0, t || 0));
          return isFinite(v) ? Math.max(0, Math.min(1.5, v)) : 1;
        };
      } catch (e) { return sinCambio; }
    },

    pintarOndaClip: function (caja, canvas, c, alto) {
      var self = this;
      if (!caja.isConnected || !canvas) return;
      var ancho = Math.max(1, Math.floor(caja.clientWidth));
      /* El navegador no acepta canvases de más de ~16384 px por
       * lado (el límite exacto depende de cada uno). Con zoom muy
       * alto un clip mide cientos de miles de px: si no se corta,
       * el navegador limita el canvas por su cuenta y la onda
       * desaparece justo cuando más falta hace. Se dibuja el
       * tramo que entra; el inspector de muestras cubre el resto. */
      var ANCHO_MAX = 16384;
      var cortado = ancho > ANCHO_MAX;
      if (cortado) ancho = ANCHO_MAX;
      var altura = Math.max(1, Math.floor(caja.clientHeight));
      var dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(ancho * dpr);
      canvas.height = Math.floor(altura * dpr);
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, ancho, altura);
      if (!c.buffer || !c.buffer.length) return;

      /* Los picos se sacan del tramo del buffer que este clip ocupa, con la
       * velocidad tenida en cuenta: un clip acelerado tiene menos muestras por
       * pixel de pantalla y hay que agrupar más. */
      var vel = typeof c.velocidad === 'number' && c.velocidad > 0 ? c.velocidad : 1;
      var desde = Math.floor((c.inicio || 0) * c.buffer.sampleRate);
      var hasta = Math.floor(((c.inicio || 0) + c.duracion * vel) * c.buffer.sampleRate);
      /* UN CARRIL POR CANAL REAL DEL ARCHIVO.
       *
       * Antes se leía solo `getChannelData(0)`, así que un estéreo salía como
       * una única onda: lo que se veía era el canal izquierdo solo, y una
       * diferencia entre izquierdo y derecho —que es justo lo que hace que una
       * estéreo suene amplia— no se veía por ninguna parte.
       *
       * Ahora hay un carril por canal: el izquierdo arriba y el derecho abajo,
       * con la MISMA escala de tiempo —las dos leen el mismo tramo del buffer—
       * para poder compararlos columna a columna. El audio NO se toca: esto es
       * solo lo que se ve. Un mono sigue con un carril y se dibuja igual que
       * antes, porque entonces `carriles` vale 1 y el cálculo es el mismo.
       *
       * Con más de dos canales (5.1 y compañía) se dibujan los dos primeros y
       * los demás NO se pierden: el buffer sigue siendo el mismo y el montaje
       * suena con todos ellos. */
      var nCanales = c.buffer.numberOfChannels || 1;
      var carriles = Math.min(2, nCanales);
      var altoCarril = altura / carriles;
      var canalesBuf = [];
      for (var ic = 0; ic < carriles; ic++) {
        try { canalesBuf.push(c.buffer.getChannelData(ic)); } catch (e) { break; }
      }
      if (!canalesBuf.length) return;
      var canal = canalesBuf[0];
      desde = Math.max(0, Math.min(desde, canal.length - 1));
      hasta = Math.max(desde + 1, Math.min(hasta, canal.length));
      var total = hasta - desde;
      var porPx = total / ancho;
      var medio = altoCarril / 2;
      if (carriles > 1) {
        /* Separador entre canales: sin él se lee como una onda con un hueco
           raro en el centro y no como dos canales. */
        ctx.strokeStyle = "rgba(120,120,120,0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(altoCarril) + 0.5);
        ctx.lineTo(ancho, Math.round(altoCarril) + 0.5);
        ctx.stroke();
      }

      /* Con algo de transparencia se distingue la forma de la onda aunque el
       * tramo sea loud (un tono puro llena la caja), como en Audacity, donde la
       * onda se lee por encima del fondo y no como un bloque macizo. */
      /* EL FUNDIDO SE VE EN LA ONDA, no al lado.
       *
       * La curva de ganancia que aplica el motor a este clip se multiplica por
       * el pico de cada columna. Un fundido de entrada hace que la onda empiece
       * estrecha y crezca; uno de salida, que se vaya estrechando hasta cerrarse.
       * Antes se dibujaba una línea diagonal aparte y la onda no cambiaba.
       *
       * Se usa la MISMA curva que suena (`curvaGanancia` del motor), no una
       * aproximación: si no, lo que se ve y lo que se oye podrían discrepar. */
      var g = this.gananciaDeClip(c);
      ctx.fillStyle = 'rgba(31, 79, 136, 0.82)';
      for (var ic2 = 0; ic2 < canalesBuf.length; ic2++) {
        var datosCh = canalesBuf[ic2];
        var centro = altoCarril * ic2 + medio;
        var altoUtil = altoCarril / 2 - 1;
        for (var x = 0; x < ancho; x++) {
          var a = desde + Math.floor(x * porPx);
          var b = desde + Math.floor((x + 1) * porPx);
          if (b <= a) b = a + 1;
          var min = 1, max = -1;
          for (var i = a; i < b && i < datosCh.length; i++) {
            var v = datosCh[i];
            if (v < min) min = v;
            if (v > max) max = v;
          }
          if (min > max) { min = 0; max = 0; }
          /* Segundo del clip en el que está esta columna. La curva de ganancia
           * es la MISMA para los dos carriles, así que un fundido se ve igual
           * en ambos. */
          var t = (x / ancho) * (c.duracion || 0);
          var amp = g(t);
          var y1 = centro + min * amp * altoUtil;
          var y2 = centro + max * amp * altoUtil;
          ctx.fillRect(x, Math.min(y1, y2), 1, Math.max(1, Math.abs(y2 - y1)));
        }
      }

      /* Puntos de muestra: solo cuando ya se distinguen. Dibujarlos siempre
       * llenaría la caja de miles de puntos sin que nadie pudiera ver nada. */
      var pxPorMuestra = ancho / Math.max(1, Math.floor(c.duracion * c.buffer.sampleRate));
      if (pxPorMuestra >= this.MUESTA_PX && c.duracion <= 12) {
        var total = Math.floor(c.duracion * c.buffer.sampleRate);
        var cada = Math.max(1, Math.ceil(this.MUESTA_PX / pxPorMuestra));
        ctx.fillStyle = '#b8860b';
        for (var ms = 0; ms < total; ms += cada) {
          var xv = (ms / total) * ancho;
          var yv = medio - canal[ms] * (medio - 1);
          ctx.fillRect(xv, yv, 2, 2);
        }
      }

      /* La envolvente y la onda dibujada se pintan encima. Es lo que hace
       * Audacity, y sobre todo es lo que permite ver si el trazo ha salido
       * donde se queria antes de soltarlo. */
      if (Array.isArray(c.envolvente) && c.envolvente.length) {
        var puntos = [];
        for (var px = 0; px <= ancho; px += Math.max(1, Math.round(ancho / 200))) {
          var t = (px / ancho) * c.duracion;
          var g = self.valorEnvolvente(c.envolvente, t);
          puntos.push([px, medio - g * (medio - 1)]);
        }
        ctx.strokeStyle = '#2f9e44';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (var k = 0; k < puntos.length; k++) {
          if (k === 0) ctx.moveTo(puntos[k][0], puntos[k][1]);
          else ctx.lineTo(puntos[k][0], puntos[k][1]);
        }
        ctx.stroke();
      }
    },

    /* refrescarClip(pistaId, clipId) -> undefined
     *
     * Vuelve a pintar un solo clip. Hace falta al arrastrar con las
     * herramientas de dibujo o de envolvente: si se llamara a
     * actualizarPistasUI(), se reharia la lista entera y el elemento sobre el
     * que se esta arrastrando desapareceria a mitad de trazo —el raton se
     * quedaria sobre un nodo que ya no esta en la pagina y el resto del
     * movimiento no se registraria—.
     *
     * Solo se tocan la onda y los fundidos DENTRO del recuadro del clip; el
     * recuadro en si no se sustituye, asi que el arrastre sigue. */
    refrescarClip: function (pistaId, clipId) {
      var clip = this.buscarClip(pistaId, clipId);
      if (!clip) {
        /* Sin pista indicada se busca en todas. Los identificadores de clip
         * son unicos dentro de una pista, no de la sesion, pero buscar es
         * barato y evita tener que ir recordando de que pista es cada clip. */
        pistaId = null;
        var s = this.sesionActual;
        if (!s) return;
        for (var i = 0; i < s.pistas.length && !clip; i++) {
          var lista = s.pistas[i].clips || [];
          for (var j = 0; j < lista.length; j++) {
            if (lista[j].id === clipId) { clip = lista[j]; pistaId = s.pistas[i].id; break; }
          }
        }
      }
      if (!clip || !pistaId) return;
      var caja = document.querySelector('.aud-clip[data-pista-id="' + pistaId +
        '"][data-clip-id="' + clipId + '"]');
      if (!caja) { this.actualizarPistasUI(); return; }
      var canvas = caja.querySelector('canvas');
      if (canvas) {
        this.pintarOndaClip(caja, canvas, clip, caja.clientHeight);
      }
      /* Los fundidos se rehacen solo si han cambiado de tamano. */
      var envoltura = caja.querySelector('.aud-fundido-entorno');
      if (!envoltura) {
        envoltura = this.crear('div', 'aud-fundido-entorno');
        caja.insertBefore(envoltura, caja.querySelector('.aud-asa'));
      }
      envoltura.innerHTML = '';
      this._ponerFundidos(caja, clip, envoltura);
      var vel = caja.querySelector('.aud-velocidad');
      if (typeof clip.velocidad === 'number' && clip.velocidad !== 1) {
        if (!vel) {
          vel = this.crear('div', 'aud-velocidad', this.textoVelocidad(clip.velocidad));
          caja.appendChild(vel);
        } else {
          vel.textContent = this.textoVelocidad(clip.velocidad);
        }
      } else if (vel) {
        caja.removeChild(vel);
      }
    },

    /* dibujarReglaTemporal() -> undefined
     * Las marcas de tiempo de arriba, con su parte de color donde hay clips. */
    dibujarReglaTemporal: function () {
      var canvas = document.getElementById('multiplay-timeline-canvas');
      if (!canvas) return;
      var caja = canvas.parentElement;
      /* La regla mide lo mismo que las pistas, NO lo que se ve: si midiera solo
       * la ventana, al desplazar las pistas las marcas de tiempo se quedaban
       * atrás. Con el ancho completo y el `scrollLeft` sincronizado (ver
       * `sincronizarDesplazamiento`) se mueven a la vez. */
      /* La regla mide `anchoTotal + panel de control`: es exactamente lo que
       * miden las pistas por dentro, así que las dos cajas llegan al mismo punto
       * del scroll. Con solo `anchoTotal` la regla se queda corta y, al llegar
       * al final, deja de seguir a las pistas. */
      /* La regla tiene que poder desplazar EXACTAMENTE lo mismo que las pistas:
       * panel de control + onda. Medir solo `anchoTotal` deja la regla corta y,
       * al llegar al final, deja de seguir a las pistas. Se usa directamente el
       * ancho de scroll real del contenedor, que es el número que de verdad
       * manda, y `anchoTotal` como suelo para el caso de que aún no haya pistas
       * pintadas que rellenar. */
      var cont = document.getElementById('multiplay-pistas');
      var ancho = Math.max(
        (cont && cont.scrollWidth) || 0,
        (this.anchoTotal || 0),
        (caja ? caja.clientWidth : 600) || 0, 1);
      var alto = 28;
      if (caja && caja.classList) caja.classList.add('aud-regla-desplazable');
      if (canvas.style) canvas.style.width = ancho + 'px';
      var dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(ancho * dpr);
      canvas.height = Math.floor(alto * dpr);
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, ancho, alto);

      var dur = Math.max(this.duracionSesion(), 10);
      var paso = this.pasoRuler();
      var pps = this.pxPorSegundo();

      /* DESPLAZAMIENTO: la regla tiene que empezar justo donde empieza el área
       * de las ondas, no antes. Las pistas meten una columna fija de controles
       * (nombre, M, S, ganancia, pan, alto) delante de la onda, y la regla
       * antes comenzaba en 0: contaba 0:00 encima de los controles y las
       * marcas no caían sobre su clip. Se mide esa columna para compensar.
       * No es un número fijo: si el CSS cambia de tamaño, se mide otra vez. */
      var panel = cont ? cont.querySelector('.aud-panel') : null;
      this.anchoPanel = panel ? (panel.getBoundingClientRect().width || 0) : 0;
      var off = this.anchoPanel;

      /* Tramo con audio, en gris oscuro, para verlo de un vistazo */
      ctx.fillStyle = '#9a9a9a';
      ctx.fillRect(off, 0, this.segundosAX(dur), alto);

      ctx.fillStyle = '#333';
      ctx.font = '10px sans-serif';
      ctx.strokeStyle = '#666';
      ctx.beginPath();
      for (var t = 0; t <= dur; t += paso) {
        /* Segundos exactos -> píxeles: `xASegundos` y `segundosAX` son
         * inversas, así que se usa el mismo `pps` con la compensación. El
         * `Math.round` solo al final, para no acumular error de redondeo. */
        var x = Math.round(off + t * pps) + 0.5;
        ctx.moveTo(x, alto - 7);
        ctx.lineTo(x, alto);
        ctx.fillText(this.formatoTiempo(t).replace(/\.000$/, ''), x + 3, 11);
        /* Marca pequeña en la mitad */
        if (paso >= 0.5) {
          var xm = Math.round(off + (t + paso / 2) * pps) + 0.5;
          ctx.moveTo(xm, alto - 4);
          ctx.lineTo(xm, alto);
        }
      }
      ctx.stroke();

      /* La selección se ve también en la regla */
      var sel = this.seleccion;
      var vis = document.getElementById('multiplay-seleccion-visual');
      /* NO se le pone ancho a la CAJA de la regla: la caja es lo que se
       * desplaza, y si crece hasta el ancho total deja de desbordar y no hay
       * nada que mover. El ancho lo llevan por dentro el canvas y la selección,
       * que van en posición absoluta y sí alargan el área desplazable. */
      if (sel && sel.hasta > sel.desde && vis) {
        vis.style.display = 'block';
        vis.style.left = (off + sel.desde * pps) + 'px';
        vis.style.width = ((sel.hasta - sel.desde) * pps) + 'px';
      } else if (vis) {
        vis.style.display = 'none';
      }
    },

    /* pasoRuler() -> segundos entre marcas
     * Se elige un paso bonito según lo que ocupe un segundo en pantalla. */
    pasoRuler: function () {
      var pps = this.pxPorSegundo();
      var opciones = [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];
      for (var i = 0; i < opciones.length; i++) {
        if (opciones[i] * pps >= 70) return opciones[i];
      }
      return 120;
    },

    /* actualizarBarraEstado() -> undefined */
    actualizarBarraEstado: function () {
      var self = this;
      var dur = this.duracionSesion();
      function poner(id, texto) {
        var e = document.getElementById(id);
        if (e) e.textContent = texto;
      }
      poner('multiplay-posicion', this.formatoTiempo(this.posicionCursor || 0));
      poner('multiplay-duracion', this.formatoTiempo(dur));
      var sel = this.seleccion;
      poner('multiplay-sel-info', sel && sel.hasta > sel.desde
        ? self.formatoTiempo(sel.desde) + ' – ' + self.formatoTiempo(sel.hasta)
        : self.formatoTiempo(0) + ' – ' + self.formatoTiempo(0));

      var nivel = document.getElementById('multiplay-zoom-level');
      if (nivel) nivel.textContent = Math.round((this.zoom || 1) * 100) + '%';
    },

    /* moverCursor(seg) -> undefined
     * Pone el cursor de reproducción y actualiza la barra de estado. */
    moverCursor: function (seg) {
      this.posicionCursor = Math.max(0, seg || 0);
      var x = this.segundosAX(this.posicionCursor);
      var cursores = document.querySelectorAll('.aud-cursor');
      for (var i = 0; i < cursores.length; i++) {
        cursores[i].style.display = '';
        cursores[i].style.left = x + 'px';
      }
      this.actualizarBarraEstado();
      if (this.pintarInspectorMuestras) this.pintarInspectorMuestras();
      var t = document.getElementById('multiplay-tiempo');
      if (t) t.textContent = this.formatoTiempo(this.posicionCursor);
    },

    /* ---------- Ratón sobre la onda ---------- */

    alPulsarOnda: function (e, pista, onda) {
      var self = this;
      /* Shift+clic: extender la selección al punto (como Audacity) */
      if (e.shiftKey && e.button === 0) {
        if (this.extenderSeleccion(e, pista, onda)) return;
      }
      /* El raton puede haber caido en un tirador o en el nombre, que son hijos
       * del recuadro del clip y no llevan el identificador. Se sube hasta el
       * propio clip; si no, al mover un borde el recorte no se arrastraba. */
      var caja = (e.target.closest && e.target.closest('.aud-clip')) || e.target;
      var clipId = caja.getAttribute && caja.getAttribute('data-clip-id');
      var asa = (e.target.getAttribute && e.target.getAttribute('data-asa')) ||
                (caja.getAttribute && caja.getAttribute('data-asa'));
      var rect = onda.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var seg = this.xASegundos(x);

      /* Guardar posición y pista de clic para pegar con Cmd+V */
      this.ultimoClickPos = seg;
      this.ultimoClickPista = pista.id;

      /* Botón derecho = menú rápido de Audacity sobre el clip */
      if (e.button === 2) {
        if (clipId) {
          this.clipSeleccionado = clipId;
          this.actualizarPistasUI();
          this.mostrarMenuClip(e.clientX, e.clientY);
        }
        e.preventDefault();
        return;
      }
      if (e.button !== 0) return;

      if (asa && clipId) {
        this.arrastre = {
          modo: asa === 'izq' ? 'recorte-izq' : 'recorte-der',
          pistaId: pista.id, clipId: clipId,
          x0: e.clientX, inicio0: 0, fin0: 0
        };
        var clip = this.buscarClip(pista.id, clipId);
        if (clip) {
          this.arrastre.inicio0 = clip.inicio || 0;
          this.arrastre.fin0 = clip.fin !== undefined ? clip.fin : (clip.inicio || 0) + clip.duracion;
        }
        e.preventDefault();
        return;
      }

      if (clipId) {
        var clip = this.buscarClip(pista.id, clipId);
        if (clip) {
          /* Herramienta SELECCIÓN: permitir seleccionar arrastrando sobre el clip
           * (estilo Audacity). Si no es selección, comportamiento clásico. */
          /* Con la herramienta de SELECCIÓN, arrastrar sobre un clip marca un
           * intervalo de TIEMPO: no mueve el clip. Antes movía el clip, y el
           * usuario se encontraba con que intentar marcar un trozo se llevaba
           * la pieza de sitio. Mover es otra herramienta («Mover»).
           *
           * La marca se guarda como {desde, hasta} en SEGUNDOS, y se pinta en
           * TODAS las pistas que ese intervalo toque: así un mismo trozo queda
           * marcado en varias pistas a la vez, aunque sus clips empiecen en
           * posiciones distintas. `pistaId` se queda como referencia de por
           * dónde se empezó, para el manejo del doble clic; no limita el
           * ámbito. */
          if (this.herramienta === 'seleccion' || this.herramienta === 'mover') {
            if (this.herramienta === 'mover') {
              this.clipSeleccionado = clipId;
              this.arrastre = {
                modo: 'mover-clip',
                pistaId: pista.id, clipId: clipId,
                x0: e.clientX, posicion0: clip.posicion,
                movido: false,
                _doc: true
              };
              var selfSel = this;
              function moverDocSel(ev) { selfSel.moverClipDurante(selfSel.arrastre, ev); }
              function soltarDocSel(ev) {
                document.removeEventListener('mousemove', moverDocSel);
                document.removeEventListener('mouseup', soltarDocSel);
                selfSel.alSoltarRaton(ev);
              }
              document.addEventListener('mousemove', moverDocSel);
              document.addEventListener('mouseup', soltarDocSel);
              this.actualizarPistasUI();
              e.preventDefault();
              return;
            }
            this.arrastre = { modo: 'seleccion', desde: seg, hasta: seg, x0: e.clientX };
            this.seleccion = { desde: seg, hasta: seg, pistaId: pista.id };
            this.arrastrandoFondo = onda;
            e.preventDefault();
            return;
          }if (this.herramienta === 'fundido') {
            /* Con la herramienta de fundido, arrastrar sobre el clip pone el
             * fundido de entrada o de salida según dónde se empiece. */
            var largo = Math.max(0.05, this.xASegundos(x - this.segundosAX(clip.posicion)));
            var esSalida = largo > clip.duracion / 2;
            var nuevo = Math.max(0, Math.min(clip.duracion, largo));
            if (esSalida) clip.fundidoSalida = nuevo;
            else clip.fundidoEntrada = nuevo;
            this.actualizarPistasUI();
            e.preventDefault();
            return;
          }
          if (this.herramienta === 'envolvente') {
            this.arrastre = {
              modo: 'envolvente', pistaId: pista.id, clipId: clipId,
              puntos: clip.envolvente || []
            };
            this.anadirPuntoEnvolvente(clip, seg);
            e.preventDefault();
            return;
          }
          if (this.herramienta === 'dibujo') {
            this._ultimoY = e.clientY;
            this.arrastre = { modo: 'dibujar', pistaId: pista.id, clipId: clip.id };
            this.pintarMuestra(clip, pista, seg, e.altKey);
            e.preventDefault();
            return;
          }
          /* Herramienta de selección: arrastrar mueve el clip, salvo que se
           * pulse sobre el fondo, en cuyo caso se marca un intervalo. */
          this.clipSeleccionado = clipId;
          this.arrastre = {
            modo: 'mover-clip',
            pistaId: pista.id, clipId: clipId,
            x0: e.clientX, posicion0: clip.posicion,
            movido: false,
            _doc: true
          };
          this.actualizarPistasUI();
          /* El arrastre se sigue también FUERA de esta onda, en el documento:
           * así se puede llevar el clip a otra pista soltándolo encima. Sin
           * esto, en cuanto el ratón salía de la onda el arrastre moría. */
          var self2 = this;
          function moverDoc(ev) { self2.moverClipDurante(self2.arrastre, ev); }
          function soltarDoc(ev) {
            document.removeEventListener('mousemove', moverDoc);
            document.removeEventListener('mouseup', soltarDoc);
            self2.alSoltarRaton(ev);
          }
          document.addEventListener('mousemove', moverDoc);
          document.addEventListener('mouseup', soltarDoc);
          e.preventDefault();
          return;
        }
      }

      /* Fondo: click en zona vacía.
       * Si hay selección activa y NO es Shift+clic, deseleccionar.
       * Si no hay selección, iniciar nueva selección arrastrando.
       * La selección vive en this.seleccion (estado global): el pintado del
       * resaltado, la barra de estado y TODOS los consumidores (copiar,
       * pegar, efectos…) leen de ahí, como en la versión que funcionaba
       * (pre-paste-mejora_20261011_214751). */
      if (this.seleccion && this.seleccion.hasta > this.seleccion.desde && !e.shiftKey) {
        this.seleccion = null;
        this.dibujarReglaTemporal();
        this.actualizarBarraEstado();
        this.actualizarPistasUI();
        e.preventDefault();
        return;
      }
      /* Fondo: marcar una selección de tiempo */
      this.arrastre = { modo: 'seleccion', desde: seg, hasta: seg, x0: e.clientX };
      this.seleccion = { desde: seg, hasta: seg, pistaId: pista.id };
      this.arrastrandoFondo = onda;
      e.preventDefault();
    },

    /* Shift+clic: extender la selección al punto clicado (como Audacity) */
    extenderSeleccion: function (e, pista, onda) {
      if (!e.shiftKey) return false;
      var rect = onda.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var seg = this.xASegundos(x);
      if (!this.seleccion) {
        this.seleccion = { desde: seg, hasta: seg, pistaId: pista.id };
      } else {
        var centro = (this.seleccion.desde + this.seleccion.hasta) / 2;
        if (seg < centro) this.seleccion.desde = seg;
        else this.seleccion.hasta = seg;
      }
      this.dibujarReglaTemporal();
      this.actualizarBarraEstado();
      return true;
    },

    alMoverRatonOnda: function (e, pista, onda) {
      var self = this;
      /* El arrastre vive en this.arrastre: así el ratón sigue funcionando
       * igual sea cual sea la pista sobre la que se pulse (selección, recorte
       * de asas, envolvente, mover clip… todos los modos lo escriben aquí). */
      var arr = this.arrastre;
      if (!arr) return;
      var rect = onda.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var seg = this.xASegundos(x);

      if (arr.modo === 'seleccion') {
        arr.hasta = seg;
        this.seleccion = { desde: Math.min(arr.desde, seg), hasta: Math.max(arr.desde, seg), pistaId: this.seleccion.pistaId };
        this.dibujarReglaTemporal();
        this.actualizarBarraEstado();
        this.actualizarPistasUI(); // Actualizar overlay en tiempo real
        return;
      }
      if (arr.modo === 'mover-clip') {
        this.moverClipDurante(arr, e);
        return;
      }
      if (arr.modo === 'recorte-izq' || arr.modo === 'recorte-der') {
        var c = this.buscarClip(arr.pistaId, arr.clipId);
        if (!c) return;
        if (!arr.recordado) { this.recordar('recortar'); arr.recordado = true; }
        var d = this.xASegundos(e.clientX - arr.x0);
        if (arr.modo === 'recorte-izq') {
          /* Recortar por la izquierda acorta el audio por el principio: el
           * buffer empieza más adelante y el clip no se desplaza. */
          var nuevoInicio = Math.max(0, Math.min(arr.fin0 - 0.01, arr.inicio0 + d));
          var cuanta = nuevoInicio - arr.inicio0;
          c.inicio = nuevoInicio;
          c.duracion = Math.max(0.05, c.duracion - cuanta);
        } else {
          var nuevoFin = Math.max(arr.inicio0 + 0.01, arr.fin0 + d);
          c.fin = nuevoFin;
          c.duracion = Math.max(0.05, nuevoFin - (c.inicio || 0));
        }
        c.largoOriginal = Math.max(c.largoOriginal || 0, c.duracion);
        this.actualizarPistasUI();
        return;
      }
      if (arr.modo === 'envolvente') {
        var cl = this.buscarClip(arr.pistaId, arr.clipId);
        if (cl) this.anadirPuntoEnvolvente(cl, seg);
        this.actualizarPistasUI();
        return;
      }
      if (arr.modo === 'dibujar') {
        /* Se sigue al puntero mientras el boton esta pulsado: cada posicion
         * por la que pasa queda en la onda dibujada, y `fijarDibujo` la une con
         * las anteriores para que el trazo sea continuo. */
        var dc = this.buscarClip(arr.pistaId, arr.clipId);
        if (dc) {
          this._ultimoY = e.clientY;
          this.pintarMuestra(dc, pista, seg, e.altKey);
        }
        return;
      }
    },

    /* ---------- Ratón: mover material entre pistas ---------- */

    /* pistaBajoPunto(x, y) -> id de pista o null
     * Qué pista hay debajo de un punto de la pantalla. Con esto un clip se
     * puede soltar encima de OTRA pista y cambiar de pista, y una pista
     * entera se puede mover soltándola sobre otra. */
    pistaBajoPunto: function (x, y) {
      if (!document.elementFromPoint) return null;
      var el = document.elementFromPoint(x, y);
      if (!el || !el.closest) return null;
      var fila = el.closest('.aud-pista');
      return fila ? fila.getAttribute('data-pista') : null;
    },

    /* moverClipDurante(arrastre, e)
     * Mueve el clip que se está arrastrando. En horizontal cambia el
     * instante; en vertical, si el ratón está sobre otra pista, CAMBIA DE
     * PISTA (se suelta allí). Un solo paso de historia por arrastre, y el
     * cambio de pista no añade otro. */
    moverClipDurante: function (arr, e) {
      if (!arr || !arr.clipId) return;
      var clip = this.buscarClip(arr.pistaId, arr.clipId);
      if (!clip) return;
      var dx = this.xASegundos(e.clientX - arr.x0);
      var nuevo = Math.max(0, arr.posicion0 + dx);
      /* Un clic sin arrastrar NO es mover nada: si se apuntara en el historial
       * en el primer `mousemove`, cada clic dejaría un paso de deshacer que no
       * deshacía nada. Solo se apunta si el clip se desplaza de verdad.
       *
       * El cambio de PISTA se mira igual: bajar un clip a otra pista sin
       * desplazarlo en el tiempo también es un movimiento, y con una vuelta
       * anterior no lo era nunca. */
      var movidoTiempo = Math.abs(nuevo - clip.posicion) >= 1e-9;
      var bajo = this.pistaBajoPunto(e.clientX, e.clientY);
      var cambiaPista = bajo && bajo !== arr.pistaId
        && this.moverClipAPista(clip.id, arr.pistaId, bajo);
      if (!movidoTiempo && !cambiaPista) return;

      if (!arr.recordado) { this.recordar('mover'); arr.recordado = true; }
      if (movidoTiempo) { clip.posicion = nuevo; }
      if (cambiaPista) arr.pistaId = bajo;
      arr.movido = true;
      this.actualizarPistasUI();
    },

    /* moverPistaDurante(arrastre, e)
     * Mueve el contenido ENTERO de una pista a la que hay bajo el ratón.
     * La pista de origen se queda vacía; es lo que se pidió al arrastrar
     * la cabecera sobre otra pista. */
    moverPistaDurante: function (arr, e) {
      var self = this;
      var s = this.sesionActual;
      if (!s || !arr) return;
      var bajo = this.pistaBajoPunto(e.clientX, e.clientY);
      if (!bajo || bajo === arr.pistaId) return;
      var origen = s.pistas.find(function (p) { return p.id === arr.pistaId; });
      var destino = s.pistas.find(function (p) { return p.id === bajo; });
      if (!origen || !destino || !(origen.clips || []).length) return;
      if (!arr.recordado) { this.recordar('mover pista'); arr.recordado = true; }
      (origen.clips || []).slice().forEach(function (c) {
        self.moverClipAPista(c.id, origen.id, destino.id);
      });
      arr.movido = true;
      this.actualizarPistasUI();
    },

    /* ---------- Ratón: alto de la pista por el borde inferior ---------- */

    /* alPulsarTiradorAlto(e, pista, fila, altoIn)
     * Empieza el arrastre del borde de abajo. El sentido es el natural: el
     * borde de abajo SIGUE AL RATÓN con la línea de arriba fija, así que
     * hacia abajo la pista crece y hacia arriba se encoge. Los rem se
     * miden del documento, no se suponen. */
    alPulsarTiradorAlto: function (e, p, fila, altoIn) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      var remPx = 16;
      try {
        var n = parseFloat(getComputedStyle(document.documentElement).fontSize);
        if (n > 0) remPx = n;
      } catch (err) { /* sin getComputedStyle: 16 px por rem */ }
      var self = this;
      this.arrastre = {
        modo: 'altura',
        pistaId: p.id, fila: fila, altoIn: altoIn,
        y0: e.clientY,
        altura0: typeof p.altura === 'number' ? p.altura : 5.5,
        remPx: remPx,
        recordado: false
      };
      function mover(ev) { self.alMoverTiradorAlto(ev); }
      function soltar(ev) {
        document.removeEventListener('mousemove', mover);
        document.removeEventListener('mouseup', soltar);
        self.alSoltarRaton(ev);
      }
      document.addEventListener('mousemove', mover);
      document.addEventListener('mouseup', soltar);
    },

    /* ponerAlturaPista(fila, pistaId, altura) -> undefined
     *
     * Cambia el alto de una pista y VUELVE A DIBUJAR su onda.
     *
     * Sin el repintado, la onda se quedaba con el tamaño de antes y el
     * navegador la estiraba para llenar el hueco: se veía grande pero borrosa,
     * no con más detalle. La onda se dibuja contra `clientHeight`, así que hay
     * que redibujarla después de mover el borde. */
    ponerAlturaPista: function (fila, pistaId, altura) {
      if (!fila) return;
      var h = Math.max(0, Number(altura) || 0);
      /* Guarda el estado Y pinta, en el mismo sitio: si el deslizador pusiera
       * `p.altura` y el tirador solo tocara el DOM, los dos podrían acabar
       * diciendo cosas distintas de la misma pista. */
      fila.style.minHeight = h + 'rem';
      var self = this;
      var s = this.sesionActual;
      var p = s && s.pistas.filter(function (x) { return x.id === pistaId; })[0];
      if (!p) return;
      p.altura = h;
      (p.clips || []).forEach(function (c) {
        if (c.buffer && c.buffer.length) self.refrescarClip(pistaId, c.id);
      });
    },

    alMoverTiradorAlto: function (e) {
      var arr = this.arrastre;
      if (!arr || arr.modo !== 'altura') return;
      if (!arr.recordado) { this.recordar('altura'); arr.recordado = true; }
      var s = this.sesionActual;
      var p = s && s.pistas.find(function (x) { return x.id === arr.pistaId; });
      var delta = (e.clientY - arr.y0) / (arr.remPx || 16);
      /* Medio rem de paso, como el deslizador, para que el número y el
       * borde no bailen entre valores raros. Mismos topes que el
       * deslizador: 4 mínimo, 20 máximo. */
      var nueva = Math.round((arr.altura0 + delta) * 2) / 2;
      nueva = Math.max(2.5, Math.min(60, nueva));
      if (p) p.altura = nueva;
      if (arr.fila) this.ponerAlturaPista(arr.fila, arr.pistaId, nueva);
      if (arr.altoIn) arr.altoIn.value = String(nueva);
    },

    /* ---------- Ratón: arrastrar una pista entera por su cabecera ---------- */

    alPulsarCabeceraPista: function (e, p) {
      if (e.button !== 0) return;
      if (!this.sesionActual) return;
      e.preventDefault();
      var self = this;
      this.arrastre = {
        modo: 'mover-pista',
        pistaId: p.id, x0: e.clientX,
        movido: false, recordado: false
      };
      function mover(ev) { self.moverPistaDurante(self.arrastre, ev); }
      function soltar(ev) {
        document.removeEventListener('mousemove', mover);
        document.removeEventListener('mouseup', soltar);
        self.alSoltarRaton(ev);
      }
      document.addEventListener('mousemove', mover);
      document.addEventListener('mouseup', soltar);
    },

    alSoltarRaton: function (e) {
      var arr = this.arrastre;
      if (!arr) return;
      /* Al soltar, si la selección quedó en nada se limpia. */
      if (arr.modo === 'seleccion' && this.seleccion &&
        Math.abs(this.seleccion.hasta - this.seleccion.desde) < 1e-4) {
        this.seleccion = null;
        this.dibujarReglaTemporal();
        this.actualizarBarraEstado();
      }
      this.arrastre = null;
      this.arrastrandoFondo = null;
      this._ultimoY = null;
      this.guardarSilencioso();
    },

    buscarClip: function (pistaId, clipId) {
      var s = this.sesionActual;
      if (!s) return null;
      for (var i = 0; i < s.pistas.length; i++) {
        if (s.pistas[i].id !== pistaId) continue;
        var cl = s.pistas[i].clips || [];
        for (var j = 0; j < cl.length; j++) {
          if (cl[j].id === clipId) return cl[j];
        }
      }
      return null;
    },

    /* ---------- Herramientas ---------- */

    ponerHerramienta: function (nombre) {
      this.herramienta = nombre;
      var b = document.querySelectorAll('.aud-herr[data-herr]');
      for (var i = 0; i < b.length; i++) {
        if (b[i].getAttribute('data-herr') === nombre) b[i].classList.add('aud-activa');
        else b[i].classList.remove('aud-activa');
      }
      // Actualizar cursor en todas las ondas
      var ondas = document.querySelectorAll('.aud-onda');
      for (var i = 0; i < ondas.length; i++) {
        ondas[i].setAttribute('data-herramienta', nombre);
      }
    },

    /* PASO_DIBUJO: separación entre puntos de la onda dibujada, en segundos.
     * A 100 puntos por segundo se puede marcar el contorno de una frase sin
     * que el navegador deje de ir fluido, y es de sobra más preciso que la
     * resolución con la que se ve la onda en pantalla. */
    PASO_DIBUJO: 0.01,

    /* valorDibujo(clip, x) -> ganancia en el instante x (segundos del clip) */
    valorDibujo: function (clip, x) {
      var e = clip.envolvente;
      if (!e || !e.length) return 1;
      if (e.length === 1) return e[0].g;
      if (x <= e[0].t) return e[0].g;
      if (x >= e[e.length - 1].t) return e[e.length - 1].g;
      for (var i = 0; i < e.length - 1; i++) {
        if (x >= e[i].t && x <= e[i + 1].t) {
          var span = e[i + 1].t - e[i].t;
          var f = span > 1e-9 ? (x - e[i].t) / span : 0;
          return e[i].g + (e[i + 1].g - e[i].g) * f;
        }
      }
      return 1;
    },

    /* fijarDibujo(clip, x, g)
     * Pone la ganancia en el instante x de la onda dibujada, creando los puntos
     * intermedios que hagan falta para que el trazo sea continuo. */
    fijarDibujo: function (clip, x, g) {
      if (typeof x !== 'number' || x < 0 || x > clip.duracion) return false;
      var paso = this.PASO_DIBUJO;
      x = Math.round(x / paso) * paso;
      x = Math.max(0, Math.min(clip.duracion, x));
      g = Math.max(0, Math.min(1.5, g));

      /* Al tocar por primera vez, el clip se dibuja entero a su altura natural,
       * igual que en Audacity: lo que se toque a partir de ahí es lo que se
       * deforma, y el resto se queda como estaba. */
      if (!Array.isArray(clip.envolvente) || !clip.envolvente.length) {
        clip.envolvente = [{ t: 0, g: 1 }, { t: +clip.duracion.toFixed(4), g: 1 }];
      }
      var e = clip.envolvente;

      /* Si el punto cae muy cerca de uno existente, se mueve ese en vez de
       * amontonar puntos: el trazo se mantiene limpio y editable. */
      for (var i = 0; i < e.length; i++) {
        if (Math.abs(e[i].t - x) < paso * 1.5) {
          e[i].g = +g.toFixed(4);
          return true;
        }
      }

      /* Solo se anade el punto por el que pasa el raton y ya. La union entre
       * puntos la hace el motor con rectas, que es justamente lo que se ve
       * cuando se arrastra la herramienta en Audacity.
       *
       * Antes se rellenaba el hueco con el valor anterior para que el trazo
       * «no diera saltos», y el resultado era una escalera: el siguiente punto
       * caia encima de uno de los rellenos y ya no se podia mover. */
      e.push({ t: +x.toFixed(4), g: +g.toFixed(4) });
      e.sort(function (a, b) { return a.t - b.t; });
      clip.envolvente = e;
      return true;
    },

    /* pintarMuestra(clip, pista, seg, borrar)
     * Herramienta de dibujo: sube o baja la onda en el punto tocado. Con Alt
     * se borra (se pone a cero), como en Audacity.
     *
     * Lo que se dibuja ES el audio: la onda dibujada es la envolvente que el
     * motor aplica al reproducir. Antes solo se guardaba una lista que no
     * escuchaba nadie, y la herramienta parecía funcionar sin cambiar nada. */
    pintarMuestra: function (clip, pista, seg, borrar) {
      if (!clip || !clip.buffer || !clip.buffer.length) return;
      var x = seg - clip.posicion;
      /* La altura se saca de donde se ha pulsado: arriba del todo es el doble
       * de la altura natural, en el centro es la natural, abajo es silencio. */
      var onda = pista && pista._elementoOnda;
      var g = 1;
      if (onda) {
        var caja = onda.getBoundingClientRect();
        if (caja.height > 0) {
          var rel = (this._ultimoY !== undefined && this._ultimoY !== null)
            ? (this._ultimoY - caja.top) / caja.height : 0.5;
          /* `rel` va de 0 arriba a 1 abajo, asi que la ganancia va al reves:
           * arriba el doble de la altura natural, en el centro la natural y
           * abajo silencio. Con el signo cambiado, dibujar en el centro
           * apagaba el clip entero. */
          g = rel * 2;
        }
      }
      if (borrar) g = 0;
      /* Se recuerda ANTES de dibujar. Si se hiciera despues, la foto seria ya
       * la del dibujo hecho y deshacer no deshacia nada: el historial no lo notaba. */
      this.recordar('dibujar');
      var ok = this.fijarDibujo(clip, x, g);
      if (ok) {
        this.refrescarClip(clip._pistaId || (pista && pista.id), clip.id);
        this.mensaje(T('multiplay.dibujo', { x: this.formatoTiempo(x), g: this.textoGanancia(g) }), 'ok');
      }
    },

    /* anadirPuntoEnvolvente(clip, seg) */
    anadirPuntoEnvolvente: function (clip, seg) {
      if (!clip.envolvente) clip.envolvente = [];
      this.recordar('envolvente');
      clip.envolvente.push({ t: +(seg - clip.posicion).toFixed(3), g: 1 });
      clip.envolvente.sort(function (a, b) { return a.t - b.t; });
      /* Se repinta solo este clip: rehacer la lista entera dejaria el raton
       * sobre un elemento ya sustituido y el trazo se cortaria. */
      this.refrescarClip(clip._pistaId || null, clip.id);
    },

    /* mostrarMenuClip(x, y) — menú rápido con las acciones de Audacity */
    mostrarMenuClip: function (x, y) {
      var self = this;
      var previo = document.getElementById('aud-menu-clip');
      if (previo) previo.parentElement.removeChild(previo);
      var div = this.crear('div', 'aud-menu-lista');
      div.id = 'aud-menu-clip';
      div.style.left = x + 'px';
      div.style.top = y + 'px';
      div.style.position = 'fixed';
      var acciones = [
        [T('menu.editar.duplicar', 'Duplicar'), 'duplicar'],
        [T('multiplay.menu.recortarIzq', 'Recortar por la izquierda'), 'cortar-izq'],
        [T('multiplay.menu.recortarDer', 'Recortar por la derecha'), 'cortar-der'],
        [T('menu.audio.fundido-entrada', 'Fundido de entrada'), 'fundido-in'],
        [T('menu.audio.fundido-salida', 'Fundido de salida'), 'fundido-out'],
        [T('composicion.sinFundidos', 'Quitar fundidos'), 'sin-fundido'],
        ['Tempo +10%', 'tempo-arriba'],
        ['Tempo −10%', 'tempo-abajo'],
        [T('multiplay.menu.volArriba', 'Volumen +3 dB'), 'vol-arriba'],
        [T('multiplay.menu.volAbajo', 'Volumen −3 dB'), 'vol-abajo'],
        [T('menu.editar.eliminar', 'Eliminar'), 'eliminar']
      ];
      acciones.forEach(function (a) {
        var b = self.crear('button', null, a[0]);
        b.addEventListener('click', function () {
          self.accionClip(a[1]);
          if (div.parentElement) div.parentElement.removeChild(div);
        });
        div.appendChild(b);
      });
      document.body.appendChild(div);
      var cerrar = function () {
        if (div.parentElement) div.parentElement.removeChild(div);
        document.removeEventListener('click', cerrar);
      };
      setTimeout(function () { document.addEventListener('click', cerrar); }, 0);
    },

    /* accionClip(nombre) — lo que se puede hacer con un clip desde el menú */
    accionClip: function (nombre) {
      var s = this.sesionActual;
      if (!s) return;
      var id = this.clipSeleccionado;
      for (var i = 0; i < s.pistas.length; i++) {
        var p = s.pistas[i];
        var clips = p.clips || [];
        for (var j = 0; j < clips.length; j++) {
          var c = clips[j];
          if (c.id !== id) continue;
          /* Los identificadores de clip son unicos DENTRO de una pista, no de
           * la sesion: sin este corte, un clip presente en dos pistas recibia
           * la accion dos veces y el tempo se multiplicaba al cuadrado. */
          switch (nombre) {
            case 'duplicar': this.duplicarClip(p.id, c.id); break;
            case 'cortar-izq':
              /* Cortar por la izquierda deja el trozo que empieza donde el
               * cursor esté: si no hay cursor, se recorta a la mitad. */
              var corte = this.posicionCursor || (c.posicion + c.duracion / 2);
              if (corte > c.posicion && corte < c.posicion + c.duracion) {
                c.inicio = (c.inicio || 0) + (corte - c.posicion);
                c.duracion = c.posicion + c.duracion - corte;
                c.posicion = corte;
              }
              break;
            case 'cortar-der':
              var f = this.posicionCursor || (c.posicion + c.duracion / 2);
              if (f > c.posicion && f < c.posicion + c.duracion) c.duracion = f - c.posicion;
              break;
            case 'fundido-in': c.fundidoEntrada = Math.min(c.duracion, c.duracion / 2); break;
            case 'fundido-out': c.fundidoSalida = Math.min(c.duracion, c.duracion / 2); break;
            case 'sin-fundido': c.fundidoEntrada = 0; c.fundidoSalida = 0; break;
            case 'tempo-arriba': this.cambiarTempo(p.id, c.id, 1.1); break;
            case 'tempo-abajo': this.cambiarTempo(p.id, c.id, 1 / 1.1); break;
            case 'vol-arriba': this.cambiarGananciaClip(p.id, c.id, 1.4126); break;
            case 'vol-abajo': this.cambiarGananciaClip(p.id, c.id, 1 / 1.4126); break;
            case 'eliminar': this.eliminarClipSeleccionado(p.id); return;
          }
          i = s.pistas.length;
          break;
        }
      }
      this.actualizarPistasUI();
      this.guardarSilencioso();
    },

    /* cambiarTempo(pistaId, clipId, factor)
     * Subir o bajar el tempo como en Audacity: el clip se ACORTA en la línea de
     * tiempo en la misma proporción, porque el mismo audio suena más deprisa. */
    cambiarTempo: function (pistaId, clipId, factor) {
      var c = this.buscarClip(pistaId, clipId);
      if (!c || typeof factor !== 'number' || factor <= 0) return;
      this.recordar('tempo');
      var v = (typeof c.velocidad === 'number' ? c.velocidad : 1) * factor;
      v = Math.max(0.0625, Math.min(4, v));
      c.velocidad = v;
      c.duracion = Math.max(0.05, c.duracion / factor);
      this.actualizarPistasUI();
      return v;
    },

    /* cambiarGananciaClip(pistaId, clipId, factor) */
    cambiarGananciaClip: function (pistaId, clipId, factor) {
      var c = this.buscarClip(pistaId, clipId);
      if (!c) return;
      this.recordar('volumen');
      c.ganancia = Math.max(0, Math.min(4, (typeof c.ganancia === 'number' ? c.ganancia : 1) * factor));
      this.actualizarPistasUI();
    },

    /* ---------- Acciones de la línea de tiempo ---------- */

    /* dividirPorSeleccion() — «Dividir» de Audacity */
    dividirPorSeleccion: function () {
      var s = this.sesionActual;
      var sel = this.seleccion;
      if (!s || !sel || sel.hasta <= sel.desde) return 0;
      var corte = sel.desde;
      var n = 0;
      var self = this;
      this.recordar('dividir');
      s.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (corte <= c.posicion + 1e-6 || corte >= c.posicion + c.duracion - 1e-6) return;
          /* El propio clip se queda con la mitad izquierda: conserva su
           * identificador y su audio, y lo que estuviera seleccionado sigue
           * seleccionado. Solo se crea la mitad derecha, que es la nueva.
           * Antes se clonaba tambien la izquierda y el corte dejaba dos
           * copias sonando en el mismo sitio. */
          var largoIzq = corte - c.posicion;
          var der = self.clonarClip(c);
          der._pistaId = p.id;
          der.id = self.nuevoIdClip();
          der.posicion = corte;
          der.duracion = c.duracion - largoIzq;
          /* La derecha empieza mas adelante DENTRO del buffer: si no, repetiria
           * el trozo que ya suena la mitad izquierda. */
          der.inicio = (c.inicio || 0) + largoIzq;
          der.fin = (c.inicio || 0) + c.duracion;
          der.fundidoEntrada = 0;
          c.duracion = largoIzq;
          c.fin = (c.inicio || 0) + largoIzq;
          c.fundidoSalida = 0;
          c.velocidad = 1;
          der.velocidad = 1;
          p.clips.push(der);
          n++;
        });
      });
      this.actualizarPistasUI();
      return n;
    },

    /* copiarSeleccion() — mete en el portapapeles lo que haya bajo el cursor */
    copiarSeleccion: function () {
      var self = this;   /* sin esto, self. clonarClip apuntaba a window y la copia revienta */
      var s = this.sesionActual;
      var sel = this.seleccion;
      if (!s || !sel) return 0;
      /* Copiar NO se recuerda: no cambia nada de la sesion, solo guarda el
       * portapapeles. Si se apilara, deshacer haria avanzar el historial sin
       * que se notase nada, que es la forma mas frustrante de fallar. */
      var desde = sel.hasta > sel.desde ? sel.desde : (this.posicionCursor || 0);
      var hasta = sel.hasta > sel.desde ? sel.hasta : desde + 0;
      var copiados = [];
      s.pistas.forEach(function (p) {
        if (p.silencio) return;
        (p.clips || []).forEach(function (c) {
          var solapa = Math.min(c.posicion + c.duracion, hasta || desde) - Math.max(c.posicion, desde);
          if (copiados.length || hasta <= desde) return;
          var copia = self.clonarClip(c);
          copia._pistaId = p.id;
          copia.id = self.nuevoIdClip();
          copia.posicion = desde;
          copia.inicio = c.inicio || 0;
          copiados.push({ pista: p.id, nombre: p.nombre, clip: copia });
        });
      });
      if (!copiados.length) return 0;
      this.portapapeles = copiados;
      this.mensaje(T('multiplay.copiadoTrozos', { n: copiados.length }));
      return copiados.length;
    },

    /* pegarPortapapeles(posicionOpcional, pistaDestinoOpcional) — pega el portapapeles en la posición dada.
   * Si no se da posición, usa el cursor. Si la posición está fuera de las pistas
   * existentes o se especifica una pistaDestino que no existe, crea una pista nueva. */
    pegarPortapapeles: function (posicionPegado, pistaDestinoId) {
      var s = this.sesionActual;
      if (!s || !this.portapapeles || !this.portapapeles.length) return 0;
      var destino = typeof posicionPegado === 'number' ? posicionPegado : (this.posicionCursor || 0);
      this.recordar('pegar');
      var base = destino;
      var primero = this.portapapeles[0].clip;
      var delta = base - primero.posicion;
      var n = 0;
      var self = this;

      // Determinar pista destino
      var pistaDestino = null;
      if (pistaDestinoId) {
        pistaDestino = s.pistas.find(function (p) { return p.id === pistaDestinoId; });
      }

      this.portapapeles.forEach(function (item) {
        var p = pistaDestino;
        if (!p) {
          // Buscar pista original del item
          for (var i = 0; i < s.pistas.length; i++) if (s.pistas[i].id === item.pista) p = s.pistas[i];
        }
        // Si no hay pista destino, crear una nueva
        if (!p) {
          var nombre = item.nombre || 'Pegado';
          var id = self.anyadirPista('', nombre, 0);
          p = s.pistas.find(function (p) { return p.id === id; });
        }
        if (!p) return;
        var copia = self.clonarClip(item.clip);
        copia.id = self.nuevoIdClip();
        copia.posicion = Math.max(0, item.clip.posicion + delta);
        p.clips.push(copia);
        n++;
      });
      this.actualizarPistasUI();
      this.guardarSilencioso();
      self.mensaje(T('multiplay.pegadoTrozos', { n: n }));
      return n;
    },

    /* borrarSeleccion() — borrar el intervalo elegido */
    borrarSeleccion: function () {
      var s = this.sesionActual;
      var sel = this.seleccion;
      if (!s || !sel || sel.hasta <= sel.desde) return 0;
      var n = 0;
      var self = this;
      this.recordar('borrar');
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        var quedan = [];
        (p.clips || []).forEach(function (c) {
          var finC = c.posicion + c.duracion;
          if (finC <= sel.desde || c.posicion >= sel.hasta) { quedan.push(c); return; }
          if (c.posicion < sel.desde && finC > sel.hasta) {
            /* El recorte cae en medio del clip: se parte en dos. */
            var der = self.clonarClip(c);
            der._pistaId = p.id;
            der.id = self.nuevoIdClip();
            der.posicion = sel.hasta;
            der.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            der.duracion = finC - sel.hasta;
            c.duracion = sel.desde - c.posicion;
            c.fundidoSalida = 0;
            quedan.push(c, der);
          } else if (c.posicion < sel.desde) {
            c.duracion = sel.desde - c.posicion;
            c.fundidoSalida = 0;
            quedan.push(c);
          } else if (finC > sel.hasta) {
            c.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            c.duracion = finC - sel.hasta;
            c.posicion = sel.hasta;
            c.fundidoEntrada = 0;
            quedan.push(c);
          }
        });
        p.clips = quedan;
      });
      this.actualizarPistasUI();
      this.guardarSilencioso();
      this.mensaje(T('multiplay.borradoIntervalo', 'Borrado el intervalo'));
      return 1;
    },

    /* pistasDeSeleccion() -> [pista]
     *
     * LAS PISTAS A LAS QUE AFECTA UN INTERVALO MARCADO. Un intervalo es de
     * TIEMPO, no pertenece a una pista: si se marca de 10 a 20 s, eso corta a
     * todas las pistas que tengan algo ahí. Cada acción lo decidía por su
     * cuenta y unas restringían a la pista por la que se empezó a arrastrar,
     * dejando el resto sin tocar sin que se viera por qué.
     *
     * `opciones.soloUna` es para «unir», que por naturaleza es de una pista
     * (no se unen dos clips de pistas distintas). */
    pistasDeSeleccion: function (opciones) {
      var op = opciones || {};
      var s = this.sesionActual;
      if (!s) return [];
      var sel = this.seleccion;
      var una = !!(op.soloUna && sel && sel.pistaId);
      if (una) {
        var p = s.pistas.filter(function (x) { return x.id === sel.pistaId; })[0];
        return p ? [p] : s.pistas;
      }
      return s.pistas;
    },

    /* silenciarSeleccion() — quita volumen sin acortar */
    silenciarSeleccion: function () {
      var s = this.sesionActual;
      var sel = this.seleccion;
      if (!s || !sel || sel.hasta <= sel.desde) return 0;
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (c.posicion < sel.hasta && c.posicion + c.duracion > sel.desde) c.silenciado = true;
        });
      });
      this.actualizarPistasUI();
      return 1;
    },

    /* irA(seg) — «ir al inicio / al final» */
    irA: function (seg) {
      this.moverCursor(seg);
    },

    /* ---------- Zooms ---------- */
    zoomFactor: function (factor) {
      /* El tope alto es a propósito: a ~4800x una muestra de 44,1 kHz
       * ocupa ya 3 px y se distinguen una de otra. Menos zoom que eso
       * no alcanza para ver muestras, por más que se acerca. */
      this.zoom = Math.max(0.1, Math.min(20000, (this.zoom || 1) * factor));
      this.actualizarPistasUI();
      /* Tras cambiar el zoom las pistas se desplazan solas para mantener el
       * centro; la regla tiene que quedarse donde ellas. */
      this.sincronizarDesplazamiento();
      this.pintarInspectorMuestras();
    },
    /* sincronizarDesplazamiento() -> undefined
     *
     * Deja la regla y las pistas en el mismo punto. Están en dos cajas distintas
     * y solo una se desplazaba, así que al mover las pistas de lado las marcas de
     * tiempo se quedaban atrás.
     *
     * El paso del `scrollLeft` de una a otra dispara un `scroll` en la destino,
     * que volvería a llamar aquí… y así hasta el infinito. Por eso está la
     * bandera: mientras se está copiando, no se vuelve a copiar. No es un
     * adorno, es lo que evita que el navegador entre en bucle. */
    sincronizarDesplazamiento: function () {
      var pistas = document.getElementById('multiplay-pistas');
      var regla = document.getElementById('multiplay-timeline');
      if (!pistas || !regla) return;
      if (this._sincronizandoScroll) return;
      var x = pistas.scrollLeft || 0;
      if (Math.abs((regla.scrollLeft || 0) - x) < 1) return;
      this._sincronizandoScroll = true;
      try { regla.scrollLeft = x; } catch (e) { /* si no admite scroll, nada */ }
      this._sincronizandoScroll = false;
    },

    zoomAjustar: function () {
      var cont = document.getElementById('multiplay-pistas');
      var dur = Math.max(this.duracionSesion(), 1);
      if (!cont || !cont.clientWidth) return;
      this.zoom = Math.max(0.1, (cont.clientWidth - 60) / (30 * dur));
      this.actualizarPistasUI();
    },

    /* zoomASeleccion(desde, hasta) -> bool
     * zoomAPosicion(pos) -> bool
     *
     * El botón «Anclar» los llama desde hace tiempo, pero NO existían: el clic
     * reventaba con «M.zoomASeleccion is not a function» y el zoom no pasaba.
     * Ahora se implementan, con el mismo criterio que `zoomAjustar`: llenar el
     * ancho visible con el trozo que se les pasa. */
    zoomASeleccion: function (desde, hasta) {
      var ancho = this.anchoVisible();
      var largo = Math.max((hasta || 0) - (desde || 0), 0.001);
      if (!ancho) return false;
      this.zoom = Math.max(0.1, Math.min(20000, (ancho - 60) / (30 * largo)));
      this.actualizarPistasUI();
      return true;
    },

    zoomAPosicion: function (pos) {
      /* Centra la vista en ese instante: se ensancha el zoom hasta que el
       * segundo pedido cae en el centro de la ventana. */
      var ancho = this.anchoVisible();
      if (!ancho) return false;
      var mediaPista = Math.max(this.duracionSesion() / 2, 1);
      this.zoom = Math.max(0.1, Math.min(20000, (ancho - 60) / (30 * mediaPista)));
      this.actualizarPistasUI();
      this.moverCursor(pos || 0);
      return true;
    },

    /* anchoVisible() -> número
     * El ancho en píxeles por el que se ve la línea de tiempo. Si el contenedor
     * no está, o no mide, se devuelve 0 y quien llama no hace nada, en vez de
     * inventarse un tamaño. */
    anchoVisible: function () {
      var cont = document.getElementById('multiplay-pistas');
      return (cont && cont.clientWidth) ? cont.clientWidth : 0;
    },

    /* mensaje(texto) — el aviso de la barra de estado */
    mensaje: function (texto, tipo) {
      var e = document.getElementById('multiplay-aviso');
      if (!e) return;
      e.textContent = texto || '';
      e.className = 'aud-est-libre' + (tipo ? ' aud-' + tipo : '');
    },

    /* ---------- Guardado de sesión: metadatos y audio separados ----------

     * POR QUÉ ESTÁ ASÍ
     *
     * Antes se guardaba TODO en `localStorage`, y `archivo` era una data-URL con
     * el MP3 entero en base64. Con dos o tres temas eso revienta la cuota de unos
     * 5 MB y la sesión se pierde sin más. El aviso de que «los MP3 no se
     * almacenan» además mentía: sí se almacenaban, y de la peor manera.
     *
     * Ahora: los DATOS DE EDICIÓN (posiciones, recortes, fundidos, volumen,
     * paneo, silencio, solo, orden) van a `localStorage`, que es texto pequeño;
     * el AUDIO va a IndexedDB, que es la que ya usa el proyecto para los temas y
     * está hecha para esto. El audio de una sesión va entero en una sola entrada,
     * para poder borrarla de una vez sin dejar restos.
     *
     * Las sesiones viejas (version 2, con `archivo` dentro) siguen abriéndose: si
     * el audio no está en IndexedDB pero viene en la data-URL, se decodifica de
     * ahí y se pasa al sitio nuevo. No se borra nada antiguo. */

    /* claveAudioSesion(titulo) -> string */
    claveAudioSesion: function (titulo) {
      return 'mp:' + (titulo || '');
    },

    /* audioBufferAB(buffer) -> Promise<{bytes, canales, sr}>
     * Copia un AudioBuffer a PCM plano, para poder guardarlo.
     *
     * Se guarda PCM, no un MP3: reconstruir un AudioBuffer a partir de muestras
     * no necesita ningun codec. Antes se guardaba el PCM y luego se llamaba a
     * `decodeAudioData`, que espera audio CODIFICADO (MP3, WAV…) y fallaba con
     * muestras sueltas: la sesión se abría sin audio y no se veía el motivo. */
    audioBufferAB: function (buffer) {
      if (!buffer || !buffer.length || !buffer.numberOfChannels) {
        return Promise.reject(new Error(T("app.clipSinAudio", "el clip no tiene audio")));
      }
      var canales = buffer.numberOfChannels;
      var largo = buffer.length;
      var plano = new Float32Array(largo * canales);
      for (var c = 0; c < canales; c++) {
        plano.set(buffer.getChannelData(c), c * largo);
      }
      var bytes = (typeof Blob !== 'undefined')
        ? new Blob([plano.buffer]).arrayBuffer()
        : Promise.resolve(plano.buffer);
      return Promise.resolve(bytes).then(function (b) {
        return { bytes: b, canales: canales, sr: buffer.sampleRate };
      });
    },

    /* bufferDesdePCM(datos) -> AudioBuffer
     * Reconstruye un AudioBuffer de las muestras guardadas. */
    bufferDesdePCM: function (datos) {
      var Motor = MDS.multiplayMotor;
      Motor.init();
      var ctx = Motor.ctx;
      /* `byteLength`, NO `length`: un ArrayBuffer no tiene `length` y con `length`
       * esto sale NaN, y `createBuffer` recibe 0 frames y revienta. */
      var buf = ctx.createBuffer(datos.canales,
        Math.floor(datos.bytes.byteLength / (4 * datos.canales)), datos.sr);
      var plano = new Float32Array(datos.bytes);
      for (var c = 0; c < datos.canales; c++) {
        var d = buf.getChannelData(c);
        for (var i = 0; i < buf.length; i++) d[i] = plano[i * datos.canales + c];
      }
      return buf;
    },

    /* guardarSesionEnDisco() -> Promise<{metadatos, audio, errores}> */
    guardarSesionEnDisco: function () {
      var self = this;
      var sesion = this.sesionActual;
      var salida = { metadatos: false, audio: 0, errores: [] };
      if (!sesion) return Promise.resolve(salida);

      /* 1) Metadatos. Sin audio: aquí no cabe. */
      var datos = {
        titulo: sesion.titulo,
        creado: sesion.creado,
        /* 3 = el audio va aparte. Al abrir se distingue por esto. */
        version: 3,
        pistas: sesion.pistas.map(function (p) {
          return {
            id: p.id,
            nombre: p.nombre,
            /* Identidad del tema de origen. Se guarda para que al abrir la
               sesión la pista siga sabiendo de qué canción viene: si se
               perdiera, volver a cargar esa canción desde la biblioteca la
               duplicaría (la deduplicación compara este campo). */
            temaId: p.temaId,
            volumen: p.volumen !== undefined ? p.volumen : 1,
            pan: p.pan,
            silencio: p.silencio,
            solo: p.solo,
            /* El alto de la pista es parte de cómo se estaba viendo la sesión:
             * si no se guarda, al abrir vuelve todo a la misma altura y se
             * pierde el trabajo de puesta a punto. */
            altura: p.altura,
            clips: (p.clips || []).map(function (c) {
              return {
                id: c.id,
                nombre: c.nombre,
                inicio: c.inicio || 0,
                fin: c.fin || 0,
                largoOriginal: c.largoOriginal || 0,
                duracion: c.duracion || 0,
                posicion: c.posicion || 0,
                fundidoEntrada: c.fundidoEntrada || 0,
                fundidoSalida: c.fundidoSalida || 0,
                velocidad: c.velocidad,
                envolvente: c.envolvente
              };
            })
          };
        })
      };
      try {
        localStorage.setItem('mds_multiplay_' + encodeURIComponent(sesion.titulo),
          JSON.stringify(datos));
        salida.metadatos = true;
      } catch (e) {
        salida.errores.push('metadatos: ' + (e && e.message ? e.message : e));
      }

      /* 2) Audio, en IndexedDB y en una sola entrada por sesión. */
      var pendientes = [];
      sesion.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (c.buffer && c.buffer.length) {
            pendientes.push(self.audioBufferAB(c.buffer).then(function (ab) {
              /* `audioBufferAB` ya devuelve {bytes, canales, sr}: no se vuelve a
               * envolver, o el audio queda anidado dos veces y al abrir no se
               * encuentra. */
              return { id: c.id, bytes: ab.bytes, canales: ab.canales, sr: ab.sr };
            }));
          }
        });
      });

      if (!pendientes.length) return Promise.resolve(salida);

      return Promise.all(pendientes).then(function (lista) {
        var audio = {};
        lista.forEach(function (x) { audio[x.id] = x; });
        return MDS.proyecto.audio.guardar(self.claveAudioSesion(sesion.titulo), audio)
          .then(function () { salida.audio = lista.length; return salida; });
      }).catch(function (e) {
        salida.errores.push('audio: ' + (e && e.message ? e.message : e));
        return salida;
      });
    },

    /* recuperarAudioSesion(titulo) -> Promise<{id: ArrayBuffer}|null>
     * Lee el audio de una sesión de IndexedDB. `null` si no está. */
    recuperarAudioSesion: function (titulo) {
      return MDS.proyecto.audio.obtener(this.claveAudioSesion(titulo))
        .then(function (v) { return v || null; })
        .catch(function () { return null; });
    },

    /* guardarSilencioso() — guarda sin molestar, como hace Audacity.
     *
     * Antes llamaba a `this.guardar(true)`, que NO existe en este objeto: era un
     * no-op silencioso, o sea que el autoguardado no pasaba nunca. Ahora llama al
     * guardado de verdad, pero agrupando los avisos: cada edición entra en el
     * historial y guardar en cada una llenaría el almacén sin parar. */
    _programarGuardado: null,
    _ultimoGuardado: 0,
    guardarSilencioso: function () {
      var self = this;
      if (!this.sesionActual) return;
      var ahora = Date.now();
      var desde = ahora - (this._ultimoGuardado || 0);
      if (desde > 4000) {
        this._ultimoGuardado = ahora;
        this.guardarSesionEnDisco();
        return;
      }
      if (this._programarGuardado) return;
      this._programarGuardado = setTimeout(function () {
        self._programarGuardado = null;
        self._ultimoGuardado = Date.now();
        self.guardarSesionEnDisco();
      }, 4000 - desde);
    },

    /* posicionarCursorDesdeEvento(e) */
    posicionDesdeEvento: function (e, onda) {
      var rect = onda.getBoundingClientRect();
      return this.xASegundos(e.clientX - rect.left);
    },

    altoEnPixeles: function (fila) {
      return fila ? fila.clientHeight - 8 : 100;
    },
    /* generarTono(tipo, segundos) -> clip
     * «Generar» de Audacity: ruido de verdad, generado aqui mismo, que se
     * puede usar para probar el motor sin necesidad de ningun archivo. */
    generarTono: function (tipo, segundos) {
      var s = this.sesionActual;
      if (!s) return null;
      var Motor = MDS.multiplayMotor;
      var ctx = Motor.init();
      var sr = ctx.sampleRate;
      var dur = Math.max(0.1, segundos || 1);
      var buf = ctx.createBuffer(1, Math.floor(dur * sr), sr);
      var d = buf.getChannelData(0);
      var i;
      if (tipo === 'tono') {
        for (i = 0; i < d.length; i++) d[i] = Math.sin(2 * Math.PI * 440 * i / sr) * 0.6;
      } else if (tipo === 'rosa') {
        /* Ruido rosa por el metodo de Voss: va mas grave que el blanco. */
        var b = [0, 0, 0, 0, 0, 0, 0];
        for (i = 0; i < d.length; i++) {
          var blanco = Math.random() * 2 - 1;
          b[0] = 0.99886 * b[0] + blanco * 0.0555179;
          b[1] = 0.99332 * b[1] + blanco * 0.0750759;
          b[2] = 0.96900 * b[2] + blanco * 0.1538520;
          b[3] = 0.86650 * b[3] + blanco * 0.3104856;
          b[4] = 0.55000 * b[4] + blanco * 0.5329522;
          b[5] = -0.7616 * b[5] - blanco * 0.0168980;
          d[i] = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] +
            blanco * 0.5362) * 0.11;
          b[6] = blanco * 0.115926;
        }
      } else {
        /* Silencio: ni un ruido, que es justo lo que se quiere medir. */
        for (i = 0; i < d.length; i++) d[i] = 0;
      }
      /* Va a la ultima pista, que es la que esta activa, como en Audacity. Si
       * se crease una pista propia cada vez, el mismo clip acabaria en dos
       * sitios y las acciones del menu se aplicarian dos veces. */
      var pista = s.pistas[s.pistas.length - 1];
      if (!pista) {
        this.anyadirPista('', T('multiplay.pista1', 'Pista 1'), 0);
        pista = s.pistas[s.pistas.length - 1];
      }
      var clip = {
        id: 'clip_gen_' + (++this.clipId),
        nombre: tipo === 'tono' ? T('multiplay.tono440', 'Tono 440 Hz')
          : tipo === 'rosa' ? T('multiplay.ruidoRosa', 'Ruido rosa') : T('multiplay.silencio', 'Silencio'),
        buffer: buf,
        inicio: 0, fin: dur, duracion: dur, largoOriginal: dur,
        posicion: this.duracionSesion(), velocidad: 1,
        fundidoEntrada: 0, fundidoSalida: 0
      };
      this.recordar('generar');
      pista.clips.push(clip);
      this.actualizarPistasUI();
      this.mensaje(T('multiplay.generadoClip', { nombre: clip.nombre, t: this.formatoTiempo(dur) }), 'ok');
      return clip;
    },

/* =====================================================================
   Inspector de muestras: leer y escribir el valor exacto de cada muestra.

   Es la parte «a nivel de muestra» de verdad. Con la onda dibujada no se
   distingue una muestra de su vecina; aquí se ven los números, y escribirlos
   cambia el audio que se reproduce.

   Se actualiza solo cuando el cursor está sobre un clip y hay sitio de sobra
   para que dos muestras se vean distintas.
   ===================================================================== */

    /* MUESTA_VISIBLE: cuántas muestras se enseñan a la vez. Con 17 caben en
     * cualquier pantalla sin barra de desplazamiento y se ven de un vistazo. */
    MUESTA_VISIBLE: 17,

    /* pintarInspectorMuestras() -> undefined
     * Dibuja la fila de muestras alrededor del cursor. */
    pintarInspectorMuestras: function () {
      var self = this;
      var panel = document.getElementById('multiplay-muestras');
      var cuerpo = document.getElementById('aud-muestras-tabla');
      var info = document.getElementById('aud-muestras-info');
      if (!panel || !cuerpo) return;

      /* Primero se busca la muestra bajo el cursor, porque el ancho de
       * una muestra depende de la frecuencia de muestreo de ESE clip:
       * no es lo mismo 44,1 kHz que 48 kHz ni que 96 kHz. Suponer
       * 44100 dejaba el inspector sin aparecer nunca. */
      var m = this.muestraEn(this.posicionCursor || 0);

      var pps = this.pxPorSegundo();
      var sr = m ? m.frecuencia : 44100;
      var ancho = pps / sr;
      if (ancho < this.MUESTA_PX) {
        panel.hidden = true;
        return;
      }
      panel.hidden = false;

      if (!m) {
        if (info) info.textContent = T('multipista.ponCursorClip');
        cuerpo.innerHTML = '';
        return;
      }
      var datos = m.clip.buffer.getChannelData(0);
      var mitad = Math.floor(this.MUESTA_VISIBLE / 2);
      var centro = m.indice;
      if (info) {
        /* `total` salía aquí sin estar declarado en ningún sitio, así que esto
         * tiraba `ReferenceError` cada vez que el cursor se ponía sobre un clip
         * con zoom suficiente. Y el texto se había partido al quitar una línea:
         * la segunda mitad quedaba como expresión suelta. El total de muestras
         * es el largo del buffer. */
        info.textContent = T('multipista.muestraDe', {
          centro: centro.toLocaleString(),
          total: datos.length.toLocaleString()
        }) + ' · ' +
          this.frecuenciaACorto(centro / m.frecuencia) + ' (' +
          m.frecuencia.toLocaleString() + ' Hz)';
      }

      cuerpo.innerHTML = '';
      var desde = Math.max(0, centro - mitad);
      var hasta = Math.min(datos.length - 1, desde + this.MUESTA_VISIBLE - 1);
      for (var i = desde; i <= hasta; i++) {
        var celda = this.crear('div', 'aud-muestra-celda' + (i === centro ? ' actual' : ''));
        var inp = document.createElement('input');
        inp.type = 'text';
        inp.value = datos[i].toFixed(6);
        inp.title = T('multiplay.valorMuestra', { i: i });
        var etq = this.crear('span', null,
          self.frecuenciaACorto(i / m.frecuencia));
        celda.appendChild(inp);
        celda.appendChild(etq);
        cuerpo.appendChild(celda);
        /* `inp` y `celda` se declaran con `var`, que es de función y no
         * de bloque: si se dejan sueltas, TODOS los handlers de cambio
         * comparten la misma variable y, al terminar el bucle, todos
         * leen el valor del ÚLTIMO input. Por eso editar una muestra
         * escribía el valor de otra celda distinta. Se pasan por
         * parámetro a la clausura para que cada handler tenga el suyo. */
        inp.addEventListener('change', (function (indice, entrada) {
          return function () {
            var v = parseFloat(entrada.value);
            if (isNaN(v)) { entrada.value = datos[indice].toFixed(6); return; }
            if (self.ponerMuestra(m.clip, indice, v)) {
              self.pintarInspectorMuestras();
              self.refrescarClip(m.pista.id, m.clip.id);
            }
          };
        })(i, inp));
      }
    },

    /* frecuenciaACorto(seg) -> '0:00.012'
     * El instante en el que cae la muestra, para poder situarla sin contar. */
    frecuenciaACorto: function (seg) {
      var m = Math.floor(seg / 60);
      var s = seg - m * 60;
      return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
    },

    /* colocarMuestraBanda(muestra, valor)
     * Escribe una muestra y devuelve si pudo. Igual que ponerMuestra pero
     * aceptando directamente lo que devuelve muestraEn. */
    colocarMuestraBanda: function (m, valor) {
      if (!m) return false;
      return this.ponerMuestra(m.clip, m.indice, valor, m.canal);
    },

/* ---------- Invertir, reducir ruido y editar a nivel de muestra ---------- */

    /* respaldarClip(clip) -> undefined
     * Guarda el audio original antes de tocarlo. Todas estas operaciones son NO
     * DESTRUCTIVAS en ese sentido: siempre se puede volver al original sin
     * volver a importar el archivo. */
    respaldarClip: function (clip) {
      if (clip && clip.buffer && clip.buffer.sampleRate && !clip.bufferOriginal) {
        clip.bufferOriginal = clip.buffer;
        clip._respaldoPista = clip._pistaId;
      }
    },

    /* restaurarOriginal(clip) -> bool
     * Vuelve al audio tal y como se importó. */
    restaurarOriginal: function (clip) {
      if (!clip || !clip.bufferOriginal) return false;
      clip.buffer = clip.bufferOriginal;
      clip.envolvente = null;
      this.actualizarPistasUI();
      return true;
    },

    /* Devuelve un AudioContext utilizable, creándolo si hace falta. */
    contextoAudio: function () {
      var Motor = MDS.multiplayMotor;
      if (!Motor.ctx) Motor.ctx = Motor.init();
      return Motor.ctx;
    },

    /* ---------- INVERTIR ---------- */

    /* invertirClip(pistaId, clipId) -> bool
     * Da la vuelta a un clip entero. El original queda guardado, así que se
     * puede volver atrás desde el mismo sitio. */
    invertirClip: function (pistaId, clipId) {
      var clip = this.buscarClip(pistaId, clipId);
      if (!clip || !clip.buffer) return false;
      this.recordar('invertir');
      this.respaldarClip(clip);
      var ctx = this.contextoAudio();
      var viejo = clip.buffer;
      var nuevo = ctx.createBuffer(viejo.numberOfChannels, viejo.length, viejo.sampleRate);
      for (var ch = 0; ch < viejo.numberOfChannels; ch++) {
        nuevo.getChannelData(ch).set(MDS.dsp.revertir(viejo.getChannelData(ch)));
      }
      clip.buffer = nuevo;
      this.actualizarPistasUI();
      this.mensaje(T('multiplay.invertidoClip', { nombre: clip.nombre }), 'ok');
      return true;
    },

    /* invertirSeleccion() -> int
     * Invierte la fase (multiplica por -1) solo el tramo marcado, en todos los clips que lo toquen. */
    invertirSeleccion: function () {
      var s = this.sesionActual;
      var sel = this.seleccion;
      if (!s || !sel || sel.hasta <= sel.desde) {
        this.mensaje(T('multiplay.marcaIntervalo', 'Marca antes un intervalo'), 'error');
        return 0;
      }
      var self = this;
      var n = 0;
      this.recordar('invertir seleccion');
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (!c.buffer) return;
          var ini = Math.max(c.posicion, sel.desde);
          var fin = Math.min(c.posicion + c.duracion, sel.hasta);
          if (fin <= ini) return;
          self.respaldarClip(c);
          var ctx = self.contextoAudio();
          var viejo = c.buffer;
          var nuevo = ctx.createBuffer(viejo.numberOfChannels, viejo.length, viejo.sampleRate);
          var vel = c.velocidad > 0 ? c.velocidad : 1;
          var sr = viejo.sampleRate;
          for (var ch = 0; ch < viejo.numberOfChannels; ch++) {
            var datos = viejo.getChannelData(ch);
            var copia = new Float32Array(datos);
            /* Inversión de fase (multiplicar por -1) en el tramo seleccionado.
             * El resto del archivo queda intacto. */
            var a = Math.floor(((c.inicio || 0) + (ini - c.posicion) * vel) * sr);
            var b = Math.floor(((c.inicio || 0) + (fin - c.posicion) * vel) * sr);
            a = Math.max(0, Math.min(a, datos.length));
            b = Math.max(a, Math.min(b, datos.length));
            for (var i = a; i < b; i++) {
              copia[i] = -copia[i];
            }
            nuevo.getChannelData(ch).set(copia);
          }
          c.buffer = nuevo;
          n++;
        });
      });
      this.actualizarPistasUI();
      this.mensaje(n ? T('multiplay.invertidoTramo', { n: n }) :
        T('multiplay.tramoSinAudio', 'En el tramo marcado no hay audio'), n ? 'ok' : 'error');
      return n;
    },

    /* ---------- REDUCCIÓN DE RUIDO ---------- */

    /* tomarPerfilRuido() -> perfil|null
     * Saca el molde del ruido de fondo del intervalo marcado. Es el paso uno, y
     * el paso en el que más se puede estropear todo: hay que señalar un trozo
     * donde SOLO haya ruido, porque si se incluye música el perfil se lleva por
     * delante precisamente lo que se quiere conservar. */
    tomarPerfilRuido: function () {
      var s = this.sesionActual;
      var sel = this.seleccion;
      if (!s) return null;
      if (!sel || sel.hasta <= sel.desde) {
        this.mensaje(T('multiplay.perfilRuidoRequisito', 'Marca antes un trozo que sea SOLO ruido de fondo'), 'error');
        return null;
      }
      var perfil = null;
      s.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (!c.buffer || perfil) return;
          var ini = Math.max(c.posicion, sel.desde);
          var fin = Math.min(c.posicion + c.duracion, sel.hasta);
          if (fin - ini < 0.2) return;
          var vel = c.velocidad > 0 ? c.velocidad : 1;
          var sr = c.buffer.sampleRate;
          var datos = c.buffer.getChannelData(0);
          var a = Math.max(0, Math.floor(((c.inicio || 0) + (ini - c.posicion) * vel) * sr));
          var b = Math.min(datos.length, Math.floor(((c.inicio || 0) + (fin - c.posicion) * vel) * sr));
          if (b - a < 512) return;
          perfil = MDS.dsp.perfilDeRuido(datos, {
            desde: a, hasta: b, fft: 2048, sampleRate: sr
          });
        });
      });
      if (!perfil) {
        this.mensaje(T('multiplay.tramoSinAudioSuficiente', 'En el tramo marcado no hay audio suficiente'), 'error');
        return null;
      }
      this.perfilRuido = perfil;
      this.mensaje(T('multiplay.perfilTomado', { d: this.formatoTiempo(sel.desde), h: this.formatoTiempo(sel.hasta) }), 'ok');
      return perfil;
    },

    /* aplicarReduccionRuido(opciones) -> int
     * Quita el ruido de TODOS los clips. El original queda guardado en cada uno,
     * así que se puede deshacer y también volver al audio importado. */
    aplicarReduccionRuido: function (opciones) {
      var s = this.sesionActual;
      opciones = opciones || {};
      if (!s) return 0;
      if (!this.perfilRuido) {
        this.mensaje(T('multiplay.perfilPrimero', 'Primero hay que tomar un perfil de ruido de un tramo donde solo haya ruido'), 'error');
        return 0;
      }
      var perfil = this.perfilRuido;
      var op = {
        reduccion: opciones.reduccion === undefined ? 18 : opciones.reduccion,
        sensibilidad: opciones.sensibilidad === undefined ? 0.5 : opciones.sensibilidad,
        suavizado: opciones.suavizado === undefined ? 0.5 : opciones.suavizado
      };
      var self = this;
      this.recordar('reducir ruido');
      var n = 0;
      s.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (!c.buffer) return;
          self.respaldarClip(c);
          var viejo = c.buffer;
          var nuevo = self.contextoAudio()
            .createBuffer(viejo.numberOfChannels, viejo.length, viejo.sampleRate);
          /* El perfil se midió con una ventana de 2048. Si el clip viniera a
           * otra frecuencia de muestreo, las bandas no compararian. */
          var perfilLocal = viejo.sampleRate === perfil.sampleRate
            ? perfil
            : MDS.dsp.perfilDeRuido(viejo.getChannelData(0), {
                desde: 0,
                hasta: Math.min(viejo.length, Math.floor(viejo.sampleRate * 0.2)),
                fft: perfil.fft,
                sampleRate: viejo.sampleRate
              });
          for (var ch = 0; ch < viejo.numberOfChannels; ch++) {
            nuevo.getChannelData(ch).set(
              MDS.dsp.reducirRuido(viejo.getChannelData(ch), perfilLocal, op));
          }
          c.buffer = nuevo;
          c.operandosRuido = op;
          n++;
        });
      });
      this.actualizarPistasUI();
      this.mensaje(n ? T('multiplay.ruidoReducido', { n: n, r: op.reduccion, s: Math.round(op.sensibilidad * 100) }) :
        T('multiplay.noHayQueLimpiar', 'No hay clips que limpiar'), n ? 'ok' : 'error');
      return n;
    },

    /* restaurarTodosLosOriginales() -> int
     * Vuelve al audio tal como se importó, deshaciendo invertir y reducir. */
    restaurarTodosLosOriginales: function () {
      var s = this.sesionActual;
      if (!s) return 0;
      this.recordar('volver al original');
      var n = 0;
      s.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (c.bufferOriginal) {
            c.buffer = c.bufferOriginal;
            c.envolvente = null;
            n++;
          }
        });
      });
      this.actualizarPistasUI();
      this.mensaje(n ? T('multiplay.vueltoOriginal', { n: n }) :
        T('multiplay.nadaProcesado', 'No había nada procesado'), 'ok');
      return n;
    },

    /* ---------- EDICIÓN A NIVEL DE MUESTRA ---------- */

    /* MUESTA_PX: ancho mínimo por muestra para dibujarla punto a punto. Con el
     * zoom normal una muestra es subpíxel y no hay nada que ver; a partir de
     * este ancho ya se distinguen una de otra. */
    MUESTA_PX: 3,

    /* muestraEn(seg) -> {clip, pista, indice, valor} | null
     * Qué muestra hay bajo el cursor, con su valor. */
    muestraEn: function (seg) {
      var s = this.sesionActual;
      if (!s) return null;
      for (var i = 0; i < s.pistas.length; i++) {
        var p = s.pistas[i];
        var lista = p.clips || [];
        for (var j = 0; j < lista.length; j++) {
          var c = lista[j];
          if (!c.buffer) continue;
          if (seg < c.posicion || seg > c.posicion + c.duracion) continue;
          var vel = c.velocidad > 0 ? c.velocidad : 1;
          var off = (c.inicio || 0) + (seg - c.posicion) * vel;
          var idx = Math.floor(off * c.buffer.sampleRate);
          if (idx < 0 || idx >= c.buffer.length) continue;
          return {
            clip: c, pista: p, indice: idx, canal: 0,
            valor: c.buffer.getChannelData(0)[idx],
            frecuencia: c.buffer.sampleRate
          };
        }
      }
      return null;
    },

    /* ponerMuestra(clip, indice, valor, canal) -> bool
     * Escribe el valor de UNA muestra. Esto sí es edición a nivel de muestra:
     * lo que se cambia en el inspector es exactamente lo que suena. */
    ponerMuestra: function (clip, indice, valor, canal) {
      if (!clip || !clip.buffer) return false;
      var datos = clip.buffer.getChannelData(canal || 0);
      if (indice < 0 || indice >= datos.length) return false;
      this.recordar('editar muestra');
      this.respaldarClip(clip);
      /* El historial guarda los buffers por REFERENCIA para ahorrar
       * memoria. Si se escribiera sobre el array tal cual, la foto
       * guardada apuntaría al mismo array ya cambiado y el deshacer
       * no devolvería nada. Se copia el buffer primero: la foto
       * conserva el original y el clip pasa a trabajar sobre la copia. */
      var ctx = this.contextoAudio();
      var copia = ctx.createBuffer(
        clip.buffer.numberOfChannels, clip.buffer.length, clip.buffer.sampleRate);
      for (var ch = 0; ch < clip.buffer.numberOfChannels; ch++) {
        copia.getChannelData(ch).set(clip.buffer.getChannelData(ch));
      }
      clip.buffer = copia;
      copia.getChannelData(canal || 0)[indice] =
        Math.max(-1, Math.min(1, valor));
      return true;
    },

    /* ---------- Menú de herramientas de audio ---------- */

    menuAudio: function (menu) {
      var self = this;
      var lista = document.getElementById('aud-menu-lista');
      if (!lista) return;
      var M = this;
      var ITEMS = {
        audio: [
          ['—', 'separador'],
          ['Invertir el clip', 'invertir-clip'],
          ['Invertir el intervalo marcado', 'invertir-sel'],
          ['—', 'separador'],
          ['1. Tomar perfil de ruido del intervalo', 'perfil'],
          ['2. Reducir el ruido de toda la pista', 'reducir'],
          ['Volver al audio original', 'original'],
          ['—', 'separador'],
          ['— Reducción: intensidad y sensibilidad', 'rango'],
          ['Reducir…  suave (12 dB, 30 %)', 'reducir-suave'],
          ['Reducir…  normal (18 dB, 50 %)', 'reducir-normal'],
          ['Reducir…  fuerte (30 dB, 75 %)', 'reducir-fuerte']
        ]
      };
      if (!ITEMS[menu]) return;
      lista.dataset.actual = menu;
      lista.innerHTML = '';
      ITEMS[menu].forEach(function (item) {
        if (item[1] === 'separador') {
          var sep = document.createElement('div');
          sep.className = 'aud-menu-sep';
          lista.appendChild(sep);
          return;
        }
        if (item[1] === 'rango') {
          var et = document.createElement('div');
          et.className = 'aud-menu-rango';
          et.textContent = item[0].replace('— ', '');
          lista.appendChild(et);
          return;
        }
        var b = document.createElement('button');
        b.textContent = item[0];
        b.addEventListener('click', function () {
          lista.hidden = true;
          self.accionAudio(item[1]);
        });
        lista.appendChild(b);
      });
      lista.hidden = false;
    },

    accionAudio: function (accion) {
      var M = this;
      var s = this.sesionActual;
      if (!s) return;
      var pid = this.clipSeleccionado ? this.pistaDelClip(this.clipSeleccionado) : null;
      var cid = this.clipSeleccionado;
      switch (accion) {
        case 'invertir-clip':
          if (!cid || !this.invertirClip(pid, cid)) {
            this.mensaje(T('multiplay.seleccionaClip', 'Selecciona antes un clip'), 'error');
          }
          break;
        case 'invertir-sel': this.invertirSeleccion(); break;
        case 'perfil': this.tomarPerfilRuido(); break;
        case 'reducir': this.aplicarReduccionRuido({}); break;
        case 'reducir-suave': this.aplicarReduccionRuido({ reduccion: 12, sensibilidad: 0.3 }); break;
        case 'reducir-normal': this.aplicarReduccionRuido({ reduccion: 18, sensibilidad: 0.5 }); break;
        case 'reducir-fuerte': this.aplicarReduccionRuido({ reduccion: 30, sensibilidad: 0.75 }); break;
        case 'original': this.restaurarTodosLosOriginales(); break;
      }
    },

    pistaDelClip: function (clipId) {
      var s = this.sesionActual;
      if (!s) return null;
      for (var i = 0; i < s.pistas.length; i++) {
        var lista = s.pistas[i].clips || [];
        for (var j = 0; j < lista.length; j++) {
          if (lista[j].id === clipId) return s.pistas[i].id;
        }
      }
      return null;
    },

/* ---------- Portapapeles de verdad y WAV ---------- */

    /* audioBufferAWav(buffer) -> Blob
     * Pasa un AudioBuffer a un WAV de 16 bits, que es lo que casi todo el
     * mundo sabe abrir. Sin esto, «copiar» no servia para nada fuera de la
     * aplicación: el portapapeles solo vivía dentro de la pestaña. */
    audioBufferAWav: function (buffer) {
      var canales = buffer.numberOfChannels;
      var sr = buffer.sampleRate;
      var largo = buffer.length;
      var bytes = 44 + largo * canales * 2;
      var vista = new DataView(new ArrayBuffer(bytes));

      function texto(offset, cadena) {
        for (var i = 0; i < cadena.length; i++) {
          vista.setUint8(offset + i, cadena.charCodeAt(i));
        }
      }
      texto(0, 'RIFF');
      vista.setUint32(4, bytes - 8, true);
      texto(8, 'WAVE');
      texto(12, 'fmt ');
      vista.setUint32(16, 16, true);
      vista.setUint16(20, 1, true);              // PCM sin comprimir
      vista.setUint16(22, canales, true);
      vista.setUint32(24, sr, true);
      vista.setUint32(28, sr * canales * 2, true);
      vista.setUint16(32, canales * 2, true);
      vista.setUint16(34, 16, true);
      texto(36, 'data');
      vista.setUint32(40, largo * canales * 2, true);

      var datos = [];
      for (var ch = 0; ch < canales; ch++) datos.push(buffer.getChannelData(ch));
      var pos = 44;
      for (var n = 0; n < largo; n++) {
        for (var c2 = 0; c2 < canales; c2++) {
          var v = Math.max(-1, Math.min(1, datos[c2][n]));
          vista.setInt16(pos, v < 0 ? v * 0x8000 : v * 0x7FFF, true);
          pos += 2;
        }
      }
      return new Blob([vista], { type: 'audio/wav' });
    },

    /* mezclarSesion(opciones) -> Promise<AudioBuffer>
     * Coge lo que hay en la sesión, le aplica las ganancias y lo devuelve como
     * un solo audio. Es lo que suena; no solo lo que se ve.
     *
     * Se renderiza con un OfflineAudioContext, que es el mismo motor que el de
     * la reproducción: lo que se exporta es exactamente lo que se escucha. */
    mezclarSesion: function (opciones) {
      opciones = opciones || {};
      var s = this.sesionActual;
      if (!s || !s.pistas.length) return null;
      var Motor = MDS.multiplayMotor;
      var anterior = Motor.ctx;
      var sr = anterior ? anterior.sampleRate : 44100;
      var dur = this.duracionSesion() + (opciones.margen || 0.1);
      if (!(dur > 0)) return null;

      var offline = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
      var haySolo = s.pistas.some(function (p) { return p.solo; });
      var pistas = s.pistas.map(function (p) {
        return {
          id: p.id, nombre: p.nombre,
          volumen: (p.silencio || (haySolo && !p.solo)) ? 0
            : (typeof p.volumen === 'number' ? p.volumen : 1),
          pan: typeof p.pan === 'number' ? p.pan : 0,
          clips: (p.clips || []).filter(function (c) {
            return !c.silenciado && c.buffer;
          })
        };
      }).filter(function (p) { return p.clips.length; });
      if (!pistas.length) return null;

      Motor.ctx = offline;
      Motor.fuentes = [];
      Motor.ganancias = {};
      Motor.paneos = {};
      Motor.reproducir({ pistas: pistas, volumenMaestro: opciones.volumenMaestro || 1 }, 0);
      /* `Motor.reproducir` deja un `setInterval` de 50 ms y `reproduciendo` a
       * true. Al acabar el render hay que PARAR el motor antes de devolver el
       * contexto: si no, ese temporador se queda vivo leyendo el
       * `currentTime` del contexto real, y durante la exportación el cursor de
       * la pista se mueve solo. Antes solo se restauraba el contexto. */
      var restaurar = function () {
        Motor.detener();
        Motor.ctx = anterior;
      };
      return offline.startRendering().then(function (r) {
        restaurar();
        return r;
      }, function (e) {
        restaurar();
        throw e;
      });
    },

    /* saturacionDe(buffer) -> { pico, muestras, porcentaje, antesDe }
     * Cuenta cuántas muestras se salen del rango. Sumar pistas al máximo lo
     * revienta: dos pistas a 1,0 dan 2,0 y el audio suena cortado y seco.
     * Audicity avisa de lo mismo; aquí se mide y se dice, en vez de exportar
     * un fichero que ya nadie va a querer oír. */
    saturacionDe: function (buffer) {
      var pico = 0, malas = 0, primera = -1, total = 0;
      for (var ch = 0; ch < buffer.numberOfChannels; ch++) {
        var d = buffer.getChannelData(ch);
        total += d.length;
        for (var i = 0; i < d.length; i++) {
          var a = d[i] < 0 ? -d[i] : d[i];
          if (a > pico) pico = a;
          if (a > 1) { malas++; if (primera < 0) primera = i / buffer.sampleRate; }
        }
      }
      return {
        pico: pico,
        muestras: malas,
        porcentaje: total ? (malas / total) * 100 : 0,
        antesDe: primera,
        total: total
      };
    },

    /* normalizarBuffer(buffer, objetivo) -> AudioBuffer
     * Baja TODO el audio hasta que el punto más alto llegue al objetivo. Es lo
     * que hace Audacity con «Normalizar», y es lo que hay que hacer cuando la
     * suma de las pistas se pasa de 1. */
    normalizarBuffer: function (buffer, objetivo) {
      var sat = this.saturacionDe(buffer);
      if (!(sat.pico > 0)) return buffer;
      var factor = (objetivo === undefined ? 0.89 : objetivo) / sat.pico;
      if (factor >= 1) return buffer;
      for (var ch = 0; ch < buffer.numberOfChannels; ch++) {
        var d = buffer.getChannelData(ch);
        for (var i = 0; i < d.length; i++) d[i] *= factor;
      }
      return buffer;
    },

    /* exportarMezclaWav() -> Promise
     * Renderiza la sesión y la descarga como WAV. Es la vía para que alguien
     * pueda ESCUCHAR de verdad lo que se ha hecho: por mucho que se mida la
     * señal, mientras no haya un oído detrás no se sabe si suena bien. */
    exportarMezclaWav: function () {
      var self = this;
      this.mensaje(T('multipista.mezclando'));
      var p = this.mezclarSesion();
      if (!p) { this.mensaje(T("multipista.noExportable"), 'error'); return Promise.resolve(null); }
      return p.then(function (buffer) {
        var sat = self.saturacionDe(buffer);
        if (sat.muestras > 0) {
          /* Se avisa ANTES de exportar y se deja elegir: bajar el volumen a
           * ciegas cambia lo que ha hecho el usuario sin que lo pidiera. */
          /* Decisión 6: cuadro en pantalla, no ventana del navegador. Se ve
             el PIQUE EXACTO y se ofrece normalizar antes de exportar, para
             que nada se corte. Se deja elegir: bajar el volumen a ciegas
             cambia lo que ha hecho el usuario sin que lo pidiera. */
          if (window.MDS && window.MDS.confirmar) {
            var avisado = false;
            window.MDS.confirmar({
              titulo: T('multipista.saturaTitulo',
                "La mezcla se pasa de nivel"),
              lineas: [
                T('multiplay.exportarSatura', {
                  pico: sat.pico.toFixed(2), muestras: sat.muestras,
                  porcentaje: sat.porcentaje.toFixed(2)
                }, "La mezcla se pasa de nivel: el punto más alto llega a "
                  + "{pico} y hay {muestras} muestras ({porcentaje} %) por "
                  + "encima del máximo."),
                T('multipista.saturaConsecuencia',
                  "Si exporta así, esas partes sonarán cortadas."),
                T('multipista.saturaPregunta',
                  "¿Normalizar antes de exportar para que nada se corte?")
              ],
              aceptar: T('multipista.saturaNormalizar',
                "Sí, normalizar y exportar"),
              cancelar: T('multipista.saturaComoEsta',
                "Exportar como está"),
              alAceptar: function () {
                avisado = true;
                self.normalizarBuffer(buffer, 0.89);
                self.mensaje(T('multipista.exportadoSinNormalizar',
                  {muestras: sat.muestras,
                   porcentaje: sat.porcentaje.toFixed(2)}), 'error');
              }
            });
          } else if (confirm(T('multiplay.exportarSatura', {
              pico: sat.pico.toFixed(2), muestras: sat.muestras,
              porcentaje: sat.porcentaje.toFixed(2)
            }, "La mezcla se pasa de nivel: el punto más alto llega a {pico} "
              + "y hay {muestras} muestras ({porcentaje} %) por encima del "
              + "máximo. ¿Normalizar antes de exportar?"))) {
            self.normalizarBuffer(buffer, 0.89);
          } else {
            self.mensaje(T('multipista.exportadoSinNormalizar',
              {muestras: sat.muestras, porcentaje: sat.porcentaje.toFixed(2)}),
              'error');
          }
        }
        var blob = self.audioBufferAWav(buffer);
        var nombre = ((self.sesionActual && self.sesionActual.titulo) || 'mezcla')
          .replace(/[^\w\- ]+/g, '_').slice(0, 60) + '.wav';
        if (window.MDS && typeof window.MDS.descargarArchivo === "function") {
          window.MDS.descargarArchivo(blob, nombre);
        } else {
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = nombre;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        }
        self.mensaje(T('multipista.exportado', {archivo: a.download, duracion: self.formatoTiempo(buffer.duration)}), 'ok');
        return blob;
      }).catch(function (e) {
        self.mensaje(T('multipista.noSePudoExportar', {error: e && e.message ? e.message : e}), 'error');
      });
    },

    /* seleccionRecortada() -> [{pista, clip}]
     * Los clips que tocan el intervalo marcado, o todos si no hay selección. */
    seleccionRecortada: function () {
      var s = this.sesionActual;
      if (!s) return [];
      var sel = this.seleccion;
      var hay = sel && sel.hasta > sel.desde;
      var desde = hay ? sel.desde : 0;
      var hasta = hay ? sel.hasta : this.duracionSesion();
      var out = [];
      s.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (!c.buffer) return;
          var solapa = Math.min(c.posicion + c.duracion, hasta) - Math.max(c.posicion, desde);
          if (solapa > 0) out.push({ pista: p, clip: c, desde: desde, hasta: hasta });
        });
      });
      return out;
    },

    /* mezclarRecorte(partes) -> Promise<AudioBuffer>
     * Renderiza solo el intervalo marcado, con todo lo que lo cambia: las
     * ganancias de pista, el panorama, los fundidos y las envolventes. */
    mezclarRecorte: function (partes) {
      var Motor = MDS.multiplayMotor;
      var anterior = Motor.ctx;
      if (!anterior || !partes.length || !this.sesionActual) return Promise.resolve(null);
      var sr = anterior.sampleRate;
      var desde = Math.min.apply(null, partes.map(function (x) { return x.desde; }));
      var hasta = Math.max.apply(null, partes.map(function (x) { return x.hasta; }));
      var largo = Math.max(0.05, hasta - desde);
      var offline = new OfflineAudioContext(2, Math.ceil((largo + 0.05) * sr), sr);
      var self = this;
      var haySolo = this.sesionActual.pistas.some(function (p) { return p.solo; });

      var pistas = this.sesionActual.pistas.map(function (p) {
        return {
          id: p.id,
          volumen: (p.silencio || (haySolo && !p.solo)) ? 0
            : (typeof p.volumen === 'number' ? p.volumen : 1),
          pan: typeof p.pan === 'number' ? p.pan : 0,
          clips: (p.clips || []).filter(function (c) {
            return !c.silenciado && c.buffer;
          }).map(function (c) {
            /* Se reproduce desde el inicio del intervalo, que es como lo oye
             * quien pulsa reproducir ahí. */
            return {
              id: c.id, buffer: c.buffer,
              inicio: c.inicio || 0, fin: c.fin,
              duracion: c.duracion,
              posicion: Math.max(0, c.posicion - desde),
              velocidad: c.velocidad,
              fundidoEntrada: c.fundidoEntrada || 0,
              fundidoSalida: c.fundidoSalida || 0,
              envolvente: c.envolvente || null
            };
          })
        };
      }).filter(function (p) { return p.clips.length; });

      Motor.ctx = offline;
      Motor.fuentes = [];
      Motor.ganancias = {};
      Motor.paneos = {};
      Motor.reproducir({ pistas: pistas }, 0);
      /* Igual que en `mezclarSesion`: hay que parar el motor antes de devolver
       * el contexto, o su temporizador de posición se queda vivo sobre el
       * contexto real. */
      var restaurarRecorte = function () {
        Motor.detener();
        Motor.ctx = anterior;
      };
      return offline.startRendering().then(function (r) {
        restaurarRecorte();
        return r;
      }, function (e) { restaurarRecorte(); throw e; });
    },

    /* pegarBufferComoClip(buffer) -> clip
     * Pone un AudioBuffer suelto en la ultima pista, en el cursor. */
    pegarBufferComoClip: function (buffer) {
      var s = this.sesionActual;
      if (!s) return null;
      var pista = s.pistas[s.pistas.length - 1];
      if (!pista) {
        this.anyadirPista('', T('multiplay.pista1', 'Pista 1'), 0);
        pista = s.pistas[0];
      }
      var dur = buffer.duration;
      this.recordar('pegar del sistema');
      var clip = {
        id: this.nuevoIdClip(), _pistaId: pista.id,
        nombre: T('multiplay.clipPortapapeles', 'Audio del portapapeles'),
        buffer: buffer, inicio: 0, fin: dur, duracion: dur, largoOriginal: dur,
        posicion: this.posicionCursor || 0, velocidad: 1,
        fundidoEntrada: 0, fundidoSalida: 0
      };
      pista.clips.push(clip);
      this.clipSeleccionado = clip.id;
      this.actualizarPistasUI();
      return clip;
    },

    /* copiarAlSistema() -> Promise<boolean>
     * Mete el recorte en el portapapeles REAL del sistema, como audio. Con eso
     * se puede pegar en Audacity, en un chat o en cualquier editor de sonido.
     *
     * Si el navegador no lo permite, se dice con claridad y el portapapeles
     * interno sigue en su sitio: es mejor perder una función externa que
     * fingir que se copió. */
    copiarAlSistema: function () {
      var self = this;
      var partes = this.seleccionRecortada();
      if (!partes.length) {
        this.mensaje(T("multipista.nadaSeleccionadoCopiar"), 'error');
        return Promise.resolve(false);
      }
      return this.mezclarRecorte(partes).then(function (buffer) {
        if (!buffer) { self.mensaje(T('multiplay.sinAudioSeleccion', 'No hay audio en la selección'), 'error'); return false; }
        var blob = self.audioBufferAWav(buffer);
        if (!navigator.clipboard || typeof ClipboardItem === 'undefined' ||
            !navigator.clipboard.write) {
          self.mensaje(T('multiplay.noEscribirPortapapeles', 'Este navegador no deja escribir en el portapapeles del sistema; el audio queda copiado dentro de la aplicación'), 'error');
          return false;
        }
        return navigator.clipboard.write([new ClipboardItem({ 'audio/wav': blob })])
          .then(function () {
            self.mensaje(T('multiplay.copiadoPortapapeles', { t: self.formatoTiempo(buffer.duration) }), 'ok');
            return true;
          })
          .catch(function (e) {
            self.mensaje(T('multiplay.noCopiarSistema', {
              e: (e && e.name ? e.name : T('multiplay.motivoDesconocido', 'motivo desconocido'))
            }), 'error');
            return false;
          });
      });
    },

    /* leerDelSistema() -> Promise<boolean>
     * Trae audio del portapapeles del sistema y lo pega como clip nuevo. */
    leerDelSistema: function () {
      var self = this;
      var Motor = MDS.multiplayMotor;
      if (!navigator.clipboard || !navigator.clipboard.read) {
        this.mensaje(T('multiplay.noLeerPortapapeles', 'Este navegador no deja leer el portapapeles del sistema'), 'error');
        return Promise.resolve(false);
      }
      return navigator.clipboard.read().then(function (items) {
        var audio = null;
        for (var i = 0; i < items.length && !audio; i++) {
          var tipos = items[i].types || [];
          for (var j = 0; j < tipos.length; j++) {
            if (tipos[j].indexOf('audio') === 0) { audio = items[i].getType(tipos[j]); break; }
          }
        }
        if (!audio) { self.mensaje(T('multiplay.portapapelesSinAudio', 'El portapapeles no tiene audio'), 'error'); return false; }
        return audio.blob().then(function (b) { return b.arrayBuffer(); })
          .then(function (ab) {
            var ctx = Motor.ctx ||
              new (window.AudioContext || window.webkitAudioContext)();
            return ctx.decodeAudioData(ab);
          })
          .then(function (buffer) {
            self.pegarBufferComoClip(buffer);
            self.mensaje(T('multiplay.pegadoPortapapeles', { t: self.formatoTiempo(buffer.duration) }), 'ok');
            return true;
          });
      }).catch(function (e) {
        self.mensaje(T('multiplay.noLeerPortapapelesError', {
          e: (e && e.name ? e.name : T('multiplay.motivoDesconocido', 'motivo desconocido'))
        }), 'error');
        return false;
      });
    },

    buscarPistaPorNombre: function (nombre) {
      var s = this.sesionActual;
      if (!s) return null;
      for (var i = 0; i < s.pistas.length; i++) if (s.pistas[i].nombre === nombre) return s.pistas[i];
      return null;
    },

    /* estadisticas() -> objeto
     * «Analizar» de Audacity sobre lo seleccionado: pico y RMS de verdad,
     * leidos del buffer, no estimados. */
    estadisticas: function () {
      var s = this.sesionActual;
      var sel = this.seleccion;
      if (!s) return null;
      var desde = sel && sel.hasta > sel.desde ? sel.desde : 0;
      var hasta = sel && sel.hasta > sel.desde ? sel.hasta : this.duracionSesion();
      var pico = 0, suma = 0, n = 0, sonando = 0;
      s.pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (!c.buffer || !c.buffer.getChannelData) return;
          var vel = c.velocidad > 0 ? c.velocidad : 1;
          var ini = Math.max(c.posicion, desde);
          var fin = Math.min(c.posicion + c.duracion, hasta);
          if (fin <= ini) return;
          var sr = c.buffer.sampleRate;
          var d = c.buffer.getChannelData(0);
          var a = Math.floor((ini - c.posicion) * vel * sr);
          var b = Math.floor((fin - c.posicion) * vel * sr);
          a = Math.max(0, Math.min(a, d.length));
          b = Math.max(a, Math.min(b, d.length));
          for (var i = a; i < b; i++) {
            var v = d[i];
            var av = v < 0 ? -v : v;
            if (av > pico) pico = av;
            if (av > 0.001) sonando++;
            suma += v * v; n++;
          }
        });
      });
      var rms = n ? Math.sqrt(suma / n) : 0;
      var db = function (v) { return v > 0 ? (20 * Math.log(v) / Math.LN10).toFixed(1) : '-inf'; };
      var txt = T('multiplay.estadisticas', {
        p: db(pico), r: db(rms),
        d: (n ? (n / (s.pistas[0] && s.pistas[0].clips[0] && s.pistas[0].clips[0].buffer
          ? s.pistas[0].clips[0].buffer.sampleRate : 44100)).toFixed(2) : '0')
      }, 'Pico {p} dB · RMS {r} dB · {d} s');
      this.mensaje(txt, 'ok');
      return { pico: pico, rms: rms, muestras: n, duracion: n ? n / 44100 : 0, texto: txt };
    },

    /* seleccionarClip(pistaId, clipId) -> undefined */
    seleccionarClip: function (pistaId, clipId) {
      if (!this.sesionActual) return;
      this.sesionActual.pistas.forEach(function (p) {
        if (!p.clips) return;
        p.clips.forEach(function (c) {
          c.seleccionado = (p.id === pistaId && c.id === clipId);
        });
      });
      // Mostrar controles del clip seleccionado
      var controles = document.querySelectorAll('.multiplay-clip-controls[data-pista-id="' + pistaId + '"]');
      controles.forEach(function (ctrl) {
        ctrl.style.display = 'block';
      });
    },

    /* cortarClipInicio(pistaId) -> undefined */
    cortarClipInicio: function (pistaId) {
      var clip = this._clipSeleccionado(pistaId);
      if (!clip) return;
      var nuevoInicio = clip.inicio + 1;
      if (nuevoInicio < clip.fin) {
        clip.inicio = nuevoInicio;
        clip.duracion = clip.fin - clip.inicio;
        this.actualizarPistasUI();
      }
    },

    /* cortarClipFin(pistaId) -> undefined */
    cortarClipFin: function (pistaId) {
      var clip = this._clipSeleccionado(pistaId);
      if (!clip) return;
      var nuevoFin = clip.fin - 1;
      if (nuevoFin > clip.inicio) {
        clip.fin = nuevoFin;
        clip.duracion = clip.fin - clip.inicio;
        this.actualizarPistasUI();
      }
    },

    /* aplicarFundidoEntrada(pistaId) -> undefined */
    aplicarFundidoEntrada: function (pistaId) {
      var clip = this._clipSeleccionado(pistaId);
      if (!clip) return;
      clip.fundidoEntrada = Math.min(clip.fundidoEntrada + 0.5, clip.duracion);
      this.actualizarPistasUI();
    },

    /* aplicarFundidoSalida(pistaId) -> undefined */
    aplicarFundidoSalida: function (pistaId) {
      var clip = this._clipSeleccionado(pistaId);
      if (!clip) return;
      clip.fundidoSalida = Math.min(clip.fundidoSalida + 0.5, clip.duracion);
      this.actualizarPistasUI();
    },

    /* duplicarClipSeleccionado(pistaId) -> undefined */
    duplicarClipSeleccionado: function (pistaId) {
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return;
      var clip = this._clipSeleccionado(pistaId);
      if (!clip) return;
      var nuevo = this.clonarClip(clip);
      nuevo.id = this.nuevoIdClip();
      nuevo.posicion = clip.posicion + clip.duracion;
      nuevo.seleccionado = false;
      pista.clips.push(nuevo);
      this.actualizarPistasUI();
    },

    /* eliminarClipSeleccionado(pistaId) -> undefined */
    eliminarClipSeleccionado: function (pistaId) {
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return;
      var clip = this._clipSeleccionado(pistaId);
      if (!clip) return;
      var idx = pista.clips.findIndex(function (c) { return c.id === clip.id; });
      if (idx !== -1) {
        pista.clips.splice(idx, 1);
      }
      this.actualizarPistasUI();
    },

    /* _clipSeleccionado(pistaId) -> clip|null */
    _clipSeleccionado: function (pistaId) {
      if (!this.sesionActual) return null;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return null;
      return pista.clips.find(function (c) { return c.seleccionado; }) || null;
    },

    /* ============ ZOOM ============ */

    /* zoomIn() -> undefined
     * Acerca la línea temporal (aumenta el zoom). */
    zoomIn: function () {
      /* Delegan en `zoomFactor` para que haya UN solo tope. Antes cada uno tenía
       * el suyo (4 y 0,25) y el de los botones era 20000: el nivel que ponía el
       * indicador no era el que se aplicaba de verdad. */
      return this.zoomFactor(1.25);
    },

    /* zoomOut() -> undefined
     * Aleja la línea temporal (disminuye el zoom). */
    zoomOut: function () {
      return this.zoomFactor(1 / 1.25);
    },

    /* setZoom(nivel) -> undefined
     * Establece el nivel de zoom directamente. */
    setZoom: function (nivel) {
      this.zoom = Math.max(0.1, Math.min(20000, nivel));
      this.actualizarPistasUI();
    },
    /* eliminarPista(id) -> undefined
     * Elimina una pista de la sesión actual y libera sus recursos: el
     * elemento Audio a demanda y —desde que existe la X— también los nodos
     * de Web Audio de ESA pista (ganancia, paneo y fuentes en vuelo), sin
     * parar el resto de pistas ni dejar nada huérfano. El archivo original
     * de la biblioteca y los resultados guardados fuera de la sesión no se
     * tocan. */
    eliminarPista: function (id) {
      if (!this.sesionActual) return;
      for (var i = 0; i < this.sesionActual.pistas.length; i++) {
        if (this.sesionActual.pistas[i].id === id) {
          var p = this.sesionActual.pistas[i];
          if (p.audio) {
            try { p.audio.pause(); } catch (e) {}
            if (p.audio.src) { p.audio.src = ''; }
            p.audio = null;
          }
          /* Nodos de la pista en el motor (si está sonando, enmudece y
             deja de consumir; las demás siguen). */
          var Motor = window.MDS && window.MDS.multiplayMotor;
          if (Motor && typeof Motor.soltarPista === 'function') {
            Motor.soltarPista(id);
          }
          /* Selección/clip activo que apuntase a esta pista: fuera, o se
             quedarían referencias a una pista que ya no existe. */
          if (this.clipSeleccionado) {
            var sigue = (p.clips || []).some(function (c) {
              return c.id === this.clipSeleccionado;
            }, this);
            if (sigue) this.clipSeleccionado = null;
          }
          this.sesionActual.pistas.splice(i, 1);
          return;
        }
      }
    },

    /* buscarPista(id, tiempo) -> undefined
     * Cambia la posición de reproducción de una pista. */
    buscarPista: function (id, tiempo) {
      if (!this.sesionActual) return;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === id; });
      if (!pista) return;
      pista.posicion = Math.max(0, Math.min(tiempo, pista.duracion || tiempo));
      if (pista.audio) {
        try { pista.audio.currentTime = pista.posicion; } catch (e) {}
      }
      this.actualizarMarcasTemporales();
    },

    /* actualizarMarcasTemporales() -> undefined
     * Actualiza las marcas de posición en todas las formas de onda. */
    actualizarMarcasTemporales: function () {
      if (!this.sesionActual) return;
      var self = this;
      this.sesionActual.pistas.forEach(function (p) {
        var canvas = document.querySelector('canvas.mp-waveform[data-id="' + p.id + '"]');
        if (canvas) {
          self.dibujarFormaDeOnda(p, canvas);
          if (p.duracion > 0) {
            var ctx = canvas.getContext('2d');
            var ancho = canvas.width;
            var alto = canvas.height;
            var x = (p.posicion / p.duracion) * ancho;
            ctx.fillStyle = 'rgba(231, 76, 60, 0.6)';
            ctx.fillRect(x - 1, 0, 2, alto);
          }
        }
        var posSpan = document.querySelector('.mp-posicion[data-id="' + p.id + '"]');
        if (posSpan) {
          var s = Math.floor(p.posicion);
          posSpan.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
        }
      });
    },

/* reproducirTodas() -> undefined
     *
     * ESTA ES LA ÚNICA RUTA DE REPRODUCCIÓN DEL EDITOR.
     *
     * Antes había dos: esta y la que tenía la barra de transporte cableada
     * aparte. La de aquí no miraba el silencio, ni el «solo», ni la selección;
     * la de la barra sí. Como los botones estaban conectados a las dos, la de
     * la barra siempre ganaba —el motor para todo al arrancar—, y esta quedaba
     * en un código que casi nadie ejecutaba pero que parecía la referencia.
     * Ahora la barra llama a esta, y aquí se monta la mezcla respetando todo lo
     * que el editor ya sabe de cada pista. */
    reproducirTodas: function (opciones) {
      if (!this.sesionActual) return false;
      var op = opciones || {};
      var self = this;
      var s = this.sesionActual;
      this.detenerTodas();

      var haySolo = s.pistas.some(function (p) { return p.solo; });

      /* El volumen maestro viaja en la sesión: el motor lo aplica al bus al
       * arrancar. Antes solo lo llevaba la barra, así que el deslizador se
       * reiniciaba a 1 cada vez que se pulsaba reproducir desde aquí. */
      var volMaestroEl = document.getElementById('multiplay-volumen-maestro');
      var volMaestro = volMaestroEl ? parseFloat(volMaestroEl.value) : 1;
      if (!isFinite(volMaestro)) volMaestro = 1;

      var mezcla = {
        pistas: s.pistas.map(function (p) {
          return {
            id: p.id,
            nombre: p.nombre,
            volumen: (p.silencio || (haySolo && !p.solo)) ? 0
              : (typeof p.volumen === 'number' ? p.volumen : 1),
            pan: (typeof p.pan === 'number' && isFinite(p.pan)) ? p.pan : 0,
            clips: (p.clips || []).filter(function (c) { return c.buffer && !c.silenciado; })
              .map(function (c) {
                return {
                  id: c.id,
                  buffer: c.buffer,
                  inicio: c.inicio || 0,
                  duracion: c.duracion || 0,
                  posicion: c.posicion || 0,
                  fundidoEntrada: c.fundidoEntrada || 0,
                  fundidoSalida: c.fundidoSalida || 0,
                  /* La velocidad y la envolvente se guardan también: antes se
                   * perdían al copiar los clips a mano y el motor las lee. */
                  velocidad: c.velocidad,
                  envolvente: c.envolvente
                };
              })
          };
        }),
        volumenMaestro: volMaestro
      };

      /* Desde dónde y hasta dónde. Con selección, solo el trozo marcado. */
      var sel = this.seleccion;
      var haySel = sel && sel.hasta > sel.desde;
      var desde = op.desde !== undefined ? op.desde
        : (haySel ? sel.desde : (this.posicionCursor || 0));
      var hasta = op.hasta !== undefined ? op.hasta
        : (haySel ? sel.hasta : undefined);

      var Motor = MDS.multiplayMotor;
      Motor.onPosicion = function (pos, terminado) {
        if (!self.sesionActual) return;
        self.sesionActual.posicionInicio = terminado ? 0 : pos;
        /* El cursor lo mueve el mismo reloj que el motor. Antes se llamaba a
         * `actualizarMarcasTemporales`, que busca un canvas que no existe y no
         * hacía nada, así que la posición no se veía avanzar. */
        self.moverCursor(terminado ? 0 : pos);
        self.actualizarBarraEstado();
        if (terminado) self.reproduciendo = false;
      };

      var arrancado = Motor.reproducir(mezcla, desde, hasta);
      if (!arrancado) { this.reproduciendo = false; return false; }
      this.reproduciendo = true;
      this.sesionActual.posicionInicio = desde || 0;
      return true;
    },    /* pausarTodas() -> undefined
     * Pausa todas las pistas y guarda la posición actual. */
    pausarTodas: function () {
      if (!this.sesionActual) return;
      var pos = MDS.multiplayMotor.pausar();
      if (pos !== undefined) {
        this.sesionActual.posicionInicio = pos;
      }
    },

    /* detenerTodas() -> undefined
     * Para todas las pistas de la sesión actual y resetea posiciones. */
    detenerTodas: function () {
      if (!this.sesionActual) return;
      MDS.multiplayMotor.detener();
      this.sesionActual.posicionInicio = 0;
    },

    /* cargarDelProyecto() -> Promise<{cargadas, saltadas, sinAnalisis, mensaje}>
     * Carga en la sesión multipista las pistas del proyecto actual que
     * ya están analizadas y cuyo audio está en este equipo (IndexedDB).
     *
     * Las referencias a bibliotecas externas NO se cargan: su audio
     * pasa por /api/biblioteca/audio, que está bloqueada con
     * AUTORIZACION_PENDIENTE hasta que haya verificación real de
     * autoría. De igual forma, no se cargan temas sin analizar:
     * sin análisis no hay forma de onda ni duración fiable. */
    cargarDelProyecto: function () {
      if (!MDS.proyecto || !MDS.proyecto.actual) {
        return Promise.resolve({
          cargadas: 0, saltadas: 0, sinAnalisis: 0,
          mensaje: T("proyecto.sinProyectoActivo")
        });
      }
      var temas = (MDS.proyecto.actual.musica && MDS.proyecto.actual.musica.temas) || [];
      if (!this.sesionActual) {
        var titulo = document.getElementById('multiplay-titulo').value.trim() || T('multiplay.sesionPorDefecto', 'Sesión multipista');
        this.iniciarSesion(titulo);
      }
      var self = this;
      var cargadas = 0;
      var saltadas = 0;
      var sinAnalisis = 0;
      var fallos = [];   // {nombre, motivo, texto} de lo que no entró

      var conAnalisis = temas.filter(function (t) { return !!(t && t.analisis); });
      sinAnalisis = temas.length - conAnalisis.length;

    /* Trae el audio y lo deja como clip decodificado, para que suene con el
     * motor y se pueda mover, recortar y fundir como cualquier otro.
     *
     * Antes esto solo sabía leer el IndexedDB y se saltaba las referencias
     * externas. Ahora pide el audio por la vía que corresponda a cada fuente
     * (servidor para Drive, navegador para manifiesto) y, si no llega, cuenta el
     * motivo: una pieza que no se pudo traer tiene que quedar nombrada, porque
     * si no el resumen dice «todo bien» y la composición sale incompleta sin que
     * nadie se entere. */
    function traerComoClip(tema) {
      /* Si la canción ya está en la sesión (la pone la sincronización al
         reproducir), se reaprovecha SU pista: con audio, tal cual; vacía, se
         le pone el clip aquí. Antes se creaba otra igual al lado y el usuario
         veía la misma canción dos veces, una de ellas muda. */
      var previa = (self.sesionActual.pistas || []).filter(function (p) {
        return p && p.temaId === tema.id;
      })[0];
      var idPista;
      if (previa) {
        var yaConAudio = (previa.clips || []).some(function (c) { return c && c.buffer; });
        if (yaConAudio) { cargadas++; return Promise.resolve(previa.id); }
        idPista = previa.id;
      } else {
        idPista = self.anyadirPista("", tema.nombre || T("multiplay.pieza", "Pieza"), 0);
      }
      if (!idPista) return Promise.reject(bibError("SIN_SESION", ""));
      var pista = self.sesionActual.pistas.filter(function (p) {
        return p.id === idPista;
      })[0];
      /* Identidad estable del tema: la pista guarda DE QUÉ canción viene, con
         el mismo criterio que usa la sincronización desde Música. Sin ella, la
         deduplicación de arriba —que compara `temaId`— no encontraba nunca las
         pistas que crea esta misma función, y cargar dos veces la misma canción
         desde la biblioteca la dejaba duplicada. Si el tema no trae id estable
         no se inventa ninguno: la pista queda sin marcar y el flujo es el de
         siempre (una pista por carga), que es lo seguro. */
      if (pista && tema && tema.id && pista.temaId === undefined) {
        pista.temaId = tema.id;
      }

      return bibAudioPieza(tema).then(function (buf) {
        var ctx = MDS.multiplayMotor.init();
        return ctx.decodeAudioData(buf.slice(0)).then(function (decoded) {
          var clipId = self.anyadirClip(idPista, "", tema.nombre || T("multiplay.pieza", "Pieza"),
                                       decoded.duration, 0);
          if (!clipId) throw bibError("SIN_CLIP", "");
          var clip = pista.clips.filter(function (c) { return c.id === clipId; })[0];
          clip.buffer = decoded;
          clip.fin = decoded.duration;
          clip.largoOriginal = decoded.duration;
          self.seleccionarPista(idPista);
          cargadas++;
          return idPista;
        });
      }).catch(function (e) {
        /* La pista que se acaba de abrir se va si no lleva nada: quedarse con
         * una pista vacía solo confunde. Lo que se conserva es el recuento y el
         * motivo, que es lo que permite arreglarlo. */
        self.eliminarPista(idPista);
        saltadas++;
        fallos.push({
          nombre: tema.nombre || "",
          motivo: (e && e.codigo) || "SIN_AUDIO",
          texto: bibMotivoSinAudio(e)
        });
        return null;
      });
    }

    var promesas = conAnalisis.map(traerComoClip);

    return Promise.all(promesas).then(function () {
      self.actualizarPistasUI();
      var msg = T("multiplay.cargadas", { n: cargadas },
                  "Cargadas {n} pista(s) en la multipista.");
      if (fallos.length) {
        /* Cada pieza que no entró se nombra con su motivo. Silenciarlas sería
         * repetir el fallo que ya se corrigió en el análisis: un resumen que
         * dice «todo bien» mientras faltan pistas. */
        msg += " " + T("multiplay.noCargadas", { n: fallos.length },
          "{n} no se pudieron cargar:");
        fallos.forEach(function (f) { msg += " · " + f.nombre + " (" + f.motivo + ")"; });
      }
      if (sinAnalisis > 0) {
        msg += " " + T("multiplay.sinAnalizar", { n: sinAnalisis },
                       "{n} tema(s) sin analizar (analízalos en Música).");
      }
      return {
        cargadas: cargadas, saltadas: saltadas, sinAnalisis: sinAnalisis,
        fallos: fallos, mensaje: msg
      };
    });
  },

    /* ============ GESTIÓN DE CLIPS ============ */

    /* anyadirClip(pistaId, archivo, nombre, duracion, posicion) -> clipId
     * Añade un clip a una pista en una posición de la línea temporal. */
    anyadirClip: function (pistaId, archivo, nombre, duracion, posicion) {
      if (!this.sesionActual) return null;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista) return null;
      if (!pista.clips) pista.clips = [];
      var id = 'clip_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
      pista.clips.push({
        id: id,
        archivo: archivo,
        nombre: nombre || T('multiplay.clip', 'Clip'),
        inicio: 0,
        fin: duracion || 0,
        /* `largoOriginal` es hasta dónde llega el ARCHIVO, no el recorte. Sin
         * él, un segundo recorte se mediría contra el trozo anterior y acabaría
         * menguando el clip cada vez que se recortara dos veces. */
        largoOriginal: duracion || 0,
        duracion: duracion || 0,
        posicion: posicion || 0,
        fundidoEntrada: 0,
        fundidoSalida: 0,
        buffer: null
      });
      return id;
    },

    /* moverClip(pistaId, clipId, nuevaPosicion) -> bool
     * Mueve un clip a una nueva posición en la línea temporal. */
    moverClip: function (pistaId, clipId, nuevaPosicion) {
      if (!this.sesionActual) return false;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return false;
      var clip = pista.clips.find(function (c) { return c.id === clipId; });
      if (!clip) return false;
      clip.posicion = Math.max(0, nuevaPosicion);
      return true;
    },

    /* moverClipAPista(clipId, pistaOrigenId, pistaDestinoId) -> bool
     * Mueve un clip de una pista a otra. */
    moverClipAPista: function (clipId, pistaOrigenId, pistaDestinoId) {
      if (!this.sesionActual) return false;
      var origen = this.sesionActual.pistas.find(function (p) { return p.id === pistaOrigenId; });
      var destino = this.sesionActual.pistas.find(function (p) { return p.id === pistaDestinoId; });
      if (!origen || !destino || !origen.clips) return false;
      var idx = origen.clips.findIndex(function (c) { return c.id === clipId; });
      if (idx === -1) return false;
      var clip = origen.clips.splice(idx, 1)[0];
      if (!destino.clips) destino.clips = [];
      destino.clips.push(clip);
      return true;
    },

    /* recortarClip(pistaId, clipId, inicio, fin) -> bool
     * Recorta el inicio y/o final de un clip.
     *
     * Los dos números son segundos DENTRO del archivo original, no de lo que
     * queda de un recorte anterior: recortar otra vez un trozo ya recortado
     * habla del sitio de siempre.
     *
     * Tres cosas no pueden pasar, y por eso se comprueban:
     *   - que `fin` sea más grande que `inicio`: al revés salía un clip con
     *     duración NEGATIVA, que el motor no sabe reproducir;
     *   - que no se salga del archivo: un `fin` enorme se corta al final real;
     *   - que quede algo: un recorte de cero se ignora y se devuelve false,
     *     porque un clip de cero segundos no tiene forma de onda ni sonido. */
    recortarClip: function (pistaId, clipId, inicio, fin) {
      if (!this.sesionActual) return false;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return false;
      var clip = pista.clips.find(function (c) { return c.id === clipId; });
      if (!clip) return false;

      // Hasta dónde llega este archivo de verdad.
      var largo = clip.largoOriginal;
      if (!(largo > 0) && clip.buffer) largo = clip.buffer.duration;
      if (!(largo > 0)) largo = clip.fin;

      if (!isFinite(inicio) || !isFinite(fin)) return false;

      var desde = Math.max(0, Math.min(inicio, largo));
      var hasta = Math.max(0, Math.min(fin, largo));

      // Al revés: se toma el tramo más corto que se pidió, no se invierte.
      if (hasta < desde) { var t = desde; desde = hasta; hasta = t; }
      // Un recorte vacío no se aplica: se dice que no, y el clip queda como
      // estaba, en lugar de desaparecer de la línea temporal sin avisar.
      if (hasta - desde <= 0) return false;

      clip.inicio = desde;
      clip.fin = hasta;
      clip.duracion = hasta - desde;
      return true;
    },

    /* duplicarClip(pistaId, clipId) -> clipId|null
     * Duplica un clip en la misma pista. */
    duplicarClip: function (pistaId, clipId) {
      if (!this.sesionActual) return null;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return null;
      var clip = pista.clips.find(function (c) { return c.id === clipId; });
      if (!clip && clipId === undefined) {
        clip = pista.clips.find(function (c) { return c.id === this.clipSeleccionado; }, this);
      }
      if (!clip) return null;
      var nuevo = this.clonarClip(clip);
      nuevo.id = this.nuevoIdClip();
      nuevo.posicion = clip.posicion + clip.duracion;
      pista.clips.push(nuevo);
      return nuevo.id;
    },

    /* eliminarClip(pistaId, clipId) -> bool
     * Elimina un clip de una pista. */
    eliminarClip: function (pistaId, clipId) {
      if (!this.sesionActual) return false;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return false;
      var idx = pista.clips.findIndex(function (c) { return c.id === clipId; });
      if (idx === -1) return false;
      pista.clips.splice(idx, 1);
      return true;
    },

    /* setFundidoEntrada(pistaId, clipId, duracion) -> bool
     * Establece la duración del fundido de entrada de un clip. */
    setFundidoEntrada: function (pistaId, clipId, duracion) {
      if (!this.sesionActual) return false;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return false;
      var clip = pista.clips.find(function (c) { return c.id === clipId; });
      if (!clip) return false;
      clip.fundidoEntrada = Math.max(0, Math.min(duracion, clip.duracion));
      return true;
    },

    /* setFundidoSalida(pistaId, clipId, duracion) -> bool
     * Establece la duración del fundido de salida de un clip. */
    setFundidoSalida: function (pistaId, clipId, duracion) {
      if (!this.sesionActual) return false;
      var pista = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!pista || !pista.clips) return false;
      var clip = pista.clips.find(function (c) { return c.id === clipId; });
      if (!clip) return false;
      clip.fundidoSalida = Math.max(0, Math.min(duracion, clip.duracion));
      return true;
    },

    /* insertarSilencioEnSeleccion() -> bool
     * Inserta un clip de silencio en la posición de la selección actual. */
    insertarSilencioEnSeleccion: function () {
      if (!this.sesionActual || !this.seleccion) return false;
      var s = this.seleccion;
      var dur = s.hasta - s.desde;
      if (dur <= 0) { this.mensaje(T('multiplay.seleccionaIntervalo', 'Selecciona un intervalo primero'), 'error'); return false; }
      var p = this.sesionActual.pistas.find(function (p) { return p.seleccionada; });
      if (!p) { this.mensaje(T('multiplay.seleccionaPista', 'Selecciona una pista primero'), 'error'); return false; }
      var id = this.anyadirClip(p.id, 'data:silence', T('multiplay.silencio', 'Silencio'), dur, s.desde);
      if (id) {
        var clip = p.clips.find(function (c) { return c.id === id; });
        if (clip) {
          var ctx = MDS.multiplayMotor.init();
          var sr = ctx.sampleRate;
          var buf = ctx.createBuffer(1, Math.floor(dur * sr), sr);
          clip.buffer = buf;
          clip.fin = dur;
        }
        this.actualizarPistasUI();
        this.mensaje(T('multiplay.silencioInsertado', { s: dur.toFixed(2) }));
        return true;
      }
      return false;
    },

    /* unirClipsSeleccionados() -> bool
     * Une clips contiguos en la misma pista si no hay huecos entre ellos. */
    unirClipsSeleccionados: function () {
      if (!this.sesionActual) return false;
      var unidos = 0;
      this.sesionActual.pistas.forEach(function (p) {
        if (!p.clips || p.clips.length < 2) return;
        p.clips.sort(function (a, b) { return (a.posicion || 0) - (b.posicion || 0); });
        for (var i = p.clips.length - 1; i > 0; i--) {
          var a = p.clips[i - 1], b = p.clips[i];
          var finA = a.posicion + a.duracion;
          if (Math.abs(finA - b.posicion) < 0.01 && a.url === b.url) {
            a.duracion = b.posicion + b.duracion - a.posicion;
            a.fin = a.duracion;
            p.clips.splice(i, 1);
            unidos++;
          }
        }
      });
      if (unidos) { this.actualizarPistasUI(); this.mensaje(T('multiplay.clipsUnidos', { n: unidos }), 'ok'); }
      else { this.mensaje(T('multiplay.noClipsContiguos', 'No hay clips contiguos para unir'), 'error'); }
      return unidos > 0;
    },

    /* aplicarCrossfadeSeleccion() -> bool
     * Aplica crossfade entre dos clips seleccionados contiguos. */
    aplicarCrossfadeSeleccion: function () {
      if (!this.sesionActual) return false;
      var hechos = 0;
      this.sesionActual.pistas.forEach(function (p) {
        if (!p.clips || p.clips.length < 2) return;
        p.clips.sort(function (a, b) { return (a.posicion || 0) - (b.posicion || 0); });
        for (var i = 0; i < p.clips.length - 1; i++) {
          var a = p.clips[i], b = p.clips[i + 1];
          if (!a.fundidoSalida) a.fundidoSalida = 0.1;
          if (!b.fundidoEntrada) b.fundidoEntrada = 0.1;
          hechos++;
        }
      });
      if (hechos) { this.actualizarPistasUI(); this.mensaje(T('multiplay.crossfadeAplicado', { n: hechos }), 'ok'); }
      else { this.mensaje(T('multiplay.noClipsAdyacentes', 'No hay clips adyacentes para crossfade'), 'error'); }
      return hechos > 0;
    },

    /* repetirClip(pistaId, clipId) -> bool
     * Duplica el clip y lo coloca justo después del original. */
    repetirClip: function (pistaId, clipId) {
      var nuevo = this.duplicarClip(pistaId, clipId);
      if (nuevo) { this.mensaje(T('multiplay.clipRepetido', 'Clip repetido'), 'ok'); return true; }
      return false;
    },

    /* ajustarVolumenClip(pistaId, clipId) -> bool
     * Abre un prompt para ajustar el volumen del clip (0-2.0). */
    ajustarVolumenClip: function (pistaId, clipId) {
      var p = this.sesionActual.pistas.find(function (p) { return p.id === pistaId; });
      if (!p) return false;
      var c = p.clips.find(function (c) { return c.id === clipId; });
      if (!c) return false;
      var actual = typeof c.volumen === 'number' ? c.volumen : 1;
      var v = prompt('Volumen del clip (0-2.0, 1 = normal):', actual.toFixed(2));
      if (v === null) return false;
      var nv = parseFloat(v);
      if (isNaN(nv) || nv < 0 || nv > 2) { this.mensaje(T('multiplay.valorInvalido', 'Valor inválido (0-2.0)'), 'error'); return false; }
      c.volumen = nv;
      this.actualizarPistasUI();
      this.mensaje(T('multiplay.volumenClip', { v: nv.toFixed(2) }), 'ok');
      return true;
    },

    /* duplicarSeleccion() -> bool
     * Duplica el intervalo de la selección temporal en todas las pistas.
     * Parte los clips en los bordes de la selección y duplica el trozo del medio. */
    duplicarSeleccion: function () {
      var sel = this.seleccion;
      if (!this.sesionActual || !sel || sel.hasta <= sel.desde) return false;
      var dur = sel.hasta - sel.desde;
      var self = this;
      this.recordar('duplicar seleccion');
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        var nuevos = [];
        (p.clips || []).forEach(function (c) {
          var finC = c.posicion + c.duracion;
          if (finC <= sel.desde || c.posicion >= sel.hasta) { nuevos.push(c); return; }
          // El clip intersecta la selección: hay que partirlo
          if (c.posicion < sel.desde && finC > sel.hasta) {
            // La selección está dentro del clip: tres trozos
            var izq = self.clonarClip(c);
            izq.id = self.nuevoIdClip();
            izq.duracion = sel.desde - c.posicion;
            izq.fin = izq.duracion;
            var der = self.clonarClip(c);
            der.id = self.nuevoIdClip();
            der.posicion = sel.hasta;
            der.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            der.duracion = finC - sel.hasta;
            c.duracion = sel.desde - c.posicion;
            c.fin = c.duracion;
            c.fundidoSalida = 0;
            // Duplicado del trozo central
            var dup = self.clonarClip(c);
            dup.id = self.nuevoIdClip();
            dup.posicion = sel.desde + dur; // pegado después de la selección
            dup.inicio = c.inicio || 0;
            dup.duracion = dur;
            dup.fin = dur;
            nuevos.push(c, dup, izq, der);
          } else if (c.posicion < sel.desde) {
            // Selecciona el final del clip
            var der = self.clonarClip(c);
            der.id = self.nuevoIdClip();
            der.posicion = sel.hasta;
            der.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            der.duracion = finC - sel.hasta;
            c.duracion = sel.desde - c.posicion;
            c.fin = c.duracion;
            c.fundidoSalida = 0;
            var dup = self.clonarClip(c);
            dup.id = self.nuevoIdClip();
            dup.posicion = sel.desde + dur;
            dup.inicio = c.inicio || 0;
            dup.duracion = finC - sel.hasta;
            dup.fin = dup.duracion;
            nuevos.push(c, dup, der);
          } else if (finC > sel.hasta) {
            // Selecciona el principio del clip
            var izq = self.clonarClip(c);
            izq.id = self.nuevoIdClip();
            izq.duracion = sel.hasta - c.posicion;
            izq.fin = izq.duracion;
            c.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            c.duracion = finC - sel.hasta;
            c.posicion = sel.hasta;
            c.fundidoEntrada = 0;
            var dup = self.clonarClip(c);
            dup.id = self.nuevoIdClip();
            dup.posicion = sel.desde + dur;
            dup.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            dup.duracion = finC - sel.hasta;
            dup.fin = dup.duracion;
            nuevos.push(izq, dup, c);
          } else {
            // Clip completamente dentro de la selección
            var dup = self.clonarClip(c);
            dup.id = self.nuevoIdClip();
            dup.posicion = c.posicion + dur;
            nuevos.push(c, dup);
          }
        });
        p.clips = nuevos;
      });
      this.actualizarPistasUI();
      this.mensaje(T('multiplay.seleccionDuplicada', 'Selección duplicada'), 'ok');
      return true;
    },

    /* moverSeleccion(direccion) -> bool
     * Mueve la selección temporal ±1 segundo (direccion = +1 o -1). */
    moverSeleccion: function (direccion) {
      var sel = this.seleccion;
      if (!sel || sel.hasta <= sel.desde) return false;
      var nuevaDesde = Math.max(0, sel.desde + direccion);
      var nuevaHasta = sel.hasta + direccion;
      if (nuevaHasta > this.duracionSesion()) nuevaHasta = this.duracionSesion();
      if (nuevaHasta - nuevaDesde <= 0) return false;
      this.recordar('mover seleccion');
      sel.desde = nuevaDesde;
      sel.hasta = nuevaHasta;
      this.dibujarReglaTemporal();
      this.actualizarBarraEstado();
      this.mensaje(T('multiplay.seleccionMovida', 'Selección movida'));
      return true;
    },

    /* unirSeleccion() -> bool
     * Une clips que caen dentro de la selección temporal. */
    unirSeleccion: function () {
      if (!this.sesionActual || !this.seleccion) return false;
      var sel = this.seleccion;
      var unidos = 0;
      var pistas = this.pistasDeSeleccion();
      for (var pi = 0; pi < pistas.length; pi++) {
        var p = pistas[pi];
        if (!p.clips || p.clips.length < 2) continue;
        p.clips.sort(function (a, b) { return (a.posicion || 0) - (b.posicion || 0); });
        for (var i = p.clips.length - 1; i > 0; i--) {
          var a = p.clips[i - 1], b = p.clips[i];
          var finA = a.posicion + a.duracion;
          // Solo unir si ambos clips están dentro de la selección
          if (a.posicion >= sel.desde && finA <= sel.hasta &&
              b.posicion >= sel.desde && b.posicion + b.duracion <= sel.hasta) {
            if (Math.abs(finA - b.posicion) < 0.01 && a.url === b.url) {
              a.duracion = b.posicion + b.duracion - a.posicion;
              a.fin = a.duracion;
              p.clips.splice(i, 1);
              unidos++;
            }
          }
        }
      }
      if (unidos) { this.actualizarPistasUI(); this.mensaje(T('multiplay.clipsUnidosSeleccion', { n: unidos }), 'ok'); }
      else { this.mensaje(T('multiplay.noClipsContiguosSeleccion', 'No hay clips contiguos para unir en la selección'), 'error'); }
      return unidos > 0;
    },

    /* fundidoEntradaSeleccion(dur) -> bool
     * Pone fundido de entrada al primer clip de cada pista dentro de la selección. */
    fundidoEntradaSeleccion: function (dur) {
      var sel = this.seleccion;
      if (!this.sesionActual || !sel || sel.hasta <= sel.desde) return false;
      var hechos = 0;
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (c.posicion >= sel.desde && c.posicion + c.duracion <= sel.hasta) {
            c.fundidoEntrada = dur;
            hechos++;
          }
        });
      });
      if (hechos) { this.actualizarPistasUI(); this.mensaje(T('multiplay.fundidoEntradaN', { n: hechos }), 'ok'); }
      else { this.mensaje(T('multiplay.noClipsSeleccion', 'No hay clips en la selección'), 'error'); }
      return hechos > 0;
    },

    /* fundidoSalidaSeleccion(dur) -> bool
     * Pone fundido de salida al último clip de cada pista dentro de la selección. */
    fundidoSalidaSeleccion: function (dur) {
      var sel = this.seleccion;
      if (!this.sesionActual || !sel || sel.hasta <= sel.desde) return false;
      var hechos = 0;
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (c.posicion >= sel.desde && c.posicion + c.duracion <= sel.hasta) {
            c.fundidoSalida = dur;
            hechos++;
          }
        });
      });
      if (hechos) { this.actualizarPistasUI(); this.mensaje(T('multiplay.fundidoSalidaN', { n: hechos }), 'ok'); }
      else { this.mensaje(T('multiplay.noClipsSeleccion', 'No hay clips en la selección'), 'error'); }
      return hechos > 0;
    },

    /* repetirSeleccion() -> bool
     * Repite la selección temporal pegando copias consecutivas. */
    repetirSeleccion: function () {
      var sel = this.seleccion;
      if (!this.sesionActual || !sel || sel.hasta <= sel.desde) return false;
      var dur = sel.hasta - sel.desde;
      var self = this;
      this.recordar('repetir seleccion');
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        var nuevos = [];
        (p.clips || []).forEach(function (c) {
          var finC = c.posicion + c.duracion;
          if (finC <= sel.desde || c.posicion >= sel.hasta) { nuevos.push(c); return; }
          // Clip intersecta la selección
          if (c.posicion < sel.desde && finC > sel.hasta) {
            // Tres trozos
            var izq = self.clonarClip(c);
            izq.id = self.nuevoIdClip();
            izq.duracion = sel.desde - c.posicion;
            izq.fin = izq.duracion;
            var der = self.clonarClip(c);
            der.id = self.nuevoIdClip();
            der.posicion = sel.hasta;
            der.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            der.duracion = finC - sel.hasta;
            c.duracion = sel.desde - c.posicion;
            c.fin = c.duracion;
            c.fundidoSalida = 0;
            // Repetir el trozo central tantas veces como quepa
            var reps = Math.floor((sel.hasta - sel.desde) / dur);
            var pos = sel.hasta;
            for (var r = 0; r < reps; r++) {
              var rep = self.clonarClip(c);
              rep.id = self.nuevoIdClip();
              rep.posicion = pos;
              rep.inicio = c.inicio || 0;
              rep.duracion = dur;
              rep.fin = dur;
              nuevos.push(rep);
              pos += dur;
            }
            nuevos.push(c, izq, der);
          } else if (c.posicion < sel.desde) {
            var der = self.clonarClip(c);
            der.id = self.nuevoIdClip();
            der.posicion = sel.hasta;
            der.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            der.duracion = finC - sel.hasta;
            c.duracion = sel.desde - c.posicion;
            c.fin = c.duracion;
            c.fundidoSalida = 0;
            nuevos.push(c, der);
          } else if (finC > sel.hasta) {
            var izq = self.clonarClip(c);
            izq.id = self.nuevoIdClip();
            izq.duracion = sel.hasta - c.posicion;
            izq.fin = izq.duracion;
            c.inicio = (c.inicio || 0) + (sel.hasta - c.posicion);
            c.duracion = finC - sel.hasta;
            c.posicion = sel.hasta;
            c.fundidoEntrada = 0;
            nuevos.push(izq, c);
          } else {
            nuevos.push(c);
          }
        });
        p.clips = nuevos;
      });
      this.actualizarPistasUI();
      this.mensaje(T('multiplay.seleccionRepetida', 'Selección repetida'), 'ok');
      return true;
    },

    /* ajustarVolumenSeleccion() -> bool
     * Ajusta el volumen de todos los clips dentro de la selección. */
    ajustarVolumenSeleccion: function () {
      var sel = this.seleccion;
      if (!this.sesionActual || !sel || sel.hasta <= sel.desde) return false;
      var v = prompt('Volumen de la selección (0-2.0, 1 = normal):', '1.00');
      if (v === null) return false;
      var nv = parseFloat(v);
      if (isNaN(nv) || nv < 0 || nv > 2) { this.mensaje(T('multiplay.valorInvalido', 'Valor inválido (0-2.0)'), 'error'); return false; }
      var hechos = 0;
      var pistas = this.pistasDeSeleccion();
      pistas.forEach(function (p) {
        (p.clips || []).forEach(function (c) {
          if (c.posicion < sel.hasta && c.posicion + c.duracion > sel.desde) {
            c.volumen = nv;
            hechos++;
          }
        });
      });
      if (hechos) { this.actualizarPistasUI(); this.mensaje(T('multiplay.volumenAjustadoN', { n: hechos }), 'ok'); }
      else { this.mensaje(T('multiplay.noClipsSeleccion', 'No hay clips en la selección'), 'error'); }
      return hechos > 0;
    },

  };

/* ----------------------------- EVENTOS MULTIPISTA -----------------------------
   *
   * Manejo de la interfaz de sesiones multipista.
   *
   * 1. Nueva sesion: crea una nueva sesion y la establece como actual.
   * 2. Guardar sesion: conserva la estructura y ajustes de pistas en localStorage.
   * 3. Abrir sesion: recupera una sesion guardada (sin archivos MP3 completos).
   * 4. Anadir pista MP3: abre el selector de archivos y anade la pista.
   * 5. Reproduccion coordinada: reproduce todas las pistas desde una referencia temporal comun.
   * 6. Pausa / reanudacion / parada global.
   * ------------------------------------------------------------------ */
  /* Referencia al abridor de menus.
   *
   * `abrirMenu` esta definida dos niveles mas dentro de `manejarMultiplay`, asi
   * que desde el cableado (que vive en el nivel de `manejarMultiplay`) no se ve:
   * sale `abrirMenu is not defined`. Antes el cableado estaba dentro de ese
   * nivel y por eso no pasaba nada. Con esta referencia se puede llamar desde
   * fuera sin sacar `abrirMenu` de sitio, que es un bloque grande con
   * dependencias propias y no conviene tocar. */
  var _abrirMenu = null;

  function manejarMultiplay() {
  /* Cablea los botones de la barra de menus, una sola vez POR BOTON.
     *
     * Antes esta llamada estaba al final de `manejarMultiplay`, despues de que el
     * panel se marcara como inicializado. Como `manejarMultiplay` vuelve arriba
     * del todo en cuanto el panel ya esta inicializado, esa parte no llegaba a
     * ejecutarse nunca en una segunda llamada: los menus quedaban conectados solo
     * si el panel estaba completo la primera vez. Si un boton se sustituyera mas
     * adelante, se quedaria sin manejador y no abriria su menu, sin aviso.
     *
     * Ahora el cableado va ANTES de ese retorno y es idempotente por boton: cada
     * boton lleva su marca, de modo que conectarlo dos veces no duplica el
     * manejador (que es justo lo que el guardian intentaba evitar) pero un boton
     * nuevo si se conecta. */
      function cablearBotonesMenu(panel) {
      if (!panel || !panel.querySelectorAll) return;
      var botones = panel.querySelectorAll('.aud-menu-btn');
      Array.prototype.forEach.call(botones, function (b) {
        if (b._menuCableado) return;          // ya conectado: no repetir
        b._menuCableado = true;
        b.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var lista = document.getElementById('aud-menu-lista');
          var yaAbierto = lista && !lista.hidden;
          _abrirMenu(b.getAttribute('data-aud-menu'),
            yaAbierto && lista && lista.getAttribute('data-actual') === b.getAttribute('data-aud-menu'), b);
        });
      });
    }

    // Evitar inicializar mas de una vez: cada navegacion a la seccion
    // añadia listeners de drop y click duplicados, y al arrastrar un
    // archivo la pista se creaba dos (o mas) veces.
    var panel = document.getElementById('multiplay-panel');
    cablearBotonesMenu(panel);
    if (panel && panel._mpInicializado) return;
    if (panel) panel._mpInicializado = true;
    // Referencias a elementos del DOM
    var sesionesDiv = document.getElementById('multiplay-sesiones');
    var btnNueva = document.getElementById('multiplay-nueva');
    var btnAbrir = document.getElementById('multiplay-abrir');
    var btnGuardar = document.getElementById('multiplay-guardar');
    var btnPlay = document.getElementById('multiplay-play');
    var btnPause = document.getElementById('multiplay-pause');
    var btnStop = document.getElementById('multiplay-stop');
    var btnRewind = document.getElementById('multiplay-rewind');
    var btnForward = document.getElementById('multiplay-forward');
    var btnDeshacer = document.getElementById('multiplay-deshacer');
    var btnRehacer = document.getElementById('multiplay-rehacer');
    var zAncla = document.getElementById('multiplay-zoom-ancla');
    var tiempoEl = document.getElementById('multiplay-tiempo');
    var fileInput = document.getElementById('multiplay-file-input');
    if (!panel || !sesionesDiv || !btnNueva || !btnAbrir) {
      console.error('Elementos del panel multipista no encontrados');
      return;
    }

    // Actualizar lista de sesiones
    function actualizarSesionesUI() {
      sesionesDiv.innerHTML = '';
      if (!MDS.multiplay.sesiones || Object.keys(MDS.multiplay.sesiones).length === 0) {
        sesionesDiv.innerHTML = '<p class="ayuda">' + T("multipista.noSesiones") + '</p>';
        return;
      }
      var html = '<div style="margin-bottom: 0.5rem;"><strong>' + T('multiplay.sesiones') + '</strong></div>';
      for (var titulo in MDS.multiplay.sesiones) {
        var sesion = MDS.multiplay.sesiones[titulo];
        var activa = (MDS.multiplay.sesionActual && MDS.multiplay.sesionActual.titulo === titulo);
        html += '<div style="display: flex; justify-content: space-between; align-items: center; padding: 0.2rem 0; ' + (activa ? 'background: #e8f4f8;' : '') + '">';
        html += '<span style="flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="' + titulo + '"><strong>' + titulo + '</strong> ' + T('multiplay.listaPistas', { n: sesion.pistas.length }) + '</span>';
        html += '<div style="display: flex; gap: 0.3rem; flex-shrink: 0;">';
        if (activa) {
          html += '<span style="color: #27ae60; font-size: 0.8rem;">' + T('multiplay.sesionActiva') + '</span>';
        } else {
          html += '<button class="mini mp-abrir-sesion" data-titulo="' + titulo + '">' + T('multiplay.abrir') + '</button>';
        }
        html += '<button class="mini mp-eliminar-sesion" data-titulo="' + titulo + '" style="color: #c0392b;">X</button>';
        html += '</div>';
        html += '</div>';
      }
      sesionesDiv.innerHTML = html;

      // Listeners para abrir/eliminar sesiones
      sesionesDiv.querySelectorAll('.mp-abrir-sesion').forEach(function (b) {
        b.addEventListener('click', function () {
          var titulo = b.getAttribute('data-titulo');
          MDS.multiplay.sesionActual = MDS.multiplay.sesiones[titulo] || null;
          actualizarSesionesUI();
          MDS.multiplay.actualizarPistasUI();
        });
      });
      sesionesDiv.querySelectorAll('.mp-eliminar-sesion').forEach(function (b) {
        b.addEventListener('click', function () {
          var titulo = b.getAttribute('data-titulo');
          var sesion = MDS.multiplay.sesiones[titulo];
          if (sesion) {
            sesion.pistas.forEach(function (p) {
              if (p.audio) {
                try { p.audio.pause(); } catch (e) {}
                p.audio = null;
              }
            });
          }
          delete MDS.multiplay.sesiones[titulo];
          if (MDS.multiplay.sesionActual && MDS.multiplay.sesionActual.titulo === titulo) {
            MDS.multiplay.sesionActual = null;
          }
          actualizarSesionesUI();
          MDS.multiplay.actualizarPistasUI();
        });
      });
    }

    // Evento: Nueva sesion
    btnNueva.onclick = function () {
      var titulo = document.getElementById('multiplay-titulo').value.trim();
      if (titulo) {
        MDS.multiplay.iniciarSesion(titulo);
        actualizarSesionesUI();
        MDS.multiplay.actualizarPistasUI();
      }
    };

    // Evento: Guardar sesion (persistencia en localStorage)
    if (btnGuardar) {
      btnGuardar.onclick = function () {
        var sesion = MDS.multiplay.sesionActual;
        if (!sesion) {
        MDS.haceFalta(T("multipista.noSesionActiva"));
        return;
      }
      btnGuardar.disabled = true;
      MDS.multiplay.guardarSesionEnDisco().then(function (r) {
        btnGuardar.disabled = false;
        /* Se dice SI o NO lo que pasó. Antes, si reventaba la cuota, solo salía
         * un error por consola y la persona creía que estaba guardado. */
        if (r.errores.length) {
          /* Decisión 34: los fallos de guardado van al buzón de Multipista. */
          MDS.aviso(T('multiplay.noGuardarSesion',
            { e: r.errores.join(' | ') },
            'No se pudo guardar la sesión entera: {e}\n\nLo que sí se guardó: ' +
            (r.metadatos ? 'la edición' : 'nada') +
            (r.audio ? (' y ' + r.audio + ' archivo(s) de audio') : '') + '.'),
            { tipo: 'error' });
          return;
        }
        /* Decisión 31: el aviso «Sesión guardada» se retira. La sesión
           aparece en la lista con su nombre y sus audios en cuanto se
           guarda, que es la confirmación que sirve. */
      }).catch(function (e) {
        btnGuardar.disabled = false;
        MDS.aviso(T('multiplay.noGuardarSesion',
          { e: e && e.message ? e.message : e },
          'No se pudo guardar la sesión: {e}'), { tipo: 'error' });
      });
    };
}

    // Evento: Abrir sesion (recuperar de localStorage)
    /* Abrir una sesión guardada.
     *
     * Los DATOS DE EDICIÓN salen de `localStorage`; el AUDIO se va a buscar a
     * IndexedDB, donde se dejó al guardar. Antes no había ni búsqueda: los clips
     * volvían con `buffer: null` y la sesión se quedaba muda, y encima el MP3
     * entero venía en base64 dentro del propio guardado, que reventaba la cuota
     * a los dos o tres temas. */
    btnAbrir.onclick = function () {
      var campo = document.getElementById('multiplay-titulo');
      var titulo = campo ? campo.value.trim() : '';
      if (!titulo) return;

      var guardada = null;
      try { guardada = localStorage.getItem('mds_multiplay_' + encodeURIComponent(titulo)); }
      catch (e) { guardada = null; }

      /* Una sesión vacía en memoria (la que se auto-crea al abrir la pestaña
       * Multipista) no tapa la guardada en disco: si en memoria no hay pistas
       * y el guardado existe, manda lo de disco. Si en memoria hay pistas,
       * manda lo de memoria, que puede tener ediciones sin guardar. */
      var enMemoria = MDS.multiplay.sesiones[titulo];
      if (enMemoria && (enMemoria.pistas.length || !guardada)) {
        MDS.multiplay.sesionActual = enMemoria;
        actualizarSesionesUI();
        MDS.multiplay.actualizarPistasUI();
        return;
      }

      if (!guardada) {
        MDS.multiplay.iniciarSesion(titulo);
        actualizarSesionesUI();
        MDS.multiplay.actualizarPistasUI();
        return;
      }

      var datos;
      try { datos = JSON.parse(guardada); }
      catch (e) {
        /* Si lo guardado está corrupto se DICE, no se disimula: se abre una
         * sesión nueva y lo que hubiera se deja donde estaba. */
        console.error('Sesión ilegible:', e);
        MDS.aviso(T("multipista.sesionIlegible"), { tipo: "error" });
        MDS.multiplay.iniciarSesion(titulo);
        actualizarSesionesUI();
        MDS.multiplay.actualizarPistasUI();
        return;
      }

      var sesion = MDS.multiplay.iniciarSesion(titulo);
      sesion.creado = datos.creado || new Date().toISOString();
      /* Los clips se guardan por id, que es como se les vuelve a colgar el audio
       * sin importar en qué pista acaben. */
      var porId = {};
      datos.pistas.forEach(function (p) {
        var pistaId = 'mpista_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
        var clips = (p.clips || []).map(function (c) {
          var cid = c.id || ('clip_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6));
          var clip = {
            id: cid,
            nombre: c.nombre || T('multiplay.clip', 'Clip'),
            inicio: c.inicio || 0,
            fin: c.fin || 0,
            largoOriginal: c.largoOriginal || 0,
            duracion: c.duracion || 0,
            posicion: c.posicion || 0,
            fundidoEntrada: c.fundidoEntrada || 0,
            fundidoSalida: c.fundidoSalida || 0,
            velocidad: c.velocidad,
            envolvente: c.envolvente,
            buffer: null
          };
          /* Solo para sesiones viejas, que traían el MP3 en base64. Sirve para
           * recuperarlo y pasarlo al sitio nuevo; al volver a guardar, aquí ya no
           * se guarda. */
          if (c.archivo) clip.archivo = c.archivo;
          porId[cid] = clip;
          return clip;
        });
        sesion.pistas.push({
          id: pistaId,
          nombre: p.nombre,
          /* Se recupera la identidad del tema: es lo que permite que una
             carga posterior desde la biblioteca reconozca esta pista en lugar
             de abrir otra igual. */
          temaId: p.temaId,
          volumen: p.volumen !== undefined ? p.volumen : 1,
          pan: p.pan,
          silencio: p.silencio,
          solo: p.solo,
          altura: p.altura,
          seleccionada: false,
          clips: clips
        });
      });
      actualizarSesionesUI();
      MDS.multiplay.actualizarPistasUI();

      var ids = Object.keys(porId);
      /* Decisión 32: se retira la confirmación; las pistas salen en pantalla. */
      if (!ids.length) { return; }

      MDS.multiplay.recuperarAudioSesion(titulo).then(function (guardado) {
        var Motor = MDS.multiplayMotor;
        Motor.init();
        var trabajo = ids.map(function (cid) {
          var clip = porId[cid];
          var bytes = guardado && guardado[cid];
          if (bytes) {
            /* Se llama por el nombre completo, no con `self`: en este ámbito no
             * hay ningún `self` (el `self` global es `window`, que no tiene
             * nada de esto) y al faltar saltaba un TypeError que acababa en el
             * aviso de «sin audio» sin que se hubiera intentado recuperarlo. */
            return Promise.resolve(MDS.multiplay.bufferDesdePCM(bytes))
              .then(function (buffer) { clip.buffer = buffer; });
          }
          if (clip.archivo && /^data:/.test(clip.archivo)) {
            return fetch(clip.archivo).then(function (r) { return r.arrayBuffer(); })
              .then(function (b) { return Motor.ctx.decodeAudioData(b); })
              .then(function (buffer) { clip.buffer = buffer; delete clip.archivo; });
          }
          return null;
        }).filter(function (x) { return !!x; });

        return Promise.all(trabajo).then(function () {
          var sinAudio = ids.filter(function (cid) { return !porId[cid].buffer; }).length;
          MDS.multiplay.actualizarPistasUI();
          if (sinAudio) {
            MDS.aviso(T("multipista.sesionRecuperadaSinAudio",
              { titulo: titulo, n: sinAudio, total: ids.length },
              'Sesión "{titulo}" abierta. {n} de {total} clips se han quedado sin audio.'),
              { tipo: "error" });
          } else {
            ;
          }
        });
      }).catch(function (e) {
        console.error('No se pudo recuperar el audio:', e);
        MDS.aviso(T("multipista.sesionRecuperadaSinAudio",
          { titulo: titulo, n: ids.length, total: ids.length },
          'Sesión "{titulo}" abierta, pero el audio no se ha podido recuperar. Vuelve a cargar los archivos.'),
          { tipo: "error" });
      });
    };
/* Controles de reproducción global.
     *
     * NO se cablean aquí con `onclick`: antes lo estaban, y también con
     * `addEventListener` en `conectarBarraMultipista`. Cada clic disparaba las
     * dos rutas, así que una reproducción deshecía a la otra. Ahora solo los
     * conecta la barra, que es quien además mueve el cursor y avisa. */

    /* Controles de zoom: NO se cablean aquí. `conectarBarraMultipista` los
     * conecta una sola vez, con el mismo factor que el resto del editor. Que
     * estuvieran en los dos sitios hacía que un clic aplicase el zoom dos veces,
     * y con topes distintos en cada una. */
    var zoomLevel = document.getElementById('multiplay-zoom-level');

    /* importarArchivos(lista): el camino ÚNICO para traer audio de fuera,
     * ya sea del boton «Importar audio» o soltando ficheros encima del
     * panel. Antes el drop tenia su propio camino y solo colgaba la URL
     * en la pista: la pista parecia cargada pero se quedaba sin onda y
     * sin sonar, porque el motor trabaja sobre CLIPS con AudioBuffer,
     * no sobre URLs. Los dos caminos ahora hacen lo mismo: leer,
     * decodificar, crear el clip y guardarle el buffer.
     *
     * CADA FICHERO ABRE SU PROPIA PISTA, como en Audacity. La decisión se
     * toma AQUI, antes de que llegue la decodificación (que es asíncrona):
     * si se decidiera dentro del .then, dos ficheros soltados a la vez se
     * verían los dos la misma pista vacía y acabarian en la misma. La
     * única pista que se reaprovecha es la vacía de una sesion nueva. */
    var importarArchivos = function (files) {
      if (!files || files.length === 0) return;
      if (!MDS.multiplay.sesionActual) {
        var titulo = document.getElementById('multiplay-titulo').value.trim() ||
                     T('multiplay.sesionPorDefecto', 'Sesión multipista');
        MDS.multiplay.iniciarSesion(titulo);
      }
      var s = MDS.multiplay.sesionActual;
      var vacia = s.pistas.length === 1 && !(s.pistas[0].clips || []).length;
      var vaciaUsada = false;
      for (var i = 0; i < files.length; i++) {
        (function (file, reusarVacia) {
          if (!file.type.match('audio.*')) {
            console.warn('Archivo no es audio:', file.name);
            return;
          }
          var lector = new FileReader();
          lector.onload = function (ev) {
            var url = ev.target.result;
            var nombre = file.name.replace(/\.mp3$/i, '').replace(/\.MP3$/, '');
            // Decodificar audio para el motor de clips
            MDS.multiplayMotor.decodificar(url).then(function (buffer) {
              var s2 = MDS.multiplay.sesionActual;
              var pista;
              if (reusarVacia) {
                // La pista vacía de la sesion nueva pasa a ser la del fichero.
                pista = s2.pistas[0];
                pista.nombre = nombre;
              } else {
                // Cada fichero se abre SU pista, como en Audacity: antes todo
                // iba a pistas[0] y el segundo quedaba detrás del primero.
                var pistaId = MDS.multiplay.anyadirPista(url, nombre, buffer.duration);
                pista = s2.pistas.find(function (p) { return p.id === pistaId; });
              }
              if (!pista) return;
              // Añadir clip
              var clipId = MDS.multiplay.anyadirClip(pista.id, url, nombre, buffer.duration, 0);
              if (clipId) {
                var clip = pista.clips.find(function (c) { return c.id === clipId; });
                if (clip) {
                  clip.buffer = buffer;
                  clip.fin = buffer.duration;
                }
                MDS.multiplay.actualizarPistasUI();
                try { MDS.multiplay.guardarSilencioso(); } catch (e) {}
              }
            }).catch(function (err) {
              console.error('No se pudo decodificar:', file.name, err);
              // Reserva: si el navegador no sabe decodificarlo, se deja la
              // pista con la URL (lo de antes) en vez de perder el fichero.
              MDS.multiplay.anyadirPista(url, nombre, 0);
              MDS.multiplay.actualizarPistasUI();
            });
          };
          lector.onerror = function () {
            console.error('Error al leer el archivo:', file.name);
          };
          lector.readAsDataURL(file);
        })(files[i], vacia && !vaciaUsada ? (vaciaUsada = true, true) : false);
      }
    };

    // File input hidden para seleccionar MP3
    if (fileInput) {
      fileInput.addEventListener('change', function (e) {
        importarArchivos(e.target.files);
        e.target.value = '';
      });
    }

    // Boton para anadir pista
    var btnAgregar = document.getElementById('multiplay-agregar');
    if (btnAgregar && fileInput) {
      btnAgregar.addEventListener('click', function () { fileInput.click(); });
    }

    /* Botón «Separar voz e instrumentos»: aplica a la pista activa del panel
       (la del clip seleccionado o la última que tenga audio). El progreso se
       ve aquí y en la Biblioteca; al terminar, la voz y el instrumental
       entran en LA SESIÓN como pistas nuevas y también van al Editor
       musical. Con el panel sin audio no hace nada: avisa y nada más. */
    var btnSepararMp = document.getElementById('multiplay-separar');
    if (btnSepararMp) {
      btnSepararMp.addEventListener('click', function () {
        multiplaySepararActiva();
      });
    }

    /* Boton «＋ Pista vacia». Hace exactamente lo mismo que el menu
     * «Pistas -> Añadir pista de audio» (anyadirPista con nombre de pista de
     * audio) y ademas repinta al momento, para que la pista nueva se vea y se
     * pueda usar sin esperar al siguiente repintado. Con la sesion cerrada no
     * hace nada, igual que el menu: anyadirPista devuelve null y aqui se
     * respeta ese silencio en vez de inventar un aviso nuevo. */
    var btnNuevaPista = document.getElementById('multiplay-nueva-pista');
    if (btnNuevaPista) {
      btnNuevaPista.addEventListener('click', function () {
        if (!MDS.multiplay.anyadirPista('', T('multiplay.pistaAudio', 'Pista de audio'), 0)) return;
        MDS.multiplay.actualizarPistasUI();
      });
    }

    // Boton para cargar las pistas analizadas del proyecto
    var btnCargarProyecto = document.getElementById('multiplay-cargar-proyecto');

    /* El mismo camino para los dos botones: «Cargar pistas del proyecto» y
     * «Añadir de la biblioteca» traen exactamente las mismas piezas —las del
     * proyecto, sean locales o de una fuente externa— y por eso comparten
     * código en vez de tener dos que se puedan desincronizar. */
    function cargarPistas(etiqueta) {
      return function () {
        var aviso = document.getElementById('multiplay-aviso');
        if (aviso) aviso.textContent = etiqueta;
        return MDS.multiplay.cargarDelProyecto().then(function (res) {
          if (aviso) aviso.textContent = res.mensaje;
        }).catch(function (err) {
          if (aviso) aviso.textContent = T('multipista.errorCargarPistas', { error: err });
        });
      };
    }

    if (btnCargarProyecto) {
      btnCargarProyecto.addEventListener('click',
        cargarPistas(T("multiplay.cargando", "Cargando pistas del proyecto…")));
    }

    var btnBiblioteca = document.getElementById('multiplay-biblioteca');
    if (btnBiblioteca) {
      btnBiblioteca.addEventListener('click', function () {
        var aviso = document.getElementById('multiplay-aviso');
        if (!MDS.proyecto || !MDS.proyecto.actual ||
            !MDS.proyecto.actual.musica ||
            !MDS.proyecto.actual.musica.temas.length) {
          if (aviso) {
            aviso.textContent = T("multiplay.bibliotecaVacia",
              "No hay piezas de biblioteca en el proyecto. Añádelas antes desde la Biblioteca.");
          }
          return;
        }
        cargarPistas(T("multiplay.cargando", "Cargando pistas del proyecto…"))();
      });
    }

    // Funcionalidad de arrastrar y soltar
    panel.addEventListener('dragover', function (e) {
      e.preventDefault();
      e.stopPropagation();
      panel.style.borderColor = '#3498db';
      panel.style.borderWidth = '2px';
    });
    panel.addEventListener('dragleave', function (e) {
      e.preventDefault();
      e.stopPropagation();
      panel.style.borderColor = '#ddd';
      panel.style.borderWidth = '1px';
    });
    panel.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      panel.style.borderColor = '#ddd';
      panel.style.borderWidth = '1px';
      var files = e.dataTransfer.files;
      if (!files || files.length === 0) return;
      // Mismo camino que el boton «Importar audio»: decodificar y crear clips.
      // Antes de aqui solo se colgaba la URL y la pista se quedaba muda.
      importarArchivos(files);
    });

    // Inicializar panel
    actualizarSesionesUI();
    MDS.multiplay.actualizarPistasUI();
/* =================================================================
       Conexión de la barra al estilo Audacity: transporte, herramientas,
       zoom, volumen maestro y atajos de teclado.
       ================================================================= */

    function conectarBarraMultipista() {
      var M = MDS.multiplay;
      var Motor = MDS.multiplayMotor;
      if (!M || !panel) return;

      /* ---------- Transporte ---------- */
      var btnIrInicio = document.getElementById('multiplay-ir-inicio');
      var btnIrFin = document.getElementById('multiplay-ir-fin');
      var volMaestro = document.getElementById('multiplay-volumen-maestro');
      var volValor = document.getElementById('multiplay-vol-valor');

      function ponerAviso(texto, tipo) { M.mensaje(texto, tipo); }

      /* Al reproducir, el cursor avanza solo con el reloj del AudioContext. */
      var reloj = null;
      function arrancarCursor(desde, hasta) {
        pararCursor();
        var t0 = Motor.ctx ? Motor.ctx.currentTime : 0;
        var pos = desde || 0;
        var fin = (typeof hasta === 'number' && isFinite(hasta) && hasta > desde) ? hasta : M.duracionSesion();
        reloj = setInterval(function () {
          var ahora = Motor.ctx ? Motor.ctx.currentTime : t0;
          pos = desde + (ahora - t0);
          if (pos > fin + 0.5) { pararCursor(); return; }
          M.moverCursor(pos);
        }, 60);
      }
      function pararCursor() { if (reloj) { clearInterval(reloj); reloj = null; } }

      function reproducir() {
        var s = M.sesionActual;
        if (!s || !s.pistas.length) { ponerAviso(T("multipista.noReproducible"), 'error'); return; }
        var sel = M.seleccion;
        var haySel = sel && sel.hasta > sel.desde;
        var desde = haySel ? sel.desde : (M.posicionCursor || 0);
        /* La mezcla la monta `reproducirTodas`, que es la ÚNICA ruta: aquí solo
         * se le pasa el aviso de la interfaz. Estaba duplicada —esta copia y la
         * de `reproducirTodas`— y por eso se desincronizaban. */
        if (!M.reproducirTodas()) return;
        arrancarCursor(desde, haySel ? sel.hasta : undefined);
        ponerAviso(haySel ? T('multiplay.reproduciendoSeleccion', 'Reproduciendo selección') :
          T('multiplay.reproduciendoDesde', { t: M.formatoTiempo(desde) }, 'Reproduciendo desde {t}'), 'ok');
      }
function detener() {
        Motor.detener();
        pararCursor();
        M.reproduciendo = false;
        ponerAviso(T('multiplay.detenido', 'Detenido'), 'ok');
      }

      function pausar() {
        if (!M.reproduciendo) { reproducir(); return; }
        detener();
        ponerAviso(T('multiplay.enPausaEn', { t: M.formatoTiempo(M.posicionCursor || 0) }, 'En pausa en {t}'), 'ok');
      }

      if (btnPlay) btnPlay.addEventListener('click', reproducir);
      if (btnStop) btnStop.addEventListener('click', function () { detener(); M.moverCursor(0); });
      if (btnPause) btnPause.addEventListener('click', pausar);
      if (btnIrInicio) btnIrInicio.addEventListener('click', function () { detener(); M.moverCursor(0); });
      if (btnIrFin) btnIrFin.addEventListener('click', function () {
        detener();
        M.moverCursor(M.duracionSesion());
      });
      if (btnRewind) btnRewind.addEventListener('click', function () {
        M.moverCursor(Math.max(0, (M.posicionCursor || 0) - 5));
        M.mensaje(T('multiplay.rebobinado5', 'Rebobinado 5 s'));
      });
      if (btnForward) btnForward.addEventListener('click', function () {
        M.moverCursor(Math.min(M.duracionSesion(), (M.posicionCursor || 0) + 5));
        M.mensaje(T('multiplay.avance5', 'Avance 5 s'));
      });

      /* ---------- Volumen maestro, en dB como en Audacity ---------- */
      if (volMaestro && volValor) {
        var textoDb = function (v) {
          if (v <= 0) return '-inf dB';
          var db = 20 * Math.log(v) / Math.LN10;
          return (db > 0 ? '+' : '') + db.toFixed(1) + ' dB';
        };
        volValor.textContent = textoDb(parseFloat(volMaestro.value));
        volMaestro.addEventListener('input', function () {
          var v = parseFloat(volMaestro.value);
          volValor.textContent = textoDb(v);
          /* El bus maestro existe siempre: se puede mover con el editor parado,
           * que es lo normal, y también sonando. */
          if (MDS.multiplayMotor && MDS.multiplayMotor.setVolumenMaestro) {
            MDS.multiplayMotor.setVolumenMaestro(v);
          }
        });
}

      /* ---------- Herramientas ---------- */
      var botones = panel.querySelectorAll('.aud-herr[data-herr]');
      Array.prototype.forEach.call(botones, function (b) {
        b.addEventListener('click', function () { M.ponerHerramienta(b.getAttribute('data-herr')); });
      });
      M.ponerHerramienta(M.herramienta || 'seleccion');

      /* ---------- Desplazamiento: la regla sigue a las pistas ---------- */
      var contPistas = document.getElementById('multiplay-pistas');
      if (contPistas && !contPistas._scrollSincronizado) {
        contPistas._scrollSincronizado = true;
        contPistas.addEventListener('scroll', function () { M.sincronizarDesplazamiento(); });
      }

      /* ---------- Botones de edición y efectos (data-accion) ---------- */
      var accionBtns = panel.querySelectorAll('.aud-herr[data-accion]');
      Array.prototype.forEach.call(accionBtns, function (b) {
        b.addEventListener('click', function () {
          var a = b.getAttribute('data-accion');
          ejecutarAccionEdicion(a);
        });
      });

      /* ---------- Zoom ---------- */
      var zOut = document.getElementById('multiplay-zoom-out');
      var zIn = document.getElementById('multiplay-zoom-in');
      var zFit = document.getElementById('multiplay-zoom-fit');
      var btnCerrarMuestras = document.getElementById('aud-muestras-cerrar');
      if (btnCerrarMuestras) {
        btnCerrarMuestras.addEventListener('click', function () {
          var p = document.getElementById('multiplay-muestras');
          if (p) p.hidden = true;
        });
      }
      var btnExportar = document.getElementById('multiplay-exportar');
      if (btnExportar) {
        btnExportar.addEventListener('click', function () { M.exportarMezclaWav(); });
      }
      if (btnDeshacer) btnDeshacer.addEventListener('click', function () { M.deshacer(); });
      if (btnRehacer) btnRehacer.addEventListener('click', function () { M.rehacer(); });
      if (zOut) zOut.addEventListener('click', function () { M.zoomFactor(1 / 1.5); });
      if (zIn) zIn.addEventListener('click', function () { M.zoomFactor(1.5); });
      if (zFit) zFit.addEventListener('click', function () { M.zoomAjustar(); });
      if (zAncla) zAncla.addEventListener('click', function () {
        var s = M.seleccion;
        if (s && s.hasta > s.desde) {
          M.zoomASeleccion(s.desde, s.hasta);
          M.mensaje(T('multiplay.ancladoSeleccion', 'Anclado a selección'));
        } else if (M.posicionCursor > 0) {
          M.zoomAPosicion(M.posicionCursor);
          M.mensaje(T('multiplay.ancladoCursor', 'Anclado al cursor'));
        } else {
          M.mensaje(T('multiplay.noAnclar', 'No hay selección ni cursor para anclar'));
        }
      });

      /* ---------- Menús de arriba ---------- */
            var ITEMS = {
        archivo: [
          ['menu.archivo.nueva', 'nueva'],
          ['menu.archivo.abrir', 'abrir'],
          ['menu.archivo.guardar', 'guardar'],
          ['menu.archivo.importar', 'importar'],
          ['—', 'separador'],
          ['menu.archivo.exportar', 'exportar'],
          ['menu.archivo.salir', 'salir'],
        ],
        editar: [
          ['menu.editar.deshacer', 'deshacer'],
          ['menu.editar.rehacer', 'rehacer'],
          ['—', 'separador'],
          ['menu.editar.cortar', 'cortar'],
          ['menu.editar.copiar', 'copiar'],
          ['menu.editar.pegar', 'pegar'],
          ['menu.editar.copiar-sistema', 'copiar-sistema'],
          ['menu.editar.pegar-sistema', 'pegar-sistema'],
          ['menu.editar.duplicar', 'duplicar'],
          ['menu.editar.eliminar', 'eliminar'],
          ['—', 'separador'],
          ['menu.editar.dividir', 'dividir'],
          ['menu.editar.todo', 'todo'],
          ['menu.editar.nula', 'nula'],
          ['—', 'separador'],
          ['menu.editar.libre', 'libre'],
          ['menu.editar.cortar', 'cortar'],
          ['menu.editar.eliminar', 'eliminar'],
          ['menu.editar.insertar-silencio', 'insertar-silencio'],
          ['menu.editar.duplicar', 'duplicar'],
          ['menu.editar.mover-der', 'mover-der'],
          ['menu.editar.mover-izq', 'mover-izq'],
          ['menu.editar.unir', 'unir'],
        ],
        seleccionar: [
          ['menu.seleccionar.todo', 'todo'],
          ['menu.seleccionar.nula', 'nula'],
          ['—', 'separador'],
          ['menu.seleccionar.cursor-inicio', 'cursor-inicio'],
          ['menu.seleccionar.cursor-fin', 'cursor-fin'],
          ['menu.seleccionar.pista-inicio-cursor', 'pista-inicio-cursor'],
          ['menu.seleccionar.cursor-pista-fin', 'cursor-pista-fin'],
          ['—', 'separador'],
          ['menu.seleccionar.en-todas-pistas', 'en-todas-pistas'],
          ['menu.seleccionar.en-pistas-sinc', 'en-pistas-sinc'],
        ],
        ver: [
          ['—', 'separador'],
          ['menu.ver.zoom-in', 'zoom-in'],
          ['menu.ver.zoom-out', 'zoom-out'],
          ['menu.ver.zoom-fit', 'zoom-fit'],
          ['menu.ver.ir-inicio', 'ir-inicio'],
          ['menu.ver.ir-fin', 'ir-fin'],
          ['—', 'separador'],
          ['menu.ver.ver-recorte', 'ver-recorte'],
          ['menu.ver.ver-historial', 'ver-historial'],
          ['menu.ver.ver-mezclador', 'ver-mezclador'],
          ['menu.ver.ver-barras', 'ver-barras'],
        ],
        transporte: [
          ['menu.transporte.play', 'play'],
          ['menu.transporte.pausar', 'pausar'],
          ['menu.transporte.stop', 'stop'],
          ['—', 'separador'],
          ['menu.transporte.grabar', 'grabar'],
          ['—', 'separador'],
          ['menu.transporte.ir-inicio', 'ir-inicio'],
          ['menu.transporte.ir-fin', 'ir-fin'],
          ['menu.transporte.rebobinar', 'rebobinar'],
          ['menu.transporte.adelantar', 'adelantar'],
        ],
        pistas: [
          ['menu.pistas.nueva-pista-audio', 'nueva-pista-audio'],
          ['menu.pistas.nueva-pista-etiquetas', 'nueva-pista-etiquetas'],
          ['menu.pistas.nueva-pista-tiempo', 'nueva-pista-tiempo'],
          ['—', 'separador'],
          ['menu.pistas.alinear-pistas', 'alinear-pistas'],
          ['menu.pistas.mezclar-render', 'mezclar-render'],
          ['menu.pistas.remuestrear', 'remuestrear'],
          ['—', 'separador'],
          ['menu.pistas.ordenar-nombre', 'ordenar-nombre'],
          ['menu.pistas.ordenar-fecha', 'ordenar-fecha'],
          ['—', 'separador'],
          ['menu.pistas.etiqueta-seleccion', 'etiqueta-seleccion'],
          ['menu.pistas.etiqueta-reproduccion', 'etiqueta-reproduccion'],
          ['menu.pistas.eliminar-pistas', 'eliminar-pistas'],
        ],
        generar: [
          ['menu.generar.gen-silencio', 'gen-silencio'],
          ['menu.generar.gen-tono', 'gen-tono'],
          ['menu.generar.gen-rosa', 'gen-rosa'],
        ],
        efecto: [
          ['menu.efecto.invertir', 'invertir'],
          ['menu.efecto.fundido-entrada-2', 'fundido-entrada'],
          ['menu.efecto.fundido-salida-2', 'fundido-salida'],
          ['menu.efecto.crossfade-2', 'crossfade'],
          ['—', 'separador'],
          ['menu.efecto.cambiar-tono', 'cambiar-tono'],
          ['menu.efecto.cambiar-velocidad', 'cambiar-velocidad'],
          ['—', 'separador'],
          ['menu.efecto.ecualizacion', 'ecualizacion'],
          ['menu.efecto.compresor', 'compresor'],
          ['menu.efecto.normalizar', 'normalizar'],
          ['—', 'separador'],
          ['menu.efecto.reducir-ruido', 'reducir-ruido'],
          ['menu.efecto.reparar-clics', 'reparar-clics'],
          ['—', 'separador'],
          ['menu.efecto.amplificar', 'amplificar'],
          ['menu.efecto.fundido-entrada-2', 'fundido-entrada'],
          ['menu.efecto.fundido-salida-2', 'fundido-salida'],
          ['menu.efecto.crossfade-2', 'crossfade'],
        ],
        analizar: [
          ['menu.analizar.an-estadisticas', 'an-estadisticas'],
          ['menu.analizar.contraste', 'contraste'],
          ['menu.analizar.buscar-clics', 'buscar-clics'],
          ['menu.analizar.buscar-silencios', 'buscar-silencios'],
          ['—', 'separador'],
          ['menu.analizar.espectral', 'espectral'],
          ['menu.analizar.tono', 'tono'],
          ['menu.analizar.nivel', 'nivel'],
        ],
        audio: [
          ['menu.audio.fundido-entrada', 'fundido-entrada'],
          ['menu.audio.fundido-salida', 'fundido-salida'],
          ['menu.audio.crossfade', 'crossfade'],
          ['menu.audio.repetir', 'repetir'],
          ['menu.audio.volumen', 'volumen'],
          ['—', 'separador'],
          ['menu.audio.invertir-clip', 'invertir-clip'],
          ['menu.audio.invertir-sel', 'invertir-sel'],
          ['—', 'separador'],
          ['menu.audio.perfil', 'perfil'],
          ['menu.audio.reducir', 'reducir'],
          ['menu.audio.original', 'original'],
          ['—', 'separador'],
          ['multiplay.menu.rangoReduccion', 'rango'],
          ['menu.audio.reducir-suave', 'reducir-suave'],
          ['menu.audio.reducir-normal', 'reducir-normal'],
          ['menu.audio.reducir-fuerte', 'reducir-fuerte'],
        ],
        herramientas: [
          ['menu.herramientas.macros', 'macros'],
          ['menu.herramientas.complementos', 'complementos'],
          ['—', 'separador'],
          ['menu.herramientas.preferencias', 'preferencias'],
        ],
        extra: [
          ['menu.extra.siguiente-clip', 'siguiente-clip'],
          ['menu.extra.clip-anterior', 'clip-anterior'],
          ['menu.extra.primer-clip', 'primer-clip'],
          ['menu.extra.ultimo-clip', 'ultimo-clip'],
          ['—', 'separador'],
          ['menu.extra.centrar-cursor', 'centrar-cursor'],
          ['menu.extra.centrar-seleccion', 'centrar-seleccion'],
          ['—', 'separador'],
          ['menu.extra.cursor-inicio', 'cursor-inicio'],
          ['menu.extra.cursor-fin', 'cursor-fin'],
          ['menu.extra.cursor-siguiente', 'cursor-siguiente'],
          ['menu.extra.cursor-anterior', 'cursor-anterior'],
        ],
        ayuda: [
          ['menu.ayuda.manual', 'manual'],
          ['menu.ayuda.atajos', 'atajos'],
          ['menu.ayuda.dispositivos-audio', 'dispositivos-audio'],
          ['—', 'separador'],
          ['menu.ayuda.ver-registro', 'ver-registro'],
          ['menu.ayuda.diagnostico', 'diagnostico'],
          ['—', 'separador'],
          ['menu.ayuda.acerca-de', 'acerca-de'],
        ],
      };;
      /* Los botones ya vienen cableados por `cablearBotonesMenu`, que se llama
       * antes del guardian de inicializacion y no los vuelve a conectar si ya lo
       * estan. Antes se cableaban aqui, con lo que solo pasaba la primera vez. */

      /* ---------- Ejecutar acción de edición/efecto (data-accion) ---------- */
      function ejecutarAccionEdicion(accion) {
        var s = M.sesionActual;
        if (!s) { M.mensaje(T('multiplay.sinSesionActiva', 'No hay sesión activa'), 'error'); return; }
        var haySeleccionTemporal = M.seleccion && M.seleccion.hasta > M.seleccion.desde;
        var c = M.clipSeleccionado;
        var pId = c ? M.pistaDelClip(c) : null;

        // Si hay selección temporal, las operaciones trabajan sobre ese intervalo
        if (haySeleccionTemporal) {
          switch (accion) {
            case 'libre': M.ponerHerramienta('seleccion'); break;
            case 'cortar': M.borrarSeleccion(); M.portapapeles = M.seleccion; break;
            case 'eliminar': M.borrarSeleccion(); break;
            case 'insertar-silencio': M.insertarSilencioEnSeleccion(); break;
            case 'duplicar': M.duplicarSeleccion(); break;
            case 'mover-der': M.moverSeleccion(1); break;
            case 'mover-izq': M.moverSeleccion(-1); break;
            case 'unir': M.unirSeleccion(); break;
            case 'fundido-entrada': M.fundidoEntradaSeleccion(0.5); break;
            case 'fundido-salida': M.fundidoSalidaSeleccion(0.5); break;
            case 'crossfade': M.aplicarCrossfadeSeleccion(); break;
            case 'repetir': M.repetirSeleccion(); break;
            case 'volumen': M.ajustarVolumenSeleccion(); break;
            default: M.mensaje(T('multiplay.accionNoSel', { x: accion }, 'Acción no implementada en selección: {x}'), 'error');
          }
          return;
        }

        // Sin selección temporal: comportamiento clásico sobre clip seleccionado
        switch (accion) {
          case 'libre': M.ponerHerramienta('seleccion'); break;
          case 'cortar': M.borrarSeleccion(); break;
          case 'eliminar': M.borrarSeleccion(); break;
          case 'insertar-silencio': M.insertarSilencioEnSeleccion(); break;
          case 'duplicar': if (c) M.duplicarClip(pId, c); break;
          case 'mover-der': if (c) M.moverClip(pId, c, (M.clipSeleccionadoPos || 0) + 1); break;
          case 'mover-izq': if (c) M.moverClip(pId, c, Math.max(0, (M.clipSeleccionadoPos || 0) - 1)); break;
          case 'unir': M.unirClipsSeleccionados(); break;
          case 'fundido-entrada': if (c) M.setFundidoEntrada(pId, c, 0.5); break;
          case 'fundido-salida': if (c) M.setFundidoSalida(pId, c, 0.5); break;
          case 'crossfade': M.aplicarCrossfadeSeleccion(); break;
          case 'repetir': if (c) M.repetirClip(pId, c); break;
          case 'volumen': if (c) M.ajustarVolumenClip(pId, c); break;
          default: M.mensaje(T('multiplay.accionNoImpl', { x: accion }, 'Acción no implementada: {x}'), 'error');
        }
      }

      /* Coloca la lista del menú justo debajo del botón que la abre.
       *
       * La lista es UNA para todos los menús y estaba suelta al final de la
       * barra con `position:absolute; left:.2rem`: `absolute` se coloca respecto
       * a su ancestro posicionado más cercano, y esa lista no tiene uno propio,
       * así que caía siempre en el mismo punto. El resultado era que todos los
       * menús se abrían debajo del primero.
       *
       * Se mide el botón y se coloca la lista ahí. Si la lista se saliera por la
       * derecha de la ventana, se desplaza a la izquierda lo que sobre. */
      function posicionarListaMenu(lista, boton) {
        if (!lista || !boton) return;
        /* Coordenadas de la VENTANA (position: fixed). Antes se calculaba
         * contra el `offsetParent`, que es relativo a un ancestro posicionado y
         * no a la ventana: el resultado era un desfase fijo (el ancho de la
         * barra lateral) que desplazaba TODOS los menús. Con `fixed` no hay
         * ningún paso intermedio que pueda desalinearse. */
        var rB = boton.getBoundingClientRect();
        /* SEGUNDA RONDA (2026-11-08): la lista se cuelga del PIE DE LA BARRA
         * entera (.aud-menu), no del boton. La barra de Multipista envuelve a
         * dos filas cuando la ventana es estrecha y el desplegable salia
         * «dentro» de la barra, tapando los titulos. Asi se comporta como el
         * menu del Editor musical, que cuelga debajo de su barra. */
        var barra = (boton.closest && boton.closest(".aud-menu")) || boton;
        var rBar = barra.getBoundingClientRect();
        var top = rBar.bottom;
        var left = rB.left;
        /* Que no se salga por la derecha de la ventana. Para saber si cabe hace
         * falta el ancho REAL, y medirlo con la lista oculta da 0: se muestra
         * invisible un momento, se mide, y se coloca. Si no cabe, se alinea por
         * el borde DERECHO del botón —el menú sigue «pegado» a su título—; si
         * aún así se sale, al borde de la ventana. */
        var invisible = lista.hidden;
        if (invisible) { lista.hidden = false; lista.style.visibility = 'hidden'; }
        var ancho = lista.offsetWidth || 240;
        if (invisible) { lista.style.visibility = ''; lista.hidden = true; }
        if (left + ancho > window.innerWidth - 8) left = rB.right - ancho;
        if (left < 8) left = 8;
        lista.style.left = Math.max(0, left) + 'px';
        lista.style.top = Math.max(0, top) + 'px';
      }

      /* Marca el título del menú abierto (.aud-menu-abierto): la barra se
       * comporta como la de cualquier app, con el rótulo resaltado mientras
       * su desplegable está visible. */
      function marcarMenuAbierto(boton) {
        var raiz = document.getElementById('multiplay-panel');
        if (!raiz) return;
        Array.prototype.forEach.call(raiz.querySelectorAll('.aud-menu-abierto'),
          function (x) { x.classList.remove('aud-menu-abierto'); });
        if (boton) boton.classList.add('aud-menu-abierto');
      }

      function abrirMenu(cual, cerrar, boton) {
        var lista = document.getElementById('aud-menu-lista');
        if (!lista) return;
        marcarMenuAbierto(null);
        if (cerrar || !ITEMS[cual]) { lista.hidden = true; return; }
        lista.dataset.actual = cual;
        /* Debajo del botón que se ha pulsado, no siempre en el mismo sitio. */
        posicionarListaMenu(lista, boton);
        lista.innerHTML = '';
        (ITEMS[cual] || []).forEach(function (item) {
          if (item[1] === 'separador') {
            var sep = document.createElement('div');
            sep.className = 'aud-menu-sep';
            lista.appendChild(sep);
            return;
          }
          if (item[1] === 'rango') {
            var et = document.createElement('div');
            et.className = 'aud-menu-rango';
            et.textContent = MDS.i18n.t(item[0]).replace('— ', '');
            lista.appendChild(et);
            return;
          }
          var boton = document.createElement('button');
          boton.textContent = MDS.i18n.t(item[0]);
          /* data-ayuda para el sistema de ayuda: usa la clave de acción como ID de ayuda */
          boton.setAttribute('data-ayuda', 'ayuda.' + item[1]);
          boton.addEventListener('click', function () {
            lista.hidden = true;
            if (cual === 'audio') {
              M.accionAudio(item[1]);
            } else if (cual === 'editar') {
              ejecutarAccionEdicion(item[1]);
            } else {
              ejecutarMenu(cual, item[1]);
            }
          });
          lista.appendChild(boton);
        });
        lista.hidden = false;
        marcarMenuAbierto(boton);
      }
      /* Se guarda para que el cableado de los botones, que esta mas
         * arriba, pueda invocarla. */
      _abrirMenu = abrirMenu;

      /* Como en cualquier app: al pulsar FUERA de la barra de menús, el
       * menú abierto se cierra (antes se quedaba abierto hasta pulsar otro
       * título). Los títulos paran la propagación de su clic, así que
       * pulsar uno no cierra el menú antes de tiempo. */
      document.addEventListener('click', function (ev) {
        var lista = document.getElementById('aud-menu-lista');
        if (!lista || lista.hidden) return;
        if (ev.target && ev.target.closest && ev.target.closest('.aud-menu-btn')) return;
        lista.hidden = true;
        marcarMenuAbierto(null);
      });

            function ejecutarMenu(menu, accion) {
        var M2 = MDS.multiplay;
        switch (accion) {
          /* --- Archivo --- */
          case 'nueva': if (btnNueva) btnNueva.click(); break;
          case 'abrir': if (btnAbrir) btnAbrir.click(); break;
          case 'guardar': if (btnGuardar) btnGuardar.click(); break;
          case 'importar': if (fileInput) fileInput.click(); break;
          case 'salir': ponerAviso(T('multiplay.salirAyuda', 'Cierra la pestaña cuando quieras')); break;
          case 'exportar': M2.exportarMezclaWav(); break;

          /* --- Editar --- */
          case 'deshacer': M2.deshacer(); break;
          case 'rehacer': M2.rehacer(); break;
          case 'cortar': case 'eliminar': M2.borrarSeleccion(); break;
          case 'copiar': M2.copiarSeleccion(); break;
          case 'pegar': M2.pegarPortapapeles(); break;
          case 'copiar-sistema': M2.copiarAlSistema(); break;
          case 'pegar-sistema': M2.leerDelSistema(); break;
          case 'duplicar':
            var s2 = M2.sesionActual;
            if (s2) {
              for (var i = 0; i < s2.pistas.length; i++) M2.duplicarClip(s2.pistas[i].id);
            }
            break;
          case 'dividir':
            var n = M2.dividirPorSeleccion();
            ponerAviso(n ? T('multiplay.divididoNTrozos', { n: n }, 'Dividido en {n} trozo(s)') : T('multiplay.marcaIntervalo', 'Marca antes un intervalo'), n ? 'ok' : 'error');
            break;
          case 'todo': M2.seleccion = { desde: 0, hasta: M2.duracionSesion() };
            M2.dibujarReglaTemporal(); M2.actualizarBarraEstado(); break;
          case 'nula': M2.seleccion = null;
            M2.dibujarReglaTemporal(); M2.actualizarBarraEstado(); break;
          case 'libre': M2.ponerHerramienta('seleccion'); break;
          case 'insertar-silencio': M2.insertarSilencioEnSeleccion(); break;
          case 'mover-der': M2.moverSeleccion(1); break;
          case 'mover-izq': M2.moverSeleccion(-1); break;
          case 'unir': M2.unirSeleccion(); break;

          /* --- Seleccionar --- */
          case 'cursor-inicio': M2.moverCursor(0); break;
          case 'cursor-fin': M2.moverCursor(M2.duracionSesion()); break;
          case 'pista-inicio-cursor': M2.mensaje(T('multiplay.selPistaInicioCursor', 'Inicio de pista a cursor: selecciona una pista primero'), 'error'); break;
          case 'cursor-pista-fin': M2.mensaje(T('multiplay.selCursorFinPista', 'Cursor a final de pista: selecciona una pista primero'), 'error'); break;
          case 'en-todas-pistas': M2.mensaje(T('multiplay.selTodasPistasNoImpl', 'Selección en todas las pistas no implementada'), 'error'); break;
          case 'en-pistas-sinc': M2.mensaje(T('multiplay.selPistasSincNoImpl', 'Selección en pistas sincronizadas no implementada'), 'error'); break;

          /* --- Ver --- */
          case 'zoom-in': M2.zoomFactor(1.5); break;
          case 'zoom-out': M2.zoomFactor(1 / 1.5); break;
          case 'zoom-fit': M2.zoomAjustar(); break;
          case 'ir-inicio': detener(); M2.moverCursor(0); break;
          case 'ir-fin': detener(); M2.moverCursor(M2.duracionSesion()); break;
          case 'ver-recorte': M2.mensaje(T('multiplay.verRecorteNoImpl', 'Mostrar recorte no implementado'), 'error'); break;
          case 'ver-historial': M2.mensaje(T('multiplay.historialNoImpl', 'Historial no implementado'), 'error'); break;
          case 'ver-mezclador': M2.mensaje(T('multiplay.mezcladorNoImpl', 'Mezclador no implementado'), 'error'); break;
          case 'ver-barras': M2.mensaje(T('multiplay.barrasNoImpl', 'Barras de herramientas no implementado'), 'error'); break;

          /* --- Transporte --- */
          case 'play': M2.reproduciendo ? pausar() : reproducir(); break;
          case 'pausar': pausar(); break;
          case 'stop': detener(); break;
          case 'grabar': M2.mensaje(T('multiplay.grabacionNoImpl', 'Grabación no implementada'), 'error'); break;
          case 'rebobinar': M2.moverCursor(Math.max(0, (M2.posicionCursor || 0) - 5)); break;
          case 'adelantar': M2.moverCursor(Math.min(M2.duracionSesion(), (M2.posicionCursor || 0) + 5)); break;

          /* --- Pistas --- */
          case 'nueva-pista-audio': M2.anyadirPista('', T('multiplay.pistaAudio', 'Pista de audio'), 0); break;
          case 'nueva-pista-etiquetas': M2.anyadirPista('', T('multiplay.pistaEtiquetas', 'Pista de etiquetas'), 0); break;
          case 'nueva-pista-tiempo': M2.anyadirPista('', T('multiplay.pistaTiempo', 'Pista de tiempo'), 0); break;
          case 'alinear-pistas': M2.mensaje(T('multiplay.alinearPistasNoImpl', 'Alinear pistas no implementado'), 'error'); break;
          case 'mezclar-render': M2.exportarMezclaWav(); break;
          case 'remuestrear': M2.mensaje(T('multiplay.remuestrearNoImpl', 'Remuestrear no implementado'), 'error'); break;
          case 'ordenar-nombre': M2.mensaje(T('multiplay.ordenarNombreNoImpl', 'Ordenar por nombre no implementado'), 'error'); break;
          case 'ordenar-fecha': M2.mensaje(T('multiplay.ordenarFechaNoImpl', 'Ordenar por fecha no implementado'), 'error'); break;
          case 'etiqueta-seleccion': M2.mensaje(T('multiplay.etiquetasNoImpl', 'Etiquetas no implementado'), 'error'); break;
          case 'etiqueta-reproduccion': M2.mensaje(T('multiplay.etiquetasNoImpl', 'Etiquetas no implementado'), 'error'); break;
          case 'eliminar-pistas':
            if (M2.sesionActual && M2.sesionActual.pistas.length > 1) {
              M2.sesionActual.pistas.pop();
              M2.actualizarPistasUI();
            } else {
              M2.mensaje(T('multiplay.ultimaPistaNoBorrar', 'No se puede eliminar la última pista'), 'error');
            }
            break;

          /* --- Generar --- */
          case 'gen-silencio': M2.generarTono('silencio', 1); break;
          case 'gen-tono': M2.generarTono('tono', 2); break;
          case 'gen-rosa': M2.generarTono('rosa', 2); break;

          /* --- Efecto --- */
          case 'invertir': M2.invertirSeleccion(); break;
          case 'fundido-entrada': M2.fundidoEntradaSeleccion(0.5); break;
          case 'fundido-salida': M2.fundidoSalidaSeleccion(0.5); break;
          case 'crossfade': M2.aplicarCrossfadeSeleccion(); break;
          case 'cambiar-tono': M2.mensaje(T('multiplay.cambiarTonoNoImpl', 'Cambiar tono no implementado'), 'error'); break;
          case 'cambiar-velocidad': M2.mensaje(T('multiplay.cambiarVelNoImpl', 'Cambiar velocidad no implementado'), 'error'); break;
          case 'ecualizacion': M2.mensaje(T('multiplay.ecualizacionNoImpl', 'Ecualización no implementada'), 'error'); break;
          case 'compresor': M2.mensaje(T('multiplay.compresorNoImpl', 'Compresor no implementado'), 'error'); break;
          case 'normalizar': M2.mensaje(T('multiplay.normalizarNoImpl', 'Normalizar no implementado'), 'error'); break;
          case 'reducir-ruido': M2.mensaje(T('multiplay.reducirRuidoNoImpl', 'Reducción de ruido no implementada'), 'error'); break;
          case 'reparar-clics': M2.mensaje(T('multiplay.repararClicsNoImpl', 'Reparar clics no implementado'), 'error'); break;
          case 'amplificar': M2.mensaje(T('multiplay.amplificarNoImpl', 'Amplificar no implementado'), 'error'); break;

          /* --- Analizar --- */
          case 'an-estadisticas': M2.estadisticas(); break;
          case 'contraste': M2.mensaje(T('multiplay.contrasteNoImpl', 'Contraste no implementado'), 'error'); break;
          case 'buscar-clics': M2.mensaje(T('multiplay.buscarClicsNoImpl', 'Buscar clics no implementado'), 'error'); break;
          case 'buscar-silencios': M2.mensaje(T('multiplay.buscarSilenciosNoImpl', 'Buscar silencios no implementado'), 'error'); break;
          case 'espectral': M2.mensaje(T('multiplay.espectralNoImpl', 'Gráfico espectral no implementado'), 'error'); break;
          case 'tono': M2.mensaje(T('multiplay.graficoTonoNoImpl', 'Gráfico de tono no implementado'), 'error'); break;
          case 'nivel': M2.mensaje(T('multiplay.graficoNivelNoImpl', 'Gráfico de nivel no implementado'), 'error'); break;

          /* --- Audio (acciones que van via accionAudio, aquí solo fallback) --- */
          case 'fundido-entrada': M2.mensaje(T('multiplay.useMenuAudioFundidos', 'Use el menú Audio para fundidos'), 'error'); break;
          case 'fundido-salida': M2.mensaje(T('multiplay.useMenuAudioFundidos', 'Use el menú Audio para fundidos'), 'error'); break;
          case 'crossfade': M2.aplicarCrossfadeSeleccion(); break;
          case 'repetir': M2.repetirSeleccion(); break;
          case 'volumen': M2.ajustarVolumenSeleccion(); break;
          case 'invertir-clip': M2.mensaje(T('multiplay.invertirClipAyuda', 'Invertir clip: seleccione un clip y use el menú Audio'), 'error'); break;
          case 'invertir-sel': M2.invertirSeleccion(); break;
          case 'perfil': M2.tomarPerfilRuido(); break;
          case 'reducir': M2.aplicarReduccionRuido({}); break;
          case 'original': M2.restaurarTodosLosOriginales(); break;
          case 'reducir-suave': M2.aplicarReduccionRuido({ reduccion: 12, sensibilidad: 0.3 }); break;
          case 'reducir-normal': M2.aplicarReduccionRuido({ reduccion: 18, sensibilidad: 0.5 }); break;
          case 'reducir-fuerte': M2.aplicarReduccionRuido({ reduccion: 30, sensibilidad: 0.75 }); break;

          /* --- Herramientas --- */
          case 'macros': M2.mensaje(T('multiplay.macrosNoImpl', 'Macros no implementado'), 'error'); break;
          case 'complementos': M2.mensaje(T('multiplay.complementosNoImpl', 'Complementos no implementado'), 'error'); break;
          case 'preferencias': M2.mensaje(T('multiplay.preferenciasNoImpl', 'Preferencias no implementado'), 'error'); break;

          /* --- Extra --- */
          case 'siguiente-clip': M2.mensaje(T('multiplay.siguienteClipNoImpl', 'Siguiente clip no implementado'), 'error'); break;
          case 'clip-anterior': M2.mensaje(T('multiplay.clipAnteriorNoImpl', 'Clip anterior no implementado'), 'error'); break;
          case 'primer-clip': M2.mensaje(T('multiplay.primerClipNoImpl', 'Primer clip no implementado'), 'error'); break;
          case 'ultimo-clip': M2.mensaje(T('multiplay.ultimoClipNoImpl', 'Último clip no implementado'), 'error'); break;
          case 'centrar-cursor': M2.mensaje(T('multiplay.centrarCursorNoImpl', 'Centrar en cursor no implementado'), 'error'); break;
          case 'centrar-seleccion': M2.mensaje(T('multiplay.centrarSeleccionNoImpl', 'Centrar en selección no implementado'), 'error'); break;
          case 'cursor-siguiente': M2.mensaje(T('multiplay.cursorSiguienteNoImpl', 'Siguiente no implementado'), 'error'); break;
          case 'cursor-anterior': M2.mensaje(T('multiplay.cursorAnteriorNoImpl', 'Anterior no implementado'), 'error'); break;

          /* --- Ayuda --- */
          case 'manual': window.open('https://manual.audacityteam.org/', '_blank'); break;
          case 'atajos': M2.mensaje(T('multiplay.atajos', 'Atajos: F1=Selección, F4=Mover clip, F2=Dibujo, F3=Envolvente, Espacio=Play/Pausa, Ctrl+Z=Deshacer, Ctrl+V=Pegar'), 'ok'); break;
          case 'dispositivos-audio': M2.mensaje(T('multiplay.dispositivosNoImpl', 'Dispositivos de audio no implementado'), 'error'); break;
          case 'ver-registro': M2.mensaje(T('multiplay.registroNoImpl', 'Registro no implementado'), 'error'); break;
          case 'diagnostico': M2.mensaje(T('multiplay.diagnosticoNoImpl', 'Diagnóstico no implementado'), 'error'); break;
          /* «Acerca de» muestra la versión de verdad. Antes tenía un número fijo
             («v5.9.3») como reserva: si algo fallaba, enseñaba una versión que
             no existía. Ahora la reserva es lo que se está viendo en la barra
             lateral, que sale de la propia página. */
          case 'acerca-de': (function () {
            var v = window.MDS_APP_VERSION ||
                    (document.getElementById("version-valor") || {}).textContent ||
                    "";
            M2.mensaje("SkateDS " + (v || T("nav.versionMirando",
                                            "consultando…")), "ok");
          })(); break;

          default: M2.mensaje(T('multiplay.accionMenuNoImpl', { x: accion }, 'Acción de menú no implementada: {x}'), 'error');
        }
      }

      /* ---------- Atajos de teclado ---------- */
      document.addEventListener('keydown', function (ev) {
        var dentro = document.getElementById('multiplay-panel');
        if (!dentro) return;
        var visible = dentro.offsetParent !== null;
        if (!visible) return;
        var enCampo = ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA');
        if (enCampo) return;

        if (ev.code === 'Space') { ev.preventDefault(); M.reproduciendo ? pausar() : reproducir(); return; }
        if (ev.key === 'F1') { ev.preventDefault(); M.ponerHerramienta('seleccion'); return; }
        if (ev.key === 'F2') { ev.preventDefault(); M.ponerHerramienta('dibujo'); return; }
        if (ev.key === 'F3') { ev.preventDefault(); M.ponerHerramienta('envolvente'); return; }
        if (ev.key === 'F4') { ev.preventDefault(); M.ponerHerramienta('mover'); return; }
        if (ev.key === 'Home') { ev.preventDefault(); detener(); M.moverCursor(0); return; }
        if (ev.key === 'End') { ev.preventDefault(); detener(); M.moverCursor(M.duracionSesion()); return; }
        if (ev.key === 'i' || ev.key === 'I') { M.seleccion = { desde: 0, hasta: M.duracionSesion() }; M.dibujarReglaTemporal(); M.actualizarBarraEstado(); return; }
        if (ev.key === 'Escape') { M.seleccion = null; M.dibujarReglaTemporal(); M.actualizarBarraEstado(); return; }
        if ((ev.ctrlKey || ev.metaKey) && (ev.key === '=' || ev.key === '+')) { ev.preventDefault(); M.zoomFactor(1.5); return; }
        if ((ev.ctrlKey || ev.metaKey) && ev.key === '-') { ev.preventDefault(); M.zoomFactor(1 / 1.5); return; }
        if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'c' || ev.key === 'C')) { M.copiarSeleccion(); return; }
        if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'v' || ev.key === 'V')) { M.pegarPortapapeles(M.ultimoClickPos, M.ultimoClickPista); return; }
        if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'z' || ev.key === 'Z')) {
          ev.preventDefault();
          ev.shiftKey ? M.rehacer() : M.deshacer();
          return;
        }
        if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'y' || ev.key === 'Y')) {
          ev.preventDefault(); M.rehacer(); return;
        }
      });
    }

    /* La lista de sesiones vive fuera del objeto, así que se le pasa una
     * referencia para que el editor la refresque cuando cambien las pistas. */
    MDS.multiplay._refrescarSesiones = actualizarSesionesUI;
    MDS.multiplay._limpiarAviso = function () {
      var a = document.getElementById("multiplay-aviso");
      if (a) a.textContent = "";
    };
    /* Deshacer y repetir también se conectan aquí, para que estén disponibles
     * aunque el menú no se haya abierto nunca. */
    if (!MDS.multiplay._barraConectada) {
      MDS.multiplay._barraConectada = true;
    }
    conectarBarraMultipista();
  }
  // Ejecutar cuando el DOM esté listo
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', manejarMultiplay);
  } else {
    manejarMultiplay();
  }

  /* ------------------------------------------------------------------
   * "Analizar en este dispositivo"

   * «Analizar en este dispositivo»
   *
   * El análisis musical se hace AQUÍ, en el navegador de quien lo pide, no en
   * la Raspberry. La Raspberry solo trae el audio de la fuente y lo suelta;
   * el cálculo entero (decodificar, pulsos, tempo, compás, energía) corre con
   * `MDS.motores.analisis.analizar()`, que ya existía y no se toca.
   *
   * TRES COSAS QUE ESTE CÓDIGO PROMETE Y POR QUÉ:
   *
   *   1. UNA CANCIÓN A LA VEZ. Decodificar un tema de cuatro minutos ocupa
   *      unos 81 MB de RAM en el navegador. Si se solapasen varios, un móvil
   *      con poca memoria cerraría la pestaña. Aquí la cola avanza de una en
   *      una: la siguiente no empieza hasta que la anterior ha terminado.
   *
   *   2. SE PUEDE PARAR. Se lleva un AbortController por canción, así que
   *      cancelar corta la petición en vuelo y deja la cola limpia. No se
   *      comprueba solo al final: el botón existe mientras dura el trabajo.
   *
   *   3. NO SE GUARDA NADA. El ArrayBuffer se suelta al terminar. No se
   *      escribe en el tema, ni en IndexedDB, ni en el proyecto. Si la pieza
   *      está ya en Música, lo que se guarda es el RESULTADO (unos pocos
   *      números), que es lo que sirve para pintar el reloj musical.
   * ------------------------------------------------------------------ */
  var bibAnalisisCola = [];      // piezas pedidas, pendientes
  var bibAnalisisActual = null;  // { control, clave, nombre }
  var bibAnalisisResumen = { hechos: 0, fallos: 0, total: 0 };

  /* Un error de tamaño no es un fallo del navegador: es que el archivo no cabe
   * en el tope que pone el servidor. Se distingue para poder decir lo que hay
   * que hacer, en vez de soltar un «no se ha podido» que no explica nada. */
  function bibMotivoDeFallo(e) {
    var cod = (e && e.codigo) || "";
    if (e && e.cancelado) return T("biblioteca.analizaCanceladoMotivo", "se canceló");
    if (cod === "PIEZA_NO_AUTORIZADA") {
      return T("biblioteca.analizaNoAutorizadoMotivo",
        "la pieza no está en el catálogo autorizado de la fuente");
    }
    if (cod === "DEMASIADO_GRANDE") {
      return T("biblioteca.analizaGrandeMotivo",
        "el archivo es demasiado grande para analizarlo aquí");
    }
    if (cod === "NO_ES_AUDIO" || cod === "ES_AUDIO") {
      return T("biblioteca.analizaNoAudioMotivo",
        "la fuente no ha entregado un archivo de audio");
    }
    if (cod === "SIN_AUDIO_PROPIO") {
      return T("biblioteca.analizaSinAudioPropioMotivo",
        "esta fuente no da el audio para analizarlo aquí");
    }
    if (cod === "SIN_SESION") {
      return T("biblioteca.analizaSinSesionMotivo", "la sesión ha caducado");
    }
    return T("biblioteca.analizaFalloMotivo",
      "no se ha podido traer el audio de la fuente");
  }

  function bibAnalisisPintar(texto) {
    var est = $("biblio-analisis");
    var btn = $("biblio-analisis-cancelar");
    if (est) {
      if (texto) { est.textContent = texto; est.hidden = false; }
      else { est.textContent = ""; est.hidden = true; }
    }
    /* El botón de cancelar solo aparece si hay algo que cancelar. Un botón
     * que no hace nada es peor que un botón que no está. */
    if (btn) btn.hidden = !(bibAnalisisActual || bibAnalisisCola.length);
  }

  /* Poner «Analizado N de M» cuando se ha terminado la tanda. La cuenta es la
   * real: se suma por cada pieza que ha acabado, no se supone nada. */
  function bibAnalisisResumenTexto() {
    var r = bibAnalisisResumen;
    var partes = [];
    if (r.hechos) {
      partes.push(T("biblioteca.analizaOk", { n: r.hechos }, "{n} analizada(s)"));
    }
    if (r.fallos) {
      partes.push(T("biblioteca.analizaMal", { n: r.fallos }, "{n} con fallo"));
    }
    var cuerpo = partes.length ? partes.join(" · ") : "";
    return T("biblioteca.analizaResumen", { n: r.hechos, m: r.total },
      "Analizado {n} de {m}") + (cuerpo ? " · " + cuerpo : "");
  }

  /* Pulsar «Analizar en este dispositivo».
 *
 * Las cuentas son POR TANDA. Si no se pusieran a cero al empezar, la segunda
 * tanda seguiría sumando las cifras de la primera y el resumen mentiría:
 * después de analizar dos canciones nuevas pondría «Analizado 7 de 8». */
function bibAnalizarEnEsteDispositivo(pieza, fuente) {
    if (!pieza || !fuente) return;
    /* La fuente tiene que poder servir el audio por el camino del servidor.
     * Si no puede, se dice ahora y no se encola una pieza que va a fallar
     * dentro de treinta segundos. */
    if (fuente.tipo !== "gdrive_publico") {
      bibAviso(T("biblioteca.analizaSinAudioPropio",
        "Esta fuente no da el audio para analizarlo aquí. Ábrela en su catálogo."),
        true);
      return;
    }
    /* Nada corriendo y nada en cola = la persona empieza una tanda nueva. */
    if (!bibAnalisisActual && !bibAnalisisCola.length) {
      bibAnalisisResumen = { hechos: 0, fallos: 0, total: 0 };
    }
    bibAnalisisCola.push({ pieza: pieza, fuente: fuente });
    bibAnalisisPintar("");
    bibAnalisisSiguiente();
  }

  /* Cancelar: corta la petición en vuelo y vacía lo pendiente. La que esté
   * sonando en este momento sale por el `catch` como cancelada, no como
   * fallo, y la cola no sigue adelante. */
  function bibAnalisisCancelar() {
    if (!bibAnalisisActual && !bibAnalisisCola.length) return;
    var pendientes = bibAnalisisCola.length;
    bibAnalisisCola = [];
    if (bibAnalisisActual) {
      try { bibAnalisisActual.control.abort(); } catch (e) {}
    }
    bibAnalisisPintar("");
    bibAviso(T("biblioteca.analizaCancelado",
      { n: pendientes },
      "Análisis cancelado ({n} sin empezar)."), false);
    bibAnalisisSiguiente();
  }

  /* Coger la siguiente de la cola y analizarla. Se llama sola hasta que se
   * acaba la lista, de una en una. */
  function bibAnalisisSiguiente() {
    if (bibAnalisisActual) return;         // la anterior sigue trabajando
    var siguiente = bibAnalisisCola.shift();
    if (!siguiente) {
      bibAnalisisActual = null;
      var texto = bibAnalisisResumen.total
        ? bibAnalisisResumenTexto() : "";
      bibAnalisisPintar(texto);
      return;
    }

    var pieza = siguiente.pieza;
    var fuente = siguiente.fuente;
    bibAnalisisActual = {
      control: (typeof AbortController !== "undefined") ? new AbortController() : null,
      clave: pieza.clave,
      nombre: pieza.nombre || pieza.id_externo
    };
    bibAnalisisResumen.total++;
    bibAnalisisPintar(T("biblioteca.analizaEnCurso",
      { n: bibAnalisisResumen.total, m: bibAnalisisResumen.total + bibAnalisisCola.length },
      "Analizando {n}/{m}: {nombre}")
      .replace("{nombre}", bibAnalisisActual.nombre));

    /* Un tema equivalente para poder usar `datosDeTema()` tal cual: así el
     * camino del audio es el mismo que el de «Analizar todos los temas» y no
     * hay dos versiones que se puedan desincronizar. */
    var M = bibMotores();
    var tema = {
      id: "analisis_" + pieza.clave,
      nombre: bibAnalisisActual.nombre,
      solo_referencia: true,
      datos: null,
      analisis: null,
      origen: M.B.referencia(fuente, pieza)
    };

    var buf = null;
    /* El control de cancelación VIAJA a la petición. Sin esto el botón de
     * cancelar solo vaciaría la cola, pero la descarga seguiría adelante hasta
     * el final: la Raspberry seguiría bajando música que nadie quiere. */
    datosDeTema(tema, { control: bibAnalisisActual.control })
      .then(function (b) { buf = b; return MDS.motores.analisis.analizar(b); })
      .then(function (an) {
        bibAnalisisResumen.hechos++;
        bibAnalisisGuardar(tema, an);
      })
      .catch(function (e) {
        if (e && (e.name === "AbortError" || e.cancelado)) {
          /* Cancelado: no cuenta ni como acierto ni como fallo, y no
           * salta un aviso por cada una. */
        } else {
          bibAnalisisResumen.fallos++;
          bibAviso(T("biblioteca.analizaFallo",
            { nombre: tema.nombre, motivo: bibMotivoDeFallo(e) },
            "No se ha podido analizar «{nombre}»: {motivo}."), true);
        }
      })
      /* SIEMPRE se sueltan las referencias. Este cierre es la razón de que
       * la memoria no crezca entre canción y canción: el ArrayBuffer y el
       * AudioBuffer quedan sin referencia en cuanto la promesa termina, se
       * haya analizado o haya fallado. */
      .then(function () {
        buf = null;
        bibAnalisisActual = null;
        bibAnalisisSiguiente();
      });
  }

  /* Guardar el RESULTADO, nunca el audio.
   *
   * Si la pieza ya está en el proyecto como referencia, su tema recibe el
   * análisis y aparece en el reloj musical como cualquier otra música. Si no
   * está en el proyecto NO se añade: meterla cambiaría la estructura del
   * proyecto sin que nadie lo haya pedido. En ese caso el resultado se enseña
   * en el aviso y se tira al terminar. */
  function bibAnalisisGuardar(tema, an) {
    var p = MDS.proyecto.actual;
    var guardado = false;
    if (p && p.musica && p.musica.temas) {
      for (var i = 0; i < p.musica.temas.length; i++) {
        var t = p.musica.temas[i];
        if (t.origen && t.origen.id_externo === tema.origen.id_externo &&
            t.origen.fuente_id === tema.origen.fuente_id) {
          t.analisis = an;
          t.duracion = an.duracion;
          t.analisis_contrato = (MDS.motores.reloj || {}).VERSION || 1;
          guardado = true;
          break;
        }
      }
    }
    if (guardado) {
      guardarLocal();
      refrescarTodo();
    }
    bibAviso(T("biblioteca.analizaHecho",
      { nombre: tema.nombre,
        bpm: (an.bpm && an.bpm.valor) || "—",
        compás: (an.compas && an.compas.valor) || "—",
        energia: bibEnergiaResumen(an.energia) },
      "«{nombre}» analizado en este dispositivo: {bpm} BPM · compás {compás} · energía {energia}."),
      false);
  }

  /* La energía NO viene como un número: `curvaEnergia()` devuelve 16 tramos
   * normalizados entre 0 y 1 (js/motores/analisis.js:186). Se promedian para
   * enseñar una cifra sola, que es lo que cabe en un aviso. */
  function bibEnergiaResumen(energia) {
    if (!energia || !energia.length) return "—";
    var s = 0, n = 0;
    for (var i = 0; i < energia.length; i++) {
      if (typeof energia[i] === "number") { s += energia[i]; n++; }
    }
    if (!n) return "—";
    return Math.round((s / n) * 100) + "%";
  }

  /* ------------------------------------------------------------------
   * Selección múltiple → Música
   *
   * Se guardan CLAVES, no filas: la selección sobrevive a repintar el árbol y
   * vale aunque las canciones estén en carpetas distintas. Se añade una a
   * una con el mismo camino que «Usar en proyecto», y se dice cuántas han
   * entrado de verdad: si ya estaban, se saltan y se cuenta igual.
   * ------------------------------------------------------------------ */
  /* Pasar todas las piezas marcadas al Editor musical, de golpe.
   *
   * Va al editor porque es quien sabe traer y decodificar el audio; aquí solo
   * se pide, se cuenta y se dice. Se vacía la selección solo si al menos una
   * entró: si no entró ninguna, las marcas se quedan para no tener que
   * marcarlas otra vez y probar otra vez. */
  var _editorAbriendo = false;

  function bibAnadirSeleccionAlEditor() {
    var EMUI = window.MDS && window.MDS.editorMusicalUI;
    if (!EMUI || !EMUI.importarVariasDesdeBiblioteca) {
      bibAviso(T("biblioteca.editorNoDisponible",
                 "El Editor musical no está disponible ahora mismo."), true);
      return;
    }
    if (_editorAbriendo) return;          /* ya está en marcha: no duplicar */
    if (!BIB.selMusica.length) return;

    var f = bibFuenteActiva();
    var M = bibMotores();
    var piezas = [];
    var sinPieza = 0, noUsable = 0;
    BIB.selMusica.forEach(function (clave) {
      var p = bibPiezaDeClave(clave);
      if (!p) { sinPieza++; return; }
      if (!M.B.puedeUsar(p)) { noUsable++; return; }
      piezas.push(p);
    });

    if (!piezas.length) {
      bibAviso(T("biblioteca.nadaParaEditor",
                 { sinPieza: sinPieza, noUsable: noUsable },
                 "Ninguna de las marcadas se puede añadir al editor"
                 + (sinPieza ? " ({sinPieza} ya no están en la fuente)" : "")
                 + (noUsable ? " ({noUsable} sin audio disponible)" : "") + "."),
               true);
      return;
    }

    _editorAbriendo = true;
    bibAviso(T("biblioteca.pasandoAlEditor", { n: piezas.length },
               "Pasando {n} canción(es) al Editor musical…"));

    EMUI.importarVariasDesdeBiblioteca(piezas, f).then(function (r) {
      _editorAbriendo = false;
      r = r || {};
      if (r.error === "SIN_VIA") {
        bibAviso(T("biblioteca.noPudoTraerAlEditor",
                   "No se pudo traer el audio de las piezas elegidas."), true);
        return;
      }
      /* Solo se vacía la selección si algo entró de verdad. */
      if (r.ok) {
        BIB.selMusica = [];
        biblioPintarInventario();
      }
      var msg = T("biblioteca.pasadasAlEditor", { n: r.ok || 0 },
                  "Añadidas al Editor musical: {n}.");
      var extra = 0;
      if ((r.fallos || []).length) {
        extra += (r.fallos || []).length;
        msg += " " + T("biblioteca.noPudieronTraerse", { n: (r.fallos || []).length },
                       "{n} no se pudieron traer.");
      }
      /* Las que no llegaron a tiempo se dicen aparte: son archivos que el
       * servidor no puede entregar (AIF sin comprimir por encima del tope de
       * 24 MB), y eso tiene arreglo distinto a un fallo de red. */
      if (r.agotadas) {
        msg += " " + T("biblioteca.tiempoAgotado", { n: r.agotadas },
                       "{n} tardaron demasiado y se saltaron (el servidor solo admite hasta 24 MB de audio).");
      }
      if (sinPieza) { extra += sinPieza;
        msg += " " + T("biblioteca.noEncontradas", { n: sinPieza },
                       "{n} ya no están en la fuente."); }
      if (noUsable) { extra += noUsable;
        msg += " " + T("biblioteca.sinAudio", { n: noUsable },
                       "{n} sin audio disponible."); }
      bibAviso(msg, !r.ok);
    }).catch(function (e) {
      _editorAbriendo = false;
      bibAviso(T("comun.error", { e: (e && e.message) || e },
                 "Error: " + ((e && e.message) || e)), true);
    });
  }

  /* Añade las piezas marcadas a Multipista. Sigue el patrón de
     `bibAnadirSeleccionAlEditor`: obtiene las piezas, las validas, y para
     cada una usa `bibAudioPieza` → `anyadirPista` + `anyadirClip` →
     `clip.buffer`. Multipista vive dentro del proyecto, así que también
     valida que hay uno activo. */
  function bibAnadirAMultipista() {
    var p = MDS.proyecto.actual;
    if (!p) {
      bibAviso(T("biblioteca.creaProyecto"), true);
      return;
    }
    var MP = window.MDS && MDS.multiplay;
    if (!MP || !MP.anyadirPista || !MP.anyadirClip) {
      bibAviso(T("biblioteca.multipistaNoDisponible",
                 "Multipista no está disponible ahora mismo."), true);
      return;
    }
    if (!BIB.selMusica.length) return;

    var M = bibMotores();
    var piezas = [];
    var sinPieza = 0, noUsable = 0;
    BIB.selMusica.forEach(function (clave) {
      var pieza = bibPiezaDeClave(clave);
      if (!pieza) { sinPieza++; return; }
      if (!M.B.puedeUsar(pieza)) { noUsable++; return; }
      piezas.push(pieza);
    });

    if (!piezas.length) {
      bibAviso(T("biblioteca.nadaParaMultipista",
                 { sinPieza: sinPieza, noUsable: noUsable },
                 "Ninguna de las marcadas se puede añadir a Multipista"
                 + (sinPieza ? " ({sinPieza} ya no están en la fuente)" : "")
                 + (noUsable ? " ({noUsable} sin audio disponible)" : "") + "."),
               true);
      return;
    }

    /* Sesión: Multipista siempre trabaja sobre una sesión. */
    if (!MP.sesionActual && typeof MP.iniciarSesion === "function") {
      try { MP.iniciarSesion(T("multiplay.tituloDefault", "Mi sesión")); }
      catch (e) { /* sin sesión no hay pista que poner */ }
    }
    if (!MP.sesionActual) {
      bibAviso(T("biblioteca.multipistaSinSesion",
                 "No hay una sesión abierta en Multipista."), true);
      return;
    }

    bibAviso(T("biblioteca.pasandoAMultipista", { n: piezas.length },
               "Pasando {n} canción(es) a Multipista…"));

    var cargadas = 0;
    var fallos = [];
    var promesas = piezas.map(function (pieza) {
      var tema = pieza.tema || pieza;
      var nombre = pieza.nombre || pieza.id_externo || "Pista";
      return bibAudioPieza(tema).then(function (buf) {
        var ctx = MDS.multiplayMotor.init();
        var idPistaLocal = null;
        return ctx.decodeAudioData(buf.slice(0)).then(function (decoded) {
          var idPista = MP.anyadirPista("", nombre, decoded.duration);
          if (!idPista) throw new Error("no se pudo crear la pista");
          idPistaLocal = idPista;
          var pista = MP.sesionActual.pistas.filter(function (p) {
            return p && p.id === idPista;
          })[0];
          if (!pista) throw new Error(T("app.sinPista", "no se encontró la pista"));
          /* Identidad estable del tema: la deduplicación de `cargarDelProyecto`
             compara `temaId`, así que sin esto la misma canción podría entrar
             dos veces desde la Biblioteca. */
          if (tema && tema.id) pista.temaId = tema.id;
          var idClip = MP.anyadirClip(idPista, "", nombre, decoded.duration, 0);
          if (!idClip) throw new Error("no se pudo añadir el clip");
          var clip = pista.clips.filter(function (c) { return c && c.id === idClip; })[0];
          if (!clip) throw new Error(T("app.sinClip", "no se encontró el clip"));
          clip.buffer = decoded;
          clip.fin = decoded.duration;
          clip.largoOriginal = decoded.duration;
          try { MP.seleccionarPista(idPista); } catch (e) {}
          try { if (typeof MP.actualizarPistasUI === "function") MP.actualizarPistasUI(); } catch (e) {}
          cargadas++;
          return idPista;
        }).catch(function (e) {
          /* Reversión acotada: se retira SOLO la pista abierta por este
             intento, igual que `multiplayAnadirFuentes` y `traerComoClip`. */
          if (idPistaLocal) { try { MP.eliminarPista(idPistaLocal); } catch (e2) {} }
          throw e;
        });
      }).catch(function (e) {
        fallos.push({ nombre: nombre, motivo: (e && e.message) || "ERROR" });
        return null;
      });
    });

    Promise.all(promesas).then(function () {
      var msg = T("biblioteca.pasadasAMultipista", { n: cargadas },
                  "Añadidas a Multipista: {n}.");
      if (fallos.length) {
        msg += " " + T("biblioteca.noPudieronTraerse", { n: fallos.length },
                       "{n} no se pudieron traer.");
      }
      if (sinPieza) msg += " " + T("biblioteca.noEncontradas", { n: sinPieza },
                                   "{n} ya no están en la fuente.");
      if (noUsable) msg += " " + T("biblioteca.sinAudio", { n: noUsable },
                                  "{n} sin audio disponible.");
      if (cargadas) { try { MP.guardarSilencioso(); } catch (e) {} }
      bibAviso(msg, !cargadas);
    }).catch(function (e) {
      bibAviso(T("comun.error", { e: (e && e.message) || e },
                 "Error: " + ((e && e.message) || e)), true);
    });
  }

  function bibAnadirSeleccionAMusica() {
    var p = MDS.proyecto.actual;
    if (!p) {
      bibAviso(T("biblioteca.creaProyecto"), true);
      return;
    }
    if (!BIB.selMusica.length) return;
    var f = bibFuenteActiva();
    var anadidas = 0, repetidas = 0, sinPieza = 0;
    BIB.selMusica.forEach(function (clave) {
      var pieza = bibPiezaDeClave(clave);
      if (!pieza) { sinPieza++; return; }
      if (biblioYaEsta(p, pieza.clave)) { repetidas++; return; }
      var antes = (p.musica.temas || []).length;
      biblioUsarEnProyecto(pieza, f);
      if ((p.musica.temas || []).length > antes) anadidas++;
    });
    BIB.selMusica = [];
    biblioPintarInventario();
    var msg = T("biblioteca.anadidasN", { n: anadidas }, "Añadidas a Música: {n}.");
    if (repetidas) {
      msg += " " + T("biblioteca.yaHabia", { n: repetidas },
        "{n} ya estaban en el proyecto.");
    }
    if (sinPieza) {
      msg += " " + T("biblioteca.noEncontradas", { n: sinPieza },
        "{n} ya no están en la fuente.");
    }
    bibAviso(msg, anadidas === 0 && repetidas === 0);
  }

  function biblioUsarEnProyecto(pieza, fuente) {
    var M = bibMotores();
    var p = MDS.proyecto.actual;
    if (!p) {
      bibAviso(T("biblioteca.creaProyecto"), true);
      return;
    }
    if (!M.B.puedeUsar(pieza)) return;
    if (biblioYaEsta(p, pieza.clave)) {
      bibAviso(T("biblioteca.yaEsta", "Esa pieza ya está en el proyecto."), false);
      return;
    }
    var ref = M.B.referencia(fuente, pieza);
    p.musica.temas.push({
      id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      nombre: pieza.nombre || pieza.id_externo,
      duracion: pieza.duracion === null ? null : pieza.duracion,
      /* Sin audio: el proyecto no lo tiene y no lo va a tener hasta que la
       * persona lo descargue por su cuenta. */
      datos: null,
      analisis: null,
      /* AQUÍ es donde la procedencia sobrevive a todo lo que venga después:
       * guardado, montaje, render y exportación. */
      origen: ref,
      solo_referencia: true
    });
    guardarLocal();
    refrescarTodo();
    bibAviso(T("biblioteca.usadaEnProyecto",
              "Referencia añadida al proyecto. El archivo de audio NO se ha descargado."),
            false);
  }

  function biblioYaEsta(p, clave) {
    return (p.musica.temas || []).some(function (t) {
      return t.origen && t.origen.id_externo &&
             (t.origen.fuente_id + ":" + t.origen.id_externo) === clave;
    });
  }

  /* ------------------------------------------------------------------
   * «Descargar música»
   *
   * Acción SEPARADA y EXPLÍCITA. Antes de descargar nada se enseña el aviso y
   * hacen falta dos botones: cancelar, o continuar.
   *
   * Al continuar, el navegador pide el archivo a la fuente y lo guarda en el
   * dispositivo de la persona. Ni la Raspberry ni el proyecto se quedan con el
   * audio.
   *
   * No hay ninguna descarga automática en toda la aplicación: ni al abrir la
   * pestaña, ni al consultar, ni al usar una canción en un proyecto.
   * ------------------------------------------------------------------ */
  var bibDescargaPendiente = null;

  /* Estado de la separación en la Biblioteca: un trabajo a la vez y una
     petición de cancelación (se atiende ENTRE bloques). */
  var biblioSepararEnCurso = false;
  var biblioSepararCancelada = false;
  /* Qué pestaña pidió la separación en marcha (para pintar el progreso
     también en su caja, no solo en la Biblioteca). */
  var bibSepararDestino = "biblioteca";
  /* Nombre del audio de origen («Canción.mp3», el tema, la pista…), para
     rotular las fuentes separadas («Canción — Voz», «Canción —
     Instrumental») cuando aterrizan como temas de Música. */
  var bibSepararNombreBase = "";

  /* El botón de cancelar llama a esto (inline en el HTML del progreso). */
  window.biblioSepararCancelar = function () {
    biblioSepararCancelada = true;
  };

  /* Texto del aviso de progreso, a partir de lo que informa el motor.
   * `info`: info del motor. Devuelve null cuando el motor no pinta nada
   * (el resultado lo pintan los avisos finales).
   * Fases nuevas (progreso real de la preparación del modelo): fase
   * "modelo" con `etapa`, y las fases "inferencia"/"exportando" que
   * traducen el progreso interno de la librería dentro de cada bloque. */
  function bibSepararPorcentaje(info) {
    if (info && typeof info.pct === "number") {
      if (isFinite(info.pct) && info.pct >= 0 && info.pct <= 100) {
        return info.pct;
      }
    }
    return null;
  }

  /* ¿La descarga sabe cuántos MB son en total? Si el servidor no manda
     Content-Length, la barra es indeterminada y se dice clarito. */
  function bibSepararEstadoDescarga(info) {
    if (!info || info.fase !== "modelo") return null;
    var etapa = info.etapa;
    if (etapa === "preparando") {
      return T("biblioteca.separacionModeloPreparando",
               "Comprobando si el modelo de separación ya está en la caché " +
               "del navegador…");
    }
    if (etapa === "cache") {
      return T("biblioteca.separacionModeloCache",
        "El modelo ya está en la caché de este dispositivo: se reutiliza " +
        "sin descargar nada (por eso la preparación es más rápida esta " +
        "vez). El audio se procesa localmente.");
    }
    if (etapa === "descarga") {
      var rec = (info.recibido && isFinite(info.recibido))
        ? (info.recibido / 1048576) : null;
      var recTxt = (rec === null) ? "0" : rec.toFixed(1);
      if (info.total && isFinite(info.total)) {
        /* Barra REAL: bytes reales / bytes reales del Content-Length. */
        var pct = bibSepararPorcentaje(info);
        return T("biblioteca.separacionModeloDescarga",
          { rec: recTxt, tot: (info.total / 1048576).toFixed(1),
            p: (pct === null) ? 0 : pct.toFixed(0) },
          "Descargando el modelo de separación: {rec} de {tot} MB ({p}%). " +
          "Descarga de una sola vez; el modelo queda en caché para las " +
          "próximas veces.");
      }
      /* El servidor no informa del tamaño: barra indeterminada, NADA de
         porcentaje inventado. */
      return T("biblioteca.separacionModeloDescargaIndet",
        { rec: recTxt },
        "Descargando el modelo de separación: {rec} MB recibidos hasta " +
        "ahora. El servidor no informa del tamaño total: la descarga " +
        "sigue avanzando. Es de una sola vez y queda en caché.");
    }
    if (etapa === "cache-invalida") {
      return T("biblioteca.separacionModeloInvalida",
        "Los datos guardados en caché no pasaron la comprobación de " +
        "integridad (el navegador había dado trozos en desorden). No se " +
        "han guardado: se descarga de nuevo por un camino fiable, sin " +
        "barra de progreso.");
    }
    if (etapa === "descarga-invalida") {
      return T("biblioteca.separacionModeloInvalida2",
        "Los datos recibidos de la descarga no han pasado la comprobación " +
        "de integridad (el navegador ha dado trozos en desorden). No se " +
        "han guardado: el motor repetirá la descarga por su propio camino, " +
        "sin barra de progreso.");
    }
    if (etapa === "cacheando") {
      return T("biblioteca.separacionModeloCacheando",
        "Descarga completa. Guardando el modelo en la caché del navegador " +
        "para las próximas veces…");
    }
    if (etapa === "listo") {
      if (info.memoria) {
        return T("biblioteca.separacionModeloMemoria",
          "Modelo descargado. El navegador no ha permitido guardarlo en " +
          "caché, así que se mantiene en memoria mientras esta pestaña " +
          "siga abierta (no se descargará otra vez en esta sesión).");
      }
      return T("biblioteca.separacionModeloListo",
        "Modelo preparado (ya está en caché). Comenzando la separación…");
    }
    return null;
  }

  function bibSepararTexto(info) {
    if (!info || info.fase === "fin") return null;
    if (info.fase === "modelo") {
      return bibSepararEstadoDescarga(info);
    }
    if (info.fase === "inferencia" || info.fase === "exportando") {
      /* Progreso interno del bloque en vuelo (trozos del motor). */
      return T("biblioteca.separacionProgresoBloque",
        { k: info.k, n: info.n,
          j: (info.hecho || 0), m: info.total || 1 },
        "Separando bloque {k} de {n}: paso {j} de {m} dentro del bloque…");
    }
    if (info.fase === "cancelando") {
      return T("biblioteca.separacionCancelando",
        "Cancelando… se abandona entre bloque y bloque (no quedan pistas " +
        "parciales).");
    } else if (info.total > 1) {
      return T("biblioteca.separacionProgreso",
        { k: info.hecho, n: info.total, t: info.segHecho.toFixed(0),
          s: info.segTotal.toFixed(0) },
        "Separando voz e instrumentos: bloque {k} de {n} ({t} s de {s} s de " +
        "canción). El modelo se carga una sola vez; cada bloque tira solo. " +
        "Puedes cancelar en cualquier momento.");
    }
    return T("biblioteca.separacionBloqueUnico",
      "Separando fuentes… el modelo se carga una sola vez. " +
      "Este audio cabe en un solo bloque.");
  }

  /* Piezas de aviso por PESTAÑA. La Biblioteca mantiene SIEMPRE su caja
   * (si el usuario cambia de pestaña en medio de la separación, ahí sigue
   * el progreso y el botón de cancelar) y cada origen añade la suya:
   * Música → estado-analisis; Multipista → multiplay-aviso;
   * Editor musical → em-aviso (la barra de estado del editor). */
  function bibSepararCajas(destino) {
    var cajas = [$("biblioteca-avisos-detalle")];
    if (destino === "musica") cajas.push($("estado-analisis"));
    else if (destino === "multipista") cajas.push($("multiplay-aviso"));
    else if (destino === "editor") cajas.push($("em-aviso"));
    return cajas;
  }

  /* Pinta el PROGRESO en la biblioteca y en la pestaña que pidió la
     separación. El botón de cancelar funciona desde cualquiera de las dos:
     marca la MISMA bandera `biblioSepararCancelada`, que es la única que el
     motor consulta entre bloque y bloque. */
  /* Barra de progreso REAL (arriba) o indeterminada, para la fase de
     descarga del modelo y para el progreso interno de cada bloque. Si no
     hay porcentaje conocido, NO se inventa: la barra es indeterminada y
     el texto lo dice. */
  function bibSepararBarra(info, pct) {
    var mostrar = (info.fase === "modelo" &&
                   (info.etapa === "descarga" || info.etapa === "cacheando"))
                  || info.fase === "inferencia"
                  || info.fase === "exportando";
    if (!mostrar) return "";
    if (pct === null || !isFinite(pct)) {
      return '<div class="sep-progreso sep-progreso-indet">' +
             '<div class="sep-relleno"></div></div>';
    }
    return '<div class="sep-progreso" role="progressbar"' +
           ' aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
           Math.round(pct) + '"><div class="sep-relleno" style="width:' +
           Math.max(0, Math.min(100, pct)).toFixed(1) + '%"></div></div>';
  }

  function bibSepararProgresoEn(destino, info) {
    var texto = bibSepararTexto(info);
    if (texto === null) return;
    var pct = bibSepararPorcentaje(info);
    var html =
      '<p class="ayuda">' + esc(texto) +
      (info.fase !== "cancelando"
        ? ' <button type="button" class="mini" ' +
          'onclick="window.biblioSepararCancelar()">' +
          esc(T("biblioteca.separacionCancelar", "Cancelar separación")) +
          "</button>"
        : "") +
      "</p>" + bibSepararBarra(info, pct);
    bibSepararCajas(destino).forEach(function (c) {
      if (c) c.innerHTML = html;
    });
  }

  /* Aviso (estado final o error) por pestaña. En la Biblioteca por bibAviso
   * (con su autolimpieza de porque el aviso es un estado); en las demás el
   * texto ocupa la línea de estado del panel correspondiente. */
  function bibSepararAvisoEn(destino, texto, esError) {
    if (destino === "biblioteca") {
      bibAviso(texto, esError);
      return;
    }
    var html = '<p class="' + (esError ? "aviso" : "ayuda") + '">' +
               esc(texto) + "</p>";
    var caja = null;
    if (destino === "musica") caja = $("estado-analisis");
    else if (destino === "multipista") caja = $("multiplay-aviso");
    else if (destino === "editor") caja = $("em-aviso");
    if (caja) caja.innerHTML = html;
    bibAviso(texto, esError);
  }

  function biblioSeparar(pieza, fuente) {
    var S = window.MDS && window.MDS.motores && window.MDS.motores.separacion;
    if (!S) {
      bibAviso(T("biblioteca.separacionNoDisponible",
        "El motor de separación no está disponible en esta instalación."), true);
      return;
    }
    /* Obtener el audio de la pieza (mismo camino que «Añadir al editor»). */
    if (typeof window.bibAudioParaEditor !== "function") {
      bibAviso(T("biblioteca.separacionSinAudio",
        "No se puede obtener el audio de esta pieza."), true);
      return;
    }
    window.bibAudioParaEditor(pieza, fuente).then(function (ab) {
      if (!ab) throw new Error(T("biblioteca.separacionSinAudio", "No se pudo obtener el audio."));
      return bibSepararEjecutar(ab, "biblioteca",
                                (pieza && pieza.nombre) || "");
    }).catch(function (e) {
      bibAviso(T("biblioteca.separacionError",
        { msg: (e && e.message) || e },
        "No se ha podido separar: {msg}."), true);
    });
  }

  /* Audio de un tema del proyecto o de «Mis músicas»: bibAudioTema cubre
     los caminos habituales (bytes del tema, referencia, análisis); para
     los registros de «Mis músicas» SIN proyecto el audio se saca directo
     de IndexedDB por su id. */
  function bibTemaAudioAB(tema) {
    if (bibAudioLocal(tema)) return window.bibAudioTema(tema);
    return MDS.proyecto.audio.obtener(tema.id).then(function (blob) {
      if (!blob) {
        throw new Error(T("biblioteca.separacionSinAudio",
          "No se pudo obtener el audio."));
      }
      if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () { res(fr.result); };
        fr.onerror = function () { rej(fr.error || new Error("sin FileReader")); };
        fr.readAsArrayBuffer(blob);
      });
    });
  }

  /* Separación de un TEMA ya guardado en el proyecto (los de «Mis músicas»
     y de Música). Mismo motor, camino de audio local/referencia.
     `destino`: pestaña desde la que se pidió, para pintar avisos también
     allí (Música usa estado-analisis). */
  function biblioSepararTema(tema, destino) {
    destino = destino || "biblioteca";
    var S = window.MDS && window.MDS.motores && window.MDS.motores.separacion;
    if (!S) {
      bibSepararAvisoEn(destino, T("biblioteca.separacionNoDisponible",
        "El motor de separación no está disponible en esta instalación."), true);
      return;
    }
    bibTemaAudioAB(tema).then(function (ab) {
      if (!ab) throw new Error(T("biblioteca.separacionSinAudio", "No se pudo obtener el audio."));
      return bibSepararEjecutar(ab, destino, (tema && tema.nombre) || "");
    }).catch(function (e) {
      bibSepararAvisoEn(destino, T("biblioteca.separacionError",
        { msg: (e && e.message) || e },
        "No se ha podido separar: {msg}."), true);
    });
  }

  /* Trabajo en común de la separación: que no se solapen dos trabajos,
     pregunta del modelo (una vez), motor por bloques con progreso y
     cancelación, y transferencia al Editor musical. `destino` indica desde
     qué pestaña se pidió ("biblioteca", "musica", "multipista" o "editor")
     para pintar el progreso también en su sitio; la transferencia final
     SIEMPRE acaba en el Editor musical, y en Multipista además se añaden
     las dos fuentes como pistas de la sesión. */
  function bibSepararEjecutar(ab, destino, nombreBase) {
    destino = destino || "biblioteca";
    var S = window.MDS.motores.separacion;
    var estadoMotor = S.estado();
    if (!estadoMotor.disponible) {
      bibSepararAvisoEn(destino, T("biblioteca.separacionSinMotor",
        "No hay motor de separación disponible."), true);
      return;
    }
    if (biblioSepararEnCurso || S.estaEnCurso()) {
      bibSepararAvisoEn(destino, T("biblioteca.separacionYaEnCurso",
        "Ya hay una separación en curso. Cancela ese trabajo o espera a que " +
        "termine antes de empezar otra."), true);
      return;
    }
    /* Cerrojo tomado SINCRÓNICAMENTE aquí y no dentro de `separarAhora`.
       Entre el toque y el `confirm()` hay consultas asíncronas (estado del
       modelo y de la GPU); dos toques seguidos llegaban los dos a
       `separarAhora` antes de que ninguno hubiera marcado nada, y se
       lanzaban DOS carreras a la vez. Con el modelo en el iPhone eso agota
       la memoria y el navegador mata la página: era el «refresco» que
       parecía reiniciar la aplicación y perdía el proyecto. Si el usuario
       cancela el diálogo, el cerrojo se suelta ahí mismo. */
    biblioSepararEnCurso = true;
    biblioSepararCancelada = false;
    bibSepararDestino = destino;
    bibSepararNombreBase = String(nombreBase || "");
    /* Aviso de descarga (primera vez): el modelo se descarga una sola vez.
       Si ya está en caché se avisa ANTES de confirmar: así el usuario
       entiende por qué esta vez la preparación es rápida y no hay nueva
       descarga. estadoModelo() SOLO consulta: no descarga nada por
       adelantado. */
    var avisoDescarga = T("biblioteca.separacionAvisoDescarga",
      "Para separar voz e instrumentos se descargará un modelo de IA de " +
      "aproximadamente 53 MB en este dispositivo. La descarga se realiza una " +
      "sola vez y el modelo se reutiliza en posteriores usos. La canción se " +
      "procesa localmente y no se envía a ningún servidor. ¿Continuar?");
    var avisoCache = T("biblioteca.separacionAvisoDescargaCache",
      "El modelo de separación ya está descargado en la caché de este " +
      "dispositivo (la primera vez fueron unos 53 MB) y no se descargará de " +
      "nuevo: la preparación será rápida. La canción se procesa " +
      "localmente y no se envía a ningún servidor. ¿Continuar?");
    function separarAhora(texto) {
      /* Decisión 7: cuadro en pantalla con el texto entero (es largo y la
         ventana del navegador lo cortaba) y casilla «no volver a preguntar»:
         la descarga del modelo de 53 MB se hace una sola vez. */
      var yaDicho = false;
      try { yaDicho = localStorage.getItem("mds.separacion_no_preguntar") === "1"; } catch (e) {}
      var arrancar = function () {
        bibSepararAvisoEn(destino, T("biblioteca.separacionEnCurso",
          "Separando fuentes…"), false);
        S.separarLargo((typeof ab.slice === "function") ? ab.slice(0) : ab, {
          alProgreso: function (info) { bibSepararProgresoEn(bibSepararDestino, info); },
          debeCancelar: function () { return biblioSepararCancelada; }
        }).then(function (fuentes) {
        if (!fuentes || !fuentes.length) {
          bibSepararAvisoEn(destino, T("biblioteca.separacionSinFuentes",
            "El motor no devolvió fuentes separadas."), true);
          return;
        }
        /* Mostrar resultado y transferir a los destinos elegidos. */
        bibSepararAvisoEn(destino, T("biblioteca.separacionHecha",
          "Separación completada: " + fuentes.length + " fuente(s). " +
          "Nota: «Voz» es la voz principal; «Instrumental» incluye los coros " +
          "y el acompañamiento."), false);
        /* Tramos donde el modelo no distinguió voz/música: aviso visible. */
        var tramos = fuentes.__tramosReconstruidos || [];
        if (tramos.length) {
          var rangoTramos = tramos.map(function (t) {
            return t.desde + "–" + t.hasta + " s";
          }).join(", ");
          bibAviso(T("biblioteca.separacionTramoAviso",
            { r: rangoTramos },
            "Nota: en el tramo {r} el modelo no distingue voz de música; " +
            "la voz allí queda mínima y el instrumental lleva toda la " +
            "música."), false);
        }
        /* Diagnóstico HONESTO de la reconstrucción: duración, cola, no
           finitos y clipping. Si está limpio no se molesta; si aparece, se
           dice en vez de esconderlo. */
        var diag = fuentes.__diagnostico;
        if (diag) {
          var problemas = [];
          if (diag.noFinitos) {
            problemas.push(T("biblioteca.separacionDiagNoFinitos",
              { n: diag.noFinitos },
              "{n} muestra(s) no finitas"));
          }
          if (diag.clipping) {
            problemas.push(T("biblioteca.separacionDiagClipping",
              { n: diag.clipping },
              "{n} muestra(s) con clipping"));
          }
          var diferencias = (diag.duracionSalida || []).filter(function (d) {
            return Math.abs(d.diferenciaMuestras || 0) > 1;
          });
          if (diferencias.length) {
            problemas.push(T("biblioteca.separacionDiagDuracion",
              { d: diferencias.map(function (d) {
                      return d.nombre + " (" + d.diferenciaMuestras + ")";
                    }).join(", ") },
              "duración distinta a la original: {d}"));
          }
          if (problemas.length) {
            bibAviso(T("biblioteca.separacionDiagnostico",
              { d: problemas.join("; ") },
              "Aviso técnico de separación: {d}."), true);
          }
        }
        /* Transferir cada fuente al Editor musical (destino por defecto). */
        var EMUI = window.MDS && window.MDS.editorMusicalUI;
        if (EMUI) {
          var promesas = fuentes.map(function (fu) {
            if (fu.buffer) return EMUI.anadirBufferAEditor(fu.buffer, fu.nombre || "fuente", "separacion");
            return Promise.resolve(null);
          });
          Promise.all(promesas).then(function () {
            bibAviso(T("biblioteca.separacionEnviadaEditor",
              "Fuentes enviadas al Editor musical."), false);
            /* Multipista: además, las dos fuentes entran en la sesión como
               pistas nuevas (voz e instrumental), con su buffer REAL. */
            if (destino === "multipista") {
              try {
                var resMP = multiplayAnadirFuentes(fuentes);
                var cajaMp = $("multiplay-aviso");
                if (cajaMp && resMP && resMP.añadidas > 0) {
                  /* Se dice CUÁNTAS entraron de verdad, no «dos» por costumbre:
                     el motor puede devolver una sola fuente, o fallar alguna. */
                  cajaMp.innerHTML = '<p class="ayuda">' + esc(T(
                    "multiplay.separadasEnSesion",
                    { n: resMP.añadidas },
                    "Separación añadida a la sesión multipista como {n} " +
                    "pista(s) nueva(s): voz e instrumental.")) + "</p>";
                } else if (cajaMp) {
                  /* Si no entró ninguna, no se anuncia nada que no haya
                     pasado: sería inventarse el resultado. */
                  cajaMp.innerHTML = '<p class="ayuda">' + esc(T(
                    "multiplay.separadasSinPistas",
                    "No se pudo añadir ninguna pista a la sesión multipista.")) + "</p>";
                }
                if (resMP && resMP.fallidos.length) {
                  /* Lo que falló se nombra, sin tapar lo que sí entró. */
                  bibAviso(T("multiplay.separadasParciales",
                    { n: resMP.fallidos.length },
                    "{n} fuente(s) de la separación no se pudieron añadir " +
                    "a la sesión multipista."), true);
                }
              } catch (eMp) {
                bibAviso(T("biblioteca.errorMultipista",
                  { e: (eMp && eMp.message) || eMp },
                  "Error al añadir a Multipista: {e}"), true);
              }
            }
            /* Música: las dos fuentes entran como TEMAS del proyecto, que es
               el área donde esta pestaña las puede tratar (montaje,
               análisis, exportación). El original se conserva tal cual. */
            if (destino === "musica") {
              musicaAnadirFuentes(fuentes, bibSepararNombreBase).then(
                function (n) {
                  if (!n) return;
                  bibSepararAvisoEn(destino, T(
                    "musica.separadasAnadidas",
                    { n: n },
                    "Separación añadida a Música como {n} tema(s): «… Voz» y " +
                    "«… Instrumental». El original se conserva."), false);
                }, function (eM) {
                  bibAviso(T("biblioteca.separacionError",
                    { msg: (eM && eM.message) || eM },
                    "No se ha podido separar: {msg}."), true);
                });
            }
          }).catch(function (e) {
            bibAviso(T("biblioteca.separacionError",
              "Error al transferir: " + ((e && e.message) || e)), true);
          });
        } else {
          bibAviso(T("biblioteca.separacionSinEditor",
            "Editor musical no disponible; las fuentes no se han transferido."), true);
        }
      }).catch(function (e) {
        var msg = (e && e.message) || String(e);
        if (msg === "Separación cancelada." || biblioSepararCancelada) {
          /* Cancelado: NINGUNA pista parcial se presenta como resultado. */
          bibSepararAvisoEn(destino, T("biblioteca.separacionCanceladaEnCurso",
            "Separación cancelada. No se ha transferido ninguna pista " +
            "parcial."), true);
        } else {
          bibSepararAvisoEn(destino, T("biblioteca.separacionError",
            { msg: msg }, "No se ha podido separar: {msg}."), true);
        }
      }).then(function () {
          biblioSepararEnCurso = false;
        });
      };
      /* Si ya se dijo antes (casilla «no volver a preguntar»), se arranca
         directamente; si no, se muestra el cuadro con la casilla. */
      if (yaDicho) { arrancar(); return; }
      if (!window.MDS || !window.MDS.confirmar) {
        if (!confirm(texto)) {
          biblioSepararEnCurso = false;
          bibSepararAvisoEn(destino, T("biblioteca.separacionCancelada",
            "Cancelado."), false);
        } else { arrancar(); }
        return;
      }
      var casilla = document.createElement("label");
      casilla.style.cssText = "display:block;margin:10px 0;font-size:13px";
      var check = document.createElement("input");
      check.type = "checkbox";
      casilla.appendChild(check);
      casilla.appendChild(document.createTextNode(
        T("biblioteca.separacionNoVolver",
          "No volver a preguntar (el modelo ya está descargado)")));
      var caja = document.getElementById("mds-confirmar");
      if (caja) caja.appendChild(casilla);
      window.MDS.confirmar({
        titulo: T("biblioteca.separacionTitulo",
          "Separar voz e instrumentos"),
        lineas: [texto],
        aceptar: T("comun.continuar", "Continuar"),
        cancelar: T("comun.cancelar", "Cancelar"),
        alAceptar: function () {
          try {
            if (check.checked) {
              localStorage.setItem("mds.separacion_no_preguntar", "1");
            } else {
              localStorage.removeItem("mds.separacion_no_preguntar");
            }
          } catch (e) {}
          arrancar();
        },
        /* Cancelar suelta el cerrojo. Sin esto, quien cancelaba el cuadro no
           podía volver a separar hasta recargar la página: `biblioSepararEnCurso`
           se quedaba en true y el diálogo de separación no se abría nunca más.
           El respaldo nativo de arriba sí lo hacía; el cuadro propio no. */
        alCancelar: function () {
          biblioSepararEnCurso = false;
          bibSepararAvisoEn(destino, T("biblioteca.separacionCancelada",
            "Cancelado."), false);
        }
      });
    }
    var consulta = (typeof S.estadoModelo === "function")
      ? S.estadoModelo() : null;
    /* Nota HONESTA de aceleración en el propio diálogo: si el navegador
       ofrece WebGPU la inferencia va por GPU (mucho más rápida); si no,
       va por CPU en un hilo y el usuario debe saberlo ANTES de aceptar
       (~2-3 min por cada 10 s de canción, medido). si el motor no expone
       el estado (versión antigua), no se añade nada: no se inventa. */
    var consultaAcc = (typeof S.estadoAceleracion === "function")
      ? S.estadoAceleracion() : Promise.resolve(null);
    Promise.resolve(consultaAcc).then(function (acc) {
      var notaAcc = "";
      if (acc && typeof acc.gpu === "boolean") {
        notaAcc = acc.gpu
          ? " " + T("biblioteca.separacionAvisoGpu",
              "Tu navegador dispone de aceleración GPU (WebGPU): la " +
              "inferencia de separación será considerablemente más rápida.")
          : " " + T("biblioteca.separacionAvisoCpu",
              "Este navegador no ofrece WebGPU: la separación usará la CPU " +
              "y puede tardar entre 2 y 3 minutos por cada 10 segundos de " +
              "canción. Con un navegador con WebGPU (por ejemplo, un " +
              "navegador o Safari reciente) sería mucho más rápido.");
      }
      if (consulta && typeof consulta.then === "function") {
        consulta.then(function (em) {
          separarAhora(((em && em.enCache) ? avisoCache : avisoDescarga) +
                       notaAcc);
        }, function () {
          separarAhora(avisoDescarga + notaAcc);
        });
      } else {
        separarAhora(avisoDescarga + notaAcc);
      }
    }, function () {
      /* Si la consulta de aceleración falla, el trabajo no llega a empezar:
         hay que soltar el cerrojo. Sin esto quedaba tomado para siempre y
         la siguiente separación decía «ya hay una en curso». */
      biblioSepararEnCurso = false;
      bibSepararAvisoEn(destino, T("biblioteca.separacionError",
        { msg: "no se pudo consultar el estado del navegador" },
        "No se ha podido separar: {msg}."), true);
    });
  }


  /* ------------------------------------------------------------------
   * Separación desde las demás pestañas
   *
   * Destinos: Multipista (botón de su panel) y Editor musical (menú
   * Archivo). Ambos piden separar el audio de una pista ya cargada:
   * aquí está el buscador de esa pista, la transferencia de fuentes a
   * una sesión multipista y el punto de entrada por AudioBuffer que
   * ambas pestañas usan.
   * ------------------------------------------------------------------ */

  /* Pista con audio sobre la que opera el botón de Multipista: la del clip
     seleccionado; si no, la pista seleccionada (o la última pulsada, que
     queda `seleccionada`); si tampoco, la última del panel a la que haya
     buffer. Cuando el usuario veía el panel vacío el botón no inventaba
     trabajo: avisaba y seguía igual. */
  function multiplayBufferActivo() {
    var M = window.MDS && window.MDS.multiplay;
    if (!M || !M.sesionActual) return null;
    var s = M.sesionActual;
    var hay = function (p) {
      var clips = p.clips || [];
      for (var j = clips.length - 1; j >= 0; j--) {
        if (clips[j].buffer) {
          return { buffer: clips[j].buffer, nombre: p.nombre || "Pista" };
        }
      }
      return null;
    };
    var cand = null, i, pistas = s.pistas || [];
    if (M.clipSeleccionado != null) {
      for (i = 0; i < pistas.length && !cand; i++) {
        var clips = pistas[i].clips || [];
        for (var j = 0; j < clips.length; j++) {
          if (clips[j].id === M.clipSeleccionado && clips[j].buffer) {
            cand = { buffer: clips[j].buffer,
                     nombre: pistas[i].nombre || "Pista" };
            break;
          }
        }
      }
    }
    for (i = 0; i < pistas.length && !cand; i++) {
      if (pistas[i].seleccionada) cand = hay(pistas[i]);
    }
    for (i = pistas.length - 1; i >= 0 && !cand; i--) cand = hay(pistas[i]);
    return cand;
  }

  /* Separación pedida DESDE Multipista. Se pinta en multiplay-aviso y el
     resultado (al final) entra en la sesión como dos pistas nuevas. */
  function multiplaySepararActiva() {
    var cand = multiplayBufferActivo();
    var cajaMp = $("multiplay-aviso");
    if (!cand) {
      bibSepararAvisoEn("multipista",
        T("biblioteca.separacionSinPistaActiva",
          "Elige una pista con audio: pulsa su forma de onda o su nombre y " +
          "vuelve a separar."), true);
      clearTimeout(multiplaySepararActiva._t);
      multiplaySepararActiva._t = setTimeout(function () {
        if (cajaMp && cajaMp.textContent.indexOf(
              T("biblioteca.separacionSinPistaActiva", "").slice(0, 12)) >= 0) {
          cajaMp.textContent = "";
        }
      }, 8000);
      return;
    }
    bibSepararEjecutar(cand.buffer, "multipista");
  }

  /* Transferencia de las fuentes separadas a la sesión multipista: cada
     fuente abre SU pista (como los importes, como en Audacity) con un clip
     que ocupa todo el buffer. El buffer es REAL (no se re-decodifica):
     mismo objeto que el motor entregó. Devuelve {añadidas, fallidos}: cuántas
     fuentes entraron de verdad y los nombres de las que no, para que quien
     avise no tenga que inventarse el resultado. */
  function multiplayAnadirFuentes(fuentes) {
    var M = window.MDS && window.MDS.multiplay;
    if (!M) return { añadidas: 0, fallidos: [] };
    if (!M.sesionActual) {
      var campo = document.getElementById("multiplay-titulo");
      M.iniciarSesion((campo && campo.value.trim()) ||
                      T("multiplay.sesionPorDefecto", "Sesión multipista"));
    }
    /* Cada fuente es una operación completa: pista + clip + buffer. Se cuenta
       lo que de verdad entró y lo que falló, sin ocultar ninguna de las dos
       cosas. */
    var añadidas = 0;
    var fallidos = [];
    fuentes.forEach(function (fu) {
      var nombre = (fu && fu.nombre) || T("multiplay.pieza", "Pieza");
      if (!fu || !fu.buffer) { fallidos.push(nombre); return; }
      var pid = M.anyadirPista("", nombre, fu.buffer.duration);
      if (!pid) { fallidos.push(nombre); return; }
      var cid = M.anyadirClip(pid, "", nombre, fu.buffer.duration, 0);
      var pista = M.sesionActual.pistas.find(function (p) {
        return p.id === pid;
      });
      var clip = (pista && cid) ? pista.clips.find(function (c) {
        return c.id === cid;
      }) : null;
      if (clip) {
        clip.buffer = fu.buffer;
        clip.fin = fu.buffer.duration;
        clip.largoOriginal = fu.buffer.duration;
        añadidas += 1;
      } else {
        /* Reversión: se retira SOLO la pista que acaba de abrir esta
           operación, no las que ya había en la sesión. Quedarse con una pista
           vacía engaña —se ve en la sesión y no suena—, y eso era lo que
           pasaba: se creaba la pista, fallaba el clip y allí se quedaba. Es el
           mismo criterio que ya aplica `traerComoClip`. */
        M.eliminarPista(pid);
        fallidos.push(nombre);
      }
    });
    M.actualizarPistasUI();
    if (añadidas) { try { M.guardarSilencioso(); } catch (e) {} }
    return { añadidas: añadidas, fallidos: fallidos };
  }

  /* Aterriza las fuentes separadas como TEMAS del proyecto de Música.
   *
   * Antes la separación pedida desde Música solo acababa en el Editor
   * musical: en Música no aparecía nada, y allí no había nada que tratar.
   * Cada fuente se codifica a WAV (mismo encoder que la exportación), se
   * guarda en el almacén de audio del proyecto y se registra como tema
   * «<Origen> — Voz» / «<Origen> — Instrumental».
   *
   * El original NO se toca. Y para que repetir la operación no acumule
   * copias, si ya existe un tema con ese mismo nombre y una duración
   * coherente se REUTILIZA (se sustituye su audio) en lugar de añadir otro.
   * Devuelve una promesa con el nº de temas escritos. */
  function musicaAnadirFuentes(fuentes, nombreBase) {
    var p = MDS.proyecto.actual;
    var EX = MDS.motores && MDS.motores.exportacion;
    var codificar = (EX && typeof EX.audioBufferAWav === "function")
      ? EX.audioBufferAWav : null;
    if (!codificar) return Promise.resolve(0);
    var base = String(nombreBase || "").replace(/\.[^.]+$/, "");
    var escritos = 0;
    var trabajos = [];
    (fuentes || []).forEach(function (fu) {
      if (!fu || !fu.buffer) return;
      var dur = fu.buffer.duration;
      var nombre = (base ? base + " — " : "") + (fu.nombre || "Fuente");
      /* Duplicados: mismo rótulo y duración casi idéntica ⇒ es el mismo
         resultado de una separación anterior. Se reutiliza su id, con o sin
         proyecto abierto. OJO: un registro de «Mis músicas» NO es un tema del
         proyecto abierto; si solo existe allí, hay que darlo de alta en Música
         para que aparezca en la lista. */
      var existenteProyecto = p ? (p.musica.temas || []).filter(function (t) {
        return t && t.nombre === nombre &&
               Math.abs((t.duracion || 0) - dur) < 0.5;
      })[0] : null;
      var existente = existenteProyecto;
      if (!existente) {
        existente = (MDS.mias.listar() || []).filter(function (r) {
          return r && r.nombre === nombre &&
                 r.duracion != null && Math.abs(r.duracion - dur) < 0.5;
        })[0];
      }
      var tid = existente ? existente.id
        : "t" + Date.now().toString(36) +
          Math.random().toString(36).slice(2, 6);
      var blob;
      try {
        blob = new Blob([codificar(fu.buffer)], { type: "audio/wav" });
      } catch (eW) {
        return; /* sin WAV no hay tema: no se inventa un registro vacío */
      }
      trabajos.push(MDS.proyecto.audio.guardar(tid, blob).then(function () {
        if (p) {
          if (existenteProyecto) {
            existenteProyecto.duracion = dur;
            existenteProyecto.analisis = null;
            existenteProyecto.datos = null;
          } else {
            p.musica.temas = p.musica.temas || [];
            p.musica.temas.push({
              id: tid, nombre: nombre, duracion: dur,
              analisis: null, datos: null
            });
          }
        }
        /* Sin proyecto también tiene que aparecer: «Mis músicas» es la
           lista que Música pinta en ese caso. `registrar` actualiza si el
           id ya estaba, así que repetir no duplica. */
        MDS.mias.registrar({ id: tid, nombre: nombre, duracion: dur });
        /* Música nueva: sin limpiar la caché se seguiría oyendo (y
           exportando) el audio de la canción anterior. */
        if (MDS.motores.exportacion) MDS.motores.exportacion.limpiarCache();
        escritos += 1;
      }));
    });
    return Promise.all(trabajos).then(function () {
      if (!escritos) return 0;
      pintarTemas();
      biblioPintarMias();
      if (p) { recalcularModo(); guardarLocal(); }
      refrescarTodo();
      return escritos;
    });
  }

  /* Punto de entrada público por AudioBuffer para las pestañas que ya
     tienen el audio decodificado (Editor musical, Multipista). `destino`
     define dónde se pinta el progreso; la transferencia acaba en el
     Editor musical, y en multipista además como pistas de la sesión. */
  window.biblioSepararBuffer = function (buffer, nombre, destino) {
    if (!buffer || typeof buffer.getChannelData !== "function") return "sin audio";
    bibSepararEjecutar(buffer, destino || "editor", nombre || "");
    return "ok";
  };

  function biblioPedirDescarga(pieza, fuente) {
    var M = bibMotores();
    var ad = M.F.ADAPTADORES[fuente.tipo];
    /* La URL se pide con la pieza: un manifiesto puede traer el audio
     * enlazado en cada entrada, y entonces la descarga es ese mismo enlace. */
    var url = (ad && ad.urlDescarga) ? ad.urlDescarga(fuente, pieza.id_externo, pieza) : "";
    if (!url) {
      bibAviso(T("biblioteca.noSePuedeDescargar",
                 "Esta fuente no ofrece descarga directa. Abre la pieza en la fuente y añádela desde tu dispositivo."), true);
      return;
    }
    bibDescargaPendiente = { pieza: pieza, fuente: fuente };
    var caja = $("biblio-aviso-descarga");
    var cont = $("biblio-aviso-contenido");
    if (cont) {
      cont.innerHTML =
        '<h3>' + esc(T("biblioteca.avisoDescarga", "Aviso sobre contenido procedente de fuentes externas")) + "</h3>" +
        '<p>' + esc(T("biblioteca.avisoDescargaEntradilla",
                       "Esta pieza musical procede de una fuente externa a SkateDS.")) + "</p>" +
        '<p>' + esc(T("biblioteca.avisoDescargaCuerpo1",
                       "SkateDS no administra, controla ni verifica dicha fuente y no puede garantizar la disponibilidad, titularidad, licencia, derechos de autor o procedencia de la música.")) + "</p>" +
        '<p>' + esc(T("biblioteca.avisoDescargaCuerpo2",
                       "La descarga y utilización de esta pieza musical son responsabilidad exclusiva del usuario.")) + "</p>" +
        '<p>' + esc(T("biblioteca.avisoDescargaCuerpo3",
                       "Antes de descargarla o utilizarla, asegúrate de que tienes derecho a hacerlo y de que tu uso cumple la legislación aplicable y las condiciones de la fuente original.")) + "</p>" +
        '<p>' + esc(T("biblioteca.avisoDescargaCuerpo4",
                       "SkateDS no se hace responsable del uso que el usuario haga de este contenido ni de su procedencia.")) + "</p>" +
        '<p class="ayuda">' + esc(T("biblioteca.avisoDescargaPieza", { n: pieza.nombre || pieza.id_externo },
             "Pieza: {n}")) + "</p>";
    }
    if (caja) {
      caja.hidden = false;
      caja.scrollIntoView({ block: "nearest" });
    }
    var si = $("biblio-descarga-si");
    if (si) si.focus();
  }

  function biblioCerrarAvisoDescarga() {
    bibDescargaPendiente = null;
    var caja = $("biblio-aviso-descarga");
    if (caja) caja.hidden = true;
  }

  function biblioConfirmarDescarga() {
    var M = bibMotores();
    if (!bibDescargaPendiente) { biblioCerrarAvisoDescarga(); return; }
    var pieza = bibDescargaPendiente.pieza;
    var fuente = bibDescargaPendiente.fuente;
    biblioCerrarAvisoDescarga();
    var ad = M.F.ADAPTADORES[fuente.tipo];
    var url = (ad && ad.urlDescarga) ? ad.urlDescarga(fuente, pieza.id_externo, pieza) : "";
    if (!url) {
      bibAviso(T("biblioteca.noSePuedeDescargar",
                 "Esta fuente no ofrece descarga directa."), true);
      return;
    }
    /* El archivo va del Drive al dispositivo de la persona. Aquí no se guarda
     * nada, y el proyecto no se toca. */
    var a = document.createElement("a");
    a.href = url;
    a.rel = "noopener";
    a.download = (pieza.nombre || "pieza");
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    bibAviso(T("biblioteca.descargaLanzada",
              "Descarga lanzada. El archivo va a tu dispositivo; no se guarda en la Raspberry."), false);
  }

  /* ------------------------------------------------------------------
   * Instantánea (snapshot)
   *
   * Congela lo que hay AHORA en la fuente, con su procedencia, para saber qué
   * había disponible cuando se hizo una prueba. No contiene audio: es una
   * lista de referencias, y por eso pesa poco.
   * ------------------------------------------------------------------ */
  function biblioSnapshot() {
    var M = bibMotores();
    if (!BIB.inventario) {
      bibAviso(T("biblioteca.sinInventario", "Primero consulta la fuente."), true);
      return;
    }
    var snap = M.B.snapshot(BIB.inventario, {
      seleccionados: BIB.seleccionados.slice(),
      motivo: T("app.instantanea", "instantánea manual")
    });
    /* Vive en el navegador: son referencias, y no tiene por qué ocupar sitio
     * en el servidor. */
    try {
      MDS.proyecto.setUsuario(MDS.proyecto.setUsuario());
      var clave = "mds_biblio_snapshots";
      var lista = JSON.parse(localStorage.getItem(clave) || "[]");
      lista.push(snap);
      if (lista.length > 20) lista = lista.slice(-20);
      localStorage.setItem(clave, JSON.stringify(lista));
      bibAviso(T("biblioteca.snapshotGuardado", { n: snap.total },
             "Instantánea guardada: {n} pieza(s)."), false);
    } catch (e) {
      bibAviso(T("biblioteca.snapshotError", "No se ha podido guardar la instantánea."), true);
    }
  }

  /* ------------------------------------------------------------------
   * Cableado de la Biblioteca
   *
   * Los botones de cada pieza se delegan, no se atan uno a uno: el inventario
   * cambia con cada consulta y atarlos pieza a pieza obligaría a reconectar
   * toda la lista cada vez.
   * ------------------------------------------------------------------ */
  function biblioConectar() {
    /* `on()` es un ayudante local de `edConectar()`, no está en el ámbito de
     * este IIFE. Se define aquí uno igual, sin tocar el otro: son cuatro líneas
     * y un conector compartido entre las dos funciones acabaría siendo un
     * bloque más difícil de leer que dos ayudantes. */
    function on(id, fn) { var b = $(id); if (b) b.onclick = fn; }

    var ul = $("biblio-lista");
    if (!ul || ul.dataset.conectado) return;
    ul.dataset.conectado = "1";

    ul.addEventListener("click", function (ev) {
      var b = ev.target.closest ? ev.target.closest("button") : null;
      if (!b) return;

      /* Plegar y desplegar una carpeta. Al plegar no se borra nada: el nivel
         sigue leído, así que volver a abrirlo no vuelve a pedirlo. Al abrir
         uno que aún no se ha leído, se pide ENTONCES: es el momento en que la
         persona ha dicho que lo quiere ver. */
      if (b.classList.contains("arbol-plegar")) {
        var idPlegar = b.getAttribute("data-carpeta");
        if (BIB.abiertos[idPlegar]) {
          delete BIB.abiertos[idPlegar];
          biblioPintarInventario();
        } else {
          var leidoYa = (BIB.niveles || {})[idPlegar];
          if (leidoYa && leidoYa.leido) {
            BIB.abiertos[idPlegar] = true;
            biblioPintarInventario();
          } else {
            /* Se marca abierto antes de pedir: la fila sale ya desplegada con
               un «Abriendo…», y cuando llegue la respuesta se repinta sola. */
            BIB.abiertos[idPlegar] = true;
            biblioPintarInventario();
            biblioConsultar(idPlegar);
          }
        }
        return;
      }

      /* Añadir a Música todo lo que haya marcado, aunque venga de carpetas
         distintas: se recorre una por una y se dice cuántas se añadieron. */
      /* Abrir carpetas por debajo para encontrar las canciones que hay en
         * ellas. Va a tandas de 20 y se puede parar: leer la biblioteca entera
         * de golpe serían cientos de peticiones a la fuente. */
      if (b.classList.contains("buscar-abajo")) {
        if (BIB_BUSQUEDA.corriendo) bibPararBusqueda();
        else bibBuscarProfundo(20);
        return;
      }
      if (b.id === "biblio-anadir-seleccion") {
        bibAnadirSeleccionAMusica();
        return;
      }
      if (b.id === "biblio-anadir-editor") {
        bibAnadirSeleccionAlEditor();
        return;
      }
      if (b.id === "biblio-anadir-multipista") {
        bibAnadirAMultipista();
        return;
      }
      if (b.id === "biblio-quitar-seleccion") {
        BIB.selMusica = [];
        biblioPintarInventario();
        return;
      }

      /* El árbol da `.arbol-nodo`/`.arbol-pieza`; la lista plana (fuente sin
         carpetas), las migas y la fila de «Volver atrás» dan `.biblio-item`.
         Los dos caminos llevan los mismos botones y el `enRuta`/`idCarpeta`
         de abajo los atiende a todos, así que el `closest` abarca los dos:
         con `.arbol-*` a secas, los botones de la lista plana no hacían nada
         (el `return` de `if (!li)`) y esa fuente no podía llegar al editor. */
      var li = b.closest(".arbol-nodo, .arbol-pieza, .biblio-item");
      if (!li) return;
      /* Carpetas y fila de vuelta: no son piezas y no llevan `data-clave`,
       * así que se atienden ANTES de buscar la pieza. Si no, caían en el
       * `return` de abajo y sus botones no hacían nada. */
      var enRuta = li.classList.contains("biblio-ruta");
      var idCarpeta = li.getAttribute("data-carpeta");
      /* Árbol: el ▼ de una fila del camino sube a ese nivel. No borra nada:
       * los niveles leídos siguen en memoria y volver a entrar no vuelve a
       * preguntar a la fuente. */
      if (b.classList.contains("nivel-volver")) {
        biblioVolver();
        return;
      }
      /* Saltar a un nivel del camino que ya no es el abierto: `biblioEntrar`
       * recorta el camino a ese punto y, como el nivel está leído, no vuelve
       * a preguntar a la fuente. */
      if (b.classList.contains("nivel-ir")) {
        biblioEntrar(b.getAttribute("data-carpeta"), li);
        return;
      }
      if (enRuta || idCarpeta) {
        if (b.classList.contains("volver")) biblioVolver();
        else if (b.classList.contains("entrar")) biblioEntrar(idCarpeta, li);
        else if (b.classList.contains("abrir-carpeta")) biblioAbrirCarpeta(idCarpeta);
        return;
      }
      var clave = li.getAttribute("data-clave");
      /* Con el árbol la pieza no está solo en el nivel abierto: puede venir de
         cualquier carpeta desplegada, así que se busca en todos los niveles. */
      var pieza = bibPiezaDeClave(clave);
      if (!pieza) return;
      var f = bibFuenteActiva();
      var M = bibMotores();

      if (b.classList.contains("usar")) biblioUsarEnProyecto(pieza, f);
      else if (b.classList.contains("editorMusical")) {
        var EMUI = window.MDS && window.MDS.editorMusicalUI;
        if (EMUI) EMUI.importarDesdeBiblioteca(pieza, f);
        else
          /* Fallo: al buzón. */
          MDS.aviso("Editor musical no disponible", { tipo: "error" });
      }
      else if (b.classList.contains("escuchar")) bibEscuchar(pieza, f);
      else if (b.classList.contains("analizar-aqui")) bibAnalizarEnEsteDispositivo(pieza, f);
      else if (b.classList.contains("descargar")) biblioPedirDescarga(pieza, f);
      else if (b.classList.contains("separar")) biblioSeparar(pieza, f);
      else if (b.classList.contains("marcar")) {
        var i = BIB.seleccionados.indexOf(clave);
        if (i >= 0) BIB.seleccionados.splice(i, 1);
        else BIB.seleccionados.push(clave);
        biblioPintarInventario();
      } else if (b.classList.contains("abrir")) {
        if (!f.tipo) { BIB.consulta = { estado: 'SIN_TIPO', n: null, error: 'fuente sin tipo', fecha: new Date().toISOString() }; return; }
    var ad = M.F.ADAPTADORES[f.tipo];
        var url = (ad && ad.urlPieza) ? ad.urlPieza(f, pieza.id_externo) : "";
        if (url) window.open(url, "_blank", "noopener");
        else bibAviso(T("biblioteca.sinEnlace", "Esta pieza no tiene dirección directa."), true);
      }
    });

    /* La selección múltiple se marca con los checkbox de cada canción. El evento
     es `change`, no `click`: marcar una casilla es justo el caso para el que
     `change` existe, y así el ratón y el teclado se comportan igual. */
    ul.addEventListener("change", function (ev) {
      var c = ev.target;
      if (!c || !c.matches || !c.matches("input[data-elegir]")) return;
      var clave = c.getAttribute("data-elegir");
      if (!clave) return;
      var i = BIB.selMusica.indexOf(clave);
      if (c.checked && i < 0) BIB.selMusica.push(clave);
      else if (!c.checked && i >= 0) BIB.selMusica.splice(i, 1);
      biblioPintarInventario();
    });

    var buscar = $("biblio-buscar");
    if (buscar && !buscar.dataset.conectado) {
      buscar.dataset.conectado = "1";
      buscar.addEventListener("input", function () {
        BIB.filtro = buscar.value || "";
        biblioPintarInventario();
      });
    }
    var btnBuscar = $("biblio-buscar-btn");
    if (btnBuscar && !btnBuscar.dataset.conectado) {
      btnBuscar.dataset.conectado = "1";
      btnBuscar.addEventListener("click", function () {
        if (buscar) { BIB.filtro = buscar.value || ""; }
        /* Consultar primero la fuente activa (como si se hubiera pulsado
           «Consultar la fuente») y, cuando termine, aplicar el filtro. */
        var btnConsultar = $("biblio-consultar");
        if (btnConsultar && !btnConsultar.disabled) {
          biblioConsultar("");
        }
        /* Si la consulta es síncrona o ya estaba hecha, repintar ya. */
        biblioPintarInventario();
      });
    }
    document.querySelectorAll("[data-biblio-vista]").forEach(function (b) {
      if (b.dataset.conectado) return;
      b.dataset.conectado = "1";
      b.onclick = function () {
        BIB.vista = b.getAttribute("data-biblio-vista");
        biblioPintarVista();
      };
    });

    /* Cambiar de fuente es empezar en SU raíz: la ruta de carpetas de la otra
     * fuente no significa nada aquí. */
    var selFuente = $("biblio-fuente-sel");
    if (selFuente && !selFuente.dataset.conectado) {
      selFuente.dataset.conectado = "1";
      selFuente.onchange = function () {
        BIB.ruta = [];
        BIB.carpetas = [];
        /* Cambiar de fuente es empezar de cero: el árbol, lo leído y lo
           elegido son de la fuente anterior y no significan nada aquí. */
        BIB.niveles = {};
        BIB.abiertos = {};
        BIB.selMusica = [];
        BIB.seleccionados = [];
        biblioPintarInventario();
      };
    }

    on("biblio-consultar", biblioConsultar);
    on("biblio-snapshot", biblioSnapshot);
    on("biblio-analisis-cancelar", bibAnalisisCancelar);
    on("biblio-descarga-no", biblioCerrarAvisoDescarga);
    on("biblio-descarga-si", biblioConfirmarDescarga);

    var importar = $("biblio-importar");
    if (importar && !importar.dataset.conectado) {
      importar.dataset.conectado = "1";
      /* Reutiliza el input de la sección Música: el audio va al mismo sitio
       * (IndexedDB del navegador), así que un segundo input duplicaría el
       * camino sin ganancia. */
      importar.onclick = function () {
        var inp = $("inp-audio");
        if (inp) inp.click();
        else bibAviso(T("biblioteca.sinEntrada", "No se encuentra el selector de archivos."), true);
      };
    }

    /* ---------- Importar desde URL ---------- */
    var btnUrl = $("biblio-importar-url");
    if (btnUrl && !btnUrl.dataset.conectado) {
      btnUrl.dataset.conectado = "1";
      btnUrl.onclick = function () { biblioAbrirImportarUrl(); };
    }

    var uly = $("biblio-lista-mias");
    if (uly && !uly.dataset.conectado) {
      uly.dataset.conectado = "1";
      uly.addEventListener("click", function (ev) {
        /* ✕ de «Mis músicas»: va aparte porque borra (y pide confirmación
         * por su cuenta); el resto de botones comparten el data-id. */
        var bx = ev.target.closest
          ? ev.target.closest("button.quitar-mia") : null;
        if (bx) { biblioQuitarMia(bx); return; }
        var b = ev.target.closest
          ? ev.target.closest("button.usar, button.abrir-fuente, button.separar, button.descargar-original, button.anadir-musica")
          : null;
        if (!b) return;
        var id = b.getAttribute("data-id");
        /* «Abrir en la fuente» de una referencia: se abre la dirección de la
         * fuente. NO se descarga aquí ni se guarda nada en el proyecto: el
         * archivo lo trae quien lo usa, y la app no se hace cargo de los
         * derechos de lo que hay fuera. */
        if (b.classList.contains("abrir-fuente")) {
          var url = b.getAttribute("data-url");
          if (url) window.open(url, "_blank", "noopener");
          else bibAviso(T("biblioteca.sinEnlace",
                          "Esta pieza no tiene dirección directa."), true);
          return;
        }
        var lista = MDS.proyecto.actual
          ? (MDS.proyecto.actual.musica.temas || [])
          : [];
        var registro = (MDS.mias ? MDS.mias.listar() : []);
        var tema = lista.filter(function (x) { return x.id === id; })[0] ||
                   registro.filter(function (x) { return x.id === id; })[0] ||
                   null;
        if (!tema) {
          bibAviso(T("biblioteca.miasSinTema",
                     "No se ha encontrado esta música en el proyecto."), true);
          return;
        }
        /* Usar en el editor exige audio local y (para pintar las ondas)
           análisis; sin cualquiera de las dos cosas se explica y no se
           deja el botón callando. Separar/Descargar pueden seguir: el
           audio va directo de IndexedDB por id. */
        if (b.classList.contains("usar") && !bibAudioLocal(tema)) {
          bibAvisoSinAudio(tema); return;
        }
        if (b.classList.contains("usar") && !tema.analisis) {
          bibAvisoSinAnalizar(tema); return;
        }
        if (b.classList.contains("separar")) {
          biblioSepararTema(tema);
          return;
        }
        if (b.classList.contains("descargar-original")) {
          MDS.proyecto.audio.obtener(tema.id).then(function (blob) {
            if (!blob) throw new Error(T("musica.sinAudioLocal",
                                        { t: tema.nombre },
              "«{t}» no tiene el audio guardado en este equipo."));
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = tema.nombre || ("audio-" + tema.id);
            document.body.appendChild(a);
            a.click();
            setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
          }).catch(function (e) {
            bibAviso(T("musica.errorDescargando",
                       { t: tema.nombre, e: (e && e.message) || e },
                       "No se ha podido descargar «{t}»: {e}"), true);
          });
          return;
        }
        if (b.classList.contains("anadir-musica")) {
          var pAct = MDS.proyecto.actual;
          if (!pAct) {
            bibAviso(T("biblioteca.miasRequiereProyecto",
              "Para añadir esta música al análisis, crea o abre un proyecto; " +
              "«Mis músicas» funciona incluso sin él."), true);
            return;
          }
          var yaEsta = (pAct.musica.temas || []).filter(function (x) {
            return x.id === tema.id;
          })[0];
          if (yaEsta) {
            bibAviso(T("biblioteca.miasYaEnProyecto",
              "Esta música ya está en el proyecto activo."), false);
            return;
          }
          pAct.musica.temas.push({
            id: tema.id, nombre: tema.nombre,
            duracion: tema.duracion != null ? tema.duracion : null,
            analisis: null, datos: null
          });
          recalcularModo();
          guardarLocal();
          temasCambiaron();
          bibAviso(T("biblioteca.miasAnadida", { n: tema.nombre },
                   "«{n}» añadida a Música del proyecto activo."), false);
          return;
        }
        if (tema && !tema.analisis) { bibAvisoSinAnalizar(tema); return; }
        var selEd = $("sel-tema-editor");
        if (selEd) {
          selEd.value = id;
          selEd.dispatchEvent(new Event("change", { bubbles: true }));
          navegar("musica");
        }
      });
    }

    /* Guardar: manda TODAS las filas de una vez. El servidor recorre la lista
     * y deja un registro por id, así que da igual cuántas haya. */
    on("biblio-config-guardar", function () {
      var est = $("biblio-config-estado");
      var M = bibMotores();
      if (!M.F) return;
      /* Antes de guardar, mirar cada dirección. El navegador acepta dos
       * direcciones pegadas como si fuera una, y guardada así la fuente solo
       * devuelve 404 sin decir por qué: más vale pararlo aquí y señalar la
       * fila. */
      var filaMala = null, motivo = "";
      [].slice.call(document.querySelectorAll(".biblio-config-fila")).forEach(
        function (fila) {
          var inp = fila.querySelector('input[type="url"]');
          if (!inp) return;
          inp.removeAttribute("aria-invalid");
          var v = (inp.value || "").trim();
          if (v === "") return;
          if (M.F.variasDirecciones(v)) {
            motivo = "biblioteca.configUrlDoble";
          } else if (!inp.checkValidity()) {
            motivo = "biblioteca.configUrlMala";
          } else {
            return;
          }
          if (!filaMala) filaMala = inp;
          inp.setAttribute("aria-invalid", "true");
        });
      if (filaMala) {
        if (est) {
          est.textContent = motivo === "biblioteca.configUrlDoble"
            ? T("biblioteca.configUrlDoble",
                 "Esa fila lleva dos direcciones pegadas; deja solo una.")
            : T("biblioteca.configUrlMala", "Esa dirección no es válida.");
        }
        filaMala.focus();
        return;
      }
      var payload = M.F.paraGuardar(biblioConfigLeerFilas(), BIB.fuentes || []);
      fetch("api/biblioteca/config", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
        credentials: "same-origin",
        body: JSON.stringify({ fuentes: payload, quitar: BIB.quitar || [] })
      }).then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok) {
            if (est) est.textContent = T("biblioteca.configError", "No se ha podido guardar.");
            return;
          }
          BIB.config = { fuentes: j.fuentes };
          BIB.fuentes = M.F.fusionar(BIB.config);
          /* Lo quitado ya está fuera del servidor: si falla el guardado, la
           * lista se queda como está para volver a mandarse. */
          BIB.quitar = [];
          if (est) {
            est.textContent = payload.some(function (f) { return f.url; })
              ? T("biblioteca.configGuardada", "Guardada. Pulsa «Consultar la fuente».")
              : T("biblioteca.configVacia",
                   "Guardada sin direcciones: las fuentes quedarán sin configurar.");
          }
          pintarFuentes();
          biblioPintarInventario();
          biblioPintarConfig();
          biblioPintarSelector();
        }).catch(function () {
          if (est) est.textContent = T("biblioteca.configError", "No se ha podido guardar.");
        });
    });

    /* Añadir: una fila más. El identificador lo da el motor y hasta que no se
     * guarda no existe en el servidor; si no se guarda, no queda. */
    on("biblio-config-anadir", function () {
      var M = bibMotores();
      if (!M.F) return;
      var lista = BIB.fuentes || [];
      var id = M.F.idNueva(lista);
      BIB.fuentes = lista.concat([M.F.normalizar({
        id: id,
        nombre: T("biblioteca.fuenteNueva", "Fuente nueva"),
        url: "",
        tipo: "gdrive_publico",
        activa: true
      })]);
      biblioPintarConfig();
      biblioPintarSelector();
      var cont = $("biblio-config-lista");
      var nuevo = cont && cont.querySelector('[data-id="' + id + '"] input');
      if (nuevo) nuevo.focus();
      biblioConfigPendiente();
    });

    /* Quitar: vale para TODAS las filas, incluidas las que trae el código.
     * La estructura la sigue poniendo el código, así que quitar una de esas
     * no rompe nada: al guardar se marca como quitada y la fila desaparece. */
    var confLista = $("biblio-config-lista");
    if (confLista && !confLista.dataset.conectado) {
      confLista.dataset.conectado = "1";
      confLista.addEventListener("click", function (ev) {
        var b = ev.target.closest ? ev.target.closest("[data-quitar]") : null;
        if (!b) return;
        var id = b.getAttribute("data-quitar");
        BIB.fuentes = (BIB.fuentes || []).filter(function (f) { return f.id !== id; });
        /* Se apunta para que el guardado lo pida al servidor: sin esto, al no
         * volver a mandarla, seguiría guardada. */
        if (!BIB.quitar) BIB.quitar = [];
        if (BIB.quitar.indexOf(id) < 0) BIB.quitar.push(id);
        biblioPintarConfig();
        biblioPintarSelector();
        biblioConfigPendiente();
      });
    }
  }



  /* ================= NAVEGACIÓN ================= */
  function navegar(seccion) {
    /* Si se estaba arrastrando un archivo, el aviso se retira al cambiar de
       pantalla. Sin esto el mensaje «Arrastra hasta Música...» se quedaba
       pegado al moverse por la aplicación: el arrastre sigue vivo en el
       navegador, así que el siguiente `dragover` lo volvía a encender y no
       hacía falta perder el foco para que se quitara. */
    if (typeof window.mdsLimpiarArrastre === "function") window.mdsLimpiarArrastre();
    document.querySelectorAll(".nav-btn").forEach(function (b) {
      b.classList.toggle("activo", b.dataset.seccion === seccion);
    });
    document.querySelectorAll(".seccion").forEach(function (s) {
      s.classList.toggle("activo", s.id === "sec-" + seccion);
    });
    // el panel de administración se pinta al entrar (solo si eres admin)
    if (seccion === "admin" && MDS.roles && MDS.roles.esAdmin()) {
      MDS.roles.pintarAdmin();
    }
    // Cada pantalla se repinta al entrar. Antes solo se repintaba Admin, así
    // que si se tocaba algo en otra pestaña y se volvía, se veía la lista
    // antigua: un despiste que costaba un disgusto.
    if (seccion === "composicion") pintarComposicion();
    /* Compositor musical: el motor es otro módulo; aquí solo se repinta. */
    if (seccion === "compositor" && typeof window.pintarCompositor === "function") {
      window.pintarCompositor();
    }
    if (seccion === "analisis") pintarAnalisis();
    if (seccion === "validacion") pintarValidacion();
    /* Resultado también se pinta al entrar. Sin esta línea la pestaña se
       quedaba con lo que dejara la última que la pintó (el arranque, o una
       validación anterior): mostraba «Temas: 0 · fragmentos: 0 · duración: —»
       y «Validación: sin ejecutar» con el proyecto lleno y validado, que es
       justo un resultado obsoleto presentado como el de ahora. */
    if (seccion === "resultado") pintarResultado();
    /* Editor musical y linea temporal: al entrar se repintan, porque las
       listas de marcadores, secciones y versiones se pintan al construir el
       editor y no en el resto de pantallas. */
    if (seccion === "musica") pintarEditor();
    if (seccion === "coreografia") pintarTimeline();
    // Al entrar en Reglamento se mira si hay novedades, una sola vez por
    // sesión: así el usuario no tiene que buscarlo a mano, y si no hay nada
    // nuevo no se le molesta ni se le recarga nada.
    if (seccion === "reglamento") revisarNovedades();
    // Actualizar visibilidad de configuración de biblioteca (solo admin)
    if (seccion === "mapa-energia") {
      if (MDS.motores && MDS.motores.mapaEnergia && MDS.motores.mapaEnergia.iniciar) {
        MDS.motores.mapaEnergia.iniciar();
      }
    }
    if (seccion === "biblioteca") {
      var esAdmin = MDS.roles && MDS.roles.esAdmin();
      var caja = $("biblio-config-caja");
      if (caja) caja.hidden = !esAdmin;
      /* La Biblioteca se pinta al entrar. Esta llamada se había perdido: sin
         ella la pestaña salía vacía (ni selector de fuentes, ni árbol, ni
         estado). NO consulta la fuente de entrada: eso es el botón aparte,
         porque leer el catálogo externo es una petición de red y no debe
         hacerse solo por abrir una pestaña. */
      pintarBiblioteca();
    }
    // Actualizar visibilidad de configuración de biblioteca en Admin (solo admin)
    if (seccion === "admin") {
      var esAdmin = MDS.roles && MDS.roles.esAdmin();
      var caja = $("admin-biblioteca-fuentes");
      if (caja) caja.hidden = !esAdmin;
      if (esAdmin && typeof pintarBibliotecaFuentes === "function") pintarBibliotecaFuentes();
    }
    if (seccion === "multipista") {
      if (!MDS.multiplay.sesionActual) {
        MDS.multiplay.iniciarSesion(T("multiplay.sesionPorDefecto", "Sesión multipista"));
      }
      MDS.multiplay.actualizarPistasUI();
    }
  }

  /* Exportada: el editor musical (carga ANTES que este archivo) la necesita
     para cambiarse de pestaña al traer una pieza de la Biblioteca, y para
     volver a la Biblioteca cuando «De la biblioteca» no tiene nada que traer.
     Por eso siempre estuvo guardada con `typeof window.navegar === "function"`
     dentro del editor: aquí era donde tenía que existir. */
  window.navegar = navegar;

  /* Estas dos también se exportan, por el mismo motivo que `navegar`: el
     importador de URL (que vive en otro archivo, `js/motores/importador-url.js`)
     las necesita al terminar una importación. Sin esto, «Añadir a Música» no
     podría repintar la lista de canciones ni «Añadir al proyecto» podría
     guardar el proyecto, porque desde fuera no hay forma de llamarlas.

     Antes se avoided con `if (typeof window.pintarTemas === "function")`: el
     guardaba, pero en silencio, y el resultado era que la canción entraba y la
     lista no se repintaba hasta que el usuario cambiaba de pestaña y volvía. */
  window.pintarTemas = pintarTemas;
  window.guardarLocal = guardarLocal;

  /* Estado de las novedades de reglamentos.
     Se comprueba CADA vez que se entra en la pestaña, que es lo que se pidió:
     si el usuario vuelve a Reglamento, se vuelve a mirar por si las fuentes
     oficiales han cambiado. */
  var _novedadesRevisadas = false;
  function revisarNovedades(forzar) {
    var caja = $("aviso-novedades-reglamento");
    if (!caja) return;
    caja.innerHTML = '<p class="ayuda">' + T("reglamento.novedadesComprobando") + '</p>';
    _novedadesRevisadas = false;
    consultarReglamentos(true);
  }

  function pintarEstadoNovedades(caja, resumen) {
    if (resumen === null || resumen === undefined) {
      /* No se ha podido comprobar NINGUNA fuente. Se dice, no se celebra:
         la app no puede afirmar que los reglamentos estén actualizados sin
         haberlos mirado. */
      caja.innerHTML = '<p class="aviso">' + T("reglamento.noSePudoComprobar",
        "No se ha podido comprobar ninguna fuente oficial. No se puede "
        + "afirmar que los reglamentos estén actualizados.") + '</p>';
      return;
    }
    /* Las llamadas antiguas pasaban un número; se siguen entendiendo. */
    if (typeof resumen === "number") {
      caja.innerHTML = resumen > 0
        ? '<p class="aviso">' + T("reglamento.novedadesNuevas", {n: resumen}) + '</p>'
        : '<p class="ok">' + T('reglamento.todosActualizados') + '</p>';
      return;
    }
    var hay = resumen.novedades || 0;
    if (hay > 0) {
      caja.innerHTML =
        '<p class="aviso">' + T("reglamento.novedadesNuevas", {n: hay}) + '</p>';
    } else if (resumen.sinConsultar > 0) {
      /* Consulta a medias: lo que se vio está al día, pero no se vio todo. */
      caja.innerHTML = '<p class="aviso">' + T("reglamento.actualizadoParcial",
        {n: resumen.sinConsultar},
        "Reglamentos al día en las fuentes que se pudieron consultar; "
        + "{n} fuente(s) no se pudieron comprobar.") + '</p>';
    } else {
      caja.innerHTML =
        '<p class="ok">' + T('reglamento.todosActualizados') + '</p>';
    }
  }


  /* ---------- Detalle por modalidad y por federación ---------- */

  function tablaProgramas(prog) {
    var h = "<table class='tabla'><tr><th>" + T("reglamento.thPrograma") +
      "</th><th>" + T("reglamento.thEstado") + "</th><th>" +
      T("reglamento.thCategorias") + "</th><th>" + T("reglamento.thDuracion") + "</th></tr>";
    Object.keys(prog.programas || {}).forEach(function (pid) {
      var pr = prog.programas[pid] || {};
      var cats = pr.categorias_aplicables || [];
      var dur = "";
      Object.keys(pr.duracion || {}).forEach(function (cat) {
        var r = pr.duracion[cat] || {};
        if (r.min_s === undefined && r.max_s === undefined) return;
        dur += "<br>" + esc(cat) + ": " +
          (r.min_s !== undefined ? txt(r.min_s) : "?") + "–" +
          (r.max_s !== undefined ? txt(r.max_s) : "?") + " s" +
          (r.tolerancia_s ? " ±" + r.tolerancia_s : "") +
          " <span class='ayuda'>" + est(r.estado) + "</span>";
      });
      h += "<tr><td>" + esc(pr.nombre || pid) + "</td><td>" +
        est(pr.estado) + "</td><td>" +
        (cats.length ? esc(cats.join(", ")) : "<span class='ayuda'>—</span>") +
        "</td><td>" + (dur || "<span class='ayuda'>—</span>") + "</td></tr>";
    });
    return h + "</table>";
  }

  function subBloque(titulo, contenidoHtml, abierto) {
    return '<details class="sub-bloque"' + (abierto ? " open" : "") + '>' +
      '<summary>' + esc(titulo) + '</summary>' +
      '<div class="dentro">' + contenidoHtml + '</div></details>';
  }


  /* Rangos de duración de una modalidad nacional: una fila por programa y
   * categoría, con su estado. De dónde salen: de los documentos oficiales
   * de World Skate / RFEP, y por encima la capa del administrador si existe. */
  function bloqueDuracion(m) {
    var h = "";
    Object.keys(m.programas || {}).forEach(function (pid) {
      var pr = m.programas[pid] || {};
      var cats = Object.keys(pr.duracion || {});
      if (!cats.length) return;
      h += "<h4>" + esc(pr.nombre || pid) + "</h4>";
      h += "<table class='tabla'><tr><th>" + T("reglamento.thCategoria") +
           "</th><th>" + T("reglamento.thMinimo") + "</th><th>" + T("reglamento.thMaximo") +
           "</th><th>" + T("reglamento.thTolerancia") + "</th><th>" + T("reglamento.thEstado") +
           "</th><th>" + T("reglamento.etFuente") + "</th></tr>";
      cats.forEach(function (cat) {
        var r = pr.duracion[cat] || {};
        h += "<tr><td>" + esc(cat) + "</td><td>" +
          (r.min_s !== undefined ? txt(r.min_s) + " s" : "—") + "</td><td>" +
          (r.max_s !== undefined ? txt(r.max_s) + " s" : "—") + "</td><td>" +
          (r.tolerancia_s !== undefined ? "±" + r.tolerancia_s + " s" : "—") +
          "</td><td>" + est(r.estado) + "</td><td>" +
          '<span class="ayuda">' + esc(r.fuente || T("reglamento.oficial")) + "</span></td></tr>";
      });
      h += "</table>";
    });
    return h || "<p class='ayuda'>" + T("reglamento.sinRangosDuracion") + "</p>";
  }

  /* ------------------------------------------------------------------
   * Duraciones de las federaciones autonómicas.
   *
   * Cada bloque de «niveles» de una federación es una modalidad (Libre, Solo
   * Danza, Parejas, PAL, Show, Xou…) y se pinta como un desplegable propio con
   * una tabla: nivel, lo que dice el documento, el tiempo objetivo, la
   * tolerancia y el intervalo permitido. Así el tiempo se lee de un vistazo y
   * se sabe siempre de qué documento salió.
   * ------------------------------------------------------------------ */

  var ETIQUETA_MODALIDAD = {
    lliure: "Libre",
    libre: "Libre",
    solo_danza: "Solo Danza",
    solo_dance: "Solo Dance",
    parejaias: "Parejas e IAAS",
    parejas: "Parejas",
    pal: "PAL (Patinaje artístico en línea)",
    show: "Shows",
    xou: "Patinaje en Xou",
    planned: "Planned programs"
  };

  /* Las tres de abajo son texto NUESTRO (título de desplegable, encabezado),
   * no nombres oficiales de modalidad, así que se traducen. Se resuelven al
   * pintar, no al cargar el script, para que cambien al cambiar de idioma. */
  var ETIQUETA_CLAVE = {
    categorias: "reglamento.etqCategoriasEdad",
    nota: "reglamento.etqNotaFederacion",
    fuente: "reglamento.nom.fuente",
    /* Nombres de modalidad del bloque catalán (FCP): son etiquetas nuestras,
     * no denominaciones oficiales, así que se traducen como «categorias».
     * El resto del mapa ETIQUETA_MODALIDAD pertenece a otras federaciones
     * y queda fuera de esta localización. */
    lliure: "reglamento.etqModalidadLliure",
    solo_dance: "reglamento.etqModalidadSoloDance",
    xou: "reglamento.etqModalidadXou",
    planned: "reglamento.etqModalidadPlanned",
    /* Modalidades World Skate (sección «Modalitat»): mismas etiquetas
     * nuestras. El «Id intern» que se muestra debajo NO se traduce: es el
     * identificador de los datos y puede estar guardado en proyectos. */
    libre: "reglamento.etqModalidadLibre",
    parejas: "reglamento.etqModalidadParejas",
    parejas_danza: "reglamento.etqModalidadParejasDanza",
    solo_danza: "reglamento.etqModalidadSoloDanza",
    cuartetos: "reglamento.etqModalidadCuartetos",
    show: "reglamento.etqModalidadShow",
    precision: "reglamento.etqModalidadPrecision",
    pal: "reglamento.etqModalidadPal"
  };

  function nombreModalidad(clave, nombres) {
    if (nombres && nombres[clave]) return nombres[clave];
    if (ETIQUETA_CLAVE[clave]) return T(ETIQUETA_CLAVE[clave]);
    return ETIQUETA_MODALIDAD[clave] || clave;
  }

  /* Un tiempo cualquiera puede venir como «objetivo ± tolerancia», como un
   * máximo, como un intervalo o solo como texto oficial. Se muestran todos los
   * casos sin inventar el que falte. */
  function celdaTiempo(fila) {
    if (fila.texto) return esc(fila.texto);
    if (fila.objetivo_s !== undefined && fila.objetivo_s !== null) {
      var t = txt(fila.objetivo_s) + " s";
      if (fila.tolerancia_s) t += " ±" + fila.tolerancia_s + " s";
      return t;
    }
    if (fila.max_s) {
      return (fila.solo_maximo ? T("reglamento.abrevMax") + " " : "") + txt(fila.max_s) + " s";
    }
    return "<span class='ayuda'>—</span>";
  }

  function celdaIntervalo(fila) {
    if (fila.min_s === undefined || fila.max_s === undefined) {
      return "<span class='ayuda'>—</span>";
    }
    if (!fila.min_s && !fila.max_s) {
      return "<span class='ayuda'>" + T("reglamento.noFijaTiempo") + "</span>";
    }
    var a = txt(fila.min_s), b = txt(fila.max_s);
    if (fila.solo_maximo) return T("reglamento.prepHasta") + " " + b + " s";
    if (a === b) return a + " s";
    return a + "–" + b + " s";
  }

  function esFilaNivel(x) {
    return x && typeof x === "object" &&
      (x.nivell !== undefined || x.etiqueta !== undefined);
  }

  function tablaNiveles(filas) {
    var h = "<table class='tabla'><tr><th>" + T("reglamento.thNivel") +
      "</th><th>" + T("reglamento.elegidoDocumento") + "</th><th>" +
      T("reglamento.thTiempo") + "</th><th>" + T("reglamento.thPermitido") +
      "</th><th>" + T("reglamento.thEstado") + "</th></tr>";
    filas.forEach(function (f) {
      var nombre = f.etiqueta || f.nivell;
      h += "<tr><td>" + esc(nombre) + "</td>" +
        "<td>" + celdaTiempo(f) + "</td>" +
        "<td>" + celdaIntervalo(f) + "</td>" +
        "<td>" + est(f.estado || "confirmado") + "</td></tr>";
      if (f.nota) {
        h += "<tr><td></td><td colspan='4' class='ayuda'>" +
          esc(T(f.nota_clave, f.nota)) + "</td></tr>";
      }
      if (f.evidencia) {
        h += "<tr><td></td><td colspan='4' class='ayuda'>" +
          esc(f.evidencia) + "</td></tr>";
      }
    });
    return h + "</table>";
  }

  /* Un bloque que no es una tabla: nota, planned programs, categorías… */
  function parrafoModalidad(clave, valor) {
    var cuerpo;
    if (typeof valor === "string") {
      cuerpo = "<p>" + esc(valor) + "</p>";
    } else if (valor && typeof valor === "object") {
      cuerpo = "";
      if (valor.texto) cuerpo += "<p>" + esc(T(valor.texto_clave, valor.texto)) + "</p>";
      if (Array.isArray(valor.niveles)) {
        cuerpo += "<p>" + T("reglamento.etNiveles") + " <strong>" +
          esc(valor.niveles.join(", ")) + "</strong></p>";
      }
      if (valor.evidencia) {
        cuerpo += "<p class='ayuda'>" +
          esc(T(valor.evidencia_clave, valor.evidencia)) + "</p>";
      }
      if (valor.estado) cuerpo += "<p>" + est(valor.estado) + "</p>";
      if (!cuerpo) cuerpo = "<p class='ayuda'>—</p>";
    } else {
      cuerpo = "<p class='ayuda'>—</p>";
    }
    return subBloque(nombreModalidad(clave), cuerpo);
  }

  /* Todo el contenido de una federación: un desplegable por modalidad. */
  function detalleFederacion(a) {
    var niv = a.niveles || {};
    var nombres = niv.nombre_modalidad || null;
    var claves = Object.keys(niv).filter(function (k) {
      /* `estado` es un metadato del bloque («confirmado», «pendiente»…), no
       * una modalidad: sin excluirlo salía un desplegable llamado «estado». */
      return k !== "nombre_modalidad" && k !== "fuente" && k !== "estado";
    });
    if (!claves.length) {
      return "<p class='ayuda'>" + T("reglamento.fedSinDatos") + "</p>";
    }
    var h = "", conTiempo = 0, sinTiempo = [];
    claves.forEach(function (k) {
      var v = niv[k];
      var filas = Array.isArray(v) ? v.filter(esFilaNivel) : [];
      if (filas.length) {
        var conMin = filas.filter(function (f) {
          return f.min_s || f.max_s || f.objetivo_s || f.texto;
        }).length;
        conTiempo += conMin;
        if (conMin < filas.length) {
          sinTiempo.push(nombreModalidad(k, nombres));
        }
        h += subBloque(nombreModalidad(k, nombres) + "  " +
          T("reglamento.nivelesCuenta", {n: filas.length}), tablaNiveles(filas));
      } else {
        h += parrafoModalidad(k, v);
      }
    });

    var resumen = "<p class='ayuda'><strong>" + conTiempo +
      "</strong> " + T("reglamento.nivelesConTiempo");
    if (sinTiempo.length) {
      resumen += " " + T("reglamento.sinTiempoPropio") + " " +
        esc(sinTiempo.join(", ")) + ".";
    }
    resumen += "</p>";
    if (niv.fuente) {
      resumen += "<p class='ayuda'><strong>" + T("reglamento.etFuente") + ":</strong> " +
        esc(niv.fuente) + "</p>";
    }
    return "<p>" + resumen + "</p>" + h;
  }

  function tarjetaReglamento(id, titulo, subtitulo, cuerpo, enlace) {
    return '<details class="bloque-desplegable" id="' + esc(id) + '">' +
      '<summary><span class="tarjeta-titulo">' + esc(titulo) + '</span>' +
      (subtitulo ? '<span class="tarjeta-sub">' + esc(subtitulo) + '</span>' : "") +
      '</summary>' +
      '<div class="dentro">' + cuerpo +
      (enlace ? '<p class="ayuda"><a href="' + esc(enlace) +
        '" target="_blank" rel="noopener">' + T("reglamento.mapa.abrirDocumento") + ' ↗</a></p>' : "") +
      '</div></details>';
  }

  function pintarDetalleReglamentos() {
    var cont = $("reglamentos-detalle");
    if (!cont) return;
    var q = temporadaDeConsulta();
    if (!q.temporada) { cont.innerHTML = ""; return; }
    var d = MDS.regl && MDS.regl.obtener ? MDS.regl.obtener(q.temporada) : null;
    if (!d) { cont.innerHTML = ""; return; }

    var html = "";
    var n = 0;

    Object.keys(d.modalidades || {}).forEach(function (k) {
      var m = d.modalidades[k] || {};
      n++;
      var cuerpo = "";
      cuerpo += subBloque(T("reglamento.mapa.programas"), tablaProgramas(m));
      cuerpo += subBloque(T("reglamento.duracionPorCategoria"), bloqueDuracion(m));
      cuerpo += subBloque(T("reglamento.thModalidad"),
        /* Nombre localizado + identificador interno tal cual (nunca se
         * traduce: es una clave de datos, no un texto). */
        "<p class='ayuda'>" + esc(T(ETIQUETA_CLAVE[k], m.nombre || k)) +
        " · " + T("reglamento.idInterno") + " <code>" + esc(m.id || k) + "</code></p>" +
        (m.excluida ? "<p class='aviso'>" + T("reglamento.excluidaTemporada") + "</p>" : "") +
        (m.nota ? "<p class='ayuda'>" + esc(T(m.nota_clave, m.nota)) + "</p>" : ""));
      if (m.requisitos_musicales) {
        cuerpo += subBloque(T("reglamento.requisitosMusicales"), pintarNomenclatura(m.requisitos_musicales));
      }
      html += tarjetaReglamento("reg-" + k, T(ETIQUETA_CLAVE[k], m.nombre || k),
        T("reglamento.subNacionalWs"), cuerpo, null);
    });

    Object.keys(d.autonomicas || {}).forEach(function (k) {
      var a = d.autonomicas[k] || {};
      n++;
      var cuerpo = "";
      cuerpo += subBloque(T("reglamento.nivelesYTiempos"), detalleFederacion(a), true);
      if (a.documento) {
        cuerpo += subBloque(T("reglamento.elegidoDocumento"),
          "<p>" + esc(a.documento) + "</p>" +
          (a.url_documento
            ? '<p class="ayuda"><a href="' + esc(a.url_documento) +
              '" target="_blank" rel="noopener">' + T("reglamento.mapa.abrirDocumento") + ' ↗</a></p>'
            : ""));
      }
      if (a.solo_dance_fuente) {
        cuerpo += subBloque("Solo Dance",
          "<p>" + esc(a.solo_dance_fuente) + "</p>");
      }
      html += tarjetaReglamento("reg-auto-" + k, a.nombre || k,
        T("reglamento.subFederacionAutonoma"), cuerpo, a.url_documento || null);
    });

    cont.innerHTML = html ||
      "<p class='ayuda'>" + T("reglamento.temporadaSinDatos") + "</p>";
  }

  /* ================= GUARDADO ================= */
  function guardarLocal() {
    var p = MDS.proyecto.actual;
    if (!p) return false;
    // referencias vivas no serializables
    if (p.composicion) p.composicion.temas = undefined;
    var ok = MDS.proyecto.guardar(p);
    if (p.composicion && p.musica) p.composicion.temas = p.musica.temas;
    refrescarPie();
    return ok;
  }

  function refrescarPie() {
    var p = MDS.proyecto.actual;
    $("estado-proyecto").textContent = p
      ? T('proyecto.estado', { proyecto: p.nombre + ' · ' + (p.programa.temporada || T('multipista.sinTemporada')) })
      : T('proyecto.sinProyecto');
    if (p && p.reglamento) {
      $("estado-reglamento-nav").textContent = T('proyecto.reglamento', { reglamento: p.reglamento.temporada + ' (' + (p.reglamento.estado || '—') + ')' });
    } else if (p && p.programa.temporada) {
      $("estado-reglamento-nav").textContent = T('proyecto.reglamentoCargando', { tipo: p.programa.temporada });
    } else {
      /* El redondeo i18n dejó las DOS ramas apuntando a la misma clave y el
       * valor en los diccionarios era la propia clave: se recuperan los dos
       * textos originales (proyecto sin temporada / sin proyecto). */
      $("estado-reglamento-nav").textContent = p
        ? T('proyecto.reglamentoSinTemporada')
        : T('proyecto.reglamentoSinProyecto');
    }
  }

  /* ================= SELECCIÓN DE PROGRAMA ================= */
  function poblar(sel, items, valorActual) {
    sel.innerHTML = '<option value="">—</option>';
    items.forEach(function (it) {
      var o = document.createElement("option");
      o.value = it.id || it;
      o.textContent = it.nombre || it;
      sel.appendChild(o);
    });
    sel.disabled = !items.length;
    if (valorActual) { sel.value = valorActual; }
  }

  function cargarTemporadaUI(temporada, luego) {
    var selMod = $("sel-modalidad"), selCat = $("sel-categoria"),
        selProg = $("sel-programa"), selTipo = $("sel-tipo");
    if (!temporada) {
      poblar(selTipo, []); poblar(selMod, []); poblar(selCat, []);
      poblar(selProg, []);
      return;
    }
    MDS.motores.regulacion.cargar(temporada).then(function (d) {
      if (!d) {
        poblar(selMod, []);
        selCat.disabled = true; selProg.disabled = true;
        return;
      }
      var marcos = MDS.motores.regulacion.marcos(temporada) || [];
      poblar(selTipo, marcos);
      if (!selTipo.value && marcos.length) selTipo.value = marcos[0].id;
      selTipo.disabled = false;
      selMod.disabled = true;
      selCat.disabled = true;
      selProg.disabled = true;
      MDS.motores.regulacion.cargar(temporada).then(function () {
        var seguir = function () {
          llenarModalidades();
          if (typeof luego === "function") luego();
        };
        if (typeof cargarCapaAdmin === "function") {
          cargarCapaAdmin(temporada, seguir);
        } else {
          seguir();
        }
      });
    });
  }

  function marcoActual() {
    return ($("sel-tipo") && $("sel-tipo").value) || "ws";
  }

  function llenarModalidades() {
    var temporada = $("sel-temporada").value;
    if (!temporada) return;
    var mods = MDS.motores.regulacion.modalidades(temporada, marcoActual()) || [];
    poblar($("sel-modalidad"), mods);
    $("sel-modalidad").disabled = false;
    if ($("sel-modalidad").value) llenarCategorias();
  }

  function llenarCategorias() {
    var temporada = $("sel-temporada").value;
    var mod = $("sel-modalidad").value;
    var selCat = $("sel-categoria"), selProg = $("sel-programa");
    if (!mod) {
      poblar(selCat, []);
      poblar(selProg, []);
      selCat.disabled = true;
      selProg.disabled = true;
      return;
    }
    var cats = MDS.motores.regulacion.categorias(temporada, mod, marcoActual());
    var actual = MDS.proyecto.actual;
    var catActual = (actual && actual.programa.categoria) || "";
    poblar(selCat, cats, catActual);
    selCat.disabled = false;
    llenarProgramas();
  }

  function llenarProgramas() {
    var temporada = $("sel-temporada").value;
    var mod = $("sel-modalidad").value;
    var progs = mod
      ? MDS.motores.regulacion.programas(temporada, mod, marcoActual()) : [];
    var actual = MDS.proyecto.actual;
    var pActual = (actual && actual.programa.programa) || "";
    poblar($("sel-programa"), progs, pActual);
  }

  function sincronizarProgramaProyecto() {
    var p = MDS.proyecto.actual;
    if (!p) return;
    /* Si no hay temporada elegida, los desplegables están a medio cargar (o
     * vacíos) y escribir sus valores BORRABA el programa que el proyecto ya
     * tenía guardado: se abría un proyecto con temporada, modalidad, categoría
     * y programa, se tocaba un desplegable y todo se perdía sin aviso.
     *
     * Ahora, sin temporada no se toca nada. Para vaciar un proyecto a
     * propósito está el botón de borrar proyecto, que sí dice lo que hace. */
    if (!$("sel-temporada").value) {
      pintarReglamentoElegido();
      return;
    }
    p.programa.temporada = $("sel-temporada").value || "";
    p.programa.marco = ($("sel-tipo") && $("sel-tipo").value) || "";
    p.programa.modalidad = $("sel-modalidad").value || "";
    p.programa.categoria = $("sel-categoria").value || "";
    p.programa.programa = $("sel-programa").value || "";
    guardarReglamentoElegido();
    pintarReglamentoElegido();
  }

  function rangoActual() {
    var p = MDS.proyecto.actual;
    if (!p || !p.programa.temporada || !p.programa.modalidad) {
      return { estado: "sin_reglamento" };
    }
    /* El programa solo se usa si el proyecto tiene uno. Las federaciones
     * autonómicas van por NIVELES, no por programas: pedírselo aquí devolvía
     * «sin reglamento» sin llegar a mirar el reglamento, cuando su rango
     * estaba confirmado y publicado (Cataluña Lliure, 115–125 s). Ahora se
     * pregunta con lo que haya; si el reglamento tampoco tiene programa para
     * esa modalidad, lo contesta él mismo con su propio `estado`. */
    var g = p.reglamento_elegido;
    var marco = (g && g.marco) || p.programa.marco;
    /* La vigencia decide si este reglamento se puede usar. Sin esto, decir
     * [No, cancelar] solo cambiaba una línea de la pantalla: la validación
     * seguía calculando con el material de 2018. Un botón que no cambia el
     * resultado no es una decisión, es decoración. */
    var R0 = MDS.motores.regulacion;
    if (g && g.vigencia && R0.vigenciaAdmite && !R0.vigenciaAdmite(g.vigencia)) {
      return {
        estado: "vigencia_sin_confirmar",
        nota: g.vigencia.decision === "no"
          ? T("rango.vigenciaRechazada",
              "Has dicho que no: este reglamento no se usa para validar.")
          : T("rango.vigenciaSinDecidir",
              "Falta confirmar si este reglamento es el de esta temporada. Está en la sección Reglamento."),
        vigencia: g.vigencia,
        marco_reglamento: g.marco || null,
        fuente_proyecto: g.fuente || g.documento || null
      };
    }
    if (!marco) {
      /* Sin marco no hay reglamento: se dice, en vez de suponer World Skate
       * a dedo. Es el caso de un proyecto nuevo que aún no ha elegido nada. */
      return { estado: "sin_marco",
               nota: T("app.proySinRegl", "El proyecto todavía no ha elegido reglamento.") };
    }
    var r = MDS.motores.regulacion.rango(
      p.programa.temporada, p.programa.categoria,
      p.programa.modalidad, p.programa.programa || null, marco
    );
    /* Trazabilidad: el rango viene de ESTE reglamento, y quien lo mira tiene
     * que poder verlo sin abrir otro sitio. */
    if (g && (g.fuente || g.documento)) {
      r.fuente_proyecto = g.fuente || g.documento;
      r.marco_reglamento = g.marco;
      r.version_reglamento = g.documento || g.version || "";
    }
    return r;
  }

  function rhythmicaActual() {
    var p = MDS.proyecto.actual;
    var g = p ? p.reglamento_elegido : null;
    /* Misma regla que `rangoActual()`: si quien decide ha dicho que este
     * reglamento no vale para esta temporada, sus reglas rítmicas tampoco se
     * usan. Un máximo de retrasomusical sacado de un documento del año
     * equivocado es tan falso como un rango de duración. */
    var R0 = MDS.motores.regulacion;
    if (g && g.vigencia && R0.vigenciaAdmite && !R0.vigenciaAdmite(g.vigencia)) {
      return {
        retraso_musica_max_s: null,
        sin_dato_retraso: true,
        tema_anual: { estado: "pendiente" },
        vigencia_no_confirmada: true,
        fuente: g.fuente || g.documento || "",
        nota: T("ritmica.vigenciaNoConfirmada",
          "No se usan las reglas rítmicas de este reglamento: su vigencia no está confirmada para esta temporada.")
      };
    }
    var r = (g && g.ritmica) || null;
    if (r) {
      return {
        retraso_musica_max_s: r.retraso_musica_max_s,
        tema_anual: r.tema_anual || { estado: "pendiente" },
        fuente: g.fuente || g.documento || "",
        sin_dato_retraso: r.retraso_musica_max_s === null ||
                          r.retraso_musica_max_s === undefined
      };
    }
    return {
      retraso_musica_max_s: null,
      /* Sin dato en el reglamento elegido: el validador tiene que saberlo para
       * no prometer un máximo que no existe. */
      sin_dato_retraso: true,
      tema_anual: { estado: "pendiente",
                    nota: T("app.reglSinDato", "El reglamento elegido no publica este dato.") },
      fuente: g ? (g.fuente || g.documento || "") : ""
    };
  }

  /* ================= SECCIÓN: PROYECTO ================= */
  /* ===================================================================
   * CODIGO RECUPERADO del app.js original (10.441 lineas)
   * =================================================================== */

  /* Los títulos homogéneos de la nomenclatura (2026-10-04) ----
   *
   * En la misma lista de desplegables convivían tres estilos:
   * «Audio y patrón de archivo», «PROGRAMA» y «§7.7 — Grupos y cuartetos».
   * Con eso no se distinguía un campo del patrón de nombre de un apartado del
   * reglamento, y la mitad de los títulos llevaban el número de apartado
   * puesto delante.
   *
   * Ahora todos se escriben igual: primera letra en mayúscula, resto en su
   * forma normal, sin «§», sin número de apartado y sin rayas. Los campos del
   * patrón (que en el reglamento van en MAYÚSCULAS) salen con su título
   * legible; el dato oficial no se toca, sigue ahí dentro, en su tabla de
   * tags y en su regla.
   */
  var CLAVE_CAMPO = {
    PROGRAMA: "reglamento.nom.programa",
    NOMBRE: "reglamento.nom.nombre",
    CLUB: "reglamento.nom.club",
    CATEGORIA: "reglamento.nom.categoria",
    MODALIDAD: "reglamento.nom.modalidad",
    FEDERACION: "reglamento.nom.federacion"
  };

  function cerrarDesplegablesReglamento() {
    var sec = $("sec-reglamento");
    if (!sec) return;
    sec.querySelectorAll("details[open]").forEach(function (d) { d.open = false; });
  }

  function avisoGuardado(ok) {
    var caja = $("guardar-aviso");
    if (!caja) return;
    if (ok) {
      caja.className = "aviso";
      caja.textContent = T("proyecto.guardado", "Proyecto guardado.");
    } else {
      caja.className = "aviso aviso-error";
      caja.textContent = T("proyecto.guardarFallo",
        "NO se ha podido guardar. Es lo único que no se puede rehacer aquí dentro, así que no sigas trabajando sin resolverlo: normalmente es que el navegador no tiene sitio (cada tema analizado ocupa su sitio dos veces, en el proyecto y en su ficha) o que el almacenamiento del navegador está en modo privado. Exporta el proyecto a un fichero y borra los proyectos antiguos.",
        "NO s'ha pogut desar. És l'única cosa que no es pot refer aquí dins, així que no continuis treballant sense resoldre-ho: normalment és que el navegador no tenc lloc (cada tema analitzat ocupa el seu lloc dos vegades, al projecte i a la seva fitxa) o que l'emmagatzematge del navegador és en mode privat. Exporta el projecte a un fitxer i esborra els projectes antics.");
    }
    caja.hidden = false;
  }

  function guardarReglamentoElegido() {
    var p = MDS.proyecto.actual;
    if (!p) return null;
    var g = p.reglamento_elegido || {};
    var R = MDS.motores.regulacion;
    var datos = R.elegido(p.programa.temporada, p.programa.marco, {
      modalidad: p.programa.modalidad,
      categoria: p.programa.categoria,
      programa: p.programa.programa || null
    });
    if (!datos) {
      p.reglamento_elegido = null;
      p.reglamento = null;
      return null;
    }
    /* La decisión sobre la vigencia («Sí, continuar» / «No, cancelar») es de
     * la persona y no se recalcula: se conserva mientras siga siendo el MISMO
     * documento para la MISMA temporada, y se borra si cambia cualquiera de las
     * dos cosas. Un «sí» de 2018 sobre 2018 no es un «sí» sobre 2027, y sin
     * esta comprobación el guardado siguiente lo borraría y volvería a
     * preguntar una y otra vez. */
    if (datos.vigencia && g.vigencia &&
        g.vigencia.anio_documento === datos.vigencia.anio_documento &&
        g.vigencia.anio_temporada === datos.vigencia.anio_temporada) {
      datos.vigencia.decision = g.vigencia.decision;
      datos.vigencia.decided_en = g.vigencia.decided_en;
    }
    datos.elegido_en = g.elegido_en || (new Date()).toISOString().slice(0, 10);
    datos.elegido_manualmente = !!(g.elegido_manualmente ||
      (p.reglamento_elegido && p.reglamento_elegido.marco !== datos.marco));
    p.reglamento_elegido = datos;
    /* `p.reglamento` se sigue escribiendo porque hay informes y exportaciones
     * que lo leen; ahora con el contenido del reglamento ELEGIDO. */
    p.reglamento = {
      temporada: datos.temporada,
      version: datos.documento || datos.version || "",
      organizacion: datos.organizacion || "",
      estado: datos.estado || "",
      fecha_consulta: datos.fecha_consulta || null,
      fecha_documento: datos.fecha_documento || null,
      fuente: datos.fuente || "",
      url_documento: datos.url_documento || "",
      marco: datos.marco
    };
    return datos;
  }

  function abrirUltimoProyecto() {
    if (MDS.proyecto.actual) return true;  // ya hay proyecto abierto: no se toca
    try {
      var p = MDS.proyecto.cargar();       // sin id → el último guardado
      /* `cargar()` ya devuelve null si no hay nada, si está borrado o si el
         JSON no se puede leer. Aquí solo queda comprobar la forma mínima
         que `cargarProyectoUI()` necesita para no quedarse a medias. */
      if (!p || !p.id || !p.programa || !p.musica) return false;
      cargarProyectoUI(p.id);
      return !!MDS.proyecto.actual;
    } catch (e) {
      /* Un proyecto incompatible no debe impedir arrancar: la pantalla
         queda limpia y el guardado sigue en el navegador, intacto. */
      MDS.proyecto.actual = null;
      return false;
    }
  }

  /* Copias del servidor (J16c) que se mezclan en la lista de «Abrir…».
   * Estas dos variables NO estaban declaradas en ninguna parte: la primera
   * LECTURA (pintarFilasProyectos con uno o más proyectos guardados)
   * lanzaba `ReferenceError: _copiasServidor is not defined`, la pintura se
   * cortaba a media y «Abrir…» se quedaba sin filas ni aviso. La asignación
   * posterior desde consultarCopiasServidor creaba un global implícito, pero
   * solo si la llamada al servidor tenía éxito (y aquí llega después del
   * pintado). `null` significa «todavía no se ha preguntado al servidor». */
  var _listaServidor = null;
  var _copiasServidor = null;

  function pintarFilasProyectos(todas) {
    var ul = $("lista-proyectos");
    var aviso = $("lista-proyectos-aviso");
    if (!ul) return;
    var caja = $("caja-proyectos-guardados");
    if (caja) caja.hidden = false;

    ul.innerHTML = todas.map(function (x) {
      /* `_soloServidor`: metadato venido de LIST, no un proyecto de aquí:
       * su fila solo puede ofrecer traerlo, no abrirlo ni borrarlo. */
      var soloServidor = !!x._soloServidor;
      /* El índice guarda una copia del proyecto entero, así que la fecha
       * buena es `modificado` (lo refresca `guardar()`), no una que este
       * código tendría que inventar. Los metadatos del servidor traen su
       * `modificado` de fábrica. */
      var cuando = fechaCorta(x.modificado || x.creado || "");
      var resumen = [];
      if (x.programa && x.programa.temporada) resumen.push(x.programa.temporada);
      else if (x.temporada) resumen.push(x.temporada);
      if (x.reglamento_elegido && x.reglamento_elegido.organizacion) {
        resumen.push(x.reglamento_elegido.organizacion);
      } else if (x.marco) resumen.push(x.marco);
      var nTemas = (x.musica && x.musica.temas ? x.musica.temas.length : 0) ||
                   x.n_temas || 0;
      var tieneCopia = !!(_copiasServidor && _copiasServidor[x.id]);
      return "<li data-pid='" + esc(x.id) + "'>" +
        "<div><div><strong>" + esc(x.nombre ||
          T("proyecto.sinNombre", "(sin nombre)")) + "</strong></div>" +
        '<span class="ayuda">' +
        esc([resumen.join(" · "), cuando ? T("proyecto.guardadoEl", { f: cuando },
                                               "guardado el " + cuando) : null,
             soloServidor
               ? T("proyecto.soloServidor", "solo en el servidor")
               : T("proyecto.temasGuardados", { n: nTemas },
                   nTemas + " tema(s) en este equipo"),
             soloServidor
               ? T("proyecto.temasServidor", { n: nTemas },
                   nTemas + " tema(s) en el servidor")
               : (tieneCopia
                   ? T("proyecto.tieneCopia",
                       { f: fechaCorta(_copiasServidor[x.id]) },
                       "copia en el servidor del {f}")
                   : null)].filter(Boolean).join(" · ")) +
        "</span></div>" +
        '<div class="acciones">' +
        (soloServidor ? "" :
          "<button type='button' data-abrir='" + esc(x.id) + "'>" +
          esc(T("proyecto.abrirUno", "Abrir")) + "</button>") +
        (tieneCopia
          ? "<button type='button' data-traer='" + esc(x.id) + "' title='" +
            esc(T("proyecto.traerTitulo", "Traer la copia que está en el servidor")) + "'>" +
            esc(T("proyecto.traer", "Traer del servidor")) + "</button>" +
            (soloServidor ? "" :
             "<button type='button' class='peligro' data-borrar-copia='" +
             esc(x.id) + "'>" +
             esc(T("proyecto.borrarCopia", "Borrar copia")) + "</button>")
          : "") +
        (soloServidor ? "" :
          "<button type='button' class='peligro' data-borrar-proyecto='" + esc(x.id) + "'>" +
          esc(T("proyecto.borrarUno", "Borrar")) + "</button>") +
        "</div></li>";
    }).join("");

    ul.querySelectorAll("[data-abrir]").forEach(function (b) {
      b.onclick = function () {
        cargarProyectoUI(b.getAttribute("data-abrir"));
      };
    });
    ul.querySelectorAll("[data-traer]").forEach(function (b) {
      b.onclick = function () {
        traerCopiaServidor(b.getAttribute("data-traer"), function () {
          /* Con la copia traída el proyecto puede PASAR a estar en este
           * equipo: se repinta desde el índice fresco, no desde la lista
           * con la que se abrió la caja. */
          pintarFilasProyectos(MDS.proyecto.fusionarServidor(
            MDS.proyecto.lista(), _listaServidor));
        });
      };
    });
    ul.querySelectorAll("[data-borrar-copia]").forEach(function (b) {
      b.onclick = function () {
        confirmarBorrarCopiaServidor(b);
      };
    });
    ul.querySelectorAll("[data-borrar-proyecto]").forEach(function (b) {
      b.onclick = function () {
        confirmarBorrarProyecto(b);
      };
    });
    caja.hidden = false;
  }

  function confirmarBorrarProyecto(boton) {
    var id = boton.getAttribute("data-borrar-proyecto");
    var aviso = $("lista-proyectos-aviso");
    if (boton.getAttribute("data-confirmando") === "1") {
      /* `borrar()` devuelve true/false, no el nombre: el nombre se saca
       * ANTES de borrar, porque después ya no está en ninguna parte. */
      var guardado = null;
      MDS.proyecto.lista().forEach(function (x) {
        if (x.id === id) guardado = x.nombre || "";
      });
      var ok = MDS.proyecto.borrar(id);
      var mensaje = ok
        ? T("proyecto.borrado", { n: guardado ? ": " + guardado : "" },
            "Proyecto borrado" + (guardado ? ": " + guardado : "") + ".")
        : T("proyecto.noBorrado", "No se ha podido borrar ese proyecto.");
      if (MDS.proyecto.actual === null) pintarInfoProyecto();
      listaProyectos(mensaje);
      return;
    }
    if (aviso) {
      aviso.textContent = T("proyecto.confirmarBorrar",
        "Si vuelves a pulsar «Borrar» en ese proyecto se borra. Para dejarlo estar, no hagas nada más.");
    }
    boton.setAttribute("data-confirmando", "1");
    boton.textContent = T("proyecto.borrarSeguro", "¿Seguro? No");
    boton.focus();
  }

  function confirmarBorrarCopiaServidor(boton) {
    var id = boton.getAttribute("data-borrar-copia");
    var aviso = $("lista-proyectos-aviso");
    if (boton.getAttribute("data-confirmando") === "1") {
      fetch("api/proyectos", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Metodo": "DELETE" },
        body: JSON.stringify({ id: id })
      }).then(function (r) {
        return r.json().then(function (j) { return { http: r.status, j: j }; });
      }).then(function (x) {
        if (!x.j || !x.j.ok) {
          if (aviso) {
            aviso.className = "aviso aviso-error";
            aviso.textContent = T("proyecto.copiaNoBorrada",
              { e: (x.j && x.j.error) || "" },
              "No se pudo borrar la copia del servidor. " +
              ((x.j && x.j.error) || ""));
          }
          return;
        }
        /* Se olvida aquí mismo para que el repintado no la enseñe otra vez;
         * la LIST de la siguiente apertura lo confirmará igualmente. */
        if (_copiasServidor) delete _copiasServidor[id];
        if (_listaServidor) {
          _listaServidor = _listaServidor.filter(function (p) {
            return !p || p.id !== id;
          });
        }
        if (aviso) aviso.className = "aviso";
        listaProyectos(T("proyecto.copiaBorrada",
          "Copia borrada del servidor. El proyecto sigue en este equipo."));
      }).catch(function () {
        if (aviso) {
          aviso.className = "aviso aviso-error";
          aviso.textContent = T("proyecto.copiaSinServidor",
            "No se pudo contactar con el servidor.");
        }
      });
      return;
    }
    if (aviso) {
      aviso.className = "aviso";
      aviso.textContent = T("proyecto.confirmarBorrarCopia",
        "Si vuelves a pulsar «Borrar copia» se borra SOLO la copia que está en el servidor: el proyecto de este equipo sigue donde está. Para dejarlo estar, no hagas nada más.");
    }
    boton.setAttribute("data-confirmando", "1");
    boton.textContent = T("proyecto.borrarCopiaSeguro", "¿Seguro? Sí, borrarla");
    boton.focus();
  }

  /* Extensiones de audio que admite la aplicación.
   *
   * ESTA LISTA NO EXISTÍA. `esAudio()` la usaba y la constante no estaba
   * definida en ningún sitio, así que soltar un archivo en la pestaña lanzaba
   * `ReferenceError: EXT_AUDIO is not defined` y la importación moría ahí
   * mismo, sin canción y sin aviso. Junto con que `conectarArrastreGlobal()`
   * nunca se llamaba, el arrastrar y soltar estaba roto por partida doble.
   *
   * Es la misma lista de formatos que ya aceptan los selectores de archivos de
   * la aplicación, para que arrastrar y elegir no den resultados distintos. */
  var EXT_AUDIO = ["mp3", "wav", "wave", "ogg", "oga", "m4a", "aac",
                   "flac", "aif", "aiff", "aifc", "opus", "weba", "webm",
                   "mp4", "caf", "au", "snd", "wma"];

  /* ¿Es un archivo de audio?
   *
   * No lanza nunca. Antes, cualquier archivo sin tipo MIME conocido (que es lo
   * que pasa con muchos `.wav` y `.aiff` al arrastrarlos desde Finder en
   * macOS) se colaba en la rama de la extensión y reventaba. Ahora la lista
   * siempre está, y un `try` protege el resto por si algún día se llama con
   * algo raro. */
  function esAudio(file) {
    try {
      if (!file) return false;
      if (/^audio\//i.test(file.type || "")) return true;
      var m = /\.([a-z0-9]+)$/i.exec(file.name || "");
      if (!m) return false;
      return EXT_AUDIO.indexOf(m[1].toLowerCase()) >= 0;
    } catch (e) {
      return false;
    }
  }

  function partirArchivos(files) {
    var aceptados = [], rechazados = [];
    Array.prototype.slice.call(files || []).forEach(function (f) {
      (esAudio(f) ? aceptados : rechazados).push(f);
    });
    return { aceptados: aceptados, rechazados: rechazados };
  }

  function yaEstaEnProyecto(p, file) {
    return p.musica.temas.some(function (t) {
      return t.nombre === file.name && t.bytes === file.size;
    });
  }

  /* Arrastrar y soltar archivos de audio desde Finder.
   *
   * ESTA FUNCIÓN NO SE LLAMABA. Estaba escrita entera —con su caja, sus
   * mensajes y su llamada a `añadirArchivos`— pero nadie la invocó, así que
   * arrastrar un archivo no hacía absolutamente nada. El bug no era que
   * faltara el manejador `drop`: era que el manejador nunca llegó a registrarse.
   *
   * Se ha reforzado en tres cosas que faltaban:
   *
   *  1. Que el navegador NUNCA abra el archivo en otra pestaña si se suelta
   *     fuera de la zona buena. Antes, un `drop` que no llevaba archivos (o que
   *     caía sobre un campo de texto) pasaba sin `preventDefault()`, y el
   *     navegador se iba a la URL del archivo. Ahora se cancela siempre que hay
   *     algo soltándose encima.
   *  2. Un contador de archivos de verdad: `items.length` cuenta también los que no
   *     son archivos, así que el mensaje decía «3 archivos» y luego eran dos.
   *  3. Marca visual sobre la zona de Música mientras se arrastra, que es
   *     donde tiene sentido soltar. */
  function conectarArrastreGlobal() {
    if (document.body.dataset.arrastreConectado) return;
    document.body.dataset.arrastreConectado = "1";
    var caja = null;

    function esEscritura(ev) {
      var t = ev.target;
      if (!t || !t.tagName) return false;
      return t.tagName === "INPUT" || t.tagName === "TEXTAREA" ||
             t.isContentEditable === true;
    }

    /* Cuenta los archivos DE VERDAD. `items` incluye otros tipos de contenido
       (texto pegado, URLs), así que hay que filtrar por `kind === "file"`. */
    function contarArchivos(dt) {
      if (!dt) return 0;
      if (dt.items && dt.items.length) {
        var n = 0;
        for (var i = 0; i < dt.items.length; i++) {
          if (dt.items[i].kind === "file") n++;
        }
        if (n) return n;
      }
      return dt.files ? dt.files.length : 0;
    }

    function hayArchivos(ev) { return contarArchivos(ev.dataTransfer) > 0; }

    function sobreMusica(ev) {
      var t = ev.target;
      if (!t || !t.closest) return false;
      return !!t.closest("#sec-musica");
    }

    function mostrar(texto, valido) {
      if (!caja) {
        caja = document.createElement("div");
        caja.id = "arrastre-caja";
        document.body.appendChild(caja);
      }
      caja.textContent = texto;
      caja.className = "arrastre-caja " + (valido ? "arrastre-ok" : "arrastre-no");
    }

    function ocultar() {
      if (caja && caja.parentNode) caja.parentNode.removeChild(caja);
      caja = null;
      arrastrando = false;
      var sec = document.getElementById("sec-musica");
      if (sec) sec.classList.remove("soltando-aqui");
    }

    /* Profundidad del arrastre.
     *
     * Al entrar y salir de elementos ANIDADOS el navegador dispara una pareja
     * `dragenter`/`dragleave` por cada uno, así que con una simple bandera el
     * aviso parpadea. Con un contador se equilibra; el problema era que el
     * contador no existía y el aviso se quedaba pegado. */
    var arrastrando = false;
    var profundidad = 0;

    /* API mínima para que quien lo use pueda limpiar el arrastre
       sin conocer los manejadores: al cambiar de sección, el arrastre sigue
       vivo en el navegador y el `dragover` volvería a encender el aviso. */
    window.mdsLimpiarArrastre = function () {
      profundidad = 0;
      ocultar();
    };

    /* --- Al empezar a arrastrar: enciende el aviso global y marca Música --- */
    document.addEventListener("dragenter", function (ev) {
      if (!hayArchivos(ev)) return;
      profundidad++;
      arrastrando = true;
      var sec = document.getElementById("sec-musica");
      if (sec && sobreMusica(ev)) sec.classList.add("soltando-aqui");
    });

    document.addEventListener("dragover", function (ev) {
      /* Cancelar SIEMPRE mientras haya algo soltándose, aunque no sean
         archivos: sin esto, soltar fuera de la aplicación lleva al navegador a
         la página del archivo y se pierde el trabajo de un vistazo. Solo se
         excluye el arrastrar de texto dentro de un campo, que es otra cosa
         distinta y sí debe seguir funcionando. */
      if (esEscritura(ev)) return;
      ev.preventDefault();
      if (!hayArchivos(ev)) return;
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
      var n = contarArchivos(ev.dataTransfer);
      var sec = document.getElementById("sec-musica");
      if (sec) sec.classList.toggle("soltando-aqui", sobreMusica(ev));
      mostrar(sobreMusica(ev)
        ? T("musica.soltarAqui", { n: n }, "Suelta aquí para añadir {n} archivo(s)")
        : T("musica.soltarEnMusica", { n: n },
            "Arrastra hasta Música para añadir {n} archivo(s)"), true);
    });

    document.addEventListener("dragleave", function (ev) {
      /* Salir de un elemento hijo dispara `dragleave` aunque el puntero siga
       * dentro de la aplicación; por eso se mira el contador y no solo el
       * destino siguiente. Sin esto el aviso se apagaba a mitad de arrastre o,
       * al revés, se quedaba pegado. */
      profundidad = Math.max(0, profundidad - 1);
      if (profundidad > 0) return;
      /* El puntero pasó a otro elemento de la aplicación: si ya no estamos
       * sobre un destino válido, el aviso se retira. */
      ocultar();
    });

    document.addEventListener("dragend", ocultar);

    /* Se pierde el foco o se cancela el arrastre.
     *
     * `blur` ya estaba; se añade `dragend` en la ventana y un `drop` en el
     * cuerpo para cuando el archivo se suelta fuera de la aplicación: sin
     * alguno de esos el aviso se quedaba en pantalla. Se limpian los tres
     * caminos de salida reales. */
    window.addEventListener("blur", function () { profundidad = 0; ocultar(); });
    document.addEventListener("dragend", function () { profundidad = 0; ocultar(); });
    document.addEventListener("drop", function () { profundidad = 0; }, true);

    document.addEventListener("drop", function (ev) {
      if (esEscritura(ev)) return;
      ev.preventDefault();                       // pase lo que pase
      var n = hayArchivos(ev) ? contarArchivos(ev.dataTransfer) : 0;
      ocultar();
      if (!n) return;                            // no hay archivos: no hay nada que hacer

      var dt = ev.dataTransfer;
      var archivos = dt.files;
      if ((!archivos || !archivos.length) && dt.items) {
        var salida = [];
        for (var i = 0; i < dt.items.length; i++) {
          if (dt.items[i].kind === "file") {
            var f = dt.items[i].getAsFile();
            if (f) salida.push(f);
          }
        }
        archivos = salida;
      }
      if (archivos && archivos.length) {
        /* Que el gesto lleve a la sección donde se ve lo que acaba de
         * entrar: si no, el usuario suelta el archivo y no ve nada. */
        if (typeof navegar === "function") navegar("musica");
        var res = partirArchivos(archivos);
        if (res.rechazados.length) {
          var cajaAviso = $("estado-analisis");
          if (cajaAviso) {
            cajaAviso.textContent = T("musica.arrastreRechazados",
              { n: res.rechazados.length },
              "{n} archivo(s) no son audio y se han descartado.");
          }
        }
        if (res.aceptados.length) {
          añadirArchivos(res.aceptados);
        }
      }
    });
  }

  function ideaHTML(p) {
    var M = MDS.motores.idea;
    if (!M) return "";
    var r = M.parsear(p.musica.concepto || "");
    if (r.vacia) return "";

    var CAMPOS = ["programa", "duracion", "caracter", "energia", "estructura",
                  "estilo", "restriccion"];
    /* Las claves van escritas ENTERAS: concatenando el prefijo con el nombre
     * del campo el buscador de i18n veía una clave a medias y contaba una
     * sin definir. */
    var CLAVES = {
      programa: "idea.c.programa", duracion: "idea.c.duracion",
      caracter: "idea.c.caracter", energia: "idea.c.energia",
      estructura: "idea.c.estructura", estilo: "idea.c.estilo",
      restriccion: "idea.c.restriccion"
    };
    var porCampo = {};
    r.trazas.forEach(function (t) {
      (porCampo[t.campo] = porCampo[t.campo] || []).push(t.fragmento);
    });

    /* De dónde sale cada cosa, dicho antes de que se lea: lo de arriba es lo
     * que ha escrito la persona, MDS no añade criterios ni pregunta a la IA, y
     * el reglamento vive en su propia pestaña. Confundir las tres cosas es
     * como una propuesta acaba pareciendo una norma. */
    var h = "<li><strong>" + esc(T("idea.titulo", "Tu idea, en criterios")) +
            "</strong><br><span class=\"ayuda\">" +
            esc(T("idea.origen",
                  "Lo que has escrito tú, leído como criterios. SkateDS no añade nada, no pregunta a la IA y el reglamento se consulta aparte.",
                  "El que has escrit tu, llegat com a criteris. SkateDS no hi afegueix res, no pregunta a la IA i el reglament es consulta a part.")) +
            "</span></li>";
    CAMPOS.forEach(function (campo) {
      if (!porCampo[campo]) return;
      h += "<li>" + esc(T(CLAVES[campo], campo)) + ": <strong>" +
           esc(porCampo[campo].join(" · ")) + "</strong></li>";
    });
    if (r.sinEntender.length) {
      h += "<li>" + esc(T("idea.sinEntender",
                          { p: r.sinEntender.join(", ") },
                          "Sin interpretar: " + r.sinEntender.join(", "))) + "</li>";
    }

    var temas = p.musica.temas || [];
    if (!temas.length) return h;

    /* Tres cuentas y no una: lo que encaja del todo, lo que encaja pero no se
     * puede comprobar del todo, y lo que no encaja. Sumarlas en un solo
     * «2 de 2 encajan» era justo la mentira que el «?» intentaba evitar. */
    var encajan = 0, parciales = 0, descartados = 0;
    var lineas = "";
    temas.forEach(function (t) {
      var rc = M.comprobar(r.criterios, t);
      if (rc.encaja) encajan++;
      var dur = null;
      rc.motivos.forEach(function (m) { if (m.codigo === "duracion") dur = m; });
      var detalle = "";
      if (dur) {
        var par = String(dur.detalle).split("/");
        /* La reserva no pasa por las variables, así que se arma aquí. */
        detalle = dur.ok
          ? T("idea.motivo.duracion", { d: par[0] },
              "dura " + par[0] + " s")
          : T("idea.motivoNo.duracion", { d: par[0], b: par[1] },
              "dura " + par[0] + " s, no los " + par[1] + " s");
      }
      var faltan = rc.sinDatos.filter(function (x) {
        return ["duracion", "energia", "estructura", "caracter"].indexOf(x) >= 0;
      }).map(function (x) { return T(CLAVES[x], x); });
      /* Un ✓ con la mitad de los criterios sin comprobar no es un ✓: se
       * marca con «?» y se dice por qué. Marcar «✓» y luego listar los datos
       * que faltan es decir la verdad a medias. */
      var marca = rc.encaja ? (faltan.length ? "?" : "✓") : "✗";
      if (!rc.encaja) descartados++;
      else if (faltan.length) parciales++;
      lineas += "<li>" + marca + " " +
                esc(t.nombre || "") +
                (detalle ? " — " + esc(detalle) : "") +
                (faltan.length ? " — " + esc(T("idea.sinDatos",
                        { c: faltan.join(", ") }, "sin datos: " + faltan.join(", "))) : "") +
                (rc.encaja && faltan.length
                  ? " — " + esc(T("idea.parcial",
                        "no se puede comprobar del todo",
                        "no es pot comprovar del tot"))
                  : "") +
                "</li>";
    });
    /* Un ✓ o un ✗ es una COMPROBACIÓN con lo que hay en el proyecto, no una
     * decisión: se dice para que nadie lo lea como que MDS ha elegido. */
    h += "<li><span class=\"ayuda\">" +
         esc(T("idea.veredicto",
               "Lo de abajo es una comprobación con lo que hay en este proyecto, no una decisión: cuáles te sirven de verdad los eliges tú.",
               "Allò de sota és una comprovació amb el que hi ha en aquest projecte, no una decisió: quins et serveixen de debat els tries tu.")) +
         "</span></li>";
    /* El recuento va DESPUÉS de las líneas, que es donde ya se sabe cuántos
     * son parciales. */
    h += lineas;
    /* UNA sola línea con las tres cuentas: un titular «2 de 2 encajan» y debajo
     * «1 sin comprobar» se contradicen, y quien lee deprisa se queda con el
     * titular. */
    h += "<li><strong>" + esc(T("idea.encaja",
            { ok: encajan - parciales, parcial: parciales,
              no: descartados, t: temas.length },
            (encajan - parciales) + " de " + temas.length +
            " encajan del todo · " + parciales +
            " sin comprobar del todo · " + descartados + " no encajan")) +
         "</strong></li>";
    return h;
  }

  function plano(s) {
    return String(s === null || s === undefined ? "" : s)
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
  }

  function esCampoPrograma(campo) { return plano(campo) === "PROGRAMA"; }

  function tituloHomogeneo(txt) {
    var s = String(txt === null || txt === undefined ? "" : txt).trim();
    s = s.replace(/^\s*(?:§\s*)?\d+(?:\.\d+)*\s*[.\-–—:]\s*/, "");
    s = s.replace(/^[—–\-•·\s]+/, "");
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return T("reglamento.nom.campo", "Campo");
    /* Si viene entera en MAYÚSCULAS se pasa a frase normal; si no, sólo se
     * sube la primera letra (para no romper «Parejas de Artístico» ni las
     * siglas, que son nombres propios y se dejan como están). */
    var letras = s.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (letras && letras === letras.toUpperCase()) {
      s = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    } else {
      s = s.charAt(0).toUpperCase() + s.slice(1);
    }
    return s;
  }

  function tituloCampo(campo) {
    var k = CLAVE_CAMPO[plano(campo)];
    if (k) return T(k, tituloHomogeneo(campo));
    return tituloHomogeneo(campo);
  }

  function pintarCirculares(circulares) {
    var lista = Array.isArray(circulares) ? circulares : [];
    if (!lista.length) return "";
    var out = "<ul class='lista'>";
    lista.forEach(function (c) {
      if (!c || typeof c !== "object") { out += "<li>" + esc(c) + "</li>"; return; }
      var destino = c.url || c.url_listado || "";
      var etiqueta = c.codigo || c.titulo || destino;
      var resto = [];
      if (c.codigo && c.titulo) resto.push(esc(c.titulo));
      if (c.fecha) resto.push(esc(c.fecha));
      out += "<li>" +
        (destino
          ? "<a href='" + esc(destino) + "' target='_blank' rel='noopener'>" +
            esc(etiqueta) + "</a>"
          : esc(etiqueta)) +
        (resto.length ? " · " + resto.join(" · ") : "") +
        (c.texto ? " — " + esc(c.texto) : "") +
        (c.estado ? " " + est(c.estado) : "") +
        (!c.url && c.url_listado
          ? " <span class='ayuda'>" +
            T("reglamento.nom.sinFuente",
              "Documento sin enlace directo: se abre el listado oficial de circulares.") +
            "</span>"
          : "") +
        "</li>";
    });
    return out + "</ul>";
  }

  function cuentaApartados(html) {
    var n = 0, prof = 0;
    var re = /<details\b[^>]*>|<\/details>/g, m;
    while ((m = re.exec(html)) !== null) {
      if (m[0].charAt(1) === "/") { prof--; continue; }
      prof++;
      if (prof === 1) n++;
    }
    return n;
  }

  function nomResumen(txt) {
    var apartados = (txt.match(/<h4/g) || []).length;
    var tablas = (txt.match(/<table/g) || []).length;
    var listas = (txt.match(/<ul/g) || []).length;
    var partes = [];
    if (apartados) partes.push(apartados + (apartados === 1 ? " apartado" : " apartados"));
    if (tablas) partes.push(tablas + (tablas === 1 ? " tabla" : " tablas"));
    if (listas) partes.push(listas + (listas === 1 ? " lista" : " listas"));
    return partes.length ? partes.join(" · ") : "sin detalle";
  }

  function nomOrganismo(titulo, sub, cuerpo) {
    return '<details class="bloque-desplegable nom-org"><summary>' +
      '<span class="tarjeta-titulo">' + esc(titulo) + "</span>" +
      '<span class="tarjeta-sub">' + esc(sub) + "</span>" +
      "</summary><div class=\"dentro\">" + cuerpo + "</div></details>";
  }

  function nomApartado(titulo, cuerpo) {
    return '<details class="sub-bloque"><summary>' + esc(titulo) +
      "</summary><div class=\"dentro\">" + cuerpo + "</div></details>";
  }

  /* Señal «el proyecto ya ha cargado su contenido». Estaba SIN DECLARAR y
   * js/app.js va en modo estricto: la asignación lanzaba
   * `ReferenceError: proyectoCargaContenido is not defined` y abortaba
   * cargarProyectoUI() justo antes de refrescarTodo(), que así nunca se
   * ejecutaba al abrir un proyecto. */
  var proyectoCargaContenido = false;

  function marcarContenidoCargado() { proyectoCargaContenido = true; }

  function conectarToggleVersion() {
    var b = $("bloque-version");
    if (!b) return;
    b.addEventListener("toggle", function () {
      var esNuestro = versionAbiertaPorCodigo !== null &&
                      b.open === versionAbiertaPorCodigo;
      versionAbiertaPorCodigo = null;
      if (esNuestro) return;
      b.setAttribute("data-tocado", b.open ? "1" : "0");
    });
  }

  function mapaNivel(n) {
    return n === 1 ? T("reglamento.mapa.nivelSingular", "nivel")
                   : T("reglamento.mapa.nivelPlural", "niveles");
  }

  function mapaFed(n) {
    return n === 1 ? T("reglamento.mapa.fedSingular", "federación")
                   : T("reglamento.mapa.fedPlural", "federaciones");
  }

  function pintarVigencia(t) {
    var TAX = MDS.motores.taxonomia;
    var c = TAX.cuentas(t);
    var av = TAX.avisos(t);
    var d = MDS.regl.obtener(t);
    var meta = (d && d.meta) || {};

    /* Temporadas SIN datos: no ocupan sitio arriba, se nombran abajo. */
    var indice = (MDS.regl.indice && MDS.regl.indice.temporadas) || [];
    var vacias = indice.filter(function (x) {
      return x && x.id !== t && x.estado === "datos_pendientes";
    }).map(function (x) { return x.id; });

    var cab = '<span class="v-temp">' + esc(t) + "</span>" +
      '<span class="sep">·</span><span class="ok">' +
      esc(T("reglamento.mapa.activa", "activa")) + "</span>" +
      '<span class="sep largo">·</span><span class="largo">' + c.confirmados + " " +
      esc(T("reglamento.mapa.confirmados", "confirmados")) + "</span>" +
      '<span class="sep largo">·</span><span class="largo warn">' + c.pendientes +
      " " + esc(T("reglamento.mapa.pendientes", "pendientes")) + "</span>" +
      '<span class="sep">·</span><span class="warn">' + av.length + " " +
      esc(av.length === 1 ? T("reglamento.mapa.avisos", "avisos")
                          : T("reglamento.mapa.avisos", "avisos")) + "</span>";

    var det = '<div class="vig-detalle">' +
      "<div>" + esc(meta.version || meta.fuente || "") +
        (meta.fecha_consulta ? " · " + esc(T("reglamento.nom.consulta", "consulta")) +
          " " + esc(meta.fecha_consulta) : "") + "</div>" +
      '<div class="gris">' + c.nacionales + " " +
        esc(T("reglamento.rangosNacionales", "rangos nacionales")) + " · " +
        c.autonomicos + " " +
        esc(T("reglamento.rangosAutonomicos", "niveles autonómicos")) +
        " · " + c.filasNivel + " " + esc(mapaNivel(c.filasNivel)) +
        " de disciplina" +
        (c.filasCategoria ? " · " + c.filasCategoria + " requisitos por edad" : "") +
      "</div>";
    if (av.length) {
      det += "<ul>" + av.map(function (a) {
        return "<li>🕓 " + esc(a.texto) +
          (a.url ? ' <a href="' + esc(a.url) + '" target="_blank" rel="noopener">fuente</a>' : "") +
          "</li>";
      }).join("") + "</ul>";
    }
    if (vacias.length) {
      det += '<div class="gris" style="margin-top:6px">' +
        esc(T("reglamento.mapa.temporadasSinDatos", "Temporadas sin datos")) +
        ": " + esc(vacias.join(" · ")) + "</div>";
    }
    det += "</div>";

    return '<details class="vig"><summary>' + cab +
      /* El separador va en el marcado y no como margen del botón: así la
         separación no depende de una regla de CSS que se pueda quedar sin
         recargar y verse pegada. */
      '<span class="sep">·</span>' +
      '<button type="button" class="mas">' +
      esc(T("reglamento.mapa.verDetalle", "ver detalle")) + " ▾</button>" +
      "</summary>" + det + "</details>";
  }

  function pintarEje() {
    return '<div class="mapa-eje"><span class="rot">' +
      esc(T("reglamento.mapa.verPor", "Ver por")) + "</span>" +
      '<button type="button" data-eje="modalidad" class="' +
        (mapaReg.eje === "modalidad" ? "on" : "") + '">' +
        esc(T("reglamento.mapa.modalidad", "Modalidad")) + "</button>" +
      '<button type="button" data-eje="organismo" class="' +
        (mapaReg.eje === "organismo" ? "on" : "") + '">' +
        esc(T("reglamento.mapa.organismo", "Organismo")) + "</button></div>";
  }

  function filaMapa(op, opts) {
    var cab = "<span class=\"cabeza\">" +
      (opts.doc ? '<span class="doc">' + esc(opts.doc) + "</span>" : "") +
      '<span class="nom">' + esc(opts.nombre) + "</span>" +
      '<span class="flecha">' +
      (opts.abierta ? "▾" : "▸") + "</span></span>";
    var cuerpo = cab +
      (opts.cuentas ? '<span class="cuentas">' + esc(opts.cuentas) + "</span>" : "") +
      (opts.notaHTML ? '<span class="nota ' + (opts.notaClase || "info") + '">' +
        opts.notaHTML + "</span>"
        : opts.nota ? '<span class="nota ' + (opts.notaClase || "info") + '">' +
        esc(opts.nota) + "</span>" : "");
    return '<button type="button" class="mapa-fila' +
      (opts.alerta ? " alerta" : "") + '" aria-expanded="' +
      (opts.abierta ? "true" : "false") + '" ' + op + ">" + cuerpo + "</button>";
  }

  function textoRecuento(dis, r) {
    var partes = [];
    if (r.categorias) {
      partes.push(r.categorias + " " +
        esc(T("reglamento.mapa.cuentaCategorias", "categorías con duración")));
    }
    if (r.reglas) {
      partes.push(r.reglas + " " +
        esc(T("reglamento.mapa.cuentaReglas", "reglas musicales")));
    }
    if (r.sinAutonomicos) {
      partes.push(esc(T("reglamento.mapa.sinDatosAutonomicos",
                       "sin datos autonómicos")));
    } else {
      partes.push(r.niveles + " " + mapaNivel(r.niveles) + " en " +
        r.federaciones + " " + mapaFed(r.federaciones));
    }
    return partes.join(" · ");
  }

  function panelDisciplina(t, disClave) {
    var TAX = MDS.motores.taxonomia;
    var d = MDS.regl.obtener(t);
    var dis = TAX.disciplinaPorClave(t, disClave);
    if (!dis) return "";
    var r = TAX.recuento(t, disClave);
    var m = (d.modalidades || {})[dis.clave] || {};
    var docs = TAX.documentos(t);
    var oficial = docs.disciplinas.filter(function (x) {
      return x.titulo.indexOf(dis.documento) === 0;
    })[0];

    var h = '<div class="mapa-panel" data-panel-dis="' + esc(dis.clave) + '">' +
      '<div class="mapa-migas">' + esc(t) + " › " +
      esc(T("reglamento.mapa.modalidad", "Modalidad")) + " › <b>" +
      esc(dis.documento + " · " + dis.nombre) + "</b></div>" +
      "<h4>" + esc(dis.documento + " · " + dis.nombre) + "</h4>" +
      '<p class="sub">' + esc(textoRecuento(dis, r)) + "</p>";

    /* Las cuatro cosas que se pueden ir a mirar dentro. */
    var programas = m.programas || {};
    var nProg = Object.keys(programas).length;
    h += '<div class="mapa-mini">' +
      '<button type="button" data-ir="reg-' + esc(dis.clave) + '"><b>' +
        esc(T("reglamento.mapa.programas", "Programas")) + "</b><span>" +
        (nProg ? nProg + " · " + esc(Object.keys(programas).map(function (k2) {
          return programas[k2].nombre || k2;
        }).join(", ")) : "—") + "</span></button>" +
      '<button type="button" data-ir="reg-' + esc(dis.clave) + '"><b>' +
        esc(T("reglamento.mapa.categoriasDuracion", "Categorías con duración")) +
        "</b><span>" + r.categorias + "</span></button>" +
      '<button type="button" data-ir="reg-' + esc(dis.clave) + '"><b>' +
        esc(T("reglamento.mapa.reglas", "Reglas musicales")) + "</b><span>" +
        r.reglas + "</span></button>" +
      '<button type="button" data-ir="reg-nomenclatura"><b>' +
        esc(T("reglamento.mapa.nomenclatura", "Nomenclatura")) +
        "</b><span>" + esc(T("reglamento.mapa.verFicha", "Ver la ficha completa")) +
        "</span></button></div>";

    /* Show: sus dos categorías oficiales, que ya están en §7.7. */
    if (dis.clave === "show") {
      var subs = TAX.subcategoriasShow(t);
      if (subs.length) {
        h += '<div class="mapa-grupo">' +
          esc(T("reglamento.mapa.subShow", "Categorías oficiales de Show")) +
          "</div><div class=\"cuentas\" style=\"font-size:12.5px\">" +
          subs.map(function (s) {
            return "<code>" + esc(s.tag) + "</code> " + esc(s.nombre);
          }).join(" · ") + "</div>";
      }
    }

    /* Inline: el aviso de que solo hay reglamento, leído del menú oficial. */
    if (dis.clave === "pal") {
      h += '<div class="mapa-caja"><div class="t">' +
        esc(T("reglamento.mapa.huecoOficial", "Hueco conocido")) +
        "</div><div>" +
        esc(T("reglamento.mapa.sinCompeticion", "")) + "</div></div>";
    }

    /* Nivel nacional: los dos organismos que firman. */
    h += '<div class="mapa-grupo">' +
      esc(T("reglamento.mapa.nivelNacional", "Nivel nacional")) + "</div>";
    h += filaMapa('data-ir="reg-' + esc(dis.clave) + '"', {
      doc: oficial ? oficial.titulo.replace(/ — Official Regulation Artistic$/, "") : "",
      nombre: "World Skate",
      cuentas: oficial
        ? oficial.fecha_consulta + " · " +
          esc(T("reglamento.nom.consulta", "consulta"))
        : "",
      abierta: false
    });
    /* El aviso de la RFEP se pinta en su propia fila, leyendo el aviso real
       que devuelve el módulo. Antes se intentaba inyectarlo con un
       `replace` sobre el HTML ya montado, y eso desequilibraba las etiquetas
       y sacaba las federaciones fuera del panel. */
    var avR = TAX.avisos(t).filter(function (a) { return /RFEP/.test(a.texto); })[0];
    h += filaMapa('data-ir="reg-' + esc(dis.clave) + '"', {
      doc: "RFEP",
      nombre: T("app.basesEspana", "Bases España"),
      notaHTML: avR ? "🕓 " + esc(T("reglamento.mapa.rfepNota", "")) +
                (avR.url ? ' <a href="' + esc(avR.url) +
                  '" target="_blank" rel="noopener">' +
                  esc(T("reglamento.mapa.fuente", "fuente")) + "</a>" : "") : "",
      notaClase: "alerta",
      alerta: !!avR,
      abierta: false
    });

    /* Federaciones, ordenadas por número de niveles. */
    var feds = TAX.federacionesDe(t, dis.clave);
    if (feds.length) {
      h += '<div class="mapa-grupo">' +
        esc(T("reglamento.mapa.federaciones",
              "Federaciones · ordenadas por número de niveles")) + "</div>";
      feds.forEach(function (f) {
        var abierta = mapaReg.abiertaFed === dis.clave + "|" + f.id;
        h += filaMapa('data-dis="' + esc(dis.clave) + '" data-fed="' +
          esc(f.id) + '"', {
          nombre: f.nombre,
          cuentas: f.niveles + " " + mapaNivel(f.niveles) +
            (f.nombrePropio ? " · " + f.nombrePropio : ""),
          nota: f.esPendiente
            ? "🕓 " + (f.documento || T("reglamento.mapa.avisos", "avisos"))
            : "",
          notaClase: "alerta",
          alerta: !!f.esPendiente,
          abierta: abierta
        });
        if (abierta) h += panelFederacion(t, dis.clave, f.id);
      });
    } else {
      h += '<div class="mapa-caja"><div class="t">' +
        esc(T("reglamento.mapa.sinDatosAutonomicos", "sin datos autonómicos")) +
        '</div><div>' +
        esc(T("reglamento.mapa.sinDatosAutonomicosHelp", "")) + "</div></div>";
    }

    return h + "</div>";
  }

  function panelFederacion(t, disClave, fedId) {
    var TAX = MDS.motores.taxonomia;
    var d = MDS.regl.obtener(t);
    var a = (d.autonomicas || {})[fedId];
    if (!a) return "";
    var h = '<div class="mapa-panel" data-panel-fed="' + esc(fedId) + '">';
    /* El migas enseña por dónde se ha llegado: desde la disciplina o desde el
       organismo. Sin disciplina no se repite el nombre de la federación. */
    h += '<div class="mapa-migas">' + esc(t) + " › " +
      esc(T("reglamento.mapa.organismo", "Organismo")) +
      (disClave && TAX.disciplinaPorClave(t, disClave)
        ? " › " + esc(TAX.disciplinaPorClave(t, disClave).documento + " · " +
            TAX.disciplinaPorClave(t, disClave).nombre)
        : "") +
      " › <b>" + esc(a.nombre) + "</b></div>";
    h += "<h4>" + esc(a.nombre) + "</h4>";
    if (a.documento) {
      h += '<p class="sub">' + esc(a.documento);
      if (a.url_documento) {
        h += ' · <a href="' + esc(a.url_documento) + '" target="_blank" rel="noopener">' +
          esc(T("reglamento.mapa.abrirDocumento", "Abrir documento oficial")) +
          " ↗</a>";
      }
      h += "</p>";
    }
    if (a.niveles && a.niveles.fuente) {
      h += '<p class="sub">' + esc(a.niveles.fuente) + "</p>";
    }

    /* DISCIPLINAS CON NIVELES de esta federación (alias ya normalizados). */
    var subs = TAX.disciplinas(t).filter(function (dis) {
      return TAX.nivelesDe(d, fedId, dis.clave).length > 0;
    });
    h += '<div class="mapa-grupo">DISCIPLINAS CON NIVELES</div>';
    if (!subs.length) {
      h += '<div class="gris" style="font-size:12.5px">—</div>';
    }
    subs.forEach(function (dis) {
      var n = TAX.nivelesDe(d, fedId, dis.clave).length;
      /* data-solo-dis: son las disciplinas DE ESTA federación. Pulsar una
         abre o cierra solo la disciplina y deja la federación abierta; si no,
         al cerrarla se cerraría también la federación y se perdería el
         sitio de donde se vino. */
      h += filaMapa('data-dis="' + esc(dis.clave) + '" data-fed="' +
        esc(fedId) + '" data-solo-dis="1"', {
        doc: dis.documento, nombre: dis.nombre,
        cuentas: n + " " + mapaNivel(n),
        abierta: mapaReg.abiertaDis === dis.clave
      });
    });

    /* PROGRAMAS PROPIOS: lo que NO es disciplina, separado. */
    var propios = TAX.programasPropios(t, fedId);
    if (propios.length) {
      h += '<div class="mapa-caja"><div class="t">' +
        esc(T("reglamento.mapa.programasPropios", "")) + "</div>";
      propios.forEach(function (p) {
        h += "<div style=\"margin:6px 0\"><b>" + esc(p.titulo) + "</b>" +
          ' <span class="gris" style="font-size:11.5px">' + esc(p.que) + "</span>";
        if (p.filas.length) {
          h += '<div style="font-size:12px;margin-top:3px">' + p.filas.map(function (f2) {
            return esc(f2.etiqueta) + (f2.texto ? " — " + esc(f2.texto) : "");
          }).join(" · ") + "</div>";
        }
        if (p.nota) {
          h += '<div class="gris" style="font-size:11.5px">' + esc(p.nota) + "</div>";
        }
        h += "</div>";
      });
      h += "</div>";
    }

    h += '<p class="ayuda" style="margin:10px 0 0"><a href="#reg-auto-' +
      esc(fedId) + '" data-ir="reg-auto-' + esc(fedId) + '">' +
      esc(T("reglamento.mapa.verFicha", "Ver la ficha completa")) + "</a></p>";
    return h + "</div>";
  }

  function federationAbierta(fedId) {
    var k = mapaReg.abiertaFed;
    if (!k) return false;
    var i = k.indexOf("|");
    return (i < 0 ? k : k.slice(i + 1)) === fedId;
  }

  function vistaModalidad(t) {
    var TAX = MDS.motores.taxonomia;
    var dis = TAX.disciplinas(t);
    var h = '<div class="mapa-grupo">' +
      esc(T("reglamento.mapa.disciplinas", "")) + "</div>";
    dis.forEach(function (x) {
      var abierta = mapaReg.abiertaDis === x.clave;
      h += filaMapa('data-dis="' + esc(x.clave) + '"', {
        doc: x.documento,
        nombre: x.nombre,
        cuentas: textoRecuento(x, TAX.recuento(t, x.clave)),
        nota: x.clave === "pal"
          ? T("reglamento.mapa.sinCompeticion", "") : "",
        notaClase: "alerta",
        abierta: abierta
      });
      if (abierta) h += panelDisciplina(t, x.clave);
    });

    /* Las normas comunes: no son disciplinas, y se dice. */
    var docs = TAX.documentos(t);
    h += '<div class="mapa-caja"><div class="t">' +
      esc(T("reglamento.mapa.noDisciplinas", "No son disciplinas")) + "</div>" +
      "<ul><li><b>" +
      esc(T("reglamento.mapa.normasComunes", "")) + "</b><br>" +
      docs.comunes.concat(docs.sinDescarga).map(function (f) {
        return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' +
          esc(f.titulo) + "</a>" +
          (f.nota ? ' <span class="gris">(' + esc(f.nota) + ")</span>" : "");
      }).join("<br>") + "</li></ul>";
    if (docs.sinDescarga.length) {
      h += '<div class="gris" style="font-size:11.5px;margin-top:6px">' +
        esc(T("reglamento.mapa.listaDocumentos", "")
            .replace("{n}", docs.totalConDescarga)
            .replace("{d}", docs.disciplinas.length)
            .replace("{c}", docs.comunes.length)) + "</div>";
    }
    /* El hueco oficial de «Grupo», documentado y NO creado. */
    h += '<div class="gris" style="font-size:11.5px;margin-top:6px">' +
      esc(T("reglamento.mapa.huecoGrupo", "")) + "</div>";
    h += "</div>";
    return h;
  }

  function vistaOrganismo(t) {
    var TAX = MDS.motores.taxonomia;
    var d = MDS.regl.obtener(t);
    var docs = TAX.documentos(t);
    var h = "";

    h += '<div class="mapa-grupo">Internacional</div>';
    var ws = docs.disciplinas.filter(function (x) {
      return /^(Free|Pairs|Dance|Solo Dance|Quartets|Show|Precision|Inline)/.test(x.titulo);
    }).length;
    h += filaMapa('data-ir="reg-libre"', {
      nombre: "World Skate",
      cuentas: TAX.disciplinas(t).length + " " +
        esc(T("reglamento.mapa.disciplinasCorto", "disciplinas")) +
        " · " + esc(T("reglamento.mapa.listaDocumentos", "")
            .replace("{n}", docs.totalConDescarga)
            .replace("{d}", docs.disciplinas.length)
            .replace("{c}", docs.comunes.length)),
      abierta: false
    });

    h += '<div class="mapa-grupo">Nacional</div>';
    var avR = TAX.avisos(t).filter(function (a) { return /RFEP/.test(a.texto); })[0];
    h += filaMapa('data-ir="reg-libre"', {
      doc: "RFEP", nombre: T("app.basesEspana", "Bases España"),
      notaHTML: avR ? "🕓 " + esc(T("reglamento.mapa.rfepNota", "")) +
        (avR.url ? ' <a href="' + esc(avR.url) + '" target="_blank" rel="noopener">' +
          esc(T("reglamento.mapa.fuente", "fuente")) + "</a>" : "") : "",
      notaClase: "alerta", alerta: !!avR, abierta: false
    });

    /* Las 11 con datos, ordenadas por niveles (de más a menos). */
    var todas = Object.keys(d.autonomicas || {}).map(function (k) {
      var a = d.autonomicas[k];
      var nv = a.niveles || {};
      var n = 0;
      TAX.disciplinas(t).forEach(function (dis) {
        n += TAX.nivelesDe(d, k, dis.clave).length;
      });
      return { id: k, nombre: a.nombre, niveles: n,
               pend: nv.estado === "pendiente", documento: a.documento || "",
               url: a.url_documento || "" };
    });
    var conDatos = todas.filter(function (x) { return x.niveles > 0; })
                        .sort(function (x, y2) { return y2.niveles - x.niveles; });

    /* Las que NO tienen fuente localizada no están en `autonomicas` (no hay
       datos que traer): vienen en la nomenclatura, agrupadas en un solo
       bloque que las menciona a todas juntas, incluidas algunas que sí
       tienen ficha. Se separa el bloque por comas y se quita cada nombre
       que de verdad corresponde a una federación con datos. */
    var norm = function (s) {
      return String(s || "").toLowerCase().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\([^)]*\)/g, " ")
        .replace(/[^a-z0-9ñ ]/g, " ")
        .replace(/\s+/g, " ").trim();
    };
    var conocidos = conDatos.map(function (x) { return norm(x.nombre); })
      .concat(Object.keys(d.autonomicas || {}).map(function (k) {
        return norm((d.autonomicas[k] || {}).nombre);
      }));
    var coincideConUna = function (x) {
      var n = norm(x);
      if (!n) return false;
      return conocidos.some(function (c) { return c && (c.indexOf(n) >= 0 || n.indexOf(c) >= 0); });
    };
    var nom = (d.nomenclatura && d.nomenclatura.autonomicas) || [];
    var lump = nom.filter(function (a) { return a && a.id === "resto"; })[0];
    var sinFuente = [];
    if (lump && typeof lump.nombre === "string") {
      sinFuente = lump.nombre.split(",").map(function (x) { return x.trim(); })
        .filter(function (x) { return x && !coincideConUna(x); });
    }

    h += '<div class="mapa-grupo">Autonómicas · ' + conDatos.length +
      " con datos</div>";
    conDatos.forEach(function (f) {
      /* Una federación está abierta tanto si se llegó desde Organismo
         («org|gallega») como si se llegó desde una disciplina
         («solo_danza|gallega»): las dos vías son el mismo dato. */
      var abierta = federationAbierta(f.id);
      h += filaMapa('data-fed="' + esc(f.id) + '" data-via="org"', {
        nombre: f.nombre,
        cuentas: f.niveles + " " + mapaNivel(f.niveles),
        nota: f.pend ? "🕓 " + f.documento : "",
        notaClase: "alerta", alerta: !!f.pend, abierta: abierta
      });
      if (abierta) {
        h += panelFederacion(t, null, f.id);
        /* Y desde aquí se baja a la disciplina, que es el paso 4 del camino
           «Organismo -> federación -> disciplina -> dato». */
        if (mapaReg.abiertaDis) {
          var d2 = TAX.disciplinaPorClave(t, mapaReg.abiertaDis);
          if (d2 && TAX.nivelesDe(d, f.id, d2.clave).length) {
            h += '<div class="mapa-migas" style="margin:8px 0 0">↓</div>' +
                 panelDisciplina(t, d2.clave);
          }
        }
      }
    });

    if (sinFuente.length) {
      h += '<div class="mapa-caja"><div class="t">' +
        esc(T("reglamento.mapa.sinFuenteLocalizada", "Sin fuente localizada")) +
        " · " + sinFuente.length + "</div><ul><li>" +
        esc(sinFuente.join(" · ")) +
        "</li></ul><div class=\"gris\" style=\"font-size:11.5px\">" +
        esc(T("reglamento.mapa.sinFuenteNota", "")) + "</div></div>";
    }
    return h;
  }

  function filaRango(fila, extra) {
    /* extra: celdas ya montadas, y el texto por el que se puede buscar. */
    var estado = fila.estado || "";
    var buscable = (extra.buscable || "").toLowerCase();
    return '<tr class="fila-rango" data-estado="' + esc(estado) +
      '" data-texto="' + esc(buscable) + '">' +
      (extra.celdas || "") + "</tr>";
  }

  function pintarRangos(temporada, d) {
    var h = "";

    /* ---------- recuento, sin abrir nada ---------- */
    var nNacional = 0, nAuton = 0, pendNacional = 0, pendAuton = 0;
    var filas = [];

    var mods = MDS.motores.regulacion.modalidades(temporada);
    mods.forEach(function (m) {
      MDS.motores.regulacion.programas(temporada, m.id).forEach(function (prog) {
        MDS.motores.regulacion.categorias(temporada, m.id).forEach(function (cat) {
          var r = MDS.motores.regulacion.rango(temporada, cat, m.id, prog.id);
          if (!r || r.estado === "no_aplica") return;
          nNacional++;
          if (r.estado !== "confirmado") pendNacional++;
          filas.push({ tipo: "nacional", m: m, prog: prog, cat: cat, r: r });
        });
      });
    });

    var aut = d.autonomicas || {};
    Object.keys(aut).forEach(function (k) {
      var a = aut[k] || {};
      var niv = a.niveles || {};
      var nombres = niv.nombre_modalidad || null;
      Object.keys(niv).forEach(function (clave) {
        if (["nombre_modalidad", "fuente", "estado"].indexOf(clave) >= 0) return;
        var v = niv[clave];
        var lista = Array.isArray(v) ? v.filter(esFilaNivel) : [];
        lista.forEach(function (x) {
          nAuton++;
          if (x.estado && x.estado !== "confirmado") pendAuton++;
          filas.push({ tipo: "auton", fed: a, clave: clave,
                       etiqueta: nombreModalidad(clave, nombres), x: x });
        });
      });
    });

    if (!filas.length) {
      return "<p class='ayuda'>" +
        T("reglamento.rangosVacio", "Sin rangos de duración registrados.") +
        "</p>";
    }

    /* ---------- de dónde sale cada uno ---------- */
    h += "<p class='ayuda'>" +
      T("reglamento.rangosDeDonde",
        "Los rangos salen de dos reglamentos distintos, y por eso van " +
        "separados: del NACIONAL (los documentos de World Skate y de la " +
        "RFEP de la temporada) y del AUTONÓMICO (el reglamento de cada " +
        "federación, que es otro documento y puede decir otra cosa).") +
      "</p>";

    h += '<div class="norm-cifras">' +
      '<div><b>' + nNacional + "</b><span>" +
      T("reglamento.rangosNacionales", "rangos nacionales") + "</span></div>" +
      '<div><b>' + nAuton + "</b><span>" +
      T("reglamento.rangosAutonomicos", "niveles autonómicos") + "</span></div>" +
      '<div><b>' + (nNacional + nAuton - pendNacional - pendAuton) +
      "</b><span>" + T("reglamento.rangosConfirmados", "confirmados") +
      "</span></div>" +
      '<div><b>' + (pendNacional + pendAuton) + "</b><span>" +
      T("reglamento.rangosPendientes", "pendientes") + "</span></div>" +
      "</div>";

    /* ---------- filtros ---------- */
    h += '<div class="rangos-filtros">' +
      '<div class="rangos-chips" role="group">' +
      '<button type="button" class="chip chip-activo" data-rf="todos">' +
      T("reglamento.rangosTodos", "Todos") + " (" +
      (nNacional + nAuton) + ")</button>" +
      '<button type="button" class="chip" data-rf="confirmado">' +
      T("reglamento.rangosConfirmados", "confirmados") + " (" +
      (nNacional + nAuton - pendNacional - pendAuton) + ")</button>" +
      '<button type="button" class="chip" data-rf="pendiente">' +
      T("reglamento.rangosPendientes", "pendientes") + " (" +
      (pendNacional + pendAuton) + ")</button></div>" +
      '<input type="search" id="rangos-buscar" class="rangos-buscar" ' +
      'placeholder="' +
      esc(T("reglamento.rangosBuscar", "Buscar modalidad, categoría o nivel…")) +
      '" aria-label="' +
      esc(T("reglamento.rangosBuscar", "Buscar modalidad, categoría o nivel…")) +
      '">' +
      '<span class="rangos-cuenta" id="rangos-cuenta">' +
      (nNacional + nAuton) + " / " + (nNacional + nAuton) + "</span>" +
      "</div>";

    /* ---------- bloque nacional ---------- */
    var nacHtml = "";
    mods.forEach(function (m) {
      var dentro = "";
      MDS.motores.regulacion.programas(temporada, m.id).forEach(function (prog) {
        var cats = MDS.motores.regulacion.categorias(temporada, m.id);
        var hay = false;
        var t = "";
        cats.forEach(function (cat) {
          var r = MDS.motores.regulacion.rango(temporada, cat, m.id, prog.id);
          if (!r || r.estado === "no_aplica") return;
          hay = true;
          var rangoTxt = "—";
          if (r.estado === "confirmado") {
            rangoTxt = txt(r.min_s) + "–" + txt(r.max_s) +
              (r.tolerancia_s ? " ±" + r.tolerancia_s : "");
          } else if (r.estado === "pendiente_confirmacion") {
            rangoTxt = (r.detalle && r.detalle.valor_candidato_s
              ? txt(r.detalle.valor_candidato_s) + " " : "") +
              T("reglamento.candidato");
          }
          t += filaRango(r, {
            buscable: [m.nombre, prog.nombre, cat].join(" "),
            celdas: "<td>" + esc(cat) + "</td><td>" + rangoTxt + "</td><td>" +
              est(r.estado) + "</td><td><span class='ayuda'>" +
              esc(r.fuente || "oficial") + "</span></td>"
          });
        });
        if (!hay) return;
        dentro += subBloque(prog.nombre,
          "<table class='tabla'><tr><th>" +
          T("reglamento.thCategoria", "Categoría") + "</th><th>" +
          T("reglamento.thRango", "Rango") + "</th><th>" +
          T("reglamento.thEstado", "Estado") + "</th><th>" +
          T("reglamento.rangosFuente", "De qué documento") +
          "</th></tr>" + t + "</table>");
      });
      if (!dentro) return;
      nacHtml += '<details class="sub-bloque"><summary>' +
        esc(m.nombre) + "</summary><div class='dentro'>" + dentro +
        "</div></details>";
    });

    if (nacHtml) {
      h += '<details class="bloque-desplegable"><summary>' +
        '<span class="tarjeta-titulo">' +
        T("reglamento.rangosNacional", "Nacional — World Skate / RFEP") +
        "</span><span class='tarjeta-sub'>" + nNacional + " " +
        T("reglamento.rangosDe", "rangos") +
        "</span></summary><div class='dentro'>" + nacHtml +
        "</div></details>";
    }

    /* ---------- bloque autonómico ---------- */
    var autHtml = "";
    Object.keys(aut).forEach(function (k) {
      var a = aut[k] || {};
      var niv = a.niveles || {};
      var nombres = niv.nombre_modalidad || null;
      var dentro = "";
      var cuenta = 0;
      Object.keys(niv).forEach(function (clave) {
        if (["nombre_modalidad", "fuente", "estado"].indexOf(clave) >= 0) return;
        var v = niv[clave];
        var lista = Array.isArray(v) ? v.filter(esFilaNivel) : [];
        if (!lista.length) return;
        var t = "";
        lista.forEach(function (x) {
          cuenta++;
          var nombre = x.etiqueta || x.nivell;
          t += filaRango({ estado: x.estado || "confirmado" }, {
            buscable: [a.nombre, nombre, nombreModalidad(clave, nombres)].join(" "),
            celdas: "<td>" + esc(nombre) + "</td><td>" + celdaTiempo(x) +
              "</td><td>" + celdaIntervalo(x) + "</td><td>" +
              est(x.estado || "confirmado") + "</td>"
          });
        });
        dentro += subBloque(nombreModalidad(clave, nombres),
          "<table class='tabla'><tr><th>" +
          T("reglamento.rangosNivel", "Nivel") + "</th><th>" +
          T("reglamento.rangosDocumento", "Lo que dice el documento") +
          "</th><th>" + T("reglamento.rangosPermitido", "Permitido") +
          "</th><th>" + T("reglamento.thEstado", "Estado") +
          "</th></tr>" + t + "</table>");
      });
      if (!dentro) return;
      autHtml += '<details class="sub-bloque"><summary>' +
        esc(a.nombre || k) + "</summary><div class='dentro'>" +
        "<p class='ayuda'><strong>" +
        T("reglamento.rangosFuenteDoc", "Fuente") + ":</strong> " +
        esc(a.documento || niv.fuente || "—") + "</p>" +
        dentro + "</div></details>";
    });

    if (autHtml) {
      h += '<details class="bloque-desplegable"><summary>' +
        '<span class="tarjeta-titulo">' +
        T("reglamento.rangosAutonomico", "Autonómico — una federación cada una") +
        "</span><span class='tarjeta-sub'>" + nAuton + " " +
        T("reglamento.rangosNiveles", "niveles") +
        "</span></summary><div class='dentro'>" + autHtml +
        "</div></details>";
    }

    return h;
  }

  function conectarFiltrosRangos() {
    var cont = $("tabla-rangos");
    if (!cont) return;
    var chipActivo = "todos";
    var texto = "";

    function aplicar() {
      var visibles = 0;
      var todas = cont.querySelectorAll("tr.fila-rango");
      todas.forEach(function (f) {
        var okEstado = chipActivo === "todos" || f.getAttribute("data-estado") === chipActivo;
        var okTexto = !texto || (f.getAttribute("data-texto") || "").indexOf(texto) >= 0;
        var ver = okEstado && okTexto;
        f.style.display = ver ? "" : "none";
        if (ver) visibles++;
      });
      /* Un desplegable en el que no queda ninguna fila se cierra solo: es
         ruido ver modalitys enteras vacías. */
      cont.querySelectorAll("details").forEach(function (d) {
        var dentro = d.querySelector(".dentro");
        if (!dentro) return;
        var alguna = [].some.call(dentro.querySelectorAll("tr.fila-rango"),
          function (f) { return f.style.display !== "none"; });
        d.style.display = alguna ? "" : "none";
      });
      var c = $("rangos-cuenta");
      if (c) c.textContent = T('reglamento.rangosCuenta', { visibles: visibles, total: todas.length });
    }

    cont.querySelectorAll("[data-rf]").forEach(function (b) {
      b.onclick = function () {
        chipActivo = b.getAttribute("data-rf");
        cont.querySelectorAll("[data-rf]").forEach(function (o) {
          o.classList.toggle("chip-activo", o === b);
        });
        aplicar();
      };
    });
    var buscar = $("rangos-buscar");
    if (buscar) {
      buscar.oninput = function () {
        texto = buscar.value.trim().toLowerCase();
        aplicar();
      };
    }
    aplicar();
  }

  function pintarReglamentoElegido() {
    var caja = $("reglamento-elegido");
    if (!caja) return;
    var p = MDS.proyecto.actual;
    var g = p ? p.reglamento_elegido : null;
    if (!p) {
      caja.innerHTML = "<p class='ayuda'>" +
        esc(T("reglamento.elegidoSinProyecto",
              "No hay proyecto abierto: el reglamento se elige en el proyecto.")) + "</p>";
      return;
    }
    if (!g) {
      caja.innerHTML = "<p class='aviso'>" +
        esc(T("reglamento.elegidoVacio",
              "Este proyecto todavía no ha elegido reglamento. Elígelo en la sección Proyecto: temporada, federación, modalidad y categoría.")) +
        "</p>";
      return;
    }
    var h = "<ul class='lista'>";
    h += "<li><strong>" + esc(T("reglamento.elegidoQuien")) + ":</strong> " +
         esc(g.organizacion || g.marco) +
         (g.marco && g.marco !== "ws"
           ? " <span class='ayuda'>(" + esc(T("reglamento.elegidoFederacion")) + ")</span>"
           : "") + "</li>";
    h += "<li><strong>" + esc(T("reglamento.elegidoDocumento")) + ":</strong> " +
         (g.url_documento
           ? "<a href='" + esc(g.url_documento) + "' target='_blank' rel='noopener'>" +
             esc(g.documento || g.version || g.url_documento) + "</a>"
           : esc(g.documento || g.version || "—")) + "</li>";
    if (g.fuente) {
      h += "<li><strong>" + esc(T("reglamento.elegidoFuente")) + ":</strong> " +
           esc(g.fuente) + "</li>";
    }
    if (g.fecha_documento) {
      /* La vigencia se MUESTRA, no se juzga: que quien decide vea que un
       * dato es de 2018 es justamente de lo que se trata. */
      h += "<li><strong>" + esc(T("reglamento.elegidoVigencia")) + ":</strong> " +
           esc(String(g.fecha_documento)) +
           (g.fecha_consulta ? " · " + esc(T("reglamento.consultaEn",
                                              { f: g.fecha_consulta })) : "") +
           "</li>";
    } else if (g.fecha_consulta) {
      h += "<li><strong>" + esc(T("reglamento.elegidoVigencia")) + ":</strong> " +
           esc(T("reglamento.consultaEn", { f: g.fecha_consulta })) + "</li>";
    }
    if (g.modalidad) {
      h += "<li><strong>" + esc(T("reglamento.elegidoAmbito")) + ":</strong> " +
           esc(g.modalidad) + (g.categoria ? " · " + esc(g.categoria) : "") +
           (g.programa ? " · " + esc(g.programa) : "") + "</li>";
    }
    h += "<li><strong>" + esc(T("reglamento.elegidoEstado")) + ":</strong> " +
         esc(g.estado ? nombreEstado(g.estado) : "—") + " · " +
         esc(g.elegido_manualmente
               ? T("reglamento.elegidoAMano", "elegido a mano")
               : T("reglamento.elegidoPropuesto",
                   "propuesto por la app al elegir la temporada")) + "</li>";
    if (g.nota) {
      h += "<li class='ayuda'>" + esc(g.nota) + "</li>";
    }
    h += "</ul>";
    h += cajaVigencia(g);
    caja.innerHTML = h;
    conectarVigencia();
  }

  function servidorConsentido() {
    try { return localStorage.getItem("mds_copia_servidor") === "1"; }
    catch (e) { return false; }
  }

  function servidorConsentir() {
    try { localStorage.setItem("mds_copia_servidor", "1"); } catch (e) { /* */ }
  }

  function pedirConsentimientoCopia(caja) {
    caja.className = "aviso";
    caja.innerHTML =
      "<p><strong>" +
      esc(T("proyecto.copiaConsentirTitulo",
        "Enviar una copia de este proyecto al servidor")) + "</strong> " +
      esc(T("proyecto.copiaConsentir",
        "El proyecto seguirá guardándose en este equipo; esto es solo una copia más, en tu servidor. El audio viaja con la copia: al traerla a otro equipo se descarga también el sonido de cada tema (máximo 64 MB por tema). Puedes borrar la copia cuando quieras.")) +
      '</p><div class="botones">' +
      '<button type="button" class="primario" id="btn-copia-si">' +
      esc(T("proyecto.copiaSi", "Sí, guardar la copia")) + "</button> " +
      '<button type="button" id="btn-copia-no">' +
      esc(T("proyecto.copiaNo", "No, solo en este equipo")) + "</button></div>";
    caja.hidden = false;
  }

  function guardarCopiaEnServidor() {
    var p = MDS.proyecto.actual;
    var caja = $("guardar-aviso");
    if (!p || !caja) return;
    var seguir = function () {
      var copia = JSON.parse(JSON.stringify(p));
      /* El audio no es serializable, así que NO va dentro del JSON: se quita
       * explícitamente para que el tamaño enviado sea el real. Su BINARIO viaja
       * después, por separado y verificado, en subirAudiosDeProyecto(). */
      if (copia.musica && Array.isArray(copia.musica.temas)) {
        copia.musica.temas.forEach(function (t) { if (t) delete t.audio; });
      }
      if (copia.composicion && copia.musica) copia.composicion.temas = undefined;
      caja.className = "aviso";
      caja.textContent = T("proyecto.copiaGuardando",
                           "Guardando la copia en el servidor…");
      caja.hidden = false;
      fetch("api/proyectos", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Metodo": "SAVE" },
        body: JSON.stringify({ proyecto: copia })
      }).then(function (r) {
        return r.json().then(function (j) { return { http: r.status, j: j }; });
      }).then(function (x) {
        if (x.j && x.j.ok) {
          caja.textContent = T("proyecto.copiaAudioGuardando",
            "Copia del proyecto guardada. Guardando el audio en el servidor…");
          marcarCopiaServidor(p.id, x.j.modificado);
          pintarInfoProyecto();
          subirAudiosDeProyecto(p);
        } else {
          caja.className = "aviso aviso-error";
          caja.textContent = T("proyecto.copiaFallida",
            { e: (x.j && x.j.error) || "" },
            "No se pudo guardar la copia: " + ((x.j && x.j.error) || "error desconocido"));
        }
      }).catch(function () {
        caja.className = "aviso aviso-error";
        caja.textContent = T("proyecto.copiaSinServidor",
          "No se pudo contactar con el servidor. El proyecto sigue guardado en este equipo, que es donde se ha creado.");
      });
    };
    if (!servidorConsentido()) {
      pedirConsentimientoCopia(caja);
      if ($("btn-copia-si")) {
        $("btn-copia-si").onclick = function () { servidorConsentir(); seguir(); };
      }
      if ($("btn-copia-no")) {
        $("btn-copia-no").onclick = function () {
          caja.className = "aviso";
          caja.textContent = T("proyecto.copiaNoQuerida",
            "Entendido: el proyecto se queda solo en este equipo. Puedes volver a pedirlo cuando quieras.");
        };
      }
      return;
    }
    seguir();
  }

  function marcarCopiaServidor(id, fecha) {
    if (!_copiasServidor) _copiasServidor = {};
    _copiasServidor[id] = fecha || "";
  }

  /* Después de guardar el JSON del proyecto se sube su audio. Si el audio no
     pudo subir completo, el mensaje lo dice: la copia del proyecto existe, pero
     faltan binarios. El archivo local no se borra nunca aquí. */
  function subirAudiosDeProyecto(p) {
    var caja = $("guardar-aviso");
    if (!p || !window.MDS || !MDS.motores || !MDS.motores.audioNube) return;
    var temas = (p.musica && Array.isArray(p.musica.temas)) ? p.musica.temas : [];
    if (!temas.length) return;
    MDS.motores.audioNube.subirProyecto(p.id, temas).then(function (r) {
      if (!caja) return;
      var total = r.subidos + r.duplicados;
      if (r.fallos.length) {
        caja.className = "aviso aviso-error";
        caja.textContent = T("proyecto.copiaAudioParcial",
          { n: r.fallos.length },
          "La copia del proyecto está guardada, pero no se han podido subir " +
          "{n} audio(s). No se ha borrado nada de este equipo.");
        return;
      }
      caja.className = "aviso";
      caja.textContent = T("proyecto.copiaAudioGuardada",
        { n: total },
        "Copia del proyecto y de {n} audio(s) guardada en el servidor.");
    }).catch(function (e) {
      if (!caja) return;
      caja.className = "aviso aviso-error";
      caja.textContent = T("proyecto.copiaAudioFallo",
        { e: (e && e.message) || e },
        "La copia del proyecto está guardada, pero el audio no: {e}. " +
        "No se ha borrado nada de este equipo.");
    });
  }

  function consultarCopiasServidor() {
    return fetch("api/proyectos", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": "LIST" },
      body: "{}"
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok || !Array.isArray(j.proyectos)) return null;
      _listaServidor = j.proyectos;
      _copiasServidor = {};
      j.proyectos.forEach(function (x) { _copiasServidor[x.id] = x.modificado; });
      return _copiasServidor;
    }).catch(function () { return null; });
  }

  function traerCopiaServidor(id, alTerminar) {
    var caja = $("guardar-aviso");
    fetch("api/proyectos", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": "LOAD" },
      body: JSON.stringify({ id: id })
    }).then(function (r) {
      return r.json().then(function (j) { return { http: r.status, j: j }; });
    }).then(function (x) {
      if (!x.j || !x.j.ok || !x.j.proyecto) {
        if (caja) {
          caja.className = "aviso aviso-error";
          caja.textContent = T("proyecto.copiaNoEsta", { e: (x.j && x.j.error) || "" },
            "No hay copia en el servidor: " + ((x.j && x.j.error) || ""));
        }
        return;
      }
      var datos = x.j.proyecto;
      var texto = T("proyecto.copiaTraerAviso",
        { n: datos.nombre || "", f: x.j.modificado || "—" },
        "Se va a sustituir el contenido de «{n}» con la copia del servidor (guardada el {f}). El audio asociado al proyecto, si existe en el servidor, se descargará a este equipo.");
      if (!caja) { aplicarCopiaServidor(datos, alTerminar); return; }
      caja.className = "aviso";
      caja.innerHTML = "<p>" + esc(texto) + '</p><div class="botones">' +
        '<button type="button" class="primario" id="conf-traer-si">' +
        esc(T("proyecto.traerSi", "Sí, traerla")) + "</button> " +
        '<button type="button" id="conf-traer-no">' +
        esc(T("proyecto.traerNo", "Cancelar")) + "</button></div>";
      caja.hidden = false;
      var no = $("conf-traer-no");
      if (no) no.onclick = function () { caja.innerHTML = ""; };
      var si = $("conf-traer-si");
      if (si) si.onclick = function () { aplicarCopiaServidor(datos, alTerminar); };
    }).catch(function () {
      if (caja) {
        caja.className = "aviso aviso-error";
        caja.textContent = T("proyecto.copiaSinServidor",
          "No se pudo contactar con el servidor.");
      }
    });
  }

  function aplicarCopiaServidor(datos, alTerminar) {
    var caja = $("guardar-aviso");
    var fallo = function (detalle) {
      if (caja) {
        caja.className = "aviso aviso-error";
        caja.textContent = T("proyecto.traerFallo", { e: detalle || "" },
          "No se pudo abrir la copia del servidor en este equipo: " +
          (detalle || "error desconocido") +
          ". El proyecto que había aquí no se ha tocado.");
      }
    };
    /* J16c — Rescate: si el proyecto no está en este equipo, la copia del
     * servidor es la única fuente que queda, así que se crea aquí a partir
     * de ella ANTES de abrir. Antes de esto `cargar()` no encontraba nada y
     * la pantalla no decía ni sí ni no (peor aún: si había otro proyecto
     * abierto, se llegaba a mostrar «Copia traída» sin haber traído nada). */
    var enIndice = MDS.proyecto.lista().some(function (x) {
      return x && x.id === datos.id;
    });
    if (!enIndice) {
      var guardado = false;
      try { guardado = MDS.proyecto.guardar(datos); }
      catch (err) { guardado = false; }
      if (!guardado) {
        fallo(T("app.noGuardarCopia", "no se pudo guardar aquí la copia"));
        if (typeof alTerminar === "function") alTerminar();
        return;
      }
    }
    cargarProyectoUI(datos.id);
    if (MDS.proyecto.actual && MDS.proyecto.actual.id === datos.id) {
      guardarLocal();
      bajarAudiosDeProyecto(datos.id, alTerminar);
    } else {
      fallo(T("app.noAbrirProy", "no se pudo abrir el proyecto"));
      if (typeof alTerminar === "function") alTerminar();
    }
  }

  /* Recuperación REAL: además del JSON, baja los audios asociados al proyecto
     y sólo los guarda en IndexedDB si la firma y el tamaño coinciden. */
  function bajarAudiosDeProyecto(id, alTerminar) {
    var caja = $("guardar-aviso");
    var fin = function () {
      if (typeof alTerminar === "function") alTerminar();
    };
    if (!window.MDS || !MDS.motores || !MDS.motores.audioNube) {
      if (caja) {
        caja.className = "aviso";
        caja.textContent = T("proyecto.copiaTraida",
          "Copia traída.");
      }
      fin();
      return;
    }
    if (caja) {
      caja.className = "aviso";
      caja.textContent = T("proyecto.copiaAudioBajando",
        "Copia del proyecto traída. Buscando el audio en el servidor…");
    }
    MDS.motores.audioNube.bajarProyecto(id).then(function (r) {
      try { pintarTemas(); } catch (e) { /* repintado es cosmético */ }
      try { refrescarTodo(); } catch (e2) { /* refresco es cosmético */ }
      if (!caja) { fin(); return; }
      if (r.fallos.length) {
        caja.className = "aviso aviso-error";
        caja.textContent = T("proyecto.copiaTraidaAudioParcial",
          { n: r.fallos.length },
          "Copia traída, pero {n} audio(s) no se pudieron bajar. " +
          "El proyecto sigue abierto y no se ha perdido nada.");
      } else if (r.bajados > 0) {
        caja.className = "aviso";
        caja.textContent = T("proyecto.copiaTraidaAudio",
          { n: r.bajados },
          "Copia traída con {n} audio(s), lista para escuchar y editar.");
      } else {
        caja.className = "aviso";
        caja.textContent = T("proyecto.copiaTraidaSinAudio",
          "Copia traída. Este proyecto no tenía audio guardado en el servidor.");
      }
      fin();
    }, function (e) {
      if (caja) {
        caja.className = "aviso aviso-error";
        caja.textContent = T("proyecto.copiaAudioFalloBajada",
          { e: (e && e.message) || e },
          "Copia del proyecto traída, pero no se pudo bajar el audio: {e}. " +
          "El proyecto sigue abierto.");
      }
      fin();
    });
  }

  /* El motivo se calcula y se guarda en español (es un dato del proyecto).
   * Aquí se vuelve a montar con la traducción del idioma activo, para que no
   * salga en español en una interfaz traducida. */
  function motivoVigencia(v) {
    if (!v || !v.motivo) return "";
    if (v.anio_documento && v.anio_temporada) {
      return esc(T("reglamento.vigenciaMotivoAnios",
        {a: v.anio_documento, t: v.anio_temporada}));
    }
    return esc(T("reglamento.vigenciaMotivoSinFecha"));
  }

  function cajaVigencia(g) {
    var v = g.vigencia;
    if (!v || v.estado !== "sin_confirmar") return "";
    var decision = v.decision;
    if (decision === "si") {
      return '<div class="vigencia-box vigencia-si" id="caja-vigencia">' +
        "<p><strong>" + esc(T("reglamento.vigenciaAceptada",
          "Usas este material con la vigencia sin confirmar.")) + "</strong> " +
        motivoVigencia(v) + " " +
        esc(T("reglamento.vigenciaAceptadaCuando",
          { f: v.decided_en || "" },
          "Lo decidiste el {f}.")) + "</p>" +
        '<div class="botones"><button type="button" id="btn-vigencia-deshacer">' +
        esc(T("reglamento.vigenciaDeshacer", "Volver a preguntarme")) +
        "</button></div></div>";
    }
    if (decision === "no") {
      return '<div class="vigencia-box vigencia-no" id="caja-vigencia">' +
        "<p><strong>" + esc(T("reglamento.vigenciaRechazada",
          "Has dicho que no: este reglamento no se usa para validar.")) +
        "</strong> " + motivoVigencia(v) + " " +
        esc(T("reglamento.vigenciaPendiente",
          "La validación queda pendiente, y se ve por qué. Puedes cambiar de regulación o volver a decidir cuando quieras.")) +
        "</p>" +
        '<div class="botones"><button type="button" id="btn-vigencia-rehacer">' +
        esc(T("reglamento.vigenciaRehacer", "Volver a preguntarme")) +
        "</button></div></div>";
    }
    return '<div class="vigencia-box" id="caja-vigencia">' +
      "<p><strong>" + esc(T("reglamento.vigenciaPregunta",
        "Ojo: no está confirmado que este reglamento sea el de esta temporada.")) +
      "</strong> " + motivoVigencia(v) + "</p>" +
      "<p>" + esc(T("reglamento.vigenciaQuePasara",
        "Si dices que sí, se usará y quedará anotado que lo aceptaste. Si dices que no, el proyecto se queda pendiente y la validación no usa este reglamento.")) +
      "</p>" +
      '<div class="botones">' +
      '<button type="button" class="primario" id="btn-vigencia-si">' +
      esc(T("reglamento.vigenciaSi", "Sí, continuar")) + "</button>" +
      '<button type="button" id="btn-vigencia-no">' +
      esc(T("reglamento.vigenciaNo", "No, cancelar")) + "</button>" +
      "</div></div>";
  }

  function conectarVigencia() {
    var p = MDS.proyecto.actual;
    if (!p || !p.reglamento_elegido || !p.reglamento_elegido.vigencia) return;
    var v = p.reglamento_elegido.vigencia;
    function decidir(valor) {
      v.decision = valor;
      v.decided_en = new Date().toISOString().slice(0, 10);
      guardarLocal();
      /* Se repinta el recuadro DEL PROYECTO directamente y no a través de
       * `pintarReglamento()`: esa función sale pronto cuando la sección
       * Reglamento no tiene temporada de consulta, y entonces la caja se
       * quedaba con la pregunta puesta aunque la respuesta ya estuviera
       * guardada. Justo el caso de decidir desde otra pantalla. */
      pintarReglamentoElegido();
      pintarInfoProyecto();
      /* Si se acaba de decir que NO, la validación que hubiera en pantalla
       * estaba hecha con el material que ya no se admite: se rehace. Con un
       * SÍ no hace falta tocar nada, pero recargar tampoco hace daño. */
      if (valor === "no" && p.validacion) {
        p.validacion = null;
        if ($("estado-proyecto")) refrescarPie();
      }
    }
    if ($("btn-vigencia-si")) $("btn-vigencia-si").onclick = function () { decidir("si"); };
    if ($("btn-vigencia-no")) $("btn-vigencia-no").onclick = function () { decidir("no"); };
    if ($("btn-vigencia-deshacer")) {
      $("btn-vigencia-deshacer").onclick = function () { decidir(null); };
    }
    if ($("btn-vigencia-rehacer")) {
      $("btn-vigencia-rehacer").onclick = function () { decidir(null); };
    }
  }

  /* ---------- Textos de los motores, traducidos AL MOSTRAR ----------
   *
   * Los motores (cortes, analisis, tonalidad, composicion) devuelven sus
   * mensajes en español y, en el caso de `razon`, ese texto viaja GUARDADO en
   * el proyecto. Ni el motor ni el dato se tocan: aquí se traduce solo la
   * presentación, por patrón y con claves fijas. Lo que no se reconoce pasa
   * tal cual —mejor el texto del motor que una traducción adivinada—. */
  function textoEnPantalla(s) {
    if (typeof s !== "string" || !s) return s;
    var m;
    /* --- cortes.momentos(): motivos de rechazo --- */
    if (s === "No hay duración que buscar.")
      return T("cortes.sinDuracionBuscar", s);
    if (s === "El tema no está analizado.")
      return T("cortes.temaSinAnalizar", s);
    if (s === "El análisis no trae estructura: no se puede decidir.")
      return T("cortes.sinEstructura", s);
    m = /^Se piden (.+) s y la música solo dura (.+) s\.$/.exec(s);
    if (m) return T("cortes.sePiden", { x: m[1], y: m[2] }, s);
    /* --- motivos de cada candidato (cortes.motivosDe + puntos de analisis.js) --- */
    m = /^silencio natural de (.+) s$/.exec(s);
    if (m) return T("cortes.silencioNatural", { d: m[1] }, s);
    if (s === "segmento de intensidad alta")
      return T("cortes.segmentoPico", s);
    m = /^punto de corte (.+)$/.exec(s);
    if (m) {
      var tipo = { silencio: T("cortes.tipo.silencio", "silencio"),
                   estructura: T("cortes.tipo.estructura", "estructura"),
                   transicion: T("cortes.tipo.transicion", "transición") }[m[1]] || m[1];
      return T("cortes.puntoDeCorte", { tipo: tipo }, s);
    }
    m = /^cambio de sección \(([^)]+)\)(; ajustado al compás \(±(.+) s\))?$/.exec(s);
    if (m) {
      var etiq = { intro: T("cortes.etiqueta.intro", "intro"),
                   final: T("cortes.etiqueta.final", "final"),
                   pico: T("cortes.etiqueta.pico", "pico"),
                   desarrollo: T("cortes.etiqueta.desarrollo", "desarrollo") }[m[1]] || m[1];
      return m[2]
        ? T("cortes.cambioSeccionCompas", { seccion: etiq, d: m[3] }, s)
        : T("cortes.cambioSeccion", { seccion: etiq }, s);
    }
    m = /^cambio de intensidad (sube|baja) \((\d+) % del máximo\) sostenido y medido sobre el compás$/.exec(s);
    if (m) {
      var dir = (m[1] === "sube") ? T("cortes.dir.sube", "sube")
                                  : T("cortes.dir.baja", "baja");
      return T("cortes.cambioIntensidad", { dir: dir, pct: m[2] }, s);
    }
    /* --- notas de tonalidad (analisis.js / tonalidad.js), guardadas en el análisis --- */
    if (s === "Requiere análisis espectral armónico (motor Essentia u otro); el motor web no lo determina y NO se inventa.")
      return T("analisis.tonalidadPendienteNota", s);
    if (s === "Sin datos: silencio o audio demasiado corto.")
      return T("analisis.tonalidadSinDatos", s);
    /* --- errores de composicion.addFrag(), mostrados con alert() --- */
    if (s === "El fragmento debe terminar después de empezar")
      return T("analisis.fragFin", s);
    m = /^El fragmento sale del tema \(tema dura (.+) s\)$/.exec(s);
    if (m) return T("analisis.fragFueraTema", { d: m[1] }, s);
    /* --- error interno de reproducirComp() (Composición) --- */
    if (s === "Tema ausente")
      return T("composicion.temaAusente", s);
    /* --- mensajes y explicaciones de adaptacion.adaptar(), mostrados en la
     * sección Composición. Los mensajes pueden guardarse en
     * p.adaptaciones[].resumen, así que se traducen SOLO al mostrarlos. --- */
    if (s === "No hay rango oficial confirmado para esta combinación: no se adapta a ciegas. Consulta la sección Reglamento.")
      return T("adaptacion.sinRangoConfirmado", s);
    m = /^Composición actual: (.+) — excede el máximo \((.+)\) en (.+) s\.$/.exec(s);
    if (m) return T("adaptacion.excedeMaximo", { t: m[1], max: m[2], d: m[3] }, s);
    if (s === "Se proponen cortes en puntos musicales; NO se recorta por el segundo exacto salvo que tú lo elijas.")
      return T("adaptacion.cortesEnPuntos", s);
    m = /^Composición actual: (.+) — por debajo del mínimo \((.+)\); faltan (.+) s\.$/.exec(s);
    if (m) return T("adaptacion.bajoMinimo", { t: m[1], min: m[2], d: m[3] }, s);
    m = /^Dentro del rango pero pegado al límite \((.+) \/ (.+)–(.+)\)\.$/.exec(s);
    if (m) return T("adaptacion.pegadoAlLimite", { t: m[1], min: m[2], max: m[3] }, s);
    m = /^La duración \((.+)\) está dentro del rango permitido \((.+)–(.+)\)\.$/.exec(s);
    if (m) return T("adaptacion.dentroDelRango", { t: m[1], min: m[2], max: m[3] }, s);
    m = /^Recortar «(.+)» tras (.+) — punto musical: (.+)\.$/.exec(s);
    if (m) return T("adaptacion.recortarTras",
                    { tema: m[1], t: m[2], razon: textoEnPantalla(m[3]) }, s);
    m = /^Entrar en «(.+)» por (.+) — punto musical: (.+)\.$/.exec(s);
    if (m) return T("adaptacion.entrarPor",
                    { tema: m[1], t: m[2], razon: textoEnPantalla(m[3]) }, s);
    m = /^Corte seco en (.+) \(NO es un punto musical natural — solo si no hay mejor opción\)\.$/.exec(s);
    if (m) return T("adaptacion.corteSeco", { t: m[1] }, s);
    m = /^Alargar «(.+)» (.+) s hacia adelante \(el tema fuente tiene material suficiente\)\.$/.exec(s);
    if (m) return T("adaptacion.alargar", { tema: m[1], d: m[2] }, s);
    m = /^Repetir el fragmento de «(.+)» \(\+(.+) s\): extensión musical natural\.$/.exec(s);
    if (m) return T("adaptacion.repetir", { tema: m[1], d: m[2] }, s);
    if (s === "No hay material en los temas aportados para alcanzar el mínimo. Amplía fragmentos o añade música.")
      return T("adaptacion.sinMaterial", s);
    /* ---- Coreografía (Fase 11): razones generadas por coreografia.js e
     * ia.js. Se guardan en p.coreografia.propuestas y elementos[].nota,
     * así que aquí se traducen SOLO al mostrarlas (el dato guardado no se
     * reescribe). Los textos fijos («sección de máxima energía…»,
     * «inicio (sin marcadores)», «cierre de la composición»,
     * «comienzo de la música», «punto de mayor intensidad del arco»,
     * «cierre coherente con el clima», «propuesta IA» y las dos
     * estructuras de arco) los recoge la búsqueda inversa de abajo. */
    m = /^la energía sube \(Δ(.*)\)$/.exec(s);
    if (m) return T("coreo.razonEnergiaSube", { d: m[1] }, s);
    m = /^la energía baja \(Δ(.*)\)$/.exec(s);
    if (m) return T("coreo.razonEnergiaBaja", { d: m[1] }, s);
    m = /^cerca de (.*)$/.exec(s);
    if (m) return T("coreo.razonCerca",
                    { razon: textoEnPantalla(m[1]) }, s);
    m = /^en (\d+:\d\d): (.*)$/.exec(s);
    if (m) return T("coreo.razonEn",
                    { t: m[1], razon: textoEnPantalla(m[2]) }, s);
    m = /^bloque musical continuo de (\d+) s entre cambios \((.*)–(.*)\)$/.exec(s);
    if (m) return T("coreo.razonBloque", { d: m[1], a: m[2], b: m[3] }, s);
    m = /^entrada «(.*)» \((.*)\)$/.exec(s);
    if (m) return T("coreo.razonEntrada", { clima: m[1], mood: m[2] }, s);
    m = /^desarrollo del concepto (.*)$/.exec(s);
    if (m) return T("coreo.razonDesarrollo",
                    { estructura: textoEnPantalla(m[1]) }, s);
    /* ---- Validación (Fase 10): textos guardados en p.validacion ----
     * El motor genera nombre/detalle al validar y se guardan en el
     * proyecto; aquí se traducen al mostrar (el dato guardado no se
     * reescribe). */
    m = /^Música → primer movimiento \(máx (.*) s\)$/.exec(s);
    if (m) return T("validacion.nombreReg02ConMax", { max: m[1] }, s);
    m = /^Esta combinación no existe en la normativa \((.*)\)$/.exec(s);
    if (m) return T("validacion.reg01NoExiste",
                    { nota: textoEnPantalla(m[1]) }, s);
    m = /^Valor candidato (.*?) — mapeo por categoría PENDIENTE de confirmación\. ?(.*)$/.exec(s);
    if (m) return T("validacion.reg01Candidato",
                    { valor: m[1], nota: textoEnPantalla(m[2]) }, s);
    m = /^Composición (.*) fuera del rango (.*)–(.*)\. Excede en (.*) s → penalización orientativa 0,5 × (.*) = (.*) puntos \(MUS-02\)\. ?(.*)$/.exec(s);
    if (m) return T("validacion.reg01Fuera", {
                    dur: m[1], min: m[2], max: m[3], exced: m[4],
                    partes: m[5], pts: m[6], cola: textoEnPantalla(m[7]) }, s);
    m = /^Composición (.*) por debajo del mínimo (.*)\. Faltan (.*) s → penalización orientativa 0,5 × (.*) = (.*) puntos \(MUS-02\)\.$/.exec(s);
    if (m) return T("validacion.reg01Debajo", {
                    dur: m[1], min: m[2], falta: m[3], partes: m[4],
                    pts: m[5] }, s);
    m = /^Dentro del rango (.*)–(.*) pero a menos de 2 s del límite\.$/.exec(s);
    if (m) return T("validacion.reg01Limite", { min: m[1], max: m[2] }, s);
    m = /^(.*) dentro del rango (.*)–(.*)\.$/.exec(s);
    if (m) return T("validacion.reg01Dentro", { dur: m[1], min: m[2], max: m[3] }, s);
    m = /^(.*) s > (.*) s → penalización 0,5\.$/.exec(s);
    if (m) return T("validacion.reg02NoCumple", { v: m[1], max: m[2] }, s);
    m = /^(.*) s ≤ (.*) s\.$/.exec(s);
    if (m) return T("validacion.reg02Cumple", { v: m[1], max: m[2] }, s);
    m = /^Declarado (.*) uso\(s\)( de (.*) s)?: excede 2 usos o 10 s por uso\.$/.exec(s);
    if (m) return T("validacion.reg03NoCumple", {
                    veces: m[1],
                    segs: m[2] ? T("validacion.reg03Usos", { s: m[3] }, m[2]) : "" }, s);
    m = /^El reglamento elegido no publica duración para esta modalidad y categoría \((.*)\)\.$/.exec(s);
    if (m) {
      var parSD = m[1].split(" · ");
      return T("validacion.reglamentoSinDuracion", {
                temporada: parSD[0], modalidad: m[1].slice(parSD[0].length + 3),
                categoria: "" }, s);
    }
    /* REG-04: la única parte con dato pegado es «Tu tema va a …»; las
     * frases fijas (oficial + colas) las recoge la búsqueda inversa. */
    s = s.replace(/ Tu tema va a ([^.]*?)\./g, function (_t, x) {
      return T("validacion.bpmTema", { texto: x }, " Tu tema va a {texto}.");
    });
    /* Búsqueda inversa (Fase 10): un texto guardado que coincida con un
     * valor literal de cualquier diccionario se muestra en el idioma
     * activo. Solo presentación: el dato guardado no se reescribe. */
    var dicAct = (typeof window !== "undefined" && window.MDS &&
                  MDS.i18n && MDS.i18n.dic) || null;
    if (dicAct) {
      var langs = ["es", "ca", "gl", "eu"];
      for (var li = 0; li < langs.length; li++) {
        var dicL = dicAct[langs[li]] || {};
        for (var ck in dicL) {
          var vL = dicL[ck];
          if (typeof vL === "string" && vL.length >= 12 &&
              s.indexOf(vL) >= 0) {
            s = s.split(vL).join(T(ck, vL));
          }
        }
      }
    }
    return s;
  }

  /* Tipos de elemento de Coreografía: el valor interno y guardado es el
   * identificador en español («Inicio», «Clímax»…, que es también el
   * value de las <option> de sel-tipo-elem). Aquí solo se traduce la
   * presentación; el valor que se compara y persiste no cambia. */
  var TIPO_ELEM_CLAVE = {
    Inicio: "tipo.inicio", Elemento: "tipo.elemento",
    "Transición": "tipo.transicion", Traveling: "tipo.traveling",
    Secuencia: "tipo.secuencia", "Clímax": "tipo.climax",
    Cambio: "tipo.cambio", Final: "tipo.final"
  };
  function tipoTxt(v) {
    return (v && TIPO_ELEM_CLAVE[v]) ? T(TIPO_ELEM_CLAVE[v], v) : v;
  }

  /* Identificadores internos de propuesta de adaptación (tipo snake_case) que
   * se muestran en la tabla «Solución». Solo cambia la presentación: el valor
   * que se aplica y guarda sigue siendo el identificador. `ampliar_fuera` se
   * muestra tal cual (traducción dudosa, pendiente de decidir). */
  function tipoPropuestaTxt(tipo) {
    var mapa = {
      recortar_cola: T("composicion.prop.recortarCola", "recortar cola"),
      recortar_cabeza: T("composicion.prop.recortarCabeza", "recortar cabeza"),
      corte_forzado: T("composicion.prop.corteForzado", "corte forzado"),
      ampliar_cola: T("composicion.prop.ampliarCola", "ampliar cola"),
      repetir_fragmento: T("composicion.prop.repetirFragmento", "repetir fragmento")
    };
    return mapa[tipo] || tipo;
  }

  function buscarMomentos() {
    var caja = $("momentos-propuestos");
    if (!caja) return;
    var p = MDS.proyecto.actual;
    if (!p || !p.musica.temas.length) {
      caja.innerHTML = "<p class='ayuda'>" +
        esc(T("analisis.momentosSinTema",
              "Añade y analiza una música primero: sin análisis no hay intensidad que mirar.")) + "</p>";
      return;
    }
    /* Se trabaja sobre el tema que está elegido en el editor, que es donde
     * el usuario está mirando. Si no hay ninguno elegido —tras recargar puede
     * no haberlo—, se usa el último analizado, que es por el que se suele
     * estar trabajando; y no el primero de la lista, que puede ser una música
     * vieja de otro proyecto. */
    var sel = $("sel-tema-editor");
    var elegidoId = sel ? sel.value : "";
    var temas = p.musica.temas.filter(function (t) { return !!t.analisis; });
    var t = (elegidoId ? temas.filter(function (x) { return x.id === elegidoId; })[0] : null) ||
            temas[temas.length - 1] || null;
    if (!t) {
      caja.innerHTML = "<p class='ayuda'>" +
        esc(T("analisis.momentosSinAnalisis",
              "Ninguna música está analizada todavía. Pulsa «Analizar todos los temas».")) + "</p>";
      return;
    }
    var dur = edSegundos($("inp-momentos-dur").value);
    if (!(dur > 0)) {
      caja.innerHTML = "<p class='ayuda'>" +
        esc(T("analisis.momentosSinDuracion", "Escribe cuántos segundos necesita el elemento.")) + "</p>";
      return;
    }
    var r = MDS.motores.cortes.momentos(t.analisis, { duracion: dur, max: 6 });
    if (!r.ok) {
      caja.innerHTML = "<p class='aviso'>" +
        esc(textoEnPantalla(r.motivo)) + "</p>";
      return;
    }
    if (r.imposible) {
      caja.innerHTML = "<p class='aviso'>" +
        esc(textoEnPantalla(r.motivo)) + "</p>";
      return;
    }
    if (!r.candidatos.length) {
      caja.innerHTML = "<p class='ayuda'>" +
        esc(T("analisis.momentosNinguno",
              "No hay ningún tramo de esa duración con energía suficiente.")) + "</p>";
      return;
    }
    var h = "<p class='ayuda'>" +
      esc(T("analisis.momentosResultado",
            { tema: t.nombre, dur: r.objetivo, n: r.candidatos.length },
             "{n} propuesta(s) de {dur} s en «{tema}», de más intenso a menos. Elige tú.")) +
      "</p><ul class='lista'>";
    r.candidatos.forEach(function (c, i) {
      var pct = Math.round(c.intensidad * 100);
      h += "<li data-momento='" + i + "'>" +
        "<strong>" + esc(txt(c.t)) + "–" + esc(txt(c.fin)) + "</strong> " +
        "<span class='ayuda'>(" + esc(txt(c.duracion)) + " · " +
        esc(T("analisis.lblIntensidad", "intensidad")) + " " + pct + " %)</span> " +
        "<span class='ayuda'>" +
          esc(c.motivos.length
                ? c.motivos.slice(0, 2).map(textoEnPantalla).join("; ")
                : T("analisis.momentosSinMotivo", "sin cambio musical en ese trozo")) +
        "</span> " +
        "<button class='mini' data-ir-momento='" + i + "'>" +
          esc(el("editor.ir", "Ir")) + "</button> " +
        "<button class='mini' data-marcar-momento='" + i + "'>" +
          esc(T("analisis.momentosMarcar", "Marcar")) + "</button></li>";
    });
    h += "</ul>";
    caja.innerHTML = h;

    caja.querySelectorAll("[data-ir-momento]").forEach(function (b) {
      b.onclick = function () {
        var c = r.candidatos[+b.getAttribute("data-ir-momento")];
        if (!c) return;
        edIrAInstante(c.t);
      };
    });
    caja.querySelectorAll("[data-marcar-momento]").forEach(function (b) {
      b.onclick = function () {
        var c = r.candidatos[+b.getAttribute("data-marcar-momento")];
        if (!c) return;
        edIrAInstante(c.t);
        edPonerMarcadorEn(c.t, T("analisis.momentosEtiqueta",
                               { t: txt(c.t) }, "Momento {t}"));
        pintarAnalisis();
      };
    });
  }

  function edIrAInstante(t) {
    var E = edMotor();
    navegar("musica");
    if (!E || !ed.estado) { edAviso(el("editor.analizaPrimero"), true); return; }
    E.moverCursor(ed.estado, t, false);
    E.verCursor(ed.estado);
    pintarCanvas();
  }

  function edPonerMarcadorEn(t, etiqueta) {
    var E = edMotor();
    if (!E || !ed.estado) { edAviso(el("editor.analizaPrimero"), true); return; }
    E.limpiarSeleccion(ed.estado);
    E.moverCursor(ed.estado, t, false);
    var campo = $("inp-marcador-etiqueta");
    if (campo && etiqueta) {
      campo.value = etiqueta;
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    }
    edPonerMarcador();
  }

  function exportarMontaje(formato) {
    var E = edMotor();
    var EXP = MDS.motores.exportacion;
    if (!E || !ed.montaje || !EXP) return;
    var esMp3 = (formato !== "wav");
    if (esMp3 && !EXP.disponibleMp3()) {
      edAviso(T("editor.sinMp3", "No se ha podido cargar el codificador MP3. Se exportará en WAV."), true);
      esMp3 = false;
    }
    var btn = $(esMp3 ? "ed-exportar-mp3" : "ed-exportar-wav");
    var estado = $("ed-exportar-estado");
    var textoBoton = btn ? btn.textContent : "";
    if (btn) btn.disabled = true;
    if (estado) estado.textContent = T("editor.renderizando", "Renderizando… 0 %");

    function progreso(fr) {
      if (estado) {
        estado.textContent = T("editor.renderizando", { n: Math.round(fr * 100) },
             "Renderizando… {n} %");
      }
    }
    edRenderMontaje(progreso).then(function (buf) {
      if (!esMp3) {
        var wav = EXP.audioBufferAWav(buf);
        return {
          blob: new Blob([wav], { type: "audio/wav" }),
          nombre: (edTema() ? edTema().nombre : "montaje").replace(/\.[^.]+$/, "") + "_montaje.wav",
          informe: buf.informe
        };
      }
      /* `audioBufferAMp3` es síncrono y puede lanzar. Va dentro del then, así
       * que el error lo recoge la cadena. */
      var blob = EXP.audioBufferAMp3(buf, 128);
      return {
        blob: blob,
        nombre: (edTema() ? edTema().nombre : "montaje").replace(/\.[^.]+$/, "") + "_montaje.mp3",
        informe: buf.informe
      };
    }).then(function (r) {
      descargar(r.blob, r.nombre);
      if (estado) {
        var avisos = (r.informe && r.informe.omitidos && r.informe.omitidos.length)
          ? T("editor.exportadoConAviso", { n: r.informe.omitidos.length },
             "Descargado, con {n} trozo(s) recortados.")
          : T("editor.exportado", "Descargado.");
        estado.textContent = avisos;
      }
      edAviso(avisosTexto(r.informe), !!(r.informe && r.informe.omitidos &&
                                          r.informe.omitidos.length));
    }).catch(function (e) {
      if (estado) estado.textContent = T("editor.errorExportar", { err: (e && e.message) || e },
             "No se pudo exportar: {err}");
      edAviso(T("editor.errorExportar", { err: (e && e.message) || e },
             "No se pudo exportar: {err}"), true);
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = textoBoton; }
    });
  }

  function avisosTexto(informe) {
    if (!informe || !informe.omitidos || !informe.omitidos.length) {
      return T("editor.exportado", "El montaje se ha descargado.");
    }
    var s = T("editor.exportado", "El montaje se ha descargado.");
    informe.omitidos.forEach(function (o) {
      s += " " + T("editor.trozoRecortado",
                   "El trozo {n} se ha recortado: la música original se acaba antes ({s} s).",
                   { n: o.pieza + 1, s: Math.round((o.segundos || 0) * 100) / 100 });
    });
    return s;
  }

  function relojesParaValidacion() {
    var p = MDS.proyecto.actual;
    if (!p || !MDS.motores.reloj) return [];
    return ((p.musica && p.musica.temas) || [])
      .filter(function (t) { return !!t.analisis; })
      .map(function (t) {
        var r = relojDe(t);
        if (!r) return null;
        return {
          tema: t.nombre,
          valor: r.tempo.valor,
          compas: r.compas.valor,
          origen: r.tempo.origen,
          fiable: MDS.motores.reloj.esFiable(r),
          avisos: r.avisos.map(function (a) { return a.codigo; }),
          resumen: r.tempo.valor === null ? "sin pulso"
            : ORIGEN_TXT(r.tempo.origen)
        };
      })
      .filter(Boolean);
  }



  function marcoNombre(id) {
    var t = $("sel-temporada").value;
    var lista = (t && MDS.motores.regulacion.marcos(t)) || [];
    var m = lista.filter(function (x) { return x.id === (id || "ws"); })[0];
    return m ? m.nombre : (id || "ws");
  }

  /* ¿Proyecto recién creado en esta sesión y todavía sin guardar con el
   * botón «Guardar»? Mientras sea así, el cuadro de información enseña «—»
   * en TODOS los campos (fechas, temporada, tipo, programa, reglamento y
   * contadores): aún no son datos reales de un guardado. Al guardar —o al
   * abrir un proyecto ya persistido— se vuelven a pintar los valores de
   * verdad. Solo es presentación: la creación y el autoguardado de fondo no
   * se tocan. */
  var proyectoNuevoSinGuardar = false;

  function pintarInfoProyecto() {
    var p = MDS.proyecto.actual;
    if (!p) {
      $("info-proyecto").innerHTML = '<p class="ayuda" data-i18n="proyecto.sinProyectoActivo">' +
        esc(T("proyecto.sinProyectoActivo", "Sin proyecto activo.")) + "</p>";
      return;
    }
    if (proyectoNuevoSinGuardar) {
      /* Proyecto nuevo sin guardar: todos los campos en «—». Las etiquetas
       * y los separadores salen del diccionario del idioma activo. */
      var hp = "<ul class='lista'>";
      hp += "<li>" + esc(T("proyecto.creadoModificado",
          { creado: "—", modificado: "—" })) + "</li>";
      hp += "<li>" + esc(T("proyecto.temporadaTipo",
          { temporada: "—", tipo: "—" })) + "</li>";
      hp += "<li>" + esc(T("proyecto.programaCategoria",
          { programa: "—", categoria: "—", modalidad: "—" })) + "</li>";
      hp += "<li>" + esc(T("resultado.reglamento", "Reglamento utilizado")) +
            ": —</li>";
      hp += "<li>" + esc(T("proyecto.temas", { temas: "—" })) + " · " +
           esc(T("proyecto.fragmentos", { fragmentos: "—" })) + " · " +
           esc(T("proyecto.elementosCoreografia", { elementos: "—" })) +
           "</li>";
      hp += "</ul>";
      $("info-proyecto").innerHTML = hp;
      return;
    }
    /* Cada línea va por T() con reserva: los valores dinámicos (fechas,
     * temporada, tipo, contadores…) son los de siempre y los separadores y
     * etiquetas salen del diccionario del idioma activo. Los guiones «—» de
     * campo vacío se conservan. */
    var creado = p.creado.slice(0, 10);
    var modificado = p.modificado.slice(0, 16).replace("T", " ");
    var h = "<ul class='lista'>";
    h += "<li>" + esc(T("proyecto.creadoModificado",
        { creado: creado, modificado: modificado },
        "Creado: " + creado + " · modificado: " + modificado)) + "</li>";
    h += "<li>" + esc(T("proyecto.temporadaTipo",
        { temporada: p.programa.temporada || "—", tipo: marcoNombre(p.programa.marco) },
        "Temporada: " + (p.programa.temporada || "—") + " · Tipo: " +
        marcoNombre(p.programa.marco))) + "</li>";
    h += "<li>" + esc(T("proyecto.programaCategoria",
        { programa: p.programa.programa || "—",
          categoria: p.programa.categoria || "—",
          modalidad: p.programa.modalidad || "—" },
        "Programa: " + (p.programa.programa || "—") + " · categoría: " +
        (p.programa.categoria || "—") + " · modalidad: " +
        (p.programa.modalidad || "—"))) + "</li>";
    if (p.reglamento) {
      var version = p.reglamento.version ||
        T("reglamento.nombreGenerico", { t: p.reglamento.temporada },
          "Reglamento de patinaje artístico " + p.reglamento.temporada);
      h += "<li>" + esc(T("resultado.reglamento", "Reglamento utilizado")) +
           ": " +
           esc(version) +
           (p.reglamento.fecha_consulta
              ? " · " + esc(T("proyecto.regConsulta",
                              { f: p.reglamento.fecha_consulta },
                              "consulta " + p.reglamento.fecha_consulta))
              : "") +
           "</li>";
    }
    h += "<li>" + esc(T("proyecto.temas", { temas: p.musica.temas.length },
                        "Temas: " + p.musica.temas.length)) + " · " +
         esc(T("proyecto.fragmentos", { fragmentos: p.composicion.fragmentos.length },
               "fragmentos: " + p.composicion.fragmentos.length)) + " · " +
         esc(T("proyecto.elementosCoreografia", { elementos: p.coreografia.elementos.length },
               "elementos coreografía: " + p.coreografia.elementos.length)) + "</li>";
    h += "</ul>";
    $("info-proyecto").innerHTML = h;
  }

  /* ================= CAPA ADMIN DE DATOS REGLAMENTARIOS =================
   * Los .js oficiales son la base y NO se tocan. El administrador puede
   * escribir una capa encima (reglamentos/<año>/admin.json) con duraciones,
   * exclusiones y notas. Se aplica al cargar la temporada. */
  function aplicarCapaAdmin(temporada, capa) {
    if (!temporada || !capa) return false;
    var d = MDS.regl && MDS.regl.obtener ? MDS.regl.obtener(temporada) : null;
    if (!d) return false;
    var cambios = 0;
    var dur = capa.duracion || {};
    Object.keys(dur).forEach(function (mid) {
      var mod = d.modalidades[mid];
      if (!mod) return;
      Object.keys(dur[mid] || {}).forEach(function (pid) {
        var prog = mod.programas && mod.programas[pid];
        if (!prog) return;
        prog.duracion = prog.duracion || {};
        Object.keys(dur[mid][pid] || {}).forEach(function (cat) {
          var v = dur[mid][pid][cat] || {};
          var base = prog.duracion[cat] || {};
          var obj = (v.objetivo_s !== undefined && v.objetivo_s !== null)
            ? Number(v.objetivo_s) : base.objetivo_s;
          var tol = (v.tolerancia_s !== undefined && v.tolerancia_s !== null)
            ? Number(v.tolerancia_s) : base.tolerancia_s;
          prog.duracion[cat] = {
            objetivo_s: obj,
            tolerancia_s: tol,
            min_s: (obj === undefined || obj === null) ? undefined : obj - tol,
            max_s: (obj === undefined || obj === null) ? undefined : obj + tol,
            estado: v.estado || base.estado || "confirmado",
            fuente: v.fuente || base.fuente || "capa del administrador",
            fecha_verificacion: v.fecha_verificacion || base.fecha_verificacion || "",
            origen_admin: true
          };
          cambios++;
        });
      });
    });
    (capa.no_aplica || []).forEach(function (x) {
      var mod = d.modalidades[x.modalidad];
      var prog = mod && mod.programas && mod.programas[x.programa];
      if (!prog) return;
      prog.no_aplica = prog.no_aplica || [];
      if (prog.no_aplica.indexOf(x.categoria) === -1) prog.no_aplica.push(x.categoria);
      prog.no_aplica_nota = x.motivo || prog.no_aplica_nota || "";
      cambios++;
    });
    (capa.pendientes || []).forEach(function (x) {
      if (!x.texto) return;
      d.pendientes.push({
        texto: x.texto, url: x.url || "",
        fecha_consulta: x.fecha_consulta || "",
        estado: x.estado || "pendiente", origen_admin: true
      });
      cambios++;
    });
    if (capa.notas) {
      d.notas_admin = d.notas_admin || {};
      Object.keys(capa.notas).forEach(function (k) { d.notas_admin[k] = capa.notas[k]; });
    }
    return cambios > 0;
  }

  function cargarCapaAdmin(temporada, luego) {
    if (!temporada) { if (luego) luego(false); return; }
    var base = "reglamentos/" + encodeURIComponent(temporada) + "/";
    var pedir = function (f) {
      return fetch(base + f).then(function (r) {
        return r.ok ? r.json() : null;
      }).catch(function () { return null; });
    };
    Promise.all([pedir("admin.json"), pedir("nomenclatura_admin.json"),
                 pedir("reglas_admin.json")])
      .then(function (res) {
        var cambio = aplicarCapaAdmin(temporada, res[0]);
        if (res[1]) cambio = aplicarNomenclaturaAdmin(temporada, res[1]) || cambio;
        if (res[2]) cambio = aplicarReglasAdmin(temporada, res[2]) || cambio;
        if (cambio) refrescarTodo();
        if (luego) luego(cambio);
      })
      .catch(function () { if (luego) luego(false); });
  }

  /* Mezcla una capa de nomenclatura encima de la oficial (por elemento). */
  function aplicarNomenclaturaAdmin(temporada, capa) {
    var d = MDS.regl && MDS.regl.obtener ? MDS.regl.obtener(temporada) : null;
    if (!d || !d.nomenclatura) return false;
    var cambios = 0;
    var destino = d.nomenclatura;
    if (Array.isArray(capa.autonomicas)) {
      capa.autonomicas.forEach(function (parche) {
        var actual = (destino.autonomicas || []).filter(function (a) {
          return a.id === parche.id;
        })[0];
        if (!actual) {
          destino.autonomicas = destino.autonomicas || [];
          destino.autonomicas.push(parche);
        } else {
          Object.keys(parche).forEach(function (k) { actual[k] = parche[k]; });
        }
        cambios++;
      });
    }
    Object.keys(capa).forEach(function (k) {
      if (k === "autonomicas") return;
      if (destino[k] && typeof destino[k] === "object" && !Array.isArray(destino[k]) &&
          capa[k] && typeof capa[k] === "object" && !Array.isArray(capa[k])) {
        Object.keys(capa[k]).forEach(function (k2) { destino[k][k2] = capa[k][k2]; });
      } else {
        destino[k] = capa[k];
      }
      cambios++;
    });
    return cambios > 0;
  }

  /* Reglas musicales: el id manda (se sustituye o se añade). */
  function aplicarReglasAdmin(temporada, capa) {
    var d = MDS.regl && MDS.regl.obtener ? MDS.regl.obtener(temporada) : null;
    if (!d || !Array.isArray(capa.reglas)) return false;
    d.reglas_musicales = d.reglas_musicales || [];
    capa.reglas.forEach(function (r) {
      var i = d.reglas_musicales.findIndex(function (x) { return x.id === r.id; });
      if (i >= 0) d.reglas_musicales[i] = r;
      else d.reglas_musicales.push(r);
    });
    return true;
  }

  /* Temporadas creadas por el admin (indice_admin.json) */
  MDS.adminCapa = {
    aplicar: aplicarCapaAdmin,
    aplicarNomenclatura: aplicarNomenclaturaAdmin,
    aplicarReglas: aplicarReglasAdmin
  };

  function cargarIndiceAdmin(luego) {
    fetch("reglamentos/indice_admin.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && j.temporadas) {
          j.temporadas.forEach(function (t) {
            var existe = MDS.regl.indice.temporadas.some(function (x) {
              return x.id === t.id;
            });
            if (!existe) MDS.regl.indice.temporadas.push(t);
          });
        }
        if (luego) luego();
      })
      .catch(function () { if (luego) luego(); });
  }

  /* Estado del formulario: todo empieza deshabilitado y se abre en cascada.
   *  - «Nuevo proyecto» o «Abrir…» → habilitan el nombre.
   *  - nombre escrito → habilita Temporada.
   *  - Temporada elegida → Modalidad → Categoría → Programa. */
  function actualizarEstadoFormulario() {
    var hayProyecto = !!MDS.proyecto.actual;
    var nombre = ($("inp-nombre").value || "").trim();
    var selT = $("sel-temporada"), selTipo = $("sel-tipo"),
        selMod = $("sel-modalidad"), selCat = $("sel-categoria"),
        selProg = $("sel-programa");
    $("inp-nombre").disabled = !hayProyecto;
    selT.disabled = !(hayProyecto && nombre);
    selTipo.disabled = !(hayProyecto && nombre && selT.value);
    selMod.disabled = !(hayProyecto && nombre && selT.value && selTipo.value);
    selCat.disabled = !(hayProyecto && nombre && selT.value && selTipo.value &&
                         selMod.value);
    selProg.disabled = !(hayProyecto && nombre && selT.value && selTipo.value &&
                         selMod.value && selCat.value);
  }
  
  // Expose biblioPintarConfig globally so it can be called from other modules (e.g., roles.js)
  window.biblioPintarConfig = biblioPintarConfig;
  // Expose biblioCargarConfig globally so it can be called from other modules (e.g., roles.js)
  window.biblioCargarConfig = biblioCargarConfig;
  // Expose function to connect event handlers for dynamically created biblioteca config UI
  /* ---------- Por qué una dirección no sirve ----------

   Lo que se pegó en «Dirección» decide si la fuente sirve, y dependía del
   tipo elegido. Con una dirección de otra página (MediaFire, por ejemplo) la
   fuente se guardaba sin decir nada y luego aparecía en la Biblioteca como
   «Sin configurar», con un texto que pedía hablar con el administrador… que
   era quien la había pegado.

   Aquí se mira la dirección mientras se escribe y se explica el motivo, que
   es lo que hace falta para arreglarlo. El servidor NO cambia: sigue sin leer
   catálogos de fuera de su lista de dominios, que es lo que impide que una
   dirección pegada sirva para entrar en la red de casa. */
  function biblioMotivoTexto(codigo, tipo) {
    switch (codigo) {
      case "SIN_DIRECCION":
        return "";
      case "DIRECCIONES_SEGUIDAS":
        return T("biblioteca.avisoDosDirecciones",
                 "Has pegado dos direcciones seguidas. Deja solo una.");
      case "DIRECCION_NO_VALIDA":
        return T("biblioteca.avisoNoValida",
                 "Eso no es una dirección. Empieza por https://");
      case "NO_ES_DRIVE":
        return T("biblioteca.avisoNoEsDrive",
                 "Esa dirección no es de Google Drive. Este tipo de fuente solo lee carpetas públicas de Drive. Para esa página no hay soporte: guárdala en «Mis músicas» o súbela a una carpeta de Drive.");
      case "DRIVE_SIN_ID":
        return T("biblioteca.avisoDriveSinId",
                 "Es una página de Drive, pero no la de una carpeta. Copia la dirección de la carpeta, que tiene la forma https://drive.google.com/drive/folders/…");
      case "MANIFIESTO_SIN_HTTPS":
        return T("biblioteca.avisoManifiestoHttp",
                 "Un manifiesto tiene que ir por https, no por http.");
      case "DOMINIO_FUERA_DE_LISTA":
        return T("biblioteca.avisoDominioNoPermitido",
                 "SkateDS solo lee catálogos de los dominios que tiene permitidos, para que una dirección pegada no sirva para alcanzar la red de casa. Ese dominio no está en la lista. Usa un manifiesto JSON servido por tu propio dominio o por Drive.");
      default:
        return "";
    }
  }

  /* Revisa una fila y pinta el aviso que le corresponda. Vacío = todo bien. */
  function biblioConfigAvisoFila(fila) {
    if (!fila) return "";
    var M = bibMotores();
    if (!M.F || !M.F.problemaDeUrl) return "";
    var url = fila.querySelector('[data-campo="url"]');
    var sel = fila.querySelector('[data-campo="tipo"]');
    var destino = fila.querySelector("[data-aviso]");
    if (!url || !destino) return "";
    var codigo = M.F.problemaDeUrl(sel ? sel.value : "gdrive_publico", url.value);
    var texto = codigo ? biblioMotivoTexto(codigo, sel ? sel.value : "") : "";
    destino.textContent = texto;
    destino.classList.toggle("mal", !!texto);
    return texto;
  }

  function biblioConfigAvisosConectar() {
    var cont = $("biblio-config-lista");
    if (!cont || cont.dataset.avisosConectados) return;
    cont.dataset.avisosConectados = "1";
    /* Se revisan TODAS las filas, no solo la que se está escribiendo: al
     * cambiar el «Tipo» de una fila, el aviso de esa fila cambia, y el de las
     * demás no. Son pocas y revisar todas es más simple que acertar. */
    var revisar = function () {
      Array.prototype.forEach.call(cont.querySelectorAll(".biblio-config-fila"),
                                   biblioConfigAvisoFila);
    };
    cont.addEventListener("input", revisar);
    cont.addEventListener("change", revisar);
    /* Las filas que ya estaban al entrar también se revisan. */
    revisar();
  }

  window.biblioConectarHandlers = function () {
    biblioConfigAvisosConectar();
    // Añadir fuente
    var btnAnadir = $("biblio-config-anadir");
    if (btnAnadir && !btnAnadir.dataset.conectado) {
      btnAnadir.dataset.conectado = "1";
      btnAnadir.onclick = function () {
        var M = bibMotores();
        if (!M.F) return;
        var lista = BIB.fuentes || [];
        var id = M.F.idNueva(lista);
        BIB.fuentes = lista.concat([M.F.normalizar({
          id: id,
          nombre: T("biblioteca.fuenteNueva", "Fuente nueva"),
          url: "",
          tipo: "gdrive_publico",
          activa: true
        })]);
        biblioPintarConfig();
        biblioPintarSelector();
        var cont = $("biblio-config-lista");
        var nuevo = cont && cont.querySelector('[data-id="' + id + '"] input');
        if (nuevo) nuevo.focus();
        biblioConfigPendiente();
      };
    }
    // Guardar
    var btnGuardar = $("biblio-config-guardar");
    if (btnGuardar && !btnGuardar.dataset.conectado) {
      btnGuardar.dataset.conectado = "1";
      /* Guardar la CONFIGURACIÓN de las fuentes de biblioteca.
       *
       * Este manejador estaba en `btnGuardar`, que es el botón de GUARDAR SESIÓN
       * del multipista (#multiplay-guardar). Como se asignaba después, tapaba al
       * de la sesión: pulsar «Guardar» guardaba la configuración de la biblioteca
       * y no la sesión, que llevaba años sin poder guardarse. El botón
       * #biblio-config-guardar, que es al que le corresponde, se quedaba sin
       * conectar. Ahora cada manejador está en su botón. */
      var btnGuardarConfig = document.getElementById('biblio-config-guardar');
      if (btnGuardarConfig) btnGuardarConfig.onclick = function () {
        var filas = biblioConfigLeerFilas();
        var payload = MDS.motores.fuentes.paraGuardar(filas, BIB.fuentes || []);
        btnGuardarConfig.disabled = true;
        fetch("api/biblioteca/config", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
          credentials: "same-origin",
          body: JSON.stringify({ fuentes: payload, quitar: BIB.quitar || [] })
        }).then(function (r) { return r.json(); })
        .then(function (j) {
          var est = $("biblio-config-estado");
          if (j && j.ok) {
            BIB.config = { fuentes: j.fuentes };
            BIB.fuentes = MDS.motores.fuentes.fusionar(BIB.config);
            BIB.quitar = [];
            return biblioCargarConfig(true).then(function () {
              biblioPintarConfig();
              biblioPintarSelector();
              if (est) est.textContent = T("biblioteca.configGuardada", "Configuración guardada.");
            });
          }
          if (est) est.textContent = T("comun.error", { e: j.error || "" }, "Error: " + (j.error || ""));
        }).catch(function (e) {
          var est = $("biblio-config-estado");
          if (est) est.textContent = T("comun.error", { e: e.message || "" }, "Error: " + (e.message || ""));
        }).then(function () {
          btnGuardarConfig.disabled = false;
        });
      };
}
    // Quitar (event delegation on the list container)
    var confLista = $("biblio-config-lista");
    if (confLista && !confLista.dataset.conectado) {
      confLista.dataset.conectado = "1";
      confLista.addEventListener("click", function (ev) {
        var b = ev.target.closest ? ev.target.closest("[data-quitar]") : null;
        if (!b) return;
        var id = b.getAttribute("data-quitar");
        BIB.fuentes = (BIB.fuentes || []).filter(function (f) { return f.id !== id; });
        if (!BIB.quitar) BIB.quitar = [];
        if (BIB.quitar.indexOf(id) < 0) BIB.quitar.push(id);
        biblioPintarConfig();
        biblioPintarSelector();
        biblioConfigPendiente();
      });
    }
  };
  
  function crearProyecto() {
    var p = MDS.proyecto.nuevo({ nombre: "" });
    MDS.proyecto.actual = p;
    /* Nuevo y sin guardar: el cuadro de información enseña «—» en todo
     * hasta que el usuario pulse «Guardar» (o se abra otro proyecto). */
    proyectoNuevoSinGuardar = true;
    $("inp-nombre").value = "";
    cargarTemporadaUI("");
    guardarLocal();
    actualizarEstadoFormulario();
    pintarInfoProyecto();
    refrescarTodo();
    $("inp-nombre").focus();
  }

  function cargarProyectoUI(id) {
    var p = MDS.proyecto.cargar(id);
    if (!p) return;
    // normalizar estructuras antiguas
    p.musica = p.musica || { modo: "archivos", concepto: "", temas: [],
                             narracion_veces: null, narracion_segundos: null };
    p.musica.temas = p.musica.temas || [];
    p.composicion = p.composicion || { fragmentos: [] };
    p.coreografia = p.coreografia || { elementos: [], propuestas: [] };
    p.memoria = MDS.memoria.crear(p.memoria);   // F13: memoria del proyecto
    p.planned = p.planned || { patinador: "", club: "", federacion: "", sexo: "" };
    if (p.planned.entidad && !p.planned.federacion) { // migración del campo único previo
      p.planned.federacion = p.planned.entidad;
      delete p.planned.entidad;
    }
    p.planned.club = p.planned.club || "";
    p.planned.federacion = p.planned.federacion || "";
    p.planned.sexo = p.planned.sexo || "";
    p.composicion.temas = p.musica.temas;
    MDS.proyecto.actual = p;
    /* Ya existía guardado en almacenamiento: sus metadatos sí se muestran. */
    proyectoNuevoSinGuardar = false;

    /* Al abrir otro proyecto, el editor tiene que empezar de cero: si se
     * quedaba el estado del proyecto anterior, el cursor y el montaje Apuntarían
     * a una música que ya no está, y la primera edición guardaría el corte en
     * el sitio equivocado. */
    ed.temaId = null;
    ed.estado = null;
    ed.montaje = null;
    ed.versiones = null;
    ed.cacheOnda = null;
    ed.resumenOnda = null;
    edDetenerTimer();
    ed.sonando = false;

    $("inp-nombre").value = p.nombre;
    $("inp-patinador").value = p.planned.patinador || "";
    $("inp-club").value = p.planned.club || "";
    $("inp-federacion").value = p.planned.federacion || "";
    $("inp-sexo").value = p.planned.sexo || "";
    $("txt-concepto").value = p.musica.concepto || "";
    $("txt-idea").value = p.musica.concepto || "";
    $("sel-narracion-veces").value =
      p.musica.narracion_veces === null || p.musica.narracion_veces === undefined
        ? "" : String(p.musica.narracion_veces);
    $("inp-narracion-segs").value =
      p.musica.narracion_segundos === null || p.musica.narracion_segundos === undefined
        ? "" : String(p.musica.narracion_segundos);
    $("inp-retraso-inicio").value =
      p.retraso_inicio_s === null || p.retraso_inicio_s === undefined
        ? "" : String(p.retraso_inicio_s);

    $("sel-temporada").value = p.programa.temporada || "";
    cargarTemporadaUI(p.programa.temporada, function () {
      /* Elegido a mano en su día: si la federación guardada ya está en la
       * lista, se marca como tal. Si no (o si el proyecto no guardaba marco),
       * se deja el primero disponible, que es World Skate, y se anota que no
       * fue el usuario quien lo eligió. Decir la verdad aquí evita que el
       * proyecto appearing WS por defecto parezca una elección. */
      var selTipo = $("sel-tipo");
      var guardado = p.programa.marco || "";
      var elegido = guardado && selTipo.querySelector("option[value='" + guardado + "']");
      if (elegido) {
        selTipo.value = guardado;
        p.reglamento_elegido = Object.assign({}, p.reglamento_elegido || {},
                                            { elegido_manualmente: true });
      } else {
        /* El primer <option> es el guion de «sin elegir» (valor ""), así que
         * NO vale como valor por defecto: tomarlo dejaba el proyecto sin
         * marco y la cabecera sin reglamento. Se busca la primera opción con
         * valor de verdad, que es World Skate. */
        var opciones = [].slice.call(selTipo.options).filter(function (o) { return o.value; });
        if (opciones.length) {
          selTipo.value = opciones[0].value;
          p.programa.marco = opciones[0].value;
        }
      }
      llenarModalidades();
      $("sel-modalidad").value = p.programa.modalidad || "";
      llenarCategorias();
      $("sel-categoria").value = p.programa.categoria || "";
      llenarProgramas();
      $("sel-programa").value = p.programa.programa || "";
      /* El reglamento elegido se recalcula al ABRIR, no solo al tocar un
       * desplegable: un proyecto que se reabre tiene que volver a saber qué
       * reglamento usa, o la cabecera dice que no ha elegido nada. */
      guardarReglamentoElegido();
      pintarReglamentoElegido();

      /* Y se vuelve a poner lo mismo un par de turnos después.
       *
       * Cargar una temporada es asíncrono (datos, scripts y, si existe, la
       * capa de administración), y hay repintados que vuelven a poblar estos
       * desplegables DESPUÉS de este callback. Cuando eso pasaba, el `value`
       * se escribía sobre un `<option>` que ya no existía y el desplegable
       * acababa vacío: el proyecto tenía temporada, modalidad, categoría y
       * programa guardados, pero en pantalla no se veían, y el usuario
       * pensaba que el proyecto estaba en blanco. Se reaffirma con la
       * comprobación de que la opción existe, para no inventar nada. */
      var reaffirmar = function () {
        if (MDS.proyecto.actual !== p) return;   // se ha abierto otro proyecto
        var pares = [[$("sel-tipo"), p.programa.marco],
                     [$("sel-modalidad"), p.programa.modalidad],
                     [$("sel-categoria"), p.programa.categoria],
                     [$("sel-programa"), p.programa.programa]];
        var pendientes = pares.filter(function (par) {
          var sel = par[0], v = par[1];
          if (!sel || !v) return false;
          if (sel.value === v) return false;
          if (!sel.querySelector("option[value='" + v + "']")) return false;
          sel.value = v;
          return false;
        });
        return pendientes.length === 0;
      };
      setTimeout(reaffirmar, 0);
      setTimeout(reaffirmar, 400);
    });
    actualizarEstadoFormulario();
    pintarInfoProyecto();
    marcarContenidoCargado();
    refrescarTodo();
  }

  function listaProyectos(mensaje) {
    /* Barrera: aquí solo se admite texto. Si alguien atara esta función
       directamente a un onclick, lo que llegaría sería un evento, y al
       concatenarlo saldría «[object PointerEvent]» en pantalla. */
    if (typeof mensaje !== "string") mensaje = "";
    actualizarEstadoFormulario();   // «Abrir…» habilita el nombre
    var todas = MDS.proyecto.lista();
    var caja = $("caja-proyectos-guardados");
    var ul = $("lista-proyectos");
    var aviso = $("lista-proyectos-aviso");
    if (!caja || !ul) return;

    var avisoVacio = false;
    var falloLectura = (MDS.proyecto.errorLectura && MDS.proyecto.errorLectura()) || "";
    if (falloLectura) {
      /* La lectura del índice LOCAL falló (JSON ilegible): se dice el error
       * con su texto; NO se pinta «no hay proyectos», que sería mentir. */
      if (aviso) {
        aviso.className = "aviso aviso-error";
        aviso.textContent = T("proyecto.listaErrorLectura", { e: falloLectura },
          "No se pudo leer la lista de proyectos guardados: " + falloLectura);
      }
      caja.hidden = false;
      ul.innerHTML = "";
    } else if (!todas.length) {
      /* Sin ventanita: se escribe en la propia caja y se muestra. */
      if (aviso) {
        aviso.className = "";
        aviso.textContent = T("proyecto.noHayGuardados",
                             "No hay proyectos guardados en este equipo todavía.");
      }
      caja.hidden = false;
      ul.innerHTML = "";
      avisoVacio = true;
    } else {
      if (aviso) {
        aviso.className = "";
        aviso.textContent = mensaje || "";
      }
      pintarFilasProyectos(todas);
    }

    /* Se pregunta al servidor qué proyectos suyos existen allí. Es una
     * llamada extra al abrir la lista; si falla (sin servidor, sin red) la
     * lista local pintada arriba ya está completa: no es un dato del que
     * dependa abrir un proyecto que está en este equipo. La respuesta además
     * añade lo que aquí no está: los proyectos que solo viven en el servidor,
     * que en un equipo nuevo son la única puerta de rescate (J16c). */
    consultarCopiasServidor().then(function () {
      var vista = MDS.proyecto.fusionarServidor(todas, _listaServidor);
      if (avisoVacio && vista.length > todas.length && aviso) {
        aviso.textContent = "";   // había solo el «no hay» de este equipo
      }
      pintarFilasProyectos(vista);
    });
  }

  /* ---------- «Guardar como»: elegir el nombre antes de descargar ----------
     Antes cada export bajaba con un nombre fijo que ponia el programa. Ahora
     TODOS los exports pasan por aqui: se pregunta como se quiere llamar el
     fichero (con su extension) y solo entonces se descarga. Si se cancela, no
     se descarga nada. `MDS.guardarComo` devuelve una promesa con el nombre
     elegido (o null); `MDS.descargarArchivo` ya hace la descarga. */
  window.MDS = window.MDS || {};
  (function () {
    function _T(k, reserva) {
      try { return (window.T ? window.T(k) : null) || reserva; } catch (e) { return reserva; }
    }
    function _escHtml(s) {
      s = String(s == null ? "" : s);
      var amp = String.fromCharCode(38);
      s = s.split(amp).join(amp + "amp;");
      s = s.split("<").join(amp + "lt;");
      s = s.split(">").join(amp + "gt;");
      return s;
    }
    function _escAttr(s) {
      s = _escHtml(s);
      s = s.split('"').join(String.fromCharCode(38) + "quot;");
      return s;
    }
    function _nombreLimpio(n) {
      n = String(n == null ? "" : n)
        .replace(/[\/\\]+/g, "-")      /* sin barras: no son rutas */
        .replace(/[\x00-\x1f\x7f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return n || "archivo";
    }
    window.MDS.guardarComo = function (nombreSugerido, extension) {
      return new Promise(function (resolver) {
        var ext = String(extension || "").replace(/^\./, "");
        var previo = _nombreLimpio(nombreSugerido);
        if (ext && previo.indexOf(".") < 0) previo = previo + "." + ext;

        var velo = document.createElement("div");
        velo.className = "modal-velo";
        velo.setAttribute("role", "dialog");
        velo.setAttribute("aria-modal", "true");
        velo.style.cssText = "position:fixed;inset:0;z-index:100000;display:flex;"
          + "align-items:center;justify-content:center;background:rgba(0,0,0,.45)";
        var caja = document.createElement("div");
        caja.className = "modal-caja";
        caja.style.cssText = "background:var(--panel,#fff);color:var(--texto,#222);"
          + "border:1px solid var(--borde,#ccc);border-radius:12px;padding:20px;"
          + "width:min(460px,92vw);box-shadow:0 20px 60px rgba(0,0,0,.3)";
        caja.innerHTML =
          '<h3 style="margin:0 0 12px;font-size:17px">' +
            _escHtml(_T("exportar.guardarComo", "Guardar como")) + '</h3>' +
          '<label style="display:block;font-size:13px;margin-bottom:6px;opacity:.8">' +
            _escHtml(_T("exportar.nombreArchivo", "Nombre del archivo")) + '</label>' +
          '<input id="gc-nombre" type="text" maxlength="120" style="width:100%;'
            + 'font:inherit;padding:9px 10px;border:1px solid var(--borde,#ccc);'
            + 'border-radius:8px" value="' + _escAttr(previo) + '">' +
          '<div style="text-align:right;margin-top:16px">' +
            '<button type="button" id="gc-cancelar" class="mini" style="margin-right:8px">' +
              _escHtml(_T("exportar.cancelar", "Cancelar")) + '</button>' +
            '<button type="button" id="gc-aceptar" class="primario">' +
              _escHtml(_T("exportar.guardar", "Guardar")) + '</button>' +
          '</div>';
        velo.appendChild(caja);
        document.body.appendChild(velo);

        var input = caja.querySelector("#gc-nombre");
        function fin(nombre) {
          if (velo.parentNode) velo.parentNode.removeChild(velo);
          document.removeEventListener("keydown", teclas, true);
          resolver(nombre);
        }
        function aceptar() {
          var n = _nombreLimpio(input.value);
          if (ext && n.indexOf(".") < 0) n = n + "." + ext;
          fin(n);
        }
        function cancelar() { fin(null); }
        function teclas(ev) {
          if (ev.key === "Escape") { ev.preventDefault(); cancelar(); }
          else if (ev.key === "Enter") { ev.preventDefault(); aceptar(); }
        }
        caja.querySelector("#gc-aceptar").onclick = aceptar;
        caja.querySelector("#gc-cancelar").onclick = cancelar;
        velo.onclick = function (ev) { if (ev.target === velo) cancelar(); };
        document.addEventListener("keydown", teclas, true);
        input.focus();
        try {
          var punto = previo.lastIndexOf(".");
          if (punto > 0) input.setSelectionRange(0, punto);
        } catch (e) {}
      });
    };
    /* Descarga clásica (atributo download): el navegador la guarda en su carpeta
       de descargas con el nombre indicado. Es el respaldo cuando el navegador
       no permite elegir la carpeta. */
    function _descargaClasica(blob, nombre) {
      var a = document.createElement("a");
      var url = URL.createObjectURL(blob);
      a.href = url;
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 4000);
      return nombre;
    }
    /* «Guardar como» de escritorio, con tres vías según lo que permita el
       navegador:
         1. Chrome/Edge: selector de ficheros del sistema (carpeta + nombre).
         2. Safari/iOS: hoja de compartir del sistema (Web Share API con
            ficheros), desde la que se puede «Guardar en Archivos», AirDrop…
         3. Resto: descarga clásica a la carpeta de descargas del navegador. */
    function _compartirNativo(blob, nombre) {
      var fichero;
      try { fichero = new File([blob], nombre, { type: blob.type || "application/octet-stream" }); }
      catch (e) { return Promise.resolve(null); }
      if (!window.navigator || typeof window.navigator.canShare !== "function" ||
          !window.navigator.canShare({ files: [fichero] }) ||
          typeof window.navigator.share !== "function") {
        return Promise.resolve(null);               /* no disponible -> respaldo */
      }
      return window.navigator.share({ title: nombre, text: nombre, files: [fichero] })
        .then(function () { return nombre; })        /* compartido */
        .catch(function (e) {
          /* Cancelado por el usuario: NO hay que hacer nada más. */
          if (e && e.name === "AbortError") return false;
          return null;                               /* otro fallo -> respaldo */
        });
    }
    window.MDS.descargarArchivo = function (blob, nombreSugerido) {
      var nombre = _nombreLimpio(nombreSugerido);
      var ext = (nombre.match(/\.([A-Za-z0-9]+)$/) || [])[1] || "";
      /* 1. Chrome/Edge: elegir carpeta y nombre. */
      if (typeof window.showSaveFilePicker === "function") {
        var tipos = [{
          description: nombre,
          accept: { "application/octet-stream": ext ? ["." + ext] : [] }
        }];
        return window.showSaveFilePicker({ suggestedName: nombre, types: tipos })
          .then(function (handle) {
            return handle.createWritable().then(function (w) {
              return w.write(blob).then(function () {
                return w.close().then(function () { return handle.name || nombre; });
              });
            });
          })
          .catch(function (e) {
            if (e && e.name === "AbortError") return null;
            return Promise.resolve(_compartirNativo(blob, nombre))
              .then(function (r) {
                if (r === false) return null;
                return r || _descargaClasica(blob, nombre);
              });
          });
      }
      /* 2. Safari/iOS: hoja de compartir del sistema. */
      var compartido = _compartirNativo(blob, nombre);
      /* 3. Si no se pudo compartir, descarga clásica (pero si se canceló, nada). */
      return compartido.then(function (r) {
        if (r === false) return null;
        return r || _descargaClasica(blob, nombre);
      });
    };

    /* -------- Guardado en dos fases (para exportaciones lentas) --------
       Elselector de carpeta (showSaveFilePicker) y la hoja de compartir
       NECESITAN un gesto reciente del usuario. Si el render tarda 6-10 s
       (codificar MP3), el gesto ya caducó y el navegador lo rechaza -> baja
       directo sin dejar elegir. Solución: PREGUNTAR el destino PRIMERO (gesto
       fresco), luego hacer el trabajo lento, y solo entonces escribir. */
    /* Fase 1: elegir destino. Devuelve promesa:
         {handle}       -> Chrome/Edge: fichero ya elegido, escribir luego
         "tiempo-real"  -> Safari/móvil: compartir/clásico cuando esté el blob
         null           -> el usuario canceló (no hacer nada)               */
    window.MDS.prepararGuardado = function (nombreSugerido) {
      var nombre = _nombreLimpio(nombreSugerido);
      var ext = (nombre.match(/\.([A-Za-z0-9]+)$/) || [])[1] || "";
      if (typeof window.showSaveFilePicker !== "function") return Promise.resolve("tiempo-real");
      var tipos = [{ description: nombre, accept: { "application/octet-stream": ext ? ["." + ext] : [] } }];
      return window.showSaveFilePicker({ suggestedName: nombre, types: tipos })
        .then(function (handle) { return { handle: handle }; })
        .catch(function (e) {
          if (e && (e.name === "AbortError" || e.name === "NotAllowedError")) return null;
          return "tiempo-real";
        });
    };
    /* Fase 2: escribir el blob en el destino ya elegido (o tiempo real). */
    window.MDS.escribirEn = function (destino, blob, nombreSugerido) {
      var nombre = _nombreLimpio(nombreSugerido);
      if (destino && destino.handle) {
        return destino.handle.createWritable().then(function (w) {
          return w.write(blob).then(function () { return w.close(); }).then(function () { return nombre; });
        }).catch(function () { return _descargaClasica(blob, nombre); });
      }
      if (destino === null) return Promise.resolve(null);      /* cancelado */
      return _compartirNativo(blob, nombre).then(function (r) {
        if (r === false) return null;
        return r || _descargaClasica(blob, nombre);
      });
    };
  })();

  function descargar(blob, nombre) {
    /* Por «Guardar como»: se pregunta el nombre antes de bajar el fichero. */
    if (window.MDS && typeof window.MDS.descargarArchivo === "function") {
      window.MDS.descargarArchivo(blob, nombre);
      return;
    }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  /* ============ PLANNED PROGRAMS (Content Sheet oficial World Skate) ============
   * Abre la copia local byte-idéntica de la hoja oficial (content-sheets/) y
   * rellena SOLO sus campos con datos del proyecto. El documento no se modifica:
   * «Representing» y las filas Time/Code/Notes los completa el entrenador. */
  /* Cada elemento lleva su clave i18n; el marcador «musica» permite decidir
     adónde se navega sin mirar el texto traducido (antes se buscaba
     «sección Música» dentro de la cadena en español). */
  function plannedFaltan(p) {
    var f = [];
    if (!p.planned || !String(p.planned.patinador || "").trim())
      f.push({ clave: "proyecto.patinador" });
    if (!p.planned || !String(p.planned.club || "").trim())
      f.push({ clave: "proyecto.club" });
    if (!p.planned || !String(p.planned.federacion || "").trim())
      f.push({ clave: "resultado.faltanFederacion" });
    var mod = p.programa.modalidad || "";
    if ((mod === "libre" || mod === "solo_danza") && (!p.planned || !p.planned.sexo))
      f.push({ clave: "resultado.faltanSexo" });
    if (!p.musica.temas.length)
      f.push({ clave: "resultado.faltanMusica", musica: true });
    var temporada = p.programa.temporada, mod = p.programa.modalidad;
    if (temporada && mod) {
      var progs = MDS.motores.regulacion.programas(temporada, mod) || [];
      if (progs.length > 1 && !p.programa.programa)
        f.push({ clave: "resultado.faltanPrograma" });
    }
    return f;
  }

  function plannedAvisoFaltan(f) {
    // los avisos indican dónde completarlos; si SOLO falta música, se va a Música
    var soloMusica = f.every(function (x) { return x.musica; });
    alert(T("resultado.plannedFaltan") + "\n• " +
          f.map(function (x) { return T(x.clave); }).join("\n• "));
    navegar(soloMusica ? "musica" : "proyecto");
  }

  function plannedHoja(p) {
    var nom = MDS.motores.regulacion.nomenclatura(p.programa.temporada);
    var cs = nom && nom.rfep && nom.rfep.planned && nom.rfep.planned.content_sheets;
    if (!cs) return null;
    var mod = p.programa.modalidad, prog = p.programa.programa || "";
    var lista = cs.mapeo || [], i;
    for (i = 0; i < lista.length; i++) {
      if (lista[i].modalidad === mod && lista[i].programa === prog) return lista[i];
    }
    for (i = 0; i < lista.length; i++) {
      if (lista[i].modalidad === mod && !lista[i].programa) return lista[i];
    }
    return null;
  }

  function plannedLado(e, p) {
    var lm = e && e.lado_musica;
    if (lm === "unico" || lm === "short" || lm === "free") return lm;
    var prog = p.programa.programa;
    if (prog === "corto" || prog === "style_dance") return "short";
    if (prog === "largo" || prog === "free_dance") return "free";
    return "";
  }

  function plannedMusicaTexto(p) {
    var t = p.musica.temas[0];
    if (!t) return "";
    return String(t.nombre || "").replace(/\.[a-z0-9]{2,4}$/i, "").slice(0, 40);
  }

  /* ===== Cargar reglamentos nuevos =====
   * Consulta las fuentes oficiales y las compara con el registro local:
   *  - RFEP (ajax de fep.es: eventos 673 y 647), World Skate (categoría
   *    1783), índice de Content Sheets (sk8info) y federaciones con URL.
   *  - El registro de claves vive en localStorage: la primera consulta solo
   *    registra; las siguientes comparan y sacan las novedades.
   *  - Las páginas oficiales no envían CORS: se consultan con el proxy
   *    local (servidor.py → /api/proxy_lote; solo dominios oficiales).
   *  - Si una fuente no se pudo consultar se dice con detalle: NUNCA se
   *    afirma «sin novedades» sobre algo que no se pudo mirar.
   *  - Content Sheets: manifest.json vs índice oficial; ante cambios se
   *    instala la copia oficial (byte-idéntica, sha256 en servidor.py). */
  var FUENTES_CONSULTA = [
    { id: "rfep2027", nombre: "RFEP — Reglamentos 2027", tipo: "fep",
      url: "https://fep.es/ajax/competicions-resultats-ajax.php",
      metodo: "POST", datos: { id: "673" } },
    { id: "rfep_doc", nombre: T("app.rfepDocs", "RFEP — Documentación Oficial (T-2026)"), tipo: "fep",
      url: "https://fep.es/ajax/competicions-resultats-ajax.php",
      metodo: "POST", datos: { id: "647" } },
    { id: "ws2027", nombre: "World Skate — Artistic Technical Rules 2027", tipo: "ws",
      url: "https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html" },
    { id: "cs_indice", nombre: T("app.contentSheets", "Content Sheets — índice oficial WS"), tipo: "cs",
      url: "https://www.sk8info.org.au/contentsheets.html" },
    { id: "aut_catalana", nombre: T("app.fedCatalana", "Federació Catalana — bases"), tipo: "links",
      url: "https://www.fcpatinatge.cat/disciplines/patinatge-artistic/catalunya-bases-de-competicio/" },
    { id: "aut_canaria", nombre: T("app.fedCanaria", "Federación Canaria (FCP) — circulares"), tipo: "links",
      url: "https://www.fcpatinaje.org/docs-categoria/circulares" },
    { id: "aut_fpcv", nombre: T("app.fedValenciana", "Federación Valenciana (FPCV)"), tipo: "links",
      url: "https://fpcv.es" },
    { id: "aut_rfep_web", nombre: T("app.rfepReglamentos", "RFEP — página de reglamentos"), tipo: "links",
      url: "https://fep.es/federacion/reglamentos" }
  ];
  var CLAVE_CONSULTA = "mds.consulta_fuentes";

  function consultaLeer() {
    try { return JSON.parse(localStorage.getItem(CLAVE_CONSULTA)) || {}; }
    catch (e) { return {}; }
  }
  function consultaGuardar(est) {
    try { localStorage.setItem(CLAVE_CONSULTA, JSON.stringify(est)); } catch (e) {}
  }
  function consultaAbsoluta(href, base) {
    try { return new URL(href, base).href; } catch (e) { return href; }
  }

  function consultaEnlaces(html, base) {
    var salida = [], vistas = {};
    var re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, m;
    while ((m = re.exec(html))) {
      var titulo = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      var u = consultaAbsoluta(m[1], base);
      if (!u || /^javascript:/i.test(u)) continue;
      var k = u + "|" + titulo;
      if (vistas[k]) continue;
      vistas[k] = 1;
      salida.push({ titulo: titulo || u, url: u });
    }
    return salida;
  }

  function consultaFiltrar(lista) {
    var re = /2026|2027|reglament|bases|circul|normativa|content.?sheet|rules|download=|\.pdf|\.doc/i;
    return lista.filter(function (x) { return re.test(x.titulo + " " + x.url); });
  }

  function consultaSheets(html) {
    var res = [];
    var re = /content\/([A-Za-z0-9_]+)\.html[\s\S]{0,900}?Updated\s+([^<]{1,40})/gi, m;
    while ((m = re.exec(html)))
      res.push({ archivo: m[1] + ".html", fecha: m[2].trim().replace(/\s+/g, " ") });
    return res;
  }

  function consultaItems(tipo, cuerpo, base) {
    var enlaces = consultaEnlaces(cuerpo, base);
    if (tipo === "fep")
      return enlaces.filter(function (x) {
        return /\.(pdf|docx?|xlsx?|xlsm)(\?|$)/i.test(x.url) || /upload\/competicio/i.test(x.url);
      });
    if (tipo === "ws")
      return enlaces.filter(function (x) { return /download=/i.test(x.url); });
    return consultaFiltrar(enlaces);
  }

  function consultaCompararSheets(indice, manifiesto) {
    var loc = {}, novedades = [];
    ((manifiesto && manifiesto.hojas) || []).forEach(function (h) { loc[h.archivo] = h; });
    indice.forEach(function (s) {
      var l = loc[s.archivo];
      var url = "https://www.sk8info.org.au/content/" + s.archivo;
      if (!l) novedades.push({ tipo: "nueva", archivo: s.archivo, fecha: s.fecha, url: url });
      else if ((l.actualizada || "").trim() !== (s.fecha || "").trim())
        novedades.push({ tipo: "actualizada", archivo: s.archivo, local: l.actualizada,
                         fecha: s.fecha, url: url });
    });
    var retiradas = Object.keys(loc).filter(function (a) {
      return !indice.some(function (s) { return s.archivo === a; });
    });
    return { novedades: novedades, retiradas: retiradas, total: indice.length };
  }

  function consultarReglamentos() {
    var btn = $("btn-cargar-reglamentos"), cont = $("consulta-fuentes");
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = T("reglamento.consultando");
    cont.innerHTML = '<p class="ayuda">' + T("reglamento.consultandoFuentes") + '</p>';

    fetch("content-sheets/manifest.json")
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .catch(function (e) { return { __error: e.message }; })
      .then(function (man) {
        var items = FUENTES_CONSULTA.map(function (f) {
          return { id: f.id, url: f.url, metodo: f.metodo, datos: f.datos };
        });
        return fetch("api/proxy_lote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: items })
        })
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.json().catch(function () { throw new Error(T("app.respuestaVacia", "respuesta vacía")); });
          })
          .catch(function (e) {
            return { ok: false, error: T("reglamento.consultaErrorLocal", {e: e.message}) };
          })
          .then(function (resp) { return { resp: resp, man: man }; });
      })
      .then(function (x) {
        var resumen = pintarConsulta(x.resp, x.man);
        var caja = $("aviso-novedades-reglamento");
        /* Sin `|| 0`: si no se pudo comprobar nada, el resumen es null y eso
           tiene que llegar tal cual, no convertirirse en un cero que la caja
           leería como «todo actualizado». */
        if (caja) pintarEstadoNovedades(caja, resumen);
      })
      .catch(function (e) {
        cont.innerHTML = '<p class="aviso">' + T("reglamento.consultaFallida", {e: esc(e.message)}) + '</p>';
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = el("reglamento.actualizarDatos") || T("app.actualizarDatos", "🔄 Actualizar datos");
      });
  }

  function pintarConsulta(resp, manifiesto) {
    var cont = $("consulta-fuentes");
    var est = consultaLeer();
    var cuando = new Date().toLocaleString();
    var html = [], nOk = 0, nErr = 0, nConNovedad = 0, nPrimera = 0;
    var porId = {};
    if (resp && resp.ok && resp.resultados)
      resp.resultados.forEach(function (r) { porId[r.id] = r; });

    function falla(f, det) {
      nErr++;
      html.push('<p><strong>⚠ ' + esc(f.nombre) + '</strong> — ' +
        '<span class="aviso">' + T("reglamento.consultaNoSePudo") + '</span>: ' + esc(det) +
        '. <em>' + T("reglamento.consultaSinAfirmar") + '</em></p>');
    }

    FUENTES_CONSULTA.forEach(function (f) {
      var r = porId[f.id];
      if (!r) { falla(f, resp && resp.error ? resp.error : T("reglamento.consultaSinRespuesta")); return; }
      if (!r.ok) { falla(f, r.error || ("HTTP " + r.status)); return; }
      nOk++;
      var reg = est[f.id];

      if (f.tipo === "cs") {
        if (manifiesto && manifiesto.__error) {
          nOk--; falla(f, T("reglamento.consultaManifestIlegible", {e: manifiesto.__error})); return;
        }
        if (!manifiesto) { nOk--; falla(f, T("reglamento.consultaManifestIlegibleCorto")); return; }
        var sheets = consultaSheets(r.cuerpo || "");
        if (!sheets.length) { nOk--; falla(f, T("reglamento.consultaIndiceHojas")); return; }
        var cmp = consultaCompararSheets(sheets, manifiesto);
        if (cmp.novedades.length || cmp.retiradas.length) nConNovedad++;
        if (!cmp.novedades.length)
          html.push('<p><strong>✅ ' + esc(f.nombre) + '</strong> — ' +
            T("reglamento.csSinNovedadesHojas", {n: cmp.total}) + '</p>');
        cmp.novedades.forEach(function (nv) {
          if (nv.tipo === "nueva") {
            html.push('<p>🆕 <strong>' + T("reglamento.csNueva") + '</strong>: <code>' + esc(nv.archivo) +
              '</code> (Updated ' + esc(nv.fecha) + ') — ' +
              '<a href="' + esc(nv.url) + '" target="_blank" rel="noopener">' + T("reglamento.csVerOficial") + '</a>. ' +
              T("reglamento.csSinAsociar") + ' ' +
              '<code>reglamentos/2027/nomenclatura.js</code>.</p>');
          } else {
            html.push('<p>🆕 <strong>' + T("reglamento.csActualizada") + '</strong>: <code>' + esc(nv.archivo) +
              '</code> — ' + T("reglamento.csLocal") + ' ' + esc(nv.local || "?") + ' ' +
              T("reglamento.csOficial") + ' ' + esc(nv.fecha) + ' ' +
              '<button data-acc="instalar" data-archivo="' + esc(nv.archivo) +
              '" data-fecha="' + esc(nv.fecha) + '">' + T("reglamento.csInstalar") + '</button> ' +
              '<a href="' + esc(nv.url) + '" target="_blank" rel="noopener">' + T("reglamento.csVer") + '</a></p>');
          }
        });
        cmp.retiradas.forEach(function (a) {
          html.push('<p>ℹ ' + T("reglamento.csHojaRetirada",
            {a: "<code>" + esc(a) + "</code>"}) + '</p>');
        });
        return;
      }

      var items = consultaItems(f.tipo, r.cuerpo || "", f.url);
      var claves = items.map(function (i) { return i.url + "|" + i.titulo; }).sort();
      if (!reg) {
        est[f.id] = { items: claves, fecha: cuando };
        nPrimera++;
        html.push('<p>ℹ <strong>' + esc(f.nombre) + '</strong> — ' +
          T("reglamento.csPrimera", {n: claves.length}) + '</p>');
        return;
      }
      var previas = {};
      (reg.items || []).forEach(function (k) { previas[k] = 1; });
      var nuevas = items.filter(function (i) {
        var k = i.url + "|" + i.titulo;
        if (previas[k]) { delete previas[k]; return false; }
        return true;
      });
      var perdidas = Object.keys(previas);
      if (nuevas.length) nConNovedad++;
      est[f.id] = { items: claves, fecha: cuando };
      if (!nuevas.length) {
        html.push('<p><strong>✅ ' + esc(f.nombre) + '</strong> — ' +
          T("reglamento.csSinNovedadesReg", {n: claves.length}) + '</p>');
        return;
      }
      html.push('<p>🆕 <strong>' + esc(f.nombre) + '</strong> — ' +
        T("reglamento.csNuevos", {n: nuevas.length}) + '</p><ul class="lista">');
      nuevas.forEach(function (i) {
        html.push('<li><a href="' + esc(i.url) + '" target="_blank" rel="noopener">' +
          esc(i.titulo) + '</a> ' +
          '<button data-acc="descargar" data-url="' + esc(i.url) +
          '" data-titulo="' + esc(i.titulo) + '">' + T("reglamento.csGuardar") + '</button></li>');
      });
      html.push('</ul>');
      if (perdidas.length)
        html.push('<p class="ayuda">' + T("reglamento.csPerdidas", {n: perdidas.length}) + '</p>');
    });

    consultaGuardar(est);

    // federaciones sin URL: se dicen, pero no se pueden automatizar
    try {
      var t = (MDS.proyecto.actual && MDS.proyecto.actual.programa.temporada) || "2027";
      var nom = MDS.motores.regulacion.nomenclatura(t);
      var sinUrl = ((nom && nom.autonomicas) || []).filter(function (a) { return !a.url; });
      if (sinUrl.length)
        html.push('<p class="ayuda">' + T("reglamento.csSinUrl", {
          n: sinUrl.length,
          nombres: sinUrl.map(function (a) { return esc(a.nombre || a.id); }).join(", ")
        }) + '</p>');
    } catch (e) { /* sin nomenclatura cargada: se omite */ }

    var total = nOk + nErr;
    var cab;
    if (nErr) {
      cab = '<p class="aviso"><strong>' + T("reglamento.csCabError", {
        f: esc(cuando), ok: nOk, total: total, err: nErr }) + '</strong></p>';
    } else if (nPrimera === nOk) {
      cab = '<p><strong>' + T("reglamento.csCabPrimera",
        {f: esc(cuando), n: nOk}) + '</strong></p>';
    } else if (nPrimera) {
      cab = '<p><strong>' + T("reglamento.csCabParcial", {
        f: esc(cuando), ok: nOk, total: total, primera: nPrimera }) + '</strong> ' +
        (nConNovedad ? T("reglamento.csConNovedades", {n: nConNovedad})
          : T("reglamento.csSinNovedadesComparadas")) + '</p>';
    } else {
      cab = '<p><strong>' + T("reglamento.csCabNormal",
        {f: esc(cuando), ok: nOk, total: total}) + '</strong> ' +
        (nConNovedad ? T("reglamento.csConNovedades", {n: nConNovedad})
          : T("reglamento.csSinNovedades")) + '</p>';
    }
    cont.innerHTML = cab + html.join("");
    /* Lo que se devuelve es lo que la línea de estado de arriba puede
       AFIRMAR. Si no se ha podido consultar ninguna fuente, «0 novedades» no
       es un resultado: es la ausencia de dato, y celebrar «todo actualizado»
       sería exactamente la mentira que la ayuda de esta sección promete no
       contar. Con consulta parcial se devuelven las novedades encontradas y
       cuántas fuentes quedaron sin mirar, para que el aviso lo diga. */
    if (nOk === 0) return null;
    return { novedades: nConNovedad, sinConsultar: total - nOk };
  }

  function consultaPost(ruta, datos) {
    return fetch(ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos)
    }).then(function (r) { return r.json(); });
  }

  function consultaSustituir(btn, html) {
    btn.insertAdjacentHTML("afterend", " " + html);
    if (btn.parentNode) btn.parentNode.removeChild(btn);
  }

  function consultaDescargar(btn) {
    var url = btn.getAttribute("data-url");
    var titulo = btn.getAttribute("data-titulo") || "";
    btn.disabled = true;
    btn.textContent = T("reglamento.csDescargando");
    consultaPost("api/descargar", { url: url, titulo: titulo })
      .then(function (j) {
        if (j.ok) consultaSustituir(btn, '<strong class="ok">' + T("reglamento.csGuardado", {ruta: esc(j.ruta)}) + '</strong>');
        else consultaSustituir(btn, '<span class="aviso">' + T("reglamento.csNoGuardado", {e: esc(j.error || "")}) + '</span>');
      })
      .catch(function (e) {
        consultaSustituir(btn, '<span class="aviso">' + T("reglamento.csNoGuardado", {e: esc(e.message)}) + '</span>');
      });
  }

  function consultaInstalar(btn) {
    var archivo = btn.getAttribute("data-archivo");
    var fecha = btn.getAttribute("data-fecha") || "";
    btn.disabled = true;
    btn.textContent = T("reglamento.csInstalando");
    consultaPost("api/sheet_instalar", { archivo: archivo, fecha: fecha })
      .then(function (j) {
        if (!j.ok) {
          consultaSustituir(btn, '<span class="aviso">' + T("reglamento.csNoInstalado", {e: esc(j.error || "")}) + '</span>');
        } else if (j.instalado) {
          consultaSustituir(btn, '<strong class="ok">' + T("reglamento.csInstalada", {
            archivo: esc(archivo), sha: esc(String(j.sha256_nuevo || "").slice(0, 12)) }) + '</strong>');
        } else {
          consultaSustituir(btn, '<strong class="ok">' + T("reglamento.csYaIdentica", {archivo: esc(archivo)}) + '</strong>');
        }
      })
      .catch(function (e) {
        consultaSustituir(btn, '<span class="aviso">' + T("reglamento.csNoInstalado", {e: esc(e.message)}) + '</span>');
      });
  }

  function delegarAccionConsulta(ev) {
    var el = ev.target;
    while (el && el !== this && !(el.getAttribute && el.getAttribute("data-acc"))) el = el.parentNode;
    if (!el || el === this) return;
    var acc = el.getAttribute("data-acc");
    if (acc === "descargar") consultaDescargar(el);
    else if (acc === "instalar") consultaInstalar(el);
  }

  /* Compartir el proyecto con el administrador: SIEMPRE con permiso
     explícito del usuario. Sin permiso no se envía nada. */
  function compartirProyecto() {
    var p = MDS.proyecto.actual;
    if (!p) {
      MDS.haceFalta(T("proyecto.noProyectoCompartir",
        "Abre primero un proyecto para poder compartirlo."));
      return;
    }
    /* Decisión 8: cuadro en pantalla con los cuatro puntos como lista y los
       dos botones claros. Es el diálogo de privacidad más importante de la
       app: merece verse entero y decidirse, no saltar y tapar la pantalla. */
    MDS.confirmar({
      titulo: T("proyecto.shareTitulo",
        "¿Compartir este proyecto con la administración?"),
      lineas: [
        T("proyecto.shareConfirm",
          "Para tareas de desarrollo e investigación, permites que los datos "
          + "del proyecto se puedan consultar."),
        "· " + T("proyecto.shareSoloEstaVez", "Sí, solo esta vez"),
        "· " + T("proyecto.shareNoPrivacidad",
          "No, prefiero mantener la privacidad de mis proyectos"),
        "",
        T("proyecto.shareAcepta",
          "Si aceptas, el administrador podrá ver este proyecto en su panel "
          + "(nombre, programa y coreografía)."),
        T("proyecto.shareExportarJson",
          "Puedes exportar el proyecto a JSON en cualquier momento.")
      ],
      aceptar: T("proyecto.shareSi", "Sí, compartir"),
      alAceptar: function () { compartirAhora(p); }
    });
  }

  function compartirAhora(p) {
    var copia = JSON.parse(JSON.stringify(p));
    if (copia.composicion) delete copia.composicion.temas;
    fetch("api/proyecto/subir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consentimiento: true, proyecto: copia })
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.ok) {
          /* Decisión 26: sobra el aviso: la lista ya muestra que el
             proyecto está compartido. */
        } else {
          /* Decisión 28: los fallos van al buzón de Proyecto. */
          MDS.aviso(T("proyecto.compartirError",
                  { err: j.error || T("proyecto.errorDesconocido") }),
            { tipo: "error" });
        }
      })
      .catch(function (e) {
        MDS.aviso(T("proyecto.compartirError", { err: e.message }),
          { tipo: "error" });
      });
  }

  /* Nombre oficial del Planned según RFEP §4.11 (DOCUMENTOS):
   *   PLP-<PROGRAMA>-<NOMBRE>-<CLUB>-<CATEGORÍA>-<MODALIDAD>-<FEDERACIÓN>.pdf
   * Se compone SOLO con datos disponibles; lo no determinable se marca en
   * "faltan" (nunca se inventa: p. ej. FREE-F/FREE-M y SD-F/SD-M requieren
   * el sexo, que el proyecto no pide). */
  function plannedNombreOficial(p) {
    var prog = p.programa.programa || "", mod = p.programa.modalidad || "";
    var tagProg = null;
    if (mod === "libre" || mod === "parejas") tagProg = prog === "largo" ? "DL" : "DC";
    else if (mod === "solo_danza" || mod === "parejas_danza")
      tagProg = prog === "free_dance" ? "DL" : "ST";
    var modTag = null, modNota = null;
    var pl = p.planned || {};
    // el desplegable guarda "F-free" / "M-sd"…: el sexo es la primera letra
    var sexo = String(pl.sexo || "").trim().charAt(0).toUpperCase();
    if (mod === "parejas") modTag = "PA";
    else if (mod === "parejas_danza") modTag = "PD";
    else if (mod === "libre") {
      modTag = (sexo === "F" || sexo === "M") ? "FREE-" + sexo : null;
      modNota = T("app.faltaSexoFree", "FREE-F/FREE-M (falta sexo: no se inventa)");
    } else if (mod === "solo_danza") {
      modTag = (sexo === "F" || sexo === "M") ? "SD-" + sexo : null;
      modNota = T("app.faltaSexoSd", "SD-F/SD-M (falta sexo: no se inventa)");
    } else modNota = "tags de grupos §7.7 sin fuente para documentos";

    var faltan = [];
    if (!String(pl.club || "").trim()) faltan.push("CLUB");
    if (!String(pl.federacion || "").trim()) faltan.push(T("app.plpFederacion", "FEDERACIÓN"));
    if (!p.programa.categoria) faltan.push(T("app.plpCategoria", "CATEGORÍA"));
    if (!tagProg) faltan.push("PROGRAMA (tag DC-/DL-/ST-)");
    if (!modTag) faltan.push("MODALIDAD: " + modNota);
    if ((mod === "libre" || mod === "solo_danza") && !sexo) faltan.push("SEXO");

    var partes = {
      PROGRAMA: tagProg ? "PLP-" + tagProg : null,
      NOMBRE: String(pl.patinador || "").trim() || null,
      CLUB: String(pl.club || "").trim() || null,
      CATEGORIA: p.programa.categoria || null,
      MODALIDAD: modTag,
      FEDERACION: String(pl.federacion || "").trim() || null
    };
    var completo = faltan.length === 0 && partes.PROGRAMA && partes.NOMBRE;
    return {
      esquema: T("plp.esquema", "PLP-<PROGRAMA>-<NOMBRE>-<CLUB>-" +
              "<CATEGORÍa>-<MODALIDAD>-<FEDERACIÓN>.pdf"),
      fuente: T("plp.fuente", "RFEP Bases T-2027 §4.11 (DOCUMENTOS: «PLP: " +
                 "Planned archivo .pdf»; ejemplo oficial PLP-DC-ANA MILLÁN " +
                 "GIMENO-CP Utebo-JUVENIL-FREE-F-Aragonesa.pdf)"),
      partes: partes,
      nombre_sugerido: completo
        ? [partes.PROGRAMA, partes.NOMBRE, partes.CLUB, partes.CATEGORIA,
           partes.MODALIDAD, partes.FEDERACION].join("-") + ".pdf"
        : null,
      faltan: faltan,
      nota: T("plp.nota", "El formulario oficial WS nombra su propio PDF " +
             "(«<Patinador>_<Categoría>_…_contents.pdf»); este es el nombre " +
             "RFEP con el que ARCHIVAR el Planned.")
    };
  }

  function rellenarContentSheet(w, d) {
    function etiqueta(texto) {
      var labs = w.document.querySelectorAll(".label");
      for (var i = 0; i < labs.length; i++) {
        if (labs[i].textContent.trim() === texto) return labs[i];
      }
      return null;
    }
    function pon(texto, valor) {
      var lab = etiqueta(texto);
      if (!lab || !valor) return false;
      var el = lab.parentElement.querySelector("input, select, textarea");
      if (!el) return false;
      el.value = valor;
      el.dispatchEvent(new w.Event("input", { bubbles: true }));
      el.dispatchEvent(new w.Event("change", { bubbles: true }));
      return true;
    }
    var ok = true;
    ok = pon("Competitors Name", d.patinador) && ok;
    ok = pon("Category", d.categoria) && ok;
    ok = pon("Federation / Club", d.federacion) && ok;
    ok = pon("Representing", "Federation") && ok;
    // música: localizar etiquetas que terminan en "Choreography / Music"
    var mus = [], labs = w.document.querySelectorAll(".label"), i;
    for (i = 0; i < labs.length; i++) {
      if (/Choreography \/ Music$/.test(labs[i].textContent.trim())) {
        mus.push(labs[i].textContent.trim());
      }
    }
    if (mus.length === 1 && d.musica) {
      ok = pon(mus[0], d.musica) && ok;
    } else {
      var elegida = null;
      if (d.lado === "short") {
        for (i = 0; i < mus.length; i++) if (/^(Short|Style)/.test(mus[i])) elegida = mus[i];
      } else if (d.lado === "free") {
        for (i = 0; i < mus.length; i++) if (/^Free/.test(mus[i])) elegida = mus[i];
      }
      if (elegida && d.musica) ok = pon(elegida, d.musica) && ok;
    }
    return ok;
  }

  function abrirPlanned() {
    var p = MDS.proyecto.actual;
    if (!p) {
      /* Caso 18: se explica al lado, no tras pinchar. */
      MDS.haceFalta(T("biblioteca.creaProyecto",
        "Crea primero un proyecto."));
      return;
    }
    var f = plannedFaltan(p);
    if (f.length) { plannedAvisoFaltan(f); return; }
    var e = plannedHoja(p);
    if (!e || !e.archivo) {
      /* e.nota viene del manifest oficial de Content Sheets: se muestra tal
         cual (dato original). Solo se traduce el texto propio de MDS. */
      alert((e && e.nota) || T("resultado.plannedSinHoja"));
      return;
    }
    fetch("content-sheets/" + e.archivo).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).then(function (html) {
      var w = window.open("", "_blank");
      if (!w) {
        /* Caso 36: al buzón de Multipista. */
          MDS.aviso(T("multipista.popupBloqueado"), { tipo: "error" });
        return;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
      var intentos = 0, t = setInterval(function () {
        intentos++;
        var listo = w.document && w.document.querySelector(".details-grid");
        if (listo || intentos > 60) {
          clearInterval(t);
          if (!listo) {
            alert(T("resultado.plannedNoRelleno"));
            return;
          }
          rellenarContentSheet(w, {
            patinador: p.planned.patinador.trim(),
            federacion: p.planned.federacion.trim(),
            categoria: p.programa.categoria || "",
            lado: plannedLado(e, p),
            musica: plannedMusicaTexto(p)
          });
          w.focus();
        }
      }, 50);
    }).catch(function (err) {
      alert(T("resultado.plannedCargaError",
              { archivo: e.archivo, err: err.message }));
    });
  }

  function exportarPlannedJSON() {
    var p = MDS.proyecto.actual;
    if (!p) {
      /* Caso 18. */
      MDS.haceFalta(T("biblioteca.creaProyecto",
        "Crea primero un proyecto."));
      return;
    }
    var f = plannedFaltan(p);
    if (f.length) { plannedAvisoFaltan(f); return; }
    var e = plannedHoja(p);
    var doc = {
      tipo: "planned_programs_auxiliar",
      version: 1,
      generado: new Date().toISOString(),
      aviso: "JSON AUXILIAR. El Content Sheet oficial de World Skate (RFEP CIR039-26 · WS General 2027 §3.11) es el único documento admitido; este archivo solo conserva los datos rellenados.",
      content_sheet: e ? {
        archivo: e.archivo, nota: e.nota || null,
        indice_oficial: "https://www.sk8info.org.au/contentsheets.html",
        rfep: "https://fep.es/administracio/upload/competicio/content_sheets_2026.pdf"
      } : null,
      datos: {
        patinador: p.planned.patinador.trim(),
        club: p.planned.club.trim(),
        "Federación/Región/Autonomía": p.planned.federacion.trim(),
        sexo: p.planned.sexo || "",
        representing: "Federation (rellenado en el formulario oficial con la federación)",
        categoria: p.programa.categoria || "",
        modalidad: p.programa.modalidad || "",
        programa: p.programa.programa || "",
        temporada: p.programa.temporada || ""
      },
      musica: p.musica.temas.map(function (t) {
        var a = t.analisis || {};
        return {
          nombre: t.nombre,
          duracion_s: t.duracion,
          bpm: a.bpm ? a.bpm.valor : null,
          bpm_estado: a.bpm ? a.bpm.estado : null,
          compas: a.compas ? a.compas.valor : null,
          motor: a.motor || null
        };
      }),
      nomenclatura_oficial: plannedNombreOficial(p),
      elementos_coreografia: (p.coreografia.elementos || []).map(function (el, i) {
        return { orden: i + 1, tipo: el.tipo || "", inicio_s: el.inicio != null ? el.inicio : null,
                 duracion_s: el.duracion != null ? el.duracion : null, origen: el.origen || "" };
      }),
      nota_elementos: T("plp.notaElementos",
         "Los códigos y tiempos oficiales (Time/Code/Notes) se rellenan en la " +
         "hoja oficial con los códigos del reglamento WS de la modalidad; " +
         "SkateDS no los rellena para no inventar.")
     };
    var base = (p.planned.patinador || p.nombre || "planned")
      .replace(/[^\wáéíóúñüÁÉÍÓÚÑÜ -]/g, "_").replace(/\s+/g, "_");
    descargar(new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }),
              "planned_" + base + ".json");
  }

  /* ================= SECCIÓN: MÚSICA ================= */
  function duracionPorMetadatos(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var a = document.createElement("audio");
      a.preload = "metadata";
      a.onloadedmetadata = function () {
        var d = isFinite(a.duration) ? +a.duration.toFixed(2) : null;
        URL.revokeObjectURL(url);
        resolve(d);
      };
      a.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      a.src = url;
    });
  }

  /* La duración por metadatos, CON TOPE: algunos MP3 tardan mucho (el
     navegador casi lee el fichero entero) y añadir un archivo no puede
     depender de eso. Si no llega en 4 s se sigue sin ella (queda «?» y
     aparecerá al analizar). */
  function duracionConTope(file) {
    return new Promise(function (res) {
      var hecho = false;
      var t = setTimeout(function () {
        if (hecho) return;
        hecho = true;
        res(null);
      }, 4000);
      duracionPorMetadatos(file).then(function (d) {
        if (hecho) return;
        hecho = true;
        clearTimeout(t);
        res(d);
      });
    });
  }

  /* ---------- Posible duplicado al importar (aviso ANTES de guardar) ----------
   * Mismo nombre y mismo tamaño es, en la práctica, el mismo archivo: se
   * avisa y la persona decide. Lo que no tiene tamaño guardado (las entradas
   * de «Mis músicas» y las importadas antes de esta comprobación) se compara
   * por nombre y duración, midiendo la del archivo nuevo con tope de 4 s. Si
   * ni el tamaño ni la duración permiten comparar, el aviso dice «parece»:
   * nunca se afirma que dos archivos son idénticos con un solo dato. */
  /* Tema que ya tiene ese nombre, si existe. Sirve para poder DECIR cuál es
     en lugar de afirmar «ya está» sin más. Devuelve null si no se encuentra:
     entonces no se inventa el dato. */
  function yaImportada(nombre) {
    var p = MDS.proyecto.actual;
    var t = ((p && p.musica && p.musica.temas) || []).filter(function (x) {
      return x && x.nombre === nombre;
    })[0];
    if (t) return t;
    var m = ((MDS.mias && typeof MDS.mias.listar === "function")
             ? MDS.mias.listar() : []).filter(function (x) {
      return x && x.nombre === nombre;
    })[0];
    return m || null;
  }

  function comprobarDuplicado(file) {
    var nombre = file.name;
    var tam = (typeof file.size === "number") ? file.size : null;
    var p = MDS.proyecto.actual;
    var cands = [];
    ((p && p.musica && p.musica.temas) || []).forEach(function (t) {
      if (t && t.nombre === nombre) cands.push(t);
    });
    ((MDS.mias && typeof MDS.mias.listar === "function") ? MDS.mias.listar() : [])
      .forEach(function (m) { if (m && m.nombre === nombre) cands.push(m); });
    if (!cands.length) return Promise.resolve(false);
    if (tam != null) {
      for (var i = 0; i < cands.length; i++) {
        if (cands[i].bytes != null && cands[i].bytes === tam) return Promise.resolve(true);
      }
    }
    return duracionConTope(file).then(function (dur) {
      if (dur == null) return true;   // mismo nombre y nada más: coincidencia incierta
      for (var j = 0; j < cands.length; j++) {
        var d = cands[j].duracion;
        if (d != null && Math.abs(d - dur) < 0.5) return true;
      }
      return false;
    });
  }

  function añadirArchivos(files) {
    var p = MDS.proyecto.actual;
    /* El proyecto se restaura al arrancar de forma ASÍNCRONA (detrás de la
       consulta de roles). Si se importa antes de que termine, `actual` aún es
       null y la canción se quedaba solo en «Mis músicas»: en la pestaña Música
       no aparecía nada, y al reintentar saltaba el aviso de duplicado. Si el
       equipo tiene proyectos guardados, se abre el último aquí mismo. */
    if (!p) {
      try {
        var guardado = MDS.proyecto.lista();
        if (guardado && guardado.length) cargarProyectoUI();
        p = MDS.proyecto.actual;
      } catch (e) { p = null; }
    }
    if (!p) {
      /* Sin proyecto no se puede usar Música: el resto de la pestaña lo exige
         (analizar, validar, exportar…), así que importar y no ver la canción
         despista. Se dice y se lleva a donde se puede crear o abrir uno.
         Los archivos que ya estén en «Mis músicas» no se tocan: desde la
         Biblioteca se siguen añadiendo a un proyecto cuando haya uno. */
      MDS.haceFalta(T("musica.necesitaProyecto",
        "Para utilizar Música, primero debes crear o abrir un proyecto"));
      navegar("proyecto");
      return;
    }
    var pendientes = Array.prototype.slice.call(files);
    /* Archivos cuya duración no se ha podido medir: se avisan al FINAL, junto
       al resumen, para que el mensaje no lo borre el recuento de guardados. */
    var sinDuracion = [];
    /* Cancelados por parecer duplicados: se cuentan para el resumen final. */
    var omitidos = 0;
    $("estado-analisis").textContent = T("musica.guardando", { n: pendientes.length });

    /* Guardado de UN archivo: es el camino de siempre, sin cambios de
       comportamiento. Se ha sacado fuera para que el aviso de duplicado
       pueda preguntar antes sin tocar este flujo. */
    function importarUno(file) {
      var tid = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      /* PRIMERO el audio a IndexedDB y el registro en «Mis músicas»: el
       * archivo se VE enseguida, que es lo que la persona está esperando.
       * La duración va DESPUÉS: algunos MP3 hacen que el navegador lea el
       * fichero casi entero solo para saber cuánto dura, y no hay que
       * hacerle esperar a la persona por un número que no le bloquea.
       * Cuando el metadato llega (con un tope de 4 s por si el navegador
       * no lo sabe), se anota en el registro y en el proyecto y se
       * repinta; si no llega, queda «?» y la duración real aparece al
       * analizar, como ya pasaba. */
      return MDS.proyecto.audio.guardar(tid, file).then(function () {
        MDS.mias.registrar({ id: tid, nombre: file.name, duracion: null });
        if (p) {
          p.musica.temas.push({
            id: tid, nombre: file.name, duracion: null,
            analisis: null, datos: null,
            /* Tamaño del archivo: con él, la próxima importación detecta un
               duplicado sin necesidad de decodificar nada. Campo nuevo y
               opcional: las entradas antiguas simplemente no lo tienen. */
            bytes: (typeof file.size === "number") ? file.size : null
          });
        }
        // Música nueva: el audio de la anterior se queda en memoria y
        // haría que se escuchara (y se exportara) lo viejo.
        if (MDS.motores.exportacion) MDS.motores.exportacion.limpiarCache();
        pintarTemas();
        biblioPintarMias();
        return duracionConTope(file).then(function (dur) {
          /* Sin duración no se puede asegurar que el archivo sea audio: el
             navegador no ha podido leerlo. Se avisa en su momento (el
             archivo sigue en la lista, no se tira nada) para que la persona
             sepa por qué aparece «?» y no se entere al ir a analizar. */
          if (dur == null) {
            sinDuracion.push(file.name);
            return;
          }
          MDS.mias.registrar({ id: tid, nombre: file.name, duracion: dur });
          if (p) {
            var t = (p.musica.temas || []).filter(function (x) {
              return x && x.id === tid;
            })[0];
            if (t) t.duracion = dur;
          }
          pintarTemas();
          biblioPintarMias();
        });
      });
    }

    pendientes.reduce(function (prom, file) {
      return prom.then(function () {
        /* AVISO DE POSIBLE DUPLICADO: se hace ANTES de guardar el audio ni
           crear la entrada. Si la persona cancela, no se crea nada. */
        return comprobarDuplicado(file).then(function (dup) {
          if (!dup) return importarUno(file);
          /* Decisión 2: NO se añade por defecto. Se dice en qué tema está la
             canción y se ofrece un botón para añadirla igualmente. Antes la
             ventana del navegador bloqueaba todo para algo que no destruye
             nada y dejaba dos temas con el mismo sonido.
             OJO: `comprobarDuplicado` devuelve un booleano, no el tema. Para
             nombrarlo hay que buscarlo; si no se encuentra, NO se inventa. */
          omitidos++;
          var caja = $("estado-analisis");
          if (caja) caja.textContent = "";
          var ya = yaImportada(file.name);
          var donde = ya && ya.nombre
            ? T("musica.duplicadoDonde",
              "Ya está como el tema «{n}». No la he añadido otra vez: dos "
              + "temas con el mismo sonido lían el montaje.", { n: ya.nombre })
            : "";
          MDS.confirmar({
            titulo: T("musica.duplicadoTitulo",
              "Esta canción ya está en el proyecto"),
            lineas: [
              T("musica.duplicadoAviso", { t: file.name },
                "«{t}» parece una canción que ya tienes importada en este "
                + "dispositivo."),
              donde,
              T("musica.duplicadoPregunta",
                "¿Quieres añadirla otra vez de todas formas?")
            ].filter(Boolean),
            aceptar: T("musica.duplicadoAnadir", "Añadir igualmente"),
            cancelar: T("musica.duplicadoNoAnadir", "No, dejarlo como está"),
            alAceptar: function () { importarUno(file); }
          });
          /* Quitar el `return importarUno(file)` que había aquí: era
             inalcanzable y, si alguien movía el `return null`, al cancelar
             volvería a importar sin preguntar. La única vía para añadir la
             canción cuando parece duplicada es `alAceptar`, arriba. */
          return null;
        });
      });
    }, Promise.resolve()).then(function () {
      // el modo se recalcula: archivos | concepto | ambos
      if (p) {
        recalcularModo();
        guardarLocal();
        $("estado-analisis").textContent =
          T("musica.guardados", { n: p.musica.temas.length });
        pintarInfoProyecto();
        /* Una canción recién importada todavía sale sin analizar, pero tiene que
         * verse ya en el desplegable «Tema» sin salir de la pestaña. */
        temasCambiaron();
      } else {
        /* Sin proyecto: la música queda en «Mis músicas» de la Biblioteca. */
        $("estado-analisis").textContent =
          T("musica.guardadosSinProyecto", { n: pendientes.length },
            "{n} archivo(s) guardados en «Mis músicas» de la Biblioteca " +
            "(sin proyecto activo).");
      }
      /* Y al final, sin tapar el resumen: los cancelados por parecer
         duplicados se cuentan, para que quede claro qué pasó con ellos. */
      if (omitidos > 0) {
        $("estado-analisis").textContent += " " +
          T("musica.duplicadoOmitidos", { n: omitidos },
            "{n} archivo(s) no importado(s): has cancelado por parecer "
            + "duplicados. No se ha creado nada nuevo.");
      }
      /* Y al final, sin tapar el resumen: los archivos que el navegador no ha
         podido medir se nombran, porque si no la persona se entera al ir a
         analizar y no sabe por qué su música sale con «?». */
      if (sinDuracion.length) {
        $("estado-analisis").textContent += " " +
          T("musica.durNoMedida",
            { t: sinDuracion.map(function (n) { return "«" + n + "»"; }).join(", ") },
            "{t} está(n) guardado(s), pero no se ha podido medir su duración: "
            + "puede que el navegador no sepa leer este archivo.");
      }
    }).catch(function (e) {
      $("estado-analisis").textContent = T("musica.errorGuardando", { err: e.message });
    });
  }

  function recalcularModo() {
    var p = MDS.proyecto.actual;
    if (!p) return;
    var hayT = p.musica.temas.length > 0;
    var hayC = !!(p.musica.concepto && p.musica.concepto.trim());
    p.musica.modo = hayT && hayC ? "ambos" : (hayT ? "archivos" : (hayC ? "concepto" : "archivos"));
  }

  /* Descargar el archivo ORIGINAL de una canción, tal y como se guardó.
   *
   * NO es una exportación ni una mezcla: es el mismo archivo que entró, byte a
   * byte, saliendo de donde estaba guardado. Por eso el botón y el mensaje
   * dicen «original», para que nadie lo confunda con el resultado de montar
   * varias pistas, que es otra operación distinta y está en el Editor musical.
   *
   * El audio vive en IndexedDB (IndexedDB no tiene carpeta de descargas), así
   * que hay que sacarlo, hacer un Blob y guardarlo con un enlace temporal. */
  function descargarTemaOriginal(indice) {
    var p = MDS.proyecto.actual;
    if (!p) return;
    var t = p.musica.temas[indice];
    if (!t) return;
    var caja = $("estado-analisis");

    Promise.resolve().then(function () {
      return MDS.proyecto.audio.obtener(t.id);
    }).then(function (blob) {
      if (!blob) {
        if (caja) caja.textContent = T("musica.sinAudioLocal", { t: t.nombre },
          "«{t}» no tiene el audio guardado en este equipo.");
        return;
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = t.nombre || ("audio-" + t.id);
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      if (caja) caja.textContent = T("musica.descargadoOriginal", { t: t.nombre },
        "Descargado el archivo original de «{t}».");
    }).catch(function (e) {
      if (caja) caja.textContent = T("musica.errorDescargando",
        { t: t.nombre, e: (e && e.message) || e },
        "No se ha podido descargar «{t}»: {e}");
    });
  }

  /* Avisa de que la lista de canciones ha cambiado, para que se repinten las
   * cosas que dependen de ella SIN necesidad de cambiar de pestaña.
   *
   * El problema que arregla: el desplegable «Tema» (y con él el transporte y
   * las ediciones) se construyen en `pintarEditor()`, y eso solo pasaba al
   * ENTRAR en la pestaña Música. Así que después de importar o de analizar el
   * desplegable se quedaba como estaba: la canción acababa de aparecer en la
   * lista de arriba pero no en el desplegable, y el usuario tenía que salirse
   * de la pestaña y volver a entrar para verla. */
  function temasCambiaron() {
    try { ajustarTramoAlTema(); } catch (e) { /* si no está montado, nada que ajustar */ }
    try { pintarEditor(); } catch (e) { /* el editor puede no estar listo */ }
  }

  /* Quita UNA canción del proyecto activo (Música), con los avisos de
     siempre. Devuelve true si se quitó y false si el usuario canceló o el
     tema no estaba. La usa el ✕ de la lista de Música y también la ✕ de
     «Mis músicas» cuando el archivo forma parte del proyecto, para que en
     los dos sitios se pregunten las mismas cosas y se limpie lo mismo. */
  function quitarTemaProyecto(t) {
    var p = MDS.proyecto.actual;
    if (!p || !t || !t.id) return false;
    var i = (p.musica.temas || []).indexOf(t);
    if (i < 0) return false;
    // Aviso ANTES de borrar: si hay fragmentos usando esta música, se van
    // a quedar apuntando a algo inexistente y ni el audio ni el export
    // funcionarían (ni avisaban de por qué).
    var usados = p.composicion.fragmentos.filter(function (f) {
      return f.temaId === t.id;
    });
    /* Decisiones 3 y 4: cuadro en pantalla con copia de seguridad real antes
       de quitar el tema. Si se usa en la composición, se LISTAN los fragmentos
       afectados y se retiran al aceptar, para no dejar el montaje roto. */
    var detalle = T("musica.confirmBorrar", { t: t.nombre },
      "¿Borrar la música «{t}»?");
    if (usados.length) {
      var lista = usados.map(function (f, k) {
        return "· " + T("musica.fragmentoNum", { n: k + 1 },
          "Fragmento {n}");
      }).join("\n");
      detalle = T("musica.confirmUsadaEnComp",
        { t: t.nombre, n: usados.length },
        "«{t}» se usa en {n} fragmento(s) de la composición.") +
        "\n\n" + lista + "\n\n" +
        T("musica.confirmUsadaQuita",
          "Si la borras, esos fragmentos se quitan del montaje.");
    }
    var aceptado = false;
    /* Incidencia 5: Sí / No / Cancelar, con la misma pregunta para las dos
       puertas de retirada. `confirmarRetirar` solo llama a alQuitar si la
       copia queda guardada (Sí) o si el usuario elige «No» sin copia. */
    MDS.confirmarRetirar({
      titulo: T("retirar.pregunta",
        "¿Quieres guardar una copia de esta pista en el disco antes de " +
        "quitarla del proyecto?"),
      detalle: detalle,
      alGuardar: function () {
        return MDS.proyecto.audio.obtener(t.id).then(function (blob) {
          if (!blob) return null;
          var f = (t.nombre || "tema").replace(/[^\w\-]+/g, "_");
          descargar(blob, f);
          return f;
        }, function () { return null; });
      },
      alQuitar: function () {
        aceptado = true;
        /* El borrado COMPLETO de antes: audio de IndexedDB, registro de
           «Mis músicas», fragmentos del montaje, estado del editor, refresco
           de la interfaz y guardado. Es el mismo cuerpo que había tras el
           confirm(), no una versión resumida. */
        if (ed.temaId === t.id) {
          ed.temaId = null;
          ed.estado = null;
          ed.cacheOnda = null;
          ed.resumenOnda = null;
          ed.bufferOnda = null;
        }
        MDS.proyecto.audio.borrar(t.id);
        p.musica.temas.splice(i, 1);
        /* Y su registro de «Mis músicas» también. Si no, quedaba apuntando a
           un audio que se acaba de borrar de IndexedDB: una canción en la
           lista que no se puede ni escuchar ni descargar. El ✕ de la
           Biblioteca ya hacía esta limpieza por su cuenta («o se quedaría un
           registro sin audio»), pero el ✕ de Música pasa por aquí y se la
           saltaba. */
        if (MDS.mias) MDS.mias.quitar(t.id);
        // Se va una música: fuera su audio de la caché. Si no se limpia, al
        // meter otra se sigue escuchando (y exportando) la que se borró.
        if (MDS.motores.exportacion) MDS.motores.exportacion.limpiarCache();
        recalcularModo();
        guardarLocal();
        temasCambiaron();
        pintarTemas();
        refrescarTodo();
      }
    });
    return aceptado;
  }

  function pintarTemas() {
    var p = MDS.proyecto.actual;
    var ul = $("lista-temas");
    if (!p || !p.musica.temas.length) {
      ul.innerHTML = "<li class='vacio'>" + el("musica.sinTemas") + "</li>";
      return;
    }
    ul.innerHTML = p.musica.temas.map(function (t, i) {
      /* El nombre, la duración y el estado van en SU propio bloque flexible.
         Antes eran texto suelto delante de los botones: competÃan por el ancho
         y, con nombres largos de archivo, el botón «Separar» se salÃa de la
         tarjeta y quedaba tapado por la tarjeta de al lado. */
      return "<li><span class='tema-info'>" + esc(t.nombre) +
        " <span class='ayuda'>(" + (t.duracion ? txt(t.duracion) : "?") + ")" +
        (t.analisis ? " · " + T("musica.estadoAnalizado")
                    : " · " + T("musica.estadoSinAnalizar")) + "</span></span> " +
        /* Descargar el ORIGINAL guardado. Se rotula a propósito como
         * «original» y no como «mezcla» o «exportación», porque eso es
         * exactamente lo que es: el archivo que entró, sin pasar por el
         * montaje ni por el editor. La mezcla es otra cosa y tiene su propio
         * sitio, en el Editor musical. */
        "<button data-descarga-tema='" + i + "' title='" +
        esc(T("musica.descargarOriginal", "Descargar el archivo original de esta canción")) +
        "'>⭳</button> " +
        /* Separar voz e instrumentos desde Música: mismo trabajo común
           que en la Biblioteca (motor por bloques, progreso y cancelación
           aquí mismo, y transferencia al Editor musical). */
        "<button data-sep-tema='" + i + "' title='" +
        esc(T("biblioteca.separar", "Separar voz e instrumentos")) +
        "'>" + esc(T("biblioteca.separar", "Separar")) + "</button> " +
        "<button data-del-tema='" + i + "' title='" +
        esc(T("musica.quitarTema")) + "'>✕</button></li>";
    }).join("");
    /* Botón de descargar el original, en cada canción. */
    ul.querySelectorAll("[data-descarga-tema]").forEach(function (b) {
      b.onclick = function () { descargarTemaOriginal(+b.dataset.descargaTema); };
    });
    /* Botón de separar voz/instrumental en cada canción: pide el trabajo
       común (biblioSepararTema) señalando ESTA pestaña, para que el
       progreso y los avisos se vean aquí y no solo en la Biblioteca. */
    ul.querySelectorAll("[data-sep-tema]").forEach(function (b) {
      b.onclick = function () {
        var t = p.musica.temas[+b.dataset.sepTema];
        if (t) biblioSepararTema(t, "musica");
      };
    });
    ul.querySelectorAll("[data-del-tema]").forEach(function (b) {
      b.onclick = function () {
        var i = +b.dataset.delTema;
        quitarTemaProyecto(p.musica.temas[i]);
      };
    });
    // selector de temas de composición
    var sel = $("sel-tema-frag");
    var val = sel.value;
    sel.innerHTML = '<option value="">—</option>' + p.musica.temas.map(function (t) {
      return "<option value='" + t.id + "'>" + esc(t.nombre) + "</option>";
    }).join("");
    // Si la música que estaba seleccionada ya no está (se borró), se elige la
    // última que se haya cargado, que es lo que espera el usuario.
    var existe = p.musica.temas.some(function (t) { return t.id === val; });
    if (!existe && p.musica.temas.length) {
      val = p.musica.temas[p.musica.temas.length - 1].id;
    }
    sel.value = val;
    ajustarTramoAlTema();
    sel.onchange = ajustarTramoAlTema;
  }

  /* Fragmentos cuya música ya no está cargada.
   * Pasa al borrar o sustituir una música: el fragmento se queda apuntando a
   * algo que ya no existe, y entonces no suena ni se exporta. */
  function fragmentosSinMusica() {
    var p = MDS.proyecto.actual;
    if (!p || !p.composicion) return [];
    return p.composicion.fragmentos.filter(function (f) {
      return !p.musica.temas.some(function (t) { return t.id === f.temaId; });
    });
  }

  /* Si hay fragmentos rotos, lo dice con claridad y no sigue: es mejor que
     exportar un programa con un hueco o con la canción equivocada. */
  function avisarSiFaltaMusica() {
    var roto = fragmentosSinMusica();
    if (!roto.length) return false;
    var lista = roto.map(function (f, i) {
      return "  " + T("composicion.faltanMusicaLinea",
                      { n: i + 1,
                        nombre: f.temaNombre || T("composicion.sinNombre", "sin nombre") },
                      "· Fragmento {n}: «{nombre}»");
    }).join("\n");
    /* Caso 46: al buzón, es informativo con lista. */
    MDS.aviso(T("composicion.faltanMusicaTitulo",
             "Hay fragmentos que usan una música que ya no está cargada:") +
          "\n\n" + lista +
          "\n\n" + T("composicion.faltanMusicaInstr",
                     "En Composición, pulsa 🎵 en cada uno y elige otra música.") +
          "\n\n" + T("composicion.faltanMusicaAdvertencia",
                     "No se reproduce ni se exporta hasta arreglarlo, para no entregar un programa con la canción equivocada."));
    return true;
  }

  /* Ajusta los campos «Desde» y «Hasta» a la música elegida.
   * Sin esto, al cambiar de canción se quedaba el tramo de la anterior: si la
   * nueva era más corta, el tramo se salía del audio y el fragmento salía
   * mal recortado (o directamente no sonaba). */
  function ajustarTramoAlTema() {
    var p = MDS.proyecto.actual;
    var sel = $("sel-tema-frag");
    var ini = $("inp-frag-ini"), fin = $("inp-frag-fin");
    if (!p || !sel || !ini || !fin) return;
    var tema = p.musica.temas.find(function (t) { return t.id === sel.value; });
    var dur = tema && tema.duracion ? tema.duracion : null;
    if (dur) {
      ini.max = String(Math.floor(dur));
      fin.max = String(Math.floor(dur));
    } else {
      ini.removeAttribute("max");
      fin.removeAttribute("max");
    }
    var a = parseFloat(ini.value) || 0;
    var b = parseFloat(fin.value) || 0;
    if (dur) {
      // Si el tramo no cabe en la música nueva, se recorta al final.
      if (a >= dur) a = Math.max(0, dur - 1);
      if (b > dur) b = dur;
      if (b <= a) b = Math.min(dur, a + 10);
      ini.value = a;
      fin.value = b;
    }
  }

  function datosDeTema(tema, opciones) {
    /* Tras una recarga, tema.datos viene de JSON y es {} (no ArrayBuffer):
     * hay que validarlo o ir a buscarlo a IndexedDB. */
    if (tema.datos && typeof tema.datos.slice === "function") {
      return Promise.resolve(tema.datos);
    }
    /* Una pieza de biblioteca no tiene audio en este equipo, pero sí se puede
     * analizar: se pide a la fuente y lo analiza este dispositivo. Va por
     * `bibAudioPieza`, las mismas tres vías que usa el editor (Drive pasa por
     * el servidor, el manifiesto lo trae el navegador): una misma pieza no
     * puede servir para editar y no para analizar. El búfer NO se guarda en
     * `tema.datos` a propósito. El proyecto no se lleva un MP3
     * entero dentro, y `tema.datos` acaba serializándose al guardar, así que
     * dejar ahí el audio convertiría un proyecto pequeño en uno enorme.
     *
     * `opciones.control` es lo que permite cancelar: sin él, la petición
     * seguiría abierta aunque la persona haya pulsado «Cancelar». */
    if (bibEsReferencia(tema)) {
      return bibAudioPieza(tema, opciones || {});
    }
    return MDS.proyecto.audio.obtener(tema.id).then(function (blob) {
      if (!blob) throw new Error(T("musica.audioNoEncontrado", { n: tema.nombre }));
      return blob.arrayBuffer();
    }).then(function (buf) { tema.datos = buf; return buf; });
  }

  function analizarTodos() {
    var p = MDS.proyecto.actual;
    if (!p || !p.musica.temas.length) {
      $("estado-analisis").textContent = T("multipista.sinTemasAnalizar");
      return;
    }
    var i = 0;
    $("btn-analizar").disabled = true;
    function paso() {
      if (i >= p.musica.temas.length) {
        /* El resumen dice lo que pasó de verdad. Antes ponía «✅ Análisis
         * completado (N)» pase lo que pase, y el aviso por tema se quedaba
         * debajo un instante y lo tapaba: con una pieza de biblioteca —que no
         * trae audio y por tanto no se puede analizar— se leía que todo estaba
         * bien y el tema se quedaba sin analizar para siempre, sin explicación.
         * Ahora se cuenta cuántos salieron y cuáles no. */
        var sinAnalizar = p.musica.temas.filter(function (x) { return !x.analisis; });
        if (sinAnalizar.length) {
          $("estado-analisis").textContent = T("musica.analizadoConFallos", {
            ok: p.musica.temas.length - sinAnalizar.length,
            total: p.musica.temas.length,
            lista: sinAnalizar.map(function (x) { return x.nombre; }).join(", ")
          }, "Analizados {ok} de {total}. Sin analizar: {lista}.");
        } else {
          $("estado-analisis").textContent = T("musica.analizadoTodo", {
            n: p.musica.temas.length
          }, "✅ Análisis completado: {n} tema(s).");
        }
        $("btn-analizar").disabled = false;
        guardarLocal();
        refrescarTodo();
        /* Esto es lo que faltaba: al terminar el análisis los temas ya tienen
         * datos, así que el desplegable «Tema» tiene que poblarse AHORA. Antes solo
         * se repintaba al volver a entrar en la pestaña, y el usuario veía el aviso
         * de «analiza primero» con la canción ya analizada al lado. */
        temasCambiaron();
        return;
      }
      var t = p.musica.temas[i];
      $("estado-analisis").textContent =
        T("musica.analizando", { i: i + 1, total: p.musica.temas.length, t: t.nombre });
      datosDeTema(t).then(function (buf) {
        return MDS.motores.analisis.analizar(buf);
      }).then(function (an) {
        t.analisis = an;
        t.duracion = an.duracion;
        /* Se marca el análisis como hecho bajo el contrato del reloj musical.
         * Sin esta marca no hay forma de distinguir un análisis de ahora, con
         * el detector bueno, de uno guardado antes, con el detector que se
         * equivocaba la mitad de las veces. Los antiguos se migran con
         * confianza 0 (no verificados) y los nuevos se aceptan como cálculo
         * automático normal. */
        t.analisis_contrato = (MDS.motores.reloj || {}).VERSION || 1;
        i++;
        setTimeout(paso, 0); // cede la UI entre temas
      }).catch(function (e) {
        /* El motivo se explica en el idioma de la interfaz. Si la pieza es una
         * referencia externa y el servidor la ha rechazado, el código dice por
         * qué; si es otra cosa, vale el mensaje del propio fallo. */
        e.nombre = t.nombre;
        $("estado-analisis").textContent =
          T("musica.noSePudoAnalizar", {
            t: t.nombre,
            e: bibEsReferencia(t) ? bibMotivoSinAudio(e) : e.message
          });
        i++;
        setTimeout(paso, 0);
      });
    }
    paso();
  }

  /* Los valores de la heurística (clima, mood, estructura) son del motor y
   * NO se tocan: aquí solo se traducen al pintarlos. Si aparece uno nuevo,
   * se muestra tal cual. */
  var CLIMA_I18N = {
    neutral: "musica.clima.neutral",
    intenso: "musica.clima.intenso",
    fluido: "musica.clima.fluido",
    misterio: "musica.clima.misterio",
    luminoso: "musica.clima.luminoso",
    "frío": "musica.clima.frio",
    "épico": "musica.clima.epico",
    "cálido": "musica.clima.calido",
    abierto: "musica.clima.abierto",
    "rítmico": "musica.clima.ritmico",
    "melancólico": "musica.clima.melancolico"
  };
  var MOOD_I18N = {
    "composición": "musica.mood.composicion",
    "energía": "musica.mood.energia",
    variedad: "musica.mood.variedad",
    "alegría": "musica.mood.alegria",
    "tensión": "musica.mood.tension"
  };
  var ESTRUCTURA_I18N = {
    "arco con desarrollo (intro → clímax → cierre)": "musica.estructura.arcoDesarrollo",
    "arco simple (entrada → clímax → salida)": "musica.estructura.arcoSimple"
  };
  function tradHeuristica(mapa, valor) {
    return (valor && mapa[valor]) ? T(mapa[valor]) : valor;
  }

  function pintarCriterios() {
    var p = MDS.proyecto.actual;
    if (!p) return;
    var c = MDS.motores.ia.concepto(p.musica.concepto || "");
    var h = "<ul class='lista'>";
    h += "<li><strong>" + esc(T("musica.climaDetectado")) + ":</strong> " +
         esc(tradHeuristica(CLIMA_I18N, c.clima)) + " · " +
         esc(tradHeuristica(MOOD_I18N, c.mood)) + "</li>";
    if (c.palabras_clave.length) {
      h += "<li><strong>" + esc(T("musica.palabrasClave")) + ":</strong> " +
           esc(c.palabras_clave.join(", ")) + "</li>";
    }
    h += "<li><strong>" + esc(T("musica.estructuraSugerida")) + ":</strong> " +
         esc(tradHeuristica(ESTRUCTURA_I18N, c.estructura_sugerida)) + "</li>";
    h += "<li>" + T("musica.bpmObjetivo") + "</li>";
    h += "<li>" + esc(T("musica.sinDescargas")) + "</li></ul>";
    $("criterios-musicales").innerHTML = h;
  }

  /* ================= SECCIÓN: ANÁLISIS ================= */
  function pintarAnalisis() {
    var p = MDS.proyecto.actual;
    if (!p || !p.musica.temas.length) {
      $("tabla-analisis").innerHTML =
        '<p class="ayuda">' + T("analisis.queTengoVacio") + "</p>";
      $("fragmentos-propuestos").innerHTML =
        '<p class="ayuda">' + T("analisis.quePuedoVacio") + "</p>";
      pintarRelojMusical();
      pintarEncaje();
      return;
    }
    var h = "<table class='tabla'><tr><th>" +
            esc(T("composicion.tema", "Tema")) + "</th><th>" +
            esc(T("analisis.thDuracion", "Duración")) +
            "</th><th>BPM</th><th>" +
            esc(T("analisis.lblCompas", "Compás")) + "</th><th>" +
            esc(T("analisis.thSilencios", "Silencios")) + "</th><th>" +
            esc(T("analisis.thSecciones", "Secciones")) + "</th><th>" +
            esc(T("analisis.thTonalidad", "Tonalidad")) + "</th></tr>";
    p.musica.temas.forEach(function (t) {
      h += "<tr><td>" + esc(t.nombre) + "</td>";
      if (!t.analisis) {
        h += "<td colspan='6' class='ayuda'>" +
             esc(T("musica.estadoSinAnalizar", "sin analizar")) + "</td></tr>";
        return;
      }
      var a = t.analisis;
      h += "<td>" + txt(a.duracion) + "</td>" +
           "<td>" + (a.bpm.valor ? a.bpm.valor + " (" + Math.round(a.bpm.confianza * 100) + "%)" : "—") + "</td>" +
           "<td>" + esc(a.compas.valor) + " <span class='ayuda'>" + esc(nombreEstado(a.compas.estado)) + "</span></td>" +
           "<td>" + a.silencios.length + "</td>" +
           "<td>" + a.estructura.length + "</td>" +
           "<td title='" + esc(textoEnPantalla(a.tonalidad.nota)) + "'>🕓 " +
           esc(T("estado.pendiente", "pendiente")) + "</td></tr>";
    });
    h += "</table>";
    $("tabla-analisis").innerHTML = h;
    pintarRelojMusical();

    // ---- Fragmentos utilizables, con corte ajustable y escucha -------------
    //
    // Antes esto era una fila de botones «Usar 12.0-28.0 (16 s)» y al pulsarlo
    // saltaba a Composición con los campos puestos. Ahora cada fragmento trae
    // sus propias casillas de inicio y fin, se puede escuchar solo, y se añade
    // a la composición sin saltar de pestaña: quien decide qué se queda es el
    // usuario, no la app.
    var hf = "";
    p.musica.temas.forEach(function (t) {
      if (!t.analisis) return;
      var pts = t.analisis.puntos_corte || [];
      var cands = [];
      for (var i = 1; i < pts.length && cands.length < 6; i++) {
        var d = pts[i].t - pts[i - 1].t;
        if (d >= 10) cands.push({ ini: pts[i - 1].t, fin: pts[i].t, d: d });
      }
      if (!cands.length && t.duracion) {
        cands.push({ ini: 0, fin: t.duracion, d: t.duracion });
      }
      if (!cands.length) return;

      hf += "<h3>" + esc(t.nombre) +
        '<span class="ayuda"> ' + txt(t.duracion || 0) + " s</span></h3>" +
        '<div class="lista-fragmentos">';
      cands.forEach(function (c, ci) {
        hf += '<div class="fila-fragmento" data-tema="' + esc(t.id) +
          '" data-cand="' + ci + '">' +
          '<span class="ayuda">🎵 ' + txt(c.ini) + " - " + txt(c.fin) +
          " (" + Math.round(c.d) + " s)</span>" +
          '<input type="number" step="0.5" min="0" class="f-ini" value="' +
          c.ini.toFixed(1) + '" aria-label="' + esc(T("tipo.inicio", "Inicio")) + '">' +
          '<input type="number" step="0.5" min="0" class="f-fin" value="' +
          c.fin.toFixed(1) + '" aria-label="' + esc(T("analisis.lblFin", "Fin")) + '">' +
          '<button class="mini f-escuchar">▶ ' +
          esc(T("biblioteca.escuchar", "Escuchar")) + '</button>' +
          '<button class="mini f-anadir">+ ' +
          esc(T("analisis.anadir", "Añadir")) + '</button>' +
          "</div>";
      });
      hf += "</div>";
    });
    if (hf) {
      hf += '<p class="ayuda">' +
        esc(T("analisis.fragmentosAyuda",
          "Puedes corregir el inicio y el final a mano antes de añadir: los cortes que da el análisis son una propuesta, no la última palabra.")) +
        "</p>";
    }
    $("fragmentos-propuestos").innerHTML = hf ||
      '<p class="ayuda">' +
      esc(T("analisis.fragmentosSin",
        "Analiza los temas para ver fragmentos con cortes naturales.")) + '</p>';

    // Escuchar un fragmento suelto, sin tocar la composición.
    $("fragmentos-propuestos").querySelectorAll(".f-escuchar").forEach(function (b) {
      b.onclick = function () {
        var fila = b.closest(".fila-fragmento");
        var tema = p.musica.temas.find(function (x) {
          return x.id === fila.dataset.tema;
        });
        if (!tema) return;
        reproducirRango(tema,
          parseFloat(fila.querySelector(".f-ini").value),
          parseFloat(fila.querySelector(".f-fin").value), b);
      };
    });

    // Añadir a la composición, sin cambiar de pestaña.
    $("fragmentos-propuestos").querySelectorAll(".f-anadir").forEach(function (b) {
      b.onclick = function () {
        var fila = b.closest(".fila-fragmento");
        var tema = p.musica.temas.find(function (x) {
          return x.id === fila.dataset.tema;
        });
        if (!tema) return;
        if (anadirFragmentoDe(tema,
              parseFloat(fila.querySelector(".f-ini").value),
              parseFloat(fila.querySelector(".f-fin").value))) {
          pintarComposicion();
          pintarEncaje();
          pintarFragmentosEnAnalisis();
        }
      };
    });

    pintarFragmentosEnAnalisis();
    pintarEncaje();
  }

  /* ---------- Composición desde la pantalla de Análisis ----------

     Añadir y quitar sin saltar de pestaña es lo que se pidió: se consulta el
     análisis, se prueba trozo a trozo y se elige, todo sin salir de ahí. */
  function anadirFragmentoDe(tema, ini, fin) {
    var p = MDS.proyecto.actual;
    if (!p) {
      /* Decisión 16: se explica al lado en vez de saltar después. */
      MDS.haceFalta(T("musica.sinProyecto",
        "Crea primero un proyecto (sección Proyecto)."));
      return false;
    }
    try {
      MDS.motores.composicion.addFrag(p.composicion, {
        temaId: tema.id, temaNombre: tema.nombre,
        inicio: ini, fin: fin, duracion_tema: tema.duracion || Infinity
      });
    } catch (e) {
      /* Casos 43-50: fallos al buzón de su pantalla. */
      MDS.aviso(textoEnPantalla(e.message), { tipo: "error" });
      return false;
    }
    guardarLocal();
    return true;
  }

  /* Reproducir solo un trozo de un tema, sin montarlo en la composición. */
  function reproducirRango(tema, ini, fin, boton) {
    if (avisarSiFaltaMusica()) return;
    if (!(fin > ini)) {
      /* Validación de formulario: al lado. */
              MDS.haceFalta(T("editor.rangoVacio",
              "El final tiene que ser mayor que el inicio."));
      return;
    }
    if (boton) boton.disabled = true;
    if (srcPlay) { try { srcPlay.stop(); } catch (e) {} srcPlay = null; }
    datosDeTema(tema).then(function (buf) {
      ctxPlay = ctxPlay ||
        new (window.AudioContext || window.webkitAudioContext)();
      if (ctxPlay.state === "suspended") ctxPlay.resume();
      return ctxPlay.decodeAudioData(buf.slice(0)).then(function (dec) {
        var desde = Math.max(0, Math.floor(ini * dec.sampleRate));
        var hasta = Math.min(dec.length, Math.ceil(fin * dec.sampleRate));
        if (hasta <= desde) {
          throw new Error(T("analisis.tramoFueraAudio",
                            "El tramo está fuera del audio."));
        }
        var trozo = ctxPlay.createBuffer(
          dec.numberOfChannels, hasta - desde, dec.sampleRate);
        for (var c = 0; c < dec.numberOfChannels; c++) {
          trozo.copyToChannel(dec.getChannelData(c).subarray(desde, hasta), c);
        }
        srcPlay = ctxPlay.createBufferSource();
        srcPlay.buffer = trozo;
        srcPlay.connect(ctxPlay.destination);
        srcPlay.start();
        srcPlay.onended = function () {
          srcPlay = null;
          if (boton) boton.disabled = false;
        };
      });
    }).catch(function (e) {
      if (boton) boton.disabled = false;
      MDS.aviso(T("editor.noSePudoEscuchar", { err: (e.message || e) },
              "No se pudo escuchar: " + (e.message || e)));
    });
  }

  /* Lo que hay ahora mismo en la composición, dentro de la pestaña Análisis. */
  function pintarFragmentosEnAnalisis() {
    var caja = $("analisis-fragmentos");
    if (!caja) return;
    var p = MDS.proyecto.actual;
    var fs = (p && p.composicion && p.composicion.fragmentos) || [];
    if (!fs.length) {
      caja.innerHTML = '<p class="ayuda">' +
        esc(T("analisis.enComposicionVacio",
              "Todavía no has añadido ningún fragmento.")) + "</p>";
      return;
    }
    var total = 0;
    var h = '<div class="lista-fragmentos">';
    fs.forEach(function (f, i) {
      var d = Math.max(0, f.fin - f.inicio);
      total += d;
      h += '<div class="fila-fragmento">' +
        '<span class="ayuda">#' + (i + 1) + " " + esc(f.temaNombre || "") + "</span>" +
        '<input type="number" step="0.5" min="0" class="c-ini" data-i="' + i +
        '" value="' + f.inicio.toFixed(1) + '" aria-label="' +
        esc(T("tipo.inicio", "Inicio")) + '">' +
        '<input type="number" step="0.5" min="0" class="c-fin" data-i="' + i +
        '" value="' + f.fin.toFixed(1) + '" aria-label="' +
        esc(T("analisis.lblFin", "Fin")) + '">' +
        '<span class="ayuda">' + txt(d.toFixed(1)) + " s</span>" +
        '<button class="mini c-escuchar" data-i="' + i + '">▶</button>' +
        '<button class="mini c-quitar" data-i="' + i + '">✕ ' +
        esc(T("analisis.quitar", "Quitar")) + '</button>' +
        "</div>";
    });
    h += "</div>";
    h += '<p class="ayuda">' + esc(T("analisis.total", "Total:")) +
      " <strong>" + txt(total.toFixed(1)) + " s</strong> " +
      esc(T("analisis.nFragmentos", { n: fs.length },
            "({n} fragmento(s)).")) + "</p>";
    caja.innerHTML = h;

    // Escuchar un fragmento ya montado.
    caja.querySelectorAll(".c-escuchar").forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.i);
        var f = fs[i];
        var tema = p.musica.temas.find(function (x) { return x.id === f.temaId; });
        if (!tema) {
          MDS.haceFalta(T("analisis.temaNoExiste",
                  "El tema de este fragmento ya no está."));
          return;
        }
        reproducirRango(tema, f.inicio, f.fin, b);
      };
    });

    // Quitar.
    caja.querySelectorAll(".c-quitar").forEach(function (b) {
      b.onclick = function () {
        p.composicion.fragmentos.splice(Number(b.dataset.i), 1);
        guardarLocal();
        pintarComposicion();
        pintarEncaje();
        pintarFragmentosEnAnalisis();
      };
    });

    // Ajustar inicio/fin a mano.
    caja.querySelectorAll(".c-ini,.c-fin").forEach(function (inp) {
      inp.onchange = function () {
        var i = Number(inp.dataset.i);
        var f = p.composicion.fragmentos[i];
        if (!f) return;
        var ini = parseFloat(caja.querySelector('.c-ini[data-i="' + i + '"]').value);
        var fin = parseFloat(caja.querySelector('.c-fin[data-i="' + i + '"]').value);
        var tema = p.musica.temas.find(function (x) { return x.id === f.temaId; });
        var tope = (tema && tema.duracion) ? tema.duracion : null;
        var nuevoIni = isNaN(ini) ? f.inicio : Math.max(0, ini);
        var nuevoFin = isNaN(fin) ? f.fin : fin;
        if (tope) {
          nuevoIni = Math.min(nuevoIni, tope - 0.5);
          nuevoFin = Math.min(nuevoFin, tope);
        }
        if (nuevoFin <= nuevoIni) {
          /* Validación de formulario: al lado. */
          MDS.haceFalta(T("editor.rangoVacio",
                  "El final tiene que ser mayor que el inicio."));
          pintarFragmentosEnAnalisis();
          return;
        }
        MDS.motores.composicion.recortar(p.composicion, i, nuevoIni, nuevoFin);
        guardarLocal();
        pintarComposicion();
        pintarEncaje();
        pintarFragmentosEnAnalisis();
      };
    });
  }

  function duracionComp() {
    var p = MDS.proyecto.actual;
    if (!p) return null;
    if (!p.composicion.fragmentos.length) return null;
    return MDS.motores.composicion.duracion(p.composicion);
  }

  function pintarEncaje() {
    var r = rangoActual();
    var dur = duracionComp();
    var h;
    if (r.estado === "sin_reglamento") {
      h = '<p class="ayuda">🕓 ' + T("analisis.encajaVacio") + "</p>";
    } else if (r.estado === "no_aplica") {
      h = "<p>ℹ️ " + esc(r.nota) + "</p>";
    } else if (r.estado === "pendiente" || r.estado === "pendiente_confirmacion") {
      h = "<p>🕓 <strong>" +
          esc(T("analisis.sinDatoConfirmado",
                "Sin dato oficial confirmado")) + "</strong> " +
          esc(T("analisis.sinVeredicto",
                "para esta combinación: no se emite veredicto (no se inventa).")) +
          " " + (r.detalle && r.detalle.nota ? esc(r.detalle.nota)
                                             : esc(r.nota || "")) + "</p>";
    } else if (dur === null) {
      h = "<p class='ayuda'>" + esc(T("reglamento.thRango", "Rango")) + ": " +
          txt(r.min_s) + "–" + txt(r.max_s) + " · " +
          esc(T("analisis.componeParaMedir",
                "compón para medir el encaje.")) + "</p>";
    } else if (dur >= r.min_s && dur <= r.max_s) {
      h = "<p><strong>✅ " + esc(T("resumen.compatible", "Compatible")) +
          "</strong> — " + esc(T("analisis.duracion", "duración")) + " " +
          txt(dur) + " " + esc(T("analisis.dentroDe", "dentro de")) + " " +
          txt(r.min_s) + "–" + txt(r.max_s) + ".</p>";
    } else {
      h = "<p><strong>⚠️ " + esc(T("resumen.adaptable", "Adaptable")) +
          "</strong> — " + esc(T("analisis.duracion", "duración")) + " " +
          txt(dur) + " " + esc(T("analisis.fueraDe", "fuera de")) + " " +
          txt(r.min_s) + "–" + txt(r.max_s) + ". " +
          esc(T("analisis.veAComposicion",
                "Ve a Composición → «Adaptar»: hay propuestas en puntos musicales.")) +
          "</p>";
    }
    $("encaje").innerHTML = h;
  }

  /* ================= SECCIÓN: REGLAMENTO ================= */
  /* ---- Nomenclatura de archivos y programas (capa de datos, nada inventado) ---- */
  function est(n) {
    return (ICONO[n] || "🕓") + " " + esc(nombreEstado(n));
  }

  function tablaTags(tags) {
    if (!tags || !tags.length) return "";
    return "<table class='tabla'><tr><th>Tag</th><th>" + T("reglamento.tagSignificado") + "</th></tr>" +
      tags.map(function (t) {
        return "<tr><td><code>" + esc(t.tag) + "</code></td><td>" +
               esc(t.significado) + "</td></tr>";
      }).join("") + "</table>";
  }

  function listaCodes(arr) {
    return "<ul class='lista'>" + (arr || []).map(function (e) {
      return "<li><code>" + esc(e) + "</code></li>";
    }).join("") + "</ul>";
  }

  function pintarNomenclatura(n, autonomicas, etiquetas, reglasMusicales) {
    if (!n) {
      return "<p class='ayuda'>" + T("reglamento.nomSinDatos") + "</p>";
    }

    /* Cada modalidad trae sus requisitos musicales como una lista de códigos
     * («MUS-01», «MUS-02»…). Antes se pasaban por esta función como si fueran
     * la nomenclatura entera, así que el bloque «Requisitos musicales» salía
     * VACÍO en las ocho modalidades: el `if (!n)` no saltaba porque el array
     * existía, pero no tenía ninguna de las claves que se buscan aquí.
     *
     * Se resuelve el significado de cada código contra los tags publicados. Si
     * un código no aparece en ninguna parte, se enseña el código y se dice que
     * su significado no está publicado: no se inventa la explicación. */
    if (Array.isArray(n)) {
      /* Las reglas musicales SÍ están publicadas, con su texto, su apartado del
       * reglamento y su estado. Están en general.js («reglas_musicales») y
       * antes no se conectaban con los códigos MUS-xx de cada modalidad, así que
       * el bloque salía vacío. Se leen de ahí; los tags de la RFEP quedan como
       * respaldo. */
      var reglas = {};
      (reglasMusicales || []).forEach(function (r) {
        if (r && r.id) reglas[r.id] = r;
      });

      var significados = {};
      (function buscar(m) {
        if (!m || typeof m !== "object") return;
        [].concat(m.campos || []).forEach(function (c) {
          (c.tags || []).forEach(function (t) {
            if (t && t.tag && t.significado) significados[t.tag] = t.significado;
          });
        });
        var listas = [m.documentos && m.documentos.tags, m.grupos && m.grupos.tags];
        listas.forEach(function (ts) {
          (ts || []).forEach(function (t) {
            if (t && t.tag && t.significado) significados[t.tag] = t.significado;
          });
        });
      })(etiquetas);

      var hay = "";
      n.forEach(function (cod) {
        var r = reglas[String(cod)] || null;
        var cuerpo = r
          ? esc(r.texto) + (r.fuente
              ? "<br><span class='ayuda'>" + esc(r.fuente) + "</span>" : "")
          : (significados[String(cod)]
              ? esc(significados[String(cod)])
              : "<span class='ayuda'>" +
                T("reglamento.reqSinExplicar",
                  "significado no publicado") + "</span>");
        hay += "<tr><td><code>" + esc(cod) + "</code>" +
          (r && r.estado ? " " + est(r.estado) : "") +
          "</td><td>" + cuerpo + "</td></tr>";
      });
      return "<table class='tabla'><tr><th>" +
        T("reglamento.reqCodigo", "Código") + "</th><th>" +
        T("reglamento.reqSignificado", "Qué significa") + "</th></tr>" +
        hay + "</table>";
    }

    var h = "";

    /* ---------- 1. Internacional (World Skate) ---------- */
    if (n.internacional) {
      var i = n.internacional;
      var cue = "<ul class='lista'>" +
        "<li><strong>" + T("reglamento.nom.patron", "Patrón") + ":</strong> <code>" +
        esc(i.patron) + "</code></li>" +
        (i.nota ? "<li>" + esc(i.nota) + "</li>" : "") +
        "<li><strong>" + T("reglamento.nom.fuente", "Fuente") + ":</strong> " +
        esc(i.fuente) + " · " + T("reglamento.nom.consulta", "consulta") + " " +
        esc(i.fecha_consulta) + " " + est(i.estado) + "</li></ul>";
      h += nomOrganismo(T("reglamento.org.worldskate", "World Skate"),
        T("reglamento.nom.patronArchivo", "patrón de nombre de archivo"), cue);
    }

    /* ---------- 2. RFEP (nacional) ----------
     *
     * El orden de los desplegables lo pidió el usuario y antes no lo tenía:
     * «Otros documentos» (que se llamaba solo «Documentos») estaba en medio,
     * «Grupos y cuartetos» era un apartado suelto al final, y el campo
     * PROGRAMA no decía qué modalidades cubre.
     *
     * El orden es ahora:
     *   1.  Audio y patrón de archivo
     *   2.  Libre/Solo Danza/Parejas de Artístico/Parejas Danza (era PROGRAMA)
     *          └── dentro: Grupos y cuartetos
     *   3.  los demás campos, en el orden del reglamento
     *   4.  Ejemplos oficiales (música)
     *   5.  Planned Programs
     *   6.  Otros documentos
     *   7.  Fuente
     *
     * Cada bloque se guarda en su propia variable y al final se concatenan en
     * ese orden. Si falta alguno (no lo hay, o una capa del administrador lo
     * quita) la lista se acorta sola, sin huecos ni «undefined». */
    var r = n.rfep;
    if (r) {
      var bAudio = "", bPrograma = "", bCampos = "", bEjemplos = "";
      var bPlanned = "", bDocumentos = "";

      /* --- 1. Audio y patrón de archivo --- */
      if (r.audio) {
        bAudio = "<ul class='lista'>" +
          "<li><strong>" + T("reglamento.nom.patron", "Patrón") + ":</strong> " +
          esc(r.audio.texto) + "</li>" +
          (r.audio.silencio_texto
            ? "<li><strong>" + T("reglamento.nom.silencio", "Silencio") +
              ":</strong> " + esc(r.audio.silencio_texto) + "</li>"
            : "") +
          (r.patron
            ? "<li><strong>" +
              T("reglamento.nom.patronDeArchivo", "Patrón de archivo") +
              ":</strong> <code>" + esc(r.patron) + "</code></li>"
            : "") +
          "</ul>";
      } else if (r.patron) {
        bAudio = "<ul class='lista'><li><strong>" +
          T("reglamento.nom.patronDeArchivo", "Patrón de archivo") +
          ":</strong> <code>" + esc(r.patron) + "</code></li></ul>";
      }

      /* --- Grupos y cuartetos, que va dentro del campo PROGRAMA --- */
      var cuerpoGrupos = "";
      if (r.grupos) {
        var g = r.grupos;
        cuerpoGrupos = "<p><strong>" +
          T("reglamento.nom.patron", "Patrón") + ":</strong> <code>" +
          esc(g.patron) + "</code></p>";
        (g.campos || []).forEach(function (c) {
          cuerpoGrupos += "<p>" + esc(c.regla) + "</p>";
          if (c.tags) cuerpoGrupos += tablaTags(c.tags);
        });
        cuerpoGrupos += "<p><strong>" +
          T("reglamento.nom.ejemplos", "Ejemplos oficiales") + ":</strong></p>" +
          listaCodes(g.ejemplos);
        if (g.pendiente_tag && g.pendiente_tag.estado === "pendiente") {
          cuerpoGrupos += "<p>🕓 <code>" + esc(g.pendiente_tag.tag) + "</code> — " +
            esc(g.pendiente_tag.nota) + "</p>";
        }
      }

      /* --- 2..3. Los campos del patrón --- */
      (r.campos || []).forEach(function (c) {
        var cuerpo = "<p>" + esc(c.regla) + "</p>";
        if (c.tags) cuerpo += tablaTags(c.tags);
        if (esCampoPrograma(c.campo)) {
          /* El campo PROGRAMA lleva dentro los grupos y cuartetos: en el
           * reglamento es el mismo campo, con otros tags (§7.7). */
          if (cuerpoGrupos) {
            cuerpo += nomApartado(T("reglamento.nom.grupos", "Grupos y cuartetos"),
              cuerpoGrupos);
            cuerpoGrupos = "";
          }
          bPrograma = nomApartado(
            T("reglamento.nom.programa",
              "Libre/Solo Danza/Parejas de Artístico/Parejas Danza"),
            cuerpo);
        } else {
          bCampos += nomApartado(tituloCampo(c.campo), cuerpo);
        }
      });

      /* Si el campo PROGRAMA no está (no lo hay, o una capa del admin lo
       * quitó) los grupos no pueden desaparecer: se muestran igual, dentro
       * de un desplegable con el mismo título. */
      if (cuerpoGrupos) {
        bPrograma = nomApartado(
          T("reglamento.nom.programa",
            "Libre/Solo Danza/Parejas de Artístico/Parejas Danza"),
          nomApartado(T("reglamento.nom.grupos", "Grupos y cuartetos"),
            cuerpoGrupos));
      }

      /* --- 4. Ejemplos oficiales (música) --- */
      if (r.ejemplos && r.ejemplos.length) {
        bEjemplos = nomApartado(
          T("reglamento.nom.ejemplosMusica", "Ejemplos oficiales (música)"),
          listaCodes(r.ejemplos));
      }

      /* --- 5. Planned Programs, con las circulares enlazadas --- */
      if (r.planned) {
        var pc = "<p>" + esc(r.planned.texto) + "</p>" +
          pintarCirculares(r.planned.circulares) +
          "<p class='ayuda'>" + T("reglamento.nom.fuente", "Fuente") + ": " +
          (r.planned.url
            ? "<a href='" + esc(r.planned.url) + "' target='_blank' rel='noopener'>" +
              T("reglamento.nom.cirListado", "Listado oficial de circulares") +
              "</a>"
            : esc(r.planned.fuente || "")) +
          " · " + T("reglamento.nom.consulta", "consulta") + " " +
          esc(r.planned.fecha_consulta) + " " + est(r.planned.estado) + "</p>";
        bPlanned = nomApartado(T("reglamento.nom.planned", "Planned Programs"), pc);
      }

      /* --- 6. Otros documentos (era «Documentos», y estaba en medio) --- */
      if (r.documentos) {
        bDocumentos = nomApartado(
          T("reglamento.nom.otrosDocs", "Otros documentos"),
          "<p>" + esc(r.documentos.regla) + "</p>" +
          tablaTags(r.documentos.tags) +
          "<p><strong>" +
          T("reglamento.nom.ejemplosDocs", "Ejemplos oficiales (documentos)") +
          ":</strong></p>" +
          listaCodes(r.documentos.ejemplos));
      }

      /* --- 7. Fuente --- */
      var bFuente = nomApartado(T("reglamento.nom.fuente", "Fuente"),
        "<p class='ayuda'>" + esc(r.fuente) + " · " +
        T("reglamento.nom.consulta", "consulta") + " " +
        esc(r.fecha_consulta) + " " + est(r.estado) + "</p>");

      var partes = [bAudio, bPrograma, bCampos, bEjemplos, bPlanned, bDocumentos,
                    bFuente].filter(function (x) { return !!x; });

      /* El número de apartados se cuenta sobre el HTML ya montado y solo de primer
       * nivel: los cinco campos del patrón (Nombre, Club, Categoría, Modalidad
       * y Federación) van acumulados en una sola variable, así que contando
       * variables salía «7 apartados» con diez desplegables delante. */
      var cuerpoR = partes.join("");
      var nApartados = cuentaApartados(cuerpoR);

      h += nomOrganismo(T("reglamento.org.rfep", "RFEP (nacional)"),
        T(nApartados === 1 ? "reglamento.nomApartado1" : "reglamento.nomApartadoN",
          {n: nApartados}),
        cuerpoR);
    }

    /* ---------- 3. Federaciones autonómicas, una cada una ---------- */
    var autos = n.autonomicas || [];
    if (autos.length) {
      var resumenAuto = T("reglamento.nomFederaciones", {n: autos.length});
      h += '<details class="bloque-desplegable nom-org"><summary>' +
        '<span class="tarjeta-titulo">' + T("reglamento.indiceAutonomicas") + '</span>' +
        '<span class="tarjeta-sub">' + esc(resumenAuto) +
        "</span></summary><div class=\"dentro\">";
      autos.forEach(function (a) {
        var sub = a.formato_propio === true ? T("reglamento.nomFormatoPropio")
          : a.formato_propio === false ? T("reglamento.nomSinFormatoPropio")
          : T("reglamento.mapa.sinFuenteLocalizada");
        var cue = "<ul class='lista'>";
        if (a.patron) cue += "<li><strong>" + T("reglamento.nom.patron") + ":</strong> <code>" +
          esc(a.patron) + "</code></li>";
        if (a.patron_aptitud) cue += "<li><strong>" + T("reglamento.nomPatronAptitud") + ":</strong> <code>" +
          esc(a.patron_aptitud) + "</code></li>";
        if (a.patron_campeonatos) cue += "<li><strong>" + T("reglamento.nomPatronCampeonatos") + ":</strong> " +
          esc(a.patron_campeonatos) + "</li>";
        if (a.regla) cue += "<li>" + esc(T(a.regla_clave, a.regla)) + "</li>";
        if (a.tags_programa) cue += "<li><strong>" +
          T("app.tagsPrograma", "Tags programa:") + "</strong> " +
          a.tags_programa.map(function (t) { return "<code>" + esc(t) + "</code>"; }).join(" ") + "</li>";
        if (a.tags_modalidad) cue += "<li><strong>" +
          T("app.tagsModalidad", "Tags modalidad:") + "</strong> " +
          a.tags_modalidad.map(function (t) { return "<code>" + esc(t) + "</code>"; }).join(" ") + "</li>";
        if (a.ejemplos && a.ejemplos.length) {
          cue += "<li><strong>" + T("reglamento.nomEjemplos") + ":</strong><br>" +
            a.ejemplos.map(function (e) { return "<code>" + esc(e) + "</code>"; }).join("<br>") + "</li>";
        }
        cue += "<li><strong>" + T("reglamento.etFuente") + ":</strong> " + esc(a.fuente || "—") +
          (a.fecha ? " · " + esc(a.fecha) : "") + " · " + T("reglamento.nom.consulta") + " " +
          esc(a.fecha_consulta || "—") + "</li>";
        if (a.nota) cue += "<li class='ayuda'>" + esc(T(a.nota_clave, a.nota)) + "</li>";
        cue += "</ul>";

        var dentro = [cue];

        /* --- Los nombres oficiales de nivel ---
         *
         * La nomenclatura nombra a las 12 federaciones pero no traía sus
         * niveles: los nombres oficiales de nivel viven en autonomicas.js y
         * nunca se conectaron. Por eso, al abrir «Catalana» aquí no aparecía
         * ni un solo nombre oficial de nivel, y el nombre de la federación
         * era el informal («Catalana (FCP / Fecapa)») en vez del oficial.
         *
         * Se toma de autonomicas.js, que es donde están los nombres
         * verificados, y se pinta con el mismo pintor que la tarjeta de la
         * federación: un dato no puede salir distinto en dos sitios.
         */
        var datos = autonomicas && (autonomicas[a.id] || autonomicas[a.clave]);
        if (datos) {
          var oficial = datos.nombre || a.nombre;
          if (datos.niveles) {
            var claves = Object.keys(datos.niveles).filter(function (k2) {
              return ["nombre_modalidad", "fuente", "estado"].indexOf(k2) < 0;
            });
            if (claves.length) {
              dentro.unshift(nomApartado(
                T("reglamento.nomNivelesOficiales"),
                "<p class=\'ayuda\'>" + T("reglamento.etFuente") + ": " +
                esc(datos.niveles.fuente || datos.documento || "—") + "</p>" +
                detalleFederacion(datos)));
              sub = T(claves.length === 1 ? "reglamento.nomModalidadUna"
                : "reglamento.nomModalidadesN", {n: claves.length}) + " · " + sub;
            }
          }
          h += nomOrganismo(oficial, sub, dentro.join(""));
        } else {
          h += nomOrganismo(a.nombre || a.id, sub, dentro.join(""));
        }
      });
      h += "</div></details>";
    }

    /* ---------- 4. Federaciones de artístico (RFEP) ---------- */
    if (n.federaciones_rfep) {
      var fr = n.federaciones_rfep;
      h += nomOrganismo(T("reglamento.nomFedArtistico"),
        T("reglamento.nomFederaciones", {n: (fr.lista || []).length}),
        "<p><strong>" + T("reglamento.nomFederaciones", {n: (fr.lista || []).length}) + ":</strong> " +
        esc((fr.lista || []).join(" · ")) + " " + est(fr.estado) +
        "<br><span class='ayuda'>" + esc(fr.fuente) + " · " + T("reglamento.nom.consulta") + " " +
        esc(fr.fecha_consulta) + ". " + esc(fr.nota || "") + "</span></p>");
    }

    /* ---------- 5. Pendientes ---------- */
    if (n.pendientes && n.pendientes.length) {
      h += nomOrganismo(T("reglamento.nomPendienteConfirmar"),
        T(n.pendientes.length === 1 ? "reglamento.nomPunto1" : "reglamento.nomPuntosN",
          {n: n.pendientes.length}),
        "<ul class='lista'>" + n.pendientes.map(function (p2) {
          return "<li>" + esc(typeof p2 === "string" ? p2
            : T(p2.clave, p2.texto || JSON.stringify(p2))) + "</li>";
        }).join("") + "</ul>");
    }

    return h;
  }

  /* Los pendientes llegan de MDS.regl.pendiente() solo con su texto (el
   * texto ES de los datos); la clave i18n viaja aparte en la nomenclatura.
   * Para presentarlos en el idioma activo se recupera la clave por el texto
   * original. Si no hay clave (pendientes de otras capas), se muestra el
   * dato tal cual, sin inventar traducción. */
  var _clavePorTextoPend = null;
  function clavePendiente(texto) {
    if (!_clavePorTextoPend) {
      _clavePorTextoPend = {};
      var dic = (MDS.i18n && MDS.i18n.dic && MDS.i18n.dic.es) || {};
      Object.keys(dic).forEach(function (k) {
        if (k.indexOf("reglamento.nom.pend") === 0) _clavePorTextoPend[dic[k]] = k;
      });
    }
    return _clavePorTextoPend[texto] || null;
  }

  /* Igual que clavePendiente, pero para las notas de las fuentes que llegan
   * desde los datos como texto plano (p. ej. la de «Elements Value 2027» en
   * general.js). Búsqueda inversa ES→clave sobre reglamento.fuenteNota*;
   * sin clave, se muestra el dato tal cual. */
  var _clavePorTextoFuente = null;
  function claveFuenteNota(texto) {
    if (!_clavePorTextoFuente) {
      _clavePorTextoFuente = {};
      var dic = (MDS.i18n && MDS.i18n.dic && MDS.i18n.dic.es) || {};
      Object.keys(dic).forEach(function (k) {
        if (k.indexOf("reglamento.fuenteNota") === 0) _clavePorTextoFuente[dic[k]] = k;
      });
    }
    return _clavePorTextoFuente[texto] || null;
  }

  /* Temporada a mostrar en el apartado Reglamento.
   * Si el proyecto tiene una, esa. Si no (usuario de solo consulta, o
   * proyecto sin elegir temporada), se muestra la última disponible: la
   * nomenclatura y los rangos son material de consulta y son justamente lo
   * que viene a mirar quien no está trabajando en nada. */
  function temporadaDeConsulta() {
    var p = MDS.proyecto.actual;
    var elegida = (p && p.programa && p.programa.temporada) || $("sel-temporada").value;
    if (elegida) return { temporada: elegida, deConsulta: false };
    var indice = MDS.regl && MDS.regl.indice;
    var lista = (indice && indice.temporadas) || [];
    if (!lista.length) return { temporada: null, deConsulta: false };
    // El índice no va ordenado por año (2027 está antes que 2026) y hay
    // temporadas sin datos todavía. Por eso se usa lo que dice el propio
    // índice: «datos_pendientes» significa que no hay nada que enseñar.
    var conDatos = lista.filter(function (t) {
      return t.id && t.estado !== "datos_pendientes";
    });
    var candidatas = (conDatos.length ? conDatos : lista)
      .filter(function (t) { return t.id; })
      .sort(function (a, b) { return Number(b.id) - Number(a.id); });
    if (candidatas.length) {
      return { temporada: candidatas[0].id, deConsulta: true };
    }
    return { temporada: null, deConsulta: false };
  }

  /* «Versión utilizada» depende del proyecto: si no hay proyecto no hay nada
   * que ver, así que el bloque solo se abre cuando existe uno. Si el usuario
   * lo ha abierto a mano, no se le cierra. */
  function ajustarBloqueVersion() {
    var b = $("bloque-version");
    if (!b) return;
    var hay = !!MDS.proyecto.actual;
    var marcador = b.getAttribute("data-tocado");
    if (hay) {
      if (!marcador) b.open = true;
    } else {
      if (!marcador) b.open = false;
    }
  }

  /* Índice de la pestaña: botones para saltar a cada bloque. Se rellena con
   * lo que haya cargado de verdad, para que nunca se quede anticuado. */
  function pintarIndiceReglamento() {
    var nav = $("indice-reglamento");
    if (!nav) return;
    nav.setAttribute("aria-label", T("reglamento.indiceAria"));
    var q = temporadaDeConsulta();
    if (!q.temporada) { nav.innerHTML = ""; return; }

    var d = MDS.regl && MDS.regl.obtener ? MDS.regl.obtener(q.temporada) : null;
    if (!d) { nav.innerHTML = ""; return; }

    var grupos = [];

    var mods = Object.keys(d.modalidades || {});
    if (mods.length) {
      grupos.push({
        titulo: T("reglamento.indiceNacional"),
        items: mods.map(function (k) {
          return { texto: (d.modalidades[k].nombre || k), destino: "reg-" + k };
        })
      });
    }

    var autos = Object.keys(d.autonomicas || {});
    if (autos.length) {
      grupos.push({
        titulo: T("reglamento.indiceAutonomicas"),
        items: autos.map(function (k) {
          var a = d.autonomicas[k] || {};
          return { texto: (a.nombre || k), destino: "reg-auto-" + k };
        })
      });
    }

    var html = '<span class="indice-titulo">' + T("reglamento.indiceIrA") + '</span>';
    grupos.forEach(function (g) {
      html += '<div class="indice-grupo"><span class="indice-grupo-t">' +
              esc(g.titulo) + '</span>';
      g.items.forEach(function (it) {
        html += '<button type="button" class="indice-btn" data-ir="' +
                esc(it.destino) + '">' + esc(it.texto) + '</button>';
      });
      html += '</div>';
    });
    nav.innerHTML = html;

    nav.querySelectorAll("[data-ir]").forEach(function (b) {
      b.onclick = function () {
        var destino = document.getElementById(b.getAttribute("data-ir"));
        if (!destino) return;
        var bloque = destino.closest("details") || destino;
        if (bloque && bloque.tagName === "DETAILS") bloque.open = true;
        destino.scrollIntoView({ behavior: "smooth", block: "start" });
      };
    });
  }

  function pintarReglamento() {
    var p = MDS.proyecto.actual;
    var q = temporadaDeConsulta();
    var temporada = q.temporada;
    if (!temporada) {
      $("info-reglamento").innerHTML =
        '<p class="ayuda">' + T("reglamento.versionVacio") + "</p>";
      $("fuentes-reglamento").innerHTML = "";
      $("tabla-rangos").innerHTML = "";
      $("nomenclatura-reglamento").innerHTML = "";
      $("pendientes-reglamento").innerHTML = "";
      return;
    }
    var notaConsulta = q.deConsulta
      ? '<p class="ayuda">' + T("reglamento.notaConsulta",
          {t: temporada}) + "</p>"
      : "";
    MDS.motores.regulacion.cargar(temporada).then(function (d) {
      if (!d || d.vacia) {
        $("info-reglamento").innerHTML = "<p>🕓 " +
          T("reglamento.sinDatos", {t: temporada}) + "</p>";
        $("fuentes-reglamento").innerHTML = "";
        $("tabla-rangos").innerHTML = "";
        $("nomenclatura-reglamento").innerHTML = "";
        $("pendientes-reglamento").innerHTML = "";
        return;
      }
      var snap = MDS.motores.regulacion.snapshot(temporada);
      var hh = "<ul class='lista'>";
      hh += "<li><strong>" + T("reglamento.etTemporada") + ":</strong> " +
            esc(snap.temporada) + "</li>";
      hh += "<li><strong>" + T("reglamento.etEstado") + ":</strong> " +
            esc(snap.estado) + "</li>";
      hh += "<li><strong>" + T("reglamento.etFuente") + ":</strong> " +
            esc(snap.fuente || "") + "</li>";
      hh += "<li><strong>" + T("reglamento.etFechaFuente") + ":</strong> " +
            esc(snap.fecha_verificacion || snap.fecha_consulta || "—") +
            "</li>";
      hh += "<li><strong>" + T("reglamento.etDatos") + ":</strong> " +
            T(MDS.motores.regulacion.datos(temporada) ? "reglamento.si"
                                                      : "reglamento.no") +
            "</li>";
      if (p && p.reglamento) {
        var rl = p.reglamento;
        hh += "<li><strong>" + T("reglamento.etEsteProyecto") + ":</strong> " +
              esc(rl.version || T("reglamento.nombreGenerico",
                                  {t: rl.temporada})) +
              (rl.organizacion ? " · " + esc(rl.organizacion) : "") +
              (rl.fecha_consulta ? " · " + T("reglamento.consultaEn",
                                             {f: rl.fecha_consulta}) : "") +
              "</li>";
      }
      hh += "</ul>";
      $("info-reglamento").innerHTML = notaConsulta + hh;
      ajustarBloqueVersion();
      pintarIndiceReglamento();
      pintarDetalleReglamentos();

      $("fuentes-reglamento").innerHTML =
        "<ul class='lista'>" + MDS.motores.regulacion.fuentes(temporada).map(function (f) {
          return "<li>" + (f.url
            ? "<a href='" + esc(f.url) + "' target='_blank' rel='noopener'>"
            : "") + esc(f.titulo) + (f.url ? "</a>" : "") +
            " <span class='ayuda'>· " +
            T("reglamento.consultaEn", {f: f.fecha_consulta || "—"}) +
            " · " + esc(nombreEstado(f.estado)) + "</span>" +
            (f.nota ? "<br><span class='ayuda'>" +
              esc(T(claveFuenteNota(f.nota), f.nota)) + "</span>" : "") +
            "</li>";
        }).join("") + "</ul>";

      // tabla de rangos: modalidades → programas → categorías
      var h = "<table class='tabla'><tr><th>" + T("reglamento.thModalidad") +
              "</th><th>" + T("reglamento.thPrograma") + "</th><th>" +
              T("reglamento.thCategoria") + "</th><th>" +
              T("reglamento.thRango") + "</th><th>" + T("reglamento.thEstado") +
              "</th></tr>";
      MDS.motores.regulacion.modalidades(temporada).forEach(function (m) {
        MDS.motores.regulacion.programas(temporada, m.id).forEach(function (prog) {
          MDS.motores.regulacion.categorias(temporada, m.id).forEach(function (cat) {
            var r = MDS.motores.regulacion.rango(temporada, cat, m.id, prog.id);
            var rangoTxt = "—", est = ICONO[r.estado] || "—";
            if (r.estado === "confirmado") {
              rangoTxt = txt(r.min_s) + "–" + txt(r.max_s) +
                (r.tolerancia_s ? " ±" + r.tolerancia_s : "");
            } else if (r.estado === "pendiente_confirmacion") {
              rangoTxt = r.detalle.valor_candidato_s
                ? txt(r.detalle.valor_candidato_s) + " " +
                  T("reglamento.candidato")
                : T("reglamento.candidato");
            } else if (r.estado === "no_aplica") {
              rangoTxt = T("reglamento.noAplica");
            }
            h += "<tr><td>" + esc(m.nombre) + "</td><td>" + esc(prog.nombre) +
                 "</td><td>" + esc(cat) + "</td><td>" + rangoTxt + "</td><td>" +
                 est + " " + esc(nombreEstado(r.estado)) + "</td></tr>";
          });
        });
      });
      h += "</table>";
      $("tabla-rangos").innerHTML = h;

      $("nomenclatura-reglamento").innerHTML =
        pintarNomenclatura(MDS.motores.regulacion.nomenclatura(temporada));

      var pend = MDS.motores.regulacion.pendientes(temporada);
      $("pendientes-reglamento").innerHTML = pend.length
        ? "<ul class='lista'>" + pend.map(function (x) {
            return "<li>🕓 " + esc(T(clavePendiente(x.texto) || "", x.texto)) +
              (x.url ? " <a href='" + esc(x.url) + "' target='_blank' rel='noopener'>" + T("reglamento.fuenteEnlace") + "</a>" : "") +
              " <span class='ayuda'>· " + T("reglamento.nom.consulta") + " " + esc(x.fecha_consulta) + "</span></li>";
          }).join("") + "</ul>"
        : "<p class='ayuda'>" + T("reglamento.sinPendientes") + "</p>";
    });
  }

  /* ================= SECCIÓN: COMPOSICIÓN ================= */
  function añadirFragmento() {
    var p = MDS.proyecto.actual;
    if (!p) {
      /* Decisión 16. */
      MDS.haceFalta(T("musica.sinProyecto",
        "Crea primero un proyecto (sección Proyecto)."));
      return;
    }
    var tid = $("sel-tema-frag").value;
    var tema = p.musica.temas.find(function (t) { return t.id === tid; });
    if (!tema) {
      /* Caso 24: se explica al lado del desplegable de temas. */
      MDS.haceFalta(T("composicion.eligeTema", "Elige un tema."), $(this));
      return;
    }
    var ini = parseFloat($("inp-frag-ini").value);
    var fin = parseFloat($("inp-frag-fin").value);
    var dur = tema.duracion || Infinity;
    try {
      MDS.motores.composicion.addFrag(p.composicion, {
        temaId: tema.id, temaNombre: tema.nombre,
        inicio: ini, fin: fin, duracion_tema: dur
      });
    } catch (e) {
      /* Casos 43-50. */
      MDS.aviso(textoEnPantalla(e.message), { tipo: "error" });
      return;
    }
    guardarLocal();
    pintarComposicion();
    pintarEncaje();
  }

  function pintarComposicion() {
    var p = MDS.proyecto.actual;
    if (!p) return;
    var c = p.composicion;
    if (!c.fragmentos.length) {
      $("lista-composicion").innerHTML = '<p class="ayuda">' + T('composicion.sinFragmentos') + '</p>';
      $("dur-composicion").innerHTML = "";
      return;
    }
    var offs = MDS.motores.composicion.offsets(c);
    $("lista-composicion").innerHTML =
      "<table class='tabla'><tr><th>#</th><th>" + T("composicion.tema", "Tema") +
      "</th><th>" + T("composicion.thTrozo", "Trozo") + "</th>" +
      "<th>" + T("composicion.thEnMezcla", "En la mezcla") + "</th><th>" +
      T("composicion.thEntrada", "Entrada") + "</th><th>" +
      T("composicion.thSalida", "Salida") + "</th>" +
      "<th>" + T("composicion.thAcciones", "Acciones") + "</th></tr>" +
      offs.map(function (o, i) {
        var f = c.fragmentos[i];
        return "<tr><td>" + (i + 1) + "</td><td>" + esc(f.temaNombre) + "</td>" +
          "<td>" + txt(f.inicio) + "–" + txt(f.fin) + "</td>" +
          "<td>" + txt(o.offset_inicio) + "–" + txt(o.offset_fin) +
          (f.transicion === "fundido" ? " · " + T("composicion.fundido", "fundido") : "") + "</td>" +
          '<td><input type="number" step="0.1" min="0" max="5" class="f-in" ' +
          'data-fade-in="' + i + '" value="' +
          (f.fade_in || 0).toFixed(1) + '" aria-label="' +
          T("composicion.fundidoEntrada", "Fundido de entrada") + '"></td>' +
          '<td><input type="number" step="0.1" min="0" max="5" class="f-out" ' +
          'data-fade-out="' + i + '" value="' +
          (f.fade_out || 0).toFixed(1) + '" aria-label="' +
          T("composicion.fundidoSalida", "Fundido de salida") + '"></td>' +
          "<td><button data-escuchar='" + i + "' title='" +
          T("composicion.escucharTrozo", "Escuchar solo este trozo") + "'>▶</button> " +
          "<button data-subir='" + i + "'>↑</button> " +
          "<button data-bajar='" + i + "'>↓</button> " +
          "<button data-tema='" + i + "' title='" +
          T("composicion.cambiarMusica", "Cambiar la música de este fragmento") + "'>🎵</button> " +
          "<button data-qui='frag-" + i + "'>✕</button></td></tr>";
      }).join("") + "</table>";

    var dur = MDS.motores.composicion.duracion(c);
    var r = rangoActual();
    var h = "<p><strong>" + T("composicion.duracionTotal", "Duración total:") +
            "</strong> " + txt(dur) + " ";
    if (r.estado === "confirmado") {
      h += "· " + T("composicion.rango", "rango") + " " +
           txt(r.min_s) + "–" + txt(r.max_s) + " ";
      if (dur >= r.min_s && dur <= r.max_s) h += "<strong>✅</strong>";
      else if (dur > r.max_s) h += "<strong>" +
        T("composicion.excedeEn", { d: txt(dur - r.max_s) }, "⚠️ excede en {d}") + "</strong>";
      else h += "<strong>" +
        T("composicion.falta", { d: txt(r.min_s - dur) }, "⚠️ falta {d}") + "</strong>";
    } else if (r.estado === "pendiente_confirmacion" || r.estado === "pendiente") {
      h += "· " + T("composicion.rangoPendiente",
                    "🕓 rango pendiente de confirmación oficial");
    }
    h += "</p>";
    $("dur-composicion").innerHTML = h;

    // Fundido de entrada y de salida por separado, a mano. Antes solo había
    // un botón que los ponía todos iguales.
    $("lista-composicion").querySelectorAll("[data-fade-in],[data-fade-out]")
      .forEach(function (inp) {
        inp.onchange = function () {
          var v = parseFloat(inp.value);
          if (isNaN(v) || v < 0) v = 0;
          v = Math.min(v, 5);
          if (inp.dataset.fadeIn !== undefined) {
            c.fragmentos[+inp.dataset.fadeIn].fade_in = +v.toFixed(2);
          } else {
            c.fragmentos[+inp.dataset.fadeOut].fade_out = +v.toFixed(2);
          }
          guardarLocal();
          pintarComposicion();
        };
      });

    $("lista-composicion").querySelectorAll(
      "[data-subir],[data-bajar],[data-tema],[data-qui],[data-escuchar]"
    ).forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.escuchar !== undefined && b.dataset.escuchar !== "") {
          var fi = +b.dataset.escuchar;
          var ff = c.fragmentos[fi];
          var tema = p.musica.temas.find(function (x) {
            return x.id === ff.temaId;
          });
          /* Caso 19: al lado del control. */
          if (!tema) { MDS.haceFalta(T("analisis.temaNoExiste",
                               "El tema de este fragmento ya no está.")); return; }
          reproducirRango(tema, ff.inicio, ff.fin, b);
          return;
        }
        if (b.dataset.subir !== undefined && b.dataset.subir !== "") {
          MDS.motores.composicion.mover(c, +b.dataset.subir, -1);
        } else if (b.dataset.bajar !== undefined && b.dataset.bajar !== "") {
          MDS.motores.composicion.mover(c, +b.dataset.bajar, 1);
        } else if (b.dataset.tema !== undefined && b.dataset.tema !== "") {
          cambiarTemaFragmento(+b.dataset.tema);
        } else if (b.dataset.qui) {
          var idx = +b.dataset.qui.split("-")[1];
          /* Decisión 5: fuera la confirmación. Quitar un fragmento es
             reversible con «deshacer» (B7), así que preguntar cada vez estorba
             más de lo que ayuda. Se hace y se ofrece el deshacer al lado. */
          MDS.motores.composicion.eliminar(c, idx);
          /* OJO: aquí se dice la verdad. La Composición NO tiene deshacer
             propio (lo tienen Multipista, Editor y Montaje, pero no este
             módulo), así que no se promete un «Deshacer» que no existe. El
             fragmento se puede volver a añadir desde el desplegable de temas.
             Desviación de la decisión 5, documentada en
             docs/DIALOGOS-DECISIONES.md. */
          MDS.aviso(T("composicion.fragmentoQuitado",
            { n: (idx + 1) }, "Fragmento {n} quitado.") + " " +
            T("composicion.reanadirAqui",
              "Puedes volver a añadirlo desde el desplegable de temas."),
            {});
        }
        guardarLocal();
        pintarComposicion();
        pintarEncaje();
      };
    });
  }

  /* Cambiar la música de un fragmento que YA existe.
   * Antes esto no se podía hacer: el desplegable de música solo servía para
   * añadir fragmentos nuevos. Al cambiarlo, la tabla enseñaba la música
   * nueva pero el fragmento seguía usando la anterior, así que se escuchaba y
   * se exportaba la canción equivocada. */
  /* Cambiar la música de un fragmento que YA existe: se abre un desplegable
     con los nombres de las músicas cargadas y se elige una. Sin ventanitas
    Rarezas ni números que escribir. */
  function cambiarTemaFragmento(indice) {
    var p = MDS.proyecto.actual;
    if (!p || !p.composicion.fragmentos[indice]) return;
    var f = p.composicion.fragmentos[indice];
    var sel = document.createElement("select");
    sel.className = "sel-tema-frag-inline";
    p.musica.temas.forEach(function (t) {
      var o = document.createElement("option");
      o.value = t.id;
      o.textContent = t.nombre;
      if (t.id === f.temaId) o.selected = true;
      sel.appendChild(o);
    });
    sel.onchange = function () {
      var nuevo = p.musica.temas.find(function (t) { return t.id === sel.value; });
      if (!nuevo || nuevo.id === f.temaId) return;
      f.temaId = nuevo.id;
      f.temaNombre = nuevo.nombre;
      f.duracion_tema = nuevo.duracion || f.duracion_tema;
      // Si la música nueva es más corta, el tramo se recorta al final.
      if (nuevo.duracion) {
        if (f.inicio >= nuevo.duracion) f.inicio = 0;
        if (f.fin > nuevo.duracion) f.fin = nuevo.duracion;
        if (f.fin <= f.inicio) f.fin = Math.min(nuevo.duracion, f.inicio + 10);
      }
      // El audio de la música anterior no debe seguir sonando.
      if (MDS.motores.exportacion) MDS.motores.exportacion.limpiarCache();
      detenerComp();
      guardarLocal();
      pintarComposicion();
      pintarEncaje();
    };
    // Se sustituye el botón 🎵 por el desplegable, en su sitio.
    var btn = document.querySelector("[data-tema='" + indice + "']");
    if (btn && btn.parentNode) {
      btn.parentNode.replaceChild(sel, btn);
      sel.focus();
    }
  }

  function aplicarPropuesta(prop) {
    var p = MDS.proyecto.actual;
    var c = p.composicion;
    var r = rangoActual();
    var ideal = r.estado === "confirmado"
      ? ((r.objetivo_s != null) ? r.objetivo_s
         : (r.objetivo_min_s != null ? (r.objetivo_min_s + (r.objetivo_max_s || r.objetivo_min_s)) / 2
            : (r.min_s + r.max_s) / 2))
      : null;
    var f;
    switch (prop.tipo) {
      case "recortar_cola":
        f = c.fragmentos[prop.fragmento];
        f.fin = +(f.inicio + prop.nuevo_fin_local).toFixed(3);
        break;
      case "recortar_cabeza":
        f = c.fragmentos[prop.fragmento];
        f.inicio = prop.nuevo_inicio_local;
        break;
      case "ampliar_cola":
        f = c.fragmentos[prop.fragmento];
        f.fin = Math.min(prop.nuevo_fin_local, f.duracion_tema_fuente || prop.nuevo_fin_local);
        break;
      case "repetir_fragmento":
        f = c.fragmentos[prop.fragmento];
        var copia = JSON.parse(JSON.stringify(f));
        c.fragmentos.splice(prop.fragmento + 1, 0, copia);
        break;
      case "corte_forzado":
        /* Caso 22: al lado, porque es informativo, no un error. */
        if (ideal === null) { MDS.haceFalta(T("composicion.sinRango",
                                      "Sin rango confirmado: no se fuerza nada.")); return; }
        var dur = MDS.motores.composicion.duracion(c);
        var ultimo = c.fragmentos[c.fragmentos.length - 1];
        var resto = dur - (ultimo.fin - ultimo.inicio);
        var nuevoFin = ideal - resto;
        /* Caso 23. */
        if (nuevoFin < 1) { MDS.haceFalta(T("composicion.sinMargen", "No hay margen para el corte.")); return; }
        ultimo.fin = +(ultimo.inicio + Math.min(nuevoFin, ultimo.fin - ultimo.inicio)).toFixed(3);
        break;
      case "ampliar_fuera":
        MDS.haceFalta(T("composicion.sinMaterial",
                "Sin material suficiente en los temas: amplía fragmentos o añade música."));
        return;
      default:
        return;
    }
    guardarLocal();
    pintarComposicion();
    pintarEncaje();
    pintarPropuestasAdapt(true);
  }

  function pintarPropuestasAdapt(limpiar) {
    var p = MDS.proyecto.actual;
    if (!p || !p.composicion.fragmentos.length) {
      $("propuestas-adaptacion").innerHTML =
        '<p class="ayuda" data-i18n="composicion.propuestasVacio">' + T("composicion.propuestasVacio") + "</p>";
      return;
    }
    var res = MDS.motores.adaptacion.adaptar(
      p.composicion, rangoActual(), p.musica.temas
    );
    p.adaptaciones = p.adaptaciones || [];
    if (res.propuestas.length) p.adaptaciones.push({
      fecha: new Date().toISOString(), resumen: res.mensajes
    });
    var h = res.mensajes.map(function (m) {
      return "<p>" + esc(textoEnPantalla(m)) + "</p>";
    }).join("");
    if (res.estado === "sin_dato_reglamentario") {
      $("propuestas-adaptacion").innerHTML = h;
      return;
    }
    if (res.propuestas.length) {
      h += "<table class='tabla'><tr><th>" + T("composicion.thSolucion", "Solución") +
        "</th><th>" + T("composicion.thIdea", "Idea") + "</th><th>" +
        T("composicion.thDesv", "Desv.") + "</th><th></th></tr>";
      res.propuestas.forEach(function (pr, i) {
        h += "<tr><td>" + esc(tipoPropuestaTxt(pr.tipo)) + "</td><td>" +
          esc(textoEnPantalla(pr.explicacion)) +
          "</td><td>" + (pr.desviacion_del_ideal != null ? pr.desviacion_del_ideal + " s" : "—") +
          "</td><td><button class='primario' data-aplicar='" + i + "'>" +
          T("composicion.aplicar", "Aplicar") + "</button></td></tr>";
      });
      h += "</table>";
      $("propuestas-adaptacion").innerHTML = h;
      $("propuestas-adaptacion").querySelectorAll("[data-aplicar]").forEach(function (b) {
        b.onclick = function () { aplicarPropuesta(res.propuestas[+b.dataset.aplicar]); };
      });
    } else {
      $("propuestas-adaptacion").innerHTML = h +
        '<p class="ayuda">' +
        T("composicion.sinPropuestas",
          "Sin propuestas automáticas para este caso.") + '</p>';
    }
  }
  window.pintarPropuestasAdapt = pintarPropuestasAdapt;

  /* ---------- Restablecer ----------

     Dos botones, como se pidieron:
       · «Restablecer esta pantalla» → limpia los campos de la pantalla en la
         que se está, sin tocar el proyecto ni lo ya trabajado.
       · «Restablecer todo menos el proyecto» → deja la app como recién abierta
         para empezar de cero, pero el proyecto ya creado NO se borra: se
         conserva y se vuelve a la pantalla de Proyecto.

     Nada de «¿seguro?» del navegador: la pregunta se hace en la propia página,
     con una línea y dos botones. Un confirm() del navegador es justo lo que
     no se quiere aquí. */

  var _restablecer_pendiente = null;

  function _preguntarRestablecer(que, alConfirmar) {
    var caja = $("restablecer-aviso");
    if (!caja) { alConfirmar(); return; }
    _restablecer_pendiente = alConfirmar;
    caja.innerHTML = '<p class="aviso">' + esc(que) +
      ' <button id="btn-restablecer-si" class="mini">' + T("proyecto.siRestablecer") + '</button> ' +
      '<button id="btn-restablecer-no" class="mini">' + T("comun.cancelar") + '</button></p>';
    $("btn-restablecer-si").onclick = function () {
      caja.innerHTML = "";
      var f = _restablecer_pendiente;
      _restablecer_pendiente = null;
      if (f) f();
    };
    $("btn-restablecer-no").onclick = function () {
      caja.innerHTML = "";
      _restablecer_pendiente = null;
    };
  }

  /* Los campos del formulario del proyecto, en cascada. */
  var CAMPOS_PROYECTO = ["inp-nombre", "sel-temporada", "sel-tipo",
    "sel-modalidad", "sel-categoria", "sel-programa",
    "inp-patinador", "inp-club", "inp-federacion", "inp-sexo",
    "inp-frag-ini", "inp-frag-fin"];

  function limpiarFormularioProyecto() {
    CAMPOS_PROYECTO.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      if (el.tagName === "SELECT") el.selectedIndex = 0;
      else el.value = "";
    });
  }

  function restablecerPantalla() {
    var p = MDS.proyecto.actual;
    limpiarFormularioProyecto();
    if (p) {
      p.programa = { temporada: "", categoria: "", modalidad: "", programa: "" };
      p.planned = { patinador: "", club: "", federacion: "", sexo: "" };
      guardarLocal();
      // Las listas que dependían de la temporada se vacían también, que si no
      // se quedan mostrando lo de antes y confunden.
      ["sel-modalidad", "sel-categoria", "sel-programa", "sel-tema-frag"]
        .forEach(function (id) {
          var el = $(id);
          if (el) el.innerHTML = '<option value="">—</option>';
        });
      pintarEncaje();
    }
    actualizarEstadoFormulario();
    var aviso = $("restablecer-aviso");
    if (aviso) {
      aviso.innerHTML = '<p class="ayuda">✓ ' + T("proyecto.pantallaRestablecida") +
        '</p>';
    }
  }

  function restablecerTodo() {
    _preguntarRestablecer(
      T("proyecto.restablecerTodoConfirm"),
      function () {
        var p = MDS.proyecto.actual;
        if (p) {
          p.musica.temas = [];
          p.musica.narracion_veces = null;
          p.musica.narracion_segundos = null;
          p.composicion.fragmentos = [];
          p.coreografia = p.coreografia || null;
          p.validacion = null;
          p.adaptaciones = null;
          p.resultado = null;
          p.retraso_inicio_s = 0;
          guardarLocal();
        }
        limpiarFormularioProyecto();
        actualizarEstadoFormulario();
        ["sel-modalidad", "sel-categoria", "sel-programa", "sel-tema-frag"]
          .forEach(function (id) {
            var el = $(id);
            if (el) el.innerHTML = '<option value="">—</option>';
          });
        pintarComposicion();
        pintarAnalisis();
        pintarEncaje();
        navegar("proyecto");
        var aviso = $("restablecer-aviso");
        if (aviso) {
          aviso.innerHTML = '<p class="ayuda">✓ ' +
            T("proyecto.todoRestablecido",
              "Todo restablecido. El proyecto sigue creado: vuelve a empezar desde aquí.") +
            "</p>";
        }
      });
  }

  /* Ir a Composición, pero SOLO si el usuario lo pide. Antes, añadir un
     fragmento desde el análisis te llevaba allí sin avisar. */
  function conectarIrComposicion() {
    var b = $("btn-ir-composicion");
    if (b) b.onclick = function () { navegar("composicion"); };

    var bp = $("btn-restablecer-pantalla");
    if (bp) bp.onclick = restablecerPantalla;

    var bt = $("btn-restablecer-todo");
    if (bt) bt.onclick = restablecerTodo;
  }

  /* ---- reproducción de la composición ---- */
  var ctxPlay = null, srcPlay = null;

  function reproducirComp() {
    var p = MDS.proyecto.actual;
    if (!p || !p.composicion.fragmentos.length) return;
    if (avisarSiFaltaMusica()) return;
    detenerComp();
    var pend = p.composicion.fragmentos.map(function (f) {
      var t = p.musica.temas.find(function (x) { return x.id === f.temaId; });
      return t ? datosDeTema(t) : Promise.reject(new Error("Tema ausente"));
    });
    Promise.all(pend).then(function () {
      p.composicion.temas = p.musica.temas;
      return MDS.motores.exportacion.renderizar(p.composicion);
    }).then(function (buf) {
      ctxPlay = ctxPlay || new (window.AudioContext || window.webkitAudioContext)();
      if (ctxPlay.state === "suspended") ctxPlay.resume();
      srcPlay = ctxPlay.createBufferSource();
      srcPlay.buffer = buf;
      srcPlay.connect(ctxPlay.destination);
      srcPlay.start();
      srcPlay.onended = function () { srcPlay = null; };
    }).catch(function (e) {
      MDS.aviso(T("composicion.noReproducido",
              { err: textoEnPantalla(e.message) },
              "No se pudo reproducir: {err}"));
    });
  }

  function detenerComp() {
    if (srcPlay) { try { srcPlay.stop(); } catch (e) {} srcPlay = null; }
  }

  /* ================= SECCIÓN: VALIDACIÓN ================= */
  function validar() {
    var p = MDS.proyecto.actual;
    if (!p) {
      /* Decisión 16. */
      MDS.haceFalta(T("musica.sinProyecto",
        "Crea primero un proyecto (sección Proyecto)."));
      return;
    }
    var dur = duracionComp();
    var res = MDS.motores.validacion.validar({
      programa: p.programa,
      rango: rangoActual(),
      duracion_comp: dur,
      propuestas_adapt: dur !== null
        ? MDS.motores.adaptacion.adaptar(p.composicion, rangoActual(), p.musica.temas)
        : null,
      proyecto: p,
      rhythmica: rhythmicaActual()
    });
    p.validacion = res;
    guardarLocal();
    pintarValidacion();
    // explicación IA: SOLO si hay proveedor configurado; nunca decide
    if (MDS.motores.ia.hayIA()) {
      $("explicacion-ia").style.display = "";
      $("nombre-motor-ia").textContent = MDS.motores.ia.estado().proveedor;
      $("texto-ia").textContent = T("validacion.explicando", "Explicando…");
      /* La explicación de la IA NUNCA manda sobre la validación: es un texto
         a parte. Por eso un fallo suyo no puede quedarse en silencio ni
         dejar la caja en «Explicando…» para siempre. */
      var cajaExplicacion = $("texto-ia");
      /* Solo escribe si la validación que se está explicando sigue siendo la
         que hay en pantalla. Si la persona vuelve a validar mientras la IA
         pensaba, la respuesta tardía de la primera no debe pisar la de la
         segunda: eso sería presentar como actual la explicación de un
         resultado ya sustituido. */
      function ponerExplicacion(t) {
        var vigente = MDS.proyecto && MDS.proyecto.actual &&
                      MDS.proyecto.actual.validacion === res;
        if (cajaExplicacion && vigente) cajaExplicacion.textContent = t;
      }
      var esperandoIA = true;
      MDS.motores.ia.explicarValidacion(res, {
        reglamento: p.programa.temporada
      }).then(function (r) {
        esperandoIA = false;
        ponerExplicacion((r && r.texto) ||
          ((r && r.nota) || T("validacion.sinExplicacionIA",
                              "Sin explicación IA disponible.")));
      }, function (e) {
        /* Antes no había este segundo agarradero: si algo fallaba dentro del
           .then, la promesa quedaba rechazada sin controlar y la caja se
           quedaba en «Explicando…». */
        esperandoIA = false;
        ponerExplicacion(T("validacion.sinExplicacionIA",
          { e: (e && e.message) || e },
          "Sin explicación IA disponible."));
      });
      /* La petición al proveedor no tiene plazo: si el servicio se cuelga, la
         promesa no se resuelve nunca y la caja se quedaba en «Explicando…»
         indefinidamente, que no es un estado honesto. Pasado este margen se
         dice la verdad. Si la respuesta llega después, la explicación real
         sustituye a este aviso: es mejor información, no peor. */
      setTimeout(function () {
        if (!esperandoIA) return;
        esperandoIA = false;
        ponerExplicacion(T("validacion.explicacionSinRespuesta",
          "La IA no ha respondido; la validación determinista sigue siendo " +
          "la fuente oficial."));
      }, 20000);
    } else {
      $("explicacion-ia").style.display = "none";
      $("nombre-motor-ia").textContent =
        T("validacion.motorNoConfig", "no configurado");
    }
  }

  function pintarValidacion() {
    var p = MDS.proyecto.actual;
    var v = p && p.validacion;
    if (!v) {
      $("resumen-validacion").innerHTML =
        '<p class="ayuda">' + T("validacion.sinValidar") + "</p>";
      $("detalle-validacion").innerHTML = "";
      return;
    }
    $("resumen-validacion").innerHTML =
      "<p class='veredicto'>" + (RESUMEN_ICONO[v.resumen] || "🕓") +
      " <strong>" + nombreEstado(v.resumen) + "</strong></p>" +
      "<p class='ayuda'>" + T("validacion.lineaResumen", {
        temporada: esc(v.reglamento ? v.reglamento.temporada : "—"),
        fecha: esc(v.momento.slice(0, 16).replace("T", " ")),
        nota: esc(textoEnPantalla(v.nota))
      }) + "</p>";
    $("detalle-validacion").innerHTML =
      "<table class='tabla'><tr><th>" + T("reglamento.nom.regla", "Regla") +
      "</th><th>" + T("reglamento.thEstado", "Estado") + "</th><th>" +
      T("validacion.cabDetalle", "Detalle") + "</th><th>" +
      T("reglamento.nom.fuente", "Fuente") + "</th></tr>" +
      v.reglas.map(function (r) {
        return "<tr><td>" + esc(r.id) + " " +
          esc(textoEnPantalla(r.nombre)) + "</td>" +
          "<td>" + (ICONO[r.estado] || "🕓") + " " +
           esc(nombreEstado(r.estado)) + "</td>" +
          "<td>" + esc(textoEnPantalla(r.detalle)) + "</td>" +
          "<td class='ayuda'>" + esc(r.fuente || "—") + "</td></tr>";
      }).join("") + "</table>";
  }

  /* ================= SECCIÓN: COREOGRAFÍA ================= */
  function mapaAnalisis() {
    var p = MDS.proyecto.actual, m = {};
    p.musica.temas.forEach(function (t) { if (t.analisis) m[t.id] = t.analisis; });
    return m;
  }

  function relojDe(t) {
    if (!t || !t.analisis) return null;
    var R = MDS.motores.reloj;
    if (!R) return null;
    if (t.reloj && t.reloj.v === R.VERSION) return t.reloj;

    var r;
    if (t.analisis_contrato === R.VERSION) {
      /* Análisis hecho ahora, con el detector actual: se crea el reloj
       * normal y el BPM queda como «automático». */
      r = R.crearDesdeAnalisis(t.id, t.nombre, t.duracion, t.analisis);
      r.resolucion_bpm = t.analisis.bpm ? t.analisis.bpm.resolucion_bpm : null;
    } else {
      /* Sin marcar: el análisis es de antes del contrato. Se sube con
       * `migrar`, que deja el BPM con CONFIANZA 0 y aviso, porque el detector
       * de entonces se equivocaba la mitad de las veces y no hay forma de
       * saber si este dato concreto es uno de esos.
       *
       * Aquí estuvo un bug: se llamaba a `migrar` SIEMPRE, y por eso un tema
       * recién analizado salía como «migrado» y sin confianza, como si fuera
       * un dato viejo heredado. */
      r = R.migrar(t.reloj || t);
    }
    if (r) t.reloj = r;
    return r;
  }

  function ORIGEN_TXT(o) {
    return {
      automatico: T("analisis.oAuto", "automático"),
      manual: T("analisis.oManual", "manual"),
      corregido: T("analisis.oCorregido", "corregido"),
      migrado: T("analisis.oMigrado", "migrado")
    }[o] || o;
  }

  function AVISO_TXT(c) {
    return {
      OCTAVA_AMBIGUA: T("aviso.octava",
          "Ambigüedad de octava: puede estar a la mitad o al doble."),
      SIN_TEMPO: T("aviso.sinTempo", "No se ha encontrado pulso."),
      CONFIANZA_BAJA: T("aviso.confBaja",
          "El detector no está seguro de este tempo."),
      CAMBIOS_TEMPO: T("aviso.cambiosTempo",
          "El tempo cambia dentro de la pista: la rejilla va por tramos."),
      COMPAS_MIXTO: T("aviso.compasMixto",
          "El compás cambia dentro de la pista."),
      COMPAS_NO_SOPORTADO: T("aviso.compasNoSoportado",
          "Este compás todavía no se sabe construir."),
      TEMPO_MANUAL: T("aviso.tempoManual",
          "El tempo lo ha fijado una persona, no el detector."),
      DRIFT_SEGMENTO: T("aviso.drift",
          "La rejilla no cuadra al final de un segmento: puede haber un ritardando."),
      MIGRADO: T("aviso.migrado",
          "Dato de una versión anterior, sin verificar. Compruébalo.")
    }[c] || c;
  }

  /* ===================================================================
   * EDITOR MUSICAL — interfaz
   * ===================================================================
   *
   * Aquí solo hay PINTADO y ENTRADA. Toda la lógica está en los motores:
   * transporte y anclaje en `editor.js`, operaciones en `montaje.js`, marcadores
   * en `marcadores.js`, secciones en `secciones.js`, puntos de corte en
   * `cortes.js`, ajuste de duración en `ajuste_duracion.js` y versiones en
   * `versiones.js`.
   *
   * La regla que se ha respetado en todo el bloque: si una regla de edición
   * estuviera aquí, no se podría probar sin un navegador. Por eso hay 144
   * pruebas de este editor y ninguna necesita abrir nada.
   *
   * Hay una cosa que NO es evitable que esté aquí: leer el audio. El resumen
   * de la forma de onda se pide a `forma_onda.js`, que sí es medible, pero
   * necesita el AudioBuffer, y eso solo existe en el navegador.
   */

  var ed = {
    temaId: null,
    estado: null,        /* el estado de editor.js */
    montaje: null,       /* el montaje de montaje.js del tema */
    versiones: null,     /* la colección de versiones.js */
    cacheOnda: null,     /* la caché de forma_onda.js */
    resumenOnda: null,
    bufferOnda: null,
    timer: null,
    arrastrando: false,
    arrastreDesde: 0,
    planPendiente: null,
    arrastrandoMarcador: null
  };

  /* El audio que el Editor musical tiene abierto AHORA, para la
     transcripción a MIDI: ese módulo no puede leer el estado interno del
     editor (eso vive aquí), así que se lo sirve ya decodificado.
     Devuelve { nombre, buffer } solo si hay música seleccionada, analizada
     y su audio ya está decodificado; null en cualquier otro caso (sin
     editor abierto o mientras decodifica) — que es la verdad y no un
     fallo: entonces el botón de transcripción abre el selector de
     archivo. */
  MDS.editorAudioActual = function () {
    try {
      if (!ed.estado || !ed.bufferOnda) return null;
      var t = edTema();
      if (!t) return null;
      return { nombre: t.nombre || "", buffer: ed.bufferOnda };
    } catch (e) {
      return null;
    }
  };

  function edMotor() {
    return MDS.motores.editor || null;
  }

  function edTema() {
    var p = MDS.proyecto.actual;
    if (!p || !p.musica.temas.length) return null;
    var temas = p.musica.temas;
    var elegido = ed.temaId
      ? temas.filter(function (x) { return x.id === ed.temaId; })[0]
      : null;
    /* Un tema sin analizar no se puede editar: no hay forma de onda que
     * dibujar ni nada que montar encima. Antes, si el elegido no estaba, se
     * caía a `temas[0]` a pelo; y si ese primero era una REFERENCIA de
     * biblioteca (que no trae audio y por tanto nunca podrá analizarse),
     * `pintarEditor()` se quedaba a medias y `edVersiones()` reventaba
     * leyendo `.fuente` de un montaje inexistente: el editor se apagaba sin
     * decir nada. Ahora se elige siempre entre los temas YA analizados, y si
     * no hay ninguno, no hay tema — que es la verdad, no un fallo. */
    if (elegido && elegido.analisis) return elegido;
    var analizados = temas.filter(function (x) { return !!x.analisis; });
    return analizados.length ? analizados[0] : null;
  }

  /* El montaje del tema. Se crea la primera vez y se guarda en el tema, para
   * que sobreviva a cambiar de pestaña y a cerrar la aplicación. */
  function edMontaje(t) {
    if (!t || !t.analisis) return null;
    if (t.montaje_editor) {
      ed.montaje = MDS.motores.montaje.deserializar(t.montaje_editor);
      if (ed.montaje) return ed.montaje;
    }
    var dur = t.duracion || (t.analisis ? t.analisis.duracion : 0);
    if (!(dur > 0)) return null;
    var m = MDS.motores.montaje.crear({
      fuenteId: t.id, nombre: t.nombre, duracion: dur
    });
    if (!m.valido) return null;
    t.montaje_editor = MDS.motores.montaje.serializar(m);
    ed.montaje = m;
    return m;
  }

  function edVersiones(t) {
    if (!t) return null;
    if (!t.versiones_editor) {
      /* El montaje puede no existir: un tema sin análisis no tiene duración
       * que darle a la colección. Antes se leía `.fuente` directamente sobre lo
       * que devolvía `edMontaje()`, que es `null` en ese caso, y el TypeError
       * reventaba `pintarEditor()` ENTERO (a partir de aquí ya no se pintaba
       * nada: ni estado del editor, ni aviso, ni forma de onda). */
      var m = edMontaje(t);
      if (!m) return null;
      var r = MDS.motores.versiones.coleccion({
        id: t.id, nombre: t.nombre, duracion: m.fuente.duracion
      });
      if (!r.ok) return null;
      t.versiones_editor = r.coleccion;
    }
    var v = MDS.motores.versiones.deserializar(t.versiones_editor);
    ed.versiones = v.ok ? v.coleccion : null;
    if (ed.versiones && ed.versiones.versiones[0].id === ed.versiones.activa) {
      ed.montaje = ed.versiones.versiones[0].montaje;
      t.montaje_editor = MDS.motores.montaje.serializar(ed.montaje);
    }
    return ed.versiones;
  }

  function edGuardar() {
    var t = edTema();
    if (!t) return;
    if (ed.montaje) t.montaje_editor = MDS.motores.montaje.serializar(ed.montaje);
    if (ed.versiones) t.versiones_editor = MDS.motores.versiones.serializar(ed.versiones);
    guardarLocal();
  }

  /* El reloj del tema: es lo que da pulsos, compases y cambios. Sin él, el
   * anclaje no funciona, y se avisa. */
  function edReloj(t) {
    return t ? relojDe(t) : null;
  }

  function edContexto() {
    var t = edTema();
    return {
      reloj: edReloj(t),
      secciones: t && t.secciones ? t.secciones.secciones : [],
      marcadores: t && t.marcadores ? t.marcadores.marcadores : []
    };
  }

  /* ===================================================================
   * Pintado
   * ================================================================= */

  function pintarEditor() {
    var E = edMotor();
    var cont = $("caja-editor");
    if (!cont || !E) return;
    var p = MDS.proyecto.actual;
    var temas = (p && p.musica && p.musica.temas) || [];
    var conDatos = temas.filter(function (t) { return !!t.analisis; });

    var sel = $("sel-tema-editor");
    if (!conDatos.length) {
      sel.innerHTML = "<option value=''>" +
        el("editor.sinAnalizar") + "</option>";
      ["editor-transporte", "editor-edicion"].forEach(function (id) {
        var c = $(id);
        if (c) c.style.opacity = .45;
      });
      var aviso = $("editor-avisos");
      if (aviso) {
        aviso.innerHTML = "<p class='aviso' data-sinAnalisis>" +
          esc(el("editor.analizaPrimero")) + "</p>";
      }
      ed.estado = null;
      ed.temaId = null;
      return;
    }

    sel.innerHTML = conDatos.map(function (t) {
      return "<option value='" + esc(t.id) + "'>" + esc(t.nombre) + "</option>";
    }).join("");
    /* Y aquí se vuelve a poner la opacidad a 1. Antes solo se atenuaba al
     * entrar en «sin analizar» y nadie la devolvía nunca: en cuanto se
     * analizaba un tema, el transporte se quedaba al 45 % para siempre (hasta
     * recargar la página) y parecía que seguía sin funcionar, cuando ya
     * estaba funcionando. */
    ["editor-transporte", "editor-edicion"].forEach(function (id) {
      var c = $(id);
      if (c) c.style.opacity = 1;
    });
    var t = edTema();
    if (t) { ed.temaId = t.id; sel.value = t.id; }

    edMontaje(t);
    edVersiones(t);

    if (!ed.estado || !ed.montaje) {
      var dur = ed.montaje ? ed.montaje.fuente.duracion : (t ? t.duracion : 0);
      if (!(dur > 0)) return;
      var r = E.crear({ duracion: dur, ancho: 1000 });
      if (!r.ok) return;
      ed.estado = r.estado;
      E.zoomAdaptativo(ed.estado, edAnchoCanvas());
    }

    pintarLeyendaCapas();
    pintarListaMarcadores();
    pintarListaSecciones();
    pintarListaVersiones();
    edAvisoAnalisis();
    /* Pedir la forma de onda al pintar. Antes solo se pedía al cambiar de tema
     * y después de un corte, así que al abrir la aplicación con una música ya
     * analizada el editor se veía sin silueta. `edIntentarCargarOnda()` es
     * asíncrono: si el audio ya está, resuelve al momento y pinta; si no,
     * vuelve a pintar cuando llegue. */
    edIntentarCargarOnda();
    /* Aquí NO se vuelve a llamar a pintarEditor(): se llama al canvas. Antes
     * había un pintarEditor() dentro de pintarEditor(), que se recursaba sin
     * fin y reventaba la pila. Se vio porque la leyenda, los tipos de sección
     * y la lista de versiones SÍ aparecían (se pintan antes) pero la duración
     * y el zoom no: la pantalla se quedaba a medio pintar. */
    pintarCanvas();
  }

  function el(clave, reserva) {
    var v = T(clave, reserva === undefined ? "" : reserva);
    return v || (reserva || "");
  }

  function edAnchoCanvas() {
    var c = $("editor-canvas");
    if (!c) return 1000;
    var r = c.getBoundingClientRect();
    return Math.max(200, Math.round(r.width));
  }

  /* Las capas de la línea de tiempo, con su color. Se pintan de abajo arriba,
   * de forma que la onda queda detrás de todo y el cursor por encima. */
  var CAPAS = [
    { id: "onda", nombre: "Onda", clave: "editor.capOnda", color: "#4c9aff" },
    { id: "trozos", nombre: "Trozos", clave: "editor.capTrozos", color: "#9b51e0" },
    { id: "secciones", nombre: "Secciones", clave: "editor.secciones", color: "#f2c94c" },
    { id: "compases", nombre: "Compases", clave: "editor.capCompas", color: "#2d9cdb" },
    { id: "marcas", nombre: "Marcadores", clave: "editor.marcadores", color: "#eb5757" },
    { id: "seleccion", nombre: "Selección", clave: "editor.capSeleccion", color: "#34c77b" },
    { id: "cursor", nombre: "Cursor", clave: "editor.capCursor", color: "#ffffff" }
  ];
  /* Tipos de marcador y de sección: se muestran con las MISMAS claves que los
   * desplegables (data-i18n en el HTML / opciones construidas aquí), no con el
   * texto en español que trae el motor. Si un tipo no está en la lista —o es
   * un tipo nuevo del motor—, se muestra el texto del motor sin tocar. */
  var CLAVE_TIPO_MARCADOR = {
    coreografico: "editor.mCore", musical: "editor.mMusical",
    corte: "editor.mCorte", seccion: "editor.mSeccion",
    acento: "editor.mAcento", reglamentario: "editor.mRegl"
  };
  var CLAVE_TIPO_SECCION = {
    intro: "editor.sIntro", verso: "editor.sVerso",
    "pre-estribillo": "editor.sPreEstribillo", estribillo: "editor.sEstribillo",
    puente: "editor.sPuente", breakdown: "editor.sBreakdown",
    instrumental: "editor.sInstrumental", climax: "editor.sClimax",
    final: "editor.sFinal", personalizado: "editor.sPersonalizado"
  };
  /* Altura de cada fila, de arriba abajo. La suma tiene que caber en el
   * alto del canvas, y el orden decide qué queda tapado por qué. */
  var FILAS = {
    cursor: 0, seleccion: 8, marcas: 8, compases: 10,
    secciones: 18, trozos: 22, onda: 84
  };

  function pintarLeyendaCapas() {
    var c = $("editor-leyenda");
    if (!c) return;
    c.innerHTML = CAPAS.map(function (k) {
      return "<span><i style='background:" + k.color + "'></i>" +
        esc(T(k.clave)) + "</span>";
    }).join("");
  }

  /* ===================================================================
   * El canvas
   *
   * Un solo canvas con todas las capas. Es lo que permite que mover el cursor
   * no provoque cientos de cambios de estilo en el DOM: se redibuja entero,
   * que para 1000 columnas es menos de un milisegundo.
   * ================================================================= */

  function pintarCanvas() {
    var E = edMotor();
    var c = $("editor-canvas");
    if (!c || !E || !ed.estado) return;
    var ancho = edAnchoCanvas();
    /* La altura base se lee UNA sola vez, y no del atributo a ciegas.
     *
     * Asignar `canvas.height` escribe ADEMÁS el atributo `height` (así lo
     * manda el HTML), así que leer el atributo en cada pintado leía el
     * resultado del pintado anterior y volvía a doblarlo: 150 → 300 → 600…
     *
     * Comprobado en navegador el 2026-10-05: tras ~20 repintados el
     * atributo acababa en 314.572.800 px, el navegador ya no podía con un
     * lienzo así y la línea de tiempo se quedaba EN BLANCO, sin ningún
     * error en la consola. El ancho no le pasa porque sale de CSS, no del
     * atributo — por eso el fallo solo aparecía con la altura. */
    if (!(ed.altoCanvas > 0)) {
      var altoLeido = parseInt(c.getAttribute("height"), 10);
      /* Si acaso llegara tocada, se vuelve a la de fábrica: 150, que es la
       * suma exacta de las filas (0+8+8+10+18+22+84). */
      ed.altoCanvas = (altoLeido > 0 && altoLeido <= 4000) ? altoLeido : 150;
    }
    var alto = ed.altoCanvas;
    /* El canvas se pinta en píxeles DE DISPOSITIVO: si no, en una pantalla
     * retina sale borroso, que es el defecto más visible de un canvas en web. */
    var dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(ancho * dpr)) {
      c.width = Math.round(ancho * dpr);
    }
    if (c.height !== Math.round(alto * dpr)) {
      c.height = Math.round(alto * dpr);
    }
    var ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, ancho, alto);

    ed.estado.ancho = ancho;
    var v = E.paraPintar(ed.estado, edContexto());
    var est = MDS.motores.montaje.estado(ed.montaje);

    /* --- Capa: onda --- */
    var yOnda = FILAS.cursor + FILAS.seleccion + FILAS.marcas +
               FILAS.compases + FILAS.secciones + FILAS.trozos;
    var resumen = ed.resumenOnda;
    if (resumen && resumen.columnas) {
      /* Se pasa el resumen ENTERO, no un trozo rearmado a mano. Antes aquí se
       * reconstruía con `min`, `max` y `columnas`, y los campos de canal se
       * perdían por el camino: `dibujar` recibía un objeto sin `min2`/`max2`,
       * de modo que pintaba un solo carril aunque el resumen tuviera los dos
       * canales ya calculados. Por eso el estéreo seguía viéndose como una
       * única onda. */
      MDS.motores.forma_onda.dibujar(ctx, ed.resumenOnda, {
        x: 0, y: yOnda, ancho: ancho, alto: FILAS.onda,
        color: "#4c9aff"
      });
    } else {
      ctx.fillStyle = "rgba(127,127,127,.25)";
      ctx.font = "11px sans-serif";
      ctx.fillText(el("editor.sinOnda", "Sin audio: no hay forma de onda"),
                   8, yOnda + 20);
    }

    /* --- Capa: trozos del montaje (dónde hay cortes) --- */
    var yTroz = yOnda;
    var altoTroz = FILAS.trozos - 4;
    /* El trozo ACTIVO: el que se va a tocar si se pulsa una tecla de edición.
     * Sin resaltarlo, cortar era cosa de calcular en la cabeza dónde caía la
     * selección. Con la selección manda su punto medio; sin ella, el cursor. */
    var selAhora = ed.estado.seleccion;
    var puntoActivo = selAhora ? (selAhora.ini + selAhora.fin) / 2
                               : ed.estado.cursor;
    est.fragmentos.forEach(function (f) {
      var x0 = E.tiempoAPx(ed.estado, f.t0);
      var x1 = E.tiempoAPx(ed.estado, f.t0 + f.dur);
      var w = Math.max(1, x1 - x0);
      if (x0 + w < 0 || x0 > ancho) return;
      var activo = puntoActivo >= f.t0 && puntoActivo < f.t0 + f.dur;
      ctx.fillStyle = f.silencioso ? "rgba(127,127,127,.35)"
        : f.origen === "original" ? "rgba(154,81,224,.35)" : "rgba(154,81,224,.6)";
      ctx.fillRect(x0, yTroz + 2, w, altoTroz);
      if (activo) {
        ctx.fillStyle = "rgba(255,255,255,.12)";
        ctx.fillRect(x0, yTroz + 2, w, altoTroz);
      }

      /* Los fundidos, dibujados DONDE SE APLICAN.
       *
       * El motor ya sabía que ahí había un fundido de 1,5 s o un cruce de
       * 2 s; en pantalla no salía nada: dos rectángulos seguidos y una rampa
       * invisible. Que un crossfade se vea es lo que impide «duplicar» la
       * transición por no saber si ya estaba puesta. */
      var yTop = yTroz + 2;
      var yBase = yTroz + 2 + altoTroz;
      (MDS.motores.montaje.zonasVisibles(f) || []).forEach(function (z) {
        var zx0 = E.tiempoAPx(ed.estado, z.ini);
        var zx1 = E.tiempoAPx(ed.estado, z.fin);
        if (zx1 < -2 || zx0 > ancho + 2) return;
        var anchoZ = Math.max(1, zx1 - zx0);
        if (z.tipo === "solape") {
          /* Dónde suenan los dos trozos a la vez */
          ctx.fillStyle = "rgba(45,156,219,.30)";
          ctx.fillRect(zx0, yTop, anchoZ, altoTroz);
          ctx.strokeStyle = "rgba(45,156,219,.95)";
          ctx.beginPath();
          ctx.moveTo(zx0 + 0.5, yTop); ctx.lineTo(zx0 + 0.5, yBase);
          ctx.moveTo(zx1 - 0.5, yTop); ctx.lineTo(zx1 - 0.5, yBase);
          ctx.stroke();
          return;
        }
        /* entrada: sube; salida: baja. El relleno marca el lado silencioso. */
        ctx.beginPath();
        if (z.tipo === "entrada") {
          ctx.moveTo(zx0, yBase); ctx.lineTo(zx1, yTop); ctx.lineTo(zx0, yTop);
        } else {
          ctx.moveTo(zx0, yTop); ctx.lineTo(zx1, yBase); ctx.lineTo(zx1, yTop);
        }
        ctx.closePath();
        ctx.fillStyle = "rgba(255,255,255,.22)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.85)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (z.tipo === "entrada") { ctx.moveTo(zx0, yBase); ctx.lineTo(zx1, yTop); }
        else { ctx.moveTo(zx0, yTop); ctx.lineTo(zx1, yBase); }
        ctx.stroke();
        ctx.lineWidth = 1;
      });

      if (activo) {
        ctx.strokeStyle = "rgba(255,255,255,.9)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x0 + 0.5, yTroz + 2.5, Math.max(1, w - 1), altoTroz - 1);
        ctx.lineWidth = 1;
      }
    });

    /* --- Capa: secciones --- */
    var ySec = yOnda - FILAS.secciones;
    (edContexto().secciones || []).forEach(function (s) {
      var x0 = E.tiempoAPx(ed.estado, s.ini);
      var w = Math.max(1, E.tiempoAPx(ed.estado, s.fin) - x0);
      if (x0 + w < 0 || x0 > ancho) return;
      ctx.fillStyle = (s.color || "#f2c94c") + "55";
      ctx.fillRect(x0, ySec, w, FILAS.secciones);
      ctx.fillStyle = s.color || "#f2c94c";
      ctx.fillRect(x0, ySec, Math.min(2, w), FILAS.secciones);
      if (w > 40) {
        ctx.fillStyle = "#fff";
        ctx.font = "10px sans-serif";
        ctx.fillText(s.nombre, x0 + 5, ySec + 12);
      }
    });

    /* --- Capa: compases y números de compás --- */
    var yBar = ySec - FILAS.compases;
    var reloj = edContexto().reloj;
    if (reloj) {
      var ini = ed.estado.desplazamiento;
      var fin = ini + E.ventana(ed.estado).segundos;
      var pos = reloj.posicion ? reloj.posicion(ini) : null;
      if (pos && pos.bpm && pos.compases_tipo) {
        var R = MDS.motores.reloj;
        var pp = R.pulsosPorCompas(pos.compases_tipo) || 4;
        var periodo = 60 / pos.bpm;
        var durBar = periodo * pp;
        /* Con el zoom muy alejado hay más compases que píxeles: se dibujan
         * de dos en dos, o de cinco en cinco, para que no sea un borrón. */
        var porPx = durBar / ed.estado.zoom;
        var salto = porPx > 8 ? Math.ceil(8 / porPx) : 1;
        ctx.font = "9px sans-serif";
        for (var tt = Math.ceil(ini / durBar) * durBar; tt < fin; tt += durBar) {
          var x = E.tiempoAPx(ed.estado, tt);
          var pp2 = reloj.posicion(tt);
          ctx.strokeStyle = "rgba(45,156,219,.55)";
          ctx.beginPath();
          ctx.moveTo(x, yBar);
          ctx.lineTo(x, yBar + FILAS.compases);
          ctx.stroke();
          if (salto === 1 || (pp2 && pp2.compas % salto === 0)) {
            ctx.fillStyle = "rgba(45,156,219,.95)";
            ctx.fillText(String(pp2 ? pp2.compas : ""), x + 2, yBar + 9);
          }
        }
      }
    }

    /* --- Capa: marcadores --- */
    var yMar = yBar - FILAS.marcas;
    (edContexto().marcadores || []).forEach(function (m) {
      var x = E.tiempoAPx(ed.estado, m.t);
      if (x < -10 || x > ancho + 10) return;
      ctx.fillStyle = m.color || "#eb5757";
      ctx.beginPath();
      ctx.moveTo(x, yMar + 8);
      ctx.lineTo(x - 4, yMar);
      ctx.lineTo(x + 4, yMar);
      ctx.closePath();
      ctx.fill();
    });

    /* --- Capa: selección --- */
    if (ed.estado.seleccion) {
      var sx = E.tiempoAPx(ed.estado, ed.estado.seleccion.ini);
      var sw = Math.max(1, E.tiempoAPx(ed.estado, ed.estado.seleccion.fin) - sx);
      ctx.fillStyle = "rgba(52,199,123,.22)";
      ctx.fillRect(sx, yMar, sw, yOnda + FILAS.onda - yMar);
      ctx.strokeStyle = "rgba(52,199,123,.9)";
      ctx.beginPath();
      ctx.moveTo(sx, yMar); ctx.lineTo(sx, yOnda + FILAS.onda);
      ctx.moveTo(sx + sw, yMar); ctx.lineTo(sx + sw, yOnda + FILAS.onda);
      ctx.stroke();
    }

    /* --- Capa: cursor, la última para que esté siempre encima --- */
    var cx = E.tiempoAPx(ed.estado, ed.estado.cursor);
    if (cx >= -1 && cx <= ancho + 1) {
      ctx.strokeStyle = ed.estado.sonando ? "#34c77b" : "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, 0); ctx.lineTo(cx, yOnda + FILAS.onda);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(cx - 4, 0); ctx.lineTo(cx + 4, 0); ctx.lineTo(cx, 6);
      ctx.closePath(); ctx.fill();
    }

    /* Los números de tiempo arriba, que es donde se leen sin tapar nada */
    ctx.font = "9px sans-serif";
    ctx.fillStyle = "rgba(255,255,255,.45)";
    var pasoTexto = E.ventana(ed.estado).segundos / 8;
    for (var s2 = ini; s2 < fin; s2 += pasoTexto) {
      var xt = E.tiempoAPx(ed.estado, s2);
      ctx.fillText(ED.tiempoCorto(s2), xt + 2, 9);
    }

    /* Y los rótulos de estado, que son texto y no canvas */
    edActualizarEstado(v, est);
  }

  /* ===================================================================
   * Estado en texto
   * ================================================================= */

  /* El mensaje de «analiza primero» se ponía cuando no había ningún tema
     * analizado, pero NUNCA se quitaba. Se quedaba ahí para siempre, incluso
     * con el editor funcionando: un aviso que dice lo contrario de lo que pasa
     * enseña a desconfiar de los avisos, que es peor que no tener ninguno. */
    function edAvisoAnalisis() {
      var aviso = $("editor-avisos");
      if (!aviso) return;
      if (!ed.estado) {
        aviso.innerHTML = "<p class='aviso'>" + esc(el("editor.analizaPrimero")) + "</p>";
      } else if (aviso.querySelector("p.aviso[data-sinAnalisis]")) {
        aviso.innerHTML = "";
      }
    }

  function edActualizarEstado(v, est) {
    var E = edMotor();
    if (!ed.estado) return;
    /* `est` y `v` son opcionales. Esta función se llama desde MUCHOS sitios, y
     * casi todos sin argumentos: al pausar, al ir al principio, al exportar…
     * Antes el que se llamaba con ellos era solo `pintarCanvas()`, y sin
     * argumentos `est` llegaba `undefined` y `est.duracion` reventaba.
     *
     * Con lo que reventaba dentro, el resto de la función no llegaba a
     * ejecutarse: la pantalla se quedaba con los datos viejos. Y como ahora la
     * pausa se llama al empezar a cortar, el corte entero no se aplicaba.
     *
     * Se calculan aquí si no vienen: son derivables del estado. */
    if (!est) {
      est = (ed.montaje && MDS.motores.montaje) ? MDS.motores.montaje.estado(ed.montaje) : null;
    }
    if (!est) return;
    $("editor-tiempo").textContent = ED.tiempoCorto(ed.estado.cursor);
    var pos = [];
    var reloj = edContexto().reloj;
    /* `posicion` es del módulo, no del estado (ver `edActualizarTiempo`). */
    if (reloj && MDS.motores.reloj &&
        typeof MDS.motores.reloj.posicion === "function") {
      var q = MDS.motores.reloj.posicion(reloj, ed.estado.cursor);
      if (q.compas) {
        pos.push(T("editor.compBar", "compás") + " " + q.compas);
        if (q.beat_de_compas !== null && q.beat_de_compas !== undefined) {
          pos.push(T("editor.beatEn", "beat") + " " + q.beat_de_compas);
        }
      }
      if (q.bpm) pos.push(Math.round(q.bpm) + " BPM");
    }
    $("editor-posicion").textContent = pos.join(" · ");
    $("editor-zoom-valor").textContent =
      Math.round(ed.estado.zoom * 10) / 10 + " px/s";
    $("editor-duracion").textContent =
      T("editor.original") + " " +
      txt(ed.montaje ? ed.montaje.fuente.duracion : 0);
    $("editor-montaje-dur").textContent =
      T("editor.montaje") + " " + est.duracion.toFixed(2) + " s (" +
      est.fragmentos.length + " " + T("editor.trozos", "trozos") + ")";

    var anclaje = ed.estado.anclado;
    $("editor-anclaje-info").textContent = anclaje && anclaje.ancla
      ? "→ " + anclaje.t.toFixed(3) + " s (" + anclaje.motivo + ")"
      : (anclaje ? "(" + anclaje.motivo + ")" : "");

    /* Los botones se desactivan de verdad cuando la operación es imposible.
     * Un botón que parece activo y no hace nada es peor que uno apagado. */
    var sel = !!ed.estado.seleccion;
    var hayMontaje = !!ed.montaje;
    var operables = hayMontaje && !!MDS.motores.montaje;
    function poner(b, activo) { if (b) b.disabled = !activo; }
    var edSel = $("editor-edicion");
    if (edSel) {
      edSel.querySelectorAll("[data-ed]").forEach(function (b) {
        var q = b.getAttribute("data-ed");
        if (q === "cortar" || q === "eliminar") poner(b, sel && operables);
        else if (q === "silencio") poner(b, operables);
        else if (q === "duplicar" || q === "mover-der" || q === "mover-izq")
          poner(b, sel && operables);
        else if (q === "unir") poner(b, operables && est.fragmentos.length > 1);
        else if (q === "fadein" || q === "fadeout" || q === "cruce")
          poner(b, sel && operables);
        else if (q === "repetir" || q === "volumen") poner(b, sel && operables);
        else if (q === "deshacer") poner(b, MDS.motores.montaje.puedeDeshacer(ed.montaje));
        else if (q === "rehacer") poner(b, MDS.motores.montaje.puedeRehacer(ed.montaje));
      });
    }
    var pl = $("ed-play");
    if (pl) pl.textContent = ed.estado.sonando
      ? T("editor.sonando", "▶ Sonando") : T("editor.reproducir", "▶ Reproducir");
  }

  /* Una fecha guardada (ISO) en algo que se pueda leer de un vistazo.
   *
   * Sin esto la lista de proyectos sacaba «2026-10-06T14:26:39.843Z»: la
   * marca de tiempo cruda del navegador, con la T, los milisegundos y la Z.
   * Se deja en dd/mm/aaaa hh:mm, que es como se escribe una fecha en los
   * cuatro idiomas del proyecto. Si la fecha no se entiende, se enseña tal
   * cual: esconderla sería peor que verla fea. */
  function fechaCorta(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return iso || "";
    function dos(n) { return (n < 10 ? "0" : "") + n; }
    return dos(d.getDate()) + "/" + dos(d.getMonth() + 1) + "/" + d.getFullYear() +
           " · " + dos(d.getHours()) + ":" + dos(d.getMinutes());
  }

  /* Tiempo en formato corto: m:ss.mmm */
  function edTiempoCorto(s) {
    if (!(s >= 0)) return "0:00.000";
    var m = Math.floor(s / 60);
    var r = s - m * 60;
    var ss = Math.floor(r);
    var ms = Math.round((r - ss) * 1000);
    if (ms === 1000) { ss++; ms = 0; }
    return m + ":" + (ss < 10 ? "0" : "") + ss + "." +
           (ms < 100 ? (ms < 10 ? "00" : "0") : "") + ms;
  }

  /* Alias en mayúsculas para lo que el pintado usa mucho y se lee mejor
   * así. También es donde viven las utilidades de tiempo del editor. */
  var ED = {
    tiempoCorto: function (s) { return edTiempoCorto(s); }
  };

  /* ===================================================================
   * Operaciones de edición
   *
   * Todas pasan por `montaje.js`. Esta función solo traduce «el usuario ha
   * pulsado el botón de cortar» en una operación con sus números, y vuelve a
   * pintar. La operación la decide el motor y puede rechazarla: cuando lo
   * hace, se enseña el motivo en la página, no en un `alert`.
   * ================================================================= */

  function edAviso(texto, esError) {
    var c = $("editor-avisos");
    if (!c) return;
    /* El mismo aviso dos veces seguidas es ruido: ya está leído. Sin esto,
     * pulsar cinco botones sin tema cargado dejaba cinco líneas idénticas
     * apiladas en la caja. */
    if (c.firstElementChild && c.firstElementChild.textContent === texto) return;
    c.insertAdjacentHTML("afterbegin",
      "<p class='aviso" + (esError ? "" : " ok") + "'>" + esc(texto) + "</p>");
    if (!esError) {
      setTimeout(function () {
        if (c.firstChild) c.removeChild(c.firstChild);
      }, 6000);
    }
  }

  function edLimpiarAvisos() {
    var c = $("editor-avisos");
    if (c) c.innerHTML = "";
  }

  function edOperar(tipo, datos) {
    var M = MDS.motores.montaje;
    if (!M || !ed.montaje) return;
    /* Cortar mientras suena: el audio que está saliendo es del montaje ANTERIOR.
     * Se para aquí, no en el siguiente play, para que no se oiga media canción
     * que ya no existe mientras se ve el corte nuevo. */
    edPausar();
    var r = M.anadir(ed.montaje, tipo, datos);
    if (!r.ok) {
      edAviso(r.motivo, true);
      return;
    }
    if (r.operacion.aviso) edAviso(r.operacion.aviso, false);
    edVaciarRender();
    edGuardar();
    edSincronizarEstado(ed.montaje, ed.estado);
    edIntentarCargarOnda();
    pintarEditor();
  }

  /* Tras cambiar el montaje, el estado del editor tiene que reflejar la nueva
   * duración. Si no, la línea de tiempo mide más de lo que hay y las
   * operaciones siguientes se calculan sobre una duración que no existe.
   *
   * El montaje y el estado se pasan como ARGUMENTOS y no se leen de la
   * variable del módulo dentro. No es cuestión de estilo: dentro leía
   * `ed.montaje` y reventaba con «Cannot read properties of undefined
   * (reading 'montaje')», dejando la edición a medias y la pantalla sin
   * pintar, que era justo el síntoma. Con los parámetros, si no hay nada que
   * sincronizar se dice y se sale, en vez de reventar. */
  function edSincronizarEstado(montaje, estado) {
    var E = edMotor();
    if (!E || !montaje || !estado) return false;
    var est = MDS.motores.montaje.estado(montaje);
    estado.duracion = est.duracion;
    if (estado.cursor > est.duracion) estado.cursor = est.duracion;
    if (estado.seleccion && estado.seleccion.fin > est.duracion) {
      estado.seleccion = null;
    }
    /* El resumen de la onda es del ORIGINAL, así que sigue valiendo. */
    E.verCursor(estado);
    return true;
  }

  function edTrozoSeleccionado() {
    var M = MDS.motores.montaje;
    if (!M || !ed.estado || !ed.estado.seleccion) return null;
    var est = M.estado(ed.montaje);
    return M.trozoEn(est, ed.estado.seleccion.ini +
                     (ed.estado.seleccion.largo / 2));
  }

  /* ===================================================================
   * Reproducción
   *
   * El cursor va con el reloj del AUDIO, no con el del sistema.
   *
   * Antes el cursor se calculaba con `(performance.now() - ed.t0) / 1000`: el
   * reloj de pared del navegador. Eso no tiene nada que ver con el sonido. Si
   * el navegador tardaba un frame en arrancar el audio, el cursor se iba por
   * delante para siempre, y al mover una pestaña a segundo plano (donde no se
   * pintan frames) el cursor avanzaba mientras el audio, que sí es real, se
   * quedaba. El resultado era un cursor que mentía.
   *
   * Ahora manda `reproductor.posicion()`, que es
   * `AudioContext.currentTime`: el reloj del propio audio. Si el cursor va a
   * tirones es porque el audio va a tirones, y eso es verdad.
   *
   * El sonido del editor es el MONTAGE renderizado, no el original. Es lo que
   * hace que «escuchar» y «exportar» suenen (y midan) lo mismo.
   * ================================================================= */

  var ED_TECLA_SALTAR = 5;   /* segundos que salta la tecla de saltar */

  /* El montaje ya renderizado, para no renderizarlo en cada pulsación.
   * La clave es el estado del historial: si cambia el montaje, cambia la
   * clave, y se vuelve a renderizar. */
  var renderMontaje = { clave: null, buffer: null };

  function claveRender(m) {
    if (!m) return "-";
    return m.fuente.id + "|" + (m.log ? m.log.length : 0) + "|" + m.cursor;
  }

  function edRenderMontaje(progreso) {
    var E = MDS.motores.exportacion;
    var REP = MDS.motores.reproductor;
    if (!E || !REP || !E.renderizarMontaje || !ed.montaje) {
      return Promise.reject(new Error(T("editor.renderNoDisponible")));
    }
    var clave = claveRender(ed.montaje);
    if (renderMontaje.clave === clave && renderMontaje.buffer) {
      return Promise.resolve(renderMontaje.buffer);
    }
    return REP.bufferDeTema(edTema()).then(function () {
      return E.renderizarMontaje(ed.montaje, edTema(), progreso);
    }).then(function (buf) {
      renderMontaje = { clave: clave, buffer: buf };
      return buf;
    });
  }

  function edVaciarRender() {
    renderMontaje = { clave: null, buffer: null };
  }

  /* Reproduce el montaje desde el cursor.
   *
   * Si solo hay selección, reproduce SOLO lo seleccionado: es lo que se espera
   * de un botón de escuchar, y es lo que ya hacían los botones de Análisis. */
  function edReproducir() {
    var E = edMotor();
    var REP = MDS.motores.reproductor;
    if (!E || !ed.estado || !ed.montaje) return;
    edPausarSilencioso();

    var desde = ed.estado.cursor;
    var hasta = null;
    if (ed.estado.seleccion && ed.estado.seleccion.largo > 0.02) {
      desde = ed.estado.seleccion.ini;
      hasta = ed.estado.seleccion.ini + ed.estado.seleccion.largo;
    }
    /* ▶ siempre empieza donde esté el cursor. Antes lo ponía a cero siempre,
     * así que pulsar «Reproducir» en mitad de una canción la volvía a empezar
     * desde el principio sin preguntar. */
    if (desde < 0) desde = 0;

    edPonerEstado("preparando");
    edRenderMontaje().then(function (buf) {
      if (!REP) throw new Error(T("editor.reproductorNoDisponible"));
      E.moverCursor(ed.estado, desde, false);
      E.reproducir(ed.estado);
      return REP.tocar(buf, {
        desde: desde,
        hasta: hasta === null ? null : hasta,
        alTerminar: edSonidoTerminado
      });
    }).then(function () {
      ed.sonando = true;
      edPonerEstado("sonando");
      edPintar();
    }).catch(function (e) {
      /* Si algo falla DESPUÉS de que el audio haya empezado, hay que pararlo.
       * Antes no se paraba: el fallo se comía el estado del editor y la música
       * seguía sonando sola, sin cursor y sin forma de pararla. */
      edPausarSilencioso();
      edPonerEstado(null);
      ed.sonando = false;
      edAviso(String((e && e.message) || e), true);
      edActualizarEstado();
    });
  }

  function edSonidoTerminado() {
    ed.sonando = false;
    edDetenerTimer();
    edPonerEstado(null);
    edActualizarEstado();
  }

  function edPonerEstado(que) {
    var b = $("ed-play");
    if (!b) return;
    if (que === "sonando") {
      b.textContent = T("editor.sonando", "▶ Sonando");
    } else if (que === "preparando") {
      b.textContent = T("editor.preparando", "… preparando");
    } else {
      b.textContent = T("editor.reproducir", "▶ Reproducir");
    }
  }

  function edPausar() {
    var E = edMotor();
    if (!E || !ed.estado) return;
    E.pausar(ed.estado);
    ed.sonando = false;
    edDetenerTimer();
    var REP = MDS.motores.reproductor;
    if (REP) REP.parar();
    edPonerEstado(null);
    edActualizarEstado();
  }

  /* Parar sin tocar el estado del editor: se usa antes de empezar a sonar de
   * nuevo, para que el botón «Reproducir» pueda pulsarse dos veces sin que se
   * queden dos sonidos encima. */
  function edPausarSilencioso() {
    var E = edMotor();
    if (E && ed.estado) E.pausar(ed.estado);
    ed.sonando = false;
    edDetenerTimer();
    var REP = MDS.motores.reproductor;
    if (REP) REP.parar();
  }

  function edPintar() {
    var E = edMotor();
    var REP = MDS.motores.reproductor;
    if (!E || !ed.estado || !ed.sonando) return;

    var t = null;
    /* El reloj del audio manda. Si el reproductor no puede (por ejemplo, se
     * acaba de parar), se cae al reloj de pared para que el cursor no se
     * quede clavado. */
    if (REP && REP.sonando()) t = REP.posicion();
    if (t === null || !isFinite(t)) {
      t = ((window.performance || Date).now() - ed.t0) / 1000;
    }

    if (t >= ed.estado.duracion - 0.001) {
      t = ed.estado.duracion;
      ed.estado.cursor = t;
      E.verCursor(ed.estado);
      edPausar();
      pintarCanvas();
      return;
    }
    ed.estado.cursor = t;
    E.verCursor(ed.estado);
    pintarCanvas();
    edActualizarTiempo();
    /* Solo se pinta el canvas y el reloj, no se reconstruye la pantalla
     * entera: por eso esto no da tirones. */
    ed.timer = requestAnimationFrame(edPintar);
  }

  /* El reloj musical y el tiempo, que cambian 60 veces por segundo. El resto
   * de la pantalla no se toca. */
  function edActualizarTiempo() {
    if (!ed.estado) return;
    $("editor-tiempo").textContent = ED.tiempoCorto(ed.estado.cursor);
    var reloj = edContexto().reloj;
    var R = MDS.motores.reloj;
    /* `posicion` es una función del MÓDULO del reloj, no del estado. El estado
     * es un objeto de datos (`v`, `tempo`, `segmentos`, …) y no tiene ningún
     * método. La comprobación iba sobre el estado, así que era siempre falsa y
     * el editor NUNCA pintó compás, beat ni BPM. Igual de importante: ahora que
     * esta función se llama 60 veces por segundo, no puede devolver sin hacer
     * el trabajo. */
    if (!reloj || !R || typeof R.posicion !== "function") return;
    var q = R.posicion(reloj, ed.estado.cursor);
    if (!q) return;
    var pos = [];
    if (q.compas) {
      pos.push(T("editor.compBar", "compás") + " " + q.compas);
      if (q.beat_de_compas !== null && q.beat_de_compas !== undefined) {
        pos.push(T("editor.beatEn", "beat") + " " + q.beat_de_compas);
      }
    }
    if (q.bpm) pos.push(Math.round(q.bpm) + " BPM");
    $("editor-posicion").textContent = pos.join(" · ");
  }

  function edDetenerTimer() {
    if (ed.timer) { cancelAnimationFrame(ed.timer); ed.timer = null; }
  }

  /* El botón «al principio» también para el sonido: si está sonando, hay que
   * volver a empezar desde el 0, no solo mover el cursor y dejar el audio
   * donde estaba. */
  function edIrA(t, seguir) {
    var E = edMotor();
    var REP = MDS.motores.reproductor;
    if (!E || !ed.estado) return;
    var estaba = ed.sonando;
    edPausarSilencioso();
    E.moverCursor(ed.estado, t, false);
    E.verCursor(ed.estado);
    ed.t0 = (window.performance || Date).now() - t * 1000;
    if (estaba && seguir) edReproducir();
    else { pintarCanvas(); edActualizarEstado(); }
  }

  /* ===================================================================
   * Marcadores, secciones, versiones y adaptación
   * ================================================================= */

  function pintarListaMarcadores() {
    var ul = $("lista-marcadores");
    if (!ul) return;
    var MK = MDS.motores.marcadores;
    var t = edTema();
    var ctx = edContexto();
    var lista = ctx.marcadores;
    /* §12: cada marcador se guarda con el beat y el compás del momento. Si
     * al reabrir el proyecto el reloj ha cambiado (otro BPM), esos números
     * ya no son ciertos y la lista enseñaba posiciones viejas. Se
     * recalculan una vez por pintado: es una operación por marcador, no un
     * análisis nuevo, y no mueve los tiempos (eso solo lo hace la persona). */
    if (t && t.marcadores) MK.resincronizar(t.marcadores, ctx.reloj);
    /* Si el marcador que se estaba editando ya no existe (borrado, otro
     * tema), se sale del modo edición: el botón no puede quedarse diciendo
     * «Guardar cambios» para algo que ya no está. */
    if (ed.marcadorEditando &&
        !lista.some(function (m) { return m.id === ed.marcadorEditando; })) {
      edCancelarEdicionMarcador();
    }
    var clase = "lista editor-mini";
    if (!lista.length) {
      ul.className = clase;
      ul.innerHTML = "<li class='vacio' style='border:none'>" +
        esc(el("editor.sinMarcadores", "Todavía no hay marcadores")) + "</li>";
      return;
    }
    ul.className = clase;
    ul.innerHTML = lista.map(function (m) {
      var musical = CLAVE_TIPO_MARCADOR[m.tipo]
        ? T(CLAVE_TIPO_MARCADOR[m.tipo])
        : (MK.TIPOS[m.tipo] ? MK.TIPOS[m.tipo].etiqueta : m.tipo);
      return "<li data-mid='" + esc(m.id) + "'>" +
        "<span class='punto' style='background:" + esc(m.color) + "'></span>" +
        "<span class='cuándo'>" + edTiempoCorto(m.t) + "</span>" +
        "<span class='nombre'>" + esc(m.etiqueta || musical) +
        (m.comentario ? " <span class='ayuda'>" + esc(m.comentario.slice(0, 40)) + "</span>" : "") +
        "</span>" +
        "<span class='ayuda'>" + esc(musical) +
        /* Si no hay compás, el análisis suele saber POR QUÉ (métrica
         * indeterminada). Decirlo quita la duda de si falta o está roto: sin
         * esta línea, «Coreográfico» y nada más parece un fallo. */
        (m.compas ? " · c" + m.compas + "·b" + m.beat_de_compas
                  : " · " + esc(T("editor.sinMetrica",
                                   "sin métrica: el compás no se ha podido determinar"))) +
        "</span>" +
        "<button data-ir='" + esc(m.id) + "'>" + esc(el("editor.ir", "Ir")) + "</button>" +
        "<button data-borrar='" + esc(m.id) + "' title='" +
        esc(T("editor.borrarMarcador", "Borrar este marcador")) + "' aria-label='" +
        esc(T("editor.borrarMarcador", "Borrar este marcador")) +
        "'>✕</button></li>";
    }).join("");

    ul.querySelectorAll("[data-ir]").forEach(function (b) {
      b.onclick = function () {
        /* `edContexto()` devuelve {reloj, secciones, marcadores}: no tiene
         * una propiedad `lista`, así que lo que había ahí se usaba siempre por
         * el `||` de abajo. Con el tema ya cogido no puede fallar, pero lo que
         * no se existe en una expresión es justo lo que un día se rompe. */
        var m = MK.obtener(t.marcadores, b.getAttribute("data-ir"));
        if (!m) return;
        edMotor().moverCursor(ed.estado, m.t, false);
        edMotor().verCursor(ed.estado);
        pintarCanvas();
      };
    });
    ul.querySelectorAll("[data-borrar]").forEach(function (b) {
      b.onclick = function () {
        var t = edTema();
        MK.quitar(t.marcadores, b.getAttribute("data-borrar"));
        edGuardar();
        pintarEditor();
      };
    });
    ul.querySelectorAll("li[data-mid]").forEach(function (li) {
      li.ondblclick = function () {
        var t = edTema();
        var m = MK.obtener(t.marcadores, li.getAttribute("data-mid"));
        if (!m) return;
        var et = $("inp-marcador-etiqueta");
        /* Sin ventanas del navegador: el nombre y la nota se editan en los
         * campos de arriba, los mismos con los que se crea. Al doble clic se
         * entra en modo edición (el botón cambia de texto) y Escape sale
         * sin guardar. */
        if (et) {
          et.value = m.etiqueta;
          $("inp-marcador-comentario").value = m.comentario || "";
          $("sel-tipo-marcador").value = m.tipo;
          ed.marcadorEditando = m.id;
          edBotonMarcador(true);
          et.focus();
        }
      };
    });
  }

  /* El botón tiene que decir lo que va a hacer. Mientras se edita dice
   * «Guardar cambios»: antes decía «Poner aquí» también, y pulsarlo creaba
   * OTRO marcador en vez de guardar el que estabas editando. */
  function edBotonMarcador(editando) {
    var b = $("ed-pon-marcador");
    if (b) {
      b.textContent = T(editando ? "editor.guardarMarcador" : "editor.ponMarcador",
                        editando ? "Guardar cambios" : "Poner aquí");
    }
  }

  function edCancelarEdicionMarcador() {
    ed.marcadorEditando = null;
    var et = $("inp-marcador-etiqueta");
    var cm = $("inp-marcador-comentario");
    if (et) et.value = "";
    if (cm) cm.value = "";
    edBotonMarcador(false);
  }

  function edPonerMarcador() {
    var MK = MDS.motores.marcadores;
    var t = edTema();
    /* Sin tema o sin análisis no hay dónde colocar un marcador. Antes esto
     * era un `return` mudo: el botón parecía que no hacía nada y no se
     * explicaba por qué (§18: estados y errores). */
    if (!t || !t.analisis) {
      edAviso(el("editor.analizaPrimero"), true);
      return;
    }
    if (!t.marcadores) t.marcadores = MK.lista();
    var tipo = $("sel-tipo-marcador").value;
    var etiqueta = ($("inp-marcador-etiqueta").value || "").trim();
    var comentario = ($("inp-marcador-comentario") || { value: "" }).value
      .trim();
    var ctx = edContexto();

    /* Modo edición (doble clic en la lista): se cambia el marcador EXISTENTE,
     * nunca se crea otro. El tiempo no se toca aquí — mover un marcador es otra
     * decisión de interfaz y queda anotada en PENDIENTES; para ir a él ya
     * está el botón «Ir» de la lista. */
    if (ed.marcadorEditando) {
      var ex = MK.obtener(t.marcadores, ed.marcadorEditando);
      if (ex) {
        if (MK.TIPOS[tipo]) ex.tipo = tipo;
        ex.etiqueta = etiqueta.slice(0, 120);
        ex.comentario = comentario.slice(0, 2000);
        if (ex.color && MK.TIPOS[ex.tipo]) ex.color = MK.TIPOS[ex.tipo].color;
        MK.sincronizar(ex, ctx.reloj);
        edGuardar();
        edCancelarEdicionMarcador();
        pintarEditor();
        return;
      }
      /* El marcador ya no existe (borrado desde la lista): se sale del modo
       * edición en vez de dejar el botón atascado en «Guardar cambios». */
      ed.marcadorEditando = null;
    }

    var r = MK.crear({ t: ed.estado.cursor, tipo: tipo, etiqueta: etiqueta,
                       comentario: comentario },
                     ed.montaje ? ed.montaje.fuente.duracion : t.duracion);
    if (!r.ok) { edAviso(r.motivo, true); return; }
    MK.sincronizar(r.marcador, ctx.reloj);
    var res = MK.anadir(t.marcadores, r.marcador);
    if (!res.ok) { edAviso(res.motivo, true); return; }
    edGuardar();
    $("inp-marcador-etiqueta").value = "";
    $("inp-marcador-comentario").value = "";
    edBotonMarcador(false);
    pintarEditor();
  }

  function pintarListaSecciones() {
    var ul = $("lista-secciones");
    var sel = $("sel-tipo-seccion");
    var SE = MDS.motores.secciones;
    if (sel && !sel.options.length) {
      sel.innerHTML = Object.keys(SE.TIPOS).map(function (k) {
        return "<option value='" + k + "'>" +
          esc(CLAVE_TIPO_SECCION[k] ? T(CLAVE_TIPO_SECCION[k]) : SE.TIPOS[k].nombre) +
          "</option>";
      }).join("");
    }
    if (!ul) return;
    var lista = edContexto().secciones;
    if (!lista.length) {
      ul.className = "lista editor-mini";
      ul.innerHTML = "<li class='vacio' style='border:none'>" +
        esc(el("editor.sinSecciones", "Todavía no hay secciones")) + "</li>";
      return;
    }
    ul.className = "lista editor-mini";
    ul.innerHTML = lista.map(function (s) {
      return "<li data-sid='" + esc(s.id) + "'>" +
        "<span class='punto' style='background:" + esc(s.color) + "'></span>" +
        "<span class='cuándo'>" + s.ini.toFixed(1) + "–" + s.fin.toFixed(1) + "</span>" +
        "<span class='nombre'>" + esc(s.nombre) + "</span>" +
        "<span class='ayuda'>" +
        esc(CLAVE_TIPO_SECCION[s.tipo] ? T(CLAVE_TIPO_SECCION[s.tipo])
                                       : SE.TIPOS[s.tipo].nombre) + "</span>" +
        /* «Ir» como en los marcadores. Una sección que no se puede alcanzar
         * desde su propia lista obliga a buscar a ojo en la línea de tiempo
         * justo lo que la lista sirve para no tener que buscar. */
        "<button data-ir='" + esc(s.id) + "'>" + esc(el("editor.ir", "Ir")) +
        "</button>" +
        "<button data-sborrar='" + esc(s.id) + "' title='" +
        esc(T("editor.borrarSeccion", "Borrar esta sección")) + "' aria-label='" +
        esc(T("editor.borrarSeccion", "Borrar esta sección")) +
        "'>✕</button></li>";
    }).join("");
    ul.querySelectorAll("[data-ir]").forEach(function (b) {
      b.onclick = function () {
        var E = edMotor();
        var s = lista.filter(function (x) { return x.id === b.getAttribute("data-ir"); })[0];
        if (!E || !ed.estado || !s) return;
        E.moverCursor(ed.estado, s.ini, false);
        E.verCursor(ed.estado);
        pintarCanvas();
      };
    });
    ul.querySelectorAll("[data-sborrar]").forEach(function (b) {
      b.onclick = function () {
        var t = edTema();
        SE.quitar(t.secciones, b.getAttribute("data-sborrar"));
        edGuardar();
        pintarEditor();
      };
    });
  }

  function edPonerSeccion() {
    var SE = MDS.motores.secciones;
    var t = edTema();
    if (!t) return;
    if (!t.secciones) t.secciones = SE.lista();
    if (!ed.estado.seleccion) {
      edAviso(el("editor.seleccionaPrimero",
                 "Primero selecciona el tramo que es la sección"), true);
      return;
    }
    var r = SE.crear({
      tipo: $("sel-tipo-seccion").value,
      nombre: ($("inp-seccion-nombre").value || "").trim(),
      ini: ed.estado.seleccion.ini, fin: ed.estado.seleccion.fin
    }, ed.montaje ? ed.montaje.fuente.duracion : t.duracion);
    if (!r.ok) { edAviso(r.motivo, true); return; }
    SE.anadir(t.secciones, r.seccion);
    edGuardar();
    $("inp-seccion-nombre").value = "";
    pintarEditor();
  }

  function pintarListaVersiones() {
    var ul = $("lista-versiones");
    var sel = $("sel-comparar-a");
    if (!ul || !ed.versiones) return;
    var VS = MDS.motores.versiones;
    var activa = VS.activa(ed.versiones);
    ul.className = "lista editor-mini";
    ul.innerHTML = ed.versiones.versiones.map(function (v) {
      var est = MDS.motores.montaje.estado(v.montaje);
      return "<li data-vid='" + esc(v.id) + "'" +
        (v.id === ed.versiones.activa ? " class='activa'" : "") + ">" +
        "<span class='nombre'>" + esc(v.nombre) + "</span>" +
        "<span class='ayuda'>" + est.duracion.toFixed(1) + " s · " +
        est.fragmentos.length + " " + esc(el("editor.trozos", "trozos")) +
        (v.modo === "entrenamiento"
          ? " · " + esc(el("editor.entrenamiento", "entrenamiento")) : "") +
        "</span>" +
        (v.id === ed.versiones.activa ? "" :
          "<button data-vir='" + esc(v.id) + "'>" + esc(el("editor.ir", "Ir")) + "</button>") +
        "<button data-vborrar='" + esc(v.id) + "' title='" +
        esc(T("editor.borrarVersion", "Borrar esta versión")) + "' aria-label='" +
        esc(T("editor.borrarVersion", "Borrar esta versión")) +
        "'>✕</button></li>";
    }).join("");

    ul.querySelectorAll("[data-vir]").forEach(function (b) {
      b.onclick = function () {
        edCambiarVersion(b.getAttribute("data-vir"));
      };
    });
    ul.querySelectorAll("[data-vborrar]").forEach(function (b) {
      b.onclick = function () {
        if (!ed.versiones.versiones.length ||
            ed.versiones.versiones.length <= 1) {
          edAviso(el("editor.ultimaVersion",
                     "No se puede borrar: tiene que quedar al menos una"), true);
          return;
        }
        var VS2 = MDS.motores.versiones;
        VS2.quitar(ed.versiones, b.getAttribute("data-vborrar"));
        edGuardar();
        ed.versiones = null;
        edVersiones(edTema());
        pintarEditor();
      };
    });

    if (sel) {
      sel.innerHTML = ed.versiones.versiones.map(function (v) {
        return "<option value='" + esc(v.id) + "'>" + esc(v.nombre) + "</option>";
      }).join("");
      var act = ed.versiones.activa;
      sel.value = ed.versiones.versiones.some(function (v) { return v.id === act; })
        ? act : ed.versiones.versiones[0].id;
    }
  }

  function edCambiarVersion(idV) {
    var VS = MDS.motores.versiones;
    var r = VS.cambiar(ed.versiones, idV);
    if (!r.ok) { edAviso(r.motivo, true); return; }
    /* Al cambiar de versión, el editor pasa a ver ESA versión, con su montaje
     * y su duración. Es lo esperable: has pulsado «Ir». */
    ed.montaje = r.version.montaje;
    var t = edTema();
    if (t) t.montaje_editor = MDS.motores.montaje.serializar(ed.montaje);
    ed.estado = null;
    edGuardar();
    pintarEditor();
  }

  function edNuevaVersion() {
    var VS = MDS.motores.versiones;
    var nom = ($("inp-version-nombre").value || "").trim();
    var r = VS.anadir(ed.versiones, {
      nombre: nom || (el("editor.montaje") + " " + (ed.versiones.versiones.length + 1))
    });
    if (!r.ok) { edAviso(r.motivo, true); return; }
    /* Crear una versión nueva arranca con el montaje ACTUAL, no con el
     * original. Es lo que hace útil la función: «este montaje me gusta,
     * quiero seguir trabajando a partir de aquí». */
    r.version.montaje = MDS.motores.montaje.clonar(ed.montaje);
    $("inp-version-nombre").value = "";
    edGuardar();
    ed.versiones = null;
    edVersiones(edTema());
    pintarEditor();
    edAviso(el("editor.versionCreada",
               "Versión creada a partir de lo que había"), false);
  }

  function edComparar() {
    var VS = MDS.motores.versiones;
    var idB = $("sel-comparar-a").value;
    var idA = ed.versiones.activa;
    if (idA === idB) {
      edAviso(el("editor.mismaVersion",
                 "Esa es la versión que está activa: no hay nada que comparar"), true);
      return;
    }
    var r = VS.comparar(ed.versiones, idA, idB);
    var c = $("editor-comparacion");
    if (!r.ok) { if (c) c.innerHTML = "<p class='ayuda'>" + esc(r.motivo) + "</p>"; return; }
    if (r.iguales) {
      c.innerHTML = "<p class='ayuda'>" +
        esc(el("editor.versionesIguales", "Las dos versiones suenan igual")) + "</p>";
      return;
    }
    var h = "<p><strong>" + esc(r.versiones.a.nombre) + "</strong> → <strong>" +
      esc(r.versiones.b.nombre) + "</strong></p><ul class='lista'>";
    r.diferencias.forEach(function (d) {
      var texto;
      if (d.tipo === "duracion") texto = el("editor.difDuracion", "Duración") +
        ": " + d.a + " s → " + d.b + " s (" + (d.delta > 0 ? "+" : "") + d.delta + " s)";
      else if (d.tipo === "trozos") texto = el("editor.difTrozos", "Trozos") +
        ": " + d.a + " → " + d.b;
      else if (d.tipo === "cortes") texto = el("editor.difCortes", "Cortes") +
        ": " + d.a + " → " + d.b;
      else if (d.tipo === "posiciones") texto = el("editor.difPos", "Lugares distintos") +
        ": " + T("editor.difPosDet", { n: d.delta });
      else if (d.tipo === "operaciones") texto = el("editor.difOps", "Operaciones") +
        ": " + d.a + " → " + d.b;
      else if (d.tipo === "modo") texto = el("editor.difModo", "Modo") +
        ": " + d.a + " → " + d.b;
      else texto = d.tipo + ": " + d.a + " → " + d.b;
      h += "<li>" + esc(texto) + "</li>";
    });
    h += "</ul>";
    c.innerHTML = h;
  }

  /* ------------------------------------------------------------------
   * Ajuste de duración
   *
   * Busca, propone y ESPERA. Aplicar el plan es un botón aparte, y mientras
   * no se pulse, el montaje no se toca. Es lo que hace que sea una
   * previsualización de verdad y no un cambio disfrazado de propuesta.
   * ---------------------------------------------------------------- */
  function edBuscarCortes() {
    var AD = MDS.motores.ajusteDuracion;
    var c = $("editor-plan");
    var objetivo = edSegundos($("inp-duracion-objetivo").value);
    if (objetivo === null) {
      c.innerHTML = "<p class='aviso'>" +
        esc(el("editor.objetivoMalo", "La duración objetivo no se entiende")) +
        "</p>";
      return;
    }
    var est = MDS.motores.montaje.estado(ed.montaje);
    var t0 = (window.performance || Date).now();
    var plan = AD.planificar({
      reloj: edContexto().reloj,
      secciones: edContexto().secciones,
      marcadores: edContexto().marcadores,
      duracionActual: est.duracion,
      duracionObjetivo: objetivo,
      maxCortes: parseInt($("inp-max-cortes").value, 10) || 6,
      minimo: 2
    });
    var ms = (window.performance || Date).now() - t0;

    if (!plan.ok) {
      c.innerHTML = "<p class='aviso'>" + esc(plan.motivo) + "</p>";
      ed.planPendiente = null;
      return;
    }
    ed.planPendiente = plan;
    var h = "<p><strong>" + esc(el("editor.planResultado", "Plan encontrado")) +
      "</strong> " + esc(T("editor.planResumen", {
        n: plan.numeroCortes, c: plan.resultado,
        d: (plan.error >= 0 ? "+" : "") + plan.error,
        q: plan.calidad, ms: ms
      })) + "</p>";
    h += "<ol class='lista'>";
    plan.cortes.forEach(function (x) {
      h += "<li>" + x.ini.toFixed(2) + " → " + x.fin.toFixed(2) + " s (" +
        x.largo.toFixed(2) + " s)<br><span class='ayuda'>" +
        esc(x.razones.join(" · ")) + "</span></li>";
    });
    h += "</ol>";
    if (plan.avisos.length) {
      h += "<p class='aviso'>" + esc(plan.avisos.join(" ")) + "</p>";
    }
    h += "<div class='editor-panel-fila'><button type='button' id='ed-aplicar-plan' class='primario'>" +
      esc(el("editor.aplicarPlan", "Aplicar este plan al montaje")) + "</button>" +
      "<span class='ayuda'>" +
      esc(el("editor.noTocado", "El montaje no cambia hasta que pulses esto")) +
      "</span></div>";
    c.innerHTML = h;
    $("ed-aplicar-plan").onclick = edAplicarPlan;
  }

  function edAplicarPlan() {
    var AD = MDS.motores.ajusteDuracion;
    if (!ed.planPendiente) return;
    var ops = AD.planAMontaje(ed.planPendiente);
    if (!ops.ok) { edAviso(ops.motivo, true); return; }
    for (var i = 0; i < ops.operaciones.length; i++) {
      var r = MDS.motores.montaje.anadir(ed.montaje, ops.operaciones[i].tipo,
                                         ops.operaciones[i].datos);
      if (!r.ok) { edAviso(r.motivo, true); break; }
    }
    ed.planPendiente = null;
    edGuardar();
    edSincronizarEstado(ed.montaje, ed.estado);
    pintarEditor();
    edAviso(el("editor.planAplicado", "Plan aplicado. Se puede deshacer"), false);
  }

  /* "02:45" o "165" → 165. Aceptar las dos formas porque en un campo corto
   * escribir "165" es más rápido, y la que se ve en la regla es con dos puntos. */
  function edSegundos(texto) {
    var t = (texto || "").toString().trim();
    if (!t) return null;
    if (t.indexOf(":") >= 0) {
      var partes = t.split(":");
      var m = parseFloat(partes[0]);
      var s = parseFloat(partes[1]);
      if (!isFinite(m) || !isFinite(s)) return null;
      return m * 60 + s;
    }
    var v = parseFloat(t);
    return isFinite(v) && v > 0 ? v : null;
  }

  /* ===================================================================
   * Conectar
   * ================================================================= */

  function edConectar() {
    var E = edMotor();
    if (!E) return;
    if ($("ed-play").onclick) return;   /* ya conectado */

    function on(id, fn) {
      var b = $(id);
      if (!b) return;
      /* Los botones del editor están en pantalla ANTES de que haya un tema
       * cargado. Pulsar «Acercar» sin estado hacía `nivelZoom(null, …)` y
       * reventaba con «Cannot read properties of null (reading 'zoom')» en la
       * consola, sin decirle nada a nadie. Ahora se avisa con el mismo texto
       * que ya usaba el editor cuando faltaba el análisis (§18: estados y
       * errores). Los desplegables quedan FUERA: son los que cargan estado. */
      /* Un `<select>` se atiende con `change`, NO con `click`. Un clic abre la
       * lista de opciones pero no confirma ninguna elección, así que el
       * manejador ligado a `onclick` se disparaba al abrir el desplegable y
       * leía un valor que el usuario todavía no había elegido. Peor: desde
       * fuera (la Biblioteca, «Usar en el editor») solo se puede despachar
       * `change`, y ese `change` no llegaba a ninguna parte: el botón
       * seleccionaba el tema y acto seguido la pantalla lo reponía, sin decir
       * nada. Con `change` en los desplegables, las dos vías funcionan. */
      if (b.tagName === "SELECT") {
        b.onchange = function () { return fn.apply(this, arguments); };
        return;
      }
      b.onclick = function () {
        if (!ed.estado && id.indexOf("sel-") !== 0) {
          edAviso(el("editor.analizaPrimero"), true);
          return;
        }
        return fn.apply(this, arguments);
      };
    }

    on("ed-inicio", function () { E.alInicio(ed.estado); edIrA(0, true); });
    on("ed-final", function () { E.alFinal(ed.estado); edIrA(ed.estado.duracion, false); });
    on("ed-atras", function () { E.avanzar(ed.estado, -ED.pasoActual(ed.estado)); edIrA(ed.estado.cursor, true); });
    on("ed-alante", function () { E.avanzar(ed.estado, ED.pasoActual(ed.estado)); edIrA(ed.estado.cursor, true); });
    on("ed-play", edReproducir);
    on("ed-pausa", edPausar);
    on("ed-zoom-menos", function () { E.nivelZoom(ed.estado, -1); edIntentarCargarOnda(); pintarCanvas(); });
    on("ed-zoom-mas", function () { E.nivelZoom(ed.estado, 1); edIntentarCargarOnda(); pintarCanvas(); });
    on("ed-zoom-ajustar", function () {
      E.zoomAdaptativo(ed.estado, edAnchoCanvas());
      ed.descargarOnda = true;
      edIntentarCargarOnda();
      pintarCanvas();
    });
    /* ================================================================
       CANCIÓN DE MÚSICA -> EDITOR MUSICAL Y MULTIPISTA
       ================================================================
       Cargar una canción en la pestaña Música la deja disponible en las otras
       dos áreas, para no obligar a importarla otra vez en cada sitio.

       Decisiones que importan:

       · Se reutiliza el MISMO audio: se pide con `datosDeTema()`, que ya lo
         tiene en memoria o en IndexedDB. No se vuelve a descargar ni a
         analizar, así que cargar en Música no cuesta un segundo análisis.

       · No se duplica: cada pistaincorporada lleva marcado su `temaId`, y antes
         de añadir se mira si ya está. Así, repetir el evento (o volver a la
         pestaña y volver a elegir el mismo tema) no crea una segunda pista.

       · No se pisa el trabajo del usuario: solo se AÑADE. Si ya hay pistas,
         siguen ahí. Nunca se borra ni se vacía una sesión.

       · No se cambia de pestaña: el usuario se queda donde está y sigue
         trabajando. La sincronización es silenciosa salvo para decir cuántos
         sitios se han actualizado. */
    /* Añade la canción a Multipista. Va en su propia función porque
       `sincronizarCancion` la llama desde varios caminos, y con un `return`
       intermedio se quedaba sin ejecutarse nunca. */
    function anadirAMultipista(tema, resumen, buf) {
      var MP = MDS.multiplay;
      if (!MP || !MP.anyadirPista) return resumen;

      /* Multipista trabaja siempre sobre una sesión. Si no hay ninguna abierta
         se abre una, en lugar de no hacer nada: así la canción queda
         disponible allí, que es lo que se pidió. No se cambia de pestaña ni se
         roba el foco; si el usuario abre Multipista después, ya está dentro. */
      if (!MP.sesionActual && typeof MP.iniciarSesion === "function") {
        try { MP.iniciarSesion(T("multiplay.tituloDefault", "Mi sesión")); }
        catch (e) { /* si no se puede, se sigue solo con el Editor musical */ }
      }
      if (!MP.sesionActual) { resumen.multipista = T("app.noSep", "no se pudo"); return resumen; }

      var dup = (MP.sesionActual.pistas || []).filter(function (x) {
        return x && x.temaId === tema.id;
      })[0];
      if (dup) { resumen.multipista = "ya estaba"; return resumen; }

      var idP = MP.anyadirPista("", tema.nombre || T("multiplay.pieza", "Pieza"), tema.duracion || 0);
      var pista = idP ? (MP.sesionActual.pistas || []).filter(function (x) {
        return x && x.id === idP;
      })[0] : null;
      if (pista) {
        pista.temaId = tema.id;
        /* La pista tiene que llevar SU AUDIO. Antes se quedaba en un
           cascarón: se veía la pista en Multipista pero no tenía clip, no
           sonaba y al cargar el proyecto aparecía DUPLICADA al lado. El
           búfer ya está decodificado (lo usa el Editor musical), así que se
           reaprovecha: no se decodifica dos veces. */
        if (buf) {
          var idC = MP.anyadirClip(pista.id, "", tema.nombre || T("multiplay.pieza", "Pieza"),
                                  buf.duration, 0);
          if (idC) {
            var clip = (pista.clips || []).filter(function (c) { return c && c.id === idC; })[0];
            if (clip) {
              clip.buffer = buf;
              clip.fin = buf.duration;
              clip.largoOriginal = buf.duration;
            }
          }
        }
        resumen.multipista = T("app.anadida", "añadida");
      }
      else resumen.multipista = T("app.noSep", "no se pudo");
      return resumen;
    }

    function sincronizarCancion(tema) {
      if (!tema || !tema.id) return Promise.resolve(null);
      var p = MDS.proyecto.actual;

      return datosDeTema(tema).then(function (bytes) {
        var resumen = { tema: tema.nombre, editor: null, multipista: null };
        /* El búfer decodificado se guarda AQUÍ, en el ámbito de la cadena,
           porque el paso de Multipista va en un `.then` posterior y no puede
           recibirlo por parámetro: si se nombra ahí una variable que solo
           existe en el `.then` interior, salta un ReferenceError que el
           `.catch` del final se traga y la canción nunca llega a Multipista. */
        var bufSync = null;

        /* --- Editor musical --- */
        var EM = window.MDS.editorMusicalUI;
        if (EM && EM.anadirBufferAEditor) {
          var yaEsta = Object.keys(EM.state.audios || {}).map(function (k) {
            return EM.state.audios[k];
          }).filter(function (a) { return a && a.temaId === tema.id; })[0];
          if (yaEsta) {
            resumen.editor = "ya estaba";
          } else {
            /* El Editor musical trabaja con AudioBuffer, no con bytes: se
             * decodifica una vez y se le pasa el búfer, que es exactamente lo
             * mismo que hace cuando importas un archivo con el selector.
             *
             * El contexto se pide aquí y no se guarda: el Editor musical tiene
             * el suyo, y crear otro solo para esto dejaría un AudioContext
             * abierto en el navegador, que Safari penaliza. */
              var ACx = window.AudioContext || window.webkitAudioContext;
            if (!ACx) {
              resumen.editor = T("app.noSep", "no se pudo");
            } else {
              var ctx = new ACx();
              /* OJO: aquí NO se devuelve nada hasta haber pasado por
                 Multipista. Con un `return` intermedio se saltaba el bloque de
                 Multipista entero, y la canción llegaba al Editor musical pero
                 nunca a Multipista. */
              return ctx.decodeAudioData(bytes.slice(0)).then(function (buf) {
                bufSync = buf;
                return EM.anadirBufferAEditor(buf, tema.nombre || "Pista", "musica").then(function (pista) {
                  if (pista) pista.temaId = tema.id;
                  var audios = EM.state.audios || {};
                  Object.keys(audios).forEach(function (k) {
                    if (audios[k] && audios[k].buffer === buf) audios[k].temaId = tema.id;
                  });
                  resumen.editor = T("app.anadida", "añadida");
                });
              }).catch(function () { resumen.editor = T("app.noSep", "no se pudo"); })
                .then(function () {
                  /* Se cierra en cuanto ha decodificado: un AudioContext abierto
                     sin usar se queda ocupando memoria, y Safari avisa de ello. */
                  try { if (ctx && ctx.state !== "closed" && ctx.close) ctx.close(); } catch (e2) {}
                  return anadirAMultipista(tema, resumen, bufSync);
                });
            }
            return anadirAMultipista(tema, resumen);
          }

        }

        /* Aviso solo si el proyecto existe: sin proyecto es una acción normal
           del editor, no un hecho que deba anunciarse en un sitio que puede no
           existir. Y nunca es un error. */
        if (p && $("estado-analisis")) {
          var donde = [];
          if (resumen.editor === T("app.anadida", "añadida")) donde.push(T("musica.sincroEditor", "Editor musical"));
          if (resumen.multipista === T("app.anadida", "añadida")) donde.push(T("musica.sincroMultipista", "Multipista"));
          if (donde.length) {
            $("estado-analisis").textContent = T("musica.sincronizada", {
              t: tema.nombre || "", d: donde.join(" y ")
            }, "«{t}» disponible también en {d}.");
          }
        }
        return resumen;
      }).catch(function () { return null; });
    }

    on("sel-tema-editor", function () {
      /* Cambiar de tema para TODO: el audio, el cursor y el render. Si no, se
       * oye la música del tema anterior mientras se ve la del nuevo. */
      edPausar();
      ed.temaId = $("sel-tema-editor").value;
      ed.estado = null;
      ed.cacheOnda = null;
      ed.resumenOnda = null;
      ed.bufferOnda = null;
      edVaciarRender();
      edIntentarCargarOnda();
      pintarEditor();

      /* La misma canción, disponible en Editor musical y Multipista. Se hace
         DESPUÉS de pintar el editor de Música para no retrasarlo, y no cambia
         de pestaña ni toca lo que ya esté montado en los otros dos editores. */
      var pp = MDS.proyecto.actual;
      var tsel = pp && pp.musica.temas.filter(function (t) { return t.id === ed.temaId; })[0];
      if (tsel) sincronizarCancion(tsel);
    });
    on("sel-anclaje", function () {
      E.setAnclaje(ed.estado, $("sel-anclaje").value);
      pintarCanvas();
    });
    on("ed-pon-marcador", edPonerMarcador);
    /* Escape sale del modo edición sin guardar, en los dos campos. */
    ["inp-marcador-etiqueta", "inp-marcador-comentario"].forEach(function (id) {
      var campo = $(id);
      if (!campo) return;
      campo.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape" || !ed.marcadorEditando) return;
        edCancelarEdicionMarcador();
      });
    });
    on("ed-pon-seccion", edPonerSeccion);
    on("ed-nueva-version", edNuevaVersion);
    on("ed-comparar", edComparar);
    on("ed-buscar-cortes", edBuscarCortes);
    on("ed-exportar-mp3", function () { exportarMontaje("mp3"); });
    on("ed-exportar-wav", function () { exportarMontaje("wav"); });

    $("editor-edicion").querySelectorAll("[data-ed]").forEach(function (b) {
      b.onclick = function () { edAccion(b.getAttribute("data-ed")); };
    });

    edConectarCanvas();

    /* Atajos de teclado. Solo funcionan cuando el cursor no está en un campo
     * de texto: escribir «3» en el nombre de un marcador no debe cortar nada. */
    document.addEventListener("keydown", edTecla);
  }

  function edConectarCanvas() {
    var c = $("editor-canvas");
    var E = edMotor();
    if (!c || c.dataset.conectado) return;
    c.dataset.conectado = "1";

    function tDeEvento(ev) {
      var r = c.getBoundingClientRect();
      var x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      return E.pxATiempo(ed.estado, x);
    }

    function abajo(ev) {
      /* Sin estado no hay línea de tiempo: se ignora el clic. Antes reventaba
       * con «Cannot read properties of null (reading 'zoom')» al tocar el
       * canvas con el editor todavía vacío. */
      if (!ed.estado) return;
      ev.preventDefault();
      var t = tDeEvento(ev);
      ed.arrastrando = true;
      /* AQUÍ es donde manda el anclaje: es el gesto de «pongo el cursor aquí».
       * En «ir a un marcador» o «ir a una sección» el sitio es exacto y no se
       * ancla, que es justo lo contrario: anclarlos los sacaría del sitio.
       *
       * Antes el anclaje no se aplicaba en NINGÚN sitio, con lo que el
       * desplegable era un adorno y el recuadro de al lado salía siempre
       * vacío. El modo por defecto sigue siendo «libre», así que para quien
       * no lo cambia nada se mueve. */
      var r = E.anclar(ed.estado, t, edContexto());
      ed.estado.anclado = r;
      ed.arrastreDesde = r.t;
      E.seleccionar(ed.estado, ed.arrastreDesde, ed.arrastreDesde);
      pintarCanvas();
    }

    function mueve(ev) {
      if (!ed.arrastrando || !ed.estado) return;
      ev.preventDefault();
      var t = tDeEvento(ev);
      /* El otro extremo también se ancla: una selección con un extremo
       * suelto y otro anclado no es una selección, es un error de dedo. */
      E.seleccionar(ed.estado, ed.arrastreDesde,
                    E.anclar(ed.estado, t, edContexto()).t);
      pintarCanvas();
    }

    function arriba(ev) {
      if (!ed.arrastrando || !ed.estado) return;
      ev.preventDefault();
      ed.arrastrando = false;
      /* Un clic suelto deja el CURSOR donde se ha soltado, no una selección de
       * un milisegundo.
       *
       * El comentario decía esto desde siempre, pero el código no lo hacía:
       * `seleccionar(estado, t, t)` con inicio y final iguales pone la
       * selección a null y sale, SIN mover el cursor. Así que hacer clic en la
       * forma de onda no movía nada: hacía falta arrastrar para mover el
       * cursor, y un arrastre de un píxel tampoco lo movía. */
      var sel = ed.estado.seleccion;
      if (!sel || sel.largo < 0.02) {
        E.limpiarSeleccion(ed.estado);
        E.moverCursor(ed.estado, ed.arrastreDesde, false);
        E.verCursor(ed.estado);
      }
      /* Al tocar el canvas, el audio PARA y el cursor se queda donde se ha
       * soltado. Antes el bucle de reproducción seguía corriendo y en el
       * siguiente frame volvía a escribir el cursor: hacer clic era
       * imposible mientras sonaba. */
      edPausar();
    }

    c.addEventListener("mousedown", abajo);
    c.addEventListener("touchstart", abajo, { passive: false });
    window.addEventListener("mousemove", mueve);
    window.addEventListener("touchmove", mueve, { passive: false });
    window.addEventListener("mouseup", arriba);
    window.addEventListener("touchend", arriba);

    /* Rueda del ratón sobre la línea de tiempo: desplazar, y con Ctrl o ⌘
     * hacer zoom EN EL PUNTO EXACTO donde está el puntero.
     *
     * Sin esto había que ir a los botones para todo, y el zoom de botón
     * siempre se hacía «desde el principio de la ventana», que es lo que
     * hace que ampliar parezca un salto. `passive: false` hace falta para
     * poder cancelar el scroll de la página mientras se rueda encima. */
    function rueda(ev) {
      if (!ed.estado) return;
      ev.preventDefault();
      var r = c.getBoundingClientRect();
      var x = ev.clientX - r.left;
      if (ev.ctrlKey || ev.metaKey) {
        var tAntes = E.pxATiempo(ed.estado, x);
        E.multiplicarZoom(ed.estado, ev.deltaY < 0 ? 1.25 : 0.8);
        /* El mismo instante de la onda sigue bajo el ratón */
        var tDesp = tAntes - x / ed.estado.zoom;
        var maxD = Math.max(0, ed.estado.duracion -
                                ed.estado.ancho / ed.estado.zoom);
        ed.estado.desplazamiento = Math.max(0, Math.min(maxD, tDesp));
      } else {
        E.desplazar(ed.estado, (ev.deltaX || ev.deltaY) / ed.estado.zoom);
      }
      pintarCanvas();
    }
    c.addEventListener("wheel", rueda, { passive: false });

    /* Soltar ARCHIVOS encima de la línea de tiempo: entran como temas del
     * proyecto, que es exactamente lo que hace el botón «Añadir archivos»
     * (mismo camino, mismo aviso, mismo guardado). No tocan el montaje que
     * ya haya: añadir música y editar la línea de tiempo son cosas
     * distintas, y mezclarlas era la manera más corta de perder trabajo. */
    function arrastreSobre(ev) {
      if (!ev.dataTransfer) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = "copy";
    }
    function soltar(ev) {
      if (!ev.dataTransfer) return;
      /* Se acepta el drop SIEMPRE, tenga o no el editor encendido. Antes se
       * exigía `ed.estado`, que solo existe cuando ya hay un tema analizado, y
       * el caso de partida —arrastrar el primer archivo para empezar a
       * trabajar— era justo el que se ignoraba. Y como el `preventDefault()`
       * estaba después de esa condición, el navegador se quedaba con la
       * acción de por defecto: abrir el archivo y dejar la aplicación. Ahora
       * los archivos sueltos entran por el MISMO camino que «Añadir archivos»,
       * que es el que ya sabe guardarlos, medirlos y avisar de lo que falte. */
      ev.preventDefault();
      var archivos = ev.dataTransfer.files;
      if (!archivos || !archivos.length) return;
      añadirArchivos(archivos);
    }
    c.addEventListener("dragover", arrastreSobre);
    c.addEventListener("drop", soltar);
  }

  /* El paso de avance tiene que adaptarse al zoom: en la vista de la canción
   * entera, un paso de 1 s son 5 píxeles y no se ve nada. */
  ED.pasoActual = function (e) {
    var px = e.zoom;
    if (px >= 40) return 0.1;
    if (px >= 8) return 1;
    if (px >= 2) return 5;
    return 10;
  };

  function edAccion(que) {
    var E = edMotor();
    /* Sin tema cargado no hay operación posible. Los botones salen
     * desactivados mientras hay estado, pero si NO lo hay se quedan en su
     * valor de fábrica y pulsarlos leía `ed.estado.cursor` («silencio») o
     * `tro.indice` sobre un trozo inexistente, es decir: otra vez la misma
     * excepción muda en consola. */
    if (!ed.estado || !ed.montaje) {
      edAviso(el("editor.analizaPrimero"), true);
      return;
    }
    var sel = ed.estado && ed.estado.seleccion;
    var tro = edTrozoSeleccionado();
    /* Las operaciones que necesitan una selección no se pueden hacer sin ella.
     * Los botones se deshabilitan, así que por la interfaz no pasa; pero una
     * operación incompleta no debe ser un «Cannot read properties of null». */
    var NECESITA_SELECCION = { cortar: 1, "eliminar": 1, duplicar: 1, fadein: 1,
                               fadeout: 1, cruce: 1, repetir: 1, volumen: 1 };
    if (NECESITA_SELECCION[que] && !sel) {
      edAviso(el("editor.seleccionaTrozo",
                 "Primero selecciona el tramo que quieras modificar"), true);
      return;
    }
    switch (que) {
      case "cortar":
        edOperar("cortar", { t0: sel.ini, t1: sel.fin });
        E.limpiarSeleccion(ed.estado);
        break;
      case "eliminar":
        edOperar("eliminar", { t0: sel.ini, t1: sel.fin });
        E.limpiarSeleccion(ed.estado);
        break;
      case "silencio":
        edOperar("silencio", { en: sel ? sel.fin : ed.estado.cursor, duracion: 2 });
        break;
      case "duplicar":
        edOperar("duplicar", { indice: tro.indice, destino: tro.indice + 1 });
        break;
      case "mover-der": case "mover-izq":
        edOperar("mover", { desde: tro.indice,
                            a: tro.indice + (que === "mover-der" ? 1 : -1) });
        break;
      case "unir":
        edOperar("unir", { indice: tro.indice });
        break;
      case "fadein": case "fadeout":
        edOperar("fade", { indice: tro.indice,
                           tipo: que === "fadein" ? "in" : "out",
                           duracion: Math.min(1, tro.trozo.dur * 0.25) });
        break;
      case "cruce":
        edOperar("cruce", { indice: tro.indice, duracion: 1 });
        break;
      case "repetir":
        edOperar("repetir", { indice: tro.indice, veces: 2 });
        break;
      case "volumen":
        edOperar("volumen", { indice: tro.indice,
                              volumen: Math.max(0, tro.trozo.vol - 0.15) });
        break;
      case "deshacer":
        edOperar2("deshacer");
        break;
      case "rehacer":
        edOperar2("rehacer");
        break;
    }
  }

  function edOperar2(que) {
    var M = MDS.motores.montaje;
    edPausar();
    var r = que === "deshacer" ? M.deshacer(ed.montaje) : M.rehacer(ed.montaje);
    if (!r.ok) { edAviso(r.motivo, true); return; }
    edVaciarRender();
    edGuardar();
    edSincronizarEstado(ed.montaje, ed.estado);
    edIntentarCargarOnda();
    pintarEditor();
  }

  function edTecla(ev) {
    var E = edMotor();
    if (!E || !ed.estado) return;
    var et = ev.target;
    var enCampo = et && (et.tagName === "INPUT" || et.tagName === "TEXTAREA" ||
                        et.tagName === "SELECT" || et.isContentEditable);
    if (enCampo) return;
    var ctrl = ev.ctrlKey || ev.metaKey;
    if (ctrl && (ev.key === "z" || ev.key === "Z")) {
      ev.preventDefault();
      edAccerionSegura(que());
      return;
    }
    function que() { return ev.shiftKey ? "rehacer" : "deshacer"; }

    var paso = ED.pasoActual(ed.estado);
    switch (ev.key) {
      case " ":
        ev.preventDefault();
        if (ed.estado.sonando) edPausar(); else edReproducir();
        break;
      case "ArrowLeft":
      case "ArrowRight":
        /* Las dos flechas en un solo caso, porque lo único que cambia es el
         * signo: tenerlas separadas era el motivo de que una y otra no
         * hicieran lo mismo.
         *
         *   flecha      →  mueve el cursor un paso
         *   Ctrl+flecha →  un paso grande (×10), para recorrer
         *   Shift+flecha → ALARGA la selección hasta donde llega el cursor,
         *                   que era la única forma de seleccionar con teclado
         *                   y no existía: sin esto, seleccionar exigía ratón. */
        ev.preventDefault();
        var dir = ev.key === "ArrowRight" ? 1 : -1;
        var base = ed.estado.cursor;
        E.avanzar(ed.estado, dir * paso * (ctrl ? 10 : 1));
        if (ev.shiftKey) {
          E.seleccionar(ed.estado,
                        ed.estado.seleccion ? ed.estado.seleccion.ini : base,
                        ed.estado.cursor);
        }
        /* Y el cursor se queda a la vista: antes, con zoom alto, las flechas
         * podían mandarlo fuera de pantalla sin que nada lo dijera. */
        E.verCursor(ed.estado);
        pintarCanvas();
        break;
      case "Home":
        ev.preventDefault(); E.alInicio(ed.estado); E.verCursor(ed.estado);
        pintarCanvas();
        break;
      case "End":
        ev.preventDefault(); E.alFinal(ed.estado); E.verCursor(ed.estado);
        pintarCanvas();
        break;
      case "+": case "=":
        ev.preventDefault(); E.nivelZoom(ed.estado, 1); pintarCanvas();
        break;
      case "-":
        ev.preventDefault(); E.nivelZoom(ed.estado, -1); pintarCanvas();
        break;
      case "Delete": case "Backspace":
        if (ed.estado.seleccion) {
          ev.preventDefault();
          edAccion("eliminar");
        }
        break;
    }
  }

  function edAccerionSegura(que) {
    try { edAccion(que); } catch (e) { edAviso(String(e.message || e), true); }
  }

  /* La forma de onda.
   *
   * Se pide una sola vez por tema y por zoom, y de ahí en adelante sale de la
   * caché. Cargar el audio entero en memoria por cada movimiento del cursor es
   * lo que hace que un editor vaya lento.
   *
   * Hay DOS tiempos distintos y no se pueden mezclar:
   *
   *   - el resumen del ORIGINAL, en tiempo del original;
   *   - el resumen que se DIBUJA, en tiempo del MONTAJE.
   *
   * El canvas mide en tiempo del montaje (las piezas del corte están ahí, y el
   * cursor también), así que dibujar directamente el resumen del original
   * mostraría la música equivocada en cuanto hubiera un corte: con un corte en
   * el segundo 30, la onda seguiría mostrando lo que hay después del 30 donde
   * en realidad suena lo de antes. Por eso hay dos pasos: `resumenConCache` da
   * el del original, y `montaje_audio.resumenOnda()` lo REMAPEA al montaje.
   *
   * Antes esto no se llamaba nunca: `ed.bufferOnda` se declaraba y se leía, y
   * no se asignaba en ningún sitio. La pantalla decía «la forma de onda aparece
   * al reproducir», y eso no era cierto: no aparecía ni al reproducir ni
   * nunca. */
  function edIntentarCargarOnda() {
    var t = edTema();
    var REP = MDS.motores.reproductor;
    if (!t || !ed.estado) return;
    if (!ed.cacheOnda) ed.cacheOnda = MDS.motores.forma_onda.crearCache();

    var buf = ed.bufferOnda;
    if (!buf) {
      /* Se pide el audio al reproductor. Solo se decodifica una vez por tema
       * (su propia caché), así que insistir no cuesta nada. */
      if (!REP || !REP.bufferDeTema) return;
      REP.bufferDeTema(t).then(function (b) {
        /* Se comprueba que el tema sigue siendo el mismo: el usuario puede
         * haber cambiado de música mientras decodificaba. */
        if (edTema() !== t || !ed.estado) return;
        ed.bufferOnda = b;
        edCalcularOnda();
        pintarCanvas();
      }).catch(function () {
        /* Sin audio no hay onda. No es un error: el editor funciona igual. */
        ed.bufferOnda = null;
      });
      return;
    }
    edCalcularOnda();
  }

  /* Remapea el resumen del original al del montaje, al ancho que se está
   * viendo ahora. */
  function edCalcularOnda() {
    if (!ed.estado || !ed.bufferOnda || !ed.cacheOnda) return;
    var cols = Math.max(FRANJA_MIN, Math.round(edAnchoCanvas()));
    var t0 = (window.performance || Date).now();
    var resumenOrig = MDS.motores.forma_onda.resumenConCache(
      ed.cacheOnda, ed.bufferOnda, cols);
    var MA = MDS.motores.montaje_audio;
    if (MA && ed.montaje) {
      ed.resumenOnda = MA.resumenOnda(MA.plan(ed.montaje), resumenOrig, cols);
    } else {
      /* Sin montaje (debería ser raro) se dibuja el original tal cual. */
      ed.resumenOnda = resumenOrig;
    }
    ed.msOnda = (window.performance || Date).now() - t0;
  }

  var FRANJA_MIN = 64;

  function pintarRelojMusical() {
    var cont = $("reloj-musical");
    if (!cont || !MDS.motores.reloj) return;
    var p = MDS.proyecto.actual;
    var temas = (p && p.musica && p.musica.temas) || [];
    var conDatos = temas.filter(function (t) { return !!t.analisis; });
    if (!conDatos.length) {
      cont.innerHTML = "<p class='ayuda'>" +
        T("analisis.relojVacio",
          "Analiza un tema para ver su reloj musical.") + "</p>";
      return;
    }

    var h = "";
    conDatos.forEach(function (t) {
      var r = relojDe(t);
      if (!r) return;
      var fiable = MDS.motores.reloj.esFiable(r);

      h += '<details class="bloque-desplegable reloj-tema" data-tid="' +
        esc(t.id) + '"' + (conDatos.length === 1 ? " open" : "") +
        "><summary><span class='tarjeta-titulo'>" + esc(t.nombre) +
        "</span><span class='tarjeta-sub'>" +
        (r.tempo.valor !== null
          ? esc(String(r.tempo.valor)) + " BPM · " +
            esc(r.compas.valor || "—")
          : esc(T("analisis.sinTempo", "sin pulso"))) +
        " · " + esc(ORIGEN_TXT(r.tempo.origen)) +
        (fiable ? "" : " · " +
          esc(T("analisis.noFiable",
              "Hay que confirmarlo a mano antes de fiarse"))) +
        "</span></summary><div class='dentro'>";

      /* ---- valor, origen yfiabilidad ---- */
      h += "<div class='reloj-cifras'>" +
        "<div><b>" + (r.tempo.valor !== null ? esc(String(r.tempo.valor))
          : "—") + "</b><span>" +
        esc(T("analisis.lblTempo", "Tempo")) + "</span></div>" +
        "<div><b>" + esc(r.compas.valor || "—") + "</b><span>" +
        esc(T("analisis.lblCompas", "Compás")) + "</span></div>" +
        "<div><b>" + esc(ORIGEN_TXT(r.tempo.origen)) + "</b><span>" +
        esc(T("analisis.lblOrigen", "Origen")) + "</span></div>" +
        "<div><b>" + r.segmentos.length + "</b><span>" +
        esc(T("analisis.lblSegmentos", "segmentos")) + "</span></div>" +
        "</div>";

      /* ---- ambigüedad de octava: lo importante, arriba del todo ---- */
      if (r.tempo.ambiguedad && !r.tempo.ambiguedad.resuelta_por) {
        h += "<p class='aviso'><strong>" +
          esc(T("analisis.tempoDudoso",
                "Este tempo es dudoso:")) + "</strong> " +
          esc(T("analisis.tempoDudosoNota",
                "puede estar a la mitad o al doble. Elige el bueno.")) +
          "</p><div class='reloj-candidatos'>";
        (r.tempo.ambiguedad.candidatos || []).forEach(function (c) {
          h += "<button type='button' class='chip' data-reloj-tempo='" +
            esc(String(c.bpm)) + "' data-tid='" + esc(t.id) + "'>" +
            esc(String(c.bpm)) + " BPM <span class='ayuda'>" +
            esc(c.relacion) + "</span> (" +
            Math.round((c.soporte || 0) * 100) + "%)</button>";
        });
        h += "</div>";
      }

      /* ---- resolución del detector ---- */
      if (r.resolucion_bpm) {
        h += "<p class='ayuda'>" +
          esc(T("analisis.resolucion",
                "La rejilla solo puede afinar hasta")) + " ±" +
          esc(String(r.resolucion_bpm)) + " " +
          esc(T("analisis.resolucionNota",
                "BPM de error por la resolución de la envolvente.")) +
          "</p>";
      }

      /* ---- BPM manual ---- */
      h += "<p><strong>" + esc(T("analisis.bpmAuto",
          "BPM automático")) + ":</strong> " +
        (r.tempo.valor !== null
          ? esc(String(r.tempo.valor)) + " (" +
            Math.round(r.tempo.confianza * 100) + " %)"
          : esc(T("analisis.sinTempo", "sin pulso"))) + "</p>";
      h += "<div class='reloj-manual'>" +
        "<label for='reloj-bpm-" + esc(t.id) + "'>" +
        esc(T("analisis.fijarManual", "Fijar a mano")) + " (BPM)</label> " +
        "<input type='number' id='reloj-bpm-" + esc(t.id) +
        "' class='reloj-input' min='40' max='240' step='0.1' " +
        "value='" + (r.tempo.valor !== null ? esc(String(r.tempo.valor)) : "") +
        "'> " +
        "<button type='button' class='primario' data-reloj-fijar='" +
        esc(t.id) + "'>" + esc(T("analisis.accion", "Fijar")) +
        "</button> " +
        "<button type='button' data-reloj-auto='" + esc(t.id) + "'>" +
        esc(T("analisis.volverAuto", "Volver al automático")) +
        "</button></div>";

      /* ---- avisos ---- */
      if (!r.avisos.length) {
        h += "<p class='ayuda'>" +
          esc(T("analisis.sinAvisos", "Sin avisos")) + "</p>";
      } else {
        h += "<p><strong>" + esc(T("analisis.lblAvisos",
            "Avisos")) + ":</strong></p><ul class='lista'>";
        r.avisos.forEach(function (a) {
          h += "<li>" + esc(AVISO_TXT(a.codigo)) +
            (a.detectados && a.detectados.length
              ? " <span class='ayuda'>(" +
                a.detectados.map(function (x) { return x; }).join(", ") +
                ")</span>" : "") + "</li>";
        });
        h += "</ul>";
      }
      h += "</div></details>";
    });

    cont.innerHTML = h;
    conectarReloj();
  }

  /* Aplicar un BPM escrito a mano. El reloj es quien decide si eso es «manual»
   * o «corregido», y quien recalcula la rejilla y las marcas. Aquí solo se le
   * pasa el número. */
  function aplicarTempoManual(tid, valor) {
    var p = MDS.proyecto.actual;
    var t = ((p && p.musica && p.musica.temas) || []).filter(function (x) {
      return x.id === tid;
    })[0];
    if (!t) return;
    var r = relojDe(t);
    if (!r) return;
    MDS.motores.reloj.fijarTempo(r, valor);
    /* El análisis guarda una copia del BPM que devuelve el motor. Si no se
     * actualiza, la tabla de arriba seguiría enseñando el valor antiguo y
     * mandaría el que ya está corregido. */
    if (t.analisis && t.analisis.bpm) {
      /* El valor del detector se guarda ANTES de sobrescribirlo, solo la
       * primera vez. Antes se guardaba en «volver al automático», cuando el
       * valor ya estaba cambiado, así que se guardaba el corregido y el botón
       * no podía volver a ningún sitio: era un no-op silencioso. */
      if (t.analisis.bpm.automatico_guardado === undefined ||
          t.analisis.bpm.automatico_guardado === null) {
        t.analisis.bpm.automatico_guardado = t.analisis.bpm.valor;
      }
      t.analisis.bpm.valor = r.tempo.valor;
      t.analisis.bpm.estado = r.tempo.origen === "automatico"
        ? "estimado" : r.tempo.origen;
      t.analisis.bpm.ambiguedad = r.tempo.ambiguedad;
    }
    guardarLocal();
    pintarRelojMusical();
    pintarAnalisis();
    var caja = document.getElementById("reloj-musical");
    if (caja) {
      caja.insertAdjacentHTML("afterbegin",
        '<p class="ayuda">' +
        esc(T("analisis.relojGuardado",
              "Tempo guardado. El resto de la app ya lo ve.")) + "</p>");
    }
  }

  /* Volver al valor que propuso el detector, deshaciendo la corrección. Se
   * guarda aparte porque el valor del motor se sobrescribe al corregir, y sin
   * copia no habría forma de volver. */
  function volverAlAutomatico(tid) {
    var p = MDS.proyecto.actual;
    var t = ((p && p.musica && p.musica.temas) || []).filter(function (x) {
      return x.id === tid;
    })[0];
    if (!t || !t.analisis || !t.analisis.bpm) return;
    var b = t.analisis.bpm;
    /* Si nunca se guardó (no se ha corregido nada), no hay nada a lo que
     * volver: el valor actual ES el del detector. */
    if (b.automatico_guardado === undefined ||
        b.automatico_guardado === null) {
      return;
    }
    var r = relojDe(t);
    if (!r) return;
    /* `restaurarAutomatico` decide si el valor vuelve a ser del detector y, si
     * es así, devuelve el origen a «automático». Si no coincide, no toca nada.
     * Se avisa en vez de cambiar el número a la fuerza. */
    if (!MDS.motores.reloj.restaurarAutomatico(r, b.automatico_guardado)) {
      return;
    }
    b.valor = r.tempo.valor;
    b.estado = "estimado";
    b.ambiguedad = r.tempo.ambiguedad;
    guardarLocal();
    pintarRelojMusical();
    pintarAnalisis();
  }

  function conectarReloj() {
    var cont = $("reloj-musical");
    if (!cont) return;
    cont.querySelectorAll("[data-reloj-fijar]").forEach(function (b) {
      b.onclick = function () {
        var tid = b.getAttribute("data-reloj-fijar");
        var inp = document.getElementById("reloj-bpm-" + tid);
        if (!inp) return;
        var v = parseFloat(inp.value);
        if (!isFinite(v)) return;
        aplicarTempoManual(tid, v);
      };
    });
    cont.querySelectorAll("[data-reloj-auto]").forEach(function (b) {
      b.onclick = function () {
        volverAlAutomatico(b.getAttribute("data-reloj-auto"));
      };
    });
    cont.querySelectorAll("[data-reloj-tempo]").forEach(function (b) {
      b.onclick = function () {
        aplicarTempoManual(b.getAttribute("data-tid"),
          parseFloat(b.getAttribute("data-reloj-tempo")));
      };
    });
  }

  function pintarTimeline() {
    
    var p = MDS.proyecto.actual;
    if (!p) return;

    var svg = $("tl-svg");
    var contenedor = $("tl-main");
    if (!svg || !contenedor) return;

    var estadoTL = window._estadoTimeline || {
      zoom: 1,
      panX: 0,
      verSecciones: true,
      verEnergia: true,
      verMarcadores: true,
      verElementos: true,
      arrastrando: null,
      arrastrandoRegla: false,
      cursorPos: 0
    };
    window._estadoTimeline = estadoTL;

    var chkSec = $("chk-tl-secciones");
    var chkEner = $("chk-tl-energia");
    var chkMarc = $("chk-tl-marcadores");
    var chkElem = $("chk-tl-elementos");
    var zoomInput = $("tl-zoom");
    if (chkSec) estadoTL.verSecciones = chkSec.checked;
    if (chkEner) estadoTL.verEnergia = chkEner.checked;
    if (chkMarc) estadoTL.verMarcadores = chkMarc.checked;
    if (chkElem) estadoTL.verElementos = chkElem.checked;
    if (zoomInput) {
      var z = parseFloat(zoomInput.value);
      if (!isNaN(z) && z > 0) estadoTL.zoom = z;
      var zv = $("tl-zoom-val");
      if (zv) zv.textContent = Math.round(estadoTL.zoom * 100) + "%";
    }

    var dur = MDS.motores.composicion.duracion(p.composicion);
    if (!dur || dur <= 0) dur = 120;

    var pxPorSeg = estadoTL.zoom * 100;
    var anchoTotal = dur * pxPorSeg;
    var anchoVisible = contenedor.clientWidth || 800;

    svg.style.width = Math.max(anchoTotal + 200, anchoVisible) + "px";
    svg.style.height = "100%";
    svg.setAttribute("viewBox", "0 0 " + (anchoTotal + 200) + " 280");

    var margenIzq = 100;
    var yRegla = 28;
    var ySecciones = 60;
    var yEnergia = 180;
    var yMarcadores = 220;
    var yElementos = 240;
    var altoTotal = 280;

    function segAPx(t) {
      return margenIzq + t * pxPorSeg + estadoTL.panX;
    }

    var svgNS = "http://www.w3.org/2000/svg";
    function crear(tag, attrs) {
      var el = document.createElementNS(svgNS, tag);
      for (var k in attrs) el.setAttribute(k, attrs[k]);
      return el;
    }

    var fragments = [];

    // 1. REGLA DE TIEMPO
    var numTicks = Math.ceil(dur);
    var tickMajor = 10;
    var rulerGroup = document.createElementNS(svgNS, "g");
    rulerGroup.setAttribute("class", "timeline-ruler-group");
    for (var i = 0; i <= numTicks; i++) {
      var x = segAPx(i);
      var isMajor = i % tickMajor === 0;
      var tick = document.createElementNS(svgNS, "line");
      tick.setAttribute("class", "tick" + (isMajor ? " major" : ""));
      tick.setAttribute("x1", x);
      tick.setAttribute("x2", x);
      tick.setAttribute("y1", yRegla - (isMajor ? 18 : 8));
      tick.setAttribute("y2", yRegla + 2);
      tick.setAttribute("stroke", isMajor ? "var(--acento)" : "var(--borde)");
      tick.setAttribute("stroke-width", isMajor ? "2" : "1");
      rulerGroup.appendChild(tick);
      if (isMajor) {
        var label = document.createElementNS(svgNS, "text");
        label.setAttribute("class", "tick-label");
        label.setAttribute("x", x);
        label.setAttribute("y", yRegla - 22);
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("font-size", "10");
        label.setAttribute("fill", "var(--suave)");
        label.textContent = MDS.motores.coreografia.txt(i);
        rulerGroup.appendChild(label);
      }
    }
    fragments.push(rulerGroup);

    // 2. SECCIONES MUSICALES
    if (estadoTL.verSecciones) {
      // Nuclear cleanup: remove ALL secciones-group by class AND id
      var existingGroups = svg.querySelectorAll(".secciones-group, #tl-secciones-group");
      for (var i = 0; i < existingGroups.length; i++) {
        existingGroups[i].remove();
      }
      
      var seccionesGroup = document.createElementNS(svgNS, "g");
      seccionesGroup.setAttribute("class", "secciones-group");
      seccionesGroup.setAttribute("id", "tl-secciones-group");

      var secciones = MDS.motores.secciones ? MDS.motores.secciones.lista(p).secciones : [];
      if (secciones && secciones.length) {
        secciones.forEach(function(sec) {
          var x = segAPx(sec.inicio);
          var w = Math.max(2, (sec.fin - sec.inicio) * pxPorSeg);
          var rect = document.createElementNS(svgNS, "rect");
          rect.setAttribute("class", "seccion-bar");
          rect.setAttribute("x", segAPx(sec.inicio));
          rect.setAttribute("y", ySecciones);
          rect.setAttribute("width", w);
          rect.setAttribute("height", 32);
          rect.setAttribute("rx", 3);
          rect.setAttribute("fill", sec.color || "#56ccf2");
          rect.setAttribute("opacity", "0.85");
          rect.setAttribute("data-seccion-id", sec.id);
          rect.setAttribute("data-seccion-nombre", sec.nombre);
          seccionesGroup.appendChild(rect);

          if (w > 50) {
            var label = document.createElementNS(svgNS, "text");
            label.setAttribute("class", "seccion-label");
            label.setAttribute("x", segAPx(sec.inicio) + w / 2);
            label.setAttribute("y", ySecciones + 20);
            label.setAttribute("text-anchor", "middle");
            label.setAttribute("dominant-baseline", "middle");
            label.setAttribute("font-size", "11");
            label.setAttribute("fill", "var(--texto)");
            label.textContent = sec.nombre;
            seccionesGroup.appendChild(label);
          }
        });
      }
      fragments.push(seccionesGroup);
    }

    // 3. CURVA DE ENERGÍA
    if (estadoTL.verEnergia) {
      var energiaGroup = document.createElementNS(svgNS, "g");
      energiaGroup.setAttribute("class", "energia-group");

      var puntosEnergia = [];
      var maxEnergia = 1;
      var minEnergia = 0;

      (p.composicion.fragmentos || []).forEach(function(frag) {
        var an = mapaAnalisis()[frag.temaId];
        if (an && an.estructura) {
          var base = frag.offset_inicio - (an.inicio_local || 0);
          an.estructura.forEach(function(seg) {
            var t = base + seg.inicio;
            var e = seg.energia_media;
            /* Un segmento sin energía (o con un inicio que no es número) no
               se puede colocar: si se cuela, el path se construye con «NaN»,
               la curva desaparece y la consola se llena de errores. Se
               descarta ese punto y la curva se dibuja con el resto. */
            if (!isFinite(t) || !isFinite(e)) return;
            if (e > maxEnergia) maxEnergia = e;
            if (e < minEnergia) minEnergia = e;
            puntosEnergia.push({ t: t, e: e });
          });
        }
      });

      if (puntosEnergia.length >= 2) {
        puntosEnergia.sort(function(a, b) { return a.t - b.t; });

        var rangoE = maxEnergia - minEnergia || 1;
        var h = 50;

        var pathData = "M";
        puntosEnergia.forEach(function(p, i) {
          var x = segAPx(p.t);
          var y = yEnergia + h - ((p.e - minEnergia) / rangoE) * h;
          if (i === 0) pathData += x + " " + y;
          else pathData += " L " + x + " " + y;
        });

        var path = document.createElementNS(svgNS, "path");
        path.setAttribute("class", "energia-path");
        path.setAttribute("d", pathData);
        energiaGroup.appendChild(path);

        var areaPath = "M " + segAPx(puntosEnergia[0].t) + " " + (yEnergia + h);
        puntosEnergia.forEach(function(p) {
          var x = segAPx(p.t);
          var y = yEnergia + h - ((p.e - minEnergia) / rangoE) * h;
          areaPath += " L " + x + " " + y;
        });
        areaPath += " L " + segAPx(puntosEnergia[puntosEnergia.length - 1].t) + " " + (yEnergia + h) + " Z";

        var area = document.createElementNS(svgNS, "path");
        area.setAttribute("class", "energia-area");
        area.setAttribute("d", areaPath);
        energiaGroup.appendChild(area);
      }

      for (var i = 0; i <= 4; i++) {
        var val = minEnergia + (maxEnergia - minEnergia) * (i / 4);
        var y = yEnergia + 50 - i * (50 / 4);
        var label = document.createElementNS(svgNS, "text");
        label.setAttribute("x", 80);
        label.setAttribute("y", yEnergia + 50 - i * (50 / 4) + 3);
        label.setAttribute("text-anchor", "end");
        label.setAttribute("font-size", "9");
        label.setAttribute("fill", "var(--suave)");
        label.textContent = val.toFixed(1);
        energiaGroup.appendChild(label);
      }
      fragments.push(energiaGroup);
    }

    // 4. MARCADORES MUSICALES
    if (estadoTL.verMarcadores) {
      var marcadoresGroup = document.createElementNS(svgNS, "g");
      marcadoresGroup.setAttribute("class", "marcadores-group");

      var marcadores = p.composicion.fragmentos.length
        ? MDS.motores.coreografia.marcadores(p.composicion, mapaAnalisis())
        : [];

      marcadores.forEach(function(m) {
        var x = segAPx(m.t);
        var isMajor = m.tipo === "pico" || m.tipo === "estructura" || m.tipo === "frase";
        var line = document.createElementNS(svgNS, "line");
        line.setAttribute("class", "marcador" + (isMajor ? " major" : ""));
        line.setAttribute("x1", x);
        line.setAttribute("x2", x);
        line.setAttribute("y1", yMarcadores - 20);
        line.setAttribute("y2", yMarcadores + 40);
        line.setAttribute("stroke", isMajor ? "var(--mal)" : "var(--acento)");
        line.setAttribute("stroke-width", isMajor ? "1.5" : "1");
        if (!isMajor) line.setAttribute("stroke-dasharray", "4 3");
        marcadoresGroup.appendChild(line);

        var label = document.createElementNS(svgNS, "text");
        label.setAttribute("class", "marcador-label");
        label.setAttribute("x", x);
        label.setAttribute("y", yMarcadores - 24);
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("font-size", "9");
        label.setAttribute("fill", "var(--suave)");
        label.textContent = m.tipo + (m.razon ? ": " + textoEnPantalla(m.razon) : "");
        marcadoresGroup.appendChild(label);
      });
      fragments.push(marcadoresGroup);
    }

    // 5. ELEMENTOS COREOGRÁFICOS
    if (estadoTL.verElementos) {
      var elementosGroup = document.createElementNS(svgNS, "g");
      elementosGroup.setAttribute("class", "elementos-group");

      var elementos = (MDS.proyecto.actual.coreografia || {}).elementos || [];
      elementos.forEach(function(el, idx) {
        var x = segAPx(el.inicio_s);
        var w = Math.max(20, (el.dur_s || 5) * pxPorSeg);
        var rect = document.createElementNS(svgNS, "rect");
        rect.setAttribute("class", "elemento-block");
        rect.setAttribute("x", segAPx(el.inicio_s));
        rect.setAttribute("y", yElementos);
        rect.setAttribute("width", w);
        rect.setAttribute("height", 28);
        rect.setAttribute("rx", 4);
        rect.setAttribute("fill", "var(--acento2)");
        rect.setAttribute("opacity", "0.9");
        rect.setAttribute("data-elem-idx", idx);
        rect.setAttribute("data-elemento-id", el.tipo + "@" + Math.round(el.inicio_s));
        elementosGroup.appendChild(rect);

        var label = document.createElementNS(svgNS, "text");
        label.setAttribute("class", "elemento-label");
        label.setAttribute("x", segAPx(el.inicio_s) + w / 2);
        label.setAttribute("y", yElementos + 18);
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("dominant-baseline", "middle");
        label.setAttribute("font-size", "10");
        label.setAttribute("fill", "var(--texto)");
        label.setAttribute("font-weight", "500");
        label.setAttribute("data-elem-idx", idx);
        var labelText = tipoTxt(el.tipo) + (el.dur_s ? " (" + el.dur_s + "s)" : "");
        label.textContent = labelText.length > 20 ? labelText.substring(0, 17) + "..." : labelText;
        elementosGroup.appendChild(label);
      });
      fragments.push(elementosGroup);
    }

    // 6. CURSOR DE REPRODUCCIÓN
    var cursorGroup = document.createElementNS(svgNS, "g");
    cursorGroup.setAttribute("class", "cursor-group");
    cursorGroup.style.display = estadoTL.cursorPos > 0 ? "block" : "none";

    var cx = segAPx(estadoTL.cursorPos);
    var cursorLine = document.createElementNS(svgNS, "line");
    cursorLine.setAttribute("class", "cursor-line");
    cursorLine.setAttribute("x1", cx);
    cursorLine.setAttribute("x2", cx);
    cursorLine.setAttribute("y1", 0);
    cursorLine.setAttribute("y2", 280);
    cursorGroup.appendChild(cursorLine);

    var triangle = document.createElementNS(svgNS, "polygon");
    triangle.setAttribute("class", "cursor-triangle");
    triangle.setAttribute("points", (cx - 5) + ",0 " + (cx + 5) + ",0 " + cx + ",8");
    cursorGroup.appendChild(triangle);

    var timeLabel = document.createElementNS(svgNS, "text");
    timeLabel.setAttribute("x", cx + 8);
    timeLabel.setAttribute("y", 14);
    timeLabel.setAttribute("font-size", "11");
    timeLabel.setAttribute("fill", "var(--acento)");
    timeLabel.setAttribute("font-weight", "bold");
    timeLabel.textContent = MDS.motores.coreografia.txt(estadoTL.cursorPos);
    cursorGroup.appendChild(timeLabel);

        fragments.push(cursorGroup);

    // DEBUG: log fragments content
    fragments.forEach(function(f, i) {
      console.log("  Fragment", i, ":", f.tagName ? f.tagName : f.nodeType, f.className ? f.className : f.nodeType);
    });

    // RENDER
    svg.innerHTML = "";
    fragments.forEach(function(f) { 
      if (f && f.nodeType && (f.nodeType === 1 || f.nodeType === 3 || f.nodeType === 8)) {
        svg.appendChild(f);
      }
    });

    configurarInteraccionesTimeline();
    actualizarLeyendaTimeline();
    actualizarLabelsTiempo();
  }

  function configurarInteraccionesTimeline() {
    var svg = $("tl-svg");
    var contenedor = $("tl-main");
    /* Adaptacion al app.js actual: antes este bloque solo se llamaba tras
       pintarTimeline(), que es quien crea el estado. Ahora se llama tambien al
       arrancar, y en ese momento puede no existir todavia. */
    var estado = window._estadoTimeline;
    if (!estado) {
      estado = {
        zoom: 1, panX: 0, verSecciones: true, verEnergia: true,
        verMarcadores: true, verElementos: true,
        arrastrando: null, arrastrandoRegla: false, cursorPos: 0
      };
      window._estadoTimeline = estado;
    }
    if (!svg || !contenedor) return;
    /* Idempotencia: los listeners se registran UNA sola vez. Sin esta guarda,
       volver a entrar en la seccion los anadiria otra vez. */
    if (contenedor.dataset.tlListeners === "1") return;
    contenedor.dataset.tlListeners = "1";

    /* Zoom y capas responden al momento. Su valor se lee al pintar, pero sin
       estos listeners no había nada que provocara el pintado: quien movía el
       zoom o desmarcaba una capa no veía ningún cambio hasta que otra cosa
       repintara la línea de tiempo (y la etiqueta del zoom se quedaba en el
       porcentaje anterior). El arrastre y el desplazamiento ya repintaban;
       esto les da el mismo comportamiento. */
    var zoomEntrada = $("tl-zoom");
    if (zoomEntrada) {
      zoomEntrada.addEventListener("input", function () { pintarTimeline(); });
    }
    ["chk-tl-secciones", "chk-tl-energia", "chk-tl-marcadores", "chk-tl-elementos"].forEach(function (id) {
      var capa = $(id);
      if (capa) capa.addEventListener("change", function () { pintarTimeline(); });
    });

    // ===== PAN (middle click or shift+left) =====
    var panActivo = false;
    var panStartX = 0, panStartPanX = 0;

    function onPanMove(e) {
      if (panActivo) {
        var dx = e.clientX - panStartX;
        window._estadoTimeline.panX = panStartPanX - dx;
        pintarTimeline();
      }
    }
    function onPanUp() {
      panActivo = false;
    }

    // ===== DRAG ELEMENTOS =====
    var arrastrando = null;

    function onDragMove(e) {
      if (arrastrando) {
        var dx = e.clientX - arrastrando.startX;
        var nuevoX = arrastrando.origX + dx;
        var minX = 100;
        var maxX = (window._estadoTimeline.zoom * 100 * MDS.motores.composicion.duracion(MDS.proyecto.actual.composicion)) + 100 - 20;
        var nuevoXClamped = Math.max(minX, Math.min(maxX, nuevoX));
        var rect = document.querySelector(".elemento-block[data-elem-idx='" + arrastrando.idx + "']");
        if (rect) {
          rect.setAttribute("x", nuevoXClamped);
          var label = document.querySelector(".elemento-label[data-elem-idx='" + arrastrando.idx + "']");
          if (label) {
            var w = parseFloat(rect.getAttribute("width"));
            label.setAttribute("x", nuevoXClamped + w / 2);
          }
        }
      }
    }
    function onDragUp() {
      if (arrastrando) {
        var rect = document.querySelector(".elemento-block[data-elem-idx='" + arrastrando.idx + "']");
        if (rect) {
          rect.classList.remove("dragging");
          var nuevoX = parseFloat(rect.getAttribute("x"));
          var nuevoT = (nuevoX - 100 - estado.panX) / (estado.zoom * 100);
          var el = MDS.proyecto.actual.coreografia.elementos[arrastrando.idx];
          if (el && nuevoT >= 0) {
            el.inicio_s = Math.round(nuevoT * 100) / 100;
            guardarLocal();
          }
        }
        arrastrando = null;
      }
    }

    // ===== UNIFIED MOUSE HANDLERS =====
    document.onmousemove = function(e) {
      onPanMove(e);
      onDragMove(e);
    };
    document.onmouseup = function() {
      onPanUp();
      onDragUp();
    };

    contenedor.onwheel = function(e) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        var zoomNuevo = estado.zoom * (e.deltaY > 0 ? 0.9 : 1.1);
        estado.zoom = Math.max(0.5, Math.min(5, zoomNuevo));
        var zi = $("tl-zoom");
        if (zi) zi.value = estado.zoom;
        var zv = $("tl-zoom-val");
        if (zv) zv.textContent = Math.round(estado.zoom * 100) + "%";
        pintarTimeline();
      }
    };

    svg.onmousedown = function(e) {
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        panActivo = true;
        panStartX = e.clientX;
        panStartPanX = window._estadoTimeline.panX;
        e.preventDefault();
      }
    };

    var rulerGroup = document.querySelector(".timeline-ruler-group");
    if (rulerGroup) {
      rulerGroup.onclick = function(e) {
        var rect = svg.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var t = (x - 100 - window._estadoTimeline.panX) / (window._estadoTimeline.zoom * 100);
        if (t >= 0) {
          window._estadoTimeline.cursorPos = Math.max(0, t);
          actualizarCursorReproduccion();
        }
      };
    }

    var elemRects = svg.querySelectorAll(".elemento-block");
    elemRects.forEach(function(rect) {
      rect.onmousedown = function(e) {
        if (e.button !== 0) return;
        var idx = parseInt(this.dataset.elemIdx, 10);
        arrastrando = {
          idx: idx,
          startX: e.clientX,
          origX: parseFloat(this.getAttribute("x"))
        };
        this.classList.add("dragging");
        e.preventDefault();
        e.stopPropagation();
      };
    });
  }

  function actualizarCursorReproduccion() {
    var estado = window._estadoTimeline;
    var cursorGroup = document.querySelector(".cursor-group");
    if (!cursorGroup) return;
    var cx = 100 + estado.cursorPos * estado.zoom * 100 + estado.panX;
    var line = cursorGroup.querySelector(".cursor-line");
    if (line) {
      line.setAttribute("x1", cx);
      line.setAttribute("x2", cx);
    }
    var triangle = cursorGroup.querySelector(".cursor-triangle");
    if (triangle) {
      triangle.setAttribute("points", (cx - 5) + ",0 " + (cx + 5) + ",0 " + cx + ",8");
    }
    var timeLabel = cursorGroup.querySelector("text");
    if (timeLabel) {
      timeLabel.setAttribute("x", cx + 8);
      timeLabel.textContent = MDS.motores.coreografia.txt(estado.cursorPos);
    }
    cursorGroup.style.display = estado.cursorPos > 0 ? "block" : "none";
  }

  function actualizarLeyendaTimeline() {
    var leg = $("tl-legend");
    if (!leg) return;
    var est = window._estadoTimeline;
    var items = [];
    if (est.verSecciones) items.push('<span class="item"><span class="swatch seccion" style="background:var(--acento2)"></span><span>' + (T("coreo.tlVerSecciones", "Secciones musicales")) + '</span></span>');
    if (est.verEnergia) items.push('<span class="item"><span class="swatch energia"></span><span>' + (T("coreo.tlVerEnergia", "Curva de energía")) + '</span></span>');
    if (est.verMarcadores) items.push('<span class="item"><span class="swatch marcador"></span><span>' + (T("coreo.tlVerMarcadores", "Marcadores musicales")) + '</span></span>');
    if (est.verElementos) items.push('<span class="item"><span class="swatch elemento"></span><span>' + (T("coreo.tlVerElementos", "Elementos coreográficos")) + '</span></span>');
    leg.innerHTML = items.join("");
  }

  function actualizarLabelsTiempo() {
    var labelsDiv = $("tl-labels");
    if (!labelsDiv) return;
    var dur = MDS.motores.composicion.duracion(MDS.proyecto.actual.composicion);
    var pxPorSeg = window._estadoTimeline.zoom * 100;
    var numLabels = Math.ceil(dur / 10);
    var html = "";
    for (var i = 0; i <= numLabels; i++) {
      var t = i * 10;
      if (t > MDS.motores.composicion.duracion(MDS.proyecto.actual.composicion)) break;
      var x = 100 + t * window._estadoTimeline.zoom * 100 + window._estadoTimeline.panX;
      html += '<div class="label" style="left:' + x + 'px;">' + MDS.motores.coreografia.txt(t) + '</div>';
    }
    var labelsDiv = $("tl-labels");
    if (labelsDiv) labelsDiv.innerHTML = html;
  }


  function proponerPosiciones() {
    var p = MDS.proyecto.actual;
    if (!p || !p.composicion.fragmentos.length) {
      $("lista-propuestas").innerHTML =
        '<p class="ayuda">' +
        T("coreo.sinComposicion",
          "Compón primero: las propuestas se anclan a la música real.") +
        '</p>';
      return;
    }
    var dur = MDS.motores.composicion.duracion(p.composicion);
    var props = MDS.motores.coreografia.proponer(
      p.composicion, mapaAnalisis(), dur, p.coreografia.elementos
    );
    function pintar(lista) {
      p.coreografia.propuestas = lista;
      guardarLocal();
      $("lista-propuestas").innerHTML =
        "<table class='tabla'><tr><th>" +
        T("tipo.elemento", "Elemento") + "</th><th>" +
        T("tipo.inicio", "Inicio") + "</th><th>" +
        T("coreo.cabDur", "Dur.") + "</th><th>" +
        T("coreo.cabRazon", "Razón (música real)") + "</th><th>" +
        T("analisis.lblOrigen", "Origen") + "</th><th></th></tr>" +
        lista.map(function (pr, i) {
          return "<tr><td>" + esc(tipoTxt(pr.tipo)) + "</td><td>" + txt(pr.t) +
            "</td><td>" + (pr.dur || 0) + " s</td><td>" +
            esc(textoEnPantalla(pr.razon)) +
            "</td><td class='ayuda'>" + esc(pr.base || "") + "</td>" +
            "<td><button class='primario' data-aceptar='" + i +
            "'>" + T("coreo.aceptar", "Acepto") +
            "</button> <button data-mover='" + i + "'>" +
            T("editor.ir", "Ir") + "</button></td></tr>";
        }).join("") + "</table>";
      $("lista-propuestas").querySelectorAll("[data-aceptar]").forEach(function (b) {
        b.onclick = function () {
          var pr = lista[+b.dataset.aceptar];
          MDS.motores.coreografia.añadirElemento(p, {
            tipo: pr.tipo, inicio_s: pr.t, dur_s: pr.dur || 5,
            origen: "propuesta", nota: pr.razon
          });
          lista.splice(+b.dataset.aceptar, 1);
          guardarLocal();
          pintar(lista);
          pintarTimeline();
          pintarResultado();
        };
      });
      $("lista-propuestas").querySelectorAll("[data-mover]").forEach(function (b) {
        b.onclick = function () {
          var pr = lista[+b.dataset.mover];
          navegar("coreografia");
          $("inp-elem-ini").value = pr.t;
          $("sel-tipo-elem").value = pr.tipo;
        };
      });
    }
    pintar(props);

    // Si hay concepto, la IA (o su heurística si no hay IA) añade más propuestas
    if (p.musica.concepto) {
      MDS.motores.ia.proponer(p.musica.concepto, dur).then(function (r) {
        var extra = (r.propuestas || []).filter(function (np) {
          return !props.some(function (pp) {
            return pp.tipo === np.tipo && Math.abs(pp.t - np.t) < 1;
          });
        });
        if (extra.length) pintar(props.concat(extra).slice(0, 8));
      });
    }
  }

  function añadirElementoManual() {
    var p = MDS.proyecto.actual;
    if (!p) return;
    var ini = parseFloat($("inp-elem-ini").value);
    var dur = parseFloat($("inp-elem-dur").value);
    if (isNaN(ini)) {
      MDS.haceFalta(T("coreo.indicaInicio", "Indica el inicio en segundos."),
        $(this));
      return;
    }
    /* La duración no puede ser negativa: el campo la limita a 0, pero quien
       escribe a mano o pega un valor puede colarlo, y un elemento que acaba
       antes de empezar dibuja una barra invertida en la línea temporal y
       descuadra las propuestas que se anclan a la música. Se avisa y no se
       añade, igual que con el inicio. */
    if (!isNaN(dur) && dur < 0) {
      MDS.haceFalta(T("coreo.durNegativa",
        "La duración no puede ser negativa."));
      return;
    }
    MDS.motores.coreografia.añadirElemento(p, {
      tipo: $("sel-tipo-elem").value, inicio_s: ini,
      dur_s: isNaN(dur) ? 0 : dur, origen: "manual"
    });
    guardarLocal();
    pintarTimeline();
    pintarResultado();
  }

  /* ================= SECCIÓN: RESULTADO ================= */
  function pintarResultado() {
    var p = MDS.proyecto.actual;
    if (!p) {
      $("resumen-resultado").innerHTML =
        '<p class="ayuda">' + T("resultado.completa") + "</p>";
      return;
    }
    var dur = duracionComp();
    var v = p.validacion;
    var h = "<ul class='lista'>";
    h += "<li><strong>" + T('resultado.proyecto') + ":</strong> " + esc(p.nombre) + "</li>";
    h += "<li><strong>" + T('resultado.reglamento') + ":</strong> " +
         esc(p.reglamento ? p.reglamento.temporada : p.programa.temporada) + "</li>";
    h += "<li><strong>" + T('resultado.programa') + ":</strong> " + esc(p.programa.programa || "—") +
         " · " + esc(p.programa.categoria || "—") + " · " +
         esc(p.programa.modalidad || "—") + "</li>";
    h += "<li><strong>" + T('resultado.temas') + ":</strong> " + p.musica.temas.length +
         " · <strong>" + T('resultado.fragmentos') + ":</strong> " + p.composicion.fragmentos.length +
         " · <strong>" + T('resultado.duracion') + ":</strong> " + (dur !== null ? txt(dur) : "—") + "</li>";
    h += "<li><strong>" + T('resultado.coreografia') + ":</strong> " + p.coreografia.elementos.length +
         " " + T('resultado.elemento', { count: p.coreografia.elementos.length }) + " · " + (p.coreografia.propuestas
           ? p.coreografia.propuestas.length : 0) + " " + T('resultado.propuesta', { count: p.coreografia.propuestas ? p.coreografia.propuestas.length : 0 }) + "</li>";
    if (v) {
      h += "<li><strong>" + T('resultado.validacion') + ":</strong> " +
           (RESUMEN_ICONO[v.resumen] || "🕓") + " " +
           nombreEstado(v.resumen) + "</li>";
    } else {
      h += "<li><strong>" + T('resultado.validacion') + ":</strong> 🕓 " + T('resultado.sinEjecutar') + "</li>";
    }
    $("resumen-resultado").innerHTML = h;
  }

  /* Exporta el audio final. MP3 es el formato de entrega (el que aceptan las
     federaciones y el que pesa poco); el WAV queda como opción para quien lo
     necesite sin pérdida. */
  function exportarAudio(formato) {
    var p = MDS.proyecto.actual;
    if (!p || !p.composicion.fragmentos.length) {
      MDS.aviso(el("res.composicionVacia") || "La composición está vacía."); return;
    }
    var exp = MDS.motores.exportacion;
    if (avisarSiFaltaMusica()) return;
    var esMp3 = (formato !== "wav");
    if (esMp3 && !exp.disponibleMp3()) {
      alert(T("multipista.mp3CodecNoCargado"));
      esMp3 = false;
    }
    var etiqueta = esMp3 ? "MP3" : "WAV";
    var btn = $("btn-exportar-audio");
    btn.disabled = true;
    var pend = p.composicion.fragmentos.map(function (f) {
      var t = p.musica.temas.find(function (x) { return x.id === f.temaId; });
      return t ? datosDeTema(t) : Promise.reject(new Error("Tema ausente"));
    });
    Promise.all(pend).then(function () {
      p.composicion.temas = p.musica.temas;
      var trabajo = esMp3
        ? exp.exportarMp3(p.composicion, progreso)
        : exp.exportarWav(p.composicion, progreso);
      return trabajo;
      function progreso(fr) {
        btn.textContent = el("res.renderizando", { n: Math.round(fr * 100) }) ||
          ("Renderizando… " + Math.round(fr * 100) + "%");
      }
    }).then(function (r) {
      descargar(r.blob, exp.nombreArchivo(p, esMp3 ? "mp3" : "wav"));
      btn.textContent = el("resultado.exportarAudio") || T("app.exportarFinal", "⬇ Exportar audio final");
      btn.disabled = false;
    }).catch(function (e) {
      MDS.aviso(el("res.errorExportar", { err: e.message }) ||
        ("Error al exportar: " + e.message));
      btn.textContent = el("resultado.exportarAudio") || T("app.exportarFinal", "⬇ Exportar audio final");
      btn.disabled = false;
    });
  }

  function exportarProyectoJSON() {
    var p = MDS.proyecto.actual;
    if (!p) return;
    var copia = JSON.parse(JSON.stringify(p));
    copia.composicion.temas = undefined;
    copia.musica.temas.forEach(function (t) { t.datos = undefined; });
    var blob = new Blob([JSON.stringify(copia, null, 2)],
                        { type: "application/json" });
    descargar(blob, (p.nombre || "proyecto").replace(/[^\w\-]+/g, "_") + ".json");
  }

  /* ================= REFRESCO GENERAL ================= */
  function refrescarTodo() {
    pintarTemas();
    pintarAnalisis();
    pintarReglamento();
    pintarComposicion();
    pintarPropuestasAdapt();
    pintarValidacion();
    pintarTimeline();
    pintarResultado();
    pintarInfoProyecto();
    refrescarPie();
  }

  /* ================= ARRANQUE ================= */
  /* La versión va escrita al pie de la barra lateral. Se lee del fichero
   * version.txt que sube subir.sh: así se sabe con qué código se está
   * trabajando sin tener que preguntar ni entrar por SSH. */
  /* La versión TAMBIÉN está en la propia página: cada script y cada hoja se
   * cargan con `?v=15.20.19`, y eso se conoce en el mismo instante en que el
   * navegador pinta el HTML, sin esperar a ningún fichero.
   *
   * Antes el cuadro se quedaba en «Versión …» los segundos que tarda
   * version.txt en un móvil con la caché fría (4-5 s medidos desde iPhone):
   * un hueco que parece un fallo y que el usuario ve SIEMPRE al abrir. Con
   * esta lectura el número aparece con la primera pintura; la consulta a
   * version.txt se mantiene para confirmarlo (y corregirlo si algún día
   * divergen), pero ya no hay nada que esperar para verlo. */
  function versionDelHtml() {
    var el = document.querySelector('script[src*="?v="], link[href*="?v="]');
    if (!el) return "";
    var m = (el.getAttribute("src") || el.getAttribute("href") || "")
      .match(/[?&]v=([0-9][0-9A-Za-z.\-]*)/);
    return m ? m[1] : "";
  }

  function pintarVersion() {
    var sitio = $("version-valor");
    if (!sitio) return;
    var poner = function (v) {
      if (!v) return;
      sitio.textContent = v;
      /* Se deja también en una global para que «Acerca de» muestre la versión
         real y no un número fijo viejo (antes enseñaba «v5.9.3» siempre). */
      window.MDS_APP_VERSION = v;
      var caja = $("version-app");
      if (caja) caja.title = "SkateDS " + v;
    };
    var delHtml = versionDelHtml();
    if (delHtml) poner(delHtml);
    /* Si no se ha podido sacar de la página, se avisa de que se está
       mirando en vez de dejar el «…» puesto, que parece un fallo. */
    else if (!sitio.textContent.trim()) {
      sitio.textContent = T("nav.versionMirando", "consultando…");
    }
    fetch("version.txt?t=" + Date.now(), {cache: "no-store"})
      .then(function (r) { return r.ok ? r.text() : Promise.reject(); })
      .then(function (t) {
        var v = t.trim();
        if (!v) throw new Error("vacío");
        if (v !== delHtml) poner(v);
      })
      .catch(function () { if (!delHtml) sitio.textContent = "?"; });
  }

  function iniciar() {
    // El tema (día / noche / automático) se aplica antes de pintar nada, para
    // que no haya un destello del color equivocado al abrir.
    if (MDS.tema && MDS.tema.iniciar) MDS.tema.iniciar();
    pintarVersion();
    /* Novedades de la versión: botón fijo junto al número de versión y, la
       primera vez que se entra en una versión nueva, el aviso automático.
       Los dos leen /api/novedades (público): la duración la pone el
       administrador en Administración. */
    var btnNov = $("btn-novedades");
    if (btnNov && MDS.novedades) {
      btnNov.title = T("novedades.titulo", "Novedades de la versión");
      btnNov.onclick = function () { MDS.novedades.abrir(); };
    }
    if (MDS.novedades && MDS.novedades.avisar) MDS.novedades.avisar();
    conectarIrComposicion();
    /* Editor musical: transporte, deshacer/rehacer, marcadores, secciones,
       versiones y atajos de teclado se conectan UNA sola vez aqui, al
       arrancar. Sin esto el editor se mostraba pero no respondia. */
    edConectar();
    /* La Biblioteca también se conecta al arrancar, por lo mismo que el
       editor: sus botones viven siempre en el DOM. Sin esta llamada el árbol
       se pintaba pero «Consultar la fuente» no hacía nada. */
    biblioConectar();
    /* Linea temporal: zoom, casillas de capas y arrastre del cursor. */
    configurarInteraccionesTimeline();
    // navegación
    document.querySelectorAll(".nav-btn").forEach(function (b) {
      // El botón del manual no es una sección: no lleva data-seccion y se
      // conecta aparte (abajo). Sin este salto, navegar() recibiría undefined.
      if (b.id === "nav-manual") return;
      b.onclick = function () { navegar(b.dataset.seccion); };
    });

    /* ---------- Manual de usuario ----------
       Abre el manual interactivo en otra pestaña. No es una sección de la app:
       al abrirse fuera, el proyecto, la reproducción y el editor no se tocan.

       El manual tiene su propio selector de idioma (ES/CA/GL/EU) y guarda su
       elección en `mds_manual_idioma`. Para que arranque en el idioma que la
       persona ya tiene puesto en SkateDS, se escribe esa clave JUSTO antes de
       abrir: es la misma clave que el manual lee al cargar. Así se respeta el
       idioma de la app sin modificarla y sin tocar el sistema general de
       idiomas (este botón no cambia `mds_idioma`). */
    (function () {
      var btn = document.getElementById("nav-manual");
      if (!btn || btn.dataset.conectado) return;
      btn.dataset.conectado = "1";
      btn.onclick = function () {
        try {
          var idioma = (window.MDS && MDS.i18n && MDS.i18n.actual)
            ? MDS.i18n.actual : "es";
          localStorage.setItem("mds_manual_idioma", idioma || "es");
        } catch (e) { /* modo privado: el manual arrancará en español */ }
        /* El rol viaja también: el manual solo muestra el capítulo de
           Administración a los administradores (el servidor lo confirma
           después con /api/rol; aquí solo se le evita un destello). */
        try {
          var rol = (window.MDS && MDS.roles && MDS.roles.rol) ? MDS.roles.rol() : "";
          localStorage.setItem("mds_manual_rol", rol || "");
        } catch (e2) { /* sin localStorage: el manual se abre sin admin */ }
        window.open("manual/index.html", "_blank", "noopener");
      };
      /* Los PDF del manual desaparecieron (v15.20.34): el botón «Imprimir»
         del propio manual saca el PDF por la vía del navegador, y los cuatro
         ficheros de 27 MB que había antes no se podían consultar en el móvil. */
    })();

    // proyecto
    var selT = $("sel-temporada");
    selT.innerHTML = '<option value="">—</option>' +
      MDS.regl.indice.temporadas.map(function (t) {
        return "<option value='" + t.id + "'>" + esc(t.nombre) +
          (t.estado === "oficial_publicado" ? " ✅" : " 🕓") + "</option>";
      }).join("");
    // temporadas añadidas por el administrador (capa propia del índice)
    if (typeof cargarIndiceAdmin === "function") {
      cargarIndiceAdmin(function () {
        selT.innerHTML = '<option value="">—</option>' +
          MDS.regl.indice.temporadas.map(function (t) {
            return "<option value='" + t.id + "'>" + esc(t.nombre) +
              (t.estado === "oficial_publicado" ? " ✅" : " 🕓") + "</option>";
          }).join("");
      });
    }
    selT.onchange = function () {
      var t = selT.value;
      cargarTemporadaUI(t);
      actualizarEstadoFormulario();
      // snapshot del reglamento en el momento en que se elige la temporada
      var p = MDS.proyecto.actual;
      if (p && t) {
        MDS.motores.regulacion.cargar(t).then(function () {
          p.reglamento = MDS.motores.regulacion.snapshot(t);
          guardarLocal();
        });
      }
      sincronizarProgramaProyecto();
      pintarReglamento();
    };
    $("sel-tipo").onchange = function () {
      llenarModalidades();
      sincronizarProgramaProyecto();
      actualizarEstadoFormulario();
    };
    $("sel-modalidad").onchange = function () { llenarCategorias(); sincronizarProgramaProyecto(); actualizarEstadoFormulario(); };
    $("sel-categoria").onchange = function () { llenarProgramas(); sincronizarProgramaProyecto(); actualizarEstadoFormulario(); };
    $("sel-programa").onchange = function () { sincronizarProgramaProyecto(); pintarEncaje(); };
    $("btn-crear").onclick = crearProyecto;
    $("inp-nombre").oninput = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.nombre = this.value;
      guardarLocal();
      actualizarEstadoFormulario();
      pintarInfoProyecto();
    };
    $("btn-guardar").onclick = function () {
      sincronizarProgramaProyecto();
      var ok = guardarLocal();
      /* Guardado real: a partir de aquí el cuadro muestra los valores. */
      proyectoNuevoSinGuardar = false;
      pintarInfoProyecto();
      refrescarTodo();
      /* Decisión 43: «Proyecto guardado» se retira: la ficha y la lista de
         proyectos ya muestran el guardado, y el aviso tapaba la pantalla. */
      if (!ok) {
        MDS.aviso(T("proyecto.noSePudoGuardar", "No se pudo guardar."),
          { tipo: "error" });
      }
    };
    /* Se envuelve en una función a propósito: atada directamente, recibía el
       PointerEvent del clic como si fuera el texto del aviso y salía
       «[object PointerEvent]» debajo del título. */
    $("btn-cargar").onclick = function () { listaProyectos(); };
    $("btn-exportar-proyecto").onclick = exportarProyectoJSON;
    $("inp-importar").onchange = function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var p = MDS.proyecto.importar(fr.result);
          cargarProyectoUI(p.id);
        } catch (err) {
          alert(T("proyecto.jsonNoValido", { e: err.message },
            "JSON no válido: " + err.message));
        }
      };
      fr.readAsText(f);
      e.target.value = "";
    };

    /* ---- Borrar proyecto ----
       Deja la app como recién abierta: sin proyecto, sin música y con
       todos los desplegables en cascada deshabilitados. */
    $("btn-borrar-proyecto").onclick = function () {
      var p = MDS.proyecto.actual;
      var cuantos = MDS.proyecto.lista().length;
      if (!p && !cuantos) {
        MDS.aviso(T("proyecto.borrarNada",
          "No hay ningún proyecto que borrar."), {});
        return;
      }
      /* Decisión 9: cuadro en pantalla y copia de seguridad REAL antes de
         borrar. Lo borrado no se puede deshacer. */
      var unProyecto = function (x) {
        var c = JSON.parse(JSON.stringify(x));
        if (c.composicion) c.composicion.temas = undefined;
        (c.musica.temas || []).forEach(function (t) { t.datos = undefined; });
        return c;
      };
      if (p) {
        var nom = (p.nombre || "proyecto").replace(/[^\w\-]+/g, "_");
        MDS.confirmarBorrado({
          titulo: T("borrado.proyectoTitulo", "¿Borrar el proyecto?"),
          detalle: T("proyecto.borrarConfirmacion",
            { nombre: "«" + (p.nombre || "") + "»" },
            "¿Borrar el proyecto «" + (p.nombre || "") +
            "»? Se borra también su música."),
          advertencia: T("proyecto.borrarNoDeshacer",
            "Esto no se puede deshacer."),
          alDescargar: function () {
            descargar(new Blob([JSON.stringify(unProyecto(p), null, 2)],
                               { type: "application/json" }), nom + ".json");
            return nom + ".json";
          },
          alBorrar: function () {
            MDS.proyecto.borrar(p.id);
            limpiarProyectoUI();
          }
        });
        return;
      }
      MDS.confirmarBorrado({
        titulo: T("borrado.variosTitulo", "¿Borrar todos los proyectos?"),
        detalle: T("proyecto.borrarSinProyecto", { n: cuantos },
          "No hay proyecto abierto, pero hay " + cuantos +
          " proyecto(s) guardado(s). ¿Borrarlos todos?"),
        advertencia: T("proyecto.borrarNoDeshacer",
          "Esto no se puede deshacer."),
        alDescargar: function () {
          var lista = MDS.proyecto.lista().map(unProyecto);
          descargar(new Blob([JSON.stringify(lista, null, 2)],
                             { type: "application/json" }),
                    "todos-los-proyectos.json");
          return "todos-los-proyectos.json";
        },
        alBorrar: function () {
          MDS.proyecto.borrarTodos();
          limpiarProyectoUI();
        }
      });
    };

    /* Estado vacío: como recién abierta. */
    function limpiarProyectoUI() {
      MDS.proyecto.actual = null;
      try { localStorage.removeItem("mds_proyecto_actual"); } catch (e) {}

      var nombre = $("inp-nombre");
      if (nombre) nombre.value = "";
      var concepto = $("txt-concepto");
      if (concepto) concepto.value = "";
      var idea = $("txt-idea");
      if (idea) idea.value = "";
      ["sel-temporada", "sel-tipo", "sel-modalidad", "sel-categoria",
       "sel-programa"].forEach(function (id) {
        var s = $(id);
        if (!s) return;
        s.innerHTML = '<option value="">—</option>';
        s.disabled = true;
      });
      // Planned a vacío
      ["inp-patinador", "inp-club", "inp-federacion"].forEach(function (id) {
        var x = $(id); if (x) x.value = "";
      });
      var sexo = $("inp-sexo");
      if (sexo) sexo.value = "";

      actualizarEstadoFormulario();
      refrescarTodo();
      pintarInfoProyecto();
      refrescarPie();
    }
    $("txt-concepto").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.musica.concepto = $("txt-concepto").value;
      $("txt-idea").value = p.musica.concepto;
      recalcularModo();
      guardarLocal();
    };

    // música
    /* Segunda puerta al importador de URL (decisión 4.6).

       Es el MISMO motor y el MISMO modal que abre Biblioteca: no se duplica ni
       el código ni las validaciones. Sólo se muestra cuando hay proyecto
       abierto —sin proyecto, la música no tendría dónde guardarse— y si no lo
       hay se explica en su sitio en lugar de desaparecer sin más. */
    (function () {
      var btn = $("btn-musica-importar-url");
      if (!btn || btn.dataset.conectado) return;
      btn.dataset.conectado = "1";
      var aviso = $("musica-importar-url-aviso");

      function reflejar() {
        var hay = !!(MDS.proyecto && MDS.proyecto.actual);
        btn.hidden = !hay;
        if (aviso) {
          aviso.hidden = hay;
          if (!hay) {
            aviso.innerHTML = "<p>" + esc(T("musica.importarUrlSinProyecto",
              "Para importar desde URL hace falta un proyecto abierto. " +
              "Créalo o abre uno en Proyecto.")) + "</p>";
          }
        }
      }
      btn.onclick = function () {
        if (typeof biblioAbrirImportarUrl === "function") {
          biblioAbrirImportarUrl();
        } else if (aviso) {
          aviso.hidden = false;
          aviso.innerHTML = "<p>" + esc(T("musica.importarUrlNoDisponible",
            "El importador no está disponible ahora mismo. Puedes añadir " +
            "archivos con el selector de arriba.")) + "</p>";
        }
      };
      // Se refresca al cambiar de proyecto y al entrar en la pestaña.
      reflejar();
      document.addEventListener("mds:proyecto-cambiado", reflejar);
      var navBtn = document.querySelector('[data-seccion="musica"]');
      if (navBtn) navBtn.addEventListener("click", function () {
        setTimeout(reflejar, 0);
      });
    })();

    $("inp-audio").onchange = function (e) {
      if (e.target.files.length) añadirArchivos(e.target.files);
      e.target.value = "";
    };
    $("btn-guardar-idea").onclick = function () {
      var p = MDS.proyecto.actual;
      if (!p) {
      /* Decisión 16. */
      MDS.haceFalta(T("musica.sinProyecto",
        "Crea primero un proyecto (sección Proyecto)."));
      return;
    }
      p.musica.concepto = $("txt-idea").value;
      $("txt-concepto").value = p.musica.concepto;
      recalcularModo();
      guardarLocal();
      pintarCriterios();
      pintarInfoProyecto();
    };
    $("sel-narracion-veces").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.musica.narracion_veces = this.value === "" ? null : +this.value;
      guardarLocal();
    };
    $("inp-narracion-segs").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.musica.narracion_segundos = this.value === "" ? null : +this.value;
      guardarLocal();
    };
    $("btn-analizar").onclick = analizarTodos;
    $("btn-criterios").onclick = pintarCriterios;

    // composición
    $("btn-add-frag").onclick = añadirFragmento;
    $("btn-fades").onclick = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      var seg = parseFloat($("inp-fade").value);
      if (isNaN(seg) || seg < 0) seg = 0.6;
      MDS.motores.composicion.aplicarFades(p.composicion, Math.min(seg, 5));
      guardarLocal();
      pintarComposicion();
    };
    $("btn-sin-fades").onclick = function () {
      var p = MDS.proyecto.actual;
      if (!p || !p.composicion.fragmentos.length) return;
      p.composicion.fragmentos.forEach(function (f) {
        f.fade_in = 0;
        f.fade_out = 0;
      });
      guardarLocal();
      pintarComposicion();
    };
    $("btn-adaptar").onclick = function () {
      var p = MDS.proyecto.actual;
      if (!p || !p.composicion.fragmentos.length) {
        $("propuestas-adaptacion").innerHTML =
          '<p class="ayuda" data-i18n="composicion.anadirPrimero">' +
          T("composicion.anadirPrimero", "Añade fragmentos primero.") + '</p>';
        return;
      }
      pintarPropuestasAdapt();
    };
    $("btn-play-comp").onclick = reproducirComp;
    $("btn-stop-comp").onclick = detenerComp;

    // validación
    $("btn-validar").onclick = validar;

    // coreografía
    $("btn-propuestas").onclick = proponerPosiciones;
    $("btn-add-elem").onclick = añadirElementoManual;
    $("inp-retraso-inicio").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.retraso_inicio_s = this.value === "" ? null : +this.value;
      guardarLocal();
    };

    // datos del Planned (opcionales al crear, exigidos al exportar)
    $("inp-patinador").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.planned = p.planned || { patinador: "", club: "", federacion: "" };
      p.planned.patinador = this.value;
      guardarLocal();
    };
    $("inp-club").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.planned = p.planned || { patinador: "", club: "", federacion: "" };
      p.planned.club = this.value;
      guardarLocal();
    };
    $("inp-federacion").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.planned = p.planned || { patinador: "", club: "", federacion: "", sexo: "" };
      p.planned.federacion = this.value;
      guardarLocal();
    };
    $("inp-sexo").onchange = function () {
      var p = MDS.proyecto.actual;
      if (!p) return;
      p.planned = p.planned || { patinador: "", club: "", federacion: "", sexo: "" };
      p.planned.sexo = this.value;
      guardarLocal();
    };

    // resultado
    $("btn-exportar-audio").onclick = function () { exportarAudio("mp3"); };
  var btnWav = $("btn-exportar-audio-wav");
  if (btnWav) btnWav.onclick = function () { exportarAudio("wav"); };
    $("btn-exportar-json").onclick = exportarProyectoJSON;

    // planned programs (Content Sheet oficial WS)
    $("btn-planned-abrir").onclick = abrirPlanned;
    $("btn-planned-json").onclick = exportarPlannedJSON;
    $("btn-compartir-proyecto").onclick = compartirProyecto;
    /* Métodos de acceso de la cuenta: verlos y desvincularlos.
       Lo manda el servidor, igual que el resto: aquí sólo se muestra y se
       pide. Nunca se decide en el navegador si un método se puede quitar. */
    var NOMBRES_METODO = {
      usuario_clave: T("cuenta.metodoUsuarioClave",
                       "usuario y contraseña"),
      correo: T("cuenta.metodoCorreo", "código por correo"),
      google: "Google", apple: "Apple", microsoft: "Microsoft"
    };
    if ($("btn-metodos")) {
      $("btn-metodos").onclick = function () {
        var caja = $("metodos-aviso");
        if (!caja) return;
        caja.className = "aviso";
        caja.hidden = false;
        caja.innerHTML = "<p>" + T("cuenta.metodosConsultando",
          "Consultando tus métodos de acceso…") + "</p>";
        fetch("api/cuenta/metodos", {method: "POST",
          headers: {"Content-Type": "application/json"}, body: "{}"})
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (!j.ok) {
              caja.innerHTML = "<p>" + T("cuenta.metodosNoLeer",
          { e: esc(j.error || T("common.sinDetalles", "sin detalles")) },
          "No se pudieron consultar: {e}") + "</p>";
              return;
            }
            var ms = j.metodos || [];
            var html = "<p><strong>" + T("cuenta.metodosTitulo",
          "Tus métodos de acceso") + "</strong></p><ul>";
            ms.forEach(function (m) {
              html += "<li>" + esc(NOMBRES_METODO[m] || m) + "</li>";
            });
            html += "</ul>";
            // Sólo se ofrece quitar un método si queda otro.
            if (ms.length > 1) {
              html += '<div class="botones">';
              ms.forEach(function (m) {
                html += '<button type="button" class="mini peligro" ' +
                  'data-desvincular="' + esc(m) + '">' +
                  T("cuenta.quitar", { m: esc(NOMBRES_METODO[m] || m) },
                    "Quitar {m}") + "</button> ";
              });
              html += "</div>";
            } else {
              html += '<p class="ayuda">' + T("cuenta.soloUno",
                "Sólo tienes un método de acceso: no se puede quitar, la " +
                "cuenta se quedaría sin forma de entrar.") + "</p>";
            }
            html += '<button type="button" class="mini" id="metodos-cerrar">' +
              T("comun.cerrar", "Cerrar") + "</button>";
            caja.innerHTML = html;
            var cerrar = $("metodos-cerrar");
            if (cerrar) cerrar.onclick = function () { caja.hidden = true; };
            Array.prototype.forEach.call(
                document.querySelectorAll("[data-desvincular]"), function (b) {
                  b.onclick = function () {
                    var m = b.getAttribute("data-desvincular");
                    /* Decisión 10: cuadro en pantalla, no ventana del
                       navegador. Se ve entero y se cancela con Escape. */
                    MDS.confirmar({
                      titulo: T("cuenta.desvincularTitulo",
                        "¿Quitar este método de acceso?"),
                      lineas: [
                        T("cuenta.desvincularConfirmacion",
                          "¿Quitar «" + (NOMBRES_METODO[m] || m) +
                          "»? Podrás volver a vincularlo cuando quieras."),
                        NOMBRES_METODO[m] === "usuario y contraseña"
                          ? T("cuenta.desvincularClaveAviso",
                            "Sin contraseña entrarás solo con el proveedor " +
                            "externo que te quede vinculado.")
                          : ""
                      ].filter(Boolean),
                      aceptar: T("cuenta.desvincularSi", "Sí, quitar"),
                      alAceptar: function () {
                        fetch("api/cuenta/desvincular", {method: "POST",
                          headers: {"Content-Type": "application/json"},
                          body: JSON.stringify({proveedor: m})})
                          .then(function (r) { return r.json(); })
                          .then(function (x) {
                            if (!x.ok) {
                              MDS.aviso(T("cuenta.desvincularFallo",
                                "No se pudo: " + (x.error || "")),
                                { tipo: "error" });
                              return;
                            }
                            var bm = $("btn-metodos");
                            if (bm && bm.onclick) bm.onclick();
                          });
                      }
                    });
                  };
                });
            });
      };
    }

    $("btn-salir").onclick = function () {
      /* Decisión 11: fuera la confirmación. Cerrar sesión no pierde nada —
         los proyectos siguen en este navegador— y volver a entrar es un clic.
         Un aviso breve basta para saber que se hizo. */
      MDS.aviso(T("nav.salido", "Sesión cerrada."), {});
      fetch("api/salir", { method: "POST" })
        .then(function () { location.href = "/"; })
        .catch(function () { location.href = "/"; });
    };
    $("btn-cargar-reglamentos").onclick = consultarReglamentos;
    $("consulta-fuentes").onclick = delegarAccionConsulta;
    $("sel-ia").onchange = function () {
      MDS.motores.ia.configurar(this.value || null);
      /* La línea de estado dice qué IA respondió de verdad, no la que está
         elegida (eso ya se lee en el desplegable de arriba). */
      var e = $("estado-ia");
      if (e) {
        e.textContent = this.value ? (el ? el("ia.sinUsar") : T("app.sinUsar", "sin usar todavía"))
                                  : (el ? el("ia.desactivada") : "desactivada");
        e.setAttribute("title", "");
      }
    };

    // Cada usuario ve solo SUS proyectos. Por eso el usuario se fija antes
    // de tocar nada: hasta entonces no se lee ningún proyecto.
    MDS.roles.init().then(function (rol) {
      var navAdmin = $("nav-admin");
      if (navAdmin) navAdmin.style.display = (rol && rol.admin) ? "" : "none";
      MDS.roles.pintarBanner();

      MDS.proyecto.setUsuario(rol && rol.usuario);
      // Limpiar proyectos sin datos (índices viejos o borrados a medias).
      MDS.proyecto.limpiarFantasmas();
      /* Recuperar el proyecto de la sesión anterior. La función existía con
         todas sus salvaguardas pero NADIE la llamaba: al recargar, la app
         arrancaba sin proyecto y las canciones añadidas desaparecían de la
         lista de Música (el audio seguía en IndexedDB, huérfano).
         Va AQUÍ, y no en el arranque, porque las claves de los proyectos
         dependen del usuario y `setUsuario` se resuelve de forma asíncrona:
         antes se miraba bajo el usuario «sinesper» y no se encontraba nada. */
      abrirUltimoProyecto();

      if (rol && rol.config && rol.config.ia_proveedor_defecto) {
        var def = rol.config.ia_proveedor_defecto;
        var sel = $("sel-ia");
        if (sel) {
          sel.value = def;
          MDS.motores.ia.configurar(def);
          var e = $("estado-ia");
          if (e) {
            e.textContent = el ? el("ia.sinUsar") : T("app.sinUsar", "sin usar todavía");
            e.setAttribute("title", "");
          }
        }
      }

      /* La IA la paga y la configura el administrador. El selector viene
         OCULTO desde el HTML (gracias a eso ni un Pro ni un Free ven el
         desplegable ni un instante: con esta decisión se decide ANTES de que
         el servidor describa al rol la respuesta de /api/rol: la autoridad
         del rol es del SERVIDOR, no del DOM). Aquí solo lo muestra el que
         con sesión pasa por admin; en cualquier otro rol se esconde y se
         deja la IA sin configurar en el navegador. */
      /* Desde la v15.10.1 la IA la usan los USUARIOS AUTORIZADOS, no solo el
         administrador. Quién puede la decide el servidor (/api/rol → ia): si la
         sesión tiene permiso, el selector se ve; si no, se esconde y la
         etiqueta dice por qué. */
      var iaSesion = (MDS.roles && MDS.roles.ia) ? MDS.roles.ia() : null;
      var iaPuede = !!(iaSesion && iaSesion.disponible);
      var cajaIA = document.querySelector(".sel-ia");
      if (MDS.roles && MDS.roles.esAdmin()) {
        if (cajaIA) cajaIA.style.display = "";
        /* El selector se alimenta de la MISMA fuente verificada que el
           panel «IA en tiempo real»: nombre, estado comprobado y capacidad
           real. Un proveedor caído se ve pero no se puede elegir. */
        fetch("api/admin/ia/tiempo").then(function (r) {
          return r.ok ? r.json() : null;
        }).then(function (j) {
          if (!j || !j.ok || !sel) return;
          var modelos = (j.estado || {}).modelos || {};
          var orden = { operativa: 3, pruebas: 2, sinverificar: 1, caida: 0 };
          var por = {};
          Object.keys(modelos).forEach(function (k) {
            var m = modelos[k], f = m.fuente;
            if (!f) return;
            if (!por[f] || (orden[m.estado] || 0) > (orden[por[f].estado] || 0)) por[f] = m;
          });
          /* El desplegable de IA se pintaba en español fijo (incidencia 2 de la
             pasada del 2026-11-07): ahora cada texto sale del diccionario. */
          var NOMBRES = { groq: T("ia.selGroq", "Groq"),
                          vireonix: T("ia.selVireonix", "Vireonix"),
                          freellmapi: T("ia.selFreellmapi", "FreeLLMAPI"),
                          nvidia: T("ia.selNvidia", "NVIDIA"),
                          runcomputer: T("ia.selRuncomputer", "Runcomputer"),
                      freeinference: T("ia.selFreeinference", "FreeInference"),
                          freeinference: T("ia.selFreeinference", "FreeInference"),
                          opencode: T("ia.selOpencode", "OpenCode") };
          var E = { operativa: T("ia.estOperativa", "Operativa"),
                    pruebas: T("ia.estPruebas", "En pruebas"),
                    sinverificar: T("ia.estSinverificar", "Sin verificar"),
                    caida: T("ia.estCaida", "No disponible") };
          var GION = T("ia.selGuion", "\u2014");
          var SEP = T("ia.selSeparador", " \u00b7");
          var elegido = sel.value;
          var html = '<option value="auto">' +
                     T("ia.selAuto", "Auto (elige la que responda)") + '</option>';
          ["groq", "vireonix", "freellmapi", "nvidia", "runcomputer",
           "freeinference", "opencode"].forEach(function (f) {
            var m = por[f];
            var estado = m ? (E[m.estado] || m.estado) : "Sin verificar";
            var cap = m ? (m.capacidad || "texto") : "texto";
            var usable = m && m.estado !== "caida";
            html += '<option value="' + f + '"' + (usable ? "" : " disabled") +
              '>' + (NOMBRES[f] || f) + ' ' + GION + ' ' + estado + SEP + ' ' + cap + '</option>';
          });
          html += '<option value="" data-i18n="nav.iaNinguna">Ninguna</option>';
          sel.innerHTML = html;
          sel.value = elegido;
          if (sel.selectedIndex < 0) sel.value = "auto";
        }).catch(function () { /* sin datos: se queda la lista de siempre */ });
      } else if (iaPuede) {
        /* Usuario autorizado: ve y elige proveedor. Los estados finos de cada
           fuente son cosa del panel de administración (endpoint de admin); aquí
           se ofrece la lista honesta y el servidor decide al llamar. */
        if (cajaIA) cajaIA.style.display = "";
        if (sel) {
          var NOM = { groq: T("ia.selGroq", "Groq"),
                      vireonix: T("ia.selVireonix", "Vireonix"),
                      freellmapi: T("ia.selFreellmapi", "FreeLLMAPI"),
                      nvidia: T("ia.selNvidia", "NVIDIA"),
                      runcomputer: T("ia.selRuncomputer", "Runcomputer"),
                      freeinference: T("ia.selFreeinference", "FreeInference"),
                          freeinference: T("ia.selFreeinference", "FreeInference"),
                      opencode: T("ia.selOpencode", "OpenCode") };
          var actual = sel.value || "auto";
          var h = '<option value="auto">' +
                  T("ia.selAuto", "Auto (elige la que responda)") + '</option>';
          ["groq", "vireonix", "freellmapi", "nvidia", "runcomputer",
           "freeinference", "opencode"].forEach(function (f) {
            h += '<option value="' + f + '">' + (NOM[f] || f) + '</option>';
          });
          h += '<option value="" data-i18n="nav.iaNinguna">Ninguna</option>';
          sel.innerHTML = h;
          sel.value = actual;
          if (sel.selectedIndex < 0) sel.value = "auto";
        }
      } else {
        if (cajaIA) cajaIA.style.display = "none";
        var estadoIA = $("estado-ia");
        /* El motivo lo pone el servidor, y es el mismo en todos los módulos. */
        if (estadoIA) {
          estadoIA.textContent = (iaSesion && iaSesion.mensaje)
            ? iaSesion.mensaje
            : T("ia.sinPermiso", "IA no disponible para tu cuenta.");
        }
        if (MDS.motores.ia) MDS.motores.ia.configurar("");
      }

      /* Al abrir NO se carga ningún proyecto: la app aparece limpia.
         El usuario crea uno con «Nuevo» o elige uno con «Abrir…».
         Así nadie se encuentra con el proyecto de otra persona. */
      refrescarTodo();
      actualizarEstadoFormulario();
    }).catch(function (errRol) {
      /* El servicio de roles no ha respondido (sin red, servidor caído). Sin
         esta recuperación, la app arrancaba VACÍA: todo el bloque de arriba
         vive dentro del `.then`, así que si la petición falla no se fija el
         usuario ni se recupera el proyecto anterior y la persona ve la
         aplicación sin sus canciones aunque estén guardadas en el navegador.
         Se reintenta el mismo camino con rol nulo: la sesión no se ha podido
         comprobar, así que NO se concede nada (nav-admin sigue oculto, el
         banner sigue siendo el de free) y los datos locales se abren. */
      try {
        console.warn("No se pudo comprobar el rol; se abre sin sesión:",
                     (errRol && errRol.message) || errRol);
      } catch (e) { /* consola no disponible: no es excusa para no recuperar */ }
      try {
        /* Se usa el ÚLTIMO usuario conocido: si no, los proyectos de esta
           persona quedarían bajo otro prefijo y tampoco se verían. Los
           permisos no se restauran: sin rol no hay admin. */
        var ultimoUsuario = null;
        try { ultimoUsuario = localStorage.getItem("mds_ultimo_usuario"); } catch (e) { /* seguir */ }
        MDS.proyecto.setUsuario(ultimoUsuario || "");
        MDS.proyecto.limpiarFantasmas();
        /* `abrirUltimoProyecto` es idempotente: si algo de arriba ya se
           ejecutó, no vuelve a abrir. */
        abrirUltimoProyecto();
      } catch (e2) {
        /* Un proyecto incompatible no debe impedir arrancar. */
        try { MDS.proyecto.actual = null; } catch (e3) { /* */ }
      }
    });

    // El proyecto NO se carga solo al abrir: el usuario elige con «Abrir…».
    // (Sus proyectos están guardados y los verá cuando los abra.)
    refrescarTodo();
    actualizarEstadoFormulario();
  }

  /* Idiomas: se aplica ANTES de pintar nada, para que toda la pantalla
     salga ya en el idioma elegido. Los módulos que generan texto suelt
     (tablas, mensajes) se vuelven a pintar al cambiar de idioma. */
  function iniciarIdioma() {
    if (!window.MDS || !MDS.i18n) return;
    try {
      MDS.i18n.init();

      /* Al cambiar de idioma hay que REPINTAR todo lo que escribe el
         JavaScript, no solo el HTML que ya estaba en la página.

         Antes solo se llamaba a actualizarEstadoFormulario(), y por eso al
         pasar a catalán se veían unas pantallas en catalán y otras seguían en
         español: las tablas y los avisos que genera el código se quedaban con
         el idioma con el que se pintaron la primera vez.

         Cada una va en su propio try: si una falla, las demás se repintan
         igual y la app no se queda a medias. */
      MDS.i18n.alCambiar(function () {
        var funciones = [
          "actualizarEstadoFormulario",
          "pintarReglamento", "pintarIndiceReglamento",
          "pintarDetalleReglamentos",
          "pintarAnalisis", "pintarFragmentosEnAnalisis", "pintarEncaje",
          "pintarComposicion", "pintarPropuestasAdapt",
          "pintarValidacion", "pintarResultado",
          "pintarTemas", "pintarInfoProyecto", "pintarConsulta",
          "pintarBiblioteca", "pintarFuentes", "biblioPintarInventario",
          "biblioPintarMias",
          "pintarTimeline", "pintarVersion", "pintarCriterios",
          // Mapa de energía: el SVG y la leyenda se generan desde el motor;
          // sin esta línea seguían en el idioma anterior hasta recargar.
          "MDS.motores.mapaEnergia.renderizar",
          // El pie no se pinta con data-i18n: lo escribe este código. Sin
          // esta línea, al cambiar de idioma seguía diciendo «Reglamento: …»
          // en el idioma anterior hasta que pasara algo que lo refrescara.
          "refrescarPie",
          "MDS.multiplay.actualizarPistasUI",
          "MDS.multiplay._refrescarSesiones",
          "MDS.multiplay._limpiarAviso",
          // Paneles MIDI: sus rótulos salen de txt() al montarse y no
          // llevan data-i18n. Se reconstruyen conservando la secuencia
          // cargada (la de transcripción se salta si hay una en curso).
          "MDS.midiUI.rePintar",
          "MDS.transcripcion.rePintar"
        ];
        funciones.forEach(function (nombre) {
          var f, ctx = null;
          try {
            /* El nombre puede ser una ruta («MDS.multiplay.actualizarPistasUI»)
             * o una función suelta. Si es una ruta, hay que llamarla con el
             * objeto al que pertenece: llamarla sin `this` la deja sin contexto
             * y dentro se rompe al leer `this.sesionActual`. */
            var partes = String(nombre).split(".");
            if (partes.length > 1) {
              var obj = window;
              for (var i = 0; i < partes.length - 1; i++) {
                if (!obj || typeof obj[partes[i]] === "undefined") { obj = null; break; }
                obj = obj[partes[i]];
              }
              if (obj) { ctx = obj; f = obj[partes[partes.length - 1]]; }
            } else {
              f = (typeof window[nombre] === "function") ? window[nombre] : null;
            }
          } catch (e) { return; }
          if (typeof f !== "function") return;
          try { if (ctx) f.call(ctx); else f(); } catch (e) {
            if (window.console && console.warn) {
              console.warn("i18n: no se pudo repintar " + nombre, e);
            }
          }
        });
        /* Segunda pasada: el repintado anterior ha generado HTML nuevo con
           data-i18n; aplicar() lo traduce ahora que está en el DOM. */
        try { if (window.MDS && MDS.i18n && typeof MDS.i18n.aplicar === "function") MDS.i18n.aplicar(); } catch (e) {}
      });
    } catch (e) {
      // Si algo falla, la app sigue en español: nunca se queda en blanco.
      console.warn("i18n:", e);
    }
  }

  /* ------------------------------------------------------------------
   * Pestañas en móvil (opción 2B elegida por el usuario)
   *
   * La fila de pestañas se desliza con el dedo (overflow-x: auto). Para que
   * no parezca que la última pestaña visible se corta de casualidad, el
   * borde derecho lleva una sombra de aviso (.pestanas-env::after) MIENTRAS
   * quede contenido a la derecha; al llegar al final se quita, para no
   * señalar «hay más» cuando ya se ve todo. Es solo cosmético: si el
   * observer no existe, la app sigue funcionando igual.
   * ---------------------------------------------------------------- */
  function vigilarPestanasMoviles() {
    var env = document.querySelector(".pestanas-env");
    var fila = document.getElementById("barra-pestanas");
    if (!env || !fila) return;
    var actualizar = function () {
      var queda = fila.scrollWidth - fila.clientWidth - fila.scrollLeft;
      env.classList.toggle("hay-mas", queda > 2);
    };
    fila.addEventListener("scroll", actualizar, { passive: true });
    window.addEventListener("resize", actualizar);
    /* Cambiar de idioma cambia el ancho de los rótulos: se vuelve a mirar. */
    if (window.MutationObserver) {
      new MutationObserver(actualizar).observe(fila, {
        childList: true, subtree: true, characterData: true,
        attributes: true, attributeFilter: ["class", "style"]
      });
    }
    actualizar();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      iniciarIdioma();
      iniciar();
      conectarArrastreGlobal();
      vigilarPestanasMoviles();
    });
  } else {
    iniciarIdioma();
    iniciar();
    conectarArrastreGlobal();
    vigilarPestanasMoviles();
  }

  /* ------------------------------------------------------------------
   * Gancho de pruebas
   *
   * El estado del editor (`ed`) vive dentro de este IIFE, así que desde fuera
   * no hay manera de comprobar si el audio se está reproduciendo de verdad, si
   * la onda se ha calculado o si el cursor va sincronizado. Y «comprobarlo a
   * ojo» en un editor con sonido es precisamente no comprobar nada.
   *
   * Esto NO da comandos: solo devuelve una COPIA de números. No puede cortar,
   * ni borrar, ni escribir en el proyecto. Es un espejo, no un mando.
   * ---------------------------------------------------------------- */
  MDS._editor = function () {
    var E = MDS.motores.editor;
    var REP = MDS.motores.reproductor;
    var MA = MDS.motores.montaje_audio;
    var est = (ed.montaje && E) ? MDS.motores.montaje.estado(ed.montaje) : null;
    return {
      temaId: ed.temaId,
      cursor: ed.estado ? ed.estado.cursor : null,
      duracionEstado: ed.estado ? ed.estado.duracion : null,
      seleccion: ed.estado && ed.estado.seleccion ? {
        ini: ed.estado.seleccion.ini,
        fin: ed.estado.seleccion.fin,
        largo: ed.estado.seleccion.largo
      } : null,
      zoom: ed.estado ? ed.estado.zoom : null,
      ancho: ed.estado ? ed.estado.ancho : null,
      sonando: !!ed.sonando,
      hayEstado: !!ed.estado,
      tieneMontaje: !!ed.montaje,
      /* El AudioBuffer REAL. No se copia: son 60 MB por tema y copiarlo sería
       * peor que mirarlo. Solo se dan los números. */
      bufferOnda: ed.bufferOnda ? {
        duracion: ed.bufferOnda.duration,
        canales: ed.bufferOnda.numberOfChannels,
        muestras: ed.bufferOnda.length,
        muestra: ed.bufferOnda.sampleRate,
        esReal: ed.bufferOnda.duration > 0
      } : null,
      resumenOnda: ed.resumenOnda ? {
        columnas: ed.resumenOnda.columnas,
        montaje: !!ed.resumenOnda.montaje,
        maxAbs: (function () {
          var m = 0, a = ed.resumenOnda.max, b = ed.resumenOnda.min;
          for (var i = 0; i < a.length; i++) {
            if (Math.abs(a[i]) > m) m = Math.abs(a[i]);
            if (Math.abs(b[i]) > m) m = Math.abs(b[i]);
          }
          return Math.round(m * 1000) / 1000;
        })()
      } : null,
      montaje: est ? {
        piezas: est.fragmentos.length,
        duracion: est.duracion,
        cuts: est.fragmentos.map(function (f) {
          return [Math.round(f.ini * 1000) / 1000, Math.round(f.fin * 1000) / 1000,
                  Math.round(f.t0 * 1000) / 1000, Math.round(f.dur * 1000) / 1000,
                  f.silencioso ? 1 : 0, Math.round((f.solape || 0) * 1000) / 1000];
        })
      } : null,
      plan: (ed.montaje && MA) ? (function () {
        var pl = MA.plan(ed.montaje);
        return pl.ok ? { duracion: pl.duracion, piezas: pl.piezas.length } : { ok: false };
      })() : null,
      reproductor: REP ? {
        sonando: REP.sonando(),
        posicion: REP.posicion(),
        relojAudio: REP.contexto() ? REP.contexto().currentTime : null,
        estadoCtx: REP.contexto() ? REP.contexto().state : null
      } : null
    };
  };

  /* ------------------------------------------------------------------
   * Gancho de pruebas de la BIBLIOTECA
   *
   * Igual que `MDS._editor()`: solo devuelve una COPIA de lo que hay en
   * pantalla. No consulta la fuente, no descarga nada y no cambia el estado.
   * Sirve para comprobar en un navegador de verdad que lo que se ve es lo que
   * debe, en vez de mirar una captura y suponer.
   * ---------------------------------------------------------------- */
  MDS._biblioteca = function () {
    var M = bibMotores();
    return {
      vista: BIB.vista,
      fuentes: BIB.fuentes.map(function (f) {
        return { id: f.id, nombre: f.nombre, tipo: f.tipo, estado: f.estado,
                 configurada: f.configurada, aporta: f.aporta,
                 elementos: f.elementos, url_vacia: !f.url,
                 comprobada: f.ultima_comprobacion };
      }),
      fuente_activa: (function () { var a = bibFuenteActiva(); return a ? a.id : null; })(),
      consulta: BIB.consulta,
      inventario: BIB.inventario ? {
        fuente_id: BIB.inventario.fuente_id,
        total: BIB.inventario.total,
        omitidos_sin_id: BIB.inventario.omitidos_sin_id,
        sin_bpm: BIB.inventario.sin_bpm,
        elementos: BIB.inventario.elementos.slice(0, 5).map(function (p) {
          return { clave: p.clave, nombre: p.nombre, aporta: p.aporta,
                   bpm: p.bpm,
                   acceso_fuente: p.procedencia && p.procedencia.acceso_fuente,
                   estado_licencia: p.procedencia && p.procedencia.estado_licencia,
                   licencia: p.procedencia && p.procedencia.licencia,
                   declarada_por: p.procedencia && p.procedencia.declarada_por,
                   mds_verifica: p.procedencia && p.procedencia.mds_verifica };
        })
      } : null,
      /* Qué hay en pantalla ahora, que es lo que de verdad importa. */
      pantalla: {
        lista_items: document.querySelectorAll("#biblio-lista .biblio-item").length,
        lista_mias: document.querySelectorAll("#biblio-lista-mias .biblio-item").length,
        aviso_descarga_visible: !!(($("biblio-aviso-descarga") || {}).hidden === false),
        aviso_descarga_texto: (($("biblio-aviso-contenido") || {}).innerText || "").trim(),
        config_visible: !!(($("biblio-config-caja") || {}).hidden === false),
        estado_texto: (($("biblio-estado") || {}).textContent || "").trim(),
        avisos: (($("biblioteca-avisos") || {}).innerText || "").trim(),
        fuentes_texto: (($("biblioteca-fuentes") || {}).innerText || "").trim()
      },
      proyecto: (function () {
        var p = MDS.proyecto.actual;
        if (!p) return null;
        return {
          nombre: p.nombre,
          temas: (p.musica.temas || []).map(function (t) {
            return { id: t.id, nombre: t.nombre, solo_referencia: !!t.solo_referencia,
                     tiene_audio: !!(t.datos),
                     origen: t.origen ? {
                       fuente: t.origen.fuente_nombre,
                       id_externo: t.origen.id_externo,
                       aporta: t.origen.aporta,
                       estado_licencia: t.origen.procedencia &&
                                        t.origen.procedencia.estado_licencia,
                       licencia: t.origen.procedencia && t.origen.procedencia.licencia,
                       declarada_por: t.origen.procedencia &&
                                      t.origen.procedencia.declarada_por,
                       mds_verifica: t.origen.procedencia &&
                                     t.origen.procedencia.mds_verifica
                     } : null };
          })
        };
      })()
    };
  };

})();

  /* ---------- Importar desde URL (modal) ---------- */

  /* ------------------------------------------------------------------
     Importador desde URL.
     ------------------------------------------------------------------
     Todo el aspecto viene de clases (`.modal-velo`, `.modal-caja`…) que
     usan las variables del tema. Antes esto iba con colores escritos a
     mano en el `style` de cada elemento: con el tema oscuro casaba por
     casualidad y con el de día la caja quedaba negra con letras
     casi blancas encima. Con clases, cambiar `data-tema` lo arregla
     solo.

     Cada botón, además de hacer su trabajo, LLEVA a su destino: no
     basta con guardar en segundo plano y quedarse aquí. La navegación
     se hace con `navegar()`, que es la misma que usan las pestañas. */
  function biblioAbrirImportarUrl() {
    var modal = document.getElementById("biblio-url-modal");

    if (!modal) {
      modal = document.createElement("div");
      modal.id = "biblio-url-modal";
      modal.className = "modal-velo";
      modal.innerHTML =
        '<div class="modal-caja" role="dialog" aria-modal="true">' +
          /* Cabecera con la X de cierre: antes el modal sólo se podía cerrar
             con «Cancelar» (abajo del todo) o con Escape, y no había ninguna X
             visible. La X cierra IGUAL que Cancelar. */
          '<div class="iu-cabecera">' +
            '<h3 data-i18n="biblioteca.importarUrl">Importar desde URL</h3>' +
            '<button type="button" class="iu-cerrar" id="biblio-url-cerrar" ' +
              'aria-label="Cerrar" title="Cerrar">&#10005;</button>' +
          '</div>' +
          '<p class="ayuda" data-i18n="biblioteca.urlPegaEnlace">Pega aquí el enlace del audio.</p>' +
          '<div class="iu-bloque">' +
            '<div class="iu-bloque-t" data-i18n="biblioteca.urlBloqueFuente">Fuente</div>' +
            '<div class="iu-fila-url">' +
              '<input type="url" id="biblio-url-input" class="modal-campo" ' +
                'autocapitalize="off" autocorrect="off" spellcheck="false" ' +
                'placeholder="https://…/cancion.mp3">' +
              '<button type="button" id="biblio-url-comprobar" class="iu-btn-cargar" ' +
                'data-i18n="biblioteca.urlComprobar">Comprobar</button>' +
            '</div>' +
            '<div class="modal-aviso" id="biblio-url-aviso" role="note"></div>' +
          '</div>' +
          /* ---- Identificación musical (sistema universal, v15.17.0) ----
             Se rellena al pulsar Identificar. Muestra la canción, la
             plataforma y UN candidato a la vez con su vista previa cuando
             existe. Nada se descarga desde aquí. */
          '<div class="iu-bloque" id="iu-ident" hidden>' +
            '<div class="iu-bloque-t" data-i18n="biblioteca.urlBloqueIdentifica">Canción identificada</div>' +
            '<div class="iu-id-fila">' +
              '<img class="iu-id-caratula" id="iu-id-caratula" alt="" hidden>' +
              '<div class="iu-id-datos">' +
                '<strong id="iu-id-titulo"></strong>' +
                '<span id="iu-id-artista"></span>' +
                '<span id="iu-id-album" hidden></span>' +
                '<span id="iu-id-duracion" hidden></span>' +
                '<span id="iu-id-plataforma"></span>' +
                '<span id="iu-id-previa" class="ayuda" hidden></span>' +
              '</div>' +
            '</div>' +
            /* Vista previa ESCUCHABLE cuando la plataforma la permite: aquí se
               monta el reproductor que la propia plataforma publica para
               insertar (Spotify devuelve el suyo por oEmbed). Si la fuente no
               tiene reproductor, o el reproductor no llega a cargar, el
               bloque se queda vacío y oculto: la identificación, la
               confirmación y la descarga NO dependen de esto. */
            '<div class="iu-id-embed" id="iu-id-embed" hidden></div>' +
          '</div>' +
          '<div class="iu-bloque" id="iu-candidato" hidden>' +
            '<div class="iu-bloque-t">' +
              '<span id="iu-cand-bloque-t"></span>' +
              '<span id="iu-cand-pos" class="ayuda"></span>' +
            '</div>' +
            '<div class="iu-id-fila">' +
              '<img class="iu-id-caratula" id="iu-cand-caratula" alt="" hidden>' +
              '<div class="iu-id-datos">' +
                '<strong id="iu-cand-titulo"></strong>' +
                '<span id="iu-cand-artista"></span>' +
                '<span id="iu-cand-duracion" hidden></span>' +
                '<span id="iu-cand-fuente"></span>' +
              '</div>' +
            '</div>' +
            '<div class="iu-cand-acciones">' +
              '<button type="button" class="iu-btn iu-btn-principal" id="iu-cand-si" ' +
                'data-i18n="biblioteca.urlCandSi">Sí, es esta</button>' +
              '<button type="button" class="iu-btn" id="iu-cand-no" ' +
                'data-i18n="biblioteca.urlCandNo">No, siguiente</button>' +
            '</div>' +
          '</div>' +
          '<div class="iu-zonas">' +
            /* Con id para poder apagarlo ENTERO: cuando la cancion
               identificada trae su propio reproductor oficial, este bloque
               sobra (si no, el mismo reproductor sale dos veces). */
            '<div class="iu-bloque" id="iu-preview">' +
              '<div class="iu-bloque-t" data-i18n="biblioteca.urlBloquePreview">Previsualización</div>' +
              '<div class="modal-embed" id="biblio-url-embed"></div>' +
            '</div>' +
            '<div class="iu-col-der">' +
              '<div class="iu-bloque">' +
                '<div class="iu-bloque-t" data-i18n="biblioteca.urlBloqueDescargas">Descargas</div>' +
                '<div class="iu-fila">' +
                  '<button type="button" class="iu-btn iu-btn-principal" id="biblio-url-dl-mp3" hidden disabled data-i18n="biblioteca.urlDescargarMp3">Descargar en MP3</button>' +
                  '<button type="button" class="iu-btn" id="biblio-url-dl-video" hidden disabled data-i18n="biblioteca.urlDescargarVideo">Descargar vídeo</button>' +
                '</div>' +
              '</div>' +
              '<div class="iu-bloque">' +
                '<div class="iu-bloque-t" data-i18n="biblioteca.urlBloqueDestinos">Añadir a…</div>' +
                '<div class="iu-fila">' +
                  '<button type="button" class="destino" id="biblio-url-musica" hidden disabled data-i18n="biblioteca.urlBtnMusica">Añadir a Música</button>' +
                  '<button type="button" class="destino" id="biblio-url-editor" hidden disabled data-i18n="biblioteca.urlBtnEditor">Añadir al Editor musical</button>' +
                  '<button type="button" class="destino" id="biblio-url-multipista" hidden disabled data-i18n="biblioteca.urlBtnMultipista">Añadir a Multipista</button>' +
                  '<button type="button" class="destino" id="biblio-url-proyecto" hidden disabled data-i18n="biblioteca.urlBtnProyecto">Añadir al proyecto</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="modal-estado" id="biblio-url-estado" role="status" aria-live="polite"></div>' +
          '<div class="modal-progreso" id="biblio-url-progreso">' +
            '<span class="modal-barra" id="biblio-url-barra"><i></i></span>' +
          '</div>' +
          '<div class="modal-pie">' +
            '<button type="button" id="biblio-url-cancelar" data-i18n="biblioteca.urlCancelar">Cancelar</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
    }

    /* TODO lo que sigue se hace en CADA llamada, no solo al crear la ventana.
       Antes iba dentro del `if (!modal)`, así que la segunda vez que se abría
       el importador estas funciones ya no existían y la ventana se quedaba
       muerta con el error «resetear is not a function»: no había forma de
       cerrar, ni de comprobar, ni de elegir destino. */

      /* ================================================================
         FLUJO UNIVERSAL DE IDENTIFICACIÓN (v15.17.0)
         ----------------------------------------------------------------
         Pegar un enlace NUNCA descarga. El botón identifica la canción,
         muestra sus datos y los candidatos; sólo «Sí, es esta» llama a
         `iniciar()`, que es el motor de importación de siempre.
         ================================================================ */
      var iuIdent = modal.querySelector("#iu-ident");
      var iuCand = modal.querySelector("#iu-candidato");
      var el = function (id) { return modal.querySelector(id); };

      function iuTexto(node, txt) {
        if (!node) return;
        node.textContent = txt || "";
        node.hidden = !txt;
      }

      function iuDuracion(seg) {
        if (!seg) return "";
        var m = Math.floor(seg / 60), s = Math.round(seg % 60);
        return m + ":" + (s < 10 ? "0" : "") + s;
      }

      /* Pinta el bloque de la canción identificada. Si la plataforma no da
         vistas previas, lo dice: la información se muestra igual. */
      function pintarIdentificacion(op) {
        if (!op) { if (iuIdent) iuIdent.hidden = true; return; }
        var m = op.metadatos || {};
        /* Titulo del bloque: en las redes sociales lo que se identifica es
           el CONTENIDO del enlace (leyenda y cuenta); la cancion es otra
           cosa y sale en el candidato. Confundirlos era el defecto. */
        var tituloBloque = el("#iu-ident .iu-bloque-t");
        if (tituloBloque) {
          var social = (op.plataforma === "tiktok" || op.plataforma === "instagram");
          tituloBloque.textContent = social
            ? T("biblioteca.idContenidoSocial", "Contenido del enlace")
            : T("biblioteca.urlBloqueIdentifica", "Canción identificada");
        }
        if (iuIdent) iuIdent.hidden = false;
        var car = el("#iu-id-caratula");
        if (car) {
          if (m.caratula) { car.src = m.caratula; car.hidden = false; }
          else { car.hidden = true; }
        }
        iuTexto(el("#iu-id-titulo"), m.titulo || "(\u2014)");
        iuTexto(el("#iu-id-artista"), m.artista);
        iuTexto(el("#iu-id-album"), m.album);
        iuTexto(el("#iu-id-duracion"), iuDuracion(m.duracion));
        /* El dominio, no la URL entera: una dirección larga y sin cortar
           estiraba la cuadrícula y en móvil se salía de la pantalla. */
        var dominio = "";
        try { dominio = m.enlace ? new URL(m.enlace).hostname : ""; }
        catch (e) { dominio = ""; }
        iuTexto(el("#iu-id-plataforma"),
                (op.nombrePlataforma || op.plataforma || "") +
                (dominio ? " · " + dominio : "") +
                (m.tipo ? " · " + m.tipo : ""));
        /* Reproductor incrustado, sólo si la fuente lo permite Y tiene URL de
           inserción. Se monta con createElement (nada de innerHTML con
           cadenas de la red). Un iframe que no carga no bloquea nada: los
           botones de confirmar y rechazar no cuelgan de él. */
        var cajaEmbed = el("#iu-id-embed");
        var hayReproductor = false;
        if (cajaEmbed) {
          cajaEmbed.hidden = true;
          while (cajaEmbed.firstChild) cajaEmbed.removeChild(cajaEmbed.firstChild);
          var I = window.MDS && MDS.importadorUrl;
          var urlEmbed = (I && I.embedUrl) ? I.embedUrl(op.url || "") : null;
          /* Algunas plataformas (Bandcamp) no llevan el identificador en la
             dirección: el servidor lo descubre en su página pública y lo
             manda listo. Si el cliente no sabe construir el reproductor, se
             usa ESE. */
          if (!urlEmbed && m.reproductor) urlEmbed = m.reproductor;
          if (op.capacidades && op.capacidades.previa && urlEmbed) {
            try {
              var f = document.createElement("iframe");
              f.src = urlEmbed;
              f.title = T("biblioteca.idPreviaTitulo",
                "Vista previa de la canción identificada");
              f.className = "iu-id-iframe";
              /* El vídeo no es una tira de 152 px: se respeta su 16:9 a un
                 ancho manejable, centrado en el bloque. */
              var conectorUrl = (I.detectar && I.detectar(op.url || "")) || null;
              if (conectorUrl && (conectorUrl.id === "youtube" ||
                                  conectorUrl.id === "vimeo")) {
                f.className += " iu-iframe-video";
              }
              f.setAttribute("frameborder", "0");
              f.setAttribute("allow",
                "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture");
              f.setAttribute("allowfullscreen", "");
              f.loading = "lazy";
              cajaEmbed.appendChild(f);
              cajaEmbed.hidden = false;
              hayReproductor = true;
            } catch (e) { /* sin reproductor: se sigue sin él */ }
          }
          /* Sin widget oficial pero con vista previa de catálogo (TIDAL,
             Amazon Music, plan B de Apple y Deezer): se escucha con el
             reproductor de audio del navegador, que es de fiar y no depende
             de que un iframe ajeno quiera cargar. */
          if (!hayReproductor && m.previa) {
            try {
              var a = document.createElement("audio");
              a.src = m.previa;
              a.controls = true;
              a.preload = "none";
              a.className = "iu-id-audio";
              a.title = T("biblioteca.idPreviaTitulo",
                "Vista previa de la canción identificada");
              cajaEmbed.appendChild(a);
              cajaEmbed.hidden = false;
              hayReproductor = true;
            } catch (e) { /* sin reproductor: se sigue sin él */ }
          }
          /* Ni widget ni audio: se dice POR QUÉ, no se deja una tarjeta
             vacía que parece un fallo. */
          if (!hayReproductor) notaSinPrevia();
        }

        /* La línea informativa va al final, cuando ya se sabe si de verdad
           hay algo que escuchar. */
        var previa = el("#iu-id-previa");
        if (previa) {
          if (hayReproductor) {
            previa.textContent = T("biblioteca.idPreviaSi",
              "Puedes escuchar una vista previa aquí mismo.");
          } else {
            previa.textContent = T("biblioteca.idPreviaNo",
              "Vista previa no disponible en esta plataforma. Puedes "
              + "identificar la canción por sus datos y elegir un candidato "
              + "de otra fuente.");
          }
          previa.hidden = false;
        }
      }

      /* Nota dentro del bloque de la canción: explica que esta fuente no
         publica reproductor. Se usa cuando la identificación SÍ ha funcionado
         (hay título y carátula) pero no hay nada que escuchar. */
      function notaSinPrevia() {
        var caja = el("#iu-id-embed");
        if (!caja) return;
        while (caja.firstChild) caja.removeChild(caja.firstChild);
        var p = document.createElement("p");
        p.className = "iu-sin-previa";
        p.textContent = T("biblioteca.idSinPrevia",
          "Esta fuente no publica un reproductor para insertar. Abajo tienes "
          + "los datos de la canción y los candidatos para descargar.");
        caja.appendChild(p);
        caja.hidden = false;
      }

      /* Pinta UN candidato. `pos` es para saber si quedan más. */
      function pintarCandidato(c, pos, total) {
        if (!iuCand) return;
        if (!c) {
          iuCand.hidden = true;
          decir(T("biblioteca.idSinCandidatos",
            "No quedan más candidatos. No se descarga nada automáticamente."),
            "mal");
          return;
        }
        iuCand.hidden = false;
        iuTexto(el("#iu-cand-bloque-t"),
                T("biblioteca.idCandidato", "Candidato"));
        iuTexto(el("#iu-cand-pos"),
                total > 1 ? (pos + " de " + total) : "");
        var car = el("#iu-cand-caratula");
        if (car) {
          if (c.caratula) { car.src = c.caratula; car.hidden = false; }
          else { car.hidden = true; }
        }
        iuTexto(el("#iu-cand-titulo"), c.titulo || "(\u2014)");
        iuTexto(el("#iu-cand-artista"), c.artista);
        iuTexto(el("#iu-cand-duracion"), iuDuracion(c.duracion));
        iuTexto(el("#iu-cand-fuente"),
                T("biblioteca.idFuente", {f: c.fuente || ""}, "Fuente: {f}"));
        /* «No, siguiente» NO se apaga nunca. Antes se deshabilitaba al llegar
           al último candidato y el usuario se quedaba atrapado en él sin ninguna
           explicación. Ahora siempre puede rechazarlo: entonces se dice claro
           que no quedan más candidatos y no se descarga nada. */
      }

      /* Identificar: muestra datos y candidatos. No descarga nada. */
      function identificarEnlace() {
        var I = window.MDS && MDS.importadorUrl;
        if (!I || !I.identificar) return;
        var url = input.value.trim();
        if (!url) {
          decir(T("biblioteca.urlPegaEnlace", "Pega aqu\u00ed el enlace del audio."),
                "mal");
          return;
        }
        btnComprobar.disabled = true;
        decir(T("biblioteca.idIdentificando", "Identificando la canción…"),
              "carga");
        ponerBarra(8, "");
        I.identificar(url).then(function (op) {
          btnComprobar.disabled = false;
          ponerBarra(100, "lista");
          pintarIdentificacion(op);
          /* La canción identificada trae SU reproductor oficial (Spotify por
             oEmbed, etc.). Si además se montara el de la comprobación vieja,
             el usuario vería el mismo reproductor dos veces. Cuando la
             identificación ofrece previa, el bloque viejo se apaga ENTERO
             (con su titulo incluido) y las zonas pasan a una columna; si la
             identificacion no ofrece previa, se deja lo que habia. */
          var cajaEmbedNueva = el("#iu-id-embed");
          if (cajaEmbedNueva && !cajaEmbedNueva.hidden && cajaEmbedNueva.firstChild) {
            if (embedContainer) {
              pararReproductor();
              embedContainer.style.display = "none";
              embedContainer.innerHTML = "";
              embedContainer.dataset.urlEmbed = "";
              embedContainer.dataset.suceso = "";
            }
            previaAbajo(false);
          }
          var total = (op.candidatos || []).length;
          pintarCandidato(op.candidatos[0], 1, total);
          decir(T("biblioteca.idIdentificada",
            "Canción identificada. Confirma el candidato correcto para "
            + "importarlo."), "ok");
          abrirDestinos(false);
        }).catch(function (e) {
          btnComprobar.disabled = false;
          ponerBarra(0, "error");
          if (iuIdent) iuIdent.hidden = true;
          if (iuCand) iuCand.hidden = true;
          var msg = (e && e.message) || String(e);
          decir(msg, "mal");
        });
      }

      /* «S\u00ed, es esta»: confirma y llama al motor de siempre. */
      function confirmarEImportar() {
        var I = window.MDS && MDS.importadorUrl;
        if (!I || !I.confirmarCandidato) return;
        var c = I.confirmarCandidato();
        if (!c) return;
        /* El diálogo del candidato se cierra EN EL ACTO: la persona ya
           decidió, dejar «Sí, es esta» / «No, siguiente» en pantalla
           invitaba a volver a decidir sobre una elección cerrada (era el
           defecto de la primera y la segunda opción). */
        if (iuCand) iuCand.hidden = true;
        decir(T("biblioteca.idConfirmado",
          {t: c.titulo || ""}, "Confirmado: {t}. Descargando…"), "carga");
        /* Aqu\u00ed se reutiliza TODO el motor actual: mismo trabajo, mismo
           progreso, misma cancelaci\u00f3n y mismos destinos. */
        var url = c.enlace;
        /* La identidad del candidato confirmado viaja CON la descarga: el
           titulo guardado y el origen salen de lo que la persona vio y
           confirmo, no de lo que la fuente de descarga diga por su cuenta.
           `plataformaOrigen` es la plataforma del enlace original (Spotify,
           Apple Music...), que puede no ser la del candidato. */
        var opActual = I.operacionActual ? I.operacionActual() : null;
        btnComprobar.disabled = true;
        abrirDestinos(false);
        abrirDescargas(false);
        ponerBarra(2, "");
        var reloj = setInterval(function () {
          var st = I.estado && I.estado();
          if (!st) return;
          textoProgreso.textContent = st.progreso || "";
          ponerBarra(st.buffer ? 100 : (st.pct || 0),
                     st.buffer ? "lista" : "");
        }, 250);
        I.iniciar(url, {
          candidato: c,
          plataformaOrigen: (opActual && opActual.plataforma) || ""
        }).then(function (st) {
          clearInterval(reloj);
          btnComprobar.disabled = false;
          ponerBarra(100, "lista");
          textoProgreso.textContent = "";
          decir(T("biblioteca.urlListoParaElegir",
            "Audio descargado y analizado. Elige dónde va:") +
                (st && st.titulo ? " \u00ab" + st.titulo + "\u00bb" : ""), "ok");
          abrirDestinos(true);
          abrirDescargas(true);
        }).catch(function (e) {
          clearInterval(reloj);
          btnComprobar.disabled = false;
          textoProgreso.textContent = "";
          ponerBarra(0, "error");
          var msg = (e && e.message) || String(e);
          if (msg === "PROVEEDOR_DESCONOCIDO") {
            decir(T("biblioteca.urlInvalida", "Eso no es una URL v\u00e1lida."),
                  "mal");
          } else if (msg.indexOf("PROVEEDOR_NO_COMPATIBLE") === 0) {
            decir(T("biblioteca.urlNoCompatible",
              "Esta fuente no deja obtener el audio por una v\u00eda autorizada."),
              "mal");
          } else if (msg === "CANCELADO") {
            decir("", "");
          } else {
            decir(msg, "mal");
          }
        });
      }

      /* \u00abNo, siguiente\u00bb: rechaza y avanza sin perder el contexto. */
      function siguienteCandidato() {
        var I = window.MDS && MDS.importadorUrl;
        if (!I || !I.rechazarCandidato) return;
        var c = I.rechazarCandidato();
        var op = I.operacionActual && I.operacionActual();
        var total = op ? (op.candidatos || []).length : 0;
        var pos = op ? (op.indice + 1) : 0;
        pintarCandidato(c, pos, total);
      }

      var btnIdentificar = el("#biblio-url-comprobar");
      if (btnIdentificar && !btnIdentificar.dataset.universal) {
        btnIdentificar.dataset.universal = "1";
        btnIdentificar.textContent = T("biblioteca.urlComprobar", "Comprobar");
      }
      var btnSi = el("#iu-cand-si");
      var btnNo = el("#iu-cand-no");
      if (btnSi) btnSi.onclick = confirmarEImportar;
      if (btnNo) btnNo.onclick = siguienteCandidato;
    var input = modal.querySelector("#biblio-url-input");
    var estado = modal.querySelector("#biblio-url-estado");
    var progreso = modal.querySelector("#biblio-url-progreso");
    var barra = modal.querySelector("#biblio-url-barra");
    var relleno = barra.querySelector("i");
    var embedContainer = modal.querySelector("#biblio-url-embed");
    var bloquePrevia = modal.querySelector("#iu-preview");
    var zonas = modal.querySelector(".iu-zonas");
    var avisoYouTube = modal.querySelector("#biblio-url-aviso");
    /* Muestra u oculta el aviso de YouTube.
     *
     * Sale SOLO cuando lo pegado es de YouTube, y se va en cuanto se borra la
     * URL o se pega una de otra plataforma. No bloquea nada: la operacion sigue
     * adelante igual, solo que con el texto a la vista.
     */
    function avisoYoutube(mostrar) {
      if (!avisoYouTube) return;
      avisoYouTube.className = "modal-aviso" + (mostrar ? " visible" : "");
      avisoYouTube.textContent = "";
      if (!mostrar) return;
      /* El texto se monta con el DOM y no con innerHTML a proposito. Esta
       * ventana vive FUERA del IIFE principal de app.js (asi la dejo una
       * modificacion anterior), asi que aqui no existe la funcion `esc` que usan
       * el resto de la aplicacion: llamarla aqui reventaba con
       * «esc is not defined» y el aviso se quedaba con la caja puesta pero
       * vacia. Con textContent no hace falta escapar nada, porque el texto se
       * pone como texto y no como HTML. */
      var fuerte = document.createElement("strong");
      fuerte.textContent = T("biblioteca.urlAvisoYoutubeTitulo", "ATENCIÓN");
      avisoYouTube.appendChild(fuerte);
      avisoYouTube.appendChild(document.createTextNode(" "));
      avisoYouTube.appendChild(document.createTextNode(
        T("biblioteca.urlAvisoYoutube",
          "Estás intentando obtener audio de un vídeo de YouTube. Las condiciones de "
          + "YouTube y la normativa aplicable en tu país pueden restringir la extracción "
          + "de audio. Continúa únicamente si tienes autorización para hacerlo. Esta "
          + "función se utiliza para fines de investigación y su uso es responsabilidad "
          + "del usuario.")));
    }
    var btnCancelar = modal.querySelector("#biblio-url-cancelar");
    var btnComprobar = modal.querySelector("#biblio-url-comprobar");
    var btnMusica = modal.querySelector("#biblio-url-musica");
    var btnEditor = modal.querySelector("#biblio-url-editor");
    var btnMultipista = modal.querySelector("#biblio-url-multipista");
    var btnProyecto = modal.querySelector("#biblio-url-proyecto");

    if (!progreso.querySelector("#biblio-url-progreso-txt")) {
      var t0 = document.createElement("span");
      t0.id = "biblio-url-progreso-txt";
      progreso.insertBefore(t0, barra);
    }
    var textoProgreso = progreso.querySelector("#biblio-url-progreso-txt");
    var DESTINOS = [btnMusica, btnEditor, btnMultipista, btnProyecto];
    var btnDlMp3 = modal.querySelector("#biblio-url-dl-mp3");
    var btnDlVideo = modal.querySelector("#biblio-url-dl-video");

    /* Descarga local de un Blob. Se define aquí porque este bloque vive fuera
       del IIFE principal de app.js y no alcanza la función `descargar` de
       dentro. Es el mismo patrón: enlace temporal, clic y liberar. */
    function descargarBlob(blob, nombre) {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      document.body.removeChild(a);
    }

    /* Nombre de archivo seguro a partir del título o del propio enlace. */
    function nombreDescarga(ext) {
      var st = window.MDS && MDS.importadorUrl && MDS.importadorUrl.estado
        ? MDS.importadorUrl.estado() : null;
      var base = (st && (st.titulo || st.nombre)) || "audio-importado";
      base = String(base).replace(/[^\w\- ]+/g, "_").trim().slice(0, 60) || "audio-importado";
      return base + "." + ext;
    }

    /* ¿Se puede ofrecer MP3? Solo si hay audio decodificado Y el codificador
       LAME está cargado. El vídeo NO se ofrece: el importador solo obtiene
       audio, así que no habría nada que entregar. */
    function puedeMp3() {
      var st = window.MDS && MDS.importadorUrl && MDS.importadorUrl.estado
        ? MDS.importadorUrl.estado() : null;
      var E = window.MDS && MDS.motores && MDS.motores.exportacion;
      return !!(st && st.buffer && E && E.disponibleMp3 && E.disponibleMp3());
    }

    function puedeVideo() {
      var st = window.MDS && MDS.importadorUrl && MDS.importadorUrl.estado
        ? MDS.importadorUrl.estado() : null;
      var I = window.MDS && MDS.importadorUrl;
      var conector = st && st.conector ? st.conector : (I && I.estado && I.estado() && I.estado().conector);
      /* YouTube también puede entregar vídeo: el servidor lo combina con
         FFmpeg. Los directos (.mp4…) ya lo son por naturaleza. Vimeo y
         SoundCloud no tienen vía de descarga, así que quedan fuera. */
      var conVideo = conector && (conector.id === "video" || conector.id === "youtube");
      return !!(conVideo);
    }
    function abrirDescargas(abrir) {
      if (!btnDlMp3) return;
      var mp3 = !!abrir && puedeMp3();
      btnDlMp3.hidden = !mp3;
      btnDlMp3.disabled = !mp3;
      /* El vídeo solo se ofrece si la fuente es un archivo de vídeo directo
         y accesible (con CORS). En caso contrario, el botón se queda
         DESACTIVADO con una explicación. */
      if (btnDlVideo) {
        var video = !!abrir && puedeVideo();
        btnDlVideo.hidden = false;
        btnDlVideo.disabled = !video;
        if (video) btnDlVideo.title = "";
        else btnDlVideo.title = T("biblioteca.urlVideoNoDisponible",
          "No disponible: esta fuente no es un vídeo descargable.");
      }
    }

    function ponerBarra(pct, clase) {
      relleno.style.width = Math.max(0, Math.min(100, pct || 0)) + "%";
      barra.className = "modal-barra" + (clase ? " " + clase : "");
    }
    function decir(texto, tipo) {
      estado.textContent = texto || "";
      estado.className = "modal-estado" + (tipo ? " " + tipo : "");
    }
    function abrirDestinos(abrir) {
      DESTINOS.forEach(function (b) { b.hidden = !abrir; b.disabled = !abrir; });
    }
    /* Apaga el reproductor de la cancion identificada: audio de catalogo
       (TIDAL, Amazon Music, plan B de Apple y Deezer) y reproductores
       insertados (Spotify, Apple, Deezer, TIDAL, Bandcamp, Mixcloud...).

       Si no, al cerrar el modal, pegar otro enlace o reiniciar el importador
       la musica seguiba sonando, y quedaba un iframe a medias (0x0) que
       ademas hacia el bloque invisible. Se vacia el contenedor entero: la
       siguiente identificacion lo vuelve a montar desde cero. */
    function pararPreviaNueva() {
      var caja = el("#iu-id-embed");
      if (!caja) return;
      while (caja.firstChild) {
        var n = caja.firstChild;
        if (n.tagName === "AUDIO") { try { n.pause(); n.removeAttribute("src"); } catch (e) {} }
        caja.removeChild(n);
      }
    }

    /* Enciende o apaga el bloque de «Previsualizacion» de abajo. Se apaga
       cuando la cancion identificada trae su propio reproductor oficial
       (Spotify por oEmbed y demas): si no, el mismo reproductor sale dos
       veces. Las zonas pasan a una sola columna para no dejar un hueco
       vacio donde estaba el bloque. */
    function previaAbajo(ver) {
      if (bloquePrevia) bloquePrevia.hidden = !ver;
      if (zonas) zonas.classList[ver ? "remove" : "add"]("solo-der");
    }
    function cerrar() {
      pararPreviaNueva();
      modal.style.display = "none";
      if (window.MDS && MDS.importadorUrl) MDS.importadorUrl.limpiar();
    }
    function resetear() {
      pararReproductor();
      pararPreviaNueva();
      /* La cancion y el candidato de la vez anterior SE VAN: si no, al
         reabrir el importador quedaba a la vista el resultado anterior con
         el campo vacio, y parecia que la identificacion seguia viva. */
      if (iuIdent) iuIdent.hidden = true;
      if (iuCand) iuCand.hidden = true;
      input.value = "";
      decir("", "");
      textoProgreso.textContent = "";
      ponerBarra(0, "");
      pararReproductor();
      embedContainer.style.display = "none";
      embedContainer.innerHTML = "";
      embedContainer.dataset.urlEmbed = "";
      embedContainer.dataset.suceso = "";
      avisoYoutube(false);
      abrirDestinos(false);
      abrirDescargas(false);
      /* El bloque de previsualizacion vuelve a su sitio: se habia apagado
         porque la cancion identificada traia su propio reproductor. */
      previaAbajo(true);
      if (window.MDS && MDS.importadorUrl) MDS.importadorUrl.limpiar();
    }

    /* ---------- Previsualización del reproductor ----------
     *
     * Antes se metía un `<iframe>` y se daba por hecho que iba a sonar. Cuando
     * no sonaba se quedaba un cuadro negro con el aviso de YouTube dentro y
     * nada más: ni se sabía por qué, ni había forma de reintentarlo.
     *
     * Ahora se comprueba el enlace ANTES de enseñarlo, con la ficha pública de
     * la plataforma (`comprobarEnlace`), y se distinguen tres situaciones que
     * antes salían todas igual:
     *
     *   · el vídeo está bien y se puede ver aquí -> reproductor normal;
     *   · el vídeo está bien pero la página se sirve desde una IP -> YouTube no
     *     lo reproduce aquí, y se dice por qué y desde dónde sí;
     *   · el vídeo no existe, es privado o su dueño quitó la inserción -> no se
     *     monta un reproductor que va a fallar.
     *
     * Además se enciende la API del reproductor (`enablejsapi=1`) para estar
     * enterado de los errores reales, y se ofrece reintentar. */

    /* Apaga el reproductor anterior: su escuchas y su temporizador. Sin esto, un
       `postMessage` del vídeo anterior podría pintar el error en el nuevo.
     *
     * Se quitan el `<iframe>` y el aviso de fallo, pero NO el recuadro con la
     * explicación (`.modal-embed-ip`): ese sigue siendo cierto tras reintentar
     * y es justo lo que el usuario necesita leer. */
    function pararReproductor() {
      if (ESCUCHA_REPRO) { document.removeEventListener("message", ESCUCHA_REPRO); ESCUCHA_REPRO = null; }
      if (!embedContainer) return;
      Array.prototype.slice.call(embedContainer.querySelectorAll("iframe, .modal-embed-error"))
        .forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    }

    var ESCUCHA_REPRO = null;
    function escucharReproductor(destino) {
      if (ESCUCHA_REPRO) document.removeEventListener("message", ESCUCHA_REPRO);
      ESCUCHA_REPRO = function (ev) {
        if (!destino) return;
        /* Solo mensajes del propio reproductor: si no, cualquier iframe de la
           página podría disparar el aviso de error. */
        if (ev.source !== destino.contentWindow) return;
        var d = ev.data;
        if (!d || typeof d !== "object") return;
        if (d.event === "onReady" || d.event === "initialDelivery") destino.dataset.listo = "1";
        /* `onError` es el aviso real del reproductor (vídeo que no admite
           inserción, retirado, restringido por edad…). */
        if (d.event === "onError") {
          var codigo = (d.info && d.info.errorCode !== undefined) ? d.info.errorCode : "?";
          destino.dataset.errorReproductor = String(codigo);
          explicarFalloReproductor(destino, String(codigo));
        }
      };
      document.addEventListener("message", ESCUCHA_REPRO);
    }

    /* Un fallo del reproductor no se tapa: se explica. */
    function explicarFalloReproductor(cont, codigo) {
      if (!cont) return;
      var caja = cont.querySelector(".modal-embed-error");
      if (caja) caja.remove();
      caja = document.createElement("div");
      caja.className = "modal-embed-error";
      var p = document.createElement("p");
      p.textContent = T("biblioteca.urlReproductorFallo",
        "El vídeo no se ha podido reproducir aquí.");
      var d = document.createElement("p");
      d.className = "modal-embed-error-detalle";
      /* Solo se llega aquí cuando el reproductor ha mandado un error de
         verdad, así que siempre hay código que enseñar. */
      d.textContent = T("biblioteca.urlReproductorFalloCodigo",
        { n: codigo === "-" ? "—" : codigo }, "Motivo: {n}")
        + (codigo && codigo !== "-" ? " (" + codigo + ")" : "");
      var b = document.createElement("button");
      b.type = "button";
      b.className = "modal-embed-reintentar";
      b.textContent = T("biblioteca.urlReintentar", "Reintentar");
      b.addEventListener("click", function () { montarReproductor(cont); });
      caja.appendChild(p); caja.appendChild(d); caja.appendChild(b);
      cont.appendChild(caja);
      if (cont.dataset.suceso === "ip") {
        var n = document.createElement("p");
        n.className = "modal-embed-error-detalle";
        n.textContent = T("biblioteca.urlReproductorIpRepite",
          "Sigue igual porque la página se sirve desde una IP. Ábrela con «localhost» para verlo.");
        caja.appendChild(n);
      }
    }

    /* Monta el `<iframe>` y engancha el escuchas de errores.
     *
     * El iframe se arma con `createElement` y `setAttribute`, no con
     * `innerHTML`: aquí no existe la función `esc` que sí usa el resto de la
     * aplicación (esta ventana quedó fuera del IIFE principal), y meter la URL
     * en una cadena de HTML sería justo el punto donde un enlace con comillas
     * podría romper el diálogo. Con atributos, el valor va tal cual. */
    function montarReproductor(cont, conApi) {
      if (!cont || !cont.dataset.urlEmbed) return;
      pararReproductor();
      var base = cont.dataset.urlEmbed;
      var src = base + (conApi === false ? "" :
        ((base.indexOf("?") >= 0 ? "&" : "?") + "enablejsapi=1"));
      var f = document.createElement("iframe");
      f.setAttribute("src", src);
      f.setAttribute("title", T("biblioteca.urlReproductorTitulo", "Reproductor"));
      f.setAttribute("allowfullscreen", "");
      f.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
      f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      cont.appendChild(f);
      if (conApi === false) return;
      escucharReproductor(f);
      /* NO se deduce un fallo por «ha pasado el tiempo y no ha llegado ningún
         aviso». Se comprobó que, en este entorno, el reproductor de YouTube
         correctamente vídeo SÍ y SÍ llega su `initialDelivery`, y aun así no
         llega ni un solo mensaje: temporizar aquí habría shouted «no se ha
         podido reproducir» sobre un vídeo que se estaba viendo bien, que es
         justo el defecto que se vino a arreglar. Aquí solo se hace caso cuando
         el reproductor dice algo, y el resto de los casos se detectan antes,
         con datos (oEmbed y la dirección de la página). */
    }

    /* ¿Dónde se puede ver este vídeo? Cuando la página va por IP no es aquí, y
       se da el enlace en vez de dejar al usuario adivinando. */
    function enlaceAlternativo() {
      var origen = location.origin || "";
      if (!origen) return null;
      return origen.replace(/^https?:\/\/(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])(:\d+)?/i,
        function (todo, host) {
          return "http://localhost" + (todo.split(":").length > 2 ? ":" + todo.split(":")[2] : "");
        });
    }

    /* Pega una URL y enseña lo que corresponda. */
    function detectarYMostrar() {
      var url = input.value.trim();
      /* Si ya hay una cancion identificada en pantalla, cambiar el enlace la
         invalida: se vuelve al estado de origen (sin cancion ni candidato)
         para no poder confirmar algo que ya no corresponde a lo que se va
         a bajar, y el bloque de previsualizacion recupera su sitio. */
      if (iuIdent && !iuIdent.hidden) {
        iuIdent.hidden = true;
        if (iuCand) iuCand.hidden = true;
        abrirDestinos(false);
        abrirDescargas(false);
        previaAbajo(true);
        if (window.MDS && MDS.importadorUrl) MDS.importadorUrl.limpiar();
      }
      pararReproductor();
      pararPreviaNueva();
      if (!url) {
        decir("", "");
        avisoYoutube(false);
        embedContainer.style.display = "none";
        return;
      }
      var I = window.MDS && MDS.importadorUrl;
      if (!I) { decir(T("biblioteca.urlNoDisponible", "El importador no está disponible."), "mal"); return; }
      var conector = I.detectar(url);
      if (!conector) {
        decir(T("biblioteca.urlInvalida", "Eso no es una URL válida."), "mal");
        embedContainer.style.display = "none";
        return;
      }

      var textoFuente = conector.id === "youtube" ? T("biblioteca.urlYoutube", "")
        : conector.id === "vimeo" ? T("biblioteca.urlVimeo", "")
        : T("biblioteca.urlSoundcloud", "");
      var recibido = T("biblioteca.urlDetectada", "Enlace recibido");

      /* Sin reproductor propio (un enlace directo a un MP3, por ejemplo): se
         reconoce la fuente y no se monta nada. */
      if (!I.embedUrl || !I.embedUrl(url)) {
        embedContainer.style.display = "none";
        avisoYoutube(conector.id === "youtube");
        if (conector.id === "video") {
          decir(recibido + " — " + T("biblioteca.urlDirectaVideo", "Enlace directo a un archivo de vídeo."), "carga");
        } else {
          decir(recibido + " — " + T("biblioteca.urlDirecta", "Enlace directo a un archivo de audio."), "carga");
        }
        return;
      }

      avisoYoutube(conector.id === "youtube");

      /* Comprobación asíncrona: el texto sale ya para que no parezca que la
         ventana está muerta, y el reproductor se monta al saber el resultado. */
      decir(recibido + " — " + T("biblioteca.urlComprobandoEnlace",
        "Comprobando si se puede mostrar aquí…"), "carga");
      embedContainer.style.display = "block";
      embedContainer.dataset.suceso = "";

      if (!I.comprobarEnlace) {                       /* red de seguridad */
        embedContainer.dataset.urlEmbed = I.embedUrl(url);
        montarReproductor(embedContainer, false);
        decir(recibido + " — " + textoFuente, "carga");
        return;
      }

      var TOKEN = (window.__mdsUrlToken = (window.__mdsUrlToken || 0) + 1);
      I.comprobarEnlace(url).then(function (r) {
        /* Mientras se comprobaba, el usuario pudo pegar otra cosa. */
        if (window.__mdsUrlToken !== TOKEN) return;
        if (input.value.trim() !== url) return;
        if (!r || r.estado === "sin-preview") {
          embedContainer.style.display = "none";
          decir(recibido + " — " + T("biblioteca.urlDirecta",
            "Enlace directo a un archivo de audio."), "carga");
          return;
        }
        if (r.estado === "vacio") {
          /* Ni se monta: un reproductor de un vídeo que no existe solo enseña
             un error de YouTube sin contexto. */
          embedContainer.style.display = "none";
          decir(recibido + " — " + T("biblioteca.urlNoInsertable",
            "Ese vídeo no se puede insertar: puede ser privado, haber desaparecido "
            + "o tener prohibida la reproducción fuera de YouTube."), "mal");
          return;
        }
        if (r.estado === "ip") {
          /* El vídeo está bien. Lo que no cuadra es dónde se aloja la página. */
          embedContainer.dataset.suceso = "ip";
          embedContainer.dataset.urlEmbed = r.url;
          montarReproductor(embedContainer);
          var alt = enlaceAlternativo();
          var msg = T("biblioteca.urlPreviewIpAviso",
            "El vídeo está bien, pero YouTube no lo reproduce en páginas servidas "
            + "desde una IP.");
          if (alt) {
            /* `T` admite variable y texto de reserva a la vez: el tercer
               argumento. Sin él se imprimiría literally «{a}». */
            msg += " " + T("biblioteca.urlPreviewIpEnlace", { a: alt },
              "Puedes verlo en {a}.");
          }
          decir(msg, "carga");
          var av = document.createElement("div");
          av.className = "modal-aviso visible modal-embed-ip";
          av.textContent = msg;
          if (alt) {
            var a = document.createElement("a");
            a.href = alt;
            a.textContent = alt.replace(/^https?:\/\//, "");
            a.className = "modal-embed-ip-enlace";
            av.appendChild(document.createTextNode(" "));
            av.appendChild(a);
          }
          var previo = embedContainer.querySelector(".modal-embed-ip");
          if (previo) previo.remove();
          embedContainer.appendChild(av);
          /* El vídeo es válido y se puede importar: los destinos se habilitan
             igual que con «ok». Lo único que no funciona aquí es la
             previsualización, y eso ya se ha explicado arriba. */
          abrirDestinos(true);
          return;
        }
        embedContainer.dataset.suceso = "ok";
        embedContainer.dataset.urlEmbed = r.url;
        montarReproductor(embedContainer);
        decir(recibido + " — " + textoFuente, "carga");
        abrirDestinos(true);
      }).catch(function () {
        if (window.__mdsUrlToken !== TOKEN) return;
        /* Si ni siquiera se pudo comprobar, no se tapa nada: se muestra el
           reproductor y que sea el propio reproductor el que lo diga. */
        embedContainer.dataset.urlEmbed = I.embedUrl(url);
        montarReproductor(embedContainer, false);
        decir(recibido + " — " + textoFuente, "carga");
      });
    }

    /* ---- Ir a cada destino ----
       Se espera a que el destino termine ANTES de navegar. Si falla, se dice y
       se queda donde estaba; si va, se lleva a la pantalla de ese destino. */
    function irA(destino) {
      var I = window.MDS && MDS.importadorUrl;
      if (!I) return;
      var st = I.estado();
      if (!st || !st.bytes) {
        decir(T("biblioteca.urlSinAudio", "No hay audio descargado."), "mal");
        return;
      }
      DESTINOS.forEach(function (b) { b.disabled = true; });
      decir(T("biblioteca.urlPreparando", "Guardando…"), "carga");
      textoProgreso.textContent = "";

      /* Validación de proyecto: los destinos que dependen de él comprueban
         que hay uno activo ANTES de ejecutar nada. El Editor musical es la
         excepción expresa: funciona con o sin proyecto. */
      var necesitaProyecto = (destino === "musica" || destino === "multipista" || destino === "proyecto");
      if (necesitaProyecto && !window.MDS.proyecto.actual) {
        DESTINOS.forEach(function (b) { b.disabled = false; });
        decir(T("biblioteca.creaProyecto", "Crea primero un proyecto."), "mal");
        ponerBarra(0, "error");
        return;
      }

      var p;
      if (destino === "musica") p = I.anadirAMusica();
      else if (destino === "editor") p = I.anadirAEditor();
      else if (destino === "multipista") p = I.anadirAMultipista();
      else p = I.anadirAProyecto();

      p.then(function (r) {
        /* ¿Dónde se acaba? Cada destino tiene su pantalla. */
        var okMusica = (destino === "musica" || destino === "proyecto") && !!r.ok;
        var okEditor = (destino === "editor" && !!r.ok);
        var okMultipista = (destino === "multipista" && !!r.ok);

        var linea;
        if (r.ok) {
          linea = destino === "proyecto" ? T("biblioteca.urlHechoProyecto", "Añadido al proyecto.")
                : destino === "musica" ? T("biblioteca.urlHechoMusica", "Añadido a Música.")
                : destino === "multipista" ? T("biblioteca.urlHechoMultipista", "Añadido a Multipista.")
                : T("biblioteca.urlHechoEditor", "Añadido al Editor musical.");
        } else {
          linea = r.error || T("biblioteca.urlError", "No se ha podido añadir.");
        }

        ponerBarra(okMusica || okEditor || okMultipista ? 100 : 0,
                   (okMusica || okEditor || okMultipista) ? "lista" : "error");
        decir(linea, r.ok ? "ok" : "mal");

        /* Un momento para que el mensaje se lea antes de cambiar de
           pantalla: si se navega en el mismo instante, el texto se va con el
           modal y el usuario no sabe qué pasó. */
        setTimeout(function () {
          modal.style.display = "none";
          if (destino === "editor") { window.navegar("editor-musical"); }
          else if (destino === "musica" || destino === "proyecto") { window.navegar("musica"); }
          else if (destino === "multipista") { window.navegar("multipista"); }
          resetear();
        }, r.ok ? 500 : 1800);
      }).catch(function (e) {
        DESTINOS.forEach(function (b) { b.disabled = false; });
        decir((e && e.message) || String(e), "mal");
        ponerBarra(0, "error");
      });
    }

    input.oninput = detectarYMostrar;
    btnCancelar.onclick = cerrar;
    /* La X de la cabecera cierra IGUAL que «Cancelar» (mismo camino, mismo
       estado: no pierde datos porque nada se descarga sin confirmar). */
    var btnCerrar = modal.querySelector("#biblio-url-cerrar");
    if (btnCerrar) btnCerrar.onclick = cerrar;
    modal.onclick = function (ev) { if (ev.target === modal) cerrar(); };
    modal._urlTecla = function (ev) { if (ev.key === "Escape" && modal.style.display === "flex") cerrar(); };
    /* El botón ahora IDENTIFICA (no descarga). La descarga la dispara solo
       la confirmación de un candidato, más abajo, reutilizando el motor. */
    btnComprobar.onclick = function () {
      identificarEnlace();
    };
    /* El camino anterior (comprobar = descargar) queda retirado a
       propósito: descargar sin confirmación es justo lo que no debe
       pasar. Identificar y descargar son ahora dos pasos separados. */
    btnMusica.onclick = function () { irA("musica"); };
    btnEditor.onclick = function () { irA("editor"); };
    btnMultipista.onclick = function () { irA("multipista"); };
    if (btnDlMp3) btnDlMp3.onclick = function () {
      var E = window.MDS && MDS.motores && MDS.motores.exportacion;
      var st = window.MDS && MDS.importadorUrl && MDS.importadorUrl.estado
        ? MDS.importadorUrl.estado() : null;
      if (!E || !st || !st.buffer) {
        decir(T("biblioteca.urlDescargaNoDisponible", "La descarga no está disponible."), "mal");
        return;
      }
      if (!E.disponibleMp3 || !E.disponibleMp3()) {
        decir(T("biblioteca.urlMp3NoDisponible",
          "El codificador MP3 no está cargado, así que no se puede generar el archivo."), "mal");
        return;
      }
      btnDlMp3.disabled = true;
      decir(T("biblioteca.urlGenerandoMp3", "Generando el MP3…"), "carga");
      /* Codificar puede tardar unos segundos con canciones largas: se cede el
         turno para que el mensaje se pinte antes de bloquear el hilo. */
      setTimeout(function () {
        try {
          var blob = E.audioBufferAMp3(st.buffer, 128);
          if (!blob || !blob.size) throw new Error("archivo vacío");
          descargarBlob(blob, nombreDescarga("mp3"));
          decir(T("biblioteca.urlMp3Listo", "MP3 generado y descargado."), "ok");
        } catch (err) {
          decir(T("biblioteca.urlMp3Fallo", "No se pudo generar el MP3: {e}",
                  { e: (err && err.message) || err }), "mal");
        }
        btnDlMp3.disabled = false;
      }, 30);
    };
    if (btnDlVideo) btnDlVideo.onclick = function () {
      var st = window.MDS && MDS.importadorUrl && MDS.importadorUrl.estado
        ? MDS.importadorUrl.estado() : null;
      var conector = st && st.conector ? st.conector : null;
      if (!st || !st.url || !conector ||
          (conector.id !== "video" && conector.id !== "youtube")) {
        decir(T("biblioteca.urlDescargaNoDisponible", "La descarga no está disponible."), "mal");
        return;
      }
      btnDlVideo.disabled = true;
      decir(T("biblioteca.urlDescargando", "Descargando…"), "carga");
      setTimeout(function () {
        var terminar = function () { btnDlVideo.disabled = false; };
        /* YouTube: el servidor baja y combina los flujos; el navegador solo
           recoge el archivo final. Los directos ya tienen los bytes aquí. */
        if (conector.id === "youtube" && typeof conector.obtenerVideo === "function") {
          conector.obtenerVideo(st.url, function (msg, pct) {
            decir(msg || T("biblioteca.urlDescargando", "Descargando…"), "carga");
          }).then(function (r) {
            var bytes = r && r.bytes;
            if (!bytes || !bytes.byteLength) throw new Error("archivo vacío");
            var blob = new Blob([bytes], { type: "video/mp4" });
            descargarBlob(blob, nombreDescarga("mp4"));
            decir(T("biblioteca.urlVideoListo", "Vídeo descargado."), "ok");
            terminar();
          }).catch(function (err) {
            decir(T("biblioteca.urlVideoFallo", "No se pudo descargar el vídeo: {e}",
                    { e: (err && err.message) || err }), "mal");
            terminar();
          });
          return;
        }
        try {
          var blob = new Blob([st.bytes], { type: "video/mp4" });
          if (!blob || !blob.size) throw new Error("archivo vacío");
          descargarBlob(blob, nombreDescarga("mp4"));
          decir(T("biblioteca.urlVideoListo", "Vídeo descargado."), "ok");
        } catch (err) {
          decir(T("biblioteca.urlVideoFallo", "No se pudo descargar el vídeo: {e}",
                  { e: (err && err.message) || err }), "mal");
        }
        terminar();
      }, 30);
    };
    btnProyecto.onclick = function () {
      var p = MDS.proyecto && MDS.proyecto.actual;
      if (!p) { decir(T("biblioteca.urlSinProyecto", "No hay un proyecto abierto."), "mal"); return; }
      irA("proyecto");
    };

    if (window.MDS && MDS.i18n && typeof MDS.i18n.aplicar === "function") {
      try { MDS.i18n.aplicar(modal); } catch (e) {}
    }
    modal.style.display = "flex";
    resetear();
    try { input.focus(); } catch (e) {}
  }
  window.biblioAbrirImportarUrl = biblioAbrirImportarUrl;

/* Idioma ANTES de que se pinte nada generado por JavaScript: los paneles
   MIDI se montan en listeners de DOMContentLoaded registrados por scripts
   que se cargan ANTES que éste, así que si init() esperaba al bloque de
   arranque (más arriba), dichos paneles se pintaban con el idioma por
   defecto (español) aunque el guardado fuera otro — los «botones MIDI
   siempre en español». init() es idempotente: el bloque de arranque lo
   repite junto al registro de alCambiar, y ese segundo llamado también
   repinta el HTML que esté después de este script. */
try {
  if (window.MDS && MDS.i18n) MDS.i18n.init();
} catch (e) { /* sin i18n la app sigue funcionando */ }

