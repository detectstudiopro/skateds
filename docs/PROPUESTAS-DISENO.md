# SkateDS — diez direcciones de diseño (para elegir)

**Fecha:** 2026-11-07 · **No se ha tocado la aplicación.** Solo un escaparate:
`propuestas/index.html` (ábrelo con doble clic, no depende del servidor).

Cada propuesta es un mundo **completo y distinto** al de ahora («Neón sobre hielo»),
con las paletas **medidas** (WCAG AA en los dos modos) y la **misma estructura**:
barra lateral, secciones y componentes iguales. Elige una y se aplica sobre la app
real sin tocar ninguna función.

---

## 01 · Aurora — «cristal de neón»
*La más moderna. App de creador.*

- **Día:** fondo #f4f3ff con dos halos suaves (violeta y cian) arriba; **Noche:**
  #0a0a14 casi negro con el mismo halo.
- **Superficies:** tarjetas translúcidas (blanco al 4,5 %) con borde luminoso y
  brillo de 1 px arriba: cristal, no cartón.
- **Acento:** violeta `#6b46ff` → cian `#22d3ee`. El nombre de la marca va en
  degradado sobre el cristal.
- **Forma:** radio 16, halos de color en lugar de sombras grises.
- **Sensación:** estudio de grabación de noche. Juvenil sin ser infantil.

## 02 · Luz de estudio — «claro primero»
*La más luminosa y profesional.*

- **Día:** #f7f7fb casi blanco con tarjetas blancas puras y sombra muy suave
  (nada de grises: sombra con un 5 % de tinta).
- **Noche:** #0c0c12 con tarjetas #14141c.
- **Acento:** violeta `#6c2bd9` → magenta `#a3177f`. El color aparece **solo** en
  lo que importa (botón principal, sección activa), el resto es tranquilo.
- **Forma:** radio 12, blanco puro, cero adornos.
- **Sensación:** Notion o Figma. La que menos cansa durante horas.

## 03 · Pista — «deportiva»
*La que más se aleja de un panel de oficina.*

- **Día:** #f6f7f4 (blanco roto) · **Noche:** #0b0d10 (negro neutro, sin azul).
- **Acento:** **lima `#c6f53c` con texto negro encima** (nada de blanco sobre
  lima: no contrasta). Es el color de una pista.
- **Tipografía:** nombres de sección en **versales, peso 900**, letra apretada.
- **Forma:** radio 4 (esquinas vivas), filetes de 3 px en las tarjetas.
- **Sensación:** material deportivo. Energía y decisión.

## 04 · Editorial deportiva — «revista»
*La más profesional y la más diferente a todo lo demás.*

- **Día:** papel cálido #fbfbf9 con tinta #101014 · **Noche:** #0c0c0f.
- **Acento:** azul eléctrico `#0b39d6` + rosa `#a8005e`.
- **Tipografía:** **serif en los títulos** (Iowan/Palatino/Georgia del sistema) y
  versalitas con filete fino; el cuerpo en sans.
- **Forma:** radio 2, filetes de 1 px, cero sombras: manda la jerarquía, no el
  volumen.
- **Sensación:** revista deportiva. Seria y con carácter.

## 05 · Pop — «gráfica juguetona»
*La más juvenil y simpática.*

- **Día:** crema #fff6ef · **Noche:** #17131f.
- **Acento:** coral `#c11040` + ámbar `#8a5f00` (el amarillo vivo se reserva para
  la sección activa, donde va con texto negro).
- **Forma:** **radio 18, borde de 2 px negro y sombra dura desplazada**
  (`4px 4px 0`), pastillas redondas.
- **Sensación:** sticker. Cercana y divertida; la más alejada de LibraryDS.

---

## 06 · Cristal y cromo — «neutro y metálico»
*La más sobria y la que mejor envejece.*

- **Día:** #f4f5f7 (gris muy claro, no blanco puro) · **Noche:** #0e0f12.
- **Acento:** grafito `#3a3f4b`; en noche, **cromo `#c9ced8` con texto negro**.
- **Segundo color:** cian frío `#0a7c8c` solo para detalles.
- **Forma:** radio 10, borde de 1 px, sin sombras (una sola, mínima).
- **Sensación:** herramienta profesional sin fecha. Si el color te da igual, esta.

## 07 · Sunset — «degradado audaz»
*La más «herramienta creativa» (Suno, Midjourney, Runway).*

- **Día:** crema #fff5f0 con dos halos (naranja y magenta) arriba · **Noche:**
  morado muy oscuro #17091f con los mismos halos.
- **Acento:** degradado **naranja → magenta** en el botón principal y en la
  sección activa; ámbar `#8a4b00` para los avisos.
- **Forma:** radio 14, tipografía grande y apretada (peso 800).
- **Sensación:** app de creación. La más llamativa de todas.

## 08 · Menta y grafito — «fresco y clínico»
*Sensación de app de entrenamiento.*

- **Día:** #f3f7f6 (blanco verdoso) · **Noche:** #0a1210 (verde casi negro).
- **Acento:** menta `#0a6b56` + azul `#0b5fa8` (el azul solo para enlaces/detalles).
- **Forma:** radio 8, limpio, mucho blanco, cero efectos.
- **Sensación:** calma y claridad. La más legible de todas.

---

---

# Si no te decides: las dos mezclas (09 y 10)

Están hechas **expresamente para no descartar ninguna**: reparten el peso entre
Aurora y Sunset y, lo importante, **cambian de día a noche**, así que no es una
sola cosa: de día luce una y de noche la otra.

## 09 · Aurora cálida — Aurora 70 % + Sunset 30 %
*La base es Aurora; la acción es Sunset.*

- **La estructura y el ambiente, de Aurora:** fondo #0a0a14 con halos, tarjetas de
  cristal translúcido, borde luminoso, brillo de 1 px arriba, radio 16.
- **El color que actúa, de Sunset:** el degradado **naranja → magenta** en la
  marca (nombre y filete), en la sección activa de la barra y en el botón
  principal.
- **El cian de Aurora se queda en los detalles** (iconos, marcas), para que el
  conjunto no pierda la parte fría.
- **De día** invierte: fondo crema #fff7f2, tarjetas blancas y el mismo
  degradado cálido en marca y botón (magenta sólido, con texto blanco).
- **Por qué funciona:** lo cálido solo aparece donde hay que pulsar, así que se
  ve mucho sin cansar. Medido: 17,8:1 texto, 5,68:1 sobre el acento.

## 10 · Estudio cálido — Sunset 70 % + Aurora 30 %
*La base es Sunset; los detalles, de Aurora.*

- **La estructura y el ambiente, de Sunset:** crema con halos cálidos, tipografía
  grande peso 800, radio 14, mucho aire.
- **El color que actúa, sobrio:** magenta **sólido** en el botón principal y en la
  sección activa (el degradado vivo se reserva para la marca y el filete).
- **El cristal y el cian frío de Aurora,** en los detalles: iconos, marcas y
  avisos, que dan el punto «estudio» sobre una base cálida.
- **De noche** se va a morado #17091f con el mismo cristal y el cian como
  detalle.
- **Por qué funciona:** es la más cálida de las diez y a la vez la más técnica.
  Medido: 16,7:1 texto, 5,87:1 sobre el acento, 4,58:1 el cian sobre crema.

---

## Cómo se comparan


| | Aurora | Luz | Pista | Editorial | Pop | Cromo | Sunset | Menta | Aurora cálida | Estudio cálido |
|---|---|---|---|---|---|
| Base | oscuro→claro | **claro** | neutro | papel | crema | gris | crema+halos | blanco verdoso |
| Color de marca | violeta+cian | violeta+magenta | **lima** | azul+rosa | coral+ámbar | grafito/cromo | naranja→magenta | menta+azul |
| Radio | 16 | 12 | **4** | **2** | **18** | 10 | 14 | 8 |
| Sombras | halos de color | suaves | ninguna | ninguna | **dura** | mínima | halos de color | ninguna |
| Tipografía | sans versátil | sans | versales 900 | **serif** | sans negra | sans 700 | **sans 800** | sans 700 |
| Juventil | ●●●● | ●● | ●●●● | ●● | ●●●●● | ●● | ●●●●● | ●●● |
| Profesional | ●●●● | ●●●●● | ●●● | ●●●●● | ●●● | ●●●●● | ●●● | ●●●● |
| Cambio respecto a hoy | ●●●● | ●●● | ●●●●● | ●●●●● | ●●●●● | ●●●● | ●●●●● | ●●● |

Todas pasan **AA** (4,5:1 para texto, medido con `herramientas/contraste_tokens.py`),
todas mantienen **día y noche**, y todas conservan la estructura y las funciones. Las mezclas, además, usan cada color en su papel: degradado para la marca y el adorno, color sólido (medido) para lo que se pulsa.

Las diez paletas están medidas con `herramientas/contraste_tokens.py`: **0 fallos AA** en
los dos modos.

---

## Cómo verlas

Abre `propuestas/index.html` con doble clic (no depende del servidor ni de la
sesión). Cada maqueta muestra la pantalla «Proyecto» con esa propuesta y un
enlace **«ver en noche»** para conmutar su modo oscuro.

## Qué hace falta para aplicar una

Solo **un fichero**: `css/estilo.css` (cambiar los valores de `:root` y de
`:root[data-tema="dia"]`). La estructura del HTML y el JavaScript **no se tocan**:
los nombres de las variables (`--fondo`, `--panel`, `--acento`, `--radio-*`,
`--txt-*`, `--sombra-*`, `--mov-*`) son los mismos en las cinco propuestas.
