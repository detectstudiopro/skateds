# SkateDS — Pantalla «Importar desde URL» + reproducción en todas las plataformas

**Fecha:** 2026-11-15 · **Alcance:** correcciones visuales y de flujo de la
pantalla de importación por URL, y reproductor real para Apple Music, Deezer,
Amazon Music y TIDAL. TikTok e Instagram pasan al mismo camino que Spotify:
identifican, proponen candidatos y descargan del candidato confirmado.
**Producción NO modificada: estos cambios son locales y quedan pendientes de
autorización de despliegue.**

## 1. Defectos que venía arrastrando la pantalla (todos corregidos y medidos)

| Defecto | Causa raíz | Corrección |
|---|---|---|
| El reproductor salía **duplicado** | Al identificar, el bloque viejo de «Previsualización» montaba su `<iframe>` además del oficial de la canción identificada | El bloque viejo se apaga **entero** (con su título) cuando la identificación aporta reproductor, y las zonas pasan a una sola columna (`.iu-zonas.solo-der`) |
| El botón de cerrar **no se identificaba** como tal | La sec. 30 de `estilo.css` pinta **todos** los botones con el degradado morado usando `!important`; la X salía violeta con el glifo en gris | Excepción acotada a `#biblio-url-modal` (también con `!important`): la X lleva fondo del panel y borde visible → se lee como «cerrar» |
| «El color del texto» no casaba con la app | Consecuencia del anterior: el ✕ gris sobre violeta; y el estado/barra usaban el verde genérico | Estado «listo» y barra en el **cian frío** (`--detalle-frio`, el rol que el sistema reserva para avisos); en carga, el violeta de marca; el rojo se queda (semántico) |
| La carátula salía a la izquierda | Rejilla `128px 1fr` | Columna centrada: carátula **180×180 centrada al píxel** (`descentradaCentro = 0`), datos debajo |
| El minireproductor salía a 456 px pegado a la izquierda | Regla huérfana con `max-width: 456px` (tamaño histórico del embed de Spotify) | Fuera la regla huérfana; el `<iframe>` ocupa el ancho del bloque y se centra con `margin: 0 auto` |
| El diálogo del candidato no se cerraba al confirmar | «Sí, es esta» dejaba la tarjeta en pantalla | Se oculta **en el acto** al confirmar; «No, siguiente» avanza y al agotar candidatos lo dice |
| Al reabrir el importador se veía la canción anterior | `resetear()` no ocultaba `#iu-ident` ni `#iu-candidato` | Los oculta: el importador abre limpio |

## 2. Reproducción: qué se ha incorporido y con qué fuente

| Plataforma | Reproductor | Fuente (comprobada hoy) |
|---|---|---|
| Spotify | oficial | `open.spotify.com/embed/…` (oEmbed público) |
| Apple Music | **oficial, nuevo** | `embed.music.apple.com/<ruta>` — devuelve su reproductor (200) |
| Deezer | **oficial, nuevo** | `widget.deezer.com/widget/dark/<tipo>/<id>` (200; el antiguo `/plugins/player` ya redirige ahí) |
| Amazon Music | **audio de catálogo, nuevo** | El enlace trae el nombre del disco/tema → se busca en el catálogo de iTunes → vista previa de 30 s (`audio-ssl.itunes.apple.com`, responde 206). Marcado como **coincidencia**: la pantalla enseña el nombre encontrado para confirmarlo |
| TIDAL | **audio de catálogo, nuevo** | Metadatos de su página de embed + misma vista previa de 30 s del catálogo |
| YouTube / SoundCloud | oficial | los de siempre (siguen siendo los orígenes de descarga) |
| TikTok / Instagram | **sin reproductor: ficha de metadatos** (nombre, cuenta, carátula), como se pidió | oEmbed de TikTok si da título; si no, extractor de yt-dlp en modo «solo información» |

## 3. TikTok e Instagram: el mismo camino que Spotify

- El enlace de la red social **nunca se descarga**: `compatible: false`,
  `obtenerAudio: null`. El audio sale **siempre del candidato confirmado**
  (YouTube/SoundCloud), después de que la persona confirme el nombre.
- Metadatos → `buscar_candidatos` (yt-dlp `ytsearch`) → se muestra el nombre →
  «Sí, es esta» descarga de YouTube; «No, siguiente» pasa a la siguiente opción.
- Motivos que se dicen tal cual, sin inventar: TikTok bloquea la IP de este
  servidor para la lectura («Esa red social está bloqueando la dirección IP de
  este servidor…»), Instagram puede exigir sesión, y si no hay título no se
  busca coincidencia.

## 4. Defectos encontrados y corregidos durante la verificación

1. **El service worker servía `app.js`/`estilo.css` viejos** (`mds-15.18.1`):
   las mediciones salían con el CSS de antes. En local se desregistró y se
   borró su caché; en producción el `?v=` de `index.html` cumple esa función al
   desplegar.
2. **La vista previa de audio se montaba sin sonido**: mi propio código del
   éxito de identificación llamaba a `pararReproductor()`, que ya limpiaba
   también el `src` del audio nuevo. Separado en dos paradas (`pararReproductor`
   para el bloque viejo, `pararPreviaNueva` para el audio de catálogo) y la
   nueva quita el elemento entero.
3. **El `lookup` por ID de Apple no es fiable** (los IDs se reciclan: uno
   devolvía otra canción). Dos vías: primero el ID (con `?i=` manda, álbumes con
   `entity=song`), y si no resuelve o viene sin nombre, búsqueda por el nombre
   que trae el enlace, marcada como coincidencia.

## 5. Verificación (servidor local, puerto 8655, datos de prueba)

| Enlace | Resultado en vivo |
|---|---|
| Spotify | identificada, reproductor oficial 542×152 centrado, 5 candidatos, flujo completo con descarga real |
| Apple Music (ID actual) | «Believer — Imagine Dragons» por lookup, widget oficial 542×152 centrado |
| Apple Music (ID reciclado) | «Hello — Adele» por nombre, marcado coincidencia, widget oficial |
| Deezer | «Aerodynamic — Daft Punk», widget oficial 542×152 centrado |
| Amazon Music (con nombre) | «Mr. Brightside — The Killers», audio 30 s 420×40 centrado, responde 206 |
| Amazon Music (solo código) | error honesto: el enlace no lleva nombre que se pueda leer |
| TikTok | motivo real: IP bloqueada por la red social |
| Instagram | motivo real: la plataforma pide iniciar sesión |
| Vimeo | error honesto por configuración previa (metadatos desactivados); el reproductor de Vimeo existe en el motor — **pendiente de decidir** si se activa su oEmbed público |

Pruebas: `python3 -m unittest discover -s pruebas_gestion` → **119 OK**;
`node herramientas/editor-pegado-fundidos-prueba.js` → **31 OK, 0 fallos**.
Test nuevo: ninguna plataforma sin reproductor promete audio propio, y las de
catálogo siguen sin ser origen de descarga.

## 6. Pendiente

- **Despliegue sin autorización**: todo lo de este documento es local.
- Vimeo: activar o no su oEmbed público (decisión del usuario).
- TIDAL: el ID del banco de pruebas está muerto; la vía queda implementada y
  compartida con Amazon/Apple (metadatos + vista previa de catálogo), pero no
  se ha podido verificar con un enlace vivo de TIDAL desde este entorno.