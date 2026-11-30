# MusicDetectStudio — Motores, licencias y dependencias

Principio: **sin dependencias centrales**. Todo lo crítico corre con
Web Audio API + JS propio. Lo pesado es opcional y declarado, nunca
obligatorio.

## Motores incluidos (app funcional sin nada externo)

| Motor | Implementación | Dependencias | Licencia |
|---|---|---|---|
| Reglamento (`regulacion.js`) | propio, determinista | ninguna | propio del proyecto |
| Análisis (`analisis.js`, motor `web`) | Web Audio API: envolvente, autocorrelación de onsets (BPM), silencios, secciones, cortes | ninguna | propio |
| Tonalidad y armonía (`tonalidad.js`, A6, v2.40.1) | FFT radix-2 propia + perfiles Krumhansl-Schmuckler (24 claves, Pearson) + 24 plantillas de tríada por coseno; estados `estimado/indeciso/sin_datos` | ninguna | propio |
| Análisis por servidor (motor `servidor`, J16) | `POST /api/computo/analisis` → arnés `herramientas/computo_analisis.js` que corre el **mismo** `analizarPCM` en node; el audio no se guarda | sesión + `node` en el servidor (la Pi hoy: 503 `sin_motor` honesto) | propio |
| Composición / Adaptación / Validación / Coreografía | JS determinista | ninguna | propio |
| Exportación (`exportacion.js`) | OfflineAudioContext + codificador WAV PCM16 escrito a mano | ninguna | propio |
| Separación (`separacion.js`) | solo interfaz + stubs declarados | — | — |
| IA (`ia.js`) | interfaz enchufable; heurística de concepto propia | ninguna | propio |

## Motores opcionales declarados (NO instalados, interfaz preparada)

| Motor | Qué es | Licencia | Nota en este Mac (8 GB) |
|---|---|---|---|
| **Demucs** (htdemucs) | separación de stems (PyTorch) | MIT | ~2 GB deps + ~4 GB RAM: **no recomendado aquí** |
| **Open-Unmix** | separación más ligera | BSD | candidato natural si algún día se quiere |
| **Essentia** | análisis musical (tonalidad, armonía, etc.) | **AGPL / GPL** (uso comercial restricciones) | ya **no hace falta** para tonalidad/armonía: desde A6 (v2.40.1) el motor propio `tonalidad.js` las calcula en JS; Essentia seguiría siendo la vía si algún día se quisiera análisis mucho más fino (tonalidad por segmentos, extensiones, etc.) |
| **Rubber Band** | time-stretch | GPL / comercial | no incluido (el alargamiento se hace con material, no con stretching) |
| **FFmpeg** | conversión/mp3 | LGPL | solo si algún día se necesita MP3: exportación WAV no lo requiere |

## Modelos generativos (IA)

- **No hay ninguno central.** La IA se registra a mano
  (`MDS.motores.ia.registrarProveedor`) y por defecto no existe.
- Cualquier proveedor propuesto pasa por la política de DetectStudio:
  gratuito primero, sin pruebas/promociones de pago, candidato →
  **descartado|candidato** con motivo, incorporación solo con decisión
  explícita del usuario (nunca automática).
- Modelos tipo MusicGen: pesos no libres → **no** se usan como
  dependencia. La composición parte siempre de audio aportado por el
  usuario (origen autorizado).

## Separación de roles (audible vs reglamentario)

```
audio aportado ──► analisis.js (DSP determinista) ──► cifras
reglamentos/*  ──► regulacion.js (datos versionados) ──► rangos + estados
ambos ──────────► validacion.js ──► ✓/⚠/✕ con fuente      (IA: solo explica)
```

La IA nunca toca la flecha de validación.
