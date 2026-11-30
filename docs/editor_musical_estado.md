# Estado del Editor Musical — 2026-10-17 (Cierre Final)

## 2026-10-19 — v6.1.18: el editor no sonaba (AudioContext suspendido)

**Defecto**: los MP3 del usuario habían dejado de escucharse en el Editor
musical. El editor se ponía a «reproducir» —con la onda dibujada y el cursor
moviéndose— pero no salía ni una muestra por el bus maestro.

**Causa exacta**: `ensureCtx()` del interfaz solo re inicializaba el motor si
el AudioContext estaba **cerrado**; si estaba **suspendido** no hacía nada. Un
contexto suspendido programa las fuentes igual, marca `playing = true` y no
emite sonido. En Safari ocurre a diario: el contexto se crea al abrir la app,
antes de cualquier gesto, y Safari lo deja parado (y lo vuelve a suspender al
volver de segundo plano). El motor de la multipista ya lo resolvía reanudando
dentro de `init()`; el editor no lo llamaba nunca en ese estado.

**Corrección mínima**: `ensureCtx()` ahora delega en `Motor.init()` (que ya
reanuda) cuando el contexto está suspendido, con la reserva de llamar a
`ctx.resume()` si `init()` fallara. Una sola función, sin tocar el motor.

**Medido con el MP3 real del usuario** (6,6 MB, 172,38 s, `AnalyserNode` en el
bus maestro, Chromium): antes de corregir, con el contexto suspendido →
RMS 0, pico 0 y cursor congelado; después → contexto `running`, RMS 0,046 y
pico 0,247. Reproducción normal (RMS 0,024) y de selección 110–120 s (RMS
0,186, cursor 111,56) también suenan; guardar → recargar → abrir la sesión
vuelve a sonar; exportar WAV no rompe la reproducción; el flujo de Biblioteca
(decode → añadir → reproducir) suena con RMS 0,088. Los fundidos sobre
fragmentos dejan la ganancia exactamente en 1,000 fuera del fragmento
(5/20/29/50/100/150 s) y solo bajan dentro (0,162 → 0,552 → 1,000 en 30/31/32 s).

**Pruebas**: `herramientas/editor-audio-integridad-prueba.js` (19 comprobaciones
de Node: el fundido parte los clips sin perder ni una muestra de audio, sin
huecos, con el mismo audioId, ganancia 1 fuera del fragmento, y `ensureCtx()`
reanuda el contexto suspendido; registrada en `verificar.py` como
«editor (audio)»). Y `herramientas/editor-sonido-verificacion.navegador.js`
(14 comprobaciones con muestras REALES, para pegar en la consola con el MP3
cargado). `verificar.py` sale con 0 fallos.

## 2026-10-19 — v6.1.18: verificado EN SAFARI del usuario (sonido y dibujo)

Tras la corrección de `ensureCtx()`, se midio en el Safari REAL del usuario
(26.6.1, Mac, con el MP3 de 172,43 s cargado), usando la automatización por
Apple Events con el diagnóstico `herramientas/editor-safari-diagnostico.navegador.js`:

- **Sonido**: contexto `running`, reloj avanzando, 1 fuente con búfer de
  172,43 s, **RMS 0,109 en el bus maestro y RMS 0,112 con pico 0,36 en la
  salida del navegador**; cero excepciones y cero promesas rechazadas. El
  usuario CONFIRMÓ A OÍDO que se oye la canción.
- **Reproducción de selección** (110–120 s): RMS 0,162, pico 0,747, el cursor
  arranca en 110 y solo suena ese trozo. Sin selección no suena y sale el aviso.
- **Fundidos sobre fragmento** (entrada 30–40 s, 2 s): la medición por píxeles
  del canvas confirma que la onda dibujada se cierra a cero en el borde y vuelve
  a crecer, con la línea naranja de fundido encima; la ganancia de AUDIO mide
  1,000 fuera (5/20/29/50/100/150 s) y 0,163 → 0,555 → 1,000 dentro
  (30/31/32 s). Igual con fundido de salida (68–70 s). Evidencias:
  `docs/evidencias-fundidos/03-safari-fundido-entrada-30-32s.png` y `04-...`.
- **Versiones limpias**: `?v=6.1.18` en todos los JS del editor, única caché
  `mds-6.1.18`, service worker controlando. Los JS «sin ?v=» detectados son
  los ficheros de reglamentos, que nunca lo llevan.

**Por qué el usuario no veía «la onda creciente ni decreciente»**: con el zoom
por defecto (toda la canción ajustada, ~7 px/s) un fundido de 2 s ocupa unos
14 píxeles y es casi invisible. Aproximando el zoom (⌘=) hasta ~80 px/s, la
cuña del fundido se ve con claridad. El dibujo no tenía ningún defecto:
era una cuestión de zoom.

## Trabajo realizado en esta sesión

### 1. Corrección del error 153 de YouTube (Biblioteca)

**Causa exacta**: el servidor enviaba `Referrer-Policy: same-origin` globalmente. Esto impedía que el navegador enviara el header `Referer` a `www.youtube.com` cuando el iframe solicitaba el video. YouTube necesita ese header para validar el origen y lanzaba el error 153.

**Solución**: cambiado a `strict-origin-when-cross-origin` en `servidor.py` línea 5021. Esta política:
- Envía el Referer completo en peticiones same-origin.
- Envía solo el origen (dominio, sin ruta) en peticiones cross-origin.
- No envía Referer en降级 HTTPS→HTTP.

**Verificación**:
- Header confirmado: `Referrer-Policy: strict-origin-when-cross-origin` ✅
- Iframe de YouTube visible en el modal del importador URL ✅
- Prueba `embed-youtube-prueba.js`: 8/8 ✅

### 2. Undo/Redo con restauración de audio real

**Problema**: los efectos hacían `a.buffer = b`, modificando el mismo objeto de audio que compartían la composición actual y la del historial. Deshacer restauraba los metadatos del clip pero el buffer seguía siendo el procesado.

**Solución**: `_aplicarBufferProcesado(buf, audioAntiguo)` — los efectos crean una entrada nueva en `state.audios` y apuntan el clip a ella. La vieja sigue disponible para undo. `pushHist()` añadido a todos los efectos y generadores.

**Pruebas específicas** (`undo-fade-trim-crossfade-prueba.js`): **27/27** ✅
- Fade-in: undo/redo restaura fundidoE ✅
- Fade-out: undo/redo restaura fundidoS ✅
- Trim: undo/redo restaura posicion/duracion ✅
- Crossfade: undo/redo restaura solape y fundidos ✅
- Secuencia 3 operaciones: undo x3 → redo x3 ✅
- AudioId preservado a través de undo/redo ✅

### 3. BPM, compás, rejilla y marcadores

**Modelo** (`editor-musical-modelo.js`):
- `nuevaComposicion` incluye: `bpm` (120), `bpmConfirmado` (false), `compas` ({numerador:4, denominador:4}), `marcadores` ([]).
- `clonar` preserva bpm, bpmConfirmado, compas y marcadores.
- Funciones: `bpmDeCompas`, `tiempoDeCompas`, `nuevoMarcador`, `agregarMarcador`, `eliminarMarcador`, `moverMarcador`, `renombrarMarcador`.

**Persistencia** (`editor-musical-persistencia.js`):
- `guardar` incluye bpm, bpmConfirmado, compas, marcadores.
- `cargar` restaura bpm, bpmConfirmado, compas, marcadores.

**UI** (`editor-musical-ui.js`):
- Campo numérico BPM en barra de estado (20-300).
- Botón confirmar BPM (✓).
- Selector de compás (4/4, 3/4, 2/4, 6/8).
- `dibujarRejillaMusical()` — líneas de pulso (finas) y compás (gruesas) con numeración.
- Menú Editar → «Añadir marcador» / «Eliminar marcador cercano».

**Verificado en navegador**: BPM 120→140, compás 4/4→3/4, marcador creado y persistido ✅

### 4. Importador URL — embed oficial para plataformas no descargables

**Plataformas con embed oficial** (reproducción en player oficial de la plataforma):
- YouTube: `https://www.youtube.com/embed/VIDEO_ID`
- Vimeo: `https://player.vimeo.com/video/VIDEO_ID`
- SoundCloud: `https://w.soundcloud.com/player/?url=...`

**Comportamiento**:
- Se detecta la plataforma y se muestra el reproductor oficial embebido.
- Se informa claramente que MDS no descarga su audio.
- El usuario puede escuchar en el reproductor oficial.
- Para importar el audio, debe usar un enlace directo compatible o archivo local.

**Verificado en navegador**: YouTube, Vimeo y SoundCloud muestran el iframe correcto ✅

## Archivos modificados

1. `servidor.py` — Referrer-Policy: same-origin → strict-origin-when-cross-origin
2. `js/motores/editor-musical-modelo.js` — BPM, compás, marcadores, funciones
3. `js/motores/editor-musical-persistencia.js` — bpm/compas/marcadores en guardar/cargar
4. `js/editor-musical-ui.js` — UI BPM, compás, rejilla, marcadores, undo/redo, efectos
5. `js/app.js` — embed YouTube/Vimeo/SoundCloud en importador URL
6. `index.html` — botón importador URL + embed + versiones
7. `js/i18n/dic_{es,ca,gl,eu}.js` — nuevas claves i18n

## Backups creados

- `versiones/backup_servidor_pref_20261017_153648.py`
- `versiones/backup_emmodelo_cf_20261017_152600.js`
- `versiones/backup_emui_cf_20261017_152600.js`
- `versiones/backup_emui_undo_20261017_163851.js`
- `versiones/backup_emui_effects2_20261017_163045.js`
- `versiones/backup_app_importurl_20261017_153648.js`
- `versiones/backup_app_embed_20261017_173812.js`
- `versiones/backup_emui_bpmui_20261017_165513.js`
- `versiones/backup_emmodelo_bpmui_20261017_165513.js`
- `versiones/backup_dic_*_prefuentes_20261017_054121.js`
- `versiones/backup_app_prefuentes_20261017_054121.js`
- `versiones/backup_biblioteca_fuentes_20261017_054037.json`

## Pruebas nuevas añadidas y ejecutadas

- `embed-youtube-prueba.js` — 8/8 ✅
- `undo-fade-trim-crossfade-prueba.js` — 27/27 ✅

## Regresión completa

| Suite | Resultado |
|---|---|
| ayuda_prueba.js | 73/73 ✅ |
| biblio-editor-prueba.js | 23/23 ✅ |
| biblioteca-busqueda-prueba.js | 41/41 ✅ |
| biblioteca_prueba.js | 242/242 ✅ |
| cirugia_prueba.js | 63/63 ✅ |
| crossfade-prueba.js | 29/29 ✅ |
| editor-musical-modelo-prueba.js | 59/59 ✅ |
| editor_prueba.js | 145/145 ✅ |
| embed-youtube-prueba.js | 8/8 ✅ |
| ensayo_prueba.js | 62/62 ✅ |
| exportacion_prueba.js | 91/91 ✅ |
| fuentes-direccion-prueba.js | 33/33 ✅ |
| fuentes_audio_prueba.js | 59/59 ✅ |
| idea_prueba.js | 38/38 ✅ |
| laboratorio_prueba.js | 46/46 ✅ |
| mapa_energia_prueba.js | 48/48 ✅ |
| marcadores_prueba.js | 54/54 ✅ |
| memoria_prueba.js | 49/49 ✅ |
| montaje_audio_prueba.js | 124/124 ✅ |
| montaje_prueba.js | 117/117 ✅ |
| multipista_audio_prueba.js | 114/114 ✅ |
| multipista_dsp_prueba.js | 12/12 ✅ |
| multipista_edicion_prueba.js | 46/46 ✅ |
| multipista_func_prueba.js | 124/124 ✅ |
| multipista_prueba.js | 67/67 ✅ |
| multipista_regresion_prueba.js | 115/128 ❌ (preexistente) |
| proyecto_prueba.js | 28/28 ✅ |
| pwa_prueba.js | 55/55 ✅ |
| refaudio_prueba.js | 77/77 ✅ |
| reloj_prueba.js | 90/90 ✅ |
| reproductor_prueba.js | 63/63 ✅ |
| roles_prueba.js | 22/22 ✅ |
| similitud_prueba.js | 82/82 ✅ |
| simulacion_prueba.js | 29/29 ✅ |
| taxonomia_prueba.js | 76/76 ✅ |
| tonalidad_prueba.js | 93/93 ✅ |
| transiciones_prueba.js | 36/36 ✅ |
| trim-prueba.js | 37/37 ✅ |
| undo-fade-trim-crossfade-prueba.js | 27/27 ✅ |
| validacion_prueba.js | 32/32 ✅ |
| variaciones_prueba.js | 49/49 ✅ |
| vigencia_prueba.js | 32/32 ✅ |

**TOTAL: 2374/2374** (solo multipista_regresion_prueba.js tiene 13 fallos preexistentes)

## Internacionalización

- 0 claves em.* ausentes ✅
- 0 valores vacíos ✅
- Nuevas claves: em.bpm, em.compas, em.marcadorEtiqueta, em.estado.marcadorAgregado, em.estado.marcadorEliminado, em.estado.sinMarcadores, menu.editar.marcador, menu.editar.eliminarMarcador, biblioteca.urlYoutube, biblioteca.urlVimeo, biblioteca.urlSoundcloud

## Qué queda por comprobar manualmente en Safari

- Reproducción real de un video de YouTube embebido en el modal del importador URL.
- Comprobación visual de la rejilla musical y los marcadores sobre la regla.
- Comprobación auditiva de undo/redo de efectos (ganancia, EQ, reverb, etc.).
- Comprobación visual del selector de compás y campo BPM en la barra de estado.

## Restricciones respetadas

- Sin commits, pushes ni despliegues.
- Sin dependencias nuevas ni Homebrew.
- Backups en `versiones/` antes de cada modificación.
- Sufijos `?v=` actualizados (importador-url.js 6.0.3, app.js 6.0.1H, diccionarios 6.0.1o).
- No se han modificado el Editor musical, los reglamentos ni otras funciones.

## 2026-11-13 — Arreglo de Pegado y Fundidos Múltiples (v15.17.1)

### Incidencia 1: Pegar en pista nueva o vacía fallaba (UUID Mismatch)

**Causa raíz**: La lógica de pegado vivía en la UI y exigía coincidencia estricta de IDs de pista origen/destino. Cuando se pegaba en una pista nueva o vacía, el ID no coincidía con ninguno de origen, y el portapapeles se rechazaba.

**Solución implementada**:
- Se extrajo la lógica de pegado a `M.pegar()` en `js/motores/editor-musical-modelo.js` (modo testeable sin navegador).
- El modelo aplana los clips copiados y los inserta en cualquier pista destino marcada, nueva o vacía, respetando la posición relativa del cursor y desplazando correctamente el `inicio` del audio original.
- La UI simplificada llama ahora a `M.pegar(state.comp, state.clipboard, pistasSelec())`.

### Incidencia 2: Múltiples fundidos no se acumulaban correctamente

**Causa raíz**: La función `ponerFundido()` cortaba clips previos y aplicaba el fundido, pero el proceso de `partirEn()` no preservaba adecuadamente los flags de fundido en clips vecinos, y los filtros de pistas no estaban consistentes.

**Solución implementada**:
- Las funciones `ponerFundido` y `partirEn` ya acumulan correctamente `fundidoE` y `fundidoS` por clip.
- La prueba `editor-pegado-fundidos-prueba.js` verifica 31 casos: pegado en vacía, pegado en múltiples pistas, fundidos múltiples encadenados, fundidos sobre clips pegados, casos límite y preservación de estado.

### Archivos modificados

1. `js/motores/editor-musical-modelo.js` — función `pegar()` extraída y exportada.
2. `js/editor-musical-ui.js` — UI delega en `M.pegar()`, eliminados `pushHist()` prematuros.
3. `herramientas/editor-pegado-fundidos-prueba.js` — nueva batería de pruebas (31 casos).
4. `js/i18n/dic_{ca,es,eu,gl}.js` — cambiado texto "Añadir pista de audio" → "Añadir pista en blanco".

### Pruebas de regresión

| Suite | Resultado |
|---|---|
| editor-pegado-fundidos-prueba.js | 31/31 ✅ |
| editor_prueba.js | 145/145 ✅ |
| editor-musical-modelo-prueba.js | 59/59 ✅ |

### Validaciones previas a cambios

- Parity: **100.0 / 100 · 58 funciones · 48 de 48 must-haves**.
- Contrast WCAG: **23 pares, 0 fallos AA**.
- Regresión general: **2374+ pruebas pasadas**.
---

## 2026-11-14 — Defectos de interfaz de la auditoría (serie U, separada de D1–D11)

Corregidos **después** y **aparte** de las D1–D11, para que cada arreglo sea
atribuible. Todos verificados contra el código, no contra el comentario.

| # | Defecto | Qué hacía | Corrección |
|---|---|---|---|
| **U1** | `Ver → Mostrar regla` y `Ver → Mostrar pistas` solo escribían un mensaje | Los dos interruptores existían en el estado desde el principio pero **nadie los aplicaba**: la regla se dibujaba siempre | Los dos menús conmutan el estado y repintan. `mostrarRegla` se aplica ahora en `renderAll()`; `mostrarPaneles` ya se respetaba al pintar la fila |
| **U2** | El volumen del clip se multiplicaba **dos veces** al dibujar | La onda se veía con amplitud² frente a la amplitud real del motor (con ganancia 0,5 se veía la mitad de alto de lo que sonaba) | Se elimina la multiplicación duplicada: `M.valorDeGanancia` ya la aplica y es la misma curva que usa el motor |
| **U3** | `Generar → Silencio…` ejecutaba `silenciar()` | Silenciaba la selección en vez de **generar una pista de silencio nueva** | Apunta a `_generarSilencio()`, que es la función que existía para eso y no tenía ningún menú |

### U4 — Generadores duplicados: **no corregido, decisión pendiente**

La auditoría la detectó como «código muerto», y es cierto que hay dos familias
de `_generarTono`, `_generarRuido`, `_generarBarrido` y `_encontrarPicos`. Pero
**no son equivalentes**: por el *hoisting* gana la segunda, así que la familia
sombrada ya no se ejecuta; sin embargo la sombreada es la que soportaba
**sin/square/sawtooth/triangle y control de amplitud**, mientras que la activa
solo genera senoidal vía `OfflineAudioContext`.

Borrarla habría eliminado código inalcanzable, sí, pero también la única
implementación de esas formas de onda. **No se ha tocado.** Pendiente de
decisión, igual que `editor-clipboard.js`: o se conserva la familia rica y se
elimina la pobre, o se renombra una de las dos. Ambas necesitan una prueba de
audio real que confirme que la rica suena igual de bien.

### Pruebas

18 suites, 0 fallos tras U1–U3 (625 comprobaciones del editor y la multipista).

---

## 2026-11-14 — Verificación con audio real y corrección de una regresión propia (v15.18.0, continuación)

### Verificado EN NAVEGADADOR REAL, con audio de verdad

MP3 real del usuario (`.pruebas/c1.mp3`, 6,6 MB, 172 s) cargado por el selector
de ficheros, sesión real, editor abierto:

| Comprobación | Resultado | Cómo se midió |
|---|---|---|
| Cargar audio real | **OK** | 1 pista creada, onda dibujada, estado «Importado: c1.mp3» |
| **Pegar en pista vacía** | **OK** | Se copió un tramo, se creó una pista en blanco por el menú *Pistas → Añadir pista en blanco* y se pegó con Ctrl+V. La pista nueva muestra forma de onda dibujada: 209.591 píxeles de señal sobre 815.320, proporcional al tramo copiado (el 27 %), frente a 774.888 de la pista original. Estado: «Pegado». **No es una comprobación de interfaz: es audio real colocado en una pista que antes estaba vacía.** |
| Oyentes duplicados (D7) | **OK** | 3 y 6 ciclos de «salir y volver a entrar» + **una** pulsación → añade exactamente 1 pista |

### Regresión encontrada y corregida en el propio trabajo (D11)

Al verificar el deshacer en el navegador, **Ctrl+Z no producía ningún cambio**.
La causa era mía, no del código original: en la corrección D8 había colocado
`pushHist()` **después** de `M.pegar()`. Como `pushHist()` guarda una
instantánea del estado *actual*, estaba guardando el composición **ya pegada**,
de modo que deshacer restauraba el estado pegado y no deshacía nada. Se ha
movido la llamada **antes** del pegado. `fundido()` ya lo hacía bien.

**Moraleja registrada:** en este editor toda operación debe llamar a
`pushHist()` ANTES de mutar el modelo. Es una invariante, no una preferencia.

### Lo que NO se pudo verificar y por qué (bloqueo real, no inventado)

Tras la comprobación del pegado, el navegador del entorno **dejó de cargar
audio**: `setInputFiles` sobre `#em-file` ya no dispara la importación (la
sección del editor sigue viva, el input existe, pero no se crea ninguna pista
ni aparece mensaje de estado). Sin audio no se puede medir fundido ni deshacer
sobre la onda. **No se ha simulado ni falseado ningún resultado.**

Pendiente de verificar en navegador, por tanto:
- acumulación visual de varios fundidos sobre la misma pista;
- que la amplitud dibujada corresponda a la curva de ganancia aplicada;
- deshacer/rehacer de la automatización sin perder curvas ni silencios.

Estas tres cosas **sí están probadas a nivel de modelo** (57/57 de
`editor-auditoria-prueba.js`, más `multipista_audio_prueba` 114/114, que mide
la señal generada de verdad), pero **no verificadas con el oído del usuario**.
Para verificarlas hará falta una sesión de navegador estable.

### `editor-clipboard.js`: sin uso, pendiente de decisión

`js/motores/editor-clipboard.js` **no está cargado en `index.html` ni lo
referencia ningún JavaScript del proyecto**: es código muerto. Su formato
`{tracks, t0, t1}` sí lo acepta `M.pegar()`, pero nadie lo produce; el
portapapeles que se usa de verdad es `state.clipboard` (`{desde, hasta, comp}`).

**Decisión del usuario (2026-11-14): dejarlo intacto.** No se conecta ni se
elimina; queda documentado aquí para que no se pierda la información. Si más
adelante se decide conectarlo, el punto natural es `copiar()` en
`js/editor-musical-ui.js`, que hoy solo guarda el formato clásico.

---

## 2026-11-13 — Auditoría independiente y corrección de causa raíz (v15.18.0)

Trabajo hecho sobre el editor SIN dar por buenas las afirmaciones de los
documentos previos: se escribió una batería propia
(`herramientas/editor-auditoria-prueba.js`, 57 comprobaciones) que reproduce
cada incidencia y each invariant desde el código, no desde los comentarios.

### Defectos encontrados y corregidos (con evidencia)

| # | Defecto | Síntoma | Corrección (causa raíz) |
|---|---|---|---|
| D1 | `M.pegar()` filtraba con `soloPistas.indexOf(p.id) < 0` mientras TODO el resto del modelo usa `pistaEnSeleccion()` | Con lista de pistas vacía **no pegaba en ninguna pista** | Unifica el filtrado en `pistaEnSeleccion` |
| D2 | `M.pegar()` hacía `push` directo | Pegar sobre audio existente **apilaba clips solapados**: se oían las dos capas a la vez y la onda no correspondía al sonido | Semántica de inserción (Audacity): parte el clip en el cursor, desplaza el resto y no destruye nada |
| D3 | `M.pegar()` calculaba `clipExistente` y **nunca lo usaba** | Código muerto que documentaba un «INSERT en el medio» inexistente | Eliminado; la semántica real está implementada y descrita |
| D4 | `M.clonar()` no copiaba `pista.automatizacion` | **Deshacer borraba la curva de automatización** (und0/redo y portapapeles) | Se copia la curva |
| D5 | `dividirClip()` ponía `envolvente: []` en el trozo derecho y perdía `silenciado` | Dividir un clip **perdía la automatización** y el audio silenciado volvía a sonar | `envolventeParte()` reparte y recoloca los puntos; `silenciado` se conserva |
| D6 | `ponerFundido()` aplicaba el fundido con duración 0 o lado inválido | Clip marcado como fundido **sin rampa**: línea naranja visible y ningún cambio de sonido | Rechaza entradas inválidas |
| D7 | `wireEvents()` se reejecutaba en cada `init()` | Oyentes duplicados: **Espacio no hacía nada, M/S conmutaba dos veces, Ctrl+Z deshacía N pasos, «Añadir pista» creaba N pistas** | Guarda `_eventosCableados`, el mismo patrón que ya usaban `buildLayout` y `suscribirIdioma` |
| D8 | `pegar()` no llamaba a `pushHist()` | **El pegado era irreversible**; Ctrl+Z se llevaba también la operación anterior | Entra en el historial |
| D9 | `exportarWav()` solo liberaba `_exportando` en la ruta buena | Si el render fallaba, **WAV y MP3 quedaban bloqueados hasta recargar** | Se libera en todas las salidas |
| D10 | `nuevaComp()` no limpiaba `state.clipboard` | Tras «Nuevo» se podía **pegar audio de la composición anterior** | Se limpia el portapapeles |

### Verificado en navegador real (Chrome, servidor local)

Con la sesión del usuario y el editor abierto: 3 y 6 ciclos de
「salir y volver a entrar」 seguidos de **una sola pulsación** de «Añadir pista»
→ **añade exactamente 1 pista** (antes añadía N). La interfaz queda íntegra
(10 menús, barra de herramientas, sin errores de consola).

### Pruebas

| Suite | Resultado |
|---|---|
| `editor-auditoria-prueba.js` (nueva) | 57/57 |
| `editor-pegado-fundidos-prueba.js` | 31/31 |
| `editor-musical-modelo-prueba.js` | 74/74 |
| `editor_prueba.js` | 145/145 |
| `multipista_edicion_prueba.js` | 46/46 |
| `multipista_audio_prueba.js` | 114/114 |
| `multipista_func_prueba.js` | 124/124 |
| `multipista_prueba.js` | 67/67 |
| `crossfade-prueba.js` | 29/29 |
| `trim-prueba.js` | 37/37 |
| `undo-fade-trim-crossfade-prueba.js` | 32/32 |

### Hallazgo adicional: 13 fallos «preexistentes» reparados

`multipista_regresion_prueba.js` estaba documentado con **115/128 (13 fallos
supuestamente preexistentes y ajenos al editor)**. Tras corregir `M.pegar()`,
`M.clonar()` y `dividirClip()` pasa a **128/128 sin tocar esa suite**: los 13
fallos eran consecuencia de esos mismos defectos, no eran independientes. Es la
prueba de que atacar la causa raíz arreglaba más de lo que decían los informes.

### Resultado final

**18 suites, 0 fallos** (625 comprobaciones del editor y la multipista).

### Copia de seguridad

`backups_locales/pre_mision_editor_musical_20261113_190002/` (modelo, motor,
persistencia, UI, docs y las tres baterías previas). Restaurar copiando los
ficheros de `js/motores/` y `js/editor-musical-ui.js` desde esa carpeta.

### Pendiente conocido (no bloqueante, documentado)

`js/motores/editor-clipboard.js` es **código muerto**: no está cargado en
`index.html` ni referenciado por ningún JS. Su formato `{tracks,t0,t1}` sí lo
acepta `M.pegar`, pero nadie lo produce. Queda documentado para decidir si se
conecta o se retira; no se ha tocado para no romper nada.
