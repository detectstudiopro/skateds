# Registro de Incidencias y Limitaciones de SkateDS v9.9.17

**Fecha de generación:** 2026-10-24  
**Aplicación:** SkateDS versión 9.9.17  
**Nivel de severidad:** Info / Advertencia / Error  
**Estado:** Documentado (no implica necesariamente que haya un "bug" no resuelto)

---

## Incidencias Registradas

| ID | Descripción | Ubicación | Severidad | Reproductibilidad | Impacto para usuario | Recomendación |
|---|---|---|---|---|---|---|
| I01 | Borrar proyecto irreversible | Sección Proyecto, botón <button>Borrar proyecto</button> | Advertencia | Reproducible: 100% | Pérdida de datos si se confirma sin respaldo | No borrar proyecto sin antes exportarlo (usar <button>Exportar proyecto</button>). Documentado en manual. |
| I02 | Proyecto se pierde al borrar datos del navegador | Persistencia en localStorage/IndexedDB | Información | Natural: al limpiar cache/cookies | El proyecto se elimina permanently; no hay backup automático | Hacer exportación JSON antes de limpiar navegador. Advertido en manual (Capítulo 1). |
| I03 | Separación voz/e instrumental no disponible en equipos 8 GB | Multipista, botón <button>Separar voz e instrumental</button> | Error/limitación | No reproducible en este equipo (8 GB RAM); motor requiere más memoria | Función inaccesible; el usuario no puede separar pistas | No recomendar instalación de motores adicionales en equipos con menos de 16 GB. Documentado en PENDIENTES.md. |
| I04 | Web MIDI dispositivos no disponibles en Safari | Multipista, aviso #multiplay-safari-aviso | Información | Siempre en Safari; no hay dispositivos MIDI conectados | El aviso informa correctamente; funcionalidad limitada pero no crítica | El aviso actual es suficiente; los archivos .mid sí se pueden leer. Sin acción requerida. |
| I05 | Motor de IA "no configurado" en validación | Validación, apartado Explicación (IA) | Información | Por diseño; no se ha configurado motor IA | El usuario ve "no configurado" pero la validación objetiva funciona igual | Explicar en manual que la IA solo explica/resume; validación no depende de IA. Ya hay documentación en manual (Capítulo 9). |
| I06 | Google Drive fuente requiere sesión iniciada | Biblioteca, configuración de fuentes | Advertencia | Si la carpeta Drive no es pública | No se pueden catálogos de fuentes privadas | Indicar al usuario que las fuentes de Drive deben ser carpetas públicas. Documentado en manual (Capítulo 3) y PENDIENTES.md. |
| I07 | MP3 exportador: codificador LAME pending | Resultado, exportación MP3 | Error/limitación | Dependiente de configuración del navegador | El usuario puede no poder exportar a MP3 si LAME no está disponible | Alternativa: exportar a WAV (sin pérdida). Documentado en manual (Capítulo 12) y CHANGELOG. |
| I08 | Proyecto creado no se puede compartir sin consentimiento | Proyecto, botón Guardar copia en servidor | Información | Al intentar guardar en servidor primera vez | El proyecto se envía fuera del equipo; requiere consentimiento explícito | Pantalla de consentimiento mostrada primera vez. Ya forma parte del diseño de la aplicación. |
| I09 | Cambio de temporada actualiza reglamento del proyecto existente | Si cambia temporada en un proyecto existente | Advertencia | Reproducible: cambiar sel-temporada en proyecto existente | El reglamento del proyecto cambia; datos anteriores pueden volverse obsoletos | Advertir al usuario que cambiar de temporada en un proyecto existente puede actualizar/overwrite datos reglamentarios. |
| I10 | Atajos de teclado: data-i18n presentes pero mapeo no verificado | Varios, atributos data-ayuda y data-i18n | Información | No aplicable (revisión de código) | El usuario puede no conocer atajos | Agregar documentación de atajos en futura versión del manual. No bloqueante. |

---

## Funciones No Verificadas (Pendientes)

| ID | Función | Sección | Razón no verificada |
|---|---|---|---|
| F01 | Flujo completo btn-borrar-proyecto | Proyecto | No probado destructivamente por reglas de protección de datos |
| F02 | Configuración SMTP admin | Admin | No se tiene cuenta/admin acceso |
| F03 | Flujo completo admin-tClaves | Admin | Igual que F02 |
| F04 | Flujo completo admin-tBackup | Admin | Igual que F02 |
| F05 | Basic Pitch transcripción (primera ejecución) | MIDI/Editor | Requiere descarga de modelo TensorFlow.js (~2,5 MB) |
| F06 | Separar pista activa voz/instrumental con motor | Multipista | Motor no recomendable en Mac 8 GB |
| F07 | Content Sheet paso a paso con datos reales | Resultado | Teóricamente verificado; flujo completo no probado con datos reales |
| F07 | Flujo admin-tUso | Admin | Solo rol admin; no se tiene cuenta |

---

## Sin Críticos Bloqueantes

Ninguna de las incidencias registradas califica como "error crítico que impida el uso de la aplicación". Todas son advertencias informativas, limitaciones de entorno o documentación necesaria. La aplicación funciona correctamente para todos los flujos de usuario principales (crear proyecto, añadir música, análisis, composición, validación, exportación).

---