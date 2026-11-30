/* MusicDetectStudio — Cirugía musical NO DESTRUCTIVA de la composición (J5).
 *
 * ===========================================================================
 * LA IDEA, EN UNA FRASE
 * ===========================================================================
 *
 * El montaje de un TEMA ya es no destructivo (montaje.js, B8): cortar,
 * eliminar, duplicar… nunca tocan el MP3. Pero la COMPOSICIÓN — qué
 * temas, en qué orden y con qué recortes de cada uno (`composicion.js`)
 * — se editaba de forma DESTRUCTIVA: `eliminar` y `recortar` mutan el
 * array, y en la app un «Quitar este fragmento» hacía `splice` directo
 * (js/app.js). Un clic equivocado destruía el montaje anterior sin
 * deshacer posible: solo se recuperaba si el usuario había guardado
 * antes.
 *
 * Esto es la misma disciplina de B7/B8, llevada a la composición:
 *
 *   · NINGUNA operación toca el objeto que recibe. Cada una devuelve
 *     `{comp, paso}` con la composición NUEVA. El original sigue
 *     intacto, en el proyecto, sin guardarlo antes.
 *   · Cada operación devuelve un `paso` CON FORMA DE ENTRADA DE
 *     MEMORIA (F13): {accion, detalle, motivo, contexto}. Registrarlo
 *     con `MDS.memoria.registrar()` deja escrito QUÉ se probó y POR
 *     QUÉ — la memoria del proyecto es la otra mitad de «no
 *     destructivo»: no se pierde la intención, aunque se deshaga.
 *   · `sesion()` + `aplicar/desfacer/rehacer` = el deshacer/rehacer
 *     (B7) para la composición: una lista de estados y un cursor.
 *     Deshacer es restar uno al cursor, no reconstruir nada.
 *   · `versionar()` = la versión con nombre (B8): un punto del que
 *     no se vuelve nunca por accidente.
 *
 * ===========================================================================
 * SE NIEGA Y EXPLICA (no corrige en silencio)
 * ===========================================================================
 *
 * composicion.js recorta haciendo `Math.max` por las buenas: un recorte
 * imposible se convence en silencio. Aquí NO: un índice que no existe,
 * un recorte fuera del tema o un punto de división en el borde LANZAN
 * con el motivo. El motor de la app decide entonces qué le cuenta al
 * usuario; el motor no adivina.
 *
 * ===========================================================================
 * DEPENDE DE composicion.js (a propósito)
 * ===========================================================================
 *
 * `duracion()` y `offsets()` se DELEGAN a `MDS.motores.composicion`:
 * la regla de solape de los fundidos existe UNA vez en el proyecto
 * (la lección de J16: dos motores que discrepan es peor que uno).
 * Por eso hay que cargar composicion.js antes de USAR este motor
 * (en la app ya lo está; en node, igual).
 *
 *   node herramientas/cirugia_prueba.js
 */
(function (raiz) {
  "use strict";

  var EPS = 0.0005;   // igual que montaje.js: un borde NO es «dentro»

  function n(v, d) {
    var x = typeof v === "number" ? v : parseFloat(v);
    return isFinite(x) ? x : (d === undefined ? 0 : d);
  }

  function s(x) {   // para escribir segundos en los pasos
    return String(Math.round(n(x) * 10) / 10);
  }

  function id() {
    return "c" + Date.now().toString(36) +
           Math.random().toString(36).slice(2, 7);
  }

  function clonarFrag(f) {
    var c = {}, k;
    for (k in f) {
      if (f.hasOwnProperty(k)) c[k] = f[k];
    }
    return c;
  }

  function clonar(comp) {
    return {
      fragmentos: ((comp && comp.fragmentos) || []).map(clonarFrag)
    };
  }

  function nombreDe(f) {
    return "«" + (f.temaNombre || f.temaId || "sin tema") + "»";
  }

  /* El `paso` es una entrada de memoria (F13) lista para registrar:
   * qué se probó y, si lo dice el operador, por qué. */
  function paso(op, detalle, motivo) {
    return {
      accion: "prueba",
      detalle: "cirugía " + op + ": " + detalle,
      motivo: (motivo === null || motivo === undefined)
        ? "" : String(motivo).replace(/\s+/g, " ").trim(),
      contexto: T("cir.titulo", "cirugía")
    };
  }

  function frag(comp, i) {
    var f = comp.fragmentos[i];
    if (!f) {
      throw new Error("No hay fragmento en la posición " + i +
                      " (el montaje tiene " + comp.fragmentos.length + ")");
    }
    return f;
  }

  /* ————— QUITAR ———————————————— */

  function quitar(comp, datos) {
    var i = Math.round(n(datos && datos.indice, -1));
    var f = frag(comp, i);
    var salida = clonar(comp);
    salida.fragmentos.splice(i, 1);
    return {
      comp: salida,
      paso: paso("quitar",
        nombreDe(f) + T("cir.quitarPos", {e: i}, " de la posición {e}") +
        " (" + s(f.inicio) + "–" + s(f.fin) + " s)",
        datos && datos.motivo)
    };
  }

  /* ————— RECORTAR ———————————————— */

  function recortar(comp, datos) {
    var i = Math.round(n(datos && datos.indice, -1));
    var f = frag(comp, i);
    var inicio = n(datos && datos.inicio, NaN);
    var fin = n(datos && datos.fin, NaN);
    if (!isFinite(inicio) || !isFinite(fin)) {
      throw new Error(T("cir.faltanPuntos", "Faltan los dos puntos del recorte (inicio y fin)"));
    }
    if (inicio < 0) {
      throw new Error(T("cir.antesDeCero", "El recorte no puede empezar antes del segundo 0"));
    }
    if (!(fin > inicio + 0.05)) {
      throw new Error("El recorte debe medir algo más de 0,05 s " +
                      "(" + s(inicio) + "–" + s(fin) + ")");
    }
    var fuente = f.duracion_tema_fuente;
    if (fuente !== null && fuente !== undefined && isFinite(fuente) &&
        fin > fuente + 0.05) {
      throw new Error("El recorte sale del tema: «" +
        (f.temaNombre || f.temaId) + "» dura " + s(fuente) + " s");
    }
    var salida = clonar(comp);
    var g = salida.fragmentos[i];
    g.inicio = Math.round(inicio * 1000) / 1000;
    g.fin = Math.round(fin * 1000) / 1000;
    return {
      comp: salida,
      paso: paso("recortar",
        nombreDe(f) + " de " + s(f.inicio) + "–" + s(f.fin) +
        " s a " + s(g.inicio) + "–" + s(g.fin) + " s",
        datos && datos.motivo)
    };
  }

  /* ————— MOVER (a posición ABSOLUTA; composicion.mover es relativa) — */

  function mover(comp, datos) {
    var desde = Math.round(n(datos && datos.desde, -1));
    var destino = Math.round(n(datos && datos.destino, -1));
    var f = frag(comp, desde);
    if (destino < 0 || destino > comp.fragmentos.length - 1) {
      throw new Error("Posición de destino imposible: " + destino +
                      " (el montaje tiene " + comp.fragmentos.length + ")");
    }
    var salida = clonar(comp);
    var g = salida.fragmentos.splice(desde, 1)[0];
    salida.fragmentos.splice(destino, 0, g);
    return {
      comp: salida,
      paso: paso("mover",
        nombreDe(f) + " de la posición " + desde + " a la " + destino,
        datos && datos.motivo)
    };
  }

  /* ————— DIVIDIR (un fragmento en DOS, por un tiempo local) ———————— */

  /* Los fundidos de los bordes INTERIORES se ponen a 0 a propósito:
   * en el padre esa zona sonaba a volumen pleno (el fundido del padre
   * vive en sus extremos). Con los exteriores intactos y los interiores
   * a 0, dividir y volver a unir es la identidad — igual que en
   * montaje.js.opDividir. */
  function dividir(comp, datos) {
    var i = Math.round(n(datos && datos.indice, -1));
    var f = frag(comp, i);
    var en = n(datos && datos.en, NaN);
    if (!isFinite(en)) {
      throw new Error(T("cir.faltaDivision", "Falta el punto donde dividir"));
    }
    if (!(en > f.inicio + EPS && en < f.fin - EPS)) {
      throw new Error("El punto de división tiene que caer DENTRO del " +
                      "fragmento (" + s(f.inicio) + "–" + s(f.fin) +
                      " s): ni en un borde (ahí ya son dos) ni fuera " +
                      "(ahí no hay nada)");
    }
    var salida = clonar(comp);
    var a = salida.fragmentos[i];
    var b = clonarFrag(a);
    var corte = Math.round(en * 1000) / 1000;
    a.fin = corte;
    a.fade_out = 0;
    a.transicion = "corte";
    b.inicio = corte;
    b.fade_in = 0;
    b.transicion = "corte";
    salida.fragmentos.splice(i + 1, 0, b);
    return {
      comp: salida,
      paso: paso("dividir",
        nombreDe(f) + " por el segundo " + s(corte) + " → dos " +
        "fragmentos (" + s(a.inicio) + "–" + s(a.fin) + " y " +
        s(b.inicio) + "–" + s(b.fin) + ")",
        datos && datos.motivo)
    };
  }

  /* ————— UNIR (la inversa de dividir: solo contiguos del mismo tema) — */

  function unir(comp, datos) {
    var i = Math.round(n(datos && datos.indice, -1));
    var a = frag(comp, i);
    var b = comp.fragmentos[i + 1];
    if (!b) {
      throw new Error(T("cir.noDosSeguidos", "No hay dos fragmentos seguidos que unir"));
    }
    if (a.temaId !== b.temaId) {
      throw new Error("Son de temas distintos (" + nombreDe(a) +
                      " y " + nombreDe(b) + "): unirlos inventaría " +
                      "audio que no existe");
    }
    if (Math.abs(a.fin - b.inicio) > 0.02) {
      throw new Error("Hay un hueco de " + s(b.inicio - a.fin) +
                      " s entre medias en el original: unirlos haría " +
                      "desaparecer ese audio (o sobra, o sobra el hueco)");
    }
    var salida = clonar(comp);
    var ga = salida.fragmentos[i];
    var gb = salida.fragmentos[i + 1];
    ga.fin = gb.fin;
    ga.fade_out = gb.fade_out;   // el borde EXTERIOR derecho es el de b
    /* fade_in ya es el de a; los interiores estaban a 0 si vienen
     * de dividir, que es el caso real. */
    salida.fragmentos.splice(i + 1, 1);
    return {
      comp: salida,
      paso: paso("unir",
        nombreDe(a) + " (" + s(a.inicio) + "–" + s(a.fin) + " y " +
        s(b.inicio) + "–" + s(b.fin) + ") en uno de " +
        s(ga.inicio) + "–" + s(ga.fin) + " s",
        datos && datos.motivo)
    };
  }

  /* ————— CORTAR (eliminar un RANGO dentro de un fragmento) ———————— */

  function cortar(comp, datos) {
    var i = Math.round(n(datos && datos.indice, -1));
    var f = frag(comp, i);
    var desde = n(datos && datos.desde, NaN);
    var hasta = n(datos && datos.hasta, NaN);
    if (!isFinite(desde) || !isFinite(hasta)) {
      throw new Error(T("cir.faltanCorte", "Faltan los dos puntos del corte (desde y hasta)"));
    }
    if (!(hasta > desde)) {
      throw new Error(T("cir.ordenCorte", "El corte debe ser de un segundo menor a uno mayor"));
    }
    if (desde < f.inicio - EPS || hasta > f.fin + EPS) {
      throw new Error(T("cir.saleFragmento", "El corte sale del fragmento (") +
                      s(f.inicio) + "–" + s(f.fin) + " s)");
    }
    var salida = clonar(comp);
    var g = salida.fragmentos[i];
    var trozos = [];
    if (desde > g.inicio + EPS) {
      var antes = clonarFrag(g);
      antes.fin = Math.round(desde * 1000) / 1000;
      antes.fade_out = 0;
      antes.transicion = "corte";
      trozos.push(antes);
    }
    if (hasta < g.fin - EPS) {
      var despues = clonarFrag(g);
      despues.inicio = Math.round(hasta * 1000) / 1000;
      despues.fade_in = 0;
      despues.transicion = "corte";
      trozos.push(despues);
    }
    var args = [i, 1].concat(trozos);
    salida.fragmentos.splice.apply(salida.fragmentos, args);
    var detalle = nombreDe(f) + " de " + s(desde) + " a " + s(hasta) +
                  " s (" + (trozos.length === 0
                    ? "el corte se lo llevó entero"
                    : "quedan " + trozos.length + " trozo" +
                      (trozos.length === 1 ? "" : "s")) + ")";
    return { comp: salida, paso: paso("cortar", detalle, datos && datos.motivo) };
  }

  /* ————— FUNDIDOS (como composicion.aplicarFades, pero puro) ———————— */

  function fundidos(comp, datos) {
    var seg = n(datos && datos.segundos, 0.6);
    if (!(seg > 0)) {
      throw new Error("Los fundidos tienen que durar algo (segundos)");
    }
    var salida = clonar(comp);
    salida.fragmentos.forEach(function (f, i) {
      var d = Math.max(0, f.fin - f.inicio);
      f.fade_in = i === 0 ? 0 : Math.min(seg, d / 3);
      f.fade_out = i === salida.fragmentos.length - 1
        ? 0 : Math.min(seg, d / 3);
      f.transicion = i > 0 ? "fundido" : "corte";
    });
    var uniones = Math.max(0, salida.fragmentos.length - 1);
    return {
      comp: salida,
      paso: paso("fundidos",
        "de " + s(seg) + " s en " + uniones +
        (uniones === 1 ? " unión" : " uniones"),
        datos && datos.motivo)
    };
  }

  /* ————— SESIÓN: deshacer/rehacer (B7) sobre la composición ———————— */

  function sesion(comp) {
    return { estados: [clonar(comp)], cursor: 0 };
  }

  function estado(s) {
    return s.estados[s.cursor];
  }

  var OPERACIONES = {
    quitar: quitar,
    recortar: recortar,
    mover: mover,
    dividir: dividir,
    unir: unir,
    cortar: cortar,
    fundidos: fundidos
  };

  /* Aplicar una operación sobre la sesión: trunca el «rehacer» que
   * ya no tiene sentido (la rama descartada) — igual que cualquier
   * editor. */
  function aplicar(s, op, datos) {
    var fn = OPERACIONES[op];
    if (!fn) {
      throw new Error("Operación de cirugía desconocida: " + op +
                      " (usa " + Object.keys(OPERACIONES).join(", ") + ")");
    }
    var r = fn(estado(s), datos);
    return {
      sesion: {
        estados: s.estados.slice(0, s.cursor + 1).concat([r.comp]),
        cursor: s.cursor + 1
      },
      comp: r.comp,
      paso: r.paso
    };
  }

  function deshacer(s) {
    if (s.cursor <= 0) {
      return { sesion: s, comp: estado(s), hizo: false };
    }
    return {
      sesion: { estados: s.estados, cursor: s.cursor - 1 },
      comp: s.estados[s.cursor - 1],
      hizo: true
    };
  }

  function rehacer(s) {
    if (s.cursor >= s.estados.length - 1) {
      return { sesion: s, comp: estado(s), hizo: false };
    }
    return {
      sesion: { estados: s.estados, cursor: s.cursor + 1 },
      comp: s.estados[s.cursor + 1],
      hizo: true
    };
  }

  /* ————— VERSIONAR (B8): un punto con nombre del que no se vuelve ——— */

  function versionar(comp, datos) {
    return {
      id: id(),
      fecha: new Date().toISOString(),
      nota: (datos && datos.nota) || "",
      nFragmentos: (comp.fragmentos || []).length,
      duracion: MDS.motores.composicion.duracion(comp),
      comp: clonar(comp)
    };
  }

  raiz.MDS = raiz.MDS || {};
  raiz.MDS.motores = raiz.MDS.motores || {};
  raiz.MDS.motores.cirugia = {
    quitar: quitar,
    recortar: recortar,
    mover: mover,
    dividir: dividir,
    unir: unir,
    cortar: cortar,
    fundidos: fundidos,
    sesion: sesion,
    estado: estado,
    aplicar: aplicar,
    deshacer: deshacer,
    rehacer: rehacer,
    versionar: versionar,
    operaciones: function () { return Object.keys(OPERACIONES); },
    /* duración y offsets: la MISMA regla de solape que composicion.js */
    duracion: function (comp) {
      return MDS.motores.composicion.duracion(comp);
    },
    offsets: function (comp) {
      return MDS.motores.composicion.offsets(comp);
    }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = raiz.MDS.motores.cirugia;
  }
})(typeof window !== "undefined" ? window : this);
