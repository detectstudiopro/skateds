# Manual interactivo v4 — documentación de verdad, una pantalla a la vez

**Fecha:** 2026-11-07 · **Local:** v15.3.1 · **Producción:** v13.6.1 (sin tocar)

El manual se ha rehecho **en la forma**, no en el contenido ni en lo que hace.
Nada de lo que funcionaba se ha perdido; se ha comprobado una por una.

---

## 1. El problema de antes

El manual eran 14 secciones **una detrás de otra** en una página de más de
15.000 px. Cada sección empezaba con una **captura a 2880×2200** con 20–30
botones numerados encima, y la documentación estaba debajo. Se leía como un
conjunto de pantallas con chinchetas, no como un manual: para leer tres apartados
había que recorrer media aplicación.

## 2. Lo que hay ahora

### Una pantalla a la vez
Solo se ve **una sección**, como las pantallas de una aplicación:

- **Barra de arriba fija** con el icono y el nombre de la sección, el contador
  (**3 / 14**), ‹ Pantalla anterior · Pantalla siguiente ›, el botón de la
  captura y el índice.
- **Anterior/Siguiente** con el nombre de la sección a la que se va.
- **Teclado**: flechas ← → para pasar de pantalla, Escape para cerrar la luz.
- **Dirección compartible**: `#/musica` abre esa pantalla. Al entrar por el
  «Manual» se abre la que toque (o la primera).

### La captura deja de mandar
La captura baja al final de la pantalla y se abre en una **luz a pantalla
completa** (botón «Ver la captura a pantalla completa», o la barra de arriba).
Los marcadores son **los mismos botones de siempre** —se mueve el nodo real, no
una copia—, así que siguen abriendo su ficha. Se cierra con ✕, con Escape o con
un clic fuera.

### La ficha se lee como documentación
- Nombre en negrita con su número, «Dónde está» en una caja bajo el nombre (es
  lo primero que se busca cuando no sabes qué es un botón) y los siete campos
  con su etiqueta en versalitas.
- Al llegar del buscador o de un marcador, la ficha se **marca** un par de
  segundos para que se encuentre.

### La portada y el índice
El índice mantiene sus iconos y ahora marca la sección que estás viendo.

## 3. Lo que NO se ha perdido (comprobado)

| Función | Antes | Ahora |
|---|---|---|
| Secciones | 14 | **14** (una visible, las 14 en el DOM) |
| Fichas | 489 | **489** |
| Marcadores | 481 | **481**, y abren su ficha desde la luz |
| Buscador | 90 resultados en la prueba | **90**, y llevan a la pantalla y marcan la ficha |
| Cuatro idiomas | sí | **sí**, incluidos los textos nuevos de la barra |
| Panel de detalle | sí | **sí** |
| Cuatro PDF | sí | **sí, intactos** (256k / 236k / 234k / 250k caracteres de texto) |
| Imprimir | sí | **sí**: en impresión salen las 14 secciones, una por página |
| Móvil | sí | **sí** (la prueba E2E lo comprueba) |
| Tema día/noche | sí | **sí** |
| Consola | limpia | **limpia** (0 excepciones en todas las pruebas) |

## 4. Pruebas ejecutadas

- `herramientas/manual_e2e_prueba.mjs`: **exit 0** — login, 14 secciones,
  481 marcadores, 489 fichas, 13 capturas cargadas, 4 idiomas, 4 PDF, móvil,
  consola limpia, sin recursos fallidos (salvo el favicon, que no existe).
- `herramientas/manual_pdf.mjs --solo-comprobar`: **4 PDF correctos, 0 fallos**.
- Impresión comprobada con Chrome: **14 de 14 secciones visibles** y el PDF de
  prueba sale con todo el texto (315.147 caracteres).
- Prueba propia del rediseño: 1 sección visible de 14, barra con «1 / 14»,
  siguiente/anterior, luz con 20 marcadores vivos, cierre y vuelta de la
  captura a su sitio, buscador con ficha destacada, catalán en la barra.
- Contraste sin cambios (el manual usa los tokens medidos de la app).

## 5. Archivos tocados

Un solo fichero: **`manual/index.html`**. Todo está en su `<style>` (la capa v4)
y en su `<script>` (la navegación por pantallas). Copia de seguridad previa:
`backups_locales/manual_pre_profesional/index.html` (SHA-256 verificado).

## 6. Reversión

Restaurar `manual/index.html` desde la copia. Los PDF no dependen del HTML para
nada más que para generarlos, y están intactos.
