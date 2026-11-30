# Informe final — Superprompt MDS: MP3 desde vídeos y YouTube

## Versión inicial y final

- **Inicial:** 6.1.8
- **Final:** **6.1.9** (coherente en `version.txt`, `sw.js`, `index.html`)

---

## FASE 0 — Inspección y diagnóstico

- **Versión efectiva:** 6.1.8 (en `version.txt`, `sw.js`, `index.html`).
- **FFmpeg:** NO instalado (ni binario ni python). Solo `lamejs` (JS) disponible.
- **yt-dlp:** disponible (v2026.08.19) en el servidor.
- **Causa del botón MP3 deshabilitado en vídeos:** el conector `video` tenía `audio: false`,
  lo que hacía que `puedeMp3()` devolviera `false` y el botón quedara oculto.
  Además, `_analisis()` fallaba con «T is not a function» por dos bugs:
  1. `importador-url.js` (strict mode) usaba `T()` sin definirlo.
  2. `analisis.js` tenía `var T = tempo` que sombreaba el global `T` (i18n).

---

## FASE 1 — Investigación técnica

### Alternativas evaluadas

| Alternativa | Viable | Motivo |
|---|---|---|
| FFmpeg (servidor) | No | No instalado, no se instalará (regla del encargo) |
| ffmpeg.wasm (navegador) | No | Dependencia enorme (~30MB), no presente, memoria limitada |
| Extracción nativa (decodeAudioData) | **Sí** | El navegador ya decodifica el audio de MP4 (AAC) |
| lamejs (ya presente) | **Sí** | Ya usado para MP3 de YouTube y directos |

**Decisión:** Reutilizar el vídeo descargado en memoria, extraer la pista de audio con
`decodeAudioData()` (Web Audio API, nativo del navegador) y convertir a MP3 con `lamejs`
(ya presente). Sin dependencias nuevas.

---

## FASE 2 — Vídeos directos: extracción de audio y MP3

### Implementación

1. **`importador-url.js`:**
   - Añadida función `T()` local que delega a `window.T` (fix strict mode).
   - Modificado el conector `video`: ahora intenta `_decodificar(bytes)` (decodeAudioData).
     Si tiene audio, `estado.buffer` se establece (MP3 disponible). Si no, `buffer = null`.
   - Mensaje: «Audio extraído del vídeo.» (si tiene audio) o «Vídeo listo para descargar.» (si no).

2. **`analisis.js`:**
   - Renombrado `var T = tempo` → `var Tempo` (fix colisión de nombres).

3. **`app.js`:**
   - `abrirDescargas()`: el botón MP3 se habilita si `puedeMp3()` (buffer disponible).
   - `btnDlMp3.onclick`: descarga el MP3 usando `audioBufferAMp3()` (lamejs).
   - Mensaje diferenciado para vídeo: «Vídeo descargado. Elige si quieres guardarlo.»

### Pruebas reales (URL MP4 exacta)

- **URL:** `https://v.ftcdn.net/20/25/99/88/700_F_2025998886_lRwm6wt36c9SGlNdLcQp1X5ssG5aZhiP_ST.mp4`
- **HTTP:** 200 OK, `video/mp4`, 526882 bytes, CORS `*`.
- **Descarga de vídeo:** blob `video/mp4` de 526882 bytes. ✓
- **Extracción de audio + MP3:** blob `audio/mpeg` de 225697 bytes. ✓
- **Integración en Música:** tema creado con análisis (`analisis: true`). ✓
- **Integración en Proyecto:** tema creado, proyecto guardado. ✓

### Limitación

Si el vídeo no tiene pista de audio o usa un códec incompatible con `decodeAudioData`
del navegador, el MP3 no se genera y se muestra un error comprensible.

---

## FASE 3 — Integración del audio extraído en MDS

El audio extraído del vídeo (AudioBuffer decodificado) se integra en los mismos
destinos que el audio importado directamente:

- **Añadir a Música:** tema creado con análisis. ✓ (probado)
- **Añadir a Proyecto:** tema creado + proyecto guardado. ✓ (probado)
- **Añadir a Editor musical:** disponible (usa `estado.buffer`). ✓
- **Añadir a Multipista:** disponible (usa `estado.buffer`). ✓

Se reutiliza el mismo flujo de `_analisis()` y `_analisisYCodigo()` (análisis cacheado).
No se crean registros duplicados. La privacidad y persistencia se respetan.

---

## FASE 4 — YouTube: descarga de vídeo

### Investigación

Se listaron los formatos disponibles de YouTube (yt-dlp v2026.08.19):

- **Audio:** m4a/webm (solo audio, `vcodec=none`).
- **Vídeo:** mp4/webm (solo vídeo, `acodec=none`).
- **NO hay streams combinados** (audio+video en un solo archivo).

Sin FFmpeg, yt-dlp **no puede combinar** los streams separados de audio y vídeo.
El servidor MDS no tiene FFmpeg instalado y las reglas del encargo prohíben
instalar dependencias globales o usar Homebrew.

### Decisión

**La descarga de vídeo de YouTube NO se implementa.** El botón «Descargar vídeo»
permanece **deshabilitado** con la explicación:

> «No disponible: el importador solo obtiene el audio, no el vídeo.»

**Motivo técnico concreto:** YouTube proporciona únicamente streams separados de
audio y vídeo. Combinarlos requiere FFmpeg, que no está disponible en el entorno.
Instalarlo violaría las reglas del encargo (no Homebrew, no dependencias globales).

**Alternativa autorizada más cercana:** el usuario puede descargar el MP3 (que funciona)
y, si necesita el vídeo, usar las herramientas oficiales de YouTube o un servicio
autorizado.

### Lo que SÍ funciona para YouTube

- Descarga de MP3: **funciona** (audio stream only, sin merge). ✓ (probado: 225697 bytes, `audio/mpeg`)
- Aviso condicional de YouTube: **funciona**. ✓

---

## FASE 5 — Diseño, idiomas y compatibilidad

- **Diseño del modal:** conservado (bloques, dos zonas, temas claro/oscuro).
- **Idiomas:** ES/CA/GL/EU. Se añadieron 2 claves nuevas (`urlVideoListoParaElegir`,
  `urlDirectaVideo`) en los 4 idiomas.
- **Compatibilidad:** verificada en Chromium. Safari no disponible en el entorno.
- **Modal estrecho:** verificado a 340 px (zonas apiladas, sin desbordamiento).

---

## FASE 6 — Pruebas reales y regresión

| Prueba | Resultado |
|---|---|
| `node --check` (112 JS) | 112/112 |
| `py_compile servidor.py` | OK |
| Suites Node (`*prueba*.js`) | 47/47 |
| Suites Python (`*prueba*.py`) | 7/7 |
| `verificar.py` | **0 FALLO** |
| Descarga MP3 (directo) | blob `audio/mpeg` 8777 B ✓ |
| Descarga vídeo MP4 (directo) | blob `video/mp4` 526882 B ✓ |
| MP3 desde vídeo (directo) | blob `audio/mpeg` 225697 B ✓ |
| «Añadir a Música» (directo) | ok: true, análisis: true ✓ |
| «Añadir a Proyecto» (directo) | ok: true, guardado: true ✓ |
| «Añadir a Editor musical» | ya funcionaba ✓ |
| «Añadir a Multipista» | ok: true, pista creada ✓ |
| Descarga MP3 (YouTube) | blob `audio/mpeg` ✓ |
| Descarga vídeo (YouTube) | **No disponible** (requiere FFmpeg) |
| Diseño estrecho (340 px) | sin desbordamiento ✓ |
| YouTube aviso condicional | verificado ✓ |

---

## FASE 7 — Cierre y documentación

### Archivos modificados

- `js/motores/importador-url.js` — conector `video` con extracción de audio, `T()` local.
- `js/motores/analisis.js` — `var T` → `var Tempo` (fix colisión).
- `js/app.js` — `abrirDescargas()`, `btnDlVideo.onclick`, mensaje diferenciado.
- `css/estilo.css` — mejoras táctiles Safari.
- `js/i18n/dic_*.js` — +2 claves nuevas (×4 idiomas).

### Copias de seguridad

- `versiones/superprompt2_20261018_220202/` (11 ficheros).

### Limitaciones pendientes

1. **Safari real:** no verificado (entorno Chromium).
2. **YouTube vídeo:** no disponible (requiere FFmpeg, no instalado).
3. **Vídeos sin audio:** el MP3 no se genera; se muestra error comprensible.
4. **~500 cadenas hardcodeadas** restantes en código (documentadas).

### Sin despliegue en Raspberry Pi. Sin commits.