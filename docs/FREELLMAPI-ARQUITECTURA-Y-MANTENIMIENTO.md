# FreeLLMAPI en SkateDS — arquitectura, operación y mantenimiento

**Fecha:** 2026-11-16 · **Verificado contra:** producción (OuiHeberg, reiniciada
13:27 del 16-nov) y el código del repositorio.
**Alcance:** solo SkateDS. LibraryDS y SoundDS tienen su propia copia del núcleo
y su propia autorización de despliegue: aquí no se tratan.

> Cada apartado distingue **[COMPROBADO]** (verificado en el código, en el
> registro real o en producción hoy) de **[PREVISTO]** (documentado en planes
> antiguos pero no implementado, o pendiente por decisión del administrador).
> Nada se da por bueno por aparecer en documentación anterior.

---

## 0. Resumen ejecutivo

| Pieza | Qué es | Dónde vive | Estado |
|---|---|---|---|
| **FreeLLMAPI** | servidor **Node** que hace de router/gateway de LLM | `skateds/freellmapi/` (entrada `server/arrancar.mjs`), ejecutado por `skateds/bin/node` | **[COMPROBADO]** vivo, pid 36 |
| **`flm_arranque.py`** | arranque y supervisión del router desde SkateDS | raíz del repo | **[COMPROBADO]** 488 líneas, módulo real |
| **`flm_admin.py`** | capa de administración del router (habla con su API) | raíz del repo | **[COMPROBADO]** 540 líneas |
| **`nucleo_ia/`** | núcleo de IA en Python puro (pausas, orquestador, catálogo, cuotas, claves, adaptadores). **No es el router** | `nucleo_ia/` | **[COMPROBADO]** v0.1.1, importado por `servidor.py` |
| **Datos del router** | SQLite + clave de cifrado + token + copias | `datos/freellmapi/` | **[COMPROBADO]** BD 2,1 MB + WAL 4,2 MB |

**⚠️ El riesgo real de este subsistema (§8.0):** la base de datos del router, su
clave de cifrado y sus credenciales **no entran en las copias de `backup.py`**,
aunque la documentación anterior afirmaba lo contrario. Si se pierden, las claves
de proveedor cifradas en ella son irrecuperables. Hoy la única copia es manual.

**Producción hoy (16-nov 13:29):** router **pid 36**, escuchando en
`127.0.0.1:31415` (y en `31416`, véase §8.3), BD en
`/home/container/skateds/datos/freellmapi/freeapi.db`, catálogo sincronizado
`v2026.11.16`, y **0 claves de proveedor configuradas**
(`[Health] Checking 0 keys...` en el registro, `ia.flm_modelos` vacío en
`config.json`).

---

## 1. Arquitectura y funcionamiento

### 1.1 La cadena completa

```
Navegador (panel Admin › Gestión de IA)
   │  POST /api/admin/flm/*   (sesión de administrador + X-Metodo: POST)
   ▼
servidor.py ──► flm_admin.AdminFLM ──► http://127.0.0.1:31415/api/keys|/api/models
   │                                            (login previo: /api/auth/login)
   │
   └─► nucleo_ia (orquestador, catálogo, pausas, cuotas) ──► /v1/chat/completions
                                                                    │
                                                                    ▼
                                                          FreeLLMAPI (Node)
                                                                    │
                                                     proveedores externos (Groq,
                                                     Google, LLMTR, NVIDIA…)
```

**[COMPROBADO]** Las dos caras del router son distintas y conviene no
confundirlas:

- **Cara de generación** (OpenAI-compatible): `/v1/chat/completions`. Es la que
  consume la app para generar texto.
- **Cara de administración**: `/api/auth/login`, `/api/keys`, `/api/models`.
  Es la que consume `flm_admin.py` para el panel.

Ambas están en el mismo puerto `31415`, derivado de `ia.freellmapi_url`.

### 1.2 `nucleo_ia` no es FreeLLMAPI

**[COMPROBADO]** `nucleo_ia/` es un paquete Python **sin dependencias, sin red y
sin secretos** (su propio `__init__.py` lo dice). Aporta:

| Módulo | Qué da |
|---|---|
| `pausas.py` | `GestorPausas`, `PAUSAS_DEFECTO`, `clasificar_http` (traduce un HTTP a clase de error) |
| `orquestador.py` | `TAREAS_CONTEXTO`, `puntuar`, `seleccionar`, `estado_tarea`, `consolidar` |
| `catalogo.py` | `capacidad`, `aplicar_disponibilidad`, `componer` |
| `registro.py` | `RegistroUso`, `resumen_texto`, `hash_texto` |
| `cuotas.py` | `Conteo` |
| `claves.py` | `AlmacenClaves` |
| `adaptadores/openai_compat.py` | cliente `/v1/chat/completions` genérico (Groq, Vireonix, NVIDIA, FreeLLMAPI…) |
| `adaptadores/opencode_cli.py` | descubrimiento del CLI de OpenCode |

Lleva manifiesto `_origen.json` con los SHA-256 de cada fichero (versión
0.1.1), para detectar si alguien lo modificó a mano.

Detalles de comportamiento conservados a propósito en `openai_compat.py`
**[COMPROBADO]**: User-Agent de navegador (la API de Groq rechaza el de Python
con 403 de Cloudflare), un solo intento y timeout corto (los reintentos los
decide el orquestador de la app), y los errores clasificados con
`clasificar_http` en vez de lanzar excepciones.

### 1.3 Ciclo de vida del router

**[COMPROBADO]** No hay `systemd` ni shell en el contenedor de OuiHeberg: el
único proceso es el de la propia aplicación. Por eso **SkateDS lanza el router
él mismo**, en un hilo, desde el arranque de `servidor.py`:

```python
import flm_arranque
threading.Thread(target=_arrancar_router, daemon=True).start()
threading.Thread(target=flm_arranque.vigilar, kwargs={"log": print},
                 daemon=True).start()
```

`asegurar()` es **idempotente** y la llama el vigilante **cada 60 s**
(`REVISION = 60`):

1. `_endurecer_permisos()` — token, bootstrap y clave de cifrado a `0600`.
2. `_clave_nueva_al_boot()` — adopta `.encryption-key.nueva` **solo si la BD no
   tiene cuentas** (cambiar la clave con claves de proveedor guardadas las
   dejaría ilegibles).
3. `instalado()` — existen `bin/node` y `freellmapi/server/arrancar.mjs`.
4. Si el puerto está ocupado o el PID guardado sigue vivo → `_post_arranque()`
   y return («ya en marcha»). **Aquí está el defecto de §8.3.**
5. Si no: `subprocess.Popen([node, arrancar.mjs])` con
   `start_new_session=True` (el router **sobrevive a SkateDS**),
   `NODE_ENV=production`, `FL_PORT`, `FL_HOST`, `FREEAPI_DB_PATH`,
   `CLIENT_DIST`, `FREEAPI_DB_DIR_HARDENING=1` y `ENCRYPTION_KEY` leída del
   fichero (nunca impresa ni registrada).
6. Se espera **hasta 90 s** a que abra el puerto (migraciones + catálogo de
   400+ modelos}.

**Después de que abra el puerto** (`_post_arranque`):

- `_crear_admin()`: si la BD tiene 0 usuarios y existe
  `datos/freellmapi/bootstrap.json` (0600, `{"email","password"}`), crea la
  cuenta con la ruta oficial `POST /api/auth/setup`, borra el bootstrap y deja
  las credenciales en `datos/flm_admin.json` (0600).
- `_sincronizar_token()`: copia `settings.unified_api_key` de la BD del router a
  `datos/freellmapi.token` (0600, escritura atómica). Router y app no pueden
  discrepar.
- `_asegurar_copias()`: si la BD no tiene programa de copias, deja la oficial
  (diaria a las **04:30**, retención propia). El router la relee cada minuto.

**Degradación limpia [COMPROBADO]:** si falta algo, no se lanza nada y SkateDS
sigue funcionando con el resto de proveedores.

**Arranque real de producción hoy [COMPROBADO]** (registro del router,
líneas 5307/5312):

```
[catalog-sync] re-applied cached monthly v2026.11.16 after boot
[catalog-sync] polling https://api.freellmapi.co every 12h
[CooldownProbe] starting cooldown-probe recovery (scan every 60s)
[skateds] FreeLLMAPI escuchando en http://127.0.0.1:31415/v1
[skateds] FreeLLMAPI escuchando en http://127.0.0.1:31416/v1
```

### 1.4 Persistencia

**[COMPROBADO]** Todo en `datos/`, que es almacenamiento persistente; al
reiniciar el contenedor se vuelve a encontrar.

| Ruta | Qué es | Permisos |
|---|---|---|
| `datos/freellmapi/freeapi.db` | base de datos SQLite del router | `0600` |
| `datos/freellmapi/freeapi.db-wal` / `-shm` | WAL de SQLite (hoy 4,2 MB / 32 KB) | `0600` |
| `datos/freellmapi/.encryption-key` | clave de cifrado (fichero oculto: no sale en `ls` sin `-a`) | `0600` |
| `datos/freellmapi/router.pid` | PID del router (hoy `36`) | `0644` |
| `datos/freellmapi/backups/` | copias que genera el router (diarias 04:30). **NO las recoge `backup.py`**: quedan en disco y nada más (§8.0) | `0700` |
| `datos/freellmapi/bootstrap.json` | credenciales de arranque; **se borra tras usarlas** | `0600` |
| `datos/freellmapi.token` | token unificado que lee SkateDS | `0600` |
| `datos/flm_admin.json` | email/contraseña de administración del router | `0600` |
| `datos/freellmapi.log` | registro del router (hoy 187 KB, 5.332 líneas) | — |

**Restos heredados [COMPROBADO], no los borra nadie:**
`freeapi.db.pre-identidad-20261113` (20 MB), `.db-wal.pre-identidad-20261113`
(4 MB) y `.db-shm.pre-identidad-20261113` (32 KB), de la migración de identidad
propia de la v15.16.4. Ocupan ~24 MB. Ver §7.4.

---

## 2. Gestión de proveedores y modelos

**[COMPROBADO]** Todo se hace desde **Administración › Gestión de IA**, que
habla con el router por `flm_admin.AdminFLM`. Ninguna ruta acepta peticiones sin
sesión de administrador.

### 2.1 Rutas del router que consume la gestión

| Ruta | Método | Para qué |
|---|---|---|
| `/api/auth/login` | POST | login `{email, password}` → token de sesión |
| `/api/keys/providers` | GET | proveedores y sus claves |
| `/api/keys` | POST | alta de credencial `{platform, key, …}` |
| `/api/keys/:id` | PATCH | edición / desactivación |
| `/api/keys/custom/:id` | DELETE | baja |
| `/api/models` | GET | catálogo gestionado |
| `/api/models` | POST | alta manual de modelo |
| `/api/models/:id` | PATCH | activar/desactivar |
| `/api/models/:id/test` | POST | prueba real del modelo |
| `/api/models/:id` | DELETE | baja |
| `/api/models/sync` | — | sincronización de catálogo |
| `/v1/models` | GET | catálogo público (200 sin autenticación) |

### 2.2 Endpoints de SkateDS hacia el panel

Todos en `POST /api/admin/flm/…` con `X-Metodo: POST` y sesión de administrador:

| Ruta | Qué hace |
|---|---|
| `/estado` | estado real del router y de la gestión |
| `/proveedores` | proveedores del router propio |
| `/claves` | proveedores y claves con su salud |
| `/credenciales` | guarda usuario/contraseña del router (0600) |
| `/clave` | alta de API Key de un proveedor |
| `/clave/editar` | edita o desactiva una clave |
| `/clave/baja` | baja de clave |
| `/modelos` | catálogo gestionado (sin claves) |
| `/modelo`, `/modelo/editar`, `/modelo/baja` | alta, edición y baja de modelo |
| `/modelo/probar` | prueba real de un modelo |
| `/prueba/iniciar`, `/prueba/estado` | «probar todos»: arranque y progreso |
| `/asignar` | qué modelo usa cada función |

### 2.3 El semáforo de salud (verde / amarillo / rojo)

**[COMPROBADO]** No es «hay clave» = «funciona». Se traduce la salud que el
router mantiene de verdad:

- **VERDE** → `status: healthy` (el router la vio funcionar).
- **ROJO** → el router dictaminó la credencial: `invalid` / `revoked` /
  `expired`, o `unhealthy` con motivo de autenticación (401/403).
- **AMARILLO** → cualquier otra cosa: sin comprobar (`unknown`), en
  enfriamiento, desactivada, `unhealthy` por un fallo que **no** es de la clave
  (timeout, cuota puntual) o proveedor del que el router no puede comprobar la
  clave por política.

Un corte puntual del proveedor **no** es rojo: el motivo del error manda sobre
el estado.

### 2.4 «Probar todos los modelos»

**[COMPROBADO]** `probar_modelos(solo_proveedor, concurrencia=3)` usa un
`ThreadPoolExecutor` con tope de 3 para no ahogar ni al router ni a los
proveedores gratuitos. El progreso se guarda en `datos/flm_pruebas.json`
(`en_curso`, `hechos`, `total`, `correctos`, `fallos`, `empezado`,
`proveedor`, `error`), así un fallo no pierde los resultados parciales.

### 2.5 Asignación de modelos por función

**[COMPROBADO]** La asignación se guarda en la configuración de SkateDS
(`ia.flm_modelos` en `config.json`), **no en el router**: cada aplicación elige
las suyas sin afectar a las demás. Sin asignación, el llamador usa su modelo de
siempre (`auto`).

Funciones asignables (tabla `TAREAS_CONTEXTO` de `servidor.py`, que extiende la
del núcleo) **[COMPROBADO]**:

```
general · busqueda · clasificacion · recomendaciones        (contexto 0)
montaje · coreografia · analisis                            (4096)
reescritura · idea · consolidacion · explicacion            (8192)
reglamento                                                   (16384)
```

El número es el contexto mínimo que se pide a esa tarea: es una **política**, no
un dato de nadie. Un modelo que no declara cuánto soporta no se descarta por
ello, solo va detrás de los que sí lo declaran.

### 2.6 Estado real de la asignación en producción

**[COMPROBADO, hoy]** `config.json` de producción:

```
ia.freellmapi_url : http://127.0.0.1:31415/v1/chat/completions
ia.flm_modelos    : (no existe)  → 0 asignaciones
```

Y el registro del router: `[Health] Checking 0 keys...` → **0 claves de
proveedor**. El router está vivo y su catálogo sincronizado, pero no hay
ninguna credencial que usar. Es la situación prevista por decisión del
administrador (así quedó anotado ya en `DESPLEGUE-FLM-IDENTIDAD-15.16.4`), no un
fallo.

---

## 3. Autenticación y seguridad

**[COMPROBADO]** Varias capas, cada una con su razón:

1. **Sesión de administrador de SkateDS** para todo `/api/admin/flm/*`. Sin
   ella: 401 («sesión no válida») o 403 («solo administrador»).
2. **`X-Metodo: POST`** obligatorio en las acciones: es la cabecera donde el
   servidor mira el método real, y evita que un simple enlace ejecute algo.
3. **Login contra el router** (`POST /api/auth/login`) con las credenciales de
   `datos/flm_admin.json`. El token de sesión vive **solo en memoria**, caduca
   (`TOKEN_TTL = 3600`, se renueva como mucho cada hora) y **nunca se persiste**.
4. **Las API Keys de los proveedores nunca viajan de vuelta al navegador**: solo
   se devuelven metadatos (plataforma, etiqueta, activa, nº de modelos).
5. **`NUNCA_SERVIR`** incluye `freellmapi.token`, `config.json`, `flm_admin.json`,
   `uso_ia.jsonl`, `ia_admin_log.jsonl`, `oidc.json`, `usuarios.json`… y la
   segunda barrera es que **`datos/` nunca se sirve**.
6. **Permisos endurecidos en cada ciclo**: token, bootstrap y clave de cifrado
   vuelven a `0600`, por si una copia, una restauración o una subida SFTP los
   dejó abiertos.
7. **Red cerrada**: solo se aceptan estos hosts para IA —`127.0.0.1`,
   `localhost`, `local-freellmapi` (nombre que el DNS interno de contenedores
   resuelve a la IP privada; su puerto **no está publicado**, así que solo es
   alcanzable desde las apps de la red interna, nunca desde la LAN ni desde
   Internet)— además de `api.groq.com`, `vireonix.ai`,
   `integrate.api.nvidia.com` y `api.stability.ai`.
8. **La clave de cifrado** (`.encryption-key`) se lee del fichero y se pasa al
   hijo por entorno: nunca se imprime ni se registra.
9. **Registro administrativo** (`ia_admin_log.jsonl`): cada alta, edición, baja
   y asignación queda con su autor, para saber quién cambió qué.

---

## 4. Integración con SkateDS

**[COMPROBADO]** Cómo se usa el router de verdad, no cómo se anuncia:

**Catálogo.** `GET <raíz>/v1/models` con el token unificado. La raíz se deriva
quitando el sufijo de generación a `ia.freellmapi_url` —sin ese cálculo,
`base + /v1/models` apuntaba a `…/completions/v1/models` (404) y el monitor
declaraba «router no disponible» con el router en marcha. **Comprobado contra
FreeLLMAPI 0.16.11.**

**Generación.** `POST ia_freellmapi_base()` (`…/v1/chat/completions`).

**Reparto.** El orquestador del núcleo puntúa y selecciona modelo según la
tarea; la capacidad real se deduce de lo que el nombre declara (`whisper` =
transcripción, `tts`/`orpheus` = voz, `guard`/`safeguard` = moderación; el
resto, chat/texto). **No se atribuye a nadie separación de fuentes ni generación
musical.**

**Uso y pausas.** `datos/uso_ia.jsonl` (registro de uso, con hash del texto),
`datos/ia_estado_fuentes.json` (estado por fuente), `datos/ia_tiempo_real.json`
( latencias medidas ). La última latencia medida sirve de desempate: no se opina
sobre la velocidad, se apunta la que se ha visto.

**Otros proveedores además del router [COMPROBADO]:** Groq (chat + whisper +
tts), Vireonix, NVIDIA (`integrate.api.nvidia.com`, compatible OpenAI) y
Stability (audio para el Compositor, solo si el administrador puso la clave). El
descubrimiento de OpenCode CLI es aparte y a demanda.

---

## 5. Configuración y mantenimiento

**[COMPROBADO]** Una sola fuente para el puerto: `ia.freellmapi_url` en
`config.json`. La leen la app **y** el router (`puerto_configurado()`), para que
no puedan discrepar. Si no hay configuración o no se entiende, se queda
`PUERTO_DEFECTO = 31415`.

| Tarea | Cómo |
|---|---|
| Ver si el router está vivo | `datos/latido.json` (pid y versión de SkateDS) y `datos/freellmapi/router.pid`; o `/api/admin/flm/estado` |
| Ver por qué no hay catálogo | `flm_admin` devuelve el **motivo real**: sin token, sin router en esa URL… |
| Cambiar el puerto | editar `ia.freellmapi_url` en `config.json`; el vigilante lo adopta en el ciclo siguiente |
| Forzar una comprobación | esperar al vigilante (60 s) o reiniciar la app |
| Copias | las genera el propio router (diarias 04:30) en `datos/freellmapi/backups/`. **Ojo: `backup.py` NO incluye esos volcados ni la BD del router** (§8.0) |
| Ruido esperado en el registro | `[Health] Checking N keys...` cada ~300 s ±20 %, `[catalog-sync]` cada 12 h, `[CooldownProbe]` cada 60 s |

---

## 6. Diagnóstico de errores

Síntomas reales, con lo que significan **[COMPROBADO salvo donde se indique]**:

| Síntoma | Causa real | Qué hacer |
|---|---|---|
| `[Health] Checking 0 keys...` | el router funciona, no hay credenciales | configurar un proveedor, o dejarlo así |
| Panel: «router no disponible» con el router en marcha | la raíz se calculaba mal (`/completions/v1/models`, 404) | ya corregido: se deriva la raíz del sufijo |
| `[ModelRetirement] … disabled` | el proveedor retiró el modelo (HTTP 410) | el router lo desactiva solo; elegir otro del catálogo |
| `Google API error 503: high demand` | corte puntual del proveedor | **no es rojo**: es «ahora no se sabe». Reintentar |
| `LLMTR API 401` | clave inválida | sí es rojo; corregir la credencial |
| `[proxy] Not configured` | el router sale directo a Internet | normal; solo informativo |
| `datos/freellmapi.token` desactualizado | se regeneró la clave desde el panel del router | el vigilante lo realinea en el ciclo siguiente |
| BD ocupada (`sqlite3.OperationalError`) | contención puntual con el router | no es error de la app: el siguiente ciclo lo reintenta |
| El router no abre el puerto en 90 s | migraciones + catálogo grande | revisar `datos/freellmapi.log`; el vigilante reintenta al minuto |

**Herramientas:** `datos/freellmapi.log` (registro del router, sin secretos),
`datos/flm_pruebas.json` (última prueba general), `datos/servidor.log` (línea
`FreeLLMAPI: …` al arrancar y en cada ciclo del vigilante) y
`/api/admin/flm/estado` (estado resumido: instalado, pid, puerto, escuchando,
tamaño de BD).

---

## 7. Recuperación y procedimientos de actualización

### 7.1 Si el router se cae

**[COMPROBADO]** El hilo vigilante lo vuelve a lanzar en cuanto pasa el ciclo
(60 s), y `asegurar()` es idempotente: nunca lanza dos por esa vía *cuando el
puerto ya está ocupado*. Si el router se cae **y deja el puerto libre**, el
vigilante lo levanta.

### 7.2 Instalación nueva desde cero

**[COMPROBADO]** La BD no se exige: si falta, el router la crea él solo en el
primer arranque (así nace una instalación limpia). La clave de cifrado se genera
también en ese primer arranque; el fichero `.encryption-key.nueva` solo se
adopta si la BD no tiene cuentas —una BD abortada a mitad del arranque se
reintenta con la clave nueva, porque sin `ENCRYPTION_KEY` el router no arrancaría
nunca en producción.

### 7.3 Identidad propia de la instancia

**[COMPROBADO, v15.16.4]** Una instalación **no** hereda la cuenta de una copia
de otra: si la BD está recién creada (0 usuarios) y existe
`datos/freellmapi/bootstrap.json` (0600), se crea la cuenta con
`POST /api/auth/setup` y el fichero se retira. Las mismas credenciales quedan en
`datos/flm_admin.json` para que «Gestión de IA» entre sin reconfigurar nada.
**Ojo:** si esta BD se restaura sobre otra que ya tenía cuentas, el bootstrap se
descarta y hacen falta las credenciales de esa otra instalación.

### 7.4 Mantenimiento del disco

**[COMPROBADO]** Restos que conviene podar a mano (nadie los borra):

- `datos/freellmapi/freeapi.db.pre-identidad-20261113` (20 MB)
- `datos/freellmapi/freeapi.db-wal.pre-identidad-20261113` (4 MB)
- `datos/freellmapi/freeapi.db-shm.pre-identidad-20261113` (32 KB)

Y el WAL (`freeapi.db-wal`, hoy 4,2 MB) crece con el uso: hace un
`CHECKPOINT` cuando toque, no hace falta forzarlo.

### 7.5 Actualizar el router

**[COMPROBADO]** Es un despliegue de ficheros más reinicio, como el resto de la
app: subir `freellmapi/` y `bin/node` por SFTP y reiniciar desde OuiPanel (Python
no recarga en caliente). Al reiniciar, `flm_arranque` vuelve a encontrar la BD y
los datos en `datos/`. **No** hace falta volver a crear la cuenta: si la BD ya
tiene usuarios, `_crear_admin()` lo detecta y no toca nada.

---

## 8. Defectos conocidos y límites

### 8.0 🔴 Los datos del router NO entran en las copias de SkateDS

**[COMPROBADO el 16-nov, leyendo `backup.py`]** La documentación anterior
(`DESPLEGUE-FLM-IDENTIDAD-15.16.4.md`, `INFORME-FREELLMAPI-OUIHEBERG.md`)
afirmaba que los volcados del router «entran en la copia rclone→Drive que
SkateDS ya hace». **Es falso.** `backup.py` declara:

```python
INCLUIDOS_DATOS    = [... 10 ficheros json ...]   # ninguno del router
INCLUIDOS_FICHEROS = [... 8 ficheros ...]
INCLUIDOS_CARPETAS = ["js","css","reglamentos","content-sheets","docs","despliegue-pi"]
INCLUIDOS_SECRETOS = ["ia_groq.key"]               # el único secreto
```

Y `grep freellmapi backup.py` → **0 resultados**. Es decir: `datos/freellmapi/`
(BD + WAL + SHM + `.encryption-key`), `freellmapi.token`, `flm_admin.json` y
`flm_pruebas.json` **no se copian por ninguna vía**.

**Consecuencia práctica:** las claves de proveedor viven cifradas en la BD con
`.encryption-key`. Si se pierden la BD o la clave, **las claves son
irrecuperables** y hay que darlas de alta una a una.

**Por qué hoy no hay un agujero:** la única copia que existe es manual, la que
se hizo por SFTP antes de los despliegues. Concretamente
`backups_locales/backup-prod-pre-v15-19-0-20261116_002957/skateds-datos/datos/`
conserva `freellmapi/` completo (BD 2.101.344 B, WAL, `.encryption-key`),
`freellmapi.token`, `flm_admin.json` y `flm_pruebas.json`.

**Arreglo pendiente, y no es un `cp`:** la BD está viva y en modo WAL, así que
copiar los ficheros a lo bruto puede dejar una copia inconsistente. Haría falta
una copia consistente (`sqlite3 … ".backup"`) dentro de `backup.py`, más decidir
si `freellmapi.token` y `flm_admin.json` entran en `INCLUIDOS_SECRETOS` (cifrados
con la frase del respaldo) en lugar de en claro.

### 8.1 Proveedores sin configurar en producción

**[COMPROBADO]** 0 claves y 0 asignaciones. No es un fallo: es una decisión
pendiente del administrador. Consecuencia práctica: la IA de SkateDS que depende
del router no tiene por dónde salir; el resto de proveedores (Groq, NVIDIA…)
funcionan igual.

### 8.2 LibraryDS / SoundDS

**[PREVISTO, fuera de alcance]** La FASE 2 del plan antiguo era llevar el núcleo
a LibraryDS con su propia autorización. No se ha hecho desde aquí y **no debe
mezclarse**: cada aplicación ejecuta su propia copia del núcleo dentro de su
propio servicio, sin dependencia de ejecución mutua.

### 8.3 El router se lanzaba dos veces en cada arranque — CORREGIDO en v15.19.5

**[COMPROBADO el defecto el 16-nov; CORREGIDO en código el mismo día, Pendiente
de desplegar]**

El registro de la instancia actual (líneas 5307 y 5312) muestra **dos** arranques
completos y dos puertos: `31415` y `31416`.

**Causa raíz [COMPROBADO, documentado en `CIERRE-VERIFICACION-15.18.1` §3 y
vuelto a verificar hoy]:** en `flm_arranque.py` el hilo de arranque y el hilo
vigilante llaman a la vez a `asegurar()`; la guarda es «mirar si el puerto está
libre y lanzar», que **no es atómica**: ambos pasan el test y lanzan un `node`
cada uno. El segundo cae al `31416` por el *fallback* de puerto del propio
router.

**Impacto:** un proceso Node de más (~76 MB) por arranque; el segundo router
comparte la misma BD. **No rompe nada**: SkateDS usa el `31415`.

**Solución APLICADA en v15.19.5** (código listo y probado; en producción falta
el reinicio): `asegurar()` es ahora atómico, con dos cerrojos —uno de módulo
(`threading.Lock`) para los hilos de este proceso y otro de fichero
(`datos/freellmapi/arranque.lock`, `O_CREAT|O_EXCL`) para el caso de otro
proceso—, y el huérfano se retira y se reintenta. Cubierto por 8 pruebas en
`pruebas_gestion/test_flm_cerrojo_arranque.py`; registro en
`docs/DESPLEGUE-15.19.5-REGISTRO.md`.

**Cómo se comprueba que surtió efecto:** en `datos/freellmapi.log` debe salir
**una sola** línea `FreeLLMAPI escuchando en …:31415/v1` por arranque y
**ninguna** en 31416.

---

## 9. De dónde sale todo esto

| Afirmación | Fuente |
|---|---|
| Ciclo de vida, puertos, permisos, token, copias, bootstrap | `flm_arranque.py` (leído entero, 488 líneas) |
| API de administración usada y semáforo de salud | `flm_admin.py` (540 líneas) |
| Rutas del panel y permisos | `servidor.py` (`_api_admin_flm_*`, `_requiere_admin`, `NUNCA_SERVIR`) |
| Funciones asignables | `servidor.py` (`TAREAS_CONTEXTO`) y `nucleo_ia/orquestador.py` |
| Producción viva: pid, puertos, 0 claves, catálogo, BD, restos | `datos/latido.json`, `datos/freellmapi/router.pid`, `datos/freellmapi.log` (5.332 líneas), listado de `datos/freellmapi/` |
| Configuración real | `datos/config.json` de producción (`ia.freellmapi_url`, `ia.flm_modelos`) |
| Doble puerto 31416 | `docs/CIERRE-VERIFICACION-15.18.1.md` §3 + verificando de nuevo el registro de hoy |
| 🔴 Datos del router fuera de `backup.py` | `backup.py` (`INCLUIDOS_DATOS`, `INCLUIDOS_SECRETOS`) + `grep freellmapi backup.py` = 0 |
| Failover: Groq → Vireonix → FreeLLMAPI → NVIDIA | `js/motores/ia_proveedores.js` (FreeLLMAPI es el **tercer** recurso) |
| Uso medido en producción | `datos/uso_ia.jsonl` de la copia: coreografía 28, general 7, validación 3, compositor 3 |
| Sin RAG / embeddings / ollama | búsqueda en el repo: 0 resultados reales |
| Indicador «disponible» corregido | `servidor.py` (`ia_freellmapi_puede_servir`, `candidatos_fijos`) + 9 pruebas en `test_flm_disponible_real.py` |

**Documentos anteriores que siguen vigentes y NO se sustituyen:**
`GESTION-IA-FREELLMAPI-15.16.0.md`, `ARQUITECTURA-CONJUNTA-OP-FLM.md`,
`PLAN-IMPLANTACION-OP-FLM.md`, `DESPLEGUE-FLM-IDENTIDAD-15.16.4.md`,
`CIERRE-VERIFICACION-15.18.1.md`. Este documento es el resumen único y
actualizado; para el detalle de una decisión concreta, acudir a ellos.

## 10. Pendientes reales

1. **Configurar proveedores** en producción (0 claves) —decisión del
   administrador. Comprobado el 16-nov: `ia_groq.key` e `ia_nvidia.key` de
   SkateDS **son válidas** (11 y 33 modelos), así que la IA de SkateDS tiene
   salida sin el router. Añadirlas al router no da capacidad nueva: lo que el
   router aportaría son `google`, `llmtr`, `kilo` y `aion`.
2. ~~Corregir el doble lanzamiento del router~~ **HECHO en v15.19.5** (falta el
   reinicio). Recupera ~76 MB por arranque.
3. 🔴 **Incluir los datos del router en `backup.py`** con copia CONSISTENTE de
   la BD en WAL (no un `cp`). Ver §8.0. Es el riesgo real de este subsistema.
4. **Podar los restos `*.pre-identidad-20261113`** (~24 MB) cuando convenga.
4. FASE 2 (LibraryDS) y fases 3-4 del plan antiguo: **no iniciadas**, cada una
   con su propia autorización.