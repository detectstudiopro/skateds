# SkateDS v15.19.4 — Novedades de la versión (aviso, panel, contadores e historial)

**Fecha:** 2026-11-16 · **Versión local resultante:** 15.19.2
**Alcance:** cuadro de novedades en cuatro idiomas, audiencia por mensaje
filtrada en el servidor, contador de visualizaciones por usuario, panel
`Administración › Novedades` para crear, modificar y borrar notas, e
historial consultable desde el botón fijo.
**Producción NO modificada en esta ronda: todo local, pendiente de autorización
de despliegue.**

## 1. Piezas y dónde están

| Pieza | Dónde | Comportamiento |
|---|---|---|
| Aviso automático | `js/motores/novedades.js` | Primera entrada en una versión con notas pendientes: cuadro con los mensajes, cuenta atrás, cierre automático y manual (X, Escape, fondo) |
| Botón fijo «Novedades» | `index.html` (bajo `#version-app`) + `css/estilo.css` | Abre el cuadro SIN cuenta atrás, para consultarlas cuando se quiera |
| Endpoint público | `servidor.py` → `/api/novedades` | Sin sesión: versión publicada, segundos, lista `versiones` y las notas **ya resueltas al idioma de la petición** |
| Historial | `servidor.py` → `/api/novedades?todas=1` | Igual que el público, pero incluye también las novedades ya retiradas. Lo usa SOLO el botón fijo |
| Registro de visualización | `servidor.py` → `/api/novedades/vista` | POST con `{id}`. Cuenta el servidor, nunca el cliente |
| Panel de administración | `servidor.py` → `/api/admin/novedades` (+ `/borrar`) | Crear, leer, modificar y borrar notas. Requiere sesión de administrador |
| UI del panel | `js/motores/rolas.js` | Formulario con selector de idioma, dos bloques de mensajes («para todos» / «solo administración») y visualizaciones máximas |
| Contenido | `novedades.json` (raíz) | Notas por versión; viaja con el código y es la semilla |
| Contadores | `novedades_vistas.json` (dir de datos) | `{usuario: {id_novedad: {n, t}}}` |
| Configuración | `servidor.py` (`CONFIG_POR_DEFECTO`, validación) | `novedades_segundos`, entero entre 3 y 60, por defecto 10 |
| Traducciones | `js/i18n/dic_{es,ca,eu,gl}.js` | Claves de `admin.nov.*` y `novedades.*` |

## 2. Reglas que cumple el sistema

**Audiencia filtrada en el servidor.** Cada MENSAJE lleva su propia marca
(`solo_admin`), no la novedad entera: un mismo cuadro puede tener avisos para
todos y avisos de administración. Si no hay sesión de administrador, los
marcados se quitan antes de construir la respuesta; si una novedad se queda sin
ningún mensaje visible, no se incluye. Un usuario `pro` ve lo mismo que uno
`free`: el filtro es de administración, no de cuenta de pago.

**Contador por usuario y por novedad.** El servidor apunta qué novedades ha
visto cada quién y cuántas veces (`n`, con la hora de la última `t`). Cada
novedad define `max_vistas`: cuando las visualizaciones llegan a ese número, el
campo `restantes` baja a 0 y el cliente deja de mostrarla.

**Sin recargas fantasma.** Si la última marca de ese usuario y esa novedad es
de hace pocos segundos, no se cuenta otra vez (se devuelve el estado actual).
El `sessionStorage` del navegador es solo una defensa adicional para que una
recarga inmediata no abra el cuadro: el contador de verdad está en el servidor.

**Modificar no borra lo visto.** Las novedades se guardan por `id`, así las
visualizaciones ya registradas siguen en su sitio y la novedad no
"desaparece" para los demás usuarios.

**Cuatro idiomas, un idioma a la vez.** Los mensajes y el título aceptan texto
por idioma (`{es, ca, eu, gl}`) o texto suelto (las notas antiguas siguen
funcionando). El administrador edita UN idioma con el selector y los demás se
conservan: al guardar se FUSIONAN los textos, no se pisan. El endpoint público
resuelve al idioma de la cookie `mds_idioma`.

**Cabecera sin redundancia.** La versión y la fecha están solo en la cabecera
del cuadro. Con una sola novedad no se repite nada en el cuerpo; con varias
novedades consultadas, cada una conserva su versión para poder distinguirlas.

**Historial separado del aviso.** El botón fijo pide `?todas=1` y recibe
también las versiones retiradas, ordenadas de la más nueva a la más antigua. El
aviso automático pide siempre sin ese parámetro: no se le dispara con notas de
versiones antiguas. El cliente guarda las dos respuestas en variables
distintas (`datos` para el aviso, `historial` para el botón).

**Un solo botón de cierre.** La X de la cabecera (más Escape y tocar el
fondo). Antes había dos botones de cierre y era redundante.

## 3. Formato de los datos

`novedades.json` — el título y cada mensaje admiten mapa de idiomas:

```json
{
  "versiones": [
    {
      "id": "nov-15192-panel",
      "version": "15.19.2",
      "fecha": "2026-11-16",
      "titulo": {"es": "...", "ca": "...", "eu": "...", "gl": "..."},
      "activa": true,
      "max_vistas": 1,
      "puntos": [
        {"texto": {"es": "...", "ca": "..."}, "solo_admin": false},
        {"texto": {"es": "..."},                "solo_admin": true}
      ]
    }
  ]
}
```

Al leer, el servidor normaliza y guarda además `titulo_crudo` y `puntos_crudos`
(el mapa completo), que es lo que lee el editor y lo que resuelve cada
petición. **Esos campos crudos NO se recalculan desde la versión resuelta a
español**: si se recalcularan, las traducciones se perderían en cada lectura.

## 4. Validaciones del panel

| Caso | Respuesta |
|---|---|
| Sin sesión | 401 «sesión no válida» |
| Sesión sin rol de administrador | 403 «solo administrador» |
| Título vacío | 400 «el título de la novedad no puede quedar vacío» |
| `max_vistas` no entero | 400 «tiene que ser un entero entre 1 y 1000000» |
| `max_vistas` fuera de rango | 400 «tiene que ser un entero entre 1 y 1000000» |
| `max_vistas` ausente o vacío | Se respeta el valor que ya tenía (o 1 si es nueva) |
| Fecha mal formada | 400 «la fecha tiene que tener forma AAAA-MM-DD» |

Crear una nota sin decidir cuántas veces se muestra **no** es un error.

## 5. Verificación

**Pruebas automáticas** — `pruebas_gestion/test_novedades.py`: **16 OK** (eran
6, +10). Además de las antiguas (endpoint público sin sesión, 10 s por defecto,
coherencia del contenido con la versión, duraciones válidas, rechazo de las
imposibles), cubren ahora el CRUD completo:

- crear una nota y verla en el panel, con sus dos mensajes y su `max_vistas`;
- título vacío y `max_vistas` imposible → 400;
- sin sesión no se puede guardar (401/403);
- los mensajes `solo_admin` no llegan al endpoint público, y un usuario `pro`
  ve lo mismo que uno `free`;
- editar en español conserva el catalán que ya estaba (fusión por idioma);
- el endpoint público resuelve el idioma de la cookie;
- borrar quita la novedad;
- modificar una novedad no borra las visualizaciones ya registradas.

**Total del proyecto: 135 pruebas OK** (novedades 19, seguridad 10, FLM admin
19, FLM arranque 15, gestión FLM 12, asignación FLM 8, incidencias 20,
importador universal 32).

**En vivo, contra servidor local con datos de prueba (puerto 8879):**

| Comprobación | Resultado |
|---|---|
| Crear nota en catalán | `{"ok": true, "id": "nov-4a167dfe5df3"}` |
| Editar en español | conserva `ca` en título y en los dos mensajes |
| Panel del administrador | `titulo` y `puntos` con sus cuatro idiomas |
| Público anónimo | 1 mensaje visible, 0 marcados `solo_admin` |
| Público en catalán | título y mensajes en catalán |
| Contador | 0 → 1 al registrar; recarga inmediata no cuenta dos veces |
| Otro usuario | contador independiente (0 vistas) |
| Borrado | 4 → 3 novedades |
| Historial (`?todas=1`) | 4 versiones, de la más nueva a la más antigua, con la audiencia filtrada |
| Sin `?todas` | solo la activa (el aviso no se dispara con notas viejas) |
| Separador versión — fecha | `15.19.4 — 16-11-2026` … `15.18.2 — 15-11-2026`, sin errores de consola |

## 6. Incidencias corregidas durante estas pruebas

1. **El servidor moría al guardar una nota.** `UnboundLocalError` por variables
   usadas antes de definirse (`nid`, `existente`) y `KeyError` al tratar el
   mapa de idiomas como una cadena. Ahora el texto se resuelve con
   `_texto_idioma()` y las variables se calculan en el orden correcto.
2. **Las traducciones se perdían en cada lectura.** La normalización
   recalculaba `puntos_crudos` y `titulo_crudo` desde los campos resueltos a
   español. Ahora se respeta lo que ya viene guardado.
3. **Crear sin `max_vistas` daba 400.** El cálculo del valor por defecto
   convertía `None` a la cadena `"None"`, que no está vacía. Ahora el campo
   ausente se respeta como estaba.
4. **La tabla del panel mostraba `[object Object]`.** El título llega como mapa
   de idiomas y se pintaba tal cual. Ahora se resuelve al idioma de la interfaz.
5. **El botón «Novedades» no podía mostrar el histórico**, pese a lo que
   anunciaba su texto. Ahora el endpoint acepta `?todas=1` y el cliente separa
   el histórico del aviso automático.
6. **Versión y fecha pegadas en el histórico.** En el cuadro de consulta, cada
   versión antigua se pintaba como `15.18.215-11-2026`: `<strong>` y `<span>`
   son elementos en línea y no había texto entre ellos. Corregido poniendo el
   separador « — » como nodo de texto, igual que en la cabecera.
7. **El endpoint público arrastraba campos internos.** La respuesta incluía
   `puntos_crudos` y `titulo_crudo`; ahora sale solo lo que necesita el
   cliente. También se añadió `versiones`.

## 7. Versionado

`version.txt` → **15.19.4** · `sw.js` → `VERSION = "15.19.4"` ·
`index.html` → 75 referencias `?v=15.19.4`. La semilla de notas tiene la
15.19.4 como única activa.

## 8. Despliegue a producción (2026-11-16 13:04–13:12)

**Hecho y verificado.** Registro completo:
`docs/DESPLEGUE-15.19.4-REGISTRO.md`.

- **Copia previa:** `backups_locales/backup-prod-pre-v15-19-4-20261116_130432/`
  (12 ficheros de código, ~2,4 MB, con `MANIFIESTO-PROD-SHA256.txt`).
- **Subidos y verificados byte a byte 11/11:** `servidor.py`, `index.html`,
  `sw.js`, `version.txt`, `novedades.json`, `js/motores/novedades.js`,
  `js/motores/roles.js`, los 4 diccionarios. `version.txt` se subió el último a
  propósito. `js/app.js` **no** se subió: su hash en producción era idéntico al
  local (se comparó, no se supuso por el tamaño).
- `datos/` **no se tocó** en ningún momento.

**⚠ Lo que había que saber:** producción ejecutaba **15.19.0** (reinicio real
2026-11-16 00:51:59, pid 18), y el registro del despliegue anterior estaba
desactualizado. Ese 15.19.0 lee la semilla con `str(v.get("titulo"))` y
`[str(x) for x in puntos]`, así que con la semilla multiidioma nueva devuelve el
título como `"{'es': …}"` y los mensajes como `"{'texto': …}"`, y deja `novedades`
vacío. Es decir: **con los ficheros nuevos en disco y el proceso viejo, las
novedades no se ven**. El reinicio no es un trámite, es lo que lo deja correcto.

**PENDIENTE: el reinicio desde OuiPanel** (la cuenta SFTP no tiene shell y la app
no tiene endpoint de reinicio). Tras él, comprobar `datos/servidor.log` con un
`pid` nuevo y `version=15.19.4`, y `/api/novedades` con `novedades` llena y
`versiones: ["15.19.4"]`.

Pasos detallados de verificación y de reversión en el registro del despliegue.

## 9. Ficheros que entran en el paquete

```
servidor.py
novedades.json            (semilla, con la 15.19.4 activa)
js/motores/novedades.js
js/motores/roles.js
js/i18n/dic_es.js  dic_ca.js  dic_eu.js  dic_gl.js
index.html
sw.js
version.txt
```
(`js/app.js` no entra: es idéntico en producción.)
