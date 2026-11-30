# SkateDS v15.17.0 — Arquitectura universal de identificación e importación de audio

**Estado:** diseño. Se implementa sobre la infraestructura existente, sin
duplicar motores ni crear un segundo importador.

---

## 1. Lo que ya existe y se reutiliza (comprobado en el código)

| Pieza | Dónde está | Para qué sirve aquí |
|---|---|---|
| Capa de conectores por plataforma | `js/motores/importador-url.js` (`conectores[]`, `detectar`, `iniciar`) | **Ya es la arquitectura común**: cada plataforma es un objeto con `detectar`, `compatible`, `obtenerAudio`, `embedUrl`. Se amplía, no se reescribe. |
| Motor de descarga en segundo plano | `servidor.py` → `_api_importar_url`, `_descargar_trabajo`, `_JOBS_IMPORTAR`, `_jobs_limpiar`, `/api/importar-url/estado`, `/api/importar-url/archivo` | Un único motor de trabajos, con progreso, cancelación, reintentos, latido y limpieza de temporales. **No se duplica.** |
| Validación anti-SSRF | `servidor.py` → `HOSTS_IMPORTAR`, `_host_permitido_importador`, `_importar_url_validar`, `_redireccion_segura` | Lista blanca de hosts + rechazo de red interna/IP literales + validación de redirecciones. La nueva capa **pasa por el mismo validador**. |
| Conversión de formato | `js/motores/exportacion.js` (LAME/MP3), FFmpeg en el servidor | Se reutiliza tal cual. |
| Decodificado y análisis | `js/motores/reproductor.js` (un solo `AudioContext`), `js/motores/analisis.js` | La vista previa y el análisis usan el reproductor único. |
| Cuatro destinos | `anadirAMusica`, `anadirAEditor`, `anadirAMultipista`, `anadirAProyecto` (en `importador-url.js`) | Se llaman igual que hoy. |
| Modal de importación | `js/app.js` → `biblioAbrirImportarUrl()` | Es la base visual; se convierte en el **reproductor mini ampliable** (mismo componente, dos estados). |

---

## 2. Arquitectura por capas

```
                 ┌──────────────────────────────────────────┐
   pegar enlace  │  REPRODUCTOR MINI AMPLIABLE (app.js)      │
                 │  compacto ⇄ ampliado, contexto persistente │
                 └───────────────┬────────────────────────────┘
                                 │ MDS.importadorUrl (API pública existente)
                 ┌───────────────▼────────────────────────────┐
                 │  CAPA COMÚN (importador-url.js)            │
                 │  · detectar(url) → plataforma               │
                 │  · identificar(url) → metadatos + candidatos│
                 │  · candidato: sí / no-siguiente             │
                 │  · confirmar → iniciar importación          │
                 └──────┬──────────────────────────┬──────────┘
                        │ ADAPTADORES             │ MOTOR (servidor)
              ┌─────────▼─────────┐      ┌────────▼─────────┐
              │ youtube  spotify  │      │ _descargar_trabajo│
              │ soundcloud tiktok │      │ _JOBS_IMPORTAR    │
              │ instagram deezer  │      │ validación SSRF   │
              │ amazon  apple …   │      │ temporales/latido │
              └───────────────────┘      └──────────────────┘
```

### 2.1 Responsabilidad de cada capa

| Capa | Responsabilidad | NO hace |
|---|---|---|
| **Reconocimiento** | De qué plataforma es el enlace (regex por adaptador) | No valida permisos |
| **Validación** | Forma de URL, longitud, host en lista blanca (servidor) | No descarga |
| **Metadatos** | Título, artista, álbum, carátula, duración, plataforma, id, enlace original | No obtiene audio |
| **Identificación musical** | Normaliza título/artista/duración y compara versiones | No inventa datos |
| **Candidatos** | Lista ordenada de coincidencias con su origen | No elige sola |
| **Presentación** | Jugador mini ampliado: un candidato a la vez | No descarga |
| **Confirmación** | «Sí, es esta» / «No, siguiente» del usuario | No automática |
| **Obtención de audio** | El motor de trabajos existente (yt-dlp) | No se ejecuta antes de confirmar |
| **Incorporación** | Los cuatro destinos existentes | No crea almacenes nuevos |

### 2.2 Interfaz común de adaptador

```js
{
  id: "spotify",
  nombre: "Spotify",
  detectar: url => /open\.spotify\.com\//.test(url),
  capacidades: {
    metadatos: true,   // se pueden obtener datos de la canción
    caratula: true,    // hay carátula legítima
    previa: false,     // NO hay fuente de audio autorizada para vista previa
    audio: false       // no se puede obtener el audio de aquí
  },
  metadatos: url => Promise<{titulo, artista, album, caratula, duracion, ...}>,
  // sólo si capacidades.audio === true:
  obtenerAudio: (url, onProgreso) => Promise<{bytes, titulo, duracion}>
}
```

Cada adaptador **declara sus capacidades reales**. La capa común trata igual un
`previa: false` (muestra los metadatos y busca candidatos en otras fuentes) que un
`previa: true`. **La falta de una capacidad nunca bloquea la otra.**

---

## 3. Flujo único (el mismo para las nueve plataformas)

1. El usuario pega el enlace en el reproductor mini → se amplía.
2. `detectar` → plataforma. Si no se conoce: mensaje claro, no se descarga nada.
3. `metadatos` → se pintan título, artista, álbum, carátula, duración, plataforma,
   enlace original e identificador. **Si no hay vista previa, se dice y se sigue.**
4. Búsqueda de candidatos en fuentes compatibles (las que sí tienen audio).
5. Se presenta el **primer candidato** con su vista previa real si existe.
6. «No, siguiente» → se rechaza (queda registrado), se muestra el siguiente.
   «Sí, es esta» → se detiene la presentación y se inicia la importación.
7. La importación usa el motor existente: trabajo en segundo plano, progreso real,
   cancelación, reintentos, limpieza.
8. El audio llega al destino elegido (Música, Editor, Multipista o Proyecto).
9. El reproductor mini muestra el resultado y puede volver a compacto **sin perder
   la operación**.

**Ningún paso descarga audio antes de la confirmación.**

---

## 4. Capacidades REALES por plataforma (sin inventar API)

Verificado en el entorno (extractores de `motor/yt_dlp` y endpoints públicos):

| Plataforma | Metadatos | Carátula | Vista previa | Audio | Vía |
|---|---|---|---|---|---|
| **YouTube** | ✓ | ✓ | ✓ (embed) | ✓ | yt-dlp (motor existente) |
| **SoundCloud** | ✓ | ✓ | según pista | ✓ | yt-dlp |
| **TikTok** | ✓ | ✓ | ✗ | ✓ | yt-dlp |
| **Instagram** | ✓ (público) | ✓ | ✗ | ✓ | yt-dlp |
| **Deezer** | ✓ | ✓ | **✓ (30 s, oficial)** | ✗ | API pública `api.deezer.com` |
| **Spotify** | ✓ | ✓ | ✗ | ✗ | `open.spotify.com/oembed` (sin clave) |
| **Amazon Music** | parcial | ✓ | ✗ | ✗ | extractor yt-dlp / oEmbed |
| **Apple Music** | ✓ | ✓ | ✗ | ✗ | API `itunes.apple.com/search` (sin clave) |
| **TIDAL** | ✓ | ✓ | ✗ | ✗ | oEmbed de la página |
| **Vimeo** | ✓ | ✓ | ✗ | ✓ | yt-dlp (ya existía) |

**Consecuencia del diseño:** Spotify, Amazon Music, Apple Music y TIDAL
**identifican** la canción y muestran sus datos; el audio se busca como
**candidato** en las fuentes que sí lo tienen (YouTube, SoundCloud…). Es
exactamente el flujo que pide el requisito 7.

---

## 5. Reproductor mini ampliable

No se crea un segundo reproductor. Se reutiliza el componente del modal de
importación (`biblio-url-modal` en `app.js`) y el reproductor único
(`js/motores/reproductor.js`) para las vistas previas.

- **Compacto:** el aspecto actual de SkateDS, sin cambios.
- **Ampliado:** el mismo componente, con el bloque de identificación, candidatos,
  progreso y resultado. Se guarda el estado de la operación en el módulo
  (`MDS.importadorUrl`), de forma que minimizar y volver a ampliar **no cancela
  ni pierde** nada; si el trabajo sigue en segundo plano, se refleja su estado
  real al reabrir.
- **Móvil:** el componente usa las clases y medidas del modal actual, que ya es
  adaptable (verificado con `editor_responsive_prueba`, 23/23).

---

## 6. Seguridad (se mantiene, no se rebaja)

- Toda URL pasa por `_importar_url_validar` y `_host_permitido_importador`
  (lista blanca + rechazo de loopback/IP privadas/IP literales).
- Las redirecciones se validan con `_redireccion_segura` antes de seguirlas.
- Los trabajos, candidatos y archivos van asociados a la sesión
  (`usuario` del trabajo); un usuario no puede tocar los de otro.
- Los metadatos se piden a endpoints públicos **sin credenciales**: nada que
  exponer en el navegador ni que guardar en el cliente.
- No se registran tokens ni credenciales; los errores se traducen a mensaje
  comprensible y el detalle técnico queda en el trabajo.

---

## 7. Pruebas previstas

| Tipo | Dónde |
|---|---|
| Unitarias de reconocimiento y capacidades | `pruebas_gestion/test_importador_universal.py` (nuevo) |
| Integración con respuestas simuladas (proveedor falso) | el mismo fichero |
| Regresión del importador actual | `herramientas/importador_url_prueba.py` (80 afirmaciones) |
| Regresión visual/UI | `herramientas/entrada_prueba.mjs`, `editor_temas_prueba.mjs`, `entrada_funcional_prueba.mjs` |
| Backend real | arranque local con datos temporales |

---

## 8. Orden de implementación

1. Capa común + adaptadores con capacidades reales (`importador-url.js` + servidor).
2. Spotify como primera integración completa del flujo nuevo.
3. Apple Music y Deezer (vista previa oficial del segundo).
4. SoundCloud, TikTok, Instagram, Amazon, TIDAL.
5. Pruebas, regresión, documentación y versión.
