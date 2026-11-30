# Pasada v15.2.1 → v15.3.1 — iconos, i18n y manual integrado

**Fecha:** 2026-11-07 · **Local:** v15.3.1 · **Producción:** v13.6.1 (sin tocar)

Cinco cosas pedidas, las cinco hechas y comprobadas en el navegador. Todas las
pruebas automáticas siguen en verde (`verificar.py`: 0 fallos).

---

## 1. «Veuresion 15.2.1» en catalán

**Causa:** las etiquetas de la versión estaban mal traducidas en los diccionarios:
`nav.version` valía `"Veuresion"` en catalán y `"Bertioa"` en euskera (textos
automaticos sin revisión).

**Corregido:** `"Versió"` (ca) y `"Bertsioa"` (eu). Comprobado en los cuatro
idiomas: `Versión / Versió / Versión / Bertsioa` sobre `15.2.1`.

## 2. El desplegable de IA no se traducía

**Causa:** el selector de proveedor de IA se construía en `js/app.js` con los
textos escritos en español (`"Auto (elige la que responda)"`, `"Operativa"`,
`"En pruebas"`, `"No disponible"`, el guion y el separador).

**Corregido:** 11 claves nuevas en los cuatro diccionarios (`ia.selAuto`,
`ia.selGroq`, `ia.selVireonix`, `ia.selFreellmapi`, `ia.selOpencode`,
`ia.estOperativa`, `ia.estPruebas`, `ia.estSinverificar`, `ia.estCaida`,
`ia.selGuion`, `ia.selSeparador`) y el selector las usa. Un proveedor caído sigue
viéndose (desactivado), ahora en su idioma.

## 3. El manual interactivo, integrado

**Lo que estaba:** unas capturas con botones numerados encima y un panel flotante.
Funcionaba, pero se leía como un añadido, no como documentación.

**Lo que se ha hecho** (todo aditivo, sin tocar el `DATA` ni los PDF):

1. **El manual se viste como la aplicación.** Lee la MISMA clave de tema
   (`mds_tema`, mismo origen) y aplica `data-tema="dia|noche"`, con una paleta
   noche nueva calculada sobre los mismos tokens que `css/estilo.css`. Antes el
   manual era solo claro: era la única pantalla que no seguía al modo.
2. **Los mismos iconos.** El juego SVG propio de la barra (`js/iconos.js`) está
   copiado en el manual y se usa en el índice y en cada cabecera de sección: el
   manual y la app hablan con los mismos dibujos.
3. **Presentación de documentación de verdad:** título de sección con la escala
   display y la barra de la marca, índice con el filete de neón, fichas con
   degradado y brillo que se elevan al pasar el ratón, campos con etiqueta en
   versalitas, y la captura como figura enmarcada (los marcadores siguen
   funcionando igual).
4. **Nada se ha perdido:** buscador (90 resultados en la prueba), cuatro idiomas,
   marcadores, panel de detalle, enlaces a PDF, «ocultar fichas» y la versión de
   impresión (nueva: documento limpio sin barra ni paneles).

**Comprobado:** 489 fichas, 26 iconos SVG, 0 emojis en los iconos, buscador con
resultados, 0 excepciones, en tema día y noche.

## 4. La app, más fresca

- **Títulos de sección** a la escala `display` (38 px, peso 800) que estaba
  definida en los tokens y sin usar, con una banda de luz detrás y la barra de la
  marca más larga (72 px) y con halo.
- **Tarjetas** con radio xl (20 px): más amables, menos «tablero».
- **Botones** con radio medio, peso 600 y filete de 3 px.
- **Campos** más altos, con `cursor: pointer` en los desplegables.
- **Pestañas** con el nombre en peso 700 cuando están activas.

## 5. Iconos propios, menos encasillados

Nuevo fichero `js/iconos.js`: 15 iconos SVG dibujados a mano (trazo 1,7 px,
remates redondos, `currentColor`), que sustituyen a los emojis de la barra.
No son los de siempre a propósito:

| Sección | Dibujo | En vez de |
|---|---|---|
| Proyecto | carpeta con una onda que arranca | 📁 carpeta |
| Reglamento | documento con un sello circular | 📜 pergamino |
| Música | altavoz del que salen ondas | 🎧 cascos |
| Biblioteca | discos apilados | 📚 libros |
| Multipista | tres carriles con ondas distintas | 🎼 pentagrama |
| Editor musical | barras de nivel sobre regla | 🎵 nota |
| Compositor | modulo de ondas (sintetizador) | 🎼 pentagrama |
| Análisis | dial con aguja | 📈 gráfica |
| Composición | dos bloques que se unen | ✂️ tijeras |
| Validación | escudo con la marca dentro | ✅ check suelto |
| Coreografía | figura de patinaje en línea continua | 🩰 zapatillas |
| Mapa energía | mapa de calor | ⚡ rayo |
| Resultado | podio con copa | 🏁 bandera |
| **Manual** | pantalla con ondas (documentación viva) | 📖 libro |
| Admin | consola de mezclas | 🛠 engranaje |

Incluye el de **Manual**, que era el único que no tenía. El emoji se ha quitado
también de las etiquetas de los diccionarios (14 claves × 4 idiomas), porque el
dibujo ya lo dice.

---

# Añadido después (misma pasada): barra homogénea y mapa conceptual

## 6. «Métodos de acceso», «Cerrar sesión», IA y PDF, todos del mismo lenguaje

- **Métodos de acceso / Cerrar sesión:** eran dos botones `mini` sueltos al pie
  de la barra, con otro tamaño y otro color que las pestañas. Ahora son
  `.nav-btn` iguales que las demás (icono de llave y de puerta, mismo riel,
  mismo hover, mismo foco), dentro de un pie con separador.
- **El selector de IA:** usaba colores escritos a mano (`#12141a`, `#39415a`…
  de la versión antigua). Ahora usa los tokens `--panel2`, `--borde`, `--radio-sm`
  y el foco cian, y mide lo mismo que Idioma y Modo (90 px).
- **«Manual en PDF»:** era una fila de cuatro enlaces sin decir qué era. Ahora
  es una ficha con icono de PDF (rojo, como se espera), título traducible y los
  cuatro enlaces en pastilla, cada uno con su clave (`nav.pdfEs`…).

## 7. El mapa conceptual (la «lupa» de la barra)

Nueva sección **«Mapa de la aplicación»**, accesible desde la barra con un icono
de lupa propio (lente con tres nodos dentro, no el círculo de siempre).

| Pieza | Qué muestra |
|---|---|
| **Camino recomendado** | Proyecto → Música → Editor musical → Validación → Resultado, numerado y con flechas: por dónde empezar quien entra por primera vez |
| **Cuatro fases** | 1 · Empezar · 2 · Trabajar la música · 3 · Consultar · 4 · Cerrar el programa |
| **15 tarjetas** | Cada pieza con su icono, su nombre (las claves `nav.*` que ya existían) y una línea de «para qué sirve» |
| **Siempre a mano** | Admin y Manual, que no son una sección del camino sino apoyo |

**Cómo está hecho para que no se rompa:**
- Los nombres salen de `nav.*`: **no se duplica ni un texto** traducido.
- Solo se añaden 23 claves nuevas por idioma (`mapa.*`), las descripciones.
- Cada tarjeta es un `<button>` real → teclado, foco visible, `navegar()` al
  pulsar (comprobado: pulsar «Resultado» lleva a `#sec-resultado`).
- El módulo es nuevo y aislado: `js/mapa.js`, que pinta `#mapa-contenido`.
- Repinta al cambiar de idioma con el resto de la app (comprobado en es/ca/eu).

**Comprobado:** 15 tarjetas, 15 descripciones rellenas, 5 pasos, 4 fases, 20
iconos, 0 excepciones, tres idiomas y la navegación al pulsar.

---

## Archivos tocados

| Fichero | Qué |
|---|---|
| `js/iconos.js` | **nuevo**: los 15 iconos SVG |
| `index.html` | barra con `<span class="ico" data-ico="…">` + texto traducible; carga `js/iconos.js` |
| `js/i18n/dic_{es,ca,gl,eu}.js` | versión corregida (ca/eu), 11 claves del selector de IA, emojis fuera de las etiquetas de la barra |
| `js/app.js` | selector de IA internacionalizado |
| `css/estilo.css` | bloque 16 (iconos) y 17 (más fresco: display, radios, botones, campos) |
| `manual/index.html` | tema día/noche, iconos SVG, presentación de documentación, impresión |
| `js/mapa.js` | **nuevo**: el mapa conceptual (fases, camino, tarjetas) |
| `index.html` | sección `#sec-mapa`, botón de la lupa, pie de barra homogéneo, PDF con icono |
| `css/estilo.css` | bloques 18 (barra homogénea) y 19 (mapa conceptual) |
| `replica/design/components.md`, `tokens.css` | documentados los iconos y la capa nueva |

## Preservado

Funciones, motores, proyectos, datos, los 4 PDF del manual y su selector de
idioma, y producción (v13.6.1). Los emojis se han quitado **solo** de las
etiquetas de la barra (`nav.*`), no del resto de los textos.

## Pruebas

`verificar.py`: **0 fallos** (ver `/tmp/verificar_v4.txt`). Capturas reales de
las 6 secciones en los dos temas, manual en los dos temas, buscador, 4 idiomas y
0 excepciones de consola.

## Reversión

Todo está en sitios concretos: `js/iconos.js` (borrar), el bloque 16-17 de
`css/estilo.css` (borrar), la capa v3 de `manual/index.html` (borrar) y las
etiquetas de `nav.*` en los diccionarios (recuperar de la copia). Copias con
SHA-256 en `backups_locales/`.
