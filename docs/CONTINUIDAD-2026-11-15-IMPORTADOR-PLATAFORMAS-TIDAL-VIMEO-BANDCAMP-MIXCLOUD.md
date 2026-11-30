# SkateDS v15.18.2 — Importador: TIDAL con reproductor real, Vimeo, Bandcamp y Mixcloud

**Fecha:** 2026-11-15 · **Versión local resultante:** 15.18.2
**Alcance:** cierre y verificación de las plataformas existentes, TIDAL con su
reproductor OFICIAL, incorporación de Vimeo, Bandcamp y Mixcloud, y el mismo
camino de identificación para TikTok e Instagram.
**Producción NO modificada: todo local, pendiente de autorización de despliegue.**

Continúa `CONTINUIDAD-2026-11-15-IMPORTADOR-URL-PANTALLA-Y-PLATAFORMAS.md`.

## 1. Copia de seguridad

`backups_locales/pre_importador_v15_18_2_20261115_065321/` — tar íntegro
(`gzip -t` OK, 13.269 entradas) + 60 ficheros verificados por SHA-256 contra el
repositorio (0 diferencias). Procedimiento en `RECUPERACION.txt` del paquete.

## 2. TIDAL: de «sin preview» a reproductor oficial

La vía se descubrió en la documentación oficial de embeds de TIDAL
(`developer.tidal.com`, generador de código): su reproductor es
**`https://embed.tidal.com/{tipo}/{id}`, sin credenciales ni coste**. Verificado
con enlaces VIVOS obtenidos de su buscador público:

| Enlace real | Resultado |
|---|---|
| `tidal.com/track/150850052` | «Mr. Brightside — The Killers», carátula de resources.tidal.com, candidatos |
| `tidal.com/browse/track/1206283` | el remix correcto («Jacques Lu Cont's Thin White Duke…»), sin entidades HTML |

Los metadatos salen ahora de las etiquetas `og:` de la propia página
(`tidal.com/track/<id>`), con la página del embed como respaldo. En el
navegador: reproductor `embed.tidal.com` 542×152, centrado al píxel.

## 3. Plataformas incorporadas

| Plataforma | Metadatos | Reproductor | Descarga |
|---|---|---|---|
| **Vimeo** | oEmbed público (`vimeo.com/api/oembed.json`), sin clave | oficial `player.vimeo.com/video/<id>` (340×191, 16:9) | nunca de Vimeo |
| **Bandcamp** | etiquetas `og:` de la página del artista | oficial `bandcamp.com/EmbeddedPlayer/v=2/track=<id>/…` (el id lo descubre el servidor) | nunca de Bandcamp |
| **Mixcloud** | oEmbed público, sin clave | oficial `mixcloud.com/widget/iframe/?feed=…` | nunca de Mixcloud |

Bandcamp distingue **canción** de **álbum** (og:type y la ruta), y Mixcloud
marca sus contenidos como **«sesión»**: una mezcla de DJ no se presenta como
canción. El tipo se ve en la pantalla («Mixcloud · … · sesión»).

## 4. Pantalla: qué es cada cosa

- El bloque de identificación se titula **«Contenido del enlace»** en TikTok e
  Instagram (lo que se identifican son la leyenda y la cuenta) y **«Canción
  identificada»** en el resto: ya no se confunde el nombre del vídeo con el de
  la canción.
- El candidato dice **«Descarga desde: YouTube/SoundCloud»**: la fuente de la
  que saldría el audio, no una etiqueta ambigua.
- **Bug corregido:** al cerrar el modal, pegar otro enlace o reiniciar, los
  reproductores insertados (iframe) se quedaban en el DOM —la música seguía
  sonando o quedaba un iframe a 0×0—. Ahora el bloque se vacía entero.

## 5. Bloqueos documentados (sin credenciales, sin coste)

| Plataforma | Motivo real | Qué haría falta |
|---|---|---|
| **TikTok** | su lectura por yt-dlp responde «Your IP address is blocked from accessing this post» desde este servidor | que la IP del servidor no esté bloqueada, o una vía con credenciales (no autorizada) |
| **Instagram** | «La plataforma pide iniciar sesión» | credenciales de aplicación (no autorizadas) |
| **Audiomack** | su API responde 401 «Invalid consumer key» y sus páginas no traen datos de la canción en el HTML | un consumer key (registro externo, decisión del usuario) |
| **Jamendo** | su API responde «Invalid Client Id Error» y sus páginas son aplicación JS sin metadatos servidos | un client_id (registro externo, decisión del usuario) |

En los cuatro casos la pantalla muestra el motivo real, sin fingir una
identificación. Audiomack y Jamendo quedan **desactivadas**.

## 6. Verificación

- **En vivo, en el navegador, una por una:** Spotify, YouTube, SoundCloud,
  Apple Music, Deezer, Amazon Music, TIDAL, Vimeo, Bandcamp y Mixcloud:
  identificación correcta, reproductor oficial montado, centrado al píxel,
  candidatos y fuente de descarga correctos. Sin regresiones en las que ya
  funcionaban.
- **Flujo completo** (identificar → «Sí, es esta» → descarga real → estado
  final) verificado con Spotify y SoundCloud.
- **Pruebas:** `python3 -m unittest discover -s pruebas_gestion` →
  **125 OK** (eran 119: +6 nuevas, con verificación REAL contra Bandcamp y
  Mixcloud); `node herramientas/editor-pegado-fundidos-prueba.js` → **31 OK**.
- El banco de URLs de las pruebas se actualizó a enlaces comprobados vivos
  (los antiguos de SoundCloud y TIDAL devolvían ya 404).

## 7. Versionado

`version.txt` → **15.18.2**, `sw.js` → `VERSION = "15.18.2"`,
`index.html` → 74 referencias `?v=15.18.2`. CHANGELOG y este documento
actualizados. **Producción sigue en 15.18.1; nada se ha transferido ni
reiniciado.**
---

## 8. Verificación final previa al despliegue (2026-11-15, tarde)

- **En vivo, una por una (identificación + reproductor + candidatos + fuente de
  descarga):** Spotify, YouTube, SoundCloud, Apple Music (exacta por `?i=` y por
  nombre), Deezer, Amazon Music (por el nombre del enlace), TIDAL (enlace real
  con su reproductor oficial), Vimeo, Bandcamp (pista y álbum), Mixcloud
  (sesión). Todos con el reproductor centrado al píxel.
- **Limpieza de reproductores:** con la X cerrada y al cambiar el enlace no
  queda ningún `<iframe>` ni `<audio>` en el DOM (medido en el navegador).
- **Flujo de descarga sin regresión:** identificar → «Sí, es esta» (el diálogo
  se cierra en el acto) → progreso → «Audio descargado y analizado» con MP3 y
  los 4 destinos habilitados.
- **Cuatro idiomas:** es / ca / eu / gl con las cadenas nuevas («Contenido del
  enlace», «Descarga desde: …»).
- **Rama de redes sociales** (ejercitada con una respuesta de servidor
  simulada, porque TikTok está bloqueado de verdad): el bloque dice «Contenido
  del enlace» con la leyenda y la cuenta, el candidato muestra la canción y
  «Descarga desde: youtube», y «No, siguiente» avanza entre coincidencias.
- **Sin regresiones fuera del importador:** las 6 secciones de la app cargan
  sin errores de consola.
- **Móvil:** las reglas `@media (max-width: 560px)` del importador están
  presentes y coherentes (carátula 108, zonas a una columna, acciones
  apiladas). No se ha podido verificar visualmente: no hay herramienta de
  redimensionado de ventana en este entorno. **Pendiente de comprobación
  visual en un dispositivo real.**
- **Pruebas:** 129 OK (`pruebas_gestion`) + 31 OK (Node). Banco de enlaces
  ampliado con segundos enlaces vivos por plataforma (`ENLACES_EXTRA`).
- **Seguridad (en vivo):** anti-SSRF rechaza loopback, red privada, `file:` y
  hosts no reconocidos (400 sin petición saliente); rutas protegidas piden
  sesión (303); el log del servidor no contiene credenciales; los datos de
  producción (`soundds/datos/`) no se han tocado.
