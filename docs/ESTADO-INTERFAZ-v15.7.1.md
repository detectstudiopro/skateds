# SkateDS — estado de la interfaz (v15.7.2)

**Fecha:** 2026-11-08 (noche) · **Local:** v15.7.3 · **Producción:** v13.6.1 (sin tocar)

Tercera ronda sobre las capturas del usuario. Nada desplegado; todo medido en
Chrome real contra la instancia temporal propia (:8694, datos propios).

---

## 1. El cinturón, en el orden pedido

Debajo de la imagen de ondas (marcado en `index.html`):

1. **Cuadro de Versión** (antes iba después de Modo)
2. **Idioma**
3. **Modo**
4. **IA** + su estado («Sin usar todavía») — viene de `#pie-nav`, donde estaba
   al final de todo
5. **Las pestañas** (Mapa, Proyecto, Reglamento…), igual que estaban

## 2. Los tres desplegables miden lo que una pestaña

| | antes | ahora |
|---|---|---|
| fila | 205×35, sin borde | **205×30**, borde y radio 12 como las pestañas |
| `<select>` | 90 px fijo | estirado hasta el final de la fila (109 px) |

Colores, iconos y funcionamiento: los de siempre. El texto ya no sale en Times:
ver el punto 6.

## 3. «Manual en PDF» del mismo tamaño

La fila del título pasa a **205×30** con relleno 7×11 y radio 12, igual que una
pestaña. Los cuatro enlaces (ES/CA/GL/EU) conservan su forma, sus colores y su
comportamiento de mostrar/ocultar.

## 4. Mapa de la aplicación

- **Tarjetas**: el degradado del bloque 30 les llegaba por ser `<button>` y el
  texto se quedaba en negro/marrón encima. En día vuelven a la ficha clara con
  letra oscura (`--texto`), descripción en `--suave` e **icono en el cian
  oscuro** (`--detalle-frio`). La noche no se toca.
- **Títulos de fase** («1 · EMPEZAR», «SIEMPRE A MANO»…): estaban a **1 px** del
  borde izquierdo porque `--esp-*` no estaba definido (punto 6). Ahora 17 px, con
  `padding: 14px 16px` explícito por si los tokens vuelven a faltar.

## 5. Menús de Multipista, como los del Editor musical

- **Posición**: la lista se cuelga del **pie de la barra entera**, no del botón.
  La barra envuelve a dos filas cuando la ventana es estrecha y el desplegable
  salía «dentro», tapando los títulos (`js/app.js`, `posicionarListaMenu`).
- **Formato**: fondo de barra (`--barra-bg`), borde fino, radio 2, mínimo 190 px
  e ítems con el mismo relleno que el Editor (4×18/22, 13 px).

## 6. La causa raíz: dos grupos de tokens que no existían

`--txt-*` y `--esp-*` se usan en **47 reglas** y **no estaban definidos en
ningún sitio** del CSS. Consecuencias:

- el `font:` del `body` lleva `var(--txt-base)` → la declaración entera era
  **inválida** → el cuerpo se quedaba con la fuente del navegador: **Times, 16 px**;
- todo el texto que heredaba salía grande y en serifa: los desplegables «que no
  se leen», las ayudas, los títulos de fase, las filas de Administración…;
- los rellenos y márgenes que usaban `--esp-*` caían a **0**.

Se definen en `:root` (los dos temas) con los valores que ya fijaban a mano los
bloques 29-31, así que **no cambia lo que ya se ve**: lo devuelve a su sitio.

| token | valor |
|---|---|
| `--txt-base` / `--txt-base-linea` | 14 px / 1,5 |
| `--txt-xs` · `--txt-sm` · `--txt-md` | 12 · 13 · 14 px |
| `--txt-lg` · `--txt-xl` · `--txt-2xl` | 17 · 20 · 28 px |
| `--txt-display` | 34 px |
| `--esp-1` … `--esp-6` | 4 · 8 · 12 · 16 · 20 · 26 px |

Medido tras el cambio: `body` **system-ui 14 px**, `.ayuda` 13 px, selects 13 px,
filas de Administración 13 px, **0 excepciones JS** en los dos temas.

## 7. Los desbordes del panel de Administración

- **Filas de usuarios**: la fila es larguísima (nombre, correo, rol, estado,
 avisos de «creada por correo», desplegable, campo de clave y dos botones).
  Con la fuente de 16 px se salía de la tarjeta. Ahora **envuelve**, parte
  palabras largas (`overflow-wrap: anywhere`) y con 13 px cabe.
- **Cuerpos de los bloques** («IA en tiempo real», «Datos reglamentarios»…):
  `overflow-x: auto` para que lo ancho se desplace dentro de su bloque en lugar
  de salirse.
- **Resúmenes y botones** de Administración: envuelven y parten palabras largas.
- «¿Qué tipos de fuente puedo añadir?» pasaba del cian claro (1,7:1) al violeta
  legible en día; la noche no se toca.

## 8. Títulos: icono en todas las pantallas

Las **14 pantallas** llevan ahora icono + título (antes solo Compositor musical y
Mapa de energía lo tenían, con un emoji que se ha retirado porque ya hay icono):
Proyecto, Música, Biblioteca, Compositor musical, Análisis, **Multipista**,
Editor musical, Composición, Validación, Coreografía, Mapa de energía, Mapa de
la aplicación, Resultado.

- «Multipista SkateDS» → **«Multipista»** en los cuatro idiomas.
- Iconos de título a **26 px** (antes 16, que al lado de un título de 28 px
  parecía un puntito). El resto de los iconos de la app siguen a 16 px.
- El Editor musical recibe su `<h1>`; su raíz baja a `calc(100vh - 130px)` para
  que la pantalla siga cabiendo justa.

## 9. Verificación

Chrome real (CDP, 1280×820 y 1440×900), día y noche, 0 excepciones JS:

| Comprobación | Resultado |
|---|---|
| Barrido de contraste WCAG AA por 14 secciones (día) | sin nada bajo AA salvo la marca |
| Ronda anterior (24 comprobaciones: colores, degradados, noche intacta) | 24/24 |
| Orden del cinturón y tamaños (12 comprobaciones) | 12/12 |
| Menús de Multipista (5 comprobaciones) | 5/5 |
| Títulos con icono (14 pantallas, 26 px) | 14/14 |
| Filas de usuarios larguísimas en ventana estrecha | envuelven, no se salen |

### Reversión inmediata

Copia previa a todos los cambios, con SHA-256 verificado:
`backups_locales/pre_ajuste_orden_v15_7_1_[TS]/` (trae `ORIGEN.txt`).

Copia posterior (el estado final de v15.7.1, por si hay que comparar):
`backups_locales/legibilidad_v15_7_1_[TS]/`.

---

## 10. Remate final (v15.7.2)

| # | Lo que dijo el usuario | Solución |
|---|---|---|
| 1 | «Los iconos de los títulos aún se ven minúsculos» | El icono mide **34 px** de verdad. El problema era la regla «cualquier svg suelto del contenido, tope 16 px» de la escala Reglamento, que también alcanzaba al icono del título; se libera con `max-width: none !important` |
| 2 | «El título del Editor musical se queda al hacer scroll, no como el resto» | El panel medía el alto de la ventana, así que la página no se movía. Con `height: auto` el editor crece con su contenido y **el título se desplaza con el scroll**, igual que las demás pantallas |
| 3 | «Aquí aún hay botones con texto en negro que no se lee» | Los botones del **CAMINO RECOMENDADO** del Mapa (el mapa faltaba en el barrido de contraste): texto oscuro sobre el degradado en 3,1:1 → blanco, 5,4:1 |
| 4 | «Mira el link de fuente: sale “fu/ent/e”» | `overflow-wrap: anywhere` partía las palabras letra a letra; pasa a `break-word`, que parte solo lo que no cabe |
| 5 | «El desplegable de IA deja el texto cortado» | La opción es «Auto» (como en Idioma y Modo), sin cambiar tamaño de letra ni sangría; la explicación completa queda en el `title` |

**Nota sobre la decisión del punto 2**: dejar los títulos fijos en las 14 pantallas habría
supuesto pelear con la barra lateral, que también es `sticky`, y revisar las 14 secciones.
Hacer que el editor se comporte como el resto toca **una sola regla** y es lo que la app
ya hace en pantalla estrecha (`<=700px`), donde está probado.

**Verificación**: Chrome real (1440×900, :8694), día y noche, **0 excepciones JS**.
Contraste medido en todos los botones del Mapa; sangría idéntica (x=96, ancho 109) en
Idioma, Modo e IA; título del editor desplazándose con el scroll; palabras partidas
solo cuando no caben.


---

## 11. Cierre (v15.7.3)

- **Fondo gris del título del Editor musical**: el tema inyectado del editor pinta la
  SECCIÓN entera con el fondo de su panel, así que el título nuevo salía sobre ese
  gris. La sección vuelve a ser transparente —como las demás— y el panel conserva el
  suyo. El selector lleva el elemento delante (`section#…`) porque el tema inyectado se
  añade en tiempo de ejecución y, con la misma especificidad, ganaría él.
- **El barrido de contraste ahora incluye el Mapa** (se había quedado fuera de la
  pasada anterior): la flecha del «camino recomendado» (cian claro, 1,67:1) pasa a
  violeta y el título «Siempre a mano» (4,18:1) a un violeta más oscuro (7,1:1).
- **Resultado**: el barrido AA por las 15 secciones queda limpio en día. Lo único que
  marca el escáner es el nombre de la marca, que se pinta con degradado sobre el texto
  (`background-clip: text`) y no se puede medir por el color computado.
