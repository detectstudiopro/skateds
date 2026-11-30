/* MusicDetectStudio — «Describir una idea» → CRITERIOS (§9).
 *
 * La persona escribe como habla:
 *
 *   «Quiero un Solo Dance de 2:40, elegante, con crecimiento de energía
 *    y un cambio fuerte en el último minuto.»
 *
 * y esto lo convierte en criterios que se pueden COMPROBAR contra una pieza:
 * programa, duración, carácter, energía, estructura, estilo y restricciones.
 *
 * Tres reglas que no se saltan:
 *
 *   1. SIN IA. Son reglas y léxicos fijos: sale lo mismo siempre, no cuesta
 *      nada y funciona aunque no haya proveedor configurado.
 *   2. TRAZABLE. Criterio va con su traza («2:40» → duración 160 s). Si una
 *      palabra no se ha entendido, aparece en `sinEntender` en vez de
 *      inventarle un significado.
 *   3. NUNCA se adivina un dato de una pieza: lo que no se puede comprobar
 *      se devuelve en `sinDatos` para que la interfaz lo diga.
 *
 * No descarga nada y no toca la Biblioteca.
 */
(function (raiz) {
  "use strict";
  var MDS = raiz.MDS = raiz.MDS || {};
  MDS.motores = MDS.motores || {};

  /* ---------------- utilidades ---------------- */

  /* Minúsculas y sin acentos, para que «Energética» y «energetica» sean lo
   * mismo sin tener que listarlo dos veces. */
  function plano(t) {
    return String(t || "").toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function hay(t, frases) {
    for (var i = 0; i < frases.length; i++) {
      if (t.indexOf(frases[i]) >= 0) return frases[i];
    }
    return null;
  }

  /* ---------------- léxicos ---------------- */

  /* Se comprueba EN ESTE ORDEN: «solo dance» antes que «dance», o
   * «free dance» nunca se vería. */
  var PROGRAMAS = [
    [T("idea.soloDance", "solo dance"), "solo_dance"], ["free dance", "free_dance"],
    ["baile libre", "free_dance"], ["inline dance", "inline"],
    ["precision", "precision"], ["parejas", "parejas"],
    ["duetos", "parejas"], ["show", "show"], ["dance", "dance"]
  ];

  var CARACTERES = {
    elegante: ["elegante", "sobrio", "clase"],
    energetico: ["energetico", "vital", "dinamico"],
    dramatico: ["dramatico", "dramatica", "teatral"],
    alegre: ["alegre", "feliz", "divertido", "festivo"],
    tranquilo: ["tranquilo", "calmado", "sereno", "pausado"],
    melancolico: ["melancolico", "triste", "nostalgico"],
    intenso: ["intenso", "profundo"],
    jugueton: ["jugueton", "picaro", "coqueto"],
    oscuro: ["oscuro", "tenebroso", "misterio"],
    luminoso: ["luminoso", "luminosa", "radiante"],
    epico: ["epico", "heroico", "grandioso"],
    sensual: ["sensual", "seductor"]
  };

  var ENERGIA = [
    ["creciente", ["crecimiento", "crece", "creciente", "va subiendo",
                   "sube", "incremento", "progresiva"]],
    ["decreciente", ["decrece", "decae", "decreciente", "se apaga",
                     "va bajando", "baja el ritmo"]],
    ["alta", ["energia alta", "mucha energia", "potente", "explosiva",
              "furiosa", "impulsiva", "muy energetica"]],
    ["baja", ["energia suave", "energia baja", "suave", "delicada",
              "lenta", "tranquila", "contenida"]]
  ];

  var ESTILOS = {
    pop: ["pop"], rock: ["rock"], electronica: ["electronica", "techno",
      "house", "dance music", "EDM".toLowerCase()], jazz: ["jazz"],
    clasica: ["clasica", "orquesta", "sinfonica", "concerto"],
    flamenco: ["flamenco"], latino: ["latino", "salsa", "bachata", "merengue"],
    swing: ["swing"], disco: ["disco"], hiphop: ["hip hop", "hip-hop", "rap"],
    indie: ["indie"], funk: ["funk"], blues: ["blues"], reggae: ["reggae"],
    cinematica: ["cinematica", "banda sonora", "epica"],
    country: ["country"], folklore: ["folklore", "folk"]
  };

  var RESTRICCIONES = [
    ["sin_voces", ["sin voces", "sin voz", "sin letra", "instrumental",
                   "sin cantar"]],
    ["sin_percusion", ["sin percusion", "sin bateria", "sin redoble"]],
    ["sin_metales", ["sin metales", "sin trompetas"]],
    ["sin_efectos", ["sin efectos", "sin ruidos"]]
  ];

  var ESTRUCTURAS = [
    ["final_fuerte", ["ultimo minuto", T("idea.finalFuerte", "final fuerte"), "cierre fuerte",
                      "acabamiento fuerte", T("idea.finalExplosivo", "final explosivo")]],
    ["cambio_fuerte", ["cambio fuerte", "giro", "ruptura", "cambio brusco"]],
    ["intro", ["intro", "entrada larga"]],
    ["puente", ["puente"]],
    ["pico", ["pico", "climax", T("idea.climax", "clímax").toLowerCase()]]
  ];

  var VACIAS = ["quiero", "una", "un", "de", "del", "la", "el", "con", "y",
    "para", "que", "por", "mas", "como", "se", "en", "al", "lo", "los",
    "las", "sus", "este", "esta", "todo", "muy", "hay", "song", "cancion",
    "musica", "pieza", "necesito", "busco", "hacer", "sobre", "durante"];

  /* ---------------- duración ---------------- */

  function duracionDe(t) {
    /* «2:40» o «02:40» */
    var m = t.match(/(\d{1,2}):(\d{2})\b/);
    if (m) {
      var seg = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
      if (seg > 0 && parseInt(m[2], 10) < 60) return { s: seg, texto: m[0] };
    }
    /* «2 minutos 40», «2 min 40 s» */
    m = t.match(/(\d{1,2})\s*(?:minutos|min)\s*(?:y\s*)?(\d{1,2})?\s*(?:segundos|seg)?/);
    if (m && m[1] && /minutos|min/.test(t)) {
      var s2 = parseInt(m[1], 10) * 60 + (m[2] ? parseInt(m[2], 10) : 0);
      if (s2 > 0) return { s: s2, texto: m[0] };
    }
    /* «160 segundos» o «2 minutos» sueltos */
    m = t.match(/(\d{1,3})\s*segundos/);
    if (m) return { s: parseInt(m[1], 10), texto: m[0] };
    m = t.match(/(\d{1,2})\s*minutos/);
    if (m) return { s: parseInt(m[1], 10) * 60, texto: m[0] };
    return null;
  }

  /* Un criterio de duración SIEMPRE lleva tolerancia: pedir «2:40» y
   * descartar 2:41 sería ridículo. 8 % o 5 s, lo que sea mayor. */
  function conTolerancia(s) {
    var tol = Math.max(5, Math.round(s * 0.08));
    return { segundos: s, min: Math.max(0, s - tol), max: s + tol,
             tolerancia: tol };
  }

  /* ---------------- parseo ---------------- */

  function parsear(texto) {
    var original = String(texto || "");
    var t = plano(original);
    var crit = {
      programa: null, duracion: null, caracter: [], energia: null,
      estructura: [], estilo: [], restricciones: []
    };
    var trazas = [];
    var usadas = [];

    function aplica(campo, fragmento, valor) {
      trazas.push({ campo: campo, fragmento: fragmento, valor: valor });
      if (fragmento) usadas.push(fragmento);
    }

    if (plano(original).trim()) {
      /* programa */
      for (var i = 0; i < PROGRAMAS.length; i++) {
        var f = hay(t, [PROGRAMAS[i][0]]);
        if (f && !crit.programa) {
          crit.programa = { id: PROGRAMAS[i][1], fragmento: f };
          aplica("programa", f, PROGRAMAS[i][1]);
          break;
        }
      }

      /* duración */
      var d = duracionDe(t);
      if (d) {
        crit.duracion = conTolerancia(d.s);
        crit.duracion.texto = d.texto;
        aplica("duracion", d.texto, d.s);
      }

      /* carácter */
      Object.keys(CARACTERES).forEach(function (clave) {
        CARACTERES[clave].forEach(function (palabra) {
          if (t.indexOf(palabra) >= 0 && crit.caracter.indexOf(clave) < 0) {
            crit.caracter.push(clave);
            aplica("caracter", palabra, clave);
          }
        });
      });

      /* energía */
      for (var e = 0; e < ENERGIA.length; e++) {
        var fe = hay(t, ENERGIA[e][1]);
        if (fe && !crit.energia) {
          crit.energia = { direccion: ENERGIA[e][0], fragmento: fe };
          aplica("energia", fe, ENERGIA[e][0]);
          /* La palabra «energía» es del CONCEPTO, no del fragmento que ha
           * disparado la regla («crecimiento»): sin esto salía como si no
           * se hubiera entendido, y no es verdad. */
          ["energia", "energetica", "energetico"].forEach(function (w) {
            if (t.indexOf(w) >= 0) usadas.push(w);
          });
          break;
        }
      }

      /* estructura */
      ESTRUCTURAS.forEach(function (par) {
        var fe = hay(t, par[1]);
        if (fe && !crit.estructura.some(function (x) { return x.id === par[0]; })) {
          crit.estructura.push({ id: par[0], fragmento: fe });
          aplica("estructura", fe, par[0]);
        }
      });

      /* estilo */
      Object.keys(ESTILOS).forEach(function (clave) {
        ESTILOS[clave].forEach(function (palabra) {
          if (t.indexOf(palabra) >= 0 && crit.estilo.indexOf(clave) < 0) {
            crit.estilo.push(clave);
            aplica("estilo", palabra, clave);
          }
        });
      });

      /* restricciones */
      RESTRICCIONES.forEach(function (par) {
        var fr = hay(t, par[1]);
        if (fr && !crit.restricciones.some(function (x) { return x.id === par[0]; })) {
          crit.restricciones.push({ id: par[0], fragmento: fr });
          aplica("restriccion", fr, par[0]);
        }
      });
    }

    /* Lo que ha quedado sin entender se devuelve TAL CUAL: si la interfaz
     * lo enseña, la persona ve enseguida si algo de lo suyo se ha perdido. */
    /* Se parte el texto YA normalizado (sin acentos): así no hace falta
     * ningún marcador exótico y palabras como «canción» no salen partidas
     * por la mitad. */
    var candidatas = plano(original).split(/[^0-9a-z']+/i)
      .map(function (w) { return w.trim(); })
      .filter(Boolean);
    var sinEntender = [];
    candidatas.forEach(function (pw) {
      if (pw.length < 4 || VACIAS.indexOf(pw) >= 0) return;
      var tocada = usadas.some(function (u) {
        var pu = plano(u);
        return pu.indexOf(pw) >= 0 || pw.indexOf(pu) >= 0;
      });
      if (!tocada && sinEntender.indexOf(pw) < 0) sinEntender.push(pw);
    });

    return {
      ok: true,
      vacia: !plano(original).trim(),
      criterios: crit,
      trazas: trazas,
      sinEntender: sinEntender
    };
  }

  /* ---------------- comprobar una pieza contra los criterios ----------------
   *
   * Devuelve CÓMO ha quedado cada comprobación, nunca un veredicto mudo:
   *   motivos:   [{ok, codigo, detalle}]  — comprobado, y bien o mal
   *   sinDatos:  [campo]                  — no se puede comprobar (sin
   *                                        análisis), y se dice
   *   encaja:    false solo si algo ha fallado de verdad
   * ---------------------------------------------------------------------- */
  function comprobar(crit, pieza) {
    /* Se tolera un criterio a medias (la llamada puede venir de una búsqueda
     * parcial): lo que no venga se toma como «no procede», no como error. */
    crit = crit || {};
    var estilo = crit.estilo || [];
    var caracter = crit.caracter || [];
    var estructura = crit.estructura || [];
    var p = pieza || {};
    var motivos = [];
    var sinDatos = [];
    var encaja = true;

    if (crit.duracion) {
      if (typeof p.duracion === "number" && p.duracion > 0) {
        var ok = p.duracion >= crit.duracion.min &&
                 p.duracion <= crit.duracion.max;
        if (!ok) encaja = false;
        motivos.push({ ok: ok, codigo: "duracion",
                       detalle: Math.round(p.duracion) + "/" +
                                crit.duracion.segundos });
      } else {
        sinDatos.push("duracion");
      }
    }

    if (crit.programa || estilo.length || caracter.length) {
      var nombre = plano(p.nombre || "");
      var fragmentos = [];
      if (crit.programa) fragmentos.push(plano(crit.programa.fragmento || ""));
      estilo.forEach(function (s) { fragmentos.push(plano(s)); });
      caracter.forEach(function (c) { fragmentos.push(plano(c)); });
      var enNombre = fragmentos.filter(function (f) {
        return f && nombre.indexOf(f) >= 0;
      });
      /* Solo se FALLA si hay un criterio de programa/estilo y el nombre no
       * dice nada: el carácter casi nunca aparece en el nombre de un MP3,
       * así que no puede ser un motivo de descarte. */
      if (crit.programa || estilo.length) {
        if (!enNombre.length && (crit.programa || estilo.length)) {
          /* El nombre no es el metadato definitivo: se marca como no
           * comprobado en nombre, no como fallo. */
          sinDatos.push("nombre");
        } else {
          motivos.push({ ok: true, codigo: "nombre",
                         detalle: enNombre.join(", ") });
        }
      }
    }

    /* Carácter: es subjetivo y no hay ningún dato mide «elegante», así que
     * no se comprueba y se dice. No se convierte en un descarte. */
    if (caracter.length) sinDatos.push("caracter");

    var a = p.analisis || null;

    /* Energía: el análisis guarda una CURVA de 16 valores, no un número
     * suelto. De ahí salen las dos comprobaciones que de verdad se pueden
     * hacer y explicar: cuánta hay (alta/baja) y si sube o baja. */
    if (crit.energia) {
      var curva = a && a.energia;
      if (curva && curva.length >= 6) {
        var dir = crit.energia.direccion;
        var suma = 0, i;
        for (i = 0; i < curva.length; i++) suma += Number(curva[i]) || 0;
        var media = suma / curva.length;
        var mitad = Math.floor(curva.length / 2);
        var a0 = 0, a1 = 0;
        for (i = 0; i < mitad; i++) a0 += Number(curva[i]) || 0;
        for (i = mitad; i < curva.length; i++) a1 += Number(curva[i]) || 0;
        a0 /= mitad; a1 /= (curva.length - mitad);
        var okE = true;
        if (dir === "alta") okE = media >= 0.6;
        else if (dir === "baja") okE = media <= 0.4;
        else if (dir === "creciente") okE = a1 > a0 + 0.05;
        else if (dir === "decreciente") okE = a1 < a0 - 0.05;
        motivos.push({ ok: okE, codigo: "energia", detalle: dir + "/" +
                       Math.round(media * 100) });
        if (!okE) encaja = false;
      } else {
        sinDatos.push("energia");
      }
    }

    /* Estructura: el análisis guarda segmentos con su etiqueta y su energía.
     * De todos los tipos solo se comprueban los que estos segmentos dan
     * respuesta; el resto se marcan como sin datos. */
    if (estructura.length) {
      var segs = a && a.estructura;
      if (segs && segs.length >= 2) {
        estructura.forEach(function (es) {
          if (es.id !== "final_fuerte" && es.id !== "pico") {
            sinDatos.push("estructura"); return;
          }
          var desde = segs[Math.floor(segs.length * 0.75)];
          var mejor = 0, j;
          for (j = Math.floor(segs.length * 0.75); j < segs.length; j++) {
            var e = Number(segs[j].energia_media) || 0;
            if (e > mejor) mejor = e;
          }
          var okS = !!desde && mejor >= 0.7;
          motivos.push({ ok: okS, codigo: "estructura",
                         detalle: es.id + "/" + Math.round(mejor * 100) });
          if (!okS) encaja = false;
        });
      } else {
        sinDatos.push("estructura");
      }
    }

    if (a && a.bpm && typeof a.bpm.valor === "number" && a.bpm.valor > 0) {
      motivos.push({ ok: true, codigo: "bpm",
                     detalle: String(Math.round(a.bpm.valor)) });
    }

    return { encaja: encaja, motivos: motivos, sinDatos: sinDatos };
  }

  MDS.motores.idea = {
    parsear: parsear,
    comprobar: comprobar,
    conTolerancia: conTolerancia
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = MDS.motores.idea;
  }
})(typeof window !== "undefined" ? window : this);
