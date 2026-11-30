# Siguiente fase — SkateDS

**Estado al cerrar (2026-11-07):** local en **v15.4.1** (siete incidencias
corregidas, manual por pantallas, barra homogénea, mapa conceptual e identidad
«Aurora cálida» aplicada) · producción en **v13.6.1** (sin cambios) · Cobalt con addon
preparado e instalación bloqueada.

Nada de esto está desplegado ni instalado. Todo espera autorización.

### Lo arreglado en este tramo (v14.2.1 local, sin desplegar)

| Bloque | Qué estaba mal | Qué se hizo | Prueba |
|---|---|---|---|
| 1. Administración | `pintarAdmin()` escribía 93 textos en español fijo y pisaba el HTML estático ya traducido | 93 claves nuevas en los 4 diccionarios + `T()` en `js/motores/roles.js`; el panel se repinta al cambiar de idioma | `herramientas/admin_i18n_prueba.js` (19/19) |
| 2. Métodos de acceso | el panel «Métodos de acceso» y el banner Pro estaban en español | 11 claves nuevas; `js/app.js` y el banner pasan por `T()` | la misma prueba + auditoría i18n |
| 3. Manual | el buscador solo indexaba el español; portada y nota decían 13 secciones/481 controles y «explicaciones solo en español» | el buscador usa `data-busqueda` (los 4 idiomas); portada y nota corregidas (14 secciones, 489 fichas, traducidas) | `herramientas/manual_pulir.py` + E2E con Chrome |
| 4. Editor musical | con `100vh` se salía de la pantalla en el teléfono (la barra va ARRIBA) | la altura la decide el CSS: `calc(100dvh - 20px)` en ancho, `auto` en estrecho | `herramientas/editor_responsive_prueba.js` (19/19, 5 viewports) |
| 5. PDF del manual | los 4 PDF eran las 13 capturas, las mismas en los 4 idiomas y sin texto | se generan con `Page.printToPDF` sobre el HTML interactivo: texto real y cada uno en su idioma | `herramientas/manual_pdf.mjs` (4/4) |

Además: `herramientas/i18n_auditoria.py` ya no marca como «hardcodeado» los
fragmentos que están dentro de `T(...)`, ni las claves de dato (`obj["campo"]`)
ni los mensajes de consola; y las tres pruebas nuevas están enchufadas a
`verificar.py` (suites `admin_i18n`, `editor_responsive`, `manual_pdf`).

---

## 7. Segunda pasada de diseño (v15.2.1, 2026-11-07) — HECHA, sin desplegar

La identidad «Neón sobre hielo» ya no es un fichero de tokens: **se ve en la
aplicación**. Ni una línea de JavaScript ni un elemento de HTML nuevos —todo son
reglas CSS al final de `css/estilo.css`, y se revierten borrando ese bloque—.

- Fondo con degradado y halo de ambiente (noche), barra lateral con riel de la
  marca, nombre en degradado con filete y **onda de medidor en SVG propio** bajo
  el lema.
- Tarjetas con degradado y brillo superior que se elevan al pasar el ratón,
  botones con degradado violeta y filete cian, chips con fondo tintado, tablas y
  listas que se encienden, diálogos con filete de neón.
- Contraste medido con `herramientas/contraste_tokens.py`: **29 parejas,
  0 fallos AA**. `prefers-reduced-motion` y `@media print` contemplados.
- `verificar.py`: **0 fallos**, 109 comprobaciones en verde.

Detalle, medidas y reversión: `docs/DISENO-v15.2.1.md`.

---

## 8. Barra homogénea y mapa conceptual (v15.3.1, 2026-11-07) — HECHA

- «Métodos de acceso» y «Cerrar sesión» ahora son pestañas como las demás
  (icono de llave y de puerta), y el pie de la barra queda coherente.
- El selector de IA y los de Idioma/Modo comparten tokens y miden lo mismo; el
  bloque «Manual en PDF» es una ficha con icono y título traducible.
- Nuevo **mapa conceptual** (la «lupa» de la barra): camino recomendado
  numerado, cuatro fases y 15 tarjetas con «para qué sirve», todas navegables.
  23 claves nuevas por idioma; los nombres se reutilizan de `nav.*`.
- `verificar.py`: 0 fallos, 2455 claves usadas, 0 sin definir.

---

## 9. Manual interactivo rehecho (v15.3.1, 2026-11-07) — HECHA

**Una pantalla a la vez**, como las pantallas de una aplicación: barra fija con
nombre, contador (3 / 14), anterior/siguiente, teclado (← →) y dirección
compartible (`#/musica`). La captura se abre en una luz a pantalla completa con
los marcadores de siempre, y la ficha se lee como documentación (nombre, dónde
está, siete campos). Nada perdido: 489 fichas, 481 marcadores, buscador en cuatro
idiomas, panel de detalle, impresión con las 14 secciones y los 4 PDF intactos.
`docs/MANUAL-v4.md`.

---

## 10. Identidad «Aurora cálida» aplicada (v15.4.1, 2026-11-07) — HECHA

Elegida la propuesta 09 del escaparate de diez (`propuestas/index.html`) y
**aplicada sobre la app real**: base fría de cristal + acción cálida
naranja→magenta; el cian se reserva para detalles y el foco; lo que se pulsa
lleva color sólido con **texto oscuro** encima (AA). Documentada en
`docs/IDENTIDAD-aurora-calida.md`, con las cinco reglas que la gobiernan.
Contraste: 23 parejas, 0 fallos AA. `verificar.py`: 0 fallos.

---

## 1. Validar el manual en Safari (sobre todo iPhone)

**Estado:** probado con Chrome (escritorio y viewport de móvil). **Safari no está validado.**

Cómo comprobarlo, sin instalar nada:

1. Desplegar v14.2.1 en la Pi (autorización previa) o abrir el manual desde el Mac
   sirviendo la app (`python3 servidor.py` en el proyecto → `http://localhost:8642/manual/index.html`).
2. En el iPhone, abrir la app, entrar y pulsar **📖 Manual**.
3. Comprobar, una por una:
   - que el botón aparece y abre el manual en otra pestaña;
   - que se ven las 13 capturas (Safari es estricto con el tamaño de imagen: las
     PNG son de 2880 px, si se ve la página en blanco o sin imágenes, este es el sitio);
   - que el selector de idioma cambia los textos y se recuerda al volver;
   - que los 476 marcadores abren su ficha (son botones sobre la imagen: comprobar
     el tamaño del dedo, 44 px mínimo);
   - que los 4 PDF se abren (Safari los descarga o los muestra según ajustes);
   - que el buscador filtra;
   - que al volver a la app el proyecto sigue intacto.
4. Mirar también los cinco controles del Editor musical cuyos marcadores están
   anclados al borde inferior de la captura: es la limitación conocida del paquete.
5. **Nuevo en v14.2.1:** el Editor musical en el iPhone. La barra lateral se pone
   ARRIBA y el panel ahora crece con la página en lugar de salirse de la pantalla:
   comprobar que la regla de tiempo, las pistas y el transporte se alcanzan
   bajando, y que en horizontal (844×390) el panel cabe. La prueba
   `herramientas/editor_responsive_prueba.js` lo mide en cinco viewports, pero
   **con Chrome**: el comportamiento de la barra de direcciones de Safari al
   girar solo se ve en un iPhone de verdad.
6. **Nuevo en v14.2.1:** los 4 PDF se generan con Chrome y tienen texto: comprobar
   que Safari los abre (antes los descarga siempre) y que se puede seleccionar
   texto dentro.

**Qué hacer si falla algo:** la causa estaría en el manual (imágenes grandes,
posición de marcadores) o en Safari (render de PNG muy grandes). No se arregla
cambiando el paquete a ciegas: se mide primero (consola de Safari por Web
Inspector) y se decide.

---

## 2. Desplegar v14.1.1 cuando lo autorices

**Qué sube:** `servidor.py` **no cambia** desde 13.6.1 en esta versión; el manual
son recursos estáticos más el botón. La lista exacta de ficheros que cambian
respecto a producción:

| Fichero | Motivo |
|---|---|
| `index.html` | botón «Manual» + bloque de PDF |
| `js/app.js` | conexión del botón y del selector de idioma |
| `js/i18n/dic_{es,ca,gl,eu}.js` | 3 claves nuevas (`nav.manual`, `nav.manualPdf`, `nav.manualPdfTitulo`) |
| `css/estilo.css` | estilo del bloque de PDF |
| `sw.js`, `version.txt`, `?v=` de `index.html` | versión 14.2.1 |
| `manual/index.html`, `manual/pdf/*.pdf`, `capturas/*.png` | el paquete (25 MB; PDF regenerados con texto) |
| `docs/MANUAL-USUARIO.md`, `herramientas/manual_e2e_prueba.mjs`, `herramientas/verificar.py`, `despliegue-pi/subir.sh` | documentación y pruebas |

**Procedimiento** (el de siempre, ya probado dos veces):

1. Copia de seguridad en la Pi: `cp -a /share/musicdetectstudio/app /share/musicdetectstudio/app.bak_pre_14_2_1_$(date +%Y%m%d_%H%M%S)` + SHA-256.
2. `./despliegue-pi/subir.sh` — ya incluye `manual` y `capturas` en `CARPETAS_CODIGO`, así que suben con lo demás (y los `.bak*` siguen sin subirse).
3. `ha apps restart local_mds`.
4. Verificar: versión 14.2.1, `HTTP 200`, `ha apps logs local_mds | grep -i motor`, y el E2E real con Chrome.
5. Prueba manual de un usuario real: pulsar «Manual», cambiar idioma, abrir un PDF.

**Riesgo:** bajo. No toca el servidor ni las APIs; son estáticos y un botón. Si
algo fuera mal, el rollback es la copia del paso 1.

---

## 3. Retomar Cobalt cuando decidamos resolver el bloqueo de GHCR

**El bloqueo, ya demostrado:** el builder de addons de esta Home Assistant tiene
red (un `RUN apk add --no-cache nodejs` construye sin problemas) pero **no puede
bajarse la imagen oficial `ghcr.io/imputnet/cobalt:11`** (el build falla con
"unknown error"; los logs del supervisor dan 403 con este token, así que no se ve
el motivo exacto). No es un problema de ARM64: el manifiesto publica `linux arm64`.

**Caminos, en orden de coste:**

1. **Permitir que el builder baje de ghcr.io** (el más limpio). Según qué lo
   bloquee: registro de Docker, proxy del builder o caché de imágenes. Requiere
   acceso al host de HAOS o al supervisor con permisos de administrador.
2. **Dejar la imagen ya presente en la Pi** (por ejemplo, llevándola desde otro
   equipo con `docker save`/`docker load` vía Samba o SSH). Con la imagen en
   local, mi addon construye sin bajar nada: es el camino con menos fricción.
3. **Construir sobre la imagen base**, como hace FreeLLMAPI: `FROM ghcr.io/home-assistant/base:3.21`
   + `apk add nodejs` + el código de Cobalt **vendorizado** con sus dependencias
   compiladas para musl. Es viable (el builder tiene red), pero exige preparar el
   bundle; no es un `npm install` normal: es un workspace de pnpm con módulos
   nativos (`isolated-vm`, `ffmpeg-static`).

**Lo que ya está hecho y se conserva:** `despliegue-pi/cobalt/{config.yaml,Dockerfile,run.sh}`
—el addon completo, con la clave generada en `/data` (persistente), `API_AUTH_REQUIRED=1`,
CORS cerrado y puerto publicado solo en la red local. El supervisor ya lo reconoció
(`local_cobalt`, `aarch64`), así que la estructura es correcta.

**Lo que sigue pendiente de Cobalt:** una descarga real de prueba (hace falta una
URL de YouTube autorizada) y las medidas de RAM/swap/CPU durante el remux.

---

## 4. Lo que no hay que hacer

- No desplegar v14.2.1 sin autorización (ni v14.1.1: sigue sin desplegar).
- No instalar Cobalt, Node, Deno ni FFmpeg.
- No tocar LibraryDS.
- No cambiar puertos, DNS, certificados ni configuración de red.

---

## 5. Misión de rediseño (v15.0.1, 2026-11-07) — HECHA, sin desplegar

Cinco frentes, todos comprobados:

| Frente | Qué se hizo | Prueba |
|---|---|---|
| Identidad visual | tokens propios («Neón sobre hielo») con contraste AA medido en tema oscuro y claro; los nombres antiguos de variables quedan como alias | `contrast.py` 0 fallos; capturas en `replica/` |
| Editor musical | vestido con la identidad, alto por CSS, transporte semántico | `editor_responsive_prueba.js` 19/19 |
| Internacionalización | 683 textos hardcodeados → T(...) en 4 idiomas, ~1.100 claves nuevas | `i18n_auditoria.py`: 2435 usadas · 0 sin definir |
| Manual | identidad nueva, buscador en 4 idiomas, portada honesta | E2E con Chrome, 489 fichas, 3423 etiquetas |
| PDF | 4 PDF reales generados con Chrome desde el HTML | `manual_pdf.mjs` 4/4, texto extraíble por idioma |

`verificar.py` completo: **0 fallos**.

Pendiente de verdad (no hecho, con su motivo):
- **Safari/iPhone físico**: solo medido con Chrome (emulación). La barra de
  direcciones dinámica (`dvh`) y el giro se comprueban en un iPhone real.
- **Capturas didácticas del manual** (recortes, flechas, diagramas): las
  capturas actuales son de pantalla completa, ya traducidas y con la identidad
  nueva; las ampliaciones anotadas no están hechas.
- **Recorridos guiados y ayudas contextuales** nuevas: no añadidas.


## 6. Misión de recuperación (v15.1.1, 2026-11-07) — HECHA, sin desplegar

Siete incidencias investigadas, corregidas y probadas en Chrome real. Causa,
corrección y prueba de cada una en `docs/INCIDENCIAS-v15.1.1.md`. Resumen:

| # | Incidencia | Causa | Corrección |
|---|---|---|---|
| 1 | Lentitud del Mac | El agente (OpenCode) y la depuración de la misión, no SkateDS (servidor :8642 a 0,0 % CPU) | Cerrada la instancia de prueba olvidada en :8645; documentado |
| 2 | Editor negro e ilegible | Colores del editor escritos a mano en oscuro, ignoraban el tema | Tokens por tema + `varCSS()` en el lienzo; contraste AA medido (0 fallos) |
| 3 | Menús del editor | `ReferenceError: altoEditor is not defined` en `buildLayout()` mataba `init()` | Referencia huérfana eliminada |
| 4 | Editor exigía proyecto | El mismo error: el arranque del editor no llegaba | Con el arranque vivo: carga, reproduce y persiste sin proyecto |
| 5 | Retirar pista (preexistente) | El cuadro obligaba a descargar copia antes de retirar | `MDS.confirmarRetirar()`: Sí / No / Cancelar, con el original intacto |
| 6 | Manual sin descripciones | Fichas ocultas por defecto + panel que leía `c.f[k]` (inexistente) | Apartados abiertos al abrir y al saltar; panel lee `c.f[idioma][campo]` |
| 7 | Rediseño no se apreciaba | Tokens sin integrar y paleta oscura casi idéntica a la anterior | Firma «Neón sobre hielo» aplicada: degradado violeta→cian en marca, nav, botones, títulos y tarjetas |

**Extra:** `js/motores/admin_datos.js` llamaba a `T(...)` donde `T` era la
temporada («2027»): el panel de Administración se quedaba a medias. Corregido.

**Pruebas nuevas enchufadas a `verificar.py`:** `editor_temas` (editor en los dos
temas), `retirar_pista` (Sí / No / Cancelar y fallo de copia) y
`manual_interactivo` (fichas visibles, buscador, 4 idiomas, PDF intactos).

**Verificación:** `verificar.py` completo en verde — **0 fallos**, 109
comprobaciones, con las tres suites nuevas (`editor_temas`, `retirar_pista`,
`manual_interactivo`) y `editor_responsive` en 23/23. i18n: 2439 claves usadas,
0 sin definir.

**Zona protegida:** los 4 PDF del manual no se han tocado (ni contenido, ni
nombres, ni selector de idioma) y producción sigue en v13.6.1.

**Hallazgo fuera de SkateDS que explica la lentitud del Mac:** el disco está al
100 % (0,1 GB libres de 113 GB). Con el disco lleno macOS no puede escribir el
intercambio y todo va lento. SkateDS no consume nada (servidor a 0 % CPU, 5 MB).
Liberado lo que ocupaba la depuración de la misión (~200 MB) → 0,26 GB libres.
Queda por liberar, y es decisión de quien usa el equipo: `~/Library/Caches`
(2,4 GB), `versiones/` (440 MB) y los `backups_locales/` del proyecto (1,2 GB,
que esta misión no puede borrar).