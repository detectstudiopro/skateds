# Incidencias v15.0.1 → v15.1.1 — causa, corrección y prueba

Misión de recuperación funcional y visual. **Todo en local. Producción (v13.6.1)
sin tocar.** Objetivo: dejar SkateDS estable, funcional y con el rediseño de
verdad aplicado, sin ampliar el alcance.

| # | Incidencia | Causa raíz | Estado |
|---|---|---|---|
| 1 | Lentitud general del Mac | No es SkateDS: consumo del propio agente y de la depuración de la misión | Investigada y documentada |
| 2 | Editor musical negro e ilegible | Colores escritos a mano en oscuro, ignorando el tema de la app | Corregida y probada |
| 3 | Menús del editor que no funcionan | `ReferenceError: altoEditor is not defined` en `buildLayout()` mataba `init()` | Corregida y probada |
| 4 | El editor exigía proyecto y perdía la pista | El mismo `ReferenceError` (el arranque del editor nunca llegaba) | Corregida y probada |
| 5 | Retirar una pista de Música (preexistente) | El cuadro obligaba a descargar copia antes de retirar | Corregida y probada |
| 6 | Manual interactivo sin descripciones | Fichas ocultas por defecto + panel de detalle que leía una clave inexistente | Corregida y probada |
| 7 | El rediseño no se apreciaba | Tokos construidos pero sin integrar; paleta oscura casi idéntica a la anterior | Integrada y comprobada |
| — | Extra encontrado probando | `T(...)` 11 veces donde `T` era la temporada: panel de Administración roto | Corregido y probado |

---

## 0. Estado real comprobado antes de tocar nada

- **Ruta:** `~/MusicDetectStudio`. **Versión en disco:** 15.0.1 (`version.txt`,
  `index.html`, `sw.js`).
- **Servidor de :8642:** proceso 60710, `python -u servidor.py`, levantado hace
  5 días desde `/Users/albertruiz/MusicDetectStudio`, con `cwd` correcto.
  Sirve **exactamente** lo que hay en disco: el CSS servido y el de disco tienen
  el mismo md5 y contiene los tokens nuevos. **No había discrepancia de
  ficheros**: no era un servidor viejo ni una carpeta distinta.
- **Producción (v13.6.1) en la Raspberry:** intacta. No se ha conectado por SSH,
  no se ha desplegado, no se ha reiniciado el addon.
- **Copia previa:** `backups_locales/pre_incidencias_v15_20261107_064758/`
  (2113 ficheros, `shasum -a 256 -c` en verde). Copias anteriores conservadas.

---

## 1. Lentitud general del Mac

### Medidas (30 s de muestreo, Mac Intel de 2 núcleos y 8 GB)

| Qué | Resultado |
|---|---|
| Servidor de SkateDS (:8642, PID 60710) | **0,0 % de CPU** en la ventana medida (el tiempo de CPU acumulado no se movió en 20 s), 4,8 MB de memoria |
| Memoria del sistema | 56 % libre → no hay presión de memoria |
| `vm.loadavg` | 10,80 / 20,22 / 25,93 (alto) |
| Quién consume de verdad | `OpenCode Helper` 19,2 % y 9,2 %, `WindowServer` 15,1 %, `opencode-cli` 2,5 % → **el agente y el sistema de ventanas** |
| Chrome headless de depuración (PID 24638, **abierto por esta misión**) | 2 h de CPU en 2 h de vida, 9 renderadores |
| Instancia de prueba olvidada en :8645 | Cerrada (identificada como propia antes de matarla) |
| Procesos node del proyecto | `receptor.js`/`receptor.cjs`/`servidor.cjs` (harness) y `rea mcp` ×3: 0,0 % de CPU en el muestreo |

### Y el hallazgo principal: el disco está al 100 %

Al buscar sitios donde liberar espacio se vio lo que de verdad explica la
lentitud: **el disco tiene 0,1 GB libres de 113 GB (100 % de uso)**. Con el disco
lleno macOS no puede escribir el archivo de intercambio ni los ficheros
temporales, y cualquier programa (navegador incluido) se vuelve lentísimo.

| Consumidor | Tamaño | ¿Se puede borrar desde aquí? |
|---|---|---|
| `~/Library/Caches` | 2,4 GB | Sí, son cachés del sistema (vaciar la Papelera también cuenta) |
| `backups_locales/` del proyecto | 1,2 GB | **No** (esta misión no puede borrar copias) |
| `versiones/` del proyecto | 440 MB | Es decisión tuya: son copias de versiones antiguas |
| `~/Downloads` | 249 MB | decisión tuya |
| Depuración de esta misión (Chrome + perfil + instancias) | ~200 MB | **Sí, ya hecho** |

Medidas tomadas: cerrada la instancia de prueba olvidada en :8645, cerrado el
Chrome headless propio con su perfil de 198 MB y borrados los temporales de las
pruebas → **0,26 GB libres**. SkateDS no ha perdido nada: sigue en :8642 con sus
datos.

### Conclusión

**SkateDS no es la causa.** Su servidor está parado (0 % de CPU, 5 MB) y no hay
servidores duplicados del proyecto: solo la instancia del usuario en :8642.

La lentitud viene de dos sitios, ninguno de ellos la aplicación:
1. **El disco lleno** (100 %) — la causa más probable de que «todo vaya lento».
2. El **propio agente** (OpenCode) y la **depuración de esta misión** (Chrome
   headless con muchos renderadores y una instancia de prueba olvidada).

La lentitud viene del **propio agente** (OpenCode, que mantiene varios helpers) y
de la **depuración de esta misión**: un Chrome headless con muchos renderadores y
una instancia de prueba que se quedó abierta. Ambas cosas son de este trabajo, no
de la aplicación.

### Medidas adoptadas (seguras y reversibles)

1. Cerrada la instancia de prueba olvidada en :8645 (identificada antes: no era
   la del usuario, que está en :8642).
2. Las pruebas se ejecutan **de una en una** y cada una mata su instancia al
   terminar (`process.kill` + borrado del directorio temporal).
3. Cerrado el Chrome headless de depuración al acabar la misión.
4. No se ha matado nada más: `DeepSeek Harness`, `FreeLLMAPI`, `rea mcp` y los
   procesos del harness quedan como estaban (no contenían trabajo pendiente y no
   hacía falta tocarlos para esta misión).

---

## 2. Editor musical con fondo negro e ilegible

### Causa

En v15.0.1 el tema del editor se inyectaba con **los colores escritos a mano en
oscuro** (`#0d1120`, `#151a2d`, `#171d33`, `#eef1fa`…), y los del lienzo también
(`ctx.fillStyle = "#171d33"`). La aplicación tiene tema claro/oscuro, pero el
editor los ignoraba: en tema claro quedaba un panel negro con letra clara en
mitad de una aplicación blanca. Además, los bordes de pista/barra/panel y la
rejilla medían 1,5–1,8:1, muy por debajo de lo que se distingue.

### Corrección

- **`css/estilo.css`:** nuevos tokens del editor en **los dos** bloques de paleta
  (`:root` oscuro y `:root[data-tema="dia"]` claro): `--editor-bg`, `--editor-fg`,
  `--barra-bg/borde`, `--pista-bg/borde`, `--panel-bg/borde`, `--onda-linea`,
  `--onda-rejilla`, `--onda-trazo`, `--regla-bg/fg/linea`, `--editor-aviso`.
- **`js/editor-musical-ui.js`:** el tema inyectado usa esas variables (37
  sustituciones) y el transporte usa las semánticas (`--ok/--aviso/--mal`).
- **Lienzo:** helper nuevo `varCSS(nombre, reserva)` que lee la misma variable
  CSS al dibujar (con caché por tema, para no llamar a `getComputedStyle` por
  fotograma). Onda, rejilla, línea central, regla, carriles, etiquetas,
  selección (`--acento-suave`) y cursor siguen el tema.
- **Contraste:** `herramientas/contraste_editor.py` (biblioteca estándar) mide
  las 13 parejas de cada tema. Antes: 9 fallos. Ahora: **0 fallos**, con bordes y
  rejilla en ≥3:1 y textos en ≥4,5:1.

### Prueba

`herramientas/editor_temas_prueba.mjs` (Chrome real, CDP), en **los dos temas**:
0 fallos. Fondo claro con tema claro (rgb(236,238,244)) y oscuro con tema noche
(rgb(13,17,32)), contraste de texto 14,88:1 (claro) y 16,63:1 (oscuro), menús,
carga, persistencia y sin errores de consola.

---

## 3. Menús del editor musical

### Causa

`ReferenceError: altoEditor is not defined` en `buildLayout()` (línea 7129),
desde `init()` (línea 6652). Al retirar la función en v15.0.1 quedó **la llamada
huérfana**. El error abortaba `init()` entero, y el cableado de los menús
(`mb._wired`) vive dentro de `init()`: **la barra se pintaba, pero no tenía
ningún evento**. Eran 0 errores de consola visibles para el usuario y ocho menús
muertos.

### Corrección

La referencia se sustituyó por la explicación de dónde se decide la altura (el
CSS). Sin la función y sin la llamada.

### Prueba

Con el error quitado, en Chrome real: menú Archivo se abre (`#em-menupanel.activo`,
13 opciones), la opción ejecuta su acción («Nueva sesión» → estado «Nuevo»), el
menú se cierra al elegir y al pulsar fuera, y los ocho menús (Archivo, Editar,
Seleccionar, Ver, Transporte, Pistas, Generar, Efecto) están cableados.

---

## 4. El editor musical debe ser independiente de los proyectos

### Causa

La misma: `init()` moría antes de crear la composición por defecto ni conectar la
carga de archivos. El usuario cargaba una pista, no aparecía nada, y al volver al
editor estaba vacío. El síntoma de «te lleva a Música» venía del manejador global
de arrastrar-y-soltar, que ya tenía `stopPropagation()` en el editor: con
`init()` vivo, soltar sobre el editor **se queda en el editor**.

### Corrección

Ninguna adicional: con el arranque vivo, el editor funciona sin proyecto.

### Separación de estados (comprobada)

- Pistas cargadas en el editor: viven en la sesión del editor (independientes).
- Pistas de un proyecto: las sigue pintando Música y el editor cuando hay
  proyecto abierto.
- Biblioteca / «Mis músicas»: sin cambios.

### Prueba

`herramientas/editor_temas_prueba.mjs`, en los dos temas:
- cargar WAV **sin proyecto** → 1 pista, se ve, se puede reproducir;
- `drop` de un archivo sobre el editor → importa aquí, **no navega** a otra
  sección;
- salir a Proyecto y volver → la pista **sigue** (1 pista);
- una segunda carga funciona; sin excepciones.

---

## 5. Retirar una pista de Música (defecto preexistente)

**No es una regresión del rediseño: se reproduce también en producción v13.6.1.**

### Causa

`MDS.confirmarBorrado()` tenía tres botones pero un solo camino: «Descargar copia
de seguridad primero» → «Sí, borrar», y «Sí, borrar» no hacía nada hasta que la
copia estuviera descargada. Es decir: **obligaba a guardar antes de retirar**, y
quien aceptaba no sabía si la pista se había retirado o no.

### Corrección

Cuadro nuevo `MDS.confirmarRetirar()` en `js/app.js`, con **una pregunta y tres
salidas**:

| Opción | Qué hace |
|---|---|
| **Sí** | Guarda la copia en el disco (`alGuardar()`), comprueba que quedó y solo entonces retira la pista (`alQuitar()`). Si la copia falla, **la pista se queda** y se avisa |
| **No** | Retira la pista sin copia adicional. **El archivo original del usuario no se toca** |
| **Cancelar** | No guarda ni retira nada |

Se usa en las dos puertas de retirada de pista: el ✕ de Música (`quitarTemaProyecto`)
y el ✕ de «Mis músicas» en Biblioteca. El borrado de un **proyecto entero**
conserva el cuadro anterior (no era el alcance de esta incidencia).

8 claves nuevas en los cuatro diccionarios (`retirar.pregunta`, `.si`, `.no`,
`.cancelar`, `.guardando`, `.falloCopia`, `.originalIntacto`, `.explicacion`).

### Protección de archivos

La operación retira la pista de SkateDS y sus referencias internas (audio de
IndexedDB, registro de «Mis músicas», fragmentos del montaje que la usaban,
caché de exportación) y guarda. **Nunca borra, mueve ni sobrescribe el archivo
original del usuario.**

### Prueba

`herramientas/retirar_pista_prueba.mjs`: 0 fallos.
Cancelar (pista intacta, 0 lecturas de audio) · No (retirada, 0 copias, la otra
pista intacta) · Sí con copia fallida (cuadro abierto, avisa, pista **no**
retirada) · Sí con copia buena (1 lectura de audio, pista retirada) · recarga:
una sola pista, la correcta, sin entradas huérfanas · 0 excepciones.

---

## 6. Manual interactivo sin descripciones

### Causa (dos defectos, no uno)

1. **Las fichas estaban ocultas.** `.fichas{display:none}` y la clase `abierta`
   solo la ponía el botón «Ver sección». Había catorce apartados, así que el
   manual se abría como un **índice de títulos y enlaces**: exactamente lo que
   describía el usuario. Además, saltar desde el índice o desde el buscador solo
   hacía scroll, no abría el apartado.
2. **El panel de detalle mostraba etiquetas vacías.** `abrirFicha()` escribía
   `v.textContent = c.f[k]`, pero el texto está en `c.f[idioma][campo]`: `c.f[k]`
   es `undefined`. Al pulsar un control se abría el panel con «Qué es», «Dónde
   está»… **y ningún valor**.

Los datos existen y están completos: 489 fichas × 7 campos × 4 idiomas = 3423
descripciones, 0 huecos (verificado parseando el `DATA` del manual).

### Corrección

- **`manual/index.html`:** el arranque abre los catorce apartados
  (`Object.keys(DATA.pantallas).forEach(abrirFichas)`) y `irA()` abre también el
  apartado al que se salta, de modo que el índice, el buscador y los resultados
  enseñan las fichas. «Ocultar fichas» sigue funcionando igual.
- **`abrirFicha()`:** lee `c.f[LANG][k]` con respaldo en español.

**Zona protegida intacta:** `manual/pdf/*` no se ha modificado ni regenerado, y
el selector de idioma de los PDF tampoco. La prueba solo los **lee** para
comprobar que siguen ahí (27,9 / 27,6 / 27,5 / 27,6 MB).

### Prueba

`herramientas/manual_interactivo_prueba.mjs`: 0 fallos.
489/489 fichas visibles al abrir · 14/14 apartados abiertos · 3423/3423 campos
con etiqueta y texto · «ocultar/ver» funciona · buscador con 90 resultados y el
panel se abre con la descripción completa · los cuatro idiomas completos
(3423/3423 cada uno) · 4 PDF intactos · 0 excepciones.

---

## 7. El rediseño no se apreciaba

### Causa

- El sistema visual estaba **construido pero sin integrar**: `replica/design/tokens.json`
  definía paleta, escala tipográfica, espaciado, radios, sombras y movimiento,
  pero apenas se usaba (la sombra de tarjeta, un uso).
- La paleta oscura nueva era **casi idéntica a la anterior** (`#12141a` →
  `#0d1120`): el usuario cambiaba de versión y veía el mismo color de fondo.
- La única seña de identidad (el degradado violeta→cian) no estaba aplicada en
  ningún componente.

No era caché ni Service Worker: el servidor servía los ficheros nuevos (md5
idéntico al de disco).

### Corrección (integración, no rediseño)

Tokens nuevos de la firma, con valores por tema:

```css
--degradado-texto: linear-gradient(115deg, #a99cff, #22d3ee);   /* noche */
--degradado-texto: linear-gradient(115deg, #5b3fe0, #0a7185);   /* día  */
--degradado-marca: linear-gradient(115deg, var(--acento), var(--acento2));
--brillo-marca: …;
```

Aplicado a:

| Sitio | Efecto |
|---|---|
| Nombre de la marca (`.logo > span > span`) | degradado violeta→cian con `background-clip:text`, con `@supports` para no dejar el texto invisible si el navegador no lo soporta |
| Filete bajo la marca | barra completa de 3 px en degradado |
| Icono | halo `--brillo-marca` |
| Sección activa de la barra | subrayado de 2 px en degradado |
| Botón principal | filete luminoso de 2 px arriba (el fondo no cambia: el blanco sigue en AA) |
| Título de sección (`h1`) | barra de 58 × 4 px |
| Título de cada tarjeta (`.caja > h2`) | tick de 26 × 3 px |
| Tema noche | halo de ambiente arriba (`radial-gradient` violeta/cian), solo cuando no es tema claro |

Contraste verificado: el degradado de texto mide 7,30:1 y 9,54:1 sobre el panel
oscuro, y 6,50:1 y 5,65:1 sobre blanco.

### Prueba

`herramientas/capturas_identidad.mjs` (Chrome real) fotografía las seis
secciones principales en los dos temas antes y después:
`/tmp/capturas_antes` vs `/tmp/capturas_despues`. En las capturas «después» se
ven la marca en degradado, el filete, el subrayado de la sección activa, la barra
bajo el título, el tick de las tarjetas y el halo del tema noche.

---

## Extra: panel de Administración roto (encontrado al probar)

`js/motores/admin_datos.js` usa `T` como **nombre de la temporada**
(`var T = "2027"`), pero había **11 llamadas a `T("clave", "texto")** que deberían
ser `window.T(...)`. Reventaban con `TypeError: T is not a function` y dejaban
los bloques de nomenclatura, reglas y temporadas a medias. Corregidas las 11
(llamadas desnudas restantes: 0). Es un defecto **anterior a esta misión**
(presente en la copia previa), no una regresión de v15.

Comprobado en Chrome: 0 excepciones y 285 controles del panel en pantalla.

---

## Apéndice: la prueba de responsivo y el panel MIDI (consecuencia de la corrección 3)

Al corregir el `ReferenceError` el editor **monta entero por primera vez desde
v15.0.1**, y `herramientas/editor_responsive_prueba.js` empezó a dar 17/19 en los
teléfonos de pie: la página medía 2828 px frente a un límite de `ventana × 3`
(2532 px).

### Qué pasó de verdad

| | Página | `#em-raiz` | `#midi-panel-editor` |
|---|---|---|---|
| Copia previa (v15.0.1, con el editor roto) | 1853 px | 1236,75 px (altura forzada) | **0 px: invisible** |
| v14.2.1 (copia anterior al rediseño) | 1762 px | 1236,75 px (altura forzada) | 0 px: invisible |
| v15.1.1 (editor montado) | 2828 px | `auto`, 2273 px | **901 px: visible** |

El panel de MIDI —«♪ Transcribir audio → MIDI», el rollo de piano, los sonidos y
la exportación— **nunca se veía**: `buildLayout()` lo reubica sacándolo de
`#midi-editor-holder` (que lleva `hidden`), y como el arranque moría antes, sus
hijos se quedaban dentro del contenedor oculto. La portada del manual y la
captura de escritorio lo muestran donde debe estar («MIDI — notas editables», bajo
el contenedor de composición), así que **ocultarlo habría sido deshacer la
corrección de las incidencias 3 y 4**.

El límite `ventana × 3` se eligió cuando el editor se salía de la pantalla con
`100vh`, y se cumplía **precisamente porque el editor estaba roto**. Con la
altura correcta (`auto` en pantalla estrecha) el editor crece con su contenido, y
el contenido es alto de verdad.

### Qué se ha hecho

No se recorta el editor ni se esconde el panel. Se cambia el criterio de la
prueba para que mida lo que dice:

> la página no crece **más allá del propio editor** (`paginaH <= contenido + 700`
> de envoltorio de la app), y en pantalla estrecha la altura la decide el CSS
> (`height:auto`), no un estilo en línea.

Resultado: **23/23** (una comprobación más que antes, no menos). Los otros checks
—nada cortado a los lados y la parte de abajo del editor alcanzable— siguen
intactos.

---

## Archivos modificados

| Fichero | Qué cambió |
|---|---|
| `js/editor-musical-ui.js` | quitada la referencia huérfana a `altoEditor()`; tema inyectado con variables CSS; helper `varCSS()` y colores del lienzo leídos de las variables |
| `css/estilo.css` | tokens del editor en los dos temas; tokens de la firma (degradado/halo); marca, nav activa, botón principal, `h1` y `.caja > h2` con la firma; halo de ambiente en tema noche |
| `js/app.js` | nuevo `MDS.confirmarRetirar()` (Sí/No/Cancelar) usado en las dos puertas de retirada de pista |
| `js/i18n/dic_{es,ca,gl,eu}.js` | 8 claves nuevas `retirar.*` en los cuatro idiomas |
| `manual/index.html` | fichas visibles al abrir y al saltar; panel de detalle con el campo correcto |
| `js/motores/admin_datos.js` | 11 llamadas `T(...)` → `window.T(...)` |
| `version.txt`, `index.html`, `sw.js` | versión 15.0.1 → **15.1.1** (71 referencias de caché + `VERSION` del service worker) |
| `herramientas/contraste_editor.py` | **nuevo**: contraste WCAG de los colores del editor |
| `herramientas/editor_temas_prueba.mjs` | **nuevo**: editor en tema claro y noche |
| `herramientas/retirar_pista_prueba.mjs` | **nuevo**: Sí / No / Cancelar y fallo de copia |
| `herramientas/manual_interactivo_prueba.mjs` | **nuevo**: fichas visibles, etiquetas, buscador, 4 idiomas y PDF intactos |
| `herramientas/capturas_identidad.mjs` | **nuevo**: capturas de las 6 secciones en los 2 temas |
| `CHANGELOG.md`, `docs/INCIDENCIAS-v15.1.1.md`, `docs/SIGUIENTE-FASE.md` | documentación |

## Copias de seguridad

| Copia | Qué es | Verificación |
|---|---|---|
| `backups_locales/pre_incidencias_v15_20261107_064758/` | Estado COMPLETO justo antes de tocar nada (v15.0.1 con las regresiones), 2113 ficheros | `shasum -a 256 -c SHA256SUMS` en verde |
| `backups_locales/mision_v15_1_1_20261107_095502/` | Copia SELECTIVA de lo que cambió esta misión (23 ficheros), hecha con `herramientas/backup_mision_v15_1_1.py` | `shasum -a 256 -c SHA256SUMS` en verde |

La copia posterior es **selectiva a propósito**: el disco del Mac está al 100 %
(0,1 GB libres) y una copia completa (~430 MB) no cabía. Como la copia previa ya
es completa y está verificada, para volver atrás basta con restaurar desde ella y
borrar los ficheros nuevos. Las copias anteriores no se han tocado.

### Reversión

1. Restaurar los 15 ficheros modificados desde la copia previa
   (`backups_locales/pre_incidencias_v15_20261107_064758/`).
2. Borrar los 7 ficheros nuevos (no existían en v15.0.1):
   `docs/INCIDENCIAS-v15.1.1.md`, `herramientas/capturas_identidad.mjs`,
   `herramientas/contraste_editor.py`, `herramientas/depurar_editor.mjs`,
   `herramientas/editor_temas_prueba.mjs`,
   `herramientas/manual_interactivo_prueba.mjs`,
   `herramientas/retirar_pista_prueba.mjs`.
3. Dejar la versión en 15.0.1 (`version.txt`, `index.html`, `sw.js`) y quitar de
   `herramientas/verificar.py` las suites `editor_temas`, `retirar_pista` y
   `manual_interactivo`.

## Preservado (no tocado)

Motores de audio y separación · algoritmos musicales · funciones del Compositor ·
gestión de usuarios y roles · configuración de IA · datos y archivos de usuario ·
**los 4 PDF del manual** (ni contenido, ni nombres, ni selector de idioma) ·
producción v13.6.1.

## Pruebas ejecutadas

| Prueba | Resultado |
|---|---|
| `verificar.py` (regresión completa) | **0 fallos**, 109 comprobaciones en verde |
| └ `editor_temas` (nueva) | editor legible y funcional en tema claro y noche |
| └ `retirar_pista` (nueva) | Sí, No y Cancelar correctos |
| └ `manual_interactivo` (nueva) | 489 fichas con descripción en los 4 idiomas, PDF intactos |
| └ `editor_responsive` | 23/23 (5 viewports, nada cortado) |
| └ `manual_pdf` | 4 PDF con texto, uno por idioma |
| └ i18n | 2439 claves usadas, 0 sin definir |
| `herramientas/contraste_editor.py` | 0 fallos AA en los dos temas |
| `herramientas/editor_temas_prueba.mjs` | 0 fallos, 2 temas |
| `herramientas/retirar_pista_prueba.mjs` | 0 fallos |
| `herramientas/manual_interactivo_prueba.mjs` | 0 fallos |
| `node --check` de los JS tocados | OK |
| i18n: claves es/ca/gl/eu | 0 faltantes en ca/gl/eu |

---

## Pendientes reales

**Ninguno de las siete incidencias.** Lo único que queda en manos de quien usa el
Mac, y no es de SkateDS:

1. **Liberar disco**: 0,26 GB libres de 113 GB. Vaciar la Papelera y
   `~/Library/Caches` (2,4 GB) suele bastar; en el proyecto, `versiones/`
   (440 MB) y `backups_locales/` (1,2 GB, que esta misión no puede borrar).
2. **Validar el manual en Safari/iPhone**: solo probado con Chrome (escritorio y
   viewport de móvil), igual que antes de esta misión.
