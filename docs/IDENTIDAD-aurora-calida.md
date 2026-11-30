# Identidad aplicada — «Aurora cálida» y «Aurora suave» (v15.4.1 → v15.5.1)

**Fecha:** 2026-11-07 · **Local:** 15.4.1 · **Producción:** v13.6.1 (sin tocar)

La propuesta **09 · Aurora cálida** del escaparate (`propuestas/index.html`),
elegida entre las diez. Ya está aplicada sobre la aplicación real, no sobre una
maqueta.

---

## La idea en una frase
**Base fría de cristal (Aurora) + acción cálida naranja→magenta (Sunset).**
Lo que descansa es frío y técnico; **lo que actúa es cálido**. El día y la noche
son dos cosas distintas, no el mismo color con otro brillo.

## Las cinco reglas que la gobiernan
1. **El degradado cálido es la MARCA, no un color de estado.** Va en: el nombre
   «SkateDS», el filete bajo el logo, la barra bajo el título de sección, el tick
   de cada tarjeta, el subrayado de la pestaña activa y el filete de los botones.
2. **Lo que se pulsa lleva color SÓLIDO** (naranja `#ff7a3d`), nunca degradado:
   sobre un degradado no se puede garantizar el contraste en todo el recorrido.
3. **Sobre el naranja va texto OSCURO** (`--sobre-acento`, 6,88:1). El blanco
   sobre naranja se queda en 2,5:1: por eso los botones dejaron de llevar
   `color:#fff` fijo.
4. **El cian se reserva para los detalles**: iconos de sección, foco visible y
   halos fríos. Es lo que evita que la app pierda su parte técnica.
5. **Día y noche son dos cosas distintas.** De día es crema y luminoso; de noche
   es cristal oscuro con halos.

## Los valores

| Token | Noche | Día | Para qué |
|---|---|---|---|
| `--fondo` | `#0a0a14` | `#fff7f2` | lienzo |
| `--panel` | `#14141f` | `#ffffff` | tarjetas |
| `--panel2` | `#1c1c2b` | `#fff1e9` | segunda superficie |
| `--borde` | `#332b3d` | `#f3d9cc` | bordes generales |
| `--borde-input` | `#8a7a98` | `#8f6252` | frontera de campos (**AA**) |
| `--texto` | `#f2f3f8` | `#221125` | texto |
| `--suave` | `#a2a5bd` | `#6b4a5e` | texto secundario |
| `--acento` | `#ff7a3d` | `#ff7a3d` | **lo que se pulsa** |
| `--sobre-acento` | `#22102c` | `#221125` | texto encima del acento |
| `--acento-texto` | `#ffb3cd` | `#a0115a` | enlaces y marca legible |
| `--acento2` | `#22d3ee` | `#0a7c8c` | cian: detalles y foco |
| `--degradado-marca` | naranja→coral | naranja→magenta | barras y filetes |

## Qué se ha tocado
- **`css/estilo.css`**: los valores de `:root` (noche) y de `:root[data-tema="dia"]`
  (día), y un bloque nuevo (el 20) que cambia `color:#fff` por
  `color: var(--sobre-acento)` en botones, pestañas, chips, menús del mapa,
  números de ficha y herramientas del editor musical.
- **`manual/index.html`**: la misma paleta en sus dos modos (`:root` y
  `[data-tema="noche"]`) más las reglas de contraste (números, marcadores,
  botón activo).
- **`replica/design/`**: `tokens.json` (roles nuevos), `tokens.css` regenerado y
  `components.md` con las cinco reglas.
- **`version.txt`, `index.html`, `sw.js`**: 15.3.1 → **15.4.1**.

No se ha tocado **ni una línea de JavaScript de la aplicación** ni la estructura
del HTML: todo son valores de variables y cinco reglas nuevas.

## Contraste
`herramientas/contraste_tokens.py replica/design/tokens.json` → **23 parejas,
0 fallos AA**. El único ajuste que hizo falta sobre el escaparate: el borde de
los campos en día subió de `#a87a68` a `#8f6252` para cumplir también sobre la
tarjeta blanca (5,20:1).

## Reversión
Copia completa previa en `backups_locales/pre_aurora_calida/` (estilo.css,
manual/index.html, index.html, version.txt). Restaurar esos cuatro ficheros
devuelve la aplicación a la identidad anterior («Neón sobre hielo»).


---

# Segunda vuelta: «Aurora suave» (v15.5.1)

**Por qué se cambió:** usándola de verdad, el naranja→magenta saturado de
«Aurora cálida» cansa. El usuario lo reportó: «quedan demasiado violentos a la
vista».

**Qué se conservó de la anterior:** el *lenguaje* —el degradado como marca, el
cristal, los halos, día y noche distintos— y la medida: todo va con contraste
medido.

**Qué cambió:** la paleta. Los colores pasan a **suaves** (violeta y lila) y el
acento es un degradado **violeta → magenta** con **texto blanco** encima.

| | «Aurora cálida» (v15.4.1) | «Aurora suave» (v15.5.1) |
|---|---|---|
| Noche | #0a0a14 (azul casi negro) | **#0e0b1a** (azul-violeta) |
| Día | #fff7f2 (crema) | **#f7f4fd** (lila muy claro) |
| Acento | naranja #ff7a3d (texto oscuro) | **violeta #7c4dff** (texto blanco) |
| Segundo | coral #ff4d8d | **magenta #9333ea** |
| Detalle/foco | cian #22d3ee | **lila #c084fc** |
| Botones | naranja→coral | **violeta→magenta** |

**Medido (blanco sobre el degradado, los dos extremos):**
- noche: 4,81:1 y 5,38:1 · día: 5,70:1 y 6,32:1 → AA en todo el recorrido.

## Las tres correcciones que salieron con ella
1. **Biblioteca ilegible:** estados y procedencia con colores fijos de oscuro
   (1,4–2,6:1 sobre blanco). Ahora tokens del tema.
2. **Menús de Multipista como botones:** los títulos se tiñeron con el bloque de
   botones. Ahora son rótulos y el desplegable tiene aspecto de menú de sistema.
3. **El Mapa primero:** pasó de estar al final de la barra (junto a Admin) a ser
   la primera pestaña.


---

# Tercera vuelta: «Aurora suave» + holgura (v15.5.1)

**Qué pedía el usuario:** «queda todo muy pegado y compactado, es muy feo» y
«los botones y pestañas los quiero como en Sunset, redondeados».

## Lo que se hizo
1. **Colores suaves:** el acento pasa a **violeta → magenta** con texto blanco;
   el naranja saturado desaparece.
2. **El punto «estudio»** que el usuario pidió conservar: el **cian frío**
   (`#22d3ee` de noche, `#0e7490` de día) en iconos de sección, marcas, avisos
   informativos y foco; el **cristal** (brillo interior frío) en tarjetas,
   paneles y diálogos; el degradado de la marca es **violeta → cian**.
3. **Forma amigable:** botones, pestañas, campos y pestañas de barra en
   **pastilla** (radio 999), tarjetas a radio 22, letra peso 700 y títulos a
   34 px/800 con letra apretada.
4. **HOLGURA (lo principal):**
   - escala `--esp-*` ampliada un paso (5/10/14/20/26/32/40/52/64/80);
   - botones separados 14 px y más altos (13×24);
   - tarjetas con 32 px de relleno y 28 px de margen;
   - **los cuadros interiores van en transparente**: con tarjeta dentro de
     tarjeta la pantalla parecía un tablero. Ahora solo marca el borde y la
     página respira;
   - índice, resultados y diálogos también con más aire.

## El fallo que apareció y se corrigió
Los tokens `--radio-pastilla` y `--radio-xl` se perdieron al reescribir los
bloques de color: `border-radius: var(--radio-pastilla)` quedó **inválido** y el
navegador lo descartó en silencio (radio 0, botones cuadrados). Restaurados y
verificados uno por uno en el navegador: botón 999 px, campo 999 px, tarjeta
22 px, peso 700.
