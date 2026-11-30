/* MusicDetectStudio — Panel admin: nomenclatura, reglas musicales y temporadas.
 * Todo se guarda como CAPA (ficheros *_admin.json): los .js oficiales
 * no se tocan nunca y se puede volver a los datos originales. */
(function () {
  var T = "2027";

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/[&<>"]/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
      });
  }

  function guardarCapa(tipo, capa, borrar) {
    return fetch("api/admin/capa", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
      body: JSON.stringify({ tipo: tipo, temporada: T, capa: capa, borrar: !!borrar })
    }).then(function (r) { return r.json(); });
  }

  /* Avisos y confirmaciones EN LA PÁGINA.
   *
   * Estos tres bloques se comunicaban con alert() y confirm() del
   * navegador: ventanitas que hay que cerrar, que se cierran solas con
   * «Enter» y que no se pueden traducir. Ahora cada bloque tiene su propio
   * hueco (#nom-aviso, #reglas-aviso, #tmp-aviso) y ahí se escribe la
   * respuesta, que se queda a la vista.
   *
   * OJO: en este fichero T es la TEMPORADA ("2027"), no la función de
   * traducción, por eso las llamadas a i18n van con window.T(). */
  function aviso(caja, texto, esError) {
    var c = document.getElementById(caja);
    if (!c) return;
    c.innerHTML = '<p class="' + (esError ? "aviso" : "ayuda") + '">' +
      esc(texto) + "</p>";
  }

  function confirmar(caja, texto, alConfirmar) {
    var c = document.getElementById(caja);
    /* Si la caja no estuviera pintada (no debería pasar), se cae al
       confirm() del navegador: mejor una ventanita vieja que borrar una
       capa sin preguntar. */
    if (!c) { if (window.confirm(texto)) alConfirmar(); return; }
    c.innerHTML = '<p class="aviso">' + esc(texto) +
      ' <button class="mini" id="' + caja + '-si">' +
      esc(window.T("comun.si", "Sí")) + "</button> " +
      '<button class="mini" id="' + caja + '-no">' +
      esc(window.T("biblioteca.cancelar", "Cancelar")) + "</button></p>";
    document.getElementById(caja + "-si").onclick = function () {
      c.innerHTML = "";
      alConfirmar();
    };
    document.getElementById(caja + "-no").onclick = function () {
      c.innerHTML = "";
    };
  }

  /* ---------- Niveles: texto <-> datos ----------
   * Formato de cada línea:
   *   modalidad | etiqueta | duración | tolerancia | texto
   * Ejemplo: lliure | Nivel 1 | 2:15 | 5 | 2:15 +/- 5
   * La duración acepta 2:15, 2,15, 2'15" o segundos sueltos (135).
   * Sin duración, la fila se guarda como "pendiente" (no se inventa nada). */
  function mmss(seg) {
    var s = Math.round(seg);
    return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
  }

  function leerDuracion(texto) {
    if (!texto) return null;
    var t = String(texto).trim();
    if (/^[0-9]+$/.test(t)) return parseInt(t, 10);           // segundos
    var m = t.match(/^(\d{1,2})\s*[:'’.,]\s*(\d{1,2})$/);     // 2:15 / 2'15" / 2,15
    if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    return null;
  }

  function serializarNiveles(niveles) {
    if (!niveles || typeof niveles !== "object") return "";
    var claves = Object.keys(niveles).filter(function (k) {
      return Array.isArray(niveles[k]);
    });
    var lineas = [];
    claves.forEach(function (mod) {
      (niveles[mod] || []).forEach(function (n) {
        if (!n || typeof n !== "object") return;
        var et = n.etiqueta || (n.nivell !== undefined ? "Nivell " + n.nivell : "");
        var dur = "";
        if (n.max_s && !n.min_s) {
          dur = mmss(n.max_s) + "|";                            // solo máximo
        } else if (n.objetivo_s !== undefined && n.objetivo_s !== null) {
          dur = mmss(n.objetivo_s) + "|" +
                (n.tolerancia_s !== undefined && n.tolerancia_s !== null
                  ? n.tolerancia_s : "");
        } else if (n.min_s !== undefined || n.max_s !== undefined) {
          dur = (n.min_s !== undefined ? mmss(n.min_s) : "") + "|" +
                (n.max_s !== undefined ? mmss(n.max_s) : "");
        } else {
          dur = "|";
        }
        lineas.push([mod, et, dur, (n.texto || n.nota || "")
          .replace(/[\r\n|]+/g, " ").replace(/\s+/g, " ").trim()].join("|"));
      });
    });
    return lineas.join("\n");
  }

  function parsearNiveles(texto) {
    var salida = {};
    (texto || "").split("\n").forEach(function (bruto) {
      var l = bruto.trim();
      if (!l || l.charAt(0) === "#") return;
      var p = l.split("|");
      var mod = (p[0] || "").trim();
      if (!mod) return;
      var et = (p[1] || "").trim();
      var durTxt = (p[2] || "").trim();
      var tolTxt = (p[3] || "").trim();
      var nota = (p[4] || "").trim();

      var fila = { nivell: et, etiqueta: et, texto: nota || null };
      var seg = leerDuracion(durTxt);
      var tol = /^[0-9]+$/.test(tolTxt) ? parseInt(tolTxt, 10) : null;
      if (seg !== null) {
        fila.objetivo_s = seg;
        fila.tolerancia_s = tol;
        fila.min_s = tol !== null ? seg - tol : seg;
        fila.max_s = tol !== null ? seg + tol : seg;
        fila.estado = "confirmado";
        if (!nota) fila.texto = mmss(seg) + (tol !== null ? " ± " + tol + " s" : " s");
      } else {
        fila.estado = "pendiente";
        if (nota) fila.nota = nota;
      }
      (salida[mod] = salida[mod] || []).push(fila);
    });
    return Object.keys(salida).length ? salida : null;
  }

  /* ---------- Nomenclatura ---------- */
  function nomenclatura(el) {
    var nom = MDS.motores.regulacion.nomenclatura(T) || {};
    var aut = nom.autonomicas || [];
    if (!aut.length) {
      el.innerHTML = '<p class="ayuda">No hay nomenclatura cargada para ' + T + '.</p>';
      return;
    }
    el.innerHTML =
      '<p class="ayuda">Los ficheros oficiales no se tocan: lo que guardes es una ' +
      'capa (<code>nomenclatura_admin.json</code>) que se aplica encima. ' +
      window.T("admd.guardan", "Se guardan fuente, fecha y estado.") + "</p>" +
      '<label>Federación <select id="nom-fed">' +
      aut.map(function (a) {
        return '<option value="' + esc(a.id) + '">' + esc(a.nombre || a.id) + '</option>';
      }).join("") + '</select></label><div id="nom-form"></div>' +
      '<button id="nom-guardar" class="mini">Guardar nomenclatura</button> ' +
      '<button id="nom-borrar" class="mini">Borrar capa de nomenclatura</button>' +
      '<div id="nom-aviso"></div>';

    function form() {
      var id = el.querySelector("#nom-fed").value;
      var a = aut.filter(function (x) { return x.id === id; })[0] || {};
      var propio = a.formato_propio === true ? "si"
                 : a.formato_propio === false ? "no" : "";
      el.querySelector("#nom-form").innerHTML =
        '<label>Formato propio <select id="nom-propio">' +
        [["si", window.T("admd.siNomenclatura", "Sí, tiene nomenclatura propia")],
         ["no", window.T("admd.noNomenclatura", "No (delega en la RFEP)")],
         ["", "Sin definir"]].map(function (o) {
          return '<option value="' + o[0] + '"' + (propio === o[0] ? " selected" : "") +
                 ">" + o[1] + "</option>";
        }).join("") + "</select></label>" +
        '<label>Patrón <input type="text" id="nom-patron" value="' + esc(a.patron) + '"></label>' +
        '<label>Ejemplos (uno por línea)<textarea id="nom-ejemplos" rows="3">' +
        esc((a.ejemplos || []).join("\n")) + "</textarea></label>" +
        '<label>Regla <textarea id="nom-regla" rows="3">' + esc(a.regla) + "</textarea></label>" +
        '<label>Fuente <input type="text" id="nom-fuente" value="' + esc(a.fuente) + '"></label>' +
        '<label>URL <input type="text" id="nom-url" value="' + esc(a.url) + '"></label>' +
        '<label>Fecha <input type="text" id="nom-fecha" value="' +
        esc(a.fecha_consulta) + '"></label>' +
        '<label>Estado <select id="nom-estado">' +
        ["confirmado", "pendiente_confirmacion", "pendiente"].map(function (e) {
          return '<option value="' + e + '"' + (a.estado === e ? " selected" : "") +
                 ">" + e + "</option>";
        }).join("") + "</select></label>" +
        '<label>Nota <textarea id="nom-nota" rows="2">' + esc(a.nota) + "</textarea></label>" +
        '<label>' + window.T("admd.niveles",
          "Niveles / categorías por modalidad") + "<br>" +
        '<span class="ayuda">' + window.T("admd.unaLinea",
          "Una línea por dato, separada por | : ") +
        '<code>' + window.T("admd.formato",
          "modalidad | etiqueta | duración | tolerancia | texto") +
        "</code>. " +
        window.T("admd.duracion",
          "Duración admite <code>2:15</code>, <code>2,15</code> o " +
          "<code>135</code>; ") +
        window.T("admd.tolerancia",
          "tolerancia en segundos. Si no hay duración, se guarda como " +
          "pendiente. ") +
        'Modalidades: <code>lliure</code>, <code>solo_danza</code>, ' +
        '<code>parejaias</code>, <code>pal</code>…</span>' +
        '<textarea id="nom-niveles" rows="6" ' +
        'placeholder="lliure | Nivel 1 | 2:15 | 5 | 2:15 +/- 5&#10;lliure | Nivel 2 | 2:15 | 5 |&#10;pal | Nivel A | 2:15 | 5 |">' +
        esc(serializarNiveles(a.niveles)) + "</textarea></label>";
    }
    form();
    el.querySelector("#nom-fed").onchange = form;

    el.querySelector("#nom-guardar").onclick = function () {
      var propioSel = el.querySelector("#nom-propio").value;
      var parche = {
        id: el.querySelector("#nom-fed").value,
        formato_propio: propioSel === "si" ? true : propioSel === "no" ? false : null,
        patron: el.querySelector("#nom-patron").value.trim() || null,
        ejemplos: el.querySelector("#nom-ejemplos").value.split("\n")
          .map(function (s) { return s.trim(); }).filter(Boolean),
        regla: el.querySelector("#nom-regla").value.trim() || null,
        fuente: el.querySelector("#nom-fuente").value.trim(),
        url: el.querySelector("#nom-url").value.trim(),
        fecha_consulta: el.querySelector("#nom-fecha").value.trim(),
        estado: el.querySelector("#nom-estado").value,
        nota: el.querySelector("#nom-nota").value.trim()
      };
      var niveles = parsearNiveles(el.querySelector("#nom-niveles").value);
      if (niveles) parche.niveles = niveles;
      guardarCapa("nomenclatura", { autonomicas: [parche] }).then(function (j) {
        aviso("nom-aviso", j.ok
          ? window.T("admin.nomGuardada",
              "Nomenclatura guardada. Recarga la app para verla aplicada.")
          : window.T("comun.error", { e: j.error || "" },
              "Error: " + (j.error || "")), !j.ok);
      });
    };
    el.querySelector("#nom-borrar").onclick = function () {
      confirmar("nom-aviso", window.T("admin.confirmBorrarNom",
        "¿Borrar la capa de nomenclatura y volver a los datos oficiales?"),
      function () {
        guardarCapa("nomenclatura", null, true).then(function () {
          aviso("nom-aviso", window.T("admin.capBorrada", "Capa borrada."),
                false);
        });
      });
    };
  }

  /* ---------- Reglas musicales ---------- */
  function reglas(el) {
    var d = MDS.regl.obtener(T);
    if (!d) { el.innerHTML = '<p class="ayuda">Temporada no cargada.</p>'; return; }
    d.reglas_musicales = d.reglas_musicales || [];
    var lista = d.reglas_musicales.slice();
    el.innerHTML = '<p class="ayuda">Reglas musicales (capa editable). Cada cambio guarda ' +
      window.T("admd.texto", "texto, fuente y estado.") + "</p>" +
      '<div id="reglas-lista"></div>' +
      '<label>' + esc(window.T("admin.reglaIdNuevo", "ID nuevo")) +
      ' <input type="text" id="regla-nuevo-id" data-i18n-ph="admin.reglaIdPh" placeholder="' +
      esc(window.T("admin.reglaIdPh", "ID de la regla (ej. MUS-09)")) + '"></label> ' +
      '<button id="regla-add" class="mini">Añadir regla</button> ' +
      '<button id="regla-guardar" class="mini">Guardar reglas</button> ' +
      '<button id="regla-borrar" class="mini">Borrar capa de reglas</button>' +
      '<div id="reglas-aviso"></div>';

    function pintar() {
      el.querySelector("#reglas-lista").innerHTML = lista.map(function (r, i) {
        return '<div style="border:1px solid #2c3242;border-radius:8px;padding:10px;margin-bottom:10px">' +
          "<strong>" + esc(r.id || "SIN-ID") + "</strong> " +
          '<button class="mini" data-del="' + i + '">Quitar</button>' +
          '<textarea rows="2" style="width:100%" data-t="' + i + '">' +
          esc(r.texto) + "</textarea><br>" +
          '<input type="text" style="width:45%" placeholder="fuente" data-f="' + i +
          '" value="' + esc(r.fuente) + '"> ' +
          '<select data-e="' + i + '">' +
          ["confirmado", "pendiente_confirmacion", "pendiente"].map(function (e) {
            return '<option value="' + e + '"' + (r.estado === e ? " selected" : "") +
                   ">" + e + "</option>";
          }).join("") + "</select></div>";
      }).join("");
      Array.prototype.forEach.call(el.querySelectorAll("[data-del]"), function (b) {
        b.onclick = function () { lista.splice(+b.getAttribute("data-del"), 1); pintar(); };
      });
      Array.prototype.forEach.call(el.querySelectorAll("[data-t]"), function (t) {
        t.oninput = function () { lista[+t.getAttribute("data-t")].texto = t.value; };
      });
      Array.prototype.forEach.call(el.querySelectorAll("[data-f]"), function (t) {
        t.oninput = function () { lista[+t.getAttribute("data-f")].fuente = t.value; };
      });
      Array.prototype.forEach.call(el.querySelectorAll("[data-e]"), function (t) {
        t.onchange = function () { lista[+t.getAttribute("data-e")].estado = t.value; };
      });
    }
    pintar();
    el.querySelector("#regla-add").onclick = function () {
      /* Antes un prompt() del navegador: ventanita que no se puede traducir
         y que se cierra con «Enter» sin querer. Ahora el ID se escribe en
         el hueco de al lado, con la MISMA condición de antes: sin ID no se
         añade nada (que era lo que pasaba al cancelar el prompt). */
      var inp = el.querySelector("#regla-nuevo-id");
      var n = inp ? inp.value.trim() : "";
      if (!n) { if (inp) inp.focus(); return; }
      lista.push({ id: n, texto: "", fuente: "", estado: "pendiente",
                   aplicable_a: [] });
      if (inp) inp.value = "";
      pintar();
    };
    el.querySelector("#regla-guardar").onclick = function () {
      guardarCapa("reglas", { reglas: lista }).then(function (j) {
        aviso("reglas-aviso", j.ok
          ? window.T("admin.reglasGuardadas",
              "Reglas guardadas. Recarga la app para verlas.")
          : window.T("comun.error", { e: j.error || "" },
              "Error: " + (j.error || "")), !j.ok);
      });
    };
    el.querySelector("#regla-borrar").onclick = function () {
      confirmar("reglas-aviso", window.T("admin.confirmBorrarReglas",
        "¿Borrar la capa de reglas musicales?"), function () {
        guardarCapa("reglas", null, true).then(function () {
          aviso("reglas-aviso", window.T("admin.capBorrada", "Capa borrada."),
                false);
        });
      });
    };
  }

  /* ---------- Temporadas ---------- */
  function temporadas(el) {
    fetch("api/admin/temporadas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "listar" })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) { el.innerHTML = '<p class="ayuda">No se pudo leer.</p>'; return; }
      var html = '<p class="ayuda">Temporadas añadidas por el admin. Aparecen en el ' +
        window.T("admd.desplegable",
          "desplegable de Temporada tras recargar la app.") + "</p>" +
        '<label>Año (id) <input type="text" id="tmp-id" placeholder="2028"></label>' +
        '<label>Nombre <input type="text" id="tmp-nombre" placeholder="Temporada 2028"></label>' +
        '<label>Fuente <input type="text" id="tmp-fuente" placeholder="World Skate 2028"></label>' +
        '<label>URL <input type="text" id="tmp-url"></label>' +
        '<button id="tmp-crear" class="mini">Crear temporada</button>' +
        '<div id="tmp-aviso"></div>' +
        '<ul class="lista" style="margin-top:12px">';
      (j.temporadas || []).forEach(function (t) {
        html += "<li>" + esc(t.nombre) + " (" + esc(t.id) + ") — " + esc(t.estado) +
          ' <button class="mini" data-del-tmp="' + esc(t.id) +
          '">' + window.T("admd.quitarIndice",
            "Quitar del índice") + "</button></li>";
      });
      el.innerHTML = html + "</ul>";
      el.querySelector("#tmp-crear").onclick = function () {
        fetch("api/admin/temporadas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accion: "crear",
            id: el.querySelector("#tmp-id").value.trim(),
            nombre: el.querySelector("#tmp-nombre").value.trim(),
            fuente: el.querySelector("#tmp-fuente").value.trim(),
            url: el.querySelector("#tmp-url").value.trim()
          })
        }).then(function (r) { return r.json(); }).then(function (j2) {
          aviso("tmp-aviso", j2.ok
            ? window.T("admin.temporadaCreada", { c: j2.carpeta || "" },
                "Temporada creada en " + (j2.carpeta || "") + ". Recarga la app.")
            : window.T("comun.error", { e: j2.error || "" },
                "Error: " + (j2.error || "")), !j2.ok);
          if (j2.ok) MDS.roles.refrescarAdmin();
        });
      };
      Array.prototype.forEach.call(el.querySelectorAll("[data-del-tmp]"), function (b) {
        b.onclick = function () {
          fetch("api/admin/temporadas", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accion: "borrar", id: b.getAttribute("data-del-tmp") })
          }).then(function (r) { return r.json(); })
            .then(function () { MDS.roles.refrescarAdmin(); });
        };
      });
    });
  }

  window.MDS = window.MDS || {};
  MDS.adminDatos = {
    pintar: function () {
      var t = document.getElementById("admin-temporadas");
      var r = document.getElementById("admin-reglas");
      var n = document.getElementById("admin-nomenclatura");
      if (t) temporadas(t);
      if (!r && !n) return;
      // los datos de la temporada se cargan bajo demanda: hay que pedirlos
      // primero (si no, nomenclatura y reglas salen vacías)
      MDS.motores.regulacion.cargar(T)
        .then(function () { return cargarCapasPropias(); })
        .then(function () {
          if (r) reglas(r);
          if (n) nomenclatura(n);
        })
        .catch(function () {
          if (r) r.innerHTML = '<p class="aviso">No se pudieron cargar los datos de ' +
            T + ".</p>";
        });
    }
  };

  /* Aplica las capas del admin para que el editor muestre el valor real */
  function cargarCapasPropias() {
    if (!MDS.adminCapa) return Promise.resolve();
    var base = "reglamentos/" + T + "/";
    var pedir = function (f) {
      return fetch(base + f).then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    };
    return Promise.all([pedir("admin.json"), pedir("nomenclatura_admin.json"),
                        pedir("reglas_admin.json")])
      .then(function (res) {
        if (res[0]) MDS.adminCapa.aplicar(T, res[0]);
        if (res[1]) MDS.adminCapa.aplicarNomenclatura(T, res[1]);
        if (res[2]) MDS.adminCapa.aplicarReglas(T, res[2]);
      });
  }
})();