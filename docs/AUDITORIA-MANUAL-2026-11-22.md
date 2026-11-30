# Auditoría del manual de SkateDS y propuesta de reformulación

**Fecha:** 22 de noviembre de 2026 · **Referencia:** el manual de LibraryDS
(`~/LibraryDS/frontend/manual/`) · **Objetivo:** que el manual de SkateDS sea
práctico y funcional, **sobre todo en el móvil**, sin desplegar nada sin
autorización.

---

## 1. Lo que hay hoy en SkateDS

| Pieza | Estado medido |
|---|---|
| `manual/index.html` | **4.426.857 bytes** (4,3 MB) en un solo fichero |
| — de los cuales texto | 2.970.000 bytes repartidos en 489 «fichas» de referencia (14 secciones) |
| — de los cuales un `<script>` | 1.317.345 bytes: **un `var DATA = {…}` gigante** con TODO el texto otra vez, en 4 idiomas, en una sola línea de 1,3 MB |
| Capturas | 13 PNG en `capturas/` (4,3 MB) referenciados como `../capturas/…` |
| PDF | `manual/pdf/manual_{es,ca,eu,gl}.pdf` — **27 MB cada uno, 108 MB en total** |
| Idiomas | es / ca / eu / gl con selector propio (clave `mds_manual_idioma`) |
| Apertura | `window.open("manual/index.html", "_blank")` → pestaña nueva |
| Acceso | **requiere sesión** (303 al login): no es público |

### Problemas medidos, no opiniones

1. **Las capturas están rotas en producción.** `capturas/` no existe en el
   servidor (comprobado con `ls` remoto y con `curl`): las 13 imágenes dan 404.
   El manual lleva desde su despliegue enseñando huecos.
2. **4,3 MB para leer texto.** En el móvil, con datos, son segundos de pantalla
   en blanco. Un manual se consulta *mientras* se usa la app: no puede tardar
   más en abrirse que la acción que explica.
3. **27 MB por PDF.** Imposible de consultar en el teléfono; y el texto se
   duplica (HTML + 4 PDF + DATA), así que **cada corrección exige tocar 6
   sitios** — por eso el manual envejece solo.
4. **Móvil dejado a un rincón.** Sidebar fija de 262 px con el contenido
   desplazado a su derecha: en una pantalla de 390 px quedan 128 px útiles.
   El índice solo se vuelve desplegable por CSS, sin botón ni cierre: para
   consultar un capítulo hay que Volver arriba y buscarlo entre 20 entradas.
5. **Sin salida a papel.** No hay botón de imprimir; quien quiere papel tiene
   que bajarse 27 MB.
6. **Con estilo propio antiguo** («Neón sobre hielo», `--acento:#5b3fe0`) que
   **ya no es la identidad de la app** (hoy es «Aurora»: lila/violeta en Día,
   cristal oscuro en Noche) y **sin modo Noche**: se ve siempre claro.

## 2. Cómo lo hace LibraryDS (el modelo a seguir)

`frontend/manual/` = **128 KB en total**: un `index.html` de 37 KB +
`dic_manual.js` (56 KB, es/ca/en) + 7 esquemas SVG ligeros.

| Decisión | Por qué funciona (y sobre todo en el móvil) |
|---|---|
| **Una página, cero dependencias** | Abre al instante; no hay build, ni framework, ni 108 MB de PDF que mantener |
| **Índice fijo en escritorio, cajón con ☰ en móvil** | En el móvil el contenido ocupa la pantalla entera y el índice se abre cuando se necesita |
| **Buscador sobre el texto** | Escribe «exportar» y te dice qué capítulos lo tratan: se consulta sin leer 20 capítulos |
| **Índice que se ilumina según lees** (`:target-current`) | Siempre sabes dónde estás |
| **Esquemas SVG en lugar de capturas** | Pesan KB, no MB; se ven en cualquier tamaño; nunca se rompen ni quedan desactualizadas como una captura |
| **Botón «Imprimir el manual»** con `@media print` | Sale en papel desde el navegador, en cualquier idioma, sin PDF de 27 MB |
| **Texto en un diccionario** (`data-mk` + `dic_manual.js`) | **Una sola fuente de verdad**: corregir un texto es tocar UN fichero, no seis |
| **Idioma heredado de la app** (misma clave de configuración) | Entras en catalán y el manual también, sin configurar nada |
| **Manual público** (misión `SEO-MANUAL-PUBLICO-001`) | Se puede enlazar, buscar y consultar sin cuenta |
| **Capítulos cortos**: introducción + pasos + un consejo + un aviso | Se lee de pie, con el móvil en una mano |

---

## 3. Propuesta para SkateDS (misma arquitectura, identidad propia)

**Nada de copiar el diseño de LibraryDS**: misma *arquitectura*, identidad
«Aurora» de SkateDS (Día: lila→blanco con violeta; Noche: cristal oscuro) y
**Modo Auto/Día/Noche con la misma regla por hora que la app** (7:00–19:59
claro) — el manual y la app comparten la clave `mds_tema`, así que cambiar el
modo en uno cambia en los dos.

### Estructura propuesta (20 capítulos)

1. Bienvenida · 2. La interfaz de un vistazo · 3. Entrar y perfiles ·
4. Proyecto · 5. Reglamento y temporada · 6. Música · 7. **Editor musical** (la
ventana profesional) · 8. Multipista · 9. Compositor musical · 10. Composición ·
11. Análisis · 12. Validación · 13. Coreografía · 14. Mapa de energía ·
15. Resultado · 16. Biblioteca · 17. Exportar e importar (proyecto JSON,
`.aup3` compatible con Audacity, WAV/MP3, MIDI como audio) · 18. Ajustes:
idioma y Modo · 19. Administración · 20. Cuando algo no funciona

Cada capítulo: una frase de qué es, los pasos en orden, un consejo y (si
hace falta) un aviso — con los **nombres reales de los botones** de la app.

### Decisiones que propongo tomar

| Decisión | Propuesta |
|---|---|
| Capturas PNG | **Fuera**. Esquemas SVG dibujados con la paleta (5 esquemas). Si más adelante se quieren capturas reales, se añaden como imágenes sueltas con carga diferida, nunca embebidas |
| PDF de 27 MB × 4 | **Fuera del camino habitual**: botón «Imprimir» (→ PDF del navegador). Los PDF actuales se conservan en local como histórico hasta que confirmes que no se echan de menos |
| Texto duplicado | **Una sola fuente**: `dic_manual.js`. La suite de idiomas del proyecto (`herramientas/i18n_auditoria.js`) se amplía para exigir las 4 lenguas con las mismas claves |
| Acceso | Propongo **público sin sesión** (como LibraryDS): el manual no muestra nada privado y así se puede consultar desde el móvil antes de entrar. **Requiere tu visto bueno** (cambio en `servidor.py`) |
| Enganche con la app | El botón Manual abre `manual/index.html` como ahora, y el selector de PDF desaparece del nav |
| Ayuda contextual (`?`) | **Se queda**: es otra cosa (explica un elemento concreto) y el manual la menciona como atajo |

### El manual sabe quién lo está leyendo (regla del propietario)

> **Los usuarios Free y Pro NO ven nada del menú Admin. El capítulo de
> Administración solo aparece cuando se entra con usuario Admin, y entonces el
> manual lo incluye TODO.**

Cómo se resuelve sin adornos:

1. La app, justo antes de abrir el manual, escribe en `localStorage` el rol de la
   sesión (`mds_manual_rol`) — el mismo gesto que ya hace con el idioma
   (`mds_manual_idioma`). Así el manual abre **ya correcto**, sin destello.
2. Además, el manual pregunta al servidor (`POST /api/rol`, con `{}`). Si
   confirma `admin`, muestra el capítulo 19 y su entrada en el índice.
   Ojo: `/api/rol` es POST; por GET contesta 404.
3. **Si no se puede confirmar, no se muestra**: el manual nunca promete ser
   completo cuando no puede demostrarlo. Un visitante anónimo (manual público)
   ve el manual Free/Pro, con una nota honesta: «Si entras como administrador y
   abres el manual desde la aplicación, verás también el capítulo de
   Administración».
4. Ninguna otra parte del manual cambia según el rol: las funciones de Free,
   Pro y Administrador son las mismas salvo la administración.

### Prototipo

`manual-v2/` (local, **no desplegado**): `index.html` (página única, esquemas
SVG incluidos, Modo Auto/Día/Noche, buscador, cajón ☰ en móvil, imprimir) +
`dic_manual.js` (es completo; ca/eu/gl completos en la maquinaria, los 20
títulos, las 20 introducciones y los capítulos 1 a 4; el resto de capítulos
hereda el español hasta terminar la traducción).

**Para verlo:** `tools.browser.preview` sobre `manual-v2/index.html`.

### Comprobado en el navegador (servidor estático de prueba, rol simulado)

| Qué | Resultado |
|---|---|
| Capítulos en la página | 20 |
| Índice con rol **free** | 19 entradas, capítulo 19 oculto, nota honesta visible |
| Índice con rol **admin** | 20 entradas, capítulo 19 visible |
| Versión real | `Versión 15.20.33` leída de `version.txt` |
| Idioma catalán | títulos, índice y botones traducidos; elección guardada |
| Idioma gallego | idem |
| Buscador «fundido» | 2 capítulos (primero «7 · Editor musical») |
| Buscador «Audacity» | 2 capítulos (primero «17 · Exportar e importar») |
| Modo Día / Noche | paleta correcta en los dos |
| Cajón ☰ (media query de móvil) | abre (clase + cortina + `inert` + `aria-modal` + `role="dialog"`), cierra con Escape y al elegir capítulo, el foco vuelve al ☰ |
| Índice que se ilumina | cálculo por posición verificado con los `offsetTop` reales (6 casos) |
| Scroll-spy nativo | se mantiene en el CSS como mejora progresiva; la maquinaria **no** depende de él |

### Comprobado contra el servidor real (instancia local aislada, datos aparte)

| Qué | Resultado |
|---|---|
| `/manual/index.html` **sin sesión** | HTTP 200 (público, como se pidió) |
| `/manual/dic_manual.js` **sin sesión** | HTTP 200 |
| `/version.txt` **sin sesión** | HTTP 200 (nuevo: lo lee la cabecera del manual) |
| La app con sesión de admin | abre normal, **sin rastro del bloque de PDF** |
| Botón Manual con sesión admin | escribe `mds_manual_rol=admin` e `mds_manual_idioma`; el manual abre con el capítulo 19 y 20 entradas de índice |
| Manual con sesión admin | `body.es-admin`, capítulo visible, nota honesta oculta |
| Manual de un visitante anónimo | 19 entradas, capítulo oculto, nota visible, `Versión 15.20.34` del servidor |
| Consola | 0 errores (el 401 de `/api/rol` sin sesión es la respuesta correcta del servidor y se gestiona en silencio) |

---

## 4. Lo que NO se ha tocado

Ni un byte de producción. El prototipo vive en `manual-v2/`, fuera del camino
de despliegue, y los ficheros actuales (`manual/`, `js/motores/ayuda.js`,
`index.html`, `servidor.py`) siguen igual.

## 5. Lo que haría falta para construirlo de verdad (cuando digas)

**HECHO (v15.20.34, en local, sin desplegar):**

1. ✅ `manual-v2/` copiado a `manual/`: 108 KB en total (index.html 50 KB +
   dic_manual.js 55 KB) frente a 112 MB anteriores.
2. ✅ `js/app.js`: escribe `mds_manual_rol` junto a `mds_manual_idioma` justo
   antes de abrir el manual.
3. ✅ Fuera del nav el bloque «Manual en PDF», y fuera las 6 claves de idioma
   que solo servían a esos enlaces (la auditoría de la app queda a 0 faltas).
4. ✅ Los cuatro idiomas completos: **156 claves × 4 = 624 traducciones**, con
   herramienta propia `herramientas/manual_auditoria.js`
   (`node herramientas/manual_auditoria.js`, o `-v` / `-i ca`).
5. ✅ `/manual/` y `/version.txt` públicos en `servidor.py` (sin sesión).
6. ✅ Los 4 PDF de 27 MB archivados en
   `backups_locales/manual-antiguo-20261123_062422/` (con el HTML antiguo) y
   **fuera del despliegue**.

**Queda pendiente:** tu «desplega».