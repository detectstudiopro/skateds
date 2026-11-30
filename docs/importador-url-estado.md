# Importador de audio desde URL — estado

**Fecha:** 2026-10-18
**Estado:** funcionando de principio a fin (verificado en navegador)

---

## Qué hace

Se pega una dirección y se trae el audio a MusicDetectStudio. El audio se
**decodifica en el navegador** (`decodeAudioData`) y el análisis musical entero
también (`js/motores/analisis.js`). El servidor solo descarga el archivo y lo
pasa de largo: no decodifica ni analiza.

## Las tres rutas

| Ruta | Cómo entra el audio | Conectores |
|---|---|---|
| **Directa** | `fetch` normal a un `.mp3/.wav/.m4a/.ogg/.flac/.aac/.opus/.aif`, `blob:` o `data:audio/` | `directo` |
| **YouTube** | El servidor baja con `yt-dlp` y devuelve el `.m4a` | `youtube` |
| **Vimeo / SoundCloud** | Solo reproductor oficial embebido. **No se descarga** | `vimeo`, `soundcloud` |

## Los cuatro destinos

- **Añadir a Música** — crea el tema y guarda el audio en IndexedDB. **Pide proyecto.**
- **Añadir al Editor musical** — crea pista y clip en la composición. **No pide proyecto.**
- **Añadir a Multipista** — pista + clip con el **mismo buffer** ya descargado. **Pide proyecto.**
- **Añadir al proyecto** — lo de Música y además **guarda** el proyecto. **Pide proyecto.**

«Añadir a ambos» se retiró: quien quiere Música y Editor pulsa los dos botones.

## Progreso real

No hay barra de mentira. El servidor lleva un registro de trabajos
(`_JOBS_IMPORTAR`) y el navegador pregunta cada 500 ms a
`/api/importar-url/estado`. El texto y el porcentaje son los que yt-dlp va
diciendo: tamaño downloaded y velocidad.

## Endpoints

| Ruta | Verb | Qué hace |
|---|---|---|
| `/api/importar-url` | POST | Crea el trabajo y devuelve `{trabajo}`. **No descarga aquí.** |
| `/api/importar-url/estado` | GET | `{estado, progreso, pct, titulo, duracion}` |
| `/api/importar-url/archivo` | GET | Devuelve el audio **en crudo** (`audio/mp4`) + cabeceras `X-MDS-Titulo/Duracion/Extension`. Entregado, borra el temporal. |

Se eligió esta arquitectura en vez de descargar dentro del POST porque una
descarga de varios minutos en una respuesta HTTP normal deja al usuario sin
saber nada durante la espera.

## Por qué `.m4a` y no MP3

Convertir a MP3 necesita **ffmpeg**, que **no está instalado** en esta máquina.
yt-dlp sí puede *descargar* el audio sin ffmpeg, pero no lo puede
*transformar*: son dos cosas distintas.

El `.m4a` (AAC) lo decodifican de serie Safari, iOS, Chrome y Android — donde
se usa MDS — y ocupa menos que un MP3 equivalente. Por eso se pide el `.m4a`
(`bestaudio[ext=m4a]/140/bestaudio`) y se entrega sin tocar.

> **Aviso:** en la cadena de formatos, entre corchetes va un **filtro**
> (`[ext=m4a]`), nunca el nombre a secas (`bestaudio[m4a]`). Con `[m4a]`
> yt-dlp responde `Invalid filter specification` y no descarga nada.

## Base64 fuera

Antes el audio volvía como base64 dentro de JSON: un `.m4a` de 9.8 MiB
ocupaba **13.1 MiB** de JSON y vivía dos veces en memoria. Ahora se manda en
crudo, con streaming y `Content-Length` real.

## Topes

| Límite | Valor | Motivo |
|---|---|---|
| `MAX_AUDIO_IMPORTAR` | 64 MiB | Por encima no es una canción, es una canción larga |
| `MAX_MINUTOS_IMPORTAR` | 30 min | Un vídeo largo se corta con mensaje claro |
| `HOSTS_IMPORTAR` | dominios escritos a mano | Nunca los elige quien llama |

`_host_permitido_importador()` rechaza **siempre** la red interna
(`localhost`, `127.0.0.1`, `::1`, `*.local`, IP literales), aunque llegaran a
estar en la lista por error.

## Archivar temporales

Cada trabajo tiene su directorio en `$TMPDIR/mds_import_*`. Se borra:
- al entregar el audio,
- al fallar la descarga,
- a los 180 s si nadie lo recogió (`_jobs_limpiar()`).

**Limitación conocida:** si el proceso recibe `SIGKILL` (`kill -9`) a mitad de
una descarga, el temporal se queda. Un `SIGKILL` no ejecuta manejadores de
salida, así que no hay forma de limpiarlo desde el propio proceso.

## Análisis único

`analisis.analizar()` se pide **una sola vez** por canción y se guarda en
`estado.analisis`. Los destinos siguientes lo reutilizan de memoria.

Medido: 3 destinos → **1 sola llamada** al analizador (7.772 ms la primera,
1 ms y 0 ms las siguientes).

> **Ojo:** `analisis.analizar()` recibe el **ArrayBuffer crudo**, no el
> AudioBuffer — el motor se decodifica por su cuenta. Pasarle un AudioBuffer
> revienta con `arrayBuffer.slice is not a function`, porque un AudioBuffer no
> tiene `.slice()`. El AudioBuffer se guarda aparte para el editor.

## Bug corregido: el audio no se guardaba

`MDS.proyecto.audio.guardar(temaId, blob)` espera un **Blob** y devuelve una
**Promise**. El código anterior pasaba un `AudioBuffer` y no esperaba la
promesa, dentro de un `try{}catch(e){}`. Resultado: el tema se creaba y
parecía funcionar, pero sin audio detrás — los consumidores hacen
`blob.arrayBuffer()` y un AudioBuffer no tiene ese método.

Ahora se crea el `Blob` correcto y se **espera** la promesa. Si falla, el
tema se marca `sinAudioLocal` y **se avisa**, en vez de fallar en silencio.

## Errores

`_error_importar()` traduce los errores de yt-dlp al idioma de la interfaz,
buscando por trozos sueltos en vez de frases enteras (yt-dlp cambia el orden
de las palabras entre versiones: `This video is unavailable` y
`Video unavailable` son el mismo fallo).

| Situación | Mensaje |
|---|---|
| Vídeo borrado o dirección mala | Ese vídeo ya no está disponible… |
| Restringido por edad | Ese vídeo está restringido por edad. |
| Pide iniciar sesión | La plataforma pide iniciar sesión… |
| Solo en otro país | Ese vídeo no está disponible en este país. |
| Protegido (DRM) | Ese vídeo está protegido y no se puede leer. |
| Se agotó el tiempo | Se agotó el tiempo esperando a la plataforma. |

## Restricción al administrador — PREPARADA, NO ACTIVA

Interruptor en `config.json`:

```json
{ "importar_url_solo_admin": true }
```

- `false` (como está ahora) → cualquiera con sesión puede usarlo.
- `true` → los tres endpoints devuelven `SIN_PERMISO`.

Se prueba **en el servidor**, no ocultando el botón: esconder un botón no
restringe nada, el endpoint seguiría respondiendo. `_importar_url_permitido()`
es lo que manda, y los tres endpoints lo llaman.

Para activarlo: poner el interruptor en `true` en `config.json` y reiniciar.

## Estado de las pruebas

| Qué | Resultado |
|---|---|
| `herramientas/importador-url-prueba.js` | **43 / 43** |
| Suite JS completa (44) | 43 pasan |
| Suite Python (7) | **7 / 7** |
| Descarga real end-to-end | 10.271.496 bytes, `ftypdash`, 634,62 s, 2 canales |
| Guardado y relectura | Blob OK, re-decodifica a 634,62 s / 2 canales |
| Temporales tras 3 ciclos | **0** |
| Errores de consola | **0** |

El único fallo de la suite JS es `multipista_regresion_prueba.js`
(13 defectos de menús). **Preexistente**: se comprobó contra el `app.js`
anterior y salen exactamente los mismos 13.

## Qué queda pendiente

- **La revisión legal**, acordada para después. Este documento es técnico.
- **yt-dlp se rompe** cada vez que YouTube cambia algo. Es inherente a la
  herramienta, no un fallo del código.
- Un `.m4a` muy raro podría no decodificar en algún navegador; hay mensaje
  explicativo para ese caso.

## Ficheros que toca

| Fichero | Qué |
|---|---|
| `servidor.py` | `HOSTS_IMPORTAR`, topes, registro de trabajos, `_error_importar`, los 3 endpoints, `_buscar_yt_dlp/_buscar_ffmpeg`, `_host_permitido_importador`, `_importar_url_permitido` |
| `js/motores/importador-url.js` | Conectores, flujo con progreso, análisis único, los 3 destinos |
| `js/app.js` | Modal: progreso, botón «ambos», destinos, errores |
| `js/i18n/dic_{es,ca,gl,eu}.js` | 9 claves nuevas + textos corregidos + duplicados eliminados |
| `herramientas/importador-url-prueba.js` | 43 comprobaciones |

## SATICS — por qué no se usa

`https://satics.pl/es/` se identifica como **«Ytmp3», un convertidor de
YouTube a MP3**, no como una herramienta educativa. Comprobado:

- `robots.txt`: `User-agent: *` → **`Disallow: /convert/`**.
- `GET /es/convert/` → **302** a la portada. Es un formulario `POST`, no una API.
- Su `sitemap.xml` apunta a **otro dominio** (`ytmp3.im`), y enlaza a una red
  de espejos (`mp3juice`, `y2mate`, `tubidy`…).
- El botón que había en MDS **leía la URL y la descartaba**: abría la portada.

No hay integración posible, y automatizarlo iría contra su `robots.txt`.
Por eso se quitó el botón y se usa `yt-dlp`, que ya estaba instalado y corre
en la máquina propia, sin depender de terceros.
---

# Actualización del 18 de octubre (segunda tanda)

## Apariencia: se acabaron los colores escritos a mano

El modal se montaba con `background:#1b1e27`, `color:#e8ebf2` y compañía
puestos en el `style` de cada elemento. Con el tema oscuro casaba por
casualidad; con el tema de **día** la caja quedaba **negra con letras casi
blancas encima**.

Ahora todo el aspecto viene de clases que usan las variables del tema
(`.modal-velo`, `.modal-caja`, `.modal-estado`, `.modal-barra`, `.modal-pie`…),
definidas al final de `css/estilo.css`. Cambiar `data-tema` lo arregla solo.

Comprobado con `getComputedStyle`:

| | tema noche | tema día |
|---|---|---|
| caja | fondo `rgb(27,30,39)`, texto `rgb(232,235,242)` | fondo `rgb(255,255,255)`, texto `rgb(28,31,39)` |
| campo | fondo `rgb(35,39,51)` | fondo `rgb(255,255,255)` |

Detalles de Safari/iOS que se corrigieron de paso:
- El campo de la URL a **16px**. Con los 14.5px del estilo general, iOS hace
  **zoom al enfocarlo** y el usuario tiene que alejar a mano.
- `@supports (-webkit-touch-callout: none)` + `-webkit-fill-available` para que
  la caja ocupe la altura real cuando la barra de direcciones se mueve.
- `:focus-visible` en vez de `:focus`, para que el anillo no aparezca al
  hacer clic con el ratón.

## Cada botón lleva a su destino

| Botón | Qué hace | A dónde lleva |
|---|---|---|
| **Añadir a Música** | Guarda el tema con su audio y su análisis | pestaña **Música** |
| **Añadir al Editor musical** | Crea la pista por el camino del propio editor | pestaña **Editor musical** |
| **Añadir a ambos** | Los dos, con el mismo audio y el mismo análisis | termina en el **Editor musical** |
| **Añadir al proyecto** | Lo de Música **y además guarda el proyecto** | pestaña **Proyecto** |

### Se reutilizó el camino que ya existía

- **Editor**: nueva función `anadirBufferAEditor(buf, nombre, origen)` en
  `editor-musical-ui.js`. Llama al **mismo** `anadirAudioAEditor` que usan
  «Importar audio» y «De la biblioteca», y le encaja encima `fitView()` +
  `renderAll()`. No hay una segunda vía de importación.

  Antes el importador se construía la pista a mano y ponía `peaks: null`: la
  pista entraba pero **sin forma de onda**. Ahora salen los picos, que es lo
  que la dibuja.

- **Música**: el mismo camino que `añadirArchivos` al meter un archivo del
  disco: `audio.guardar(id, blob)` y el tema a `proyecto.actual.musica.temas`.

- **Navegar**: `window.navegar("musica" | "editor-musical" | "proyecto")`, la
  misma función que las pestañas.

### Dos cosas que hubo que exportar

`pintarTemas` y `guardarLocal` eran internas de `app.js`. Sin ellas, «Añadir a
Música» no podía repintar la lista y «Añadir al proyecto» no podía guardar.
Ahora están en `window`, junto a `navegar`, que ya estaba exportada por el
mismo motivo.

## Los destinos informan por separado

Cada destino devuelve `{ok, destino, ...}` en vez de rechazar a secas. Con
«ambos», un fallo a medias ya no se puede confundir con un éxito completo:

| Se rompe | Resultado |
|---|---|
| el Editor | `ok:false`, `musica.ok:true`, `editor.ok:false`, con su mensaje |
| el guardado de Música | `ok:false`, `musica.ok:false`, `editor.ok:true` |
| los dos | `ok:false` y los dos mensajes |

Comprobado también con «no hay proyecto abierto».

## Fallos reales encontrados probando

1. **La ventana se quedaba muerta al reabrirla.** `resetear`, `irA` y el resto
   estaban dentro del `if (!modal)`, así que en la segunda apertura ya no
   existían: `resetear is not a function`. Ahora todo se rehace en cada llamada.
2. **«Añadir a Editor musical» guardaba pero no navegaba.** El código leía
   `r.editor.ok`, pero un destino suelto devuelve `{ok}`, no `{editor:{ok}}`:
   siempre daba falso. La pista quedaba cargada y el usuario se quedaba donde
   estaba.
3. **Etiquetas de botón incoherentes**: se usaban las claves `urlDestino*` (el
   *nombre* del destino, para el mensaje) como etiqueta del botón, así que se
   leía «Música» en vez de «Añadir a Música». Separadas en `urlBtn*`.
4. **El nombre en un `data:` URL era el base64 entero.** Ahora sale
   «audio importado» cuando el «nombre» no lo es.

## Pruebas ejecutadas

| Prueba | Resultado |
|---|---|
| **A** Música | Navega a Música, la canción sale en el selector y **se reproduce** (634,62 s) |
| **B** Editor | Navega al Editor, pista con **forma de onda** dibujada (242.000 px) |
| **C** Ambos | 0→1 tema y 0→1 pista, termina en el Editor, **análisis 1 sola vez** |
| **D** Proyecto | Navega a Proyecto y el proyecto queda **guardado en disco** con la canción |
| **D** sin duplicar | Repetir no duplica; el segundo intento sale como `duplicado` |
| **D** audio persistente | Cambiar de pestaña no lo pierde: sigue decodificando a 634,62 s |
| **D** fallos | Con un destino roto no se dice que se completó todo |
| **E** aspecto | Noche y día comprobados con `getComputedStyle` y captura |
| `importador-url-prueba.js` | **47 / 47** |
| Suite JS (44) | 43 — el fallo es el de menús, **preexistente** (igual con el `app.js` anterior) |
| Suite Python (7) | **7 / 7** |
| i18n | 45 claves, 0 duplicadas, 0 ausentes, iguales en los 4 idiomas |

## Lo que NO se ha podido comprobar

**Safari.** El navegador de este entorno es Chromium. Se ha revisado el CSS a
mano contra los problemas típicos de Safari/iOS (zoom de los campos, altura de
la ventana, anillo de foco) y se han corregido, pero **no se ha ejecutado en
Safari real**: no se puede automatizar desde aquí. Conviene abrirlo mañana en
Safari antes de darlo por bueno.

---

# Actualización del 18 de octubre (tercera tanda) — diseño en bloques y descargas

## Diseño nuevo del modal (propuesta 5, aprobada por el usuario)

El modal se reorganiza en **bloques** con título:

- **Fuente** — campo de URL y botón «Comprobar» en la misma fila; debajo, el
  aviso condicional de YouTube.
- **Dos zonas equilibradas**: a la izquierda **Previsualización**; a la derecha
  **Descargas** y **Añadir a…**.
- Debajo, la línea de estado, la barra de progreso y el pie con «Cancelar».

Los colores salen de las variables del tema (`--acento`, `--borde`, `--aviso`,
`--panel`, `--panel2`), así que se adapta solo a **tema día** y **tema noche**.
Todo el CSS va acotado a `#biblio-url-modal` para no tocar otras pestañas.
En pantallas de menos de 560 px las dos zonas se apilan en una columna.

## Descargas

| Botón | Estado real |
|---|---|
| **Descargar en MP3** | **Funciona.** Codifica el buffer ya decodificado con LAME (`lamejs`, incluido) a 128 kbps y descarga `nombre.mp3`. Se comprobó el blob resultante: `audio/mpeg`, no vacío. |
| **Descargar vídeo** | **No disponible.** El importador solo obtiene **audio** (yt-dlp sin ffmpeg, entrega `.m4a`). No hay vía compatible para el vídeo, así que el botón se queda **desactivado** con una explicación; no se promete una descarga que no existe. |

El MP3 se habilita solo cuando hay buffer decodificado **y** LAME cargado. No se
vuelve a descargar ni a analizar nada: se reutiliza el mismo buffer.

## Bug corregido: la importación directa fallaba

En el conector **directo** (`js/motores/importador-url.js`), cuando la respuesta
traía cuerpo legible (stream), faltaba un `return` delante de la IIFE que lee
los trozos. La lectura arrancaba, pero su promesa se descartaba: `obtenerAudio`
resolvía `undefined` y una URL de audio directa (`.mp3/.wav`) acababa en
**«archivo vacío»** aunque la descarga hubiera ido bien.

Corregido con el `return` que faltaba. Hay prueba nueva:
`herramientas/importador-directo-prueba.js` (4/4) que falla sin el `return`.

## Versión

`version.txt`, `sw.js` y los `?v=` de `index.html` quedan **coherentes en
6.1.3**. De paso se normalizaron cuatro `?v=6.0.1x` (con sufijo de letra) que se
habían quedado fuera del alcance del script de versión, y se añadió la clave
i18n `multiplay.tituloDefault`, que se usaba sin definir.
