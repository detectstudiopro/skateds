# Diseño v15.2.1 — la identidad «Neón sobre hielo», integrada

**Fecha:** 2026-11-07 · **Local:** v15.2.1 · **Producción:** v13.6.1 (sin tocar)

Este documento recoge la segunda pasada de diseño: la primera (v15.0.1) construyó
el sistema de tokens; esta lo **integra y lo hace visible** sin cambiar una sola
función. Nada de JavaScript se modificó: todo son reglas CSS nuevas al final de
`css/estilo.css`.

---

## 1. Qué se ha hecho

| Bloque | Qué añade | Tokens |
|---|---|---|
| **Fondo** | Degradado vertical muy suave y halo de ambiente arriba (violeta/cian en oscuro, tenue en claro) | `--bg-grade`, `--neon-brillo` |
| **Selección y barras** | Selección en violeta, barras de desplazamiento finas y del tema | `--acento` |
| **Barra lateral** | Superficie con degradado, riel lateral que crece al pasar el ratón y completo en la sección activa | `--degradado-marca`, `--tinte-hover` |
| **Marca** | Nombre en degradado (con `@supports` para no dejarlo invisible nunca), filete completo de 3 px con halo, icono que crece y gira 3° al pasar el ratón | `--degradado-texto`, `--brillo-marca` |
| **Onda de la marca** | Medidor de nivel en SVG propio (barras de mezclador) con degradado violeta→cian bajo el lema: la firma «música» de la barra lateral | SVG inline, dos reglas (un tema por color) |
| **Tarjetas** | Degradado superficie + brillo de 1 px arriba (la luz entra por arriba, como en un mixer) y elevación de 2 px al pasar el ratón | `--capa-grade`, `--capa-brillo`, `--sombra-alzar` |
| **Botones** | Fondo degradado acento→acento-osc, filete cian arriba y halo al pasar el ratón | `--acento`, `--acento-osc`, `--degradado-marca` |
| **Estados (chips)** | Pastillas con fondo tintado del propio rol | `--ok-fondo`, `--aviso-fondo`, `--mal-fondo`, `--info-fondo` |
| **Listas y estados vacíos** | Fila que se enciende al pasar el ratón, vacío con contorno discontinuo (una pista esperando música) | `--tinte-hover` |
| **Formularios** | Borde que se enciende al pasar el ratón y foco con el anillo cian de siempre | `--foco` |
| **Tablas** | Cabecera con degradado y filete de marca, fila que se enciende | `--capa-grade`, `--degradado-marca` |
| **Diálogos** | Filete de neón de 3 px arriba y sombra flotante: la marca también en los cuadros | `--degradado-marca`, `--sombra-flotante` |
| **Editor musical** | Mismo brillo superior en sus botones, sin invadir su tema (que es a propósito más plano, como Audacity) | `background-image` con `!important` solo en la imagen |
| **Detalles** | Versión en pastilla, `hr` con degradado, halo en el tema claro también | — |

---

## 2. Lo que NO se ha tocado

- **Ni una línea de JavaScript.** Todo el comportamiento, los motores de audio,
  los menús, la retirada de pistas, el manual y los proyectos siguen igual.
- **La estructura del HTML.** No se añadió ni un elemento: los adornos salen de
  `::before`/`::after` y de propiedades de fondo.
- **Los 4 PDF del manual** y su selector de idioma.
- **Los estilos existentes**: las reglas nuevas van al final de la hoja y, donde
  redefinen algo, es una propiedad suelta (fondo, sombra, borde), nunca la
  estructura.
- **Producción** (v13.6.1).

---

## 3. Contraste: medido, no supuesto

Todos los pares nuevos están medidos con `herramientas/contraste_tokens.py`
(sobre `replica/design/tokens.json`, 29 parejas): **0 fallos AA**.

| Par nuevo | Oscuro | Claro |
|---|---|---|
| Texto sobre la tarjeta con degradado (arriba / abajo) | 15,28 · 13,46:1 | 17,26 · 16,24:1 |
| Texto suave sobre la tarjeta (arriba / abajo) | 7,78 · 6,86:1 | 6,34 · 5,97:1 |
| Blanco sobre el botón (extremo claro / oscuro del degradado) | 6,01 · 8,61:1 | 6,50 · 8,80:1 |
| Pastilla `ok` | 7,63:1 | 4,77:1 |
| Pastilla `aviso` | 7,94:1 | 4,91:1 |
| Pastilla `mal` | 5,24:1 | 5,02:1 |
| Pastilla `info` | 6,36:1 | 4,75:1 |
| Texto sobre la fila iluminada | 12,42:1 | 14,02:1 |

Un detalle honesto: los tintes del tema claro se bajaron (aviso 10 %→7 %, error
9 %→6 %) porque con más alpha el coral sobre rosa llegaba a **4,49:1**, justo por
debajo de AA. Ahora están en 4,91 y 5,02.

---

## 4. Accesibilidad y buen comportamiento

- **`prefers-reduced-motion: reduce`**: se anulan transiciones, animaciones y
  desplazamiento suave en toda la hoja. El hover que levanta la tarjeta también.
- **`@media print`**: sin halos ni barra lateral, tinta negra, tarjetas planas.
- **Foco visible**: el anillo cian de 2 px de antes, ahora también en `.nav-btn`,
  `.chip` y enlaces.
- **La marca nunca queda invisible**: el nombre en degradado está dentro de
  `@supports (-webkit-background-clip: text)`; si el navegador no lo soporta, se
  queda el color plano que había antes.
- **Los adornos no roban clics**: `pointer-events: none` en el halo y los
  `::before/::after` son decorativos.

---

## 5. Pruebas

- `verificar.py` completo: **0 fallos**, 109 comprobaciones en verde (editor en
  los dos temas, retirar pista, manual, 5 viewports, 4 PDF, i18n 2439 claves y
  0 sin definir).
- `herramientas/contraste_tokens.py replica/design/tokens.json`: **0 fallos AA**.
- `herramientas/capturas_identidad.mjs`: capturas reales en Chrome, tema claro y
  oscuro, 6 secciones, **0 excepciones de consola**.
- El cuadro de «retirar pista» fotografiado con el filete de neón y los tres
  botones (Sí / No / Cancelar).

## 6. Reversión

Todo está en un único sitio: **el bloque final de `css/estilo.css`** (desde
«CAPA DE PRESENTACIÓN v2» hasta el final del fichero) y los tokens nuevos de
`:root` / `:root[data-tema="dia"]`. Borrar ese bloque devuelve la aplicación a
su aspecto anterior sin tocar nada más. Copia de seguridad y hashes en
`backups_locales/`.
