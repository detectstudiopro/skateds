# Informe — Corrección definitiva de descarga de vídeos de YouTube

**Versión:** 6.1.11 → **6.1.12** (coherente en `version.txt`, `sw.js`, `index.html`)

---

## 1. Causa técnica exacta del fallo

El archivo que llegaba al usuario era un **intermedio de yt-dlp**, no el vídeo combinado.

Cuando se pide vídeo, yt-dlp descarga por separado:
1. `audio.f616.mp4` — solo imagen (VP9, 69 MB)
2. `audio.f140.m4a` — solo sonido (AAC, 3,7 MB)
3. y luego los combina en `audio.mp4` (73 MB, con ambas pistas)

El buscador de archivos del servidor cogía el **primer** archivo que encontraba con
extensión multimedia. En el sistema de archivos, `audio.f140.m4a` (el audio suelto)
ordenaba antes que `audio.mp4` (el vídeo combinado), así que el servidor entregaba el
**audio suelto en un contenedor DASH** (de ahí el `major_brand: dash` y la única pista
`Stream #0:0: Audio` que veía FFmpeg).

## 2. Archivos modificados

- `servidor.py`
- `herramientas/` (tests adaptados en el bloque anterior, sin cambios aquí)

## 3. Qué se ha cambiado

### a) Búsqueda del archivo final (`_descargar_trabajo`)
- Antes: cogía el **primer** archivo multimedia del directorio temporal.
- Ahora: si es una descarga de vídeo, busca **primero `audio.mp4` exacto** (el archivo
  combinado) y, si no existe, elige **el más grande** de los candidatos. Nunca entrega
  un intermedio `.fNNN.` como archivo final.

### b) Validación de pistas con FFmpeg (`_pistas_de`)
- Nueva función que ejecuta `ffmpeg -i <archivo>` y cuenta las pistas `: video:` y
  `: audio:` de la salida.
- **Solo para descargas de vídeo:** si FFmpeg puede leer el archivo y NO encuentra
  pista de vídeo o pista de audio, la descarga se marca como error con un mensaje
  claro («La plataforma no ha entregado un vídeo completo (falta la pista de
  vídeo)…») y el temporal se limpia. Nunca se entrega un MP4 de solo audio como vídeo.
- Si FFmpeg no está disponible, no se bloquea (mismo comportamiento que antes), pero
  el archivo se entrega tal cual.

### c) Tope de tamaño para vídeo (`MAX_VIDEO_IMPORTAR`)
- El tope de **audio** (64 MB) se queda intacto.
- Nuevo tope de **vídeo** (256 MB): el vídeo de la incidencia (Let It Be) ocupa 73 MB
  y con el tope de audio no cabía.

## 4. Pruebas ejecutadas y resultados reales

| Prueba | Resultado |
|---|---|
| **Descarga real del vídeo de la incidencia** (Let It Be, 4:02, 1080p) | ✓ `listo`, 76791888 bytes, título correcto |
| **FFmpeg sobre el archivo final** | `Stream #0:0: Video: vp9, 1920x1080, 2397 kb/s` + `Stream #0:1: Audio: aac, 44100 Hz, stereo` — **ambas pistas presentes** |
| **Frame extraído al segundo 60** | PNG de 1,1 MB con contenido visual real |
| **Vídeo demasiado grande** (4K, 689 MB) | Error claro con el tope correcto ✓ |
| **Audio (MP3) sin regresión** | 49/49 importador-url, 47/47 suites JS ✓ |
| **Suites Python** | 7/7 ✓ |
| **verificar.py** | 0 FALLO ✓ |
| `node --check` + `py_compile` | OK ✓ |

## 5. ¿Se ha verificado una descarga real con vídeo y audio?

**Sí.** Con la URL exacta de la incidencia
(`https://www.youtube.com/watch?v=CGj85pVzRJs`, «The Beatles — Let It Be (Official
Music Video)», 4:02.81): el archivo final es un MP4 de 73 MB con **pista de vídeo VP9
1920x1080** y **pista de audio AAC 44100 Hz estéreo**, confirmado por FFmpeg, y el
frame extraído al segundo 60 contiene imagen real.

## 6. Limitaciones pendientes

- **Safari real:** no verificado (entorno Chromium).
- **Vídeos sin pista de vídeo** (los que YouTube solo ofrece en audio): la validación
  los rechaza con un mensaje claro.
- La descarga depende de yt-dlp seguir funcionando con YouTube (inherente a la
  herramienta).
