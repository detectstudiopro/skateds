# SkateDS — identidad y holgura (v15.5.1)

**Fecha:** 2026-11-07 (noche) · **Local:** v15.5.1 · **Producción:** v13.6.1 (sin tocar)

Este documento recoge el estado **final** de la interfaz, tal y como la dejé esta
noche para que la revises por la mañana. Nada está desplegado.

---

## 1. La identidad: «Aurora suave»

**Base:** azul-violeta profundo de noche (`#0e0b1a`) con cristal (`#171230`);
lila muy claro de día (`#f7f4fd`).

**Acción:** degradado **violeta → magenta** (`#7c4dff` → `#9333ea`) con **texto
blanco** encima —medido en AA en los dos extremos: 4,81 y 5,38 de noche; 5,70 y
6,32 de día—. El naranja saturado de la vuelta anterior desapareció: cansaba la
vista.

**El punto «estudio»** (lo que pediste conservar): el **cian frío**
(`#22d3ee` de noche, `#0e7490` de día) en
- los **iconos** de sección y de la marca,
- las **marcas** de estado y los avisos informativos,
- el **foco** visible de toda la app,
y el **cristal** —brillo interior frío— en tarjetas, paneles y diálogos. El
degradado de la marca es **violeta → cian**.

## 2. La forma: amigable (como Sunset)
- Botones, pestañas, campos y pestañas de barra en **pastilla** (radio 999).
- Tarjetas con **radio 22**.
- Tipografía **grande y apretada**: peso 700 en botones, 750 en pestañas,
  título de sección a 34 px/800.

## 3. La holgura: nada apretado (lo que más pediste)
- **Escala de espaciado ampliada** un paso: 5/10/14/20/26/32/40/52/64/80 px.
- Botones separados **14 px** y más altos (13×24).
- Tarjetas con **32 px** de relleno y 28 px de margen.
- **Los cuadros interiores van en transparente**: con tarjeta dentro de tarjeta
  la pantalla parecía un tablero. Ahora solo marca el borde y la página respira.
- Texto con más altura de línea (1,6).
- La barra lateral, el índice, los resultados y los diálogos, con más aire.
- El Editor musical y la Multipista —que tienen tema propio inyectado con
  `!important`— recibieron el mismo ritmo con el mismo peso.

## 4. Lo que se vio y se corrigió por el camino
| # | Hallazgo | Corrección |
|---|---|---|
| 1 | **Biblioteca ilegible:** estados («Sin configurar», «Sin comprobar», «Ha cambiado»…) y procedencia («catálogo») con colores fijos de tema oscuro → 1,4–2,6:1 sobre blanco | tokens medidos por tema |
| 2 | **Menús de Multipista como botones naranjas:** los títulos se tiñeron con el bloque de botones | rótulos + desplegable con aspecto de menú de sistema (los desplegables **ya funcionaban**: 13 menús, Archivo con 7 opciones) |
| 3 | **Mapa al final de la barra** | ahora es la **primera pestaña** |
| 4 | **`--radio-pastilla` y `--radio-xl` perdidos:** `border-radius: var(--radio-pastilla)` quedó inválido y el navegador lo descartó en silencio (radio 0, botones cuadrados) | restaurados y verificados uno por uno |
| 5 | **El editor no recibía el aire** (su tema usa `!important`) | mismo ritmo con el mismo peso |

## 5. Medido
`herramientas/contraste_tokens.py replica/design/tokens.json` → **23 parejas,
0 fallos AA**. Comprobado en el navegador en los dos temas y en 5 secciones.

## 6. Reversión
- Vuelta a la paleta anterior (naranja): `backups_locales/pre_aurora_calida/estilo.css`.
- Vuelta al estado completo anterior a todo el rediseño:
  `backups_locales/pre_incidencias_v15_20261107_064758/`.
- Instrucciones detalladas en cada `ORIGEN.txt`.

---

# Escala Reglamento (bloques 31 y 31b) — 2026-11-08

## 1. Qué pidió el usuario
Sobre la captura de la pantalla **Reglamento**: *«No queremos iconos tan
grandes ni tanta separación entre todos los textos y funciones»*. Y antes,
sobre la ronda de holgura: *«le quitamos solo el aire»*.

## 2. La solución: medir Reglamento y usarlo de regla
En vez de inventar una escala, se midió la pantalla de referencia en el
navegador y se usó su medida como patrón universal:

| Elemento | Medida Reglamento |
|---|---|
| Icono | **16 px** |
| Botón | **33 px** (padding 7×14, interlínea 1,25, letra 13,5) |
| Fila de lista | **42 px** (padding 10×12, margen inferior 8) |
| Caja | margen **16** |
| Hueco entre botones | **10** |
| Rejilla | **14** |
| `#contenido` | **22 / 22 / 56** |

## 3. Qué se ajustó (bloque 31)
- **Iconos**: barra lateral 21 → 16 px; Mapa 20 → 16; PDF 18 → 16;
  cualquier SVG suelto del contenido con techo de 16 px
  (`section.seccion svg:not(.timeline-svg):not(.mapa-linea)`).
- **Botones**: tope 33 px. Los de Música/Resultado/Admin que llegaban a
  39 px (contenido con emoji) bajan con `max-height: 34px`.
- **Separaciones**: rejilla 20 → 14; botones 12 → 10; `#contenido`
  30/26/70 → 22/22/56; cajas de margen 22 → 16; listas a 10×12 / margen 8.
- **Mapa**: tarjetas del camino a padding 9×11, margen 7, hueco 8; su
  icono a 16 px; interlíneas del nombre y la descripción ceñidas (el aire
  lo marca el texto, no la caja).

## 4. El editor y la Multipista (bloque 31b)
Ambos inyectan su tema con `!important` y selectores largos
(`#sec-editor-musical .aud-herr …`), así que el padding comedido:
1. se cambió **en origen** en `js/editor-musical-ui.js` (8×14 / 14 px →
   6×12 / 13 px, `min-height:0`, interlínea 1,25);
2. se reforzó en `css/estilo.css` con **selectores de especificidad
   duplicada** (`.aud-herr.aud-herr`) para ganar al CSS inyectado.

Resultado: botones del editor de 37–41 px → **33 px**.

## 5. Medido después del cambio
`botonesGrandes: []` en Reglamento, Música, Biblioteca, Compositor,
Resultado, Admin, Editor y Multipista; iconos a 16 px en las dos
temas; **0 excepciones JS** en día y noche. `verificar.py` (v16):
**0 fallos**, 2455 claves i18n, 4 PDF intactos.

## 6. Reversión
- Solo la escala: `backups_locales/pre_escala_reglamento/`
  (estilo.css + editor-musical-ui.js).
- Antes de la escala y de la holgura: `backups_locales/pre_holgura/`.
