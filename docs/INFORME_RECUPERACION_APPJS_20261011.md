# Informe — Recuperación de `app.js` tras corrupción por edición propia

**Fecha:** 2026-10-11
**Proyecto:** `~/MusicDetectStudio`
**Versión:** 5.4.2 (documentación; el código restaurado es el entregado en v5.4.1)

---

## Resumen

Tras el reinicio del Mac, la app "no funcionaba nada": `window.MDS` no existía
en el navegador y la pestaña multipista estaba inerte. **La causa no fue el
reinicio** ni el service worker: el `js/app.js` estaba **sintácticamente roto**,
así que no se ejecutaba ni una línea — ni siquiera `window.MDS = …`.

El fichero quedó inutilizado por **ediciones mías propias** en una sesión
anterior (la de "no funciona nada"): varios scripts de Python que insertaban
bloques "gargantilla de seguridad" borraron por accidente **~3.200 líneas
(136 KB)**, incluido **todo el motor multipista**. El daño se hizo entonces;
el reinicio del Mac solo lo destapó.

**Estado final:** ✅ `node --check` OK · navegador con `MDS`/`multiplay`/`dsp`/
`multiplayMotor` operativos · `verificar.py` **EXIT 0** · app restaurada al
estado exacto de la entrega v5.4.1.

---

## Síntoma

| Observación | Valor |
|---|---|
| `window.MDS` en el navegador | `null` (no existía) |
| `MDS.multiplay`, `MDS.dsp` | `false` |
| `node --check js/app.js` | **SyntaxError en línea 1423** (`pilaRehacer: []` fuera de objeto) |
| Tamaño del fichero | 469.054 bytes / 11.164 líneas (la entrega v5.4.1 tiene 605.978 / 14.397) |

Con un `SyntaxError` en el fichero, el navegador **no ejecuta nada** del script:
por eso todos los objetos globales faltaban y "no funcionaba nada".

---

## Causa raíz

Los bloques "gargantilla de seguridad" que inserté (para forzar la creación de
`MDS.multiplay`) se colocaron **dentro del objeto literal** `MDS.multiplay = { … }`
y mediante scripts con `del líneas[i:j]`, que borraron rangos enormes
(la traza decía "removí 1976/1223/321 líneas" acumuladas). Resultado: objetos
literal partidos, cuerpos de funciones huérfanos y miles de líneas ausentes.

**Lección aplicada:** una edición quirúrgica grande sobre un fichero de 14.000
líneas se comprueba con `node --check` **después de cada paso**, no al final.
La "gargantilla" tampoco servía para el problema real: si el fichero no
parsea, ninguna línea de seguridad se ejecuta.

---

## Cómo se restauró

1. **Diagnóstico con prueba, no con lectura:** `node --check` (sintaxis) +
   inventario de funciones actual vs. copia de entrega.
2. **¿Había algo salvable en el roto?** Se comparó el inventario de funciones:
   el fichero roto **no tenía ninguna función** que no estuviera en la copia de
   entrega; la entrega tenía 40+ funciones ausentes en el roto (todo el motor
   multipista). No se perdía nada por restaurar.
3. **Copia forense** del roto: `versiones/pre-restauracion_20261011_121612/`.
4. **Restauración** desde la copia de entrega verificada:
   `versiones/v5.4.1_entrega_20261011_090600/js/app.js` → 14.397 líneas,
   `node --check` OK, una sola definición limpia de `MDS.multiplay`.
5. **Servidor local** (puerto 8698) estaba caído (502 Bad Gateway); se levantó
   de nuevo.
6. **Purga en navegador:** service worker desregistrado, cachés y storage
   vaciados, recarga.

---

## Verificación (no supuesta)

| Nivel | Prueba | Resultado |
|---|---|---|
| Fichero | `node --check js/app.js` | ✅ OK, 14.397 líneas |
| Navegador | `MDS`, `multiplay`, `dsp`, `multiplayMotor` | ✅ todos `true`, título correcto |
| Navegador | `menuAudio`, `invertirClip`, `exportarMezclaWav`, `deshacer` | ✅ son funciones |
| Funcional | pestaña multipista + `iniciarSesion` | ✅ sesión con pistas creada |
| Suites | `verificar.py` | ✅ **EXIT 0**, multipista 67/67, funcionamiento 96/96, señal 63/63, DSP 12/12, edición no destructiva 46/46 |

**Pendiente (nivel 6, ya cubierto hoy):** escucha humana de los WAV de prueba
— validada por el usuario el mismo día; ver CHANGELOG v5.4.2.

---

## Backups

```
versiones/pre-restauracion_20261011_121612/js/app.js   (roto, 11.164 líneas, forense)
versiones/v5.4.1_entrega_20261011_090600/js/app.js     (entrega usada para restaurar)
versiones/pre-validacion-audio_20261011_124256/        (estado previo a documentar la validación)
```

---

## Conclusión

La app queda **exactamente** en el estado entregado de v5.4.1 (no se ha
perdido ni cambiado funcionalidad), con el audio validado por escucha humana
(v5.4.2, documentación). No se ha desplegado nada a la Raspberry Pi.

*Informe generado tras la recuperación y validación — 2026-10-11*
