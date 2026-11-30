# Diálogos del navegador — registro de decisiones

Registro vivo de lo que el usuario va aprobando, caso por caso. **Ninguna de
estas decisiones está implementada todavía**: este documento sólo las deja
constancia para no volver a preguntar.

Estado: 5 de 66 validadas.

---

## Grupo 1 — destrucción de música ✅ VALIDADO (5/5)

| # | Pantalla | Decisión | Resumen de lo aprobado |
|---|---|---|---|
| **1** | Biblioteca · Mis músicas · Quitar | **Propuesta 2** | Antes de borrar, ofrecer **descargar una copia de seguridad**. No se borra sin que la persona haya podido rescatar el audio. |
| **2** | Música · importar duplicado | **Propuesta 1** | **No añadir**: decir en qué tema está ya, con botón «Añadir igualmente». Se acabó la ventana que bloquea. |
| **3** | Música · quitar tema usado en composición | **Propuesta 1** | Avisar **listando los fragmentos afectados** y, al aceptar, **quitar también esos fragmentos** para no dejar la composición rota. |
| **4** | Música · quitar tema sin usar | **Propuesta 1** | Mismo texto + **qué se borra exactamente** (tema, audio, peso), en cuadro de pantalla en vez de ventana del navegador. |
| **5** | Composición · quitar fragmento | **Propuesta 1** | **Quitar la confirmación**: es reversible con «deshacer». Avisar en pantalla con un **«Deshacer»** al lado. |

## Grupo 2 — el resto de confirmaciones ✅ VALIDADO (7/7)

| # | Pantalla | Decisión | Resumen de lo aprobado |
|---|---|---|---|
| **6** | Multipista · exportar mezcla que satura | **Propuesta 1** | Mostrar el **pique exacto** y ofrecer «Normalizar antes de exportar». |
| **7** | Multipista · separar voz (1ª vez) | **Propuesta 2** | Cuadro en pantalla (el texto es largo y la ventana nativa lo corta) **y «No volver a preguntar»**: la descarga de 53 MB es una sola vez. |
| **8** | Proyecto · compartir con administrador | **Propuesta 1** | Cuadro en pantalla con los 4 puntos como lista y los dos botones claros («Sí, solo esta vez» / «No, prefiero mantener la privacidad»). |
| **9** | Proyecto · borrar proyecto | **Propuesta 1** | Cuadro en pantalla y **ofrecer exportar copia antes de borrar** (coherente con el caso 1). ⚠️ Es el aviso más peligroso: borra el proyecto y toda su música. |
| **10** | Cuenta · desvincular método de acceso | **Propuesta 1** | Cuadro en pantalla, informando de que es reversible. El servidor ya impide quitar el último método. |
| **11** | General · cerrar sesión | **Propuesta 1** | **Quitar la confirmación**: no se pierde nada, solo volver a entrar. |
| **12–15** | Administración · borrar errores y pruebas de IA | **Propuesta 1** | Usar **`confirmarAdmin()`**, el cuadro que Admin ya tiene y que el resto de la zona usa. Hoy estas cuatro Escapaban a `window.confirm`. |

**Con el grupo 2 quedan validadas las 15 confirmaciones reales**, que son las
que protegen operaciones destructivas. Los 66 casos restantes son informativos.

---

## Grupo 3 — «te falta un paso previo» ✅ VALIDADO (10/10)

| # | Aviso | Decisión |
|---|---|---|
| **16** | «Crea primero un proyecto (sección Proyecto).» (×4) | **Propuesta 1** — desactivar el botón con la explicación al lado |
| **17** | «Para utilizar Música, primero…» | **Propuesta 1** — igual |
| **18** | «Crea primero un proyecto.» (Biblioteca, ×2) | **Propuesta 1** — igual |
| **19** | «El tema de este fragmento ya no está.» | **Como el resto** → Propuesta 1 |
| **20** | «Indica el inicio en segundos.» | **Propuesta 1** — campo en rojo con el texto debajo |
| **21** | «La duración no puede ser negativa.» | **Propuesta 1** — igual |
| **22** | «Sin rango confirmado…» | **Propuesta 1** — explicación al lado del control |
| **23** | «Sin material suficiente…» | **Propuesta 1** — igual |
| **24** | «Elige un tema.» | **Propuesta 1** — igual |
| **25** | «No hay sesión activa para guardar.» | **Propuesta 1** + buzón `#multiplay-aviso`, que sí existe |

## Grupo 4 — el resto ✅ VALIDADO (27/27)

| # | Zona | Decisión |
|---|---|---|
| **26–30** | Compartir proyecto | **Quitar las redundantes** («compartido», «no compartido»); los de fallo al buzón de Proyecto |
| **31–37** | Sesiones de Multipista | **Buzón + quitar confirmaciones**; fallos e información útil a `#multiplay-aviso`; «guardada/recuperada» fuera |
| **38–42** | Resultado y «planned» | **SE QUEDA** — son avisos que hay que leer con calma |
| **43–50** | Proyecto, Composición, Editor, Cuenta | **Quitar redundantes, buzón los fallos** («proyecto guardado» fuera; fallos al buzón de su pantalla) |
| **51–52** | `prompt` de volumen | **SE QUEDA** — ventana del navegador |

---

## Fase 4 — puerta de autorización ✅ ABIERTA

Comprobado:

- [x] Los 66 sitios tienen decisión explícita (agrupados en 52 casos numerados).
- [x] Los cinco casos que antes creía corregibles sin decisión quedaron
      identificados y **corregidos a dos**, y también se presentaron.
- [x] Sin contradicciones: lo que se quita en una pantalla no se mantiene en
      otra con el mismo mensaje. Revisado el caso de «crea primero un proyecto»
      (aparece en 4 pantallas) y el de «sesión recuperada» (×2): misma decisión
      en todos sus sitios.
- [x] Decisiones con pérdida de datos advertidas: **casos 1, 3, 4 y 9**, todas
      con copia de seguridad ofrecida antes de borrar.
- [x] Registro completo en este documento.

**Autorización concedida para implementar, documentar, verificar y desplegar.**

---

## Estado de la implementación (v12.4.1)

Hechas y probadas (13 de los 55 sitios restantes):

- **Módulo `MDS.aviso()`** (`js/app.js`): cuadro reutilizable. Usa el buzón
  propio de cada pantalla cuando existe y crea uno junto al control si no hay;
  restaura el contenido anterior de un buzón prestado y no apila mensajes.
  Suite nueva: `herramientas/aviso_pantalla_prueba.js` (9/9). Esa suite detectó
  un defecto real del módulo —pisaba lo que hubiera escrito en un buzón
  prestado—, corregido antes de seguir.
- **Al buzón** (antes tapaban la pantalla y no se podía copiar el texto):
  fallos al guardar sesión de Multipista (×2), sesión ilegible, sesión
  recuperada sin audio (×2), fallos al compartir proyecto (×2) y «no se pudo
  guardar» el proyecto.
- **Retirados por redundantes**: «sesión guardada», «sesión recuperada» (×2),
  «proyecto compartido», «proyecto guardado».
- **«No está compartido»**: ahora explica cómo compartirlo en lugar de avisar
  de que no lo está.
- Recuento: **68 → 55**.

### Cuarta tanda ✅ HECHA (caso 5) — con una desviación obligada

Caso 5 implementado: fuera la confirmación al quitar un fragmento; ahora se
quita directamente y la app lo dice.

**Desviación respecto a lo aprobado, y por qué:** la decisión 5 pedía «con
«Deshacer» al lado», dando por hecho que la Composición tenía deshacer. **No lo
tiene**: lo tienen Multipista, Editor musical y Montaje, no este módulo (se
comprobó en el código). Escribir «Pulsa «Deshacer» si no era eso» habría sido
prometer algo inexistente, así que el mensaje dice la verdad: el fragmento se
puede volver a añadir desde el desplegable de temas.

Si quieres que la Composición tenga deshacer de verdad, eso ya es código nuevo
aparte y te lo planteo cuando termines esta revisión.

### Quinta tanda ✅ HECHA (casos 16–25)

Nuevo helper `MDS.haceFalta()` en `js/app.js`: en lugar de dejar pinchar un
botón que no puede funcionar y saltar después con una ventana del navegador, la
explicación se escribe **en el sitio donde se iba a pinchar**, junto al control.
Aplicado a los cinco avisos de «crea primero un proyecto» y «para utilizar
Música», que eran los más frecuentes de la app.

### Estado FINAL del conjunto (v12.7.1)

| | |
|---|---|
| Diálogos al empezar | **68** |
| Diálogos ahora | **12** |
| Casos aprobados implementados | **52 de 52** |
| Versión local | **12.7.1** |
| Producción | **10.3.5**, intacta |

**Los 12 que quedan, todos con decisión explícita:**

- **«Se queda» (8)**: los cinco de «planned» y Resultado, que hay que leer con
  calma; los dos `prompt` de volumen; «MP3 necesita LAME»; «fichero no
  válido».
- **Respaldos internos (2)**: el `window.confirm` de última instancia dentro
  de `confirmarAdmin()` y `confirmar()`. No es un diálogo que el usuario vea:
  es la red de seguridad por si el cuadro no puede pintarse.
- **Respaldos nativos de casos nuevos (2)**: en exportar-satura y separar voz
  se conserva el `confirm` original sólo por si el cuadro no está disponible.

**Sitios convertidos**: 60 en total (`confirmarBorrado` ×4, `confirmar` ×5,
`haceFalta` ×19, `aviso` ×22 en `js/app.js`, más los 4 de `confirmarAdmin`).

**Revisión final hecha**: los 52 casos comprobados uno a uno contra el código,
sin diálogos viejos mezclados con nuevos. 11 suites en verde, i18n sin claves
sin definir en los cuatro idiomas, y sin cambios accidentales fuera de `js/`.

### Tercera tanda ✅ HECHA (11 sesión y 12–15 Administración)

- **Caso 11**: fuera la confirmación de cerrar sesión. No se pierde nada —los
  proyectos siguen en este navegador— y volver a entrar es un clic. Ahora sale
  un aviso breve («Sesión cerrada.») y se cierra.
- **Casos 12 a 15**: los cuatro avisos de Administración que se escapaban a
  `window.confirm` usan ya `confirmarAdmin()`, el cuadro propio que el resto de
  la zona emplea.

**Incidencia grave durante esta tanda, resuelta**: un script mío corrompió los
cuatro diccionarios de idioma (insertó el fichero entero como valor de una
clave). Detectado con `node --check`, reparado retirando el bloque inyectado y
comprobando que **no se perdió ninguna clave** (2588/2606/2588/2606, las mismas
que antes). Copias nuevas de los cuatro tras la reparación.

### Segunda tanda: los borrados (casos 1, 3, 4 y 9) ✅ HECHA

Nuevo cuadro `MDS.confirmarBorrado()` en `js/app.js`, con **copia de seguridad
real**:

- dice qué se va a borrar y que no se puede deshacer;
- el botón «Descargar copia de seguridad primero» **descarga el fichero de
  verdad** (proyecto en JSON, audio del tema desde IndexedDB), y acepta tanto
  resultado inmediato como promesa;
- **no deja borrar sin haber descargado la copia**; si la descarga falla, se
  puede reintentar y el borrado sigue bloqueado;
- un clic fuera **no** cierra el cuadro (equivocarse en un borrado no debe ser
  tan fácil);
- en el caso 3, el cuadro **lista los fragmentos** que se quedaban colgados y
  avisa de que se quitan al aceptar.

Aplicado en los cuatro sitios: quitar de «Mis músicas», quitar tema usado en
composición, quitar tema sin usar y borrar proyecto (uno o todos).

**Dos defectos míos encontrados y corregidos durante esta tanda**, ambos
detectados por las pruebas y no a ojo:
- el primer `alBorrar` del tema hacía un borrado *resumido*: dejaba el audio
  en IndexedDB, el registro en «Mis músicas» y se saltaba el refresco de la
  interfaz. Ahora ejecuta el cuerpo completo de antes.
- tres ediciones automáticas desbalancearon paréntesis; encontradas con
  `node --check` y rehechas a mano desde el backup.

Suite nueva: `herramientas/borrado_copia_prueba.js` (15/15), registrada en
`verificar.py` junto a `aviso_pantalla_prueba.js` (9/9).

Recuento de diálogos: **55 → 50**.

**No se ha desplegado nada.** Producción sigue en la versión anterior. La
autorización de despliegue queda condicionada a terminar esta lista, sobre todo
los casos que protegen borrados (1, 3, 4, 9): publicarlos a medas dejaría unas
pantallas con el aviso antiguo y otras con el nuevo.

---

## Cómo se leerá este registro

Cada fila se considera **validada** sólo cuando tiene una decisión explícita del
usuario. Una celda vacía o un «quizá» **no** es una decisión: se vuelve a
presentar.

Al terminar los 66 casos se abre la Fase 4 (puerta de autorización) y sólo
entonces se implementa.
