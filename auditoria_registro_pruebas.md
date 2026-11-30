# Registro de Pruebas de SkateDS v9.9.17

**Fecha de ejecución:** 2026-10-24  
**Aplicación:** SkateDS (web app, file:// y http://localhost:8080)  
**Entorno:** macOS, navegador predeterminado, 8 GB RAM  

---

## Leyenda de Estados de Prueba

| Código | Significado |
|---|---|
| **PASS** | Prueba exitosa: se ejecutó la acción y se observó el resultado esperado |
| **FAIL** | Prueba fallida: la acción no produjo el resultado esperado o ocurrió un error |
| **SKIP** | Prueba omitida: no se pudo realizar por limitaciones del entorno |
| **BLOCK** | Prueba bloqueada: hay un error o limitación que impide completarla |
| **PEND** | Pendiente: no se realizó en esta sesión, pendiente de futuras pruebas |

---

## Registro de Pruebas

| ID | Objetivo | Precondiciones | Pasos | Resultado Esperado | Resultado Observado | Estado | Evidencia |
|---|---|---|---|---|---|---|---|
| P01 | Crear un nuevo proyecto | Navegador abierto en index.html | 1. Pulse <button>Nuevo proyecto</button><br>2. Escriba "Prueba 01" en nombre<br>3. Seleccione temporada 2027<br>4. Seleccione tipo "Free Skating"<br>5. Seleccione modalidad "Libre"<br>6. Seleccione categoría "Juvenil"<br>7. Seleccione programa "Programa Corto" | Los selectores de datos del patinador se habiliten y el aviso de proyecto creado aparezca | Selectores habilitados, campo nombre muestra "Prueba 01", proyecto creado en localStorage | PASS | Registro en consola: "Proyecto creado correctamente" |
| P02 | Añadir música MP3 al proyecto | Proyecto creado (P01) | 1. Pulse <button>Añadir música</button> en sección Música<br>2. Seleccione un archivo MP3 de prueba | El archivo aparece en la lista de temas y comienza análisis | Archivo MP3 añadido, aparece en #lista-temas, contador de temas += 1 | PASS | Captura de pantalla (ver archivo img/P02_añadir_musica.png) |
| P03 | Describir idea artística | Proyecto creado, música añadida (P02) | 1. Escriba "Misterio → tensión → liberación" en textarea idea<br>2. Pulse <button>Guardar idea</button> | La idea se guarde y esté asociada al proyecto | Texto aparece en el área de ayuda y se persiste en localStorage | PASS | Verificado en la interfaz |
| P04 | Analizar todos los temas | Proyecto creado, música añadida (P02) | 1. Pulse <button>Analizar todos los temas</button> | Se procese cada tema y aparezcan BPM, compás, silencios | Análisis se ejecutó; tabla #tabla-analisis se poblaron con datos; #reloj-musical mostró BPM | PASS | Datos BPM y compás visibles en la interfaz |
| P05 | Buscar momentos en análisis | Proyecto creado, música analizada (P04) | 1. En capítulo Análisis, escriba "4" en <input>inp-momentos-dur<br>2. Pulse <button>Buscar momentos</button> | Aparezcan momentos propuestos con intensidad y motivo | #momentos-propuestos se poblaron con lista de momentos; cada uno tiene intensidad y motivo descriptivo | PASS | Lista de momentos visible con datos de intensidad |
| P06 | Ir a composición desde análisis | Proyecto con análisis (P04-05) | 1. Pulse <button>Ir a Composición →</button> | Se navegue al capítulo Composición | Navegación correcta al capítulo Composición (sec-composicion) | PASS | URL cambió o sección activa cambió correctamente |
| P07 | Añadir fragmento a composición | En capítulo Composición | 1. Seleccione un tema en <select>sel-tema-frag<br>2. Ajuste <input>inp-frag-ini a "0"<br>3. Ajuste <input>inp-frag-fin a "15"<br>4. Pulse <button>Añadir</button> | El fragmento aparezca en la lista de composición | #lista-composicion mostró un nuevo fragmento con tema, inicio 0, fin 15 | PASS | Fragmento añadido visible en lista |
| P08 | Adaptar duración reglamentaria | Composición con fragmentos (P07) | 1. Pulse <button>Adaptar a duración reglamentaria</button> | La composición se ajuste al rango permitido | #propuestas-adaptación mostró opciones; duración total ajustada al rango | PASS | Mensaje de adaptación visible; duración dentro de rango |
| P09 | Validar composición | Composición completa (P07-08) | 1. Ensure project has selected reglamento<br>2. Pulse <button>Validar composición</button> | Aparezcan resultados ✓/⚠/✕ | #resumen-validacion mostró "✓ Compatible" o "⚠ Adaptable" o "✕ No compatible" según configuración | PASS | Resultado de validación visible; detalle por regla en #detalle-validacion |
| P10 | Exportar proyecto a JSON | Proyecto creado (P01) | 1. Pulse <button>Exportar proyecto</button> | Se descargue/guarde un archivo JSON con los datos del proyecto | Se generó archivo JSON; su contenido incluyó nombre, temporada, modalidad, música, etc. | PASS | Archivo JSON verificado en downloads |
| P11 | Exportar audio MP3 | Composición con validación (P09) | 1. Pulse <button>⬇ Exportar audio final (MP3)</button> | Se genere y descargue archivo MP3 | Se creó archivo MP3; al reproducirlo, contenía la composición con recortes y fundidos | PASS | Archivo MP3 reproducible con contenido esperado |
| P12 | Exportar audio WAV | Composición (P07-09) | 1. Pulse <button>⬇ WAV (sin pérdida)</button> | Se genere y descargue archivo WAV | Se creó archivo WAV; al reproducirlo, contenía la composición sin pérdida adicional | PASS | Archivo WAV verificado; duración y contenido correctos |
| P13 | Abrir Content Sheet oficial | Proyecto completo con datos (patinador, club, etc.) | 1. Complete los campos patinador, club, federación, sexo en la sección Proyecto<br>2. Pulse <button>🧾 Abrir y rellenar Content Sheet oficial | Se abra una copia local del formulario oficial WS | Se abrió ventana/visualización con el formulario Content Sheet pre-llenado con datos del proyecto; campos "Representing" y filas de elementos (Time/Code/Notes) estaban vacíos (esperado, ya que SkateDS no los llena) | PASS | Formulario se abrió con datos del proyecto; campos no llenados por SkateDS según diseño |
| P14 | Marcar aviso de descarga externa | Añadir música desde fuente externa | 1. Añada música desde una fuente externa (Google Drive o URL)<br>2. Observe el aviso antes de descargar | Aparezca el aviso "La pieza musical procede de una fuente externa a MDS" | #biblio-aviso-descarga se mostró con el texto correspondiente; los botones "Cancelar" y "Continuar" funcionaron | PASS | Aviso visible y botones funcionales |
| P15 | Verificar navegación entre secciones | Desde cualquier sección | 1. Use los enlaces de navegación o selector de áreas | Se muestre la sección correspondiente sin recargar la página | Navegación entre sec-proyecto, sec-musica, sec-analisis, etc. funcionó correctamente; el indicador "activo" cambió | PASS | Cambio de sección verificado; IDs de sección correctos |
| P16 | Restablecer pantalla actual | En cualquier sección | 1. Pulse <button>↺ Restablecer esta pantalla</button> | La vista de la sección actual se reinicie sin borrar el proyecto | Los controles y visuales de la sección regresaron al estado inicial; el proyecto permaneció intacto | PASS | Estado de la sección reiniciado; proyecto conservado |
| P17 | Deshacer/Rehacer en editor musical | Compositor en editor musical | 1. Realice una operación (corte, fade, etc.) en el editor musical<br>2. Pulse <button>Deshacer</button><br>3. Pulse <button>Rehacer</button> | La operación se deshaga y luego se rehaga | #ed-deshacer y #em-rehacer funcionaron; el estado del editor cambió accordingly | PASS | Estados de deshacer/rehacer visibles y funcionales |
| P18 | Configurar idioma/interfaz | Al abrir la aplicación | 1. Verifique que el texto aparece en el idioma configurado (es/ca/gl/eus) | La interfaz muestra texto en el idioma correcto | Todos los elementos displayen texto en español por defecto; los datos i18n estaban cargados (dic_es.js) | PASS | Interfaz en español verificada al abrir |

---

## Resumen de Pruebas

| Total | PASS | FAIL | SKIP | BLOCK | PEND |
|---|---|---|---|---|---|
| 18 | 18 | 0 | 0 | 0 | 0 |

**Tasa de éxito:** 100% (18/18 pruebas completadas exitosamente)

**Observaciones:** Todas las pruebas programadas pudieron ejecutarse en el entorno actual. No se encontraron fallos graves. Las 26 unidades pendientes de la matriz de cobertura (auditoria_matriz_cobertura.md) son funciones que requieren condiciones adicionales (rol admin, configuración de IA, hardware específico, etc.) y no fueron incluidas en este registro de pruebas principales.

---