# MusicDetectStudio — Pendientes

## Reglamentarios (no inventar hasta que la fuente confirme)

1. **Duración Free Dance por categoría** (Parejas / Parejas Danza,
   programa corto): mapeo categoría↔duración `pendiente_confirmacion`
   (valor candidato codificado en los datos, con fuente).
2. **Requirements Document 2027** (tema anual + BPM obligatorio de la
   danza obligatoria): no localizado en la página de World Skate.
3. **Dance and Solo Dance Book 2027** (BPM oficial por danza):
   no localizado. Mientras, REG-04 (BPM ±2) queda 🕓.
4. ~~**RFEP 2027** (España): fep.es solo publica bases T-2026.~~ **Resuelto
   (2026-10-02)**: las traducciones 2027 SÍ existen — están en el evento
   «REGLAMENTOS 2027» del ajax de fep.es (id=673): bases T-2027 + 8
   reglamentos traducidos (general, cuartetos, inline, libre, parejas
   danza, show, solo dance). **Faltan traducciones de PAREJAS y PRECISION**
   (siguen pendientes de localizar).
5. **Temporada 2026**: listada sin datos cargados.
6. Duración estilo libre Solo Dance: `pendiente_confirmacion`.
7. **Shows sin Content Sheet oficial**: el índice de sk8info no publica
   hoja para Shows (solo 16 hojas, ninguna de Show) → el mapeo queda
   `pendiente` con aviso honesto en la UI.
8. **Traducciones RFEP 2027 de PAREJAS y PRECISION**: no localizadas en
   fep.es (el evento 673 no las incluye).
9. **Nombre oficial PLP completo**: falta el **sexo** del patinador/a
   (FREE-F/FREE-M, SD-F/SD-M) para componer el nombre RFEP §4.11; hoy el
   JSON lo marca en `faltan` sin inventar. Decisión pendiente: añadir campo
   «Sexo» al proyecto.

Actualizar `reglamentos/2027/*.js` (y `fecha_verificacion`) cuando se
confirmen. El motor ya trata cada caso con estado explícito.

## Mapa de energía (APARCADO por decisión de producto, 2026-10-06)

Pendiente de **diseño**, no de código. El encargo (§23) pide un mapa que ligue la energía
—la que ya mide el análisis— con los elementos coreográficos. Se ha aparcado a propósito: hacer
una primera versión sin decidir cómo se ve sería inventar producto. Lo que YA está medido y disponible
para cuando se dibuje: `tema.analisis.energia` (global y por segmentos), `tema.analisis.estructura`
(secciones) y `tema.analisis.cambios`. Lo que falta es solo la representación.

## Segundo cerebro observador — «MiMo» (idea del 2026-10-06, APARCADA)

Propuesta recibida: un observador técnico que no interviene ni frena la
ejecución, pero que avisa cuando detecta una decisión claramente mejorable, un
riesgo o una forma más óptima de resolver algo; y cuando hay una discrepancia
técnica real, se habla y se decide juntos.

**No se ha implementado nada de esto**, porque la instrucción fue continuar con
el trabajo en curso. Queda apuntado para cuando se abra la fase siguiente. Lo
que haría falta decidir antes de escribirlo:

| pregunta | por qué hay que decidirla |
|---|---|
| ¿Cómo se conecta el observador (API propia, MCP, CLI)? | De eso depende si puede leer el código y los datos o solo el chat |
| ¿Qué puede hacer y qué no? | Un observador que escribe ficheros rompe la regla de «no tocar código de producción» |
| ¿Cuándo habla? | «Cada 60 min» o «solo ante un desacuerdo»: una de las dos produce ruido |
| ¿Dónde deja lo que dice? | El mismo `.avisos/` que ya existe, o su propio registro |
| ¿Quién decide cuando discrepa? | La persona, como hasta ahora |

Lo que **sí** es aprovechable desde hoy, sin nada nuevo: `herramientas/avisos.sh`
ya tiene el formato de aviso (bloque, qué necesita, por qué) y el vigilante de
60 min que pidió el prompt maestro.

## Trazabilidad de los 30 puntos (mapa maestro, punto 1)

El trabajo pendiente a partir de aquí no son 30 tareas sueltas: es el **mapa maestro**
(`docs/MAPA-MAESTRO.md`, 2026-10-06) con **105 capacidades** en diez grupos, cada una con su
dificultad, valor, prioridad, riesgo, dónde debería poder ejecutarse (navegador / Pi / escritorio /
móvil) y qué pruebas necesita. Resumen de lo que tiene y lo que no:

| grupo | capacidades | situation |
|---|---|---|
| A · Audio y análisis | 11 | 10 hechas, 1 declarada pendiente (separación; la tonalidad la cerró A6, v2.40.1) |
| B · Edición y montaje | 15 | 12 hechas; **multitrack, mezclador y automatización NO IMPLEMENTADOS** (y documentado) |
| C · Reglamento y validación | 12 | 11 hechas |
| D · Biblioteca y fuentes | 10 | 9 hechas; la única sin hacer es **D10** (histórico de uso, sin código — el modelo de datos no está definido y no se inventa). D7 se cerró con sus pruebas (v2.42.3) |
| E · IA y orquestador | 8 | 6 hechas |
| F · Proyecto, cuentas, Pro, correo | 13 | 13 hechas; F8/F9 cerrados con el doble almacén (v2.29.1); el flujo queda **documentado en `docs/API.md`** (v2.42.2), queda decirlo en la interfaz (zona i18n) |
| G · Copias e infraestructura | 7 | 6 hechas; falta **backup completo de HA** (depende del usuario) |
| H · Experiencia e idioma | 7 | 6 hechas; quedan **37 diálogos del navegador** (recontados 2026-10-08) |
| I · Fuera de alcance | 4 | por decisión (apps nativas, descargas, IA que valida) |
| J · Roadmap nuevo | 18 | 10 hechas (J1, J2, J3, J5, J6, J7, J10, J11, J16, J17); quedan J4, J8, J9, J12–J15, J18 — cada una con su dependencia declarada |

**Prioridad 1 aunque sea lo más caro: J16.** El audio y los proyectos viven en el navegador, así que
la Pi no hace hoy ningún trabajo pesado y no hay ruta para pedirle que lo haga. Ese techo también se
nota ya en el guardado (`localStorage`): con 43 kB de análisis por tema de 3 minutos, un proyecto
grande se acerca al límite del navegador. La app avisa en rojo, pero avisar no es poder guardar.

Detalle y orden propuesto: `docs/MAPA-MAESTRO.md`.

## Técnicos

1. ~~**Tonalidad / armonía**: el motor `web` no las estima (marcadas
   `pendiente`, no inventadas). Solución: motor `essentia` (interfaz ya
   preparada en `analisis.js`).~~
   **Resuelto (2026-10-06, v2.40.1, A6)**: `js/motores/tonalidad.js` con
   **FFT propia** + perfiles Krumhansl-Schmuckler + plantillas de tríada
   (estimado/indeciso/sin_datos, huella de 12). **No** se metió Essentia —
   decisión de §33.29: motor pesado, coste de despliegue. La UI del
   analizador sigue aparcada (zona i18n).
2. **MP3 de salida**: exportación en WAV (aceptado por normativa).
   MP3 requiere codificador externo → pendiente.
3. **Separación de pistas**: motores `demucs`/`openunmix` declarados,
   no instalados (la máquina no debe cargar modelos pesados).
4. ~~**Detección fina de transiciones** (`transiciones_fine_deteccion`):~~
   **Resuelto (2026-10-08, v2.42.1)** — los cortes ya usan el **compás**:
   los límites de sección se ajustan al beat más cercano (≤0,30 s y lo dicen
   en la razón) y los cambios de intensidad sostenidos se miden compás a
   compás con la ventana anterior al golpe como referencia (los golpes
   sueltos no cortan; los centros de silencio no se tocan). El punto sale
   de `campos_pendientes`: **queda vacío** con todo cargado y **vuelve a
   declararse** si falta el detector de tempo (sin malla no se promete
   precisión). Suite `transiciones` (36/36).
5. **Motor externo de búsqueda musical**: arquitectura preparada,
   sin API obligatoria (nada de descargas automáticas de música
   comercial protegida).
6. **IA de proveedor**: **Groq y Vireonix registrados** (2026-10-02) en
   `js/motores/ia_proveedores.js`; se activan con el selector «IA» de la
   cabecera. La clave de Groq vive SOLO en `ia_groq.key` (chmod 600, nunca
   se sirve) y las llamadas pasan por `/api/ia` (allowlist propia:
   api.groq.com, vireonix.ai). Pendiente: UI de uso (criterios, propuestas)
   y decidir si se activa por defecto.

7. **Ventanitas del navegador (§7.1)**: quedan **37** `alert/prompt/confirm`
   en `js/app.js` (recontado 2026-10-08 con el método de
   `docs/DIALOGOS-VENTANAS.md`; clasificados ahí mismo). La
   Administración ya está hecha. Lo que falta no se hace «a lo bestia»:
   en las pantallas principales **no hay caja de aviso global** (solo
   `#estado-analisis`, `#estado-ia`, `#estado-proyecto`,
   `#estado-reglamento-nav`), así que decidir dónde se ve cada mensaje es
   una decisión de producto. El siguiente trozo natural es el **editor**
   (ya tiene `#editor-avisos`).
8. **Fuentes externas — bloque pedido el 2026-10-05** → **CERRADO el
   2026-10-05 (v2.18.1, `docs/ESTADO.md` §25)**. Se conserva el enunciado
   original:
   1. ~~una carpeta de **Google Drive** cargada como fuente devuelve
      **carpetas** («00 RETRO 70 80 90», «01 kachaka piru»…), no MP3:
      la lectura de la carpeta no está llegando a los archivos de audio;~~
      **Resuelto**: la fuente se lee por su **vista pública de carpeta**
      (`embeddedfolderview`) y se **navega de una carpeta en una**
      («Entrar» / «Obrir a la font» / «Volver atrás»): 217 subcarpetas en la
      raíz y **77 MP3** dentro de «00 RETRO 70 80 90» (los 28 JPG no se
      cuentan como piezas). Probado en es/ca/gl/eu con 0 errores de consola.
   2. ~~**subir / quitar / gestionar** fuentes de la Biblioteca debe quedar
      **solo en el panel de Administración** — los usuarios free y pro no
      deben poder hacerlo;~~
      **Resuelto/verificado**: la caja no se pinta con rol free y el servidor
      devuelve **403 `{"ok": false, "error": "solo administrador"}`** al
      escribir con sesión free (la lectura pública sigue permitida).
      **Decisión**: no se ha movido la caja a la sección Administración
      (moverla rompería los enlaces que se cablean una vez; el requisito ya
      se cumple) → si se quiere el traslado, es un trozo aparte.
   3. ~~la **primera fuente** que se carga no muestra opción de eliminarla;~~
      **Resuelto**: «Quitar» está en **todas** las filas; al guardar la
      fuente queda **marcada** (`{quitada: true}`), no se borra, y al
      recargar desaparece. Para volver a tenerla, «Añadir fuente» con tipo
      Drive crea `fuente_1` (probado: quitar → guardar → recargar → añadir →
      consultar → 217 carpetas).

## §9 «Describir una idea» (2026-10-05) — lo que queda

1. **Aplicar los criterios a la BÚSQUEDA de la Biblioteca externa**: hoy
   `idea.parsear()` se usa en la caja «Generar criterios» y comprueba los
   temas del **proyecto**, pero el cuadro de búsqueda de la Biblioteca sigue
   siendo por subcadena (`BIB.filtro`). Para filtrar allí hace falta decidir
   qué pasa con los criterios que una pieza **no puede** comprobar (carácter,
   energía sin análisis) — no se puede descartar por algo que no se mide.
2. **Sinónimos**: el léxico es fijo. Ampliarlo es añadir líneas a
   `js/motores/idea.js` (PROGRAMAS / CARACTERES / ENERGIA / ESTILOS / …), y
   cada línea nueva lleva su prueba en `herramientas/idea_prueba.js`.
3. **«2 minutos y 40»** con números escritos («dos minutos») no se lee: solo
   cifras.

## Editor musical (§11, 2026-10-05) — lo que queda por decisión

1. **Copiar/pegar** en la línea de tiempo (y **dividir en el cursor**
   conservando los dos lados): hay «Cortar» (conserva la selección),
   «Duplicar» y «Unir», pero no esas dos operaciones. Cada una es una
   operación nueva del registro (se deshacería sola), no un cambio de
   modelo.
2. **Mover una pieza a mano alzada** en el tiempo: `t0` sale de acumular
   las piezas (`montaje.posicionar`), así que posicionar a mano exige un
   segundo estado temporal, justo lo que el encargo prohíbe. Hoy se mueve
   con «Mover →/←», que pasa por el registro y se deshace.
3. **Arrastrar de la Biblioteca a la línea de tiempo**: el montaje es de
   **una sola fuente**; meter otra canción ahí destruiría las ediciones o
   obligaría a cambiar el modelo. Existe «Usar» en la Biblioteca (añade la
   referencia al proyecto sin descargar nada).
4. **Selección de pieza como objeto** (clic sobre la pieza para
   manipularla): hoy la pieza activa se **muestra** resaltada (la de la
   selección o del cursor) pero no se selecciona aparte del rango.

## §12 Marcadores (2026-10-05) — lo que queda

1. **Mover un marcador ya existente**: `marcadores.mover()` está hecho y
   probado, pero no hay botón para ello. El doble clic solo edita etiqueta,
   nota y tipo (el tiempo no se toca). Habría que decidir si se reposiciona
   con un botón «Mover aquí» o arrastrándolo — `arrastrandoMarcador`, en
   `js/app.js`, está declarado y no se usa. **Decisión de interfaz.**
2. **Atajo de teclado** para «Poner aquí» (sin salir del lienzo).

## §13 Asistente de montaje (2026-10-05) — lo que falta

1. **Dos canciones → 2:45**: repartir el objetivo entre varias fuentes. Hoy
   `planificar()` trabaja sobre **un** montaje; haría falta un reparto previo
   (a partes iguales, por peso o a mano). **Decisión de producto.**
2. **Proponer la transición**: el plan solo propone cortes (`eliminar`).
   El crossfade/overlap de cada corte ya es una operación del motor
   (`montaje.js:513`) y solo faltaría emitirla en `planAMontaje` y explicarla
   en el panel — pero **cambia lo que promete la propuesta**, así que es
   decisión de producto (§22, P7).

## §14 Reglamento + música (2026-10-05) — lo que falta

1. **Encaje con la duración real del montaje**: hoy `pintarEncaje` compara
   la duración de Composición; `montaje.estado()` ya devuelve la del montaje.
2. **Estructura vs reglamento** (intro/outro/picos): antes de cruzar nada
   hay que **sacar la regla escrita del reglamento**; no se inventa.
3. **Panel único de revisión**: duración + incompatibilidades + puntos
   relevantes + aspectos a revisar, hoy repartidos en tres sitios.

## §15 Proyectos y recuperación (2026-10-05) — lo que falta

1. **«Guardar como»** (duplicar proyecto con nombre nuevo).
2. **«Cerrar proyecto»** sin borrar: hoy solo existe «Borrar», que avisa
   «Esto no se puede deshacer».
3. **«Abrir…» con recientes**: lista ordenada por fecha en vez del prompt
   numerado.
4. **Copias automáticas del proyecto** (historial de N versiones en
   localStorage + «Restaurar»); hoy solo hay una.
5. **Recuperar tras «Borrar proyecto»** (papelera o deshacer del borrado).
6. **Reparar JSON corrupto**: hoy se ignora y se arranca limpio (no se
   borra nada), pero no se ofrece restaurar la última copia buena.
7. **Campo `v` en el proyecto + `migrarProyecto()`**: solo existe la
   migración de claves de usuario (`proyecto.js:28`).

## Imposible por diseño (no son fallos)

- Validar con datos no confirmados → se muestra ⚠, nunca ✕/✓.
- Deducir si la letra de una canción es apropiada (MUS-04) → dato
  humano en la revisión.
- Ejecutar LLM locales en este Mac → medido y descartado (8 GB RAM);
  la IA va por API solo si el usuario la configura.

## J16 — Audio fuera del navegador (APARCADO por decisión de producto, 2026-10-07)

La ruta de cómputo (`POST /api/computo/analisis`, v2.33.1) está hecha y **no guarda audio**: lo
recibe, lo analiza y lo descarta. Ese diseño es deliberado: deja intacta esta decisión, que es de
producto y sigue sin tocarse. Opciones con su impacto:

1. **Subir el audio a la Pi por proyecto** (el «audio fuera del navegador» del mapa): los temas se
   escuchan y analizan desde cualquier equipo. Coste: disco en la Pi (≈3 MB por tema MP3, 30–60 MB
   por proyecto), ancho de banda al subir/bajar, y consentimiento explícito como el de las copias.
2. **Solo bajo demanda (streaming sin guardar)**: sirve el audio desde el equipo que lo tiene cuando
   hay red; no ocupa sitio en la Pi, pero el equipo con el audio tiene que estar encendido.
3. **No (estado actual)**: el audio vive en el equipo (`IndexedDB`); la copia del proyecto en la Pi
   es JSON sin audio. Cero coste, pero un equipo nuevo no escucha nada.

## J16 — `node` en la Pi para la ruta de cómputo (DESLIEGUE, pendiente de autorización, 2026-10-07)

La ruta corre el motor de la app vía `node` (`herramientas/computo_analisis.js`). **La Pi no tiene
`node`** (comprobado 2026-10-07): hasta que se instale, el endpoint contesta **503 `sin_motor`** con
detalle — es decir, la app y la ruta funcionan y el fallo se dice, no se tapa. Instalar node en la Pi
es despliegue → decisión de la persona. Alternativa mantenida: la ruta solo se usa donde haya node
(el motor `web` por defecto no depende de ella).

## Token de Google Drive (ACCIÓN HUMANA, comprobada SIN APLICAR, 2026-10-07)

Estado real verificado en solo-lectura: `/share/musicdetectstudio/rclone.conf` (44 B) con la sección
`[gdrive_backup]` y **sin línea `token`**; ningún otro `rclone.conf` en la Pi ni en la Mac;
`backup.activo: false` y sin copias en el log. Falta: `RCLONE_CONFIG=/share/musicdetectstudio/rclone.conf`
→ `rclone config reconnect gdrive_backup:` → pegar el token de `rclone authorize "drive"` →
Admin → Copias → Activar. (La puerta del correo SÍ está cerrada: `smtp.json` con
`verificado: true`, 2026-10-06T22:19:49.)
## F13 — Panel de memoria del proyecto (UI, APARCADO por anti-colisión, 2026-10-07)

El motor `MDS.memoria` (`js/memoria.js`) está cerrado y verificado (v2.34.1, 49/49),
pero **no tiene interfaz**: la memoria se lee y escribe por código (`registrar`,
`historial`, `paraIA`). El panel que la muestre y permita registrar desde la UI necesita
**claves i18n nuevas**, y la zona de los diccionarios (`js/i18n/dic_*.js`,
`js/motores/ayuda.js`, `herramientas/ayuda_prueba.js`) estaba en trabajo concurrente
(21:37–21:48) → aparcado por la regla anti-colisión. Se retoma cuando la zona esté
libre; la base de datos ya está: `proyecto.memoria` persiste, viaja con la copia del
servidor y se normaliza al cargar proyectos antiguos.

También aparcada por la misma razón: la **UI de J5** (cirugía), la de
**J7** (variaciones A/B/C), la de **F13** (panel de memoria), la de
**J10** (simulación TEST MY PROGRAM), la de **J6** (ensayo) y la de
**J11** (laboratorio: EQ/compresor/LUFS). Los motores, en cambio, SÍ están
cerrados: `MDS.motores.cirugia` (J5, v2.35.1, 63/63),
`MDS.motores.variaciones` (J7, v2.36.1, 49/49),
`MDS.memoria` (F13, v2.34.1, 49/49),
`MDS.motores.simulacion` (J10, v2.37.1, 29/29),
`MDS.motores.ensayo` (J6, v2.38.1, 62/62),
`MDS.motores.laboratorio` (J11, v2.39.1, 46/46),
`MDS.motores.tonalidad` (A6, v2.40.1, 93/93),
`MDS.motores.similitud` (J3, v2.41.1, 82/82) — motores puros,
ficheros nuevos, cero claves i18n.

**J3 (similitud)**: el motor `MDS.motores.similitud` está cerrado y
verificado (`comparar` + `ordenar`), pero **no tiene interfaz**: la lista
«temas parecidos» de la biblioteca necesita etiquetas nuevas → aparcada
por la misma razón (zona `js/i18n/dic_*.js` ocupada).

**A6 (tonalidad/armonía)**: la celda «Tonalidad» de la tabla de análisis ya
enseña el dato del motor (eso no necesita i18n: el texto lo escribe el motor),
pero una **vista de armonía más rica** —la progresión de acordes con su línea
de tiempo, o los 3 candidatos de tonalidad cuando sale `indeciso`— necesita
etiquetas → aparcada por la misma razón (zona `js/i18n/dic_*.js` ocupada).

**J17 (PWA instalable, v2.44.1)**: `manifest.webmanifest` + `sw.js` +
`js/pwa.js` cerrados y verificados en navegador (service worker
activado y controlando la página, 55/55). Lo que queda aparcado es
**un botón o aviso de «instalar» dentro de la app** — llevaría texto
traducible → misma zona ocupada. Mientras tanto la instalación no
depende de ese botón: el navegador ofrece «Añadir a pantalla de
inicio» con el manifest enlazado.

## Multipista (pendientes de la pestaña, 2026-10-11)

Estado: la pestaña está completa y verificada (hasta envolvente, dibujo,
deshacer, WAV y DSP). Quedan estos cuatro puntos, en este orden de
recomendación. El audio de v5.4.1 ya pasó escucha humana (v5.4.2).

1. **Arreglo de memoria** (el único riesgo real). Al cerrar sesión no se
   sueltan los `AudioBuffer`: se pone `p.audio = null` pero los clips los
   retienen, y el historial también. Con 10 pistas de 4 min (~85 MB cada
   una) la app puede acercarse a 1 GB. Solución acotada: solo en
   `js/app.js`, sin tocar el motor ni el formato de guardado. **Estado:
   aparcado por el usuario ("Ahora no")** el 2026-10-11.
2. **Importación por lote**: arrastrar y soltar varios archivos seguidos
   (hoy se importan de uno en uno). Sin empezar.
3. **Modo Time Shift**: herramienta dedicada para mover varios clips a la
   vez. Sin empezar.
4. **Pruebas auditivas de seguimiento**: los WAV del Escritorio
   (`MDS_1_invertir`, `MDS_2_reducir_ruido`, `MDS_3_muestras`) se
   validaron con material sintético. Falta el mismo juicio con
   **música real**, y revisar el preset fuerte de reducción (candidato a
   siseo metálico). Válidos hoy "sin descartar pruebas posteriores".

## 2026-11-09 — Despliegue v15.8.1 en OuiHeberg (login + favicon)

- **DESPLEGADA** (verificado por MD5): producción corrió v15.8.1 hasta el
  despliegue de la v15.9.1.
- Paquete: `prod-v15-8-1/` (141 MB, 1.259 ficheros, SHA256SUMS verificado).
- Copia de seguridad remota previa: `/tmp/backup-prod-skateds-*`.
- Dos fallos reales corregidos en su día: `backup.py` faltaba en el paquete
  (aviso `No module named 'backup'`) y `translate_path` daba 404 en rutas con symlink.

## 2026-11-09 — Despliegue v15.9.1 en OuiHeberg (NVIDIA + FFmpeg)

- **Primer reinicio HECHO (9 nov): SkateDS 15.9.1 corre con el `servidor.py`
  nuevo** (prueba: el panel instaló mi `/requirements.txt`, que no existía
  antes). Pero la instalación de `imageio-ffmpeg==0.8.1` **falló**: la rueda
  pesa 68 MB y se corta a los 52,2 MB. FFmpeg **NO está instalado**.
- **v15.10.1 SUBIDA A PRODUCCIÓN (10 nov, 01:55): 15 ficheros verificados por
  MD5** (copia previa en `/tmp/backup-prod-v15-10-1-20261110_015326/`). Pruebas
  locales en verde: verificador completo sin fallos, 33/33 simulación de
  proveedores, 37/37 panel de administración, 19/19 i18n del panel, 6/6 FFmpeg
  real. **Reinicio HECHO y VALIDADO EN PRODUCCIÓN el 10 nov:** FFmpeg 7.0.2
  instalado y funcionando (6/6 pruebas reales, incluida codificación de
  vídeo+audio), vídeo con pistas separadas conseguido, free y pro usan las
  tres funciones de IA, permisos individuales y límites verificados, panel
  operativo, aislamiento entre cuentas correcto. Evidencia en
  `docs/VALIDACION-PRODUCCION-v15.10.1.md`.
- **Solución preparada y ensayada, pendiente de subir 2 ficheros + reinicio:**
  `SOLUCION-FFMPEG-OUIHEBERG.md` (rueda de la 0.7.0 dentro del paquete, en
  `skateds/bin/`, y `requirements.txt` que la instala desde fichero local).
  Detalle completo: `INFORME-DESPLIEGUE-FFMPEG-NVIDIA.md`.
- Paquete: `prod-v15-9-1/` (13 ficheros, 2,41 MB, SHA256SUMS 1260/1260).
- Copia de seguridad remota previa:
  `/tmp/backup-prod-skateds-20261109_203247/` (11 ficheros + huellas MD5 de
  los datos; revertir con `prod-v15-9-1/revertir-skateds.sh <ese directorio>`).
- 12 de 13 ficheros verificados por descarga y MD5; `ia_nvidia.key` verificado
  por tamaño (70 B) y permisos (0600) sin descargarlo.
- **Pendiente de que el usuario haga** (no hay shell ni API en OuiPanel):
  1. **Reiniciar** el servidor #75383 en OuiPanel. En Consola debe salir
     `Downloading imageio_ffmpeg-…whl` y `Successfully installed …`.
  2. Entrar con cuenta admin y comprobar: Admin → IA en tiempo real → fila
     **NVIDIA** verde, «Comprobar credencial» → *clave válida (84 modelos)*.
  3. Botón «Probar generación real (mínima)» (tarda 30-150 s).
  4. FFmpeg: importar un vídeo con pistas separadas; no debe salir
     «haría falta FFmpeg».
- Después del reinicio ejecutaré yo: `herramientas/backend_prueba.py` (20/20) y
  `herramientas/produccion_prueba.py` (versión 15.9.1). Ojo: las dos pruebas
  «el CSS apunta a esa versión» y «el service worker lleva esa versión»
  **fallan antes y después** por el muro de login (la entrada no enlaza CSS
  externo y `/sw.js` pide sesión); NO es una regresión de esta versión.
- Reversión sin tocar datos: borrar `skateds/datos/ia_nvidia.key` (NVIDIA se
  desactiva sola) y `/requirements.txt` (FFmpeg); o el script completo
  `revertir-skateds.sh` para volver a 15.8.1.
