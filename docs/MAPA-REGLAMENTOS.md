# Mapa de Reglamentos — investigación visual y alternativas

**Fecha:** 2026-10-04
**Estado:** investigación hecha. **No implementado.** La decisión es del usuario.

Este documento recoge (1) qué se ha investigates en referencias reales, (2) qué
diagnóstico sale de ellas para el mapa actual de MDS y (3) siete alternativas
concretas, con sus-ventajas, inconvenientes y dificultad. No hay ninguna propuesta
implementada en el código.

Regla del encargo: **solo fuentes públicas**, sin entrar en sistemas internos ni
zonas restringidas. Todo lo que sigue se ha abierto y leído por HTTP público.

---

## 1. El diagnóstico: por qué el mapa actual no convence

Antes de mirar opciones conviene decir qué falla, porque de eso depende qué
pattern sirve y cuál no.

El mapa «Ir a» actual son **19 botones en dos filas**, 8 modalidades nacionales y
11 federaciones autonómicas. El problema no es el color ni la forma de la píldora:
es que **mezcla dos ejes distintos en una sola lista plana**.

| Eje | Qué son |
|---|---|
| **Eje 1 — la disciplina** | Libre, Solo Dance, Parejas Artístico, Parejas Danza, Cuartetos, Shows, Precisión, PAL |
| **Eje 2 — quién lo firma y de dónde** | World Skate, RFEP, y cada federación autónoma |

No son comparables entre sí: «Libre» no es del mismo tipo de cosa que
«Federación Vasca». Además, dentro del eje 1 las etiquetas tampoco son
homogéneas: *Precisión* y *Show* son disciplinas, *Cuartetos* es disciplina y
categoría a la vez, y *PAL* es una variante de Parejas Artístico.

Esto no lo he deducdo yo: es exactamente el fallo que Nielsen Norman Group
describe en *Defining Helpful Filter Categories and Values* (2018). En su estudio
de usabilidad, una participante buscaba «zapatos de playa» y no los encontró
porque estaban bajo el filtro *Estilo* (Gladiator, Flip Flop) y no bajo *Tipo de
artículo*. **Dos categorías que compiten y no son mutuamente excluyentes hacen
que el usuario no encuentre lo que ya está.** La misma guía recomienda etiquetas
concretas y previsibles, y cuando las categorías son jerárquicas, **una jerarquía
dentro de la categoría** en lugar de dos categorías que se solapan.

Y hay un segundo punto: el mapa actual **solo salta a secciones**. No dice en
absoluto qué hay dentro de cada destino, ni cuántas reglas hay, ni si una
federación está verificada o pendiente. Ya lo hace mejor la pantalla de Rangos
(72 rangos, 118 niveles, 158 confirmados, 32 pendientes), y el mapa no lo
replica.

---

## 2. Referencias realmente visitadas

Todas abiertas por HTTP público el 2026-10-04.

### 2.1-sector deporte (el que más nos interesa, y el que menos ha resuelto)

| Fuente | Qué es | Cómo organiza |
|---|---|---|
| World Skate Skateboarding Competition Rules | reglamento oficial | **PDF plano con «TABLE OF CONTENTS» estático**, sin navegación interactiva |
| ISU / US Figure Skating / Special Olympics Sports Rules | reglamentos oficiales | **PDF plano con índice estático** |
| Sidearm Sports (usfigureskating.org) | plataforma de documentos deportivos | único caso del sector con navegación interactiva real |

**Conclusión honesta:** el sector del patinaje y el hockey **no ha resuelto este
problema**. Publica PDF. No hay un patrón del sector que copiar; hay margen de
mejora, pero también ninguna garantía de que lo acclaimed funcione.

### 2.2 NASA (documentación técnica pública)

| Fuente | Hallazgo |
|---|---|
| **NASA Technical Reports Server (NTRS)** | Catálogo de **75.222 documentos** con **15 facetas y recuento en cada una**. Medido sobre su API pública: `center` (15 centros), `organization` (15), `stiType` / `stiTypeDetails` (20 tipos documentales), `subjectCategory` (20 materias), `reportNumber`, `fundingNumber`, `keyword`, `published`/`created` (histograma por fechas), `disseminated`, `distribution`. |
| **NASA Technical Standards System** (standards.nasa.gov) | «Each NASA Technical Standard is assigned to a **Technical Discipline**. Please select the respective link to access that discipline's standards.» Lista numerada de disciplinas: 0000 Documentación y configuración · 1000 Ingeniería de sistemas · 2000 Sistemas, software y sistemas de información · 3000 Factores humanos · 4000 Electrónica · 5000 Estructuras y mecánica · 6000 Materiales y procesos · 7000 Ensayos y análisis · 8000 Seguridad, calidad, fiabilidad · 9000 Operaciones y telemetría · 10000 Construcción. Y **además** una segunda puerta: *Center Standards* (por centro de la NASA). |

Los dos hallazgos transferibles:

1. **NASA separa «quién lo firma» de «de qué trata».** Son dos facetas
   distintas, no una lista mezclada. Es la solución directa al diagnóstico.
2. **Los mismos documentos se ven por disciplina o por centro**, en dos vistas
   paralelas. Es el patrón de *multi-padre* que el sector también recomienda.

### 2.3 Banca y sistemas de pago (documentación pública)

| Fuente | Hallazgo |
|---|---|
| **BIS — Basel Framework** (bis.org) | Estándar → capítulo → **versión**. URLs del tipo `/standard/sco/60/inforce/2019-12-15/published/2019-12-15`. El propio sitio dice: *«many chapters have multiple versions, eg a chapter may have a version that is applicable now and one or more versions that will apply in the future»*. Tiene una vista **`/timeline?standard=SCO&chapter=60`** con las versiones **Future**, **Published** e **in force**. |
| **CPMI/IOSCO — Principios para infraestructuras de los mercados financieros** | **Principios numerados** (24) + **metodología de evaluación** + **plantillas de divulgación** + glosario + anexos. Cada principio se declara cumplible o no, con evidencia. |
| **Adyen API Explorer** (docs.adyen.com) |Jerarquía **capacidad → tema → operación** (`post /sessions`, «Create a payment session») + conmutador de versiones arriba + **«Compare API Versions»**. |
| **Bank of England — base de datos** | Ejes de entrada independientes para el mismo dato: **Topics · Tables · Countries · Financial categories · Economic/industrial sectors**. |
| SWIFT Standards, ISO 20022, EPC SEPA Rulebooks | **No accesibles**: devuelven 403 / cortafuegos. Queda anotado como pendiente, no como hallazgo. |

Los hallazgos transferibles:

3. **BIS separa «el capítulo» de «la versión que me aplica».** Y ofrece las
   versiones futuras al lado de la vigente. MDS tiene exactamente ese problema:
   RFEP 2026 publicado y RFEP 2027 sin publicar, autonómicas de 2018 sin
   re-verificar.
4. **Cada principio se puede marcar de cumplido / pendiente con su evidencia**
   (CPMI). MDS ya tiene `estado` por regla; el patrón es llevarlo a la
   navegación.

### 2.4 Normativa general y documentación técnica

| Fuente | Hallazgo |
|---|---|
| **EUR-Lex — Directorio de legislación** | Descenso por **materia**, un nivel cada vez, con **recuento de actos** en cada nivel («Chapter 01 … 1027»). Nunca se muestran todas las entradas a la vez. |
| **BOE.es — Legislación consolidada** | Migas de pan + ficha de metadatos (publicado, entrada en vigor, departamento, referencia, ELI) + **selector de redacción** («Última actualización publicada el 26/06/2026») + anclas por bloque. |
| **NN/g — filter categories** (2018) | Reglas de filtros: **apropiados, previsibles, sin jerga, priorizados**. Y la jerarquía dentro de la categoría, antes que categorías que compiten. |
| **MDN / Stripe Docs** | Índice lateral fijo con el destino activo resaltado («On this page»). |
| **Mintlify / GitBook / Backstage** | Regla explícita: **un único patrón organizativo en la raíz**, y **pestañas** para líneas de producto paralelas. Lateral multinivel plegable. |
| **Wikipedia** | Índice de dos columnas con sangría por nivel, dentro de una caja. |
| **Flowmapp / Octopus.do** | Mapas de sitio visuales: grafo de nodos con aristas, para planificar arquitectura. |
| **Radial tree** (Semrush Intergalactic, Esri ArcGIS *Radial Tree Layout*, OKVIZ, Syncfusion) | Bibliotecas de diagrama. Su uso real es **analítico** (distribuciones, análisis), no de referencia. |
| **ZUI** (Hornbæk & Bederson, ACM 2003) | Interfaz ampliable: organizar en espacio y escala, zoom y arrastre. La propia literatura documenta sus fallos: **pérdida de orientación, baja descubribilidad y curva de aprendizaje alta**. |

---

## 3. Alternativas

Dificultad: **baja** = reordenar y pintar lo que ya existe · **media** = hay que
calcular datos nuevos (recuentos, filtros) · **alta** = hay que escribir un
motor de disposición y a11y nueva.

---

### P1 · Índice plano en dos columnas

- **Referencias:** Wikipedia, MDN (índice local).
- **Concepto visual:** una caja con borde, dos grupos como título y los
  destinos como lista corriente, sin píldoras.
- **Cómo funciona en MDS:** los mismos 19 destinos, pero como lista de texto en
  dos columnas dentro de una caja. Sigue saltando a la sección.
- **Navegación:** un clic. Sin estado, sin filtros, sin nuevo motor.
- **Ventajas:** es lo más barato de hacer y lo que mejor se lee de un vistazo;
  los nombres largos dejan de cortarse; cabe en muy poco alto.
- **Inconvenientes:** **no arregla el diagnóstico**: sigue mezclando los dos
  ejes. Con 19 entradas y sin subdivisión, no escala a la temporada 2028 con
  más modalidades. Tampoco dice qué hay ni cuánto hay.
- **Dificultad:** baja.

---

### P2 · Descenso por facetas con recuento (tipo EUR-Lex)

- **Referencias:** EUR-Lex Directorio de legislación, NASA NTRS.
- **Concepto visual:** arriba, dos o tres **tarjetas de eje** («Nacional — 8
  modalidades», «Autónómico — 11 federaciones»). Al pulsar una, se entra a su
  lista, y cada elemento muestra su recuento. Nunca se ve todo a la vez.
- **Cómo funciona en MDS:** el mapa deja de ser 19 botones y pasa a ser dos
  rutas. Dentro de cada ruta, cada elemento enseña cuántos apartados, cuántos
  rangos y si tiene algo pendiente.
- **Navegación:** dos clics hasta el destino, pero con **una sola decisión** en
  cada paso (¿nacional o autónomo? ¿qué modalidad?).
- **Ventajas:** resuelve de raíz el diagnóstico, porque **separa los ejes en vez
  de mezclarlos**; no hay scroll infinito; los recuentos dicen qué merece la
  pena abrirse; es el patrón con más autoridad empírica (EUR-Lex lo usa con
  1.027 actos y NASA con 75.222).
- **Inconvenientes:** se pierde la vista de conjunto — no ves las 19 de golpe;
  dos clics en lugar de uno; hay que escribir el cálculo de los recuentos, que
  hoy no existe.
- **Dificultad:** media.

---

### P3 · Disciplina primero, con vista alternativa por organismo

- **Referencias:** **NASA Technical Standards System** (el análogo más cercano
  que existe: catálogo de normas, no de artículos).
- **Concepto visual:** la navegación principal es **por disciplina** — Libre,
  Solo Dance, Parejas Artístico, Parejas Danza, Cuartetos, Shows, Precisión,
  PAL — y dentro de cada una, qué dice el reglamento nacional y qué añade cada
  federación. Debajo, un conmutador **«Ver por organismo»** que da la misma
  información ordenada por quien la firma (World Skate · RFEP · 11
  federaciones).
- **Cómo funciona en MDS:** «Libre» lleva directamente a los rangos, los
  requisitos musicales y la nomenclatura de Libre, y desde ahí se ve qué
  federaciones autonómicas añaden o cambian algo. El conmutador invierte el
  orden sin perder nada.
- **Navegación:** un clic a la disciplina; el conmutador cambia de eje.
- **Ventajas:** **es la estructura que usa la referencia más parecida a lo
  nuestro**; cada usuario llega por el lado que conoce (el patinador por
  disciplina, la federación por organismo); el conmutador resuelve el multi-padre
  sin duplicar datos; y de paso ordena el segundo eje, porque dentro de una
  disciplina ya no se mezclan «nacional» y «autonómico».
- **Inconvenientes:** obliga a decidir el eje principal, y esa decisión es una
  discusión de producto; la etiqueta «disciplina» no es un término que usen los
  patinadores (habría que probar «modalidad» vs «prueba» vs «categoría»);
  el conmutador es un añadido de interfaz que hay que mantener.
- **Dificultad:** media-alta.

---

### P4 · Árbol plegable de tres niveles

- **Referencias:** GitBook / Mintlify / Backstage, *Interaction Design for
  Trees*, NN/g (contra).
- **Concepto visual:** un árbol plegable: `Temporada → Ámbito → Organismo →
  Apartados`, con contadores y iconos de estado (confirmado / pendiente).
- **Cómo funciona en MDS:** se pliega a dos niveles de altura por defecto y se
  despliega donde haga falta. Cada hoja es un estado real del dato, no un
  inventado.
- **Navegación:Plegar y desplegar; clic para saltar.
- **Ventajas:** cabe Mucha información en poco alto; es el patrón que mejor
  escala a infinitas modalidades y apartados; muestra el estado de cada rama.
- **Inconvenientes:** **la propia NN/g sostiene que la navegación plana gana a la
  profunda** (*«flatter navigation is better than deeper navigation»*), y el
  artículo de diseño de árboles avisa de que muchas carpetas hacen la
  exploración más difícil; en móvil se convierte en un acordeón de tres
  niveles; y con 3 niveles por debajo ya nadie recuerda dónde estaba.
- **Dificultad:** media-alta.

---

### P5 · Facetas «¿qué quieres hacer?» (tipo Adyen)

- **Referencias:** Adyen API Explorer, NN/g, y la pantalla de Rangos que ya
  existe en MDS.
- **Concepto visual:** no un mapa de destinos sino de **intenciones**: *¿Cuánto
  dura?* · *¿Cómo se llama el archivo?* · *¿Qué música vale?* · *¿Qué hay
  pendiente?* · *¿De dónde sale esto?*. Cada intención es una columna con sus
  respuestas y su recuento, y cada respuesta lleva a la fuente.
- **Cómo funciona en MDS:** encaja con la regla que ya se cumple
  («el reglamento es un elemento de consulta»): en vez de saltar a una sección,
  se pregunta por lo que se quiere saber. Se apoya en las facetas que ya existen
  en Rangos (confirmados / pendientes + búsqueda).
- **Navegación:** elegir intención → elegir valor → llegar al dato con su fuente.
- **Ventajas:** es el patrón con mejor evidencia empírica para **reducir
  información** (NN/g: *«create a positive feeling of control and choice, even in
  the face of overwhelming numbers of options»*); reutiliza lo ya construido; y
  deja de obligar a elegir entre 19 destinos para conseguir una respuesta.
- **Inconvenientes:** **no es un mapa**, así que no cubre «quiero ver el
  reglamento entero»; exige que el usuario sepa qué quiere (y a veces no lo
  sabe); obliga a escribir las etiquetas de las intenciones, que es la parte
  difícil y es una decisión de producto; duplica parte de la pantalla de Rangos.
- **Dificultad:** media.

---

### P6 · Radial o concéntrico

- **Referencias:** Semrush Intergalactic, Esri ArcGIS *Radial Tree Layout*,
  OKVIZ, Syncfusion.
- **Concepto visual:** el reglamento en el centro y las ramas saliendo en
  círculo, con aristas a los subapartados.
- **Cómo funciona en MDS:** en teoría, un solo golpe de vista con la relación
  jerárquica explícita.
- **Navegación:** clic en un nodo; muy mal hover; zoom si hayRamificar mucho.
- **Ventajas:** es el único que muestra la **jerarquía de verdad** y es
  visualmente distinguible; para uncentre de atención se lee rápido.
- **Inconvenientes — y son serio** revisando las referencias: las tres
  bibliotecas que encontré lo usan para **análisis y planificación**, no para
  encontrar un apartado; las etiquetas largas se aplastan o hay que rotarlas; en
  móvil es inservible; el color pasa a ser el portador de significado, lo que
  rompe el modo día/noche y el acceso para daltónicos; y con los datos de MDS
  (muchos «pendiente», muchos datos sin confirmar) el círculo daría una
  **impresión de completitud que no es cierta** — justo lo que este proyecto no
  puede permitirse.
- **Dificultad:** alta.

---

### P7 · Línea de tiempo de vigencia y estado

- **Referencias:** **BIS Basel Framework** (vista `timeline`, versiones
  *Future* / *in force* / *Published*), **BOE.es** (selector de redacción),
  NASA NTRS (histograma por fechas).
- **Concepto visual:** una línea horizontal con las temporadas y, bajo cada una,
  lo que se sabe de ella: qué documento manda, cuál está pendiente, cuál se ha
  re-verificado y cuándo. Cada bloque con su fecha y su estado.
- **Cómo funciona en MDS:** el mapa deja de ser «dónde está el dato» y pasa a
  ser «**qué normativa me aplica ahora y qué está sin confirmar**». Responde a
  la pregunta que el usuario se hace de verdad y que hoy no tiene respuesta
  visible: RFEP 2026 publicado, RFEP 2027 sin publicar, autonómicas de
  2018/2019/2025 pendientes de re-verificar.
- **Navegación:** un clic en una temporada → su bloque → los destinos. Y al
  revés: desde un destino se ve en qué temporada está y con qué fecha.
- **Ventajas:** **es el único patrón de la lista que ataca el problema real** (la
  duda de qué versión vale) en vez de solo el sitio; hace visible lo pendiente,
  que es una regla del proyecto; y de paso ordena la pantalla «Información
  pendiente», que ahora está desconectada del mapa.
- **Inconvenientes:** con una sola temporada con datos (2027) y 2026 y 2025
  vacías, **la línea del tiempo está hoy casi vacía** — es una inversión que
  rinde cuando haya varias temporadas cargadas; hay que guardar la fecha de
  consulta por bloque para que sea verdad, y ahora la fecha se guarda a nivel de
  documento, no de regla.
- **Dificultad:** media-alta.

---

## 4. Las que he descartado, y por qué (para que se pueda discutir)

- **Mapa proporcional / sunburst.** Sirve para responder «¿qué proporción del
  reglamento es de la RFEP?». MDS no tiene ese problema, y con 32 rangos
  pendientes el área sería engañosa.
- **Grafo de nodos arrastrable** (Flowmapp, Octopus.do). Es una herramienta de
  planificación para quien diseña; un patinador no va a arrastrar nodos para
  consultar un dato. Y arrastrar es la interacción que peor funciona en móvil
  y con el dedo.

---

## 5. Nota de lo que NO se ha hecho

- Ninguna de las siete propuestas está implementada. `js/app.js` sigue con el
  mapa de píldoras.
- No se ha copiado código, CSS ni estructura de ninguna web. Lo studied son
  conceptos de organización e interacción.
- SWIFT, ISO 20022 y las reglas SEPA del EPC **no han podido consultarse**
  (403 / cortafuegos). Queda como pendiente, no como fuente.

---

## 6. Referencias consultadas (URLs)

Documentación técnica
- https://standards.nasa.gov/NASA-Technical-Standards
- https://ntrs.nasa.gov/api/citations/search
- https://eur-lex.europa.eu/browse/directories/legislation.html
- https://www.boe.es/buscar/act.php?id=BOE-A-2015-11722
- https://www.bis.org/basel_framework/ · https://www.bis.org/committees/bcbs/basel-framework/timeline
- https://docs.adyen.com/api-explorer/
- https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp
- https://www.nngroup.com/articles/filter-categories-values/
- https://www.mintlify.com/docs/organize/navigation
- https://interactions.acm.org/archive/view/january-february-2003/navigation-patterns-usability-of-zoomable-user-interfaces1
- https://en.wikipedia.org/wiki/Zooming_user_interface
- https://okviz.com/index/radialtree/ · https://pro.arcgis.com/en/pro-app/3.5/help/data/network-diagrams/radial-tree-layout-reference.htm

Deporte
- https://www.worldskate.org/skateboarding/about/regulations.html
- https://www.usfigureskating.org/