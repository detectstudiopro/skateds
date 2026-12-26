# Lista completa botón a botón — SkateDS v15.20.41 (local, datos de prueba)

Método: Playwright/Chromium headless, servidor local `servidor.py` con admin de prueba, móvil 390×844 y ordenador 1280×800. Se entró en las 15 secciones por el menú (☰ → pestaña), se inventariaron todos los controles visibles y se clicó cada botón/enlace. Los que quedaban ocultos tras abrir subpestañas se clicaron en segunda pasada por JS (marcado «click-js»). Estado: proyecto vacío, sin IA configurada, sin SMTP: los botones que necesitan música/proyecto/proveedor responden con su aviso o quedan deshabilitados, y así consta. Diálogos confirm/alert se descartaron (no se confirmó ningún borrado).


## Móvil 390×844


### cabecera+nav

Inventario: 22 controles — BUTTON×19, SELECT×3.

Campos/selectores presentes (inventariados, no rellenados uno a uno): sel-idioma; sel-tema; sel-ia.


### mapa

Inventario: 20 controles visibles en sección — BUTTON/button×20.

- ✅ `NAV mapa` — ok activa=True
- ✅ `Proyecto` — ok sin error JS
- ✅ `Música` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Editor musical` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Validación` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Resultado` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Proyecto 1 Crea el programa y guarda todo lo demás dentro de él.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Música 2 Trae las canciones y describe la idea que buscas.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Análisis Mide tempo, compás y estructura de cada canción.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Composicion Monta los trozos de canción sobre la coreografía.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Multipista Varias pistas a la vez, cada una con su volumen.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Editor musical 3 Recorta, funde y arregla el audio como en un editor de sonido.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Biblioteca El catálogo de piezas que puedes traer a un proyecto.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Compositor musical Compone una pieza nueva a partir de tu descripción.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Reglamento El reglamento de World Skate y la normativa, siempre a mano.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Coreografía Los elementos y su reparto en el hielo.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Validación 4 Comprueba que el programa cumple la normativa.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Mapa energía Muestra la energía de la música sobre el programa.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Resultado 5 Exporta el audio, el PDF y el proyecto terminado.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Admin Cuentas, proveedores de IA y configuración (solo administrador).` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Manual El manual de usuario, apartado por apartado.` — 2ª pasada: click-js visible=true | sin error JS

### proyecto

Inventario: 19 controles visibles en sección — BUTTON/submit×8, INPUT/text×4, SELECT/select-one×6, TEXTAREA/textarea×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): inp-nombre; sel-temporada; sel-tipo; sel-modalidad; sel-categoria; sel-programa; inp-patinador; inp-club; inp-federacion; inp-sexo; txt-concepto.

- ✅ `NAV proyecto` — ok activa=True
- ✅ `btn-crear Nuevo proyecto` — ok sin error JS
- ✅ `btn-cargar Abrir…` — ok sin error JS
- ✅ `btn-guardar Guardar` — ok sin error JS
- ✅ `btn-guardar-servidor Guardar copia en el servidor` — ok sin error JS
- ✅ `btn-exportar-proyecto Exportar proyecto` — ok sin error JS
- ✅ `btn-borrar-proyecto Borrar proyecto` — ok sin error JS
- ✅ `btn-restablecer-pantalla ↺ Restablecer esta pantalla` — ok sin error JS
- ✅ `btn-restablecer-todo ↺ Restablecer todo menos el proyecto` — ok sin error JS

### reglamento

Inventario: 67 controles visibles en sección — A×47, BUTTON/button×19, BUTTON/submit×1.

- ✅ `NAV reglamento` — ok activa=True
- ⚠️ `btn-cargar-reglamentos Consultando…` — deshabilitado en estado vacío (no clicable)
- ✅ `Libre` — ok sin error JS
- ✅ `Parejas Artísticas` — ok sin error JS
- ✅ `Parejas Danza` — ok sin error JS
- ✅ `Solo Dance` — ok sin error JS
- ✅ `Cuartetos` — ok sin error JS
- ✅ `Shows` — ok sin error JS
- ✅ `Precisión` — ok sin error JS
- ✅ `PAL (Patinaje artístico en línea)` — ok sin error JS
- ✅ `Federación Galega de Patinaxe` — ok sin error JS
- ✅ `Federación Cántabra de Patinaje` — ok sin error JS
- ✅ `Federación Madrileña de Patinaje` — ok sin error JS
- ✅ `Federació de Patinatge de la Comunitat Valenciana` — ok sin error JS
- ✅ `Federación de Patinatge de les Illes Balears` — ok sin error JS
- ✅ `Federación Vasca de Patinaje` — ok sin error JS
- ✅ `Federación Aragonesa de Patinaje` — ok sin error JS
- ✅ `Federación de Patinaje Castilla y León` — ok sin error JS
- ✅ `Federación Canaria de Patinaje` — ok sin error JS
- ✅ `Federación Andaluza de Patinaje` — ok sin error JS
- ✅ `Federació Catalana de Patinatge` — ok sin error JS
- ⚠️ `` — enlace externo no seguido: https://fep.es/administracio/upload/gestio_arxius/CIR039-26-Content-Sheets-2026-Planned-Pr

### musica

Inventario: 60 controles visibles en sección — BUTTON/button×31, BUTTON/submit×13, INPUT/file×1, INPUT/number×2, INPUT/text×5, SELECT/select-one×7, TEXTAREA/textarea×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): inp-audio; txt-idea; sel-tema-editor; sel-anclaje; sel-tipo-marcador; inp-marcador-etiqueta; inp-marcador-comentario; sel-tipo-seccion; inp-seccion-nombre; inp-version-nombre; sel-comparar-a; inp-duracion-objetivo; inp-max-cortes; sel-narracion-veces; inp-narracion-segs; 50% 75% 100% 125% 150%.

- ✅ `NAV musica` — ok activa=True
- ✅ `btn-musica-importar-url Importar desde URL` — ok sin error JS
- ✅ `btn-guardar-idea Guardar idea` — ok sin error JS
- ✅ `btn-analizar Analizar todos los temas` — ok sin error JS
- ✅ `ed-inicio ⏮` — ok sin error JS
- ✅ `ed-atras ◀◀` — ok sin error JS
- ✅ `ed-play ▶ Reproducir` — ok sin error JS
- ✅ `ed-pausa ❚❚ Pausa` — ok sin error JS
- ✅ `ed-alante ▶▶` — ok sin error JS
- ✅ `ed-final ⏭` — ok sin error JS
- ✅ `ed-zoom-menos −` — ok sin error JS
- ✅ `ed-zoom-mas +` — ok sin error JS
- ✅ `ed-zoom-ajustar Ver todo` — ok sin error JS
- ✅ `Cortar` — ok sin error JS
- ✅ `Eliminar selección` — ok sin error JS
- ✅ `Insertar silencio` — ok sin error JS
- ✅ `Duplicar` — ok sin error JS
- ✅ `Mover →` — ok sin error JS
- ✅ `← Mover` — ok sin error JS
- ✅ `Unir` — ok sin error JS
- ✅ `Fundido entrada` — ok sin error JS
- ✅ `Fundido salida` — ok sin error JS
- ✅ `Crossfade` — ok sin error JS
- ✅ `Repetir` — ok sin error JS
- ✅ `Volumen…` — ok sin error JS
- ✅ `ed-deshacer ↶ Deshacer` — ok sin error JS
- ✅ `ed-rehacer ↷ Rehacer` — ok sin error JS
- ✅ `ed-pon-marcador Poner aquí` — ok sin error JS
- ✅ `ed-pon-seccion Marcar selección` — ok sin error JS
- ✅ `ed-nueva-version Crear versión` — ok sin error JS
- ✅ `ed-comparar Comparar con la activa` — ok sin error JS
- ✅ `ed-buscar-cortes Buscar cortes` — ok sin error JS
- ✅ `ed-exportar-mp3 ⬇ Montaje en MP3` — ok sin error JS
- ✅ `ed-exportar-wav ⬇ Montaje en WAV` — ok sin error JS
- ✅ `btn-criterios Generar criterios musicales del concepto` — ok sin error JS
- ✅ `＋ Importar MIDI…` — ok sin error JS
- ⚠️ `♪ Pistas` — deshabilitado en estado vacío (no clicable)
- ✅ `▶ Reproducir` — ok sin error JS
- ✅ `❙❙ Pausa` — ok sin error JS
- ✅ `■ Detener` — ok sin error JS
- ✅ `⬇ .mid (editado)` — ok sin error JS
- ✅ `⬇ .mid (original)` — ok sin error JS
- ✅ `⬇ WAV` — ok sin error JS
- ✅ `⬇ MP3` — ok sin error JS
- ✅ `⬇ MusicXML` — ok sin error JS

### biblioteca

Inventario: 9 controles visibles en sección — BUTTON/button×7, INPUT/search×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): biblio-fuente-sel; biblio-buscar.

- ✅ `NAV biblioteca` — ok activa=True
- ✅ `Biblioteca externa` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Mis músicas` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `biblio-consultar Consultar la fuente` — ok sin error JS
- ✅ `biblio-snapshot Guardar instantánea` — ok sin error JS
- ✅ `biblio-buscar-btn Buscar` — ok sin error JS
- ✅ `biblio-importar-url Importar desde URL` — ok sin error JS
- ✅ `biblio-analisis-cancelar Cancelar análisis` — ok sin error JS

### multipista

Inventario: 52 controles visibles en sección — BUTTON/submit×49, INPUT/range×1, INPUT/text×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): multiplay-volumen-maestro; multiplay-titulo; 50% 75% 100% 125% 150%.

- ✅ `NAV multipista` — ok activa=True
- ✅ `Archivo` — ok sin error JS
- ✅ `Editar` — ok sin error JS
- ✅ `Seleccionar` — ok sin error JS
- ✅ `Ver` — ok sin error JS
- ✅ `Transporte` — ok sin error JS
- ✅ `Pistas` — ok sin error JS
- ✅ `Generar` — ok sin error JS
- ✅ `Efecto` — ok sin error JS
- ✅ `Analizar` — ok sin error JS
- ✅ `Audio` — ok sin error JS
- ✅ `Herramientas` — ok sin error JS
- ✅ `Extra` — ok sin error JS
- ✅ `Ayuda` — ok sin error JS
- ✅ `multiplay-ir-inicio ⏮` — ok sin error JS
- ✅ `multiplay-rewind ◀◀` — ok sin error JS
- ✅ `multiplay-play ▶` — ok sin error JS
- ✅ `multiplay-pause ❙❙` — ok sin error JS
- ✅ `multiplay-stop ■` — ok sin error JS
- ✅ `multiplay-forward ▶▶` — ok sin error JS
- ✅ `multiplay-ir-fin ⏭` — ok sin error JS
- ✅ `Selección` — ok sin error JS
- ✅ `Mover` — ok sin error JS
- ✅ `Dibujo` — ok sin error JS
- ✅ `Envolvente` — ok sin error JS
- ✅ `Fundido` — ok sin error JS
- ✅ `multiplay-zoom-out Alejar` — ok sin error JS
- ✅ `multiplay-zoom-in Acercar` — ok sin error JS
- ✅ `multiplay-zoom-fit Ver todo` — ok sin error JS
- ✅ `multiplay-zoom-ancla Anclar` — ok sin error JS
- ✅ `multiplay-nueva Nueva` — ok sin error JS
- ✅ `multiplay-guardar Guardar` — ok sin error JS
- ✅ `multiplay-abrir Abrir` — ok sin error JS
- ✅ `multiplay-agregar ＋ Importar audio…` — ok sin error JS
- ✅ `multiplay-biblioteca ＋ De la biblioteca` — ok sin error JS
- ✅ `multiplay-cargar-proyecto 📂 Del proyecto` — ok sin error JS
- ✅ `multiplay-nueva-pista ＋ Pista vacía` — ok sin error JS
- ✅ `multiplay-separar Separar voz e instrumentos` — ok sin error JS
- ✅ `multiplay-exportar ⬇ Exportar WAV` — ok sin error JS
- ✅ `X` — ok sin error JS
- ✅ `＋ Importar MIDI…` — ok sin error JS
- ⚠️ `♪ Pistas` — deshabilitado en estado vacío (no clicable)
- ✅ `▶ Reproducir` — ok sin error JS
- ✅ `❙❙ Pausa` — ok sin error JS
- ✅ `■ Detener` — ok sin error JS
- ✅ `⬇ .mid (editado)` — ok sin error JS
- ✅ `⬇ .mid (original)` — ok sin error JS
- ✅ `⬇ WAV` — ok sin error JS
- ✅ `⬇ MP3` — ok sin error JS
- ✅ `⬇ MusicXML` — ok sin error JS

### editor-musical

Inventario: 79 controles visibles en sección — BUTTON/button×27, BUTTON/submit×40, INPUT/number×6, INPUT/range×1, INPUT/text×2, SELECT/select-one×3.

Campos/selectores presentes (inventariados, no rellenados uno a uno): em-fade-dur; em-vol-monitor; em-bpm; em-compas; em-titulo; em-marcador-nombre; em-duracion-objetivo; 50% 75% 100% 125% 150%; La0 (21) La#0 (22) Si0 (23) Do1 (24) Do#1 (25) Re1 (26) Re#1 (27) Mi1 (28) Fa1 (29) Fa#1 (; Inicio (s); Duración (s); Velocidad (1-127).

- ✅ `NAV editor-musical` — ok activa=True
- ✅ `em-pro-abrir Editor profesional` — ok sin error JS
- ✅ `Archivo` — ok sin error JS
- ✅ `Editar` — ok sin error JS
- ✅ `Ver` — ok sin error JS
- ✅ `Transporte` — ok sin error JS
- ✅ `Pistas` — ok sin error JS
- ✅ `Generar` — ok sin error JS
- ✅ `Efecto` — ok sin error JS
- ✅ `Analizar` — ok sin error JS
- ✅ `Herramientas` — ok sin error JS
- ✅ `Ayuda` — ok sin error JS
- ✅ `em-pausa ❙❙` — ok sin error JS
- ✅ `em-play ▶` — ok sin error JS
- ✅ `em-stop ■` — ok sin error JS
- ✅ `em-inicio ⏮` — ok sin error JS
- ✅ `em-fin ⏭` — ok sin error JS
- ✅ `I` — ok sin error JS
- ✅ `↔` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Env` — ok sin error JS
- ✅ `Draw` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Zoom` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Fundido entrada` — ok sin error JS
- ✅ `em-mic 🎤 Mic` — ok sin error JS
- ✅ `em-rewind ◀◀` — ok sin error JS
- ✅ `em-forward ▶▶` — ok sin error JS
- ✅ `em-cortar Cortar` — ok sin error JS
- ✅ `em-copiar Copiar` — ok sin error JS
- ✅ `em-pegar Pegar` — ok sin error JS
- ✅ `em-silenciar Silenciar` — ok sin error JS
- ✅ `em-deshacer Deshacer` — ok sin error JS
- ✅ `em-rehacer Repetir` — ok sin error JS
- ✅ `em-zoom-in Acercar` — ok sin error JS
- ✅ `em-zoom-out Alejar` — ok sin error JS
- ✅ `em-ajustar Ver todo` — ok sin error JS
- ✅ `em-exportar-mp3 Exportar MP3` — ok sin error JS
- ✅ `em-bpm-confirmar ✓` — ok sin error JS
- ✅ `em-lat-nueva Nueva` — ok sin error JS
- ✅ `em-lat-abrir Abrir` — ok sin error JS
- ✅ `em-lat-guardar Guardar` — ok sin error JS
- ✅ `em-lat-importar ＋ Importar audio…` — ok sin error JS
- ✅ `em-lat-biblioteca ＋ De la biblioteca` — ok sin error JS
- ✅ `em-lat-proyecto 📂 Del proyecto` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-lat-vacia ＋ Pista vacía` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-lat-exportar ⬇ Exportar WAV` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-lat-exportar-mp3 Exportar MP3…` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-marcador-anadir ＋ Añadir` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Inicio` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Pasos` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Salto` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Pirueta` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Cambio de ritmo` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Final` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `＋ Importar MIDI…` — 2ª pasada: click-js visible=true | sin error JS
- ⚠️ `♪ Pistas` — deshabilitado en estado vacío (no clicable)
- ✅ `▶ Reproducir` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `❙❙ Pausa` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `■ Detener` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Borrar selección` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Seleccionar toda la pista` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `↶ Deshacer` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `↷ Rehacer` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ .mid (editado)` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ .mid (original)` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ WAV` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ MP3` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ MusicXML` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `♪ Transcribir audio → MIDI` — 2ª pasada: click-js visible=true | sin error JS

### compositor

Inventario: 54 controles visibles en sección — BUTTON/button×32, INPUT/number×7, INPUT/range×4, INPUT/text×2, SELECT/select-one×8, TEXTAREA/textarea×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): txt-compositor; sel-comp-estilo; inp-comp-dur; inp-comp-tempo; sel-comp-compas; sel-comp-tonica; sel-comp-modo; inp-comp-prog; inp-comp-semilla; sel-comp-mel; sel-comp-arm; sel-comp-bajo; sel-comp-perc; INPUT; 35; INPUT; 55; INPUT; 95; INPUT; 70; inp-comp-ia-desc.

- ✅ `NAV compositor` — ok activa=True
- ✅ `btn-comp-inter Interpretar descripción` — ok sin error JS
- ✅ `btn-comp-inter-ia Interpretar con IA` — ok sin error JS
- ✅ `btn-comp-limpiar Limpiar` — ok sin error JS
- ✅ `btn-comp-generar Generar` — ok sin error JS
- ⚠️ `btn-comp-play ▶ Reproducir` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-stop ■ Detener` — deshabilitado en estado vacío (no clicable)
- ✅ `Repetir` — ok sin error JS
- ✅ `Variar` — ok sin error JS
- ❌ `✕` — FALLA click: Locator.click: Timeout 2000ms exceeded. Call log:   - waiting for locator("#sec-compositor").get_by_role("button", name="✕").first     - locator resolved to <button disab
- ⚠️ `btn-comp-deshacer ↶ Deshacer` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-editor Enviar al Editor musical` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-multi Añadir a Multipista` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-mias Guardar en Mis músicas` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-wav Exportar WAV (audio sintetizado)` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-mid Exportar MIDI (secuencia editable)` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-mp3 Exportar MP3` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-ia-generar Generar audio con IA` — deshabilitado en estado vacío (no clicable)
- ✅ `btn-comp-ia-play ▶ Reproducir` — ok sin error JS
- ✅ `btn-comp-ia-stop ■ Detener` — ok sin error JS
- ✅ `btn-comp-ia-editor Enviar al Editor musical` — ok sin error JS
- ✅ `btn-comp-ia-multi Añadir a Multipista` — ok sin error JS
- ✅ `btn-comp-ia-mias Guardar en Mis músicas` — ok sin error JS
- ✅ `btn-comp-ia-descargar Descargar WAV` — ok sin error JS

### analisis

Inventario: 3 controles visibles en sección — BUTTON/button×1, BUTTON/submit×1, INPUT/number×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): inp-momentos-dur.

- ✅ `NAV analisis` — ok activa=True
- ✅ `btn-momentos Buscar momentos` — ok sin error JS
- ✅ `btn-ir-composicion Ir a Composición →` — ok sin error JS

### composicion

Inventario: 10 controles visibles en sección — BUTTON/submit×6, INPUT/number×3, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): sel-tema-frag; inp-frag-ini; inp-frag-fin; inp-fade.

- ✅ `NAV composicion` — ok activa=True
- ✅ `btn-add-frag Añadir` — ok sin error JS
- ✅ `btn-fades Fundidos automáticos` — ok sin error JS
- ✅ `btn-sin-fades Quitar fundidos` — ok sin error JS
- ✅ `btn-adaptar Adaptar a duración reglamentaria` — ok sin error JS
- ✅ `btn-play-comp ▶ Reproducir composición` — ok sin error JS
- ✅ `btn-stop-comp ■ Parar` — ok sin error JS

### validacion

Inventario: 1 controles visibles en sección — BUTTON/submit×1.

- ✅ `NAV validacion` — ok activa=True
- ✅ `btn-validar Validar composición` — ok sin error JS

### coreografia

Inventario: 11 controles visibles en sección — BUTTON/submit×2, INPUT/checkbox×4, INPUT/number×3, INPUT/range×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): chk-tl-secciones; chk-tl-energia; chk-tl-marcadores; chk-tl-elementos; tl-zoom; sel-tipo-elem; inp-elem-ini; inp-elem-dur; inp-retraso-inicio.

- ✅ `NAV coreografia` — ok activa=True
- ✅ `btn-propuestas Proponer posiciones de elementos` — ok sin error JS
- ✅ `btn-add-elem Añadir` — ok sin error JS

### mapa-energia

Inventario: 16 controles visibles en sección — BUTTON/submit×5, INPUT/checkbox×4, INPUT/number×2, INPUT/range×3, SELECT/select-multiple×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): mapa-fuente; mapa-genero; mapa-tempo-min; mapa-tempo-max; mapa-energia-min; mapa-energia-max; chk-map-secciones; chk-map-energia; chk-map-marcadores; chk-map-piezas; map-zoom.

- ✅ `NAV mapa-energia` — ok activa=True
- ✅ `btn-map-actualizar Actualizar mapa` — ok sin error JS
- ✅ `btn-map-exportar Exportar regiones` — ok sin error JS
- ✅ `btn-map-export-alta Exportar alta energía (WAV)` — ok sin error JS
- ✅ `btn-map-export-baja Exportar baja energía (WAV)` — ok sin error JS
- ✅ `btn-map-export-json Exportar JSON (metadatos)` — ok sin error JS

### resultado

Inventario: 6 controles visibles en sección — BUTTON/submit×6.

- ✅ `NAV resultado` — ok activa=True
- ✅ `btn-exportar-audio ⬇ Exportar audio final (MP3)` — ok sin error JS
- ✅ `btn-exportar-audio-wav ⬇ WAV (sin pérdida)` — ok sin error JS
- ✅ `btn-exportar-json ⬇ Exportar proyecto completo` — ok sin error JS
- ✅ `btn-planned-abrir 🧾 Abrir y rellenar Content Sheet oficial` — ok sin error JS | diálogo: alert:Para generar el Planned Programs falta completar:
• Patinador/a
• Club
• Federación/Región/Autonomía
- ✅ `btn-planned-json ⬇ Planned Programs (JSON auxiliar)` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-compartir-proyecto ☁ Compartir proyecto con el administrador` — 2ª pasada: click-js visible=true | sin error JS

### admin

Inventario: 339 controles visibles en sección — A×1, BUTTON/button×13, BUTTON/submit×46, INPUT/checkbox×6, INPUT/date×1, INPUT/email×1, INPUT/number×94, INPUT/password×9, INPUT/text×91, INPUT/url×2, SELECT/select-one×59, TEXTAREA/textarea×16.

Campos/selectores presentes (inventariados, no rellenados uno a uno): sel-ia-rt-modelo; ia-global-on; ia-prov; ia-lim-min; ia-lim-hora; ia-lim-dia; ia-lim-tok; ia-auto; ia-alerta; ia-reg-cont; ia-retencion; ia-motivo; ia-hist-usuario; ia-hist-dias; flm-email; flm-pass; flm-plat; flm-key; flm-label; flm-mplat; flm-mid; flm-mname; auto; auto; auto; auto; auto; auto; auto; auto; auto; 195; 10; confirmado; fuente oficial; 195; 10; confirmado; fuente oficial; 180; 10; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 120; 5; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 210; 10; confirmado; fuente oficial; 195; 10; confirmado; fuente oficial; 165; 10; confirmado; fuente oficial; 150; 10; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 210; 10; confirmado; fuente oficial; 210; 10; confirmado; fuente oficial; 180; 10; confirmado; fuente oficial; 150; 10; confirmado; fuente oficial; 120; 10; confirmado; fuente oficial; 180; 5; confirmado; fuente oficial; 180; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 135; 5; confirmado; fuente oficial; 270; 10; confirmado; fuente oficial; 270; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 225; 10; confirmado; fuente oficial; 180; 10; confirmado; fuente oficial; 150; 10; confirmado; fuente oficial; 120; 10; confirmado; fuente oficial; regl-pendiente; nom-fed; nom-propio; nom-patron; nom-ejemplos; nom-regla; nom-fuente; nom-url; nom-fecha; nom-estado; nom-nota; nom-niveles; La música con palabra hablada (narración) solo puede usarse como máximo dos veces en el pr; General 2027 §3.10; confirmado; Desvío de duración (por debajo del mínimo o por encima del máximo): penalización de 0,5 pu; General 2027 §3.10; confirmado; Desde la salida de la música hasta el primer movimiento no puede pasar más de 10 segundos ; General 2027 §3.10; confirmado; La música no puede contener mensajes políticos, religiosos o discriminatorios, ni letras o; General 2027 §3.10; confirmado; Música de competición en USB, formato WAV o MP3 (copia de respaldo por programa).; General 2027 §3.11; confirmado; Show y Cuartetos: se admiten hasta 15 segundos de música antes del primer movimiento (dedu; Show 2027 / Quartets 2027; confirmado; Danzas: el número de tiempos de apertura no puede superar 24 beats (penalización 0,5).; Dance 2027 / Solo Dance 2027; confirmado; Pattern Dance Sequence: el BPM de la música debe mantenerse dentro de ±2 BPM del requerido; Dance 2027 / Solo Dance 2027; confirmado; regla-nuevo-id; us-nombre; us-clave; us-email; us-rol; us-nota; admin; clave nueva (8+); oidc-id-google; oidc-sec-google; oidc-act-google; oidc-id-apple; oidc-sec-apple; oidc-act-apple; oidc-id-microsoft; oidc-sec-microsoft; oidc-act-microsoft; tmp-id; tmp-nombre; tmp-fuente; tmp-url; clave-nota; clave-email; bk-destino; bk-clave; bk-cadencia; bk-retener; bk-activo; bk-cifrar; dr-cliente-id; dr-cliente-secret; cfg-dias; cfg-novedades-seg; cfg-precio; cfg-bizum; cfg-politica; cfg-urlbase; cfg-largo; cfg-minutos; cfg-intentos; cfg-reenvio; cfg-envios; smtp-host; smtp-port; smtp-modo; smtp-user; smtp-pass; smtp-from; nov-idioma; nov-titulo; nov-version; nov-fecha; nov-puntos; nov-puntos-admin; nov-activa; nov-max; Google Drive; https://drive.google.com/drive/folders/…; Manifiesto web propio; https://drive.google.com/drive/folders/….

- ✅ `NAV admin` — ok activa=True
- ⚠️ `btn-ia-rt-generar ` — deshabilitado en estado vacío (no clicable)
- ✅ `btn-ia-rt-refrescar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ia-rt-actualizar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ia-control-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ia-hist ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ia-alertas ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ffmpeg-prueba ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-cred ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-clave ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-modelo ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-asig ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-norm-descubrir ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-norm-comprobar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-guardar-regl ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-borrar-regl ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-fuentes ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nom-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nom-borrar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `regla-add ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `regla-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `regla-borrar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-crear-usuario ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `oidc-guardar-google ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `oidc-guardar-apple ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `oidc-guardar-microsoft ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `tmp-crear ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-crear-clave ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `bk-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `bk-ahora ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `bk-probar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `dr-guardar-cliente ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-guardar-config ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-smtp-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-correo-abrir ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nov-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nov-limpiar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `biblio-config-anadir ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `biblio-config-guardar ` — 2ª pasada: click-js visible=true | sin error JS

Errores de consola acumulados (movil): Failed to load resource: the server responded with a status of 404 (File not found)

## Ordenador 1280×800


### cabecera+nav

Inventario: 22 controles — BUTTON×19, SELECT×3.

Campos/selectores presentes (inventariados, no rellenados uno a uno): sel-idioma; sel-tema; sel-ia.


### mapa

Inventario: 20 controles visibles en sección — BUTTON/button×20.

- ✅ `NAV mapa` — ok activa=True
- ✅ `Proyecto` — ok sin error JS
- ✅ `Música` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Editor musical` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Validación` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Resultado` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Proyecto 1 Crea el programa y guarda todo lo demás dentro de él.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Música 2 Trae las canciones y describe la idea que buscas.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Análisis Mide tempo, compás y estructura de cada canción.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Composicion Monta los trozos de canción sobre la coreografía.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Multipista Varias pistas a la vez, cada una con su volumen.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Editor musical 3 Recorta, funde y arregla el audio como en un editor de sonido.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Biblioteca El catálogo de piezas que puedes traer a un proyecto.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Compositor musical Compone una pieza nueva a partir de tu descripción.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Reglamento El reglamento de World Skate y la normativa, siempre a mano.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Coreografía Los elementos y su reparto en el hielo.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Validación 4 Comprueba que el programa cumple la normativa.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Mapa energía Muestra la energía de la música sobre el programa.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Resultado 5 Exporta el audio, el PDF y el proyecto terminado.` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Admin Cuentas, proveedores de IA y configuración (solo administrador).` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Manual El manual de usuario, apartado por apartado.` — 2ª pasada: click-js visible=true | sin error JS

### proyecto

Inventario: 19 controles visibles en sección — BUTTON/submit×8, INPUT/text×4, SELECT/select-one×6, TEXTAREA/textarea×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): inp-nombre; sel-temporada; sel-tipo; sel-modalidad; sel-categoria; sel-programa; inp-patinador; inp-club; inp-federacion; inp-sexo; txt-concepto.

- ✅ `NAV proyecto` — ok activa=True
- ✅ `btn-crear Nuevo proyecto` — ok sin error JS
- ✅ `btn-cargar Abrir…` — ok sin error JS
- ✅ `btn-guardar Guardar` — ok sin error JS
- ✅ `btn-guardar-servidor Guardar copia en el servidor` — ok sin error JS
- ✅ `btn-exportar-proyecto Exportar proyecto` — ok sin error JS
- ✅ `btn-borrar-proyecto Borrar proyecto` — ok sin error JS
- ✅ `btn-restablecer-pantalla ↺ Restablecer esta pantalla` — ok sin error JS
- ✅ `btn-restablecer-todo ↺ Restablecer todo menos el proyecto` — ok sin error JS

### reglamento

Inventario: 67 controles visibles en sección — A×47, BUTTON/button×19, BUTTON/submit×1.

- ✅ `NAV reglamento` — ok activa=True
- ⚠️ `btn-cargar-reglamentos Consultando…` — deshabilitado en estado vacío (no clicable)
- ✅ `Libre` — ok sin error JS
- ✅ `Parejas Artísticas` — ok sin error JS
- ✅ `Parejas Danza` — ok sin error JS
- ✅ `Solo Dance` — ok sin error JS
- ✅ `Cuartetos` — ok sin error JS
- ✅ `Shows` — ok sin error JS
- ✅ `Precisión` — ok sin error JS
- ✅ `PAL (Patinaje artístico en línea)` — ok sin error JS
- ✅ `Federación Galega de Patinaxe` — ok sin error JS
- ✅ `Federación Cántabra de Patinaje` — ok sin error JS
- ✅ `Federación Madrileña de Patinaje` — ok sin error JS
- ✅ `Federació de Patinatge de la Comunitat Valenciana` — ok sin error JS
- ✅ `Federación de Patinatge de les Illes Balears` — ok sin error JS
- ✅ `Federación Vasca de Patinaje` — ok sin error JS
- ✅ `Federación Aragonesa de Patinaje` — ok sin error JS
- ✅ `Federación de Patinaje Castilla y León` — ok sin error JS
- ✅ `Federación Canaria de Patinaje` — ok sin error JS
- ✅ `Federación Andaluza de Patinaje` — ok sin error JS
- ✅ `Federació Catalana de Patinatge` — ok sin error JS
- ⚠️ `` — enlace externo no seguido: https://fep.es/administracio/upload/gestio_arxius/CIR039-26-Content-Sheets-2026-Planned-Pr

### musica

Inventario: 60 controles visibles en sección — BUTTON/button×31, BUTTON/submit×13, INPUT/file×1, INPUT/number×2, INPUT/text×5, SELECT/select-one×7, TEXTAREA/textarea×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): inp-audio; txt-idea; sel-tema-editor; sel-anclaje; sel-tipo-marcador; inp-marcador-etiqueta; inp-marcador-comentario; sel-tipo-seccion; inp-seccion-nombre; inp-version-nombre; sel-comparar-a; inp-duracion-objetivo; inp-max-cortes; sel-narracion-veces; inp-narracion-segs; 50% 75% 100% 125% 150%.

- ✅ `NAV musica` — ok activa=True
- ✅ `btn-musica-importar-url Importar desde URL` — ok sin error JS
- ✅ `btn-guardar-idea Guardar idea` — ok sin error JS
- ✅ `btn-analizar Analizar todos los temas` — ok sin error JS
- ✅ `ed-inicio ⏮` — ok sin error JS
- ✅ `ed-atras ◀◀` — ok sin error JS
- ✅ `ed-play ▶ Reproducir` — ok sin error JS
- ✅ `ed-pausa ❚❚ Pausa` — ok sin error JS
- ✅ `ed-alante ▶▶` — ok sin error JS
- ✅ `ed-final ⏭` — ok sin error JS
- ✅ `ed-zoom-menos −` — ok sin error JS
- ✅ `ed-zoom-mas +` — ok sin error JS
- ✅ `ed-zoom-ajustar Ver todo` — ok sin error JS
- ✅ `Cortar` — ok sin error JS
- ✅ `Eliminar selección` — ok sin error JS
- ✅ `Insertar silencio` — ok sin error JS
- ✅ `Duplicar` — ok sin error JS
- ✅ `Mover →` — ok sin error JS
- ✅ `← Mover` — ok sin error JS
- ✅ `Unir` — ok sin error JS
- ✅ `Fundido entrada` — ok sin error JS
- ✅ `Fundido salida` — ok sin error JS
- ✅ `Crossfade` — ok sin error JS
- ✅ `Repetir` — ok sin error JS
- ✅ `Volumen…` — ok sin error JS
- ✅ `ed-deshacer ↶ Deshacer` — ok sin error JS
- ✅ `ed-rehacer ↷ Rehacer` — ok sin error JS
- ✅ `ed-pon-marcador Poner aquí` — ok sin error JS
- ✅ `ed-pon-seccion Marcar selección` — ok sin error JS
- ✅ `ed-nueva-version Crear versión` — ok sin error JS
- ✅ `ed-comparar Comparar con la activa` — ok sin error JS
- ✅ `ed-buscar-cortes Buscar cortes` — ok sin error JS
- ✅ `ed-exportar-mp3 ⬇ Montaje en MP3` — ok sin error JS
- ✅ `ed-exportar-wav ⬇ Montaje en WAV` — ok sin error JS
- ✅ `btn-criterios Generar criterios musicales del concepto` — ok sin error JS
- ✅ `＋ Importar MIDI…` — ok sin error JS
- ⚠️ `♪ Pistas` — deshabilitado en estado vacío (no clicable)
- ✅ `▶ Reproducir` — ok sin error JS
- ✅ `❙❙ Pausa` — ok sin error JS
- ✅ `■ Detener` — ok sin error JS
- ✅ `⬇ .mid (editado)` — ok sin error JS
- ✅ `⬇ .mid (original)` — ok sin error JS
- ✅ `⬇ WAV` — ok sin error JS
- ✅ `⬇ MP3` — ok sin error JS
- ✅ `⬇ MusicXML` — ok sin error JS

### biblioteca

Inventario: 9 controles visibles en sección — BUTTON/button×7, INPUT/search×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): biblio-fuente-sel; biblio-buscar.

- ✅ `NAV biblioteca` — ok activa=True
- ✅ `Biblioteca externa` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Mis músicas` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `biblio-consultar Consultar la fuente` — ok sin error JS
- ✅ `biblio-snapshot Guardar instantánea` — ok sin error JS
- ✅ `biblio-buscar-btn Buscar` — ok sin error JS
- ✅ `biblio-importar-url Importar desde URL` — ok sin error JS
- ✅ `biblio-analisis-cancelar Cancelar análisis` — ok sin error JS

### multipista

Inventario: 52 controles visibles en sección — BUTTON/submit×49, INPUT/range×1, INPUT/text×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): multiplay-volumen-maestro; multiplay-titulo; 50% 75% 100% 125% 150%.

- ✅ `NAV multipista` — ok activa=True
- ✅ `Archivo` — ok sin error JS
- ✅ `Editar` — ok sin error JS
- ✅ `Seleccionar` — ok sin error JS
- ✅ `Ver` — ok sin error JS
- ✅ `Transporte` — ok sin error JS
- ✅ `Pistas` — ok sin error JS
- ✅ `Generar` — ok sin error JS
- ✅ `Efecto` — ok sin error JS
- ✅ `Analizar` — ok sin error JS
- ✅ `Audio` — ok sin error JS
- ✅ `Herramientas` — ok sin error JS
- ✅ `Extra` — ok sin error JS
- ✅ `Ayuda` — ok sin error JS
- ✅ `multiplay-ir-inicio ⏮` — ok sin error JS
- ✅ `multiplay-rewind ◀◀` — ok sin error JS
- ✅ `multiplay-play ▶` — ok sin error JS
- ✅ `multiplay-pause ❙❙` — ok sin error JS
- ✅ `multiplay-stop ■` — ok sin error JS
- ✅ `multiplay-forward ▶▶` — ok sin error JS
- ✅ `multiplay-ir-fin ⏭` — ok sin error JS
- ✅ `Selección` — ok sin error JS
- ✅ `Mover` — ok sin error JS
- ✅ `Dibujo` — ok sin error JS
- ✅ `Envolvente` — ok sin error JS
- ✅ `Fundido` — ok sin error JS
- ✅ `multiplay-zoom-out Alejar` — ok sin error JS
- ✅ `multiplay-zoom-in Acercar` — ok sin error JS
- ✅ `multiplay-zoom-fit Ver todo` — ok sin error JS
- ✅ `multiplay-zoom-ancla Anclar` — ok sin error JS
- ✅ `multiplay-nueva Nueva` — ok sin error JS
- ✅ `multiplay-guardar Guardar` — ok sin error JS
- ✅ `multiplay-abrir Abrir` — ok sin error JS
- ✅ `multiplay-agregar ＋ Importar audio…` — ok sin error JS
- ✅ `multiplay-biblioteca ＋ De la biblioteca` — ok sin error JS
- ✅ `multiplay-cargar-proyecto 📂 Del proyecto` — ok sin error JS
- ✅ `multiplay-nueva-pista ＋ Pista vacía` — ok sin error JS
- ✅ `multiplay-separar Separar voz e instrumentos` — ok sin error JS
- ✅ `multiplay-exportar ⬇ Exportar WAV` — ok sin error JS
- ✅ `X` — ok sin error JS
- ✅ `＋ Importar MIDI…` — ok sin error JS
- ⚠️ `♪ Pistas` — deshabilitado en estado vacío (no clicable)
- ✅ `▶ Reproducir` — ok sin error JS
- ✅ `❙❙ Pausa` — ok sin error JS
- ✅ `■ Detener` — ok sin error JS
- ✅ `⬇ .mid (editado)` — ok sin error JS
- ✅ `⬇ .mid (original)` — ok sin error JS
- ✅ `⬇ WAV` — ok sin error JS
- ✅ `⬇ MP3` — ok sin error JS
- ✅ `⬇ MusicXML` — ok sin error JS

### editor-musical

Inventario: 79 controles visibles en sección — BUTTON/button×27, BUTTON/submit×40, INPUT/number×6, INPUT/range×1, INPUT/text×2, SELECT/select-one×3.

Campos/selectores presentes (inventariados, no rellenados uno a uno): em-fade-dur; em-vol-monitor; em-bpm; em-compas; em-titulo; em-marcador-nombre; em-duracion-objetivo; 50% 75% 100% 125% 150%; La0 (21) La#0 (22) Si0 (23) Do1 (24) Do#1 (25) Re1 (26) Re#1 (27) Mi1 (28) Fa1 (29) Fa#1 (; Inicio (s); Duración (s); Velocidad (1-127).

- ✅ `NAV editor-musical` — ok activa=True
- ✅ `em-pro-abrir Editor profesional` — ok sin error JS
- ✅ `Archivo` — ok sin error JS
- ✅ `Editar` — ok sin error JS
- ✅ `Ver` — ok sin error JS
- ✅ `Transporte` — ok sin error JS
- ✅ `Pistas` — ok sin error JS
- ✅ `Generar` — ok sin error JS
- ✅ `Efecto` — ok sin error JS
- ✅ `Analizar` — ok sin error JS
- ✅ `Herramientas` — ok sin error JS
- ✅ `Ayuda` — ok sin error JS
- ✅ `em-pausa ❙❙` — ok sin error JS
- ✅ `em-play ▶` — ok sin error JS
- ✅ `em-stop ■` — ok sin error JS
- ✅ `em-inicio ⏮` — ok sin error JS
- ✅ `em-fin ⏭` — ok sin error JS
- ✅ `I` — ok sin error JS
- ✅ `↔` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Env` — ok sin error JS
- ✅ `Draw` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Zoom` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Fundido entrada` — ok sin error JS
- ✅ `em-mic 🎤 Mic` — ok sin error JS
- ✅ `em-rewind ◀◀` — ok sin error JS
- ✅ `em-forward ▶▶` — ok sin error JS
- ✅ `em-cortar Cortar` — ok sin error JS
- ✅ `em-copiar Copiar` — ok sin error JS
- ✅ `em-pegar Pegar` — ok sin error JS
- ✅ `em-silenciar Silenciar` — ok sin error JS
- ✅ `em-deshacer Deshacer` — ok sin error JS
- ✅ `em-rehacer Repetir` — ok sin error JS
- ✅ `em-zoom-in Acercar` — ok sin error JS
- ✅ `em-zoom-out Alejar` — ok sin error JS
- ✅ `em-ajustar Ver todo` — ok sin error JS
- ✅ `em-exportar-mp3 Exportar MP3` — ok sin error JS
- ✅ `em-bpm-confirmar ✓` — ok sin error JS
- ✅ `em-lat-nueva Nueva` — ok sin error JS
- ✅ `em-lat-abrir Abrir` — ok sin error JS
- ✅ `em-lat-guardar Guardar` — ok sin error JS
- ✅ `em-lat-importar ＋ Importar audio…` — ok sin error JS
- ✅ `em-lat-biblioteca ＋ De la biblioteca` — ok sin error JS
- ✅ `em-lat-proyecto 📂 Del proyecto` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-lat-vacia ＋ Pista vacía` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-lat-exportar ⬇ Exportar WAV` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-lat-exportar-mp3 Exportar MP3…` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `em-marcador-anadir ＋ Añadir` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Inicio` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Pasos` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Salto` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Pirueta` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Cambio de ritmo` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Final` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `＋ Importar MIDI…` — 2ª pasada: click-js visible=true | sin error JS
- ⚠️ `♪ Pistas` — deshabilitado en estado vacío (no clicable)
- ✅ `▶ Reproducir` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `❙❙ Pausa` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `■ Detener` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Borrar selección` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `Seleccionar toda la pista` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `↶ Deshacer` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `↷ Rehacer` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ .mid (editado)` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ .mid (original)` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ WAV` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ MP3` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `⬇ MusicXML` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `♪ Transcribir audio → MIDI` — 2ª pasada: click-js visible=true | sin error JS

### compositor

Inventario: 54 controles visibles en sección — BUTTON/button×32, INPUT/number×7, INPUT/range×4, INPUT/text×2, SELECT/select-one×8, TEXTAREA/textarea×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): txt-compositor; sel-comp-estilo; inp-comp-dur; inp-comp-tempo; sel-comp-compas; sel-comp-tonica; sel-comp-modo; inp-comp-prog; inp-comp-semilla; sel-comp-mel; sel-comp-arm; sel-comp-bajo; sel-comp-perc; INPUT; 35; INPUT; 55; INPUT; 95; INPUT; 70; inp-comp-ia-desc.

- ✅ `NAV compositor` — ok activa=True
- ✅ `btn-comp-inter Interpretar descripción` — ok sin error JS
- ✅ `btn-comp-inter-ia Interpretar con IA` — ok sin error JS
- ✅ `btn-comp-limpiar Limpiar` — ok sin error JS
- ✅ `btn-comp-generar Generar` — ok sin error JS
- ⚠️ `btn-comp-play ▶ Reproducir` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-stop ■ Detener` — deshabilitado en estado vacío (no clicable)
- ✅ `Repetir` — ok sin error JS
- ✅ `Variar` — ok sin error JS
- ❌ `✕` — FALLA click: Locator.click: Timeout 2000ms exceeded. Call log:   - waiting for locator("#sec-compositor").get_by_role("button", name="✕").first     - locator resolved to <button disab
- ⚠️ `btn-comp-deshacer ↶ Deshacer` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-editor Enviar al Editor musical` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-multi Añadir a Multipista` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-mias Guardar en Mis músicas` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-wav Exportar WAV (audio sintetizado)` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-mid Exportar MIDI (secuencia editable)` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-mp3 Exportar MP3` — deshabilitado en estado vacío (no clicable)
- ⚠️ `btn-comp-ia-generar Generar audio con IA` — deshabilitado en estado vacío (no clicable)
- ✅ `btn-comp-ia-play ▶ Reproducir` — ok sin error JS
- ✅ `btn-comp-ia-stop ■ Detener` — ok sin error JS
- ✅ `btn-comp-ia-editor Enviar al Editor musical` — ok sin error JS
- ✅ `btn-comp-ia-multi Añadir a Multipista` — ok sin error JS
- ✅ `btn-comp-ia-mias Guardar en Mis músicas` — ok sin error JS
- ✅ `btn-comp-ia-descargar Descargar WAV` — ok sin error JS

### analisis

Inventario: 3 controles visibles en sección — BUTTON/button×1, BUTTON/submit×1, INPUT/number×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): inp-momentos-dur.

- ✅ `NAV analisis` — ok activa=True
- ✅ `btn-momentos Buscar momentos` — ok sin error JS
- ✅ `btn-ir-composicion Ir a Composición →` — ok sin error JS

### composicion

Inventario: 10 controles visibles en sección — BUTTON/submit×6, INPUT/number×3, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): sel-tema-frag; inp-frag-ini; inp-frag-fin; inp-fade.

- ✅ `NAV composicion` — ok activa=True
- ✅ `btn-add-frag Añadir` — ok sin error JS
- ✅ `btn-fades Fundidos automáticos` — ok sin error JS
- ✅ `btn-sin-fades Quitar fundidos` — ok sin error JS
- ✅ `btn-adaptar Adaptar a duración reglamentaria` — ok sin error JS
- ✅ `btn-play-comp ▶ Reproducir composición` — ok sin error JS
- ✅ `btn-stop-comp ■ Parar` — ok sin error JS

### validacion

Inventario: 1 controles visibles en sección — BUTTON/submit×1.

- ✅ `NAV validacion` — ok activa=True
- ❌ `btn-validar Validar composición` — ERROR JS: Failed to load resource: the server responded with a status of 502 (Bad Gateway)

### coreografia

Inventario: 11 controles visibles en sección — BUTTON/submit×2, INPUT/checkbox×4, INPUT/number×3, INPUT/range×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): chk-tl-secciones; chk-tl-energia; chk-tl-marcadores; chk-tl-elementos; tl-zoom; sel-tipo-elem; inp-elem-ini; inp-elem-dur; inp-retraso-inicio.

- ✅ `NAV coreografia` — ok activa=True
- ✅ `btn-propuestas Proponer posiciones de elementos` — ok sin error JS
- ✅ `btn-add-elem Añadir` — ok sin error JS

### mapa-energia

Inventario: 16 controles visibles en sección — BUTTON/submit×5, INPUT/checkbox×4, INPUT/number×2, INPUT/range×3, SELECT/select-multiple×1, SELECT/select-one×1.

Campos/selectores presentes (inventariados, no rellenados uno a uno): mapa-fuente; mapa-genero; mapa-tempo-min; mapa-tempo-max; mapa-energia-min; mapa-energia-max; chk-map-secciones; chk-map-energia; chk-map-marcadores; chk-map-piezas; map-zoom.

- ✅ `NAV mapa-energia` — ok activa=True
- ✅ `btn-map-actualizar Actualizar mapa` — ok sin error JS
- ✅ `btn-map-exportar Exportar regiones` — ok sin error JS
- ✅ `btn-map-export-alta Exportar alta energía (WAV)` — ok sin error JS
- ✅ `btn-map-export-baja Exportar baja energía (WAV)` — ok sin error JS
- ✅ `btn-map-export-json Exportar JSON (metadatos)` — ok sin error JS

### resultado

Inventario: 6 controles visibles en sección — BUTTON/submit×6.

- ✅ `NAV resultado` — ok activa=True
- ✅ `btn-exportar-audio ⬇ Exportar audio final (MP3)` — ok sin error JS
- ✅ `btn-exportar-audio-wav ⬇ WAV (sin pérdida)` — ok sin error JS
- ✅ `btn-exportar-json ⬇ Exportar proyecto completo` — ok sin error JS
- ✅ `btn-planned-abrir 🧾 Abrir y rellenar Content Sheet oficial` — ok sin error JS | diálogo: alert:Para generar el Planned Programs falta completar:
• Patinador/a
• Club
• Federación/Región/Autonomía
- ✅ `btn-planned-json ⬇ Planned Programs (JSON auxiliar)` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-compartir-proyecto ☁ Compartir proyecto con el administrador` — 2ª pasada: click-js visible=true | sin error JS

### admin

Inventario: 341 controles visibles en sección — A×1, BUTTON/button×13, BUTTON/submit×48, INPUT/checkbox×6, INPUT/date×1, INPUT/email×1, INPUT/number×94, INPUT/password×9, INPUT/text×91, INPUT/url×2, SELECT/select-one×59, TEXTAREA/textarea×16.

Campos/selectores presentes (inventariados, no rellenados uno a uno): sel-ia-rt-modelo; ia-global-on; ia-prov; ia-lim-min; ia-lim-hora; ia-lim-dia; ia-lim-tok; ia-auto; ia-alerta; ia-reg-cont; ia-retencion; ia-motivo; ia-hist-usuario; ia-hist-dias; flm-email; flm-pass; flm-plat; flm-key; flm-label; flm-mplat; flm-mid; flm-mname; auto; auto; auto; auto; auto; auto; auto; auto; auto; 195; 10; confirmado; fuente oficial; 195; 10; confirmado; fuente oficial; 180; 10; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 120; 5; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 210; 10; confirmado; fuente oficial; 195; 10; confirmado; fuente oficial; 165; 10; confirmado; fuente oficial; 150; 10; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 165; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 210; 10; confirmado; fuente oficial; 210; 10; confirmado; fuente oficial; 180; 10; confirmado; fuente oficial; 150; 10; confirmado; fuente oficial; 120; 10; confirmado; fuente oficial; 180; 5; confirmado; fuente oficial; 180; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 150; 5; confirmado; fuente oficial; 135; 5; confirmado; fuente oficial; 270; 10; confirmado; fuente oficial; 270; 10; confirmado; fuente oficial; 240; 10; confirmado; fuente oficial; 225; 10; confirmado; fuente oficial; 180; 10; confirmado; fuente oficial; 150; 10; confirmado; fuente oficial; 120; 10; confirmado; fuente oficial; regl-pendiente; nom-fed; nom-propio; nom-patron; nom-ejemplos; nom-regla; nom-fuente; nom-url; nom-fecha; nom-estado; nom-nota; nom-niveles; La música con palabra hablada (narración) solo puede usarse como máximo dos veces en el pr; General 2027 §3.10; confirmado; Desvío de duración (por debajo del mínimo o por encima del máximo): penalización de 0,5 pu; General 2027 §3.10; confirmado; Desde la salida de la música hasta el primer movimiento no puede pasar más de 10 segundos ; General 2027 §3.10; confirmado; La música no puede contener mensajes políticos, religiosos o discriminatorios, ni letras o; General 2027 §3.10; confirmado; Música de competición en USB, formato WAV o MP3 (copia de respaldo por programa).; General 2027 §3.11; confirmado; Show y Cuartetos: se admiten hasta 15 segundos de música antes del primer movimiento (dedu; Show 2027 / Quartets 2027; confirmado; Danzas: el número de tiempos de apertura no puede superar 24 beats (penalización 0,5).; Dance 2027 / Solo Dance 2027; confirmado; Pattern Dance Sequence: el BPM de la música debe mantenerse dentro de ±2 BPM del requerido; Dance 2027 / Solo Dance 2027; confirmado; regla-nuevo-id; us-nombre; us-clave; us-email; us-rol; us-nota; admin; clave nueva (8+); oidc-id-google; oidc-sec-google; oidc-act-google; oidc-id-apple; oidc-sec-apple; oidc-act-apple; oidc-id-microsoft; oidc-sec-microsoft; oidc-act-microsoft; tmp-id; tmp-nombre; tmp-fuente; tmp-url; clave-nota; clave-email; bk-destino; bk-clave; bk-cadencia; bk-retener; bk-activo; bk-cifrar; dr-cliente-id; dr-cliente-secret; cfg-dias; cfg-novedades-seg; cfg-precio; cfg-bizum; cfg-politica; cfg-urlbase; cfg-largo; cfg-minutos; cfg-intentos; cfg-reenvio; cfg-envios; smtp-host; smtp-port; smtp-modo; smtp-user; smtp-pass; smtp-from; nov-idioma; nov-titulo; nov-version; nov-fecha; nov-puntos; nov-puntos-admin; nov-activa; nov-max; Google Drive; https://drive.google.com/drive/folders/…; Manifiesto web propio; https://drive.google.com/drive/folders/….

- ✅ `NAV admin` — ok activa=True
- ⚠️ `btn-ia-rt-generar ` — deshabilitado en estado vacío (no clicable)
- ✅ `btn-ia-rt-refrescar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ia-rt-actualizar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ia-control-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-ia-hist ` — 2ª pasada: click-js visible=true | sin error JS
- ❌ `btn-ia-alertas ` — 2ª pasada: click-js visible=true | ERROR JS: PAGEERROR:Cannot set properties of null (setting 'onclick')
- ✅ `btn-ffmpeg-prueba ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-cred ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-clave ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-modelo ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-flm-asig ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-errores-borrar-todos ` — 2ª pasada: click-js visible=true | sin error JS
- ❌ `Borrar este mensaje` — 2ª pasada: no-encontrado | sin error JS
- ✅ `btn-norm-descubrir ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-norm-comprobar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-guardar-regl ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-borrar-regl ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-fuentes ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nom-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nom-borrar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `regla-add ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `regla-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `regla-borrar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-crear-usuario ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `oidc-guardar-google ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `oidc-guardar-apple ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `oidc-guardar-microsoft ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `tmp-crear ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-crear-clave ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `bk-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `bk-ahora ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `bk-probar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `dr-guardar-cliente ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-guardar-config ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-smtp-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `btn-correo-abrir ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nov-guardar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `nov-limpiar ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `biblio-config-anadir ` — 2ª pasada: click-js visible=true | sin error JS
- ✅ `biblio-config-guardar ` — 2ª pasada: click-js visible=true | sin error JS

Errores de consola acumulados (ordenador): Failed to load resource: the server responded with a status of 404 (File not found) || Failed to load resource: the server responded with a status of 502 (Bad Gateway)
