/* Reglamento 2027 — NOMENCLATURA de archivos de música y programas.
 * Datos extraídos textualmente de fuentes oficiales (nada inventado):
 *  - RFEP, Bases T-2027 «2027-BASES-Y-CALENDARIO_1.pdf» (01/07/2026): §4.11,
 *    §4.12 y §7.7 (§4.11 idéntico en Bases T-2026).
 *  - World Skate, General 2027 §2.5 (naming internacional).
 *  - Bases Lliure FCP 2025-2026 (Versió 24/11/2025): §§7.5, 7.6.1 y 15.2-15.11.
 *  - Reglamento General Canarias 2026; Protocolo Baleares 2018; Normativa
 *    P.A. Gallega 2019; Copa Euskadi 2019; circulares RFEP CIR039-26 y CiIR055-26.
 * Lo no confirmado queda con estado "pendiente" (tag SWC-, FPCV, etc.). */
(function () {
  var m = MDS.regl.base("2027");
  var FECHA = "2026-10-02";

  m.nomenclatura = {

    /* ---------- Internacional (World Skate) ---------- */
    internacional: {
      fuente: "General 2027 — Official Regulation Artistic (World Skate) §2.5",
      url: "https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html",
      fecha_consulta: FECHA,
      estado: "confirmado",
      patron: "Skater Name_Last Name – Category (junior/senior) – Modality – short/long program…",
      nota: "Show/Precision: grupo + título."
    },

    /* ---------- RFEP (nacional) ---------- */
    rfep: {
      fuente: "RFEP — Bases T-2027 «2027-BASES-Y-CALENDARIO_1.pdf» (01/07/2026) §4.11",
      fuente_complementaria: [
        "Bases T-2026 §4.11 «PROTOCOLO PARA EL ENVÍO DE MÚSICAS» (idéntico)",
        "Circular CIR039-26 (14/04/2026) — Content Sheets 2026",
        "Circular CiIR055-26 (07/05/2026) — Músicas Style Dance 2026"
      ],
      url: "https://fep.es/federacion/reglamentos",
      fecha_consulta: FECHA,
      estado: "confirmado",

      audio: {
        texto: "Archivos de música en formato MP3: 44100 Hz (tipo de muestra) a 32 bits y 192 o 128 Kbps (como velocidad).",
        formato: "MP3",
        sample_rate_hz: 44100,
        bits: 32,
        bitrate_kbps: [192, 128],
        silencio_max_s: 3,
        silencio_texto: "Las músicas pueden contener un máximo de 3 segundos en blanco antes del inicio y al final de la grabación.",
        estado: "confirmado"
      },

      patron: "PROGRAMA-NOMBRE-CLUB-CATEGORÍA-MODALIDAD-FEDERACIÓN.mp3",
      campos: [
        {
          campo: "PROGRAMA",
          regla: "Indicador del programa (ejercicio) al que corresponde la música. En MAYÚSCULAS.",
          tags: [
            { tag: "DC", significado: "Disco Corto (Libre, Pal y Parejas de Artístico)" },
            { tag: "DL", significado: "Disco Largo/Libre (Libre, Pal, Parejas de Artístico, Parejas Danza y Solo Danza)" },
            { tag: "DO", significado: "Las Danzas Obligatorias (DO), en posesión del CNPA, serán las habituales" },
            { tag: "ST", significado: "Style Danza (Parejas Danza y Solo Danza)" }
          ]
        },
        {
          campo: "NOMBRE",
          regla: "Opción a) Nombre y apellidos del participante (Libre, Pal y Solo Danza) MAYÚSCULA. Opción b) Nombre y 1er apellido del participante Femenino y Nombre y 1er apellido del participante Masculino (Parejas Danza y Parejas Artístico) MAYÚSCULA."
        },
        {
          campo: "CLUB",
          regla: "Nombre completo del Club tal y como está inscrito oficialmente en el Registro de Entidades Deportivas (para evitar errores)."
        },
        {
          campo: "CATEGORÍA",
          regla: "La categoría de cada patinador. En letra MAYÚSCULA."
        },
        {
          campo: "MODALIDAD",
          regla: "La modalidad de cada inscripción en letra MAYÚSCULA.",
          tags: [
            { tag: "FREE-F", significado: "Libre Femenino" },
            { tag: "FREE-M", significado: "Libre Masculino" },
            { tag: "PAL-F", significado: "Pal Femenino" },
            { tag: "PAL-M", significado: "Pal Masculino" },
            { tag: "SD-F", significado: "Solo Danza Femenino" },
            { tag: "SD-M", significado: "Solo Danza Masculino" },
            { tag: "PA", significado: "Parejas de Artístico" },
            { tag: "PD", significado: "Parejas de Danza" }
          ]
        },
        {
          campo: "FEDERACIÓN",
          regla: "Nombre de la Federación Autonómica a la que pertenezca, en letras minúsculas."
        }
      ],
      ejemplos: [
        "DC-ANA MILLÁN GIMENO-CP Utebo-JUVENIL-FREE-F-Aragonesa.mp3",
        "ST-ANA MILLÁN GIMENO-CP Utebo-JUVENIL-SD-F-Aragonesa.mp3",
        "DC-MARTA JIMENEZ y JOAN ARQUES-Reus Deportiu-SENIOR-PA Catalana.mp3"
      ],

      documentos: {
        regla: "Etiquetas para los archivos de documentación (mismo patrón de nombre que la música).",
        tags: [
          { tag: "FOT", significado: "Foto carnet: archivo .jpg, tamaño fotografía de carné." },
          { tag: "DNI", significado: "Foto DNI: archivo .jpg, captura cara delantera DNI." },
          { tag: "PAS", significado: "Pasaporte: foto archivo .jpg, captura documento Pasaporte." },
          { tag: "LIC", significado: "Licencia: archivo .jpg, captura de la ficha federativa." },
          { tag: "PLP", significado: "Planned: archivo .pdf, documento pdf con el contenido del programa." },
          { tag: "CST", significado: "Certificado Style: archivo .pdf, certificado Style Dance." },
          { tag: "COV", significado: "Certificado Covid: archivo .pdf, si es requerido." },
          { tag: "DOP", significado: "Certificado ANTIDOPING: archivo .pdf, si es requerido." },
          { tag: "CES", significado: "Archivo CESIÓN .pdf, documento firmado por ambas partes, cesión de técnico." },
          { tag: "STR", significado: "Archivo Streaming .pdf. Los cuestionarios para el Streaming también serán obligatorios." }
        ],
        ejemplos: [
          "PAS-ANA MILLÁN GIMENO-CP Utebo-JUVENIL-FREE-F-Aragonesa.jpg",
          "LIC-ANA MILLÁN GIMENO-CP Utebo-JUVENIL-FREE-F-Aragonesa.jpg",
          "PLP-DC-ANA MILLÁN GIMENO-CP Utebo-JUVENIL-FREE-F-Aragonesa.pdf",
          "CST-ANA MILLÁN GIMENO-CP Utebo-JUVENIL-SD-F-Aragonesa.pdf"
        ],
        estado: "confirmado"
      },

      /* §7.7 — Grupos y cuartetos */
      grupos: {
        fuente: "RFEP Bases T-2027 §7.7 «PROTOCOLO PARA EL ENVÍO DE MÚSICAS»",
        fecha_consulta: FECHA,
        patron: "PROGRAMA-TÍTULO-CLUB-FEDERACIÓN.mp3",
        campos: [
          {
            campo: "PROGRAMA",
            regla: "Indicador del programa al que corresponde la música. En MAYÚSCULAS.",
            tags: [
              { tag: "SWP", significado: "Grupo Show Pequeños" },
              { tag: "SWG", significado: "Grupo Show Grandes" },
              { tag: "SCJ", significado: "Cuartetos Júnior" },
              { tag: "SCS", significado: "Cuartetos Sénior" },
              { tag: "SWJ", significado: "Grupos Show Júnior" }
            ]
          },
          { campo: "NOMBRE", regla: "Nombre del Título en MAYÚSCULA." },
          { campo: "CLUB", regla: "Nombre completo del Club inscrito en el Registro de Entidades Deportivas." },
          { campo: "FEDERACIÓN", regla: "Federación Autonómica a la que pertenezca el grupo/cuarteto, en letras minúsculas." }
        ],
        ejemplos: [
          "SWG-EL REGRESO-DOCTOR PATÍN-Madrileña.MP3",
          "SWC-LA PRIMERA ESCENA-CPA Sant Celoni-Catalana.mp3",
          "SWJ-A POR TODAS-CP MURO-C_Valenciana.MP3"
        ],
        estado: "confirmado",
        pendiente_tag: {
          tag: "SWC",
          estado: "pendiente",
          nota: "Aparece en un ejemplo oficial de §7.7 («SWC-LA PRIMERA ESCENA…») pero NO está en la lista de abreviaturas publicada. No se rellena hasta confirmar la fuente."
        }
      },

      /* §4.12 — Planned Programs */
      planned: {
        fuente: "RFEP Bases T-2027 §4.12 «PROTOCOLO PLANNEDS PROGRAMS»",
        texto: "En la página WEB de la R.F.E.P., apartado Competiciones – Documentación Oficial – Content Sheets, están los enlaces para rellenar los Planned Programs (Content Sheets), oficiales de World Skate. Estos formularios son los únicos admitidos en competiciones nacionales, y se entregan por los delegados federativos al C.N.P.A. en las propias instalaciones 30 minutos antes del inicio de los entrenamientos oficiales.",
        /* Circulares con su PDF real, no inventado: los dos enlaces se han
         * descargado del listado oficial de circulares de la RFEP y responden
         * 200 (application/pdf). `url_listado` es la página donde aparecen,
         * por si el PDF se mueve. */
        circulares: [
          {
            codigo: "CIR039-26",
            fecha: "14/04/2026",
            titulo: "Content Sheets 2026",
            texto: "Único formato válido = RFEP Web / Documentación Oficial.",
            url: "https://fep.es/administracio/upload/gestio_arxius/CIR039-26-Content-Sheets-2026-Planned-Programs.pdf",
            url_listado: "https://fep.es/circulares/patinaje-artistico",
            fecha_consulta: FECHA,
            estado: "confirmado"
          },
          {
            codigo: "CiIR055-26",
            fecha: "07/05/2026",
            titulo: "Documento Músicas Style Dance 2026",
            texto: "Certificado BMP Style + Content Sheet como requisitos.",
            url: "https://fep.es/administracio/upload/gestio_arxius/CiIR055-26-Documento-Musicas-Style-Dance-2026.pdf",
            url_listado: "https://fep.es/circulares/patinaje-artistico",
            fecha_consulta: FECHA,
            estado: "confirmado"
          }
        ],
        url: "https://fep.es/competiciones/patinaje-artistico",
        fecha_consulta: FECHA,
        estado: "confirmado",

        /* Content Sheets oficiales: mapeo modalidad/programa → hoja oficial WS.
         * Copias byte-idénticas en content-sheets/ (ver manifest.json). */
        content_sheets: {
          fuente: "RFEP «CONTENT SHEETS 2026» (Documentación Oficial, CIR039-26) → índice oficial World Skate sk8info.org.au/contentsheets.html; WS General 2027 §3.11",
          url: "https://www.sk8info.org.au/contentsheets.html",
          rfep_url: "https://fep.es/administracio/upload/competicio/content_sheets_2026.pdf",
          carpeta: "content-sheets/",
          fecha_consulta: FECHA,
          estado: "confirmado",
          nota: "Documentación Oficial 2027 aún NO publicada en fep.es (02/10/2026): mientras tanto, las hojas 2026 son las únicas admitidas (CIR039-26). Opción de actualización: comparar content-sheets/manifest.json con el índice oficial.",
          mapeo: [
            { modalidad: "libre", programa: "corto",
              archivo: "shortProgramOnlyContent.html", lado_musica: "short",
              nota: "Freeskate — Short Program as 1 page (17/01/2026)." },
            { modalidad: "libre", programa: "largo",
              archivo: "freeProgramOnlyContent13.html", lado_musica: "free",
              nota: "Freeskate — Free Program 13 Elements (27/05/2026, la más reciente). Cubre el máximo de Free 2027: 8 saltos + 2 giras + 1 secuencia = 11 elementos. Variantes oficiales 9/12 en el índice." },
            { modalidad: "libre", programa: "",
              archivo: "shortandfreeProgramContent.html", lado_musica: "por_programa",
              nota: "Freeskate — Short and Free Programs as 1 page (fallback sin programa elegido)." },
            { modalidad: "parejas", programa: "corto",
              archivo: "pairsShortProgramOnlyContent.html", lado_musica: "short",
              nota: "Pairs — Short Program as 1 page." },
            { modalidad: "parejas", programa: "largo",
              archivo: "pairsFreeProgramOnlyContent.html", lado_musica: "free",
              nota: "Pairs — Free Program as 1 page." },
            { modalidad: "parejas", programa: "",
              archivo: "pairsShortAndFreeProgramContent.html", lado_musica: "por_programa",
              nota: "Pairs — Short and Free Programs as 2 pages (fallback sin programa elegido)." },
            { modalidad: "solo_danza", programa: "",
              archivo: "soloStyleAndFreeDanceContent.html", lado_musica: "por_programa",
              nota: "RFEP CIR039-26: en Danza (Solo y Parejas) se usa la opción two segment in 1 page → hoja combinada Style+Free." },
            { modalidad: "parejas_danza", programa: "",
              archivo: "coupleStyleAndFreeDanceContent.html", lado_musica: "por_programa",
              nota: "RFEP CIR039-26: two segment in 1 page → hoja combinada Style+Free." },
            { modalidad: "cuartetos", programa: "",
              archivo: "quartetsContent.html", lado_musica: "unico",
              nota: "Quartets — Quartets Contents as 1 page." },
            { modalidad: "shows", programa: "",
              archivo: null, lado_musica: null, estado: "pendiente",
              nota: "El índice oficial WS (16 hojas) NO incluye hoja para Show y el reglamento Show 2027 no menciona content sheets → pendiente de confirmar con CNPA/RFEP. No se rellena ninguna hoja por analogía." }
          ]
        }
      }
    },

    /* ---------- Federaciones autonómicas ---------- */
    autonomicas: [
      {
        id: "catalana",
        nombre: "Catalana (FCP / Fecapa)",
        formato_propio: true,
        patron: "PROGRAMA–NOM I COGNOMS-Club-CATEGORIA-MODALITAT-GÈNERE-CODI AUTONOMIA",
        ejemplos: [
          "DC-MARTA PUIG ROCA-CP Sants-JUVENIL-FREE-F-catalana (Programa curt)",
          "DL-MARTA PUIG ROCA-CP Sants-JUVENIL-FREE-F-catalana (Programa llarg)"
        ],
        regla: "Los clubs registran la música en formato .mp3 al crear la licencia; hay que seleccionar el tipo de programa en el desplegable. Cambios de música hasta el domingo anterior al campeonato.",
        regla_clave: "reglamento.nom.fcpRegla",
        fuente: "Bases de Competició de Lliure Temporada 2025-2026 (Versió 24/11/2025) §7.6.1",
        url: "https://www.fcpatinatge.cat/disciplines/patinatge-artistic/catalunya-bases-de-competicio/",
        fecha: "2025-11-24",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Nivel y nomenclatura verificados en texto completo. Bases FCP 2026-2027 publicadas (29/09/2026): re-verificar antes de la temporada 2026-2027. Niveles (Lliure, Solo Dance 2026-27 y Xou) en autonomicas.js → catalana.",
        nota_clave: "reglamento.nom.fcpNota"
      },
      {
        id: "canarias",
        nombre: "Canaria (FCP)",
        formato_propio: true,
        patron: "PRUEBA-CATEGORÍA-NOMBRE Y APELLIDOS DEL PATINADOR.mp3",
        ejemplos: [],
        regla: "La música se comparte vía DRIVE de la federación y se lleva en USB a megafonía.",
        fuente: "Reglamento General 2026 — «REGLAMENTO-2026-CORREGIDO-.pdf» (fcpatinaje.org), líneas 2195-2197",
        url: "https://www.fcpatinaje.org/docs-categoria/circulares",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Categorías y duraciones en autonomicas.js → canarias."
      },
      {
        id: "baleares",
        nombre: "Illes Balears",
        formato_propio: true,
        patron_aptitud: "PROGRAMA-NOMBRE-Club-CATEGORIA",
        patron_campeonatos: "…-MODALIDAD-FEDERACIÓN (mismo patrón de la RFEP, añadiendo federación)",
        ejemplos: ["DC-ANA MILLAN GIMENO-CP Utebo-JUVENIL-F-Baleares"],
        tags_programa: ["AA", "AB", "AC", "AD", "ASW", "ASD", "DC", "DL", "OD", "DO", "STD", "SWP", "SWG", "SWC", "SWJ"],
        tags_modalidad: ["A", "SW", "F", "M", "PA", "PD", "SD"],
        fuente: "Protocolo de envío de músicas 2018 y sucesivas + Normativa Pruebas Federativas de Principiantes 2018 (patinajebaleares.com)",
        url: "https://www.patinajebaleares.com/category/federacion/reglamentos/",
        fecha: "2018",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Documentos descargados y revisados el 2026-10-02: son de 2018 (cuatro niveles de principiantes) y la federación no publica duraciones ni reglamento 2026. Niveles en autonomicas.js → baleares (sin duración)."
      },
      {
        id: "gallega",
        nombre: "Gallega (FGP)",
        formato_propio: true,
        patron: "DC-NOMBRE Y APELLIDOS-CLUB-CATEGORÍA",
        tags_programa: ["DC", "DL", "OD", "DO", "SD", "SWP", "SWG", "SWC", "SWJ"],
        fuente: "Normativa Autonómica de Patinaje Artístico 2026 (FGP) — fgpatinaxe.gal",
        url: "https://www.fgpatinaxe.gal/patinaje-artistico-reglamentos",
        fecha: "2026-10-02",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Documento 2026 descargado y revisado (120 páginas). Niveles, categorías, entrega de músicas por Dropbox y Planned Program en autonomicas.js → gallega."
      },
      {
        id: "vasca",
        nombre: "País Vasco (EFPV)",
        formato_propio: true,
        patron: "DC-NOMBRE APELLIDO APELLIDO-NOMBRE CLUB-CATEGORÍA-Federación",
        fuente: "Copa Euskadi 2019 (fvpatinaje.eus) — normativa basada en RFEP",
        fecha: "2019",
        fecha_consulta: FECHA,
        estado: "confirmado"
      },
      {
        id: "castilla_leon",
        nombre: "Castilla y León (FPCyL)",
        formato_propio: false,
        patron: null,
        regla: "Reglamento propio con niveles propios de Libre, Parejas Artístico y PAL (2025). Las categorías se expresan con los nombres y niveles del World Skate Promocional.",
        fuente: "Reglamento Técnico de Patinaje Artístico Castilla y León 2025",
        url: "https://www.fpcyl.es/wp-content/uploads/2018/10/REGLAMENTO-TECNICO-CASTILLA-Y-LEON-2025.pdf",
        fecha: "2025",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Documento 2025 descargado y revisado (18 páginas). Niveles y categorías en autonomicas.js → castilla_leon. Pendiente: comprobar si publican la versión 2026-2027."
      },
      {
        id: "aragonesa",
        nombre: "Aragonesa (FARPA)",
        formato_propio: false,
        patron: null,
        regla: "Reglamento propio con 6 niveles. Sin nomenclatura publicada: las músicas MP3 se envían por Dropbox junto a la inscripción («MUSICAS Y PLANNED PROGRAM»).",
        fuente: "Reglamento para las Competiciones de Patinaje Artístico de la Federación Aragonesa 2026",
        url: "https://fearpa.com/download/reglamentos/patinaje_artistico_/2026/2026-REGLAMENTO-FAP-v2.pdf",
        fecha: "2026",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Documento 2026 descargado y revisado (80 páginas). Niveles 1-6 y categorías en autonomicas.js → aragonesa. La web de la FAP organiza sus ficheros con JavaScript: el PDF se localizó abriendo la web en un navegador."
      },
      {
        id: "andaluza",
        nombre: "Andaluza (FAP)",
        formato_propio: false,
        patron: null,
        regla: "Sin formato propio: normativa autonómica 2026 y protocolo de competiciones descargados, sin coincidencias de nomenclatura → aplica la RFEP.",
        fuente: "web.fapatinaje.org — Normativa autonómica 2026 + Protocolo competiciones",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Categorías y duraciones (2,40 min ± 10 s) en autonomicas.js → andaluza."
      },
      {
        id: "madrileña",
        nombre: "Madrileña (FMP)",
        formato_propio: true,
        patron: null,
        regla: null,
        fuente: "Reglamento General de Patinje Artístico y PAL 2026 (FMP) + Reglamentos PA 2026 por modalidad (Libre, Solo Dance, PAL)",
        url: "https://fmp.es/reglamentos-patinaje/",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Documentos 2026 descargados y revisados (el general estaba escaneado: se le pasó OCR). Niveles de iniciación, categorías Benjamín/B, entrega por intranet y Planned Program en autonomicas.js → madrileña."
      },
      {
        id: "valenciana",
        nombre: "Valenciana (FPCV)",
        formato_propio: true,
        patron: null,
        regla: null,
        fuente: "Reglament Artístic FPCV 2026 (descargado de storage.sidgad.cloud)",
        url: "https://www.fpcv.es/documents-artistic",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Documento 2026 descargado y revisado. El listado de la web se carga por API (sidgad); los PDF están en storage.sidgad.cloud. Niveles de iniciación y edades por categoría en autonomicas.js → valenciana."
      },
      {
        id: "cantabria",
        nombre: "Cántabra (FCP)",
        formato_propio: true,
        patron: "PROGRAMA-NOMBRE Y APELLIDOS -CP CLUB-CATEGORÍA-MODALIDAD-SEXO-FEDERACIÓN",
        ejemplos: ["DC-MARIO FERNÁNDEZ RODRÍGUEZ -CP Santander-CADETE-FREE-M-Cántabra.mp3"],
        tags_programa: ["DC", "DL", "SWP", "SWG", "SCJ", "SCS", "SWJ"],
        tags_modalidad: ["FREE-F", "FREE-M", "PAL-F", "PAL-M", "SD-F", "SD-M", "PA", "PD"],
        fuente: "Reglamento de Patinaje Artístico 2026 (Federación Cántabra de Patinaje)",
        url: "https://www.federacioncantabrapatinaje.es/pa-reglamentos-2026/",
        fecha_consulta: FECHA,
        estado: "confirmado",
        nota: "Documento 2026 descargado y revisado. Niveles D-C-B-A-Certificado en Libre, Parejas de Artístico e Inline, y mínimos TVP por categoría en autonomicas.js → cantabria."
      },
      {
        id: "resto",
        nombre: "Asturiana, Extremeña, Murciana, Navarra, Riojana, Castellana y Manchega, Vasca (País Vasco), Castilla y León, Ceuta",
        formato_propio: null,
        patron: null,
        regla: null,
        fuente: null,
        fecha_consulta: FECHA,
        estado: "pendiente",
        nota: "Sin reglamento descargado todavía: faltan los PDF de estas federaciones. Probablemente delegan en la RFEP, pero NO confirmado — no se rellena. (Vasca y Castilla y León sí tienen web; ver PENDIENTES.md.)"
      }
    ],

    /* ---------- Lista oficial de federaciones de artístico (RFEP) ---------- */
    federaciones_rfep: {
      fuente: "RFEP — Bases 2026, anexo de plazas (18 federaciones de patinaje artístico, sin Melilla)",
      fecha_consulta: FECHA,
      estado: "confirmado",
      lista: ["Andaluza", "Aragonesa", "Asturiana", "Canaria", "Cántabra",
        "Cast. Leonesa", "Cast. Manchega", "Catalana", "Ceuta", "Extremeña",
        "Gallega", "Illes Balears", "Madrileña", "R. Murcia", "Navarra",
        "País Vasco", "Riojana", "Valenciana"],
      nota: "La RFEP reconoce 18 federaciones de artístico (no incluye Melilla)."
    },

    /* ---------- Pendientes de esta capa ---------- */
    pendientes: [
      {
        texto: "Nomenclatura RFEP §7.7: el ejemplo oficial usa «SWC-» pero ese tag no está en la lista publicada de abreviaturas → pendiente de confirmación (no se rellena).",
        clave: "reglamento.nom.pendSwc",
        url: "https://fep.es/federacion/reglamentos",
        estado: "pendiente"
      },
      {
        texto: "FPCV (Valenciana): web tipo portal JS no rastreable → sin confirmar si tiene nomenclatura propia o delega en la RFEP.",
        clave: "reglamento.nom.pendFpcv",
        url: "https://fpcv.es",
        estado: "pendiente"
      },
      {
        texto: "Federaciones sin fuente propia localizada (Asturiana, Cántabra, Extremeña, Murciana, Navarra, Riojana, Cast.-Manchega, Ceuta): probable delegación en RFEP, sin confirmar.",
        clave: "reglamento.nom.pendSinFuente",
        estado: "pendiente"
      },
      {
        texto: "Bases FCP 2026-2027 publicadas (29/09/2026): re-verificar la nomenclatura catalana (§7.6.1) y los niveles (§15) en la versión nueva antes de usarlos en temporada 2026-2027.",
        clave: "reglamento.nom.pendFcp2027",
        url: "https://www.fcpatinatge.cat/disciplines/patinatge-artistic/catalunya-bases-de-competicio/",
        estado: "pendiente"
      },
      {
        texto: "Protocolo Baleares 2018 y normativas Gallega 2019 / Vasca 2019: vigencia 2026 no confirmada.",
        clave: "reglamento.nom.pendVigencia",
        estado: "pendiente"
      },
      {
        texto: "Niveles Solo Dance catalanes: Nivell 6 con indicios en calendario pero sin documento que lo confirme.",
        clave: "reglamento.nom.pendSoloDance",
        estado: "pendiente"
      }
    ]
  };

  /* Los pendientes de nomenclatura también se listan en «Información pendiente». */
  m.nomenclatura.pendientes.forEach(function (p) {
    MDS.regl.pendiente("2027", p.texto, p.url);
  });
})();
