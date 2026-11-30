# MAPA MAESTRO de MusicDetectStudio

**Fecha:** 2026-10-06 · **Estado:** ciclo 0/18 → 18/18 cerrado (17/18 verificados + puerta de correo
pendiente de un clic). Este documento es el paso obligatorio nº 1 de la fase siguiente (prompt maestro
§8): **antes de desarrollar nada, saber qué hay, qué falta y en qué orden.**

No es un wishlist: cada fila sale del **código real** (módulos, sus APIs públicas, endpoints del
servidor y las suites que existen) o de una **decisión registrada**. Nada se ha inventado para
llenar filas.

## Cómo leer las columnas

| abreviatura | significado |
|---|---|
| **D** | dificultad: 1 trivial · 2 media · 3 alta · 4 muy alta |
| **V** | valor para quien prepara un programa: 1 bajo · 3 alto · 5 imprescindible |
| **P** | prioridad: 1 ahora · 2 siguiente · 3 más adelante · 4 someday |
| **R** | riesgo de hacerlo: 1 bajo · 3 alto |
| **Núcleo** | ¿el producto no funciona sin esto? |
| **Navegador / Pi / Escritorio / Móvil** | dónde tendría que poder ejecutarse (la visión multiplataforma) |

Regla que ordena todo el mapa: **primero lo que es núcleo y ya está; después lo que hace falta para
no tener queSupplier al usuario; lo demás, cuando toque.** No se empieza por un multitrack antes de
tener el envío de correo cerrado.

---

## GRUPO A · NÚCLEO DE AUDIO Y ANÁLISIS (ya existe, es la base de todo)

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A1 | Reloj musical (pulsos, compases, métrica, cambios de tempo) | 4 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 90 ✔ |
| A2 | Detección de BPM con honestidad de confianza | 4 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 23 ✔ |
| A3 | Análisis de energía por segmentos | 3 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 124 ✔ |
| A4 | Análisis de estructura (secciones, frases) | 3 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 124 ✔ |
| A5 | Análisis de silencios y puntos de corte | 2 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 124 ✔ |
| A6 | Tonalidad y armonía ✅ **MOTOR (v2.40.1)**: FFT radix-2 + perfiles Krumhansl-Schmuckler + tríadas (estimado/indeciso/sin_datos; la UI del analizador, pendiente) | 4 | 3 | 3 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | 93 ✔ |
| A7 | Separación de pistas (declarada, sin motor) | 4 | 3 | 3 | 4 | — | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 0 |
| A8 | Onda y espectro: resumen por franjas con caché | 3 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 91 ✔ |
| A9 | Reproducción con un solo motor (sin solapes) | 2 | 5 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 63 ✔ |
| A10 | Decodificación con un solo `AudioContext` | 2 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | — | — | ✔ | — | — | — | ver 2/18 |
| A11 | Contrato de versión del análisis (`analisis_contrato`) | 1 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 24 ✔ |

## GRUPO B · EDICIÓN Y MONTAJE (núcleo; multitrack NO implementado, y documentado)

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B1 | Cortar, eliminar, silenciar, duplicar, mover, unir | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 87 ✔ |
| B2 | Fundidos de entrada y salida | 1 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 87 ✔ |
| B3 | Crossfade de potencia constante (sin caída) | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 91 ✔ |
| B4 | Repetir y volumen por tramo | 1 | 3 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 87 ✔ |
| B5 | Anclaje temporal (libre, pulso, compás, cambio) | 3 | 4 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 145 ✔ |
| B6 | Zoom hasta 500 px/s | 1 | 3 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 145 ✔ |
| B7 | Deshacer / rehacer | 2 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 145 ✔ |
| B8 | Versiones de montaje (nunca destruir el original) | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 87 ✔ |
| B9 | Plan de render del montaje (qué se va a exportar) | 3 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 124 ✔ |
| B10 | Exportar WAV del montaje | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 91 ✔ |
| B11 | Exportar MP3 (LAME en cliente) | 2 | 4 | 2 | 2 | — | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 91 ✔ |
| B12 | Ajuste de duración a la reglamentación | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | ✔ | — | 87 ✔ |
| B13 | **Editor multitrack** (NO IMPLEMENTADO) | 5 | 4 | 3 | 5 | — | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 0 |
| B14 | **Mezclador, buses, envío/retorno** (NO IMPLEMENTADO) | 5 | 4 | 3 | 5 | — | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 0 |
| B15 | **Automatización de parámetros** (NO IMPLEMENTADO) | 5 | 3 | 3 | 5 | — | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 0 |

## GRUPO C · REGLAMENTO Y VALIDACIÓN (el diferenciador del producto)

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C1 | Inventario de reglamentos por temporada | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 76 ✔ |
| C2 | Nomenclatura de.translation (programas por federación) | 3 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 76 ✔ |
| C3 | Tabla de rangos por nivel/categoría | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 24 ✔ |
| C4 | Reglamento **elegido por el proyecto** y guardado | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 32 ✔ |
| C5 | Reglas musicales del reglamento elegido (BPM, duración) | 3 | 4 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | ✔ | — | 32 ✔ |
| C6 | Validación determinista REG-01..REG-07 | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | ✔ | — | 32 ✔ |
| C7 | Cada regla dice **de quién es** y de quién no | 2 | 5 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 32 ✔ |
| C8 | **Vigencia**: [Sí, continuar] / [No, cancelar], registrada | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 32 ✔ |
| C9 | Tema anual y requisitos obligatorios (pendientes de fuente) | 3 | 3 | 3 | 2 | — | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | ✔ | — | 24 ✔ |
| C10 | Adaptación (composición que encaja con el reglamento) | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | 87 ✔ |
| C11 | Auditor reglamentario avanzado (World Skate / RFEP / historial) | 4 | 4 | 3 | 4 | — | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | ✔ | — | 0 |
| C12 | Aviso de vigencia no confirmada **sin** ventana del navegador | 1 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 32 ✔ |

## GRUPO D · BIBLIOTECA Y FUENTES

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D1 | Fuentes con estados honestos (y su procedencia) | 3 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | ✔ | 242 ✔ |
| D2 | Drive por vista pública y por subcarpeta | 2 | 4 | 2 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | ✔ | ✔ |
| D3 | Manifiesto web propio | 1 | 3 | 2 | 1 | — | ✔ | ✔ | ✔ | ✔ | — | — | — | — | ✔ | 242 ✔ |
| D4 | Árbol de carpetas que recuerda lo leído | 3 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | ✔ | 242 ✔ |
| D5 | Recurso localizado **sin audio aquí**: lo dice y no finge | 2 | 5 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | ✔ | 242 ✔ |
| D6 | Clasificación, etiquetas, búsqueda, metadatos | 3 | 4 | 2 | 2 | — | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | 242 ✔ |
| D7 | Licencias y condiciones por pieza ✅ **CERRADO (v2.42.3)**: procedencia por pieza (verbatim, `NO_INDICADA` honesta, «MDS no verifica» y `mds_verifica: false` en el dato), `puedeUsar` no es puerta por diseño, UI con etiquetas i18n | 3 | 5 | 2 | 3 | — | ✔ | ✔ | ✔ | ✔ | — | — | — | — | ✔ | 242 ✔ |
| D8 | «Usar en proyecto» (con la pieza en la lista) | 1 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | ✔ | ver 10/18 |
| D9 | Descarga de la fuente al equipo del usuario | 2 | 4 | 2 | 2 | — | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | ✔ | 0 |
| D10 | Histórico de uso de una pieza — **sin implementar** (no hay código; el modelo de datos no está definido y no se inventa) | 2 | 3 | 3 | 1 | — | ✔ | ✔ | ✔ | ✔ | — | — | — | — | ✔ | 0 |

## GRUPO E · IA Y ORQUESTADOR

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| E1 | Orquestador: orden de candidatos, failover, parciales | 4 | 5 | 1 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | 27 ✔ |
| E2 | Descubrimiento de modelos (incluye OpenCode) | 3 | 4 | 1 | 3 | — | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | 27 ✔ |
| E3 | Registro por intento (`uso_ia.jsonl`), solo admin | 2 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | 27 ✔ |
| E4 | La IA **explica**, no valida | 1 | 5 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | ✔ | — | ver 9/18 |
| E5 | «Describir una idea» → criterios con su traza | 3 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | 38 ✔ |
| E6 | Momentos con más energía, con motivo y con «Marcar» | 2 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | 87 ✔ |
| E7 | IA como equipo (productor, editor, crítico, director) | 4 | 4 | 3 | 4 | — | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | ✔ | 0 |
| E8 | Cuotas y límites: registrar y avisar, nunca inventar | 3 | 3 | 2 | 2 | — | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | 0 |

## GRUPO F · PROYECTO, CUENTAS, PRO, CORREO Y SECRETOS

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F1 | Proyecto con temporada, marco, modalidad, categoría | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | — | 18 ✔ |
| F2 | Guardado local honesto (avisa si no cabe) | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | 18 ✔ |
| F3 | Lista de proyectos en página (sin `prompt`) | 2 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | ver 13/18 |
| F4 | Exportar / importar proyecto JSON | 2 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 18 ✔ |
| F5 | Restablecer pantalla / todo menos el proyecto | 1 | 3 | 1 | 1 | — | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 18 ✔ |
| F6 | Login, cambio de clave, cierre de sesión | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | ver 1/18 |
| F7 | Roles: free / Pro / admin | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 18 ✔ |
| F8 | Ciclo Pro (solicitar → confirmar → activar) | 3 | 4 | 2 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 32 ✔ |
| F9 | Claves Pro ligadas a dispositivo | 3 | 4 | 2 | 3 | — | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 32 ✔ |
| F10 | Correo por SMTP con modo correcto (SSL/STARTTLS) | 2 | 4 | 1 | 2 | ✔ | — | ✔ | ✔ | ✔ | — | — | — | — | — | 26 ✔ |
| F11 | Estado «verificado» del correo, con fecha y motivo | 2 | 4 | 1 | 1 | ✔ | — | ✔ | ✔ | ✔ | — | — | — | — | — | 26 ✔ |
| F12 | Secretos solo en el servidor, nunca al navegador | 2 | 5 | 1 | 1 | ✔ | — | ✔ | ✔ | ✔ | — | — | — | — | — | ver 0.5 |
| F13 | Memoria del proyecto (qué se probó y por qué se descartó) | 3 | 5 | 2 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | ✔ | 49 ✔ |

## GRUPO G · COPIAS, DESPLIEGUE E INFRAESTRUCTURA

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| G1 | Ciclo de copia con verificación (tamaño + MD5) | 3 | 5 | 1 | 3 | ✔ | — | ✔ | — | — | — | ✔ | — | — | — | ver 0.5 |
| G2 | Destino remoto (Drive) con `activo` explícito | 2 | 5 | 2 | 2 | — | — | ✔ | — | — | — | ✔ | — | — | — | ver 0.5 |
| G3 | `openssl` para cifrar secretos en la copia | 1 | 4 | 1 | 1 | ✔ | — | ✔ | — | — | — | — | — | — | — | hecho 6/10 |
| G4 | HTTPS con certificado del add-on | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | ver 17/18 |
| G5 | Backups completos de HA (hoy parciales) | 2 | 4 | 3 | 2 | — | — | ✔ | — | — | — | — | — | — | — | 0 |
| G6 | Vigilancia pasiva de la Pi (memoria) | 1 | 4 | 1 | 1 | — | — | ✔ | — | — | — | — | — | — | — | autotest 5/5 |
| G7 |. Update del análisis y normativa sin tocar la web | 2 | 3 | 3 | 2 | — | — | ✔ | — | — | — | — | — | ✔ | — | 0 |

## GRUPO H · EXPERIENCIA, ACCESIBILIDAD E IDIOMA

| # | Capacidad | D | V | P | R | Núcleo | Nav | Pi | Esc | Móvil | IA | Audio | Vídeo | Regl. | Bibl. | Pruebas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| H1 | Cuatro idiomas con equivalencia obligatoria | 2 | 5 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 581 claves ✔ |
| H2 | Foco de teclado visible en todo control | 1 | 4 | 1 | 1 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | ver 15/18 |
| H3 | Sin ventanas del navegador (§14) | 3 | 4 | 2 | 3 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 38 quedan |
| H4 | Estados vacíos que dicen qué hacer | 2 | 4 | 2 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | 0 |
| H5 | Tema claro/oscuro sin destello | 1 | 3 | 1 | 1 | — | ✔ | ✔ | ✔ | ✔ | — | — | — | — | — | ver 15/18 |
| H6 | Arrastrar y soltar global | 2 | 4 | 1 | 2 | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | — | — | — | ver 3/18 |
| H7 | Avisos con sonido para trabajo autónomo | 1 | 4 | 1 | 1 | — | — | — | — | — | ✔ | — | — | — | — | autotest ✔ |

## GRUPO I · LO QUE ESTÁ FUERA Y POR QUÉ

| # | Cosa | Por qué no está |
|---|---|---|
| I1 | Apps nativas (macOS, Windows, iOS, Android) | Decisión explícita: fuera de este proyecto (§28). Solo se prepara la arquitectura |
| I2 | Descarga automática de música comercial | Lo prohibe el encargo; el material lo aporta quien prepara el programa |
| I3 | IA que valida reglamento | La validación es determinista; la IA solo explica |
| I4 | Multitrack / mezclador / automatización | Documentado como NO IMPLEMENTADO (4/18–7/18), no como verosimilitud |

## GRUPO J · ROADMAP NUEVO (prompt maestro §10–§19), con su dependencia

| # | Bloque | Depende de | D | V | P |
|---|---|---|---|---|---|
| J1 | Timeline coreográfica ligada a música ✅ COMPLETADO (v2.31.0) | A1, B1 | 4 | 5 | 2 |
| J2 | Mapa de energía ✅ COMPLETADO (v2.31.1) | A3 | 3 | 4 | 2 |
| J3 | Analizador musical avanzado ✅ **COMPLETADO (v2.41.1)**: tonalidad la resolvió A6 (v2.40.1); la similitud es `similitud.js` (coseno de huellas + tempo con pliegue de octava + tonalidad, pesos y umbrales declarados, sin huella comparable → sin veredicto). **UI aparcada** (zona i18n) | A1, A6 | 4 | 4 | 2 |
| J4 | Biblioteca inteligente ampliada (licencias, historial) | D6 ✔, D7 ✔ (v2.42.3), **D10 sin implementar** | 3 | 4 | 2 |
| J5 | Cirugía musical no destructiva — **MOTOR ✅ (v2.35.1)**: operaciones puras (quitar/recortar/mover/dividir/unir/cortar/fundidos), sesión deshacer/rehacer (B7), versionar (B8), pasos que son entradas de memoria (F13). **UI pendiente** (zona i18n en trabajo concurrente) | B7, B8 | 3 | 5 | 2 |
| J6 | Sincronización y ensayo con notas — **MOTOR ✅ (v2.38.1)**: loops de práctica (rango, repeticiones, tempo por loop), metrónomo, cuenta, tempo 50–150 %, notas ancladas a `t_s`/`beat`/`compás` (del reloj), sesiones ≤50, `loopsDesdeCoreografia`, resumen/paraIA, pasos → memoria F13. **UI pendiente** (zona i18n en trabajo concurrente) | J1 | 4 | 5 | 3 |
| J7 | Variaciones A/B/C — **MOTOR ✅ (v2.36.1)**: estado no mutable (base + A/B/C encadenables), establecer escribe cirugía J5, comparar con posiciones (recorte/cambio/movido/solo-en), pasos → memoria F13, paraIA. **UI pendiente** (zona i18n en trabajo concurrente) | B8 | 3 | 5 | 2 |
| J8 | What-if + historial creativo | F13 | 3 | 4 | 2 |
| J9 | Perfil artístico del proyecto | F13, E5 | 3 | 3 | 3 |
| J10 | Simulación «TEST MY PROGRAM» — **MOTOR ✅ (v2.37.1)**: validación C6 + energía A3 determinista, resumen compatible/adaptable/pendiente/no_compatible, reglas unificadas, paraIA para J15. **UI pendiente** (zona i18n en trabajo concurrente) | C6, A3 | 3 | 4 | 3 |
| J11 | Laboratorio musical (EQ, comp, LUFS…) — **MOTOR ✅ (v2.39.1)**: EQ paramétrico por biquads (peak/shelves/HP/LP), compresor (threshold/ratio/attack/release/knee/makeup), LUFS BS.1770 (momentary/shortTerm/integrated + `normalizarALufs`), utilidades DSP; puro y determinista. **UI pendiente** (zona i18n en trabajo concurrente) | A8 | 4 | 4 | 3 |
| J12 | Vídeo con timeline y revisión temporal | J1, A8 | 5 | 3 | 4 |
| J13 | Modos entrenamiento / precompetición / competición | J1, J6 | 4 | 5 | 3 |
| J14 | Paquete de competición (congelación y backup) | J13, G1 | 3 | 5 | 3 |
| J15 | IA como equipo con estado y failover declarados | E7, E8 | 4 | 4 | 3 |
| J16 | Arquitectura API-first y ruta de cómputo en la Pi — **guardado ✅ (v2.29.1/v2.29.2/v2.32.1**: contrato `SAVE/LIST/LOAD/DELETE`, copia opt-in, rescate y borrado de copia**)**, **ruta de cómputo ✅ (v2.33.1**: `POST /api/computo/analisis` con el MISMO motor que el navegador vía arnés node, motor `servidor` registrado, `computo_api` 52/52, verificado byte a byte contra el navegador**)**; falta **solo el audio fuera del navegador** (decisiones de producto) | F10, y **audio fuera del navegador** | 5 | 5 | 1 |
| J17 | PWA instalable ✅ **COMPLETADO (v2.44.1)**: `manifest.webmanifest` (iconos 192/512 con medida PNG comprobada), `sw.js` (`decidir()` puro: estáticos stale-while-revalidate versionados, documentos red-primero con reserva de la última concha, API y raíces nunca en caché), `js/pwa.js` sin UI — botón «instalar» aparcado (i18n) | H5, H6 | 3 | 4 | 3 |
| J18 | Separación de la capa de datos del estado de pantalla | F2, F13 | 4 | 5 | 2 |

---

## El punto que más pesa: **J16 / audio fuera del navegador**

Todo lo anterior funciona, pero hay una dependencia que hoy está **disfrazada de virtud**:

- El audio de cada tema vive en el navegador (`IndexedDB`, `MDS.proyecto.audio`).
- Los proyectos viven en el navegador (`localStorage`).
- El análisis corre en el navegador: **3 minutos de audio en 1403 ms** (128× más rápido que tiempo
  real). *(Desde v2.33.1 existe la ruta `POST /api/computo/analisis`: el motor por defecto sigue
  siendo `web`, pero ya se puede pedir el MISMO análisis al servidor.)*

Eso significa que la Pi, con esa misma potencia, **no hace hoy nada del trabajo pesado por defecto**.
Hasta v2.33.1 **no había ninguna ruta para pedirle que analice**; ahora la hay (con `node` instalado
— la Pi de hoy no lo lleva y la ruta lo dice con un 503 honesto). La Pi es el **almacén y el
servidor**, no aún el motor por defecto. Y mientras el cliente móvil o de escritorio tenga que
duplicar esa lógica o pegarla al navegador, es justo lo que la visión multiplataforma no quiere.

Por eso **J16 es prioridad 1** aunque sea el más caro: es la dependencia que decide si los otros
17 bloques se pueden construir sobre una base sana o sobre una que obliga a reescribir.

Y hay un segundo motivo, más aburrido pero más urgente: **el guardado en `localStorage` tiene
techo**. Con 43 kB de análisis por tema de 3 minutos, un proyecto de 20–25 temas analizados se acerca
al límite del navegador. La app ya avisa en rojo cuando no cabe (F2), pero avisar no es poder
guardar: la salida es un servidor con almacenamiento, y el servidor ya existe.

## Orden propuesto (por dependencias, no por marketing)

1. **Cerrar las dos puertas abiertas** (correo real, token de Drive) → coste cero, valor alto.
   → *correo ✅ **cerrado** (verificado en la Pi 2026-10-07: `verificado: true`, 2026-10-06T22:19:49).
   Token de Drive ❌ **comprobado que sigue sin aplicarse**: `rclone.conf` sin línea `token`,
   `backup.activo: false` — falta `rclone config reconnect gdrive_backup:` (con
   `RCLONE_CONFIG=/share/musicdetectstudio/rclone.conf`) y Activar.*
2. **F8/F9** — cerrar el ciclo Pro de extremo a extremo: la clave se crea en un almacén y se activa
   en otro (decisión ya tomada: **no unificar**, porque hay datos en producción), así que lo que
   falta es documentar el flujo con claridad y que la interfaz lo diga, no otro almacén.
   → *documentado **hecho** (2026-10-08, v2.42.2): `docs/API.md` §6 (y el contrato entero de la
   API en ese fichero, que era el pendiente de «POST + X-Metodo» de ESTADO §33.13). **Queda solo
   que la interfaz lo diga** → pendiente i18n (zona en trabajo concurrente con la Pi).*
3. **J16** — ruta de cómputo y almacenamiento en la Pi (con lo que ya hay: `/api/proyecto/subir`,
   `/api/ia`, `/api/proxy`). Empezar por **guardar el proyecto en la Pi** (F2 detrás del navegador),
   que es el techo que ya está tocando.
   → *guardado **hecho**: contrato `/api/proyectos` (v2.29.1), copia opt-in (v2.29.2), rescate y
   borrado de copia (v2.32.1). **Ruta de cómputo hecha** (v2.33.1): `POST /api/computo/analisis` con
   el mismo motor que el navegador (arnés node), motor `servidor` registrado, suite `computo_api`
   (52/52); en la Pi responderá 503 `sin_motor` hasta que haya `node` (decisión de despliegue).
   Sigue pendiente **solo el audio fuera del navegador** (decisiones de producto, §33.22).*
4. ~~**J1**~~ — ~~timeline coreográfica~~ ✅ **COMPLETADO (v2.31.0)** — desbloquea J6, J13 y J14.
5. ~~**J2**~~ — ~~mapa de energía~~ ✅ **COMPLETADO (v2.31.1)** — render, filtros, zoom/pan y exportación JSON/WAV.
6. **J5/J7** — cirugía y A/B: valor alto con lo que ya existe (B7/B8).
   **J5 MOTOR ✅ (v2.35.1)** — cirugía no destructiva de la composición
   (63/63); su UI, aparcada con la zona de i18n. **J7 MOTOR ✅
   (v2.36.1)** — variaciones A/B/C (49/49); su UI, aparcada con la zona de i18n.
7. ~~**F13/J8**~~ — memoria del proyecto: ✅ **F13 COMPLETADO (v2.34.1)** — `MDS.memoria`,
   append-only, vive en `proyecto.memoria` y viaja con la copia del
   servidor. Queda
   **J8** (what-if + historial creativo) sobre esta base, con su UI cuando la zona de
   i18n esté libre.
8. **J10** — simulación «TEST MY PROGRAM»: ✅ **MOTOR ✅ (v2.37.1)** — validación C6 + energía A3 determinista, resumen compatible/adaptable/pendiente/no_compatible, reglas unificadas, paraIA para J15. **UI pendiente** (zona i18n en trabajo concurrente).
9. ~~**J6**~~ — ~~sincronización y ensayo con notas~~ ✅ **MOTOR ✅ (v2.38.1)** — loops, metrónomo, cuenta, tempo, notas ancladas al reloj, sesiones (62/62); su UI, aparcada con la zona de i18n.
10. ~~**J11**~~ — ~~laboratorio musical~~ ✅ **MOTOR ✅ (v2.39.1)** — EQ/compresor/LUFS (BS.1770), puro y determinista (46/46); su UI, aparcada con la zona de i18n.
11. El resto, cuando toque y con decisión de producto.

## Trazabilidad de este mapa

| Qué | Dónde se comprueba |
|---|---|
| Las capacidades A–H existen | sus suites: `python3 herramientas/verificar.py` (1787 pruebas: 1346 de antes + 52 de `computo_api` + 49 de `memoria` + 63 de `cirugia` + 49 de `variaciones` + 29 de `simulacion` + 62 de `ensayo` + 46 de `laboratorio`; el resto del salto, +30 `montaje` y +61 `ayuda`, es de trabajo concurrente fuera de estos bloques) |
| Las capacidades marcadas NO IMPLEMENTADO (B13-B15, I1-I4) | lectura del código: no hay API ni fichero que las implementen |
| Las de J que faltan (J4, J8, J9, J12–J15, J18) no existen todavía | no hay suite: esas filas siguen sin implementar. J1 lleva `marcadores` (54) y `coreografia` (51); J2, `mapa_energia` (48); J3 (v2.41.1), `similitud` (82); J16, `proyectos_api` (66), `proyecto` (28) y — desde v2.33.1 — `computo_api` (55); F13, `memoria` (49); J5 (motor), `cirugia` (63); J7 (motor), `variaciones` (49); J10 (motor), `simulacion` (29); J6 (motor), `ensayo` (62); J11 (motor), `laboratorio` (46); A6, `tonalidad` (93); y el punto TF de PENDIENTES #4 (v2.42.1), `transiciones` (36); **J17 (v2.44.1), `pwa` (55)** — manifest con medidas reales, `decidir()` del service worker y enlaces de index.html |
| Las decisiones «APARCADO» | `docs/PENDIENTES.md`, `docs/INFORME-FINAL-2026-10-06.md` |

Este mapa **se actualiza al final de cada bloque**. Si una fila dice una cosa y el código otra, gana el
código, y el mapa se corrige en el mismo bloque.
