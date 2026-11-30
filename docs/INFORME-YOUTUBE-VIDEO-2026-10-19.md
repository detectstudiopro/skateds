# Informe final — Descarga real de vídeos de YouTube en MDS

## Versión inicial y final

- **Inicial:** 6.1.10
- **Final:** **6.1.11** (coherente en `version.txt`, `sw.js`, `index.html`)

---

## Causa original del problema

YouTube ofrece **solo flujos separados** de audio y vídeo (ningún formato combinado).
Para obtener un archivo con imagen y sonido hace falta **combinarlos**, y esa combinación
requiere FFmpeg. En el entorno no había FFmpeg instalado y las reglas del encargo prohíben
usar Homebrew.

## Solución técnica elegida

**FFmpeg ya estaba en el entorno** (sin que nadie lo supiera): el paquete de Python
`imageio-ffmpeg` trae un binario estático de FFmpeg 7.1 para macOS x86_64 (72 MB, licencia
BSD-2-Clause del paquete; el binario es GPL). No se ha instalado nada nuevo: solo se
localiza con `imageio_ffmpeg.get_ffmpeg_exe()`.

El servidor (`servidor.py`) usa ese binario con yt-dlp (`ffmpeg_location`) para combinar
los flujos en un `.mp4`. El navegador recibe el archivo ya combinado y lo descarga.

---

## IMPLEMENTADO Y PROBADO

| Función | Prueba | Resultado |
|---|---|---|
| **Descarga de vídeo de YouTube** | URL pública (`Me at the zoo`, 19 s) | Archivo `.mp4` de 521 KB con **vídeo (av1, 320x240)** y **audio (aac, 44100 Hz stereo)** combinados. Verificado con FFmpeg: ambas pistas presentes, duración 19,06 s. Se extrajo un frame correctamente (163 KB de imagen). |
| **Descarga de MP3 de YouTube** (regresión) | La misma URL | MP3 generado y descargado correctamente. Sin cambios. |
| **Descarga de vídeo directo** | URL MP4 (ftcdn.net) | Blob `video/mp4` de 526882 bytes. |
| **MP3 desde vídeo directo** | La misma URL | Blob `audio/mpeg` de 225697 bytes. |
| **Integración en MDS** | Añadir a Música / Proyecto / Editor / Multipista | Todos funcionan con el audio extraído. |
| **Progreso real** | yt-dlp informa en el servidor; el navegador lo pinta tal cual. | ✓ |
| **Error de tamaño** | URL de 4K (689 MB) | Mensaje claro: «Ese audio ocupa 689 MB y el tope son 64 MB. Usa un enlace más corto.» |
| **Suite de tests** | 47/47 JS · 7/7 Py · verificar.py 0 FALLO | ✓ |

## IMPLEMENTADO PERO NO VERIFICADO

- **Reproducción visual del vídeo descargado:** se verificó extrayendo un frame con
  FFmpeg (163 KB de imagen correcta), pero no se reprodujo el vídeo en un reproductor
  visual (el entorno de pruebas es headless).

## PENDIENTE

- **Safari real:** no se ha podido verificar (entorno Chromium).
- **Vídeos largos:** el tope de 64 MB del servidor limita vídeos de más de ~5 minutos
  a calidad 4K. Es una política existente del proyecto, no un defecto nuevo.

---

## Seguridad revisada

- Validación de dominios: se mantiene la lista blanca existente (`HOSTS_IMPORTAR`).
- No se abre el importador como proxy: solo YouTube, Vimeo, SoundCloud, Bandcamp y
  archive.org.
- No se concatenan datos del usuario en comandos de shell (yt-dlp usa su API Python).
- Los archivos temporales se limpian al entregar o al fallar.
- No se exponen credenciales ni claves.
- No se usan servicios de conversión de terceros.

## Archivos modificados

- `servidor.py` — formato de vídeo, `ffmpeg_location`, `video` flag, tipo MIME.
- `js/motores/importador-url.js` — `obtenerVideo()` en YouTube, flag `video` al servidor.
- `js/app.js` — `puedeVideo()` habilitado para YouTube; `btnDlVideo.onclick` con flujo
  de servidor para YouTube y de bytes locales para directos.
- `herramientas/*prueba*.js` — `T` añadido a los sandboxes de Node para que las pruebas
  sigan pasando con los módulos que ahora usan `T()`.
- `herramientas/computo_analisis.js` — `T` añadido al arnés de cómputo.

## Copia de seguridad

- `versiones/youtube_video_20261019_022110/` — antes de tocar nada.
- `versiones/youtube_final_20261019_033939/` (9 ficheros) — cierre.

## Limitación que sigue existiendo

- La descarga de vídeo de YouTube depende de que yt-dlp siga funcionando con la
  plataforma. Si YouTube cambia algo, la herramienta deja de servir hasta que se
  actualice (inherente a yt-dlp, no a MDS).

### Sin despliegue en Raspberry Pi. Sin commits.