# SkateDS — Changelog

Registro de cambios. El número va en tres partes y cada parte significa una cosa:

| Parte | Sube cuando | Ejemplo |
|---|---|---|
| **X.1.1** | cambio de base: pestaña nueva, botón nuevo, traducción entera | `v2.1.1` |
| **1.x.1** | cambio mediano: algo dentro de una pestaña, o datos de reglamento | `v1.2.1` |
| **1.1.x** | cambio pequeño: un texto, un nombre, una traducción suelta | `v1.1.26` |

## 2026-12-27 — «Pagar»/«Ordaindu» preparat (15.20.44, sense pujar encara)

Enllaç «Pagar» (es/ca/gl) / «Ordaindu» (eu) al banner Free, també amb
la prova caducada, cap a `payment_link_pro` (config, buit = amagat;
s'omple des d'Administració sense codi). Producte pendent del
coordinador: «SkateDS Pro» 15 €/any. Flux Bizum/clau intacte.
Problemes documentats a `docs/PAGAMENTS.md`: «Fes-te Pro» només enfocava
el camp de clau i l'endpoint de sol·licitud no el crida el frontend;
README amb versió vella (15.20.42) corregit.

## 2026-12-27

### Auditoria: checkout netejat, Drive amb via mòbil preparada

Albert va autoritzar «Neteja skateds». Còpia prèvia de l'estat a
`/srv/copias/skateds-checkout-brut-20261227/` i checkout de la VPS
deixat net = origin/main, 15.20.43, servei actiu i HTTP 200, sense
tocar dades ni secrets. Drive: el primer script de reconnexió no
servia des del mòbil (retorn OAuth a 127.0.0.1 de la VPS);
preparada l'alternativa real en 2 passos a
`/srv/backups/reconnectar-drive-mobil.sh`, pendent de fer-la en
directe amb Albert. Detall a
`docs/2026-12-27-AUDITORIA-ARREGLOS.md`.

### Auditoria: checkout brut verificat, Drive pendent de reautorització

Verificada l'auditoria externa: el checkout de la VPS va 3 commits
darrere d'origin/main amb 11 fitxers modificats + 4 docs sense
trackejar, però el codi en producció és el de GitHub 15.20.43
(només difereix README). Neteja preparada, pendent d'executar amb
confirmació expressa sobre el checkout viu. Backups Drive: token
rclone caducat des del 26/12 (còpies locals OK), rclone.conf a
600, script de reconnexió preparat a /srv/backups per a Albert.
Detall a `docs/2026-12-27-AUDITORIA-ARREGLOS.md`.

## 2026-12-26

### Seguridad: sesiones y claves Pro con hash, CSRF Origin (v15.20.43)

Autorizado por Albert («Endavant»). Detalle completo en
`docs/2026-12-26-SEGURETAT-HASH-CSRF.md`.

- **Sesiones**: `sesiones.json` guardaba el token en claro. Ahora formato
  v2 con SHA-256 del token; migración automática al leer, las sesiones
  abiertas siguen valiendo.
- **Claves Pro**: `claves_pro.json` y `pro_solicitudes.json` guardaban la
  clave en claro. Ahora solo `clave_hash` + pista (`MDS-…XXXX`);
  migración automática, las claves de los clientes siguen funcionando.
  La clave entera solo se ve una vez al crearla/confirmar el pago.
- **Error/límite asumido**: reenviar una clave Pro ya no es posible (solo
  queda la huella); si un cliente la pierde, se revoca y se crea otra. El
  panel ya no copia claves viejas, solo muestra la pista.
- **CSRF**: POST con `Origin` distinto de `Host`/`X-Forwarded-Host` → 403.
- Probado en local con datos de prueba: sesión legacy, clave antigua,
  crear/listar/revocar por pista, CSRF malo/bueno/sin Origin.
- Pendientes sin cambio: proyecto grande sin probar, `sw.js`, secretos
  duplicados, icono sin confirmar.

### Sincronización del código 15.20.42 a GitHub

La v15.20.42 se desplegó en producción el 22/12/2026 por scp y el código
solo vivía en la VPS (11 ficheros modificados sin commitejar + 3 docs).
Hoy se sincroniza al repositorio en un solo commit: código, diccionarios,
`.gitignore`, `version.txt` y los docs de auditoría/despliegue. Sin
secretos ni datos (escaneado antes de subir). Producción no se ha tocado.
Pendientes sin cambio: proyecto grande sin probar, sesiones/claves Pro en
claro, CSRF, `sw.js` kill-switch, icono sin confirmar.

## 2026-12-22

### Auditoría completa y arreglos de seguridad/rendimiento (v15.20.42)

**El contexto.** Auditoría completa del 22/12 (código, cabeceras y rutas
públicas de producción, y prueba física en móvil y ordenador con datos de
prueba). La v15.20.42 está en producción; esta entrada y el README se
alinean con esa versión en la documentación del repositorio (el repo
quedaba en 15.20.41 y el README decía 15.20.40). SkateDS es de **prueba
gratuita por tiempo limitado**: 🛼 «Tu patinaje, bajo control», con el
patín de ruedas blanco como icono.

**Lo que fallaba y quedó arreglado.**

- **Guardar proyectos grandes fallaba siempre**: los proyectos de más de
  512 KB no se guardaban («proyecto no válido») aunque el límite declarado
  era 4 MB; el cuerpo de la petición se cortaba a 512 KB. Probado con un
  proyecto de 600 KB, que ahora guarda.
- **Cookie sin `Secure` y sin HSTS tras el proxy**: solo se ponían con TLS
  directo, pero en producción nginx termina el TLS y habla HTTP con la
  app. Ahora se detecta el proxy (`X-Forwarded-Proto`) y se envían cookie
  `Secure` y HSTS (con `Permissions-Policy`).
- **Entrar sin «Recordar sesión» rompía la sesión**: ponía `Max-Age=0`,
  que borra la cookie al instante (login correcto y acto seguido 401).
  Ahora es una cookie de sesión, sin `Max-Age`.
- **Límites de intentos**: las claves Pro no tenían límite de intentos y
  el bloqueo de login era global (10 fallos de cualquiera bloqueaban a
  todo el mundo). Ahora hay límite por IP en claves Pro (429) y bloqueo
  de login por IP+usuario; la IP se toma de `X-Real-IP` (de
  `X-Forwarded-For` solo el último valor, el primero lo pone el cliente).
- **Secretos cubiertos por `.gitignore`**: los ficheros de secretos/datos
  de la raíz quedaban sin ignorar y un `git add -A` los habría
  commiteado. Ningún secreto estaba commiteado, ni en el árbol ni en el
  historial.
- **Ficheros de datos nunca servidos**: la lista de ficheros que nunca se
  sirven por HTTP no incluía `mis_proyectos.json` ni otros 10 ficheros de
  datos; ahora sí.
- **Gzip y caché**: todo salía sin comprimir y con `no-store` (cada
  entrada redescargaba ~6,7 MB de JS/CSS). Ahora los estáticos de texto
  salen con gzip y caché inmutable de un año para las URL con `?v=`
  (ojo: cada versión futura debe subir el `?v=` o el navegador servirá
  JS viejo).
- **XSS por comillas**: el escapado de HTML no escapaba comillas y se usa
  dentro de atributos; un nombre con comillas rompía el atributo. Ahora
  escapa comillas simples y dobles.
- **Error en Admin→IA**: al cambiar de subpestaña antes de que respondiera
  la petición saltaba un error JS (`onclick` sobre nulo). Guardas de nulo
  añadidas.
- **El 404 de la API listaba todas las rutas**: ya no las lista.
- **Enumeración en el login**: un usuario inexistente respondía sin el
  coste de la contraseña y el administrador tenía un mensaje distinto.
  Ahora mensaje genérico y coste equivalente.
- **Icono**: el botón de acceso de los correos llevaba el patín de hielo
  en los 4 diccionarios; ahora lleva el patín de ruedas blanco aprobado.

**Comprobado en la auditoría** (local, datos de prueba): login con y sin
recordar sesión, proyecto de 600 KB guardado, bloqueo Pro 429 sin
bloquear el login, gzip + caché inmutable, HSTS y cookie
`Secure; HttpOnly; SameSite=Lax` con proxy simulado, las 15 secciones en
móvil y ordenador sin errores JS.

**Pendiente real (sin cerrar, no dar por hecho).**

- Proyecto grande (>512 KB) guardado en producción **sin probar todavía
  por Albert** con un proyecto real suyo.
- Login sin «Recordar sesión» y comportamiento en iPhone/Safari real
  **sin veredicto** de Albert.
- Secretos duplicados en la VPS (copias viejas en la raíz y en `datos/`)
  y poner `rclone.conf` a permisos 600 **sin decidir/tocar**.
- `sw.js` sigue siendo el *kill-switch* de depuración: **no hay PWA
  offline**; decidir si se quiere offline de verdad o se deja así.
- Sesiones y claves Pro guardadas **en claro en disco** (permisos 600):
  hashearlas sería un cambio mayor con migración; sin decidir.
- CSRF: sin comprobación de `Origin` (mitigado por `SameSite=Lax` y
  JSON); añadirla podría romper accesos vía proxy. Sin decidir.
- Rendimiento mayor: cargar solo el diccionario del idioma activo
  ahorraría ~730 KB; queda pendiente.
- 97 `catch {}` silenciosos en el JS propio (y errores JS sin reporte al
  servidor) por revisar.
- 87 textos largos en gallego idénticos al castellano por revisar (parte
  puede ser gallego válido).
- Instalación del icono del patín de ruedas blanco **sin confirmar** en
  el dispositivo de Albert.

## 2026-12-19

### Migración a la VPS: IA en verde estable, correos con patín propio y vista previa clara (v15.20.41)

**El contexto.** SkateDS se movió de OuiHeberg a la VPS (Time4VPS). Al migrar
quedaron sueltos varios flecos: la gestión de IA, las credenciales del router
compartido y las rutas de datos. Esta versión los cierra todos.

**IA en tiempo real, verde estable.**
- El refresco de catálogo (cada 5 min) rebajaba los modelos verificados con
  generación real («operativa») a «pruebas» sin mirar: los verdes desaparecían
  en cada actualización. Ahora los respeta.
- `allam-2-7b` de Groq rechaza `max_tokens` > 4096: la prueba del panel se
  caía. Tope especial para ese modelo.
- FreeLLMAPI: token real instalado (`freellmapi.token`), credenciales de
  administración conectadas (71 proveedores, 452 modelos) y el router con
  claves de proveedor (FreeInference, Runcomputer, Groq).
- La clave de FreeLLMAPI de SoundDS corregida (estaba una antigua).

**Correos.**
- Patín de RUEDAS propio (`img/patin-ruedas-128.png`, foto de Albert) en las
  23 plantillas: fuera el emoji ⛸️ de patín de hielo. Inline, 22 px, URL
  pública (Gmail bloquea `data:`), fondo transparente y recortado.
- Vista previa de correos: banner destacado «VISTA PREVIA — …» y el enlace de
  baja de ejemplo marcado como no funcional. Botón «Cerrar» visible sin scroll.
- SMTP en producción con la clave de aplicación nueva de Gmail.

**OAuth (Google/Microsoft).**
- `oidc.json` restaurado en `datos/` (quedaba en la raíz tras la migración).
- `url_base` corregida (apuntaba a `localhost:8642` de OuiHeberg).
- Credenciales de administración del router guardadas en `datos/`.

**Casa.**
- `datos/` creado con `MDS_DATOS` en el servicio (el servidor no podía
  escribir su estado).
- Git alineado con `origin/main` tras la divergencia de la migración.

**Comprobado.** Prueba de generación real con 3 modelos en verde (persiste
tras «Actualizar ahora»); envío real de correo con el patín visto en Gmail;
vista previa regenerada con la nota; `py_compile` en verde.


## 2026-12-11

### FreeInference: GLM-5.3 Flash como proveedor (v15.20.40)

**Qué se añade.** FreeInference (`freeinference.org`) con un modelo:
`glm-5.3-flash` (1M de contexto, texto + imagen). La clave vive SOLO en el
servidor, en `datos/ia_freeinference.key` (0600, leída en cada llamada).

**Lo peculiar: Cloudflare.** Al de Python le responde **403 (error 1010)**;
TODA petición —catálogo incluido— lleva User-Agent de navegador. Está fijado en
una sola constante (`FREEINFERENCE_UA`) y se usa en los tres sitios: generación,
comprobación de credencial y refresco del catálogo del panel.

**Dónde aparece.** Desplegable de IA (admin y usuarios autorizados), selector
global de «Gestión de IA», panel de IA en tiempo real (probar generación) y la
cadena «auto». Textos en es/ca/eu/gl (`ia.selFreeinference`).

**Comprobado.** `GET /v1/models` → válida (5 modelos); catálogo local la coloca
en «auto» entre Runcomputer y Vireonix; `py_compile`, `node --check`, i18n
(3487 claves) y emoji (OK) en verde.

### Runcomputer: segundo proveedor de IA gratuito (v15.20.39)

**Qué se añade.** Un proveedor más, **Runcomputer** (`api.runcomputer.id`), API
OpenAI-compatible con **dos modelos de coste 0 declarado**:

| Modelo | Para qué |
|---|---|
| `deepseek-v4.1-flash-1017` | texto general (rápido; el de por defecto) |
| `subq-savant-1.4-free` | contextos enormes (4M de tokens) |

**Cómo funciona.** La clave vive SOLO en el servidor, en `datos/ia_runcomputer.key`
(permisos 0600, leída en cada llamada: borrarla deja la fuente fuera al momento
y **sin reiniciar**). El servidor la usa en `/api/ia` con el mismo patrón que
NVIDIA: `HOSTS_IA` incluye `api.runcomputer.id`, el proveedor entra en `auto` y
en el catálogo, y `ia_comprobar_credencial` lo valida con `GET /v1/models`
(no gasta tokens). El navegador nunca ve la clave.

**Interfaz.** El desplegable de IA (administrador y usuarios autorizados) y el
selector global de «Gestión de IA» ofrecen `Runcomputer`; el panel de IA en
tiempo real permite probar generación con él, como con los demás. Textos en
es/ca/eu/gl (`ia.selRuncomputer`). La política de privacidad menciona el
proveedor en la lista de ejemplo.

**Por qué interesa.** Ya era la segunda fuente de LibraryDS; aquí cubre el
mismo hueco cuando Groq o FreeLLMAPI fallan, con coste 0 y respuesta rápida
(medida: ~6 s en texto, ~14 s con imagen en la otra app).

### Tres fallos latentes que salieron al conectar Runcomputer (v15.20.39)

Al probar el camino completo aparecieron errores que **ya estaban** en el
código y que nadie había visto porque solo se disparan en ramas de error:

1. **«Auto» no podía responder.** `_ia_candidato` usaba `funcion=tarea`, una
   variable que no existe en ese ámbito: **NameError en todos los candidatos**.
   El orquestador lo capturaba como fallo y devolvía 502 sin decir por qué. La
   tarea ahora viaja con cada candidato (`c["tarea"]`) y se pasa a `_ia_una`.
2. **`self.headers` fuera de un método** (13 funciones: `ia_alertas`,
   `descubrir_opencode`, `descubrir_nvidia`, `computo_analizar`, `free_*`,
   `drive_comprobar`, `acceso_*`, `diagnostico_entorno`). Se llaman sin
   `self`: reventaban con NameError en cuanto faltaba una credencial o el
   servicio no respondía. Ahora reciben `cabeceras=None` (o usan el `headers`
   que ya tenían) y los llamadores pasan `self.headers`, así el mensaje sale
   en el idioma de quien mira.
3. **FreeLLMAPI sin credencial** rompía también esa misma ruta (mismo
   `self.headers`); incluido en el punto 2.

Comprobado con el servidor real en local (datos temporales): catálogo con los
dos modelos gratuitos, `ia_comprobar_credencial("runcomputer")` → válida
(61 modelos), `ia_alertas()` y `diagnostico_entorno()` sin excepción, e
`orquestador_seleccionar` coloca Runcomputer entre los candidatos de «auto».


## 2026-11-22

### Modo Auto: por fin cambia según la hora (v15.20.33)

*(reportado desde producción: a las 10:41 de la mañana, «Auto» se veía oscuro)*

**La causa.** En «Auto» el código hacía `removeAttribute("data-tema")` —quitaba
el tema— y el `:root` de `css/estilo.css` **es el oscuro**. Resultado: automático
era «oscuro siempre», a cualquier hora del día, y ningún reloj lo cambiaba. La
cookie que se escribía tampoco la leía nadie.

**Lo que se ha hecho.** `js/motores/tema.js`: «Auto» se resuelve **por hora**
(de 7:00 a 19:59 claro, el resto oscuro) y se escribe **siempre concreto** en
`data-tema`; nunca se vuelve a quitar. Además cambia **solo**: se revisa cada
minuto y al volver a la app (segundo plano, enfoque, `pageshow`), para que el
cambio de las 20:00 (o las 7:00) ocurra sin recargar. El selector sigue
mostrando la elección: «Auto» sigue seleccionado aunque se esté pintando el
claro. La pantalla de entrada (`servidor.py`) usa la **misma** regla por horas
—antes miraba el «modo oscuro» del sistema, así que con el móvil en oscuro se
entraba en negro incluso a las 11 de la mañana—.

**Comprobado.** 22 casos con hora falsa (06:59→noche, 07:00→día, 10:41→día,
19:59→día, 20:00→noche…), que el atributo nunca se quita, que una elección
manual manda sobre la revisión automática, y en el navegador real: Auto→día por
la mañana, salto a las 23:00→noche, vuelta a las 10:00→día.

## 2026-11-21

### Exports: elegir destino antes de codificar + MP3 sin congelar la página

- **"Guardar como" en Mac:** el export MP3 ahora **elige carpeta/nombre ANTES
  de codificar** (el selector de carpeta necesita un gesto reciente; antes, al
  tardar la codificación, caducaba y bajaba directo). Chrome/Edge → selector del
  sistema; Safari/iOS → hoja de compartir ("Guardar en Archivos/Finder");
  cancelar → no descarga nada.
- **Sin congelar:** la codificación LAME a MP3 **cede el hilo** cada 64 bloques,
  así el navegador ya no muestra "página no responde" durante los 6-10 s.

---

## 2026-11-21

### Exports: descarga directa, sin pedir el nombre

*(cambio a petición del usuario tras probar el «Guardar como»)*

El cuadro «Guardar como» que se añadió a todos los exports molestaba: cada
descarga pedía el nombre. **Vuelve la descarga directa**, con el nombre que
propone la app (limpio, sin barras ni caracteres raros), sin preguntar nada.
Refactorizado `MDS.descargarArchivo` (en `js/app.js`), que es por donde pasan
todos: MP3, WAV, `.aup3`, CSV, SRT, MIDI y proyecto JSON.

---

### «Guardar como» en TODOS los exports de la app

*(antes cada export bajaba con un nombre fijo que ponía el programa)*

**Lo que pediste.** Al exportar a cualquier formato (MP3, WAV, .aup3, CSV,
SRT, MIDI, proyecto…), el fichero se guardaba con un nombre que definía el
sistema y no había forma de poner el que tú quisieras.

**Lo que se ha hecho.** Un único cuadro «Guardar como» (`MDS.guardarComo` +
`MDS.descargarArchivo`, en `js/app.js`) que pregunta el **nombre del fichero**
—con su extensión ya puesta— antes de descargar. Enter acepta, Escape cancela
(y si cancelas, no se descarga nada). Está en los 4 idiomas.

**Dónde se aplica** (todo lo que descarga un fichero pasa por ahí):

| Zona | Exports |
|---|---|
| App (Música, Resultado, Proyecto, Biblioteca) | Exportar MP3, Exportar WAV, Exportar proyecto JSON, Planned JSON, copias |
| Editor musical | Montaje MP3, Montaje WAV, `.aup3`, Marcadores CSV, Marcadores SRT, MIDI |
| Multipista | Exportar WAV de la mezcla |
| Compositor | Exportar WAV / MIDI / MP3 |

Refactorizado el helper común `descargar()` de `app.js`, el `descargar()` local
de `midi-exporta.js` y las descargas inline del editor para que todas pregunten
el nombre.

---

### v15.20.28 (corrección) — Los `.aup3` de Audacity 3.5+ se abren de verdad: audio real en estéreo

*(corrección del lector SQLite; comprobado con 3 proyectos reales del usuario)*

**El fallo.** Al importar un `.aup3` salía `A.firmado is not a function`: el
cuadro de importación llamaba a `firmado()` para saber si el fichero era ZIP o
SQLite, pero el módulo no la exportaba. Y al añadirla, la detección por bytes
estaba mal colocada (me saltaba el espacio de «SQLite format 3»), así que
devolvía `null` y los proyectos nuevos se intentaban leer como ZIP.

**Lo que se ha corregido** (`js/motores/editor-aup3.js`):

1. `firmado(v)` exportada y comparada como texto («SQLite format 3\0»).
2. El lector SQLite (`leerProyectoSqlite`) **ya reconstruye el proyecto con el
   módulo `aup3-sqlite.js`** (árbol B de SQLite + decodificador del «XML
   binario» de Audacity), en vez de un escaneo de bytes que fallaba.
3. El audio se extrae de la tabla `sampleblocks`: cada fila es un bloque y su
   última columna (`samples`) son **float32 little-endian crudo** (sin cabecera
   `.au`, que es solo del formato ZIP antiguo).
4. Los canales se unen: Audacity guarda el estéreo como dos pistas (`channel 0`
   y `channel 1`); cada par se junta en una pista de dos canales.

**Comprobado con 3 ficheros reales del usuario** (46–61 MB cada uno, en Node):

| Fichero | Pistas | Canales | Clips con audio | Duración | RMS (audio real) |
|---|---|---|---|---|---|
| NOA TIO_2_05.aup3 | 2 | estéreo | 3/3 | 187,9 s | sí (0,20) |
| MARTA ESCOBAR_2_05.aup3 | 3 | estéreo | 4/4 | 277,3 s | sí |
| Emilio Piano ft_ Lucie - Maison.aup3 | 2 | estéreo | 2/2 | 156,6 s | sí (0,20 / 0,13) |

Velocidad: ~1–4 s por proyecto. Desplegado y verificado por SHA256 en OuiHeberg
(el fichero servido coincide con el local).

---

## 2026-11-19

### v15.20.28 — Los proyectos `.aup3` de verdad ya se abren (SQLite, el formato nuevo de Audacity)

*(cambios locales, listos para desplegar)*

**El hallazgo.** Los `.aup3` que guarda Audacia desde 3.5 no son un ZIP: son
una base de datos **SQLite** con tres tablas (`project`, `sampleblocks`,
`autosave`). Mi módulo escribía el formato antiguo, así que esos proyectos no
se podían abrir. Se ha comprobado con un proyecto real del usuario
(`Sia_Unstoppable_2_05.aup3`, 46 MB).

**Lo que se ha construido** (`js/motores/aup3-sqlite.js`, nuevo, sin librerías):

1. **Lector de ficheros SQLite** (~200 líneas): cabecera, árboles B (hoja e
   interior), registros con sus tipos, varints y páginas de desborde. Devuelve
   las filas de cada tabla con su `rowid`.
2. **Decodificador del «XML binario»** de Audacity: diccionario de nombres +
   campos, en little-endian (los enteros los escribe la máquina). Reconstruye
   el XML del proyecto tal cual.
3. **Conversión a pistas**: los `waveblock` se buscan por `blockid` en
   `sampleblocks`, las muestras son float32 little-endian, y las dos pistas de
   un par estéreo se emparejan en una sola.

**Comprobado con el fichero real**, en Node y en el navegador:

| | Resultado |
|---|---|
| Pistas leídas | 2 estéreo (103,0 s y 25,6 s) |
| Audio | real, no silencio (rms 0,238) |
| Canales | 2 por pista, ambos con sonido |
| Velocidad | 17,6 s para 46 MB |
| Formato | detectado por la firma del fichero |

Detalles corregidos por el camino: los `float`/`long long` del serializador van
en little-endian; las etiquetas hay que cerrarlas; las pistas estéreo se
emparejan por canal adyacente (no por el atributo `linked`, que hacía que se
recortara el audio de una pista contra la otra); y las pistas con el mismo
nombre se numeran para distinguirlas en el editor.

Pruebas: correos y bajas 67/67, i18n 2.759 claves con 0 faltan.

### v15.20.26 — Comprobado con datos: a «Varios» llegan todos y el remitente no recibe copia

*(sin cambios de código: verificación y pruebas nuevas)*

**Lo que se ha comprobado.** La suite `correos_bajas_prueba.py` captura ahora los
mensajes que salen de verdad por el SMTP (no lo que dice la cabecera) y mira a
quién va cada uno:

| Comprobación | Resultado |
|---|---|
| Envío a **Varios** con 3 elegidos | llegan los 3, **cada uno en su propio mensaje** |
| El remitente `detect.studio.pro@gmail.com` | **no recibe ningún correo** (0 de 3) |
| Envío a **Todos** | un correo por persona, el remitente no está entre ellos |
| Envío a **Uno** | un solo mensaje, para esa persona |
| Quien pidió la baja | queda fuera automáticamente (y se informa de quién) |

**Sobre la duda del bombo de 100 correos**: cada mensaje lleva UN destinatario en
el sobre y el remitente solo aparece en la cabecera «De», así que no se entrega
ninguna copia. Los 100 mensajes que se ven en Gmail están en la carpeta
**«Enviados»**, que es el registro normal de haber enviado 100 correos, no 100
recibidos. Es el precio de que cada persona tenga su propio enlace de baja: sin
eso, valdría un único correo en copia oculta.

Durante la comprobación apareció un falso positivo propio: dos cuentas seguían
dadas de baja de pruebas anteriores y el sistema las excluía **correctamente**;
el test se ha corregido para restablecer las altas antes de medir.

Pruebas: correos y bajas **67/67** (8 nuevas), correos 32/32, admin 15/15,
i18n 2.759 claves con 0 faltan.

### v15.20.25 — La vista previa del correo ahora abre SIEMPRE (ya no depende del servidor)

*(cambios locales, listos para desplegar)*

**La vista previa no abría en producción.** En local funcionaba y en producción
no, así que el fallo no era el código del cuadro sino la petición al servidor:
si esa petición fallaba por lo que fuera, el botón se quedaba deshabilitado y no
se veía absolutamente nada.

Ahora la vista previa **se monta en el cliente** y el servidor solo la mejora:
- Si el servidor contesta, se usa SU html, que es el del correo real.
- Si el servidor falla, tarda o la ruta no existe, se muestra la versión de
  cliente: mismo envoltorio blanco, logo, botón corporativo en las novedades y
  pie de baja. **La previsualización nunca se queda en nada.**
- Cualquier error se ve escrito en el cuadro, con el motivo.

Medido en el navegador: con el servidor, abre en 300 ms con 3.446 caracteres de
HTML; con el servidor caído a propósito, abre en 150 ms con 3.417 caracteres y el
botón incluido.

Pruebas: correos y bajas 94/94, i18n 2.759 claves con 0 faltan.

### v15.20.24 — El cuadro de correo: el mensaje ya ocupa todo el ancho (medía 192 px)

*(cambios locales, desplegado el 20-11-2026)*

**El cuadro no era pequeño: el campo del mensaje lo era.** La caja medía 960 px,
pero el `<textarea>` del mensaje medía **192 px**: la regla
`.correo-fila label { display: inline-flex }` encogía las etiquetas a su contenido
y el campo se quedaba con el ancho de la palabra «Missatge». Lo mismo le pasaba al
asunto.

Ahora los campos de texto (asunto y mensaje) ocupan **todo el ancho de la fila**:
medido en el navegador, **918 px de ancho por 560 de alto** (antes 192 × 454). La
caja sube a 1180 px y el mensaje a 560 px, redimensionable.

Con una pantalla ancha, el cuadro queda a 1180 px y el mensaje a unos 1140 × 560.

Correcciones de esta ronda, todas medidas en el navegador: plantillas en el idioma
de la aplicación al abrir el cuadro, novedades traducidas al idioma del envío,
vista previa del correo, y ahora el ancho real del campo de mensaje.

Pruebas: correos y bajas 94/94, i18n 2.756 claves con 0 faltan.

### v15.20.23 — El cuadro de correo se abre en el idioma de la app, las novedades entan traducidas y hay vista previa

*(cambios locales, listos para desplegar)*

**1. El cuadro de correo se abría en español siempre.** Pedía las plantillas al
servidor sin decirle el idioma, así que con la aplicación en catalán, euskera o
gallego el cuadro aparecía en castellano y había que cambiar el desplegable a
mano. Ahora las plantillas se piden **en el idioma de la aplicación** desde el
principio, y el desplegable sale ya marcado.

**2. El hueco `[Novedades de la versión]` no se rellenaba.** Dos fallos
encadenados: las novedades se pedían con `POST` a una ruta que es solo de
lectura (404) y después se leía un campo interno que el servidor no envía.
Ahora se piden por `GET` con `?idioma=` y se lee la lista pública, que viene ya
traducida: **las novedades del correo salen en el idioma del envío**. Si no se
pueden leer, se pone una línea corta en ese idioma: el hueco nunca se ve escrito
en el correo.

**3. Vista previa del correo.** Botón «Vista previa» junto a «Enviar» que abre el
correo **tal como lo va a recibir el destinatario** (mismo envoltorio, mismo
botón, mismo pie de baja), sin enviar nada. El nombre se sustituye por uno de
ejemplo y el enlace de baja es genérico a propósito: una previsualización no
puede dar de baja a nadie. Es solo para administradores.

**4. El cuadro es más ancho todavía** (900 → 1080 px) y el mensaje más alto
(340 → 420 px, redimensionable), tras la petición de que se veía pequeño.

Corregido también un fallo mío de la ronda anterior: la comprobación del idioma
usaba `indexOf` sobre una lista de parejas `[código, nombre]`, así que nunca
encontraba el código y forzaba el español.

Pruebas: `correos_bajas_prueba.py` **94/94** (nuevas: la vista previa responde,
sustituye el nombre, lleva el botón y el pie, no genera token real y es solo para
administradores), correos 32/32, SMTP 15/15, cuentas por correo 23/23, admin
15/15, editor 57/57 · 74/74 · 19/19, i18n 2.756 claves con 0 faltan.

### v15.20.19 — Los avisos por correo llegan a todos, cada uno con su enlace de baja, y queda registro de quién sale y quién vuelve

*(cambios locales, pendientes de autorización de despliegue)*

**El circuito de bajas estaba roto en tres sitios y no se había notado.** El
método que recibía el formulario de la página pública no existía (un 500 al
pulsar el botón), las dos rutas estaban detrás del control de sesión (el enlace
del pie del correo acababa en la pantalla de entrada) y la página llamaba a dos
funciones que tampoco existían. Corregido desde la raíz: la ruta pública va
antes de la compuerta y la autorización es el token, que es lo que demuestra el
enlace.

**1. Las cuentas gratuitas reciben los avisos.** Los envíos se resolvían solo en
`usuarios.json`, así que quienes entraban con la prueba por correo (código de un
solo uso) no recibían nunca un aviso —ni podían darse de baja de algo que no les
llegaba—. Ahora el grupo de destinatarios sale de los dos registros, y se
distingue lo que es cuenta de lo que no: **fuera los registros sin verificar**
(alguien escribió un correo para pedir la prueba y no terminó), **fuera las
bloqueadas** y las borradas. El servidor dice cuántos se han saltado y por qué.

**2. Historial de altas y bajas.** Cada cambio se apunta en la cuenta con fecha
y hora, acción, origen (enlace del correo o Admin) y autor. El estado actual
(`baja_correo`) sigue intacto —es lo que consulta el envío—, y en
Administración se ve la fecha desde la que alguien está fuera y su historial
completo en un desplegable por fila.

**3. Un enlace de baja por persona, también en los envíos a varios.** Antes la
tanda llevaba un enlace genérico al pie, así que darse de baja exigía entrar con
la cuenta en el navegador: para quien no está dentro de la app era no poder. Y el
enlace único servía igual para dar de baja a otro. Ahora **se manda un correo por
destinatario**, cada uno con su token, todos por la misma conexión SMTP. La
privacidad mejora: no hay lista de direcciones en ningún sobre, cada mensaje va a
una sola.

**4. Seguridad.** Comparación de tokens en tiempo constante recorriendo los dos
registros completos (el tiempo de respuesta no delata si un token estaba al
principio o al final); token inválido, manipulado, ajeno o vacío se rechaza sin
tocar nada; los tokens **no salen en el registro del servidor** ni en ninguna
respuesta.

**5. Se puede dar de baja (o de alta) desde Administración**, para quien lo pide
por teléfono o por otro correo, y queda en el mismo historial con el nombre del
administrador que lo hizo.

**6. Proyectos `.aup3` de Audacity.** Módulo propio (`js/motores/editor-aup3.js`,
sin librerías: el ZIP lo resuelve el navegador con `DecompressionStream` y los
bloques son `.au` de Sun) con «Importar .aup3…» y «Guardar .aup3…» en el menú
Archivo. Se conservan pistas, clips en su posición, fundidos (como envolvente,
para que se vean al abrirlo) y marcadores (como pista de etiquetas). Ida y vuelta
comprobada muestra a muestra, con ZIP sin comprimir y con DEFLATE real.

`herramientas/correos_bajas_prueba.py` (nuevo): 52 comprobaciones del circuito
completo con datos aislados y SMTP simulado —envío individual, envío a varios con
enlaces distintos, baja y alta desde cada enlace, token ajeno, tokens inválidos,
exclusión de dados de baja, inclusión de cuentas OTP reales, exclusión de
registros temporales, cambios desde Admin y tokens fuera del registro.

### v15.20.16 — de-click: de colgarse a tardar 2 segundos, y sin tocar la música

*(cambios locales, pendientes de autorización de despliegue)*

**El de-click se colgaba.** Recalculaba la mediana del salto muestra por
muestra (ventana de 1024). Con la canción real del usuario (172 s, estéreo, 7,6 M
de muestras por canal) el navegador dejaba de responder. Ahora los saltos se
calculan una vez y el umbral se decide por bloque: **1.976 ms**.

**Y el fallo que había detrás: los falsos positivos.** Un detector que «arregla»
música que está bien es peor que no arreglar nada. Las tres versiones que se
midieron contra la canción real dejaron 9.398, 9.398 y 740 detecciones falsas.
La que funciona es la que define a un chasquido frente a la música: una
**excursión corta que vuelve** —la muestra se desvía más de la mitad del pico
local y la señal está de vuelta en su sitio dos y tres muestras después—. Un
ataque musical se queda donde sube, así que no se toca. Resultado: 1 detección
(el clic inyectado), las zonas de control **bit-exactas** y el hueco acotado a 8
muestras.

## 2026-11-17/18

### v15.20.14 — El Editor profesional parece Wavacity, los fundidos se ven, y ya se puede escribir a los usuarios

*(cambios locales, pendientes de autorización de despliegue)*

**1. El Editor profesional se viste de aplicación de escritorio.**
Barras grises planas, botones rectos con filete fino, menús como los de
Windows/Mac, transporte ▶ verde / ⏸ naranja / ⏹ rojo, panel de pista gris con su
nombre y sus botones M/S/✕ en pequeño, y la **onda azul sobre gris**. Paleta
propia (`--pro-*`) con juego claro y oscuro, para que la ventana acompañe al
tema de la app. Todo con alcance `.em-pro-flotando`: la pestaña del editor no
cambia ni un píxel.

**2. Los fundidos se ven de verdad y no dejan marcas.**
Se quitaron las etiquetas de canal («I»/«D») que el dibujo repetía en cada clip,
las dos líneas naranja que marcaban los fundidos, los círculos de la envolvente
y de la automatización (ahora solo aparecen al arrastrar uno), las barritas de
los extremos de la selección y el nombre de pista repetido dentro de la onda.
El fundido se muestra en la **amplitud de la onda**, que es lo que el usuario
reconoce; y la vista se coloca sola sobre el trozo elegido (antes un fundido de
1,5 s ocupaba seis píxeles y no se veía nada). Se pueden encadenar varios
fundidos sobre el mismo trozo sin volver a marcarlo.

**3. El panel de sesión se pliega y sus botones miden lo mismo.**
Botón «Panel» en la barra de ventana (preferencia guardada) y rejilla de
columnas iguales para los botones y las marcas rápidas.

**4. Aviso al abrir el editor en una pantalla pequeña**, en los cuatro idiomas.

**5. Se puede escribir a los usuarios desde Administración.** Cuadro flotante con
De (`SkateDS <detect.studio.pro@gmail.com>`), A quién (uno / varios / todos),
tipo de mensaje (novedades, caídas o reinicios, con plantillas editables), asunto
y mensaje libres. **En copia oculta de verdad**: un solo mensaje, los
destinatarios van en el sobre y el «Para» muestra al remitente. Sale con el logo
de la marca incrustado y en texto + HTML. Las plantillas viven en el servidor y
quién recibe cada correo se resuelve allí: desde el navegador no se puede colar
ninguna dirección ajena.

**6. Fallo real corregido: el service worker dejaba la app a medio cargar.**
Si el servidor fallaba justo al cambiar de versión, los ficheros con `?v=` nuevo
no tenían copia en caché y no llegaban nunca (el botón del editor no respondía).
Ahora se busca la copia por ruta sin el `?v=`.

**7. i18n auditada**: nueva herramienta `herramientas/i18n_auditoria.js`
(2.714 claves, 0 faltantes en ca/es/eu/gl) y 11 claves que faltaban en los cuatro
idiomas, añadidas.

## 2026-11-16

### v15.19.6 — Gestión de IA más honesta y copias que sí incluyen el router

*(cambios locales, pendientes de autorización de despliegue)*

**1. El catálogo ya no marca FreeLLMAPI como disponible si no puede generar.**
`disponible` miraba solo si existía el fichero del token. Con el token puesto y
**cero claves de proveedor** el router responde y su catálogo público tiene
cientos de modelos, pero toda generación falla: el panel daba por bueno un router
que no puede trabajar. Ahora
`ia_freellmapi_puede_servir()` consulta al router por su API de administración
y distingue tres estados, porque «no puede servir» y «no he podido comprobarlo»
no son lo mismo: `sirve` (tiene ≥1 clave), `no_sirve` (comprobado, 0 claves) y
`desconocido` (router caído o sin credenciales). En `desconocido` no se afirma
que sirva: queda no disponible con el motivo antecedido de «sin confirmar: …».
Cache de 5 minutos, mismo patrón que el de NVIDIA.

**2. Las copias de seguridad incluyen los datos del router.** `backup.py`
declaraba un solo secreto (`ia_groq.key`) y `grep freellmapi backup.py` daba 0
resultados: la base de datos, `.encryption-key`, `freellmapi.token` y
`flm_admin.json` no se copiaban por ninguna vía, aunque la documentación anterior
afirmaba lo contrario. Perderse la BD o la clave hacía **irrecuperables** las
claves de proveedor cifradas en ella.

Ahora la BD se copia con la **API `backup()` de sqlite3** (copia EN LÍNEA), no
con un `cp`: está viva y en modo WAL, y un volcado a lo bruto puede quedar a
medio escribir. Los tres secretos viajan en el fichero cifrado, con su ruta
relativa para que al restaurar vuelvan a su sitio. Un fichero de 0 bytes no
cuenta como BD.

**Comprobado.** 9 pruebas nuevas sobre la **BD real de producción** con su WAL:
la copia contiene lo mismo que el original, pasa `PRAGMA integrity_check`, y la
copia consistente nunca tiene menos datos que el volcado a lo bruto. **161
pruebas OK en 11 suites.**

### v15.19.5 — Corregido: el router de IA se lanzaba dos veces en cada arranque

*(cambios locales, pendientes de autorización de despliegue)*

**El defecto.** En cada arranque el router FreeLLMAPI se lanzaba **dos veces** y
se quedaba un proceso Node de más (~76 MB) compartiendo la base de datos. Se veía
en el registro del router, que anunciaba dos puertos: `31415` y `31416`.

**La causa.** En `flm_arranque.py`, el hilo de arranque y el hilo vigilante
llaman a la vez a `asegurar()`. La guarda era «mirar si el puerto está libre y
lanzar», que **no es atómica**: los dos pasaban la prueba y lanzaban un `node`
cada uno; el segundo caía al `31416` por el *fallback* de puerto del propio
router. No rompía nada —SkateDS usa el `31415`—, pero malgastaba memoria en
cada reinicio.

**El arreglo.** La decisión de lanzar ahora ocurre dentro de dos cerrojos:

- **de módulo** (`threading.Lock`): serializa los hilos de este proceso, que es
  la carrera real observada;
- **de fichero** (`arranque.lock` con `O_CREAT|O_EXCL`): cubre el caso de que
  otro proceso llame a la vez, por ejemplo alguien ejecutando
  `python3 flm_arranque.py` a mano mientras la aplicación corre. Un cerrojo
  huérfano (proceso muerto) se retira y se reintenta, para que un bloqueo
  antiguo no deje el router sin arrancar nunca.

**Comprobado.** 8 pruebas nuevas en `pruebas_gestion/test_flm_cerrojo_arranque.py`:
el cerrojo se adquiere cuando está libre, se respeta cuando lo tiene otro
proceso vivo, se retira cuando es huérfano, la carpeta se crea si falta (si no,
el `O_EXCL` fallaría y el router no arrancaría **nunca**), 8 llamadas
concurrentes lanzan **una sola vez**, y el cerrojo se suelta incluso si algo
falla. **143 pruebas OK en 9 suites.**

### v15.19.4 — Corregido: versión y fecha pegadas en el histórico

*(cambios locales, pendientes de autorización de despliegue)*

**Corregido.** En el historial del cuadro de novedades (el que abre el botón
«Novedades»), la versión y la fecha salían pegadas: «15.18.215-11-2026».
La causa es que `<strong>` y `<span>` son elementos en línea y no había nada
entre ellos en el DOM, así que el navegador los juntaba. Ahora el separador
« — » es texto de verdad, igual que en la cabecera, y no depende de ningún
margen de CSS.

Verificado en el navegador sobre las seis versiones publicadas:
`15.19.4 — 16-11-2026` … `15.18.2 — 15-11-2026`, sin errores de consola.

### v15.19.3 — Historial de novedades y título del panel por idioma

*(cambios locales, pendientes de autorización de despliegue)*

**1. El botón «Novedades» muestra también las versiones anteriores.** El
endpoint público acepta `?todas=1` y entonces devuelve además las novedades ya
retiradas, ordenadas de la más nueva a la más antigua. El aviso automático pide
siempre sin ese parámetro, así no se dispara con notas de versiones antiguas.
La audiencia se filtra igual en el historial.

**2. Corregido: la tabla de «Administración › Novedades» mostraba el título
como `[object Object]`.** El panel recibe el título en los cuatro idiomas (para
poder traducirlo), y la tabla lo pintaba tal cual. Ahora se resuelve al idioma
de la interfaz (`MDS.i18n.actual`), con español como reserva.

### v15.19.2 — Novedades traducidas, panel de administración y cuadro simplificado

*(cambios locales, pendientes de autorización de despliegue)*

**1. Cuadro de novedades simplificado.** Fuera la redundancia: se cierra con
la X de arriba (antes había dos botones de cierre, uno en la cabecera y otro
abajo) y también con Escape o tocando el fondo. La versión y la fecha están
solo en la cabecera; con una sola novedad no se repite nada en el cuerpo. Con
varias novedades consultadas, cada una conserva su versión para poder
distinguirlas.

**2. Novedades en cuatro idiomas.** El cuadro sale en español, catalán,
euskera y gallego, según el idioma elegido en el selector (cookie
`mds_idioma`). El servidor resuelve el texto en cada petición: no es el
cliente quien traduce, así no hay un idioma por versión del caché.

**3. Panel «Administración › Novedades».** Crear, modificar y borrar notas de
versión. Cada mensaje puede ser «para todos» o «solo administración», y se
define cuántas veces se muestra cada aviso (visualizaciones máximas). El
administrador edita UN idioma y los demás se conservan: al guardar se fusionan
los textos, no se pisan.

**4. Audiencia filtrada en el servidor.** Los mensajes marcados «solo
administración» no llegan al cliente si no hay sesión de administrador. Ya no
basta con ocultarlos en la interfaz: se quitan antes de construir la respuesta,
y si una novedad se queda sin ningún mensaje visible, no se incluye.

**5. Contador de visualizaciones por usuario.** El servidor apunta qué
novedades ha visto cada quien (`novedades_vistas.json`) y cuántas veces, con
protección contra recargas: si la última marca es de hace pocos segundos, no
se cuenta otra vez. Modificar una novedad NO borra el contador: se guarda por
id, así las visualizaciones ya registradas siguen en su sitio.

**6. Endpoint público `/api/novedades`** con `versiones` (las que tienen notas
visibles) además de la versión, los segundos y las notas. La respuesta pública
ya no arrastra los textos crudos por idioma: esos son del editor.

**7. Corregido:** al guardar una novedad el servidor moría con
`UnboundLocalError` (variables usadas antes de definirse) y con `KeyError` al
tratar el mapa de idiomas como una cadena. También se perdían las traducciones
en cada lectura porque la normalización recalculaba los textos crudos desde la
versión resuelta a español.

### v15.19.1 — Mensajes por idioma y arreglo de la cabecera

*(cambios locales, pendientes de autorización de despliegue)*

**1. Cabecera sin espacio de más.** El título del cuadro dice «Novedades de la
versión 15.19.1 — 16-11-2026», sin espacio entre la versión y la fecha.

**2. Mensajes con audiencia propia.** Un mismo cuadro de novedades puede
llevar avisos para todos y avisos solo de administración: la marca va en cada
mensaje, no en la novedad entera.

**3. Traducción de los mensajes.** Los mensajes aceptan texto por idioma
(`{es, ca, eu, gl}`) o texto suelto, para no romper las notas anteriores.

### v15.19.0 — Novedades de la versión, con aviso automático y duración configurable

*(cambios locales, pendientes de autorización de despliegue)*

**1. Aviso automático de novedades.** La primera vez que se entra en una
versión nueva aparece un cuadro con lo que ha cambiado, con el diseño de
SkateDS (mismos tokens, botón X, cierre con Escape o tocando el fondo). Se
cierra solo cuando la cuenta atrás llega a 0.

**2. Cuenta atrás visible.** El cuadro muestra «Se cierra en N…» bajando hasta
0. Los segundos los configura el administrador.

**3. Duración configurable desde Administración.** Administración › Ajustes
tiene «Segundos del aviso de novedades» (entre 3 y 60, por defecto 10). El
valor se guarda en el servidor y lo aplica a todos los usuarios sin necesidad
de nueva versión. Los valores imposibles se rechazan con el motivo.

**4. Botón fijo «Novedades».** Debajo del cuadro de la versión, para consultar
las novedades cuando se quiera; abre el cuadro sin cuenta atrás.

**5. Una sola aparición por usuario y versión.** La marca es de la versión, no
de la duración: cambiar los segundos no hace reaparecer un aviso ya cerrado.

**6. Endpoint público `/api/novedades`** (sin sesión) con la versión, los
segundos y las notas de cada versión, leídas de `novedades.json`.

**7. Corregido:** el envoltorio de traducción del módulo de novedades
descartaba las variables, así que la cuenta atrás mostraba «Se cierra en {n}…»
en crudo. Ya interpola.

## 2026-11-15

### v15.18.2 — Pantalla «Importar desde URL»: una sola pantalla, un solo reproductor

*(cambios locales, pendientes de autorización de despliegue)*

**1. La pantalla, arreglada de raíz.** El reproductor ya no se duplica (el
bloque viejo de «Previsualización» se apaga cuando la canción identificada trae
el suyo, y las zonas pasan a una columna), la carátula va centrada a 180 px
sobre los datos, el botón de cerrar es una X de verdad (fondo del panel y
borde, no el violeta de acción) y el mensaje de «listo» y la barra de progreso
usan el cian frío del sistema en vez del verde genérico. El candidato se cierra
en cuanto se confirma, y al reabrir el importador no queda la canción anterior
en pantalla.

**2. Reproductor en más sitios.** Apple Music y Deezer usan su reproductor
OFICIAL (embed.music.apple.com y widget.deezer.com, comprobados hoy). Amazon
Music y TIDAL, que no publican reproductor insertable, se escuchan con la vista
previa de 30 s del catálogo de iTunes encontrada por el nombre del enlace —y se
marca como coincidencia para que confirmes el nombre—.

**3. TikTok e Instagram, el mismo camino que Spotify.** Ya no se descarga de la
red social: se leen los metadatos, se busca la canción en YouTube, se te
muestra el nombre y solo si confirmas se descarga del candidato. Si la red
social bloquea la IP o pide sesión, se dice el motivo real.

**4. TIDAL, con reproductor oficial.** `embed.tidal.com/tracks/<id>` (vía
oficial de TIDAL, comprobada con enlaces vivos), metadatos de la página
pública. 

**5. Tres plataformas nuevas: Vimeo, Bandcamp y Mixcloud.** Vimeo por su
oEmbed público; Bandcamp por las etiquetas og: de la página del artista, con
su EmbeddedPlayer oficial; Mixcloud por su oEmbed público (sin clave), que
además distingue una SESIÓN de DJ de una canción. Las tres sólo identifican:
el audio sale del candidato confirmado.

**6. Detalles de la pantalla.** El bloque dice «Contenido del enlace» en las
redes sociales (no se confunde la leyenda del vídeo con el título de la
canción) y el candidato dice «Descarga desde: YouTube/SoundCloud». Al cerrar,
reiniciar o pegar otro enlace, el reproductor se apaga de verdad (antes
quedaba sonando o a 0×0).

## 2026-11-14

### v15.18.1 — Gestión de FreeLLMAPI: estados reales, prueba general y seguridad del servidor

**Nada de «hay clave guardada» = «funciona».** La sección «Gestión de IA»
ahora dice la verdad sobre cada proveedor y cada modelo, y el servidor deja
de filtrar datos sensibles y de enterrar los errores reales bajo trazas de
clientes ruidosos.

**1. Estados REALES de proveedores y claves (VERDE / AMARILLO / ROJO).**
La tabla «Proveedores y claves» ya no muestra solo «claves activas 1/1»:
lee la salud que el router mantiene de verdad (`GET /api/keys`: status,
última comprobación, última vez que funcionó y motivo del fallo) y la
traduce: **verde** solo si el router vio funcionar alguna clave, **rojo**
solo si todas fallan por autenticación (401/403 o estado invalid/revoked),
**amarillo** para todo lo demás —sin comprobar, enfriándose, desactivada, o
un fallo del proveedor que no es de la clave (timeout, cuota puntual).
Un corte del proveedor ya no se pinta como clave muerta. Los valores de
las claves NUNCA salen: solo metadatos.
Corregido en el proceso: `catalogo()` pedía `/v1/models` sin enviar la
clave unificada, así que el panel decía «sin catálogo» teniéndolo.

**2. Modelos organizados por proveedor.** Con cientos de modelos, la tabla
plana era ingobernable. Ahora: desplegable de proveedor (con recuento) →
desplegable de los modelos DE ESE proveedor, con filtro por texto para
catálogos grandes, y el detalle del modelo elegido con su última
comprobación real. Nada de proveedores ni modelos se pierde ni duplica.

**3. «PROBAR TODOS LOS MODELOS» (botón general).** Comprueba de verdad cada
modelo activo (o los de un proveedor), reutilizando la misma ruta que el
botón individual (`POST /api/models/:id/test` —no hay dos mecanismos—),
con **concurrencia limitada a 3** en el servidor: ni el router ni los
proveedores gratuitos se ahogan. Progreso en vivo (comprobados / total,
correctos / fallidos), resultados parciales conservados si algo falla, y
motivo concreto por modelo. La prueba individual sigue igual.

**4. «IA en tiempo real» ordenada por estado.** Antes se ordenaba
alfabéticamente y un modelo caído salía entre los que funcionaban. Ahora
el orden es **obligado: 🟢 operativas → 🟠 en pruebas/sin verificar → 🔴
caídas**, y dentro de cada grupo por nombre. Los estados salen de
`ia_tiempo_real.json`, que se alimenta con las pruebas reales de modelo
(cada prueba individual y la general la actualizan), no de colores
decorativos.

**5. Seguridad del servidor (revisión completa).**
· **La carpeta `datos/` NUNCA se servía como tal:** el permiso de estáticos
miraba solo el NOMBRE del fichero, y ficheros con extensión permitida y
nombre ausente de la lista (`flm_admin.json` —contraseña del router—,
`sesiones.json` —sesiones vivas—, `drive_token.json`, `rclone.conf`,
`servidor.log`, `freellmapi.log`) salían a CUALQUIER sesión, incluida la de
prueba gratuita. Ahora se rechaza el directorio, no el nombre, y la lista
`NUNCA_SERVIR` crece como segunda barrera.
· **`BrokenPipeError` y «Bad HTTP/0.9 request type»:** la traza completa de
cada cliente que cuelga o escanea el puerto entraba en la consola y
enterraba los errores reales. El servidor distingue ahora error de cliente
(una línea en el registro, sin traza) de error de programa (traza
completa, como siempre).
· Pruebas: 10 comprobaciones contra el servidor REAL (datos/ con y sin
sesión, traversal, `.env`/`.git`, cliente ruidoso, rutas FLM protegidas).

**Corrección menor:** las dos pruebas del importador universal codificaban
capacidades antiguas del módulo de identificación (v15.17.0 documentó los
cambios: Spotify y Deezer exponen el reproductor oficial vía oEmbed, Amazon
no expone metadatos). Alineadas a la declaración real, manteniendo su
propósito anti-falsas-promesas.

**Backups:** `versiones/version_pre_15.18.1.txt`, `versiones/index_pre_15.18.1.html`,
`versiones/sw_pre_15.18.1.js`, `backups_locales/pre_mision_flm_gestion_20261114_065416/`.
**No desplegado. Producción intacta.**

---

## 2026-11-13/14

### v15.18.1 — Desplegada en OuiHeberg (18 ficheros verificados byte a byte)

Subida completada el 14-nov (18:57–19:20) con copia de seguridad previa de 740 MB
(`backups_locales/backup-prod-pre-v15-18-1-20261114_185741/`, 1.848 ficheros con
manifiesto SHA-256, incluidos `datos/` íntegro y los binarios de `bin/`).

Entran en producción: la gestión de FreeLLMAPI con estados reales y prueba general,
la seguridad del servidor (carpeta `datos/` nunca servida), el importador universal
(15.17.x) y el editor musical (15.18.0). **Pendiente del reinicio en OuiPanel** para
que el proceso cargue el código nuevo. Detalle y SHA-256 de los 18 ficheros:
`docs/DESPLEGUE-15.18.1-REGISTRO.md`.

---

### v15.16.4 — FreeLLMAPI propio en OuiHeberg: identidad independiente (parche de producción)

**Subido y verificado (SHA-256). Pendiente del reinicio de OuiPanel.**

La instancia de FreeLLMAPI que corre dentro del contenedor de SkateDS había
heredado la cuenta de administración, las claves de proveedor y la clave de
cifrado de la instalación del Mac (su base de datos se copió el 11-nov). Esta
versión le da identidad propia, sin tocar el frontend ni la configuración
pública:

· **`flm_arranque.py` (v2)** — al arrancar con una base de datos nueva, crea
la cuenta de administración por la ruta oficial del router
`POST /api/auth/setup`, adopta la clave de cifrado nueva (`.encryption-key.nueva`,
solo si no hay cuentas que proteger), sincroniza la clave unificada a
`datos/freellmapi.token` (0600) y programa la copia oficial diaria. Todo
idempotente, sin secretos en los registros y con degradación limpia: si algo
falta, SkateDS sigue funcionando con el resto de proveedores.

· **`flm_admin.py`** — `catalogo()` ya envía la clave unificada al pedir
`/v1/models` (antes la leía solo para informar, así que el panel decía «sin
catálogo» teniéndolo).

· **Base de datos nueva** — la anterior (con las credenciales heredadas) se
aparta a `datos/freellmapi/freeapi.db.pre-identidad-20261113` (no se borra) y
queda copia local en `backups_locales/`. Las claves de proveedor se añaden
después desde «Gestión de IA», por decisión del usuario.

Pruebas: réplica local con la misma build del servidor (setup 201 / repetido
409, login 200, `/v1/models` 200 con 317 modelos, chat real 200, copia oficial
con restauración verificada, rotación de clave) y 15 pruebas unitarias de la
lógica nueva (`pruebas_gestion/test_flm_arranque_v2.py`), todas en verde.
El repositorio local sigue en su línea del editor (`15.17.x`); este parche solo
sube producción a **15.16.4**.

Detalle completo: `docs/DESPLEGUE-FLM-IDENTIDAD-15.16.4.md`.

---

## 2026-11-13

### v15.18.0 (continuación 2) — defectos de interfaz de la auditoría (serie U)

Separados a propósito de las D1–D11 para que cada arreglo sea atribuible.

**U1 — «Ver → Mostrar regla» y «Ver → Mostrar pistas» ya son interruptores reales.** Los dos estados existían desde el principio en el interfaz, pero nadie los aplicaba: la regla se dibujaba siempre y los dos menús se limitaban a escribir un mensaje de confirmación. Ahora conmutan y repintan. Es un caso de lo que esta misión quiere evitar: un control que aparenta funcionar.

**U2 — el volumen del clip ya no se aplica dos veces al dibujar.** La onda se multiplicaba por `clip.volumen` después de pedirle a `M.valorDeGanancia` la curva, y esa función ya lo multiplica. El resultado era una amplitud dibujada del cuadrado frente a la real: con ganancia 0,5 la onda se veía a la mitad de alto de lo que sonaba. Una sola curva, un solo sitio donde se aplique, que es la regla que mantiene sincronizadas la vista y el oído.

**U3 — «Generar → Silencio…» generaba lo que decía.** Ejecutaba `silenciar()` —que silencia la selección— en lugar de `_generarSilencio()`, la función que existía precisamente para crear una pista de silencio y que no tenía ningún menú.

**U4 — generadores duplicados: no corregido, con la razón documentada.** Hay dos familias de `_generarTono`, `_generarRuido`, `_generarBarrido` y `_encontrarPicos`. La auditoría la detectó como código muerto y tiene razón en que una familia es inalcanzable, pero **no son equivalentes**: la sombreada es la única que soporta square, sawtooth, triangle y control de amplitud, mientras que la activa solo hace senoidal. Borrarla habría tirado la única implementación de esas formas de onda. Se deja intacto a la espera de decisión, igual que `editor-clipboard.js`.

**Pruebas:** 18 suites, 0 fallos.

---

### v15.18.0 (continuación) — verificación con audio real y una regresión propia corregida

**Verificado en el navegador con un MP3 real de 172 s**, no solo en Node: el audio se carga por el selector de ficheros, se selecciona un tramo, se copia, se crea una pista en blanco desde el menú *Pistas → Añadir pista en blanco* y se pega con Ctrl+V. La pista, que estaba vacía, queda con forma de onda dibujada (209.591 píxeles de señal, proporcionales al tramo copiado) y el editor confirma «Pegado». **El pegado en pista vacía queda demostrado con audio real.** También se confirman los 3 y 6 ciclos de navegación con una sola pulsación de «Añadir pista».

**Regresión encontrada durante esa verificación y corregida (D11).** Al comprobar el deshacer se vio que Ctrl+Z no cambiaba nada. La causa era de la propia corrección D8: había colocado `pushHist()` después de `M.pegar()`, y como `pushHist()` guarda el estado actual, guardaba la composición ya pegada. Se ha movido antes del pegado. Queda registrada la invariante: **toda operación debe llamar a `pushHist()` antes de mutar el modelo**.

**Bloqueo real, no un resultado inventado:** después de la comprobación del pegado, el navegador del entorno dejó de importar audio (`setInputFiles` ya no crea pista ni muestra estado). Sinaudio no se puede medir fundido ni deshacer sobre la onda, así que esas tres comprobaciones **no se han verificado en navegador**; sí lo están a nivel de modelo (57/57 de la batería propia y 114/114 de señal generada en `multipista_audio_prueba`), pero **no las ha oído el usuario**.

**Estado:** 18 suites, 0 fallos. Sin cambios en producción ni en otros módulos.

---

### v15.18.0 — Editor musical: diez defectos de causa raíz corregidos y verificados (auditoría propia)

**No es una lista de parches: cada corrección ataca el mecanismo que producía el fallo.** Para no dar por buenas las afirmaciones de los documentos previos, se escribió una batería independiente (`herramientas/editor-auditoria-prueba.js`, 57 comprobaciones) que reproduce cada incidencia desde el código.

**(1) Pegar entre pistas, también en pistas nuevas o vacías.** El fallo no era «el ID no coincide»: `M.pegar()` filtraba con `soloPistas.indexOf(p.id) < 0` mientras las otras quince operaciones del modelo usan `pistaEnSeleccion()`, así que con una lista vacía no pegaba en ninguna pista. Además hacía `push` directo, de modo que pegar sobre audio existente apilaba clips solapados (se oían las dos capas a la vez y la onda no se correspondía con el sonido). Ahora la semántica es la de Audacity al pegar sin selección: se parte el clip en el cursor, se desplaza lo que viene detrás y no se destruye nada. También se ha eliminado un `clipExistente` que se calculaba y no se usaba nunca, y que documentaba un comportamiento inexistente.

**(2) Fundidos múltiples, sin límite artificial.** `ponerFundido()` aplicaba el fundido incluso con duración 0 o con un lado inválido, dejando el clip marcado con la línea naranja y sin ningún cambio de sonido. Se rechazan esas entradas. Los fundidos siguen siendo acumulativos por construcción (cada fragmento es un clip propio) y ahora se verifican con la batería propia, no solo con la escrita por la misma mano.

**(3) La interfaz se degradaba en cada visita.** `wireEvents()` se reejecutaba en cada `init()`, y `init()` se vuelve a llamar en cada navegación a la sección y en cada cambio de idioma. Los oyentes sobre `document`, `pistasDiv` y `regla` se registraban sin ninguna marca: en la segunda visita Espacio hacía play y acto seguido pausa, M/S conmutaba dos veces (sin efecto neto), Ctrl+Z deshacía N pasos de golpe y «Añadir pista» creaba N pistas. Se le ha puesto la misma guarda que ya tenían `buildLayout` y `suscribirIdioma`.

**(4) Deshacer ya no borra la automatización.** `M.clonar()` no copiaba `pista.automatizacion`, y el historial, el undo/redo y el portapapeles se apoyan en `clonar`: deshacer una edición de automatización hacía desaparecer la curva. Se copia.

**(5) Dividir un clip ya no pierde información.** El trozo derecho se quedaba con `envolvente` vacía y `silenciado` se perdía en los dos: una edición de automatización desaparecía al dividir y el audio silenciado volvía a sonar. Los puntos de la envolvente se reparten, se recolocan en el tiempo de cada trozo y se interpola el del corte para que la curva no cambie de forma.

Además: el pegado entra en el historial (antes era irreversible), la exportación libera su candado en todas las salidas (un fallo dejaba WAV y MP3 bloqueados hasta recargar) y una composición nueva limpia el portapapeles (antes se podía pegar audio de la anterior).

**Verificado en navegador real** (Chrome, servidor local, con sesión): 3 y 6 ciclos de «salir y volver a entrar» seguidos de una sola pulsación de «Añadir pista» añaden exactamente 1 pista. **Pruebas:** 18 suites, 0 fallos —625 comprobaciones del editor y la multipista, 57 de ellas de la batería propia nueva—, e incluye los 13 fallos que se creían preexistentes en `multipista_regresion_prueba.js`. Versiones `?v=` y `version.txt` a **15.18.0**. Copia de seguridad en `backups_locales/pre_mision_editor_musical_20261113_190002/`.

**No desplegado.** Pendiente de autorización.

---


    - **v15.17.0** (cambio de base: sistema universal de identificación e
      importación de audio) — **una sola arquitectura para nueve plataformas,
      con el reproductor mini como centro y sin motor de descarga duplicado.**

      **Qué se ha construido**

      · **Capa común de identificación** (`motor/identificacion_audio.py`,
        nuevo): reconoce la plataforma del enlace, obtiene los metadatos
        disponibles, identifica la canción y propone candidatos. Nueve
        plataformas: YouTube, Spotify, Amazon Music, Apple Music, TIDAL,
        SoundCloud, Deezer, TikTok e Instagram (más Vimeo y Bandcamp, que ya
        estaban).
      · **Endpoint `/api/identificar`** (`servidor.py`): identificación SIN
        descargar. Pasa por las mismas validaciones anti-SSRF que el importador
        (`_importar_url_permitido`, lista blanca de hosts, rechazo de red
        interna e IP literales) y exige sesión.
      · **Identificación musical de verdad**: la puntuación mira cobertura del
        título, artista (sin espacios: «ImagineDragons» = «Imagine Dragons») y
        duración, y penaliza los adornos de versión. Un «lyrics» de otro canal,
        un cover, un remix de otro artista o una versión en directo **no** se
        dan por la misma canción aunque el título coincida.
      · **Reproductor mini ampliable** (`js/app.js`, `css/estilo.css`): el
        importador gana un bloque de «Canción identificada» (carátula, título,
        artista, álbum, duración, plataforma) y un bloque de «Candidato» con
        «Sí, es esta» / «No, siguiente». Minimizar no pierde la operación: el
        contexto vive en el módulo, no en la pantalla.
      · **Candidatos reales, sin API de pago**: la búsqueda usa `ytsearch` y
        `scsearch` de yt-dlp, que ya está vendido en `motor/`. Sin credenciales
        de ningún proveedor.
      · **La descarga sigue siendo la de siempre**: «Sí, es esta» llama a
        `MDS.importadorUrl.iniciar()`, es decir, al mismo motor de trabajos en
        segundo plano, con el mismo progreso, cancelación, reintentos, latido,
        limpieza de temporales y los mismos cuatro destinos (Música, Editor
        musical, Multipista, Proyecto).

      **Capacidades reales por plataforma (sin prometer lo que no hay)**

      | Plataforma | Metadatos | Carátula | Vista previa | Audio |
      |---|---|---|---|---|
      | YouTube | ✓ | ✓ | ✓ | ✓ (yt-dlp) |
      | SoundCloud | ✓ | ✓ | ✓ | ✓ (yt-dlp) |
      | TikTok / Instagram | ✓ | ✓ | — | ✓ (yt-dlp) |
      | Deezer | ✓ | ✓ | **✓ (30 s oficial)** | — (busca candidatos) |
      | Spotify / Amazon / Apple / TIDAL | ✓ | ✓ | — | — (busca candidatos) |

      La falta de vista previa **no** impide ver los metadatos: la interfaz lo
      dice («Vista previa no disponible en esta plataforma») y sigue.

      **Pruebas**

      · `pruebas_gestion/test_importador_universal.py` (nueva): **20/20** —
        reconocimiento de las nueve plataformas y variantes de URL,
        capacidades reales, identificación (original vs lyrics/cover/remix/
        directo), duración como desempate, endpoint (sin sesión, URL vacía,
        plataforma desconocida, URL interna, YouTube, metadatos sin inventar) y
        regresión del motor y del anti-SSRF.
      · `herramientas/identificacion_ui_prueba.mjs` (nueva, Chrome real):
        **16/16** — el reproductor ampliable identifica, muestra la carátula,
        avisa de que no hay previa, no descarga nada, «No, siguiente» cambia de
        candidato sin perder el enlace, «Sí, es esta» arranca el motor y los
        cuatro destinos siguen.
      · `herramientas/identificacion_movil_prueba.mjs` (nueva, 390 px):
        **4/4** — sin desbordamiento, botones táctiles de 44 px, carátula
        visible. Durante las pruebas se encontró un desbordamiento real (una URL
        larga estiraba la cuadrícula): corregido con `min-width:0` en los hijos
        de la cuadrícula, `overflow-wrap` y mostrando el dominio en lugar de la
        URL entera.
      · Regresión: suite de gestión **73/73**; importador de URL **50/50**,
        directo **4/4**, cancelación **correcto**, embed YouTube **8/8**;
        pantalla de entrada **41/41**; editor temas **24/24**.

      **Pendiente (documentado, no simulado)**

      · Descarga real de extremo a extremo desde el reproductor con una canción
        concreta: el motor es el de YouTube, ya probado, pero la confirmación
        con descarga completa no se ha ejecutado en esta ronda.
      · Amazon Music y TIDAL se reconocen y declaran sus capacidades; sus
        metadatos salen del extractor genérico de yt-dlp, que es más limitado
        (no siempre da carátula).
      · Spotify y TikTok/Instagram: el artista no siempre viene separado del
        título; no se inventa.

      Reversión: `backups_locales/pre_universal_20261113_001258/` (manifiesto
      SHA-256 verificado).

  ## 2026-11-13 (tarde)

      - **v15.17.1** (cambio pequeño sobre el sistema universal) — **un defecto
        real de raíz corregido y tres declaraciones que no decían la verdad.**

        **El defecto: el modal se quedaba en «Preparando…» para siempre al usar
        Multipista.** `anadirAMultipista()` acababa con un `return _ok(...)`
        suelto, y `_ok` devolvía un objeto pelado. Los `return _ok(...)` que
        estaban dentro de un `.then(...)` funcionaban porque la cadena adopta el
        valor; ése salía del cuerpo de la función, así que `irA()` recibía un
        objeto y `p.then(...)` reventaba con «TypeError: p.then is not a
        function». El audio **sí** entraba en Multipista (se comprobó: la pista
        y su clip con buffer estaban dentro), pero el usuario veía «Preparando
        opciones de importación…» sin fin y con los cuatro botones de destino
        deshabilitados: no había forma de saber si se había hecho. Corregido de
        raíz: `_ok`/`_mal` devuelven ahora una promesa, de modo que **cualquier**
        `return` de estas rutas cumple el contrato sin depender de que cada uno
        se acuerde de envolverse.

        **Tres declaraciones que no decían la verdad, ahora sí:**
        · **SoundCloud** estaba declarado `compatible:false` y el motor
          rechazaba la descarga, cuando yt-dlp sí la hace por su vía pública
          (queda demostrado con la descarga real de 136,41 s). Ahora usa el
          motor de siempre.
        · **TikTok e Instagram** igual: el motor los intenta, y si la plataforma
          exige iniciar sesión o bloquea la dirección, el trabajo acaba en error
          con el motivo real. No se elude ninguna protección.
        · **Un título largo se descartaba** por «audio importado»: cualquier
          título de más de 80 caracteres perdía el nombre de la canción en
          Música. Ahora se recorta, no se tira.

        **El último candidato ya no atrapa:** «No, siguiente» se deshabilitaba
        al llegar al último y el usuario se quedaba en él sin explicación.
        Ahora siempre puede rechazarlo; entonces se dice claramente que no
        quedan más candidatos y no se descarga nada.

        **El endpoint ya no finge una búsqueda:** si la plataforma no da
        metadatos y no tiene audio propio (Amazon Music, TIDAL), antes devolvía
        una lista de candidatos vacía que parecía un fallo de la búsqueda.
        Ahora responde `SIN_METADATOS` con el motivo real. Y el candidato único
        de una plataforma con audio pero sin título se etiqueta con el nombre de
        la plataforma y la marca `metadatos_incompletos`, en lugar de mostrar un
        título vacío.

        **Verificación (todo real, nada simulado):**
        · Los **cuatro destinos** comprobados de verdad con descarga real en
          cada uno: mensaje del modal **y** estado interno (Música, Editor
          musical, Multipista y Proyecto) → 8/8 (`herramientas/destinos_prueba.mjs`).
        · Recorrido completo real (identificar → confirmar → descargar →
          incorporar) → 12/12. Comportamiento (rechazar, agotar candidatos,
          minimizar, anti-SSRF) → 11/11.
        · Regresión completa en verde: 73/73 de gestión, importador de URL
          59/59 (incluye las aserciones nuevas del contrato de promesa),
          directo 4/4, cancelación correcto, embed 8/8, entrada 41/41, editor
          de temas 24/24, identificación UI 16/16, identificación móvil 4/4.

        Reversión: `backups_locales/pre_validacion_15170_20261113_040733/`.

## 2026-11-14

### v15.17.3 — Flujo universal completado y certificado (Spotify de principio a fin, ficheros reales)

**Cierre de la misión «completar y verificar el flujo de identificación y
descarga».** Nada de esto se empezó de cero: se completó sobre el sistema
universal de la v15.17.0/15.17.2 y cada arreglo ataca la causa raíz que la
prueba real destapó.

**El flujo Spotify, de la A a la F**

· **Identificar** un enlace de Spotify muestra la canción (título, artista,
  carátula) y el **reproductor incrustado oficial**: Spotify publica su
  `<iframe>` por oEmbed (`open.spotify.com/embed/…`), que es lo que cualquier
  página puede insertar. No se toca ningún flujo protegido. **Si el
  reproductor no carga, no bloquea nada**: confirmar y rechazar no cuelgan de él.
· **Confirmar** descarga exactamente el candidato presentado: la identidad
  (`candidato`, `plataformaOrigen`) viaja hasta el estado y hasta el `origen`
  del tema guardado. No hay re-identificación silenciosa.
· **Rechazar** («No, siguiente») avanza al siguiente candidato **sin volver a
  pegar el enlace**: la operación vive en el módulo. Las decisiones registran
  el `enlace`, así que se puede demostrar que ningún candidato rechazado se
  presenta dos veces, y el estado se conserva hasta agotar la lista (y al
  agotarla se dice claro, sin descargar nada).
· **Sin vista previa** no bloquea ni se finge: si la fuente no tiene
  reproductor, se dice y el resto del flujo sigue.

**Defectos reales encontrados y corregidos de raíz (con la prueba que los
destapó)**

· **SoundCloud declaraba `audio: False`** pese a que su descarga funciona
  (fichero real de 2.756.320 B verificado): el enlace pegado se sustituía por
  un vídeo de YouTube de puntuación 0,42 y el tema guardado cambiaba de
  origen. Ahora el **propio enlace es el candidato n.º 1** (puntuación 1.0) y
  las alternativas se buscan después, deduplicadas y con límite.
· La búsqueda de SoundCloud devolvía `api.soundcloud.com/tracks/…` (endpoint
  de la API) en vez de la página: ahora se prefiere `webpage_url`.
· **Títulos largos acababan en «audio importado»**: el límite de 80
  caracteres se aplicaba también a títulos reales (los de SoundCloud pasan de
  90 con normalidad). El límite aplica solo a lo que sale de la URL; el título
  real se recorta, no se tira.
· **Etiquetas ID3 vacías sobrescribían buenos valores** («primero no vacío
  gana») y un `TYER` vacío pisaba el año de `TDRC` (el MP3 real del usuario
  traía `2018-29-11` + `TLEN 172434`).
· **`SIN_METADATOS` culpaba de algo falso**: TikTok **sí responde** su oEmbed
  pero sin `title` en muchos vídeos; el mensaje ahora dice «X ha respondido,
  pero no ha facilitado el título», no «comprueba que el contenido sea
  público». Amazon (DRM) e Instagram (credenciales) siguen con su motivo real.

**Lector de etiquetas: probado con FICHEROS REALES (cierra el pendiente de T-016c)**

`herramientas/etiquetas-reales-prueba.mjs` (nueva), **36/36** contra audio
auténtico: MP3 del usuario con ID3 contradictorio/incompleto, MP3 sin etiquetas,
WAV PCM de 30 MB, M4A descargado con el motor de la app (SHA-256 de la
descarga de referencia) y **MP3 y M4A con carátula real incrustada**
(procedimiento de `--embed-thumbnail` con el FFmpeg estático que ya traía
`imageio-ffmpeg`; ninguna dependencia nueva). Comprueba además que **nunca**
inventa un título que no está. Los ficheros y su manifiesto quedan en
`backups_locales/pruebas_reales_etiquetas/`.

**Pruebas (todo real, contra el código final)**

· Nuevas: `flujo_universal_prueba` **60/60**, `etiquetas-reales-prueba`
  **36/36**, `identificacion_plataformas_prueba` **38/38** (YouTube/YouTube
  Music, SoundCloud, Deezer, Apple, Spotify, TIDAL, Amazon=DRM,
  Instagram=credenciales, TikTok=honesto, ninguna «ok» con título vacío).
· Las cuatro suites de navegador que quedaban pendientes, en verde:
  `identificacion_ui_prueba` **18/18** (incluye el reproductor incrustado),
  `destinos_prueba` **8/8** (los cuatro destinos con descarga real),
  `flujo_completo_prueba` **12/12**, `comportamiento_prueba` **11/11**.
· Regresión: importador de URL **59/59**, directo **4/4**, cancelación
  correcto, duplicada **16/16**, música sin proyecto **13/13**, validación
  **32/32**, reglamento de honestidad **20/20**, etiquetas sintéticos
  **42/42**, multipista **67/67**, sintaxis `py`/`js` limpia.

**Integración de versión (sin unificación a ciegas)**

El árbol envía **15.18.1**: `version.txt`, `sw.js` y los 74 `?v=` de
`index.html` son de la línea del Editor Musical (15.18.x) y **no se tocan**
(`multipista_prueba` exige `version.txt == sw.js`: sigue en verde). Esta
misión queda documentada como **v15.17.3** —su línea— y sus ficheros
(`js/app.js`, `js/motores/importador-url.js`, `js/motores/etiquetas-audio.js`,
`css/estilo.css`) se sirven cache-bustea bajo el `?v=15.18.1` uniforme. El
respaldo de `servidor.py` (`_v`) se actualiza a 15.18.1; la fuente de verdad
sigue siendo `version.txt`.

**Pendiente real (documentado, no simulado)**

· La **descarga** de YouTube/YouTube Music sigue bloqueada por la plataforma
  («Sign in to confirm you're not a bot»): no se elude. Su identificación sí
  funciona.
· TikTok, sin `title` en el oEmbed, responde `SIN_METADATOS` honesto.
· **No desplegado.** Producción intacta (OuiHeberg en 15.16.3).

Cierre: `docs/CIERRE-FLUJO-UNIVERSAL-v15.17.3.md`.
Reversión: `backups_locales/pre_flujo_spotify_20261114_062841/`.

---

      - **v15.17.2** (cierre del sistema universal de identificación e importación) —
        **la lectura de etiquetas como último recurso de metadatos, integrada y
        probada; el reproductor mini ya no depende sólo de la red.**

        **Qué se ha añadido**

        · **Lector de etiquetas de audio** (`js/motores/etiquetas-audio.js`, nuevo):
          ID3v2.2/2.3/2.4/v1 (MP3), `ilst` de MP4/M4A, Vorbis comments (FLAC y
          OGG) y LIST/INFO de RIFF (WAV). Lee título, artista, álbum, pista, año
          y **carátula** (JPEG y PNG) sin ninguna dependencia externa: son
          ~700 líneas de JavaScript puro, escritas contra la especificación de
          cada formato.
        · **Integración como último recurso** (`js/motores/importador-url.js`): el
          orden real es metadatos de la plataforma → endpoints públicos →
          candidatos → **etiquetas del fichero**, y sólo cuando el audio ya está
          disponible (URL directa o descarga confirmada). Si ninguno da título,
          se devuelve `SIN_METADATOS`, nunca un título inventado.
        · **Contrato honesto**: un formato reconocido sin etiquetas devuelve el
          resultado vacío con `sinEtiquetas: true`; `null` queda reservado para
          «no he podido leer nada de esto» (formato desconocido, basura, vacío).
          Distinguir las dos cosas es lo que permite dar un mensaje veraz.
        · **Pruebas reales** (`herramientas/etiquetas-audio-prueba.mjs`, nueva):
          **59/59**. Genera sus propios ficheros byte a byte (23 ficheros, sin
          ffmpeg ni mutagen) y comprueba las cuatro versiones de ID3, MP4 con
          portada JPEG y PNG, FLAC, OGG, WAV, etiquetas incompletas, ficheros
          cortados, basura y un título UTF-16 con tildes («Café ñ Rústica»).

        **Cinco defectos reales encontrados y corregidos de raíz en el lector**

        · `str4()` comparaba firmas de 3 letras («ID3», «TAG») con 4 caracteres:
          **ningún MP3 se reconocía como MP3**, así que todo el módulo devolvía
          `null` desde el principio. Sustituido por `firma()`, byte a byte.
        · El primer frame de texto escribía `fuera[clave]` sobre `null`: el
          `try/catch` de `leer()` se tragaba el error y devolvía `null` sin
          explicación. Ahora el primer campo crea el objeto.
        · La portada de MP4 sólo se leía cuando el tipo declarado **no** era 13
          (JPEG), es decir, justo la portada normal nunca se leía.
        · Los identificadores ID3v2.2 (3 letras: «TT2», «TP1») se leían con 4:
          el filtro los rechazaba y la v2.2 quedaba invisible.
        · RIFF (WAV) es **little-endian**; se leía big-endian, con lo que los
          tamaños de los chunks salían disparatados y no se leía nada.
        · En OGG no se saltaba el magic «vorbis» de la cabecera de comentarios:
          el `vendor_len` se leía mal y todo salía vacío.

        **Verificación (todo real, nada simulado)**

        · Lector de etiquetas: **59/59**.
        · Importador de URL: **59/59** (incluye el contrato de promesa).
        · Importador directo: **4/4**. Cancelación/recuperación: **correcto**.
        · Importación duplicada: **16/16**. Música sin proyecto: **13/13**.
        · Resultado de validación: **13/13**. Reglamento de honestidad: **20/20**.
        · Sintaxis comprobada: `servidor.py`, `motor/identificacion_audio.py`,
          `js/motores/etiquetas-audio.js`, `js/motores/importador-url.js`,
          `js/app.js`.

        **Pendiente (documentado, no simulado)**

        · Los ficheros de prueba del lector se construyen byte a byte porque no
          hay ffmpeg ni mutagen en el entorno; el audio que llevan es relleno.
          Falta la prueba contra MP3/M4A reales de la web (los metadatos de la
          descarga de SoundCloud de referencia ya están medidos).
        · YouTube sigue bloqueado por la plataforma («Sign in to confirm you're
          not a bot»): no se elude.
        · Amazon Music y TIDAL siguen con metadatos limitados al extractor
          genérico de yt-dlp; el endpoint lo dice con `SIN_METADATOS`.

        Reversión: `backups_locales/pre_mision_universal_admin_20261113_134653/`.

## 2026-11-13

## 2026-11-12

    - **v15.16.3** (parche: subida de audio al servidor e importador de URL) —
      **cinco defectos reales corregidos de raíz, tres de ellos con pérdida
      silenciosa de datos.**

      **(1) La subida de audio al servidor no funcionaba desde la app.**
      `/api/audio` con `X-Metodo: SAVE` lleva el audio **binario** en el cuerpo.
      `_es_accion()` —que decide si una petición es acción o lectura— exigía
      verbo POST/PUT/DELETE **y** cuerpo JSON: el audio no es JSON y viene con el
      verbo `SAVE`, así que la subida se tomaba por lectura y se desviaba a LIST
      («proyecto obligatorio»). El audio nunca se subía y no había ningún mensaje
      que lo explicara. **Corregido:** `_es_accion()` ahora reconoce **un cuerpo
      con bytes como acción, sea cual sea el verbo lógico** (cuerpo vacío =
      lectura, como siempre para el panel), y el despachador de audio ya no
      desvía SAVE a LIST: si no viene audio, lo dice `_api_audio_guardar` con un
      400 claro.

      *Nota honesta:* quedó a medias el endurecimiento complementario de
      `_cuerpo()` (no leer un cuerpo que no es JSON). No hace falta para que la
      subida funcione —está probado de extremo a extremo—, pero se aplicará en
      una versión siguiente como defensa en profundidad.

      **(2) El tope de tamaño y la cancelación dejaban el trabajo colgado.** En
      `_descargar_trabajo` el `try/except` que pone el estado final envolvía solo
      el procesado, no la descarga. El tope y la cancelación se cortan lanzando
      una excepción desde el gancho de progreso: esa excepción **se salía de la
      función** y el trabajo se quedaba en «descargando» para siempre, con su
      temporal en disco y la interfaz preguntando hasta agotar el tiempo.
      Corregido: el `try` envuelve también la descarga.

      **(3) La reanudación tras un error de red no existía.** El reintento llamaba
      a `_importar_error_tecnico()`, una función que **no estaba definida en
      ningún sitio**: el primer corte de red provocaba un `NameError` que se
      comía la reanudación. Definida: anota el detalle técnico en el trabajo
      (nunca en la interfaz, sin credenciales) y el reintento sigue. Comprobado
      con un yt-dlp que falla una vez y reanuda: acaba en «listo».

      **(4) Los trabajos abandonados no se recuperaban.** `_jobs_limpiar()`
      excluía expresamente los «descargando», así que un trabajo cuyo hilo había
      muerto se quedaba en memoria y con su temporal para siempre. Ahora se
      recuperan por **latido**: el trabajador lo refresca en cada avance, así
      que una descarga larga no se toca y una muerta se retira con su directorio.

      **(5) La suite del Editor musical medía el contraste solo en el tema
      claro** y su resumen no contaba el total de comprobaciones. Corregido: se
      mide en los dos temas y el resumen dice cuántas se comprobaron y cuántas
      fallaron.

      **Pruebas:**

      · `audio_nube_prueba` **35/35** (antes 35/39, con la subida por HTTP
        caída). Comprobado además por HTTP real con audio de 90 B y de 600 kB:
        se guardan, se descargan íntegros y se borran.
      · `importador_url_prueba` **80/80** (antes 80/88).
      · `editor_temas_prueba` **24/24**, ahora con contraste en los dos temas
        (14,88:1 de día, 16,15:1 de noche).
      · Batería nueva `pruebas_gestion/test_cuerpo_binario.py`: **13** pruebas
        (subida binaria pequeña y grande, recuperación íntegra, SAVE vacío
        rechazado, lectura y acción JSON bien distinguidas, tope/cancelación/
        motor muerto con temporal limpio, reanudación con detalle técnico,
        trabajos abandonados retirados y descargas vivas respetadas).
      · Suite de gestión completa: **53/53**. Sin regresión en
        `admin_config`, `admin_lectura`, `oidc_microsoft` (20/20 con proveedor
        configurado), `recuperacion`, `cuentas_correo`, `sesiones`,
        `autorizacion`, `proyectos`, `backup`.

      Reversión: `backups_locales/pre_15163_20261112_212924/` (manifiesto
      SHA-256 verificado).


    - **v15.16.2** (parche de Administración de usuarios) — **tres incidencias
      reales diagnosticadas y corregidas de raíz, con el flujo de recuperación
      extendido a las cuentas creadas por correo.**

      **(A) «Borrar» no hacía nada.** El manejador del botón montaba la pregunta
      de confirmación en un contenedor (`#us-confirmar`) que **no se creaba en
      ninguna parte**: `getElementById` devolvía `null` y el manejador se iba
      con un `return` silencioso. El administrador pulsaba «Borrar», no pasaba
      absolutamente nada y no veía ningún error. El borrado del servidor
      siempre funcionó (se comprobó contra el backend y con los datos reales
      de producción en una instancia aislada): el fallo estaba solo en la
      interfaz. Corregido: el contenedor se crea al pintar la lista, el
      manejador avisa (ya no se calla) si falta, y al terminar se confirma qué
      se ha borrado con la cuenta reconocible —correo o nombre—, no con el id
      interno.

      **(B) Recuperación de contraseña: las cuentas creadas por correo no
      recibían nada.** `acceso_recuperar()` y `acceso_restablecer()` buscaban
      la cuenta **solo en `usuarios.json`**. Una cuenta creada por correo vive
      en `free_prueba.json`, así que la pantalla respondía «enviado» **sin
      enviar ningún correo** y sin dejar ningún código: quien pedía el código
      se quedaba sin correo y sin explicación. Corregido: la búsqueda se hace
      en los dos registros; si la cuenta es de correo y no tiene contraseña,
      el mismo código (mismos límites, misma caducidad, mismo hash PBKDF2 con
      la sal de la cuenta) **le pone una**, y después entra con su correo y esa
      contraseña. No se crea una segunda cuenta con el mismo correo: una
      cuenta, una persona. La pantalla lo explica y, al terminar, dice con qué
      se entra.

      **(C) El código de acceso y el de recuperación son dos cosas distintas,
      y ahora se dice.** El que manda el administrador desde Administración
      («Enviar código de acceso») es para **entrar**; el de la pantalla de
      recuperación es para **cambiar la contraseña**. Tienen sal y registro
      distintos a propósito, así que uno nunca valida en el otro. No se han
      unificado —cada flujo conserva su finalidad y su seguridad—, pero cuando
      se cruzan la pantalla lo explica en lugar de dejar un «código
      incorrecto» sin contexto.

      **Defectos encontrados además, corregidos:**

      · El «último administrador» se contaba **solo en `usuarios.json`**: una
        cuenta por correo con rol de administrador no se podía borrar ni
        bloquear aunque quedaran otros. Ahora se cuentan los dos registros.
      · Bloquear una cuenta de `usuarios.json` **no cerraba su sesión
        abierta**: el bloqueado seguía trabajando hasta que caducara la
        sesión. Las cuentas por correo ya lo hacían; estas no. Ahora sí, y
        también al cambiar el rol o la contraseña.
      · El aviso de «cambiar clave» enseñaba **la contraseña en el sitio del
        usuario**
      · Dos claves de traducción del bloque «Gestión de IA» (`comun.guardado`,
        `comun.nombre`) llevaban **sin definir desde v15.16.1** y se habrían
        pintado en crudo; añadidas a los cuatro idiomas. («Dile la nueva al usuario: 12345678»). Ahora dice la cuenta
        y después la clave.

      **Pruebas REALES ejecutadas:**

      · **Envío real de correo** con la configuración SMTP existente, a
        `albert.ruiz.alonso@gmail.com`: `POST /api/acceso/recuperar` →
        `enviado: true`. Código recibido por el usuario, facilitado y
        consumido: restablecimiento correcto (`ok: true`), código inhabilitado
        para un segundo uso, entrada real con correo y contraseña nueva
        (`200`, rol `free`), contraseña falsa rechazada (`401`), sin cuentas
        duplicadas y con la contraseña guardada solo como hash con sal.
      · **Navegador real:** pulsar «Borrar» ahora muestra la pregunta; al
        confirmar, la cuenta desaparece del panel y queda el aviso con su
        correo. «Cambiar clave» muestra cuenta y clave. Bloquear cambia el
        botón a «Activar» y el inicio de sesión se rechaza; al desbloquear
        vuelve a entrar. Una sesión `free` recibe **403 «solo administrador»**
        en las rutas de administración.
      · **Batería automática nueva** `pruebas_gestion/test_incidencias_usuarios.py`:
        **20/20** (borrado real y revocación de sesiones, salvaguarda del
        último administrador en los dos registros, familias de códigos,
        emisión/caducidad/consumo/intentos/límites de recuperación, creación
        de contraseña en cuentas por correo sin duplicarlas, bloqueo y
        desbloqueo con sesión cerrada y sin afectar a otros). Con el resto de
        la suite de gestión: **40/40**.
      · Regresión existente sin cambios: `cuentas_correo_prueba` **23/23**,
        `recuperacion` **41/41**, `sesiones/aislamiento` **40/40**, `autorizacion`
        **45/45**, `roles` **22/22**, `admin_config` **21/21**, `admin_errores`
        **19/19**, `oidc` **78/78**, panel de Administración **15/15**, `copias`
        **13/13**, `drive` **58/58**.
      · i18n de todo el proyecto: **2594 claves usadas, 0 sin definir**.
      · Tres pruebas con la expectativa desfasada, puestas al día: `free_7d`
        (**100/100**, exigía que una cuenta por correo no se pudiera borrar,
        cosa que ya se permite desde INC-005), `smtp_simulado` (**15/15**, el
        remitente visible lleva la marca desde v15.11.1b) e
        `ia_proveedores_simulacion` (**33/33**, el doble de `_ia_una` no llevaba
        el argumento `funcion`).
      · Sin verificar en esta máquina, por falta de entorno y **no por cambios
        de esta versión**: las suites de navegador (`entrada`, `editor_*`,
        `manual_*`, OIDC Microsoft) necesitan Chrome con depuración remota, y
        `audio en servidor` (35/39) e `importador_url` (80/88) fallan igual con
        el código anterior.

      Reversión: `backups_locales/pre_15162_20261112_134255/` (con manifiesto
      SHA-256 verificado) + el procedimiento de
      `docs/INCIDENCIAS-ADMIN-USUARIOS-15.16.2.md` §F.

    - **v15.16.1** (parche de la sección Gestión de IA) — **validación
      completa y un defecto real corregido.**

      **Defecto encontrado y corregido:** el fichero de credenciales de
      administración (`datos/flm_admin.json`) podía quedar con permisos
      644 si se creaba por un camino distinto al del módulo (copia,
      restauración, umask). Ahora el módulo lo **endurece a 0600 en cuanto
      lo lee**, con prueba de regresión.

      **Validaciones REALES ejecutadas:**

      · *Petición real a proveedor (antes bloqueada por falta de
        credencial válida):* con una clave de Groq ya disponible en el
        equipo se dio de alta por `POST /api/keys` (el router la devuelve
        **enmascarada**, `gsk_...zpvi`) y la prueba
        `POST /api/models/52/test` devolvió
        `{"success": true, "modelId": "openai/gpt-oss-120b",
        "latencyMs": 532}`. Repetida desde el módulo de SkateDS
        (`flm_admin.probar_modelo`): `{"success": true, "latencyMs": 361}`.
      · *Asignación por función extremo a extremo:* con un router que
        registra el modelo pedido se comprobó que sin asignación se pide
        «auto», con asignación se pide el modelo asignado, que cambiarla
        cambia el modelo ejecutado, que otra función no hereda la
        asignación y que borrarla devuelve «auto» (5 pruebas nuevas).
      · *Compatibilidad con `auto`:* proveedor caído → fallo clasificado y
        la app sigue; sin asignación se mantiene el comportamiento de
        siempre.
      · *Persistencia:* instancia de prueba reiniciada con el mismo
        directorio de datos → mismos 71 proveedores, mismas claves (2 de
        Groq, 1 activa), mismos 450 modelos con 448 activos, y la prueba
        real volvió a responder `success: true` (447 ms).
      · *Seguridad:* sin sesión la app redirige al login (303) en todas las
        rutas; las claves nunca viajan al navegador (comprobado: 0
        apariciones de `gsk_` en la respuesta, 9.861 caracteres de sólo
        metadatos); sesión de administrador con caducidad real;
        credenciales en 0600; ningún mensaje de error incluye usuario ni
        contraseña.
      · *Idiomas:* las 36 claves de la sección existen y no están vacías en
        los 4 diccionarios (es/ca/eu/gl); `roles.js` y los 4 JSON pasan
        `node --check`.

      **Pruebas: 20 (gestión y asignación) + 47 (núcleo) en verde.**
      Estructura verificada por AST (179 métodos en `Manejador`, ninguno
      fuera) y el hilo del puerto auxiliar sin `NameError`.

      **No desplegado** (pendiente de autorización).
## 2026-11-12
    - **v15.16.0** (cambio mediano: sección nueva en el panel de
      Administración) — **«Gestión de IA»: administración del FreeLLMAPI
      propio desde el Admin.**

      SkateDS administra **su propio** router (`127.0.0.1:31415`, el que
      arranca `flm_arranque.py`) por la API de administración que el propio
      FreeLLMAPI expone. Nada simulado:

      · `POST /api/auth/login` → token de sesión (se renueva solo, en memoria).
      · `GET /api/keys/providers` → los 71 proveedores del router y sus claves.
      · `POST/PATCH/DELETE /api/keys` → alta, edición y baja de API Keys.
      · `GET/POST /api/models`, `PATCH/DELETE /api/models/:id` y
        `POST /api/models/:id/test` → catálogo, alta manual, activar /
        desactivar y **prueba real** de cada modelo.
      · Asignación por función (`ia.flm_modelos` en `config.json`): qué modelo
        del router usa cada función de SkateDS; sin asignación se sigue usando
        «auto», como siempre.

      **Seguridad:** toda ruta nueva exige sesión de administrador (sin ella,
      la app redirige al login: comprobado). Las API Keys **nunca** vuelven al
      navegador ni a los registros: sólo metadatos. Las credenciales de
      administración viven en `datos/flm_admin.json` (0600, dentro de SkateDS)
      y la contraseña no se registra en ningún sitio.

      **A prueba:** módulo nuevo `flm_admin.py` (12 rutas) y 11 pruebas
      (`pruebas_gestion/`) que cubren permisos, proveedores, claves (nunca
      devueltas), modelos, asignación y errores (router caído, credenciales
      ausentes, contraseña corta). Probado además contra un router real con
      usuario creado por `POST /api/auth/setup`: 71 proveedores, 450 modelos,
      alta/edición/baja de claves y modelos, y prueba real de modelo.

      **No se ha desplegado** (pendiente de autorización).
## 2026-11-11
    - **v15.15.5** (parche: corrige el error del puerto auxiliar) — El hilo
      `_servir_tambien_en_puerto_panel` fallaba al arrancar con
      `NameError: name 'PUERTO_HTTP' is not defined`: la variable se asignaba
      como **local de `main()`** y el hilo (función de módulo) la leía como
      global. El servidor principal sí arrancaba y seguía atendiendo, pero el
      hilo moría en cada arranque y quedaba anotado en la consola.

      **Corrección:** el puerto se pasa como **argumento** al hilo
      (`args=(puerto,)`), sin estado global mutable, y se deja constancia en
      `datos/servidor.log` de que el hilo arrancó y con qué puertos.

      **Comprobado además:** con la configuración real de OuiHeberg el
      contenedor **no define `MDS_PUERTO` ni `PORT`** (leído de
      `/proc/18/environ` del proceso vivo), así que la app escucha en el 8206
      de la asignación y el hilo auxiliar no llega a hacer nada: queda como red
      de seguridad para el caso de que el panel asigne otro puerto. Probado en
      los dos casos (puerto propio == panel → no-op limpio; puerto propio ≠
      panel → toma el 8206 en cuanto queda libre, con cada intento anotado).

      **DESPLEGADA el 12 nov 2026** con autorización expresa: versión
      **15.15.5 activa en producción**, `datos/servidor.log` confirma
      «hilo del puerto del panel arrancado» (puerto propio 8206 = puerto del
      panel 8206, sin NameError) y el latido avanza. Registro:
      `docs/DESPLEGUE-15.15.5-REGISTRO.md`.
    - **v15.15.4** (parche: recupera Admin y el cierre de sesión) —
      **Causa raíz: un bloque de código quedó FUERA de la clase `Manejador`.**
      Al añadir la ruta `/api/admin/sistema/diagnostico` en la v15.15.1 se
      insertó su `def` a nivel de módulo en vez de dentro de la clase; eso
      cerró el cuerpo de la clase y **todo lo que venía después quedó
      anidado**: `do_GET`, `do_POST`, `end_headers` y `translate_path`
      dejaron de ser métodos. El fichero **compilaba igual** (por eso no saltó
      ninguna alarma) pero la app se quedaba con los métodos heredados de
      `SimpleHTTPRequestHandler`: el GET servía los ficheros estáticos y el
      POST devolvía **501 «Unsupported method ('POST')»**. De ahí los dos
      síntomas: `/api/rol` no respondía (no aparecía la pestaña Admin) y
      «Cerrar sesión» no hacía nada.

      **Corrección:** losHelperes (`diagnostico_entorno`,
      `diagnostico_opencode_detalle`, `_version_actual`, `_log_servidor`,
      `_abrir_servidor`) vuelven a nivel de módulo y el método
      `_api_admin_sistema_diagnostico` vuelve dentro de la clase: **166
      métodos** en `Manejador`, con `do_GET`/`do_POST`/`end_headers`/
      `translate_path` en su sitio (comprobado con AST sobre el fichero
      remoto).

      **Para que no vuelva a pasar en silencio:** (1) `main()` comprueba al
      arrancar que `do_GET`, `do_POST` y `end_headers` son métodos reales de
      `Manejador` y lo anota en `datos/servidor.log`; (2) se ejecutó la
      comprobación estructural de `herramientas/verificar.py` —la que existía
      precisamente para esto: «un bloque sin sangrar partió la clase Manejador
      en dos»— que de ahora en adelante se ejecuta **siempre** antes de subir.

      **Pruebas reales (producción):** intrónsisis por SFTP del proceso vivo
      (PID 18, `python app.py`), puertos en escucha (8206 y 31415),
      peticiones reales a `127.0.0.1:8206` desde dentro del contenedor y
      lectura de `/entrypoint.sh` (ejecuta el comando **una sola vez**: no hay
      supervisor que rearranque, por eso el reinicio lo hace OuiPanel).

      **También en este parche:** el servidor reintenta el bind si el puerto
      está ocupado (hasta ~30 min, con cada intento anotado en
      `datos/servidor.log`), toma además el puerto del panel (8206) cuando
      queda libre, y el latido lleva ya PID, puerto y versión para distinguir
      un proceso vivo de un servidor que realmente responde.
    - **v15.15.1** (cambio mediano: dos proveedores de IA pasan a funcionar en
      el servidor) — **OpenCode y FreeLLMAPI en OuiHeberg, sin depender del Mac
      y con coste adicional 0 €.**

      1. *OpenCode (INC-009):* el cliente oficial para Linux x86-64 vive en
         `skateds/bin/opencode` (v1.19.5, ELF glibc 2.17, el mismo sitio y el
         mismo mecanismo que `rclone`, que ya funcionaba). `opencode_binario()`
         lo busca **primero en `skateds/bin/`** y luego en el `PATH`; se retira
         la rama que miraba la carpeta de escritorio de macOS (muerta en
         Linux). Con el cliente presente, el catálogo se descubre con su vía
         oficial (`opencode api GET /api/model`) y la generación usa
         `/api/experimental/generate`, como siempre.
      2. *FreeLLMAPI:* el router (Node 24 + su propio servidor) se ejecuta
         **dentro del contenedor**, en `127.0.0.1:31415` —exactamente la URL
         que SkateDS ya tenía configurada—. Viaja en `skateds/freellmapi/`;
         Node en `skateds/bin/node`; los datos (su BD SQLite con los 11
         proveedores gratuitos y sus 305 modelos, más la clave de cifrado) en
         `skateds/datos/freellmapi/`. Usa el controlador `node:sqlite`
         incorporado en Node ≥22: **cero módulos nativos que compilar**.
      3. *Arranque y persistencia:* como en OuiHeberg no hay systemd ni shell,
         `servidor.py` lanza el router al arrancar y un hilo vigilante lo
         mantiene vivo (comprueba el puerto cada minuto, nunca lanza dos).
         Todo el material está en almacenamiento persistente, así que
         sobrevive a reinicios del contenedor y de la app.
      4. *Credenciales:* el token unificado del router va en
         `datos/freellmapi.token` (0600, nunca se sirve por HTTP) y las claves
         de los proveedores de OpenCode en ficheros 0600 que su config
         referencia por `{file:…}`. **Ninguna se muestra en registros, informe
         ni documentación.**
      5. *Diagnóstico corregido:* (a) un 401/403 de un proveedor **sin
         credencial propia** (Vireonix se llama sin clave a propósito) deja de
         clasificarse como `auth` —«la credencial fue rechazada»— y pasa a
         `proveedor`: el panel ya no acusa a una clave inexistente; (b) el
         panel de FreeLLMAPI distingue «sin token» de «router no disponible»
         (antes decía lo segundo incluso cuando aún no había intentado
         conectar, que era exactamente el caso de producción).
      6. *Ruta nueva de administración:* `GET /api/admin/sistema/diagnostico`
         (solo administrador, solo lectura) devuelve lo que daría una shell
         —versiones, binarios, disco, Node, OpenCode, router— porque en este
         alojamiento no hay shell.

      **Pruebas:** arnés de paridad A/B contra 15.14.2 sin variaciones;
      router arrancado con los datos reales (305 modelos) y petición real de
      chat con respuesta válida (`/api/admin/ia/comprobar` → «router local
      responde y el token vale»); OpenCode descubriendo 138 modelos (35
      gratuitos) y generando una respuesta real vía el provider `freellmapi`;
      `verificar.py` sin fallos nuevos. Registro completo en
      `docs/DESPLEGUE-15.15.1-REGISTRO.md`.
    - **v15.14.2** (revisión interna sin cambio de comportamiento) —
      **SkateDS pasa a usar el núcleo IA común `nucleo_ia` 0.1.1** (INC-009),
      la implementación maestra única y reutilizable que compartirá con
      LibraryDS y los proyectos futuros. Lo que cambia es **quién ejecuta**, no
      **qué hace**: la paridad de comportamiento se ha verificado con un arnés
      A/B contra la 15.14.1 (8/8 comprobaciones sin discrepancias) y con la
      suite `orquestador` de `herramientas/verificar.py` (44/44).

      Delegaciones, con las mismas firmas, los mismos retornos y la misma
      semántica de siempre:

      1. *Pausas y cortacircuitos*: `ia_clasificar_http`, `ia_estado_cargar`,
         `ia_estado_guardar`, `ia_estado`, `ia_fuente_caida`,
         `ia_anotar_fallo`, `ia_anotar_ok` → `nucleo_ia.pausas`
         (`GestorPausas`). `IA_FUENTES_ESTADO` **sigue siendo el mismo objeto
         dict** que lee, muta y vacía el resto del fichero (estado de
         administración, `pop("groq")` incluido). `ia_anotar_fallo` sigue sin
         devolver nada.
      2. *Orquestador*: `orquestador_puntuar`, `orquestador_seleccionar`,
         `orquestador_estado`, `orquestador_consolidar` →
         `nucleo_ia.orquestador`, con la tabla de tareas de SkateDS
         (`montaje`, `coreografía`, `consolidación`, `reglamento`…) y las
         latencias medidas (`ORQ_LATENCIA`) pasadas tal cual: el orden de
         «auto» no cambia en ninguna tarea.
      3. *Registro de actividad*: `uso_registrar` → `nucleo_ia.registro`
         (`RegistroUso`): misma línea JSONL, mismo resumen auditable del
         prompt y los mismos secretos tapados; el prompt entero no se guarda.
      4. *Catálogo*: `ia_capacidad` → `nucleo_ia.catalogo.capacidad` y
         `catalogo_modelos` → `nucleo_ia.catalogo.aplicar_disponibilidad` en
         sus dos modos: los descubiertos (OpenCode) se recalculan siempre y
         los fijos (Groq, Vireonix, FreeLLMAPI, NVIDIA) conservan el
         `disponible`/`motivo` que traen de su proveedor.
      5. *Duplicados retirados*: `_ia_estado_limpio`,
         `CAMPOS_IA_PERSISTIDOS`, `_SECRETOS`, `_hash_texto` y `_resumen_texto`
         dejan de tener copia propia (viven en el núcleo). No se retira ninguna
         funcionalidad.

      Se incorpora además el paquete `nucleo_ia/` (11 ficheros + su manifiesto
      `_origen.json` con versión y SHA-256 por fichero, 0 descuadres). Va
      **junto a `servidor.py`**, fuera del manifiesto `SHA256SUMS.txt` de los
      nueve ficheros de la app, y `servidor.py` se garantiza su propia ruta en
      `sys.path` antes de importarlo (como ya hace con `motor/`), para que el
      paquete resuelva también cuando el fichero se carga por ruta.

      Coste adicional: **0 €** (es código; no se contrata ni se instala nada).
      Producción: **DESPLEGADA el 11 nov 2026** (autorización expresa, versión
      15.14.2 activa y verificada; registro en
      `docs/DESPLEGUE-15.14.2-REGISTRO.md`). Detalle de la integración y las
      pruebas en `docs/INFORME-FASE-1-NUCLEO-IA-15.14.2.md` y
      `docs/PLAN-IMPLANTACION-OP-FLM.md`.
    - **v15.14.1** (cambio de base: sección nueva en el panel y catálogo
      dinámico) — **Cuentas por correo, catálogo de IA y proveedores.**
      (1) *Free → Pro (INC-004):* la app leía solo `caduca_ts` (la prueba) e
      ignoraba `pro_hasta_ts` (la suscripción), así que una cuenta creada por
      correo convertida a Pro seguía mostrando la fecha de la prueba. Ahora la
      fecha vigente es la de la suscripción, y la de la prueba queda como dato
      informativo. (2) *Borrado (INC-005):* se pueden borrar cuentas creadas por
      correo, con sus proyectos y sesiones, sin tocar a los demás y sin poder
      borrar el último administrador. (3) *Recuperación (INC-006):* acción
      «Enviar código de acceso»: el administrador inicia el restablecimiento y el
      código de un solo uso va al correo de la cuenta, con los límites de envío;
      el código no se muestra nunca. Procedimiento en
      `docs/RECUPERACION-CUENTA-ADMIN.md`. (4) *NVIDIA (INC-007):* catálogo
      **dinámico** (`descubrir_nvidia`, caché 30 min) en lugar de un modelo
      fijo, con autorización explícita por modelo (`ia.modelos_nvidia`) porque la
      API **no declara** qué modelos son gratuitos; la comprobación de credencial
      hace ahora una llamada real de chat (el catálogo `/v1/models` es público:
      devolvía 84 modelos y HTTP 200 hasta con una clave inválida). Con la
      credencial actual hay **84 modelos** accesibles, 20 de ellos Nemotron;
      Step 5 Preview se mantiene. (5) *FreeLLMAPI (INC-009):* la allowlist acepta
      el host que el administrador configure, de modo que el router puede vivir en
      una máquina siempre encendida; mientras no esté, la IA sigue con Groq,
      NVIDIA y Vireonix. (6) *Groq (INC-008):* la clave del proyecto local
      funciona (llamada real, HTTP 200) pero no está en el servidor; queda
      preparada la subida (`subir-credenciales-ia.sh`), sin ejecutar. Pruebas
      nuevas `herramientas/cuentas_correo_prueba.py` **23/23**; sin regresiones:
      Admin 15/15, correos 32/32, copias 13/13, Drive 58/58 y 21/21, OIDC 20/20.
      Cola permanente `INCIDENCIAS-SKATEDS.md` (INC-001 a INC-009).
      **INC-008 resuelta (11 nov):** `ia_groq.key` subida a `/skateds/datos/` con `0600`, íntegra (SHA-256 verificado) y probada con llamada real a Groq (`openai/gpt-oss-120b`, HTTP 200). SkateDS marca Groq como disponible y `ia_comprobar_credencial` devuelve «clave válida». No requirió reinicio: la clave se lee del disco en cada petición.
      **Sin desplegar.**
    - **v15.13.3** (corrección pequeña) — **Panel de Administración: consultar ya no
      modifica datos (regresión P0 de la v15.13.1).** Desde la v15.13.1 el helper del panel
      manda siempre `X-Metodo`, y varios despachadores decidían la rama SOLO por esa
      cabecera: una lectura (cuerpo vacío) se interpretaba como acción. Consecuencias
      medidas: «proveedor no reconocido» al abrir Accesos externos; secciones de
      Solicitudes, Usuarios, Fuentes y Correo que no cargaban; **creación de una clave Pro
      cada vez que se abría la sección de claves**; **sobrescritura de `config.json` al
      abrir Configuración**; y **lanzamiento del descubrimiento de normativa al abrir
      Normativa**. Corregido con una regla general y no con excepciones por ruta: *una
      acción se reconoce por lo que trae; un cuerpo vacío es una lectura, sean cuales sean
      las cabeceras*. Para eso `_cuerpo()` cachea el cuerpo leído (el repartidor lo mira y
      el manejador lo consume) y `_es_accion()` decide. Aplicado a los 12 despachadores que
      corresponda (oidc, pro, usuarios, claves, smtp, config, backup, reglamentos, capa,
      fuentes, biblioteca y normativa, más el audio en la nube). Un proveedor inexistente
      sigue dando error claro y uno sin configurar muestra «falta …». Prueba nueva
      `herramientas/admin_lectura_prueba.py` **15/15**: 19 secciones leídas 5 veces, ningún
      fichero de datos modificado, apertura de claves sin crear claves, apertura de
      configuración sin sobrescribir, apertura de Normativa sin lanzar nada, y las acciones
      legítimas intactas. Además (INC-001 y INC-002): el correo de copia ya dice los
      ficheros y el tamaño reales (medidos antes de borrar el paquete, no después: antes
      decía «2 archivos» y «0,0 MB» teniendo 183 ficheros y 4,3 MB), y al guardar la
      configuración tras el proxy, `url_base` pasa de `http://localhost:8642/` a la HTTPS
      real si seguía siendo la de desarrollo. Cola permanente de incidencias:
      `INCIDENCIAS-SKATEDS.md`. **Sin desplegar.**
    - **v15.13.2** (corrección pequeña) — **Los avisos de copia no llegaban porque se
      enviaban a `admin@local.test`.** `_destino_admin()` cogía el correo de cualquier
      administrador sin validarlo y solo recurría a la cuenta de correo si no había
      ninguno puesto; en producción hay cinco administradores, cuatro con el correo vacío y
      uno con `admin@local.test` (el que se puso al crear la cuenta en local), así que la
      lista nunca quedaba vacía y **nunca se llegaba a la cuenta real**
      (`detect.studio.pro@gmail.com`), que es la que Gmail acepta. Corregido en el origen:
      los correos de administrador se validan con `correo_destino_valido()` (que sigue
      rechazando `.test`, `.invalid`, `.localhost`, `.example`, `.local` y direcciones mal
      formadas) y, si no queda ninguno válido, se usa la cuenta de correo configurada,
      también validada; si tampoco hay, no se envía y queda en el registro. No se ha tocado
      ningún usuario ni ningún dato. Remitente intacto (`SkateDS
      <detect.studio.pro@gmail.com>`). Pruebas: `correos_prueba.py` **32/32**, con el caso
      real reproducido (cinco administradores, uno con correo ficticio → destino la cuenta
      real). Documento: `docs/DESTINATARIO-AVISOS-v15.13.2.md`. **Sin desplegar.**
    - **v15.13.1** (cambio de base) — **Corrección integral de los correos, la marca y la
      política de privacidad.** (1) *Marca:* las notificaciones de copia salían con
      «MusicDetectStudio» en asunto, cabecera y firma, sacado de `backup.py` a mano; ahora
      todo sale de una constante única (`MARCA = "SkateDS"` en `servidor.py`) y el remitente
      visible es `SkateDS <cuenta>`, sin tocar la cuenta SMTP ni la dirección. (2)
      *Destinatario:* se avisaba al correo del administrador **sin validarlo**, y de ahí
      salía el envío a `admin@local.test` (un dato de prueba en `usuarios.json`); ahora la
      dirección se valida (forma, dominio real, dominios reservados) y, si no hay ninguna
      válida, **no se envía** y queda en el registro. (3) *Contenido:* el mensaje era una
      línea suelta que Gmail cortaba («Copia correcta. 2 archivos su…»); ahora es HTML
      completo más alternativa en texto plano con fecha, duración, archivos recogidos,
      tamaño, secretos cifrados (sin su contenido), destino, verificación en la nube y
      borrado de temporales, y los nombres reales de los ficheros. Solo dice «verificada»
      si la verificación de SHA-256 se hizo de verdad. (4) *Errores:* un fallo del correo ya
      no convierte una copia correcta en fallida, y una copia fallida nunca manda un mensaje
      de éxito; cada destinatario se trata aparte y no hay duplicados. (5) *Política:* el
      texto guardado en `datos/config.json` seguía siendo el de MusicDetectStudio; se
      corrige el valor por defecto y se **migra al leer** si lo guardado aún lleva la marca
      antigua; las cinco afirmaciones se comprueban contra el código y se corrigen las que
      no se cumplían (la del «uso comercial» y la de «no compartimos con terceros», que
      ignoraba a OuiHeberg, Google, Gmail y los proveedores de IA); las de uso fraudulento y
      clave Pro se confirman (un uso, un dispositivo, 365 días). Traducida a los 4 idiomas
      (`comun.politicaDefecto`). Falta el nombre y el correo del responsable: no se
      inventan. Pruebas: nueva `herramientas/correos_prueba.py` **28/28** (las trece
      comprobaciones exigidas), `backup_rclone_prueba.py` 13/13, `drive_oauth_prueba.py`
      58/58, `drive_callback_http_prueba.py` 21/21. **Sin desplegar.**
    - **v15.12.4** (corrección pequeña) — **«Hacer copia ahora» decía «✅ undefined» y no
      hacía ninguna copia.** Dos defectos: (1) el helper del panel solo aceptaba dos
      parámetros, así que el método de la llamada se ignoraba; el servidor decide la rama por
      la cabecera `X-Metodo`, que nadie mandaba, y toda petición a `/api/admin/backup` caía en
      la rama de «ver el estado», que responde `{ok:true}` sin `resumen` —y «Guardar» tampoco
      guardaba, por eso el destino seguía vacío—; (2) `backup.py` leía la configuración de
      `BASE/config.json` cuando la app la guarda en `DATOS`, así que veía la configuración
      vacía aunque estuviera guardada. Corregido: el panel manda el método lógico en
      `X-Metodo`, el servidor recurre al método HTTP real si no viene la cabecera, y
      `backup.py` lee de `DATOS` con `BASE` como respaldo. Comprobado en producción (solo
      lectura) que **no existía ninguna copia** (ni `backup_log.json` ni `.backup_tmp`) y en
      local que las dos ramas funcionan y que el navegador ya no muestra `undefined`. Suites:
      copias 13/13, Drive 58/58 y callback HTTP 21/21. **Ojo:** como la configuración nunca se
      guardó, tras desplegar hay que poner una vez destino, contraseña y retención y pulsar
      «Guardar». Diagnóstico completo: `docs/COPIA-AHORA-UNDEFINED-v15.12.4.md`. Paquete de 6
      ficheros listo, **sin desplegar**.

    - **v15.12.3** (corrección pequeña) — **Corregido el callback de Google Drive, que daba
      `{"ok": false, "error": "no encontrado"}` al volver de Google.** La ruta
      `/api/admin/drive/callback` estaba registrada SOLO en `do_POST`, y Google devuelve al
      navegador con una redirección, que es siempre GET: el GET no encontraba ruta (303 a `/`
      sin sesión; 404 «no encontrado» con sesión) y la autorización no se completaba nunca.
      No tenía que ver con credenciales, cliente OAuth ni proxy. Se registra ahora en
      `do_GET`, antes de la comprobación de sesión (la garantía es el `state`, no la cookie),
      y se quita el registro duplicado de `do_POST`. Diagnóstico completo, con las cinco
      comprobaciones, en `docs/DIAGNOSTICO-CALLBACK-DRIVE-v15.12.3.md`. Prueba nueva de
      extremo a extremo por HTTP (`drive_callback_http_prueba.py`, **15/15**): arranca la app,
      recorre panel → «Conectar» → GET del callback → canje → token (0600) → `rclone.conf`, y
      comprueba que un `state` inventado se rechaza. Suites: Drive 54/54, OIDC 20/20, copias
      13/13. Paquete correctivo de 4 ficheros listo, **sin desplegar**. Además, cerrada la protección del `state`: la autorización queda **atada a la sesión de administrador que la empezó** (state + PKCE + usuario_id + token de sesión, igual que en OIDC); sin sesión válida no se empieza, y una vuelta con `state` válido pero desde otra sesión —o sin sesión— se rechaza. Probado con la app arrancada de verdad (`drive_callback_http_prueba.py`, **21/21**) y en la suite lógica (`drive_oauth_prueba.py`, **58/58**). Copia previa de los 4 ficheros actuales (v15.12.2) con SHA-256 y `revertir-v15-12-3.sh` listos.
    - **v15.12.2** (corrección pequeña) — **Corregido el `redirect_uri` de OAuth, que salía
      `http://localhost:8642/api/admin/drive/callback` en producción.** Causa: la URL pública
      solo miraba `X-Forwarded-Proto` / `X-Forwarded-Host`, y el proxy de OuiHeberg **no
      manda `X-Forwarded-Host`**, así que caía al último recurso (`url_base` → localhost) y
      Google rechazaba la vuelta. Ahora se construye, en orden: `X-Forwarded-Proto`/`Host` →
      `Forwarded` (RFC 7239) → **la cabecera `Host` cuando es un dominio público** →
      `url_base` → `localhost`. En producción sale
      `https://skateds.duckdns.org/api/admin/drive/callback` (y lo mismo para Microsoft); en
      desarrollo sigue saliendo `http://localhost:8642`, que es lo correcto allí. El mensaje
      del certificado usa la misma función, así que también acierta el modo `proxy` sin que
      el proxy añada cabeceras. **Comprobado en 11 escenarios** (desarrollo con y sin proxy,
      producción con proxy mudo, con `X-Forwarded-Proto`, con `X-Forwarded-Ssl: on`, con
      `X-Forwarded-Port: 443`, con `Forwarded` y con proxy que dice `http`): 11/11. Pruebas
      nuevas en `herramientas/drive_oauth_prueba.py` (**54/54**), más `oidc_microsoft_prueba.py`
      (**20/20**) y `backup_rclone_prueba.py` (**13/13**) sin regresión. Paquete correctivo de
      4 ficheros: `prod-v15-9-1/transferir-v15-12-2.sh` + `verificar-v15-12-2.sh`. **Desplegada el 10 nov a las 23:56** (4 ficheros verificados por tamaño y MD5, versión remota 15.12.2; **falta el reinicio de OuiPanel**).
    - **v15.12.1** (cambio de base: sección nueva en el panel) — **Copias en Google Drive
      con la cuenta PERSONAL: el OAuth se hace desde el panel y el token se canjea y se
      guarda en el servidor.** El contenedor de OuiHeberg no tiene navegador ni consola
      (solo SFTP), así que el flujo normal de `rclone authorize` no puede completarse
      allí. Ahora la app lo recorre ella: Administración → Copias → «Cuenta de Google
      Drive» → «Conectar» genera `state` + PKCE S256, abre el consentimiento de Google en
      el navegador del administrador, recibe la vuelta en
      `https://skateds.duckdns.org/api/admin/drive/callback`, **canjea el código por el
      token en el servidor** y escribe el remoto `[drive]` de `rclone.conf` sin llevarse
      por delante otros remotos. Token, credencial del cliente y conf viven solo en
      `skateds/datos/` con `0600` y **no entran en ninguna copia** (son las credenciales
      del destino). Ámbito mínimo `drive.file`: la app solo ve las copias que ella crea.
      Renovación automática del acceso y, si Google rechaza el refresco, aviso claro para
      volver a autorizar. Panel con «Comprobar la conexión», «Renovar», «Revocar» y
      «Cambiar la credencial». Pruebas nuevas `herramientas/drive_oauth_prueba.py`
      **43/43** (URL de consentimiento, ámbito, PKCE, URI pública tras el proxy también con
      `Forwarded`, state falso o caducado, canje, guardado 0600, recuperación, refresco,
      conf que no pisa otros remotos, revocación, exclusiones de la copia y ausencia de
      secretos en las respuestas). Instrucciones para crear el cliente OAuth web en
      `docs/COPIAS-OUIHEBERG.md` §3. Además, dos defectos encontrados leyendo el flujo: el
      botón «Comprobar» del panel y `backup.py` usaban `shutil.which` (en OuiHeberg habrían
      dicho «rclone no está instalado» teniéndolo junto al código) y la copia no incluía
      `usuarios.json` ni los proyectos si los datos vivían en una carpeta aparte; corregidos
      y cubiertos (copias **13/13**, OIDC **20/20**). También se han actualizado los textos
      del panel que seguían hablando de la Raspberry, del add-on de Home Assistant y de
      autorizar «en el Mac» —estaban en los diccionarios, no en el código, así que el
      cambio en el JS no se veía—. **Desplegada el 10 nov 2026** (18/18 ficheros verificados por tamaño y MD5; producción en OuiHeberg; falta el reinicio de OuiPanel para que el backend nuevo entre en funcionamiento). Registro: `docs/DESPLEGUE-v15.12.1-REGISTRO.md`.
    - **v15.11.1b (copias: la credencial vive en el servidor, 10 nov)** — Corregido el
      procedimiento de Google Drive: antes se pedía autorizar con rclone **en el Mac** y
      «mover» la configuración; el destino de SkateDS es el contenedor de OuiHeberg, que no
      tiene navegador ni consola (solo SFTP) y donde el flujo normal de `rclone authorize`
      no puede completarse. Ahora la credencial y el `rclone.conf` se crean y viven en
      `/skateds/datos/`: opción A, cuenta de servicio de Google más carpeta compartida
      (funciona hoy, sin cambiar código y sin instalar nada en el Mac); opción B, OAuth con
      la cuenta del usuario con la redirección recibida por la propia app (requiere un
      cliente OAuth de Google y que se implemente el flujo: dos endpoints y su sección del
      panel). Detalle en `docs/COPIAS-OUIHEBERG.md` §3. Además, dos defectos reales
      encontrados revisando el flujo: el botón «Comprobar» del panel usaba `shutil.which` y
      decía «rclone no está instalado» teniendo el binario junto al código; y la copia no
      incluía `usuarios.json` ni los proyectos si los datos vivían en una carpeta distinta a
      la del código (la copia se habría subido «correcta» y no habría servido para
      restaurar). Corregidos los dos; la prueba de copias pasa de 8/8 a **13/13** con los dos
      diseños de datos. También se corrige el aviso falso de «archivo vacío» cuando una
      copia legítimamente pequeña bajaba de 1 KB. Y se hace robusta la
      lectura del proxy: la URI de retorno y el mensaje del certificado
      funcionan igual con `X-Forwarded-Proto`/`Host` que con la cabecera
      `Forwarded` del RFC 7239, y con un proxy que mande solo
      `proto=https` sin dominio (prueba OIDC: **20/20**). Producción
      intacta en v15.10.1.
    - **v15.11.1b (revisión de pendientes, 10 nov)** — Sin desplegar. **Política:** el
      texto por defecto de `servidor.py` seguía siendo de MusicDetectStudio y afirmaba
      que los datos se usan «SOLO para uso comercial», que es falso: ahora es un texto
      provisional de SkateDS coherente con el código y sin inventar datos del
      responsable (la política definitiva se escribe en Administración → Configuración).
      **Copias:** nuevo `herramientas/rclone_conf_revisar.py`, que revisa un
      `rclone.conf` antes de subirlo —remoto, tipo, ámbito, si hay token— sin mostrar
      tokens ni contraseñas. **Documentación:** `docs/PENDIENTES-v15.12.1.md` separa
      los tres pendientes en completado-verificado / preparado-pendiente-de-prueba /
      bloqueado-con-mi-intervención, con la URI exacta de Microsoft para Azure, los
      pasos del `rclone config` y los tres datos que faltan para publicar la política.
      Hallazgo anotado: la política se guarda pero no se muestra en ninguna pantalla
      pública; el enlace en la entrada queda pendiente de autorización.
      Producción sigue en v15.10.1, sin transferencias ni reinicios.
  
    - **v15.11.1b** (cambio de base (entrada, correos y copias adaptados a OuiHeberg)) — **Login con Microsoft visible, HTTPS tras el proxy bien informado, correos con la marca SkateDS y copias con rclone que viaja con la app.** Sobre la v15.11.1 (Microsoft), cuatro cosas que el usuario detectó en su instancia. **(1) Pantalla de entrada:** los botones de Google y Microsoft salían con el degradado morado de la marca y letra blanca, que no se leía; ahora tienen estilo propio (fondo claro, letra oscura, logotipo oficial en SVG: la «G» de cuatro colores de Google y los cuatro cuadros de Microsoft) y el grupo sigue apareciendo solo si hay proveedores operativos. Además «Solicitar código», «Verificar y entrar» y «Activar clave Pro» medían más del doble que «Reenviar código»: los tres pasan a la medida del de referencia (misma altura, relleno y cuerpo de letra), sin agrandarlo a él. **(2) Certificado:** `estado_certificado()` solo miraba si había un `.pem` dentro del contenedor; en OuiHeberg el HTTPS lo termina el proxy, así que la app decía «No hay certificado: la app solo se abre dentro de casa» con la web colgada en Internet —y el aviso salía duplicado porque el panel creaba la caja en cada repintado. Ahora distingue `local` / `proxy` / `ninguno` por las cabeceras `X-Forwarded-Proto`/`X-Forwarded-Host`, dice «El HTTPS lo gestiona el proxy del alojamiento (Let's Encrypt, renovación automática)» con el dominio público, y la caja se crea una sola vez. **(3) Correos:** todos los textos que salían por SMTP decían «MusicDetectStudio» (prueba de envío, claves Pro, avisos de solicitud, reenvíos y textos de la pantalla). Ahora dicen SkateDS, en los 7 sitios, y los `User-Agent` internos también; no queda ninguna referencia visible a la marca antigua en `servidor.py`, `js/` ni diccionarios. **(4) Copias:** `backup.py` buscaba rclone solo en el `PATH` (`shutil.which`), que en OuiHeberg está vacío porque el contenedor se recrea sin privilegios: la copia en la nube no podía funcionar nunca. Ahora busca también `skateds/bin/rclone`, que viaja con el paquete (build estático oficial `v1.76.0`, SHA-256 comprobado contra el `SHA256SUMS` de rclone.org) y sobrevive a los reinicios por estar en el disco persistente. **Pruebas:** `backup_rclone_prueba.py` **8/8** (copia local, encuentro del binario, mensaje claro si falta, excluidos) y `oidc_microsoft_prueba.py` **13/13** contra el servidor local; `verificar.py` con las dos nuevas enganchadas. La política de privacidad se ha redactado como borrador (`docs/POLITICA-PRIVACIDAD-BORRADOR.md`) con los datos del responsable marcados para que los confirme el usuario: **no está publicada**. Procedimiento de copias en `docs/COPIAS-OUIHEBERG.md`. Procedimiento de copias en `docs/COPIAS-OUIHEBERG.md`. **Paquete preparado y comprobado sin desplegar** (`prod-v15-9-1/`): script de transferencia con los 18 ficheros, verificación independiente por tamaño+MD5 de esos mismos 18, manifiesto 1263/1263 y reversión que restaura 16 y borra solo `skateds/bin/rclone` (la clave NVIDIA no se toca). Al comprobar la correspondencia se encontró que el paquete estaba obsoleto —11 ficheros previos a los cambios de esta ronda—: se sincronizó con el árbol de trabajo y se regeneró el manifiesto. Producción sigue en v15.10.1, sin desplegar ni reiniciar.

    - **v15.11.1**
  
    - **v15.11.1** (cambio de base (arreglo de raíz en el acceso y en el descubrimiento)) — **Acceso con Microsoft visible en la pantalla pública, URI de retorno correcta en producción y emisor válido para cuentas personales y de trabajo.** Tres fallos reales, encontrados comparando lo que hace el navegador con lo que acepta el servidor. **(1) El grupo de accesos externos no se pintaba NUNCA**, tampoco el de Google: la pantalla de entrada pide el estado con `GET /api/oidc/estado`, pero esa ruta solo existía en la tabla de `POST`, así que el GET se comía un 303 de la comprobación de sesión y el JavaScript caía en el `.catch`, que ocultaba el grupo entero. Ahora el estado se sirve también por GET (es información pública: nombre del proveedor y si está listo, nunca el secreto). **(2) La URI de retorno salía siempre de `config.json` (`url_base`)**, que en producción seguía con el valor de desarrollo `http://localhost:8642/`: el proveedor recibía un `redirect_uri` de localhost y Administración enseñaba esa misma dirección como si fuera la buena. Ahora la URL pública se calcula con las cabeceras que escribe el proxy HTTPS de OuiHeberg (`X-Forwarded-Proto` / `X-Forwarded-Host`), con la configuración como segundo respaldo y localhost solo para desarrollo; Administración muestra **la misma URI que se manda de verdad** y dice de dónde salió («proxy» o «config»). En producción eso da `https://skateds.duckdns.org/api/oidc/microsoft/callback` y en local sigue dando `http://localhost:8642/...`. **(3) El emisor (`iss`) de Microsoft estaba fijado a un inquilino concreto**, así que una cuenta personal Hotmail/Outlook pasaba pero ninguna de trabajo o escuela: con el tipo de cuenta «common» (el configurado en Entra: cualquier inquilino + personales) Microsoft firma con el inquilino de la cuenta que entra. La validación acepta ahora el inquilino de consumidores y cualquier inquilino válido, y sigue comprobando la **firma** con las claves públicas, así que un emisor inventado no pasa. **Pruebas:** `herramientas/oidc_microsoft_prueba.py` (**17/17**, enganchada a `verificar.py`) — estado por GET, URI de retorno en producción y en local, state/nonce/PKCE, interruptor que hace desaparecer el botón, callback con state inventado que no crea sesión, Google y Apple sin regresión, y el admin viendo si hay secreto pero no cuál es. Comprobado además en el navegador: con Microsoft y Google activos aparecen los dos botones y al desactivarlo solo queda el que corresponde. **Falta:** desplegar y la prueba real contra Microsoft con una cuenta personal (necesita tu sesión).

    - **v15.10.1**

  - **v15.10.1** (cambio de base (bloque nuevo en Administración y permiso nuevo por usuario)) — **La IA deja de ser solo del administrador: la usan los usuarios autorizados, con control global, permiso individual, registro completo y límites.** Hasta ahora `/api/ia` rechazaba a todo el que no fuera administrador («el uso de IA es solo del administrador»), así que explicar una validación o pedir propuestas de coreografía estaban vetadas a los usuarios normales. Ahora la puerta es una sola y está en el SERVIDOR, comprobando en este orden: sesión válida → interruptor global → permiso individual del usuario → rol (las sesiones anónimas, sin cuenta, no usan IA porque no hay a quién aplicar límites ni a quién bloquear) → límites de consumo → disponibilidad del proveedor. **(1) Control global:** nuevo bloque **«Control de IA»** en Administración, con el interruptor general (apagada, nadie usa IA; las comprobaciones de credenciales del administrador siguen porque son de diagnóstico) y el **proveedor para toda la app** (Auto / Groq / Vireonix / FreeLLMAPI / NVIDIA / Ninguna). Ese proveedor se aplica en el servidor a las tres funciones que usan IA —Validación, Coreografía y Compositor—, lo pida quien lo pida; si el elegido falla, se dice y se registra, y **no se conmuta a otro a escondidas** (con «Auto» sí funciona la conmutación de siempre). El selector de proveedor que vivía en Configuración se ha movido a este bloque, para no tener el mismo control en dos sitios. **(2) Permiso individual:** cada cuenta puede tener «Permitir uso de IA: SÍ/NO» con su motivo y su fecha; el permiso vive en `datos/ia_usuarios.json`, **fuera de `usuarios.json`**, para que bloquear a alguien no toque ni un byte de sus datos de cuenta, y borrar ese fichero deja a todo el mundo permitido. Bloquear a uno no afecta a los demás. **(3) Mensaje único:** quien tiene la IA bloqueada ve, en todos los módulos y en la etiqueta del selector, «No puedes usar las funciones de IA. El administrador de SkateDS ha restringido esta opción para tu cuenta.» —nunca un error técnico ni un fallo de proveedor—. **(4) Registro completo:** cada petición guarda usuario, fecha, función de SkateDS, proveedor pedido y usado, modelo, tipo de operación, duración, resultado (ok / parcial / fallo / límite / bloqueado / rechazado), error, reintentos y los **tokens cuando el proveedor los informa** (si no informa, queda «sin dato», no un cero inventado), más un **resumen auditable** del prompt (SHA-256 recortado y primeros 240 caracteres con los secretos tapados). Del panel se consulta el historial global o de un usuario con sus números: total, correctas, fallidas, rechazadas, duración media, por función, por proveedor, por día, tokens y el historial de bloqueos; y se pueden ver las peticiones una a una con su resumen y su hash. **(5) Límites y avisos:** peticiones por minuto, hora y día, y tokens al día si el proveedor los informa (0 = sin límite); los administradores quedan fuera para poder seguir diagnosticando. Avisos de pico, errores continuados y consumo desproporcionado, con **bloqueo automático apagado por defecto** (a encender, bloquea solo al usuario que triplica el umbral, nunca a la instalación) y registro de cambios administrativos con autor, acción y fecha. **(6) FFmpeg de verdad:** el nuevo botón «Comprobar FFmpeg» ejecuta el binario de verdad (versión, compilación, codecs, muxers y una codificación de prueba con imagen y sonido). **Pruebas:** batería completa contra el servidor real (10/10: sin sesión, admin, free, pro, bloqueo individual con mensaje exacto, global apagada, proveedor forzado sin conmutación, límites, historial, avisos, FFmpeg 6/6) más la comprobación en el navegador con los tres perfiles; 71 claves i18n nuevas en los cuatro idiomas). Detalle en `docs/ARQUITECTURA-IA-PERMISOS-v15.10.1.md`. Reversión: borrar `datos/ia_usuarios.json` (vuelve el permiso universal) y dejar `ia_global_activa: true`; el registro y los límites se cambian desde el mismo panel.

  - **v15.9.1** (cambio mediano (dentro de las pestañas: IA en tiempo real e importador de vídeo)) — **NVIDIA Step 5 Preview como fuente de IA, y FFmpeg resuelto en el servidor.** Sobre la 15.8.1 desplegada, dos bloques. **(1) Nueva fuente de IA «NVIDIA»:** el selector de la barra y el desplegable de Admin → IA en tiempo real ganan la cuarta fuente, con el modelo `stepfun-ai/step-5-preview` (84 modelos en la cuenta) y el proveedor nuevo `nvidia` registrado en `js/motores/ia_proveedores.js` (la ficha de cada proveedor ya estaba pensada para esto: mismo sitio en `CON_GENERACION`, mismos botones de prueba, misma fila de estado). El orden de prioridad **no cambia**: `groq → vireonix → freellmapi → nvidia`, es decir, NVIDIA es el último recurso —no altera el comportamiento que el usuario conoce— y sin clave la fuente aparece como «NO disponible» y todo sigue igual que hoy. La clave va en `datos/ia_nvidia.key` (permisos 0600, dentro de `NUNCA_SERVIR` y de `.gitignore`; se lee en cada llamada y nunca sale por ningún endpoint), y se comprueba contra `GET /v1/models` exigiendo lista **no vacía** porque una clave falsa devuelve HTTP 200 con `{"data":[]}`. Segunda, resuelve el problema de FFmpeg con la **opción A2** del estudio, corregida tras medirla: subir `requirements.txt` a la **raíz** (`/requirements.txt`, que ya existía reconstruido con las dependencias reales del código). OuiPanel lo instala en **cada arranque** con `pip install -r requirements.txt`, así no hace falta tocar el panel ni variables de entorno ni código. **La primera entrega falló** (9 nov): la rueda Linux de `imageio-ffmpeg==0.8.1` pesa 68 MB y el contenedor la corta de forma determinista a los 52,2 MB (`incomplete-download` tras 6 intentos). La corrección está en `SOLUCION-FFMPEG-OUIHEBERG.md`: la rueda de la 0.7.0 (FFmpeg 7.0.2, 29,5 MB) viaja dentro del paquete, en `skateds/bin/`, y `requirements.txt` la instala **desde ese fichero local** (ruta absoluta). En el arranque no se descarga nada grande y no cambia ni una línea de código. Nada de código, permisos, variables de entorno ni `datos/` se toca. **Pruebas:** `verificar.py` **EXIT=0** (la 1.ª corrida detectó la clave nueva `ia.selNvidia` sin definir en los 4 diccionarios —añadida en es/ca/eu/gl—); `backend_prueba.py` **20/20** contra el código nuevo; y contra el proveedor real, con clave de verdad: credencial **«clave válida (84 modelos)» en 0,17 s**, generación directa en **37,0 s** (texto «NVIDIA Step 5 operativo en SkateDS.»), botón del panel «Probar generación real (mínima)» en **28,8 s**, y las dos funciones reales que usan IA en la interfaz —`explicarValidacion` (Validación) y `proponer` (Coreografía/Mapa), que devuelve JSON estructurado: **4 propuestas** con `base:"ia_nvidia"`—. Fallos también probados: clave rechazada → **403**, la fuente se **pausa sola con motivo «la credencial fue rechazada (HTTP 403)»** y `auto` la salta sin demorarse; sin fichero de clave → mensaje claro y conmutación al resto de fuentes, sin caída. Aviso honesto sobre el modelo: es de **razonamiento**, así que tarda **30–150 s** por respuesta (el código espera hasta 180 s); por eso va al final del orden y el Compositor (que aborta a los 60 s con `auto`) no lo alcanza. Reversión: borrar `datos/ia_nvidia.key` (la fuente se desactiva sola) y `/requirements.txt`. Detalle y pruebas en `INFORME-DESPLIEGUE-FFMPEG-NVIDIA.md`, paquete en `prod-v15-9-1/`.

  - **v15.8.1** (cambio mediano (dentro de la pantalla de entrada)) — **Pantalla de acceso rediseñada, favicon propio y dos fallos reales corregidos.** (1) La entrada estaba dentro de `servidor.py` y era una columna vertical larguísima con colores que no eran los de la app: ahora son **dos zonas en escritorio** (izquierda: logo, identidad y acceso · derecha: prueba gratuita, clave Pro y recuperación) y **una columna en móvil** (por debajo de 860 px). Usa los tokens de verdad de `css/estilo.css` (fondo, panel, borde, texto) y el **mismo degradado violeta→magenta** de los botones, así que la entrada y la app se leen como el mismo programa. (2) El **favicon**: en Safari se veía el pato de DuckDNS porque la pantalla de entrada no declaraba ningún icono y `/favicon.ico` daba 404. Se declaran `icon`, `apple-touch-icon` y `manifest` apuntando a los iconos que ya tiene la app, se añade un `favicon.ico` de verdad (16/32/48 px) generado desde `img/icono-64.png`, se versiona con `?v=` leído de `version.txt` para que Safari suelte la caché, y `manifest.webmanifest` ya se sirve sin sesión (antes redirigía y el navegador decía «Manifest: Syntax error»). (3) En la zona derecha se añade **«Activar clave Pro»**, conectada al endpoint real `/api/clave_pro/activar` y reutilizando el identificador de dispositivo de la prueba gratis: antes esa función no estaba en la pantalla de entrada. **Dos fallos reales encontrados y corregidos al probarlo:** el aviso de arranque `No module named 'backup'` era porque `backup.py` no viajaba en el paquete desplegado (ahora va; solo usa librería estándar y `rclone` es opcional), y servir desde una ruta con enlace simbólico (el temporal de las pruebas) hacía que **todos los estáticos dieran 404** porque `translate_path` comparaba rutas sin resolver el symlink. Prueba nueva `herramientas/entrada_prueba.mjs` (**41/41**, enganchada a `verificar.py`): dos zonas, una columna en móvil, todos los controles de acceso presentes y funcionando, contraste 7,8:1 en noche, 0 errores de JS y 0 recursos con error. Reversión en `backups_locales/pre_login_v15_8_1_20261109_023659/`.

## 2026-11-08
  
  - **v15.7.2** (cambio pequeño (cómo se ve)) — **Remate de iconos, título del editor, botones del mapa y palabras partidas.** Cuatro cosas de la última vuelta: (1) los **iconos de los títulos** seguían viéndose minúsculos porque una regla de la escala Reglamento («cualquier svg suelto del contenido, tope 16 px») también los alcanzaba: ahora el icono mide **34 px** de verdad, acorde al título de 28 px; (2) el **título del Editor musical** se quedaba quieto al hacer scroll porque el panel medía el alto de la ventana y la página no se movía: con `height: auto` crece con su contenido y **el título se desplaza como en el resto de pantallas** —es justo lo que este CSS ya hacía en pantalla estrecha, donde está probado—, opción que da muchos menos problemas que dejar fijos los títulos de las 14 pantallas (la barra lateral también es sticky); (3) los **botones del «CAMINO RECOMENDADO» del Mapa** (Proyecto → Música → Editor musical → Validación → Resultado) también son `<button>` y el degradado del bloque 30 les llegaba con el texto oscuro en 3,1:1: en día van en blanco (5,4:1) —el mapa faltaba en el barrido de contraste de la ronda anterior—; (4) las palabras se partían **letra a letra** («fu/en/te») por un `overflow-wrap: anywhere` en las listas de normativa y pendientes, que deja el `min-content` más pequeño del debido y estrecha la columna: pasa a `break-word`, que parte solo lo que no cabe. Además el desplegable de **IA** mostraba el texto cortado («Auto (elige la c»): la opción ahora es «Auto» —igual que en Idioma y Modo, sin cambiar el tamaño de letra ni la sangría— y la explicación completa queda en el `title` del desplegable. Y dos cosas más que salieron al cerrar: el **fondo gris del título del Editor musical** (el tema inyectado pinta la sección entera con el fondo del panel; la sección vuelve a ser transparente y el panel conserva el suyo, con un selector que pesa más que el inyectado) y, en el barrido completo de contraste —que ahora sí incluye el **Mapa**, que se había quedado fuera—, la **flecha del «camino recomendado»** (cian claro, 1,67:1 → violeta) y el título **«Siempre a mano»** (4,18:1 → 7,1:1). Con eso, el barrido AA por las 15 secciones queda limpio en día: lo único que marca el escáner es el nombre de la marca, que se pinta con degradado sobre el texto y no se puede medir así. Verificado en Chrome real (1440×900, :8694, día y noche): 0 excepciones JS, 24/24 de la ronda de legibilidad, 12/12 de la de orden y tamaños, 5/5 de los menús y contraste medido en todos los botones del Mapa.
  - **v15.7.1** (cambio mediano (dentro de las pestañas, solo cómo se ve)) — **Ronda de orden, tamaños y textos que no se leían.** Tercera vuelta sobre las capturas del usuario, nueve cosas: (1) el cinturón se reordena debajo de la imagen de ondas tal y como se pidió: primero el cuadro de Versión, luego Idioma, luego Modo, luego IA con su estado («Sin usar todavía») y debajo las pestañas (movido en index.html); (2) los tres desplegables pasan a medir lo mismo que una pestaña (205×30, radio 12) con el select estirado hasta el final; (3) «Manual en PDF» con el mismo tamaño que las demás pestañas, sin cambiar colores, iconos ni funcionamiento; (4) Mapa: los textos de las tarjetas no se leían (negro y marrón sobre el degradado del bloque 30) —en día vuelven a la ficha clara con letra oscura e icono en el cian oscuro— y los títulos de fase («1 · EMPEZAR», «SIEMPRE A MANO»…) estaban pegados al borde izquierdo porque los tokens --esp-* no estaban definidos; (5) los desplegables de Multipista salían «dentro» de su barra: ahora cuelgan del pie de la barra entera (como el Editor musical) y adoptan su mismo formato (fondo de barra, borde fino, ítems 4×18/22, mínimo 190 px); (6) todas las pantallas empiezan con icono y título, incluida la del Editor musical, que no tenía; (7) el título «Multipista SkateDS» pasa a ser «Multipista» en los cuatro idiomas; (8) en Admin, «¿Qué tipos de fuente puedo añadir?» iba en cian claro (1,7:1) y pasa al violeta legible; (9) iconos de título a 26 px para que guarden proporción con el título de 28 px. De propina se encontró la causa raíz de varios desbordes: los tokens --txt-* y --esp-* se usan en 47 reglas y no estaban definidos en ningún sitio, así que el font: del cuerpo quedaba inválido y todo el texto que heredaba salía en Times a 16 px —de ahí los desplegables «que no se leen, se quedan grandes», las filas de usuarios de Administración que se salían de su tarjeta y los textos largos que se salen de los botones de «IA en tiempo real» y «Datos reglamentarios». Se definen los dos grupos de tokens con los valores que ya fijaban a mano los bloques 29-31 (13/13,5/17/28 px), se deja que las filas de Administración envuelvan y partan palabras largas, se permite el desplazamiento horizontal en los cuerpos de los bloques de Administración y el Editor musical recibe su título. Verificado en Chrome real (1280×820, instancia propia en :8694, día y noche): barrido de contraste por 14 secciones sin nada por debajo de AA salvo la marca (degradado sobre el texto), 24/24 de la ronda anterior, 12/12 de la ronda de orden y tamaños, 5/5 de los menús, 14/14 títulos con icono a 26 px y 0 excepciones JS. Reversión inmediata en la copia SHA-256 de esta ronda.
  - **v15.6.1** (cambio mediano (dentro de las pestañas, solo cómo se ve)) — **Ronda de legibilidad: las letras oscuras y los iconos que no se veían.** Segunda vuelta sobre las capturas 1–3 del usuario, que apuntaba ocho cosas: (1) en Proyecto, Biblioteca y Multipista *«no se leen los textos con letras negras ni se ven los iconos»* de la barra lateral; (2) *«“Sin proyecto” no se lee»*; (3) *«“Borrar proyecto” no se lee»*; (4) en Biblioteca las pestañas «Biblioteca externa» / «Mis músicas» no estaban redondeadas; (5) en el Editor musical los botones no tenían el mismo degradado que el resto; (6) en Validación quedaba un cuadro vacío huérfano al final; (7) de noche solo se pedían los bordes redondeados de botones y pestañas; (8) los menús Archivo/Editar… de Multipista con el formato de los del Editor musical. **Causa raíz de casi todo:** el bloque 30 de `css/estilo.css` pinta **todos** los `<button>` con el degradado `!important` para uniformar la app, y las reglas anteriores que fijaban texto oscuro o cian no llevaban `!important`: perdían y el texto moría sobre el violeta. Los arreglos (bloque nuevo 32 del CSS, solo tema de día salvo el punto 7): **letra e icono en blanco** en `.nav-btn`, `.nav-btn .ico` y el pie del cinturón («Métodos de acceso», «Cerrar sesión»); **«Sin proyecto»** pasa del cian `#22d3ee` (1,7:1 sobre el panel claro) al violeta legible `--acento-texto` (7:1), conservando el color de estado; **«Borrar proyecto»** conserva su identidad destructiva con **degradado rojo y letra blanca** (5,9:1) en lugar del texto rojo sobre violeta; **las pestañas** vuelven a redondearse —había un error de sintaxis, `var(--radio-md) ()`, que tumbaba el radio a 0 en los dos temas— y las **inactivas** recuperan el tinte claro con letra oscura, porque el degradado las igualaba a la activa y el texto no se leía; **los botones del Editor** pasan del violeta sólido al degradado en origen (`js/editor-musical-ui.js`, líneas 71/73/81/84/142), dejando intactos los semánticos de transporte (▶ verde, ■ rojo, ❙❙ ámbar, letra blanca); **el cuadro de validación vacío** se oculta con `#detalle-validacion:empty` hasta que el JS meta resultado; **de noche** los tokens `--radio-*` solo estaban definidos en el scope de día, así que botones y pestañas caían a radio 0 —se redondean solo esos, con el mismo valor del día (12 px), sin tocar nada más del modo noche—; y **los menús de Multipista** adoptan el formato del Editor: barra clara y títulos que son rótulos de texto (fondo transparente, radio 6, pad 5×10, borde invisible, rótulo abierto en morado), con los desplegables sin el degradado. Verificado en Chrome real (1440×900, instancia propia en :8694): **24/24 comprobaciones correctas, 0 excepciones JS**, en día y noche, con capturas. Después, un **barrido automático de contraste por las 14 secciones** encontró **seis elementos más de la misma familia** (texto por debajo de AA sobre el degradado o sobre colores fijos) y se corrigieron con el mismo criterio: las «X» de borrar sesión (rojo escrito a mano en el JS, 1,1:1) ahora van en rojo con letra blanca; «sesión activa» pasa al verde de estado (2,6 → 5,3:1); el aviso «No hay pistas…» del lienzo se oscurece (2,98 → 4,8:1); y el transporte de Multipista (▶ ❙❙ ■, 2,19–2,87:1) adopta los mismos tokens de estado que los botones semánticos del Editor (5,4–6,4:1). Tras los arreglos **no queda ningún texto por debajo de AA en día** (única excepción: la marca, que se pinta con degradado sobre el texto y se comprobó a ojo); la noche, intacta salvo los radios. Reversión inmediata en `backups_locales/pre_ajuste_legibilidad_v15_6_1_20261108_123111/`.
- **v15.5.1** (cambio mediano (cómo se ve la aplicación entera)) — **Escala Reglamento en toda la app: iconos pequeños y separaciones cortas.** Feedback directo del usuario sobre la captura de la pantalla Reglamento: *«No queremos iconos tan grandes ni tanta separación entre todos los textos y funciones»*. La solución fue tomar **Reglamento como referencia y medirla**, en vez de inventar una escala: icono **16 px**, botón **33 px** (padding 7×14, interlínea 1,25, letra 13,5), fila de lista **42 px**, caja con margen **16**, hueco entre botones **10**, rejilla **14**, `#contenido` **22/22/56**. Con esa regla, todo lo que se salía bajó a ella: los **iconos de la barra lateral** pasaron de 21 px a 16 px (junto a texto de 13 px desproporcionaban), los del Mapa y del PDF de 20/18 a 16, y cualquier SVG suelto del contenido quedó con techo de 16 px; los **botones de Música, Resultado y Admin** que llegaban a 39 px (emoji dentro) bajaron a 33; los **huecos** de rejilla 20 → 14, de botones 12 → 10, de `#contenido` 30/26/70 → 22/22/56; las **cajas** de margen 22 → 16; las **filas de lista** de 11×13 → 10×12 con margen 8. **El Editor musical y la Multipista** llevan tema propio inyectado con `!important` y selectores largos (`#sec-editor-musical .aud-herr …`), así que el padding comedido se cambió **en origen** en `js/editor-musical-ui.js` (8×14/14 px → 6×12/13 px, `min-height:0`) y se reforzó con selectores de especificidad duplicada (`.aud-herr.aud-herr`) para que gane al CSS inyectado: sus botones pasaron de 37–41 px a 33. Las **tarjetas del Mapa** (78 px, con el texto en caja) pasan a 9×11 con interlínea ceñida: el aire lo marca el texto, no la caja. Medido en navegador tras el cambio: `botonesGrandes: []` en todas las secciones, iconos a 16 px, 0 excepciones JS en día y noche. **Se retiró la «holgura» anterior** (bloques 24–28), que el propio usuario pidió quitar: *«le quitamos solo el aire»* —el aire es el espacio entre cosas, no el tamaño de las cosas—. Reversión inmediata: `backups_locales/pre_escala_reglamento/`.
  
## 2026-11-07

- **v15.5.1** (cambio mediano (cómo se ve la aplicación entera)) — **«Aurora suave» + forma amigable + HOLGURA.** La anterior («Aurora cálida», naranja→magenta) resultaba demasiado violenta y la app se veía «pegada y compactada». Tres cambios, todos medidos y comprobados en el navegador. **(1) Paleta suave:** acento en degradado **violeta → magenta** (`#7c4dff`→`#9333ea`) con **texto blanco**, medido en AA en los dos extremos (4,81 y 5,38 de noche; 5,70 y 6,32 de día); noche azul-violeta `#0e0b1a`, cristal `#171230`; día lila `#f7f4fd`. **(2) El punto «estudio»:** el **cian frío** (`#22d3ee` / `#0e7490`) vuelve a los detalles —iconos de sección y de marca, avisos informativos, foco visible— y el **cristal** al brillo de las tarjetas; el degradado de la marca es **violeta → cian**. **(3) Forma amigable (como Sunset):** botones, pestañas y campos en **pastilla** (radio 999), tarjetas con radio 22, tipografía grande y apretada (peso 700, títulos a 34 px/800). **(4) HOLGURA:** escala de espaciado ampliada un paso, botones separados 14 px, tarjetas con 32 px de relleno, y los **cuadros interiores pasan a transparente** (con caja dentro de caja todo parecía un tablero): ahora solo marca el borde y la página respira. **Aparecido y corregido:** los tokens `--radio-pastilla` y `--radio-xl` se habían perdido al reescribir los bloques de color, así que `border-radius: var(--radio-pastilla)` era inválido y el navegador lo descartaba (radio 0, botones cuadrados). También: **Biblioteca** tenía los estados («Sin configurar», «Sin comprobar», «Ha cambiado»…) y el texto de procedencia («catálogo») con colores fijos de tema oscuro que sobre blanco se quedaban en 1,4–2,6:1 (no se leían); ahora tokens medidos por tema. **Multipista:** los títulos de la barra de menús se habían vuelto naranjas con borde; ahora son rótulos y el desplegable tiene aspecto de menú de sistema (los desplegables ya funcionaban: 13 menús, Archivo con 7 opciones, ejecutan y cierran). **El Mapa de la aplicación** pasa a ser la primera pestaña de la barra. Contraste medido, 0 fallos AA; `verificar.py`: 0 fallos, 2455 claves i18n y 0 sin definir. Copiasprevias en `backups_locales/pre_aurora_calida/`.

- **v15.5.1** (cambio mediano (cómo se ve la aplicación entera)) — **Paleta «Aurora suave» y forma amigable.** La anterior («Aurora cálida», naranja→magenta) resultaba **demasiado violenta**: los botones y las pestañas saturados cansan la vista. La identidad vuelve a los colores SUAVES (violeta y lila) pero conserva el **lenguaje de degradado** de Sunset y añade su **forma y letra**: botones, pestañas, campos y pestañas de barra en **pastilla** (radio 999), tarjetas con radio 22, tipografía **grande y apretada** (peso 700 en botones, 750 en pestañas, título de sección a 34 px/800) y más aire. El acento es un degradado **violeta → magenta** (`#7c4dff` → `#9333ea`) con **texto blanco**, medido en AA en los dos extremos (4,81 y 5,38 de noche; 5,70 y 6,32 de día). Noche azul-violeta `#0e0b1a`, cristal `#171230`; día lila `#f7f4fd`. **Aparecido y corregido al aplicarlo:** los tokens `--radio-pastilla` y `--radio-xl` se habían perdido al reescribir los bloques de color, así que `border-radius: var(--radio-pastilla)` era **inválido** y el navegador lo descartaba (radio 0, botones cuadrados). Restaurados y verificados en el navegador: botón 999 px, campo 999 px, tarjeta 22 px, peso 700. **Biblioteca:** los estados de fuente («Sin configurar», «Sin comprobar», «Ha cambiado»…) y el texto de procedencia («catálogo») llevaban colores fijos de tema oscuro que sobre blanco se quedaban en 1,4–2,6:1 (no se leían); ahora usan tokens medidos por tema. **Multipista:** los títulos de la barra de menús se habían vuelto naranjas con borde; ahora son rótulos y el desplegable tiene aspecto de menú de sistema (los desplegables ya funcionaban: 13 menús, Archivo con 7 opciones, ejecutan y cierran). **El Mapa de la aplicación** pasa a ser la **primera pestaña** de la barra. Contraste medido, 0 fallos AA; `verificar.py`: 0 fallos, 2455 claves i18n y 0 sin definir.

- **v15.5.1** (cambio mediano (cómo se ve la aplicación entera)) — **Paleta «Aurora suave» y tres correcciones de uso real.** (a) La anterior («Aurora cálida», naranja→magenta) resultaba **demasiado violenta**: los botones y las pestañas saturados cansan la vista. La identidad vuelve a los colores SUAVES pero conservando el **lenguaje de degradado** que gustó de Sunset: el acento ahora es un degradado **violeta → magenta** (`#7c4dff` → `#9333ea`) con texto blanco encima, medido en AA **en los dos extremos** (4,81:1 y 5,38:1 de noche; 5,70:1 y 6,32:1 de día). Noche azul-violeta `#0e0b1a`, cristal `#171230`, día lila `#f7f4fd`; el lila `#c084fc` queda para detalles y foco. (b) **Biblioteca:** los estados de fuente («Sin configurar», «Sin comprobar», «Ha cambiado», «No disponible»…) y el texto de procedencia («catálogo») llevaban **colores fijos de tema oscuro** (`#9aa0a6`, `#ef8f7a`, `#6bd08a`, `#f2c94c`) que sobre blanco se quedaban en **1,4–2,6:1**: no se leían. Ahora usan los tokens del tema (`--ok`, `--aviso`, `--mal`, `--suave`, `--texto`), medidos por tema. (c) **Multipista:** los títulos de la barra de menús (Archivo, Editar, Seleccionar…) se habían vuelto **naranjas y con borde** porque el bloque que tiñe los botones los cogía también; ahora son **rótulos** (fondo transparente, borde invisible, se iluminan al pasar el ratón) y el desplegable tiene el aspecto de menú de sistema (borde, esquinas, sombra, separadores). Los desplegables **ya funcionaban**: 13 menús, 7 opciones en Archivo, ejecutan y cierran. (d) **El Mapa de la aplicación** pasa a ser la **primera pestaña** de la barra (antes estaba al final, junto a Admin), porque es la puerta de entrada natural para quien no conoce la app. Contraste: 12 parejas medidas, **0 fallos AA**; `verificar.py`: 0 fallos, 2455 claves i18n y 0 sin definir. Copia previa `backups_locales/pre_aurora_calida/` (v15.4.1 completa).

- **v15.4.1** (cambio mediano (cómo se ve la aplicación entera)) — **Identidad «Aurora cálida» aplicada**, la propuesta 09 del escaparate de diez (`propuestas/index.html`, `docs/PROPUESTAS-DISENO.md`). Base fría de cristal de Aurora (noche #0a0a14 con tarjetas translúcidas y halos; día crema #fff7f2) con la **acción cálida naranja→magenta** de Sunset: el degradado es la marca (nombre, filete bajo el logo, barra bajo el título de sección, tick de cada tarjeta, subrayado de la pestaña activa, filete de los botones) y el **cian se reserva para los detalles** (iconos, foco visible, halos fríos). Reglas que la gobiernan: lo que se pulsa lleva color **sólido** (naranja `#ff7a3d`), nunca degradado; sobre el naranja va **texto oscuro** (`--sobre-acento`, 6,88:1) —por eso los botones dejaron de llevar `color:#fff` fijo, que se quedaba en 2,5:1—; y día y noche son dos cosas distintas, no el mismo color con otro brillo. Cinco reglas nuevas al final de `css/estilo.css` (bloque 20) cambian el texto de botones, pestañas, chips, menús y editor por `--sobre-acento`. Se ha añadido el token `--borde-input` medido para la frontera de los campos (AA). Sistema de diseño actualizado: `replica/design/tokens.json` (roles nuevos), `tokens.css` regenerado y `components.md` con las reglas. Contraste: **23 parejas, 0 fallos AA** (`herramientas/contraste_tokens.py`). El manual interactivo se viste con la misma identidad en sus dos modos. `verificar.py`: 0 fallos, 109 comprobaciones, 2455 claves i18n y 0 sin definir; editor legible en los dos temas, 5 viewports, 4 PDF intactos. Copia previa en `backups_locales/pre_aurora_calida/`

- **v15.3.1** (cambio mediano (dentro de las pestañas)) — **Manual interactivo rehecho: documentación de verdad, una pantalla a la vez.** Antes las 14 secciones venían una detrás de otra en una página de 15.000 px y cada una empezaba con una captura de 2880×2200 con 20–30 botones numerados encima: se leía como pantallas con chinchetas, no como un manual. Ahora se ve **una sección cada vez**, como las pantallas de una aplicación: barra fija con el nombre, el contador (3 / 14), ‹ anterior · siguiente ›, el botón de la captura y el índice; flechas ← → del teclado para pasar de pantalla; dirección compartible (`#/musica`). La captura baja al final y se abre en una **luz a pantalla completa** —los marcadores son los mismos botones, se mueve el nodo real, no una copia— y la ficha se lee como documentación: nombre, «Dónde está» en caja, y los siete campos con su etiqueta. Al llegar del buscador o de un marcador, la ficha se marca un par de segundos. **No se ha perdido nada**: 14 secciones, 489 fichas, 481 marcadores, buscador en cuatro idiomas, panel de detalle, cuatro idiomas con los textos nuevos de la barra, y los cuatro PDF intactos (en impresión siguen saliendo las 14 secciones, una por página). Pruebas: E2E del manual en verde (login, 14 secciones, 481 marcadores, 489 fichas, 13 capturas, 4 idiomas, 4 PDF, móvil, consola limpia), `manual_interactivo` 0 fallos, `manual_pdf` 4/4, e impresión comprobada con Chrome (14 de 14 visibles). Detalle en `docs/MANUAL-v4.md`

- **v15.3.1** (cambio mediano (dentro de las pestañas, más texto nuevo en los cuatro idiomas)) — Barra lateral homogénea y mapa conceptual. **(1)** La versión estaba mal traducida: «Veuresion» en catalán y «Bertioa» en euskera; ahora «Versió» y «Bertsioa». **(2)** El desplegable de IA se pintaba en español fijo; ahora sale del diccionario (11 claves nuevas por idioma para nombres de proveedor y estados). **(3)** «Métodos de acceso» y «Cerrar sesión» eran dos botones sueltos al pie de la barra; ahora son pestañas como las demás, con su icono (llave y puerta), el mismo riel y el mismo hover. El bloque «Manual en PDF» era una línea de enlaces sin explicar; ahora es una ficha con icono de PDF, pie de título y sus cuatro idiomas. **(4)** El selector de IA y los desplegables de Idioma/Modo comparten por fin los mismos tokens (fondo, borde, foco cian) y miden lo mismo. **(5)** Nuevo **mapa conceptual** —la «lupa» de la barra, como en LibraryDS—: una pantalla que dibuja qué hay en SkateDS y cómo encajan las piezas, con el «camino recomendado» numerado (Proyecto → Música → Editor musical → Validación → Resultado), cuatro fases (empezar, trabajar la música, consultar, cerrar el programa) y las piezas de apoyo (Admin, Manual). Cada tarjeta es un botón de verdad: con teclado, con foco visible y llevan a su sección. 23 claves nuevas por idioma para el mapa (los nombres de pieza se reutilizan de `nav.*`, que ya estaban traducidos). **(6)** Iconos propios nuevos: PDF, llave, puerta y la lupa del mapa, del mismo juego que el resto (`js/iconos.js`). Los emojis se han retirado de las etiquetas de la barra en los cuatro diccionarios porque el dibujo ya lo dice. `verificar.py`: 0 fallos, 2455 claves usadas y 0 sin definir. Detalle en `docs/PASADA-v15.3.1.md`

- **v15.2.1** (cambio mediano (dentro de las pestañas, solo cómo se ve)) — Segunda pasada de diseño: la identidad «Neón sobre hielo» deja de ser un fichero de tokens y se ve en la aplicación. **Ni una línea de JavaScript ni un elemento de HTML nuevos**: todo son reglas CSS al final de `css/estilo.css`, reversible borrando ese bloque. Lo que se añade: fondo con degradado y halo de ambiente (violeta y cian arriba, solo en tema noche para no enfriar el claro); barra lateral con superficie en degradado y un riel de la marca que crece al pasar el ratón y se queda completo en la sección abierta; marca en degradado con filete completo, halo en el icono y una **onda de medidor de nivel en SVG propio** bajo el lema (la firma «música» de la barra lateral); tarjetas con degradado y brillo de 1 px arriba, que se elevan 2 px al pasar el ratón; botones con fondo degradado violeta y filete cian; estados en pastilla con fondo tintado del propio rol; filas de lista y de tabla que se encienden; formularios con borde que se enciende y el foco cian de siempre; cuadros de diálogo con filete de neón; y en el Editor musical, el mismo brillo superior en sus botones sin invadir su tema plano a propósito. Todo medido: `contraste_tokens.py` sobre `replica/design/tokens.json` da **29 parejas y 0 fallos AA** (los tintes del tema claro se bajaron porque el coral sobre rosa llegaba a 4,49:1). Accesibilidad: `prefers-reduced-motion` anula todas las transiciones y la elevación, `@media print` deja la app en tinta negra sin adornos, el nombre en degradado va dentro de `@supports` para que nunca quede invisible, y los adornos no roban clics. `verificar.py` completo: **0 fallos**, 109 comprobaciones en verde. Detalle en `docs/DISENO-v15.2.1.md`

- **v15.1.1** (cambio mediano (dentro de las pestañas, con textos nuevos en los cuatro idiomas)) — Misión de recuperación: siete incidencias investigadas, corregidas y probadas en navegador real, sin desplegar. **(2) Editor musical ilegible:** el espacio de trabajo tenía los colores escritos a mano en oscuro (v15.0.1), así que en tema claro quedaba negro con letra clara sobre una aplicación clara; ahora el editor lee variables CSS (`--editor-bg`, `--pista-bg`, `--onda-trazo`, `--regla-fg`…) definidas por tema en `css/estilo.css`, y el lienzo de la onda las lee al dibujar (`varCSS()`), de modo que sigue al tema día/noche; los bordes de pista, barra y panel y la rejilla se ajustaron hasta pasar el mínimo de contraste (AA) con la herramienta nueva `herramientas/contraste_editor.py` (0 fallos en los dos temas). **(3) Menús del editor que no funcionaban:** una referencia huérfana a `altoEditor()` en `buildLayout()` había quedado al retirar la función y mataba `init()` con un `ReferenceError`, así que los menús nunca se conectaban; quitada la referencia, los ocho menús abren, ejecutan y cierran (13 opciones en Archivo, cierre al pulsar fuera y al elegir). **(4) Editor independiente de los proyectos:** era el mismo `ReferenceError`; con el arranque vivo se carga MP3/WAV desde el editor sin proyecto alguno, la pista se ve y se reproduce, el arrastrar-y-soltar ya no se lleva a Música, y la pista sigue ahí al salir y volver. **(5) Retirar una pista de Música** (defecto preexistente, reproducido también en producción v13.6.1): el cuadro obligaba a descargar una copia antes de dejar retirar; ahora hace una sola pregunta con tres salidas —«Sí» guarda la copia y retira, y si la copia falla la pista SE QUEDA; «No» retira sin copia adicional y no toca el archivo original del usuario; «Cancelar» no hace nada— con 8 claves nuevas en es/ca/gl/eu. **(6) Manual interactivo:** los catorce apartados empezaban con sus fichas ocultas (hacía falta pulsar «Ver sección» uno por uno, así que solo se veían títulos y enlaces) y el panel de detalle leía `c.f[k]`, que no existe, así que se abría con las etiquetas y los valores vacíos; ahora las fichas se ven al abrir (y al saltar desde el índice o el buscador) y el panel lee el campo del idioma activo con respaldo en español. Los cuatro PDF no se han tocado. **(7) El rediseño no se apreciaba:** los tokens existían pero apenas estaban integrados y la paleta oscura nueva era casi idéntica a la anterior (#12141a → #0d1120); ahora la firma «Neón sobre hielo» está aplicada y se ve: degradado violeta→cian como `--degradado-marca`/`--degradado-texto`/`--brillo-marca`, nombre de la marca en degradado con filete completo y halo en el icono, subrayado en degradado en la sección activa de la barra, filete luminoso en los botones principales, barra de 58 px bajo el título de sección, tick de 26 px en cada tarjeta y halo de ambiente en tema noche (contraste medido, el blanco de los botones sigue en AA). **(1) Lentitud del Mac:** no la causa SkateDS —el servidor de :8642 mide 0,0 % de CPU y 4,8 MB— sino el consumo del propio agente (OpenCode) y de la depuración usada en la misión (Chrome headless propio y una instancia de prueba olvidada en :8645, cerrada). Además, de paso: `js/motores/admin_datos.js` llamaba a `T(...)` once veces donde `T` era la temporada («2027»), no la función de traducción, y el panel de Administración se quedaba a medias con un TypeError; corregido. Pruebas nuevas en `verificar.py`: `editor_temas` (editor en claro y noche), `retirar_pista` (Sí/No/Cancelar y fallo de copia) y `manual_interactivo` (fichas visibles, etiquetas, buscador, cuatro idiomas y PDF intactos). Y una consecuencia honesta de arreglar el editor: `editor_responsive` pasa a 23/23 con un criterio que mide lo que dice —la página no crece más allá del contenido del editor—, porque el límite anterior (`ventana × 3`) se cumplía solo gracias a que el panel de MIDI estaba invisible (el arranque del editor moría); ahora el panel se ve, como en la versión de escritorio, y el editor mide lo que mide su contenido. verificar.py: 0 fallos (109 comprobaciones en verde, con las tres suites nuevas); 2439 claves usadas, 0 sin definir. Detalle completo en `docs/INCIDENCIAS-v15.1.1.md`

- **v15.0.1** (cambio de base (pestaña, botón o traducción nueva)) — Identidad visual propia de SkateDS, «Neón sobre hielo»: paleta nueva (tinta profunda #0d1120, violeta eléctrico, cian de movimiento, verde lima deportivo, coral y ámbar), escala tipográfica y de espaciado propias, radios, sombras y movimiento definidos como tokens (`replica/design/tokens.json`, verificado con contrast.py: 0 fallos de contraste AA en tema oscuro y claro). Los nombres antiguos de las variables CSS se conservan como alias de los roles nuevos, así que los componentes existentes heredan la identidad sin reescribirse. El Editor musical se ha vestido con la identidad propia (espacio de trabajo oscuro, onda con contraste, selección en violeta del sistema, transporte semántico verificado) y su altura la decide el CSS (`calc(100dvh - 20px)` en escritorio, `auto` en pantalla estrecha: la barra va arriba y antes el panel se salía de la pantalla). Internacionalización: 683 textos hardcodeados pasados por T(...) en los cuatro idiomas (es/ca/gl/eu), con ~1.100 claves nuevas en los cuatro diccionarios; editor musical, motores de montaje, cirugía, separación, ensayo, ajuste de duración, importador, IA, validación, similitud, tonalidad, taxonomía, adaptación, regulación, audio en nube, administración de datos, métodos de acceso, PLP y SMTP. La auditoría i18n del proyecto se ha corregido para no dar falsos positivos (selectores CSS, clases, claves de dato, mensajes de consola, reservas de T(…) partidas en varias líneas y ayudantes tipo txt()) y para reconocer el patrón {t,k} del menú del editor. Manual de usuario con la identidad nueva, buscador que indexa los cuatro idiomas (usa `data-busqueda`) y portada que ya no miente: 14 secciones, 489 fichas, traducidas. Los 4 PDF del manual se generan de verdad con Chrome sobre el HTML interactivo (antes eran las 13 capturas, las mismas en los cuatro idiomas): 257 páginas por idioma, texto seleccionable y cada uno en su idioma. Pruebas nuevas enchufadas a verificar.py: admin_i18n (cambio de idioma en vivo del panel), editor_responsive (5 viewports), manual_pdf (texto y idioma de cada PDF). verificar.py: 0 fallos; 2435 claves usadas, 0 sin definir
## 2026-11-06

- **v14.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — La pestaña de Administración ya está traducida entera a los cuatro idiomas (es/ca/gl/eu): los 93 textos que `pintarAdmin()` escribía en español fijo pasan por `T()` con clave nueva en los cuatro diccionarios (0 claves sin definir). También se traduce el panel de «Métodos de acceso» de la cuenta y el banner de activación Pro, y el panel se repinta al cambiar de idioma en vivo (antes solo lo hacía el bloque de IA en tiempo real). En el manual de usuario, el buscador encuentra en los cuatro idiomas (usa `data-busqueda`, que ya llevaba las cuatro traducciones; antes reconstruía el texto solo desde el campo en español) y la portada y la nota de alcance dicen la verdad: 14 secciones y 489 controles, traducidos. El Editor musical deja de cortarse en el teléfono: la altura la decide el CSS (`calc(100dvh - 20px)` en pantalla ancha, `auto` en la estrecha, porque la barra va arriba y con `100vh` el panel se salía de la pantalla). Y los cuatro PDF del manual se generan de verdad con Chrome desde el HTML interactivo: tienen texto seleccionable y cada uno en su idioma (antes eran las 13 capturas de pantalla, las mismas en los cuatro)
## 2026-11-05

- **v14.1.1** (cambio de base (pestaña, botón o traducción nueva)) — Manual de usuario integrado en la app: botón «Manual» en la barra que abre el manual interactivo (14 secciones, 481 marcadores, 489 fichas, buscador) en otra pestaña, arrancando en el idioma de la app; más los 4 PDF por idioma y las 13 capturas, servidos desde /manual y /capturas sin modificar el paquete original
## 2026-11-04

- **v13.6.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — El vídeo de YouTube decide mirando los formatos reales de la página antes de descargar: si no hay flujo combinado ni ffmpeg para unir, lo dice con el motivo en vez de enseñar «no se ha podido sacar ningún audio»; y cuando yt-dlp falla, el trabajo guarda el detalle (selector, extractor y formatos)
## 2026-11-03

- **v13.5.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — El vídeo de YouTube ya no depende de FFmpeg para funcionar: si no está, pide un flujo que lleva imagen y sonido juntos; y los mensajes de error del importador dejan de mostrar las llaves en crudo ({e}) porque T() acepta también el orden (clave, reserva, variables)
- **v13.4.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Cierre de la integración del motor: subir.sh incluye motor/ y deja de subir las copias de seguridad, la copia ya no puede quedar a medias si se corta, el importador rechaza un host admitido que resuelva a la red interna, y el arranque dice en el registro si el motor está
- **v13.3.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Motor de importación preparado junto al código: la puerta de yt-dlp ya mira el módulo que de verdad se usa (no un ejecutable que no está), los temporales huérfanos en disco se barren al arrancar y herramientas/preparar_motor_ytdlp.py deja el motor listo y comprobado sin bajar nada de Internet
## 2026-11-02

- **v13.2.2** (cambio pequeño (texto, nombre, traducción suelta)) — Cancelar una importación en marcha deja el trabajo en «cancelado» con su mensaje, no en error, y la espera del cliente sale con ese estado
- **v13.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — El cuadro propio de diálogo reacciona al cancelar (alCancelar): al cancelar la separación ya no se queda el cerrojo puesto y se puede volver a separar sin recargar
- **v13.1.1** (cambio de base (pestaña, botón o traducción nueva)) — Importador de URL: metadatos antes de descargar, límites reales durante la descarga, cancelación segura y segunda entrada en Música
- **v12.7.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Tanda final de la revisión de diálogos: casos 2, 6, 7 y 8 cerrados, y los restos de 16-25 y 43-50 completados. Caso 8: compartir usa cuadro propio con los cuatro puntos y los dos botones claros; es el diálogo de privacidad más importante de la app. Caso 2: la importación de duplicado ya no añade por defecto, dice en qué tema está la canción y ofrece «Añadir igualmente». Caso 6: exportar mezcla saturada muestra el pique exacto y ofrece normalizar. Caso 7: separar voz en cuadro con el texto entero y casilla «no volver a preguntar», porque la descarga del modelo es de una sola vez. Los cuatro conservan un respaldo nativo sólo para cuando el cuadro no esté disponible. Revisión final de los 52 casos aprobados: 60 sitios convertidos y 12 diálogos nativos que quedan, todos aprobados como «se queda» (planned, prompts de volumen, mp3 sin LAME, JSON inválido) o respaldos internos de confirmarAdmin/confirmar. Recuento total 68 -> 12. 11 suites en verde, i18n sin claves sin definir, sin cambios accidentales fuera de js/
- **v12.6.2** (cambio pequeño (texto, nombre, traducción suelta)) — Caso 10: desvincular un método de acceso usa ahora el cuadro propio MDS.confirmar() en lugar de la ventana del navegador; se ve el texto entero, avisa de las consecuencias de quedarse sin contraseña y se cancela con Escape. Cuadro genérico reutilizable, también listo para el caso 8. Recuento de diálogos 39 -> 38. Toda la regresión de autenticación en verde e i18n sin claves sin definir en los cuatro idiomas
- **v12.6.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Tercera y cuarta tanda de la revisión de diálogos. Caso 11: fuera la confirmación de cerrar sesión, que no perdía nada y solo estorbaba. Casos 12 a 15: los cuatro avisos de Administración que se escapaban a window.confirm usan ya confirmarAdmin(), el cuadro propio de la zona. Caso 5: fuera la confirmación al quitar un fragmento; la app lo dice. Desviación honesta y documentada: la decisión aprobada daba por hecho que la Composición tenía deshacer y no lo tiene, así que el mensaje ofrece volver a añadir el fragmento en lugar de prometer un Deshacer inexistente. Casos 16 a 25: nuevo helper MDS.haceFalta() que explica la precondición en el sitio donde se iba a pinchar, en vez de dejar pinchar y saltar después con una ventana del navegador; aplicado a los cinco avisos de «crea primero un proyecto» y «para utilizar Música». Recuento de diálogos 50 -> 39. Incidencia grave resuelta: un script corrompió los cuatro diccionarios de idioma; detectada con node --check, reparada comprobando que no se perdió ninguna clave y con copias nuevas tras la reparación. i18n sin claves sin definir en es/ca/gl/eu
## 2026-11-01

- **v12.5.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Segunda tanda de la revisión de diálogos: los casos de borrado con copia de seguridad real (1, 3, 4 y 9). Nuevo cuadro MDS.confirmarBorrado() en js/app.js que descarga de verdad el fichero antes de permitir borrar —proyecto en JSON, audio del tema desde IndexedDB— y bloquea el borrado hasta que la copia esté hecha; si la descarga falla se puede reintentar y sigue bloqueado. Un clic fuera no cierra el cuadro. En el caso 3 lista los fragmentos de la composición que se quedaban colgando y los retira al aceptar. Aplicado en los cuatro sitios: Mis músicas, tema usado, tema sin usar y borrar proyecto. Nuevas suites borrado_copia (15 pruebas) y aviso_pantalla (9), ambas registradas en verificar.py; las dos detectaron defectos reales durante su escritura, corregidos. Recuento de diálogos 55 -> 50. i18n sin claves sin definir
- **v12.4.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Primera tanda de la revisión de diálogos del navegador, con las 52 decisiones validadas por el usuario (docs/DIALOGOS-DECISIONES.md). Nuevo módulo MDS.aviso() en js/app.js: cuadro de avisos reutilizable que usa el buzón propio de cada pantalla cuando existe (editor-avisos, biblioteca-avisos, multiplay-aviso, lista-proyectos-aviso) y crea uno junto al control si no hay; restaura el contenido anterior de un buzón prestado y no apila mensajes. Migrados 13 sitios: fallos de guardado y sesiones de Multipista y de compartir proyecto al buzón (antes tapaban la pantalla y no se podía copiar el texto); retirados los avisos redundantes de «sesión guardada», «sesión recuperada», «proyecto compartido», «no está compartido» y «proyecto guardado», que ya se ven en la lista o en la ficha; «no compartido» ahora explica cómo compartir. Recuento de diálogos: 68 -> 55. Nueva suite herramientas/aviso_pantalla_prueba.js (9 pruebas), que detectó un defecto real del módulo: pisaba el contenido del buzón prestado. Pendiente de implementar de la tanda aprobada: los casos 1-5, 9, 16-25 y 12-15, con las copias de seguridad previas al borrado
- **v12.3.3** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido un defecto que impedia completar el acceso con Google: el canje del codigo y la descarga de las JWKS llamaban a urllib.request.urlopen SIN contexto TLS, y el Python de este Mac no encuentra el certificado raiz, asi que el canje fallaba con CERTIFICATE_VERIFY_FAILED. Las pruebas no lo veian porque usan un proveedor simulado que no pasa por la red. Ahora esas dos llamadas usan el contexto verificado del proyecto (_SSL, certifi). Aprovechando la misma causa, se corrigieron otras 8 llamadas salientes identicas (Groq/IA, fuentes, importador) que fallaban por el mismo motivo en este equipo. Prueba: oidc_proveedores 78/78, con 5 comprobaciones nuevas que verifican que las llamadas de red llevan el contexto verificado y que este exige certificado
- **v12.3.2** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido un defecto encontrado al probar el panel en navegador: la sección «Acceso con Google, Apple y Microsoft» se había añadido como HTML estático en index.html, pero el panel de Administración lo genera JavaScript (adminBloque()), así que la sección se borraba al pintar y no aparecía nunca. Movida al generador, donde están las demás. Comprobado en navegador real contra un servidor aislado: la sección aparece con los tres proveedores, muestra para cada uno su estado, la URL de retorno que hay que registrar y los campos de Client ID y secreto; al guardar, el proveedor queda operativo, el secreto se guarda en oidc.json con 0600 y no se muestra en pantalla. Añadida la suite admin_config (21 pruebas), ya registrada en verificar.py
- **v12.3.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Google OAuth integrado de verdad. Credenciales guardadas en oidc.json (0600, en NUNCA_SERVIR y excluido de Git). Encontrado y corregido un defecto que bloqueaba por completo la integración: config_guardar() descartaba en silencio cualquier clave que no estuviera en CONFIG_POR_DEFECTO, y url_base no estaba, así que no había forma de cambiar la URL pública ni por tanto la callback de Google. Añadida url_base a la configuración por defecto y a la lista de claves que acepta el panel de Administración, junto a los cinco ajustes free_codigo_* que también se anunciaban como configurables y no lo eran; validación de formato de URL y numérica. Probado contra Google real: el flujo arranca correctamente y Google responde redirect_uri_mismatch porque la URI de retorno todavía no está autorizada en la consola; el client_id es válido. Faltan 9 pruebas de que el secreto no se filtra por ningún camino. Regresión: 334 pruebas de autenticación en verde
- **v12.2.2** (cambio pequeño (texto, nombre, traducción suelta)) — Endurecimiento previo a la integración de Google: .gitignore estaba VACÍO, así que oidc.json (que guarda el Client Secret), recuperaciones.json, smtp.json, usuarios.json y el resto de datos de la instalación quedaban sin proteger y podrían colarse en el repositorio. Creado .gitignore con todos ellos, conservando visible todo el código fuente. Añadidas 9 pruebas que verifican que el secreto no se filtra por ningún camino (estado público, estado de administración, URL de autorización) y que sólo se manda al proveedor en el canje; y que el redirect_uri sale de url_base. Sistema de versionado del proyecto
- **v12.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Fase correctiva de autenticación y OIDC. B.1 (grave): la vinculación de un proveedor externo quedaba atada sólo al id de cuenta guardado en el state, no a la sesión que la empezó; si en medio se cerraba sesión y se entraba con otra cuenta, la identidad externa se vinculaba a la cuenta original. Ahora el callback comprueba que sigue existiendo la misma sesión (mismo token de cookie), que no ha caducado, que pertenece a la cuenta esperada y que ésta no está bloqueada; si algo falla no se vincula nada. El inicio de sesión con proveedor sigue sin exigir sesión previa. B.2: la pantalla anunciaba «6 cifras» escrito a mano aunque free_codigo_largo es configurable entre 4 y 10; ahora lee el valor efectivo. B.3: los códigos caducados y no usados se quedaban para siempre; ahora se purgan al guardar, conservando los que aún tienen envíos de la última hora para no reiniciar el límite, y sin borrar registros malformados. B.4 (correos duplicados) queda documentado como riesgo latente sin tocar datos reales. Pruebas: oidc 50→64, free_7d 83→99, recuperacion 28→41; todas fallan con el código anterior
- **v12.1.1** (cambio de base (pestaña, botón o traducción nueva)) — Añadido el acceso con Google, Apple y Microsoft por OAuth/OIDC real: state, nonce y PKCE S256, canje del código en el servidor y validación de verdad del id_token (firma RS256, emisor, audiencia, caducidad y nonce). La firma se comprueba con la biblioteca estándar de Python a propósito: ni cryptography ni PyJWT están en la imagen de la Raspberry, y añadir una dependencia rompería el despliegue. Los tres proveedores arrancan desactivados y sin Client ID no se ofrece el botón; el acceso tradicional y el Free siguen intactos. La vinculación se hace por la identidad estable del proveedor (sub), nunca por el correo, y no se puede dejar una cuenta sin método de acceso: se corrigió que tener un correo contaba como método válido, lo que permitía dejar una cuenta sin forma de entrar. Nueva sección en Administración para activar cada proveedor y panel de métodos de acceso con desvinculación. Pruebas: oidc_proveedores 50/50, con un proveedor que firma id_tokens de verdad
- **v11.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Añadida la recuperación de contraseña por código de correo (no existía en ninguna forma): pantalla de «¿Has olvidado tu contraseña?», código de un solo uso guardado hasheado con PBKDF2, caducidad de 30 minutos, 5 intentos, límite de envíos por hora, cierre de las sesiones vivas al cambiarla y respuesta idéntica exista o no el correo. Las cuentas creadas por correo ya aparecen en Administración y se pueden gestionar ahí: se ven correo, identificador, tipo, estado, fechas de prueba, métodos de acceso y último acceso; el administrador puede pasar Free a Pro o bloquear la cuenta, el cambio se aplica en el registro y revoca las sesiones para que no quede el rol antiguo. No se pueden borrar cuentas por correo, sólo bloquear. Pruebas: recuperacion 28/28 nuevas y free_7d 65 → 83
- **v11.1.1** (cambio de base (pestaña, botón o traducción nueva)) — El acceso Free pasa a ser por código de un solo uso que se teclea en la pantalla. Antes el correo enviaba un enlace con un token dentro y la pantalla, además de ofrecer pegar el token, lo detectaba en la URL y entraba sola: el correo prometía pegar un token y la app aceptaba un enlace. Ahora el código llega en el correo, se guarda hasheado (PBKDF2) indexado por cuenta, caduca a los 15 minutos, se consume al usarlo, cuenta 5 intentos y limita los envíos por hora; la verificación responde igual falte el correo o esté mal el código, para no permitir enumerar direcciones. El flujo por enlace desaparece del frontend y del backend. Pruebas: free_7d 45→65 y smtp_simulado 12→15, que además comprueban que el correo contiene el código y ningún enlace
## 2026-10-31

- **Despliegue v10.3.5 en producción** (23:24 UTC) — servicio `local_mds`, de 10.3.4 a
  10.3.5, por el procedimiento habitual (copiar código a
  `/share/musicdetectstudio/app` y reiniciar). Backups previo y posterior
  verificados; datos de usuario comparados antes y después, idénticos.
  Copia hecha por SSH con la clave del host en lugar de Samba porque
  `MDS_SMB_CLAVE` no estaba disponible; se copió exactamente el mismo conjunto
  de rutas que `despliegue-pi/subir.sh`. No se subió la versión a mano (ya era
  la correcta) y no se reconstruyó la imagen.
- **Defecto encontrado durante el despliegue, NO corregido ni incluido**:
  `_leer_reglamentos_js()` (`servidor.py`) sólo captura `OSError` al leer los
  `.js` de reglamentos; un fichero con un byte no UTF-8 suelta
  `UnicodeDecodeError` (es `ValueError`, no `OSError`) y tumba
  `POST /api/admin/reglamentos`. Ocurrió una vez en producción tras un
  guardado de normativa, probablemente al leer un fichero a medio escribir.
  Reproducido en local con el mismo error (byte 0xa3). Es anterior a 10.3.5 y
  ajeno a este despliegue: no se ha tocado, queda pendiente de autorización.
- **v10.3.5** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido el aviso de prueba gratuita de 7 días: se mostraba también en cuentas Pro y Admin, porque el servidor respondía por defecto con la prueba activa y sólo la sustituía cuando el rol era Free. Y la fecha de finalización salía vacía («Tu prueba finalizará el .») porque ese estado no incluía la caducidad. Ahora Pro y Admin no reciben ningún dato de prueba, todo Free recibe la caducidad calculada por el servidor, y el cliente vuelve a comprobar el rol antes de mostrar el aviso
- **v10.3.4** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido un fallo bloqueante encontrado en la validación previa al despliegue: subir, listar o descargar el audio de un proyecto se caía siempre en el servidor real (NameError en do_POST, que usaba la sesión sin haberla pedido). Pasaba desapercibido porque las pruebas llamaban a los métodos internos y no al enrutado HTTP. Añadidos 6 comprobaciones que pasan por do_POST
- **v10.3.3** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido que «Borrar copia» dejaba el audio en el servidor: al borrar la copia de un proyecto, su JSON se iba pero sus binarios se quedaban ocupando disco y ya no se podían borrar, porque la API de audio exige que el proyecto siga existiendo. Ahora el borrado de la copia arrastra su audio. Añadidas 11 pruebas que lo demuestran
- **v10.3.2** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido el aviso de consentimiento de la copia en el servidor: seguía diciendo que el audio no viaja, que era cierto antes de 10.3.1 pero es falso desde que la copia sube el binario; ahora explica que el audio viaja con la copia (máx. 64 MB por tema) y se descarga al traerla a otro equipo. Añadida comprobación que impide que vuelva a decirse
- **v10.3.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Recuperación real de proyectos con audio entre dispositivos: API de audio asociada a cuenta y proyecto, verificación por SHA-256, tamaño y formato; sube los audios al guardar la copia del servidor y los baja al traerla sin sobrescribir archivos locales válidos; nuevas pruebas de propiedad, integridad, recuperación entre dispositivos simulados y batería de sesiones simultáneas con aislamiento entre cuentas (dos Free, una Pro y una Admin)
- **v10.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Free de 7 días: acceso por token de un solo uso en lugar de usuario_id; recuperación entre dispositivos con reverificación por correo; sesión y proyectos vinculados a la identidad Free; pruebas de propiedad entre cuentas y SMTP simulado sin filtrar credenciales
- **v10.1.1** (cambio de base (pestaña, botón o traducción nueva)) — SkateDS Free de 7 días identificado por correo: registro central en servidor, verificación por token, dispositivo aleatorio persistente e IP mínima para evitar pruebas repetidas; aviso obligatorio con días y caducidad exacta; entrada Free sin cuenta verificada denegada; lógica de recuperación conectada a la sesión Free. Separación: merge de no-retorno corregido en canciones largas y crossfade adaptativo equal-power/lineal según correlación, con pruebas reales de duración, recursos, cancelación y memoria
## 2026-10-30

- **v9.17.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Separación: crossfade equal-power real, instrumental entregado con k para que Voz+Instrumental reconstruya la mezcla con suma bruta, verificación por tamaño y SHA-256 publicado del modelo ONNX, liberación de memoria del modelo al terminar y diagnóstico visible de cola, no finitos y clipping. IA: FreeLLMAPI/OpenCode ya registrados en cliente, resultados parciales conservados sin presentarlos como completos, failover explícito sin repetir proveedor caído, segunda tanda para fuentes fijas, cortacircuitos operativos persistidos sin credenciales y latencia real medida. Seguridad: /api/admin/backup comprueba administrador en sus tres caminos. Móvil: Reglamento y Editor musical con scroll/corte acotado en 380 y 768 px
- **v9.16.2** (cambio pequeño (texto, nombre, traducción suelta)) — IA: proveedor explícito ya no devuelve 502 a la primera; si Groq o Vireonix fallan se prueba la cadena configurada y la respuesta indica la ruta real
- **v9.16.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Separación: el instrumental se entrega en la escala real de la mezcla y la cancelación también funciona en bloques cortos y antes del ensamblado final; Música reincorpora a la lista los resultados reutilizados desde «Mis músicas»; IA: FreeLLMAPI y OpenCode quedan registrados en el cliente y el orquestador hace una segunda tanda con fuentes fijas si los primeros intentos se agotan en OpenCode
- **v9.15.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Música/Biblioteca/Multipista: «Descargar el archivo original» usa el id del tema y no la posición; Biblioteca -> Multipista marca temaId, revierte la pista si el clip falla y autoguarda; la importación por URL sólo acepta duplicado si el audio sigue guardado
## 2026-10-29

- **v9.14.9** (cambio pequeño (texto, nombre, traducción suelta)) — **Monitor de IA**: el panel ya no pinta «Error de conexión» sobre una comprobación correcta —la causa «catálogo del router; sin prueba de generación» contenía la palabra «router» y el clasificador la trataba como fallo de red—; el catálogo validado de FreeLLMAPI se muestra como «En pruebas» sin afirmar que la generación esté probada. Además, un catálogo correcto retira el marcador «fuente::» caído del último fallo (fantasma con la URL antigua `127.0.0.1:3001` persistido desde el 27/10); si la fuente vuelve a fallar se recrea solo. Pruebas: `ia_tiempo_prueba` 43→**46/46** y `panel_funcional_prueba` 15→**16/16**
- **v9.14.8** (cambio pequeño (texto, nombre, traducción suelta)) — Integración de FreeLLMAPI como app independiente (local_freellmapi): la allowlist de IA acepta el nombre interno local-freellmapi (solo red de contenedores, puerto sin publicar) y el catálogo del router se deriva de la URL de generación, para que el monitor declare el router operativo en vez de «no disponible» cuando responde. Sin cambios para Groq, Vireonix, Stability ni OpenCode
## 2026-10-28

- **v9.14.7** (cambio pequeño (texto, nombre, traducción suelta)) — **Música**: hace falta un proyecto abierto para usar la pestaña. Antes se podía importar sin proyecto y la canción se quedaba solo en «Mis músicas»: en la pestaña Música no aparecía nada, y al reintentar saltaba el aviso de duplicado. Ahora se avisa con el mensaje exacto y se lleva a la pestaña Proyecto. Además, si el equipo tiene proyectos guardados pero la restauración automática todavía no ha terminado (se hace en segundo plano al arrancar), se abre el último antes de importar, para no obligar a nadie a reintentar. Nota honesta junto al selector: los navegadores no dejan fijar ni leer la carpeta (iOS/Safari sobre todo) y lo ya importado se vuelve a añadir desde Biblioteca → «Mis músicas». Pruebas: `musica_sin_proyecto_prueba` (nueva) 13/13, E2E real 9/9 y nota traducida 4/4
- **v9.14.6** (cambio pequeño (texto, nombre, traducción suelta)) — **Migración de dominio**: el correo de claves Pro enlaza ya el dominio nuevo `skateds.duckdns.org` y mantiene el antiguo `musicds.duckdns.org` como alias permanente. Lo grande de esta ronda fue el certificado TLS: el add-on DuckDNS solo cubría `musicds`, `ruizalonso` y `libraryds`, así que `skateds` daba aviso de certificado y el icono no aparecía al añadir la web a la pantalla de inicio del iPhone (iOS valida el certificado al descargar el icono). Añadido `skateds` al add-on DuckDNS, que ya emite certificado con los cuatro nombres y se ha comprobado **sin `-k`**: 200 y verificación válida en ambos dominios, con recursos idénticos. Documentado en `docs/INSTALACION.md` y en el `server_name` de la plantilla `despliegue-pi/nginx/mds.conf`
- **v9.14.5** (cambio pequeño (texto, nombre, traducción suelta)) — **Música**: el botón «Separar voz e instrumentos» de cada canción ya no se sale de su tarjeta ni queda tapado por la tarjeta de la columna siguiente. La causa era el nombre del archivo como texto suelto compitiendo por el ancho con los botones: con nombres largos el botón sobresalía 11–30 px, invadía la columna «B — Describir una idea» y al retirar el cursor la tarjeta vecina lo tapaba. Ahora el nombre, la duración y el estado tienen su propio bloque flexible que puede encogerse y partirse, y los botones conservan su tamaño natural en una sola línea. Medido en navegador: sobresale 0 px en los tres casos, sin solapamiento entre botones, con foco por teclado visible y sin desbordamiento horizontal ni en ancho estrecho. Cambios: `js/app.js` (marcado) y `css/estilo.css` (reglas acotadas a `#lista-temas`)
- **v9.14.4** (cambio pequeño (texto, nombre, traducción suelta)) — **Validación**: la explicación tardía de una validación ya no pisa la de la última. Si se vuelve a validar mientras la IA está pensando, la respuesta de la primera escribía encima de la segunda y la pantalla enseñaba la explicación de un resultado ya sustituido; ahora solo escribe si la validación que se explica sigue siendo la que está en pantalla. Comprobado además que cada validación hace **una** sola petición de explicación y que el plazo de 20 s no dispara ninguna nueva. Pruebas: `ia_explicacion_prueba` 14 → **18/18**
- **v9.14.3** (cambio pequeño (texto, nombre, traducción suelta)) — Validacion: la explicacion de IA ya no se queda en Explicando... para siempre si el servicio no responde (la peticion no tiene plazo) y el camino tiene recuperacion propia, asi que un fallo dentro del then no deja una promesa rechazada sin controlar; mensaje nuevo traducido a es/ca/gl/eu
- **v9.14.2** (cambio pequeño (texto, nombre, traducción suelta)) — **Resultado**: la pestaña se repinta al entrar, como sus hermanas. Antes se quedaba con lo que dejara la última vez que alguien la pintó: con el proyecto lleno mostraba «Temas: 0 · fragmentos: 0 · duración: —» y «Validación: sin ejecutar» después de haber validado, que es un resultado obsoleto presentado como el de ahora. **Timeline**: la curva de energía descarta los puntos que no son número en lugar de construir el `path` con «NaN» (la curva no se dibujaba y la consola se llenaba de errores). **Proyecto**: corregido el nombre de la función que reafirma los desplegables al abrir un proyecto (se invocaba `reafirmar` y la función era `reaffirmar`: `ReferenceError` en consola y desplegables que podían quedarse vacíos). Pruebas: `resultado_validacion_prueba` (nueva) 13/13; E2E real de Resultado+Validación 17/17; verificador general sin fallos
- **v9.14.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **Coreografía**: el formulario ya no aceptaba duraciones negativas (dejaban un elemento que acaba antes de empezar, dibujado como barra invertida en la línea temporal y descuadrando las propuestas que se anclan a la música), y el zoom y las cuatro capas del timeline responden al momento en lugar de solo al repintar. **Mapa de energía**: los seis campos de filtro se leen y se aplican de verdad —antes nadie los trasladaba al estado y el mapa enseñaba siempre todas las pieza(s)—, un campo vacío vuelve al valor por defecto y un mínimo mayor que el máximo deja el mapa vacío en lugar de darlo todo por bueno; las cuatro capas y el deslizador de zoom también responden al momento. Pruebas: `coreografia_mapa_prueba` (nueva) 33/33; E2E real de Coreografía 14/18 + propuestas verificadas, y de Mapa de energía 13/13
- **v9.13.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **Persistencia corregida (D1/D2/D3)**: `guardar()` ya no informa éxito si no cupo la copia propia del proyecto (con la cuota a medias el proyecto se guardaba «bien» y desaparecía de «Abrir…» al recargar; ahora devuelve false, el índice y el puntero de último abierto vuelven a como estaban y el estado anterior sigue recuperable); con el índice corrupto se **reconstruye desde las claves propias** que existen de verdad en lugar de reducir la lista a un proyecto (las claves ilegibles quedan registradas con su motivo); si el servicio de roles no responde, la app ya no arranca vacía: recupera el proyecto con el último usuario conocido, sin conceder ningún permiso. **Reglamento**: la caja de novedades ya no dice «todos actualizados» cuando no se pudo comprobar ninguna fuente —que es lo que la propia ayuda de la sección promete— y también avisa cuando la consulta es parcial; añadida la clave `reglamento.todosActualizados`, que faltaba en los cuatro idiomas y se veía como clave cruda. Pruebas: `persistencia_prueba` 76/76, `reglamento_honestidad_prueba` (nueva) 20/20
## 2026-10-27

- **v9.12.8** (cambio pequeño (texto, nombre, traducción suelta)) — Multipista: cargar dos veces la misma canción desde «ー De la biblioteca» ya no duplica la pista (la pista creada guarda la identidad estable del tema, `temaId`, y esa identidad viaja al guardar y se recupera al abrir la sesión, así que el arreglo sigue en pie tras recargar); añadir las fuentes de una separación es transaccional (si falla la creación del clip se retira SOLO la pista de esa operación, nunca las anteriores) y los mensajes dicen cuántas pistas entraron de verdad, sin anunciar un éxito si no entró ninguna y nombrando las fuentes que fallaron; dos separaciones deliberadas con el mismo nombre y la misma duración siguen conservándose todas (no se deduplica por duración); `anyadirPista` deja escritos `silencio`, `solo` y `pan`; mensajes traducidos a es/ca/gl/eu; nueva prueba persistente `herramientas/multipista_biblioteca_prueba.js` (67/67)
- **v9.12.7** (cambio pequeño (texto, nombre, traducción suelta)) — Multipista: la etiqueta de volumen ya no muestra el marcador «{db} dB» (el data-i18n sobrescribía el valor dinámico) y «Abrir» recupera la sesión guardada aunque la pestaña haya creado antes una sesión vacía con el mismo título; sube ?v= y la caché del service worker a 9.12.7 para invalidar en los clientes el código con estos dos arreglos
- **v9.12.6** (cambio pequeño (texto, nombre, traducción suelta)) — Música: aviso de posible duplicado al importar un archivo que ya está en el proyecto o en «Mis músicas» (se pregunta antes de guardar, cancelar no crea entrada ni blob, misma detección desde el botón de Biblioteca); aviso por nombre y tamaño, y por nombre y duración cuando el tamaño no está guardado; traducido a es/ca/gl/eu
## 2026-10-26

- **v9.12.5** (cambio pequeño (texto, nombre, traducción suelta)) — Admin IA: boton general de prueba de generacion minima con alcance y lote confirmado en serie (tope 12), catalogo dinamico real de OpenCode via su cliente, ultimo catalogo conocido de FreeLLMAPI/OpenCode marcado desactualizado, causas clasificadas (credenciales/conexion/cuota/modelo) y panel repintado al cambiar de idioma sin perder seleccion
- **v9.12.4** (cambio pequeño (texto, nombre, traducción suelta)) — Interpolacion definitiva de fechas en el panel IA en tiempo real: la llamada de ultima comprobacion seguia con la reserva en 2a posicion y pintaba {f} literal
- **v9.12.3** (cambio pequeño (texto, nombre, traducción suelta)) — Admin IA en tiempo real: corregida la prueba de generacion (self duplicado que la rompia), fechas {f} sin interpolar, capacidad real de cada modelo de Groq (chat/transcripcion/voz/moderacion, boton solo en texto), ultima generacion conocida desde el registro y selector de IA alimentado por el estado verificado
- **v9.12.2** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido: el estado de IA en tiempo real no despachaba su ruta GET (solo estaba en la tabla POST) y el admin recibia 404; anadida auto-comprobacion gratuita en la primera apertura
- **v9.12.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Admin: menu IA en tiempo real con estado verificado de cada modelo (4 estados con color y texto, fechas reales de incorporacion/funcionamiento/caida, historial persistente, comprobaciones gratuitas automaticas y prueba minima de generacion solo a peticion); catalogo dinamico de FreeLLMAPI; correccion de la confusion credencial presente/proveedor operativo
- **v9.11.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Compositor: interpretacion de la descripcion con IA de texto via /api/ia (solo admin, respaldo automatico al parser local) y generador de audio por IA externa preparado e inerte hasta haber clave; arregladas las claves i18n que se veian en crudo y el orden de la pestana bajo Editor musical
## 2026-10-25

- **v9.10.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Compositor musical: nuevo modulo para crear musica desde una descripcion (interpretacion local determinista, composicion algoritmica por secciones, audio sintetizado con osciladores, exportacion WAV y MIDI, envio al Editor musical, a Multipista y a Mis musicas)
- **v9.9.18** (cambio pequeño (texto, nombre, traducción suelta)) — Separacion: la voz ya no arrastra musica (residuo a escala real); repetir la separacion no reinicia; las fuentes entran en Musica; M y S funcionan en Multipista; boton X para retirar pistas
## 2026-10-24

- **v9.9.17** (cambio pequeño (texto, nombre, traducción suelta)) — Bateria sintetizada local para el canal 10 (el banco no trae percusion)
- **v9.9.16** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI: boton Pistas en el panel, fila de composicion sin botones, error claro al transcribir un .mid
- **v9.9.15** (cambio pequeño (texto, nombre, traducción suelta)) — Orden final del editor: estado bajo composicion, MIDI al final, Transcribir tras MusicXML
- **v9.9.14** (cambio pequeño (texto, nombre, traducción suelta)) — Contenido del panel MIDI integrado en el contenedor del editor, sin caja propia
## 2026-10-23

- **v9.9.13** (cambio pequeño (texto, nombre, traducción suelta)) — Caja MIDI del editor reubicada bajo el contenedor de composicion via JS
- **v9.9.12** (cambio pequeño (texto, nombre, traducción suelta)) — Marca visible en la barra lateral: SkateDS
- **v9.9.11** (cambio pequeño (texto, nombre, traducción suelta)) — Eliminado bloque MIDI duplicado que se pintaba en todas las pestañas
- **v9.9.10** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI de nuevo al final de la seccion, fuera del panel scrollable
- **v9.9.9** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI fuera del panel scrollable, al final de la pagina
- **v9.9.8** (cambio pequeño (texto, nombre, traducción suelta)) — Spacer flex para empujar MIDI al fondo del panel
- **v9.9.7** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI al fondo del panel con margin-top:auto
- **v9.9.6** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI movido dentro del contenedor scrollable (al final, después de BPM/Compás)
- **v9.9.5** (cambio pequeño (texto, nombre, traducción suelta)) — Separación visual de las cajas MIDI para que queden al final
- **v9.9.4** (cambio pequeño (texto, nombre, traducción suelta)) — Corregido div extra que descuadraba el contenido de las pestañas
- **v9.9.3** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI en Música movido al final de la página (después de Propuesta)
- **v9.9.2** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI en Música movido debajo de Exportar el montaje; nota DIRECCION_INCOMPATIBLE traducida
- **v9.9.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — aviso de fuentes: el audio se trae al analizar, sin descarga previa; análisis de referencias por las tres vías
- **v9.8.2** (cambio pequeño (texto, nombre, traducción suelta)) — Paneles MIDI en el idioma elegido: init de idioma antes del montaje de los paneles (antes se pintaban en español con el resto en otro idioma) y rePintar al cambiar idioma (reconstruye los rótulos conservando la secuencia cargada)
- **v9.8.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — MIDI: el botón Transcribir audio → MIDI usa el audio del editor o abre el selector de archivo (antes no podía empezar: el input estaba oculto y nada lo abría); créditos de sonidos traducibles (midi.creditoSonidos en 4 idiomas); un solo ♪ en el botón; claves transcripcion sin duplicar (euskera normalizado a pistan)
- **v9.7.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Biblioteca: Mis músicas muestra el archivo al momento al añadir (la duración llega después con tope de 4s) y cada música tiene su X para quitarla (borra registro y audio; si está en el proyecto, las mismas preguntas que en Música); i18n: Cercar talls (ca), federación autonómica correcta en 4 idiomas y sin menciones a Raspberry (servidor en 4 idiomas)
- **v9.6.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — IA: cortacircuitos comunes para todas las fuentes (clasificacion auth/cuota/modelo/servidor/red, Retry-After, recuperacion automatica), FreeLLMAPI integrado como fuente del orquestador con token solo en servidor, endpoints de admin para salud de fuentes, comprobacion de credenciales a coste cero y sustitucion segura de la clave de Groq; panel admin con estado de fuentes e incidencias agrupadas; correccion del diagnostico Groq (el 403 era Cloudflare por User-Agent, la clave es valida)
- **v9.5.3** (cambio pequeño (texto, nombre, traducción suelta)) — Interfaz: la etiqueta de Idioma y Modo tiene ancho fijo (64px): los dos desplegables empiezan y miden lo mismo en los cuatro idiomas
- **v9.5.2** (cambio pequeño (texto, nombre, traducción suelta)) — Interfaz: los desplegables Idioma y Modo comparten ancho (90px) en la barra lateral; en movil a lo ancho igual que Idioma
- **v9.5.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Admin: Uso de IA y Errores recientes en desplegables con totales en el encabezado (llamadas/fallos, errores); borrado de errores uno a uno y global (solo admin, aciertos intactos, 19/19); Modo Auto/Noche/Día con el formato del desplegable de Idioma (antes ASPECTO)
## 2026-10-22

- **v9.4.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — IA: el selector de proveedor es solo del administrador (oculto desde el HTML para Pro/Free, se muestra con sesión admin); prueba de autorización del servicio (37/37) integrada en verificar
- **v9.3.3** (cambio pequeño (texto, nombre, traducción suelta)) — Transcripcion: cesion al bucle de eventos entre ventanas del motor (sin ella un backend CPU sincrono nunca ve la bandera de cancelacion); prueba Node con bandera por temporizador (23/23) y E2E de navegador verificado
- **v9.3.2** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI: cancelacion EN CALIENTE de la transcripcion (parche declarado en el motor: evaluateModel comprueba cancelada en cada ventana y aborta sin gastar CPU) y limpieza de la carga duplicada de midi-roll
- **v9.3.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Separación: reutiliza una sola instancia del motor (con reset de fuentes) y aviso honesto de aceleración GPU/CPU en el diálogo
- **v9.2.2** (cambio pequeño (texto, nombre, traducción suelta)) — Separacion: verificacion de integridad del modelo descargado (longitud exacta + cabecera ONNX canonica); si el navegador entrega trozos en desorden no se cachea y se limpia la entrada invalida, y la libreria repite la descarga por su camino fiable sin simular progreso
- **v9.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Separacion: al pedir separar se muestra la descarga real del modelo (bytes reales, porcentaje con Content-Length, barra indeterminada si no hay total), estado de cache (ya descargado / guardando / listado), cancelacion durante la descarga y progreso interno de cada bloque; si falla cache.put el modelo queda en memoria y se cede al motor por modelUrl (sin segunda descarga)
- **v9.1.10** (cambio pequeño (texto, nombre, traducción suelta)) — Interfaz: el panel del editor musical contiene su propio desborde (overflow-y:auto en #em-raiz); la pestaña ya no agranda el documento por fuera de #app y el menu lateral permanece visible
- **v9.1.9** (cambio pequeño (texto, nombre, traducción suelta)) — Interfaz: el menu lateral ya se sostiene al recorrer pestañas largas en Safari (position:-webkit-sticky + align-self:flex-start en #cintura, hijo de flex); sin cambios de logica ni de diseño
- **v9.1.8** (cambio pequeño (texto, nombre, traducción suelta)) — Separación: fin del bucle infinito que quedaba tras reconstruir un tramo degenerado (el reintento volvía a lanzarse sin fin); ahora tras la reconstrucción se escribe el bloque y se sigue con el siguiente
- **v9.1.7** (cambio pequeño (texto, nombre, traducción suelta)) — Separación: `biblioSepararBuffer` acepta AudioBuffer además de ArrayBuffer (era la causa de quedarse sin aviso cuando se separaba desde el editor)
- **v9.1.6** (cambio pequeño (texto, nombre, traducción suelta)) — Separación: canciones largas ya no se truncan cuando un tramo degenera; el motor lo reconstruye de forma honesta (voz = residual entre las dos fuentes; instrumental = mezcla − voz, anclada a la mezcla real) y avisa del tramo en la aplicación; los tramos reconstruidos viajan en `fuentes.__tramosReconstruidos`. Avisos nuevos en 4 idiomas (`biblioteca.separacionTramoAviso`, `biblioteca.errorMultipista`)

- **v9.1.8** (cambio pequeño (texto, nombre, traducción suelta)) — Transcripcion: guarda de regresión estática (orden de contornos/notas) y contratos del motor documentados en el LEEME vendorizado
- **v9.1.7** (cambio pequeño (texto, nombre, traducción suelta)) — Transcripcion: orden de argumentos corregido en addPitchBendsToNoteEvents (contornos primero); era la causa de 0 notas
- **v9.1.5** (cambio pequeño (texto, nombre, traducción suelta)) — Transcripcion: backend CPU forzado en el navegador (WebGL puede devolver activaciones vacias)
## 2026-10-21

- **v9.1.3** (cambio pequeño (texto, nombre, traducción suelta)) — Transcripcion: import dinamico correcto (raiz.import no existe)
- **v9.1.2** (cambio pequeño (texto, nombre, traducción suelta)) — Editor musical: el panel MIDI (edicion de notas + transcripcion) pasa al final de la pestana
- **v9.1.1** (cambio de base (pestaña, botón o traducción nueva)) — MIDI: transcripcion de audio a notas con Basic Pitch (Spotify, Apache-2.0) ejecutado LOCALMENTE con TensorFlow.js — panel en Editor musical con progreso y cancelacion, conversion de eventos a notas del modelo con amplitud como velocidad, carga perezosa del motor avisada en la interfaz; suites nuevas (transcripcion 24/24 con round-trip MIDI) y vendorizado del motor + modelo (~2,2 MB, origen y licencia en LEEME)
- **v8.1.4** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI: revoke del blob URL a 60s (las descargas grandes WAV/MusicXML salian vacias)
- **v8.1.3** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI: nueva URL de estaticos para invalidar cache (historial corregido y API de notas)
- **v8.1.2** (cambio pequeño (texto, nombre, traducción suelta)) — MIDI: API crearNota/borrarNota en el roll (creacion limitada al rango visible) y correccion de seleccion multiple
- **v8.1.1** (cambio de base (pestaña, botón o traducción nueva)) — MIDI: editor de notas en Editor musical (selección múltiple, inspector, deshacer/rehacer) + exportaciones reales .mid multipista formato 1 (canales, programas, tempos multiples, compases), WAV, MP3 (lamejs) y MusicXML (escritor propio con ligaduras y acordes) + botones en Musica, Multipista y Editor musical + suites nuevas (roll 18, musicxml 20, transporte 25, midi 47)
- **v7.1.1** (cambio de base (pestaña, botón o traducción nueva)) — MIDI: reproduccion real con instrumentos — motor comun (audio.js + midi-sonido.js + midi-transporte.js + midi-ui.js) con soundfonts FluidR3_GM (CC BY 3.0), paneles en Musica y Multipista con barras de progreso visuales; parser MIDI endurecido (mapa de tempos multiples, programas 0xC0, SMPTE, running status) y correccion de un bug antiguo de escribirMid (el tempo exportado iba 4x rapido); percusion honesta por sustitucion de timpani etiquetada; pruebas nuevas (midi-prueba 39/39 con fixtures reales + midi-transporte-prueba 20/20 con reloj falso)
## 2026-10-20

- **v6.1.26** (cambio pequeño) — importador y editor musical: recuperación ante errores. (1) Cancelar una importación de URL con la descarga o el análisis aún en vuelo ya no revienta con un TypeError ininteligible («Cannot read properties of null») sino que rechaza limpio con «CANCELADO»; y reimportar otra canción mientras el análisis de la anterior sigue en curso ya no contamina el estado nuevo (B heredaba el ANÁLISIS de la cancelada A). Raíz: las promesas en vuelo usaban el puntero de módulo mutable `estado` en vez de una referencia estable por importación. (2) Los atajos de teclado del editor musical ya no se disparan mientras se escribe en un campo (título, BPM, nombre de marcador): Backspace/Borrar borraba los clips seleccionados y el espacio ni siquiera se tecleaba; se aplica el mismo guard que ya usa la app principal. Nuevas pruebas `importador-cancelacion-prueba.js` (10/10) y `atajos-campo-prueba.js` (14/14), registradas en `verificar.py`

## 2026-10-19

- **v6.1.25** (cambio pequeño) — editor musical: el historial ya deshace los arrastres en un solo paso (mover un clip con timeshift y crear/arrastrar un punto de envolvente antes «deshacían» el propio arrastre); pulsar y soltar sin mover, y silenciar/dividir sobre una zona sin clips, ya no dejan un paso inútil ni vacían la pila de «rehacer»; nueva prueba `herramientas/historial-arrastre-prueba.js` (18/18) que ejercita las funciones reales de la interfaz y queda registrada en `verificar.py`

## 2026-10-19

- **v6.1.21** (cambio pequeño (texto, nombre, traducción suelta)) — editor musical: combinación de estilos de iconos A+C — transporte/barra compacta en trazo grueso (C, 2.6px, legible a 320px móvil) y paneles en duotono fino (A, 2px)
- **v6.1.20** (cambio pequeño (texto, nombre, traducción suelta)) — editor musical: iconos rediseñados con estilo moderno (24x24, trazos redondeados, duotono morado #7c5cff + turquesa #21c8a5 de la paleta de la app); ahora TODOS los botones de la pestaña tienen icono (los de sesión/archivo van icono+etiqueta) y se corrige el hueco de i18n de los botones de fundido (em.fundidoEntrada/Salida en es/ca/gl/eu)
- **v6.1.19** (cambio pequeño (texto, nombre, traducción suelta)) — editor musical: barra de transporte al estilo Multipista (▶ verde, ⏸ naranja, ⏹ rojo, con rebobinar ◀◀ y adelantar ▶▶ de 5 s); se acabó de poner a los botones iconos que no correspondían («Detener» con cara de papelera, «Pausar» con la de silenciar)
- **v6.1.18** (cambio pequeño (texto, nombre, traducción suelta)) — editor musical: reanudar el AudioContext suspendido (Safari lo deja parado sin gesto y el editor se quedaba en silencio con la pista marcada como reproduciendo); recuperar el sonido tras importar MP3
- **v6.1.17** (cambio pequeño (texto, nombre, traducción suelta)) — editor musical: el fundido se aplica al fragmento seleccionado (parte el clip en los bordes en vez de fundar los extremos de la pista) y reproducir seleccion deja de soar la cancion entera cuando no hay seleccion; mensajes claros en es/ca/gl/eu
- **v6.1.16** (cambio pequeño (texto, nombre, traducción suelta)) — editor musical: verificación integral de funcionalidad (import, onda, play, selección, edición, fundidos, persistencia, export WAV/MP3) - todo operativo
- **v6.1.15** (cambio pequeño (texto, nombre, traducción suelta)) — importador: selector de formato prefiere H.264 (avc1) para que QuickTime/Safari reproduzcan el video (VP9 y AV1 no son compatibles con Apple)
- **v6.1.14** (cambio pequeño (texto, nombre, traducción suelta)) — fix critico: pedirVideo faltaba en la firma de _traerDelServidor (ReferenceError al comprobar)
- **v6.1.13** (cambio pequeño (texto, nombre, traducción suelta)) — fix critico: el flag video:true no llegaba al servidor (JSON.stringify sin video) - el navegador siempre pedia solo audio
- **v6.1.12** (cambio pequeño (texto, nombre, traducción suelta)) — importador: fix descarga de video de YouTube que entregaba audio solo (busqueda de archivo preferia el intermedio); validacion FFmpeg de pistas video+audio antes de entregar; tope de video 256 MB (audio intacto)
- **v6.1.11** (cambio pequeño (texto, nombre, traducción suelta)) — importador: descarga de vídeo completo de YouTube (yt-dlp + FFmpeg de imageio-ffmpeg, combinación de flujos en servidor); botón de vídeo habilitado para YouTube
## 2026-10-18

- **v6.1.10** (cambio pequeño (texto, nombre, traducción suelta)) — i18n: fix textos que no cambian de idioma (data-i18n faltante en cAyuda y safari, pintarPropuestasAdapt sin data-i18n, pintarMarcasRapidas y pintarListaMarcadores al repintar)
- **v6.1.9** (cambio pequeño (texto, nombre, traducción suelta)) — importador: extraccion de MP3 desde video directo (decodeAudioData + lamejs); fix T() en importador-url.js y analisis.js; mejoras tactiles Safari; YouTube video deshabilitado con explicacion (requiere ffmpeg)
- **v6.1.8** (cambio pequeño (texto, nombre, traducción suelta)) — i18n/CSS: mejoras tactiles para Safari (min-height 44px, touch-action, overscroll-behavior); correccion de analisis.js (var T -> Tempo) para desbloquear Anadir a Musica/Proyecto
- **v6.1.7** (cambio pequeño (texto, nombre, traducción suelta)) — i18n: forzar repintado al cambiar de idioma (aplicar tras repintado, data-i18n en Sin proyecto activo, POR_DEFECTO como funcion, MARCAS_PATINAJE como funcion)
- **v6.1.6** (cambio pequeño (texto, nombre, traducción suelta)) — i18n: fix textos que no se actualizaban al cambiar de idioma (Cercar moments, Mis musicas, marcadores rapidos, aviso multipista); anadido _limpiarAviso al repintado
- **v6.1.5** (cambio pequeño (texto, nombre, traducción suelta)) — i18n: traducidos strings hardcodeados en memoria, proyecto, composicion, coreografia, editor, midi, ia_proveedores, biblioteca, idea, tempo, secciones, exportacion, simulacion, reproductor, montaje_audio, marcadores, fuentes, analisis, reloj; corregidas colisiones de claves (ia.respondio, proyecto.sinNombre, seccion.demasiadoCorta) y anadidos data-i18n en index.html (11 botones/avisos)
- **v6.1.4** (cambio pequeño (texto, nombre, traducción suelta)) — i18n: correcciones lingüísticas es/ca/gl/eu (¿, acentos, galleguismos, catalanismos, basquismos); 35+ valores corregidos en los cuatro diccionarios
- **v6.1.3** (cambio pequeño (texto, nombre, traducción suelta)) — i18n: añadida la clave multiplay.tituloDefault en es/ca/gl/eu (se usaba sin definir) y normalizados cuatro ?v= con sufijo de letra en index.html
- **v6.1.2** (cambio pequeño (texto, nombre, traducción suelta)) — Importador de URL: corregida la importación directa de un archivo de audio (.mp3/.wav), que fallaba con «archivo vacío» por un return que faltaba
- **v6.1.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Importador de URL: diseño en bloques (maqueta aprobada) con descarga real en MP3; se retira «Descargar vídeo» por no haber vía compatible
## 2026-10-11

- **v5.9.3** (cambio pequeño (texto, nombre, traducción suelta)) — Paste en pista clicada: Cmd+V pega en la pista donde se clicó por última vez, crea pista nueva si no hay pista en esa posición
- **v5.9.2** (cambio pequeño (texto, nombre, traducción suelta)) — Copy/Paste mejorado: Cmd+V pega en posición del último clic, preparando soporte para crear pista nueva si clica fuera
- **v5.9.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reorganización menús Multipista: botones de edición/efectos movidos a menús (Editar, Audio), segunda toolbar eliminada, click para deseleccionar, menú Audio completo estilo Audacity
- **v5.8.4** (cambio pequeño (texto, nombre, traducción suelta)) — Fix audio en selección: source.buffer ahora se asigna correctamente al reproducir solo la selección
- **v5.9.3** (cambio pequeño (texto, nombre, traducción suelta)) — **Paste en pista clicada: Cmd+V pega en la pista donde se clicó por última vez, crea pista nueva si no hay pista en esa posición.**

  Se añade propiedad `ultimoClickPista` que recuerda en qué pista se clicó por última vez. Al pulsar Cmd+V (o Ctrl+V), `pegarPortapapeles()` usa esa pista como destino. Si no existe (por ejemplo, se clicó fuera de cualquier pista), se crea una pista nueva automáticamente.

  **Pruebas:** `verificar.py` 22/22 suites, 0 fallos.
- **v5.9.2** (cambio pequeño (texto, nombre, traducción suelta)) — **Copy/Paste mejorado: Cmd+V pega en posición del último clic.**

  Se añade propiedad `ultimoClickPos` que recuerda dónde se clicó por última vez en la onda. Al pulsar Cmd+V (o Ctrl+V), `pegarPortapapeles()` usa esa posición en lugar del cursor de reproducción, permitiendo pegar exactamente donde se clicó.

  Base para futuro: pegar en pista nueva si se clica fuera de las existentes.

  **Pruebas:** `verificar.py` 22/22 suites, 0 fallos.
- **v5.9.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **Reorganización de menús Multipista y mejoras de usabilidad.**

  **1. Click para deseleccionar:** si hay una selección activa y se clica en zona vacía de la pista (fondo), la selección se limpia. Igual que en Audacity.

  **2. Reorganización completa de menús:** la segunda barra de herramientas (botones de edición/efectos) se elimina y sus acciones pasan a los menús estándar:
  
  - **Editar:** Deshacer, Rehacer, Cortar, Copiar, Pegar, Copiar/pegar sistema, Duplicar, Eliminar, Dividir, Seleccionar todo, Selección nula, Libre, Cortar, Eliminar, Insertar silencio, Duplicar, Mover →, ← Mover, Unir
  - **Audio (nuevo menú completo estilo Audacity):** Fundido entrada/salida, Crossfade, Repetir, Volumen, Invertir clip/intervalo, Perfil de ruido, Reducir ruido (suave/normal/fuerte), Volver al original
  
  La segunda toolbar (`aud-toolbar-2`) se elimina del HTML, ganando espacio vertical.

  **3. Click para deseleccionar:** clic en fondo de pista con selección activa → limpia selección (ya no inicia nueva selección).

  **Pruebas:** `verificar.py` **22/22 suites, 0 fallos**. `node --check` OK.

  **1. Click para deseleccionar:** si hay una selección activa y se clica en zona vacía de la pista (fondo), la selección se limpia. Igual que en Audacity.

  **2. Reorganización completa de menús:** la segunda barra de herramientas (botones de edición/efectos) se elimina y sus acciones pasan a los menús estándar:
  
  - **Editar:** Deshacer, Rehacer, Cortar, Copiar, Pegar, Copiar/pegar sistema, Duplicar, Eliminar, Dividir, Seleccionar todo, Selección nula, Libre, Cortar, Eliminar, Insertar silencio, Duplicar, Mover →, ← Mover, Unir
  - **Audio (nuevo menú completo estilo Audacity):** Fundido entrada/salida, Crossfade, Repetir, Volumen, Invertir clip/intervalo, Perfil de ruido, Reducir ruido (suave/normal/fuerte), Volver al original
  
  La segunda toolbar (`aud-toolbar-2`) se elimina del HTML, ganando espacio vertical.

  **3. Click para deseleccionar:** clic en fondo de pista con selección activa → limpia selección (ya no inicia nueva selección).

  **Pruebas:** `verificar.py` **22/22 suites, 0 fallos**. `node --check` OK.

- **v5.8.4** (cambio pequeño (texto, nombre, traducción suelta)) — **Fix audio en selección: el buffer se asigna correctamente al reproducir solo la selección.**

  Se corrigió un bug en el motor de audio (`js/motores/multipista.js`) donde al reproducir solo una selección temporal, el `source.buffer` quedaba en `null` y no se oía nada. El problema era que la variable `fin` (el final de la reproducción) no se pasaba correctamente al bucle que crea los `BufferSource`, y el filtro `clip.posicion >= fin` excluía todos los clips.

  **Cambios:**
  - `js/motores/multipista.js`: La función `reproducir(sesion, desde, hasta)` ahora recibe el parámetro `hasta` y lo usa para limitar la reproducción al intervalo de la selección.
  - `js/app.js`: La función `reproducir()` en la UI pasa `hasta = sel.hasta` cuando hay selección activa.
  - `js/motores/multipista.js`: El bucle de clips ahora filtra correctamente con `if (clip.posicion >= fin) return;` y limita la duración restante si hay un `fin` de reproducción.

  **Verificado:** reproducción de selección 0,5–1,5 s sobre clip de 3 s → se oye solo 1 s y el cursor se detiene en 1,5 s.

  **Pruebas:** `verificar.py` **22/22 suites, 0 fallos**. `node --check` OK.
- **v5.8.3** (cambio pequeño (texto, nombre, traducción suelta)) — **Selección estilo Audacity completa en Multipista.**

  Ahora la pestaña Multipista comporta **exactamente como Audacity** para selección y reproducción:

  1. **Selección arrastrando sobre la onda** (no el fondo): clicas en cualquier punto de la onda, arrastras y se marca el intervalo. La zona seleccionada se ve **resaltada en azul sobre la propia onda** (overlay semitransparente con bordes), igual que en Audacity.

  2. **▶ Reproduce solo la selección**: si hay selección activa, el botón ▶ reproduce **solo ese trozo** (desde `desde` hasta `hasta`). El motor para en el fin de la selección. Si no hay selección, reproduce desde el cursor (comportamiento anterior).

  3. **Cursor respeta la selección**: la línea de reproducción avanza solo hasta el fin de la selección (+0,5 s de margen) y se detiene.

  4. **Shift+clic extiende** la selección (ya existía).

  5. **Feedback visual completo**: cursor crosshair en modo selección, overlay azul en clips seleccionados, regla temporal azul, botón ▶ cambia texto a "Reproduciendo selección".

  **Verificado en navegador real:**
  - Arrastre sobre onda → selección 0,5–1,5 s → overlay azul en clip
  - ▶ → reproduce 1 s (0,5–1,5) y para; cursor avanza a 1,5 s y para
  - Sin selección → ▶ reproduce desde cursor (comportamiento clásico)

  **Pruebas:** `verificar.py` **22/22 suites, 0 fallos**. `node --check` OK en app.js y multipista.js.
- **v5.8.2** (cambio pequeño (texto, nombre, traducción suelta)) — **UX selección Multipista: feedback visual y atajo estilo Audacity.**

  - **Cursor según herramienta:** la zona de onda muestra `crosshair` en modo Selección/Dibujo/Envolvente/Fundido, y `grab`/`grabbing` sobre los clips. El usuario ve al instante qué herramienta está activa sin leer la toolbar.
  - **`data-herramienta` en ondas:** cada `<div class="aud-onda">` lleva el atributo `data-herramienta="seleccion|dibujo|envolvente|fundido"` que se actualiza al cambiar de herramienta (botón o F1/F2/F3). El CSS usa este atributo para el cursor.
  - **Shift+clic para extender selección (estilo Audacity):** con la herramienta Selección activa, Shift+clic en cualquier punto (fondo o clip) extiende la selección actual hasta ese punto. Si no hay selección, crea una en ese punto. Funciona igual que Audacity: el ancla es el centro de la selección actual.
  - **Clic normal en fondo:** arrastra para crear selección temporal (ya existía).
  - **Clic normal en clip:** selecciona/mueve el clip (ya existía).

  **Verificado en navegador real:**
  - Selección por arrastre: crea intervalo y lo muestra en la regla.
  - Shift+clic en fondo: crea selección en el punto.
  - Shift+clic en fondo con selección existente: extiende hacia el clic.
  - Cursor: crosshair en selección/dibujo/envolvente/fundido, grab en clips.
  - Toolbar: botón activo resaltado, F1/F2/F3 cambian herramienta (llaman a `ponerHerramienta` directamente).

  **Pruebas:** `verificar.py` **22/22 suites, 0 fallos**. `node --check` OK.
- **v5.8.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **Edición por selección temporal en Multipista.**

  **Qué hace:** se arrastra sobre la onda para marcar un intervalo (la regla temporal muestra la selección en azul). Mientras esa selección está activa, **todos los botones de edición y efectos actúan solo sobre ese trozo**, partiendo los clips en los bordes de la selección. Si no hay selección temporal, los botones caen al clip seleccionado entero (comportamiento anterior).

  **Botones que ya respetan la selección temporal:**
  - **Cortar** / **Eliminar** — borran el intervalo (con hueco, estilo «silencio»; para ripple delete ver nota)
  - **Insertar silencio** — parte los clips en los bordes y mete un clip de ceros en el hueco
  - **Duplicar** — clona el trozo seleccionado y lo pega justo después
  - **Mover → / ← Mover** — desplaza la selección ±1 s
  - **Unir** — une clips contiguos que caen dentro de la selección
  - **Fundido ↓** / **Fundido ↑** — ponen 0,5 s de fundido de entrada/salida a los clips dentro
  - **Crossfade** — pone 0,1 s de crossfade en las transiciones dentro
  - **Repetir** — repite el trozo seleccionado pegando copias consecutivas
  - **Volumen…** — prompt 0–2.0 y aplica a todos los clips que tocan la selección
  - **Deshacer / Rehacer** — cada operación de selección es un paso de historia

  **Sin selección temporal** (comportamiento heredado): los botones actúan sobre el clip seleccionado (`clipSeleccionado`) entero.

  **Nota sobre «Cortar/Eliminar» y ripple delete:** la implementación actual deja hueco (estilo «silencio»), igual que `borrarSeleccion` original. El ripple delete (cerrar el hueco desplazando lo de después) está pendiente como mejora.

  **Verificado en navegador real:** selección 0,5–1,5 s sobre clip de 2 s → Duplicar crea 4 clips y duración +0,5 s; Borrar deja 2 clips (hueco); Silencio inserta clip de ceros; Fundidos ponen 0,5 s; Crossfade 0,1 s; Repetir alarga la sesión; Volumen 0,5 aplica a clips tocados; Mover desplaza la selección ±1 s; Unir une contiguos dentro.

  **Pruebas:** `multipista_func_prueba.js` 124 → **138/138** (14 nuevas de selección temporal). `verificar.py` completo: **22/22 suites, 0 fallos**.
- **v5.7.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Toolbar completa Multipista v5.6.1
- **v5.5.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Alto de pista por el borde inferior y arrastre de material entre pistas: el borde de abajo sigue al ratón (abajo crece, arriba encoge, sincronizado con el deslizador Alto); los clips se sueltan sobre otra pista y la cabecera mueve la pista entera
- **v5.6.1** (cambio mediano (dentro de una pestaña)) — **Toolbar completa Multipista: todos los botones visibles y funcionales.**

  Se ha completado la barra de herramientas de la pestaña Multipista con **todo lo que pidió el usuario**, conectando cada botón a su acción real (no son decorativos). La barra ahora tiene dos filas:

  **Fila 1 – Transporte y zoom:**
  - ⏮ Ir al inicio (Home) — `multiplay-ir-inicio`
  - ◀◀ Rebobinar 5 s (←) — `multiplay-rewind`
  - ▶ Reproducir (Espacio) — `multiplay-play`
  - ❚❚ Pausa (Espacio) — `multiplay-pause`
  - ■ Detener — `multiplay-stop`
  - ▶▶ Avance rápido 5 s (→) — `multiplay-forward`
  - ⏭ Ir al final (End) — `multiplay-ir-fin`
  - **0:00.000** Tiempo actual en la barra — `multiplay-tiempo` (se actualiza al mover cursor/reproducir)
  - Volumen maestro en dB — `multiplay-volumen-maestro` + `multiplay-vol-valor`
  - Herramientas: Selección / Dibujo / Envolvente / Fundido (ya existían)
  - Zoom: − / 100% / + / **Ver todo** / **Anclar** (`multiplay-zoom-ancla` → ancla a selección o cursor)

  **Fila 2 – Edición, efectos e historial:**
  - **Libre** (vuelve a Selección)
  - **Cortar** / **Eliminar selección** (ambos llaman a `borrarSeleccion`)
  - **Insertar silencio** en la selección (`insertarSilencioEnSeleccion` — crea clip de silencio con buffer)
  - **Duplicar** clip/selección (`duplicarClip`)
  - **Mover →** / **← Mover** clip seleccionado ±1 s (`moverClip`)
  - **Unir** clips contiguos de mismo archivo (`unirClipsSeleccionados`)
  - **Fundido ↓** entrada 0,5 s / **Fundido ↑** salida 0,5 s (`setFundidoEntrada/Salida`)
  - **Crossfade** entre clips adyacentes (`aplicarCrossfadeSeleccion` — pone 0,1 s en ambos)
  - **Repetir** clip (`repetirClip` = duplicar y colocar detrás)
  - **Volumen…** del clip (prompt 0–2.0, `ajustarVolumenClip`)
  - **↶ Deshacer** (Ctrl+Z) / **↷ Rehacer** (Ctrl+Shift+Z) — `multiplay-deshacer` / `multiplay-rehacer`

  **Verificado en navegador real**, botón a botón:
  - Deshacer/Rehacer: pila sube/baja correctamente, posición del clip restaura.
  - Duplicar: clip nuevo aparece en la pista.
  - Insertar silencio: clip de 1 s con buffer de ceros creado.
  - Unir: 3 clips contiguos → 2.
  - Crossfade: fundidoSalida/Entrada puestos a 0,1 s.
  - Repetir: clip duplicado colocado detrás.
  - Fundido ↓/↑: 0,5 s aplicados.
  - Volumen: prompt abre, valor guardado en clip.
  - Rewind/Forward: cursor ±5 s, tope en 0 y duración de sesión.
  - Tiempo 0:00.000: se actualiza al mover cursor y al reproducir.
  - Anclar zoom: a selección si hay, si no a cursor.

  **Pruebas:** `multipista_func_prueba.js` 124 → **138/138** (14 nuevas de toolbar). `verificar.py` completo pendiente.
- **v5.5.1** (cambio mediano (dentro de una pestaña)) — **Alto de pista por el borde inferior y arrastre de material entre pistas.**

  **1. El borde inferior cambia el alto de la pista.** Debajo de cada pista hay un tirador de 7 px (cursor de doble flecha). Se arrastra y la pista cambia de alto con la línea de arriba fija: **hacia abajo crece, hacia arriba se encoge**, y el deslizador «Alto» del panel se mueve a la vez, para que el número y el tamaño no se peleen. Antes el único control era el deslizador. Los pasos son de medio rem, como el deslizador, y los topes son los suyos (4 a 20).

  **2. Arrastrar un trozo de pista a OTRA pista.** Arrastras un clip en vertical sobre otra pista y se queda allí, con su instante intacto. El motor ya sabía mover clips entre pistas (`moverClipAPista`), pero el arrastre no salía de su propia onda: en cuanto el ratón cruzaba el borde, el `mouseleave` mataba el arrastre y no pasaba nada. Ahora el arrastre se sigue en el documento, y `pistaBajoPunto` dice qué pista hay bajo el ratón.

  **3. Arrastrar la pista ENTERA a otra.** Arrastras desde la cabecera (el panel de la izquierda) sobre otra pista y **todo el contenido** se muda; la de origen se queda vacía. Los controles de la cabecera (nombre, M, S, deslizadores) siguen siendo para ajustarlos: el arrastre empieza en el fondo de la cabecera, no en un control.

  **Verificado en navegador real**, con eventos de ratón de verdad sobre la app: tirador → +16 px = +1 rem (5,5 → 6,5) con el deslizador sincronizado; −16 px = −1 rem (→ 5,5... concretamente 4,5 en la prueba); clip de pista 1 soltado sobre pista 2 → se movió (pista 1 vacía, pista 2 con él); cabecera de la pista con 2 clips sobre la otra → los 2 se movieron y la origen quedó a 0.

  **Pruebas:** `multipista_func_prueba.js` 112 → **124/124**. La sección 16 es nueva y ejecuta los handlers de verdad: `pistaBajoPunto` con y sin pista debajo, `moverClipDurante` (cambia de pista, deja la origen vacía, no cambia el instante), `alMoverTiradorAlto` (abajo crece, arriba encoge, topes 4 y 20, deslizador y `minHeight` sincronizados) y `moverPistaDurante` (la pista entera cambia de pista).

  **Interpretación avisada:** «arrastrar toda la pista dentro de otra pista» se ha entendido como *mover todo su contenido*, no reordenar pistas. Si era reordenar, se cambia.
- **v5.4.4** (cambio pequeño (texto, nombre, traducción suelta)) — **Cada fichero importado abre su propia pista, como en Audacity.**

  **El fallo** (reportado por el usuario justo después de arreglar el drop): el primer fichero soltado en el panel se veía bien, con su onda; pero el **segundo** se colocaba **detrás del primero, en la misma pista**, en vez de abrir la suya. La causa estaba en `importarArchivos`, el camino que comparten botón y drop desde v5.4.3: reaprovechaba siempre `pistas[0]`, así que cada fichero nuevo se convertía en otro clip de esa única pista.

  **El arreglo:** cada fichero abre su pista (nombre incluido). La decisión de qué pista toca se toma **antes** de que llegue la decodificación, que es asíncrona: si se decidiera dentro del `.then`, dos ficheros soltados a la vez se verían los dos la misma pista vacía y volverían a acabar juntos. La única pista que se reaprovecha es la vacía que deja una sesión nueva, que pasa a llamarse como el fichero.

  **El pegado (Ctrl+V) no se toca**: pegar un clip detrás del seleccionado **dentro de su pista** es su comportamiento correcto, y así sigue.

  **Verificado en navegador real:** dos `drop` seguidos con WAV generados al vuelo (0,5 s y 0,8 s) → **2 pistas**, cada una con su clip y su `buffer`, y la duración de la sesión pasa a 0,8 s (la más larga de las dos en paralelo, no la suma). Antes: 1 pista, 2 clips seguidos.

  **Pruebas:** `multipista_func_prueba.js` 107 → **112/112**. Cinco nuevas, todas ejecutando el camino real extraído del `app.js`: el segundo fichero abre su pista, la primera se queda con un solo clip, la nueva se llama como el fichero y suena con su propio buffer, y las dos pistas suenan en paralelo.
- **v5.4.3** (cambio pequeño (texto, nombre, traducción suelta)) — **Arreglado el arrastre de audio desde fuera de la app a la pestaña Multipista.**

  **El fallo:** al importar con el botón «Importar audio» la pista cargaba bien, pero al **arrastrar** un fichero de audio desde el Finder la pista *aparecía* cargada y se quedaba **sin onda y sin funcionalidad**. Los dos caminos hacían cosas distintas: el botón leía el fichero, lo **decodificaba** con el motor (`multipistaMotor.decodificar`) y creaba un **clip con su `AudioBuffer`**; el drop tenía su propio camino y solo colgaba la URL (un `data:`) en la pista, con la duración sacada de `new Audio()` y sus metadatos. El motor multipista trabaja sobre **clips con buffer**, no sobre URLs: una pista sin clip no tiene nada que dibujar ni que sonar, que es exactamente lo que se veía.

  **El arreglo:** los dos caminos son ahora **el mismo**. Se extrajo `importarArchivos(files)` —leer, decodificar, crear la pista si no hay, crear el clip, guardarle el buffer y su `fin`— y tanto el oyente del botón como el del `drop` lo llaman. Si el navegador no sabe decodificar el fichero, se mantiene la reserva de antes (pista con la URL) en vez de perder el fichero, y queda dicho por consola.

  **Verificado en navegador real:** `drop` simulado con un WAV de 0,5 s generado al vuelo sobre el panel → la sesión se crea, la pista recibe **1 clip** con `buffer` de 0,5 s (22 050 muestras tras el remuestreo a 44,1 kHz), `fin` = 0,5 y la duración de la sesión pasa a 0,5 s.

  **Pruebas:** `multipista_func_prueba.js` 96 → **107/107**. La sección 15 es nueva y hace dos cosas: (a) comprueba el contrato de cableado —que el oyente del drop y el del botón llamen a la misma función, para que nadie los vuelva a separar—, y (b) **ejecuta de verdad** el camino único extraído del `app.js` con un lector y un decodificar de mentira, y mira que el clip se cree con su buffer, su `fin` y la duración de sesión correcta, y que un fichero que no es audio no cree nada.

  **Cómo se encontró:** el usuario lo reportó ("carga la pista correctamente, pero al arrastrar aparece como cargada pero sin onda y sin funcionalidad"), y se confirmó leyendo los dos handlers: mismo sitio, mismo objetivo, dos caminos distintos.
- **v5.4.2** (cambio pequeño (texto, nombre, traducción suelta)) — **Validación auditiva (nivel 6) de los WAV de v5.4.1: damos por buenos inversión, reducción de ruido y edición de muestra, con los oídos del usuario.**

  La v5.4.1 se entregó con el nivel de audio en **3–5 (señal generada y analizada)**, y se dijo claro que faltaba el **nivel 6 (escucha humana)**: la reducción de ruido puede dejar siseo metálico si se aprieta, y eso no se mide con un analizador, se oye. Para cerrarlo se generaron tres WAV en el Escritorio con **el mismo módulo que ejecuta la app** (`js/motores/ruido.js`, no una imitación), más el `MDS_pruebas_audio_LEEME.txt` con qué escuchar en cada uno.

  **Qué se validó y cómo** (validación del **usuario** el 2026-10-11, no del agente, que no puede oír):

  | WAV | Contenía | Veredicto |
  |---|---|---|
  | `MDS_1_invertir.wav` | Original e invertido, uno tras otro | ✅ Válido |
  | `MDS_2_reducir_ruido.wav` | Original + reducción suave (12 dB/30 %) + normal (18 dB/50 %) + fuerte (30 dB/75 %) | ✅ Válido |
  | `MDS_3_muestras.wav` | Tono intacto, tono con UNA muestra a cero, rampa de 400 muestras | ✅ Válido |

  **Resultado:** los tres se dan **por válidos, "aparentemente correctos", sin descartar pruebas posteriores**. Es el primer café de audio de esta app que pasa el nivel 6.

  **Lo que sigue abierto a propósito** (por honestidad, no por descuido):
  - El material de prueba es **sintético** (tonos y ruido generados). Falta escucharlo con **música de verdad**, que es donde la reducción puede poner a prueba el perfil.
  - El preset **fuerte** (30 dB/75 %) es el candidato a siseo metálico; se escuchó y no se descarta revisarlo con material real.
  - "Sin descartar pruebas posteriores" es literal: si al usarla con música real algo suena mal, estos WAV no son una sentencia, son una foto de hoy.

  **Además, esta versión documenta una recuperación** que no cambia código de producto: ver `docs/INFORME_RECUPERACION_APPJS_20261011.md`. El `app.js` quedó inutilizable por una edición mía anterior (durante la sesión de "no funcionaba nada"), se detectó con `node --check` tras el reinicio del Mac y se restauró desde `versiones/v5.4.1_entrega_20261011_090600/`. La app vuelve a estar exactamente en el estado entregado de v5.4.1; el fichero roto quedó archivado en `versiones/pre-restauracion_20261011_121612/` para no perder el rastro. `verificar.py` sale con **0**.
- **v5.4.1** (cambio mediano (dentro de una pestaña)) — **Precisión a nivel de muestra, reducción de ruido con perfil e inversión de audio.**

  Las tres herramientas que se pidieron para la pestaña multipista, con el nivel de verificación que se alcanzó y lo que no se puede comprobar sin oídos.

  **1. Inversión de audio.** Menú «Audio» → «Invertir el clip» (todo el clip) o «Invertir el intervalo marcado» (solo el tramo, en todos los clips que lo toquen). El orden de las muestras se da la vuelta; el tono no cambia, porque invertir no es transponer. El audio original se guarda aparte (`bufferOriginal`), así que hay dos salidas: deshacer (`Ctrl+Z`) y «Volver al audio original».

  **2. Reducción de ruido con perfil.** Dos pasos, como Audacity: primero «Tomar perfil de ruido del intervalo» —hay que señalar un trozo donde **solo** haya ruido, porque si se mete música el perfil se la lleva por delante— y luego «Reducir el ruido de toda la pista». El algoritmo es resta espectral con **máscara** (no resta a pelo): en cada banda se calcula cuánta parte parece ruido (`razon = perfil/magnitud`) y solo se atenúa esa parte, con suavizado entre bandas **ponderado por la energía** para que una banda muda no arrastre a la vecina con tono. Tres ajustes: reducción (dB), sensibilidad y suavizado; y tres botones de preset (suave 12 dB/30 %, normal 18 dB/50 %, fuerte 30 dB/75 %).

  **3. Edición a nivel de muestra.** Al acercar mucho (hasta 20 000×; hacen falta ~4 800× para que una muestra de 44,1 kHz ocupe 3 px) aparece el **Inspector de muestras**: las 17 muestras alrededor del cursor, con su valor exacto y su instante, **escribible**. Lo que se escribe es exactamente lo que suena. Sobre la onda se pintan puntos por muestra cuando el ancho lo permite.

  **Errores encontrados al implementarlo** (todos por probar de verdad):
  - **La escritura iba a la celda equivocada.** `var inp` dentro del `for` del inspector es *function-scoped*, no de bloque: todos los handlers de `change` compartían la misma variable y, al acabar el bucle, **todos leían el valor del último input**. Por eso editar la muestra 44 100 escribía el valor de la 44 108. Se pasan `indice` y `entrada` por parámetro a la clausura.
  - **Deshacer no restauraba una edición de muestra.** El historial guarda los buffers **por referencia** (para ahorrar memoria) y `ponerMuestra` escribía in-place: la foto guardada apuntaba al mismo array ya cambiado. Ahora `ponerMuestra` copia el buffer antes de escribir (copy-on-write): la foto conserva el original y el clip trabaja sobre la copia.
  - **El inspector nunca aparecía.** El tope de zoom era 4 000×, pero hacen falta ~4 800× para ver una muestra de 44,1 kHz a 3 px; y además se dividía por 44 100 fijos en vez de la frecuencia real del clip. Tope subido a 20 000× y cálculo con la frecuencia del clip bajo el cursor.
  - **Invertir un intervalo invertía el clip entero.** El bucle de intercambio empezaba en `i = 0` en vez de `i = a` (el inicio del tramo).
  - **La reducción de ruido no quitaba nada** (dos veces): primero, el perfil guardaba la magnitud dividida por el tamaño de ventana y la comparación usaba la magnitud sin dividir — se diferenciaban en un factor 2 048. Después, la normalización de la superposición (COLA) multiplicaba por 1,5 en vez de dividir, con lo que la señal salía cuatro veces más bajo y «parecía» que quitaba ruido porque se oía todo menos.
  - **La máscara se cebaba con la voz.** Al suavizar la máscara a partes iguales, las bandas mudas (solo ruido, máscara a 1) arrastraban hacia arriba a las vecinas con tono y la voz bajaba 5–9 dB con el ruido. Ponderando el promedio por la energía de cada banda, una vecina silenciosa no tiene voz.
  - **El canvas a zoom profundo superaba el límite del navegador** (~16 384 px por lado). Un clip a 6 000× mide cientos de miles de px; el navegador limitaba el canvas por su cuenta y la onda desaparecía justo cuando más falta hace. Se corta a 16 384 px (el inspector cubre el detalle).

  **Pruebas.** `verificar.py` sale con **0**. Nueva suite `multipista_dsp_prueba.js` **12/12** (registrada en `verificar.py`): la FFT da el pico en el bin correcto, invertir dos veces es el original, invertir un tramo deja el resto intacto, y el barrido de sensibilidad muestra la curva de compromiso (más sensibilidad → más ruido quitado y algo más de voz). En el navegador real: inversión con extremos intercambiados a nivel de muestra; reducción con **−7,5 dB de ruido y −2,7 dB de voz**; escritura de muestra correcta, vecina intacta, deshacer/restaurar y rehacer.

  **Nivel de audio: 3–5 (señal generada y analizada). NO 6.** Lo que no se puede comprobar desde aquí es que **suene bien**: la reducción de ruido puede dejar reverberación metálica («siseo musical») si se aprieta demasiado, y eso solo lo oye un humano. Por eso se generaron tres WAV en el Escritorio con **el mismo módulo** (`js/motores/ruido.js`) que ejecuta la aplicación —no una imitación—: `MDS_1_invertir.wav`, `MDS_2_reducir_ruido.wav` (original + suave + normal + fuerte, con las medidas) y `MDS_3_muestras.wav` (tono intacto, con una sola muestra a cero, con una rampa de 400 muestras), más `MDS_pruebas_audio_LEEME.txt` con qué escuchar en cada uno.

  **Limitación honesta:** los puntos por muestra sobre la onda solo aparecen en clips muy cortos (el canvas no puede tener 44 100 px por segundo de audio); la edición de muestra de verdad es el inspector numérico. Y el zoom profundo no hace scroll virtual: el canvas se corta a 16 384 px, como se dice arriba.

- **v5.3.1** (cambio mediano (dentro de una pestaña)) — **Las cuatro cosas que quedaban sin hacer: envolvente de verdad, dibujo que suena, deshacer/repetir y portapapeles del sistema.**

  Esto cierra lo que en la entrada de la v5.2.1 salía como «no está hecho». Cada punto va con lo que se midió y con lo que sigue sin poder comprobarse.

  **1. La envolvente ya manda sobre el audio.** `curvaGanancia` en `js/motores/multipista.js` convierte los puntos `{t, g}` de un clip en una curva de ganancia, y la programa como una sola rampa. Envolvente y fundido se **multiplican**, que es lo que hace Audacity: un fundido de salida sobre un tramo que la envolvente tiene al 30 % se oye al 30 % de lo que le tocaría. Entre dos puntos va en recta, no a saltos.

  **2. El dibujo modifica el audio.** La herramienta de Dibujo ya no guarda una lista que nadie oía: coloca puntos en la envolvente, a 100 por segundo, y el motor los aplica. Arriba de la pista el doble de la altura natural, en el centro la natural, abajo silencio, y con **Alt** borra. La envolvente dibujada se pinta encima de la onda, en verde, como en Audacity.

  **3. Deshacer y repetir funcionan.** Pila de instantáneas sin los buffers de audio (son de varios megas y las ediciones no los tocan; se guardan por identificador), con `Ctrl+Z`, `Ctrl+Shift+Z`, `Ctrl+Y` y los menús. Un arrastre cuenta como **un** solo paso: si no, mover el ratón cien píxeles llenaba la pila de cien pasos y deshedar era inservible. Los clips que desaparecen sueltan su buffer, para que deshacer no acabe con la memoria llena.

  **4. Portapapeles del sistema y exportación a WAV.** «Copiar al portapapeles del sistema» renderiza el recorte a WAV y lo escribe en el portapapeles de verdad, para pegarlo en Audacity o donde sea. «Pegar del portapapeles del sistema» trae el audio de fuera. Si el navegador no lo permite, **se dice con el motivo** (permiso, API inexistente) y el portapapeles interno sigue funcionando: es mejor perder una función externa que fingir que se copió. El botón **⬇ Exportar WAV** descarga la mezcla entera.

  **Errores encontrados al implementarlo** (todos por probar de verdad, no leyendo):
  - **El render se rompía a mitad del trazo.** `actualizarPistasUI()` rehace la lista de pistas entera, así que al arrastrar con el dibujo el elemento sobre el que estaba el ratón desaparecía y el resto del movimiento no se registraba. Ahora las herramientas usan `refrescarClip`, que repinta un solo clip. Además el dibujo era inusable: cambiaba el DOM en cada movimiento.
  - **La altura del dibujo estaba invertida**: en el centro de la pista se obtenía 0 (silencio) en vez de 1. Con el signo cambiado, dibujar en el centro apagaba el clip entero.
  - **El trazo salía en escalera.** Se rellenaba el hueco entre puntos con el valor anterior, y el siguiente punto caía encima de uno de esos rellenos y ya no se podía mover. Ahora solo se registra por dónde pasa el ratón y la unión la hace el motor con rectas.
  - **Deshacer del dibujo no deshacía.** Se llamaba a `recordar()` **después** de dibujar, así que la instantánea era ya la del dibujo hecho. Ahora se recuerda antes.
  - **Copiar llenaba el historial de pasos vacíos**: no cambia nada de la sesión, solo el portapapeles. Deshacer avanzaba sin que se notase nada, que es la forma más frustrante de fallar.
  - **La mezcla se saturaba sin avisar.** Dos pistas a volumen 1,0 dan un pico de 1,21. Ahora se cuentan las muestras por encima del máximo y se pregunta antes de exportar, ofreciendo normalizar a −1 dB; si se dice que no, se exporta pero se dice cuántas muestras se han cortado.
  - **El simulador de audio encadenaba las rampas mal**: una rampa seguida de otra arrancaba en el principio de la primera en vez de al final. Como el motor programa tramos planos con `setValueAtTime` y rampas solo donde cambia, el simulador daba dos fallos falsos. Corregido para que siga siendo una referencia fiel.

  **Pruebas.** `verificar.py` sale con **0**. `multipista_audio_prueba.js` **63/63** (nueve nuevas de envolvente), `multipista_edicion_prueba.js` **46/46** (nueva suite: envolvente, dibujo, historial y WAV; registrada en `verificar.py`), `multipista_func_prueba.js` **96/96**, `multipista_prueba.js` **67/67**.

  **Nivel de audio: sigue siendo 3–5 (señal generada y analizada). NO 6.** Medido con `OfflineAudioContext` en el navegador real: envolvente que sube 0 → 0,5 → 1 en línea recta; envolvente × fundido de entrada = 0,25 exacto; entrar en mitad de la envolvente arranca en su valor (0,519) sin salto; dibujar a cero silencia el tramo; deshacer y repetir devuelven el audio a 1,0 y a 1,4 respectivamente.

  **Lo que sigue sin poder comprobarse, y no se disimula:** nadie ha escuchado esto. Lo que se ha hecho es poner en manos de quien sí oye un WAV de la mezcla exacta que produce el motor —no una aproximación— para que pueda juzgarla. La exportacion queda preparada; el juicio humano no está hecho.


- **v5.2.1** (cambio mediano (dentro de una pestaña)) — **El multipista se parece a Audacity y trae las herramientas de edición de verdad.**

  **Lo que se ve.** La pestaña deja de ser un formulario con cajas de colores y adopta la disposición de Audacity: barra de menús (**Archivo, Editar, Ver, Generar, Analizar**), barra de transporte con los botones de colores, fila de herramientas (**Selección, Dibujo, Envolvente, Fundido**) y zoom, **regla temporal arriba** con las marcas y la selección resaltada, y a la izquierda de cada pista su **panel de control**: nombre editable, botones **M** (silencio) y **S** (solo), **ganancia en decibelios**, **panorama** y altura de la pista. Debajo, la barra de estado con **posición, duración y selección** en el formato `m:ss.mmm` que usa Audacity.

  **Lo que hace, y está comprobado que lo hace:**
  - **Mover** un clip arrastrándolo; **recortar** por cualquiera de los dos bordes con los tiradores.
  - **Fundidos** de entrada y salida que se dibujan como los de Audacity (una línea que baja de la esquina al centro, con un velo muy claro debajo, no un triángulo de color) y se estiran arrastrando con la herramienta de fundido.
  - **Tempo** por clip (subir y bajar), que además de sonar más rápido **acorta el clip en la línea de tiempo** en la misma proporción, como hace Audacity.
  - **Volumen** por clip (±3 dB) y por pista, con el maestro en la barra de transporte.
  - **Seleccionar** un intervalo arrastrando sobre el fondo; **dividir**, **copiar**, **pegar**, **duplicar**, **borrar** y **silenciar** lo seleccionado.
  - **Generar** tono, ruido rosa y silencio, y **Analizar** pico y RMS leídos del buffer de verdad.
  - Botón derecho sobre un clip con el menú de acciones, y atajos: **Espacio** reproducir/parar, **F1–F3** herramientas, **Inicio/Fin**, **I** seleccionar todo, **Ctrl +/−** zoom, **Ctrl C/V**.

  **Errores encontrados al probarlo en el navegador de verdad** (ninguno lo veían las pruebas de código):
  - **El render de las pistas reventaba al dibujar la onda.** `var self = this` estaba declarado *después* del dibujo de las formas de onda, así que en ese momento valía `undefined` y cualquier clip con audio rompía el dibujado entero y dejaba la lista de pistas a medias.
  - **Recortar con los tiradores no hacía nada.** El tirador es hijo del recuadro del clip y no lleva su identificador, así que la comprobación `asa && clipId` nunca se cumplía.
  - **Duplicar o partir un clip lo dejaba mudo.** Se clonaba con `JSON.parse(JSON.stringify(clip))` y un `AudioBuffer` se serializa como `{}`: el duplicado se quedaba sin audio. Ahora hay `clonarClip`, que copia los datos y comparte el buffer.
  - **Dividir dejaba la mitad izquierda duplicada**, sonando dos veces en el mismo sitio.
  - **El tempo se aplicaba al cuadrado** (1,1 × 1,1 = 1,21) cuando un clip quedaba en dos pistas: los identificadores de clip son únicos dentro de una pista, no de la sesión, y la acción del menú recorría todas las pistas.
  - **Al cambiar el idioma o al pintar, la lista de sesiones decía «No hay sesiones iniciadas»** aunque las hubiera.
  - **La primera versión de esta pestaña borró HTML de la sección de Reglamento** (`sec-reglamento`, `btn-cargar-reglamentos`, `aviso-novedades-reglamento`) al sustituir el panel. Se detectó porque la consola paso a dar `Cannot set properties of null`, se restauró `index.html` desde la copia de seguridad y se volvio a hacer el corte acotado a la sección. El HTML queda comprobado: 12 `<section>` y 177 `<div>` abren y cierran, y ningún identificador anterior ha desaparecido.

  **Pruebas.** Suite global sin fallos: `verificar.py` sale con **0**. `multipista_prueba.js` **67/67**, `multipista_func_prueba.js` **96/96**, `multipista_audio_prueba.js` **54/54**, `fuentes_audio_prueba.js` **59/59** (nueva, registrada en `verificar.py`).

  **Lo que se midió con audio de verdad**, renderizando con `OfflineAudioContext` en el navegador y mueleando las muestras: un clip colocado en el segundo 2 suena en el segundo 2 (silencio medido 0 antes y después, RMS 0,566 en su sitio); el fundido de entrada va 0,0066 → 0,2833 → 0,5611, exactamente lineal; el fundido de salida 0,354 → 0,177 → 0,010; el volumen 0,25 da un pico de 0,200; el crossfade no deja ni un hueco; y el tempo al doble consume el doble de buffer en el mismo hueco, mientras que a la mitad lo alarga.

  **Limitaciones, sin adornos:**
  - **Nivel de audio alcanzado: 3–5 (señal generada y analizada). NO 6: nadie ha escuchado esto.** No hay capacidad de oír; lo que hay son mediciones.
  - La herramienta de **dibujo** marca los puntos donde se toca y la **envolvente** recoge puntos, pero la envolvente no se aplica todavía a la ganancia en la reproducción: no está conectada al motor. El dibujo tampoco modifica el audio.
  - **Deshacer y repetir no están conectados**: el menú avisa de ello en vez de fingir.
  - El audio de un manifiesto ajeno se trae **desde el navegador**. Si ese servidor no manda cabeceras de lectura cruzada, el navegador lo bloquea; la app lo dice y no lo bordea.
  - El **pegado** coloca el portapapeles en el cursor actual; no hay portapapeles del sistema operativo, así que no se puede copiar de otro programa.


- **v5.1.1** (cambio de base (pestaña, botón o traducción nueva)) — **Autorización real del audio externo (opción A) + editor multipista de clips.**

  **Seguridad — `/api/biblioteca/audio`.** El bloqueo `AUTORIZACION_PENDIENTE` (que devolvía un error para *toda* pieza) se sustituye por una comprobación de verdad: antes de dar el audio se lee el catálogo de la fuente configurada por el administrador y se exige que el identificador de la pieza aparezca en él (`_catalogo_texto`, `_pieza_en_catalogo`). Si el catálogo no se puede leer, o la pieza no está, **se deniega**: el fallo nunca se convierte en permiso. La caché es por fuente (no se mezclan catálogos), dura 10 minutos, guarda una huella de la configuración —si el administrador cambia la URL o el tipo, deja de servir aunque no haya caducado— y se vacía al guardar la configuración. Un fallo al leer se cachea aparte, un minuto, no diez: un corte de red momentáneo no cierra el acceso. El acceso va con cerrojo porque el servidor atiende varias peticiones a la vez. Nueva prueba `herramientas/autorizacion_prueba.py` (**45/45**).

  **Interfaz.** Cuando una pieza externa no puede reproducirse, el motivo se explica en el idioma de la interfaz y sin detalles técnicos (`bibMotivoSinAudio` + 4 claves × 4 idiomas). Cubre `PIEZA_NO_AUTORIZADA`, `PIEZA_INVALIDA`, `SIN_AUDIO_PROPIO` y `NO_ES_AUDIO`/`VACIO`. Nueva prueba `herramientas/refaudio_prueba.js` (**77/77**), que además comprueba que las claves no salen en crudo.

  **Multipista — clips.** Pasa de «una pista = un archivo» a clips con posición propia: `anyadirClip`, `moverClip`, `moverClipAPista`, `recortarClip`, `duplicarClip`, `eliminarClip`, `setFundidoEntrada`, `setFundidoSalida`, más zoom y persistencia esquema v2 (posiciones, recortes, fundidos y volúmenes sobreviven a guardar y reabrir). Nuevo motor `js/motores/multipista.js` (AudioContext: `AudioBufferSourceNode` + `GainNode`, mezcla y fundidos por rampa). Nueva prueba `herramientas/multipista_func_prueba.js` (**96/96**), que **ejecuta** las operaciones de edición contra el código real, no solo busca palabras en el archivo.

  **Errores encontrados y corregidos por esas pruebas** (no estaban antes):
  - `anyadirPista` no inicializaba `volumen` ni `clips`: cada consumidor tenía que acordarse del 1 por su cuenta.
  - `recortarClip` podía devolver un clip con **duración negativa** (`fin` menor que `inicio`).
  - `recortarClip` medía contra el trozo ya recortado en vez de contra el archivo: **recortar dos veces seguidas encogía el clip** cada vez. Se añadió `largoOriginal` al modelo y a la persistencia.

  **Pruebas.** Suite global **2111 de 2111**, 0 fallos (30 pruebas de Node + `autorizacion_prueba.py`), más `python3 -m py_compile servidor.py` y `node --check` en app.js, sw.js, el motor y los 4 diccionarios.

  **Limitaciones conocidas, sin adornos:**
  - La pertenencia se comprueba sobre el **listado de la raíz** de la fuente. Una pieza que esté en una **subcarpeta** de Drive no aparece ahí y se deniega (con el mensaje que lo explica). Recogerlo en subcarpetas exigiría validar que la carpeta pedida está dentro de la fuente configurada; no se ha hecho, y hacerlo mal sería una vía para salir de la fuente.
  - La comprobación es «el identificador aparece en el catálogo de la fuente», sobre el texto del listado. Es real —un id de Drive de otra carpeta no se sirve— pero no es un análisis estructurado de las entradas del listado.
  - Del editor multipista **no** está probado que suene: colocar, mover, recortar, duplicar, fundir, persistir y mezclar sí (96/96 de lógica). Que un fundido se oiga, que el cruce suene bien y que dos pistas vayan sincronizadas requiere escuchar audio real en un navegador y **no se ha hecho**. Por eso no se anuncia el editor como terminado.

  **Despliegue.** Este número es del proyecto de desarrollo. **No se ha desplegado nada en la Raspberry Pi.** Copia previa verificada (SHA-256) en `versiones/pre-version-4.2.0_20261011_063314/`, creada antes de tocar la versión.

## 2026-10-10

- **v4.1.1** (cambio de base (pestaña, botón o traducción nueva)) — Analisis musical en el dispositivo del usuario (opcion B): endpoint POST /api/biblioteca/audio, boton «Analizar en este dispositivo» en las piezas de Biblioteca externa, cola secuencial con cancelacion real (AbortController), liberacion del búfer al terminar y 16 claves i18n en es/ca/gl/eu. La Raspberry solo trae el audio y lo suelta: no decodifica ni analiza. Endurecimiento de red: cada redireccion se vuelve a validar contra la lista de destinos y se bloquean las direcciones internas (_RedirAcotada, _ip_privada), porque _descargar solo comprobaba la URL de partida
## 2026-10-09

- **v3.1.1** (cambio de base (pestaña, botón o traducción nueva)) — Editor musical y cronología coreográfica reparados: se recupera la capa de vista del editor (pintarEditor, pintarCanvas, edConectar y 64 funciones) que se había perdido en app.js; la cronología vuelve a pintarse sobre el SVG real (tl-svg/tl-ruler/tl-legend) en vez del id inexistente 'timeline'; Coreografía recibe botón en la barra lateral; la prueba de reproductor pasa a verificar que el fetch solo carga el audio de la fuente. Suite global verde
- **v2.47.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — CIERRE AUTÓNOMO v2.46.1 - bugs 1-3 + admin
## 2026-10-08

- **v2.46.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — J17 PWA + bugs 1-3 (biblioteca/analisis/reproduccion)
- **v2.45.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — J17 PWA + bugs 1-3 (biblioteca/analisis/reproduccion)
- **v2.44.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — PWA instalable (J17): manifest.webmanifest con iconos reales (192 generado de los 512 con sips), service worker con estrategia declarada (estáticos stale-while-revalidate versionados, documentos red-primero con reserva offline de la última concha, /api/ y raíces nunca en caché) y js/pwa.js sin UI ni texto traducible; suite pwa 55/55, guardián revisar_pwa y version.py sincroniza VERSION de sw.js
- **v2.43.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — J10: simulacion.js no se cargaba en index.html (la etiqueta nunca existió, y el ESTADO decía que sí) — verificación en navegador de J7/J10/J6/J11 en el servidor vivo 8698 (0 errores de consola, smoke real de los 4 motores); etiqueta añadida tras validacion.js y guardián revisar_script_tags en verificar.py (directorio de motores ↔ HTML con ?v= actual, excluye ayuda.js por zona Pi)
- **v2.42.3** (cambio pequeño (texto, nombre, traducción suelta)) — D7 (licencias) cerrado: núcleo+UI+pruebas ya existían y el MAPA decía «0 pruebas» — fila D7 → 242 ✔, D10 declarada sin implementar (sin código, no se inventa), grupo D a 9/10; PENDIENTES #1 tonalidad zanjado (A6); recuento de ventanitas al día: 39 vivos (37 en app.js). Solo documentación, cero líneas de código
- **v2.42.2** (cambio pequeño (texto, nombre, traducción suelta)) — docs/API.md: contrato HTTP completo (POST + X-Metodo, sesión, códigos de error, rutas, límites, flujo Pro de los dos almacenes) — cierra el pendiente de documentación declarado en ESTADO §33.13 y MAPA F8/F9
- **v2.42.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — TF: detección fina de transiciones — los cortes usan el compás (límites de sección ajustados al beat más cercano ≤0,30 s; cambios de intensidad sostenidos medidos compás a compás, golpes sueltos no cortan); campos_pendientes queda vacío con todo cargado y VUELVE a declararse sin detector de tempo. Suite `transiciones` 36/36 (`revisar_transiciones`); contratos migrados (`computo_api_prueba`, `tonalidad_prueba`). Además, el test de tiempos «300 trozos < 60 ms» de `montaje_audio_prueba` pasaba a **mejor de 3**: parpadeaba con la máquina cargada (81 ms) y la afirmación —«el plan es barato»— no depende del ruido del sistema; el umbral sigue en 60 ms. Suite global **EXIT=0 · 2001 pruebas · 0 fallos** · i18n 642/0 · 0 caracteres raros.
- **v2.41.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — J3: similitud entre temas (coseno de huellas A6 + tempo con pliegue de octava + tonalidad) — pesos y umbrales declarados, sin huella comparable NO hay veredicto
- **v2.40.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — A6: tonalidad y armonía (FFT radix-2 + perfiles Krumhansl-Schmuckler + tríadas) — estimado/indeciso/sin_datos, huella de 12 y contrato viejo intacto sin el módulo
- **v2.39.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **J11, laboratorio musical (EQ, compresión, LUFS)**: el motor `MDS.motores.laboratorio` (`js/motores/laboratorio.js`) es el primer DSP serio de la app — A8 ya daba la onda (forma_onda.js); ahora se puede **ecualizar, comprimir y medir**. Todo puro: no muta buffers (devuelve `Float32Array` nuevos), determinista (mismos inputs → mismos outputs), corre igual en Node y en el navegador, cero i18n. **Ecualizador paramétrico** por cadena de biquads RBJ: `addPeak`/`addLowShelf`/`addHighShelf`/`addLowPass`/`addHighPass` encadenables, `procesar`, `getBandas`, `clear` — más `biquadCoefs`/`aplicarBiquad` a bajo nivel. **Compresor** con threshold, ratio, attack/release (envelope por muestra), rodilla suave (knee) y makeup. **Medición LUFS** según ITU-R BS.1770: filtro K-weighting (HP 38 Hz + shelf +4 dB @ 1,68 kHz), offset −0,691 dB, ventanas de 400 ms con 75 % de solape → `momentary`/`shortTerm`/`integrated`, y `normalizarALufs(buffer, sr, objetivo)` que mide y aplica la ganancia necesaria (−14 LUFS de objetivo en un solo paso). Utilidades: `aplicarGanancia`, `normalizarPico`, `analisisEspectral`, `mezclarCanales` (estéreo→mono o AudioBuffer), `rms`, `pico`, `dbToLin`/`linToDb`. 46 pruebas nuevas (`laboratorio`, en `verificar.py` con `revisar_laboratorio`: coeficientes, EQ con atenuación real, compresor, LUFS de un tono a −20 dBFS ≈ −20 LUFS, silencio → −Infinity, normalización a −14, pureza y determinismo, cadena EQ→comp→LUFS) · suite global **EXIT=0 · 1787 pruebas · 0 fallos** · sin UI (el laboratorio necesita claves i18n — zona en trabajo concurrente; motor cargado en `index.html`). **Backups:** `versiones/j11_inicio_20261008_135810/` (9 ficheros, pre-J11).
- **v2.38.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **J6, sincronización y ensayo con notas**: el motor `MDS.motores.ensayo` (`js/motores/ensayo.js`) modela la sesión de PRÁCTICA real, separado de lo que ya existía con un porqué: `reloj.js` es el contrato musical inmutable (BPM, compás, rejilla), `coreografia.js` es intención artística (qué elementos y dónde), y el ensayo es **trabajo técnico** — cómo practicarlo hoy. Estado propio: **loops** de repetición (rango en segundos, repeticiones y `tempo_pct` por loop), **metrónomo** (activado, sonido, volumen, acento de compás), **cuenta** (count-in con compases), **tempo de práctica** global (50–150 % del original), **notas ancladas a la posición musical** (`t_s`, `beat`, `compás` — salen del reloj, no de una diana a ojo) y **sesiones de práctica** como historial (máx. 50, con loops usados y notas añadidas). Operaciones puras: nada muta, todo devuelve estado nuevo; cada operación relevante devuelve un **`paso` con forma de entrada de memoria (F13)** — `{accion: "prueba", detalle, motivo, contexto: "ensayo"}` — para `MDS.memoria.registrar`. `loopsDesdeCoreografia` convierte la coreografía en loops de práctica partiendo de lo que ya se ha diseñado; `resumen` y `paraIA` dan la foto compacta (y el texto para el orquestador, J15). 62 pruebas nuevas (`ensayo`, con flujo completo integrado) · suite global **EXIT=0 · 1741 pruebas · 0 fallos** · sin UI (la interfaz de ensayo queda para cuando la zona de i18n esté libre; el motor ya está cargado en `index.html`). **Backups:** `versiones/j6_inicio_20261008_050112/` (10 ficheros, pre-J6).
- **v2.37.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **J10, simulación «TEST MY PROGRAM»**: el motor `MDS.motores.simulacion` (`js/motores/simulacion.js`) ejecuta la validación reglamentaria completa (C6: REG-01..REG-07 con el reglamento elegido del proyecto) y el análisis de energía musical (A3: `montaje_audio.js` por tema con montaje) y devuelve un resumen determinista: **compatible | adaptable | pendiente | no_compatible** (el peor de ambos mundos). Une las reglas de ambas fuentes con su `id`, `estado`, `detalle`, `fuente` y `origen` (`validacion`/`energia`), listo para explicación o IA. `paraIA()` exporta el contexto compacto para el orquestador (J15). `construirContexto` arma el `ctx` para `validacion.validar()` (rango, reglasMusicales, duración composición, relojes) y `ejecutarAnalisisEnergia` recorre los temas con montaje (plan + comprobar). 29 pruebas nuevas (`simulacion`, con flujo completo integrado) · suite global verde · sin UI (la interfaz de test queda para cuando la zona de i18n esté libre; el motor ya está cargado en `index.html`).
- **v2.36.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **J7, variaciones A/B/C de la composición**: el motor `MDS.motores.variaciones` (`js/motores/variaciones.js`) permite tener varias versiones de la misma composición (base + A + B + C…) y compararlas side-by-side. **Nada muta**: `estadoNuevo` clona la base, `nueva` crea la variante (puede nacer de la base o de otra variante), `establecer` escribe el resultado de operar la variante con cirugía (J5), `activar` elige cuál se oye, `listar` resume todas. `comparar` mira RESULTADOS (duración, nº de fragmentos, temas, posición) — recorte, cambio, solo en A/B, movido (solo temas únicos; con repetidos no inventa ambigüedades) — la misma filosofía de `versiones.comparar` (B8). Cada operación devuelve un **paso con forma de entrada de memoria (F13)** — `{accion: "prueba", detalle: "variación …", motivo, contexto: "variaciones"}` — listo para `MDS.memoria.registrar`: la intención sobrevive. `paraIA` exporta el estado completo (base + variantes + notas) para el orquestador (J15). `duracion` se delega a `composicion.js` (una sola regla de solape — lección de J16). 49 pruebas nuevas (`variaciones`, con flujo completo J5+F13 integrado) · suite global verde · sin UI (la interfaz de A/B/C queda para cuando la zona de i18n esté libre; el motor ya está cargado en `index.html`).
## 2026-10-07

- **v2.35.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **J5, cirugía musical no destructiva de la composición**: el montaje por tema ya era no destructivo (`montaje.js`, B8), pero la composición (qué temas, en qué orden, con qué recortes) se editaba de forma destructiva (`composicion.js` muta; la app hacía `splice` directo — un clic equivocado destruía sin deshacer). `MDS.motores.cirugia` (`js/motores/cirugia.js`) lleva la disciplina B7/B8 a la composición: **ninguna operación toca el objeto que recibe** (todas devuelven `{comp, paso}` con la composición nueva; pureza comprobada con JSON antes/después en las 7 operaciones), **se niega y explica** en vez de corregir en silencio (índice inexistente, recorte fuera del tema, punto de división en el borde, hueco entre fragmentos… lanzan con motivo), **dividir + unir es la identidad** (fundidos de bordes interiores a 0 al dividir, exteriores intactos), **`sesion()` + `aplicar/deshacer/rehacer`** = el deshacer/rehacer (B7) con truncado del redo al aplicar algo nuevo, y **`versionar()`** = punto con nombre (B8). Operaciones: quitar, recortar, mover (a posición absoluta), dividir, unir, cortar (rango dentro de un fragmento), fundidos. Cada operación devuelve un **`paso` con forma de entrada de memoria (F13)** — `{accion: "prueba", detalle, motivo, contexto: "cirugía"}` — listo para `MDS.memoria.registrar`: la intención (qué se probó y por qué) sobrevive aunque se deshaga. `duracion`/`offsets` se delegan a `composicion.js` (la regla de solape existe UNA vez — lección de J16). 63 pruebas nuevas (`cirugia`, incluida la integración con la entidad Proyecto y la memoria F13) · suite global verde · verificado en navegador real: pureza sobre el proyecto real, sesión con deshacer/rehacer, pasos registrados en la memoria con su motivo, **SAVE→LOAD por `/api/proyectos` devuelve composición y memoria intactas**, persistencia tras recarga · 0 errores de consola · **sin UI todavía** (la interfaz de cirugía queda para cuando la zona de i18n esté libre; el motor ya está cargado y disponible)
- **v2.34.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **F13, memoria del proyecto**: qué se probó y por qué se descartó, escrito DENTRO del proyecto (`proyecto.memoria`) — viaja con el JSON (localStorage, importar/exportar y, desde J16, la copia del servidor) sin otra vía. `MDS.memoria` (`js/memoria.js`, sin dependencias de navegador): `registrar` es **funcional** (no muta: devuelve `{memoria, entrada}`), **valida en vez de callar** (acción desconocida, detalle vacío, desbordes de 1000/2000/200 caracteres), **append-only** (un descarte es una entrada, no un borrado — coherencia con B8), techo de 500 entradas quedándose **las más recientes**, y `historial` (acción/texto/desde/limite — las últimas), `conteos`, `ultimas` y `paraIA` (el puente con el orquestador J15: líneas cronológicas con el porqué). Sin interfaz todavía: la memoria se lee y escribe por código; el panel que la muestre queda para cuando la zona de i18n esté libre (trabajo concurrente en curso). `proyecto.nuevo()` trae `memoria: []` y los proyectos antiguos se normalizan al cargar. 49 pruebas nuevas (`memoria`, incluida la integración contra la entidad real y la copia profunda de `guardar`) · suite global verde · verificado en navegador: persiste tras recarga y **SAVE→LOAD por `/api/proyectos` trae la memoria de vuelta intacta** · sin claves i18n nuevas (sin UI)
- **v2.33.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — **J16, ruta de cómputo**: por fin hay una vía para pedirle al servidor que analice — antes el análisis solo existía dentro del navegador (Web Audio) y la Pi, con la misma potencia, no servía para nada de esto. `POST /api/computo/analisis` recibe un WAV (PCM16 o float32, canal 0 como el navegador) con sesión y lo ejecuta con **el mismo código de la app**: `herramientas/computo_analisis.js` carga `analisis.js::analizarPCM` y `tempo.js` en node — no hay ningún algoritmo reescrito en Python que pueda discrepar un día sin que nadie se entere. Devuelve el análisis con `procedencia` (motor web, ejecutado en servidor, runner node); el audio **no se guarda**: se analiza y se descarta. Para que el mismo pipeline corriera fuera del navegador se desacopló de la decodificación (función `analizarPCM`, idéntica para ambos caminos) y la app registra además el motor **«servidor»** (`MDS.motores.analisis.usar("servidor")`), con `web` sigue siendo el activo por defecto: la app no cambia de comportamiento. Errores en claro: 401 sin sesión · 415 si el cuerpo no es WAV · 400 WAV malo · 413 sobre 48 MB (sin leer ni un byte) · **503 `sin_motor` cuando el servidor no tiene node — la Pi de hoy está en ese caso y lo dice, no inventa** · 504 si pasa de 120 s. Verificado en navegador real: el MISMO WAV da el MISMO análisis byte a byte (salvo fecha) en navegador y servidor, BPM 120,1 en ambos. 52 pruebas nuevas (`computo_api`: equivalencia decodificador↔PCM, canal 0, float32, audio corto, errores exactos, contrato documentado) · suite global verde · sin claves i18n nuevas (no hay interfaz nueva)
- **v2.32.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Guardar el proyecto en la Pi (J16c): los proyectos que solo viven en el servidor ya salen en la lista de proyectos, con la marca «solo en el servidor» y el botón Traer, que los crea en este equipo y los abre —antes, en un equipo nuevo la lista salía vacía y esa copia era inalcanzable—; y la copia del servidor se puede borrar desde la propia lista con confirmación en la página, que es lo que prometía el consentimiento («Puedes borrar la copia cuando quieras») y no tenía botón. Si el rescate falla ahora se avisa en claro en lugar de no decir nada. 10 pruebas nuevas (la mezcla de la lista local con la del servidor) y 8 claves i18n en los cuatro idiomas
- **v2.31.1** (cambio mediano (dentro de una pestaña)) — Mapa de energía (J2), la pestaña entera: SVG con las piezas de toda la biblioteca sobre una línea de tiempo común (barras por pieza, bandas de secciones, curva escalonada, marcadores de cortes/cambios/picos, cursor y regla de tiempo), filtros de fuente, género, tempo y energía aplicados en vivo, zoom con rueda+deslizador (0,5x-5x) y paneo por arrastre que no roba el clic de selección, leyenda con recuentos, y exportación 100% en el cliente: JSON con las regiones de alta/baja energía (filtros y umbrales dentro) y WAV recortado del audio del equipo, diciendo sin rodeos cuando una pieza no tiene audio en este dispositivo. El servidor no toca audio: se borró el código muerto de exportación del mapa. 48 pruebas nuevas en la suite (formas reales del análisis, precedencia de las claves con guion, umbrales y merge de regiones, y los tres caminos de la exportación WAV) y 6 claves i18n que se pintaban en crudo ya definidas en los cuatro idiomas

## 2026-10-06

- **v2.30.2** (cambio mediano) — Timeline visual (J1 primera parte): secciones, curva de energía, leyenda y cursor funcionando. Marcadores y elementos coreográficos: lógica correcta (tests pasan) pero renderizado SVG incompleto (pendiente pulido visual).
- **v2.30.1** (cambio mediano) — Sesiones anónimas aisladas: cada sesión sin login obtiene un usuario único "anon_..." y sus proyectos quedan aislados. Antes dos sesiones "free" compartían el espacio "anónimo" y se veían los proyectos entre sí. Ahora cada sesión tiene su propio namespace. 1 prueba nueva en `proyectos_api` (7-ter)
- **v2.29.2** (cambio mediano) — Copia del proyecto en el servidor, **como opt-in**: el proyecto sigue guardándose en el equipo, y solo si se acepta se envía una copia al servidor (la Pi). El consentimiento se pide una vez, en la página, y explica que **el audio no viaja**. Al abrir la lista de proyectos, los que tienen copia aparecen marcados con su fecha y traen un botón para traerla, avisando de que sustituirá lo que hay en este equipo. Almacén aparte del que ve el administrador
- **v2.29.1** (cambio mediano) — Ciclo Pro cerrado de extremo a extremo: una clave creada a mano por el administrador **ya se puede activar** (antes se guardaba como activa y era inactivable, porque la activación solo miraba el almacén de las solicitudes en línea). La lectura conoce las dos vías —que **siguen siendo dos ficheros**, porque unificarlas es una decisión aparte con datos en producción—, la respuesta dice de dónde sale la clave, y **revocar ahora alcanza también a las claves de la vía en línea**, que antes no se revocaban. 32 pruebas nuevas
- **v2.28.2** (cambio mediano) — Correo: el envío ya no usa siempre SSL directo. Con un servidor de 587 (Gmail y casi todo el mundo) eso fallaba con `SSL: WRONG_VERSION_NUMBER` sin decir nada de la contraseña; ahora el modo se decide por el puerto (465 = SSL, 587/25/2525 = STARTTLS), se puede elegir a mano en Admin y se guarda. El panel distingue **configurado** de **verificado**: solo queda «verificado» con la fecha de un envío real, y cambiar host, puerto o contraseña lo vuelve a «sin comprobar». 26 pruebas nuevas
- **v2.28.1** (cambio de base: decisión de producto) — Vigencia del reglamento: cuando el documento encontrado es de un año anterior a la temporada del proyecto, la aplicación lo dice y **pregunta** con [Sí, continuar] y [No, cancelar] en el recuadro del reglamento del proyecto; la respuesta queda guardada con el proyecto (con su fecha), sobrevive a volver a guardar y a cerrar la aplicación, se puede deshacer, y se invalida sola si cambia el documento o la temporada. Con [No, cancelar] la validación deja de usar ese reglamento y REG-01 queda pendiente diciendo por qué, en vez de darse por aprobado comparando con él. 32 pruebas nuevas de vigencia y 8 de validación
- **v2.27.2** (cambio pequeño) — Guardar el proyecto ya no dice «Proyecto guardado.» en una ventana del navegador: el resultado se queda escrito en la página, y cuando NO ha salido (navegador sin sitio, almacenamiento en modo privado) lo dice en rojo, explica por qué es lo único que no se puede rehacer dentro de la aplicación y qué hacer (exportar a fichero y borrar proyectos antiguos)
- **v2.27.1** (cambio mediano (dentro de una pestaña)) — Proyectos: «Abrir…» ya no pide escribir el número del proyecto en una ventana del navegador; los proyectos guardados se listan en página con nombre, temporada, reglamento, cuántos audios hay en este equipo y fecha legible, con botones Abrir y Borrar (doble pulsación para confirmar, sin ventana); si no hay ninguno, el aviso sale en la propia caja
- **v2.26.2** (cambio pequeño) — Marcadores: 54 pruebas nuevas (posición, nombre, comentario, referencia temporal y persistencia, más los caminos donde un marcador puede mentir sin error); cuando no hay compás, la lista dice por qué («sin métrica: el compás no se ha podido determinar») en vez de callarse; el botón «Ir» del marcador usa el tema que ya tenía en la variable en vez de una propiedad inexistente
- **v2.26.1** (cambio mediano (dentro de una pestaña)) — Biblioteca: se puede caminar por las carpetas de la fuente con un árbol que recuerda lo ya leído (nada se vuelve a pedir), con «Entrar» para bajar a un nivel y ▲ para subir o saltar a un nivel anterior; una pieza localizada cuyo audio no está en este equipo lo dice con claridad y ofrece abrir la fuente en vez de fingir que se puede montar; «Usar en proyecto» elige el tema (los desplegables se atienden con `change`, no con un clic que no cambiaba nada); cada elemento puede marcarse como «para instantánea» y la biblioteca avisa de lo que queda por leer o sin analizar
- **v2.25.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reglamento: el proyecto elige y guarda su reglamento (marco, documento, fuente, vigencia) y Adaptación/Validación usan ese; sin dato en el reglamento la regla queda pendiente en vez de supeditar; la fuente de cada regla dice de quién es y de quién no; al reabrir un proyecto los desplegables ya no se vacían ni se pierde el programa


## 2026-10-05

- **v2.24.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Inteligencia musical: «buscar momentos» propone los trozos de música con más intensidad para un elemento del programa (con su motivo y su instante), y «Marcar» los deja anotados en el editor
- **v2.23.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Editor: zoom hasta 500 px/s (el botón de acercar estaba muerto desde 100), «Ir» en las secciones, export sin el silencio de margen (el fichero duraba 0,5 s más que el montaje) y arrastre de archivos en toda la app con validación de formato, duplicados y aviso en pantalla
- **v2.22.3** (cambio pequeño (texto, nombre, traducción suelta)) — Motor de audio: un solo AudioContext para decodificar y soltar el audio decodificado al borrar o sustituir música
- **v2.22.2** (cambio pequeño (texto, nombre, traducción suelta)) — Servidor: cabeceras de seguridad en todas las respuestas, cookie Secure solo con HTTPS de verdad, y Cache-Control sin duplicar
- **v2.22.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reglamento: Adaptación y Validación ya funcionan con federación autonómica (no exigían un programa que las autonómicas no tienen); el arrastre de archivos al editor entra aunque esté apagado; el transporte deja de quedar al 45 %; el análisis dice cuántos temas salieron y cuáles no
- **v2.21.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Editor: una pieza de biblioteca sin audio ya no deja el editor apagado ni revienta al pintar
- **v2.20.2** (cambio pequeño (texto, nombre, traducción suelta)) — Cadenas de idea escritas enteras: la búsqueda de i18n contaba 1 clave sin definir (idea.c.) porque el prefijo iba concatenado al nombre del campo; ahora las claves van en el mapa CLAVES y da 495 usadas y 0 sin definir. Comprobado en navegador tras el cambio (criterios completos, marcadores con nota y 0 errores de consola).
- **v2.20.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Editor §11 + idea §9 + marcadores §12 (bloques P4, P5 y P8). EDITOR: zona de fundido visible en la línea de tiempo (zonasVisibles() en montaje.js: fade_in, fade_out y solape traducidos al tiempo del montaje) con las rampas dibujadas donde caen y el trozo activo resaltado; teclado nuevo (Ctrl+flecha = paso grande x10, Shift+flecha = alargar selección, antes Shift era x10); anclaje al pulsar o arrastrar sobre el lienzo; rueda del ratón (desplazar, Ctrl+zoom en el punto del puntero) y arrastrar archivos desde Finder al lienzo, que entra por el mismo camino que Añadir archivos. CORREGIDO un fallo preexistente que dejaba el lienzo EN BLANCO sin ningún error en consola: pintarCanvas leía el atributo height, que canvas.height escribe al darle valor, así que la altura se doblaba en cada repintado (150, 300, 600… hasta 314.572.800 px); ahora se lee una sola vez en ed.altoCanvas con clamp 0-4000 y tras 30 repintados sigue en 300. Corregido también que los botones del editor estaban activos SIN tema cargado: pulsar Acercar hacía nivelZoom(null) y reventaba con Cannot read properties of null (reading zoom) en consola; ahora el on() de edConectar y la cabecera de edAccion avisan con editor.analizaPrimero, los desplegables quedan fuera (son los que cargan el estado) y edAviso deja de apilar dos veces seguidas el mismo texto. IDEA §9: motor nuevo js/motores/idea.js sin IA y sin red: parsear() convierte la idea en criterios (programa, duración en segundos con tolerancia ±8%, carácter, energía, estructura, estilo, restricciones) cada uno con su TRAZA hasta la palabra exacta del texto, y devuelve sinEntender con lo que no ha aportado nada en vez de inventarle un significado; comprobar() distingue motivos (duracion, energia, estructura, nombre, bpm) de sinDatos: lo que no se puede medir se dice y NUNCA convierte un tema en descarte, usando los campos reales del análisis (bpm.valor, la curva de energía de 16 puntos y los segmentos de estructura). idea_prueba.js 38/38 registrado en verificar.py; en la interfaz, pintarCriterios añade los criterios con los fragmentos del propio texto, el sin interpretar y el recuento n de t temas encajan con motivo y sin datos por tema; 13 claves nuevas en es/ca/gl/eu. MARCADOR es §12: campo de nota (comentario) junto al de etiqueta, edicion real (doble clic rellena etiqueta, nota y tipo, el boton pasa a Guardar cambios y guarda sobre el MISMO id, Escape sale sin guardar, y si el marcador ya no existe el modo se cierra solo; antes marcadorEditando se escribia en un sitio y no lo leia nadie, es decir se creaba otro marcador), aviso en vez de return mudo al pulsar sin analisis, y resincronizar() al pintar la lista para que el compás no se quede viejo tras cambiar el BPM (sin mover los tiempos); editor_prueba.js 144 a 145 con el comentario en la ida y vuelta de serializacion. AUDITORIAS CERRADAS Y DOCUMENTADAS: §10 analisis (completo con limites declarados: tonalidad y armonía siguen diciendo pendiente porque requieren Essentia), §13 asistente (el nucleo proponer-sin-autoejecutar ya existia; faltan dos canciones y proponer la transicion), §14 reglamento+musica (encaje de duración y 7 reglas cruzadas), §15 proyectos (integridad, ultimo proyecto, versiones, export sobre copia), §16 Mac (8 GB, 0 procesos de test residuales, sin nada de terceros tocado), §17 (medido: idea 0,20 ms, busqueda en Biblioteca 0,19 ms, montaje.estado 0,21 ms con 31 trozos, 5 MB de JS: sin cuello de botella y sin optimizar por intuición), §18 estados y errores, §19 pruebas por bloque. docs/ESTADO.md gana §27 a §31 y docs/PENDIENTES.md gana §9 a §15. Suite completa con EXIT=0 (montaje 87/87, editor 145/145, idea 38/38).
- **v2.19.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Orquestador IA dinámico con catálogo de OpenCode (§8)
- **v2.18.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Fuentes externas de la Biblioteca (bloque pedido 2026-10-05): la carpeta de Google Drive se lee por su VISTA PÚBLICA (embeddedfolderview) y se navega CARPETA A CARPETA (Entrar / Obrir a la font / Volver atrás, con fila de vuelta pintada aunque la consulta falle): raíz con 217 subcarpetas y 77 MP3 dentro de «00 RETRO 70 80 90» (los 28 JPG no se cuentan como piezas). El servidor elige la dirección a partir del TIPO guardado (ahora también una fuente añadida a mano con gdrive_publico se lee; antes devolvía vacío) y solo acepta un id de carpeta de Drive, nunca una URL. biblioteca_config_guardar SUMA a lo guardado en vez de sustituirlo: antes cada consulta se llevaba el tipo y el nombre que había escrito el administrador. Timeout de 30 s SOLO en este endpoint (la vista tarda 18-21 s medidos; el resto de descargas siguen con los 12 de siempre). «Quitar» en TODAS las filas con la marca {quitada: true} (no se borra la entrada; fusionar() la salta, y «Añadir fuente» con tipo Drive crea fuente_1 para recuperarla). Gestión de fuentes comprobada como SOLO administrador: la caja no se pinta con rol free y el servidor devuelve 403 «solo administrador» al escribir (la lectura pública sigue permitida); la caja NO se mueve a Administración, decisión documentada. Estado de la línea reconstruido con bibEstadoConsulta() para que se vuelva a traducir al cambiar de idioma o volver a la sección (antes quedaba CONTENIDO_CAMBIADO · 2026-10-05T…). 6 claves nuevas en los 4 idiomas: 584 claves equivalentes, 487 usadas, 0 sin definir. biblioteca_prueba.js 205 → 235 pruebas, y corregido que las secciones 4 y 5 NUNCA se ejecutaban (terminar() hacía process.exit al final del fichero antes de la cadena asincrónica); verificar.py gana revisar_fuentes_drive(), que importa servidor.py con MDS_DATOS en un directorio temporal. Suite completa 966/966, 0 fallos. Prueba real en navegador: 217 → 77 MP3 → 217, quitar/guardar/recargar/añadir, es/ca/gl/eu, 0 errores de consola. Ficheros tocados: servidor.py, js/app.js, js/motores/fuentes.js, js/i18n/dic_es.js, dic_ca.js, dic_gl.js, dic_eu.js, herramientas/biblioteca_prueba.js, herramientas/verificar.py, docs/ESTADO.md, docs/PENDIENTES.md, CHANGELOG.md, version.txt, index.html.
- **v2.17.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — §7 pendientes: reapertura del último proyecto al entrar, avisos y confirmaciones en la página de Admin (sin ventanitas), índice de temporadas del admin y documentación
- **v2.16.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — i18n transversal (§6): auditoría completa de la app con la herramienta nueva herramientas/i18n_auditoria.py (quita comentarios y regex, escanea cadenas carácter a carácter y recorre el HTML con pila para dar cada texto a su elemento dueño) e informe docs/I18N-AUDITORIA.md. 592 cadenas sin clave por fichero, 153 en diccionario (109 de ellas comparaciones de datos, que no se traducen), 424 excluidas por el encargo; 457 claves usadas sin ninguna sin definir y 548 claves equivalentes en es/ca/gl/eu. Arreglados 4 fallos reales: (1) musica.cAyuda se veía con <em> como texto literal y la frase duplicada en todos los idiomas (ahora data-i18n-html); (2) el pie no cambiaba de idioma (refrescarPie no estaba en MDS.i18n.alCambiar); (3) Validación perdía el hueco (Motor de IA:no configurado) y la frase final se quedaba en español (clave nueva validacion.motorPie); (4) refrescarPie tapaba la traducción con Sin proyecto/sin temporada escritos a pelo. Botón Añadir de Coreografía reutiliza composicion.anadir; Ir a Composición pasa a data-i18n. 7 claves nuevas en los 4 idiomas. Prueba real en navegador: 215 elementos data-i18n comprobados en es/ca/gl/eu, 0 descuadres, 0 marcadores {…}, 0 etiquetas literales, 0 placeholders mal, lang correcto en los 4. Suite 918/918.
## 2026-10-04

- **v2.15.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Admin, buscar novedades (§5): la tabla de fuentes añade columna Acciones y, en las filas que han cambiado, muestra el aviso «⚠ Ha cambiado» con la fecha y hora de detección y qué cabecera varió (fecha de modificación / tamaño), el enlace a la fuente, y las dos acciones pedidas: [👁 Ver documento] (abre la fuente en otra pestaña, no baja ni modifica nada) y [✏ Actualizar reglamento] (lleva al flujo manual que ya existe, el bloque «Datos reglamentarios», identificando el documento detectado). Debajo, siguiente paso recomendado y aclaración de que la cabecera no prueba el cambio de contenido. 13 claves nuevas en los 4 idiomas. Arreglado un fallo real: _mirar_fuente y _mirar_fuente_get no pasaban context=_SSL, así que no usaban el contexto verificado de la app y TODAS las fuentes fallaban con «certificate_verify_failed» (ahora 25/26 leídas de verdad en local). Corregido también el orden de mis llamadas T(clave, vars, reserva). Suite 918/918.
- **v2.14.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reglamentos, UX: el control de actualizar (el boton «Actualizar datos» con su aviso de novedades) pasa al PRINCIPIO de la seccion, delante de la ayuda y del indice, y solo cambia de sitio — mismo id, misma logica, sin duplicarlo. Los desplegables de Reglamento (los 5 del HTML y los que pinta el JavaScript) se cierran al salir y al entrar, asi cada visita empieza con todos cerrados aunque se hubieran quedado abiertos, y al pulsarlos se comportan con normalidad. Prueba en navegador: orden H1 → caja → ayuda → indice, 0 de 252 desplegables abiertos al entrar y al volver, clic que abre, 0 al salir. Suite completa 918/918, 0 fallos.
- **v2.13.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Fuentes externas de la Biblioteca: tantas como se quiera. La caja de configuración, con un único campo atado a Google Drive, pasa a **una fila por fuente** (nombre, tipo y dirección) con «Añadir fuente» y «Quitar», más un desplegable «Fuente» para elegir cuál se consulta. El servidor ya guardaba un registro por id y ahora persiste además el `tipo` y acepta `quitar`, porque una fuente borrada de la fila seguía guardada (lo que no se manda no se borra: el guardado era solo *upsert*). Al guardar se comprueba la dirección: el navegador acepta dos direcciones pegadas como si fuera una, y guardada así la fuente solo devolvía 404 sin decir por qué. Corregidos al probarlo de verdad: el aviso «El último intento falló: {err}» no sustituía la variable (`texto()` no pasaba las variables ni a `T` ni a la reserva), 7 claves de estado que **nunca se traducían** (`biblio.*` → `biblioteca.*`), la clave tecleada `bibliuario.desmarcar`, `editor.mEtiqueta` sin traducir en los cuatro idiomas, `fuente.manifiestoEstructura` que faltaba en euskera, «tenha» por «ten» en gallego y una llamada `T("duracion","")` muerta. `fuentes.js` gana `externas`, `esPorDefecto`, `idNueva`, `variasDirecciones` y `paraGuardar`, todas puras. Prueba en navegador con la URL real del usuario: **23 piezas** de Google Drive, estado «Disponible», con procedencia y acceso en cada una. Suite completa **918/918** (era 899; `biblioteca_prueba.js` 186 → 205). Ficheros tocados: `index.html`, `css/estilo.css`, `js/app.js`, `js/motores/fuentes.js`, `js/i18n/dic_es.js`, `js/i18n/dic_ca.js`, `js/i18n/dic_gl.js`, `js/i18n/dic_eu.js`, `servidor.py`, `herramientas/biblioteca_prueba.js`, `docs/ESTADO.md`, `CHANGELOG.md`.
- **v2.12.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Crossfade de potencia constante: dentro del solape la ganancia ahora sigue coseno/seno en vez de lineal, emitida con 32 `linearRampToValueAtTime` (`setValueCurveAtTime` no se usa porque puede lanzar `NotSupportedError` a mitad del render). Los extremos siguen siendo 1 y 0,0001 y un fundido suelto sigue lineal; no cambian duracion, posiciones, offsets, API publica ni la cadena montaje → render → reproduccion. La potencia en el centro del cruce pasa de 0,5001 a 1,0001 (+3,01 dB) y la prueba en navegador confirma la curva (desviacion 0,00007). Exportacion: 91 pruebas (eran 61). Investigacion de `montaje_editor.valido`: NO era un fallo (`serializar()` lo omite y `deserializar()` lo reconstruye; el original fue error de medicion), asi que se blindo con 3 pruebas contractuales y `montaje_audio` pasa de 121 a 124. Suite completa 899/899, 0 fallos. `version.txt` 2.11.3 → 2.12.1 y los 40 `?v=` de `index.html` sincronizados con `herramientas/version.py`. Ficheros tocados: `js/motores/exportacion.js`, `herramientas/exportacion_prueba.js`, `herramientas/montaje_audio_prueba.js`, `docs/ESTADO.md`, `CHANGELOG.md`, `version.txt`, `index.html`.
- **v2.11.3** (cambio de base (pestaña, botón o traducción nueva)) — Mapa de Reglamentos por disciplina con conmutador de organismo, franja de vigencia y taxonomia de alias; MUS-01 ya llega a Inline/PAL; los cuatro documentos oficiales que faltaban
- **v2.10.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reglamentos: titulos homogenos en la nomenclatura, otros documentos al final, grupos y cuartetos dentro del campo de programa, circulares con enlace al PDF oficial, version utilizada que solo se abre al cargar contenido desde Proyecto, y el titulo de los rangos a «World Skate / RFEP»
- **v2.9.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Editor musical: montaje no destructivo, timeline, marcadores, secciones, cortes, versiones y ajuste de duracion
- **v2.8.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Ajustes finales de documentacion del punto 27
- **v2.7.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Validacion usa el reloj musical: REG-07 y aviso de ambiguedad al deshacer
- **v2.6.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Documentacion del 27.2 y documento de traspaso
- **v2.5.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reloj musical en pantalla: BPM manual, corregido y volver al automatico
- **v2.4.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Documentacion del punto 27 y changelog
- **v2.3.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reloj musical, detector de tempo con biblioteca de referencia y resolucion de envolvente
- **v2.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Nomenclatura con desplegables y niveles oficiales, nombres corregidos y rangos de duracion reorganizados
- **v2.1.6** (cambio pequeño (texto, nombre, traducción suelta)) — Documentacion del estado y prueba del detector de BPM en la comprobacion
- **v2.1.5** (cambio pequeño (texto, nombre, traducción suelta)) — Limpieza de scripts de trabajo antiguos
- **v2.1.4** (cambio pequeño (texto, nombre, traducción suelta)) — El Crawl-delay ya no se recorta: si un sitio lo declara, no se entra
- **v2.1.3** (cambio pequeño (texto, nombre, traducción suelta)) — Lista de documentos con procedencia, puntuacion en ingles y descarga del registro
- **v2.1.2** (cambio pequeño (texto, nombre, traducción suelta)) — Semillas correctas, puntuacion de pertinencia y copias sin falsos positivos
- **v2.1.1** (cambio de base (pestaña, botón o traducción nueva)) — Motor de descubrimiento de normativa en segundo plano
## 2026-10-03

- **v1.3.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Reglamento en dos niveles y nombres oficiales de las 11 federaciones
- **v1.2.1** (cambio mediano (dentro de una pestaña, reglamento, datos)) — Certificado visible, panel de admin sin ventanas, esquema de versiones
- **v1.1.25** — Certificado: la fecha de caducidad se ve en grande, con los días que quedan y si la renovación automática funciona. Antes solo se leía «Cubre: …» con los dominios.
- **v1.1.24** — Panel de administración: crear usuario y crear clave Pro sin ventanas del navegador. La clave Pro se queda a la vista con botones de copiar y enviar por correo; antes se perdía porque el hueco donde debía aparecer no existía.
- **v1.1.23** — Tema día/noche también en la pantalla de entrada, que estaba siempre negra.
- **v1.1.22** — Idiomas: al cambiar de idioma se repinta todo lo que escribe el JavaScript (tablas, avisos, estados). Antes se veían unas pantallas en catalán y otras seguían en español.
- **v1.1.21** — La IA queda reservada al administrador: antes cualquier usuario podía gastarla.
- **v1.1.20** — Botones «Restablecer esta pantalla» y «Restablecer todo menos el proyecto».
- **v1.1.19** — Composición: escuchar cada fragmento con ▶ y ajustar el fundido de entrada y de salida por separado.
- **v1.1.18** — Análisis: cada fragmento con ▶, con sus casillas de inicio y fin, y se añade a la composición sin saltar de pestaña.
- **v1.1.16** — La versión de la app se ve al pie de la barra lateral.
- **v1.1.14** — Sesiones guardadas en disco: se pueden reiniciar la app sin que todo el mundo tenga que entrar otra vez. «Mostrar contraseña» y «Recordar sesión» en la pantalla de entrada.
- **v1.1.13** — Reglamento: una tarjeta por modalidad y por federación, con sus desplegables y los tiempos de cada una.
