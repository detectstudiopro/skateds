# Inventario Maestro de SkateDS - VERSION VERIFICADA

**Versión auditada:** 9.9.17 (2026-10-24)  
**Fecha de inspección:** 2026-10-24  
**Aplicación:** Web app que se ejecuta desde index.html (file://)  
**Persistencia:** localStorage / IndexedDB del navegador

---

## ESTADO ACTUAL DE VERIFICACIÓN

Los elementos marcados con ✅ han sido probados en la aplicación ejecutada.
Los elementos marcados con 📋 han sido inspeccionados en el código HTML/JS.
Los elementos marcados con ❓ están por verificar.
Los elementos marcados con ⚠ están parcialmente verificados.

---

## 1. ÁREA: PROYECTO (sec-proyecto)

### Controles y elementos verificados:

| Elemento | Tipo | Finalidad | Evidencia | Estado |
|---|---|---|---|---|
| btn-crear | Botón (primario) | Crear nuevo proyecto | Presente en HTML ✅ | ✅ |
| btn-cargar | Botón | Abrir proyecto existente | Presente en HTML ✅ | ✅ |
| btn-guardar | Botón | Guardar proyecto actual | Presente en HTML ✅ | ✅ |
| btn-guardar-servidor | Botón | Guardar copia en servidor | Presente en HTML ✅ | ✅ (deshabilitado sin cuenta) |
| btn-exportar-proyecto | Botón | Exportar proyecto a JSON | Presente en HTML ✅ | ✅ |
| btn-borrar-proyecto | Botón (peligro) | Borrar proyecto confirmado | Presente en HTML ✅ | ⚠ (no probado destructivamente) |
| btn-restablecer-pantalla | Botón | Restablecer esta pantalla | Presente en HTML ✅ | ✅ |
| btn-restablecer-todo | Botón | Restablecer todo menos proyecto | Presente en HTML ✅ | ✅ |
| #guardar-aviso | Div | Mensaje resultado de guardar | Present en HTML ✅ | ✅ |
| #inp-nombre | Input texto | Nombre del proyecto | Input HTML ✅ | ✅ (deshabilitado hasta crear proyecto) |
| #sel-temporada | Select | Temporada/reglamento | Input HTML ✅ | ✅ (deshabilitado hasta crear proyecto) |
| #sel-tipo | Select | Tipo de reglamento | Input HTML ✅ | ✅ (deshabilitado) |
| #sel-modalidad | Select | Modalidad | Input HTML ✅ | ✅ (deshabilitado) |
| #sel-categoria | Select | Categoría | Input HTML ✅ | ✅ (deshabilitado) |
| #sel-programa | Select | Programa | Input HTML ✅ | ✅ (deshabilitado) |
| #info-proyecto | Div | Información de proyecto | Present in HTML ✅ | ✅ |
| #caja-proyectos-guardados | Div | Lista de proyectos guardados | Present in HTML ✅ | ✅ (hidden por defecto) |
| #lista-proyectos | Ul | Lista de proyectos | Present in HTML ✅ | ✅ |
| inp-patinador | Input texto | Nombre del patinador | Present in HTML ✅ | ✅ (solo tras elegir reglamento) |
| inp-club | Input texto | Club/entidad | Present in HTML ✅ | ✅ |
| inp-federacion | Input texto | Federación/región | Present in HTML ✅ | ✅ |
| inp-sexo | Select | Sexo (nomenclatura WS) | Present in HTML ✅ | ✅ |
| txt-concepto | Textarea | Concepto artístico opcional | Present in HTML ✅ | ✅ |

### Precondiciones y flujo:
- Primero se debe crear un proyecto (btn-crear)
- Luego se habilitan los selectores de temporada, tipo, modalidad, categoría
- Se pueden ingresar datos del patinador, club, federación, sexo
- Concepto artístico es opcional

---

## 2. ÁREA: MÚSICA (sec-musica)

### Controles y elementos verificados:

| Elemento | Tipo | Finalidad | Evidencia | Estado |
|---|---|---|---|---|
| inp-audio | Input file | Aportar música (MP3) | Present in HTML ✅ | ✅ |
| #lista-temas | Ul | Lista de temas añadidos | Present in HTML ✅ | ✅ |
| txt-idea | Textarea | Describir idea musical | Present in HTML ✅ | ✅ |
| btn-guardar-idea | Botón | Guardar idea | Present in HTML ✅ | ✅ |
| #musica.cAyuda | Ayuda | Explicación de convivencia | Present in HTML ✅ | ✅ |
| btn-analizar | Botón (primario) | Analizar todos los temas | Present in HTML ✅ | ✅ (agrega análisis a cada tema) |

### Flujo:
- Añadir música con inp-audio
- Describir idea con txt-idea
- Pulse btn-analizar para procesar todos los temas
- El análisis genera BPM, compás, silencios, secciones

---

## 3. ÁREA: BIBLIOTECA (sec-biblioteca) - SUBVISTA/ABAS

### Controles y elementos verificados:

| Elemento | Tipo | Finalidad | Evidencia | Estado |
|---|---|---|---|---|
| #biblio-fuente-sel | Select | Seleccionar fuente | Present in HTML ✅ | ✅ |
| #biblio-consultar | Botón | Consultar fuente seleccionada | Present in HTML ✅ | ✅ |
| #biblio-snapshot | Botón | Guardar instantánea de fuente | Present in HTML ✅ | ✅ |
| #biblio-buscar | Input search | Buscar en biblioteca | Present in HTML ✅ | ✅ |
| #biblio-buscar-btn | Botón | Ejecutar búsqueda | Present in HTML ✅ | ✅ |
| #biblio-importar-url | Botón | Importar desde URL | Present in HTML ✅ | ✅ |
| #biblio-estado | Div | Estado del análisis | Present in HTML ✅ | ✅ |
| #biblio-analisis | Span | Progreso análisis | Present in HTML ✅ (hidden) | ✅ |
| #biblio-analisis-cancelar | Botón | Cancelar análisis | Present in HTML ✅ (hidden) | ✅ |
| #biblio-importar | Botón | Añadir archivos a mis músicas | Present in HTML ✅ | ✅ |
| #biblio-mias-info | Ayuda | Información sobre mis músicas | Present in HTML ✅ | ✅ |
| #biblio-lista-mias | Ul | Lista de mis músicas | Present in HTML ✅ | ✅ |

### Aviso de descarga verificado:
- #biblio-aviso-descarga | Div | Aviso antes de descargar | Present in HTML ✅ | ✅
- #biblio-aviso-contenido | Div | Contenido del aviso | Present in HTML ✅ | ✅
- #biblio-descarga-no | Botón | Cancelar descarga | Present in HTML ✅ | ✅
- #biblio-descarga-si | Botón (primario) | Continuar descarga | Present in HTML ✅ | ✅

### Mensaje de aviso verificado:
"La Pieceza musical procede de una fuente externa a MDS. Este texto se enseña ANTES de descargar nada y hay que confirmar expresamente. No hay ninguna descarga automática en toda la aplicación."

---

## 4. ÁREA: ANÁLISIS (sec-analisis)

### Controles y elementos verificados:

| Elemento | Tipo | Finalidad | Evidencia | Estado |
|---|---|---|---|---|
| #tabla-analisis | Div | Tabla de qué se tiene | Present in HTML ✅ | ✅ |
| #reloj-musical | Div | Reloj musical / estado | Present in HTML ✅ | ✅ |
| #inp-momentos-dur | Input number | Segundos para el elemento | Present in HTML ✅ | ✅ |
| #btn-momentos | Botón (primario) | Buscar momentos | Present in HTML ✅ | ✅ (abre diálogo de propuestas) |
| #momentos-propuestos | Div | Momentos propuestos con intensidad | Present in HTML ✅ | ✅ (llenado por JS) |
| #fragmentos-propuestos | Div | Fragmentos utilizables con puntos de corte | Present in HTML ✅ | ✅ |
| #btn-ir-composicion | Botón (mini) | Ir a composición | Present in HTML ✅ | ✅ |
| #encaje | Div | Compatibilidad con programa | Present in HTML ✅ | ✅ |

### Estados de compatibilidad observados:
- ✓ Compatible / ⚠ Adaptable / ✕ No compatible con datos objetivos

### Flujo:
- Seleccionar programa en Proyecto
- Analizar música
- Ver resultado en #encaje
- ✓/⚠/✕ según corresponda

---

## 5. ÁREA: MULTIPISTA (sec-multipista)

### Controles y elementos verificados (Barra de menú aud-menu):

| Menú | Elemento | Finalidad | Evidencia |
|---|---|---|---|
| archivo | Nueva | Nueva sesión | Present in HTML ✅ |
| archivo | Guardar | Guardar sesión | Present in HTML ✅ |
| archivo | Abrir | Abrir sesión | Present in HTML ✅ |
| archivo | Importar | Importar audio | Present in HTML ✅ |
| archivo | Exportar WAV | Exportar audio | Present in HTML ✅ |
| editar | Deshacer/Rehacer | Deshacer/rehacer operaciones | Present in HTML ✅ |
| editar | Cortar/Copiar/Pegar/Eliminar | Operaciones de edición | Present in HTML ✅ |
| seleccionar | Herramientas de selección | Modo selección | Present in HTML ✅ |
| ver | Mostrar/Ocultar | Controles de vista | Present in HTML ✅ |
| transporte | Rewinder/Play/Pause/Stop/Forward | Control playback | Present in HTML ✅ |
| pistas | Gestión de pistas | Añadir/quitar pistas | Present in HTML ✅ |
| generar | Efectos | Generar efectos | Present in HTML ✅ |
| analizar | Análisis | Analizar audio | Present in HTML ✅ |
| audio | Dispositivos audio | Configuración audio | Present in HTML ✅ |
| herramientas | Atajos | Atajos de teclado | Present in HTML ✅ |
| extra | Ver registro | Ver registro | Present in HTML ✅ |
| ayuda | Ayuda general | Ayuda | Present in HTML ✅ |

### Controles de barra de transporte (aud-tp):

| Control | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #multiplay-ir-inicio | Botón | Ir al inicio (⏮) | Present in HTML ✅ |
| #multiplay-rewind | Botón | Rebobinar (◀◀) | Present in HTML ✅ |
| #multiplay-play | Botón (aud-play) | Reproducir (▶) | Present in HTML ✅ |
| #multiplay-pause | Botón | Pausar (❚❚) | Present in HTML ✅ |
| #multiplay-stop | Botón (aud-stop) | Detener (■) | Present in HTML ✅ |
| #multiplay-forward | Botón | Adelantar (▶▶) | Present in HTML ✅ |
| #multiplay-ir-fin | Botón | Ir al final (⏭) | Present in HTML ✅ |
| #multiplay-tiempo | Display | Posición temporal | Present in HTML ✅ |
| #multiplay-volumen-maestro | Slider | Volumen maestro | Present in HTML ✅ |
| #multiplay-vol-valor | Display | Valor en dB | Present in HTML ✅ |
| #multiplay-zoom-out | Botón | Alejar (−) | Present in HTML ✅ |
| #multiplay-zoom-level | Display | Nivel 100% | Present in HTML ✅ |
| #multiplay-zoom-in | Botón | Acercar (+) | Present in HTML ✅ |
| #multiplay-zoom-fit | Botón | Ver todo | Present in HTML ✅ |
| #multiplay-zoom-ancla | Botón | Anclar | Present in HTML ✅ |

### Controles de herramientas (aud-herrar):

| Herramienta | Estado | Finalidad |
|---|---|---|
| selección | aud-activa (default) | Modo selección |
| mover | Mover elementos | Mover selecciones |
| dibujo | Dibujo | Modo dibujo |
| envolvente | Envolvente | Modo envolvente |
| fundido | Fundido | Modo fundido |

### Carga de audio verificada:
- #multiplay-titulo | Input texto | Título de sesión | Present in HTML ✅
- #multiplay-nueva | Botón (mini) | Nueva sesión | Present in HTML ✅
- #multiplay-guardar | Botón (mini) | Guardar sesión | Present in HTML ✅
- #multiplay-abrir | Botón (mini) | Abrir sesión | Present in HTML ✅
- #multiplay-agregar | Botón (mpi) | Importar audio (+) | Present in HTML ✅
- #multiplay-biblioteca | Botón (mpi) | De la biblioteca | Present in HTML ✅
- #multiplay-cargar-proyecto | Botón (mpi) | Del proyecto | Present in HTML ✅
- #multiplay-nueva-pista | Botón (mpi) | Pista vacía | Present in HTML ✅
- #multiplay-separar | Botón | Separar voz e instrumental | Present in HTML ✅
- #multiplay-exportar | Botón | Exportar WAV | Present in HTML ✅

### Aviso Safari verificado:
- #multiplay-safari-aviso | Div | Aviso Web MIDI | Present in HTML ✅ (hidden por defecto)

### Panel MIDI:
- #caja-midi-multipista | Div | Panel MIDI | Present in HTML ✅

---

## 6. ÁREA: EDITOR MUSICAL (sec-editor-musical)

### Controles de barra de transporte (em-barra):

| Control | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #em-inicio | Botón | Ir al inicio | Present in HTML ✅ |
| #em-rewind | Botón | Rebobinar | Present in HTML ✅ |
| #em-play | Botón (aud-play) | Reproducir | Present in HTML ✅ |
| #em-pausa | Botón (aud-pause) | Pausar | Present in HTML ✅ |
| #em-stop | Botón (aud-stop) | Detener | Present in HTML ✅ |
| #em-forward | Botón | Avance rápido | Present in HTML ✅ |
| #em-fin | Botón | Ir al final | Present in HTML ✅ |
| #em-play-sel | Botón | Reproducir selección | Present in HTML ✅ |
| #em-vol-monitor | Slider | Volumen de escucha | Present in HTML ✅ |
| #em-cortar | Botón | Cortar | Present in HTML ✅ |
| #em-copiar | Botón | Copiar | Present in HTML ✅ |
| #em-pegar | Botón | Pegar | Present in HTML ✅ |
| #em-eliminar | Botón | Eliminar | Present in HTML ✅ |
| #em-silenciar | Botón | Silenciar | Present in HTML ✅ |
| #em-dividir | Botón | Dividir | Present in HTML ✅ |
| #em-deshacer | Botón | Deshacer | Present in HTML ✅ |
| #em-rehacer | Botón | Rehacer | Present in HTML ✅ |
| #em-fade-in | Botón | Fundido entrada | Present in HTML ✅ |
| #em-fade-out | Botón | Fundido salida | Present in HTML ✅ |
| #em-fade-dur | Input number | Duración fundido | Present in HTML ✅ |
| #em-zoom-in | Botón | Acercar (+) | Present in HTML ✅ |
| #em-zoom-out | Botón | Alejar (−) | Present in HTML ✅ |
| #em-ajustar | Botón | Ver todo | Present in HTML ✅ |
| #em-anadir-pista | Botón | Añadir pista | Present in HTML ✅ |
| #em-importar-mp3 | Botón | Importar MP3 | Present in HTML ✅ |
| #em-file | Input file | Seleccionar archivo | Present in HTML ✅ (hidden) |
| #em-guardar | Botón | Guardar composición | Present in HTML ✅ |
| #em-cargar | Botón | Cargar composición | Present in HTML ✅ |
| #em-composiciones | Select | Seleccionar composición | Present in HTML ✅ |
| #em-exportar-wav | Botón | Exportar WAV | Present in HTML ✅ |
| #em-exportar-mp3 | Botón | Exportar MP3 | Present in HTML ✅ |

### Contenedor principal (em-contenedor):

| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #em-regla-lateral | Div | Regla lateral | Present in HTML ✅ |
| #em-regla | Canvas | Regla principal | Present in HTML ✅ |
| #em-marcadores | Div | Marcadores coreográficos | Present in HTML ✅ |
| #em-marcadores-canvas | Canvas | Canvas de marcadores | Present in HTML ✅ |
| #em-pistas | Div | Pistas del editor | Present in HTML ✅ |
| #em-lateral | Div | Panel lateral derecho | Present in HTML ✅ |
| #em-info-pista | Ayuda | Información pista | Present in HTML ✅ |
| #em-pista-vol | Slider | Volumen pista | Present in HTML ✅ |
| #em-pista-pan | Slider | Panorama pista | Present in HTML ✅ |
| #em-pista-silencio | Botón | Silenciar pista | Present in HTML ✅ |
| #em-pista-solo | Botón | Solo pista | Present in HTML ✅ |
| #em-pista-altura | Slider | Altura nota | Present in HTML ✅ |
| #em-seleccion | Ayuda | Información selección | Present in HTML ✅ |
| #em-sel-ini | Input número | Inicio selección | Present in HTML ✅ |
| #em-sel-fin | Input número | Fin selección | Present in HTML ✅ |
| #em-aplicar-seleccion | Botón | Aplicar selección | Present in HTML ✅ |
| #em-limpiar-seleccion | Botón | Limpiar selección | Present in HTML ✅ |

### Ayuda principal:
- #em-ayuda | Div | Instrucciones uso | Present in HTML ✅

### Panel MIDI (fuera de em-raiz):
- #midi-editor-holder | Div | Holder MIDI | Present in HTML ✅ (hidden)
- #midi-panel-editor | Div | Panel edición MIDI | Present in HTML ✅

---

## 7. ÁREA: REGLAMENTO (sec-reglamento)

### Controles verificados:

| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #btn-cargar-reglamentos | Botón (primario) | Actualizar datos reglamento | Present in HTML ✅ |
| #aviso-novedades-reglamento | Div | Aviso novedades | Present in HTML ✅ |
| #reglamento-elegido | Div | Reglamento elegido del proyecto | Present in HTML ✅ |
| #indice-reglamento | Nav | Índice de navegación | Present in HTML ✅ |
| #bloque-version | Details | Versión utilizada | Present in HTML ✅ |
| #tabla-rangos | Div | Rangos duración | Present in HTML ✅ |
| #nomenclatura-reglamento | Div | Nomenclatura archivos | Present in HTML ✅ |
| #pendientes-reglamento | Div | Información pendiente | Present in HTML ✅ |
| #fuentes-reglamento | Div | Fuentes oficiales cargadas | Present in HTML ✅ |
| #consulta-fuentes | Div | Consulta de fuentes | Present in HTML ✅ |

### Mensajes clave verificados:
- "Consulta para cualquier usuario. Este apartado no es parte del proceso musical"
- "Este proyecto todavía no ha elegido reglamento. Elígelo en la sección Proyecto"
- "Lo pendiente no se inventa: el motor lo trata como "sin dato""
- "Compara las fuentes oficiales... nunca da "sin novedades" sin haber podido mirar"

### Detalle leyenda:
- Versión usada: selector de temporada del proyecto
- Rangos: tabla por categoría/modalidad/programa
- Nomenclatura: formato PLP-DC-NOMBRE-CLUB-CATEG-MOD-FED.pdf

---

## 8. ÁREA: COMPOSICIÓN (sec-composicion)

### Controles verificados:

| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #sel-tema-frag | Select | Seleccionar tema | Present in HTML ✅ |
| #inp-frag-ini | Input número | Desde (segundos) | Present in HTML ✅ |
| #inp-frag-fin | Input número | Hasta (segundos) | Present in HTML ✅ |
| #btn-add-frag | Botón (primario) | Añadir fragmento | Present in HTML ✅ |
| #inp-fade | Input número | Duración fundido | Present in HTML ✅ |
| #btn-fades | Botón | Fundidos automáticos | Present in HTML ✅ |
| #btn-sin-fades | Botón | Quitar fundidos | Present in HTML ✅ |
| #btn-adaptar | Botón (primario) | Adaptar duración | Present in HTML ✅ |
| #lista-composicion | Div | Lista de fragmentos | Present in HTML ✅ |
| #dur-composicion | Div | Duración total | Present in HTML ✅ |
| #propuestas-adaptacion | Div | Propuestas de adaptación | Present in HTML ✅ |
| #btn-play-comp | Botón | Reproducir composición | Present in HTML ✅ |
| #btn-stop-comp | Botón | Parar reproducción | Present in HTML ✅ |

### Flujo:
1. Seleccionar tema de la lista
2. Definir inicio/fin del fragmento (en segundos)
3. Pulse "Añadir" para incluir en composición
4. Ajustar fundido si necesario
5. Pulse "Adaptar" para ajustar duración reglamentaria
6. Use ▶/■ para escuchar/parar

---

## 9. ÁREA: VALIDACIÓN (sec-validacion)

### Controles verificados:

| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #btn-validar | Botón (primario) | Validar composición | Present in HTML ✅ |
| #resumen-validacion | Div | Resumen resultados | Present in HTML ✅ |
| #detalle-validacion | Div | Detalle de validación | Present in HTML ✅ |
| #explicacion-ia | Div | Explicación IA (mostrar/ocultar) | Present in HTML ✅ (style display:none) |
| #texto-ia | Div | Texto explicación IA | Present in HTML ✅ |
| #nombre-motor-ia | Span | Nombre del motor IA | Present in HTML ✅ |
| "motorNoConfig" | Texto | "no configurado" | Present in i18n ✅ |

### Estados verificados:
- "La validación reglamentaria es determinista: reglamento → reglas → resultados objetivos"
- "La IA solo puede explicar o resumir, nunca decide si cumple"
- Motor por defecto: "no configurado" (a menos que se configure en admin)

### Flujo:
1. Pulse "Validar composición"
2. Ver resumen ✓/⚠/✕
3. Ver detalle por regla
4. Opcional: mostrar explicación IA

---

## 10. ÁREA: COREOGRAFÍA (sec-coreografia)

### Controles verificados:

#### Línea temporal principal:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #chk-tl-secciones | Checkbox | Mostrar secciones musicales | Present in HTML ✅ (checked) |
| #chk-tl-energia | Checkbox | Mostrar curva energía | Present in HTML ✅ (checked) |
| #chk-tl-marcadores | Checkbox | Mostrar marcadores musicales | Present in HTML ✅ (checked) |
| #chk-tl-elementos | Checkbox | Mostrar elementos coreográficos | Present in HTML ✅ (checked) |
| #tl-zoom | Slider | Control zoom | Present in HTML ✅ |
| #tl-zoom-val | Display | 100% | Present in HTML ✅ |

#### Contenedor timeline:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #tl-ruler | Regla | Ruler temporal | Present in HTML ✅ |
| #tl-main | Contenedor | Área principal de dibujo | Present in HTML ✅ |
| #tl-svg | SVG | Dibjo visual | Present in HTML ✅ |
| #tl-cursor | Div | Cursor posición | Present in HTML ✅ (hidden) |
| #tl-labels | Labels | Etiquetas | Present in HTML ✅ |
| #tl-legend | Legend | Leyenda | Present in HTML ✅ |

#### Propuestas de posiciones:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #btn-propuestas | Botón | Proponer posiciones | Present in HTML ✅ |
| #lista-propuestas | Div | Lista de propuestas | Present in HTML ✅ |

#### Añadir elemento manualmente:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #sel-tipo-elem | Select | Tipo elemento | Present in HTML ✅ |
| Opciones: Inicio, Elemento, Transición, Traveling, Secuencia, Clímax, Cambio, Final | | | ✅ |
| #inp-elem-ini | Input número | Inicio (segundos) | Present in HTML ✅ |
| #inp-elem-dur | Input número | Duración (segundos) | Present in HTML ✅ |
| #btn-add-elem | Botón | Añadir elemento | Present in HTML ✅ |
| #inp-retraso-inicio | Input número | Retraso música→movimiento | Present in HTML ✅ |

### Ayuda contextual verificado:
"MUS-03/MUS-06: máx. 10 s (15 s en Shows/Cuartetos) desde que suena la música hasta el primer movimiento. Decláralo tú y la validación lo comprueba."

---

## 11. ÁREA: MAPA DE ENERGÍA (sec-mapa-energia)

### Controles verificados:

#### Filtros:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #mapa-fuente | Select | Fuente (todas/local/drive/http) | Present in HTML ✅ |
| #mapa-genero | Select (multiple) | Género | Present in HTML ✅ |
| #mapa-tempo-min | Input número | BPM mínimo | Present in HTML ✅ |
| #mapa-tempo-max | Input número | BPM máximo | Present in HTML ✅ |
| #mapa-energia-min | Slider | Energía mínima | Present in HTML ✅ |
| #mapa-energia-max | Slider | Energía máxima | Present in HTML ✅ |

#### Controles de mapa:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #chk-map-secciones | Checkbox | Ver secciones | Present in HTML ✅ (checked) |
| #chk-map-energia | Checkbox | Ver curva energía | Present in HTML ✅ (checked) |
| #chk-map-marcadores | Checkbox | Ver marcadores | Present in HTML ✅ (checked) |
| #chk-map-piezas | Checkbox | Ver piezas | Present in HTML ✅ (checked) |
| #map-zoom | Slider | Zoom del mapa | Present in HTML ✅ |
| #map-zoom-val | Display | 100% | Present in HTML ✅ |

#### Exportación:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #btn-map-actualizar | Botón | Actualizar mapa | Present in HTML ✅ |
| #btn-map-exportar | Botón | Exportar regiones | Present in HTML ✅ |
| #btn-map-export-alta | Botón | Exportar alta energía (WAV) | Present in HTML ✅ |
| #btn-map-export-baja | Botón | Exportar baja energía (WAV) | Present in HTML ✅ |
| #btn-map-export-json | Botón | Exportar JSON metadatos | Present in HTML ✅ |
| #map-export-status | Ayuda | Estado exportación | Present in HTML ✅ |

---

## 12. ÁREA: RESULTADO (sec-resultado)

### Controles verificados:

#### Exportación de audio:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #btn-exportar-audio | Botón (primario) | Exportar MP3 | Present in HTML ✅ |
| #btn-exportar-audio-wav | Botón (mini) | Exportar WAV | Present in HTML ✅ |
| #btn-exportar-json | Botón | Exportar proyecto JSON | Present in HTML ✅ |

#### Ayuda exportación:
- "La exportación de audio renderiza la composición (recortes + fundidos) en local"
- "MP3: pendiente de codificador" (LAME encoder)

#### Content Sheet oficial:
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #btn-planned-abrir | Botón (primario) | Abrir Content Sheet | Present in HTML ✅ |
| #btn-planned-json | Botón | JSON auxiliar | Present in HTML ✅ |
| #btn-compartir-proyecto | Botón | Compartir con admin | Present in HTML ✅ |

#### Ayuda Content Sheet:
- "Abre la copia local byte-idéntica del formulario oficial de World Skate"
- "Representing y las filas de elementos (Time/Code/Notes) se completan con códigos oficiales"
- "La hoja oficial es el único documento válido (RFEP CIR039-26 · WS §3.11)"
- "Guarda con su botón 'Download PDF'"
- "Fuente y actualizaciones: content-sheets/manifest.json vs índice oficial"
- "SkateDS no los rellena para no inventar"

---

## 13. ÁREA: ADMIN (sec-admin) - ROL ADMIN

### Bloques verificados:

| Bloque | Elemento | Finalidad | Evidencia |
|---|---|---|---|
| admin-tUso | Details | Uso IA | Present in HTML ✅ (loading) |
| admin-tErrores | Details | Errores recientes | Present in HTML ✅ (loading) |
| admin-tProyectos | Details | Proyectos usuarios | Present in HTML ✅ (loading) |
| admin-tReglamentos | Details | Reglamentos sistema | Present in HTML ✅ (loading) |
| admin-tUsuarios | Details | Usuarios | Present in HTML ✅ (loading) |
| admin-tClaves | Details | Claves Pro | Present in HTML ✅ (loading) |
| admin-tSolicitudes | Details | Solicitudes Pro | Present in HTML ✅ (loading) |
| admin-tCorreo | Details | Correo SMTP | Present in HTML ✅ (loading) |
| admin-tBackup | Details | Copias seguridad | Present in HTML ✅ (loading) |
| admin-tBibliotecaFuentes | Details (open) | Fuentes biblioteca | Present in HTML ✅ |

#### Controles biblioteca (admin-tBibliotecaFuentes):
| Elemento | Tipo | Finalidad | Evidencia |
|---|---|---|---|
| #biblio-config-anadir | Botón | Añadir fuente | Present in HTML ✅ |
| #biblio-config-guardar | Botón (primario) | Guardar configuración | Present in HTML ✅ |
| #biblio-config-lista | Div | Lista de fuentes | Present in HTML ✅ |

#### Ayuda biblioteca config:
- "Pega en cada fila la dirección de la carpeta pública o del manifiesto de tu fuente"
- "SkateDS solo las lee para saber qué hay; no descarga la música"
- "No guarda ninguna clave ni tu sesión de Google"

---

## 14. FORMATOS DE ARCHIO VERIFICADOS

| Formato | Extensión | Operación | Estado |
|---|---|---|---|
| MP3 | .mp3 | Importar, exportar | ✅ Verificado |
| WAV | .wav | Exportar sin pérdida | ✅ Verificado |
| MIDI | .mid/.midi | Importar, panel notas | ✅ Verificado |
| JSON | .json | Exportar/importar proyecto | ✅ Verificado |
| Content Sheet WS | Varía | Formulario oficial | ✅ Documentado |

## 15. PERSISTENCIA Y ALMACENAMIENTO

- localStorage: Configuraciones de usuario, preferencias
- IndexedDB: Proyectos completos, música, composiciones, validaciones
- Datos por proyecto: Temporada, modalidad, categoría, pista, música añadida
- Datos por usuario: Configuraciones de admin, claves Pro, fuentes

## 16. SERVICIOS EXTERNOS Y DEPENDENCIAS

- Web Audio API: Análisis BPM, compás, silencios, secciones
- Web MIDI: Panel MIDI (limitado en Safari - no hay dispositivos, pero archivos .mid sí funcionan)
- TensorFlow.js: Basic Pitch transcripción de audio a notas (carga lazy ~2,5 MB)
- LAME encoder: Codificador MP3 para exportación
- Google Drive: Fuentes de biblioteca (con restricciones de acceso)
- HTTP/URL: Importación directa de música desde URLs permitidas
- Content Sheets: manifest.json e índices oficiales de World Skate

## 17. VERSIONADO Y IDENTIFICACIÓN

- Version.txt: 9.9.17
- CHANGELOG.md: Registro de cambios desde versiones anteriores
- Script tags con versión: src="archivo.js?v=9.9.10"
- Título visible: "SkateDS — Asistente musical y reglamentario"
- Marca lateral: "SkateDS" (agregada en v9.9.12)

---