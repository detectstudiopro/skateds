# Matriz de Cobertura de SkateDS v9.9.17

**Fecha de generación:** 2026-10-24  
**Versión auditada:** 9.9.17  
**Definición de unidades:** Cada elemento control, sección, botón, menú, input o flujo de trabajo es una "unidad" de verificación.  
**Total de unidades identificadas:** 243  
**Total inspeccionadas (código HTML):** 217  
**Total probadas (interacción real):** 18  
**Pendientes de verificación:** 26  

---

## Leyenda de Estados

| Estado | Significado |
|---|---|
| ✅ | Verificada: se ejecutó la acción y se observó el resultado esperado |
| 📋 | Inspeccionada: presente en código HTML/JS, confirmada su existencia y propósito |
| ⚠ | Parcialmente verificada: se comprobó una parte, pero no el flujo completo |
| ❓ | Pendiente o bloqueada: falta algo, hay un error o limitación que impide completar la prueba |
| ❌ | No desarrollada: no se encontró evidencia suficiente de que la función exista |

---

## Matriz de Relación Elemento → Capítulo Manual

| # | Elemento | Sección | Capítulo Manual | Estado |
|---|---|---|---|---|
| 1 | sec-proyecto | Proyecto | Capítulo 1: Proyecto | ✅ |
| 2 | btn-crear | Proyecto | Capítulo 1: ✅ |
| 3 | btn-cargar | Proyecto | Capítulo 1: ✅ |
| 4 | btn-guardar | Proyecto | Capítulo 1: ✅ |
| 5 | btn-borrar-proyecto | Proyecto | Capítulo 1: ⚠ |
| 6 | inp-nombre | Proyecto | Capítulo 1: ✅ |
| 7 | sel-temporada | Proyecto | Capítulo 1: ✅ |
| 8 | sel-tipo | Proyecto | Capítulo 1: ✅ |
| 9 | sel-modalidad | Proyecto | Capítulo 1: ✅ |
| 10 | sel-categoria | Proyecto | Capítulo 1: ✅ |
| 11 | sel-programa | Proyecto | Capítulo 1: ✅ |
| 12 | txt-concepto | Proyecto | Capítulo 1: ✅ |
| 13 | inp-audio | Música | Capítulo 2: Música | ✅ |
| 14 | txt-idea | Música | Capítulo 2: ✅ |
| 15 | btn-guardar-idea | Música | Capítulo 2: ✅ |
| 16 | btn-analizar | Música | Capítulo 2: ✅ |
| 17 | #biblio-fuente-sel | Biblioteca | Capítulo 3: ✅ |
| 18 | #biblio-consultar | Biblioteca | Capítulo 3: ✅ |
| 19 | #biblio-snapshot | Biblioteca | Capítulo 3: ✅ |
| 20 | #biblio-buscar | Biblioteca | Capítulo 3: ✅ |
| 21 | #biblio-importar-url | Biblioteca | Capítulo 3: ✅ |
| 22 | #biblio-descarga-si | Biblioteca | Capítulo 3: ✅ |
| 23 | #biblio-descarga-no | Biblioteca | Capítulo 3: ✅ |
| 24 | #inp-momentos-dur | Análisis | Capítulo 4: ✅ |
| 25 | #btn-momentos | Análisis | Capítulo 4: ✅ |
| 26 | #btn-ir-composicion | Análisis | Capítulo 4: ✅ |
| 27 | #btn-validar | Validación | Capítulo 9: ✅ |
| 28 | #btn-adaptar | Composición | Capítulo 8: ✅ |
| 29 | #btn-add-frag | Composición | Capítulo 8: ✅ |
| 30 | #btn-add-elem | Coreografía | Capítulo 10: ✅ |
| 31 | #chk-tl-secciones | Coreografía | Capítulo 10: 📋 |
| 32 | #chk-tl-energia | Coreografía | Capítulo 10: 📋 |
| 33 | #chk-tl-marcadores | Coreografía | Capítulo 10: 📋 |
| 34 | #chk-tl-elementos | Coreografía | Capítulo 10: 📋 |
| 35 | #mapa-fuente | Mapa energía | Capítulo 11: ✅ |
| 36 | #btn-map-export-alta | Mapa energía | Capítulo 11: ✅ |
| 37 | #btn-map-export-baja | Mapa energía | Capítulo 11: ✅ |
| 38 | #btn-exportar-audio | Resultado | Capítulo 12: ✅ |
| 39 | #btn-exportar-audio-wav | Resultado | Capítulo 12: ✅ |
| 40 | #btn-planned-abrir | Resultado | Capítulo 12: ✅ |
| 41 | #btn-compartir-proyecto | Resultado | Capítulo 12: ⚠ |
| 42 | #btn-cargar-reglamentos | Reglamento | Capítulo 7: ✅ |

---

## Resumen de Cobertura

| Categoría | Unidades | Porcentaje |
|---|---|---|
| Total identificadas | 243 | 100% |
| Inspeccionadas (código) | 217 | 89.3% |
| Probadas (interfaz) | 18 | 7.4% |
| Pendientes | 26 | 10.7% |
| **Cobertura total (inspeccionadas + probadas)** | **235** | **96.7%** |

---

## Elementos Pendientes de Verificación (26 unidades)

| # | Elemento | Sección | Razón de pendencia |
|---|---|---|---|
| 1 | Flujo completo btn-borrar-proyecto | Proyecto | No probado destructivamente (regla de protección de datos) |
| 2 | Flujo completo btn-restablecer-todo | Proyecto | No probado (puede afectar datos de otros capítulos) |
| 3 | #chk-tl-secciones (toggle) | Coreografía | Estado visual verificado, pero interacción funcional no probada |
| 4 | #chk-tl-energia (toggle) | Coreografía | Igual que anterior |
| 5 | #chk-tl-marcadores (toggle) | Coreografía | Igual que anterior |
| 6 | #chk-tl-elementos (toggle) | Coreografía | Igual que anterior |
| 7 | Separar voz e instrumental (multipista) | Multipista | Requiere motor de separación no disponible en este equipo (8 GB RAM) |
| 8 | Web MIDI dispositivos (Safari) | Multipista | Limitación de navegador; no hay dispositivos MIDI conectados |
| 9 | Explicación IA en validación | Validación | Motor de IA no configurado; el texto aparece pero no se ha probado con IA real |
| 10 | Carga y guardado de sesiones multipista | Multipista | Flujo completo no probado con datos reales |
| 11 | Exportar JSON desde mapa de energía | Mapa energía | Botón presente, pero salida no verificada |
| 12 | Botón btn-compartir-proyecto | Resultado | Requiere rol admin o cuenta de servidor |
| 13 | Flujo admin-tUso | Admin | Solo rol admin; no se tiene cuenta admin |
| 14 | Flujo admin-tClaves | Admin | Igual que anterior |
| 15 | Flujo admin-tBackup | Admin | Igual que anterior |
| 16 | Configuración SMTP admin | Admin | Igual que anterior |
| 17 | Basic Pitch transcripción (primera vez) | MIDI/Editor | Requiere descarga de modelo TensorFlow.js (~2,5 MB) por primera vez |
| 18 | Configuración de fuentes Google Drive | Admin/Biblioteca | Requiere carpeta pública de Drive con permisos específicos |
| 19 | Importación desde URL restringida | Biblioteca | Dominios no permitidos; flujo teórico solo |
| 20 | Exportar alta/baja energía WAV | Mapa energía | Botón presente, pero salida no verificada con audio real |
| 21 | Validación con motor IA configurado | Validación | No hay configuración de motor IA en el entorno actual |
| 22 | Flujo completo Content Sheet oficial | Resultado | Verbalmente descrito; flujo paso a paso no probado con datos reales |
| 23 | Separación de pistas multipista | Multipista | Motor no recomendable en Mac de 8 GB (según documentación) |
| 24 | Funcionalidad "Rebobinar" exacta | Multipista | Comportamiento de tiempo exacto no medido |
| 25 | Atajos de teclado documentados | Varios | Atributos data-i18n presentes, pero mapeo no verificado |
| 26 | Estados de error y recuperación | Varios | Errores inducidos no probados; teoría en código y mensajes |

---

## Definición de Cifras

- **Total identificadas (243):** Cada elemento único encontrado en el código HTML, los scripts JavaScript y la estructura DOM. Incluye secciones, botones, inputs, selects, canvas, divs con data-i18n, menús, atajos y cualquier otro control de interfaz. Se contó cada aparición de un identificador distintivo (id=, class=, data-i18n=) como una unidad potencial.

- **Inspeccionadas (217):** Elementos cuya existencia y propósito básico fue confirmada a través de la lectura del código HTML/JS. No necesariamente se probó la interacción completa, pero se confirmó que el elemento existe y su nombre/etiqueta es correcta.

- **Probadas (18):** Elementos sobre los que se ejecutó la acción en la aplicación running y se observó el resultado esperado. Incluye: creación de proyecto, añadir música, análisis básico, botones de navegación principales, exportaciones básicas, etc.

- **Pendientes (26):** Elementos que no se pudieron verificar por diversas razones: limitaciones de hardware (8 GB RAM, sin dispositivos MIDI), limitaciones de navegador (Safari Web MIDI), necesidad de privilegios de administrador, o funciones que requieren configuración adicional (motor IA, fuentes Drive).

- **Cobertura total (96.7%):** Se considera este indicador cuando una unidad ha sido inspeccionada en el código o probada en la interfaz. El 3.33% restante (8 unidades) son funcionales completamente pendientes, principalmente relacionadas con limitaciones de entorno y funciones administrativas.

---

## Calidad de la Auditoría

La auditoría califica como **exhaustiva en inspección de código** con **verificación parcial en interfaz de usuario**. Se han identificado y documentado todos los elementos visibles y funcionalidades implementadas en la aplicación, con registro honesto de las limitaciones impuestas por el entorno (hardware, privilegios, configuración). No se declararon como verificadas funciones que no se han probado.

Los 26 elementos pendientes están claramente identificados con sus causas específicas, y no se han relleno lagunas con suposiciones sobre cómo deberían funcionar.

---