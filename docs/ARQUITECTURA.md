# MusicDetectStudio — Arquitectura

Independiente de DetectStudio: sin imports, sin configuración, sin llavero,
sin proveedores de IA y sin orquestador compartidos. No existe ninguna
dependencia circular entre ambos proyectos.

## Estructura

```
MusicDetectStudio/
├── index.html              Interfaz única (8 secciones)
├── manifest.webmanifest    Criterios de instalación PWA (J17): nombre,
│                           start_url, display, iconos 192/512 reales
├── sw.js                   Service worker (J17): estáticos con caché
│                           versionada (mds-<versión>), documentos
│                           red-primero con reserva offline, /api/ y
│                           raíces NUNCA en caché — `decidir()` puro
├── css/estilo.css          Estilos
├── reglamentos/            DATOS reglamentarios (no código del motor)
│   ├── indice.js           Índice de temporadas + helpers (nunca cambia)
│   ├── 2027/               general, libre, parejas, parejas_danza,
│   │                       solo_danza, cuartetos, shows  (+ fuente/fecha)
│   └── 2026/               (listada, datos pendientes — no inventa)
├── js/
│   ├── proyecto.js         Entidad Proyecto + persistencia
│   │                       (localStorage: JSON / IndexedDB: audio)
│   ├── memoria.js          Memoria del proyecto (F13): qué se probó
│   │                       y por qué se descartó (append-only, funcional)
│   ├── motores/
│   │   ├── regulacion.js   Motor reglamentario (determinista)
│   │   ├── analisis.js     Motor de análisis de audio (Web Audio)
│   │   ├── tonalidad.js    Tonalidad y armonía (A6): FFT propia +
│   │   │                   perfiles Krumhansl-Schmuckler + tríadas,
│   │   │                   estados estimado/indeciso/sin_datos
│   │   ├── similitud.js    Similitud entre temas (J3): coseno de
│   │   │                   huellas A6 + tempo con pliegue de octava
│   │   │                   + tonalidad, pesos y umbrales declarados
│   │   ├── composicion.js  Fragmentos, orden, fundidos, offsets
│   │   ├── cirugia.js      Cirugía NO DESTRUCTIVA de la composición
│   │   │                   (J5: pura, sesión deshacer/rehacer,
│   │   │                   pasos → memoria F13)
│   │   ├── variaciones.js  Variaciones A/B/C de la composición
│   │   │                   (J7: estado no mutable, nace de base
│   │   │                   u otra, comparar con posiciones,
│   │   │                   pasos → memoria F13)
│   │   ├── laboratorio.js  Laboratorio musical (J11): EQ por
│   │   │                   biquads, compresor, LUFS (BS.1770),
│   │   │                   utilidades DSP — puro y determinista
│   │   ├── ensayo.js       Ensayo y práctica (J6): loops,
│   │   │                   metrónomo, cuenta, tempo, notas
│   │   │                   ancladas al reloj, sesiones,
│   │   │                   pasos → memoria F13
│   │   ├── adaptacion.js   Adaptación a rango en puntos musicales
│   │   ├── simulacion.js   Simulación TEST MY PROGRAM (J10):
│   │   │                   validación C6 + energía A3 determinista,
│   │   │                   resumen compatible/adaptable/pendiente/
│   │   │                   no_compatible, reglas unificadas, paraIA
│   │   ├── validacion.js   Reglas deterministas (la IA no valida)
│   │   ├── coreografia.js  Timeline + propuestas ancladas a la música
│   │   ├── ia.js           IA enchufable (por defecto: sin IA)
│   │   ├── exportacion.js  Render offline + codificador WAV propio
│   │   └── separacion.js   Motor de separación (Demucs/Open-Unmix)
│   ├── pwa.js              Registra /sw.js al cargar, sin ventana ni
│   │                       texto traducible (J17; instalación → navegador)
│   └── app.js              Cableado UI ⇄ motores (sin lógica de negocio)
└── docs/                   Arquitectura, fuentes, motores, pendientes
```

## Principios

1. **Datos fuera del código.** El motor no contiene
   `if categoria == …`: todo rango/norma vive en `reglamentos/<año>/*.js`.
   Añadir 2028 = crear carpeta + una entrada en `indice.js`. Cero cambios
   en el motor.
2. **Estados explícitos.** Toda consulta de rango devuelve
   `confirmado | pendiente_confirmacion | pendiente | no_aplica |
   sin_reglamento`. La UI muestra ⚠ para pendiente: nunca valida a ciegas
   ni inventa cifras.
3. **Determinismo.** Reglamento → reglas → resultado. Un LLM jamás dice
   «cumple»; solo puede explicar el resultado que ya emitió el motor, y
   queda marcado como voz de la IA.
4. **IA opcional.** Sin IA configurada la app es 100 % funcional
   (heurísticas deterministas de concepto). Proveedores se registran a
   mano; ninguno se incorpora automáticamente.
5. **Proyecto como entidad.** Todo lo que ves se persiste: programa
   (con reglamento asociado permanentemente), temas, análisis,
   composición, validación, coreografía, datos humanos (narración,
   retraso de inicio).

## Flujo

```
Proyecto (temporada/categoría/modalidad/programa, snapshot del reglamento)
   ↓
Música (A: MP3 · B: concepto · C: ambas)  →  Análisis (BPM, silencios,
   ↓                                        secciones, cortes naturales)
Reglamento (rangos con fuente/fecha/estado)
   ↓
Composición (fragmentos → duración) → Adaptación (propuestas en puntos
   ↓                                   musicales; tú decides)
Validación (determinista ✓/⚠/✕ + pendientes) → [IA explica, opcional]
   ↓
Coreografía (timeline + propuestas ancladas a cambios reales; aceptas)
   ↓
Resultado (resumen + exportación WAV renderizada en local)
```

## Motores intercambiables

- `analisis`: registrado `web` (activo) + `essentia` (interfaz preparada,
  rechaza con error explicado si se invoca sin instalar) + `servidor` (J16:
  pide el MISMO análisis a `POST /api/computo/analisis`; el activo por
  defecto sigue siendo `web` y la ruta requiere sesión y `node` en el
  servidor).
- `separacion`: `ninguno` (activo), `demucs`, `openunmix` declarados con
  estado y nota de instalación; la app no depende de ellos.
- `ia`: registro manual de proveedores; por defecto ninguno.

## Máquina de trabajo

MacBook Air Intel 8 GB → la app hace análisis Web Audio ligeros en
secuencia; no carga modelos locales pesados; la separación de pistas
queda declarada como motor instalable (no recomendable aquí).
