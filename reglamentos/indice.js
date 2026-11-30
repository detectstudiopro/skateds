/* MusicDetectStudio — índice de reglamentos (datos, no código del motor).
 * Este fichero NUNCA cambia al añadir una temporada nueva: solo se añade
 * una entrada aquí y una carpeta reglamentos/<año>/. */
window.MDS = window.MDS || {};
MDS.regl = MDS.regl || {};

MDS.regl.indice = {
  temporadas: [
    {
      id: "2027",
      nombre: "Temporada 2027",
      estado: "oficial_publicado",
      fuente_principal:
        "World Skate — Artistic Technical Rules 2027 (UPDATE: JULY 2026)",
      url:
        "https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html",
      fecha_consulta: "2026-10-02",
      organismo: "World Skate — Artistic Technical Commission",
      ficheros: [
        "general", "libre", "parejas", "parejas_danza",
        "solo_danza", "cuartetos", "shows", "pal",
        "autonomicas", "nomenclatura"
      ],
      rfep: {
        estado: "pendiente",
        nota:
          "RFEP publica las bases T-2026; los reglamentos/bases de patinaje " +
          "artístico 2027 para España aún no están publicados en fep.es.",
        url: "https://fep.es/federacion/reglamentos",
        fecha_consulta: "2026-10-02"
      }
    },
    {
      id: "2026",
      nombre: "Temporada 2026",
      estado: "datos_pendientes",
      fuente_principal: "World Skate — Artistic Technical Rules 2026 / RFEP bases T-2026",
      url: "https://www.worldskate.org/artistic/about/regulations.html",
      fecha_consulta: "2026-10-02",
      organismo: "World Skate / RFEP",
      ficheros: [],
      nota: "Temporada listada; datos aún no cargados en MusicDetectStudio."
    }
  ]
};

/* Contenedor de datos por temporada (lo rellenan reglamentos/<año>/*.js) */
MDS.regl._datos = MDS.regl._datos || {};

MDS.regl.base = function (temporada) {
  var d = MDS.regl._datos[temporada];
  if (!d) {
    d = MDS.regl._datos[temporada] = {
      temporada: temporada,
      meta: null,
      modalidades: {},
      reglas_musicales: [],
      fuentes: [],
      pendientes: []
    };
  }
  return d;
};

MDS.regl.obtener = function (temporada) {
  return MDS.regl._datos[temporada] || null;
};

MDS.regl.fuente = function (temporada, fuente) {
  MDS.regl.base(temporada).fuentes.push(fuente);
};

MDS.regl.pendiente = function (temporada, texto, url) {
  MDS.regl.base(temporada).pendientes.push({
    texto: texto,
    url: url || "",
    fecha_consulta: "2026-10-02",
    estado: "pendiente"
  });
};
