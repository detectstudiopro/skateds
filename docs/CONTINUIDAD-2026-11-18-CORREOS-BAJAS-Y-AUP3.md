# Continuidad — 18 de noviembre de 2026

## Avisos por correo, bajas con historial y proyectos `.aup3`

Ronda de trabajo sobre el **circuito de correos a los usuarios** y el
**editor musical** (proyectos de Audacity). Versión local: **15.20.20**
(la anterior, 15.20.18, no se ha desplegado: producción sigue en 15.20.17).

> **No se ha tocado producción ni `despliegue-ouiheberg/`.** Todo el trabajo es
> local y las pruebas se han hecho con datos aislados y temporales.

---

## Extra de la misma ronda (19-11-2026): arranque en el móvil y permisos

**1. El móvil veía la app «a medio vestir» los primeros segundos.** No era la
hoja de estilos: el navegador **pintaba antes de que llegara**. Reproducido con
un iframe de 390 px y la hoja retrasada 3 s a propósito: *Mapa de la
aplicación* 145×154 y *Proyecto* 69×78, cuando les corresponden 178×45 y 100×45.
Al aplicar los estilos se recolocaba solo, así que parecía «ya se recupera».

Arreglo en `index.html`: mientras la hoja no esté **aplicada** se ve una
pantalla de carga con la marca (`#carga-inicial`) y `#app` queda oculta
(`visibility: hidden`). La señal de «ya está» se toma de dos hechos observables
(una variable que solo existe en `estilo.css` + que `#barra-pestanas` tenga
`flex-direction` real), porque **ni el `load` del `<link>` ni `link.sheet`
sirven**: el primero salta 0,8 s antes de que el navegador aplique la hoja
(medido) y el segundo se rellena al parsear la etiqueta. Red de seguridad: a los
6 s se enseña la app de todas formas.

**2. De paso, la versión ya no parpadea.** `#version-valor` se rellenaba con
`version.txt` por la red; ahora se lee del `?v=` que la propia página ya lleva,
así que aparece con el primer pintado (antes: «Versión …» 4 o 5 s en el móvil).

**3. `claves_pro.json` (las claves Pro) se guardaba en 0644, legible por
cualquiera en la máquina.** Ahora `_json_seguro()` escribe atómico y con 0600
(claves Pro y solicitudes Pro) y `_cerrar_permisos_datos()` cierra **todos** los
ficheros de datos al arrancar. Comprobado con un fichero sembrado en 0644.

Pruebas: la ventana «a medio vestir» ya no se ve (medido en el iframe: CARTEL
mientras la hoja llega, 45 px al aparecer), y el arranque normal no muestra el
cartel ni un segundo (medido: `display: none` con la hoja en caché).

---

## 1. Lo que había roto (y por qué no se había visto)

El pie de los avisos prometía «date de baja aquí» y **no funcionaba**. Tres
fallos encadenados, todos en la ruta pública:

| Fallo | Consecuencia |
|---|---|
| `_api_baja_correo` no existía (se llamaba desde el repartidor) | Al pulsar el botón: excepción, conexión cerrada sin respuesta |
| `/baja-correo` y `/api/baja-correo` estaban **detrás** de la compuerta de sesión | El enlace del correo acababa en la pantalla de entrada (303) o en un 401 |
| La página llamaba a `_idioma_navegador()` y `_ruta_actual()`, que tampoco existían | La página reventaba antes de pintarse |

Además, el envío masivo **solo resolvía destinatarios en `usuarios.json`**, así
que las cuentas creadas por correo (prueba gratuita con código de un solo uso)
no recibían nunca un aviso —ni podían darse de baja de algo que no les llegaba—.

Y los envíos a varios llevaban **un enlace genérico** al pie: darse de baja
exigía entrar con la cuenta en el navegador, y ese mismo enlace servía para dar
de baja la cuenta de otro.

## 2. Lo que se ha hecho

### 2.1 Rutas públicas antes de la compuerta
`/baja-correo` (página) y `/api/baja-correo` (acción) van ahora en `do_GET` y
`do_POST` **antes** de `if not self._sesion_actual()`. La autorización es el
token, no la cookie: quien tiene el enlace demuestra ser el dueño de esa cuenta.
El token viaja en `?t=...` y la página lo saca de la propia consulta.

### 2.2 Las dos cuentas de un mismo usuario
Las cuentas viven en **dos registros**: `usuarios.json` (las de siempre) y
`free_prueba.json` (las creadas por correo). Todo lo de bajas trabaja sobre los
dos:

- `_cuenta_por_token(tok)` → `(registro, clave, cuenta)`, buscando en los dos.
- `_marcar_baja_correo(registro, clave, valor, origen, quien)` → guarda en el
  registro que toque y anota el historial.
- `_token_baja_generico(u, registro)` → el token se genera y se guarda junto a
  la cuenta, en su registro.

### 2.3 Qué es cuenta y qué no
El grupo de destinatarios se saca de los dos registros y **se descarta**:

- cuentas **borradas** (ya no existen) y **bloqueadas** (puerta cerrada);
- registros de Free **sin verificar**: alguien escribió un correo para pedir la
  prueba y no terminó (no tecleó el código). No es una cuenta; escribirle sería
  mandar un aviso a una dirección que nadie ha demostrado poseer.

El servidor devuelve `sin_verificar` con el recuento, para que el administrador
entienda por qué el número de destinatarios es menor que el de la lista.
La lista de correos del panel tampoco los ofrece.

### 2.4 Un correo y un enlace por persona
`correo_enviar_individual_lote(items, asunto)` manda **un mensaje por
destinatario**, cada uno con su texto y su token, **todos por la misma conexión
SMTP** (abrirla y cerrarla N veces tarda N veces y algunos servidores lo cuentan
como abuso). No hay lista de direcciones en ningún sobre: cada mensaje va a una
sola, así que la privacidad no solo se mantiene, mejora.

`[Nombre del usuario]` se resuelve siempre con el nombre real (para las cuentas
por correo, la parte izquierda del arroba), no con un «Hola» genérico.

### 2.5 Historial de altas y bajas
Cada cambio se apunta en la cuenta (`historial_avisos`, lo nuevo primero, hasta
50 entradas) con **fecha y hora, acción, origen** (`enlace` o `admin`) y
**autor** (el administrador que lo hizo, o el propio dueño desde el enlace).

`baja_correo` sigue siendo **el estado actual**, que es lo que consulta el
envío: el historial es para consultar, no para decidir.

En Administración se ve, por fila: el botón «Avisos: sí/no», la fecha desde la
que alguien está fuera («sin avisos desde …») y un desplegable con el historial
completo.

### 2.6 Seguridad
- Comparación de tokens con `hmac.compare_digest` recorriendo **los dos
  registros completos** (sin salir al encontrar): el tiempo de respuesta no
  delata si un token estaba al principio o al final.
- Token inválido, manipulado, ajeno o vacío: se rechaza y **no se toca nada**.
- Los tokens **no se escriben en el registro del servidor**: `log_message`
  tapa `?t=`, `?token=`, `?tok=` y `?clave=` antes de escribir. Tampoco salen en
  ninguna respuesta JSON.
- El servidor sigue decidiendo los destinatarios: desde el navegador no se puede
  colar una dirección ajena.

### 2.7 Proyectos `.aup3` (Audacity)
Módulo propio `js/motores/editor-aup3.js`, **sin librerías**: el ZIP se lee con
`DecompressionStream` del navegador y se escribe con entradas sin comprimir (el
formato ZIP lo permite); los bloques de audio son `.au` de Sun (32 bits en coma
flotante, little-endian, entrelazados). Esquema del `project.xml` sacado del
fuente de Audacity 3.3 (`wavetrack` / `waveclip` / `sequence` / `waveblock`,
más `envelope` para los fundidos y `labeltrack` para los marcadores).

Menú Archivo: **«Importar .aup3…»** y **«Guardar .aup3…»**.
Se conservan pistas, clips en su posición (`offset`), fundidos (como puntos de
envolvente, para que se vean en la onda al abrirlo) y marcadores.

> **Pendiente de prueba del usuario:** abrir un `.aup3` guardado por Audacity
> real. La ida y vuelta de este editor está comprobada muestra a muestra, pero
> no hay instalación de Audacity en este equipo para la prueba cruzada.

## 3. Ficheros tocados

| Fichero | Qué |
|---|---|
| `servidor.py` | rutas públicas, `_cuenta_por_token`, `_marcar_baja_correo`, historial, `_nombre_para_saludo`, `correo_enviar_individual_lote`, `_smtp_uno`, envío masivo (dos registros, enlace individual, exclusiones), Admin (avisos + historial), `log_message` sin tokens |
| `js/motores/rolse.js` (panel de Admin) | botón «Avisos» con alta/baja, fecha de baja, desplegable de historial, filtro de cuentas sin verificar, selector de idioma de envío |
| `js/editor-musical-ui.js` | «Importar .aup3…» / «Guardar .aup3…», `importarAup3`, `guardarAup3`, entrada oculta y API pública |
| `js/motores/editor-aup3.js` | **nuevo**: lector/escritor `.aup3` (ZIP + `.au` + `project.xml`) |
| `css/estilo.css` | estilo del historial en la lista de usuarios |
| `js/i18n/dic_{es,ca,eu,gl}.js` | 14 claves nuevas en los 4 idiomas |
| `herramientas/correos_bajas_prueba.py` | **nuevo**: 52 comprobaciones del circuito |
| `version.txt`, `sw.js`, `index.html` | versión 15.20.19 |
| `CHANGELOG.md`, este documento | documentación |

## 4. Pruebas

Todas en local, con datos aislados y temporales (`MDS_DATOS` en carpeta
temporal que se borra al terminar) y SMTP simulado. **Ningún correo real.**

| Suite | Resultado |
|---|---|
| `herramientas/correos_bajas_prueba.py` (nuevo) | **52 / 52** |
| `correos_prueba.py` | 32 / 32 |
| `smtp_simulado_prueba.py` | 15 / 15 |
| `cuentas_correo_prueba.py` | 23 / 23 |
| `admin_lectura_prueba.py` | 15 / 15 |
| `editor-auditoria-prueba.js` | 57 / 57 |
| `editor-audio-integridad-prueba.js` | 19 / 19 |
| `editor-musical-modelo-prueba.js` | 74 / 74 |
| `i18n_auditoria.js` | 2.743 claves, **0 faltan** en ca/es/eu/gl |
| `backend_prueba.py` (local) | 20 / 20 |

La suite nueva cubre, uno por uno, los puntos pedidos: envío individual; envío a
varios con **enlaces distintos**; baja desde cada enlace cambiando solo esa
cuenta; alta posterior; token de otra cuenta; tokens inválidos, manipulados y
vacíos; exclusión de dados de baja (con su fecha); inclusión de cuentas OTP
reales; exclusión de registros sin verificar y bloqueados; cambios desde Admin
con su autor en el historial; y tokens fuera del registro.

**Verificación adicional por HTTP real** contra el servidor local
(`http://127.0.0.1:8898`, datos de prueba): envío a «todos» generando un token
distinto por cuenta; página pública con cada token mostrando el estado correcto;
baja desde los tres enlaces (solo cambia la cuenta de cada uno); alta desde el
mismo enlace; PUT desde Admin activando los avisos; y un segundo envío que deja
fuera a los dos dados de baja con sus fechas.

## 5. Cómo volver atrás

Copia de seguridad recuperable en:

```
~/albertai-manteniment/copias/MDS-correos-20261118_222212/
```

con `servidor.py`, `js/motores/rolse.js`, los cuatro diccionarios y
`version.txt` tal como estaban, más `restaurar.sh` que los devuelve a su sitio.

Sin copia, el repositorio tiene el estado anterior en git (`git diff` sobre los
ficheros de la tabla de arriba); los ficheros nuevos
(`js/motores/editor-aup3.js`, `herramientas/correos_bajas_prueba.py`) se borran
sin más.

## 6. Lo que queda pendiente

1. **Despliegue**: nada subido a OuiHeberg. Producción sigue en 15.20.17 y este
   paquete (15.20.20) está **sin desplegar a la espera de autorización**. Cuando
   se dé, hay que copiar los ficheros a `despliegue-ouiheberg/` y regenerar
   `SHA256SUMS.txt`.
2. **Prueba cruzada del `.aup3`** con Audacity real. Hay un fichero de prueba
   listo para abrirlo: `pruebas/skateds-prueba-aup3.aup3` (música real, 2 pistas,
   3 clips con fundidos y 3 marcadores; `unzip -l` lo abre sin problemas).
3. **Aviso automático de novedades**: el envío desde Admin es manual; no hay
   tarea programada que mande el aviso de cada versión.
4. **Límite de envíos**: no hay topes por hora ni por destinatario en el envío
   masivo. Con las cuentas por correo ahora incluidas, una tanda a «todos» puede
   ser larga; si hace falta, se añade un límite y un aviso.
5. **Cifrado**: los datos viven sin cifrar, pero ya **cerrados** (0600 en todos
   los ficheros de datos). Cifrarlos en vivo no se recomienda: complica el panel
   y las copias a cambio de poco cuando el acceso ya está controlado. Si algún
   día se comparte la máquina o se llevan copias a un tercero, lo que toca es
   cifrar **la copia**, no el fichero vivo.


## Ampliación de la misma ronda (19-11-2026): correos, editor y Biblioteca

Encargos cerrados en esta tanda, todos con el orden que dio el usuario:

1. **Botón «Salir» y «Exportar MP3…» del editor musical** — verificados en local
   (ventana profesional: cierra y conserva clips/fundidos/historial; en la pestaña
   vuelve a Proyecto). El MP3 ya tenía función (`lamejs`) pero no estaba en el menú.
   El fallo que vio el usuario era de producción, que va en 15.20.17.
2. **Plantillas de correo profesionales** (`PLANTILLAS_CORREO`, `PIE_BAJA`,
   `BOTON_NOVEDADES`, `correo_html` con `boton=`): tres tipos × cuatro idiomas,
   tono de la app, pie de baja en todas, botón azul acero solo en novedades,
   enlace en texto plano y enlace de baja clicable.
3. **Hueco `[Novedades de la versión]`** alimentado desde `/api/novedades` por GET
   (con POST daba 404), filtrando `solo_admin`; el hueco es el mismo en los cuatro
   idiomas para que el cliente pueda encontrarlo.
4. **Campos de hora de inicio, fin y zona horaria** en el cuadro de correo
   (`correo-fila-horas`, solo visibles con el tipo «reinicios»), que rellenan los
   huecos de la plantilla; si falta una hora se avisa y no se envía.
5. **Cuadro de redactar más ancho** (680 → 900 px, texto a 340 px) y retícula de
   controles.
6. **Biblioteca**: `biblioteca.urlCandSi` / `urlCandNo` («Sí, es esta» /
   «No, siguiente») con clave en los cuatro idiomas; comprobado en catalán en el
   navegador («Sí, és aquesta» / «No, següent»).

Ficheros tocados en esta tanda: `servidor.py`, `js/app.js`,
`js/motores/rol"es".js` (panel Admin), `css/estilo.css`, `js/i18n/dic_*.js`,
`herramientas/correos_bajas_prueba.py`, `CHANGELOG.md`, este documento.

Pruebas: `correos_bajas_prueba.py` 87/87, `correos_prueba.py` 32/32,
`smtp_simulado_prueba.py` 15/15, `cuentas_correo_prueba.py` 23/23,
`admin_lectura_prueba.py` 15/15, editor 57/57 · 74/74 · 19/19, i18n 2.752 claves
con 0 faltan, backend local 20/20.


## Despliegue de 15.20.20 (19-11-2026)

Subido a OuiHeberg y verificado. Copia de seguridad remota previa en
`/tmp/backup-prod-v15-20-17-20261119_214628/` (para volver atrás, subir esos
ficheros con los mismos nombres). Detalle completo en
`despliegue-ouiheberg/DESPLEGUE-OUIHEBERG.md` (registro arriba del documento).

Verificado en producción: `/api/novedades` devuelve `version: 15.20.20`, la
página sirve `?v=15.20.20`, y los hashes remotos de `servidor.py` y
`js/motores/rol"ses.js"` coinciden con los locales.


## Ronda de correos (19-20 nov): tres despliegues seguidos

| Versión | Qué arregló |
|---|---|
| 15.20.20 | Plantillas profesionales (3 tipos × 4 idiomas), botón corporativo, pie de baja, hueco de novedades, campos de hora, cuadro más ancho, «Exportar MP3…» en Archivo, traducciones de Biblioteca, arranque del móvil |
| 15.20.23 | Plantillas en el idioma de la app al abrir el cuadro; novedades traducidas al idioma del envío; **vista previa** |
| 15.20.24 | **El campo del mensaje medía 192 px** dentro de una caja de 960 (regla `.correo-fila label{display:inline-flex}`), asunto igual. Ahora 918 × 560 |
| 15.20.25 | La vista previa ya **no depende del servidor**: se monta en el cliente y el servidor solo la mejora |

Lección apuntada: el service worker del usuario sirvió el JavaScript viejo
varias veces; la versión hay que subir **siempre** que cambie un `.js`, y para
verlo hay que cerrar la pestaña entera (no recargar).


## .aup3 real (20 nov): lector del formato SQLite

Desplegado en 15.20.28. Módulo nuevo `js/motores/aup3-sqlite.js`.

**Qué hace**: lee el fichero SQLite (cabecera, árboles B, registros, varints,
desbordes), reconstruye el XML binario del proyecto (diccionario + campos,
little-endian) y convierte los `waveblock` en pistas de audio (float32 LE,
parejas estéreo por canal adyacente).

**Verificado** con `Sia_Unstoppable_2_05.aup3` (46 MB): 2 pistas estéreo
(103,0 s y 25,6 s), audio real en los dos canales, 17,6 s de lectura.

**Pendiente**: el EXPORTADOR al formato nuevo (escribir SQLite a mano) y la
prueba cruzada abriendo en Audacity un `.aup3` generado por SkateDS.

---

## 2026-11-22 — Tema Auto arreglado (v15.20.33), desplegado y verificado

**Síntoma**: en producción, con «Modo Auto» y siendo las 10:41 de la mañana,
la app se veía oscura y no cambiaba.

**Causa raíz**: `js/motores/tema.js` hacía
`removeAttribute("data-tema")` cuando la elección era «auto», y el `:root` de
`css/estilo.css` **es el oscuro**. Auto era, por tanto, «oscuro siempre». La
cookie `mds_tema_auto` que se escribía no la leía nadie. La pantalla de acceso
(`servidor.py`) tenía una regla distinta: `prefers-color-scheme` del sistema
sin mirar la hora (con el móvil en oscuro → acceso negro a cualquier hora).

**Arreglo**: Auto se resuelve **por hora** (7:00–19:59 claro, resto oscuro),
siempre se escribe **concreto** en `data-tema`, y se revisa **solo** (cada
60 s + `visibilitychange`/`focus`/`pageshow`). El selector sigue mostrando la
elección. Misma regla en el `<head>` de `index.html` y en el acceso.

**Comprobado**: 22 casos con hora falsa + navegador real (auto→día, 23:00→noche,
10:00→día, elección manual manda). En producción los 5 ficheros quedaron
byte a byte idénticos y el acceso servido pinta claro tras el reinicio.

**Nota de despliegue**: `/skateds/requirements.txt` del servidor estaba
corrupto (contenía `servidor.py`, 709.704 bytes, de un despliegue del 21-Nov
con los argumentos cruzados). Restaurado al original de 2.669 bytes
(byte a byte igual al `/requirements.txt` intacto de la raíz del servidor).

---

## 2026-11-23 — Manual reformado (v15.20.34), desplegado y verificado

**Qué era:** `manual/index.html` de 4,3 MB (489 fichas, 1,3 MB de texto duplicado
dentro), 13 capturas que en producción daban 404 (`capturas/` nunca se subió),
4 PDF de 27 MB (108 MB), barra lateral fija de 262 px sin botón de cierre en el
móvil, sin buscador útil, sin modo Noche y con sesión obligatoria.

**Qué es ahora:** misma arquitectura que el manual de LibraryDS pero con la
identidad Aurora de SkateDS: página única de **108 KB** (`manual/index.html` +
`manual/dic_manual.js`), cajón ☰ en el móvil, buscador sobre el diccionario,
Modo Auto/Día/Noche con la regla por hora de la app (clave `mds_tema` común),
botón Imprimir, versión leída del servidor y esquemas SVG en vez de capturas.

**Reglas del propietario cumplidas:**
- Manual **público sin sesión** (`/manual/` y `/version.txt` en la lista de
  rutas públicas de `do_GET`).
- **Sin PDF**: los cuatro de 27 MB archivados en
  `backups_locales/manual-antiguo-20261123_062422/` y borrados del servidor.
- **Cuatro idiomas completos**: 156 claves × 4 (= 624 traducciones). El español
  vive en el propio HTML y se captura del DOM; ca/eu/gl en `dic_manual.js`.
  Herramienta: `node herramientas/manual_auditoria.js` (`-v`, `-i ca`).
- **Free/Pro no ven nada de Admin**: el capítulo 19 y su entrada de índice solo
  aparecen si `POST /api/rol` confirma `admin` (OJO: /api/rol es POST, por GET
  da 404). La app escribe `mds_manual_rol` antes de abrir el manual; sin
  confirmación se muestra la nota honesta.

**Verificado en producción** (visitante anónimo): 19 entradas de índice,
capítulo de Admin oculto, los 4 idiomas, buscador, Modo Noche, versión real y
0 errores de consola salvo el 401 esperado de /api/rol.

**Pendiente de la app**: nada. Queda como archivo muerto el fichero
`js/motores/rolse.js`/`rolses.js` si aparece en algún listado (es basura local
de un typo, nunca se despliega).
