# 🎼 Compositor musical — arquitectura y límites

Desde **v9.10.1**. Motor: `js/motores/compositor.js`. Interfaz: `js/compositor-ui.js`.
Pruebas: `herramientas/compositor_prueba.js`.

---

## 1. Qué es y qué NO es

Crea música a partir de una descripción escrita («dos minutos, introducción
suave, crescendo, clímax potente y final marcado») y la lleva hasta audio y
hasta MIDI.

Lo que produce, **etiquetado siempre con esas palabras en la interfaz**:

| Salida | Qué es de verdad | Cómo se produce |
|---|---|---|
| **Secuencia MIDI** | eventos de nota (no audio) | escritor estándar del proyecto `MDS.mid.escribirMid` |
| **Audio sintetizado** | ondas generadas con osciladores locales | Web Audio (`OfflineAudioContext`), sin muestras ni descargas |

**No es «audio generado por IA»** y la interfaz no lo llama nunca así. No hay
modelo neuronal, no hay red, no hay muestras de instrumentos.

---

## 2. Tres decisiones de diseño

1. **Sin IA obligatoria.** Interpretar el texto son reglas y léxicos fijos,
   el mismo criterio que `idea.js`: sale lo mismo siempre, no cuesta nada y
   funciona sin conexión y sin proveedor configurado.
2. **Determinista.** La aleatoriedad es una PRNG con semilla (mulberry32).
   Con los mismos parámetros y la misma semilla salen las mismas notas.
3. **Una sola representación.** El objeto `comp` (notas + secciones + tempo)
   alimenta el MIDI y el render. No hay dos modelos que se puedan desviar.

---

## 3. Cadena de generación

```
descripción escrita
      │  interpretar()   — reglas + léxicos; cada dato deja TRAZA
      ▼
parámetros (editables en pantalla)
      │  componer()      — compases, secciones, acordes, melodía, bajo, batería
      ▼
comp { pistas[], secciones[], duracionReal, tempo, … }
      │                          ┌────────────────────────────┐
      ├─ midiDe() ─ MDS.mid.escribirMid ─► .mid                │
      ├─ renderizar() ─ OfflineAudioContext ─► AudioBuffer ──► │ WAV / MP3
      └─ el mismo AudioBuffer va al Editor musical y a Multipista
```

### Parámetros (todos editables)
estilo, duración (s), tempo (bpm), compás (n/d), tónica, modo,
progresión (grados 0-6), instrumentos por pista (familias), percusión,
estructura (secciones con compases e intensidad), semilla.

### Estructura
`intro · calma · desarrollo · estrofa · estribillo · puente · clímax · final`.
La intensidad (0,15–1) gobierna densidad melódica, actividad de batería,
octava y velocidad. `crescendo` hace crecer la intensidad dentro de la
sección. En el clímax la melodía sube una octava: es lo que hace que el punto
alto se oiga y no solo se lea.

### Armonía
Escalas mayor y menor natural con su calidad por grado; una tríada por
compás recorriendo la progresión. La melodía se construye por **motivos**
(un ritmo y un contorno generados una vez por sección, repetidos sobre cada
acorde), no nota a nota al azar: es lo que hace que suene a frase y no a
secuencia.

### Instrumentos
Familias con su programa General MIDI (para el `.mid`) y su voz de síntesis
local (para el WAV): piano, cuerdas, colchón, campanas, flauta, órgano,
sintetizador, bajo. Percusión sintetizada (bombo, caja, hi-hat, crash) en el
canal 10 del MIDI.

---

## 4. Interpretación del texto: precedencia

El orden importa y está pensado para que **lo que el usuario dice de forma
explícita gane siempre**:

```
estilo (línea base) → palabras de tempo → «N bpm» → compás («3/4», «vals»)
→ tonalidad («en La menor») → instrumentos → percusión → estructura
```

Antes del arreglo, el estilo pisaba la tonalidad y el bpm explícitos: «en La
menor» salía mayor y «120 bpm» salía al tempo del estilo. Eso está probado en
`compositor_prueba.js`.

Lo que no se entiende **no se inventa**: va a `sinEntender` y se muestra en
pantalla («Palabras que no he sabido interpretar: …»). Cada dato reconocido
deja traza («dos minutos» → duración 120).

---

## 5. Integración con SkateDS (caminos existentes, no duplicados)

| Destino | Camino usado |
|---|---|
| **Editor musical** | `MDS.editorMusicalUI.anadirBufferAEditor(buf, nombre, "compositor")` |
| **Multipista** | `MDS.multiplay.anyadirPista` + `anyadirClip` + `clip.buffer` |
| **Mis músicas** | `MDS.proyecto.audio.guardar(id, blob)` + `MDS.mias.registrar` |
| **WAV** | `MDS.motores.exportacion.audioBufferAWav` |
| **MP3** | `MDS.motores.exportacion.audioBufferAMp3` (solo si lamejs carga) |
| **MIDI** | `MDS.mid.escribirMid` |

Guardar en Mis músicas funciona **sin proyecto abierto** y **no duplica**: si
ya hay un tema con el mismo nombre y duración coherente (±0,5 s) se reutiliza
su id.

---

## 6. Exportación: WAV y MIDI son procesos distintos

- **WAV**: render offline (todo el audio calculado de golpe) → PCM 16 bit
  estéreo a 44,1 kHz. Es exactamente lo que se oye al reproducir.
- **MIDI**: los mismos eventos, sin sonido. El sonido depende del
  reproductor; en SkateDS se tocaría con el banco de soundfonts de
  `midi-sonido.js` (que sí descarga instrumentos).
- Ambos formatos están verificados por ida y vuelta: el MIDI se escribe con
  `escribirMid` y se **relee con `leerMid`** comprobando que las notas son las
  mismas (357 escritas = 357 leídas en la prueba de navegador); el WAV se
  comprueba por cabecera RIFF/WAVE, PCM, canales, frecuencia, tamaño exacto
  y pico de señal distinto de cero.

### Detalle de descargas que costó un disgusto
El navegador solo permite una descarga automática mientras la **activación de
usuario** está viva, y esa activación muere en unos segundos. Como sintetizar
2 minutos de audio tarda más, el `a.click()` dentro del `.then()` llegaba
tarde y el WAV salía **vacío (0 bytes)**. Solución: si la activación sigue
viva se descarga directa y, si no, se ofrece un **enlace real** en el propio
aviso (`compositor.pulsaEnlace`), que es un clic del usuario y siempre
funciona.

---

## 7. Costes, recursos y red

| | |
|---|---|
| Descargas del módulo | **0 bytes**. No baja modelos, muestras ni librerías. |
| Red | No la usa. Funciona sin conexión. |
| CPU | Un render offline de 2 min tarda unos segundos; no deja procesos en segundo plano. |
| Memoria | El AudioBuffer de 2 min estéreo a 44,1 kHz son ~21 MB; se libera al cambiar de composición. |
| Duración máxima | 300 s (acotado) para no comprometer dispositivos modestos. |

---

## 8. IA: qué está activo y qué falta

Desde **v9.11.1** hay dos vías de IA, con responsabilidades distintas:

### 8a. IA de TEXTO (activa) — interpretar la descripción

- **Motor**: el proxy del servidor `/api/ia`, con el proveedor `auto`
  (orquestador: elige la fuente que funcione).
- **Qué proveedores hay**: `vireonix` (funciona SIN clave: es un router
  abierto; en la Pi es el que responde), `groq` (si existe `ia_groq.key`),
  `freellmapi` (si existe `freellmapi.token`). **Las claves viven SOLO en el
  servidor** (`NUNCA_SERVIR`); el navegador no ve ninguna.
- **Quién puede usarla**: solo el administrador. Es la política que ya tenía
  el servidor («el gasto cae en su cuenta sin que nadie lo pidiera») y no se
  ha cambiado. Para el resto de personas el botón se desactiva y se explica.
- **Respaldos**: la interpretación LOCAL (reglas y léxicos) es siempre la
  base. Lo que traiga la IA se funde ENCIMA pasando por los MISMOS recortes
  del motor (tempo 40-200, duración 10-300, grados 0-6, familias válidas por
  hueco, secciones conocidas). Si la IA falla, no responde o devuelve algo
  que no se puede usar, se queda la local **y se dice**.
- **Verificado con una llamada real** (Groq, `openai/gpt-oss-120b`): responde
  JSON y el cliente lo recupera. Una llamada, coste insignificante.

### 8b. IA de AUDIO (preparada, INERTE hasta que haya clave)

- **Proveedores disponibles hoy: ninguno.** En la Pi no hay ninguna clave de
  IA (`ia_groq.key`, `freellmapi.token` ni la nueva), y ninguno de los
  proveedores de texto existentes genera música: son routers de conversación.
- **Recomendación única**: **Stable Audio (Stability AI)** —
  `POST https://api.stability.ai/v2beta/audio/stable-audio-2.0/text-to-audio`.
  Motivos: endpoint HTTP plano con `Bearer` (nada de SDK ni modelos en
  local), admite instrumental y duración en segundos (hasta 190 s),
  devuelve audio ya codificado, y sus condiciones permiten uso comercial en
  su plan de pago. Alternativas descartadas: Suno/Udio (sin API pública),
  MusicGen (pesas locales o licencias no comerciales según variante),
  Lyria de Google (lista de espera).
- **Cómo se activa**: el administrador guarda la clave en el servidor como
  `ia_audio.key` (permisos 0600, junto a `ia_groq.key`). Ya está en
  `NUNCA_SERVIR`, así que nunca sale por HTTP. Al entrar de nuevo en el
  Compositor el estado cambia a «Configurado» sin recargar nada.
- **Estado sin clave (el de hoy)**: `GET /api/compositor/ia/estado` responde
  `configurado: false`, el botón no hace NINGUNA llamada y el bloque lo
  cuenta. La síntesis local es el único camino, y sigue intacta.
- **AVISO HONESTO**: la llamada externa **no está verificada** porque no hay
  clave con la que probarla. Lo verificado (23 pruebas) es todo lo que hay
  alrededor: puerta de administrador, estado sin clave, recortes, límite de
  tamaño, allowlist de dominio y construcción del prompt. Al activar la
  clave, lo primero que toca es probar una generación real y ajustar el
  formato exacto de la petición si el proveedor pide otro campo.

### 8c. Qué distingue cada audio en la interfaz

| | Origen | Etiqueta en la interfaz | ¿Editable como notas? |
|---|---|---|---|
| Composición del motor | osciladores locales (Web Audio) | «audio sintetizado localmente» | **Sí** (parámetros, secciones y MIDI) |
| Audio del generador externo | modelo en la nube | «audio generado por IA externa» | **No** — no hay proceso que lo convierta en notas; para notas está la vía local o el MIDI |


---

## 9. Límites conocidos

- La interpretación es léxica: entiende duraciones, tempos, compases,
  tonalidades, estilos, instrumentos y secciones en las cuatro lenguas del
  proyecto. No entiende descripciones abstractas («que suene a agua»).
- La síntesis es de osciladores: suena a síntesis, no a orquesta real. Para
  sonido de orquesta, exportar MIDI y usar el banco de `midi-sonido.js`.
- La edición es por **secciones y parámetros**, no nota a nota. Para editar
  notas, enviar al Editor musical o exportar MIDI.
- Las variaciones cambian la semilla de UNA sección: el resto no cambia.
  Repetir una sección **redistribuye** los compases para conservar la
  duración pedida; no la alarga.
- La prueba del sonido real (que guste, que el clímax se oiga como clímax)
  corresponde a una persona: las pruebas automáticas miden notas, tiempos y
  archivos, no preferencias musicales.
