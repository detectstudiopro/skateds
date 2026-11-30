# SkateDS v15.16.2 — Incidencias de Administración de usuarios

**Fecha:** 2026-11-12 · **Versión:** 15.16.2 (sobre 15.16.1)
**Alcance:** borrado de usuarios, código de acceso, recuperación de contraseña,
bloqueo/desbloqueo y aviso de cambio de clave.
**Entorno:** desarrollo local. **Producción no se ha tocado** (ni un byte de
`datos/` de OuiHeberg); el trabajo queda preparado y probado aquí hasta
autorización expresa de despliegue.

---

## A. Por qué fallaba

### A.1 «Borrar» no hacía nada (Incidencia A)

**Causa raíz: el contenedor de la pregunta de confirmación no existía.**

`js/motores/roles.js` montaba la pregunta en un elemento que buscaba así:

```js
var caja = document.getElementById("us-confirmar");
if (!caja) return;          // ← silencio total
```

`#us-confirmar` **no se creaba en ninguna parte** —ni en `index.html`, ni en la
página de Administración que genera el servidor, ni en el pintado de la lista—.
Buscarlo en el historial del proyecto devuelve usos desde octubre y **ninguna
creación**. Resultado: al pulsar «Borrar» el manejador se iba sin hacer nada:
sin pregunta, sin petición al servidor, sin mensaje de error. El administrador
veía que el usuario seguía en la lista y no tenía forma de saber por qué.

**El borrado del servidor nunca estuvo roto.** Se comprobó contra el backend
levantado con los datos reales de producción (copia aislada en `/tmp`): la
cuenta desaparecía de `free_prueba.json`, del panel, y sus sesiones quedaban
revocadas. La incidencia era **solo de interfaz**.

### A.2 La recuperación no enviaba nada a cuentas creadas por correo (Incidencia C, punto 6)

**Causa raíz: la recuperación solo miraba `usuarios.json`.**

`acceso_recuperar()` y `acceso_restablecer()` buscaban la cuenta con

```python
u = next((x for x in usuarios_leer() if ... == email), None)
```

Las cuentas creadas por correo viven en `free_prueba.json`. Para ellas la
búsqueda daba `None` y la función respondía
`{"ok": true, "enviado": false, "detalle": "si el correo está registrado,
recibirás un código"}`: **la pantalla decía «enviado» y no se enviaba ningún
correo ni se guardaba ningún código**. Por eso «solicito que me envíe otro
código» y no llegaba nada.

### A.3 «Código incorrecto» al usar el código de acceso (Incidencia C, puntos 3-4)

**No era un fallo: son dos mecanismos distintos, y no se decía.**

| | Código de acceso | Código de recuperación |
|---|---|---|
| Quién lo pide | el administrador, desde Administración | la persona, desde la pantalla de entrada |
| Para qué | **entrar** en la cuenta | **cambiar la contraseña** |
| Dónde se guarda | `free_prueba.json` → `codigos[uid]` | `recuperaciones.json` → `cuentas[uid]` |
| Sal PBKDF2 | `mds-free-codigo:<uid>` | `mds-recuperacion:<uid>` |
| Endpoint | `/api/free/verificar` | `/api/acceso/restablecer` |

El mismo número de 6 cifras produce hashes distintos en las dos familias
(comprobado: `ace2ddb8…` frente a `e1c32eaf…`), así que un código **nunca**
valida en el otro. Es intencional —cada flujo con su finalidad y su seguridad—
pero la pantalla no lo explicaba y dejaba un «código incorrecto» sin contexto.

### A.4 Defectos encontrados además, al investigar

1. **El «último administrador» se contaba solo en `usuarios.json`.**
   `_free_cuenta_borrar()` hacía
   `otros = [x for x in usuarios_leer() if rol == "admin"…]`, sin mirar las
   cuentas por correo. Con un administrador en `usuarios.json`, una cuenta por
   correo con rol admin **no se podía borrar**: el servidor decía «no puedes
   borrar el último administrador» siendo falso. (Y al revés: con dos admins
   por correo y ninguno en `usuarios.json`, tampoco se podía borrar uno.)
2. **Bloquear una cuenta de `usuarios.json` no cerraba su sesión abierta.**
   `_api_admin_usuarios_actualizar()` guardaba el estado y no revocaba nada: el
   bloqueado seguía trabajando hasta que caducara la sesión. Las cuentas por
   correo sí lo hacían. Comprobado en una instancia real: sesión abierta →
   `bloquear` → la sesión seguía devolviendo HTTP 200 con datos.
3. **El aviso de «cambiar clave» enseñaba la contraseña en el sitio del
   usuario:** `"Clave cambiada. Dile la nueva al usuario: {k}"`, donde `{k}` es
   la clave. Un mensaje que no servía para identificar a nadie.
4. **Dos claves de traducción sin definir** (`comun.guardado` y
   `comun.nombre`), usadas por el bloque «Gestión de IA» que se estrenó en
   v15.16.1: se pintarían en crudo en los cuatro idiomas. Las detectó
   `herramientas/verificar.py`. Añadidas a los cuatro diccionarios.

---

## B. Qué se ha corregido

### Ficheros modificados

| Fichero | Qué |
|---|---|
| `servidor.py` | recuperación en los dos registros; creación de contraseña para cuentas por correo; entrada con correo y contraseña; recuento de administradores en los dos registros; revocación de sesiones al bloquear/cambiar rol/clave; bloqueados sin cambio de contraseña; mensajes de la pantalla de recuperación; `_free_metodos` informa de «clave»; endpoints que transmiten `origen`/`tiene_clave`; versión 15.16.2 |
| `js/motores/roles.js` | **`#us-confirmar` creado**; manejador de borrar sin `return` silencioso y con aviso de éxito reconocible; aviso de «cambiar clave» con cuenta **y** clave |
| `sw.js`, `index.html`, `version.txt` | versión 15.16.2 (73 etiquetas `?v=`) |
| `js/i18n/dic_{es,ca,eu,gl}.js` | claves nuevas (`admin.usu.noConfirmar`, `admin.usu.borradoOk`) y texto nuevo de `admin.usu.claveCambiada`, en los cuatro idiomas |
| `pruebas_gestion/test_incidencias_usuarios.py` | **batería nueva, 20 pruebas** |
| `CHANGELOG.md`, `docs/AUTENTICACION.md`, `docs/COLA-TRABAJO.md`, `docs/CONTINUIDAD-2026-11-12-INCIDENCIAS-USUARIOS.md`, este informe | documentación |

### Funciones y endpoints

**Backend (`servidor.py`)**

- `acceso_recuperar(email)` — busca en `usuarios.json` **y** en
  `free_prueba.json` (`_free_por_email`). Devuelve además `origen` y
  `tiene_clave`, que la pantalla usa para explicar qué pasa. El correo para una
  cuenta sin contraseña dice que va a **ponerle** una.
- `acceso_restablecer(email, codigo, clave)` — mismo recorrido de validación de
  siempre (caducidad, 5 intentos, `hmac.compare_digest`, consumo del código) y
  después:
  - cuenta de `usuarios.json` → cambia la contraseña (como antes);
  - cuenta por correo → **le pone la contraseña** (`sal`/`hash` en el registro
    de la cuenta), apunta el evento `clave` y cierra sus sesiones. **No se crea
    ninguna cuenta nueva en `usuarios.json`.**
  - Una cuenta **bloqueada** no cambia su contraseña y el código no se gasta.
- `_free_por_email()` / `_free_por_email_con_clave()` — búsqueda por correo en
  el registro de cuentas por correo.
- `_api_login()` — si lo que se escribe es un correo y no hay cuenta con ese
  nombre, sebusca la cuenta por correo **que ya tiene contraseña**. La sesión
  toma el rol de la cuenta (y el Pro caducado se mide con `pro_hasta_ts`, que
  es donde vive en estas cuentas). Sigue habiendo un único mensaje de error
  para todos los caminos que fallan.
- `_bloqueado_por_prueba()` — también mide la caducidad de las cuentas por
  correo (`caduca_ts`), para que la prueba siga significando lo mismo entren
  con código o con contraseña.
- `admins_activos(excluir)` — recuento de administradores activos **en los dos
  registros**. Lo usan `_free_cuenta_borrar`, `_api_admin_usuarios_borrar`,
  `_api_admin_usuarios_actualizar` y `_free_cuenta_actualizar`.
- `_api_admin_usuarios_actualizar()` — al cambiar rol, estado o contraseña
  revoca las sesiones vivas de esa cuenta y lo dice en la respuesta
  (`sesiones_cerradas`).
- `_free_metodos()` — añade `clave` cuando la cuenta tiene contraseña.

**Frontend (`js/motores/roles.js` y pantalla de acceso en `servidor.py`)**

- El pintado de la lista de usuarios crea `<div id="us-confirmar"></div>`.
- El manejador de «Borrar», si el contenedor faltara, **avisa** en lugar de
  callarse; al terminar confirma «Borrado: &lt;cuenta reconocible&gt;.
  &lt;detalle del servidor&gt;».
- «Cambiar clave»: «Clave cambiada. Dile la nueva al usuario: **{cuenta}**. La
  clave es: **{clave}**», con la cuenta que devuelve el servidor (correo o
  nombre).
- Pantalla de recuperación: explica que una cuenta creada por correo puede
  poner aquí su contraseña; distingue el código de acceso del de recuperación
  cuando se cruzan; y al terminar dice con qué se entra.

---

## C. Por qué ahora debe funcionar

| Defecto | Mecanismo que lo elimina |
|---|---|
| «Borrar» no hacía nada | El contenedor existe **antes** de que se pueda pulsar el botón (lo crea el mismo pintado que crea los botones). Y si alguna vez volviera a faltar, el manejador lo dice: un botón mudo es peor que un error visible. |
| La recuperación ignoraba las cuentas por correo | La búsqueda es en los dos registros y el código se emite y se guarda con el id de la cuenta que sea. La prueba real lo confirma: `enviado: true` y código recibido por el usuario. |
| Un código de acceso no valida en recuperación | Se mantiene a propósito (distinta sal y distinto registro) y **ahora se explica**. No se ha unificado nada: cada flujo conserva su finalidad. |
| Se podía borrar al «último administrador» por error de recuento | `admins_activos()` cuenta los dos registros y excluye la cuenta afectada. Con un solo administrador en total, el borrado y el bloqueo siguen prohibidos (comprobado). |
| Un bloqueado seguía trabajando | Revocación de sesiones en el mismo sitio donde se guarda el bloqueo, antes de responder. |
| El aviso enseñaba la clave donde iba el usuario | El mensaje usa el resumen que devuelve el servidor (`email` o `usuario`) para la cuenta, y la clave aparte. |
| Claves de traducción sin definir | `comun.guardado` y `comun.nombre` añadidas a los cuatro diccionarios; el verificador lo comprueba. |

Además, y es la parte que más importa: **ningún camino nuevo deja una cuenta
sin método de entrada**. La cuenta por correo sigue entrando con su código de
un solo uso; si pone contraseña, entra también con ella. Y no se crea ninguna
cuenta duplicada con el mismo correo.

---

## D. Pruebas y resultados

| Prueba | Esperado | Obtenido | Evidencia | Estado |
|---|---|---|---|---|
| **Automatizadas — batería nueva** `test_incidencias_usuarios.py` | 20/20 | **20/20** | `python3 -m unittest discover -s pruebas_gestion` → `Ran 20 tests … OK` | **Superada** |
| Borrado de cuenta por correo | desaparece del panel y del registro | sí | `free_vecino` fuera de `/api/admin/usuarios` y de `free_prueba.json` | Superada |
| Borrado revoca sesiones vivas | `revocadas ≥ 1` y sesión muerta | sí | sesión creada por `/api/entrar_free`, revocada por el borrado | Superada |
| Último administrador (uno solo en total) | 403 | 403 «no puedes borrar el último administrador» | cuenta intacta tras el intento | Superada |
| Admin por correo borrable si queda otro | 200 | 200 | antes daba 403 siendo falso | Superada |
| Código de acceso vs recuperación | hashes distintos, rechazo cruzado | `ace2ddb8…` ≠ `e1c32eaf…`, restablecer con código de acceso → 400 | dos familias, a propósito | Superada |
| Recuperación: correo desconocido | no revela nada | `ok`, `enviado: false`, mismo tiempo de respuesta | silencio uniforme | Superada |
| Recuperación: cuenta normal cambia la clave | clave anterior fuera, nueva dentro | 401 con la vieja, 200 con la nueva | login real | Superada |
| Código gastado | no se reutiliza | segundo uso → 400 | clave no vuelve a cambiar | Superada |
| Código caducado | rechazo claro | 400 «el código ha caducado» | — | Superada |
| Demasiados intentos | bloqueo del código | 400 «demasiados intentos» | tras 5 fallos | Superada |
| Cuenta bloqueada | no cambia la clave, código intacto | 400 «esta cuenta está bloqueada» | el código sigue en el registro | Superada |
| Recuperación en cuenta por correo | emite y guarda el código | `origen: prueba_correo`, código en `recuperaciones.json` | **esto era lo que fallaba** | Superada |
| Recuperación crea la contraseña | entra con correo + clave, sin duplicar | 200 rol `free`; `usuarios.json` sin esa cuenta | una cuenta, una persona | Superada |
| Límite de reenvíos | 429 con espera | 429 «espera un momento» | 60 s entre envíos | Superada |
| Bloqueo cierra la sesión abierta | sesión revocada | `sesiones_cerradas ≥ 1`, `SESIONES` vacía para esa cuenta | **antes seguía viva** | Superada |
| Desbloqueo | vuelve a entrar | 401 bloqueado → 200 tras activar | — | Superada |
| Bloqueo no afecta a otros | el admin sigue entrando | 200 rol admin | — | Superada |
| No se puede bloquear al último administrador | 403 | 403 | con los dos admins bloqueados | Superada |
| **Suite de gestión completa** | 40/40 | **40/40** | 20 nuevas + 20 de Gestión IA/asignación | Superada |
| Regresión existente | sin cambios | `cuentas_correo` **23/23**, `recuperacion` **41/41**, `sesiones/aislamiento` **40/40**, `autorizacion` **45/45**, `roles` **22/22**, `admin_config` **21/21**, `admin_errores` **19/19**, `oidc` **78/78**, panel Admin **15/15**, `copias` **13/13**, `drive` **58/58** | `herramientas/verificar.py` | **Superada** |
| i18n (todo el proyecto) | 0 claves sin definir | **2594 claves usadas, 0 sin definir** (había 2 desde v15.16.1) | `herramientas/verificar.py` | **Superada** |
| Tres pruebas con expectativas desfasadas | volver a verde | `free_7d` **100/100** (esperaba que no se pudiera borrar), `smtp_simulado` **15/15** (remitente sin la marca), `ia_proveedores_simulacion` **33/33** (firmo sin `funcion`) | ejecución directa | **Superada** |
| audio en servidor / importador URL | — | 35/39 y 80/88, **iguales con el código previo** (red/yt-dlp y API que ahora exige `proyecto`) | comparación intercambiando `servidor.py` | Pre-existente |
| Suites de navegador (`entrada`, `editor_*`, `manual_*`) y OIDC Microsoft | — | necesitan Chrome con depuración remota (9222) y configuración OIDC; no disponibles en esta máquina ahora | `herramientas/verificar.py` | No verificada (entorno) |
| **Navegador real — «Borrar»** | pregunta y borrado | pregunta «¿Borrar este usuario?…»; la cuenta desaparece (14 filas) y aviso «Borrado: desechable2.borrado@ejemplo.invalid. cuenta eliminada» | Chrome real contra la instancia local | **Superada** |
| **Navegador real — «Cambiar clave»** | cuenta y clave | «Clave cambiada. Dile la nueva al usuario: vecino.prueba@local.test. La clave es: clave-nueva-vecino-777» | Chrome real | **Superada** |
| **Navegador real — bloquear** | botón y sesión | botón pasa a «Activar»; login rechazado (401) | Chrome real | **Superada** |
| **Navegador real — desbloquear** | vuelve a entrar | login 200 rol `free` | Chrome real | **Superada** |
| **Permisos** | un `free` no entra en administración | 403 «solo administrador» | sesión real de la cuenta por correo | Superada |
| **ENVÍO REAL DE CORREO** | código a `albert.ruiz.alonso@gmail.com` | dos envíos reales, ambos `enviado: true` (SMTP de Gmail por STARTTLS, credenciales comprobadas sin enviar nada antes) | `POST /api/acceso/recuperar` | **Superada (con confirmación del usuario)** |
| **Código recibido y facilitado por el usuario** | 6 cifras | `477001` | lo proporcionó el usuario | **Superada** |
| Restablecimiento real | `ok: true` | `{"ok": true, "usuario": "albert.ruiz.alonso@gmail.com", "origen": "prueba_correo"}` | — | **Superada** |
| Código inhabilitado | segundo uso rechazado | 400 «código no válido o caducado» | mismo código, otra clave | **Superada** |
| Entrada con la contraseña nueva | 200 | 200, rol `free`, `por_correo: true` | también en el navegador real | **Superada** |
| Contraseña falsa | 401 | 401 «Usuario o clave incorrectos» | — | **Superada** |
| Sin cuentas duplicadas | `usuarios.json` limpio | 0 cuentas con ese correo | — | **Superada** |
| Contraseña guardada de forma segura | solo hash con sal | `hash` + `sal` en el registro; métodos `['correo', 'clave']`; evento `clave` | — | **Superada** |
| Entrada por el navegador real | app abierta con la sesión nueva | Chrome real: «Entrar» con correo + `Prueba@123321` → dentro de la app | Chrome real | **Superada** |
| Prueba caducada con contraseña | no entra, mensaje claro | 403 «tu prueba gratuita ha caducado; habla con la administración» (vigente → 200) | prueba dedicada | **Superada** |
| Claves i18n sin definir | 0 | `comun.guardado` y `comun.nombre` en los 4 idiomas | `herramientas/verificar.py` | **Superada** |

**Pruebas que requieren producción (pendientes):** el mismo recorrido una vez
desplegado, con la cuenta real en OuiHeberg. No se ha ejecutado nada allí.

---

## E. Pendientes

1. **Despliegue.** Producción sigue con los ficheros de 15.16.1 en disco y el
   proceso en 15.16.1 (reiniciado el 2026-11-12 11:47). Los cambios de 15.16.2
   están **solo en local**. Hasta autorización expresa no se transfiere ni se
   reinicia nada.
2. **Repetir la prueba real en producción** tras el despliegue: envío del
   código, restablecimiento y entrada con la cuenta real.
3. **Decidir si la cuenta por correo con contraseña debe poder quitársela
   desde Administración** (hoy solo se la puede poner). No hace falta para
   ninguna incidencia; queda anotado.
4. **Correos duplicados en datos migrados** (riesgo ya documentado en
   `AUTENTICACION.md` §5): con la recuperación mirando los dos registros, la
   precedencia es `usuarios.json` primero. No ocurre hoy en los datos reales.

---

## F. Copia de seguridad y procedimiento de reversión

**Copia previa verificable:** `backups_locales/pre_15162_20261112_134255/`
(`servidor.py`, `js/motores/roles.js`, `version.txt`, `sw.js`, `index.html`,
`CHANGELOG.md`, `docs/AUTENTICACION.md`, `docs/COLA-TRABAJO.md`,
`pruebas_gestion/*.py`) con manifiesto `SHA256SUMS.txt` **verificado** (10/10
ficheros coinciden).

**Reversión (desarrollo):**

```bash
D=backups_locales/pre_15162_20261112_134255
cp $D/servidor.py $D/js/motores/roles.js $D/version.txt $D/sw.js $D/index.html $D/CHANGELOG.md .
cp $D/docs/AUTENTICACION.md $D/docs/COLA-TRABAJO.md docs/
cp $D/pruebas_gestion/*.py pruebas_gestion/
```

**Reversión (producción, cuando se despliegue):** restaurar por SFTP esos mismos
ficheros desde la copia del estado previo al despliegue
(`/tmp/SkateDS-antes-despliegue-v15.16.1-20261112` +
`backups_locales/SkateDS-antes-despliegue-v15.16.1-20261112`, verificados por
SHA-256) y reiniciar desde OuiPanel. `datos/` no se toca en ningún caso: la
contraseña de una cuenta vive hasheada con su sal, así que volver a la versión
anigua no deja a nadie fuera (la cuenta por correo sigue entrando con su código
de un solo uso, que es el método original).

**Comprobación tras la reversión:** `python3 -m unittest discover -s
pruebas_gestion` y `python3 herramientas/verificar.py`.
