# Pruebas manuales: Safari y GarageBand

**Fecha:** 2026-10-18 · Actualizado 2026-10-18 (segundo encargo)

Lo que sigue **no se ha podido comprobar automáticamente** desde el entorno de
desarrollo, porque aquí solo hay Chromium. No son dudas teóricas: son
comprobaciones concretas, con un resultado esperado concreto, para que sepas
qué mirar y qué significa cada cosa.

---

## 0. Lo que SÍ se ha comprobado (Chromium, con evidencia)

Resultados exactos de las baterías automatizadas, todas ejecutadas de nuevo
tras la última modificación:

| Batería | Resultado |
|---|---|
| `reproductor-url-verificacion.navegador.js` (nueva, este encargo) | **75/75** |
| `cinco-defectos-verificacion.navegador.js` | **40/40** |
| `editor-integrado-verificacion.navegador.js` | **66/66** |
| Suite JavaScript completa (Node) | **46/46** |
| Suite Python completa | **7/7** |
| Sintaxis | servidor.py + 110 JS + 29 Python, todo OK |
| Localización (4 idiomas) | 0 duplicadas, 0 vacías, 0 ausentes |

### El mini reproductor de Biblioteca: causa real encontrada

**No era Safari ni `&list=`.** Con un vídeo que sí admite inserción, MDS
también mostraba «Este vídeo no está disponible». Midiendo las respuestas de
YouTube según el `Referer` del iframe:

| Referer del iframe | Respuesta de YouTube |
|---|---|
| `https://wordpress.org` | ✅ reproductor normal, título presente |
| `http://localhost:8642` | ✅ **el reproductor funciona** (comprobado en navegador) |
| `http://127.0.0.1:8642` | ❌ `UNPLAYABLE` → «Este vídeo no está disponible» |
| sin Referer | ❌ Error 153 (`EMBEDDER_IDENTITY_MISSING_REFERRER`) |
| `https://www.youtube.com` | ❌ Error 152 (`EMBEDDER_IDENTITY_DENIED`) |

Es decir: **YouTube solo reproduce el vídeo incrustado cuando la página que lo
incrusta se sirve desde un nombre de dominio.** Desde una IP (`127.0.0.1`,
`192.168.x.x`) lo rechaza, y desde `localhost` sí funciona.

Dos cosas que SÍ eran fallos de MDS y están corregidas:

1. **No se explicaba nada.** Un reproductor que no arranca dejaba un cuadro
   negro con el aviso de dentro y sin contexto. Ahora se distinguen y se
   explican: vídeo inexistente o privado (no se monta), vídeo válido en página
   servida por IP (se dice por qué y se ofrece el enlace a `localhost`), y
   error real del reproductor (se muestra, con botón de reintento).
2. **`embedUrl` devolvía `null`** para `/shorts/…`, para una URL que ya era de
   inserción (`/embed/…`) y para `/live/…`: en los tres casos el reproductor
   no aparecía sin decir nada. Ahora sí.

**Importante para la comprobación manual en Safari:** si abres la aplicación
por `http://127.0.0.1:8642/`, el reproductor **no** sonará, y eso no es un
fallo de MDS. Ábrela por `http://localhost:8642/` (mismo servidor, mismo
puerto) y sí sonará. Con eso queda aislada la causa.

---

## 1. Safari

### Cómo abrir la aplicación

```
python3 servidor.py 8642
```

y abrir `http://127.0.0.1:8642/` en Safari. Si aparece la portada de acceso,
entrar como invitado.

> En macOS, Safari es bastante restrictivo con el audio y con las descargas.
> Si algo falla, mira primero la **consola developer**
> (Develop ▸ Show JavaScript Console) y anota el texto exacto del error.

### Lista de comprobaciones

| # | Qué hacer | Resultado esperado | Nota |
|---|---|---|---|
| 1 | Arrastra **dos o tres** archivos de audio a la pestaña Música | Aparece la caja «Suelta aquí para añadir N archivo(s)»; las canciones se guardan y salen en la lista | Es el camino que más ha cambiado |
| 2 | Arrastra además un `.txt` o una imagen | El archivo no audio se descarta y sale el aviso de cuántos se han descartado | |
| 3 | Suelta un archivo **fuera** de la aplicación | **No** se abre ninguna pestaña nueva ni se navega a la página del archivo | Esto es lo que arreglaba el `preventDefault()` |
| 4 | Ve a **Música**, pulsa «Analizar todos los temas» y **no cambies de pestaña** | El desplegable **«Tema»** se puebla solo, con la canción recién analizada | Si sigue vacío, es un fallo real |
| 5 | Abre una canción **estéreo** y otra **mono** en el editor | La estéreo se ve con **dos ondas** (arriba izquierda, abajo derecha); la mono con **una** | Las dos ondas van a la misma escala de tiempo |
| 6 | **Biblioteca ▸ Importar desde URL**, pega un enlace de YouTube | Aparece el aviso **rojo** antes de descargar; no bloquea: puedes seguir | |
| 6b | Con el mismo enlace, en `http://127.0.0.1:8642/` | Se ve el reproductor **y** el aviso de que YouTube no lo reproduce desde una IP, con un enlace a `localhost` | No es un fallo: ver sección 0 |
| 6c | Abre la app por `http://localhost:8642/` y pega el mismo enlace | El reproductor **sí** reproduce: miniatura, título y botón de play | Con esto queda aislada la causa |
| 6d | Pega un enlace de un vídeo que ya no existe | No se monta el reproductor y se explica por qué | |
| 7 | Borra la URL o pega una de Vimeo | El aviso rojo **desaparece** | |
| 8 | Importa la URL con los **cuatro destinos** | Cada uno lleva a su pantalla: Música, Editor musical, ambos (acaba en el editor) y proyecto | |
| 9 | En el Editor, con 2+ pistas, pulsa **Exportar WAV** y **Exportar MP3** | Se descargan dos archivos; el WAV abre en «Audioleda» ( GarageBand o QuickTime) y suena la mezcla, no una pista suelta | |
| 10 | En el Editor, **Importar MIDI…** y elige un `.mid` | El panel muestra el tempo y las pistas con sus notas; **no** crea ninguna pista de audio | Es lo correcto: un MIDI no es canción |
| 11 | Pulsa **Exportar MIDI…** | Se descarga un `.mid` con las mismas notas | Si no hay nada importado, avisa y no descarga nada |
| 12 | Pulsa **Escuchar** con un MIDI importado | Suena un tono simple, nota a nota. **No es un instrumento**: es una prueba de que las notas están donde deben | |

### Comprobaciones nuevas del Editor musical (añadido el 2026-10-18)

Estas son **pendientes**: se han escrito y pasado en Chromium, pero **no se han
ejecutado en Safari**, porque desde este entorno no se puede abrir ni controlar
Safari. Son las que cubren el trabajo reciente (marcadores, ancho del panel,
deshacer visible, duración objetivo).

| # | Qué hacer | Resultado esperado |
|---|---|---|
| 13 | Abre el **Editor musical** e importa una canción con «＋ Importar audio…» | La pista aparece **con su forma de onda** dibujada, no una caja vacía |
| 14 | Arrastra un archivo local sobre las pistas | Se añade **una sola vez**. Si aparece dos, es un fallo: dilo |
| 15 | **Estrecha la ventana** por debajo de unos 700 px de ancho | El panel lateral se estrecha y la pista de **Marcadores**, la regla y las ondas **siguen alineadas**. Este es el punto que más ha cambiado: antes se desalineaban 40 px |
| 16 | Amplía de nuevo la ventana | Vuelve a alinearse todo, sin que los marcadores se desplacen acumulándose |
| 17 | Con el cursor en un momento, pulsa «＋ Salto» (o cualquier marca rápida) | Aparece una bandera roja **justo sobre ese segundo** de la regla |
| 18 | Cambia el nombre del marcador en la lista | El nombre nuevo se ve **también en la pista de marcadores**, no solo en la lista |
| 19 | Pulsa el botón **⏱** de un marcador de la lista | El cursor salta a ese instante |
| 20 | Escribe un número en **Duración ▸ Objetivo** | Muestra la duración actual, el objetivo y la diferencia. **La música NO se recorta**: es solo una comparación |
| 21 | Monta algo, pulsa **Deshacer** y después **Rehacer** (los botones, no Ctrl+Z) | Cada clic revierte **una** operación, no varias. Antes un clic deshacía dos |
| 22 | Exporta WAV y MP3 de una sesión con un hueco | En los dos archivos, el tramo borrado está **en silencio** y suenan todas las pistas, no solo una |

**Cómo mirar el hueco**: abre el WAV con **Audioleda** o **GarageBand**, o con
**Vista Previa**. El tramo donde quitaste material tiene que estar en silencio.

### Si algo falla en Safari y funciona en Chromium

Apuntar: qué pantalla, qué botón, el texto exacto del aviso y el error de la
consola. Eso suele bastar para localizarlo.

---

## 2. GarageBand

### Qué se ha comprobado ya, y qué no

**Comprobado automáticamente** (Chromium, con el módulo de la propia
aplicación):

- El `.mid` generado es un **MIDI estándar**: cabecera `MThd`, formato 0, una
  pista, 480 pulsos por negra, evento de tempo `0xFF 0x51`.
- Al volver a leerlo con `leerMid` se conservan **tempo, nombre de pista,
  alturas, velocidades, instantes y duraciones**.
- Ida y vuelta estable: exportar → importar → exportar da el mismo archivo.

**NO comprobado: que GarageBand lo abra.** No se ha instalado ni se ha
abierto GarageBand, así que no se puede afirmar eso.

### Cómo hacer la prueba tú

1. Exporta un MIDI desde **Editor musical ▸ Exportar MIDI…**. Se llamará
   `melodia.mid`.
2. En GarageBand: **Archivo ▸ Nueva canción**, luego **Abrir…** y elige ese
   `.mid`. GarageBand crea una pista de software con las notas.
3. Elige un instrumento y dale a reproducir. **Debería sonar la melodía con los
   tiempos y el tempo del archivo.**
4. Para devolver el audio con sonido a MusicDetectStudio:
   **Compartir ▸ Exportar canción a archivo ▸ Guardar en el disco**, eligiendo
   **Audio WAV** o **AIFF**.
5. Vuelve a MusicDetectStudio: **Editor musical ▸ ＋ Importar audio…** y elige
   ese WAV. Aparecerá como una pista normal, con su onda, y ya puedes exportar
   la mezcla.

### Lo que un MIDI conserva y lo que no

Esto es lo importante para noersehaviorsrar:

- Un `.mid` conserva **notas, tempo y tiempos**. **No conserva sonido**: el tono
  lo pone GarageBand con el instrumento que elijas.
- Un **WAV o MP3** conserva **el sonido**. **No conserva las notas**: es audio
  plano, no se puede editar nota a nota.

Por eso hay dos formatos y ninguno reemplaza al otro. Por eso **«Exportar MIDI»
no convierte el audio en notas**, y no se presenta como si lo hiciera.

---

## 3. Comprobación rápida del MIDI sin GarageBand

Si solo quieres verificar que el archivo es válido y no quieres instalar nada:

1. Exporta el MIDI desde MusicDetectStudio.
2. En **Finder**, selecciona el archivo y pulsa **espacio** (vista rápida).
   Si previsualiza con el icono de una nota musical, el archivo es válido.
3. También vale: **Abrir con ▸ GarageBand**. Si lo abre, funciona.

Lo que **no** sirve para comprobar nada: abrir el `.mid` con un visor de texto.
Siempre «parecerá un archivoraro» porque es binario.