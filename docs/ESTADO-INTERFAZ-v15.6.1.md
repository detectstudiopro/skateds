# SkateDS — estado de la interfaz (v15.6.1)

**Fecha:** 2026-11-08 (tarde) · **Local:** v15.6.1 · **Producción:** v13.6.1 (sin tocar)

Este documento recoge la **segunda ronda de legibilidad**: las ocho cosas que
señaló el usuario sobre sus capturas 1–3 y cómo quedaron resueltas, con la causa
raíz de cada una y la verificación hecha en navegador real. Nada está desplegado.

---

## 1. De dónde venía casi todo: un bloque que pinta todos los botones

El bloque 30 de `css/estilo.css` (línea 3813) pinta **todo** `<button>` de la app
con el degradado de marca y `!important`, para que la aplicación entera tenga el
mismo acabado. Es la pieza que hace que la app parezca una sola cosa… y también
la que provocó la ronda: las reglas anteriores que fijaban textos oscuros o cian
frío **no llevaban `!important`**, así que perdían contra el degradado y el texto
quedaba sobre violeta.

Nada de esto se revierte: se corrige el texto, no el acabado.

---

## 2. Los ocho puntos y su resolución

| # | Lo que dijo el usuario | Causa raíz | Solución |
|---|---|---|---|
| 1 | «No se leen los textos con letras negras ni se ven los iconos» (Proyecto, Biblioteca, Multipista) | `estilo.css:919` ponía `#1c1f27` en los `.nav-btn` de día y los iconos heredaban el cian oscuro `#0e7490`, ambos sobre el degradado | Letra e icono en `#ffffff` (día); el pie del cinturón igual |
| 2 | «“Sin proyecto” (verde claro) no se lee» | El estado usaba el cian `--acento2` (`#22d3ee`) sobre el panel claro: 1,7:1 | Día: `--acento-texto` (`#6d28d9`, 7:1). Noche intacta |
| 3 | «“Borrar proyecto” (rojo) no se lee» | El rojo `--mal` sobre el degradado violeta del bloque 30 | Día: degradado rojo + letra blanca (5,9:1), conservando el aviso de peligro |
| 4 | «Las pestañas de Biblioteca no están redondeadas» | Error de sintaxis en `estilo.css:3799`: `var(--radio-md) ()` → propiedad inválida → radio 0 en los dos temas | Corregido a `var(--radio-md)` (12 px) |
| 5 | «En el Editor los botones no tienen el mismo degradado que el resto» | El tema inyectado del editor (`js/editor-musical-ui.js:71/81/84`) pintaba `background: var(--acento)` **sólido** con `!important` | Degradado `135deg` acento→acento-osc, igual que el resto. Los semánticos no se tocan |
| 6 | «Hay un cuadro vacío huérfano al final» (Validación) | `#detalle-validacion` existe vacío en el HTML (`innerHTML=""` hasta que hay resultado) pero tenía padding y se veía | `#detalle-validacion:empty { display:none }` — cuadro precavido |
| 7 | «De noche solo redondear bordes de botones y pestañas, no tocar nada más» | Los tokens `--radio-*` solo estaban definidos dentro del scope de día (`:root[data-tema="dia"]`, línea 857), así que en noche todo caía a radio 0 | Regla explícita para noche: botones y `.boton-file` a 12 px. Nada más |
| 8 | «Menús Archivo/Editar… de Multipista como los del Editor musical» | El degradado del bloque 30 ganaba (`!important`) a la regla que convertía los títulos en rótulos de texto | Barra clara `--barra-bg`, rótulos transparentes (radio 6, pad 5×10, borde invisible), abierto en morado |

### Detalles que salieron de paso

- **Pestañas inactivas de día**: el degradado las igualaba a la activa y el texto
  oscuro no se leía. Vuelven al tinte claro (`--tinte-hover`) con letra oscura;
  la activa se queda con el degradado y letra blanca.
- **Desplegables de los menús** (`.aud-menu-lista button`): también recibían el
  degradado en día, con letra oscura encima. Fondo transparente y letra oscura; al
  pasar el ratón, morado con letra blanca.

---

## 3b. El barrido de contraste: seis casos más de la misma familia

Con los ocho puntos cerrados hice un **barrido automático de contraste por las 14
secciones** (WCAG AA, midiendo el color real y el fondo de cada elemento con
texto, en tema de día). Encontró seis elementos más que no llegaban a AA y que se
corrigieron con el mismo criterio:

| Elemento | Antes | Ahora (día) |
|---|---|---|
| «X» de borrar sesión (Multipista y Editor) | rojo `#c0392b` escrito en el `style` del JS sobre el degradado: **1,1:1** | degradado rojo y letra blanca, como «Borrar proyecto» |
| «sesión activa» de la lista de sesiones | verde `#27ae60` sobre blanco: **2,6:1** | `--ok` (`#0f7a43`): 5,3:1 |
| «No hay pistas. Importa audio…» (lienzo) | `#eee` sobre `#8a8a8a`, dos grises fijos: **2,98:1** | `#1f1f1f`: 4,8:1 |
| Transporte de Multipista ▶ ❙❙ ■ | blanco sobre los verde/naranja/rojo claros de la paleta de Audacity: **2,19–2,87:1** | los mismos tokens de estado que ya usan los botones semánticos del Editor: **5,4–6,4:1** |

**Resultado del barrido tras los arreglos: en día no queda ningún texto por debajo
de AA en las 14 secciones**, salvo el nombre de la marca («SkateDS»), que se
pinta con un degradado sobre el texto (`background-clip: text`) y que el escáner
no puede medir; comprobado a ojo en la captura, se lee.

De noche no se ha tocado nada de esto, como pediste.


---

## 3. La identidad sigue siendo «Aurora suave»

- **Acción:** degradado violeta→magenta con texto blanco (medido AA en los dos
  temas). Los botones del Editor ahora usan exactamente el mismo degradado.
- **Noche** (`#0e0b1a`) y **día** (`#f7f4fd`): sin cambios, salvo los radios de
  botones y pestañas que faltaban.
- **El punto «estudio»** (cian frío y cristal) se conserva: los estados del pie
  pasan a violeta legible **solo en día**, que es donde no contrastaban.

---

## 4. Verificación

Hecha en Chrome real (Chrome/156, CDP, 1440×900) contra la instancia temporal
propia en **:8694** con datos propios (`MDS_DATOS=/tmp/mds-ui-datos`):

- **24/24 comprobaciones correctas, 0 fallos** (`/tmp/ui_ronda.mjs`), en día y
  noche, incluidas las de «no tocar» la noche: «Sin proyecto», «Borrar proyecto»
  y los iconos de la barra mantienen en noche los valores exactos de antes.
- **Barrido de contraste** por las 14 secciones (`/tmp/ui_contraste4.mjs`,
  WCAG AA midiendo color y fondo reales de cada elemento con texto): en día no
  queda nada por debajo de AA salvo la marca, que se pinta con degradado.
- **0 excepciones JS** en todos los recorridos (las 14 secciones) y en los dos
  temas.
- **`herramientas/verificar.py` completo** → resultado en `/tmp/verificar_v18.txt`.
- Capturas: `/tmp/r_dia_*.png`, `/tmp/r_noche_*.png`, `/tmp/n2_*.png`
  (Biblioteca, Validación, Multipista, Editor, Proyecto), `/tmp/fin_dia_*.png`
  y recortes de los elementos sensibles («Borrar proyecto», menú Archivo
  abierto, pestañas, barra del Editor, marca).

### Reversión inmediata

Copia **posterior** a todos los cambios (v15.6.1 tal y como queda), con SHA-256
verificado:
`backups_locales/legibilidad_v15_6_1_20261108_183658/` (trae `ORIGEN.txt` con las
órdenes exactas).

Copia **previa** a todos los cambios (el estado anterior):
`backups_locales/pre_ajuste_legibilidad_v15_6_1_20261108_123111/`

```bash
cd /Users/albertruiz/MusicDetectStudio
cp backups_locales/pre_ajuste_legibilidad_v15_6_1_20261108_123111/css/estilo.css css/estilo.css
cp backups_locales/pre_ajuste_legibilidad_v15_6_1_20261108_123111/js/editor-musical-ui.js js/editor-musical-ui.js
# (y, si se quiere volver también la versión)
# cp backups_locales/pre_ajuste_legibilidad_v15_6_1_20261108_123111/{index.html,sw.js,version.txt} .
```

Después, recargar con `Ctrl+F5` (el service worker cambia de caché al subir de
versión).
