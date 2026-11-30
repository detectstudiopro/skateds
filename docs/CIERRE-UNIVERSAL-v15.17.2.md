# SkateDS v15.17.2 — Cierre del sistema universal de identificación e importación

**Fecha:** 2026-11-14 · **Alcance:** cerrar y certificar el sistema universal
(identificación, destinos, comportamiento, regresión) y añadir la lectura de
etiquetas como último recurso de metadatos. **Producción no modificada.**

---

## 1. Resultado por plataforma

Comprobado en esta ronda contra el endpoint `/api/identificar` y los conectores
del importador:

| Plataforma | Metadatos | Carátula | Audio | Vía | Estado |
|---|---|---|---|---|---|
| YouTube | ✓ | ✓ | ✓ | yt-dlp | reconocido; **descarga bloqueada por la plataforma** («Sign in to confirm you're not a bot»), no eludida |
| YouTube Music | ✓ | ✓ | ✓ | yt-dlp | igual que YouTube |
| SoundCloud | ✓ | ✓ | ✓ | yt-dlp | reconocido; descarga real de referencia (136,41 s, M4A/AAC) |
| Deezer | ✓ | ✓ | — | `api.deezer.com` | reconocido, vista previa oficial de 30 s |
| Apple Music | ✓ | ✓ | — | `itunes.apple.com` | reconocido |
| Spotify | ✓ | ✓ | — | `open.spotify.com/oembed` | reconocido |
| Amazon Music | parcial | ✓ | — | extractor yt-dlp | reconocido; **`SIN_METADATOS`** con motivo real cuando no hay título |
| TIDAL | parcial | ✓ | — | oEmbed | igual que Amazon Music |
| TikTok | ✓ | ✓ | ✓ | yt-dlp | reconocido; el motor intenta la descarga y si la plataforma bloquea, acaba en error con el motivo real |
| Instagram | ✓ | ✓ | ✓ | yt-dlp | igual que TikTok |

**Ninguna plataforma se descarga directamente salvo YouTube, SoundCloud,
TikTok e Instagram** (las que el motor ya sabe). Las demás sólo identifican; el
audio se busca como **candidato** y lo confirma la persona.

---

## 2. Los cuatro destinos

| Destino | Mensaje del modal | Estado interno comprobado |
|---|---|---|
| Música | «Añadido a Música.» | tema en `proyecto.musica.temas` con `origen.soundcloud` |
| Editor musical | «Añadido al Editor musical.» | pista en `editorMusicalUI.state.comp.pistas` |
| Multipista | «Añadido a Multipista.» | pista y clip con buffer en `multiplay.sesionActual.pistas` |
| Proyecto | «Añadido al proyecto.» | tema con `origen.tipo === "importado_url"` |

Verificado con descarga real en cada uno, comprobando el mensaje **y** el
estado interno (`herramientas/destinos_prueba.mjs`, 8/8; corregido de raíz el
defecto del modal en «Preparando…», T-016b).

---

## 3. Comportamiento

- «No, siguiente» nunca se deshabilita: en el último candidato se dice
  claramente que no quedan más y no se descarga nada.
- Un título largo se recorta, no se descarta por «audio importado».
- Si no hay título en ningún paso, el endpoint responde `SIN_METADATOS` con el
  motivo real, no una lista vacía que parezca un fallo de búsqueda.
- SoundCloud: `compatible:false` corregido a `true` (yt-dlp sí descarga).
- TikTok/Instagram: el motor los intenta; si la plataforma exige sesión o
  bloquea la dirección, el trabajo acaba en error con el motivo real. **No se
  elude ninguna protección.**
- Anti-SSRF intacto: misma lista blanca de hosts (`HOSTS_IMPORTAR`), rechazo de
  loopback, IP privadas e IP literales, y validación de redirecciones.

---

## 4. Lectura de etiquetas (lo nuevo de esta ronda)

`js/motores/etiquetas-audio.js` — lector ID3/M4A/FLAC/OGG/WAV, ~700 líneas,
cero dependencias. Orden real de metadatos en `importador-url.js`:

```
metadatos de plataforma → endpoints públicos → candidatos
   → etiquetas del fichero  (sólo si el audio ya está disponible)
   → si sigue sin título: SIN_METADATOS  (nunca un título inventado)
```

**Contrato honesto:** formato reconocido sin etiquetas → resultado vacío con
`sinEtiquetas: true`. `null` queda reservado para «no he podido leer nada de
esto» (formato desconocido, basura, vacío).

### Defectos reales encontrados y corregidos de raíz en el lector

1. `str4()` comparaba firmas de 3 letras («ID3», «TAG») con 4 caracteres:
   **ningún MP3 se reconocía como MP3** y todo el módulo devolvía `null`.
2. El primer frame de texto escribía sobre `null`: el `try/catch` devolvía
   `null` sin explicación.
3. La portada MP4 sólo se leía cuando el tipo declarado **no** era 13 (JPEG):
   la portada normal nunca se leía.
4. Los identificadores ID3v2.2 (3 letras) se leían con 4: la v2.2 era invisible.
5. RIFF (WAV) es little-endian y se leía big-endian: no se leía nada.
6. En OGG no se saltaba el magic «vorbis» de la cabecera de comentarios.

---

## 5. Regresión ejecutada (todo real, nada simulado)

| Suite | Resultado |
|---|---|
| `etiquetas-audio-prueba` (nueva, 23 ficheros generados byte a byte) | **42/42** |
| `importador-url-prueba` (incluye contrato de promesa) | **59/59** |
| `importador-directo-prueba` | **4/4** |
| `importador-cancelacion-prueba` | **correcto** |
| `importacion_duplicada_prueba` | **16/16** |
| `musica_sin_proyecto_prueba` | **13/13** |
| `resultado_validacion_prueba` | **13/13** |
| `reglamento_honestidad_prueba` | **20/20** |
| Sintaxis: `servidor.py`, `motor/identificacion_audio.py`, los tres JS | **ok** |

**No ejecutado en esta ronda (requieren Chrome con depuración remota en
:9222 o instancia local en :8369):** `identificacion_ui_prueba`,
`identificacion_movil_prueba`, `destinos_prueba`, `flujo_completo_prueba`,
`comportamiento_prueba`, `entrada_prueba` y el resto de suites de navegador.
Sus resultados de las rondas anteriores quedan registrados en el CHANGELOG y
no se han vuelto a pasar por falta de entorno; **no se presentan como nuevos**.

---

## 6. Incidencias

- **YouTube bloqueado por la plataforma.** «Sign in to confirm you're not a
  bot». No se elude; queda documentado como límite externo.
- **Amazon Music y TIDAL**: metadatos limitados al extractor genérico de
  yt-dlp; el endpoint lo declara con `SIN_METADATOS` cuando no hay título.
- **Ficheros de prueba del lector**: se construyen byte a byte porque no hay
  ffmpeg ni mutagen en el entorno; el audio que llevan es relleno. Falta la
  prueba contra MP3/M4A reales descargados.

---

## 7. Reversión

Copia verificable de este cierre:
`backups_locales/post_cierre_15172_20261114_034300/`
(manifiesto SHA-256 de los 10 ficheros de la misión).

Para volver al estado anterior a la misión universal:
`backups_locales/pre_mision_universal_admin_20261113_134653/`.

### Procedimiento

```
cp backups_locales/pre_mision_universal_admin_20261113_134653/{servidor.py, \
   js/motores/importador-url.js,js/app.js,index.html,CHANGELOG.md} .
```

más `css/estilo.css`, los cuatro `js/i18n/dic_*.js` y `docs/`, y borrar los
ficheros nuevos (`js/motores/etiquetas-audio.js`,
`motor/identificacion_audio.py`, las pruebas y los documentos nuevos).

**Producción no se ha tocado en ningún momento.**

---

## 8. Versión

El servidor anuncia **v15.17.2** (`servidor.py`, `_v`) y los recursos de
`index.html` van con `?v=15.17.2`, de modo que el navegador pide los ficheros
nuevos y no se queda con la copia vieja.

`version.txt`, `sw.js`, `manifest.webmanifest` y `diagnostico_arranque.json`
siguen en **15.18.0** a propósito: pertenecen a la misión del Editor musical,
que avanza en paralelo sobre este mismo árbol de trabajo. Tocarlos aquí habría
invalidado la caché PWA de esa misión sin que le corresponda a ésta.