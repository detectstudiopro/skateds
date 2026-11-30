# Editor profesional — ventana a pantalla grande para el Editor musical

**Fecha:** 2026-11-17 · **Versión:** 15.20.2 (local, sin desplegar)
**Estado:** funciona verificado en navegador. Falta el estilo Audacity.

## Qué es

Un botón **«Editor profesional»** en la pestaña Editor musical que hace que la
sección ENTERA del editor ocupe la pantalla, con **Ampliar** (pantalla completa)
y **Cerrar** (volver a la pestaña).

## La decisión que cambió todo: flotar la sección, no mover el nodo

La primera versión movía `#em-raiz` a un contenedor flotante. Funcionaba a
medias y el resultado era un mosaico sin sentido. **Causa:** el editor se
inyecta su propio tema (`<style id="em-audacity-theme">`) con selectores del
tipo `#sec-editor-musical #em-raiz`. Al sacar el nodo de ese ámbito perdía
**todas** esas reglas.

La segunda versión —la que está— hace flotar la **sección**:

```css
#sec-editor-musical.em-pro-flotando { position: fixed !important; inset: 0 !important; … }
```

El nodo no se mueve de su sitio en el DOM: el tema sigue aplicando, los
listeners siguen en su sitio, y al cerrar se quita la clase y la sección vuelve
a ser una sección normal.

## Defectos encontrados y corregidos sobre la marcha

1. **La ventana desaparecía al cambiar de pestaña.** `.seccion { display:none }`
   y `.seccion.activo { display:block }`: al navegar fuera, la sección perdía
   `.activo` y la ventana se iba con ella. Corregido con
   `display: block !important` mientras flota.
2. **El área de pistas se quedaba en 0 px.** Con la sección a tamaño de
   pantalla, los paneles de arriba sumaban más que el alto útil y `#em-contenedor`
   (flex, sin `flex:1`) absorbía todo el ajuste. Corregido con `flex: 1 1 auto`.
3. **El subeditor de MIDI se comía 500 px.** Oculto mientras la ventana flota;
   se abre cuando el usuario edita un MIDI.
4. **El service worker servía el CSS viejo.** Los primeros intentos parecían no
   surtir efecto: era la cachá. Al subir la versión (nuevas URLs) entró.

## Verificado en navegador (servidor local, admin real)

| Comprobación | Resultado |
|---|---|
| Abrir | sección 1000×700, `position: fixed`, `display: block` |
| Se mantiene tras 2,5 s y tras recargas | sí |
| Barra de herramientas | **81 px** (antes 276) |
| Área de pistas | 140 px (antes 0) |
| Subeditor MIDI | oculto |
| Ampliar | añade `.em-pro-max`, botón pasa a «Reducir», info «Pantalla completa» |
| Reducir | lo deshace |
| Cerrar | quita clase y barra, bloquea el scroll del body, **el editor sigue en su sitio** |
| Volver a abrir | funciona |
| Escape | cierra (con `stopPropagation` para no pelear con el editor) |

## Cómo verlo tú

El servidor local queda en `http://localhost:8896` (usuario `admin`, clave
`Clave-Prueba-1`). Pestaña **Editor musical** → botón **Editor profesional**.

## Pendiente — y esto es lo importante

**El estilo sigue siendo el del editor, no el de Audacity.** La estructura ya
es la de un editor de escritorio (barra de menús, transporte, VU, regla, estado)
y ahora cabe en pantalla, pero los controles siguen siendo pastillas moradas de
SkateDS con iconos grandes, y los fundidos siguen siendo dos gráficos enormes.
Eso es el siguiente trabajo, y es el que acerca la apariencia a Wavacity.
---

# Ronda del 17-18/11/2026: aspecto Wavacity, fundidos que SE VEN y correo desde Admin

## Hecho

### 1. La ventana se viste de Wavacity/Audacity (15.20.7 → 15.20.11)

Barras grises planas, botones rectos con filete fino, menús como los de
escritorio, transporte ▶ verde / ⏸ naranja / ⏹ rojo, panel de pista gris con su
nombre y sus botones M/S/✕ en pequeño. Todo con **alcance
`#sec-editor-musical.em-pro-flotando`**: la pestaña del editor no cambia ni un
píxel (verificado midiendo los estilos calculados antes y después de cerrar).

La paleta sale de variables propias (`--pro-*`) con **dos juegos, claro y
oscuro**, así la ventana acompaña al tema de la app:

- claro (día): barras `#d5d5d8`, botones `#e7e7ea`, pistas `#d3d3d8`, realce azul `#2b62c8`
- oscuro (noche): barras `#34343a`, botones `#46464d`, pista `#2b2c31`, realce `#3d5a8a`

**El color del lienzo** (onda, regla, fondo de pista) lo pinta el motor leyendo
variables del documento, así que el módulo se las cambia en el `<html>`
mientras la ventana está abierta y las devuelve al cerrar
(`coloresLienzo()`), con un `MutationObserver` sobre `data-tema` para que un
cambio de tema en caliente repinte la onda con el juego correcto. Para que el
repintado ocurra, el editor expone `MDS.editorMusicalUI.repintar()`.

Onda azul sobre gris (`#1e3f8f` claro / `#8fb4e8` oscuro), que es lo que uno
espera de un editor de audio.

### 2. Los fundidos SE VEN y quedan limpios (15.20.9 - 15.20.12)

**El fallo que denunció el usuario**: «hago un fundido y me salen unas marcas
(parecen D) pero no se ve el fundido en la onda».

Lo que ocurría, en tres piezas:

| Marca | Qué era | Qué se hizo |
|---|---|---|
| «D» | la etiqueta de canal («I»/«D») que el dibujo pintaba en el borde de **cada** clip: al partir el clip para el fundido aparecía una letra nueva | se quita del lienzo y vive en el panel fijo de la pista (`.aud-canales`), que no se va con el scroll |
| línea naranja creciente | el «hint» de fundido: dos diagonales marcando `fundidoE` y `fundidoS` | se eliminan: el fundido se ve en la **amplitud de la onda**, que es lo que el usuario reconoce |
| círculos amarillos / rosa | los puntos de la envolvente y de la automatización | solo se dibujan **mientras se arrastra uno** (que es cuando hacen falta); la curva sola y solo con la herramienta Envolvente activa |
| barritas violetas de 4 px | los extremos de la selección | fuera: el velo de selección ya marca el inicio y el final |
| nombre de la pista repetido | `«SD - ABRIL…»` escrito dentro de la onda en cada clip | oculto (ya está en el panel de la pista) |

**La onda lleva el fundido en su propia amplitud** (ganancia por columna, la
misma curva que usa el motor al reproducir y exportar), así que lo que se ve es
lo que suena. Verificado con el audio real del usuario (estéreo, 172 s) midiendo
columna a columna: ganancia 0,03 → 0 px, ganancia 1 → ~200 px, y encadenando
fundido de entrada + salida + otra entrada sobre el mismo trozo sin perder la
selección.

**Y se ve sin tener que buscar el zoom**: con la composición entera en pantalla,
un fundido de 1,5 s ocupaba seis píxeles, así que no se veía nada. Ahora toda
operación sobre selección (`verRango()` + `enfocarSeleccion()`) deja la vista
encima del trozo que acaba de cambiar: fundido, corte, borrado, silencio,
división, recorte y crossfade.

### 3. Panel de sesión plegable y homogéneo

- Botón **Panel** en la barra de ventana: muestra/oculta el panel «Mi sesión»
  (la preferencia se guarda en `localStorage`). Al cerrar la ventana la clase se
  quita, así la pestaña queda como estaba.
- Botones en **rejilla de columnas iguales** (`repeat(auto-fit, minmax(158px, 1fr))`):
  mismo criterio que la cuadrítera de marcadores rápidos. En la pestaña salen
  varios por fila (todas las cajas miden 239 px); en la ventana, de una en una
  (todas 259 px). Las marcas rápidas entraron en la misma rejilla, así todo el
  panel tiene un solo ancho.

### 4. Aviso al abrir el editor en móvil

Al pulsar «Editor profesional» en una pantalla pequeña sale un aviso en los
cuatro idiomas: «Este editor está diseñado para usarse en pantalla grande; puede
que la experiencia en tu dispositivo no sea la adecuada» (`em.pro.movil*`).

### 5. i18n auditada de arriba abajo

Nueva herramienta **`herramientas/i18n_auditoria.js`**: compara las claves que
la app pide (`data-i18n*` del HTML y `T()`/`T_()` de todo el JS, ignorando
comentarios y claves dinámicas) con lo que tiene cada diccionario.

- 2.714 claves usadas · **0 faltan en ca, es, eu y gl**
- Avisa también de claves definidas y ya sin usar (lastre)
- Antes de esta ronda faltaban 19 claves en los cuatro idiomas (11 eran nuevas
  del editor profesional y una vieja de fuera de rango del contador)

### 6. Enviar correo a los usuarios desde Admin (nuevo)

Botón **«Redactar y enviar…»** en Administración → sección *Enviar correo a los
usuarios*. Cuadro flotante con:

- **De** (solo lectura): `SkateDS <detect.studio.pro@gmail.com>`, el configurado
- **A quién**: Uno / Varios (con casillas) / Todos
- **Tipo de mensaje**: Novedades · Errores o caídas de la app · Reinicios
  programados · Texto libre. Al elegir uno se rellenan asunto y mensaje con la
  plantilla
- **Asunto** y **Mensaje** editables (los huecos `[Nombre de la App]`,
  `[Hora inicio]`, `[Hora fin]`, `[Zona horaria]` los rellena quien envía)
- Estado del envío y aviso de quién se queda sin correo

**En copia oculta de verdad**: un solo mensaje, los destinatarios van en el
sobre (`to_addrs`) y el «Para» muestra al remitente, así nadie ve las
direcciones de los demás.

Los textos de las plantillas están en el **servidor** (`PLANTILLAS_CORREO` en
`servidor.py`) y se exponen por `POST /api/admin/correo-plantillas`, para que el
texto viva en un solo sitio. Quién recibe cada correo lo resuelve el servidor a
partir de `usuarios.json` (`POST /api/admin/correo-masivo`): desde el navegador
no se puede colar ninguna dirección ajena.

El correo sale con el **logo de la marca incrustado** (base64, no depende de que
el destinatario tenga red) y el nombre SkateDS; envía texto y HTML
(`multipart/alternative`) por la misma vía SMTP que ya usaba la app.

Con un destinatario, `[Nombre del usuario]` se sustituye por su nombre; con
varios, por «Hola» (para que nadie vea el corchete crudo).

### 7. Fallo real encontrado y corregido: el service worker dejaba la app a medias

En un arranque, el servidor dio un 502 a mitad de carga y el módulo del editor
profesional no llegó: el botón no respondía y parecía que la app estaba rota.
La causa: al subir de versión la url del JS es nueva (`?v=15.20.11`) y todavía
no tenía copia en la caché, así que si fallaba la red no había nada que servir.

Corregido en `sw.js`: cuando falta la copia de esa url se busca **por ruta**
(sin el `?v=`), igual que en los diccionarios. Un 502 ya no deja la app a medio
cargar: sirve la versión anterior cacheada.

Además `herramientas/backend_prueba.py` tenía la versión escrita a mano
(`15.11.1`): cada despliegue la dejaba en rojo sin que hubiera fallo real.
Ahora lee `version.txt`.

### 8. de-click: de colgarse a tardar dos segundos (15.20.16)

`_deClick()` recalculaba la mediana del salto **muestra por muestra** con una
ventana de 1024: O(n·1024·log1024). Con la canción real del usuario (172 s,
estéreo, 7,6 M de muestras por canal) el navegador se quedaba sin responder; el
benchmark en Node no terminó en 300 s.

**Arreglo del rendimiento**: los saltos se calculan una sola vez y el umbral se
decide **por bloque de 512 muestras** sobre una submuestra de la ventana.

**Y luego el falso positivo, que era el fallo de verdad.** Medido con la canción
real, tres intentos y tres lecciones:

| intento | detecciones en 172 s | qué pasó |
|---|---|---|
| suelo fijo (0,05) | 9.398 | reparaba música sana: distorsión |
| umbral por pico/salto local | 9.398 | los transitorios musicales (platos, arranques) se colaban |
| pico × 0,45 + mediana | 740 | los pasajes tranquilos (pico 0,049) pasan del suelo |
| **final**: desvío del entorno > pico·0,5 y > terreno·8, **aislado** (la señal vuelve 2 y 3 muestras después), hueco acotado a 8 | **1 (el clic)** | solo lo que de verdad es un chasquido |

El criterio que funciona es el que define a un chasquido frente a la música: es
una **excursión corta que vuelve**. Un ataque musical, en cambio, se queda en el
sitio nuevo —y eso es lo que se comprueba antes de tocar nada—. El arreglo se
acota a huecos de 8 muestras: si no se encuentra el terreno cerca, no es un
clic y se deja en paz.

**Medido con el audio real del usuario, de punta a punta en el navegador:**

| qué | resultado |
|---|---|
| tiempo (172 s, estéreo, 7,6 M de muestras/canal) | **1.976 ms** |
| chasquido inyectado (salto 1,8) | **eliminado** (salto después: 0,0024) |
| zonas de control a 95 s y 140 s | **bit-exactas: 0 de diferencia** |
| duración | 172,382 s (invariable) |
| reproducción | el cursor avanza 2,48 s en 2,5 s reales: suena, sin artefactos |
| consola | 0 errores |

## Cómo se ha verificado

- **9 suites del editor** verdes: editor_prueba, audio-integridad 19/19,
  auditoría 57/57, import-fantasma, modelo 89/89, musical-modelo 74/74,
  pegado-fundidos 31/31, temas 24/24, responsive 23/23
- **i18n**: 0 claves faltantes en los 4 idiomas (herramienta nueva)
- **Admin**: i18n 19/19, config 21/21, errores 19/19, reglamentos 21/21,
  copias 8/8
- **Backend**: 20/20 contra el servidor local
- **Navegador**: ventana profesional abierta con el audio real del usuario
  (`SD - ABRIL CRUCES - CADET SOLO DANCE.mp3`, estéreo, 172 s): fundido
  encadenado visible, 0 píxeles de marcas, consola sin errores
- **Correo**: envío real de punta a punta contra un sumidero SMTP local
  (comprobado el sobre en CCO, el remitente con nombre, el logo incrustado y
  la sustitución del nombre de usuario)
- **Exportación/importación `.aup3` (ZIP, formato Audacity <= 3.4)**: ciclo
  completo verificado en Node con `js/motores/editor-aup3.js`.
  - Escribe ZIP con `DecompressionStream` para lectura y entradas STORED para
    escritura (sin librerías externas).
  - Lee `project.xml`, pistas, clips, offsets, trim, fundidos de entrada y
    salida, y bloques de audio `.au` (float32 LE).
  - **Prueba de ida y vuelta**: 2 pistas estéreo, 3 clips con fundidos, 3
    marcadores. Todas las pistas, clips, nombres, inicios, duraciones y fundidos
    se conservan exactamente.
  - **Integridad de muestras**: error máximo muestra a muestra =
    0.0000e+0 (bit-exacto).
  - Lectura de `.aup3` SQLite (Audacity 3.5+): detectado por firma `SQLite format 3`,
    el XML va en la columna `doc` de la tabla `project` codificado en UTF-32LE con
    marcadores internos `0c XX 00 00 00` entre atributos; los bloques de audio
    están en `sampleblocks.samples` como `.au` float32 LE. Lector en `editor-aup3.js`
    con escaneo de patrones UTF-32LE para extraer el XML.

## Pendiente

- **Comprobación en navegador del de-click**: el algoritmo está arreglado y
  medido en Node (1,4 s para 7,6 M de muestras, detecta el chasquido inyectado y
  no dispara con música normal), pero la última verificación de punta a punta en
  el navegador no se pudo terminar porque el entorno perdió la conexión con el
  navegador de escritorio. Falta: importar el audio real, inyectar un chasquido y
  aplicar Efecto → De-click midiendo el tiempo.
- **Efectos sobre pistas partidas**: `_aplicarBufferProcesado` ya repunta
  **todos** los clips que comparten el audio del efecto y ajusta su recorte
  cuando el efecto cambia la duración (`_reapuntarClips`), pero falta pasarlo
  por las pruebas de navegador.
- **Producción**: sigue en 15.19.9. Desplegar requiere el procedimiento SFTP
  habitual y el visto bueno del usuario.
- **Wavacity como base**: sigue descartado (GPLv2). La vía limpia es
  Web Audio + AudioWorklet + wavesurfer.js (BSD-3) + OfflineAudioContext +
  Tone.js (MIT): todo lo hecho aquí es propio, sin código de terceros.
- **Efectos sobre pistas partidas**: `_aplicarBufferProcesado` ya repunta
  **todos** los clips que comparten el audio del efecto y ajusta su recorte
  cuando el efecto cambia la duración (`_reapuntarClips`), pero falta pasarlo
  por las pruebas de navegador.
- **Producción**: sigue en 15.19.9. Desplegar requiere el procedimiento SFTP
  habitual y el visto bueno del usuario.
- **Wavacity como base**: sigue descartado (GPLv2). La vía limpia es
  Web Audio + AudioWorklet + wavesurfer.js (BSD-3) + OfflineAudioContext +
  Tone.js (MIT): todo lo hecho aquí es propio, sin código de terceros.

---

# DESPLEGADO EN PRODUCCIÓN: v15.20.16 (18/11/2026)

Producción pasó de **15.19.7 → 15.20.16**. Autorizado por el usuario.

- Subidos 17 ficheros a `/skateds/…` (código + `novedades.json` fusionado).
- **No se tocó** el resto de `datos/` (usuarios, sesiones, claves Pro, OIDC),
  ni `bin/`, ni credenciales, ni `app.py`, ni `requirements.txt`.
- Copia previa: `/tmp/backup-prod-v15-20-16-20261118_063620` (copia local de
  seguridad, no está en el servidor).
- Verificado tras subir: la API de novedades da 15.20.16 con las entradas
  fusionadas (6 de producción conservadas + 6 nuevas), `index.html` sirve
  `?v=15.20.16`, y los ficheros nuevos y cambiados responden 200 con el
  contenido correcto (de-click por bloque, botón de correo de Admin, CSS del
  editor profesional).
- Reversión exacta anotada en `despliegue-ouiheberg/DESPLEGUE-OUIHEBERG.md`.
