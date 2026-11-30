# SkateDS v15.17.3 — Cierre del flujo universal de identificación y descarga

**Fecha:** 2026-11-14 · **Alcance:** completar y verificar el flujo de
identificación universal (enlace → identificar → candidatos → confirmar →
descarga → destino), validar el lector de etiquetas con ficheros reales y
dejar en verde las cuatro suites de navegador que quedaban pendientes.
**Producción no modificada.** Nada se desplegó, no se reinició ningún
servicio y no se tocó la misión paralela del Editor Musical.

---

## 1. El flujo Spotify, de la A a la F

| Paso | Qué se verificó | Evidencia |
|---|---|---|
| A. Reconocer el enlace | `open.spotify.com/track/…` → plataforma `spotify`, nombre mostrado | `flujo_universal_prueba` 60/60; `identificacion_ui_prueba` 18/18 |
| B. Mostrar la primera candidata | Título, artista, carátula y **reproductor incrustado oficial** de Spotify (su `<iframe>` público por oEmbed, `open.spotify.com/embed/…`). No se toca ningún flujo protegido. | `identificacion_ui_prueba`: «monta el reproductor incrustado de Spotify» |
| C. Confirmar descarga esa candidata | El audio descargado corresponde al candidato presentado; la identidad (`candidato`, `plataformaOrigen`) viaja al estado y al `origen` del tema guardado. Sin re-identificación silenciosa. | `flujo_universal_prueba` §7; `destinos_prueba` 8/8 |
| D. Rechazar avanza sin re-pegar | «No, siguiente» cambia de candidato con la misma operación viva; una sola petición de identificación para toda la cadena. | `flujo_universal_prueba` §3–4; `comportamiento_prueba` 11/11 |
| E. Estado y sin duplicados | Las decisiones registran el `enlace`: ningún candidato rechazado se presenta dos veces; el estado se conserva hasta agotar la lista y, al agotarla, se dice claro **sin descargar nada**. | `flujo_universal_prueba` §4–6; `comportamiento_prueba` |
| F. Sin vista previa / sin metadatos | Una fuente sin reproductor no bloquea nada y no se finge. `SIN_METADATOS` nunca inventa un título. | `flujo_universal_prueba` §11–11b; `identificacion_plataformas_prueba` 38/38 |

## 2. Defectos de causa raíz corregidos

Cada uno salió de una prueba real, no de una inspección especulativa:

1. **SoundCloud declaraba `audio: False`** pese a que su descarga funciona
   (fichero real de 2.756.320 B, SHA-256 `d8b7efe…426a09`, coincide con la
   referencia documentada). Consecuencia: el enlace pegado se sustituía por un
   vídeo de YouTube con puntuación 0,42 y el tema guardado cambiaba de origen.
   **Arreglo:** su propio enlace es ahora el candidato n.º 1 (1.0) y las
   alternativas se buscan después.
2. **La búsqueda de SoundCloud devolvía el endpoint de la API**
   (`api.soundcloud.com/tracks/…`) en vez de la página pública.
   **Arreglo:** en `buscar_candidatos` se prefiere `webpage_url`.
3. **Títulos reales >80 caracteres acababan en «audio importado»** (los de
   SoundCloud pasan de 90 con normalidad): el límite era para nombres
   derivados de la URL. **Arreglo:** el límite aplica solo a la URL; el título
   real se recorta, no se tira.
4. **Etiquetas ID3 vacías sobrescribían buenos valores** (y un `TYER` vacío
   pisaba el año de `TDRC`: el MP3 real del usuario traía `2018-29-11` con
   `TLEN 172434`). **Arreglo:** «primero no vacío gana».
5. **`SIN_METADATOS` culpaba de algo falso.** TikTok **sí responde** su
   oEmbed, pero sin `title` en muchos vídeos; el mensaje anterior mandaba a
   «comprueba que el contenido sea público», que es un falso diagnóstico.
   **Arreglo:** «X ha respondido, pero no ha facilitado el título de este
   enlace». Amazon (DRM) e Instagram (sin credenciales) conservan su motivo real.
6. **El reproductor incrustado se añadió sin romper el flujo:** el `<iframe>`
   se monta con `createElement` (nada de `innerHTML` con cadenas de la red) y
   su fallo de carga nunca deshabilita «Sí, es esta» / «No, siguiente».

## 3. Lector de etiquetas con ficheros REALES (cierra el pendiente de T-016c)

`js/motores/etiquetas-audio.js` **se mantuvo y se reparó, no se reescribió**.
La prueba nueva `herramientas/etiquetas-reales-prueba.mjs` corre contra
audio auténtico —los fixtures sintéticos no cuentan para esta misión—:

| Fichero real | Qué comprueba |
|---|---|
| MP3 del usuario (6,9 MB, ID3 contradictorio) | TIT2/TPE1 vacíos → título vacío, no inventado; TDRC imposible `2018-29-11` se lee como 2018 sin romper; TLEN 172434 se lee |
| MP3 real sin etiquetas | `sinEtiquetas: true`, cero campos disponibles |
| WAV PCM real de 30 MB | formato reconocido, sin LIST INFO → vacío honesto |
| M4A real descargado con el motor | ©day se lee (2021); **no** inventa título (no trae ©nam) |
| MP3 + M4A con **carátula real incrustada** | APIC (PNG) y `covr` (JPEG) leídos con mime coherente y cabeceras byte a byte |

**Resultado: 36/36.** Los ficheros de carátula se obtuvieron con el
procedimiento de `--embed-thumbnail` sobre la descarga real, usando el FFmpeg
estático que ya traía `imageio-ffmpeg` (dependencia ya presente; **no se
instaló nada nuevo**). Todo el material y su manifiesto SHA-256 están en
`backups_locales/pruebas_reales_etiquetas/`.

## 4. Ficheros afectados

Modificados (comparados con el backup previo; el árbol es compartido con la
misión paralela del Editor Musical, algunos llevan cambios de ambas):

| Fichero | Cambio de esta misión |
|---|---|
| `servidor.py` | Estrategia de candidatos (propio primero + alternativas deduplicadas y con límite); mensajes `SIN_METADATOS` honestos; respaldo `_v` |
| `motor/identificacion_audio.py` | `CAPACIDADES.soundcloud.audio = True`, `webpage_url` en la búsqueda |
| `js/motores/importador-url.js` | `iniciar(url, {candidato, plataformaOrigen})`; decisiones con `enlace`; límite de nombre solo para URL; etiquetas vacías que no sobrescriben; fallback de etiquetas conectado |
| `js/motores/etiquetas-audio.js` | Reparación de frames vacíos (TYER/TDRC) |
| `js/app.js` | Bloque de identificación con `<iframe>` del reproductor oficial; `confirmarEImportar` pasa la identidad |
| `css/estilo.css` | Estilos del reproductor incrustado |
| `index.html` | Carga de `etiquetas-audio.js` antes del importador (también lleva el `?v=15.18.1` del Editor Musical) |
| `CHANGELOG.md`, `docs/COLA-TRABAJO.md` | Entrada v15.17.3 y tarea T-016d (también llevan los cambios de la misión paralela) |

Nuevos: `herramientas/flujo_universal_prueba.mjs`,
`herramientas/etiquetas-reales-prueba.mjs`,
`herramientas/identificacion_plataformas_prueba.mjs`, este informe y
`backups_locales/pruebas_reales_etiquetas/`. Ajustados a la especificación
nueva: `herramientas/identificacion_ui_prueba.mjs` (Spotify sí permite vista
previa y monta su reproductor).

## 5. Pruebas ejecutadas (código final, todas en verde)

**Nuevas de esta misión**

| Suite | Resultado |
|---|---|
| `flujo_universal_prueba.mjs` | **60/60** |
| `etiquetas-reales-prueba.mjs` (ficheros reales) | **36/36** |
| `identificacion_plataformas_prueba.mjs` (URLs reales) | **38/38** |

**Las cuatro suites de navegador que quedaban pendientes** (Chrome real por
CDP contra instancias locales aisladas en :8368/:8369)

| Suite | Resultado |
|---|---|
| `identificacion_ui_prueba.mjs` | **18/18** |
| `destinos_prueba.mjs` (los cuatro destinos, con descarga real) | **8/8** |
| `flujo_completo_prueba.mjs` | **12/12** |
| `comportamiento_prueba.mjs` | **11/11** |

**Regresión**

| Suite | Resultado |
|---|---|
| `importador-url-prueba.js` | 59/59 |
| `importador-directo-prueba.js` | 4/4 |
| `importador-cancelacion-prueba.js` | correcto |
| `importacion_duplicada_prueba.js` | 16/16 |
| `musica_sin_proyecto_prueba.js` | 13/13 |
| `validacion_prueba.js` | 32/32 |
| `reglamento_honestidad_prueba.js` | 20/20 |
| `etiquetas-audio-prueba.mjs` (sintéticos) | 42/42 |
| `multipista_prueba.js` | 67/67 (incluye `version.txt == sw.js` → 15.18.1) |
| Sintaxis | `py_compile` y `node --check` limpios |

## 6. Pruebas pendientes y por qué (sin simulaciones)

· **Descarga de YouTube / YouTube Music:** la plataforma responde
  «Sign in to confirm you're not a bot». **No se elude** (sin DRM, sin
  autenticación ajena, sin saltos de protección). La *identificación* sí
  funciona y está cubierta.
· **TikTok sin título:** cuando su oEmbed no publica `title`, responde
  `SIN_METADATOS` honesto; no hay candidatos que mostrar y no se inventan.
· **Amazon Music (DRM) e Instagram (credenciales):** `SIN_METADATOS` con el
  motivo real, verificado en `identificacion_plataformas_prueba`.
· **Despliegue en producción:** fuera de alcance (requiere autorización
  expresa). La app sigue en 15.16.3 en OuiHeberg.

## 7. Versión final e integración (sin unificación a ciegas)

· **El árbol envía 15.18.1**: `version.txt`, `sw.js` y los 74 `?v=` de
  `index.html` — línea del Editor Musical (15.18.x), **no se tocaron**.
  `multipista_prueba` exige `version.txt == sw.js`: sigue en verde.
· **Esta misión se documenta como v15.17.3** —su propia línea— en el
  CHANGELOG, la cola y este informe. Sus ficheros JS/CSS se sirven
  cache-busteados bajo el `?v=15.18.1` uniforme: cualquier navegador con
  caché vieja los vuelve a pedir.
· `servidor.py` mantiene `version.txt` como fuente de verdad; su respaldo
  `_v` se actualizó a 15.18.1 para que ninguna parte del árbol anuncie una
  versión por debajo de la que se envía.

## 8. Backup de cierre y procedimiento de reversión

· **Previo (punto de partida):** `backups_locales/pre_flujo_spotify_20261114_062841/`
  — 14 ficheros + `MANIFIESTO_SHA256.txt` (verificado intacto).
· **De cierre:** `backups_locales/post_cierre_flujo_universal_20261114_092401/`
  — 20 ficheros (código, pruebas nuevas e informe) + `MANIFIESTO_SHA256.txt`,
  verificado con `shasum -c`. La evidencia de audio real tiene su propio
  manifiesto en `backups_locales/pruebas_reales_etiquetas/`.

**Reversión (un solo paso, sin tocar producción):**

```bash
B=backups_locales/pre_flujo_spotify_20261114_062841
cp "$B/servidor.py" servidor.py
cp "$B/motor/identificacion_audio.py" motor/identificacion_audio.py
cp "$B/js/motores/importador-url.js" js/motores/importador-url.js
cp "$B/js/motores/etiquetas-audio.js" js/motores/etiquetas-audio.js
cp "$B/js/app.js" js/app.js
cp "$B/css/estilo.css" css/estilo.css
cp "$B/index.html" index.html
cp "$B/CHANGELOG.md" CHANGELOG.md
cp "$B/docs/COLA-TRABAJO.md" docs/COLA-TRABAJO.md
# opcional: borrar las pruebas nuevas
rm -f herramientas/flujo_universal_prueba.mjs \
      herramientas/etiquetas-reales-prueba.mjs \
      herramientas/identificacion_plataformas_prueba.mjs
```

Ojo: el backup previo **no** incluye los cambios del Editor Musical posteriores
al 06:28; si se revierte `index.html`, `CHANGELOG.md` o `docs/COLA-TRABAJO.md`
enteros, se pierden también. Para revertir solo esta misión en esos tres
ficheros compartidos, comparar contra el manifiesto y restaurar
selectivamente.

## 9. Qué NO se ha hecho

· Nada desplegado en OuiHeberg; ninguna credencial, proveedor o servicio
  reiniciado; ningún backup borrado; ninguna protección de plataforma eludida;
  ningún dato inventado; el trabajo de la misión paralela del Editor Musical
  no se sobrescribió.
