# Ventanitas del navegador — clasificación (§7.1)

`alert()`, `confirm()` y `prompt()` del navegador bloquean la ventana, no se
pueden traducir y no sirven para nada que necesite estado en la página. El
encargo pidió **clasificar antes de sustituir** y **no hacer sustitución
masiva**. Este documento es esa clasificación y el punto exacto donde se
queda el trabajo.

## 1. Recuento real

Método: se quitan comentarios y literales de regex y se cuentan las llamadas
(`herramientas/i18n_auditoria.py` sirve de base; la comprobación se puede
repetir con cualquier scanner).

| fichero | `alert` | `confirm` | `prompt` | total |
|---|---:|---:|---:|---:|
| `js/app.js` | 31 | 6 | 0 | **37** |
| `js/motores/roles.js` | 0 | 1 | 0 | **1** |
| `js/motores/admin_datos.js` | 0 | 1 | 0 | **1** |
| **total vivo hoy** | **31** | **8** | **0** | **39** |

> **Recontado 2026-10-08 (v2.42.3)** con este mismo método (escáner que quita
> comentarios y literales; los `window.confirm()` de los fallbacks cuentan,
> como contaban). El total pasó de **43 a 39**: en `app.js` ya no están el
> `prompt` de «Abrir…» (convertido el 06-10, §3-bis) ni **tres `alert`** que
> aparecían en el recuento original y hoy no están en el código. **No se ha
> añadido ninguna ventanita nueva** desde entonces. Los números por tipo del
> cuadro original no vuelven a cuadrar: este recuento es el que manda.

Los dos `confirm()` que quedan en `roles.js` y `admin_datos.js` **no son
deuda**: son la red de seguridad de `confirmarAdmin()` y `confirmar()`. Solo
se ejecutan si la caja de la página no está pintada (pantalla de admin no
abierta), para no perder la confirmación en pantalla. Nunca deberían
ejecutarse.

### De dónde salen los números del encargo

El encargo hablaba de **69** = **63 llamadas reales** + **6 menciones en
comentarios**. La cuenta cuadra:

| | originales | convertidas | hoy |
|---|---:|---:|---:|
| `roles.js` (pantalla Admin: backup, proyectos, capa, config, SMTP) | 14 (10 `alert` + 4 `confirm`) | 13 | 1 (fallback) |
| `admin_datos.js` (nombres, reglas, temporadas) | 8 (5 `alert` + 1 `prompt` + 2 `confirm`) | 7 | 1 (fallback) |
| `app.js` | 41 | 0 | 41 |
| **total** | **63** (49 `alert` · 12 `confirm` · 2 `prompt`) | **20** | **43** |

Las menciones en comentarios eran 6 en la auditoría inicial; hoy se ven 8
porque este trabajo añadió comentarios que explican el cambio (`alert()`,
`prompt()`, `confirm()` citados al describir lo que se hizo).

## 2. Los 20 ya convertidos (hecho, verificado en navegador)

Pantalla de **Administración entera**, sin ventanitas:

| sitio | antes | ahora |
|---|---|---|
| backup (probar / copia / restaurar) | `alert` + `confirm` | caja `#admin-aviso-general` + `confirmarAdmin()` |
| proyectos (Ver / Borrar / Borrar todo / diagnosticar) | `alert` + `confirm` | `avisoAdmin()` + `confirmarAdmin()` |
| capa de reglas (cargar / quitar / guardar) | `alert` + `confirm` | `avisoAdmin()` + `confirmarAdmin()` |
| config / SMTP / licencia | `alert` + `confirm` | `avisoAdmin()` + `confirmarAdmin()` |
| banner «pro» (activar) | `alert` | `avisoAdmin("pro-aviso-banner")` |
| `admin_datos.js`: nombres / reglas / temporadas | `alert` + `prompt` + `confirm` | cajas `#nom-aviso`, `#reglas-aviso`, `#tmp-aviso` + `aviso()` + `confirmar()` |

Puntos que hacen falta saber:

- `avisoAdmin()` estaba anidada dentro de `refrescarAdmin()`, por eso
  `pintarBackup`/`pintarSMTP`/`activarPro` no podían usarla → subida al
  ámbito del módulo.
- El `prompt` de «ID de la regla» pasó a un **input en línea**
  (`#regla-nuevo-id`) con la **misma condición exacta**: sin ID no se añade,
  igual que antes al cancelar el prompt.
- El diagnóstico «Probar» une las marcas con `" · "` porque en un `<p>`
  escapado los `\n` no se ven.
- El resumen/error que devuelve el servidor (`✅`/`❌`) **no se traduce**: es
  dato, no texto de interfaz.
- Todo texto nuevo pasa por `T(clave, variables, reserva)` y está en
  es/ca/gl/eu (29 claves nuevas en §7.1).

Comprobado en el navegador de pruebas (8645), con la sesión en **catalán**:
avisos en página, confirmación en página con «Sí / Cancel·lar», input en
línea, **0 errores de consola**.

## 3. Los 37 que quedan (todos en `js/app.js`) — recontado 2026-10-08

> Los **totales por grupo y los números de línea** de la tabla siguiente son
> del 06-10 y están desplazados (desde entonces se quitaron tres `alert`);
> **se regeneran con el escáner al retomar este bloque**. Los grupos, su
> finalidad y la infraestructura de cada pantalla siguen siendo los mismos.

| grupo | nº | líneas | finalidad | ¿entrada? | infraestructura en esa pantalla |
|---|---:|---|---|---|---|
| **A. Precondiciones** | 9 | 1883, 2431, 2478, 2545, 4676, 6408, 6411, 7321, 7384 | «Crea primero un proyecto», «Elige un tema», «No hay proyectos guardados» | no | solo `#estado-proyecto` (línea de estado del pie) |
| **B. Errores de operación** | 16 | 1927, 2295, 2305, 2319, 2322, 2326, 2436, 2446, 2458, 2472, 4682, 6420, 7143, 7168, 7296, 7308 | compartir, hoja oficial, exportar, guardar/importar JSON | no | no hay caja en Proyecto/Resultado/Compartir |
| **C. Validaciones de entrada** | 9 | 2666, 4758, 4789, 6501, 6601, 6606, 6610, 7087, 7137 | «El final tiene que ser mayor que el inicio», «Sin material suficiente», «Indica el inicio en segundos» | no | parcial: el **editor** sí tiene `#editor-avisos` |
| **D. Confirmaciones destructivas** | 6 | 2296, 2608, 2616, 6513, 7329, 7488 | compartir, quitar/borrar música, quitar fragmento, borrar todos, cerrar sesión | no (sí/no) | no hay infraestructura de confirmación fuera de Admin |
| ~~**E. Selección**~~ | ~~1~~ | — | «Abrir…» pedía escribir el número del proyecto | sí | — **HECHO 2026-10-06 (13/18)**: los proyectos se listan en página, con nombre, fecha y botones `Abrir` / `Borrar`. Quedan 37 diálogos (31 `alert` + 6 `confirm`) en los grupos A–D (recontado 2026-10-08) |

### Por qué no se han convertido todavía

1. **No existe una caja de aviso global en las pantallas principales.** Solo
   hay `#estado-analisis`, `#estado-ia`, `#estado-proyecto`,
   `#estado-reglamento-nav` (líneas de estado) y cajas de sección
   (`#editor-avisos`, `#biblioteca-avisos`, `#restablecer-aviso`) que solo
   existen en esas secciones. Decidir **dónde se ve** cada mensaje es una
   decisión de producto/visual, y el encargo prohíbe rediseños visuales y
   §23 prohíbe tocar sin necesidad → **documentado, no inventado**.
2. **Fuera de Admin no hay infraestructura de confirmación.**
   `confirmarAdmin()` y `confirmar()` viven en los módulos de Admin.
3. **«Abrir…» con `prompt` cambia el comportamiento** (hoy: número escrito;
   después: listado en página). Eso ya es cambiar UX de una pantalla
   completa → decisión de producto.
4. **§7.1 pide «sustituciones progresivas y pequeñas»**: este bloque es el
   trozo pequeño con infraestructura real (Admin) y está hecho y verificado.
   El siguiente trozo natural es el **editor** (`#editor-avisos` ya existe),
   grupo C, cuando se decida el criterio de aviso.

## 3-bis. Lo convertido el 2026-10-06 (13/18): «Abrir…» sin `prompt`

El `prompt` de `listaProyectos()` era el caso más claro de los 41: no era un
error, era un **acertijo**. La ventana pedía escribir el **número** del proyecto
(«1) … 2) … 3)») con la lista pegada dentro, sin poder ordenar, buscar ni
volver atrás. Además es el `prompt` que el encargo señalaba como el patrón
vetado («Escribe aquí: 1,2»).

| antes | ahora |
|---|---|
| `prompt()` del navegador con la lista como texto | `#caja-proyectos-guardados` con `#lista-proyectos` |
| escribir el número | un botón **Abrir** por proyecto |
| nada | **Borrar** con segunda pulsación en el mismo botón |
| — | temporada, reglamento elegido y «N tema(s) en este equipo» en cada fila |
| — | fecha legible (`06/10/2026 · 16:26`), no la marca cruda del navegador |
| — | sin proyectos: aviso **en la caja**, no `alert()` |

**Decisiones y límites:**

- **No hay confirmación modal para «Borrar».** Fuera de Admin no existe
  infraestructura de confirmación, y el diseño definitivo de
  `[Sí, continuar] [No, cancelar]` está APARCADO a la espera de decisión de
  producto. La doble pulsación es reversible, no tapa la aplicación y se puede
  dejar sin hacer nada más.
- **No se ha tocado nada más de esa pantalla.** Abrir un proyecto sigue
  haciendo exactamente lo que hacía.
- `MDS.proyecto.borrar()` devuelve `true/false`, no el nombre: el nombre se
  saca **antes** de borrar, porque después ya no está en ninguna parte.
- 10 claves nuevas en es/ca/gl/eu.

### Lo que queda (38) y por qué sigue ahí

| grupo | nº | por qué no se convierte todavía |
|---|---:|---|
| A. Precondiciones | 9 | Escribirían en `#estado-proyecto`, una línea del pie que en algunas pantallas no se ve. **Dónde se ve cada aviso** es decisión de producto/visual |
| B. Errores de operación | 16 | Igual: hace falta una caja de aviso en Proyecto / Resultado / Compartir |
| C. Validaciones de entrada | 9 | El editor ya tiene `#editor-avisos` y ahí sí caben; las de fuera, no |
| D. Confirmaciones destructivas | 6 | Necesitan superficie de confirmación fuera de Admin (misma decisión) |

Los 38 **siguen siendo acertijos hasta que haya una decisión de dónde van**;
no son deuda desconocida, son trabajo a la espera del criterio de aviso.

## 4. Reglas que aplica cualquier sustitución posterior

- Texto nuevo: **nunca español a pelo en JavaScript** → `T(clave, variables, reserva)`.
- Equivalencia obligatoria en es/ca/gl/eu (la prueba de §23.5 lo comprueba).
- Respuestas del servidor y archivos → **datos, no se traducen**.
- La condición de la acción **no cambia**: «Sí» ejecuta, «Cancelar» no, igual
  que con `confirm()` (la red de seguridad con `window.confirm` se conserva
  solo para el caso de que la caja no esté pintada).
