# El editor musical — lo que está implementado y lo que no

Este documento describe **solo lo que existe y está probado**. Lo que no está
hecho está en la última sección, con el motivo.

Nada de aquí se ha probado con música real. Todo lo que suena son señales
sintéticas. Está pendiente y no se disimula.

---

## 1. Las seis piezas

Cada una es un módulo aparte, sin DOM, que se puede medir en Node. Eso no es
una manía: es lo que ha permitido tener **327 pruebas** sin abrir un
navegador en toda la noche.

| módulo | líneas | de qué se ocupa | pruebas |
|---|---|---|---|
| `js/motores/reloj.js` | 700 | el estado musical, versión 1 | 90 |
| `js/motores/montaje.js` | 860 | operaciones no destructivas e historial | 78 |
| `js/motores/editor.js` | 640 | transporte, selección, zoom y anclaje | (en editor) |
| `js/motores/marcadores.js` | 480 | marcadores con su sitio musical | (en editor) |
| `js/motores/secciones.js` | 420 | secciones, diez tipos | (en editor) |
| `js/motores/cortes.js` | 560 | nueve criterios de punto de corte | (en editor) |
| `js/motores/ajuste_duracion.js` | 520 | plan de cortes para una duración | (en editor) |
| `js/motores/versiones.js` | 400 | versiones y comparación | (en editor) |
| `js/motores/forma_onda.js` | 300 | resumen de onda con caché | — |
| `herramientas/editor_prueba.js` | 620 | 144 pruebas de todo lo anterior | 144 |

---

## 2. El montaje no destructivo

**El montaje no es el audio: es una lista de operaciones.**

```
fragmento = { id, ini, fin, vol, fade_in, fade_out, solape }
```

`ini` y `fin` son segundos **dentro del MP3 original**. Montar es juntar esos
trozos. Si se recorta de 3:10 a 2:45 no se copian 2:45 de audio: se guarda «este
trozo va del 10 al 145» y ya está.

**Medido:** tres versiones de una canción de 3:14 pesan **1.329 bytes** juntos,
frente a unos 3,2 MB de MP3. **2.400 veces más pequeño.** Y el original no se
copia ni una vez.

### Las diez operaciones

`cortar`, `eliminar`, `silencio`, `duplicar`, `mover`, `unir`, `fade`, `cruce`,
`repetir`, `volumen`.

Todas con su motivo de rechazo cuando son imposibles. Ninguna descarta audio en
silencio.

### El historial

Registro de operaciones con cursor. El estado se **recalcula** aplicando el
log desde cero, en vez de guardar instantáneas. Así es imposible que un estado
guardado se contradiga con las operaciones que lo produjeron.

Probado con 400 operaciones encadenadas y deshacidas una a una.

---

## 3. La línea de tiempo

Un solo canvas con nueve capas, de abajo arriba:

```
cursor · selección · marcadores · compases · secciones · trozos · onda
```

La leyenda se pinta sola. Los números de compás se dibujan encima de la rejilla
del reloj musical.

**Se redibuja entero**, y aun así no da tirones: para 1.000 columnas es menos de
un milisegundo. En pixel de dispositivo, para que no salga borroso en pantalla
retina.

### Capas implementadas

- **onda** — resumen con mínimo y máximo por columna
- **trozos** — dónde hay cortes, con los silencios distinguidos
- **secciones** — con su color y su nombre
- **compases** — rejilla del reloj y número de compás
- **marcadores** — con el color de su tipo
- **selección** — con sus bordes marcados
- **cursor** — el playhead, siempre encima

**Pendiente:** marcadores de coreografía superpuestos a los de música (los hay,
pero no se distinguen por capa), y las marcas de los puntos de corte sobre la
onda.

---

## 4. Transporte, selección y anclaje

**Transporte:** reproducir, pausar, avanzar, retroceder, inicio, final, saltar
por compás.

**Selección:** arrastrando sobre el canvas. Se ordena sola si el arrastre va al
revés. Un movimiento de 1 ms no es una selección.

**Zoom:** trece niveles, de ver la canción entera a ver dos segundos. Botón de
ajustar a la ventana. El desplazamiento se guarda **en segundos**, no en
píxeles: por eso al ampliar lo que estaba en pantalla se queda en pantalla en
vez de saltar.

**Anclaje**, cuatro modos:

| modo | qué hace |
|---|---|
| libre | donde caiga el cursor |
| pulso | el pulso más cercano del reloj |
| compás | el principio del compás más cercano |
| cambio | el cambio musical más cercano (sección, tempo o métrica) |

Los tres últimos **dicen si han anclado o no, y por qué**. Sin reloj musical,
«anclar a pulso» devuelve el cursor intacto con el motivo `sin reloj musical`,
en vez de fingir que ha anclado. Y «anclar a cambio» se niega si el cambio
musical más próximo está a más de 10 segundos, porque anclar a él sería tan
arbitrario como no anclar.

Atajos de teclado: espacio, flechas, inicio, fin, `+`/`-`, y
`Ctrl/Cmd+Z` / `Mayús+Ctrl/Cmd+Z` para deshacer y rehacer. No hacen nada si el
cursor está en un campo de texto.

---

## 5. Marcadores

Seis tipos: **coreográfico, musical, corte, sección, acento, reglamentario**.
Cada tipo tiene su color y su consecuencia.

Cada marcador guarda: tiempo, etiqueta, comentario, tipo y color. El **beat y el
compás son derivados** y se recalculan.

**La regla que se respeta en todo:** el tiempo es la verdad; el compás se
calcula. Por eso el tiempo se guarda en el **original**, no en el montaje: un
marcador es una referencia («aquí empieza el giro»), no una posición en un
montaje que cambia.

Al cambiar el tempo se resincronizan todos. Medido: un marcador en el segundo
60 con 120 BPM es el pulso 120, compás 31; con 100 BPM es el pulso 100, compás
26. Sin ese recálculo, la línea de tiempo dibujaba el beat viejo sobre el tempo
nuevo.

También funciona a la inversa: **«compás 42, beat 3» → tiempo → compás 42,
beat 3**. Probado en varios casos, la ida y la vuelta cuadra exactamente.

---

## 6. Secciones

Diez tipos: Intro, Verso, Pre-estribillo, Estribillo, Puente, Breakdown,
Instrumental, Clímax, Final y **Personalizado** (que no fuerza color, porque es
donde el color es elección propia).

Se pueden marcar, nombrar, cambiar de color, cambiar de tipo, mover, estirar
por un borde, partir por la mitad y eliminar.

Las posiciones se guardan **absolutas**, no relativas a la anterior. Si se
guardaran relativas, al mover una sección se moverían todas las de detrás.

También calcula **los huecos**: lo que queda sin nombrar. Un montaje con las
secciones marcadas deja huecos, y verlos es la mitad de lo que ayuda a decidir
si falta marcar algo.

---

## 7. Puntos de corte

`194 s → 165 s` devuelve candidatos con nueve criterios, cada uno con su
puntuación **y su explicación en texto**:

1. pulso — 20 puntos
2. compás — 22
3. fin de compás — 8
4. cambio de sección — 14
5. cambio de tempo — 8
6. cambio de métrica — 6
7. marcador cercano — 6
8. distancia al objetivo — 10
9. continuidad — 6

Un criterio que **no aplica** se queda fuera de la media, no puntúa 0. Puntuación
0 significa «este punto es malo por este motivo»; «no aplica» significa «este
motivo no dice nada aquí».

La puntuación final se **penaliza por la cobertura**: un 100 con dos criterios
mirando no puede batir a un 86 con cinco. Sin eso, el punto que clavaba la
duración exacta ganaba siempre, y era el peor.

769 candidatos evaluados en 43 ms.

---

## 8. Ajuste de duración

Dado un objetivo, devuelve un **plan de cortes**: dónde cortar, cuánto quita
cada uno y por qué ese sitio.

**Es una programación dinámica, no un greedy.** Se probó el greedy con
ramificación acotada y daba 3,4 segundos para un caso y «imposible» para otro que
tenía solución. El DP no se atasca.

- El original no se toca hasta que se pulsa «Aplicar». Antes de eso es una
  previsualización de verdad.
- Se gana el plan de **mejor calidad media**, no el primero que aparece: tres
  cortes buenos ganan a uno malo.
- Un corte más largo del 15 % de la canción queda **vetado**, no penalizado. Con
  penalización, para pasar de 194 s a 70 s proponía un único corte de 124 s, que
  es el 64 % de la canción y deja un agujero de más de dos minutos.
- Alargar se dice que **no se puede**. No rellena con silencio.

Medido, con reloj a 120 BPM:

| de → a | cortes | error | calidad | tiempo |
|---|---|---|---|---|
| 194 → 165 | 3 | 0,00 s | 59 | 167 ms |
| 194 → 150 | 4 | 0,00 s | 61 | 197 ms |
| 194 → 120 | 6 | 0,00 s | 59 | 486 ms |
| 194 → 100 | 6 | 0,00 s | 60 | 785 ms |
| 120 → 100 | 6 | 0,00 s | 58 | 104 ms |
| 60 → 45 | 4 | 0,00 s | 58 | 11 ms |
| 45 → 30 | 6 | 0,00 s | 56 | 4 ms |
| 90 → 60 | 6 | 0,00 s | 58 | 54 ms |
| 40 → 28 | 6 | 0,00 s | 57 | 8 ms |
| 40 → 25 | 6 | 0,00 s | 56 | 210 ms |

**Pendiente:** 3 de 14 casos probados no llegan y lo dicen. Son los que piden
**dos** cortes de longitudes concretas, y fallan porque el DP guarda los tres
mejores planes por estado y en algunos puntos son tres que se solapan entre sí.
Devuelve un «no se llega», no una respuesta incorrecta.

---

## 9. Versiones

Original, Montaje 1, Montaje competición, Montaje entrenamiento… Cada una es
su lista de operaciones sobre la **misma fuente**.

Crear una versión nueva **arranca del montaje actual**, no del original: es lo
que hace útil la función («este montaje me gusta, quiero seguir desde aquí»).

Comparar dos versiones dice: duración, número de trozos, número de cortes,
operaciones, y **dónde empiezan distinto** cada trozo.

---

## 10. Rendimiento

- El montaje se guarda en **bytes**, no en megas: 1.329 por tres versiones.
- La forma de onda se resume a **mínimo y máximo por columna**: **22 veces menos**
  memoria que los datos crudos.
- El resumen se cachea **por franjas de tiempo**, así que ampliar el zoom
  reutiliza lo ya calculado en vez de releer el audio.
- Al mover el cursor **no se recalcula nada**: solo se repinta el canvas.
- La línea de tiempo se repinta entera, y aun así es sub-milisegundo.
- El audio se extrae del original **solo al exportar**, no en cada edición.

---

## 11. Las pruebas

327 en total, y las cinco suites son **obligatorias** en
`herramientas/verificar.py`. Si el detector baja de 23 de 23, o el contrato de
90, o el montaje de 78, o el editor de 144, **no se puede subir**.

```
reloj        90 / 90
montaje      78 / 78
validación   24 / 24
editor      144 / 144
tempo        23 / 23 casos sintéticos
```

### Los bugs que encontraron

Anotados porque son el tipo de fallo que no se ve si no se busca:

1. **«Cortar» conservaba los bordes en vez de la selección**, y además tiraba el
   trozo central: de 190 s sacaba 56,6 en vez de 133,4.
2. **«Duplicar» quitaba el original.** Duplicar y mover acababan siendo lo mismo.
3. **«Unir» con hueco entre medias descartaba el segundo entero**: de 80 s se
   quedaba en 40, sin decir nada.
4. **El crossfade no solapaba**: era un fundido de salida seguido de uno de
   entrada, es decir un valle. Y el solape se anulaba justo en el último trozo,
   con lo que el montaje medía más de lo que sonaba.
5. **La poda del planificador comparaba con el mínimo de cada corte cuando
   tenía que comparar con el máximo**, y descartaba casi todas las combinaciones
   válidas.
6. **El editor se recursaba a sí mismo** al pintarse, y reventaba la pila. La
   pantalla se quedaba a medio pintar.
7. **«Mover la selección» se medía desde el cursor** en vez de desde la propia
   selección, así que Depends de dónde estuviera el cursor.
8. **Un módulo publicaba en `motores.X` en vez de `MDS.motores.X`**: en el
   navegador salía `undefined` sin ningún error, y el editor parecía cargado sin
   estarlo.
9. **Se pisó `adaptacion.js`**, que ya usaba la app. Recuperado de la Pi y
   separado: el motor de ajuste de duración ahora es `ajuste_duracion.js`.

---

## 12. Lo que NO está hecho

Con el motivo, porque «pendiente» sin explicación no sirve de nada.

### Pendiente de música real

- **Todo lo que suena aquí son clics con forma de pulso.** Sin pistas reales
  anotadas a mano, el detector y el editor **no están validados**: están
  correctos sobre señales controladas, que es otra cosa.

### Pendiente de código

- **3 de 14 casos de ajuste de duración** no llegan y lo dicen (ver §8).
- **Los 72 `alert`/`confirm`/`prompt` que quedan** en `app.js` (45),
  `roles.js` (19) y `admin_datos.js` (8). La norma del proyecto los prohíbe. Se
  quitaría uno durante la noche; los otros 71 están pendientes y a la vista, y
  sería un error arreglarlos deprisa a las siete de la mañana.
- **El audio no se extrae todavía.** El montaje sabe qué trozos componen el
  resultado, pero mezclarlos a MP3 es lo que falta para poder oír una versión.
  `exportacion.js` ya sabe hacerlo; solo falta conectarlo.
- **Reproducción real**: el cursor se mueve con `requestAnimationFrame` y lleva
  el tiempo real, pero el sonido lo pone el motor de tema y esa conexión está
  hecha a medias.
- **Cuantizar al compás**, declick en los cortes, y edición no destructiva de
  verdad sobre el audio.
- **Modo competición / entrenamiento**: el modelo está (`config.modo` por
  versión) pero no hay interfaz que lo use.
- **Integración con Coreografía**: se puede pedir el tiempo de un elemento y ver
  su compás y su beat, pero no está el enlace al revés (elegir un elemento y
  saltar a su marcador).
- **El contrato para la IA**: no está escrito. Las reglas de qué puede y qué no
  puede hacer están en el diseño, pero no en un fichero verificable.