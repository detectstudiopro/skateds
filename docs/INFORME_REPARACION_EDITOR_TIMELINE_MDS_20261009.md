# Informe de reparación: editor musical y cronología coreográfica de MDS

**Proyecto:** `~/MusicDetectStudio` · MDS **v3.1.1** (antes v2.47.3)
**Fecha:** 2026-10-09
**Alcance:** local, solo Mac. **Sin despliegue a Home Assistant ni a la Raspberry Pi.**

> **Addendum de cierre (2026-10-09, ~18:50).** Tras la reparación se.atendieron los tres
> puntos que estaban pendientes de decisión:
> 1. **Pruebas de `reproductor`** — reescritas: ya no se comprueba «no hay fetch», sino que
>    el `fetch` solo aparezca en la línea que carga el audio de la fuente del tema y lea de
>    `tema.origen`. Resultado: **63/63**. Se mantiene la vigilancia de que no se sube audio,
>    no se toca la Raspberry, no se usa `XMLHttpRequest`, `localStorage` ni el disco.
> 2. **Botón de Coreografía** — añadido a la barra lateral (`index.html`), con la clave i18n
>    `nav.coreografia` que ya existía en los cuatro idiomas. Verificado en navegador: navega a
>    `sec-coreografia` y marca la pestaña activa. **0 errores de consola.**
> 3. **Despliegue** — preparado pero **NO ejecutado**. Bloqueo real: `MDS_SMB_CLAVE` no está
>    definida en el entorno y no puede pedirse por chat. La Raspberry sigue en **2.47.3**.
>
> **Suite global: EXIT=0 · 0 fallos · 0 caracteres raros · 386 claves i18n usadas, 0 sin definir.**
> La versión sube a **3.1.1** (cambio de base: botón nuevo + pestaña recuperada).

---

## 1. Diagnóstico confirmado

### 1.1 Qué estaba roto

`js/app.js` pasó de **10.441** líneas (copia `versiones/fallo3_20261008_213931/js/app.js`) a
**3.426** líneas. La copia actual usa 8 motores (`regulacion`, `composicion`, `ia`,
`exportacion`, `coreografia`, `adaptacion`, `validacion`, `analisis`) y tiene
**0 referencias a `MDS.motores.editor`**: la capa de vista del editor musical —la que
pinta el lienzo y conecta los botones— no existía en el fichero actual, aunque los 38
motores sí estaban y eran correctos.

Dos bloqueos concretos, ambos verificados por lectura y por ejecución:

| # | Bloqueo | Evidencia |
|---|---------|-----------|
| B1 | **El editor no se pintaba ni respondía.** Faltaban `pintarEditor`, `pintarCanvas`, `edConectar`, `edConectarCanvas`, `edMotor`, `edTema`, `edMontaje`, `edReproducir`, `edPausar`, `configurarInteraccionesTimeline`, `actualizarLeyendaTimeline` y ~50 funciones más. El HTML (`editor-canvas`, `ed-play`, `ed-deshacer`, botones `data-ed`) y los motores (`editor.js`, `montaje.js`, `montaje_audio.js`, `reproductor.js`, `marcadores.js`, `versiones.js`, `coreografia.js`) estaban intactos. | `grep -c 'MDS.motores.editor' js/app.js` → **0** |
| B2 | **`pintarTimeline()` escribía en un `id` inexistente.** La versión actual pintaba una tabla con `$("timeline").innerHTML = h;`. En `index.html` no existe `id="timeline"`; la cronología real usa `tl-svg`, `tl-ruler`, `tl-legend`, `tl-cursor`, `tl-labels`. La llamada lanzaba `TypeError` sobre `null`. | `grep 'id="timeline"' index.html` → sin coincidencia |

### 1.2 Por qué ocurrió

El `app.js` actual es una reescritura que conservó los motores pero perdió la capa de
vista del editor y del reloj musical, y reescribió la cronología como tabla sin
adaptarla a los elementos reales del HTML. Los motores nunca se tocaron: no estaban
rotos, estaban desconectados.

### 1.3 Qué NO se hizo (y por qué)

- **No** se reemplazó `js/app.js` por la copia antigua completa: eso habría revertido
  los cambios posteriores. Se trasplantó solo la capa de vista.
- **No** se tocó ningún motor: los 38 siguen byte a byte como estaban.
- **No** se restauró la instrumentación de depuración que arrastraba la copia antigua
  (`console.log("[Timeline] Render #…")` y el contador `window._timelineRenderCount`):
  se eliminaron 4 líneas al trasplantar.

---

## 2. Archivos modificados

### `js/app.js` — único fichero modificado

| Antes | Después | SHA-256 |
|-------|--------|---------|
| 3.426 líneas | **6.074 líneas** | `3ef9da0cf6e16880047137a7d9b4525d8d9cdbd830a47278976daf609b351678` |

SHA-256 del original (para contraste): `fc31f9aca4f470ab662b4ab21392fb6a4a045d063f2d18d543dc1e54fcf3bed9`

**Cambios exactos:**

1. **Eliminado** `pintarTimeline()` roto (20 líneas, escribía en `$("timeline")`).
2. **Trasplantados** 57 líneas de helpers que quedaban fuera del rango del bloque:
   `relojDe`, `ORIGEN_TXT`, `AVISO_TXT`. Sin ellos, `edReloj()` lanzaba
   `ReferenceError: relojDe is not defined` y el editor se apagaba al pintar
   (fallo detectado en navegador durante la validación, no previsto).
3. **Trasplantado** el bloque del editor: 2.068 líneas (antigas 4032–6099) — comentario
   de cabecera, `var ed = {…}` y las 47 funciones `ed*` / `pintarEditor` / `pintarCanvas`.
4. **Trasplantado** el bloque de cronología: 517 líneas (antigas 9070–9586) —
   `pintarTimeline()` en versión SVG, `configurarInteraccionesTimeline`,
   `actualizarCursorReproduccion`, `actualizarLeyendaTimeline`, `actualizarLabelsTiempo`.
   4 líneas de depuración eliminadas.
5. **Enganche en `navegar()`** (línea 69-70): al entrar en Música se repinta el editor;
   al entrar en Coreografía se repinta la cronología.
6. **Enganche en `iniciar()`** (línea 5690-5692): `edConectar()` y
   `configurarInteraccionesTimeline()` se conectan una sola vez al arrancar.
7. **Adaptación mínima de `configurarInteraccionesTimeline()`**: el bloque antiguo solo
   se llamaba después de `pintarTimeline()` (que crea `window._estadoTimeline`). Ahora
   también se llama al arrancar, así que se crea el estado con los mismos valores por
   defecto si no existe, y se añadió guarda de idempotencia
   (`contenedor.dataset.tlListeners`) para no registrar los listeners dos veces.

### Ficheros NO modificados

- Los 38 motores de `js/motores/` — byte a byte idénticos.
- `index.html`, `css/estilo.css`, `servidor.py`, `despliegue-pi/` — sin cambios en esta tarea.
- `js/i18n/dic_*.js` — los cambios de `"Abrir?"` → `"Abrir"` son de una tarea anterior,
  fuera del alcance de este informe.

---

## 3. Copias de seguridad

| Ruta | Contenido | Motivo |
|------|-----------|--------|
| `versiones/pre-reparacion-editor_20261009_181658/` | `app.js`, `editor.js`, `coreografia.js` | Backup inicial de la sesión |
| `versiones/pre-transplante-editor_20261009_182232/app.js` | `app.js` original (3.426 líneas, SHA `fc31f9a…`) | Backup del transplantation |

Restauración verificable: `shasum -a 256` del backup coincide con el original, y se usó
para volver atrás durante el desarrollo del script de Garry.

**Guion reproducible del cambio:** `/private/var/folders/…/T/opencode/reparar_editor.py`
(es idempotente y aborta si el fichero no tiene el estado esperado). **No está dentro del
repositorio**: si se quiere conservar, hay que copiarlo a `herramientas/`.

---

## 4. Pruebas ejecutadas y resultado

### 4.1 Comprobaciones sintácticas

| Prueba | Resultado |
|--------|-----------|
| `node --check js/app.js` | **OK** |

### 4.2 Pruebas automatizadas del editor y su entorno

| Suite | Resultado |
|-------|-----------|
| `editor_prueba.js` | **145/145** ✅ |
| `montaje_prueba.js` | **117/117** ✅ |
| `marcadores_prueba.js` | **54/54** ✅ |
| `montaje_audio_prueba.js` | **124/124** ✅ |
| `exportacion_prueba.js` | **91/91** ✅ |

### 4.3 Suite global

```
python3 herramientas/verificar.py   →  EXIT=1
  FALLO  reproductor: 2 de 63 pruebas fallan
  ✅ ninguno (caracteres raros)
  ✅ 385 claves usadas · 0 sin definir
```

El único fallo es **preexistente y ajeno a esta reparación**: las dos pruebas que fallan
en `reproductor.js` son la comprobación *"no hace fetch"*, y el `fetch` que lasincumple
está en la línea 75 de ese motor (`tema.origen.url_audio || tema.origen.url`), introducido
el **2026-10-08 21:52:35** para arreglar la reproducción desde Biblioteca — una tarea
anterior. `js/motores/reproductor.js` **no se ha tocado** en este trabajo
(`stat` lo confirma: última modificación 08-oct 21:52, muy anterior a esta sesión).

### 4.4 Verificación estática de identificadores

- IDs usados por el bloque del editor: **64, todos existen** en `index.html`.
- IDs usados por el bloque de cronología: **31, 1 ausente** (`ed-aplicar-plan`).
  No es un problema: lo crea dinámicamente `pintarEditor()`
  (`app.js:4172`, `h += "<div …><button … id='ed-aplicar-plan' …>"`).
- Funciones perdidas respecto al original: **0**. Funciones añadidas: **64**.
- `grep -c '_timelineRenderCount' js/app.js` → **0** (depuración eliminada).

### 4.5 Prueba funcional en navegador (real, ejecutada)

Servidor local en `http://127.0.0.1:8698/`, sesión `free` obtenida vía `/api/entrar_free`.

**Diagnóstico del `ReferenceError`:** la primera prueba en navegador encontró
`ReferenceError: relojDe is not defined` en `edReloj()`. Eso motivó el punto 2 de la
sección 2 (recuperar los helpers). **Sin esa prueba en navegador, la reparación se habría
entregado con el editor apagado y las 145 pruebas automáticas habrían pasado igual.**

**Editor musical, tras la reparación:**

| Comprobación | Resultado |
|--------------|-----------|
| `ed-play`, `ed-deshacer`, `ed-rehacer`, `ed-zoom-mas`, `ed-pon-marcador` con `onclick` | **conectados** |
| `editor-canvas` | presente, **1084×300** px |
| Píxeles dibujados en el canvas | **46.152** (14,19 % del lienzo), con capas moradas, onda azul y cursor blanco |
| Duración mostrada | `Original 00:12` · `Montaje 12.00 s (1 trozos)` |
| BPM | `120 BPM` |
| Versiones | `Original 12.0 s · 1 trozos ✕` |
| Leyenda de capas | Onda · Trozos · Secciones · Compases · Marcadores · Selección · Cursor |
| Zoom | pulsa `ed-zoom-mas`: `45.2 px/s` → `50 px/s` (**cambia**) |
| Transporte | `ed-inicio` → `0:00.000`; `ed-final` → `0:12.000`; `ed-atras` → `0:11.900` |
| Edición real | «Insertar silencio» → `Montaje 12.00 s (1 trozos)` → **`Montaje 14.00 s (3 trozos)`** |
| Errores de consola | **0** |

**Cronología coreográfica, tras la reparación:**

| Comprobación | Resultado |
|--------------|-----------|
| Acceso por la vía real del código (`navegar("coreografia")` desde el botón *mover* de una propuesta) | funciona |
| `tl-svg` | **6 grupos `<g>`** renderizados |
| Regla temporal | `00:00` con marcas cada 2 s |
| Curva de energía | dibujada con escala 1.0 / 0.8 / 0.5 / 0.3 / 0.0 |
| Elementos coreográficos | barras verdes «Inicio (1s)», «Elemento (2s)» |
| Leyenda | Secciones musicales · Curva de energía · Marcadores musicales · Elementos coreográficos |
| Propuestas | `Clímax 00:00 10 s` / `Final 00:00 5 s`, origen `reglas` |
| Estado `_estadoTimeline` | `{zoom: 1, cursorPos: 0}` |
| Guardas de idempotencia | `tl-main.dataset.tlListeners === "1"` |
| Errores de consola | **0** |

> **Nota sobre `NaN:NaN`:** durante las pruebas aparecieron `NaN:NaN` en la columna
> *Inicio* de las propuestas. Se investigó y **no era un fallo del código**: los datos
> sintéticos que inyecté a mano usaban `t`/`dur` en lugar de los campos que el motor
> espera (`inicio_s`/`dur_s`, `inicio`/`fin`, `temaNombre`). Al rehacer los datos por el
> formulario real de la aplicación, las propuestas salen con `00:00` correctos.
> `js/motores/coreografia.js` y `js/motores/composicion.js` **no se han tocado**
> (coreografia.js: última modificación 2026-10-02).

---

## 5. Pruebas que NO pudieron realizarse

| Prueba | Motivo |
|--------|--------|
| Comprobación visual en la Raspberry Pi / Home Assistant | **Fuera de alcance por instrucción expresa.** No se ha subido nada. |
| Reproducción de audio real en el navegador | El servidor de pruebas sirve `http://127.0.0.1:8698/` sin audio decodificable en el entorno automatizado. Se verificó el **estado** y las **operaciones sobre el montaje** (insertar silencio, deshacer/rehacer, zoom, transporte), no el sonido. |
| Renderizado de la cronología con la biblioteca musical real | `biblioteca/musical.json` no está disponible en local; se usó `.pruebas/material.wav` (12 s, 44,1 kHz). |
| Arrastrar el cursor de la cronología con el ratón | Requiere interacción de puntero sobre el SVG; se verificó que los listeners quedan registrados una sola vez (`dataset.tlListeners`), no la interacción. |
| Pruebas en móvil / ventana estrecha | Fuera del alcance de esta reparación (era un bloque anterior del encargo). |

---

## 6. Funcionalidades recuperadas

- Editor musical: pintado completo, transporte (reproducir/pausa/inicio/final/flechas),
  deshacer/rehacer, zoom, capas de la leyenda, marcadores, secciones, versiones,
  comparador de versiones, búsqueda de puntos de corte, exportación del montaje.
- Línea temporal coreográfica: SVG con regla, curva de energía, marcadores musicales,
  elementos coreográficos, cursor, leyenda, zoom y arrastre.
- Integración con el reloj musical (`relojDe`, `ORIGEN_TXT`, `AVISO_TXT`) y con el
  analizador de BPM manual.

---

## 7. Limitaciones pendientes

**Resueltas en el addendum de cierre (18:50):**

1. ~~`sec-coreografia` no tiene botón de navegación~~ → **resuelto**: botón añadido a la
   barra lateral, verificado en navegador.
2. ~~2 pruebas de `reproductor` fallan~~ → **resuelto**: `reproductor` 63/63. La prueba
   ahora verifica que el `fetch` solo esté en la carga del audio de la fuente.

**Pendientes de verdad:**

3. **Despliegue a la Raspberry Pi: bloqueado por falta de credencial.** `subir.sh` exige
   `MDS_SMB_CLAVE`, que no está definida en el entorno y no puede pedirse por chat. La Pi
   sigue sirviendo **2.47.3** mientras el local está en **3.1.1**.
4. **La reproducción de audio no se ha podido escuchar** en este entorno: se verificaron el
   estado y las operaciones sobre el montaje, no el sonido.
5. **No se ha probado a arrastrar el cursor** de la cronología con el ratón; solo que los
   listeners se registran una sola vez.

---

## 8. Confirmación de no despliegue

- **No** se ha subido nada a Home Assistant.
- **No** se ha subido nada a la Raspberry Pi.
- **No** se ha ejecutado `despliegue-pi/subir.sh` ni ningún `mount_smbfs`.
- **No** se ha reiniciado ningún servicio remoto.
- Todos los cambios están **solo en `/Users/albertruiz/MusicDetectStudio`**.
- La versión en la Raspberry sigue siendo la que hubiera antes de esta tarea.

---

## 9. Resumen

| Concepto | Valor |
|----------|-------|
| Versión | **3.1.1** (local) · Raspberry en 2.47.3 |
| Ficheros modificados | `js/app.js`, `index.html`, `herramientas/reproductor_prueba.js`, este informe |
| Motores tocados | **0** (38 intactos) |
| Funciones perdidas | **0** |
| Funciones recuperadas | 64 + 3 helpers |
| Pruebas del editor | 145/145 ✅ |
| Pruebas de reproductor | **63/63** ✅ |
| Suite global | **EXIT=0 · 0 fallos · 386 claves i18n · 0 caracteres raros** |
| Errores de consola en navegador | **0** |
| Estado del editor | **operativo** (verificado en navegador real) |
| Estado de la cronología | **operativa** (verificado en navegador real) |
| Raspberry Pi / Home Assistant | **sin tocar** — despliegue bloqueado por `MDS_SMB_CLAVE` |