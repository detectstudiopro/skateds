/* MusicDetectStudio — Secciones musicales.
 *
 * Una sección es un tramo con nombre y color: «Intro», «Estribillo», «Puente».
 * Suena a poco. No lo es, por dos razones.
 *
 * ---------------------------------------------------------------------------
 * POR QUÉ UNA SECCIÓN ES MÁS QUE UN MARCADOR
 * ---------------------------------------------------------------------------
 *
 * Un marcador es un INSTANTE. Una sección es un INTERVALO, y un intervalo se
 * puede:
 *
 *   · partir por la mitad (dos secciones de una) sin romper nada
 *   · encoger o alargar arrastrando un borde, sin que el otro se mueva
 *   · comparar con otra versión, para ver qué se ha cambiado
 *
 * Eso obliga a una regla que no es evidente: la posición de cada sección se
 * guarda ABSOLUTA, no como «la siguiente empieza 8 s después». Si se guardara
 * relativa, al mover una sección se moverían todas las de detrás, que es
 * exactamente el comportamiento que hace inservible este tipo de lista.
 *
 * ---------------------------------------------------------------------------
 * TIPOS
 * ---------------------------------------------------------------------------
 *
 * Los diez tipos del enunciado están, con su color por defecto. También hay
 * uno más, «Personalizado», porque con nueve tipos fijos hay musically música
 * que no es ninguna de las nueve y no tiene dónde meterse. Ese no lleva color
 * forzado: cada sección personalizada elige el suyo.
 *
 * ---------------------------------------------------------------------------
 * LO QUE NO HACE
 * ---------------------------------------------------------------------------
 *
 * No detecta secciones. Lo hace una persona, a mano, marcando dónde empieza
 * el estribillo porque lo ha oído. Detectar secciones automáticamente es
 * otro problema, y con música real sin probar sería inventar: se puede hacer
 * que el código lo intente, pero no se puede decir que funcione. Aquí no se
 * finge: solo se pinta y se guarda lo que la persona marque.
 */
"use strict";

(function (raiz) {

  /* Los textos que ve una persona salen por T() cuando hay i18n; en Node (las
   * pruebas) no la hay y se devuelve el texto en español, que es lo estable. */
  function txt(codigo, clave, reserva, vars) {
    try {
      if (typeof T === "function") return T(clave, vars, reserva);
    } catch (e) { /* sin i18n: la reserva */ }
    return reserva;
  }
  "use strict";

  var TIPOS = {
    intro:          { nombre: "Intro",          color: "#56ccf2" },
    verso:          { nombre: "Verso",          color: "#9b51e0" },
    "pre-estribillo": { nombre: "Pre-estribillo", color: "#f2c94c" },
    estribillo:     { nombre: "Estribillo",     color: "#eb5757" },
    puente:         { nombre: "Puente",         color: "#27ae60" },
    breakdown:      { nombre: "Breakdown",      color: "#8e8e93" },
    instrumental:   { nombre: "Instrumental",   color: "#2d9cdb" },
    climax:         { nombre: "Clímax",         color: "#ff7a45" },
    final:          { nombre: "Final",          color: "#333f5c" },
    personalizado:  { nombre: "Personalizado",  color: null }
  };

  var COLOR_POR_DEFECTO = "#8a94a6";
  var MIN_LATIDO = 0.25;   /* por debajo de un cuarto de segundo no es una sección */

  function n(v, d) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (d === undefined ? 0 : d);
  }

  function redondear(x, d) {
    var f = Math.pow(10, d === undefined ? 3 : d);
    return Math.round(x * f) / f;
  }

  function id() {
    return "s" + Math.random().toString(36).slice(2, 9);
  }

  /* ------------------------------------------------------------------
   * Crear
   * ---------------------------------------------------------------- */
  function crear(datos, duracionTotal) {
    var d = datos || {};
    var tipo = TIPOS[d.tipo] ? d.tipo : "personalizado";
    var ini = n(d.ini, 0);
    var fin = n(d.fin, ini);
    var s = {
      id: d.id || id(),
      tipo: tipo,
      nombre: (d.nombre || TIPOS[tipo].nombre || "Sección").toString().slice(0, 80),
      ini: redondear(Math.min(ini, fin)),
      fin: redondear(Math.max(ini, fin)),
      color: d.color || TIPOS[tipo].color || COLOR_POR_DEFECTO,
      nota: (d.nota || "").toString().slice(0, 500)
    };
    var p = validar(s, duracionTotal);
    if (p.length) return { ok: false, motivo: p.join(" ") };
    return { ok: true, seccion: s };
  }

  function validar(s, duracionTotal) {
    var p = [];
    if (!s || typeof s !== "object") return [txt("SEC_NO_ES", "seccion.noEsSeccion", "no es una sección")];
    if (s.ini < 0) p.push(txt("SEC_INICIO", "seccion.inicioNegativo", "el inicio no puede ser negativo"));
    if (s.fin - s.ini < MIN_LATIDO) {
      p.push(txt("SEC_CORTA", "seccion.demasiadoCorta",
             T("seccion.unaSeccion", "una sección de ") + redondear(s.fin - s.ini, 2) +
             T("seccion.demasiadoCorta", " s es demasiado corta para llamarse sección"),
             { duracion: redondear(s.fin - s.ini, 2) }));
    }
    if (duracionTotal > 0 && s.fin > duracionTotal + 0.05) {
      p.push(txt("SEC_FUERA", "seccion.fueraAudio",
             T("seccion.llegaAlSegundo", "la sección llega al segundo ") + s.fin + " y el audio dura " +
             redondear(duracionTotal, 2), { fin: s.fin, duracion: redondear(duracionTotal, 2) }));
    }
    if (!TIPOS[s.tipo]) p.push(txt("SEC_TIPO", "comun.tipoDesconocido", "tipo desconocido: " + s.tipo, { tipo: s.tipo }));
    return p;
  }

  /* ------------------------------------------------------------------
   * Mover y redimensionar
   *
   * Los tres casos van separados porque se usan por separado y fallan de
   * forma distinta: mover arrastrando el cuerpo, alargar por un borde, y
   * partir en dos.
   *
   * ---------------------------------------------------------------- */

  function mover(s, ini, fin, duracionTotal) {
    var largo = s.fin - s.ini;
    var nuevoIni = n(ini, s.ini);
    var g = Object.assign({}, s, { ini: redondear(nuevoIni), fin: redondear(nuevoIni + largo) });
    var p = validar(g, duracionTotal);
    if (p.length) return { ok: false, motivo: p.join(" ") };
    g.id = s.id; g.tipo = s.tipo; g.nombre = s.nombre;
    g.color = s.color; g.nota = s.nota;
    return { ok: true, seccion: g };
  }

  function borde(s, cual, valor, duracionTotal) {
    /* `cual` es "ini" o "fin". Al mover un borde solo se mueve ese borde:
     * la sección se estira, y no se desplaza entera. */
    var g = Object.assign({}, s);
    g[cual] = redondear(n(valor, s[cual]));
    if (cual === "ini" && g.ini > g.fin) g.ini = g.fin;
    if (cual === "fin" && g.fin < g.ini) g.fin = g.ini;
    var p = validar(g, duracionTotal);
    if (p.length) return { ok: false, motivo: p.join(" ") };
    return { ok: true, seccion: g };
  }

  function partir(s, t) {
    /* Partir por la mitad. Las dos mitades heredan tipo y color, y la
     * segunda se llama «(2)» para que se distinga al vistazo. Es lo único
     * razonable: adivinar que la segunda parte es otro tipo sería
     * inventarlo. */
    if (t <= s.ini + MIN_LATIDO || t >= s.fin - MIN_LATIDO) {
      return { ok: false, motivo: txt("SEC_PARTIR", "seccion.partirFuera", "Para partir por la mitad hay que caer dentro de la sección.") };
    }
    var a = Object.assign({}, s, { id: id(), fin: redondear(t) });
    var b = Object.assign({}, s, { id: id(), ini: redondear(t),
                                   nombre: s.nombre + " (2)" });
    return { ok: true, secciones: [a, b] };
  }

  function renombrar(s, nombre) {
    return { ok: true, seccion: Object.assign({}, s, {
      nombre: (nombre || "").toString().slice(0, 80) }) };
  }

  function cambiarColor(s, color) {
    return { ok: true, seccion: Object.assign({}, s, {
      color: (color || "").toString().slice(0, 20) }) };
  }

  function cambiarTipo(s, tipo) {
    if (!TIPOS[tipo]) {
      return { ok: false, motivo: txt("SEC_TIPO_DESC", "seccion.tipoDesconocido", "Tipo desconocido: " + tipo, { tipo: tipo }) };
    }
    /* Al cambiar de tipo se lleva su color, salvo que la sección era
     * personalizada, que es donde el color es elección propia y no se toca. */
    var g = Object.assign({}, s, { tipo: tipo });
    if (TIPOS[tipo].color && s.tipo !== "personalizado") g.color = TIPOS[tipo].color;
    if (!TIPOS[tipo].color) g.nombre = s.nombre;
    return { ok: true, seccion: g };
  }

  /* ------------------------------------------------------------------
   * La lista
   * ---------------------------------------------------------------- */

  function lista(proy) {
    if (!proy) return { v: 1, secciones: [] };
    var secs = proy.secciones || proy.musica_secciones || [];
    return { v: 1, secciones: secs };
  }

  function anadir(ls, s) {
    if (!ls || !Array.isArray(ls.secciones)) {
      return { ok: false, motivo: txt("SEC_LISTA", "seccion.listaInvalida", "La lista de secciones no es válida.") };
    }
    if (!s || !s.id) return { ok: false, motivo: txt("SEC_SIN_ID", "seccion.sinId", "La sección no tiene identificador.") };
    ls.secciones.push(s);
    ls.secciones.sort(function (a, b) { return a.ini - b.ini; });
    return { ok: true, total: ls.secciones.length };
  }

  function quitar(ls, idSeccion) {
    if (!ls || !Array.isArray(ls.secciones)) return false;
    var antes = ls.secciones.length;
    ls.secciones = ls.secciones.filter(function (s) { return s.id !== idSeccion; });
    return ls.secciones.length !== antes;
  }

  function reemplazar(ls, s) {
    if (!ls || !Array.isArray(ls.secciones)) return false;
    for (var i = 0; i < ls.secciones.length; i++) {
      if (ls.secciones[i].id === s.id) {
        ls.secciones[i] = s;
        ls.secciones.sort(function (a, b) { return a.ini - b.ini; });
        return true;
      }
    }
    return false;
  }

  /* ------------------------------------------------------------------
   * Consultas
   * ---------------------------------------------------------------- */

  function en(ls, t) {
    if (!ls || !Array.isArray(ls.secciones)) return null;
    for (var i = 0; i < ls.secciones.length; i++) {
      if (t >= ls.secciones[i].ini && t < ls.secciones[i].fin) return ls.secciones[i];
    }
    return null;
  }

  function porRango(ls, desde, hasta) {
    if (!ls || !Array.isArray(ls.secciones)) return [];
    return ls.secciones.filter(function (s) {
      return s.ini < hasta && s.fin > desde;
    });
  }

  /* Los huecos: lo que queda sin nombrar. Un montaje con las secciones
   * marcadas deja huecos, y verlos es la mitad de lo que ayuda a decidir si
   * falta marcar algo. */
  function huecos(ls, duracionTotal) {
    if (!ls || !Array.isArray(ls.secciones) || !(duracionTotal > 0)) return [];
    var out = [], t = 0;
    var orden = ls.secciones.slice().sort(function (a, b) { return a.ini - b.ini; });
    orden.forEach(function (s) {
      if (s.ini > t + 0.05) out.push({ ini: redondear(t), fin: redondear(s.ini) });
      t = Math.max(t, s.fin);
    });
    if (t < duracionTotal - 0.05) out.push({ ini: redondear(t), fin: redondear(duracionTotal) });
    return out;
  }

  /* ------------------------------------------------------------------
   * Serialización
   * ---------------------------------------------------------------- */
  function serializar(ls) {
    return {
      v: ls.v,
      secciones: ls.secciones.map(function (s) {
        return { id: s.id, tipo: s.tipo, nombre: s.nombre, ini: s.ini,
                 fin: s.fin, color: s.color, nota: s.nota };
      })
    };
  }

  function deserializar(d) {
    if (!d || !Array.isArray(d.secciones)) return lista();
    var out = [];
    d.secciones.forEach(function (s) {
      if (!s) return;
      var r = crear({
        id: s.id, tipo: s.tipo, nombre: s.nombre,
        ini: s.ini, fin: s.fin, color: s.color, nota: s.nota
      });
      if (r.ok) out.push(r.seccion);
    });
    return { v: d.v || 1, secciones: out.sort(function (a, b) { return a.ini - b.ini; }) };
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.secciones = {
    TIPOS: TIPOS,
    COLOR_POR_DEFECTO: COLOR_POR_DEFECTO,
    MIN_LATIDO: MIN_LATIDO,
    crear: crear,
    validar: validar,
    mover: mover,
    borde: borde,
    partir: partir,
    renombrar: renombrar,
    cambiarColor: cambiarColor,
    cambiarTipo: cambiarTipo,
    lista: lista,
    anadir: anadir,
    quitar: quitar,
    reemplazar: reemplazar,
    en: en,
    porRango: porRango,
    huecos: huecos,
    serializar: serializar,
    deserializar: deserializar
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.secciones;
  }
})(typeof window !== "undefined" ? window : this);