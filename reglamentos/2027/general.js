/* Reglamento 2027 — datos GENERALES (World Skate, jul-2026).
 * Datos extraídos de fuentes oficiales; nada inventado. */
(function () {
  var m = MDS.regl.base("2027");

  m.meta = {
    temporada: "2027",
    version: "World Skate — Artistic Technical Rules 2027 (UPDATE: JULY 2026)",
    organizacion: "World Skate — Artistic Technical Commission",
    estado: "oficial_publicado",
    fecha_consulta: "2026-10-02",
    categorias: ["Senior", "Junior", "Cadet", "Youth", "Espoir", "Minis", "Tots"],
    categorias_estado: "confirmado",
    categorias_excluidas: ["Basic", "Intermediate"],
    categorias_excluidas_motivo:
      "Decisión de producto: Basic e Intermediate quedan fuera del alcance."
  };

  var URL_CAT =
    "https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html";

  /* Las 13 descargas oficiales de la temporada 2027, verificadas en el índice
   * de World Skate el 04-10-2026. Cada una con su tipo:
   *   "disciplina" = un documento por disciplina (son las ramas del mapa)
   *   "comun"     = norma transversal, NO es una disciplina
   *
   * Antes faltaban cuatro: Inline 2027 (que es el documento del que salen los
   * datos de PAL), Elements Value 2027, Promotional 2027 y Dance and Solo
   * Dance Book 2027. Sin Inline registrada, la pantalla de Fuentes no decía
   * de dónde venían los datos de PAL.
   *
   * Elements Value 2027 aparece con título en el índice pero SIN enlace de
   * descarga, así que se apunta al índice (donde sí se ve) y se dice: no se
   * inventa una URL de PDF que no existe. */
  var TIPO = {
    "General 2027": "comun",
    "Elements Value 2027": "comun",
    "Promotional 2027": "comun",
    "Style Dance Medleys 2027": "comun",
    "Dance and Solo Dance Book 2027": "comun",
    "Dance and Solo Dance Book 2027 (Dances ONLY)": "comun",
    "Free 2027": "disciplina",
    "Pairs 2027": "disciplina",
    "Dance 2027": "disciplina",
    "Solo Dance 2027": "disciplina",
    "Quartets 2027": "disciplina",
    "Show 2027": "disciplina",
    "Precision 2027": "disciplina",
    "Inline 2027": "disciplina"
  };

  [
    ["Artistic Technical Rules 2027 (índice de documentos)", URL_CAT, "indice"],
    ["General 2027", URL_CAT + "?download=8972%3Ageneral-2027-official-regulation-artistic"],
    ["Elements Value 2027", URL_CAT,
     "comun", "Aparece con título en el índice oficial pero sin enlace de descarga propio; se apunta al índice."],
    ["Free 2027", URL_CAT + "?download=8971%3Afree-2027-official-regulation-artistic"],
    ["Pairs 2027", URL_CAT + "?download=8974%3Apairs-2027-official-regulation-artistic"],
    ["Dance 2027", URL_CAT + "?download=8969%3Adance-2027-official-regulation-artistic"],
    ["Solo Dance 2027", URL_CAT + "?download=8979%3Asolo-dance-2027-official-regulation-artistic"],
    ["Style Dance Medleys 2027", URL_CAT + "?download=8980%3Astyle-dance-medleys-2027-official-regulation-artistic"],
    ["Quartets 2027", URL_CAT + "?download=8977%3Aquartets-2027-official-regulation-artistic"],
    ["Show 2027", URL_CAT + "?download=8978%3Ashow-2027-official-regulation-artistic"],
    ["Precision 2027", URL_CAT + "?download=8975%3Aprecision-2027-official-regulation-artistic"],
    ["Inline 2027", URL_CAT + "?download=8973%3Ainline-2027-official-regulation-artistic"],
    ["Promotional 2027", URL_CAT + "?download=8976%3Apromotional-2027-official-regulation-artistic"],
    ["Dance and Solo Dance Book 2027", URL_CAT + "?download=8986%3Adance-and-solo-dance-book-2027-official-regulation-artistic"],
    ["Dance and Solo Dance Book 2027 (Dances ONLY)", URL_CAT + "?download=8970%3Adance-and-solo-dance-book-2027-dances-only-official-regulation-artistic"],
    ["RFEP — Reglamentos (España)", "https://fep.es/federacion/reglamentos", "fuente"]
  ].forEach(function (par) {
    MDS.regl.fuente("2027", {
      titulo: par[0] + (par[0].indexOf("— Official Regulation Artistic") >= 0
                        ? " — Official Regulation Artistic" : ""),
      url: par[1],
      fecha_consulta: "2026-10-02",
      estado: "confirmado",
      tipo: par[2] || TIPO[par[0]] || "disciplina",
      nota: par[3] || ""
    });
  });

  m.reglas_musicales = [
    {
      id: "MUS-01",
      texto: "La música con palabra hablada (narración) solo puede usarse " +
             "como máximo dos veces en el programa, al principio y/o al " +
             "final, y cada vez durante un máximo de 10 segundos.",
      fuente: "General 2027 §3.10",
      estado: "confirmado",
      /* La clave de la modalidad Inline/PAL es «pal», no «inline»: «inline» es
         el nombre del documento oficial (Inline 2027), no la clave interna.
         Con «inline» aquí la regla NUNCA llegaba a PAL, que es justo la
         disciplina de la que sale el documento. Se corrigió el 04-10-2026. */
      aplicable_a: ["libre", "parejas", "solo_danza", "parejas_danza",
                    "cuartetos", "precision", "pal"]
    },
    {
      id: "MUS-02",
      texto: "Desvío de duración (por debajo del mínimo o por encima del " +
             "máximo): penalización de 0,5 puntos por cada 10 segundos o " +
             "fracción. El tiempo va del primer al último movimiento.",
      fuente: "General 2027 §3.10",
      estado: "confirmado",
      aplicable_a: "todas"
    },
    {
      id: "MUS-03",
      texto: "Desde la salida de la música hasta el primer movimiento no " +
             "puede pasar más de 10 segundos (penalización 0,5).",
      fuente: "General 2027 §3.10",
      estado: "confirmado",
      aplicable_a: "todas"
    },
    {
      id: "MUS-04",
      texto: "La música no puede contener mensajes políticos, " +
             "religiosos o discriminatorios, ni letras ofensivas o " +
             "explícitas (penalización 1,0). Temas sexualmente " +
             "explícitos o inapropiados para la edad también pueden " +
             "ser penalizados.",
      fuente: "General 2027 §3.10",
      estado: "confirmado",
      aplicable_a: "todas"
    },
    {
      id: "MUS-05",
      texto: "Música de competición en USB, formato WAV o MP3 (copia de respaldo por programa).",
      fuente: "General 2027 §3.11",
      estado: "confirmado",
      aplicable_a: "todas"
    },
    {
      id: "MUS-06",
      texto: "Show y Cuartetos: se admiten hasta 15 segundos de música " +
             "antes del primer movimiento (deducción 0,5 si se excede).",
      fuente: "Show 2027 / Quartets 2027",
      estado: "confirmado",
      aplicable_a: ["show", "cuartetos"],
      nota: "General 2027 §3.10 indica 10 s para todas las disciplinas; " +
            "Show/Quartets 2027 fijan 15 s. Se aplica el valor de la " +
            "disciplina concreta."
    },
    {
      id: "MUS-07",
      texto: "Danzas: el número de tiempos de apertura no puede superar " +
             "24 beats (penalización 0,5).",
      fuente: "Dance 2027 / Solo Dance 2027",
      estado: "confirmado",
      aplicable_a: ["parejas_danza", "solo_danza"]
    },
    {
      id: "MUS-08",
      texto: "Pattern Dance Sequence: el BPM de la música debe mantenerse " +
             "dentro de ±2 BPM del requerido y ser constante durante toda " +
             "la secuencia; antes/después el tempo es libre.",
      fuente: "Dance 2027 / Solo Dance 2027",
      estado: "confirmado",
      aplicable_a: ["parejas_danza", "solo_danza"]
    }
  ];

  MDS.regl.pendiente(
    "2027",
    "RFEP (España): las bases/reglamentos de patinaje artístico 2027 aún " +
    "no están publicados (fep.es muestra las bases T-2026). Al crear un " +
    "proyecto 2027 en España, la aplicación de la federación queda pendiente.",
    "https://fep.es/federacion/reglamentos"
  );
  MDS.regl.pendiente(
    "2027",
    "Requirements Document 2027 (ritmo anual exigido para el Pattern Dance " +
    "Sequence y lista de elementos que cambian cada año): pendiente de localizar."
  );
  MDS.regl.pendiente(
    "2027",
    "Dance and Solo Dance Book 2027 (especificaciones de danzas " +
    "obligatorias y BPM requeridos): pendiente de extracción."
  );
})();
