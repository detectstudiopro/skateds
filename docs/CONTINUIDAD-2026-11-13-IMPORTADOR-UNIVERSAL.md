# SkateDS v15.17.1 — Sistema universal de identificación e importación

**Fecha:** 2026-11-13 · **Versión local resultante:** 15.17.0
**Alcance:** arquitectura común de identificación para nueve plataformas,
reproductor mini ampliable, candidatos con confirmación, reutilizando el motor
de importación de YouTube. **Producción no modificada.**

## 1. Estado inicial

- Versión local de partida: 15.16.3 (la desplegada y verificada en OuiHeberg).
- Repositorio sin commits de git (111 ficheros sin seguimiento).
- Copia de seguridad verificable antes de tocar nada:
  `backups_locales/pre_universal_20261113_001258/` (16 ficheros, manifiesto
  SHA-256 verificado).

## 2. Arquitectura

```
  pegar enlace → reconocer plataforma → validar → metadatos
       ↓
  candidatos (fuentes con audio) → UNO a la vez con su vista previa
       ↓
  «Sí, es esta» → iniciar() → motor de importación de siempre
       ↓
  destinos: Música · Editor musical · Multipista · Proyecto
```

Capas: reconocimiento · validación · metadatos · identificación musical ·
candidatos · presentación · confirmación · obtención de audio · incorporación.
Diseño completo en `docs/ARQUITECTURA-IMPORTADOR-UNIVERSAL.md`.

## 3. Ficheros

**Creados**
- `motor/identificacion_audio.py` — capa común (plataformas, capacidades,
  metadatos, puntuación, búsqueda de candidatos).
- `pruebas_gestion/test_importador_universal.py` — 20 pruebas.
- `herramientas/identificacion_ui_prueba.mjs` — 16 pruebas con Chrome real.
- `herramientas/identificacion_movil_prueba.mjs` — 4 pruebas a 390 px.
- `docs/ARQUITECTURA-IMPORTADOR-UNIVERSAL.md` — diseño.

**Modificados**
- `servidor.py` — `POST /api/identificar`, import del motor, cabecera.
- `js/motores/importador-url.js` — 7 plataformas nuevas con capacidades y la
  capa de identificación/candidatos (`identificar`, `rechazarCandidato`,
  `confirmarCandidato`, `quedanCandidatos`, `operacionActual`).
- `js/app.js` — bloque de «Canción identificada» y «Candidato» en el
  importador; el botón ahora identifica en vez de descargar.
- `css/estilo.css` — estilos del bloque (mismo lenguaje visual, adaptable).
- `js/i18n/dic_{es,ca,eu,gl}.js` — 36 claves nuevas.
- `version.txt`, `sw.js`, `index.html` — 15.17.0 (73 etiquetas `?v=`).
- `CHANGELOG.md`, `docs/AUTENTICACION.md` §8, `docs/COLA-TRABAJO.md` T-016.

## 4. Resultados

| Prueba | Resultado |
|---|---|
| `test_importador_universal` | **20/20** |
| `identificacion_ui_prueba` (Chrome real) | **16/16** |
| `identificacion_movil_prueba` (390 px) | **4/4** |
| Suite de gestión completa | **73/73** |
| `importador-url-prueba` | **50/50** |
| `importador-directo-prueba` | **4/4** |
| `importador-cancelacion-prueba` | correcto |
| `embed-youtube-prueba` | **8/8** |
| `entrada_prueba` | **41/41** |
| `editor_temas_prueba` | **24/24** |

Hallazgo propio corregido: desbordamiento horizontal en móvil (URL larga que
estiraba la cuadrícula del modal).

## 5. Pendiente

1. ~~Descarga real completa desde el reproductor con una canción
   concreta.~~ **HECHA** (`flujo_completo_prueba.mjs`, 12/12, con la canción
   CC de Scott Holmes: 136,41 s, M4A/AAC, 2.756.320 B).
2. Metadatos de Amazon Music y TIDAL (extractor genérico de yt-dlp).
3. Artista separado del título en Spotify y TikTok/Instagram.
4. YouTube: la plataforma bloquea la descarga desde este entorno
   («Sign in to confirm you're not a bot»). No se elude.
5. Separar instancia local por suite de pruebas (hoy dos suites encadenadas
   fallan una comprobación de forma intermitente por compartir instancia).

## 5b. Cierre de la validación (v15.17.1, 13 nov 2026)

**Los cuatro destinos, comprobados de verdad.** Para cada uno se hizo una
descarga real y se verificaron dos cosas: el mensaje que ve el usuario en el
modal y el estado interno del destino (no solo que el mensaje dijera «Añadido»).
`herramientas/destinos_prueba.mjs`, 8/8:

| Destino | Mensaje del modal | Estado interno comprobado |
|---|---|---|
| Música | «Añadido a Música.» | tema en `proyecto.musica.temas` con `origen.soundcloud` |
| Editor musical | «Añadido al Editor musical.» | pista en `editorMusicalUI.state.comp.pistas` |
| Multipista | «Añadido a Multipista.» | pista y clip con buffer en `multiplay.sesionActual.pistas` |
| Proyecto | «Añadido al proyecto.» | tema con `origen.tipo === "importado_url"` |

**El defecto que encontró esa prueba:** Multipista no llegaba a mostrar su
mensaje. El audio entraba, pero `anadirAMultipista()` devolvía un objeto pelado
en su último `return` y `p.then(...)` reventaba, dejando el modal en
«Preparando…» con los botones deshabilitados. Corregido de raíz en `_ok`/`_mal`
(véase T-016b en `COLA-TRABAJO.md`).

**Regresión final completa, todo en verde:** gestión 73/73 · importador de URL
59/59 · directo 4/4 · cancelación correcto · embed 8/8 · entrada 41/41 · editor
de temas 24/24 · identificación UI 16/16 · identificación móvil 4/4 · destinos
8/8 · flujo completo 12/12 · comportamiento 11/11.

**Descarga real de referencia (SoundCloud, contenido CC de Scott Holmes), medida
esta ronda sobre los bytes que el importador recibió:**

```
bytes        2.756.320
duración     136,41 s
canales      2 · 44.100 Hz
SHA-256      d8b7efefd424d174b8981796b1ce820fca855920f21b4a6579713f2dc9426a09
```

Coincide con el medido en la ronda anterior, así que la corrección de conectores
no altera el audio entregado.

**Matriz final del endpoint `/api/identificar`** (13 nov 2026, código v15.17.1):

| Enlace | HTTP | Resultado |
|---|---|---|
| YouTube (largo y corto), YouTube Music | 200 | reconocida, metadatos, 1 candidato |
| SoundCloud | 200 | reconocida, «Chicago \| Chill Lo-Fi…», 1 candidato |
| Deezer | 200 | reconocida, «Aerodynamic», 10 candidatos |
| Apple Music (music.apple.com e itunes) | 200 | reconocida, «Believer», 10 candidatos |
| Amazon Music, TIDAL | 400 | `SIN_METADATOS` con el motivo real |
| TikTok, Instagram | 200 | reconocidas, 1 candidato (audio al importar) |
| Vimeo (fuera del sistema) | 400 | `PLATAFORMA_DESCONOCIDA` |
| URL interna (anti-SSRF) | 400 | `PLATAFORMA_DESCONOCIDA`, sin petición saliente |

## 6. Reversión

Copia verificable de esta fase: `backups_locales/pre_validacion_15171_20261113_111450/`
(manifiesto SHA-256 de 13.190 ficheros). Copia anterior, de la arquitectura:
`backups_locales/pre_universal_20261113_001258/`.

`cp backups_locales/pre_universal_20261113_001258/{servidor.py,js/motores/importador-url.js,js/app.js,version.txt,sw.js,index.html,CHANGELOG.md} .`
más `css/estilo.css`, los cuatro `js/i18n/dic_*.js` y `docs/`, y borrar los
ficheros nuevos (`motor/identificacion_audio.py`, las pruebas y documentos
nuevos). **Producción no se ha tocado en ningún momento.**
