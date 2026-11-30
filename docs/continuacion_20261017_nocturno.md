# Continuación — MusicDetectStudio: idiomas, búsqueda de biblioteca y fuentes

**Fecha:** 2026-10-17 (sesión nocturna, continuación de `superprompt_editor_20261017.md`)
**Alcance:** editor musical (i18n), Biblioteca (búsqueda y fuentes), Admin (fuentes)

Este registro recoge lo hecho en esta sesión. El trabajo anterior está en
`superprompt_editor_20261017.md` y no se toca.

---

## 1. Resumen

| Encargo | Estado |
|---|---|
| Textos sin idioma («No hay pistas», «No hay sesiones», «Composición») | **Corregido** — Translated y verificado en los 4 idiomas |
| Búsqueda de piezas MP3 en Biblioteca | **Corregido** — encuentra por nombre de pieza dentro de la fuente real |
| Añadir fuentes que no sean de Google Drive (Admin) | **Diagnóstico + Aubrey**: aviso inmediato y explicación. MediaFire sigue sin soportarse, y ahora se dice por qué |
| Recorte temporal y crossfade | **No tackled** — sin tiempo ni pruebas de audio; sigue pendiente |

Pruebas: **587/587** verdes (antes 513).

---

## 2. Los tres textos que solo salían en español

### Qué se encontró de verdad

Las claves i18n **existían y estaban traducidas** en los cuatro diccionarios
(`em.noPistas`, `multipista.noSesiones`, `em.composicion`). El problema no eran
las claves: eran tres mecanismos distintos.

**a) El editor no se repinta al cambiar de idioma.**
`js/app.js` se suscribe a `MDS.i18n.alCambiar` y vuelve a pintar todo lo que
genera con JavaScript. `js/editor-musical-ui.js` **no estaba suscrito**. Al
pasar a catalán, los botones cambiaban (los tiene `data-i18n`) pero los estados
vacíos y la lista de composiciones seguían en español, porque los escribe el
código y `aplicar()` solo toca `[data-i18n]`.
→ `suscribirIdioma()` en `editor-musical-ui.js`.

**b) «Composición» se grababa dentro de los datos.**
`nuevaComp(v || "Composición")` escribía el texto en español en la composición
guardada. Eso ya no es traducción: es un valor. Salía en español en cualquier
idioma.
→ `nombreCompDefecto()` (pide la traducción) y `nombreCompMostrar()` (traduce
las composiciones ya guardadas cuyo nombre es el automático de cualquiera de
los cuatro idiomas, y respeta las que el usuario escribió a mano).

**c) Los mensajes de estado no tenían traducción: eran texto en el código.**
67 llamadas a `emStatus("…")` / `setStatus("…")` con literales en español
(«Guardado», «Cargada …», «Nueva composición», «Exportado MP3 …», errores de
micrófono, EQ, tempo, BPM…). 83 sustituciones por claves `em.estado.*`.
Ahora **no queda ni un literal**:
```
$ grep -c 'emStatus("\|setStatus("' js/editor-musical-ui.js
0
```

### Bugs de diccionario encontrados de paso

- **10 claves usadas en el código que no estaban en NINGÚN diccionario** (ni
  siquiera en español): `em.gen.frecuencia`, `em.gen.duracion`,
  `em.gen.frecInicio`, `em.gen.frecFin`, `em.gen.generado`, `em.picos.sin`,
  `em.picos.tit`, `em.mp3.preparando`, `em.pista.ganancia`,
  `em.silenciarTodas`. Tenían reserva en español, así que se veían bien solo en
  español. Añadidas a los cuatro.
- **18 claves duplicadas en cada diccionario** (el bloque `em.*` estaba repetido
  4 veces). En un objeto JS **manda la última**, así que «Só» y «Només» estaban
  escritas y se perdían. 212 líneas eliminadas; 0 duplicadas ahora.
- **10 traducciones copiadas del español al gallego** sin artículos ni
  preposiciones («Reproducir selección» → «Reproducir a selección»).

### Verificación (navegador, real)

| | es | ca | gl | eu |
|---|---|---|---|---|
| «No hay pistas…» | ✓ | ✓ | ✓ | ✓ |
| «No hay sesiones…» | ✓ | ✓ | ✓ | ✓ |
| Nombre guardado «Composición» | Composición | Composició | Composición | Konposizioa |
| Cambiar idioma repinta el editor | ✓ | ✓ | ✓ | ✓ |

Nueva comprobación permanente: `herramientas/i18n_em_prueba.py` — comprueba que
toda clave `em.*` usada existe en los cuatro idiomas y que ninguna está vacía.

---

## 3. Búsqueda de piezas MP3 en la Biblioteca

### Causa real

Con una fuente que tiene carpetas se pinta el árbol, y el árbol **solo enseñaba
las piezas que colgaban de una carpeta cuyo nombre coincidía con lo escrito**.
Buscando «Rapper energetico» se ocultaba la carpeta «Reggaeton» y con ella se
iba la canción. Solo se veían las piezas de carpetas ya abiertas y, de ellas,
solo las que colgaban de una carpeta llamada como el texto buscado.

Encima, la comparación era `toLowerCase().indexOf(...)` sin acentos: «reggaeton»
no encontraba «Reggaetón».

Confirmado con la fuente real: la raíz devuelve **218 carpetas y 0 piezas**.

### Qué se hizo (`js/app.js`)

- `bibNormalizar()` — minúsculas, quita acentos y eñes, colapsa espacios.
- `bibIndicePiezas()` — índice de las piezas de **todos los niveles ya leídos**,
  con la ruta de carpetas de la que sale cada una y sin duplicados por `clave`.
- `bibBuscarPiezas()` — busca por título **y por nombre de archivo MP3**.
- `bibResultadosHTML()` — con texto en el buscador, los resultados se enseñan
  **por encima del árbol**, con la carpeta de origen debajo de cada canción.
- `bibLeerNivel()` / `bibBuscarProfundo()` — búsqueda honda a petición del
  usuario: lee hasta 20 carpetas por pulsación, de una en una, con botón de
  parar. **No** recorre la biblioteca entera: llegó a tener 1289 carpetas y
  casi 50.000 archivos, y eso serían cientos de peticiones a Drive.
- El servidor **no se toca**: sigue sin descargar catálogos de fuera de su lista
  de dominios.

Mensajes distinguidos según el motivo: en la raíz, «Ninguna carpeta se llama
así»; dentro de una carpeta que **sí** coincide, «dentro no hay ninguna pieza
con ese nombre». Decir lo primero en el segundo caso era engañoso.

### Verificación con la fuente real (no simulada)

| Búsqueda | Resultado | Comprobación |
|---|---|---|
| «Dura» | 1 — Daddy Yankee – Dura | dentro de «100 Bpm Reggaeton», carpeta cuyo nombre **no** contiene «Dura» |
| «Daddy Yankee» | 3 | |
| «RUMBATÓN» | 1 | |
| «rumbaton» | 1 | sin acentos, minúsculas |
| «elLA QUIERE BEBER» | 1 | mayúsculas mezcladas |
| «Mayor» | 1 | |
| «Bad Bunny» | 5 | |
| «xyzxyznoexiste» | 0 + mensaje | |
| «Reggaeton» | 0 piezas | pero la búsqueda de **carpetas** sigue: 4 carpetas |

Un error mío detectado en el navegador: pasaba las variables a `T()` en el orden
equivocado y el título salía como `{n} canción(es) encontrada(s)` en crudo.
Corregido y con prueba que lo cubre.

Pruebas nuevas: `herramientas/biblioteca-busqueda-prueba.js` — **41/41**.

---

## 4. Fuentes que no son de Google Drive (Admin)

### Lo que se comprobó

Admin **sí** tiene un desplegable «Tipo» con dos opciones: *Carpeta de Google
Drive* y *Manifiesto web (JSON)*. El problema es que la segunda exige un JSON
servido por tu propio dominio o por Drive, y no se explica en ninguna parte de
la pantalla.

Reproducido el flujo exacto del usuario con una URL de MediaFire:

1. Añadir fuente → pegar la dirección → Guardar → «Guardada».
2. En Biblioteca, la fuente sale como **«Sin configurar»** con el texto
   *«Pide su dirección al administrador»* — dicho a quien **era** el
   administrador, y sin decir qué hacer.

### Causa

`normalizar()` usaba un solo `configurada` para dos cosas distintas: «no has
pegado dirección» y «la dirección no es del tipo elegido». Las dos daban
`NO_CONFIGURADA` y el mismo mensaje inútil.

Y el servidor, con razón, **no puede** leer MediaFire: `_url_biblioteca()`
solo acepta un id de carpeta de Drive o un JSON, y solo descarga de
`HOSTS_BIBLIOTECA` (drive.google.com, docs.google.com). Esa lista es la
protección para que una dirección pegada no sirva para alcanzar la red de casa:
quitarla sería una regresión de seguridad.

**Conclusión: MediaFire no se puede añadir, y no se va a añadir.** Lo que se
arregla es que la aplicación lo diga claro, en el momento y con el motivo.

### Qué se hizo

- `js/motores/fuentes.js`: estado nuevo `DIRECCION_INCOMPATIBLE`, función
  `problemaDeUrl(tipo, url)` que distingue **7 motivos** (`SIN_DIRECCION`,
  `DIRECCION_NO_VALIDA`, `DIRECCIONES_SEGUIDAS`, `NO_ES_DRIVE`, `DRIVE_SIN_ID`,
  `MANIFIESTO_SIN_HTTPS`, `DOMINIO_FUERA_DE_LISTA`), y `hostEnLista()`.
- `js/app.js`: aviso **en vivo** bajo cada campo «Dirección», y un mensaje
  distinto en Biblioteca según el motivo.
- `js/motores/roles.js` + `index.html`: bloque desplegable «¿Qué tipos de
  fuente puedo añadir?» con el ejemplo de manifiesto JSON.
- 11 claves nuevas × 4 idiomas.

### Verificación

- MediaFire como fuente de Drive → *«Esa dirección no es de Google Drive… para
  esa página no hay soporte: guárdala en «Mis músicas» o súbela a una carpeta de
  Drive»*, en rojo, sin guardar nada.
- En Biblioteca → *«La fuente guardada se llama «PACK BODAS» y su dirección no
  es válida para el tipo elegido (Carpeta de Google Drive). Corrígela en Admin →
  Fuentes de Biblioteca, o quítala.»*
- Aviso y bloque de ayuda comprobados en es/ca/gl/eu.
- La fuente de prueba se quitó y `biblioteca_fuentes.json` quedó como estaba
  (verificado con `diff` contra el backup).

Pruebas nuevas: `herramientas/fuentes-direccion-prueba.js` — **33/33**.

---

## 5. Archivos modificados y backups

| Archivo | Cambio | Backup |
|---|---|---|
| `js/editor-musical-ui.js` | i18n: `suscribirIdioma`, nombres de comp., 83 mensajes | `backup_editor_ui_20261017_051224.js` |
| `js/app.js` | búsqueda de piezas, avisos de fuentes, i18n de biblioteca | `backup_app_20261017_051224.js`, `backup_app_prebusqueda_…`, `backup_app_prefuentes_…` |
| `js/motores/fuentes.js` | `problemaDeUrl`, estado nuevo, `hostEnLista` | `backup_fuentes_20261017_054121.js` |
| `js/motores/roles.js` | bloque de ayuda de tipos de fuente | (sin backup previo; cambio de 12 líneas aditivas) |
| `css/estilo.css` | estilos de resultados y avisos | `backup_estilo_20261017_002910.css` |
| `index.html` | sufijos `?v=` | `backup_index_pre_v_*.html` |
| `js/i18n/dic_{es,ca,gl,eu}.js` | 67+10+11 claves, deduplicados, 12 traducciones | `backup_dic_*_pretrad_*.js`, `_prededupe_*.js`, `_prefuentes_*.js` |
| `biblioteca_fuentes.json` | **sin cambios netos** (restaurado) | `backup_biblioteca_fuentes_20261017_054037.json` |

Herramientas nuevas (todas en `herramientas/`): `i18n_em_prueba.py`,
`biblioteca-busqueda-prueba.js`, `fuentes-direccion-prueba.js`,
`aplicar_estados_i18n.py`, `corregir_traducciones.py`,
`deduplicar_diccionarios.py`, `insertar_claves_fuentes.py`.

Versiones en `index.html`: `estilo.css 6.0.1s`, `app.js 6.0.1A`,
`editor-musical-ui.js 6.0.1af`, `fuentes.js 6.0.1b`, `roles.js 6.0.1b`,
diccionarios `6.0.1e`.

---

## 6. Pruebas

| Suite | Resultado |
|---|---|
| `editor_prueba.js` | 145/145 |
| `editor-musical-modelo-prueba.js` | 59/59 |
| `multipista_prueba.js` | 67/67 |
| `biblioteca_prueba.js` | 242/242 |
| `biblioteca-busqueda-prueba.js` | 41/41 |
| `fuentes-direccion-prueba.js` | 33/33 |
| `i18n_em_prueba.py` | 0 claves ausentes, 0 vacías |
| **Total** | **587/587** |

`node --check` en todos los JS modificados: OK.

### Incidencias

- **`biblioteca_prueba.js` bajó a 241** al añadir `hostPermitido`: el test
  busca palabras que impliquen que MDS emita un veredicto sobre derechos, y
  «permitido» salía en el nombre de la función. Era un falso positivo (habla de
  dominios de red, no de derechos), pero el aviso era justo: en un código que
  trata de derechos, «permitido» es ambiguo. Renombrada a `hostEnLista` y el
  código de motivo a `DOMINIO_FUERA_DE_LISTA`. El test **no se tocó**.
- **Preexistente, sin relación:** al cambiar de idioma, el módulo Multipista
  avisa `actualizarPistasUI TypeError: Cannot read properties of undefined
  (reading 'sesionActual')` (`js/app.js:2185`). No se ha tocado ese módulo.

---

## 7. Botón «Añadir a Editor musical» en la barra de selección

**Encargo:** en Biblioteca, junto a «Añadir a Música», faltaba un botón para
pasar todas las piezas marcadas al Editor musical de golpe.

### Qué se hizo

- `bibBarraSeleccionHTML()` — botón nuevo, desactivado hasta que haya marcas.
- `bibAnadirSeleccionAlEditor()` (`app.js`) — pide, cuenta y avisa. Descarta
  antes lo que no se puede usar y lo dice aparte, en vez de fallar en silencio.
- `importarVariasDesdeBiblioteca()` (`editor-musical-ui.js`) — el editor trae y
  decodifica. **Cambia de pestaña una sola vez**, no una por canción, y va de
  una en una: traer y decodificar diez MP3 a la vez saturaría el dispositivo.
- Si una pieza falla, se cuenta y se sigue con las demás.
- La selección se vacía **solo si entró alguna**: si no entra ninguna, las
  marcas se quedan para poder reintentar sin volver a marcarlas.
- Tope de 3 minutos por pieza (`_esperarConTope`) para que un archivo colgado no
  se lleve el lote entero. 8 claves nuevas × 4 idiomas.

### Qué está verificado y qué no

| | |
|---|---|
| El botón aparece, se activa al marcar y muestra el recuento | **verificado en navegador** |
| Cambia al Editor musical y trae el audio | **verificado**: una pista entró (245,05 s, origen `biblioteca`) |
| Recuento y mensaje de error | **verificado**: «Añadidas al Editor musical: 0. 3 no se pudieron traer» |
| Lógica de selección, descarte y recuento | **23/23** en `biblio-editor-prueba.js` |
| Lote de varias pistas entrando todas | **NO verificado** — ver abajo |

**Lo que no se pudo verificar:** un lote de N pistas entrando todas. Durante las
pruebas, Google Drive dejó de entregar el audio de esa fuente:

- Los MP3 devuelven `Drive no ha entregado el audio. Si el archivo es muy
  grande, descárgalo desde el catálogo.`
- Un AIF sin comprimir (`.aif`) deja la promesa **sin resolverse nunca**, con el
  servidor respondiendo 200.

Comprobado que **el botón de una sola pieza falla igual**, con el mismo archivo
y el mismo error. No lo causa este trabajo: es la fuente. El tope de 3 minutos
añadido aquí evita que eso bloquee el lote.

Bajo la luz de esa limitación solo se pudo confirmar la entrada de **una** pista.

---

## 8. Lo que queda pendiente
1. **Recorte temporal (trim)** — sin empezar. Mapear la selección visual al
   tiempo real del audio.
2. **Crossfade** — sin empezar. Requiere pruebas de audio aisladas; no hay
   forma honesta de comprobarlo solo con las pruebas actuales.
3. **Multipista**: el `TypeError` de `actualizarPistasUI` al cambiar de idioma.
4. **MediaFire y similares**: si de verdad hace falta, la vía no es quitar la
   lista de dominios (eso es seguridad), sinolowerservir un manifiesto JSON
   propio. Está documentado en la ayuda de Admin.

## 9. Qué necesita una persona

- **Safari**: el cambio de idioma del editor se ha comprobado en el navegador
  de las pruebas, no en Safari. Merece una comprobación real.
- **Audio**: nada de lo hecho en esta sesión cambia el sonido. La búsqueda y los
  idiomas no lo tocan.
- **Fuentes**: añadir de verdad una fuente de Drive y comprobar que el catálogo
  se lee bien tras el cambio de estado; ya se hizo durante las pruebas con
  «100 Bpm Reggaeton» (26 piezas).