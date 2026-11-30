# Motor de transcripción (Basic Pitch) — vendorizado

Origen y licencias de lo que hay en esta carpeta:

| Fichero | Origen | Licencia |
|---|---|---|
| `tf.min.js` (1,29 MB) | `@tensorflow/tfjs@3.21.0` → `dist/tf.min.js` (jsdelivr) | Apache-2.0 (Google) |
| `tf-esm-puente.mjs` | **generado aquí** con las 491 exportaciones nominales de tf.min.js, para que `import * as tf from '@tensorflow/tfjs'` funcione vía el import map de index.html | proyecto |
| `model/model.json` + `model/group1-shard1of1.bin` (0,9 MB) | modelo ICASSP 2022 de **Basic Pitch** (repo oficial `spotify/basic-pitch-ts`, carpeta `model/`) | Apache-2.0 (Spotify) |
| `bp/*.mjs` (index, inference, toMidi) | `esm/` de `@spotify/basic-pitch@1.0.1` (tarball npm), con dos ajustes: extensiones `.mjs` en las importaciones relativas (requisito ESM de navegador) y `import * as tf` resuelto por el import map | Apache-2.0 (Spotify) |

El motor se carga DINÁMICAMENTE la primera vez que el usuario pulsa
"Transcribir" (ver import map + `midi-transcripcion.js`): nada de esto se
descarga ni se ejecuta al abrir la aplicación.

Parche declarado sobre el upstream: en `toMidi.mjs` se elimina la
importación de `@tonejs/midi` y las funciones `toMidi()`/`generateFileData()`
(MDS usa su propio escritor MIDI); las funciones que sí se usan
(`outputToNotesPoly`, `addPitchBendsToNoteEvents`, `noteFramesToTime`) están
intactas.

## Contratos que la app debe respetar (aprendidos con fallos reales)

1. **Orden de argumentos**: `addPitchBendsToNoteEvents(contours, notes)` —
   los CONTORNOS van PRIMERO y las notas de `outputToNotesPoly` DESPUÉS.
   Con el orden invertido el motor devuelve cientos de eventos con
   `startTimeSeconds: null` y la UI ve 0 notas. Hay una guarda estática en
   `herramientas/midi-transcripcion-prueba.js` que lo comprueba.
2. **Backend CPU**: `cargarMotor()` fuerza `tf.setBackend("cpu")` antes de
   cargar el modelo. WebGL puede responder sin error pero con activaciones
   vacías en algunos entornos; CPU es el mismo backend verificado en Node y
   el modelo es pequeño (pocas ventanas de 2 s → segundos).
3. **Eventos planos**: los `NoteEventTime` de este build son
   `{pitchMidi, startTimeSeconds, durationSeconds, amplitude, pitchBends}`
   (no la estructura anidada `{note: {…}}` del paquete clásico).

## Parche declarado en `bp/inference.mjs` (cancelación en caliente)

`evaluateModel(resampledBuffer, onComplete, percentCallback, opciones)` acepta
un cuarto argumento opcional `{ cancelada: () => boolean }` que NO existe en
el upstream. En cada ventana del bucle de inferencia:

1. **Cede el bucle de eventos** (`await new Promise(r => setTimeout(r, 0))`).
   Sin esta cesión, un backend CPU (síncrono, microtareas encadenadas)
   ejecuta TODAS las ventanas sin atender clics ni temporizadores: la
   bandera de cancelación nunca se vería hasta el final. Descubrido con un
   fallo real: 82 s de inferencia ignorando la cancelación.
2. Comprueba `cancelada()`: si devuelve `true`, lanza un `Error` con
   `.cancelada = true` y la CPU deja de trabajar en ese punto.

Sin el cuarto argumento, el comportamiento es byte a byte el del upstream.
La copia de Node (`herramientas/basic-pitch-node/bp/inference.mjs`) lleva el
mismo parche y se mantiene idéntica (diff vacío). Pruebas: el banco Node
(`basic-pitch-inferencia-prueba.mjs`, 23/23) cubre cancelar antes de empezar
y a mitad con bandera volcada por TEMPORIZADOR (el camino real del
navegador); la interfaz se verificó E2E en el navegador (cancelar al 13 %
del progreso → aviso de descarte sin completar; re-transcribir después
funciona).
