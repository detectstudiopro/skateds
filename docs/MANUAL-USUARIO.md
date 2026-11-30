# Manual de usuario — integración en SkateDS

**Estado:** integrado en local (v14.1.1). Producción: **no modificada**.

## Dónde está

| En el proyecto | En la app servida | Qué es |
|---|---|---|
| `manual/index.html` | `/manual/index.html` | el manual interactivo (4,2 MB, un solo fichero) |
| `manual/pdf/manual_{es,ca,gl,eu}.pdf` | `/manual/pdf/…` | los cuatro PDF (17 MB) |
| `capturas/pantalla_*.png` | `/capturas/…` | las 13 capturas que usan los 481 marcadores |

**`capturas/` va al lado de `manual/`, no dentro.** El HTML del manual pide las
imágenes con `../capturas/…`; dejándolas como carpeta hermana se sirve tal cual,
**byte a byte el original** (SHA-256 `be60c41b21814bc1`), sin reescribir ni una
ruta ni regenerar nada. `manual/pdf/` es nuestro: el HTML del manual no enlaza
los PDF (su HTML es interactivo y no lleva esos enlaces), así que se ofrecen
junto al botón, en el mismo estilo de la barra.

## Cómo se abre

- Barra lateral → **📖 Manual** (`#nav-manual`). Abre `/manual/index.html` en una
  pestaña nueva (`window.open` con `noopener`): la app no se recarga, así que el
  proyecto, el editor y la reproducción no se tocan.
- Bajo el botón, un bloque con los cuatro PDF (`#nav-manual-pdf`), oculto hasta
  que se pulsa su título, para no estorbar en la barra.
- **No es una sección**: no lleva `data-seccion`, y el bucle que conecta las
  pestañas lo salta expresamente para no llamar a `navegar(undefined)`.

## Idiomas

- El manual tiene su propio selector (ES/CA/GL/EU) y guarda la elección en
  `localStorage['mds_manual_idioma']`.
- Al pulsar el botón, la app escribe esa misma clave con su idioma actual
  (`MDS.i18n.actual`), que es justo la que el manual lee al cargar. Resultado:
  **arranca en el idioma de SkateDS** y a partir de ahí manda el selector del
  manual, que persiste.
- **No se toca `mds_idioma`** ni el sistema general de idiomas: este botón no
  cambia el idioma de la música, la voz ni el proyecto.

## Acceso y seguridad

- El manual se sirve **con sesión**, como el resto de la app: sin sesión, el
  servidor redirige a la pantalla de entrada (misma regla que ya había; no se ha
  abierto ninguna ruta nueva). No introduce restricciones de administrador: lo
  ven Free, Pro y Admin por igual.
- El service worker trata `/manual/…` y `/capturas/…` como **red** (no cachea),
  y la apertura del manual como navegación (red primero). Nada de copias viejas.

## Qué se copió y qué no

Copiado: `HTML/manual_interactivo.html`, `PDF/`, `capturas/`.
**No copiado**, porque no forma parte de la experiencia del usuario:
`datos/`, `traducciones/`, `recursos/capturas-pdf/` (sirve al generador de PDF) y
`DOCUMENTACION/*.py`.

El paquete de entrega (`outputs/MANUAL_SKATEDS/`) **no se ha modificado**.

## Limitaciones que se conservan (no resueltas)

- El manual se hizo con capturas de **v12.2.1**. La app ha avanzado; el propio
  manual lo declara y documenta las novedades por código en su última sección.
  No se ha ocultado ni eliminado esa advertencia.
- Cinco controles del Editor musical tienen marcadores anclados al borde
  inferior de su captura.
- **Safari no está validado**: las pruebas E2E se han hecho con Chrome. No se
  afirma que funcione en Safari.

## Mantenimiento

- **Actualizar el contenido**: se regenera el paquete (`DOCUMENTACION/LEEME.md`
  del paquete) y se copian de nuevo `manual/index.html`, `manual/pdf/` y
  `capturas/`. Si alguna vez se cambia la estructura, hay que regenerar el HTML
  con el prefijo de rutas correcto (`generar_html.py '<prefijo>' …`).
- **Desplegar**: `subir.sh` ya incluye `manual` y `capturas` en
  `CARPETAS_CODIGO`, así que suben con lo demás.
- **Prueba**: `herramientas/manual_e2e_prueba.mjs` (Chrome headless) y
  `verificar.py → revisar_manual_e2e`.
