/* MusicDetectStudio — Roles (admin / pro / free) + panel de administración.
 * - admin: el dueño (login de la app). Ve el panel de administración.
 * - free: sin cuenta. Prueba de N días con contador; al caducar pide clave Pro.
 * - pro: clave de acceso (generada por el admin tras el pago). Ligada a UN
 *   dispositivo, 365 días. La app muestra «te quedan X días».
 * El servidor valida las claves y el dispositivo; el cliente solo muestra. */
(function () {
  var DISP = "mds.dispositivo";
  var FREE_INICIO = "mds.free_inicio";
  var PRO_ACTIVA = "mds.pro_activa";   // {clave, dispositivo, activa}

  function dispositivo() {
    var v = localStorage.getItem(DISP);
    if (!v) {
      v = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(DISP, v);
    }
    return v;
  }

  var estado = { rol: "free", admin: false, free: null, config: null, usuario: "" };

  /* El tercer argumento es el método LÓGICO. Existía en las llamadas
     (`post(..., "PUT")`) pero esta función solo aceptaba dos parámetros, así
     que se ignoraba: el servidor decide por la cabecera `X-Metodo`, que nadie
     mandaba, y todas las peticiones de Copias caían en la rama de «ver»:
     «Hacer copia ahora» respondía `{ok:true}` sin `resumen` (el «✅ undefined», y
     sin hacer ninguna copia) y «Guardar» no guardaba nada. En el cable va
     siempre POST (el servidor solo implementa GET y POST) y el método lógico
     viaja en `X-Metodo`, que es donde el servidor lo mira. */
  function post(ruta, datos, metodo) {
    var m = metodo || "POST";
    return fetch(ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": m },
      body: JSON.stringify(datos || {})
    }).then(function (r) { return r.json(); });
  }

  /* HTML de la vista previa, montado en el cliente.
     Es el mismo envoltorio que usa el servidor para el correo real (tarjeta
     blanca, logo, botón corporativo en las novedades, pie de baja en gris):
     así lo que se ve aquí es lo que sale. Sirve de RESERVA si el servidor no
     contesta: la vista previa no puede quedarse en nada. */
  function correoHtmlPrevia(titular, texto, idioma, tipo) {
    var LINEA = [];
    var p = texto.split("\n");
    for (var i = 0; i < p.length; i++) {
      if (p[i].trim() === "") { LINEA.push('<div style="height:10px"></div>'); continue; }
      if (p[i].charAt(0) === "\u2022") {
        LINEA.push('<div style="margin:0 0 6px 14px">' + esc(p[i].trim()) + '</div>');
      } else { LINEA.push('<div style="margin:0 0 10px">' + esc(p[i]) + '</div>'); }
    }
    var base = location.origin;
    var boton = "";
    if (tipo === "novedades") {
      boton = '<div style="margin:14px 0 16px"><a href="' + esc(base) +
              '" style="display:inline-block;background:#2b5f9e;color:#ffffff;'
              + 'text-decoration:none;font-weight:700;font-size:15px;'
              + 'padding:13px 26px;border-radius:9px">' +
              esc(T("admin.correoBotonAcceder", "\u26f8 ACCEDER A SKATEDS")) +
              '</a></div>';
    }
    var pie = T("admin.correoPreviaPie",
      "Recibes este correo porque tienes una cuenta en SkateDS. Si no quieres "
      + "recibir más avisos, puedes darte de baja aquí:") +
      ' <a href="' + esc(base) + '/baja-correo" style="color:#1d4e89">' +
      esc(base) + '/baja-correo</a>';
    return ('<!DOCTYPE html><html lang="' + esc(idioma) + '"><body style="margin:0;'
      + 'padding:0;background:#f2f4f8"><div style="max-width:560px;margin:0 auto;'
      + 'padding:22px 14px;font-family:system-ui,-apple-system,Segoe UI,Roboto,'
      + 'sans-serif;color:#1a1a2e;font-size:15px;line-height:1.55">'
      + '<div style="display:flex;align-items:center;gap:10px;background:#ffffff;'
      + 'border:1px solid #dcdff0;border-radius:12px;padding:14px 16px;'
      + 'margin-bottom:14px"><img src="' + esc(base) + '/img/icono-64.png" '
      + 'width="34" height="34" alt="" style="display:block;border:0;'
      + 'border-radius:7px"><div><div style="font-weight:800;font-size:18px">'
      + 'SkateDS</div><div style="font-size:12.5px;color:#5a6280">' +
      esc(titular || "") + '</div></div></div>'
      + '<div style="background:#ffffff;border:1px solid #dcdff0;'
      + 'border-radius:12px;padding:18px 20px">' + LINEA.join("") + boton +
      '<div style="margin-top:14px;padding-top:10px;border-top:1px solid #e2e5ee;'
      + 'font-size:11.5px;color:#7c8299">' + pie + '</div>'
      + '</div><div style="text-align:center;font-size:11.5px;color:#7c8299;'
      + 'margin-top:14px">SkateDS \u00b7 skateds.duckdns.org</div></div></body></html>');
  }

  function init() {
    var freeInicio = localStorage.getItem(FREE_INICIO) || "";
    return post("api/rol", { free_inicio: freeInicio })
      .then(function (j) {
        if (!j.ok) return null;
        estado.rol = j.rol;
        estado.admin = j.admin;
        estado.free = j.free;
        estado.config = j.config;
        estado.usuario = j.usuario || "";   // para separar proyectos por usuario
        /* Estado de la IA para ESTA sesión (interruptor global, proveedor
           elegido por el administrador y permiso individual). Lo guarda el
           motor de IA para no prometer en pantalla lo que el servidor va a
           rechazar. */
        estado.ia = j.ia || null;
        if (MDS.motores && MDS.motores.ia &&
            typeof MDS.motores.ia.iaMarcarServidor === "function") {
          MDS.motores.ia.iaMarcarServidor(j.ia);
        }
        if (j.rol === "free" && j.free && j.free.inicio && !localStorage.getItem(FREE_INICIO)) {
          localStorage.setItem(FREE_INICIO, String(j.free.inicio));
        }
        avisoFree();
        return estado;
      });
  }

  function esAdmin() { return estado.admin; }
  function rol() { return estado.rol; }
  function ia() { return estado.ia; }

  /* ---------- Banner free / pro ---------- */
  /* Tiempo restante, en palabras.
   Redondea hacia arriba a propósito: el primer día tiene que decir "7 días",
   no "6 días" (al entrar aún queda casi un día entero). Decir 6,99 no le
   sirve de nada a nadie y parece un error. */
  function diasTexto(segundos, haciaArriba) {
    var d = haciaArriba ? Math.ceil(segundos / 86400) : Math.floor(segundos / 86400);
    var h = Math.floor((segundos % 86400) / 3600);
    if (d > 0) {
      return T(d === 1 ? "free.diaUno" : "free.diaVarios", { n: d });
    }
    if (h > 0) return h + " h";
    return Math.max(1, Math.floor(segundos / 60)) + " min";
  }

  function fechaTexto(ts) {
    /* Sin fecha no se inventa ninguna: se devuelve vacío y el aviso dice la
       verdad. `toLocaleString()` no lanza excepción cuando la fecha es
       inválida, así que comprobarlo con try/catch no servía de nada: devolvía
       «Invalid Date» y se veía en pantalla. */
    var d = new Date(Number(ts) * 1000);
    if (!ts || isNaN(d.getTime())) return "";
    try {
      return d.toLocaleString();
    } catch (e) {
      return d.getFullYear() + "-" + String(d.getMonth() + 1) + "-" +
             String(d.getDate());
    }
  }

  /* Aviso obligatorio de prueba gratuita en cada acceso. No se cierra con un
     clic fuera: sólo con el botón «Entendido». La información de conservación
     es honesta: esta versión no promete una fecha de eliminación que no pueda
     garantizar. */
  var avisoFreeVisible = false;
  function avisoFree() {
    /* El servidor es la autoridad sobre la prueba y ya no envía estado de
       prueba a Pro ni Admin. Esta segunda comprobación es deliberada: si
       algún día vuelve a colarse un estado de prueba, o queda uno viejo en
       memoria, una cuenta que NO es Free no debe ver este aviso jamás.
       Va antes de mirar `estado.free`, que es justo lo que estaba mal. */
    if (estado.rol !== "free" || estado.admin) return;
    if (!estado.free || !estado.free.activo) return;
    if (avisoFreeVisible) return;
    avisoFreeVisible = true;
    var f = estado.free || {};
    var caja = document.createElement("div");
    caja.id = "mds-free-aviso";
    caja.setAttribute("role", "dialog");
    caja.setAttribute("aria-modal", "true");
    caja.style.cssText = "position:fixed;inset:0;z-index:9999;" +
      "display:flex;align-items:center;justify-content:center;" +
      "background:rgba(0,0,0,.6);padding:18px";
    var err = document.createElement("div");
    err.style.cssText = "max-width:430px;width:100%;background:var(--panel,#1d2029);" +
      "color:var(--texto,#eee);border:1px solid var(--borde,#333);" +
      "border-radius:12px;padding:18px";
    function parrafo(texto, clase) {
      var p = document.createElement("p");
      p.textContent = texto;
      if (clase) p.className = clase;
      p.style.cssText = "margin:0 0 8px" + (clase === "ayuda" ? ";font-size:13px" : "");
      err.appendChild(p);
      return p;
    }
    var h2 = document.createElement("h2");
    h2.textContent = T("free.avisoTitulo", "Prueba gratuita de 7 días");
    h2.style.cssText = "margin:0 0 8px";
    err.appendChild(h2);
    parrafo(T("free.quedan", { d: diasTexto(f.restante_s, true) },
              "Te quedan {d}."));
    parrafo(T("free.caduca", { f: fechaTexto(f.caduca) },
              "Tu prueba finalizará el {f}."));
    parrafo(T("free.consecuencias",
              "Si no contratas Pro antes de esa fecha, perderás el acceso a " +
              "las funciones de la aplicación."));
    parrafo(T("free.datos",
              "Tus datos no se borran automáticamente con este aviso. La " +
              "conservación y la eliminación definitiva se gestionan de forma " +
              "verificada desde Administración; esta versión no promete una " +
              "fecha de eliminación."), "ayuda");
    var boton = document.createElement("button");
    boton.type = "button";
    boton.className = "primario mini";
    boton.id = "mds-free-aviso-ok";
    boton.textContent = T("free.entendido", "Entendido");
    err.appendChild(boton);
    caja.appendChild(err);
    caja.addEventListener("click", function (ev) { ev.stopPropagation(); });
    document.body.appendChild(caja);
    boton.focus();
    boton.onclick = function () {
      avisoFreeVisible = false;
      var cont = caja.parentNode || document.body;
      if (cont && cont.removeChild) cont.removeChild(caja);
    };
  }

  function pintarBanner() {
    var b = document.getElementById("banner-rol");
    if (!b) return;
    var cfg = estado.config || {};
    if (estado.rol === "admin") {
      b.style.display = "none";
      return;
    }
    b.style.display = "block";
    if (estado.rol === "pro") {
      var pro = JSON.parse(localStorage.getItem(PRO_ACTIVA) || "null");
      b.innerHTML = T("free.bannerPro", { d: diasTexto(365 * 86400) },
        '<span class="ok">✓ Cuenta Pro</span> — te quedan <strong>' +
        '{d}</strong> (365 días desde su activación).');
      return;
    }
    // free
    var f = estado.free || { activo: false, restante_s: 0 };
    // Cada cosa en su línea (antes iban todas en fila y quedaban apiñadas):
    //   1) texto de la prueba o de caducidad
    //   2) botón «Hazte Pro»
    //   3) casilla para la clave Pro + botón «Activar Pro»
    b.innerHTML = '<div class="fila-rol fila-rol-texto">' +
      (f.activo
        ? ('<span class="aviso">Prueba gratuita: quedan <strong>' +
           diasTexto(f.restante_s, true) + '</strong>' +
           (f.caduca ? ' · ' + esc(T("free.caducaLabel",
             { f: fechaTexto(f.caduca), g: "" },
             "Caduca: {f}")) : '') + '</span>')
        : ('<span class="aviso">' +
           esc(cfg.texto_prueba_caducada ||
               "Tu prueba gratuita ha caducado.") + '</span>')) +
      '</div>';
    if (f.activo) {
      b.innerHTML += '<div class="fila-rol">' +
        '<button id="btn-ir-pro" class="mini">' +
        T("free.haztePro", "Hazte Pro") + '</button></div>';
    }
    /* Botó «Pagar»/«Ordaindu» (targeta/PayPal a la pàgina de pagament):
       només si Administració porta un Payment Link https vàlid. Es mostra
       també amb la prova caducada, que és quan més falta fa. La referència
       (usuari o correu) permet al webhook activar el Pro sense intervenció. */
    var linkPagar = String(cfg.payment_link_pro || "");
    if (linkPagar.indexOf("https://") === 0) {
      var refPagar = estado.email || estado.usuario || "";
      var hrefPagar = linkPagar +
        (linkPagar.indexOf("?") >= 0 ? "&" : "?") +
        "client_reference_id=" + encodeURIComponent(refPagar) +
        (estado.email
          ? "&prefilled_email=" + encodeURIComponent(estado.email) : "");
      b.innerHTML += '<div class="fila-rol">' +
        '<a id="btn-pagar-pro" class="mini primario" target="_blank" ' +
        'rel="noopener" href="' + esc(hrefPagar) + '">' +
        esc(T("free.pagar", "Pagar")) + '</a></div>';
    }
    b.innerHTML += '<div class="fila-rol">' +
      '<input type="text" id="inp-clave-pro" placeholder="' +
        T("free.phClavePro", "Clave Pro") + '">' +
      '<button id="btn-activar-pro" class="mini">' +
        T("free.activarPro", "Activar Pro") + '</button></div>';
    var btn = document.getElementById("btn-activar-pro");
    if (btn) btn.onclick = activarPro;
    var ir = document.getElementById("btn-ir-pro");
    if (ir) ir.onclick = function () {
      var inp = document.getElementById("inp-clave-pro");
      if (inp) inp.focus();
    };
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function activarPro() {
    var inp = document.getElementById("inp-clave-pro");
    var clave = inp ? inp.value.trim() : "";
    if (!clave) { if (inp) inp.focus(); return; }
    post("api/clave_pro/activar", { clave: clave, dispositivo: dispositivo() })
      .then(function (j) {
        if (j.ok) {
          localStorage.setItem(PRO_ACTIVA, JSON.stringify({
            clave: clave, dispositivo: dispositivo(), activa: j.activa
          }));
          estado.rol = "pro";
          pintarBanner();
        } else {
          avisoAdmin("pro-aviso-banner",
            j.error ? T("admin.proNoActivado", { e: j.error },
                        "No se pudo activar: " + j.error)
                    : T("admin.proSinClave",
                        "No se pudo activar: clave no válida."), true);
        }
      });
  }

  /* ---------- Panel de administración ---------- */

  /* Último aviso del panel.
   *
   * Cada vez que se crea o borra algo se repinta el panel entero, y con él
   * desaparecería el mensaje que dice «Usuario creado». Por eso el aviso se
   * guarda aquí aparte y se vuelve a poner al pintar: si no, el usuario creaba
   * algo y no se enteraba, que es justo lo que pasaba. */
  var _avisoAdmin = null;

  /* Clave Pro recién creada.
   *
   * Se guardaba en un hueco de la página y acto seguido se repintaba el panel
   * entero, que se la llevó delante de los ojos. Ahora se guarda aquí y se
   * vuelve a pintar cada vez, así que la clave no se pierde: se copia, se
   * envía o se anota, pero está a la vista mientras haga falta. */
  var _claveNueva = null;

  function ponerAviso(texto, esError) {
    _avisoAdmin = texto ? { texto: texto, error: !!esError } : null;
    var el = document.getElementById("admin-aviso-general");
    if (!el) return;
    el.innerHTML = texto
      ? '<p class="' + (esError ? "aviso" : "ayuda") + '">' + esc(texto) + "</p>"
      : "";
  }

  /* Avisos del panel de administración.
   *
   * Antes todo se comunicaba con alert(), prompt() y confirm() del
   * navegador: ventanitas que hay que cerrar, que se cuelan «Enter» sin
   * querer y que hacen que la operación parezca que no ha pasado. Aquí los
   * avisos se escriben en la propia página y se quedan a la vista.
   *
   * Esta función vivía dentro de refrescarAdmin(), que era donde se usaba,
   * y por eso ni pintarBackup() ni pintarSMTP() ni activarPro() podían
   * llegar a ella: tenían que seguir con alert(). Está aquí, en el módulo,
   * para que TODA la pantalla de administración pueda avisar igual. */
  function avisoAdmin(destino, texto, esError) {
    /* Se escribe en dos sitios: en el bloque concreto (para verlo de
       inmediato) y en el aviso general (que sobrevive al repintado). */
    var el = document.getElementById(destino);
    if (el) {
      el.innerHTML = '<p class="' + (esError ? "aviso" : "ayuda") + '">' +
        esc(texto) + "</p>";
    }
    ponerAviso(texto, esError);
  }

  /* Confirmación en la página, con una línea y dos botones, en vez del
     confirm() del navegador. Conserva la condición exacta: la acción solo
     se ejecuta si se pulsa «Sí», igual que antes con el confirm().

     Si la caja no estuviera pintada (no debería pasar), se cae al
     confirm() del navegador: mejor una ventanita vieja que borrar algo
     sin preguntar. */
  function confirmarAdmin(texto, alConfirmar) {
    var caja = document.getElementById("admin-aviso-general");
    if (!caja) {
      if (window.confirm(texto)) alConfirmar();
      return;
    }
    ponerAviso(null);
    caja.innerHTML = '<p class="aviso">' + esc(texto) +
      ' <button class="mini" id="adm-confirmar-si">' +
      esc(T("comun.si", "Sí")) + "</button> " +
      '<button class="mini" id="adm-confirmar-no">' +
      esc(T("biblioteca.cancelar", "Cancelar")) + "</button></p>";
    document.getElementById("adm-confirmar-si").onclick = function () {
      ponerAviso(null);
      alConfirmar();
    };
    document.getElementById("adm-confirmar-no").onclick = function () {
      ponerAviso(null);
    };
  }

  function pintarAdmin() {
    var s = document.getElementById("sec-admin");
    if (!s) return;
    /* Los diez bloques que pidió el administrador van plegados SIEMPRE: sin
       `open`, `<details>` nace cerrado, así que al entrar en Admin (y al
       recargar) están los diez plegados y no hace falta recordar nada.
       El contenido de cada uno es el mismo de antes, con sus ids, para que
       los formularios, eventos y permisos sigan siendo los mismos. */
    /* Desplegable de Admin con TOTALES en el propio encabezado: el summary
       lleva un <span> que `refrescarAdmin()` rellena con los números que
       llegan del servidor. Mismo formato que `adminBloque` (el resto de
       desplegables de esta pestaña): nace cerrado y el contenido vive en
       su <div> con el id de siempre. */
    function adminBloqueResumen(titulo, idResumen, idCuerpo) {
      return '<details class="admin-bloque"><summary>' + titulo +
        ' <span id="' + idResumen + '" class="tarjeta-sub"></span></summary>' +
        '<div id="' + idCuerpo + '"><p class="ayuda">' +
        T("common.cargando", "Cargando…") + '</p></div>' +
        "</details>";
    }

    s.innerHTML =
      '<h1>' + T("admin.titulo", "Administración") + '</h1>' +
      '<div id="admin-aviso-general"></div>' +
      adminBloqueResumen(T("admin.tUso", "Uso de IA"),
                         "admin-uso-resumen", "admin-uso") +
      adminBloqueResumen(T("admin.iaFuentes", "Fuentes de IA"),
                         "admin-ia-fuentes-resumen", "admin-ia-fuentes") +
      adminBloqueResumen(T("admin.tIaTiempoReal", "IA en tiempo real"),
                         "admin-ia-tiempo-resumen", "admin-ia-tiempo") +
      adminBloqueResumen(T("admin.tIaControl", "Control de IA"),
                         "admin-ia-control-resumen", "admin-ia-control") +
        adminBloqueResumen(T("admin.tFlm", "Gestión de IA"),
                           "admin-flm-resumen", "admin-flm") +
      adminBloqueResumen(T("admin.tErrores", "Errores recientes"),
                         "admin-errores-resumen", "admin-errores") +
      adminBloque(T("admin.tNormativa", "Recopilación de normativa"),
                   "admin-normativa") +
      '<details class="admin-bloque">' +
        "<summary>" + T("admin.tDatosRegl", "Datos reglamentarios") +
        "</summary>" +
        '<div id="admin-regl"><p class="ayuda">' +
        T("common.cargando", "Cargando…") + '</p></div>' +
        "<hr>" +
        '<h2>' + T("admin.fuentes.titulo",
                    "Buscar novedades en las fuentes oficiales") + '</h2>' +
        '<p class="ayuda">' + T("admin.fuentes.ayudaMira",
          "Mira las direcciones de World Skate, RFEP y de cada federación " +
          "y te dice cuáles han cambiado desde la última revisión.") +
        '</p>' +
        '<p class="ayuda">' + T("admin.fuentes.ayudaNoBaja",
          "No baja ni cambia ningún reglamento por su cuenta: solo avisa, " +
          "para que descargues el documento nuevo y actualices los datos " +
          "con el papel delante.") + '</p>' +
        '<button id="btn-fuentes" class="primario">🔎 ' +
        T("admin.fuentes.boton", "Buscar novedades") +
        '</button> <span id="fuentes-aviso" class="ayuda"></span>' +
        '<div id="fuentes-resultado"></div>' +
      "</details>" +
      adminBloque(T("reglamento.mapa.nomenclatura", "Nomenclatura"),
                  "admin-nomenclatura") +
      adminBloque(T("reglamento.mapa.reglas", "Reglas musicales"),
                  "admin-reglas") +
      adminCaja(T("admin.tProyectos", "Proyectos de usuarios"),
                "admin-proyectos") +
      adminBloque(T("admin.tUsuarios", "Usuarios"),
                  "admin-usuarios") +
      adminBloque(T("admin.tProveedores",
                    "Acceso con Google, Apple y Microsoft"),
                  "admin-proveedores") +
      adminBloque(T("admin.tTemporadas", "Temporadas"),
                  "admin-temporadas") +
      adminBloque(T("admin.tClaves", "Claves Pro"),
                  "admin-claves") +
      adminCaja(T("admin.tSolicitudes", "Solicitudes Pro"),
                "admin-pro") +
      adminBloque(T("admin.tBackup", "Copias de seguridad"),
                  "admin-backup") +
      adminBloque(T("admin.tConfig", "Configuración"),
                  "admin-config") +
      adminBloque(T("admin.tNovedades", "Novedades de versión"),
                  "admin-novedades") +
      adminBloque(T("admin.tBibliotecaFuentes", "Fuentes de Biblioteca"),
                  "admin-biblioteca-fuentes");
    refrescarAdmin();
    if (MDS.adminDatos) MDS.adminDatos.pintar();
    pintarBotonFuentes();
    if (_avisoAdmin) {
      ponerAviso(_avisoAdmin.texto, _avisoAdmin.error);
    }
    iaTiempoRealArrancar();
    // Control de IA: interruptor general, proveedor, límites, permisos por
    // usuario, historial y avisos. Un solo bloque para toda la IA.
    iaControlPintar();
    flmPintar();
    adminAlCambiarIdioma();
  }

  /* Cambio de idioma con la pestaña de Administración abierta: sin esto el
     panel se quedaba en el idioma anterior hasta salir y volver a entrar
     (solo el bloque de IA en tiempo real se repintaba). */
  var adminIdiomaRegistrado = false;
  function adminAlCambiarIdioma() {
    if (adminIdiomaRegistrado) return;
    adminIdiomaRegistrado = true;
    if (!window.MDS || !MDS.i18n || !MDS.i18n.alCambiar) return;
    MDS.i18n.alCambiar(function () {
      if (!estado.admin) return;
      pintarAdmin();
      refrescarAdmin();
    });
  }

  /* ================================================================
     IA EN TIEMPO REAL — bloque de Administración.
     Estados: operativa (verde), caída (rojo), en pruebas (amarillo) y
     sin verificar (gris), SIEMPRE con texto, nunca solo color. Las
     comprobaciones automáticas son gratuitas (catálogos); la prueba de
     generación real es mínima y solo se lanza con confirmación. Si el
     servidor no contesta, se dice que no se pudo verificar: nada se
     marca como caído por un fallo de red momentáneo.
     ================================================================ */
  var iaTiempoReloj = null;
  var iaTiempoAutoHecho = false;
  /* Último estado recibido del servidor: es lo que se repinta cuando el
     administrador cambia de idioma, SIN volver a pedir nada ni perder
     la selección. Y una sola suscripción al evento de idioma. */
  var iaTiempoUltimo = null;
  var iaTiempoIdiomaRegistrado = false;

  function iaTiempoFecha(ts) {
    if (!ts || typeof ts !== "string") return null;
    var m = ts.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/);
    if (!m) return null;
    return m[3] + "/" + m[2] + "/" + m[1] + " " +
      T("admin.iaRt.aLas", "a las") + " " + m[4];
  }

  var IA_RT_ESTADOS = {
    operativa: { cls: "ia-rt-operativa", clave: "admin.iaRt.operativa", texto: "Operativa" },
    caida: { cls: "ia-rt-caida", clave: "admin.iaRt.caida", texto: "Caída" },
    pruebas: { cls: "ia-rt-pruebas", clave: "admin.iaRt.pruebas", texto: "En pruebas" },
    sinverificar: { cls: "ia-rt-sinverificar", clave: "admin.iaRt.sinverificar", texto: "Sin verificar" }
  };

  /* Fuentes con vía REAL de generación mínima que ofrece el panel.
     Solo groq, vireonix, freellmapi, nvidia, runcomputer y freeinference tienen generación
     real desde SkateDS; el panel no debe ofrecer generación para otros
     proveedores. Tiene que vivir aquí, al nivel de iaTiempoFila: si se declara
     más abajo (dentro de iaTiempoPintar), la fila no la ve y el panel se
     rompe al pintar. */
  var CON_GENERACION = {
    groq: 1, vireonix: 1, freellmapi: 1, nvidia: 1, runcomputer: 1,
    freeinference: 1
  };

  function iaTiempoFila(m) {
    var e = IA_RT_ESTADOS[m.estado] || IA_RT_ESTADOS.sinverificar;
    var nombre = m.modelo || "(" + esc(T("admin.iaRt.sinModelo", "sin modelo concreto")) + ")";
    var html = '<li class="ia-rt-fila">' +
      '<span class="ia-rt-punto ' + e.cls + '" title="' +
      esc(T(e.clave, e.texto)) + '"></span>' +
      ' <span class="ia-rt-estado">' + esc(T(e.clave, e.texto)) + '</span>' +
      ' — <strong>' + esc(nombre) + '</strong> <span class="ayuda">(' +
      esc(m.fuente || "") + ' · ' +
      esc(m.capacidad ? m.capacidad :
          T("admin.iaRt.desconocido", "desconocido")) + ')</span>';
    var anadido = iaTiempoFecha(m["añadido"]);
    html += '<div class="ia-rt-datos">' +
      esc(T("admin.iaRt.anadido", { f: anadido || T("admin.iaRt.desconocido", "desconocido") },
        "Modelo añadido el {f}"));
    if (m.estado === "operativa" && m.funcionandoDesde) {
      var f1 = iaTiempoFecha(m.funcionandoDesde);
      if (f1) html += '<br>' + esc(T("admin.iaRt.funcionando", { f: f1 }, "Funcionando desde el {f}"));
    }
    if (m.estado === "caida" && m.caidaDesde) {
      var f2 = iaTiempoFecha(m.caidaDesde);
      if (f2) html += '<br>' + esc(T("admin.iaRt.sinFuncionar", { f: f2 }, "Sin funcionar desde el {f}"));
    }
    var ult = iaTiempoFecha(m.ultimaComprobacion);
    html += '<br>' + esc(T("admin.iaRt.ultima",
      { f: ult || T("admin.iaRt.desconocido", "desconocido") },
      "Última comprobación: {f}"));
    if (m.causa) html += '<br><span class="aviso">' + esc(iaTiempoCausa(m.causa)) + '</span>';
    if (m.ultimaGeneracionConocida) {
      var fg = iaTiempoFecha(m.ultimaGeneracionConocida);
      if (fg) html += '<br><span class="ayuda">' + esc(T("admin.iaRt.ultimaGen",
        { f: fg }, "Última generación conocida: {f} (histórico, no es una comprobación actual)")) + '</span>';
    }
    if ((m.historial || []).length) {
      html += '<br><span class="ayuda">' + esc(T("admin.iaRt.historial",
        { n: m.historial.length },
        "Historial: {n} cambio(s) de estado registrados.")) + '</span>';
    }
    html += '</div>';
    /* La prueba mínima solo tiene sentido en modelos de TEXTO (chat):
       whisper (transcripción) o TTS fallarían en una prueba de chat y eso
       no los hace «caídos». Se muestran con su capacidad real. */
    /* Se muestra botón de generación mínima para modelos de texto cuyas
       fuentes tienen vía real de generación desde SkateDS. */
    if (CON_GENERACION[m.fuente] && m.capacidad === "texto") {
      html += '<div class="botones" style="margin:4px 0 8px">' +
        '<button class="mini" type="button" data-ia-rt-gen="' +
        esc(m.fuente) + '">' + esc(T("admin.iaRt.probarGeneracion",
          "Probar generación real (mínima)")) + "</button></div>";
    }
    return html + "</li>";
  }

  /* Clasificar la causa de un fallo con las palabras del propio error:
     credenciales / conexión / cuota / modelo. Lo que no encaje se muestra
     tal cual (sin inventar categorías). */
  function iaTiempoCausa(causa) {
    var c = String(causa || "");
    /* Un catálogo LEÍDO no es un fallo: «catálogo del router; sin prueba
       de generación» describe una comprobación correcta (sin probar
       aún la generación). El prefijo de error solo corresponde a causas
       REALES de fallo — «router» suelto no basta para clasificar. */
    if (/catálogo (del router|autenticado)|sin prueba de generación/i.test(c))
      return c;
    if (/clave|token|credencial|auth/i.test(c))
      return T("admin.iaRt.causaCredenciales", "Sin credenciales") +
        (c ? " — " + c : "");
    if (/conexi|timeout|red|network|refused|inaccesible|router|no disponible|sin respuesta/i.test(c))
      return T("admin.iaRt.causaConexion", "Error de conexión") +
        (c ? " — " + c : "");
    if (/cuota|429|rate|l[ií]mite/i.test(c))
      return T("admin.iaRt.causaCuota", "Cuota agotada") + (c ? " — " + c : "");
    if (/modelo|404|retirado|no existe/i.test(c))
      return T("admin.iaRt.causaModelo", "Modelo inaccesible") +
        (c ? " — " + c : "");
    return c;
  }

  function iaTiempoPintar(j) {
    var caja = document.getElementById("admin-ia-tiempo");
    if (!caja || !j || !j.ok) return;
    iaTiempoUltimo = j;
    var selPrevio = document.getElementById("sel-ia-rt-modelo");
    var elegido = selPrevio ? selPrevio.value : "";
    var e = j.estado || {};
    var resumen = document.getElementById("admin-ia-tiempo-resumen");
    var lista = e.modelos || {};
    /* Orden OBLIGADO por estado: VERDE, AMARILLO, ROJO (y al final los
       sin verificar). Antes se ordenaba alfabético y los modelos caídos
       salían entre los que funcionaban. Dentro de cada grupo, por nombre
       para que la lista no baile entre actualizaciones. */
    var GRUPOS = { operativa: 0, pruebas: 1, sinverificar: 2, caida: 3 };
    var claves = Object.keys(lista).sort(function (a, b) {
      var ea = GRUPOS[(lista[a] || {}).estado || "sinverificar"];
      var eb = GRUPOS[(lista[b] || {}).estado || "sinverificar"];
      if (ea !== eb) return ea - eb;
      var na = ((lista[a] || {}).fuente || "") + "::" +
        ((lista[a] || {}).modelo || a);
      var nb = ((lista[b] || {}).fuente || "") + "::" +
        ((lista[b] || {}).modelo || b);
      return na < nb ? -1 : na > nb ? 1 : 0;
    });
    var res = { operativa: 0, caida: 0, pruebas: 0, sinverificar: 0 };
    claves.forEach(function (k) {
      var s = (lista[k] || {}).estado || "sinverificar";
      res[s] = (res[s] || 0) + 1;
    });
    if (resumen) resumen.textContent = "🟢 " + (res.operativa || 0) + " · 🔴 " +
      (res.caida || 0) + " · 🟠 " + (res.pruebas || 0) + " · ⚪ " + (res.sinverificar || 0);
    var gen = e.generado ? iaTiempoFecha(e.generado) : null;
    /* Modelos de TEXTO con los que se puede hacer una prueba real
       mínima: los de catálogo, sin estar caídos y de fuentes con vía
       real de generación. Descubrir un modelo no es probarlo. */
    var objetivos = claves.map(function (k) { return lista[k]; }).filter(
      function (m) { return m && m.modelo && m.estado !== "caida" &&
        CON_GENERACION[m.fuente] && m.capacidad === "texto"; });
    var html = '<div class="botones">' +
      '<select id="sel-ia-rt-modelo" class="mini">' +
      objetivos.map(function (m) {
        return '<option value="' + esc(m.fuente + "::" + m.modelo) + '">' +
          esc((m.fuente || "?") + " · " + m.modelo) + "</option>";
      }).join("") +
      (objetivos.length > 1
        ? '<option value="__todos__">' +
          esc(T("admin.iaRt.todosTexto", { n: objetivos.length },
              "Todos los de texto ({n} llamadas)")) + "</option>"
        : "") +
      "</select>" +
      '<button id="btn-ia-rt-generar" class="primario mini"' +
      (objetivos.length ? "" : " disabled") + ">" +
      esc(T("admin.iaRt.probarGeneracionMini",
            "Probar generación real mínima")) + "</button>" +
      '<button id="btn-ia-rt-refrescar" class="mini">' +
      esc(T("admin.iaRt.refrescarCatalogos", "Refrescar catálogos")) +
      "</button>" +
      '<button id="btn-ia-rt-actualizar" class="primario mini">' +
      esc(T("admin.iaRt.actualizar", "Actualizar ahora")) + "</button>" +
      '<span class="ayuda">' + esc(T("admin.iaRt.ultimaActualizacion",
        { f: gen || T("admin.iaRt.desconocido", "desconocido") },
        "Última comprobación: {f} (automática cada 5 min mientras esté abierto)")) +
      "</span></div>";
    if (!claves.length && !iaTiempoAutoHecho) {
      /* Primera vez sin datos: una comprobación gratuita automática, para
         que el panel muestre el estado real sin exigir un clic. */
      iaTiempoAutoHecho = true;
      iaTiempoCargar(true);
    }
    if (!claves.length) {
      html += '<p class="ayuda">' + esc(T("admin.iaRt.vacio",
        "Todavía no hay comprobaciones registradas. Pulsa «Actualizar ahora» para lanzar la primera (gratuita: catálogos de cada fuente).")) + "</p>";
    } else {
      html += '<ul class="lista">';
      claves.forEach(function (k) { html += iaTiempoFila(lista[k]); });
      html += "</ul>";
    }
    html += '<p class="ayuda">' + esc(T("admin.iaRt.leyenda",
      "🟢 Operativa: una prueba reciente obtuvo respuesta. 🔴 Caída: una comprobación real falló. 🟠 En pruebas: en el catálogo del proveedor, aún sin prueba de generación. ⚪ Sin verificar: sin datos suficientes.")) + "</p>";
    caja.innerHTML = html;
    var selNuevo = document.getElementById("sel-ia-rt-modelo");
    if (selNuevo && elegido) {
      selNuevo.value = elegido;
      if (selNuevo.selectedIndex < 0) selNuevo.selectedIndex = 0;
    }
    var btn = document.getElementById("btn-ia-rt-actualizar");
    if (btn) btn.onclick = function () {
      btn.disabled = true;
      iaTiempoCargar(true).then(function () { btn.disabled = false; });
    };
    var btnRef = document.getElementById("btn-ia-rt-refrescar");
    if (btnRef) btnRef.onclick = function () {
      btnRef.disabled = true;
      /* Refresco de catálogos: GRATUITO (solo listar), forzando que cada
         fuente vuelva a consultar su origen, sin llamadas de generación. */
      iaTiempoCargar(true, "catalogo", "", true).then(function () {
        btnRef.disabled = false;
      });
    };
    var btnGen = document.getElementById("btn-ia-rt-generar");
    if (btnGen) btnGen.onclick = function () {
      var alcance = selNuevo ? selNuevo.value : "";
      if (!alcance) return;
      if (alcance === "__todos__") {
        /* Varios modelos: se anuncia CUÁNTAS llamadas y se pide
           confirmación. El servidor las hace en serie y con tope. */
        var n = objetivos.length;
        /* Decisión 12: se usa confirmarAdmin(), el cuadro que el resto de
           Administración ya usa, en lugar de la ventana del navegador. */
        confirmarAdmin(T("admin.iaRt.confirmarLote", { n: n },
            "Se harán {n} llamadas reales mínimas, una por modelo y en serie. Puede consumir créditos. ¿Continuar?"), function () {
          btnGen.disabled = true;
          iaTiempoCargar(true, "generacion_lote", "").then(function () {
            btnGen.disabled = false;
          }, function () { btnGen.disabled = false; });
        });
      } else {
        var partes = alcance.split("::");
        /* Decisión 13: igual, con el cuadro propio de Administración. */
        confirmarAdmin(T("admin.iaRt.confirmarGeneracion",
            "Esto enviará una petición mínima al proveedor (respuesta corta). Puede consumir créditos. ¿Continuar?"), function () {
          btnGen.disabled = true;
          iaTiempoCargar(true, "generacion", partes[0], false, partes[1])
            .then(function () { btnGen.disabled = false; },
                  function () { btnGen.disabled = false; });
        });
      }
    };
    caja.querySelectorAll("[data-ia-rt-gen]").forEach(function (b) {
      b.onclick = function () {
        var fuente = b.getAttribute("data-ia-rt-gen");
        /* Decisión 14: igual. */
        confirmarAdmin(T("admin.iaRt.confirmarGeneracion",
          "Esto enviará una petición mínima al proveedor (respuesta corta). Puede consumir créditos. ¿Continuar?"), function () {
          b.disabled = true;
          iaTiempoCargar(true, "generacion", fuente).then(function () {
            b.disabled = false;
          }, function () { b.disabled = false; });
        });
      };
    });
  }

    /* ================= Control de IA (v15.10.1) =================
       Un solo bloque para TODA la IA: interruptor general, proveedor global,
       límites, quién puede usarla, qué se ha pedido y qué avisos hay. Todo se
       guarda en el servidor; aquí solo se manda y se pinta. */
    var iaControl = { control: null, usuario: "" };

    function iaControlNum(id, porDefecto) {
      var el = document.getElementById(id);
      var v = el ? parseInt(el.value, 10) : NaN;
      return isNaN(v) ? porDefecto : v;
    }

    function iaControlGuardar() {
      var cuerpo = {
        ia_global_activa: document.getElementById("ia-global-on").checked,
        ia_proveedor_defecto: document.getElementById("ia-prov").value,
        ia_limite_min: iaControlNum("ia-lim-min", 10),
        ia_limite_hora: iaControlNum("ia-lim-hora", 100),
        ia_limite_dia: iaControlNum("ia-lim-dia", 400),
        ia_limite_tokens_dia: iaControlNum("ia-lim-tok", 0),
        ia_alerta_pico: iaControlNum("ia-alerta", 25),
        ia_bloqueo_auto: document.getElementById("ia-auto").checked,
        ia_registro_contenido: document.getElementById("ia-reg-cont").checked,
        ia_retencion_dias: iaControlNum("ia-retencion", 90)
      };
      post("api/admin/ia/control", cuerpo).then(function (j) {
        ponerAviso(j.ok
          ? T("admin.iaControlGuardado",
              "Control de IA guardado. Surte efecto en el acto.")
          : T("comun.error", { e: j.error || "" }, "Error: " + (j.error || "")),
          !j.ok);
        if (j.ok) iaControlPintar();
      });
    }

    /* ---------- Gestión de IA (FreeLLMAPI propio) ----------
       Todo sale de la API de administración del router. Las API Keys
       nunca se piden ni se muestran: sólo metadatos. */
    var flmEstado = { ok: false };

    function flmAvisar(txt, esError) {
      var caja = document.getElementById("admin-flm-resumen");
      var av = document.getElementById("admin-aviso-general");
      if (av) av.innerHTML = '<p class="' + (esError ? "aviso" : "ayuda") +
        "'>" + esc(txt) + "</p>";
      if (caja && esError) caja.textContent = txt;
    }

    function flmPost(ruta, datos, okMensaje) {
      fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datos || {})
      }).then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.ok) {
            flmAvisar(okMensaje || T("comun.guardado", "Guardado"), false);
            flmPintar();
          } else {
            flmAvisar(T("comun.error", { e: (j && j.error) || "" },
                        "Error: " + ((j && j.error) || "")), true);
          }
        }).catch(function (e) {
          flmAvisar(T("comun.error", { e: "" + e }, "Error"), true);
        });
    }

    function flmPintar() {
      var caja = document.getElementById("admin-flm");
      if (!caja) return;
      caja.innerHTML = '<p class="ayuda">' +
        esc(T("common.cargando", "Cargando…")) + "</p>";
      fetch("api/admin/flm/estado")
        .then(function (r) { return r.json(); })
        .then(function (j) {
          flmEstado = j || {};
          var res = document.getElementById("admin-flm-resumen");
          if (res && j && j.ok) {
            res.textContent = T("admin.flmResumen",
              { p: j.proveedores || 0, m: j.modelos || 0 },
              "router: {p} proveedores · {m} modelos");
          }
          var html = "";
          /* 1. Estado del router */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.flmEstado", "Estado del router")) + "</h3>";
          if (j && j.ok) {
            html += '<p>' + esc(T("admin.flmOk",
              "Conectado con el FreeLLMAPI de SkateDS.")) + " · <code>" +
              esc(j.router || "") + "</code></p>";
          } else {
            html += '<p class="aviso">' + esc(T("comun.error",
              { e: (j && j.error) || "" },
              "Error: " + ((j && j.error) || ""))) + "</p>";
          }
          html += "</div>";
          /* 2. Credenciales de administración */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.flmCred", "Acceso de administración")) + "</h3>";
          html += '<p class="ayuda">' + esc(T("admin.flmCredAyuda",
            "Usuario y contraseña del panel de FreeLLMAPI. Se guardan cifrados " +
            "en el servidor (solo administrador) y nunca se muestran.")) +
            "</p>";
          if (j && j.admin_configurado) {
            html += '<p>' + esc(T("admin.flmCredPuesta",
              "Credenciales guardadas para:")) + " <code>" +
              esc(j.email || "") + "</code></p>";
          }
          html += '<input type="email" id="flm-email" placeholder="' +
            esc(T("admin.flmEmail", "usuario del router")) +
            '" size="28"> <input type="password" id="flm-pass" placeholder="' +
            esc(T("admin.flmPass", "contraseña")) +
            '" size="28"> <button id="btn-flm-cred" class="primario">' +
            esc(T("comun.guardar", "Guardar")) + "</button>";
          html += "</div>";
          /* 3. Proveedores y claves */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.flmProveedores", "Proveedores y claves")) + "</h3>";
          html += '<div id="flm-lista-proveedores">' +
            esc(T("common.cargando", "Cargando…")) + "</div>";
          html += '<p class="ayuda">' + esc(T("admin.flmClaveAyuda",
            "La clave se envía al router y no se vuelve a mostrar. Puedes " +
            "cambiarla cuando quieras.")) + "</p>";
          html += '<input id="flm-plat" placeholder="' +
            esc(T("admin.flmPlataforma", "plataforma (p. ej. groq)")) +
            '" size="20"> <input type="password" id="flm-key" placeholder="' +
            esc(T("admin.flmClave", "API Key")) +
            '" size="30"> <input id="flm-label" placeholder="' +
            esc(T("admin.flmEtiqueta", "etiqueta (opcional)")) +
            '" size="18"> <button id="btn-flm-clave" class="primario">' +
            esc(T("admin.flmAnadirClave", "Añadir clave")) + "</button>";
          html += "</div>";
          /* 4. Modelos */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.flmModelos", "Modelos")) + "</h3>";
          html += '<div id="flm-lista-modelos">' +
            esc(T("common.cargando", "Cargando…")) + "</div>";
          html += '<input id="flm-mplat" placeholder="' +
            esc(T("admin.flmMPlataforma", "plataforma")) +
            '" size="16"> <input id="flm-mid" placeholder="' +
            esc(T("admin.flmMId", "identificador del modelo")) +
            '" size="26"> <input id="flm-mname" placeholder="' +
            esc(T("admin.flmMNombre", "nombre visible")) +
            '" size="20"> <button id="btn-flm-modelo" class="primario">' +
            esc(T("admin.flmAnadirModelo", "Añadir modelo")) + "</button>";
          html += "</div>";
          /* 5. Asignación por función */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.flmAsignar", "Modelo por función")) + "</h3>";
          html += '<p class="ayuda">' + esc(T("admin.flmAsignarAyuda",
            "Elige qué modelo del router usa cada función de SkateDS. Si lo " +
            "dejas vacío, se usa «auto», como siempre.")) + "</p>";
          html += '<div id="flm-lista-asig">' +
            esc(T("common.cargando", "Cargando…")) + "</div>";
          html += "</div>";
          caja.innerHTML = html;
          flmEnganchar();
          flmCargarListas();
        });
    }

    /* ---------- Modelos por proveedor y prueba general (v15.18.1) ---------- */
    var flmModelosPorProv = {};
    var flmModelosOrden = [];
    var flmPruebaUltimo = null;

    /* Último resultado REAL de un modelo: de la prueba general guardada
       o de IA en tiempo real. Nunca se inventa: si no hay dato, «—». */
    function flmUltimoResultado(modelId) {
      var u = flmPruebaUltimo || {};
      var r = (u.resultados || []).filter(function (x) {
        return x.modelId === modelId;
      })[0];
      if (r) {
        return r.ok ? "🟢 " + (r.ts || "") : "🔴 " + (r.ts || "") +
          (r.error ? " — " + r.error : "");
      }
      var m = (iaTiempoUltimo && iaTiempoUltimo.estado &&
        iaTiempoUltimo.estado.modelos) || {};
      var k = "freellmapi::" + modelId;
      var e = m[k] || {};
      if (e.estado === "operativa") return "🟢 " + (e.ultimaComprobacion || "");
      if (e.estado === "caida") return "🔴 " + (e.ultimaComprobacion || "");
      return "—";
    }

    /* PROBAR TODOS: lanza la comprobación real en el servidor y sigue el
       avance. Concurrencia limitada la pone el servidor (3 en paralelo):
       no se satura el router ni los proveedores. */
    function flmProbarTodos() {
      var caja = document.getElementById("flm-prueba-avance");
      if (caja) {
        caja.innerHTML = '<p class="ayuda">' +
          esc(T("admin.flmPruebaEnMarcha",
                "Comprobación en marcha… (puede tardar; puedes seguir trabajando)")) +
          "</p>";
      }
      fetch("api/admin/flm/prueba/iniciar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      }).then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok) {
            if (caja) {
              caja.innerHTML = '<p class="aviso">' +
                esc((j && j.error) || "error") + "</p>";
            }
            return;
          }
          flmPruebaSeguir();
        })
        .catch(function () {
          if (caja) {
            caja.innerHTML = '<p class="aviso">' +
              esc(T("comun.error", { e: "" }, "Error")) + "</p>";
          }
        });
    }

    function flmPruebaSeguir() {
      fetch("api/admin/flm/prueba/estado")
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var caja = document.getElementById("flm-prueba-avance");
          if (!j || !j.ok) return;
          flmPruebaUltimo = j.ultimo || null;
          var pct = j.total ? Math.round(100 * j.hechos / j.total) : 0;
          if (j.en_curso && caja) {
            caja.innerHTML = '<p class="ayuda">' +
              esc(T("admin.flmPruebaAvance", {
                h: j.hechos, t: j.total, ok: j.correctos, mal: j.fallos
              }, "Comprobados {h} de {t} · {ok} correctos · {mal} fallidos")) +
              '</p><progress max="' + j.total + '" value="' + j.hechos +
              '"></progress>';
            setTimeout(flmPruebaSeguir, 1500);
          } else if (caja) {
            var u = j.ultimo || {};
            var filas = "";
            if (flmPruebaUltimo && flmPruebaUltimo.resultados) {
              flmPruebaUltimo.resultados.forEach(function (r) {
                filas += "<li>" + (r.ok ? "🟢" : "🔴") + " " +
                  esc((r.platform || "") + " · " + (r.modelId || "")) +
                  (r.ok ? "" : " — " + esc(r.error || ""));
              });
            }
            caja.innerHTML = '<p class="ayuda">' +
              esc(T("admin.flmPruebaFin", {
                ok: u.correctos || 0, mal: u.fallos || 0, t: u.total || 0
              }, "Prueba terminada: {ok} correctos, {mal} fallidos de {t}")) +
              "</p>" + (filas ? '<ul class="lista">' + filas + "</ul>" : "");
            if (window.flmDetalleModelo) window.flmDetalleModelo();
          }
        })
        .catch(function () {});
    }

    function flmPruebaRefrescar() {
      fetch("api/admin/flm/prueba/estado")
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.ok) flmPruebaUltimo = j.ultimo || null;
        })
        .catch(function () {});
    }

    function flmEnganchar() {
      var b;
      b = document.getElementById("btn-flm-cred");
      if (b) b.onclick = function () {
        flmPost("api/admin/flm/credenciales", {
          email: document.getElementById("flm-email").value,
          password: document.getElementById("flm-pass").value
        }, T("admin.flmCredOk", "Credenciales guardadas"));
        document.getElementById("flm-pass").value = "";
      };
      b = document.getElementById("btn-flm-clave");
      if (b) b.onclick = function () {
        flmPost("api/admin/flm/clave", {
          platform: document.getElementById("flm-plat").value,
          key: document.getElementById("flm-key").value,
          label: document.getElementById("flm-label").value
        }, T("admin.flmClaveOk", "Clave guardada en el router"));
        document.getElementById("flm-key").value = "";
      };
      b = document.getElementById("btn-flm-modelo");
      if (b) b.onclick = function () {
        flmPost("api/admin/flm/modelo", {
          platform: document.getElementById("flm-mplat").value,
          modelId: document.getElementById("flm-mid").value,
          displayName: document.getElementById("flm-mname").value
        }, T("admin.flmModeloOk", "Modelo añadido"));
      };
    }

    function flmCargarListas() {
      fetch("api/admin/flm/proveedores")
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var c = document.getElementById("flm-lista-proveedores");
          if (!c) return;
          if (!j || !j.ok) {
            c.innerHTML = '<p class="aviso">' + esc(T("comun.error",
              { e: (j && j.error) || "" },
              "Error: " + ((j && j.error) || ""))) + "</p>";
            return;
          }
          var provs = (j.proveedores || []).filter(function (p) {
            return p.configured || (p.keyCount || 0) > 0;
          });
          if (!provs.length) {
            c.innerHTML = "<p>" + esc(T("admin.flmSinProveedores",
              "Todavía no hay claves configuradas en el router.")) + "</p>";
            return;
          }
          /* Estado REAL de cada proveedor, del router (no de que exista
             la clave): verde solo si el router vio funcionar alguna. */
          var h = '<table class="tabla"><tr><th>' +
            esc(T("admin.flmPlataforma", "plataforma")) + "</th><th>" +
            esc(T("comun.nombre", "Nombre")) + "</th><th>" +
            esc(T("admin.flmClaves", "claves activas")) + "</th><th>" +
            esc(T("admin.flmEstadoCol", "estado")) + "</th><th>" +
            esc(T("admin.flmUltimaComprobacion", "última comprobación")) +
            "</th><th>" + esc(T("comun.motivo", "motivo")) + "</th></tr>";
          var colores = { verde: "verde", amarillo: "amarillo",
                          rojo: "rojo" };
          fetch("api/admin/flm/claves")
            .then(function (r) { return r.json(); })
            .then(function (e) {
              var por = {};
              ((e && e.proveedores) || []).forEach(function (x) {
                por[x.platform] = x;
              });
              provs.forEach(function (p) {
                var st = por[p.platform] || {};
                var color = colores[st.estado] || "amarillo";
                var punto = color === "verde" ? "🟢" :
                  color === "rojo" ? "🔴" : "🟠";
                var motivo = st.estado === "verde" ? "clave validada" :
                  (st.motivo || "sin comprobar");
                h += "<tr><td><code>" + esc(p.platform || "") +
                  "</code></td><td>" + esc(p.name || p.platform || "") +
                  "</td><td>" + (p.enabledKeyCount || 0) + " / " +
                  (p.keyCount || 0) + "</td><td>" + punto + " " +
                  esc(st.estado || "amarillo") + "</td><td>" +
                  esc(st.ultimaComprobacion || "—") + "</td><td>" +
                  esc(motivo) + "</td></tr>";
              });
              c.innerHTML = h + "</table>";
            })
            .catch(function () {
              provs.forEach(function (p) {
                h += "<tr><td><code>" + esc(p.platform || "") +
                  "</code></td><td>" + esc(p.name || p.platform || "") +
                  "</td><td>" + (p.enabledKeyCount || 0) + " / " +
                  (p.keyCount || 0) + "</td><td>🟠 amarillo</td><td>—</td>" +
                  "<td>" + esc(T("admin.flmEstadoNoLeido",
                    "no se pudo leer el estado del router")) +
                  "</td></tr>";
              });
              c.innerHTML = h + "</table>";
            });
        });

      fetch("api/admin/flm/modelos")
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var c = document.getElementById("flm-lista-modelos");
          if (!c) return;
          if (!j || !j.ok) {
            c.innerHTML = '<p class="aviso">' + esc(T("comun.error",
              { e: (j && j.error) || "" },
              "Error: " + ((j && j.error) || ""))) + "</p>";
            return;
          }
          var ms = (j.modelos || []).filter(function (m) { return m.enabled; });
          if (!ms.length) {
            c.innerHTML = "<p>" + esc(T("admin.flmSinModelos",
              "Ningún modelo activo en el router.")) + "</p>";
            return;
          }
          /* Organización jerárquica: primero el proveedor, luego SUS
             modelos. Con catálogos de cientos de modelos, una tabla plana
             no se puede gestionar; dos desplegables sí. */
          var porProv = {};
          ms.forEach(function (m) {
            var p = m.platform || "?";
            (porProv[p] = porProv[p] || []).push(m);
          });
          var provs = Object.keys(porProv).sort();
          var h = '<div class="botones">' +
            '<label class="mini">' +
            esc(T("admin.flmElegirProveedor", "Proveedor")) + " " +
            '<select id="flm-prov-sel" class="mini">' +
            provs.map(function (p) {
              return '<option value="' + esc(p) + '">' + esc(p) + " (" +
                porProv[p].length + ")</option>";
            }).join("") + "</select></label> " +
            '<label class="mini">' +
            esc(T("admin.flmElegirModelo", "Modelo")) + " " +
            '<input id="flm-mod-filtro" class="mini" size="12" placeholder="' +
            esc(T("admin.flmFiltrar", "filtrar")) + '"> ' +
            '<select id="flm-mod-sel" class="mini" size="1"></select></label>' +
            '<button id="btn-flm-probar-todos" class="primario mini">' +
            esc(T("admin.flmProbarTodos", "PROBAR TODOS LOS MODELOS")) +
            "</button></div>";
          h += '<div id="flm-prueba-avance"></div>';
          h += '<div id="flm-modelo-detalle"></div>';
          c.innerHTML = h;
          flmModelosPorProv = porProv;
          flmModelosOrden = [];

          function pintarModelos() {
            var prov = document.getElementById("flm-prov-sel").value;
            var filtro = (document.getElementById("flm-mod-filtro").value ||
              "").toLowerCase();
            var lista = (porProv[prov] || []).filter(function (m) {
              return !filtro ||
                (m.modelId || "").toLowerCase().indexOf(filtro) >= 0 ||
                (m.displayName || "").toLowerCase().indexOf(filtro) >= 0;
            });
            flmModelosOrden = lista;
            var sel = document.getElementById("flm-mod-sel");
            sel.innerHTML = lista.map(function (m) {
              return '<option value="' + m.id + '">' +
                esc((m.displayName || m.modelId || "") +
                    " · " + (m.modelId || "")) + "</option>";
            }).join("");
            pintarDetalleModelo();
          }

          function pintarDetalleModelo() {
            var sel = document.getElementById("flm-mod-sel");
            var id = sel.value;
            var m = flmModelosOrden.filter(function (x) {
              return String(x.id) === String(id);
            })[0];
            var d = document.getElementById("flm-modelo-detalle");
            if (!m) { d.innerHTML = ""; return; }
            var fila = '<table class="tabla"><tr><th>' +
              esc(T("comun.nombre", "Nombre")) + "</th><th>" +
              esc(T("admin.flmMId", "identificador del modelo")) + "</th><th>" +
              esc(T("admin.flmContexto", "contexto")) + "</th><th>" +
              esc(T("admin.flmUltimaComprobacion", "última comprobación")) +
              "</th><th></th></tr><tr><td>" +
              esc(m.displayName || m.modelId || "") + "</td><td><code>" +
              esc(m.modelId || "") + "</code></td><td>" +
              (m.contextWindow || "—") + "</td><td>" +
              esc(flmUltimoResultado(m.modelId)) + "</td><td>" +
              '<button class="mini" data-flm-test="' + m.id + '">' +
              esc(T("admin.flmProbar", "Probar")) + "</button> " +
              '<button class="mini" data-flm-off="' + m.id + '">' +
              esc(T("admin.flmDesactivar", "Desactivar")) + "</button></td></tr>";
            d.innerHTML = fila + "</table>";
            d.querySelectorAll("[data-flm-test]").forEach(function (b) {
              b.onclick = function () {
                flmPost("api/admin/flm/modelo/probar",
                  { id: +b.getAttribute("data-flm-test") },
                  T("admin.flmProbado", "Prueba lanzada"));
              };
            });
            d.querySelectorAll("[data-flm-off]").forEach(function (b) {
              b.onclick = function () {
                flmPost("api/admin/flm/modelo/editar",
                  { id: +b.getAttribute("data-flm-off"), enabled: false },
                  T("admin.flmDesactivado", "Modelo desactivado"));
              };
            });
          }
          window.flmPintarModelos = pintarModelos;
          window.flmDetalleModelo = pintarDetalleModelo;
          document.getElementById("flm-prov-sel").onchange = pintarModelos;
          document.getElementById("flm-mod-sel").onchange =
            pintarDetalleModelo;
          document.getElementById("flm-mod-filtro").oninput = pintarModelos;
          document.getElementById("btn-flm-probar-todos").onclick =
            flmProbarTodos;
          pintarModelos();
          flmPruebaRefrescar();
        });

      fetch("api/admin/flm/asignar")
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var c = document.getElementById("flm-lista-asig");
          if (!c) return;
          var asig = (j && j.asignacion) || {};
          var funciones = ["general", "analisis", "explicacion", "idea",
                           "montaje", "coreografia", "consolidacion",
                           "reglamento", "reescritura"];
          var h = '<table class="tabla"><tr><th>' +
            esc(T("admin.flmFuncion", "función")) + "</th><th>" +
            esc(T("admin.flmModeloAsignado", "modelo")) + "</th></tr>";
          funciones.forEach(function (f) {
              h += '<tr><td>' + esc(f) +
                '</td><td><input data-flm-fun="' + f +
                '" value="' + esc(asig[f] || "") +
                '" placeholder="auto" size="24"></td></tr>';
          });
          c.innerHTML = h + "</table>" +
            '<button id="btn-flm-asig" class="primario">' +
            esc(T("comun.guardar", "Guardar")) + "</button>";
          document.getElementById("btn-flm-asig").onclick = function () {
            c.querySelectorAll("[data-flm-fun]").forEach(function (inp) {
              flmPost("api/admin/flm/asignar", {
                funcion: inp.getAttribute("data-flm-fun"),
                modelo: inp.value
              }, T("admin.flmAsigOk", "Asignación guardada"));
            });
          };
        });
    }

    function iaControlPintar() {
      var caja = document.getElementById("admin-ia-control");
      if (!caja) return;
      fetch("api/admin/ia/control", { method: "GET" })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok) {
            caja.innerHTML = '<p class="aviso">' +
              esc(T("comun.error", { e: (j && j.error) || "" },
                    "Error: " + ((j && j.error) || ""))) + "</p>";
            return;
          }
          iaControl.control = j.control;
          var c = j.control;
          var res = document.getElementById("admin-ia-control-resumen");
          if (res) {
            res.textContent = T("admin.iaControlResumen",
              { e: c.ia_global_activa ? "sí" : "no", p: c.ia_proveedor_defecto },
              "IA: {e} · proveedor: {p}");
          }
          var html = "";
          /* 1 y 2: interruptor general y proveedor global */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.iaGlobal", "Interruptor general")) + "</h3>";
          html += '<label class="opcion"><input type="checkbox" id="ia-global-on"' +
            (c.ia_global_activa ? " checked" : "") + "> " +
            esc(T("admin.iaGlobalOn",
              "La IA está disponible para los usuarios autorizados")) + "</label>";
          html += '<p class="ayuda">' + esc(T("admin.iaGlobalAyuda",
            "Apagada, NADIE puede usar las funciones de IA. Tus comprobaciones " +
            "de credenciales y pruebas de proveedor siguen funcionando: son de " +
            "diagnóstico, no de uso.")) + "</p>";
          html += '<label>' + esc(T("admin.iaProveedor", "Proveedor para toda la app")) +
            ' <select id="ia-prov">';
          (c.proveedores || []).forEach(function (p) {
            var nombre = { auto: T("comun.auto", "Auto (elige la que responda)"),
                           groq: "Groq", vireonix: "Vireonix",
                           freellmapi: "FreeLLMAPI", nvidia: "NVIDIA",
                           runcomputer: "Runcomputer",
                           freeinference: "FreeInference",
                           opencode: "OpenCode",
                           ninguna: T("nav.iaNinguna", "Ninguna") }[p] || p;
            html += '<option value="' + p + '"' +
              (c.ia_proveedor_defecto === p ? " selected" : "") + ">" +
              esc(nombre) + "</option>";
          });
          html += "</select></label>";
          html += '<p class="ayuda">' + esc(T("admin.iaProveedorAyuda",
            "Si eliges uno concreto, se usa en TODAS las funciones " +
            "(Validación, Coreografía y Compositor), lo pida quien lo pida. " +
            "Si ese proveedor falla, se dice y se registra: no se cambia a " +
            "otro a tus espaldas. Con «Auto» rige el orden de siempre " +
            "(Groq → Vireonix → FreeLLMAPI → NVIDIA) y sí hay conmutación.")) +
            "</p></div>";

          /* 3 y 9: límites de consumo */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.iaLimites", "Límites de uso por usuario")) + "</h3>";
          html += '<p class="ayuda">' + esc(T("admin.iaLimitesAyuda",
            "0 = sin límite. Se cuentan en el servidor antes de llamar al " +
            "proveedor; quien llega a uno recibe un aviso claro y el rechazo " +
            "queda registrado. Los administradores quedan fuera para poder " +
            "seguir diagnosticando.")) + "</p>";
          html += iaLimitesTabla(c);
          html += "</div>";

          /* 10: avisos y bloqueo automático */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.iaAlertas", "Avisos y bloqueo automático")) + "</h3>";
          html += '<label class="opcion"><input type="checkbox" id="ia-auto"' +
            (c.ia_bloqueo_auto ? " checked" : "") + "> " +
            esc(T("admin.iaAutoOn",
              "Bloquear automáticamente a quien triplique el umbral de pico")) +
            "</label>";
          html += '<p class="ayuda">' + esc(T("admin.iaAutoAyuda",
            "APAGADO a propósito: un bloqueo automático puede alcanzar a " +
            "quien no debe. Encendido, solo se bloquea AL USUARIO que pasa el " +
            "umbral, nunca a la instalación entera, y queda en el registro " +
            "con su motivo y su fecha.")) + "</p>";
          html += '<label>' + esc(T("admin.iaAlerta",
            "Aviso de pico (peticiones en 10 min por usuario)")) +
            ' <input type="number" id="ia-alerta" min="5" max="500" value="' +
            (c.ia_alerta_pico || 25) + '" style="width:80px"></label> ';

          /* privacidad del registro */
          html += '<h3>' + esc(T("admin.iaRegistro", "Registro de peticiones")) +
            "</h3>";
          html += '<label class="opcion"><input type="checkbox" id="ia-reg-cont"' +
            (c.ia_registro_contenido ? " checked" : "") + "> " +
            esc(T("admin.iaRegCont",
              "Guardar un resumen de cada petición (hash y primeros caracteres, " +
              "con los secretos tapados)")) + "</label>";
          html += '<label>' + esc(T("admin.iaRetencion",
            "Días que se conserva el registro")) +
            ' <input type="number" id="ia-retencion" min="1" max="3650" value="' +
            (c.ia_retencion_dias || 90) + '" style="width:80px"></label> ';
          html += '<p class="ayuda">' + esc(T("admin.iaRegAyuda",
            "Nunca se guardan claves, contraseñas ni tokens: solo quién, " +
            "cuándo, qué función, proveedor, modelo, duración, tokens y un " +
            "resumen del prompt. Lo consulta solo el administrador.")) + "</p>";
          html += '<button id="btn-ia-control-guardar" class="primario">' +
            esc(T("comun.btnGuardarConfig", "Guardar configuración")) +
            "</button></div>";

          /* 11: permisos por usuario */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.iaUsuarios", "Permiso de IA por usuario")) + "</h3>";
          html += '<p class="ayuda">' + esc(T("admin.iaUsuariosAyuda",
            "Cada cuenta puede tener IA permitida o bloqueada, al margen del " +
            "interruptor general. Bloquear a alguien no afecta a los demás.")) +
            "</p>";
          html += '<div id="ia-usuarios-lista"><p class="ayuda">' +
            esc(T("common.cargando", "Cargando…")) + "</p></div>";
          html += '<label>' + esc(T("admin.iaMotivo", "Motivo (opcional)")) +
            ' <input type="text" id="ia-motivo" style="min-width:240px"></label>';
          html += "</div>";

          /* 7 y 8: historial */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.iaHistorial", "Historial de uso")) + "</h3>";
          html += '<label>' + esc(T("admin.iaHistUsuario", "Usuario")) +
            ' <select id="ia-hist-usuario"><option value="">' +
            esc(T("admin.iaHistTodos", "Todos")) + "</option></select></label> ";
          html += '<label>' + esc(T("admin.iaHistDias", "Días")) +
            ' <input type="number" id="ia-hist-dias" min="0" max="3650" ' +
            'value="30" style="width:70px"></label> ';
          html += '<button id="btn-ia-hist" class="mini">' +
            esc(T("admin.iaHistVer", "Ver historial")) + "</button> ";
          html += '<div id="ia-hist-salida"></div></div>';

          /* 10: avisos detectados */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.iaAvisos", "Avisos de uso anormal")) + "</h3>";
          html += '<button id="btn-ia-alertas" class="mini">' +
            esc(T("admin.iaAvisosVer", "Buscar avisos")) + "</button> ";
          html += '<div id="ia-alertas-salida"></div></div>';

          /* 12: historial de cambios administrativos */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.iaCambios", "Cambios administrativos")) + "</h3>";
          html += '<div id="ia-cambios-salida"></div></div>';

          /* FFmpeg: prueba real */
          html += '<div class="grupo"><h3>' +
            esc(T("admin.ffmpegTitulo", "FFmpeg")) + "</h3>";
          html += '<p class="ayuda">' + esc(T("admin.ffmpegAyuda",
            "Comprueba el binario de verdad: versión, compilación, codecs y " +
            "una codificación de prueba con imagen y sonido.")) + "</p>";
          html += '<button id="btn-ffmpeg-prueba" class="mini">' +
            esc(T("admin.ffmpegBoton", "Comprobar FFmpeg")) + "</button> ";
          html += '<div id="ffmpeg-salida"></div></div>';

          caja.innerHTML = html;
          // Auditoría 2026-12-21: si el admin cambia de subpestaña antes de
          // que responda el fetch, estos botones ya no existen y asignar
          // onclick sobre null lanzaba un error JS en consola.
          var _b;
          if ((_b = document.getElementById("btn-ia-control-guardar"))) _b.onclick = iaControlGuardar;
          if ((_b = document.getElementById("btn-ia-hist"))) _b.onclick = iaHistorialVer;
          if ((_b = document.getElementById("btn-ia-alertas"))) _b.onclick = iaAlertasVer;
          if ((_b = document.getElementById("btn-ffmpeg-prueba"))) _b.onclick = ffmpegPruebaVer;
          iaUsuariosPintar();
          iaAlertasVer();
        })
        .catch(function (e) {
          /* Antes, un fallo aquí dejaba el bloque en «Cargando…» para siempre
             y no se sabía por qué. */
          caja.innerHTML = '<p class="aviso">' +
            esc(T("comun.error", { e: (e && e.message) || e },
                  "Error: " + ((e && e.message) || e))) + "</p>";
        });
    }

    function iaLimitesTabla(c) {
      var filas = [
        ["ia-lim-min", c.ia_limite_min, T("admin.iaLimMin", "Peticiones por minuto")],
        ["ia-lim-hora", c.ia_limite_hora, T("admin.iaLimHora", "Peticiones por hora")],
        ["ia-lim-dia", c.ia_limite_dia, T("admin.iaLimDia", "Peticiones al día")],
        ["ia-lim-tok", c.ia_limite_tokens_dia, T("admin.iaLimTok",
          "Tokens al día (0 = sin límite; solo si el proveedor los informa)")]
      ];
      var h = "";
      filas.forEach(function (f) {
        h += '<label>' + esc(f[2]) +
          ' <input type="number" id="' + f[0] + '" min="0" max="100000" value="' +
          (f[1] || 0) + '" style="width:90px"></label> ';
      });
      return h;
    }

    function iaUsuariosPintar() {
      var caja = document.getElementById("ia-usuarios-lista");
      if (!caja) return;
      post("api/admin/ia/usuarios", {}).then(function (j) {
        if (!j || !j.ok) {
          caja.innerHTML = '<p class="aviso">' +
            esc(T("comun.error", { e: (j && j.error) || "" },
                  "Error: " + ((j && j.error) || ""))) + "</p>";
          return;
        }
        var h = '<table class="tabla"><thead><tr><th>' +
          esc(T("admin.usuarios", "Usuario")) + "</th><th>" +
          esc(T("admin.rol", "Rol")) + "</th><th>" +
          esc(T("admin.iaPermitida", "Permitir uso de IA")) + "</th><th>" +
          esc(T("admin.iaMotivo", "Motivo")) + "</th><th>" +
          esc(T("admin.iaDesde", "Desde")) + "</th><th></th></tr></thead><tbody>";
        (j.usuarios || []).forEach(function (u) {
          var bloqueado = !u.ia_permitida;
          h += "<tr><td>" + esc(u.usuario) +
            (u.email ? ' <span class="ayuda">' + esc(u.email) + "</span>" : "") +
            "</td><td>" + esc(u.rol || "—") + "</td><td>" +
            (bloqueado
              ? '<span class="aviso">' + esc(T("comun.no", "NO")) + "</span>"
              : '<span class="ok">' + esc(T("comun.si", "SÍ")) + "</span>") +
            (u.ia_auto ? ' <span class="ayuda">' +
              esc(T("admin.iaAutoMarca", "(automático)")) + "</span>" : "") +
            "</td><td>" + esc(u.ia_motivo || "") + "</td><td>" +
            esc(u.ia_desde || "") + "</td><td>" +
            '<button class="mini" data-ia-uid="' + esc(u.usuario_id) +
            '" data-ia-per="' + (bloqueado ? "1" : "0") + '">' +
            esc(bloqueado ? T("admin.iaPermitirBtn", "Permitir")
                          : T("admin.iaBloquearBtn", "Bloquear")) +
            "</button></td></tr>";
        });
        h += "</tbody></table>";
        caja.innerHTML = h;
        Array.prototype.forEach.call(
          caja.querySelectorAll("[data-ia-uid]"), function (b) {
            b.onclick = function () {
              var uid = b.getAttribute("data-ia-uid");
              var permitir = b.getAttribute("data-ia-per") === "1";
              var motivo = (document.getElementById("ia-motivo") || {}).value || "";
              post("api/admin/ia/usuario", {
                usuario_id: uid, permitida: permitir, motivo: motivo
              }).then(function (jj) {
                ponerAviso(jj.ok
                  ? T("admin.iaPermisoCambiado", "Permiso de IA actualizado.")
                  : T("comun.error", { e: jj.error || "" },
                      "Error: " + (jj.error || "")), !jj.ok);
                iaUsuariosPintar();
                iaAlertasVer();
              });
            };
          });
      });
    }

    function iaHistorialVer() {
      var caja = document.getElementById("ia-hist-salida");
      if (!caja) return;
      caja.innerHTML = '<p class="ayuda">' +
        esc(T("common.cargando", "Cargando…")) + "</p>";
      var sel = document.getElementById("ia-hist-usuario");
      var uid = sel ? sel.value : "";
      var dias = (document.getElementById("ia-hist-dias") || {}).value || 30;
      post("api/admin/ia/historial", { usuario_id: uid, dias: dias, limite: 60 })
        .then(function (j) {
          if (!j || !j.ok) {
            caja.innerHTML = '<p class="aviso">' +
              esc(T("comun.error", { e: (j && j.error) || "" },
                    "Error: " + ((j && j.error) || ""))) + "</p>";
            return;
          }
          var s = j.stats || {};
          var SIN = T("admin.iaSinDato", "sin dato");
          var tok = s.tokens_con_dato
            ? ("entrada " + (s.tokens_in || 0) + " · salida " + 0 +
               " · con dato en " + s.tokens_con_dato + " peticiones")
            : SIN;
          var filas = [
            [T("admin.iaHistTotal", "Peticiones"), s.total],
            [T("admin.iaHistOk", "Correctas"), s.ok],
            [T("admin.iaHistFallos", "Fallidas"), s.fallos],
            [T("admin.iaHistRechazadas", "Rechazadas (límite o bloqueo)"), s.rechazados],
            [T("admin.iaHistDuracion", "Duración media (s)"),
             (s.duracion_media === null || s.duracion_media === undefined) ? SIN : s.duracion_media],
            [T("admin.iaHistTokens", "Tokens"), tok],
            [T("admin.iaHistPrimera", "Primera"), s.primero || "—"],
            [T("admin.iaHistUltima", "Última"), s.ultimo || "—"]
          ];
          var h = '<table class="tabla"><tbody>';
          filas.forEach(function (f) {
            h += "<tr><th>" + esc(f[0]) + "</th><td>" + esc(String(f[1])) +
              "</td></tr>";
          });
          h += "</tbody></table>";
          h += "<p><b>" + esc(T("admin.iaHistPorFuncion", "Por función")) +
            "</b>: " + esc(Object.keys(s.por_funcion || {}).map(function (k) {
              return k + " = " + s.por_funcion[k]; }).join(", ") || "—") + "</p>";
          h += "<p><b>" + esc(T("admin.iaHistPorProveedor", "Por proveedor")) +
            "</b>: " + esc(Object.keys(s.por_proveedor || {}).map(function (k) {
              return k + " = " + s.por_proveedor[k]; }).join(", ") || "—") + "</p>";
          h += "<p><b>" + esc(T("admin.iaHistPorDia", "Por día (últimos 14)")) +
            "</b>: " + esc(Object.keys(s.por_dia || {}).slice(-14).map(function (k) {
              return k + " = " + s.por_dia[k]; }).join(", ") || "—") + "</p>";
          if ((s.bloqueos || []).length) {
            h += "<p><b>" + esc(T("admin.iaHistBloqueos", "Historial de bloqueos")) +
              "</b>:</p><ul class='lista'>";
            s.bloqueos.forEach(function (b) {
              h += "<li>" + esc(b.ts || "") + " — " + esc(b.accion || "") +
                " — " + esc(b.detalle || "") + "</li>";
            });
            h += "</ul>";
          }
          h += '<p class="ayuda">' + esc(T("admin.iaHistDetalle",
            "Últimas peticiones. El resumen es lo que se envió, con los " +
            "secretos tapados; el hash permite comprobar una repetición " +
            "exacta.")) + "</p>";
          h += '<table class="tabla"><thead><tr><th>' +
            esc(T("admin.iaHistCuando", "Cuándo")) + "</th><th>" +
            esc(T("admin.iaHistQuien", "Quién")) + "</th><th>" +
            esc(T("admin.iaHistFuncion", "Función")) + "</th><th>" +
            esc(T("admin.iaHistProv", "Proveedor")) + "</th><th>" +
            esc(T("admin.iaHistRes", "Resultado")) + "</th><th>" +
            esc(T("admin.iaHistSeg", "Segundos")) + "</th><th>" +
            esc(T("admin.iaHistPedido", "Lo que se pidió")) +
            "</th></tr></thead><tbody>";
          (j.peticiones || []).forEach(function (p) {
            h += "<tr><td>" + esc(p.ts || "") + "</td><td>" +
              esc(p.usuario || "—") + "</td><td>" + esc(p.funcion || "") +
              "</td><td>" + esc(p.proveedor || "—") + "</td><td>" +
              esc(p.resultado || "") + (p.motivo
                ? ' <span class="aviso">' + esc(p.motivo) + "</span>" : "") +
              "</td><td>" + esc((p.duracion_s === null || p.duracion_s === undefined)
                ? "—" : String(p.duracion_s)) + "</td><td>" +
              esc((p.prompt_resumen || "").slice(0, 70)) +
              (p.prompt_sha ? ' <span class="ayuda">#' + esc(p.prompt_sha) +
                "</span>" : "") + "</td></tr>";
          });
          h += "</tbody></table>";
          caja.innerHTML = h;
        });
    }

    function iaAlertasVer() {
      var caja = document.getElementById("ia-alertas-salida");
      if (!caja) return;
      post("api/admin/ia/alertas", {}).then(function (j) {
        if (!j || !j.ok) return;
        var h = "";
        var avisos = (j.alertas || []).filter(function (a) {
          return a.tipo !== "bloqueado";
        });
        if (avisos.length) {
          h += "<ul class='lista'>";
          avisos.forEach(function (a) {
            h += "<li>⚠ <strong>" + esc(a.usuario || "—") + "</strong> · " +
              esc(a.tipo) + " — " + esc(a.detalle || "") + "</li>";
          });
          h += "</ul>";
        } else {
          h += '<p class="ayuda">' + esc(T("admin.iaSinAvisos",
            "Ningún aviso: nadie se sale de lo normal.")) + "</p>";
        }
        var bloqueados = (j.alertas || []).filter(function (a) {
          return a.tipo === "bloqueado";
        });
        if (bloqueados.length) {
          h += "<p><b>" + esc(T("admin.iaBloqueados", "Con la IA bloqueada")) +
            "</b>:</p><ul class='lista'>";
          bloqueados.forEach(function (a) {
            h += "<li>⛔ <strong>" + esc(a.usuario || "—") + "</strong> · " +
              esc(a.detalle || "") + (a.desde
                ? ' <span class="ayuda">' +
                  esc(new Date(a.desde * 1000).toLocaleString()) + "</span>"
                : "") + "</li>";
          });
          h += "</ul>";
        }
        caja.innerHTML = h;
        var cajasCambios = document.getElementById("ia-cambios-salida");
        if (cajasCambios) {
          var hc = "";
          (j.cambios || []).slice(0, 12).forEach(function (c) {
            hc += "<li>" + esc(c.ts || "") + " · <strong>" + esc(c.accion || "") +
              "</strong> · " + esc(c.detalle || "") + "</li>";
          });
          cajasCambios.innerHTML = hc ? "<ul class='lista'>" + hc + "</ul>"
            : '<p class="ayuda">' + esc(T("admin.iaSinCambios",
                "Todavía no hay cambios administrativos.")) + "</p>";
        }
      });
    }

    function ffmpegPruebaVer() {
      var caja = document.getElementById("ffmpeg-salida");
      if (!caja) return;
      caja.innerHTML = '<p class="ayuda">' +
        esc(T("common.cargando", "Cargando…")) + "</p>";
      post("api/admin/ffmpeg/prueba", {}).then(function (j) {
        var h = "";
        if (!j || !j.ok) {
          h += '<p class="aviso">' + esc(T("admin.ffmpegFallo",
            { e: (j && j.error) || "" },
            "FFmpeg no está disponible: {e}. Las funciones que lo necesitan " +
            "avisan en su sitio.")) + "</p>";
        } else {
          h += "<ul class='lista'>";
          (j.pruebas || []).forEach(function (p) {
            h += "<li>" + (p.ok ? "✅" : "❌") + " <strong>" + esc(p.nombre) +
              "</strong> — " + esc(p.detalle || "") + "</li>";
          });
          h += "</ul>";
          h += '<p class="ayuda">' + esc((j.version || "").slice(0, 90)) +
            " · " + esc(j.ruta || "") + "</p>";
        }
        caja.innerHTML = h;
      });
    }

  function iaTiempoCargar(comprobar, profundidad, fuente, forzar, modelo) {
    var caja = document.getElementById("admin-ia-tiempo");
    if (!caja) return Promise.resolve();
    var opciones = comprobar
      ? { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profundidad: profundidad || "catalogo",
                                 fuente: fuente || "",
                                 forzar: !!forzar,
                                 modelo: modelo || "" }) }
      : { method: "GET" };
    var url = comprobar ? "api/admin/ia/tiempo/comprobar" : "api/admin/ia/tiempo";
    return fetch(url, opciones).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) { iaTiempoPintar(j); }).catch(function () {
      caja.innerHTML = '<p class="ayuda">' + esc(T("admin.iaRt.noVerificado",
        "No se ha podido verificar el estado ahora mismo. Los modelos conservan el último estado conocido; no se marcan como caídos por un fallo de conexión.")) + "</p>";
    });
  }

  function iaTiempoRealArrancar() {
    if (iaTiempoReloj) { clearInterval(iaTiempoReloj); iaTiempoReloj = null; }
    var caja = document.getElementById("admin-ia-tiempo");
    if (!caja) return;
    /* Cambio de idioma en vivo: repintar lo que ya hay (mismo estado,
       textos nuevos) sin recargar la aplicación ni reabrir la pestaña. */
    if (!iaTiempoIdiomaRegistrado && window.MDS &&
        MDS.i18n && MDS.i18n.alCambiar) {
      iaTiempoIdiomaRegistrado = true;
      MDS.i18n.alCambiar(function () {
        var caja2 = document.getElementById("admin-ia-tiempo");
        if (caja2 && iaTiempoUltimo) iaTiempoPintar(iaTiempoUltimo);
      });
    }
    caja.innerHTML = '<p class="ayuda">Cargando…</p>';
    iaTiempoCargar(false);
    /* Automática SOLO con el bloque abierto y la pestaña visible. */
    iaTiempoReloj = setInterval(function () {
      var detalles = caja.closest ? caja.closest("details") : null;
      if (!detalles || !detalles.open || document.hidden) return;
      iaTiempoCargar(true);
    }, 300000);
  }

  /* Un apartado plegable del admin. Sin `open`: nace cerrado. */
  function adminBloque(titulo, id) {
    return '<details class="admin-bloque"><summary>' + titulo + "</summary>" +
      '<div id="' + id + '"><p class="ayuda">Cargando…</p></div></details>';
  }

  function adminCaja(titulo, id) {
    return '<div class="caja"><h2>' + titulo + '</h2><div id="' + id + '">' +
      '<p class="ayuda">Cargando…</p></div></div>';
  }

  /* ---------- Buscar novedades en las fuentes oficiales ----------

     Se juntan todas las direcciones registradas en los reglamentos (las
     nacionales de cada temporada y el documento de cada federación) y se mandan
     al servidor, que las mira una por una. El resultado es una tabla: qué
     fuente ha cambiado, cuál sigue igual y cuál no se ha podido mirar.

     Importante: esto NO descarga ni modifica reglamentos. Solo dice la verdad
     comprobable («este fichero ahora pesa otra cosa»), que es lo único que se
     puede automatizar sin inventarse nada. */
  function recogerFuentes() {
    var lista = [], vistos = {};

    function anade(clave, titulo, url) {
      if (!url || !/^https?:\/\//i.test(url)) return;
      if (vistos[url]) return;
      vistos[url] = true;
      lista.push({ clave: clave, titulo: titulo || url, url: url });
    }

    (MDS.regl.indice.temporadas || []).forEach(function (t) {
      var d = null;
      try { d = MDS.regl.obtener(t.id); } catch (e) { d = null; }
      if (!d) return;
      (d.fuentes || []).forEach(function (f) {
        if (f && f.url) anade(t.id, f.titulo, f.url);
      });
      Object.keys(d.autonomicas || {}).forEach(function (k) {
        var a = d.autonomicas[k] || {};
        if (a.url_documento) anade(k, a.nombre || k, a.url_documento);
      });
    });
    return lista;
  }

  function fechaCorta(cuando) {
    if (!cuando) return "";
    var d = new Date(cuando * 1000);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString();
  }

  /* Fecha Y hora: la detección de una novedad pide la hora, no solo el día. */
  function fechaHora(cuando) {
    if (!cuando) return "";
    var d = new Date(cuando * 1000);
    return isNaN(d.getTime()) ? "" : d.toLocaleString();
  }

  /* Qué cabecera ha variado, en texto. El servidor manda códigos
     ("modificado", "tamano") para que el texto se traduzca aquí y no se
     quede clavado en español. */
  function camposTexto(campos) {
    return (campos || []).map(function (c) {
      return c === "modificado"
        ? T("admin.fuenteCampoModificado", "fecha de modificación")
        : T("admin.fuenteCampoTamano", "tamaño");
    }).join(T("admin.fuenteCampoY", " y "));
  }

  /* La celda de acciones del apartado §5. Solo tiene contenido en las filas
     que han cambiado, que es donde el encargo pide las acciones.
       [👁 Ver documento]   abre la fuente en otra pestaña: no baja nada, no
                            escribe nada, no modifica datos.
       [✏ Actualizar reglamento]  lleva al flujo manual que ya existe. */
  function accionesFila(f) {
    if (!f.cambiado || !f.url) return '<span class="ayuda">—</span>';
    return '<div class="botones" style="margin:0">' +
      '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">👁 ' +
        esc(T("admin.fuenteVer", "Ver documento")) + "</a>" +
      '<button class="mini" type="button" data-fuente-actualizar="1"' +
        ' data-titulo="' + esc(f.titulo || f.url) + '"' +
        ' data-url="' + esc(f.url) + '"' +
        ' data-clave="' + esc(f.clave || "") + '"' +
        ' data-detectado="' + esc(fechaHora(f.revisado)) + '">✏ ' +
        esc(T("admin.fuenteActualizar", "Actualizar reglamento")) + "</button>" +
      "</div>";
  }

  /* §5 — [✏ Actualizar reglamento]: abre el flujo MANUAL que ya existe (el
     bloque «Datos reglamentarios», con su tabla editable y «Guardar capa de
     datos»). Aquí no se reinventa nada: se identifica la fuente con la que ha
     llegado la novedad y se lleva hasta ese bloque. No se baja ni se cambia
     nada por su cuenta, y nunca de forma automática. */
  function abrirFlujoManual(datos) {
    var destino = document.getElementById("admin-regl");
    if (!destino) return;
    var cont = destino.parentNode;
    /* La nota va al lado del bloque, no dentro: así no la borra el repintado
       de la tabla cuando se guarda o se refresca. */
    var nota = document.getElementById("admin-regl-en-curso");
    if (!nota) {
      nota = document.createElement("div");
      nota.id = "admin-regl-en-curso";
      cont.insertBefore(nota, destino);
    }
    nota.innerHTML = '<p class="aviso">✎ ' +
      esc(T("admin.fuenteEnCurso",
            { t: datos.titulo, u: datos.url,
              f: datos.detectado || "—" },
            "Poner al día: {t} ({u}) · detectado el {f}.")) + " " +
      esc(T("admin.fuenteEnCursoPaso",
            "Abre el documento, revisa y corrige la tabla de abajo y guarda " +
            "con «Guardar capa de datos». El flujo es manual: la app no lo " +
            "hace sola.")) + "</p>";
    nota.scrollIntoView({ block: "start" });
  }

  function conectarAcciones(caja) {
    Array.prototype.forEach.call(
      caja.querySelectorAll("[data-fuente-actualizar]"),
      function (b) {
        b.onclick = function () {
          abrirFlujoManual({
            titulo: b.getAttribute("data-titulo"),
            url: b.getAttribute("data-url"),
            clave: b.getAttribute("data-clave"),
            detectado: b.getAttribute("data-detectado")
          });
        };
      });
  }

  function pintarFuentes(j) {
    var caja = document.getElementById("fuentes-resultado");
    if (!caja) return;
    var fs = (j && j.fuentes) || [];
    if (!fs.length) {
      caja.innerHTML = '<p class="aviso">' +
        T("admin.fuentes.sinRegistradas",
          "No hay direcciones registradas que mirar. Añade la fuente al " +
          "reglamento correspondiente.") + "</p>";
      return;
    }
    var h = '<p class="ayuda">' +
      T("admin.fuentes.resumen", { r: j.revisadas, c: j.cambios, f: j.fallidas },
        "{r} dirección(es) mirada(s): <strong>{c}</strong> cambiadas, " +
        "<strong>{f}</strong> que no se han podido mirar.") + "</p>";
    h += '<table class="tabla"><tr><th>' +
      T("reglamento.etFuente", "Fuente") + '</th><th>' +
      T("reglamento.etEstado", "Estado") + '</th><th>' +
      T("admin.fuenteThModificacion", "Última modificación") + '</th><th>' +
      T("admin.fuenteThTamano", "Tamaño") + '</th><th>' +
      T("admin.fuenteThRevision", "Última revisión") + '</th>' +
      "<th>" + esc(T("admin.fuenteAcciones", "Acciones")) + "</th>" +
      "</tr>";
    fs.forEach(function (f) {
      var estado;
      if (f.ok === false) {
        estado = '<span class="aviso">' +
          T("admin.fuenteNoMirar", "No se pudo mirar") + " (" +
          esc(f.error || T("common.sinDetalles", "sin detalles")) + ")</span>";
      } else if (f.cambiado) {
        estado = '<strong style="color:#e0a13a">⚠ ' +
          T("biblioteca.estadoCambiado", "Ha cambiado") + '</strong>';
        var det = fechaHora(f.revisado);
        if (det) {
          estado += '<br><span class="ayuda">' +
            esc(T("admin.fuenteDetectado", { f: det },
                  "detectado el {f}")) +
            "</span>";
        }
        if (f.cambio_campos && f.cambio_campos.length) {
          estado += '<br><span class="ayuda">' +
            esc(T("admin.fuentePor",
                  { c: camposTexto(f.cambio_campos) },
                  "por cambio de {c}")) + "</span>";
        }
      } else if (f.primera_vez) {
        estado = '<span class="ayuda">' +
          T("admin.fuentePrimeraVez", "Primera vez que se mira") + '</span>';
      } else {
        estado = '<span style="color:#6fbf73">' +
          T("admin.fuenteIgual", "Igual que la última vez") + '</span>';
      }
      h += "<tr><td>" +
        (f.url
          ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' +
            esc(f.titulo || f.url) + "</a>"
          : esc(f.titulo || f.url)) +
        (f.clave ? '<br><span class="ayuda">' + esc(f.clave) + "</span>" : "") +
        "</td><td>" + estado + "</td><td>" +
        (f.modificado ? esc(f.modificado) : "<span class='ayuda'>—</span>") +
        "</td><td>" +
        (f.tamano ? Math.round(f.tamano / 1024) + " KB"
                  : "<span class='ayuda'>—</span>") +
        "</td><td>" + (fechaCorta(f.visto) || "<span class='ayuda'>—</span>") +
        "</td><td>" + accionesFila(f) + "</td></tr>";
    });
    h += "</table>";
    if (j.cambios) {
      h += '<p class="aviso"><strong>' +
        T("admin.fuentes.hayCambios", { n: j.cambios },
          "Hay {n} fuente(s) que han cambiado.") + "</strong></p>";
      /* Siguiente paso recomendado y el aviso de que la cabecera no es el
         contenido: las dos cosas que el encargo §5 pide dejar claras para no
         confundir un cambio de fecha o de tamaño con un cambio de texto. */
      h += '<p class="ayuda"><strong>' +
        esc(T("admin.fuenteSiguienteTitulo", "Siguiente paso recomendado:")) +
        "</strong> " +
        esc(T("admin.fuenteSiguiente",
              "abre el documento con «Ver documento», compara lo que dice " +
              "con lo que hay en «Datos reglamentarios» y, si toca cambiarlo, " +
              "pulsa «Actualizar reglamento» para seguir el flujo manual. La " +
              "app no baja ni cambia nada por su cuenta.")) + "</p>";
      h += '<p class="ayuda">' +
        esc(T("admin.fuenteMetadata",
              "«Ha cambiado» significa que la fuente publica otra fecha de " +
              "modificación o otro tamaño que en la última revisión: son " +
              "datos de la cabecera, no la prueba de que el contenido haya " +
              "cambiado. Para confirmarlo hay que abrir el documento.")) +
        "</p>";
    }
    caja.innerHTML = h;
    conectarAcciones(caja);
  }

  function pintarBotonFuentes() {
    var b = document.getElementById("btn-fuentes");
    if (!b) return;
    b.onclick = function () {
      var lista = recogerFuentes();
      var aviso = document.getElementById("fuentes-aviso");
      var caja = document.getElementById("fuentes-resultado");
      if (!lista.length) {
        if (aviso) aviso.textContent =
          T("admin.fuentes.sinDirecciones", "No hay direcciones que mirar.");
        return;
      }
      b.disabled = true;
      if (aviso) {
        aviso.textContent = T("admin.fuentes.mirando", { n: lista.length },
          "Mirando {n} direcciones… puede tardar un poco.");
      }
      if (caja) caja.innerHTML = "";
      fetch("api/admin/fuentes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
        body: JSON.stringify({ fuentes: lista })
      }).then(function (r) { return r.json(); }).then(function (j) {
        b.disabled = false;
        if (!j.ok) {
          if (aviso) aviso.textContent = "";
          if (caja) {
            caja.innerHTML = '<p class="aviso">' +
              esc(j.error || T("admin.fuentes.noComprobar",
                "No se pudo comprobar.")) + "</p>";
          }
          return;
        }
        if (aviso) {
          aviso.textContent = T("admin.fuentes.revisado",
            { h: new Date().toLocaleTimeString() }, "Revisado {h}");
        }
        pintarFuentes(j);
      }).catch(function () {
        b.disabled = false;
        if (aviso) aviso.textContent = "";
        if (caja) caja.innerHTML = '<p class="aviso">' +
          T("common.errorRed", "Error de red.") + '</p>';
      });
    };
  }

  /* ---------- Recopilación de normativa ----------

     Aquí se ve de dónde ha salido cada reglamento: cuántos hay por organismo,
     cuáles han cambiado, cuáles son copias, cuándo se miró cada sitio y qué
     no se ha podido conseguir.

     Importante: la lista se pinta EN INSTANTE. El rastreo de verdad va en un
     hilo aparte y esta pantalla nunca espera a que termine; sólo va leyendo el
     fichero de estado, que el hilo va escribiendo conforme avanza. Por eso
     abrir la pestaña no se queda colgada aunque haya PDF de 13 MB. */
  function pintarNormativa() {
    var el = document.getElementById("admin-normativa");
    if (!el) return;

    function pintar(j) {
      if (!el) return;
      var orgs = j.organismos || [];
      var conDocs = orgs.filter(function (o) { return o.documentos; });
      var cambiados = orgs.reduce(function (a, o) {
        return a + (o["cam biados"] || 0);
      }, 0);
      var copias = orgs.reduce(function (a, o) { return a + o.copias; }, 0);
      var sinSitio = orgs.filter(function (o) { return o.sin_documento; });

      var h = "";
      h += '<p class="ayuda">' + T("admin.normativa.ayudaBusca",
          "Busca los reglamentos por su cuenta en World Skate, la RFEP y las " +
          "federaciones, sin depender de una lista de direcciones escrita a " +
          "mano. Respeta el <code>robots.txt</code> de cada sitio (incluido su " +
          "<em>Crawl-delay</em>) y va con paso lento.") + "</p>";

      h += '<div class="norm-cifras">' +
        '<div><b>' + j.total_documentos + "</b><span>" +
        T("admin.normativa.documentos", "documentos") + "</span></div>" +
        '<div><b>' + conDocs.length + "</b><span>" +
        T("admin.normativa.organismosConMaterial",
          "organismos con material") + "</span></div>" +
        '<div><b>' + cambiados + "</b><span>" +
        T("admin.normativa.conCambios", "con cambios") + "</span></div>" +
        '<div><b>' + copias + "</b><span>" +
        T("admin.normativa.copiasDetectadas",
          "copias detectadas") + "</span></div>" +
        '<div><b>' + sinSitio.length + "</b><span>" +
        T("admin.normativa.sinSitioPublico",
          "sin sitio público") + "</span></div>" +
        "</div>";

      // Estado del trabajo en curso
      var e = j.estado || {};
      if (e.accion && !e.terminado) {
        h += '<p class="aviso">⏳ ' +
          T("admin.normativa.ahoraMismo",
            { a: esc(String(e.accion)),
              o: e.organismo ? " · " + esc(String(e.organismo)) : "" },
            "Ahora mismo: <strong>{a}</strong>{o}. Puedes seguir usando la " +
            "app; esto va aparte.") + "</p>";
        if (e.hechos && e.hechos.length) {
          h += '<pre class="norm-registro">' +
            esc(e.hechos.slice(-6).join("\n")) + "</pre>";
        }
      } else if (e.error) {
        h += '<p class="aviso">' +
          T("admin.normativa.ultimaConProblema", { e: esc(e.error) },
            "Última revisión con problema: {e}") + "</p>";
      } else if (e.ultima_pasada_completa) {
        h += '<p class="ayuda">' +
          T("admin.normativa.ultimaCompleta",
            { f: new Date(e.ultima_pasada_completa * 1000).toLocaleString() },
            "Última revisión completa: <strong>{f}</strong>") + "</p>";
      } else {
        h += '<p class="ayuda">' +
          T("admin.normativa.sinRevisionCompleta",
            "Todavía no se ha hecho ninguna revisión completa.") + "</p>";
      }

      h += '<div class="botones">' +
        '<button id="btn-norm-descubrir" class="primario">🔎 ' +
        T("admin.normativa.btnBuscarAhora",
          "Buscar ahora en todos los sitios") +
        "</button> " +
        '<button id="btn-norm-comprobar">♻️ ' +
        T("admin.normativa.btnComprobar",
          "Comprobar si han cambiado") + "</button>" +
        "</div>";
      h += '<div id="norm-aviso"></div>';
      h += '<p class="ayuda"><a href="api/admin/normativa/registro" ' +
        'target="_blank" rel="noopener">' +
        T("admin.normativa.btnRegistro",
          "Descargar el registro completo (JSON)") + "</a> — " +
        T("admin.normativa.registroIncluye",
          "incluye de qué URL salió cada documento, con qué método se " +
          "encontró y qué huella tenía.") + "</p>";

      // Un desplegable por organismo
      orgs.forEach(function (o) {
        var titulo = o.nombre;
        var resumen = T(o.documentos === 1
                        ? "admin.normativa.documentoUno"
                        : "admin.normativa.documentoVarios",
                      { n: o.documentos });
        if (o["cam biados"]) {
          resumen += " · " +
            T("admin.normativa.orgConCambios", { n: o["cam biados"] },
              "{n} con cambios");
        }
        if (o.copias) {
          resumen += " · " + T("admin.normativa.orgCopias", { n: o.copias },
                               "{n} copias");
        }
        if (!o.documentos) resumen = T("admin.normativa.orgSinDocumentos",
                                       "sin documentos");

        var cuerpo = "";
        if (o.sin_documento) {
          cuerpo += '<p class="aviso"><strong>' +
            T("admin.normativa.noSePudoObtener",
              "No se ha podido obtener:") + '</strong> ' +
            esc(o.sin_documento) + "</p>";
        }
        if (o.rastreo_automatico) {
          cuerpo += '<p class="aviso">' + esc(o.rastreo_automatico) + "</p>";
        }
        if (o.robots && Object.keys(o.robots).length) {
          cuerpo += '<p class="ayuda"><strong>' +
            T("admin.normativa.robotsTxt", "robots.txt:") + '</strong> ' +
            Object.keys(o.robots).map(function (h2) {
              return esc(h2) + " → " + esc(o.robots[h2].nota || "?");
            }).join(" · ") + "</p>";
        }
        if (o.descubierto_por) {
          cuerpo += '<p class="ayuda"><strong>' +
            T("admin.normativa.comoSeEncontro", "Cómo se encontró:") +
            '</strong> ' +
            esc(o.descubierto_por) + "</p>";
        }
        if (o.ultima_pasada) {
          cuerpo += '<p class="ayuda">' +
            T("admin.normativa.ultimaPasada", "Última pasada: ") + " " +
            esc(o.ultima_pasada.replace("T", " ")) + "</p>";
        }
        if (o.sin_acceso && o.sin_acceso.length) {
          cuerpo += '<p class="ayuda"><strong>' +
            T("admin.normativa.dondeNoPudo",
              "Dónde no se pudo entrar:") + '</strong></p>' +
            '<ul class="lista">' + o.sin_acceso.map(function (x) {
              return "<li>" + esc(x) + "</li>";
            }).join("") + "</ul>";
        }
        cuerpo += pintarListaDocumentos(o);
        cuerpo += '<div class="botones">' +
          '<button class="mini" data-norm-uno="' + esc(o.clave) +
          '">' + T("admin.normativa.btnRevisarEste",
            "Revisar solo este") + "</button></div>";

        h += '<details class="bloque-desplegable"><summary>' +
          '<span class="tarjeta-titulo">' + esc(titulo) + "</span>" +
          '<span class="tarjeta-sub">' + esc(resumen) + "</span></summary>" +
          '<div class="dentro">' + cuerpo + "</div></details>";
      });

      if (j.incidencias && j.incidencias.length) {
        h += '<details class="bloque-desplegable"><summary>' +
          T("admin.normativa.incidencias", { n: j.incidencias.length },
            "Incidencias ({n})") + "</summary>" +
          '<div class="dentro"><ul class="lista">' +
          j.incidencias.map(function (x) {
            return "<li><span class='ayuda'>" + esc(x.cuando) + " · " +
              esc(x.donde) + "</span> — " + esc(x.que) + "</li>";
          }).join("") + "</ul></div></details>";
      }

      el.innerHTML = h;
      conectarBotonesNormativa();
    }

    fetch("api/admin/normativa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      if (!j || !j.ok) throw new Error(j.error ||
        T("admin.datosInvalidos", "Datos inválidos"));
      pintar(j);
    }).catch(function (err) {
      console.error("Error al cargar normativa admin:", err);
      var el = document.getElementById("admin-normativa");
      if (el) el.innerHTML = '<p class="aviso">' +
        T("admin.normativa.noCargar", { e: err.message },
          "No se pudo cargar la recopilación de normativa: {e}") + '</p>';
    });

    // Mientras haya tarea en marcha, se va refrescando solo, sin molestar.
    var veces = 0;
    var reloj = setInterval(function () {
      if (veces++ > 120) { clearInterval(reloj); return; }
      fetch("api/admin/normativa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      }).then(function (r) {
        if (!r.ok) return;
        return r.json();
      }).then(function (j) {
        var e = j.estado || {};
        if (e.accion && !e.terminado) pintar(j);
        else clearInterval(reloj);
      }).catch(function () { clearInterval(reloj); });
    }, 20000);
  }

  /* Cada documento, con de donde sale y si ha cambiado. */
  function pintarListaDocumentos(o) {
    var lista = o.lista || [];
    if (!lista.length) return "";
    var h = "<h3>" +
      T("admin.normativa.documentosTabla", { n: lista.length },
        "Documentos ({n})") + "</h3>";
    h += '<table class="tabla norm-tabla"><thead><tr>' +
      "<th>" + T("admin.normativa.thDocumento", "Documento") +
      "</th><th>" + T("admin.normativa.thTemporada", "Temporada") +
      "</th><th>" + T("admin.normativa.thPunt", "Punt.") +
      "</th><th>" + T("reglamento.etEstado", "Estado") +
      "</th><th>" + T("admin.normativa.thHuella", "Huella") +
      "</th><th>" + T("admin.normativa.thEncontrado", "Found") +
      "</th></tr></thead><tbody>";
    lista.forEach(function (d) {
      var estado = d.estado === "CAMBIADO" ? "cam" : (d.estado || "");
      var nota = "";
      if (d.copia_de) {
        nota = "<br><span class='ayuda'>" +
          T("admin.normativa.copiaDe", { x: esc(d.copia_de) },
            "copia de {x}") + "</span>";
      } else if (d.texto_extraible === false) {
        nota = "<br><span class='aviso'>" +
          T("admin.normativa.textoNoExtraible",
            "texto no extraible") + "</span>";
      } else if (d.temporadas_coinciden === false &&
                 d.temporada_del_nombre) {
        nota = "<br><span class='aviso'>" +
          T("admin.normativa.nombreDice", "el nombre dice ") +
          esc(d.temporada_del_nombre) + "</span>";
      }
      h += "<tr><td><a href='" + esc(d.url) + "' target='_blank' " +
        "rel='noopener'>" + esc(d.titulo) + "</a>" + nota +
        "<br><span class='ayuda'>" + esc(d.metodo) + "</span></td>" +
        "<td>" + esc(d.temporada || "?") + "</td>" +
        "<td>" + (d.pertinencia === null || d.pertinencia === undefined
                  ? "?" : d.pertinencia) +
          (d.dudoso ? " <span class='aviso'>?</span>" : "") + "</td>" +
        "<td class='" + estado + "'>" + esc(d.estado || "?") + "</td>" +
        "<td><code>" + esc(d.sha || "") + "</code></td>" +
        "<td>" + esc(d.descubierto || "") + "</td></tr>";
    });
    return h + "</tbody></table>";
  }

  function conectarBotonesNormativa() {
    var d = document.getElementById("btn-norm-descubrir");
    if (d) d.onclick = function () {
      avisarNormativa("buscar", {}, d);
    };
    var c = document.getElementById("btn-norm-comprobar");
    if (c) c.onclick = function () {
      avisarNormativa("comprobar", {}, c);
    };
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-norm-uno]"), function (b) {
        b.onclick = function () {
          avisarNormativa("descubrir",
            { organismo: b.getAttribute("data-norm-uno") }, b);
        };
      });
  }

  function avisarNormativa(accion, extra, boton) {
    if (boton) boton.disabled = true;
    fetch("api/admin/normativa", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
      body: JSON.stringify(extra.organismo
        ? { accion: accion }
        : { accion: accion })
    }).then(function (r) { return r.json(); }).then(function (j) {
      avisoAdmin("norm-aviso", j.mensaje || (j.error ||
        T("admin.hecho", "Hecho")), !j.ok);
      if (boton) boton.disabled = false;
      setTimeout(pintarNormativa, 2500);
    }).catch(function () {
      if (boton) boton.disabled = false;
      avisoAdmin("norm-aviso",
        T("admin.normativa.noLanzar", "No se pudo lanzar."), true);
    });
  }

  /* ---------- Copias de seguridad ----------
     En la Raspberry Pi es lo que evita que la máquina se llene:
     cada vez se sube la copia a la nube, se verifica y SOLO entonces se
     borra la local. Si algo falla, te llega un email. */
  function pintarBackup() {
    post("api/admin/backup", {}).then(function (j) {
      var el = document.getElementById("admin-backup");
      if (!el || !j.ok) return;
      var b = j.backup || {};

      var html = '';
      /* Estas copias las hace la propia aplicación (backup.py + rclone) y se
         guardan en el Google Drive del administrador: es la copia que depende
         de SkateDS, no de la máquina que lo aloja.

         Antes el panel decía «rclone no está instalado, no se puede subir nada»
         y mandaba autorizar la cuenta desde el Mac. Aquí rclone viaja con la
         app y la cuenta se conecta desde este panel, porque el contenedor de
         OuiHeberg no tiene navegador ni consola. */
      html += '<p class="ayuda">' + T("admin.backup.alcance",
          "Estas copias son las de SkateDS (proyecto, reglamentos, usuarios). " +
          "Se guardan cifradas en tu Google Drive y, si el servidor falla, " +
          "son la copia que no está en el mismo disco que los datos.") + "</p>";

      if (!b.rclone_instalado) {
        html += '<p class="ayuda">' + T("admin.backup.faltaRclone",
          "Las copias usan <code>rclone</code>, que viaja junto a la " +
          "aplicación. Si no aparece como disponible, avisa: falta el " +
          "fichero en la carpeta <code>bin/</code>.") + "</p>";
      } else if (!b.rclone_conf) {
        html += '<p class="aviso">' + T("admin.backup.faltaConf",
          { c: esc(b.rclone_conf_buscada || "") },
          "⚠ Todavía no hay ninguna cuenta de Google conectada: conéctala " +
          "abajo, en «Cuenta de Google Drive». La autorización se guarda " +
          "en este servidor (<code>{c}</code>), no en tu equipo.") + "</p>";
      }
      html += '<p>' + (b.activo
        ? T("admin.backup.activas",
            { n: Math.round((b.cadencia_horas || 168) / 24) },
            "🟢 <strong>Activas</strong> — cada {n} días")
        : T("admin.backup.apagadas", "⚪ <strong>Apagadas</strong>")) +
        (b.proximo ? T("admin.backup.proxima", { p: esc(b.proximo) },
                       " · próxima: <strong>{p}</strong>") : "") +
        "</p>";
      if (!b.activo) {
        html += '<p class="ayuda">' + T("admin.backup.porqueApagadas",
          "Están apagadas porque este sistema es independiente y no se ha " +
          "configurado. Las copias de la instalación entera las hace el " +
          "add-on de Google Drive.") + "</p>";
      }

      if (b.ultimo_ok) {
        html += '<p>' + T("admin.backup.ultimaOk", { f: esc(b.ultimo_ok.fecha) },
          "Última copia correcta: <strong>{f}</strong>") + '</p>';
      } else {
        html += '<p class="aviso">' + T("admin.backup.sinCopias",
          "Todavía no hay ninguna copia correcta.") + '</p>';
      }
      if (!b.clave_puesta) {
        html += '<p class="aviso">' + T("admin.backup.faltaClave",
          "⚠ Falta la contraseña de cifrado: los secretos (clave de la IA " +
          "y correo) NO se guardan en la nube hasta que la pongas abajo.") +
        '</p>';
      }

      html += '<div class="rejilla-2">' +
        '<label>' + T("admin.backup.destino", "Destino (rclone)") +
        '<input type="text" id="bk-destino" ' +
          'placeholder="gdrive:mds-backups-musicdetectstudio" value="' +
          esc(b.destino || "") + '"></label>' +
        '<label>' + T("admin.backup.claveCifrado",
                     "Contraseña de cifrado") +
        '<input type="password" id="bk-clave" ' +
          'placeholder="' + (b.clave_puesta
            ? T("admin.backup.yaPuesta",
                "ya puesta (escribe otra para cambiarla)")
            : T("admin.backup.minCaracteres", "mínimo 8 caracteres")) +
          '"></label>' +
        '<label>' + T("admin.backup.cadaHoras", "Cada cuántas horas") +
        '<input type="number" id="bk-cadencia" min="1" max="8760" value="' +
          esc(b.cadencia_horas || 168) + '"></label>' +
        '<label>' + T("admin.backup.copiasNube",
          "Copias a guardar en la nube") +
        '<input type="number" id="bk-retener" min="1" max="30" value="' +
          esc(b.retener || 7) + '"></label>' +
        '</div>';

      html += '<p><label><input type="checkbox" id="bk-activo"' +
        (b.activo ? " checked" : "") + '> ' +
        T("admin.backup.ckActivo", "Activar copias automáticas") +
        '</label> ' +
        '<label><input type="checkbox" id="bk-cifrar"' +
        (b.cifrar === false ? "" : " checked") + '> ' +
        T("admin.backup.ckCifrar", "Cifrar los secretos") + '</label></p>';

      html += '<div class="botones">' +
        '<button id="bk-guardar" class="primario">' +
        T("comun.guardar", "Guardar") + '</button> ' +
        '<button id="bk-ahora">' +
        T("admin.backup.btnAhora", "Hacer copia ahora") + '</button> ' +
        '<button id="bk-probar">' +
        T("admin.backup.btnProbar", "Comprobar que rclone está") +
        '</button></div>';

      /* ---------- Google Drive: autorización de la cuenta ----------
         Se conecta desde aquí: se abre el consentimiento de Google en una
         ventana y la app recibe la vuelta en su propia URL pública, así que
         el token se canjea y se guarda en el servidor. Nunca en el navegador
         ni en el equipo de quien administra. */
      html += '<h3 style="margin-top:18px;font-size:14px">' +
        T("admin.drive.titulo", "Cuenta de Google Drive") + '</h3>' +
        '<div id="drive-caja"><p class="ayuda">' +
        T("admin.cert.comprobando", "Comprobando…") + '</p></div>';

      html += '<p class="ayuda">' + T("admin.backup.avisoFinal",
          "El ciclo nunca borra nada sin comprobar antes que la copia está " +
          "en la nube. La contraseña de cifrado se guarda solo en este " +
          "servidor: si la pierdes, los secretos de la última copia no se " +
          "podrán recuperar.") + '</p>';

      if ((b.log || []).length) {
        html += '<h2>' + T("comun.historial", "Historial") +
        '</h2><ul class="lista">';
        b.log.slice().reverse().forEach(function (l) {
          var marca = l.estado === "ok" ? "✅" : (l.estado === "aviso" ? "⚠" : "❌");
          html += '<li>' + marca + ' <strong>' + esc(l.paso) + '</strong> · ' +
            esc(l.fecha) + (l.detalle ? ' — ' + esc(l.detalle) : '') + '</li>';
        });
        html += '</ul>';
      }
      el.innerHTML = html;

      var guardar = function () {
        var datos = {
          destino: document.getElementById("bk-destino").value.trim(),
          cadencia_horas: parseInt(document.getElementById("bk-cadencia").value, 10),
          retener: parseInt(document.getElementById("bk-retener").value, 10),
          activo: document.getElementById("bk-activo").checked,
          cifrar: document.getElementById("bk-cifrar").checked
        };
        var clave = document.getElementById("bk-clave").value;
        if (clave) datos.clave = clave;
        post("api/admin/backup", datos, "PUT").then(function (r) {
          ponerAviso(r.ok
            ? T("admin.backupGuardado", "Copias de seguridad guardadas.")
            : T("comun.error", { e: r.error || "" },
                "Error: " + (r.error || "")), !r.ok);
          pintarBackup();
        });
      };
      document.getElementById("bk-guardar").onclick = guardar;
      document.getElementById("bk-ahora").onclick = function () {
        confirmarAdmin(T("admin.confirmCopia",
          "¿Hacer una copia ahora? Puede tardar unos segundos."),
        function () {
          document.getElementById("bk-ahora").disabled = true;
          post("api/admin/backup", { accion: "ahora" }).then(function (r) {
            /* El resumen y el error los escribe el servidor: son datos,
               no interfaz, y aquí no se traducen. */
            ponerAviso(r.ok ? "✅ " + (r.resumen || "hecho")
                           : "❌ " + (r.error || "no se ha podido"), !r.ok);
            pintarBackup();
          });
        });
      };
      document.getElementById("bk-probar").onclick = function () {
        post("api/admin/backup", { accion: "probar" }).then(function (r) {
          var x = r.backup || {};
          var linea = [];
          var marca = function (ok) { return ok ? "✅ " : "❌ "; };
          linea.push(marca(x.rclone_instalado) +
            T(x.rclone_instalado ? "admin.bkRcloneOk" : "admin.bkRcloneFalta",
              x.rclone_instalado ? "rclone instalado" : "falta rclone"));
          linea.push(marca(x.openssl_instalado) +
            T(x.openssl_instalado ? "admin.bkOpensslOk" : "admin.bkOpensslFalta",
              x.openssl_instalado ? "openssl disponible"
                                  : "falta openssl (para cifrar)"));
          linea.push(marca(x.rclone_conf) +
            T(x.rclone_conf ? "admin.bkConfOk" : "admin.bkConfFalta",
              x.rclone_conf ? { c: x.rclone_conf } : null,
              x.rclone_conf ? "authorised: " + x.rclone_conf
                            : "falta rclone.conf"));
          /* En la página el aviso es un párrafo: los saltos de línea del
             alert() no se verían, así que los puntos van con « · ». */
          ponerAviso(linea.join(" · "), false);
        });
      };

      pintarDrive();
    });
  }

  /* ---------- Cuenta de Google Drive (OAuth) ----------
     Estado, conexión, comprobación, renovación y revocación. Los mensajes de
     error los escribe el servidor: son datos, no interfaz. */
  function pintarDrive() {
    post("api/admin/drive", { accion: "estado" }).then(function (d) {
      var caja = document.getElementById("drive-caja");
      if (!caja) return;
      var v = d.drive || {};
      var h = "";

      if (!v.cliente) {
        h += '<p class="aviso">' + T("admin.drive.faltaCliente",
          "Falta la credencial del cliente OAuth de Google. Se crea UNA vez " +
          "en Google Cloud (instrucciones en la documentación) y se pega " +
          "aquí: se guarda solo en este servidor y no se vuelve a mostrar.") +
          "</p>";
        h += '<div class="rejilla-2">' +
          '<label>' + T("admin.drive.clientId", "Client ID") +
          '<input type="text" id="dr-cliente-id" autocomplete="off" ' +
          'spellcheck="false"></label>' +
          '<label>' + T("admin.drive.clientSecret", "Client secret") +
          '<input type="password" id="dr-cliente-secret" ' +
          'autocomplete="new-password"></label>' +
          '</div>';
        h += '<p><button id="dr-guardar-cliente" class="primario">' +
          T("comun.guardar", "Guardar") + '</button></p>';
      } else if (!v.conectado) {
        h += '<p class="aviso">' + T("admin.drive.sinCuenta",
          "Todavía no hay ninguna cuenta de Google conectada.") + '</p>';
        h += '<p class="ayuda">' + T("admin.drive.comoVa",
          "Al pulsar el botón se abre el consentimiento de Google en una " +
          "ventana. Vuelves a esta aplicación con la cuenta ya autorizada; " +
          "el permiso se guarda en el servidor (<code>{f}</code>).",
          { f: esc(v.ruta_conf || "") }) + '</p>';
        h += '<p><button id="dr-conectar" class="primario">' +
          T("admin.drive.btnConectar",
            "Conectar con Google Drive") + '</button> ' +
          '<button id="dr-cambiar-cliente">' +
          T("admin.drive.btnCambiarCliente",
            "Cambiar la credencial del cliente") + '</button></p>';
      } else {
        h += '<p class="ok">' + T("admin.drive.conectada",
          "🟢 Cuenta de Google conectada (acceso válido hasta {f}).",
          { f: esc(v.caduca || "?") }) + '</p>';
        h += '<p class="ayuda">' + T("admin.drive.ambito",
          "Permiso concedido: <code>{s}</code> (la aplicación solo ve los " +
          "ficheros de copia que ella misma crea, no el resto de tu Drive).",
          { s: esc(v.ambito || "") }) + '</p>';
        h += '<p class="ayuda">' + T("admin.drive.destinoSugerido",
          "Destino recomendado en el campo de arriba: <code>{d}</code>",
          { d: esc(v.destino_sugerido || "") }) + '</p>';
        h += '<div class="botones">' +
          '<button id="dr-comprobar">' +
          T("admin.drive.btnComprobar",
            "Comprobar la conexión") + '</button> ' +
          '<button id="dr-renovar">' +
          T("admin.drive.btnRenovar", "Renovar el acceso") + '</button> ' +
          '<button id="dr-revocar">' +
          T("admin.drive.btnRevocar", "Revocar el acceso") + '</button> ' +
          '<button id="dr-cambiar-cliente">' +
          T("admin.drive.btnCambiarCliente",
            "Cambiar la credencial del cliente") + '</button></div>';
      }
      caja.innerHTML = h;

      var guardarCliente = function () {
        var id = (document.getElementById("dr-cliente-id") || {}).value || "";
        var sec = (document.getElementById("dr-cliente-secret") || {}).value || "";
        if (!id.trim() || !sec.trim()) {
          ponerAviso(T("admin.drive.faltanDatos",
            "Hacen falta los dos valores: client_id y client_secret."), true);
          return;
        }
        post("api/admin/drive", {
          accion: "cliente", client_id: id.trim(), client_secret: sec.trim()
        }).then(function (r) {
          ponerAviso(r.ok
            ? T("admin.drive.clienteGuardado",
                "Credencial guardada en el servidor. Ya puedes conectar la cuenta.")
            : T("comun.error", { e: r.error || "" },
                "Error: " + (r.error || "")), !r.ok);
          pintarDrive();
        });
      };
      if (document.getElementById("dr-guardar-cliente")) {
        document.getElementById("dr-guardar-cliente").onclick = guardarCliente;
      }
      if (document.getElementById("dr-conectar")) {
        document.getElementById("dr-conectar").onclick = function () {
          post("api/admin/drive", { accion: "iniciar" }).then(function (r) {
            if (!r.ok) {
              ponerAviso(T("comun.error", { e: r.error || "" },
                "Error: " + (r.error || "")), true);
              return;
            }
            /* El consentimiento se abre en una ventana aparte: Google tiene
               que devolver la autorización a esta misma aplicación. */
            window.open(r.url, "drive_oauth", "width=520,height=680");
          });
        };
      }
      if (document.getElementById("dr-comprobar")) {
        document.getElementById("dr-comprobar").onclick = function () {
          post("api/admin/drive", { accion: "comprobar" }).then(function (r) {
            ponerAviso(r.ok
              ? "✅ " + T("admin.drive.conexionOk",
                  "Conexión con Google Drive correcta.")
              : "❌ " + (r.error || ""), !r.ok);
          });
        };
      }
      if (document.getElementById("dr-renovar")) {
        document.getElementById("dr-renovar").onclick = function () {
          post("api/admin/drive", { accion: "renovar" }).then(function (r) {
            ponerAviso(r.ok
              ? "✅ " + T("admin.drive.renovado", "Acceso renovado.")
              : "❌ " + (r.error || ""), !r.ok);
            pintarDrive();
          });
        };
      }
      if (document.getElementById("dr-revocar")) {
        document.getElementById("dr-revocar").onclick = function () {
          confirmarAdmin(T("admin.drive.confirmRevocar",
            "¿Revocar el acceso a Google Drive? Las copias que ya están " +
            "subidas no se borran, pero habrá que autorizar la cuenta otra " +
            "vez para seguir haciendo copias."), function () {
            post("api/admin/drive", { accion: "revocar" }).then(function (r) {
              ponerAviso(r.ok
                ? T("admin.drive.revocado",
                    "Acceso revocado. La cuenta ya no está conectada.")
                : T("comun.error", { e: r.error || "" },
                    "Error: " + (r.error || "")), !r.ok);
              pintarDrive();
              pintarBackup();
            });
          });
        };
      }
      if (document.getElementById("dr-cambiar-cliente")) {
        document.getElementById("dr-cambiar-cliente").onclick = function () {
          confirmarAdmin(T("admin.drive.confirmCambiarCliente",
            "¿Cambiar la credencial del cliente? Se desconectará la cuenta " +
            "actual (las copias ya subidas no se borran) y habrá que volver " +
            "a autorizarla."), function () {
            post("api/admin/drive", { accion: "cliente_quitar" })
              .then(function (r) {
                ponerAviso(r.ok
                  ? T("admin.drive.clienteQuitado",
                      "Credencial retirada. Pega la nueva para continuar.")
                  : T("comun.error", { e: r.error || "" },
                      "Error: " + (r.error || "")), !r.ok);
                pintarDrive();
                pintarBackup();
              });
          });
        };
      }
    });
  }

  function refrescarAdmin() {
    if (!estado.admin) return;
    // Recopilación de normativa: se pinta la primera (que se lee al instante).
    if (typeof pintarNormativa === "function") pintarNormativa();
    // Uso de IA: los TOTALES van en el encabezado del desplegable; dentro,
    // los datos de siempre (por proveedor y últimas llamadas).
    post("api/admin/uso", {}).then(function (j) {
      var el = document.getElementById("admin-uso");
      if (!el || !j.ok) return;
      var resumen = document.getElementById("admin-uso-resumen");
      if (resumen) {
        resumen.textContent = T("admin.uso.resumen",
            { n: j.total, f: j.fallos },
            "Total llamadas: {n} · Fallos: {f}");
      }
      var html = '<p>' + T("admin.uso.porProveedor", "Por proveedor: ") +
        Object.keys(j.por_proveedor).map(function (k) {
        return k + ' = ' + j.por_proveedor[k];
      }).join(", ") + '</p>';
      html += '<ul class="lista">';
      (j.ultimas || []).forEach(function (l) {
        html += '<li>' + (l.ok ? "✅" : "⚠") + ' ' + esc(l.ts) + ' — ' +
          esc(l.proveedor) + ' · ' + esc(l.modelo || "") +
          (l.ok ? "" : ' <span class="aviso">(' + esc(l.error || "") + ')</span>') + '</li>';
      });
      html += '</ul>';
      el.innerHTML = html;
      // Salud de cada FUENTE (cortacircuitos, credenciales, recuperación)
      var elF = document.getElementById("admin-ia-fuentes");
      if (elF && (j.fuentes || []).length) {
        var fh = '<ul class="lista">';
        (j.fuentes || []).forEach(function (f) {
          var icono = f.pausada ? "⛔" : (f.apagada ? "🚫" : (f.ultimo_ok ? "✅" : "⚪"));
          var linea = icono + ' <strong>' + esc(f.fuente) + '</strong>' +
            T("admin.uso.credencial", " · credencial: ") +
            esc(f.credencial || T("admin.uso.noAplica", "no-aplica"));
          if (f.apagada) linea += ' · <span class="aviso">' +
            T("admin.uso.apagada", "apagada por el administrador") +
            '</span>';
          if (f.pausada) {
            linea += ' · <span class="aviso">' + esc(f.clase) + ': ' +
              esc(f.motivo || T("admin.uso.enPausa", "en pausa")) +
              '</span>' + T("admin.uso.vuelveEn", " · vuelve en ~") +
              esc(String(f.pausa_restante)) + ' s';
            if (f.retry_after) linea += ' (' +
              T("admin.uso.retryAfter",
                "Retry-After del proveedor: ") +
              esc(String(f.retry_after)) + ' s)';
          } else if (f.ultimo_ok) {
            linea += T("admin.uso.ultimoAcierto", " · último acierto: ") +
            esc(String(f.ultimo_ok).slice(0, 19).replace("T", " "));
          }
          if (f.catalogo) {
            linea += T("admin.uso.catalogo", " · catálogo: ") + (f.catalogo.ok
              ? T("admin.uso.modelos", { n: f.catalogo.modelos },
                  "{n} modelos")
              : T("admin.uso.catFallo", { e: esc(f.catalogo.error ||
                                                f.catalogo.origen) },
                  "fallo ({e})"));
          }
          fh += '<li>' + linea + '</li>';
        });
        fh += '</ul>';
        // Incidencias AGRUPADAS (últimas 24 h): una línea por causa, no
        // una por intento.
        if ((j.agrupados || []).length) {
          fh += '<p>' + esc(T("admin.iaIncidencias",
            "Incidencias agrupadas (24 h, por causa):")) + '</p><ul class="lista">';
          (j.agrupados || []).forEach(function (g) {
            fh += '<li>⚠ <strong>' + esc(g.proveedor) + '</strong> · ' +
              esc(g.clase) + ' · ' + esc(g.motivo) + ' — <strong>' +
              esc(String(g.veces)) + '</strong>' +
                T("admin.uso.vecesUltima", { u: esc(g.ultima) },
                  " veces, última {u}") + '</li>';
          });
          fh += '</ul>';
        }
        elF.innerHTML = fh;
      }
    });
    // Errores recientes: desplegable INDEPENDIENTE del de Uso de IA. En el
    // encabezado el total; dentro, cada mensaje con su ✕ para borrarlo uno
    // a uno y un ✕ global para borrarlos todos. La delegación va en la caja
    // estática (id fijo) con onclick: el repintado no crea oyentes nuevos.
    var cajaErrores = document.getElementById("admin-errores");
    function pintarErrores(j) {
      if (!cajaErrores || !j || !j.ok) return;
      var resumen = document.getElementById("admin-errores-resumen");
      if (resumen) resumen.textContent = T("admin.uso.totalErrores",
          { n: j.total }, "Total errores: {n}");
      var html = "";
      if ((j.errores || []).length) {
        html += '<p><button id="btn-errores-borrar-todos" class="mini">' +
          T("admin.uso.btnBorrarTodos", "✕ Borrar todos") +
          '</button> <span class="ayuda">' +
          T("admin.uso.borrarAviso",
            "solo borra los mensajes de error; el registro de llamadas " +
            "correctas no se toca") + '</span></p>';
      }
      html += '<ul class="lista">';
      (j.errores || []).forEach(function (l) {
        html += '<li>⚠ ' + esc(l.ts) + ' — ' + esc(l.proveedor) + ' · ' +
          '<span class="aviso">' + esc(l.error || "") + '</span>' +
          ' <button class="mini" data-error-idx="' + l.idx +
          '" title="' + T("admin.uso.titleBorrarUno",
            "Borrar este mensaje") + '">✕</button></li>';
      });
      html += '</ul>';
      cajaErrores.innerHTML = html;
    }
    if (cajaErrores) {
      cajaErrores.onclick = function (ev) {
        var boton = ev.target.closest("button");
        if (!boton) return;
        if (boton.id === "btn-errores-borrar-todos") {
          /* Decisión 15: con el cuadro propio de Administración, como el
             resto de la zona. */
          confirmarAdmin(T("admin.erroresBorrarTodos",
                           "¿Borrar TODOS los mensajes de error? Los totales " +
                           "de llamadas correctas de Uso de IA se conservan."),
            function () {
              post("api/admin/errores", { accion: "borrar_todo" })
                .then(pintarErrores);
            });
        } else if (boton.dataset && boton.dataset.errorIdx !== undefined) {
          post("api/admin/errores", { accion: "borrar",
                                      id: parseInt(boton.dataset.errorIdx, 10) })
            .then(pintarErrores);
        }
      };
    }
    post("api/admin/errores", {}).then(pintarErrores);
    // Proyectos que los usuarios han autorizado a compartir
    fetch("api/admin/proyectos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "listar" })
    }).then(function (r) { return r.json(); }).then(function (j) {
      var el = document.getElementById("admin-proyectos");
      if (!el || !j.ok) return;
      var lista = j.proyectos || [];
      var html = '<p class="ayuda">' + T("admin.proy.ayuda",
        "Solo aparecen los proyectos que cada usuario ha autorizado a " +
        "compartir («Sí, solo esta vez»). Nada se sube sin su permiso " +
        "explícito.") + '</p>';
      if (!lista.length) {
        el.innerHTML = html + '<p class="ayuda">' +
          T("admin.proy.ninguno",
            "Ningún proyecto compartido todavía.") + '</p>';
        return;
      }
      html += '<table class="tabla"><tr><th>' +
        T("comun.usuario", "Usuario") + '</th><th>' +
        T("comun.proyecto", "Proyecto") + '</th><th>' +
        T("comun.programa", "Programa") + '</th><th>' +
        T("comun.compartido", "Compartido") + '</th><th></th></tr>';
      lista.forEach(function (x, i) {
        var pr = x.programa || {};
        html += '<tr><td>' + esc(x.usuario) + '</td><td>' + esc(x.nombre) + '</td>' +
          '<td class="ayuda">' + esc(pr.temporada || "—") + " · " +
          esc(pr.modalidad || "—") + " · " + esc(pr.categoria || "—") + " · " +
          esc(pr.programa || "—") + '</td><td class="ayuda">' + esc(x.fecha) + "</td>" +
          '<td><button class="mini" data-ver="' + i + '">' +
          T("comun.ver", "Ver") + '</button> ' +
          '<button class="mini" data-del="' + i + '">' +
          T("comun.borrar", "Borrar") + '</button></td></tr>';
      });
      html += "</table><button id=\"proj-borrar-todo\" class=\"mini\">" +
        T("comun.borrarTodos", "Borrar todos") +
        "</button><div id=\"proj-detalle\"></div>";
      el.innerHTML = html;
      Array.prototype.forEach.call(el.querySelectorAll("[data-ver]"), function (b) {
        b.onclick = function () {
          var x = lista[+b.getAttribute("data-ver")];
          /* El detalle se ve en la propia tabla, debajo: en la página cabe
             y el alert() cortaba el resto del panel. */
          var det = document.getElementById("proj-detalle");
          if (!det) return;
          det.innerHTML = '<pre class="ayuda">' + esc(
            T("admin.proyectoDetalle",
              { n: x.nombre, u: x.usuario, f: x.fecha },
              "Proyecto: " + x.nombre + "\nUsuario: " + x.usuario +
              "\nCompartido: " + x.fecha + "\n\n") +
            JSON.stringify(x.proyecto, null, 1).slice(0, 1200)) + "</pre>";
        };
      });
      Array.prototype.forEach.call(el.querySelectorAll("[data-del]"), function (b) {
        b.onclick = function () {
          var x = lista[+b.getAttribute("data-del")];
          confirmarAdmin(
            T("admin.confirmBorrarProyecto", { n: x.nombre, u: x.usuario },
              "¿Borrar el proyecto «" + x.nombre + "» de " + x.usuario + "?"),
            function () {
              fetch("api/admin/proyectos", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ accion: "borrar", usuario: x.usuario,
                                       proyecto_id: x.proyecto_id })
              }).then(function (r) { return r.json(); })
                .then(function () { refrescarAdmin(); });
            });
        };
      });
      var todo = el.querySelector("#proj-borrar-todo");
      if (todo) todo.onclick = function () {
        confirmarAdmin(T("admin.confirmBorrarTodos",
          "¿Borrar TODOS los proyectos compartidos?"), function () {
          fetch("api/admin/proyectos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accion: "borrar_todo" })
          }).then(function (r) { return r.json(); })
            .then(function () { refrescarAdmin(); });
        });
      };
    });

    // Datos reglamentarios (capa editable por el admin)
    fetch("api/admin/reglamentos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ temporada: "2027" })
    }).then(function (r) { return r.json(); }).then(function (j) {
      var el = document.getElementById("admin-regl");
      if (!el || !j.ok) return;
      var base = (j.base && j.base.modalidades) || {};
      var capa = j.capa || {};
      var html = '<p class="ayuda">' + T("admin.regl.capa",
          { a: esc(capa.actualizado ||
                  T("admin.regl.sinCapa", "sin capa")) },
          "Temporada <strong>2027</strong>. Los ficheros oficiales .js no se " +
          "tocan: aquí escribes una capa que se aplica encima " +
          "(reglamentos/2027/admin.json). Editado: {a}") + '</p>';
      html += '<table class="tabla"><tr><th>' +
      T("admin.regl.thModalidad", "Modalidad") + '</th><th>' +
      T("comun.programa", "Programa") + '</th><th>' +
      T("admin.regl.thCategoria", "Categoría") + '</th><th>' +
      T("admin.regl.thObjetivo", "Objetivo (s)") + '</th><th>' +
      T("admin.regl.thTolerancia", "Tolerancia") + '</th><th>' +
      T("comun.estado", "Estado") + '</th><th>' +
      T("comun.fuente", "Fuente") + '</th></tr>';
      Object.keys(base).forEach(function (mid) {
        Object.keys(base[mid] || {}).forEach(function (pid) {
          Object.keys(base[mid][pid] || {}).forEach(function (cat) {
            var v = base[mid][pid][cat] || {};
            var ov = ((capa.duracion || {})[mid] || ({}))[pid] || {};
            ov = ov[cat] || {};
            var valor = (ov.objetivo_s !== undefined && ov.objetivo_s !== null)
              ? ov.objetivo_s : v.objetivo_s;
            var tol = (ov.tolerancia_s !== undefined && ov.tolerancia_s !== null)
              ? ov.tolerancia_s : v.tolerancia_s;
            var estado = ov.estado || "confirmado";
            var fuente = ov.fuente || "";
            html += '<tr><td>' + esc(mid) + '</td><td>' + esc(pid) + '</td><td>' +
              esc(cat) + '</td>' +
              '<td><input type="number" step="0.5" style="width:80px" data-m="' + esc(mid) +
              '" data-p="' + esc(pid) + '" data-c="' + esc(cat) + '" data-k="objetivo_s" value="' +
              (valor === undefined ? "" : valor) + '"></td>' +
              '<td><input type="number" step="0.5" style="width:70px" data-m="' + esc(mid) +
              '" data-p="' + esc(pid) + '" data-c="' + esc(cat) + '" data-k="tolerancia_s" value="' +
              (tol === undefined ? "" : tol) + '"></td>' +
              '<td><select data-m="' + esc(mid) + '" data-p="' + esc(pid) + '" data-c="' +
              esc(cat) + '" data-k="estado">' +
              ["confirmado", "pendiente_confirmacion", "pendiente"].map(function (e) {
                return '<option value="' + e + '"' +
                  (e === estado ? " selected" : "") + '>' +
                  esc(T("admin.regl.estado." +
                    (e === "pendiente_confirmacion"
                      ? "pendienteConfirmacion" : e), e)) + '</option>';
              }).join("") + '</select></td>' +
              '<td><input type="text" style="width:150px" data-m="' + esc(mid) + '" data-p="' +
              esc(pid) + '" data-c="' + esc(cat) + '" data-k="fuente" value="' +
              esc(fuente) + '" placeholder="' +
              T("admin.regl.phFuente", "fuente oficial") +
              '"></td></tr>';
          });
        });
      });
      html += '</table>';
      html += '<button id="btn-guardar-regl" class="mini" style="margin-top:10px">' +
        T("admin.regl.btnGuardarCapa", "Guardar capa de datos") +
        '</button> ' +
        '<button id="btn-borrar-regl" class="mini">' +
        T("admin.regl.btnBorrarCapa",
          "Borrar capa (volver a los datos oficiales)") + '</button>';
      html += '<p class="ayuda">' + T("admin.regl.pendientes",
          "También puedes añadir pendientes: ") +
        '<textarea id="regl-pendiente" rows="2" placeholder="' +
        T("admin.regl.phPendiente", "Texto pendiente…") +
        '"></textarea></p>';
      el.innerHTML = html;

      document.getElementById("btn-guardar-regl").onclick = function () {
        var nueva = JSON.parse(JSON.stringify(capa.duracion || {}));
        Array.prototype.forEach.call(el.querySelectorAll("input[data-m],select[data-m]"), function (inp) {
          var m = inp.getAttribute("data-m"), p = inp.getAttribute("data-p"),
              c = inp.getAttribute("data-c"), k = inp.getAttribute("data-k");
          if (!m || !p || !c || !k) return;
          if (!nueva[m]) nueva[m] = {};
          if (!nueva[m][p]) nueva[m][p] = {};
          if (!nueva[m][p][c]) nueva[m][p][c] = {};
          nueva[m][p][c][k] = (k === "objetivo_s" || k === "tolerancia_s")
            ? (inp.value === "" ? null : Number(inp.value)) : inp.value;
        });
        var pend = document.getElementById("regl-pendiente").value.trim();
        var c2 = JSON.parse(JSON.stringify(capa));
        c2.duracion = nueva;
        if (pend) {
          c2.pendientes = c2.pendientes || [];
          c2.pendientes.push({ texto: pend, estado: "pendiente",
            fecha_consulta: new Date().toLocaleDateString() });
        }
        fetch("api/admin/reglamentos", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
          body: JSON.stringify({ temporada: "2027", capa: c2 })
        }).then(function (r) { return r.json(); }).then(function (j) {
          ponerAviso(j.ok
            ? T("admin.capGuardada",
                "Capa guardada. Recarga la app para verla aplicada.")
            : T("comun.error", { e: j.error || "" },
                "Error: " + (j.error || "")), !j.ok);
          if (j.ok) refrescarAdmin();
        });
      };
      document.getElementById("btn-borrar-regl").onclick = function () {
        confirmarAdmin(T("admin.confirmBorrarCapa",
          "¿Borrar la capa del admin y volver a los datos oficiales?"),
        function () {
          fetch("api/admin/reglamentos", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
            body: JSON.stringify({ temporada: "2027", borrar: true })
          }).then(function (r) { return r.json(); })
            .then(function () { refrescarAdmin(); });
        });
      };
    });

    /* ---------------- Proveedores de acceso externo ---------------- */
    post("api/admin/oidc", {}).then(function (j) {
      var el = document.getElementById("admin-proveedores");
      if (!el) return;
      if (!j.ok) {
        el.innerHTML = '<p class="aviso">' + T("admin.uso.noLeer",
            { e: esc(j.error ||
                    T("common.sinDetalles", "sin detalles")) },
            "No se pudo leer el estado: {e}") + "</p>";
        return;
      }
      if (j.ms_tipos && j.ms_tipos.length) {
        el.innerHTML = '<p class="ayuda">' + T("admin.oidc.msTipos",
            { l: esc(j.ms_tipos.join(", ")) },
            "Tipos de cuenta de Microsoft que se admiten: {l} (se cambian " +
            "en <code>OIDC_MS_TIPOS</code> si hace falta restringir).") +
          "</p>";
      }
      var html = "";
      Object.keys(j.proveedores).forEach(function (k) {
        var p = j.proveedores[k];
        html += '<div class="caja" style="margin:10px 0">' +
          "<h3>" + esc(p.nombre) + "</h3>" +
          '<p class="ayuda">' + T("admin.oidc.estadoLabel", "Estado: ") +
          "<strong>" +
          (p.falta ? esc(p.falta) : T("admin.oidc.operativo", "operativo")) +
          "</strong></p>" +
          '<p class="ayuda">' + T("admin.oidc.urlRetorno",
            "URL de retorno que hay que registrar en la consola del " +
            "proveedor: ") + "<code>" + esc(p.redirect) + "</code></p>" +
          '<div class="rejilla-3">' +
          '<label>' + T("comun.clientId", "Client ID") +
          '<input type="text" id="oidc-id-' + k + '" ' +
          'value="' + esc(p.client_id) + '" placeholder="xxxx.apps.googleusercontent.com"></label>' +
          '<label>' + T("comun.clientSecret", "Client Secret") +
          '<input type="password" id="oidc-sec-' + k + '" ' +
          'value="' + (p.tiene_secreto ? "········" : "") + '" ' +
          'placeholder="' + (p.tiene_secreto
            ? T("admin.oidc.guardadoDejalo",
                "guardado (déjalo así para no cambiarlo)")
            : T("admin.oidc.vacio", "vacío si no hace falta")) + '"></label>' +
          '<label>' + T("comun.activado", "Activado") +
          ' <select id="oidc-act-' + k + '">' +
          '<option value="1"' + (p.activo ? " selected" : "") + ">" +
          T("comun.si", "Sí") + "</option>" +
          '<option value="0"' + (p.activo ? "" : " selected") + ">" +
          T("comun.no", "No") + "</option>" +
          "</select></label></div>" +
          '<div class="botones">' +
          '<button class="primario mini" id="oidc-guardar-' + k + '">' +
          T("admin.oidc.btnGuardar", { n: esc(p.nombre) },
            "Guardar {n}") + "</button></div>" +
          '<div class="aviso" id="oidc-aviso-' + k + '"></div>' +
          "</div>";
      });
      el.innerHTML += html;
      Object.keys(j.proveedores).forEach(function (k) {
        var b = document.getElementById("oidc-guardar-" + k);
        if (!b) return;
        b.onclick = function () {
          var aviso = "oidc-aviso-" + k;
          var sec = document.getElementById("oidc-sec-" + k).value;
          fetch("api/admin/oidc", {
            method: "POST",
            headers: {"Content-Type": "application/json", "X-Metodo": "POST"},
            body: JSON.stringify({
              proveedor: k,
              client_id: document.getElementById("oidc-id-" + k).value.trim(),
              client_secret: sec,
              activo: document.getElementById("oidc-act-" + k).value === "1"
            })
          }).then(function (r) { return r.json(); }).then(function (x) {
            if (!x.ok) {
              avisoAdmin(aviso, T("admin.oidc.noGuardar", { e: x.error || "" },
                "No se pudo guardar: {e}"), true);
              return;
            }
            avisoAdmin(aviso,
              x.proveedor && x.proveedor.falta
                ? T("admin.oidc.guardadoFalta", { f: x.proveedor.falta },
                    "Guardado. Falta: {f}")
                : T("admin.oidc.guardadoOk",
                    { n: x.proveedor ? x.proveedor.nombre : "" },
                    "Guardado. {n} operativo."), false);
            refrescarAdmin();
          }).catch(function () {
            avisoAdmin(aviso, T("common.errorRed", "Error de red."), true);
          });
        };
      });
    });

    /* ---------------- Usuarios ---------------- */
    post("api/admin/usuarios", {}).then(function (j) {
      var el = document.getElementById("admin-usuarios");
      if (!el) return;
      if (!j.ok) {
        el.innerHTML = '<p class="aviso">' +
          T("admin.usu.noLeer",
            { e: esc(j.error ||
                    T("common.sinDetalles", "sin detalles")) },
            "No se pudo leer la lista de usuarios: {e}") + "</p>";
        return;
      }
      var us = j.usuarios || [];

      var html =
        '<div class="rejilla-4">' +
        '<label>' + T("comun.usuario", "Usuario") +
        '<input type="text" id="us-nombre" ' +
        'placeholder="' + T("admin.usu.phUsuario", "usuario (sin @)") +
        '"></label>' +
        '<label>' + T("comun.clave", "Clave") +
        '<input type="password" id="us-clave" ' +
        'placeholder="' + T("admin.backup.minCaracteres",
                           "mínimo 8 caracteres") + '"></label>' +
        '<label>Email <input type="text" id="us-email" ' +
        'placeholder="' + T("admin.usu.phEmail", "correo@ejemplo.com") +
        '"></label>' +
        '<label>' + T("admin.usu.rol", "Rol") + ' <select id="us-rol">' +
        '<option value="free">' +
        T("admin.usu.rolFree", "Free (prueba 7 días)") + '</option>' +
        '<option value="pro">' +
        T("admin.usu.rolPro", "Pro (365 días)") + '</option>' +
        '<option value="admin">' +
        T("admin.usu.rolAdmin", "Administrador") + '</option>' +
        "</select></label>" +
        "</div>" +
        '<label>' + T("admin.usu.nota", "Nota") +
        '<input type="text" id="us-nota" ' +
        'placeholder="' + T("admin.usu.phNota", "opcional (a quién es)") +
        '"></label>' +
        '<div class="botones">' +
        '<button id="btn-crear-usuario" class="primario">' +
        T("admin.usu.btnCrear", "Crear usuario") + '</button>' +
        "</div>" +
        '<div id="us-aviso"></div>' +
        /* La pregunta de confirmación del borrado se monta AQUÍ. Tiene
           que existir antes de pulsar «Borrar»: el manejador la busca con
           getElementById y, si no está, se quedaba callado —el botón no
           hacía nada y no se veía ningún error—. */
        '<div id="us-confirmar"></div>' +
        '<hr style="border-color:var(--borde);margin:16px 0">' +
        '<ul class="lista">';

      us.forEach(function (u) {
        var extra = "";
        var porCorreo = (u.origen === "prueba_correo");
        if (u.rol === "free" && u.dias_restantes !== null &&
            u.dias_restantes !== undefined) {
          extra = T(u.dias_restantes === 1 ? "admin.usu.quedanUno"
                               : "admin.usu.quedanVarios",
                   { n: u.dias_restantes });
        }
        if (u.rol === "pro" && u.pro_hasta) {
          extra = T("admin.usu.proHasta",
            { f: new Date(u.pro_hasta * 1000).toLocaleDateString() },
            " · Pro hasta {f}");
        }
        /* Cuentas creadas por correo: no tienen nombre de usuario, así que se
           identifican por su dirección. Se muestra además lo que el
           administrador necesita ver de un vistazo. */
        if (porCorreo) {
          extra = " · " + T("admin.usu.creadaCorreo",
            "creada por correo") +
            (u.email_verificado ? "" : " · " +
              T("admin.usu.correoSinVerificar", "correo sin verificar")) +
            (u.prueba_inicio ? " · " + T("admin.usu.pruebaDesde",
                { f: new Date(u.prueba_inicio * 1000).toLocaleDateString() },
              "prueba desde {f}") : "") +
            (u.prueba_caduca ? " · " + T("admin.usu.caduca",
                { f: new Date(u.prueba_caduca * 1000).toLocaleDateString() },
              "caduca {f}") : "") +
            (u.ultimo_acceso ? " · " + T("admin.usu.ultimoAcceso",
                { f: new Date(u.ultimo_acceso * 1000).toLocaleString() },
              "último acceso {f}") : "") +
            " · " + T("admin.usu.metodos", " · métodos: ") +
              esc((u.metodos || []).join(", "));
        }
        html += '<li><strong>' + esc(u.usuario) + "</strong>" +
          (u.email ? ' <span class="ayuda">(' + esc(u.email) + ")</span>" : "") +
          " — " + esc(u.rol) + " · " +
          (u.estado === "bloqueado"
            ? '<span class="aviso">' +
              T("admin.usu.bloqueado", "bloqueado") + '</span>'
            : '<span class="ok">' + T("admin.usu.activo", "activo") +
              '</span>') +
          esc(extra) +
          /* El rol se cambia con un desplegable, no con un prompt(). */
          ' <select data-rol-sel="' + esc(u.id) + '" class="mini">' +
          ["free", "pro", "admin"].map(function (r) {
            return '<option value="' + r + '"' +
              (r === u.rol ? " selected" : "") + ">" + r + "</option>";
          }).join("") + "</select> " +
          /* Las cuentas por correo no tienen clave local: entran con un código
             de un solo uso que se manda a su correo. En vez de «cambiar clave»
             —que sería engañoso— se ofrece «enviar código de acceso», que es el
             restablecimiento compatible con esa autenticación. El administrador
             lo inicia; quien entra es quien posee el correo. */
          (porCorreo ?
            '<button class="mini" data-codigo="' + esc(u.id) + '">' +
            T("admin.usu.btnEnviarCodigo",
              "Enviar código de acceso") + '</button> ' :
            '<input type="text" class="mini clave-nueva-input" ' +
            'placeholder="' + T("admin.usu.phClaveNueva",
                               "clave nueva (8+)") +
            '" data-clave-in="' + esc(u.id) + '" ' +
            'style="width:120px">' +
            '<button class="mini" data-clave="' + esc(u.id) + '">' +
            T("admin.usu.btnCambiarClave", "Cambiar clave") +
            '</button> ') +
          '<button class="mini" data-estado="' + esc(u.id) + "|" +
          esc(u.estado) + '">' +
          (u.estado === "bloqueado"
            ? T("comun.activar", "Activar")
            : T("comun.bloquear", "Bloquear")) + "</button> " +
          /* Avisos por correo. Quien se haya dado de baja desde el enlace del
             pie de los avisos queda fuera de todos los envíos; este botón es
             la otra vía —alguien lo pide por teléfono, por otro correo o se
             arrepiente— para dejarle recibirlos otra vez. */
          '<button class="mini" data-avisos="' + esc(u.id) + "|" +
          (u.baja_correo ? "1" : "0") + '">' +
          (u.baja_correo
            ? T("admin.usu.avisosAlta", "Avisos: no (dar de alta)")
            : T("admin.usu.avisosBaja", "Avisos: sí (dar de baja)")) +
          "</button> " +
          /* Desde cuándo está fuera, para no tener que abrir el historial
             solo para saber si la baja es de hoy o de hace meses. */
          (u.baja_correo && u.baja_desde
            ? '<span class="ayuda">' + esc(T("admin.usu.sinAvisosDesde",
                {f: u.baja_desde}, "sin avisos desde {f}")) + '</span> '
            : "") +
          /* Historial de altas y bajas de esta cuenta, si tiene. Va en un
             desplegable: cabe en la fila sin empujar los botones, y se lee
             solo cuando al administrador le interesa. */
          ((u.historial_avisos || []).length
            ? '<details class="usu-hist"><summary>' +
              T("admin.usu.historial", {n: (u.historial_avisos || []).length},
                "Historial ({n})") + '</summary><ul>' +
              u.historial_avisos.map(function (h) {
                return '<li>' + esc(h.fecha) + ' · ' +
                  esc(h.accion === "baja"
                    ? T("admin.usu.histBaja", "baja")
                    : T("admin.usu.histAlta", "alta")) +
                  ' · ' + esc(h.origen === "admin"
                    ? T("admin.usu.histAdmin", "Admin")
                    : T("admin.usu.histEnlace", "enlace del correo")) +
                  (h.quien ? ' · ' + esc(h.quien) : "") + '</li>';
              }).join("") + '</ul></details>'
            : "") +
          /* Borrar. Para las cuentas por correo ya es posible: el servidor
             borra la cuenta, sus proyectos y sus sesiones, y nunca el último
             administrador. Sigue pidiendo confirmación. */
          '<button class="mini" data-borrar="' + esc(u.id) + '">' +
          T("comun.borrar", "Borrar") + '</button>' +
          "</li>";
      });
      html += "</ul>";
      el.innerHTML = html;

      var aviso = "us-aviso";

      /* Crear usuario. */
      document.getElementById("btn-crear-usuario").onclick = function () {
        var nombre = document.getElementById("us-nombre").value.trim();
        var clave = document.getElementById("us-clave").value;
        var rol = document.getElementById("us-rol").value;
        if (!nombre || !clave) {
          avisoAdmin(aviso, T("admin.usu.avisoRellena", "Rellena usuario y clave."), true);
          return;
        }
        if (clave.length < 8) {
          avisoAdmin(aviso, T("admin.usu.avisoClave8", "La clave necesita 8 caracteres o más."), true);
          return;
        }
        fetch("api/admin/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
          body: JSON.stringify({
            usuario: nombre,
            email: document.getElementById("us-email").value.trim(),
            clave: clave,
            rol: rol,
            nota: document.getElementById("us-nota").value.trim()
          })
        }).then(function (r) { return r.json(); }).then(function (x) {
          if (!x.ok) {
            avisoAdmin(aviso, T("admin.usu.noCrear", {e: (x.error || "sin detalles")}, "No se pudo crear: {e}"), true);
            return;
          }
          /* Se enseña la clave una vez, aquí mismo, para poder dársela al
             usuario en vez de perderla: luego se puede cambiar desde aquí. */
          avisoAdmin(aviso,
            T("admin.usu.creado",
              { u: x.usuario, r: x.rol, k: clave },
              "Usuario creado: {u} ({r}). Clave: {k} — cópiala y " +
              "comunícasela; luego puedes cambiarla desde esta misma " +
              "lista."), false);
          refrescarAdmin();
        });
      };

      /* Cambiar el rol con el desplegable. */
      Array.prototype.forEach.call(el.querySelectorAll("[data-rol-sel]"),
        function (s) {
          s.onchange = function () {
            fetch("api/admin/usuarios", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
              body: JSON.stringify({ id: s.getAttribute("data-rol-sel"),
                                     rol: s.value })
            }).then(function (r) { return r.json(); }).then(function (x) {
              if (!x.ok) avisoAdmin(aviso, T("admin.usu.noRol", {e: (x.error || "")}, "No se pudo cambiar el rol: {e}"), true);
              /* El servidor devuelve ahora un resumen en `usuario`; se muestra
                 su dirección o su nombre, lo que tenga. */
              else {
                var uu = x.usuario || {};
                var como = uu.email || uu.usuario || uu.id ||
                  T("admin.usu.laCuenta", "la cuenta");
                avisoAdmin(aviso, T("admin.usu.rolDe",
                  { c: como, r: (uu.rol || x.rol) },
                  "Rol de {c}: {r}"),
                false);
              }
              refrescarAdmin();
            });
          };
        });

      /* Cambiar la clave desde el campo de al lado, sin ventanas. */
      Array.prototype.forEach.call(el.querySelectorAll("[data-clave]"),
        function (b) {
          b.onclick = function () {
            var id = b.getAttribute("data-clave");
            var inp = el.querySelector('[data-clave-in="' + id + '"]');
            var clave = inp ? inp.value.trim() : "";
            if (clave.length < 8) {
              avisoAdmin(aviso, T("admin.usu.escribeClave", "Escribe una clave de 8 caracteres o más en la casilla de al lado."), true);
              return;
            }
            fetch("api/admin/usuarios", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
              body: JSON.stringify({ id: id, clave: clave })
            }).then(function (r) { return r.json(); }).then(function (x) {
              if (!x.ok) {
                avisoAdmin(aviso, T("admin.usu.noCambiarClave", {e: (x.error || "")}, "No se pudo cambiar la clave: {e}"), true);
              } else {
                /* Decir a qué cuenta se le ha cambiado la clave y luego
                   la clave: antes el mensaje enseñaba la contraseña en el
                   sitio del usuario («Dile la nueva al usuario: 12345678»),
                   que no servía para nada. El resumen lo devuelve el
                   servidor, con el correo o el nombre de la cuenta. */
                var cuenta = x.usuario || {};
                var como = cuenta.email || cuenta.usuario || cuenta.id ||
                  T("admin.usu.laCuenta", "la cuenta");
                avisoAdmin(aviso, T("admin.usu.claveCambiada",
                  { c: como, k: clave },
                  "Clave cambiada. Dile la nueva al usuario: {c}. La clave es: {k}"), false);
                if (inp) inp.value = "";
              }
              refrescarAdmin();
            });
          };
        });

      /* Bloquear / activar. */
      Array.prototype.forEach.call(el.querySelectorAll("[data-estado]"),
        function (b) {
          b.onclick = function () {
            var partes = b.getAttribute("data-estado").split("|");
            var nuevo = partes[1] === "bloqueado" ? "activo" : "bloqueado";
            fetch("api/admin/usuarios", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
              body: JSON.stringify({ id: partes[0], estado: nuevo })
            }).then(function (r) { return r.json(); }).then(function (x) {
              if (!x.ok) {
                avisoAdmin(aviso, T("admin.usu.noCambiar", {e: (x.error || "")}, "No se pudo cambiar: {e}"), true);
              }
              refrescarAdmin();
            });
          };
        });

      /* Avisos por correo: dar de baja o volver a dar de alta a alguien que lo
         pide por otra vía. Es el mismo campo que cambia el enlace del pie de
         los avisos (`baja_correo`), así que las dos vías acaban en el mismo
         sitio y no se pisan. */
      Array.prototype.forEach.call(el.querySelectorAll("[data-avisos]"),
        function (b) {
          b.onclick = function () {
            var partes = b.getAttribute("data-avisos").split("|");
            var estabaBaja = partes[1] === "1";
            b.disabled = true;
            fetch("api/admin/usuarios", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
              body: JSON.stringify({ id: partes[0], baja_correo: !estabaBaja })
            }).then(function (r) { return r.json(); }).then(function (x) {
              b.disabled = false;
              avisoAdmin(aviso, x.ok
                ? (estabaBaja
                    ? T("admin.usu.avisosAltaOk",
                        "Avisos activados: volverá a recibir los correos.")
                    : T("admin.usu.avisosBajaOk",
                        "Avisos desactivados: no recibirá más correos."))
                : T("admin.usu.noCambiar", {e: (x.error || "")},
                    "No se pudo cambiar: {e}"), !x.ok);
              refrescarAdmin();
            }).catch(function () {
              b.disabled = false;
              avisoAdmin(aviso, T("common.errorRed", "Error de red."), true);
            });
          };
        });

      /* Enviar código de acceso (cuentas por correo). El administrador lo
         inicia; el código va al correo de la cuenta y quien lo recibe es
         quien entra. El servidor nunca devuelve el código. */
      Array.prototype.forEach.call(el.querySelectorAll("[data-codigo]"),
        function (b) {
          b.onclick = function () {
            var id = b.getAttribute("data-codigo");
            b.disabled = true;
            fetch("api/admin/usuarios", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
              body: JSON.stringify({ id: id, accion: "enviar_codigo" })
            }).then(function (r) { return r.json(); }).then(function (x) {
              b.disabled = false;
              avisoAdmin(aviso, x.ok
                ? T("admin.usu.codigoEnviado", { e: x.enviado_a || "",
                    m: x.caduca_min || 15 },
                  "Código enviado a {e}; caduca en {m} minutos.")
                : T("admin.usu.noCodigo", {e: (x.error || "")},
                    "No se pudo enviar el código: {e}"), !x.ok);
              refrescarAdmin();
            }).catch(function () {
              b.disabled = false;
              avisoAdmin(aviso, T("common.errorRed", "Error de red."), true);
            });
          };
        });

        /* Borrar: aquí sí hace falta una pregunta, pero en la página y con
           dos botones, no con el confirm() del navegador.

           La pregunta se monta en #us-confirmar, que el pintado de la lista
           crea siempre. Si no estuviera, se avisa: un botón que no hace
           nunca nada y no dice por qué era la incidencia —el usuario
           pulsaba «Borrar» y no pasaba absolutamente nada—. */
        Array.prototype.forEach.call(el.querySelectorAll("[data-borrar]"),
          function (b) {
            b.onclick = function () {
              var id = b.getAttribute("data-borrar");
              /* El nombre que se VE en la fila (correo o usuario), para poder
                 confirmar el borrado con algo reconocible y no con el id
                 interno, que para el administrador no dice nada. */
              var fila = b.closest ? b.closest("li") : null;
              var visto = (fila && fila.querySelector("strong"))
                ? fila.querySelector("strong").textContent : id;
              var caja = document.getElementById("us-confirmar");
              if (!caja) {
                avisoAdmin(aviso, T("admin.usu.noConfirmar",
                  "No se puede pedir confirmación en esta página. Recarga Administración y vuelve a probar."), true);
                return;
              }
              caja.innerHTML = '<p class="aviso">' +
                T("admin.usu.pregBorrar",
                  "¿Borrar este usuario? No se puede deshacer. ") +
                '<button class="mini" id="us-borrar-si">' +
                T("admin.usu.btnSiBorrar", "Sí, borrar") + '</button> ' +
                '<button class="mini" id="us-borrar-no">' +
                T("comun.cancelar", "Cancelar") + '</button></p>';
              document.getElementById("us-borrar-no").onclick = function () {
                caja.innerHTML = "";
              };
              document.getElementById("us-borrar-si").onclick = function () {
                fetch("api/admin/usuarios", {
                  method: "POST",
                  headers: { "Content-Type": "application/json",
                             "X-Metodo": "DELETE" },
                  body: JSON.stringify({ id: id })
                }).then(function (r) { return r.json(); })
                .then(function (x) {
                  caja.innerHTML = "";
                  if (!x.ok) {
                    avisoAdmin(aviso, T("admin.usu.noBorrar",
                      {e: (x.error || "")}, "No se pudo borrar: {e}"), true);
                  } else {
                    // Confirmación de lo que se ha borrado de verdad: la
                    // cuenta y qué más se ha llevado (sesiones, proyectos).
                    avisoAdmin(aviso, T("admin.usu.borradoOk",
                      { u: visto, d: (x.detalle || "cuenta eliminada") },
                      "Borrado: {u}. {d}"), false);
                  }
                  refrescarAdmin();
                });
              };
            };
          });
      });


    /* ---------------- Claves Pro ----------------
       Al crear una clave se veía en un aviso que se cerraba y se perdía, y
       encima el hueco donde tenía que aparecer no existía, así que la clave
       directamente no se veía. Ahora se queda en la página, con su botón de
       copiar y el de enviarla por correo. */
    post("api/admin/claves", {}).then(function (j) {
      var el = document.getElementById("admin-claves");
      if (!el) return;
      if (!j.ok) {
        el.innerHTML = '<p class="aviso">' + T("admin.claves.noLeer",
            { e: esc(j.error ||
                    T("common.sinDetalles", "sin detalles")) },
            "No se pudieron leer las claves: {e}") + "</p>";
        return;
      }
      var html = '<div id="clave-nueva"></div>';
      if (_claveNueva) {
        html += '<div class="clave-nueva">' +
          T("admin.claves.titulo",
            { q: esc(_claveNueva.nota || _claveNueva.email ||
                    T("admin.claves.esteCliente", "este cliente")) },
            "<strong>Clave Pro para {q}</strong>") +
          '<code class="clave-codigo">' + esc(_claveNueva.clave) + "</code>" +
          '<div class="ayuda">' + T("admin.claves.copialaPasa",
          "Cópiala y pásasela. Se queda aquí mientras la necesites; si se " +
          "pierde, revoca esta y crea otra.") + "</div>" +
          '<div class="botones">' +
          '<button class="mini" data-copiar-nueva>' +
          T("admin.claves.btnCopiar", "Copiar clave") + '</button>' +
          '<button class="mini" data-mail-nueva>' +
          T("admin.claves.btnEnviar", "Enviar por correo") + '</button>' +
          '<button class="mini" data-olvidar-nueva>' +
          T("admin.claves.btnGuardado", "Ya la he guardado") + '</button>' +
          "</div></div>";
      }
      html += '<ul class="lista">';
      (j.claves || []).forEach(function (c) {
        html += '<li><code>' + esc(c.clave) + "</code>" +
          (c.nota ? " — " + esc(c.nota) : "") +
          " · " + esc(c.creada || "") + " " +
          (c.activa === false
            ? '<span class="aviso">' +
              T("admin.claves.revocada", "revocada") + '</span>'
            : '<span class="ok">' + T("admin.claves.activa",
                                       "activa") + '</span>') +
          (c.usada_por ? ' <span class="ayuda">' +
            T("admin.claves.usadaPor", { q: esc(c.usada_por) },
              " · usada por {q}") + "</span>" : "") +
'' +
          ' <button class="mini" data-revocar="' + esc(c.clave) +
          '">' + T("admin.claves.btnRevocar", "Revocar") + '</button></li>';
      });
      html += "</ul>";
      html += '<div class="rejilla-4">' +
        '<label>' + T("admin.claves.aQuien", "A quién es ") +
        '<input type="text" id="clave-nota" ' +
        'placeholder="' + T("admin.claves.phNota",
                           "nombre del cliente") + '"></label>' +
        '<label>' + T("admin.claves.correoOpcional",
                     "Correo (opcional) ") +
        '<input type="text" id="clave-email" ' +
        'placeholder="' + T("admin.claves.phEmail",
                           "cliente@ejemplo.com") + '"></label>' +
        "</div>";
      html += '<div class="botones">' +
        '<button id="btn-crear-clave" class="primario">' +
        T("admin.claves.btnCrear", "Crear clave Pro") + '</button>' +
        "</div>";
      html += '<div id="clave-aviso"></div>';
      el.innerHTML = html;

      document.getElementById("btn-crear-clave").onclick = function () {
        var nota = document.getElementById("clave-nota").value.trim();
        fetch("api/admin/claves", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
          body: JSON.stringify({ nota: nota })
        }).then(function (r) { return r.json(); }).then(function (x) {
          if (!x.ok) {
            avisoAdmin("clave-aviso", T("admin.claves.noCrear", {e: (x.error || "")}, "No se pudo crear la clave: {e}"), true);
            return;
          }
          var para = document.getElementById("clave-email").value.trim();
          _claveNueva = { clave: x.clave, nota: nota, email: para };
          var caja = document.getElementById("clave-nueva");
          var cc = caja.querySelector("[data-copiar-nueva]");
          if (cc) cc.onclick = function () {
            if (navigator.clipboard) {
              navigator.clipboard.writeText(x.clave).then(function () {
                avisoAdmin("clave-aviso", T("admin.claves.copiada", "Clave copiada al portapapeles."), false);
              }, function () {
                avisoAdmin("clave-aviso", T("admin.claves.noCopiar", {k: x.clave}, "No se pudo copiar. Cópiala a mano: {k}"), true);
              });
            } else {
              avisoAdmin("clave-aviso", T("admin.claves.copiaMano", {k: x.clave}, "Cópiala a mano: {k}"), true);
            }
          };
          var ce = caja.querySelector("[data-mail-nueva]");
          if (ce) ce.onclick = function () {
            if (!_claveNueva.email) {
              avisoAdmin("clave-aviso", T("admin.claves.escribeCorreo",
  "Escribe el correo en la casilla de arriba y vuelve a pulsar " +
  "«Enviar por correo»."), true);
              return;
            }
            fetch("api/admin/claves", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
              body: JSON.stringify({ clave: x.clave, email: _claveNueva.email })
            }).then(function (r) { return r.json(); }).then(function (y) {
              avisoAdmin("clave-aviso", y.ok
                ? T("admin.claves.enviadaA", { e: _claveNueva.email },
                    "Clave enviada a {e}")
                : T("admin.claves.noEnviar",
                    { e: y.error || T("common.sinDetalles", "sin detalles") },
                    "No se pudo enviar: {e}"), !y.ok);
            });
          };
          refrescarAdmin();
        });
      };

      var nueva = document.querySelector("[data-copiar-nueva]");
      if (nueva) nueva.onclick = function () {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(_claveNueva.clave).then(function () {
            avisoAdmin("clave-aviso", T("admin.claves.copiada", "Clave copiada al portapapeles."), false);
          });
        } else {
          avisoAdmin("clave-aviso", T("admin.claves.copiaMano", {k: _claveNueva.clave}, "Cópiala a mano: {k}"), false);
        }
      };
      var mail = document.querySelector("[data-mail-nueva]");
      if (mail) mail.onclick = function () {
        if (!_claveNueva.email) {
          avisoAdmin("clave-aviso", T("admin.claves.escribeCorreo",
  "Escribe el correo en la casilla de arriba y vuelve a pulsar " +
  "«Enviar por correo»."), true);
          return;
        }
        fetch("api/admin/claves", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
          body: JSON.stringify({ clave: _claveNueva.clave,
                                 email: _claveNueva.email })
        }).then(function (r) { return r.json(); }).then(function (y) {
          avisoAdmin("clave-aviso", y.ok
            ? T("admin.claves.enviadaA", { e: _claveNueva.email },
                "Clave enviada a {e}")
            : T("admin.claves.noEnviar",
                { e: y.error || T("common.sinDetalles", "sin detalles") },
                "No se pudo enviar: {e}"), !y.ok);
        });
      };
      var olvidar = document.querySelector("[data-olvidar-nueva]");
      if (olvidar) olvidar.onclick = function () {
        _claveNueva = null;
        refrescarAdmin();
      };


      Array.prototype.forEach.call(el.querySelectorAll("[data-revocar]"),
        function (b) {
          b.onclick = function () {
            var caja = document.getElementById("clave-aviso");
            var clave = b.getAttribute("data-revocar");
            caja.innerHTML = '<p class="aviso">' +
              T("admin.claves.revocarPregunta", { k: esc(clave) },
                "¿Revocar la clave {k}? Quien la tenga dejará de poder " +
                "entrar. ") +
              '<button class="mini" id="clave-rev-si">' +
              T("admin.claves.btnSiRevocar", "Sí, revocar") + '</button> ' +
              '<button class="mini" id="clave-rev-no">' +
              T("comun.cancelar", "Cancelar") + '</button></p>';
            document.getElementById("clave-rev-no").onclick = function () {
              caja.innerHTML = "";
            };
            document.getElementById("clave-rev-si").onclick = function () {
              fetch("api/admin/claves", {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-Metodo": "DELETE" },
                body: JSON.stringify({ clave: clave })
              }).then(function (r) { return r.json(); }).then(function () {
                caja.innerHTML = "";
                refrescarAdmin();
              });
            };
          };
        });
    });


    // Solicitudes Pro
    post("api/admin/pro", {}).then(function (j) {
      var el = document.getElementById("admin-pro");
      if (!el || !j.ok) return;
      var html = '<ul class="lista">';
      (j.solicitudes || []).forEach(function (s) {
        html += '<li><strong>' + esc(s.email) + '</strong> — ' + esc(s.fecha) + ' — ' +
          (s.estado === "pagada"
            ? '<span class="ok">' + T("admin.pro.pagada", "pagada") +
              '</span>'
            : '<span class="aviso">' + T("admin.pro.pendiente",
                                          "pendiente") + '</span>') +
          (s.clave ? ' · <code>' + esc(s.clave) + '</code>' : '') +
          (s.estado === "pendiente" ?
            ' <button class="mini" data-confirmar="' + esc(s.email) + '">' +
            T("admin.pro.btnConfirmar",
              "Confirmar pago y enviar clave") + '</button>' : '') +
            (s.clave ? ' <button class="mini" data-reenviar="' +
              esc(s.email) + '">' + T("admin.pro.btnReenviar",
                                       "Reenviar clave") + '</button>'
            : '') +
          '</li>';
      });
      html += '<div id="pro-clave-nueva"></div>';
      html += '<div id="pro-aviso"></div>';
      el.innerHTML = html;
      Array.prototype.forEach.call(el.querySelectorAll("[data-confirmar]"), function (b) {
        b.onclick = function () {
          var email = b.getAttribute("data-confirmar");
          var aviso = document.getElementById("pro-aviso");
          aviso.innerHTML = '<p class="aviso">' +
            T("admin.pro.pagoPregunta", { e: esc(email) },
              "¿Confirmas que has recibido el pago de {e}? Se generará su " +
              "clave Pro. ") +
            '<button class="mini" id="pro-pago-si">' +
            T("admin.pro.btnSiConfirmar", "Sí, confirmar") +
            '</button> ' +
            '<button class="mini" id="pro-pago-no">' +
            T("comun.cancelar", "Cancelar") + '</button></p>';
          document.getElementById("pro-pago-no").onclick = function () {
            aviso.innerHTML = "";
          };
          document.getElementById("pro-pago-si").onclick = function () {
            fetch("api/admin/pro", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
              body: JSON.stringify({ email: email })
            }).then(function (r) { return r.json(); }).then(function (j) {
              if (!j.ok) {
                avisoAdmin("pro-aviso", T("admin.pro.noConfirmar", {e: (j.error || "")}, "No se pudo confirmar: {e}"), true);
                return;
              }
              /* La clave se queda escrita en la página, con su botón de
                 copiar. Antes solo aparecía dentro de un alert y se perdía al
                 cerrarlo: si fallaba el correo, la clave no se veía. */
              var caja = document.getElementById("pro-clave-nueva");
              caja.innerHTML = '<div class="clave-nueva">' +
                "<strong>Clave Pro para " + esc(email) + "</strong>" +
                '<code class="clave-codigo">' + esc(j.clave) + "</code>" +
                '<div class="ayuda">' +
                (j.email_enviado
                  ? T("admin.pro.correoEnviado",
                      "Correo enviado al usuario.")
                  : T("admin.pro.correoNoEnviado",
                      "⚠ El correo NO se ha enviado (SMTP sin " +
                      "configurar). Cópiala y pásasela tú.")) +
                "</div>" +
                '<button class="mini" id="pro-copiar">' +
                T("admin.claves.btnCopiar", "Copiar clave") +
                '</button>' +
                "</div>";
              document.getElementById("pro-copiar").onclick = function () {
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(j.clave);
                  avisoAdmin("pro-aviso", T("admin.claves.copiada", "Clave copiada al portapapeles."), false);
                }
              };
              refrescarAdmin();
            });
          };
        };
      });
      Array.prototype.forEach.call(el.querySelectorAll("[data-reenviar]"), function (b) {
        b.onclick = function () {
          fetch("api/admin/pro", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Metodo": "DELETE" },
            body: JSON.stringify({ email: b.getAttribute("data-reenviar") })
          }).then(function (r) { return r.json(); }).then(function (j) {
            avisoAdmin("pro-aviso", j.email_enviado
              ? T("admin.pro.reenviada",
                  "Clave reenviada por correo.")
              : (j.error || T("admin.pro.noEnviarSmtp",
                  "No se pudo enviar: el correo (SMTP) no está " +
                  "configurado.")),
              !j.email_enviado);
            refrescarAdmin();
          });
        };
      });
    });
    // Config
    post("api/admin/config", {}).then(function (j) {
      var el = document.getElementById("admin-config");
      if (!el || !j.ok) return;
      var c = j.config;
      el.innerHTML =
        '<p class="ayuda">' + esc(T("admin.iaEnSuBloque",
          "El proveedor de IA, el interruptor general, los límites de uso y " +
          "los permisos por usuario están en el bloque «Control de IA», " +
          "arriba de este. Aquí no se decide nada de IA, para no tenerlo en " +
          "dos sitios.")) + '</p>' +
        '<label>' + T("comun.diasPrueba", "Días de prueba") +
        ' <input type="number" id="cfg-dias" min="1" max="365" value="' +
        (c.dias_prueba || 7) + '"></label>' +
        /* Aviso automático de novedades: la duración la pone el administrador
           aquí y la aplica el servidor a TODOS los usuarios. Entre 3 y 60
           segundos, para que no quede ni invisible ni eterno. */
        '<label>' + T("admin.novedadesSegundos",
          "Segundos del aviso de novedades") +
        ' <input type="number" id="cfg-novedades-seg" min="3" max="60" value="' +
        (c.novedades_segundos || 10) + '"></label>' +
        '<p class="ayuda">' + esc(T("admin.novedadesSegundosAyuda",
          "Tiempo que permanece a la vista el aviso automático de novedades " +
          "al entrar (entre 3 y 60 segundos). Se aplica a todos los " +
          "usuarios.")) + '</p>' +
        '<label>' + T("comun.precioPro", "Precio Pro") +
        ' <input type="text" id="cfg-precio" value="' +
        esc(c.pro_precio || "") + '"></label>' +
        '<label>' + T("comun.bizum",
          "Teléfono / alias Bizum (solo se muestra en el flujo Pro)") +
        ' <input type="text" id="cfg-bizum" value="' +
        esc(c.bizum_telefono || "") + '"></label>' +
        '<label>' + T("comun.paymentLink",
          "Enlace de pago Pro (botón «Pagar»; vacío = no se muestra)") +
        ' <input type="url" id="cfg-payment-link" value="' +
        esc(c.payment_link_pro || "") + '"></label>' +
        '<label>' + T("comun.politica", "Política de privacidad") +
        ' <textarea id="cfg-politica" rows="6">' +
        esc(c.politica_privacidad || "") + '</textarea></label>' +
        '<h3 style="margin-top:18px;font-size:14px">' +
        T("comun.acceso", "Acceso") + '</h3>' +
        '<label>' + T("comun.urlBase",
          "URL pública (la usan Google y compañía para volver tras el " +
          "acceso)") +
        ' <input type="text" id="cfg-urlbase" value="' +
        esc(c.url_base || "http://localhost:8642/") + '"></label>' +
        '<label>' + T("comun.cifrasCodigo",
          "Cifras del código de acceso Free") +
        ' <input type="number" ' +
        'id="cfg-largo" min="4" max="10" value="' +
        (c.free_codigo_largo || 6) + '"></label>' +
        '<label>' + T("comun.caducidadCodigo",
          "Caducidad del código (minutos)") +
        ' <input type="number" ' +
        'id="cfg-minutos" min="1" max="1440" value="' +
        (c.free_codigo_minutos || 15) + '"></label>' +
        '<label>' + T("comun.intentosCodigo", "Intentos por código") +
        ' <input type="number" id="cfg-intentos" ' +
        'min="3" max="20" value="' +
        (c.free_codigo_intentos || 5) + '"></label>' +
        '<label>' + T("comun.esperaEnvios",
          "Espera entre dos envíos (segundos)") +
        ' <input type="number" ' +
        'id="cfg-reenvio" min="0" max="3600" value="' +
        (c.free_reenvio_seg || 60) + '"></label>' +
        '<label>' + T("comun.enviosHora", "Envíos por hora y correo") +
        ' <input type="number" ' +
        'id="cfg-envios" min="1" max="50" value="' +
        (c.free_envios_hora || 5) + '"></label>' +
        '<button id="btn-guardar-config" class="mini">' +
        T("comun.btnGuardarConfig", "Guardar configuración") +
        '</button>' +
        '<h3 style="margin-top:18px;font-size:14px">' +
        T("comun.smtpTitulo", "Envío de emails (SMTP)") + '</h3>' +
        '<div id="smtp-caja"><p class="ayuda">' +
        T("common.cargando", "Cargando…") + '</p></div>' +
        '<h3 style="margin-top:18px;font-size:14px">' +
        T("admin.correoTitulo", "Enviar correo a los usuarios") + '</h3>' +
        '<div id="correo-caja">' +
        '<p class="ayuda">' + esc(T("admin.correoAyuda",
          "Avisos generales: novedades, problemas técnicos o reinicios. Se " +
          "envían EN COPIA OCULTA, así ningún usuario ve las direcciones de " +
          "los demás.")) + '</p>' +
        '<button type="button" class="mini" id="btn-correo-abrir">' +
        T("admin.correoBoton", "Redactar y enviar…") + '</button></div>';
      document.getElementById("btn-guardar-config").onclick = function () {
        fetch("api/admin/config", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
          body: JSON.stringify({
            dias_prueba: document.getElementById("cfg-dias").value,
            novedades_segundos: document.getElementById("cfg-novedades-seg").value,
            pro_precio: document.getElementById("cfg-precio").value,
            bizum_telefono: document.getElementById("cfg-bizum").value,
            payment_link_pro:
              document.getElementById("cfg-payment-link").value,
            politica_privacidad: document.getElementById("cfg-politica").value
          })
        }).then(function (r) { return r.json(); }).then(function (j) {
          ponerAviso(j.ok
            ? T("admin.configGuardada", "Configuración guardada.")
            : T("comun.error", { e: j.error || "" },
                "Error: " + (j.error || "")), !j.ok);
        });
      };
      pintarSMTP();
      pintarCorreoMasivo();
      pintarBackup();
      pintarNovedades();
      pintarCertificado();
      if (typeof pintarBibliotecaFuentes === "function") pintarBibliotecaFuentes();
    });
  }

  /* ---------- Novedades de versión: gestión desde Administración ----------
     Lo que ve el usuario, cuántas veces y a quién se le muestra se decide
     AQUÍ, en el servidor: este panel solo escribe esos datos. Las novedades
     se guardan por id, así modificar un mensaje NO borra las visualizaciones
     ya contadas y no hace desaparecer la novedad para los demás. */
  function pintarNovedades() {
    var caja = document.getElementById("admin-novedades");
    if (!caja) return;
    caja.innerHTML = '<p class="ayuda">' + esc(T("common.cargando", "Cargando…")) + '</p>';
    post("api/admin/novedades", {}).then(function (j) {
      if (!j || !j.ok) {
        caja.innerHTML = '<p class="ayuda">' +
          esc(T("comun.error", { e: (j && j.error) || "" },
               "Error: " + ((j && j.error) || ""))) + '</p>';
        return;
      }
      var lista = j.novedades || [];
      var editarId = "";
      var html = '<p class="ayuda">' + esc(T("admin.nov.ayuda",
        "Cada novedad es un cuadro con su versión y su fecha. Los mensajes " +
        "«para todos» los ven Pro y Free; los de «solo administración» los " +
        "ve únicamente el administrador (lo filtra el servidor, no la " +
        "interfaz). El máximo de visualizaciones es por usuario.")) + '</p>';

      if (lista.length) {
        html += '<table class="tabla-simple" style="width:100%"><thead><tr>' +
          '<th>' + esc(T("admin.nov.cTitulo", "Título")) + '</th>' +
          '<th>' + esc(T("admin.nov.cVersion", "Versión")) + '</th>' +
          '<th>' + esc(T("admin.nov.cFecha", "Fecha")) + '</th>' +
          '<th>' + esc(T("admin.nov.cAudiencia", "Audiencia")) + '</th>' +
          '<th>' + esc(T("admin.nov.cActiva", "Activa")) + '</th>' +
          '<th>' + esc(T("admin.nov.cVistas", "Vistas")) + '</th>' +
          '<th>' + esc(T("admin.nov.cAcciones", "Acciones")) + '</th>' +
          '</tr></thead><tbody>';
        lista.forEach(function (n) {
          var aud = (n.puntos || []).some(function (x) { return x.solo_admin; })
            ? T("admin.nov.audMixta", "Todos + admin")
            : T("admin.nov.audTodos", "Todos");
          html += '<tr>' +
            '<td>' + esc(textoDe(n.titulo, idiomaUi()) || "—") + '</td>' +
            '<td>' + esc(n.version || "—") + '</td>' +
            '<td>' + esc(n.fecha || "—") + '</td>' +
            '<td>' + esc(aud) + '</td>' +
            '<td>' + (n.activa ? T("comun.si", "Sí") : T("comun.no", "No")) + '</td>' +
            '<td>' + (n.total_vistas || 0) + ' / ' + (n.max_vistas || 1) + '</td>' +
            '<td><button type="button" class="mini" data-nov-edit="' +
              esc(n.id) + '">' + esc(T("admin.nov.editar", "Editar")) +
              '</button> <button type="button" class="mini" data-nov-del="' +
              esc(n.id) + '">' + esc(T("admin.nov.borrar", "Borrar")) +
            '</button></td></tr>';
        });
        html += '</tbody></table>';
      } else {
        html += '<p class="ayuda">' +
          esc(T("admin.nov.sinNovedades", "Todavía no hay novedades.")) + '</p>';
      }

      html += '<h3 style="margin-top:16px;font-size:14px" id="nov-form-titulo">' +
        esc(T("admin.nov.nueva", "Novedad nueva")) + '</h3>' +
        '<input type="hidden" id="nov-id" value="">' +
        /* Un idioma a la vez: se edita una lengua y las demás se conservan
           (las fusiona el servidor). */
        '<label>' + esc(T("admin.nov.fIdioma", "Idioma que edito")) +
        ' <select id="nov-idioma">' +
        (j.idiomas || ["es"]).map(function (x) {
          return '<option value="' + x + '">' + x + '</option>';
        }).join("") + '</select></label>' +
        '<label>' + esc(T("admin.nov.fTitulo", "Título")) +
        ' <input type="text" id="nov-titulo" maxlength="140"></label>' +
        '<label>' + esc(T("admin.nov.fVersion", "Versión")) +
        ' <input type="text" id="nov-version" maxlength="24"></label>' +
        '<label>' + esc(T("admin.nov.fFecha", "Fecha (AAAA-MM-DD)")) +
        ' <input type="date" id="nov-fecha"></label>' +
        '<label>' + esc(T("admin.nov.fTodos",
          "Mensajes para todos (uno por línea)")) +
        ' <textarea id="nov-puntos" rows="5"></textarea></label>' +
        '<label>' + esc(T("admin.nov.fAdmin",
          "Mensajes solo para administración (uno por línea)")) +
        ' <textarea id="nov-puntos-admin" rows="3"></textarea></label>' +
        '<label>' + esc(T("admin.nov.fActiva", "Activa")) +
        ' <input type="checkbox" id="nov-activa" checked></label>' +
        '<label>' + esc(T("admin.nov.fMaxVistas",
          "Máximo de visualizaciones por usuario")) +
        ' <input type="number" id="nov-max" min="1" max="1000000" value="1"></label>' +
        '<div class="botones">' +
        '<button type="button" class="primario" id="nov-guardar">' +
        esc(T("admin.nov.guardar", "Guardar novedad")) + '</button>' +
        '<button type="button" id="nov-limpiar">' +
        esc(T("admin.nov.limpiar", "Empezar una nueva")) + '</button></div>' +
        '<div id="nov-aviso"></div>';
      caja.innerHTML = html;

      function limpiarFormulario() {
        editarId = "";
        document.getElementById("nov-id").value = "";
        document.getElementById("nov-titulo").value = "";
        document.getElementById("nov-version").value = "";
        document.getElementById("nov-fecha").value = "";
        document.getElementById("nov-puntos").value = "";
        document.getElementById("nov-puntos-admin").value = "";
        document.getElementById("nov-activa").checked = true;
        document.getElementById("nov-max").value = "1";
        document.getElementById("nov-idioma").value = "es";
        document.getElementById("nov-form-titulo").textContent =
          T("admin.nov.nueva", "Novedad nueva");
      }

      /* Idioma con el que está pintada la interfaz: es el que se usa para
         mostrar los textos que llegan como mapa por idioma. */
      function idiomaUi() {
        try {
          return (window.MDS && window.MDS.i18n && window.MDS.i18n.actual)
                 || "es";
        } catch (e) { return "es"; }
      }

      function textoDe(valor, idioma) {
        if (valor && typeof valor === "object") {
          return String(valor[idioma] || valor.es ||
                        Object.keys(valor).map(function (k) { return valor[k]; })[0] || "");
        }
        return String(valor || "");
      }

      function cargarEnFormulario(n) {
        editarId = n.id;
        var idioma = document.getElementById("nov-idioma").value || "es";
        document.getElementById("nov-id").value = n.id;
        document.getElementById("nov-titulo").value = textoDe(n.titulo, idioma);
        document.getElementById("nov-version").value = n.version || "";
        document.getElementById("nov-fecha").value = n.fecha || "";
        document.getElementById("nov-puntos").value =
          (n.puntos || []).filter(function (x) { return !x.solo_admin; })
            .map(function (x) { return textoDe(x.texto, idioma); }).join("\n");
        document.getElementById("nov-puntos-admin").value =
          (n.puntos || []).filter(function (x) { return x.solo_admin; })
            .map(function (x) { return textoDe(x.texto, idioma); }).join("\n");
        document.getElementById("nov-activa").checked = !!n.activa;
        document.getElementById("nov-max").value = n.max_vistas || 1;
        document.getElementById("nov-form-titulo").textContent =
          T("admin.nov.editando", "Modificando novedad");
      }

      Array.prototype.forEach.call(
        caja.querySelectorAll("[data-nov-edit]"), function (b) {
          b.onclick = function () {
            var n = lista.filter(function (x) { return x.id === b.getAttribute("data-nov-edit"); })[0];
            if (n) cargarEnFormulario(n);
          };
        });
      Array.prototype.forEach.call(
        caja.querySelectorAll("[data-nov-del]"), function (b) {
          b.onclick = function () {
            var id = b.getAttribute("data-nov-del");
            if (!window.confirm(T("admin.nov.confirmarBorrar",
                "¿Borrar esta novedad? Se borrarán también sus contadores."))) return;
            post("api/admin/novedades/borrar", { id: id })
              .then(function (r) {
                if (r && r.ok) pintarNovedades();
              });
          };
        });
      document.getElementById("nov-guardar").onclick = function () {
        var cuerpo = {
          id: document.getElementById("nov-id").value,
          titulo: document.getElementById("nov-titulo").value,
          version: document.getElementById("nov-version").value,
          fecha: document.getElementById("nov-fecha").value,
          puntos: document.getElementById("nov-puntos").value,
          puntos_admin: document.getElementById("nov-puntos-admin").value,
          activa: document.getElementById("nov-activa").checked,
          max_vistas: document.getElementById("nov-max").value,
          idioma: document.getElementById("nov-idioma").value || "es"
        };
        post("api/admin/novedades", cuerpo).then(function (r) {
          var aviso = document.getElementById("nov-aviso");
          if (aviso) {
            aviso.textContent = r && r.ok
              ? T("admin.nov.guardada", "Novedad guardada.")
              : T("comun.error", { e: (r && r.error) || "" },
                  "Error: " + ((r && r.error) || ""));
          }
          if (r && r.ok) pintarNovedades();
        });
      };
      document.getElementById("nov-idioma").onchange = function () {
        if (!editarId) return;
        var n = lista.filter(function (x) { return x.id === editarId; })[0];
        if (n) cargarEnFormulario(n);
      };
      document.getElementById("nov-limpiar").onclick = limpiarFormulario;
    });
  }

  // ------------------------------------------------ Certificado / acceso externo
  function pintarCertificado() {
    /* La caja se crea UNA SOLA VEZ. Antes se creaba en cada repintado del
       panel (cada refrescarAdmin), así que el bloque del certificado se
       duplicaba: el mismo aviso se veía dos, tres, cinco veces. Ahora se
       reutiliza la que haya y solo se cambia el contenido. */
    var caja = document.getElementById("cert-caja");
    if (!caja) {
      caja = document.createElement("div");
      caja.id = "cert-caja";
      var cont = document.getElementById("smtp-caja");
      if (!cont || !cont.parentNode) return;
      cont.parentNode.appendChild(caja);
    }
    caja.innerHTML = '<h3 style="margin-top:18px;font-size:14px">' +
      "Acceso desde fuera de casa (certificado)</h3>" +
      '<p class="ayuda">' + T("admin.cert.comprobando",
        "Comprobando…") + '</p>';

    fetch("api/admin/certificado", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) {
        caja.innerHTML = '<p class="aviso">' + esc(j.error || "") + "</p>";
        return;
      }
        var html = "";
        if (j.modo === "proxy") {
          /* HTTPS terminado en el proxy del alojamiento: no hay certificado
             local a propósito y no hay nada que renovar. Se dice cuál es el
             dominio público, que es lo que el administrador necesita ver. */
          html = '<p class="ok">' + T("admin.cert.proxy",
            "El HTTPS lo gestiona el proxy del alojamiento (Let's Encrypt, " +
            "renovación automática). No hace falta un certificado dentro " +
            "del contenedor.") + "</p>";
          if (j.dominio_publico) {
            html += '<p class="ayuda">' + T("admin.cert.proxyDominio",
              { d: esc(j.dominio_publico) }, "Dominio público: {d}") +
              "</p>";
          }
        } else if (!j.configurado) {
          html = '<p class="aviso">' + T("admin.cert.sinCert",
            "No hay certificado: la app solo se abre dentro de casa.") +
          "</p>";
        } else {
          /* La fecha va primera y en grande, porque es lo único que hay que
             mirar. Antes solo se leía «Cubre: …» con los dominios y la fecha
             quedaba perdida por el medio. */
          var dias = j.dias;
          var color = (dias === null || dias === undefined) ? "" :
            (dias <= 0 ? "#e05c5c" : dias < 20 ? "#e0a13a" : "#6fbf73");
          html += '<div class="cert-cabecera' +
            (j.vigente ? "" : " mal") + '">' +
            '<div class="cert-fecha"><span class="ayuda">' +
            T("admin.cert.caduca", "Caduca") + '</span>' +
            "<strong>" + esc(j.caduca ||
                              T("admin.cert.sinFecha", "sin fecha")) +
            "</strong></div>";
          if (dias !== null && dias !== undefined) {
            html += '<div class="cert-dias" style="color:' + color + '">' +
              (dias > 0
              ? T(dias === 1 ? "free.diaUno" : "free.diaVarios",
                  { n: dias })
              : T("admin.cert.caducado", "CADUCADO")) +
            '<span class="ayuda">' +
            T("admin.cert.quedan", " quedan") + '</span></div>';
          }
          html += "</div>";
          if (j.dominios && j.dominios.length) {
            html += '<p class="ayuda">' + T("admin.cert.cubre",
            { l: esc(j.dominios.join(", ")) },
            "Cubre: {l}") + "</p>";
          }
          if (j.renovacion) {
            html += '<p class="ayuda">' + T("admin.cert.renovacion",
              "Renovación: ") +
              (j.renovacion === "ok"
                ? '<span class="ok">' +
                  T("admin.cert.autoOk",
                    "automática cada 12 h, funcionando") + '</span>'
                : '<span class="aviso">última vez: ' +
                  esc(j.renovacion) + "</span>") +
              (j.renovaciones
                ? " · " + j.renovaciones +
                  T("admin.cert.renovaciones",
                    " renovaciones hechas")
                : "") +
              "</p>";
          }
          html += '<p class="ayuda">' + T("admin.cert.renuevaSolo",
            "DuckDNS lo renueva solo un mes antes de que caduque, así " +
            "que no hay que hacer nada. Si el contador baja de 20 días, " +
            "avisa a quien gestiona DuckDNS.") + "</p>";
        }
        if (j.aviso) html += '<p class="aviso">' + esc(j.aviso) + "</p>";
        caja.innerHTML = "<h3 style=\"margin-top:18px;font-size:14px\">" +
          T("admin.cert.fuera",
            "Acceso desde fuera de casa (certificado)") + "</h3>" + html;
        "Acceso desde fuera de casa (certificado)</h3>" + html;
    });
  }

  // ------------------------------------------------ Fuentes de Biblioteca (Admin)
  function pintarBibliotecaFuentes() {
    var el = document.getElementById("admin-biblioteca-fuentes");
    if (!el) return;
    // Si el contenido es solo "Cargando…", construimos la UI completa
    if (el.innerHTML.trim() === '<p class="ayuda">Cargando…</p>') {
      el.innerHTML =
          '<h3>' +
          T("biblioteca.configTitulo",
            "Configurar las fuentes externas") + '</h3>' +
          '<p class="ayuda">' +
          T("biblioteca.configAyuda",
            "Pega en cada fila la dirección de la carpeta pública o del " +
            "manifiesto de tu fuente. Puedes añadir cuantas quieras. " +
            "SkateDS solo las lee para saber qué hay; no descarga la " +
            "música, y no guarda ninguna clave ni tu sesión de Google.") +
          '</p>' +
          '<div id="biblio-config-lista"></div>' +
          '<div class="editor-panel-fila">' +
            '<button type="button" id="biblio-config-anadir">' +
            T("biblioteca.anadirFuente", "Añadir fuente") + '</button>' +
            '<button type="button" id="biblio-config-guardar" class="primario">' +
            T("biblioteca.guardarConfig", "Guardar") + '</button>' +
          '</div>' +
          '<div id="biblio-config-estado" class="ayuda"></div>' +
          '<details class="biblio-config-ayuda"><summary>' +
          T("biblioteca.tiposQue",
            "¿Qué tipos de fuente puedo añadir?") + '</summary>' +
          '<p>' + T("biblioteca.tiposAyuda") + '</p>' +
          '<p>' + T("biblioteca.manifiestoComo") + '</p>' +
          '<pre>' + T("biblioteca.manifiestoEjemplo") + '</pre></details>';
    }
    // Cargar la configuración de fuentes antes de pintar
    var cargarConfigFn = typeof biblioCargarConfig === "function" ? biblioCargarConfig : (typeof window.biblioCargarConfig === "function" ? window.biblioCargarConfig : null);
    var pintarConfigFn = typeof biblioPintarConfig === "function" ? biblioPintarConfig : (typeof window.biblioPintarConfig === "function" ? window.biblioPintarConfig : null);
    var conectarHandlersFn = typeof biblioConectarHandlers === "function" ? biblioConectarHandlers : (typeof window.biblioConectarHandlers === "function" ? window.biblioConectarHandlers : null);
    
    if (typeof cargarConfigFn === "function") {
      cargarConfigFn().then(function () {
        if (typeof pintarConfigFn === "function") {
          pintarConfigFn();
        } else {
          el.innerHTML = '<p class="ayuda">' +
            T("admin.biblio.noDisponible",
              "Módulo de biblioteca no disponible.") + '</p>';
          return;
        }
        // Conectar event handlers después de pintar
        if (typeof conectarHandlersFn === "function") {
          conectarHandlersFn();
        }
      });
    } else if (typeof pintarConfigFn === "function") {
      pintarConfigFn();
      if (typeof conectarHandlersFn === "function") {
        conectarHandlersFn();
      }
    } else {
      el.innerHTML = '<p class="ayuda">' +
        T("admin.biblio.noDisponible",
          "Módulo de biblioteca no disponible.") + '</p>';
    }
  }
  // Expose pintarBibliotecaFuentes globally so it can be called from app.js
  window.pintarBibliotecaFuentes = pintarBibliotecaFuentes;

  /* ---------- Correo a los usuarios: novedades, avisos, reinicios ----------
     Los idiomas en los que se puede enviar. El servidor traduce las
     plantillas, el pie de baja y el saludo; desde aquí solo se elige uno. */
  var IDIOMAS_CORREO_LISTA = [
    ["es", "Castellano"],
    ["ca", "Català"],
    ["eu", "Euskara"],
    ["gl", "Galego"]
  ];

  /* Lo que pidió el administrador: un cuadro flotante desde el que escribir a
     los usuarios (a uno, a los elegidos o a todos, EN COPIA OCULTA para que
     nadie vea las direcciones de los demás), con los asuntos de siempre
     (novedades / caídas / reinicios) y también uno libre.

     Quién recibe cada correo lo decide el SERVIDOR (resuelve los nombres de
     usuarios.json a sus direcciones): desde el navegador no se puede colar
     ninguna dirección ajena. Las plantillas también salen del servidor
     (/api/admin/correo-plantillas), así el texto vive en un solo sitio. */
  function pintarCorreoMasivo() {
    var caja = document.getElementById("correo-caja");
    if (!caja) return;
    var boton = document.getElementById("btn-correo-abrir");
    if (boton) boton.onclick = abrirCorreoMasivo;
  }

  function cerrarCorreoMasivo() {
    var m = document.getElementById("admin-correo-modal");
    if (m && m.parentNode) m.parentNode.removeChild(m);
  }

  function abrirCorreoMasivo() {
    cerrarCorreoMasivo();
    /* Las plantillas se piden EN EL IDIOMA DE LA APLICACIÓN desde el
       principio. Antaño se pedían sin idioma, el servidor devolvía el
       español y había que cambiar el desplegable a mano para que se
       tradujeran: con la app en catalán, el cuadro se abría en español. */
    var idiomaApp = (window.MDS && MDS.i18n && MDS.i18n.actual) || "es";
    /* OJO: IDIOMAS_CORREO_LISTA guarda PAREJAS [código, nombre], así que hay
       que mirar el primer elemento de cada una. Con un indexOf directo sobre
       el código no encontraba nada y forzaba el español siempre. */
    var valeIdioma = IDIOMAS_CORREO_LISTA.some(function (par) {
      return par[0] === idiomaApp;
    });
    if (!valeIdioma) idiomaApp = "es";
    Promise.all([
      post("api/admin/usuarios", {}),
      post("api/admin/correo-plantillas", { idioma: idiomaApp })
    ]).then(function (res) {
      var jUsu = res[0] || {};
      var jPla = res[1] || {};
      if (!jPla.ok) {
        ponerAviso(T("comun.error", { e: jPla.error || "" },
          "Error: " + (jPla.error || "")), true);
        return;
      }
      var usuarios = (jUsu && jUsu.usuarios) || [];
      /* Solo se ofrecen los que tienen correo: a los demás no llega nada y
         ofrecerlos sería prometer algo que no pasa. Quien se ha dado de baja
         de los avisos SÍ aparece, pero marcado: el servidor lo va a dejar
         fuera igualmente, y si no se ve en la lista el administrador no
         entiende por qué el recuento no cuadra.

         Las cuentas de prueba por correo SIN VERIFICAR se quedan fuera: son
         registros temporales (alguien escribió un correo para pedir la
         prueba y no terminó), no cuentas, y el servidor tampoco las incluye.
         Ofrecerlas sería escribir a direcciones que no ha demostrado nadie. */
      var conCorreo = usuarios.filter(function (u) {
        if (!(u.email || "").trim()) return false;
        if ((u.estado || "activo") === "borrado") return false;
        if (u.origen === "prueba_correo" && !u.email_verificado) return false;
        return true;
      });
      var sinAvisos = conCorreo.filter(function (u) { return u.baja_correo; })
        .map(function (u) { return u.usuario; });
      var plantillas = jPla.plantillas || {};
      var remitente = jPla.remitente || "";
      /* Idioma de envío elegido: por defecto el de la interfaz, que es lo
         que el administrador espera ver escrito. */
      var idiomaActual = (function () {
        var a = (window.MDS && MDS.i18n && MDS.i18n.actual) || "es";
        return IDIOMAS_CORREO_LISTA.some(function (p) { return p[0] === a; })
          ? a : "es";
      })();
      if (!jPla.configurado) {
        ponerAviso(T("admin.correoSinSmtp",
          "SMTP no está configurado: configúralo en Admin → Correo antes de " +
          "enviar avisos."), true);
        return;
      }

      var velo = document.createElement("div");
      velo.id = "admin-correo-modal";
      velo.className = "modal-velo";
      velo.setAttribute("role", "dialog");
      velo.setAttribute("aria-modal", "true");
      velo.onclick = function (ev) { if (ev.target === velo) cerrarCorreoMasivo(); };

      var opcionesUsuario = conCorreo.map(function (u) {
        return '<option value="' + esc(u.usuario) + '">' +
               esc(u.usuario + " · " + (u.email || "") +
                   (u.baja_correo ? " · " +
                     T("admin.correoSinAvisos", "sin avisos (no llegará)") : "")) +
               '</option>';
      }).join("");

      var listaVarios = conCorreo.map(function (u) {
        return '<label class="correo-usuario"' +
               (u.baja_correo ? ' style="opacity:.55"' : "") + '>' +
               '<input type="checkbox" ' +
               'value="' + esc(u.usuario) + '"' +
               (u.baja_correo ? " disabled" : "") + '> ' +
               esc(u.usuario) + ' <span class="ayuda">' + esc(u.email || "") +
               (u.baja_correo
                 ? ' — ' + esc(T("admin.correoSinAvisos",
                    "sin avisos: pidió no recibirlos"))
                 : "") + '</span></label>';
      }).join("") ||
             '<p class="ayuda">' + esc(T("admin.correoSinUsuarios",
               "No hay usuarios con correo válido.")) + '</p>';

      var caja = document.createElement("div");
      caja.className = "modal-caja";
      /* El cuadro era de 680 px y el mensaje quedaba estrecho: para escribir
           un correo largo había que dar demasiado al scroll. 900 px en
           pantalla ancha, y en el móvil el 100 % de siempre. */
          caja.style.width = "min(1180px, 100%)";
      caja.innerHTML =
        '<div class="iu-cabecera">' +
          '<h3>' + esc(T("admin.correoModalTitulo", "Redactar aviso")) + '</h3>' +
          '<button type="button" class="iu-cerrar" id="correo-cerrar" ' +
            'aria-label="Cerrar" title="Cerrar">&#10005;</button>' +
        '</div>' +
        '<p class="ayuda">' +
          esc(T("admin.correoCCO",
            "Se envía EN COPIA OCULTA: ningún usuario ve las direcciones de " +
            "los demás. Los huecos entre corchetes se rellenan antes de " +
            "enviar; «[Nombre del usuario]» se cambia solo por el nombre del " +
            "destinatario (con varios, por «Hola»). ")) + '</p>' +
        '<div class="correo-fila">' +
          '<label class="correo-campo">' + esc(T("admin.correoDe", "De")) +
            ' <input type="text" value="' + esc(remitente) + '" readonly ' +
            'class="modal-campo"></label>' +
        '</div>' +
        '<div class="correo-fila">' +
          '<span class="correo-etiqueta">' + esc(T("admin.correoPara", "A quién")) + '</span>' +
          '<label><input type="radio" name="correo-para" value="todos" checked> ' +
            esc(T("admin.correoParaTodos", "Todos")) + '</label> ' +
          '<label><input type="radio" name="correo-para" value="varios"> ' +
            esc(T("admin.correoParaVarios", "Varios (elige)")) + '</label> ' +
          '<label><input type="radio" name="correo-para" value="uno"> ' +
            esc(T("admin.correoParaUno", "Uno")) + '</label>' +
        '</div>' +
        '<div class="correo-fila" id="correo-fila-uno" hidden>' +
          '<label class="correo-campo">' + esc(T("admin.correoElegir", "Usuario")) +
            ' <select id="correo-usuario" class="modal-campo">' + opcionesUsuario +
            '</select></label>' +
        '</div>' +
        '<div class="correo-fila" id="correo-fila-varios" hidden>' +
          '<div class="correo-lista">' + listaVarios + '</div>' +
        '</div>' +
        /* Idioma, tipo y horario en una retícula: con el cuadro a 900 px,
           uno debajo de otro dejaban media pantalla vacía. */
        '<div class="correo-fila-controles">' +
        '<div class="correo-fila">' +
          '<label class="correo-campo">' + esc(T("admin.correoIdioma", "Idioma del envío")) +
            ' <select id="correo-idioma" class="modal-campo">' +
              IDIOMAS_CORREO_LISTA.map(function (par) {
                return '<option value="' + par[0] + '"' +
                  (par[0] === idiomaActual ? " selected" : "") + ">" +
                  esc(par[1]) + "</option>";
              }).join("") + '</select> ' +
            '<span class="ayuda">' + esc(T("admin.correoIdiomaAyuda",
              "Idioma en el que se envía: las plantillas y el pie de baja se traducen.")) +
            '</span></label>' +
        '</div>' +
        '<div class="correo-fila">' +
          '<label class="correo-campo">' + esc(T("admin.correoTipo", "Tipo de mensaje")) +
            ' <select id="correo-tipo" class="modal-campo">' +
              '<option value="novedades">' + esc(T("admin.correoTipoNovedades", "Novedades")) + '</option>' +
              '<option value="errores">' + esc(T("admin.correoTipoErrores", "Errores o caídas de la app")) + '</option>' +
              '<option value="reinicios">' + esc(T("admin.correoTipoReinicios", "Reinicios programados")) + '</option>' +
              '<option value="libre">' + esc(T("admin.correoTipoLibre", "Texto libre")) + '</option>' +
            '</select></label>' +
        '</div>' +
        /* Horario del mantenimiento. Solo se ve cuando el tipo es «reinicios»:
           son los tres huecos que la plantilla lleva ([Hora inicio],
           [Hora fin], [Zona horaria]) y asi el administrador no tiene que
           escribirlos a mano dentro del texto. */
        '<div class="correo-fila" id="correo-fila-horas" hidden>' +
          '<label class="correo-campo">' + esc(T("admin.correoHoraInicio", "Hora inicio")) +
            ' <input type="time" id="correo-hora-inicio" class="modal-campo"></label> ' +
          '<label class="correo-campo">' + esc(T("admin.correoHoraFin", "Hora fin")) +
            ' <input type="time" id="correo-hora-fin" class="modal-campo"></label> ' +
          '<label class="correo-campo">' + esc(T("admin.correoZona", "Zona horaria")) +
            ' <input type="text" id="correo-zona" class="modal-campo" maxlength="40" ' +
            'value="' + esc(T("admin.correoZonaDefecto", "hora peninsular")) + '"></label>' +
        '</div>' +
        '</div>' +
        '<div class="correo-fila">' +
          '<label class="correo-campo">' + esc(T("admin.correoAsunto", "Asunto")) +
            ' <input type="text" id="correo-asunto" class="modal-campo" ' +
              'maxlength="120"></label>' +
        '</div>' +
        '<div class="correo-fila">' +
          '<label class="correo-campo">' + esc(T("admin.correoCuerpo", "Mensaje")) +
            ' <textarea id="correo-cuerpo" rows="20" class="modal-campo" ' +
              'style="width:100%;font:inherit;min-height:560px;line-height:1.6;resize:vertical"></textarea></label>' +
        '</div>' +
        '<div class="correo-fila" style="text-align:right">' +
          '<button type="button" class="mini" id="correo-previa">' +
            esc(T("admin.correoPrevia", "Vista previa")) + '</button> ' +
          '<button type="button" class="mini" id="correo-cancelar">' +
            esc(T("admin.correoCancelar", "Cancelar")) + '</button> ' +
          '<button type="button" class="primario" id="correo-enviar">' +
            esc(T("admin.correoEnviar", "Enviar")) + '</button>' +
        '</div>' +
        '<div class="modal-aviso" id="correo-aviso" role="note"></div>';
      velo.appendChild(caja);
      document.body.appendChild(velo);

      var aviso = function (texto, mal) {
        var el = document.getElementById("correo-aviso");
        if (el) el.innerHTML = texto
          ? '<p class="' + (mal ? "aviso" : "ok") + '">' + esc(texto) + '</p>'
          : "";
      };

      var filaHoras = document.getElementById("correo-fila-horas");

      /* Las novedades de la VERSIÓN, tal cual se han publicado, sin lo de
         administración. La plantilla lleva el hueco [Novedades de la versión]
         y se rellena aquí: así el administrador no tiene que copiar a mano lo
         que la app ya sabe, y el correo dice siempre lo que se ha desplegado
         de verdad. */
      var novedadesDeVersion = function (idioma, alTerminar) {
        /* /api/novedades es de SOLO LECTURA: se pide con GET. Con POST daba
           404 y el hueco se quedaba puesto en el correo.
           El idioma se pide con ?idioma= porque los textos salen en el idioma
           de la peticion: así las novedades vienen en el idioma del ENVÍO. */
        fetch("api/novedades?idioma=" + idioma, {cache: "no-store"})
          .then(function (r) { return r.json(); })
          .then(function (j) {
            j = j || {};
            /* Se usa la lista `novedades`, que es la pública y viene ya
               traducida al idioma pedido. (`versiones` viene sin los textos:
               son campos internos del editor de novedades.) */
            var vs = j.novedades || [];
            var lineas = [];
            vs.forEach(function (v) {
              if (v.solo_admin) return;              /* nada de administración */
              (v.puntos || []).forEach(function (pt) {
                if (!pt || pt.solo_admin) return;
                if (pt.texto) lineas.push("\u2022 " + pt.texto);
              });
            });
            alTerminar(lineas.join("\n") || "");
          }).catch(function () { alTerminar(""); });
      };

      var porTipo = function () {
        var t = document.getElementById("correo-tipo").value;
        var p = plantillas[t];
        document.getElementById("correo-asunto").value = p ? (p.asunto || "") : "";
        document.getElementById("correo-cuerpo").value = p ? (p.cuerpo || "") : "";
        /* El horario solo tiene sentido en los reinicios programados. */
        if (filaHoras) filaHoras.hidden = (t !== "reinicios");
        if (t !== "novedades") return;
        novedadesDeVersion(idiomaActual, function (texto) {
          var caja = document.getElementById("correo-cuerpo");
          if (!caja) return;
          /* Si no se ha podido leer, se pone una línea corta en el idioma del
             envío: mejor eso que dejar el hueco [Novedades de la versión]
             escrito en medio del correo. */
          if (!texto) {
            texto = "\u2022 " + (T("admin.correoNovedadesVacias",
              {l: idiomaActual}, "Novedades publicadas en la aplicación."));
          }
          caja.value = caja.value.replace("[Novedades de la versión]", texto);
        });
      };
      document.getElementById("correo-tipo").onchange = porTipo;
      porTipo();

      /* Cambiar el idioma del envío: las plantillas se piden otra vez ya
         traducidas y se rellenan, para que el administrador no tenga que
         traducir a mano lo que el servidor ya sabe decir. */
      var cambiarIdioma = function () {
        var sel = document.getElementById("correo-idioma");
        var id = sel ? sel.value : idiomaActual;
        sel.disabled = true;
        aviso(T("admin.correoCargandoIdioma", "Cargando las plantillas en ese idioma…"));
        post("api/admin/correo-plantillas", { idioma: id }).then(function (j2) {
          if (sel) sel.disabled = false;
          j2 = j2 || {};
          if (!j2.ok) {
            aviso(T("comun.error", { e: j2.error || "" },
              "Error: " + (j2.error || "")), true);
            return;
          }
          idiomaActual = id;
          plantillas = j2.plantillas || {};
          remitente = j2.remitente || remitente;
          porTipo();
          aviso("");
        }).catch(function () {
          if (sel) sel.disabled = false;
          aviso(T("common.errorRed", "Error de red."), true);
        });
      };
      var selIdioma = document.getElementById("correo-idioma");
      if (selIdioma) {
        selIdioma.value = idiomaActual;      /* marcado desde el principio */
        selIdioma.onchange = cambiarIdioma;
      }

      var porDestino = function () {
        var v = (velo.querySelector("input[name=correo-para]:checked") || {}).value || "todos";
        document.getElementById("correo-fila-uno").hidden = v !== "uno";
        document.getElementById("correo-fila-varios").hidden = v !== "varios";
      };
      Array.prototype.forEach.call(
        velo.querySelectorAll("input[name=correo-para]"),
        function (r) { r.onchange = porDestino; });

      document.getElementById("correo-cerrar").onclick = cerrarCorreoMasivo;
      document.getElementById("correo-cancelar").onclick = cerrarCorreoMasivo;
      var tecla = function (ev) {
        if (ev.key === "Escape") {
          cerrarCorreoMasivo();
          document.removeEventListener("keydown", tecla);
        }
      };
      document.addEventListener("keydown", tecla);

      /* ---------- Vista previa ----------
         Muestra el correo TAL COMO lo va a recibir el destinatario, sin
         enviar nada. El HTML lo construye el servidor (el mismo que en el
         envío), así que lo que se ve aquí es lo que sale. */
      document.getElementById("correo-previa").onclick = function () {
        var texto = document.getElementById("correo-cuerpo").value;
        if (!texto.trim()) {
          aviso(T("admin.correoFaltaCuerpo", "Escribe el mensaje."), true);
          return;
        }
        var boton = this;
        boton.disabled = true;
        aviso(T("admin.correoPreparandoPrevia", "Preparando la vista previa…"));
        var tipoSel = document.getElementById("correo-tipo").value;
        if (tipoSel === "reinicios") {
          texto = texto.split("[Hora inicio]").join(
                   (document.getElementById("correo-hora-inicio") || {}).value || "")
                       .split("[Hora fin]").join(
                   (document.getElementById("correo-hora-fin") || {}).value || "")
                       .split("[Zona horaria]").join(
                   (document.getElementById("correo-zona") || {}).value || "");
        }
        var titular = (plantillas[tipoSel] || {}).titular || "";
        var idiomaEnv = (document.getElementById("correo-idioma") || {}).value || idiomaActual;

        /* Se monta la previsualización EN EL CLIENTE. Antes se pedía al
           servidor, y si esa petición fallaba por lo que fuera el botón se
           quedaba deshabilitado y no se veía nada: el usuario pulsaba y no
           pasaba nada. Así la vista previa sale siempre, y si el servidor
           contesta se usa SU html, que es el del correo real. */
        var abrirPrevia = function (htmlServidor) {
          try {
            boton.disabled = false;
            aviso("");
            var velo = document.getElementById("correo-previa-velo");
            if (velo && velo.parentNode) velo.parentNode.removeChild(velo);
            velo = document.createElement("div");
            velo.className = "modal-velo";
            velo.id = "correo-previa-velo";
            velo.setAttribute("role", "dialog");
            velo.setAttribute("aria-modal", "true");
            var caja = document.createElement("div");
            caja.className = "modal-caja";
            caja.style.width = "min(760px, 100%)";
            var marco = document.createElement("iframe");
            marco.style.cssText = "width:100%;height:420px;border:0;background:#fff;"
              + "border-radius:8px";
            var html = htmlServidor || correoHtmlPrevia(titular, texto, idiomaEnv,
                                                        tipoSel);
            marco.setAttribute("srcdoc", html);
            /* Aviso DESTACADO (banner) antes del correo: el nombre y el
               enlace de baja son de ejemplo, y el enlace va SIN clicar para
               que nadie lo pruebe y confunda la vista previa con el envío
               real (Albert, 19/12/2026). */
            var pie = document.createElement("div");
            pie.style.cssText = "background:#fff8e1;border:1px solid #f0d264;"
              + "border-radius:8px;padding:10px 14px;margin:0 0 10px;"
              + "font-size:14px;color:#5c4a00;";
            pie.textContent = T("admin.correoPreviaNota",
              "VISTA PREVIA — Así lo verá el destinatario. El nombre y el "
              + "enlace de baja son de ejemplo: en el envío real cada "
              + "persona recibe el suyo.");
            var cerrar = document.createElement("button");
            cerrar.type = "button";
            cerrar.className = "primario";
            cerrar.textContent = T("common.cerrar", "Cerrar");
            var fuera = function () {
              if (velo.parentNode) velo.parentNode.removeChild(velo);
            };
            cerrar.onclick = fuera;
            caja.appendChild(pie);
            caja.appendChild(marco);
            cerrar.style.cssText = 'display:block;margin:12px auto 0;';
            caja.appendChild(cerrar);
            velo.appendChild(caja);
            velo.onclick = function (ev) { if (ev.target === velo) fuera(); };
            document.body.appendChild(velo);
          } catch (e) {
            boton.disabled = false;
            aviso(T("admin.correoPreviaFallo",
              { e: (e && e.message) || e },
              "No se pudo mostrar la vista previa: {e}"), true);
          }
        };

        post("api/admin/correo-previa", {
          titular: titular,
          asunto: document.getElementById("correo-asunto").value.trim(),
          texto: texto,
          idioma: idiomaEnv,
          tipo: tipoSel
        }).then(function (j) {
          j = j || {};
          if (j.ok && j.html) { abrirPrevia(j.html); return; }
          /* Si el servidor no da el HTML (error o versión sin la ruta), se
             muestra la versión de cliente: la vista previa NUNCA se queda en
             nada. */
          abrirPrevia(null);
        }).catch(function () { abrirPrevia(null); });
      };

      document.getElementById("correo-enviar").onclick = function () {
        var modo = (velo.querySelector("input[name=correo-para]:checked") || {}).value || "todos";
        var tipoSel = document.getElementById("correo-tipo").value;
        var texto = document.getElementById("correo-cuerpo").value;
        /* Los huecos del horario se resuelven aqui, con lo que el administrador
           ha escrito en los campos. Si los deja vacíos se avisa: un correo de
           mantenimiento que dice «de  a » no le sirve a nadie. */
        if (tipoSel === "reinicios") {
          var hi = (document.getElementById("correo-hora-inicio") || {}).value || "";
          var hf = (document.getElementById("correo-hora-fin") || {}).value || "";
          var zon = (document.getElementById("correo-zona") || {}).value || "";
          if (!hi || !hf) {
            aviso(T("admin.correoFaltanHoras",
              "Rellena la hora de inicio y la de fin del mantenimiento."), true);
            return;
          }
          texto = texto.split("[Hora inicio]").join(hi)
                       .split("[Hora fin]").join(hf)
                       .split("[Zona horaria]").join(zon || "");
        }
        var cuerpo = {
          modo: modo,
          idioma: (document.getElementById("correo-idioma") || {}).value || idiomaActual,
          asunto: document.getElementById("correo-asunto").value.trim(),
          cuerpo: texto,
          titular: (plantillas[tipoSel] || {}).titular || "",
          tipo: tipoSel
        };
        if (modo === "uno") {
          cuerpo.usuario = document.getElementById("correo-usuario").value;
        } else if (modo === "varios") {
          cuerpo.usuarios = Array.prototype.map.call(
            velo.querySelectorAll("#correo-fila-varios input:checked"),
            function (c) { return c.value; });
        }
        if (!cuerpo.asunto) {
          aviso(T("admin.correoFaltaAsunto", "Escribe el asunto."), true);
          return;
        }
        if (!cuerpo.cuerpo.trim()) {
          aviso(T("admin.correoFaltaCuerpo", "Escribe el mensaje."), true);
          return;
        }
        if (modo === "varios" && !(cuerpo.usuarios && cuerpo.usuarios.length)) {
          aviso(T("admin.correoFaltaDestino", "Marca al menos un usuario."), true);
          return;
        }
        if (modo === "uno" && !cuerpo.usuario) {
          aviso(T("admin.correoSinUsuarios", "No hay usuarios con correo válido."), true);
          return;
        }
        aviso(T("common.enviando", "Enviando…"));
        var b = document.getElementById("correo-enviar");
        if (b) b.disabled = true;
        post("api/admin/correo-masivo", cuerpo).then(function (j) {
          var b2 = document.getElementById("correo-enviar");
          if (b2) b2.disabled = false;
          j = j || {};
          if (!j.ok) {
            aviso(T("comun.error", { e: j.error || j.detalle || "" },
              "Error: " + (j.error || j.detalle || "")), true);
            return;
          }
          var texto = T("admin.correoEnviado",
            { n: j.enviados || 0 },
            "Enviado a {n} destinatario(s).");
          if (j.sin_correo && j.sin_correo.length) {
            texto += " " + T("admin.correoSinCorreo",
              { n: j.sin_correo.length, u: j.sin_correo.join(", ") },
              "{n} usuario(s) sin correo quedan fuera: {u}");
          }
          aviso(texto);
        }).catch(function (e) {
          var b3 = document.getElementById("correo-enviar");
          if (b3) b3.disabled = false;
          aviso(T("comun.error", { e: String(e) }, "Error: " + e), true);
        });
      };
    });
  }

  function pintarSMTP() {
    var el = document.getElementById("smtp-caja");
    if (!el) return;
    fetch("api/admin/smtp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) { el.innerHTML = '<p class="aviso">' + esc(j.error || "") + '</p>'; return; }
      if (j.configurado) {
        /* «Configurado» NO es «verificado» (D4): lo primero solo dice que hay
           un host guardado. Y el modo importa: con 587 hay que hablar
           STARTTLS y con 465 SSL, y equivocarse da un error que no dice nada
           de la contraseña. */
        var lineaEstado = j.verificado
          ? '<p class="ok">' + esc(T("admin.smtpVerificado",
              { f: j.verificado_en || "" },
              "SMTP verificado: hubo un envío real el {f}.")) + "</p>"
          : (j.verificado_error
              ? '<p class="aviso">' + esc(T("admin.smtpFallo",
                  { m: j.verificado_error },
                  "El último envío falló: {m}")) + "</p>"
              : '<p class="aviso">' + esc(T("admin.smtpSinVerificar",
                  "SMTP configurado, pero sin comprobar: nadie ha enviado un correo de prueba todavía.")) + "</p>");
        el.innerHTML =
          lineaEstado +
          '<p class="ayuda">' + T("admin.smtp.host", "Host") + ': ' +
          esc(j.host) + ' · ' + T("admin.smtp.puerto", "Puerto") + ' ' +
          esc(j.port) + ' · ' + T("admin.smtp.usuario", "Usuario") + ' ' +
          esc(j.user) + ' · ' +
          esc(T(j.modo === "ssl" ? "admin.smtpModoSsl" : "admin.smtpModoStarttls",
              j.modo === "ssl" ? "cifrado directo (SSL, puerto 465)"
                               : "STARTTLS (cifrado negociado, puerto 587)")) + '</p>' +
          '<label>' + T("admin.smtp.nuevoHost", "Nuevo host") +
          ' <input type="text" id="smtp-host" value="' +
          esc(j.host) + '"></label>' +
          '<label>' + T("admin.smtp.puerto", "Puerto") +
          ' <input type="number" id="smtp-port" value="' +
          esc(j.port) + '"></label>' +
          '<label>' + T("admin.smtp.usuario", "Usuario") +
          ' <input type="text" id="smtp-user" value="' +
          esc(j.user) + '"></label>' +
          '<label>' + T("admin.smtp.pass", "Contraseña de aplicación") +
          ' <input type="password" id="smtp-pass" ' +
          'placeholder="••••"></label>' +
          '<label>' + T("admin.smtp.remitente", "Remitente (From)") +
          ' <input type="text" id="smtp-from" value="' +
          esc(j.from || "") + '"></label>' +
          '<label>' + esc(T("admin.smtpModo", "Modo de cifrado")) + ' <select id="smtp-modo">' +
          '<option value="starttls"' + (j.modo === "starttls" ? " selected" : "") + '>' +
          esc(T("admin.smtpModoStarttls", "STARTTLS (puerto 587, Gmail y la mayoría)")) + '</option>' +
          '<option value="ssl"' + (j.modo === "ssl" ? " selected" : "") + '>' +
          esc(T("admin.smtpModoSsl", "SSL directo (puerto 465)")) + '</option>' +
          '</select></label>' +
          '<button id="btn-smtp-guardar" class="mini">' +
          T("admin.smtp.btnGuardar", "Guardar SMTP") + '</button> ' +
          '<button id="btn-smtp-test" class="mini">' +
          T("admin.smtp.btnProbar", "Enviar email de prueba") +
          '</button>';
      } else {
        el.innerHTML =
          '<p class="ayuda">' + T("admin.smtp.sinConfigurar",
          "Sin configurar. Para Gmail usa una contraseña de aplicación " +
          "(Ajustes Google → Seguridad → Verificación en 2 pasos → " +
          "Contraseñas de aplicación).") + '</p>' +
          '<label>' + T("admin.smtp.host", "Host") +
          ' <input type="text" id="smtp-host" ' +
          'placeholder="smtp.gmail.com"></label>' +
          '<label>' + T("admin.smtp.puerto", "Puerto") +
          ' <input type="number" id="smtp-port" value="587"></label>' +
          '<label>' + esc(T("admin.smtpModo", "Modo de cifrado")) + ' <select id="smtp-modo">' +
          '<option value="starttls" selected>' +
          esc(T("admin.smtpModoStarttls", "STARTTLS (puerto 587, Gmail y la mayoría)")) + '</option>' +
          '<option value="ssl">' + esc(T("admin.smtpModoSsl", "SSL directo (puerto 465)")) + '</option>' +
          '</select></label>' +
          '<label>' + T("admin.smtp.usuarioGmail", "Usuario (tu Gmail)") +
          ' <input type="text" id="smtp-user" ' +
          'placeholder="tucorreo@gmail.com"></label>' +
          '<label>' + T("admin.smtp.pass", "Contraseña de aplicación") +
          ' <input type="password" id="smtp-pass"></label>' +
          '<label>' + T("admin.smtp.remitente", "Remitente (From)") +
          ' <input type="text" id="smtp-from" ' +
          'placeholder="tucorreo@gmail.com"></label>' +
          '<button id="btn-smtp-guardar" class="mini">' +
          T("admin.smtp.btnGuardar", "Guardar SMTP") + '</button>';
      }
      var g = document.getElementById("btn-smtp-guardar");
      if (g) g.onclick = function () {
        var pass = document.getElementById("smtp-pass").value;
        if (!pass) {
          ponerAviso(T("admin.smtpFaltaPass",
            "Escribe la contraseña de aplicación."), true);
          return;
        }
        fetch("api/admin/smtp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "POST" },
          body: JSON.stringify({
            host: document.getElementById("smtp-host").value.trim(),
            port: document.getElementById("smtp-port").value,
            user: document.getElementById("smtp-user").value.trim(),
            password: pass,
            from: document.getElementById("smtp-from").value.trim(),
            modo: (document.getElementById("smtp-modo") || {}).value || ""
          })
        }).then(function (r) { return r.json(); }).then(function (j) {
          ponerAviso(j.ok
            ? T("admin.smtpGuardado", "SMTP guardado.")
            : T("comun.error", { e: j.error || "" },
                "Error: " + (j.error || "")), !j.ok);
          pintarSMTP();
        });
      };
      var t = document.getElementById("btn-smtp-test");
      if (t) t.onclick = function () {
        t.disabled = true;
        fetch("api/admin/smtp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Metodo": "PUT" },
          body: "{}"
        }).then(function (r) { return r.json(); }).then(function (j) {
          t.disabled = false;
          ponerAviso(j.ok
            ? T("admin.smtpPruebaOk", { d: j.destino || "" },
                "Email de prueba enviado a " + (j.destino || ""))
            : T("admin.smtpPruebaErr", { e: j.error || "" },
                "Falló: " + (j.error || "")), !j.ok);
        });
      };
    });
  }

  MDS.roles = {
    init: init,
    estado: estado,
    esAdmin: esAdmin,
    rol: rol,
    ia: ia,
    dispositivo: dispositivo,
    pintarBanner: pintarBanner,
    avisoFree: avisoFree,
    pintarAdmin: pintarAdmin,
    refrescarAdmin: refrescarAdmin,
    activarPro: activarPro
  };
})();
