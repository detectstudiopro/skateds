/* Reglamento 2027 — DATOS DE LAS FEDERACIONES AUTONÓMICAS.
 *
 * Cada bloque sale de un documento oficial descargado de la federación.
 * Todos los valores llevan su texto literal y el apartado del que salen.
 * Cuando una federación NO publica un dato, no se inventa: se marca
 * estado "pendiente" con la nota que explica por qué.
 *
 * Estructura de "niveles":
 *   fuente            texto de dónde salen los datos
 *   nombre_modalidad  { clave: etiqueta que se ve en el desplegable }
 *   <clave>           lista de { nivell, etiqueta, texto, objetivo_s,
 *                                tolerancia_s, min_s, max_s }
 *   Los "solo máximo" (sin mínimo reglamentario) llevan max_s y
 *   solo_maximo: true.
 */
(function () {
  var m = MDS.regl.base("2027");
  var FECHA = "2026-10-02";

  function d(texto, objetivo, tol) {
    var o = { texto: texto, min_s: objetivo - tol, max_s: objetivo + tol };
    if (objetivo !== null) o.objetivo_s = objetivo;
    if (tol !== null) o.tolerancia_s = tol;
    o.estado = "confirmado";
    o.fecha_verificacion = FECHA;
    return o;
  }

  /* Sin mínimo reglamentario: solo tope. */
  function max(texto, tope) {
    return { texto: texto, max_s: tope, solo_maximo: true,
             estado: "confirmado", fecha_verificacion: FECHA };
  }

  m.autonomicas = {

    /* ------------------------------------------------------------------ */
    /* GALLEGA — Normativa Autonómica de Patinaje Artístico 2026 (120 pág.) */
    gallega: {
      nombre: "Federación Galega de Patinaxe",
      documento: "Normativa Autonómica de Patinaje Artístico 2026 (FGP)",
      url_documento: "https://www.fgpatinaxe.gal/circulares/NORMATIVAARTISTICO2026.pdf",
      niveles: {
        fuente: "Normativa Autonómica de Patinaje Artístico 2026 (FGP), apartado «CATEGORÍA NIVELES» 2.12 y «CATEGORÍA DE NIVELES» (Solo Danza) 2.14",
        estado: "confirmado",
        nombre_modalidad: {
          lliure: "Libre — Niveles",
          solo_danza: "Solo Danza — Niveles"
        },
        lliure: [
          { nivell: "I",   etiqueta: "Nivel I",   texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado", nota: "«La duración del programa será de máximo 2:10 minutos. El tiempo establecido es máximo, no exigiéndose un tiempo mínimo reglamentario.»" },
          { nivell: "II",  etiqueta: "Nivel II",  texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "III", etiqueta: "Nivel III", texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "IV",  etiqueta: "Nivel IV",  texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "V",   etiqueta: "Nivel V",   texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "VI",  etiqueta: "Nivel VI",  texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "VII", etiqueta: "Nivel VII", texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "VIII",etiqueta: "Nivel VIII",texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado",
            nota: "Son 8 niveles en total y se compiten «en los que no se participa por edades»." }
        ],
        solo_danza: [
          { nivell: "1", etiqueta: "Nivel 1", texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "2", etiqueta: "Nivel 2", texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "máximo 2:10", max_s: 130, solo_maximo: true, estado: "confirmado" },
          { nivell: "4", etiqueta: "Nivel 4", texto: "máximo 2:30", max_s: 150, solo_maximo: true, estado: "confirmado" },
          { nivell: "5", etiqueta: "Nivel 5", texto: "máximo 2:30", max_s: 150, solo_maximo: true, estado: "confirmado" },
          { nivell: "6", etiqueta: "Nivel 6", texto: "máximo 2:30", max_s: 150, solo_maximo: true, estado: "confirmado" },
          { nivell: "7", etiqueta: "Nivel 7", texto: "máximo 2:30", max_s: 150, solo_maximo: true, estado: "confirmado" }
        ],
        nota: "La Normativa 2026 fija los topes de tiempo de los niveles, pero " +
              "los integrativos de cada nivel están en la «Guía complementaria de " +
              "Niveles – Modalidad de libre» (GUIANIVELESLIBRE2026.pdf) y los de " +
              "Solo Danza en la «Guía de Niveles de Solo Danza»."
      },
      /* Competiciones por categoría: Galicia NO fija duraciones propias. */
      categorias_libre: {
        estado: "delegado",
        fuente: "Normativa Autonómica 2026 (FGP), CATEGORÍA REGIONAL/NACIONAL «4. Integrativos»",
        nota: "Galicia delega explícitamente: «Aquellos aspectos no reglamentados " +
              "explícitamente en la presente normativa serán resueltos según la " +
              "reglamentación establecida por la Real Federación Española de " +
              "Patinaje o, en su defecto, por la emitida por World Skate» (pág. 2). " +
              "Las duraciones por categoría no están publicadas por la FGP.",
        "Benjamín": d("Benjamín — único programa LARGO con normativa World Skate", null, null),
        Alevín: d("Alevín — único programa LARGO con normativa World Skate", null, null),
        Infantil: d("Infantil — programa CORTO con normativa World Skate", null, null),
        Cadete: d("Cadete — programa CORTO con normativa World Skate", null, null),
        Juvenil: d("Juvenil — programa CORTO con normativa World Skate", null, null),
        Junior: d("Junior — programa CORTO con normativa World Skate", null, null),
        Senior: d("Senior — programa CORTO con normativa World Skate", null, null)
      },
      amateur: {
        estado: "confirmado",
        fuente: "Normativa Autonómica 2026 (FGP), CATEGORÍA AMATEUR «4. Integrativos» (pág. 88-89)",
        nota: "Categoría Amateur: único programa corto, a nivel provincial. Solo para Cadete, Juvenil, Junior y Senior.",
        Cadete: d("tiempo del programa 2:30 +/- 5 segundos", 150, 5),
        Juvenil: d("tiempo del programa 2:30 +/- 5 segundos", 150, 5),
        Junior: d("tiempo del programa 2:30 +/- 5 segundos", 150, 5),
        Senior: d("tiempo del programa 2:30 +/- 5 segundos", 150, 5)
      },
      musica: {
        entrega: "Dropbox",
        texto: "Título VI «Archivos obligatorios» 1.1-1.3: el Comité crea una " +
               "carpeta de Dropbox el lunes de la semana anterior al evento " +
               "(12 días antes); el Comité envía por email el enlace a los " +
               "clubes; los archivos se suben antes de las 23:59 del viernes " +
               "de la semana anterior (8 días antes). En Parejas Danza y Solo " +
               "Danza con Style Dance hay que subir además el certificado " +
               "World Skate y el Planned Program.",
        planned: "Dos copias cubiertas de la hoja de programas (Planned Program) " +
                 "para entregar en megafonía, como máximo media hora antes del " +
                 "inicio del evento (CATEGORÍA REGIONAL, apartado 5)."
      }
    },

    /* ------------------------------------------------------------------ */
    /* CÁNTABRA — Reglamento de Patinaje Artístico 2026 (FCP) */
    cantabria: {
      nombre: "Federación Cántabra de Patinaje",
      documento: "Reglamento de Patinaje Artístico 2026 (Federación Cántabra)",
      url_documento: "https://www.federacioncantabrapatinaje.es/wp-content/uploads/2025/12/ReglamentoPatinajeArtistico.pdf",
      niveles: {
        fuente: "Reglamento de Patinaje Artístico 2026 (F.C.P.), secciones «INTEGRATIVOS NIVEL … – MODALIDAD …»",
        estado: "confirmado",
        nombre_modalidad: {
          lliure: "Libre",
          parejaias: "Parejas de Artístico",
          pal: "Inline (PAL)"
        },
        lliure: [
          { nivell: "D", etiqueta: "Nivel D", texto: "2 min +/- 10 seg.", objetivo_s: 120, tolerancia_s: 10, min_s: 110, max_s: 130, estado: "confirmado" },
          { nivell: "C", etiqueta: "Nivel C", texto: "2:05 min +/- 10 seg.", objetivo_s: 125, tolerancia_s: 10, min_s: 115, max_s: 135, estado: "confirmado" },
          { nivell: "B", etiqueta: "Nivel B", texto: "2 min +/- 10 seg.", objetivo_s: 120, tolerancia_s: 10, min_s: 110, max_s: 130, estado: "confirmado" },
          { nivell: "A", etiqueta: "Nivel A", texto: "2 min 20 seg +/- 10 seg.", objetivo_s: 140, tolerancia_s: 10, min_s: 130, max_s: 150, estado: "confirmado" },
          { nivell: "CERTIFICADO", etiqueta: "Nivel Certificado", texto: "2 min 30 seg +/- 10 seg.", objetivo_s: 150, tolerancia_s: 10, min_s: 140, max_s: 160, estado: "confirmado" }
        ],
        parejaias: [
          { nivell: "D", etiqueta: "Nivel D", texto: "2 min +/- 10 seg.", objetivo_s: 120, tolerancia_s: 10, min_s: 110, max_s: 130, estado: "confirmado" },
          { nivell: "C", etiqueta: "Nivel C", texto: "2 min +/- 10 seg.", objetivo_s: 120, tolerancia_s: 10, min_s: 110, max_s: 130, estado: "confirmado" },
          { nivell: "B", etiqueta: "Nivel B", texto: "2 min 30 seg +/- 10 seg.", objetivo_s: 150, tolerancia_s: 10, min_s: 140, max_s: 160, estado: "confirmado" },
          { nivell: "A", etiqueta: "Nivel A", texto: "2 min 30 seg +/- 10 seg.", objetivo_s: 150, tolerancia_s: 10, min_s: 140, max_s: 160, estado: "confirmado" },
          { nivell: "CERTIFICADO", etiqueta: "Nivel Certificado", texto: "2 min 30 seg +/- 10 seg.", objetivo_s: 150, tolerancia_s: 10, min_s: 140, max_s: 160, estado: "confirmado" }
        ],
        pal: [
          { nivell: "B", etiqueta: "Nivel B", texto: "2 min 15 seg +/- 5 seg.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "A", etiqueta: "Nivel A", texto: "2 min 15 seg +/- 5 seg.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "CERTIFICADO", etiqueta: "Nivel Certificado", texto: "2 min 30 seg +/- 5 seg.", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" }
        ],
        nota: "Los niveles de Inline (PAL) empiezan en el B: la FCP no publica " +
              "niveles D ni C de Inline. En Solo Danza no hay tabla de niveles " +
              "propia en este reglamento."
      },
      categorias: {
        estado: "confirmado",
        fuente: "Reglamento de Patinaje Artístico 2026 (F.C.P.), mínima para el acceso al Campeonato Autonómico",
        nota: "Categorías convocadas: Benjamín, Alevín, Infantil, Cadete, Juvenil, Junior y Senior.",
        minimos_tvp: {
          "Benjamín": 14.0, "Alevín": 17.0, "Infantil": 15.0,
          "Cadete": 17.0, "Juvenil": 19.0, "Junior": 19.0, "Senior": 21.0
        }
      },
      musica: {
        patron: "PROGRAMA-NOMBRE Y APELLIDOS -CP CLUB-CATEGORÍA-MODALIDAD-SEXO-FEDERACIÓN",
        ejemplo: "DC-MARIO FERNÁNDEZ RODRÍGUEZ -CP Santander-CADETE-FREE-M-Cántabra.mp3",
        ejemplo_interclubes: "DN-MARÍA GUTIERREZ PÉREZ -CP Santander -NIVEL A -Categoría Alevín -FREE-F-Cántabra.mp3",
        regla: "Nombre y apellidos y club en MAYÚSCULAS; la federación va en " +
               "minúsculas (cántabra). En los Trofeos Interclubes Federativos " +
               "se añade el nivel y la categoría. Abreviaturas de modalidad: " +
               "FREE-F, FREE-M, PAL-F, PAL-M, SD-F, SD-M, PA, PD. En Show, el " +
               "programa se abrevia SWP, SWG, SCJ, SCS, SWJ."
      }
    },

    /* ------------------------------------------------------------------ */
    /* MADRILEÑA — Reglamento General PA-PAL 2026 + reglamentos por modalidad */
    madrileña: {
      nombre: "Federación Madrileña de Patinaje",
      documento: "Reglamento General de Patinje Artístico y PAL 2026 (FMP) + Reglamentos PA 2026 (Libre, Solo Dance) y PAL 2026",
      url_documento: "https://fmp.es/reglamentos-patinaje/",
      niveles: {
        fuente: "Reglamento PA 2026 Libre (FMP) «C. Integrativos de los niveles de iniciación» y «Pruebas de Iniciación Parejas de Artístico»; «Todos los niveles tienen un margen de +/- 10 segundos»",
        estado: "confirmado",
        nombre_modalidad: {
          lliure: "Libre — Niveles de Iniciación",
          parejaias: "Parejas de Artístico — Iniciación"
        },
        lliure: [
          { nivell: "1", etiqueta: "Nivel 1", texto: "1'40\" (margen +/- 10 s)", objetivo_s: 100, tolerancia_s: 10, min_s: 90, max_s: 110, estado: "confirmado" },
          { nivell: "2", etiqueta: "Nivel 2", texto: "1'45\" (margen +/- 10 s)", objetivo_s: 105, tolerancia_s: 10, min_s: 95, max_s: 115, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "2'00\" (margen +/- 10 s)", objetivo_s: 120, tolerancia_s: 10, min_s: 110, max_s: 130, estado: "confirmado" },
          { nivell: "4", etiqueta: "Nivel 4", texto: "2'15\" (margen +/- 10 s)", objetivo_s: 135, tolerancia_s: 10, min_s: 125, max_s: 145, estado: "confirmado" },
          { nivell: "5", etiqueta: "Nivel 5", texto: "2'30\" (margen +/- 10 s)", objetivo_s: 150, tolerancia_s: 10, min_s: 140, max_s: 160, estado: "confirmado" }
        ],
        parejaias: [
          { nivell: "C", etiqueta: "Nivel C", texto: "2 minutos (+/- 5 segundos)", objetivo_s: 120, tolerancia_s: 5, min_s: 115, max_s: 125, estado: "confirmado" },
          { nivell: "B", etiqueta: "Nivel B", texto: "2 minutos (+/- 5 segundos)", objetivo_s: 120, tolerancia_s: 5, min_s: 115, max_s: 125, estado: "confirmado" },
          { nivell: "A", etiqueta: "Nivel A", texto: "2 minutos (+/- 5 segundos)", objetivo_s: 120, tolerancia_s: 5, min_s: 115, max_s: 125, estado: "confirmado" },
          { nivell: "CERTIFICADO", etiqueta: "Nivel Certificado de Aptitud", texto: "2 minutos 15 segundos (+/- 5 segundos)", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" }
        ],
        nota: "El margen de +/- 10 s de los niveles de Libre está enunciado de " +
              "forma general para todos los niveles del apartado; el de las " +
              "Parejas de Artístico es +/- 5 s."
      },
      categorias: {
        estado: "confirmado",
        fuente: "Reglamento PA 2026 Libre (FMP) «4.1 Categoría Benjamín» y «4.2 Competiciones Categorías B»",
        nota: "Categoría Benjamín: patinadores de hasta 9 años, con las normas de " +
              "World Skate y, además, autorización para ejecutar UN axel. En las " +
              "Competiciones Categorías B se compite únicamente con el Programa " +
              "Corto. Por encima de Benjamín se aplica el reglamento de World Skate.",
        "Benjamín": d("hasta 9 años — World Skate + 1 axel permitido", null, null)
      },
      musica: {
        entrega: "Intranet de la FMP (artistico@fmp.es si hay problemas)",
        texto: "Reglamento General 2026 (FMP) «6. Músicas»: las músicas se suben " +
               "a través de la intranet antes de que termine el periodo de " +
               "inscripción; si hay problemas se envían por email a " +
               "artistico@fmp.es. Las de los Trofeos de Iniciación de niveles 1 a 4 " +
               "se suben una única vez en la primera competición de la temporada y " +
               "se guardan todo el año; si se cambian, hay que avisar por email.",
        planned: "«7. Planned Programs»: dos copias impresas el día de la " +
                 "competición, entregadas al Director de Competición. Son " +
                 "necesarias en todas las competiciones que se juzguen con " +
                 "Sistema Rollart."
      }
    },

    /* ------------------------------------------------------------------ */
    /* VALENCIANA — Reglament Artístic FPCV 2026 */
    valenciana: {
      nombre: "Federació de Patinatge de la Comunitat Valenciana",
      documento: "Reglament Artístic FPCV 2026 (Federació de Patinatge de la Comunitat Valenciana)",
      url_documento: "https://www.fpcv.es/documents-artistic",
      niveles: {
        fuente: "Reglament Artístic FPCV 2026, «1. Integrativos de Iniciación Comunidad Valenciana» y «4. Reglamento Territorial Parejas – Inline – FFOO» (Parejas de Artístico de iniciación)",
        estado: "confirmado",
        nombre_modalidad: {
          lliure: "Libre — Iniciación",
          parejaias: "Parejas de Artístico — Iniciación"
        },
        lliure: [
          { nivell: "MINI", etiqueta: "Nivel Mini", texto: "1'45\" ± 5\"", objetivo_s: 105, tolerancia_s: 5, min_s: 100, max_s: 110, estado: "confirmado" },
          { nivell: "1", etiqueta: "Nivel 1", texto: "1'45\" ± 5\"", objetivo_s: 105, tolerancia_s: 5, min_s: 100, max_s: 110, estado: "confirmado" },
          { nivell: "2", etiqueta: "Nivel 2", texto: "2'00\" ± 5\"", objetivo_s: 120, tolerancia_s: 5, min_s: 115, max_s: 125, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "2'15\" ± 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado", nota: "Acceso directo a la categoría Benjamín." },
          { nivell: "4", etiqueta: "Nivel 4", texto: "2'15\" ± 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado", nota: "Acceso directo a la categoría Alevín." },
          { nivell: "5", etiqueta: "Nivel 5", texto: "2'30\" ± 5\"", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado", nota: "Acceso directo a la categoría Infantil." },
          { nivell: "6", etiqueta: "Nivel 6", texto: "2'30\" ± 5\"", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado", nota: "Acceso directo a las categorías Cadete a Senior." }
        ],
        parejaias: [
          { nivell: "1", etiqueta: "Nivel 1", texto: "2'15\" ± 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "2", etiqueta: "Nivel 2", texto: "2'15\" ± 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "2'15\" ± 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "4", etiqueta: "Nivel 4", texto: "2'30\" ± 5\"", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" }
        ],
        nota: "En el apartado 4 (Reglamento Territorial Parejas – Inline – FFOO) " +
              "hay tres bloques más con 2'15\"±5\", 2'15\"±5\" y 2'30\"±5\" que " +
              "corresponden a apartados territoriales cuya atribución exacta no " +
              "queda clara en el PDF; quedan sin codificar hasta confirmarla."
      },
      categorias: {
        estado: "confirmado",
        fuente: "Reglament Artístic FPCV 2026, apartado de edades por categoría",
        nota: "Edades: Benjamín 9 o menos · Alevín 10-11 · Infantil 12-13 · " +
              "Cadete 14-15 · Juvenil 16.",
        "Benjamín": d("9 o menos", null, null),
        "Alevín": d("10 - 11", null, null),
        "Infantil": d("12 - 13", null, null),
        "Cadete": d("14 - 15", null, null),
        "Juvenil": d("16", null, null)
      }
    },

    /* ------------------------------------------------------------------ */
    /* BALEARES — solo hay documentación de principiantes (2018) */
    baleares: {
      nombre: "Federación de Patinatge de les Illes Balears",
      documento: "Normativa Pruebas Federativas de Principiantes 2018 + Protocolo de envío de músicas 2018 (FPIB)",
      url_documento: "https://www.patinajebaleares.com/category/federacion/reglamentos/",
      niveles: {
        fuente: "Normativa Pruebas Federativas de Principiantes 2018 (FPIB)",
        estado: "pendiente",
        nombre_modalidad: { lliure: "Principiantes" },
        lliure: [
          { nivell: "1", etiqueta: "Nivel 1", estado: "pendiente", nota: "La FPIB no publica la duración del disco en la documentación de principiantes." },
          { nivell: "2", etiqueta: "Nivel 2", estado: "pendiente", nota: "La FPIB no publica la duración del disco en la documentación de principiantes." },
          { nivell: "3", etiqueta: "Nivel 3", estado: "pendiente", nota: "La FPIB no publica la duración del disco en la documentación de principiantes." },
          { nivell: "4", etiqueta: "Nivel 4", estado: "pendiente", nota: "La FPIB no publica la duración del disco en la documentación de principiantes." }
        ],
        nota: "La federación balear publica únicamente normativa de principiantes " +
              "de 2018 (cuatro niveles) y su protocolo de envío de músicas. No hay " +
              "duración por nivel en esos documentos."
      },
      musica: {
        entrega: "Dropbox (intercambio de ficheros con los clubes)",
        patron: "PROGRAMA-NOMBRE Y APELLIDOS-Club-CATEGORIA-MODALIDAD-Federación",
        ejemplo: "DC-ANA MILLAN GIMENO-CP Utebo-JUVENIL-F-Baleares",
        regla: "En Pruebas de Aptitud y Ascenso el patrón es " +
               "PROGRAMA-NOMBRE Y APELLIDOS-Club-CATEGORIA (AA, AB, AC, AD, ASW, ASD). " +
               "En Campeonatos Autonómicos y Pruebas de Selección se añade " +
               "MODALIDAD y FEDERACIÓN en minúsculas. Programas: DC, DL, OD, DO, " +
               "STD, SWP, SWG, SWC, SWJ. Modalidades: A, SW, F, M, PA, PD, SD.",
        fuente: "Protocolo de envío de músicas 2018 y sucesivas (FPIB)"
      }
    },

    /* ------------------------------------------------------------------ */
    /* VASCA (Pais Vasco): solo datos escolares propios; el general es RFEP */
    vasca: {
      nombre: "Federación Vasca de Patinaje",
      documento: "Reglamento Técnico Escolares Euskadi de Patinaje Artístico 2024-2025 (actualizado 30/11/2024)",
      url_documento: "https://digitalsport-public-docs.s3.fr-par.scw.cloud/web/channels/5bb8a4f2-5b72-477d-904b-bc4dce2c2f0f/docs/39fa2fec-77f5-42b2-85d9-ba65dc6b48eb.pdf",
      niveles: {
        fuente: "Reglamento Técnico Escolares Euskadi 2024-2025 (FVP), apartats 1 (Izarra), 2 (Ametsa), 5 (Dantza) y 6 (Show)",
        estado: "confirmado",
        nombre_modalidad: {
          lliure: "Libre escolar (Izarra)",
          pal: "Patinaje en línea escolar (Ametsa)",
          solo_danza: "Solo Danza escolar (Dantza)",
          show: "Show escolar"
        },
        lliure: [
          { nivell: "1", etiqueta: "Izarra 1", texto: "1'45\" +/- 5\"", objetivo_s: 105, tolerancia_s: 5, min_s: 100, max_s: 110, estado: "confirmado" },
          { nivell: "2", etiqueta: "Izarra 2", texto: "2'15\" +/- 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "3", etiqueta: "Izarra 3", texto: "2'15\" +/- 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "INFANTIL_CADETE", etiqueta: "Izarra Infantil y Cadete", texto: "2'15\" ± 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" }
        ],
        pal: [
          { nivell: "1", etiqueta: "Ametsa 1", texto: "1'45\" +/- 5\"", objetivo_s: 105, tolerancia_s: 5, min_s: 100, max_s: 110, estado: "confirmado" },
          { nivell: "2", etiqueta: "Ametsa 2", texto: "2'15\" +/- 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "3", etiqueta: "Ametsa 3", texto: "2'15\" +/- 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "INFANTIL_CADETE", etiqueta: "Ametsa Infantil y Cadete", texto: "2'15\" ± 5\"", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" }
        ],
        solo_danza: [
          { nivell: "1", etiqueta: "Dantza 1", estado: "pendiente", nota: "Danza obligatoria: City Blues. El reglamento escolar no publica la duración del disco." },
          { nivell: "2", etiqueta: "Dantza 2", estado: "pendiente", nota: "Danza obligatoria: Canasta Tango. Sin duración publicada." },
          { nivell: "3", etiqueta: "Dantza 3", estado: "pendiente", nota: "Danza obligatoria: Tudor Waltz. Sin duración publicada." }
        ],
        show: [
          { nivell: "TEST", etiqueta: "Test Show", texto: "2'30'' ± 5''", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" }
        ],
        nota: "Estos datos son de la modality ESCOLAR 2024-2025. La competición " +
              "general vasca se rige por el reglamento de la RFEP."
      },
      general: {
        estado: "delegado",
        fuente: "Indicado por el usuario de la aplicación (2026-10-02)",
        nota: "En competición general la Federación Vasca aplica el reglamento " +
              "de la RFEP. La web de la FVP (fvpatinaje.eus) es una aplicación " +
              "Next.js: el listado de reglamentos se carga por API y no se puede " +
              "leer desde el servidor."
      }
    },

    /* ------------------------------------------------------------------ */
    /* ARAGONESA (FARPA) — Reglamento Competiciones 2026 */
    aragonesa: {
      nombre: "Federación Aragonesa de Patinaje",
      documento: "Reglamento para las Competiciones de Patinaje Artístico de la Federación Aragonesa 2026",
      url_documento: "https://fearpa.com/download/reglamentos/patinaje_artistico_/2026/2026-REGLAMENTO-FAP-v2.pdf",
      niveles: {
        fuente: "Reglamento Competiciones FAP 2026, apartado «NIVELES» — «Todos los niveles tienen un margen de +/- 10''»",
        estado: "confirmado",
        nombre_modalidad: { lliure: "Libre — Niveles" },
        lliure: [
          { nivell: "1", etiqueta: "Nivel 1", texto: "1'45'' (solo años de nacimiento 2019 y 2020)", objetivo_s: 105, tolerancia_s: 10, min_s: 95, max_s: 115, estado: "confirmado",
            nota: "Componentes a valorar: Skating Skills y Performance." },
          { nivell: "2", etiqueta: "Nivel 2", texto: "1'45''", objetivo_s: 105, tolerancia_s: 10, min_s: 95, max_s: 115, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "2'00''", objetivo_s: 120, tolerancia_s: 10, min_s: 110, max_s: 130, estado: "confirmado" },
          { nivell: "4", etiqueta: "Nivel 4", texto: "2'15''", objetivo_s: 135, tolerancia_s: 10, min_s: 125, max_s: 145, estado: "confirmado" },
          { nivell: "5", etiqueta: "Nivel 5", texto: "2'15''", objetivo_s: 135, tolerancia_s: 10, min_s: 125, max_s: 145, estado: "confirmado", nota: "Componentes: Skating Skills, Transiciones y Performance." },
          { nivell: "6", etiqueta: "Nivel 6", texto: "2'15''", objetivo_s: 135, tolerancia_s: 10, min_s: 125, max_s: 145, estado: "confirmado", nota: "En este nivel no se permiten los saltos Toe loop y Salchow." }
        ],
        nota: "Los seis niveles tienen el mismo margen de +/- 10 segundos. " +
              "Para competir en Categoría B hacen falta mínimos del Nivel 6 o " +
              "haber sido Alevín el año anterior."
      },
      categorias: {
        estado: "confirmado",
        fuente: "Reglamento Competiciones FAP 2026, apartado de categorías (programa LARGO del reglamento World Skate Promocional)",
        nota: "Competición de un único programa largo. Infantil y Cadete: INTERMEDIATE. Juvenil, Junior y Senior: BASIC. Para Categoría B: mínimo del Nivel 6 o haber sido Alevín el año anterior.",
        "Infantil": d("INFANTIL – INTERMEDIO (2:45 minutos +/- 10 segundos)", 165, 10),
        "Cadete": d("CADETE – INTERMEDIO (2:45 minutos +/- 10 segundos)", 165, 10),
        "Juvenil": d("BASIC (2:45 minutos +/- 10 segundos)", 165, 10),
        "Junior": d("BASIC (2:45 minutos +/- 10 segundos)", 165, 10),
        "Senior": d("BASIC (2:45 minutos +/- 10 segundos)", 165, 10)
      }
    },

    /* ------------------------------------------------------------------ */
    /* CASTILLA Y LEON (FPCyL) — Reglamento Técnico 2025 */
    castilla_leon: {
      nombre: "Federación de Patinaje Castilla y León",
      documento: "Reglamento Técnico de Patinaje Artístico Castilla y León 2025",
      url_documento: "https://www.fpcyl.es/wp-content/uploads/2018/10/REGLAMENTO-TECNICO-CASTILLA-Y-LEON-2025.pdf",
      niveles: {
        fuente: "Reglamento Técnico de Patinaje Artístico CyL 2025, apartados «NIVEL … LIBRE INDIVIDUAL», «NIVEL … PAREJAS ARTISTICO», «NIVEL … PAL» y danas de Solo Dance",
        estado: "confirmado",
        nombre_modalidad: {
          lliure: "Libre individual",
          parejaias: "Parejas Artístico",
          pal: "PAL (patinaje en línea)"
        },
        lliure: [
          { nivell: "1", etiqueta: "Nivel 1", texto: "2 min 15 segundos +/- 5 s.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "2", etiqueta: "Nivel 2", texto: "2 min 15 segundos +/- 5 s.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "2 min 15 segundos +/- 5 s.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" }
        ],
        parejaias: [
          { nivell: "1", etiqueta: "Nivel 1", texto: "2 minutos 30 seg. (+/- 5 seg.)", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" },
          { nivell: "2", etiqueta: "Nivel 2", texto: "2 minutos 30 seg. (+/- 5 seg.)", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "2 minutos 30 seg. (+/- 5 seg.)", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" }
        ],
        pal: [
          { nivell: "1", etiqueta: "Nivel 1", texto: "2 min 15 segundos +/- 5 s.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "2", etiqueta: "Nivel 2", texto: "2 min 15 segundos +/- 5 s.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" },
          { nivell: "3", etiqueta: "Nivel 3", texto: "2 min 15 segundos +/- 5 s.", objetivo_s: 135, tolerancia_s: 5, min_s: 130, max_s: 140, estado: "confirmado" }
        ],
        nota: "La penalización por duración inferior es de 0,5 puntos por cada " +
              "10 segundos de menos. El reglamento 2025 es de la temporada anterior: " +
              "revisar si la FPCyL publica la versión 2026-2027."
      },
      categorias: {
        estado: "confirmado",
        fuente: "Reglamento Técnico CyL 2025, apartado de categorías por edad",
        nota: "Equivalencia de categorías (WS Promocional): " +
              "Libre: Tots (Benjamín) Intermediate, Minis (Alevín) Intermediate, " +
              "Espoir (Infantil) Intermediate, Cadet (Cadete) Intermediate, " +
              "Juvenil/Junior/Senior → Senior, Junior, Youth Intermediate. " +
              "Solo Danza: Alevín Minis Intermediate, Infantil Espoir Intermediate, " +
              "Cadete-Juvenil Youth Intermediate, Junior-Senior Junior Intermediate.",
        solo_danza_danzas: "Niveles de Solo Dance con danza obligatoria: " +
                           "«AND FOXTROT» (pág. 21 WS Dance and Solo Dance), " +
                           "«CARLOS TANGO» (pág. 63) y «G-REGGAE» (pág. 154); " +
                           "para la otra modalidad de Solo Dance: págs. 25, 60 y 154."
      }
    },

    /* ------------------------------------------------------------------ */
    /* CANARIAS — Reglamento General 2026 (FCP) */
    canarias: {
      nombre: "Federación Canaria de Patinaje",
      documento: "Reglamento General 2026 (Federación Canaria de Patinaje)",
      url_documento: "https://www.fcpatinaje.org/docs-categoria/circulares",
      niveles: {
        fuente: "Reglamento General 2026 (FCP) — duraciones por categoría de edad",
        estado: "confirmado",
        nombre_modalidad: { lliure: "Libre" },
        lliure: [
          { nivell: "Benjamín", etiqueta: "Benjamín", texto: "2:00 minutos +/- 5 segundos", objetivo_s: 120, tolerancia_s: 5, min_s: 115, max_s: 125, estado: "confirmado" },
          { nivell: "Alevín", etiqueta: "Alevín", texto: "2:15 minutos +/- 10 segundos", objetivo_s: 135, tolerancia_s: 10, min_s: 125, max_s: 145, estado: "confirmado" },
          { nivell: "Infantil", etiqueta: "Infantil", texto: "2:45 minutos +/- 10 segundos", objetivo_s: 165, tolerancia_s: 10, min_s: 155, max_s: 175, estado: "confirmado" },
          { nivell: "Cadete", etiqueta: "Cadete", texto: "2:45 minutos +/- 10 segundos", objetivo_s: 165, tolerancia_s: 10, min_s: 155, max_s: 175, estado: "confirmado" },
          { nivell: "Juvenil", etiqueta: "Juvenil", texto: "Junior, Juvenil y Senior desde 3:00 +/- 10 segundos", objetivo_s: 180, tolerancia_s: 10, min_s: 170, max_s: 190, estado: "confirmado", nota: "El reglamento dice «desde 3:00 +/- 10»: objetivo 180 s con el rango del propio texto." },
          { nivell: "Junior", etiqueta: "Junior", texto: "Junior, Juvenil y Senior desde 3:00 +/- 10 segundos", objetivo_s: 180, tolerancia_s: 10, min_s: 170, max_s: 190, estado: "confirmado", nota: "Mismo apartado que Juvenil." },
          { nivell: "Senior", etiqueta: "Senior", texto: "Junior, Juvenil y Senior desde 3:00 +/- 10 segundos", objetivo_s: 180, tolerancia_s: 10, min_s: 170, max_s: 190, estado: "confirmado", nota: "Mismo apartado que Juvenil y Junior." }
        ],
        nota: "Canarias compite además por niveles (L1-L8 en el Ranking R8) con " +
              "duraciones propias por nivel (p. ej. «NIVEL L8 - Duración 2'30 +/- 10»); " +
              "el listado completo de niveles queda pendiente de confirmar."
      }
    },

    /* ------------------------------------------------------------------ */
    /* ANDALUZA — Normativa General Andalucía 2026 (FAP) */
    andaluza: {
      nombre: "Federación Andaluza de Patinaje",
      documento: "Normativa General de Andalucía 2026 (FAP)",
      url_documento: "https://www.fapatinaje.org",
      niveles: {
        fuente: "Normativa General Andalucía 2026 (FAP) — apartados «CATEGORÍA ALEVÍN, INFANTIL Y CADETE» y «CATEGORÍA JUVENIL, JUNIOR Y SENIOR»",
        estado: "confirmado",
        nombre_modalidad: { lliure: "Libre" },
        lliure: [
          { nivell: "Alevín", etiqueta: "Alevín", texto: "2,40 minutos +/- 10 seg.", objetivo_s: 160, tolerancia_s: 10, min_s: 150, max_s: 170, estado: "confirmado" },
          { nivell: "Infantil", etiqueta: "Infantil", texto: "2,40 minutos +/- 10 seg.", objetivo_s: 160, tolerancia_s: 10, min_s: 150, max_s: 170, estado: "confirmado" },
          { nivell: "Cadete", etiqueta: "Cadete", texto: "2,40 minutos +/- 10 seg.", objetivo_s: 160, tolerancia_s: 10, min_s: 150, max_s: 170, estado: "confirmado" },
          { nivell: "Juvenil", etiqueta: "Juvenil", texto: "2,40 minutos +/- 10 seg.", objetivo_s: 160, tolerancia_s: 10, min_s: 150, max_s: 170, estado: "confirmado" },
          { nivell: "Junior", etiqueta: "Junior", texto: "2,40 minutos +/- 10 seg.", objetivo_s: 160, tolerancia_s: 10, min_s: 150, max_s: 170, estado: "confirmado" },
          { nivell: "Senior", etiqueta: "Senior", texto: "2,40 minutos +/- 10 seg.", objetivo_s: 160, tolerancia_s: 10, min_s: 150, max_s: 170, estado: "confirmado" }
        ],
        nota: "Andalucía remite al reglamento técnico de World Skate (modalidad " +
              "libre) en todo lo no reglamentado en sus apartados de categoría."
      }
    },

    /* CATALUNA — ya codificada; se mantiene aquí como fuente única */
    catalana: {
      nombre: "Federació Catalana de Patinatge",
      documento: "Bases de Competició de Lliure 2025-2026 (FCP) y Bases 2026-2027",
      url_documento: "https://www.fcpatinatge.cat/disciplines/patinatge-artistic/catalunya-bases-de-competicio/",
      niveles: {
        fuente: "Bases Lliure FCP 2025-2026 — títulos de las secciones §15.2-15.11 (texto completo del PDF)",
        estado: "confirmado",
        lliure: [
          { nivell: 1, texto: "1'40\"±5\"", objetivo_s: 100, tolerancia_s: 5, min_s: 95, max_s: 105, estado: "confirmado" },
          { nivell: 2, texto: "1'40\"±5\"", objetivo_s: 100, tolerancia_s: 5, min_s: 95, max_s: 105, estado: "confirmado" },
          { nivell: 3, texto: "2'00\"±5\"", objetivo_s: 120, tolerancia_s: 5, min_s: 115, max_s: 125, estado: "confirmado" },
          { nivell: 4, texto: "2'00\"-2'15\"", objetivo_s: null, min_s: 120, max_s: 135, estado: "confirmado" },
          { nivell: 5, texto: "2'30\"±5\"", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" },
          { nivell: 6, texto: "2'30\"±5\"", objetivo_s: 150, tolerancia_s: 5, min_s: 145, max_s: 155, estado: "confirmado" },
          { nivell: 7, texto: "2'35\"±5\"", objetivo_s: 155, tolerancia_s: 5, min_s: 150, max_s: 160, estado: "confirmado" },
          { nivell: 8, texto: "3'00\"±10\"", objetivo_s: 180, tolerancia_s: 10, min_s: 170, max_s: 190, estado: "confirmado" },
          { nivell: 9, texto: "3'15\"±10\"", objetivo_s: 195, tolerancia_s: 10, min_s: 185, max_s: 205, estado: "confirmado" },
          // El reglamento NO tiene un «Nivell 10». Los niveles numerados van del
          // 1 al 9, y el siguiente es el «Nivell Superior WS», que tiene otro
          // nombre propio. Antes se guardaba como nivel 10, que era un número
          // inventado por esta app.
          { nivell: "Superior WS", etiqueta: "Nivell Superior WS", texto: "—",
            estado: "pendiente",
            nota: "§15.11 «Categories i valors WS»: se aplican categorías y valores World Skate; duración local no publicada.",
            nota_clave: "reglamento.etqLliureSuperiorNota" }
        ],
        solo_dance: [
          { nivell: "1", etiqueta: "Nivell 1", texto: "1:35 ± 5\"", objetivo_s: 95, tolerancia_s: 5, min_s: 90, max_s: 100, estado: "confirmado",
            nota: "Danza obligatoria: CITY BLUES (2 secciones = 1 vuelta). Secuencia artística máx. nivel 1.",
            nota_clave: "reglamento.etqSdN1Nota" },
          { nivell: "2", etiqueta: "Nivell 2", texto: "2:10 ± 5\"", objetivo_s: 130, tolerancia_s: 5, min_s: 125, max_s: 135, estado: "confirmado",
            nota: "Danza obligatoria: Carlos Tango (2 secciones = 1 vuelta). Secuencia de pasos máx. nivel 2.",
            nota_clave: "reglamento.etqSdN2Nota" },
          { nivell: "3", etiqueta: "Nivell 3", texto: "2:40 ± 5\"", objetivo_s: 160, tolerancia_s: 5, min_s: 155, max_s: 165, estado: "confirmado",
            nota: "Danza obligatoria: Olympic Foxtrot (2 secciones = 1 vuelta). Traveling máx. nivel 2, 15 s.",
            nota_clave: "reglamento.etqSdN3Nota" },
          { nivell: "4", etiqueta: "Nivell 4", texto: "2:45 ± 10\"", objetivo_s: 165, tolerancia_s: 10, min_s: 155, max_s: 175, estado: "confirmado",
            nota: "Danza obligatoria: Easy Paso Solo (Sección 1 = media vuelta). Pasos máx. nivel 4 (40 s), traveling máx. nivel 3 (15 s), giros máx. nivel 3.",
            nota_clave: "reglamento.etqSdN4Nota" },
          { nivell: "SUPERIOR_WS", etiqueta: "Nivell Superior WS", estado: "pendiente",
            nota: "«El nivell Superior WS es regirà per la normativa de WS, amb les seves categories i valors» (apartado 8.2.5). Categorías WS: Benjamí, Aleví, Infantil, Cadete, Juvenil, Júnior, Sènior. No hay duración local publicada.",
            nota_clave: "reglamento.etqSdSuperiorNota" }
        ],
        xou: {
          niveles: [1, 2, 3, 4],
          estado: "confirmado",
          evidencia: "«Copa Catalunya Xous nivells 1 I 2», «COPA CATALUNYA XOUS, 3 i 4», «Campionat Catalunya Xous nivell 4» (calendario FCP 2025-2026).",
          evidencia_clave: "reglamento.etqXouEvidenciaNota"
        },
        planned: {
          texto: "Lliure §7.5: planned program obligatorio del Nivell 8 al 10; " +
                 "2 copias impresas en DIN-A4 a la mesa de competición al acceder " +
                 "al recinto, antes del entrenamiento oficial. Solo Dance §3: " +
                 "planned program obligatorio en TODOS los niveles (del 1 al " +
                 "Superior WS), 2 copias impresas DIN-A4 en la mesa de competición " +
                 "antes del entrenamiento oficial.",
          texto_clave: "reglamento.etqPlannedRequisitos",
          estado: "confirmado",
          codigos_elementos: "§3: 1 Secuencia danza obligatoria (Pattern) · 2 Secuencia de traveling (STr) · " +
                            "3 Secuencia de giros (SGi) · 4 Secuencia de pasos (SPa) · " +
                            "5 Secuencia artística (SAr). A la izquierda de cada código, el tiempo de inicio."
        }
      },
      solo_dance_fuente: "Bases de Competició de Solo Dance, Temporada 2026-2027 " +
                        "(FCP) v3, versión 26/06/2026 — apartats 3 (planned program), " +
                        "8.2 (nivells) y 8.3 (requeriments). Danses obligatòries " +
                        "Solo Dance 2026-2027 (City Blues, Carlos Tango, Olympic " +
                        "Foxtrot, Easy Paso Solo)."
    }
  };
/* Los bloques "categorias", "categorias_libre" y "amateur" se escriben como
   * mapas (llave -> duracion) porque así se leen mejor en el código. El motor
   * necesita listas dentro de "niveles", así que aquí se convierten una sola
   * vez. Sin este paso, esas categorías no aparecerían en el desplegable. */
  function mpg_asegurar_modalidades_categorias() {
    Object.keys(m.autonomicas).forEach(function (idFed) {
      var fed = m.autonomicas[idFed];
      if (!fed || !fed.niveles || !fed.categorias) return;
      fed.niveles.nombre_modalidad = fed.niveles.nombre_modalidad || {};
      fed.niveles.nombre_modalidad.categorias = "Por categoría de edad";

      var lista = [];
      Object.keys(fed.categorias).forEach(function (cat) {
        var v = fed.categorias[cat];
        if (v && typeof v === "object" && (v.objetivo_s !== undefined ||
            v.max_s !== undefined || v.estado)) {
          var fila = { nivell: cat, etiqueta: cat };
          Object.keys(v).forEach(function (k) { fila[k] = v[k]; });
          lista.push(fila);
        }
      });
      if (lista.length) fed.niveles.categorias = lista;
    });
  }

  mpg_asegurar_modalidades_categorias();
})();